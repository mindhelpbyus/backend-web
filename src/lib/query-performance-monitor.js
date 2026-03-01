"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.QueryPerformanceMonitor = void 0;
exports.getQueryPerformanceMonitor = getQueryPerformanceMonitor;
const logger_1 = require("../shared/logger");
/**
 * Query Performance Monitor for Prisma operations
 * Tracks query performance, index utilization, and connection pool metrics
 */
class QueryPerformanceMonitor {
    constructor(config = {}) {
        this.queryMetrics = [];
        this.indexMetrics = new Map();
        this.connectionPoolMetrics = [];
        this.cleanupInterval = null;
        this.logger = new logger_1.Logger('QueryPerformanceMonitor');
        this.slowQueryThresholdMs = config.slowQueryThresholdMs || 1000;
        this.enableDetailedMetrics = config.enableDetailedMetrics !== false;
        this.enableIndexTracking = config.enableIndexTracking !== false;
        this.enableConnectionPoolTracking = config.enableConnectionPoolTracking !== false;
        this.metricsRetentionMs = config.metricsRetentionMs || 24 * 60 * 60 * 1000; // 24 hours
        this.maxMetricsCount = config.maxMetricsCount || 10000;
        this.startCleanupInterval();
    }
    /**
     * Record a query execution
     */
    recordQuery(query, duration, rowsAffected, rowsReturned, indexUsed, context) {
        const isSlowQuery = duration > this.slowQueryThresholdMs;
        const metric = {
            query,
            duration,
            rowsAffected,
            rowsReturned,
            timestamp: new Date(),
            isSlowQuery,
            indexUsed
        };
        this.queryMetrics.push(metric);
        this.trimMetrics();
        // Log slow queries
        if (isSlowQuery) {
            this.logger.warn(`Slow query detected: ${duration}ms - ${query.substring(0, 100)}...`, {
                ...context,
                operation: 'slow_query',
                duration,
                rowsAffected,
                rowsReturned,
                indexUsed: indexUsed === null || indexUsed === void 0 ? void 0 : indexUsed.join(',')
            });
        }
        else if (this.enableDetailedMetrics) {
            this.logger.debug(`Query executed: ${duration}ms`, {
                ...context,
                operation: 'query_execution',
                duration,
                rowsAffected,
                rowsReturned
            });
        }
    }
    /**
     * Record index utilization
     */
    recordIndexUsage(indexName, tableName, estimatedSize, context) {
        if (!this.enableIndexTracking)
            return;
        const key = `${tableName}.${indexName}`;
        const existing = this.indexMetrics.get(key);
        if (existing) {
            existing.usageCount++;
            existing.lastUsed = new Date();
            existing.isUnused = false;
        }
        else {
            this.indexMetrics.set(key, {
                indexName,
                tableName,
                usageCount: 1,
                lastUsed: new Date(),
                estimatedSize,
                isUnused: false
            });
        }
        if (this.enableDetailedMetrics) {
            this.logger.debug(`Index used: ${indexName} on ${tableName}`, {
                ...context,
                operation: 'index_usage',
                indexName,
                tableName,
                usageCount: (existing === null || existing === void 0 ? void 0 : existing.usageCount) || 1
            });
        }
    }
    /**
     * Record unused index (for optimization)
     */
    recordUnusedIndex(indexName, tableName, estimatedSize, context) {
        if (!this.enableIndexTracking)
            return;
        const key = `${tableName}.${indexName}`;
        const existing = this.indexMetrics.get(key);
        if (!existing) {
            this.indexMetrics.set(key, {
                indexName,
                tableName,
                usageCount: 0,
                lastUsed: new Date(0), // Very old date
                estimatedSize,
                isUnused: true
            });
            this.logger.warn(`Unused index detected: ${indexName} on ${tableName}`, {
                ...context,
                operation: 'unused_index',
                indexName,
                tableName,
                estimatedSize
            });
        }
    }
    /**
     * Record connection pool metrics
     */
    recordConnectionPoolMetrics(activeConnections, idleConnections, totalConnections, waitingRequests = 0, context) {
        if (!this.enableConnectionPoolTracking)
            return;
        const utilizationPercent = Math.round((activeConnections / totalConnections) * 100);
        const metric = {
            activeConnections,
            idleConnections,
            totalConnections,
            waitingRequests,
            utilizationPercent,
            timestamp: new Date()
        };
        this.connectionPoolMetrics.push(metric);
        this.trimMetrics();
        // Alert on high utilization
        if (utilizationPercent > 80) {
            this.logger.warn(`High connection pool utilization: ${utilizationPercent}%`, {
                ...context,
                operation: 'connection_pool_high_utilization',
                activeConnections,
                idleConnections,
                totalConnections,
                utilizationPercent
            });
        }
        else if (this.enableDetailedMetrics) {
            this.logger.debug(`Connection pool metrics recorded`, {
                ...context,
                operation: 'connection_pool_metrics',
                activeConnections,
                idleConnections,
                totalConnections,
                utilizationPercent
            });
        }
    }
    /**
     * Get query performance statistics
     */
    getQueryStats(timeRangeMs = 60 * 60 * 1000) {
        const cutoffTime = new Date(Date.now() - timeRangeMs);
        const recentMetrics = this.queryMetrics.filter(m => m.timestamp > cutoffTime);
        if (recentMetrics.length === 0) {
            return {
                totalQueries: 0,
                slowQueries: 0,
                averageDuration: 0,
                maxDuration: 0,
                minDuration: 0,
                slowQueryPercent: 0,
                totalRowsAffected: 0,
                totalRowsReturned: 0
            };
        }
        const slowQueries = recentMetrics.filter(m => m.isSlowQuery).length;
        const durations = recentMetrics.map(m => m.duration);
        const averageDuration = durations.reduce((a, b) => a + b, 0) / durations.length;
        const maxDuration = Math.max(...durations);
        const minDuration = Math.min(...durations);
        const slowQueryPercent = (slowQueries / recentMetrics.length) * 100;
        const totalRowsAffected = recentMetrics.reduce((sum, m) => sum + (m.rowsAffected || 0), 0);
        const totalRowsReturned = recentMetrics.reduce((sum, m) => sum + (m.rowsReturned || 0), 0);
        return {
            totalQueries: recentMetrics.length,
            slowQueries,
            averageDuration: Math.round(averageDuration),
            maxDuration,
            minDuration,
            slowQueryPercent: Math.round(slowQueryPercent * 100) / 100,
            totalRowsAffected,
            totalRowsReturned
        };
    }
    /**
     * Get index utilization statistics
     */
    getIndexStats() {
        const indexArray = Array.from(this.indexMetrics.values());
        const usedIndexes = indexArray.filter(i => !i.isUnused).length;
        const unusedIndexes = indexArray.filter(i => i.isUnused).length;
        const totalEstimatedSize = indexArray.reduce((sum, i) => sum + (i.estimatedSize || 0), 0);
        const unusedIndexSize = indexArray
            .filter(i => i.isUnused)
            .reduce((sum, i) => sum + (i.estimatedSize || 0), 0);
        return {
            totalIndexes: indexArray.length,
            usedIndexes,
            unusedIndexes,
            totalEstimatedSize,
            unusedIndexSize,
            indexDetails: indexArray.sort((a, b) => b.usageCount - a.usageCount)
        };
    }
    /**
     * Get connection pool statistics
     */
    getConnectionPoolStats(timeRangeMs = 60 * 60 * 1000) {
        const cutoffTime = new Date(Date.now() - timeRangeMs);
        const recentMetrics = this.connectionPoolMetrics.filter(m => m.timestamp > cutoffTime);
        if (recentMetrics.length === 0) {
            return {
                averageUtilization: 0,
                peakUtilization: 0,
                averageActiveConnections: 0,
                averageIdleConnections: 0,
                maxWaitingRequests: 0
            };
        }
        const averageUtilization = Math.round(recentMetrics.reduce((sum, m) => sum + m.utilizationPercent, 0) / recentMetrics.length);
        const peakUtilization = Math.max(...recentMetrics.map(m => m.utilizationPercent));
        const averageActiveConnections = Math.round(recentMetrics.reduce((sum, m) => sum + m.activeConnections, 0) / recentMetrics.length);
        const averageIdleConnections = Math.round(recentMetrics.reduce((sum, m) => sum + m.idleConnections, 0) / recentMetrics.length);
        const maxWaitingRequests = Math.max(...recentMetrics.map(m => m.waitingRequests));
        return {
            averageUtilization,
            peakUtilization,
            averageActiveConnections,
            averageIdleConnections,
            maxWaitingRequests
        };
    }
    /**
     * Get slowest queries
     */
    getSlowestQueries(limit = 10, timeRangeMs = 60 * 60 * 1000) {
        const cutoffTime = new Date(Date.now() - timeRangeMs);
        return this.queryMetrics
            .filter(m => m.timestamp > cutoffTime)
            .sort((a, b) => b.duration - a.duration)
            .slice(0, limit);
    }
    /**
     * Get performance report
     */
    getPerformanceReport(timeRangeMs = 60 * 60 * 1000) {
        const queryStats = this.getQueryStats(timeRangeMs);
        const indexStats = this.getIndexStats();
        const poolStats = this.getConnectionPoolStats(timeRangeMs);
        const slowestQueries = this.getSlowestQueries(5, timeRangeMs);
        let report = '=== Query Performance Report ===\n\n';
        report += 'Query Statistics:\n';
        report += `  Total Queries: ${queryStats.totalQueries}\n`;
        report += `  Slow Queries: ${queryStats.slowQueries} (${queryStats.slowQueryPercent}%)\n`;
        report += `  Average Duration: ${queryStats.averageDuration}ms\n`;
        report += `  Max Duration: ${queryStats.maxDuration}ms\n`;
        report += `  Min Duration: ${queryStats.minDuration}ms\n`;
        report += `  Total Rows Affected: ${queryStats.totalRowsAffected}\n`;
        report += `  Total Rows Returned: ${queryStats.totalRowsReturned}\n\n`;
        report += 'Index Utilization:\n';
        report += `  Total Indexes: ${indexStats.totalIndexes}\n`;
        report += `  Used Indexes: ${indexStats.usedIndexes}\n`;
        report += `  Unused Indexes: ${indexStats.unusedIndexes}\n`;
        report += `  Total Estimated Size: ${(indexStats.totalEstimatedSize / 1024 / 1024).toFixed(2)}MB\n`;
        report += `  Unused Index Size: ${(indexStats.unusedIndexSize / 1024 / 1024).toFixed(2)}MB\n\n`;
        report += 'Connection Pool:\n';
        report += `  Average Utilization: ${poolStats.averageUtilization}%\n`;
        report += `  Peak Utilization: ${poolStats.peakUtilization}%\n`;
        report += `  Average Active Connections: ${poolStats.averageActiveConnections}\n`;
        report += `  Average Idle Connections: ${poolStats.averageIdleConnections}\n`;
        report += `  Max Waiting Requests: ${poolStats.maxWaitingRequests}\n\n`;
        if (slowestQueries.length > 0) {
            report += 'Slowest Queries:\n';
            slowestQueries.forEach((query, index) => {
                report += `  ${index + 1}. ${query.duration}ms - ${query.query.substring(0, 80)}...\n`;
            });
        }
        return report;
    }
    /**
     * Export metrics as JSON
     */
    exportMetrics(timeRangeMs = 60 * 60 * 1000) {
        const cutoffTime = new Date(Date.now() - timeRangeMs);
        return {
            queryStats: this.getQueryStats(timeRangeMs),
            indexStats: this.getIndexStats(),
            connectionPoolStats: this.getConnectionPoolStats(timeRangeMs),
            slowestQueries: this.getSlowestQueries(10, timeRangeMs),
            recentMetrics: {
                queries: this.queryMetrics.filter(m => m.timestamp > cutoffTime),
                connectionPool: this.connectionPoolMetrics.filter(m => m.timestamp > cutoffTime)
            }
        };
    }
    /**
     * Clear all metrics
     */
    clearMetrics() {
        this.queryMetrics = [];
        this.indexMetrics.clear();
        this.connectionPoolMetrics = [];
        this.logger.info('All performance metrics cleared');
    }
    /**
     * Start cleanup interval
     */
    startCleanupInterval() {
        this.cleanupInterval = setInterval(() => {
            this.cleanupOldMetrics();
        }, 60 * 60 * 1000); // Run every hour
    }
    /**
     * Clean up old metrics
     */
    cleanupOldMetrics() {
        const cutoffTime = new Date(Date.now() - this.metricsRetentionMs);
        const originalQueryCount = this.queryMetrics.length;
        const originalPoolCount = this.connectionPoolMetrics.length;
        this.queryMetrics = this.queryMetrics.filter(m => m.timestamp > cutoffTime);
        this.connectionPoolMetrics = this.connectionPoolMetrics.filter(m => m.timestamp > cutoffTime);
        const removedQueries = originalQueryCount - this.queryMetrics.length;
        const removedPool = originalPoolCount - this.connectionPoolMetrics.length;
        if (removedQueries > 0 || removedPool > 0) {
            this.logger.info(`Cleaned up old metrics: ${removedQueries} query metrics, ${removedPool} pool metrics`);
        }
    }
    /**
     * Trim metrics if they exceed max count
     */
    trimMetrics() {
        if (this.queryMetrics.length > this.maxMetricsCount) {
            const excess = this.queryMetrics.length - this.maxMetricsCount;
            this.queryMetrics.splice(0, excess);
        }
        if (this.connectionPoolMetrics.length > this.maxMetricsCount) {
            const excess = this.connectionPoolMetrics.length - this.maxMetricsCount;
            this.connectionPoolMetrics.splice(0, excess);
        }
    }
    /**
     * Shutdown the monitor
     */
    shutdown() {
        if (this.cleanupInterval) {
            clearInterval(this.cleanupInterval);
            this.cleanupInterval = null;
        }
        this.logger.info('Query Performance Monitor shut down');
    }
}
exports.QueryPerformanceMonitor = QueryPerformanceMonitor;
/**
 * Singleton instance
 */
let queryPerformanceMonitor;
/**
 * Get or create singleton instance
 */
function getQueryPerformanceMonitor(config) {
    if (!queryPerformanceMonitor) {
        queryPerformanceMonitor = new QueryPerformanceMonitor(config);
    }
    return queryPerformanceMonitor;
}
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoicXVlcnktcGVyZm9ybWFuY2UtbW9uaXRvci5qcyIsInNvdXJjZVJvb3QiOiIiLCJzb3VyY2VzIjpbInF1ZXJ5LXBlcmZvcm1hbmNlLW1vbml0b3IudHMiXSwibmFtZXMiOltdLCJtYXBwaW5ncyI6Ijs7O0FBK2hCQSxnRUFLQztBQXBpQkQsNkNBQXNEO0FBb0R0RDs7O0dBR0c7QUFDSCxNQUFhLHVCQUF1QjtJQWVsQyxZQUFZLFNBQWlDLEVBQUU7UUFidkMsaUJBQVksR0FBNkIsRUFBRSxDQUFDO1FBQzVDLGlCQUFZLEdBQXdDLElBQUksR0FBRyxFQUFFLENBQUM7UUFDOUQsMEJBQXFCLEdBQTJCLEVBQUUsQ0FBQztRQVNuRCxvQkFBZSxHQUEwQixJQUFJLENBQUM7UUFHcEQsSUFBSSxDQUFDLE1BQU0sR0FBRyxJQUFJLGVBQU0sQ0FBQyx5QkFBeUIsQ0FBQyxDQUFDO1FBRXBELElBQUksQ0FBQyxvQkFBb0IsR0FBRyxNQUFNLENBQUMsb0JBQW9CLElBQUksSUFBSSxDQUFDO1FBQ2hFLElBQUksQ0FBQyxxQkFBcUIsR0FBRyxNQUFNLENBQUMscUJBQXFCLEtBQUssS0FBSyxDQUFDO1FBQ3BFLElBQUksQ0FBQyxtQkFBbUIsR0FBRyxNQUFNLENBQUMsbUJBQW1CLEtBQUssS0FBSyxDQUFDO1FBQ2hFLElBQUksQ0FBQyw0QkFBNEIsR0FBRyxNQUFNLENBQUMsNEJBQTRCLEtBQUssS0FBSyxDQUFDO1FBQ2xGLElBQUksQ0FBQyxrQkFBa0IsR0FBRyxNQUFNLENBQUMsa0JBQWtCLElBQUksRUFBRSxHQUFHLEVBQUUsR0FBRyxFQUFFLEdBQUcsSUFBSSxDQUFDLENBQUMsV0FBVztRQUN2RixJQUFJLENBQUMsZUFBZSxHQUFHLE1BQU0sQ0FBQyxlQUFlLElBQUksS0FBSyxDQUFDO1FBRXZELElBQUksQ0FBQyxvQkFBb0IsRUFBRSxDQUFDO0lBQzlCLENBQUM7SUFFRDs7T0FFRztJQUNILFdBQVcsQ0FDVCxLQUFhLEVBQ2IsUUFBZ0IsRUFDaEIsWUFBcUIsRUFDckIsWUFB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QUMsZUFBZSxFQUFFLENBQUM7WUFDN0QsTUFBTSxNQUFNLEdBQUcsSUFBSSxDQUFDLHFCQUFxQixDQUFDLE1BQU0sR0FBRyxJQUFJLENBQUMsZUFBZSxDQUFDO1lBQ3hFLElBQUksQ0FBQyxxQkFBcUIsQ0FBQyxNQUFNLENBQUMsQ0FBQyxFQUFFLE1BQU0sQ0FBQyxDQUFDO1FBQy9DLENBQUM7SUFDSCxDQUFDO0lBRUQ7O09BRUc7SUFDSCxRQUFRO1FBQ04sSUFBSSxJQUFJLENBQUMsZUFBZSxFQUFFLENBQUM7WUFDekIsYUFBYSxDQUFDLElBQUksQ0FBQyxlQUFlLENBQUMsQ0FBQztZQUNwQyxJQUFJLENBQUMsZUFBZSxHQUFHLElBQUksQ0FBQztRQUM5QixDQUFDO1FBQ0QsSUFBSSxDQUFDLE1BQU0sQ0FBQyxJQUFJLENBQUMscUNBQXFDLENBQUMsQ0FBQztJQUMxRCxDQUFDO0NBQ0Y7QUE3ZEQsMERBNmRDO0FBRUQ7O0dBRUc7QUFDSCxJQUFJLHVCQUFnRCxDQUFDO0FBRXJEOztHQUVHO0FBQ0gsU0FBZ0IsMEJBQTBCLENBQUMsTUFBK0I7SUFDeEUsSUFBSSxDQUFDLHVCQUF1QixFQUFFLENBQUM7UUFDN0IsdUJBQXVCLEdBQUcsSUFBSSx1QkFBdUIsQ0FBQyxNQUFNLENBQUMsQ0FBQztJQUNoRSxDQUFDO0lBQ0QsT0FBTyx1QkFBdUIsQ0FBQztBQUNqQyxDQUFDIiwic291cmNlc0NvbnRlbnQiOlsiaW1wb3J0IHsgTG9nZ2VyLCBMb2dDb250ZXh0IH0gZnJvbSAnLi4vc2hhcmVkL2xvZ2dlcic7XG5cbi8qKlxuICogUXVlcnkgcGVyZm9ybWFuY2UgbWV0cmljc1xuICovXG5leHBvcnQgaW50ZXJmYWNlIFF1ZXJ5UGVyZm9ybWFuY2VNZXRyaWMge1xuICBxdWVyeTogc3RyaW5nO1xuICBkdXJhdGlvbjogbnVtYmVyO1xuICByb3dzQWZmZWN0ZWQ/OiBudW1iZXI7XG4gIHJvd3NSZXR1cm5lZD86IG51bWJlcjtcbiAgdGltZXN0YW1wOiBEYXRlO1xuICBpc1Nsb3dRdWVyeTogYm9vbGVhbjtcbiAgaW5kZXhVc2VkPzogc3RyaW5nW107XG4gIGV4ZWN1dGlvblBsYW4/OiBzdHJpbmc7XG59XG5cbi8qKlxuICogSW5kZXggdXRpbGl6YXRpb24gbWV0cmljc1xuICovXG5leHBvcnQgaW50ZXJmYWNlIEluZGV4VXRpbGl6YXRpb25NZXRyaWMge1xuICBpbmRleE5hbWU6IHN0cmluZztcbiAgdGFibGVOYW1lOiBzdHJpbmc7XG4gIHVzYWdlQ291bnQ6IG51bWJlcjtcbiAgbGFzdFVzZWQ6IERhdGU7XG4gIGVzdGltYXRlZFNpemU/OiBudW1iZXI7XG4gIGlzVW51c2VkOiBib29sZWFuO1xufVxuXG4vKipcbiAqIENvbm5lY3Rpb24gcG9vbCBtZXRyaWNzXG4gKi9cbmV4cG9ydCBpbnRlcmZhY2UgQ29ubmVjdGlvblBvb2xNZXRyaWMge1xuICBhY3RpdmVDb25uZWN0aW9uczogbnVtYmVyO1xuICBpZGxlQ29ubmVjdGlvbnM6IG51bWJlcjtcbiAgdG90YWxDb25uZWN0aW9uczogbnVtYmVyO1xuICB3YWl0aW5nUmVxdWVzdHM6IG51bWJlcjtcbiAgdXRpbGl6YXRpb25QZXJjZW50OiBudW1iZXI7XG4gIHRpbWVzdGFtcDogRGF0ZTtcbn1cblxuLyoqXG4gKiBRdWVyeSBwZXJmb3JtYW5jZSBtb25pdG9yaW5nIGNvbmZpZ3VyYXRpb25cbiAqL1xuZXhwb3J0IGludGVyZmFjZSBRdWVyeVBlcmZvcm1hbmNlQ29uZmlnIHtcbiAgc2xvd1F1ZXJ5VGhyZXNob2xkTXM/OiBudW1iZXI7XG4gIGVuYWJsZURldGFpbGVkTWV0cmljcz86IGJvb2xlYW47XG4gIGVuYWJsZUluZGV4VHJhY2tpbmc/OiBib29sZWFuO1xuICBlbmFibGVDb25uZWN0aW9uUG9vbFRyYWNraW5nPzogYm9vbGVhbjtcbiAgbWV0cmljc1JldGVudGlvbk1zPzogbnVtYmVyO1xuICBtYXhNZXRyaWNzQ291bnQ/OiBudW1iZXI7XG59XG5cbi8qKlxuICogUXVlcnkgUGVyZm9ybWFuY2UgTW9uaXRvciBmb3IgUHJpc21hIG9wZXJhdGlvbnNcbiAqIFRyYWNrcyBxdWVyeSBwZXJmb3JtYW5jZSwgaW5kZXggdXRpbGl6YXRpb24sIGFuZCBjb25uZWN0aW9uIHBvb2wgbWV0cmljc1xuICovXG5leHBvcnQgY2xhc3MgUXVlcnlQZXJmb3JtYW5jZU1vbml0b3Ige1xuICBwcml2YXRlIGxvZ2dlcjogTG9nZ2VyO1xuICBwcml2YXRlIHF1ZXJ5TWV0cmljczogUXVlcnlQZXJmb3JtYW5jZU1ldHJpY1tdID0gW107XG4gIHByaXZhdGUgaW5kZXhNZXRyaWNzOiBNYXA8c3RyaW5nLCBJbmRleFV0aWxpemF0aW9uTWV0cmljPiA9IG5ldyBNYXAoKTtcbiAgcHJpdmF0ZSBjb25uZWN0aW9uUG9vbE1ldHJpY3M6IENvbm5lY3Rpb25Qb29sTWV0cmljW10gPSBbXTtcbiAgXG4gIHByaXZhdGUgc2xvd1F1ZXJ5VGhyZXNob2xkTXM6IG51bWJlcjtcbiAgcHJpdmF0ZSBlbmFibGVEZXRhaWxlZE1ldHJpY3M6IGJvb2xlYW47XG4gIHByaXZhdGUgZW5hYmxlSW5kZXhUcmFja2luZzogYm9vbGVhbjtcbiAgcHJpdmF0ZSBlbmFibGVDb25uZWN0aW9uUG9vbFRyYWNraW5nOiBib29sZWFuO1xuICBwcml2YXRlIG1ldHJpY3NSZXRlbnRpb25NczogbnVtYmVyO1xuICBwcml2YXRlIG1heE1ldHJpY3NDb3VudDogbnVtYmVyO1xuICBcbiAgcHJpdmF0ZSBjbGVhbnVwSW50ZXJ2YWw6IE5vZGVKUy5UaW1lb3V0IHwgbnVsbCA9IG51bGw7XG5cbiAgY29uc3RydWN0b3IoY29uZmlnOiBRdWVyeVBlcmZvcm1hbmNlQ29uZmlnID0ge30pIHtcbiAgICB0aGlzLmxvZ2dlciA9IG5ldyBMb2dnZXIoJ1F1ZXJ5UGVyZm9ybWFuY2VNb25pdG9yJyk7XG4gICAgXG4gICAgdGhpcy5zbG93UXVlcnlUaHJlc2hvbGRNcyA9IGNvbmZpZy5zbG93UXVlcnlUaHJlc2hvbGRNcyB8fCAxMDAwO1xuICAgIHRoaXMuZW5hYmxlRGV0YWlsZWRNZXRyaWNzID0gY29uZmlnLmVuYWJsZURldGFpbGVkTWV0cmljcyAhPT0gZmFsc2U7XG4gICAgdGhpcy5lbmFibGVJbmRleFRyYWNraW5nID0gY29uZmlnLmVuYWJsZUluZGV4VHJhY2tpbmcgIT09IGZhbHNlO1xuICAgIHRoaXMuZW5hYmxlQ29ubmVjdGlvblBvb2xUcmFja2luZyA9IGNvbmZpZy5lbmFibGVDb25uZWN0aW9uUG9vbFRyYWNraW5nICE9PSBmYWxzZTtcbiAgICB0aGlzLm1ldHJpY3NSZXRlbnRpb25NcyA9IGNvbmZpZy5tZXRyaWNzUmV0ZW50aW9uTXMgfHwgMjQgKiA2MCAqIDYwICogMTAwMDsgLy8gMjQgaG91cnNcbiAgICB0aGlzLm1heE1ldHJpY3NDb3VudCA9IGNvbmZpZy5tYXhNZXRyaWNzQ291bnQgfHwgMTAwMDA7XG4gICAgXG4gICAgdGhpcy5zdGFydENsZWFudXBJbnRlcnZhbCgpO1xuICB9XG5cbiAgLyoqXG4gICAqIFJlY29yZCBhIHF1ZXJ5IGV4ZWN1dGlvblxuICAgKi9cbiAgcmVjb3JkUXVlcnkoXG4gICAgcXVlcnk6IHN0cmluZyxcbiAgICBkdXJhdGlvbjogbnVtYmVyLFxuICAgIHJvd3NBZmZlY3RlZD86IG51bWJlcixcbiAgICByb3dzUmV0dXJuZWQ/OiBudW1iZXIsXG4gICAgaW5kZXhVc2VkPzogc3RyaW5nW10sXG4gICAgY29udGV4dD86IExvZ0NvbnRleHRcbiAgKTogdm9pZCB7XG4gICAgY29uc3QgaXNTbG93UXVlcnkgPSBkdXJhdGlvbiA+IHRoaXMuc2xvd1F1ZXJ5VGhyZXNob2xkTXM7XG4gICAgXG4gICAgY29uc3QgbWV0cmljOiBRdWVyeVBlcmZvcm1hbmNlTWV0cmljID0ge1xuICAgICAgcXVlcnksXG4gICAgICBkdXJhdGlvbixcbiAgICAgIHJvd3NBZmZlY3RlZCxcbiAgICAgIHJvd3NSZXR1cm5lZCxcbiAgICAgIHRpbWVzdGFtcDogbmV3IERhdGUoKSxcbiAgICAgIGlzU2xvd1F1ZXJ5LFxuICAgICAgaW5kZXhVc2VkXG4gICAgfTtcblxuICAgIHRoaXMucXVlcnlNZXRyaWNzLnB1c2gobWV0cmljKTtcbiAgICB0aGlzLnRyaW1NZXRyaWNzKCk7XG5cbiAgICAvLyBMb2cgc2xvdyBxdWVyaWVzXG4gICAgaWYgKGlzU2xvd1F1ZXJ5KSB7XG4gICAgICB0aGlzLmxvZ2dlci53YXJuKFxuICAgICAgICBgU2xvdyBxdWVyeSBkZXRlY3RlZDogJHtkdXJhdGlvbn1tcyAtICR7cXVlcnkuc3Vic3RyaW5nKDAsIDEwMCl9Li4uYCxcbiAgICAgICAge1xuICAgICAgICAgIC4uLmNvbnRleHQsXG4gICAgICAgICAgb3BlcmF0aW9uOiAnc2xvd19xdWVyeScsXG4gICAgICAgICAgZHVyYXRpb24sXG4gICAgICAgICAgcm93c0FmZmVjdGVkLFxuICAgICAgICAgIHJvd3NSZXR1cm5lZCxcbiAgICAgICAgICBpbmRleFVzZWQ6IGluZGV4VXNlZD8uam9pbignLCcpXG4gICAgICAgIH1cbiAgICAgICk7XG4gICAgfSBlbHNlIGlmICh0aGlzLmVuYWJsZURldGFpbGVkTWV0cmljcykge1xuICAgICAgdGhpcy5sb2dnZXIuZGVidWcoXG4gICAgICAgIGBRdWVyeSBleGVjdXRlZDogJHtkdXJhdGlvbn1tc2AsXG4gICAgICAgIHtcbiAgICAgICAgICAuLi5jb250ZXh0LFxuICAgICAgICAgIG9wZXJhdGlvbjogJ3F1ZXJ5X2V4ZWN1dGlvbicsXG4gICAgICAgICAgZHVyYXRpb24sXG4gICAgICAgICAgcm93c0FmZmVjdGVkLFxuICAgICAgICAgIHJvd3NSZXR1cm5lZFxuICAgICAgICB9XG4gICAgICApO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBSZWNvcmQgaW5kZXggdXRpbGl6YXRpb25cbiAgICovXG4gIHJlY29yZEluZGV4VXNhZ2UoXG4gICAgaW5kZXhOYW1lOiBzdHJpbmcsXG4gICAgdGFibGVOYW1lOiBzdHJpbmcsXG4gICAgZXN0aW1hdGVkU2l6ZT86IG51bWJlcixcbiAgICBjb250ZXh0PzogTG9nQ29udGV4dFxuICApOiB2b2lkIHtcbiAgICBpZiAoIXRoaXMuZW5hYmxlSW5kZXhUcmFja2luZykgcmV0dXJuO1xuXG4gICAgY29uc3Qga2V5ID0gYCR7dGFibGVOYW1lfS4ke2luZGV4TmFtZX1gO1xuICAgIGNvbnN0IGV4aXN0aW5nID0gdGhpcy5pbmRleE1ldHJpY3MuZ2V0KGtleSk7XG5cbiAgICBpZiAoZXhpc3RpbmcpIHtcbiAgICAgIGV4aXN0aW5nLnVzYWdlQ291bnQrKztcbiAgICAgIGV4aXN0aW5nLmxhc3RVc2VkID0gbmV3IERhdGUoKTtcbiAgICAgIGV4aXN0aW5nLmlzVW51c2VkID0gZmFsc2U7XG4gICAgfSBlbHNlIHtcbiAgICAgIHRoaXMuaW5kZXhNZXRyaWNzLnNldChrZXksIHtcbiAgICAgICAgaW5kZXhOYW1lLFxuICAgICAgICB0YWJsZU5hbWUsXG4gICAgICAgIHVzYWdlQ291bnQ6IDEsXG4gICAgICAgIGxhc3RVc2VkOiBuZXcgRGF0ZSgpLFxuICAgICAgICBlc3RpbWF0ZWRTaXplLFxuICAgICAgICBpc1VudXNlZDogZmFsc2VcbiAgICAgIH0pO1xuICAgIH1cblxuICAgIGlmICh0aGlzLmVuYWJsZURldGFpbGVkTWV0cmljcykge1xuICAgICAgdGhpcy5sb2dnZXIuZGVidWcoXG4gICAgICAgIGBJbmRleCB1c2VkOiAke2luZGV4TmFtZX0gb24gJHt0YWJsZU5hbWV9YCxcbiAgICAgICAge1xuICAgICAgICAgIC4uLmNvbnRleHQsXG4gICAgICAgICAgb3BlcmF0aW9uOiAnaW5kZXhfdXNhZ2UnLFxuICAgICAgICAgIGluZGV4TmFtZSxcbiAgICAgICAgICB0YWJsZU5hbWUsXG4gICAgICAgICAgdXNhZ2VDb3VudDogZXhpc3Rpbmc/LnVzYWdlQ291bnQgfHwgMVxuICAgICAgICB9XG4gICAgICApO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBSZWNvcmQgdW51c2VkIGluZGV4IChmb3Igb3B0aW1pemF0aW9uKVxuICAgKi9cbiAgcmVjb3JkVW51c2VkSW5kZXgoXG4gICAgaW5kZXhOYW1lOiBzdHJpbmcsXG4gICAgdGFibGVOYW1lOiBzdHJpbmcsXG4gICAgZXN0aW1hdGVkU2l6ZT86IG51bWJlcixcbiAgICBjb250ZXh0PzogTG9nQ29udGV4dFxuICApOiB2b2lkIHtcbiAgICBpZiAoIXRoaXMuZW5hYmxlSW5kZXhUcmFja2luZykgcmV0dXJuO1xuXG4gICAgY29uc3Qga2V5ID0gYCR7dGFibGVOYW1lfS4ke2luZGV4TmFtZX1gO1xuICAgIGNvbnN0IGV4aXN0aW5nID0gdGhpcy5pbmRleE1ldHJpY3MuZ2V0KGtleSk7XG5cbiAgICBpZiAoIWV4aXN0aW5nKSB7XG4gICAgICB0aGlzLmluZGV4TWV0cmljcy5zZXQoa2V5LCB7XG4gICAgICAgIGluZGV4TmFtZSxcbiAgICAgICAgdGFibGVOYW1lLFxuICAgICAgICB1c2FnZUNvdW50OiAwLFxuICAgICAgICBsYXN0VXNlZDogbmV3IERhdGUoMCksIC8vIFZlcnkgb2xkIGRhdGVcbiAgICAgICAgZXN0aW1hdGVkU2l6ZSxcbiAgICAgICAgaXNVbnVzZWQ6IHRydWVcbiAgICAgIH0pO1xuXG4gICAgICB0aGlzLmxvZ2dlci53YXJuKFxuICAgICAgICBgVW51c2VkIGluZGV4IGRldGVjdGVkOiAke2luZGV4TmFtZX0gb24gJHt0YWJsZU5hbWV9YCxcbiAgICAgICAge1xuICAgICAgICAgIC4uLmNvbnRleHQsXG4gICAgICAgICAgb3BlcmF0aW9uOiAndW51c2VkX2luZGV4JyxcbiAgICAgICAgICBpbmRleE5hbWUsXG4gICAgICAgICAgdGFibGVOYW1lLFxuICAgICAgICAgIGVzdGltYXRlZFNpemVcbiAgICAgICAgfVxuICAgICAgKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogUmVjb3JkIGNvbm5lY3Rpb24gcG9vbCBtZXRyaWNzXG4gICAqL1xuICByZWNvcmRDb25uZWN0aW9uUG9vbE1ldHJpY3MoXG4gICAgYWN0aXZlQ29ubmVjdGlvbnM6IG51bWJlcixcbiAgICBpZGxlQ29ubmVjdGlvbnM6IG51bWJlcixcbiAgICB0b3RhbENvbm5lY3Rpb25zOiBudW1iZXIsXG4gICAgd2FpdGluZ1JlcXVlc3RzOiBudW1iZXIgPSAwLFxuICAgIGNvbnRleHQ/OiBMb2dDb250ZXh0XG4gICk6IHZvaWQge1xuICAgIGlmICghdGhpcy5lbmFibGVDb25uZWN0aW9uUG9vbFRyYWNraW5nKSByZXR1cm47XG5cbiAgICBjb25zdCB1dGlsaXphdGlvblBlcmNlbnQgPSBNYXRoLnJvdW5kKChhY3RpdmVDb25uZWN0aW9ucyAvIHRvdGFsQ29ubmVjdGlvbnMpICogMTAwKTtcblxuICAgIGNvbnN0IG1ldHJpYzogQ29ubmVjdGlvblBvb2xNZXRyaWMgPSB7XG4gICAgICBhY3RpdmVDb25uZWN0aW9ucyxcbiAgICAgIGlkbGVDb25uZWN0aW9ucyxcbiAgICAgIHRvdGFsQ29ubmVjdGlvbnMsXG4gICAgICB3YWl0aW5nUmVxdWVzdHMsXG4gICAgICB1dGlsaXphdGlvblBlcmNlbnQsXG4gICAgICB0aW1lc3RhbXA6IG5ldyBEYXRlKClcbiAgICB9O1xuXG4gICAgdGhpcy5jb25uZWN0aW9uUG9vbE1ldHJpY3MucHVzaChtZXRyaWMpO1xuICAgIHRoaXMudHJpbU1ldHJpY3MoKTtcblxuICAgIC8vIEFsZXJ0IG9uIGhpZ2ggdXRpbGl6YXRpb25cbiAgICBpZiAodXRpbGl6YXRpb25QZXJjZW50ID4gODApIHtcbiAgICAgIHRoaXMubG9nZ2VyLndhcm4oXG4gICAgICAgIGBIaWdoIGNvbm5lY3Rpb24gcG9vbCB1dGlsaXphdGlvbjogJHt1dGlsaXphdGlvblBlcmNlbnR9JWAsXG4gICAgICAgIHtcbiAgICAgICAgICAuLi5jb250ZXh0LFxuICAgICAgICAgIG9wZXJhdGlvbjogJ2Nvbm5lY3Rpb25fcG9vbF9oaWdoX3V0aWxpemF0aW9uJyxcbiAgICAgICAgICBhY3RpdmVDb25uZWN0aW9ucyxcbiAgICAgICAgICBpZGxlQ29ubmVjdGlvbnMsXG4gICAgICAgICAgdG90YWxDb25uZWN0aW9ucyxcbiAgICAgICAgICB1dGlsaXphdGlvblBlcmNlbnRcbiAgICAgICAgfVxuICAgICAgKTtcbiAgICB9IGVsc2UgaWYgKHRoaXMuZW5hYmxlRGV0YWlsZWRNZXRyaWNzKSB7XG4gICAgICB0aGlzLmxvZ2dlci5kZWJ1ZyhcbiAgICAgICAgYENvbm5lY3Rpb24gcG9vbCBtZXRyaWNzIHJlY29yZGVkYCxcbiAgICAgICAge1xuICAgICAgICAgIC4uLmNvbnRleHQsXG4gICAgICAgICAgb3BlcmF0aW9uOiAnY29ubmVjdGlvbl9wb29sX21ldHJpY3MnLFxuICAgICAgICAgIGFjdGl2ZUNvbm5lY3Rpb25zLFxuICAgICAgICAgIGlkbGVDb25uZWN0aW9ucyxcbiAgICAgICAgICB0b3RhbENvbm5lY3Rpb25zLFxuICAgICAgICAgIHV0aWxpemF0aW9uUGVyY2VudFxuICAgICAgICB9XG4gICAgICApO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBHZXQgcXVlcnkgcGVyZm9ybWFuY2Ugc3RhdGlzdGljc1xuICAgKi9cbiAgZ2V0UXVlcnlTdGF0cyh0aW1lUmFuZ2VNczogbnVtYmVyID0gNjAgKiA2MCAqIDEwMDApOiB7XG4gICAgdG90YWxRdWVyaWVzOiBudW1iZXI7XG4gICAgc2xvd1F1ZXJpZXM6IG51bWJlcjtcbiAgICBhdmVyYWdlRHVyYXRpb246IG51bWJlcjtcbiAgICBtYXhEdXJhdGlvbjogbnVtYmVyO1xuICAgIG1pbkR1cmF0aW9uOiBudW1iZXI7XG4gICAgc2xvd1F1ZXJ5UGVyY2VudDogbnVtYmVyO1xuICAgIHRvdGFsUm93c0FmZmVjdGVkOiBudW1iZXI7XG4gICAgdG90YWxSb3dzUmV0dXJuZWQ6IG51bWJlcjtcbiAgfSB7XG4gICAgY29uc3QgY3V0b2ZmVGltZSA9IG5ldyBEYXRlKERhdGUubm93KCkgLSB0aW1lUmFuZ2VNcyk7XG4gICAgY29uc3QgcmVjZW50TWV0cmljcyA9IHRoaXMucXVlcnlNZXRyaWNzLmZpbHRlcihtID0+IG0udGltZXN0YW1wID4gY3V0b2ZmVGltZSk7XG5cbiAgICBpZiAocmVjZW50TWV0cmljcy5sZW5ndGggPT09IDApIHtcbiAgICAgIHJldHVybiB7XG4gICAgICAgIHRvdGFsUXVlcmllczogMCxcbiAgICAgICAgc2xvd1F1ZXJpZXM6IDAsXG4gICAgICAgIGF2ZXJhZ2VEdXJhdGlvbjogMCxcbiAgICAgICAgbWF4RHVyYXRpb246IDAsXG4gICAgICAgIG1pbkR1cmF0aW9uOiAwLFxuICAgICAgICBzbG93UXVlcnlQZXJjZW50OiAwLFxuICAgICAgICB0b3RhbFJvd3NBZmZlY3RlZDogMCxcbiAgICAgICAgdG90YWxSb3dzUmV0dXJuZWQ6IDBcbiAgICAgIH07XG4gICAgfVxuXG4gICAgY29uc3Qgc2xvd1F1ZXJpZXMgPSByZWNlbnRNZXRyaWNzLmZpbHRlcihtID0+IG0uaXNTbG93UXVlcnkpLmxlbmd0aDtcbiAgICBjb25zdCBkdXJhdGlvbnMgPSByZWNlbnRNZXRyaWNzLm1hcChtID0+IG0uZHVyYXRpb24pO1xuICAgIGNvbnN0IGF2ZXJhZ2VEdXJhdGlvbiA9IGR1cmF0aW9ucy5yZWR1Y2UoKGEsIGIpID0+IGEgKyBiLCAwKSAvIGR1cmF0aW9ucy5sZW5ndGg7XG4gICAgY29uc3QgbWF4RHVyYXRpb24gPSBNYXRoLm1heCguLi5kdXJhdGlvbnMpO1xuICAgIGNvbnN0IG1pbkR1cmF0aW9uID0gTWF0aC5taW4oLi4uZHVyYXRpb25zKTtcbiAgICBjb25zdCBzbG93UXVlcnlQZXJjZW50ID0gKHNsb3dRdWVyaWVzIC8gcmVjZW50TWV0cmljcy5sZW5ndGgpICogMTAwO1xuICAgIGNvbnN0IHRvdGFsUm93c0FmZmVjdGVkID0gcmVjZW50TWV0cmljcy5yZWR1Y2UoKHN1bSwgbSkgPT4gc3VtICsgKG0ucm93c0FmZmVjdGVkIHx8IDApLCAwKTtcbiAgICBjb25zdCB0b3RhbFJvd3NSZXR1cm5lZCA9IHJlY2VudE1ldHJpY3MucmVkdWNlKChzdW0sIG0pID0+IHN1bSArIChtLnJvd3NSZXR1cm5lZCB8fCAwKSwgMCk7XG5cbiAgICByZXR1cm4ge1xuICAgICAgdG90YWxRdWVyaWVzOiByZWNlbnRNZXRyaWNzLmxlbmd0aCxcbiAgICAgIHNsb3dRdWVyaWVzLFxuICAgICAgYXZlcmFnZUR1cmF0aW9uOiBNYXRoLnJvdW5kKGF2ZXJhZ2VEdXJhdGlvbiksXG4gICAgICBtYXhEdXJhdGlvbixcbiAgICAgIG1pbkR1cmF0aW9uLFxuICAgICAgc2xvd1F1ZXJ5UGVyY2VudDogTWF0aC5yb3VuZChzbG93UXVlcnlQZXJjZW50ICogMTAwKSAvIDEwMCxcbiAgICAgIHRvdGFsUm93c0FmZmVjdGVkLFxuICAgICAgdG90YWxSb3dzUmV0dXJuZWRcbiAgICB9O1xuICB9XG5cbiAgLyoqXG4gICAqIEdldCBpbmRleCB1dGlsaXphdGlvbiBzdGF0aXN0aWNzXG4gICAqL1xuICBnZXRJbmRleFN0YXRzKCk6IHtcbiAgICB0b3RhbEluZGV4ZXM6IG51bWJlcjtcbiAgICB1c2VkSW5kZXhlczogbnVtYmVyO1xuICAgIHVudXNlZEluZGV4ZXM6IG51bWJlcjtcbiAgICB0b3RhbEVzdGltYXRlZFNpemU6IG51bWJlcjtcbiAgICB1bnVzZWRJbmRleFNpemU6IG51bWJlcjtcbiAgICBpbmRleERldGFpbHM6IEluZGV4VXRpbGl6YXRpb25NZXRyaWNbXTtcbiAgfSB7XG4gICAgY29uc3QgaW5kZXhBcnJheSA9IEFycmF5LmZyb20odGhpcy5pbmRleE1ldHJpY3MudmFsdWVzKCkpO1xuICAgIGNvbnN0IHVzZWRJbmRleGVzID0gaW5kZXhBcnJheS5maWx0ZXIoaSA9PiAhaS5pc1VudXNlZCkubGVuZ3RoO1xuICAgIGNvbnN0IHVudXNlZEluZGV4ZXMgPSBpbmRleEFycmF5LmZpbHRlcihpID0+IGkuaXNVbnVzZWQpLmxlbmd0aDtcbiAgICBjb25zdCB0b3RhbEVzdGltYXRlZFNpemUgPSBpbmRleEFycmF5LnJlZHVjZSgoc3VtLCBpKSA9PiBzdW0gKyAoaS5lc3RpbWF0ZWRTaXplIHx8IDApLCAwKTtcbiAgICBjb25zdCB1bnVzZWRJbmRleFNpemUgPSBpbmRleEFycmF5XG4gICAgICAuZmlsdGVyKGkgPT4gaS5pc1VudXNlZClcbiAgICAgIC5yZWR1Y2UoKHN1bSwgaSkgPT4gc3VtICsgKGkuZXN0aW1hdGVkU2l6ZSB8fCAwKSwgMCk7XG5cbiAgICByZXR1cm4ge1xuICAgICAgdG90YWxJbmRleGVzOiBpbmRleEFycmF5Lmxlbmd0aCxcbiAgICAgIHVzZWRJbmRleGVzLFxuICAgICAgdW51c2VkSW5kZXhlcyxcbiAgICAgIHRvdGFsRXN0aW1hdGVkU2l6ZSxcbiAgICAgIHVudXNlZEluZGV4U2l6ZSxcbiAgICAgIGluZGV4RGV0YWlsczogaW5kZXhBcnJheS5zb3J0KChhLCBiKSA9PiBiLnVzYWdlQ291bnQgLSBhLnVzYWdlQ291bnQpXG4gICAgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXQgY29ubmVjdGlvbiBwb29sIHN0YXRpc3RpY3NcbiAgICovXG4gIGdldENvbm5lY3Rpb25Qb29sU3RhdHModGltZVJhbmdlTXM6IG51bWJlciA9IDYwICogNjAgKiAxMDAwKToge1xuICAgIGF2ZXJhZ2VVdGlsaXphdGlvbjogbnVtYmVyO1xuICAgIHBlYWtVdGlsaXphdGlvbjogbnVtYmVyO1xuICAgIGF2ZXJhZ2VBY3RpdmVDb25uZWN0aW9uczogbnVtYmVyO1xuICAgIGF2ZXJhZ2VJZGxlQ29ubmVjdGlvbnM6IG51bWJlcjtcbiAgICBtYXhXYWl0aW5nUmVxdWVzdHM6IG51bWJlcjtcbiAgfSB7XG4gICAgY29uc3QgY3V0b2ZmVGltZSA9IG5ldyBEYXRlKERhdGUubm93KCkgLSB0aW1lUmFuZ2VNcyk7XG4gICAgY29uc3QgcmVjZW50TWV0cmljcyA9IHRoaXMuY29ubmVjdGlvblBvb2xNZXRyaWNzLmZpbHRlcihtID0+IG0udGltZXN0YW1wID4gY3V0b2ZmVGltZSk7XG5cbiAgICBpZiAocmVjZW50TWV0cmljcy5sZW5ndGggPT09IDApIHtcbiAgICAgIHJldHVybiB7XG4gICAgICAgIGF2ZXJhZ2VVdGlsaXphdGlvbjogMCxcbiAgICAgICAgcGVha1V0aWxpemF0aW9uOiAwLFxuICAgICAgICBhdmVyYWdlQWN0aXZlQ29ubmVjdGlvbnM6IDAsXG4gICAgICAgIGF2ZXJhZ2VJZGxlQ29ubmVjdGlvbnM6IDAsXG4gICAgICAgIG1heFdhaXRpbmdSZXF1ZXN0czogMFxuICAgICAgfTtcbiAgICB9XG5cbiAgICBjb25zdCBhdmVyYWdlVXRpbGl6YXRpb24gPSBNYXRoLnJvdW5kKFxuICAgICAgcmVjZW50TWV0cmljcy5yZWR1Y2UoKHN1bSwgbSkgPT4gc3VtICsgbS51dGlsaXphdGlvblBlcmNlbnQsIDApIC8gcmVjZW50TWV0cmljcy5sZW5ndGhcbiAgICApO1xuICAgIGNvbnN0IHBlYWtVdGlsaXphdGlvbiA9IE1hdGgubWF4KC4uLnJlY2VudE1ldHJpY3MubWFwKG0gPT4gbS51dGlsaXphdGlvblBlcmNlbnQpKTtcbiAgICBjb25zdCBhdmVyYWdlQWN0aXZlQ29ubmVjdGlvbnMgPSBNYXRoLnJvdW5kKFxuICAgICAgcmVjZW50TWV0cmljcy5yZWR1Y2UoKHN1bSwgbSkgPT4gc3VtICsgbS5hY3RpdmVDb25uZWN0aW9ucywgMCkgLyByZWNlbnRNZXRyaWNzLmxlbmd0aFxuICAgICk7XG4gICAgY29uc3QgYXZlcmFnZUlkbGVDb25uZWN0aW9ucyA9IE1hdGgucm91bmQoXG4gICAgICByZWNlbnRNZXRyaWNzLnJlZHVjZSgoc3VtLCBtKSA9PiBzdW0gKyBtLmlkbGVDb25uZWN0aW9ucywgMCkgLyByZWNlbnRNZXRyaWNzLmxlbmd0aFxuICAgICk7XG4gICAgY29uc3QgbWF4V2FpdGluZ1JlcXVlc3RzID0gTWF0aC5tYXgoLi4ucmVjZW50TWV0cmljcy5tYXAobSA9PiBtLndhaXRpbmdSZXF1ZXN0cykpO1xuXG4gICAgcmV0dXJuIHtcbiAgICAgIGF2ZXJhZ2VVdGlsaXphdGlvbixcbiAgICAgIHBlYWtVdGlsaXphdGlvbixcbiAgICAgIGF2ZXJhZ2VBY3RpdmVDb25uZWN0aW9ucyxcbiAgICAgIGF2ZXJhZ2VJZGxlQ29ubmVjdGlvbnMsXG4gICAgICBtYXhXYWl0aW5nUmVxdWVzdHNcbiAgICB9O1xuICB9XG5cbiAgLyoqXG4gICAqIEdldCBzbG93ZXN0IHF1ZXJpZXNcbiAgICovXG4gIGdldFNsb3dlc3RRdWVyaWVzKGxpbWl0OiBudW1iZXIgPSAxMCwgdGltZVJhbmdlTXM6IG51bWJlciA9IDYwICogNjAgKiAxMDAwKTogUXVlcnlQZXJmb3JtYW5jZU1ldHJpY1tdIHtcbiAgICBjb25zdCBjdXRvZmZUaW1lID0gbmV3IERhdGUoRGF0ZS5ub3coKSAtIHRpbWVSYW5nZU1zKTtcbiAgICByZXR1cm4gdGhpcy5xdWVyeU1ldHJpY3NcbiAgICAgIC5maWx0ZXIobSA9PiBtLnRpbWVzdGFtcCA+IGN1dG9mZlRpbWUpXG4gICAgICAuc29ydCgoYSwgYikgPT4gYi5kdXJhdGlvbiAtIGEuZHVyYXRpb24pXG4gICAgICAuc2xpY2UoMCwgbGltaXQpO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldCBwZXJmb3JtYW5jZSByZXBvcnRcbiAgICovXG4gIGdldFBlcmZvcm1hbmNlUmVwb3J0KHRpbWVSYW5nZU1zOiBudW1iZXIgPSA2MCAqIDYwICogMTAwMCk6IHN0cmluZyB7XG4gICAgY29uc3QgcXVlcnlTdGF0cyA9IHRoaXMuZ2V0UXVlcnlTdGF0cyh0aW1lUmFuZ2VNcyk7XG4gICAgY29uc3QgaW5kZXhTdGF0cyA9IHRoaXMuZ2V0SW5kZXhTdGF0cygpO1xuICAgIGNvbnN0IHBvb2xTdGF0cyA9IHRoaXMuZ2V0Q29ubmVjdGlvblBvb2xTdGF0cyh0aW1lUmFuZ2VNcyk7XG4gICAgY29uc3Qgc2xvd2VzdFF1ZXJpZXMgPSB0aGlzLmdldFNsb3dlc3RRdWVyaWVzKDUsIHRpbWVSYW5nZU1zKTtcblxuICAgIGxldCByZXBvcnQgPSAnPT09IFF1ZXJ5IFBlcmZvcm1hbmNlIFJlcG9ydCA9PT1cXG5cXG4nO1xuXG4gICAgcmVwb3J0ICs9ICdRdWVyeSBTdGF0aXN0aWNzOlxcbic7XG4gICAgcmVwb3J0ICs9IGAgIFRvdGFsIFF1ZXJpZXM6ICR7cXVlcnlTdGF0cy50b3RhbFF1ZXJpZXN9XFxuYDtcbiAgICByZXBvcnQgKz0gYCAgU2xvdyBRdWVyaWVzOiAke3F1ZXJ5U3RhdHMuc2xvd1F1ZXJpZXN9ICgke3F1ZXJ5U3RhdHMuc2xvd1F1ZXJ5UGVyY2VudH0lKVxcbmA7XG4gICAgcmVwb3J0ICs9IGAgIEF2ZXJhZ2UgRHVyYXRpb246ICR7cXVlcnlTdGF0cy5hdmVyYWdlRHVyYXRpb259bXNcXG5gO1xuICAgIHJlcG9ydCArPSBgICBNYXggRHVyYXRpb246ICR7cXVlcnlTdGF0cy5tYXhEdXJhdGlvbn1tc1xcbmA7XG4gICAgcmVwb3J0ICs9IGAgIE1pbiBEdXJhdGlvbjogJHtxdWVyeVN0YXRzLm1pbkR1cmF0aW9ufW1zXFxuYDtcbiAgICByZXBvcnQgKz0gYCAgVG90YWwgUm93cyBBZmZlY3RlZDogJHtxdWVyeVN0YXRzLnRvdGFsUm93c0FmZmVjdGVkfVxcbmA7XG4gICAgcmVwb3J0ICs9IGAgIFRvdGFsIFJvd3MgUmV0dXJuZWQ6ICR7cXVlcnlTdGF0cy50b3RhbFJvd3NSZXR1cm5lZH1cXG5cXG5gO1xuXG4gICAgcmVwb3J0ICs9ICdJbmRleCBVdGlsaXphdGlvbjpcXG4nO1xuICAgIHJlcG9ydCArPSBgICBUb3RhbCBJbmRleGVzOiAke2luZGV4U3RhdHMudG90YWxJbmRleGVzfVxcbmA7XG4gICAgcmVwb3J0ICs9IGAgIFVzZWQgSW5kZXhlczogJHtpbmRleFN0YXRzLnVzZWRJbmRleGVzfVxcbmA7XG4gICAgcmVwb3J0ICs9IGAgIFVudXNlZCBJbmRleGVzOiAke2luZGV4U3RhdHMudW51c2VkSW5kZXhlc31cXG5gO1xuICAgIHJlcG9ydCArPSBgICBUb3RhbCBFc3RpbWF0ZWQgU2l6ZTogJHsoaW5kZXhTdGF0cy50b3RhbEVzdGltYXRlZFNpemUgLyAxMDI0IC8gMTAyNCkudG9GaXhlZCgyKX1NQlxcbmA7XG4gICAgcmVwb3J0ICs9IGAgIFVudXNlZCBJbmRleCBTaXplOiAkeyhpbmRleFN0YXRzLnVudXNlZEluZGV4U2l6ZSAvIDEwMjQgLyAxMDI0KS50b0ZpeGVkKDIpfU1CXFxuXFxuYDtcblxuICAgIHJlcG9ydCArPSAnQ29ubmVjdGlvbiBQb29sOlxcbic7XG4gICAgcmVwb3J0ICs9IGAgIEF2ZXJhZ2UgVXRpbGl6YXRpb246ICR7cG9vbFN0YXRzLmF2ZXJhZ2VVdGlsaXphdGlvbn0lXFxuYDtcbiAgICByZXBvcnQgKz0gYCAgUGVhayBVdGlsaXphdGlvbjogJHtwb29sU3RhdHMucGVha1V0aWxpemF0aW9ufSVcXG5gO1xuICAgIHJlcG9ydCArPSBgICBBdmVyYWdlIEFjdGl2ZSBDb25uZWN0aW9uczogJHtwb29sU3RhdHMuYXZlcmFnZUFjdGl2ZUNvbm5lY3Rpb25zfVxcbmA7XG4gICAgcmVwb3J0ICs9IGAgIEF2ZXJhZ2UgSWRsZSBDb25uZWN0aW9uczogJHtwb29sU3RhdHMuYXZlcmFnZUlkbGVDb25uZWN0aW9uc31cXG5gO1xuICAgIHJlcG9ydCArPSBgICBNYXggV2FpdGluZyBSZXF1ZXN0czogJHtwb29sU3RhdHMubWF4V2FpdGluZ1JlcXVlc3RzfVxcblxcbmA7XG5cbiAgICBpZiAoc2xvd2VzdFF1ZXJpZXMubGVuZ3RoID4gMCkge1xuICAgICAgcmVwb3J0ICs9ICdTbG93ZXN0IFF1ZXJpZXM6XFxuJztcbiAgICAgIHNsb3dlc3RRdWVyaWVzLmZvckVhY2goKHF1ZXJ5LCBpbmRleCkgPT4ge1xuICAgICAgICByZXBvcnQgKz0gYCAgJHtpbmRleCArIDF9LiAke3F1ZXJ5LmR1cmF0aW9ufW1zIC0gJHtxdWVyeS5xdWVyeS5zdWJzdHJpbmcoMCwgODApfS4uLlxcbmA7XG4gICAgICB9KTtcbiAgICB9XG5cbiAgICByZXR1cm4gcmVwb3J0O1xuICB9XG5cbiAgLyoqXG4gICAqIEV4cG9ydCBtZXRyaWNzIGFzIEpTT05cbiAgICovXG4gIGV4cG9ydE1ldHJpY3ModGltZVJhbmdlTXM6IG51bWJlciA9IDYwICogNjAgKiAxMDAwKTogb2JqZWN0IHtcbiAgICBjb25zdCBjdXRvZmZUaW1lID0gbmV3IERhdGUoRGF0ZS5ub3coKSAtIHRpbWVSYW5nZU1zKTtcbiAgICBcbiAgICByZXR1cm4ge1xuICAgICAgcXVlcnlTdGF0czogdGhpcy5nZXRRdWVyeVN0YXRzKHRpbWVSYW5nZU1zKSxcbiAgICAgIGluZGV4U3RhdHM6IHRoaXMuZ2V0SW5kZXhTdGF0cygpLFxuICAgICAgY29ubmVjdGlvblBvb2xTdGF0czogdGhpcy5nZXRDb25uZWN0aW9uUG9vbFN0YXRzKHRpbWVSYW5nZU1zKSxcbiAgICAgIHNsb3dlc3RRdWVyaWVzOiB0aGlzLmdldFNsb3dlc3RRdWVyaWVzKDEwLCB0aW1lUmFuZ2VNcyksXG4gICAgICByZWNlbnRNZXRyaWNzOiB7XG4gICAgICAgIHF1ZXJpZXM6IHRoaXMucXVlcnlNZXRyaWNzLmZpbHRlcihtID0+IG0udGltZXN0YW1wID4gY3V0b2ZmVGltZSksXG4gICAgICAgIGNvbm5lY3Rpb25Qb29sOiB0aGlzLmNvbm5lY3Rpb25Qb29sTWV0cmljcy5maWx0ZXIobSA9PiBtLnRpbWVzdGFtcCA+IGN1dG9mZlRpbWUpXG4gICAgICB9XG4gICAgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDbGVhciBhbGwgbWV0cmljc1xuICAgKi9cbiAgY2xlYXJNZXRyaWNzKCk6IHZvaWQge1xuICAgIHRoaXMucXVlcnlNZXRyaWNzID0gW107XG4gICAgdGhpcy5pbmRleE1ldHJpY3MuY2xlYXIoKTtcbiAgICB0aGlzLmNvbm5lY3Rpb25Qb29sTWV0cmljcyA9IFtdO1xuICAgIHRoaXMubG9nZ2VyLmluZm8oJ0FsbCBwZXJmb3JtYW5jZSBtZXRyaWNzIGNsZWFyZWQnKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBTdGFydCBjbGVhbnVwIGludGVydmFsXG4gICAqL1xuICBwcml2YXRlIHN0YXJ0Q2xlYW51cEludGVydmFsKCk6IHZvaWQge1xuICAgIHRoaXMuY2xlYW51cEludGVydmFsID0gc2V0SW50ZXJ2YWwoKCkgPT4ge1xuICAgICAgdGhpcy5jbGVhbnVwT2xkTWV0cmljcygpO1xuICAgIH0sIDYwICogNjAgKiAxMDAwKTsgLy8gUnVuIGV2ZXJ5IGhvdXJcbiAgfVxuXG4gIC8qKlxuICAgKiBDbGVhbiB1cCBvbGQgbWV0cmljc1xuICAgKi9cbiAgcHJpdmF0ZSBjbGVhbnVwT2xkTWV0cmljcygpOiB2b2lkIHtcbiAgICBjb25zdCBjdXRvZmZUaW1lID0gbmV3IERhdGUoRGF0ZS5ub3coKSAtIHRoaXMubWV0cmljc1JldGVudGlvbk1zKTtcbiAgICBcbiAgICBjb25zdCBvcmlnaW5hbFF1ZXJ5Q291bnQgPSB0aGlzLnF1ZXJ5TWV0cmljcy5sZW5ndGg7XG4gICAgY29uc3Qgb3JpZ2luYWxQb29sQ291bnQgPSB0aGlzLmNvbm5lY3Rpb25Qb29sTWV0cmljcy5sZW5ndGg7XG5cbiAgICB0aGlzLnF1ZXJ5TWV0cmljcyA9IHRoaXMucXVlcnlNZXRyaWNzLmZpbHRlcihtID0+IG0udGltZXN0YW1wID4gY3V0b2ZmVGltZSk7XG4gICAgdGhpcy5jb25uZWN0aW9uUG9vbE1ldHJpY3MgPSB0aGlzLmNvbm5lY3Rpb25Qb29sTWV0cmljcy5maWx0ZXIobSA9PiBtLnRpbWVzdGFtcCA+IGN1dG9mZlRpbWUpO1xuXG4gICAgY29uc3QgcmVtb3ZlZFF1ZXJpZXMgPSBvcmlnaW5hbFF1ZXJ5Q291bnQgLSB0aGlzLnF1ZXJ5TWV0cmljcy5sZW5ndGg7XG4gICAgY29uc3QgcmVtb3ZlZFBvb2wgPSBvcmlnaW5hbFBvb2xDb3VudCAtIHRoaXMuY29ubmVjdGlvblBvb2xNZXRyaWNzLmxlbmd0aDtcblxuICAgIGlmIChyZW1vdmVkUXVlcmllcyA+IDAgfHwgcmVtb3ZlZFBvb2wgPiAwKSB7XG4gICAgICB0aGlzLmxvZ2dlci5pbmZvKFxuICAgICAgICBgQ2xlYW5lZCB1cCBvbGQgbWV0cmljczogJHtyZW1vdmVkUXVlcmllc30gcXVlcnkgbWV0cmljcywgJHtyZW1vdmVkUG9vbH0gcG9vbCBtZXRyaWNzYFxuICAgICAgKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogVHJpbSBtZXRyaWNzIGlmIHRoZXkgZXhjZWVkIG1heCBjb3VudFxuICAgKi9cbiAgcHJpdmF0ZSB0cmltTWV0cmljcygpOiB2b2lkIHtcbiAgICBpZiAodGhpcy5xdWVyeU1ldHJpY3MubGVuZ3RoID4gdGhpcy5tYXhNZXRyaWNzQ291bnQpIHtcbiAgICAgIGNvbnN0IGV4Y2VzcyA9IHRoaXMucXVlcnlNZXRyaWNzLmxlbmd0aCAtIHRoaXMubWF4TWV0cmljc0NvdW50O1xuICAgICAgdGhpcy5xdWVyeU1ldHJpY3Muc3BsaWNlKDAsIGV4Y2Vzcyk7XG4gICAgfVxuXG4gICAgaWYgKHRoaXMuY29ubmVjdGlvblBvb2xNZXRyaWNzLmxlbmd0aCA+IHRoaXMubWF4TWV0cmljc0NvdW50KSB7XG4gICAgICBjb25zdCBleGNlc3MgPSB0aGlzLmNvbm5lY3Rpb25Qb29sTWV0cmljcy5sZW5ndGggLSB0aGlzLm1heE1ldHJpY3NDb3VudDtcbiAgICAgIHRoaXMuY29ubmVjdGlvblBvb2xNZXRyaWNzLnNwbGljZSgwLCBleGNlc3MpO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBTaHV0ZG93biB0aGUgbW9uaXRvclxuICAgKi9cbiAgc2h1dGRvd24oKTogdm9pZCB7XG4gICAgaWYgKHRoaXMuY2xlYW51cEludGVydmFsKSB7XG4gICAgICBjbGVhckludGVydmFsKHRoaXMuY2xlYW51cEludGVydmFsKTtcbiAgICAgIHRoaXMuY2xlYW51cEludGVydmFsID0gbnVsbDtcbiAgICB9XG4gICAgdGhpcy5sb2dnZXIuaW5mbygnUXVlcnkgUGVyZm9ybWFuY2UgTW9uaXRvciBzaHV0IGRvd24nKTtcbiAgfVxufVxuXG4vKipcbiAqIFNpbmdsZXRvbiBpbnN0YW5jZVxuICovXG5sZXQgcXVlcnlQZXJmb3JtYW5jZU1vbml0b3I6IFF1ZXJ5UGVyZm9ybWFuY2VNb25pdG9yO1xuXG4vKipcbiAqIEdldCBvciBjcmVhdGUgc2luZ2xldG9uIGluc3RhbmNlXG4gKi9cbmV4cG9ydCBmdW5jdGlvbiBnZXRRdWVyeVBlcmZvcm1hbmNlTW9uaXRvcihjb25maWc/OiBRdWVyeVBlcmZvcm1hbmNlQ29uZmlnKTogUXVlcnlQZXJmb3JtYW5jZU1vbml0b3Ige1xuICBpZiAoIXF1ZXJ5UGVyZm9ybWFuY2VNb25pdG9yKSB7XG4gICAgcXVlcnlQZXJmb3JtYW5jZU1vbml0b3IgPSBuZXcgUXVlcnlQZXJmb3JtYW5jZU1vbml0b3IoY29uZmlnKTtcbiAgfVxuICByZXR1cm4gcXVlcnlQZXJmb3JtYW5jZU1vbml0b3I7XG59XG4iXX0=