# Implementation Plan: Review System Implementation

## Overview

This implementation plan converts the review system design into actionable coding tasks. The implementation will add a Review model to the Prisma schema, create a database migration, implement a ReviewService for business logic, and update the existing Lambda handlers to persist reviews to PostgreSQL instead of generating mock data.

## Tasks

- [ ] 1. Update Prisma schema and create migration
  - Add Review model to prisma/schema.prisma with all fields (id, therapistId, reviewerId, reviewerName, reviewerImagePath, rating, comment, isDeleted, createdAt, updatedAt)
  - Add reviews relation to TherapistProfile model
  - Add reviewsWritten relation to User model
  - Define foreign key constraints (therapistId → TherapistProfile with CASCADE, reviewerId → User with SET NULL)
  - Add indexes on therapistId, reviewerId, isDeleted, and composite (therapistId, isDeleted)
  - Add CHECK constraint for rating (rating >= 1 AND rating <= 5)
  - Generate Prisma migration using `npx prisma migrate dev --name add_review_model`
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 7.1, 7.2, 7.3, 7.4_

- [ ] 2. Create ReviewService class
  - [ ] 2.1 Create src/lib/review-service.ts with ReviewService class
    - Implement constructor accepting PrismaClient
    - Define TypeScript interfaces for service methods
    - _Requirements: 8.1, 8.2, 8.3, 8.4_
  
  - [ ] 2.2 Implement createReview method
    - Accept therapistId and ReviewCreateRequest
    - Validate therapistId exists
    - Create review with Prisma
    - Return created Review entity
    - _Requirements: 2.2, 2.3, 1.5, 1.6_
  
  - [ ] 2.3 Implement updateReview method
    - Accept reviewId, therapistId, and ReviewUpdateRequest
    - Validate review exists and belongs to therapist
    - Update review with Prisma
    - Return updated Review entity
    - _Requirements: 4.1, 4.2, 1.7_
  
  - [ ] 2.4 Implement softDeleteReview method
    - Accept reviewId and therapistId
    - Validate review exists and belongs to therapist
    - Set isDeleted = true using Prisma
    - Return void
    - _Requirements: 5.1, 5.2, 5.3_
  
  - [ ] 2.5 Implement getReviewsByTherapist method
    - Accept therapistId and PaginationParams (limit, offset)
    - Query reviews where therapistId matches and isDeleted = false
    - Apply limit and offset for pagination
    - Order by createdAt DESC
    - Count total non-deleted reviews
    - Return PaginatedReviews object with reviews array, total, limit, offset
    - _Requirements: 3.1, 3.2, 3.3, 3.5, 3.6, 3.7_
  
  - [ ] 2.6 Implement getReviewCount method
    - Accept therapistId
    - Count reviews where therapistId matches and isDeleted = false
    - Return count as number
    - _Requirements: 3.6, 10.7_
  
  - [ ] 2.7 Implement calculateAverageRating method
    - Accept therapistId
    - Query all non-deleted reviews for therapist
    - Calculate average of rating field
    - Round to one decimal place
    - Return number or null if no reviews
    - _Requirements: 10.4, 10.5, 10.6_
  
  - [ ] 2.8 Implement updateTherapistRating method
    - Accept therapistId
    - Call calculateAverageRating
    - Update TherapistProfile.rating field using Prisma
    - Use Prisma transaction to ensure atomicity
    - _Requirements: 10.1, 10.2, 10.3_

- [ ] 3. Create validation functions
  - [ ] 3.1 Create src/lib/review-validation.ts with validation functions
    - Implement validateReviewCreateRequest function
    - Implement validateReviewUpdateRequest function
    - Export validation error types
    - _Requirements: 6.1, 6.2, 6.3, 2.1_
  
  - [ ] 3.2 Implement validateReviewCreateRequest
    - Check reviewerName is non-empty and <= 255 chars
    - Check rating is integer between 1-5
    - Check comment is non-empty and <= 2000 chars
    - Return array of validation errors
    - _Requirements: 6.1, 6.2, 6.3, 2.1_
  
  - [ ] 3.3 Implement validateReviewUpdateRequest
    - Check reviewerName (if provided) is non-empty and <= 255 chars
    - Check rating (if provided) is integer between 1-5
    - Check comment (if provided) is non-empty and <= 2000 chars
    - Return array of validation errors
    - _Requirements: 6.1, 6.2, 6.3_

- [ ] 4. Update CDK stack to add GET endpoint
  - Add GET method to /therapists/{therapistId}/profile/reviews route in backend_stack.py
  - Ensure route is connected to therapist_profile_integration
  - _Requirements: 3.1, 8.4_

- [ ] 5. Update therapist profile handler
  - [ ] 5.1 Add GET /therapists/{therapistId}/profile/reviews endpoint
    - Parse query parameters: limit (default 20, max 100) and offset (default 0)
    - Validate limit and offset are non-negative integers
    - Instantiate ReviewService with Prisma client
    - Call reviewService.getReviewsByTherapist with pagination params
    - Format response with ISO timestamps
    - Calculate timeAgo for backward compatibility
    - Return 200 with paginated reviews and metadata (total, limit, offset)
    - Handle errors (404 for therapist not found, 400 for invalid params, 500 for database)
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 8.4, 8.8_
  
  - [ ] 5.2 Update POST /therapists/{therapistId}/profile/reviews endpoint
    - Remove mock data generation (generateTimeAgo, hardcoded arrays)
    - Instantiate ReviewService with Prisma client
    - Call validateReviewCreateRequest
    - Call reviewService.createReview
    - Call reviewService.updateTherapistRating in same transaction
    - Format response with ISO timestamps
    - Return 201 with created review
    - Handle errors (404 for therapist not found, 400 for validation, 500 for database)
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 8.1, 8.8_
  
  - [ ] 5.3 Update PUT /therapists/{therapistId}/profile/reviews/{reviewId} endpoint
    - Remove mock data logic
    - Instantiate ReviewService with Prisma client
    - Call validateReviewUpdateRequest
    - Call reviewService.updateReview
    - If rating changed, call reviewService.updateTherapistRating in transaction
    - Format response with ISO timestamps
    - Return 200 with updated review
    - Handle errors (404 for review not found or wrong therapist, 400 for validation, 500 for database)
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 8.2, 8.8_
  
  - [ ] 5.4 Update DELETE /therapists/{therapistId}/profile/reviews/{reviewId} endpoint
    - Remove mock data logic
    - Instantiate ReviewService with Prisma client
    - Call reviewService.softDeleteReview
    - Call reviewService.updateTherapistRating in same transaction
    - Return 204 No Content
    - Handle errors (404 for review not found or wrong therapist, 500 for database)
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 8.3_
  
  - [ ] 5.5 Update GET /therapists/{therapistId}/profile endpoint
    - Remove hardcoded empty reviews array from response
    - Call reviewService.getReviewCount to get total count
    - Include review summary in response: reviewCount and rating (from TherapistProfile)
    - Do NOT include full list of reviews
    - _Requirements: 3.9, 8.5, 8.8, 10.7_

- [ ] 6. Checkpoint - Ensure all tests pass
  - Run Prisma migration on test database
  - Verify all handler endpoints work with database
  - Test pagination with various limit/offset values
  - Check error handling for all edge cases
  - Ensure rating updates work correctly
  - Ask the user if questions arise

- [ ] 7. Write unit tests for validation
  - [ ]* 6.1 Write unit tests for validateReviewCreateRequest
    - Test missing required fields
    - Test empty strings
    - Test string length limits (255 for name, 2000 for comment)
    - Test rating bounds (< 1, > 5, non-integer)
    - _Requirements: 6.1, 6.2, 6.3, 2.1_
  
  - [ ]* 6.2 Write unit tests for validateReviewUpdateRequest
    - Test optional field validation
    - Test string length limits
    - Test rating bounds
    - _Requirements: 6.1, 6.2, 6.3_
  
  - [ ]* 6.3 Write unit tests for calculateAverageRating
    - Test with no reviews (should return null)
    - Test with single review
    - Test with multiple reviews
    - Test rounding to one decimal place
    - Test exclusion of deleted reviews
    - _Requirements: 10.4, 10.5, 10.6_

- [ ] 8. Write property-based tests
  - [ ]* 7.1 Write property test for review persistence round-trip
    - **Property 1: Review Persistence Round-Trip**
    - Generate random valid review data
    - Create review in database
    - Retrieve review
    - Verify all fields match
    - **Validates: Requirements 2.2, 2.3, 2.4, 8.1**
  
  - [ ]* 7.2 Write property test for rating bounds validation
    - **Property 2: Rating Bounds Validation**
    - Generate random ratings outside [1, 5]
    - Attempt to create/update reviews
    - Verify all are rejected with validation error
    - **Validates: Requirements 1.4, 6.2**
  
  - [ ]* 7.3 Write property test for soft delete exclusion
    - **Property 3: Soft Delete Exclusion**
    - Generate random mix of deleted and non-deleted reviews
    - Retrieve reviews for therapist
    - Verify only non-deleted reviews returned
    - **Validates: Requirements 3.1, 3.2, 5.7, 8.4**
  
  - [ ]* 7.4 Write property test for rating recalculation
    - **Property 4: Rating Recalculation on Any Review Operation**
    - Generate random reviews for therapist
    - Perform random operations (create, update, delete)
    - Verify therapist rating always equals correct average
    - Verify null when no non-deleted reviews
    - **Validates: Requirements 10.1, 10.2, 10.3, 10.4, 10.5, 10.6**
  
  - [ ]* 7.5 Write property test for review ownership validation
    - **Property 5: Review Ownership Validation**
    - Generate random therapist/review combinations
    - Attempt updates/deletes with mismatched pairs
    - Verify all are rejected with 404
    - **Validates: Requirements 4.1, 4.6, 5.6**
  
  - [ ]* 7.6 Write property test for string length validation
    - **Property 6: String Length Validation**
    - Generate random strings exceeding limits (255, 2000)
    - Attempt to create/update reviews
    - Verify all are rejected with validation error
    - **Validates: Requirements 6.1, 6.3**
  
  - [ ]* 7.7 Write property test for timestamp consistency
    - **Property 7: Timestamp Consistency and Updates**
    - Generate random reviews
    - Perform update or soft delete
    - Verify updatedAt >= createdAt
    - Verify updatedAt changed from previous value
    - **Validates: Requirements 1.7, 4.3, 5.3**
  
  - [ ]* 7.8 Write property test for foreign key enforcement
    - **Property 8: Foreign Key Enforcement**
    - Generate random non-existent therapist IDs
    - Attempt to create reviews
    - Verify all fail with error
    - **Validates: Requirements 1.2, 2.5, 6.6**
  
  - [ ]* 7.9 Write property test for soft delete preservation
    - **Property 9: Soft Delete Preservation**
    - Generate random reviews
    - Soft delete them
    - Verify all fields unchanged except isDeleted and updatedAt
    - **Validates: Requirements 5.1, 5.2, 8.3**
  
  - [ ]* 7.10 Write property test for required fields validation
    - **Property 10: Required Fields Validation**
    - Generate requests missing various required fields
    - Attempt to create reviews
    - Verify all rejected with 400 validation error
    - **Validates: Requirements 2.1, 2.6**
  
  - [ ]* 7.11 Write property test for review response format
    - **Property 11: Review Response Format**
    - Generate random reviews
    - Create/update via API
    - Verify response contains all required fields in correct format
    - **Validates: Requirements 2.4, 3.3, 4.4, 8.7**
  
  - [ ]* 8.12 Write property test for review ordering
    - **Property 12: Review Ordering**
    - Generate random reviews with different timestamps
    - Retrieve reviews
    - Verify ordered by createdAt DESC
    - **Validates: Requirements 3.5**
  
  - [ ]* 8.13 Write property test for pagination correctness
    - **Property 16: Pagination Correctness**
    - Generate random number of reviews for therapist
    - Generate random valid limit and offset values
    - Retrieve paginated reviews
    - Verify returned count equals min(limit, total - offset)
    - Verify total count matches actual non-deleted reviews
    - Verify no duplicate reviews across pages
    - **Validates: Requirements 3.1, 3.2, 3.6, 3.7**

- [ ] 9. Write integration tests
  - [ ]* 8.1 Write integration test for full CRUD cycle
    - Create review → Read review → Update review → Delete review
    - Verify each operation succeeds
    - Verify data correctness at each step
    - _Requirements: 2.2, 3.1, 4.2, 5.1_
  
  - [ ]* 8.2 Write integration test for rating aggregation flow
    - Create multiple reviews for therapist
    - Verify rating calculated correctly
    - Update a review rating
    - Verify rating recalculated
    - Delete a review
    - Verify rating recalculated
    - Delete all reviews
    - Verify rating set to null
    - _Requirements: 10.1, 10.2, 10.3, 10.5_
  
  - [ ]* 8.3 Write integration test for error scenarios
    - Attempt to create review for non-existent therapist (404)
    - Attempt to update non-existent review (404)
    - Attempt to delete review with wrong therapist ID (404)
    - Attempt to create review with invalid data (400)
    - _Requirements: 2.5, 4.5, 5.5, 2.6_
  
  - [ ]* 9.4 Write integration test for cascade delete behavior
    - Create therapist with reviews
    - Delete therapist profile
    - Verify reviews are deleted (CASCADE)
    - Create user and reviews
    - Delete user
    - Verify reviews remain but reviewerId is null (SET NULL)
    - _Requirements: 7.4_
  
  - [ ]* 9.5 Write integration test for pagination edge cases
    - Test with offset > total (should return empty array)
    - Test with limit = 0 (should return empty array)
    - Test with very large limit (should cap at max 100)
    - Test pagination across multiple pages
    - Verify total count remains consistent across pages
    - _Requirements: 3.1, 3.2, 3.6, 3.7_

- [ ] 10. Final checkpoint - Ensure all tests pass
  - Run all unit tests
  - Run all property-based tests (minimum 100 iterations each)
  - Run all integration tests
  - Verify migration can be applied and rolled back
  - Test pagination endpoint with various parameters
  - Check code coverage (target 90% for new code)
  - Ask the user if questions arise

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation
- Property tests validate universal correctness properties with minimum 100 iterations
- Unit tests validate specific examples and edge cases
- Integration tests validate end-to-end flows with real database
- Use Prisma transactions for operations that modify both Review and TherapistProfile
- Maintain backward compatibility with existing API response formats
