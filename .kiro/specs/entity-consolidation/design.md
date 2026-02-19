# Design Document: Entity Consolidation

## Overview

This design consolidates the telehealth application's entity model from multiple overlapping naming conventions (patients/clients, doctors/therapists, sessions/visits/appointments) into three core entities: Client, Therapist, and Appointment. The consolidation eliminates the data transformation layer, standardizes naming across all system layers, and establishes a single source of truth for entity definitions.

The current system has evolved with inconsistent naming:
- Database uses User + TherapistProfile/ClientProfile
- APIs mix /doctors, /therapists, /patients, /clients endpoints
- Transformation services map between naming conventions
- Frontend uses mixed terminology

The target architecture will:
- Use Client, Therapist, Appointment consistently everywhere
- Remove transformation layer entirely
- Maintain backward compatibility through API aliases
- Preserve all existing functionality and data

## Architecture

### Current Architecture

```
┌─────────────┐
│  Frontend   │
│ (mixed      │
│  naming)    │
└──────┬──────┘
       │
       ▼
┌─────────────────────────────────┐
│      API Gateway                │
│  /doctors, /therapists,         │
│  /patients, /appointments       │
└──────┬──────────────────────────┘
       │
       ▼
┌─────────────────────────────────┐
│    Lambda Handlers              │
│  - therapist-basic-info/        │
│  - therapist-profile/           │
│  - doctors/ (legacy)            │
│  - patients/ (legacy)           │
│  - appointments/                │
└──────┬──────────────────────────┘
       │
       ▼
┌─────────────────────────────────┐
│  Transformation Services        │
│  - DataTransformationService    │
│  - AvailabilityTransformation   │
│    (maps doctor↔therapist,      │
│     patient↔client)             │
└──────┬──────────────────────────┘
       │
       ▼
┌─────────────────────────────────┐
│    Prisma ORM                   │
│  - User (role: therapist/client)│
│  - TherapistProfile             │
│  - ClientProfile                │
│  - Appointment                  │
└──────┬──────────────────────────┘
       │
       ▼
┌─────────────────────────────────┐
│    PostgreSQL Database          │
└─────────────────────────────────┘
```

### Target Architecture

```
┌─────────────┐
│  Frontend   │
│ (client,    │
│  therapist) │
└──────┬──────┘
       │
       ▼
┌─────────────────────────────────┐
│      API Gateway                │
│  /clients, /therapists,         │
│  /appointments                  │
│  (legacy aliases supported)     │
└──────┬──────────────────────────┘
       │
       ▼
┌─────────────────────────────────┐
│    Lambda Handlers              │
│  - clients/                     │
│  - therapists/                  │
│  - appointments/                │
│  (direct Prisma access)         │
└──────┬──────────────────────────┘
       │
       ▼
┌─────────────────────────────────┐
│    Prisma ORM                   │
│  - User (role: therapist/client)│
│  - TherapistProfile             │
│  - ClientProfile                │
│  - Appointment                  │
│  (no transformation needed)     │
└──────┬──────────────────────────┘
       │
       ▼
┌─────────────────────────────────┐
│    PostgreSQL Database          │
└─────────────────────────────────┘
```

Key architectural changes:
1. Remove DataTransformationService layer
2. Lambda handlers work directly with Prisma entities
3. API responses use native Prisma entity format
4. Consistent naming throughout the stack
5. Legacy API endpoints maintained as aliases

## Attribute Naming Conventions

This section defines the MANDATORY naming conventions for ALL attributes (field names, properties, variables, parameters) across every layer of the system. NO exceptions are permitted - all code must follow these conventions.

### Database Schema Attributes (Prisma)

**Column Naming Rules:**
- All foreign key columns MUST use `clientId` or `therapistId` (camelCase in Prisma, snake_case in PostgreSQL)
- All relationship fields MUST use `client`, `therapist`, or `appointment` terminology
- NO columns may use `patientId`, `doctorId`, `sessionId`, `visitId`, or any legacy terminology

**Examples:**
```prisma
// ✅ CORRECT
model Appointment {
  therapistId  Int
  clientId     Int?
  therapist    User  @relation("therapist", fields: [therapistId], references: [id])
  client       User? @relation("client", fields: [clientId], references: [id])
}

model ClientProfile {
  assignedTherapistId  Int?
  assignedTherapist    TherapistProfile? @relation("assignedTherapist", fields: [assignedTherapistId], references: [userId])
}

// ❌ INCORRECT - NEVER USE THESE
model Appointment {
  doctorId    Int  // WRONG
  patientId   Int  // WRONG
  sessionId   Int  // WRONG
}
```

### API Request/Response Attributes

**JSON Field Naming Rules:**
- All JSON fields MUST use snake_case format
- All entity references MUST use `client`, `therapist`, or `appointment` terminology
- All foreign key fields MUST use `client_id`, `therapist_id`, or `appointment_id`
- NO fields may use `patient`, `doctor`, `session`, `visit`, or any legacy terminology

**Examples:**
```json
// ✅ CORRECT
{
  "client": {
    "id": 1,
    "first_name": "John",
    "client_profile": {
      "assigned_therapist_id": 5
    }
  },
  "therapist": {
    "id": 5,
    "therapist_profile": {
      "accepting_new_clients": true
    }
  },
  "appointment": {
    "id": 100,
    "therapist_id": 5,
    "client_id": 1
  }
}

// ❌ INCORRECT - NEVER USE THESE
{
  "patient": {},           // WRONG
  "doctor": {},            // WRONG
  "doctor_id": 5,          // WRONG
  "patient_id": 1,         // WRONG
  "session_id": 100        // WRONG
}
```

### TypeScript Interface Properties

**Property Naming Rules:**
- All interface properties MUST use camelCase format
- All entity type names MUST be `Client`, `Therapist`, or `Appointment`
- All foreign key properties MUST use `clientId`, `therapistId`, or `appointmentId`
- NO properties may use `Patient`, `Doctor`, `Session`, `Visit`, `patientId`, `doctorId`, or any legacy terminology

**Examples:**
```typescript
// ✅ CORRECT
interface Client {
  id: number;
  firstName: string;
  clientProfile?: ClientProfile;
}

interface ClientProfile {
  userId: number;
  assignedTherapistId?: number;
  assignedTherapist?: TherapistProfile;
}

interface Appointment {
  id: number;
  therapistId: number;
  clientId?: number;
  therapist?: Therapist;
  client?: Client;
}

// ❌ INCORRECT - NEVER USE THESE
interface Patient {}        // WRONG
interface Doctor {}         // WRONG
interface Session {}        // WRONG

interface Appointment {
  doctorId: number;        // WRONG
  patientId: number;       // WRONG
}
```

### Variable Names

**Variable Naming Rules:**
- All variables storing entity data MUST use `client`, `therapist`, or `appointment` terminology
- All variables storing IDs MUST use `clientId`, `therapistId`, or `appointmentId`
- NO variables may use `patient`, `doctor`, `session`, `visit`, or any legacy terminology

**Examples:**
```typescript
// ✅ CORRECT
const client = await prisma.user.findUnique({ where: { id: clientId } });
const therapist = await prisma.user.findUnique({ where: { id: therapistId } });
const appointment = await prisma.appointment.findUnique({ where: { id: appointmentId } });
const clientProfile = client.clientProfile;
const therapistProfile = therapist.therapistProfile;
const assignedTherapistId = clientProfile.assignedTherapistId;

// ❌ INCORRECT - NEVER USE THESE
const patient = await prisma.user.findUnique(...);     // WRONG
const doctor = await prisma.user.findUnique(...);      // WRONG
const session = await prisma.appointment.findUnique(...); // WRONG
const patientId = 123;                                 // WRONG
const doctorId = 456;                                  // WRONG
```

### Function Parameters

**Parameter Naming Rules:**
- All function parameters for entity IDs MUST use `clientId`, `therapistId`, or `appointmentId`
- All function parameters for entity objects MUST use `client`, `therapist`, or `appointment`
- NO parameters may use `patientId`, `doctorId`, `sessionId`, `patient`, `doctor`, or any legacy terminology

**Examples:**
```typescript
// ✅ CORRECT
async function getClient(clientId: number): Promise<Client> { }
async function getTherapist(therapistId: number): Promise<Therapist> { }
async function createAppointment(therapistId: number, clientId: number): Promise<Appointment> { }
async function updateClient(clientId: number, client: Partial<Client>): Promise<Client> { }
async function assignTherapist(clientId: number, therapistId: number): Promise<void> { }

// ❌ INCORRECT - NEVER USE THESE
async function getPatient(patientId: number) { }      // WRONG
async function getDoctor(doctorId: number) { }        // WRONG
async function createSession(doctorId: number, patientId: number) { } // WRONG
async function updatePatient(patientId: number, patient: any) { }     // WRONG
```

### Query Parameters

**Query Parameter Naming Rules:**
- All URL query parameters MUST use `clientId`, `therapistId`, or `appointmentId`
- NO query parameters may use `patientId`, `doctorId`, `sessionId`, or any legacy terminology

**Examples:**
```typescript
// ✅ CORRECT
GET /appointments?clientId=123
GET /appointments?therapistId=456
GET /clients?assignedTherapistId=789
GET /therapists?acceptingNewClients=true

// ❌ INCORRECT - NEVER USE THESE
GET /appointments?patientId=123    // WRONG
GET /appointments?doctorId=456     // WRONG
GET /sessions?visitId=789          // WRONG
```

### Error Messages and Logs

**Error Message Naming Rules:**
- All error messages MUST reference `client`, `therapist`, or `appointment`
- All log messages MUST use `clientId`, `therapistId`, or `appointmentId`
- NO error messages or logs may use `patient`, `doctor`, `session`, `visit`, or any legacy terminology

**Examples:**
```typescript
// ✅ CORRECT
throw new Error(`Client with ID ${clientId} not found`);
throw new Error(`Therapist with ID ${therapistId} not found`);
throw new Error(`Appointment with ID ${appointmentId} not found`);
logger.info(`Client ${clientId} assigned to therapist ${therapistId}`);

// ❌ INCORRECT - NEVER USE THESE
throw new Error(`Patient with ID ${patientId} not found`);  // WRONG
throw new Error(`Doctor with ID ${doctorId} not found`);    // WRONG
logger.info(`Patient ${patientId} assigned to doctor ${doctorId}`); // WRONG
```

### Configuration and Infrastructure

**Resource Naming Rules:**
- All Lambda function names MUST use `client`, `therapist`, or `appointment` terminology
- All API Gateway routes MUST use `/clients`, `/therapists`, or `/appointments` paths
- All CloudWatch log groups MUST reference `client`, `therapist`, or `appointment`
- All IAM policy names MUST use `client`, `therapist`, or `appointment` terminology
- NO infrastructure resources may use `patient`, `doctor`, `session`, `visit`, or any legacy terminology

**Examples:**
```yaml
# ✅ CORRECT
Functions:
  GetClient:
    Handler: src/lambdas/clients/handler.getClient
  GetTherapist:
    Handler: src/lambdas/therapists/handler.getTherapist
  CreateAppointment:
    Handler: src/lambdas/appointments/handler.createAppointment

Events:
  - http:
      path: /clients/{clientId}
  - http:
      path: /therapists/{therapistId}
  - http:
      path: /appointments/{appointmentId}

# ❌ INCORRECT - NEVER USE THESE
Functions:
  GetPatient:              # WRONG
  GetDoctor:               # WRONG
  CreateSession:           # WRONG

Events:
  - http:
      path: /patients/{patientId}    # WRONG
  - http:
      path: /doctors/{doctorId}      # WRONG
```

## Components and Interfaces

### 1. Database Schema (Prisma)

The Prisma schema already uses the target entity model. No changes needed to table structure, only to ensure consistent usage throughout the application.

**All column names and relationship fields follow the attribute naming conventions defined above.**

**Existing Schema (No Changes Required):**

```prisma
model User {
  id                    Int                   @id @default(autoincrement())
  email                 String                @unique
  firstName             String
  lastName              String
  role                  String                // 'therapist', 'client', 'admin'
  gender                String?
  dateOfBirth           DateTime?
  profilePhoto          String?
  isActive              Boolean               @default(true)
  organizationId        Int?
  
  organization          Organization?         @relation(fields: [organizationId], references: [id])
  therapistProfile      TherapistProfile?
  clientProfile         ClientProfile?
  appointmentsAsTherapist Appointment[]       @relation("therapist")
  appointmentsAsClient  Appointment[]         @relation("client")
  clinicalNotes         ClinicalNote[]
}

model TherapistProfile {
  userId                Int                   @id
  title                 String?
  licenseNumber         String?
  clinicalSpecialties   String[]              @default([])
  therapeuticModalities String[]              @default([])
  languagesSpoken       String[]              @default([])
  sessionLengthsOffered Int[]                 @default([])
  acceptedInsurances    String[]              @default([])
  sessionFees           Float?
  bio                   String?
  yearsOfExperience     Int?
  location              String?
  rating                Float?
  acceptingNewClients   Boolean               @default(true)
  weeklySchedule        Json?
  timezone              String                @default("UTC")
  
  user                  User                  @relation(fields: [userId], references: [id], onDelete: Cascade)
  clientProfiles        ClientProfile[]       @relation("assignedTherapist")
}

model ClientProfile {
  userId                Int                   @id
  assignedTherapistId   Int?
  medicalHistory        Json?
  treatmentPlan         Json?
  safetyRiskLevel       String?
  safetyRiskAssessment  Json?
  emergencyContact      Json?
  insuranceProvider     String?
  insurancePolicyNumber String?
  insuranceGroupNumber  String?
  preferredSessionLength Int?
  preferredTherapyType  String?
  
  user                  User                  @relation(fields: [userId], references: [id], onDelete: Cascade)
  assignedTherapist     TherapistProfile?     @relation("assignedTherapist", fields: [assignedTherapistId], references: [userId])
}

model Appointment {
  id                    Int                   @id @default(autoincrement())
  organizationId        Int?
  therapistId           Int
  clientId              Int?
  startTime             DateTime
  endTime               DateTime
  type                  String
  status                String                @default("scheduled")
  consultingReason      String?
  sessionFees           Float?
  gst                   Float?
  serviceCharge         Float?
  totalFees             Float?
  notes                 String?
  videoRoomUrl          String?
  videoRoomId           String?
  cancelledAt           DateTime?
  cancelledBy           Int?
  cancellationReason    String?
  
  organization          Organization?         @relation(fields: [organizationId], references: [id])
  therapist             User                  @relation("therapist", fields: [therapistId], references: [id])
  client                User?                 @relation("client", fields: [clientId], references: [id])
  clinicalNotes         ClinicalNote[]
}
```

### 2. TypeScript Type Definitions

**CRITICAL: All property names in these interfaces follow the camelCase attribute naming conventions. All foreign keys use `clientId`, `therapistId`, or `appointmentId`. NO legacy terminology is permitted.**

**New Consolidated Types (src/shared/types.ts):**

```typescript
// Core entity types matching Prisma schema
// NOTE: All properties use camelCase and client/therapist/appointment terminology
export interface Client {
  id: number;
  email: string;
  firstName: string;
  lastName: string;
  role: 'client';
  gender?: string;
  dateOfBirth?: Date;
  profilePhoto?: string;
  isActive: boolean;
  organizationId?: number;
  createdAt: Date;
  updatedAt: Date;
  clientProfile?: ClientProfile;  // Uses 'clientProfile', NOT 'patientProfile'
}

// NOTE: Uses 'assignedTherapistId', NOT 'assignedDoctorId' or 'assignedProviderId'
export interface ClientProfile {
  userId: number;
  assignedTherapistId?: number;  // Foreign key uses 'therapistId' convention
  medicalHistory?: Record<string, any>;
  treatmentPlan?: Record<string, any>;
  safetyRiskLevel?: string;
  safetyRiskAssessment?: Record<string, any>;
  emergencyContact?: Record<string, any>;
  insuranceProvider?: string;
  insurancePolicyNumber?: string;
  insuranceGroupNumber?: string;
  preferredSessionLength?: number;
  preferredTherapyType?: string;
  createdAt: Date;
  updatedAt: Date;
}

// NOTE: All properties use 'therapist' terminology, NOT 'doctor' or 'provider'
export interface Therapist {
  id: number;
  email: string;
  firstName: string;
  lastName: string;
  role: 'therapist';
  gender?: string;
  dateOfBirth?: Date;
  profilePhoto?: string;
  isActive: boolean;
  organizationId?: number;
  createdAt: Date;
  updatedAt: Date;
  therapistProfile?: TherapistProfile;  // Uses 'therapistProfile', NOT 'doctorProfile'
}

export interface TherapistProfile {
  userId: number;
  title?: string;
  licenseNumber?: string;
  licenseState?: string;
  licenseExpiration?: Date;
  npi?: string;
  clinicalSpecialties: string[];
  therapeuticModalities: string[];
  languagesSpoken: string[];
  sessionLengthsOffered: number[];
  acceptedInsurances: string[];
  sessionFees?: number;
  bio?: string;
  yearsOfExperience?: number;
  location?: string;
  rating?: number;
  acceptingNewClients: boolean;
  weeklySchedule?: Record<string, any>;
  timezone: string;
  createdAt: Date;
  updatedAt: Date;
}

// NOTE: All foreign keys use 'clientId' and 'therapistId', NOT 'patientId' or 'doctorId'
export interface Appointment {
  id: number;
  organizationId?: number;
  therapistId: number;  // Foreign key uses 'therapistId', NOT 'doctorId'
  clientId?: number;    // Foreign key uses 'clientId', NOT 'patientId'
  startTime: Date;
  endTime: Date;
  type: string;
  status: string;
  consultingReason?: string;
  sessionFees?: number;
  gst?: number;
  serviceCharge?: number;
  totalFees?: number;
  notes?: string;
  videoRoomUrl?: string;
  videoRoomId?: string;
  cancelledAt?: Date;
  cancelledBy?: number;
  cancellationReason?: string;
  createdAt: Date;
  updatedAt: Date;
  therapist?: Therapist;  // Nested object uses 'therapist', NOT 'doctor'
  client?: Client;        // Nested object uses 'client', NOT 'patient'
}

// API request/response types
// NOTE: All properties follow camelCase convention for TypeScript
export interface ClientCreateRequest {
  email: string;
  firstName: string;
  lastName: string;
  gender?: string;
  dateOfBirth?: string;
  profilePhoto?: string;
  organizationId?: number;
  clientProfile?: Partial<ClientProfile>;  // Uses 'clientProfile', NOT 'patientProfile'
}

export interface TherapistCreateRequest {
  email: string;
  firstName: string;
  lastName: string;
  gender?: string;
  dateOfBirth?: string;
  profilePhoto?: string;
  organizationId?: number;
  therapistProfile?: Partial<TherapistProfile>;  // Uses 'therapistProfile', NOT 'doctorProfile'
}

// NOTE: All foreign key parameters use 'clientId' and 'therapistId'
export interface AppointmentCreateRequest {
  therapistId: number;  // Uses 'therapistId', NOT 'doctorId'
  clientId?: number;    // Uses 'clientId', NOT 'patientId'
  startTime: string;
  endTime: string;
  type: string;
  consultingReason?: string;
  sessionFees?: number;
  notes?: string;
}

export interface AppointmentUpdateRequest {
  startTime?: string;
  endTime?: string;
  type?: string;
  status?: string;
  consultingReason?: string;
  sessionFees?: number;
  notes?: string;
  videoRoomUrl?: string;
  videoRoomId?: string;
}
```

### 3. Lambda Handler Structure

**Lambda Functions to Remove:**
- `src/lambdas/doctors/` - Remove entirely
- `src/lambdas/patients/` - Remove entirely  
- Any authentication Lambda functions (sign up, sign in) - Remove entirely

**Lambda Functions to Keep and Update:**
- `src/lambdas/therapists/` - Update to remove transformation service usage
- `src/lambdas/clients/` - Create new (or rename from patients if exists)
- `src/lambdas/appointments/` - Update to remove transformation service usage
- `src/lambdas/therapist-availability/` - Update to use consistent naming
- `src/lambdas/therapist-search/` - Update to use consistent naming
- `src/lambdas/therapist-aggregation/` - Update to use consistent naming
- `src/lambdas/clinical-notes/` - Update to use consistent naming
- `src/lambdas/chatbot/` - Keep as is
- `src/lambdas/chatbot-websocket/` - Keep as is

**Clients Lambda (src/lambdas/clients/):**

**CRITICAL: All variables, parameters, and function names use client/therapist/appointment terminology. All IDs use clientId/therapistId/appointmentId naming.**

```typescript
// src/lambdas/clients/src/handler.ts
import { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from 'aws-lambda';
import { PrismaClient } from '@prisma/client';
import { Client, ClientCreateRequest } from '../../../shared/types';

const prisma = new PrismaClient();

// NOTE: Function name uses 'handler', parameters use standard AWS types
export async function handler(
  event: APIGatewayProxyEventV2
): Promise<APIGatewayProxyResultV2> {
  const { httpMethod, pathParameters, body } = event;
  
  try {
    switch (httpMethod) {
      case 'GET':
        // NOTE: Path parameter uses 'clientId', NOT 'patientId'
        if (pathParameters?.clientId) {
          return await getClient(parseInt(pathParameters.clientId));
        }
        return await listClients(event.queryStringParameters);
      
      case 'POST':
        return await createClient(JSON.parse(body || '{}'));
      
      case 'PUT':
        // NOTE: Path parameter uses 'clientId', NOT 'patientId'
        if (pathParameters?.clientId) {
          return await updateClient(
            parseInt(pathParameters.clientId),
            JSON.parse(body || '{}')
          );
        }
        break;
      
      case 'DELETE':
        // NOTE: Path parameter uses 'clientId', NOT 'patientId'
        if (pathParameters?.clientId) {
          return await deleteClient(parseInt(pathParameters.clientId));
        }
        break;
    }
    
    return {
      statusCode: 400,
      body: JSON.stringify({ error: 'Invalid request' })
    };
  } catch (error) {
    return {
      statusCode: 500,
      body: JSON.stringify({ error: error.message })
    };
  }
}

// NOTE: Function parameter uses 'clientId', NOT 'patientId' or 'userId'
async function getClient(clientId: number): Promise<APIGatewayProxyResultV2> {
  // NOTE: Variable name uses 'client', NOT 'patient' or 'user'
  const client = await prisma.user.findUnique({
    where: { id: clientId, role: 'client' },
    include: { clientProfile: true }  // Include uses 'clientProfile', NOT 'patientProfile'
  });
  
  if (!client) {
    return {
      statusCode: 404,
      // NOTE: Error message uses 'Client', NOT 'Patient'
      body: JSON.stringify({ error: 'Client not found' })
    };
  }
  
  return {
    statusCode: 200,
    // NOTE: Response key uses 'client', NOT 'patient'
    body: JSON.stringify({ client })
  };
}

async function listClients(
  queryParams?: Record<string, string>
): Promise<APIGatewayProxyResultV2> {
  // NOTE: Variable name uses 'clients', NOT 'patients'
  const clients = await prisma.user.findMany({
    where: { role: 'client' },
    include: { clientProfile: true }
  });
  
  return {
    statusCode: 200,
    // NOTE: Response key uses 'clients', NOT 'patients'
    body: JSON.stringify({ clients })
  };
}

// NOTE: Function parameter uses 'data' of type ClientCreateRequest
async function createClient(
  data: ClientCreateRequest
): Promise<APIGatewayProxyResultV2> {
  // NOTE: Variable name uses 'client', NOT 'patient'
  const client = await prisma.user.create({
    data: {
      email: data.email,
      firstName: data.firstName,
      lastName: data.lastName,
      role: 'client',
      gender: data.gender,
      dateOfBirth: data.dateOfBirth ? new Date(data.dateOfBirth) : undefined,
      profilePhoto: data.profilePhoto,
      organizationId: data.organizationId,
      // NOTE: Nested create uses 'clientProfile', NOT 'patientProfile'
      clientProfile: data.clientProfile ? {
        create: data.clientProfile
      } : undefined
    },
    include: { clientProfile: true }
  });
  
  return {
    statusCode: 201,
    // NOTE: Response key uses 'client', NOT 'patient'
    body: JSON.stringify({ client })
  };
}

// NOTE: Function parameters use 'clientId' and 'data'
async function updateClient(
  clientId: number,
  data: Partial<ClientCreateRequest>
): Promise<APIGatewayProxyResultV2> {
  // NOTE: Variable name uses 'client', NOT 'patient'
  const client = await prisma.user.update({
    where: { id: clientId, role: 'client' },
    data: {
      firstName: data.firstName,
      lastName: data.lastName,
      gender: data.gender,
      profilePhoto: data.profilePhoto,
      // NOTE: Nested upsert uses 'clientProfile', NOT 'patientProfile'
      clientProfile: data.clientProfile ? {
        upsert: {
          create: data.clientProfile,
          update: data.clientProfile
        }
      } : undefined
    },
    include: { clientProfile: true }
  });
  
  return {
    statusCode: 200,
    // NOTE: Response key uses 'client', NOT 'patient'
    body: JSON.stringify({ client })
  };
}

// NOTE: Function parameter uses 'clientId', NOT 'patientId'
async function deleteClient(
  clientId: number
): Promise<APIGatewayProxyResultV2> {
  await prisma.user.update({
    where: { id: clientId, role: 'client' },
    data: { isActive: false }
  });
  
  return {
    statusCode: 204,
    body: ''
  };
}
```

**Therapists Lambda (src/lambdas/therapists/):**

Similar structure to clients Lambda, handling therapist-specific operations with TherapistProfile includes.

**Appointments Lambda (src/lambdas/appointments/):**

Already exists but needs updates to remove transformation service calls and use native Prisma entities.

### 4. API Gateway Routes

**New Primary Routes:**
- `GET /clients` - List all clients
- `POST /clients` - Create new client
- `GET /clients/{clientId}` - Get client by ID
- `PUT /clients/{clientId}` - Update client
- `DELETE /clients/{clientId}` - Soft delete client

- `GET /therapists` - List all therapists
- `POST /therapists` - Create new therapist
- `GET /therapists/{therapistId}` - Get therapist by ID
- `PUT /therapists/{therapistId}` - Update therapist
- `DELETE /therapists/{therapistId}` - Soft delete therapist
- `GET /therapists/{therapistId}/availability` - Get availability
- `PUT /therapists/{therapistId}/availability` - Update availability

- `GET /appointments` - List appointments
- `POST /appointments` - Create appointment
- `GET /appointments/{appointmentId}` - Get appointment by ID
- `PUT /appointments/{appointmentId}` - Update appointment
- `DELETE /appointments/{appointmentId}` - Cancel appointment
- `GET /appointments/client` - Get client's appointments
- `GET /appointments/therapist` - Get therapist's appointments

**Legacy Routes (To Be Removed):**
- `/doctors/*` - Remove entirely
- `/patients/*` - Remove entirely
- `/legacy/doctors/*` - Remove entirely
- Sign up/sign in endpoints - Remove entirely (authentication handled separately)

No backward compatibility redirects will be maintained. All clients must migrate to the new `/clients`, `/therapists`, and `/appointments` endpoints.

### 5. Response Format Standardization

**CRITICAL: All API responses use snake_case for field names and client/therapist/appointment terminology. NO camelCase in JSON responses. NO legacy terminology.**

**API Response Format:**

All responses will use snake_case for field names and consistent entity naming:

```json
{
  "client": {
    "id": 1,
    "email": "client@example.com",
    "first_name": "John",           // snake_case, NOT firstName
    "last_name": "Doe",              // snake_case, NOT lastName
    "role": "client",
    "profile_photo": "https://...",  // snake_case, NOT profilePhoto
    "is_active": true,               // snake_case, NOT isActive
    "created_at": "2024-01-01T00:00:00Z",  // snake_case, NOT createdAt
    "updated_at": "2024-01-01T00:00:00Z",  // snake_case, NOT updatedAt
    "client_profile": {              // Uses 'client_profile', NOT 'patient_profile'
      "user_id": 1,                  // snake_case, NOT userId
      "assigned_therapist_id": 5,    // Uses 'therapist_id', NOT 'doctor_id'
      "medical_history": {},
      "safety_risk_level": "low"     // snake_case, NOT safetyRiskLevel
    }
  }
}
```

```json
{
  "therapist": {                     // Uses 'therapist', NOT 'doctor'
    "id": 5,
    "email": "therapist@example.com",
    "first_name": "Jane",
    "last_name": "Smith",
    "role": "therapist",
    "profile_photo": "https://...",
    "is_active": true,
    "created_at": "2024-01-01T00:00:00Z",
    "updated_at": "2024-01-01T00:00:00Z",
    "therapist_profile": {           // Uses 'therapist_profile', NOT 'doctor_profile'
      "user_id": 5,
      "title": "Clinical Psychologist",
      "license_number": "PSY12345",  // snake_case, NOT licenseNumber
      "clinical_specialties": ["anxiety", "depression"],  // snake_case
      "years_of_experience": 10,     // snake_case, NOT yearsOfExperience
      "rating": 4.8,
      "accepting_new_clients": true  // snake_case, NOT acceptingNewClients
    }
  }
}
```

```json
{
  "appointment": {                   // Uses 'appointment', NOT 'session' or 'visit'
    "id": 100,
    "therapist_id": 5,               // Uses 'therapist_id', NOT 'doctor_id'
    "client_id": 1,                  // Uses 'client_id', NOT 'patient_id'
    "start_time": "2024-01-15T10:00:00Z",  // snake_case, NOT startTime
    "end_time": "2024-01-15T11:00:00Z",    // snake_case, NOT endTime
    "type": "individual",
    "status": "scheduled",
    "consulting_reason": "Anxiety management",  // snake_case
    "session_fees": 150.00,          // snake_case, NOT sessionFees
    "total_fees": 165.00,            // snake_case, NOT totalFees
    "created_at": "2024-01-01T00:00:00Z",
    "therapist": {                   // Nested object uses 'therapist', NOT 'doctor'
      "id": 5,
      "first_name": "Jane",
      "last_name": "Smith"
    },
    "client": {                      // Nested object uses 'client', NOT 'patient'
      "id": 1,
      "first_name": "John",
      "last_name": "Doe"
    }
  }
}
```

**Query Parameter Examples:**
```
GET /appointments?client_id=123        // Uses 'client_id', NOT 'patient_id'
GET /appointments?therapist_id=456     // Uses 'therapist_id', NOT 'doctor_id'
GET /clients?assigned_therapist_id=789 // Uses 'assigned_therapist_id'
```

### 6. Transformation Service Removal Strategy

**Files to Remove:**
- `src/lib/data-transformation-service.ts`
- `src/lib/data-transformation-service.js`

**Files to Keep:**
- `src/lib/availability-transformation-service.ts` (handles schedule-specific transformations, not entity naming)

**Migration Strategy:**

1. Identify all imports of `DataTransformationService`
2. Replace transformation calls with direct Prisma entity usage
3. Update response formatting to use native Prisma entities
4. Remove transformation service files
5. Update tests to work with native entities

**Example Transformation Removal:**

Before:
```typescript
import { DataTransformationService } from '../../../lib/data-transformation-service';

const user = await prisma.user.findUnique({
  where: { id: therapistId, role: 'therapist' },
  include: { therapistProfile: true }
});

const doctor = DataTransformationService.transformTherapistToDoctor(
  user,
  user.therapistProfile
);

return {
  statusCode: 200,
  body: JSON.stringify({ doctor })
};
```

After:
```typescript
const therapist = await prisma.user.findUnique({
  where: { id: therapistId, role: 'therapist' },
  include: { therapistProfile: true }
});

return {
  statusCode: 200,
  body: JSON.stringify({ therapist })
};
```

## Data Models

The data models remain unchanged from the current Prisma schema. The consolidation is about consistent naming and usage, not schema changes.

**Key Relationships:**
- User (role='therapist') ← 1:1 → TherapistProfile
- User (role='client') ← 1:1 → ClientProfile
- Appointment → therapistId (FK to User)
- Appointment → clientId (FK to User)
- ClientProfile → assignedTherapistId (FK to TherapistProfile)

**No Database Migrations Required:**
The Prisma schema already uses the target entity model. The consolidation is about removing the transformation layer and using consistent naming in application code.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system—essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*


### Property Reflection

After analyzing all acceptance criteria, I've identified several areas where properties can be consolidated:

**Consolidation Opportunities:**
1. Properties about field naming (clientId/therapistId) across different layers (schema, API, services, frontend) can be combined into comprehensive naming consistency properties
2. Properties about file/directory naming across different components can be combined
3. Properties about type references across different layers can be combined
4. Properties about removing old terminology can be combined into comprehensive removal properties

**Consolidated Properties:**
- Instead of separate properties for "API responses use clientId" and "Service methods use clientId", create one property: "All system components use clientId/therapistId naming"
- Instead of separate properties for "Lambda directories use new names" and "Service files use new names", create one property: "All file system structure uses new entity names"
- Instead of separate properties for "No Patient interfaces" and "No Doctor interfaces", create one property: "No legacy entity type definitions exist"

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system—essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property Reflection

After analyzing all acceptance criteria, I've identified several areas where properties can be consolidated:

**Consolidation Opportunities:**
1. Properties about field naming (clientId/therapistId) across different layers (schema, API, services, frontend) can be combined into comprehensive naming consistency properties
2. Properties about file/directory naming across different components can be combined
3. Properties about type references across different layers can be combined
4. Properties about removing old terminology can be combined into comprehensive removal properties

**Consolidated Properties:**
- Instead of separate properties for "API responses use clientId" and "Service methods use clientId", create one property: "All system components use clientId/therapistId naming"
- Instead of separate properties for "Lambda directories use new names" and "Service files use new names", create one property: "All file system structure uses new entity names"
- Instead of separate properties for "No Patient interfaces" and "No Doctor interfaces", create one property: "No legacy entity type definitions exist"

### Correctness Properties

Property 1: Database Column Naming Consistency
*For any* column in the Prisma schema that references a User entity, the column name should use "clientId" or "therapistId" (never "patientId", "doctorId", "userId" for entity references)
**Validates: Requirements 1.6**

Property 2: Database Relationship Field Naming
*For any* relationship field in the Prisma schema, the field name should use "client", "therapist", or "appointment" terminology (never "patient", "doctor", "session", "visit")
**Validates: Requirements 1.6**

Property 3: Schema Field Preservation
*For any* field or relationship in the current Prisma schema, after consolidation the schema should contain an equivalent field or relationship with the same data type and constraints
**Validates: Requirements 1.7**

Property 4: API Response Root Key Naming
*For any* API response returning entity data, the root object key should be "client", "therapist", or "appointment" (never "patient", "doctor", "session", "visit")
**Validates: Requirements 2.7, 9.1, 9.2, 9.3**

Property 5: API Response Field Naming (snake_case)
*For any* field in an API response JSON object, the field name should use snake_case format (e.g., "first_name", "client_id", "therapist_id")
**Validates: Requirements 9.4**

Property 6: API Response Foreign Key Naming
*For any* foreign key field in an API response, the field name should be "client_id", "therapist_id", or "appointment_id" (never "patient_id", "doctor_id", "session_id", "visit_id")
**Validates: Requirements 2.8, 9.4**

Property 7: API Response Nested Object Naming
*For any* nested object in an API response, the object key should use "client", "therapist", "appointment", "client_profile", or "therapist_profile" terminology
**Validates: Requirements 9.3**

Property 8: Legacy API Endpoint Removal
*For any* HTTP request to paths /doctors/*, /patients/*, /sessions/*, /visits/*, or authentication endpoints, the system should return 404
**Validates: Requirements 2.4, 2.5, 2.6**

Property 9: TypeScript Interface Type Names
*For any* TypeScript interface definition representing an entity, the interface name should be "Client", "Therapist", "Appointment", "ClientProfile", or "TherapistProfile" (never "Patient", "Doctor", "Session", "Visit")
**Validates: Requirements 3.3, 7.1, 7.2**

Property 10: TypeScript Interface Property Naming (camelCase)
*For any* property in a TypeScript interface, the property name should use camelCase format (e.g., "firstName", "clientId", "therapistId")
**Validates: Requirements 7.3**

Property 11: TypeScript Interface Foreign Key Naming
*For any* TypeScript interface property representing a foreign key, the property name should be "clientId", "therapistId", or "appointmentId" (never "patientId", "doctorId", "sessionId")
**Validates: Requirements 7.3**

Property 12: Variable Naming in Lambda Handlers
*For any* variable in Lambda handler code that stores entity data, the variable name should use "client", "therapist", or "appointment" terminology (never "patient", "doctor", "session", "visit")
**Validates: Requirements 3.3, 6.2**

Property 13: Variable Naming for Entity IDs
*For any* variable in Lambda handler code that stores an entity ID, the variable name should be "clientId", "therapistId", or "appointmentId" (never "patientId", "doctorId", "sessionId")
**Validates: Requirements 3.3, 6.2**

Property 14: Function Parameter Naming
*For any* function parameter in Lambda handlers or services that accepts an entity ID, the parameter name should be "clientId", "therapistId", or "appointmentId" (never "patientId", "doctorId", "sessionId")
**Validates: Requirements 5.2**

Property 15: Function Parameter Entity Object Naming
*For any* function parameter that accepts an entity object, the parameter name should use "client", "therapist", or "appointment" terminology (never "patient", "doctor", "session")
**Validates: Requirements 5.2**

Property 16: Lambda File and Directory Naming
*For any* Lambda handler file or directory path, the path should contain "client", "therapist", or "appointment" (never "patient", "doctor", "session", "visit")
**Validates: Requirements 3.4, 5.4**

Property 17: Lambda Function Configuration Naming
*For any* Lambda function definition in template.yaml, the function name should use "client", "therapist", or "appointment" terminology (never "patient", "doctor", "session")
**Validates: Requirements 3.5, 10.2**

Property 18: Transformation Service Import Removal
*For any* TypeScript file in the codebase, there should be no import statements referencing "DataTransformationService"
**Validates: Requirements 4.3, 4.4**

Property 19: Transformation Method Call Removal
*For any* Lambda handler return statement, the returned data should not include calls to transformation methods (e.g., transformTherapistToDoctor, transformClientToPatient)
**Validates: Requirements 4.5, 4.6**

Property 20: Service Method Return Type Naming
*For any* service class method signature, the return type should use "Client", "Therapist", or "Appointment" types (never "Patient", "Doctor", "Session")
**Validates: Requirements 5.1, 5.3**

Property 21: Service Class Naming
*For any* service class name, it should use "Client", "Therapist", or "Appointment" terminology (never "Patient", "Doctor", "Session")
**Validates: Requirements 5.5**

Property 22: Frontend API Endpoint Usage
*For any* API call in frontend code, the endpoint path should use /clients, /therapists, or /appointments (never /patients, /doctors, /sessions, /visits)
**Validates: Requirements 6.1**

Property 23: Frontend Variable Naming
*For any* variable in frontend code that stores entity data, the variable name should use "client", "therapist", or "appointment" terminology (never "patient", "doctor", "session")
**Validates: Requirements 6.2, 6.3**

Property 24: Frontend Type Definition Naming
*For any* TypeScript type definition in frontend code, entity types should be named "Client", "Therapist", or "Appointment" (never "Patient", "Doctor", "Session")
**Validates: Requirements 6.4**

Property 25: Query Parameter Naming
*For any* URL query parameter in API calls, parameter names should use "clientId", "therapistId", or "appointmentId" (never "patientId", "doctorId", "sessionId")
**Validates: Requirements 2.8**

Property 26: Migration Data Preservation
*For any* database table, after running migrations the row count should remain unchanged
**Validates: Requirements 8.3**

Property 27: Migration Referential Integrity
*For any* foreign key relationship in the database, after running migrations all foreign key constraints should remain valid
**Validates: Requirements 8.4, 8.6**

Property 28: API Error Message Terminology
*For any* error response from the API, error messages should reference "client", "therapist", or "appointment" (never "patient", "doctor", "session", "visit")
**Validates: Requirements 9.6**

Property 29: Log Message Terminology
*For any* log message in the application, entity references should use "clientId", "therapistId", or "appointmentId" (never "patientId", "doctorId", "sessionId")
**Validates: Requirements 9.6**

Property 30: Infrastructure Resource Naming
*For any* AWS resource created by CDK or CloudFormation, the resource name should use "client", "therapist", or "appointment" terminology (never "patient", "doctor", "session")
**Validates: Requirements 10.1, 10.4, 10.5, 10.6**

Property 31: API Gateway Route Path Naming
*For any* API Gateway route definition in template.yaml, primary routes should use /clients, /therapists, or /appointments paths (never /patients, /doctors, /sessions)
**Validates: Requirements 10.3**

Property 32: Test Code Entity Type References
*For any* test file, entity type references should use "Client", "Therapist", or "Appointment" (never "Patient", "Doctor", "Session")
**Validates: Requirements 11.1**

Property 33: Test Code Variable Naming
*For any* variable in test code, entity variable names should use "client", "therapist", or "appointment" terminology (never "patient", "doctor", "session")
**Validates: Requirements 11.2**

Property 34: Test Code Field Name Assertions
*For any* test assertion checking entity properties, field names should use "clientId", "therapistId", or "appointmentId" (never "patientId", "doctorId", "sessionId")
**Validates: Requirements 11.3**

Property 35: Test File Naming
*For any* test file name, it should use "client", "therapist", or "appointment" terminology (never "patient", "doctor", "session")
**Validates: Requirements 11.4**

Property 36: Test Suite Execution Success
*For any* test in the test suite, after entity consolidation the test should pass without errors
**Validates: Requirements 11.6**

Property 37: Documentation Entity Terminology
*For any* README file or code comment, references to entities should use "client", "therapist", or "appointment" terminology (never "patient", "doctor", "session", "visit")
**Validates: Requirements 12.3, 12.4**

Property 38: CloudWatch Log Group Naming
*For any* CloudWatch log group name, it should reference "client", "therapist", or "appointment" (never "patient", "doctor", "session")
**Validates: Requirements 10.4**

Property 39: IAM Policy Naming
*For any* IAM policy name or description, it should use "client", "therapist", or "appointment" terminology (never "patient", "doctor", "session")
**Validates: Requirements 10.5**

## Error Handling

### Error Scenarios

1. **Entity Not Found**
   - Return 404 with message: "Client not found", "Therapist not found", or "Appointment not found"
   - Include entity ID in error details

2. **Invalid Entity Type**
   - Return 400 with message: "Invalid entity type"
   - Validate role field is 'client' or 'therapist'

3. **Foreign Key Violation**
   - Return 400 with message: "Invalid therapist_id" or "Invalid client_id"
   - Validate referenced entities exist before creating relationships

4. **Legacy Endpoint Removal**
   - Return 404 for any requests to /doctors/*, /patients/*, /sessions/*, /visits/*
   - Return 404 for any authentication endpoints (sign up, sign in)
   - Include message: "This endpoint has been removed. Please use /clients, /therapists, or /appointments"
   - Log attempts to access removed endpoints for monitoring

5. **Transformation Service Not Found**
   - Should not occur after removal
   - If encountered during migration, return 500 with clear error message

### Error Response Format

```json
{
  "error": {
    "code": "CLIENT_NOT_FOUND",
    "message": "Client with ID 123 not found",
    "status": 404,
    "timestamp": "2024-01-15T10:00:00Z",
    "path": "/clients/123"
  }
}
```

### Validation Rules

1. **Client Creation**
   - Email must be valid and unique
   - First name and last name required
   - Role must be 'client'

2. **Therapist Creation**
   - Email must be valid and unique
   - First name and last name required
   - Role must be 'therapist'
   - License number format validation if provided

3. **Appointment Creation**
   - Therapist ID must reference existing therapist
   - Client ID must reference existing client (if provided)
   - Start time must be before end time
   - Start time must be in the future
   - No overlapping appointments for therapist

## Testing Strategy

### Dual Testing Approach

The entity consolidation will be validated through both unit tests and property-based tests:

**Unit Tests:**
- Verify specific API endpoints return correct entity structure
- Test legacy endpoint redirects work correctly
- Verify transformation service files are removed
- Test error handling for invalid entity references
- Verify Prisma schema structure matches requirements

**Property-Based Tests:**
- Verify all API responses use consistent entity naming across random inputs
- Test that all file names follow naming conventions
- Verify all type references use correct entity names
- Test that no legacy terminology exists in codebase
- Verify foreign key naming consistency across all entities

### Property Test Configuration

All property-based tests will:
- Use fast-check library for TypeScript
- Run minimum 100 iterations per test
- Tag each test with feature name and property number
- Reference the design document property

Example test tag format:
```typescript
// Feature: entity-consolidation, Property 3: API Response Entity Naming
```

### Test Categories

1. **Schema Validation Tests**
   - Verify Prisma schema structure
   - Check column naming uses clientId/therapistId (never patientId/doctorId)
   - Check relationship field naming uses client/therapist/appointment
   - Validate relationships use correct foreign key names

2. **API Response Tests**
   - Verify response root keys use client/therapist/appointment
   - Check snake_case field naming (first_name, client_id, therapist_id)
   - Verify foreign key fields use client_id/therapist_id (never patient_id/doctor_id)
   - Validate nested objects use correct keys (client_profile, therapist_profile)

3. **TypeScript Type Definition Tests**
   - Verify interface names use Client/Therapist/Appointment (never Patient/Doctor/Session)
   - Check property naming uses camelCase (firstName, clientId, therapistId)
   - Verify foreign key properties use clientId/therapistId (never patientId/doctorId)
   - Validate no legacy type definitions exist

4. **Code Structure Tests**
   - Verify file and directory naming uses client/therapist/appointment
   - Check variable names use client/therapist/appointment (never patient/doctor/session)
   - Verify function parameter names use clientId/therapistId (never patientId/doctorId)
   - Check import statements don't reference DataTransformationService
   - Validate Lambda function names use correct terminology

5. **Query Parameter Tests**
   - Verify URL query parameters use clientId/therapistId/appointmentId
   - Check no legacy parameter names (patientId/doctorId/sessionId) exist

6. **Error Message and Logging Tests**
   - Verify error messages use client/therapist/appointment terminology
   - Check log messages use clientId/therapistId/appointmentId
   - Validate no legacy terminology in errors or logs

7. **Integration Tests**
   - Test end-to-end flows with new entity names
   - Verify legacy endpoints return 404
   - Test data preservation after consolidation

8. **Migration Tests**
   - Verify data integrity after migrations
   - Check foreign key constraints remain valid
   - Validate row counts unchanged

### Test Execution

Tests should be run in this order:
1. Schema validation tests (verify structure is correct)
2. Unit tests (verify specific functionality)
3. Property tests (verify universal properties)
4. Integration tests (verify end-to-end flows)
5. Migration tests (verify data preservation)

All tests must pass before deploying entity consolidation to production.
