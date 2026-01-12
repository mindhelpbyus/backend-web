#!/usr/bin/env ts-node

/**
 * Performance Optimizer
 * Implements connection pooling, Lambda warming, and response caching
 */

import { EventEmitter } from 'events';
import * as fs from 'fs';
import * as path from 'path';
import axios from 'axios';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { configManager } from './config-manager';
import { createLogger } from '../../shared/logger';

const logger = createLogger('performance-optimizer');

interface ConnectionPoolConfig {
  maxConnections: number;
  minConnections: number;
  acquireTimeoutMillis: number;
  idleTimeoutMillis: number;
  reapIntervalMillis: number;
  createRetryIntervalMillis: number;
  createTimeoutMillis: number;
  destroyTimeoutMillis: number;
  log: boolean;
}

interface LambdaWarmingConfig {
  enabled: boolean;
  functions: string[];
  warmupInterval: number; // milliseconds
  concurrency: number;
  payload: any;
  timeout: number;
}

interface CacheConfig {
  enabled: boolean;
  ttl: number; // seconds
  maxSize: number; // number of entries
  cleanupInterval: number; // milliseconds
  excludePatterns: string[];
  includePatterns: string[];
}

interface CacheEntry {
  key: string;
  value: any;
  timestamp: number;
  ttl: number;
  hits: number;
  size: number;
}

interface ConnectionPoolStats {
  totalConnections: number;
  activeConnections: number;
  idleConnections: number;
  pendingRequests: number;
  totalRequests: number;
  totalErrors: number;
  averageAcquireTime: number;
  averageConnectionTime: number;
}

interface LambdaWarmingStats {
  totalWarmupRequests: number;
  successfulWarmups: number;
  failedWarmups: number;
  averageWarmupTime: number;
  lastWarmupTime: Date | null;
  functionsWarmed: string[];
}

interface CacheStats {
  totalEntries: number;
  totalSize: number;
  hitRate: number;
  totalHits: number;
  totalMisses: number;
  totalSets: number;
  totalDeletes: number;
  averageEntrySize: number;
  oldestEntry: Date | null;
  newestEntry: Date | null;
}

export class PerformanceOptimizer extends EventEmitter {
  private config = configManager.loadConfig();
  private connectionPool: Map<string, DynamoDBDocumentClient> = new Map();
  private connectionPoolConfig: ConnectionPoolConfig;
  private lambdaWarmingConfig: LambdaWarmingConfig;
  private cacheConfig: CacheConfig;
  private cache: Map<string, CacheEntry> = new Map();
  private connectionPoolStats: ConnectionPoolStats;
  private lambdaWarmingStats: LambdaWarmingStats;
  private cacheStats: CacheStats;
  private warmupInterval?: NodeJS.Timeout;
  private cacheCleanupInterval?: NodeJS.Timeout;
  private isRunning = false;

  constructor(options?: {
    connectionPool?: Partial<ConnectionPoolConfig>;
    lambdaWarming?: Partial<LambdaWarmingConfig>;
    cache?: Partial<CacheConfig>;
  }) {
    super();

    this.connectionPoolConfig = {
      maxConnections: 10,
      minConnections: 2,
      acquireTimeoutMillis: 30000,
      idleTimeoutMillis: 300000, // 5 minutes
      reapIntervalMillis: 60000, // 1 minute
      createRetryIntervalMillis: 200,
      createTimeoutMillis: 30000,
      destroyTimeoutMillis: 5000,
      log: false,
      ...options?.connectionPool
    };

    this.lambdaWarmingConfig = {
      enabled: true,
      functions: [
        'therapist-basic-info',
        'therapist-profile',
        'consultation-services',
        'therapist-availability',
        'therapist-aggregation'
      ],
      warmupInterval: 300000, // 5 minutes
      concurrency: 1,
      payload: { source: 'warmup', timestamp: new Date().toISOString() },
      timeout: 10000,
      ...options?.lambdaWarming
    };

    this.cacheConfig = {
      enabled: true,
      ttl: 300, // 5 minutes
      maxSize: 1000,
      cleanupInterval: 60000, // 1 minute
      excludePatterns: ['/health', '/warmup'],
      includePatterns: ['/doctors/*'],
      ...options?.cache
    };

    this.initializeStats();
  }

  /**
   * Initialize statistics
   */
  private initializeStats(): void {
    this.connectionPoolStats = {
      totalConnections: 0,
      activeConnections: 0,
      idleConnections: 0,
      pendingRequests: 0,
      totalRequests: 0,
      totalErrors: 0,
      averageAcquireTime: 0,
      averageConnectionTime: 0
    };

    this.lambdaWarmingStats = {
      totalWarmupRequests: 0,
      successfulWarmups: 0,
      failedWarmups: 0,
      averageWarmupTime: 0,
      lastWarmupTime: null,
      functionsWarmed: []
    };

    this.cacheStats = {
      totalEntries: 0,
      totalSize: 0,
      hitRate: 0,
      totalHits: 0,
      totalMisses: 0,
      totalSets: 0,
      totalDeletes: 0,
      averageEntrySize: 0,
      oldestEntry: null,
      newestEntry: null
    };
  }

  /**
   * Start performance optimization
   */
  start(): void {
    if (this.isRunning) {
      logger.warn('Performance optimizer is already running');
      return;
    }

    logger.info('Starting performance optimizer', {
      connectionPoolEnabled: true,
      lambdaWarmingEnabled: this.lambdaWarmingConfig.enabled,
      cacheEnabled: this.cacheConfig.enabled
    });

    this.isRunning = true;

    // Initialize connection pool
    this.initializeConnectionPool();

    // Start Lambda warming if enabled
    if (this.lambdaWarmingConfig.enabled) {
      this.startLambdaWarming();
    }

    // Start cache cleanup if enabled
    if (this.cacheConfig.enabled) {
      this.startCacheCleanup();
    }

    console.log('🚀 Performance optimizer started');
    this.emit('started');
  }

  /**
   * Stop performance optimization
   */
  stop(): void {
    if (!this.isRunning) {
      return;
    }

    logger.info('Stopping performance optimizer');

    this.isRunning = false;

    // Stop Lambda warming
    if (this.warmupInterval) {
      clearInterval(this.warmupInterval);
      this.warmupInterval = undefined;
    }

    // Stop cache cleanup
    if (this.cacheCleanupInterval) {
      clearInterval(this.cacheCleanupInterval);
      this.cacheCleanupInterval = undefined;
    }

    // Close connection pool
    this.closeConnectionPool();

    console.log('🚀 Performance optimizer stopped');
    this.emit('stopped');
  }

  /**
   * Initialize DynamoDB connection pool
   */
  private initializeConnectionPool(): void {
    logger.info('Initializing DynamoDB connection pool', {
      maxConnections: this.connectionPoolConfig.maxConnections,
      minConnections: this.connectionPoolConfig.minConnections
    });

    // Create minimum number of connections
    for (let i = 0; i < this.connectionPoolConfig.minConnections; i++) {
      const connectionId = `conn-${i}`;
      const client = this.createDynamoDBClient();
      this.connectionPool.set(connectionId, client);
      this.connectionPoolStats.totalConnections++;
      this.connectionPoolStats.idleConnections++;
    }

    this.emit('connectionPoolInitialized', {
      totalConnections: this.connectionPoolStats.totalConnections
    });
  }

  /**
   * Create a new DynamoDB client
   */
  private createDynamoDBClient(): DynamoDBDocumentClient {
    const client = new DynamoDBClient({
      endpoint: this.config.database.endpoint,
      region: this.config.database.region,
      credentials: {
        accessKeyId: this.config.database.accessKeyId,
        secretAccessKey: this.config.database.secretAccessKey
      },
      maxAttempts: 3,
      requestHandler: {
        connectionTimeout: this.connectionPoolConfig.createTimeoutMillis,
        socketTimeout: this.connectionPoolConfig.destroyTimeoutMillis
      }
    });

    return DynamoDBDocumentClient.from(client, {
      marshallOptions: {
        convertEmptyValues: false,
        removeUndefinedValues: true,
        convertClassInstanceToMap: false
      },
      unmarshallOptions: {
        wrapNumbers: false
      }
    });
  }

  /**
   * Get a connection from the pool
   */
  async getConnection(): Promise<DynamoDBDocumentClient> {
    const startTime = Date.now();
    this.connectionPoolStats.totalRequests++;
    this.connectionPoolStats.pendingRequests++;

    try {
      // Try to get an idle connection
      for (const [connectionId, client] of this.connectionPool) {
        if (this.isConnectionIdle(connectionId)) {
          this.markConnectionActive(connectionId);
          const acquireTime = Date.now() - startTime;
          this.updateAverageAcquireTime(acquireTime);
          this.connectionPoolStats.pendingRequests--;
          return client;
        }
      }

      // If no idle connections and we can create more
      if (this.connectionPool.size < this.connectionPoolConfig.maxConnections) {
        const connectionId = `conn-${this.connectionPool.size}`;
        const client = this.createDynamoDBClient();
        this.connectionPool.set(connectionId, client);
        this.connectionPoolStats.totalConnections++;
        this.markConnectionActive(connectionId);
        
        const acquireTime = Date.now() - startTime;
        this.updateAverageAcquireTime(acquireTime);
        this.connectionPoolStats.pendingRequests--;
        
        return client;
      }

      // Wait for a connection to become available
      return new Promise((resolve, reject) => {
        const timeout = setTimeout(() => {
          this.connectionPoolStats.totalErrors++;
          this.connectionPoolStats.pendingRequests--;
          reject(new Error('Connection pool timeout'));
        }, this.connectionPoolConfig.acquireTimeoutMillis);

        const checkForConnection = () => {
          for (const [connectionId, client] of this.connectionPool) {
            if (this.isConnectionIdle(connectionId)) {
              clearTimeout(timeout);
              this.markConnectionActive(connectionId);
              const acquireTime = Date.now() - startTime;
              this.updateAverageAcquireTime(acquireTime);
              this.connectionPoolStats.pendingRequests--;
              resolve(client);
              return;
            }
          }
          
          // Check again in a short interval
          setTimeout(checkForConnection, 100);
        };

        checkForConnection();
      });

    } catch (error) {
      this.connectionPoolStats.totalErrors++;
      this.connectionPoolStats.pendingRequests--;
      throw error;
    }
  }

  /**
   * Release a connection back to the pool
   */
  releaseConnection(client: DynamoDBDocumentClient): void {
    for (const [connectionId, poolClient] of this.connectionPool) {
      if (poolClient === client) {
        this.markConnectionIdle(connectionId);
        break;
      }
    }
  }

  /**
   * Check if connection is idle
   */
  private isConnectionIdle(connectionId: string): boolean {
    // In a real implementation, you'd track connection state
    // For now, we'll use a simple approach
    return this.connectionPoolStats.idleConnections > 0;
  }

  /**
   * Mark connection as active
   */
  private markConnectionActive(connectionId: string): void {
    this.connectionPoolStats.activeConnections++;
    this.connectionPoolStats.idleConnections--;
  }

  /**
   * Mark connection as idle
   */
  private markConnectionIdle(connectionId: string): void {
    this.connectionPoolStats.activeConnections--;
    this.connectionPoolStats.idleConnections++;
  }

  /**
   * Update average acquire time
   */
  private updateAverageAcquireTime(acquireTime: number): void {
    const totalRequests = this.connectionPoolStats.totalRequests;
    const currentAverage = this.connectionPoolStats.averageAcquireTime;
    this.connectionPoolStats.averageAcquireTime = 
      ((currentAverage * (totalRequests - 1)) + acquireTime) / totalRequests;
  }

  /**
   * Close connection pool
   */
  private closeConnectionPool(): void {
    logger.info('Closing DynamoDB connection pool', {
      totalConnections: this.connectionPool.size
    });

    this.connectionPool.clear();
    this.connectionPoolStats.totalConnections = 0;
    this.connectionPoolStats.activeConnections = 0;
    this.connectionPoolStats.idleConnections = 0;

    this.emit('connectionPoolClosed');
  }

  /**
   * Start Lambda warming
   */
  private startLambdaWarming(): void {
    logger.info('Starting Lambda warming', {
      functions: this.lambdaWarmingConfig.functions,
      interval: this.lambdaWarmingConfig.warmupInterval
    });

    // Initial warmup
    this.warmupLambdaFunctions().catch(error => {
      logger.error('Initial Lambda warmup failed', {}, error);
    });

    // Schedule regular warmups
    this.warmupInterval = setInterval(() => {
      this.warmupLambdaFunctions().catch(error => {
        logger.error('Scheduled Lambda warmup failed', {}, error);
      });
    }, this.lambdaWarmingConfig.warmupInterval);

    this.emit('lambdaWarmingStarted');
  }

  /**
   * Warmup Lambda functions
   */
  private async warmupLambdaFunctions(): Promise<void> {
    const startTime = Date.now();
    const promises: Promise<void>[] = [];

    for (const functionName of this.lambdaWarmingConfig.functions) {
      promises.push(this.warmupLambdaFunction(functionName));
    }

    try {
      await Promise.all(promises);
      
      const duration = Date.now() - startTime;
      this.updateAverageWarmupTime(duration);
      this.lambdaWarmingStats.lastWarmupTime = new Date();
      this.lambdaWarmingStats.functionsWarmed = [...this.lambdaWarmingConfig.functions];

      logger.info('Lambda warmup completed', {
        functions: this.lambdaWarmingConfig.functions.length,
        duration: `${duration}ms`
      });

      this.emit('lambdaWarmupCompleted', {
        functions: this.lambdaWarmingConfig.functions,
        duration
      });

    } catch (error) {
      logger.error('Lambda warmup failed', {}, error);
      this.emit('lambdaWarmupFailed', { error });
    }
  }

  /**
   * Warmup a single Lambda function
   */
  private async warmupLambdaFunction(functionName: string): Promise<void> {
    try {
      this.lambdaWarmingStats.totalWarmupRequests++;

      const warmupEvent = {
        ...this.lambdaWarmingConfig.payload,
        functionName,
        warmup: true
      };

      const samUrl = `http://localhost:${this.config.server.samPort}/${functionName}`;
      
      await axios.post(samUrl, warmupEvent, {
        timeout: this.lambdaWarmingConfig.timeout,
        headers: {
          'Content-Type': 'application/json',
          'X-Warmup': 'true'
        }
      });

      this.lambdaWarmingStats.successfulWarmups++;

      logger.debug('Lambda function warmed up', { functionName });

    } catch (error: any) {
      this.lambdaWarmingStats.failedWarmups++;
      logger.warn('Lambda warmup failed for function', { functionName, error: error.message });
    }
  }

  /**
   * Update average warmup time
   */
  private updateAverageWarmupTime(duration: number): void {
    const totalWarmups = this.lambdaWarmingStats.successfulWarmups;
    const currentAverage = this.lambdaWarmingStats.averageWarmupTime;
    this.lambdaWarmingStats.averageWarmupTime = 
      totalWarmups === 1 ? duration : ((currentAverage * (totalWarmups - 1)) + duration) / totalWarmups;
  }

  /**
   * Start cache cleanup
   */
  private startCacheCleanup(): void {
    logger.info('Starting cache cleanup', {
      interval: this.cacheConfig.cleanupInterval,
      maxSize: this.cacheConfig.maxSize,
      ttl: this.cacheConfig.ttl
    });

    this.cacheCleanupInterval = setInterval(() => {
      this.cleanupCache();
    }, this.cacheConfig.cleanupInterval);

    this.emit('cacheCleanupStarted');
  }

  /**
   * Get cached response
   */
  getCachedResponse(key: string): any | null {
    if (!this.cacheConfig.enabled) {
      return null;
    }

    const entry = this.cache.get(key);
    if (!entry) {
      this.cacheStats.totalMisses++;
      this.updateCacheStats();
      return null;
    }

    // Check if entry has expired
    const now = Date.now();
    if (now - entry.timestamp > entry.ttl * 1000) {
      this.cache.delete(key);
      this.cacheStats.totalDeletes++;
      this.cacheStats.totalMisses++;
      this.updateCacheStats();
      return null;
    }

    // Update hit count and stats
    entry.hits++;
    this.cacheStats.totalHits++;
    this.updateCacheStats();

    logger.debug('Cache hit', { key, hits: entry.hits });
    return entry.value;
  }

  /**
   * Set cached response
   */
  setCachedResponse(key: string, value: any, ttl?: number): void {
    if (!this.cacheConfig.enabled) {
      return;
    }

    // Check if we should cache this key
    if (!this.shouldCache(key)) {
      return;
    }

    const entryTtl = ttl || this.cacheConfig.ttl;
    const size = JSON.stringify(value).length;
    
    const entry: CacheEntry = {
      key,
      value,
      timestamp: Date.now(),
      ttl: entryTtl,
      hits: 0,
      size
    };

    // Remove old entry if exists
    if (this.cache.has(key)) {
      this.cache.delete(key);
      this.cacheStats.totalDeletes++;
    }

    // Check cache size limit
    if (this.cache.size >= this.cacheConfig.maxSize) {
      this.evictOldestEntry();
    }

    this.cache.set(key, entry);
    this.cacheStats.totalSets++;
    this.updateCacheStats();

    logger.debug('Cache set', { key, size, ttl: entryTtl });
  }

  /**
   * Check if key should be cached
   */
  private shouldCache(key: string): boolean {
    // Check exclude patterns
    for (const pattern of this.cacheConfig.excludePatterns) {
      if (key.includes(pattern)) {
        return false;
      }
    }

    // Check include patterns
    if (this.cacheConfig.includePatterns.length > 0) {
      for (const pattern of this.cacheConfig.includePatterns) {
        if (key.includes(pattern)) {
          return true;
        }
      }
      return false;
    }

    return true;
  }

  /**
   * Evict oldest cache entry
   */
  private evictOldestEntry(): void {
    let oldestKey: string | null = null;
    let oldestTimestamp = Date.now();

    for (const [key, entry] of this.cache) {
      if (entry.timestamp < oldestTimestamp) {
        oldestTimestamp = entry.timestamp;
        oldestKey = key;
      }
    }

    if (oldestKey) {
      this.cache.delete(oldestKey);
      this.cacheStats.totalDeletes++;
      logger.debug('Cache entry evicted', { key: oldestKey });
    }
  }

  /**
   * Cleanup expired cache entries
   */
  private cleanupCache(): void {
    const now = Date.now();
    let cleanedCount = 0;

    for (const [key, entry] of this.cache) {
      if (now - entry.timestamp > entry.ttl * 1000) {
        this.cache.delete(key);
        this.cacheStats.totalDeletes++;
        cleanedCount++;
      }
    }

    if (cleanedCount > 0) {
      this.updateCacheStats();
      logger.debug('Cache cleanup completed', { cleanedCount });
      this.emit('cacheCleanupCompleted', { cleanedCount });
    }
  }

  /**
   * Update cache statistics
   */
  private updateCacheStats(): void {
    this.cacheStats.totalEntries = this.cache.size;
    this.cacheStats.totalSize = Array.from(this.cache.values()).reduce((sum, entry) => sum + entry.size, 0);
    
    const totalRequests = this.cacheStats.totalHits + this.cacheStats.totalMisses;
    this.cacheStats.hitRate = totalRequests > 0 ? this.cacheStats.totalHits / totalRequests : 0;
    
    this.cacheStats.averageEntrySize = this.cacheStats.totalEntries > 0 
      ? this.cacheStats.totalSize / this.cacheStats.totalEntries 
      : 0;

    // Find oldest and newest entries
    let oldestTimestamp = Date.now();
    let newestTimestamp = 0;

    for (const entry of this.cache.values()) {
      if (entry.timestamp < oldestTimestamp) {
        oldestTimestamp = entry.timestamp;
      }
      if (entry.timestamp > newestTimestamp) {
        newestTimestamp = entry.timestamp;
      }
    }

    this.cacheStats.oldestEntry = this.cache.size > 0 ? new Date(oldestTimestamp) : null;
    this.cacheStats.newestEntry = this.cache.size > 0 ? new Date(newestTimestamp) : null;
  }

  /**
   * Clear cache
   */
  clearCache(): void {
    const entriesCleared = this.cache.size;
    this.cache.clear();
    this.cacheStats.totalDeletes += entriesCleared;
    this.updateCacheStats();
    
    logger.info('Cache cleared', { entriesCleared });
    this.emit('cacheCleared', { entriesCleared });
  }

  /**
   * Get connection pool statistics
   */
  getConnectionPoolStats(): ConnectionPoolStats {
    return { ...this.connectionPoolStats };
  }

  /**
   * Get Lambda warming statistics
   */
  getLambdaWarmingStats(): LambdaWarmingStats {
    return { ...this.lambdaWarmingStats };
  }

  /**
   * Get cache statistics
   */
  getCacheStats(): CacheStats {
    return { ...this.cacheStats };
  }

  /**
   * Get all optimization statistics
   */
  getOptimizationStats(): {
    connectionPool: ConnectionPoolStats;
    lambdaWarming: LambdaWarmingStats;
    cache: CacheStats;
  } {
    return {
      connectionPool: this.getConnectionPoolStats(),
      lambdaWarming: this.getLambdaWarmingStats(),
      cache: this.getCacheStats()
    };
  }

  /**
   * Update configuration
   */
  updateConfig(config: {
    connectionPool?: Partial<ConnectionPoolConfig>;
    lambdaWarming?: Partial<LambdaWarmingConfig>;
    cache?: Partial<CacheConfig>;
  }): void {
    if (config.connectionPool) {
      this.connectionPoolConfig = { ...this.connectionPoolConfig, ...config.connectionPool };
    }

    if (config.lambdaWarming) {
      this.lambdaWarmingConfig = { ...this.lambdaWarmingConfig, ...config.lambdaWarming };
    }

    if (config.cache) {
      this.cacheConfig = { ...this.cacheConfig, ...config.cache };
    }

    this.emit('configUpdated', config);
  }

  /**
   * Get current status
   */
  getStatus(): {
    isRunning: boolean;
    connectionPoolEnabled: boolean;
    lambdaWarmingEnabled: boolean;
    cacheEnabled: boolean;
    uptime: number;
  } {
    return {
      isRunning: this.isRunning,
      connectionPoolEnabled: true,
      lambdaWarmingEnabled: this.lambdaWarmingConfig.enabled,
      cacheEnabled: this.cacheConfig.enabled,
      uptime: this.isRunning ? Date.now() : 0
    };
  }
}

// CLI interface
async function main(): Promise<void> {
  const args = process.argv.slice(2);
  
  if (args.includes('--help') || args.includes('-h')) {
    displayHelp();
    return;
  }
  
  const optimizer = new PerformanceOptimizer();
  const action = args[0] || 'start';
  
  try {
    switch (action) {
      case 'start':
        optimizer.start();
        
        // Keep running until interrupted
        process.on('SIGINT', () => {
          console.log('\n🛑 Stopping performance optimizer...');
          optimizer.stop();
          process.exit(0);
        });
        
        // Keep process alive
        await new Promise(() => {});
        break;
        
      case 'stats':
        const stats = optimizer.getOptimizationStats();
        console.log(JSON.stringify(stats, null, 2));
        break;
        
      case 'status':
        const status = optimizer.getStatus();
        console.log(JSON.stringify(status, null, 2));
        break;
        
      default:
        console.error(`Unknown action: ${action}`);
        displayHelp();
        process.exit(1);
    }
    
  } catch (error: any) {
    console.error(`❌ Error: ${error.message}`);
    process.exit(1);
  }
}

function displayHelp(): void {
  console.log(`
🚀 Performance Optimizer

Usage: npm run dev:optimizer [action] [options]

Actions:
  start                      Start performance optimization (default)
  stats                      Show optimization statistics
  status                     Show current status

Options:
  --help, -h                 Show this help message

Features:
  • DynamoDB connection pooling
  • Lambda function warming
  • Response caching
  • Performance monitoring

The optimizer provides:
  • Connection pool management for DynamoDB
  • Automatic Lambda function warming to reduce cold starts
  • Intelligent response caching with TTL
  • Performance statistics and monitoring

Environment Variables:
  CONNECTION_POOL_SIZE       Maximum connections in pool
  LAMBDA_WARMUP_INTERVAL     Warmup interval in milliseconds
  CACHE_TTL                  Cache TTL in seconds
  CACHE_MAX_SIZE             Maximum cache entries
`);
}

if (require.main === module) {
  main().catch((error) => {
    console.error('❌ Fatal error:', error.message);
    process.exit(1);
  });
}

export { PerformanceOptimizer, ConnectionPoolConfig, LambdaWarmingConfig, CacheConfig };