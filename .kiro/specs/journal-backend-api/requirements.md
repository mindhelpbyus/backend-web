# Requirements Document

## Introduction

This document specifies the requirements for implementing journal API endpoints in the backend system. The journal feature allows clients to create, manage, and retrieve personal journal entries with mood tracking and tagging capabilities. The implementation includes database schema additions, service layer logic, Lambda handlers, and API Gateway route configurations.

## Glossary

- **Journal_System**: The backend system component responsible for managing journal entries, moods, and tags
- **Client**: A user with role 'client' who can create and manage journal entries
- **Journal_Entry**: A personal journal record containing text content, mood, timestamp, and optional tags
- **Mood**: An emotional state associated with a journal entry (e.g., happy, sad, anxious, calm)
- **Tag**: A label or category applied to journal entries for organization and filtering
- **Prisma_Schema**: The database schema definition file that defines data models and relationships
- **Service_Layer**: The business logic layer that abstracts database operations from Lambda handlers
- **Lambda_Handler**: An AWS Lambda function that processes HTTP requests and returns responses
- **API_Gateway**: AWS service that routes HTTP requests to appropriate Lambda functions
- **SAM_Template**: AWS Serverless Application Model configuration file defining infrastructure

## Requirements

### Requirement 1: Database Schema for Journal Entries

**User Story:** As a developer, I want to define the journal database schema, so that journal data can be stored and queried efficiently.

#### Acceptance Criteria

1. THE Prisma_Schema SHALL define a JournalEntry model with fields: id, userId, content, mood, tags (string array), createdAt, updatedAt
2. THE Prisma_Schema SHALL define a Mood model with fields: id, name, emoji, color
3. THE JournalEntry model SHALL establish a foreign key relationship to User model via userId
4. THE Prisma_Schema SHALL define appropriate indexes on userId, createdAt, and mood fields for query performance
5. THE Prisma_Schema SHALL enforce cascade deletion when a User is deleted to remove associated journal entries
6. THE tags field SHALL be a String array with default value of empty array

### Requirement 2: Journal Service Layer

**User Story:** As a developer, I want a service layer for journal operations, so that business logic is separated from Lambda handlers.

#### Acceptance Criteria

1. THE Journal_System SHALL provide a JournalService class that accepts a PrismaClient instance
2. THE JournalService SHALL provide a createEntry method that accepts userId, content, mood, and tags (string array)
3. THE JournalService SHALL provide a getEntries method that accepts userId and optional filters (startDate, endDate, mood, tags)
4. THE JournalService SHALL provide a getEntryById method that accepts entryId and returns the entry
5. THE JournalService SHALL provide an updateEntry method that accepts entryId, content, mood, and tags (string array)
6. THE JournalService SHALL provide a deleteEntry method that accepts entryId
7. THE JournalService SHALL provide a getUserTags method that accepts userId and returns unique tag strings from all user entries
8. WHEN getEntries is called, THE JournalService SHALL return entries ordered by createdAt descending
9. WHEN createEntry is called with tags, THE JournalService SHALL store them in the tags array field
### Requirement 3: Create Journal Entry Endpoint

**User Story:** As a client, I want to create journal entries via API, so that I can record my thoughts and feelings.

#### Acceptance Criteria

1. WHEN a POST request is sent to /journal/entries, THE Lambda_Handler SHALL create a new journal entry
2. THE Lambda_Handler SHALL validate that userId, content, and mood are provided in the request body
3. THE Lambda_Handler SHALL accept optional tags array (strings) in the request body
4. WHEN required fields are missing, THE Lambda_Handler SHALL return HTTP 400 with error message
5. WHEN entry creation succeeds, THE Lambda_Handler SHALL return HTTP 201 with the created entry
6. WHEN entry creation fails, THE Lambda_Handler SHALL return HTTP 500 with error details
7. THE Lambda_Handler SHALL include CORS headers in all responses

### Requirement 4: List Journal Entries Endpoint

**User Story:** As a client, I want to retrieve my journal entries via API, so that I can review my past entries.

#### Acceptance Criteria

1. WHEN a GET request is sent to /journal/entries, THE Lambda_Handler SHALL return journal entries for the requesting user
2. THE Lambda_Handler SHALL accept optional query parameters: userId, startDate, endDate, mood, tags (comma-separated)
3. THE Lambda_Handler SHALL return entries with tags array included
4. WHEN no entries exist, THE Lambda_Handler SHALL return HTTP 200 with empty array
5. WHEN entries exist, THE Lambda_Handler SHALL return HTTP 200 with array of entries ordered by createdAt descending
6. THE Lambda_Handler SHALL include CORS headers in all responses

### Requirement 5: Get Single Journal Entry Endpoint

**User Story:** As a client, I want to retrieve a specific journal entry by ID, so that I can view its full details.

#### Acceptance Criteria

1. WHEN a GET request is sent to /journal/entries/{entryId}, THE Lambda_Handler SHALL return the specified entry
2. THE Lambda_Handler SHALL include tags array in the response
3. WHEN the entry does not exist, THE Lambda_Handler SHALL return HTTP 404 with error message
4. WHEN the entry exists, THE Lambda_Handler SHALL return HTTP 200 with the entry data
5. THE Lambda_Handler SHALL include CORS headers in all responses

### Requirement 6: Update Journal Entry Endpoint

**User Story:** As a client, I want to update my journal entries via API, so that I can edit or correct my entries.

#### Acceptance Criteria

1. WHEN a PUT request is sent to /journal/entries/{entryId}, THE Lambda_Handler SHALL update the specified entry
2. THE Lambda_Handler SHALL accept optional fields in request body: content, mood, tagIds
3. WHEN tagIds are provided, THE Lambda_Handler SHALL replace existing tag associations
4. WHEN the entry does not exist, THE Lambda_Handler SHALL return HTTP 404 with error message
5. WHEN update succeeds, THE Lambda_Handler SHALL return HTTP 200 with updated entry including tags
1. WHEN a PUT request is sent to /journal/entries/{entryId}, THE Lambda_Handler SHALL update the specified entry
2. THE Lambda_Handler SHALL accept optional fields in request body: content, mood, tags (string array)
3. WHEN tags are provided, THE Lambda_Handler SHALL replace the entire tags array
4. WHEN the entry does not exist, THE Lambda_Handler SHALL return HTTP 404 with error message
5. WHEN update succeeds, THE Lambda_Handler SHALL return HTTP 200 with updated entry
6. WHEN update fails, THE Lambda_Handler SHALL return HTTP 500 with error details
7. THE Lambda_Handler SHALL include CORS headers in all responses

### Requirement 7: Delete Journal Entry Endpoint

**User Story:** As a client, I want to delete journal entries via API, so that I can remove entries I no longer want.

#### Acceptance Criteria

1. WHEN a DELETE request is sent to /journal/entries/{entryId}, THE Lambda_Handler SHALL delete the specified entry
2. WHEN the entry does not exist, THE Lambda_Handler SHALL return HTTP 404 with error message
3. WHEN deletion succeeds, THE Lambda_Handler SHALL return HTTP 200 with success message
4. WHEN deletion fails, THE Lambda_Handler SHALL return HTTP 500 with error details
5. THE Lambda_Handler SHALL include CORS headers in all responses

### Requirement 8: Get User Tags Endpoint

**User Story:** As a client, I want to retrieve my unique tags via API, so that I can see available tags for organizing entries.

#### Acceptance Criteria

1. WHEN a GET request is sent to /journal/tags, THE Lambda_Handler SHALL return unique tags for the requesting user
2. THE Lambda_Handler SHALL accept userId as a query parameter
3. THE Lambda_Handler SHALL extract unique tag strings from all user journal entries
4. WHEN no tags exist, THE Lambda_Handler SHALL return HTTP 200 with empty array
5. WHEN tags exist, THE Lambda_Handler SHALL return HTTP 200 with array of unique tag strings sorted alphabetically
6. THE Lambda_Handler SHALL include CORS headers in all responses

### Requirement 9: Local Development Configuration

**User Story:** As a developer, I want journal endpoints configured in the local lambda runner, so that I can test the journal API locally.

#### Acceptance Criteria

1. THE local-lambda-runner.js SHALL include journal lambda in lambdaFunctionMap
2. THE local-lambda-runner.js SHALL define routes for all 10 journal endpoints
3. THE local runner SHALL route requests to journal lambda handler in src/lambdas/journal/dist/
4. THE local runner SHALL support CORS for all journal API routes
5. THE local runner SHALL use DATABASE_URL environment variable for database connection
6. THE journal endpoints SHALL be accessible at http://localhost:3000/journal/*

### Requirement 10: Error Handling and Validation

**User Story:** As a developer, I want consistent error handling, so that API consumers receive clear error messages.

#### Acceptance Criteria

1. WHEN a database error occurs, THE Lambda_Handler SHALL log the error details and return HTTP 500
2. WHEN validation fails, THE Lambda_Handler SHALL return HTTP 400 with specific validation error messages
3. WHEN a resource is not found, THE Lambda_Handler SHALL return HTTP 404 with descriptive message
4. THE Lambda_Handler SHALL disconnect Prisma client in finally block to prevent connection leaks
5. THE Lambda_Handler SHALL include error type and message in all error responses
6. THE Lambda_Handler SHALL sanitize error messages to avoid exposing sensitive information in production

### Requirement 11: Authentication and Authorization

**User Story:** As a system administrator, I want journal endpoints secured, so that only authenticated clients can access their own data.

#### Acceptance Criteria

1. THE Lambda_Handler SHALL extract userId from authenticated request context
2. WHEN userId is not present in request context, THE Lambda_Handler SHALL return HTTP 401 with authentication error
3. WHEN a user attempts to access another user's journal entries, THE Lambda_Handler SHALL return HTTP 403 with authorization error
4. THE Lambda_Handler SHALL verify userId matches the authenticated user for all operations
5. THE Lambda_Handler SHALL validate userId is a valid integer before database queries

### Requirement 12: Mood Data Seeding

**User Story:** As a developer, I want predefined mood options available, so that clients have consistent mood choices.

#### Acceptance Criteria

1. THE Journal_System SHALL provide a database seed script for Mood table
2. THE seed script SHALL populate moods: Happy, Sad, Anxious, Calm, Angry, Excited, Tired, Grateful
3. THE seed script SHALL assign appropriate emoji and color values to each mood
4. THE seed script SHALL be idempotent to allow safe re-execution
5. THE seed script SHALL be documented in the project README or migration guide
