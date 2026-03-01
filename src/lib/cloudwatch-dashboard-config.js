"use strict";
/**
 * CloudWatch Dashboard Configuration
 * Defines dashboard layout for monitoring database operations and performance
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.createDatabaseMonitoringDashboard = createDatabaseMonitoringDashboard;
exports.getRecommendedAlarms = getRecommendedAlarms;
exports.createDatabaseHealthCompositeAlarm = createDatabaseHealthCompositeAlarm;
/**
 * Create CloudWatch dashboard configuration for database monitoring
 */
function createDatabaseMonitoringDashboard(namespace = 'BedrockHealth/Database', environment = 'production') {
    return {
        widgets: [
            // Database Operation Duration
            {
                type: 'metric',
                properties: {
                    metrics: [
                        [namespace, 'DatabaseOperationDuration', { stat: 'Average' }],
                        ['.', '.', { stat: 'p99' }],
                        ['.', '.', { stat: 'Maximum' }],
                    ],
                    period: 60,
                    stat: 'Average',
                    region: process.env.AWS_REGION || 'us-east-1',
                    title: 'Database Operation Duration (ms)',
                    yAxis: {
                        left: {
                            min: 0,
                        },
                    },
                },
            },
            // Database Operation Success Rate
            {
                type: 'metric',
                properties: {
                    metrics: [
                        [namespace, 'DatabaseOperationStatus', { dimensions: { Status: 'Success' } }],
                        ['.', '.', { dimensions: { Status: 'Failure' } }],
                    ],
                    period: 60,
                    stat: 'Sum',
                    region: process.env.AWS_REGION || 'us-east-1',
                    title: 'Database Operation Success/Failure Count',
                },
            },
            // Query Performance
            {
                type: 'metric',
                properties: {
                    metrics: [
                        [namespace, 'QueryDuration', { stat: 'Average' }],
                        ['.', '.', { stat: 'p95' }],
                        ['.', '.', { stat: 'p99' }],
                    ],
                    period: 60,
                    stat: 'Average',
                    region: process.env.AWS_REGION || 'us-east-1',
                    title: 'Query Duration (ms)',
                },
            },
            // Slow Query Count
            {
                type: 'metric',
                properties: {
                    metrics: [
                        [namespace, 'QueryDuration', { dimensions: { IsSlowQuery: 'Yes' } }],
                    ],
                    period: 60,
                    stat: 'Count',
                    region: process.env.AWS_REGION || 'us-east-1',
                    title: 'Slow Query Count (>1000ms)',
                },
            },
            // Connection Pool Utilization
            {
                type: 'metric',
                properties: {
                    metrics: [
                        [namespace, 'ConnectionPoolUtilization'],
                    ],
                    period: 60,
                    stat: 'Average',
                    region: process.env.AWS_REGION || 'us-east-1',
                    title: 'Connection Pool Utilization (%)',
                    yAxis: {
                        left: {
                            min: 0,
                            max: 100,
                        },
                    },
                },
            },
            // Active vs Idle Connections
            {
                type: 'metric',
                properties: {
                    metrics: [
                        [namespace, 'ConnectionPoolActiveConnections'],
                        ['.', 'ConnectionPoolIdleConnections'],
                    ],
                    period: 60,
                    stat: 'Average',
                    region: process.env.AWS_REGION || 'us-east-1',
                    title: 'Connection Pool Status',
                },
            },
            // Error Rate by Type
            {
                type: 'metric',
                properties: {
                    metrics: [
                        [namespace, 'DatabaseError', { stat: 'Sum' }],
                    ],
                    period: 60,
                    stat: 'Sum',
                    region: process.env.AWS_REGION || 'us-east-1',
                    title: 'Database Errors by Type',
                },
            },
            // Batch Operation Throughput
            {
                type: 'metric',
                properties: {
                    metrics: [
                        [namespace, 'BatchOperationThroughput', { stat: 'Average' }],
                    ],
                    period: 60,
                    stat: 'Average',
                    region: process.env.AWS_REGION || 'us-east-1',
                    title: 'Batch Operation Throughput (items/sec)',
                },
            },
            // Transaction Success Rate
            {
                type: 'metric',
                properties: {
                    metrics: [
                        [namespace, 'TransactionDuration', { dimensions: { Status: 'Success' } }],
                        ['.', '.', { dimensions: { Status: 'Failure' } }],
                    ],
                    period: 60,
                    stat: 'Count',
                    region: process.env.AWS_REGION || 'us-east-1',
                    title: 'Transaction Success/Failure Count',
                },
            },
            // Rows Affected
            {
                type: 'metric',
                properties: {
                    metrics: [
                        [namespace, 'DatabaseRowsAffected', { stat: 'Sum' }],
                    ],
                    period: 60,
                    stat: 'Sum',
                    region: process.env.AWS_REGION || 'us-east-1',
                    title: 'Total Rows Affected',
                },
            },
            // Operation Latency Percentiles
            {
                type: 'metric',
                properties: {
                    metrics: [
                        [namespace, 'OperationLatency', { stat: 'p50' }],
                        ['.', '.', { stat: 'p95' }],
                        ['.', '.', { stat: 'p99' }],
                    ],
                    period: 60,
                    stat: 'Average',
                    region: process.env.AWS_REGION || 'us-east-1',
                    title: 'Operation Latency Percentiles (ms)',
                },
            },
        ],
    };
}
/**
 * Get recommended alarm configurations
 */
function getRecommendedAlarms(namespace = 'BedrockHealth/Database', snsTopicArn) {
    const alarmActions = snsTopicArn ? [snsTopicArn] : [];
    return [
        {
            name: 'HighDatabaseOperationLatency',
            metricName: 'DatabaseOperationDuration',
            namespace,
            statistic: 'Average',
            period: 300,
            evaluationPeriods: 2,
            threshold: 5000, // 5 seconds
            comparisonOperator: 'GreaterThanThreshold',
            alarmActions,
            treatMissingData: 'notBreaching',
        },
        {
            name: 'HighDatabaseErrorRate',
            metricName: 'DatabaseError',
            namespace,
            statistic: 'Sum',
            period: 300,
            evaluationPeriods: 1,
            threshold: 10,
            comparisonOperator: 'GreaterThanThreshold',
            alarmActions,
            treatMissingData: 'notBreaching',
        },
        {
            name: 'HighConnectionPoolUtilization',
            metricName: 'ConnectionPoolUtilization',
            namespace,
            statistic: 'Average',
            period: 300,
            evaluationPeriods: 2,
            threshold: 80, // 80%
            comparisonOperator: 'GreaterThanThreshold',
            alarmActions,
            treatMissingData: 'notBreaching',
        },
        {
            name: 'SlowQueryDetected',
            metricName: 'QueryDuration',
            namespace,
            statistic: 'Maximum',
            period: 300,
            evaluationPeriods: 1,
            threshold: 1000, // 1 second
            comparisonOperator: 'GreaterThanThreshold',
            alarmActions,
            treatMissingData: 'notBreaching',
        },
        {
            name: 'TransactionFailureRate',
            metricName: 'TransactionDuration',
            namespace,
            statistic: 'Sum',
            period: 300,
            evaluationPeriods: 1,
            threshold: 5,
            comparisonOperator: 'GreaterThanThreshold',
            alarmActions,
            treatMissingData: 'notBreaching',
        },
    ];
}
function createDatabaseHealthCompositeAlarm(namespace = 'BedrockHealth/Database', snsTopicArn) {
    const alarmActions = snsTopicArn ? [snsTopicArn] : [];
    return {
        name: 'DatabaseHealthComposite',
        alarmRule: `ALARM(HighDatabaseOperationLatency) OR ALARM(HighDatabaseErrorRate) OR ALARM(HighConnectionPoolUtilization)`,
        actionsEnabled: true,
        alarmActions,
    };
}
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiY2xvdWR3YXRjaC1kYXNoYm9hcmQtY29uZmlnLmpzIiwic291cmNlUm9vdCI6IiIsInNvdXJjZXMiOlsiY2xvdWR3YXRjaC1kYXNoYm9hcmQtY29uZmlnLnRzIl0sIm5hbWVzIjpbXSwibWFwcGluZ3MiOiI7QUFBQTs7O0dBR0c7O0FBMEJILDhFQXFMQztBQXFCRCxvREFvRUM7QUFZRCxnRkFZQztBQXpTRDs7R0FFRztBQUNILFNBQWdCLGlDQUFpQyxDQUMvQyxZQUFvQix3QkFBd0IsRUFDNUMsY0FBc0IsWUFBWTtJQUVsQyxPQUFPO1FBQ0wsT0FBTyxFQUFFO1lBQ1AsOEJBQThCO1lBQzlCO2dCQUNFLElBQUksRUFBRSxRQUFRO2dCQUNkLFVBQVUsRUFBRTtvQkFDVixPQUFPLEVBQUU7d0JBQ1AsQ0FBQyxTQUFTLEVBQUUsMkJBQTJCLEVBQUUsRUFBRSxJQUFJLEVBQUUsU0FBUyxFQUFFLENBQUM7d0JBQzdELENBQUMsR0FBRyxFQUFFLEdBQUcsRUFBRSxFQUFFLElBQUksRUFBRSxLQUFLLEVBQUUsQ0FBQzt3QkFDM0IsQ0FBQyxHQUFHLEVBQUUsR0FBRyxFQUFFLEVBQUUsSUFBSSxFQUFFLFNBQVMsRUFBRSxDQUFDO3FCQUNoQztvQkFDRCxNQUFNLEVBQUUsRUFBRTtvQkFDVixJQUFJLEVBQUUsU0FBUztvQkFDZixNQUFNLEVBQUUsT0FBTyxDQUFDLEdBQUcsQ0FBQyxVQUFVLElBQUksV0FBVztvQkFDN0MsS0FBSyxFQUFFLGtDQUFrQztvQkFDekMsS0FBSyxFQUFFO3dCQUNMLElBQUksRUFBRTs0QkFDSixHQUFHLEVBQUUsQ0FBQzt5QkFDUDtxQkFDRjtpQkFDRjthQUNGO1lBRUQsa0NBQWtDO1lBQ2xDO2dCQUNFLElBQUksRUFBRSxRQUFRO2dCQUNkLFVBQVUsRUFBRTtvQkFDVixPQUFPLEVBQUU7d0JBQ1AsQ0FBQyxTQUFTLEVBQUUseUJBQXlCLEVBQUUsRUFBRSxVQUFVLEVBQUUsRUFBRSxNQUFNLEVBQUUsU0FBUyxFQUFFLEVBQUUsQ0FBQzt3QkFDN0Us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LFNBQVMsRUFBRSw2R0FBNkc7UUFDeEgsY0FBYyxFQUFFLElBQUk7UUFDcEIsWUFBWTtLQUNiLENBQUM7QUFDSixDQUFDIiwic291cmNlc0NvbnRlbnQiOlsiLyoqXG4gKiBDbG91ZFdhdGNoIERhc2hib2FyZCBDb25maWd1cmF0aW9uXG4gKiBEZWZpbmVzIGRhc2hib2FyZCBsYXlvdXQgZm9yIG1vbml0b3JpbmcgZGF0YWJhc2Ugb3BlcmF0aW9ucyBhbmQgcGVyZm9ybWFuY2VcbiAqL1xuXG5leHBvcnQgaW50ZXJmYWNlIERhc2hib2FyZFdpZGdldCB7XG4gIHR5cGU6IHN0cmluZztcbiAgcHJvcGVydGllczoge1xuICAgIG1ldHJpY3M/OiBzdHJpbmdbXVtdO1xuICAgIHBlcmlvZD86IG51bWJlcjtcbiAgICBzdGF0Pzogc3RyaW5nO1xuICAgIHJlZ2lvbj86IHN0cmluZztcbiAgICB0aXRsZT86IHN0cmluZztcbiAgICB5QXhpcz86IHtcbiAgICAgIGxlZnQ/OiB7XG4gICAgICAgIG1pbj86IG51bWJlcjtcbiAgICAgICAgbWF4PzogbnVtYmVyO1xuICAgICAgfTtcbiAgICB9O1xuICB9O1xufVxuXG5leHBvcnQgaW50ZXJmYWNlIERhc2hib2FyZEJvZHkge1xuICB3aWRnZXRzOiBEYXNoYm9hcmRXaWRnZXRbXTtcbn1cblxuLyoqXG4gKiBDcmVhdGUgQ2xvdWRXYXRjaCBkYXNoYm9hcmQgY29uZmlndXJhdGlvbiBmb3IgZGF0YWJhc2UgbW9uaXRvcmluZ1xuICovXG5leHBvcnQgZnVuY3Rpb24gY3JlYXRlRGF0YWJhc2VNb25pdG9yaW5nRGFzaGJvYXJkKFxuICBuYW1lc3BhY2U6IHN0cmluZyA9ICdCZWRyb2NrSGVhbHRoL0RhdGFiYXNlJyxcbiAgZW52aXJvbm1lbnQ6IHN0cmluZyA9ICdwcm9kdWN0aW9uJ1xuKTogRGFzaGJvYXJkQm9keSB7XG4gIHJldHVybiB7XG4gICAgd2lkZ2V0czogW1xuICAgICAgLy8gRGF0YWJhc2UgT3BlcmF0aW9uIER1cmF0aW9uXG4gICAgICB7XG4gICAgICAgIHR5cGU6ICdtZXRyaWMnLFxuICAgICAgICBwcm9wZXJ0aWVzOiB7XG4gICAgICAgICAgbWV0cmljczogW1xuICAgICAgICAgICAgW25hbWVzcGFjZSwgJ0RhdGFiYXNlT3BlcmF0aW9uRHVyYXRpb24nLCB7IHN0YXQ6ICdBdmVyYWdlJyB9XSxcbiAgICAgICAgICAgIFsnLicsICcuJywgeyBzdGF0OiAncDk5JyB9XSxcbiAgICAgICAgICAgIFsnLicsICcuJywgeyBzdGF0OiAnTWF4aW11bScgfV0sXG4gICAgICAgICAgXSxcbiAgICAgICAgICBwZXJpb2Q6IDYwLFxuICAgICAgICAgIHN0YXQ6ICdBdmVyYWdlJyxcbiAgICAgICAgICByZWdpb246IHByb2Nlc3MuZW52LkFXU19SRUdJT04gfHwgJ3VzLWVhc3QtMScsXG4gICAgICAgICAgdGl0bGU6ICdEYXRhYmFzZSBPcGVyYXRpb24gRHVyYXRpb24gKG1zKScsXG4gICAgICAgICAgeUF4aXM6IHtcbiAgICAgICAgICAgIGxlZnQ6IHtcbiAgICAgICAgICAgICAgbWluOiAwLFxuICAgICAgICAgICAgfSxcbiAgICAgICAgICB9LFxuICAgICAgICB9LFxuICAgICAgfSxcblxuICAgICAgLy8gRGF0YWJhc2UgT3BlcmF0aW9uIFN1Y2Nlc3MgUmF0ZVxuICAgICAge1xuICAgICAgICB0eXBlOiAnbWV0cmljJyxcbiAgICAgICAgcHJvcGVydGllczoge1xuICAgICAgICAgIG1ldHJpY3M6IFtcbiAgICAgICAgICAgIFtuYW1lc3BhY2UsICdEYXRhYmFzZU9wZXJhdGlvblN0YXR1cycsIHsgZGltZW5zaW9uczogeyBTdGF0dXM6ICdTdWNjZXNzJyB9IH1dLFxuICAgICAgICAgICAgWycuJywgJy4nLCB7IGRpbWVuc2lvbnM6IHsgU3RhdHVzOiAnRmFpbHVyZScgfSB9XSxcbiAgICAgICAgICBdLFxuICAgICAgICAgIHBlcmlvZDogNjAsXG4gICAgICAgICAgc3RhdDogJ1N1bScsXG4gICAgICAgICAgcmVnaW9uOiBwcm9jZXNzLmVudi5BV1NfUkVHSU9OIHx8ICd1cy1lYXN0LTEnLFxuICAgICAgICAgIHRpdGxlOiAnRGF0YWJhc2UgT3BlcmF0aW9uIFN1Y2Nlc3MvRmFpbHVyZSBDb3VudCcsXG4gICAgICAgIH0sXG4gICAgICB9LFxuXG4gICAgICAvLyBRdWVyeSBQZXJmb3JtYW5jZVxuICAgICAge1xuICAgICAgICB0eXBlOiAnbWV0cmljJyxcbiAgICAgICAgcHJvcGVydGllczoge1xuICAgICAgICAgIG1ldHJpY3M6IFtcbiAgICAgICAgICAgIFtuYW1lc3BhY2UsICdRdWVyeUR1cmF0aW9uJywgeyBzdGF0OiAnQXZlcmFnZScgfV0sXG4gICAgICAgICAgICBbJy4nLCAnLicsIHsgc3RhdDogJ3A5NScgfV0sXG4gICAgICAgICAgICBbJy4nLCAnLicsIHsgc3RhdDogJ3A5OScgfV0sXG4gICAgICAgICAgXSxcbiAgICAgICAgICBwZXJpb2Q6IDYwLFxuICAgICAgICAgIHN0YXQ6ICdBdmVyYWdlJyxcbiAgICAgICAgICByZWdpb246IHByb2Nlc3MuZW52LkFXU19SRUdJT04gfHwgJ3VzLWVhc3QtMScsXG4gICAgICAgICAgdGl0bGU6ICdRdWVyeSBEdXJhdGlvbiAobXMpJyxcbiAgICAgICAgfSxcbiAgICAgIH0sXG5cbiAgICAgIC8vIFNsb3cgUXVlcnkgQ291bnRcbiAgICAgIHtcbiAgICAgICAgdHlwZTogJ21ldHJpYycsXG4gICAgICAgIHByb3BlcnRpZXM6IHtcbiAgICAgICAgICBtZXRyaWNzOiBbXG4gICAgICAgICAgICBbbmFtZXNwYWNlLCAnUXVlcnlEdXJhdGlvbicsIHsgZGltZW5zaW9uczogeyBJc1Nsb3dRdWVyeTogJ1llcycgfSB9XSxcbiAgICAgICAgICBdLFxuICAgICAgICAgIHBlcmlvZDogNjAsXG4gICAgICAgICAgc3RhdDogJ0NvdW50JyxcbiAgICAgICAgICByZWdpb246IHByb2Nlc3MuZW52LkFXU19SRUdJT04gfHwgJ3VzLWVhc3QtMScsXG4gICAgICAgICAgdGl0bGU6ICdTbG93IFF1ZXJ5IENvdW50ICg+MTAwMG1zKScsXG4gICAgICAgIH0sXG4gICAgICB9LFxuXG4gICAgICAvLyBDb25uZWN0aW9uIFBvb2wgVXRpbGl6YXRpb25cbiAgICAgIHtcbiAgICAgICAgdHlwZTogJ21ldHJpYycsXG4gICAgICAgIHByb3BlcnRpZXM6IHtcbiAgICAgICAgICBtZXRyaWNzOiBbXG4gICAgICAgICAgICBbbmFtZXNwYWNlLCAnQ29ubmVjdGlvblBvb2xVdGlsaXphdGlvbiddLFxuICAgICAgICAgIF0sXG4gICAgICAgICAgcGVyaW9kOiA2MCxcbiAgICAgICAgICBzdGF0OiAnQXZlcmFnZScsXG4gICAgICAgICAgcmVnaW9uOiBwcm9jZXNzLmVudi5BV1NfUkVHSU9OIHx8ICd1cy1lYXN0LTEnLFxuICAgICAgICAgIHRpdGxlOiAnQ29ubmVjdGlvbiBQb29sIFV0aWxpemF0aW9uICglKScsXG4gICAgICAgICAgeUF4aXM6IHtcbiAgICAgICAgICAgIGxlZnQ6IHtcbiAgICAgICAgICAgICAgbWluOiAwLFxuICAgICAgICAgICAgICBtYXg6IDEwMCxcbiAgICAgICAgICAgIH0sXG4gICAgICAgICAgfSxcbiAgICAgICAgfSxcbiAgICAgIH0sXG5cbiAgICAgIC8vIEFjdGl2ZSB2cyBJZGxlIENvbm5lY3Rpb25zXG4gICAgICB7XG4gICAgICAgIHR5cGU6ICdtZXRyaWMnLFxuICAgICAgICBwcm9wZXJ0aWVzOiB7XG4gICAgICAgICAgbWV0cmljczogW1xuICAgICAgICAgICAgW25hbWVzcGFjZSwgJ0Nvbm5lY3Rpb25Qb29sQWN0aXZlQ29ubmVjdGlvbnMnXSxcbiAgICAgICAgICAgIFsnLicsICdDb25uZWN0aW9uUG9vbElkbGVDb25uZWN0aW9ucyddLFxuICAgICAgICAgIF0sXG4gICAgICAgICAgcGVyaW9kOiA2MCxcbiAgICAgICAgICBzdGF0OiAnQXZlcmFnZScsXG4gICAgICAgICAgcmVnaW9uOiBwcm9jZXNzLmVudi5BV1NfUkVHSU9OIHx8ICd1cy1lYXN0LTEnLFxuICAgICAgICAgIHRpdGxlOiAnQ29ubmVjdGlvbiBQb29sIFN0YXR1cycsXG4gICAgICAgIH0sXG4gICAgICB9LFxuXG4gICAgICAvLyBFcnJvciBSYXRlIGJ5IFR5cGVcbiAgICAgIHtcbiAgICAgICAgdHlwZTogJ21ldHJpYycsXG4gICAgICAgIHByb3BlcnRpZXM6IHtcbiAgICAgICAgICBtZXRyaWNzOiBbXG4gICAgICAgICAgICBbbmFtZXNwYWNlLCAnRGF0YWJhc2VFcnJvcicsIHsgc3RhdDogJ1N1bScgfV0sXG4gICAgICAgICAgXSxcbiAgICAgICAgICBwZXJpb2Q6IDYwLFxuICAgICAgICAgIHN0YXQ6ICdTdW0nLFxuICAgICAgICAgIHJlZ2lvbjogcHJvY2Vzcy5lbnYuQVdTX1JFR0lPTiB8fCAndXMtZWFzdC0xJyxcbiAgICAgICAgICB0aXRsZTogJ0RhdGFiYXNlIEVycm9ycyBieSBUeXBlJyxcbiAgICAgICAgfSxcbiAgICAgIH0sXG5cbiAgICAgIC8vIEJhdGNoIE9wZXJhdGlvbiBUaHJvdWdocHV0XG4gICAgICB7XG4gICAgICAgIHR5cGU6ICdtZXRyaWMnLFxuICAgICAgICBwcm9wZXJ0aWVzOiB7XG4gICAgICAgICAgbWV0cmljczogW1xuICAgICAgICAgICAgW25hbWVzcGFjZSwgJ0JhdGNoT3BlcmF0aW9uVGhyb3VnaHB1dCcsIHsgc3RhdDogJ0F2ZXJhZ2UnIH1dLFxuICAgICAgICAgIF0sXG4gICAgICAgICAgcGVyaW9kOiA2MCxcbiAgICAgICAgICBzdGF0OiAnQXZlcmFnZScsXG4gICAgICAgICAgcmVnaW9uOiBwcm9jZXNzLmVudi5BV1NfUkVHSU9OIHx8ICd1cy1lYXN0LTEnLFxuICAgICAgICAgIHRpdGxlOiAnQmF0Y2ggT3BlcmF0aW9uIFRocm91Z2hwdXQgKGl0ZW1zL3NlYyknLFxuICAgICAgICB9LFxuICAgICAgfSxcblxuICAgICAgLy8gVHJhbnNhY3Rpb24gU3VjY2VzcyBSYXRlXG4gICAgICB7XG4gICAgICAgIHR5cGU6ICdtZXRyaWMnLFxuICAgICAgICBwcm9wZXJ0aWVzOiB7XG4gICAgICAgICAgbWV0cmljczogW1xuICAgICAgICAgICAgW25hbWVzcGFjZSwgJ1RyYW5zYWN0aW9uRHVyYXRpb24nLCB7IGRpbWVuc2lvbnM6IHsgU3RhdHVzOiAnU3VjY2VzcycgfSB9XSxcbiAgICAgICAgICAgIFsnLicsICcuJywgeyBkaW1lbnNpb25zOiB7IFN0YXR1czogJ0ZhaWx1cmUnIH0gfV0sXG4gICAgICAgICAgXSxcbiAgICAgICAgICBwZXJpb2Q6IDYwLFxuICAgICAgICAgIHN0YXQ6ICdDb3VudCcsXG4gICAgICAgICAgcmVnaW9uOiBwcm9jZXNzLmVudi5BV1NfUkVHSU9OIHx8ICd1cy1lYXN0LTEnLFxuICAgICAgICAgIHRpdGxlOiAnVHJhbnNhY3Rpb24gU3VjY2Vzcy9GYWlsdXJlIENvdW50JyxcbiAgICAgICAgfSxcbiAgICAgIH0sXG5cbiAgICAgIC8vIFJvd3MgQWZmZWN0ZWRcbiAgICAgIHtcbiAgICAgICAgdHlwZTogJ21ldHJpYycsXG4gICAgICAgIHByb3BlcnRpZXM6IHtcbiAgICAgICAgICBtZXRyaWNzOiBbXG4gICAgICAgICAgICBbbmFtZXNwYWNlLCAnRGF0YWJhc2VSb3dzQWZmZWN0ZWQnLCB7IHN0YXQ6ICdTdW0nIH1dLFxuICAgICAgICAgIF0sXG4gICAgICAgICAgcGVyaW9kOiA2MCxcbiAgICAgICAgICBzdGF0OiAnU3VtJyxcbiAgICAgICAgICByZWdpb246IHByb2Nlc3MuZW52LkFXU19SRUdJT04gfHwgJ3VzLWVhc3QtMScsXG4gICAgICAgICAgdGl0bGU6ICdUb3RhbCBSb3dzIEFmZmVjdGVkJyxcbiAgICAgICAgfSxcbiAgICAgIH0sXG5cbiAgICAgIC8vIE9wZXJhdGlvbiBMYXRlbmN5IFBlcmNlbnRpbGVzXG4gICAgICB7XG4gICAgICAgIHR5cGU6ICdtZXRyaWMnLFxuICAgICAgICBwcm9wZXJ0aWVzOiB7XG4gICAgICAgICAgbWV0cmljczogW1xuICAgICAgICAgICAgW25hbWVzcGFjZSwgJ09wZXJhdGlvbkxhdGVuY3knLCB7IHN0YXQ6ICdwNTAnIH1dLFxuICAgICAgICAgICAgWycuJywgJy4nLCB7IHN0YXQ6ICdwOTUnIH1dLFxuICAgICAgICAgICAgWycuJywgJy4nLCB7IHN0YXQ6ICdwOTknIH1dLFxuICAgICAgICAgIF0sXG4gICAgICAgICAgcGVyaW9kOiA2MCxcbiAgICAgICAgICBzdGF0OiAnQXZlcmFnZScsXG4gICAgICAgICAgcmVnaW9uOiBwcm9jZXNzLmVudi5BV1NfUkVHSU9OIHx8ICd1cy1lYXN0LTEnLFxuICAgICAgICAgIHRpdGxlOiAnT3BlcmF0aW9uIExhdGVuY3kgUGVyY2VudGlsZXMgKG1zKScsXG4gICAgICAgIH0sXG4gICAgICB9LFxuICAgIF0sXG4gIH07XG59XG5cbi8qKlxuICogQ3JlYXRlIENsb3VkV2F0Y2ggYWxhcm1zIGNvbmZpZ3VyYXRpb24gZm9yIGRhdGFiYXNlIG1vbml0b3JpbmdcbiAqL1xuZXhwb3J0IGludGVyZmFjZSBBbGFybUNvbmZpZyB7XG4gIG5hbWU6IHN0cmluZztcbiAgbWV0cmljTmFtZTogc3RyaW5nO1xuICBuYW1lc3BhY2U6IHN0cmluZztcbiAgc3RhdGlzdGljOiBzdHJpbmc7XG4gIHBlcmlvZDogbnVtYmVyO1xuICBldmFsdWF0aW9uUGVyaW9kczogbnVtYmVyO1xuICB0aHJlc2hvbGQ6IG51bWJlcjtcbiAgY29tcGFyaXNvbk9wZXJhdG9yOiAnR3JlYXRlclRoYW5UaHJlc2hvbGQnIHwgJ0xlc3NUaGFuVGhyZXNob2xkJyB8ICdHcmVhdGVyVGhhbk9yRXF1YWxUb1RocmVzaG9sZCcgfCAnTGVzc1RoYW5PckVxdWFsVG9UaHJlc2hvbGQnO1xuICBhbGFybUFjdGlvbnM/OiBzdHJpbmdbXTtcbiAgdHJlYXRNaXNzaW5nRGF0YT86IHN0cmluZztcbn1cblxuLyoqXG4gKiBHZXQgcmVjb21tZW5kZWQgYWxhcm0gY29uZmlndXJhdGlvbnNcbiAqL1xuZXhwb3J0IGZ1bmN0aW9uIGdldFJlY29tbWVuZGVkQWxhcm1zKFxuICBuYW1lc3BhY2U6IHN0cmluZyA9ICdCZWRyb2NrSGVhbHRoL0RhdGFiYXNlJyxcbiAgc25zVG9waWNBcm4/OiBzdHJpbmdcbik6IEFsYXJtQ29uZmlnW10ge1xuICBjb25zdCBhbGFybUFjdGlvbnMgPSBzbnNUb3BpY0FybiA/IFtzbnNUb3BpY0Fybl0gOiBbXTtcblxuICByZXR1cm4gW1xuICAgIHtcbiAgICAgIG5hbWU6ICdIaWdoRGF0YWJhc2VPcGVyYXRpb25MYXRlbmN5JyxcbiAgICAgIG1ldHJpY05hbWU6ICdEYXRhYmFzZU9wZXJhdGlvbkR1cmF0aW9uJyxcbiAgICAgIG5hbWVzcGFjZSxcbiAgICAgIHN0YXRpc3RpYzogJ0F2ZXJhZ2UnLFxuICAgICAgcGVyaW9kOiAzMDAsXG4gICAgICBldmFsdWF0aW9uUGVyaW9kczogMixcbiAgICAgIHRocmVzaG9sZDogNTAwMCwgLy8gNSBzZWNvbmRzXG4gICAgICBjb21wYXJpc29uT3BlcmF0b3I6ICdHcmVhdGVyVGhhblRocmVzaG9sZCcsXG4gICAgICBhbGFybUFjdGlvbnMsXG4gICAgICB0cmVhdE1pc3NpbmdEYXRhOiAnbm90QnJlYWNoaW5nJyxcbiAgICB9LFxuICAgIHtcbiAgICAgIG5hbWU6ICdIaWdoRGF0YWJhc2VFcnJvclJhdGUnLFxuICAgICAgbWV0cmljTmFtZTogJ0RhdGFiYXNlRXJyb3InLFxuICAgICAgbmFtZXNwYWNlLFxuICAgICAgc3RhdGlzdGljOiAnU3VtJyxcbiAgICAgIHBlcmlvZDogMzAwLFxuICAgICAgZXZhbHVhdGlvblBlcmlvZHM6IDEsXG4gICAgICB0aHJlc2hvbGQ6IDEwLFxuICAgICAgY29tcGFyaXNvbk9wZXJhdG9yOiAnR3JlYXRlclRoYW5UaHJlc2hvbGQnLFxuICAgICAgYWxhcm1BY3Rpb25zLFxuICAgICAgdHJlYXRNaXNzaW5nRGF0YTogJ25vdEJyZWFjaGluZycsXG4gICAgfSxcbiAgICB7XG4gICAgICBuYW1lOiAnSGlnaENvbm5lY3Rpb25Qb29sVXRpbGl6YXRpb24nLFxuICAgICAgbWV0cmljTmFtZTogJ0Nvbm5lY3Rpb25Qb29sVXRpbGl6YXRpb24nLFxuICAgICAgbmFtZXNwYWNlLFxuICAgICAgc3RhdGlzdGljOiAnQXZlcmFnZScsXG4gICAgICBwZXJpb2Q6IDMwMCxcbiAgICAgIGV2YWx1YXRpb25QZXJpb2RzOiAyLFxuICAgICAgdGhyZXNob2xkOiA4MCwgLy8gODAlXG4gICAgICBjb21wYXJpc29uT3BlcmF0b3I6ICdHcmVhdGVyVGhhblRocmVzaG9sZCcsXG4gICAgICBhbGFybUFjdGlvbnMsXG4gICAgICB0cmVhdE1pc3NpbmdEYXRhOiAnbm90QnJlYWNoaW5nJyxcbiAgICB9LFxuICAgIHtcbiAgICAgIG5hbWU6ICdTbG93UXVlcnlEZXRlY3RlZCcsXG4gICAgICBtZXRyaWNOYW1lOiAnUXVlcnlEdXJhdGlvbicsXG4gICAgICBuYW1lc3BhY2UsXG4gICAgICBzdGF0aXN0aWM6ICdNYXhpbXVtJyxcbiAgICAgIHBlcmlvZDogMzAwLFxuICAgICAgZXZhbHVhdGlvblBlcmlvZHM6IDEsXG4gICAgICB0aHJlc2hvbGQ6IDEwMDAsIC8vIDEgc2Vjb25kXG4gICAgICBjb21wYXJpc29uT3BlcmF0b3I6ICdHcmVhdGVyVGhhblRocmVzaG9sZCcsXG4gICAgICBhbGFybUFjdGlvbnMsXG4gICAgICB0cmVhdE1pc3NpbmdEYXRhOiAnbm90QnJlYWNoaW5nJyxcbiAgICB9LFxuICAgIHtcbiAgICAgIG5hbWU6ICdUcmFuc2FjdGlvbkZhaWx1cmVSYXRlJyxcbiAgICAgIG1ldHJpY05hbWU6ICdUcmFuc2FjdGlvbkR1cmF0aW9uJyxcbiAgICAgIG5hbWVzcGFjZSxcbiAgICAgIHN0YXRpc3RpYzogJ1N1bScsXG4gICAgICBwZXJpb2Q6IDMwMCxcbiAgICAgIGV2YWx1YXRpb25QZXJpb2RzOiAxLFxuICAgICAgdGhyZXNob2xkOiA1LFxuICAgICAgY29tcGFyaXNvbk9wZXJhdG9yOiAnR3JlYXRlclRoYW5UaHJlc2hvbGQnLFxuICAgICAgYWxhcm1BY3Rpb25zLFxuICAgICAgdHJlYXRNaXNzaW5nRGF0YTogJ25vdEJyZWFjaGluZycsXG4gICAgfSxcbiAgXTtcbn1cblxuLyoqXG4gKiBDcmVhdGUgY29tcG9zaXRlIGFsYXJtIGZvciBvdmVyYWxsIGRhdGFiYXNlIGhlYWx0aFxuICovXG5leHBvcnQgaW50ZXJmYWNlIENvbXBvc2l0ZUFsYXJtQ29uZmlnIHtcbiAgbmFtZTogc3RyaW5nO1xuICBhbGFybVJ1bGU6IHN0cmluZztcbiAgYWN0aW9uc0VuYWJsZWQ6IGJvb2xlYW47XG4gIGFsYXJtQWN0aW9ucz86IHN0cmluZ1tdO1xufVxuXG5leHBvcnQgZnVuY3Rpb24gY3JlYXRlRGF0YWJhc2VIZWFsdGhDb21wb3NpdGVBbGFybShcbiAgbmFtZXNwYWNlOiBzdHJpbmcgPSAnQmVkcm9ja0hlYWx0aC9EYXRhYmFzZScsXG4gIHNuc1RvcGljQXJuPzogc3RyaW5nXG4pOiBDb21wb3NpdGVBbGFybUNvbmZpZyB7XG4gIGNvbnN0IGFsYXJtQWN0aW9ucyA9IHNuc1RvcGljQXJuID8gW3Nuc1RvcGljQXJuXSA6IFtdO1xuXG4gIHJldHVybiB7XG4gICAgbmFtZTogJ0RhdGFiYXNlSGVhbHRoQ29tcG9zaXRlJyxcbiAgICBhbGFybVJ1bGU6IGBBTEFSTShIaWdoRGF0YWJhc2VPcGVyYXRpb25MYXRlbmN5KSBPUiBBTEFSTShIaWdoRGF0YWJhc2VFcnJvclJhdGUpIE9SIEFMQVJNKEhpZ2hDb25uZWN0aW9uUG9vbFV0aWxpemF0aW9uKWAsXG4gICAgYWN0aW9uc0VuYWJsZWQ6IHRydWUsXG4gICAgYWxhcm1BY3Rpb25zLFxuICB9O1xufVxuIl19