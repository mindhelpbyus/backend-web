import * as cdk from 'aws-cdk-lib';
import * as cognito from 'aws-cdk-lib/aws-cognito';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as iam from 'aws-cdk-lib/aws-iam';
import { Construct } from 'constructs';
import { EnvironmentConfig } from '../config/environment';

export interface AuthStackProps extends cdk.StackProps {
  environment: string;
  config: EnvironmentConfig;
}

/**
 * AuthStack — Cognito User Pool + App Client + custom triggers.
 *
 * Fully manages the Cognito configuration through CDK so no User Pool
 * needs to be created manually when migrating to a new AWS account.
 *
 * Exports:
 *   - userPoolId / userPoolArn:  for API Gateway JWT authorizer
 *   - appClientId:               for mobile/web clients
 *   - userPoolEndpoint:          JWKS endpoint for token verification
 */
export class AuthStack extends cdk.Stack {
  public readonly userPool: cognito.UserPool;
  public readonly appClient: cognito.UserPoolClient;
  public readonly userPoolId: string;
  public readonly userPoolArn: string;
  public readonly appClientId: string;

  constructor(scope: Construct, id: string, props: AuthStackProps) {
    super(scope, id, props);

    const { environment, config } = props;
    const prefix = `telehealth-${environment}`;
    const isProd = environment === 'prod';
    const isNonDev = environment === 'staging' || isProd;

    // -------------------------------------------------------
    // Post-Confirmation Lambda Trigger
    // Called by Cognito after a user confirms their email.
    // Syncs the Cognito user into our RDS via the clients Lambda.
    // -------------------------------------------------------
    const postConfirmationLogGroup = new logs.LogGroup(
      this, 'PostConfirmationLogGroup',
      {
        logGroupName: `/aws/lambda/${prefix}-cognito-post-confirmation`,
        retention: config.lambda.logRetention,
        removalPolicy: cdk.RemovalPolicy.DESTROY,
      },
    );

    const postConfirmationRole = new iam.Role(this, 'PostConfirmationRole', {
      assumedBy: new iam.ServicePrincipal('lambda.amazonaws.com'),
      managedPolicies: [
        iam.ManagedPolicy.fromAwsManagedPolicyName('service-role/AWSLambdaBasicExecutionRole'),
      ],
    });

    const postConfirmationFn = new lambda.Function(this, 'PostConfirmationFunction', {
      functionName: `${prefix}-cognito-post-confirmation`,
      // Phase 1: upgraded to Node.js 20.x (aligns with API Lambdas)
      runtime: lambda.Runtime.NODEJS_20_X,
      handler: 'handler.handler',
      code: lambda.Code.fromAsset('../src/lambdas/cognito-post-confirmation/dist'),
      role: postConfirmationRole,
      timeout: cdk.Duration.seconds(30),
      memorySize: 256,
      architecture: lambda.Architecture.ARM_64,
      logGroup: postConfirmationLogGroup,
      environment: {
        ENVIRONMENT: environment,
        LOG_LEVEL: isProd ? 'info' : 'debug',
        REGION: this.region,
      },
      tracing: config.lambda.enableXRay ? lambda.Tracing.ACTIVE : lambda.Tracing.DISABLED,
    });

    // -------------------------------------------------------
    // Cognito User Pool
    // -------------------------------------------------------
    this.userPool = new cognito.UserPool(this, 'UserPool', {
      userPoolName: `${prefix}-user-pool`,

      // Sign-in options
      signInAliases: {
        email: true,
        username: false,
        phone: false,
      },
      signInCaseSensitive: false,

      // Auto-verification
      autoVerify: { email: true },

      // Self-registration
      selfSignUpEnabled: true,

      // Required attributes
      standardAttributes: {
        email: { required: true, mutable: true },
        givenName: { required: true, mutable: true },
        familyName: { required: true, mutable: true },
        phoneNumber: { required: false, mutable: true },
      },

      // Custom attributes for the app
      customAttributes: {
        role: new cognito.StringAttribute({ mutable: true }),
        therapistId: new cognito.StringAttribute({ mutable: true }),
        clientId: new cognito.StringAttribute({ mutable: true }),
      },

      // Password policy
      passwordPolicy: {
        minLength: 8,
        requireLowercase: true,
        requireUppercase: true,
        requireDigits: true,
        requireSymbols: false, // Relaxed for UX — enable for prod hardening
        tempPasswordValidity: cdk.Duration.days(7),
      },

      // Account recovery
      accountRecovery: cognito.AccountRecovery.EMAIL_ONLY,

      // MFA — optional for dev, required in prod for therapist accounts
      mfa: config.cognito.mfa === 'required'
        ? cognito.Mfa.REQUIRED
        : config.cognito.mfa === 'optional'
          ? cognito.Mfa.OPTIONAL
          : cognito.Mfa.OFF,
      mfaSecondFactor: {
        sms: true,
        otp: true,
      },

      // Phase 1: Advanced Security only in prod (enforced).
      // Staging and dev: OFF — saves ~$10/month in staging (no real user traffic).
      advancedSecurityMode: isProd
        ? cognito.AdvancedSecurityMode.ENFORCED
        : cognito.AdvancedSecurityMode.OFF,

      // Email configuration
      // Dev: Cognito built-in email (no SES verification needed, 50 emails/day limit)
      // Staging/Prod: SES with verified domain identity
      email: isNonDev
        ? cognito.UserPoolEmail.withSES({
            sesRegion: this.region,
            fromEmail: config.cognito.sesFromEmail,
            fromName: config.cognito.sesFromName,
            replyTo: config.cognito.sesFromEmail,
          })
        : cognito.UserPoolEmail.withCognito(),

      // Lambda triggers
      // postConfirmation trigger removed so Cognito does not fire the broken Lambda
      lambdaTriggers: {
      },

      // Deletion protection
      deletionProtection: isNonDev,
      removalPolicy: isNonDev ? cdk.RemovalPolicy.RETAIN : cdk.RemovalPolicy.DESTROY,

      // Device tracking (optional — reduces friction for regular users)
      deviceTracking: {
        challengeRequiredOnNewDevice: false,
        deviceOnlyRememberedOnUserPrompt: true,
      },
    });

    // Grant Cognito permission to invoke the post-confirmation Lambda
    postConfirmationFn.addPermission('CognitoInvoke', {
      principal: new iam.ServicePrincipal('cognito-idp.amazonaws.com'),
      sourceArn: this.userPool.userPoolArn,
    });

    // Allow post-confirmation Lambda to call the clients API
    // (creates a client record in RDS for every new Cognito user)
    postConfirmationRole.addToPolicy(new iam.PolicyStatement({
      sid: 'InvokeApiLambda',
      effect: iam.Effect.ALLOW,
      actions: ['lambda:InvokeFunction'],
      resources: [`arn:aws:lambda:${this.region}:${this.account}:function:${prefix}-clients`],
    }));

    // -------------------------------------------------------
    // Public App Client (mobile / web — no client secret)
    // -------------------------------------------------------
    this.appClient = new cognito.UserPoolClient(this, 'AppClient', {
      userPool: this.userPool,
      userPoolClientName: `${prefix}-mobile-client`,
      generateSecret: false, // Public client for mobile apps

      authFlows: {
        userSrp: true,       // Standard auth (recommended)
        custom: true,        // For custom auth challenges
        userPassword: false, // Disable plaintext password auth
        adminUserPassword: false,
      },

      oAuth: {
        flows: {
          authorizationCodeGrant: true,
          implicitCodeGrant: false,
        },
        scopes: [
          cognito.OAuthScope.EMAIL,
          cognito.OAuthScope.OPENID,
          cognito.OAuthScope.PROFILE,
        ],
        callbackUrls: config.cognito.callbackUrls,
        logoutUrls: config.cognito.logoutUrls,
      },

      // Token validity
      accessTokenValidity: cdk.Duration.hours(1),
      idTokenValidity: cdk.Duration.hours(1),
      refreshTokenValidity: cdk.Duration.days(30),

      // Prevent user existence errors (security best practice)
      preventUserExistenceErrors: true,

      // Read/write attributes the client can manage
      readAttributes: new cognito.ClientAttributes()
        .withStandardAttributes({ email: true, givenName: true, familyName: true, phoneNumber: true })
        .withCustomAttributes('role', 'therapistId', 'clientId'),
      writeAttributes: new cognito.ClientAttributes()
        .withStandardAttributes({ email: true, givenName: true, familyName: true, phoneNumber: true })
        .withCustomAttributes('role', 'therapistId', 'clientId'),
    });

    // -------------------------------------------------------
    // Convenience properties (resolved at synth time)
    // -------------------------------------------------------
    this.userPoolId = this.userPool.userPoolId;
    this.userPoolArn = this.userPool.userPoolArn;
    this.appClientId = this.appClient.userPoolClientId;

    // -------------------------------------------------------
    // Stack Outputs
    // -------------------------------------------------------
    new cdk.CfnOutput(this, 'UserPoolId', {
      value: this.userPool.userPoolId,
      exportName: `${environment}-user-pool-id`,
      description: 'Cognito User Pool ID',
    });

    new cdk.CfnOutput(this, 'UserPoolArn', {
      value: this.userPool.userPoolArn,
      exportName: `${environment}-user-pool-arn`,
    });

    new cdk.CfnOutput(this, 'AppClientId', {
      value: this.appClient.userPoolClientId,
      exportName: `${environment}-app-client-id`,
      description: 'Cognito App Client ID (no secret — safe to embed in mobile app)',
    });

    new cdk.CfnOutput(this, 'UserPoolEndpoint', {
      value: `https://cognito-idp.${this.region}.amazonaws.com/${this.userPool.userPoolId}`,
      exportName: `${environment}-user-pool-endpoint`,
      description: 'Issuer URL for JWT validation in API Gateway',
    });

    new cdk.CfnOutput(this, 'JwksUri', {
      value: `https://cognito-idp.${this.region}.amazonaws.com/${this.userPool.userPoolId}/.well-known/jwks.json`,
      description: 'JWKS endpoint for token signature verification',
    });
  }
}
