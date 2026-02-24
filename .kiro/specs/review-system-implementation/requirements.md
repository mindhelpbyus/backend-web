# Requirements Document

## Introduction

This document specifies the requirements for implementing a persistent review system with PostgreSQL backend using Prisma ORM. The application currently has review API endpoints that generate mock data but do not persist reviews to the database. This feature will add a Review model to the Prisma schema and update the existing handlers to perform full CRUD operations with database persistence.

## Glossary

- **Review_System**: The complete review management functionality including database model, API handlers, and validation
- **Review**: A rating and comment submitted by a user about a therapist
- **Therapist**: A user with role 'therapist' who can receive reviews
- **Client**: A user with role 'client' who can write reviews about therapists
- **Reviewer**: The user (typically a client) who writes a review
- **Prisma**: The ORM (Object-Relational Mapping) tool used to interact with PostgreSQL
- **Handler**: The Lambda function that processes API requests for review operations
- **Soft_Delete**: Marking a record as deleted without physically removing it from the database

## Requirements

### Requirement 1: Review Data Model

**User Story:** As a developer, I want a Review model in the Prisma schema, so that reviews can be persisted to PostgreSQL with proper relationships and constraints.

#### Acceptance Criteria

1. THE Review_System SHALL define a Review model in the Prisma schema with fields: id, therapistId, reviewerId, reviewerName, reviewerImagePath, rating, comment, isDeleted, createdAt, and updatedAt
2. WHEN a Review is created, THE Review_System SHALL establish a foreign key relationship to the TherapistProfile via therapistId
3. WHEN a Review is created, THE Review_System SHALL establish a foreign key relationship to the User table via reviewerId
4. THE Review_System SHALL enforce that rating values are between 1 and 5 inclusive
5. THE Review_System SHALL set isDeleted to false by default for new reviews
6. THE Review_System SHALL automatically set createdAt timestamp when a review is created
7. THE Review_System SHALL automatically update updatedAt timestamp when a review is modified

### Requirement 2: Review Creation

**User Story:** As a client, I want to submit a review for a therapist, so that I can share my experience and help other clients make informed decisions.

#### Acceptance Criteria

1. WHEN a client submits a review via POST /therapists/{therapistId}/profile/reviews, THE Review_System SHALL validate the request contains reviewerName, rating, and comment
2. WHEN a valid review is submitted, THE Review_System SHALL persist the review to the PostgreSQL database using Prisma
3. WHEN a review is created, THE Review_System SHALL generate a unique UUID for the review ID
4. WHEN a review is created, THE Review_System SHALL return the complete review object including reviewId, reviewerName, reviewerImagePath, rating, comment, and createdAt
5. IF the therapist profile does not exist, THEN THE Review_System SHALL return a 404 error
6. IF the request validation fails, THEN THE Review_System SHALL return a 400 error with validation details
7. WHEN a review is successfully created, THE Review_System SHALL return HTTP status 201

### Requirement 3: Review Retrieval

**User Story:** As a user, I want to view reviews for a therapist with pagination support, so that I can browse through reviews efficiently without loading all reviews at once.

#### Acceptance Criteria

1. WHEN reviews are requested via GET /therapists/{therapistId}/profile/reviews, THE Review_System SHALL return a paginated list of non-deleted reviews
2. THE Review_System SHALL support query parameters: limit (default 20, max 100) and offset (default 0) for pagination
3. THE Review_System SHALL exclude reviews where isDeleted is true from all retrieval operations
4. WHEN reviews are returned, THE Review_System SHALL include reviewId, reviewerName, reviewerImagePath, rating, comment, and createdAt for each review
5. WHEN reviews are returned, THE Review_System SHALL order them by createdAt in descending order (newest first)
6. THE Review_System SHALL return total count of non-deleted reviews along with the paginated results
7. THE Review_System SHALL return pagination metadata including limit, offset, and total in the response
8. IF a therapist has no reviews, THEN THE Review_System SHALL return an empty reviews array with total count of 0
9. WHEN a therapist profile is retrieved via GET /therapists/{therapistId}/profile, THE Review_System SHALL include a summary with review count and average rating, but NOT the full list of reviews

### Requirement 4: Review Updates

**User Story:** As a reviewer, I want to edit my review, so that I can correct mistakes or update my feedback.

#### Acceptance Criteria

1. WHEN a review update is submitted via PUT /therapists/{therapistId}/profile/reviews/{reviewId}, THE Review_System SHALL validate that the review exists and belongs to the specified therapist
2. WHEN a valid update request is received, THE Review_System SHALL update the specified fields (reviewerName, reviewerImagePath, rating, comment) in the database
3. WHEN a review is updated, THE Review_System SHALL automatically update the updatedAt timestamp
4. WHEN a review is successfully updated, THE Review_System SHALL return the complete updated review object
5. IF the review does not exist, THEN THE Review_System SHALL return a 404 error
6. IF the review belongs to a different therapist, THEN THE Review_System SHALL return a 404 error
7. IF the update validation fails, THEN THE Review_System SHALL return a 400 error with validation details

### Requirement 5: Review Deletion

**User Story:** As a reviewer or administrator, I want to delete a review, so that inappropriate or outdated reviews can be removed.

#### Acceptance Criteria

1. WHEN a review deletion is requested via DELETE /therapists/{therapistId}/profile/reviews/{reviewId}, THE Review_System SHALL perform a soft delete by setting isDeleted to true
2. WHEN a review is soft deleted, THE Review_System SHALL preserve all review data in the database
3. WHEN a review is soft deleted, THE Review_System SHALL update the updatedAt timestamp
4. WHEN a review is successfully deleted, THE Review_System SHALL return HTTP status 204 with no content
5. IF the review does not exist, THEN THE Review_System SHALL return a 404 error
6. IF the review belongs to a different therapist, THEN THE Review_System SHALL return a 404 error
7. THE Review_System SHALL exclude soft-deleted reviews from all retrieval operations

### Requirement 6: Review Validation

**User Story:** As a system administrator, I want reviews to be validated, so that data integrity is maintained and invalid data is rejected.

#### Acceptance Criteria

1. WHEN a review is created or updated, THE Review_System SHALL validate that reviewerName is a non-empty string with maximum length of 255 characters
2. WHEN a review is created or updated, THE Review_System SHALL validate that rating is an integer between 1 and 5 inclusive
3. WHEN a review is created or updated, THE Review_System SHALL validate that comment is a non-empty string with maximum length of 2000 characters
4. WHEN a review is created, THE Review_System SHALL validate that reviewerImagePath is a valid string (if provided)
5. IF any validation rule is violated, THEN THE Review_System SHALL return a 400 error with specific validation error messages
6. THE Review_System SHALL validate that the therapistId exists in the database before creating a review

### Requirement 7: Database Migration

**User Story:** As a developer, I want a database migration script, so that the Review model can be safely added to the production database.

#### Acceptance Criteria

1. THE Review_System SHALL provide a Prisma migration that creates the Review table with all required fields and constraints
2. THE Review_System SHALL create database indexes on therapistId and reviewerId for query performance
3. THE Review_System SHALL create a database index on isDeleted for efficient filtering
4. THE Review_System SHALL define foreign key constraints with appropriate cascade behavior
5. WHEN the migration is applied, THE Review_System SHALL not affect existing data in other tables
6. THE Review_System SHALL support rollback of the migration if needed

### Requirement 8: Handler Integration

**User Story:** As a developer, I want the existing review handlers updated, so that they use the new Prisma Review model instead of generating mock data.

#### Acceptance Criteria

1. WHEN the POST /therapists/{therapistId}/profile/reviews endpoint is called, THE Handler SHALL create a review using Prisma and return the persisted data
2. WHEN the PUT /therapists/{therapistId}/profile/reviews/{reviewId} endpoint is called, THE Handler SHALL update the review using Prisma and return the updated data
3. WHEN the DELETE /therapists/{therapistId}/profile/reviews/{reviewId} endpoint is called, THE Handler SHALL soft delete the review using Prisma
4. WHEN the GET /therapists/{therapistId}/profile/reviews endpoint is called, THE Handler SHALL retrieve paginated reviews from the database using Prisma
5. WHEN the GET /therapists/{therapistId}/profile endpoint is called, THE Handler SHALL include review summary (count and average rating) but NOT the full list of reviews
6. THE Handler SHALL remove all mock data generation logic (generateTimeAgo function, hardcoded review arrays)
7. THE Handler SHALL maintain backward compatibility with existing API response formats
8. THE Handler SHALL convert database timestamps to ISO format in API responses

### Requirement 9: Error Handling

**User Story:** As a developer, I want comprehensive error handling, so that failures are logged and users receive meaningful error messages.

#### Acceptance Criteria

1. WHEN a database operation fails, THE Review_System SHALL log the error with full context (therapistId, reviewId, operation type)
2. WHEN a database operation fails, THE Review_System SHALL return a 500 error with a generic error message to the client
3. WHEN a validation error occurs, THE Review_System SHALL return a 400 error with specific validation failure details
4. WHEN a resource is not found, THE Review_System SHALL return a 404 error with a descriptive message
5. THE Review_System SHALL use the existing error handling infrastructure (createErrorHandler, PerformanceMonitor)
6. THE Review_System SHALL log all review operations (create, update, delete) for audit purposes

### Requirement 10: Review Aggregation and Rating Updates

**User Story:** As a user, I want to see accurate aggregate review statistics for therapists, so that I can quickly assess their overall reputation based on current reviews.

#### Acceptance Criteria

1. WHEN a review is created, THE Review_System SHALL recalculate the therapist's average rating and update the TherapistProfile.rating field
2. WHEN a review is updated with a different rating, THE Review_System SHALL recalculate the therapist's average rating and update the TherapistProfile.rating field
3. WHEN a review is soft deleted, THE Review_System SHALL recalculate the therapist's average rating excluding the deleted review and update the TherapistProfile.rating field
4. WHEN calculating the average rating, THE Review_System SHALL only include non-deleted reviews (where isDeleted is false)
5. WHEN a therapist has no non-deleted reviews, THE Review_System SHALL set the TherapistProfile.rating field to null
6. THE Review_System SHALL round average ratings to one decimal place (e.g., 4.7)
7. WHEN a therapist profile is retrieved, THE Review_System SHALL include the total count of non-deleted reviews

### Requirement 11: Testing Strategy

**User Story:** As a developer, I want comprehensive tests for the review system, so that correctness and reliability are ensured.

#### Acceptance Criteria

1. THE Review_System SHALL include unit tests for all validation functions
2. THE Review_System SHALL include integration tests for CRUD operations with the database
3. THE Review_System SHALL include tests for soft delete functionality
4. THE Review_System SHALL include tests for review aggregation calculations
5. THE Review_System SHALL include tests for error handling scenarios (not found, validation errors, database errors)
6. THE Review_System SHALL include tests for foreign key constraint enforcement
7. THE Review_System SHALL use property-based testing for validation rules where applicable
