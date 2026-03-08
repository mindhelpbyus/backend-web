# Requirements Document: Daily Mood API

## Introduction

This document specifies the requirements for implementing daily mood tracking API endpoints in the backend system. The daily mood feature allows users to quickly log their emotional state throughout the day, independent of journal entries. This enables mood analytics, trend tracking, and wellness monitoring.

## Glossary

- **Daily_Mood_System**: The backend system component responsible for managing daily mood entries
- **User**: A client who can log and track their daily moods
- **Daily_Mood**: A mood entry containing userId, mood string, and timestamp
- **Mood_String**: A free-form string representing emotional state (e.g., "Happy", "Anxious", "Calm")
- **Prisma_Schema**: The database schema definition file
- **Service_Layer**: Business logic layer abstracting database operations
- **Lambda_Handler**: AWS Lambda function processing HTTP requests
- **Local_Runner**: Express-based local development server

## Requirements

### Requirement 1: Database Schema for Daily Mood

**User Story:** As a developer, I want to define the daily mood database schema, so that mood data can be stored and queried efficiently.

#### Acceptance Criteria

1. THE Prisma_Schema SHALL define a DailyMood model with fields: id, userId, mood, createdAt, updatedAt
2. THE DailyMood model SHALL establish a foreign key relationship to User model via userId
3. THE Prisma_Schema SHALL define indexes on userId, createdAt, and mood fields for query performance
4. THE Prisma_Schema SHALL enforce cascade deletion when a User is deleted to remove associated mood entries
5. THE mood field SHALL be a String type to allow flexible mood values

### Requirement 2: Daily Mood Service Layer

**User Story:** As a developer, I want a service layer for daily mood operations, so that business logic is separated from Lambda handlers.

#### Acceptance Criteria

1. THE Daily_Mood_System SHALL provide a DailyMoodService class that accepts a PrismaClient instance
2. THE DailyMoodService SHALL provide a createMood method that accepts userId and mood
3. THE DailyMoodService SHALL provide a getMoods method that accepts userId and optional filters (startDate, endDate, mood)
4. THE DailyMoodService SHALL provide an updateMood method that accepts moodId and mood
5. THE DailyMoodService SHALL provide a deleteMood method that accepts moodId
6. WHEN getMoods is called, THE DailyMoodService SHALL return moods ordered by createdAt descending
7. THE DailyMoodService SHALL validate userId and mood are provided before creating entries

### Requirement 3: Create Daily Mood Endpoint

**User Story:** As a user, I want to log my mood via API, so that I can track my emotional state.

#### Acceptance Criteria

1. WHEN a POST request is sent to /moods, THE Lambda_Handler SHALL create a new mood entry
2. THE Lambda_Handler SHALL validate that userId and mood are provided in the request body
3. WHEN required fields are missing, THE Lambda_Handler SHALL return HTTP 400 with error message
4. WHEN mood creation succeeds, THE Lambda_Handler SHALL return HTTP 201 with the created mood entry
5. WHEN mood creation fails, THE Lambda_Handler SHALL return HTTP 500 with error details
6. THE Lambda_Handler SHALL include CORS headers in all responses

### Requirement 4: List Daily Moods Endpoint

**User Story:** As a user, I want to retrieve my mood history via API, so that I can review my emotional patterns.

#### Acceptance Criteria

1. WHEN a GET request is sent to /moods, THE Lambda_Handler SHALL return mood entries for the requesting user
2. THE Lambda_Handler SHALL accept optional query parameters: userId, startDate, endDate, mood
3. WHEN no moods exist, THE Lambda_Handler SHALL return HTTP 200 with empty array
4. WHEN moods exist, THE Lambda_Handler SHALL return HTTP 200 with array of moods ordered by createdAt descending
5. THE Lambda_Handler SHALL include CORS headers in all responses

### Requirement 5: Update Daily Mood Endpoint

**User Story:** As a user, I want to update my mood entries via API, so that I can correct mistakes.

#### Acceptance Criteria

1. WHEN a PUT request is sent to /moods/{moodId}, THE Lambda_Handler SHALL update the specified mood
2. THE Lambda_Handler SHALL accept mood field in request body
3. WHEN the mood does not exist, THE Lambda_Handler SHALL return HTTP 404 with error message
4. WHEN update succeeds, THE Lambda_Handler SHALL return HTTP 200 with updated mood entry
5. WHEN update fails, THE Lambda_Handler SHALL return HTTP 500 with error details
6. THE Lambda_Handler SHALL include CORS headers in all responses

### Requirement 6: Delete Daily Mood Endpoint

**User Story:** As a user, I want to delete mood entries via API, so that I can remove incorrect entries.

#### Acceptance Criteria

1. WHEN a DELETE request is sent to /moods/{moodId}, THE Lambda_Handler SHALL delete the specified mood
2. WHEN the mood does not exist, THE Lambda_Handler SHALL return HTTP 404 with error message
3. WHEN deletion succeeds, THE Lambda_Handler SHALL return HTTP 200 with success message
4. WHEN deletion fails, THE Lambda_Handler SHALL return HTTP 500 with error details
5. THE Lambda_Handler SHALL include CORS headers in all responses

### Requirement 7: Local Development Configuration

**User Story:** As a developer, I want daily mood endpoints configured in the local lambda runner, so that I can test the API locally.

#### Acceptance Criteria

1. THE local-lambda-runner.js SHALL include daily mood lambda in lambdaFunctionMap
2. THE local-lambda-runner.js SHALL define routes for all 4 mood endpoints
3. THE local runner SHALL route requests to mood lambda handler in src/lambdas/daily-mood/dist/
4. THE local runner SHALL support CORS for all mood API routes
5. THE mood endpoints SHALL be accessible at http://localhost:3000/moods/*

### Requirement 8: Error Handling and Validation

**User Story:** As a developer, I want consistent error handling, so that API consumers receive clear error messages.

#### Acceptance Criteria

1. WHEN a database error occurs, THE Lambda_Handler SHALL log the error details and return HTTP 500
2. WHEN validation fails, THE Lambda_Handler SHALL return HTTP 400 with specific validation error messages
3. WHEN a resource is not found, THE Lambda_Handler SHALL return HTTP 404 with descriptive message
4. THE Lambda_Handler SHALL disconnect Prisma client in finally block to prevent connection leaks
5. THE Lambda_Handler SHALL include error type and message in all error responses

### Requirement 9: Authentication and Authorization

**User Story:** As a system administrator, I want mood endpoints secured, so that only authenticated users can access their own data.

#### Acceptance Criteria

1. THE Lambda_Handler SHALL extract userId from authenticated request context
2. WHEN userId is not present in request context, THE Lambda_Handler SHALL return HTTP 401 with authentication error
3. WHEN a user attempts to access another user's moods, THE Lambda_Handler SHALL return HTTP 403 with authorization error
4. THE Lambda_Handler SHALL verify userId matches the authenticated user for all operations
5. THE Lambda_Handler SHALL validate userId is a valid integer before database queries
