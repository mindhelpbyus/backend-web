import * as cdk from 'aws-cdk-lib';
import * as rds from 'aws-cdk-lib/aws-rds';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as logs from 'aws-cdk-lib/aws-logs';
import { Construct } from 'constructs';
import { EnvironmentConfig } from '../config/environment';

export interface RdsStackProps extends cdk.StackProps {
  environment: string;
  config: EnvironmentConfig;
  vpc: ec2.Vpc;
}

export class RdsStack extends cdk.Stack {
  public readonly database: rds.DatabaseInstance;
  public readonly proxy: rds.DatabaseProxy;
  public readonly secret: secretsmanager.Secret;
  public readonly securityGroup: ec2.SecurityGroup;

  constructor(scope: Construct, id: string, props: RdsStackProps) {
    super(scope, id, props);

    const { environment, config, vpc } = props;

    // Create security group for RDS
    this.securityGroup = new ec2.SecurityGroup(this, 'RdsSecurityGroup', {
      vpc,
      description: 'Security group for RDS PostgreSQL database',
      allowAllOutbound: true,
    });

    // Allow Lambda functions to connect to RDS
    this.securityGroup.addIngressRule(
      ec2.Peer.ipv4(vpc.cidrBlock),
      ec2.Port.tcp(5432),
      'Allow PostgreSQL access from VPC'
    );

    // Create database credentials secret
    this.secret = new secretsmanager.Secret(this, 'RdsSecret', {
      secretName: `telehealth/rds/${environment}`,
      description: 'RDS PostgreSQL credentials for Telehealth',
      generateSecretString: {
        secretStringTemplate: JSON.stringify({
          username: 'postgres',
        }),
        generateStringKey: 'password',
        passwordLength: 32,
        excludeCharacters: '"@/\\',
      },
    });

    // Create RDS PostgreSQL instance
    this.database = new rds.DatabaseInstance(this, 'TelehealthDatabase', {
      engine: rds.DatabaseInstanceEngine.postgres({
        version: rds.PostgresEngineVersion.VER_15_3,
      }),
      instanceType: ec2.InstanceType.of(
        ec2.InstanceClass.T3,
        ec2.InstanceSize.MICRO
      ),
      credentials: rds.Credentials.fromSecret(this.secret),
      databaseName: 'telehealth_db',
      vpc,
      vpcSubnets: {
        subnetType: ec2.SubnetType.PRIVATE_WITH_EGRESS,
      },
      securityGroups: [this.securityGroup],
      multiAz: environment === 'prod',
      allocatedStorage: 100,
      storageType: rds.StorageType.GP3,
      storageEncrypted: true,
      enableCloudwatchLogsExports: ['postgresql'],
      backupRetention: cdk.Duration.days(environment === 'prod' ? 30 : 7),
      preferredBackupWindow: '03:00-04:00',
      preferredMaintenanceWindow: 'sun:04:00-sun:05:00',
      enableIamAuthentication: true,
      enablePerformanceInsights: environment === 'prod',
      performanceInsightRetention: environment === 'prod'
        ? cdk.Duration.days(7)
        : undefined,
      removalPolicy: environment === 'prod'
        ? cdk.RemovalPolicy.SNAPSHOT
        : cdk.RemovalPolicy.DESTROY,
      deletionProtection: environment === 'prod',
      publiclyAccessible: false,
      autoMinorVersionUpgrade: true,
      parameterGroup: new rds.ParameterGroup(this, 'RdsParameterGroup', {
        engine: rds.DatabaseInstanceEngine.postgres({
          version: rds.PostgresEngineVersion.VER_15_3,
        }),
        parameters: {
          'log_statement': 'all',
          'log_duration': '1',
          'log_min_duration_statement': '1000',
          'shared_preload_libraries': 'pg_stat_statements',
          'max_connections': '200',
        },
      }),
    });

    // Create RDS Proxy for Lambda connection pooling
    this.proxy = this.database.addProxy('RdsProxy', {
      borrowTimeout: cdk.Duration.seconds(120),
      maxIdleConnections: 5,
      maxConnections: 100,
      sessionPinningFilters: ['EXCLUDE_VARIABLE_SETS'],
      secrets: [this.secret],
      vpc,
      vpcSubnets: {
        subnetType: ec2.SubnetType.PRIVATE_WITH_EGRESS,
      },
      securityGroups: [this.securityGroup],
      requireTls: true,
      iamAuth: true,
      debugLogging: environment !== 'prod',
    });

    // Create CloudWatch Log Group for RDS logs
    new logs.LogGroup(this, 'RdsLogGroup', {
      logGroupName: `/aws/rds/telehealth/${environment}`,
      retention: logs.RetentionDays.ONE_MONTH,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    });

    // Output the connection details
    new cdk.CfnOutput(this, 'RdsEndpoint', {
      value: this.database.dbInstanceEndpointAddress,
      exportName: `${environment}-rds-endpoint`,
      description: 'RDS Database Endpoint',
    });

    new cdk.CfnOutput(this, 'RdsProxyEndpoint', {
      value: this.proxy.endpoint,
      exportName: `${environment}-rds-proxy-endpoint`,
      description: 'RDS Proxy Endpoint for Lambda connections',
    });

    new cdk.CfnOutput(this, 'RdsSecretArn', {
      value: this.secret.secretArn,
      exportName: `${environment}-rds-secret-arn`,
      description: 'ARN of RDS credentials secret',
    });

    new cdk.CfnOutput(this, 'RdsSecurityGroupId', {
      value: this.securityGroup.securityGroupId,
      exportName: `${environment}-rds-security-group-id`,
      description: 'Security Group ID for RDS',
    });
  }

  /**
   * Grant Lambda function access to RDS database for client, therapist, and appointment operations
   */
  grantLambdaAccess(lambdaRole: iam.IRole): void {
    // Grant secret read access for database credentials
    this.secret.grantRead(lambdaRole);

    // Grant RDS IAM authentication for secure database connections
    lambdaRole.addToPrincipalPolicy(
      new iam.PolicyStatement({
        sid: 'RdsIamAuthentication',
        effect: iam.Effect.ALLOW,
        actions: ['rds-db:connect'],
        resources: [
          `arn:aws:rds:${this.stack.region}:${this.stack.account}:db:${this.database.instanceIdentifier}`,
        ],
      })
    );

    // Allow security group ingress
    this.securityGroup.addIngressRule(
      ec2.Peer.securityGroupId(lambdaRole.node.id),
      ec2.Port.tcp(5432),
      'Allow Lambda to connect to RDS'
    );
  }
}
