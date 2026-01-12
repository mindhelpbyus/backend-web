/**
 * CloudWatch Dashboard Configuration
 * Defines dashboard layout for monitoring database operations and performance
 */

export interface DashboardWidget {
  type: string;
  properties: {
    metrics?: string[][];
    period?: number;
    stat?: string;
    region?: string;
    title?: string;
    yAxis?: {
      left?: {
        min?: number;
        max?: number;
      };
    };
  };
}

export interface DashboardBody {
  widgets: DashboardWidget[];
}

/**
 * Create CloudWatch dashboard configuration for database monitoring
 */
export function createDatabaseMonitoringDashboard(
  namespace: string = 'BedrockHealth/Database',
  environment: string = 'production'
): DashboardBody {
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
 * Create CloudWatch alarms configuration for database monitoring
 */
export interface AlarmConfig {
  name: string;
  metricName: string;
  namespace: string;
  statistic: string;
  period: number;
  evaluationPeriods: number;
  threshold: number;
  comparisonOperator: 'GreaterThanThreshold' | 'LessThanThreshold' | 'GreaterThanOrEqualToThreshold' | 'LessThanOrEqualToThreshold';
  alarmActions?: string[];
  treatMissingData?: string;
}

/**
 * Get recommended alarm configurations
 */
export function getRecommendedAlarms(
  namespace: string = 'BedrockHealth/Database',
  snsTopicArn?: string
): AlarmConfig[] {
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

/**
 * Create composite alarm for overall database health
 */
export interface CompositeAlarmConfig {
  name: string;
  alarmRule: string;
  actionsEnabled: boolean;
  alarmActions?: string[];
}

export function createDatabaseHealthCompositeAlarm(
  namespace: string = 'BedrockHealth/Database',
  snsTopicArn?: string
): CompositeAlarmConfig {
  const alarmActions = snsTopicArn ? [snsTopicArn] : [];

  return {
    name: 'DatabaseHealthComposite',
    alarmRule: `ALARM(HighDatabaseOperationLatency) OR ALARM(HighDatabaseErrorRate) OR ALARM(HighConnectionPoolUtilization)`,
    actionsEnabled: true,
    alarmActions,
  };
}
