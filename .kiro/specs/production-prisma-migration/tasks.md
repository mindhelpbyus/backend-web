# Implementation Plan: Production DynamoDB to Prisma Migration

## Overview

This implementation plan converts all Lambda functions from DynamoDB to Prisma ORM with PostgreSQL, maintaining complete API signature compatibility and implementing uniform naming conventions. The system uses Prisma exclusively for all database operations with data transformation for backward compatibility.

## Tasks

- [x] 1. Set up Prisma infrastructure and dependencies
  - Add Prisma client to all Lambda function packages
  - Configure Prisma schema with bedrockhealth database
  - Set up RDS PostgreSQL connection pooling via RDS Proxy
  - Configure AWS Secrets Manager for database credentials
  - Set up environment variables for DATABASE_URL
  - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6_

- [x] 2. Create data transformation service
  - [x] 2.1 Implement DataTransformationService
    - Transform Therapist → Doctor format for API responses
    - Transform Client → Patient format for API responses
    - Transform Appointment data
    - Handle field mapping and type conversions
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5_

  - [ ]* 2.2 Write property test for data transformation accuracy
    - **Property 4: Data transformation accuracy**
    - **Validates: Requirements 5.1, 5.2, 5.3, 5.4, 5.5**

- [x] 3. Implement Prisma data services
  - [x] 3.1 Create TherapistService
    - Implement CRUD operations for Therapist/TherapistProfile
    - Support filtering by specialties, languages, experience
    - Handle profile photo and availability data
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5_

  - [x] 3.2 Create ClientService
    - Implement CRUD operations for Client/ClientProfile
    - Support medical history and treatment plan storage
    - Handle assigned therapist relationships
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5_

  - [x] 3.3 Create AppointmentService
    - Implement CRUD operations for Appointments
    - Support scheduling conflict detection
    - Handle appointment status transitions
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5_

  - [x] 3.4 Create ClinicalNoteService
    - Implement CRUD operations for ClinicalNotes
    - Support SOAP/DAP note types
    - Handle note signing and addendums
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5_

  - [ ]* 3.5 Write property test for Prisma service operations
    - **Property 3: Complete Prisma integration**
    - **Validates: Requirements 7.1, 7.2, 7.3, 7.4, 7.5**

- [x] 4. Checkpoint - Validate core services
  - Ensure all tests pass, ask the user if questions arise.

- [x] 5. Migrate Therapist Profile APIs
  - [x] 5.1 Update therapist-profile Lambda
    - Add Prisma dependencies
    - Implement TherapistService integration
    - Use Prisma for all database operations
    - Maintain existing API contract (/therapists/basic)
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 7.1_

  - [x] 5.2 Add response transformation
    - Transform Prisma Therapist to Doctor format
    - Ensure all attributes present in response
    - Maintain field names for backward compatibility
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5_

  - [ ]* 5.3 Write property test for API signature preservation
    - **Property 1: API signature preservation**
    - **Validates: Requirements 1.1, 1.2, 1.3, 1.4, 1.5**

  - [x] 5.4 Add comprehensive logging
    - Log all database operations with timing
    - Log transformation operations
    - _Requirements: 10.1, 10.2, 10.3_

  - [ ]* 5.5 Write unit tests for therapist API
    - Test CRUD operations
    - Test error handling
    - Test data transformation
    - _Requirements: 9.1, 9.2_

- [x] 6. Migrate Therapist Extended Profile APIs
  - [x] 6.1 Update therapist-extended-profile Lambda
    - Implement TherapistService integration
    - Support extended profile fields (licenses, specialties, etc.)
    - Maintain API contract
    - _Requirements: 7.1, 7.2, 1.1, 1.2_

  - [x] 6.2 Add extended profile data transformation
    - Map clinical specialties and modalities
    - Handle license information
    - Support NPI and credentials
    - _Requirements: 5.1, 5.2, 5.3_

  - [ ]* 6.3 Write integration tests for extended profile
    - Test extended profile operations
    - Test data consistency
    - _Requirements: 9.3_

- [x] 7. Migrate Therapist Services APIs
  - [x] 7.1 Update therapist-services Lambda
    - Map consultation services to TherapistProfile fields
    - Support session lengths and accepted insurances
    - Maintain API contract
    - _Requirements: 7.1, 7.2, 1.1, 1.2_

  - [x] 7.2 Add services data transformation
    - Map service types to therapeutic modalities
    - Handle pricing and availability
    - _Requirements: 5.1, 5.2_

  - [ ]* 7.3 Write unit tests for services API
    - Test service CRUD operations
    - _Requirements: 9.1_

- [x] 8. Migrate Therapist Availability APIs
  - [x] 8.1 Update therapist-availability Lambda
    - Map availability to TherapistProfile.weeklySchedule
    - Support time slot generation
    - Maintain API contract
    - _Requirements: 7.1, 7.2, 1.1, 1.2_

  - [x] 8.2 Add availability data transformation
    - Transform availability slots to JSON schedule
    - Handle timezone conversions
    - Support recurring patterns
    - _Requirements: 5.1, 5.2_

  - [ ]* 8.3 Write integration tests for availability
    - Test availability operations
    - _Requirements: 9.3_

- [x] 9. Migrate Client/Patient APIs
  - [x] 9.1 Update clients Lambda
    - Implement ClientService integration
    - Map Patient to Client/ClientProfile
    - Maintain API contract (/clients)
    - _Requirements: 7.1, 7.2, 1.1, 1.2_

  - [x] 9.2 Add client data transformation
    - Transform Client to Patient format
    - Handle medical history and treatment plans
    - Support safety risk assessment
    - _Requirements: 5.1, 5.2, 5.3_

  - [ ]* 9.3 Write property test for client transformation
    - **Property 4: Data transformation accuracy**
    - **Validates: Requirements 5.1, 5.2, 5.3**

  - [ ]* 9.4 Write unit tests for client API
    - Test client CRUD operations
    - Test error handling
    - _Requirements: 9.1, 9.2_

- [-] 10. Migrate Appointments APIs
  - [x] 10.1 Update appointments Lambda
    - Implement AppointmentService integration
    - Support scheduling conflict detection
    - Maintain API contract
    - _Requirements: 7.1, 7.2, 1.1, 1.2_

  - [x] 10.2 Add appointment data transformation
    - Transform appointment data format
    - Handle therapist/client ID mapping
    - Support status transitions
    - _Requirements: 5.1, 5.2, 5.3_

  - [ ]* 10.3 Write property test for appointment operations
    - **Property 3: Complete Prisma integration**
    - **Validates: Requirements 7.1, 7.2**

  - [ ]* 10.4 Write integration tests for appointments
    - Test appointment CRUD and scheduling
    - _Requirements: 9.3_

- [x] 11. Migrate Clinical Notes APIs
  - [x] 11.1 Update clinical-notes Lambda
    - Implement ClinicalNoteService integration
    - Support SOAP/DAP note types
    - Maintain API contract
    - _Requirements: 7.1, 7.2, 1.1, 1.2_

  - [x] 11.2 Add clinical note data transformation
    - Handle note type mapping
    - Support diagnosis codes
    - Handle note signing and addendums
    - _Requirements: 5.1, 5.2_

  - [ ]* 11.3 Write integration tests for clinical notes
    - Test note CRUD operations
    - _Requirements: 9.3_

- [-] 12. Implement error handling and resilience
  - [x] 12.1 Add comprehensive error handling
    - Handle connection errors gracefully
    - Return appropriate HTTP status codes
    - Log all errors with context
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5_

  - [ ]* 12.2 Write property test for error handling
    - **Property 5: Error handling consistency**
    - **Validates: Requirements 8.1, 8.2, 8.3, 8.4, 8.5**

- [x] 13. Implement monitoring and logging
  - [x] 13.1 Add database operation logging
    - Log all database operations with timing
    - Include operation type and result status
    - _Requirements: 10.1, 10.2, 10.3_

  - [x] 13.2 Add CloudWatch metrics
    - Emit metrics for database operations
    - Track error rates and latency
    - Monitor query performance
    - _Requirements: 10.4, 10.5_

  - [ ]* 13.3 Write property test for logging completeness
    - **Property 7: Logging and monitoring completeness**
    - **Validates: Requirements 10.1, 10.2, 10.3, 10.4, 10.5**

- [x] 14. Implement data migration and seeding
  - [x] 14.1 Create data migration scripts
    - Migrate Doctor → Therapist/TherapistProfile
    - Migrate Patient → Client/ClientProfile
    - Migrate Appointments with relationships
    - Migrate Consultation Services
    - _Requirements: 12.1, 12.2, 12.3, 12.4_

  - [x] 14.2 Validate data integrity
    - Check referential constraints
    - Validate data completeness
    - Compare record counts
    - _Requirements: 12.5_

  - [ ]* 14.3 Write property test for data migration
    - **Property 9: Data migration completeness**
    - **Validates: Requirements 12.1, 12.2, 12.3, 12.4, 12.5**

- [x] 15. Implement uniform naming conventions
  - [x] 15.1 Update API endpoint naming
    - Rename /doctors → /therapists
    - Rename /patients → /clients
    - Update all route handlers
    - _Requirements: 2.1, 2.2_

  - [x] 15.2 Update response attribute naming
    - Transform internal therapistId/clientId to doctorId/patientId in responses
    - Maintain backward compatibility in API responses
    - _Requirements: 2.3, 5.1, 5.2, 5.3, 5.4, 5.5_

  - [x] 15.3 Update Lambda function names
    - Rename doctor-basic-info → therapist-profile
    - Rename doctor-profile → therapist-extended-profile
    - Rename doctor-availability → therapist-availability
    - Rename consultation-services → therapist-services
    - Rename patients → clients
    - _Requirements: 2.4_

  - [ ]* 15.4 Write property test for uniform naming
    - **Property 2: Uniform naming consistency**
    - **Validates: Requirements 2.1, 2.2, 2.3, 2.4, 2.5**

- [x] 16. Comprehensive testing and validation
  - [x] 16.1 Run all unit tests
    - Test data transformation
    - Test service implementations
    - _Requirements: 9.1_

  - [x] 16.2 Run all integration tests
    - Test API endpoints with Prisma
    - Test data consistency
    - _Requirements: 9.2, 9.3_

  - [x] 16.3 Run end-to-end tests
    - Test complete workflows
    - Test cross-API data flow
    - Test error recovery
    - _Requirements: 9.4, 9.5_

  - [x] 16.4 Run performance tests
    - Test Prisma query performance
    - Test connection pooling efficiency
    - _Requirements: 9.5_

- [x] 17. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 18. Production deployment preparation
  - [x] 18.1 Prepare deployment documentation
    - Migration procedures
    - Rollback procedures
    - Monitoring and alerting setup
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5_

  - [x] 18.2 Set up monitoring and alerting
    - CloudWatch dashboards
    - Error rate alerts
    - Performance alerts
    - _Requirements: 10.4, 10.5_

  - [x] 18.3 Prepare production deployment plan
    - Database migration steps
    - Lambda function deployment
    - Verification procedures
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5_

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation
- Property tests validate universal correctness properties
- Unit tests validate specific examples and edge cases
- All existing API Gateway and Lambda infrastructure remains unchanged
- Only the data access layer is modified to use Prisma with bedrockhealth schema
- API responses maintain backward compatibility with DynamoDB format
- Uniform naming conventions applied internally while maintaining API compatibility
- Complete migration to Prisma with no dual-write or feature flags

