# Design Document: Review System Implementation

## Overview

This design document describes the implementation of a persistent review system with PostgreSQL backend using Prisma ORM. The system will replace the current mock review functionality with full database persistence, including CRUD operations, soft deletes, and automatic rating aggregation.

The implementation involves:
- Adding a Review model to the Prisma schema with proper relationships
- Creating a database migration to add the reviews table
- Updating existing Lambda handlers to use Prisma for review operations
- Implementing automatic rating calculation and updates
- Maintaining backward compatibility with existing API contracts

## Architecture

### System Components

```
┌─────────────────────────────────────────────────────────────┐
│                     API Gateway                              │
└─────────────────────┬───────────────────────────────────────┘
                      │
                      ▼
┌─────────────────────────────────────────────────────────────┐
│              Therapist Profile Handler                       │
│  - Review CRUD endpoints                                     │
│  - Validation logic                                          │
│  - Rating aggregation                                        │
└─────────────────────┬───────────────────────────────────────┘
                      │
                      ▼
┌─────────────────────────────────────────────────────────────┐
│                  Prisma Client                               │
│  - ORM abstraction                                           │
│  - Type-safe queries                                         │
└─────────────────────┬───────────────────────────────────────┘
                      │
                      ▼
┌─────────────────────────────────────────────────────────────┐
│              PostgreSQL Database                             │
│  - Review table                                              │
│  - TherapistProfile table                                    │
│  - User table                                                │
└─────────────────────────────────────────────────────────────┘
```

### Data Flow

1. **Review Creation Flow**:
   - Client sends POST request with review data
   - Handler validates request
   - Prisma creates review record
   - Handler calculates new average rating
   - Prisma updates TherapistProfile.rating
   - Handler returns created review

2. **Review Update Flow**:
   - Client sends PUT request with updated data
   - Handler validates request and review ownership
   - Prisma updates review record
   - Handler recalculates average rating (if rating changed)
   - Prisma updates TherapistProfile.rating
   - Handler returns updated review

3. **Review Deletion Flow**:
   - Client sends DELETE request
   - Handler validates review ownership
   - Prisma soft deletes review (sets isDeleted = true)
   - Handler recalculates average rating
   - Prisma updates TherapistProfile.rating
   - Handler returns 204 No Content

4. **Review List Retrieval Flow**:
   - Client requests GET /therapists/{therapistId}/profile/reviews with pagination params
   - Prisma fetches paginated reviews (where isDeleted = false)
   - Prisma counts total non-deleted reviews
   - Handler formats response with pagination metadata
   - Handler returns paginated reviews with total count

5. **Profile Retrieval Flow**:
   - Client requests therapist profile
   - Prisma fetches profile with review summary (count, average rating)
   - Handler formats response
   - Handler returns profile with review summary (NOT full review list)

## Components and Interfaces

### Prisma Schema

```prisma
model Review {
  id                String    @id @default(uuid())
  therapistId       Int
  reviewerId        Int?      // Optional: may be null for anonymous reviews
  reviewerName      String    @db.VarChar(255)
  reviewerImagePath String?
  rating            Int       // 1-5
  comment           String    @db.VarChar(2000)
  isDeleted         Boolean   @default(false)
  createdAt         DateTime  @default(now())
  updatedAt         DateTime  @updatedAt
  
  // Relations
  therapist         TherapistProfile @relation(fields: [therapistId], references: [userId], onDelete: Cascade)
  reviewer          User?            @relation(fields: [reviewerId], references: [id], onDelete: SetNull)
  
  @@index([therapistId])
  @@index([reviewerId])
  @@index([isDeleted])
  @@index([therapistId, isDeleted])
}

// Update to TherapistProfile model
model TherapistProfile {
  // ... existing fields ...
  reviews           Review[]
}

// Update to User model
model User {
  // ... existing fields ...
  reviewsWritten    Review[]
}
```

### TypeScript Interfaces

```typescript
// Review entity (matches Prisma model)
interface Review {
  id: string;
  therapistId: number;
  reviewerId: number | null;
  reviewerName: string;
  reviewerImagePath: string | null;
  rating: number;
  comment: string;
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

// API request/response types
interface ReviewCreateRequest {
  reviewerName: string;
  reviewerImagePath?: string;
  rating: number;
  comment: string;
}

interface ReviewUpdateRequest {
  reviewerName?: string;
  reviewerImagePath?: string;
  rating?: number;
  comment?: string;
}

interface ReviewResponse {
  reviewId: string;
  reviewerName: string;
  reviewerImagePath: string | null;
  rating: number;
  comment: string;
  timeAgo: string;  // Computed field for backward compatibility
  createdAt: string; // ISO format
}
```

### Service Layer

```typescript
interface PaginationParams {
  limit: number;
  offset: number;
}

interface PaginatedReviews {
  reviews: Review[];
  total: number;
  limit: number;
  offset: number;
}

class ReviewService {
  constructor(private prisma: PrismaClient) {}
  
  async createReview(
    therapistId: number,
    data: ReviewCreateRequest
  ): Promise<Review>
  
  async updateReview(
    reviewId: string,
    therapistId: number,
    data: ReviewUpdateRequest
  ): Promise<Review>
  
  async softDeleteReview(
    reviewId: string,
    therapistId: number
  ): Promise<void>
  
  async getReviewsByTherapist(
    therapistId: number,
    pagination: PaginationParams
  ): Promise<PaginatedReviews>
  
  async getReviewCount(
    therapistId: number
  ): Promise<number>
  
  async calculateAverageRating(
    therapistId: number
  ): Promise<number | null>
  
  async updateTherapistRating(
    therapistId: number
  ): Promise<void>
}
```

## Data Models

### Review Table Schema

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PRIMARY KEY, DEFAULT uuid_generate_v4() | Unique review identifier |
| therapist_id | INTEGER | NOT NULL, FOREIGN KEY → therapist_profile(user_id) | Therapist being reviewed |
| reviewer_id | INTEGER | NULLABLE, FOREIGN KEY → user(id) | User who wrote the review |
| reviewer_name | VARCHAR(255) | NOT NULL | Name of the reviewer |
| reviewer_image_path | TEXT | NULLABLE | Profile image URL |
| rating | INTEGER | NOT NULL, CHECK (rating >= 1 AND rating <= 5) | Rating value 1-5 |
| comment | VARCHAR(2000) | NOT NULL | Review text |
| is_deleted | BOOLEAN | NOT NULL, DEFAULT false | Soft delete flag |
| created_at | TIMESTAMP | NOT NULL, DEFAULT now() | Creation timestamp |
| updated_at | TIMESTAMP | NOT NULL, DEFAULT now() | Last update timestamp |

### Indexes

- `idx_review_therapist_id` on `therapist_id` - for fetching reviews by therapist
- `idx_review_reviewer_id` on `reviewer_id` - for fetching reviews by reviewer
- `idx_review_is_deleted` on `is_deleted` - for filtering deleted reviews
- `idx_review_therapist_deleted` on `(therapist_id, is_deleted)` - composite index for common query pattern

### Foreign Key Constraints

- `therapist_id` → `therapist_profile(user_id)` with `ON DELETE CASCADE`
  - When a therapist profile is deleted, all their reviews are deleted
- `reviewer_id` → `user(id)` with `ON DELETE SET NULL`
  - When a user is deleted, their reviews remain but reviewer_id becomes null

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system—essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Review Persistence Round-Trip

*For any* valid review data (reviewerName, rating, comment) and existing therapist ID, creating a review should result in a database record that can be retrieved with all the same field values.

**Validates: Requirements 2.2, 2.3, 2.4, 8.1**

### Property 2: Rating Bounds Validation

*For any* review creation or update request, if the rating is outside the range [1, 5], the operation should be rejected with a validation error.

**Validates: Requirements 1.4, 6.2**

### Property 3: Soft Delete Exclusion

*For any* therapist ID, retrieving reviews should return only reviews where isDeleted is false, regardless of how many deleted reviews exist in the database.

**Validates: Requirements 3.3, 5.7, 8.4**

### Property 4: Rating Recalculation on Any Review Operation

*For any* therapist, after any review operation (create, update with rating change, or soft delete), the therapist's rating field should equal the average of all non-deleted review ratings rounded to one decimal place, or null if no non-deleted reviews exist.

**Validates: Requirements 10.1, 10.2, 10.3, 10.4, 10.5, 10.6**

### Property 5: Review Ownership Validation

*For any* review update or delete operation, if the reviewId does not belong to the specified therapistId, the operation should fail with a 404 error.

**Validates: Requirements 4.1, 4.6, 5.6**

### Property 6: String Length Validation

*For any* review creation or update, if reviewerName exceeds 255 characters or comment exceeds 2000 characters, the operation should be rejected with a validation error.

**Validates: Requirements 6.1, 6.3**

### Property 7: Timestamp Consistency and Updates

*For any* review modification operation (update or soft delete), the updatedAt timestamp should be greater than or equal to the createdAt timestamp and should change from its previous value.

**Validates: Requirements 1.7, 4.3, 5.3**

### Property 8: Foreign Key Enforcement

*For any* review creation attempt with a non-existent therapistId, the operation should fail with a validation or database error.

**Validates: Requirements 1.2, 2.5, 6.6**

### Property 9: Soft Delete Preservation

*For any* review, when soft deleted, all original review data (rating, comment, reviewerName, reviewerImagePath, etc.) should remain unchanged except for the isDeleted flag (set to true) and updatedAt timestamp.

**Validates: Requirements 5.1, 5.2, 8.3**

### Property 10: Required Fields Validation

*For any* review creation request, if any required field (reviewerName, rating, or comment) is missing or empty, the operation should be rejected with a 400 validation error.

**Validates: Requirements 2.1, 2.6**

### Property 11: Review Response Format

*For any* successfully created or updated review, the API response should include all required fields: reviewId, reviewerName, reviewerImagePath, rating, comment, and createdAt in ISO format.

**Validates: Requirements 2.4, 3.3, 4.4, 8.7**

### Property 12: Review Ordering

*For any* therapist with multiple reviews, when reviews are retrieved, they should be ordered by createdAt in descending order (newest first).

**Validates: Requirements 3.5**

### Property 16: Pagination Correctness

*For any* valid limit and offset values, retrieving reviews should return exactly min(limit, total - offset) reviews, and the total count should match the actual number of non-deleted reviews in the database.

**Validates: Requirements 3.1, 3.2, 3.6, 3.7**

### Property 13: UUID Generation Uniqueness

*For any* set of created reviews, all review IDs should be unique valid UUIDs.

**Validates: Requirements 2.3**

### Property 14: Default isDeleted Value

*For any* newly created review, the isDeleted field should be set to false by default.

**Validates: Requirements 1.5**

### Property 15: CreatedAt Timestamp Population

*For any* newly created review, the createdAt field should be automatically populated with a valid timestamp.

**Validates: Requirements 1.6**

## Error Handling

### Error Categories

1. **Validation Errors (400)**
   - Invalid rating (not 1-5)
   - Missing required fields
   - String length violations
   - Invalid data types

2. **Not Found Errors (404)**
   - Therapist profile not found
   - Review not found
   - Review doesn't belong to specified therapist

3. **Database Errors (500)**
   - Connection failures
   - Query execution failures
   - Transaction failures
   - Foreign key constraint violations

### Error Response Format

```typescript
interface ErrorResponse {
  error: string;
  message: string;
  requestId: string;
  timestamp: string;
  details?: ValidationError[];
}

interface ValidationError {
  field: string;
  message: string;
  value?: any;
}
```

### Error Handling Strategy

1. **Validation Layer**: Catch validation errors before database operations
2. **Database Layer**: Wrap Prisma operations in try-catch blocks
3. **Logging**: Log all errors with full context (therapistId, reviewId, operation)
4. **User-Facing Messages**: Return generic messages for internal errors, specific messages for validation errors
5. **Monitoring**: Use PerformanceMonitor to track error rates

### Transaction Handling

For operations that modify both Review and TherapistProfile (rating updates), use Prisma transactions:

```typescript
await prisma.$transaction(async (tx) => {
  // Create/update/delete review
  const review = await tx.review.create({ ... });
  
  // Recalculate and update rating
  const avgRating = await calculateAverageRating(tx, therapistId);
  await tx.therapistProfile.update({
    where: { userId: therapistId },
    data: { rating: avgRating }
  });
});
```

## Testing Strategy

### Unit Tests

Unit tests will focus on specific functions and edge cases:

1. **Validation Functions**
   - Test rating bounds (1-5)
   - Test string length limits
   - Test required field validation
   - Test data type validation

2. **Rating Calculation**
   - Test average calculation with various review counts
   - Test rounding to one decimal place
   - Test null rating when no reviews exist
   - Test exclusion of deleted reviews

3. **Time Formatting**
   - Test ISO timestamp conversion
   - Test timeAgo calculation for backward compatibility

### Property-Based Tests

Property-based tests will verify universal properties across randomized inputs using a TypeScript property testing library (fast-check):

1. **Property 1: Review Creation Persistence**
   - Generate random valid review data
   - Create review in database
   - Retrieve and verify all fields match

2. **Property 2: Rating Bounds Validation**
   - Generate random ratings outside [1, 5]
   - Verify all are rejected

3. **Property 3: Soft Delete Exclusion**
   - Generate random mix of deleted and non-deleted reviews
   - Verify retrieval only returns non-deleted

4. **Property 4-7: Rating Recalculation**
   - Generate random review sets
   - Perform create/update/delete operations
   - Verify rating always equals correct average

5. **Property 8: Review Ownership Validation**
   - Generate random therapist/review combinations
   - Verify mismatched pairs are rejected

6. **Property 9: String Length Validation**
   - Generate random strings of various lengths
   - Verify strings exceeding limits are rejected

7. **Property 10: Timestamp Consistency**
   - Perform random update operations
   - Verify updatedAt >= createdAt always holds

8. **Property 11: Foreign Key Enforcement**
   - Generate random non-existent therapist IDs
   - Verify all create attempts fail

9. **Property 12: Soft Delete Preservation**
   - Generate random reviews
   - Soft delete and verify data unchanged

### Integration Tests

Integration tests will verify end-to-end functionality with a test database:

1. **Full CRUD Cycle**
   - Create review → Read review → Update review → Delete review
   - Verify each operation succeeds and data is correct

2. **Rating Aggregation Flow**
   - Create multiple reviews for a therapist
   - Verify rating is calculated correctly
   - Update a review rating
   - Verify rating is recalculated
   - Delete a review
   - Verify rating is recalculated

3. **Error Scenarios**
   - Attempt to create review for non-existent therapist
   - Attempt to update non-existent review
   - Attempt to delete review with wrong therapist ID

4. **Concurrent Operations**
   - Simulate multiple reviews being created simultaneously
   - Verify all are persisted correctly
   - Verify rating calculation is consistent

### Test Configuration

- **Property tests**: Minimum 100 iterations per test
- **Test database**: Use separate PostgreSQL instance or in-memory database
- **Test data cleanup**: Reset database between test suites
- **Mocking**: Mock external dependencies (API Gateway events, logger)
- **Coverage target**: 90% code coverage for new code

### Test Tags

Each property-based test will include a comment tag:

```typescript
// Feature: review-system-implementation, Property 1: Review Creation Persistence
test('review creation persists all fields correctly', async () => {
  // Property-based test implementation
});
```
