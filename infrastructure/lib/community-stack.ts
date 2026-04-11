import * as cdk from 'aws-cdk-lib';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as sqs from 'aws-cdk-lib/aws-sqs';
import * as kms from 'aws-cdk-lib/aws-kms';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as apigwv2 from 'aws-cdk-lib/aws-apigatewayv2';
import * as cognito from 'aws-cdk-lib/aws-cognito';
import * as pinpointLib from 'aws-cdk-lib/aws-pinpoint';
import * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager';
import * as backup from 'aws-cdk-lib/aws-backup';
import * as cr from 'aws-cdk-lib/custom-resources';
import { Construct } from 'constructs';
import { EnvironmentConfig } from '../config/environment';

export interface CommunityStackProps extends cdk.StackProps {
  environment: string;
  config: EnvironmentConfig;
  httpApiId: string;           // plain string — avoids cross-stack circular dependency
  /**
   * Cognito User Pool ID — used as the AppSync Events API authorizer so that
   * Cognito-authenticated clients can subscribe to real-time channels.
   */
  userPoolId: string;          // Cognito User Pool ID — AppSync auth + Identity Pool
  userPoolProviderName: string; // e.g. cognito-idp.us-east-1.amazonaws.com/us-east-1_XXXXX
  userPoolClientId: string;    // Cognito App Client ID linked to the Identity Pool
}

export class CommunityStack extends cdk.Stack {
  // Exported for MonitoringStack
  public readonly chatHandlerFn: lambda.Function;
  public readonly notificationHandlerFn: lambda.Function;
  public readonly tokenManagerFn: lambda.Function;
  public readonly deviceTokenStorageFn: lambda.Function;
  public readonly chatHandlerDlq: sqs.Queue;
  public readonly notificationHandlerDlq: sqs.Queue;
  public readonly tokenManagerDlq: sqs.Queue;
  /** Explicit SQS queue names — used by MonitoringStack CloudWatch metric dimensions */
  public readonly chatHandlerDlqName: string;
  public readonly notificationHandlerDlqName: string;
  public readonly tokenManagerDlqName: string;
  /** AppSync Events API ID — used by chat-handler Lambda and output to apps */
  public readonly appSyncApiId: string;
  /** AppSync Events API HTTPS endpoint — for amplifyconfiguration.dart */
  public readonly appSyncEndpoint: string;
  /** Pinpoint App ID — analytics + push notifications in amplifyconfiguration.dart */
  public readonly pinpointAppId: string;
  /** Cognito Identity Pool ID — amplifyconfiguration.dart CredentialsProvider.PoolId */
  public readonly identityPoolId: string;
  /**
   * Plain-string Lambda function names — NOT CDK tokens.
   * Passing communityStack.chatHandlerFn.functionName into another stack creates
   * an Fn::ImportValue cross-stack reference, which causes
   * AWS::EarlyValidation::ResourceExistenceCheck to fail when the community stack
   * is freshly recreated (stale export). Use these string properties instead.
   */
  public readonly chatHandlerFnName: string;
  public readonly notificationHandlerFnName: string;
  public readonly tokenManagerFnName: string;

  constructor(scope: Construct, id: string, props: CommunityStackProps) {
    super(scope, id, props);

    const { environment, config, httpApiId, userPoolId, userPoolProviderName, userPoolClientId } = props;
    const isProd = environment === 'prod';
    const isNonDev = environment === 'staging' || isProd;
    const prefix = `telehealth-${environment}`;

    // Plain-string function names — assigned before any CDK construct is created
    // so they never become CFn tokens. This prevents Fn::ImportValue cross-stack
    // references in MonitoringStack, which would trigger EarlyValidation failures.
    this.chatHandlerFnName = `${prefix}-chat-handler`;
    this.notificationHandlerFnName = `${prefix}-notification-handler`;
    this.tokenManagerFnName = `${prefix}-token-manager`;

    // ─────────────────────────────────────────────────────────────────────────
    // AppSync Events API (real-time pub/sub for chat + notifications)
    // ─────────────────────────────────────────────────────────────────────────
    // AppSync Events API (pure pub/sub — no GraphQL schema/resolvers).
    // Uses AWS::AppSync::Api with apiType: EVENTS (distinct from GraphQL APIs).
    //   • Clients subscribe to named channels (e.g. 'chat/conv-123')
    //   • Lambdas publish events via SigV4-signed POST to the /event endpoint
    //
    // Auth config:
    //   • AMAZON_COGNITO_USER_POOLS → clients (Flutter apps) subscribe
    //   • AWS_IAM                   → Lambda (chat-handler) publishes
    // ─────────────────────────────────────────────────────────────────────────
    const appSyncLoggingRole = new iam.Role(this, 'AppSyncLoggingRole', {
      assumedBy: new iam.ServicePrincipal('appsync.amazonaws.com'),
      managedPolicies: [
        iam.ManagedPolicy.fromAwsManagedPolicyName('service-role/AWSAppSyncPushToCloudWatchLogs'),
      ],
    });

    const appSyncApi = new cdk.CfnResource(this, 'AppSyncEventsApi', {
      type: 'AWS::AppSync::Api',
      properties: {
        Name: `${prefix}-events-api`,
        EventConfig: {
          AuthProviders: [
            {
              AuthType: 'AMAZON_COGNITO_USER_POOLS',
              CognitoConfig: {
                UserPoolId: userPoolId,
                AwsRegion: this.region,
              },
            },
            { AuthType: 'AWS_IAM' },
          ],
          ConnectionAuthModes: [{ AuthType: 'AMAZON_COGNITO_USER_POOLS' }],
          DefaultPublishAuthModes: [{ AuthType: 'AWS_IAM' }],
          DefaultSubscribeAuthModes: [{ AuthType: 'AMAZON_COGNITO_USER_POOLS' }],
          LogConfig: {
            CloudWatchLogsRoleArn: appSyncLoggingRole.roleArn,
            LogLevel: isProd ? 'ERROR' : 'ALL',
          },
        },
      },
    });

    // AWS::AppSync::Api primary identifier is ApiArn, so Ref returns the ARN.
    // Use GetAtt('ApiId') to get the short API ID required by ChannelNamespace and DataSource.
    this.appSyncApiId = appSyncApi.getAtt('ApiId').toString();
    // Dns.Http is the full HTTPS endpoint (e.g. https://xxxxx.appsync-api.region.amazonaws.com)
    this.appSyncEndpoint = appSyncApi.getAtt('Dns.Http').toString();
    // Lambda needs the /event subpath for publishing
    const appSyncEventEndpoint = `${this.appSyncEndpoint}/event`;

    // ─── Stack Outputs for AppSync ───────────────────────────────────────────
    new cdk.CfnOutput(this, 'AppSyncApiId', {
      value: this.appSyncApiId,
      exportName: `${environment}-appsync-api-id`,
      description: 'AppSync Events API ID',
    });

    new cdk.CfnOutput(this, 'AppSyncEndpoint', {
      value: this.appSyncEndpoint,
      exportName: `${environment}-appsync-endpoint`,
      description: 'AppSync Events API endpoint — update amplifyconfiguration.dart EventsAPI endpoint',
    });


    const communityKey = new kms.Key(this, 'CommunitySecretsKey', {
      alias: `alias/${prefix}-community-secrets`,
      description: `KMS key for community services secrets - ${environment}`,
      enableKeyRotation: true,
      removalPolicy: isNonDev ? cdk.RemovalPolicy.RETAIN : cdk.RemovalPolicy.DESTROY,
    });

    // ─── Secrets Manager ─────────────────────────────────────────────────────
    const fcmSecret = new secretsmanager.Secret(this, 'FcmServerKeySecret', {
      description: 'FCM server key for Android push notifications',
      encryptionKey: communityKey,
      generateSecretString: {
        secretStringTemplate: JSON.stringify({ serverKey: '', senderId: '', projectId: '' }),
        generateStringKey: '_placeholder',
      },
    });

    const apnsSecret = new secretsmanager.Secret(this, 'ApnsCredentialsSecret', {
      description: 'APNs credentials for iOS push notifications',
      encryptionKey: communityKey,
      generateSecretString: {
        secretStringTemplate: JSON.stringify({ teamId: '', keyId: '', bundleId: '', privateKey: '' }),
        generateStringKey: '_placeholder',
      },
    });

    new secretsmanager.Secret(this, 'ZoomSdkCredentialsSecret', {
      description: 'Zoom SDK credentials for video calls',
      encryptionKey: communityKey,
      generateSecretString: {
        secretStringTemplate: JSON.stringify({ sdkKey: '', sdkSecret: '', accountId: '' }),
        generateStringKey: '_placeholder',
      },
    });


    // ─── DynamoDB Tables ──────────────────────────────────────────────────────
    const tableProps = {
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      encryption: dynamodb.TableEncryption.CUSTOMER_MANAGED,
      encryptionKey: communityKey,
      pointInTimeRecovery: isNonDev,
      removalPolicy: isNonDev ? cdk.RemovalPolicy.RETAIN : cdk.RemovalPolicy.DESTROY,
    };

    const chatMessagesTable = new dynamodb.Table(this, 'ChatMessagesTable', {
      partitionKey: { name: 'conversationId', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'messageId', type: dynamodb.AttributeType.STRING },
      timeToLiveAttribute: 'ttl',
      stream: dynamodb.StreamViewType.NEW_AND_OLD_IMAGES,
      ...tableProps,
    });
    chatMessagesTable.addGlobalSecondaryIndex({
      indexName: 'TimestampIndex',
      partitionKey: { name: 'conversationId', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'timestamp', type: dynamodb.AttributeType.NUMBER },
      projectionType: dynamodb.ProjectionType.ALL,
    });
    chatMessagesTable.addGlobalSecondaryIndex({
      indexName: 'SenderIndex',
      partitionKey: { name: 'senderId', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'timestamp', type: dynamodb.AttributeType.NUMBER },
      projectionType: dynamodb.ProjectionType.ALL,
    });

    const conversationsTable = new dynamodb.Table(this, 'ConversationsTable', {
      partitionKey: { name: 'conversationId', type: dynamodb.AttributeType.STRING },
      stream: dynamodb.StreamViewType.NEW_AND_OLD_IMAGES,
      ...tableProps,
    });
    conversationsTable.addGlobalSecondaryIndex({
      indexName: 'UserConversationsIndex',
      partitionKey: { name: 'userId', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'lastMessageTimestamp', type: dynamodb.AttributeType.NUMBER },
      projectionType: dynamodb.ProjectionType.ALL,
    });

    // UserConversationMappings — Option B: per-user conversation index.
    // PK: userId, SK: conversationId. One item per participant per conversation.
    // The chat-handler writes two entries per message (clientId + therapistId).
    // This avoids changing ConversationsTable's existing PK schema.
    const userConvMapTable = new dynamodb.Table(this, 'UserConversationMappingsTable', {
      partitionKey: { name: 'userId', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'conversationId', type: dynamodb.AttributeType.STRING },
      ...tableProps,
    });
    userConvMapTable.addGlobalSecondaryIndex({
      indexName: 'UserLastMessageIndex',
      partitionKey: { name: 'userId', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'lastMessageTimestamp', type: dynamodb.AttributeType.NUMBER },
      projectionType: dynamodb.ProjectionType.ALL,
    });

    const deviceTokensTable = new dynamodb.Table(this, 'DeviceTokensTable', {
      partitionKey: { name: 'userId', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'deviceId', type: dynamodb.AttributeType.STRING },
      timeToLiveAttribute: 'ttl',
      ...tableProps,
    });
    deviceTokensTable.addGlobalSecondaryIndex({
      indexName: 'DeviceIdIndex',
      partitionKey: { name: 'deviceId', type: dynamodb.AttributeType.STRING },
      projectionType: dynamodb.ProjectionType.ALL,
    });
    deviceTokensTable.addGlobalSecondaryIndex({
      indexName: 'PlatformIndex',
      partitionKey: { name: 'platform', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'userId', type: dynamodb.AttributeType.STRING },
      projectionType: dynamodb.ProjectionType.ALL,
    });

    const userEndpointsTable = new dynamodb.Table(this, 'UserEndpointsTable', {
      partitionKey: { name: 'userId', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'endpointId', type: dynamodb.AttributeType.STRING },
      timeToLiveAttribute: 'ttl',
      ...tableProps,
    });
    userEndpointsTable.addGlobalSecondaryIndex({
      indexName: 'EndpointIdIndex',
      partitionKey: { name: 'endpointId', type: dynamodb.AttributeType.STRING },
      projectionType: dynamodb.ProjectionType.ALL,
    });
    userEndpointsTable.addGlobalSecondaryIndex({
      indexName: 'PlatformIndex',
      partitionKey: { name: 'platform', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'userId', type: dynamodb.AttributeType.STRING },
      projectionType: dynamodb.ProjectionType.ALL,
    });

    const notificationDeliveriesTable = new dynamodb.Table(this, 'NotificationDeliveriesTable', {
      partitionKey: { name: 'notificationId', type: dynamodb.AttributeType.STRING },
      timeToLiveAttribute: 'ttl',
      ...tableProps,
    });
    notificationDeliveriesTable.addGlobalSecondaryIndex({
      indexName: 'UserNotificationsIndex',
      partitionKey: { name: 'userId', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'timestamp', type: dynamodb.AttributeType.NUMBER },
      projectionType: dynamodb.ProjectionType.ALL,
    });

    // QuickNotesTable — therapist personal scratch-pad notes (DynamoDB)
    // PK: therapistId, SK: noteId. GSI for reverse-chronological listing.
    const quickNotesTable = new dynamodb.Table(this, 'QuickNotesTable', {
      partitionKey: { name: 'therapistId', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'noteId', type: dynamodb.AttributeType.STRING },
      ...tableProps,
    });
    quickNotesTable.addGlobalSecondaryIndex({
      indexName: 'CreatedAtIndex',
      partitionKey: { name: 'therapistId', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'createdAt', type: dynamodb.AttributeType.NUMBER },
      projectionType: dynamodb.ProjectionType.ALL,
    });

    // ─── S3 Attachments Bucket ────────────────────────────────────────────────
    // CDK auto-generates the bucket name (no bucketName prop) to avoid 409
    // conflicts when stacks are deleted and recreated. However, CDK derives the
    // name deterministically from the stack name + logical ID, so it will be the
    // same on every attempt. autoDeleteObjects ensures CloudFormation can fully
    // empty-and-delete the bucket synchronously during ROLLBACK before the next
    // CREATE attempt, eliminating the S3 async-deletion race condition.
    const attachmentsBucket = new s3.Bucket(this, 'AttachmentsBucket', {
      encryption: s3.BucketEncryption.S3_MANAGED,
      versioned: isProd,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      cors: [
        {
          allowedMethods: [s3.HttpMethods.GET, s3.HttpMethods.PUT, s3.HttpMethods.POST],
          allowedOrigins: ['*'],
          allowedHeaders: ['*'],
        },
      ],
      lifecycleRules: [
        {
          transitions: [
            { storageClass: s3.StorageClass.INFREQUENT_ACCESS, transitionAfter: cdk.Duration.days(90) },
            { storageClass: s3.StorageClass.GLACIER, transitionAfter: cdk.Duration.days(180) },
          ],
        },
      ],
      removalPolicy: isNonDev ? cdk.RemovalPolicy.RETAIN : cdk.RemovalPolicy.DESTROY,
      // Non-prod: empty the bucket before deletion so CloudFormation can delete
      // it synchronously during rollback, preventing the 409 race on re-create.
      autoDeleteObjects: !isNonDev,
    });

    // ─── Pinpoint App (analytics + push notification targeting) ─────────────
    // Created early so the CDK-managed app ID can be used in IAM policies below,
    // replacing the config placeholder values that break on new accounts.
    const pinpointApp = new pinpointLib.CfnApp(this, 'PinpointApp', {
      name: `${prefix}-telehealth`,
    });
    this.pinpointAppId = pinpointApp.ref;

    new cdk.CfnOutput(this, 'PinpointAppId', {
      value: this.pinpointAppId,
      exportName: `${environment}-pinpoint-app-id`,
      description: 'Pinpoint App ID — update amplifyconfiguration.dart analytics + push notifications appId',
    });

    // ─── SQS Dead-Letter Queues ───────────────────────────────────────────────
    // Explicit queueName so MonitoringStack CloudWatch metric dimensions can
    // reference a predictable name and pass AWS::EarlyValidation::ResourceExistenceCheck.
    this.chatHandlerDlqName = `telehealth-${environment}-chat-handler-dlq`;
    this.chatHandlerDlq = new sqs.Queue(this, 'ChatHandlerDlq', {
      queueName: this.chatHandlerDlqName,
      encryptionMasterKey: communityKey,
      retentionPeriod: cdk.Duration.days(14),
    });

    this.notificationHandlerDlqName = `telehealth-${environment}-notification-handler-dlq`;
    this.notificationHandlerDlq = new sqs.Queue(this, 'NotificationHandlerDlq', {
      queueName: this.notificationHandlerDlqName,
      encryptionMasterKey: communityKey,
      retentionPeriod: cdk.Duration.days(14),
    });

    this.tokenManagerDlqName = `telehealth-${environment}-token-manager-dlq`;
    this.tokenManagerDlq = new sqs.Queue(this, 'TokenManagerDlq', {
      queueName: this.tokenManagerDlqName,
      encryptionMasterKey: communityKey,
      retentionPeriod: cdk.Duration.days(14),
    });

    // ─── IAM Roles ────────────────────────────────────────────────────────────
    const logRetentionDays = config.lambda.logRetention;

    // Chat Handler Role
    const chatHandlerRole = new iam.Role(this, 'ChatHandlerRole', {
      assumedBy: new iam.ServicePrincipal('lambda.amazonaws.com'),
      managedPolicies: [
        iam.ManagedPolicy.fromAwsManagedPolicyName('service-role/AWSLambdaBasicExecutionRole'),
      ],
    });
    chatHandlerRole.addToPolicy(new iam.PolicyStatement({
      actions: ['dynamodb:PutItem', 'dynamodb:GetItem', 'dynamodb:Query', 'dynamodb:UpdateItem'],
      resources: [
        chatMessagesTable.tableArn, `${chatMessagesTable.tableArn}/index/*`,
        conversationsTable.tableArn,
        userConvMapTable.tableArn, `${userConvMapTable.tableArn}/index/*`,
      ],
    }));
    chatHandlerRole.addToPolicy(new iam.PolicyStatement({
      actions: ['appsync:EventPublish'],
      resources: [`arn:aws:appsync:${this.region}:${this.account}:apis/${this.appSyncApiId}/*`],
    }));
    chatHandlerRole.addToPolicy(new iam.PolicyStatement({
      actions: ['sqs:SendMessage'],
      resources: [this.chatHandlerDlq.queueArn],
    }));
    communityKey.grantDecrypt(chatHandlerRole);

    // Notification Handler Role
    const notificationHandlerRole = new iam.Role(this, 'NotificationHandlerRole', {
      assumedBy: new iam.ServicePrincipal('lambda.amazonaws.com'),
      managedPolicies: [
        iam.ManagedPolicy.fromAwsManagedPolicyName('service-role/AWSLambdaBasicExecutionRole'),
      ],
    });
    notificationHandlerRole.addToPolicy(new iam.PolicyStatement({
      actions: ['mobiletargeting:SendMessages', 'mobiletargeting:GetEndpoint', 'mobiletargeting:UpdateEndpoint', 'mobiletargeting:GetUserEndpoints'],
      resources: [
        `arn:aws:mobiletargeting:${this.region}:${this.account}:apps/${this.pinpointAppId}`,
        `arn:aws:mobiletargeting:${this.region}:${this.account}:apps/${this.pinpointAppId}/*`,
      ],
    }));
    notificationHandlerRole.addToPolicy(new iam.PolicyStatement({
      actions: ['dynamodb:Query', 'dynamodb:GetItem', 'dynamodb:UpdateItem'],
      resources: [
        userEndpointsTable.tableArn, `${userEndpointsTable.tableArn}/index/*`,
        notificationDeliveriesTable.tableArn, `${notificationDeliveriesTable.tableArn}/index/*`,
        deviceTokensTable.tableArn, `${deviceTokensTable.tableArn}/index/*`,
      ],
    }));
    notificationHandlerRole.addToPolicy(new iam.PolicyStatement({
      actions: ['cloudwatch:PutMetricData'],
      resources: ['*'],
      conditions: { StringEquals: { 'cloudwatch:namespace': 'PushNotifications' } },
    }));
    notificationHandlerRole.addToPolicy(new iam.PolicyStatement({
      actions: ['secretsmanager:GetSecretValue'],
      resources: [fcmSecret.secretArn, apnsSecret.secretArn],
    }));
    notificationHandlerRole.addToPolicy(new iam.PolicyStatement({
      actions: ['sqs:SendMessage'],
      resources: [this.notificationHandlerDlq.queueArn],
    }));
    communityKey.grantDecrypt(notificationHandlerRole);

    // Token Manager Role
    const tokenManagerRole = new iam.Role(this, 'TokenManagerRole', {
      assumedBy: new iam.ServicePrincipal('lambda.amazonaws.com'),
      managedPolicies: [
        iam.ManagedPolicy.fromAwsManagedPolicyName('service-role/AWSLambdaBasicExecutionRole'),
      ],
    });
    tokenManagerRole.addToPolicy(new iam.PolicyStatement({
      actions: ['dynamodb:PutItem', 'dynamodb:GetItem', 'dynamodb:Query', 'dynamodb:UpdateItem', 'dynamodb:DeleteItem'],
      resources: [
        deviceTokensTable.tableArn, `${deviceTokensTable.tableArn}/index/*`,
        userEndpointsTable.tableArn, `${userEndpointsTable.tableArn}/index/*`,
      ],
    }));
    tokenManagerRole.addToPolicy(new iam.PolicyStatement({
      actions: ['mobiletargeting:UpdateEndpoint', 'mobiletargeting:GetEndpoint', 'mobiletargeting:DeleteEndpoint'],
      resources: [
        `arn:aws:mobiletargeting:${this.region}:${this.account}:apps/${this.pinpointAppId}`,
        `arn:aws:mobiletargeting:${this.region}:${this.account}:apps/${this.pinpointAppId}/*`,
      ],
    }));
    tokenManagerRole.addToPolicy(new iam.PolicyStatement({
      actions: ['cloudwatch:PutMetricData'],
      resources: ['*'],
      conditions: { StringEquals: { 'cloudwatch:namespace': 'PushNotifications' } },
    }));
    tokenManagerRole.addToPolicy(new iam.PolicyStatement({
      actions: ['sqs:SendMessage'],
      resources: [this.tokenManagerDlq.queueArn],
    }));
    communityKey.grantDecrypt(tokenManagerRole);

    // Device Token Storage Role
    const deviceTokenStorageRole = new iam.Role(this, 'DeviceTokenStorageRole', {
      assumedBy: new iam.ServicePrincipal('lambda.amazonaws.com'),
      managedPolicies: [
        iam.ManagedPolicy.fromAwsManagedPolicyName('service-role/AWSLambdaBasicExecutionRole'),
      ],
    });
    deviceTokenStorageRole.addToPolicy(new iam.PolicyStatement({
      actions: ['dynamodb:PutItem', 'dynamodb:GetItem', 'dynamodb:Query', 'dynamodb:UpdateItem', 'dynamodb:DeleteItem'],
      resources: [
        deviceTokensTable.tableArn, `${deviceTokensTable.tableArn}/index/*`,
        userEndpointsTable.tableArn, `${userEndpointsTable.tableArn}/index/*`,
      ],
    }));
    deviceTokenStorageRole.addToPolicy(new iam.PolicyStatement({
      actions: ['cloudwatch:PutMetricData'],
      resources: ['*'],
      conditions: { StringEquals: { 'cloudwatch:namespace': 'PushNotifications' } },
    }));
    communityKey.grantDecrypt(deviceTokenStorageRole);

    // Quick Notes Role
    const quickNotesRole = new iam.Role(this, 'QuickNotesRole', {
      assumedBy: new iam.ServicePrincipal('lambda.amazonaws.com'),
      managedPolicies: [
        iam.ManagedPolicy.fromAwsManagedPolicyName('service-role/AWSLambdaBasicExecutionRole'),
      ],
    });
    quickNotesRole.addToPolicy(new iam.PolicyStatement({
      actions: ['dynamodb:PutItem', 'dynamodb:GetItem', 'dynamodb:Query', 'dynamodb:UpdateItem', 'dynamodb:DeleteItem'],
      resources: [
        quickNotesTable.tableArn, `${quickNotesTable.tableArn}/index/*`,
      ],
    }));
    communityKey.grantDecrypt(quickNotesRole);

    // ─── Common Lambda Properties ─────────────────────────────────────────────
    const memorySize = isProd ? 512 : 256;
    const logRetention = logs.RetentionDays[
      logRetentionDays === 7 ? 'ONE_WEEK' :
      logRetentionDays === 14 ? 'TWO_WEEKS' :
      logRetentionDays === 30 ? 'ONE_MONTH' :
      logRetentionDays === 90 ? 'THREE_MONTHS' : 'ONE_MONTH'
    ];
    const commonEnv = {
      ENVIRONMENT: environment,
      LOG_LEVEL: isProd ? 'info' : 'debug',
      AWS_NODEJS_CONNECTION_REUSE_ENABLED: '1',
    };

    // ─── Lambda Functions ─────────────────────────────────────────────────────

    // chat-handler (Node.js 20.x, triggered by AppSync Events API)
    this.chatHandlerFn = new lambda.Function(this, 'ChatHandlerFunction', {
      functionName: `${prefix}-chat-handler`,
      runtime: lambda.Runtime.NODEJS_20_X,
      handler: 'index.handler',
      code: lambda.Code.fromAsset('../src/lambdas/chat-handler'),
      role: chatHandlerRole,
      memorySize,
      timeout: cdk.Duration.seconds(30),
      environment: {
        ...commonEnv,
        MESSAGES_TABLE: chatMessagesTable.tableName,
        CONVERSATIONS_TABLE: conversationsTable.tableName,
        APPSYNC_API_ID: this.appSyncApiId,
        // CDK-managed Events API endpoint (replaces hardcoded config value)
        APPSYNC_EVENT_ENDPOINT: appSyncEventEndpoint,
      },
      deadLetterQueue: this.chatHandlerDlq,
      logRetention,
      tracing: config.lambda.enableXRay ? lambda.Tracing.ACTIVE : lambda.Tracing.DISABLED,
    });

    // ─── AppSync Events API data source for chat-handler Lambda ──────────────
    // AWS::AppSync::DataSource (CloudFormation) only supports GraphQL APIs.
    // For the Events API, we must call appsync:CreateDataSource via a Custom Resource.
    const appSyncLambdaRole = new iam.Role(this, 'AppSyncLambdaRole', {
      assumedBy: new iam.ServicePrincipal('appsync.amazonaws.com'),
    });
    appSyncLambdaRole.addToPolicy(new iam.PolicyStatement({
      actions: ['lambda:InvokeFunction'],
      resources: [this.chatHandlerFn.functionArn],
    }));

    const chatDataSource = new cr.AwsCustomResource(this, 'ChatLambdaDataSource', {
      onCreate: {
        service: 'AppSync',
        action: 'createDataSource',
        parameters: {
          apiId: this.appSyncApiId,
          name: 'ChatHandlerDataSource',
          type: 'AWS_LAMBDA',
          lambdaConfig: { lambdaFunctionArn: this.chatHandlerFn.functionArn },
          serviceRoleArn: appSyncLambdaRole.roleArn,
        },
        physicalResourceId: cr.PhysicalResourceId.of('ChatHandlerDataSource'),
      },
      onUpdate: {
        service: 'AppSync',
        action: 'updateDataSource',
        parameters: {
          apiId: this.appSyncApiId,
          name: 'ChatHandlerDataSource',
          type: 'AWS_LAMBDA',
          lambdaConfig: { lambdaFunctionArn: this.chatHandlerFn.functionArn },
          serviceRoleArn: appSyncLambdaRole.roleArn,
        },
        physicalResourceId: cr.PhysicalResourceId.of('ChatHandlerDataSource'),
      },
      onDelete: {
        service: 'AppSync',
        action: 'deleteDataSource',
        parameters: {
          apiId: this.appSyncApiId,
          name: 'ChatHandlerDataSource',
        },
      },
      policy: cr.AwsCustomResourcePolicy.fromStatements([
        new iam.PolicyStatement({
          // AppSync Events API uses path-style IAM resource ARNs (/v1/apis/...)
          // which differ from GraphQL API ARNs (apis/*) — use * to cover both.
          actions: ['appsync:CreateDataSource', 'appsync:UpdateDataSource', 'appsync:DeleteDataSource'],
          resources: ['*'],
        }),
        new iam.PolicyStatement({
          actions: ['iam:PassRole'],
          resources: [appSyncLambdaRole.roleArn],
        }),
      ]),
    });

    // Chat channel — Flutter clients publish (Cognito); Lambda handles and stores to DynamoDB.
    const chatChannelNamespace = new cdk.CfnResource(this, 'ChatChannelNamespace', {
      type: 'AWS::AppSync::ChannelNamespace',
      properties: {
        ApiId: this.appSyncApiId,
        Name: 'chat',
        PublishAuthModes: [{ AuthType: 'AMAZON_COGNITO_USER_POOLS' }],
        SubscribeAuthModes: [{ AuthType: 'AMAZON_COGNITO_USER_POOLS' }],
        HandlerConfigs: {
          OnPublish: {
            Behavior: 'DIRECT',
            Integration: {
              DataSourceName: 'ChatHandlerDataSource',
              LambdaConfig: { InvokeType: 'REQUEST_RESPONSE' },
            },
          },
        },
      },
    });
    // DataSourceName is a plain string — no implicit CFn dependency — enforce order explicitly.
    chatChannelNamespace.node.addDependency(chatDataSource);

    // Allow AppSync to invoke the chat-handler Lambda (resource-based policy)
    this.chatHandlerFn.addPermission('AppSyncInvoke', {
      principal: new iam.ServicePrincipal('appsync.amazonaws.com'),
      sourceArn: `arn:aws:appsync:${this.region}:${this.account}:apis/${this.appSyncApiId}/*`,
    });

    // notification-handler (Node.js 20.x, event-driven via AppSync/SNS)
    this.notificationHandlerFn = new lambda.Function(this, 'NotificationHandlerFunction', {
      functionName: `${prefix}-notification-handler`,
      runtime: lambda.Runtime.NODEJS_20_X,
      handler: 'index.handler',
      code: lambda.Code.fromAsset('../src/lambdas/notification-handler'),
      role: notificationHandlerRole,
      memorySize,
      timeout: cdk.Duration.seconds(60),
      environment: {
        ...commonEnv,
        USER_ENDPOINTS_TABLE: userEndpointsTable.tableName,
        DEVICE_TOKENS_TABLE: deviceTokensTable.tableName,
        NOTIFICATION_DELIVERIES_TABLE: notificationDeliveriesTable.tableName,
        END_USER_MESSAGING_APP_ID: this.pinpointAppId,
        PINPOINT_APP_ID: this.pinpointAppId,
        FCM_SECRET_ARN: fcmSecret.secretArn,
        APNS_SECRET_ARN: apnsSecret.secretArn,
      },
      deadLetterQueue: this.notificationHandlerDlq,
      logRetention,
      tracing: config.lambda.enableXRay ? lambda.Tracing.ACTIVE : lambda.Tracing.DISABLED,
    });

    // ─── AppSync Events API data source for notification-handler Lambda ───────
    appSyncLambdaRole.addToPolicy(new iam.PolicyStatement({
      actions: ['lambda:InvokeFunction'],
      resources: [this.notificationHandlerFn.functionArn],
    }));

    const notificationDataSource = new cr.AwsCustomResource(this, 'NotificationLambdaDataSource', {
      onCreate: {
        service: 'AppSync',
        action: 'createDataSource',
        parameters: {
          apiId: this.appSyncApiId,
          name: 'NotificationHandlerDataSource',
          type: 'AWS_LAMBDA',
          lambdaConfig: { lambdaFunctionArn: this.notificationHandlerFn.functionArn },
          serviceRoleArn: appSyncLambdaRole.roleArn,
        },
        physicalResourceId: cr.PhysicalResourceId.of('NotificationHandlerDataSource'),
      },
      onUpdate: {
        service: 'AppSync',
        action: 'updateDataSource',
        parameters: {
          apiId: this.appSyncApiId,
          name: 'NotificationHandlerDataSource',
          type: 'AWS_LAMBDA',
          lambdaConfig: { lambdaFunctionArn: this.notificationHandlerFn.functionArn },
          serviceRoleArn: appSyncLambdaRole.roleArn,
        },
        physicalResourceId: cr.PhysicalResourceId.of('NotificationHandlerDataSource'),
      },
      onDelete: {
        service: 'AppSync',
        action: 'deleteDataSource',
        parameters: {
          apiId: this.appSyncApiId,
          name: 'NotificationHandlerDataSource',
        },
      },
      policy: cr.AwsCustomResourcePolicy.fromStatements([
        new iam.PolicyStatement({
          // AppSync Events API uses path-style IAM resource ARNs (/v1/apis/...)
          // which differ from GraphQL API ARNs (apis/*) — use * to cover both.
          actions: ['appsync:CreateDataSource', 'appsync:UpdateDataSource', 'appsync:DeleteDataSource'],
          resources: ['*'],
        }),
        new iam.PolicyStatement({
          actions: ['iam:PassRole'],
          resources: [appSyncLambdaRole.roleArn],
        }),
      ]),
    });

    // Notifications channel — backend publishes (IAM); notification-handler sends push notifications.
    const notificationsChannelNamespace = new cdk.CfnResource(this, 'NotificationsChannelNamespace', {
      type: 'AWS::AppSync::ChannelNamespace',
      properties: {
        ApiId: this.appSyncApiId,
        Name: 'notifications',
        PublishAuthModes: [{ AuthType: 'AWS_IAM' }],
        SubscribeAuthModes: [{ AuthType: 'AMAZON_COGNITO_USER_POOLS' }],
        HandlerConfigs: {
          OnPublish: {
            Behavior: 'DIRECT',
            Integration: {
              DataSourceName: 'NotificationHandlerDataSource',
              LambdaConfig: { InvokeType: 'REQUEST_RESPONSE' },
            },
          },
        },
      },
    });
    notificationsChannelNamespace.node.addDependency(notificationDataSource);

    // Allow AppSync to invoke the notification-handler Lambda (resource-based policy)
    this.notificationHandlerFn.addPermission('AppSyncInvoke', {
      principal: new iam.ServicePrincipal('appsync.amazonaws.com'),
      sourceArn: `arn:aws:appsync:${this.region}:${this.account}:apis/${this.appSyncApiId}/*`,
    });

    // token-manager (Node.js 20.x, event-driven via AppSync)
    this.tokenManagerFn = new lambda.Function(this, 'TokenManagerFunction', {
      functionName: `${prefix}-token-manager`,
      runtime: lambda.Runtime.NODEJS_20_X,
      handler: 'index.handler',
      code: lambda.Code.fromAsset('../src/lambdas/token-manager'),
      role: tokenManagerRole,
      memorySize,
      timeout: cdk.Duration.seconds(30),
      environment: {
        ...commonEnv,
        DEVICE_TOKENS_TABLE: deviceTokensTable.tableName,
        USER_ENDPOINTS_TABLE: userEndpointsTable.tableName,
        END_USER_MESSAGING_APP_ID: this.pinpointAppId,
        PINPOINT_APP_ID: this.pinpointAppId,
      },
      deadLetterQueue: this.tokenManagerDlq,
      logRetention,
      tracing: config.lambda.enableXRay ? lambda.Tracing.ACTIVE : lambda.Tracing.DISABLED,
    });

    // device-token-storage (Node.js 20.x, HTTP API endpoint)
    this.deviceTokenStorageFn = new lambda.Function(this, 'DeviceTokenStorageFunction', {
      functionName: `${prefix}-device-token-storage`,
      runtime: lambda.Runtime.NODEJS_20_X,
      handler: 'index.handler',
      code: lambda.Code.fromAsset('../src/lambdas/device-token-storage'),
      role: deviceTokenStorageRole,
      memorySize,
      timeout: cdk.Duration.seconds(30),
      environment: {
        ...commonEnv,
        DEVICE_TOKENS_TABLE: deviceTokensTable.tableName,
        USER_ENDPOINTS_TABLE: userEndpointsTable.tableName,
        END_USER_MESSAGING_APP_ID: this.pinpointAppId,
      },
      logRetention,
      tracing: config.lambda.enableXRay ? lambda.Tracing.ACTIVE : lambda.Tracing.DISABLED,
    });

    // ─── API Gateway Routes for device-token-storage ──────────────────────────
    // Use raw CFn constructs (not L2 addRoutes) to avoid circular stack dependency.
    // The httpApiId is passed as a plain string — no construct import from ApiStack.
    const cfnIntegration = new apigwv2.CfnIntegration(this, 'DeviceTokenStorageIntegration', {
      apiId: httpApiId,
      integrationType: 'AWS_PROXY',
      integrationUri: this.deviceTokenStorageFn.functionArn,
      payloadFormatVersion: '2.0',
    });

    // Grant API Gateway permission to invoke the Lambda
    this.deviceTokenStorageFn.addPermission('ApiGatewayInvoke', {
      principal: new iam.ServicePrincipal('apigateway.amazonaws.com'),
      sourceArn: `arn:aws:execute-api:${this.region}:${this.account}:${httpApiId}/*/*/device-tokens*`,
    });

    const routeConfigs: Array<{ id: string; method: string; path: string }> = [
      { id: 'DeviceTokensPost', method: 'POST', path: '/device-tokens' },
      { id: 'DeviceTokensGet', method: 'GET', path: '/device-tokens/{userId}' },
      { id: 'DeviceTokensDelete', method: 'DELETE', path: '/device-tokens/{deviceId}' },
    ];

    routeConfigs.forEach(({ id, method, path }) => {
      new apigwv2.CfnRoute(this, id, {
        apiId: httpApiId,
        routeKey: `${method} ${path}`,
        target: `integrations/${cfnIntegration.ref}`,
      });
    });

    // ─── Quick Notes Lambda (therapist scratch-pad, DynamoDB-backed) ──────────
    const quickNotesFn = new lambda.Function(this, 'QuickNotesFunction', {
      functionName: `${prefix}-quick-notes`,
      runtime: lambda.Runtime.NODEJS_20_X,
      handler: 'index.handler',
      code: lambda.Code.fromAsset('../src/lambdas/quick-notes'),
      role: quickNotesRole,
      memorySize,
      timeout: cdk.Duration.seconds(30),
      environment: {
        ...commonEnv,
        QUICK_NOTES_TABLE: quickNotesTable.tableName,
      },
      logRetention,
      tracing: config.lambda.enableXRay ? lambda.Tracing.ACTIVE : lambda.Tracing.DISABLED,
    });

    // API Gateway routes for quick-notes
    const quickNotesIntegration = new apigwv2.CfnIntegration(this, 'QuickNotesIntegration', {
      apiId: httpApiId,
      integrationType: 'AWS_PROXY',
      integrationUri: quickNotesFn.functionArn,
      payloadFormatVersion: '2.0',
    });

    quickNotesFn.addPermission('ApiGatewayInvoke', {
      principal: new iam.ServicePrincipal('apigateway.amazonaws.com'),
      sourceArn: `arn:aws:execute-api:${this.region}:${this.account}:${httpApiId}/*/*/quick-notes*`,
    });

    const quickNotesRouteConfigs: Array<{ id: string; method: string; path: string }> = [
      { id: 'QuickNotesGet', method: 'GET', path: '/quick-notes' },
      { id: 'QuickNotesPost', method: 'POST', path: '/quick-notes' },
      { id: 'QuickNotesPut', method: 'PUT', path: '/quick-notes/{noteId}' },
      { id: 'QuickNotesDelete', method: 'DELETE', path: '/quick-notes/{noteId}' },
    ];

    quickNotesRouteConfigs.forEach(({ id, method, path }) => {
      new apigwv2.CfnRoute(this, id, {
        apiId: httpApiId,
        routeKey: `${method} ${path}`,
        target: `integrations/${quickNotesIntegration.ref}`,
      });
    });

    // ─── chat-messages Lambda (read-only: GET message history + conversation list) ─
    const chatMessagesRole = new iam.Role(this, 'ChatMessagesRole', {
      assumedBy: new iam.ServicePrincipal('lambda.amazonaws.com'),
      managedPolicies: [
        iam.ManagedPolicy.fromAwsManagedPolicyName('service-role/AWSLambdaBasicExecutionRole'),
      ],
    });
    chatMessagesRole.addToPolicy(new iam.PolicyStatement({
      sid: 'ChatMessagesReadDdb',
      actions: ['dynamodb:GetItem', 'dynamodb:Query'],
      resources: [
        chatMessagesTable.tableArn,  `${chatMessagesTable.tableArn}/index/*`,
        conversationsTable.tableArn, `${conversationsTable.tableArn}/index/*`,
        userConvMapTable.tableArn,   `${userConvMapTable.tableArn}/index/*`,
      ],
    }));
    chatMessagesRole.addToPolicy(new iam.PolicyStatement({
      sid: 'ChatMessagesMarkReadDdb',
      actions: ['dynamodb:UpdateItem'],
      resources: [userConvMapTable.tableArn],
    }));
    communityKey.grantDecrypt(chatMessagesRole);

    const chatMessagesFn = new lambda.Function(this, 'ChatMessagesFunction', {
      functionName: `${prefix}-chat-messages`,
      runtime: lambda.Runtime.NODEJS_20_X,
      handler: 'index.handler',
      code: lambda.Code.fromAsset('../src/lambdas/chat-messages'),
      role: chatMessagesRole,
      memorySize,
      timeout: cdk.Duration.seconds(30),
      environment: {
        ...commonEnv,
        MESSAGES_TABLE:      chatMessagesTable.tableName,
        CONVERSATIONS_TABLE: conversationsTable.tableName,
        USER_CONV_MAP_TABLE: userConvMapTable.tableName,
      },
      logRetention,
      tracing: config.lambda.enableXRay ? lambda.Tracing.ACTIVE : lambda.Tracing.DISABLED,
    });

    // Grant API Gateway permission to invoke chat-messages Lambda
    chatMessagesFn.addPermission('ApiGatewayInvoke', {
      principal: new iam.ServicePrincipal('apigateway.amazonaws.com'),
      sourceArn: `arn:aws:execute-api:${this.region}:${this.account}:${httpApiId}/*/*/chat/*`,
    });

    const chatMsgsIntegration = new apigwv2.CfnIntegration(this, 'ChatMessagesIntegration', {
      apiId: httpApiId,
      integrationType: 'AWS_PROXY',
      integrationUri: chatMessagesFn.functionArn,
      payloadFormatVersion: '2.0',
    });

    const chatRouteConfigs: Array<{ id: string; method: string; path: string }> = [
      { id: 'ChatMessagesGetRoute',         method: 'GET',   path: '/chat/messages/{conversationId}' },
      { id: 'ChatConversationsGetRoute',    method: 'GET',   path: '/chat/conversations/{userId}' },
      { id: 'ChatConversationGetRoute',     method: 'GET',   path: '/chat/conversation/{conversationId}' },
      { id: 'ChatConversationMarkReadRoute', method: 'PATCH', path: '/chat/conversations/{conversationId}/read' },
    ];

    chatRouteConfigs.forEach(({ id, method, path }) => {
      new apigwv2.CfnRoute(this, id, {
        apiId: httpApiId,
        routeKey: `${method} ${path}`,
        target: `integrations/${chatMsgsIntegration.ref}`,
      });
    });

    // Also pass USER_CONV_MAP_TABLE env var to chat-handler (needed for participant writes)
    this.chatHandlerFn.addEnvironment('USER_CONV_MAP_TABLE', userConvMapTable.tableName);

    // ─── AWS Backup (prod only) ───────────────────────────────────────────────
    if (isProd) {
      const backupVault = new backup.BackupVault(this, 'CommunityBackupVault', {
        backupVaultName: `${prefix}-community-backup`,
        encryptionKey: communityKey,
      });

      const backupPlan = new backup.BackupPlan(this, 'CommunityBackupPlan', {
        backupPlanName: `${prefix}-community-daily`,
        backupVault,
      });

      backupPlan.addRule(new backup.BackupPlanRule({
        ruleName: 'DailyBackup',
        scheduleExpression: cdk.aws_events.Schedule.cron({ minute: '0', hour: '5' }),
        deleteAfter: cdk.Duration.days(30),
        moveToColdStorageAfter: cdk.Duration.days(7),
      }));

      [
        chatMessagesTable,
        conversationsTable,
        deviceTokensTable,
        userEndpointsTable,
        notificationDeliveriesTable,
      ].forEach((table, i) => {
        backupPlan.addSelection(`Table${i}`, {
          resources: [backup.BackupResource.fromDynamoDbTable(table)],
        });
      });
    }

    // ─── CloudWatch Log Metric Filters ───────────────────────────────────────
    const notifLogGroup = this.notificationHandlerFn.logGroup;
    const tokenLogGroup = this.tokenManagerFn.logGroup;

    new logs.MetricFilter(this, 'NotificationSuccessMetric', {
      logGroup: notifLogGroup,
      filterPattern: logs.FilterPattern.literal('[time, request_id, level = "INFO", msg = "*Notification*processed*"]'),
      metricNamespace: 'PushNotifications',
      metricName: 'NotificationSuccess',
      metricValue: '1',
      defaultValue: 0,
    });

    new logs.MetricFilter(this, 'NotificationErrorMetric', {
      logGroup: notifLogGroup,
      filterPattern: logs.FilterPattern.literal('[time, request_id, level = "ERROR", msg = "*Error*notification*"]'),
      metricNamespace: 'PushNotifications',
      metricName: 'NotificationError',
      metricValue: '1',
      defaultValue: 0,
    });

    new logs.MetricFilter(this, 'InvalidTokenMetric', {
      logGroup: notifLogGroup,
      filterPattern: logs.FilterPattern.literal('[time, request_id, level, msg = "*Invalid*token*"]'),
      metricNamespace: 'PushNotifications',
      metricName: 'InvalidTokens',
      metricValue: '1',
      defaultValue: 0,
    });

    new logs.MetricFilter(this, 'TokenRegistrationSuccessMetric', {
      logGroup: tokenLogGroup,
      filterPattern: logs.FilterPattern.literal('[time, request_id, level = "INFO", msg = "*token registered successfully*"]'),
      metricNamespace: 'PushNotifications',
      metricName: 'TokenRegistrationSuccess',
      metricValue: '1',
      defaultValue: 0,
    });

    new logs.MetricFilter(this, 'TokenRegistrationErrorMetric', {
      logGroup: tokenLogGroup,
      filterPattern: logs.FilterPattern.literal('[time, request_id, level = "ERROR", msg = "*Error registering token*"]'),
      metricNamespace: 'PushNotifications',
      metricName: 'TokenRegistrationError',
      metricValue: '1',
      defaultValue: 0,
    });


    // ─── Cognito Identity Pool ───────────────────────────────────────────────
    // Issues temporary AWS credentials to authenticated users so Flutter apps
    // can directly call S3 (attachments), Pinpoint (analytics), AppSync (chat).
    const identityPool = new cognito.CfnIdentityPool(this, 'IdentityPool', {
      identityPoolName: `${prefix.replace(/-/g, '_')}_identity_pool`,
      allowUnauthenticatedIdentities: false,
      cognitoIdentityProviders: [{
        clientId: userPoolClientId,
        providerName: userPoolProviderName,
        serverSideTokenCheck: true,
      }],
    });
    this.identityPoolId = identityPool.ref;

    // Authenticated IAM role — Cognito signed-in users get these AWS permissions
    const authenticatedRole = new iam.Role(this, 'IdentityPoolAuthRole', {
      assumedBy: new iam.FederatedPrincipal(
        'cognito-identity.amazonaws.com',
        {
          StringEquals: { 'cognito-identity.amazonaws.com:aud': identityPool.ref },
          'ForAnyValue:StringLike': { 'cognito-identity.amazonaws.com:amr': 'authenticated' },
        },
        'sts:AssumeRoleWithWebIdentity',
      ),
    });
    // S3: scoped to the user's own cognito sub prefix
    authenticatedRole.addToPolicy(new iam.PolicyStatement({
      sid: 'S3OwnUploads',
      actions: ['s3:PutObject', 's3:GetObject', 's3:DeleteObject'],
      resources: [attachmentsBucket.arnForObjects('private/${cognito-identity.amazonaws.com:sub}/*')],
    }));
    // Pinpoint: analytics recording + device endpoint registration
    authenticatedRole.addToPolicy(new iam.PolicyStatement({
      sid: 'PinpointAccess',
      actions: [
        'mobiletargeting:PutEvents',
        'mobiletargeting:UpdateEndpoint',
        'mobiletargeting:GetUserEndpoints',
      ],
      resources: [
        `arn:aws:mobiletargeting:${this.region}:${this.account}:apps/${this.pinpointAppId}`,
        `arn:aws:mobiletargeting:${this.region}:${this.account}:apps/${this.pinpointAppId}/*`,
      ],
    }));
    // AppSync Events: connect + subscribe on chat channels (notifications/ is backend-only now)
    authenticatedRole.addToPolicy(new iam.PolicyStatement({
      sid: 'AppSyncSubscribe',
      actions: ['appsync:EventConnect', 'appsync:EventSubscribe'],
      resources: [`arn:aws:appsync:${this.region}:${this.account}:apis/${this.appSyncApiId}/*`],
    }));

    // Unauthenticated role — no guest access
    const unauthRole = new iam.Role(this, 'IdentityPoolUnauthRole', {
      assumedBy: new iam.FederatedPrincipal(
        'cognito-identity.amazonaws.com',
        {
          StringEquals: { 'cognito-identity.amazonaws.com:aud': identityPool.ref },
          'ForAnyValue:StringLike': { 'cognito-identity.amazonaws.com:amr': 'unauthenticated' },
        },
        'sts:AssumeRoleWithWebIdentity',
      ),
    });

    new cognito.CfnIdentityPoolRoleAttachment(this, 'IdentityPoolRoles', {
      identityPoolId: identityPool.ref,
      roles: {
        authenticated: authenticatedRole.roleArn,
        unauthenticated: unauthRole.roleArn,
      },
    });

    new cdk.CfnOutput(this, 'IdentityPoolId', {
      value: this.identityPoolId,
      exportName: `${environment}-identity-pool-id`,
      description: 'Cognito Identity Pool ID — update amplifyconfiguration.dart CredentialsProvider.CognitoIdentity.Default.PoolId',
    });

    // ─── Stack Outputs ────────────────────────────────────────────────────────
    new cdk.CfnOutput(this, 'ChatMessagesTableName', {
      value: chatMessagesTable.tableName,
      exportName: `${environment}-chat-messages-table`,
    });
    new cdk.CfnOutput(this, 'DeviceTokensTableName', {
      value: deviceTokensTable.tableName,
      exportName: `${environment}-device-tokens-table`,
    });
    new cdk.CfnOutput(this, 'UserEndpointsTableName', {
      value: userEndpointsTable.tableName,
      exportName: `${environment}-user-endpoints-table`,
    });
    new cdk.CfnOutput(this, 'AttachmentsBucketName', {
      value: attachmentsBucket.bucketName,
      exportName: `${environment}-attachments-bucket`,
    });
  }
}
