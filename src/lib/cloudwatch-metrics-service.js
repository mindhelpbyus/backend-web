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
        var _a;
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
            (_a = metricData.MetricData) === null || _a === void 0 ? void 0 : _a.push({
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
        if (context === null || context === void 0 ? void 0 : context.endpoint) {
            dimensions.push({ Name: "Endpoint", Value: context.endpoint });
        }
        if (context === null || context === void 0 ? void 0 : context.operation) {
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
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiY2xvdWR3YXRjaC1tZXRyaWNzLXNlcnZpY2UuanMiLCJzb3VyY2VSb290IjoiIiwic291cmNlcyI6WyJjbG91ZHdhdGNoLW1ldHJpY3Mtc2VydmljZS50cyJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiOzs7QUFBQSxrRUFJb0M7QUFFcEM7OztHQUdHO0FBQ0gsTUFBYSx3QkFBd0I7SUFJbkMsWUFBWSxTQUFpQixPQUFPLENBQUMsR0FBRyxDQUFDLFVBQVUsSUFBSSxXQUFXO1FBRjFELGNBQVMsR0FBVyxlQUFlLENBQUM7UUFHMUMsSUFBSSxDQUFDLFVBQVUsR0FBRyxJQUFJLG9DQUFnQixDQUFDLEVBQUUsTUFBTSxFQUFFLENBQUMsQ0FBQztJQUNyRCxDQUFDO0lBRUQ7O09BRUc7SUFDSCxLQUFLLENBQUMsdUJBQXVCLENBQzNCLFNBQWlCLEVBQ2pCLFFBQWdCLEVBQ2hCLE9BQWdCLEVBQ2hCLFdBQW9COztRQUVwQixNQUFNLFVBQVUsR0FBOEI7WUFDNUMsU0FBUyxFQUFFLEdBQUcsSUFBSSxDQUFDLFNBQVMsV0FBVztZQUN2QyxVQUFVLEVBQUU7Z0JBQ1Y7b0JBQ0UsVUFBVSxFQUFFLG1CQUFtQjtvQkFDL0IsS0FBSyxFQUFFLFFBQVE7b0JBQ2YsSUFBSSxFQUFFLGNBQWM7b0JBQ3BCLFNBQVMsRUFBRSxJQUFJLElBQUksRUFBRTtvQkFDckIsVUFBVSxFQUFFO3dCQUNWLEVBQUUsSUFBSSxFQUFFLFdBQVcsRUFBRSxLQUFLLEVBQUUsU0FBUyxFQUFFO3dCQUN2QyxFQUFFLElBQUksRUFBRSxRQUFRLEVBQUUsS0FBSyxFQUFFLE9BQU8sQ0FBQyxDQUFDLENBQUMsU0FBUyxDQUFDLENBQUMsQ0FBQyxTQUFTLEVBQUU7cUJBQzNEO2lCQUNGO2dCQUNEO29CQUNFLFVBQVUsRUFBRSxnQkFBZ0I7b0JBQzVCLEtBQUssRUFBRSxDQUFDO29CQUNSLElBQUksRUFBRSxPQUFPO29CQUNiLFNBQVMsRUFBRSxJQUFJLElBQUksRUFBRTtvQkFDckIsVUFBVSxFQUFFO3dCQUNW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QUFFO2dCQUNWO29CQUNFLFVBQVUsRUFBRSxZQUFZO29CQUN4QixLQUFLLEVBQUUsQ0FBQztvQkFDUixJQUFJLEVBQUUsT0FBTztvQkFDYixTQUFTLEVBQUUsSUFBSSxJQUFJLEVBQUU7b0JBQ3JCLFVBQVUsRUFBRSxVQUFVO2lCQUN2QjthQUNGO1NBQ0YsQ0FBQyxDQUNILENBQUM7SUFDSixDQUFDO0lBRUQ7O09BRUc7SUFDSCxLQUFLLENBQUMsa0JBQWtCLENBQ3RCLFVBQWtCLEVBQ2xCLEtBQWEsRUFDYixPQUFlLE1BQU0sRUFDckIsVUFBbUM7UUFFbkMsTUFBTSxnQkFBZ0IsR0FBRyxVQUFVO1lBQ2pDLENBQUMsQ0FBQyxNQUFNLENBQUMsT0FBTyxDQUFDLFVBQVUsQ0FBQyxDQUFDLEdBQUcsQ0FBQyxDQUFDLENBQUMsSUFBSSxFQUFFLEtBQUssQ0FBQyxFQUFFLEVBQUUsQ0FBQyxDQUFDO2dCQUNqRCxJQUFJLEVBQUUsSUFBSTtnQkFDVixLQUFLLEVBQUUsS0FBSzthQUNiLENBQUMsQ0FBQztZQUNMLENBQUMsQ0FBQyxTQUFTLENBQUM7UUFFZCxNQUFNLElBQUksQ0FBQyxVQUFVLENBQUMsSUFBSSxDQUN4QixJQUFJLHdDQUFvQixDQUFDO1lBQ3ZCLFNBQVMsRUFBRSxJQUFJLENBQUMsU0FBUztZQUN6QixVQUFVLEVBQUU7Z0JBQ1Y7b0JBQ0UsVUFBVSxFQUFFLFVBQVU7b0JBQ3RCLEtBQUssRUFBRSxLQUFLO29CQUNaLElBQUksRUFBRSxJQUFXO29CQUNqQixTQUFTLEVBQUUsSUFBSSxJQUFJLEVBQUU7b0JBQ3JCLFVBQVUsRUFBRSxnQkFBZ0I7aUJBQzdCO2FBQ0Y7U0FDRixDQUFDLENBQ0gsQ0FBQztJQUNKLENBQUM7Q0FDRjtBQW5ZRCw0REFtWUM7QUFFRCw0QkFBNEI7QUFDZixRQUFBLGNBQWMsR0FBRyxJQUFJLHdCQUF3QixFQUFFLENBQUMiLCJzb3VyY2VzQ29udGVudCI6WyJpbXBvcnQge1xuICBDbG91ZFdhdGNoQ2xpZW50LFxuICBQdXRNZXRyaWNEYXRhQ29tbWFuZCxcbiAgUHV0TWV0cmljRGF0YUNvbW1hbmRJbnB1dFxufSBmcm9tIFwiQGF3cy1zZGsvY2xpZW50LWNsb3Vkd2F0Y2hcIjtcblxuLyoqXG4gKiBDbG91ZFdhdGNoIE1ldHJpY3MgU2VydmljZVxuICogSGFuZGxlcyBwdWJsaXNoaW5nIGN1c3RvbSBtZXRyaWNzIHRvIENsb3VkV2F0Y2ggZm9yIG1vbml0b3JpbmcgYW5kIGFsZXJ0aW5nXG4gKi9cbmV4cG9ydCBjbGFzcyBDbG91ZFdhdGNoTWV0cmljc1NlcnZpY2Uge1xuICBwcml2YXRlIGNsb3Vkd2F0Y2g6IENsb3VkV2F0Y2hDbGllbnQ7XG4gIHByaXZhdGUgbmFtZXNwYWNlOiBzdHJpbmcgPSBcIkJlZHJvY2tIZWFsdGhcIjtcblxuICBjb25zdHJ1Y3RvcihyZWdpb246IHN0cmluZyA9IHByb2Nlc3MuZW52LkFXU19SRUdJT04gfHwgXCJ1cy1lYXN0LTFcIikge1xuICAgIHRoaXMuY2xvdWR3YXRjaCA9IG5ldyBDbG91ZFdhdGNoQ2xpZW50KHsgcmVnaW9uIH0pO1xuICB9XG5cbiAgLyoqXG4gICAqIFJlY29yZCBkYXRhYmFzZSBvcGVyYXRpb24gbWV0cmljc1xuICAgKi9cbiAgYXN5bmMgcmVjb3JkRGF0YWJhc2VPcGVyYXRpb24oXG4gICAgb3BlcmF0aW9uOiBzdHJpbmcsXG4gICAgZHVyYXRpb246IG51bWJlcixcbiAgICBzdWNjZXNzOiBib29sZWFuLFxuICAgIHJlY29yZENvdW50PzogbnVtYmVyXG4gICk6IFByb21pc2U8dm9pZD4ge1xuICAgIGNvbnN0IG1ldHJpY0RhdGE6IFB1dE1ldHJpY0RhdGFDb21tYW5kSW5wdXQgPSB7XG4gICAgICBOYW1lc3BhY2U6IGAke3RoaXMubmFtZXNwYWNlfS9EYXRhYmFzZWAsXG4gICAgICBNZXRyaWNEYXRhOiBbXG4gICAgICAgIHtcbiAgICAgICAgICBNZXRyaWNOYW1lOiBcIk9wZXJhdGlvbkR1cmF0aW9uXCIsXG4gICAgICAgICAgVmFsdWU6IGR1cmF0aW9uLFxuICAgICAgICAgIFVuaXQ6IFwiTWlsbGlzZWNvbmRzXCIsXG4gICAgICAgICAgVGltZXN0YW1wOiBuZXcgRGF0ZSgpLFxuICAgICAgICAgIERpbWVuc2lvbnM6IFtcbiAgICAgICAgICAgIHsgTmFtZTogXCJPcGVyYXRpb25cIiwgVmFsdWU6IG9wZXJhdGlvbiB9LFxuICAgICAgICAgICAgeyBOYW1lOiBcIlN0YXR1c1wiLCBWYWx1ZTogc3VjY2VzcyA/IFwiU3VjY2Vzc1wiIDogXCJGYWlsdXJlXCIgfVxuICAgICAgICAgIF1cbiAgICAgICAgfSxcbiAgICAgICAge1xuICAgICAgICAgIE1ldHJpY05hbWU6IFwiT3BlcmF0aW9uQ291bnRcIixcbiAgICAgICAgICBWYWx1ZTogMSxcbiAgICAgICAgICBVbml0OiBcIkNvdW50XCIsXG4gICAgICAgICAgVGltZXN0YW1wOiBuZXcgRGF0ZSgpLFxuICAgICAgICAgIERpbWVuc2lvbnM6IFtcbiAgICAgICAgICAgIHsgTmFtZTogXCJPcGVyYXRpb25cIiwgVmFsdWU6IG9wZXJhdGlvbiB9LFxuICAgICAgICAgICAgeyBOYW1lOiBcIlN0YXR1c1wiLCBWYWx1ZTogc3VjY2VzcyA/IFwiU3VjY2Vzc1wiIDogXCJGYWlsdXJlXCIgfVxuICAgICAgICAgIF1cbiAgICAgICAgfVxuICAgICAgXVxuICAgIH07XG5cbiAgICBpZiAocmVjb3JkQ291bnQgIT09IHVuZGVmaW5lZCkge1xuICAgICAgbWV0cmljRGF0YS5NZXRyaWNEYXRhPy5wdXNoKHtcbiAgICAgICAgTWV0cmljTmFtZTogXCJSZWNvcmRzUHJvY2Vzc2VkXCIsXG4gICAgICAgIFZhbHVlOiByZWNvcmRDb3VudCxcbiAgICAgICAgVW5pdDogXCJDb3VudFwiLFxuICAgICAgICBUaW1lc3RhbXA6IG5ldyBEYXRlKCksXG4gICAgICAgIERpbWVuc2lvbnM6IFt7IE5hbWU6IFwiT3BlcmF0aW9uXCIsIFZhbHVlOiBvcGVyYXRpb24gfV1cbiAgICAgIH0pO1xuICAgIH1cblxuICAgIGF3YWl0IHRoaXMuY2xvdWR3YXRjaC5zZW5kKG5ldyBQdXRNZXRyaWNEYXRhQ29tbWFuZChtZXRyaWNEYXRhKSk7XG4gIH1cblxuICAvKipcbiAgICogUmVjb3JkIGRhdGEgdHJhbnNmb3JtYXRpb24gbWV0cmljc1xuICAgKi9cbiAgYXN5bmMgcmVjb3JkVHJhbnNmb3JtYXRpb25PcGVyYXRpb24oXG4gICAgdHJhbnNmb3JtYXRpb25UeXBlOiBzdHJpbmcsXG4gICAgZHVyYXRpb246IG51bWJlcixcbiAgICByZWNvcmRDb3VudDogbnVtYmVyLFxuICAgIHN1Y2Nlc3M6IGJvb2xlYW4gPSB0cnVlXG4gICk6IFByb21pc2U8dm9pZD4ge1xuICAgIGF3YWl0IHRoaXMuY2xvdWR3YXRjaC5zZW5kKFxuICAgICAgbmV3IFB1dE1ldHJpY0RhdGFDb21tYW5kKHtcbiAgICAgICAgTmFtZXNwYWNlOiBgJHt0aGlzLm5hbWVzcGFjZX0vVHJhbnNmb3JtYXRpb25gLFxuICAgICAgICBNZXRyaWNEYXRhOiBbXG4gICAgICAgICAge1xuICAgICAgICAgICAgTWV0cmljTmFtZTogXCJUcmFuc2Zvcm1hdGlvbkR1cmF0aW9uXCIsXG4gICAgICAgICAgICBWYWx1ZTogZHVyYXRpb24sXG4gICAgICAgICAgICBVbml0OiBcIk1pbGxpc2Vjb25kc1wiLFxuICAgICAgICAgICAgVGltZXN0YW1wOiBuZXcgRGF0ZSgpLFxuICAgICAgICAgICAgRGltZW5zaW9uczogW1xuICAgICAgICAgICAgICB7IE5hbWU6IFwiVHlwZVwiLCBWYWx1ZTogdHJhbnNmb3JtYXRpb25UeXBlIH0sXG4gICAgICAgICAgICAgIHsgTmFtZTogXCJTdGF0dXNcIiwgVmFsdWU6IHN1Y2Nlc3MgPyBcIlN1Y2Nlc3NcIiA6IFwiRmFpbHVyZVwiIH1cbiAgICAgICAgICAgIF1cbiAgICAgICAgICB9LFxuICAgICAgICAgIHtcbiAgICAgICAgICAgIE1ldHJpY05hbWU6IFwiUmVjb3Jkc1RyYW5zZm9ybWVkXCIsXG4gICAgICAgICAgICBWYWx1ZTogcmVjb3JkQ291bnQsXG4gICAgICAgICAgICBVbml0OiBcIkNvdW50XCIsXG4gICAgICAgICAgICBUaW1lc3RhbXA6IG5ldyBEYXRlKCksXG4gICAgICAgICAgICBEaW1lbnNpb25zOiBbXG4gICAgICAgICAgICAgIHsgTmFtZTogXCJUeXBlXCIsIFZhbHVlOiB0cmFuc2Zvcm1hdGlvblR5cGUgfSxcbiAgICAgICAgICAgICAgeyBOYW1lOiBcIlN0YXR1c1wiLCBWYWx1ZTogc3VjY2VzcyA/IFwiU3VjY2Vzc1wiIDogXCJGYWlsdXJlXCIgfVxuICAgICAgICAgICAgXVxuICAgICAgICAgIH1cbiAgICAgICAgXVxuICAgICAgfSlcbiAgICApO1xuICB9XG5cbiAgLyoqXG4gICAqIFJlY29yZCBBUEkgZXJyb3IgbWV0cmljc1xuICAgKi9cbiAgYXN5bmMgcmVjb3JkQXBpRXJyb3IoXG4gICAgZW5kcG9pbnQ6IHN0cmluZyxcbiAgICBzdGF0dXNDb2RlOiBudW1iZXIsXG4gICAgZXJyb3JUeXBlOiBzdHJpbmdcbiAgKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgYXdhaXQgdGhpcy5jbG91ZHdhdGNoLnNlbmQoXG4gICAgICBuZXcgUHV0TWV0cmljRGF0YUNvbW1hbmQoe1xuICAgICAgICBOYW1lc3BhY2U6IGAke3RoaXMubmFtZXNwYWNlfS9BUElgLFxuICAgICAgICBNZXRyaWNEYXRhOiBbXG4gICAgICAgICAge1xuICAgICAgICAgICAgTWV0cmljTmFtZTogXCJBcGlFcnJvclwiLFxuICAgICAgICAgICAgVmFsdWU6IDEsXG4gICAgICAgICAgICBVbml0OiBcIkNvdW50XCIsXG4gICAgICAgICAgICBUaW1lc3RhbXA6IG5ldyBEYXRlKCksXG4gICAgICAgICAgICBEaW1lbnNpb25zOiBbXG4gICAgICAgICAgICAgIHsgTmFtZTogXCJFbmRwb2ludFwiLCBWYWx1ZTogZW5kcG9pbnQgfSxcbiAgICAgICAgICAgICAgeyBOYW1lOiBcIlN0YXR1c0NvZGVcIiwgVmFsdWU6IHN0YXR1c0NvZGUudG9TdHJpbmcoKSB9LFxuICAgICAgICAgICAgICB7IE5hbWU6IFwiRXJyb3JUeXBlXCIsIFZhbHVlOiBlcnJvclR5cGUgfVxuICAgICAgICAgICAgXVxuICAgICAgICAgIH1cbiAgICAgICAgXVxuICAgICAgfSlcbiAgICApO1xuICB9XG5cbiAgLyoqXG4gICAqIFJlY29yZCBBUEkgcmVxdWVzdCBtZXRyaWNzXG4gICAqL1xuICBhc3luYyByZWNvcmRBcGlSZXF1ZXN0KFxuICAgIGVuZHBvaW50OiBzdHJpbmcsXG4gICAgbWV0aG9kOiBzdHJpbmcsXG4gICAgc3RhdHVzQ29kZTogbnVtYmVyLFxuICAgIGR1cmF0aW9uOiBudW1iZXJcbiAgKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgYXdhaXQgdGhpcy5jbG91ZHdhdGNoLnNlbmQoXG4gICAgICBuZXcgUHV0TWV0cmljRGF0YUNvbW1hbmQoe1xuICAgICAgICBOYW1lc3BhY2U6IGAke3RoaXMubmFtZXNwYWNlfS9BUElgLFxuICAgICAgICBNZXRyaWNEYXRhOiBbXG4gICAgICAgICAge1xuICAgICAgICAgICAgTWV0cmljTmFtZTogXCJSZXF1ZXN0Q291bnRcIixcbiAgICAgICAgICAgIFZhbHVlOiAxLFxuICAgICAgICAgICAgVW5pdDogXCJDb3VudFwiLFxuICAgICAgICAgICAgVGltZXN0YW1wOiBuZXcgRGF0ZSgpLFxuICAgICAgICAgICAgRGltZW5zaW9uczogW1xuICAgICAgICAgICAgICB7IE5hbWU6IFwiRW5kcG9pbnRcIiwgVmFsdWU6IGVuZHBvaW50IH0sXG4gICAgICAgICAgICAgIHsgTmFtZTogXCJNZXRob2RcIiwgVmFsdWU6IG1ldGhvZCB9LFxuICAgICAgICAgICAgICB7IE5hbWU6IFwiU3RhdHVzQ29kZVwiLCBWYWx1ZTogc3RhdHVzQ29kZS50b1N0cmluZygpIH1cbiAgICAgICAgICAgIF1cbiAgICAgICAgICB9LFxuICAgICAgICAgIHtcbiAgICAgICAgICAgIE1ldHJpY05hbWU6IFwiUmVxdWVzdER1cmF0aW9uXCIsXG4gICAgICAgICAgICBWYWx1ZTogZHVyYXRpb24sXG4gICAgICAgICAgICBVbml0OiBcIk1pbGxpc2Vjb25kc1wiLFxuICAgICAgICAgICAgVGltZXN0YW1wOiBuZXcgRGF0ZSgpLFxuICAgICAgICAgICAgRGltZW5zaW9uczogW1xuICAgICAgICAgICAgICB7IE5hbWU6IFwiRW5kcG9pbnRcIiwgVmFsdWU6IGVuZHBvaW50IH0sXG4gICAgICAgICAgICAgIHsgTmFtZTogXCJNZXRob2RcIiwgVmFsdWU6IG1ldGhvZCB9XG4gICAgICAgICAgICBdXG4gICAgICAgICAgfVxuICAgICAgICBdXG4gICAgICB9KVxuICAgICk7XG4gIH1cblxuICAvKipcbiAgICogUmVjb3JkIGNvbm5lY3Rpb24gcG9vbCBtZXRyaWNzXG4gICAqL1xuICBhc3luYyByZWNvcmRDb25uZWN0aW9uUG9vbE1ldHJpY3MoXG4gICAgYWN0aXZlQ29ubmVjdGlvbnM6IG51bWJlcixcbiAgICBpZGxlQ29ubmVjdGlvbnM6IG51bWJlcixcbiAgICBtYXhDb25uZWN0aW9uczogbnVtYmVyXG4gICk6IFByb21pc2U8dm9pZD4ge1xuICAgIGF3YWl0IHRoaXMuY2xvdWR3YXRjaC5zZW5kKFxuICAgICAgbmV3IFB1dE1ldHJpY0RhdGFDb21tYW5kKHtcbiAgICAgICAgTmFtZXNwYWNlOiBgJHt0aGlzLm5hbWVzcGFjZX0vQ29ubmVjdGlvblBvb2xgLFxuICAgICAgICBNZXRyaWNEYXRhOiBbXG4gICAgICAgICAge1xuICAgICAgICAgICAgTWV0cmljTmFtZTogXCJBY3RpdmVDb25uZWN0aW9uc1wiLFxuICAgICAgICAgICAgVmFsdWU6IGFjdGl2ZUNvbm5lY3Rpb25zLFxuICAgICAgICAgICAgVW5pdDogXCJDb3VudFwiLFxuICAgICAgICAgICAgVGltZXN0YW1wOiBuZXcgRGF0ZSgpXG4gICAgICAgICAgfSxcbiAgICAgICAgICB7XG4gICAgICAgICAgICBNZXRyaWNOYW1lOiBcIklkbGVDb25uZWN0aW9uc1wiLFxuICAgICAgICAgICAgVmFsdWU6IGlkbGVDb25uZWN0aW9ucyxcbiAgICAgICAgICAgIFVuaXQ6IFwiQ291bnRcIixcbiAgICAgICAgICAgIFRpbWVzdGFtcDogbmV3IERhdGUoKVxuICAgICAgICAgIH0sXG4gICAgICAgICAge1xuICAgICAgICAgICAgTWV0cmljTmFtZTogXCJQb29sVXRpbGl6YXRpb25cIixcbiAgICAgICAgICAgIFZhbHVlOiAoYWN0aXZlQ29ubmVjdGlvbnMgLyBtYXhDb25uZWN0aW9ucykgKiAxMDAsXG4gICAgICAgICAgICBVbml0OiBcIlBlcmNlbnRcIixcbiAgICAgICAgICAgIFRpbWVzdGFtcDogbmV3IERhdGUoKVxuICAgICAgICAgIH1cbiAgICAgICAgXVxuICAgICAgfSlcbiAgICApO1xuICB9XG5cbiAgLyoqXG4gICAqIFJlY29yZCBxdWVyeSBwZXJmb3JtYW5jZSBtZXRyaWNzXG4gICAqL1xuICBhc3luYyByZWNvcmRRdWVyeVBlcmZvcm1hbmNlKFxuICAgIHF1ZXJ5VHlwZTogc3RyaW5nLFxuICAgIGR1cmF0aW9uOiBudW1iZXIsXG4gICAgcm93c0FmZmVjdGVkOiBudW1iZXIsXG4gICAgc3VjY2VzczogYm9vbGVhbiA9IHRydWVcbiAgKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgYXdhaXQgdGhpcy5jbG91ZHdhdGNoLnNlbmQoXG4gICAgICBuZXcgUHV0TWV0cmljRGF0YUNvbW1hbmQoe1xuICAgICAgICBOYW1lc3BhY2U6IGAke3RoaXMubmFtZXNwYWNlfS9RdWVyeWAsXG4gICAgICAgIE1ldHJpY0RhdGE6IFtcbiAgICAgICAgICB7XG4gICAgICAgICAgICBNZXRyaWNOYW1lOiBcIlF1ZXJ5RHVyYXRpb25cIixcbiAgICAgICAgICAgIFZhbHVlOiBkdXJhdGlvbixcbiAgICAgICAgICAgIFVuaXQ6IFwiTWlsbGlzZWNvbmRzXCIsXG4gICAgICAgICAgICBUaW1lc3RhbXA6IG5ldyBEYXRlKCksXG4gICAgICAgICAgICBEaW1lbnNpb25zOiBbXG4gICAgICAgICAgICAgIHsgTmFtZTogXCJRdWVyeVR5cGVcIiwgVmFsdWU6IHF1ZXJ5VHlwZSB9LFxuICAgICAgICAgICAgICB7IE5hbWU6IFwiU3RhdHVzXCIsIFZhbHVlOiBzdWNjZXNzID8gXCJTdWNjZXNzXCIgOiBcIkZhaWx1cmVcIiB9XG4gICAgICAgICAgICBdXG4gICAgICAgICAgfSxcbiAgICAgICAgICB7XG4gICAgICAgICAgICBNZXRyaWNOYW1lOiBcIlJvd3NBZmZlY3RlZFwiLFxuICAgICAgICAgICAgVmFsdWU6IHJvd3NBZmZlY3RlZCxcbiAgICAgICAgICAgIFVuaXQ6IFwiQ291bnRcIixcbiAgICAgICAgICAgIFRpbWVzdGFtcDogbmV3IERhdGUoKSxcbiAgICAgICAgICAgIERpbWVuc2lvbnM6IFt7IE5hbWU6IFwiUXVlcnlUeXBlXCIsIFZhbHVlOiBxdWVyeVR5cGUgfV1cbiAgICAgICAgICB9XG4gICAgICAgIF1cbiAgICAgIH0pXG4gICAgKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZWNvcmQgZGF0YSB2YWxpZGF0aW9uIG1ldHJpY3NcbiAgICovXG4gIGFzeW5jIHJlY29yZERhdGFWYWxpZGF0aW9uKFxuICAgIHZhbGlkYXRpb25UeXBlOiBzdHJpbmcsXG4gICAgcmVjb3Jkc0NoZWNrZWQ6IG51bWJlcixcbiAgICByZWNvcmRzVmFsaWQ6IG51bWJlcixcbiAgICByZWNvcmRzSW52YWxpZDogbnVtYmVyXG4gICk6IFByb21pc2U8dm9pZD4ge1xuICAgIGF3YWl0IHRoaXMuY2xvdWR3YXRjaC5zZW5kKFxuICAgICAgbmV3IFB1dE1ldHJpY0RhdGFDb21tYW5kKHtcbiAgICAgICAgTmFtZXNwYWNlOiBgJHt0aGlzLm5hbWVzcGFjZX0vRGF0YVZhbGlkYXRpb25gLFxuICAgICAgICBNZXRyaWNEYXRhOiBbXG4gICAgICAgICAge1xuICAgICAgICAgICAgTWV0cmljTmFtZTogXCJSZWNvcmRzQ2hlY2tlZFwiLFxuICAgICAgICAgICAgVmFsdWU6IHJlY29yZHNDaGVja2VkLFxuICAgICAgICAgICAgVW5pdDogXCJDb3VudFwiLFxuICAgICAgICAgICAgVGltZXN0YW1wOiBuZXcgRGF0ZSgpLFxuICAgICAgICAgICAgRGltZW5zaW9uczogW3sgTmFtZTogXCJWYWxpZGF0aW9uVHlwZVwiLCBWYWx1ZTogdmFsaWRhdGlvblR5cGUgfV1cbiAgICAgICAgICB9LFxuICAgICAgICAgIHtcbiAgICAgICAgICAgIE1ldHJpY05hbWU6IFwiUmVjb3Jkc1ZhbGlkXCIsXG4gICAgICAgICAgICBWYWx1ZTogcmVjb3Jkc1ZhbGlkLFxuICAgICAgICAgICAgVW5pdDogXCJDb3VudFwiLFxuICAgICAgICAgICAgVGltZXN0YW1wOiBuZXcgRGF0ZSgpLFxuICAgICAgICAgICAgRGltZW5zaW9uczogW3sgTmFtZTogXCJWYWxpZGF0aW9uVHlwZVwiLCBWYWx1ZTogdmFsaWRhdGlvblR5cGUgfV1cbiAgICAgICAgICB9LFxuICAgICAgICAgIHtcbiAgICAgICAgICAgIE1ldHJpY05hbWU6IFwiUmVjb3Jkc0ludmFsaWRcIixcbiAgICAgICAgICAgIFZhbHVlOiByZWNvcmRzSW52YWxpZCxcbiAgICAgICAgICAgIFVuaXQ6IFwiQ291bnRcIixcbiAgICAgICAgICAgIFRpbWVzdGFtcDogbmV3IERhdGUoKSxcbiAgICAgICAgICAgIERpbWVuc2lvbnM6IFt7IE5hbWU6IFwiVmFsaWRhdGlvblR5cGVcIiwgVmFsdWU6IHZhbGlkYXRpb25UeXBlIH1dXG4gICAgICAgICAgfSxcbiAgICAgICAgICB7XG4gICAgICAgICAgICBNZXRyaWNOYW1lOiBcIlZhbGlkYXRpb25TdWNjZXNzUmF0ZVwiLFxuICAgICAgICAgICAgVmFsdWU6IChyZWNvcmRzVmFsaWQgLyByZWNvcmRzQ2hlY2tlZCkgKiAxMDAsXG4gICAgICAgICAgICBVbml0OiBcIlBlcmNlbnRcIixcbiAgICAgICAgICAgIFRpbWVzdGFtcDogbmV3IERhdGUoKSxcbiAgICAgICAgICAgIERpbWVuc2lvbnM6IFt7IE5hbWU6IFwiVmFsaWRhdGlvblR5cGVcIiwgVmFsdWU6IHZhbGlkYXRpb25UeXBlIH1dXG4gICAgICAgICAgfVxuICAgICAgICBdXG4gICAgICB9KVxuICAgICk7XG4gIH1cblxuICAvKipcbiAgICogUmVjb3JkIG1pZ3JhdGlvbiBtZXRyaWNzXG4gICAqL1xuICBhc3luYyByZWNvcmRNaWdyYXRpb25Qcm9ncmVzcyhcbiAgICByZWNvcmRzUHJvY2Vzc2VkOiBudW1iZXIsXG4gICAgcmVjb3Jkc1RvdGFsOiBudW1iZXIsXG4gICAgZHVyYXRpb246IG51bWJlcixcbiAgICBzdWNjZXNzOiBib29sZWFuID0gdHJ1ZVxuICApOiBQcm9taXNlPHZvaWQ+IHtcbiAgICBhd2FpdCB0aGlzLmNsb3Vkd2F0Y2guc2VuZChcbiAgICAgIG5ldyBQdXRNZXRyaWNEYXRhQ29tbWFuZCh7XG4gICAgICAgIE5hbWVzcGFjZTogYCR7dGhpcy5uYW1lc3BhY2V9L01pZ3JhdGlvbmAsXG4gICAgICAgIE1ldHJpY0RhdGE6IFtcbiAgICAgICAgICB7XG4gICAgICAgICAgICBNZXRyaWNOYW1lOiBcIlJlY29yZHNQcm9jZXNzZWRcIixcbiAgICAgICAgICAgIFZhbHVlOiByZWNvcmRzUHJvY2Vzc2VkLFxuICAgICAgICAgICAgVW5pdDogXCJDb3VudFwiLFxuICAgICAgICAgICAgVGltZXN0YW1wOiBuZXcgRGF0ZSgpXG4gICAgICAgICAgfSxcbiAgICAgICAgICB7XG4gICAgICAgICAgICBNZXRyaWNOYW1lOiBcIlJlY29yZHNUb3RhbFwiLFxuICAgICAgICAgICAgVmFsdWU6IHJlY29yZHNUb3RhbCxcbiAgICAgICAgICAgIFVuaXQ6IFwiQ291bnRcIixcbiAgICAgICAgICAgIFRpbWVzdGFtcDogbmV3IERhdGUoKVxuICAgICAgICAgIH0sXG4gICAgICAgICAge1xuICAgICAgICAgICAgTWV0cmljTmFtZTogXCJQcm9ncmVzc1BlcmNlbnRhZ2VcIixcbiAgICAgICAgICAgIFZhbHVlOiAocmVjb3Jkc1Byb2Nlc3NlZCAvIHJlY29yZHNUb3RhbCkgKiAxMDAsXG4gICAgICAgICAgICBVbml0OiBcIlBlcmNlbnRcIixcbiAgICAgICAgICAgIFRpbWVzdGFtcDogbmV3IERhdGUoKVxuICAgICAgICAgIH0sXG4gICAgICAgICAge1xuICAgICAgICAgICAgTWV0cmljTmFtZTogXCJNaWdyYXRpb25EdXJhdGlvblwiLFxuICAgICAgICAgICAgVmFsdWU6IGR1cmF0aW9uLFxuICAgICAgICAgICAgVW5pdDogXCJTZWNvbmRzXCIsXG4gICAgICAgICAgICBUaW1lc3RhbXA6IG5ldyBEYXRlKCksXG4gICAgICAgICAgICBEaW1lbnNpb25zOiBbXG4gICAgICAgICAgICAgIHsgTmFtZTogXCJTdGF0dXNcIiwgVmFsdWU6IHN1Y2Nlc3MgPyBcIlN1Y2Nlc3NcIiA6IFwiRmFpbHVyZVwiIH1cbiAgICAgICAgICAgIF1cbiAgICAgICAgICB9XG4gICAgICAgIF1cbiAgICAgIH0pXG4gICAgKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZWNvcmQgZXJyb3IgbWV0cmljc1xuICAgKi9cbiAgYXN5bmMgcmVjb3JkRXJyb3IoXG4gICAgZXJyb3JUeXBlOiBzdHJpbmcsXG4gICAgZXJyb3JNZXNzYWdlOiBzdHJpbmcsXG4gICAgY29udGV4dD86IFJlY29yZDxzdHJpbmcsIHN0cmluZz5cbiAgKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgY29uc3QgZGltZW5zaW9ucyA9IFt7IE5hbWU6IFwiRXJyb3JUeXBlXCIsIFZhbHVlOiBlcnJvclR5cGUgfV07XG5cbiAgICBpZiAoY29udGV4dD8uZW5kcG9pbnQpIHtcbiAgICAgIGRpbWVuc2lvbnMucHVzaCh7IE5hbWU6IFwiRW5kcG9pbnRcIiwgVmFsdWU6IGNvbnRleHQuZW5kcG9pbnQgfSk7XG4gICAgfVxuXG4gICAgaWYgKGNvbnRleHQ/Lm9wZXJhdGlvbikge1xuICAgICAgZGltZW5zaW9ucy5wdXNoKHsgTmFtZTogXCJPcGVyYXRpb25cIiwgVmFsdWU6IGNvbnRleHQub3BlcmF0aW9uIH0pO1xuICAgIH1cblxuICAgIGF3YWl0IHRoaXMuY2xvdWR3YXRjaC5zZW5kKFxuICAgICAgbmV3IFB1dE1ldHJpY0RhdGFDb21tYW5kKHtcbiAgICAgICAgTmFtZXNwYWNlOiBgJHt0aGlzLm5hbWVzcGFjZX0vRXJyb3JzYCxcbiAgICAgICAgTWV0cmljRGF0YTogW1xuICAgICAgICAgIHtcbiAgICAgICAgICAgIE1ldHJpY05hbWU6IFwiRXJyb3JDb3VudFwiLFxuICAgICAgICAgICAgVmFsdWU6IDEsXG4gICAgICAgICAgICBVbml0OiBcIkNvdW50XCIsXG4gICAgICAgICAgICBUaW1lc3RhbXA6IG5ldyBEYXRlKCksXG4gICAgICAgICAgICBEaW1lbnNpb25zOiBkaW1lbnNpb25zXG4gICAgICAgICAgfVxuICAgICAgICBdXG4gICAgICB9KVxuICAgICk7XG4gIH1cblxuICAvKipcbiAgICogUmVjb3JkIGN1c3RvbSBtZXRyaWNcbiAgICovXG4gIGFzeW5jIHJlY29yZEN1c3RvbU1ldHJpYyhcbiAgICBtZXRyaWNOYW1lOiBzdHJpbmcsXG4gICAgdmFsdWU6IG51bWJlcixcbiAgICB1bml0OiBzdHJpbmcgPSBcIk5vbmVcIixcbiAgICBkaW1lbnNpb25zPzogUmVjb3JkPHN0cmluZywgc3RyaW5nPlxuICApOiBQcm9taXNlPHZvaWQ+IHtcbiAgICBjb25zdCBtZXRyaWNEaW1lbnNpb25zID0gZGltZW5zaW9uc1xuICAgICAgPyBPYmplY3QuZW50cmllcyhkaW1lbnNpb25zKS5tYXAoKFtuYW1lLCB2YWx1ZV0pID0+ICh7XG4gICAgICAgICAgTmFtZTogbmFtZSxcbiAgICAgICAgICBWYWx1ZTogdmFsdWVcbiAgICAgICAgfSkpXG4gICAgICA6IHVuZGVmaW5lZDtcblxuICAgIGF3YWl0IHRoaXMuY2xvdWR3YXRjaC5zZW5kKFxuICAgICAgbmV3IFB1dE1ldHJpY0RhdGFDb21tYW5kKHtcbiAgICAgICAgTmFtZXNwYWNlOiB0aGlzLm5hbWVzcGFjZSxcbiAgICAgICAgTWV0cmljRGF0YTogW1xuICAgICAgICAgIHtcbiAgICAgICAgICAgIE1ldHJpY05hbWU6IG1ldHJpY05hbWUsXG4gICAgICAgICAgICBWYWx1ZTogdmFsdWUsXG4gICAgICAgICAgICBVbml0OiB1bml0IGFzIGFueSxcbiAgICAgICAgICAgIFRpbWVzdGFtcDogbmV3IERhdGUoKSxcbiAgICAgICAgICAgIERpbWVuc2lvbnM6IG1ldHJpY0RpbWVuc2lvbnNcbiAgICAgICAgICB9XG4gICAgICAgIF1cbiAgICAgIH0pXG4gICAgKTtcbiAgfVxufVxuXG4vLyBFeHBvcnQgc2luZ2xldG9uIGluc3RhbmNlXG5leHBvcnQgY29uc3QgbWV0cmljc1NlcnZpY2UgPSBuZXcgQ2xvdWRXYXRjaE1ldHJpY3NTZXJ2aWNlKCk7XG4iXX0=