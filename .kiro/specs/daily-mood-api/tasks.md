# Tasks Document: Daily Mood API

## Task 1: Update Prisma Schema
**Status**: pending  
**Requirements**: R1  
**Description**: Add DailyMood model to Prisma schema

### Subtasks
1.1. Add DailyMood model with fields: id, userId, mood, createdAt, updatedAt  
1.2. Add dailyMoods relation to User model  
1.3. Add indexes: DailyMood(userId, createdAt, mood)  
1.4. Configure cascade deletion for User -> DailyMood  

## Task 2: Generate Prisma Client
**Status**: pending  
**Requirements**: R1  
**Description**: Generate updated Prisma client with DailyMood model

### Subtasks
2.1. Run `npx prisma generate` to update Prisma client  
2.2. Verify generated types include DailyMood  

## Task 3: Create Database Migration
**Status**: pending  
**Requirements**: R1  
**Description**: Create and apply database migration for daily mood schema

### Subtasks
3.1. Run `npx prisma migrate dev --name add_daily_mood` to create migration  
3.2. Verify migration SQL creates DailyMood table with indexes  
3.3. Apply migration to local database  

## Task 4: Implement DailyMoodService Class
**Status**: pending  
**Requirements**: R2  
**Description**: Create service layer for daily mood business logic

### Subtasks
4.1. Create `src/lib/daily-mood-service.ts` file  
4.2. Define TypeScript interfaces: CreateMoodInput, GetMoodsFilters  
4.3. Implement DailyMoodService constructor accepting PrismaClient  
4.4. Implement createMood method (userId, mood)  
4.5. Implement getMoods method with filtering (userId, startDate, endDate, mood)  
4.6. Implement updateMood method (moodId, mood)  
4.7. Implement deleteMood method (moodId)  

## Task 5: Create Lambda Directory Structure
**Status**: pending  
**Requirements**: R7  
**Description**: Set up daily mood lambda directory and configuration files

### Subtasks
5.1. Create `src/lambdas/daily-mood/` directory  
5.2. Create `src/lambdas/daily-mood/src/` subdirectory  
5.3. Create `src/lambdas/daily-mood/dist/` subdirectory  
5.4. Copy package.json from appointments lambda and update name/description  
5.5. Copy tsconfig.json from appointments lambda  
5.6. Copy webpack.config.js from appointments lambda  

## Task 6: Implement Lambda Handler Structure
**Status**: pending  
**Requirements**: R3-R6  
**Description**: Create Lambda handler with routing logic

### Subtasks
6.1. Create `src/lambdas/daily-mood/src/handler.ts` file  
6.2. Import APIGatewayProxyEventV2, APIGatewayProxyResultV2 types  
6.3. Import PrismaClient and DailyMoodService  
6.4. Initialize prisma and moodService instances  
6.5. Implement handler function with path and method extraction  
6.6. Add try-catch-finally block with prisma disconnect  

## Task 7: Implement Mood Endpoints
**Status**: pending  
**Requirements**: R3-R6  
**Description**: Implement Lambda routes for mood operations

### Subtasks
7.1. Implement POST /moods route (create mood)  
7.2. Implement GET /moods route (list moods with filters)  
7.3. Implement PUT /moods/{moodId} route (update mood)  
7.4. Implement DELETE /moods/{moodId} route (delete mood)  

## Task 8: Implement Error Handling
**Status**: pending  
**Requirements**: R8  
**Description**: Add comprehensive error handling to Lambda handler

### Subtasks
8.1. Add validation error handling (400 responses)  
8.2. Add not found error handling (404 responses)  
8.3. Add database error handling (500 responses)  
8.4. Add error logging with console.error  
8.5. Ensure all responses include CORS headers  

## Task 9: Add Authentication & Authorization
**Status**: pending  
**Requirements**: R9  
**Description**: Implement user authentication and authorization checks

### Subtasks
9.1. Add userId extraction from request context  
9.2. Add 401 response for missing authentication  
9.3. Add 403 response for unauthorized access attempts  
9.4. Validate userId matches authenticated user for all operations  

## Task 10: Add Mood Routes to Local Lambda Runner
**Status**: pending  
**Requirements**: R7  
**Description**: Add daily mood endpoints to local-lambda-runner.js

### Subtasks
10.1. Add mood lambda to lambdaFunctionMap: `'DailyMoodFunction': 'daily-mood'`  
10.2. Add mood routes to local-lambda-runner.js:
  - POST /moods
  - GET /moods
  - PUT /moods/:moodId
  - DELETE /moods/:moodId
10.3. Test all routes with curl or Postman against http://localhost:3000  

## Task 11: Build Lambda Function
**Status**: pending  
**Requirements**: R7  
**Description**: Build and package daily mood lambda function

### Subtasks
11.1. Run `npm install` in daily-mood lambda directory  
11.2. Run `npm run build` to compile TypeScript and bundle with webpack  
11.3. Verify dist/handler.js is created

## Task 11.5: Add Daily Mood Lambda to CDK Stack
**Status**: pending  
**Requirements**: R7  
**Description**: Add daily mood Lambda function to CDK infrastructure

### Subtasks
11.5.1. Open `infrastructure/lib/api-stack.ts`  
11.5.2. Add `dailyMoodFunction` property to ApiStack class  
11.5.3. Create Lambda function definition:
  - Function name: `${environment}-daily-mood`
  - Code path: `../src/lambdas/daily-mood/dist`
  - Handler: `handler.handler`
  - Runtime: Node.js 18.x
  - Timeout: 30 seconds
  - Memory: 512 MB
  - Environment variables: DATABASE_URL (from secrets), NODE_ENV
  - Role: Use existing lambdaRole
  - Layers: Include prismaLayer
11.5.4. Add API Gateway routes for daily mood endpoints:
  - POST /moods
  - GET /moods
  - PUT /moods/{moodId}
  - DELETE /moods/{moodId}
11.5.5. Configure CORS for all routes

## Task 11.6: Create Mood Data Seed Script
**Status**: pending  
**Requirements**: Data seeding  
**Description**: Create script to seed sample mood data for testing

### Subtasks
11.6.1. Create `prisma/seeds/daily-moods.ts` file  
11.6.2. Define seed data with sample mood entries for test users  
11.6.3. Include variety of moods: Happy, Sad, Anxious, Calm, Angry, Excited, Tired, Grateful  
11.6.4. Spread entries across last 30 days for realistic data  
11.6.5. Implement upsert logic for idempotent seeding  
11.6.6. Add seed script to package.json: `"seed:moods": "ts-node prisma/seeds/daily-moods.ts"`  
11.6.7. Document seed script usage in README

## Task 11.7: Deploy to AWS via CDK
**Status**: pending  
**Requirements**: R7  
**Description**: Deploy daily mood API to AWS

### Subtasks
11.7.1. Build lambda: `cd src/lambdas/daily-mood && npm run build`  
11.7.2. Navigate to infrastructure: `cd infrastructure`  
11.7.3. Synthesize CDK stack: `cdk synth`  
11.7.4. Deploy to dev environment: `cdk deploy --context environment=dev`  
11.7.5. Verify Lambda function is created in AWS Console  
11.7.6. Verify API Gateway routes are configured  
11.7.7. Test endpoints using deployed API URL  

## *Task 12: Write Unit Tests for DailyMoodService
**Status**: pending  
**Requirements**: R2  
**Description**: Create unit tests for service layer methods

### Subtasks
12.1. Create `src/lib/__tests__/daily-mood-service.test.ts` file  
12.2. Mock PrismaClient for isolated testing  
12.3. Write tests for createMood method  
12.4. Write tests for getMoods method with various filters  
12.5. Write tests for updateMood method  
12.6. Write tests for deleteMood method  

## *Task 13: Write Integration Tests for Lambda Handler
**Status**: pending  
**Requirements**: R3-R6  
**Description**: Create integration tests for Lambda endpoints

### Subtasks
13.1. Create `src/lambdas/daily-mood/src/__tests__/handler.test.ts` file  
13.2. Set up test database connection  
13.3. Write tests for POST /moods endpoint  
13.4. Write tests for GET /moods endpoint with filters  
13.5. Write tests for PUT /moods/{moodId} endpoint  
13.6. Write tests for DELETE /moods/{moodId} endpoint  

## *Task 14: Write Error Handling Tests
**Status**: pending  
**Requirements**: R8  
**Description**: Create tests for error scenarios

### Subtasks
14.1. Write tests for 400 validation errors  
14.2. Write tests for 404 not found errors  
14.3. Write tests for 500 database errors  
14.4. Verify error response format and CORS headers  

## *Task 15: Write Authorization Tests
**Status**: pending  
**Requirements**: R9  
**Description**: Create tests for authentication and authorization

### Subtasks
15.1. Write tests for 401 authentication errors  
15.2. Write tests for 403 authorization errors  
15.3. Verify users cannot access other users' data  

## *Task 16: Manual Testing with Local Lambda Runner
**Status**: pending  
**Requirements**: R3-R6  
**Description**: Perform manual testing using local-lambda-runner.js

### Subtasks
16.1. Start local runner: `node local-lambda-runner.js`  
16.2. Test POST /moods with curl/Postman  
16.3. Test GET /moods with date filters  
16.4. Test PUT /moods/{moodId}  
16.5. Test DELETE /moods/{moodId}  
16.6. Verify CORS headers in all responses  

## *Task 17: Performance Testing
**Status**: pending  
**Requirements**: R2  
**Description**: Test performance with large datasets

### Subtasks
17.1. Seed database with 1000+ mood entries  
17.2. Test getMoods query performance with various filters  
17.3. Verify database indexes are being used  

## *Task 18: Documentation
**Status**: pending  
**Requirements**: All  
**Description**: Create API documentation and usage guides

### Subtasks
18.1. Document all API endpoints with request/response examples  
18.2. Create Postman collection for daily mood API  
18.3. Add daily mood API section to project README  

---

## Task Summary

**MVP Tasks (Required)**: 15 tasks (including CDK deployment and seeding)  
**Testing Tasks (Optional)**: 7 tasks (marked with *)

**Total Tasks**: 22

## Implementation Order

1. Database layer (Tasks 1-3)
2. Service layer (Task 4)
3. Lambda layer (Tasks 5-9)
4. Infrastructure (Tasks 10-11.7)
5. Testing (Tasks 12-18) - Optional

## Notes

- Tasks marked with * are optional testing and documentation tasks
- MVP tasks focus on core functionality implementation
- Task 11.5 adds Lambda to CDK for AWS deployment
- Task 11.6 creates seed script for sample data
- Task 11.7 deploys to AWS via CDK
- Daily mood is completely separate from journal entries
- Follow existing patterns from appointments lambda for consistency
- Moods are stored as free-form strings for flexibility
