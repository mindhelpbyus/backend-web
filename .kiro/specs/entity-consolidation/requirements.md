# Requirements Document

## Introduction

This specification defines the consolidation of the telehealth application's entity model from multiple overlapping concepts (patients/clients, doctors/therapists, sessions/visits/appointments) into three core entities: Client, Therapist, and Appointment. The consolidation will eliminate the data transformation layer, standardize naming conventions across all system layers (database, API, services, frontend), and establish a single source of truth for entity definitions.

## Glossary

- **Client**: A user receiving mental health services (formerly patient)
- **Therapist**: A licensed mental health professional providing services (formerly doctor)
- **Appointment**: A scheduled session between a client and therapist (formerly session or visit)
- **Entity**: A core data model representing a business concept
- **Transformation_Service**: A service layer that maps between different entity naming conventions
- **API_Endpoint**: A REST API route that exposes system functionality
- **Lambda_Handler**: An AWS Lambda function that processes API requests
- **Prisma_Schema**: The database schema definition using Prisma ORM
- **Database_Table**: A PostgreSQL table storing entity data
- **Service_Layer**: Business logic components that operate on entities
- **Frontend_Component**: User interface components that display or manipulate entities

## Requirements

### Requirement 1: Database Schema Consolidation

**User Story:** As a database administrator, I want all database tables to use Client, Therapist, and Appointment naming, so that the schema is consistent and self-documenting.

#### Acceptance Criteria

1. THE Prisma_Schema SHALL define a User table with role field distinguishing therapists and clients
2. THE Prisma_Schema SHALL define a TherapistProfile table linked to User records with role='therapist'
3. THE Prisma_Schema SHALL define a ClientProfile table linked to User records with role='client'
4. THE Prisma_Schema SHALL define an Appointment table with therapistId and clientId foreign keys
5. THE Prisma_Schema SHALL NOT contain any tables named Patient, Doctor, Session, or Visit
6. WHEN referencing users in relationships, THE Prisma_Schema SHALL use therapistId and clientId field names
7. THE Prisma_Schema SHALL maintain all existing fields and relationships from current schema

### Requirement 2: API Endpoint Naming Standardization

**User Story:** As an API consumer, I want all endpoints to use /clients, /therapists, and /appointments paths, so that the API is intuitive and consistent.

#### Acceptance Criteria

1. THE System SHALL expose API endpoints at /clients for client operations
2. THE System SHALL expose API endpoints at /therapists for therapist operations
3. THE System SHALL expose API endpoints at /appointments for appointment operations
4. THE System SHALL NOT expose endpoints at /patients, /doctors, /sessions, or /visits paths
5. THE System SHALL remove all legacy /doctors and /patients Lambda functions
6. THE System SHALL remove all sign up and sign in API endpoints
7. WHEN returning data from APIs, THE System SHALL use client, therapist, and appointment field names
8. WHEN API responses include nested objects, THE System SHALL use clientId and therapistId for foreign key references

### Requirement 3: Lambda Handler Consolidation

**User Story:** As a developer, I want Lambda handlers organized by Client, Therapist, and Appointment entities, so that the codebase structure matches the domain model.

#### Acceptance Criteria

1. THE System SHALL organize Lambda handlers in directories named clients/, therapists/, and appointments/
2. THE System SHALL NOT have Lambda handler directories named patients/, doctors/, sessions/, or visits/
3. WHEN Lambda handlers reference entities, THE System SHALL use Client, Therapist, and Appointment type names
4. THE System SHALL update all Lambda handler file names to reflect the new entity names
5. THE System SHALL update all Lambda function names in deployment configurations to use new entity names

### Requirement 4: Transformation Service Removal

**User Story:** As a developer, I want to eliminate the data transformation layer, so that there is no mapping overhead and a single source of truth for entity definitions.

#### Acceptance Criteria

1. THE System SHALL remove the data-transformation-service.ts file
2. THE System SHALL remove the data-transformation-service.js file
3. THE System SHALL remove all imports of DataTransformationService from Lambda handlers
4. THE System SHALL remove all imports of DataTransformationService from service layers
5. WHEN Lambda handlers return data, THE System SHALL return Prisma entities directly without transformation
6. THE System SHALL update all code that calls transformation methods to work with native entity formats
7. THE System SHALL maintain the availability-transformation-service.ts for schedule-specific transformations

### Requirement 5: Service Layer Entity Naming

**User Story:** As a developer, I want all service layer code to use Client, Therapist, and Appointment naming, so that business logic is consistent with the domain model.

#### Acceptance Criteria

1. WHEN service classes reference entities, THE System SHALL use Client, Therapist, and Appointment type names
2. WHEN service methods accept parameters, THE System SHALL use clientId and therapistId parameter names
3. WHEN service methods return data, THE System SHALL return objects with client, therapist, and appointment property names
4. THE System SHALL update all service file names to use client, therapist, and appointment naming
5. THE System SHALL update all service class names to use Client, Therapist, and Appointment naming

### Requirement 6: Frontend Entity Reference Updates

**User Story:** As a frontend developer, I want all UI code to reference clients, therapists, and appointments, so that the frontend vocabulary matches the backend.

#### Acceptance Criteria

1. WHEN frontend code makes API calls, THE System SHALL use /clients, /therapists, and /appointments endpoints
2. WHEN frontend code displays entity data, THE System SHALL use client, therapist, and appointment variable names
3. WHEN frontend code stores entity data, THE System SHALL use client, therapist, and appointment property names
4. THE System SHALL update all frontend type definitions to use Client, Therapist, and Appointment types
5. THE System SHALL update all user-facing labels to use "Client" and "Therapist" terminology

### Requirement 7: Type Definition Consolidation

**User Story:** As a TypeScript developer, I want unified type definitions for Client, Therapist, and Appointment, so that type checking prevents naming inconsistencies.

#### Acceptance Criteria

1. THE System SHALL define TypeScript interfaces for Client, Therapist, and Appointment entities
2. THE System SHALL NOT define TypeScript interfaces for Patient, Doctor, Session, or Visit entities
3. WHEN type definitions include foreign keys, THE System SHALL use clientId and therapistId property names
4. THE System SHALL export entity types from a central types file
5. THE System SHALL update all Lambda handlers to import and use the consolidated entity types

### Requirement 8: Migration Script Creation

**User Story:** As a database administrator, I want migration scripts that safely rename entities, so that production data is preserved during the transition.

#### Acceptance Criteria

1. THE System SHALL provide Prisma migration scripts that rename tables if needed
2. THE System SHALL provide Prisma migration scripts that rename columns to use clientId and therapistId
3. WHEN migrations run, THE System SHALL preserve all existing data
4. WHEN migrations run, THE System SHALL maintain all foreign key relationships
5. THE System SHALL provide rollback scripts in case migration needs to be reverted
6. THE System SHALL validate data integrity after migration completes

### Requirement 9: API Response Format Standardization

**User Story:** As an API consumer, I want consistent response formats using client, therapist, and appointment fields, so that I can parse responses reliably.

#### Acceptance Criteria

1. WHEN APIs return single entities, THE System SHALL use client, therapist, or appointment as the root object key
2. WHEN APIs return entity collections, THE System SHALL use clients, therapists, or appointments as the array key
3. WHEN APIs return nested entities, THE System SHALL use client, therapist, and appointment as nested object keys
4. THE System SHALL use snake_case for API response field names (client_id, therapist_id, appointment_id)
5. THE System SHALL NOT return fields named patientId, doctorId, sessionId, or visitId
6. WHEN APIs return error messages, THE System SHALL reference clients, therapists, and appointments in error text

### Requirement 10: Infrastructure Configuration Updates

**User Story:** As a DevOps engineer, I want infrastructure configurations updated to reference the new entity names, so that deployments use consistent naming.

#### Acceptance Criteria

1. THE System SHALL update AWS CDK stack definitions to use client, therapist, and appointment resource names
2. THE System SHALL update Lambda function names in template.yaml to use new entity names
3. THE System SHALL update API Gateway route definitions to use /clients, /therapists, and /appointments paths
4. THE System SHALL update CloudWatch log group names to reference new entity names
5. THE System SHALL update IAM policy names and descriptions to reference new entity names
6. WHEN infrastructure is deployed, THE System SHALL create resources with the new naming convention

### Requirement 11: Test Suite Updates

**User Story:** As a QA engineer, I want all tests updated to use Client, Therapist, and Appointment naming, so that test code matches production code.

#### Acceptance Criteria

1. WHEN test files reference entities, THE System SHALL use Client, Therapist, and Appointment type names
2. WHEN test data is created, THE System SHALL use client, therapist, and appointment variable names
3. WHEN test assertions check entity properties, THE System SHALL use clientId and therapistId field names
4. THE System SHALL update test file names to use client, therapist, and appointment naming
5. THE System SHALL update test descriptions to reference clients, therapists, and appointments
6. WHEN tests run, THE System SHALL pass with the new entity naming conventions

### Requirement 12: Documentation Updates

**User Story:** As a developer, I want all documentation updated to use Client, Therapist, and Appointment terminology, so that documentation matches the codebase.

#### Acceptance Criteria

1. THE System SHALL update API documentation to reference /clients, /therapists, and /appointments endpoints
2. THE System SHALL update architecture diagrams to show Client, Therapist, and Appointment entities
3. THE System SHALL update README files to use Client, Therapist, and Appointment terminology
4. THE System SHALL update code comments to reference clients, therapists, and appointments
5. THE System SHALL update deployment guides to reference new entity names
6. THE System SHALL provide a migration guide explaining the entity name changes
