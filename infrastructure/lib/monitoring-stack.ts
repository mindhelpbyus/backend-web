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

    // Create SNS topic for alarm notifications if email is configured
    if (config.monitoring.alarmNotificationEmail) {
      this.alarmTopic = new sns.Topic(this, 'AlarmTopic', {
        topicName: `telehealth-alarms-${environment}`,
        displayName: `Telehealth Alarms - ${environment.toUpperCase()}`,
      });

      this.alarmTopic.addSubscription(
        new subscriptions.EmailSubscription(config.monitoring.alarmNotificationEmail)
      );
    }

    // Create Lambda function alarms
    this.createLambdaAlarms(apiStack, config);

    // Create API Gateway alarms
    this.createApiGatewayAlarms(apiStack, config);

    // Create custom dashboard
    this.createDashboard(apiStack, environment);
  }

  private createLambdaAlarms(apiStack: ApiStack, config: EnvironmentConfig): void {
    const lambdaFunctions = [
      { name: 'DoctorBasicInfo', func: apiStack.doctorBasicInfoFunction },
      { name: 'DoctorProfile', func: apiStack.doctorProfileFunction },
      { name: 'ConsultationServices', func: apiStack.consultationServicesFunction },
      { name: 'DoctorAvailability', func: apiStack.doctorAvailabilityFunction },
      { name: 'DoctorAggregation', func: apiStack.doctorAggregationFunction },
      { name: 'Patients', func: apiStack.patientsFunction },
      { name: 'Appointments', func: apiStack.appointmentsFunction },
      { name: 'Chatbot', func: apiStack.chatbotFunction },
      { name: 'WebSocketChatbot', func: apiStack.websocketChatbotFunction },
      { name: 'Doctors', func: apiStack.doctorsFunction },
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

      // Duration alarm
      const durationAlarm = new cloudwatch.Alarm(this, `${name}DurationAlarm`, {
        alarmName: `${name}Lambda-Duration`,
        alarmDescription: `Alarm for ${name} Lambda high duration`,
        metric: func.metricDuration({
          period: cdk.Duration.minutes(5),
          statistic: 'Average',
        }),
        threshold: config.lambda.timeout * 1000 * 0.8, // 80% of timeout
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

      // Add alarm actions if SNS topic exists
      if (this.alarmTopic) {
        const alarmAction = new actions.SnsAction(this.alarmTopic);
        errorAlarm.addAlarmAction(alarmAction);
        durationAlarm.addAlarmAction(alarmAction);
        throttleAlarm.addAlarmAction(alarmAction);
      }
    });
  }

  private createApiGatewayAlarms(apiStack: ApiStack, config: EnvironmentConfig): void {
    // HTTP API 4XX errors
    const api4xxAlarm = new cloudwatch.Alarm(this, 'HttpApi4XXErrorAlarm', {
      alarmName: 'TelehealthHttpAPI-4XXErrors',
      alarmDescription: 'Alarm for HTTP API 4XX errors',
      metric: new cloudwatch.Metric({
        namespace: 'AWS/ApiGatewayV2',
        metricName: '4XXError',
        dimensionsMap: {
          ApiId: apiStack.httpApi.httpApiId,
        },
        period: cdk.Duration.minutes(5),
        statistic: 'Sum',
      }),
      threshold: 50,
      evaluationPeriods: 2,
      treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
    });

    // HTTP API 5XX errors
    const api5xxAlarm = new cloudwatch.Alarm(this, 'HttpApi5XXErrorAlarm', {
      alarmName: 'TelehealthHttpAPI-5XXErrors',
      alarmDescription: 'Alarm for HTTP API 5XX errors',
      metric: new cloudwatch.Metric({
        namespace: 'AWS/ApiGatewayV2',
        metricName: '5XXError',
        dimensionsMap: {
          ApiId: apiStack.httpApi.httpApiId,
        },
        period: cdk.Duration.minutes(5),
        statistic: 'Sum',
      }),
      threshold: config.monitoring.errorThreshold,
      evaluationPeriods: 2,
      treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
    });

    // HTTP API latency
    const apiLatencyAlarm = new cloudwatch.Alarm(this, 'HttpApiLatencyAlarm', {
      alarmName: 'TelehealthHttpAPI-HighLatency',
      alarmDescription: 'Alarm for HTTP API high latency',
      metric: new cloudwatch.Metric({
        namespace: 'AWS/ApiGatewayV2',
        metricName: 'IntegrationLatency',
        dimensionsMap: {
          ApiId: apiStack.httpApi.httpApiId,
        },
        period: cdk.Duration.minutes(5),
        statistic: 'Average',
      }),
      threshold: config.monitoring.latencyThreshold,
      evaluationPeriods: 3,
      treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
    });

    // Add alarm actions if SNS topic exists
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

    // API Gateway metrics
    const apiMetricsWidget = new cloudwatch.GraphWidget({
      title: 'API Gateway Metrics',
      left: [
        new cloudwatch.Metric({
          namespace: 'AWS/ApiGatewayV2',
          metricName: 'Count',
          dimensionsMap: {
            ApiId: apiStack.httpApi.httpApiId,
          },
          statistic: 'Sum',
        }),
      ],
      right: [
        new cloudwatch.Metric({
          namespace: 'AWS/ApiGatewayV2',
          metricName: 'IntegrationLatency',
          dimensionsMap: {
            ApiId: apiStack.httpApi.httpApiId,
          },
          statistic: 'Average',
        }),
      ],
    });

    // Lambda metrics
    const lambdaMetricsWidget = new cloudwatch.GraphWidget({
      title: 'Lambda Function Metrics',
      left: [
        apiStack.doctorBasicInfoFunction.metricInvocations(),
        apiStack.doctorProfileFunction.metricInvocations(),
        apiStack.consultationServicesFunction.metricInvocations(),
        apiStack.doctorAvailabilityFunction.metricInvocations(),
      ],
      right: [
        apiStack.doctorBasicInfoFunction.metricErrors(),
        apiStack.doctorProfileFunction.metricErrors(),
        apiStack.consultationServicesFunction.metricErrors(),
        apiStack.doctorAvailabilityFunction.metricErrors(),
      ],
    });

    // Error rate widget
    const errorRateWidget = new cloudwatch.GraphWidget({
      title: 'Error Rates',
      left: [
        new cloudwatch.Metric({
          namespace: 'AWS/ApiGatewayV2',
          metricName: '4XXError',
          dimensionsMap: {
            ApiId: apiStack.httpApi.httpApiId,
          },
          statistic: 'Sum',
        }),
        new cloudwatch.Metric({
          namespace: 'AWS/ApiGatewayV2',
          metricName: '5XXError',
          dimensionsMap: {
            ApiId: apiStack.httpApi.httpApiId,
          },
          statistic: 'Sum',
        }),
      ],
    });

    dashboard.addWidgets(
      apiMetricsWidget,
      lambdaMetricsWidget,
      errorRateWidget
    );

    // Output dashboard URL
    new cdk.CfnOutput(this, 'DashboardUrl', {
      value: `https://${this.region}.console.aws.amazon.com/cloudwatch/home?region=${this.region}#dashboards:name=${dashboard.dashboardName}`,
      exportName: `${environment}-dashboard-url`,
    });
  }
}