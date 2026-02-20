# Implementation Plan: DynamoDB to RDS Migration

## Overview

This implementation plan converts the existing DynamoDB-based telehealth backend to use RDS PostgreSQL with Prisma ORM and the comprehensive bedrockhealth schema, while preserving all existing API Gateway and Lambda infrastructure. The approach uses API-wise incremental migration with dual-write capabilities and feature flags for controlled rollout.

## Tasks

- [x] 1. Set up RDS infrastructure and Prisma foundation
  - Deploy RDS PostgreSQL instance with bedrockhealth schema (organizations, users, therapist_profiles, client_profiles, appointments, clinical_notes) using CDK
  - Configure RDS Proxy for Lambda connection pooling
  - Set up VPC, security groups, and networking for secure database access
  - Configure AWS Secrets Manager for database credentials
  - Create Prisma migrations for bedrockhealth schema
  - _Requirements: 2.1, 2.2, 2.5, 10.1, 10.2, 10.3_

- [x] 2. Create Prisma schema and configuration for bedrockhealth
  - [x] 2.1 Create comprehensive Prisma schema (prisma/schema.prisma)
    - Define all bedrockhealth models: Organization, User, TherapistProfile, ClientProfile, Appointment, ClinicalNote
    - Configure proper relationships, constraints, and indexes for optimal performance
    - Set up environment variables for DATABASE_URL and connection pooling
    - _Requirements: 1.2, 3.1, 3.2_

  - [ ]* 2.2 Write property test for Prisma model relationships
    - **Property 3: Entity relationships and constraints integrity**
    - **Validates: Requirements 1.4, 3.2**

  - [x] 2.3 Create Prisma client initialization and connection management
    - Implement src/lib/prisma.ts with singleton pattern for Lambda
    - Configure connection pooling via Prisma with RDS Proxy
    - Handle connection lifecycle for Lambda functions
    - _Requirements: 1.3, 8.4_

  - [ ]* 2.4 Write property test for Prisma connection management
    - **Property 2: Database connection lifecycle management**
    - **Validates: Requirements 1.3, 4.3**

- [x] 3. Implement data access services with Prisma
  - [x] 3.1 Create UserService with Prisma queries
    - Implement findTherapistWithProfile, findClientWithProfile methods
    - Add searchTherapists and findClientsByTherapist queries
    - Support complex filtering by specialties, languages, and session lengths
    - _Requirements: 3.3_

  - [x] 3.2 Create AppointmentService with Prisma queries
    - Implement appointment CRUD operations
    - Add conflict detection for scheduling
    - Support date range queries and status filtering
    - _Requirements: 3.3, 3.4, 3.5_

  - [x] 3.3 Create ClinicalNoteService with Prisma queries
    - Implement clinical note CRUD operations
    - Support SOAP/DAP note types and structured content
    - Handle note signing and addendum workflows
    - _Requirements: 3.3, 3.4, 3.5_

  - [ ]* 3.4 Write property test for Prisma service operations
    - **Property 4: Prisma service operations completeness**
    - **Validates: Requirements 3.3, 3.4, 3.5**

- [x] 4. Create feature flag and dual-write services
  - [x] 4.1 Implement feature flag service
    - Create FeatureFlagService with environment variable configuration
    - Support per-API endpoint flag control
    - _Requirements: 9.2_

  - [x] 4.2 Implement dual-write service with Prisma
    - Create DualWriteService for writing to both DynamoDB and RDS via Prisma
    - Handle data transformation between formats
    - Implement consistency validation
    - _Requirements: 9.3, 9.5_

  - [ ]* 4.3 Write property test for dual-write consistency
    - **Property 14: Dual-write data consistency**
    - **Validates: Requirements 9.3, 9.5**

- [x] 5. Checkpoint - Validate core infrastructure
  - Ensure all tests pass, ask the user if questions arise.

- [x] 6. Migrate User Management APIs (users + therapist_profiles + client_profiles)
  - [x] 6.1 Update user management Lambda to use Prisma data services
    - Add Prisma dependencies to Lambda package
    - Implement data service factory with feature flag integration
    - Use UserService for Prisma operations
    - Maintain existing API contract and response formats
    - _Requirements: 4.1, 4.2_

  - [ ]* 6.2 Write property test for API backward compatibility
    - **Property 5: API backward compatibility preservation**
    - **Validates: Requirements 4.2**

  - [x] 6.3 Add data transformation logic for doctor → therapist mapping
    - Transform DynamoDB doctor structure to bedrockhealth TherapistProfile
    - Handle field mappings and data type conversions
    - Map clinical specialties and therapeutic modalities
    - _Requirements: 9.3_

  - [ ]* 6.4 Write unit tests for data transformation
    - Test field mappings and edge cases
    - Test therapist profile data transformation
    - _Requirements: 9.3_

- [x] 7. Migrate Appointment Management APIs
  - [x] 7.1 Update appointments Lambda with Prisma integration
    - Implement AppointmentService with Prisma queries
    - Handle therapist/client relationship mapping
    - Support appointment status and type enumerations
    - Implement conflict detection for scheduling
    - _Requirements: 4.1, 4.2_

  - [x] 7.2 Add appointment-specific business logic
    - Implement scheduling conflict validation via Prisma
    - Handle appointment status transitions
    - Support video room creation and management
    - _Requirements: 3.5_

  - [ ]* 7.3 Write property test for appointment scheduling
    - **Property 13: API-wise migration control**
    - Test conflict detection and validation logic
    - _Requirements: 3.5_

- [x] 8. Migrate Clinical Documentation APIs
  - [x] 8.1 Update clinical-notes Lambda with Prisma integration
    - Implement ClinicalNoteService with Prisma queries
    - Handle SOAP/DAP note types and structured content
    - Support note signing and addendum workflows
    - _Requirements: 4.1, 4.2_

  - [x] 8.2 Add clinical note-specific business logic
    - Implement note type validation
    - Handle diagnosis code management
    - Support note signing and audit trails
    - _Requirements: 3.5_

  - [ ]* 8.3 Write integration tests for clinical note operations
    - Test note CRUD operations with real database
    - _Requirements: 4.2_

- [x] 9. Migrate Patient/Client Profile APIs
  - [x] 9.1 Update patient management Lambda for client profile management
    - Map DynamoDB patient structure to User + ClientProfile via Prisma
    - Handle medical history and treatment plan JSON fields
    - Support safety risk assessment and treatment planning
    - _Requirements: 4.1, 4.2_

  - [x] 9.2 Add client-specific data transformations
    - Transform patient data to bedrockhealth client schema
    - Handle safety risk levels and treatment plans
    - Map emergency contact and insurance information
    - _Requirements: 9.3_

  - [ ]* 9.3 Write unit tests for client data mapping
    - Test patient → client transformation logic
    - Test safety assessment data mapping
    - _Requirements: 9.3_

- [x] 10. Migrate Therapist Profile and Availability APIs
  - [x] 10.1 Update therapist-profile Lambda
    - Map consultation services to therapist_profiles fields via Prisma
    - Handle session lengths, accepted insurances, and languages
    - Support clinical specialties and therapeutic modalities
    - _Requirements: 4.1, 4.2_

  - [x] 10.2 Update doctor-availability Lambda
    - Map availability data to therapist_profiles.weeklySchedule via Prisma
    - Handle time slot generation and scheduling
    - Support timezone and recurring availability patterns
    - _Requirements: 4.1, 4.2_

  - [ ]* 10.3 Write integration tests for therapist APIs
    - Test therapist profile and availability operations
    - _Requirements: 4.2_

- [x] 11. Implement monitoring and security features
  - [x] 11.1 Add database operation logging
    - Implement consistent logging for all database operations
    - Include performance metrics and error details
    - _Requirements: 5.3_

  - [ ]* 11.2 Write property test for logging consistency
    - **Property 7: Database operation logging completeness**
    - **Validates: Requirements 5.3**

  - [x] 11.3 Configure SSL/TLS encryption and IAM authentication
    - Enforce SSL connections to RDS
    - Implement IAM database authentication where possible
    - _Requirements: 7.1, 7.3_

  - [ ]* 11.4 Write property test for security enforcement
    - **Property 9: SSL/TLS encryption enforcement**
    - **Property 10: IAM database authentication consistency**
    - **Validates: Requirements 7.1, 7.3**

- [x] 12. Add performance optimization and validation
  - [x] 12.1 Implement query performance monitoring
    - Add index utilization tracking
    - Monitor slow queries and connection pool metrics
    - _Requirements: 8.1, 8.4_

  - [ ]* 12.2 Write property test for performance optimization
    - **Property 11: Query performance index utilization**
    - **Property 12: Connection pooling efficiency**
    - **Validates: Requirements 8.1, 8.4**

  - [x] 12.3 Add data validation service
    - Implement schema compliance validation
    - Add data integrity checks
    - _Requirements: 6.4_

  - [ ]* 12.4 Write property test for data validation
    - **Property 8: Data validation and integrity enforcement**
    - **Validates: Requirements 6.4**

- [x] 13. Create migration control and rollback procedures
  - [x] 13.1 Implement API-specific migration controls
    - Add per-endpoint migration status tracking
    - Implement rollback procedures for each API
    - _Requirements: 9.1, 9.4_

  - [ ]* 13.2 Write property test for migration controls
    - **Property 13: API-wise migration control**
    - **Validates: Requirements 9.1, 9.2, 9.4**

  - [x] 13.3 Add migration validation and consistency checks
    - Implement data consistency validation between DynamoDB and RDS
    - Add migration status reporting
    - _Requirements: 9.5_

- [x] 14. Final checkpoint and system validation
  - [x] 14.1 Run comprehensive end-to-end tests
    - Test complete user workflows across all APIs
    - Validate data consistency and API compatibility
    - _Requirements: 4.2, 6.4_

  - [ ]* 14.2 Write property test for error handling
    - **Property 6: Database error handling consistency**
    - **Validates: Requirements 4.4**

  - [x] 14.3 Performance testing and optimization
    - Compare RDS performance against DynamoDB baseline
    - Optimize slow queries and connection patterns
    - _Requirements: 8.1, 8.4_

- [x] 15. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 16. Update CDK infrastructure for RDS deployment
  - [x] 16.1 Add VPC and networking configuration to CDK stack
    - Create VPC with public, private, and isolated subnets
    - Configure NAT gateway for private subnet internet access
    - Create security groups for RDS and Lambda
    - Configure security group rules for Lambda-to-RDS connectivity
    - _Requirements: 2.2, 10.2_

  - [x] 16.2 Add RDS PostgreSQL instance to CDK stack
    - Create Secrets Manager secret for database credentials
    - Configure RDS PostgreSQL 15.4 instance with db.t3.medium
    - Enable Multi-AZ deployment for high availability
    - Configure automated backups with 7-day retention
    - Enable storage encryption and autoscaling (20GB-100GB)
    - Configure CloudWatch logs export for PostgreSQL
    - Set up parameter group for query logging and performance
    - _Requirements: 2.1, 10.1_

  - [x] 16.3 Add RDS Proxy for Lambda connection pooling
    - Create RDS Proxy connected to RDS instance
    - Configure connection pooling parameters (90% max, 50% idle)
    - Enable TLS requirement for secure connections
    - Set idle client timeout to 30 minutes
    - Grant Lambda role RDS Proxy connect permissions
    - _Requirements: 2.5, 10.3_

  - [x] 16.4 Update Lambda functions with VPC and RDS configuration
    - Add VPC configuration to all Lambda functions
    - Add Lambda security group to all functions
    - Update environment variables with DATABASE_URL
    - Add RDS Proxy endpoint to environment variables
    - Add DB secret ARN to environment variables
    - Add feature flags for API-wise migration control
    - Keep existing DynamoDB table environment variables
    - _Requirements: 10.5_

  - [x] 16.5 Add IAM permissions for RDS and Secrets Manager
    - Grant Lambda role rds-db:connect permission
    - Grant Lambda role Secrets Manager read permissions
    - Grant Lambda role VPC networking permissions (ENI management)
    - _Requirements: 7.3, 10.3_

  - [x] 16.6 Add CloudWatch monitoring and alarms for RDS
    - Create CPU utilization alarm (threshold: 80%)
    - Create database connections alarm (threshold: 80)
    - Create free storage space alarm (threshold: 5GB)
    - Configure alarm actions and notifications
    - _Requirements: 5.1, 10.4_

  - [x] 16.7 Add CDK outputs for RDS resources
    - Output RDS instance endpoint
    - Output RDS Proxy endpoint
    - Output database secret ARN
    - Output VPC ID
    - Output database name
    - _Requirements: 10.1_

- [-] 17. Deploy CDK stack to AWS
  - [ ] 17.1 Install CDK dependencies and bootstrap environment
    - Install AWS CDK CLI if not already installed
    - Bootstrap CDK environment for target AWS account/region
    - Verify AWS credentials and permissions
    - _Requirements: 10.1_

  - [ ] 17.2 Synthesize and review CDK stack
    - Run `cdk synth` to generate CloudFormation template
    - Review generated template for correctness
    - Verify all resources are properly configured
    - Check for any security or cost concerns
    - _Requirements: 10.1_

  - [ ] 17.3 Deploy CDK stack to AWS
    - Run `cdk deploy` to deploy infrastructure
    - Monitor deployment progress and handle any errors
    - Verify all resources are created successfully
    - Capture stack outputs (RDS endpoint, proxy endpoint, etc.)
    - _Requirements: 2.1, 2.2, 2.5, 10.1, 10.2, 10.3_

  - [ ] 17.4 Run Prisma migrations against deployed RDS
    - Set DATABASE_URL to deployed RDS Proxy endpoint
    - Run `npx prisma migrate deploy` to apply schema
    - Verify all tables and indexes are created
    - Test database connectivity from local environment
    - _Requirements: 1.2, 3.1_

  - [ ] 17.5 Verify Lambda functions can connect to RDS
    - Test Lambda function invocation with RDS connectivity
    - Verify DATABASE_URL is correctly resolved from Secrets Manager
    - Check CloudWatch logs for successful database connections
    - Test feature flag functionality (DynamoDB vs RDS routing)
    - _Requirements: 4.3, 9.2_

- [ ] 18. Final deployment checkpoint
  - Ensure all infrastructure is deployed and functional
  - Verify API endpoints are working with DynamoDB (feature flags off)
  - Document RDS endpoints and connection details
  - Ask the user if questions arise or if ready to begin API migration

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation
- Property tests validate universal correctness properties
- Unit tests validate specific examples and edge cases
- Migration can be done incrementally per API endpoint using feature flags
- All existing Lambda functions and API Gateway infrastructure remain unchanged
- Only the data access layer is modified to use Prisma with bedrockhealth schema instead of DynamoDB
- Bedrockhealth schema includes comprehensive mental health platform features:
  - Multi-tenant organization support
  - Therapist profiles with clinical specialties and licensing
  - Client profiles with medical history and treatment planning
  - Appointment scheduling with video integration
  - Clinical note documentation (SOAP/DAP)
  - Safety risk assessment and management
  - Insurance and payment tracking