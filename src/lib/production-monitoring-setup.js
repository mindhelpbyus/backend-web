"use strict";
/**
 * Production Monitoring and Alerting Setup
 * Configures CloudWatch dashboards and alarms for production Prisma migration
 *
 * Requirements: 10.4, 10.5
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.ProductionMonitoringSetup = exports.DEFAULT_ALARM_THRESHOLDS = void 0;
exports.setupProductionMonitoring = setupProductionMonitoring;
const client_cloudwatch_1 = require("@aws-sdk/client-cloudwatch");
const client_sns_1 = require("@aws-sdk/client-sns");
/**
 * Default alarm thresholds for production
 */
exports.DEFAULT_ALARM_THRESHOLDS = {
    operationLatencyMs: 5000, // 5 seconds
    errorRateThreshold: 10, // 10 errors per 5 minutes
    connectionPoolUtilizationPercent: 80, // 80% utilization
    slowQueryThresholdMs: 1000, // 1 second
    transactionFailureThreshold: 5, // 5 failures per 5 minutes
};
/**
 * Production Monitoring Setup Service
 */
class ProductionMonitoringSetup {
    constructor(config, thresholds = exports.DEFAULT_ALARM_THRESHOLDS) {
        this.config = {
            dashboardName: "BedrockHealth-Production-Monitoring",
            alarmNamePrefix: "BedrockHealth-Production",
            ...config,
        };
        this.thresholds = thresholds;
        this.cloudwatch = new client_cloudwatch_1.CloudWatchClient({ region: config.region });
        this.sns = new client_sns_1.SNSClient({ region: config.region });
    }
    /**
     * Create SNS topic for alarm notifications
     */
    async createAlarmNotificationTopic(topicName = "bedrockhealth-production-alarms") {
        try {
            const response = await this.sns.send(new client_sns_1.CreateTopicCommand({ Name: topicName }));
            return response.TopicArn || "";
        }
        catch (error) {
            console.error("Failed to create SNS topic:", error);
            throw error;
        }
    }
    /**
     * Subscribe email to alarm notifications
     */
    async subscribeEmailToAlarms(topicArn, email) {
        try {
            await this.sns.send(new client_sns_1.SubscribeCommand({
                TopicArn: topicArn,
                Protocol: "email",
                Endpoint: email,
            }));
            console.log(`Subscribed ${email} to alarm notifications`);
        }
        catch (error) {
            console.error("Failed to subscribe email:", error);
            throw error;
        }
    }
    /**
     * Create production monitoring dashboard
     */
    async createProductionDashboard() {
        const dashboardBody = {
            widgets: [
                // Database Performance Section
                {
                    type: "metric",
                    properties: {
                        metrics: [
                            [
                                "BedrockHealth/Database",
                                "OperationDuration",
                                { stat: "Average" },
                            ],
                            ["...", { stat: "p99" }],
                            ["...", { stat: "Maximum" }],
                        ],
                        period: 60,
                        stat: "Average",
                        region: this.config.region,
                        title: "Database Operation Duration (ms)",
                        yAxis: { left: { min: 0 } },
                    },
                },
                // Error Rate Section
                {
                    type: "metric",
                    properties: {
                        metrics: [
                            [
                                "BedrockHealth/Database",
                                "OperationCount",
                                { dimensions: { Status: "Failure" } },
                            ],
                            [
                                "BedrockHealth/Errors",
                                "ErrorCount",
                                { stat: "Sum" },
                            ],
                        ],
                        period: 300,
                        stat: "Sum",
                        region: this.config.region,
                        title: "Error Rate (5-minute window)",
                    },
                },
                // Query Performance Section
                {
                    type: "metric",
                    properties: {
                        metrics: [
                            ["BedrockHealth/Query", "QueryDuration", { stat: "Average" }],
                            ["...", { stat: "p95" }],
                            ["...", { stat: "p99" }],
                        ],
                        period: 60,
                        stat: "Average",
                        region: this.config.region,
                        title: "Query Duration Percentiles (ms)",
                    },
                },
                // Connection Pool Section
                {
                    type: "metric",
                    properties: {
                        metrics: [
                            [
                                "BedrockHealth/ConnectionPool",
                                "ActiveConnections",
                            ],
                            ["...", "IdleConnections"],
                            ["...", "PoolUtilization"],
                        ],
                        period: 60,
                        stat: "Average",
                        region: this.config.region,
                        title: "Connection Pool Status",
                    },
                },
                // API Request Rate Section
                {
                    type: "metric",
                    properties: {
                        metrics: [
                            [
                                "BedrockHealth/API",
                                "RequestCount",
                                { stat: "Sum" },
                            ],
                        ],
                        period: 60,
                        stat: "Sum",
                        region: this.config.region,
                        title: "API Request Rate (requests/minute)",
                    },
                },
                // API Response Time Section
                {
                    type: "metric",
                    properties: {
                        metrics: [
                            [
                                "BedrockHealth/API",
                                "RequestDuration",
                                { stat: "Average" },
                            ],
                            ["...", { stat: "p99" }],
                        ],
                        period: 60,
                        stat: "Average",
                        region: this.config.region,
                        title: "API Response Time (ms)",
                    },
                },
                // Data Transformation Section
                {
                    type: "metric",
                    properties: {
                        metrics: [
                            [
                                "BedrockHealth/Transformation",
                                "TransformationDuration",
                                { stat: "Average" },
                            ],
                            [
                                "BedrockHealth/Transformation",
                                "RecordsTransformed",
                                { stat: "Sum" },
                            ],
                        ],
                        period: 60,
                        stat: "Average",
                        region: this.config.region,
                        title: "Data Transformation Performance",
                    },
                },
                // Transaction Success Rate Section
                {
                    type: "metric",
                    properties: {
                        metrics: [
                            [
                                "BedrockHealth/Database",
                                "OperationCount",
                                { dimensions: { Status: "Success" } },
                            ],
                            [
                                "BedrockHealth/Database",
                                "OperationCount",
                                { dimensions: { Status: "Failure" } },
                            ],
                        ],
                        period: 300,
                        stat: "Sum",
                        region: this.config.region,
                        title: "Transaction Success/Failure Count",
                    },
                },
                // Data Validation Section
                {
                    type: "metric",
                    properties: {
                        metrics: [
                            [
                                "BedrockHealth/DataValidation",
                                "ValidationSuccessRate",
                            ],
                        ],
                        period: 300,
                        stat: "Average",
                        region: this.config.region,
                        title: "Data Validation Success Rate (%)",
                        yAxis: { left: { min: 0, max: 100 } },
                    },
                },
                // Migration Progress Section
                {
                    type: "metric",
                    properties: {
                        metrics: [
                            [
                                "BedrockHealth/Migration",
                                "ProgressPercentage",
                            ],
                        ],
                        period: 60,
                        stat: "Average",
                        region: this.config.region,
                        title: "Migration Progress (%)",
                        yAxis: { left: { min: 0, max: 100 } },
                    },
                },
            ],
        };
        try {
            await this.cloudwatch.send(new client_cloudwatch_1.PutDashboardCommand({
                DashboardName: this.config.dashboardName,
                DashboardBody: JSON.stringify(dashboardBody),
            }));
            console.log(`Created dashboard: ${this.config.dashboardName}`);
        }
        catch (error) {
            console.error("Failed to create dashboard:", error);
            throw error;
        }
    }
    /**
     * Create critical alarms for production
     */
    async createProductionAlarms(snsTopicArn) {
        const topicArn = snsTopicArn || this.config.snsTopicArn;
        const alarmActions = topicArn ? [topicArn] : [];
        const alarms = [
            // High Database Operation Latency
            {
                AlarmName: `${this.config.alarmNamePrefix}-HighOperationLatency`,
                MetricName: "OperationDuration",
                Namespace: "BedrockHealth/Database",
                Statistic: "Average",
                Period: 300,
                EvaluationPeriods: 2,
                Threshold: this.thresholds.operationLatencyMs,
                ComparisonOperator: "GreaterThanThreshold",
                AlarmDescription: "Alert when average database operation duration exceeds threshold",
                AlarmActions: alarmActions,
                TreatMissingData: "notBreaching",
            },
            // High Error Rate
            {
                AlarmName: `${this.config.alarmNamePrefix}-HighErrorRate`,
                MetricName: "ErrorCount",
                Namespace: "BedrockHealth/Errors",
                Statistic: "Sum",
                Period: 300,
                EvaluationPeriods: 1,
                Threshold: this.thresholds.errorRateThreshold,
                ComparisonOperator: "GreaterThanThreshold",
                AlarmDescription: "Alert when error rate exceeds threshold",
                AlarmActions: alarmActions,
                TreatMissingData: "notBreaching",
            },
            // High Connection Pool Utilization
            {
                AlarmName: `${this.config.alarmNamePrefix}-HighPoolUtilization`,
                MetricName: "PoolUtilization",
                Namespace: "BedrockHealth/ConnectionPool",
                Statistic: "Average",
                Period: 300,
                EvaluationPeriods: 2,
                Threshold: this.thresholds.connectionPoolUtilizationPercent,
                ComparisonOperator: "GreaterThanThreshold",
                AlarmDescription: "Alert when connection pool utilization exceeds threshold",
                AlarmActions: alarmActions,
                TreatMissingData: "notBreaching",
            },
            // Slow Query Detection
            {
                AlarmName: `${this.config.alarmNamePrefix}-SlowQueryDetected`,
                MetricName: "QueryDuration",
                Namespace: "BedrockHealth/Query",
                Statistic: "Maximum",
                Period: 300,
                EvaluationPeriods: 1,
                Threshold: this.thresholds.slowQueryThresholdMs,
                ComparisonOperator: "GreaterThanThreshold",
                AlarmDescription: "Alert when slow queries are detected",
                AlarmActions: alarmActions,
                TreatMissingData: "notBreaching",
            },
            // High Transaction Failure Rate
            {
                AlarmName: `${this.config.alarmNamePrefix}-HighTransactionFailures`,
                MetricName: "OperationCount",
                Namespace: "BedrockHealth/Database",
                Statistic: "Sum",
                Period: 300,
                EvaluationPeriods: 1,
                Threshold: this.thresholds.transactionFailureThreshold,
                ComparisonOperator: "GreaterThanThreshold",
                Dimensions: [{ Name: "Status", Value: "Failure" }],
                AlarmDescription: "Alert when transaction failure rate exceeds threshold",
                AlarmActions: alarmActions,
                TreatMissingData: "notBreaching",
            },
            // API Error Rate
            {
                AlarmName: `${this.config.alarmNamePrefix}-HighAPIErrorRate`,
                MetricName: "RequestCount",
                Namespace: "BedrockHealth/API",
                Statistic: "Sum",
                Period: 300,
                EvaluationPeriods: 1,
                Threshold: 20,
                ComparisonOperator: "GreaterThanThreshold",
                Dimensions: [{ Name: "StatusCode", Value: "5xx" }],
                AlarmDescription: "Alert when API error rate exceeds threshold",
                AlarmActions: alarmActions,
                TreatMissingData: "notBreaching",
            },
            // Data Validation Failures
            {
                AlarmName: `${this.config.alarmNamePrefix}-DataValidationFailures`,
                MetricName: "RecordsInvalid",
                Namespace: "BedrockHealth/DataValidation",
                Statistic: "Sum",
                Period: 300,
                EvaluationPeriods: 1,
                Threshold: 10,
                ComparisonOperator: "GreaterThanThreshold",
                AlarmDescription: "Alert when data validation failures exceed threshold",
                AlarmActions: alarmActions,
                TreatMissingData: "notBreaching",
            },
        ];
        for (const alarm of alarms) {
            try {
                await this.cloudwatch.send(new client_cloudwatch_1.PutMetricAlarmCommand(alarm));
                console.log(`Created alarm: ${alarm.AlarmName}`);
            }
            catch (error) {
                console.error(`Failed to create alarm ${alarm.AlarmName}:`, error);
                throw error;
            }
        }
    }
    /**
     * Create composite alarm for overall system health
     */
    async createSystemHealthCompositeAlarm(snsTopicArn) {
        const topicArn = snsTopicArn || this.config.snsTopicArn;
        const alarmActions = topicArn ? [topicArn] : [];
        try {
            await this.cloudwatch.send(new client_cloudwatch_1.PutCompositeAlarmCommand({
                AlarmName: `${this.config.alarmNamePrefix}-SystemHealth`,
                AlarmRule: `ALARM(${this.config.alarmNamePrefix}-HighOperationLatency) OR ALARM(${this.config.alarmNamePrefix}-HighErrorRate) OR ALARM(${this.config.alarmNamePrefix}-HighPoolUtilization)`,
                ActionsEnabled: true,
                AlarmActions: alarmActions,
                AlarmDescription: "Composite alarm for overall system health - triggers if any critical alarm is triggered",
            }));
            console.log("Created composite system health alarm");
        }
        catch (error) {
            console.error("Failed to create composite alarm:", error);
            throw error;
        }
    }
    /**
     * List all production alarms
     */
    async listProductionAlarms() {
        try {
            const response = await this.cloudwatch.send(new client_cloudwatch_1.DescribeAlarmsCommand({
                AlarmNamePrefix: this.config.alarmNamePrefix,
            }));
            console.log("\n=== Production Alarms ===");
            if (response.MetricAlarms && response.MetricAlarms.length > 0) {
                for (const alarm of response.MetricAlarms) {
                    console.log(`\nAlarm: ${alarm.AlarmName}`);
                    console.log(`  Metric: ${alarm.MetricName}`);
                    console.log(`  Namespace: ${alarm.Namespace}`);
                    console.log(`  Threshold: ${alarm.Threshold}`);
                    console.log(`  State: ${alarm.StateValue}`);
                    console.log(`  Comparison: ${alarm.ComparisonOperator}`);
                }
            }
            else {
                console.log("No alarms found");
            }
        }
        catch (error) {
            console.error("Failed to list alarms:", error);
            throw error;
        }
    }
    /**
     * Delete all production alarms
     */
    async deleteProductionAlarms() {
        try {
            const response = await this.cloudwatch.send(new client_cloudwatch_1.DescribeAlarmsCommand({
                AlarmNamePrefix: this.config.alarmNamePrefix,
            }));
            if (response.MetricAlarms && response.MetricAlarms.length > 0) {
                const alarmNames = response.MetricAlarms
                    .map((a) => a.AlarmName)
                    .filter((name) => !!name);
                await this.cloudwatch.send(new client_cloudwatch_1.DeleteAlarmsCommand({
                    AlarmNames: alarmNames,
                }));
                console.log(`Deleted ${alarmNames.length} alarms`);
            }
        }
        catch (error) {
            console.error("Failed to delete alarms:", error);
            throw error;
        }
    }
    /**
     * Complete setup: create dashboard, SNS topic, and alarms
     */
    async setupCompleteMonitoring(adminEmail) {
        console.log("Starting production monitoring setup...\n");
        // Create SNS topic for notifications
        let topicArn = this.config.snsTopicArn;
        if (!topicArn) {
            topicArn = await this.createAlarmNotificationTopic();
            console.log(`Created SNS topic: ${topicArn}\n`);
        }
        // Subscribe admin email if provided
        if (adminEmail && topicArn) {
            await this.subscribeEmailToAlarms(topicArn, adminEmail);
            console.log(`Subscribed ${adminEmail} to alarms\n`);
        }
        // Create dashboard
        await this.createProductionDashboard();
        console.log();
        // Create alarms
        await this.createProductionAlarms(topicArn);
        console.log();
        // Create composite alarm
        await this.createSystemHealthCompositeAlarm(topicArn);
        console.log();
        // List all alarms
        await this.listProductionAlarms();
        console.log("\n✓ Production monitoring setup complete!");
        return { topicArn };
    }
}
exports.ProductionMonitoringSetup = ProductionMonitoringSetup;
/**
 * Helper function to setup production monitoring
 */
async function setupProductionMonitoring(region = process.env.AWS_REGION || "us-east-1", adminEmail, environment = "production") {
    const setup = new ProductionMonitoringSetup({
        region,
        environment,
    });
    return setup.setupCompleteMonitoring(adminEmail);
}
exports.default = ProductionMonitoringSetup;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoicHJvZHVjdGlvbi1tb25pdG9yaW5nLXNldHVwLmpzIiwic291cmNlUm9vdCI6IiIsInNvdXJjZXMiOlsicHJvZHVjdGlvbi1tb25pdG9yaW5nLXNldHVwLnRzIl0sIm5hbWVzIjpbXSwibWFwcGluZ3MiOiI7QUFBQTs7Ozs7R0FLRzs7O0FBMGtCSCw4REFXQztBQW5sQkQsa0VBUW9DO0FBQ3BDLG9EQUk2QjtBQWtCN0I7O0dBRUc7QUFDVSxRQUFBLHdCQUF3QixHQUFvQjtJQUN2RCxrQkFBa0IsRUFBRSxJQUFJLEVBQUUsWUFBWTtJQUN0QyxrQkFBa0IsRUFBRSxFQUFFLEVBQUUsMEJBQTBCO0lBQ2xELGdDQUFnQyxFQUFFLEVBQUUsRUFBRSxrQkFBa0I7SUFDeEQsb0JBQW9CLEVBQUUsSUFBSSxFQUFFLFdBQVc7SUFDdkMsMkJBQTJCLEVBQUUsQ0FBQyxFQUFFLDJCQUEyQjtDQUM1RCxDQUFDO0FBRUY7O0dBRUc7QUFDSCxNQUFhLHlCQUF5QjtJQU1wQyxZQUNFLE1BQXdCLEVBQ3hCLGFBQThCLGdDQUF3QjtRQUV0RCxJQUFJLENBQUMsTUFBTSxHQUFHO1lBQ1osYUFBYSxFQUFFLHFDQUFxQztZQUNwRCxlQUFlLEVBQUUsMEJBQTBCO1lBQzNDLEdBQUcsTUFBTTtTQUNWLENBQUM7UUFDRixJQUFJLENBQUMsVUFBVSxHQUFHLFVBQVUsQ0FBQztRQUM3QixJQUFJLENBQUMsVUFBVSxHQUFHLElBQUksb0NBQWdCLENBQUMsRUFBRSxNQUFNLEVBQUUsTUFBTSxDQUFDLE1BQU0sRUFBRSxDQUFDLENBQUM7UUFDbEUsSUFBSSxDQUFDLEdBQUcsR0FBRyxJQUFJLHNCQUFTLENBQUMsRUFBRSxNQUFNLEVBQUUsTUFBTSxDQUFDLE1BQU0sRUFBRSxDQUFDLENBQUM7SUFDdEQsQ0FBQztJQUVEOztPQUVHO0lBQ0gsS0FBSyxDQUFDLDRCQUE0QixDQUNoQyxZQUFvQixpQ0FBaUM7UUFFckQsSUFBSSxDQUFDO1lBQ0gsTUFBTSxRQUFRLEdBQUcsTUFBTSxJQUFJLENBQUMsR0FBRyxDQUFDLElBQUksQ0FDbEMsSUFBSSwrQkFBa0IsQ0FBQyxFQUFFLElBQUksRUFBRSxTQUFTLEVBQUUsQ0FBQyxDQUM1QyxDQUFDO1lBQ0YsT0FBTyxRQUFRLENBQUMsUUFBUSxJQUFJLEVBQUUsQ0FBQztRQUNqQyxDQUFDO1FBQUMsT0FBTyxLQUFLLEVBQUUsQ0FBQztZQUNmLE9BQU8sQ0FBQyxLQUFLLENBQUMsNkJBQTZCLEVBQUUsS0FBSyxDQUFDLENBQUM7WUFDcEQsTUFBTSxLQUFLLENBQUM7UUFDZCxDQUFDO0lBQ0gsQ0FBQztJQUVEOztPQUVHO0lBQ0gsS0FBSyxDQUFDLHNCQUFzQixDQUMxQixRQUFnQixFQUNoQixLQUFhO1FBRWIsSUFBSSxDQUFDO1lBQ0gsTUFBTSxJQUFJLENBQUMsR0FBRyxDQUFDLElBQUksQ0FDakIsSUFBSSw2QkFBZ0IsQ0FBQztnQkFDbkIsUUFBUSxFQUFFLFFBQVE7Z0JBQ2xCLFFBQVEsRUFBRSxPQUFPO2dCQUNqQixRQUFRLEVBQUUsS0FBSzthQUNoQixDQUFDLENBQ0gsQ0FBQztZQUNGLE9BQU8sQ0FBQyxHQUFHLENBQUMsY0FBYyxLQUFLLHlCQUF5QixDQUFDLENBQUM7UUFDNUQsQ0FBQztRQUFDLE9BQU8sS0FBSyxFQUFFLENBQUM7WUFDZixPQUFPLENBQUMsS0FBSyxDQUFDLDRCQUE0QixFQUFFLEtBQUssQ0FBQyxDQUFDO1lBQ25ELE1BQU0sS0FBSyxDQUFDO1FBQ2QsQ0FBQztJQUNILENBQUM7SUFFRDs7T0FFRztJQUNILEtBQUssQ0FBQyx5QkFBeUI7UUFDN0IsTUFBTSxhQUFhLEdBQUc7WUFDcEIsT0FBTyxFQUFFO2dCQUNQLCtCQUErQjtnQkFDL0I7b0JBQ0UsSUFBSSxFQUFFLFFBQVE7b0JBQ2QsVUFBVSxFQUFFO3dCQUNWLE9BQU8sRUFBRTs0QkFDUDtnQ0FDRSx3QkFBd0I7Z0NBQ3hCLG1CQUFtQjtnQ0FDbkIsRUFBRSxJQUFJLEVBQUUsU0FBUyxFQUFFOzZCQUNwQjs0QkFDRCxDQUFDLEtBQUssRUFBRSxFQUFFLElBQUksRUFBRSxLQUFLLEVBQUUsQ0FBQzs0QkFDeEIsQ0FBQyxLQUFLLEVBQUUsRUFBRSxJQUFJLEVBQUUsU0FBUyxFQUFFLENBQUM7eUJBQzdCO3dCQUNELE1BQU0sRUFBRSxFQUFFO3dCQUNWLElBQUksRUFBRSxTQUFTO3dCQUNmLE1BQU0sRUFBRSxJQUFJLENBQUMsTUFBTSxDQUFDLE1BQU07d0JBQzFCLEtBQUssRUFBRSxrQ0FBa0M7d0JBQ3pDLEtBQUssRUFBRSxFQUFFLElBQUksRUFBRSxFQUFFLEdBQUcsRUFBRSxDQUFDLEVBQUUsRUFBRTtxQkFDNUI7aUJBQ0Y7Z0JBRUQscUJBQXFCO2dCQUNyQjtvQkFDRSxJQUFJLEVBQUUsUUFBUTtvQkFDZCxVQUFVLEVBQUU7d0JBQ1YsT0FBTyxFQUFFOzRCQUNQO2dDQUNFLHdCQUF3QjtnQ0FDeEIsZ0JBQWdCO2dDQUNoQixFQUFFLFVBQVUsRUFBRSxFQUFFLE1BQU0sRUFBRSxTQUFTLEVBQUUsRUFBRTs2QkFDdEM7NEJBQ0Q7Z0NBQ0Usc0JBQXNCO2dDQUN0QixZQUFZO2dDQUNaLEVBQUUsSUFBSSxFQUFFLEtBQUssRUFBRTs2QkFDaEI7eUJBQ0Y7d0JBQ0QsTUFBTSxFQUFFLEdBQUc7d0JBQ1gsSUFBSSxFQUFFLEtBQUs7d0JBQ1gsTUFBTSxFQUFFLElBQUksQ0FBQyxNQUFNLENBQUMsTUFBTTt3QkFDMUIsS0FBSyxFQUFFLDhCQUE4QjtxQkFDdEM7aUJBQ0Y7Z0JBRUQsNEJBQTRCO2dCQUM1QjtvQkFDRSxJQUFJLEVBQUUsUUFBUTtvQkFDZCxVQUFVLEVBQUU7d0JBQ1YsT0FBTyxFQUFFOzRCQUNQLENBQUMscUJBQXFCLEVBQUUsZUFBZSxFQUFFLEVBQUUsSUFBSSxFQUFFLFNBQVMsRUFBRSxDQUFDOzRCQUM3RCxDQUFDLEtBQUssRUFBRSxFQUFFLElBQUksRUFBRSxLQUFLLEVBQUUsQ0FBQzs0QkFDeEIsQ0FBQyxLQUFLLEVBQUUsRUFBRSxJQUFJLEVBQUUsS0FBSyxFQUFFLENBQUM7eUJBQ3pCO3dCQUNELE1BQU0sRUFBRSxFQUFFO3dCQUNWLElBQUksRUFBRSxTQUFTO3dCQUNmLE1BQU0sRUFBRSxJQUFJLENBQUMsTUFBTSxDQUFDLE1BQU07d0JBQzFCLEtBQUssRUFBRSxpQ0FBaUM7cUJBQ3pDO2lCQUNGO2dCQUVELDBCQUEwQjtnQkFDMUI7b0JBQ0UsSUFBSSxFQUFFLFFBQVE7b0JBQ2QsVUFBVSxFQUFFO3dCQUNWLE9BQU8sRUFBRTs0QkFDUDtnQ0FDRSw4QkFBOEI7Z0NBQzlCLG1CQUFtQjs2QkFDcEI7NEJBQ0QsQ0FBQyxLQUFLLEVBQUUsaUJBQWlCLENBQUM7NEJBQzFCLENBQUMsS0FBSyxFQUFFLGlCQUFpQixDQUFDO3lCQUMzQjt3QkFDRCxNQUFNLEVBQUUsRUFBRTt3QkFDVixJQUFJLEVBQUUsU0FBUzt3QkFDZixNQUFNLEVBQUUsSUFBSSxDQUFDLE1BQU0sQ0FBQyxNQUFNO3dCQUMxQixLQUFLLEVBQUUsd0JBQXdCO3FCQUNoQztpQkFDRjtnQkFFRCwyQkFBMkI7Z0JBQzNCO29CQUNFLElBQUksRUFBRSxRQUFRO29CQUNkLFVBQVUsRUFBRTt3QkFDVixPQUFPLEVBQUU7NEJBQ1A7Z0NBQ0UsbUJBQW1CO2dDQUNuQixjQUFjO2dDQUNkLEVBQUUsSUFBSSxFQUFFLEtBQUssRUFBRTs2QkFDaEI7eUJBQ0Y7d0JBQ0QsTUFBTSxFQUFFLEVBQUU7d0JBQ1YsSUFBSSxFQUFFLEtBQUs7d0JBQ1gsTUFBTSxFQUFFLElBQUksQ0FBQyxNQUFNLENBQUMsTUFBTTt3QkFDMUIsS0FBSyxFQUFFLG9DQUFvQztxQkFDNUM7aUJBQ0Y7Z0JBRUQsNEJBQTRCO2dCQUM1QjtvQkFDRSxJQUFJLEVBQUUsUUFBUTtvQkFDZCxVQUFVLEVBQUU7d0JBQ1YsT0FBTyxFQUFFOzRCQUNQO2dDQUNFLG1CQUFtQjtnQ0FDbkIsaUJBQWlCO2dDQUNqQixFQUFFLElBQUksRUFBRSxTQUFTLEVBQUU7NkJBQ3BCOzRCQUNELENBQUMsS0FBSyxFQUFFLEVBQUUsSUFBSSxFQUFFLEtBQUssRUFBRSxDQUFDO3lCQUN6Qjt3QkFDRCxNQUFNLEVBQUUsRUFBRTt3QkFDVixJQUFJLEVBQUUsU0FBUzt3QkFDZixNQUFNLEVBQUUsSUFBSSxDQUFDLE1BQU0sQ0FBQyxNQUFNO3dCQUMxQixLQUFLLEVBQUUsd0JBQXdCO3FCQUNoQztpQkFDRjtnQkFFRCw4QkFBOEI7Z0JBQzlCO29CQUNFLElBQUksRUFBRSxRQUFRO29CQUNkLFVBQVUsRUFBRTt3QkFDVixPQUFPLEVBQUU7NEJBQ1A7Z0NBQ0UsOEJBQThCO2dDQUM5Qix3QkFBd0I7Z0NBQ3hCLEVBQUUsSUFBSSxFQUFFLFNBQVMsRUFBRTs2QkFDcEI7NEJBQ0Q7Z0NBQ0UsOEJBQThCO2dDQUM5QixvQkFBb0I7Z0NBQ3BCLEVBQUUsSUFBSSxFQUFFLEtBQUssRUFBRTs2QkFDaEI7eUJBQ0Y7d0JBQ0QsTUFBTSxFQUFFLEVBQUU7d0JBQ1YsSUFBSSxFQUFFLFNBQVM7d0JBQ2YsTUFBTSxFQUFFLElBQUksQ0FBQyxNQUFNLENBQUMsTUFBTTt3QkFDMUIsS0FBSyxFQUFFLGlDQUFpQztxQkFDekM7aUJBQ0Y7Z0JBRUQsbUNBQW1DO2dCQUNuQztvQkFDRSxJQUFJLEVBQUUsUUFBUTtvQkFDZCxVQUFVLEVBQUU7d0JBQ1YsT0FBTyxFQUFFOzRCQUNQO2dDQUNFLHdCQUF3QjtnQ0FDeEIsZ0JBQWdCO2dDQUNoQixFQUFFLFVBQVUsRUFBRSxFQUFFLE1BQU0sRUFBRSxTQUFTLEVBQUUsRUFBRTs2QkFDdEM7NEJBQ0Q7Z0NBQ0Usd0JBQXdCO2dDQUN4QixnQkFBZ0I7Z0NBQ2hCLEVBQUUsVUFBVSxFQUFFLEVBQUUsTUFBTSxFQUFFLFNBQVMsRUFBRSxFQUFFOzZCQUN0Qzt5QkFDRjt3QkFDRCxNQUFNLEVBQUUsR0FBRzt3QkFDWCxJQUFJLEVBQUUsS0FBSzt3QkFDWCxNQUFNLEVBQUUsSUFBSSxDQUFDLE1BQU0sQ0FBQyxNQUFNO3dCQUMxQixLQUFLLEVBQUUsbUNBQW1DO3FCQUMzQztpQkFDRjtnQkFFRCwwQkFBMEI7Z0JBQzFCO29CQUNFLElBQUksRUFBRSxRQUFRO29CQUNkLFVBQVUsRUFBRTt3QkFDVixPQUFPLEVBQUU7NEJBQ1A7Z0NBQ0UsOEJBQThCO2dDQUM5Qix1QkFBdUI7NkJBQ3hCO3lCQUNGO3dCQUNELE1BQU0sRUFBRSxHQUFHO3dCQUNYLElBQUksRUFBRSxTQUFTO3dCQUNmLE1BQU0sRUFBRSxJQUFJLENBQUMsTUFBTSxDQUFDLE1BQU07d0JBQzFCLEtBQUssRUFBRSxrQ0FBa0M7d0JBQ3pDLEtBQUssRUFBRSxFQUFFLElBQUksRUFBRSxFQUFFLEdBQUcsRUFBRSxDQUFDLEVBQUUsR0FBRyxFQUFFLEdBQUcsRUFBRSxFQUFFO3FCQUN0QztpQkFDRjtnQkFFRCw2QkFBNkI7Z0JBQzdCO29CQUNFLElBQUksRUFBRSxRQUFRO29CQUNkLFVBQVUsRUFBRTt3QkFDVixPQUFPLEVBQUU7NEJBQ1A7Z0NBQ0UseUJBQXlCO2dDQUN6QixvQkFBb0I7NkJBQ3JCO3lCQUNGO3dCQUNELE1BQU0sRUFBRSxFQUFFO3dCQUNWLElBQUksRUFBRSxTQUFTO3dCQUNmLE1BQU0sRUFBRSxJQUFJLENBQUMsTUFBTSxDQUFDLE1BQU07d0JBQzFCLEtBQUssRUFBRSx3QkFBd0I7d0JBQy9CLEtBQUssRUFBRSxFQUFFLElBQUksRUFBRSxFQUFFLEdBQUcsRUFBRSxDQUFDLEVBQUUsR0FBRyxFQUFFLEdBQUcsRUFBRSxFQUFFO3FCQUN0QztpQkFDRjthQUNGO1NBQ0YsQ0FBQztRQUVGLElBQUksQ0FBQztZQUNILE1BQU0sSUFBSSxDQUFDLFVBQVUsQ0FBQyxJQUFJLENBQ3hCLElBQUksdUNBQW1CLENBQUM7Z0JBQ3RCLGFBQWEsRUFBRSxJQUFJLENBQUMsTUFBTSxDQUFDLGFBQWE7Z0JBQ3hDLGFBQWEsRUFBRSxJQUFJLENBQUMsU0FBUyxDQUFDLGFBQWEsQ0FBQzthQUM3QyxDQUFDLENBQ0gsQ0FBQztZQUNGLE9BQU8sQ0FBQyxHQUFHLENBQ1Qsc0JBQXNCLElBQUksQ0FBQyxNQUFNLENBQUMsYUFBYSxFQUFFLENBQ2xELENBQUM7UUFDSixDQUFDO1FBQUMsT0FBTyxLQUFLLEVBQUUsQ0FBQztZQUNmLE9BQU8sQ0FBQyxLQUFLLENBQUMsNkJBQTZCLEVBQUUsS0FBSyxDQUFDLENBQUM7WUFDcEQsTUFBTSxLQUFLLENBQUM7UUFDZCxDQUFDO0lBQ0gsQ0FBQztJQUVEOztPQUVHO0lBQ0gsS0FBSyxDQUFDLHNCQUFzQixDQUFDLFdBQW9CO1FBQy9DLE1BQU0sUUFBUSxHQUFHLFdBQVcsSUFBSSxJQUFJLENBQUMsTUFBTSxDQUFDLFdBQVcsQ0FBQztRQUN4RCxNQUFNLFlBQVksR0FBRyxRQUFRLENBQUMsQ0FBQyxDQUFDLENBQUMsUUFBUSxDQUFDLENBQUMsQ0FBQyxDQUFDLEVBQUUsQ0FBQztRQUVoRCxNQUFNLE1BQU0sR0FBRztZQUNiLGtDQUFrQztZQUNsQztnQkFDRSxTQUFTLEVBQUUsR0FBRyxJQUFJLENBQUMsTUFBTSxDQUFDLGVBQWUsdUJBQXVCO2dCQUNoRSxVQUFVLEVBQUUsbUJBQW1CO2dCQUMvQixTQUFTLEVBQUUsd0JBQXdCO2dCQUNuQyxTQUFTLEVBQUUsU0FBUztnQkFDcEIsTUFBTSxFQUFFLEdBQUc7Z0JBQ1gsaUJBQWlCLEVBQUUsQ0FBQztnQkFDcEIsU0FBUyxFQUFFLElBQUksQ0FBQyxVQUFVLENBQUMsa0JBQWtCO2dCQUM3QyxrQkFBa0IsRUFBRSxzQkFBK0I7Z0JBQ25ELGdCQUFnQixFQUNkLGtFQUFrRTtnQkFDcEUsWUFBWSxFQUFFLFlBQVk7Z0JBQzFCLGdCQUFnQixFQUFFLGNBQWM7YUFDakM7WUFFRCxrQkFBa0I7WUFDbEI7Z0JBQ0UsU0FBUyxFQUFFLEdBQUcsSUFBSSxDQUFDLE1BQU0sQ0FBQyxlQUFlLGdCQUFnQjtnQkFDekQsVUFBVSxFQUFFLFlBQVk7Z0JBQ3hCLFNBQVMsRUFBRSxzQkFBc0I7Z0JBQ2pDLFNBQVMsRUFBRSxLQUFLO2dCQUNoQixNQUFNLEVBQUUsR0FBRztnQkFDWCxpQkFBaUIsRUFBRSxDQUFDO2dCQUNwQixTQUFTLEVBQUUsSUFBSSxDQUFDLFVBQVUsQ0FBQyxrQkFBa0I7Z0JBQzdDLGtCQUFrQixFQUFFLHNCQUErQjtnQkFDbkQsZ0JBQWdCLEVBQUUseUNBQXlDO2dCQUMzRCxZQUFZLEVBQUUsWUFBWTtnQkFDMUIsZ0JBQWdCLEVBQUUsY0FBYzthQUNqQztZQUVELG1DQUFtQztZQUNuQztnQkFDRSxTQUFTLEVBQUUsR0FBRyxJQUFJLENBQUMsTUFBTSxDQUFDLGVBQWUsc0JBQXNCO2dCQUMvRCxVQUFVLEVBQUUsaUJBQWlCO2dCQUM3QixTQUFTLEVBQUUsOEJBQThCO2dCQUN6QyxTQUFTLEVBQUUsU0FBUztnQkFDcEIsTUFBTSxFQUFFLEdBQUc7Z0JBQ1gsaUJBQWlCLEVBQUUsQ0FBQztnQkFDcEIsU0FBUyxFQUFFLElBQUksQ0FBQyxVQUFVLENBQUMsZ0NBQWdDO2dCQUMzRCxrQkFBa0IsRUFBRSxzQkFBK0I7Z0JBQ25ELGdCQUFnQixFQUNkLDBEQUEwRDtnQkFDNUQsWUFBWSxFQUFFLFlBQVk7Z0JBQzFCLGdCQUFnQixFQUFFLGNBQWM7YUFDakM7WUFFRCx1QkFBdUI7WUFDdkI7Z0JBQ0UsU0FBUyxFQUFFLEdBQUcsSUFBSSxDQUFDLE1BQU0sQ0FBQyxlQUFlLG9CQUFvQjtnQkFDN0QsVUFBVSxFQUFFLGVBQWU7Z0JBQzNCLFNBQVMsRUFBRSxxQkFBcUI7Z0JBQ2hDLFNBQVMsRUFBRSxTQUFTO2dCQUNwQixNQUFNLEVBQUUsR0FBRztnQkFDWCxpQkFBaUIsRUFBRSxDQUFDO2dCQUNwQixTQUFTLEVBQUUsSUFBSSxDQUFDLFVBQVUsQ0FBQyxvQkFBb0I7Z0JBQy9DLGtCQUFrQixFQUFFLHNCQUErQjtnQkFDbkQsZ0JBQWdCLEVBQUUsc0NBQXNDO2dCQUN4RCxZQUFZLEVBQUUsWUFBWTtnQkFDMUIsZ0JBQWdCLEVBQUUsY0FBYzthQUNqQztZQUVELGdDQUFnQztZQUNoQztnQkFDRSxTQUFTLEVBQUUsR0FBRyxJQUFJLENBQUMsTUFBTSxDQUFDLGVBQWUsMEJBQTBCO2dCQUNuRSxVQUFVLEVBQUUsZ0JBQWdCO2dCQUM1QixTQUFTLEVBQUUsd0JBQXdCO2dCQUNuQyxTQUFTLEVBQUUsS0FBSztnQkFDaEIsTUFBTSxFQUFFLEdBQUc7Z0JBQ1gsaUJBQWlCLEVBQUUsQ0FBQztnQkFDcEIsU0FBUyxFQUFFLElBQUksQ0FBQyxVQUFVLENBQUMsMkJBQTJCO2dCQUN0RCxrQkFBa0IsRUFBRSxzQkFBK0I7Z0JBQ25ELFVBQVUsRUFBRSxDQUFDLEVBQUUsSUFBSSxFQUFFLFFBQVEsRUFBRSxLQUFLLEVBQUUsU0FBUyxFQUFFLENBQUM7Z0JBQ2xELGdCQUFnQixFQUFFLHVEQUF1RDtnQkFDekUsWUFBWSxFQUFFLFlBQVk7Z0JBQzFCLGdCQUFnQixFQUFFLGNBQWM7YUFDakM7WUFFRCxpQkFBaUI7WUFDakI7Z0JBQ0UsU0FBUyxFQUFFLEdBQUcsSUFBSSxDQUFDLE1BQU0sQ0FBQyxlQUFlLG1CQUFtQjtnQkFDNUQsVUFBVSxFQUFFLGNBQWM7Z0JBQzFCLFNBQVMsRUFBRSxtQkFBbUI7Z0JBQzlCLFNBQVMsRUFBRSxLQUFLO2dCQUNoQixNQUFNLEVBQUUsR0FBRztnQkFDWCxpQkFBaUIsRUFBRSxDQUFDO2dCQUNwQixTQUFTLEVBQUUsRUFBRTtnQkFDYixrQkFBa0IsRUFBRSxzQkFBK0I7Z0JBQ25ELFVBQVUsRUFBRSxDQUFDLEVBQUUsSUFBSSxFQUFFLFlBQVksRUFBRSxLQUFLLEVBQUUsS0FBSyxFQUFFLENBQUM7Z0JBQ2xELGdCQUFnQixFQUFFLDZDQUE2QztnQkFDL0QsWUFBWSxFQUFFLFlBQVk7Z0JBQzFCLGdCQUFnQixFQUFFLGNBQWM7YUFDakM7WUFFRCwyQkFBMkI7WUFDM0I7Z0JBQ0UsU0FBUyxFQUFFLEdBQUcsSUFBSSxDQUFDLE1BQU0sQ0FBQyxlQUFlLHlCQUF5QjtnQkFDbEUsVUFBVSxFQUFFLGdCQUFnQjtnQkFDNUIsU0FBUyxFQUFFLDhCQUE4QjtnQkFDekMsU0FBUyxFQUFFLEtBQUs7Z0JBQ2hCLE1BQU0sRUFBRSxHQUFHO2dCQUNYLGlCQUFpQixFQUFFLENBQUM7Z0JBQ3BCLFNBQVMsRUFBRSxFQUFFO2dCQUNiLGtCQUFrQixFQUFFLHNCQUErQjtnQkFDbkQsZ0JBQWdCLEVBQUUsc0RBQXNEO2dCQUN4RSxZQUFZLEVBQUUsWUFBWTtnQkFDMUIsZ0JBQWdCLEVBQUUsY0FBYzthQUNqQztTQUNGLENBQUM7UUFFRixLQUFLLE1BQU0sS0FBSyxJQUFJLE1BQU0sRUFBRSxDQUFDO1lBQzNCLElBQUksQ0FBQztnQkFDSCxNQUFNLElBQUksQ0FBQyxVQUFVLENBQUMsSUFBSSxDQUFDLElBQUkseUNBQXFCLENBQUMsS0FBSyxDQUFDLENBQUMsQ0FBQztnQkFDN0QsT0FBTyxDQUFDLEdBQUcsQ0FBQyxrQkFBa0IsS0FBSyxDQUFDLFNBQVMsRUFBRSxDQUFDLENBQUM7WUFDbkQsQ0FBQztZQUFDLE9BQU8sS0FBSyxFQUFFLENBQUM7Z0JBQ2YsT0FBTyxDQUFDLEtBQUssQ0FBQywwQkFBMEIsS0FBSyxDQUFDLFNBQVMsR0FBRyxFQUFFLEtBQUssQ0FBQyxDQUFDO2dCQUNuRSxNQUFNLEtBQUssQ0FBQztZQUNkLENBQUM7UUFDSCxDQUFDO0lBQ0gsQ0FBQztJQUVEOztPQUVHO0lBQ0gsS0FBSyxDQUFDLGdDQUFnQyxDQUFDLFdBQW9CO1FBQ3pELE1BQU0sUUFBUSxHQUFHLFdBQVcsSUFBSSxJQUFJLENBQUMsTUFBTSxDQUFDLFdBQVcsQ0FBQztRQUN4RCxNQUFNLFlBQVksR0FBRyxRQUFRLENBQUMsQ0FBQyxDQUFDLENBQUMsUUFBUSxDQUFDLENBQUMsQ0FBQyxDQUFDLEVBQUUsQ0FBQztRQUVoRCxJQUFJLENBQUM7WUFDSCxNQUFNLElBQUksQ0FBQyxVQUFVLENBQUMsSUFBSSxDQUN4QixJQUFJLDRDQUF3QixDQUFDO2dCQUMzQixTQUFTLEVBQUUsR0FBRyxJQUFJLENBQUMsTUFBTSxDQUFDLGVBQWUsZUFBZTtnQkFDeEQsU0FBUyxFQUFFLFNBQVMsSUFBSSxDQUFDLE1BQU0sQ0FBQyxlQUFlLG1DQUFtQyxJQUFJLENBQUMsTUFBTSxDQUFDLGVBQWUsNEJBQTRCLElBQUksQ0FBQyxNQUFNLENBQUMsZUFBZSx1QkFBdUI7Z0JBQzNMLGNBQWMsRUFBRSxJQUFJO2dCQUNwQixZQUFZLEVBQUUsWUFBWTtnQkFDMUIsZ0JBQWdCLEVBQ2QseUZBQXlGO2FBQzVGLENBQUMsQ0FDSCxDQUFDO1lBQ0YsT0FBTyxDQUFDLEdBQUcsQ0FBQyx1Q0FBdUMsQ0FBQyxDQUFDO1FBQ3ZELENBQUM7UUFBQyxPQUFPLEtBQUssRUFBRSxDQUFDO1lBQ2YsT0FBTyxDQUFDLEtBQUssQ0FBQyxtQ0FBbUMsRUFBRSxLQUFLLENBQUMsQ0FBQztZQUMxRCxNQUFNLEtBQUssQ0FBQztRQUNkLENBQUM7SUFDSCxDQUFDO0lBRUQ7O09BRUc7SUFDSCxLQUFLLENBQUMsb0JBQW9CO1FBQ3hCLElBQUksQ0FBQztZQUNILE1BQU0sUUFBUSxHQUFHLE1BQU0sSUFBSSxDQUFDLFVBQVUsQ0FBQyxJQUFJLENBQ3pDLElBQUkseUNBQXFCLENBQUM7Z0JBQ3hCLGVBQWUsRUFBRSxJQUFJLENBQUMsTUFBTSxDQUFDLGVBQWU7YUFDN0MsQ0FBQyxDQUNILENBQUM7WUFFRixPQUFPLENBQUMsR0FBRyxDQUFDLDZCQUE2QixDQUFDLENBQUM7WUFDM0MsSUFBSSxRQUFRLENBQUMsWUFBWSxJQUFJLFFBQVEsQ0FBQyxZQUFZLENBQUMsTUFBTSxHQUFHLENBQUMsRUFBRSxDQUFDO2dCQUM5RCxLQUFLLE1BQU0sS0FBSyxJQUFJLFFBQVEsQ0FBQyxZQUFZLEVBQUUsQ0FBQztvQkFDMUMsT0FBTyxDQUFDLEdBQUcsQ0FBQyxZQUFZLEtBQUssQ0FBQyxTQUFTLEVBQUUsQ0FBQyxDQUFDO29CQUMzQyxPQUFPLENBQUMsR0FBRyxDQUFDLGFBQWEsS0FBSyxDQUFDLFVBQVUsRUFBRSxDQUFDLENBQUM7b0JBQzdDLE9BQU8sQ0FBQyxHQUFHLENBQUMsZ0JBQWdCLEtBQUssQ0FBQyxTQUFTLEVBQUUsQ0FBQyxDQUFDO29CQUMvQyxPQUFPLENBQUMsR0FBRyxDQUFDLGdCQUFnQixLQUFLLENBQUMsU0FBUyxFQUFFLENBQUMsQ0FBQztvQkFDL0MsT0FBTyxDQUFDLEdBQUcsQ0FBQyxZQUFZLEtBQUssQ0FBQyxVQUFVLEVBQUUsQ0FBQyxDQUFDO29CQUM1QyxPQUFPLENBQUMsR0FBRyxDQUFDLGlCQUFpQixLQUFLLENBQUMsa0JBQWtCLEVBQUUsQ0FBQyxDQUFDO2dCQUMzRCxDQUFDO1lBQ0gsQ0FBQztpQkFBTSxDQUFDO2dCQUNOLE9BQU8sQ0FBQyxHQUFHLENBQUMsaUJBQWlCLENBQUMsQ0FBQztZQUNqQyxDQUFDO1FBQ0gsQ0FBQztRQUFDLE9BQU8sS0FBSyxFQUFFLENBQUM7WUFDZixPQUFPLENBQUMsS0FBSyxDQUFDLHdCQUF3QixFQUFFLEtBQUssQ0FBQyxDQUFDO1lBQy9DLE1BQU0sS0FBSyxDQUFDO1FBQ2QsQ0FBQztJQUNILENBQUM7SUFFRDs7T0FFRztJQUNILEtBQUssQ0FBQyxzQkFBc0I7UUFDMUIsSUFBSSxDQUFDO1lBQ0gsTUFBTSxRQUFRLEdBQUcsTUFBTSxJQUFJLENBQUMsVUFBVSxDQUFDLElBQUksQ0FDekMsSUFBSSx5Q0FBcUIsQ0FBQztnQkFDeEIsZUFBZSxFQUFFLElBQUksQ0FBQyxNQUFNLENBQUMsZUFBZTthQUM3QyxDQUFDLENBQ0gsQ0FBQztZQUVGLElBQUksUUFBUSxDQUFDLFlBQVksSUFBSSxRQUFRLENBQUMsWUFBWSxDQUFDLE1BQU0sR0FBRyxDQUFDLEVBQUUsQ0FBQztnQkFDOUQsTUFBTSxVQUFVLEdBQUcsUUFBUSxDQUFDLFlBQVk7cUJBQ3JDLEdBQUcsQ0FBQyxDQUFDLENBQUMsRUFBRSxFQUFFLENBQUMsQ0FBQyxDQUFDLFNBQVMsQ0FBQztxQkFDdkIsTUFBTSxDQUFDLENBQUMsSUFBSSxFQUFrQixFQUFFLENBQUMsQ0FBQyxDQUFDLElBQUksQ0FBQyxDQUFDO2dCQUU1QyxNQUFNLElBQUksQ0FBQyxVQUFVLENBQUMsSUFBSSxDQUN4QixJQUFJLHVDQUFtQixDQUFDO29CQUN0QixVQUFVLEVBQUUsVUFBVTtpQkFDdkIsQ0FBQyxDQUNILENBQUM7Z0JBRUYsT0FBTyxDQUFDLEdBQUcsQ0FBQyxXQUFXLFVBQVUsQ0FBQyxNQUFNLFNBQVMsQ0FBQyxDQUFDO1lBQ3JELENBQUM7UUFDSCxDQUFDO1FBQUMsT0FBTyxLQUFLLEVBQUUsQ0FBQztZQUNmLE9BQU8sQ0FBQyxLQUFLLENBQUMsMEJBQTBCLEVBQUUsS0FBSyxDQUFDLENBQUM7WUFDakQsTUFBTSxLQUFLLENBQUM7UUFDZCxDQUFDO0lBQ0gsQ0FBQztJQUVEOztPQUVHO0lBQ0gsS0FBSyxDQUFDLHVCQUF1QixDQUMzQixVQUFtQjtRQUVuQixPQUFPLENBQUMsR0FBRyxDQUFDLDJDQUEyQyxDQUFDLENBQUM7UUFFekQscUNBQXFDO1FBQ3JDLElBQUksUUFBUSxHQUFHLElBQUksQ0FBQyxNQUFNLENBQUMsV0FBVyxDQUFDO1FBQ3ZDLElBQUksQ0FBQyxRQUFRLEVBQUUsQ0FBQztZQUNkLFFBQVEsR0FBRyxNQUFNLElBQUksQ0FBQyw0QkFBNEIsRUFBRSxDQUFDO1lBQ3JELE9BQU8sQ0FBQyxHQUFHLENBQUMsc0JBQXNCLFFBQVEsSUFBSSxDQUFDLENBQUM7UUFDbEQsQ0FBQztRQUVELG9DQUFvQztRQUNwQyxJQUFJLFVBQVUsSUFBSSxRQUFRLEVBQUUsQ0FBQztZQUMzQixNQUFNLElBQUksQ0FBQyxzQkFBc0IsQ0FBQyxRQUFRLEVBQUUsVUFBVSxDQUFDLENBQUM7WUFDeEQsT0FBTyxDQUFDLEdBQUcsQ0FBQyxjQUFjLFVBQVUsY0FBYyxDQUFDLENBQUM7UUFDdEQsQ0FBQztRQUVELG1CQUFtQjtRQUNuQixNQUFNLElBQUksQ0FBQyx5QkFBeUIsRUFBRSxDQUFDO1FBQ3ZDLE9BQU8sQ0FBQyxHQUFHLEVBQUUsQ0FBQztRQUVkLGdCQUFnQjtRQUNoQixNQUFNLElBQUksQ0FBQyxzQkFBc0IsQ0FBQyxRQUFRLENBQUMsQ0FBQztRQUM1QyxPQUFPLENBQUMsR0FBRyxFQUFFLENBQUM7UUFFZCx5QkFBeUI7UUFDekIsTUFBTSxJQUFJLENBQUMsZ0NBQWdDLENBQUMsUUFBUSxDQUFDLENBQUM7UUFDdEQsT0FBTyxDQUFDLEdBQUcsRUFBRSxDQUFDO1FBRWQsa0JBQWtCO1FBQ2xCLE1BQU0sSUFBSSxDQUFDLG9CQUFvQixFQUFFLENBQUM7UUFFbEMsT0FBTyxDQUFDLEdBQUcsQ0FBQywyQ0FBMkMsQ0FBQyxDQUFDO1FBQ3pELE9BQU8sRUFBRSxRQUFRLEVBQUUsQ0FBQztJQUN0QixDQUFDO0NBQ0Y7QUF0aEJELDhEQXNoQkM7QUFFRDs7R0FFRztBQUNJLEtBQUssVUFBVSx5QkFBeUIsQ0FDN0MsU0FBaUIsT0FBTyxDQUFDLEdBQUcsQ0FBQyxVQUFVLElBQUksV0FBVyxFQUN0RCxVQUFtQixFQUNuQixjQUFzQixZQUFZO0lBRWxDLE1BQU0sS0FBSyxHQUFHLElBQUkseUJBQXlCLENBQUM7UUFDMUMsTUFBTTtRQUNOLFdBQVc7S0FDWixDQUFDLENBQUM7SUFFSCxPQUFPLEtBQUssQ0FBQyx1QkFBdUIsQ0FBQyxVQUFVLENBQUMsQ0FBQztBQUNuRCxDQUFDO0FBRUQsa0JBQWUseUJBQXlCLENBQUMiLCJzb3VyY2VzQ29udGVudCI6WyIvKipcbiAqIFByb2R1Y3Rpb24gTW9uaXRvcmluZyBhbmQgQWxlcnRpbmcgU2V0dXBcbiAqIENvbmZpZ3VyZXMgQ2xvdWRXYXRjaCBkYXNoYm9hcmRzIGFuZCBhbGFybXMgZm9yIHByb2R1Y3Rpb24gUHJpc21hIG1pZ3JhdGlvblxuICogXG4gKiBSZXF1aXJlbWVudHM6IDEwLjQsIDEwLjVcbiAqL1xuXG5pbXBvcnQge1xuICBDbG91ZFdhdGNoQ2xpZW50LFxuICBQdXREYXNoYm9hcmRDb21tYW5kLFxuICBQdXRNZXRyaWNBbGFybUNvbW1hbmQsXG4gIFB1dENvbXBvc2l0ZUFsYXJtQ29tbWFuZCxcbiAgQ3JlYXRlQWxhcm1Db21tYW5kLFxuICBEZXNjcmliZUFsYXJtc0NvbW1hbmQsXG4gIERlbGV0ZUFsYXJtc0NvbW1hbmQsXG59IGZyb20gXCJAYXdzLXNkay9jbGllbnQtY2xvdWR3YXRjaFwiO1xuaW1wb3J0IHtcbiAgU05TQ2xpZW50LFxuICBDcmVhdGVUb3BpY0NvbW1hbmQsXG4gIFN1YnNjcmliZUNvbW1hbmQsXG59IGZyb20gXCJAYXdzLXNkay9jbGllbnQtc25zXCI7XG5cbmV4cG9ydCBpbnRlcmZhY2UgTW9uaXRvcmluZ0NvbmZpZyB7XG4gIHJlZ2lvbjogc3RyaW5nO1xuICBlbnZpcm9ubWVudDogc3RyaW5nO1xuICBzbnNUb3BpY0Fybj86IHN0cmluZztcbiAgZGFzaGJvYXJkTmFtZT86IHN0cmluZztcbiAgYWxhcm1OYW1lUHJlZml4Pzogc3RyaW5nO1xufVxuXG5leHBvcnQgaW50ZXJmYWNlIEFsYXJtVGhyZXNob2xkcyB7XG4gIG9wZXJhdGlvbkxhdGVuY3lNczogbnVtYmVyO1xuICBlcnJvclJhdGVUaHJlc2hvbGQ6IG51bWJlcjtcbiAgY29ubmVjdGlvblBvb2xVdGlsaXphdGlvblBlcmNlbnQ6IG51bWJlcjtcbiAgc2xvd1F1ZXJ5VGhyZXNob2xkTXM6IG51bWJlcjtcbiAgdHJhbnNhY3Rpb25GYWlsdXJlVGhyZXNob2xkOiBudW1iZXI7XG59XG5cbi8qKlxuICogRGVmYXVsdCBhbGFybSB0aHJlc2hvbGRzIGZvciBwcm9kdWN0aW9uXG4gKi9cbmV4cG9ydCBjb25zdCBERUZBVUxUX0FMQVJNX1RIUkVTSE9MRFM6IEFsYXJtVGhyZXNob2xkcyA9IHtcbiAgb3BlcmF0aW9uTGF0ZW5jeU1zOiA1MDAwLCAvLyA1IHNlY29uZHNcbiAgZXJyb3JSYXRlVGhyZXNob2xkOiAxMCwgLy8gMTAgZXJyb3JzIHBlciA1IG1pbnV0ZXNcbiAgY29ubmVjdGlvblBvb2xVdGlsaXphdGlvblBlcmNlbnQ6IDgwLCAvLyA4MCUgdXRpbGl6YXRpb25cbiAgc2xvd1F1ZXJ5VGhyZXNob2xkTXM6IDEwMDAsIC8vIDEgc2Vjb25kXG4gIHRyYW5zYWN0aW9uRmFpbHVyZVRocmVzaG9sZDogNSwgLy8gNSBmYWlsdXJlcyBwZXIgNSBtaW51dGVzXG59O1xuXG4vKipcbiAqIFByb2R1Y3Rpb24gTW9uaXRvcmluZyBTZXR1cCBTZXJ2aWNlXG4gKi9cbmV4cG9ydCBjbGFzcyBQcm9kdWN0aW9uTW9uaXRvcmluZ1NldHVwIHtcbiAgcHJpdmF0ZSBjbG91ZHdhdGNoOiBDbG91ZFdhdGNoQ2xpZW50O1xuICBwcml2YXRlIHNuczogU05TQ2xpZW50O1xuICBwcml2YXRlIGNvbmZpZzogTW9uaXRvcmluZ0NvbmZpZztcbiAgcHJpdmF0ZSB0aHJlc2hvbGRzOiBBbGFybVRocmVzaG9sZHM7XG5cbiAgY29uc3RydWN0b3IoXG4gICAgY29uZmlnOiBNb25pdG9yaW5nQ29uZmlnLFxuICAgIHRocmVzaG9sZHM6IEFsYXJtVGhyZXNob2xkcyA9IERFRkFVTFRfQUxBUk1fVEhSRVNIT0xEU1xuICApIHtcbiAgICB0aGlzLmNvbmZpZyA9IHtcbiAgICAgIGRhc2hib2FyZE5hbWU6IFwiQmVkcm9ja0hlYWx0aC1Qcm9kdWN0aW9uLU1vbml0b3JpbmdcIixcbiAgICAgIGFsYXJtTmFtZVByZWZpeDogXCJCZWRyb2NrSGVhbHRoLVByb2R1Y3Rpb25cIixcbiAgICAgIC4uLmNvbmZpZyxcbiAgICB9O1xuICAgIHRoaXMudGhyZXNob2xkcyA9IHRocmVzaG9sZHM7XG4gICAgdGhpcy5jbG91ZHdhdGNoID0gbmV3IENsb3VkV2F0Y2hDbGllbnQoeyByZWdpb246IGNvbmZpZy5yZWdpb24gfSk7XG4gICAgdGhpcy5zbnMgPSBuZXcgU05TQ2xpZW50KHsgcmVnaW9uOiBjb25maWcucmVnaW9uIH0pO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZSBTTlMgdG9waWMgZm9yIGFsYXJtIG5vdGlmaWNhdGlvbnNcbiAgICovXG4gIGFzeW5jIGNyZWF0ZUFsYXJtTm90aWZpY2F0aW9uVG9waWMoXG4gICAgdG9waWNOYW1lOiBzdHJpbmcgPSBcImJlZHJvY2toZWFsdGgtcHJvZHVjdGlvbi1hbGFybXNcIlxuICApOiBQcm9taXNlPHN0cmluZz4ge1xuICAgIHRyeSB7XG4gICAgICBjb25zdCByZXNwb25zZSA9IGF3YWl0IHRoaXMuc25zLnNlbmQoXG4gICAgICAgIG5ldyBDcmVhdGVUb3BpY0NvbW1hbmQoeyBOYW1lOiB0b3BpY05hbWUgfSlcbiAgICAgICk7XG4gICAgICByZXR1cm4gcmVzcG9uc2UuVG9waWNBcm4gfHwgXCJcIjtcbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgY29uc29sZS5lcnJvcihcIkZhaWxlZCB0byBjcmVhdGUgU05TIHRvcGljOlwiLCBlcnJvcik7XG4gICAgICB0aHJvdyBlcnJvcjtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogU3Vic2NyaWJlIGVtYWlsIHRvIGFsYXJtIG5vdGlmaWNhdGlvbnNcbiAgICovXG4gIGFzeW5jIHN1YnNjcmliZUVtYWlsVG9BbGFybXMoXG4gICAgdG9waWNBcm46IHN0cmluZyxcbiAgICBlbWFpbDogc3RyaW5nXG4gICk6IFByb21pc2U8dm9pZD4ge1xuICAgIHRyeSB7XG4gICAgICBhd2FpdCB0aGlzLnNucy5zZW5kKFxuICAgICAgICBuZXcgU3Vic2NyaWJlQ29tbWFuZCh7XG4gICAgICAgICAgVG9waWNBcm46IHRvcGljQXJuLFxuICAgICAgICAgIFByb3RvY29sOiBcImVtYWlsXCIsXG4gICAgICAgICAgRW5kcG9pbnQ6IGVtYWlsLFxuICAgICAgICB9KVxuICAgICAgKTtcbiAgICAgIGNvbnNvbGUubG9nKGBTdWJzY3JpYmVkICR7ZW1haWx9IHRvIGFsYXJtIG5vdGlmaWNhdGlvbnNgKTtcbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgY29uc29sZS5lcnJvcihcIkZhaWxlZCB0byBzdWJzY3JpYmUgZW1haWw6XCIsIGVycm9yKTtcbiAgICAgIHRocm93IGVycm9yO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGUgcHJvZHVjdGlvbiBtb25pdG9yaW5nIGRhc2hib2FyZFxuICAgKi9cbiAgYXN5bmMgY3JlYXRlUHJvZHVjdGlvbkRhc2hib2FyZCgpOiBQcm9taXNlPHZvaWQ+IHtcbiAgICBjb25zdCBkYXNoYm9hcmRCb2R5ID0ge1xuICAgICAgd2lkZ2V0czogW1xuICAgICAgICAvLyBEYXRhYmFzZSBQZXJmb3JtYW5jZSBTZWN0aW9uXG4gICAgICAgIHtcbiAgICAgICAgICB0eXBlOiBcIm1ldHJpY1wiLFxuICAgICAgICAgIHByb3BlcnRpZXM6IHtcbiAgICAgICAgICAgIG1ldHJpY3M6IFtcbiAgICAgICAgICAgICAgW1xuICAgICAgICAgICAgICAgIFwiQmVkcm9ja0hlYWx0aC9EYXRhYmFzZVwiLFxuICAgICAgICAgICAgICAgIFwiT3BlcmF0aW9uRHVyYXRpb25cIixcbiAgICAgICAgICAgICAgICB7IHN0YXQ6IFwiQXZlcmFnZVwiIH0sXG4gICAgICAgICAgICAgIF0sXG4gICAgICAgICAgICAgIFtcIi4uLlwiLCB7IHN0YXQ6IFwicDk5XCIgfV0sXG4gICAgICAgICAgICAgIFtcIi4uLlwiLCB7IHN0YXQ6IFwiTWF4aW11bVwiIH1dLFxuICAgICAgICAgICAgXSxcbiAgICAgICAgICAgIHBlcmlvZDogNjAsXG4gICAgICAgICAgICBzdGF0OiBcIkF2ZXJhZ2VcIixcbiAgICAgICAgICAgIHJlZ2lvbjogdGhpcy5jb25maWcucmVnaW9uLFxuICAgICAgICAgICAgdGl0bGU6IFwiRGF0YWJhc2UgT3BlcmF0aW9uIER1cmF0aW9uIChtcylcIixcbiAgICAgICAgICAgIHlBeGlzOiB7IGxlZnQ6IHsgbWluOiAwIH0gfSxcbiAgICAgICAgICB9LFxuICAgICAgICB9LFxuXG4gICAgICAgIC8vIEVycm9yIFJhdGUgU2VjdGlvblxuICAgICAgICB7XG4gICAgICAgICAgdHlwZTogXCJtZXRyaWNcIixcbiAgICAgICAgICBwcm9wZXJ0aWVzOiB7XG4gICAgICAgICAgICBtZXRyaWNzOiBbXG4gICAgICAgICAgICAgIFtcbiAgICAgICAgICAgICAgICBcIkJlZHJvY2tIZWFsdGgvRGF0YWJhc2VcIixcbiAgICAgICAgICAgICAgICBcIk9wZXJhdGlvbkNvdW50XCIsXG4gICAgICAgICAgICAgICAgeyBkaW1lbnNpb25zOiB7IFN0YXR1czogXCJGYWlsdXJlXCIgfSB9LFxuICAgICAgICAgICAgICBdLFxuICAgICAgICAgICAgICBbXG4gICAgICAgICAgICAgICAgXCJCZWRyb2NrSGVhbHRoL0Vycm9yc1wiLFxuICAgICAgICAgICAgICAgIFwiRXJyb3JDb3VudFwiLFxuICAgICAgICAgICAgICAgIHsgc3RhdDogXCJTdW1cIiB9LFxuICAgICAgICAgICAgICBdLFxuICAgICAgICAgICAgXSxcbiAgICAgICAgICAgIHBlcmlvZDogMzAwLFxuICAgICAgICAgICAgc3RhdDogXCJTdW1cIixcbiAgICAgICAgICAgIHJlZ2lvbjogdGhpcy5jb25maWcucmVnaW9uLFxuICAgICAgICAgICAgdGl0bGU6IFwiRXJyb3IgUmF0ZSAoNS1taW51dGUgd2luZG93KVwiLFxuICAgICAgICAgIH0sXG4gICAgICAgIH0sXG5cbiAgICAgICAgLy8gUXVlcnkgUGVyZm9ybWFuY2UgU2VjdGlvblxuICAgICAgICB7XG4gICAgICAgICAgdHlwZTogXCJtZXRyaWNcIixcbiAgICAgICAgICBwcm9wZXJ0aWVzOiB7XG4gICAgICAgICAgICBtZXRyaWNzOiBbXG4gICAgICAgICAgICAgIFtcIkJlZHJvY2tIZWFsdGgvUXVlcnlcIiwgXCJRdWVyeUR1cmF0aW9uXCIsIHsgc3RhdDogXCJBdmVyYWdlXCIgfV0sXG4gICAgICAgICAgICAgIFtcIi4uLlwiLCB7IHN0YXQ6IFwicDk1XCIgfV0sXG4gICAgICAgICAgICAgIFtcIi4uLlwiLCB7IHN0YXQ6IFwicDk5XCIgfV0sXG4gICAgICAgICAgICBdLFxuICAgICAgICAgICAgcGVyaW9kOiA2MCxcbiAgICAgICAgICAgIHN0YXQ6IFwiQXZlcmFnZVwiLFxuICAgICAgICAgICAgcmVnaW9uOiB0aGlzLmNvbmZpZy5yZWdpb24sXG4gICAgICAgICAgICB0aXRsZTogXCJRdWVyeSBEdXJhdGlvbiBQZXJjZW50aWxlcyAobXMpXCIsXG4gICAgICAgICAgfSxcbiAgICAgICAgfSxcblxuICAgICAgICAvLyBDb25uZWN0aW9uIFBvb2wgU2VjdGlvblxuICAgICAgICB7XG4gICAgICAgICAgdHlwZTogXCJtZXRyaWNcIixcbiAgICAgICAgICBwcm9wZXJ0aWVzOiB7XG4gICAgICAgICAgICBtZXRyaWNzOiBbXG4gICAgICAgICAgICAgIFtcbiAgICAgICAgICAgICAgICBcIkJlZHJvY2tIZWFsdGgvQ29ubmVjdGlvblBvb2xcIixcbiAgICAgICAgICAgICAgICBcIkFjdGl2ZUNvbm5lY3Rpb25zXCIsXG4gICAgICAgICAgICAgIF0sXG4gICAgICAgICAgICAgIFtcIi4uLlwiLCBcIklkbGVDb25uZWN0aW9uc1wiXSxcbiAgICAgICAgICAgICAgW1wiLi4uXCIsIFwiUG9vbFV0aWxpemF0aW9uXCJdLFxuICAgICAgICAgICAgXSxcbiAgICAgICAgICAgIHBlcmlvZDogNjAsXG4gICAgICAgICAgICBzdGF0OiBcIkF2ZXJhZ2VcIixcbiAgICAgICAgICAgIHJlZ2lvbjogdGhpcy5jb25maWcucmVnaW9uLFxuICAgICAgICAgICAgdGl0bGU6IFwiQ29ubmVjdGlvbiBQb29sIFN0YXR1c1wiLFxuICAgICAgICAgIH0sXG4gICAgICAgIH0sXG5cbiAgICAgICAgLy8gQVBJIFJlcXVlc3QgUmF0ZSBTZWN0aW9uXG4gICAgICAgIHtcbiAgICAgICAgICB0eXBlOiBcIm1ldHJpY1wiLFxuICAgICAgICAgIHByb3BlcnRpZXM6IHtcbiAgICAgICAgICAgIG1ldHJpY3M6IFtcbiAgICAgICAgICAgICAgW1xuICAgICAgICAgICAgICAgIFwiQmVkcm9ja0hlYWx0aC9BUElcIixcbiAgICAgICAgICAgICAgICBcIlJlcXVlc3RDb3VudFwiLFxuICAgICAgICAgICAgICAgIHsgc3RhdDogXCJTdW1cIiB9LFxuICAgICAgICAgICAgICBdLFxuICAgICAgICAgICAgXSxcbiAgICAgICAgICAgIHBlcmlvZDogNjAsXG4gICAgICAgICAgICBzdGF0OiBcIlN1bVwiLFxuICAgICAgICAgICAgcmVnaW9uOiB0aGlzLmNvbmZpZy5yZWdpb24sXG4gICAgICAgICAgICB0aXRsZTogXCJBUEkgUmVxdWVzdCBSYXRlIChyZXF1ZXN0cy9taW51dGUpXCIsXG4gICAgICAgICAgfSxcbiAgICAgICAgfSxcblxuICAgICAgICAvLyBBUEkgUmVzcG9uc2UgVGltZSBTZWN0aW9uXG4gICAgICAgIHtcbiAgICAgICAgICB0eXBlOiBcIm1ldHJpY1wiLFxuICAgICAgICAgIHByb3BlcnRpZXM6IHtcbiAgICAgICAgICAgIG1ldHJpY3M6IFtcbiAgICAgICAgICAgICAgW1xuICAgICAgICAgICAgICAgIFwiQmVkcm9ja0hlYWx0aC9BUElcIixcbiAgICAgICAgICAgICAgICBcIlJlcXVlc3REdXJhdGlvblwiLFxuICAgICAgICAgICAgICAgIHsgc3RhdDogXCJBdmVyYWdlXCIgfSxcbiAgICAgICAgICAgICAgXSxcbiAgICAgICAgICAgICAgW1wiLi4uXCIsIHsgc3RhdDogXCJwOTlcIiB9XSxcbiAgICAgICAgICAgIF0sXG4gICAgICAgICAgICBwZXJpb2Q6IDYwLFxuICAgICAgICAgICAgc3RhdDogXCJBdmVyYWdlXCIsXG4gICAgICAgICAgICByZWdpb246IHRoaXMuY29uZmlnLnJlZ2lvbixcbiAgICAgICAgICAgIHRpdGxlOiBcIkFQSSBSZXNwb25zZSBUaW1lIChtcylcIixcbiAgICAgICAgICB9LFxuICAgICAgICB9LFxuXG4gICAgICAgIC8vIERhdGEgVHJhbnNmb3JtYXRpb24gU2VjdGlvblxuICAgICAgICB7XG4gICAgICAgICAgdHlwZTogXCJtZXRyaWNcIixcbiAgICAgICAgICBwcm9wZXJ0aWVzOiB7XG4gICAgICAgICAgICBtZXRyaWNzOiBbXG4gICAgICAgICAgICAgIFtcbiAgICAgICAgICAgICAgICBcIkJlZHJvY2tIZWFsdGgvVHJhbnNmb3JtYXRpb25cIixcbiAgICAgICAgICAgICAgICBcIlRyYW5zZm9ybWF0aW9uRHVyYXRpb25cIixcbiAgICAgICAgICAgICAgICB7IHN0YXQ6IFwiQXZlcmFnZVwiIH0sXG4gICAgICAgICAgICAgIF0sXG4gICAgICAgICAgICAgIFtcbiAgICAgICAgICAgICAgICBcIkJlZHJvY2tIZWFsdGgvVHJhbnNmb3JtYXRpb25cIixcbiAgICAgICAgICAgICAgICBcIlJlY29yZHNUcmFuc2Zvcm1lZFwiLFxuICAgICAgICAgICAgICAgIHsgc3RhdDogXCJTdW1cIiB9LFxuICAgICAgICAgICAgICBdLFxuICAgICAgICAgICAgXSxcbiAgICAgICAgICAgIHBlcmlvZDogNjAsXG4gICAgICAgICAgICBzdGF0OiBcIkF2ZXJhZ2VcIixcbiAgICAgICAgICAgIHJlZ2lvbjogdGhpcy5jb25maWcucmVnaW9uLFxuICAgICAgICAgICAgdGl0bGU6IFwiRGF0YSBUcmFuc2Zvcm1hdGlvbiBQZXJmb3JtYW5jZVwiLFxuICAgICAgICAgIH0sXG4gICAgICAgIH0sXG5cbiAgICAgICAgLy8gVHJhbnNhY3Rpb24gU3VjY2VzcyBSYXRlIFNlY3Rpb25cbiAgICAgICAge1xuICAgICAgICAgIHR5cGU6IFwibWV0cmljXCIsXG4gICAgICAgICAgcHJvcGVydGllczoge1xuICAgICAgICAgICAgbWV0cmljczogW1xuICAgICAgICAgICAgICBbXG4gICAgICAgICAgICAgICAgXCJCZWRyb2NrSGVhbHRoL0RhdGFiYXNlXCIsXG4gICAgICAgICAgICAgICAgXCJPcGVyYXRpb25Db3VudFwiLFxuICAgICAgICAgICAgICAgIHsgZGltZW5zaW9uczogeyBTdGF0dXM6IFwiU3VjY2Vzc1wiIH0gfSxcbiAgICAgICAgICAgICAgXSxcbiAgICAgICAgICAgICAgW1xuICAgICAgICAgICAgICAgIFwiQmVkcm9ja0hlYWx0aC9EYXRhYmFzZVwiLFxuICAgICAgICAgICAgICAgIFwiT3BlcmF0aW9uQ291bnRcIixcbiAgICAgICAgICAgICAgICB7IGRpbWVuc2lvbnM6IHsgU3RhdHVzOiBcIkZhaWx1cmVcIiB9IH0sXG4gICAgICAgICAgICAgIF0sXG4gICAgICAgICAgICBdLFxuICAgICAgICAgICAgcGVyaW9kOiAzMDAsXG4gICAgICAgICAgICBzdGF0OiBcIlN1bVwiLFxuICAgICAgICAgICAgcmVnaW9uOiB0aGlzLmNvbmZpZy5yZWdpb24sXG4gICAgICAgICAgICB0aXRsZTogXCJUcmFuc2FjdGlvbiBTdWNjZXNzL0ZhaWx1cmUgQ291bnRcIixcbiAgICAgICAgICB9LFxuICAgICAgICB9LFxuXG4gICAgICAgIC8vIERhdGEgVmFsaWRhdGlvbiBTZWN0aW9uXG4gICAgICAgIHtcbiAgICAgICAgICB0eXBlOiBcIm1ldHJpY1wiLFxuICAgICAgICAgIHByb3BlcnRpZXM6IHtcbiAgICAgICAgICAgIG1ldHJpY3M6IFtcbiAgICAgICAgICAgICAgW1xuICAgICAgICAgICAgICAgIFwiQmVkcm9ja0hlYWx0aC9EYXRhVmFsaWRhdGlvblwiLFxuICAgICAgICAgICAgICAgIFwiVmFsaWRhdGlvblN1Y2Nlc3NSYXRlXCIsXG4gICAgICAgICAgICAgIF0sXG4gICAgICAgICAgICBdLFxuICAgICAgICAgICAgcGVyaW9kOiAzMDAsXG4gICAgICAgICAgICBzdGF0OiBcIkF2ZXJhZ2VcIixcbiAgICAgICAgICAgIHJlZ2lvbjogdGhpcy5jb25maWcucmVnaW9uLFxuICAgICAgICAgICAgdGl0bGU6IFwiRGF0YSBWYWxpZGF0aW9uIFN1Y2Nlc3MgUmF0ZSAoJSlcIixcbiAgICAgICAgICAgIHlBeGlzOiB7IGxlZnQ6IHsgbWluOiAwLCBtYXg6IDEwMCB9IH0sXG4gICAgICAgICAgfSxcbiAgICAgICAgfSxcblxuICAgICAgICAvLyBNaWdyYXRpb24gUHJvZ3Jlc3MgU2VjdGlvblxuICAgICAgICB7XG4gICAgICAgICAgdHlwZTogXCJtZXRyaWNcIixcbiAgICAgICAgICBwcm9wZXJ0aWVzOiB7XG4gICAgICAgICAgICBtZXRyaWNzOiBbXG4gICAgICAgICAgICAgIFtcbiAgICAgICAgICAgICAgICBcIkJlZHJvY2tIZWFsdGgvTWlncmF0aW9uXCIsXG4gICAgICAgICAgICAgICAgXCJQcm9ncmVzc1BlcmNlbnRhZ2VcIixcbiAgICAgICAgICAgICAgXSxcbiAgICAgICAgICAgIF0sXG4gICAgICAgICAgICBwZXJpb2Q6IDYwLFxuICAgICAgICAgICAgc3RhdDogXCJBdmVyYWdlXCIsXG4gICAgICAgICAgICByZWdpb246IHRoaXMuY29uZmlnLnJlZ2lvbixcbiAgICAgICAgICAgIHRpdGxlOiBcIk1pZ3JhdGlvbiBQcm9ncmVzcyAoJSlcIixcbiAgICAgICAgICAgIHlBeGlzOiB7IGxlZnQ6IHsgbWluOiAwLCBtYXg6IDEwMCB9IH0sXG4gICAgICAgICAgfSxcbiAgICAgICAgfSxcbiAgICAgIF0sXG4gICAgfTtcblxuICAgIHRyeSB7XG4gICAgICBhd2FpdCB0aGlzLmNsb3Vkd2F0Y2guc2VuZChcbiAgICAgICAgbmV3IFB1dERhc2hib2FyZENvbW1hbmQoe1xuICAgICAgICAgIERhc2hib2FyZE5hbWU6IHRoaXMuY29uZmlnLmRhc2hib2FyZE5hbWUsXG4gICAgICAgICAgRGFzaGJvYXJkQm9keTogSlNPTi5zdHJpbmdpZnkoZGFzaGJvYXJkQm9keSksXG4gICAgICAgIH0pXG4gICAgICApO1xuICAgICAgY29uc29sZS5sb2coXG4gICAgICAgIGBDcmVhdGVkIGRhc2hib2FyZDogJHt0aGlzLmNvbmZpZy5kYXNoYm9hcmROYW1lfWBcbiAgICAgICk7XG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIGNvbnNvbGUuZXJyb3IoXCJGYWlsZWQgdG8gY3JlYXRlIGRhc2hib2FyZDpcIiwgZXJyb3IpO1xuICAgICAgdGhyb3cgZXJyb3I7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZSBjcml0aWNhbCBhbGFybXMgZm9yIHByb2R1Y3Rpb25cbiAgICovXG4gIGFzeW5jIGNyZWF0ZVByb2R1Y3Rpb25BbGFybXMoc25zVG9waWNBcm4/OiBzdHJpbmcpOiBQcm9taXNlPHZvaWQ+IHtcbiAgICBjb25zdCB0b3BpY0FybiA9IHNuc1RvcGljQXJuIHx8IHRoaXMuY29uZmlnLnNuc1RvcGljQXJuO1xuICAgIGNvbnN0IGFsYXJtQWN0aW9ucyA9IHRvcGljQXJuID8gW3RvcGljQXJuXSA6IFtdO1xuXG4gICAgY29uc3QgYWxhcm1zID0gW1xuICAgICAgLy8gSGlnaCBEYXRhYmFzZSBPcGVyYXRpb24gTGF0ZW5jeVxuICAgICAge1xuICAgICAgICBBbGFybU5hbWU6IGAke3RoaXMuY29uZmlnLmFsYXJtTmFtZVByZWZpeH0tSGlnaE9wZXJhdGlvbkxhdGVuY3lgLFxuICAgICAgICBNZXRyaWNOYW1lOiBcIk9wZXJhdGlvbkR1cmF0aW9uXCIsXG4gICAgICAgIE5hbWVzcGFjZTogXCJCZWRyb2NrSGVhbHRoL0RhdGFiYXNlXCIsXG4gICAgICAgIFN0YXRpc3RpYzogXCJBdmVyYWdlXCIsXG4gICAgICAgIFBlcmlvZDogMzAwLFxuICAgICAgICBFdmFsdWF0aW9uUGVyaW9kczogMixcbiAgICAgICAgVGhyZXNob2xkOiB0aGlzLnRocmVzaG9sZHMub3BlcmF0aW9uTGF0ZW5jeU1zLFxuICAgICAgICBDb21wYXJpc29uT3BlcmF0b3I6IFwiR3JlYXRlclRoYW5UaHJlc2hvbGRcIiBhcyBjb25zdCxcbiAgICAgICAgQWxhcm1EZXNjcmlwdGlvbjpcbiAgICAgICAgICBcIkFsZXJ0IHdoZW4gYXZlcmFnZSBkYXRhYmFzZSBvcGVyYXRpb24gZHVyYXRpb24gZXhjZWVkcyB0aHJlc2hvbGRcIixcbiAgICAgICAgQWxhcm1BY3Rpb25zOiBhbGFybUFjdGlvbnMsXG4gICAgICAgIFRyZWF0TWlzc2luZ0RhdGE6IFwibm90QnJlYWNoaW5nXCIsXG4gICAgICB9LFxuXG4gICAgICAvLyBIaWdoIEVycm9yIFJhdGVcbiAgICAgIHtcbiAgICAgICAgQWxhcm1OYW1lOiBgJHt0aGlzLmNvbmZpZy5hbGFybU5hbWVQcmVmaXh9LUhpZ2hFcnJvclJhdGVgLFxuICAgICAgICBNZXRyaWNOYW1lOiBcIkVycm9yQ291bnRcIixcbiAgICAgICAgTmFtZXNwYWNlOiBcIkJlZHJvY2tIZWFsdGgvRXJyb3JzXCIsXG4gICAgICAgIFN0YXRpc3RpYzogXCJTdW1cIixcbiAgICAgICAgUGVyaW9kOiAzMDAsXG4gICAgICAgIEV2YWx1YXRpb25QZXJpb2RzOiAxLFxuICAgICAgICBUaHJlc2hvbGQ6IHRoaXMudGhyZXNob2xkcy5lcnJvclJhdGVUaHJlc2hvbGQsXG4gICAgICAgIENvbXBhcmlzb25PcGVyYXRvcjogXCJHcmVhdGVyVGhhblRocmVzaG9sZFwiIGFzIGNvbnN0LFxuICAgICAgICBBbGFybURlc2NyaXB0aW9uOiBcIkFsZXJ0IHdoZW4gZXJyb3IgcmF0ZSBleGNlZWRzIHRocmVzaG9sZFwiLFxuICAgICAgICBBbGFybUFjdGlvbnM6IGFsYXJtQWN0aW9ucyxcbiAgICAgICAgVHJlYXRNaXNzaW5nRGF0YTogXCJub3RCcmVhY2hpbmdcIixcbiAgICAgIH0sXG5cbiAgICAgIC8vIEhpZ2ggQ29ubmVjdGlvbiBQb29sIFV0aWxpemF0aW9uXG4gICAgICB7XG4gICAgICAgIEFsYXJtTmFtZTogYCR7dGhpcy5jb25maWcuYWxhcm1OYW1lUHJlZml4fS1IaWdoUG9vbFV0aWxpemF0aW9uYCxcbiAgICAgICAgTWV0cmljTmFtZTogXCJQb29sVXRpbGl6YXRpb25cIixcbiAgICAgICAgTmFtZXNwYWNlOiBcIkJlZHJvY2tIZWFsdGgvQ29ubmVjdGlvblBvb2xcIixcbiAgICAgICAgU3RhdGlzdGljOiBcIkF2ZXJhZ2VcIixcbiAgICAgICAgUGVyaW9kOiAzMDAsXG4gICAgICAgIEV2YWx1YXRpb25QZXJpb2RzOiAyLFxuICAgICAgICBUaHJlc2hvbGQ6IHRoaXMudGhyZXNob2xkcy5jb25uZWN0aW9uUG9vbFV0aWxpemF0aW9uUGVyY2VudCxcbiAgICAgICAgQ29tcGFyaXNvbk9wZXJhdG9yOiBcIkdyZWF0ZXJUaGFuVGhyZXNob2xkXCIgYXMgY29uc3QsXG4gICAgICAgIEFsYXJtRGVzY3JpcHRpb246XG4gICAgICAgICAgXCJBbGVydCB3aGVuIGNvbm5lY3Rpb24gcG9vbCB1dGlsaXphdGlvbiBleGNlZWRzIHRocmVzaG9sZFwiLFxuICAgICAgICBBbGFybUFjdGlvbnM6IGFsYXJtQWN0aW9ucyxcbiAgICAgICAgVHJlYXRNaXNzaW5nRGF0YTogXCJub3RCcmVhY2hpbmdcIixcbiAgICAgIH0sXG5cbiAgICAgIC8vIFNsb3cgUXVlcnkgRGV0ZWN0aW9uXG4gICAgICB7XG4gICAgICAgIEFsYXJtTmFtZTogYCR7dGhpcy5jb25maWcuYWxhcm1OYW1lUHJlZml4fS1TbG93UXVlcnlEZXRlY3RlZGAsXG4gICAgICAgIE1ldHJpY05hbWU6IFwiUXVlcnlEdXJhdGlvblwiLFxuICAgICAgICBOYW1lc3BhY2U6IFwiQmVkcm9ja0hlYWx0aC9RdWVyeVwiLFxuICAgICAgICBTdGF0aXN0aWM6IFwiTWF4aW11bVwiLFxuICAgICAgICBQZXJpb2Q6IDMwMCxcbiAgICAgICAgRXZhbHVhdGlvblBlcmlvZHM6IDEsXG4gICAgICAgIFRocmVzaG9sZDogdGhpcy50aHJlc2hvbGRzLnNsb3dRdWVyeVRocmVzaG9sZE1zLFxuICAgICAgICBDb21wYXJpc29uT3BlcmF0b3I6IFwiR3JlYXRlclRoYW5UaHJlc2hvbGRcIiBhcyBjb25zdCxcbiAgICAgICAgQWxhcm1EZXNjcmlwdGlvbjogXCJBbGVydCB3aGVuIHNsb3cgcXVlcmllcyBhcmUgZGV0ZWN0ZWRcIixcbiAgICAgICAgQWxhcm1BY3Rpb25zOiBhbGFybUFjdGlvbnMsXG4gICAgICAgIFRyZWF0TWlzc2luZ0RhdGE6IFwibm90QnJlYWNoaW5nXCIsXG4gICAgICB9LFxuXG4gICAgICAvLyBIaWdoIFRyYW5zYWN0aW9uIEZhaWx1cmUgUmF0ZVxuICAgICAge1xuICAgICAgICBBbGFybU5hbWU6IGAke3RoaXMuY29uZmlnLmFsYXJtTmFtZVByZWZpeH0tSGlnaFRyYW5zYWN0aW9uRmFpbHVyZXNgLFxuICAgICAgICBNZXRyaWNOYW1lOiBcIk9wZXJhdGlvbkNvdW50XCIsXG4gICAgICAgIE5hbWVzcGFjZTogXCJCZWRyb2NrSGVhbHRoL0RhdGFiYXNlXCIsXG4gICAgICAgIFN0YXRpc3RpYzogXCJTdW1cIixcbiAgICAgICAgUGVyaW9kOiAzMDAsXG4gICAgICAgIEV2YWx1YXRpb25QZXJpb2RzOiAxLFxuICAgICAgICBUaHJlc2hvbGQ6IHRoaXMudGhyZXNob2xkcy50cmFuc2FjdGlvbkZhaWx1cmVUaHJlc2hvbGQsXG4gICAgICAgIENvbXBhcmlzb25PcGVyYXRvcjogXCJHcmVhdGVyVGhhblRocmVzaG9sZFwiIGFzIGNvbnN0LFxuICAgICAgICBEaW1lbnNpb25zOiBbeyBOYW1lOiBcIlN0YXR1c1wiLCBWYWx1ZTogXCJGYWlsdXJlXCIgfV0sXG4gICAgICAgIEFsYXJtRGVzY3JpcHRpb246IFwiQWxlcnQgd2hlbiB0cmFuc2FjdGlvbiBmYWlsdXJlIHJhdGUgZXhjZWVkcyB0aHJlc2hvbGRcIixcbiAgICAgICAgQWxhcm1BY3Rpb25zOiBhbGFybUFjdGlvbnMsXG4gICAgICAgIFRyZWF0TWlzc2luZ0RhdGE6IFwibm90QnJlYWNoaW5nXCIsXG4gICAgICB9LFxuXG4gICAgICAvLyBBUEkgRXJyb3IgUmF0ZVxuICAgICAge1xuICAgICAgICBBbGFybU5hbWU6IGAke3RoaXMuY29uZmlnLmFsYXJtTmFtZVByZWZpeH0tSGlnaEFQSUVycm9yUmF0ZWAsXG4gICAgICAgIE1ldHJpY05hbWU6IFwiUmVxdWVzdENvdW50XCIsXG4gICAgICAgIE5hbWVzcGFjZTogXCJCZWRyb2NrSGVhbHRoL0FQSVwiLFxuICAgICAgICBTdGF0aXN0aWM6IFwiU3VtXCIsXG4gICAgICAgIFBlcmlvZDogMzAwLFxuICAgICAgICBFdmFsdWF0aW9uUGVyaW9kczogMSxcbiAgICAgICAgVGhyZXNob2xkOiAyMCxcbiAgICAgICAgQ29tcGFyaXNvbk9wZXJhdG9yOiBcIkdyZWF0ZXJUaGFuVGhyZXNob2xkXCIgYXMgY29uc3QsXG4gICAgICAgIERpbWVuc2lvbnM6IFt7IE5hbWU6IFwiU3RhdHVzQ29kZVwiLCBWYWx1ZTogXCI1eHhcIiB9XSxcbiAgICAgICAgQWxhcm1EZXNjcmlwdGlvbjogXCJBbGVydCB3aGVuIEFQSSBlcnJvciByYXRlIGV4Y2VlZHMgdGhyZXNob2xkXCIsXG4gICAgICAgIEFsYXJtQWN0aW9uczogYWxhcm1BY3Rpb25zLFxuICAgICAgICBUcmVhdE1pc3NpbmdEYXRhOiBcIm5vdEJyZWFjaGluZ1wiLFxuICAgICAgfSxcblxuICAgICAgLy8gRGF0YSBWYWxpZGF0aW9uIEZhaWx1cmVzXG4gICAgICB7XG4gICAgICAgIEFsYXJtTmFtZTogYCR7dGhpcy5jb25maWcuYWxhcm1OYW1lUHJlZml4fS1EYXRhVmFsaWRhdGlvbkZhaWx1cmVzYCxcbiAgICAgICAgTWV0cmljTmFtZTogXCJSZWNvcmRzSW52YWxpZFwiLFxuICAgICAgICBOYW1lc3BhY2U6IFwiQmVkcm9ja0hlYWx0aC9EYXRhVmFsaWRhdGlvblwiLFxuICAgICAgICBTdGF0aXN0aWM6IFwiU3VtXCIsXG4gICAgICAgIFBlcmlvZDogMzAwLFxuICAgICAgICBFdmFsdWF0aW9uUGVyaW9kczogMSxcbiAgICAgICAgVGhyZXNob2xkOiAxMCxcbiAgICAgICAgQ29tcGFyaXNvbk9wZXJhdG9yOiBcIkdyZWF0ZXJUaGFuVGhyZXNob2xkXCIgYXMgY29uc3QsXG4gICAgICAgIEFsYXJtRGVzY3JpcHRpb246IFwiQWxlcnQgd2hlbiBkYXRhIHZhbGlkYXRpb24gZmFpbHVyZXMgZXhjZWVkIHRocmVzaG9sZFwiLFxuICAgICAgICBBbGFybUFjdGlvbnM6IGFsYXJtQWN0aW9ucyxcbiAgICAgICAgVHJlYXRNaXNzaW5nRGF0YTogXCJub3RCcmVhY2hpbmdcIixcbiAgICAgIH0sXG4gICAgXTtcblxuICAgIGZvciAoY29uc3QgYWxhcm0gb2YgYWxhcm1zKSB7XG4gICAgICB0cnkge1xuICAgICAgICBhd2FpdCB0aGlzLmNsb3Vkd2F0Y2guc2VuZChuZXcgUHV0TWV0cmljQWxhcm1Db21tYW5kKGFsYXJtKSk7XG4gICAgICAgIGNvbnNvbGUubG9nKGBDcmVhdGVkIGFsYXJtOiAke2FsYXJtLkFsYXJtTmFtZX1gKTtcbiAgICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICAgIGNvbnNvbGUuZXJyb3IoYEZhaWxlZCB0byBjcmVhdGUgYWxhcm0gJHthbGFybS5BbGFybU5hbWV9OmAsIGVycm9yKTtcbiAgICAgICAgdGhyb3cgZXJyb3I7XG4gICAgICB9XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZSBjb21wb3NpdGUgYWxhcm0gZm9yIG92ZXJhbGwgc3lzdGVtIGhlYWx0aFxuICAgKi9cbiAgYXN5bmMgY3JlYXRlU3lzdGVtSGVhbHRoQ29tcG9zaXRlQWxhcm0oc25zVG9waWNBcm4/OiBzdHJpbmcpOiBQcm9taXNlPHZvaWQ+IHtcbiAgICBjb25zdCB0b3BpY0FybiA9IHNuc1RvcGljQXJuIHx8IHRoaXMuY29uZmlnLnNuc1RvcGljQXJuO1xuICAgIGNvbnN0IGFsYXJtQWN0aW9ucyA9IHRvcGljQXJuID8gW3RvcGljQXJuXSA6IFtdO1xuXG4gICAgdHJ5IHtcbiAgICAgIGF3YWl0IHRoaXMuY2xvdWR3YXRjaC5zZW5kKFxuICAgICAgICBuZXcgUHV0Q29tcG9zaXRlQWxhcm1Db21tYW5kKHtcbiAgICAgICAgICBBbGFybU5hbWU6IGAke3RoaXMuY29uZmlnLmFsYXJtTmFtZVByZWZpeH0tU3lzdGVtSGVhbHRoYCxcbiAgICAgICAgICBBbGFybVJ1bGU6IGBBTEFSTSgke3RoaXMuY29uZmlnLmFsYXJtTmFtZVByZWZpeH0tSGlnaE9wZXJhdGlvbkxhdGVuY3kpIE9SIEFMQVJNKCR7dGhpcy5jb25maWcuYWxhcm1OYW1lUHJlZml4fS1IaWdoRXJyb3JSYXRlKSBPUiBBTEFSTSgke3RoaXMuY29uZmlnLmFsYXJtTmFtZVByZWZpeH0tSGlnaFBvb2xVdGlsaXphdGlvbilgLFxuICAgICAgICAgIEFjdGlvbnNFbmFibGVkOiB0cnVlLFxuICAgICAgICAgIEFsYXJtQWN0aW9uczogYWxhcm1BY3Rpb25zLFxuICAgICAgICAgIEFsYXJtRGVzY3JpcHRpb246XG4gICAgICAgICAgICBcIkNvbXBvc2l0ZSBhbGFybSBmb3Igb3ZlcmFsbCBzeXN0ZW0gaGVhbHRoIC0gdHJpZ2dlcnMgaWYgYW55IGNyaXRpY2FsIGFsYXJtIGlzIHRyaWdnZXJlZFwiLFxuICAgICAgICB9KVxuICAgICAgKTtcbiAgICAgIGNvbnNvbGUubG9nKFwiQ3JlYXRlZCBjb21wb3NpdGUgc3lzdGVtIGhlYWx0aCBhbGFybVwiKTtcbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgY29uc29sZS5lcnJvcihcIkZhaWxlZCB0byBjcmVhdGUgY29tcG9zaXRlIGFsYXJtOlwiLCBlcnJvcik7XG4gICAgICB0aHJvdyBlcnJvcjtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogTGlzdCBhbGwgcHJvZHVjdGlvbiBhbGFybXNcbiAgICovXG4gIGFzeW5jIGxpc3RQcm9kdWN0aW9uQWxhcm1zKCk6IFByb21pc2U8dm9pZD4ge1xuICAgIHRyeSB7XG4gICAgICBjb25zdCByZXNwb25zZSA9IGF3YWl0IHRoaXMuY2xvdWR3YXRjaC5zZW5kKFxuICAgICAgICBuZXcgRGVzY3JpYmVBbGFybXNDb21tYW5kKHtcbiAgICAgICAgICBBbGFybU5hbWVQcmVmaXg6IHRoaXMuY29uZmlnLmFsYXJtTmFtZVByZWZpeCxcbiAgICAgICAgfSlcbiAgICAgICk7XG5cbiAgICAgIGNvbnNvbGUubG9nKFwiXFxuPT09IFByb2R1Y3Rpb24gQWxhcm1zID09PVwiKTtcbiAgICAgIGlmIChyZXNwb25zZS5NZXRyaWNBbGFybXMgJiYgcmVzcG9uc2UuTWV0cmljQWxhcm1zLmxlbmd0aCA+IDApIHtcbiAgICAgICAgZm9yIChjb25zdCBhbGFybSBvZiByZXNwb25zZS5NZXRyaWNBbGFybXMpIHtcbiAgICAgICAgICBjb25zb2xlLmxvZyhgXFxuQWxhcm06ICR7YWxhcm0uQWxhcm1OYW1lfWApO1xuICAgICAgICAgIGNvbnNvbGUubG9nKGAgIE1ldHJpYzogJHthbGFybS5NZXRyaWNOYW1lfWApO1xuICAgICAgICAgIGNvbnNvbGUubG9nKGAgIE5hbWVzcGFjZTogJHthbGFybS5OYW1lc3BhY2V9YCk7XG4gICAgICAgICAgY29uc29sZS5sb2coYCAgVGhyZXNob2xkOiAke2FsYXJtLlRocmVzaG9sZH1gKTtcbiAgICAgICAgICBjb25zb2xlLmxvZyhgICBTdGF0ZTogJHthbGFybS5TdGF0ZVZhbHVlfWApO1xuICAgICAgICAgIGNvbnNvbGUubG9nKGAgIENvbXBhcmlzb246ICR7YWxhcm0uQ29tcGFyaXNvbk9wZXJhdG9yfWApO1xuICAgICAgICB9XG4gICAgICB9IGVsc2Uge1xuICAgICAgICBjb25zb2xlLmxvZyhcIk5vIGFsYXJtcyBmb3VuZFwiKTtcbiAgICAgIH1cbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgY29uc29sZS5lcnJvcihcIkZhaWxlZCB0byBsaXN0IGFsYXJtczpcIiwgZXJyb3IpO1xuICAgICAgdGhyb3cgZXJyb3I7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIERlbGV0ZSBhbGwgcHJvZHVjdGlvbiBhbGFybXNcbiAgICovXG4gIGFzeW5jIGRlbGV0ZVByb2R1Y3Rpb25BbGFybXMoKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IHJlc3BvbnNlID0gYXdhaXQgdGhpcy5jbG91ZHdhdGNoLnNlbmQoXG4gICAgICAgIG5ldyBEZXNjcmliZUFsYXJtc0NvbW1hbmQoe1xuICAgICAgICAgIEFsYXJtTmFtZVByZWZpeDogdGhpcy5jb25maWcuYWxhcm1OYW1lUHJlZml4LFxuICAgICAgICB9KVxuICAgICAgKTtcblxuICAgICAgaWYgKHJlc3BvbnNlLk1ldHJpY0FsYXJtcyAmJiByZXNwb25zZS5NZXRyaWNBbGFybXMubGVuZ3RoID4gMCkge1xuICAgICAgICBjb25zdCBhbGFybU5hbWVzID0gcmVzcG9uc2UuTWV0cmljQWxhcm1zXG4gICAgICAgICAgLm1hcCgoYSkgPT4gYS5BbGFybU5hbWUpXG4gICAgICAgICAgLmZpbHRlcigobmFtZSk6IG5hbWUgaXMgc3RyaW5nID0+ICEhbmFtZSk7XG5cbiAgICAgICAgYXdhaXQgdGhpcy5jbG91ZHdhdGNoLnNlbmQoXG4gICAgICAgICAgbmV3IERlbGV0ZUFsYXJtc0NvbW1hbmQoe1xuICAgICAgICAgICAgQWxhcm1OYW1lczogYWxhcm1OYW1lcyxcbiAgICAgICAgICB9KVxuICAgICAgICApO1xuXG4gICAgICAgIGNvbnNvbGUubG9nKGBEZWxldGVkICR7YWxhcm1OYW1lcy5sZW5ndGh9IGFsYXJtc2ApO1xuICAgICAgfVxuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBjb25zb2xlLmVycm9yKFwiRmFpbGVkIHRvIGRlbGV0ZSBhbGFybXM6XCIsIGVycm9yKTtcbiAgICAgIHRocm93IGVycm9yO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBDb21wbGV0ZSBzZXR1cDogY3JlYXRlIGRhc2hib2FyZCwgU05TIHRvcGljLCBhbmQgYWxhcm1zXG4gICAqL1xuICBhc3luYyBzZXR1cENvbXBsZXRlTW9uaXRvcmluZyhcbiAgICBhZG1pbkVtYWlsPzogc3RyaW5nXG4gICk6IFByb21pc2U8eyB0b3BpY0Fybjogc3RyaW5nIH0+IHtcbiAgICBjb25zb2xlLmxvZyhcIlN0YXJ0aW5nIHByb2R1Y3Rpb24gbW9uaXRvcmluZyBzZXR1cC4uLlxcblwiKTtcblxuICAgIC8vIENyZWF0ZSBTTlMgdG9waWMgZm9yIG5vdGlmaWNhdGlvbnNcbiAgICBsZXQgdG9waWNBcm4gPSB0aGlzLmNvbmZpZy5zbnNUb3BpY0FybjtcbiAgICBpZiAoIXRvcGljQXJuKSB7XG4gICAgICB0b3BpY0FybiA9IGF3YWl0IHRoaXMuY3JlYXRlQWxhcm1Ob3RpZmljYXRpb25Ub3BpYygpO1xuICAgICAgY29uc29sZS5sb2coYENyZWF0ZWQgU05TIHRvcGljOiAke3RvcGljQXJufVxcbmApO1xuICAgIH1cblxuICAgIC8vIFN1YnNjcmliZSBhZG1pbiBlbWFpbCBpZiBwcm92aWRlZFxuICAgIGlmIChhZG1pbkVtYWlsICYmIHRvcGljQXJuKSB7XG4gICAgICBhd2FpdCB0aGlzLnN1YnNjcmliZUVtYWlsVG9BbGFybXModG9waWNBcm4sIGFkbWluRW1haWwpO1xuICAgICAgY29uc29sZS5sb2coYFN1YnNjcmliZWQgJHthZG1pbkVtYWlsfSB0byBhbGFybXNcXG5gKTtcbiAgICB9XG5cbiAgICAvLyBDcmVhdGUgZGFzaGJvYXJkXG4gICAgYXdhaXQgdGhpcy5jcmVhdGVQcm9kdWN0aW9uRGFzaGJvYXJkKCk7XG4gICAgY29uc29sZS5sb2coKTtcblxuICAgIC8vIENyZWF0ZSBhbGFybXNcbiAgICBhd2FpdCB0aGlzLmNyZWF0ZVByb2R1Y3Rpb25BbGFybXModG9waWNBcm4pO1xuICAgIGNvbnNvbGUubG9nKCk7XG5cbiAgICAvLyBDcmVhdGUgY29tcG9zaXRlIGFsYXJtXG4gICAgYXdhaXQgdGhpcy5jcmVhdGVTeXN0ZW1IZWFsdGhDb21wb3NpdGVBbGFybSh0b3BpY0Fybik7XG4gICAgY29uc29sZS5sb2coKTtcblxuICAgIC8vIExpc3QgYWxsIGFsYXJtc1xuICAgIGF3YWl0IHRoaXMubGlzdFByb2R1Y3Rpb25BbGFybXMoKTtcblxuICAgIGNvbnNvbGUubG9nKFwiXFxu4pyTIFByb2R1Y3Rpb24gbW9uaXRvcmluZyBzZXR1cCBjb21wbGV0ZSFcIik7XG4gICAgcmV0dXJuIHsgdG9waWNBcm4gfTtcbiAgfVxufVxuXG4vKipcbiAqIEhlbHBlciBmdW5jdGlvbiB0byBzZXR1cCBwcm9kdWN0aW9uIG1vbml0b3JpbmdcbiAqL1xuZXhwb3J0IGFzeW5jIGZ1bmN0aW9uIHNldHVwUHJvZHVjdGlvbk1vbml0b3JpbmcoXG4gIHJlZ2lvbjogc3RyaW5nID0gcHJvY2Vzcy5lbnYuQVdTX1JFR0lPTiB8fCBcInVzLWVhc3QtMVwiLFxuICBhZG1pbkVtYWlsPzogc3RyaW5nLFxuICBlbnZpcm9ubWVudDogc3RyaW5nID0gXCJwcm9kdWN0aW9uXCJcbik6IFByb21pc2U8eyB0b3BpY0Fybjogc3RyaW5nIH0+IHtcbiAgY29uc3Qgc2V0dXAgPSBuZXcgUHJvZHVjdGlvbk1vbml0b3JpbmdTZXR1cCh7XG4gICAgcmVnaW9uLFxuICAgIGVudmlyb25tZW50LFxuICB9KTtcblxuICByZXR1cm4gc2V0dXAuc2V0dXBDb21wbGV0ZU1vbml0b3JpbmcoYWRtaW5FbWFpbCk7XG59XG5cbmV4cG9ydCBkZWZhdWx0IFByb2R1Y3Rpb25Nb25pdG9yaW5nU2V0dXA7XG4iXX0=