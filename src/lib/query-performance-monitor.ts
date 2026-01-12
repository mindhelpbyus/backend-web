import { Logger, LogContext } from '../shared/logger';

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
export class QueryPerformanceMonitor {
  private logger: Logger;
  private queryMetrics: QueryPerformanceMetric[] = [];
  private indexMetrics: Map<string, IndexUtilizationMetric> = new Map();
  private connectionPoolMetrics: ConnectionPoolMetric[] = [];
  
  private slowQueryThresholdMs: number;
  private enableDetailedMetrics: boolean;
  private enableIndexTracking: boolean;
  private enableConnectionPoolTracking: boolean;
  private metricsRetentionMs: number;
  private maxMetricsCount: number;
  
  private cleanupInterval: NodeJS.Timeout | null = null;

  constructor(config: QueryPerformanceConfig = {}) {
    this.logger = new Logger('QueryPerformanceMonitor');
    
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
  recordQuery(
    query: string,
    duration: number,
    rowsAffected?: number,
    rowsReturned?: number,
    indexUsed?: string[],
    context?: LogContext
  ): void {
    const isSlowQuery = duration > this.slowQueryThresholdMs;
    
    const metric: QueryPerformanceMetric = {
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
      this.logger.warn(
        `Slow query detected: ${duration}ms - ${query.substring(0, 100)}...`,
        {
          ...context,
          operation: 'slow_query',
          duration,
          rowsAffected,
          rowsReturned,
          indexUsed: indexUsed?.join(',')
        }
      );
    } else if (this.enableDetailedMetrics) {
      this.logger.debug(
        `Query executed: ${duration}ms`,
        {
          ...context,
          operation: 'query_execution',
          duration,
          rowsAffected,
          rowsReturned
        }
      );
    }
  }

  /**
   * Record index utilization
   */
  recordIndexUsage(
    indexName: string,
    tableName: string,
    estimatedSize?: number,
    context?: LogContext
  ): void {
    if (!this.enableIndexTracking) return;

    const key = `${tableName}.${indexName}`;
    const existing = this.indexMetrics.get(key);

    if (existing) {
      existing.usageCount++;
      existing.lastUsed = new Date();
      existing.isUnused = false;
    } else {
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
      this.logger.debug(
        `Index used: ${indexName} on ${tableName}`,
        {
          ...context,
          operation: 'index_usage',
          indexName,
          tableName,
          usageCount: existing?.usageCount || 1
        }
      );
    }
  }

  /**
   * Record unused index (for optimization)
   */
  recordUnusedIndex(
    indexName: string,
    tableName: string,
    estimatedSize?: number,
    context?: LogContext
  ): void {
    if (!this.enableIndexTracking) return;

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

      this.logger.warn(
        `Unused index detected: ${indexName} on ${tableName}`,
        {
          ...context,
          operation: 'unused_index',
          indexName,
          tableName,
          estimatedSize
        }
      );
    }
  }

  /**
   * Record connection pool metrics
   */
  recordConnectionPoolMetrics(
    activeConnections: number,
    idleConnections: number,
    totalConnections: number,
    waitingRequests: number = 0,
    context?: LogContext
  ): void {
    if (!this.enableConnectionPoolTracking) return;

    const utilizationPercent = Math.round((activeConnections / totalConnections) * 100);

    const metric: ConnectionPoolMetric = {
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
      this.logger.warn(
        `High connection pool utilization: ${utilizationPercent}%`,
        {
          ...context,
          operation: 'connection_pool_high_utilization',
          activeConnections,
          idleConnections,
          totalConnections,
          utilizationPercent
        }
      );
    } else if (this.enableDetailedMetrics) {
      this.logger.debug(
        `Connection pool metrics recorded`,
        {
          ...context,
          operation: 'connection_pool_metrics',
          activeConnections,
          idleConnections,
          totalConnections,
          utilizationPercent
        }
      );
    }
  }

  /**
   * Get query performance statistics
   */
  getQueryStats(timeRangeMs: number = 60 * 60 * 1000): {
    totalQueries: number;
    slowQueries: number;
    averageDuration: number;
    maxDuration: number;
    minDuration: number;
    slowQueryPercent: number;
    totalRowsAffected: number;
    totalRowsReturned: number;
  } {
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
  getIndexStats(): {
    totalIndexes: number;
    usedIndexes: number;
    unusedIndexes: number;
    totalEstimatedSize: number;
    unusedIndexSize: number;
    indexDetails: IndexUtilizationMetric[];
  } {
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
  getConnectionPoolStats(timeRangeMs: number = 60 * 60 * 1000): {
    averageUtilization: number;
    peakUtilization: number;
    averageActiveConnections: number;
    averageIdleConnections: number;
    maxWaitingRequests: number;
  } {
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

    const averageUtilization = Math.round(
      recentMetrics.reduce((sum, m) => sum + m.utilizationPercent, 0) / recentMetrics.length
    );
    const peakUtilization = Math.max(...recentMetrics.map(m => m.utilizationPercent));
    const averageActiveConnections = Math.round(
      recentMetrics.reduce((sum, m) => sum + m.activeConnections, 0) / recentMetrics.length
    );
    const averageIdleConnections = Math.round(
      recentMetrics.reduce((sum, m) => sum + m.idleConnections, 0) / recentMetrics.length
    );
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
  getSlowestQueries(limit: number = 10, timeRangeMs: number = 60 * 60 * 1000): QueryPerformanceMetric[] {
    const cutoffTime = new Date(Date.now() - timeRangeMs);
    return this.queryMetrics
      .filter(m => m.timestamp > cutoffTime)
      .sort((a, b) => b.duration - a.duration)
      .slice(0, limit);
  }

  /**
   * Get performance report
   */
  getPerformanceReport(timeRangeMs: number = 60 * 60 * 1000): string {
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
  exportMetrics(timeRangeMs: number = 60 * 60 * 1000): object {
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
  clearMetrics(): void {
    this.queryMetrics = [];
    this.indexMetrics.clear();
    this.connectionPoolMetrics = [];
    this.logger.info('All performance metrics cleared');
  }

  /**
   * Start cleanup interval
   */
  private startCleanupInterval(): void {
    this.cleanupInterval = setInterval(() => {
      this.cleanupOldMetrics();
    }, 60 * 60 * 1000); // Run every hour
  }

  /**
   * Clean up old metrics
   */
  private cleanupOldMetrics(): void {
    const cutoffTime = new Date(Date.now() - this.metricsRetentionMs);
    
    const originalQueryCount = this.queryMetrics.length;
    const originalPoolCount = this.connectionPoolMetrics.length;

    this.queryMetrics = this.queryMetrics.filter(m => m.timestamp > cutoffTime);
    this.connectionPoolMetrics = this.connectionPoolMetrics.filter(m => m.timestamp > cutoffTime);

    const removedQueries = originalQueryCount - this.queryMetrics.length;
    const removedPool = originalPoolCount - this.connectionPoolMetrics.length;

    if (removedQueries > 0 || removedPool > 0) {
      this.logger.info(
        `Cleaned up old metrics: ${removedQueries} query metrics, ${removedPool} pool metrics`
      );
    }
  }

  /**
   * Trim metrics if they exceed max count
   */
  private trimMetrics(): void {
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
  shutdown(): void {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = null;
    }
    this.logger.info('Query Performance Monitor shut down');
  }
}

/**
 * Singleton instance
 */
let queryPerformanceMonitor: QueryPerformanceMonitor;

/**
 * Get or create singleton instance
 */
export function getQueryPerformanceMonitor(config?: QueryPerformanceConfig): QueryPerformanceMonitor {
  if (!queryPerformanceMonitor) {
    queryPerformanceMonitor = new QueryPerformanceMonitor(config);
  }
  return queryPerformanceMonitor;
}
