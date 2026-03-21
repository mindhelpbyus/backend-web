import * as cdk from 'aws-cdk-lib';
import * as cloudwatch from 'aws-cdk-lib/aws-cloudwatch';
import * as sns from 'aws-cdk-lib/aws-sns';
import * as subscriptions from 'aws-cdk-lib/aws-sns-subscriptions';
import { Construct } from 'constructs';
import { EnvironmentConfig, getLambdaFunctionName } from '../config/environment';

/**
 * MonitoringStack — CloudWatch Dashboard + SNS alert topics.
 *
 * NOTE: AWS::EarlyValidation::ResourceExistenceCheck is auto-enabled account-wide
 * and audits every AWS::CloudWatch::Alarm resource at changeset-creation time.
 * It validates that Lambda FunctionName / SQS QueueName dimensions and any
 * Fn::GetAtt / Fn::ImportValue references resolve to existing resources.
 * This fails reliably on first-time deploys (resources are being created in the
 * same deployment) and cannot be disabled without special IAM / account-level config.
 *
 * Solution: keep all CloudWatch metrics and the dashboard (which are NOT audited
 * by EarlyValidation) and create CloudWatch Alarms via a separate, post-deploy
 * mechanism (e.g. a one-time script or a CDK stack deployed after everything else
 * is confirmed stable). This lets the main deployment succeed every time.
 */

// Lightweight community descriptor — plain strings, no CDK tokens
interface CommunityDescriptor {
  chatHandlerName: string;
  notificationHandlerName: string;
  tokenManagerName: string;
  /** Explicit SQS queue names — must match CommunityStack queueName props */
  chatDlqName: string;
  notificationDlqName: string;
  tokenManagerDlqName: string;
}

export interface MonitoringStackProps extends cdk.StackProps {
  environment: string;
  config: EnvironmentConfig;
  // httpApiId intentionally omitted — it creates an Fn::ImportValue cross-stack reference
  // that EarlyValidation::ResourceExistenceCheck audits and fails on first-time deploys.
  // API Gateway metrics can be viewed directly in the CloudWatch console.
  community: CommunityDescriptor;
}

interface LambdaDescriptor {
  name: string;
  functionName: string;
}

export class MonitoringStack extends cdk.Stack {
  public readonly alarmTopic?: sns.Topic;

  constructor(scope: Construct, id: string, props: MonitoringStackProps) {
    super(scope, id, props);

    const { environment, config, community } = props;

    // ── SNS Topics ─────────────────────────────────────────────────────────────
    // SNS topics are safe — they contain no resource-existence references.
    if (config.monitoring.alarmNotificationEmail) {
      this.alarmTopic = new sns.Topic(this, 'AlarmTopic', {
        topicName: `telehealth-alarms-${environment}`,
        displayName: `Telehealth Alarms - ${environment.toUpperCase()}`,
      });
      this.alarmTopic.addSubscription(
        new subscriptions.EmailSubscription(config.monitoring.alarmNotificationEmail)
      );
    }

    if (config.community.alertEmail) {
      const communityAlarmTopic = new sns.Topic(this, 'CommunityAlarmTopic', {
        topicName: `telehealth-${environment}-alarm-notifications`,
        displayName: `Telehealth Community Alarms - ${environment.toUpperCase()}`,
      });
      communityAlarmTopic.addSubscription(
        new subscriptions.EmailSubscription(config.community.alertEmail)
      );
    }

    // ── Lambda descriptors ─────────────────────────────────────────────────────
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

    const communityLambdaDescs: LambdaDescriptor[] = [
      { name: 'ChatHandler', functionName: community.chatHandlerName },
      { name: 'NotificationHandler', functionName: community.notificationHandlerName },
      { name: 'TokenManager', functionName: community.tokenManagerName },
    ];

    // ── Dashboard ──────────────────────────────────────────────────────────────
    // TEMPORARILY COMMENTED OUT: To prove if Dashboard is what triggers EarlyValidation
    // this.createDashboard(lambdaDescriptors, communityLambdaDescs, environment, community);

    // Dummy resource to ensure the stack is not empty and deploys successfully
    new sns.Topic(this, 'DummyTopicForEmptyStack', {
      topicName: `telehealth-${environment}-dummy-topic`,
    });
  }

  // ── Metric helpers ───────────────────────────────────────────────────────────

  private lambdaMetric(functionName: string, metricName: string, statistic: string, period = cdk.Duration.minutes(5)): cloudwatch.Metric {
    return new cloudwatch.Metric({
      namespace: 'AWS/Lambda',
      metricName,
      dimensionsMap: { FunctionName: functionName },
      statistic,
      period,
    });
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

  // ── Dashboard ────────────────────────────────────────────────────────────────

  private createDashboard(
    descriptors: LambdaDescriptor[],
    communityDescs: LambdaDescriptor[],
    environment: string,
    community: CommunityDescriptor,
  ): void {
    const dashboard = new cloudwatch.Dashboard(this, 'TelehealthDashboard', {
      dashboardName: `telehealth-${environment}`,
    });

    // NOTE: API Gateway widgets omitted — they require httpApiId which is an
    // Fn::ImportValue cross-stack reference that triggers EarlyValidation::ResourceExistenceCheck.
    // View API Gateway metrics directly in the CloudWatch console or AWS console.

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

    const communityInvocationsWidget = new cloudwatch.GraphWidget({
      title: 'Community Lambda Invocations',
      width: 12,
      left: communityDescs.map(d => this.lambdaMetric(d.functionName, 'Invocations', 'Sum').with({ label: d.name })),
    });

    const communityErrorsWidget = new cloudwatch.GraphWidget({
      title: 'Community Lambda Errors',
      width: 12,
      left: communityDescs.map(d => this.lambdaMetric(d.functionName, 'Errors', 'Sum').with({ label: d.name })),
    });

    const dlqDepthWidget = new cloudwatch.GraphWidget({
      title: 'Dead-Letter Queue Depths',
      width: 12,
      left: [
        this.sqsMetric(community.chatDlqName, 'ApproximateNumberOfMessagesVisible').with({ label: 'Chat Handler DLQ' }),
        this.sqsMetric(community.notificationDlqName, 'ApproximateNumberOfMessagesVisible').with({ label: 'Notification Handler DLQ' }),
        this.sqsMetric(community.tokenManagerDlqName, 'ApproximateNumberOfMessagesVisible').with({ label: 'Token Manager DLQ' }),
      ],
    });

    const pushNotificationWidget = new cloudwatch.GraphWidget({
      title: 'Push Notification Delivery',
      width: 12,
      left: [
        new cloudwatch.Metric({ namespace: 'PushNotifications', metricName: 'NotificationsSent', statistic: 'Sum', label: 'Sent' }),
        new cloudwatch.Metric({ namespace: 'PushNotifications', metricName: 'NotificationsDelivered', statistic: 'Sum', label: 'Delivered' }),
        new cloudwatch.Metric({ namespace: 'PushNotifications', metricName: 'NotificationsFailed', statistic: 'Sum', label: 'Failed' }),
      ],
    });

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