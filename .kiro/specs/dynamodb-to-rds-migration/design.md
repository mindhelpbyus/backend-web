# Design Document: DynamoDB to RDS Migration

## Overview

This design outlines the migration strategy from DynamoDB to Amazon RDS PostgreSQL using Prisma ORM for the telehealth backend system. **The approach preserves all existing API Gateway and Lambda function infrastructure**, only replacing the data access layer from DynamoDB operations to Prisma/RDS operations. The migration focuses on API-wise incremental migration with dual-write capabilities, ensuring zero downtime and easy rollback for each API endpoint while maintaining complete backward compatibility.

## Architecture

### High-Level Architecture (Infrastructure Preservation)

```mermaid
graph TB
    subgraph "EXISTING INFRASTRUCTURE (UNCHANGED)"
        AG[API Gateway]
        LF1[Doctor Basic Info Lambda]
        LF2[Doctor Profile Lambda]
        LF3[Consultation Services Lambda]
        LF4[Doctor Availability Lambda]
        LF5[Appointments Lambda]
        LF6[Patients Lambda]
    end
    
    subgraph "NEW DATA ACCESS LAYER"
        FF[Feature Flag Service]
        DWS[Dual Write Service]
        POR[Prisma ORM Layer]
        DDB[DynamoDB Client - EXISTING]
    end
    
    subgraph "NEW DATABASE INFRASTRUCTURE"
        RDSP[RDS Proxy]
        RDS[(RDS PostgreSQL - bedrockhealth schema)]
    end
    
    subgraph "EXISTING DATABASE"
        DynamoDB[(DynamoDB - EXISTING)]
    end
    
    subgraph "SUPPORTING INFRASTRUCTURE"
        VPC[VPC]
        SG[Security Groups]
        SM[Secrets Manager]
        CW[CloudWatch]
    end
    
    AG --> LF1
    AG --> LF2
    AG --> LF3
    AG --> LF4
    AG --> LF5
    AG --> LF6
    
    LF1 --> FF
    LF2 --> FF
    LF3 --> FF
    LF4 --> FF
    LF5 --> FF
    LF6 --> FF
    
    FF --> DWS
    FF --> POR
    FF --> DDB
    
    DWS --> POR
    DWS --> DDB
    
    POR --> RDSP
    RDSP --> RDS
    DDB --> DynamoDB
    
    RDSP -.-> VPC
    RDS -.-> VPC
    VPC -.-> SG
    POR -.-> SM
    RDS -.-> CW
```

### Key Preservation Points:
- **API Gateway**: All existing routes, methods, and configurations remain unchanged
- **Lambda Functions**: Same function names, environment variables, and deployment packages
- **API Contracts**: All request/response formats remain identical
- **Authentication/Authorization**: Existing security mechanisms unchanged
- **Monitoring/Logging**: Current CloudWatch logs and metrics continue working
- **Deployment Process**: Same SAM/CDK deployment workflows

### Migration Strategy Flow (Infrastructure Preservation)

```mermaid
graph LR
    subgraph "Phase 1: Add RDS Infrastructure"
        P1A[Deploy RDS + Proxy]
        P1B[Add Prisma Dependencies]
        P1C[Add Feature Flags]
    end
    
    subgraph "Phase 2: Per-API Migration"
        P2A[Enable Feature Flag for API X]
        P2B[Start Dual Write for API X]
        P2C[Validate Data Consistency]
        P2D[Switch Read Traffic to RDS]
        P2E[Stop DynamoDB Writes for API X]
    end
    
    subgraph "Phase 3: Cleanup (Optional)"
        P3A[Remove Dual Write Code]
        P3B[Remove Feature Flags]
        P3C[Archive DynamoDB Tables]
    end
    
    P1A --> P1B
    P1B --> P1C
    P1C --> P2A
    P2A --> P2B
    P2B --> P2C
    P2C --> P2D
    P2D --> P2E
    P2E --> P3A
    P3A --> P3B
    P3B --> P3C
    
    note1[Repeat Phase 2 for each API endpoint]
    P2E -.-> note1
    note1 -.-> P2A
```

### Lambda Function Modification Strategy:
1. **Add Prisma dependencies** to existing Lambda packages
2. **Inject data access abstraction layer** without changing business logic
3. **Use feature flags** to control database routing per API endpoint
4. **Maintain existing error handling** and response formats
5. **Keep same environment variables** and configuration patterns

## CDK Infrastructure Components

### 1. VPC and Networking Configuration

The RDS database requires a VPC with proper subnet configuration for security and isolation:

```python
from aws_cdk import (
    aws_ec2 as ec2,
    aws_rds as rds,
    aws_secretsmanager as secretsmanager,
)

# Create VPC for RDS
vpc = ec2.Vpc(
    self, "TelehealthVPC",
    max_azs=2,  # Multi-AZ for high availability
    nat_gateways=1,
    subnet_configuration=[
        ec2.SubnetConfiguration(
            name="Public",
            subnet_type=ec2.SubnetType.PUBLIC,
            cidr_mask=24
        ),
        ec2.SubnetConfiguration(
            name="Private",
            subnet_type=ec2.SubnetType.PRIVATE_WITH_EGRESS,
            cidr_mask=24
        ),
        ec2.SubnetConfiguration(
            name="Isolated",
            subnet_type=ec2.SubnetType.PRIVATE_ISOLATED,
            cidr_mask=24
        )
    ]
)

# Security group for RDS
rds_security_group = ec2.SecurityGroup(
    self, "RDSSecurityGroup",
    vpc=vpc,
    description="Security group for RDS PostgreSQL",
    allow_all_outbound=True
)

# Security group for Lambda functions
lambda_security_group = ec2.SecurityGroup(
    self, "LambdaSecurityGroup",
    vpc=vpc,
    description="Security group for Lambda functions accessing RDS",
    allow_all_outbound=True
)

# Allow Lambda to connect to RDS on PostgreSQL port
rds_security_group.add_ingress_rule(
    peer=lambda_security_group,
    connection=ec2.Port.tcp(5432),
    description="Allow Lambda functions to connect to RDS"
)
```

### 2. RDS PostgreSQL Database

```python
# Create database credentials in Secrets Manager
db_credentials = secretsmanager.Secret(
    self, "DBCredentials",
    secret_name="telehealth/rds/credentials",
    generate_secret_string=secretsmanager.SecretStringGenerator(
        secret_string_template='{"username": "postgres"}',
        generate_string_key="password",
        exclude_punctuation=True,
        password_length=32
    )
)

# Create RDS PostgreSQL instance
rds_instance = rds.DatabaseInstance(
    self, "TelehealthRDS",
    engine=rds.DatabaseInstanceEngine.postgres(
        version=rds.PostgresEngineVersion.VER_15_4
    ),
    instance_type=ec2.InstanceType.of(
        ec2.InstanceClass.BURSTABLE3,
        ec2.InstanceSize.MEDIUM  # db.t3.medium
    ),
    vpc=vpc,
    vpc_subnets=ec2.SubnetSelection(
        subnet_type=ec2.SubnetType.PRIVATE_ISOLATED
    ),
    security_groups=[rds_security_group],
    credentials=rds.Credentials.from_secret(db_credentials),
    database_name="bedrockhealth",
    allocated_storage=20,
    max_allocated_storage=100,  # Enable storage autoscaling
    storage_encrypted=True,
    multi_az=True,  # High availability
    backup_retention=Duration.days(7),
    deletion_protection=True,  # Prevent accidental deletion
    removal_policy=RemovalPolicy.SNAPSHOT,  # Create snapshot on deletion
    cloudwatch_logs_exports=["postgresql"],  # Enable CloudWatch logs
    parameter_group=rds.ParameterGroup(
        self, "RDSParameterGroup",
        engine=rds.DatabaseInstanceEngine.postgres(
            version=rds.PostgresEngineVersion.VER_15_4
        ),
        parameters={
            "shared_preload_libraries": "pg_stat_statements",
            "log_statement": "all",
            "log_min_duration_statement": "1000",  # Log queries > 1s
        }
    )
)
```

### 3. RDS Proxy for Lambda Connection Pooling

```python
# Create RDS Proxy for efficient Lambda connection pooling
rds_proxy = rds.DatabaseProxy(
    self, "TelehealthRDSProxy",
    proxy_target=rds.ProxyTarget.from_instance(rds_instance),
    secrets=[db_credentials],
    vpc=vpc,
    vpc_subnets=ec2.SubnetSelection(
        subnet_type=ec2.SubnetType.PRIVATE_ISOLATED
    ),
    security_groups=[rds_security_group],
    db_proxy_name="telehealth-rds-proxy",
    require_tls=True,
    idle_client_timeout=Duration.minutes(30),
    max_connections_percent=90,
    max_idle_connections_percent=50
)

# Grant Lambda role access to RDS Proxy
rds_proxy.grant_connect(lambda_role, "postgres")
```

### 4. Lambda Environment Variables Update

All Lambda functions need updated environment variables to support both DynamoDB and RDS:

```python
# Common environment variables for all Lambdas
common_env = {
    # Existing DynamoDB tables (keep during migration)
    "CLIENTS_TABLE": clients_table.table_name,
    "THERAPISTS_TABLE": therapists_table.table_name,
    "APPOINTMENTS_TABLE": appointments_table.table_name,
    "THERAPIST_BASIC_INFO_TABLE": therapist_basic_info_table.table_name,
    "THERAPIST_PROFILE_TABLE": therapist_profile_table.table_name,
    "CONSULTATION_SERVICES_TABLE": consultation_services_table.table_name,
    "THERAPIST_AVAILABILITY_TABLE": therapist_availability_table.table_name,
    
    # New RDS configuration
    "DATABASE_URL": f"postgresql://postgres:{{resolve:secretsmanager:{db_credentials.secret_arn}:SecretString:password}}@{rds_proxy.endpoint}:5432/bedrockhealth",
    "RDS_PROXY_ENDPOINT": rds_proxy.endpoint,
    "DB_SECRET_ARN": db_credentials.secret_arn,
    
    # Feature flags for API-wise migration
    "USERS_RDS": "false",
    "THERAPIST_PROFILES_RDS": "false",
    "CLIENT_PROFILES_RDS": "false",
    "APPOINTMENTS_RDS": "false",
    "CLINICAL_NOTES_RDS": "false",
    "ORGANIZATIONS_RDS": "false",
    
    # Existing configuration
    "JWT_SECRET": "your-super-secret-jwt-key-change-in-production",
    "REGION": self.region,
    "NODE_ENV": "production",
    "LOG_LEVEL": "INFO"
}

# Update Lambda functions with VPC configuration and new environment variables
therapist_basic_info_lambda = _lambda.Function(
    self, "TherapistBasicInfoLambda",
    runtime=_lambda.Runtime.NODEJS_18_X,
    handler="dist/handler.handler",
    code=_lambda.Code.from_asset("../src/lambdas/therapist-basic-info"),
    role=lambda_role,
    timeout=Duration.seconds(30),
    memory_size=512,
    log_group=therapist_basic_info_log_group,
    vpc=vpc,  # Add VPC configuration
    vpc_subnets=ec2.SubnetSelection(
        subnet_type=ec2.SubnetType.PRIVATE_WITH_EGRESS
    ),
    security_groups=[lambda_security_group],  # Add security group
    environment={
        **common_env,
        "SERVICE_NAME": "therapist-basic-info"
    }
)
```

### 5. IAM Permissions for RDS Access

```python
# Grant Lambda role permissions for RDS and Secrets Manager
lambda_role.add_to_policy(iam.PolicyStatement(
    effect=iam.Effect.ALLOW,
    actions=[
        "rds-db:connect"
    ],
    resources=[
        f"arn:aws:rds-db:{self.region}:{self.account}:dbuser:*/*"
    ]
))

lambda_role.add_to_policy(iam.PolicyStatement(
    effect=iam.Effect.ALLOW,
    actions=[
        "secretsmanager:GetSecretValue",
        "secretsmanager:DescribeSecret"
    ],
    resources=[db_credentials.secret_arn]
))

# Grant access to VPC networking
lambda_role.add_to_policy(iam.PolicyStatement(
    effect=iam.Effect.ALLOW,
    actions=[
        "ec2:CreateNetworkInterface",
        "ec2:DescribeNetworkInterfaces",
        "ec2:DeleteNetworkInterface",
        "ec2:AssignPrivateIpAddresses",
        "ec2:UnassignPrivateIpAddresses"
    ],
    resources=["*"]
))
```

### 6. CloudWatch Monitoring for RDS

```python
# RDS CPU Utilization Alarm
cloudwatch.Alarm(
    self, "RDSCPUAlarm",
    alarm_name="TelehealthRDS-HighCPU",
    alarm_description="Alarm for RDS high CPU utilization",
    metric=rds_instance.metric_cpu_utilization(
        period=Duration.minutes(5),
        statistic="Average"
    ),
    threshold=80,
    evaluation_periods=2,
    treat_missing_data=cloudwatch.TreatMissingData.NOT_BREACHING
)

# RDS Database Connections Alarm
cloudwatch.Alarm(
    self, "RDSConnectionsAlarm",
    alarm_name="TelehealthRDS-HighConnections",
    alarm_description="Alarm for RDS high database connections",
    metric=rds_instance.metric_database_connections(
        period=Duration.minutes(5),
        statistic="Average"
    ),
    threshold=80,
    evaluation_periods=2,
    treat_missing_data=cloudwatch.TreatMissingData.NOT_BREACHING
)

# RDS Free Storage Space Alarm
cloudwatch.Alarm(
    self, "RDSStorageAlarm",
    alarm_name="TelehealthRDS-LowStorage",
    alarm_description="Alarm for RDS low free storage space",
    metric=rds_instance.metric_free_storage_space(
        period=Duration.minutes(5),
        statistic="Average"
    ),
    threshold=5 * 1024 * 1024 * 1024,  # 5 GB
    comparison_operator=cloudwatch.ComparisonOperator.LESS_THAN_THRESHOLD,
    evaluation_periods=1,
    treat_missing_data=cloudwatch.TreatMissingData.NOT_BREACHING
)
```

### 7. CDK Outputs for RDS

```python
# Add outputs for RDS resources
CfnOutput(self, "RDSInstanceEndpoint", value=rds_instance.db_instance_endpoint_address)
CfnOutput(self, "RDSProxyEndpoint", value=rds_proxy.endpoint)
CfnOutput(self, "DBSecretArn", value=db_credentials.secret_arn)
CfnOutput(self, "VPCId", value=vpc.vpc_id)
CfnOutput(self, "DatabaseName", value="bedrockhealth")
```

## Components and Interfaces

### 8. Prisma Schema Configuration (bedrockhealth)

The Prisma schema is defined in `prisma/schema.prisma` and maps to the comprehensive bedrockhealth PostgreSQL database with the following models:


#### Prisma Models:
- **Organization**: Multi-tenant organization with comprehensive configuration
- **User**: Unified user model for therapists, clients, and admins
- **TherapistProfile**: Extended therapist information with clinical specialties, licenses, and scheduling
- **ClientProfile**: Client-specific data including medical history, treatment plans, and safety assessments
- **Appointment**: Appointment scheduling with video integration and status tracking
- **ClinicalNote**: Clinical documentation with SOAP/DAP note types and structured content

#### Key Schema Features:
```
Organizations (multi-tenant support)
├── Users (therapists, clients, admins)
│   ├── TherapistProfile (clinical data)
│   ├── ClientProfile (patient data)
│   └── Appointments (scheduling)
└── ClinicalNotes (documentation)
```

### 2. Prisma Client Initialization

#### src/lib/prisma.ts
```typescript
import { PrismaClient } from '@prisma/client';

let prisma: PrismaClient;

if (process.env.NODE_ENV === 'production') {
  prisma = new PrismaClient({
    log: ['error'],
  });
} else {
  // Reuse Prisma Client in development to avoid exhausting connection limit
  if (!global.prisma) {
    global.prisma = new PrismaClient({
      log: ['query', 'error', 'warn'],
    });
  }
  prisma = global.prisma;
}

export default prisma;
```

### 3. Data Access Services with Prisma

#### User Service
```typescript
import prisma from '@/lib/prisma';

export class UserService {
  async findTherapistWithProfile(userId: number) {
    return await prisma.user.findUnique({
      where: { id: userId, role: 'therapist' },
      include: {
        therapistProfile: true,
        organization: true,
      },
    });
  }

  async findClientWithProfile(userId: number) {
    return await prisma.user.findUnique({
      where: { id: userId, role: 'client' },
      include: {
        clientProfile: {
          include: {
            assignedTherapist: true,
          },
        },
      },
    });
  }

  async searchTherapists(filters: {
    specialties?: string[];
    languages?: string[];
    sessionLengths?: number[];
  }) {
    return await prisma.user.findMany({
      where: {
        role: 'therapist',
        isActive: true,
        therapistProfile: {
          AND: [
            filters.specialties ? {
              clinicalSpecialties: {
                path: filters.specialties,
              },
            } : {},
            filters.languages ? {
              languagesSpoken: {
                hasSome: filters.languages,
              },
            } : {},
            filters.sessionLengths ? {
              sessionLengthsOffered: {
                hasSome: filters.sessionLengths,
              },
            } : {},
          ],
        },
      },
      include: {
        therapistProfile: true,
        organization: true,
      },
    });
  }

  async findClientsByTherapist(therapistId: number) {
    return await prisma.user.findMany({
      where: {
        role: 'client',
        clientProfile: {
          assignedTherapistId: therapistId,
        },
      },
      include: {
        clientProfile: true,
      },
    });
  }

  async createUser(data: {
    email: string;
    firstName: string;
    lastName: string;
    role: string;
    organizationId?: number;
  }) {
    return await prisma.user.create({
      data,
    });
  }

  async updateUser(userId: number, data: Partial<any>) {
    return await prisma.user.update({
      where: { id: userId },
      data,
    });
  }
}
```

#### Appointment Service
```typescript
import prisma from '@/lib/prisma';

export class AppointmentService {
  async findByTherapistAndDateRange(
    therapistId: number,
    startDate: Date,
    endDate: Date
  ) {
    return await prisma.appointment.findMany({
      where: {
        therapistId,
        startTime: {
          gte: startDate,
          lte: endDate,
        },
      },
      include: {
        client: {
          include: {
            clientProfile: true,
          },
        },
      },
      orderBy: { startTime: 'asc' },
    });
  }

  async findByClientAndDateRange(
    clientId: number,
    startDate: Date,
    endDate: Date
  ) {
    return await prisma.appointment.findMany({
      where: {
        clientId,
        startTime: {
          gte: startDate,
          lte: endDate,
        },
      },
      include: {
        therapist: {
          include: {
            therapistProfile: true,
          },
        },
      },
      orderBy: { startTime: 'asc' },
    });
  }

  async findUpcomingAppointments(userId: number, role: string) {
    const whereCondition = role === 'therapist'
      ? { therapistId: userId }
      : { clientId: userId };

    return await prisma.appointment.findMany({
      where: {
        ...whereCondition,
        startTime: {
          gt: new Date(),
        },
        status: {
          in: ['scheduled', 'confirmed'],
        },
      },
      include: {
        therapist: true,
        client: true,
      },
      orderBy: { startTime: 'asc' },
      take: 10,
    });
  }

  async createAppointmentWithValidation(appointmentData: {
    therapistId: number;
    clientId?: number;
    startTime: Date;
    endTime: Date;
    type: string;
    organizationId?: number;
  }) {
    // Check for scheduling conflicts
    const conflicts = await prisma.appointment.findMany({
      where: {
        therapistId: appointmentData.therapistId,
        startTime: {
          lt: appointmentData.endTime,
        },
        endTime: {
          gt: appointmentData.startTime,
        },
        status: {
          in: ['scheduled', 'confirmed'],
        },
      },
    });

    if (conflicts.length > 0) {
      throw new Error('Appointment time conflicts with existing appointment');
    }

    return await prisma.appointment.create({
      data: appointmentData,
    });
  }
}
```

### 4. Feature Flag Service

```typescript
export class FeatureFlagService {
  private flags: Map<string, boolean> = new Map();

  constructor() {
    this.initializeFlags();
  }

  private initializeFlags(): void {
    // Initialize from environment variables or configuration
    this.flags.set('users-rds', process.env.USERS_RDS === 'true');
    this.flags.set('therapist-profiles-rds', process.env.THERAPIST_PROFILES_RDS === 'true');
    this.flags.set('client-profiles-rds', process.env.CLIENT_PROFILES_RDS === 'true');
    this.flags.set('appointments-rds', process.env.APPOINTMENTS_RDS === 'true');
    this.flags.set('clinical-notes-rds', process.env.CLINICAL_NOTES_RDS === 'true');
    this.flags.set('organizations-rds', process.env.ORGANIZATIONS_RDS === 'true');
  }

  isEnabled(flagName: string): boolean {
    return this.flags.get(flagName) || false;
  }

  setFlag(flagName: string, enabled: boolean): void {
    this.flags.set(flagName, enabled);
  }

  getAllFlags(): Record<string, boolean> {
    return Object.fromEntries(this.flags);
  }
}
```

### 5. Dual Write Service

```typescript
export class DualWriteService {
  constructor(
    private userService: UserService,
    private appointmentService: AppointmentService,
    private dynamodbClient: any,
    private featureFlagService: FeatureFlagService,
    private logger: Logger
  ) {}

  async createUser(userData: any, entityType: string): Promise<any> {
    const flagName = `${entityType}-rds`;
    const useRDS = this.featureFlagService.isEnabled(flagName);

    if (useRDS) {
      // Primary write to RDS via Prisma
      const rdsResult = await this.userService.createUser(userData);
      
      // Secondary write to DynamoDB for consistency
      try {
        await this.dynamodbClient.put({
          TableName: this.getTableName(entityType),
          Item: this.transformTodynamoDBFormat(rdsResult)
        }).promise();
      } catch (error) {
        this.logger.warn('DynamoDB secondary write failed', { error, userData });
      }
      
      return rdsResult;
    } else {
      // Primary write to DynamoDB
      const dynamoResult = await this.dynamodbClient.put({
        TableName: this.getTableName(entityType),
        Item: userData
      }).promise();

      // Secondary write to RDS for preparation
      try {
        await this.userService.createUser(this.transformToRDSFormat(userData));
      } catch (error) {
        this.logger.warn('RDS secondary write failed', { error, userData });
      }

      return userData;
    }
  }

  async readUser(userId: number, entityType: string): Promise<any> {
    const flagName = `${entityType}-rds`;
    const useRDS = this.featureFlagService.isEnabled(flagName);

    if (useRDS) {
      return await this.userService.findClientWithProfile(userId);
    } else {
      const result = await this.dynamodbClient.get({
        TableName: this.getTableName(entityType),
        Key: { id: userId }
      }).promise();
      return result.Item;
    }
  }

  private getTableName(entityType: string): string {
    const tableMap = {
      'user': 'users',
      'therapist-profile': 'therapist-profiles', 
      'client-profile': 'client-profiles',
      'appointment': 'appointments',
      'organization': 'organizations',
      'clinical-note': 'clinical-notes'
    };
    return tableMap[entityType] || entityType;
  }

  private transformToRDSFormat(dynamoItem: any): any {
    // Transform DynamoDB format to bedrockhealth schema format
    if (dynamoItem.doctorId) {
      return {
        email: dynamoItem.email,
        firstName: dynamoItem.name?.split(' ')[0],
        lastName: dynamoItem.name?.split(' ').slice(1).join(' '),
        role: 'therapist',
      };
    }
    return dynamoItem;
  }

  private transformTodynamoDBFormat(rdsItem: any): any {
    // Transform bedrockhealth schema format to DynamoDB format
    if (rdsItem.role === 'therapist') {
      return {
        id: rdsItem.id,
        name: `${rdsItem.firstName} ${rdsItem.lastName}`,
        email: rdsItem.email,
        role: rdsItem.role
      };
    }
    return rdsItem;
  }
}
```

### 6. Database Connection Management

```typescript
import prisma from '@/lib/prisma';

export class DatabaseConnectionManager {
  static async initialize() {
    // Prisma client is automatically initialized on first use
    // Connection pooling is handled by Prisma
    try {
      await prisma.$connect();
      console.log('Database connection established');
    } catch (error) {
      console.error('Failed to connect to database', error);
      throw error;
    }
  }

  static async cleanup() {
    await prisma.$disconnect();
  }

  static getClient() {
    return prisma;
  }
}
```

### 7. Lambda Function Integration Pattern

```typescript
// Example: Existing Lambda handler with minimal changes
export const handler = async (event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> => {
  try {
    // EXISTING: Request parsing and validation (unchanged)
    const requestData = JSON.parse(event.body || '{}');
    
    // NEW: Data access abstraction layer
    const dataService = await DataServiceFactory.create();
    
    // EXISTING: Business logic (unchanged)
    const result = await dataService.processRequest(requestData);
    
    // EXISTING: Response formatting (unchanged)
    return {
      statusCode: 200,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(result)
    };
  } catch (error) {
    // EXISTING: Error handling (unchanged)
    return handleError(error);
  }
};

// NEW: Data service factory with feature flag integration
class DataServiceFactory {
  static async create(): Promise<DataService> {
    const featureFlags = new FeatureFlagService();
    
    if (featureFlags.isEnabled('current-api-rds')) {
      return new PrismaDataService();
    } else {
      return new DynamoDBDataService(); // Existing implementation
    }
  }
}
```

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

Property 1: Prisma model completeness
*For any* required data structure (users, therapists, clients, appointments, organizations, clinical notes), a corresponding Prisma model should exist with proper relationships and indexes
**Validates: Requirements 1.2, 3.1**

Property 2: Database connection lifecycle management
*For any* Lambda function invocation, database connections should be properly initialized, reused when possible, and cleaned up after use without connection leaks
**Validates: Requirements 1.3, 4.3**

Property 3: Entity relationships and constraints integrity
*For any* entity instance, all defined relationships, foreign key constraints, and data validation rules should be properly enforced by Prisma
**Validates: Requirements 1.4, 3.2**

Property 4: Prisma service operations completeness
*For any* entity type and any valid CRUD operation (create, read, update, delete), the service should handle the operation correctly with proper error handling, transaction support, and complex query capabilities
**Validates: Requirements 3.3, 3.4, 3.5**

Property 5: API backward compatibility preservation
*For any* existing API endpoint, the response format, status codes, and behavior should remain identical when switching from DynamoDB to RDS
**Validates: Requirements 4.2**

Property 6: Database error handling consistency
*For any* database error scenario (connection failure, constraint violation, timeout), Lambda functions should handle the error gracefully and return appropriate HTTP status codes
**Validates: Requirements 4.4**

Property 7: Database operation logging completeness
*For any* database operation (query, transaction, error), relevant metrics and error details should be logged with consistent format and sufficient context
**Validates: Requirements 5.3**

Property 8: Data validation and integrity enforcement
*For any* data instance being stored or retrieved, the validation service should enforce schema compliance and data integrity rules
**Validates: Requirements 6.4**

Property 9: SSL/TLS encryption enforcement
*For any* database connection attempt, SSL/TLS encryption should be enforced and unencrypted connections should be rejected
**Validates: Requirements 7.1**

Property 10: IAM database authentication consistency
*For any* Lambda function connecting to RDS, IAM database authentication should be used where supported and credentials should be properly managed
**Validates: Requirements 7.3**

Property 11: Query performance index utilization
*For any* common query pattern, appropriate database indexes should exist and be utilized to ensure optimal query performance
**Validates: Requirements 8.1**

Property 12: Connection pooling efficiency
*For any* database connection request, the connection pooling mechanism should minimize overhead and reuse existing connections when possible
**Validates: Requirements 8.4**

Property 13: API-wise migration control
*For any* API endpoint, the migration strategy should support independent migration from DynamoDB to RDS with feature flag control and rollback capabilities
**Validates: Requirements 9.1, 9.2, 9.4**

Property 14: Dual-write data consistency
*For any* write operation during migration transition, data should be consistently written to both DynamoDB and RDS with validation of data consistency between the two systems
**Validates: Requirements 9.3, 9.5**

## Error Handling

### Database Connection Errors
- **Connection Timeout**: Retry with exponential backoff, fallback to cached data if available
- **Connection Pool Exhaustion**: Queue requests with timeout, scale connection pool if needed
- **Authentication Failures**: Log security event, return 500 with generic error message
- **Network Connectivity**: Implement circuit breaker pattern, fallback to read replicas

### Prisma Entity Errors
- **Validation Errors**: Return 400 with detailed field-level error messages
- **Constraint Violations**: Return 409 with conflict description
- **Entity Not Found**: Return 404 with resource identifier
- **Relationship Errors**: Return 422 with relationship validation details

### Migration-Specific Errors
- **Dual-Write Failures**: Log inconsistency, continue with primary database operation
- **Feature Flag Errors**: Default to safe fallback (DynamoDB), alert operations team
- **Data Consistency Validation Failures**: Trigger data reconciliation process
- **Rollback Failures**: Escalate to manual intervention, maintain system state logs

### Lambda Function Errors
- **Cold Start Delays**: Implement connection warming, use provisioned concurrency
- **Memory/Timeout Issues**: Optimize query patterns, implement request pagination
- **Dependency Injection Failures**: Fail fast with clear error messages
- **Configuration Errors**: Validate configuration at startup, fail deployment if invalid

## Testing Strategy

### Unit Testing
- **Prisma Model Tests**: Validate Prisma model definitions and relationships
- **Service Tests**: Test business logic, validation, and error handling
- **Utility Function Tests**: Test data transformations, connection management, and feature flags

### Property-Based Testing
- **Connection Management Properties**: Test connection lifecycle across random invocation patterns
- **Data Integrity Properties**: Test entity relationships and constraints with generated data
- **API Compatibility Properties**: Test response format consistency across random inputs
- **Migration Strategy Properties**: Test dual-write consistency and feature flag behavior

### Integration Testing
- **Database Integration**: Test actual database operations against test RDS instance
- **API Endpoint Testing**: Test complete request/response cycles with real database
- **Migration Workflow Testing**: Test end-to-end migration process for each API
- **Performance Testing**: Compare RDS performance against DynamoDB baseline

### End-to-End Testing
- **Complete User Workflows**: Test therapist registration, client booking, appointment management
- **Cross-API Data Flow**: Test data consistency across multiple API endpoints
- **Error Recovery Scenarios**: Test system behavior during various failure conditions
- **Migration Rollback Testing**: Test rollback procedures for each API endpoint

### Testing Configuration
- **Property Test Iterations**: Minimum 100 iterations per property test
- **Test Data Generation**: Use realistic data generators for mental health domain
- **Test Environment**: Isolated RDS instance with production-like configuration
- **Continuous Testing**: Automated test execution on every code change and deployment