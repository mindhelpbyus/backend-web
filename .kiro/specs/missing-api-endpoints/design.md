# Design: Missing API Endpoints

## Overview
This document outlines the technical design for implementing 5 missing backend API endpoints: Questionnaires, Notification Preferences, Onboarding, Video Conference, and User Action Tracking. The design follows existing backend architecture patterns using AWS Lambda, Prisma ORM, PostgreSQL, and CDK infrastructure.

## Architecture Overview

### Technology Stack
- **Runtime:** Node.js 18.x
- **Language:** TypeScript (strict mode)
- **ORM:** Prisma
- **Database:** PostgreSQL (RDS)
- **API Gateway:** AWS HTTP API Gateway
- **Authentication:** AWS Cognito JWT
- **Infrastructure:** AWS CDK

### Design Principles
1. Follow existing Lambda function patterns (one function per service)
2. Use Prisma for all database operations
3. Implement consistent error handling and logging
4. Support pagination for list endpoints
5. Validate JWT tokens and extract user context
6. Use transactions for multi-step operations

## Database Schema Design

### 1. Questionnaires Schema

```prisma
// Questionnaire definition
model Questionnaire {
  id          Int      @id @default(autoincrement())
  title       String
  description String?
  type        String   // 'intake', 'assessment', 'feedback', 'custom'
  isActive    Boolean  @default(true)
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  sections  QuestionnaireSection[]
  responses QuestionnaireResponse[]

  @@index([type])
  @@index([isActive])
}

// Questionnaire section (groups questions)
model QuestionnaireSection {
  id              Int    @id @default(autoincrement())
  questionnaireId Int
  title           String
  description     String?
  order           Int    @default(0)

  questionnaire Questionnaire @relation(fields: [questionnaireId], references: [id], onDelete: Cascade)
  questions     Question[]

  @@index([questionnaireId])
  @@index([order])
}

// Individual question
model Question {
  id          Int     @id @default(autoincrement())
  sectionId   Int
  questionText String
  questionType String  // 'text', 'multiple_choice', 'checkbox', 'scale', 'date'
  options     String[] @default([]) // For multiple_choice/checkbox
  isRequired  Boolean @default(false)
  order       Int     @default(0)
  metadata    Json?   // Additional config (min/max for scale, etc.)

  section Question
naireSection @relation(fields: [sectionId], references: [id], onDelete: Cascade)

  @@index([sectionId])
  @@index([order])
}

// User's response to a questionnaire
model QuestionnaireResponse {
  id              Int      @id @default(autoincrement())
  questionnaireId Int
  userId          Int
  answers         Json     // Map of questionId -> answer
  isComplete      Boolean  @default(false)
  completedAt     DateTime?
  createdAt       DateTime @default(now())
  updatedAt       DateTime @updatedAt

  questionnaire Questionnaire @relation(fields: [questionnaireId], references: [id])
  user          User          @relation(fields: [userId], references: [id])

  @@index([questionnaireId])
  @@index([userId])
  @@index([isComplete])
}
```

### 2. Notification Preferences Schema

```prisma
// User notification preferences
model NotificationPreference {
  id                    Int      @id @default(autoincrement())
  userId                Int      @unique
  appointmentReminders  Boolean  @default(true)
  appointmentChanges    Boolean  @default(true)
  messageNotifications  Boolean  @default(true)
  journalReminders      Boolean  @default(true)
  moodCheckReminders    Boolean  @default(true)
  marketingEmails       Boolean  @default(false)
  reminderTime          String?  // HH:MM format
  muteDays              String[] @default([]) // ['monday', 'sunday']
  createdAt             DateTime @default(now())
  updatedAt             DateTime @updatedAt

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId])
}

// Device-specific notification settings
model NotificationSetting {
  id              Int      @id @default(autoincrement())
  userId          Int
  deviceId        String   // Unique device identifier
  pushEnabled     Boolean  @default(true)
  emailEnabled    Boolean  @default(true)
  smsEnabled      Boolean  @default(false)
  soundEnabled    Boolean  @default(true)
  vibrationEnabled Boolean @default(true)
  badgeEnabled    Boolean  @default(true)
  createdAt       DateTime @default(now())
  updatedAt       DateTime @updatedAt

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([userId, deviceId])
  @@index([userId])
}
```

### 3. Onboarding Schema

```prisma
// Onboarding step definition
model OnboardingStep {
  id          Int     @id @default(autoincrement())
  stepKey     String  @unique // 'profile_setup', 'preferences', 'questionnaire', etc.
  title       String
  description String?
  order       Int     @default(0)
  isRequired  Boolean @default(true)
  isActive    Boolean @default(true)

  @@index([order])
  @@index([isActive])
}

// User onboarding progress
model OnboardingProgress {
  id            Int      @id @default(autoincrement())
  userId        Int
  stepKey       String
  isCompleted   Boolean  @default(false)
  completedAt   DateTime?
  metadata      Json?    // Additional step-specific data
  createdAt     DateTime @default(now())
  updatedAt     DateTime @updatedAt

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([userId, stepKey])
  @@index([userId])
  @@index([isCompleted])
}
```

### 4. Video Conference Schema

```prisma
// Video session for appointments
model VideoSession {
  id            Int      @id @default(autoincrement())
  appointmentId Int      @unique
  roomId        String   @unique
  roomUrl       String
  status        String   @default("waiting") // 'waiting', 'active', 'ended'
  startedAt     DateTime?
  endedAt       DateTime?
  recordingUrl  String?
  createdAt     DateTime @default(now())
  updatedAt     DateTime @updatedAt

  appointment  Appointment        @relation(fields: [appointmentId], references: [id], onDelete: Cascade)
  participants VideoParticipant[]
  quality      VideoQuality?

  @@index([appointmentId])
  @@index([status])
}

// Video session participant
model VideoParticipant {
  id             Int      @id @default(autoincrement())
  sessionId      Int
  userId         Int
  joinedAt       DateTime @default(now())
  leftAt         DateTime?
  audioEnabled   Boolean  @default(true)
  videoEnabled   Boolean  @default(true)
  screenSharing  Boolean  @default(false)
  connectionQuality String? // 'excellent', 'good', 'fair', 'poor'

  session VideoSession @relation(fields: [sessionId], references: [id], onDelete: Cascade)
  user    User         @relation(fields: [userId], references: [id])

  @@index([sessionId])
  @@index([userId])
}

// Video quality metrics
model VideoQuality {
  id              Int      @id @default(autoincrement())
  sessionId       Int      @unique
  avgBitrate      Int?     // kbps
  avgFrameRate    Int?     // fps
  packetLoss      Float?   // percentage
  jitter          Int?     // ms
  latency         Int?     // ms
  resolution      String?  // '1920x1080', '1280x720', etc.
  createdAt       DateTime @default(now())
  updatedAt       DateTime @updatedAt

  session VideoSession @relation(fields: [sessionId], references: [id], onDelete: Cascade)

  @@index([sessionId])
}
```

### 5. User Action Tracking Schema

```prisma
// User action log
model UserAction {
  id          Int      @id @default(autoincrement())
  userId      Int?     // Optional for anonymous actions
  actionType  String   // 'button_click', 'navigation', 'form_submit', 'search', 'filter'
  actionName  String   // Specific action identifier
  screenName  String?  // Screen/page where action occurred
  metadata    Json?    // Additional context
  timestamp   DateTime @default(now())

  user User? @relation(fields: [userId], references: [id])

  @@index([userId])
  @@index([actionType])
  @@index([timestamp])
  @@index([screenName])
}
```

### Schema Migration Notes
- Add User relations for new models (QuestionnaireResponse, NotificationPreference, NotificationSetting, OnboardingProgress, VideoParticipant, UserAction)
- Add Appointment relation for VideoSession
- Create indexes for frequently queried fields
- Use cascading deletes where appropriate

## API Service Design

### 1. Questionnaires API

**Lambda Function:** `questionnaires`
**Base Path:** `/questionnaires`

#### Endpoints

**GET /questionnaires**
- List all active questionnaires
- Query params: `type`, `page`, `limit`
- Response: Paginated list of questionnaires with sections

**POST /questionnaires**
- Create new questionnaire
- Auth: Admin only
- Body: `{ title, description, type, sections[] }`
- Response: Created questionnaire

**GET /questionnaires/{questionnaireId}**
- Get questionnaire details with all sections and questions
- Response: Full questionnaire structure

**PUT /questionnaires/{questionnaireId}**
- Update questionnaire
- Auth: Admin only
- Body: Partial questionnaire data
- Response: Updated questionnaire

**DELETE /questionnaires/{questionnaireId}**
- Soft delete (set isActive = false)
- Auth: Admin only
- Response: Success message

**GET /questionnaires/responses**
- List user's questionnaire responses
- Query params: `userId`, `questionnaireId`, `isComplete`, `page`, `limit`
- Response: Paginated list of responses

**POST /questionnaires/responses**
- Submit or save questionnaire response
- Body: `{ questionnaireId, answers, isComplete }`
- Response: Created/updated response

**GET /questionnaires/responses/{responseId}**
- Get specific response details
- Response: Response with answers

**PUT /questionnaires/responses/{responseId}**
- Update response (save progress)
- Body: `{ answers, isComplete }`
- Response: Updated response

**GET /questionnaires/responses/user/{userId}**
- Get all responses for a user
- Query params: `page`, `limit`
- Response: Paginated list of user responses

#### Service Structure
```typescript
// src/lambdas/questionnaires/
├── handler.ts              // Lambda entry point
├── routes.ts               // Route definitions
├── controllers/
│   ├── questionnaire.controller.ts
│   └── response.controller.ts
├── services/
│   ├── questionnaire.service.ts
│   └── response.service.ts
├── validators/
│   ├── questionnaire.validator.ts
│   └── response.validator.ts
└── types/
    └── questionnaire.types.ts
```

### 2. Notification Preferences API

**Lambda Function:** `notification-preferences`
**Base Path:** `/users/{userId}/notification-preferences` and `/users/{userId}/notification-settings`

#### Endpoints

**GET /users/{userId}/notification-preferences**
- Get user notification preferences
- Auth: User must match userId or be admin
- Response: NotificationPreference object

**PUT /users/{userId}/notification-preferences**
- Update notification preferences
- Auth: User must match userId
- Body: Partial preference data
- Response: Updated preferences

**GET /users/{userId}/notification-settings**
- Get device-specific notification settings
- Query params: `deviceId`
- Response: List of notification settings or specific device settings

**PUT /users/{userId}/notification-settings**
- Update device notification settings
- Body: `{ deviceId, pushEnabled, emailEnabled, ... }`
- Response: Updated settings

#### Service Structure
```typescript
// src/lambdas/notification-preferences/
├── handler.ts
├── routes.ts
├── controllers/
│   ├── preferences.controller.ts
│   └── settings.controller.ts
├── services/
│   ├── preferences.service.ts
│   └── settings.service.ts
└── types/
    └── notification.types.ts
```

### 3. Onboarding API

**Lambda Function:** `onboarding`
**Base Path:** `/onboarding` and `/users/{userId}/onboarding`

#### Endpoints

**GET /onboarding/steps**
- Get all onboarding steps
- Response: List of onboarding steps ordered by sequence

**GET /users/{userId}/onboarding/progress**
- Get user's onboarding progress
- Auth: User must match userId or be admin
- Response: List of completed and pending steps

**PUT /users/{userId}/onboarding/progress**
- Update progress for a specific step
- Auth: User must match userId
- Body: `{ stepKey, isCompleted, metadata }`
- Response: Updated progress

**POST /users/{userId}/onboarding/complete**
- Mark entire onboarding as complete
- Auth: User must match userId
- Response: Success message with completion status

#### Service Structure
```typescript
// src/lambdas/onboarding/
├── handler.ts
├── routes.ts
├── controllers/
│   ├── steps.controller.ts
│   └── progress.controller.ts
├── services/
│   ├── steps.service.ts
│   └── progress.service.ts
└── types/
    └── onboarding.types.ts
```

### 4. Video Conference API

**Lambda Function:** `video-conference`
**Base Path:** `/video/sessions`

#### Endpoints

**POST /video/sessions**
- Create video session for appointment
- Body: `{ appointmentId }`
- Response: VideoSession with roomId and roomUrl

**GET /video/sessions/{sessionId}**
- Get video session details
- Response: VideoSession with participants

**PUT /video/sessions/{sessionId}**
- Update session status
- Body: `{ status, startedAt, endedAt, recordingUrl }`
- Response: Updated session

**POST /video/sessions/{sessionId}/join**
- Join video session
- Body: `{ userId }`
- Response: VideoParticipant record

**POST /video/sessions/{sessionId}/leave**
- Leave video session
- Body: `{ userId }`
- Response: Updated participant with leftAt timestamp

**PUT /video/sessions/{sessionId}/participants/{participantId}**
- Update participant settings
- Body: `{ audioEnabled, videoEnabled, screenSharing }`
- Response: Updated participant

**GET /video/sessions/{sessionId}/quality**
- Get video quality metrics
- Response: VideoQuality object

**PUT /video/sessions/{sessionId}/quality**
- Update quality metrics
- Body: Quality metric data
- Response: Updated quality metrics

#### Service Structure
```typescript
// src/lambdas/video-conference/
├── handler.ts
├── routes.ts
├── controllers/
│   ├── session.controller.ts
│   ├── participant.controller.ts
│   └── quality.controller.ts
├── services/
│   ├── session.service.ts
│   ├── participant.service.ts
│   └── quality.service.ts
├── utils/
│   └── room-generator.ts  // Generate unique room IDs/URLs
└── types/
    └── video.types.ts
```

### 5. User Action Tracking API

**Lambda Function:** `user-action-tracking`
**Base Path:** `/analytics/actions`

#### Endpoints

**POST /analytics/actions**
- Log single user action
- Body: `{ actionType, actionName, screenName, metadata }`
- Response: Created action log

**POST /analytics/actions/batch**
- Batch log multiple actions
- Body: `{ actions: [] }`
- Response: Success with count of logged actions

**GET /analytics/actions**
- Get action history
- Query params: `userId`, `actionType`, `screenName`, `startDate`, `endDate`, `page`, `limit`
- Response: Paginated list of actions

**GET /analytics/actions/user/{userId}**
- Get user-specific action history
- Query params: `actionType`, `startDate`, `endDate`, `page`, `limit`
- Response: Paginated list of user actions

**GET /analytics/actions/summary**
- Get action summary/statistics
- Query params: `userId`, `actionType`, `startDate`, `endDate`
- Response: Aggregated statistics (counts by type, screen, etc.)

#### Service Structure
```typescript
// src/lambdas/user-action-tracking/
├── handler.ts
├── routes.ts
├── controllers/
│   └── action.controller.ts
├── services/
│   ├── action.service.ts
│   └── analytics.service.ts
├── utils/
│   └── batch-processor.ts
└── types/
    └── action.types.ts
```

## Common Patterns

### 1. Authentication Middleware
```typescript
// src/shared/middleware/auth.middleware.ts
export const authenticateUser = async (event: APIGatewayProxyEvent) => {
  const token = event.headers.Authorization?.replace('Bearer ', '');
  if (!token) throw new UnauthorizedError('No token provided');
  
  const decoded = await verifyJWT(token);
  return {
    userId: decoded.sub,
    email: decoded.email,
    role: decoded['custom:role']
  };
};
```

### 2. Error Handling
```typescript
// src/shared/utils/error-handler.ts
export class ApiError extends Error {
  constructor(
    public statusCode: number,
    public message: string,
    public details?: any
  ) {
    super(message);
  }
}

export const errorHandler = (error: any) => {
  if (error instanceof ApiError) {
    return {
      statusCode: error.statusCode,
      body: JSON.stringify({
        error: error.message,
        details: error.details
      })
    };
  }
  
  // Log unexpected errors
  console.error('Unexpected error:', error);
  
  return {
    statusCode: 500,
    body: JSON.stringify({ error: 'Internal server error' })
  };
};
```

### 3. Pagination Helper
```typescript
// src/shared/utils/pagination.ts
export const paginate = <T>(
  items: T[],
  page: number = 1,
  limit: number = 20
) => {
  const offset = (page - 1) * limit;
  const paginatedItems = items.slice(offset, offset + limit);
  
  return {
    data: paginatedItems,
    pagination: {
      page,
      limit,
      total: items.length,
      totalPages: Math.ceil(items.length / limit)
    }
  };
};
```

### 4. Validation Helper
```typescript
// src/shared/utils/validator.ts
import Joi from 'joi';

export const validate = <T>(schema: Joi.Schema, data: any): T => {
  const { error, value } = schema.validate(data, { abortEarly: false });
  if (error) {
    throw new ApiError(400, 'Validation error', error.details);
  }
  return value;
};
```

## CDK Infrastructure Updates

### API Stack Changes
```typescript
// infrastructure/lib/api-stack.ts

// Add new Lambda functions
this.questionnairesFunction = this.createLambdaFunction(
  'QuestionnairesFunction', 'questionnaires', environment, config,
  { ...commonEnvironment, SERVICE_NAME: 'questionnaires' },
  vpcConfig, prismaLayer,
);

this.notificationPreferencesFunction = this.createLambdaFunction(
  'NotificationPreferencesFunction', 'notification-preferences', environment, config,
  { ...commonEnvironment, SERVICE_NAME: 'notification-preferences' },
  vpcConfig, prismaLayer,
);

this.onboardingFunction = this.createLambdaFunction(
  'OnboardingFunction', 'onboarding', environment, config,
  { ...commonEnvironment, SERVICE_NAME: 'onboarding' },
  vpcConfig, prismaLayer,
);

this.videoConferenceFunction = this.createLambdaFunction(
  'VideoConferenceFunction', 'video-conference', environment, config,
  { ...commonEnvironment, SERVICE_NAME: 'video-conference' },
  vpcConfig, prismaLayer,
);

this.userActionTrackingFunction = this.createLambdaFunction(
  'UserActionTrackingFunction', 'user-action-tracking', environment, config,
  { ...commonEnvironment, SERVICE_NAME: 'user-action-tracking' },
  vpcConfig, prismaLayer,
);

// Add routes in addHttpApiRoutes() method
// (See detailed route definitions in API Service Design section)
```

## Testing Strategy

### Unit Tests
- Test service layer logic independently
- Mock Prisma client
- Test validation schemas
- Test utility functions

### Integration Tests
- Test Lambda handlers with mock events
- Test database operations with test database
- Test authentication middleware
- Test error handling

### API Tests
- Test all endpoints with various inputs
- Test authentication and authorization
- Test pagination
- Test error responses

## Performance Considerations

### Database Optimization
- Add indexes on frequently queried fields
- Use `select` to limit returned fields
- Implement connection pooling
- Use transactions for multi-step operations

### Caching Strategy
- Cache questionnaire definitions (rarely change)
- Cache onboarding steps (static data)
- Use short TTL for user-specific data

### Batch Operations
- Support batch action logging to reduce API calls
- Implement queue for async processing if needed

## Security Considerations

### Authentication
- Validate JWT tokens on all protected endpoints
- Extract user context from Cognito claims
- Implement role-based access control

### Authorization
- Users can only access their own data (except admins)
- Therapists can access client data they're assigned to
- Admins have full access

### Data Protection
- Sanitize user inputs
- Use parameterized queries (Prisma handles this)
- Encrypt sensitive data at rest
- Use HTTPS for all API calls

### Rate Limiting
- Implement rate limiting on action tracking endpoints
- Limit batch sizes for bulk operations

## Monitoring and Logging

### CloudWatch Logs
- Log all API requests with request ID
- Log errors with stack traces
- Log performance metrics (response time, DB query time)

### Metrics
- Track API endpoint usage
- Monitor error rates
- Track response times
- Monitor database connection pool

### Alarms
- High error rate alarm
- Slow response time alarm
- Database connection issues

## Deployment Strategy

### Phase 1: Database Migration
1. Create Prisma migration files
2. Review migration SQL
3. Apply migration to dev environment
4. Test with sample data
5. Apply to production

### Phase 2: Lambda Deployment
1. Build and test each Lambda locally
2. Deploy to dev environment
3. Run integration tests
4. Deploy to staging
5. Run smoke tests
6. Deploy to production

### Phase 3: API Gateway Updates
1. Update CDK stack with new routes
2. Deploy infrastructure changes
3. Verify routes in API Gateway console
4. Test endpoints with Postman/curl

### Phase 4: Monitoring
1. Set up CloudWatch dashboards
2. Configure alarms
3. Monitor for 24-48 hours
4. Address any issues

## Rollback Plan

### Database Rollback
- Keep migration rollback scripts ready
- Test rollback in dev environment first
- Document data migration steps

### Lambda Rollback
- Use Lambda versioning
- Keep previous version available
- Quick rollback via CDK stack update

### API Gateway Rollback
- Revert CDK stack to previous version
- Remove new routes
- Redeploy previous configuration

## Success Metrics

### Technical Metrics
- API response time < 500ms (p95)
- Error rate < 1%
- Database query time < 200ms (p95)
- 99.9% uptime

### Business Metrics
- Questionnaire completion rate
- User onboarding completion rate
- Video session success rate
- Action tracking coverage

## Future Enhancements

### Questionnaires
- Conditional logic (skip questions based on answers)
- Question branching
- File upload support
- Multi-language support

### Video Conference
- Recording management
- Screen sharing support
- Breakout rooms
- Virtual backgrounds

### Analytics
- Real-time dashboards
- Advanced analytics queries
- Export functionality
- Custom reports

## Dependencies

### External Libraries
- `@prisma/client` - Database ORM
- `jsonwebtoken` - JWT verification
- `joi` - Input validation
- `uuid` - Generate unique IDs

### AWS Services
- Lambda - Compute
- RDS PostgreSQL - Database
- API Gateway - HTTP API
- Cognito - Authentication
- CloudWatch - Logging and monitoring
- Secrets Manager - Credentials storage

## Documentation Requirements

### API Documentation
- OpenAPI/Swagger specification
- Request/response examples
- Authentication guide
- Error code reference

### Developer Documentation
- Setup instructions
- Local development guide
- Testing guide
- Deployment guide

### User Documentation
- API usage examples
- Integration guide
- Best practices
- FAQ

