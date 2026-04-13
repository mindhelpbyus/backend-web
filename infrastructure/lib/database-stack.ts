import * as cdk from 'aws-cdk-lib';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as rds from 'aws-cdk-lib/aws-rds';
import * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as events from 'aws-cdk-lib/aws-events';
import * as targets from 'aws-cdk-lib/aws-events-targets';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as logs from 'aws-cdk-lib/aws-logs';

import { Construct } from 'constructs';
import { EnvironmentConfig } from '../config/environment';

export interface DatabaseStackProps extends cdk.StackProps {
  environment: string;
  config: EnvironmentConfig;
}

export class DatabaseStack extends cdk.Stack {
  // RDS PostgreSQL
  public readonly vpc: ec2.Vpc;
  public readonly rdsInstance: rds.DatabaseInstance;
  // RDS Proxy — prod only (Phase 2.1: removed from dev/staging, saves ~$22/mo per env)
  public readonly rdsProxy?: rds.DatabaseProxy;
  public readonly dbCredentials: secretsmanager.Secret;
  public readonly lambdaSecurityGroup: ec2.SecurityGroup;



  constructor(scope: Construct, id: string, props: DatabaseStackProps) {
    super(scope, id, props);

    const { environment, config } = props;

    // -------------------------------------------------------
    // VPC
    // -------------------------------------------------------
    // -------------------------------------------------------
    // Phase 3.2: NAT Provider — Instance in dev, Gateway elsewhere
    // NAT Gateway: ~$32/mo fixed + $0.045/GB data processing
    // t4g.nano NAT Instance: ~$3.50/mo — saves ~$28/mo in dev
    // Staging and prod keep managed NAT Gateway for reliability and bandwidth.
    // -------------------------------------------------------
    const natProvider = environment === 'dev'
      ? ec2.NatProvider.instance({
          instanceType: new ec2.InstanceType('t3.nano'),
          // Lookup the publicly verified fck-nat AMI (ensure strictly x86_64 for t3.nano)
          machineImage: ec2.MachineImage.lookup({
            name: 'fck-nat-al2023-*-x86_64-ebs',
            owners: ['568608671756'],
          }),
        })
      : ec2.NatProvider.gateway();

    this.vpc = new ec2.Vpc(this, 'TelehealthVpc', {
      vpcName: `telehealth-vpc-${environment}`,
      maxAzs: 2,
      natGateways: 1,
      natGatewayProvider: natProvider,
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
    // Phase 2.2: Gateway VPC Endpoints (FREE — no hourly charge)
    // Eliminates NAT data processing charges for S3 and DynamoDB
    // which are the highest-volume AWS service calls from Lambdas.
    // These are Gateway-type endpoints (not Interface), so they have
    // ZERO cost and only add a private route to the routing tables.
    // -------------------------------------------------------
    this.vpc.addGatewayEndpoint('S3Endpoint', {
      service: ec2.GatewayVpcEndpointAwsService.S3,
    });

    this.vpc.addGatewayEndpoint('DynamoDbEndpoint', {
      service: ec2.GatewayVpcEndpointAwsService.DYNAMODB,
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
        version: rds.PostgresEngineVersion.of('16.6', '16'),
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
      // Phase 1: RDS log export only in prod — dev/staging generates significant
      // CloudWatch log volume with no operational benefit.
      cloudwatchLogsExports: environment === 'prod' ? ['postgresql'] : [],
      monitoringInterval: cdk.Duration.seconds(60),
      storageEncrypted: true,
      autoMinorVersionUpgrade: true,
    });

    // -------------------------------------------------------
    // RDS Proxy (connection pooling) — prod ONLY
    // Phase 2.1: Removed from dev and staging.
    //   - Proxy cost: ~$22/mo fixed per environment
    //   - Dev/staging Lambda concurrency is low enough that direct RDS
    //     connections are safe with connection_limit=1 on the Prisma URL.
    //   - Prod keeps the proxy for burst concurrency protection.
    // -------------------------------------------------------
    if (environment === 'prod') {
      this.rdsProxy = new rds.DatabaseProxy(this, 'TelehealthProxy', {
        proxyTarget: rds.ProxyTarget.fromInstance(this.rdsInstance),
        secrets: [this.dbCredentials],
        vpc: this.vpc,
        vpcSubnets: { subnetType: ec2.SubnetType.PRIVATE_ISOLATED },
        securityGroups: [rdsSecurityGroup],
        requireTLS: false,
        dbProxyName: `telehealth-proxy-${environment}`,
      });
    }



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

    new cdk.CfnOutput(this, 'DBSecretArn', {
      value: this.dbCredentials.secretArn,
      exportName: `${environment}-db-secret-arn`,
    });

    // Proxy endpoint output — only when proxy exists (prod only)
    if (this.rdsProxy) {
      new cdk.CfnOutput(this, 'RdsProxyEndpoint', {
        value: this.rdsProxy.endpoint,
        exportName: `${environment}-rds-proxy-endpoint`,
      });
    }

    // -------------------------------------------------------
    // Dev RDS Auto-Stop/Start Schedule (Phase 2.5)
    // Stop at 12:00 AM PST = 07:00 UTC daily
    // Start at  9:00 AM PST = 16:00 UTC daily
    // Saves ~70% of RDS compute (~$8/mo on t3.micro)
    // Note: AWS RDS auto-restarts a stopped instance after 7 days max;
    //       the start rule fires before that threshold.
    // -------------------------------------------------------
    if (environment === 'dev') {
      // Shared IAM role for both scheduler Lambdas
      const rdsScheduleRole = new iam.Role(this, 'RdsScheduleRole', {
        roleName: `telehealth-dev-rds-schedule-role`,
        assumedBy: new iam.ServicePrincipal('lambda.amazonaws.com'),
        managedPolicies: [
          iam.ManagedPolicy.fromAwsManagedPolicyName('service-role/AWSLambdaBasicExecutionRole'),
        ],
      });
      rdsScheduleRole.addToPolicy(new iam.PolicyStatement({
        actions: ['rds:StopDBInstance', 'rds:StartDBInstance', 'rds:DescribeDBInstances'],
        resources: [this.rdsInstance.instanceArn],
      }));

      // ── Stop Lambda ───────────────────────────────────────
      const rdsStopFn = new lambda.Function(this, 'RdsStopFunction', {
        functionName: `telehealth-dev-rds-stop`,
        runtime: lambda.Runtime.NODEJS_20_X,
        handler: 'index.handler',
        role: rdsScheduleRole,
        timeout: cdk.Duration.seconds(30),
        logGroup: new logs.LogGroup(this, 'RdsStopLogGroup', {
          logGroupName: `/aws/lambda/telehealth-dev-rds-stop`,
          retention: logs.RetentionDays.THREE_DAYS,
          removalPolicy: cdk.RemovalPolicy.DESTROY,
        }),
        environment: {
          DB_INSTANCE_ID: this.rdsInstance.instanceIdentifier,
        },
        code: lambda.Code.fromInline(`
const { RDSClient, StopDBInstanceCommand } = require('@aws-sdk/client-rds');
const client = new RDSClient({});
exports.handler = async () => {
  const id = process.env.DB_INSTANCE_ID;
  console.log('Stopping dev RDS:', id);
  try {
    await client.send(new StopDBInstanceCommand({ DBInstanceIdentifier: id }));
    console.log('Stop command sent successfully');
  } catch (e) {
    if (e.name === 'InvalidDBInstanceState') {
      console.log('Already stopped or stopping — skipping:', e.message);
    } else { throw e; }
  }
};
        `),
      });

      // ── Start Lambda ──────────────────────────────────────
      const rdsStartFn = new lambda.Function(this, 'RdsStartFunction', {
        functionName: `telehealth-dev-rds-start`,
        runtime: lambda.Runtime.NODEJS_20_X,
        handler: 'index.handler',
        role: rdsScheduleRole,
        timeout: cdk.Duration.seconds(30),
        logGroup: new logs.LogGroup(this, 'RdsStartLogGroup', {
          logGroupName: `/aws/lambda/telehealth-dev-rds-start`,
          retention: logs.RetentionDays.THREE_DAYS,
          removalPolicy: cdk.RemovalPolicy.DESTROY,
        }),
        environment: {
          DB_INSTANCE_ID: this.rdsInstance.instanceIdentifier,
        },
        code: lambda.Code.fromInline(`
const { RDSClient, StartDBInstanceCommand } = require('@aws-sdk/client-rds');
const client = new RDSClient({});
exports.handler = async () => {
  const id = process.env.DB_INSTANCE_ID;
  console.log('Starting dev RDS:', id);
  try {
    await client.send(new StartDBInstanceCommand({ DBInstanceIdentifier: id }));
    console.log('Start command sent successfully');
  } catch (e) {
    if (e.name === 'InvalidDBInstanceState') {
      console.log('Already running or starting — skipping:', e.message);
    } else { throw e; }
  }
};
        `),
      });

      // ── EventBridge Rules ─────────────────────────────────
      // All times UTC. PST = UTC-7 (PDT). Adjust for DST by reviewing seasonally.
      //   12:00 AM PST = 07:00 UTC  →  STOP
      //    9:00 AM PST = 16:00 UTC  →  START

      new events.Rule(this, 'RdsStopRule', {
        ruleName: `telehealth-dev-rds-stop`,
        description: 'Stop dev RDS at 12:00 AM PST (07:00 UTC) every day',
        schedule: events.Schedule.cron({
          minute: '0',
          hour: '7',    // 07:00 UTC = 12:00 AM PST
          day: '*',
          month: '*',
          year: '*',
        }),
        targets: [new targets.LambdaFunction(rdsStopFn, { retryAttempts: 2 })],
      });

      new events.Rule(this, 'RdsStartRule', {
        ruleName: `telehealth-dev-rds-start`,
        description: 'Start dev RDS at 9:00 AM PST (16:00 UTC) every day',
        schedule: events.Schedule.cron({
          minute: '0',
          hour: '16',   // 16:00 UTC = 9:00 AM PST
          day: '*',
          month: '*',
          year: '*',
        }),
        targets: [new targets.LambdaFunction(rdsStartFn, { retryAttempts: 2 })],
      });

      new cdk.CfnOutput(this, 'RdsScheduleInfo', {
        value: 'Stop: 12:00 AM PST (07:00 UTC) | Start: 9:00 AM PST (16:00 UTC) | Daily',
        description: 'Dev RDS auto-stop/start schedule',
      });
    }
  }
}