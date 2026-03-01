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
export declare function createDatabaseMonitoringDashboard(namespace?: string, environment?: string): DashboardBody;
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
export declare function getRecommendedAlarms(namespace?: string, snsTopicArn?: string): AlarmConfig[];
/**
 * Create composite alarm for overall database health
 */
export interface CompositeAlarmConfig {
    name: string;
    alarmRule: string;
    actionsEnabled: boolean;
    alarmActions?: string[];
}
export declare function createDatabaseHealthCompositeAlarm(namespace?: string, snsTopicArn?: string): CompositeAlarmConfig;
