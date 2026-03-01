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
export declare class PerformanceMetricsService extends EventEmitter {
    private apiMetrics;
    private lambdaMetrics;
    private databaseMetrics;
    private systemMetrics;
    private maxMetricsAge;
    private maxMetricsCount;
    private cleanupInterval;
    private systemMetricsInterval;
    constructor();
    recordAPIMetric(metric: Omit<APIMetrics, 'timestamp'>): void;
    recordLambdaMetric(metric: Omit<LambdaMetrics, 'timestamp'>): void;
    recordDatabaseMetric(metric: Omit<DatabaseMetrics, 'timestamp'>): void;
    recordSystemMetric(metric: Omit<SystemMetrics, 'timestamp'>): void;
    getPerformanceSummary(timeRange?: number): PerformanceSummary;
    private calculateAPIMetricsSummary;
    private calculateLambdaMetricsSummary;
    private calculateDatabaseMetricsSummary;
    private calculateSystemMetricsSummary;
    getAPIMetrics(timeRange?: number): APIMetrics[];
    getLambdaMetrics(timeRange?: number): LambdaMetrics[];
    getDatabaseMetrics(timeRange?: number): DatabaseMetrics[];
    getSystemMetrics(timeRange?: number): SystemMetrics[];
    getMetricsForFunction(functionName: string, timeRange?: number): {
        api: APIMetrics[];
        lambda: LambdaMetrics[];
    };
    getMetricsForEndpoint(endpoint: string, method?: string, timeRange?: number): APIMetrics[];
    exportMetrics(format?: 'json' | 'csv', timeRange?: number): string;
    clearMetrics(): void;
    private trimMetrics;
    private startCleanupInterval;
    private cleanupOldMetrics;
    private startSystemMetricsCollection;
    private collectSystemMetrics;
    close(): void;
}
