import * as cdk from 'aws-cdk-lib';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as apigateway from 'aws-cdk-lib/aws-apigatewayv2';
import * as integrations from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager';
import { Construct } from 'constructs';
import { DatabaseStack } from './database-stack';
import { EnvironmentConfig, getLambdaFunctionName } from '../config/environment';

export interface ApiStackProps extends cdk.StackProps {
  environment: string;
  config: EnvironmentConfig;
  databaseStack: DatabaseStack;
}

/**
 * API Stack — defines all Lambda functions and API Gateway routes.
 *
 * Lambda function names are aligned to the actual directories under
 * src/lambdas/ so that CodeUri paths resolve correctly:
 *   clients, therapists, therapist-profile, therapist-availability,
 *   therapist-search, therapist-aggregation, consultation-services,
 *   appointments, clinical-notes, chatbot, chatbot-websocket
 */
export class ApiStack extends cdk.Stack {
  public readonly httpApi: apigateway.HttpApi;
  public readonly websocketApi: apigateway.WebSocketApi;
  public readonly lambdaRole: iam.Role;

  // Lambda functions — names match src/lambdas/ directories
  public readonly clientsFunction: lambda.Function;
  public readonly therapistsFunction: lambda.Function;
  public readonly therapistProfileFunction: lambda.Function;
  public readonly therapistAvailabilityFunction: lambda.Function;
  public readonly therapistSearchFunction: lambda.Function;
  public readonly therapistAggregationFunction: lambda.Function;
  public readonly consultationServicesFunction: lambda.Function;
  public readonly appointmentsFunction: lambda.Function;
  public readonly clinicalNotesFunction: lambda.Function;
  public readonly chatbotFunction: lambda.Function;
  public readonly websocketChatbotFunction: lambda.Function;

  constructor(scope: Construct, id: string, props: ApiStackProps) {
    super(scope, id, props);

    const { environment, config, databaseStack } = props;

    // -------------------------------------------------------
    // Secrets references (read-only — created by setup-secrets.sh)
    // -------------------------------------------------------
    const jwtSecret = secretsmanager.Secret.fromSecretNameV2(
      this, 'JwtSecret', config.secrets.jwtSecretName
    );
    const openaiSecret = secretsmanager.Secret.fromSecretNameV2(
      this, 'OpenaiSecret', config.secrets.openaiKeySecretName
    );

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
    const commonEnvironment: Record<string, string> = {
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
    this.clientsFunction = this.createLambdaFunction(
      'ClientsFunction', 'clients', environment, config,
      { ...commonEnvironment, SERVICE_NAME: 'clients' },
      vpcConfig,
    );

    this.therapistsFunction = this.createLambdaFunction(
      'TherapistsFunction', 'therapists', environment, config,
      { ...commonEnvironment, SERVICE_NAME: 'therapists' },
      vpcConfig,
    );

    this.therapistProfileFunction = this.createLambdaFunction(
      'TherapistProfileFunction', 'therapist-profile', environment, config,
      { ...commonEnvironment, SERVICE_NAME: 'therapist-profile' },
      vpcConfig,
    );

    this.therapistAvailabilityFunction = this.createLambdaFunction(
      'TherapistAvailabilityFunction', 'therapist-availability', environment, config,
      { ...commonEnvironment, SERVICE_NAME: 'therapist-availability' },
      vpcConfig,
    );

    this.therapistSearchFunction = this.createLambdaFunction(
      'TherapistSearchFunction', 'therapist-search', environment, config,
      { ...commonEnvironment, SERVICE_NAME: 'therapist-search' },
      vpcConfig,
    );

    this.therapistAggregationFunction = this.createLambdaFunction(
      'TherapistAggregationFunction', 'therapist-aggregation', environment, config,
      {
        ...commonEnvironment,
        SERVICE_NAME: 'therapist-aggregation',
        CACHE_TTL: '300000',
        CACHE_MAX_ENTRIES: '1000',
      },
      vpcConfig,
      1024, // Higher memory for aggregation queries
    );

    this.consultationServicesFunction = this.createLambdaFunction(
      'ConsultationServicesFunction', 'consultation-services', environment, config,
      { ...commonEnvironment, SERVICE_NAME: 'consultation-services' },
      vpcConfig,
    );

    this.appointmentsFunction = this.createLambdaFunction(
      'AppointmentsFunction', 'appointments', environment, config,
      { ...commonEnvironment, SERVICE_NAME: 'appointments' },
      vpcConfig,
    );

    this.clinicalNotesFunction = this.createLambdaFunction(
      'ClinicalNotesFunction', 'clinical-notes', environment, config,
      { ...commonEnvironment, SERVICE_NAME: 'clinical-notes' },
      vpcConfig,
    );

    this.chatbotFunction = this.createLambdaFunction(
      'ChatbotFunction', 'chatbot', environment, config,
      {
        ...commonEnvironment,
        SERVICE_NAME: 'chatbot',
        OPENAI_SECRET_ARN: openaiSecret.secretArn,
        BEDROCK_MODEL_ID: 'amazon.nova-lite-v1:0',
        MAX_TOKENS: '1000',
        TEMPERATURE: '0.7',
      },
      vpcConfig,
    );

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
      functionName: getLambdaFunctionName('chatbot-websocket', environment),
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
      value: this.httpApi.url!,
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
  private createLambdaFunction(
    constructId: string,
    serviceName: string,
    environment: string,
    config: EnvironmentConfig,
    environmentVars: Record<string, string>,
    vpcConfig: {
      vpc: cdk.aws_ec2.IVpc;
      vpcSubnets: cdk.aws_ec2.SubnetSelection;
      securityGroups: cdk.aws_ec2.ISecurityGroup[];
    },
    memorySize?: number,
  ): lambda.Function {
    const logGroup = new logs.LogGroup(this, `${constructId}LogGroup`, {
      logGroupName: `/aws/lambda/${getLambdaFunctionName(serviceName, environment)}`,
      retention: config.lambda.logRetention,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    });

    return new lambda.Function(this, constructId, {
      functionName: getLambdaFunctionName(serviceName, environment),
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
  private addHttpApiRoutes(): void {
    // Create integrations
    const clientsIntegration = new integrations.HttpLambdaIntegration(
      'ClientsIntegration', this.clientsFunction
    );
    const therapistsIntegration = new integrations.HttpLambdaIntegration(
      'TherapistsIntegration', this.therapistsFunction
    );
    const therapistProfileIntegration = new integrations.HttpLambdaIntegration(
      'TherapistProfileIntegration', this.therapistProfileFunction
    );
    const therapistAvailabilityIntegration = new integrations.HttpLambdaIntegration(
      'TherapistAvailabilityIntegration', this.therapistAvailabilityFunction
    );
    const therapistSearchIntegration = new integrations.HttpLambdaIntegration(
      'TherapistSearchIntegration', this.therapistSearchFunction
    );
    const therapistAggregationIntegration = new integrations.HttpLambdaIntegration(
      'TherapistAggregationIntegration', this.therapistAggregationFunction
    );
    const consultationServicesIntegration = new integrations.HttpLambdaIntegration(
      'ConsultationServicesIntegration', this.consultationServicesFunction
    );
    const appointmentsIntegration = new integrations.HttpLambdaIntegration(
      'AppointmentsIntegration', this.appointmentsFunction
    );
    const clinicalNotesIntegration = new integrations.HttpLambdaIntegration(
      'ClinicalNotesIntegration', this.clinicalNotesFunction
    );
    const chatbotIntegration = new integrations.HttpLambdaIntegration(
      'ChatbotIntegration', this.chatbotFunction
    );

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
  private addWebSocketApiRoutes(): void {
    const websocketIntegration = new integrations.WebSocketLambdaIntegration(
      'WebSocketChatbotIntegration',
      this.websocketChatbotFunction
    );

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