/**
 * Production Monitoring and Alerting Setup
 * Configures CloudWatch dashboards and alarms for production Prisma migration
 *
 * Requirements: 10.4, 10.5
 */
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
export declare const DEFAULT_ALARM_THRESHOLDS: AlarmThresholds;
/**
 * Production Monitoring Setup Service
 */
export declare class ProductionMonitoringSetup {
    private cloudwatch;
    private sns;
    private config;
    private thresholds;
    constructor(config: MonitoringConfig, thresholds?: AlarmThresholds);
    /**
     * Create SNS topic for alarm notifications
     */
    createAlarmNotificationTopic(topicName?: string): Promise<string>;
    /**
     * Subscribe email to alarm notifications
     */
    subscribeEmailToAlarms(topicArn: string, email: string): Promise<void>;
    /**
     * Create production monitoring dashboard
     */
    createProductionDashboard(): Promise<void>;
    /**
     * Create critical alarms for production
     */
    createProductionAlarms(snsTopicArn?: string): Promise<void>;
    /**
     * Create composite alarm for overall system health
     */
    createSystemHealthCompositeAlarm(snsTopicArn?: string): Promise<void>;
    /**
     * List all production alarms
     */
    listProductionAlarms(): Promise<void>;
    /**
     * Delete all production alarms
     */
    deleteProductionAlarms(): Promise<void>;
    /**
     * Complete setup: create dashboard, SNS topic, and alarms
     */
    setupCompleteMonitoring(adminEmail?: string): Promise<{
        topicArn: string;
    }>;
}
/**
 * Helper function to setup production monitoring
 */
export declare function setupProductionMonitoring(region?: string, adminEmail?: string, environment?: string): Promise<{
    topicArn: string;
}>;
export default ProductionMonitoringSetup;
