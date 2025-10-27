# Requirements Document

## Introduction

This document outlines the requirements for refactoring the existing monolithic doctor schema into a normalized database structure with separate tables for basic information, profile details, consultation services, and availability slots. The refactor aims to improve data organization, reduce redundancy, and enable more flexible CRUD operations for each data domain.

## Glossary

- **Doctor_Basic_Info_System**: The system component managing core doctor identification and contact information
- **Doctor_Profile_System**: The system component managing detailed profile information including bio, education, and reviews
- **Consultation_Services_System**: The system component managing available consultation types and pricing
- **Availability_System**: The system component managing doctor availability schedules and time slots
- **API_Gateway**: The REST API interface providing CRUD operations for all doctor-related data
- **DynamoDB_Tables**: The separate database tables storing normalized doctor data
- **CDK_Infrastructure**: The AWS Cloud Development Kit configuration for deploying database and API resources

## Requirements

### Requirement 1

**User Story:** As a system administrator, I want to manage doctor basic information separately from profile details, so that I can efficiently update core identification data without affecting other doctor attributes.

#### Acceptance Criteria

1. THE Doctor_Basic_Info_System SHALL store doctorId, name, title, location, rating, yearsExperience, and imagePath in a dedicated table
2. WHEN a doctor basic information create request is received, THE Doctor_Basic_Info_System SHALL validate required fields and generate a unique doctorId
3. THE Doctor_Basic_Info_System SHALL provide CRUD operations through dedicated API endpoints
4. THE Doctor_Basic_Info_System SHALL maintain referential integrity with other doctor-related tables
5. WHEN basic information is updated, THE Doctor_Basic_Info_System SHALL preserve existing relationships with profile, services, and availability data

### Requirement 2

**User Story:** As a healthcare platform user, I want to access detailed doctor profile information including education, specialties, bio, and reviews, so that I can make informed decisions about healthcare providers.

#### Acceptance Criteria

1. THE Doctor_Profile_System SHALL store educationalQualification, specialties, bio, profileImagePath, and reviews in a dedicated table
2. THE Doctor_Profile_System SHALL link profile data to basic information using doctorId as foreign key
3. WHEN profile information is requested, THE Doctor_Profile_System SHALL return complete profile details including nested review objects
4. THE Doctor_Profile_System SHALL support adding, updating, and removing individual reviews
5. THE Doctor_Profile_System SHALL validate specialty arrays and educational qualification formats

### Requirement 3

**User Story:** As a healthcare platform administrator, I want to manage consultation services and pricing separately, so that I can update service offerings and rates without affecting other doctor data.

#### Acceptance Criteria

1. THE Consultation_Services_System SHALL store consultation type, pricePerHour, isEnabled, iconPath, and displayName in a dedicated table
2. THE Consultation_Services_System SHALL link services to doctors using doctorId as foreign key
3. WHEN consultation services are queried, THE Consultation_Services_System SHALL return all enabled services for a specific doctor
4. THE Consultation_Services_System SHALL support enabling and disabling services without data deletion
5. THE Consultation_Services_System SHALL validate price values and service type enumerations

### Requirement 4

**User Story:** As a patient, I want to view doctor availability and book time slots, so that I can schedule appointments at convenient times.

#### Acceptance Criteria

1. THE Availability_System SHALL store availableDays, workStartTime, workEndTime, and individual timeSlots in a dedicated table
2. THE Availability_System SHALL link availability data to doctors using doctorId as foreign key
3. WHEN availability is requested, THE Availability_System SHALL return formatted time slots for available days
4. THE Availability_System SHALL support updating work hours and automatically regenerate time slots
5. THE Availability_System SHALL validate time formats and ensure logical time ranges

### Requirement 5

**User Story:** As a developer, I want comprehensive CRUD APIs for all doctor data tables, so that I can build frontend applications with full data management capabilities.

#### Acceptance Criteria

1. THE API_Gateway SHALL provide POST, GET, PUT, and DELETE endpoints for each doctor data table
2. WHEN API requests are received, THE API_Gateway SHALL validate request payloads and return appropriate HTTP status codes
3. THE API_Gateway SHALL support querying related data across tables using doctorId
4. THE API_Gateway SHALL maintain transaction consistency when updating related data across multiple tables
5. THE API_Gateway SHALL return standardized error responses with detailed validation messages

### Requirement 6

**User Story:** As a DevOps engineer, I want updated CDK infrastructure configuration, so that I can deploy the new database schema and APIs to AWS environments.

#### Acceptance Criteria

1. THE CDK_Infrastructure SHALL define separate DynamoDB tables for basic info, profile, services, and availability
2. THE CDK_Infrastructure SHALL configure appropriate indexes for efficient querying across all tables
3. WHEN CDK deployment is executed, THE CDK_Infrastructure SHALL create Lambda functions for each data domain
4. THE CDK_Infrastructure SHALL establish API Gateway routes mapping to respective Lambda handlers
5. THE CDK_Infrastructure SHALL maintain backward compatibility during migration from existing single-table structure

### Requirement 7

**User Story:** As a technical writer, I want updated API documentation, so that developers can understand and integrate with the new normalized API structure.

#### Acceptance Criteria

1. THE API_Documentation SHALL document all CRUD endpoints for each doctor data table
2. THE API_Documentation SHALL provide request and response schemas for all API operations
3. WHEN documentation is accessed, THE API_Documentation SHALL include example payloads and error responses
4. THE API_Documentation SHALL explain the relationships between different doctor data tables
5. THE API_Documentation SHALL include migration guidance from the existing API structure