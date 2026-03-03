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
const secretsmanager = __importStar(require("aws-cdk-lib/aws-secretsmanager"));
const environment_1 = require("../config/environment");
/**
 * API Stack — defines all Lambda functions and API Gateway routes.
 *
 * Lambda function names are aligned to the actual directories under
 * src/lambdas/ so that CodeUri paths resolve correctly:
 *   clients, therapists, therapist-profile, therapist-availability,
 *   therapist-search, therapist-aggregation, consultation-services,
 *   appointments, clinical-notes, chatbot, chatbot-websocket
 */
class ApiStack extends cdk.Stack {
    constructor(scope, id, props) {
        super(scope, id, props);
        const { environment, config, databaseStack } = props;
        // -------------------------------------------------------
        // Secrets references (read-only — created by setup-secrets.sh)
        // -------------------------------------------------------
        const jwtSecret = secretsmanager.Secret.fromSecretNameV2(this, 'JwtSecret', config.secrets.jwtSecretName);
        const openaiSecret = secretsmanager.Secret.fromSecretNameV2(this, 'OpenaiSecret', config.secrets.openaiKeySecretName);
        // -------------------------------------------------------
        // Lambda Execution Role
        // -------------------------------------------------------
        this.lambdaRole = new iam.Role(this, 'LambdaExecutionRole', {
            roleName: `telehealth-lambda-role-${environment}`,
            assumedBy: new iam.ServicePrincipal('lambda.amazonaws.com'),
            managedPolicies: [
                iam.ManagedPolicy.fromAwsManagedPolicyName('service-role/AWSLambdaBasicExecutionRole'),
                iam.ManagedPolicy.fromAwsManagedPolicyName('service-role/AWSLambdaVPCAccessExecutionRole'),
            ],
        });
        // CloudWatch Logs
        this.lambdaRole.addToPolicy(new iam.PolicyStatement({
            sid: 'CloudWatchLogsAccess',
            effect: iam.Effect.ALLOW,
            actions: [
                'logs:CreateLogGroup',
                'logs:CreateLogStream',
                'logs:PutLogEvents',
            ],
            resources: ['*'],
        }));
        // Secrets Manager read access
        this.lambdaRole.addToPolicy(new iam.PolicyStatement({
            sid: 'SecretsManagerAccess',
            effect: iam.Effect.ALLOW,
            actions: [
                'secretsmanager:GetSecretValue',
            ],
            resources: [
                databaseStack.dbCredentials.secretArn,
                jwtSecret.secretArn,
                openaiSecret.secretArn,
            ],
        }));
        // DynamoDB access (chatbot tables only)
        databaseStack.chatSessionsTable.grantReadWriteData(this.lambdaRole);
        databaseStack.websocketConnectionsTable.grantReadWriteData(this.lambdaRole);
        // -------------------------------------------------------
        // Common Lambda environment variables
        // -------------------------------------------------------
        const commonEnvironment = {
            NODE_ENV: config.nodeEnv,
            REGION: this.region,
            LOG_LEVEL: environment === 'prod' ? 'info' : 'debug',
            // Database — Lambda reads the connection string via RDS Proxy
            DATABASE_URL: `postgresql://postgres@${databaseStack.rdsProxy.endpoint}:5432/telehealth_db`,
            DB_SECRET_ARN: databaseStack.dbCredentials.secretArn,
            // Chatbot DynamoDB tables
            CHAT_SESSIONS_TABLE: databaseStack.chatSessionsTable.tableName,
            WEBSOCKET_CONNECTIONS_TABLE: databaseStack.websocketConnectionsTable.tableName,
            // Security
            JWT_SECRET_ARN: jwtSecret.secretArn,
        };
        // VPC config for Lambda → RDS connectivity
        const vpcConfig = {
            vpc: databaseStack.vpc,
            vpcSubnets: { subnetType: cdk.aws_ec2.SubnetType.PRIVATE_WITH_EGRESS },
            securityGroups: [databaseStack.lambdaSecurityGroup],
        };
        // -------------------------------------------------------
        // Lambda Functions — one per src/lambdas/ directory
        // -------------------------------------------------------
        this.clientsFunction = this.createLambdaFunction('ClientsFunction', 'clients', environment, config, { ...commonEnvironment, SERVICE_NAME: 'clients' }, vpcConfig);
        this.therapistsFunction = this.createLambdaFunction('TherapistsFunction', 'therapists', environment, config, { ...commonEnvironment, SERVICE_NAME: 'therapists' }, vpcConfig);
        this.therapistProfileFunction = this.createLambdaFunction('TherapistProfileFunction', 'therapist-profile', environment, config, { ...commonEnvironment, SERVICE_NAME: 'therapist-profile' }, vpcConfig);
        this.therapistAvailabilityFunction = this.createLambdaFunction('TherapistAvailabilityFunction', 'therapist-availability', environment, config, { ...commonEnvironment, SERVICE_NAME: 'therapist-availability' }, vpcConfig);
        this.therapistSearchFunction = this.createLambdaFunction('TherapistSearchFunction', 'therapist-search', environment, config, { ...commonEnvironment, SERVICE_NAME: 'therapist-search' }, vpcConfig);
        this.therapistAggregationFunction = this.createLambdaFunction('TherapistAggregationFunction', 'therapist-aggregation', environment, config, {
            ...commonEnvironment,
            SERVICE_NAME: 'therapist-aggregation',
            CACHE_TTL: '300000',
            CACHE_MAX_ENTRIES: '1000',
        }, vpcConfig, 1024);
        this.consultationServicesFunction = this.createLambdaFunction('ConsultationServicesFunction', 'consultation-services', environment, config, { ...commonEnvironment, SERVICE_NAME: 'consultation-services' }, vpcConfig);
        this.appointmentsFunction = this.createLambdaFunction('AppointmentsFunction', 'appointments', environment, config, { ...commonEnvironment, SERVICE_NAME: 'appointments' }, vpcConfig);
        this.clinicalNotesFunction = this.createLambdaFunction('ClinicalNotesFunction', 'clinical-notes', environment, config, { ...commonEnvironment, SERVICE_NAME: 'clinical-notes' }, vpcConfig);
        this.chatbotFunction = this.createLambdaFunction('ChatbotFunction', 'chatbot', environment, config, {
            ...commonEnvironment,
            SERVICE_NAME: 'chatbot',
            OPENAI_SECRET_ARN: openaiSecret.secretArn,
            BEDROCK_MODEL_ID: 'amazon.nova-lite-v1:0',
            MAX_TOKENS: '1000',
            TEMPERATURE: '0.7',
        }, vpcConfig);
        // WebSocket Lambda — needs separate role for execute-api + Bedrock
        const websocketRole = new iam.Role(this, 'WebSocketLambdaRole', {
            roleName: `telehealth-ws-lambda-role-${environment}`,
            assumedBy: new iam.ServicePrincipal('lambda.amazonaws.com'),
            managedPolicies: [
                iam.ManagedPolicy.fromAwsManagedPolicyName('service-role/AWSLambdaBasicExecutionRole'),
                iam.ManagedPolicy.fromAwsManagedPolicyName('service-role/AWSLambdaVPCAccessExecutionRole'),
            ],
        });
        websocketRole.addToPolicy(new iam.PolicyStatement({
            sid: 'WebSocketAndBedrockAccess',
            effect: iam.Effect.ALLOW,
            actions: [
                'execute-api:ManageConnections',
                'bedrock:InvokeModel',
                'bedrock:InvokeModelWithResponseStream',
            ],
            resources: ['*'],
        }));
        websocketRole.addToPolicy(new iam.PolicyStatement({
            sid: 'SecretsManagerAccess',
            effect: iam.Effect.ALLOW,
            actions: ['secretsmanager:GetSecretValue'],
            resources: [
                databaseStack.dbCredentials.secretArn,
                jwtSecret.secretArn,
                openaiSecret.secretArn,
            ],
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
            ...vpcConfig,
            environment: {
                ...commonEnvironment,
                SERVICE_NAME: 'chatbot-websocket',
                OPENAI_SECRET_ARN: openaiSecret.secretArn,
                BEDROCK_MODEL_ID: 'amazon.nova-lite-v1:0',
                MAX_TOKENS: '2000',
                TEMPERATURE: '0.7',
            },
            tracing: config.lambda.enableXRay ? lambda.Tracing.ACTIVE : lambda.Tracing.DISABLED,
        });
        // -------------------------------------------------------
        // HTTP API Gateway
        // -------------------------------------------------------
        this.httpApi = new apigateway.HttpApi(this, 'TelehealthHttpApi', {
            apiName: `telehealth-api-${environment}`,
            description: `Telehealth HTTP API - ${environment.toUpperCase()}`,
            corsPreflight: {
                allowOrigins: config.security.corsOrigins,
                allowMethods: [
                    apigateway.CorsHttpMethod.GET,
                    apigateway.CorsHttpMethod.POST,
                    apigateway.CorsHttpMethod.PUT,
                    apigateway.CorsHttpMethod.DELETE,
                    apigateway.CorsHttpMethod.OPTIONS,
                ],
                allowHeaders: ['Content-Type', 'Authorization', 'X-Request-ID', 'X-Api-Key'],
            },
        });
        // -------------------------------------------------------
        // WebSocket API Gateway
        // -------------------------------------------------------
        this.websocketApi = new apigateway.WebSocketApi(this, 'TelehealthWebSocketApi', {
            apiName: `telehealth-websocket-${environment}`,
            description: `Telehealth WebSocket API - ${environment.toUpperCase()}`,
        });
        // Add all routes
        this.addHttpApiRoutes();
        this.addWebSocketApiRoutes();
        // Create stages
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
        // -------------------------------------------------------
        // Outputs
        // -------------------------------------------------------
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
    // -------------------------------------------------------
    // Helper: create a Lambda function with log group
    // -------------------------------------------------------
    createLambdaFunction(constructId, serviceName, environment, config, environmentVars, vpcConfig, memorySize) {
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
            ...vpcConfig,
            environment: environmentVars,
            tracing: config.lambda.enableXRay ? lambda.Tracing.ACTIVE : lambda.Tracing.DISABLED,
        });
    }
    // -------------------------------------------------------
    // HTTP API Routes — aligned to SAM template.yaml paths
    // -------------------------------------------------------
    addHttpApiRoutes() {
        // Create integrations
        const clientsIntegration = new integrations.HttpLambdaIntegration('ClientsIntegration', this.clientsFunction);
        const therapistsIntegration = new integrations.HttpLambdaIntegration('TherapistsIntegration', this.therapistsFunction);
        const therapistProfileIntegration = new integrations.HttpLambdaIntegration('TherapistProfileIntegration', this.therapistProfileFunction);
        const therapistAvailabilityIntegration = new integrations.HttpLambdaIntegration('TherapistAvailabilityIntegration', this.therapistAvailabilityFunction);
        const therapistSearchIntegration = new integrations.HttpLambdaIntegration('TherapistSearchIntegration', this.therapistSearchFunction);
        const therapistAggregationIntegration = new integrations.HttpLambdaIntegration('TherapistAggregationIntegration', this.therapistAggregationFunction);
        const consultationServicesIntegration = new integrations.HttpLambdaIntegration('ConsultationServicesIntegration', this.consultationServicesFunction);
        const appointmentsIntegration = new integrations.HttpLambdaIntegration('AppointmentsIntegration', this.appointmentsFunction);
        const clinicalNotesIntegration = new integrations.HttpLambdaIntegration('ClinicalNotesIntegration', this.clinicalNotesFunction);
        const chatbotIntegration = new integrations.HttpLambdaIntegration('ChatbotIntegration', this.chatbotFunction);
        // --- Clients ---
        this.httpApi.addRoutes({
            path: '/clients',
            methods: [apigateway.HttpMethod.GET, apigateway.HttpMethod.POST],
            integration: clientsIntegration,
        });
        this.httpApi.addRoutes({
            path: '/clients/{clientId}',
            methods: [apigateway.HttpMethod.GET, apigateway.HttpMethod.PUT, apigateway.HttpMethod.DELETE],
            integration: clientsIntegration,
        });
        // --- Therapists ---
        this.httpApi.addRoutes({
            path: '/therapists',
            methods: [apigateway.HttpMethod.GET, apigateway.HttpMethod.POST],
            integration: therapistsIntegration,
        });
        this.httpApi.addRoutes({
            path: '/therapists/{therapistId}',
            methods: [apigateway.HttpMethod.GET, apigateway.HttpMethod.PUT, apigateway.HttpMethod.DELETE],
            integration: therapistsIntegration,
        });
        // --- Therapist Profile ---
        this.httpApi.addRoutes({
            path: '/therapists/{therapistId}/profile',
            methods: [apigateway.HttpMethod.GET, apigateway.HttpMethod.POST, apigateway.HttpMethod.PUT],
            integration: therapistProfileIntegration,
        });
        // --- Therapist Availability ---
        this.httpApi.addRoutes({
            path: '/therapists/availability',
            methods: [apigateway.HttpMethod.POST],
            integration: therapistAvailabilityIntegration,
        });
        this.httpApi.addRoutes({
            path: '/therapists/availability/{therapistId}',
            methods: [apigateway.HttpMethod.GET, apigateway.HttpMethod.PUT],
            integration: therapistAvailabilityIntegration,
        });
        this.httpApi.addRoutes({
            path: '/therapists/availability/{therapistId}/slots',
            methods: [apigateway.HttpMethod.GET],
            integration: therapistAvailabilityIntegration,
        });
        this.httpApi.addRoutes({
            path: '/therapists/availability/{therapistId}/generate-slots',
            methods: [apigateway.HttpMethod.POST],
            integration: therapistAvailabilityIntegration,
        });
        // --- Therapist Search ---
        this.httpApi.addRoutes({
            path: '/therapists/search',
            methods: [apigateway.HttpMethod.GET],
            integration: therapistSearchIntegration,
        });
        // --- Therapist Aggregation ---
        this.httpApi.addRoutes({
            path: '/therapists/{therapistId}/complete',
            methods: [apigateway.HttpMethod.GET],
            integration: therapistAggregationIntegration,
        });
        this.httpApi.addRoutes({
            path: '/therapists/search/advanced',
            methods: [apigateway.HttpMethod.GET],
            integration: therapistAggregationIntegration,
        });
        // --- Consultation Services ---
        this.httpApi.addRoutes({
            path: '/therapists/{therapistId}/services',
            methods: [apigateway.HttpMethod.GET, apigateway.HttpMethod.POST],
            integration: consultationServicesIntegration,
        });
        this.httpApi.addRoutes({
            path: '/therapists/{therapistId}/services/{serviceId}',
            methods: [apigateway.HttpMethod.PUT, apigateway.HttpMethod.DELETE],
            integration: consultationServicesIntegration,
        });
        // --- Appointments ---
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
        this.httpApi.addRoutes({
            path: '/appointments/therapist',
            methods: [apigateway.HttpMethod.GET],
            integration: appointmentsIntegration,
        });
        this.httpApi.addRoutes({
            path: '/appointments/client',
            methods: [apigateway.HttpMethod.GET],
            integration: appointmentsIntegration,
        });
        // --- Clinical Notes ---
        this.httpApi.addRoutes({
            path: '/clinical-notes',
            methods: [apigateway.HttpMethod.GET, apigateway.HttpMethod.POST],
            integration: clinicalNotesIntegration,
        });
        this.httpApi.addRoutes({
            path: '/clinical-notes/{noteId}',
            methods: [apigateway.HttpMethod.GET, apigateway.HttpMethod.PUT, apigateway.HttpMethod.DELETE],
            integration: clinicalNotesIntegration,
        });
        this.httpApi.addRoutes({
            path: '/clinical-notes/{noteId}/sign',
            methods: [apigateway.HttpMethod.POST],
            integration: clinicalNotesIntegration,
        });
        this.httpApi.addRoutes({
            path: '/clinical-notes/{noteId}/addendum',
            methods: [apigateway.HttpMethod.POST],
            integration: clinicalNotesIntegration,
        });
        this.httpApi.addRoutes({
            path: '/clinical-notes/therapist',
            methods: [apigateway.HttpMethod.GET],
            integration: clinicalNotesIntegration,
        });
        this.httpApi.addRoutes({
            path: '/clinical-notes/client',
            methods: [apigateway.HttpMethod.GET],
            integration: clinicalNotesIntegration,
        });
        this.httpApi.addRoutes({
            path: '/clinical-notes/appointment',
            methods: [apigateway.HttpMethod.GET],
            integration: clinicalNotesIntegration,
        });
        this.httpApi.addRoutes({
            path: '/clinical-notes/signed',
            methods: [apigateway.HttpMethod.GET],
            integration: clinicalNotesIntegration,
        });
        this.httpApi.addRoutes({
            path: '/clinical-notes/type',
            methods: [apigateway.HttpMethod.GET],
            integration: clinicalNotesIntegration,
        });
        this.httpApi.addRoutes({
            path: '/clinical-notes/diagnosis',
            methods: [apigateway.HttpMethod.GET],
            integration: clinicalNotesIntegration,
        });
        // --- Chatbot ---
        this.httpApi.addRoutes({
            path: '/chatbot/{proxy+}',
            methods: [apigateway.HttpMethod.ANY],
            integration: chatbotIntegration,
        });
    }
    // -------------------------------------------------------
    // WebSocket API Routes
    // -------------------------------------------------------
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
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiYXBpLXN0YWNrLmpzIiwic291cmNlUm9vdCI6IiIsInNvdXJjZXMiOlsiLi4vYXBpLXN0YWNrLnRzIl0sIm5hbWVzIjpbXSwibWFwcGluZ3MiOiI7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7O0FBQUEsaURBQW1DO0FBQ25DLCtEQUFpRDtBQUNqRCx5RUFBMkQ7QUFDM0Qsd0ZBQTBFO0FBQzFFLHlEQUEyQztBQUMzQywyREFBNkM7QUFDN0MsK0VBQWlFO0FBR2pFLHVEQUFpRjtBQVFqRjs7Ozs7Ozs7R0FRRztBQUNILE1BQWEsUUFBUyxTQUFRLEdBQUcsQ0FBQyxLQUFLO0lBa0JyQyxZQUFZLEtBQWdCLEVBQUUsRUFBVSxFQUFFLEtBQW9CO1FBQzVELEtBQUssQ0FBQyxLQUFLLEVBQUUsRUFBRSxFQUFFLEtBQUssQ0FBQyxDQUFDO1FBRXhCLE1BQU0sRUFBRSxXQUFXLEVBQUUsTUFBTSxFQUFFLGFBQWEsRUFBRSxHQUFHLEtBQUssQ0FBQztRQUVyRCwwREFBMEQ7UUFDMUQsK0RBQStEO1FBQy9ELDBEQUEwRDtRQUMxRCxNQUFNLFNBQVMsR0FBRyxjQUFjLENBQUMsTUFBTSxDQUFDLGdCQUFnQixDQUN0RCxJQUFJLEVBQUUsV0FBVyxFQUFFLE1BQU0sQ0FBQyxPQUFPLENBQUMsYUFBYSxDQUNoRCxDQUFDO1FBQ0YsTUFBTSxZQUFZLEdBQUcsY0FBYyxDQUFDLE1BQU0sQ0FBQyxnQkFBZ0IsQ0FDekQsSUFBSSxFQUFFLGNBQWMsRUFBRSxNQUFNLENBQUMsT0FBTyxDQUFDLG1CQUFtQixDQUN6RCxDQUFDO1FBRUYsMERBQTBEO1FBQzFELHdCQUF3QjtRQUN4QiwwREFBMEQ7UUFDMUQsSUFBSSxDQUFDLFVBQVUsR0FBRyxJQUFJLEdBQUcsQ0FBQyxJQUFJLENBQUMsSUFBSSxFQUFFLHFCQUFxQixFQUFFO1lBQzFELFFBQVEsRUFBRSwwQkFBMEIsV0FBVyxFQUFFO1lBQ2pELFNBQVMsRUFBRSxJQUFJLEdBQUcsQ0FBQyxnQkFBZ0IsQ0FBQyxzQkFBc0IsQ0FBQztZQUMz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QUFDLDBCQUEwQixDQUN0RSw2QkFBNkIsRUFDN0IsSUFBSSxDQUFDLHdCQUF3QixDQUM5QixDQUFDO1FBRUYsSUFBSSxDQUFDLFlBQVksQ0FBQyxRQUFRLENBQUMsVUFBVSxFQUFFO1lBQ3JDLFdBQVcsRUFBRSxvQkFBb0I7U0FDbEMsQ0FBQyxDQUFDO1FBRUgsSUFBSSxDQUFDLFlBQVksQ0FBQyxRQUFRLENBQUMsYUFBYSxFQUFFO1lBQ3hDLFdBQVcsRUFBRSxvQkFBb0I7U0FDbEMsQ0FBQyxDQUFDO1FBRUgsSUFBSSxDQUFDLFlBQVksQ0FBQyxRQUFRLENBQUMsV0FBVyxFQUFFO1lBQ3RDLFdBQVcsRUFBRSxvQkFBb0I7U0FDbEMsQ0FBQyxDQUFDO1FBRUgsSUFBSSxDQUFDLFlBQVksQ0FBQyxRQUFRLENBQUMsYUFBYSxFQUFFO1lBQ3hDLFdBQVcsRUFBRSxvQkFBb0I7U0FDbEMsQ0FBQyxDQUFDO0lBQ0wsQ0FBQztDQUNGO0FBbGpCRCw0QkFrakJDIiwic291cmNlc0NvbnRlbnQiOlsiaW1wb3J0ICogYXMgY2RrIGZyb20gJ2F3cy1jZGstbGliJztcbmltcG9ydCAqIGFzIGxhbWJkYSBmcm9tICdhd3MtY2RrLWxpYi9hd3MtbGFtYmRhJztcbmltcG9ydCAqIGFzIGFwaWdhdGV3YXkgZnJvbSAnYXdzLWNkay1saWIvYXdzLWFwaWdhdGV3YXl2Mic7XG5pbXBvcnQgKiBhcyBpbnRlZ3JhdGlvbnMgZnJvbSAnYXdzLWNkay1saWIvYXdzLWFwaWdhdGV3YXl2Mi1pbnRlZ3JhdGlvbnMnO1xuaW1wb3J0ICogYXMgaWFtIGZyb20gJ2F3cy1jZGstbGliL2F3cy1pYW0nO1xuaW1wb3J0ICogYXMgbG9ncyBmcm9tICdhd3MtY2RrLWxpYi9hd3MtbG9ncyc7XG5pbXBvcnQgKiBhcyBzZWNyZXRzbWFuYWdlciBmcm9tICdhd3MtY2RrLWxpYi9hd3Mtc2VjcmV0c21hbmFnZXInO1xuaW1wb3J0IHsgQ29uc3RydWN0IH0gZnJvbSAnY29uc3RydWN0cyc7XG5pbXBvcnQgeyBEYXRhYmFzZVN0YWNrIH0gZnJvbSAnLi9kYXRhYmFzZS1zdGFjayc7XG5pbXBvcnQgeyBFbnZpcm9ubWVudENvbmZpZywgZ2V0TGFtYmRhRnVuY3Rpb25OYW1lIH0gZnJvbSAnLi4vY29uZmlnL2Vudmlyb25tZW50JztcblxuZXhwb3J0IGludGVyZmFjZSBBcGlTdGFja1Byb3BzIGV4dGVuZHMgY2RrLlN0YWNrUHJvcHMge1xuICBlbnZpcm9ubWVudDogc3RyaW5nO1xuICBjb25maWc6IEVudmlyb25tZW50Q29uZmlnO1xuICBkYXRhYmFzZVN0YWNrOiBEYXRhYmFzZVN0YWNrO1xufVxuXG4vKipcbiAqIEFQSSBTdGFjayDigJQgZGVmaW5lcyBhbGwgTGFtYmRhIGZ1bmN0aW9ucyBhbmQgQVBJIEdhdGV3YXkgcm91dGVzLlxuICpcbiAqIExhbWJkYSBmdW5jdGlvbiBuYW1lcyBhcmUgYWxpZ25lZCB0byB0aGUgYWN0dWFsIGRpcmVjdG9yaWVzIHVuZGVyXG4gKiBzcmMvbGFtYmRhcy8gc28gdGhhdCBDb2RlVXJpIHBhdGhzIHJlc29sdmUgY29ycmVjdGx5OlxuICogICBjbGllbnRzLCB0aGVyYXBpc3RzLCB0aGVyYXBpc3QtcHJvZmlsZSwgdGhlcmFwaXN0LWF2YWlsYWJpbGl0eSxcbiAqICAgdGhlcmFwaXN0LXNlYXJjaCwgdGhlcmFwaXN0LWFnZ3JlZ2F0aW9uLCBjb25zdWx0YXRpb24tc2VydmljZXMsXG4gKiAgIGFwcG9pbnRtZW50cywgY2xpbmljYWwtbm90ZXMsIGNoYXRib3QsIGNoYXRib3Qtd2Vic29ja2V0XG4gKi9cbmV4cG9ydCBjbGFzcyBBcGlTdGFjayBleHRlbmRzIGNkay5TdGFjayB7XG4gIHB1YmxpYyByZWFkb25seSBodHRwQXBpOiBhcGlnYXRld2F5Lkh0dHBBcGk7XG4gIHB1YmxpYyByZWFkb25seSB3ZWJzb2NrZXRBcGk6IGFwaWdhdGV3YXkuV2ViU29ja2V0QXBpO1xuICBwdWJsaWMgcmVhZG9ubHkgbGFtYmRhUm9sZTogaWFtLlJvbGU7XG5cbiAgLy8gTGFtYmRhIGZ1bmN0aW9ucyDigJQgbmFtZXMgbWF0Y2ggc3JjL2xhbWJkYXMvIGRpcmVjdG9yaWVzXG4gIHB1YmxpYyByZWFkb25seSBjbGllbnRzRnVuY3Rpb246IGxhbWJkYS5GdW5jdGlvbjtcbiAgcHVibGljIHJlYWRvbmx5IHRoZXJhcGlzdHNGdW5jdGlvbjogbGFtYmRhLkZ1bmN0aW9uO1xuICBwdWJsaWMgcmVhZG9ubHkgdGhlcmFwaXN0UHJvZmlsZUZ1bmN0aW9uOiBsYW1iZGEuRnVuY3Rpb247XG4gIHB1YmxpYyByZWFkb25seSB0aGVyYXBpc3RBdmFpbGFiaWxpdHlGdW5jdGlvbjogbGFtYmRhLkZ1bmN0aW9uO1xuICBwdWJsaWMgcmVhZG9ubHkgdGhlcmFwaXN0U2VhcmNoRnVuY3Rpb246IGxhbWJkYS5GdW5jdGlvbjtcbiAgcHVibGljIHJlYWRvbmx5IHRoZXJhcGlzdEFnZ3JlZ2F0aW9uRnVuY3Rpb246IGxhbWJkYS5GdW5jdGlvbjtcbiAgcHVibGljIHJlYWRvbmx5IGNvbnN1bHRhdGlvblNlcnZpY2VzRnVuY3Rpb246IGxhbWJkYS5GdW5jdGlvbjtcbiAgcHVibGljIHJlYWRvbmx5IGFwcG9pbnRtZW50c0Z1bmN0aW9uOiBsYW1iZGEuRnVuY3Rpb247XG4gIHB1YmxpYyByZWFkb25seSBjbGluaWNhbE5vdGVzRnVuY3Rpb246IGxhbWJkYS5GdW5jdGlvbjtcbiAgcHVibGljIHJlYWRvbmx5IGNoYXRib3RGdW5jdGlvbjogbGFtYmRhLkZ1bmN0aW9uO1xuICBwdWJsaWMgcmVhZG9ubHkgd2Vic29ja2V0Q2hhdGJvdEZ1bmN0aW9uOiBsYW1iZGEuRnVuY3Rpb247XG5cbiAgY29uc3RydWN0b3Ioc2NvcGU6IENvbnN0cnVjdCwgaWQ6IHN0cmluZywgcHJvcHM6IEFwaVN0YWNrUHJvcHMpIHtcbiAgICBzdXBlcihzY29wZSwgaWQsIHByb3BzKTtcblxuICAgIGNvbnN0IHsgZW52aXJvbm1lbnQsIGNvbmZpZywgZGF0YWJhc2VTdGFjayB9ID0gcHJvcHM7XG5cbiAgICAvLyAtLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tXG4gICAgLy8gU2VjcmV0cyByZWZlcmVuY2VzIChyZWFkLW9ubHkg4oCUIGNyZWF0ZWQgYnkgc2V0dXAtc2VjcmV0cy5zaClcbiAgICAvLyAtLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tXG4gICAgY29uc3Qgand0U2VjcmV0ID0gc2VjcmV0c21hbmFnZXIuU2VjcmV0LmZyb21TZWNyZXROYW1lVjIoXG4gICAgICB0aGlzLCAnSnd0U2VjcmV0JywgY29uZmlnLnNlY3JldHMuand0U2VjcmV0TmFtZVxuICAgICk7XG4gICAgY29uc3Qgb3BlbmFpU2VjcmV0ID0gc2VjcmV0c21hbmFnZXIuU2VjcmV0LmZyb21TZWNyZXROYW1lVjIoXG4gICAgICB0aGlzLCAnT3BlbmFpU2VjcmV0JywgY29uZmlnLnNlY3JldHMub3BlbmFpS2V5U2VjcmV0TmFtZVxuICAgICk7XG5cbiAgICAvLyAtLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tXG4gICAgLy8gTGFtYmRhIEV4ZWN1dGlvbiBSb2xlXG4gICAgLy8gLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLVxuICAgIHRoaXMubGFtYmRhUm9sZSA9IG5ldyBpYW0uUm9sZSh0aGlzLCAnTGFtYmRhRXhlY3V0aW9uUm9sZScsIHtcbiAgICAgIHJvbGVOYW1lOiBgdGVsZWhlYWx0aC1sYW1iZGEtcm9sZS0ke2Vudmlyb25tZW50fWAsXG4gICAgICBhc3N1bWVkQnk6IG5ldyBpYW0uU2VydmljZVByaW5jaXBhbCgnbGFtYmRhLmFtYXpvbmF3cy5jb20nKSxcbiAgICAgIG1hbmFnZWRQb2xpY2llczogW1xuICAgICAgICBpYW0uTWFuYWdlZFBvbGljeS5mcm9tQXdzTWFuYWdlZFBvbGljeU5hbWUoJ3NlcnZpY2Utcm9sZS9BV1NMYW1iZGFCYXNpY0V4ZWN1dGlvblJvbGUnKSxcbiAgICAgICAgaWFtLk1hbmFnZWRQb2xpY3kuZnJvbUF3c01hbmFnZWRQb2xpY3lOYW1lKCdzZXJ2aWNlLXJvbGUvQVdTTGFtYmRhVlBDQWNjZXNzRXhlY3V0aW9uUm9sZScpLFxuICAgICAgXSxcbiAgICB9KTtcblxuICAgIC8vIENsb3VkV2F0Y2ggTG9nc1xuICAgIHRoaXMubGFtYmRhUm9sZS5hZGRUb1BvbGljeShuZXcgaWFtLlBvbGljeVN0YXRlbWVudCh7XG4gICAgICBzaWQ6ICdDbG91ZFdhdGNoTG9nc0FjY2VzcycsXG4gICAgICBlZmZlY3Q6IGlhbS5FZmZlY3QuQUxMT1csXG4gICAgICBhY3Rpb25zOiBbXG4gICAgICAgICdsb2dzOkNyZWF0ZUxvZ0dyb3VwJyxcbiAgICAgICAgJ2xvZ3M6Q3JlYXRlTG9nU3RyZWFtJyxcbiAgICAgICAgJ2xvZ3M6UHV0TG9nRXZlbnRzJyxcbiAgICAgIF0sXG4gICAgICByZXNvdXJjZXM6IFsnKiddLFxuICAgIH0pKTtcblxuICAgIC8vIFNlY3JldHMgTWFuYWdlciByZWFkIGFjY2Vzc1xuICAgIHRoaXMubGFtYmRhUm9sZS5hZGRUb1BvbGljeShuZXcgaWFtLlBvbGljeVN0YXRlbWVudCh7XG4gICAgICBzaWQ6ICdTZWNyZXRzTWFuYWdlckFjY2VzcycsXG4gICAgICBlZmZlY3Q6IGlhbS5FZmZlY3QuQUxMT1csXG4gICAgICBhY3Rpb25zOiBbXG4gICAgICAgICdzZWNyZXRzbWFuYWdlcjpHZXRTZWNyZXRWYWx1ZScsXG4gICAgICBdLFxuICAgICAgcmVzb3VyY2VzOiBbXG4gICAgICAgIGRhdGFiYXNlU3RhY2suZGJDcmVkZW50aWFscy5zZWNyZXRBcm4sXG4gICAgICAgIGp3dFNlY3JldC5zZWNyZXRBcm4sXG4gICAgICAgIG9wZW5haVNlY3JldC5zZWNyZXRBcm4sXG4gICAgICBdLFxuICAgIH0pKTtcblxuICAgIC8vIER5bmFtb0RCIGFjY2VzcyAoY2hhdGJvdCB0YWJsZXMgb25seSlcbiAgICBkYXRhYmFzZVN0YWNrLmNoYXRTZXNzaW9uc1RhYmxlLmdyYW50UmVhZFdyaXRlRGF0YSh0aGlzLmxhbWJkYVJvbGUpO1xuICAgIGRhdGFiYXNlU3RhY2sud2Vic29ja2V0Q29ubmVjdGlvbnNUYWJsZS5ncmFudFJlYWRXcml0ZURhdGEodGhpcy5sYW1iZGFSb2xlKTtcblxuICAgIC8vIC0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS1cbiAgICAvLyBDb21tb24gTGFtYmRhIGVudmlyb25tZW50IHZhcmlhYmxlc1xuICAgIC8vIC0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS1cbiAgICBjb25zdCBjb21tb25FbnZpcm9ubWVudDogUmVjb3JkPHN0cmluZywgc3RyaW5nPiA9IHtcbiAgICAgIE5PREVfRU5WOiBjb25maWcubm9kZUVudixcbiAgICAgIFJFR0lPTjogdGhpcy5yZWdpb24sXG4gICAgICBMT0dfTEVWRUw6IGVudmlyb25tZW50ID09PSAncHJvZCcgPyAnaW5mbycgOiAnZGVidWcnLFxuICAgICAgLy8gRGF0YWJhc2Ug4oCUIExhbWJkYSByZWFkcyB0aGUgY29ubmVjdGlvbiBzdHJpbmcgdmlhIFJEUyBQcm94eVxuICAgICAgREFUQUJBU0VfVVJMOiBgcG9zdGdyZXNxbDovL3Bvc3RncmVzQCR7ZGF0YWJhc2VTdGFjay5yZHNQcm94eS5lbmRwb2ludH06NTQzMi90ZWxlaGVhbHRoX2RiYCxcbiAgICAgIERCX1NFQ1JFVF9BUk46IGRhdGFiYXNlU3RhY2suZGJDcmVkZW50aWFscy5zZWNyZXRBcm4sXG4gICAgICAvLyBDaGF0Ym90IER5bmFtb0RCIHRhYmxlc1xuICAgICAgQ0hBVF9TRVNTSU9OU19UQUJMRTogZGF0YWJhc2VTdGFjay5jaGF0U2Vzc2lvbnNUYWJsZS50YWJsZU5hbWUsXG4gICAgICBXRUJTT0NLRVRfQ09OTkVDVElPTlNfVEFCTEU6IGRhdGFiYXNlU3RhY2sud2Vic29ja2V0Q29ubmVjdGlvbnNUYWJsZS50YWJsZU5hbWUsXG4gICAgICAvLyBTZWN1cml0eVxuICAgICAgSldUX1NFQ1JFVF9BUk46IGp3dFNlY3JldC5zZWNyZXRBcm4sXG4gICAgfTtcblxuICAgIC8vIFZQQyBjb25maWcgZm9yIExhbWJkYSDihpIgUkRTIGNvbm5lY3Rpdml0eVxuICAgIGNvbnN0IHZwY0NvbmZpZyA9IHtcbiAgICAgIHZwYzogZGF0YWJhc2VTdGFjay52cGMsXG4gICAgICB2cGNTdWJuZXRzOiB7IHN1Ym5ldFR5cGU6IGNkay5hd3NfZWMyLlN1Ym5ldFR5cGUuUFJJVkFURV9XSVRIX0VHUkVTUyB9LFxuICAgICAgc2VjdXJpdHlHcm91cHM6IFtkYXRhYmFzZVN0YWNrLmxhbWJkYVNlY3VyaXR5R3JvdXBdLFxuICAgIH07XG5cbiAgICAvLyAtLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tXG4gICAgLy8gTGFtYmRhIEZ1bmN0aW9ucyDigJQgb25lIHBlciBzcmMvbGFtYmRhcy8gZGlyZWN0b3J5XG4gICAgLy8gLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLVxuICAgIHRoaXMuY2xpZW50c0Z1bmN0aW9uID0gdGhpcy5jcmVhdGVMYW1iZGFGdW5jdGlvbihcbiAgICAgICdDbGllbnRzRnVuY3Rpb24nLCAnY2xpZW50cycsIGVudmlyb25tZW50LCBjb25maWcsXG4gICAgICB7IC4uLmNvbW1vbkVudmlyb25tZW50LCBTRVJWSUNFX05BTUU6ICdjbGllbnRzJyB9LFxuICAgICAgdnBjQ29uZmlnLFxuICAgICk7XG5cbiAgICB0aGlzLnRoZXJhcGlzdHNGdW5jdGlvbiA9IHRoaXMuY3JlYXRlTGFtYmRhRnVuY3Rpb24oXG4gICAgICAnVGhlcmFwaXN0c0Z1bmN0aW9uJywgJ3RoZXJhcGlzdHMnLCBlbnZpcm9ubWVudCwgY29uZmlnLFxuICAgICAgeyAuLi5jb21tb25FbnZpcm9ubWVudCwgU0VSVklDRV9OQU1FOiAndGhlcmFwaXN0cycgfSxcbiAgICAgIHZwY0NvbmZpZyxcbiAgICApO1xuXG4gICAgdGhpcy50aGVyYXBpc3RQcm9maWxlRnVuY3Rpb24gPSB0aGlzLmNyZWF0ZUxhbWJkYUZ1bmN0aW9uKFxuICAgICAgJ1RoZXJhcGlzdFByb2ZpbGVGdW5jdGlvbicsICd0aGVyYXBpc3QtcHJvZmlsZScsIGVudmlyb25tZW50LCBjb25maWcsXG4gICAgICB7IC4uLmNvbW1vbkVudmlyb25tZW50LCBTRVJWSUNFX05BTUU6ICd0aGVyYXBpc3QtcHJvZmlsZScgfSxcbiAgICAgIHZwY0NvbmZpZyxcbiAgICApO1xuXG4gICAgdGhpcy50aGVyYXBpc3RBdmFpbGFiaWxpdHlGdW5jdGlvbiA9IHRoaXMuY3JlYXRlTGFtYmRhRnVuY3Rpb24oXG4gICAgICAnVGhlcmFwaXN0QXZhaWxhYmlsaXR5RnVuY3Rpb24nLCAndGhlcmFwaXN0LWF2YWlsYWJpbGl0eScsIGVudmlyb25tZW50LCBjb25maWcsXG4gICAgICB7IC4uLmNvbW1vbkVudmlyb25tZW50LCBTRVJWSUNFX05BTUU6ICd0aGVyYXBpc3QtYXZhaWxhYmlsaXR5JyB9LFxuICAgICAgdnBjQ29uZmlnLFxuICAgICk7XG5cbiAgICB0aGlzLnRoZXJhcGlzdFNlYXJjaEZ1bmN0aW9uID0gdGhpcy5jcmVhdGVMYW1iZGFGdW5jdGlvbihcbiAgICAgICdUaGVyYXBpc3RTZWFyY2hGdW5jdGlvbicsICd0aGVyYXBpc3Qtc2VhcmNoJywgZW52aXJvbm1lbnQsIGNvbmZpZyxcbiAgICAgIHsgLi4uY29tbW9uRW52aXJvbm1lbnQsIFNFUlZJQ0VfTkFNRTogJ3RoZXJhcGlzdC1zZWFyY2gnIH0sXG4gICAgICB2cGNDb25maWcsXG4gICAgKTtcblxuICAgIHRoaXMudGhlcmFwaXN0QWdncmVnYXRpb25GdW5jdGlvbiA9IHRoaXMuY3JlYXRlTGFtYmRhRnVuY3Rpb24oXG4gICAgICAnVGhlcmFwaXN0QWdncmVnYXRpb25GdW5jdGlvbicsICd0aGVyYXBpc3QtYWdncmVnYXRpb24nLCBlbnZpcm9ubWVudCwgY29uZmlnLFxuICAgICAge1xuICAgICAgICAuLi5jb21tb25FbnZpcm9ubWVudCxcbiAgICAgICAgU0VSVklDRV9OQU1FOiAndGhlcmFwaXN0LWFnZ3JlZ2F0aW9uJyxcbiAgICAgICAgQ0FDSEVfVFRMOiAnMzAwMDAwJyxcbiAgICAgICAgQ0FDSEVfTUFYX0VOVFJJRVM6ICcxMDAwJyxcbiAgICAgIH0sXG4gICAgICB2cGNDb25maWcsXG4gICAgICAxMDI0LCAvLyBIaWdoZXIgbWVtb3J5IGZvciBhZ2dyZWdhdGlvbiBxdWVyaWVzXG4gICAgKTtcblxuICAgIHRoaXMuY29uc3VsdGF0aW9uU2VydmljZXNGdW5jdGlvbiA9IHRoaXMuY3JlYXRlTGFtYmRhRnVuY3Rpb24oXG4gICAgICAnQ29uc3VsdGF0aW9uU2VydmljZXNGdW5jdGlvbicsICdjb25zdWx0YXRpb24tc2VydmljZXMnLCBlbnZpcm9ubWVudCwgY29uZmlnLFxuICAgICAgeyAuLi5jb21tb25FbnZpcm9ubWVudCwgU0VSVklDRV9OQU1FOiAnY29uc3VsdGF0aW9uLXNlcnZpY2VzJyB9LFxuICAgICAgdnBjQ29uZmlnLFxuICAgICk7XG5cbiAgICB0aGlzLmFwcG9pbnRtZW50c0Z1bmN0aW9uID0gdGhpcy5jcmVhdGVMYW1iZGFGdW5jdGlvbihcbiAgICAgICdBcHBvaW50bWVudHNGdW5jdGlvbicsICdhcHBvaW50bWVudHMnLCBlbnZpcm9ubWVudCwgY29uZmlnLFxuICAgICAgeyAuLi5jb21tb25FbnZpcm9ubWVudCwgU0VSVklDRV9OQU1FOiAnYXBwb2ludG1lbnRzJyB9LFxuICAgICAgdnBjQ29uZmlnLFxuICAgICk7XG5cbiAgICB0aGlzLmNsaW5pY2FsTm90ZXNGdW5jdGlvbiA9IHRoaXMuY3JlYXRlTGFtYmRhRnVuY3Rpb24oXG4gICAgICAnQ2xpbmljYWxOb3Rlc0Z1bmN0aW9uJywgJ2NsaW5pY2FsLW5vdGVzJywgZW52aXJvbm1lbnQsIGNvbmZpZyxcbiAgICAgIHsgLi4uY29tbW9uRW52aXJvbm1lbnQsIFNFUlZJQ0VfTkFNRTogJ2NsaW5pY2FsLW5vdGVzJyB9LFxuICAgICAgdnBjQ29uZmlnLFxuICAgICk7XG5cbiAgICB0aGlzLmNoYXRib3RGdW5jdGlvbiA9IHRoaXMuY3JlYXRlTGFtYmRhRnVuY3Rpb24oXG4gICAgICAnQ2hhdGJvdEZ1bmN0aW9uJywgJ2NoYXRib3QnLCBlbnZpcm9ubWVudCwgY29uZmlnLFxuICAgICAge1xuICAgICAgICAuLi5jb21tb25FbnZpcm9ubWVudCxcbiAgICAgICAgU0VSVklDRV9OQU1FOiAnY2hhdGJvdCcsXG4gICAgICAgIE9QRU5BSV9TRUNSRVRfQVJOOiBvcGVuYWlTZWNyZXQuc2VjcmV0QXJuLFxuICAgICAgICBCRURST0NLX01PREVMX0lEOiAnYW1hem9uLm5vdmEtbGl0ZS12MTowJyxcbiAgICAgICAgTUFYX1RPS0VOUzogJzEwMDAnLFxuICAgICAgICBURU1QRVJBVFVSRTogJzAuNycsXG4gICAgICB9LFxuICAgICAgdnBjQ29uZmlnLFxuICAgICk7XG5cbiAgICAvLyBXZWJTb2NrZXQgTGFtYmRhIOKAlCBuZWVkcyBzZXBhcmF0ZSByb2xlIGZvciBleGVjdXRlLWFwaSArIEJlZHJvY2tcbiAgICBjb25zdCB3ZWJzb2NrZXRSb2xlID0gbmV3IGlhbS5Sb2xlKHRoaXMsICdXZWJTb2NrZXRMYW1iZGFSb2xlJywge1xuICAgICAgcm9sZU5hbWU6IGB0ZWxlaGVhbHRoLXdzLWxhbWJkYS1yb2xlLSR7ZW52aXJvbm1lbnR9YCxcbiAgICAgIGFzc3VtZWRCeTogbmV3IGlhbS5TZXJ2aWNlUHJpbmNpcGFsKCdsYW1iZGEuYW1hem9uYXdzLmNvbScpLFxuICAgICAgbWFuYWdlZFBvbGljaWVzOiBbXG4gICAgICAgIGlhbS5NYW5hZ2VkUG9saWN5LmZyb21Bd3NNYW5hZ2VkUG9saWN5TmFtZSgnc2VydmljZS1yb2xlL0FXU0xhbWJkYUJhc2ljRXhlY3V0aW9uUm9sZScpLFxuICAgICAgICBpYW0uTWFuYWdlZFBvbGljeS5mcm9tQXdzTWFuYWdlZFBvbGljeU5hbWUoJ3NlcnZpY2Utcm9sZS9BV1NMYW1iZGFWUENBY2Nlc3NFeGVjdXRpb25Sb2xlJyksXG4gICAgICBdLFxuICAgIH0pO1xuXG4gICAgd2Vic29ja2V0Um9sZS5hZGRUb1BvbGljeShuZXcgaWFtLlBvbGljeVN0YXRlbWVudCh7XG4gICAgICBzaWQ6ICdXZWJTb2NrZXRBbmRCZWRyb2NrQWNjZXNzJyxcbiAgICAgIGVmZmVjdDogaWFtLkVmZmVjdC5BTExPVyxcbiAgICAgIGFjdGlvbnM6IFtcbiAgICAgICAgJ2V4ZWN1dGUtYXBpOk1hbmFnZUNvbm5lY3Rpb25zJyxcbiAgICAgICAgJ2JlZHJvY2s6SW52b2tlTW9kZWwnLFxuICAgICAgICAnYmVkcm9jazpJbnZva2VNb2RlbFdpdGhSZXNwb25zZVN0cmVhbScsXG4gICAgICBdLFxuICAgICAgcmVzb3VyY2VzOiBbJyonXSxcbiAgICB9KSk7XG5cbiAgICB3ZWJzb2NrZXRSb2xlLmFkZFRvUG9saWN5KG5ldyBpYW0uUG9saWN5U3RhdGVtZW50KHtcbiAgICAgIHNpZDogJ1NlY3JldHNNYW5hZ2VyQWNjZXNzJyxcbiAgICAgIGVmZmVjdDogaWFtLkVmZmVjdC5BTExPVyxcbiAgICAgIGFjdGlvbnM6IFsnc2VjcmV0c21hbmFnZXI6R2V0U2VjcmV0VmFsdWUnXSxcbiAgICAgIHJlc291cmNlczogW1xuICAgICAgICBkYXRhYmFzZVN0YWNrLmRiQ3JlZGVudGlhbHMuc2VjcmV0QXJuLFxuICAgICAgICBqd3RTZWNyZXQuc2VjcmV0QXJuLFxuICAgICAgICBvcGVuYWlTZWNyZXQuc2VjcmV0QXJuLFxuICAgICAgXSxcbiAgICB9KSk7XG5cbiAgICBkYXRhYmFzZVN0YWNrLmNoYXRTZXNzaW9uc1RhYmxlLmdyYW50UmVhZFdyaXRlRGF0YSh3ZWJzb2NrZXRSb2xlKTtcbiAgICBkYXRhYmFzZVN0YWNrLndlYnNvY2tldENvbm5lY3Rpb25zVGFibGUuZ3JhbnRSZWFkV3JpdGVEYXRhKHdlYnNvY2tldFJvbGUpO1xuXG4gICAgdGhpcy53ZWJzb2NrZXRDaGF0Ym90RnVuY3Rpb24gPSBuZXcgbGFtYmRhLkZ1bmN0aW9uKHRoaXMsICdXZWJTb2NrZXRDaGF0Ym90RnVuY3Rpb24nLCB7XG4gICAgICBmdW5jdGlvbk5hbWU6IGdldExhbWJkYUZ1bmN0aW9uTmFtZSgnY2hhdGJvdC13ZWJzb2NrZXQnLCBlbnZpcm9ubWVudCksXG4gICAgICBydW50aW1lOiBsYW1iZGEuUnVudGltZS5OT0RFSlNfMThfWCxcbiAgICAgIGhhbmRsZXI6ICdoYW5kbGVyLmhhbmRsZXInLFxuICAgICAgY29kZTogbGFtYmRhLkNvZGUuZnJvbUFzc2V0KCcuLi9zcmMvbGFtYmRhcy9jaGF0Ym90LXdlYnNvY2tldC9kaXN0JyksXG4gICAgICByb2xlOiB3ZWJzb2NrZXRSb2xlLFxuICAgICAgdGltZW91dDogY2RrLkR1cmF0aW9uLnNlY29uZHMoY29uZmlnLmxhbWJkYS50aW1lb3V0KSxcbiAgICAgIG1lbW9yeVNpemU6IGNvbmZpZy5sYW1iZGEubWVtb3J5U2l6ZSxcbiAgICAgIC4uLnZwY0NvbmZpZyxcbiAgICAgIGVudmlyb25tZW50OiB7XG4gICAgICAgIC4uLmNvbW1vbkVudmlyb25tZW50LFxuICAgICAgICBTRVJWSUNFX05BTUU6ICdjaGF0Ym90LXdlYnNvY2tldCcsXG4gICAgICAgIE9QRU5BSV9TRUNSRVRfQVJOOiBvcGVuYWlTZWNyZXQuc2VjcmV0QXJuLFxuICAgICAgICBCRURST0NLX01PREVMX0lEOiAnYW1hem9uLm5vdmEtbGl0ZS12MTowJyxcbiAgICAgICAgTUFYX1RPS0VOUzogJzIwMDAnLFxuICAgICAgICBURU1QRVJBVFVSRTogJzAuNycsXG4gICAgICB9LFxuICAgICAgdHJhY2luZzogY29uZmlnLmxhbWJkYS5lbmFibGVYUmF5ID8gbGFtYmRhLlRyYWNpbmcuQUNUSVZFIDogbGFtYmRhLlRyYWNpbmcuRElTQUJMRUQsXG4gICAgfSk7XG5cbiAgICAvLyAtLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tXG4gICAgLy8gSFRUUCBBUEkgR2F0ZXdheVxuICAgIC8vIC0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS1cbiAgICB0aGlzLmh0dHBBcGkgPSBuZXcgYXBpZ2F0ZXdheS5IdHRwQXBpKHRoaXMsICdUZWxlaGVhbHRoSHR0cEFwaScsIHtcbiAgICAgIGFwaU5hbWU6IGB0ZWxlaGVhbHRoLWFwaS0ke2Vudmlyb25tZW50fWAsXG4gICAgICBkZXNjcmlwdGlvbjogYFRlbGVoZWFsdGggSFRUUCBBUEkgLSAke2Vudmlyb25tZW50LnRvVXBwZXJDYXNlKCl9YCxcbiAgICAgIGNvcnNQcmVmbGlnaHQ6IHtcbiAgICAgICAgYWxsb3dPcmlnaW5zOiBjb25maWcuc2VjdXJpdHkuY29yc09yaWdpbnMsXG4gICAgICAgIGFsbG93TWV0aG9kczogW1xuICAgICAgICAgIGFwaWdhdGV3YXkuQ29yc0h0dHBNZXRob2QuR0VULFxuICAgICAgICAgIGFwaWdhdGV3YXkuQ29yc0h0dHBNZXRob2QuUE9TVCxcbiAgICAgICAgICBhcGlnYXRld2F5LkNvcnNIdHRwTWV0aG9kLlBVVCxcbiAgICAgICAgICBhcGlnYXRld2F5LkNvcnNIdHRwTWV0aG9kLkRFTEVURSxcbiAgICAgICAgICBhcGlnYXRld2F5LkNvcnNIdHRwTWV0aG9kLk9QVElPTlMsXG4gICAgICAgIF0sXG4gICAgICAgIGFsbG93SGVhZGVyczogWydDb250ZW50LVR5cGUnLCAnQXV0aG9yaXphdGlvbicsICdYLVJlcXVlc3QtSUQnLCAnWC1BcGktS2V5J10sXG4gICAgICB9LFxuICAgIH0pO1xuXG4gICAgLy8gLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLVxuICAgIC8vIFdlYlNvY2tldCBBUEkgR2F0ZXdheVxuICAgIC8vIC0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS1cbiAgICB0aGlzLndlYnNvY2tldEFwaSA9IG5ldyBhcGlnYXRld2F5LldlYlNvY2tldEFwaSh0aGlzLCAnVGVsZWhlYWx0aFdlYlNvY2tldEFwaScsIHtcbiAgICAgIGFwaU5hbWU6IGB0ZWxlaGVhbHRoLXdlYnNvY2tldC0ke2Vudmlyb25tZW50fWAsXG4gICAgICBkZXNjcmlwdGlvbjogYFRlbGVoZWFsdGggV2ViU29ja2V0IEFQSSAtICR7ZW52aXJvbm1lbnQudG9VcHBlckNhc2UoKX1gLFxuICAgIH0pO1xuXG4gICAgLy8gQWRkIGFsbCByb3V0ZXNcbiAgICB0aGlzLmFkZEh0dHBBcGlSb3V0ZXMoKTtcbiAgICB0aGlzLmFkZFdlYlNvY2tldEFwaVJvdXRlcygpO1xuXG4gICAgLy8gQ3JlYXRlIHN0YWdlc1xuICAgIG5ldyBhcGlnYXRld2F5Lkh0dHBTdGFnZSh0aGlzLCAnSHR0cEFwaVN0YWdlJywge1xuICAgICAgaHR0cEFwaTogdGhpcy5odHRwQXBpLFxuICAgICAgc3RhZ2VOYW1lOiBlbnZpcm9ubWVudCxcbiAgICAgIGF1dG9EZXBsb3k6IHRydWUsXG4gICAgfSk7XG5cbiAgICBuZXcgYXBpZ2F0ZXdheS5XZWJTb2NrZXRTdGFnZSh0aGlzLCAnV2ViU29ja2V0QXBpU3RhZ2UnLCB7XG4gICAgICB3ZWJTb2NrZXRBcGk6IHRoaXMud2Vic29ja2V0QXBpLFxuICAgICAgc3RhZ2VOYW1lOiBlbnZpcm9ubWVudCxcbiAgICAgIGF1dG9EZXBsb3k6IHRydWUsXG4gICAgfSk7XG5cbiAgICAvLyAtLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tXG4gICAgLy8gT3V0cHV0c1xuICAgIC8vIC0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS1cbiAgICBuZXcgY2RrLkNmbk91dHB1dCh0aGlzLCAnSHR0cEFwaVVybCcsIHtcbiAgICAgIHZhbHVlOiB0aGlzLmh0dHBBcGkudXJsISxcbiAgICAgIGV4cG9ydE5hbWU6IGAke2Vudmlyb25tZW50fS1odHRwLWFwaS11cmxgLFxuICAgIH0pO1xuXG4gICAgbmV3IGNkay5DZm5PdXRwdXQodGhpcywgJ1dlYlNvY2tldEFwaVVybCcsIHtcbiAgICAgIHZhbHVlOiB0aGlzLndlYnNvY2tldEFwaS5hcGlFbmRwb2ludCxcbiAgICAgIGV4cG9ydE5hbWU6IGAke2Vudmlyb25tZW50fS13ZWJzb2NrZXQtYXBpLXVybGAsXG4gICAgfSk7XG5cbiAgICBuZXcgY2RrLkNmbk91dHB1dCh0aGlzLCAnSHR0cEFwaUlkJywge1xuICAgICAgdmFsdWU6IHRoaXMuaHR0cEFwaS5odHRwQXBpSWQsXG4gICAgICBleHBvcnROYW1lOiBgJHtlbnZpcm9ubWVudH0taHR0cC1hcGktaWRgLFxuICAgIH0pO1xuXG4gICAgbmV3IGNkay5DZm5PdXRwdXQodGhpcywgJ1dlYlNvY2tldEFwaUlkJywge1xuICAgICAgdmFsdWU6IHRoaXMud2Vic29ja2V0QXBpLmFwaUlkLFxuICAgICAgZXhwb3J0TmFtZTogYCR7ZW52aXJvbm1lbnR9LXdlYnNvY2tldC1hcGktaWRgLFxuICAgIH0pO1xuICB9XG5cbiAgLy8gLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLVxuICAvLyBIZWxwZXI6IGNyZWF0ZSBhIExhbWJkYSBmdW5jdGlvbiB3aXRoIGxvZyBncm91cFxuICAvLyAtLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tXG4gIHByaXZhdGUgY3JlYXRlTGFtYmRhRnVuY3Rpb24oXG4gICAgY29uc3RydWN0SWQ6IHN0cmluZyxcbiAgICBzZXJ2aWNlTmFtZTogc3RyaW5nLFxuICAgIGVudmlyb25tZW50OiBzdHJpbmcsXG4gICAgY29uZmlnOiBFbnZpcm9ubWVudENvbmZpZyxcbiAgICBlbnZpcm9ubWVudFZhcnM6IFJlY29yZDxzdHJpbmcsIHN0cmluZz4sXG4gICAgdnBjQ29uZmlnOiB7XG4gICAgICB2cGM6IGNkay5hd3NfZWMyLklWcGM7XG4gICAgICB2cGNTdWJuZXRzOiBjZGsuYXdzX2VjMi5TdWJuZXRTZWxlY3Rpb247XG4gICAgICBzZWN1cml0eUdyb3VwczogY2RrLmF3c19lYzIuSVNlY3VyaXR5R3JvdXBbXTtcbiAgICB9LFxuICAgIG1lbW9yeVNpemU/OiBudW1iZXIsXG4gICk6IGxhbWJkYS5GdW5jdGlvbiB7XG4gICAgY29uc3QgbG9nR3JvdXAgPSBuZXcgbG9ncy5Mb2dHcm91cCh0aGlzLCBgJHtjb25zdHJ1Y3RJZH1Mb2dHcm91cGAsIHtcbiAgICAgIGxvZ0dyb3VwTmFtZTogYC9hd3MvbGFtYmRhLyR7Z2V0TGFtYmRhRnVuY3Rpb25OYW1lKHNlcnZpY2VOYW1lLCBlbnZpcm9ubWVudCl9YCxcbiAgICAgIHJldGVudGlvbjogY29uZmlnLmxhbWJkYS5sb2dSZXRlbnRpb24sXG4gICAgICByZW1vdmFsUG9saWN5OiBjZGsuUmVtb3ZhbFBvbGljeS5ERVNUUk9ZLFxuICAgIH0pO1xuXG4gICAgcmV0dXJuIG5ldyBsYW1iZGEuRnVuY3Rpb24odGhpcywgY29uc3RydWN0SWQsIHtcbiAgICAgIGZ1bmN0aW9uTmFtZTogZ2V0TGFtYmRhRnVuY3Rpb25OYW1lKHNlcnZpY2VOYW1lLCBlbnZpcm9ubWVudCksXG4gICAgICBydW50aW1lOiBsYW1iZGEuUnVudGltZS5OT0RFSlNfMThfWCxcbiAgICAgIGhhbmRsZXI6ICdoYW5kbGVyLmhhbmRsZXInLFxuICAgICAgY29kZTogbGFtYmRhLkNvZGUuZnJvbUFzc2V0KGAuLi9zcmMvbGFtYmRhcy8ke3NlcnZpY2VOYW1lfS9kaXN0YCksXG4gICAgICByb2xlOiB0aGlzLmxhbWJkYVJvbGUsXG4gICAgICB0aW1lb3V0OiBjZGsuRHVyYXRpb24uc2Vjb25kcyhjb25maWcubGFtYmRhLnRpbWVvdXQpLFxuICAgICAgbWVtb3J5U2l6ZTogbWVtb3J5U2l6ZSB8fCBjb25maWcubGFtYmRhLm1lbW9yeVNpemUsXG4gICAgICBsb2dHcm91cCxcbiAgICAgIC4uLnZwY0NvbmZpZyxcbiAgICAgIGVudmlyb25tZW50OiBlbnZpcm9ubWVudFZhcnMsXG4gICAgICB0cmFjaW5nOiBjb25maWcubGFtYmRhLmVuYWJsZVhSYXkgPyBsYW1iZGEuVHJhY2luZy5BQ1RJVkUgOiBsYW1iZGEuVHJhY2luZy5ESVNBQkxFRCxcbiAgICB9KTtcbiAgfVxuXG4gIC8vIC0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS1cbiAgLy8gSFRUUCBBUEkgUm91dGVzIOKAlCBhbGlnbmVkIHRvIFNBTSB0ZW1wbGF0ZS55YW1sIHBhdGhzXG4gIC8vIC0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS1cbiAgcHJpdmF0ZSBhZGRIdHRwQXBpUm91dGVzKCk6IHZvaWQge1xuICAgIC8vIENyZWF0ZSBpbnRlZ3JhdGlvbnNcbiAgICBjb25zdCBjbGllbnRzSW50ZWdyYXRpb24gPSBuZXcgaW50ZWdyYXRpb25zLkh0dHBMYW1iZGFJbnRlZ3JhdGlvbihcbiAgICAgICdDbGllbnRzSW50ZWdyYXRpb24nLCB0aGlzLmNsaWVudHNGdW5jdGlvblxuICAgICk7XG4gICAgY29uc3QgdGhlcmFwaXN0c0ludGVncmF0aW9uID0gbmV3IGludGVncmF0aW9ucy5IdHRwTGFtYmRhSW50ZWdyYXRpb24oXG4gICAgICAnVGhlcmFwaXN0c0ludGVncmF0aW9uJywgdGhpcy50aGVyYXBpc3RzRnVuY3Rpb25cbiAgICApO1xuICAgIGNvbnN0IHRoZXJhcGlzdFByb2ZpbGVJbnRlZ3JhdGlvbiA9IG5ldyBpbnRlZ3JhdGlvbnMuSHR0cExhbWJkYUludGVncmF0aW9uKFxuICAgICAgJ1RoZXJhcGlzdFByb2ZpbGVJbnRlZ3JhdGlvbicsIHRoaXMudGhlcmFwaXN0UHJvZmlsZUZ1bmN0aW9uXG4gICAgKTtcbiAgICBjb25zdCB0aGVyYXBpc3RBdmFpbGFiaWxpdHlJbnRlZ3JhdGlvbiA9IG5ldyBpbnRlZ3JhdGlvbnMuSHR0cExhbWJkYUludGVncmF0aW9uKFxuICAgICAgJ1RoZXJhcGlzdEF2YWlsYWJpbGl0eUludGVncmF0aW9uJywgdGhpcy50aGVyYXBpc3RBdmFpbGFiaWxpdHlGdW5jdGlvblxuICAgICk7XG4gICAgY29uc3QgdGhlcmFwaXN0U2VhcmNoSW50ZWdyYXRpb24gPSBuZXcgaW50ZWdyYXRpb25zLkh0dHBMYW1iZGFJbnRlZ3JhdGlvbihcbiAgICAgICdUaGVyYXBpc3RTZWFyY2hJbnRlZ3JhdGlvbicsIHRoaXMudGhlcmFwaXN0U2VhcmNoRnVuY3Rpb25cbiAgICApO1xuICAgIGNvbnN0IHRoZXJhcGlzdEFnZ3JlZ2F0aW9uSW50ZWdyYXRpb24gPSBuZXcgaW50ZWdyYXRpb25zLkh0dHBMYW1iZGFJbnRlZ3JhdGlvbihcbiAgICAgICdUaGVyYXBpc3RBZ2dyZWdhdGlvbkludGVncmF0aW9uJywgdGhpcy50aGVyYXBpc3RBZ2dyZWdhdGlvbkZ1bmN0aW9uXG4gICAgKTtcbiAgICBjb25zdCBjb25zdWx0YXRpb25TZXJ2aWNlc0ludGVncmF0aW9uID0gbmV3IGludGVncmF0aW9ucy5IdHRwTGFtYmRhSW50ZWdyYXRpb24oXG4gICAgICAnQ29uc3VsdGF0aW9uU2VydmljZXNJbnRlZ3JhdGlvbicsIHRoaXMuY29uc3VsdGF0aW9uU2VydmljZXNGdW5jdGlvblxuICAgICk7XG4gICAgY29uc3QgYXBwb2ludG1lbnRzSW50ZWdyYXRpb24gPSBuZXcgaW50ZWdyYXRpb25zLkh0dHBMYW1iZGFJbnRlZ3JhdGlvbihcbiAgICAgICdBcHBvaW50bWVudHNJbnRlZ3JhdGlvbicsIHRoaXMuYXBwb2ludG1lbnRzRnVuY3Rpb25cbiAgICApO1xuICAgIGNvbnN0IGNsaW5pY2FsTm90ZXNJbnRlZ3JhdGlvbiA9IG5ldyBpbnRlZ3JhdGlvbnMuSHR0cExhbWJkYUludGVncmF0aW9uKFxuICAgICAgJ0NsaW5pY2FsTm90ZXNJbnRlZ3JhdGlvbicsIHRoaXMuY2xpbmljYWxOb3Rlc0Z1bmN0aW9uXG4gICAgKTtcbiAgICBjb25zdCBjaGF0Ym90SW50ZWdyYXRpb24gPSBuZXcgaW50ZWdyYXRpb25zLkh0dHBMYW1iZGFJbnRlZ3JhdGlvbihcbiAgICAgICdDaGF0Ym90SW50ZWdyYXRpb24nLCB0aGlzLmNoYXRib3RGdW5jdGlvblxuICAgICk7XG5cbiAgICAvLyAtLS0gQ2xpZW50cyAtLS1cbiAgICB0aGlzLmh0dHBBcGkuYWRkUm91dGVzKHtcbiAgICAgIHBhdGg6ICcvY2xpZW50cycsXG4gICAgICBtZXRob2RzOiBbYXBpZ2F0ZXdheS5IdHRwTWV0aG9kLkdFVCwgYXBpZ2F0ZXdheS5IdHRwTWV0aG9kLlBPU1RdLFxuICAgICAgaW50ZWdyYXRpb246IGNsaWVudHNJbnRlZ3JhdGlvbixcbiAgICB9KTtcbiAgICB0aGlzLmh0dHBBcGkuYWRkUm91dGVzKHtcbiAgICAgIHBhdGg6ICcvY2xpZW50cy97Y2xpZW50SWR9JyxcbiAgICAgIG1ldGhvZHM6IFthcGlnYXRld2F5Lkh0dHBNZXRob2QuR0VULCBhcGlnYXRld2F5Lkh0dHBNZXRob2QuUFVULCBhcGlnYXRld2F5Lkh0dHBNZXRob2QuREVMRVRFXSxcbiAgICAgIGludGVncmF0aW9uOiBjbGllbnRzSW50ZWdyYXRpb24sXG4gICAgfSk7XG5cbiAgICAvLyAtLS0gVGhlcmFwaXN0cyAtLS1cbiAgICB0aGlzLmh0dHBBcGkuYWRkUm91dGVzKHtcbiAgICAgIHBhdGg6ICcvdGhlcmFwaXN0cycsXG4gICAgICBtZXRob2RzOiBbYXBpZ2F0ZXdheS5IdHRwTWV0aG9kLkdFVCwgYXBpZ2F0ZXdheS5IdHRwTWV0aG9kLlBPU1RdLFxuICAgICAgaW50ZWdyYXRpb246IHRoZXJhcGlzdHNJbnRlZ3JhdGlvbixcbiAgICB9KTtcbiAgICB0aGlzLmh0dHBBcGkuYWRkUm91dGVzKHtcbiAgICAgIHBhdGg6ICcvdGhlcmFwaXN0cy97dGhlcmFwaXN0SWR9JyxcbiAgICAgIG1ldGhvZHM6IFthcGlnYXRld2F5Lkh0dHBNZXRob2QuR0VULCBhcGlnYXRld2F5Lkh0dHBNZXRob2QuUFVULCBhcGlnYXRld2F5Lkh0dHBNZXRob2QuREVMRVRFXSxcbiAgICAgIGludGVncmF0aW9uOiB0aGVyYXBpc3RzSW50ZWdyYXRpb24sXG4gICAgfSk7XG5cbiAgICAvLyAtLS0gVGhlcmFwaXN0IFByb2ZpbGUgLS0tXG4gICAgdGhpcy5odHRwQXBpLmFkZFJvdXRlcyh7XG4gICAgICBwYXRoOiAnL3RoZXJhcGlzdHMve3RoZXJhcGlzdElkfS9wcm9maWxlJyxcbiAgICAgIG1ldGhvZHM6IFthcGlnYXRld2F5Lkh0dHBNZXRob2QuR0VULCBhcGlnYXRld2F5Lkh0dHBNZXRob2QuUE9TVCwgYXBpZ2F0ZXdheS5IdHRwTWV0aG9kLlBVVF0sXG4gICAgICBpbnRlZ3JhdGlvbjogdGhlcmFwaXN0UHJvZmlsZUludGVncmF0aW9uLFxuICAgIH0pO1xuXG4gICAgLy8gLS0tIFRoZXJhcGlzdCBBdmFpbGFiaWxpdHkgLS0tXG4gICAgdGhpcy5odHRwQXBpLmFkZFJvdXRlcyh7XG4gICAgICBwYXRoOiAnL3RoZXJhcGlzdHMvYXZhaWxhYmlsaXR5JyxcbiAgICAgIG1ldGhvZHM6IFthcGlnYXRld2F5Lkh0dHBNZXRob2QuUE9TVF0sXG4gICAgICBpbnRlZ3JhdGlvbjogdGhlcmFwaXN0QXZhaWxhYmlsaXR5SW50ZWdyYXRpb24sXG4gICAgfSk7XG4gICAgdGhpcy5odHRwQXBpLmFkZFJvdXRlcyh7XG4gICAgICBwYXRoOiAnL3RoZXJhcGlzdHMvYXZhaWxhYmlsaXR5L3t0aGVyYXBpc3RJZH0nLFxuICAgICAgbWV0aG9kczogW2FwaWdhdGV3YXkuSHR0cE1ldGhvZC5HRVQsIGFwaWdhdGV3YXkuSHR0cE1ldGhvZC5QVVRdLFxuICAgICAgaW50ZWdyYXRpb246IHRoZXJhcGlzdEF2YWlsYWJpbGl0eUludGVncmF0aW9uLFxuICAgIH0pO1xuICAgIHRoaXMuaHR0cEFwaS5hZGRSb3V0ZXMoe1xuICAgICAgcGF0aDogJy90aGVyYXBpc3RzL2F2YWlsYWJpbGl0eS97dGhlcmFwaXN0SWR9L3Nsb3RzJyxcbiAgICAgIG1ldGhvZHM6IFthcGlnYXRld2F5Lkh0dHBNZXRob2QuR0VUXSxcbiAgICAgIGludGVncmF0aW9uOiB0aGVyYXBpc3RBdmFpbGFiaWxpdHlJbnRlZ3JhdGlvbixcbiAgICB9KTtcbiAgICB0aGlzLmh0dHBBcGkuYWRkUm91dGVzKHtcbiAgICAgIHBhdGg6ICcvdGhlcmFwaXN0cy9hdmFpbGFiaWxpdHkve3RoZXJhcGlzdElkfS9nZW5lcmF0ZS1zbG90cycsXG4gICAgICBtZXRob2RzOiBbYXBpZ2F0ZXdheS5IdHRwTWV0aG9kLlBPU1RdLFxuICAgICAgaW50ZWdyYXRpb246IHRoZXJhcGlzdEF2YWlsYWJpbGl0eUludGVncmF0aW9uLFxuICAgIH0pO1xuXG4gICAgLy8gLS0tIFRoZXJhcGlzdCBTZWFyY2ggLS0tXG4gICAgdGhpcy5odHRwQXBpLmFkZFJvdXRlcyh7XG4gICAgICBwYXRoOiAnL3RoZXJhcGlzdHMvc2VhcmNoJyxcbiAgICAgIG1ldGhvZHM6IFthcGlnYXRld2F5Lkh0dHBNZXRob2QuR0VUXSxcbiAgICAgIGludGVncmF0aW9uOiB0aGVyYXBpc3RTZWFyY2hJbnRlZ3JhdGlvbixcbiAgICB9KTtcblxuICAgIC8vIC0tLSBUaGVyYXBpc3QgQWdncmVnYXRpb24gLS0tXG4gICAgdGhpcy5odHRwQXBpLmFkZFJvdXRlcyh7XG4gICAgICBwYXRoOiAnL3RoZXJhcGlzdHMve3RoZXJhcGlzdElkfS9jb21wbGV0ZScsXG4gICAgICBtZXRob2RzOiBbYXBpZ2F0ZXdheS5IdHRwTWV0aG9kLkdFVF0sXG4gICAgICBpbnRlZ3JhdGlvbjogdGhlcmFwaXN0QWdncmVnYXRpb25JbnRlZ3JhdGlvbixcbiAgICB9KTtcbiAgICB0aGlzLmh0dHBBcGkuYWRkUm91dGVzKHtcbiAgICAgIHBhdGg6ICcvdGhlcmFwaXN0cy9zZWFyY2gvYWR2YW5jZWQnLFxuICAgICAgbWV0aG9kczogW2FwaWdhdGV3YXkuSHR0cE1ldGhvZC5HRVRdLFxuICAgICAgaW50ZWdyYXRpb246IHRoZXJhcGlzdEFnZ3JlZ2F0aW9uSW50ZWdyYXRpb24sXG4gICAgfSk7XG5cbiAgICAvLyAtLS0gQ29uc3VsdGF0aW9uIFNlcnZpY2VzIC0tLVxuICAgIHRoaXMuaHR0cEFwaS5hZGRSb3V0ZXMoe1xuICAgICAgcGF0aDogJy90aGVyYXBpc3RzL3t0aGVyYXBpc3RJZH0vc2VydmljZXMnLFxuICAgICAgbWV0aG9kczogW2FwaWdhdGV3YXkuSHR0cE1ldGhvZC5HRVQsIGFwaWdhdGV3YXkuSHR0cE1ldGhvZC5QT1NUXSxcbiAgICAgIGludGVncmF0aW9uOiBjb25zdWx0YXRpb25TZXJ2aWNlc0ludGVncmF0aW9uLFxuICAgIH0pO1xuICAgIHRoaXMuaHR0cEFwaS5hZGRSb3V0ZXMoe1xuICAgICAgcGF0aDogJy90aGVyYXBpc3RzL3t0aGVyYXBpc3RJZH0vc2VydmljZXMve3NlcnZpY2VJZH0nLFxuICAgICAgbWV0aG9kczogW2FwaWdhdGV3YXkuSHR0cE1ldGhvZC5QVVQsIGFwaWdhdGV3YXkuSHR0cE1ldGhvZC5ERUxFVEVdLFxuICAgICAgaW50ZWdyYXRpb246IGNvbnN1bHRhdGlvblNlcnZpY2VzSW50ZWdyYXRpb24sXG4gICAgfSk7XG5cbiAgICAvLyAtLS0gQXBwb2ludG1lbnRzIC0tLVxuICAgIHRoaXMuaHR0cEFwaS5hZGRSb3V0ZXMoe1xuICAgICAgcGF0aDogJy9hcHBvaW50bWVudHMnLFxuICAgICAgbWV0aG9kczogW2FwaWdhdGV3YXkuSHR0cE1ldGhvZC5HRVQsIGFwaWdhdGV3YXkuSHR0cE1ldGhvZC5QT1NUXSxcbiAgICAgIGludGVncmF0aW9uOiBhcHBvaW50bWVudHNJbnRlZ3JhdGlvbixcbiAgICB9KTtcbiAgICB0aGlzLmh0dHBBcGkuYWRkUm91dGVzKHtcbiAgICAgIHBhdGg6ICcvYXBwb2ludG1lbnRzL3thcHBvaW50bWVudElkfScsXG4gICAgICBtZXRob2RzOiBbYXBpZ2F0ZXdheS5IdHRwTWV0aG9kLkdFVCwgYXBpZ2F0ZXdheS5IdHRwTWV0aG9kLlBVVCwgYXBpZ2F0ZXdheS5IdHRwTWV0aG9kLkRFTEVURV0sXG4gICAgICBpbnRlZ3JhdGlvbjogYXBwb2ludG1lbnRzSW50ZWdyYXRpb24sXG4gICAgfSk7XG4gICAgdGhpcy5odHRwQXBpLmFkZFJvdXRlcyh7XG4gICAgICBwYXRoOiAnL2FwcG9pbnRtZW50cy90aGVyYXBpc3QnLFxuICAgICAgbWV0aG9kczogW2FwaWdhdGV3YXkuSHR0cE1ldGhvZC5HRVRdLFxuICAgICAgaW50ZWdyYXRpb246IGFwcG9pbnRtZW50c0ludGVncmF0aW9uLFxuICAgIH0pO1xuICAgIHRoaXMuaHR0cEFwaS5hZGRSb3V0ZXMoe1xuICAgICAgcGF0aDogJy9hcHBvaW50bWVudHMvY2xpZW50JyxcbiAgICAgIG1ldGhvZHM6IFthcGlnYXRld2F5Lkh0dHBNZXRob2QuR0VUXSxcbiAgICAgIGludGVncmF0aW9uOiBhcHBvaW50bWVudHNJbnRlZ3JhdGlvbixcbiAgICB9KTtcblxuICAgIC8vIC0tLSBDbGluaWNhbCBOb3RlcyAtLS1cbiAgICB0aGlzLmh0dHBBcGkuYWRkUm91dGVzKHtcbiAgICAgIHBhdGg6ICcvY2xpbmljYWwtbm90ZXMnLFxuICAgICAgbWV0aG9kczogW2FwaWdhdGV3YXkuSHR0cE1ldGhvZC5HRVQsIGFwaWdhdGV3YXkuSHR0cE1ldGhvZC5QT1NUXSxcbiAgICAgIGludGVncmF0aW9uOiBjbGluaWNhbE5vdGVzSW50ZWdyYXRpb24sXG4gICAgfSk7XG4gICAgdGhpcy5odHRwQXBpLmFkZFJvdXRlcyh7XG4gICAgICBwYXRoOiAnL2NsaW5pY2FsLW5vdGVzL3tub3RlSWR9JyxcbiAgICAgIG1ldGhvZHM6IFthcGlnYXRld2F5Lkh0dHBNZXRob2QuR0VULCBhcGlnYXRld2F5Lkh0dHBNZXRob2QuUFVULCBhcGlnYXRld2F5Lkh0dHBNZXRob2QuREVMRVRFXSxcbiAgICAgIGludGVncmF0aW9uOiBjbGluaWNhbE5vdGVzSW50ZWdyYXRpb24sXG4gICAgfSk7XG4gICAgdGhpcy5odHRwQXBpLmFkZFJvdXRlcyh7XG4gICAgICBwYXRoOiAnL2NsaW5pY2FsLW5vdGVzL3tub3RlSWR9L3NpZ24nLFxuICAgICAgbWV0aG9kczogW2FwaWdhdGV3YXkuSHR0cE1ldGhvZC5QT1NUXSxcbiAgICAgIGludGVncmF0aW9uOiBjbGluaWNhbE5vdGVzSW50ZWdyYXRpb24sXG4gICAgfSk7XG4gICAgdGhpcy5odHRwQXBpLmFkZFJvdXRlcyh7XG4gICAgICBwYXRoOiAnL2NsaW5pY2FsLW5vdGVzL3tub3RlSWR9L2FkZGVuZHVtJyxcbiAgICAgIG1ldGhvZHM6IFthcGlnYXRld2F5Lkh0dHBNZXRob2QuUE9TVF0sXG4gICAgICBpbnRlZ3JhdGlvbjogY2xpbmljYWxOb3Rlc0ludGVncmF0aW9uLFxuICAgIH0pO1xuICAgIHRoaXMuaHR0cEFwaS5hZGRSb3V0ZXMoe1xuICAgICAgcGF0aDogJy9jbGluaWNhbC1ub3Rlcy90aGVyYXBpc3QnLFxuICAgICAgbWV0aG9kczogW2FwaWdhdGV3YXkuSHR0cE1ldGhvZC5HRVRdLFxuICAgICAgaW50ZWdyYXRpb246IGNsaW5pY2FsTm90ZXNJbnRlZ3JhdGlvbixcbiAgICB9KTtcbiAgICB0aGlzLmh0dHBBcGkuYWRkUm91dGVzKHtcbiAgICAgIHBhdGg6ICcvY2xpbmljYWwtbm90ZXMvY2xpZW50JyxcbiAgICAgIG1ldGhvZHM6IFthcGlnYXRld2F5Lkh0dHBNZXRob2QuR0VUXSxcbiAgICAgIGludGVncmF0aW9uOiBjbGluaWNhbE5vdGVzSW50ZWdyYXRpb24sXG4gICAgfSk7XG4gICAgdGhpcy5odHRwQXBpLmFkZFJvdXRlcyh7XG4gICAgICBwYXRoOiAnL2NsaW5pY2FsLW5vdGVzL2FwcG9pbnRtZW50JyxcbiAgICAgIG1ldGhvZHM6IFthcGlnYXRld2F5Lkh0dHBNZXRob2QuR0VUXSxcbiAgICAgIGludGVncmF0aW9uOiBjbGluaWNhbE5vdGVzSW50ZWdyYXRpb24sXG4gICAgfSk7XG4gICAgdGhpcy5odHRwQXBpLmFkZFJvdXRlcyh7XG4gICAgICBwYXRoOiAnL2NsaW5pY2FsLW5vdGVzL3NpZ25lZCcsXG4gICAgICBtZXRob2RzOiBbYXBpZ2F0ZXdheS5IdHRwTWV0aG9kLkdFVF0sXG4gICAgICBpbnRlZ3JhdGlvbjogY2xpbmljYWxOb3Rlc0ludGVncmF0aW9uLFxuICAgIH0pO1xuICAgIHRoaXMuaHR0cEFwaS5hZGRSb3V0ZXMoe1xuICAgICAgcGF0aDogJy9jbGluaWNhbC1ub3Rlcy90eXBlJyxcbiAgICAgIG1ldGhvZHM6IFthcGlnYXRld2F5Lkh0dHBNZXRob2QuR0VUXSxcbiAgICAgIGludGVncmF0aW9uOiBjbGluaWNhbE5vdGVzSW50ZWdyYXRpb24sXG4gICAgfSk7XG4gICAgdGhpcy5odHRwQXBpLmFkZFJvdXRlcyh7XG4gICAgICBwYXRoOiAnL2NsaW5pY2FsLW5vdGVzL2RpYWdub3NpcycsXG4gICAgICBtZXRob2RzOiBbYXBpZ2F0ZXdheS5IdHRwTWV0aG9kLkdFVF0sXG4gICAgICBpbnRlZ3JhdGlvbjogY2xpbmljYWxOb3Rlc0ludGVncmF0aW9uLFxuICAgIH0pO1xuXG4gICAgLy8gLS0tIENoYXRib3QgLS0tXG4gICAgdGhpcy5odHRwQXBpLmFkZFJvdXRlcyh7XG4gICAgICBwYXRoOiAnL2NoYXRib3Qve3Byb3h5K30nLFxuICAgICAgbWV0aG9kczogW2FwaWdhdGV3YXkuSHR0cE1ldGhvZC5BTlldLFxuICAgICAgaW50ZWdyYXRpb246IGNoYXRib3RJbnRlZ3JhdGlvbixcbiAgICB9KTtcbiAgfVxuXG4gIC8vIC0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS1cbiAgLy8gV2ViU29ja2V0IEFQSSBSb3V0ZXNcbiAgLy8gLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLVxuICBwcml2YXRlIGFkZFdlYlNvY2tldEFwaVJvdXRlcygpOiB2b2lkIHtcbiAgICBjb25zdCB3ZWJzb2NrZXRJbnRlZ3JhdGlvbiA9IG5ldyBpbnRlZ3JhdGlvbnMuV2ViU29ja2V0TGFtYmRhSW50ZWdyYXRpb24oXG4gICAgICAnV2ViU29ja2V0Q2hhdGJvdEludGVncmF0aW9uJyxcbiAgICAgIHRoaXMud2Vic29ja2V0Q2hhdGJvdEZ1bmN0aW9uXG4gICAgKTtcblxuICAgIHRoaXMud2Vic29ja2V0QXBpLmFkZFJvdXRlKCckY29ubmVjdCcsIHtcbiAgICAgIGludGVncmF0aW9uOiB3ZWJzb2NrZXRJbnRlZ3JhdGlvbixcbiAgICB9KTtcblxuICAgIHRoaXMud2Vic29ja2V0QXBpLmFkZFJvdXRlKCckZGlzY29ubmVjdCcsIHtcbiAgICAgIGludGVncmF0aW9uOiB3ZWJzb2NrZXRJbnRlZ3JhdGlvbixcbiAgICB9KTtcblxuICAgIHRoaXMud2Vic29ja2V0QXBpLmFkZFJvdXRlKCdzdGFydENoYXQnLCB7XG4gICAgICBpbnRlZ3JhdGlvbjogd2Vic29ja2V0SW50ZWdyYXRpb24sXG4gICAgfSk7XG5cbiAgICB0aGlzLndlYnNvY2tldEFwaS5hZGRSb3V0ZSgnc2VuZE1lc3NhZ2UnLCB7XG4gICAgICBpbnRlZ3JhdGlvbjogd2Vic29ja2V0SW50ZWdyYXRpb24sXG4gICAgfSk7XG4gIH1cbn0iXX0=