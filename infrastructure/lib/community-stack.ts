import * as cdk from 'aws-cdk-lib';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as sqs from 'aws-cdk-lib/aws-sqs';
import * as sns from 'aws-cdk-lib/aws-sns';
import * as kms from 'aws-cdk-lib/aws-kms';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as apigwv2 from 'aws-cdk-lib/aws-apigatewayv2';
import * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager';
import * as backup from 'aws-cdk-lib/aws-backup';
import { Construct } from 'constructs';
import { EnvironmentConfig } from '../config/environment';

export interface CommunityStackProps extends cdk.StackProps {
  environment: string;
  config: EnvironmentConfig;
  httpApiId: string; // plain string — avoids cross-stack circular dependency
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

  constructor(scope: Construct, id: string, props: CommunityStackProps) {
    super(scope, id, props);

    const { environment, config, httpApiId } = props;
    const isProd = environment === 'prod';
    const isNonDev = environment === 'staging' || isProd;
    const prefix = `telehealth-${environment}`;

    // ─── KMS Key ─────────────────────────────────────────────────────────────
    const communityKey = new kms.Key(this, 'CommunitySecretsKey', {
      alias: `alias/${prefix}-community-secrets`,
      description: `KMS key for community services secrets - ${environment}`,
      enableKeyRotation: true,
      removalPolicy: isNonDev ? cdk.RemovalPolicy.RETAIN : cdk.RemovalPolicy.DESTROY,
    });

    // ─── Secrets Manager ─────────────────────────────────────────────────────
    const fcmSecret = new secretsmanager.Secret(this, 'FcmServerKeySecret', {
      secretName: `telehealth/${environment}/push-notifications/fcm-server-key`,
      description: 'FCM server key for Android push notifications',
      encryptionKey: communityKey,
      generateSecretString: {
        secretStringTemplate: JSON.stringify({ serverKey: '', senderId: '', projectId: '' }),
        generateStringKey: '_placeholder',
      },
    });

    const apnsSecret = new secretsmanager.Secret(this, 'ApnsCredentialsSecret', {
      secretName: `telehealth/${environment}/push-notifications/apns-credentials`,
      description: 'APNs credentials for iOS push notifications',
      encryptionKey: communityKey,
      generateSecretString: {
        secretStringTemplate: JSON.stringify({ teamId: '', keyId: '', bundleId: '', privateKey: '' }),
        generateStringKey: '_placeholder',
      },
    });

    new secretsmanager.Secret(this, 'ZoomSdkCredentialsSecret', {
      secretName: `telehealth/${environment}/video-calls/zoom-sdk-credentials`,
      description: 'Zoom SDK credentials for video calls',
      encryptionKey: communityKey,
      generateSecretString: {
        secretStringTemplate: JSON.stringify({ sdkKey: '', sdkSecret: '', accountId: '' }),
        generateStringKey: '_placeholder',
      },
    });

    new secretsmanager.Secret(this, 'ThirdPartyApiKeysSecret', {
      secretName: `telehealth/${environment}/api-keys/third-party`,
      description: 'Third-party API keys (Razorpay, Twilio, SendGrid)',
      encryptionKey: communityKey,
      generateSecretString: {
        secretStringTemplate: JSON.stringify({
          razorpayKeyId: '', razorpayKeySecret: '',
          twilioAccountSid: '', twilioAuthToken: '',
          sendgridApiKey: '',
        }),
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
      tableName: `${prefix}-chat-messages`,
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
      tableName: `${prefix}-conversations`,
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

    const deviceTokensTable = new dynamodb.Table(this, 'DeviceTokensTable', {
      tableName: `${prefix}-device-tokens`,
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
      tableName: `${prefix}-user-endpoints`,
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
      tableName: `${prefix}-notification-deliveries`,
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

    // ─── S3 Attachments Bucket ────────────────────────────────────────────────
    const attachmentsBucket = new s3.Bucket(this, 'AttachmentsBucket', {
      bucketName: config.community.attachmentsBucketName,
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
    });

    // ─── SQS Dead-Letter Queues ───────────────────────────────────────────────
    this.chatHandlerDlq = new sqs.Queue(this, 'ChatHandlerDlq', {
      queueName: `${prefix}-chat-handler-dlq`,
      encryptionMasterKey: communityKey,
      retentionPeriod: cdk.Duration.days(14),
    });

    this.notificationHandlerDlq = new sqs.Queue(this, 'NotificationHandlerDlq', {
      queueName: `${prefix}-notification-handler-dlq`,
      encryptionMasterKey: communityKey,
      retentionPeriod: cdk.Duration.days(14),
    });

    this.tokenManagerDlq = new sqs.Queue(this, 'TokenManagerDlq', {
      queueName: `${prefix}-token-manager-dlq`,
      encryptionMasterKey: communityKey,
      retentionPeriod: cdk.Duration.days(14),
    });

    // ─── SNS Push Notification Events Topic ───────────────────────────────────
    new sns.Topic(this, 'PushNotificationEventsTopic', {
      topicName: `${prefix}-push-notification-events`,
      masterKey: communityKey,
      displayName: `Telehealth Push Notification Events - ${environment.toUpperCase()}`,
    });

    // ─── IAM Roles ────────────────────────────────────────────────────────────
    const logRetentionDays = config.lambda.logRetention;

    // Chat Handler Role
    const chatHandlerRole = new iam.Role(this, 'ChatHandlerRole', {
      roleName: `${prefix}-chat-handler-role`,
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
      ],
    }));
    chatHandlerRole.addToPolicy(new iam.PolicyStatement({
      actions: ['appsync:EventPublish'],
      resources: [`arn:aws:appsync:${this.region}:${this.account}:apis/${config.community.appSyncApiId}/*`],
    }));
    chatHandlerRole.addToPolicy(new iam.PolicyStatement({
      actions: ['sqs:SendMessage'],
      resources: [this.chatHandlerDlq.queueArn],
    }));
    communityKey.grantDecrypt(chatHandlerRole);

    // Notification Handler Role
    const notificationHandlerRole = new iam.Role(this, 'NotificationHandlerRole', {
      roleName: `${prefix}-notification-handler-role`,
      assumedBy: new iam.ServicePrincipal('lambda.amazonaws.com'),
      managedPolicies: [
        iam.ManagedPolicy.fromAwsManagedPolicyName('service-role/AWSLambdaBasicExecutionRole'),
      ],
    });
    notificationHandlerRole.addToPolicy(new iam.PolicyStatement({
      actions: ['mobiletargeting:SendMessages', 'mobiletargeting:GetEndpoint', 'mobiletargeting:UpdateEndpoint', 'mobiletargeting:GetUserEndpoints'],
      resources: [
        `arn:aws:mobiletargeting:${this.region}:${this.account}:apps/${config.community.endUserMessagingAppId}`,
        `arn:aws:mobiletargeting:${this.region}:${this.account}:apps/${config.community.endUserMessagingAppId}/*`,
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
      roleName: `${prefix}-token-manager-role`,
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
        `arn:aws:mobiletargeting:${this.region}:${this.account}:apps/${config.community.endUserMessagingAppId}`,
        `arn:aws:mobiletargeting:${this.region}:${this.account}:apps/${config.community.endUserMessagingAppId}/*`,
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
      roleName: `${prefix}-device-token-storage-role`,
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

    // chat-handler (Node.js 20.x, event-driven via AppSync)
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
        APPSYNC_API_ID: config.community.appSyncApiId,
        // Full HTTPS endpoint required by the handler for SigV4-signed HTTP calls
        APPSYNC_EVENT_ENDPOINT: `https://${config.community.appSyncApiId}.appsync-api.${config.region}.amazonaws.com/event`,
      },
      deadLetterQueue: this.chatHandlerDlq,
      logRetention,
      tracing: config.lambda.enableXRay ? lambda.Tracing.ACTIVE : lambda.Tracing.DISABLED,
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
        END_USER_MESSAGING_APP_ID: config.community.endUserMessagingAppId,
        PINPOINT_APP_ID: config.community.endUserMessagingAppId,
        FCM_SECRET_ARN: fcmSecret.secretArn,
        APNS_SECRET_ARN: apnsSecret.secretArn,
      },
      deadLetterQueue: this.notificationHandlerDlq,
      logRetention,
      tracing: config.lambda.enableXRay ? lambda.Tracing.ACTIVE : lambda.Tracing.DISABLED,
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
        END_USER_MESSAGING_APP_ID: config.community.endUserMessagingAppId,
        PINPOINT_APP_ID: config.community.endUserMessagingAppId,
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
        END_USER_MESSAGING_APP_ID: config.community.endUserMessagingAppId,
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

    // ─── AppSync Service Role ─────────────────────────────────────────────────
    const appSyncServiceRole = new iam.Role(this, 'AppSyncServiceRole', {
      roleName: `${prefix}-appsync-service-role`,
      assumedBy: new iam.ServicePrincipal('appsync.amazonaws.com'),
    });
    appSyncServiceRole.addToPolicy(new iam.PolicyStatement({
      actions: ['lambda:InvokeFunction'],
      resources: [this.chatHandlerFn.functionArn],
    }));
    appSyncServiceRole.addToPolicy(new iam.PolicyStatement({
      actions: ['logs:CreateLogGroup', 'logs:CreateLogStream', 'logs:PutLogEvents'],
      resources: ['*'],
    }));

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
