"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || function (mod) {
    if (mod && mod.__esModule) return mod;
    var result = {};
    if (mod != null) for (var k in mod) if (k !== "default" && Object.prototype.hasOwnProperty.call(mod, k)) __createBinding(result, mod, k);
    __setModuleDefault(result, mod);
    return result;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.MonitoringStack = void 0;
const cdk = __importStar(require("aws-cdk-lib"));
const cloudwatch = __importStar(require("aws-cdk-lib/aws-cloudwatch"));
const sns = __importStar(require("aws-cdk-lib/aws-sns"));
const subscriptions = __importStar(require("aws-cdk-lib/aws-sns-subscriptions"));
const actions = __importStar(require("aws-cdk-lib/aws-cloudwatch-actions"));
class MonitoringStack extends cdk.Stack {
    constructor(scope, id, props) {
        super(scope, id, props);
        const { environment, config, apiStack } = props;
        // SNS topic for alarm notifications (if email configured)
        if (config.monitoring.alarmNotificationEmail) {
            this.alarmTopic = new sns.Topic(this, 'AlarmTopic', {
                topicName: `telehealth-alarms-${environment}`,
                displayName: `Telehealth Alarms - ${environment.toUpperCase()}`,
            });
            this.alarmTopic.addSubscription(new subscriptions.EmailSubscription(config.monitoring.alarmNotificationEmail));
        }
        // Create alarms and dashboard
        this.createLambdaAlarms(apiStack, config);
        this.createApiGatewayAlarms(apiStack, config);
        this.createDashboard(apiStack, environment);
    }
    createLambdaAlarms(apiStack, config) {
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
    createApiGatewayAlarms(apiStack, config) {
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
    createDashboard(apiStack, environment) {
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
        dashboard.addWidgets(apiMetricsWidget, errorRateWidget, coreLambdaWidget, coreLambdaErrorsWidget, searchLambdaWidget, chatbotLambdaWidget);
        new cdk.CfnOutput(this, 'DashboardUrl', {
            value: `https://${this.region}.console.aws.amazon.com/cloudwatch/home?region=${this.region}#dashboards:name=${dashboard.dashboardName}`,
            exportName: `${environment}-dashboard-url`,
        });
    }
}
exports.MonitoringStack = MonitoringStack;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoibW9uaXRvcmluZy1zdGFjay5qcyIsInNvdXJjZVJvb3QiOiIiLCJzb3VyY2VzIjpbIi4uL21vbml0b3Jpbmctc3RhY2sudHMiXSwibmFtZXMiOltdLCJtYXBwaW5ncyI6Ijs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7QUFBQSxpREFBbUM7QUFDbkMsdUVBQXlEO0FBQ3pELHlEQUEyQztBQUMzQyxpRkFBbUU7QUFDbkUsNEVBQThEO0FBVzlELE1BQWEsZUFBZ0IsU0FBUSxHQUFHLENBQUMsS0FBSztJQUc1QyxZQUFZLEtBQWdCLEVBQUUsRUFBVSxFQUFFLEtBQTJCO1FBQ25FLEtBQUssQ0FBQyxLQUFLLEVBQUUsRUFBRSxFQUFFLEtBQUssQ0FBQyxDQUFDO1FBRXhCLE1BQU0sRUFBRSxXQUFXLEVBQUUsTUFBTSxFQUFFLFFBQVEsRUFBRSxHQUFHLEtBQUssQ0FBQztRQUVoRCwwREFBMEQ7UUFDMUQsSUFBSSxNQUFNLENBQUMsVUFBVSxDQUFDLHNCQUFzQixFQUFFO1lBQzVDLElBQUksQ0FBQyxVQUFVLEdBQUcsSUFBSSxHQUFHLENBQUMsS0FBSyxDQUFDLElBQUksRUFBRSxZQUFZLEVBQUU7Z0JBQ2xELFNBQVMsRUFBRSxxQkFBcUIsV0FBVyxFQUFFO2dCQUM3QyxXQUFXLEVBQUUsdUJBQXVCLFdBQVcsQ0FBQyxXQUFXLEVBQUUsRUFBRTthQUNoRSxDQUFDLENBQUM7WUFFSCxJQUFJLENBQUMsVUFBVSxDQUFDLGVBQWUsQ0FDN0IsSUFBSSxhQUFhLENBQUMsaUJBQWlCLENBQUMsTUFBTSxDQUFDLFVBQVUsQ0FBQyxzQkFBc0IsQ0FBQyxDQUM5RSxDQUFDO1NBQ0g7UUFFRCw4QkFBOEI7UUFDOUIsSUFBSSxDQUFDLGtCQUFrQixDQUFDLFFBQVEsRUFBRSxNQUFNLENBQUMsQ0FBQztRQUMxQyxJQUFJLENBQUMsc0JBQXNCLENBQUMsUUFBUSxFQUFFLE1BQU0sQ0FBQyxDQUFDO1FBQzlDLElBQUksQ0FBQyxlQUFlLENBQUMsUUFBUSxFQUFFLFdBQVcsQ0FBQyxDQUFDO0lBQzlDLENBQUM7SUFFTyxrQkFBa0IsQ0FBQyxRQUFrQixFQUFFLE1BQXlCO1FBQ3RFLE1BQU0sZUFBZSxHQUFHO1lBQ3RCLEVBQUUsSUFBSSxFQUFFLFNBQVMsRUFBRSxJQUFJLEVBQUUsUUFBUSxDQUFDLGVBQWUsRUFBRTtZQUNuRCxFQUFFLElBQUksRUFBRSxZQUFZLEVBQUUsSUFBSSxFQUFFLFFBQVEsQ0FBQyxrQkFBa0IsRUFBRTtZQUN6RCxFQUFFLElBQUksRUFBRSxrQkFBa0IsRUFBRSxJQUFJLEVBQUUsUUFBUSxDQUFDLHdCQUF3QixFQUFFO1lBQ3JFLEVBQUUsSUFBSSxFQUFFLHVCQUF1QixFQUFFLElBQUksRUFBRSxRQUFRLENBQUMsNkJBQTZCLEVBQUU7WUFDL0UsRUFBRSxJQUFJLEVBQUUsaUJBQWlCLEVBQUUsSUFBSSxFQUFFLFFBQVEsQ0FBQyx1QkFBdUIsRUFBRTtZQUNuRSxFQUFFLElBQUksRUFBRSxzQkFBc0IsRUFBRSxJQUFJLEVBQUUsUUFBUSxDQUFDLDRCQUE0QixFQUFFO1lBQzdFLEVBQUUsSUFBSSxFQUFFLHNCQUFzQixFQUFFLElBQUksRUFBRSxRQUFRLENBQUMsNEJBQTRCLEVBQUU7WUFDN0UsRUFBRSxJQUFJLEVBQUUsY0FBYyxFQUFFLElBQUksRUFBRSxRQUFRLENBQUMsb0JBQW9CLEVBQUU7WUFDN0QsRUFBRSxJQUFJLEVBQUUsZUFBZSxFQUFFLElBQUksRUFBRSxRQUFRLENBQUMscUJBQXFCLEVBQUU7WUFDL0QsRUFBRSxJQUFJLEVBQUUsU0FBUyxFQUFFLElBQUksRUFBRSxRQUFRLENBQUMsZUFBZSxFQUFFO1lBQ25ELEVBQUUsSUFBSSxFQUFFLGtCQUFrQixFQUFFLElBQUksRUFBRSxRQUFRLENBQUMsd0JBQXdCLEVBQUU7U0FDdEUsQ0FBQztRQUVGLGVBQWUsQ0FBQyxPQUFPLENBQUMsQ0FBQyxFQUFFLElBQUksRUFBRSxJQUFJLEVBQUUsRUFBRSxFQUFFO1lBQ3pDLG1CQUFtQjtZQUNuQixNQUFNLFVBQVUsR0FBRyxJQUFJLFVBQVUsQ0FBQyxLQUFLLENBQUMsSUFBSSxFQUFFLEdBQUcsSUFBSSxZQUFZLEVBQUU7Z0JBQ2pFLFNBQVMsRUFBRSxHQUFHLElBQUksZUFBZTtnQkFDakMsZ0JBQWdCLEVBQUUsYUFBYSxJQUFJLGdCQUFnQjtnQkFDbkQsTUFBTSxFQUFFLElBQUksQ0FBQyxZQUFZLENBQUM7b0JBQ3hCLE1BQU0sRUFBRSxHQUFHLENBQUMsUUFBUSxDQUFDLE9BQU8sQ0FBQyxDQUFDLENBQUM7b0JBQy9CLFNBQVMsRUFBRSxLQUFLO2lCQUNqQixDQUFDO2dCQUNGLFNBQVMsRUFBRSxNQUFNLENBQUMsVUFBVSxDQUFDLGNBQWM7Z0JBQzNDLGlCQUFpQixFQUFFLENBQUM7Z0JBQ3BCLGdCQUFnQixFQUFFLFVBQVUsQ0FBQyxnQkFBZ0IsQ0FBQyxhQUFhO2FBQzVELENBQUMsQ0FBQztZQUVILGtDQUFrQztZQUNsQyxNQUFNLGFBQWEsR0FBRyxJQUFJLFVBQVUsQ0FBQyxLQUFLLENBQUMsSUFBSSxFQUFFLEdBQUcsSUFBSSxlQUFlLEVBQUU7Z0JBQ3ZFLFNBQVMsRUFBRSxHQUFHLElBQUksaUJBQWlCO2dCQUNuQyxnQkFBZ0IsRUFBRSxhQUFhLElBQUksdUJBQXVCO2dCQUMxRCxNQUFNLEVBQUUsSUFBSSxDQUFDLGNBQWMsQ0FBQztvQkFDMUIsTUFBTSxFQUFFLEdBQUcsQ0FBQyxRQUFRLENBQUMsT0FBTyxDQUFDLENBQUMsQ0FBQztvQkFDL0IsU0FBUyxFQUFFLFNBQVM7aUJBQ3JCLENBQUM7Z0JBQ0YsU0FBUyxFQUFFLE1BQU0sQ0FBQyxNQUFNLENBQUMsT0FBTyxHQUFHLElBQUksR0FBRyxHQUFHO2dCQUM3QyxpQkFBaUIsRUFBRSxDQUFDO2dCQUNwQixnQkFBZ0IsRUFBRSxVQUFVLENBQUMsZ0JBQWdCLENBQUMsYUFBYTthQUM1RCxDQUFDLENBQUM7WUFFSCxpQkFBaUI7WUFDakIsTUFBTSxhQUFhLEdBQUcsSUFBSSxVQUFVLENBQUMsS0FBSyxDQUFDLElBQUksRUFBRSxHQUFHLElBQUksZUFBZSxFQUFFO2dCQUN2RSxTQUFTLEVBQUUsR0FBRyxJQUFJLGtCQUFrQjtnQkFDcEMsZ0JBQWdCLEVBQUUsYUFBYSxJQUFJLG1CQUFtQjtnQkFDdEQsTUFBTSxFQUFFLElBQUksQ0FBQyxlQUFlLENBQUM7b0JBQzNCLE1BQU0sRUFBRSxHQUFHLENBQUMsUUFBUSxDQUFDLE9BQU8sQ0FBQyxDQUFDLENBQUM7b0JBQy9CLFNBQVMsRUFBRSxLQUFLO2lCQUNqQixDQUFDO2dCQUNGLFNBQVMsRUFBRSxDQUFDO2dCQUNaLGlCQUFpQixFQUFFLENBQUM7Z0JBQ3BCLGdCQUFnQixFQUFFLFVBQVUsQ0FBQyxnQkFBZ0IsQ0FBQyxhQUFhO2FBQzVELENBQUMsQ0FBQztZQUVILElBQUksSUFBSSxDQUFDLFVBQVUsRUFBRTtnQkFDbkIsTUFBTSxXQUFXLEdBQUcsSUFBSSxPQUFPLENBQUMsU0FBUyxDQUFDLElBQUksQ0FBQyxVQUFVLENBQUMsQ0FBQztnQkFDM0QsVUFBVSxDQUFDLGNBQWMsQ0FBQyxXQUFXLENBQUMsQ0FBQztnQkFDdkMsYUFBYSxDQUFDLGNBQWMsQ0FBQyxXQUFXLENBQUMsQ0FBQztnQkFDMUMsYUFBYSxDQUFDLGNBQWMsQ0FBQyxXQUFXLENBQUMsQ0FBQzthQUMzQztRQUNILENBQUMsQ0FBQyxDQUFDO0lBQ0wsQ0FBQztJQUVPLHNCQUFzQixDQUFDLFFBQWtCLEVBQUUsTUFBeUI7UUFDMUUsTUFBTSxXQUFXLEdBQUcsSUFBSSxVQUFVLENBQUMsS0FBSyxDQUFDLElBQUksRUFBRSxzQkFBc0IsRUFBRTtZQUNyRSxTQUFTLEVBQUUsNkJBQTZCO1lBQ3hDLGdCQUFnQixFQUFFLCtCQUErQjtZQUNqRCxNQUFNLEVBQUUsSUFBSSxVQUFVLENBQUMsTUFBTSxDQUFDO2dCQUM1QixTQUFTLEVBQUUsa0JBQWtCO2dCQUM3QixVQUFVLEVBQUUsVUFBVTtnQkFDdEIsYUFBYSxFQUFFLEVBQUUsS0FBSyxFQUFFLFFBQVEsQ0FBQyxPQUFPLENBQUMsU0FBUyxFQUFFO2dCQUNwRCxNQUFNLEVBQUUsR0FBRyxDQUFDLFFBQVEsQ0FBQyxPQUFPLENBQUMsQ0FBQyxDQUFDO2dCQUMvQixTQUFTLEVBQUUsS0FBSzthQUNqQixDQUFDO1lBQ0YsU0FBUyxFQUFFLEVBQUU7WUFDYixpQkFBaUIsRUFBRSxDQUFDO1lBQ3BCLGdCQUFnQixFQUFFLFVBQVUsQ0FBQyxnQkFBZ0IsQ0FBQyxhQUFhO1NBQzVELENBQUMsQ0FBQztRQUVILE1BQU0sV0FBVyxHQUFHLElBQUksVUFBVSxDQUFDLEtBQUssQ0FBQyxJQUFJLEVBQUUsc0JBQXNCLEVBQUU7WUFDckUsU0FBUyxFQUFFLDZCQUE2QjtZQUN4QyxnQkFBZ0IsRUFBRSwrQkFBK0I7WUFDakQsTUFBTSxFQUFFLElBQUksVUFBVSxDQUFDLE1BQU0sQ0FBQztnQkFDNUIsU0FBUyxFQUFFLGtCQUFrQjtnQkFDN0IsVUFBVSxFQUFFLFVBQVU7Z0JBQ3RCLGFBQWEsRUFBRSxFQUFFLEtBQUssRUFBRSxRQUFRLENBQUMsT0FBTyxDQUFDLFNBQVMsRUFBRTtnQkFDcEQsTUFBTSxFQUFFLEdBQUcsQ0FBQyxRQUFRLENBQUMsT0FBTyxDQUFDLENBQUMsQ0FBQztnQkFDL0IsU0FBUyxFQUFFLEtBQUs7YUFDakIsQ0FBQztZQUNGLFNBQVMsRUFBRSxNQUFNLENBQUMsVUFBVSxDQUFDLGNBQWM7WUFDM0MsaUJBQWlCLEVBQUUsQ0FBQztZQUNwQixnQkFBZ0IsRUFBRSxVQUFVLENBQUMsZ0JBQWdCLENBQUMsYUFBYTtTQUM1RCxDQUFDLENBQUM7UUFFSCxNQUFNLGVBQWUsR0FBRyxJQUFJLFVBQVUsQ0FBQyxLQUFLLENBQUMsSUFBSSxFQUFFLHFCQUFxQixFQUFFO1lBQ3hFLFNBQVMsRUFBRSwrQkFBK0I7WUFDMUMsZ0JBQWdCLEVBQUUsaUNBQWlDO1lBQ25ELE1BQU0sRUFBRSxJQUFJLFVBQVUsQ0FBQyxNQUFNLENBQUM7Z0JBQzVCLFNBQVMsRUFBRSxrQkFBa0I7Z0JBQzdCLFVBQVUsRUFBRSxvQkFBb0I7Z0JBQ2hDLGFBQWEsRUFBRSxFQUFFLEtBQUssRUFBRSxRQUFRLENBQUMsT0FBTyxDQUFDLFNBQVMsRUFBRTtnQkFDcEQsTUFBTSxFQUFFLEdBQUcsQ0FBQyxRQUFRLENBQUMsT0FBTyxDQUFDLENBQUMsQ0FBQztnQkFDL0IsU0FBUyxFQUFFLFNBQVM7YUFDckIsQ0FBQztZQUNGLFNBQVMsRUFBRSxNQUFNLENBQUMsVUFBVSxDQUFDLGdCQUFnQjtZQUM3QyxpQkFBaUIsRUFBRSxDQUFDO1lBQ3BCLGdCQUFnQixFQUFFLFVBQVUsQ0FBQyxnQkFBZ0IsQ0FBQyxhQUFhO1NBQzVELENBQUMsQ0FBQztRQUVILElBQUksSUFBSSxDQUFDLFVBQVUsRUFBRTtZQUNuQixNQUFNLFdBQVcsR0FBRyxJQUFJLE9BQU8sQ0FBQyxTQUFTLENBQUMsSUFBSSxDQUFDLFVBQVUsQ0FBQyxDQUFDO1lBQzNELFdBQVcsQ0FBQyxjQUFjLENBQUMsV0FBVyxDQUFDLENBQUM7WUFDeEMsV0FBVyxDQUFDLGNBQWMsQ0FBQyxXQUFXLENBQUMsQ0FBQztZQUN4QyxlQUFlLENBQUMsY0FBYyxDQUFDLFdBQVcsQ0FBQyxDQUFDO1NBQzdDO0lBQ0gsQ0FBQztJQUVPLGVBQWUsQ0FBQyxRQUFrQixFQUFFLFdBQW1CO1FBQzdELE1BQU0sU0FBUyxHQUFHLElBQUksVUFBVSxDQUFDLFNBQVMsQ0FBQyxJQUFJLEVBQUUscUJBQXFCLEVBQUU7WUFDdEUsYUFBYSxFQUFFLGNBQWMsV0FBVyxFQUFFO1NBQzNDLENBQUMsQ0FBQztRQUVILDhCQUE4QjtRQUM5QixNQUFNLGdCQUFnQixHQUFHLElBQUksVUFBVSxDQUFDLFdBQVcsQ0FBQztZQUNsRCxLQUFLLEVBQUUsa0NBQWtDO1lBQ3pDLEtBQUssRUFBRSxFQUFFO1lBQ1QsSUFBSSxFQUFFO2dCQUNKLElBQUksVUFBVSxDQUFDLE1BQU0sQ0FBQztvQkFDcEIsU0FBUyxFQUFFLGtCQUFrQjtvQkFDN0IsVUFBVSxFQUFFLE9BQU87b0JBQ25CLGFBQWEsRUFBRSxFQUFFLEtBQUssRUFBRSxRQUFRLENBQUMsT0FBTyxDQUFDLFNBQVMsRUFBRTtvQkFDcEQsU0FBUyxFQUFFLEtBQUs7b0JBQ2hCLEtBQUssRUFBRSxlQUFlO2lCQUN2QixDQUFDO2FBQ0g7WUFDRCxLQUFLLEVBQUU7Z0JBQ0wsSUFBSSxVQUFVLENBQUMsTUFBTSxDQUFDO29CQUNwQixTQUFTLEVBQUUsa0JBQWtCO29CQUM3QixVQUFVLEVBQUUsb0JBQW9CO29CQUNoQyxhQUFhLEVBQUUsRUFBRSxLQUFLLEVBQUUsUUFBUSxDQUFDLE9BQU8sQ0FBQyxTQUFTLEVBQUU7b0JBQ3BELFNBQVMsRUFBRSxTQUFTO29CQUNwQixLQUFLLEVBQUUsa0JBQWtCO2lCQUMxQixDQUFDO2FBQ0g7U0FDRixDQUFDLENBQUM7UUFFSCxNQUFNLGVBQWUsR0FBRyxJQUFJLFVBQVUsQ0FBQyxXQUFXLENBQUM7WUFDakQsS0FBSyxFQUFFLDJCQUEyQjtZQUNsQyxLQUFLLEVBQUUsRUFBRTtZQUNULElBQUksRUFBRTtnQkFDSixJQUFJLFVBQVUsQ0FBQyxNQUFNLENBQUM7b0JBQ3BCLFNBQVMsRUFBRSxrQkFBa0I7b0JBQzdCLFVBQVUsRUFBRSxVQUFVO29CQUN0QixhQUFhLEVBQUUsRUFBRSxLQUFLLEVBQUUsUUFBUSxDQUFDLE9BQU8sQ0FBQyxTQUFTLEVBQUU7b0JBQ3BELFNBQVMsRUFBRSxLQUFLO29CQUNoQixLQUFLLEVBQUUsWUFBWTtpQkFDcEIsQ0FBQztnQkFDRixJQUFJLFVBQVUsQ0FBQyxNQUFNLENBQUM7b0JBQ3BCLFNBQVMsRUFBRSxrQkFBa0I7b0JBQzdCLFVBQVUsRUFBRSxVQUFVO29CQUN0QixhQUFhLEVBQUUsRUFBRSxLQUFLLEVBQUUsUUFBUSxDQUFDLE9BQU8sQ0FBQyxTQUFTLEVBQUU7b0JBQ3BELFNBQVMsRUFBRSxLQUFLO29CQUNoQixLQUFLLEVBQUUsWUFBWTtpQkFDcEIsQ0FBQzthQUNIO1NBQ0YsQ0FBQyxDQUFDO1FBRUgsaUNBQWlDO1FBQ2pDLE1BQU0sZ0JBQWdCLEdBQUcsSUFBSSxVQUFVLENBQUMsV0FBVyxDQUFDO1lBQ2xELEtBQUssRUFBRSx5QkFBeUI7WUFDaEMsS0FBSyxFQUFFLEVBQUU7WUFDVCxJQUFJLEVBQUU7Z0JBQ0osUUFBUSxDQUFDLGVBQWUsQ0FBQyxpQkFBaUIsQ0FBQyxFQUFFLEtBQUssRUFBRSxTQUFTLEVBQUUsQ0FBQztnQkFDaEUsUUFBUSxDQUFDLGtCQUFrQixDQUFDLGlCQUFpQixDQUFDLEVBQUUsS0FBSyxFQUFFLFlBQVksRUFBRSxDQUFDO2dCQUN0RSxRQUFRLENBQUMsb0JBQW9CLENBQUMsaUJBQWlCLENBQUMsRUFBRSxLQUFLLEVBQUUsY0FBYyxFQUFFLENBQUM7Z0JBQzFFLFFBQVEsQ0FBQyxxQkFBcUIsQ0FBQyxpQkFBaUIsQ0FBQyxFQUFFLEtBQUssRUFBRSxnQkFBZ0IsRUFBRSxDQUFDO2FBQzlFO1NBQ0YsQ0FBQyxDQUFDO1FBRUgsTUFBTSxzQkFBc0IsR0FBRyxJQUFJLFVBQVUsQ0FBQyxXQUFXLENBQUM7WUFDeEQsS0FBSyxFQUFFLG9CQUFvQjtZQUMzQixLQUFLLEVBQUUsRUFBRTtZQUNULElBQUksRUFBRTtnQkFDSixRQUFRLENBQUMsZUFBZSxDQUFDLFlBQVksQ0FBQyxFQUFFLEtBQUssRUFBRSxTQUFTLEVBQUUsQ0FBQztnQkFDM0QsUUFBUSxDQUFDLGtCQUFrQixDQUFDLFlBQVksQ0FBQyxFQUFFLEtBQUssRUFBRSxZQUFZLEVBQUUsQ0FBQztnQkFDakUsUUFBUSxDQUFDLG9CQUFvQixDQUFDLFlBQVksQ0FBQyxFQUFFLEtBQUssRUFBRSxjQUFjLEVBQUUsQ0FBQztnQkFDckUsUUFBUSxDQUFDLHFCQUFxQixDQUFDLFlBQVksQ0FBQyxFQUFFLEtBQUssRUFBRSxnQkFBZ0IsRUFBRSxDQUFDO2FBQ3pFO1NBQ0YsQ0FBQyxDQUFDO1FBRUgseUNBQXlDO1FBQ3pDLE1BQU0sa0JBQWtCLEdBQUcsSUFBSSxVQUFVLENBQUMsV0FBVyxDQUFDO1lBQ3BELEtBQUssRUFBRSxxQ0FBcUM7WUFDNUMsS0FBSyxFQUFFLEVBQUU7WUFDVCxJQUFJLEVBQUU7Z0JBQ0osUUFBUSxDQUFDLHVCQUF1QixDQUFDLGlCQUFpQixDQUFDLEVBQUUsS0FBSyxFQUFFLFFBQVEsRUFBRSxDQUFDO2dCQUN2RSxRQUFRLENBQUMsNEJBQTRCLENBQUMsaUJBQWlCLENBQUMsRUFBRSxLQUFLLEVBQUUsYUFBYSxFQUFFLENBQUM7Z0JBQ2pGLFFBQVEsQ0FBQyx3QkFBd0IsQ0FBQyxpQkFBaUIsQ0FBQyxFQUFFLEtBQUssRUFBRSxTQUFTLEVBQUUsQ0FBQztnQkFDekUsUUFBUSxDQUFDLDZCQUE2QixDQUFDLGlCQUFpQixDQUFDLEVBQUUsS0FBSyxFQUFFLGNBQWMsRUFBRSxDQUFDO2FBQ3BGO1NBQ0YsQ0FBQyxDQUFDO1FBRUgsTUFBTSxtQkFBbUIsR0FBRyxJQUFJLFVBQVUsQ0FBQyxXQUFXLENBQUM7WUFDckQsS0FBSyxFQUFFLHdCQUF3QjtZQUMvQixLQUFLLEVBQUUsRUFBRTtZQUNULElBQUksRUFBRTtnQkFDSixRQUFRLENBQUMsZUFBZSxDQUFDLGlCQUFpQixDQUFDLEVBQUUsS0FBSyxFQUFFLGdCQUFnQixFQUFFLENBQUM7Z0JBQ3ZFLFFBQVEsQ0FBQyx3QkFBd0IsQ0FBQyxpQkFBaUIsQ0FBQyxFQUFFLEtBQUssRUFBRSxjQUFjLEVBQUUsQ0FBQzthQUMvRTtZQUNELEtBQUssRUFBRTtnQkFDTCxRQUFRLENBQUMsZUFBZSxDQUFDLFlBQVksQ0FBQyxFQUFFLEtBQUssRUFBRSxnQkFBZ0IsRUFBRSxDQUFDO2dCQUNsRSxRQUFRLENBQUMsd0JBQXdCLENBQUMsWUFBWSxDQUFDLEVBQUUsS0FBSyxFQUFFLFdBQVcsRUFBRSxDQUFDO2FBQ3ZFO1NBQ0YsQ0FBQyxDQUFDO1FBRUgsU0FBUyxDQUFDLFVBQVUsQ0FDbEIsZ0JBQWdCLEVBQ2hCLGVBQWUsRUFDZixnQkFBZ0IsRUFDaEIsc0JBQXNCLEVBQ3RCLGtCQUFrQixFQUNsQixtQkFBbUIsQ0FDcEIsQ0FBQztRQUVGLElBQUksR0FBRyxDQUFDLFNBQVMsQ0FBQyxJQUFJLEVBQUUsY0FBYyxFQUFFO1lBQ3RDLEtBQUssRUFBRSxXQUFXLElBQUksQ0FBQyxNQUFNLGtEQUFrRCxJQUFJLENBQUMsTUFBTSxvQkFBb0IsU0FBUyxDQUFDLGFBQWEsRUFBRTtZQUN2SSxVQUFVLEVBQUUsR0FBRyxXQUFXLGdCQUFnQjtTQUMzQyxDQUFDLENBQUM7SUFDTCxDQUFDO0NBQ0Y7QUFoUUQsMENBZ1FDIiwic291cmNlc0NvbnRlbnQiOlsiaW1wb3J0ICogYXMgY2RrIGZyb20gJ2F3cy1jZGstbGliJztcbmltcG9ydCAqIGFzIGNsb3Vkd2F0Y2ggZnJvbSAnYXdzLWNkay1saWIvYXdzLWNsb3Vkd2F0Y2gnO1xuaW1wb3J0ICogYXMgc25zIGZyb20gJ2F3cy1jZGstbGliL2F3cy1zbnMnO1xuaW1wb3J0ICogYXMgc3Vic2NyaXB0aW9ucyBmcm9tICdhd3MtY2RrLWxpYi9hd3Mtc25zLXN1YnNjcmlwdGlvbnMnO1xuaW1wb3J0ICogYXMgYWN0aW9ucyBmcm9tICdhd3MtY2RrLWxpYi9hd3MtY2xvdWR3YXRjaC1hY3Rpb25zJztcbmltcG9ydCB7IENvbnN0cnVjdCB9IGZyb20gJ2NvbnN0cnVjdHMnO1xuaW1wb3J0IHsgQXBpU3RhY2sgfSBmcm9tICcuL2FwaS1zdGFjayc7XG5pbXBvcnQgeyBFbnZpcm9ubWVudENvbmZpZyB9IGZyb20gJy4uL2NvbmZpZy9lbnZpcm9ubWVudCc7XG5cbmV4cG9ydCBpbnRlcmZhY2UgTW9uaXRvcmluZ1N0YWNrUHJvcHMgZXh0ZW5kcyBjZGsuU3RhY2tQcm9wcyB7XG4gIGVudmlyb25tZW50OiBzdHJpbmc7XG4gIGNvbmZpZzogRW52aXJvbm1lbnRDb25maWc7XG4gIGFwaVN0YWNrOiBBcGlTdGFjaztcbn1cblxuZXhwb3J0IGNsYXNzIE1vbml0b3JpbmdTdGFjayBleHRlbmRzIGNkay5TdGFjayB7XG4gIHB1YmxpYyByZWFkb25seSBhbGFybVRvcGljPzogc25zLlRvcGljO1xuXG4gIGNvbnN0cnVjdG9yKHNjb3BlOiBDb25zdHJ1Y3QsIGlkOiBzdHJpbmcsIHByb3BzOiBNb25pdG9yaW5nU3RhY2tQcm9wcykge1xuICAgIHN1cGVyKHNjb3BlLCBpZCwgcHJvcHMpO1xuXG4gICAgY29uc3QgeyBlbnZpcm9ubWVudCwgY29uZmlnLCBhcGlTdGFjayB9ID0gcHJvcHM7XG5cbiAgICAvLyBTTlMgdG9waWMgZm9yIGFsYXJtIG5vdGlmaWNhdGlvbnMgKGlmIGVtYWlsIGNvbmZpZ3VyZWQpXG4gICAgaWYgKGNvbmZpZy5tb25pdG9yaW5nLmFsYXJtTm90aWZpY2F0aW9uRW1haWwpIHtcbiAgICAgIHRoaXMuYWxhcm1Ub3BpYyA9IG5ldyBzbnMuVG9waWModGhpcywgJ0FsYXJtVG9waWMnLCB7XG4gICAgICAgIHRvcGljTmFtZTogYHRlbGVoZWFsdGgtYWxhcm1zLSR7ZW52aXJvbm1lbnR9YCxcbiAgICAgICAgZGlzcGxheU5hbWU6IGBUZWxlaGVhbHRoIEFsYXJtcyAtICR7ZW52aXJvbm1lbnQudG9VcHBlckNhc2UoKX1gLFxuICAgICAgfSk7XG5cbiAgICAgIHRoaXMuYWxhcm1Ub3BpYy5hZGRTdWJzY3JpcHRpb24oXG4gICAgICAgIG5ldyBzdWJzY3JpcHRpb25zLkVtYWlsU3Vic2NyaXB0aW9uKGNvbmZpZy5tb25pdG9yaW5nLmFsYXJtTm90aWZpY2F0aW9uRW1haWwpXG4gICAgICApO1xuICAgIH1cblxuICAgIC8vIENyZWF0ZSBhbGFybXMgYW5kIGRhc2hib2FyZFxuICAgIHRoaXMuY3JlYXRlTGFtYmRhQWxhcm1zKGFwaVN0YWNrLCBjb25maWcpO1xuICAgIHRoaXMuY3JlYXRlQXBpR2F0ZXdheUFsYXJtcyhhcGlTdGFjaywgY29uZmlnKTtcbiAgICB0aGlzLmNyZWF0ZURhc2hib2FyZChhcGlTdGFjaywgZW52aXJvbm1lbnQpO1xuICB9XG5cbiAgcHJpdmF0ZSBjcmVhdGVMYW1iZGFBbGFybXMoYXBpU3RhY2s6IEFwaVN0YWNrLCBjb25maWc6IEVudmlyb25tZW50Q29uZmlnKTogdm9pZCB7XG4gICAgY29uc3QgbGFtYmRhRnVuY3Rpb25zID0gW1xuICAgICAgeyBuYW1lOiAnQ2xpZW50cycsIGZ1bmM6IGFwaVN0YWNrLmNsaWVudHNGdW5jdGlvbiB9LFxuICAgICAgeyBuYW1lOiAnVGhlcmFwaXN0cycsIGZ1bmM6IGFwaVN0YWNrLnRoZXJhcGlzdHNGdW5jdGlvbiB9LFxuICAgICAgeyBuYW1lOiAnVGhlcmFwaXN0UHJvZmlsZScsIGZ1bmM6IGFwaVN0YWNrLnRoZXJhcGlzdFByb2ZpbGVGdW5jdGlvbiB9LFxuICAgICAgeyBuYW1lOiAnVGhlcmFwaXN0QXZhaWxhYmlsaXR5JywgZnVuYzogYXBpU3RhY2sudGhlcmFwaXN0QXZhaWxhYmlsaXR5RnVuY3Rpb24gfSxcbiAgICAgIHsgbmFtZTogJ1RoZXJhcGlzdFNlYXJjaCcsIGZ1bmM6IGFwaVN0YWNrLnRoZXJhcGlzdFNlYXJjaEZ1bmN0aW9uIH0sXG4gICAgICB7IG5hbWU6ICdUaGVyYXBpc3RBZ2dyZWdhdGlvbicsIGZ1bmM6IGFwaVN0YWNrLnRoZXJhcGlzdEFnZ3JlZ2F0aW9uRnVuY3Rpb24gfSxcbiAgICAgIHsgbmFtZTogJ0NvbnN1bHRhdGlvblNlcnZpY2VzJywgZnVuYzogYXBpU3RhY2suY29uc3VsdGF0aW9uU2VydmljZXNGdW5jdGlvbiB9LFxuICAgICAgeyBuYW1lOiAnQXBwb2ludG1lbnRzJywgZnVuYzogYXBpU3RhY2suYXBwb2ludG1lbnRzRnVuY3Rpb24gfSxcbiAgICAgIHsgbmFtZTogJ0NsaW5pY2FsTm90ZXMnLCBmdW5jOiBhcGlTdGFjay5jbGluaWNhbE5vdGVzRnVuY3Rpb24gfSxcbiAgICAgIHsgbmFtZTogJ0NoYXRib3QnLCBmdW5jOiBhcGlTdGFjay5jaGF0Ym90RnVuY3Rpb24gfSxcbiAgICAgIHsgbmFtZTogJ1dlYlNvY2tldENoYXRib3QnLCBmdW5jOiBhcGlTdGFjay53ZWJzb2NrZXRDaGF0Ym90RnVuY3Rpb24gfSxcbiAgICBdO1xuXG4gICAgbGFtYmRhRnVuY3Rpb25zLmZvckVhY2goKHsgbmFtZSwgZnVuYyB9KSA9PiB7XG4gICAgICAvLyBFcnJvciByYXRlIGFsYXJtXG4gICAgICBjb25zdCBlcnJvckFsYXJtID0gbmV3IGNsb3Vkd2F0Y2guQWxhcm0odGhpcywgYCR7bmFtZX1FcnJvckFsYXJtYCwge1xuICAgICAgICBhbGFybU5hbWU6IGAke25hbWV9TGFtYmRhLUVycm9yc2AsXG4gICAgICAgIGFsYXJtRGVzY3JpcHRpb246IGBBbGFybSBmb3IgJHtuYW1lfSBMYW1iZGEgZXJyb3JzYCxcbiAgICAgICAgbWV0cmljOiBmdW5jLm1ldHJpY0Vycm9ycyh7XG4gICAgICAgICAgcGVyaW9kOiBjZGsuRHVyYXRpb24ubWludXRlcyg1KSxcbiAgICAgICAgICBzdGF0aXN0aWM6ICdTdW0nLFxuICAgICAgICB9KSxcbiAgICAgICAgdGhyZXNob2xkOiBjb25maWcubW9uaXRvcmluZy5lcnJvclRocmVzaG9sZCxcbiAgICAgICAgZXZhbHVhdGlvblBlcmlvZHM6IDIsXG4gICAgICAgIHRyZWF0TWlzc2luZ0RhdGE6IGNsb3Vkd2F0Y2guVHJlYXRNaXNzaW5nRGF0YS5OT1RfQlJFQUNISU5HLFxuICAgICAgfSk7XG5cbiAgICAgIC8vIER1cmF0aW9uIGFsYXJtICg4MCUgb2YgdGltZW91dClcbiAgICAgIGNvbnN0IGR1cmF0aW9uQWxhcm0gPSBuZXcgY2xvdWR3YXRjaC5BbGFybSh0aGlzLCBgJHtuYW1lfUR1cmF0aW9uQWxhcm1gLCB7XG4gICAgICAgIGFsYXJtTmFtZTogYCR7bmFtZX1MYW1iZGEtRHVyYXRpb25gLFxuICAgICAgICBhbGFybURlc2NyaXB0aW9uOiBgQWxhcm0gZm9yICR7bmFtZX0gTGFtYmRhIGhpZ2ggZHVyYXRpb25gLFxuICAgICAgICBtZXRyaWM6IGZ1bmMubWV0cmljRHVyYXRpb24oe1xuICAgICAgICAgIHBlcmlvZDogY2RrLkR1cmF0aW9uLm1pbnV0ZXMoNSksXG4gICAgICAgICAgc3RhdGlzdGljOiAnQXZlcmFnZScsXG4gICAgICAgIH0pLFxuICAgICAgICB0aHJlc2hvbGQ6IGNvbmZpZy5sYW1iZGEudGltZW91dCAqIDEwMDAgKiAwLjgsXG4gICAgICAgIGV2YWx1YXRpb25QZXJpb2RzOiAyLFxuICAgICAgICB0cmVhdE1pc3NpbmdEYXRhOiBjbG91ZHdhdGNoLlRyZWF0TWlzc2luZ0RhdGEuTk9UX0JSRUFDSElORyxcbiAgICAgIH0pO1xuXG4gICAgICAvLyBUaHJvdHRsZSBhbGFybVxuICAgICAgY29uc3QgdGhyb3R0bGVBbGFybSA9IG5ldyBjbG91ZHdhdGNoLkFsYXJtKHRoaXMsIGAke25hbWV9VGhyb3R0bGVBbGFybWAsIHtcbiAgICAgICAgYWxhcm1OYW1lOiBgJHtuYW1lfUxhbWJkYS1UaHJvdHRsZXNgLFxuICAgICAgICBhbGFybURlc2NyaXB0aW9uOiBgQWxhcm0gZm9yICR7bmFtZX0gTGFtYmRhIHRocm90dGxlc2AsXG4gICAgICAgIG1ldHJpYzogZnVuYy5tZXRyaWNUaHJvdHRsZXMoe1xuICAgICAgICAgIHBlcmlvZDogY2RrLkR1cmF0aW9uLm1pbnV0ZXMoNSksXG4gICAgICAgICAgc3RhdGlzdGljOiAnU3VtJyxcbiAgICAgICAgfSksXG4gICAgICAgIHRocmVzaG9sZDogMSxcbiAgICAgICAgZXZhbHVhdGlvblBlcmlvZHM6IDEsXG4gICAgICAgIHRyZWF0TWlzc2luZ0RhdGE6IGNsb3Vkd2F0Y2guVHJlYXRNaXNzaW5nRGF0YS5OT1RfQlJFQUNISU5HLFxuICAgICAgfSk7XG5cbiAgICAgIGlmICh0aGlzLmFsYXJtVG9waWMpIHtcbiAgICAgICAgY29uc3QgYWxhcm1BY3Rpb24gPSBuZXcgYWN0aW9ucy5TbnNBY3Rpb24odGhpcy5hbGFybVRvcGljKTtcbiAgICAgICAgZXJyb3JBbGFybS5hZGRBbGFybUFjdGlvbihhbGFybUFjdGlvbik7XG4gICAgICAgIGR1cmF0aW9uQWxhcm0uYWRkQWxhcm1BY3Rpb24oYWxhcm1BY3Rpb24pO1xuICAgICAgICB0aHJvdHRsZUFsYXJtLmFkZEFsYXJtQWN0aW9uKGFsYXJtQWN0aW9uKTtcbiAgICAgIH1cbiAgICB9KTtcbiAgfVxuXG4gIHByaXZhdGUgY3JlYXRlQXBpR2F0ZXdheUFsYXJtcyhhcGlTdGFjazogQXBpU3RhY2ssIGNvbmZpZzogRW52aXJvbm1lbnRDb25maWcpOiB2b2lkIHtcbiAgICBjb25zdCBhcGk0eHhBbGFybSA9IG5ldyBjbG91ZHdhdGNoLkFsYXJtKHRoaXMsICdIdHRwQXBpNFhYRXJyb3JBbGFybScsIHtcbiAgICAgIGFsYXJtTmFtZTogJ1RlbGVoZWFsdGhIdHRwQVBJLTRYWEVycm9ycycsXG4gICAgICBhbGFybURlc2NyaXB0aW9uOiAnQWxhcm0gZm9yIEhUVFAgQVBJIDRYWCBlcnJvcnMnLFxuICAgICAgbWV0cmljOiBuZXcgY2xvdWR3YXRjaC5NZXRyaWMoe1xuICAgICAgICBuYW1lc3BhY2U6ICdBV1MvQXBpR2F0ZXdheVYyJyxcbiAgICAgICAgbWV0cmljTmFtZTogJzRYWEVycm9yJyxcbiAgICAgICAgZGltZW5zaW9uc01hcDogeyBBcGlJZDogYXBpU3RhY2suaHR0cEFwaS5odHRwQXBpSWQgfSxcbiAgICAgICAgcGVyaW9kOiBjZGsuRHVyYXRpb24ubWludXRlcyg1KSxcbiAgICAgICAgc3RhdGlzdGljOiAnU3VtJyxcbiAgICAgIH0pLFxuICAgICAgdGhyZXNob2xkOiA1MCxcbiAgICAgIGV2YWx1YXRpb25QZXJpb2RzOiAyLFxuICAgICAgdHJlYXRNaXNzaW5nRGF0YTogY2xvdWR3YXRjaC5UcmVhdE1pc3NpbmdEYXRhLk5PVF9CUkVBQ0hJTkcsXG4gICAgfSk7XG5cbiAgICBjb25zdCBhcGk1eHhBbGFybSA9IG5ldyBjbG91ZHdhdGNoLkFsYXJtKHRoaXMsICdIdHRwQXBpNVhYRXJyb3JBbGFybScsIHtcbiAgICAgIGFsYXJtTmFtZTogJ1RlbGVoZWFsdGhIdHRwQVBJLTVYWEVycm9ycycsXG4gICAgICBhbGFybURlc2NyaXB0aW9uOiAnQWxhcm0gZm9yIEhUVFAgQVBJIDVYWCBlcnJvcnMnLFxuICAgICAgbWV0cmljOiBuZXcgY2xvdWR3YXRjaC5NZXRyaWMoe1xuICAgICAgICBuYW1lc3BhY2U6ICdBV1MvQXBpR2F0ZXdheVYyJyxcbiAgICAgICAgbWV0cmljTmFtZTogJzVYWEVycm9yJyxcbiAgICAgICAgZGltZW5zaW9uc01hcDogeyBBcGlJZDogYXBpU3RhY2suaHR0cEFwaS5odHRwQXBpSWQgfSxcbiAgICAgICAgcGVyaW9kOiBjZGsuRHVyYXRpb24ubWludXRlcyg1KSxcbiAgICAgICAgc3RhdGlzdGljOiAnU3VtJyxcbiAgICAgIH0pLFxuICAgICAgdGhyZXNob2xkOiBjb25maWcubW9uaXRvcmluZy5lcnJvclRocmVzaG9sZCxcbiAgICAgIGV2YWx1YXRpb25QZXJpb2RzOiAyLFxuICAgICAgdHJlYXRNaXNzaW5nRGF0YTogY2xvdWR3YXRjaC5UcmVhdE1pc3NpbmdEYXRhLk5PVF9CUkVBQ0hJTkcsXG4gICAgfSk7XG5cbiAgICBjb25zdCBhcGlMYXRlbmN5QWxhcm0gPSBuZXcgY2xvdWR3YXRjaC5BbGFybSh0aGlzLCAnSHR0cEFwaUxhdGVuY3lBbGFybScsIHtcbiAgICAgIGFsYXJtTmFtZTogJ1RlbGVoZWFsdGhIdHRwQVBJLUhpZ2hMYXRlbmN5JyxcbiAgICAgIGFsYXJtRGVzY3JpcHRpb246ICdBbGFybSBmb3IgSFRUUCBBUEkgaGlnaCBsYXRlbmN5JyxcbiAgICAgIG1ldHJpYzogbmV3IGNsb3Vkd2F0Y2guTWV0cmljKHtcbiAgICAgICAgbmFtZXNwYWNlOiAnQVdTL0FwaUdhdGV3YXlWMicsXG4gICAgICAgIG1ldHJpY05hbWU6ICdJbnRlZ3JhdGlvbkxhdGVuY3knLFxuICAgICAgICBkaW1lbnNpb25zTWFwOiB7IEFwaUlkOiBhcGlTdGFjay5odHRwQXBpLmh0dHBBcGlJZCB9LFxuICAgICAgICBwZXJpb2Q6IGNkay5EdXJhdGlvbi5taW51dGVzKDUpLFxuICAgICAgICBzdGF0aXN0aWM6ICdBdmVyYWdlJyxcbiAgICAgIH0pLFxuICAgICAgdGhyZXNob2xkOiBjb25maWcubW9uaXRvcmluZy5sYXRlbmN5VGhyZXNob2xkLFxuICAgICAgZXZhbHVhdGlvblBlcmlvZHM6IDMsXG4gICAgICB0cmVhdE1pc3NpbmdEYXRhOiBjbG91ZHdhdGNoLlRyZWF0TWlzc2luZ0RhdGEuTk9UX0JSRUFDSElORyxcbiAgICB9KTtcblxuICAgIGlmICh0aGlzLmFsYXJtVG9waWMpIHtcbiAgICAgIGNvbnN0IGFsYXJtQWN0aW9uID0gbmV3IGFjdGlvbnMuU25zQWN0aW9uKHRoaXMuYWxhcm1Ub3BpYyk7XG4gICAgICBhcGk0eHhBbGFybS5hZGRBbGFybUFjdGlvbihhbGFybUFjdGlvbik7XG4gICAgICBhcGk1eHhBbGFybS5hZGRBbGFybUFjdGlvbihhbGFybUFjdGlvbik7XG4gICAgICBhcGlMYXRlbmN5QWxhcm0uYWRkQWxhcm1BY3Rpb24oYWxhcm1BY3Rpb24pO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgY3JlYXRlRGFzaGJvYXJkKGFwaVN0YWNrOiBBcGlTdGFjaywgZW52aXJvbm1lbnQ6IHN0cmluZyk6IHZvaWQge1xuICAgIGNvbnN0IGRhc2hib2FyZCA9IG5ldyBjbG91ZHdhdGNoLkRhc2hib2FyZCh0aGlzLCAnVGVsZWhlYWx0aERhc2hib2FyZCcsIHtcbiAgICAgIGRhc2hib2FyZE5hbWU6IGB0ZWxlaGVhbHRoLSR7ZW52aXJvbm1lbnR9YCxcbiAgICB9KTtcblxuICAgIC8vIFJvdyAxOiBBUEkgR2F0ZXdheSBvdmVydmlld1xuICAgIGNvbnN0IGFwaU1ldHJpY3NXaWRnZXQgPSBuZXcgY2xvdWR3YXRjaC5HcmFwaFdpZGdldCh7XG4gICAgICB0aXRsZTogJ0FQSSBHYXRld2F5IC0gUmVxdWVzdHMgJiBMYXRlbmN5JyxcbiAgICAgIHdpZHRoOiAxMixcbiAgICAgIGxlZnQ6IFtcbiAgICAgICAgbmV3IGNsb3Vkd2F0Y2guTWV0cmljKHtcbiAgICAgICAgICBuYW1lc3BhY2U6ICdBV1MvQXBpR2F0ZXdheVYyJyxcbiAgICAgICAgICBtZXRyaWNOYW1lOiAnQ291bnQnLFxuICAgICAgICAgIGRpbWVuc2lvbnNNYXA6IHsgQXBpSWQ6IGFwaVN0YWNrLmh0dHBBcGkuaHR0cEFwaUlkIH0sXG4gICAgICAgICAgc3RhdGlzdGljOiAnU3VtJyxcbiAgICAgICAgICBsYWJlbDogJ1JlcXVlc3QgQ291bnQnLFxuICAgICAgICB9KSxcbiAgICAgIF0sXG4gICAgICByaWdodDogW1xuICAgICAgICBuZXcgY2xvdWR3YXRjaC5NZXRyaWMoe1xuICAgICAgICAgIG5hbWVzcGFjZTogJ0FXUy9BcGlHYXRld2F5VjInLFxuICAgICAgICAgIG1ldHJpY05hbWU6ICdJbnRlZ3JhdGlvbkxhdGVuY3knLFxuICAgICAgICAgIGRpbWVuc2lvbnNNYXA6IHsgQXBpSWQ6IGFwaVN0YWNrLmh0dHBBcGkuaHR0cEFwaUlkIH0sXG4gICAgICAgICAgc3RhdGlzdGljOiAnQXZlcmFnZScsXG4gICAgICAgICAgbGFiZWw6ICdBdmcgTGF0ZW5jeSAobXMpJyxcbiAgICAgICAgfSksXG4gICAgICBdLFxuICAgIH0pO1xuXG4gICAgY29uc3QgZXJyb3JSYXRlV2lkZ2V0ID0gbmV3IGNsb3Vkd2F0Y2guR3JhcGhXaWRnZXQoe1xuICAgICAgdGl0bGU6ICdBUEkgR2F0ZXdheSAtIEVycm9yIFJhdGVzJyxcbiAgICAgIHdpZHRoOiAxMixcbiAgICAgIGxlZnQ6IFtcbiAgICAgICAgbmV3IGNsb3Vkd2F0Y2guTWV0cmljKHtcbiAgICAgICAgICBuYW1lc3BhY2U6ICdBV1MvQXBpR2F0ZXdheVYyJyxcbiAgICAgICAgICBtZXRyaWNOYW1lOiAnNFhYRXJyb3InLFxuICAgICAgICAgIGRpbWVuc2lvbnNNYXA6IHsgQXBpSWQ6IGFwaVN0YWNrLmh0dHBBcGkuaHR0cEFwaUlkIH0sXG4gICAgICAgICAgc3RhdGlzdGljOiAnU3VtJyxcbiAgICAgICAgICBsYWJlbDogJzRYWCBFcnJvcnMnLFxuICAgICAgICB9KSxcbiAgICAgICAgbmV3IGNsb3Vkd2F0Y2guTWV0cmljKHtcbiAgICAgICAgICBuYW1lc3BhY2U6ICdBV1MvQXBpR2F0ZXdheVYyJyxcbiAgICAgICAgICBtZXRyaWNOYW1lOiAnNVhYRXJyb3InLFxuICAgICAgICAgIGRpbWVuc2lvbnNNYXA6IHsgQXBpSWQ6IGFwaVN0YWNrLmh0dHBBcGkuaHR0cEFwaUlkIH0sXG4gICAgICAgICAgc3RhdGlzdGljOiAnU3VtJyxcbiAgICAgICAgICBsYWJlbDogJzVYWCBFcnJvcnMnLFxuICAgICAgICB9KSxcbiAgICAgIF0sXG4gICAgfSk7XG5cbiAgICAvLyBSb3cgMjogQ29yZSBMYW1iZGEgaW52b2NhdGlvbnNcbiAgICBjb25zdCBjb3JlTGFtYmRhV2lkZ2V0ID0gbmV3IGNsb3Vkd2F0Y2guR3JhcGhXaWRnZXQoe1xuICAgICAgdGl0bGU6ICdDb3JlIExhbWJkYSBJbnZvY2F0aW9ucycsXG4gICAgICB3aWR0aDogMTIsXG4gICAgICBsZWZ0OiBbXG4gICAgICAgIGFwaVN0YWNrLmNsaWVudHNGdW5jdGlvbi5tZXRyaWNJbnZvY2F0aW9ucyh7IGxhYmVsOiAnQ2xpZW50cycgfSksXG4gICAgICAgIGFwaVN0YWNrLnRoZXJhcGlzdHNGdW5jdGlvbi5tZXRyaWNJbnZvY2F0aW9ucyh7IGxhYmVsOiAnVGhlcmFwaXN0cycgfSksXG4gICAgICAgIGFwaVN0YWNrLmFwcG9pbnRtZW50c0Z1bmN0aW9uLm1ldHJpY0ludm9jYXRpb25zKHsgbGFiZWw6ICdBcHBvaW50bWVudHMnIH0pLFxuICAgICAgICBhcGlTdGFjay5jbGluaWNhbE5vdGVzRnVuY3Rpb24ubWV0cmljSW52b2NhdGlvbnMoeyBsYWJlbDogJ0NsaW5pY2FsIE5vdGVzJyB9KSxcbiAgICAgIF0sXG4gICAgfSk7XG5cbiAgICBjb25zdCBjb3JlTGFtYmRhRXJyb3JzV2lkZ2V0ID0gbmV3IGNsb3Vkd2F0Y2guR3JhcGhXaWRnZXQoe1xuICAgICAgdGl0bGU6ICdDb3JlIExhbWJkYSBFcnJvcnMnLFxuICAgICAgd2lkdGg6IDEyLFxuICAgICAgbGVmdDogW1xuICAgICAgICBhcGlTdGFjay5jbGllbnRzRnVuY3Rpb24ubWV0cmljRXJyb3JzKHsgbGFiZWw6ICdDbGllbnRzJyB9KSxcbiAgICAgICAgYXBpU3RhY2sudGhlcmFwaXN0c0Z1bmN0aW9uLm1ldHJpY0Vycm9ycyh7IGxhYmVsOiAnVGhlcmFwaXN0cycgfSksXG4gICAgICAgIGFwaVN0YWNrLmFwcG9pbnRtZW50c0Z1bmN0aW9uLm1ldHJpY0Vycm9ycyh7IGxhYmVsOiAnQXBwb2ludG1lbnRzJyB9KSxcbiAgICAgICAgYXBpU3RhY2suY2xpbmljYWxOb3Rlc0Z1bmN0aW9uLm1ldHJpY0Vycm9ycyh7IGxhYmVsOiAnQ2xpbmljYWwgTm90ZXMnIH0pLFxuICAgICAgXSxcbiAgICB9KTtcblxuICAgIC8vIFJvdyAzOiBTZWFyY2ggJiBQcm9maWxlIExhbWJkYSBtZXRyaWNzXG4gICAgY29uc3Qgc2VhcmNoTGFtYmRhV2lkZ2V0ID0gbmV3IGNsb3Vkd2F0Y2guR3JhcGhXaWRnZXQoe1xuICAgICAgdGl0bGU6ICdTZWFyY2ggJiBQcm9maWxlIExhbWJkYSBJbnZvY2F0aW9ucycsXG4gICAgICB3aWR0aDogMTIsXG4gICAgICBsZWZ0OiBbXG4gICAgICAgIGFwaVN0YWNrLnRoZXJhcGlzdFNlYXJjaEZ1bmN0aW9uLm1ldHJpY0ludm9jYXRpb25zKHsgbGFiZWw6ICdTZWFyY2gnIH0pLFxuICAgICAgICBhcGlTdGFjay50aGVyYXBpc3RBZ2dyZWdhdGlvbkZ1bmN0aW9uLm1ldHJpY0ludm9jYXRpb25zKHsgbGFiZWw6ICdBZ2dyZWdhdGlvbicgfSksXG4gICAgICAgIGFwaVN0YWNrLnRoZXJhcGlzdFByb2ZpbGVGdW5jdGlvbi5tZXRyaWNJbnZvY2F0aW9ucyh7IGxhYmVsOiAnUHJvZmlsZScgfSksXG4gICAgICAgIGFwaVN0YWNrLnRoZXJhcGlzdEF2YWlsYWJpbGl0eUZ1bmN0aW9uLm1ldHJpY0ludm9jYXRpb25zKHsgbGFiZWw6ICdBdmFpbGFiaWxpdHknIH0pLFxuICAgICAgXSxcbiAgICB9KTtcblxuICAgIGNvbnN0IGNoYXRib3RMYW1iZGFXaWRnZXQgPSBuZXcgY2xvdWR3YXRjaC5HcmFwaFdpZGdldCh7XG4gICAgICB0aXRsZTogJ0NoYXRib3QgTGFtYmRhIE1ldHJpY3MnLFxuICAgICAgd2lkdGg6IDEyLFxuICAgICAgbGVmdDogW1xuICAgICAgICBhcGlTdGFjay5jaGF0Ym90RnVuY3Rpb24ubWV0cmljSW52b2NhdGlvbnMoeyBsYWJlbDogJ0NoYXRib3QgKEhUVFApJyB9KSxcbiAgICAgICAgYXBpU3RhY2sud2Vic29ja2V0Q2hhdGJvdEZ1bmN0aW9uLm1ldHJpY0ludm9jYXRpb25zKHsgbGFiZWw6ICdDaGF0Ym90IChXUyknIH0pLFxuICAgICAgXSxcbiAgICAgIHJpZ2h0OiBbXG4gICAgICAgIGFwaVN0YWNrLmNoYXRib3RGdW5jdGlvbi5tZXRyaWNFcnJvcnMoeyBsYWJlbDogJ0NoYXRib3QgRXJyb3JzJyB9KSxcbiAgICAgICAgYXBpU3RhY2sud2Vic29ja2V0Q2hhdGJvdEZ1bmN0aW9uLm1ldHJpY0Vycm9ycyh7IGxhYmVsOiAnV1MgRXJyb3JzJyB9KSxcbiAgICAgIF0sXG4gICAgfSk7XG5cbiAgICBkYXNoYm9hcmQuYWRkV2lkZ2V0cyhcbiAgICAgIGFwaU1ldHJpY3NXaWRnZXQsXG4gICAgICBlcnJvclJhdGVXaWRnZXQsXG4gICAgICBjb3JlTGFtYmRhV2lkZ2V0LFxuICAgICAgY29yZUxhbWJkYUVycm9yc1dpZGdldCxcbiAgICAgIHNlYXJjaExhbWJkYVdpZGdldCxcbiAgICAgIGNoYXRib3RMYW1iZGFXaWRnZXQsXG4gICAgKTtcblxuICAgIG5ldyBjZGsuQ2ZuT3V0cHV0KHRoaXMsICdEYXNoYm9hcmRVcmwnLCB7XG4gICAgICB2YWx1ZTogYGh0dHBzOi8vJHt0aGlzLnJlZ2lvbn0uY29uc29sZS5hd3MuYW1hem9uLmNvbS9jbG91ZHdhdGNoL2hvbWU/cmVnaW9uPSR7dGhpcy5yZWdpb259I2Rhc2hib2FyZHM6bmFtZT0ke2Rhc2hib2FyZC5kYXNoYm9hcmROYW1lfWAsXG4gICAgICBleHBvcnROYW1lOiBgJHtlbnZpcm9ubWVudH0tZGFzaGJvYXJkLXVybGAsXG4gICAgfSk7XG4gIH1cbn0iXX0=