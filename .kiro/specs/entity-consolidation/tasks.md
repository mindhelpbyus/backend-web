# Implementation Plan: Entity Consolidation

## Overview

This implementation plan consolidates the telehealth application's entity model from multiple overlapping naming conventions into three core entities: Client, Therapist, and Appointment. The consolidation will be performed incrementally, starting with type definitions, then removing the transformation layer, updating Lambda handlers, removing legacy APIs, and finally updating infrastructure and tests.

The implementation follows a safe migration path:
1. Establish new type definitions
2. Remove transformation service dependencies
3. Update Lambda handlers to use native Prisma entities
4. Remove legacy Lambda functions and API endpoints
5. Update infrastructure configurations
6. Update tests and documentation

## Tasks

- [x] 1. Create consolidated type definitions
  - Create src/shared/types.ts with Client, Therapist, Appointment interfaces
  - Define ClientProfile and TherapistProfile interfaces
  - Define API request/response types (ClientCreateRequest, TherapistCreateRequest, etc.)
  - Export all types from central location
  - _Requirements: 7.1, 7.4_

- [ ]* 1.1 Write property test for type definitions
  - **Property 15: Type Definition Foreign Key Naming**
  - **Validates: Requirements 7.3**

- [ ] 2. Update existing Lambda handlers to remove transformation service usage
  - [x] 2.1 Update appointments Lambda handler
    - Remove DataTransformationService imports
    - Update handler to return Prisma entities directly
    - Update response formatting to use snake_case
    - Update type imports to use consolidated types
    - _Requirements: 4.3, 4.5, 7.5_
  
  - [ ]* 2.2 Write property test for appointments handler
    - **Property 10: Direct Prisma Entity Usage**
    - **Validates: Requirements 4.5**
  
  - [x] 2.3 Update therapist-availability Lambda handler
    - Remove DataTransformationService imports
    - Update handler to return Prisma entities directly
    - Keep AvailabilityTransformationService for schedule transformations
    - Update type imports to use consolidated types
    - _Requirements: 4.3, 4.5, 4.7, 7.5_
  
  - [x] 2.4 Update therapist-search Lambda handler
    - Remove DataTransformationService imports
    - Update handler to return Prisma entities directly
    - Update type imports to use consolidated types
    - _Requirements: 4.3, 4.5, 7.5_
  
  - [x] 2.5 Update therapist-aggregation Lambda handler
    - Remove DataTransformationService imports
    - Update handler to return Prisma entities directly
    - Update type imports to use consolidated types
    - _Requirements: 4.3, 4.5, 7.5_

  
  - [x] 2.6 Update therapist-profile Lambda handler
    - Remove DataTransformationService imports
    - Update handler to return Prisma entities directly
    - Update type imports to use consolidated types
    - _Requirements: 4.3, 4.5, 7.5_
  
  - [x] 2.7 Update therapist-basic-info Lambda handler
    - Remove DataTransformationService imports
    - Update handler to return Prisma entities directly
    - Update type imports to use consolidated types
    - _Requirements: 4.3, 4.5, 7.5_
  
  - [x] 2.8 Update clinical-notes Lambda handler
    - Remove DataTransformationService imports
    - Update handler to return Prisma entities directly
    - Update type imports to use consolidated types
    - _Requirements: 4.3, 4.5, 7.5_

- [ ]* 2.9 Write property test for transformation service removal
  - **Property 9: Transformation Service Removal**
  - **Validates: Requirements 4.3, 4.4, 4.6**

- [x] 3. Checkpoint - Verify transformation service removal
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 4. Create new clients Lambda handler
  - [x] 4.1 Create src/lambdas/clients directory structure
    - Create src/, tests/, dist/ directories
    - Create package.json, tsconfig.json, webpack.config.js
    - _Requirements: 3.1_
  
  - [x] 4.2 Implement clients handler with CRUD operations
    - Implement GET /clients (list clients)
    - Implement POST /clients (create client)
    - Implement GET /clients/{clientId} (get client by ID)
    - Implement PUT /clients/{clientId} (update client)
    - Implement DELETE /clients/{clientId} (soft delete client)
    - Use Prisma client directly without transformation
    - Return responses with snake_case field names
    - _Requirements: 2.1, 4.5, 9.4_
  
  - [ ]* 4.3 Write property test for clients API responses
    - **Property 3: API Response Entity Naming**
    - **Validates: Requirements 2.7, 9.1, 9.2, 9.3, 9.5**
  
  - [ ]* 4.4 Write property test for clients API foreign keys
    - **Property 4: API Response Foreign Key Naming**
    - **Validates: Requirements 2.8, 9.4**
  
  - [ ]* 4.5 Write unit tests for clients handler
    - Test client creation with valid data
    - Test client retrieval by ID
    - Test client update
    - Test client soft delete
    - Test error handling for invalid client ID

- [ ] 5. Update therapists Lambda handlers to use consistent naming
  - [x] 5.1 Rename therapist-basic-info to therapists
    - Rename directory from therapist-basic-info to therapists
    - Update package.json name field
    - Update all file references
    - _Requirements: 3.1, 3.4_
  
  - [x] 5.2 Consolidate therapist endpoints into single handler
    - Merge therapist-basic-info and therapist-profile functionality
    - Implement GET /therapists (list therapists)
    - Implement POST /therapists (create therapist)
    - Implement GET /therapists/{therapistId} (get therapist by ID)
    - Implement PUT /therapists/{therapistId} (update therapist)
    - Implement DELETE /therapists/{therapistId} (soft delete therapist)
    - Implement GET /therapists/{therapistId}/profile (get extended profile)
    - Implement PUT /therapists/{therapistId}/profile (update extended profile)
    - _Requirements: 2.2, 3.3, 5.1_
  
  - [ ]* 5.3 Write property test for therapists API responses
    - **Property 3: API Response Entity Naming**
    - **Validates: Requirements 2.7, 9.1, 9.2, 9.3, 9.5**
  
  - [ ]* 5.4 Write unit tests for therapists handler
    - Test therapist creation with profile
    - Test therapist retrieval with profile
    - Test therapist update
    - Test extended profile operations

- [ ] 6. Remove legacy Lambda functions and APIs
  - [x] 6.1 Remove doctors Lambda function
    - Delete src/lambdas/doctors directory
    - Remove from template.yaml
    - _Requirements: 2.5, 3.2_
  
  - [x] 6.2 Remove patients Lambda function
    - Delete src/lambdas/patients directory
    - Remove from template.yaml
    - _Requirements: 2.5, 3.2_
  
  - [x] 6.3 Remove authentication Lambda functions
    - Delete any sign up/sign in Lambda directories
    - Remove from template.yaml
    - _Requirements: 2.6_
  
  - [x] 6.4 Remove legacy API routes from template.yaml
    - Remove all /doctors/* routes
    - Remove all /patients/* routes
    - Remove all /legacy/* routes
    - Remove authentication routes
    - _Requirements: 2.4, 2.5, 2.6_

- [ ]* 6.5 Write property test for legacy API removal
  - **Property 5: Legacy API Removal**
  - **Validates: Requirements 2.4, 2.5, 2.6**

- [ ] 7. Remove data transformation service files
  - [x] 7.1 Delete transformation service files
    - Delete src/lib/data-transformation-service.ts
    - Delete src/lib/data-transformation-service.js
    - Keep src/lib/availability-transformation-service.ts
    - _Requirements: 4.1, 4.2, 4.7_
  
  - [x] 7.2 Verify no remaining imports
    - Search codebase for DataTransformationService imports
    - Remove any remaining references
    - _Requirements: 4.3, 4.4_

- [x] 8. Checkpoint - Verify Lambda consolidation
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 9. Update template.yaml with new API routes
  - [x] 9.1 Add clients Lambda function definition
    - Define ClientsFunction resource
    - Add API Gateway events for /clients routes
    - Configure environment variables
    - _Requirements: 2.1, 3.5, 10.2_
  
  - [x] 9.2 Update therapists Lambda function definition
    - Rename from TherapistBasicInfoFunction to TherapistsFunction
    - Update API Gateway events to use /therapists routes
    - Remove legacy /doctors routes
    - _Requirements: 2.2, 3.5, 10.2_
  
  - [x] 9.3 Update appointments Lambda function definition
    - Update function name to use consistent naming
    - Ensure routes use /appointments paths
    - _Requirements: 2.3, 3.5, 10.2_
  
  - [x] 9.4 Update other Lambda function definitions
    - Update TherapistAvailabilityFunction routes
    - Update TherapistSearchFunction routes
    - Update TherapistAggregationFunction routes
    - Update ClinicalNotesFunction routes
    - _Requirements: 3.5, 10.2_

- [ ]* 9.5 Write property test for API Gateway routes
  - **Property 20: API Gateway Route Consistency**
  - **Validates: Requirements 10.3**

- [ ] 10. Update infrastructure configurations
  - [x] 10.1 Update CDK stack definitions
    - Update resource names to use client, therapist, appointment
    - Update Lambda function names
    - Update API Gateway route definitions
    - _Requirements: 10.1, 10.2, 10.3_
  
  - [x] 10.2 Update CloudWatch log group names
    - Update log group names in CDK
    - Update log group references in Lambda handlers
    - _Requirements: 10.4_
  
  - [x] 10.3 Update IAM policies
    - Update policy names to reference new entities
    - Update policy descriptions
    - Update resource ARN patterns
    - _Requirements: 10.5_

- [ ]* 10.4 Write property test for infrastructure naming
  - **Property 19: Infrastructure Resource Naming**
  - **Validates: Requirements 10.1, 10.4, 10.5, 10.6**

- [ ] 11. Update test suites
  - [x] 11.1 Update unit tests
    - Update test file names to use client, therapist, appointment
    - Update test descriptions and variable names
    - Update type references in tests
    - Update assertions to use clientId, therapistId
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5_
  
  - [x] 11.2 Update integration tests
    - Update API endpoint paths in tests
    - Update expected response structures
    - Update test data to use new entity names
    - _Requirements: 11.1, 11.2, 11.3_
  
  - [x] 11.3 Update test configuration files
    - Update jest.config.js files
    - Update test helper utilities
    - Update mock data generators
    - _Requirements: 11.1, 11.2_

- [ ]* 11.4 Write property test for test code consistency
  - **Property 21: Test Code Entity Naming**
  - **Validates: Requirements 11.1, 11.2, 11.3, 11.5**

- [ ]* 11.5 Write property test for test file naming
  - **Property 22: Test File Naming**
  - **Validates: Requirements 11.4**

- [ ] 12. Update frontend code (if applicable)
  - [x] 12.1 Update API client code
    - Update endpoint paths to /clients, /therapists, /appointments
    - Update type definitions
    - Update variable names
    - _Requirements: 6.1, 6.2, 6.3, 6.4_
  
  - [x] 12.2 Update frontend components
    - Update variable names to use client, therapist, appointment
    - Update property names in state management
    - Update type imports
    - _Requirements: 6.2, 6.3, 6.4_

- [ ]* 12.3 Write property test for frontend consistency
  - **Property 12: Frontend API Call Consistency**
  - **Validates: Requirements 6.1**

- [ ]* 12.4 Write property test for frontend naming
  - **Property 13: Frontend Variable Naming**
  - **Validates: Requirements 6.2, 6.3**

- [ ] 13. Update documentation
  - [ ] 13.1 Update README files
    - Replace patient/doctor terminology with client/therapist
    - Update API endpoint examples
    - Update code examples
    - _Requirements: 12.3_
  
  - [ ] 13.2 Update code comments
    - Search for patient/doctor/session/visit in comments
    - Replace with client/therapist/appointment
    - _Requirements: 12.4_
  
  - [ ] 13.3 Create migration guide
    - Document entity name changes
    - Provide mapping from old to new names
    - Include API endpoint migration guide
    - List breaking changes
    - _Requirements: 12.6_

- [ ]* 13.4 Write property test for documentation consistency
  - **Property 24: Documentation Terminology Consistency**
  - **Validates: Requirements 12.3, 12.4**

- [ ] 14. Verify schema consistency
  - [x] 14.1 Validate Prisma schema structure
    - Verify User model has role field
    - Verify TherapistProfile and ClientProfile exist
    - Verify Appointment has therapistId and clientId
    - Verify no Patient, Doctor, Session, Visit models exist
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5_
  
  - [x] 14.2 Verify foreign key naming
    - Check all relationship fields use therapistId or clientId
    - Verify no patientId or doctorId fields exist
    - _Requirements: 1.6_

- [ ]* 14.3 Write property test for schema foreign key naming
  - **Property 1: Schema Foreign Key Naming Consistency**
  - **Validates: Requirements 1.6**

- [ ]* 14.4 Write property test for schema field preservation
  - **Property 2: Schema Field Preservation**
  - **Validates: Requirements 1.7**

- [ ] 15. Run comprehensive test suite
  - [x] 15.1 Run all unit tests
    - Execute unit tests for all Lambda handlers
    - Verify all tests pass
    - _Requirements: 11.6_
  
  - [x] 15.2 Run all property tests
    - Execute property-based tests
    - Verify all properties hold
    - _Requirements: 11.6_
  
  - [x] 15.3 Run integration tests
    - Test end-to-end API flows
    - Verify data consistency
    - Test error handling
    - _Requirements: 11.6_

- [ ]* 15.4 Write property test for test suite execution
  - **Property 23: Test Suite Execution**
  - **Validates: Requirements 11.6**

- [x] 16. Final checkpoint - Verify complete consolidation
  - Ensure all tests pass, ask the user if questions arise.
  - Verify no legacy terminology remains in codebase
  - Verify all APIs use consistent entity naming
  - Verify infrastructure uses consistent naming

## Notes

- Tasks marked with `*` are optional property-based tests that can be skipped for faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation at key milestones
- Property tests validate universal correctness properties across the codebase
- Unit tests validate specific functionality and edge cases
- The consolidation is performed incrementally to minimize risk
- No database migrations are required as the schema already uses the target model
- Legacy API endpoints are completely removed, not redirected
- The transformation service layer is completely removed
