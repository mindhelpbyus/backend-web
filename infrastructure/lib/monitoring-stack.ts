import * as cdk from 'aws-cdk-lib';
import * as cloudwatch from 'aws-cdk-lib/aws-cloudwatch';
import * as sns from 'aws-cdk-lib/aws-sns';
import * as subscriptions from 'aws-cdk-lib/aws-sns-subscriptions';
import * as actions from 'aws-cdk-lib/aws-cloudwatch-actions';
import { Construct } from 'constructs';
import { ApiStack } from './api-stack';
import { EnvironmentConfig } from '../config/environment';

export interface MonitoringStackProps extends cdk.StackProps {
  environment: string;
  config: EnvironmentConfig;
  apiStack: ApiStack;
}

export class MonitoringStack extends cdk.Stack {
  public readonly alarmTopic?: sns.Topic;

  constructor(scope: Construct, id: string, props: MonitoringStackProps) {
    super(scope, id, props);

    const { environment, config, apiStack } = props;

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

    // Create alarms and dashboard
    this.createLambdaAlarms(apiStack, config);
    this.createApiGatewayAlarms(apiStack, config);
    this.createDashboard(apiStack, environment);
  }

  private createLambdaAlarms(apiStack: ApiStack, config: EnvironmentConfig): void {
    const lambdaFunctions = [
      { name: 'Clients', func: apiStack.clientsFunction },
      { name: 'Therapists', func: apiStack.therapistsFunction },
      { name: 'TherapistProfile', func: apiStack.therapistProfileFunction },
      { name: 'TherapistAvailability', func: apiStack.therapistAvailabilityFunction },
      { name: 'TherapistSearch', func: apiStack.therapistSearchFunction },
      { name: 'TherapistAggregation', func: apiStack.therapistAggregationFunction },
      { name: 'ConsultationServices', func: apiStack.consultationServicesFunction },
      { name: 'Appointments', func: apiStack.appointmentsFunction },
      { name: 'ClinicalNotes', func: apiStack.clinicalNotesFunction },
      { name: 'Chatbot', func: apiStack.chatbotFunction },
      { name: 'WebSocketChatbot', func: apiStack.websocketChatbotFunction },
    ];

    lambdaFunctions.forEach(({ name, func }) => {
      // Error rate alarm
      const errorAlarm = new cloudwatch.Alarm(this, `${name}ErrorAlarm`, {
        alarmName: `${name}Lambda-Errors`,
        alarmDescription: `Alarm for ${name} Lambda errors`,
        metric: func.metricErrors({
          period: cdk.Duration.minutes(5),
          statistic: 'Sum',
        }),
        threshold: config.monitoring.errorThreshold,
        evaluationPeriods: 2,
        treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
      });

      // Duration alarm (80% of timeout)
      const durationAlarm = new cloudwatch.Alarm(this, `${name}DurationAlarm`, {
        alarmName: `${name}Lambda-Duration`,
        alarmDescription: `Alarm for ${name} Lambda high duration`,
        metric: func.metricDuration({
          period: cdk.Duration.minutes(5),
          statistic: 'Average',
        }),
        threshold: config.lambda.timeout * 1000 * 0.8,
        evaluationPeriods: 2,
        treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
      });

      // Throttle alarm
      const throttleAlarm = new cloudwatch.Alarm(this, `${name}ThrottleAlarm`, {
        alarmName: `${name}Lambda-Throttles`,
        alarmDescription: `Alarm for ${name} Lambda throttles`,
        metric: func.metricThrottles({
          period: cdk.Duration.minutes(5),
          statistic: 'Sum',
        }),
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
  }

  private createApiGatewayAlarms(apiStack: ApiStack, config: EnvironmentConfig): void {
    const api4xxAlarm = new cloudwatch.Alarm(this, 'HttpApi4XXErrorAlarm', {
      alarmName: 'TelehealthHttpAPI-4XXErrors',
      alarmDescription: 'Alarm for HTTP API 4XX errors',
      metric: new cloudwatch.Metric({
        namespace: 'AWS/ApiGatewayV2',
        metricName: '4XXError',
        dimensionsMap: { ApiId: apiStack.httpApi.httpApiId },
        period: cdk.Duration.minutes(5),
        statistic: 'Sum',
      }),
      threshold: 50,
      evaluationPeriods: 2,
      treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
    });

    const api5xxAlarm = new cloudwatch.Alarm(this, 'HttpApi5XXErrorAlarm', {
      alarmName: 'TelehealthHttpAPI-5XXErrors',
      alarmDescription: 'Alarm for HTTP API 5XX errors',
      metric: new cloudwatch.Metric({
        namespace: 'AWS/ApiGatewayV2',
        metricName: '5XXError',
        dimensionsMap: { ApiId: apiStack.httpApi.httpApiId },
        period: cdk.Duration.minutes(5),
        statistic: 'Sum',
      }),
      threshold: config.monitoring.errorThreshold,
      evaluationPeriods: 2,
      treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
    });

    const apiLatencyAlarm = new cloudwatch.Alarm(this, 'HttpApiLatencyAlarm', {
      alarmName: 'TelehealthHttpAPI-HighLatency',
      alarmDescription: 'Alarm for HTTP API high latency',
      metric: new cloudwatch.Metric({
        namespace: 'AWS/ApiGatewayV2',
        metricName: 'IntegrationLatency',
        dimensionsMap: { ApiId: apiStack.httpApi.httpApiId },
        period: cdk.Duration.minutes(5),
        statistic: 'Average',
      }),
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

  private createDashboard(apiStack: ApiStack, environment: string): void {
    const dashboard = new cloudwatch.Dashboard(this, 'TelehealthDashboard', {
      dashboardName: `telehealth-${environment}`,
    });

    // Row 1: API Gateway overview
    const apiMetricsWidget = new cloudwatch.GraphWidget({
      title: 'API Gateway - Requests & Latency',
      width: 12,
      left: [
        new cloudwatch.Metric({
          namespace: 'AWS/ApiGatewayV2',
          metricName: 'Count',
          dimensionsMap: { ApiId: apiStack.httpApi.httpApiId },
          statistic: 'Sum',
          label: 'Request Count',
        }),
      ],
      right: [
        new cloudwatch.Metric({
          namespace: 'AWS/ApiGatewayV2',
          metricName: 'IntegrationLatency',
          dimensionsMap: { ApiId: apiStack.httpApi.httpApiId },
          statistic: 'Average',
          label: 'Avg Latency (ms)',
        }),
      ],
    });

    const errorRateWidget = new cloudwatch.GraphWidget({
      title: 'API Gateway - Error Rates',
      width: 12,
      left: [
        new cloudwatch.Metric({
          namespace: 'AWS/ApiGatewayV2',
          metricName: '4XXError',
          dimensionsMap: { ApiId: apiStack.httpApi.httpApiId },
          statistic: 'Sum',
          label: '4XX Errors',
        }),
        new cloudwatch.Metric({
          namespace: 'AWS/ApiGatewayV2',
          metricName: '5XXError',
          dimensionsMap: { ApiId: apiStack.httpApi.httpApiId },
          statistic: 'Sum',
          label: '5XX Errors',
        }),
      ],
    });

    // Row 2: Core Lambda invocations
    const coreLambdaWidget = new cloudwatch.GraphWidget({
      title: 'Core Lambda Invocations',
      width: 12,
      left: [
        apiStack.clientsFunction.metricInvocations({ label: 'Clients' }),
        apiStack.therapistsFunction.metricInvocations({ label: 'Therapists' }),
        apiStack.appointmentsFunction.metricInvocations({ label: 'Appointments' }),
        apiStack.clinicalNotesFunction.metricInvocations({ label: 'Clinical Notes' }),
      ],
    });

    const coreLambdaErrorsWidget = new cloudwatch.GraphWidget({
      title: 'Core Lambda Errors',
      width: 12,
      left: [
        apiStack.clientsFunction.metricErrors({ label: 'Clients' }),
        apiStack.therapistsFunction.metricErrors({ label: 'Therapists' }),
        apiStack.appointmentsFunction.metricErrors({ label: 'Appointments' }),
        apiStack.clinicalNotesFunction.metricErrors({ label: 'Clinical Notes' }),
      ],
    });

    // Row 3: Search & Profile Lambda metrics
    const searchLambdaWidget = new cloudwatch.GraphWidget({
      title: 'Search & Profile Lambda Invocations',
      width: 12,
      left: [
        apiStack.therapistSearchFunction.metricInvocations({ label: 'Search' }),
        apiStack.therapistAggregationFunction.metricInvocations({ label: 'Aggregation' }),
        apiStack.therapistProfileFunction.metricInvocations({ label: 'Profile' }),
        apiStack.therapistAvailabilityFunction.metricInvocations({ label: 'Availability' }),
      ],
    });

    const chatbotLambdaWidget = new cloudwatch.GraphWidget({
      title: 'Chatbot Lambda Metrics',
      width: 12,
      left: [
        apiStack.chatbotFunction.metricInvocations({ label: 'Chatbot (HTTP)' }),
        apiStack.websocketChatbotFunction.metricInvocations({ label: 'Chatbot (WS)' }),
      ],
      right: [
        apiStack.chatbotFunction.metricErrors({ label: 'Chatbot Errors' }),
        apiStack.websocketChatbotFunction.metricErrors({ label: 'WS Errors' }),
      ],
    });

    dashboard.addWidgets(
      apiMetricsWidget,
      errorRateWidget,
      coreLambdaWidget,
      coreLambdaErrorsWidget,
      searchLambdaWidget,
      chatbotLambdaWidget,
    );

    new cdk.CfnOutput(this, 'DashboardUrl', {
      value: `https://${this.region}.console.aws.amazon.com/cloudwatch/home?region=${this.region}#dashboards:name=${dashboard.dashboardName}`,
      exportName: `${environment}-dashboard-url`,
    });
  }
}