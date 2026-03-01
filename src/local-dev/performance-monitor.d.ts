#!/usr/bin/env ts-node
/**
 * Performance Monitoring Service
 * Tracks and analyzes performance metrics for the local development environment
 */
import { EventEmitter } from 'events';
interface PerformanceConfig {
    enabled: boolean;
    interval: number;
    retentionDays: number;
    thresholds: {
        responseTime: number;
        memoryUsage: number;
        cpuUsage: number;
        diskUsage: number;
        errorRate: number;
    };
    endpoints: PerformanceEndpoint[];
}
interface PerformanceEndpoint {
    name: string;
    url: string;
    method: 'GET' | 'POST' | 'PUT' | 'DELETE';
    payload?: any;
    headers?: Record<string, string>;
    timeout: number;
    enabled: boolean;
}
interface PerformanceMetric {
    timestamp: Date;
    endpoint: string;
    responseTime: number;
    statusCode: number;
    success: boolean;
    error?: string;
    size: number;
    memoryUsage: number;
    cpuUsage: number;
    requestId?: string;
    lambdaFunction?: string;
}
interface LambdaPerformanceMetric {
    timestamp: Date;
    functionName: string;
    requestId: string;
    duration: number;
    memoryUsed: number;
    memoryLimit: number;
    coldStart: boolean;
    initDuration?: number;
    billedDuration: number;
    maxMemoryUsed: number;
    error?: string;
    logStreamName?: string;
}
interface DatabasePerformanceMetric {
    timestamp: Date;
    operation: string;
    tableName: string;
    duration: number;
    itemCount?: number;
    scannedCount?: number;
    consumedCapacity?: number;
    requestId: string;
    error?: string;
    queryType: 'get' | 'put' | 'update' | 'delete' | 'scan' | 'query' | 'batch';
    indexName?: string;
}
interface SystemMetrics {
    timestamp: Date;
    memory: {
        total: number;
        free: number;
        used: number;
        percentage: number;
    };
    cpu: {
        usage: number;
        loadAverage: number[];
    };
    disk: {
        total: number;
        free: number;
        used: number;
        percentage: number;
    };
    network: {
        bytesReceived: number;
        bytesSent: number;
    };
}
interface PerformanceReport {
    period: {
        start: Date;
        end: Date;
    };
    summary: {
        totalRequests: number;
        successfulRequests: number;
        failedRequests: number;
        averageResponseTime: number;
        p95ResponseTime: number;
        p99ResponseTime: number;
        errorRate: number;
    };
    endpoints: {
        [endpoint: string]: {
            requests: number;
            averageResponseTime: number;
            errorRate: number;
            statusCodes: Record<number, number>;
        };
    };
    lambdaFunctions: {
        [functionName: string]: {
            invocations: number;
            averageDuration: number;
            coldStartRate: number;
            averageMemoryUsage: number;
            errorRate: number;
            maxDuration: number;
            minDuration: number;
        };
    };
    database: {
        [tableName: string]: {
            operations: number;
            averageLatency: number;
            readOperations: number;
            writeOperations: number;
            errorRate: number;
            averageItemCount: number;
            totalConsumedCapacity: number;
        };
    };
    system: {
        averageMemoryUsage: number;
        averageCpuUsage: number;
        peakMemoryUsage: number;
        peakCpuUsage: number;
    };
    alerts: string[];
    recommendations: string[];
}
export declare class PerformanceMonitor extends EventEmitter {
    private config;
    private appConfig;
    private metrics;
    private systemMetrics;
    private lambdaMetrics;
    private databaseMetrics;
    private monitoringInterval?;
    private systemInterval?;
    private isRunning;
    private metricsDir;
    private lastNetworkStats;
    private performanceReports;
    constructor(config?: Partial<PerformanceConfig>);
    /**
     * Start performance monitoring
     */
    start(): void;
    /**
     * Stop performance monitoring
     */
    stop(): void;
    /**
     * Record Lambda function performance metric
     */
    recordLambdaMetric(metric: Omit<LambdaPerformanceMetric, 'timestamp'>): void;
    /**
     * Record database performance metric
     */
    recordDatabaseMetric(metric: Omit<DatabasePerformanceMetric, 'timestamp'>): void;
    /**
     * Get Lambda performance metrics
     */
    getLambdaMetrics(hours?: number): LambdaPerformanceMetric[];
    /**
     * Get database performance metrics
     */
    getDatabaseMetrics(hours?: number): DatabasePerformanceMetric[];
    /**
     * Get performance metrics for a specific Lambda function
     */
    getLambdaFunctionMetrics(functionName: string, hours?: number): LambdaPerformanceMetric[];
    /**
     * Get performance metrics for a specific database table
     */
    getTableMetrics(tableName: string, hours?: number): DatabasePerformanceMetric[];
    /**
     * Collect endpoint performance metrics
     */
    private collectEndpointMetrics;
    /**
     * Measure individual endpoint performance
     */
    private measureEndpoint;
    /**
     * Collect system performance metrics
     */
    private collectSystemMetrics;
    /**
     * Get memory metrics
     */
    private getMemoryMetrics;
    /**
     * Get CPU metrics
     */
    private getCpuMetrics;
    /**
     * Get disk metrics
     */
    private getDiskMetrics;
    /**
     * Get network metrics
     */
    private getNetworkMetrics;
    /**
     * Get current memory usage percentage
     */
    private getMemoryUsage;
    /**
     * Get current CPU usage percentage
     */
    private getCpuUsage;
    /**
     * Check for performance alerts
     */
    private checkPerformanceAlerts;
    /**
     * Check for system alerts
     */
    private checkSystemAlerts;
    /**
     * Generate performance report
     */
    generateReport(hours?: number): PerformanceReport;
    /**
     * Save metrics to disk
     */
    private saveMetrics;
    /**
     * Clean old metrics from memory
     */
    private cleanOldMetrics;
    /**
     * Clean old metric files
     */
    private cleanOldFiles;
    /**
     * Ensure required directories exist
     */
    private ensureDirectories;
    /**
     * Group array by property
     */
    private groupBy;
    /**
     * Get current statistics
     */
    getStats(): any;
    /**
     * Add endpoint for monitoring
     */
    addEndpoint(endpoint: PerformanceEndpoint): void;
    /**
     * Remove endpoint from monitoring
     */
    removeEndpoint(endpointName: string): void;
    /**
     * Update configuration
     */
    updateConfig(newConfig: Partial<PerformanceConfig>): void;
}
export { PerformanceMonitor, PerformanceConfig, PerformanceMetric, SystemMetrics, PerformanceReport };
