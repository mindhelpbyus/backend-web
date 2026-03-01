import { LogContext } from '../shared/logger';
/**
 * Query performance metrics
 */
export interface QueryPerformanceMetric {
    query: string;
    duration: number;
    rowsAffected?: number;
    rowsReturned?: number;
    timestamp: Date;
    isSlowQuery: boolean;
    indexUsed?: string[];
    executionPlan?: string;
}
/**
 * Index utilization metrics
 */
export interface IndexUtilizationMetric {
    indexName: string;
    tableName: string;
    usageCount: number;
    lastUsed: Date;
    estimatedSize?: number;
    isUnused: boolean;
}
/**
 * Connection pool metrics
 */
export interface ConnectionPoolMetric {
    activeConnections: number;
    idleConnections: number;
    totalConnections: number;
    waitingRequests: number;
    utilizationPercent: number;
    timestamp: Date;
}
/**
 * Query performance monitoring configuration
 */
export interface QueryPerformanceConfig {
    slowQueryThresholdMs?: number;
    enableDetailedMetrics?: boolean;
    enableIndexTracking?: boolean;
    enableConnectionPoolTracking?: boolean;
    metricsRetentionMs?: number;
    maxMetricsCount?: number;
}
/**
 * Query Performance Monitor for Prisma operations
 * Tracks query performance, index utilization, and connection pool metrics
 */
export declare class QueryPerformanceMonitor {
    private logger;
    private queryMetrics;
    private indexMetrics;
    private connectionPoolMetrics;
    private slowQueryThresholdMs;
    private enableDetailedMetrics;
    private enableIndexTracking;
    private enableConnectionPoolTracking;
    private metricsRetentionMs;
    private maxMetricsCount;
    private cleanupInterval;
    constructor(config?: QueryPerformanceConfig);
    /**
     * Record a query execution
     */
    recordQuery(query: string, duration: number, rowsAffected?: number, rowsReturned?: number, indexUsed?: string[], context?: LogContext): void;
    /**
     * Record index utilization
     */
    recordIndexUsage(indexName: string, tableName: string, estimatedSize?: number, context?: LogContext): void;
    /**
     * Record unused index (for optimization)
     */
    recordUnusedIndex(indexName: string, tableName: string, estimatedSize?: number, context?: LogContext): void;
    /**
     * Record connection pool metrics
     */
    recordConnectionPoolMetrics(activeConnections: number, idleConnections: number, totalConnections: number, waitingRequests?: number, context?: LogContext): void;
    /**
     * Get query performance statistics
     */
    getQueryStats(timeRangeMs?: number): {
        totalQueries: number;
        slowQueries: number;
        averageDuration: number;
        maxDuration: number;
        minDuration: number;
        slowQueryPercent: number;
        totalRowsAffected: number;
        totalRowsReturned: number;
    };
    /**
     * Get index utilization statistics
     */
    getIndexStats(): {
        totalIndexes: number;
        usedIndexes: number;
        unusedIndexes: number;
        totalEstimatedSize: number;
        unusedIndexSize: number;
        indexDetails: IndexUtilizationMetric[];
    };
    /**
     * Get connection pool statistics
     */
    getConnectionPoolStats(timeRangeMs?: number): {
        averageUtilization: number;
        peakUtilization: number;
        averageActiveConnections: number;
        averageIdleConnections: number;
        maxWaitingRequests: number;
    };
    /**
     * Get slowest queries
     */
    getSlowestQueries(limit?: number, timeRangeMs?: number): QueryPerformanceMetric[];
    /**
     * Get performance report
     */
    getPerformanceReport(timeRangeMs?: number): string;
    /**
     * Export metrics as JSON
     */
    exportMetrics(timeRangeMs?: number): object;
    /**
     * Clear all metrics
     */
    clearMetrics(): void;
    /**
     * Start cleanup interval
     */
    private startCleanupInterval;
    /**
     * Clean up old metrics
     */
    private cleanupOldMetrics;
    /**
     * Trim metrics if they exceed max count
     */
    private trimMetrics;
    /**
     * Shutdown the monitor
     */
    shutdown(): void;
}
/**
 * Get or create singleton instance
 */
export declare function getQueryPerformanceMonitor(config?: QueryPerformanceConfig): QueryPerformanceMonitor;
