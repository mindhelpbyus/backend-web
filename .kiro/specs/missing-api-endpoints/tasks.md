# Tasks: Missing API Endpoints

## 1. Database Schema Updates

### 1.1 Create Prisma schema for new models
- [ ] Add Questionnaire, QuestionnaireSection, Question models
- [ ] Add QuestionnaireResponse model
- [ ] Add NotificationPreference and NotificationSetting models
- [ ] Add OnboardingStep and OnboardingProgress models
- [ ] Add VideoSession, VideoParticipant, VideoQuality models
- [ ] Add UserAction model
- [ ] Add User relations for all new models
- [ ] Add Appointment relation for VideoSession

### 1.2 Create and test database migration
- [ ] Generate Prisma migration files
- [ ] Review migration SQL for correctness
- [ ] Test migration on local database
- [ ] Verify indexes are created
- [ ] Test rollback migration

## 2. Questionnaires API Implementation

### 2.1 Create Lambda function structure
- [ ] Create `src/lambdas/questionnaires/` directory
- [ ] Set up handler.ts with Lambda entry point
- [ ] Create routes.ts with Express router
- [ ] Set up TypeScript configuration
- [ ] Create package.json with dependencies

### 2.2 Implement questionnaire management
- [ ] Create questionnaire.service.ts with CRUD operations
- [ ] Create questionnaire.controller.ts with route handlers
- [ ] Implement GET /questionnaires endpoint
- [ ] Implement POST /questionnaires endpoint
- [ ] Implement GET /questionnaires/{id} endpoint
- [ ] Implement PUT /questionnaires/{id} endpoint
- [ ] Implement DELETE /questionnaires/{id} endpoint (soft delete)

### 2.3 Implement response management
- [ ] Create response.service.ts with CRUD operations
- [ ] Create response.controller.ts with route handlers
- [ ] Implement GET /questionnaires/responses endpoint
- [ ] Implement POST /questionnaires/responses endpoint
- [ ] Implement GET /questionnaires/responses/{id} endpoint
- [ ] Implement PUT /questionnaires/responses/{id} endpoint
- [ ] Implement GET /questionnaires/responses/user/{userId} endpoint

### 2.4 Add validation and error handling
- [ ] Create questionnaire.validator.ts with Joi schemas
- [ ] Create response.validator.ts with Joi schemas
- [ ] Add input validation middleware
- [ ] Add error handling middleware
- [ ] Add authentication middleware

### 2.5 Write tests
- [ ] Write unit tests for questionnaire service
- [ ] Write unit tests for response service
- [ ] Write integration tests for all endpoints
- [ ] Test pagination
- [ ] Test error scenarios

## 3. Notification Preferences API Implementation

### 3.1 Create Lambda function structure
- [ ] Create `src/lambdas/notification-preferences/` directory
- [ ] Set up handler.ts with Lambda entry point
- [ ] Create routes.ts with Express router
- [ ] Set up TypeScript configuration
- [ ] Create package.json with dependencies

### 3.2 Implement preferences management
- [ ] Create preferences.service.ts with CRUD operations
- [ ] Create preferences.controller.ts with route handlers
- [ ] Implement GET /users/{userId}/notification-preferences endpoint
- [ ] Implement PUT /users/{userId}/notification-preferences endpoint
- [ ] Add default preferences creation on user signup

### 3.3 Implement settings management
- [ ] Create settings.service.ts with CRUD operations
- [ ] Create settings.controller.ts with route handlers
- [ ] Implement GET /users/{userId}/notification-settings endpoint
- [ ] Implement PUT /users/{userId}/notification-settings endpoint
- [ ] Support device-specific settings

### 3.4 Add validation and error handling
- [ ] Create validation schemas
- [ ] Add input validation middleware
- [ ] Add authorization checks (user can only modify own preferences)
- [ ] Add error handling middleware

### 3.5 Write tests
- [ ] Write unit tests for preferences service
- [ ] Write unit tests for settings service
- [ ] Write integration tests for all endpoints
- [ ] Test authorization logic

## 4. Onboarding API Implementation

### 4.1 Create Lambda function structure
- [ ] Create `src/lambdas/onboarding/` directory
- [ ] Set up handler.ts with Lambda entry point
- [ ] Create routes.ts with Express router
- [ ] Set up TypeScript configuration
- [ ] Create package.json with dependencies

### 4.2 Implement steps management
- [ ] Create steps.service.ts with read operations
- [ ] Create steps.controller.ts with route handlers
- [ ] Implement GET /onboarding/steps endpoint
- [ ] Seed default onboarding steps in database

### 4.3 Implement progress tracking
- [ ] Create progress.service.ts with CRUD operations
- [ ] Create progress.controller.ts with route handlers
- [ ] Implement GET /users/{userId}/onboarding/progress endpoint
- [ ] Implement PUT /users/{userId}/onboarding/progress endpoint
- [ ] Implement POST /users/{userId}/onboarding/complete endpoint

### 4.4 Add validation and error handling
- [ ] Create validation schemas
- [ ] Add input validation middleware
- [ ] Add authorization checks
- [ ] Add error handling middleware

### 4.5 Write tests
- [ ] Write unit tests for steps service
- [ ] Write unit tests for progress service
- [ ] Write integration tests for all endpoints
- [ ] Test progress tracking logic

## 5. Video Conference API Implementation

### 5.1 Create Lambda function structure
- [ ] Create `src/lambdas/video-conference/` directory
- [ ] Set up handler.ts with Lambda entry point
- [ ] Create routes.ts with Express router
- [ ] Set up TypeScript configuration
- [ ] Create package.json with dependencies

### 5.2 Implement session management
- [ ] Create session.service.ts with CRUD operations
- [ ] Create session.controller.ts with route handlers
- [ ] Create room-generator.ts utility for unique room IDs
- [ ] Implement POST /video/sessions endpoint
- [ ] Implement GET /video/sessions/{id} endpoint
- [ ] Implement PUT /video/sessions/{id} endpoint

### 5.3 Implement participant management
- [ ] Create participant.service.ts with CRUD operations
- [ ] Create participant.controller.ts with route handlers
- [ ] Implement POST /video/sessions/{id}/join endpoint
- [ ] Implement POST /video/sessions/{id}/leave endpoint
- [ ] Implement PUT /video/sessions/{id}/participants/{participantId} endpoint

### 5.4 Implement quality tracking
- [ ] Create quality.service.ts with CRUD operations
- [ ] Create quality.controller.ts with route handlers
- [ ] Implement GET /video/sessions/{id}/quality endpoint
- [ ] Implement PUT /video/sessions/{id}/quality endpoint

### 5.5 Add validation and error handling
- [ ] Create validation schemas
- [ ] Add input validation middleware
- [ ] Add authorization checks
- [ ] Add error handling middleware

### 5.6 Write tests
- [ ] Write unit tests for session service
- [ ] Write unit tests for participant service
- [ ] Write unit tests for quality service
- [ ] Write integration tests for all endpoints
- [ ] Test concurrent participant operations

## 6. User Action Tracking API Implementation

### 6.1 Create Lambda function structure
- [ ] Create `src/lambdas/user-action-tracking/` directory
- [ ] Set up handler.ts with Lambda entry point
- [ ] Create routes.ts with Express router
- [ ] Set up TypeScript configuration
- [ ] Create package.json with dependencies

### 6.2 Implement action logging
- [ ] Create action.service.ts with logging operations
- [ ] Create action.controller.ts with route handlers
- [ ] Implement POST /analytics/actions endpoint
- [ ] Implement POST /analytics/actions/batch endpoint
- [ ] Create batch-processor.ts utility

### 6.3 Implement action querying
- [ ] Implement GET /analytics/actions endpoint with filters
- [ ] Implement GET /analytics/actions/user/{userId} endpoint
- [ ] Add pagination support
- [ ] Add date range filtering

### 6.4 Implement analytics
- [ ] Create analytics.service.ts with aggregation logic
- [ ] Implement GET /analytics/actions/summary endpoint
- [ ] Add action count by type
- [ ] Add action count by screen
- [ ] Add time-based aggregations

### 6.5 Add validation and error handling
- [ ] Create validation schemas
- [ ] Add input validation middleware
- [ ] Add rate limiting for batch operations
- [ ] Add error handling middleware

### 6.6 Write tests
- [ ] Write unit tests for action service
- [ ] Write unit tests for analytics service
- [ ] Write integration tests for all endpoints
- [ ] Test batch processing
- [ ] Test analytics aggregations

## 7. CDK Infrastructure Updates

### 7.1 Update API Stack
- [ ] Add questionnaires Lambda function definition
- [ ] Add notification-preferences Lambda function definition
- [ ] Add onboarding Lambda function definition
- [ ] Add video-conference Lambda function definition
- [ ] Add user-action-tracking Lambda function definition

### 7.2 Add API Gateway routes
- [ ] Add questionnaires routes to httpApi
- [ ] Add notification-preferences routes to httpApi
- [ ] Add onboarding routes to httpApi
- [ ] Add video-conference routes to httpApi
- [ ] Add user-action-tracking routes to httpApi

### 7.3 Deploy infrastructure
- [ ] Run CDK diff to review changes
- [ ] Deploy to dev environment
- [ ] Verify Lambda functions are created
- [ ] Verify API routes are configured
- [ ] Test endpoints with curl/Postman

## 8. Shared Utilities

### 8.1 Create authentication middleware
- [ ] Create auth.middleware.ts
- [ ] Implement JWT verification
- [ ] Extract user context from token
- [ ] Add role-based authorization helper

### 8.2 Create error handling utilities
- [ ] Create error-handler.ts with ApiError class
- [ ] Create standard error response format
- [ ] Add error logging to CloudWatch
- [ ] Add error sanitization for production

### 8.3 Create validation utilities
- [ ] Create validator.ts with Joi integration
- [ ] Create common validation schemas
- [ ] Add validation error formatting

### 8.4 Create pagination utilities
- [ ] Create pagination.ts helper
- [ ] Add pagination response format
- [ ] Add pagination query param parsing

## 9. Documentation

### 9.1 API documentation
- [ ] Create OpenAPI/Swagger spec for questionnaires API
- [ ] Create OpenAPI/Swagger spec for notification-preferences API
- [ ] Create OpenAPI/Swagger spec for onboarding API
- [ ] Create OpenAPI/Swagger spec for video-conference API
- [ ] Create OpenAPI/Swagger spec for user-action-tracking API

### 9.2 Developer documentation
- [ ] Document local development setup
- [ ] Document testing procedures
- [ ] Document deployment process
- [ ] Document troubleshooting guide

### 9.3 Integration guide
- [ ] Document authentication flow
- [ ] Document error handling
- [ ] Document pagination usage
- [ ] Provide code examples for each endpoint

## 10. Testing and Validation

### 10.1 End-to-end testing
- [ ] Test questionnaire creation and response flow
- [ ] Test notification preferences update flow
- [ ] Test onboarding progress tracking
- [ ] Test video session lifecycle
- [ ] Test action logging and querying

### 10.2 Performance testing
- [ ] Load test each API endpoint
- [ ] Verify response times meet targets
- [ ] Test database query performance
- [ ] Test concurrent request handling

### 10.3 Security testing
- [ ] Test authentication on all protected endpoints
- [ ] Test authorization rules
- [ ] Test input validation
- [ ] Test SQL injection prevention (Prisma handles this)

## 11. Production Deployment

### 11.1 Pre-deployment checklist
- [ ] All tests passing
- [ ] Code review completed
- [ ] Documentation updated
- [ ] Migration scripts reviewed
- [ ] Rollback plan documented

### 11.2 Deployment execution
- [ ] Apply database migrations to production
- [ ] Deploy Lambda functions
- [ ] Deploy CDK infrastructure updates
- [ ] Verify all endpoints are accessible
- [ ] Run smoke tests

### 11.3 Post-deployment monitoring
- [ ] Monitor CloudWatch logs for errors
- [ ] Monitor API Gateway metrics
- [ ] Monitor database performance
- [ ] Verify no regressions in existing APIs
- [ ] Monitor for 48 hours

