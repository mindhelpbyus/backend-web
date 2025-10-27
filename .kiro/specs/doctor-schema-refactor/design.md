# Design Document - Doctor Schema Refactor

## Overview

This design document outlines the architectural approach for refactoring the existing monolithic doctor schema into a normalized database structure with four separate tables: Basic Information, Profile Details, Consultation Services, and Availability Slots. The refactor aims to improve data organization, reduce redundancy, enable more flexible CRUD operations, and support the complex doctor data structure described in the requirements.

The new architecture will maintain backward compatibility during migration while providing enhanced flexibility for managing different aspects of doctor data independently.

## Architecture

### Current State Analysis

The existing system uses a single `DoctorsTable` with the following structure:
- Single DynamoDB table storing all doctor information
- Global Secondary Indexes for email and specialization lookups
- Monolithic Lambda handler managing all doctor operations
- Single API endpoint structure for all doctor data

### Target Architecture

The new architecture will implement a normalized approach with:

```mermaid
graph TB
    subgraph "API Gateway"
        A[Doctor Basic Info API]
        B[Doctor Profile API]
        C[Consultation Services API]
        D[Availability API]
    end
    
    subgraph "Lambda Functions"
        A --> LA[Basic Info Lambda]
        B --> LB[Profile Lambda]
        C --> LC[Services Lambda]
        D --> LD[Availability Lambda]
    end
    
    subgraph "DynamoDB Tables"
        LA --> TA[DoctorBasicInfo]
        LB --> TB[DoctorProfile]
        LC --> TC[ConsultationServices]
        LD --> TD[DoctorAvailability]
    end
    
    subgraph "Relationships"
        TA -.->|doctorId| TB
        TA -.->|doctorId| TC
        TA -.->|doctorId| TD
    end
```

### Data Flow Architecture

1. **Create Flow**: Basic info created first, then related data in other tables
2. **Read Flow**: Aggregated queries can join data across tables using doctorId
3. **Update Flow**: Independent updates to specific data domains
4. **Delete Flow**: Cascading deletes or soft deletes with referential integrity

## Components and Interfaces

### 1. Doctor Basic Information Component

**Purpose**: Manages core doctor identification and contact information

**Table Schema**: `DoctorBasicInfo`
```typescript
interface DoctorBasicInfo {
  doctorId: string;           // Primary Key
  name: string;               // Full name (Dr. Arlene McCoy)
  title: string;              // Clinical Psychologist
  location: string;           // New York, NY
  rating: number;             // 4.7
  yearsExperience: number;    // 8
  imagePath: string;          // public/images/doctor 1.png
  createdAt: string;
  updatedAt?: string;
  isActive: boolean;
}
```

**API Endpoints**:
- `POST /doctors/basic` - Create basic info
- `GET /doctors/basic` - List all doctors basic info
- `GET /doctors/basic/{doctorId}` - Get specific doctor basic info
- `PUT /doctors/basic/{doctorId}` - Update basic info
- `DELETE /doctors/basic/{doctorId}` - Delete doctor (cascades)

**Indexes**:
- Primary: `doctorId`
- GSI: `location-index` (location, rating)
- GSI: `rating-index` (rating, yearsExperience)

### 2. Doctor Profile Component

**Purpose**: Manages detailed profile information including education, specialties, bio, and reviews

**Table Schema**: `DoctorProfile`
```typescript
interface DoctorProfile {
  doctorId: string;                    // Primary Key (Foreign Key)
  educationalQualification: string;    // PhD Clinical Psychology
  specialties: string[];               // ['anxiety', 'depression', 'cognitive therapy']
  bio: string;                         // Detailed biography
  profileImagePath: string;            // public/images/doctor 1.png
  reviews: Review[];                   // Nested review objects
  createdAt: string;
  updatedAt?: string;
}

interface Review {
  reviewId: string;
  reviewerName: string;
  reviewerImagePath: string;
  rating: number;
  comment: string;
  timeAgo: string;
  createdAt: string;
}
```

**API Endpoints**:
- `POST /doctors/profile` - Create profile
- `GET /doctors/profile/{doctorId}` - Get doctor profile
- `PUT /doctors/profile/{doctorId}` - Update profile
- `POST /doctors/profile/{doctorId}/reviews` - Add review
- `PUT /doctors/profile/{doctorId}/reviews/{reviewId}` - Update review
- `DELETE /doctors/profile/{doctorId}/reviews/{reviewId}` - Delete review

**Indexes**:
- Primary: `doctorId`
- GSI: `specialty-index` (specialty, rating) - for specialty-based searches

### 3. Consultation Services Component

**Purpose**: Manages available consultation types, pricing, and service configurations

**Table Schema**: `ConsultationServices`
```typescript
interface ConsultationService {
  serviceId: string;           // Primary Key (doctorId#serviceType)
  doctorId: string;            // Foreign Key
  type: string;                // 'video' | 'chat' | 'phone' | 'in-person'
  pricePerHour: number;        // 1200 (in cents or smallest currency unit)
  isEnabled: boolean;          // true
  iconPath: string;            // public/images/videocam.svg
  displayName: string;         // Video Consultation
  description?: string;        // Optional service description
  duration?: number;           // Default duration in minutes
  createdAt: string;
  updatedAt?: string;
}
```

**API Endpoints**:
- `POST /doctors/services` - Create consultation service
- `GET /doctors/services/{doctorId}` - Get all services for doctor
- `GET /doctors/services/{doctorId}/{serviceType}` - Get specific service
- `PUT /doctors/services/{doctorId}/{serviceType}` - Update service
- `DELETE /doctors/services/{doctorId}/{serviceType}` - Delete service

**Indexes**:
- Primary: `serviceId` (composite: doctorId#serviceType)
- GSI: `doctor-services-index` (doctorId, isEnabled)
- GSI: `service-type-index` (type, pricePerHour)

### 4. Doctor Availability Component

**Purpose**: Manages doctor schedules, work hours, and available time slots

**Table Schema**: `DoctorAvailability`
```typescript
interface DoctorAvailability {
  availabilityId: string;      // Primary Key (doctorId#date or doctorId#recurring)
  doctorId: string;            // Foreign Key
  availableDays: string[];     // ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']
  workStartTime: string;       // '09:00 AM'
  workEndTime: string;         // '05:00 PM'
  timeSlots: TimeSlot[];       // Generated time slots
  timezone?: string;           // Doctor's timezone
  isRecurring: boolean;        // true for weekly patterns, false for specific dates
  specificDate?: string;       // For date-specific availability
  createdAt: string;
  updatedAt?: string;
}

interface TimeSlot {
  slotId: string;
  startTime: string;
  endTime: string;
  isAvailable: boolean;
  isBooked: boolean;
  appointmentId?: string;
}
```

**API Endpoints**:
- `POST /doctors/availability` - Create availability schedule
- `GET /doctors/availability/{doctorId}` - Get doctor availability
- `GET /doctors/availability/{doctorId}/slots` - Get available time slots
- `PUT /doctors/availability/{doctorId}` - Update availability
- `POST /doctors/availability/{doctorId}/generate-slots` - Regenerate time slots

**Indexes**:
- Primary: `availabilityId`
- GSI: `doctor-availability-index` (doctorId, specificDate)
- GSI: `available-slots-index` (doctorId, isAvailable)

## Data Models

### Aggregated Doctor View

For backward compatibility and comprehensive doctor information retrieval:

```typescript
interface CompleteDoctorProfile {
  // Basic Information
  doctorId: string;
  name: string;
  title: string;
  location: string;
  rating: number;
  yearsExperience: number;
  imagePath: string;
  
  // Profile Information
  educationalQualification: string;
  specialties: string[];
  bio: string;
  profileImagePath: string;
  reviews: Review[];
  
  // Consultation Services
  consultationServices: ConsultationService[];
  
  // Availability
  availability: DoctorAvailability;
  
  // Metadata
  createdAt: string;
  updatedAt?: string;
  isActive: boolean;
}
```

### Migration Strategy

**Phase 1: Parallel Write**
- Maintain existing table while writing to new tables
- Implement data synchronization layer
- Gradual migration of read operations

**Phase 2: Read Migration**
- Update API endpoints to read from new tables
- Implement aggregation service for complete doctor profiles
- Maintain backward compatibility

**Phase 3: Cleanup**
- Remove old table after validation
- Clean up legacy code and endpoints

## Error Handling

### Referential Integrity

```typescript
class DoctorDataIntegrityService {
  async validateDoctorExists(doctorId: string): Promise<boolean> {
    // Check if doctor exists in basic info table
  }
  
  async cascadeDelete(doctorId: string): Promise<void> {
    // Delete from all related tables in correct order
  }
  
  async validateForeignKeys(data: any, tableName: string): Promise<string[]> {
    // Validate foreign key constraints
  }
}
```

### Transaction Management

```typescript
class DoctorTransactionService {
  async createCompleteDoctor(doctorData: CompleteDoctorProfile): Promise<string> {
    // Use DynamoDB transactions to ensure atomicity
    const transactionItems = [
      { Put: { TableName: 'DoctorBasicInfo', Item: basicInfo } },
      { Put: { TableName: 'DoctorProfile', Item: profile } },
      { Put: { TableName: 'ConsultationServices', Item: services } },
      { Put: { TableName: 'DoctorAvailability', Item: availability } }
    ];
    
    await dynamodb.transactWrite({ TransactionItems: transactionItems });
  }
}
```

### Error Response Standardization

```typescript
interface ApiErrorResponse {
  error: string;
  message: string;
  details?: any;
  timestamp: string;
  requestId: string;
}

class ErrorHandler {
  static handleValidationError(errors: string[]): ApiErrorResponse {
    return {
      error: 'VALIDATION_ERROR',
      message: 'Request validation failed',
      details: { validationErrors: errors },
      timestamp: new Date().toISOString(),
      requestId: context.requestId
    };
  }
  
  static handleReferentialIntegrityError(doctorId: string): ApiErrorResponse {
    return {
      error: 'REFERENTIAL_INTEGRITY_ERROR',
      message: `Doctor with ID ${doctorId} not found`,
      timestamp: new Date().toISOString(),
      requestId: context.requestId
    };
  }
}
```

## Testing Strategy

### Unit Testing

**Test Categories**:
1. **Data Validation Tests**: Validate input schemas and business rules
2. **Database Operation Tests**: Test CRUD operations for each table
3. **Referential Integrity Tests**: Test foreign key constraints
4. **Transaction Tests**: Test atomic operations across tables

**Example Test Structure**:
```typescript
describe('DoctorBasicInfoService', () => {
  describe('createBasicInfo', () => {
    it('should create basic info with valid data', async () => {
      const validData = {
        name: 'Dr. Test Doctor',
        title: 'Cardiologist',
        location: 'New York, NY',
        rating: 4.5,
        yearsExperience: 10,
        imagePath: 'path/to/image.jpg'
      };
      
      const result = await service.createBasicInfo(validData);
      expect(result.doctorId).toBeDefined();
    });
    
    it('should reject invalid rating values', async () => {
      const invalidData = { ...validData, rating: 6 };
      await expect(service.createBasicInfo(invalidData))
        .rejects.toThrow('Rating must be between 0 and 5');
    });
  });
});
```

### Integration Testing

**Test Scenarios**:
1. **Complete Doctor Creation**: Test creating a doctor across all tables
2. **Cross-Table Queries**: Test aggregated data retrieval
3. **Cascade Operations**: Test delete operations across related tables
4. **API Endpoint Integration**: Test full request/response cycles

### Performance Testing

**Metrics to Monitor**:
- Query response times for aggregated doctor profiles
- Write performance for transaction operations
- Index utilization and query optimization
- Memory usage for Lambda functions

**Load Testing Scenarios**:
- Concurrent doctor profile retrievals
- Bulk doctor data updates
- High-frequency availability slot queries

### Migration Testing

**Validation Steps**:
1. **Data Integrity**: Compare old vs new table data
2. **API Compatibility**: Ensure existing clients continue to work
3. **Performance Comparison**: Validate performance improvements
4. **Rollback Testing**: Test ability to revert changes

## Infrastructure Considerations

### DynamoDB Table Configuration

**Capacity Planning**:
- On-demand billing for variable workloads
- Provisioned capacity for predictable patterns
- Auto-scaling configuration for peak usage

**Backup and Recovery**:
- Point-in-time recovery enabled
- Cross-region replication for disaster recovery
- Automated backup schedules

### Lambda Function Architecture

**Function Organization**:
- Separate Lambda functions for each data domain
- Shared utility layer for common operations
- Environment-specific configurations

**Performance Optimization**:
- Connection pooling for DynamoDB clients
- Caching strategies for frequently accessed data
- Memory and timeout optimization

### API Gateway Configuration

**Route Organization**:
- Logical grouping by data domain
- Consistent URL patterns
- Proper HTTP method usage

**Security and Monitoring**:
- Request/response logging
- Rate limiting and throttling
- CORS configuration for web clients

This design provides a comprehensive foundation for implementing the normalized doctor schema while maintaining system reliability and performance.