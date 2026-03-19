import * as cdk from 'aws-cdk-lib';
import * as cloudwatch from 'aws-cdk-lib/aws-cloudwatch';
import * as sns from 'aws-cdk-lib/aws-sns';
import * as subscriptions from 'aws-cdk-lib/aws-sns-subscriptions';
import * as actions from 'aws-cdk-lib/aws-cloudwatch-actions';
import { Construct } from 'constructs';
import { EnvironmentConfig, getLambdaFunctionName } from '../config/environment';

/**
 * MonitoringStack - CloudWatch alarms and dashboard.
 * Uses cloudwatch.Metric directly with function name strings to avoid
 * lambda.Function.fromFunctionName() which triggers
 * AWS::EarlyValidation::ResourceExistenceCheck at changeset creation time.
 */

// Lightweight community descriptor — plain strings to avoid cross-stack Lambda refs
interface CommunityDescriptor {
  chatHandlerName: string;
  notificationHandlerName: string;
  tokenManagerName: string;
  chatDlqUrl: string;
  notificationDlqUrl: string;
  tokenManagerDlqUrl: string;
}

export interface MonitoringStackProps extends cdk.StackProps {
  environment: string;
  config: EnvironmentConfig;
  httpApiId: string; // passed as a plain string to avoid cross-stack ref
  community: CommunityDescriptor; // passed as plain strings to avoid cross-stack Lambda refs
}

// Lightweight descriptor — just name + resolved function name string
interface LambdaDescriptor {
  name: string;
  functionName: string;
}

export class MonitoringStack extends cdk.Stack {
  public readonly alarmTopic?: sns.Topic;

  constructor(scope: Construct, id: string, props: MonitoringStackProps) {
    super(scope, id, props);

    const { environment, config, httpApiId, community } = props;

    // SNS topic for alarm notifications (if email configured)
    if (config.monitoring.alarmNotificationEmail) {
      this.alarmTopic = new sns.Topic(this, 'AlarmTopic', {
        topicName: `telehealth-alarms-${environment}`,
        displayName: `Telehealth Alarms - ${environment.toUpperCase()}`,
      });

      this.alarmTopic.addSubscription(
        new subscriptions.EmailSubscription(config.monitoring.alarmNotificationEmail)
      );
    }

    // Community alarm SNS topic (therapistApp addition)
    if (config.community.alertEmail) {
      const communityAlarmTopic = new sns.Topic(this, 'CommunityAlarmTopic', {
        topicName: `telehealth-${environment}-alarm-notifications`,
        displayName: `Telehealth Community Alarms - ${environment.toUpperCase()}`,
      });
      communityAlarmTopic.addSubscription(
        new subscriptions.EmailSubscription(config.community.alertEmail)
      );
    }

    // Build plain descriptors — no Lambda construct import, no ResourceExistenceCheck
    const serviceNames: Array<{ name: string; baseName: string }> = [
      { name: 'Clients', baseName: 'clients' },
      { name: 'Therapists', baseName: 'therapists' },
      { name: 'TherapistProfile', baseName: 'therapist-profile' },
      { name: 'TherapistAvailability', baseName: 'therapist-availability' },
      { name: 'TherapistSearch', baseName: 'therapist-search' },
      { name: 'TherapistAggregation', baseName: 'therapist-aggregation' },
      { name: 'ConsultationServices', baseName: 'consultation-services' },
      { name: 'Appointments', baseName: 'appointments' },
      { name: 'ClinicalNotes', baseName: 'clinical-notes' },
    ];

    const lambdaDescriptors: LambdaDescriptor[] = serviceNames.map(({ name, baseName }) => ({
      name,
      functionName: getLambdaFunctionName(baseName, environment),
    }));

    const coreErrorAlarms = this.createLambdaAlarms(lambdaDescriptors, config);
    this.createApiGatewayAlarms(httpApiId, config);

    // Community Lambda alarms (therapistApp monitoring enhancement)
    const communityLambdaDescs: LambdaDescriptor[] = [
      { name: 'ChatHandler', functionName: community.chatHandlerName },
      { name: 'NotificationHandler', functionName: community.notificationHandlerName },
      { name: 'TokenManager', functionName: community.tokenManagerName },
    ];
    const communityErrorAlarms = this.createLambdaAlarms(communityLambdaDescs, config);

    // DLQ depth alarms (therapistApp addition)
    const dlqAlarms = this.createDlqAlarms(community, environment);

    // Composite alarms (therapistApp addition)
    this.createCompositeAlarms(environment, [...coreErrorAlarms, ...communityErrorAlarms], dlqAlarms);

    this.createDashboard(lambdaDescriptors, communityLambdaDescs, httpApiId, environment, community);
  }

  private lambdaMetric(functionName: string, metricName: string, statistic: string, period = cdk.Duration.minutes(5)): cloudwatch.Metric {
    return new cloudwatch.Metric({
      namespace: 'AWS/Lambda',
      metricName,
      dimensionsMap: { FunctionName: functionName },
      statistic,
      period,
    });
  }

  private createLambdaAlarms(
    descriptors: LambdaDescriptor[],
    config: EnvironmentConfig,
  ): cloudwatch.Alarm[] {
    const errorAlarms: cloudwatch.Alarm[] = [];

    descriptors.forEach(({ name, functionName }) => {
      // Prefix with functionName to avoid collisions with alarms in other stacks
      const errorAlarm = new cloudwatch.Alarm(this, `${name}ErrorAlarm`, {
        alarmName: `${functionName}-Errors`,
        alarmDescription: `Alarm for ${name} Lambda errors`,
        metric: this.lambdaMetric(functionName, 'Errors', 'Sum'),
        threshold: config.monitoring.errorThreshold,
        evaluationPeriods: 2,
        treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
      });
      errorAlarms.push(errorAlarm);

      const durationAlarm = new cloudwatch.Alarm(this, `${name}DurationAlarm`, {
        alarmName: `${functionName}-Duration`,
        alarmDescription: `Alarm for ${name} Lambda high duration`,
        metric: this.lambdaMetric(functionName, 'Duration', 'Average'),
        threshold: config.lambda.timeout * 1000 * 0.8,
        evaluationPeriods: 2,
        treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
      });

      const throttleAlarm = new cloudwatch.Alarm(this, `${name}ThrottleAlarm`, {
        alarmName: `${functionName}-Throttles`,
        alarmDescription: `Alarm for ${name} Lambda throttles`,
        metric: this.lambdaMetric(functionName, 'Throttles', 'Sum'),
        threshold: 1,
        evaluationPeriods: 1,
        treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
      });

      if (this.alarmTopic) {
        const alarmAction = new actions.SnsAction(this.alarmTopic);
        errorAlarm.addAlarmAction(alarmAction);
        durationAlarm.addAlarmAction(alarmAction);
        throttleAlarm.addAlarmAction(alarmAction);
      }
    });

    return errorAlarms;
  }

  private sqsMetric(queueName: string, metricName: string): cloudwatch.Metric {
    return new cloudwatch.Metric({
      namespace: 'AWS/SQS',
      metricName,
      dimensionsMap: { QueueName: queueName },
      statistic: 'Maximum',
      period: cdk.Duration.minutes(5),
    });
  }

  private createDlqAlarms(community: CommunityDescriptor, environment: string): cloudwatch.Alarm[] {
    const dlqs = [
      { name: 'ChatHandlerDlq', queueName: `telehealth-${environment}-chat-handler-dlq` },
      { name: 'NotificationHandlerDlq', queueName: `telehealth-${environment}-notification-handler-dlq` },
      { name: 'TokenManagerDlq', queueName: `telehealth-${environment}-token-manager-dlq` },
    ];

    return dlqs.map(({ name, queueName }) => {
      const alarm = new cloudwatch.Alarm(this, `${name}DepthAlarm`, {
        alarmName: `${queueName}-Depth`,
        alarmDescription: `DLQ ${queueName} has messages — Lambda errors may be accumulating`,
        metric: this.sqsMetric(queueName, 'ApproximateNumberOfMessagesVisible'),
        threshold: 1,
        evaluationPeriods: 2,
        treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
      });

      if (this.alarmTopic) {
        alarm.addAlarmAction(new actions.SnsAction(this.alarmTopic));
      }

      return alarm;
    });
  }

  private createCompositeAlarms(
    environment: string,
    allErrorAlarms: cloudwatch.Alarm[],
    dlqAlarms: cloudwatch.Alarm[],
  ): void {
    new cloudwatch.CompositeAlarm(this, 'SystemHealthAlarm', {
      compositeAlarmName: `telehealth-${environment}-system-health`,
      alarmDescription: 'Any Lambda function is reporting errors — investigate immediately',
      alarmRule: cloudwatch.AlarmRule.anyOf(...allErrorAlarms),
    });

    new cloudwatch.CompositeAlarm(this, 'CriticalDlqIssuesAlarm', {
      compositeAlarmName: `telehealth-${environment}-critical-dlq-issues`,
      alarmDescription: 'One or more DLQs have depth > 0 — Lambda failures are accumulating',
      alarmRule: cloudwatch.AlarmRule.anyOf(...dlqAlarms),
    });
  }

  private createApiGatewayAlarms(httpApiId: string, config: EnvironmentConfig): void {
    const dims = { ApiId: httpApiId };

    const api4xxAlarm = new cloudwatch.Alarm(this, 'HttpApi4XXErrorAlarm', {
      alarmName: `telehealth-${httpApiId}-4XXErrors`,
      metric: new cloudwatch.Metric({ namespace: 'AWS/ApiGatewayV2', metricName: '4XXError', dimensionsMap: dims, period: cdk.Duration.minutes(5), statistic: 'Sum' }),
      threshold: 50,
      evaluationPeriods: 2,
      treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
    });

    const api5xxAlarm = new cloudwatch.Alarm(this, 'HttpApi5XXErrorAlarm', {
      alarmName: `telehealth-${httpApiId}-5XXErrors`,
      metric: new cloudwatch.Metric({ namespace: 'AWS/ApiGatewayV2', metricName: '5XXError', dimensionsMap: dims, period: cdk.Duration.minutes(5), statistic: 'Sum' }),
      threshold: config.monitoring.errorThreshold,
      evaluationPeriods: 2,
      treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
    });

    const apiLatencyAlarm = new cloudwatch.Alarm(this, 'HttpApiLatencyAlarm', {
      alarmName: `telehealth-${httpApiId}-HighLatency`,
      metric: new cloudwatch.Metric({ namespace: 'AWS/ApiGatewayV2', metricName: 'IntegrationLatency', dimensionsMap: dims, period: cdk.Duration.minutes(5), statistic: 'Average' }),
      threshold: config.monitoring.latencyThreshold,
      evaluationPeriods: 3,
      treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
    });

    if (this.alarmTopic) {
      const alarmAction = new actions.SnsAction(this.alarmTopic);
      api4xxAlarm.addAlarmAction(alarmAction);
      api5xxAlarm.addAlarmAction(alarmAction);
      apiLatencyAlarm.addAlarmAction(alarmAction);
    }
  }

  private createDashboard(
    descriptors: LambdaDescriptor[],
    communityDescs: LambdaDescriptor[],
    httpApiId: string,
    environment: string,
    community: CommunityDescriptor,
  ): void {
    const dashboard = new cloudwatch.Dashboard(this, 'TelehealthDashboard', {
      dashboardName: `telehealth-${environment}`,
    });

    const dims = { ApiId: httpApiId };

    const apiMetricsWidget = new cloudwatch.GraphWidget({
      title: 'API Gateway - Requests & Latency',
      width: 12,
      left: [new cloudwatch.Metric({ namespace: 'AWS/ApiGatewayV2', metricName: 'Count', dimensionsMap: dims, statistic: 'Sum', label: 'Request Count' })],
      right: [new cloudwatch.Metric({ namespace: 'AWS/ApiGatewayV2', metricName: 'IntegrationLatency', dimensionsMap: dims, statistic: 'Average', label: 'Avg Latency (ms)' })],
    });

    const errorRateWidget = new cloudwatch.GraphWidget({
      title: 'API Gateway - Error Rates',
      width: 12,
      left: [
        new cloudwatch.Metric({ namespace: 'AWS/ApiGatewayV2', metricName: '4XXError', dimensionsMap: dims, statistic: 'Sum', label: '4XX Errors' }),
        new cloudwatch.Metric({ namespace: 'AWS/ApiGatewayV2', metricName: '5XXError', dimensionsMap: dims, statistic: 'Sum', label: '5XX Errors' }),
      ],
    });

    const coreNames = ['Clients', 'Therapists', 'Appointments', 'ClinicalNotes'];
    const coreDescs = descriptors.filter(d => coreNames.includes(d.name));

    const coreLambdaWidget = new cloudwatch.GraphWidget({
      title: 'Core Lambda Invocations',
      width: 12,
      left: coreDescs.map(d => this.lambdaMetric(d.functionName, 'Invocations', 'Sum').with({ label: d.name })),
    });

    const coreLambdaErrorsWidget = new cloudwatch.GraphWidget({
      title: 'Core Lambda Errors',
      width: 12,
      left: coreDescs.map(d => this.lambdaMetric(d.functionName, 'Errors', 'Sum').with({ label: d.name })),
    });

    const searchNames = ['TherapistSearch', 'TherapistAggregation', 'TherapistProfile', 'TherapistAvailability'];
    const searchDescs = descriptors.filter(d => searchNames.includes(d.name));

    const searchLambdaWidget = new cloudwatch.GraphWidget({
      title: 'Search & Profile Lambda Invocations',
      width: 12,
      left: searchDescs.map(d => this.lambdaMetric(d.functionName, 'Invocations', 'Sum').with({ label: d.name })),
    });

    // Community Lambda invocations widget
    const communityInvocationsWidget = new cloudwatch.GraphWidget({
      title: 'Community Lambda Invocations',
      width: 12,
      left: communityDescs.map(d => this.lambdaMetric(d.functionName, 'Invocations', 'Sum').with({ label: d.name })),
    });

    // Community Lambda errors widget
    const communityErrorsWidget = new cloudwatch.GraphWidget({
      title: 'Community Lambda Errors',
      width: 12,
      left: communityDescs.map(d => this.lambdaMetric(d.functionName, 'Errors', 'Sum').with({ label: d.name })),
    });

    // DLQ depth widget
    const dlqDepthWidget = new cloudwatch.GraphWidget({
      title: 'Dead-Letter Queue Depths',
      width: 12,
      left: [
        this.sqsMetric(`telehealth-${environment}-chat-handler-dlq`, 'ApproximateNumberOfMessagesVisible').with({ label: 'Chat Handler DLQ' }),
        this.sqsMetric(`telehealth-${environment}-notification-handler-dlq`, 'ApproximateNumberOfMessagesVisible').with({ label: 'Notification Handler DLQ' }),
        this.sqsMetric(`telehealth-${environment}-token-manager-dlq`, 'ApproximateNumberOfMessagesVisible').with({ label: 'Token Manager DLQ' }),
      ],
    });

    // Push notification delivery metrics widget
    const pushNotificationWidget = new cloudwatch.GraphWidget({
      title: 'Push Notification Delivery',
      width: 12,
      left: [
        new cloudwatch.Metric({ namespace: 'PushNotifications', metricName: 'NotificationsSent', statistic: 'Sum', label: 'Sent' }),
        new cloudwatch.Metric({ namespace: 'PushNotifications', metricName: 'NotificationsDelivered', statistic: 'Sum', label: 'Delivered' }),
        new cloudwatch.Metric({ namespace: 'PushNotifications', metricName: 'NotificationsFailed', statistic: 'Sum', label: 'Failed' }),
      ],
    });

    // Device token registration metrics widget
    const deviceTokenWidget = new cloudwatch.GraphWidget({
      title: 'Device Token Registrations',
      width: 12,
      left: [
        new cloudwatch.Metric({ namespace: 'PushNotifications', metricName: 'DeviceTokensStored', statistic: 'Sum', label: 'Tokens Stored' }),
        new cloudwatch.Metric({ namespace: 'PushNotifications', metricName: 'DeviceTokenStorageErrors', statistic: 'Sum', label: 'Storage Errors' }),
        new cloudwatch.Metric({ namespace: 'PushNotifications', metricName: 'TokenRegistrations', statistic: 'Sum', label: 'Registered (TokenManager)' }),
      ],
    });

    dashboard.addWidgets(
      apiMetricsWidget, errorRateWidget,
      coreLambdaWidget, coreLambdaErrorsWidget,
      searchLambdaWidget,
      communityInvocationsWidget, communityErrorsWidget,
      dlqDepthWidget, pushNotificationWidget,
      deviceTokenWidget,
    );

    new cdk.CfnOutput(this, 'DashboardUrl', {
      value: `https://${this.region}.console.aws.amazon.com/cloudwatch/home?region=${this.region}#dashboards:name=${dashboard.dashboardName}`,
      exportName: `${environment}-dashboard-url`,
    });
  }
}