# Design Document: Appointments API Optimization

## Overview

This design document outlines the technical approach for optimizing the Appointments API to align with frontend data model requirements. The optimization consolidates terminology around three core entities:

1. **Appointment**: Represents a scheduled therapy session (previously also called "session" or "visit")
2. **Client**: Represents a therapy patient (previously also called "patient")
3. **Therapist**: Represents a therapy provider (previously also called "doctor")

The optimization involves three main technical areas:

1. **Field name transformation**: Converting camelCase to snake_case naming
2. **Data enrichment**: Adding computed fields and aggregated values at the root level
3. **Relation loading**: Including nested client and therapist objects with complete profile data

The implementation will modify two core services:
- `appointment-service.ts` (src/lib/appointment-service.ts): Enhanced Prisma queries to load relations
- `data-transformation-service.ts` (src/lib/data-transformation-service.ts): Enhanced response transformation logic

## Architecture

### Current Architecture

```
┌─────────────────┐
│  API Handler    │
│  (Lambda)       │
└────────┬────────┘
         │
         ▼
┌─────────────────┐      ┌──────────────────┐
│ Appointment     │─────▶│ Prisma Client    │
│ Service         │      │ (Database)       │
└────────┬────────┘      └──────────────────┘
         │
         ▼
┌─────────────────┐
│ Data Transform  │
│ Service         │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ API Response    │
│ (camelCase)     │
└─────────────────┘
```

### Enhanced Architecture

```
┌─────────────────┐
│  API Handler    │
│  (Lambda)       │
└────────┬────────┘
         │
         ▼
┌─────────────────┐      ┌──────────────────┐
│ Appointment     │─────▶│ Prisma Client    │
│ Service         │      │ (with includes)  │
│ (Enhanced)      │      └──────────────────┘
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Data Transform  │
│ Service         │
│ (Enhanced)      │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ API Response    │
│ (snake_case +   │
│  enriched data) │
└─────────────────┘
```

## Components and Interfaces

### 1. AppointmentService Enhancements

**Location**: `src/lib/appointment-service.ts`

**Current Behavior**: Queries return minimal appointment data without relations

**Enhanced Behavior**: Queries include client and therapist relations with nested profiles

**Modified Methods**:

```typescript
// Enhanced include configuration
const APPOINTMENT_INCLUDE = {
  client: true,  // Include client user data
  therapist: {
    include: {
      therapistProfile: true  // Include therapist profile data
    }
  }
};

async getAppointmentById(id: number): Promise<Appointment | null> {
  return this.prisma.appointment.findUnique({
    where: { id },
    include: APPOINTMENT_INCLUDE
  });
}

async getTherapistAppointments(
  therapistId: number,
  limit: number = 20,
  filters?: AppointmentFilters
): Promise<Appointment[]> {
  return this.prisma.appointment.findMany({
    where: { therapistId, ...buildFilters(filters) },
    include: APPOINTMENT_INCLUDE,
    take: Math.min(limit, 100),
    orderBy: { startTime: 'asc' }
  });
}

async getClientAppointments(
  clientId: number,
  limit: number = 20,
  filters?: AppointmentFilters
): Promise<Appointment[]> {
  return this.prisma.appointment.findMany({
    where: { clientId, ...buildFilters(filters) },
    include: APPOINTMENT_INCLUDE,
    take: Math.min(limit, 100),
    orderBy: { startTime: 'asc' }
  });
}

async getAppointments(
  limit: number = 20,
  offset: number = 0,
  filters?: AppointmentFilters
): Promise<{ appointments: Appointment[]; total: number }> {
  const where = buildFilters(filters);
  
  const [appointments, total] = await Promise.all([
    this.prisma.appointment.findMany({
      where,
      include: APPOINTMENT_INCLUDE,
      take: Math.min(limit, 100),
      skip: offset,
      orderBy: { startTime: 'desc' }
    }),
    this.prisma.appointment.count({ where })
  ]);
  
  return { appointments, total };
}
```

**Performance Considerations**:
- Using Prisma's `include` performs efficient JOIN operations
- Avoids N+1 query problems by loading all relations in a single query
- Existing indexes on `therapistId` and `clientId` optimize the queries

### 2. DataTransformationService Enhancements

**Location**: `src/lib/data-transformation-service.ts`

**Current Behavior**: Returns camelCase fields with minimal data

**Enhanced Behavior**: Returns snake_case fields with computed values and nested objects

**Enhanced Method**:

```typescript
static transformAppointmentResponse(
  appointment: Record<string, any>
): Record<string, any> {
  try {
    // Helper function to aggregate full name
    const getFullName = (user: any): string => {
      if (!user) return '';
      const firstName = user.firstName || '';
      const lastName = user.lastName || '';
      return `${firstName} ${lastName}`.trim();
    };

    // Helper function to calculate duration in minutes
    const calculateDuration = (start: Date | null, end: Date | null): number => {
      if (!start || !end) return 0;
      const startTime = new Date(start).getTime();
      const endTime = new Date(end).getTime();
      if (endTime < startTime) return 0;
      return Math.floor((endTime - startTime) / (1000 * 60));
    };

    // Build nested client object
    const buildClientObject = (client: any) => {
      if (!client) return null;
      return {
        id: client.id.toString(),
        name: getFullName(client),
        gender: client.gender || null,
        dateOfBirth: client.dateOfBirth?.toISOString() || null,
        profilePhoto: client.profilePhoto || null
      };
    };

    // Build nested therapist object
    const buildTherapistObject = (therapist: any) => {
      if (!therapist) return null;
      return {
        id: therapist.id.toString(),
        name: getFullName(therapist),
        title: therapist.therapistProfile?.title || null,
        location: therapist.therapistProfile?.location || null,
        profilePhoto: therapist.profilePhoto || null
      };
    };

    // Transform to snake_case with enriched data
    return {
      // Core fields (snake_case)
      appointment_id: appointment.id.toString(),
      therapist_id: appointment.therapistId.toString(),
      client_id: appointment.clientId?.toString() || null,
      session_time: appointment.startTime?.toISOString() || '',
      duration: calculateDuration(appointment.startTime, appointment.endTime),
      status: appointment.status || 'scheduled',
      session_topic: appointment.consultingReason || null,
      notes: appointment.notes || '',
      video_session_name: appointment.videoRoomId || '',
      created_at: appointment.createdAt?.toISOString() || new Date().toISOString(),
      
      // Computed/aggregated fields at root level
      client_name: appointment.client ? getFullName(appointment.client) : null,
      client_image_path: appointment.client?.profilePhoto || null,
      
      // Nested objects
      client: buildClientObject(appointment.client),
      therapist: buildTherapistObject(appointment.therapist),
      
      // Additional fields (snake_case)
      type: appointment.type || 'individual',
      session_fees: appointment.sessionFees || null,
      total_fees: appointment.totalFees || null,
      cancelled_at: appointment.cancelledAt?.toISOString() || null,
      cancelled_by: appointment.cancelledBy?.toString() || null,
      cancellation_reason: appointment.cancellationReason || ''
    };
  } catch (error) {
    logger.error('Error transforming appointment response', {
      appointmentId: appointment?.id,
      error: error instanceof Error ? error.message : String(error)
    });
    throw error;
  }
}
```

## Data Models

### Input Data Model (from Prisma)

```typescript
interface AppointmentWithRelations {
  id: number;
  therapistId: number;
  clientId: number | null;
  startTime: Date;
  endTime: Date;
  type: string;
  status: string;
  consultingReason: string | null;
  sessionFees: number | null;
  totalFees: number | null;
  notes: string | null;
  videoRoomId: string | null;
  cancelledAt: Date | null;
  cancelledBy: number | null;
  cancellationReason: string | null;
  createdAt: Date;
  updatedAt: Date;
  
  // Relations
  client: {
    id: number;
    firstName: string;
    lastName: string;
    gender: string | null;
    dateOfBirth: Date | null;
    profilePhoto: string | null;
  } | null;
  
  therapist: {
    id: number;
    firstName: string;
    lastName: string;
    profilePhoto: string | null;
    therapistProfile: {
      title: string | null;
      location: string | null;
    } | null;
  };
}
```

### Output Data Model (API Response)

```typescript
interface EnrichedAppointmentResponse {
  // Core fields (snake_case)
  appointment_id: string;
  therapist_id: string;
  client_id: string | null;
  session_time: string;  // ISO 8601
  duration: number;  // minutes
  status: string;
  session_topic: string | null;
  notes: string;
  video_session_name: string;
  created_at: string;  // ISO 8601
  
  // Computed/aggregated fields
  client_name: string | null;
  client_image_path: string | null;
  
  // Nested objects
  client: {
    id: string;
    name: string;
    gender: string | null;
    dateOfBirth: string | null;  // ISO 8601
    profilePhoto: string | null;
  } | null;
  
  therapist: {
    id: string;
    name: string;
    title: string | null;
    location: string | null;
    profilePhoto: string | null;
  };
  
  // Additional fields
  type: string;
  session_fees: number | null;
  total_fees: number | null;
  cancelled_at: string | null;  // ISO 8601
  cancelled_by: string | null;
  cancellation_reason: string;
}
```

### Example Response

```json
{
  "appointment_id": "123",
  "therapist_id": "5",
  "client_id": "10",
  "session_time": "2026-02-15T10:00:00Z",
  "duration": 60,
  "status": "scheduled",
  "session_topic": "Anxiety Management",
  "notes": "Follow-up appointment",
  "video_session_name": "room_abc123",
  "created_at": "2026-02-10T08:00:00Z",
  "client_name": "John Doe",
  "client_image_path": "https://example.com/photos/john.jpg",
  "client": {
    "id": "10",
    "name": "John Doe",
    "gender": "male",
    "dateOfBirth": "1990-01-01T00:00:00Z",
    "profilePhoto": "https://example.com/photos/john.jpg"
  },
  "therapist": {
    "id": "5",
    "name": "Dr. Sarah Smith",
    "title": "Clinical Psychologist",
    "location": "New York, NY",
    "profilePhoto": "https://example.com/photos/sarah.jpg"
  },
  "type": "individual",
  "session_fees": 150.00,
  "total_fees": 165.00,
  "cancelled_at": null,
  "cancelled_by": null,
  "cancellation_reason": ""
}
```


## Correctness Properties

A property is a characteristic or behavior that should hold true across all valid executions of a system—essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.

### Property 1: Snake Case Field Transformation

*For any* appointment record with camelCase fields (appointmentId, therapistId, clientId, startTime, videoRoomId, createdAt), when transformed by the Data_Transformation_Service, the output should contain the corresponding snake_case fields (appointment_id, therapist_id, client_id, session_time, video_session_name, created_at) with the same values.

**Validates: Requirements 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7**

### Property 2: Duration Calculation Correctness

*For any* appointment record with valid startTime and endTime where endTime is after startTime, the calculated duration field should equal the difference between endTime and startTime in minutes as an integer.

**Validates: Requirements 2.1, 2.2**

### Property 3: Session Topic Mapping Preservation

*For any* appointment record with a non-null consultingReason value, when transformed, the session_topic field should contain the exact same string value as consultingReason.

**Validates: Requirements 3.1, 3.3**

### Property 4: Client Name Aggregation

*For any* appointment record with a client relation containing firstName and lastName, the client_name field should equal firstName + " " + lastName with leading/trailing whitespace trimmed.

**Validates: Requirements 4.1, 6.3**

### Property 5: Client Object Structure and Population

*For any* appointment record with a non-null client relation, the transformed response should include a client object containing all required fields (id, name, gender, dateOfBirth, profilePhoto) with values correctly mapped from the client User_Record.

**Validates: Requirements 5.1, 6.1, 6.2, 6.3, 6.4, 6.5, 6.6**

### Property 6: Therapist Object Structure and Population

*For any* appointment record with a therapist relation, the transformed response should include a therapist object containing all required fields (id, name, title, location, profilePhoto) with values correctly mapped from the therapist User_Record and Therapist_Profile.

**Validates: Requirements 7.1, 7.2, 7.3, 7.4, 7.5, 7.6**

### Property 7: Data Field Preservation

*For any* appointment record, when transformed, all existing data fields (status, notes, type, cancelledAt, cancelledBy, cancellationReason, sessionFees, totalFees) should be preserved in the output with their original values (converted to snake_case naming where applicable).

**Validates: Requirements 10.1, 10.2, 10.3, 10.4, 10.5**

### Property 8: Complete Response Structure

*For any* transformed appointment response, the output should contain all required root-level fields (appointment_id, therapist_id, client_id, session_time, duration, status, session_topic, client_name, client_image_path, notes, video_session_name, created_at) and all field names should follow snake_case naming convention.

**Validates: Requirements 11.1, 11.5**

### Property 9: JSON Serialization Round-Trip

*For any* transformed appointment response, serializing to JSON and then parsing back should produce an equivalent object structure with all fields and values preserved.

**Validates: Requirements 11.4**

## Error Handling

### Null/Missing Data Handling

The transformation service must gracefully handle missing or null data:

1. **Missing Client Relation**:
   - Set `client_name` to `null`
   - Set `client_image_path` to `null`
   - Set `client` object to `null`

2. **Missing Therapist Profile**:
   - Set `therapist.title` to `null`
   - Set `therapist.location` to `null`
   - Keep other therapist fields populated from User_Record

3. **Invalid Time Values**:
   - If `startTime` or `endTime` is null: set `duration` to `0`
   - If `endTime` < `startTime`: set `duration` to `0`

4. **Missing Optional Fields**:
   - Return `null` or empty string as appropriate
   - Never throw errors for missing optional data

### Error Logging

All transformation errors should be logged with context:

```typescript
logger.error('Error transforming appointment response', {
  appointmentId: appointment?.id,
  error: error instanceof Error ? error.message : String(error),
  hasClient: !!appointment?.client,
  hasTherapist: !!appointment?.therapist
});
```

### Error Propagation

- Transformation errors should be thrown to the caller
- API handlers should catch and return appropriate HTTP error responses
- Never return partial/corrupted data to clients

## Testing Strategy

### Dual Testing Approach

This feature requires both unit tests and property-based tests for comprehensive coverage:

**Unit Tests** focus on:
- Specific examples of field transformations
- Edge cases (null values, empty strings, missing relations)
- Error conditions and error handling
- Integration between AppointmentService and DataTransformationService

**Property-Based Tests** focus on:
- Universal properties that hold for all valid inputs
- Comprehensive input coverage through randomization
- Invariants that must always be true

### Property-Based Testing Configuration

**Library**: Use `fast-check` for TypeScript property-based testing

**Configuration**:
- Minimum 100 iterations per property test
- Each test must reference its design document property
- Tag format: `Feature: appointments-api-optimization, Property {number}: {property_text}`

**Example Property Test Structure**:

```typescript
import fc from 'fast-check';

describe('Property Tests: Appointments API Optimization', () => {
  // Feature: appointments-api-optimization, Property 1: Snake Case Field Transformation
  it('should transform all camelCase fields to snake_case', () => {
    fc.assert(
      fc.property(
        appointmentArbitrary(),
        (appointment) => {
          const result = DataTransformationService.transformAppointmentResponse(appointment);
          
          expect(result).toHaveProperty('appointment_id');
          expect(result).toHaveProperty('therapist_id');
          expect(result).toHaveProperty('client_id');
          expect(result).toHaveProperty('session_time');
          expect(result).toHaveProperty('video_session_name');
          expect(result).toHaveProperty('created_at');
          
          expect(result.appointment_id).toBe(appointment.id.toString());
          expect(result.therapist_id).toBe(appointment.therapistId.toString());
        }
      ),
      { numRuns: 100 }
    );
  });
  
  // Feature: appointments-api-optimization, Property 2: Duration Calculation Correctness
  it('should calculate duration correctly in minutes', () => {
    fc.assert(
      fc.property(
        appointmentWithValidTimesArbitrary(),
        (appointment) => {
          const result = DataTransformationService.transformAppointmentResponse(appointment);
          
          const expectedDuration = Math.floor(
            (appointment.endTime.getTime() - appointment.startTime.getTime()) / (1000 * 60)
          );
          
          expect(result.duration).toBe(expectedDuration);
          expect(Number.isInteger(result.duration)).toBe(true);
        }
      ),
      { numRuns: 100 }
    );
  });
});
```

### Unit Test Coverage

Unit tests should cover:

1. **Field Transformation Examples**:
   - Test specific appointment with known values
   - Verify all field names are correctly transformed
   - Verify all values are preserved

2. **Edge Cases**:
   - Null client relation
   - Null therapist profile
   - Empty firstName/lastName combinations
   - Invalid time ranges (endTime < startTime)
   - Null/missing optional fields

3. **Integration Tests**:
   - Test AppointmentService query includes
   - Test end-to-end transformation from database to API response
   - Test all API endpoints return enriched format

### Test Data Generators (Arbitraries)

For property-based testing, create generators for:

```typescript
// Generate random appointment with all fields
const appointmentArbitrary = () => fc.record({
  id: fc.integer({ min: 1 }),
  therapistId: fc.integer({ min: 1 }),
  clientId: fc.option(fc.integer({ min: 1 })),
  startTime: fc.date(),
  endTime: fc.date(),
  type: fc.constantFrom('individual', 'couples', 'family', 'group'),
  status: fc.constantFrom('scheduled', 'confirmed', 'completed', 'cancelled'),
  consultingReason: fc.option(fc.string()),
  notes: fc.option(fc.string()),
  videoRoomId: fc.option(fc.string()),
  createdAt: fc.date(),
  client: fc.option(userArbitrary()),
  therapist: userWithProfileArbitrary()
});

// Generate appointment with valid time range
const appointmentWithValidTimesArbitrary = () => 
  appointmentArbitrary().filter(apt => 
    apt.endTime.getTime() > apt.startTime.getTime()
  );

// Generate user with profile data
const userArbitrary = () => fc.record({
  id: fc.integer({ min: 1 }),
  firstName: fc.string(),
  lastName: fc.string(),
  gender: fc.option(fc.constantFrom('male', 'female', 'non-binary')),
  dateOfBirth: fc.option(fc.date()),
  profilePhoto: fc.option(fc.webUrl())
});

// Generate therapist with profile
const userWithProfileArbitrary = () => fc.record({
  ...userArbitrary(),
  therapistProfile: fc.option(fc.record({
    title: fc.option(fc.string()),
    location: fc.option(fc.string())
  }))
});
```

### Testing Checklist

- [ ] All 9 correctness properties have corresponding property-based tests
- [ ] Each property test runs minimum 100 iterations
- [ ] Edge cases are covered by unit tests
- [ ] Integration tests verify database query includes
- [ ] All API endpoints are tested for enriched response format
- [ ] Error handling is tested for all failure scenarios
- [ ] Test coverage is above 90% for modified services
