/**
 * Production Monitoring and Alerting Setup
 * Configures CloudWatch dashboards and alarms for production Prisma migration
 * 
 * Requirements: 10.4, 10.5
 */

import {
  CloudWatchClient,
  PutDashboardCommand,
  PutMetricAlarmCommand,
  PutCompositeAlarmCommand,
  CreateAlarmCommand,
  DescribeAlarmsCommand,
  DeleteAlarmsCommand,
} from "@aws-sdk/client-cloudwatch";
import {
  SNSClient,
  CreateTopicCommand,
  SubscribeCommand,
} from "@aws-sdk/client-sns";

export interface MonitoringConfig {
  region: string;
  environment: string;
  snsTopicArn?: string;
  dashboardName?: string;
  alarmNamePrefix?: string;
}

export interface AlarmThresholds {
  operationLatencyMs: number;
  errorRateThreshold: number;
  connectionPoolUtilizationPercent: number;
  slowQueryThresholdMs: number;
  transactionFailureThreshold: number;
}

/**
 * Default alarm thresholds for production
 */
export const DEFAULT_ALARM_THRESHOLDS: AlarmThresholds = {
  operationLatencyMs: 5000, // 5 seconds
  errorRateThreshold: 10, // 10 errors per 5 minutes
  connectionPoolUtilizationPercent: 80, // 80% utilization
  slowQueryThresholdMs: 1000, // 1 second
  transactionFailureThreshold: 5, // 5 failures per 5 minutes
};

/**
 * Production Monitoring Setup Service
 */
export class ProductionMonitoringSetup {
  private cloudwatch: CloudWatchClient;
  private sns: SNSClient;
  private config: MonitoringConfig;
  private thresholds: AlarmThresholds;

  constructor(
    config: MonitoringConfig,
    thresholds: AlarmThresholds = DEFAULT_ALARM_THRESHOLDS
  ) {
    this.config = {
      dashboardName: "BedrockHealth-Production-Monitoring",
      alarmNamePrefix: "BedrockHealth-Production",
      ...config,
    };
    this.thresholds = thresholds;
    this.cloudwatch = new CloudWatchClient({ region: config.region });
    this.sns = new SNSClient({ region: config.region });
  }

  /**
   * Create SNS topic for alarm notifications
   */
  async createAlarmNotificationTopic(
    topicName: string = "bedrockhealth-production-alarms"
  ): Promise<string> {
    try {
      const response = await this.sns.send(
        new CreateTopicCommand({ Name: topicName })
      );
      return response.TopicArn || "";
    } catch (error) {
      console.error("Failed to create SNS topic:", error);
      throw error;
    }
  }

  /**
   * Subscribe email to alarm notifications
   */
  async subscribeEmailToAlarms(
    topicArn: string,
    email: string
  ): Promise<void> {
    try {
      await this.sns.send(
        new SubscribeCommand({
          TopicArn: topicArn,
          Protocol: "email",
          Endpoint: email,
        })
      );
      console.log(`Subscribed ${email} to alarm notifications`);
    } catch (error) {
      console.error("Failed to subscribe email:", error);
      throw error;
    }
  }

  /**
   * Create production monitoring dashboard
   */
  async createProductionDashboard(): Promise<void> {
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
      await this.cloudwatch.send(
        new PutDashboardCommand({
          DashboardName: this.config.dashboardName,
          DashboardBody: JSON.stringify(dashboardBody),
        })
      );
      console.log(
        `Created dashboard: ${this.config.dashboardName}`
      );
    } catch (error) {
      console.error("Failed to create dashboard:", error);
      throw error;
    }
  }

  /**
   * Create critical alarms for production
   */
  async createProductionAlarms(snsTopicArn?: string): Promise<void> {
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
        ComparisonOperator: "GreaterThanThreshold" as const,
        AlarmDescription:
          "Alert when average database operation duration exceeds threshold",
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
        ComparisonOperator: "GreaterThanThreshold" as const,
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
        ComparisonOperator: "GreaterThanThreshold" as const,
        AlarmDescription:
          "Alert when connection pool utilization exceeds threshold",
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
        ComparisonOperator: "GreaterThanThreshold" as const,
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
        ComparisonOperator: "GreaterThanThreshold" as const,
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
        ComparisonOperator: "GreaterThanThreshold" as const,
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
        ComparisonOperator: "GreaterThanThreshold" as const,
        AlarmDescription: "Alert when data validation failures exceed threshold",
        AlarmActions: alarmActions,
        TreatMissingData: "notBreaching",
      },
    ];

    for (const alarm of alarms) {
      try {
        await this.cloudwatch.send(new PutMetricAlarmCommand(alarm));
        console.log(`Created alarm: ${alarm.AlarmName}`);
      } catch (error) {
        console.error(`Failed to create alarm ${alarm.AlarmName}:`, error);
        throw error;
      }
    }
  }

  /**
   * Create composite alarm for overall system health
   */
  async createSystemHealthCompositeAlarm(snsTopicArn?: string): Promise<void> {
    const topicArn = snsTopicArn || this.config.snsTopicArn;
    const alarmActions = topicArn ? [topicArn] : [];

    try {
      await this.cloudwatch.send(
        new PutCompositeAlarmCommand({
          AlarmName: `${this.config.alarmNamePrefix}-SystemHealth`,
          AlarmRule: `ALARM(${this.config.alarmNamePrefix}-HighOperationLatency) OR ALARM(${this.config.alarmNamePrefix}-HighErrorRate) OR ALARM(${this.config.alarmNamePrefix}-HighPoolUtilization)`,
          ActionsEnabled: true,
          AlarmActions: alarmActions,
          AlarmDescription:
            "Composite alarm for overall system health - triggers if any critical alarm is triggered",
        })
      );
      console.log("Created composite system health alarm");
    } catch (error) {
      console.error("Failed to create composite alarm:", error);
      throw error;
    }
  }

  /**
   * List all production alarms
   */
  async listProductionAlarms(): Promise<void> {
    try {
      const response = await this.cloudwatch.send(
        new DescribeAlarmsCommand({
          AlarmNamePrefix: this.config.alarmNamePrefix,
        })
      );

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
      } else {
        console.log("No alarms found");
      }
    } catch (error) {
      console.error("Failed to list alarms:", error);
      throw error;
    }
  }

  /**
   * Delete all production alarms
   */
  async deleteProductionAlarms(): Promise<void> {
    try {
      const response = await this.cloudwatch.send(
        new DescribeAlarmsCommand({
          AlarmNamePrefix: this.config.alarmNamePrefix,
        })
      );

      if (response.MetricAlarms && response.MetricAlarms.length > 0) {
        const alarmNames = response.MetricAlarms
          .map((a) => a.AlarmName)
          .filter((name): name is string => !!name);

        await this.cloudwatch.send(
          new DeleteAlarmsCommand({
            AlarmNames: alarmNames,
          })
        );

        console.log(`Deleted ${alarmNames.length} alarms`);
      }
    } catch (error) {
      console.error("Failed to delete alarms:", error);
      throw error;
    }
  }

  /**
   * Complete setup: create dashboard, SNS topic, and alarms
   */
  async setupCompleteMonitoring(
    adminEmail?: string
  ): Promise<{ topicArn: string }> {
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

/**
 * Helper function to setup production monitoring
 */
export async function setupProductionMonitoring(
  region: string = process.env.AWS_REGION || "us-east-1",
  adminEmail?: string,
  environment: string = "production"
): Promise<{ topicArn: string }> {
  const setup = new ProductionMonitoringSetup({
    region,
    environment,
  });

  return setup.setupCompleteMonitoring(adminEmail);
}

export default ProductionMonitoringSetup;
