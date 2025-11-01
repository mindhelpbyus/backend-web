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
exports.ApiStack = void 0;
const cdk = __importStar(require("aws-cdk-lib"));
const lambda = __importStar(require("aws-cdk-lib/aws-lambda"));
const apigateway = __importStar(require("aws-cdk-lib/aws-apigatewayv2"));
const integrations = __importStar(require("aws-cdk-lib/aws-apigatewayv2-integrations"));
const iam = __importStar(require("aws-cdk-lib/aws-iam"));
const logs = __importStar(require("aws-cdk-lib/aws-logs"));
const environment_1 = require("../config/environment");
class ApiStack extends cdk.Stack {
    constructor(scope, id, props) {
        super(scope, id, props);
        const { environment, config, databaseStack } = props;
        // Create Lambda execution role
        this.lambdaRole = new iam.Role(this, 'LambdaExecutionRole', {
            assumedBy: new iam.ServicePrincipal('lambda.amazonaws.com'),
            managedPolicies: [
                iam.ManagedPolicy.fromAwsManagedPolicyName('service-role/AWSLambdaBasicExecutionRole'),
            ],
        });
        // Grant CloudWatch Logs permissions
        this.lambdaRole.addToPolicy(new iam.PolicyStatement({
            effect: iam.Effect.ALLOW,
            actions: [
                'logs:CreateLogGroup',
                'logs:CreateLogStream',
                'logs:PutLogEvents',
                'logs:DescribeLogStreams',
                'logs:DescribeLogGroups',
            ],
            resources: ['*'],
        }));
        // Grant DynamoDB permissions to all tables
        databaseStack.patientsTable.grantReadWriteData(this.lambdaRole);
        databaseStack.doctorsTable.grantReadWriteData(this.lambdaRole);
        databaseStack.appointmentsTable.grantReadWriteData(this.lambdaRole);
        databaseStack.chatSessionsTable.grantReadWriteData(this.lambdaRole);
        databaseStack.websocketConnectionsTable.grantReadWriteData(this.lambdaRole);
        databaseStack.doctorBasicInfoTable.grantReadWriteData(this.lambdaRole);
        databaseStack.doctorProfileTable.grantReadWriteData(this.lambdaRole);
        databaseStack.consultationServicesTable.grantReadWriteData(this.lambdaRole);
        databaseStack.doctorAvailabilityTable.grantReadWriteData(this.lambdaRole);
        // Create common environment variables
        const commonEnvironment = {
            NODE_ENV: config.nodeEnv,
            REGION: this.region,
            LOG_LEVEL: environment === 'prod' ? 'INFO' : 'DEBUG',
            // Table names
            PATIENTS_TABLE: databaseStack.patientsTable.tableName,
            DOCTORS_TABLE: databaseStack.doctorsTable.tableName,
            APPOINTMENTS_TABLE: databaseStack.appointmentsTable.tableName,
            CHAT_SESSIONS_TABLE: databaseStack.chatSessionsTable.tableName,
            WEBSOCKET_CONNECTIONS_TABLE: databaseStack.websocketConnectionsTable.tableName,
            DOCTOR_BASIC_INFO_TABLE: databaseStack.doctorBasicInfoTable.tableName,
            DOCTOR_PROFILE_TABLE: databaseStack.doctorProfileTable.tableName,
            CONSULTATION_SERVICES_TABLE: databaseStack.consultationServicesTable.tableName,
            DOCTOR_AVAILABILITY_TABLE: databaseStack.doctorAvailabilityTable.tableName,
            // Security
            JWT_SECRET: environment === 'prod'
                ? 'CHANGE-IN-PRODUCTION-USE-SECRETS-MANAGER'
                : 'dev-jwt-secret-key',
        };
        // Create Lambda functions
        this.doctorBasicInfoFunction = this.createLambdaFunction('DoctorBasicInfoFunction', 'doctor-basic-info', environment, config, {
            ...commonEnvironment,
            SERVICE_NAME: 'doctor-basic-info',
        });
        this.doctorProfileFunction = this.createLambdaFunction('DoctorProfileFunction', 'doctor-profile', environment, config, {
            ...commonEnvironment,
            SERVICE_NAME: 'doctor-profile',
        });
        this.consultationServicesFunction = this.createLambdaFunction('ConsultationServicesFunction', 'consultation-services', environment, config, {
            ...commonEnvironment,
            SERVICE_NAME: 'consultation-services',
        });
        this.doctorAvailabilityFunction = this.createLambdaFunction('DoctorAvailabilityFunction', 'doctor-availability', environment, config, {
            ...commonEnvironment,
            SERVICE_NAME: 'doctor-availability',
        });
        this.doctorAggregationFunction = this.createLambdaFunction('DoctorAggregationFunction', 'doctor-aggregation', environment, config, {
            ...commonEnvironment,
            SERVICE_NAME: 'doctor-aggregation',
            CACHE_TTL: '300000',
            CACHE_MAX_ENTRIES: '1000',
        }, 1024 // Higher memory for aggregation
        );
        this.patientsFunction = this.createLambdaFunction('PatientsFunction', 'patients', environment, config, {
            ...commonEnvironment,
            SERVICE_NAME: 'patients',
        });
        this.appointmentsFunction = this.createLambdaFunction('AppointmentsFunction', 'appointments', environment, config, {
            ...commonEnvironment,
            SERVICE_NAME: 'appointments',
        });
        this.chatbotFunction = this.createLambdaFunction('ChatbotFunction', 'chatbot', environment, config, {
            ...commonEnvironment,
            SERVICE_NAME: 'chatbot',
            OPENAI_API_KEY: 'your-openai-api-key-here',
            OPENAI_MODEL: 'gpt-3.5-turbo',
            MAX_TOKENS: '1000',
            TEMPERATURE: '0.7',
        });
        // Legacy doctors function
        this.doctorsFunction = this.createLambdaFunction('DoctorsFunction', 'doctors', environment, config, {
            ...commonEnvironment,
            SERVICE_NAME: 'doctors',
        });
        // WebSocket Lambda with additional permissions
        const websocketRole = new iam.Role(this, 'WebSocketLambdaRole', {
            assumedBy: new iam.ServicePrincipal('lambda.amazonaws.com'),
            managedPolicies: [
                iam.ManagedPolicy.fromAwsManagedPolicyName('service-role/AWSLambdaBasicExecutionRole'),
            ],
        });
        websocketRole.addToPolicy(new iam.PolicyStatement({
            effect: iam.Effect.ALLOW,
            actions: [
                'execute-api:ManageConnections',
                'bedrock:InvokeModel',
                'bedrock:InvokeModelWithResponseStream',
            ],
            resources: ['*'],
        }));
        databaseStack.chatSessionsTable.grantReadWriteData(websocketRole);
        databaseStack.websocketConnectionsTable.grantReadWriteData(websocketRole);
        this.websocketChatbotFunction = new lambda.Function(this, 'WebSocketChatbotFunction', {
            functionName: (0, environment_1.getLambdaFunctionName)('chatbot-websocket', environment),
            runtime: lambda.Runtime.NODEJS_18_X,
            handler: 'handler.handler',
            code: lambda.Code.fromAsset('../src/lambdas/chatbot-websocket/dist'),
            role: websocketRole,
            timeout: cdk.Duration.seconds(config.lambda.timeout),
            memorySize: config.lambda.memorySize,
            logRetention: config.lambda.logRetention,
            environment: {
                ...commonEnvironment,
                SERVICE_NAME: 'chatbot-websocket',
                BEDROCK_MODEL_ID: 'amazon.nova-lite-v1:0',
                MAX_TOKENS: '2000',
                TEMPERATURE: '0.7',
            },
        });
        // Create HTTP API
        this.httpApi = new apigateway.HttpApi(this, 'TelehealthHttpApi', {
            apiName: `telehealth-api-${environment}`,
            description: `Telehealth HTTP API - ${environment.toUpperCase()} environment`,
            corsPreflight: {
                allowOrigins: config.security.corsOrigins,
                allowMethods: [
                    apigateway.CorsHttpMethod.GET,
                    apigateway.CorsHttpMethod.POST,
                    apigateway.CorsHttpMethod.PUT,
                    apigateway.CorsHttpMethod.DELETE,
                    apigateway.CorsHttpMethod.OPTIONS,
                ],
                allowHeaders: ['Content-Type', 'Authorization', 'X-Request-ID'],
            },
        });
        // Create WebSocket API
        this.websocketApi = new apigateway.WebSocketApi(this, 'TelehealthWebSocketApi', {
            apiName: `telehealth-websocket-${environment}`,
            description: `Telehealth WebSocket API - ${environment.toUpperCase()} environment`,
        });
        // Add HTTP API routes
        this.addHttpApiRoutes();
        // Add WebSocket API routes
        this.addWebSocketApiRoutes();
        // Create API stages
        new apigateway.HttpStage(this, 'HttpApiStage', {
            httpApi: this.httpApi,
            stageName: environment,
            autoDeploy: true,
        });
        new apigateway.WebSocketStage(this, 'WebSocketApiStage', {
            webSocketApi: this.websocketApi,
            stageName: environment,
            autoDeploy: true,
        });
        // Stack outputs
        new cdk.CfnOutput(this, 'HttpApiUrl', {
            value: this.httpApi.url,
            exportName: `${environment}-http-api-url`,
        });
        new cdk.CfnOutput(this, 'WebSocketApiUrl', {
            value: this.websocketApi.apiEndpoint,
            exportName: `${environment}-websocket-api-url`,
        });
        new cdk.CfnOutput(this, 'HttpApiId', {
            value: this.httpApi.httpApiId,
            exportName: `${environment}-http-api-id`,
        });
        new cdk.CfnOutput(this, 'WebSocketApiId', {
            value: this.websocketApi.apiId,
            exportName: `${environment}-websocket-api-id`,
        });
    }
    createLambdaFunction(constructId, serviceName, environment, config, environmentVars, memorySize) {
        // Create log group
        const logGroup = new logs.LogGroup(this, `${constructId}LogGroup`, {
            logGroupName: `/aws/lambda/${(0, environment_1.getLambdaFunctionName)(serviceName, environment)}`,
            retention: config.lambda.logRetention,
            removalPolicy: cdk.RemovalPolicy.DESTROY,
        });
        return new lambda.Function(this, constructId, {
            functionName: (0, environment_1.getLambdaFunctionName)(serviceName, environment),
            runtime: lambda.Runtime.NODEJS_18_X,
            handler: 'handler.handler',
            code: lambda.Code.fromAsset(`../src/lambdas/${serviceName}/dist`),
            role: this.lambdaRole,
            timeout: cdk.Duration.seconds(config.lambda.timeout),
            memorySize: memorySize || config.lambda.memorySize,
            logGroup,
            environment: environmentVars,
            tracing: config.lambda.enableXRay ? lambda.Tracing.ACTIVE : lambda.Tracing.DISABLED,
        });
    }
    addHttpApiRoutes() {
        // Create integrations
        const doctorBasicInfoIntegration = new integrations.HttpLambdaIntegration('DoctorBasicInfoIntegration', this.doctorBasicInfoFunction);
        const doctorProfileIntegration = new integrations.HttpLambdaIntegration('DoctorProfileIntegration', this.doctorProfileFunction);
        const consultationServicesIntegration = new integrations.HttpLambdaIntegration('ConsultationServicesIntegration', this.consultationServicesFunction);
        const doctorAvailabilityIntegration = new integrations.HttpLambdaIntegration('DoctorAvailabilityIntegration', this.doctorAvailabilityFunction);
        const doctorAggregationIntegration = new integrations.HttpLambdaIntegration('DoctorAggregationIntegration', this.doctorAggregationFunction);
        const patientsIntegration = new integrations.HttpLambdaIntegration('PatientsIntegration', this.patientsFunction);
        const appointmentsIntegration = new integrations.HttpLambdaIntegration('AppointmentsIntegration', this.appointmentsFunction);
        const chatbotIntegration = new integrations.HttpLambdaIntegration('ChatbotIntegration', this.chatbotFunction);
        const doctorsIntegration = new integrations.HttpLambdaIntegration('DoctorsIntegration', this.doctorsFunction);
        // Doctor Basic Info routes
        this.httpApi.addRoutes({
            path: '/doctors/basic',
            methods: [apigateway.HttpMethod.GET, apigateway.HttpMethod.POST],
            integration: doctorBasicInfoIntegration,
        });
        this.httpApi.addRoutes({
            path: '/doctors/basic/{doctorId}',
            methods: [apigateway.HttpMethod.GET, apigateway.HttpMethod.PUT, apigateway.HttpMethod.DELETE],
            integration: doctorBasicInfoIntegration,
        });
        // Doctor Profile routes
        this.httpApi.addRoutes({
            path: '/doctors/{doctorId}/profile',
            methods: [apigateway.HttpMethod.GET, apigateway.HttpMethod.POST, apigateway.HttpMethod.PUT, apigateway.HttpMethod.DELETE],
            integration: doctorProfileIntegration,
        });
        this.httpApi.addRoutes({
            path: '/doctors/{doctorId}/profile/reviews',
            methods: [apigateway.HttpMethod.GET, apigateway.HttpMethod.POST],
            integration: doctorProfileIntegration,
        });
        // Consultation Services routes
        this.httpApi.addRoutes({
            path: '/doctors/{doctorId}/services',
            methods: [apigateway.HttpMethod.GET, apigateway.HttpMethod.POST],
            integration: consultationServicesIntegration,
        });
        this.httpApi.addRoutes({
            path: '/doctors/{doctorId}/services/{serviceId}',
            methods: [apigateway.HttpMethod.PUT, apigateway.HttpMethod.DELETE],
            integration: consultationServicesIntegration,
        });
        // Doctor Availability routes
        this.httpApi.addRoutes({
            path: '/doctors/{doctorId}/availability',
            methods: [apigateway.HttpMethod.GET, apigateway.HttpMethod.POST],
            integration: doctorAvailabilityIntegration,
        });
        this.httpApi.addRoutes({
            path: '/doctors/{doctorId}/availability/{availabilityId}',
            methods: [apigateway.HttpMethod.PUT, apigateway.HttpMethod.DELETE],
            integration: doctorAvailabilityIntegration,
        });
        // Doctor Aggregation routes
        this.httpApi.addRoutes({
            path: '/doctors/{doctorId}/complete',
            methods: [apigateway.HttpMethod.GET],
            integration: doctorAggregationIntegration,
        });
        this.httpApi.addRoutes({
            path: '/doctors/aggregated/{doctorId}',
            methods: [apigateway.HttpMethod.GET],
            integration: doctorAggregationIntegration,
        });
        this.httpApi.addRoutes({
            path: '/doctors/search',
            methods: [apigateway.HttpMethod.GET],
            integration: doctorAggregationIntegration,
        });
        // Patient routes
        this.httpApi.addRoutes({
            path: '/patients',
            methods: [apigateway.HttpMethod.GET, apigateway.HttpMethod.POST],
            integration: patientsIntegration,
        });
        this.httpApi.addRoutes({
            path: '/patients/{patientId}',
            methods: [apigateway.HttpMethod.GET, apigateway.HttpMethod.PUT, apigateway.HttpMethod.DELETE],
            integration: patientsIntegration,
        });
        // Auth routes
        this.httpApi.addRoutes({
            path: '/auth/signup',
            methods: [apigateway.HttpMethod.POST],
            integration: patientsIntegration,
        });
        this.httpApi.addRoutes({
            path: '/auth/login',
            methods: [apigateway.HttpMethod.POST],
            integration: patientsIntegration,
        });
        // Appointment routes
        this.httpApi.addRoutes({
            path: '/appointments',
            methods: [apigateway.HttpMethod.GET, apigateway.HttpMethod.POST],
            integration: appointmentsIntegration,
        });
        this.httpApi.addRoutes({
            path: '/appointments/{appointmentId}',
            methods: [apigateway.HttpMethod.GET, apigateway.HttpMethod.PUT, apigateway.HttpMethod.DELETE],
            integration: appointmentsIntegration,
        });
        // Chatbot routes
        this.httpApi.addRoutes({
            path: '/chat/start',
            methods: [apigateway.HttpMethod.POST],
            integration: chatbotIntegration,
        });
        this.httpApi.addRoutes({
            path: '/chat/message',
            methods: [apigateway.HttpMethod.POST],
            integration: chatbotIntegration,
        });
        // Legacy doctor routes
        this.httpApi.addRoutes({
            path: '/legacy/doctors/{proxy+}',
            methods: [apigateway.HttpMethod.ANY],
            integration: doctorsIntegration,
        });
    }
    addWebSocketApiRoutes() {
        const websocketIntegration = new integrations.WebSocketLambdaIntegration('WebSocketChatbotIntegration', this.websocketChatbotFunction);
        this.websocketApi.addRoute('$connect', {
            integration: websocketIntegration,
        });
        this.websocketApi.addRoute('$disconnect', {
            integration: websocketIntegration,
        });
        this.websocketApi.addRoute('startChat', {
            integration: websocketIntegration,
        });
        this.websocketApi.addRoute('sendMessage', {
            integration: websocketIntegration,
        });
    }
}
exports.ApiStack = ApiStack;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiYXBpLXN0YWNrLmpzIiwic291cmNlUm9vdCI6IiIsInNvdXJjZXMiOlsiLi4vYXBpLXN0YWNrLnRzIl0sIm5hbWVzIjpbXSwibWFwcGluZ3MiOiI7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7O0FBQUEsaURBQW1DO0FBQ25DLCtEQUFpRDtBQUNqRCx5RUFBMkQ7QUFDM0Qsd0ZBQTBFO0FBQzFFLHlEQUEyQztBQUMzQywyREFBNkM7QUFHN0MsdURBQWlGO0FBUWpGLE1BQWEsUUFBUyxTQUFRLEdBQUcsQ0FBQyxLQUFLO0lBaUJyQyxZQUFZLEtBQWdCLEVBQUUsRUFBVSxFQUFFLEtBQW9CO1FBQzVELEtBQUssQ0FBQyxLQUFLLEVBQUUsRUFBRSxFQUFFLEtBQUssQ0FBQyxDQUFDO1FBRXhCLE1BQU0sRUFBRSxXQUFXLEVBQUUsTUFBTSxFQUFFLGFBQWEsRUFBRSxHQUFHLEtBQUssQ0FBQztRQUVyRCwrQkFBK0I7UUFDL0IsSUFBSSxDQUFDLFVBQVUsR0FBRyxJQUFJLEdBQUcsQ0FBQyxJQUFJLENBQUMsSUFBSSxFQUFFLHFCQUFxQixFQUFFO1lBQzFELFNBQVMsRUFBRSxJQUFJLEdBQUcsQ0FBQyxnQkFBZ0IsQ0FBQyxzQkFBc0IsQ0FBQztZQUMzRCxlQUFlLEVBQUU7Z0JBQ2YsR0FBRyxDQUFDLGFBQWEsQ0FBQyx3QkFBd0IsQ0FBQywwQ0FBMEMsQ0FBQzthQUN2RjtTQUNGLENBQUMsQ0FBQztRQUVILG9DQUFvQztRQUNwQyxJQUFJLENBQUMsVUFBVSxDQUFDLFdBQVcsQ0FBQyxJQUFJLEdBQUcsQ0FBQyxlQUFlLENBQUM7WUFDbEQsTUFBTSxFQUFFLEdBQUcsQ0FBQyxNQUFNLENBQUMsS0FBSztZQUN4QixPQUFPLEVBQUU7Z0JBQ1AscUJBQXFCO2dCQUNyQixzQkFBc0I7Z0JBQ3RCLG1CQUFtQjtnQkFDbkIseUJBQXlCO2dCQUN6Qix3QkFBd0I7YUFDekI7WUFDRCxTQUFTLEVBQUUsQ0FBQyxHQUFHLENBQUM7U0FDakIsQ0FBQyxDQUFDLENBQUM7UUFFSiwyQ0FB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QUFDLFVBQVUsQ0FBQyxHQUFHLENBQUM7WUFDcEMsV0FBVyxFQUFFLGtCQUFrQjtTQUNoQyxDQUFDLENBQUM7SUFDTCxDQUFDO0lBRU8scUJBQXFCO1FBQzNCLE1BQU0sb0JBQW9CLEdBQUcsSUFBSSxZQUFZLENBQUMsMEJBQTBCLENBQ3RFLDZCQUE2QixFQUM3QixJQUFJLENBQUMsd0JBQXdCLENBQzlCLENBQUM7UUFFRixJQUFJLENBQUMsWUFBWSxDQUFDLFFBQVEsQ0FBQyxVQUFVLEVBQUU7WUFDckMsV0FBVyxFQUFFLG9CQUFvQjtTQUNsQyxDQUFDLENBQUM7UUFFSCxJQUFJLENBQUMsWUFBWSxDQUFDLFFBQVEsQ0FBQyxhQUFhLEVBQUU7WUFDeEMsV0FBVyxFQUFFLG9CQUFvQjtTQUNsQyxDQUFDLENBQUM7UUFFSCxJQUFJLENBQUMsWUFBWSxDQUFDLFFBQVEsQ0FBQyxXQUFXLEVBQUU7WUFDdEMsV0FBVyxFQUFFLG9CQUFvQjtTQUNsQyxDQUFDLENBQUM7UUFFSCxJQUFJLENBQUMsWUFBWSxDQUFDLFFBQVEsQ0FBQyxhQUFhLEVBQUU7WUFDeEMsV0FBVyxFQUFFLG9CQUFvQjtTQUNsQyxDQUFDLENBQUM7SUFDTCxDQUFDO0NBQ0Y7QUFyZ0JELDRCQXFnQkMiLCJzb3VyY2VzQ29udGVudCI6WyJpbXBvcnQgKiBhcyBjZGsgZnJvbSAnYXdzLWNkay1saWInO1xuaW1wb3J0ICogYXMgbGFtYmRhIGZyb20gJ2F3cy1jZGstbGliL2F3cy1sYW1iZGEnO1xuaW1wb3J0ICogYXMgYXBpZ2F0ZXdheSBmcm9tICdhd3MtY2RrLWxpYi9hd3MtYXBpZ2F0ZXdheXYyJztcbmltcG9ydCAqIGFzIGludGVncmF0aW9ucyBmcm9tICdhd3MtY2RrLWxpYi9hd3MtYXBpZ2F0ZXdheXYyLWludGVncmF0aW9ucyc7XG5pbXBvcnQgKiBhcyBpYW0gZnJvbSAnYXdzLWNkay1saWIvYXdzLWlhbSc7XG5pbXBvcnQgKiBhcyBsb2dzIGZyb20gJ2F3cy1jZGstbGliL2F3cy1sb2dzJztcbmltcG9ydCB7IENvbnN0cnVjdCB9IGZyb20gJ2NvbnN0cnVjdHMnO1xuaW1wb3J0IHsgRGF0YWJhc2VTdGFjayB9IGZyb20gJy4vZGF0YWJhc2Utc3RhY2snO1xuaW1wb3J0IHsgRW52aXJvbm1lbnRDb25maWcsIGdldExhbWJkYUZ1bmN0aW9uTmFtZSB9IGZyb20gJy4uL2NvbmZpZy9lbnZpcm9ubWVudCc7XG5cbmV4cG9ydCBpbnRlcmZhY2UgQXBpU3RhY2tQcm9wcyBleHRlbmRzIGNkay5TdGFja1Byb3BzIHtcbiAgZW52aXJvbm1lbnQ6IHN0cmluZztcbiAgY29uZmlnOiBFbnZpcm9ubWVudENvbmZpZztcbiAgZGF0YWJhc2VTdGFjazogRGF0YWJhc2VTdGFjaztcbn1cblxuZXhwb3J0IGNsYXNzIEFwaVN0YWNrIGV4dGVuZHMgY2RrLlN0YWNrIHtcbiAgcHVibGljIHJlYWRvbmx5IGh0dHBBcGk6IGFwaWdhdGV3YXkuSHR0cEFwaTtcbiAgcHVibGljIHJlYWRvbmx5IHdlYnNvY2tldEFwaTogYXBpZ2F0ZXdheS5XZWJTb2NrZXRBcGk7XG4gIHB1YmxpYyByZWFkb25seSBsYW1iZGFSb2xlOiBpYW0uUm9sZTtcbiAgXG4gIC8vIExhbWJkYSBmdW5jdGlvbnNcbiAgcHVibGljIHJlYWRvbmx5IGRvY3RvckJhc2ljSW5mb0Z1bmN0aW9uOiBsYW1iZGEuRnVuY3Rpb247XG4gIHB1YmxpYyByZWFkb25seSBkb2N0b3JQcm9maWxlRnVuY3Rpb246IGxhbWJkYS5GdW5jdGlvbjtcbiAgcHVibGljIHJlYWRvbmx5IGNvbnN1bHRhdGlvblNlcnZpY2VzRnVuY3Rpb246IGxhbWJkYS5GdW5jdGlvbjtcbiAgcHVibGljIHJlYWRvbmx5IGRvY3RvckF2YWlsYWJpbGl0eUZ1bmN0aW9uOiBsYW1iZGEuRnVuY3Rpb247XG4gIHB1YmxpYyByZWFkb25seSBkb2N0b3JBZ2dyZWdhdGlvbkZ1bmN0aW9uOiBsYW1iZGEuRnVuY3Rpb247XG4gIHB1YmxpYyByZWFkb25seSBwYXRpZW50c0Z1bmN0aW9uOiBsYW1iZGEuRnVuY3Rpb247XG4gIHB1YmxpYyByZWFkb25seSBhcHBvaW50bWVudHNGdW5jdGlvbjogbGFtYmRhLkZ1bmN0aW9uO1xuICBwdWJsaWMgcmVhZG9ubHkgY2hhdGJvdEZ1bmN0aW9uOiBsYW1iZGEuRnVuY3Rpb247XG4gIHB1YmxpYyByZWFkb25seSB3ZWJzb2NrZXRDaGF0Ym90RnVuY3Rpb246IGxhbWJkYS5GdW5jdGlvbjtcbiAgcHVibGljIHJlYWRvbmx5IGRvY3RvcnNGdW5jdGlvbjogbGFtYmRhLkZ1bmN0aW9uOyAvLyBMZWdhY3lcblxuICBjb25zdHJ1Y3RvcihzY29wZTogQ29uc3RydWN0LCBpZDogc3RyaW5nLCBwcm9wczogQXBpU3RhY2tQcm9wcykge1xuICAgIHN1cGVyKHNjb3BlLCBpZCwgcHJvcHMpO1xuXG4gICAgY29uc3QgeyBlbnZpcm9ubWVudCwgY29uZmlnLCBkYXRhYmFzZVN0YWNrIH0gPSBwcm9wcztcblxuICAgIC8vIENyZWF0ZSBMYW1iZGEgZXhlY3V0aW9uIHJvbGVcbiAgICB0aGlzLmxhbWJkYVJvbGUgPSBuZXcgaWFtLlJvbGUodGhpcywgJ0xhbWJkYUV4ZWN1dGlvblJvbGUnLCB7XG4gICAgICBhc3N1bWVkQnk6IG5ldyBpYW0uU2VydmljZVByaW5jaXBhbCgnbGFtYmRhLmFtYXpvbmF3cy5jb20nKSxcbiAgICAgIG1hbmFnZWRQb2xpY2llczogW1xuICAgICAgICBpYW0uTWFuYWdlZFBvbGljeS5mcm9tQXdzTWFuYWdlZFBvbGljeU5hbWUoJ3NlcnZpY2Utcm9sZS9BV1NMYW1iZGFCYXNpY0V4ZWN1dGlvblJvbGUnKSxcbiAgICAgIF0sXG4gICAgfSk7XG5cbiAgICAvLyBHcmFudCBDbG91ZFdhdGNoIExvZ3MgcGVybWlzc2lvbnNcbiAgICB0aGlzLmxhbWJkYVJvbGUuYWRkVG9Qb2xpY3kobmV3IGlhbS5Qb2xpY3lTdGF0ZW1lbnQoe1xuICAgICAgZWZmZWN0OiBpYW0uRWZmZWN0LkFMTE9XLFxuICAgICAgYWN0aW9uczogW1xuICAgICAgICAnbG9nczpDcmVhdGVMb2dHcm91cCcsXG4gICAgICAgICdsb2dzOkNyZWF0ZUxvZ1N0cmVhbScsXG4gICAgICAgICdsb2dzOlB1dExvZ0V2ZW50cycsXG4gICAgICAgICdsb2dzOkRlc2NyaWJlTG9nU3RyZWFtcycsXG4gICAgICAgICdsb2dzOkRlc2NyaWJlTG9nR3JvdXBzJyxcbiAgICAgIF0sXG4gICAgICByZXNvdXJjZXM6IFsnKiddLFxuICAgIH0pKTtcblxuICAgIC8vIEdyYW50IER5bmFtb0RCIHBlcm1pc3Npb25zIHRvIGFsbCB0YWJsZXNcbiAgICBkYXRhYmFzZVN0YWNrLnBhdGllbnRzVGFibGUuZ3JhbnRSZWFkV3JpdGVEYXRhKHRoaXMubGFtYmRhUm9sZSk7XG4gICAgZGF0YWJhc2VTdGFjay5kb2N0b3JzVGFibGUuZ3JhbnRSZWFkV3JpdGVEYXRhKHRoaXMubGFtYmRhUm9sZSk7XG4gICAgZGF0YWJhc2VTdGFjay5hcHBvaW50bWVudHNUYWJsZS5ncmFudFJlYWRXcml0ZURhdGEodGhpcy5sYW1iZGFSb2xlKTtcbiAgICBkYXRhYmFzZVN0YWNrLmNoYXRTZXNzaW9uc1RhYmxlLmdyYW50UmVhZFdyaXRlRGF0YSh0aGlzLmxhbWJkYVJvbGUpO1xuICAgIGRhdGFiYXNlU3RhY2sud2Vic29ja2V0Q29ubmVjdGlvbnNUYWJsZS5ncmFudFJlYWRXcml0ZURhdGEodGhpcy5sYW1iZGFSb2xlKTtcbiAgICBkYXRhYmFzZVN0YWNrLmRvY3RvckJhc2ljSW5mb1RhYmxlLmdyYW50UmVhZFdyaXRlRGF0YSh0aGlzLmxhbWJkYVJvbGUpO1xuICAgIGRhdGFiYXNlU3RhY2suZG9jdG9yUHJvZmlsZVRhYmxlLmdyYW50UmVhZFdyaXRlRGF0YSh0aGlzLmxhbWJkYVJvbGUpO1xuICAgIGRhdGFiYXNlU3RhY2suY29uc3VsdGF0aW9uU2VydmljZXNUYWJsZS5ncmFudFJlYWRXcml0ZURhdGEodGhpcy5sYW1iZGFSb2xlKTtcbiAgICBkYXRhYmFzZVN0YWNrLmRvY3RvckF2YWlsYWJpbGl0eVRhYmxlLmdyYW50UmVhZFdyaXRlRGF0YSh0aGlzLmxhbWJkYVJvbGUpO1xuXG4gICAgLy8gQ3JlYXRlIGNvbW1vbiBlbnZpcm9ubWVudCB2YXJpYWJsZXNcbiAgICBjb25zdCBjb21tb25FbnZpcm9ubWVudCA9IHtcbiAgICAgIE5PREVfRU5WOiBjb25maWcubm9kZUVudixcbiAgICAgIFJFR0lPTjogdGhpcy5yZWdpb24sXG4gICAgICBMT0dfTEVWRUw6IGVudmlyb25tZW50ID09PSAncHJvZCcgPyAnSU5GTycgOiAnREVCVUcnLFxuICAgICAgXG4gICAgICAvLyBUYWJsZSBuYW1lc1xuICAgICAgUEFUSUVOVFNfVEFCTEU6IGRhdGFiYXNlU3RhY2sucGF0aWVudHNUYWJsZS50YWJsZU5hbWUsXG4gICAgICBET0NUT1JTX1RBQkxFOiBkYXRhYmFzZVN0YWNrLmRvY3RvcnNUYWJsZS50YWJsZU5hbWUsXG4gICAgICBBUFBPSU5UTUVOVFNfVEFCTEU6IGRhdGFiYXNlU3RhY2suYXBwb2ludG1lbnRzVGFibGUudGFibGVOYW1lLFxuICAgICAgQ0hBVF9TRVNTSU9OU19UQUJMRTogZGF0YWJhc2VTdGFjay5jaGF0U2Vzc2lvbnNUYWJsZS50YWJsZU5hbWUsXG4gICAgICBXRUJTT0NLRVRfQ09OTkVDVElPTlNfVEFCTEU6IGRhdGFiYXNlU3RhY2sud2Vic29ja2V0Q29ubmVjdGlvbnNUYWJsZS50YWJsZU5hbWUsXG4gICAgICBET0NUT1JfQkFTSUNfSU5GT19UQUJMRTogZGF0YWJhc2VTdGFjay5kb2N0b3JCYXNpY0luZm9UYWJsZS50YWJsZU5hbWUsXG4gICAgICBET0NUT1JfUFJPRklMRV9UQUJMRTogZGF0YWJhc2VTdGFjay5kb2N0b3JQcm9maWxlVGFibGUudGFibGVOYW1lLFxuICAgICAgQ09OU1VMVEFUSU9OX1NFUlZJQ0VTX1RBQkxFOiBkYXRhYmFzZVN0YWNrLmNvbnN1bHRhdGlvblNlcnZpY2VzVGFibGUudGFibGVOYW1lLFxuICAgICAgRE9DVE9SX0FWQUlMQUJJTElUWV9UQUJMRTogZGF0YWJhc2VTdGFjay5kb2N0b3JBdmFpbGFiaWxpdHlUYWJsZS50YWJsZU5hbWUsXG4gICAgICBcbiAgICAgIC8vIFNlY3VyaXR5XG4gICAgICBKV1RfU0VDUkVUOiBlbnZpcm9ubWVudCA9PT0gJ3Byb2QnIFxuICAgICAgICA/ICdDSEFOR0UtSU4tUFJPRFVDVElPTi1VU0UtU0VDUkVUUy1NQU5BR0VSJyBcbiAgICAgICAgOiAnZGV2LWp3dC1zZWNyZXQta2V5JyxcbiAgICB9O1xuXG4gICAgLy8gQ3JlYXRlIExhbWJkYSBmdW5jdGlvbnNcbiAgICB0aGlzLmRvY3RvckJhc2ljSW5mb0Z1bmN0aW9uID0gdGhpcy5jcmVhdGVMYW1iZGFGdW5jdGlvbihcbiAgICAgICdEb2N0b3JCYXNpY0luZm9GdW5jdGlvbicsXG4gICAgICAnZG9jdG9yLWJhc2ljLWluZm8nLFxuICAgICAgZW52aXJvbm1lbnQsXG4gICAgICBjb25maWcsXG4gICAgICB7XG4gICAgICAgIC4uLmNvbW1vbkVudmlyb25tZW50LFxuICAgICAgICBTRVJWSUNFX05BTUU6ICdkb2N0b3ItYmFzaWMtaW5mbycsXG4gICAgICB9XG4gICAgKTtcblxuICAgIHRoaXMuZG9jdG9yUHJvZmlsZUZ1bmN0aW9uID0gdGhpcy5jcmVhdGVMYW1iZGFGdW5jdGlvbihcbiAgICAgICdEb2N0b3JQcm9maWxlRnVuY3Rpb24nLFxuICAgICAgJ2RvY3Rvci1wcm9maWxlJyxcbiAgICAgIGVudmlyb25tZW50LFxuICAgICAgY29uZmlnLFxuICAgICAge1xuICAgICAgICAuLi5jb21tb25FbnZpcm9ubWVudCxcbiAgICAgICAgU0VSVklDRV9OQU1FOiAnZG9jdG9yLXByb2ZpbGUnLFxuICAgICAgfVxuICAgICk7XG5cbiAgICB0aGlzLmNvbnN1bHRhdGlvblNlcnZpY2VzRnVuY3Rpb24gPSB0aGlzLmNyZWF0ZUxhbWJkYUZ1bmN0aW9uKFxuICAgICAgJ0NvbnN1bHRhdGlvblNlcnZpY2VzRnVuY3Rpb24nLFxuICAgICAgJ2NvbnN1bHRhdGlvbi1zZXJ2aWNlcycsXG4gICAgICBlbnZpcm9ubWVudCxcbiAgICAgIGNvbmZpZyxcbiAgICAgIHtcbiAgICAgICAgLi4uY29tbW9uRW52aXJvbm1lbnQsXG4gICAgICAgIFNFUlZJQ0VfTkFNRTogJ2NvbnN1bHRhdGlvbi1zZXJ2aWNlcycsXG4gICAgICB9XG4gICAgKTtcblxuICAgIHRoaXMuZG9jdG9yQXZhaWxhYmlsaXR5RnVuY3Rpb24gPSB0aGlzLmNyZWF0ZUxhbWJkYUZ1bmN0aW9uKFxuICAgICAgJ0RvY3RvckF2YWlsYWJpbGl0eUZ1bmN0aW9uJyxcbiAgICAgICdkb2N0b3ItYXZhaWxhYmlsaXR5JyxcbiAgICAgIGVudmlyb25tZW50LFxuICAgICAgY29uZmlnLFxuICAgICAge1xuICAgICAgICAuLi5jb21tb25FbnZpcm9ubWVudCxcbiAgICAgICAgU0VSVklDRV9OQU1FOiAnZG9jdG9yLWF2YWlsYWJpbGl0eScsXG4gICAgICB9XG4gICAgKTtcblxuICAgIHRoaXMuZG9jdG9yQWdncmVnYXRpb25GdW5jdGlvbiA9IHRoaXMuY3JlYXRlTGFtYmRhRnVuY3Rpb24oXG4gICAgICAnRG9jdG9yQWdncmVnYXRpb25GdW5jdGlvbicsXG4gICAgICAnZG9jdG9yLWFnZ3JlZ2F0aW9uJyxcbiAgICAgIGVudmlyb25tZW50LFxuICAgICAgY29uZmlnLFxuICAgICAge1xuICAgICAgICAuLi5jb21tb25FbnZpcm9ubWVudCxcbiAgICAgICAgU0VSVklDRV9OQU1FOiAnZG9jdG9yLWFnZ3JlZ2F0aW9uJyxcbiAgICAgICAgQ0FDSEVfVFRMOiAnMzAwMDAwJyxcbiAgICAgICAgQ0FDSEVfTUFYX0VOVFJJRVM6ICcxMDAwJyxcbiAgICAgIH0sXG4gICAgICAxMDI0IC8vIEhpZ2hlciBtZW1vcnkgZm9yIGFnZ3JlZ2F0aW9uXG4gICAgKTtcblxuICAgIHRoaXMucGF0aWVudHNGdW5jdGlvbiA9IHRoaXMuY3JlYXRlTGFtYmRhRnVuY3Rpb24oXG4gICAgICAnUGF0aWVudHNGdW5jdGlvbicsXG4gICAgICAncGF0aWVudHMnLFxuICAgICAgZW52aXJvbm1lbnQsXG4gICAgICBjb25maWcsXG4gICAgICB7XG4gICAgICAgIC4uLmNvbW1vbkVudmlyb25tZW50LFxuICAgICAgICBTRVJWSUNFX05BTUU6ICdwYXRpZW50cycsXG4gICAgICB9XG4gICAgKTtcblxuICAgIHRoaXMuYXBwb2ludG1lbnRzRnVuY3Rpb24gPSB0aGlzLmNyZWF0ZUxhbWJkYUZ1bmN0aW9uKFxuICAgICAgJ0FwcG9pbnRtZW50c0Z1bmN0aW9uJyxcbiAgICAgICdhcHBvaW50bWVudHMnLFxuICAgICAgZW52aXJvbm1lbnQsXG4gICAgICBjb25maWcsXG4gICAgICB7XG4gICAgICAgIC4uLmNvbW1vbkVudmlyb25tZW50LFxuICAgICAgICBTRVJWSUNFX05BTUU6ICdhcHBvaW50bWVudHMnLFxuICAgICAgfVxuICAgICk7XG5cbiAgICB0aGlzLmNoYXRib3RGdW5jdGlvbiA9IHRoaXMuY3JlYXRlTGFtYmRhRnVuY3Rpb24oXG4gICAgICAnQ2hhdGJvdEZ1bmN0aW9uJyxcbiAgICAgICdjaGF0Ym90JyxcbiAgICAgIGVudmlyb25tZW50LFxuICAgICAgY29uZmlnLFxuICAgICAge1xuICAgICAgICAuLi5jb21tb25FbnZpcm9ubWVudCxcbiAgICAgICAgU0VSVklDRV9OQU1FOiAnY2hhdGJvdCcsXG4gICAgICAgIE9QRU5BSV9BUElfS0VZOiAneW91ci1vcGVuYWktYXBpLWtleS1oZXJlJyxcbiAgICAgICAgT1BFTkFJX01PREVMOiAnZ3B0LTMuNS10dXJibycsXG4gICAgICAgIE1BWF9UT0tFTlM6ICcxMDAwJyxcbiAgICAgICAgVEVNUEVSQVRVUkU6ICcwLjcnLFxuICAgICAgfVxuICAgICk7XG5cbiAgICAvLyBMZWdhY3kgZG9jdG9ycyBmdW5jdGlvblxuICAgIHRoaXMuZG9jdG9yc0Z1bmN0aW9uID0gdGhpcy5jcmVhdGVMYW1iZGFGdW5jdGlvbihcbiAgICAgICdEb2N0b3JzRnVuY3Rpb24nLFxuICAgICAgJ2RvY3RvcnMnLFxuICAgICAgZW52aXJvbm1lbnQsXG4gICAgICBjb25maWcsXG4gICAgICB7XG4gICAgICAgIC4uLmNvbW1vbkVudmlyb25tZW50LFxuICAgICAgICBTRVJWSUNFX05BTUU6ICdkb2N0b3JzJyxcbiAgICAgIH1cbiAgICApO1xuXG4gICAgLy8gV2ViU29ja2V0IExhbWJkYSB3aXRoIGFkZGl0aW9uYWwgcGVybWlzc2lvbnNcbiAgICBjb25zdCB3ZWJzb2NrZXRSb2xlID0gbmV3IGlhbS5Sb2xlKHRoaXMsICdXZWJTb2NrZXRMYW1iZGFSb2xlJywge1xuICAgICAgYXNzdW1lZEJ5OiBuZXcgaWFtLlNlcnZpY2VQcmluY2lwYWwoJ2xhbWJkYS5hbWF6b25hd3MuY29tJyksXG4gICAgICBtYW5hZ2VkUG9saWNpZXM6IFtcbiAgICAgICAgaWFtLk1hbmFnZWRQb2xpY3kuZnJvbUF3c01hbmFnZWRQb2xpY3lOYW1lKCdzZXJ2aWNlLXJvbGUvQVdTTGFtYmRhQmFzaWNFeGVjdXRpb25Sb2xlJyksXG4gICAgICBdLFxuICAgIH0pO1xuXG4gICAgd2Vic29ja2V0Um9sZS5hZGRUb1BvbGljeShuZXcgaWFtLlBvbGljeVN0YXRlbWVudCh7XG4gICAgICBlZmZlY3Q6IGlhbS5FZmZlY3QuQUxMT1csXG4gICAgICBhY3Rpb25zOiBbXG4gICAgICAgICdleGVjdXRlLWFwaTpNYW5hZ2VDb25uZWN0aW9ucycsXG4gICAgICAgICdiZWRyb2NrOkludm9rZU1vZGVsJyxcbiAgICAgICAgJ2JlZHJvY2s6SW52b2tlTW9kZWxXaXRoUmVzcG9uc2VTdHJlYW0nLFxuICAgICAgXSxcbiAgICAgIHJlc291cmNlczogWycqJ10sXG4gICAgfSkpO1xuXG4gICAgZGF0YWJhc2VTdGFjay5jaGF0U2Vzc2lvbnNUYWJsZS5ncmFudFJlYWRXcml0ZURhdGEod2Vic29ja2V0Um9sZSk7XG4gICAgZGF0YWJhc2VTdGFjay53ZWJzb2NrZXRDb25uZWN0aW9uc1RhYmxlLmdyYW50UmVhZFdyaXRlRGF0YSh3ZWJzb2NrZXRSb2xlKTtcblxuICAgIHRoaXMud2Vic29ja2V0Q2hhdGJvdEZ1bmN0aW9uID0gbmV3IGxhbWJkYS5GdW5jdGlvbih0aGlzLCAnV2ViU29ja2V0Q2hhdGJvdEZ1bmN0aW9uJywge1xuICAgICAgZnVuY3Rpb25OYW1lOiBnZXRMYW1iZGFGdW5jdGlvbk5hbWUoJ2NoYXRib3Qtd2Vic29ja2V0JywgZW52aXJvbm1lbnQpLFxuICAgICAgcnVudGltZTogbGFtYmRhLlJ1bnRpbWUuTk9ERUpTXzE4X1gsXG4gICAgICBoYW5kbGVyOiAnaGFuZGxlci5oYW5kbGVyJyxcbiAgICAgIGNvZGU6IGxhbWJkYS5Db2RlLmZyb21Bc3NldCgnLi4vc3JjL2xhbWJkYXMvY2hhdGJvdC13ZWJzb2NrZXQvZGlzdCcpLFxuICAgICAgcm9sZTogd2Vic29ja2V0Um9sZSxcbiAgICAgIHRpbWVvdXQ6IGNkay5EdXJhdGlvbi5zZWNvbmRzKGNvbmZpZy5sYW1iZGEudGltZW91dCksXG4gICAgICBtZW1vcnlTaXplOiBjb25maWcubGFtYmRhLm1lbW9yeVNpemUsXG4gICAgICBsb2dSZXRlbnRpb246IGNvbmZpZy5sYW1iZGEubG9nUmV0ZW50aW9uLFxuICAgICAgZW52aXJvbm1lbnQ6IHtcbiAgICAgICAgLi4uY29tbW9uRW52aXJvbm1lbnQsXG4gICAgICAgIFNFUlZJQ0VfTkFNRTogJ2NoYXRib3Qtd2Vic29ja2V0JyxcbiAgICAgICAgQkVEUk9DS19NT0RFTF9JRDogJ2FtYXpvbi5ub3ZhLWxpdGUtdjE6MCcsXG4gICAgICAgIE1BWF9UT0tFTlM6ICcyMDAwJyxcbiAgICAgICAgVEVNUEVSQVRVUkU6ICcwLjcnLFxuICAgICAgfSxcbiAgICB9KTtcblxuICAgIC8vIENyZWF0ZSBIVFRQIEFQSVxuICAgIHRoaXMuaHR0cEFwaSA9IG5ldyBhcGlnYXRld2F5Lkh0dHBBcGkodGhpcywgJ1RlbGVoZWFsdGhIdHRwQXBpJywge1xuICAgICAgYXBpTmFtZTogYHRlbGVoZWFsdGgtYXBpLSR7ZW52aXJvbm1lbnR9YCxcbiAgICAgIGRlc2NyaXB0aW9uOiBgVGVsZWhlYWx0aCBIVFRQIEFQSSAtICR7ZW52aXJvbm1lbnQudG9VcHBlckNhc2UoKX0gZW52aXJvbm1lbnRgLFxuICAgICAgY29yc1ByZWZsaWdodDoge1xuICAgICAgICBhbGxvd09yaWdpbnM6IGNvbmZpZy5zZWN1cml0eS5jb3JzT3JpZ2lucyxcbiAgICAgICAgYWxsb3dNZXRob2RzOiBbXG4gICAgICAgICAgYXBpZ2F0ZXdheS5Db3JzSHR0cE1ldGhvZC5HRVQsXG4gICAgICAgICAgYXBpZ2F0ZXdheS5Db3JzSHR0cE1ldGhvZC5QT1NULFxuICAgICAgICAgIGFwaWdhdGV3YXkuQ29yc0h0dHBNZXRob2QuUFVULFxuICAgICAgICAgIGFwaWdhdGV3YXkuQ29yc0h0dHBNZXRob2QuREVMRVRFLFxuICAgICAgICAgIGFwaWdhdGV3YXkuQ29yc0h0dHBNZXRob2QuT1BUSU9OUyxcbiAgICAgICAgXSxcbiAgICAgICAgYWxsb3dIZWFkZXJzOiBbJ0NvbnRlbnQtVHlwZScsICdBdXRob3JpemF0aW9uJywgJ1gtUmVxdWVzdC1JRCddLFxuICAgICAgfSxcbiAgICB9KTtcblxuICAgIC8vIENyZWF0ZSBXZWJTb2NrZXQgQVBJXG4gICAgdGhpcy53ZWJzb2NrZXRBcGkgPSBuZXcgYXBpZ2F0ZXdheS5XZWJTb2NrZXRBcGkodGhpcywgJ1RlbGVoZWFsdGhXZWJTb2NrZXRBcGknLCB7XG4gICAgICBhcGlOYW1lOiBgdGVsZWhlYWx0aC13ZWJzb2NrZXQtJHtlbnZpcm9ubWVudH1gLFxuICAgICAgZGVzY3JpcHRpb246IGBUZWxlaGVhbHRoIFdlYlNvY2tldCBBUEkgLSAke2Vudmlyb25tZW50LnRvVXBwZXJDYXNlKCl9IGVudmlyb25tZW50YCxcbiAgICB9KTtcblxuICAgIC8vIEFkZCBIVFRQIEFQSSByb3V0ZXNcbiAgICB0aGlzLmFkZEh0dHBBcGlSb3V0ZXMoKTtcblxuICAgIC8vIEFkZCBXZWJTb2NrZXQgQVBJIHJvdXRlc1xuICAgIHRoaXMuYWRkV2ViU29ja2V0QXBpUm91dGVzKCk7XG5cbiAgICAvLyBDcmVhdGUgQVBJIHN0YWdlc1xuICAgIG5ldyBhcGlnYXRld2F5Lkh0dHBTdGFnZSh0aGlzLCAnSHR0cEFwaVN0YWdlJywge1xuICAgICAgaHR0cEFwaTogdGhpcy5odHRwQXBpLFxuICAgICAgc3RhZ2VOYW1lOiBlbnZpcm9ubWVudCxcbiAgICAgIGF1dG9EZXBsb3k6IHRydWUsXG4gICAgfSk7XG5cbiAgICBuZXcgYXBpZ2F0ZXdheS5XZWJTb2NrZXRTdGFnZSh0aGlzLCAnV2ViU29ja2V0QXBpU3RhZ2UnLCB7XG4gICAgICB3ZWJTb2NrZXRBcGk6IHRoaXMud2Vic29ja2V0QXBpLFxuICAgICAgc3RhZ2VOYW1lOiBlbnZpcm9ubWVudCxcbiAgICAgIGF1dG9EZXBsb3k6IHRydWUsXG4gICAgfSk7XG5cbiAgICAvLyBTdGFjayBvdXRwdXRzXG4gICAgbmV3IGNkay5DZm5PdXRwdXQodGhpcywgJ0h0dHBBcGlVcmwnLCB7XG4gICAgICB2YWx1ZTogdGhpcy5odHRwQXBpLnVybCEsXG4gICAgICBleHBvcnROYW1lOiBgJHtlbnZpcm9ubWVudH0taHR0cC1hcGktdXJsYCxcbiAgICB9KTtcblxuICAgIG5ldyBjZGsuQ2ZuT3V0cHV0KHRoaXMsICdXZWJTb2NrZXRBcGlVcmwnLCB7XG4gICAgICB2YWx1ZTogdGhpcy53ZWJzb2NrZXRBcGkuYXBpRW5kcG9pbnQsXG4gICAgICBleHBvcnROYW1lOiBgJHtlbnZpcm9ubWVudH0td2Vic29ja2V0LWFwaS11cmxgLFxuICAgIH0pO1xuXG4gICAgbmV3IGNkay5DZm5PdXRwdXQodGhpcywgJ0h0dHBBcGlJZCcsIHtcbiAgICAgIHZhbHVlOiB0aGlzLmh0dHBBcGkuaHR0cEFwaUlkLFxuICAgICAgZXhwb3J0TmFtZTogYCR7ZW52aXJvbm1lbnR9LWh0dHAtYXBpLWlkYCxcbiAgICB9KTtcblxuICAgIG5ldyBjZGsuQ2ZuT3V0cHV0KHRoaXMsICdXZWJTb2NrZXRBcGlJZCcsIHtcbiAgICAgIHZhbHVlOiB0aGlzLndlYnNvY2tldEFwaS5hcGlJZCxcbiAgICAgIGV4cG9ydE5hbWU6IGAke2Vudmlyb25tZW50fS13ZWJzb2NrZXQtYXBpLWlkYCxcbiAgICB9KTtcbiAgfVxuXG4gIHByaXZhdGUgY3JlYXRlTGFtYmRhRnVuY3Rpb24oXG4gICAgY29uc3RydWN0SWQ6IHN0cmluZyxcbiAgICBzZXJ2aWNlTmFtZTogc3RyaW5nLFxuICAgIGVudmlyb25tZW50OiBzdHJpbmcsXG4gICAgY29uZmlnOiBFbnZpcm9ubWVudENvbmZpZyxcbiAgICBlbnZpcm9ubWVudFZhcnM6IFJlY29yZDxzdHJpbmcsIHN0cmluZz4sXG4gICAgbWVtb3J5U2l6ZT86IG51bWJlclxuICApOiBsYW1iZGEuRnVuY3Rpb24ge1xuICAgIC8vIENyZWF0ZSBsb2cgZ3JvdXBcbiAgICBjb25zdCBsb2dHcm91cCA9IG5ldyBsb2dzLkxvZ0dyb3VwKHRoaXMsIGAke2NvbnN0cnVjdElkfUxvZ0dyb3VwYCwge1xuICAgICAgbG9nR3JvdXBOYW1lOiBgL2F3cy9sYW1iZGEvJHtnZXRMYW1iZGFGdW5jdGlvbk5hbWUoc2VydmljZU5hbWUsIGVudmlyb25tZW50KX1gLFxuICAgICAgcmV0ZW50aW9uOiBjb25maWcubGFtYmRhLmxvZ1JldGVudGlvbixcbiAgICAgIHJlbW92YWxQb2xpY3k6IGNkay5SZW1vdmFsUG9saWN5LkRFU1RST1ksXG4gICAgfSk7XG5cbiAgICByZXR1cm4gbmV3IGxhbWJkYS5GdW5jdGlvbih0aGlzLCBjb25zdHJ1Y3RJZCwge1xuICAgICAgZnVuY3Rpb25OYW1lOiBnZXRMYW1iZGFGdW5jdGlvbk5hbWUoc2VydmljZU5hbWUsIGVudmlyb25tZW50KSxcbiAgICAgIHJ1bnRpbWU6IGxhbWJkYS5SdW50aW1lLk5PREVKU18xOF9YLFxuICAgICAgaGFuZGxlcjogJ2hhbmRsZXIuaGFuZGxlcicsXG4gICAgICBjb2RlOiBsYW1iZGEuQ29kZS5mcm9tQXNzZXQoYC4uL3NyYy9sYW1iZGFzLyR7c2VydmljZU5hbWV9L2Rpc3RgKSxcbiAgICAgIHJvbGU6IHRoaXMubGFtYmRhUm9sZSxcbiAgICAgIHRpbWVvdXQ6IGNkay5EdXJhdGlvbi5zZWNvbmRzKGNvbmZpZy5sYW1iZGEudGltZW91dCksXG4gICAgICBtZW1vcnlTaXplOiBtZW1vcnlTaXplIHx8IGNvbmZpZy5sYW1iZGEubWVtb3J5U2l6ZSxcbiAgICAgIGxvZ0dyb3VwLFxuICAgICAgZW52aXJvbm1lbnQ6IGVudmlyb25tZW50VmFycyxcbiAgICAgIHRyYWNpbmc6IGNvbmZpZy5sYW1iZGEuZW5hYmxlWFJheSA/IGxhbWJkYS5UcmFjaW5nLkFDVElWRSA6IGxhbWJkYS5UcmFjaW5nLkRJU0FCTEVELFxuICAgIH0pO1xuICB9XG5cbiAgcHJpdmF0ZSBhZGRIdHRwQXBpUm91dGVzKCk6IHZvaWQge1xuICAgIC8vIENyZWF0ZSBpbnRlZ3JhdGlvbnNcbiAgICBjb25zdCBkb2N0b3JCYXNpY0luZm9JbnRlZ3JhdGlvbiA9IG5ldyBpbnRlZ3JhdGlvbnMuSHR0cExhbWJkYUludGVncmF0aW9uKFxuICAgICAgJ0RvY3RvckJhc2ljSW5mb0ludGVncmF0aW9uJyxcbiAgICAgIHRoaXMuZG9jdG9yQmFzaWNJbmZvRnVuY3Rpb25cbiAgICApO1xuXG4gICAgY29uc3QgZG9jdG9yUHJvZmlsZUludGVncmF0aW9uID0gbmV3IGludGVncmF0aW9ucy5IdHRwTGFtYmRhSW50ZWdyYXRpb24oXG4gICAgICAnRG9jdG9yUHJvZmlsZUludGVncmF0aW9uJyxcbiAgICAgIHRoaXMuZG9jdG9yUHJvZmlsZUZ1bmN0aW9uXG4gICAgKTtcblxuICAgIGNvbnN0IGNvbnN1bHRhdGlvblNlcnZpY2VzSW50ZWdyYXRpb24gPSBuZXcgaW50ZWdyYXRpb25zLkh0dHBMYW1iZGFJbnRlZ3JhdGlvbihcbiAgICAgICdDb25zdWx0YXRpb25TZXJ2aWNlc0ludGVncmF0aW9uJyxcbiAgICAgIHRoaXMuY29uc3VsdGF0aW9uU2VydmljZXNGdW5jdGlvblxuICAgICk7XG5cbiAgICBjb25zdCBkb2N0b3JBdmFpbGFiaWxpdHlJbnRlZ3JhdGlvbiA9IG5ldyBpbnRlZ3JhdGlvbnMuSHR0cExhbWJkYUludGVncmF0aW9uKFxuICAgICAgJ0RvY3RvckF2YWlsYWJpbGl0eUludGVncmF0aW9uJyxcbiAgICAgIHRoaXMuZG9jdG9yQXZhaWxhYmlsaXR5RnVuY3Rpb25cbiAgICApO1xuXG4gICAgY29uc3QgZG9jdG9yQWdncmVnYXRpb25JbnRlZ3JhdGlvbiA9IG5ldyBpbnRlZ3JhdGlvbnMuSHR0cExhbWJkYUludGVncmF0aW9uKFxuICAgICAgJ0RvY3RvckFnZ3JlZ2F0aW9uSW50ZWdyYXRpb24nLFxuICAgICAgdGhpcy5kb2N0b3JBZ2dyZWdhdGlvbkZ1bmN0aW9uXG4gICAgKTtcblxuICAgIGNvbnN0IHBhdGllbnRzSW50ZWdyYXRpb24gPSBuZXcgaW50ZWdyYXRpb25zLkh0dHBMYW1iZGFJbnRlZ3JhdGlvbihcbiAgICAgICdQYXRpZW50c0ludGVncmF0aW9uJyxcbiAgICAgIHRoaXMucGF0aWVudHNGdW5jdGlvblxuICAgICk7XG5cbiAgICBjb25zdCBhcHBvaW50bWVudHNJbnRlZ3JhdGlvbiA9IG5ldyBpbnRlZ3JhdGlvbnMuSHR0cExhbWJkYUludGVncmF0aW9uKFxuICAgICAgJ0FwcG9pbnRtZW50c0ludGVncmF0aW9uJyxcbiAgICAgIHRoaXMuYXBwb2ludG1lbnRzRnVuY3Rpb25cbiAgICApO1xuXG4gICAgY29uc3QgY2hhdGJvdEludGVncmF0aW9uID0gbmV3IGludGVncmF0aW9ucy5IdHRwTGFtYmRhSW50ZWdyYXRpb24oXG4gICAgICAnQ2hhdGJvdEludGVncmF0aW9uJyxcbiAgICAgIHRoaXMuY2hhdGJvdEZ1bmN0aW9uXG4gICAgKTtcblxuICAgIGNvbnN0IGRvY3RvcnNJbnRlZ3JhdGlvbiA9IG5ldyBpbnRlZ3JhdGlvbnMuSHR0cExhbWJkYUludGVncmF0aW9uKFxuICAgICAgJ0RvY3RvcnNJbnRlZ3JhdGlvbicsXG4gICAgICB0aGlzLmRvY3RvcnNGdW5jdGlvblxuICAgICk7XG5cbiAgICAvLyBEb2N0b3IgQmFzaWMgSW5mbyByb3V0ZXNcbiAgICB0aGlzLmh0dHBBcGkuYWRkUm91dGVzKHtcbiAgICAgIHBhdGg6ICcvZG9jdG9ycy9iYXNpYycsXG4gICAgICBtZXRob2RzOiBbYXBpZ2F0ZXdheS5IdHRwTWV0aG9kLkdFVCwgYXBpZ2F0ZXdheS5IdHRwTWV0aG9kLlBPU1RdLFxuICAgICAgaW50ZWdyYXRpb246IGRvY3RvckJhc2ljSW5mb0ludGVncmF0aW9uLFxuICAgIH0pO1xuXG4gICAgdGhpcy5odHRwQXBpLmFkZFJvdXRlcyh7XG4gICAgICBwYXRoOiAnL2RvY3RvcnMvYmFzaWMve2RvY3RvcklkfScsXG4gICAgICBtZXRob2RzOiBbYXBpZ2F0ZXdheS5IdHRwTWV0aG9kLkdFVCwgYXBpZ2F0ZXdheS5IdHRwTWV0aG9kLlBVVCwgYXBpZ2F0ZXdheS5IdHRwTWV0aG9kLkRFTEVURV0sXG4gICAgICBpbnRlZ3JhdGlvbjogZG9jdG9yQmFzaWNJbmZvSW50ZWdyYXRpb24sXG4gICAgfSk7XG5cbiAgICAvLyBEb2N0b3IgUHJvZmlsZSByb3V0ZXNcbiAgICB0aGlzLmh0dHBBcGkuYWRkUm91dGVzKHtcbiAgICAgIHBhdGg6ICcvZG9jdG9ycy97ZG9jdG9ySWR9L3Byb2ZpbGUnLFxuICAgICAgbWV0aG9kczogW2FwaWdhdGV3YXkuSHR0cE1ldGhvZC5HRVQsIGFwaWdhdGV3YXkuSHR0cE1ldGhvZC5QT1NULCBhcGlnYXRld2F5Lkh0dHBNZXRob2QuUFVULCBhcGlnYXRld2F5Lkh0dHBNZXRob2QuREVMRVRFXSxcbiAgICAgIGludGVncmF0aW9uOiBkb2N0b3JQcm9maWxlSW50ZWdyYXRpb24sXG4gICAgfSk7XG5cbiAgICB0aGlzLmh0dHBBcGkuYWRkUm91dGVzKHtcbiAgICAgIHBhdGg6ICcvZG9jdG9ycy97ZG9jdG9ySWR9L3Byb2ZpbGUvcmV2aWV3cycsXG4gICAgICBtZXRob2RzOiBbYXBpZ2F0ZXdheS5IdHRwTWV0aG9kLkdFVCwgYXBpZ2F0ZXdheS5IdHRwTWV0aG9kLlBPU1RdLFxuICAgICAgaW50ZWdyYXRpb246IGRvY3RvclByb2ZpbGVJbnRlZ3JhdGlvbixcbiAgICB9KTtcblxuICAgIC8vIENvbnN1bHRhdGlvbiBTZXJ2aWNlcyByb3V0ZXNcbiAgICB0aGlzLmh0dHBBcGkuYWRkUm91dGVzKHtcbiAgICAgIHBhdGg6ICcvZG9jdG9ycy97ZG9jdG9ySWR9L3NlcnZpY2VzJyxcbiAgICAgIG1ldGhvZHM6IFthcGlnYXRld2F5Lkh0dHBNZXRob2QuR0VULCBhcGlnYXRld2F5Lkh0dHBNZXRob2QuUE9TVF0sXG4gICAgICBpbnRlZ3JhdGlvbjogY29uc3VsdGF0aW9uU2VydmljZXNJbnRlZ3JhdGlvbixcbiAgICB9KTtcblxuICAgIHRoaXMuaHR0cEFwaS5hZGRSb3V0ZXMoe1xuICAgICAgcGF0aDogJy9kb2N0b3JzL3tkb2N0b3JJZH0vc2VydmljZXMve3NlcnZpY2VJZH0nLFxuICAgICAgbWV0aG9kczogW2FwaWdhdGV3YXkuSHR0cE1ldGhvZC5QVVQsIGFwaWdhdGV3YXkuSHR0cE1ldGhvZC5ERUxFVEVdLFxuICAgICAgaW50ZWdyYXRpb246IGNvbnN1bHRhdGlvblNlcnZpY2VzSW50ZWdyYXRpb24sXG4gICAgfSk7XG5cbiAgICAvLyBEb2N0b3IgQXZhaWxhYmlsaXR5IHJvdXRlc1xuICAgIHRoaXMuaHR0cEFwaS5hZGRSb3V0ZXMoe1xuICAgICAgcGF0aDogJy9kb2N0b3JzL3tkb2N0b3JJZH0vYXZhaWxhYmlsaXR5JyxcbiAgICAgIG1ldGhvZHM6IFthcGlnYXRld2F5Lkh0dHBNZXRob2QuR0VULCBhcGlnYXRld2F5Lkh0dHBNZXRob2QuUE9TVF0sXG4gICAgICBpbnRlZ3JhdGlvbjogZG9jdG9yQXZhaWxhYmlsaXR5SW50ZWdyYXRpb24sXG4gICAgfSk7XG5cbiAgICB0aGlzLmh0dHBBcGkuYWRkUm91dGVzKHtcbiAgICAgIHBhdGg6ICcvZG9jdG9ycy97ZG9jdG9ySWR9L2F2YWlsYWJpbGl0eS97YXZhaWxhYmlsaXR5SWR9JyxcbiAgICAgIG1ldGhvZHM6IFthcGlnYXRld2F5Lkh0dHBNZXRob2QuUFVULCBhcGlnYXRld2F5Lkh0dHBNZXRob2QuREVMRVRFXSxcbiAgICAgIGludGVncmF0aW9uOiBkb2N0b3JBdmFpbGFiaWxpdHlJbnRlZ3JhdGlvbixcbiAgICB9KTtcblxuICAgIC8vIERvY3RvciBBZ2dyZWdhdGlvbiByb3V0ZXNcbiAgICB0aGlzLmh0dHBBcGkuYWRkUm91dGVzKHtcbiAgICAgIHBhdGg6ICcvZG9jdG9ycy97ZG9jdG9ySWR9L2NvbXBsZXRlJyxcbiAgICAgIG1ldGhvZHM6IFthcGlnYXRld2F5Lkh0dHBNZXRob2QuR0VUXSxcbiAgICAgIGludGVncmF0aW9uOiBkb2N0b3JBZ2dyZWdhdGlvbkludGVncmF0aW9uLFxuICAgIH0pO1xuXG4gICAgdGhpcy5odHRwQXBpLmFkZFJvdXRlcyh7XG4gICAgICBwYXRoOiAnL2RvY3RvcnMvYWdncmVnYXRlZC97ZG9jdG9ySWR9JyxcbiAgICAgIG1ldGhvZHM6IFthcGlnYXRld2F5Lkh0dHBNZXRob2QuR0VUXSxcbiAgICAgIGludGVncmF0aW9uOiBkb2N0b3JBZ2dyZWdhdGlvbkludGVncmF0aW9uLFxuICAgIH0pO1xuXG4gICAgdGhpcy5odHRwQXBpLmFkZFJvdXRlcyh7XG4gICAgICBwYXRoOiAnL2RvY3RvcnMvc2VhcmNoJyxcbiAgICAgIG1ldGhvZHM6IFthcGlnYXRld2F5Lkh0dHBNZXRob2QuR0VUXSxcbiAgICAgIGludGVncmF0aW9uOiBkb2N0b3JBZ2dyZWdhdGlvbkludGVncmF0aW9uLFxuICAgIH0pO1xuXG4gICAgLy8gUGF0aWVudCByb3V0ZXNcbiAgICB0aGlzLmh0dHBBcGkuYWRkUm91dGVzKHtcbiAgICAgIHBhdGg6ICcvcGF0aWVudHMnLFxuICAgICAgbWV0aG9kczogW2FwaWdhdGV3YXkuSHR0cE1ldGhvZC5HRVQsIGFwaWdhdGV3YXkuSHR0cE1ldGhvZC5QT1NUXSxcbiAgICAgIGludGVncmF0aW9uOiBwYXRpZW50c0ludGVncmF0aW9uLFxuICAgIH0pO1xuXG4gICAgdGhpcy5odHRwQXBpLmFkZFJvdXRlcyh7XG4gICAgICBwYXRoOiAnL3BhdGllbnRzL3twYXRpZW50SWR9JyxcbiAgICAgIG1ldGhvZHM6IFthcGlnYXRld2F5Lkh0dHBNZXRob2QuR0VULCBhcGlnYXRld2F5Lkh0dHBNZXRob2QuUFVULCBhcGlnYXRld2F5Lkh0dHBNZXRob2QuREVMRVRFXSxcbiAgICAgIGludGVncmF0aW9uOiBwYXRpZW50c0ludGVncmF0aW9uLFxuICAgIH0pO1xuXG4gICAgLy8gQXV0aCByb3V0ZXNcbiAgICB0aGlzLmh0dHBBcGkuYWRkUm91dGVzKHtcbiAgICAgIHBhdGg6ICcvYXV0aC9zaWdudXAnLFxuICAgICAgbWV0aG9kczogW2FwaWdhdGV3YXkuSHR0cE1ldGhvZC5QT1NUXSxcbiAgICAgIGludGVncmF0aW9uOiBwYXRpZW50c0ludGVncmF0aW9uLFxuICAgIH0pO1xuXG4gICAgdGhpcy5odHRwQXBpLmFkZFJvdXRlcyh7XG4gICAgICBwYXRoOiAnL2F1dGgvbG9naW4nLFxuICAgICAgbWV0aG9kczogW2FwaWdhdGV3YXkuSHR0cE1ldGhvZC5QT1NUXSxcbiAgICAgIGludGVncmF0aW9uOiBwYXRpZW50c0ludGVncmF0aW9uLFxuICAgIH0pO1xuXG4gICAgLy8gQXBwb2ludG1lbnQgcm91dGVzXG4gICAgdGhpcy5odHRwQXBpLmFkZFJvdXRlcyh7XG4gICAgICBwYXRoOiAnL2FwcG9pbnRtZW50cycsXG4gICAgICBtZXRob2RzOiBbYXBpZ2F0ZXdheS5IdHRwTWV0aG9kLkdFVCwgYXBpZ2F0ZXdheS5IdHRwTWV0aG9kLlBPU1RdLFxuICAgICAgaW50ZWdyYXRpb246IGFwcG9pbnRtZW50c0ludGVncmF0aW9uLFxuICAgIH0pO1xuXG4gICAgdGhpcy5odHRwQXBpLmFkZFJvdXRlcyh7XG4gICAgICBwYXRoOiAnL2FwcG9pbnRtZW50cy97YXBwb2ludG1lbnRJZH0nLFxuICAgICAgbWV0aG9kczogW2FwaWdhdGV3YXkuSHR0cE1ldGhvZC5HRVQsIGFwaWdhdGV3YXkuSHR0cE1ldGhvZC5QVVQsIGFwaWdhdGV3YXkuSHR0cE1ldGhvZC5ERUxFVEVdLFxuICAgICAgaW50ZWdyYXRpb246IGFwcG9pbnRtZW50c0ludGVncmF0aW9uLFxuICAgIH0pO1xuXG4gICAgLy8gQ2hhdGJvdCByb3V0ZXNcbiAgICB0aGlzLmh0dHBBcGkuYWRkUm91dGVzKHtcbiAgICAgIHBhdGg6ICcvY2hhdC9zdGFydCcsXG4gICAgICBtZXRob2RzOiBbYXBpZ2F0ZXdheS5IdHRwTWV0aG9kLlBPU1RdLFxuICAgICAgaW50ZWdyYXRpb246IGNoYXRib3RJbnRlZ3JhdGlvbixcbiAgICB9KTtcblxuICAgIHRoaXMuaHR0cEFwaS5hZGRSb3V0ZXMoe1xuICAgICAgcGF0aDogJy9jaGF0L21lc3NhZ2UnLFxuICAgICAgbWV0aG9kczogW2FwaWdhdGV3YXkuSHR0cE1ldGhvZC5QT1NUXSxcbiAgICAgIGludGVncmF0aW9uOiBjaGF0Ym90SW50ZWdyYXRpb24sXG4gICAgfSk7XG5cbiAgICAvLyBMZWdhY3kgZG9jdG9yIHJvdXRlc1xuICAgIHRoaXMuaHR0cEFwaS5hZGRSb3V0ZXMoe1xuICAgICAgcGF0aDogJy9sZWdhY3kvZG9jdG9ycy97cHJveHkrfScsXG4gICAgICBtZXRob2RzOiBbYXBpZ2F0ZXdheS5IdHRwTWV0aG9kLkFOWV0sXG4gICAgICBpbnRlZ3JhdGlvbjogZG9jdG9yc0ludGVncmF0aW9uLFxuICAgIH0pO1xuICB9XG5cbiAgcHJpdmF0ZSBhZGRXZWJTb2NrZXRBcGlSb3V0ZXMoKTogdm9pZCB7XG4gICAgY29uc3Qgd2Vic29ja2V0SW50ZWdyYXRpb24gPSBuZXcgaW50ZWdyYXRpb25zLldlYlNvY2tldExhbWJkYUludGVncmF0aW9uKFxuICAgICAgJ1dlYlNvY2tldENoYXRib3RJbnRlZ3JhdGlvbicsXG4gICAgICB0aGlzLndlYnNvY2tldENoYXRib3RGdW5jdGlvblxuICAgICk7XG5cbiAgICB0aGlzLndlYnNvY2tldEFwaS5hZGRSb3V0ZSgnJGNvbm5lY3QnLCB7XG4gICAgICBpbnRlZ3JhdGlvbjogd2Vic29ja2V0SW50ZWdyYXRpb24sXG4gICAgfSk7XG5cbiAgICB0aGlzLndlYnNvY2tldEFwaS5hZGRSb3V0ZSgnJGRpc2Nvbm5lY3QnLCB7XG4gICAgICBpbnRlZ3JhdGlvbjogd2Vic29ja2V0SW50ZWdyYXRpb24sXG4gICAgfSk7XG5cbiAgICB0aGlzLndlYnNvY2tldEFwaS5hZGRSb3V0ZSgnc3RhcnRDaGF0Jywge1xuICAgICAgaW50ZWdyYXRpb246IHdlYnNvY2tldEludGVncmF0aW9uLFxuICAgIH0pO1xuXG4gICAgdGhpcy53ZWJzb2NrZXRBcGkuYWRkUm91dGUoJ3NlbmRNZXNzYWdlJywge1xuICAgICAgaW50ZWdyYXRpb246IHdlYnNvY2tldEludGVncmF0aW9uLFxuICAgIH0pO1xuICB9XG59Il19