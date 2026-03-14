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
export interface MonitoringStackProps extends cdk.StackProps {
  environment: string;
  config: EnvironmentConfig;
  httpApiId: string; // passed as a plain string to avoid cross-stack ref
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

    const { environment, config, httpApiId } = props;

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

    this.createLambdaAlarms(lambdaDescriptors, config);
    this.createApiGatewayAlarms(httpApiId, config);
    this.createDashboard(lambdaDescriptors, httpApiId, environment);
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
  ): void {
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
    httpApiId: string,
    environment: string,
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

    dashboard.addWidgets(apiMetricsWidget, errorRateWidget, coreLambdaWidget, coreLambdaErrorsWidget, searchLambdaWidget);

    new cdk.CfnOutput(this, 'DashboardUrl', {
      value: `https://${this.region}.console.aws.amazon.com/cloudwatch/home?region=${this.region}#dashboards:name=${dashboard.dashboardName}`,
      exportName: `${environment}-dashboard-url`,
    });
  }
}