/**
 * CloudWatch Metrics Service
 * Handles publishing custom metrics to CloudWatch for monitoring and alerting
 */
export declare class CloudWatchMetricsService {
    private cloudwatch;
    private namespace;
    constructor(region?: string);
    /**
     * Record database operation metrics
     */
    recordDatabaseOperation(operation: string, duration: number, success: boolean, recordCount?: number): Promise<void>;
    /**
     * Record data transformation metrics
     */
    recordTransformationOperation(transformationType: string, duration: number, recordCount: number, success?: boolean): Promise<void>;
    /**
     * Record API error metrics
     */
    recordApiError(endpoint: string, statusCode: number, errorType: string): Promise<void>;
    /**
     * Record API request metrics
     */
    recordApiRequest(endpoint: string, method: string, statusCode: number, duration: number): Promise<void>;
    /**
     * Record connection pool metrics
     */
    recordConnectionPoolMetrics(activeConnections: number, idleConnections: number, maxConnections: number): Promise<void>;
    /**
     * Record query performance metrics
     */
    recordQueryPerformance(queryType: string, duration: number, rowsAffected: number, success?: boolean): Promise<void>;
    /**
     * Record data validation metrics
     */
    recordDataValidation(validationType: string, recordsChecked: number, recordsValid: number, recordsInvalid: number): Promise<void>;
    /**
     * Record migration metrics
     */
    recordMigrationProgress(recordsProcessed: number, recordsTotal: number, duration: number, success?: boolean): Promise<void>;
    /**
     * Record error metrics
     */
    recordError(errorType: string, errorMessage: string, context?: Record<string, string>): Promise<void>;
    /**
     * Record custom metric
     */
    recordCustomMetric(metricName: string, value: number, unit?: string, dimensions?: Record<string, string>): Promise<void>;
}
export declare const metricsService: CloudWatchMetricsService;
//# sourceMappingURL=cloudwatch-metrics-service.d.ts.map