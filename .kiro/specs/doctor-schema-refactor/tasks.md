# Implementation Plan

- [x] 1. Create new database table schemas and types
  - Define TypeScript interfaces for all four normalized tables (DoctorBasicInfo, DoctorProfile, ConsultationServices, DoctorAvailability)
  - Create validation schemas for each data model
  - Implement data transformation utilities between old and new schemas
  - _Requirements: 1.1, 2.1, 3.1, 4.1_

- [x] 2. Set up CDK infrastructure for new tables
  - [x] 2.1 Create DoctorBasicInfo table with appropriate indexes
    - Configure primary key (doctorId) and GSI for location and rating lookups
    - Set up billing mode and backup configurations
    - _Requirements: 6.1, 6.2_

  - [x] 2.2 Create DoctorProfile table with specialty indexing
    - Configure primary key (doctorId) and GSI for specialty-based searches
    - Enable nested attribute support for reviews array
    - _Requirements: 6.1, 6.2_

  - [x] 2.3 Create ConsultationServices table with composite keys
    - Configure composite primary key (serviceId as doctorId#serviceType)
    - Set up GSI for doctor-services and service-type lookups
    - _Requirements: 6.1, 6.2_

  - [x] 2.4 Create DoctorAvailability table with time-based indexing
    - Configure primary key (availabilityId) and GSI for doctor and date lookups
    - Enable support for nested timeSlots array
    - _Requirements: 6.1, 6.2_

- [x] 3. Implement Doctor Basic Info Lambda and API endpoints
  - [x] 3.1 Create basic info handler with CRUD operations
    - Implement POST /doctors/basic for creating basic doctor information
    - Implement GET /doctors/basic for listing all doctors with pagination
    - Implement GET /doctors/basic/{doctorId} for retrieving specific doctor
    - Implement PUT /doctors/basic/{doctorId} for updating basic information
    - Implement DELETE /doctors/basic/{doctorId} with cascade validation
    - _Requirements: 1.2, 1.3, 5.1, 5.2_

  - [x] 3.2 Add validation and error handling for basic info operations
    - Validate required fields (name, title, location, rating, yearsExperience)
    - Implement rating range validation (0-5)
    - Add duplicate prevention and referential integrity checks
    - _Requirements: 1.2, 5.2_

  - [ ]* 3.3 Write unit tests for basic info service
    - Test CRUD operations with valid and invalid data
    - Test validation rules and error responses
    - Test database connection and query operations
    - _Requirements: 1.3_

- [x] 4. Implement Doctor Profile Lambda and API endpoints
  - [x] 4.1 Create profile handler with nested review management
    - Implement POST /doctors/profile for creating detailed profiles
    - Implement GET /doctors/profile/{doctorId} for retrieving profile data
    - Implement PUT /doctors/profile/{doctorId} for updating profile information
    - Implement POST /doctors/profile/{doctorId}/reviews for adding reviews
    - Implement PUT /doctors/profile/{doctorId}/reviews/{reviewId} for updating reviews
    - Implement DELETE /doctors/profile/{doctorId}/reviews/{reviewId} for removing reviews
    - _Requirements: 2.2, 2.3, 2.4, 5.1, 5.2_

  - [x] 4.2 Add specialty and education validation
    - Validate specialty arrays and educational qualification formats
    - Implement bio length limits and content validation
    - Add review rating validation and duplicate prevention
    - _Requirements: 2.5, 5.2_

  - [ ]* 4.3 Write unit tests for profile service
    - Test profile CRUD operations and nested review management
    - Test specialty validation and search functionality
    - Test review aggregation and rating calculations
    - _Requirements: 2.3_

- [x] 5. Implement Consultation Services Lambda and API endpoints
  - [x] 5.1 Create services handler with pricing management
    - Implement POST /doctors/services for creating consultation services
    - Implement GET /doctors/services/{doctorId} for retrieving all doctor services
    - Implement GET /doctors/services/{doctorId}/{serviceType} for specific service
    - Implement PUT /doctors/services/{doctorId}/{serviceType} for updating services
    - Implement DELETE /doctors/services/{doctorId}/{serviceType} for removing services
    - _Requirements: 3.2, 3.3, 5.1, 5.2_

  - [x] 5.2 Add service validation and enable/disable functionality
    - Validate service types (video, chat, phone, in-person)
    - Implement price validation and currency handling
    - Add service enabling/disabling without data deletion
    - _Requirements: 3.4, 3.5, 5.2_

  - [ ]* 5.3 Write unit tests for consultation services
    - Test service CRUD operations and pricing validation
    - Test service type enumeration and enable/disable functionality
    - Test composite key handling and doctor-service relationships
    - _Requirements: 3.3_

- [x] 6. Implement Doctor Availability Lambda and API endpoints
  - [x] 6.1 Create availability handler with time slot generation
    - Implement POST /doctors/availability for creating schedules
    - Implement GET /doctors/availability/{doctorId} for retrieving availability
    - Implement GET /doctors/availability/{doctorId}/slots for available time slots
    - Implement PUT /doctors/availability/{doctorId} for updating schedules
    - Implement POST /doctors/availability/{doctorId}/generate-slots for slot regeneration
    - _Requirements: 4.2, 4.3, 5.1, 5.2_

  - [x] 6.2 Add time validation and slot management
    - Validate time formats and logical time ranges (start < end)
    - Implement automatic time slot generation based on work hours
    - Add timezone support and slot booking status management
    - _Requirements: 4.4, 4.5, 5.2_

  - [ ]* 6.3 Write unit tests for availability service
    - Test availability CRUD operations and time slot generation
    - Test time validation and timezone handling
    - Test slot booking and availability status management
    - _Requirements: 4.3_

- [x] 7. Create data aggregation service for complete doctor profiles
  - [x] 7.1 Implement aggregated doctor profile retrieval
    - Create service to fetch data from all four tables using doctorId
    - Implement efficient parallel queries to minimize response time
    - Add caching layer for frequently accessed complete profiles
    - _Requirements: 5.3, 5.4_

  - [x] 7.2 Add backward compatibility endpoint
    - Create GET /doctors/{doctorId}/complete endpoint returning full doctor data
    - Implement data transformation from normalized to legacy format
    - Add migration support for existing API consumers
    - _Requirements: 6.5, 7.4_

  - [ ]* 7.3 Write integration tests for aggregated data
    - Test complete doctor profile assembly from multiple tables
    - Test data consistency and referential integrity across tables
    - Test performance of parallel queries and caching
    - _Requirements: 5.3_

- [x] 8. Implement referential integrity and transaction management
  - [x] 8.1 Create data integrity service
    - Implement foreign key validation across all tables
    - Add cascade delete functionality for doctor removal
    - Create transaction wrapper for atomic multi-table operations
    - _Requirements: 1.4, 5.4_

  - [x] 8.2 Add transaction support for complete doctor operations
    - Implement atomic doctor creation across all tables
    - Add rollback mechanisms for failed multi-table operations
    - Create data consistency validation utilities
    - _Requirements: 5.4, 6.5_

  - [ ]* 8.3 Write tests for referential integrity
    - Test foreign key constraints and cascade operations
    - Test transaction rollback scenarios and data consistency
    - Test error handling for referential integrity violations
    - _Requirements: 1.4_

- [x] 9. Update CDK stack with new Lambda functions and API routes
  - [x] 9.1 Add new Lambda functions to CDK configuration
    - Configure Lambda functions for each data domain (basic, profile, services, availability)
    - Set up environment variables and IAM permissions for table access
    - Configure memory, timeout, and logging settings
    - _Requirements: 6.3, 6.4_

  - [x] 9.2 Configure API Gateway routes for new endpoints
    - Map new API routes to respective Lambda functions
    - Maintain existing routes for backward compatibility during migration
    - Configure CORS and authentication settings
    - _Requirements: 6.4, 6.5_

  - [x] 9.3 Set up monitoring and logging
    - Configure CloudWatch log groups for each Lambda function
    - Add performance monitoring and alerting
    - Set up API Gateway access logging
    - _Requirements: 6.4_

- [ ] 10. Create data migration utilities
  - [ ] 10.1 Implement migration scripts for existing doctor data
    - Create script to extract data from existing DoctorsTable
    - Transform monolithic doctor records into normalized table format
    - Implement batch processing for large datasets
    - _Requirements: 6.5_

  - [ ] 10.2 Add data validation and rollback capabilities
    - Validate migrated data integrity across all tables
    - Create rollback scripts to revert migration if needed
    - Add progress tracking and error reporting
    - _Requirements: 6.5_

  - [ ]* 10.3 Write migration validation tests
    - Test data transformation accuracy and completeness
    - Test migration rollback functionality
    - Test performance with large datasets
    - _Requirements: 6.5_

- [x] 11. Update API documentation
  - [x] 11.1 Document new normalized API endpoints
    - Create comprehensive documentation for all new CRUD endpoints
    - Document request/response schemas for each table
    - Add example payloads and error responses
    - _Requirements: 7.1, 7.2_

  - [x] 11.2 Document table relationships and migration guide
    - Explain relationships between normalized tables
    - Provide migration guide from existing API structure
    - Document backward compatibility considerations
    - _Requirements: 7.4, 7.5_

  - [x] 11.3 Update API explorer and testing tools
    - Update API explorer with new endpoint definitions
    - Create testing scripts for new API structure
    - Add examples for aggregated doctor profile usage
    - _Requirements: 7.3_