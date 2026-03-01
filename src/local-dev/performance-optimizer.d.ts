#!/usr/bin/env ts-node
/**
 * Performance Optimizer
 * Implements connection pooling, Lambda warming, and response caching
 */
import { EventEmitter } from 'events';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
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
    warmupInterval: number;
    concurrency: number;
    payload: any;
    timeout: number;
}
interface CacheConfig {
    enabled: boolean;
    ttl: number;
    maxSize: number;
    cleanupInterval: number;
    excludePatterns: string[];
    includePatterns: string[];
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
export declare class PerformanceOptimizer extends EventEmitter {
    private config;
    private connectionPool;
    private connectionPoolConfig;
    private lambdaWarmingConfig;
    private cacheConfig;
    private cache;
    private connectionPoolStats;
    private lambdaWarmingStats;
    private cacheStats;
    private warmupInterval?;
    private cacheCleanupInterval?;
    private isRunning;
    constructor(options?: {
        connectionPool?: Partial<ConnectionPoolConfig>;
        lambdaWarming?: Partial<LambdaWarmingConfig>;
        cache?: Partial<CacheConfig>;
    });
    /**
     * Initialize statistics
     */
    private initializeStats;
    /**
     * Start performance optimization
     */
    start(): void;
    /**
     * Stop performance optimization
     */
    stop(): void;
    /**
     * Initialize DynamoDB connection pool
     */
    private initializeConnectionPool;
    /**
     * Create a new DynamoDB client
     */
    private createDynamoDBClient;
    /**
     * Get a connection from the pool
     */
    getConnection(): Promise<DynamoDBDocumentClient>;
    /**
     * Release a connection back to the pool
     */
    releaseConnection(client: DynamoDBDocumentClient): void;
    /**
     * Check if connection is idle
     */
    private isConnectionIdle;
    /**
     * Mark connection as active
     */
    private markConnectionActive;
    /**
     * Mark connection as idle
     */
    private markConnectionIdle;
    /**
     * Update average acquire time
     */
    private updateAverageAcquireTime;
    /**
     * Close connection pool
     */
    private closeConnectionPool;
    /**
     * Start Lambda warming
     */
    private startLambdaWarming;
    /**
     * Warmup Lambda functions
     */
    private warmupLambdaFunctions;
    /**
     * Warmup a single Lambda function
     */
    private warmupLambdaFunction;
    /**
     * Update average warmup time
     */
    private updateAverageWarmupTime;
    /**
     * Start cache cleanup
     */
    private startCacheCleanup;
    /**
     * Get cached response
     */
    getCachedResponse(key: string): any | null;
    /**
     * Set cached response
     */
    setCachedResponse(key: string, value: any, ttl?: number): void;
    /**
     * Check if key should be cached
     */
    private shouldCache;
    /**
     * Evict oldest cache entry
     */
    private evictOldestEntry;
    /**
     * Cleanup expired cache entries
     */
    private cleanupCache;
    /**
     * Update cache statistics
     */
    private updateCacheStats;
    /**
     * Clear cache
     */
    clearCache(): void;
    /**
     * Get connection pool statistics
     */
    getConnectionPoolStats(): ConnectionPoolStats;
    /**
     * Get Lambda warming statistics
     */
    getLambdaWarmingStats(): LambdaWarmingStats;
    /**
     * Get cache statistics
     */
    getCacheStats(): CacheStats;
    /**
     * Get all optimization statistics
     */
    getOptimizationStats(): {
        connectionPool: ConnectionPoolStats;
        lambdaWarming: LambdaWarmingStats;
        cache: CacheStats;
    };
    /**
     * Update configuration
     */
    updateConfig(config: {
        connectionPool?: Partial<ConnectionPoolConfig>;
        lambdaWarming?: Partial<LambdaWarmingConfig>;
        cache?: Partial<CacheConfig>;
    }): void;
    /**
     * Get current status
     */
    getStatus(): {
        isRunning: boolean;
        connectionPoolEnabled: boolean;
        lambdaWarmingEnabled: boolean;
        cacheEnabled: boolean;
        uptime: number;
    };
}
export { PerformanceOptimizer, ConnectionPoolConfig, LambdaWarmingConfig, CacheConfig };
