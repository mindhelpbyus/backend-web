# Implementation Plan: Appointments API Optimization

## Overview

This implementation plan breaks down the appointments API optimization into discrete coding tasks. The approach follows an incremental strategy:

1. Enhance database queries to load relations
2. Update transformation service with new response structure
3. Add property-based tests for correctness properties
4. Add unit tests for edge cases
5. Verify all endpoints return enriched format

## Tasks

- [x] 1. Enhance AppointmentService with relation loading
  - [x] 1.1 Define APPOINTMENT_INCLUDE constant with client and therapist relations
    - Create constant at top of appointment-service.ts file
    - Include client relation (full user data)
    - Include therapist relation with nested therapistProfile
    - _Requirements: 8.1, 8.2, 8.3_
  
  - [x] 1.2 Update getAppointmentById to include relations
    - Add include parameter to findUnique query
    - Use APPOINTMENT_INCLUDE constant
    - _Requirements: 8.1_
  
  - [x] 1.3 Update getTherapistAppointments to include relations
    - Add include parameter to findMany query
    - Use APPOINTMENT_INCLUDE constant
    - _Requirements: 8.4_
  
  - [x] 1.4 Update getClientAppointments to include relations
    - Add include parameter to findMany query
    - Use APPOINTMENT_INCLUDE constant
    - _Requirements: 8.5_
  
  - [x] 1.5 Update getAppointments to include relations
    - Add include parameter to findMany query
    - Use APPOINTMENT_INCLUDE constant
    - _Requirements: 8.7_

- [x] 2. Enhance DataTransformationService with enriched response structure
  - [x] 2.1 Create helper function getFullName
    - Accept user object parameter
    - Concatenate firstName and lastName with space
    - Handle null/empty values gracefully
    - Return trimmed string
    - _Requirements: 4.1, 4.2, 4.3, 4.4_
  
  - [x] 2.2 Create helper function calculateDuration
    - Accept startTime and endTime parameters
    - Calculate difference in minutes
    - Return 0 for null values or invalid ranges
    - Return integer value
    - _Requirements: 2.1, 2.2, 2.3, 2.4_
  
  - [x] 2.3 Create helper function buildClientObject
    - Accept client parameter
    - Return null if client is null
    - Build object with id, name, gender, dateOfBirth, profilePhoto
    - Convert id to string
    - Use getFullName for name field
    - Convert dateOfBirth to ISO string
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7_
  
  - [x] 2.4 Create helper function buildTherapistObject
    - Accept therapist parameter
    - Return null if therapist is null
    - Build object with id, name, title, location, profilePhoto
    - Convert id to string
    - Use getFullName for name field
    - Extract title and location from therapistProfile
    - Handle null therapistProfile gracefully
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7_
  
  - [x] 2.5 Update transformAppointmentResponse method
    - Transform appointmentId to appointment_id
    - Transform therapistId to therapist_id
    - Transform clientId to client_id
    - Transform startTime to session_time
    - Transform videoRoomId to video_session_name
    - Transform createdAt to created_at
    - Map consultingReason to session_topic
    - Add duration field using calculateDuration
    - Add client_name field using getFullName
    - Add client_image_path field from client.profilePhoto
    - Add nested client object using buildClientObject
    - Add nested therapist object using buildTherapistObject
    - Transform sessionFees to session_fees
    - Transform totalFees to total_fees
    - Transform cancelledAt to cancelled_at
    - Transform cancelledBy to cancelled_by
    - Transform cancellationReason to cancellation_reason
    - Preserve status, notes, type fields
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 2.1, 3.1, 4.1, 5.1, 6.1, 7.1, 10.1, 10.2, 10.3, 10.4, 10.5_

- [x] 3. Checkpoint - Verify transformation logic
  - Ensure all tests pass, ask the user if questions arise.

- [ ]* 4. Add property-based tests for correctness properties
  - [ ]* 4.1 Set up fast-check testing framework
    - Install fast-check as dev dependency
    - Create test file: tests/property/appointment-transformation.property.test.ts
    - Import necessary modules and services
  
  - [ ]* 4.2 Create test data generators (arbitraries)
    - Create appointmentArbitrary generator
    - Create appointmentWithValidTimesArbitrary generator
    - Create userArbitrary generator
    - Create userWithProfileArbitrary generator
    - Ensure generators produce valid test data
  
  - [ ]* 4.3 Write property test for snake_case transformation
    - **Property 1: Snake Case Field Transformation**
    - **Validates: Requirements 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7**
    - Generate random appointments
    - Transform using DataTransformationService
    - Verify all camelCase fields are converted to snake_case
    - Verify values are preserved
    - Run 100 iterations
  
  - [ ]* 4.4 Write property test for duration calculation
    - **Property 2: Duration Calculation Correctness**
    - **Validates: Requirements 2.1, 2.2**
    - Generate appointments with valid time ranges
    - Transform using DataTransformationService
    - Verify duration equals (endTime - startTime) in minutes
    - Verify duration is an integer
    - Run 100 iterations
  
  - [ ]* 4.5 Write property test for session topic mapping
    - **Property 3: Session Topic Mapping Preservation**
    - **Validates: Requirements 3.1, 3.3**
    - Generate appointments with consultingReason values
    - Transform using DataTransformationService
    - Verify session_topic equals consultingReason
    - Run 100 iterations
  
  - [ ]* 4.6 Write property test for client name aggregation
    - **Property 4: Client Name Aggregation**
    - **Validates: Requirements 4.1, 6.3**
    - Generate appointments with client relations
    - Transform using DataTransformationService
    - Verify client_name equals firstName + " " + lastName (trimmed)
    - Run 100 iterations
  
  - [ ]* 4.7 Write property test for client object structure
    - **Property 5: Client Object Structure and Population**
    - **Validates: Requirements 5.1, 6.1, 6.2, 6.3, 6.4, 6.5, 6.6**
    - Generate appointments with client relations
    - Transform using DataTransformationService
    - Verify client object contains all required fields
    - Verify all field values are correctly mapped
    - Run 100 iterations
  
  - [ ]* 4.8 Write property test for therapist object structure
    - **Property 6: Therapist Object Structure and Population**
    - **Validates: Requirements 7.1, 7.2, 7.3, 7.4, 7.5, 7.6**
    - Generate appointments with therapist relations
    - Transform using DataTransformationService
    - Verify therapist object contains all required fields
    - Verify all field values are correctly mapped
    - Run 100 iterations
  
  - [ ]* 4.9 Write property test for data preservation
    - **Property 7: Data Field Preservation**
    - **Validates: Requirements 10.1, 10.2, 10.3, 10.4, 10.5**
    - Generate appointments with all fields populated
    - Transform using DataTransformationService
    - Verify status, notes, type, cancellation fields are preserved
    - Verify fee fields are preserved in snake_case
    - Run 100 iterations
  
  - [ ]* 4.10 Write property test for complete response structure
    - **Property 8: Complete Response Structure**
    - **Validates: Requirements 11.1, 11.5**
    - Generate random appointments
    - Transform using DataTransformationService
    - Verify all required root-level fields exist
    - Verify all field names use snake_case
    - Run 100 iterations
  
  - [ ]* 4.11 Write property test for JSON serialization
    - **Property 9: JSON Serialization Round-Trip**
    - **Validates: Requirements 11.4**
    - Generate random appointments
    - Transform using DataTransformationService
    - Serialize to JSON and parse back
    - Verify structure and values are preserved
    - Run 100 iterations

- [ ]* 5. Add unit tests for edge cases
  - [ ]* 5.1 Test null client relation handling
    - Create appointment without client
    - Transform and verify client_name is null
    - Verify client_image_path is null
    - Verify client object is null
    - _Requirements: 4.5, 5.3, 6.7_
  
  - [ ]* 5.2 Test null therapist profile handling
    - Create appointment with therapist but no therapistProfile
    - Transform and verify therapist.title is null
    - Verify therapist.location is null
    - Verify other therapist fields are populated
    - _Requirements: 7.7_
  
  - [ ]* 5.3 Test empty name handling
    - Create appointments with empty firstName, empty lastName, both empty
    - Transform and verify client_name handles each case correctly
    - _Requirements: 4.2, 4.3, 4.4_
  
  - [ ]* 5.4 Test invalid time range handling
    - Create appointment with endTime before startTime
    - Transform and verify duration is 0
    - _Requirements: 2.3_
  
  - [ ]* 5.5 Test null time handling
    - Create appointment with null startTime or endTime
    - Transform and verify duration is 0
    - _Requirements: 2.4_
  
  - [ ]* 5.6 Test null consultingReason handling
    - Create appointment with null consultingReason
    - Transform and verify session_topic is null
    - _Requirements: 3.2_
  
  - [ ]* 5.7 Test null profilePhoto handling
    - Create appointment with client having null profilePhoto
    - Transform and verify client_image_path is null
    - _Requirements: 5.2_

- [x] 6. Verify all API endpoints return enriched format
  - [x] 6.1 Test GET /appointments endpoint
    - Call endpoint and verify response format
    - Verify all appointments have enriched structure
    - _Requirements: 9.1_
  
  - [x] 6.2 Test GET /appointments/{id} endpoint
    - Call endpoint and verify response format
    - Verify single appointment has enriched structure
    - _Requirements: 9.2_
  
  - [x] 6.3 Test GET /appointments/therapist/{therapistId} endpoint
    - Call endpoint and verify response format
    - Verify therapist appointments have enriched structure
    - _Requirements: 9.3_
  
  - [x] 6.4 Test GET /appointments/client/{clientId} endpoint
    - Call endpoint and verify response format
    - Verify client appointments have enriched structure
    - _Requirements: 9.4_
  
  - [x] 6.5 Test POST /appointments endpoint response
    - Create appointment and verify response format
    - Verify created appointment has enriched structure
    - _Requirements: 9.5_
  
  - [x] 6.6 Test PUT /appointments/{id} endpoint response
    - Update appointment and verify response format
    - Verify updated appointment has enriched structure
    - _Requirements: 9.6_
  
  - [x] 6.7 Test DELETE /appointments/{id}/cancel endpoint response
    - Cancel appointment and verify response format
    - Verify cancelled appointment has enriched structure
    - _Requirements: 9.7_

- [x] 7. Update API Explorer for testing enriched responses
  - [x] 7.1 Update appointment response display in api-explorer-normalized.html
    - Modify the response rendering to show snake_case fields
    - Add display sections for computed fields (duration, client_name, client_image_path)
    - Add nested object display for client and therapist objects
    - Update field labels to match new naming convention
    - _Requirements: 11.1, 11.2, 11.3_
  
  - [x] 7.2 Add example enriched response in API explorer documentation
    - Include sample response showing all new fields
    - Document the snake_case naming convention
    - Show nested client and therapist object structure
    - _Requirements: 11.1, 11.2, 11.3_
  
  - [x] 7.3 Update appointment creation/update forms
    - Update form field names to match snake_case convention
    - Add consultingReason field (maps to session_topic)
    - Ensure forms work with new API response format
    - _Requirements: 3.1, 9.5, 9.6_

- [x] 8. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional testing tasks and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Property-based tests validate universal correctness properties across many inputs
- Unit tests validate specific examples and edge cases
- Integration tests verify end-to-end API behavior
- The implementation follows an incremental approach: database → transformation → testing → verification
