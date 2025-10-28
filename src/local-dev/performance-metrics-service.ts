/**
 * Performance Metrics Service
 * Collects and provides performance metrics for local development
 */

import { EventEmitter } from 'events';

export interface APIMetrics {
  endpoint: string;
  method: string;
  responseTime: number;
  statusCode: number;
  timestamp: Date;
  requestSize?: number;
  responseSize?: number;
  functionName?: string;
  errorMessage?: string;
}

export interface LambdaMetrics {
  functionName: string;
  duration: number;
  memoryUsed: number;
  memoryLimit: number;
  coldStart: boolean;
  timestamp: Date;
  requestId: string;
  errorMessage?: string;
}

export interface DatabaseMetrics {
  operation: string;
  tableName: string;
  duration: number;
  itemCount?: number;
  consumedCapacity?: number;
  timestamp: Date;
  errorMessage?: string;
}

export interface SystemMetrics {
  cpuUsage: number;
  memoryUsage: number;
  diskUsage: number;
  networkIn: number;
  networkOut: number;
  timestamp: Date;
}

export interface PerformanceSummary {
  apiMetrics: {
    totalRequests: number;
    averageResponseTime: number;
    errorRate: number;
    requestsPerMinute: number;
    slowestEndpoints: Array<{
      endpoint: string;
      averageTime: number;
      requestCount: number;
    }>;
  };
  lambdaMetrics: {
    totalInvocations: number;
    averageDuration: number;
    coldStartRate: number;
    memoryUtilization: number;
    errorRate: number;
  };
  databaseMetrics: {
    totalOperations: number;
    averageLatency: number;
    readWriteRatio: number;
    errorRate: number;
  };
  systemMetrics: {
    averageCpuUsage: number;
    averageMemoryUsage: number;
    peakMemoryUsage: number;
    diskUsage: number;
  };
}

export class PerformanceMetricsService extends EventEmitter {
  private apiMetrics: APIMetrics[] = [];
  private lambdaMetrics: LambdaMetrics[] = [];
  private databaseMetrics: DatabaseMetrics[] = [];
  private systemMetrics: SystemMetrics[] = [];
  
  private maxMetricsAge = 24 * 60 * 60 * 1000; // 24 hours
  private maxMetricsCount = 10000;
  private cleanupInterval: NodeJS.Timeout;
  private systemMetricsInterval: NodeJS.Timeout;

  constructor() {
    super();
    this.startCleanupInterval();
    this.startSystemMetricsCollection();
  }

  // API Metrics
  public recordAPIMetric(metric: Omit<APIMetrics, 'timestamp'>): void {
    const apiMetric: APIMetrics = {
      ...metric,
      timestamp: new Date()
    };

    this.apiMetrics.push(apiMetric);
    this.trimMetrics('api');
    this.emit('apiMetric', apiMetric);

    // Emit alerts for slow requests
    if (metric.responseTime > 5000) {
      this.emit('slowRequest', apiMetric);
    }

    // Emit alerts for errors
    if (metric.statusCode >= 400) {
      this.emit('apiError', apiMetric);
    }
  }

  // Lambda Metrics
  public recordLambdaMetric(metric: Omit<LambdaMetrics, 'timestamp'>): void {
    const lambdaMetric: LambdaMetrics = {
      ...metric,
      timestamp: new Date()
    };

    this.lambdaMetrics.push(lambdaMetric);
    this.trimMetrics('lambda');
    this.emit('lambdaMetric', lambdaMetric);

    // Emit alerts for long-running functions
    if (metric.duration > 10000) {
      this.emit('longRunningFunction', lambdaMetric);
    }

    // Emit alerts for high memory usage
    const memoryUtilization = (metric.memoryUsed / metric.memoryLimit) * 100;
    if (memoryUtilization > 80) {
      this.emit('highMemoryUsage', lambdaMetric);
    }
  }

  // Database Metrics
  public recordDatabaseMetric(metric: Omit<DatabaseMetrics, 'timestamp'>): void {
    const dbMetric: DatabaseMetrics = {
      ...metric,
      timestamp: new Date()
    };

    this.databaseMetrics.push(dbMetric);
    this.trimMetrics('database');
    this.emit('databaseMetric', dbMetric);

    // Emit alerts for slow queries
    if (metric.duration > 1000) {
      this.emit('slowQuery', dbMetric);
    }
  }

  // System Metrics
  public recordSystemMetric(metric: Omit<SystemMetrics, 'timestamp'>): void {
    const systemMetric: SystemMetrics = {
      ...metric,
      timestamp: new Date()
    };

    this.systemMetrics.push(systemMetric);
    this.trimMetrics('system');
    this.emit('systemMetric', systemMetric);

    // Emit alerts for high resource usage
    if (metric.cpuUsage > 80) {
      this.emit('highCpuUsage', systemMetric);
    }

    if (metric.memoryUsage > 80) {
      this.emit('highMemoryUsage', systemMetric);
    }
  }

  // Get performance summary
  public getPerformanceSummary(timeRange: number = 60 * 60 * 1000): PerformanceSummary {
    const cutoffTime = new Date(Date.now() - timeRange);

    const recentApiMetrics = this.apiMetrics.filter(m => m.timestamp > cutoffTime);
    const recentLambdaMetrics = this.lambdaMetrics.filter(m => m.timestamp > cutoffTime);
    const recentDatabaseMetrics = this.databaseMetrics.filter(m => m.timestamp > cutoffTime);
    const recentSystemMetrics = this.systemMetrics.filter(m => m.timestamp > cutoffTime);

    return {
      apiMetrics: this.calculateAPIMetricsSummary(recentApiMetrics),
      lambdaMetrics: this.calculateLambdaMetricsSummary(recentLambdaMetrics),
      databaseMetrics: this.calculateDatabaseMetricsSummary(recentDatabaseMetrics),
      systemMetrics: this.calculateSystemMetricsSummary(recentSystemMetrics)
    };
  }

  private calculateAPIMetricsSummary(metrics: APIMetrics[]): PerformanceSummary['apiMetrics'] {
    if (metrics.length === 0) {
      return {
        totalRequests: 0,
        averageResponseTime: 0,
        errorRate: 0,
        requestsPerMinute: 0,
        slowestEndpoints: []
      };
    }

    const totalRequests = metrics.length;
    const averageResponseTime = metrics.reduce((sum, m) => sum + m.responseTime, 0) / totalRequests;
    const errorCount = metrics.filter(m => m.statusCode >= 400).length;
    const errorRate = (errorCount / totalRequests) * 100;

    // Calculate requests per minute
    const timeSpan = Math.max(1, (Date.now() - metrics[0].timestamp.getTime()) / (60 * 1000));
    const requestsPerMinute = totalRequests / timeSpan;

    // Calculate slowest endpoints
    const endpointStats = new Map<string, { totalTime: number; count: number }>();
    
    metrics.forEach(metric => {
      const key = `${metric.method} ${metric.endpoint}`;
      const existing = endpointStats.get(key) || { totalTime: 0, count: 0 };
      endpointStats.set(key, {
        totalTime: existing.totalTime + metric.responseTime,
        count: existing.count + 1
      });
    });

    const slowestEndpoints = Array.from(endpointStats.entries())
      .map(([endpoint, stats]) => ({
        endpoint,
        averageTime: stats.totalTime / stats.count,
        requestCount: stats.count
      }))
      .sort((a, b) => b.averageTime - a.averageTime)
      .slice(0, 5);

    return {
      totalRequests,
      averageResponseTime,
      errorRate,
      requestsPerMinute,
      slowestEndpoints
    };
  }

  private calculateLambdaMetricsSummary(metrics: LambdaMetrics[]): PerformanceSummary['lambdaMetrics'] {
    if (metrics.length === 0) {
      return {
        totalInvocations: 0,
        averageDuration: 0,
        coldStartRate: 0,
        memoryUtilization: 0,
        errorRate: 0
      };
    }

    const totalInvocations = metrics.length;
    const averageDuration = metrics.reduce((sum, m) => sum + m.duration, 0) / totalInvocations;
    const coldStarts = metrics.filter(m => m.coldStart).length;
    const coldStartRate = (coldStarts / totalInvocations) * 100;
    
    const averageMemoryUtilization = metrics.reduce((sum, m) => {
      return sum + (m.memoryUsed / m.memoryLimit) * 100;
    }, 0) / totalInvocations;

    const errors = metrics.filter(m => m.errorMessage).length;
    const errorRate = (errors / totalInvocations) * 100;

    return {
      totalInvocations,
      averageDuration,
      coldStartRate,
      memoryUtilization: averageMemoryUtilization,
      errorRate
    };
  }

  private calculateDatabaseMetricsSummary(metrics: DatabaseMetrics[]): PerformanceSummary['databaseMetrics'] {
    if (metrics.length === 0) {
      return {
        totalOperations: 0,
        averageLatency: 0,
        readWriteRatio: 0,
        errorRate: 0
      };
    }

    const totalOperations = metrics.length;
    const averageLatency = metrics.reduce((sum, m) => sum + m.duration, 0) / totalOperations;
    
    const readOperations = metrics.filter(m => 
      m.operation.toLowerCase().includes('get') || 
      m.operation.toLowerCase().includes('scan') || 
      m.operation.toLowerCase().includes('query')
    ).length;
    
    const writeOperations = totalOperations - readOperations;
    const readWriteRatio = writeOperations > 0 ? readOperations / writeOperations : readOperations;

    const errors = metrics.filter(m => m.errorMessage).length;
    const errorRate = (errors / totalOperations) * 100;

    return {
      totalOperations,
      averageLatency,
      readWriteRatio,
      errorRate
    };
  }

  private calculateSystemMetricsSummary(metrics: SystemMetrics[]): PerformanceSummary['systemMetrics'] {
    if (metrics.length === 0) {
      return {
        averageCpuUsage: 0,
        averageMemoryUsage: 0,
        peakMemoryUsage: 0,
        diskUsage: 0
      };
    }

    const averageCpuUsage = metrics.reduce((sum, m) => sum + m.cpuUsage, 0) / metrics.length;
    const averageMemoryUsage = metrics.reduce((sum, m) => sum + m.memoryUsage, 0) / metrics.length;
    const peakMemoryUsage = Math.max(...metrics.map(m => m.memoryUsage));
    const diskUsage = metrics[metrics.length - 1].diskUsage; // Latest disk usage

    return {
      averageCpuUsage,
      averageMemoryUsage,
      peakMemoryUsage,
      diskUsage
    };
  }

  // Get metrics for specific time ranges
  public getAPIMetrics(timeRange: number = 60 * 60 * 1000): APIMetrics[] {
    const cutoffTime = new Date(Date.now() - timeRange);
    return this.apiMetrics.filter(m => m.timestamp > cutoffTime);
  }

  public getLambdaMetrics(timeRange: number = 60 * 60 * 1000): LambdaMetrics[] {
    const cutoffTime = new Date(Date.now() - timeRange);
    return this.lambdaMetrics.filter(m => m.timestamp > cutoffTime);
  }

  public getDatabaseMetrics(timeRange: number = 60 * 60 * 1000): DatabaseMetrics[] {
    const cutoffTime = new Date(Date.now() - timeRange);
    return this.databaseMetrics.filter(m => m.timestamp > cutoffTime);
  }

  public getSystemMetrics(timeRange: number = 60 * 60 * 1000): SystemMetrics[] {
    const cutoffTime = new Date(Date.now() - timeRange);
    return this.systemMetrics.filter(m => m.timestamp > cutoffTime);
  }

  // Get metrics for specific functions or endpoints
  public getMetricsForFunction(functionName: string, timeRange: number = 60 * 60 * 1000): {
    api: APIMetrics[];
    lambda: LambdaMetrics[];
  } {
    const cutoffTime = new Date(Date.now() - timeRange);
    
    return {
      api: this.apiMetrics.filter(m => 
        m.functionName === functionName && m.timestamp > cutoffTime
      ),
      lambda: this.lambdaMetrics.filter(m => 
        m.functionName === functionName && m.timestamp > cutoffTime
      )
    };
  }

  public getMetricsForEndpoint(endpoint: string, method?: string, timeRange: number = 60 * 60 * 1000): APIMetrics[] {
    const cutoffTime = new Date(Date.now() - timeRange);
    
    return this.apiMetrics.filter(m => 
      m.endpoint === endpoint && 
      (!method || m.method === method) &&
      m.timestamp > cutoffTime
    );
  }

  // Export metrics
  public exportMetrics(format: 'json' | 'csv' = 'json', timeRange: number = 60 * 60 * 1000): string {
    const summary = this.getPerformanceSummary(timeRange);
    
    if (format === 'json') {
      return JSON.stringify({
        summary,
        rawMetrics: {
          api: this.getAPIMetrics(timeRange),
          lambda: this.getLambdaMetrics(timeRange),
          database: this.getDatabaseMetrics(timeRange),
          system: this.getSystemMetrics(timeRange)
        }
      }, null, 2);
    }

    // CSV format - simplified summary
    const csvData = [
      'Metric,Value',
      `Total API Requests,${summary.apiMetrics.totalRequests}`,
      `Average Response Time,${summary.apiMetrics.averageResponseTime.toFixed(2)}ms`,
      `API Error Rate,${summary.apiMetrics.errorRate.toFixed(2)}%`,
      `Total Lambda Invocations,${summary.lambdaMetrics.totalInvocations}`,
      `Average Lambda Duration,${summary.lambdaMetrics.averageDuration.toFixed(2)}ms`,
      `Cold Start Rate,${summary.lambdaMetrics.coldStartRate.toFixed(2)}%`,
      `Average CPU Usage,${summary.systemMetrics.averageCpuUsage.toFixed(2)}%`,
      `Average Memory Usage,${summary.systemMetrics.averageMemoryUsage.toFixed(2)}%`
    ];

    return csvData.join('\n');
  }

  // Clear metrics
  public clearMetrics(): void {
    this.apiMetrics = [];
    this.lambdaMetrics = [];
    this.databaseMetrics = [];
    this.systemMetrics = [];
    this.emit('metricsCleared');
  }

  // Private helper methods
  private trimMetrics(type: 'api' | 'lambda' | 'database' | 'system'): void {
    let metrics: any[];
    
    switch (type) {
      case 'api':
        metrics = this.apiMetrics;
        break;
      case 'lambda':
        metrics = this.lambdaMetrics;
        break;
      case 'database':
        metrics = this.databaseMetrics;
        break;
      case 'system':
        metrics = this.systemMetrics;
        break;
    }

    if (metrics.length > this.maxMetricsCount) {
      const excess = metrics.length - this.maxMetricsCount;
      metrics.splice(0, excess);
    }
  }

  private startCleanupInterval(): void {
    this.cleanupInterval = setInterval(() => {
      this.cleanupOldMetrics();
    }, 60 * 60 * 1000); // Run every hour
  }

  private cleanupOldMetrics(): void {
    const cutoffTime = new Date(Date.now() - this.maxMetricsAge);
    
    const originalCounts = {
      api: this.apiMetrics.length,
      lambda: this.lambdaMetrics.length,
      database: this.databaseMetrics.length,
      system: this.systemMetrics.length
    };

    this.apiMetrics = this.apiMetrics.filter(m => m.timestamp > cutoffTime);
    this.lambdaMetrics = this.lambdaMetrics.filter(m => m.timestamp > cutoffTime);
    this.databaseMetrics = this.databaseMetrics.filter(m => m.timestamp > cutoffTime);
    this.systemMetrics = this.systemMetrics.filter(m => m.timestamp > cutoffTime);

    const removedCounts = {
      api: originalCounts.api - this.apiMetrics.length,
      lambda: originalCounts.lambda - this.lambdaMetrics.length,
      database: originalCounts.database - this.databaseMetrics.length,
      system: originalCounts.system - this.systemMetrics.length
    };

    const totalRemoved = Object.values(removedCounts).reduce((sum, count) => sum + count, 0);
    
    if (totalRemoved > 0) {
      console.log(`Cleaned up ${totalRemoved} old metrics`);
      this.emit('metricsCleanup', removedCounts);
    }
  }

  private startSystemMetricsCollection(): void {
    // Collect system metrics every 30 seconds
    this.systemMetricsInterval = setInterval(() => {
      this.collectSystemMetrics();
    }, 30 * 1000);
  }

  private async collectSystemMetrics(): Promise<void> {
    try {
      // In a real implementation, this would collect actual system metrics
      // For now, we'll simulate some metrics
      const cpuUsage = Math.random() * 100;
      const memoryUsage = Math.random() * 100;
      const diskUsage = 45 + Math.random() * 20; // Simulate disk usage between 45-65%
      const networkIn = Math.random() * 1000;
      const networkOut = Math.random() * 1000;

      this.recordSystemMetric({
        cpuUsage,
        memoryUsage,
        diskUsage,
        networkIn,
        networkOut
      });
    } catch (error) {
      console.error('Failed to collect system metrics:', error);
    }
  }

  public close(): void {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
    }
    
    if (this.systemMetricsInterval) {
      clearInterval(this.systemMetricsInterval);
    }
    
    this.emit('closed');
  }
}