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

## Components and Interfaces

### 1. Prisma Schema Configuration (bedrockhealth)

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