import * as cdk from 'aws-cdk-lib';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as apigateway from 'aws-cdk-lib/aws-apigatewayv2';
import * as integrations from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as logs from 'aws-cdk-lib/aws-logs';
import { Construct } from 'constructs';
import { DatabaseStack } from './database-stack';
import { EnvironmentConfig, getLambdaFunctionName } from '../config/environment';

export interface ApiStackProps extends cdk.StackProps {
  environment: string;
  config: EnvironmentConfig;
  databaseStack: DatabaseStack;
}

export class ApiStack extends cdk.Stack {
  public readonly httpApi: apigateway.HttpApi;
  public readonly websocketApi: apigateway.WebSocketApi;
  public readonly lambdaRole: iam.Role;
  
  // Lambda functions
  public readonly doctorBasicInfoFunction: lambda.Function;
  public readonly doctorProfileFunction: lambda.Function;
  public readonly consultationServicesFunction: lambda.Function;
  public readonly doctorAvailabilityFunction: lambda.Function;
  public readonly doctorAggregationFunction: lambda.Function;
  public readonly patientsFunction: lambda.Function;
  public readonly appointmentsFunction: lambda.Function;
  public readonly chatbotFunction: lambda.Function;
  public readonly websocketChatbotFunction: lambda.Function;
  public readonly doctorsFunction: lambda.Function; // Legacy

  constructor(scope: Construct, id: string, props: ApiStackProps) {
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
    this.doctorBasicInfoFunction = this.createLambdaFunction(
      'DoctorBasicInfoFunction',
      'doctor-basic-info',
      environment,
      config,
      {
        ...commonEnvironment,
        SERVICE_NAME: 'therapist-profile',
      }
    );

    this.doctorProfileFunction = this.createLambdaFunction(
      'DoctorProfileFunction',
      'doctor-profile',
      environment,
      config,
      {
        ...commonEnvironment,
        SERVICE_NAME: 'therapist-extended-profile',
      }
    );

    this.consultationServicesFunction = this.createLambdaFunction(
      'ConsultationServicesFunction',
      'consultation-services',
      environment,
      config,
      {
        ...commonEnvironment,
        SERVICE_NAME: 'therapist-services',
      }
    );

    this.doctorAvailabilityFunction = this.createLambdaFunction(
      'DoctorAvailabilityFunction',
      'doctor-availability',
      environment,
      config,
      {
        ...commonEnvironment,
        SERVICE_NAME: 'therapist-availability',
      }
    );

    this.doctorAggregationFunction = this.createLambdaFunction(
      'DoctorAggregationFunction',
      'doctor-aggregation',
      environment,
      config,
      {
        ...commonEnvironment,
        SERVICE_NAME: 'doctor-aggregation',
        CACHE_TTL: '300000',
        CACHE_MAX_ENTRIES: '1000',
      },
      1024 // Higher memory for aggregation
    );

    this.patientsFunction = this.createLambdaFunction(
      'PatientsFunction',
      'patients',
      environment,
      config,
      {
        ...commonEnvironment,
        SERVICE_NAME: 'patients',
      }
    );

    this.appointmentsFunction = this.createLambdaFunction(
      'AppointmentsFunction',
      'appointments',
      environment,
      config,
      {
        ...commonEnvironment,
        SERVICE_NAME: 'appointments',
      }
    );

    this.chatbotFunction = this.createLambdaFunction(
      'ChatbotFunction',
      'chatbot',
      environment,
      config,
      {
        ...commonEnvironment,
        SERVICE_NAME: 'chatbot',
        OPENAI_API_KEY: 'your-openai-api-key-here',
        OPENAI_MODEL: 'gpt-3.5-turbo',
        MAX_TOKENS: '1000',
        TEMPERATURE: '0.7',
      }
    );

    // Legacy doctors function
    this.doctorsFunction = this.createLambdaFunction(
      'DoctorsFunction',
      'doctors',
      environment,
      config,
      {
        ...commonEnvironment,
        SERVICE_NAME: 'doctors',
      }
    );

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
      functionName: getLambdaFunctionName('chatbot-websocket', environment),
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

  private createLambdaFunction(
    constructId: string,
    serviceName: string,
    environment: string,
    config: EnvironmentConfig,
    environmentVars: Record<string, string>,
    memorySize?: number
  ): lambda.Function {
    // Create log group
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
      environment: environmentVars,
      tracing: config.lambda.enableXRay ? lambda.Tracing.ACTIVE : lambda.Tracing.DISABLED,
    });
  }

  private addHttpApiRoutes(): void {
    // Create integrations
    const doctorBasicInfoIntegration = new integrations.HttpLambdaIntegration(
      'DoctorBasicInfoIntegration',
      this.doctorBasicInfoFunction
    );

    const doctorProfileIntegration = new integrations.HttpLambdaIntegration(
      'DoctorProfileIntegration',
      this.doctorProfileFunction
    );

    const consultationServicesIntegration = new integrations.HttpLambdaIntegration(
      'ConsultationServicesIntegration',
      this.consultationServicesFunction
    );

    const doctorAvailabilityIntegration = new integrations.HttpLambdaIntegration(
      'DoctorAvailabilityIntegration',
      this.doctorAvailabilityFunction
    );

    const doctorAggregationIntegration = new integrations.HttpLambdaIntegration(
      'DoctorAggregationIntegration',
      this.doctorAggregationFunction
    );

    const patientsIntegration = new integrations.HttpLambdaIntegration(
      'PatientsIntegration',
      this.patientsFunction
    );

    const appointmentsIntegration = new integrations.HttpLambdaIntegration(
      'AppointmentsIntegration',
      this.appointmentsFunction
    );

    const chatbotIntegration = new integrations.HttpLambdaIntegration(
      'ChatbotIntegration',
      this.chatbotFunction
    );

    const doctorsIntegration = new integrations.HttpLambdaIntegration(
      'DoctorsIntegration',
      this.doctorsFunction
    );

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