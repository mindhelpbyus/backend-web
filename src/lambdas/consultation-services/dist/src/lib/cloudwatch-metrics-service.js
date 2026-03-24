"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.metricsService = exports.CloudWatchMetricsService = void 0;
const client_cloudwatch_1 = require("@aws-sdk/client-cloudwatch");
/**
 * CloudWatch Metrics Service
 * Handles publishing custom metrics to CloudWatch for monitoring and alerting
 */
class CloudWatchMetricsService {
    constructor(region = process.env.AWS_REGION || "us-east-1") {
        this.namespace = "BedrockHealth";
        this.cloudwatch = new client_cloudwatch_1.CloudWatchClient({ region });
    }
    /**
     * Record database operation metrics
     */
    async recordDatabaseOperation(operation, duration, success, recordCount) {
        const metricData = {
            Namespace: `${this.namespace}/Database`,
            MetricData: [
                {
                    MetricName: "OperationDuration",
                    Value: duration,
                    Unit: "Milliseconds",
                    Timestamp: new Date(),
                    Dimensions: [
                        { Name: "Operation", Value: operation },
                        { Name: "Status", Value: success ? "Success" : "Failure" }
                    ]
                },
                {
                    MetricName: "OperationCount",
                    Value: 1,
                    Unit: "Count",
                    Timestamp: new Date(),
                    Dimensions: [
                        { Name: "Operation", Value: operation },
                        { Name: "Status", Value: success ? "Success" : "Failure" }
                    ]
                }
            ]
        };
        if (recordCount !== undefined) {
            metricData.MetricData?.push({
                MetricName: "RecordsProcessed",
                Value: recordCount,
                Unit: "Count",
                Timestamp: new Date(),
                Dimensions: [{ Name: "Operation", Value: operation }]
            });
        }
        await this.cloudwatch.send(new client_cloudwatch_1.PutMetricDataCommand(metricData));
    }
    /**
     * Record data transformation metrics
     */
    async recordTransformationOperation(transformationType, duration, recordCount, success = true) {
        await this.cloudwatch.send(new client_cloudwatch_1.PutMetricDataCommand({
            Namespace: `${this.namespace}/Transformation`,
            MetricData: [
                {
                    MetricName: "TransformationDuration",
                    Value: duration,
                    Unit: "Milliseconds",
                    Timestamp: new Date(),
                    Dimensions: [
                        { Name: "Type", Value: transformationType },
                        { Name: "Status", Value: success ? "Success" : "Failure" }
                    ]
                },
                {
                    MetricName: "RecordsTransformed",
                    Value: recordCount,
                    Unit: "Count",
                    Timestamp: new Date(),
                    Dimensions: [
                        { Name: "Type", Value: transformationType },
                        { Name: "Status", Value: success ? "Success" : "Failure" }
                    ]
                }
            ]
        }));
    }
    /**
     * Record API error metrics
     */
    async recordApiError(endpoint, statusCode, errorType) {
        await this.cloudwatch.send(new client_cloudwatch_1.PutMetricDataCommand({
            Namespace: `${this.namespace}/API`,
            MetricData: [
                {
                    MetricName: "ApiError",
                    Value: 1,
                    Unit: "Count",
                    Timestamp: new Date(),
                    Dimensions: [
                        { Name: "Endpoint", Value: endpoint },
                        { Name: "StatusCode", Value: statusCode.toString() },
                        { Name: "ErrorType", Value: errorType }
                    ]
                }
            ]
        }));
    }
    /**
     * Record API request metrics
     */
    async recordApiRequest(endpoint, method, statusCode, duration) {
        await this.cloudwatch.send(new client_cloudwatch_1.PutMetricDataCommand({
            Namespace: `${this.namespace}/API`,
            MetricData: [
                {
                    MetricName: "RequestCount",
                    Value: 1,
                    Unit: "Count",
                    Timestamp: new Date(),
                    Dimensions: [
                        { Name: "Endpoint", Value: endpoint },
                        { Name: "Method", Value: method },
                        { Name: "StatusCode", Value: statusCode.toString() }
                    ]
                },
                {
                    MetricName: "RequestDuration",
                    Value: duration,
                    Unit: "Milliseconds",
                    Timestamp: new Date(),
                    Dimensions: [
                        { Name: "Endpoint", Value: endpoint },
                        { Name: "Method", Value: method }
                    ]
                }
            ]
        }));
    }
    /**
     * Record connection pool metrics
     */
    async recordConnectionPoolMetrics(activeConnections, idleConnections, maxConnections) {
        await this.cloudwatch.send(new client_cloudwatch_1.PutMetricDataCommand({
            Namespace: `${this.namespace}/ConnectionPool`,
            MetricData: [
                {
                    MetricName: "ActiveConnections",
                    Value: activeConnections,
                    Unit: "Count",
                    Timestamp: new Date()
                },
                {
                    MetricName: "IdleConnections",
                    Value: idleConnections,
                    Unit: "Count",
                    Timestamp: new Date()
                },
                {
                    MetricName: "PoolUtilization",
                    Value: (activeConnections / maxConnections) * 100,
                    Unit: "Percent",
                    Timestamp: new Date()
                }
            ]
        }));
    }
    /**
     * Record query performance metrics
     */
    async recordQueryPerformance(queryType, duration, rowsAffected, success = true) {
        await this.cloudwatch.send(new client_cloudwatch_1.PutMetricDataCommand({
            Namespace: `${this.namespace}/Query`,
            MetricData: [
                {
                    MetricName: "QueryDuration",
                    Value: duration,
                    Unit: "Milliseconds",
                    Timestamp: new Date(),
                    Dimensions: [
                        { Name: "QueryType", Value: queryType },
                        { Name: "Status", Value: success ? "Success" : "Failure" }
                    ]
                },
                {
                    MetricName: "RowsAffected",
                    Value: rowsAffected,
                    Unit: "Count",
                    Timestamp: new Date(),
                    Dimensions: [{ Name: "QueryType", Value: queryType }]
                }
            ]
        }));
    }
    /**
     * Record data validation metrics
     */
    async recordDataValidation(validationType, recordsChecked, recordsValid, recordsInvalid) {
        await this.cloudwatch.send(new client_cloudwatch_1.PutMetricDataCommand({
            Namespace: `${this.namespace}/DataValidation`,
            MetricData: [
                {
                    MetricName: "RecordsChecked",
                    Value: recordsChecked,
                    Unit: "Count",
                    Timestamp: new Date(),
                    Dimensions: [{ Name: "ValidationType", Value: validationType }]
                },
                {
                    MetricName: "RecordsValid",
                    Value: recordsValid,
                    Unit: "Count",
                    Timestamp: new Date(),
                    Dimensions: [{ Name: "ValidationType", Value: validationType }]
                },
                {
                    MetricName: "RecordsInvalid",
                    Value: recordsInvalid,
                    Unit: "Count",
                    Timestamp: new Date(),
                    Dimensions: [{ Name: "ValidationType", Value: validationType }]
                },
                {
                    MetricName: "ValidationSuccessRate",
                    Value: (recordsValid / recordsChecked) * 100,
                    Unit: "Percent",
                    Timestamp: new Date(),
                    Dimensions: [{ Name: "ValidationType", Value: validationType }]
                }
            ]
        }));
    }
    /**
     * Record migration metrics
     */
    async recordMigrationProgress(recordsProcessed, recordsTotal, duration, success = true) {
        await this.cloudwatch.send(new client_cloudwatch_1.PutMetricDataCommand({
            Namespace: `${this.namespace}/Migration`,
            MetricData: [
                {
                    MetricName: "RecordsProcessed",
                    Value: recordsProcessed,
                    Unit: "Count",
                    Timestamp: new Date()
                },
                {
                    MetricName: "RecordsTotal",
                    Value: recordsTotal,
                    Unit: "Count",
                    Timestamp: new Date()
                },
                {
                    MetricName: "ProgressPercentage",
                    Value: (recordsProcessed / recordsTotal) * 100,
                    Unit: "Percent",
                    Timestamp: new Date()
                },
                {
                    MetricName: "MigrationDuration",
                    Value: duration,
                    Unit: "Seconds",
                    Timestamp: new Date(),
                    Dimensions: [
                        { Name: "Status", Value: success ? "Success" : "Failure" }
                    ]
                }
            ]
        }));
    }
    /**
     * Record error metrics
     */
    async recordError(errorType, errorMessage, context) {
        const dimensions = [{ Name: "ErrorType", Value: errorType }];
        if (context?.endpoint) {
            dimensions.push({ Name: "Endpoint", Value: context.endpoint });
        }
        if (context?.operation) {
            dimensions.push({ Name: "Operation", Value: context.operation });
        }
        await this.cloudwatch.send(new client_cloudwatch_1.PutMetricDataCommand({
            Namespace: `${this.namespace}/Errors`,
            MetricData: [
                {
                    MetricName: "ErrorCount",
                    Value: 1,
                    Unit: "Count",
                    Timestamp: new Date(),
                    Dimensions: dimensions
                }
            ]
        }));
    }
    /**
     * Record custom metric
     */
    async recordCustomMetric(metricName, value, unit = "None", dimensions) {
        const metricDimensions = dimensions
            ? Object.entries(dimensions).map(([name, value]) => ({
                Name: name,
                Value: value
            }))
            : undefined;
        await this.cloudwatch.send(new client_cloudwatch_1.PutMetricDataCommand({
            Namespace: this.namespace,
            MetricData: [
                {
                    MetricName: metricName,
                    Value: value,
                    Unit: unit,
                    Timestamp: new Date(),
                    Dimensions: metricDimensions
                }
            ]
        }));
    }
}
exports.CloudWatchMetricsService = CloudWatchMetricsService;
// Export singleton instance
exports.metricsService = new CloudWatchMetricsService();
//# sourceMappingURL=cloudwatch-metrics-service.js.map