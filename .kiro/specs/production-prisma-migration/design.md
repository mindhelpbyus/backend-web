# Design Document: Production DynamoDB to Prisma Migration

## Overview

This design outlines the complete migration from DynamoDB to Prisma ORM with PostgreSQL in production. The system transitions entirely to the bedrockhealth relational schema with Therapist, Client, and Appointment entities. All existing API Gateway and Lambda infrastructure remains unchanged; only the data access layer is replaced with Prisma. API responses maintain backward compatibility through data transformation.

## Architecture

### System Architecture (Infrastructure Preservation)

```mermaid
graph TB
    subgraph "API Layer (UNCHANGED)"
        AG[API Gateway]
        LF1[Therapist Profile Lambda]
        LF2[Therapist Extended Profile Lambda]
        LF3[Therapist Services Lambda]
        LF4[Therapist Availability Lambda]
        LF5[Appointments Lambda]
        LF6[Clients Lambda]
        LF7[Clinical Notes Lambda]
    end
    
    subgraph "Data Access Layer (NEW - PRISMA ONLY)"
        POR[Prisma ORM Layer]
        DTL[Data Transformation Layer]
    end
    
    subgraph "Database Layer"
        RDSP[RDS Proxy]
        RDS[(PostgreSQL - bedrockhealth)]
    end
    
    subgraph "Infrastructure"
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
    AG --> LF7
    
    LF1 --> POR
    LF2 --> POR
    LF3 --> POR
    LF4 --> POR
    LF5 --> POR
    LF6 --> POR
    LF7 --> POR
    
    POR --> DTL
    DTL --> RDSP
    RDSP --> RDS
    
    RDSP -.-> VPC
    RDS -.-> VPC
    VPC -.-> SG
    POR -.-> SM
    RDS -.-> CW
```

### Data Model Mapping

```
DynamoDB Format          →    bedrockhealth Schema
─────────────────────────────────────────────────────
Doctor                   →    User (role='therapist') + TherapistProfile
Patient                  →    User (role='client') + ClientProfile
Appointment              →    Appointment
ConsultationService      →    TherapistProfile fields
DoctorAvailability       →    TherapistProfile.weeklySchedule
ClinicalNote             →    ClinicalNote
```

### API Response Transformation

```typescript
// Internal bedrockhealth format (Prisma)
{
  id: 1,
  email: "therapist@example.com",
  firstName: "John",
  lastName: "Doe",
  role: "therapist",
  therapistProfile: {
    licenseNumber: "LIC123",
    clinicalSpecialties: ["depression", "anxiety"],
    languagesSpoken: ["English", "Spanish"]
  }
}

// External API response (backward compatible)
{
  doctorId: "1",
  name: "John Doe",
  email: "therapist@example.com",
  title: "Licensed Therapist",
  gender: "M",
  language: ["English", "Spanish"],
  rating: 4.5,
  yearsExperience: 10,
  imagePath: "/images/therapist.jpg",
  location: "New York, NY",
  isActive: true,
  createdAt: "2024-01-01T00:00:00Z"
}
```

## Components and Interfaces

### 1. Data Service Implementation (Prisma Only)

```typescript
export class TherapistService {
  constructor(private prisma: PrismaClient) {}

  async createTherapist(data: any): Promise<any> {
    const therapist = await this.prisma.user.create({
      data: {
        email: data.email,
        firstName: data.firstName,
        lastName: data.lastName,
        role: 'therapist',
        isActive: true,
        therapistProfile: {
          create: {
            title: data.title,
            gender: data.gender,
            languagesSpoken: data.language || [],
            rating: data.rating || 0,
            yearsOfExperience: data.yearsExperience || 0,
            profilePhoto: data.imagePath,
            location: data.location
          }
        }
      },
      include: { therapistProfile: true }
    });

    return this.transformToApiFormat(therapist);
  }

  async getTherapist(therapistId: string): Promise<any> {
    const therapist = await this.prisma.user.findUnique({
      where: { id: parseInt(therapistId) },
      include: { therapistProfile: true }
    });

    if (!therapist) {
      throw new NotFoundError(`Therapist ${therapistId} not found`);
    }

    return this.transformToApiFormat(therapist);
  }

  async listTherapists(filters?: any): Promise<any[]> {
    const therapists = await this.prisma.user.findMany({
      where: {
        role: 'therapist',
        isActive: true,
        ...(filters?.specialties && {
          therapistProfile: {
            clinicalSpecialties: { hasSome: filters.specialties }
          }
        })
      },
      include: { therapistProfile: true }
    });

    return therapists.map(t => this.transformToApiFormat(t));
  }

  async updateTherapist(therapistId: string, data: any): Promise<any> {
    const therapist = await this.prisma.user.update({
      where: { id: parseInt(therapistId) },
      data: {
        firstName: data.firstName,
        lastName: data.lastName,
        therapistProfile: {
          update: {
            title: data.title,
            gender: data.gender,
            languagesSpoken: data.language,
            rating: data.rating,
            yearsOfExperience: data.yearsExperience,
            profilePhoto: data.imagePath,
            location: data.location
          }
        }
      },
      include: { therapistProfile: true }
    });

    return this.transformToApiFormat(therapist);
  }

  async deleteTherapist(therapistId: string): Promise<void> {
    await this.prisma.user.delete({
      where: { id: parseInt(therapistId) }
    });
  }

  private transformToApiFormat(therapist: any): any {
    return {
      doctorId: therapist.id.toString(),
      name: `${therapist.firstName} ${therapist.lastName}`,
      email: therapist.email,
      title: therapist.therapistProfile?.title || 'Therapist',
      gender: therapist.therapistProfile?.gender,
      language: therapist.therapistProfile?.languagesSpoken || [],
      rating: therapist.therapistProfile?.rating || 0,
      yearsExperience: therapist.therapistProfile?.yearsOfExperience || 0,
      imagePath: therapist.therapistProfile?.profilePhoto,
      location: therapist.therapistProfile?.location,
      isActive: therapist.isActive,
      createdAt: therapist.createdAt.toISOString(),
      updatedAt: therapist.updatedAt.toISOString()
    };
  }
}
```

### 2. Lambda Handler Pattern (Prisma Only)

```typescript
import prisma from '@/lib/prisma';

export const handler = async (event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> => {
  try {
    // Initialize Prisma service
    const therapistService = new TherapistService(prisma);

    // Parse request
    const path = event.rawPath;
    const method = event.requestContext.http.method;
    const body = event.body ? JSON.parse(event.body) : {};

    // Route handling
    if (path === '/therapists' && method === 'POST') {
      const result = await therapistService.createTherapist(body);
      return {
        statusCode: 201,
        body: JSON.stringify(result),
        headers: { 'Content-Type': 'application/json' }
      };
    }

    if (path.match(/^\/therapists\/[^/]+$/) && method === 'GET') {
      const therapistId = path.split('/')[2];
      const result = await therapistService.getTherapist(therapistId);
      return {
        statusCode: 200,
        body: JSON.stringify(result),
        headers: { 'Content-Type': 'application/json' }
      };
    }

    if (path === '/therapists' && method === 'GET') {
      const result = await therapistService.listTherapists();
      return {
        statusCode: 200,
        body: JSON.stringify(result),
        headers: { 'Content-Type': 'application/json' }
      };
    }

    if (path.match(/^\/therapists\/[^/]+$/) && method === 'PUT') {
      const therapistId = path.split('/')[2];
      const result = await therapistService.updateTherapist(therapistId, body);
      return {
        statusCode: 200,
        body: JSON.stringify(result),
        headers: { 'Content-Type': 'application/json' }
      };
    }

    if (path.match(/^\/therapists\/[^/]+$/) && method === 'DELETE') {
      const therapistId = path.split('/')[2];
      await therapistService.deleteTherapist(therapistId);
      return {
        statusCode: 204,
        body: '',
        headers: { 'Content-Type': 'application/json' }
      };
    }

    return {
      statusCode: 404,
      body: JSON.stringify({ error: 'Not found' }),
      headers: { 'Content-Type': 'application/json' }
    };
  } catch (error) {
    return handleError(error);
  }
};
```

### 3. Data Transformation Service

```typescript
export class DataTransformationService {
  // Transform bedrockhealth Therapist to API Doctor format
  static transformTherapistToDoctor(therapist: any): any {
    return {
      doctorId: therapist.id.toString(),
      name: `${therapist.firstName} ${therapist.lastName}`,
      email: therapist.email,
      title: therapist.therapistProfile?.title || 'Therapist',
      gender: therapist.therapistProfile?.gender,
      language: therapist.therapistProfile?.languagesSpoken || [],
      rating: therapist.therapistProfile?.rating || 0,
      yearsExperience: therapist.therapistProfile?.yearsOfExperience || 0,
      imagePath: therapist.therapistProfile?.profilePhoto,
      location: therapist.therapistProfile?.location,
      isActive: therapist.isActive,
      createdAt: therapist.createdAt.toISOString(),
      updatedAt: therapist.updatedAt.toISOString()
    };
  }

  // Transform bedrockhealth Client to API Patient format
  static transformClientToPatient(client: any): any {
    return {
      patientId: client.id.toString(),
      name: `${client.firstName} ${client.lastName}`,
      email: client.email,
      medicalHistory: client.clientProfile?.medicalHistory,
      treatmentPlan: client.clientProfile?.treatmentPlan,
      assignedTherapistId: client.clientProfile?.assignedTherapistId?.toString(),
      isActive: client.isActive,
      createdAt: client.createdAt.toISOString(),
      updatedAt: client.updatedAt.toISOString()
    };
  }

  // Transform appointment data
  static transformAppointmentResponse(appointment: any): any {
    return {
      appointmentId: appointment.id.toString(),
      doctorId: appointment.therapistId.toString(),
      patientId: appointment.clientId?.toString(),
      startTime: appointment.startTime.toISOString(),
      endTime: appointment.endTime.toISOString(),
      type: appointment.type,
      status: appointment.status,
      notes: appointment.notes,
      videoRoomUrl: appointment.videoRoomUrl,
      createdAt: appointment.createdAt.toISOString(),
      updatedAt: appointment.updatedAt.toISOString()
    };
  }
}
```

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

Property 1: API signature preservation
*For any* API endpoint, the response format, status codes, and attribute names should remain identical when using Prisma
**Validates: Requirements 1.1, 1.2, 1.3, 1.4, 1.5**

Property 2: Uniform naming consistency
*For any* API endpoint and database entity, naming conventions should be consistent across all APIs (therapist, client, appointment)
**Validates: Requirements 2.1, 2.2, 2.3, 2.4, 2.5**

Property 3: Complete Prisma integration
*For any* Lambda function, all database operations should use Prisma instead of DynamoDB
**Validates: Requirements 7.1, 7.2, 7.3, 7.4, 7.5**

Property 4: Data transformation accuracy
*For any* record transformed from bedrockhealth schema to API format, the essential fields should match the original DynamoDB format
**Validates: Requirements 5.1, 5.2, 5.3, 5.4, 5.5**

Property 5: Error handling consistency
*For any* database error scenario, the Lambda should return appropriate HTTP status codes and error messages
**Validates: Requirements 8.1, 8.2, 8.3, 8.4, 8.5**

Property 6: Comprehensive testing coverage
*For any* migrated API endpoint, unit tests, integration tests, and compatibility tests should validate correctness
**Validates: Requirements 9.1, 9.2, 9.3, 9.4, 9.5**

Property 7: Logging and monitoring completeness
*For any* database operation, relevant metrics, timing, and error details should be logged
**Validates: Requirements 10.1, 10.2, 10.3, 10.4, 10.5**

Property 8: Lambda function Prisma integration
*For any* Lambda function, the Prisma client should be properly initialized and connection lifecycle managed
**Validates: Requirements 11.1, 11.2, 11.3, 11.4, 11.5**

Property 9: Data migration completeness
*For any* DynamoDB record type, all records should be successfully migrated to bedrockhealth schema with data integrity
**Validates: Requirements 12.1, 12.2, 12.3, 12.4, 12.5**

## Error Handling

### Database Connection Errors
- **Connection Timeout**: Return 503 Service Unavailable, log error with context
- **Connection Pool Exhaustion**: Queue request with timeout, scale pool if needed
- **Authentication Failure**: Return 500 Internal Server Error, log security event
- **Network Connectivity**: Log error, return 500 Internal Server Error

### Data Validation Errors
- **Missing Required Fields**: Return 400 Bad Request with field-level errors
- **Invalid Data Type**: Return 400 Bad Request with type information
- **Constraint Violation**: Return 409 Conflict with constraint details
- **Duplicate Entry**: Return 409 Conflict with duplicate field information

### Transformation Errors
- **Invalid Source Format**: Log error, return 500 Internal Server Error
- **Missing Mapping**: Log error, return 500 Internal Server Error
- **Type Mismatch**: Log error, return 500 Internal Server Error

## Testing Strategy

### Unit Testing
- **Data Transformation Tests**: Validate transformation between formats
- **Service Tests**: Test business logic and error handling
- **Validation Tests**: Test input validation and constraints

### Property-Based Testing
- **API Signature Properties**: Test response format consistency
- **Naming Convention Properties**: Test uniform naming across APIs
- **Transformation Properties**: Test data transformation accuracy
- **Error Handling Properties**: Test error response consistency

### Integration Testing
- **Prisma Integration**: Test actual database operations
- **API Endpoint Testing**: Test complete request/response cycles
- **Migration Testing**: Test data migration and validation

### End-to-End Testing
- **Complete Workflows**: Test therapist registration, client booking, appointments
- **Cross-API Data Flow**: Test data consistency across APIs
- **Error Recovery**: Test system behavior during failures

### Performance Testing
- **Query Performance**: Test Prisma query performance
- **Connection Pooling**: Test connection efficiency
- **Throughput**: Test API throughput under load
- **Latency**: Test response time consistency

### Testing Configuration
- **Property Test Iterations**: Minimum 100 iterations per property
- **Test Data**: Use realistic mental health domain data
- **Test Environment**: Isolated RDS instance with production-like config
- **Continuous Testing**: Automated tests on every code change

