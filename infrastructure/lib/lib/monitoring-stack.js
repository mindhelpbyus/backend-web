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
        // Create SNS topic for alarm notifications if email is configured
        if (config.monitoring.alarmNotificationEmail) {
            this.alarmTopic = new sns.Topic(this, 'AlarmTopic', {
                topicName: `telehealth-alarms-${environment}`,
                displayName: `Telehealth Alarms - ${environment.toUpperCase()}`,
            });
            this.alarmTopic.addSubscription(new subscriptions.EmailSubscription(config.monitoring.alarmNotificationEmail));
        }
        // Create Lambda function alarms
        this.createLambdaAlarms(apiStack, config);
        // Create API Gateway alarms
        this.createApiGatewayAlarms(apiStack, config);
        // Create custom dashboard
        this.createDashboard(apiStack, environment);
    }
    createLambdaAlarms(apiStack, config) {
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
            // Add alarm actions if SNS topic exists
            if (this.alarmTopic) {
                const alarmAction = new actions.SnsAction(this.alarmTopic);
                errorAlarm.addAlarmAction(alarmAction);
                durationAlarm.addAlarmAction(alarmAction);
                throttleAlarm.addAlarmAction(alarmAction);
            }
        });
    }
    createApiGatewayAlarms(apiStack, config) {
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
    createDashboard(apiStack, environment) {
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
        dashboard.addWidgets(apiMetricsWidget, lambdaMetricsWidget, errorRateWidget);
        // Output dashboard URL
        new cdk.CfnOutput(this, 'DashboardUrl', {
            value: `https://${this.region}.console.aws.amazon.com/cloudwatch/home?region=${this.region}#dashboards:name=${dashboard.dashboardName}`,
            exportName: `${environment}-dashboard-url`,
        });
    }
}
exports.MonitoringStack = MonitoringStack;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoibW9uaXRvcmluZy1zdGFjay5qcyIsInNvdXJjZVJvb3QiOiIiLCJzb3VyY2VzIjpbIi4uL21vbml0b3Jpbmctc3RhY2sudHMiXSwibmFtZXMiOltdLCJtYXBwaW5ncyI6Ijs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7QUFBQSxpREFBbUM7QUFDbkMsdUVBQXlEO0FBQ3pELHlEQUEyQztBQUMzQyxpRkFBbUU7QUFDbkUsNEVBQThEO0FBVzlELE1BQWEsZUFBZ0IsU0FBUSxHQUFHLENBQUMsS0FBSztJQUc1QyxZQUFZLEtBQWdCLEVBQUUsRUFBVSxFQUFFLEtBQTJCO1FBQ25FLEtBQUssQ0FBQyxLQUFLLEVBQUUsRUFBRSxFQUFFLEtBQUssQ0FBQyxDQUFDO1FBRXhCLE1BQU0sRUFBRSxXQUFXLEVBQUUsTUFBTSxFQUFFLFFBQVEsRUFBRSxHQUFHLEtBQUssQ0FBQztRQUVoRCxrRUFBa0U7UUFDbEUsSUFBSSxNQUFNLENBQUMsVUFBVSxDQUFDLHNCQUFzQixFQUFFO1lBQzVDLElBQUksQ0FBQyxVQUFVLEdBQUcsSUFBSSxHQUFHLENBQUMsS0FBSyxDQUFDLElBQUksRUFBRSxZQUFZLEVBQUU7Z0JBQ2xELFNBQVMsRUFBRSxxQkFBcUIsV0FBVyxFQUFFO2dCQUM3QyxXQUFXLEVBQUUsdUJBQXVCLFdBQVcsQ0FBQyxXQUFXLEVBQUUsRUFBRTthQUNoRSxDQUFDLENBQUM7WUFFSCxJQUFJLENBQUMsVUFBVSxDQUFDLGVBQWUsQ0FDN0IsSUFBSSxhQUFhLENBQUMsaUJBQWlCLENBQUMsTUFBTSxDQUFDLFVBQVUsQ0FBQyxzQkFBc0IsQ0FBQyxDQUM5RSxDQUFDO1NBQ0g7UUFFRCxnQ0FBZ0M7UUFDaEMsSUFBSSxDQUFDLGtCQUFrQixDQUFDLFFBQVEsRUFBRSxNQUFNLENBQUMsQ0FBQztRQUUxQyw0QkFBNEI7UUFDNUIsSUFBSSxDQUFDLHNCQUFzQixDQUFDLFFBQVEsRUFBRSxNQUFNLENBQUMsQ0FBQztRQUU5QywwQkFBMEI7UUFDMUIsSUFBSSxDQUFDLGVBQWUsQ0FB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bEM7b0JBQ0QsU0FBUyxFQUFFLEtBQUs7aUJBQ2pCLENBQUM7Z0JBQ0YsSUFBSSxVQUFVLENBQUMsTUFBTSxDQUFDO29CQUNwQixTQUFTLEVBQUUsa0JBQWtCO29CQUM3QixVQUFVLEVBQUUsVUFBVTtvQkFDdEIsYUFBYSxFQUFFO3dCQUNiLEtBQUssRUFBRSxRQUFRLENBQUMsT0FBTyxDQUFDLFNBQVM7cUJBQ2xDO29CQUNELFNBQVMsRUFBRSxLQUFLO2lCQUNqQixDQUFDO2FBQ0g7U0FDRixDQUFDLENBQUM7UUFFSCxTQUFTLENBQUMsVUFBVSxDQUNsQixnQkFBZ0IsRUFDaEIsbUJBQW1CLEVBQ25CLGVBQWUsQ0FDaEIsQ0FBQztRQUVGLHVCQUF1QjtRQUN2QixJQUFJLEdBQUcsQ0FBQyxTQUFTLENBQUMsSUFBSSxFQUFFLGNBQWMsRUFBRTtZQUN0QyxLQUFLLEVBQUUsV0FBVyxJQUFJLENBQUMsTUFBTSxrREFBa0QsSUFBSSxDQUFDLE1BQU0sb0JBQW9CLFNBQVMsQ0FBQyxhQUFhLEVBQUU7WUFDdkksVUFBVSxFQUFFLEdBQUcsV0FBVyxnQkFBZ0I7U0FDM0MsQ0FBQyxDQUFDO0lBQ0wsQ0FBQztDQUNGO0FBaFBELDBDQWdQQyIsInNvdXJjZXNDb250ZW50IjpbImltcG9ydCAqIGFzIGNkayBmcm9tICdhd3MtY2RrLWxpYic7XG5pbXBvcnQgKiBhcyBjbG91ZHdhdGNoIGZyb20gJ2F3cy1jZGstbGliL2F3cy1jbG91ZHdhdGNoJztcbmltcG9ydCAqIGFzIHNucyBmcm9tICdhd3MtY2RrLWxpYi9hd3Mtc25zJztcbmltcG9ydCAqIGFzIHN1YnNjcmlwdGlvbnMgZnJvbSAnYXdzLWNkay1saWIvYXdzLXNucy1zdWJzY3JpcHRpb25zJztcbmltcG9ydCAqIGFzIGFjdGlvbnMgZnJvbSAnYXdzLWNkay1saWIvYXdzLWNsb3Vkd2F0Y2gtYWN0aW9ucyc7XG5pbXBvcnQgeyBDb25zdHJ1Y3QgfSBmcm9tICdjb25zdHJ1Y3RzJztcbmltcG9ydCB7IEFwaVN0YWNrIH0gZnJvbSAnLi9hcGktc3RhY2snO1xuaW1wb3J0IHsgRW52aXJvbm1lbnRDb25maWcgfSBmcm9tICcuLi9jb25maWcvZW52aXJvbm1lbnQnO1xuXG5leHBvcnQgaW50ZXJmYWNlIE1vbml0b3JpbmdTdGFja1Byb3BzIGV4dGVuZHMgY2RrLlN0YWNrUHJvcHMge1xuICBlbnZpcm9ubWVudDogc3RyaW5nO1xuICBjb25maWc6IEVudmlyb25tZW50Q29uZmlnO1xuICBhcGlTdGFjazogQXBpU3RhY2s7XG59XG5cbmV4cG9ydCBjbGFzcyBNb25pdG9yaW5nU3RhY2sgZXh0ZW5kcyBjZGsuU3RhY2sge1xuICBwdWJsaWMgcmVhZG9ubHkgYWxhcm1Ub3BpYz86IHNucy5Ub3BpYztcblxuICBjb25zdHJ1Y3RvcihzY29wZTogQ29uc3RydWN0LCBpZDogc3RyaW5nLCBwcm9wczogTW9uaXRvcmluZ1N0YWNrUHJvcHMpIHtcbiAgICBzdXBlcihzY29wZSwgaWQsIHByb3BzKTtcblxuICAgIGNvbnN0IHsgZW52aXJvbm1lbnQsIGNvbmZpZywgYXBpU3RhY2sgfSA9IHByb3BzO1xuXG4gICAgLy8gQ3JlYXRlIFNOUyB0b3BpYyBmb3IgYWxhcm0gbm90aWZpY2F0aW9ucyBpZiBlbWFpbCBpcyBjb25maWd1cmVkXG4gICAgaWYgKGNvbmZpZy5tb25pdG9yaW5nLmFsYXJtTm90aWZpY2F0aW9uRW1haWwpIHtcbiAgICAgIHRoaXMuYWxhcm1Ub3BpYyA9IG5ldyBzbnMuVG9waWModGhpcywgJ0FsYXJtVG9waWMnLCB7XG4gICAgICAgIHRvcGljTmFtZTogYHRlbGVoZWFsdGgtYWxhcm1zLSR7ZW52aXJvbm1lbnR9YCxcbiAgICAgICAgZGlzcGxheU5hbWU6IGBUZWxlaGVhbHRoIEFsYXJtcyAtICR7ZW52aXJvbm1lbnQudG9VcHBlckNhc2UoKX1gLFxuICAgICAgfSk7XG5cbiAgICAgIHRoaXMuYWxhcm1Ub3BpYy5hZGRTdWJzY3JpcHRpb24oXG4gICAgICAgIG5ldyBzdWJzY3JpcHRpb25zLkVtYWlsU3Vic2NyaXB0aW9uKGNvbmZpZy5tb25pdG9yaW5nLmFsYXJtTm90aWZpY2F0aW9uRW1haWwpXG4gICAgICApO1xuICAgIH1cblxuICAgIC8vIENyZWF0ZSBMYW1iZGEgZnVuY3Rpb24gYWxhcm1zXG4gICAgdGhpcy5jcmVhdGVMYW1iZGFBbGFybXMoYXBpU3RhY2ssIGNvbmZpZyk7XG5cbiAgICAvLyBDcmVhdGUgQVBJIEdhdGV3YXkgYWxhcm1zXG4gICAgdGhpcy5jcmVhdGVBcGlHYXRld2F5QWxhcm1zKGFwaVN0YWNrLCBjb25maWcpO1xuXG4gICAgLy8gQ3JlYXRlIGN1c3RvbSBkYXNoYm9hcmRcbiAgICB0aGlzLmNyZWF0ZURhc2hib2FyZChhcGlTdGFjaywgZW52aXJvbm1lbnQpO1xuICB9XG5cbiAgcHJpdmF0ZSBjcmVhdGVMYW1iZGFBbGFybXMoYXBpU3RhY2s6IEFwaVN0YWNrLCBjb25maWc6IEVudmlyb25tZW50Q29uZmlnKTogdm9pZCB7XG4gICAgY29uc3QgbGFtYmRhRnVuY3Rpb25zID0gW1xuICAgICAgeyBuYW1lOiAnRG9jdG9yQmFzaWNJbmZvJywgZnVuYzogYXBpU3RhY2suZG9jdG9yQmFzaWNJbmZvRnVuY3Rpb24gfSxcbiAgICAgIHsgbmFtZTogJ0RvY3RvclByb2ZpbGUnLCBmdW5jOiBhcGlTdGFjay5kb2N0b3JQcm9maWxlRnVuY3Rpb24gfSxcbiAgICAgIHsgbmFtZTogJ0NvbnN1bHRhdGlvblNlcnZpY2VzJywgZnVuYzogYXBpU3RhY2suY29uc3VsdGF0aW9uU2VydmljZXNGdW5jdGlvbiB9LFxuICAgICAgeyBuYW1lOiAnRG9jdG9yQXZhaWxhYmlsaXR5JywgZnVuYzogYXBpU3RhY2suZG9jdG9yQXZhaWxhYmlsaXR5RnVuY3Rpb24gfSxcbiAgICAgIHsgbmFtZTogJ0RvY3RvckFnZ3JlZ2F0aW9uJywgZnVuYzogYXBpU3RhY2suZG9jdG9yQWdncmVnYXRpb25GdW5jdGlvbiB9LFxuICAgICAgeyBuYW1lOiAnUGF0aWVudHMnLCBmdW5jOiBhcGlTdGFjay5wYXRpZW50c0Z1bmN0aW9uIH0sXG4gICAgICB7IG5hbWU6ICdBcHBvaW50bWVudHMnLCBmdW5jOiBhcGlTdGFjay5hcHBvaW50bWVudHNGdW5jdGlvbiB9LFxuICAgICAgeyBuYW1lOiAnQ2hhdGJvdCcsIGZ1bmM6IGFwaVN0YWNrLmNoYXRib3RGdW5jdGlvbiB9LFxuICAgICAgeyBuYW1lOiAnV2ViU29ja2V0Q2hhdGJvdCcsIGZ1bmM6IGFwaVN0YWNrLndlYnNvY2tldENoYXRib3RGdW5jdGlvbiB9LFxuICAgICAgeyBuYW1lOiAnRG9jdG9ycycsIGZ1bmM6IGFwaVN0YWNrLmRvY3RvcnNGdW5jdGlvbiB9LFxuICAgIF07XG5cbiAgICBsYW1iZGFGdW5jdGlvbnMuZm9yRWFjaCgoeyBuYW1lLCBmdW5jIH0pID0+IHtcbiAgICAgIC8vIEVycm9yIHJhdGUgYWxhcm1cbiAgICAgIGNvbnN0IGVycm9yQWxhcm0gPSBuZXcgY2xvdWR3YXRjaC5BbGFybSh0aGlzLCBgJHtuYW1lfUVycm9yQWxhcm1gLCB7XG4gICAgICAgIGFsYXJtTmFtZTogYCR7bmFtZX1MYW1iZGEtRXJyb3JzYCxcbiAgICAgICAgYWxhcm1EZXNjcmlwdGlvbjogYEFsYXJtIGZvciAke25hbWV9IExhbWJkYSBlcnJvcnNgLFxuICAgICAgICBtZXRyaWM6IGZ1bmMubWV0cmljRXJyb3JzKHtcbiAgICAgICAgICBwZXJpb2Q6IGNkay5EdXJhdGlvbi5taW51dGVzKDUpLFxuICAgICAgICAgIHN0YXRpc3RpYzogJ1N1bScsXG4gICAgICAgIH0pLFxuICAgICAgICB0aHJlc2hvbGQ6IGNvbmZpZy5tb25pdG9yaW5nLmVycm9yVGhyZXNob2xkLFxuICAgICAgICBldmFsdWF0aW9uUGVyaW9kczogMixcbiAgICAgICAgdHJlYXRNaXNzaW5nRGF0YTogY2xvdWR3YXRjaC5UcmVhdE1pc3NpbmdEYXRhLk5PVF9CUkVBQ0hJTkcsXG4gICAgICB9KTtcblxuICAgICAgLy8gRHVyYXRpb24gYWxhcm1cbiAgICAgIGNvbnN0IGR1cmF0aW9uQWxhcm0gPSBuZXcgY2xvdWR3YXRjaC5BbGFybSh0aGlzLCBgJHtuYW1lfUR1cmF0aW9uQWxhcm1gLCB7XG4gICAgICAgIGFsYXJtTmFtZTogYCR7bmFtZX1MYW1iZGEtRHVyYXRpb25gLFxuICAgICAgICBhbGFybURlc2NyaXB0aW9uOiBgQWxhcm0gZm9yICR7bmFtZX0gTGFtYmRhIGhpZ2ggZHVyYXRpb25gLFxuICAgICAgICBtZXRyaWM6IGZ1bmMubWV0cmljRHVyYXRpb24oe1xuICAgICAgICAgIHBlcmlvZDogY2RrLkR1cmF0aW9uLm1pbnV0ZXMoNSksXG4gICAgICAgICAgc3RhdGlzdGljOiAnQXZlcmFnZScsXG4gICAgICAgIH0pLFxuICAgICAgICB0aHJlc2hvbGQ6IGNvbmZpZy5sYW1iZGEudGltZW91dCAqIDEwMDAgKiAwLjgsIC8vIDgwJSBvZiB0aW1lb3V0XG4gICAgICAgIGV2YWx1YXRpb25QZXJpb2RzOiAyLFxuICAgICAgICB0cmVhdE1pc3NpbmdEYXRhOiBjbG91ZHdhdGNoLlRyZWF0TWlzc2luZ0RhdGEuTk9UX0JSRUFDSElORyxcbiAgICAgIH0pO1xuXG4gICAgICAvLyBUaHJvdHRsZSBhbGFybVxuICAgICAgY29uc3QgdGhyb3R0bGVBbGFybSA9IG5ldyBjbG91ZHdhdGNoLkFsYXJtKHRoaXMsIGAke25hbWV9VGhyb3R0bGVBbGFybWAsIHtcbiAgICAgICAgYWxhcm1OYW1lOiBgJHtuYW1lfUxhbWJkYS1UaHJvdHRsZXNgLFxuICAgICAgICBhbGFybURlc2NyaXB0aW9uOiBgQWxhcm0gZm9yICR7bmFtZX0gTGFtYmRhIHRocm90dGxlc2AsXG4gICAgICAgIG1ldHJpYzogZnVuYy5tZXRyaWNUaHJvdHRsZXMoe1xuICAgICAgICAgIHBlcmlvZDogY2RrLkR1cmF0aW9uLm1pbnV0ZXMoNSksXG4gICAgICAgICAgc3RhdGlzdGljOiAnU3VtJyxcbiAgICAgICAgfSksXG4gICAgICAgIHRocmVzaG9sZDogMSxcbiAgICAgICAgZXZhbHVhdGlvblBlcmlvZHM6IDEsXG4gICAgICAgIHRyZWF0TWlzc2luZ0RhdGE6IGNsb3Vkd2F0Y2guVHJlYXRNaXNzaW5nRGF0YS5OT1RfQlJFQUNISU5HLFxuICAgICAgfSk7XG5cbiAgICAgIC8vIEFkZCBhbGFybSBhY3Rpb25zIGlmIFNOUyB0b3BpYyBleGlzdHNcbiAgICAgIGlmICh0aGlzLmFsYXJtVG9waWMpIHtcbiAgICAgICAgY29uc3QgYWxhcm1BY3Rpb24gPSBuZXcgYWN0aW9ucy5TbnNBY3Rpb24odGhpcy5hbGFybVRvcGljKTtcbiAgICAgICAgZXJyb3JBbGFybS5hZGRBbGFybUFjdGlvbihhbGFybUFjdGlvbik7XG4gICAgICAgIGR1cmF0aW9uQWxhcm0uYWRkQWxhcm1BY3Rpb24oYWxhcm1BY3Rpb24pO1xuICAgICAgICB0aHJvdHRsZUFsYXJtLmFkZEFsYXJtQWN0aW9uKGFsYXJtQWN0aW9uKTtcbiAgICAgIH1cbiAgICB9KTtcbiAgfVxuXG4gIHByaXZhdGUgY3JlYXRlQXBpR2F0ZXdheUFsYXJtcyhhcGlTdGFjazogQXBpU3RhY2ssIGNvbmZpZzogRW52aXJvbm1lbnRDb25maWcpOiB2b2lkIHtcbiAgICAvLyBIVFRQIEFQSSA0WFggZXJyb3JzXG4gICAgY29uc3QgYXBpNHh4QWxhcm0gPSBuZXcgY2xvdWR3YXRjaC5BbGFybSh0aGlzLCAnSHR0cEFwaTRYWEVycm9yQWxhcm0nLCB7XG4gICAgICBhbGFybU5hbWU6ICdUZWxlaGVhbHRoSHR0cEFQSS00WFhFcnJvcnMnLFxuICAgICAgYWxhcm1EZXNjcmlwdGlvbjogJ0FsYXJtIGZvciBIVFRQIEFQSSA0WFggZXJyb3JzJyxcbiAgICAgIG1ldHJpYzogbmV3IGNsb3Vkd2F0Y2guTWV0cmljKHtcbiAgICAgICAgbmFtZXNwYWNlOiAnQVdTL0FwaUdhdGV3YXlWMicsXG4gICAgICAgIG1ldHJpY05hbWU6ICc0WFhFcnJvcicsXG4gICAgICAgIGRpbWVuc2lvbnNNYXA6IHtcbiAgICAgICAgICBBcGlJZDogYXBpU3RhY2suaHR0cEFwaS5odHRwQXBpSWQsXG4gICAgICAgIH0sXG4gICAgICAgIHBlcmlvZDogY2RrLkR1cmF0aW9uLm1pbnV0ZXMoNSksXG4gICAgICAgIHN0YXRpc3RpYzogJ1N1bScsXG4gICAgICB9KSxcbiAgICAgIHRocmVzaG9sZDogNTAsXG4gICAgICBldmFsdWF0aW9uUGVyaW9kczogMixcbiAgICAgIHRyZWF0TWlzc2luZ0RhdGE6IGNsb3Vkd2F0Y2guVHJlYXRNaXNzaW5nRGF0YS5OT1RfQlJFQUNISU5HLFxuICAgIH0pO1xuXG4gICAgLy8gSFRUUCBBUEkgNVhYIGVycm9yc1xuICAgIGNvbnN0IGFwaTV4eEFsYXJtID0gbmV3IGNsb3Vkd2F0Y2guQWxhcm0odGhpcywgJ0h0dHBBcGk1WFhFcnJvckFsYXJtJywge1xuICAgICAgYWxhcm1OYW1lOiAnVGVsZWhlYWx0aEh0dHBBUEktNVhYRXJyb3JzJyxcbiAgICAgIGFsYXJtRGVzY3JpcHRpb246ICdBbGFybSBmb3IgSFRUUCBBUEkgNVhYIGVycm9ycycsXG4gICAgICBtZXRyaWM6IG5ldyBjbG91ZHdhdGNoLk1ldHJpYyh7XG4gICAgICAgIG5hbWVzcGFjZTogJ0FXUy9BcGlHYXRld2F5VjInLFxuICAgICAgICBtZXRyaWNOYW1lOiAnNVhYRXJyb3InLFxuICAgICAgICBkaW1lbnNpb25zTWFwOiB7XG4gICAgICAgICAgQXBpSWQ6IGFwaVN0YWNrLmh0dHBBcGkuaHR0cEFwaUlkLFxuICAgICAgICB9LFxuICAgICAgICBwZXJpb2Q6IGNkay5EdXJhdGlvbi5taW51dGVzKDUpLFxuICAgICAgICBzdGF0aXN0aWM6ICdTdW0nLFxuICAgICAgfSksXG4gICAgICB0aHJlc2hvbGQ6IGNvbmZpZy5tb25pdG9yaW5nLmVycm9yVGhyZXNob2xkLFxuICAgICAgZXZhbHVhdGlvblBlcmlvZHM6IDIsXG4gICAgICB0cmVhdE1pc3NpbmdEYXRhOiBjbG91ZHdhdGNoLlRyZWF0TWlzc2luZ0RhdGEuTk9UX0JSRUFDSElORyxcbiAgICB9KTtcblxuICAgIC8vIEhUVFAgQVBJIGxhdGVuY3lcbiAgICBjb25zdCBhcGlMYXRlbmN5QWxhcm0gPSBuZXcgY2xvdWR3YXRjaC5BbGFybSh0aGlzLCAnSHR0cEFwaUxhdGVuY3lBbGFybScsIHtcbiAgICAgIGFsYXJtTmFtZTogJ1RlbGVoZWFsdGhIdHRwQVBJLUhpZ2hMYXRlbmN5JyxcbiAgICAgIGFsYXJtRGVzY3JpcHRpb246ICdBbGFybSBmb3IgSFRUUCBBUEkgaGlnaCBsYXRlbmN5JyxcbiAgICAgIG1ldHJpYzogbmV3IGNsb3Vkd2F0Y2guTWV0cmljKHtcbiAgICAgICAgbmFtZXNwYWNlOiAnQVdTL0FwaUdhdGV3YXlWMicsXG4gICAgICAgIG1ldHJpY05hbWU6ICdJbnRlZ3JhdGlvbkxhdGVuY3knLFxuICAgICAgICBkaW1lbnNpb25zTWFwOiB7XG4gICAgICAgICAgQXBpSWQ6IGFwaVN0YWNrLmh0dHBBcGkuaHR0cEFwaUlkLFxuICAgICAgICB9LFxuICAgICAgICBwZXJpb2Q6IGNkay5EdXJhdGlvbi5taW51dGVzKDUpLFxuICAgICAgICBzdGF0aXN0aWM6ICdBdmVyYWdlJyxcbiAgICAgIH0pLFxuICAgICAgdGhyZXNob2xkOiBjb25maWcubW9uaXRvcmluZy5sYXRlbmN5VGhyZXNob2xkLFxuICAgICAgZXZhbHVhdGlvblBlcmlvZHM6IDMsXG4gICAgICB0cmVhdE1pc3NpbmdEYXRhOiBjbG91ZHdhdGNoLlRyZWF0TWlzc2luZ0RhdGEuTk9UX0JSRUFDSElORyxcbiAgICB9KTtcblxuICAgIC8vIEFkZCBhbGFybSBhY3Rpb25zIGlmIFNOUyB0b3BpYyBleGlzdHNcbiAgICBpZiAodGhpcy5hbGFybVRvcGljKSB7XG4gICAgICBjb25zdCBhbGFybUFjdGlvbiA9IG5ldyBhY3Rpb25zLlNuc0FjdGlvbih0aGlzLmFsYXJtVG9waWMpO1xuICAgICAgYXBpNHh4QWxhcm0uYWRkQWxhcm1BY3Rpb24oYWxhcm1BY3Rpb24pO1xuICAgICAgYXBpNXh4QWxhcm0uYWRkQWxhcm1BY3Rpb24oYWxhcm1BY3Rpb24pO1xuICAgICAgYXBpTGF0ZW5jeUFsYXJtLmFkZEFsYXJtQWN0aW9uKGFsYXJtQWN0aW9uKTtcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIGNyZWF0ZURhc2hib2FyZChhcGlTdGFjazogQXBpU3RhY2ssIGVudmlyb25tZW50OiBzdHJpbmcpOiB2b2lkIHtcbiAgICBjb25zdCBkYXNoYm9hcmQgPSBuZXcgY2xvdWR3YXRjaC5EYXNoYm9hcmQodGhpcywgJ1RlbGVoZWFsdGhEYXNoYm9hcmQnLCB7XG4gICAgICBkYXNoYm9hcmROYW1lOiBgdGVsZWhlYWx0aC0ke2Vudmlyb25tZW50fWAsXG4gICAgfSk7XG5cbiAgICAvLyBBUEkgR2F0ZXdheSBtZXRyaWNzXG4gICAgY29uc3QgYXBpTWV0cmljc1dpZGdldCA9IG5ldyBjbG91ZHdhdGNoLkdyYXBoV2lkZ2V0KHtcbiAgICAgIHRpdGxlOiAnQVBJIEdhdGV3YXkgTWV0cmljcycsXG4gICAgICBsZWZ0OiBbXG4gICAgICAgIG5ldyBjbG91ZHdhdGNoLk1ldHJpYyh7XG4gICAgICAgICAgbmFtZXNwYWNlOiAnQVdTL0FwaUdhdGV3YXlWMicsXG4gICAgICAgICAgbWV0cmljTmFtZTogJ0NvdW50JyxcbiAgICAgICAgICBkaW1lbnNpb25zTWFwOiB7XG4gICAgICAgICAgICBBcGlJZDogYXBpU3RhY2suaHR0cEFwaS5odHRwQXBpSWQsXG4gICAgICAgICAgfSxcbiAgICAgICAgICBzdGF0aXN0aWM6ICdTdW0nLFxuICAgICAgICB9KSxcbiAgICAgIF0sXG4gICAgICByaWdodDogW1xuICAgICAgICBuZXcgY2xvdWR3YXRjaC5NZXRyaWMoe1xuICAgICAgICAgIG5hbWVzcGFjZTogJ0FXUy9BcGlHYXRld2F5VjInLFxuICAgICAgICAgIG1ldHJpY05hbWU6ICdJbnRlZ3JhdGlvbkxhdGVuY3knLFxuICAgICAgICAgIGRpbWVuc2lvbnNNYXA6IHtcbiAgICAgICAgICAgIEFwaUlkOiBhcGlTdGFjay5odHRwQXBpLmh0dHBBcGlJZCxcbiAgICAgICAgICB9LFxuICAgICAgICAgIHN0YXRpc3RpYzogJ0F2ZXJhZ2UnLFxuICAgICAgICB9KSxcbiAgICAgIF0sXG4gICAgfSk7XG5cbiAgICAvLyBMYW1iZGEgbWV0cmljc1xuICAgIGNvbnN0IGxhbWJkYU1ldHJpY3NXaWRnZXQgPSBuZXcgY2xvdWR3YXRjaC5HcmFwaFdpZGdldCh7XG4gICAgICB0aXRsZTogJ0xhbWJkYSBGdW5jdGlvbiBNZXRyaWNzJyxcbiAgICAgIGxlZnQ6IFtcbiAgICAgICAgYXBpU3RhY2suZG9jdG9yQmFzaWNJbmZvRnVuY3Rpb24ubWV0cmljSW52b2NhdGlvbnMoKSxcbiAgICAgICAgYXBpU3RhY2suZG9jdG9yUHJvZmlsZUZ1bmN0aW9uLm1ldHJpY0ludm9jYXRpb25zKCksXG4gICAgICAgIGFwaVN0YWNrLmNvbnN1bHRhdGlvblNlcnZpY2VzRnVuY3Rpb24ubWV0cmljSW52b2NhdGlvbnMoKSxcbiAgICAgICAgYXBpU3RhY2suZG9jdG9yQXZhaWxhYmlsaXR5RnVuY3Rpb24ubWV0cmljSW52b2NhdGlvbnMoKSxcbiAgICAgIF0sXG4gICAgICByaWdodDogW1xuICAgICAgICBhcGlTdGFjay5kb2N0b3JCYXNpY0luZm9GdW5jdGlvbi5tZXRyaWNFcnJvcnMoKSxcbiAgICAgICAgYXBpU3RhY2suZG9jdG9yUHJvZmlsZUZ1bmN0aW9uLm1ldHJpY0Vycm9ycygpLFxuICAgICAgICBhcGlTdGFjay5jb25zdWx0YXRpb25TZXJ2aWNlc0Z1bmN0aW9uLm1ldHJpY0Vycm9ycygpLFxuICAgICAgICBhcGlTdGFjay5kb2N0b3JBdmFpbGFiaWxpdHlGdW5jdGlvbi5tZXRyaWNFcnJvcnMoKSxcbiAgICAgIF0sXG4gICAgfSk7XG5cbiAgICAvLyBFcnJvciByYXRlIHdpZGdldFxuICAgIGNvbnN0IGVycm9yUmF0ZVdpZGdldCA9IG5ldyBjbG91ZHdhdGNoLkdyYXBoV2lkZ2V0KHtcbiAgICAgIHRpdGxlOiAnRXJyb3IgUmF0ZXMnLFxuICAgICAgbGVmdDogW1xuICAgICAgICBuZXcgY2xvdWR3YXRjaC5NZXRyaWMoe1xuICAgICAgICAgIG5hbWVzcGFjZTogJ0FXUy9BcGlHYXRld2F5VjInLFxuICAgICAgICAgIG1ldHJpY05hbWU6ICc0WFhFcnJvcicsXG4gICAgICAgICAgZGltZW5zaW9uc01hcDoge1xuICAgICAgICAgICAgQXBpSWQ6IGFwaVN0YWNrLmh0dHBBcGkuaHR0cEFwaUlkLFxuICAgICAgICAgIH0sXG4gICAgICAgICAgc3RhdGlzdGljOiAnU3VtJyxcbiAgICAgICAgfSksXG4gICAgICAgIG5ldyBjbG91ZHdhdGNoLk1ldHJpYyh7XG4gICAgICAgICAgbmFtZXNwYWNlOiAnQVdTL0FwaUdhdGV3YXlWMicsXG4gICAgICAgICAgbWV0cmljTmFtZTogJzVYWEVycm9yJyxcbiAgICAgICAgICBkaW1lbnNpb25zTWFwOiB7XG4gICAgICAgICAgICBBcGlJZDogYXBpU3RhY2suaHR0cEFwaS5odHRwQXBpSWQsXG4gICAgICAgICAgfSxcbiAgICAgICAgICBzdGF0aXN0aWM6ICdTdW0nLFxuICAgICAgICB9KSxcbiAgICAgIF0sXG4gICAgfSk7XG5cbiAgICBkYXNoYm9hcmQuYWRkV2lkZ2V0cyhcbiAgICAgIGFwaU1ldHJpY3NXaWRnZXQsXG4gICAgICBsYW1iZGFNZXRyaWNzV2lkZ2V0LFxuICAgICAgZXJyb3JSYXRlV2lkZ2V0XG4gICAgKTtcblxuICAgIC8vIE91dHB1dCBkYXNoYm9hcmQgVVJMXG4gICAgbmV3IGNkay5DZm5PdXRwdXQodGhpcywgJ0Rhc2hib2FyZFVybCcsIHtcbiAgICAgIHZhbHVlOiBgaHR0cHM6Ly8ke3RoaXMucmVnaW9ufS5jb25zb2xlLmF3cy5hbWF6b24uY29tL2Nsb3Vkd2F0Y2gvaG9tZT9yZWdpb249JHt0aGlzLnJlZ2lvbn0jZGFzaGJvYXJkczpuYW1lPSR7ZGFzaGJvYXJkLmRhc2hib2FyZE5hbWV9YCxcbiAgICAgIGV4cG9ydE5hbWU6IGAke2Vudmlyb25tZW50fS1kYXNoYm9hcmQtdXJsYCxcbiAgICB9KTtcbiAgfVxufSJdfQ==