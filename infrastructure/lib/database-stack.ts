import * as cdk from 'aws-cdk-lib';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as rds from 'aws-cdk-lib/aws-rds';
import * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import { Construct } from 'constructs';
import { EnvironmentConfig, getTableName } from '../config/environment';

export interface DatabaseStackProps extends cdk.StackProps {
  environment: string;
  config: EnvironmentConfig;
}

export class DatabaseStack extends cdk.Stack {
  // RDS PostgreSQL
  public readonly vpc: ec2.Vpc;
  public readonly rdsInstance: rds.DatabaseInstance;
  public readonly rdsProxy: rds.DatabaseProxy;
  public readonly dbCredentials: secretsmanager.Secret;
  public readonly lambdaSecurityGroup: ec2.SecurityGroup;

  // DynamoDB (chatbot/websocket only)
  public readonly chatSessionsTable: dynamodb.Table;
  public readonly websocketConnectionsTable: dynamodb.Table;

  constructor(scope: Construct, id: string, props: DatabaseStackProps) {
    super(scope, id, props);

    const { environment, config } = props;

    // -------------------------------------------------------
    // VPC
    // -------------------------------------------------------
    this.vpc = new ec2.Vpc(this, 'TelehealthVpc', {
      vpcName: `telehealth-vpc-${environment}`,
      maxAzs: 2,
      natGateways: 1,
      subnetConfiguration: [
        {
          name: 'public',
          subnetType: ec2.SubnetType.PUBLIC,
          cidrMask: 24,
        },
        {
          name: 'private',
          subnetType: ec2.SubnetType.PRIVATE_WITH_EGRESS,
          cidrMask: 24,
        },
        {
          name: 'isolated',
          subnetType: ec2.SubnetType.PRIVATE_ISOLATED,
          cidrMask: 24,
        },
      ],
    });

    // -------------------------------------------------------
    // Security Groups
    // -------------------------------------------------------
    const rdsSecurityGroup = new ec2.SecurityGroup(this, 'RdsSecurityGroup', {
      vpc: this.vpc,
      securityGroupName: `telehealth-rds-sg-${environment}`,
      description: 'Security group for RDS PostgreSQL',
      allowAllOutbound: false,
    });

    this.lambdaSecurityGroup = new ec2.SecurityGroup(this, 'LambdaSecurityGroup', {
      vpc: this.vpc,
      securityGroupName: `telehealth-lambda-sg-${environment}`,
      description: 'Security group for Lambda functions',
      allowAllOutbound: true,
    });

    // Allow Lambda → RDS on port 5432
    rdsSecurityGroup.addIngressRule(
      this.lambdaSecurityGroup,
      ec2.Port.tcp(5432),
      'Allow Lambda to connect to RDS PostgreSQL'
    );

    // -------------------------------------------------------
    // RDS Credentials (Secrets Manager)
    // -------------------------------------------------------
    this.dbCredentials = new secretsmanager.Secret(this, 'DatabaseCredentials', {
      secretName: config.secrets.databaseSecretName,
      description: `Database credentials for telehealth ${environment}`,
      generateSecretString: {
        secretStringTemplate: JSON.stringify({ username: 'postgres' }),
        generateStringKey: 'password',
        excludePunctuation: true,
        passwordLength: 32,
      },
    });

    // -------------------------------------------------------
    // RDS PostgreSQL Instance
    // -------------------------------------------------------
    const removalPolicy = config.rds.removalPolicy === 'DESTROY'
      ? cdk.RemovalPolicy.DESTROY
      : config.rds.removalPolicy === 'RETAIN'
        ? cdk.RemovalPolicy.RETAIN
        : cdk.RemovalPolicy.SNAPSHOT;

    this.rdsInstance = new rds.DatabaseInstance(this, 'TelehealthDatabase', {
      instanceIdentifier: `telehealth-db-${environment}`,
      engine: rds.DatabaseInstanceEngine.postgres({
        version: rds.PostgresEngineVersion.VER_15_4,
      }),
      instanceType: ec2.InstanceType.of(
        ec2.InstanceClass.T3,
        config.rds.instanceClass === 'db.t3.small' ? ec2.InstanceSize.SMALL : ec2.InstanceSize.MICRO
      ),
      vpc: this.vpc,
      vpcSubnets: { subnetType: ec2.SubnetType.PRIVATE_ISOLATED },
      securityGroups: [rdsSecurityGroup],
      credentials: rds.Credentials.fromSecret(this.dbCredentials),
      databaseName: 'telehealth_db',
      multiAz: config.rds.multiAz,
      allocatedStorage: config.rds.storageGb,
      maxAllocatedStorage: config.rds.maxStorageGb,
      backupRetention: cdk.Duration.days(config.rds.backupRetentionDays),
      deletionProtection: config.rds.deletionProtection,
      removalPolicy,
      cloudwatchLogsExports: ['postgresql'],
      monitoringInterval: cdk.Duration.seconds(60),
      storageEncrypted: true,
      autoMinorVersionUpgrade: true,
    });

    // -------------------------------------------------------
    // RDS Proxy (connection pooling for Lambda)
    // -------------------------------------------------------
    this.rdsProxy = new rds.DatabaseProxy(this, 'TelehealthProxy', {
      proxyTarget: rds.ProxyTarget.fromInstance(this.rdsInstance),
      secrets: [this.dbCredentials],
      vpc: this.vpc,
      vpcSubnets: { subnetType: ec2.SubnetType.PRIVATE_ISOLATED },
      securityGroups: [rdsSecurityGroup],
      requireTLS: false,
      dbProxyName: `telehealth-proxy-${environment}`,
    });

    // -------------------------------------------------------
    // DynamoDB Tables (chatbot/websocket only)
    // -------------------------------------------------------
    const dynamoRemovalPolicy = config.dynamodb.removalPolicy === 'DESTROY'
      ? cdk.RemovalPolicy.DESTROY
      : config.dynamodb.removalPolicy === 'RETAIN'
        ? cdk.RemovalPolicy.RETAIN
        : cdk.RemovalPolicy.SNAPSHOT;

    const dynamoBillingMode = config.dynamodb.billingMode === 'PAY_PER_REQUEST'
      ? dynamodb.BillingMode.PAY_PER_REQUEST
      : dynamodb.BillingMode.PROVISIONED;

    this.chatSessionsTable = new dynamodb.Table(this, 'ChatSessionsTable', {
      tableName: getTableName('chat-sessions', environment),
      partitionKey: {
        name: 'sessionId',
        type: dynamodb.AttributeType.STRING,
      },
      billingMode: dynamoBillingMode,
      pointInTimeRecovery: config.dynamodb.pointInTimeRecovery,
      removalPolicy: dynamoRemovalPolicy,
    });

    this.websocketConnectionsTable = new dynamodb.Table(this, 'WebSocketConnectionsTable', {
      tableName: getTableName('websocket-connections', environment),
      partitionKey: {
        name: 'connectionId',
        type: dynamodb.AttributeType.STRING,
      },
      billingMode: dynamoBillingMode,
      pointInTimeRecovery: config.dynamodb.pointInTimeRecovery,
      removalPolicy: dynamoRemovalPolicy,
    });

    // -------------------------------------------------------
    // Stack Outputs
    // -------------------------------------------------------
    new cdk.CfnOutput(this, 'VpcId', {
      value: this.vpc.vpcId,
      exportName: `${environment}-vpc-id`,
    });

    new cdk.CfnOutput(this, 'RdsEndpoint', {
      value: this.rdsInstance.dbInstanceEndpointAddress,
      exportName: `${environment}-rds-endpoint`,
    });

    new cdk.CfnOutput(this, 'RdsProxyEndpoint', {
      value: this.rdsProxy.endpoint,
      exportName: `${environment}-rds-proxy-endpoint`,
    });

    new cdk.CfnOutput(this, 'DBSecretArn', {
      value: this.dbCredentials.secretArn,
      exportName: `${environment}-db-secret-arn`,
    });

    new cdk.CfnOutput(this, 'ChatSessionsTableName', {
      value: this.chatSessionsTable.tableName,
      exportName: `${environment}-chat-sessions-table-name`,
    });

    new cdk.CfnOutput(this, 'WebSocketConnectionsTableName', {
      value: this.websocketConnectionsTable.tableName,
      exportName: `${environment}-websocket-connections-table-name`,
    });
  }
}