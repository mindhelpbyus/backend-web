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
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiY2xvdWR3YXRjaC1tZXRyaWNzLXNlcnZpY2UuanMiLCJzb3VyY2VSb290IjoiIiwic291cmNlcyI6WyJjbG91ZHdhdGNoLW1ldHJpY3Mtc2VydmljZS50cyJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiOzs7QUFBQSxrRUFJb0M7QUFFcEM7OztHQUdHO0FBQ0gsTUFBYSx3QkFBd0I7SUFJbkMsWUFBWSxTQUFpQixPQUFPLENBQUMsR0FBRyxDQUFDLFVBQVUsSUFBSSxXQUFXO1FBRjFELGNBQVMsR0FBVyxlQUFlLENBQUM7UUFHMUMsSUFBSSxDQUFDLFVBQVUsR0FBRyxJQUFJLG9DQUFnQixDQUFDLEVBQUUsTUFBTSxFQUFFLENBQUMsQ0FBQztJQUNyRCxDQUFDO0lBRUQ7O09BRUc7SUFDSCxLQUFLLENBQUMsdUJBQXVCLENBQzNCLFNBQWlCLEVBQ2pCLFFBQWdCLEVBQ2hCLE9BQWdCLEVBQ2hCLFdBQW9CO1FBRXBCLE1BQU0sVUFBVSxHQUE4QjtZQUM1QyxTQUFTLEVBQUUsR0FBRyxJQUFJLENBQUMsU0FBUyxXQUFXO1lBQ3ZDLFVBQVUsRUFBRTtnQkFDVjtvQkFDRSxVQUFVLEVBQUUsbUJBQW1CO29CQUMvQixLQUFLLEVBQUUsUUFBUTtvQkFDZixJQUFJLEVBQUUsY0FBYztvQkFDcEIsU0FBUyxFQUFFLElBQUksSUFBSSxFQUFFO29CQUNyQixVQUFVLEVBQUU7d0JBQ1YsRUFBRSxJQUFJLEVBQUUsV0FBVyxFQUFFLEtBQUssRUFBRSxTQUFTLEVBQUU7d0JBQ3ZDLEVBQUUsSUFBSSxFQUFFLFFBQVEsRUFBRSxLQUFLLEVBQUUsT0FBTyxDQUFDLENBQUMsQ0FBQyxTQUFTLENBQUMsQ0FBQyxDQUFDLFNBQVMsRUFBRTtxQkFDM0Q7aUJBQ0Y7Z0JBQ0Q7b0JBQ0UsVUFBVSxFQUFFLGdCQUFnQjtvQkFDNUIsS0FBSyxFQUFFLENBQUM7b0JBQ1IsSUFBSSxFQUFFLE9BQU87b0JBQ2IsU0FBUyxFQUFFLElBQUksSUFBSSxFQUFFO29CQUNyQixVQUFVLEVBQUU7d0JBQ1Ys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QUFDO29CQUNSLElBQUksRUFBRSxPQUFPO29CQUNiLFNBQVMsRUFBRSxJQUFJLElBQUksRUFBRTtvQkFDckIsVUFBVSxFQUFFLFVBQVU7aUJBQ3ZCO2FBQ0Y7U0FDRixDQUFDLENBQ0gsQ0FBQztJQUNKLENBQUM7SUFFRDs7T0FFRztJQUNILEtBQUssQ0FBQyxrQkFBa0IsQ0FDdEIsVUFBa0IsRUFDbEIsS0FBYSxFQUNiLE9BQWUsTUFBTSxFQUNyQixVQUFtQztRQUVuQyxNQUFNLGdCQUFnQixHQUFHLFVBQVU7WUFDakMsQ0FBQyxDQUFDLE1BQU0sQ0FBQyxPQUFPLENBQUMsVUFBVSxDQUFDLENBQUMsR0FBRyxDQUFDLENBQUMsQ0FBQyxJQUFJLEVBQUUsS0FBSyxDQUFDLEVBQUUsRUFBRSxDQUFDLENBQUM7Z0JBQ2pELElBQUksRUFBRSxJQUFJO2dCQUNWLEtBQUssRUFBRSxLQUFLO2FBQ2IsQ0FBQyxDQUFDO1lBQ0wsQ0FBQyxDQUFDLFNBQVMsQ0FBQztRQUVkLE1BQU0sSUFBSSxDQUFDLFVBQVUsQ0FBQyxJQUFJLENBQ3hCLElBQUksd0NBQW9CLENBQUM7WUFDdkIsU0FBUyxFQUFFLElBQUksQ0FBQyxTQUFTO1lBQ3pCLFVBQVUsRUFBRTtnQkFDVjtvQkFDRSxVQUFVLEVBQUUsVUFBVTtvQkFDdEIsS0FBSyxFQUFFLEtBQUs7b0JBQ1osSUFBSSxFQUFFLElBQVc7b0JBQ2pCLFNBQVMsRUFBRSxJQUFJLElBQUksRUFBRTtvQkFDckIsVUFBVSxFQUFFLGdCQUFnQjtpQkFDN0I7YUFDRjtTQUNGLENBQUMsQ0FDSCxDQUFDO0lBQ0osQ0FBQztDQUNGO0FBbllELDREQW1ZQztBQUVELDRCQUE0QjtBQUNmLFFBQUEsY0FBYyxHQUFHLElBQUksd0JBQXdCLEVBQUUsQ0FBQyIsInNvdXJjZXNDb250ZW50IjpbImltcG9ydCB7XG4gIENsb3VkV2F0Y2hDbGllbnQsXG4gIFB1dE1ldHJpY0RhdGFDb21tYW5kLFxuICBQdXRNZXRyaWNEYXRhQ29tbWFuZElucHV0XG59IGZyb20gXCJAYXdzLXNkay9jbGllbnQtY2xvdWR3YXRjaFwiO1xuXG4vKipcbiAqIENsb3VkV2F0Y2ggTWV0cmljcyBTZXJ2aWNlXG4gKiBIYW5kbGVzIHB1Ymxpc2hpbmcgY3VzdG9tIG1ldHJpY3MgdG8gQ2xvdWRXYXRjaCBmb3IgbW9uaXRvcmluZyBhbmQgYWxlcnRpbmdcbiAqL1xuZXhwb3J0IGNsYXNzIENsb3VkV2F0Y2hNZXRyaWNzU2VydmljZSB7XG4gIHByaXZhdGUgY2xvdWR3YXRjaDogQ2xvdWRXYXRjaENsaWVudDtcbiAgcHJpdmF0ZSBuYW1lc3BhY2U6IHN0cmluZyA9IFwiQmVkcm9ja0hlYWx0aFwiO1xuXG4gIGNvbnN0cnVjdG9yKHJlZ2lvbjogc3RyaW5nID0gcHJvY2Vzcy5lbnYuQVdTX1JFR0lPTiB8fCBcInVzLWVhc3QtMVwiKSB7XG4gICAgdGhpcy5jbG91ZHdhdGNoID0gbmV3IENsb3VkV2F0Y2hDbGllbnQoeyByZWdpb24gfSk7XG4gIH1cblxuICAvKipcbiAgICogUmVjb3JkIGRhdGFiYXNlIG9wZXJhdGlvbiBtZXRyaWNzXG4gICAqL1xuICBhc3luYyByZWNvcmREYXRhYmFzZU9wZXJhdGlvbihcbiAgICBvcGVyYXRpb246IHN0cmluZyxcbiAgICBkdXJhdGlvbjogbnVtYmVyLFxuICAgIHN1Y2Nlc3M6IGJvb2xlYW4sXG4gICAgcmVjb3JkQ291bnQ/OiBudW1iZXJcbiAgKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgY29uc3QgbWV0cmljRGF0YTogUHV0TWV0cmljRGF0YUNvbW1hbmRJbnB1dCA9IHtcbiAgICAgIE5hbWVzcGFjZTogYCR7dGhpcy5uYW1lc3BhY2V9L0RhdGFiYXNlYCxcbiAgICAgIE1ldHJpY0RhdGE6IFtcbiAgICAgICAge1xuICAgICAgICAgIE1ldHJpY05hbWU6IFwiT3BlcmF0aW9uRHVyYXRpb25cIixcbiAgICAgICAgICBWYWx1ZTogZHVyYXRpb24sXG4gICAgICAgICAgVW5pdDogXCJNaWxsaXNlY29uZHNcIixcbiAgICAgICAgICBUaW1lc3RhbXA6IG5ldyBEYXRlKCksXG4gICAgICAgICAgRGltZW5zaW9uczogW1xuICAgICAgICAgICAgeyBOYW1lOiBcIk9wZXJhdGlvblwiLCBWYWx1ZTogb3BlcmF0aW9uIH0sXG4gICAgICAgICAgICB7IE5hbWU6IFwiU3RhdHVzXCIsIFZhbHVlOiBzdWNjZXNzID8gXCJTdWNjZXNzXCIgOiBcIkZhaWx1cmVcIiB9XG4gICAgICAgICAgXVxuICAgICAgICB9LFxuICAgICAgICB7XG4gICAgICAgICAgTWV0cmljTmFtZTogXCJPcGVyYXRpb25Db3VudFwiLFxuICAgICAgICAgIFZhbHVlOiAxLFxuICAgICAgICAgIFVuaXQ6IFwiQ291bnRcIixcbiAgICAgICAgICBUaW1lc3RhbXA6IG5ldyBEYXRlKCksXG4gICAgICAgICAgRGltZW5zaW9uczogW1xuICAgICAgICAgICAgeyBOYW1lOiBcIk9wZXJhdGlvblwiLCBWYWx1ZTogb3BlcmF0aW9uIH0sXG4gICAgICAgICAgICB7IE5hbWU6IFwiU3RhdHVzXCIsIFZhbHVlOiBzdWNjZXNzID8gXCJTdWNjZXNzXCIgOiBcIkZhaWx1cmVcIiB9XG4gICAgICAgICAgXVxuICAgICAgICB9XG4gICAgICBdXG4gICAgfTtcblxuICAgIGlmIChyZWNvcmRDb3VudCAhPT0gdW5kZWZpbmVkKSB7XG4gICAgICBtZXRyaWNEYXRhLk1ldHJpY0RhdGE/LnB1c2goe1xuICAgICAgICBNZXRyaWNOYW1lOiBcIlJlY29yZHNQcm9jZXNzZWRcIixcbiAgICAgICAgVmFsdWU6IHJlY29yZENvdW50LFxuICAgICAgICBVbml0OiBcIkNvdW50XCIsXG4gICAgICAgIFRpbWVzdGFtcDogbmV3IERhdGUoKSxcbiAgICAgICAgRGltZW5zaW9uczogW3sgTmFtZTogXCJPcGVyYXRpb25cIiwgVmFsdWU6IG9wZXJhdGlvbiB9XVxuICAgICAgfSk7XG4gICAgfVxuXG4gICAgYXdhaXQgdGhpcy5jbG91ZHdhdGNoLnNlbmQobmV3IFB1dE1ldHJpY0RhdGFDb21tYW5kKG1ldHJpY0RhdGEpKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZWNvcmQgZGF0YSB0cmFuc2Zvcm1hdGlvbiBtZXRyaWNzXG4gICAqL1xuICBhc3luYyByZWNvcmRUcmFuc2Zvcm1hdGlvbk9wZXJhdGlvbihcbiAgICB0cmFuc2Zvcm1hdGlvblR5cGU6IHN0cmluZyxcbiAgICBkdXJhdGlvbjogbnVtYmVyLFxuICAgIHJlY29yZENvdW50OiBudW1iZXIsXG4gICAgc3VjY2VzczogYm9vbGVhbiA9IHRydWVcbiAgKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgYXdhaXQgdGhpcy5jbG91ZHdhdGNoLnNlbmQoXG4gICAgICBuZXcgUHV0TWV0cmljRGF0YUNvbW1hbmQoe1xuICAgICAgICBOYW1lc3BhY2U6IGAke3RoaXMubmFtZXNwYWNlfS9UcmFuc2Zvcm1hdGlvbmAsXG4gICAgICAgIE1ldHJpY0RhdGE6IFtcbiAgICAgICAgICB7XG4gICAgICAgICAgICBNZXRyaWNOYW1lOiBcIlRyYW5zZm9ybWF0aW9uRHVyYXRpb25cIixcbiAgICAgICAgICAgIFZhbHVlOiBkdXJhdGlvbixcbiAgICAgICAgICAgIFVuaXQ6IFwiTWlsbGlzZWNvbmRzXCIsXG4gICAgICAgICAgICBUaW1lc3RhbXA6IG5ldyBEYXRlKCksXG4gICAgICAgICAgICBEaW1lbnNpb25zOiBbXG4gICAgICAgICAgICAgIHsgTmFtZTogXCJUeXBlXCIsIFZhbHVlOiB0cmFuc2Zvcm1hdGlvblR5cGUgfSxcbiAgICAgICAgICAgICAgeyBOYW1lOiBcIlN0YXR1c1wiLCBWYWx1ZTogc3VjY2VzcyA/IFwiU3VjY2Vzc1wiIDogXCJGYWlsdXJlXCIgfVxuICAgICAgICAgICAgXVxuICAgICAgICAgIH0sXG4gICAgICAgICAge1xuICAgICAgICAgICAgTWV0cmljTmFtZTogXCJSZWNvcmRzVHJhbnNmb3JtZWRcIixcbiAgICAgICAgICAgIFZhbHVlOiByZWNvcmRDb3VudCxcbiAgICAgICAgICAgIFVuaXQ6IFwiQ291bnRcIixcbiAgICAgICAgICAgIFRpbWVzdGFtcDogbmV3IERhdGUoKSxcbiAgICAgICAgICAgIERpbWVuc2lvbnM6IFtcbiAgICAgICAgICAgICAgeyBOYW1lOiBcIlR5cGVcIiwgVmFsdWU6IHRyYW5zZm9ybWF0aW9uVHlwZSB9LFxuICAgICAgICAgICAgICB7IE5hbWU6IFwiU3RhdHVzXCIsIFZhbHVlOiBzdWNjZXNzID8gXCJTdWNjZXNzXCIgOiBcIkZhaWx1cmVcIiB9XG4gICAgICAgICAgICBdXG4gICAgICAgICAgfVxuICAgICAgICBdXG4gICAgICB9KVxuICAgICk7XG4gIH1cblxuICAvKipcbiAgICogUmVjb3JkIEFQSSBlcnJvciBtZXRyaWNzXG4gICAqL1xuICBhc3luYyByZWNvcmRBcGlFcnJvcihcbiAgICBlbmRwb2ludDogc3RyaW5nLFxuICAgIHN0YXR1c0NvZGU6IG51bWJlcixcbiAgICBlcnJvclR5cGU6IHN0cmluZ1xuICApOiBQcm9taXNlPHZvaWQ+IHtcbiAgICBhd2FpdCB0aGlzLmNsb3Vkd2F0Y2guc2VuZChcbiAgICAgIG5ldyBQdXRNZXRyaWNEYXRhQ29tbWFuZCh7XG4gICAgICAgIE5hbWVzcGFjZTogYCR7dGhpcy5uYW1lc3BhY2V9L0FQSWAsXG4gICAgICAgIE1ldHJpY0RhdGE6IFtcbiAgICAgICAgICB7XG4gICAgICAgICAgICBNZXRyaWNOYW1lOiBcIkFwaUVycm9yXCIsXG4gICAgICAgICAgICBWYWx1ZTogMSxcbiAgICAgICAgICAgIFVuaXQ6IFwiQ291bnRcIixcbiAgICAgICAgICAgIFRpbWVzdGFtcDogbmV3IERhdGUoKSxcbiAgICAgICAgICAgIERpbWVuc2lvbnM6IFtcbiAgICAgICAgICAgICAgeyBOYW1lOiBcIkVuZHBvaW50XCIsIFZhbHVlOiBlbmRwb2ludCB9LFxuICAgICAgICAgICAgICB7IE5hbWU6IFwiU3RhdHVzQ29kZVwiLCBWYWx1ZTogc3RhdHVzQ29kZS50b1N0cmluZygpIH0sXG4gICAgICAgICAgICAgIHsgTmFtZTogXCJFcnJvclR5cGVcIiwgVmFsdWU6IGVycm9yVHlwZSB9XG4gICAgICAgICAgICBdXG4gICAgICAgICAgfVxuICAgICAgICBdXG4gICAgICB9KVxuICAgICk7XG4gIH1cblxuICAvKipcbiAgICogUmVjb3JkIEFQSSByZXF1ZXN0IG1ldHJpY3NcbiAgICovXG4gIGFzeW5jIHJlY29yZEFwaVJlcXVlc3QoXG4gICAgZW5kcG9pbnQ6IHN0cmluZyxcbiAgICBtZXRob2Q6IHN0cmluZyxcbiAgICBzdGF0dXNDb2RlOiBudW1iZXIsXG4gICAgZHVyYXRpb246IG51bWJlclxuICApOiBQcm9taXNlPHZvaWQ+IHtcbiAgICBhd2FpdCB0aGlzLmNsb3Vkd2F0Y2guc2VuZChcbiAgICAgIG5ldyBQdXRNZXRyaWNEYXRhQ29tbWFuZCh7XG4gICAgICAgIE5hbWVzcGFjZTogYCR7dGhpcy5uYW1lc3BhY2V9L0FQSWAsXG4gICAgICAgIE1ldHJpY0RhdGE6IFtcbiAgICAgICAgICB7XG4gICAgICAgICAgICBNZXRyaWNOYW1lOiBcIlJlcXVlc3RDb3VudFwiLFxuICAgICAgICAgICAgVmFsdWU6IDEsXG4gICAgICAgICAgICBVbml0OiBcIkNvdW50XCIsXG4gICAgICAgICAgICBUaW1lc3RhbXA6IG5ldyBEYXRlKCksXG4gICAgICAgICAgICBEaW1lbnNpb25zOiBbXG4gICAgICAgICAgICAgIHsgTmFtZTogXCJFbmRwb2ludFwiLCBWYWx1ZTogZW5kcG9pbnQgfSxcbiAgICAgICAgICAgICAgeyBOYW1lOiBcIk1ldGhvZFwiLCBWYWx1ZTogbWV0aG9kIH0sXG4gICAgICAgICAgICAgIHsgTmFtZTogXCJTdGF0dXNDb2RlXCIsIFZhbHVlOiBzdGF0dXNDb2RlLnRvU3RyaW5nKCkgfVxuICAgICAgICAgICAgXVxuICAgICAgICAgIH0sXG4gICAgICAgICAge1xuICAgICAgICAgICAgTWV0cmljTmFtZTogXCJSZXF1ZXN0RHVyYXRpb25cIixcbiAgICAgICAgICAgIFZhbHVlOiBkdXJhdGlvbixcbiAgICAgICAgICAgIFVuaXQ6IFwiTWlsbGlzZWNvbmRzXCIsXG4gICAgICAgICAgICBUaW1lc3RhbXA6IG5ldyBEYXRlKCksXG4gICAgICAgICAgICBEaW1lbnNpb25zOiBbXG4gICAgICAgICAgICAgIHsgTmFtZTogXCJFbmRwb2ludFwiLCBWYWx1ZTogZW5kcG9pbnQgfSxcbiAgICAgICAgICAgICAgeyBOYW1lOiBcIk1ldGhvZFwiLCBWYWx1ZTogbWV0aG9kIH1cbiAgICAgICAgICAgIF1cbiAgICAgICAgICB9XG4gICAgICAgIF1cbiAgICAgIH0pXG4gICAgKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZWNvcmQgY29ubmVjdGlvbiBwb29sIG1ldHJpY3NcbiAgICovXG4gIGFzeW5jIHJlY29yZENvbm5lY3Rpb25Qb29sTWV0cmljcyhcbiAgICBhY3RpdmVDb25uZWN0aW9uczogbnVtYmVyLFxuICAgIGlkbGVDb25uZWN0aW9uczogbnVtYmVyLFxuICAgIG1heENvbm5lY3Rpb25zOiBudW1iZXJcbiAgKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgYXdhaXQgdGhpcy5jbG91ZHdhdGNoLnNlbmQoXG4gICAgICBuZXcgUHV0TWV0cmljRGF0YUNvbW1hbmQoe1xuICAgICAgICBOYW1lc3BhY2U6IGAke3RoaXMubmFtZXNwYWNlfS9Db25uZWN0aW9uUG9vbGAsXG4gICAgICAgIE1ldHJpY0RhdGE6IFtcbiAgICAgICAgICB7XG4gICAgICAgICAgICBNZXRyaWNOYW1lOiBcIkFjdGl2ZUNvbm5lY3Rpb25zXCIsXG4gICAgICAgICAgICBWYWx1ZTogYWN0aXZlQ29ubmVjdGlvbnMsXG4gICAgICAgICAgICBVbml0OiBcIkNvdW50XCIsXG4gICAgICAgICAgICBUaW1lc3RhbXA6IG5ldyBEYXRlKClcbiAgICAgICAgICB9LFxuICAgICAgICAgIHtcbiAgICAgICAgICAgIE1ldHJpY05hbWU6IFwiSWRsZUNvbm5lY3Rpb25zXCIsXG4gICAgICAgICAgICBWYWx1ZTogaWRsZUNvbm5lY3Rpb25zLFxuICAgICAgICAgICAgVW5pdDogXCJDb3VudFwiLFxuICAgICAgICAgICAgVGltZXN0YW1wOiBuZXcgRGF0ZSgpXG4gICAgICAgICAgfSxcbiAgICAgICAgICB7XG4gICAgICAgICAgICBNZXRyaWNOYW1lOiBcIlBvb2xVdGlsaXphdGlvblwiLFxuICAgICAgICAgICAgVmFsdWU6IChhY3RpdmVDb25uZWN0aW9ucyAvIG1heENvbm5lY3Rpb25zKSAqIDEwMCxcbiAgICAgICAgICAgIFVuaXQ6IFwiUGVyY2VudFwiLFxuICAgICAgICAgICAgVGltZXN0YW1wOiBuZXcgRGF0ZSgpXG4gICAgICAgICAgfVxuICAgICAgICBdXG4gICAgICB9KVxuICAgICk7XG4gIH1cblxuICAvKipcbiAgICogUmVjb3JkIHF1ZXJ5IHBlcmZvcm1hbmNlIG1ldHJpY3NcbiAgICovXG4gIGFzeW5jIHJlY29yZFF1ZXJ5UGVyZm9ybWFuY2UoXG4gICAgcXVlcnlUeXBlOiBzdHJpbmcsXG4gICAgZHVyYXRpb246IG51bWJlcixcbiAgICByb3dzQWZmZWN0ZWQ6IG51bWJlcixcbiAgICBzdWNjZXNzOiBib29sZWFuID0gdHJ1ZVxuICApOiBQcm9taXNlPHZvaWQ+IHtcbiAgICBhd2FpdCB0aGlzLmNsb3Vkd2F0Y2guc2VuZChcbiAgICAgIG5ldyBQdXRNZXRyaWNEYXRhQ29tbWFuZCh7XG4gICAgICAgIE5hbWVzcGFjZTogYCR7dGhpcy5uYW1lc3BhY2V9L1F1ZXJ5YCxcbiAgICAgICAgTWV0cmljRGF0YTogW1xuICAgICAgICAgIHtcbiAgICAgICAgICAgIE1ldHJpY05hbWU6IFwiUXVlcnlEdXJhdGlvblwiLFxuICAgICAgICAgICAgVmFsdWU6IGR1cmF0aW9uLFxuICAgICAgICAgICAgVW5pdDogXCJNaWxsaXNlY29uZHNcIixcbiAgICAgICAgICAgIFRpbWVzdGFtcDogbmV3IERhdGUoKSxcbiAgICAgICAgICAgIERpbWVuc2lvbnM6IFtcbiAgICAgICAgICAgICAgeyBOYW1lOiBcIlF1ZXJ5VHlwZVwiLCBWYWx1ZTogcXVlcnlUeXBlIH0sXG4gICAgICAgICAgICAgIHsgTmFtZTogXCJTdGF0dXNcIiwgVmFsdWU6IHN1Y2Nlc3MgPyBcIlN1Y2Nlc3NcIiA6IFwiRmFpbHVyZVwiIH1cbiAgICAgICAgICAgIF1cbiAgICAgICAgICB9LFxuICAgICAgICAgIHtcbiAgICAgICAgICAgIE1ldHJpY05hbWU6IFwiUm93c0FmZmVjdGVkXCIsXG4gICAgICAgICAgICBWYWx1ZTogcm93c0FmZmVjdGVkLFxuICAgICAgICAgICAgVW5pdDogXCJDb3VudFwiLFxuICAgICAgICAgICAgVGltZXN0YW1wOiBuZXcgRGF0ZSgpLFxuICAgICAgICAgICAgRGltZW5zaW9uczogW3sgTmFtZTogXCJRdWVyeVR5cGVcIiwgVmFsdWU6IHF1ZXJ5VHlwZSB9XVxuICAgICAgICAgIH1cbiAgICAgICAgXVxuICAgICAgfSlcbiAgICApO1xuICB9XG5cbiAgLyoqXG4gICAqIFJlY29yZCBkYXRhIHZhbGlkYXRpb24gbWV0cmljc1xuICAgKi9cbiAgYXN5bmMgcmVjb3JkRGF0YVZhbGlkYXRpb24oXG4gICAgdmFsaWRhdGlvblR5cGU6IHN0cmluZyxcbiAgICByZWNvcmRzQ2hlY2tlZDogbnVtYmVyLFxuICAgIHJlY29yZHNWYWxpZDogbnVtYmVyLFxuICAgIHJlY29yZHNJbnZhbGlkOiBudW1iZXJcbiAgKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgYXdhaXQgdGhpcy5jbG91ZHdhdGNoLnNlbmQoXG4gICAgICBuZXcgUHV0TWV0cmljRGF0YUNvbW1hbmQoe1xuICAgICAgICBOYW1lc3BhY2U6IGAke3RoaXMubmFtZXNwYWNlfS9EYXRhVmFsaWRhdGlvbmAsXG4gICAgICAgIE1ldHJpY0RhdGE6IFtcbiAgICAgICAgICB7XG4gICAgICAgICAgICBNZXRyaWNOYW1lOiBcIlJlY29yZHNDaGVja2VkXCIsXG4gICAgICAgICAgICBWYWx1ZTogcmVjb3Jkc0NoZWNrZWQsXG4gICAgICAgICAgICBVbml0OiBcIkNvdW50XCIsXG4gICAgICAgICAgICBUaW1lc3RhbXA6IG5ldyBEYXRlKCksXG4gICAgICAgICAgICBEaW1lbnNpb25zOiBbeyBOYW1lOiBcIlZhbGlkYXRpb25UeXBlXCIsIFZhbHVlOiB2YWxpZGF0aW9uVHlwZSB9XVxuICAgICAgICAgIH0sXG4gICAgICAgICAge1xuICAgICAgICAgICAgTWV0cmljTmFtZTogXCJSZWNvcmRzVmFsaWRcIixcbiAgICAgICAgICAgIFZhbHVlOiByZWNvcmRzVmFsaWQsXG4gICAgICAgICAgICBVbml0OiBcIkNvdW50XCIsXG4gICAgICAgICAgICBUaW1lc3RhbXA6IG5ldyBEYXRlKCksXG4gICAgICAgICAgICBEaW1lbnNpb25zOiBbeyBOYW1lOiBcIlZhbGlkYXRpb25UeXBlXCIsIFZhbHVlOiB2YWxpZGF0aW9uVHlwZSB9XVxuICAgICAgICAgIH0sXG4gICAgICAgICAge1xuICAgICAgICAgICAgTWV0cmljTmFtZTogXCJSZWNvcmRzSW52YWxpZFwiLFxuICAgICAgICAgICAgVmFsdWU6IHJlY29yZHNJbnZhbGlkLFxuICAgICAgICAgICAgVW5pdDogXCJDb3VudFwiLFxuICAgICAgICAgICAgVGltZXN0YW1wOiBuZXcgRGF0ZSgpLFxuICAgICAgICAgICAgRGltZW5zaW9uczogW3sgTmFtZTogXCJWYWxpZGF0aW9uVHlwZVwiLCBWYWx1ZTogdmFsaWRhdGlvblR5cGUgfV1cbiAgICAgICAgICB9LFxuICAgICAgICAgIHtcbiAgICAgICAgICAgIE1ldHJpY05hbWU6IFwiVmFsaWRhdGlvblN1Y2Nlc3NSYXRlXCIsXG4gICAgICAgICAgICBWYWx1ZTogKHJlY29yZHNWYWxpZCAvIHJlY29yZHNDaGVja2VkKSAqIDEwMCxcbiAgICAgICAgICAgIFVuaXQ6IFwiUGVyY2VudFwiLFxuICAgICAgICAgICAgVGltZXN0YW1wOiBuZXcgRGF0ZSgpLFxuICAgICAgICAgICAgRGltZW5zaW9uczogW3sgTmFtZTogXCJWYWxpZGF0aW9uVHlwZVwiLCBWYWx1ZTogdmFsaWRhdGlvblR5cGUgfV1cbiAgICAgICAgICB9XG4gICAgICAgIF1cbiAgICAgIH0pXG4gICAgKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZWNvcmQgbWlncmF0aW9uIG1ldHJpY3NcbiAgICovXG4gIGFzeW5jIHJlY29yZE1pZ3JhdGlvblByb2dyZXNzKFxuICAgIHJlY29yZHNQcm9jZXNzZWQ6IG51bWJlcixcbiAgICByZWNvcmRzVG90YWw6IG51bWJlcixcbiAgICBkdXJhdGlvbjogbnVtYmVyLFxuICAgIHN1Y2Nlc3M6IGJvb2xlYW4gPSB0cnVlXG4gICk6IFByb21pc2U8dm9pZD4ge1xuICAgIGF3YWl0IHRoaXMuY2xvdWR3YXRjaC5zZW5kKFxuICAgICAgbmV3IFB1dE1ldHJpY0RhdGFDb21tYW5kKHtcbiAgICAgICAgTmFtZXNwYWNlOiBgJHt0aGlzLm5hbWVzcGFjZX0vTWlncmF0aW9uYCxcbiAgICAgICAgTWV0cmljRGF0YTogW1xuICAgICAgICAgIHtcbiAgICAgICAgICAgIE1ldHJpY05hbWU6IFwiUmVjb3Jkc1Byb2Nlc3NlZFwiLFxuICAgICAgICAgICAgVmFsdWU6IHJlY29yZHNQcm9jZXNzZWQsXG4gICAgICAgICAgICBVbml0OiBcIkNvdW50XCIsXG4gICAgICAgICAgICBUaW1lc3RhbXA6IG5ldyBEYXRlKClcbiAgICAgICAgICB9LFxuICAgICAgICAgIHtcbiAgICAgICAgICAgIE1ldHJpY05hbWU6IFwiUmVjb3Jkc1RvdGFsXCIsXG4gICAgICAgICAgICBWYWx1ZTogcmVjb3Jkc1RvdGFsLFxuICAgICAgICAgICAgVW5pdDogXCJDb3VudFwiLFxuICAgICAgICAgICAgVGltZXN0YW1wOiBuZXcgRGF0ZSgpXG4gICAgICAgICAgfSxcbiAgICAgICAgICB7XG4gICAgICAgICAgICBNZXRyaWNOYW1lOiBcIlByb2dyZXNzUGVyY2VudGFnZVwiLFxuICAgICAgICAgICAgVmFsdWU6IChyZWNvcmRzUHJvY2Vzc2VkIC8gcmVjb3Jkc1RvdGFsKSAqIDEwMCxcbiAgICAgICAgICAgIFVuaXQ6IFwiUGVyY2VudFwiLFxuICAgICAgICAgICAgVGltZXN0YW1wOiBuZXcgRGF0ZSgpXG4gICAgICAgICAgfSxcbiAgICAgICAgICB7XG4gICAgICAgICAgICBNZXRyaWNOYW1lOiBcIk1pZ3JhdGlvbkR1cmF0aW9uXCIsXG4gICAgICAgICAgICBWYWx1ZTogZHVyYXRpb24sXG4gICAgICAgICAgICBVbml0OiBcIlNlY29uZHNcIixcbiAgICAgICAgICAgIFRpbWVzdGFtcDogbmV3IERhdGUoKSxcbiAgICAgICAgICAgIERpbWVuc2lvbnM6IFtcbiAgICAgICAgICAgICAgeyBOYW1lOiBcIlN0YXR1c1wiLCBWYWx1ZTogc3VjY2VzcyA/IFwiU3VjY2Vzc1wiIDogXCJGYWlsdXJlXCIgfVxuICAgICAgICAgICAgXVxuICAgICAgICAgIH1cbiAgICAgICAgXVxuICAgICAgfSlcbiAgICApO1xuICB9XG5cbiAgLyoqXG4gICAqIFJlY29yZCBlcnJvciBtZXRyaWNzXG4gICAqL1xuICBhc3luYyByZWNvcmRFcnJvcihcbiAgICBlcnJvclR5cGU6IHN0cmluZyxcbiAgICBlcnJvck1lc3NhZ2U6IHN0cmluZyxcbiAgICBjb250ZXh0PzogUmVjb3JkPHN0cmluZywgc3RyaW5nPlxuICApOiBQcm9taXNlPHZvaWQ+IHtcbiAgICBjb25zdCBkaW1lbnNpb25zID0gW3sgTmFtZTogXCJFcnJvclR5cGVcIiwgVmFsdWU6IGVycm9yVHlwZSB9XTtcblxuICAgIGlmIChjb250ZXh0Py5lbmRwb2ludCkge1xuICAgICAgZGltZW5zaW9ucy5wdXNoKHsgTmFtZTogXCJFbmRwb2ludFwiLCBWYWx1ZTogY29udGV4dC5lbmRwb2ludCB9KTtcbiAgICB9XG5cbiAgICBpZiAoY29udGV4dD8ub3BlcmF0aW9uKSB7XG4gICAgICBkaW1lbnNpb25zLnB1c2goeyBOYW1lOiBcIk9wZXJhdGlvblwiLCBWYWx1ZTogY29udGV4dC5vcGVyYXRpb24gfSk7XG4gICAgfVxuXG4gICAgYXdhaXQgdGhpcy5jbG91ZHdhdGNoLnNlbmQoXG4gICAgICBuZXcgUHV0TWV0cmljRGF0YUNvbW1hbmQoe1xuICAgICAgICBOYW1lc3BhY2U6IGAke3RoaXMubmFtZXNwYWNlfS9FcnJvcnNgLFxuICAgICAgICBNZXRyaWNEYXRhOiBbXG4gICAgICAgICAge1xuICAgICAgICAgICAgTWV0cmljTmFtZTogXCJFcnJvckNvdW50XCIsXG4gICAgICAgICAgICBWYWx1ZTogMSxcbiAgICAgICAgICAgIFVuaXQ6IFwiQ291bnRcIixcbiAgICAgICAgICAgIFRpbWVzdGFtcDogbmV3IERhdGUoKSxcbiAgICAgICAgICAgIERpbWVuc2lvbnM6IGRpbWVuc2lvbnNcbiAgICAgICAgICB9XG4gICAgICAgIF1cbiAgICAgIH0pXG4gICAgKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZWNvcmQgY3VzdG9tIG1ldHJpY1xuICAgKi9cbiAgYXN5bmMgcmVjb3JkQ3VzdG9tTWV0cmljKFxuICAgIG1ldHJpY05hbWU6IHN0cmluZyxcbiAgICB2YWx1ZTogbnVtYmVyLFxuICAgIHVuaXQ6IHN0cmluZyA9IFwiTm9uZVwiLFxuICAgIGRpbWVuc2lvbnM/OiBSZWNvcmQ8c3RyaW5nLCBzdHJpbmc+XG4gICk6IFByb21pc2U8dm9pZD4ge1xuICAgIGNvbnN0IG1ldHJpY0RpbWVuc2lvbnMgPSBkaW1lbnNpb25zXG4gICAgICA/IE9iamVjdC5lbnRyaWVzKGRpbWVuc2lvbnMpLm1hcCgoW25hbWUsIHZhbHVlXSkgPT4gKHtcbiAgICAgICAgICBOYW1lOiBuYW1lLFxuICAgICAgICAgIFZhbHVlOiB2YWx1ZVxuICAgICAgICB9KSlcbiAgICAgIDogdW5kZWZpbmVkO1xuXG4gICAgYXdhaXQgdGhpcy5jbG91ZHdhdGNoLnNlbmQoXG4gICAgICBuZXcgUHV0TWV0cmljRGF0YUNvbW1hbmQoe1xuICAgICAgICBOYW1lc3BhY2U6IHRoaXMubmFtZXNwYWNlLFxuICAgICAgICBNZXRyaWNEYXRhOiBbXG4gICAgICAgICAge1xuICAgICAgICAgICAgTWV0cmljTmFtZTogbWV0cmljTmFtZSxcbiAgICAgICAgICAgIFZhbHVlOiB2YWx1ZSxcbiAgICAgICAgICAgIFVuaXQ6IHVuaXQgYXMgYW55LFxuICAgICAgICAgICAgVGltZXN0YW1wOiBuZXcgRGF0ZSgpLFxuICAgICAgICAgICAgRGltZW5zaW9uczogbWV0cmljRGltZW5zaW9uc1xuICAgICAgICAgIH1cbiAgICAgICAgXVxuICAgICAgfSlcbiAgICApO1xuICB9XG59XG5cbi8vIEV4cG9ydCBzaW5nbGV0b24gaW5zdGFuY2VcbmV4cG9ydCBjb25zdCBtZXRyaWNzU2VydmljZSA9IG5ldyBDbG91ZFdhdGNoTWV0cmljc1NlcnZpY2UoKTtcbiJdfQ==