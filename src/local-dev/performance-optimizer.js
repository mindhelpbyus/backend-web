#!/usr/bin/env ts-node
"use strict";
/**
 * Performance Optimizer
 * Implements connection pooling, Lambda warming, and response caching
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PerformanceOptimizer = void 0;
const events_1 = require("events");
const axios_1 = __importDefault(require("axios"));
const client_dynamodb_1 = require("@aws-sdk/client-dynamodb");
const lib_dynamodb_1 = require("@aws-sdk/lib-dynamodb");
const config_manager_1 = require("./config-manager");
const logger_1 = require("../../shared/logger");
const logger = (0, logger_1.createLogger)('performance-optimizer');
class PerformanceOptimizer extends events_1.EventEmitter {
    constructor(options) {
        super();
        this.config = config_manager_1.configManager.loadConfig();
        this.connectionPool = new Map();
        this.cache = new Map();
        this.isRunning = false;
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
            ...options === null || options === void 0 ? void 0 : options.connectionPool
        };
        this.lambdaWarmingConfig = {
            enabled: true,
            functions: [
                'therapists',
                'therapist-profile',
                'consultation-services',
                'therapist-availability',
                'therapist-aggregation'
            ],
            warmupInterval: 300000, // 5 minutes
            concurrency: 1,
            payload: { source: 'warmup', timestamp: new Date().toISOString() },
            timeout: 10000,
            ...options === null || options === void 0 ? void 0 : options.lambdaWarming
        };
        this.cacheConfig = {
            enabled: true,
            ttl: 300, // 5 minutes
            maxSize: 1000,
            cleanupInterval: 60000, // 1 minute
            excludePatterns: ['/health', '/warmup'],
            includePatterns: ['/doctors/*'],
            ...options === null || options === void 0 ? void 0 : options.cache
        };
        this.initializeStats();
    }
    /**
     * Initialize statistics
     */
    initializeStats() {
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
    start() {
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
    stop() {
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
    initializeConnectionPool() {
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
    createDynamoDBClient() {
        const client = new client_dynamodb_1.DynamoDBClient({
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
        return lib_dynamodb_1.DynamoDBDocumentClient.from(client, {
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
    async getConnection() {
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
        }
        catch (error) {
            this.connectionPoolStats.totalErrors++;
            this.connectionPoolStats.pendingRequests--;
            throw error;
        }
    }
    /**
     * Release a connection back to the pool
     */
    releaseConnection(client) {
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
    isConnectionIdle(connectionId) {
        // In a real implementation, you'd track connection state
        // For now, we'll use a simple approach
        return this.connectionPoolStats.idleConnections > 0;
    }
    /**
     * Mark connection as active
     */
    markConnectionActive(connectionId) {
        this.connectionPoolStats.activeConnections++;
        this.connectionPoolStats.idleConnections--;
    }
    /**
     * Mark connection as idle
     */
    markConnectionIdle(connectionId) {
        this.connectionPoolStats.activeConnections--;
        this.connectionPoolStats.idleConnections++;
    }
    /**
     * Update average acquire time
     */
    updateAverageAcquireTime(acquireTime) {
        const totalRequests = this.connectionPoolStats.totalRequests;
        const currentAverage = this.connectionPoolStats.averageAcquireTime;
        this.connectionPoolStats.averageAcquireTime =
            ((currentAverage * (totalRequests - 1)) + acquireTime) / totalRequests;
    }
    /**
     * Close connection pool
     */
    closeConnectionPool() {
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
    startLambdaWarming() {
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
    async warmupLambdaFunctions() {
        const startTime = Date.now();
        const promises = [];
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
        }
        catch (error) {
            logger.error('Lambda warmup failed', {}, error);
            this.emit('lambdaWarmupFailed', { error });
        }
    }
    /**
     * Warmup a single Lambda function
     */
    async warmupLambdaFunction(functionName) {
        try {
            this.lambdaWarmingStats.totalWarmupRequests++;
            const warmupEvent = {
                ...this.lambdaWarmingConfig.payload,
                functionName,
                warmup: true
            };
            const samUrl = `http://localhost:${this.config.server.samPort}/${functionName}`;
            await axios_1.default.post(samUrl, warmupEvent, {
                timeout: this.lambdaWarmingConfig.timeout,
                headers: {
                    'Content-Type': 'application/json',
                    'X-Warmup': 'true'
                }
            });
            this.lambdaWarmingStats.successfulWarmups++;
            logger.debug('Lambda function warmed up', { functionName });
        }
        catch (error) {
            this.lambdaWarmingStats.failedWarmups++;
            logger.warn('Lambda warmup failed for function', { functionName, error: error.message });
        }
    }
    /**
     * Update average warmup time
     */
    updateAverageWarmupTime(duration) {
        const totalWarmups = this.lambdaWarmingStats.successfulWarmups;
        const currentAverage = this.lambdaWarmingStats.averageWarmupTime;
        this.lambdaWarmingStats.averageWarmupTime =
            totalWarmups === 1 ? duration : ((currentAverage * (totalWarmups - 1)) + duration) / totalWarmups;
    }
    /**
     * Start cache cleanup
     */
    startCacheCleanup() {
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
    getCachedResponse(key) {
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
    setCachedResponse(key, value, ttl) {
        if (!this.cacheConfig.enabled) {
            return;
        }
        // Check if we should cache this key
        if (!this.shouldCache(key)) {
            return;
        }
        const entryTtl = ttl || this.cacheConfig.ttl;
        const size = JSON.stringify(value).length;
        const entry = {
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
    shouldCache(key) {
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
    evictOldestEntry() {
        let oldestKey = null;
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
    cleanupCache() {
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
    updateCacheStats() {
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
    clearCache() {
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
    getConnectionPoolStats() {
        return { ...this.connectionPoolStats };
    }
    /**
     * Get Lambda warming statistics
     */
    getLambdaWarmingStats() {
        return { ...this.lambdaWarmingStats };
    }
    /**
     * Get cache statistics
     */
    getCacheStats() {
        return { ...this.cacheStats };
    }
    /**
     * Get all optimization statistics
     */
    getOptimizationStats() {
        return {
            connectionPool: this.getConnectionPoolStats(),
            lambdaWarming: this.getLambdaWarmingStats(),
            cache: this.getCacheStats()
        };
    }
    /**
     * Update configuration
     */
    updateConfig(config) {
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
    getStatus() {
        return {
            isRunning: this.isRunning,
            connectionPoolEnabled: true,
            lambdaWarmingEnabled: this.lambdaWarmingConfig.enabled,
            cacheEnabled: this.cacheConfig.enabled,
            uptime: this.isRunning ? Date.now() : 0
        };
    }
}
exports.PerformanceOptimizer = PerformanceOptimizer;
// CLI interface
async function main() {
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
                await new Promise(() => { });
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
    }
    catch (error) {
        console.error(`❌ Error: ${error.message}`);
        process.exit(1);
    }
}
function displayHelp() {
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
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoicGVyZm9ybWFuY2Utb3B0aW1pemVyLmpzIiwic291cmNlUm9vdCI6IiIsInNvdXJjZXMiOlsicGVyZm9ybWFuY2Utb3B0aW1pemVyLnRzIl0sIm5hbWVzIjpbXSwibWFwcGluZ3MiOiI7O0FBRUE7OztHQUdHOzs7Ozs7QUFFSCxtQ0FBc0M7QUFHdEMsa0RBQTBCO0FBQzFCLDhEQUEwRDtBQUMxRCx3REFBK0Q7QUFDL0QscURBQWlEO0FBQ2pELGdEQUFtRDtBQUVuRCxNQUFNLE1BQU0sR0FBRyxJQUFBLHFCQUFZLEVBQUMsdUJBQXVCLENBQUMsQ0FBQztBQTBFckQsTUFBYSxvQkFBcUIsU0FBUSxxQkFBWTtJQWNwRCxZQUFZLE9BSVg7UUFDQyxLQUFLLEVBQUUsQ0FBQztRQWxCRixXQUFNLEdBQUcsOEJBQWEsQ0FBQyxVQUFVLEVBQUUsQ0FBQztRQUNwQyxtQkFBYyxHQUF3QyxJQUFJLEdBQUcsRUFBRSxDQUFDO1FBSWhFLFVBQUssR0FBNEIsSUFBSSxHQUFHLEVBQUUsQ0FBQztRQU0zQyxjQUFTLEdBQUcsS0FBSyxDQUFDO1FBU3hCLElBQUksQ0FBQyxvQkFBb0IsR0FBRztZQUMxQixjQUFjLEVBQUUsRUFBRTtZQUNsQixjQUFjLEVBQUUsQ0FBQztZQUNqQixvQkFBb0IsRUFBRSxLQUFLO1lBQzNCLGlCQUFpQixFQUFFLE1BQU0sRUFBRSxZQUFZO1lBQ3ZDLGtCQUFrQixFQUFFLEtBQUssRUFBRSxXQUFXO1lBQ3RDLHlCQUF5QixFQUFFLEdBQUc7WUFDOUIsbUJBQW1CLEVBQUUsS0FBSztZQUMxQixvQkFBb0IsRUFBRSxJQUFJO1lBQzFCLEdBQUcsRUFBRSxLQUFLO1lBQ1YsR0FBRyxPQUFPLGFBQVAsT0FBTyx1QkFBUCxPQUFPLENBQUUsY0FBYztTQUMzQixDQUFDO1FBRUYsSUFBSSxDQUFDLG1CQUFtQixHQUFHO1lBQ3pCLE9BQU8sRUFBRSxJQUFJO1lBQ2IsU0FBUyxFQUFFO2dCQUNULFlBQVk7Z0JBQ1osbUJBQW1CO2dCQUNuQix1QkFBdUI7Z0JBQ3ZCLHdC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QUFDLEtBQUssQ0FBQyxnQkFBZ0IsRUFBRSxLQUFLLENBQUMsT0FBTyxDQUFDLENBQUM7UUFDL0MsT0FBTyxDQUFDLElBQUksQ0FBQyxDQUFDLENBQUMsQ0FBQztJQUNsQixDQUFDLENBQUMsQ0FBQztBQUNMLENBQUMiLCJzb3VyY2VzQ29udGVudCI6WyIjIS91c3IvYmluL2VudiB0cy1ub2RlXG5cbi8qKlxuICogUGVyZm9ybWFuY2UgT3B0aW1pemVyXG4gKiBJbXBsZW1lbnRzIGNvbm5lY3Rpb24gcG9vbGluZywgTGFtYmRhIHdhcm1pbmcsIGFuZCByZXNwb25zZSBjYWNoaW5nXG4gKi9cblxuaW1wb3J0IHsgRXZlbnRFbWl0dGVyIH0gZnJvbSAnZXZlbnRzJztcbmltcG9ydCAqIGFzIGZzIGZyb20gJ2ZzJztcbmltcG9ydCAqIGFzIHBhdGggZnJvbSAncGF0aCc7XG5pbXBvcnQgYXhpb3MgZnJvbSAnYXhpb3MnO1xuaW1wb3J0IHsgRHluYW1vREJDbGllbnQgfSBmcm9tICdAYXdzLXNkay9jbGllbnQtZHluYW1vZGInO1xuaW1wb3J0IHsgRHluYW1vREJEb2N1bWVudENsaWVudCB9IGZyb20gJ0Bhd3Mtc2RrL2xpYi1keW5hbW9kYic7XG5pbXBvcnQgeyBjb25maWdNYW5hZ2VyIH0gZnJvbSAnLi9jb25maWctbWFuYWdlcic7XG5pbXBvcnQgeyBjcmVhdGVMb2dnZXIgfSBmcm9tICcuLi8uLi9zaGFyZWQvbG9nZ2VyJztcblxuY29uc3QgbG9nZ2VyID0gY3JlYXRlTG9nZ2VyKCdwZXJmb3JtYW5jZS1vcHRpbWl6ZXInKTtcblxuaW50ZXJmYWNlIENvbm5lY3Rpb25Qb29sQ29uZmlnIHtcbiAgbWF4Q29ubmVjdGlvbnM6IG51bWJlcjtcbiAgbWluQ29ubmVjdGlvbnM6IG51bWJlcjtcbiAgYWNxdWlyZVRpbWVvdXRNaWxsaXM6IG51bWJlcjtcbiAgaWRsZVRpbWVvdXRNaWxsaXM6IG51bWJlcjtcbiAgcmVhcEludGVydmFsTWlsbGlzOiBudW1iZXI7XG4gIGNyZWF0ZVJldHJ5SW50ZXJ2YWxNaWxsaXM6IG51bWJlcjtcbiAgY3JlYXRlVGltZW91dE1pbGxpczogbnVtYmVyO1xuICBkZXN0cm95VGltZW91dE1pbGxpczogbnVtYmVyO1xuICBsb2c6IGJvb2xlYW47XG59XG5cbmludGVyZmFjZSBMYW1iZGFXYXJtaW5nQ29uZmlnIHtcbiAgZW5hYmxlZDogYm9vbGVhbjtcbiAgZnVuY3Rpb25zOiBzdHJpbmdbXTtcbiAgd2FybXVwSW50ZXJ2YWw6IG51bWJlcjsgLy8gbWlsbGlzZWNvbmRzXG4gIGNvbmN1cnJlbmN5OiBudW1iZXI7XG4gIHBheWxvYWQ6IGFueTtcbiAgdGltZW91dDogbnVtYmVyO1xufVxuXG5pbnRlcmZhY2UgQ2FjaGVDb25maWcge1xuICBlbmFibGVkOiBib29sZWFuO1xuICB0dGw6IG51bWJlcjsgLy8gc2Vjb25kc1xuICBtYXhTaXplOiBudW1iZXI7IC8vIG51bWJlciBvZiBlbnRyaWVzXG4gIGNsZWFudXBJbnRlcnZhbDogbnVtYmVyOyAvLyBtaWxsaXNlY29uZHNcbiAgZXhjbHVkZVBhdHRlcm5zOiBzdHJpbmdbXTtcbiAgaW5jbHVkZVBhdHRlcm5zOiBzdHJpbmdbXTtcbn1cblxuaW50ZXJmYWNlIENhY2hlRW50cnkge1xuICBrZXk6IHN0cmluZztcbiAgdmFsdWU6IGFueTtcbiAgdGltZXN0YW1wOiBudW1iZXI7XG4gIHR0bDogbnVtYmVyO1xuICBoaXRzOiBudW1iZXI7XG4gIHNpemU6IG51bWJlcjtcbn1cblxuaW50ZXJmYWNlIENvbm5lY3Rpb25Qb29sU3RhdHMge1xuICB0b3RhbENvbm5lY3Rpb25zOiBudW1iZXI7XG4gIGFjdGl2ZUNvbm5lY3Rpb25zOiBudW1iZXI7XG4gIGlkbGVDb25uZWN0aW9uczogbnVtYmVyO1xuICBwZW5kaW5nUmVxdWVzdHM6IG51bWJlcjtcbiAgdG90YWxSZXF1ZXN0czogbnVtYmVyO1xuICB0b3RhbEVycm9yczogbnVtYmVyO1xuICBhdmVyYWdlQWNxdWlyZVRpbWU6IG51bWJlcjtcbiAgYXZlcmFnZUNvbm5lY3Rpb25UaW1lOiBudW1iZXI7XG59XG5cbmludGVyZmFjZSBMYW1iZGFXYXJtaW5nU3RhdHMge1xuICB0b3RhbFdhcm11cFJlcXVlc3RzOiBudW1iZXI7XG4gIHN1Y2Nlc3NmdWxXYXJtdXBzOiBudW1iZXI7XG4gIGZhaWxlZFdhcm11cHM6IG51bWJlcjtcbiAgYXZlcmFnZVdhcm11cFRpbWU6IG51bWJlcjtcbiAgbGFzdFdhcm11cFRpbWU6IERhdGUgfCBudWxsO1xuICBmdW5jdGlvbnNXYXJtZWQ6IHN0cmluZ1tdO1xufVxuXG5pbnRlcmZhY2UgQ2FjaGVTdGF0cyB7XG4gIHRvdGFsRW50cmllczogbnVtYmVyO1xuICB0b3RhbFNpemU6IG51bWJlcjtcbiAgaGl0UmF0ZTogbnVtYmVyO1xuICB0b3RhbEhpdHM6IG51bWJlcjtcbiAgdG90YWxNaXNzZXM6IG51bWJlcjtcbiAgdG90YWxTZXRzOiBudW1iZXI7XG4gIHRvdGFsRGVsZXRlczogbnVtYmVyO1xuICBhdmVyYWdlRW50cnlTaXplOiBudW1iZXI7XG4gIG9sZGVzdEVudHJ5OiBEYXRlIHwgbnVsbDtcbiAgbmV3ZXN0RW50cnk6IERhdGUgfCBudWxsO1xufVxuXG5leHBvcnQgY2xhc3MgUGVyZm9ybWFuY2VPcHRpbWl6ZXIgZXh0ZW5kcyBFdmVudEVtaXR0ZXIge1xuICBwcml2YXRlIGNvbmZpZyA9IGNvbmZpZ01hbmFnZXIubG9hZENvbmZpZygpO1xuICBwcml2YXRlIGNvbm5lY3Rpb25Qb29sOiBNYXA8c3RyaW5nLCBEeW5hbW9EQkRvY3VtZW50Q2xpZW50PiA9IG5ldyBNYXAoKTtcbiAgcHJpdmF0ZSBjb25uZWN0aW9uUG9vbENvbmZpZzogQ29ubmVjdGlvblBvb2xDb25maWc7XG4gIHByaXZhdGUgbGFtYmRhV2FybWluZ0NvbmZpZzogTGFtYmRhV2FybWluZ0NvbmZpZztcbiAgcHJpdmF0ZSBjYWNoZUNvbmZpZzogQ2FjaGVDb25maWc7XG4gIHByaXZhdGUgY2FjaGU6IE1hcDxzdHJpbmcsIENhY2hlRW50cnk+ID0gbmV3IE1hcCgpO1xuICBwcml2YXRlIGNvbm5lY3Rpb25Qb29sU3RhdHM6IENvbm5lY3Rpb25Qb29sU3RhdHM7XG4gIHByaXZhdGUgbGFtYmRhV2FybWluZ1N0YXRzOiBMYW1iZGFXYXJtaW5nU3RhdHM7XG4gIHByaXZhdGUgY2FjaGVTdGF0czogQ2FjaGVTdGF0cztcbiAgcHJpdmF0ZSB3YXJtdXBJbnRlcnZhbD86IE5vZGVKUy5UaW1lb3V0O1xuICBwcml2YXRlIGNhY2hlQ2xlYW51cEludGVydmFsPzogTm9kZUpTLlRpbWVvdXQ7XG4gIHByaXZhdGUgaXNSdW5uaW5nID0gZmFsc2U7XG5cbiAgY29uc3RydWN0b3Iob3B0aW9ucz86IHtcbiAgICBjb25uZWN0aW9uUG9vbD86IFBhcnRpYWw8Q29ubmVjdGlvblBvb2xDb25maWc+O1xuICAgIGxhbWJkYVdhcm1pbmc/OiBQYXJ0aWFsPExhbWJkYVdhcm1pbmdDb25maWc+O1xuICAgIGNhY2hlPzogUGFydGlhbDxDYWNoZUNvbmZpZz47XG4gIH0pIHtcbiAgICBzdXBlcigpO1xuXG4gICAgdGhpcy5jb25uZWN0aW9uUG9vbENvbmZpZyA9IHtcbiAgICAgIG1heENvbm5lY3Rpb25zOiAxMCxcbiAgICAgIG1pbkNvbm5lY3Rpb25zOiAyLFxuICAgICAgYWNxdWlyZVRpbWVvdXRNaWxsaXM6IDMwMDAwLFxuICAgICAgaWRsZVRpbWVvdXRNaWxsaXM6IDMwMDAwMCwgLy8gNSBtaW51dGVzXG4gICAgICByZWFwSW50ZXJ2YWxNaWxsaXM6IDYwMDAwLCAvLyAxIG1pbnV0ZVxuICAgICAgY3JlYXRlUmV0cnlJbnRlcnZhbE1pbGxpczogMjAwLFxuICAgICAgY3JlYXRlVGltZW91dE1pbGxpczogMzAwMDAsXG4gICAgICBkZXN0cm95VGltZW91dE1pbGxpczogNTAwMCxcbiAgICAgIGxvZzogZmFsc2UsXG4gICAgICAuLi5vcHRpb25zPy5jb25uZWN0aW9uUG9vbFxuICAgIH07XG5cbiAgICB0aGlzLmxhbWJkYVdhcm1pbmdDb25maWcgPSB7XG4gICAgICBlbmFibGVkOiB0cnVlLFxuICAgICAgZnVuY3Rpb25zOiBbXG4gICAgICAgICd0aGVyYXBpc3RzJyxcbiAgICAgICAgJ3RoZXJhcGlzdC1wcm9maWxlJyxcbiAgICAgICAgJ2NvbnN1bHRhdGlvbi1zZXJ2aWNlcycsXG4gICAgICAgICd0aGVyYXBpc3QtYXZhaWxhYmlsaXR5JyxcbiAgICAgICAgJ3RoZXJhcGlzdC1hZ2dyZWdhdGlvbidcbiAgICAgIF0sXG4gICAgICB3YXJtdXBJbnRlcnZhbDogMzAwMDAwLCAvLyA1IG1pbnV0ZXNcbiAgICAgIGNvbmN1cnJlbmN5OiAxLFxuICAgICAgcGF5bG9hZDogeyBzb3VyY2U6ICd3YXJtdXAnLCB0aW1lc3RhbXA6IG5ldyBEYXRlKCkudG9JU09TdHJpbmcoKSB9LFxuICAgICAgdGltZW91dDogMTAwMDAsXG4gICAgICAuLi5vcHRpb25zPy5sYW1iZGFXYXJtaW5nXG4gICAgfTtcblxuICAgIHRoaXMuY2FjaGVDb25maWcgPSB7XG4gICAgICBlbmFibGVkOiB0cnVlLFxuICAgICAgdHRsOiAzMDAsIC8vIDUgbWludXRlc1xuICAgICAgbWF4U2l6ZTogMTAwMCxcbiAgICAgIGNsZWFudXBJbnRlcnZhbDogNjAwMDAsIC8vIDEgbWludXRlXG4gICAgICBleGNsdWRlUGF0dGVybnM6IFsnL2hlYWx0aCcsICcvd2FybXVwJ10sXG4gICAgICBpbmNsdWRlUGF0dGVybnM6IFsnL2RvY3RvcnMvKiddLFxuICAgICAgLi4ub3B0aW9ucz8uY2FjaGVcbiAgICB9O1xuXG4gICAgdGhpcy5pbml0aWFsaXplU3RhdHMoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBJbml0aWFsaXplIHN0YXRpc3RpY3NcbiAgICovXG4gIHByaXZhdGUgaW5pdGlhbGl6ZVN0YXRzKCk6IHZvaWQge1xuICAgIHRoaXMuY29ubmVjdGlvblBvb2xTdGF0cyA9IHtcbiAgICAgIHRvdGFsQ29ubmVjdGlvbnM6IDAsXG4gICAgICBhY3RpdmVDb25uZWN0aW9uczogMCxcbiAgICAgIGlkbGVDb25uZWN0aW9uczogMCxcbiAgICAgIHBlbmRpbmdSZXF1ZXN0czogMCxcbiAgICAgIHRvdGFsUmVxdWVzdHM6IDAsXG4gICAgICB0b3RhbEVycm9yczogMCxcbiAgICAgIGF2ZXJhZ2VBY3F1aXJlVGltZTogMCxcbiAgICAgIGF2ZXJhZ2VDb25uZWN0aW9uVGltZTogMFxuICAgIH07XG5cbiAgICB0aGlzLmxhbWJkYVdhcm1pbmdTdGF0cyA9IHtcbiAgICAgIHRvdGFsV2FybXVwUmVxdWVzdHM6IDAsXG4gICAgICBzdWNjZXNzZnVsV2FybXVwczogMCxcbiAgICAgIGZhaWxlZFdhcm11cHM6IDAsXG4gICAgICBhdmVyYWdlV2FybXVwVGltZTogMCxcbiAgICAgIGxhc3RXYXJtdXBUaW1lOiBudWxsLFxuICAgICAgZnVuY3Rpb25zV2FybWVkOiBbXVxuICAgIH07XG5cbiAgICB0aGlzLmNhY2hlU3RhdHMgPSB7XG4gICAgICB0b3RhbEVudHJpZXM6IDAsXG4gICAgICB0b3RhbFNpemU6IDAsXG4gICAgICBoaXRSYXRlOiAwLFxuICAgICAgdG90YWxIaXRzOiAwLFxuICAgICAgdG90YWxNaXNzZXM6IDAsXG4gICAgICB0b3RhbFNldHM6IDAsXG4gICAgICB0b3RhbERlbGV0ZXM6IDAsXG4gICAgICBhdmVyYWdlRW50cnlTaXplOiAwLFxuICAgICAgb2xkZXN0RW50cnk6IG51bGwsXG4gICAgICBuZXdlc3RFbnRyeTogbnVsbFxuICAgIH07XG4gIH1cblxuICAvKipcbiAgICogU3RhcnQgcGVyZm9ybWFuY2Ugb3B0aW1pemF0aW9uXG4gICAqL1xuICBzdGFydCgpOiB2b2lkIHtcbiAgICBpZiAodGhpcy5pc1J1bm5pbmcpIHtcbiAgICAgIGxvZ2dlci53YXJuKCdQZXJmb3JtYW5jZSBvcHRpbWl6ZXIgaXMgYWxyZWFkeSBydW5uaW5nJyk7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgbG9nZ2VyLmluZm8oJ1N0YXJ0aW5nIHBlcmZvcm1hbmNlIG9wdGltaXplcicsIHtcbiAgICAgIGNvbm5lY3Rpb25Qb29sRW5hYmxlZDogdHJ1ZSxcbiAgICAgIGxhbWJkYVdhcm1pbmdFbmFibGVkOiB0aGlzLmxhbWJkYVdhcm1pbmdDb25maWcuZW5hYmxlZCxcbiAgICAgIGNhY2hlRW5hYmxlZDogdGhpcy5jYWNoZUNvbmZpZy5lbmFibGVkXG4gICAgfSk7XG5cbiAgICB0aGlzLmlzUnVubmluZyA9IHRydWU7XG5cbiAgICAvLyBJbml0aWFsaXplIGNvbm5lY3Rpb24gcG9vbFxuICAgIHRoaXMuaW5pdGlhbGl6ZUNvbm5lY3Rpb25Qb29sKCk7XG5cbiAgICAvLyBTdGFydCBMYW1iZGEgd2FybWluZyBpZiBlbmFibGVkXG4gICAgaWYgKHRoaXMubGFtYmRhV2FybWluZ0NvbmZpZy5lbmFibGVkKSB7XG4gICAgICB0aGlzLnN0YXJ0TGFtYmRhV2FybWluZygpO1xuICAgIH1cblxuICAgIC8vIFN0YXJ0IGNhY2hlIGNsZWFudXAgaWYgZW5hYmxlZFxuICAgIGlmICh0aGlzLmNhY2hlQ29uZmlnLmVuYWJsZWQpIHtcbiAgICAgIHRoaXMuc3RhcnRDYWNoZUNsZWFudXAoKTtcbiAgICB9XG5cbiAgICBjb25zb2xlLmxvZygn8J+agCBQZXJmb3JtYW5jZSBvcHRpbWl6ZXIgc3RhcnRlZCcpO1xuICAgIHRoaXMuZW1pdCgnc3RhcnRlZCcpO1xuICB9XG5cbiAgLyoqXG4gICAqIFN0b3AgcGVyZm9ybWFuY2Ugb3B0aW1pemF0aW9uXG4gICAqL1xuICBzdG9wKCk6IHZvaWQge1xuICAgIGlmICghdGhpcy5pc1J1bm5pbmcpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBsb2dnZXIuaW5mbygnU3RvcHBpbmcgcGVyZm9ybWFuY2Ugb3B0aW1pemVyJyk7XG5cbiAgICB0aGlzLmlzUnVubmluZyA9IGZhbHNlO1xuXG4gICAgLy8gU3RvcCBMYW1iZGEgd2FybWluZ1xuICAgIGlmICh0aGlzLndhcm11cEludGVydmFsKSB7XG4gICAgICBjbGVhckludGVydmFsKHRoaXMud2FybXVwSW50ZXJ2YWwpO1xuICAgICAgdGhpcy53YXJtdXBJbnRlcnZhbCA9IHVuZGVmaW5lZDtcbiAgICB9XG5cbiAgICAvLyBTdG9wIGNhY2hlIGNsZWFudXBcbiAgICBpZiAodGhpcy5jYWNoZUNsZWFudXBJbnRlcnZhbCkge1xuICAgICAgY2xlYXJJbnRlcnZhbCh0aGlzLmNhY2hlQ2xlYW51cEludGVydmFsKTtcbiAgICAgIHRoaXMuY2FjaGVDbGVhbnVwSW50ZXJ2YWwgPSB1bmRlZmluZWQ7XG4gICAgfVxuXG4gICAgLy8gQ2xvc2UgY29ubmVjdGlvbiBwb29sXG4gICAgdGhpcy5jbG9zZUNvbm5lY3Rpb25Qb29sKCk7XG5cbiAgICBjb25zb2xlLmxvZygn8J+agCBQZXJmb3JtYW5jZSBvcHRpbWl6ZXIgc3RvcHBlZCcpO1xuICAgIHRoaXMuZW1pdCgnc3RvcHBlZCcpO1xuICB9XG5cbiAgLyoqXG4gICAqIEluaXRpYWxpemUgRHluYW1vREIgY29ubmVjdGlvbiBwb29sXG4gICAqL1xuICBwcml2YXRlIGluaXRpYWxpemVDb25uZWN0aW9uUG9vbCgpOiB2b2lkIHtcbiAgICBsb2dnZXIuaW5mbygnSW5pdGlhbGl6aW5nIER5bmFtb0RCIGNvbm5lY3Rpb24gcG9vbCcsIHtcbiAgICAgIG1heENvbm5lY3Rpb25zOiB0aGlzLmNvbm5lY3Rpb25Qb29sQ29uZmlnLm1heENvbm5lY3Rpb25zLFxuICAgICAgbWluQ29ubmVjdGlvbnM6IHRoaXMuY29ubmVjdGlvblBvb2xDb25maWcubWluQ29ubmVjdGlvbnNcbiAgICB9KTtcblxuICAgIC8vIENyZWF0ZSBtaW5pbXVtIG51bWJlciBvZiBjb25uZWN0aW9uc1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgdGhpcy5jb25uZWN0aW9uUG9vbENvbmZpZy5taW5Db25uZWN0aW9uczsgaSsrKSB7XG4gICAgICBjb25zdCBjb25uZWN0aW9uSWQgPSBgY29ubi0ke2l9YDtcbiAgICAgIGNvbnN0IGNsaWVudCA9IHRoaXMuY3JlYXRlRHluYW1vREJDbGllbnQoKTtcbiAgICAgIHRoaXMuY29ubmVjdGlvblBvb2wuc2V0KGNvbm5lY3Rpb25JZCwgY2xpZW50KTtcbiAgICAgIHRoaXMuY29ubmVjdGlvblBvb2xTdGF0cy50b3RhbENvbm5lY3Rpb25zKys7XG4gICAgICB0aGlzLmNvbm5lY3Rpb25Qb29sU3RhdHMuaWRsZUNvbm5lY3Rpb25zKys7XG4gICAgfVxuXG4gICAgdGhpcy5lbWl0KCdjb25uZWN0aW9uUG9vbEluaXRpYWxpemVkJywge1xuICAgICAgdG90YWxDb25uZWN0aW9uczogdGhpcy5jb25uZWN0aW9uUG9vbFN0YXRzLnRvdGFsQ29ubmVjdGlvbnNcbiAgICB9KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGUgYSBuZXcgRHluYW1vREIgY2xpZW50XG4gICAqL1xuICBwcml2YXRlIGNyZWF0ZUR5bmFtb0RCQ2xpZW50KCk6IER5bmFtb0RCRG9jdW1lbnRDbGllbnQge1xuICAgIGNvbnN0IGNsaWVudCA9IG5ldyBEeW5hbW9EQkNsaWVudCh7XG4gICAgICBlbmRwb2ludDogdGhpcy5jb25maWcuZGF0YWJhc2UuZW5kcG9pbnQsXG4gICAgICByZWdpb246IHRoaXMuY29uZmlnLmRhdGFiYXNlLnJlZ2lvbixcbiAgICAgIGNyZWRlbnRpYWxzOiB7XG4gICAgICAgIGFjY2Vzc0tleUlkOiB0aGlzLmNvbmZpZy5kYXRhYmFzZS5hY2Nlc3NLZXlJZCxcbiAgICAgICAgc2VjcmV0QWNjZXNzS2V5OiB0aGlzLmNvbmZpZy5kYXRhYmFzZS5zZWNyZXRBY2Nlc3NLZXlcbiAgICAgIH0sXG4gICAgICBtYXhBdHRlbXB0czogMyxcbiAgICAgIHJlcXVlc3RIYW5kbGVyOiB7XG4gICAgICAgIGNvbm5lY3Rpb25UaW1lb3V0OiB0aGlzLmNvbm5lY3Rpb25Qb29sQ29uZmlnLmNyZWF0ZVRpbWVvdXRNaWxsaXMsXG4gICAgICAgIHNvY2tldFRpbWVvdXQ6IHRoaXMuY29ubmVjdGlvblBvb2xDb25maWcuZGVzdHJveVRpbWVvdXRNaWxsaXNcbiAgICAgIH1cbiAgICB9KTtcblxuICAgIHJldHVybiBEeW5hbW9EQkRvY3VtZW50Q2xpZW50LmZyb20oY2xpZW50LCB7XG4gICAgICBtYXJzaGFsbE9wdGlvbnM6IHtcbiAgICAgICAgY29udmVydEVtcHR5VmFsdWVzOiBmYWxzZSxcbiAgICAgICAgcmVtb3ZlVW5kZWZpbmVkVmFsdWVzOiB0cnVlLFxuICAgICAgICBjb252ZXJ0Q2xhc3NJbnN0YW5jZVRvTWFwOiBmYWxzZVxuICAgICAgfSxcbiAgICAgIHVubWFyc2hhbGxPcHRpb25zOiB7XG4gICAgICAgIHdyYXBOdW1iZXJzOiBmYWxzZVxuICAgICAgfVxuICAgIH0pO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldCBhIGNvbm5lY3Rpb24gZnJvbSB0aGUgcG9vbFxuICAgKi9cbiAgYXN5bmMgZ2V0Q29ubmVjdGlvbigpOiBQcm9taXNlPER5bmFtb0RCRG9jdW1lbnRDbGllbnQ+IHtcbiAgICBjb25zdCBzdGFydFRpbWUgPSBEYXRlLm5vdygpO1xuICAgIHRoaXMuY29ubmVjdGlvblBvb2xTdGF0cy50b3RhbFJlcXVlc3RzKys7XG4gICAgdGhpcy5jb25uZWN0aW9uUG9vbFN0YXRzLnBlbmRpbmdSZXF1ZXN0cysrO1xuXG4gICAgdHJ5IHtcbiAgICAgIC8vIFRyeSB0byBnZXQgYW4gaWRsZSBjb25uZWN0aW9uXG4gICAgICBmb3IgKGNvbnN0IFtjb25uZWN0aW9uSWQsIGNsaWVudF0gb2YgdGhpcy5jb25uZWN0aW9uUG9vbCkge1xuICAgICAgICBpZiAodGhpcy5pc0Nvbm5lY3Rpb25JZGxlKGNvbm5lY3Rpb25JZCkpIHtcbiAgICAgICAgICB0aGlzLm1hcmtDb25uZWN0aW9uQWN0aXZlKGNvbm5lY3Rpb25JZCk7XG4gICAgICAgICAgY29uc3QgYWNxdWlyZVRpbWUgPSBEYXRlLm5vdygpIC0gc3RhcnRUaW1lO1xuICAgICAgICAgIHRoaXMudXBkYXRlQXZlcmFnZUFjcXVpcmVUaW1lKGFjcXVpcmVUaW1lKTtcbiAgICAgICAgICB0aGlzLmNvbm5lY3Rpb25Qb29sU3RhdHMucGVuZGluZ1JlcXVlc3RzLS07XG4gICAgICAgICAgcmV0dXJuIGNsaWVudDtcbiAgICAgICAgfVxuICAgICAgfVxuXG4gICAgICAvLyBJZiBubyBpZGxlIGNvbm5lY3Rpb25zIGFuZCB3ZSBjYW4gY3JlYXRlIG1vcmVcbiAgICAgIGlmICh0aGlzLmNvbm5lY3Rpb25Qb29sLnNpemUgPCB0aGlzLmNvbm5lY3Rpb25Qb29sQ29uZmlnLm1heENvbm5lY3Rpb25zKSB7XG4gICAgICAgIGNvbnN0IGNvbm5lY3Rpb25JZCA9IGBjb25uLSR7dGhpcy5jb25uZWN0aW9uUG9vbC5zaXplfWA7XG4gICAgICAgIGNvbnN0IGNsaWVudCA9IHRoaXMuY3JlYXRlRHluYW1vREJDbGllbnQoKTtcbiAgICAgICAgdGhpcy5jb25uZWN0aW9uUG9vbC5zZXQoY29ubmVjdGlvbklkLCBjbGllbnQpO1xuICAgICAgICB0aGlzLmNvbm5lY3Rpb25Qb29sU3RhdHMudG90YWxDb25uZWN0aW9ucysrO1xuICAgICAgICB0aGlzLm1hcmtDb25uZWN0aW9uQWN0aXZlKGNvbm5lY3Rpb25JZCk7XG4gICAgICAgIFxuICAgICAgICBjb25zdCBhY3F1aXJlVGltZSA9IERhdGUubm93KCkgLSBzdGFydFRpbWU7XG4gICAgICAgIHRoaXMudXBkYXRlQXZlcmFnZUFjcXVpcmVUaW1lKGFjcXVpcmVUaW1lKTtcbiAgICAgICAgdGhpcy5jb25uZWN0aW9uUG9vbFN0YXRzLnBlbmRpbmdSZXF1ZXN0cy0tO1xuICAgICAgICBcbiAgICAgICAgcmV0dXJuIGNsaWVudDtcbiAgICAgIH1cblxuICAgICAgLy8gV2FpdCBmb3IgYSBjb25uZWN0aW9uIHRvIGJlY29tZSBhdmFpbGFibGVcbiAgICAgIHJldHVybiBuZXcgUHJvbWlzZSgocmVzb2x2ZSwgcmVqZWN0KSA9PiB7XG4gICAgICAgIGNvbnN0IHRpbWVvdXQgPSBzZXRUaW1lb3V0KCgpID0+IHtcbiAgICAgICAgICB0aGlzLmNvbm5lY3Rpb25Qb29sU3RhdHMudG90YWxFcnJvcnMrKztcbiAgICAgICAgICB0aGlzLmNvbm5lY3Rpb25Qb29sU3RhdHMucGVuZGluZ1JlcXVlc3RzLS07XG4gICAgICAgICAgcmVqZWN0KG5ldyBFcnJvcignQ29ubmVjdGlvbiBwb29sIHRpbWVvdXQnKSk7XG4gICAgICAgIH0sIHRoaXMuY29ubmVjdGlvblBvb2xDb25maWcuYWNxdWlyZVRpbWVvdXRNaWxsaXMpO1xuXG4gICAgICAgIGNvbnN0IGNoZWNrRm9yQ29ubmVjdGlvbiA9ICgpID0+IHtcbiAgICAgICAgICBmb3IgKGNvbnN0IFtjb25uZWN0aW9uSWQsIGNsaWVudF0gb2YgdGhpcy5jb25uZWN0aW9uUG9vbCkge1xuICAgICAgICAgICAgaWYgKHRoaXMuaXNDb25uZWN0aW9uSWRsZShjb25uZWN0aW9uSWQpKSB7XG4gICAgICAgICAgICAgIGNsZWFyVGltZW91dCh0aW1lb3V0KTtcbiAgICAgICAgICAgICAgdGhpcy5tYXJrQ29ubmVjdGlvbkFjdGl2ZShjb25uZWN0aW9uSWQpO1xuICAgICAgICAgICAgICBjb25zdCBhY3F1aXJlVGltZSA9IERhdGUubm93KCkgLSBzdGFydFRpbWU7XG4gICAgICAgICAgICAgIHRoaXMudXBkYXRlQXZlcmFnZUFjcXVpcmVUaW1lKGFjcXVpcmVUaW1lKTtcbiAgICAgICAgICAgICAgdGhpcy5jb25uZWN0aW9uUG9vbFN0YXRzLnBlbmRpbmdSZXF1ZXN0cy0tO1xuICAgICAgICAgICAgICByZXNvbHZlKGNsaWVudCk7XG4gICAgICAgICAgICAgIHJldHVybjtcbiAgICAgICAgICAgIH1cbiAgICAgICAgICB9XG4gICAgICAgICAgXG4gICAgICAgICAgLy8gQ2hlY2sgYWdhaW4gaW4gYSBzaG9ydCBpbnRlcnZhbFxuICAgICAgICAgIHNldFRpbWVvdXQoY2hlY2tGb3JDb25uZWN0aW9uLCAxMDApO1xuICAgICAgICB9O1xuXG4gICAgICAgIGNoZWNrRm9yQ29ubmVjdGlvbigpO1xuICAgICAgfSk7XG5cbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgdGhpcy5jb25uZWN0aW9uUG9vbFN0YXRzLnRvdGFsRXJyb3JzKys7XG4gICAgICB0aGlzLmNvbm5lY3Rpb25Qb29sU3RhdHMucGVuZGluZ1JlcXVlc3RzLS07XG4gICAgICB0aHJvdyBlcnJvcjtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogUmVsZWFzZSBhIGNvbm5lY3Rpb24gYmFjayB0byB0aGUgcG9vbFxuICAgKi9cbiAgcmVsZWFzZUNvbm5lY3Rpb24oY2xpZW50OiBEeW5hbW9EQkRvY3VtZW50Q2xpZW50KTogdm9pZCB7XG4gICAgZm9yIChjb25zdCBbY29ubmVjdGlvbklkLCBwb29sQ2xpZW50XSBvZiB0aGlzLmNvbm5lY3Rpb25Qb29sKSB7XG4gICAgICBpZiAocG9vbENsaWVudCA9PT0gY2xpZW50KSB7XG4gICAgICAgIHRoaXMubWFya0Nvbm5lY3Rpb25JZGxlKGNvbm5lY3Rpb25JZCk7XG4gICAgICAgIGJyZWFrO1xuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBDaGVjayBpZiBjb25uZWN0aW9uIGlzIGlkbGVcbiAgICovXG4gIHByaXZhdGUgaXNDb25uZWN0aW9uSWRsZShjb25uZWN0aW9uSWQ6IHN0cmluZyk6IGJvb2xlYW4ge1xuICAgIC8vIEluIGEgcmVhbCBpbXBsZW1lbnRhdGlvbiwgeW91J2QgdHJhY2sgY29ubmVjdGlvbiBzdGF0ZVxuICAgIC8vIEZvciBub3csIHdlJ2xsIHVzZSBhIHNpbXBsZSBhcHByb2FjaFxuICAgIHJldHVybiB0aGlzLmNvbm5lY3Rpb25Qb29sU3RhdHMuaWRsZUNvbm5lY3Rpb25zID4gMDtcbiAgfVxuXG4gIC8qKlxuICAgKiBNYXJrIGNvbm5lY3Rpb24gYXMgYWN0aXZlXG4gICAqL1xuICBwcml2YXRlIG1hcmtDb25uZWN0aW9uQWN0aXZlKGNvbm5lY3Rpb25JZDogc3RyaW5nKTogdm9pZCB7XG4gICAgdGhpcy5jb25uZWN0aW9uUG9vbFN0YXRzLmFjdGl2ZUNvbm5lY3Rpb25zKys7XG4gICAgdGhpcy5jb25uZWN0aW9uUG9vbFN0YXRzLmlkbGVDb25uZWN0aW9ucy0tO1xuICB9XG5cbiAgLyoqXG4gICAqIE1hcmsgY29ubmVjdGlvbiBhcyBpZGxlXG4gICAqL1xuICBwcml2YXRlIG1hcmtDb25uZWN0aW9uSWRsZShjb25uZWN0aW9uSWQ6IHN0cmluZyk6IHZvaWQge1xuICAgIHRoaXMuY29ubmVjdGlvblBvb2xTdGF0cy5hY3RpdmVDb25uZWN0aW9ucy0tO1xuICAgIHRoaXMuY29ubmVjdGlvblBvb2xTdGF0cy5pZGxlQ29ubmVjdGlvbnMrKztcbiAgfVxuXG4gIC8qKlxuICAgKiBVcGRhdGUgYXZlcmFnZSBhY3F1aXJlIHRpbWVcbiAgICovXG4gIHByaXZhdGUgdXBkYXRlQXZlcmFnZUFjcXVpcmVUaW1lKGFjcXVpcmVUaW1lOiBudW1iZXIpOiB2b2lkIHtcbiAgICBjb25zdCB0b3RhbFJlcXVlc3RzID0gdGhpcy5jb25uZWN0aW9uUG9vbFN0YXRzLnRvdGFsUmVxdWVzdHM7XG4gICAgY29uc3QgY3VycmVudEF2ZXJhZ2UgPSB0aGlzLmNvbm5lY3Rpb25Qb29sU3RhdHMuYXZlcmFnZUFjcXVpcmVUaW1lO1xuICAgIHRoaXMuY29ubmVjdGlvblBvb2xTdGF0cy5hdmVyYWdlQWNxdWlyZVRpbWUgPSBcbiAgICAgICgoY3VycmVudEF2ZXJhZ2UgKiAodG90YWxSZXF1ZXN0cyAtIDEpKSArIGFjcXVpcmVUaW1lKSAvIHRvdGFsUmVxdWVzdHM7XG4gIH1cblxuICAvKipcbiAgICogQ2xvc2UgY29ubmVjdGlvbiBwb29sXG4gICAqL1xuICBwcml2YXRlIGNsb3NlQ29ubmVjdGlvblBvb2woKTogdm9pZCB7XG4gICAgbG9nZ2VyLmluZm8oJ0Nsb3NpbmcgRHluYW1vREIgY29ubmVjdGlvbiBwb29sJywge1xuICAgICAgdG90YWxDb25uZWN0aW9uczogdGhpcy5jb25uZWN0aW9uUG9vbC5zaXplXG4gICAgfSk7XG5cbiAgICB0aGlzLmNvbm5lY3Rpb25Qb29sLmNsZWFyKCk7XG4gICAgdGhpcy5jb25uZWN0aW9uUG9vbFN0YXRzLnRvdGFsQ29ubmVjdGlvbnMgPSAwO1xuICAgIHRoaXMuY29ubmVjdGlvblBvb2xTdGF0cy5hY3RpdmVDb25uZWN0aW9ucyA9IDA7XG4gICAgdGhpcy5jb25uZWN0aW9uUG9vbFN0YXRzLmlkbGVDb25uZWN0aW9ucyA9IDA7XG5cbiAgICB0aGlzLmVtaXQoJ2Nvbm5lY3Rpb25Qb29sQ2xvc2VkJyk7XG4gIH1cblxuICAvKipcbiAgICogU3RhcnQgTGFtYmRhIHdhcm1pbmdcbiAgICovXG4gIHByaXZhdGUgc3RhcnRMYW1iZGFXYXJtaW5nKCk6IHZvaWQge1xuICAgIGxvZ2dlci5pbmZvKCdTdGFydGluZyBMYW1iZGEgd2FybWluZycsIHtcbiAgICAgIGZ1bmN0aW9uczogdGhpcy5sYW1iZGFXYXJtaW5nQ29uZmlnLmZ1bmN0aW9ucyxcbiAgICAgIGludGVydmFsOiB0aGlzLmxhbWJkYVdhcm1pbmdDb25maWcud2FybXVwSW50ZXJ2YWxcbiAgICB9KTtcblxuICAgIC8vIEluaXRpYWwgd2FybXVwXG4gICAgdGhpcy53YXJtdXBMYW1iZGFGdW5jdGlvbnMoKS5jYXRjaChlcnJvciA9PiB7XG4gICAgICBsb2dnZXIuZXJyb3IoJ0luaXRpYWwgTGFtYmRhIHdhcm11cCBmYWlsZWQnLCB7fSwgZXJyb3IpO1xuICAgIH0pO1xuXG4gICAgLy8gU2NoZWR1bGUgcmVndWxhciB3YXJtdXBzXG4gICAgdGhpcy53YXJtdXBJbnRlcnZhbCA9IHNldEludGVydmFsKCgpID0+IHtcbiAgICAgIHRoaXMud2FybXVwTGFtYmRhRnVuY3Rpb25zKCkuY2F0Y2goZXJyb3IgPT4ge1xuICAgICAgICBsb2dnZXIuZXJyb3IoJ1NjaGVkdWxlZCBMYW1iZGEgd2FybXVwIGZhaWxlZCcsIHt9LCBlcnJvcik7XG4gICAgICB9KTtcbiAgICB9LCB0aGlzLmxhbWJkYVdhcm1pbmdDb25maWcud2FybXVwSW50ZXJ2YWwpO1xuXG4gICAgdGhpcy5lbWl0KCdsYW1iZGFXYXJtaW5nU3RhcnRlZCcpO1xuICB9XG5cbiAgLyoqXG4gICAqIFdhcm11cCBMYW1iZGEgZnVuY3Rpb25zXG4gICAqL1xuICBwcml2YXRlIGFzeW5jIHdhcm11cExhbWJkYUZ1bmN0aW9ucygpOiBQcm9taXNlPHZvaWQ+IHtcbiAgICBjb25zdCBzdGFydFRpbWUgPSBEYXRlLm5vdygpO1xuICAgIGNvbnN0IHByb21pc2VzOiBQcm9taXNlPHZvaWQ+W10gPSBbXTtcblxuICAgIGZvciAoY29uc3QgZnVuY3Rpb25OYW1lIG9mIHRoaXMubGFtYmRhV2FybWluZ0NvbmZpZy5mdW5jdGlvbnMpIHtcbiAgICAgIHByb21pc2VzLnB1c2godGhpcy53YXJtdXBMYW1iZGFGdW5jdGlvbihmdW5jdGlvbk5hbWUpKTtcbiAgICB9XG5cbiAgICB0cnkge1xuICAgICAgYXdhaXQgUHJvbWlzZS5hbGwocHJvbWlzZXMpO1xuICAgICAgXG4gICAgICBjb25zdCBkdXJhdGlvbiA9IERhdGUubm93KCkgLSBzdGFydFRpbWU7XG4gICAgICB0aGlzLnVwZGF0ZUF2ZXJhZ2VXYXJtdXBUaW1lKGR1cmF0aW9uKTtcbiAgICAgIHRoaXMubGFtYmRhV2FybWluZ1N0YXRzLmxhc3RXYXJtdXBUaW1lID0gbmV3IERhdGUoKTtcbiAgICAgIHRoaXMubGFtYmRhV2FybWluZ1N0YXRzLmZ1bmN0aW9uc1dhcm1lZCA9IFsuLi50aGlzLmxhbWJkYVdhcm1pbmdDb25maWcuZnVuY3Rpb25zXTtcblxuICAgICAgbG9nZ2VyLmluZm8oJ0xhbWJkYSB3YXJtdXAgY29tcGxldGVkJywge1xuICAgICAgICBmdW5jdGlvbnM6IHRoaXMubGFtYmRhV2FybWluZ0NvbmZpZy5mdW5jdGlvbnMubGVuZ3RoLFxuICAgICAgICBkdXJhdGlvbjogYCR7ZHVyYXRpb259bXNgXG4gICAgICB9KTtcblxuICAgICAgdGhpcy5lbWl0KCdsYW1iZGFXYXJtdXBDb21wbGV0ZWQnLCB7XG4gICAgICAgIGZ1bmN0aW9uczogdGhpcy5sYW1iZGFXYXJtaW5nQ29uZmlnLmZ1bmN0aW9ucyxcbiAgICAgICAgZHVyYXRpb25cbiAgICAgIH0pO1xuXG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIGxvZ2dlci5lcnJvcignTGFtYmRhIHdhcm11cCBmYWlsZWQnLCB7fSwgZXJyb3IpO1xuICAgICAgdGhpcy5lbWl0KCdsYW1iZGFXYXJtdXBGYWlsZWQnLCB7IGVycm9yIH0pO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBXYXJtdXAgYSBzaW5nbGUgTGFtYmRhIGZ1bmN0aW9uXG4gICAqL1xuICBwcml2YXRlIGFzeW5jIHdhcm11cExhbWJkYUZ1bmN0aW9uKGZ1bmN0aW9uTmFtZTogc3RyaW5nKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgdHJ5IHtcbiAgICAgIHRoaXMubGFtYmRhV2FybWluZ1N0YXRzLnRvdGFsV2FybXVwUmVxdWVzdHMrKztcblxuICAgICAgY29uc3Qgd2FybXVwRXZlbnQgPSB7XG4gICAgICAgIC4uLnRoaXMubGFtYmRhV2FybWluZ0NvbmZpZy5wYXlsb2FkLFxuICAgICAgICBmdW5jdGlvbk5hbWUsXG4gICAgICAgIHdhcm11cDogdHJ1ZVxuICAgICAgfTtcblxuICAgICAgY29uc3Qgc2FtVXJsID0gYGh0dHA6Ly9sb2NhbGhvc3Q6JHt0aGlzLmNvbmZpZy5zZXJ2ZXIuc2FtUG9ydH0vJHtmdW5jdGlvbk5hbWV9YDtcbiAgICAgIFxuICAgICAgYXdhaXQgYXhpb3MucG9zdChzYW1VcmwsIHdhcm11cEV2ZW50LCB7XG4gICAgICAgIHRpbWVvdXQ6IHRoaXMubGFtYmRhV2FybWluZ0NvbmZpZy50aW1lb3V0LFxuICAgICAgICBoZWFkZXJzOiB7XG4gICAgICAgICAgJ0NvbnRlbnQtVHlwZSc6ICdhcHBsaWNhdGlvbi9qc29uJyxcbiAgICAgICAgICAnWC1XYXJtdXAnOiAndHJ1ZSdcbiAgICAgICAgfVxuICAgICAgfSk7XG5cbiAgICAgIHRoaXMubGFtYmRhV2FybWluZ1N0YXRzLnN1Y2Nlc3NmdWxXYXJtdXBzKys7XG5cbiAgICAgIGxvZ2dlci5kZWJ1ZygnTGFtYmRhIGZ1bmN0aW9uIHdhcm1lZCB1cCcsIHsgZnVuY3Rpb25OYW1lIH0pO1xuXG4gICAgfSBjYXRjaCAoZXJyb3I6IGFueSkge1xuICAgICAgdGhpcy5sYW1iZGFXYXJtaW5nU3RhdHMuZmFpbGVkV2FybXVwcysrO1xuICAgICAgbG9nZ2VyLndhcm4oJ0xhbWJkYSB3YXJtdXAgZmFpbGVkIGZvciBmdW5jdGlvbicsIHsgZnVuY3Rpb25OYW1lLCBlcnJvcjogZXJyb3IubWVzc2FnZSB9KTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogVXBkYXRlIGF2ZXJhZ2Ugd2FybXVwIHRpbWVcbiAgICovXG4gIHByaXZhdGUgdXBkYXRlQXZlcmFnZVdhcm11cFRpbWUoZHVyYXRpb246IG51bWJlcik6IHZvaWQge1xuICAgIGNvbnN0IHRvdGFsV2FybXVwcyA9IHRoaXMubGFtYmRhV2FybWluZ1N0YXRzLnN1Y2Nlc3NmdWxXYXJtdXBzO1xuICAgIGNvbnN0IGN1cnJlbnRBdmVyYWdlID0gdGhpcy5sYW1iZGFXYXJtaW5nU3RhdHMuYXZlcmFnZVdhcm11cFRpbWU7XG4gICAgdGhpcy5sYW1iZGFXYXJtaW5nU3RhdHMuYXZlcmFnZVdhcm11cFRpbWUgPSBcbiAgICAgIHRvdGFsV2FybXVwcyA9PT0gMSA/IGR1cmF0aW9uIDogKChjdXJyZW50QXZlcmFnZSAqICh0b3RhbFdhcm11cHMgLSAxKSkgKyBkdXJhdGlvbikgLyB0b3RhbFdhcm11cHM7XG4gIH1cblxuICAvKipcbiAgICogU3RhcnQgY2FjaGUgY2xlYW51cFxuICAgKi9cbiAgcHJpdmF0ZSBzdGFydENhY2hlQ2xlYW51cCgpOiB2b2lkIHtcbiAgICBsb2dnZXIuaW5mbygnU3RhcnRpbmcgY2FjaGUgY2xlYW51cCcsIHtcbiAgICAgIGludGVydmFsOiB0aGlzLmNhY2hlQ29uZmlnLmNsZWFudXBJbnRlcnZhbCxcbiAgICAgIG1heFNpemU6IHRoaXMuY2FjaGVDb25maWcubWF4U2l6ZSxcbiAgICAgIHR0bDogdGhpcy5jYWNoZUNvbmZpZy50dGxcbiAgICB9KTtcblxuICAgIHRoaXMuY2FjaGVDbGVhbnVwSW50ZXJ2YWwgPSBzZXRJbnRlcnZhbCgoKSA9PiB7XG4gICAgICB0aGlzLmNsZWFudXBDYWNoZSgpO1xuICAgIH0sIHRoaXMuY2FjaGVDb25maWcuY2xlYW51cEludGVydmFsKTtcblxuICAgIHRoaXMuZW1pdCgnY2FjaGVDbGVhbnVwU3RhcnRlZCcpO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldCBjYWNoZWQgcmVzcG9uc2VcbiAgICovXG4gIGdldENhY2hlZFJlc3BvbnNlKGtleTogc3RyaW5nKTogYW55IHwgbnVsbCB7XG4gICAgaWYgKCF0aGlzLmNhY2hlQ29uZmlnLmVuYWJsZWQpIHtcbiAgICAgIHJldHVybiBudWxsO1xuICAgIH1cblxuICAgIGNvbnN0IGVudHJ5ID0gdGhpcy5jYWNoZS5nZXQoa2V5KTtcbiAgICBpZiAoIWVudHJ5KSB7XG4gICAgICB0aGlzLmNhY2hlU3RhdHMudG90YWxNaXNzZXMrKztcbiAgICAgIHRoaXMudXBkYXRlQ2FjaGVTdGF0cygpO1xuICAgICAgcmV0dXJuIG51bGw7XG4gICAgfVxuXG4gICAgLy8gQ2hlY2sgaWYgZW50cnkgaGFzIGV4cGlyZWRcbiAgICBjb25zdCBub3cgPSBEYXRlLm5vdygpO1xuICAgIGlmIChub3cgLSBlbnRyeS50aW1lc3RhbXAgPiBlbnRyeS50dGwgKiAxMDAwKSB7XG4gICAgICB0aGlzLmNhY2hlLmRlbGV0ZShrZXkpO1xuICAgICAgdGhpcy5jYWNoZVN0YXRzLnRvdGFsRGVsZXRlcysrO1xuICAgICAgdGhpcy5jYWNoZVN0YXRzLnRvdGFsTWlzc2VzKys7XG4gICAgICB0aGlzLnVwZGF0ZUNhY2hlU3RhdHMoKTtcbiAgICAgIHJldHVybiBudWxsO1xuICAgIH1cblxuICAgIC8vIFVwZGF0ZSBoaXQgY291bnQgYW5kIHN0YXRzXG4gICAgZW50cnkuaGl0cysrO1xuICAgIHRoaXMuY2FjaGVTdGF0cy50b3RhbEhpdHMrKztcbiAgICB0aGlzLnVwZGF0ZUNhY2hlU3RhdHMoKTtcblxuICAgIGxvZ2dlci5kZWJ1ZygnQ2FjaGUgaGl0JywgeyBrZXksIGhpdHM6IGVudHJ5LmhpdHMgfSk7XG4gICAgcmV0dXJuIGVudHJ5LnZhbHVlO1xuICB9XG5cbiAgLyoqXG4gICAqIFNldCBjYWNoZWQgcmVzcG9uc2VcbiAgICovXG4gIHNldENhY2hlZFJlc3BvbnNlKGtleTogc3RyaW5nLCB2YWx1ZTogYW55LCB0dGw/OiBudW1iZXIpOiB2b2lkIHtcbiAgICBpZiAoIXRoaXMuY2FjaGVDb25maWcuZW5hYmxlZCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIC8vIENoZWNrIGlmIHdlIHNob3VsZCBjYWNoZSB0aGlzIGtleVxuICAgIGlmICghdGhpcy5zaG91bGRDYWNoZShrZXkpKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgY29uc3QgZW50cnlUdGwgPSB0dGwgfHwgdGhpcy5jYWNoZUNvbmZpZy50dGw7XG4gICAgY29uc3Qgc2l6ZSA9IEpTT04uc3RyaW5naWZ5KHZhbHVlKS5sZW5ndGg7XG4gICAgXG4gICAgY29uc3QgZW50cnk6IENhY2hlRW50cnkgPSB7XG4gICAgICBrZXksXG4gICAgICB2YWx1ZSxcbiAgICAgIHRpbWVzdGFtcDogRGF0ZS5ub3coKSxcbiAgICAgIHR0bDogZW50cnlUdGwsXG4gICAgICBoaXRzOiAwLFxuICAgICAgc2l6ZVxuICAgIH07XG5cbiAgICAvLyBSZW1vdmUgb2xkIGVudHJ5IGlmIGV4aXN0c1xuICAgIGlmICh0aGlzLmNhY2hlLmhhcyhrZXkpKSB7XG4gICAgICB0aGlzLmNhY2hlLmRlbGV0ZShrZXkpO1xuICAgICAgdGhpcy5jYWNoZVN0YXRzLnRvdGFsRGVsZXRlcysrO1xuICAgIH1cblxuICAgIC8vIENoZWNrIGNhY2hlIHNpemUgbGltaXRcbiAgICBpZiAodGhpcy5jYWNoZS5zaXplID49IHRoaXMuY2FjaGVDb25maWcubWF4U2l6ZSkge1xuICAgICAgdGhpcy5ldmljdE9sZGVzdEVudHJ5KCk7XG4gICAgfVxuXG4gICAgdGhpcy5jYWNoZS5zZXQoa2V5LCBlbnRyeSk7XG4gICAgdGhpcy5jYWNoZVN0YXRzLnRvdGFsU2V0cysrO1xuICAgIHRoaXMudXBkYXRlQ2FjaGVTdGF0cygpO1xuXG4gICAgbG9nZ2VyLmRlYnVnKCdDYWNoZSBzZXQnLCB7IGtleSwgc2l6ZSwgdHRsOiBlbnRyeVR0bCB9KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDaGVjayBpZiBrZXkgc2hvdWxkIGJlIGNhY2hlZFxuICAgKi9cbiAgcHJpdmF0ZSBzaG91bGRDYWNoZShrZXk6IHN0cmluZyk6IGJvb2xlYW4ge1xuICAgIC8vIENoZWNrIGV4Y2x1ZGUgcGF0dGVybnNcbiAgICBmb3IgKGNvbnN0IHBhdHRlcm4gb2YgdGhpcy5jYWNoZUNvbmZpZy5leGNsdWRlUGF0dGVybnMpIHtcbiAgICAgIGlmIChrZXkuaW5jbHVkZXMocGF0dGVybikpIHtcbiAgICAgICAgcmV0dXJuIGZhbHNlO1xuICAgICAgfVxuICAgIH1cblxuICAgIC8vIENoZWNrIGluY2x1ZGUgcGF0dGVybnNcbiAgICBpZiAodGhpcy5jYWNoZUNvbmZpZy5pbmNsdWRlUGF0dGVybnMubGVuZ3RoID4gMCkge1xuICAgICAgZm9yIChjb25zdCBwYXR0ZXJuIG9mIHRoaXMuY2FjaGVDb25maWcuaW5jbHVkZVBhdHRlcm5zKSB7XG4gICAgICAgIGlmIChrZXkuaW5jbHVkZXMocGF0dGVybikpIHtcbiAgICAgICAgICByZXR1cm4gdHJ1ZTtcbiAgICAgICAgfVxuICAgICAgfVxuICAgICAgcmV0dXJuIGZhbHNlO1xuICAgIH1cblxuICAgIHJldHVybiB0cnVlO1xuICB9XG5cbiAgLyoqXG4gICAqIEV2aWN0IG9sZGVzdCBjYWNoZSBlbnRyeVxuICAgKi9cbiAgcHJpdmF0ZSBldmljdE9sZGVzdEVudHJ5KCk6IHZvaWQge1xuICAgIGxldCBvbGRlc3RLZXk6IHN0cmluZyB8IG51bGwgPSBudWxsO1xuICAgIGxldCBvbGRlc3RUaW1lc3RhbXAgPSBEYXRlLm5vdygpO1xuXG4gICAgZm9yIChjb25zdCBba2V5LCBlbnRyeV0gb2YgdGhpcy5jYWNoZSkge1xuICAgICAgaWYgKGVudHJ5LnRpbWVzdGFtcCA8IG9sZGVzdFRpbWVzdGFtcCkge1xuICAgICAgICBvbGRlc3RUaW1lc3RhbXAgPSBlbnRyeS50aW1lc3RhbXA7XG4gICAgICAgIG9sZGVzdEtleSA9IGtleTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICBpZiAob2xkZXN0S2V5KSB7XG4gICAgICB0aGlzLmNhY2hlLmRlbGV0ZShvbGRlc3RLZXkpO1xuICAgICAgdGhpcy5jYWNoZVN0YXRzLnRvdGFsRGVsZXRlcysrO1xuICAgICAgbG9nZ2VyLmRlYnVnKCdDYWNoZSBlbnRyeSBldmljdGVkJywgeyBrZXk6IG9sZGVzdEtleSB9KTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogQ2xlYW51cCBleHBpcmVkIGNhY2hlIGVudHJpZXNcbiAgICovXG4gIHByaXZhdGUgY2xlYW51cENhY2hlKCk6IHZvaWQge1xuICAgIGNvbnN0IG5vdyA9IERhdGUubm93KCk7XG4gICAgbGV0IGNsZWFuZWRDb3VudCA9IDA7XG5cbiAgICBmb3IgKGNvbnN0IFtrZXksIGVudHJ5XSBvZiB0aGlzLmNhY2hlKSB7XG4gICAgICBpZiAobm93IC0gZW50cnkudGltZXN0YW1wID4gZW50cnkudHRsICogMTAwMCkge1xuICAgICAgICB0aGlzLmNhY2hlLmRlbGV0ZShrZXkpO1xuICAgICAgICB0aGlzLmNhY2hlU3RhdHMudG90YWxEZWxldGVzKys7XG4gICAgICAgIGNsZWFuZWRDb3VudCsrO1xuICAgICAgfVxuICAgIH1cblxuICAgIGlmIChjbGVhbmVkQ291bnQgPiAwKSB7XG4gICAgICB0aGlzLnVwZGF0ZUNhY2hlU3RhdHMoKTtcbiAgICAgIGxvZ2dlci5kZWJ1ZygnQ2FjaGUgY2xlYW51cCBjb21wbGV0ZWQnLCB7IGNsZWFuZWRDb3VudCB9KTtcbiAgICAgIHRoaXMuZW1pdCgnY2FjaGVDbGVhbnVwQ29tcGxldGVkJywgeyBjbGVhbmVkQ291bnQgfSk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFVwZGF0ZSBjYWNoZSBzdGF0aXN0aWNzXG4gICAqL1xuICBwcml2YXRlIHVwZGF0ZUNhY2hlU3RhdHMoKTogdm9pZCB7XG4gICAgdGhpcy5jYWNoZVN0YXRzLnRvdGFsRW50cmllcyA9IHRoaXMuY2FjaGUuc2l6ZTtcbiAgICB0aGlzLmNhY2hlU3RhdHMudG90YWxTaXplID0gQXJyYXkuZnJvbSh0aGlzLmNhY2hlLnZhbHVlcygpKS5yZWR1Y2UoKHN1bSwgZW50cnkpID0+IHN1bSArIGVudHJ5LnNpemUsIDApO1xuICAgIFxuICAgIGNvbnN0IHRvdGFsUmVxdWVzdHMgPSB0aGlzLmNhY2hlU3RhdHMudG90YWxIaXRzICsgdGhpcy5jYWNoZVN0YXRzLnRvdGFsTWlzc2VzO1xuICAgIHRoaXMuY2FjaGVTdGF0cy5oaXRSYXRlID0gdG90YWxSZXF1ZXN0cyA+IDAgPyB0aGlzLmNhY2hlU3RhdHMudG90YWxIaXRzIC8gdG90YWxSZXF1ZXN0cyA6IDA7XG4gICAgXG4gICAgdGhpcy5jYWNoZVN0YXRzLmF2ZXJhZ2VFbnRyeVNpemUgPSB0aGlzLmNhY2hlU3RhdHMudG90YWxFbnRyaWVzID4gMCBcbiAgICAgID8gdGhpcy5jYWNoZVN0YXRzLnRvdGFsU2l6ZSAvIHRoaXMuY2FjaGVTdGF0cy50b3RhbEVudHJpZXMgXG4gICAgICA6IDA7XG5cbiAgICAvLyBGaW5kIG9sZGVzdCBhbmQgbmV3ZXN0IGVudHJpZXNcbiAgICBsZXQgb2xkZXN0VGltZXN0YW1wID0gRGF0ZS5ub3coKTtcbiAgICBsZXQgbmV3ZXN0VGltZXN0YW1wID0gMDtcblxuICAgIGZvciAoY29uc3QgZW50cnkgb2YgdGhpcy5jYWNoZS52YWx1ZXMoKSkge1xuICAgICAgaWYgKGVudHJ5LnRpbWVzdGFtcCA8IG9sZGVzdFRpbWVzdGFtcCkge1xuICAgICAgICBvbGRlc3RUaW1lc3RhbXAgPSBlbnRyeS50aW1lc3RhbXA7XG4gICAgICB9XG4gICAgICBpZiAoZW50cnkudGltZXN0YW1wID4gbmV3ZXN0VGltZXN0YW1wKSB7XG4gICAgICAgIG5ld2VzdFRpbWVzdGFtcCA9IGVudHJ5LnRpbWVzdGFtcDtcbiAgICAgIH1cbiAgICB9XG5cbiAgICB0aGlzLmNhY2hlU3RhdHMub2xkZXN0RW50cnkgPSB0aGlzLmNhY2hlLnNpemUgPiAwID8gbmV3IERhdGUob2xkZXN0VGltZXN0YW1wKSA6IG51bGw7XG4gICAgdGhpcy5jYWNoZVN0YXRzLm5ld2VzdEVudHJ5ID0gdGhpcy5jYWNoZS5zaXplID4gMCA/IG5ldyBEYXRlKG5ld2VzdFRpbWVzdGFtcCkgOiBudWxsO1xuICB9XG5cbiAgLyoqXG4gICAqIENsZWFyIGNhY2hlXG4gICAqL1xuICBjbGVhckNhY2hlKCk6IHZvaWQge1xuICAgIGNvbnN0IGVudHJpZXNDbGVhcmVkID0gdGhpcy5jYWNoZS5zaXplO1xuICAgIHRoaXMuY2FjaGUuY2xlYXIoKTtcbiAgICB0aGlzLmNhY2hlU3RhdHMudG90YWxEZWxldGVzICs9IGVudHJpZXNDbGVhcmVkO1xuICAgIHRoaXMudXBkYXRlQ2FjaGVTdGF0cygpO1xuICAgIFxuICAgIGxvZ2dlci5pbmZvKCdDYWNoZSBjbGVhcmVkJywgeyBlbnRyaWVzQ2xlYXJlZCB9KTtcbiAgICB0aGlzLmVtaXQoJ2NhY2hlQ2xlYXJlZCcsIHsgZW50cmllc0NsZWFyZWQgfSk7XG4gIH1cblxuICAvKipcbiAgICogR2V0IGNvbm5lY3Rpb24gcG9vbCBzdGF0aXN0aWNzXG4gICAqL1xuICBnZXRDb25uZWN0aW9uUG9vbFN0YXRzKCk6IENvbm5lY3Rpb25Qb29sU3RhdHMge1xuICAgIHJldHVybiB7IC4uLnRoaXMuY29ubmVjdGlvblBvb2xTdGF0cyB9O1xuICB9XG5cbiAgLyoqXG4gICAqIEdldCBMYW1iZGEgd2FybWluZyBzdGF0aXN0aWNzXG4gICAqL1xuICBnZXRMYW1iZGFXYXJtaW5nU3RhdHMoKTogTGFtYmRhV2FybWluZ1N0YXRzIHtcbiAgICByZXR1cm4geyAuLi50aGlzLmxhbWJkYVdhcm1pbmdTdGF0cyB9O1xuICB9XG5cbiAgLyoqXG4gICAqIEdldCBjYWNoZSBzdGF0aXN0aWNzXG4gICAqL1xuICBnZXRDYWNoZVN0YXRzKCk6IENhY2hlU3RhdHMge1xuICAgIHJldHVybiB7IC4uLnRoaXMuY2FjaGVTdGF0cyB9O1xuICB9XG5cbiAgLyoqXG4gICAqIEdldCBhbGwgb3B0aW1pemF0aW9uIHN0YXRpc3RpY3NcbiAgICovXG4gIGdldE9wdGltaXphdGlvblN0YXRzKCk6IHtcbiAgICBjb25uZWN0aW9uUG9vbDogQ29ubmVjdGlvblBvb2xTdGF0cztcbiAgICBsYW1iZGFXYXJtaW5nOiBMYW1iZGFXYXJtaW5nU3RhdHM7XG4gICAgY2FjaGU6IENhY2hlU3RhdHM7XG4gIH0ge1xuICAgIHJldHVybiB7XG4gICAgICBjb25uZWN0aW9uUG9vbDogdGhpcy5nZXRDb25uZWN0aW9uUG9vbFN0YXRzKCksXG4gICAgICBsYW1iZGFXYXJtaW5nOiB0aGlzLmdldExhbWJkYVdhcm1pbmdTdGF0cygpLFxuICAgICAgY2FjaGU6IHRoaXMuZ2V0Q2FjaGVTdGF0cygpXG4gICAgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBVcGRhdGUgY29uZmlndXJhdGlvblxuICAgKi9cbiAgdXBkYXRlQ29uZmlnKGNvbmZpZzoge1xuICAgIGNvbm5lY3Rpb25Qb29sPzogUGFydGlhbDxDb25uZWN0aW9uUG9vbENvbmZpZz47XG4gICAgbGFtYmRhV2FybWluZz86IFBhcnRpYWw8TGFtYmRhV2FybWluZ0NvbmZpZz47XG4gICAgY2FjaGU/OiBQYXJ0aWFsPENhY2hlQ29uZmlnPjtcbiAgfSk6IHZvaWQge1xuICAgIGlmIChjb25maWcuY29ubmVjdGlvblBvb2wpIHtcbiAgICAgIHRoaXMuY29ubmVjdGlvblBvb2xDb25maWcgPSB7IC4uLnRoaXMuY29ubmVjdGlvblBvb2xDb25maWcsIC4uLmNvbmZpZy5jb25uZWN0aW9uUG9vbCB9O1xuICAgIH1cblxuICAgIGlmIChjb25maWcubGFtYmRhV2FybWluZykge1xuICAgICAgdGhpcy5sYW1iZGFXYXJtaW5nQ29uZmlnID0geyAuLi50aGlzLmxhbWJkYVdhcm1pbmdDb25maWcsIC4uLmNvbmZpZy5sYW1iZGFXYXJtaW5nIH07XG4gICAgfVxuXG4gICAgaWYgKGNvbmZpZy5jYWNoZSkge1xuICAgICAgdGhpcy5jYWNoZUNvbmZpZyA9IHsgLi4udGhpcy5jYWNoZUNvbmZpZywgLi4uY29uZmlnLmNhY2hlIH07XG4gICAgfVxuXG4gICAgdGhpcy5lbWl0KCdjb25maWdVcGRhdGVkJywgY29uZmlnKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXQgY3VycmVudCBzdGF0dXNcbiAgICovXG4gIGdldFN0YXR1cygpOiB7XG4gICAgaXNSdW5uaW5nOiBib29sZWFuO1xuICAgIGNvbm5lY3Rpb25Qb29sRW5hYmxlZDogYm9vbGVhbjtcbiAgICBsYW1iZGFXYXJtaW5nRW5hYmxlZDogYm9vbGVhbjtcbiAgICBjYWNoZUVuYWJsZWQ6IGJvb2xlYW47XG4gICAgdXB0aW1lOiBudW1iZXI7XG4gIH0ge1xuICAgIHJldHVybiB7XG4gICAgICBpc1J1bm5pbmc6IHRoaXMuaXNSdW5uaW5nLFxuICAgICAgY29ubmVjdGlvblBvb2xFbmFibGVkOiB0cnVlLFxuICAgICAgbGFtYmRhV2FybWluZ0VuYWJsZWQ6IHRoaXMubGFtYmRhV2FybWluZ0NvbmZpZy5lbmFibGVkLFxuICAgICAgY2FjaGVFbmFibGVkOiB0aGlzLmNhY2hlQ29uZmlnLmVuYWJsZWQsXG4gICAgICB1cHRpbWU6IHRoaXMuaXNSdW5uaW5nID8gRGF0ZS5ub3coKSA6IDBcbiAgICB9O1xuICB9XG59XG5cbi8vIENMSSBpbnRlcmZhY2VcbmFzeW5jIGZ1bmN0aW9uIG1haW4oKTogUHJvbWlzZTx2b2lkPiB7XG4gIGNvbnN0IGFyZ3MgPSBwcm9jZXNzLmFyZ3Yuc2xpY2UoMik7XG4gIFxuICBpZiAoYXJncy5pbmNsdWRlcygnLS1oZWxwJykgfHwgYXJncy5pbmNsdWRlcygnLWgnKSkge1xuICAgIGRpc3BsYXlIZWxwKCk7XG4gICAgcmV0dXJuO1xuICB9XG4gIFxuICBjb25zdCBvcHRpbWl6ZXIgPSBuZXcgUGVyZm9ybWFuY2VPcHRpbWl6ZXIoKTtcbiAgY29uc3QgYWN0aW9uID0gYXJnc1swXSB8fCAnc3RhcnQnO1xuICBcbiAgdHJ5IHtcbiAgICBzd2l0Y2ggKGFjdGlvbikge1xuICAgICAgY2FzZSAnc3RhcnQnOlxuICAgICAgICBvcHRpbWl6ZXIuc3RhcnQoKTtcbiAgICAgICAgXG4gICAgICAgIC8vIEtlZXAgcnVubmluZyB1bnRpbCBpbnRlcnJ1cHRlZFxuICAgICAgICBwcm9jZXNzLm9uKCdTSUdJTlQnLCAoKSA9PiB7XG4gICAgICAgICAgY29uc29sZS5sb2coJ1xcbvCfm5EgU3RvcHBpbmcgcGVyZm9ybWFuY2Ugb3B0aW1pemVyLi4uJyk7XG4gICAgICAgICAgb3B0aW1pemVyLnN0b3AoKTtcbiAgICAgICAgICBwcm9jZXNzLmV4aXQoMCk7XG4gICAgICAgIH0pO1xuICAgICAgICBcbiAgICAgICAgLy8gS2VlcCBwcm9jZXNzIGFsaXZlXG4gICAgICAgIGF3YWl0IG5ldyBQcm9taXNlKCgpID0+IHt9KTtcbiAgICAgICAgYnJlYWs7XG4gICAgICAgIFxuICAgICAgY2FzZSAnc3RhdHMnOlxuICAgICAgICBjb25zdCBzdGF0cyA9IG9wdGltaXplci5nZXRPcHRpbWl6YXRpb25TdGF0cygpO1xuICAgICAgICBjb25zb2xlLmxvZyhKU09OLnN0cmluZ2lmeShzdGF0cywgbnVsbCwgMikpO1xuICAgICAgICBicmVhaztcbiAgICAgICAgXG4gICAgICBjYXNlICdzdGF0dXMnOlxuICAgICAgICBjb25zdCBzdGF0dXMgPSBvcHRpbWl6ZXIuZ2V0U3RhdHVzKCk7XG4gICAgICAgIGNvbnNvbGUubG9nKEpTT04uc3RyaW5naWZ5KHN0YXR1cywgbnVsbCwgMikpO1xuICAgICAgICBicmVhaztcbiAgICAgICAgXG4gICAgICBkZWZhdWx0OlxuICAgICAgICBjb25zb2xlLmVycm9yKGBVbmtub3duIGFjdGlvbjogJHthY3Rpb259YCk7XG4gICAgICAgIGRpc3BsYXlIZWxwKCk7XG4gICAgICAgIHByb2Nlc3MuZXhpdCgxKTtcbiAgICB9XG4gICAgXG4gIH0gY2F0Y2ggKGVycm9yOiBhbnkpIHtcbiAgICBjb25zb2xlLmVycm9yKGDinYwgRXJyb3I6ICR7ZXJyb3IubWVzc2FnZX1gKTtcbiAgICBwcm9jZXNzLmV4aXQoMSk7XG4gIH1cbn1cblxuZnVuY3Rpb24gZGlzcGxheUhlbHAoKTogdm9pZCB7XG4gIGNvbnNvbGUubG9nKGBcbvCfmoAgUGVyZm9ybWFuY2UgT3B0aW1pemVyXG5cblVzYWdlOiBucG0gcnVuIGRldjpvcHRpbWl6ZXIgW2FjdGlvbl0gW29wdGlvbnNdXG5cbkFjdGlvbnM6XG4gIHN0YXJ0ICAgICAgICAgICAgICAgICAgICAgIFN0YXJ0IHBlcmZvcm1hbmNlIG9wdGltaXphdGlvbiAoZGVmYXVsdClcbiAgc3RhdHMgICAgICAgICAgICAgICAgICAgICAgU2hvdyBvcHRpbWl6YXRpb24gc3RhdGlzdGljc1xuICBzdGF0dXMgICAgICAgICAgICAgICAgICAgICBTaG93IGN1cnJlbnQgc3RhdHVzXG5cbk9wdGlvbnM6XG4gIC0taGVscCwgLWggICAgICAgICAgICAgICAgIFNob3cgdGhpcyBoZWxwIG1lc3NhZ2VcblxuRmVhdHVyZXM6XG4gIOKAoiBEeW5hbW9EQiBjb25uZWN0aW9uIHBvb2xpbmdcbiAg4oCiIExhbWJkYSBmdW5jdGlvbiB3YXJtaW5nXG4gIOKAoiBSZXNwb25zZSBjYWNoaW5nXG4gIOKAoiBQZXJmb3JtYW5jZSBtb25pdG9yaW5nXG5cblRoZSBvcHRpbWl6ZXIgcHJvdmlkZXM6XG4gIOKAoiBDb25uZWN0aW9uIHBvb2wgbWFuYWdlbWVudCBmb3IgRHluYW1vREJcbiAg4oCiIEF1dG9tYXRpYyBMYW1iZGEgZnVuY3Rpb24gd2FybWluZyB0byByZWR1Y2UgY29sZCBzdGFydHNcbiAg4oCiIEludGVsbGlnZW50IHJlc3BvbnNlIGNhY2hpbmcgd2l0aCBUVExcbiAg4oCiIFBlcmZvcm1hbmNlIHN0YXRpc3RpY3MgYW5kIG1vbml0b3JpbmdcblxuRW52aXJvbm1lbnQgVmFyaWFibGVzOlxuICBDT05ORUNUSU9OX1BPT0xfU0laRSAgICAgICBNYXhpbXVtIGNvbm5lY3Rpb25zIGluIHBvb2xcbiAgTEFNQkRBX1dBUk1VUF9JTlRFUlZBTCAgICAgV2FybXVwIGludGVydmFsIGluIG1pbGxpc2Vjb25kc1xuICBDQUNIRV9UVEwgICAgICAgICAgICAgICAgICBDYWNoZSBUVEwgaW4gc2Vjb25kc1xuICBDQUNIRV9NQVhfU0laRSAgICAgICAgICAgICBNYXhpbXVtIGNhY2hlIGVudHJpZXNcbmApO1xufVxuXG5pZiAocmVxdWlyZS5tYWluID09PSBtb2R1bGUpIHtcbiAgbWFpbigpLmNhdGNoKChlcnJvcikgPT4ge1xuICAgIGNvbnNvbGUuZXJyb3IoJ+KdjCBGYXRhbCBlcnJvcjonLCBlcnJvci5tZXNzYWdlKTtcbiAgICBwcm9jZXNzLmV4aXQoMSk7XG4gIH0pO1xufVxuXG5leHBvcnQgeyBQZXJmb3JtYW5jZU9wdGltaXplciwgQ29ubmVjdGlvblBvb2xDb25maWcsIExhbWJkYVdhcm1pbmdDb25maWcsIENhY2hlQ29uZmlnIH07Il19