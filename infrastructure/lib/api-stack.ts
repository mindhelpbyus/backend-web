import * as cdk from 'aws-cdk-lib';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as apigateway from 'aws-cdk-lib/aws-apigatewayv2';
import * as integrations from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager';
import * as triggers from 'aws-cdk-lib/triggers';
import * as ssm from 'aws-cdk-lib/aws-ssm';
import * as acm from 'aws-cdk-lib/aws-certificatemanager';
import * as route53 from 'aws-cdk-lib/aws-route53';
import * as route53targets from 'aws-cdk-lib/aws-route53-targets';
import { Construct } from 'constructs';
import * as authorizers from 'aws-cdk-lib/aws-apigatewayv2-authorizers';
import { DatabaseStack } from './database-stack';
import { PrismaLayerStack } from './prisma-layer-stack';
import { AuthStack } from './auth-stack';
import { EnvironmentConfig, getLambdaFunctionName, PRISMA_LAYER_ENGINE_PATH } from '../config/environment';

export interface ApiStackProps extends cdk.StackProps {
  environment: string;
  config: EnvironmentConfig;
  databaseStack: DatabaseStack;
  /** PrismaLayerStack provides the CDK-managed layer — replaces hardcoded ARN */
  prismaLayerStack: PrismaLayerStack;
  /** AuthStack provides the Cognito User Pool for JWT authorizer */
  authStack: AuthStack;
  // Note: hostedZone is resolved internally from config.domain.hostedZoneId via
  // HostedZone.fromHostedZoneAttributes() — no cross-stack prop needed, which
  // prevents Fn::ImportValue CFN export locks during concurrent stack updates.
}

/**
 * API Stack — defines all Lambda functions and API Gateway routes.
 *
 * Lambda function names are aligned to the actual directories under
 * src/lambdas/ so that CodeUri paths resolve correctly:
 *   clients, therapists, therapist-profile, therapist-availability,
 *   therapist-search, therapist-aggregation,
 *   appointments, clinical-notes
 */
export class ApiStack extends cdk.Stack {
  public readonly httpApi: apigateway.HttpApi;
  public readonly lambdaRole: iam.Role;

  // Lambda functions — names match src/lambdas/ directories
  public readonly clientsFunction: lambda.Function;
  public readonly therapistsFunction: lambda.Function;
  public readonly therapistProfileFunction: lambda.Function;
  public readonly therapistAvailabilityFunction: lambda.Function;
  public readonly therapistSearchFunction: lambda.Function;
  public readonly therapistAggregationFunction: lambda.Function;

  public readonly appointmentsFunction: lambda.Function;
  public readonly clinicalNotesFunction: lambda.Function;
  public readonly journalFunction: lambda.Function;
  public readonly dailyMoodFunction: lambda.Function;
  public readonly notificationsFunction: lambda.Function;
  public readonly homeworkFunction: lambda.Function;
  public readonly intakeFormsFunction: lambda.Function;
  public readonly fileUploadFunction: lambda.Function;
  public readonly dbMigratorFunction: lambda.Function;

  constructor(scope: Construct, id: string, props: ApiStackProps) {
    super(scope, id, props);

    const { environment, config, databaseStack, prismaLayerStack, authStack } = props;

    // -------------------------------------------------------
    // JWT Secret — CDK-managed so it exists on first deployment
    // to a new account (no manual setup-secrets.sh step needed).
    // Uses generateSecretString to auto-create a random value.
    // -------------------------------------------------------
    const jwtSecret = new secretsmanager.Secret(this, 'JwtSecret', {
      secretName: config.secrets.jwtSecretName,
      description: `JWT signing secret for ${environment} environment`,
      generateSecretString: {
        excludePunctuation: false,
        passwordLength: 64,
      },
    });

    // -------------------------------------------------------
    // Third-party API keys secret — CDK creates the secret;
    // real values must be populated after first deployment via
    // AWS Console or setup-secrets.sh.
    //
    // Fields: razorpayKeyId, razorpayKeySecret, twilioAccountSid,
    //         twilioAuthToken, sendgridApiKey
    // -------------------------------------------------------
    const thirdPartySecret = new secretsmanager.Secret(this, 'ThirdPartyApiKeysSecret', {
      secretName: `telehealth/${environment}/api-keys/third-party`,
      description: 'Third-party API keys (Razorpay, Twilio, SendGrid)',
      generateSecretString: {
        secretStringTemplate: JSON.stringify({
          razorpayKeyId: '', razorpayKeySecret: '', razorpayAccountNumber: '',
          twilioAccountSid: '', twilioAuthToken: '',
          sendgridApiKey: '',
        }),
        generateStringKey: '_placeholder',
      },
    });

    // -------------------------------------------------------
    // Lambda Execution Role
    // -------------------------------------------------------
    this.lambdaRole = new iam.Role(this, 'LambdaExecutionRole', {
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
        thirdPartySecret.secretArn,
      ],
    }));

    // SES Send Email access for Notifications Lambda
    this.lambdaRole.addToPolicy(new iam.PolicyStatement({
      sid: 'SESAccess',
      effect: iam.Effect.ALLOW,
      actions: [
        'ses:SendEmail',
        'ses:SendRawEmail',
      ],
      resources: ['*'],
    }));

    // S3 access for file-upload Lambda (pre-signed URLs and object deletion)
    this.lambdaRole.addToPolicy(new iam.PolicyStatement({
      sid: 'S3FileUploadAccess',
      effect: iam.Effect.ALLOW,
      actions: [
        's3:GetObject',
        's3:PutObject',
        's3:DeleteObject',
      ],
      resources: config.s3BucketArn
        ? [`${config.s3BucketArn}/*`]
        : ['*'],
    }));

    // -------------------------------------------------------
    // Prisma engine Lambda Layer
    // Read the layer true ARN from SSM Parameter Store dynamically
    // at deployment time. This permanently avoids `UPDATE_ROLLBACK_COMPLETE` 
    // CloudFormation stack export-lock issues when layers are upgraded.
    // -------------------------------------------------------
    const prismaLayerArn = ssm.StringParameter.valueForStringParameter(
      this, 
      `/telehealth/${environment}/prisma-layer-arn`
    );
    const prismaLayer = lambda.LayerVersion.fromLayerVersionArn(
      this, 
      'PrismaEngineLayerImport', 
      prismaLayerArn
    );

    // -------------------------------------------------------
    // Common Lambda environment variables
    // -------------------------------------------------------
    // Build DATABASE_URL using a CloudFormation dynamic reference for the password.
    // {{resolve:secretsmanager:...}} is resolved by CloudFormation at deploy time and
    // injected as a plain string into the Lambda env var — Prisma reads it correctly.
    // This avoids unsafeUnwrap() which embeds a broken CFn token at synth time.
    const dbPassword = `{{resolve:secretsmanager:${databaseStack.dbCredentials.secretArn}:SecretString:password}}`;
    const dbHost = databaseStack.rdsInstance.dbInstanceEndpointAddress;

    // Phase 2.1: dev/staging go direct to RDS (no proxy).
    // connection_limit=1  → each Lambda instance holds at most 1 DB connection.
    //                        Safe up to ~150 concurrent Lambdas on t3.small.
    // pool_timeout=10     → fail fast if no connection available within 10s
    //                        (avoids Lambda timeouts stacking behind a slow connection).
    // Prod connects to RDS Proxy which manages its own pool — no limits needed.
    const connectionParams = environment !== 'prod'
      ? '?sslmode=require&connection_limit=1&pool_timeout=10'
      : '?sslmode=require';
    const databaseUrl = `postgresql://postgres:${dbPassword}@${dbHost}:5432/telehealth_db${connectionParams}`;


    const commonEnvironment: Record<string, string> = {
      NODE_ENV: config.nodeEnv,
      REGION: this.region,
      LOG_LEVEL: environment === 'prod' ? 'info' : 'debug',
      // DATABASE_URL is resolved by CloudFormation at deploy time via dynamic reference.
      // The Lambda receives a fully-formed connection string with the real password.
      DATABASE_URL: databaseUrl,
      DB_SECRET_ARN: databaseStack.dbCredentials.secretArn,
      // Prisma engine binary path — in Lambda layer at /opt/nodejs/
      PRISMA_QUERY_ENGINE_LIBRARY: PRISMA_LAYER_ENGINE_PATH,
      // Security
      JWT_SECRET_ARN: jwtSecret.secretArn,
      NODE_TLS_REJECT_UNAUTHORIZED: '0',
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
      vpcConfig, prismaLayer,
    );

    this.therapistsFunction = this.createLambdaFunction(
      'TherapistsFunction', 'therapists', environment, config,
      { ...commonEnvironment, SERVICE_NAME: 'therapists' },
      vpcConfig, prismaLayer,
    );

    this.therapistProfileFunction = this.createLambdaFunction(
      'TherapistProfileFunction', 'therapist-profile', environment, config,
      {
        ...commonEnvironment,
        SERVICE_NAME: 'therapist-profile',
        THIRD_PARTY_SECRET_NAME: thirdPartySecret.secretName,
        RAZORPAY_KEY_ID: `{{resolve:secretsmanager:${thirdPartySecret.secretArn}:SecretString:razorpayKeyId}}`,
        RAZORPAY_KEY_SECRET: `{{resolve:secretsmanager:${thirdPartySecret.secretArn}:SecretString:razorpayKeySecret}}`,
        RAZORPAY_ACCOUNT_NUMBER: `{{resolve:secretsmanager:${thirdPartySecret.secretArn}:SecretString:razorpayAccountNumber}}`,
      },
      vpcConfig, prismaLayer,
    );

    this.therapistAvailabilityFunction = this.createLambdaFunction(
      'TherapistAvailabilityFunction', 'therapist-availability', environment, config,
      { ...commonEnvironment, SERVICE_NAME: 'therapist-availability' },
      vpcConfig, prismaLayer,
    );

    this.therapistSearchFunction = this.createLambdaFunction(
      'TherapistSearchFunction', 'therapist-search', environment, config,
      { ...commonEnvironment, SERVICE_NAME: 'therapist-search' },
      vpcConfig, prismaLayer,
    );

    this.therapistAggregationFunction = this.createLambdaFunction(
      'TherapistAggregationFunction', 'therapist-aggregation', environment, config,
      {
        ...commonEnvironment,
        SERVICE_NAME: 'therapist-aggregation',
        CACHE_TTL: '300000',
        CACHE_MAX_ENTRIES: '1000',
      },
      vpcConfig, prismaLayer,
      // Phase 1: reduced from 1024 → 512MB. Aggregation is more CPU-intensive
      // than CRUD Lambdas but 512MB is sufficient for concurrent DB queries.
      512,
    );

    this.appointmentsFunction = this.createLambdaFunction(
      'AppointmentsFunction', 'appointments', environment, config,
      {
        ...commonEnvironment,
        SERVICE_NAME: 'appointments',
        THIRD_PARTY_SECRET_NAME: thirdPartySecret.secretName,
        RAZORPAY_KEY_ID: `{{resolve:secretsmanager:${thirdPartySecret.secretArn}:SecretString:razorpayKeyId}}`,
        RAZORPAY_KEY_SECRET: `{{resolve:secretsmanager:${thirdPartySecret.secretArn}:SecretString:razorpayKeySecret}}`,
      },
      vpcConfig, prismaLayer,
    );

    this.clinicalNotesFunction = this.createLambdaFunction(
      'ClinicalNotesFunction', 'clinical-notes', environment, config,
      { ...commonEnvironment, SERVICE_NAME: 'clinical-notes' },
      vpcConfig, prismaLayer,
    );

    this.journalFunction = this.createLambdaFunction(
      'JournalFunction', 'journal', environment, config,
      { ...commonEnvironment, SERVICE_NAME: 'journal' },
      vpcConfig, prismaLayer,
    );

    this.dailyMoodFunction = this.createLambdaFunction(
      'DailyMoodFunction', 'daily-mood', environment, config,
      { ...commonEnvironment, SERVICE_NAME: 'daily-mood' },
      vpcConfig, prismaLayer,
    );

    this.notificationsFunction = this.createLambdaFunction(
      'NotificationsFunction', 'notifications', environment, config,
      {
        ...commonEnvironment,
        SERVICE_NAME: 'notifications',
        SES_REGION: config.ses.region,
        SES_FROM_EMAIL: config.ses.fromEmail,
        SES_FROM_NAME: config.ses.fromName,
        WHATSAPP_PHONE_NUMBER_ID: '',
        WHATSAPP_ACCESS_TOKEN: ''
      },
      vpcConfig, prismaLayer,
    );

    this.homeworkFunction = this.createLambdaFunction(
      'HomeworkFunction', 'homework', environment, config,
      { ...commonEnvironment, SERVICE_NAME: 'homework' },
      vpcConfig, prismaLayer,
    );

    this.intakeFormsFunction = this.createLambdaFunction(
      'IntakeFormsFunction', 'intake-forms', environment, config,
      { ...commonEnvironment, SERVICE_NAME: 'intake-forms' },
      vpcConfig, prismaLayer,
    );

    this.fileUploadFunction = this.createLambdaFunction(
      'FileUploadFunction', 'file-upload', environment, config,
      { ...commonEnvironment, SERVICE_NAME: 'file-upload', S3_BUCKET_NAME: config.s3BucketName || '' },
      vpcConfig, prismaLayer,
    );

    this.dbMigratorFunction = this.createLambdaFunction(
      'DbMigratorFunction', 'db-migrator', environment, config,
      { ...commonEnvironment, SERVICE_NAME: 'db-migrator' },
      vpcConfig, prismaLayer,
    );

    new triggers.Trigger(this, 'DbMigratorTrigger', {
      handler: this.dbMigratorFunction,
      invocationType: triggers.InvocationType.EVENT,
      executeOnHandlerChange: true,
    });

    // -------------------------------------------------------
    // Cognito JWT Authorizer
    // Validates Bearer tokens issued by the Cognito User Pool.
    // Attach this to individual routes that require authentication.
    // -------------------------------------------------------
    const cognitoAuthorizer = new authorizers.HttpJwtAuthorizer(
      'CognitoJwtAuthorizer',
      `https://cognito-idp.${this.region}.amazonaws.com/${authStack.userPoolId}`,
      {
        jwtAudience: [authStack.appClientId],
        authorizerName: `${environment}-cognito-authorizer`,
        identitySource: ['$request.header.Authorization'],
      },
    );

    // -------------------------------------------------------
    // HTTP API Gateway
    // -------------------------------------------------------
    this.httpApi = new apigateway.HttpApi(this, 'TelehealthHttpApi', {
      apiName: `telehealth-api-${environment}`,
      description: `Telehealth HTTP API - ${environment.toUpperCase()}`,
      // createDefaultStage: false — we create $default explicitly below so the
      // URL has NO stage prefix (e.g. https://{id}.execute-api.region.amazonaws.com/route)
      // instead of https://{id}.execute-api.region.amazonaws.com/dev/route.
      // Both Flutter apps expect no stage prefix in the URL path.
      createDefaultStage: false,
      corsPreflight: {
        allowOrigins: config.security.corsOrigins,
        allowMethods: [
          apigateway.CorsHttpMethod.GET,
          apigateway.CorsHttpMethod.POST,
          apigateway.CorsHttpMethod.PUT,
          apigateway.CorsHttpMethod.DELETE,
          apigateway.CorsHttpMethod.OPTIONS,
          apigateway.CorsHttpMethod.PATCH,
        ],
        allowHeaders: ['Content-Type', 'Authorization', 'X-Request-ID', 'X-Api-Key'],
        allowCredentials: false,
        maxAge: cdk.Duration.days(1),
      },
    });

    // Add routes
    this.addHttpApiRoutes(cognitoAuthorizer);

    // $default stage — URLs are clean with no path prefix, e.g.:
    //   https://{api-id}.execute-api.us-east-1.amazonaws.com/therapists   ✅
    // instead of:
    //   https://{api-id}.execute-api.us-east-1.amazonaws.com/dev/therapists  ❌
    const defaultStage = new apigateway.HttpStage(this, 'DefaultStage', {
      httpApi: this.httpApi,
      stageName: '$default',
      autoDeploy: true,
    });

    // -------------------------------------------------------
    // -------------------------------------------------------
    // Custom Domain (optional — only when config.domain is set)
    //
    // When enabled, the API is reachable at a stable URL such as:
    //   https://api-dev.bedrockhealthsolutions.com  (dev)
    //   https://api-staging.bedrockhealthsolutions.com  (staging)
    //   https://api.bedrockhealthsolutions.com  (prod)
    //
    // This URL never changes across account migrations — use it in Flutter apps
    // instead of the raw execute-api URL which changes with every new deployment.
    //
    // Configure in environment.ts:
    //   domain: { hostedZoneDomain: 'bedrockhealthsolutions.com', hostedZoneId: 'Z...', apiSubdomain: 'api-dev' }
    // -------------------------------------------------------
    // Resolve hosted zone from config — no cross-stack prop to avoid Fn::ImportValue locks
    const resolvedHostedZone: route53.IHostedZone | undefined =
      (config.domain?.hostedZoneId && config.domain?.hostedZoneDomain
        ? route53.HostedZone.fromHostedZoneAttributes(this, 'ImportedHostedZone', {
            hostedZoneId: config.domain.hostedZoneId,
            zoneName: config.domain.hostedZoneDomain,
          })
        : undefined);

    if (config.domain?.hostedZoneDomain && config.domain?.apiSubdomain && resolvedHostedZone) {
      const apiDomain = `${config.domain.apiSubdomain}.${config.domain.hostedZoneDomain}`;

      // ACM certificate — DNS-validated automatically via the Hosted Zone
      const certificate = new acm.Certificate(this, 'ApiCertificate', {
        domainName: apiDomain,
        validation: acm.CertificateValidation.fromDns(resolvedHostedZone),
      });

      // Custom domain name attached to the HTTP API
      const customDomain = new apigateway.DomainName(this, 'ApiCustomDomain', {
        domainName: apiDomain,
        certificate,
      });

      // Map $default stage to the custom domain (no base path = clean URLs)
      new apigateway.ApiMapping(this, 'ApiMapping', {
        api: this.httpApi,
        domainName: customDomain,
        stage: defaultStage,
      });

      // Route 53 A-record: api-dev.bedrockhealthsolutions.com → API Gateway regional endpoint
      new route53.ARecord(this, 'ApiAliasRecord', {
        zone: resolvedHostedZone,
        recordName: config.domain.apiSubdomain,
        target: route53.RecordTarget.fromAlias(
          new route53targets.ApiGatewayv2DomainProperties(
            customDomain.regionalDomainName,
            customDomain.regionalHostedZoneId,
          ),
        ),
      });

      // Output the stable custom domain URL — use this in Flutter apps
      new cdk.CfnOutput(this, 'ApiCustomDomainUrl', {
        value: `https://${apiDomain}`,
        description: `Stable API URL — use this in Flutter apps (never changes across deployments)`,
        exportName: `${environment}-api-custom-domain-url`,
      });
    }

    // -------------------------------------------------------
    // Outputs
    // -------------------------------------------------------
    new cdk.CfnOutput(this, 'HttpApiUrl', {
      value: defaultStage.url,
      description: 'Raw execute-api URL (changes per deployment) — prefer ApiCustomDomainUrl',
      exportName: `${environment}-http-api-url`,
    });

    new cdk.CfnOutput(this, 'HttpApiId', {
      value: this.httpApi.httpApiId,
      exportName: `${environment}-http-api-id`,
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
    prismaLayer: lambda.ILayerVersion,
    memorySize?: number,
  ): lambda.Function {
    const logGroup = new logs.LogGroup(this, `${constructId}LogGroup`, {
      logGroupName: `/aws/lambda/${getLambdaFunctionName(serviceName, environment)}`,
      retention: config.lambda.logRetention,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    });

    return new lambda.Function(this, constructId, {
      functionName: getLambdaFunctionName(serviceName, environment),
      runtime: lambda.Runtime.NODEJS_20_X,
      handler: 'handler.handler',
      code: lambda.Code.fromAsset(`../src/lambdas/${serviceName}/dist`),
      role: this.lambdaRole,
      timeout: cdk.Duration.seconds(config.lambda.timeout),
      // Phase 1: right-sized to 256MB — all API Lambdas are I/O-bound via Prisma+RDS.
      // Callers that need more (e.g. therapist-aggregation) pass an explicit memorySize.
      memorySize: memorySize || config.lambda.memorySize,
      logGroup,
      layers: [prismaLayer],
      ...vpcConfig,
      environment: environmentVars,
      tracing: config.lambda.enableXRay ? lambda.Tracing.ACTIVE : lambda.Tracing.DISABLED,
    });
  }

  // -------------------------------------------------------
  // HTTP API Routes — aligned to SAM template.yaml paths
  // -------------------------------------------------------
  private addHttpApiRoutes(cognitoAuthorizer: authorizers.HttpJwtAuthorizer): void {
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
    const appointmentsIntegration = new integrations.HttpLambdaIntegration(
      'AppointmentsIntegration', this.appointmentsFunction
    );
    const clinicalNotesIntegration = new integrations.HttpLambdaIntegration(
      'ClinicalNotesIntegration', this.clinicalNotesFunction
    );
    const journalIntegration = new integrations.HttpLambdaIntegration(
      'JournalIntegration', this.journalFunction
    );
    const dailyMoodIntegration = new integrations.HttpLambdaIntegration(
      'DailyMoodIntegration', this.dailyMoodFunction
    );
    const notificationsIntegration = new integrations.HttpLambdaIntegration(
      'NotificationsIntegration', this.notificationsFunction
    );
    const homeworkIntegration = new integrations.HttpLambdaIntegration(
      'HomeworkIntegration', this.homeworkFunction
    );
    const intakeFormsIntegration = new integrations.HttpLambdaIntegration(
      'IntakeFormsIntegration', this.intakeFormsFunction
    );
    // --- File Upload ---
    const fileUploadIntegration = new integrations.HttpLambdaIntegration(
      'FileUploadIntegration', this.fileUploadFunction
    );
    // --- Clients ---
    this.httpApi.addRoutes({
      path: '/clients',
      methods: [apigateway.HttpMethod.GET, apigateway.HttpMethod.POST],
      integration: clientsIntegration,
    });
    this.httpApi.addRoutes({
      path: '/clients/by-cognito-id/{cognitoId}',
      methods: [apigateway.HttpMethod.GET],
      integration: clientsIntegration,
    });
    this.httpApi.addRoutes({
      path: '/clients/{clientId}',
      methods: [apigateway.HttpMethod.GET, apigateway.HttpMethod.PUT, apigateway.HttpMethod.DELETE],
      integration: clientsIntegration,
    });
    this.httpApi.addRoutes({
      path: '/therapist/{therapistId}/clients',
      methods: [apigateway.HttpMethod.GET],
      integration: clientsIntegration,
    });
    this.httpApi.addRoutes({
      path: '/clients/{clientId}/therapist',
      methods: [apigateway.HttpMethod.GET],
      integration: clientsIntegration,
    });

    // --- Therapists ---
    this.httpApi.addRoutes({
      path: '/therapists',
      methods: [apigateway.HttpMethod.GET, apigateway.HttpMethod.POST],
      integration: therapistsIntegration,
    });
    this.httpApi.addRoutes({
      path: '/therapists/me',
      methods: [apigateway.HttpMethod.GET],
      integration: therapistsIntegration,
    });
    this.httpApi.addRoutes({
      path: '/therapists/{therapistId}',
      methods: [apigateway.HttpMethod.GET, apigateway.HttpMethod.PUT, apigateway.HttpMethod.DELETE],
      integration: therapistsIntegration,
    });

    // --- Therapist Profile ---
    // NOTE: Although a separate therapist-profile Lambda exists, the SAM template.yaml
    // and the actual TherapistsFunction handler both handle these routes.
    // Routes are intentionally sent to therapistsIntegration to match the live behaviour.
    // If the profile Lambda has its own handler, switch this to therapistProfileIntegration.
    this.httpApi.addRoutes({
      path: '/therapists/{therapistId}/profile',
      methods: [apigateway.HttpMethod.GET, apigateway.HttpMethod.POST, apigateway.HttpMethod.PUT],
      integration: therapistsIntegration,
    });
    
    this.httpApi.addRoutes({
      path: '/therapists/{therapistId}/profile/reviews',
      methods: [apigateway.HttpMethod.GET, apigateway.HttpMethod.POST],
      integration: therapistProfileIntegration,
    });
    
    this.httpApi.addRoutes({
      path: '/therapists/{therapistId}/profile/reviews/{reviewId}',
      methods: [apigateway.HttpMethod.PUT, apigateway.HttpMethod.DELETE],
      integration: therapistProfileIntegration,
    });

    // --- Therapist Bank Details (RazorpayX payout setup) ---
    this.httpApi.addRoutes({
      path: '/therapists/{therapistId}/bank-details',
      methods: [
        apigateway.HttpMethod.GET,
        apigateway.HttpMethod.POST,
        apigateway.HttpMethod.PUT,
        apigateway.HttpMethod.DELETE,
      ],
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
    // NOTE: /generate-slots removed — use GET /therapists/availability/{id}/slots?date=&endDate= instead

    // --- Therapist Leave Management ---
    this.httpApi.addRoutes({
      path: '/therapists/availability/{therapistId}/leave',
      methods: [apigateway.HttpMethod.GET, apigateway.HttpMethod.POST],
      integration: therapistAvailabilityIntegration,
    });
    this.httpApi.addRoutes({
      path: '/therapists/availability/{therapistId}/leave/{leaveId}',
      methods: [apigateway.HttpMethod.DELETE],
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
      path: '/appointments/therapist/{therapistId}',
      methods: [apigateway.HttpMethod.GET],
      integration: appointmentsIntegration,
    });
    this.httpApi.addRoutes({
      path: '/appointments/client',
      methods: [apigateway.HttpMethod.GET],
      integration: appointmentsIntegration,
    });
    this.httpApi.addRoutes({
      path: '/appointments/client/{clientId}',
      methods: [apigateway.HttpMethod.GET],
      integration: appointmentsIntegration,
    });
    this.httpApi.addRoutes({
      path: '/appointments/order',
      methods: [apigateway.HttpMethod.POST],
      integration: appointmentsIntegration,
    });
    this.httpApi.addRoutes({
      path: '/appointments/payment/confirm',
      methods: [apigateway.HttpMethod.POST],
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

    // --- Journal ---
    this.httpApi.addRoutes({
      path: '/journal/entries',
      methods: [apigateway.HttpMethod.GET, apigateway.HttpMethod.POST],
      integration: journalIntegration,
    });
    this.httpApi.addRoutes({
      path: '/journal/entries/{entryId}',
      methods: [apigateway.HttpMethod.GET, apigateway.HttpMethod.PUT, apigateway.HttpMethod.DELETE],
      integration: journalIntegration,
    });
    this.httpApi.addRoutes({
      path: '/journal/tags',
      methods: [apigateway.HttpMethod.GET],
      integration: journalIntegration,
    });

    // --- Daily Mood ---
    // Handler supports POST /moods (create) and GET /moods (list with filters)
    this.httpApi.addRoutes({
      path: '/moods',
      methods: [apigateway.HttpMethod.GET, apigateway.HttpMethod.POST],
      integration: dailyMoodIntegration,
    });
    this.httpApi.addRoutes({
      path: '/moods/{moodId}',
      methods: [apigateway.HttpMethod.GET, apigateway.HttpMethod.PUT, apigateway.HttpMethod.DELETE],
      integration: dailyMoodIntegration,
    });

    // --- Notifications ---
    this.httpApi.addRoutes({
      path: '/notifications/send',
      methods: [apigateway.HttpMethod.POST],
      integration: notificationsIntegration,
    });
    this.httpApi.addRoutes({
      path: '/notifications/send-multi',
      methods: [apigateway.HttpMethod.POST],
      integration: notificationsIntegration,
    });
    this.httpApi.addRoutes({
      path: '/notifications/templates',
      methods: [apigateway.HttpMethod.GET, apigateway.HttpMethod.POST],
      integration: notificationsIntegration,
    });
    this.httpApi.addRoutes({
      path: '/notifications/templates/{templateId}',
      methods: [apigateway.HttpMethod.PUT, apigateway.HttpMethod.DELETE],
      integration: notificationsIntegration,
    });
    this.httpApi.addRoutes({
      path: '/notifications/logs',
      methods: [apigateway.HttpMethod.GET],
      integration: notificationsIntegration,
    });
    this.httpApi.addRoutes({
      path: '/notifications/logs/{logId}',
      methods: [apigateway.HttpMethod.GET],
      integration: notificationsIntegration,
    });

    // --- Homework ---
    // Merged GET+POST into one addRoutes call to avoid duplicate route conflict
    this.httpApi.addRoutes({
      path: '/homework',
      methods: [apigateway.HttpMethod.GET, apigateway.HttpMethod.POST],
      integration: homeworkIntegration,
    });
    this.httpApi.addRoutes({
      path: '/homework/{id}',
      methods: [apigateway.HttpMethod.GET, apigateway.HttpMethod.PATCH, apigateway.HttpMethod.DELETE],
      integration: homeworkIntegration,
    });

    // --- Intake Forms ---
    // Merged GET+POST into one addRoutes call to avoid duplicate route conflict
    this.httpApi.addRoutes({
      path: '/intake-forms',
      methods: [apigateway.HttpMethod.GET, apigateway.HttpMethod.POST],
      integration: intakeFormsIntegration,
    });
    this.httpApi.addRoutes({
      path: '/intake-forms/{id}',
      methods: [apigateway.HttpMethod.GET, apigateway.HttpMethod.PUT, apigateway.HttpMethod.DELETE],
      integration: intakeFormsIntegration,
    });

    // --- File Upload ---
    this.httpApi.addRoutes({
      path: '/files',
      methods: [apigateway.HttpMethod.POST, apigateway.HttpMethod.GET],
      integration: fileUploadIntegration,
      authorizer: cognitoAuthorizer,
    });
    this.httpApi.addRoutes({
      path: '/files/{id}',
      methods: [apigateway.HttpMethod.GET, apigateway.HttpMethod.DELETE],
      integration: fileUploadIntegration,
      authorizer: cognitoAuthorizer,
    });

  }
}