# Requirements: Missing API Endpoints

## Overview
Implement missing backend API endpoints to support all therapist app features. Based on the API endpoint analysis, we need to create 5 new API services to complete the backend infrastructure.

## Business Requirements

### BR-1: Questionnaires API
**Priority:** HIGH  
**Description:** Support intake questionnaires and assessments for client onboarding.

**Acceptance Criteria:**
- Create and manage questionnaires with sections and questions
- Support multiple question types (text, multiple choice, checkbox, scale, date)
- Clients can submit questionnaire responses
- Save and resume incomplete questionnaires
- Query responses by user, questionnaire, or date range
- Validate required questions

### BR-2: Notification Preferences API
**Priority:** MEDIUM  
**Description:** Manage user notification preferences and settings.

**Acceptance Criteria:**
- Users can configure notification preferences by type
- Support multiple notification channels (push, email, SMS)
- Set reminder times and mute days
- Manage device-level settings (sound, vibration, badge)
- Query and update preferences per user

### BR-3: Onboarding API
**Priority:** MEDIUM  
**Description:** Track user onboarding progress and steps.

**Acceptance Criteria:**
- Define onboarding steps and flow
- Track user progress through onboarding
- Mark steps as complete
- Resume incomplete onboarding
- Query onboarding status by user

### BR-4: Video Conference API
**Priority:** HIGH  
**Description:** Manage video therapy sessions and participants.

**Acceptance Criteria:**
- Create video sessions for appointments
- Generate unique room URLs and IDs
- Manage participants (join, leave, audio/video controls)
- Track session status (waiting, active, ended)
- Monitor video quality metrics
- Support session recording

### BR-5: User Action Tracking API
**Priority:** MEDIUM  
**Description:** Log and analyze user actions for analytics and debugging.

**Acceptance Criteria:**
- Log user actions (button clicks, navigation, form submissions)
- Support batch action logging for performance
- Query action history by user, date range, and action type
- Generate action summaries and statistics
- Support real-time action streaming for monitoring

## Technical Requirements

### TR-1: API Architecture
**Priority:** HIGH  
**Description:** Follow existing backend architecture patterns.

**Acceptance Criteria:**
- Lambda functions per service (one per API domain)
- Prisma ORM for database operations
- TypeScript with strict type checking
- HTTP API Gateway integration
- CORS configuration
- Error handling middleware

### TR-2: Database Integration
**Priority:** HIGH  
**Description:** Use existing Prisma schema and RDS PostgreSQL database.

**Acceptance Criteria:**
- Extend Prisma schema with new models
- Create database migrations
- Maintain referential integrity
- Use transactions for multi-step operations
- Index frequently queried fields

### TR-3: Authentication & Authorization
**Priority:** HIGH  
**Description:** Integrate with existing Cognito authentication.

**Acceptance Criteria:**
- Validate JWT tokens
- Extract user ID from Cognito claims
- Enforce role-based access (therapist vs client)
- Protect sensitive endpoints

### TR-4: Performance
**Priority:** MEDIUM  
**Description:** Ensure API performance meets targets.

**Acceptance Criteria:**
- Response time < 500ms for simple queries
- Response time < 2s for complex aggregations
- Support pagination for list endpoints
- Implement caching where appropriate
- Optimize database queries

### TR-5: Error Handling
**Priority:** HIGH  
**Description:** Consistent error handling across all APIs.

**Acceptance Criteria:**
- Standard error response format
- Appropriate HTTP status codes
- Detailed error messages in development
- Sanitized errors in production
- Error logging to CloudWatch

## API Endpoint Requirements

### Questionnaires API Endpoints
- GET /questionnaires - List questionnaires
- POST /questionnaires - Create questionnaire
- GET /questionnaires/{questionnaireId} - Get questionnaire
- PUT /questionnaires/{questionnaireId} - Update questionnaire
- DELETE /questionnaires/{questionnaireId} - Delete questionnaire
- GET /questionnaires/responses - List responses
- POST /questionnaires/responses - Submit response
- GET /questionnaires/responses/{responseId} - Get response
- PUT /questionnaires/responses/{responseId} - Update response
- GET /questionnaires/responses/user/{userId} - Get user responses

### Notification Preferences API Endpoints
- GET /users/{userId}/notification-preferences - Get preferences
- PUT /users/{userId}/notification-preferences - Update preferences
- GET /users/{userId}/notification-settings - Get settings
- PUT /users/{userId}/notification-settings - Update settings

### Onboarding API Endpoints
- GET /onboarding/steps - Get onboarding steps
- GET /users/{userId}/onboarding/progress - Get progress
- PUT /users/{userId}/onboarding/progress - Update progress
- POST /users/{userId}/onboarding/complete - Complete onboarding

### Video Conference API Endpoints
- POST /video/sessions - Create video session
- GET /video/sessions/{sessionId} - Get session
- PUT /video/sessions/{sessionId} - Update session
- POST /video/sessions/{sessionId}/join - Join session
- POST /video/sessions/{sessionId}/leave - Leave session
- PUT /video/sessions/{sessionId}/participants/{participantId} - Update participant
- GET /video/sessions/{sessionId}/quality - Get quality
- PUT /video/sessions/{sessionId}/quality - Update quality

### User Action Tracking API Endpoints
- POST /analytics/actions - Log action
- POST /analytics/actions/batch - Batch log actions
- GET /analytics/actions - Get action history
- GET /analytics/actions/user/{userId} - Get user actions
- GET /analytics/actions/summary - Get action summary

## Success Criteria

1. All 5 missing API services implemented
2. Database schema extended with new models
3. All endpoints tested and documented
4. Integration with existing authentication
5. Error handling consistent with existing APIs
6. Performance targets met
7. CDK infrastructure updated
8. API documentation generated

## Out of Scope

- Frontend integration (covered in separate spec)
- Real-time WebSocket connections
- File upload/download for attachments
- Video streaming infrastructure (use third-party SDK)
- Advanced analytics dashboards
