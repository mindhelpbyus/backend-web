# Tasks Document

## Task 1: Update Prisma Schema
**Status**: pending  
**Requirements**: R1  
**Description**: Add JournalEntry model to Prisma schema

### Subtasks
1.1. Add JournalEntry model with fields: id, userId, content, createdAt, updatedAt  
1.2. Add journalEntries relation to User model  
1.3. Add indexes: JournalEntry(userId, createdAt)  
1.4. Configure cascade deletion for User -> JournalEntry  

## Task 2: Generate Prisma Client
**Status**: pending  
**Requirements**: R1  
**Description**: Generate updated Prisma client with JournalEntry model

### Subtasks
2.1. Run `npx prisma generate` to update Prisma client  
2.2. Verify generated types include JournalEntry  

## Task 3: Create Database Migration
**Status**: pending  
**Requirements**: R1  
**Description**: Create and apply database migration for journal schema

### Subtasks
3.1. Run `npx prisma migrate dev --name add_journal_entry` to create migration  
3.2. Verify migration SQL creates JournalEntry table with indexes  
3.3. Apply migration to local database  

## Task 4: Implement JournalService Class
**Status**: pending  
**Requirements**: R2  
**Description**: Create service layer for journal business logic

### Subtasks
4.1. Create `src/lib/journal-service.ts` file  
4.2. Define TypeScript interfaces: CreateEntryInput, UpdateEntryInput, GetEntriesFilters  
4.3. Implement JournalService constructor accepting PrismaClient

## Task 5: Implement Entry Management Methods
**Status**: pending  
**Requirements**: R2  
**Description**: Implement service methods for journal entry CRUD operations

### Subtasks
5.1. Implement createEntry method (userId, content)  
5.2. Implement getEntries method with filtering (userId, startDate, endDate)  
5.3. Implement getEntryById method  
5.4. Implement updateEntry method (entryId, content)  
5.5. Implement deleteEntry method  

## Task 6: Create Lambda Directory Structure
**Status**: pending  
**Requirements**: R9  
**Description**: Set up journal lambda directory and configuration files

### Subtasks
6.1. Create `src/lambdas/journal/` directory  
6.2. Create `src/lambdas/journal/src/` subdirectory  
6.3. Create `src/lambdas/journal/dist/` subdirectory  
6.4. Copy package.json from appointments lambda and update name/description  
6.5. Copy tsconfig.json from appointments lambda  
6.6. Copy webpack.config.js from appointments lambda

## Task 7: Implement Lambda Handler Structure
**Status**: pending  
**Requirements**: R3-R7  
**Description**: Create Lambda handler with routing logic

### Subtasks
7.1. Create `src/lambdas/journal/src/handler.ts` file  
7.2. Import APIGatewayProxyEventV2, APIGatewayProxyResultV2 types  
7.3. Import PrismaClient and JournalService  
7.4. Initialize prisma and journalService instances  
7.5. Implement handler function with path and method extraction  
7.6. Add try-catch-finally block with prisma disconnect

## Task 8: Implement Entry Endpoints
**Status**: pending  
**Requirements**: R3-R7  
**Description**: Implement Lambda routes for journal entry operations

### Subtasks
8.1. Implement POST /journal/entries route (create entry)  
8.2. Implement GET /journal/entries route (list entries with filters)  
8.3. Implement GET /journal/entries/{entryId} route (get single entry)  
8.4. Implement PUT /journal/entries/{entryId} route (update entry)  
8.5. Implement DELETE /journal/entries/{entryId} route (delete entry)

## Task 9: Implement Error Handling
**Status**: pending  
**Requirements**: R10  
**Description**: Add comprehensive error handling to Lambda handler

### Subtasks
9.1. Add validation error handling (400 responses)  
9.2. Add not found error handling (404 responses)  
9.3. Add database error handling (500 responses)  
9.4. Add error logging with console.error  
9.5. Ensure all responses include CORS headers

## Task 10: Add Authentication & Authorization
**Status**: pending  
**Requirements**: R11  
**Description**: Implement user authentication and authorization checks

### Subtasks
10.1. Add userId extraction from request context  
10.2. Add 401 response for missing authentication  
10.3. Add 403 response for unauthorized access attempts  
10.4. Validate userId matches authenticated user for all operations

## Task 11: Add Journal Routes to Local Lambda Runner
**Status**: pending  
**Requirements**: R9  
**Description**: Add journal endpoints to local-lambda-runner.js for local development

### Subtasks
11.1. Add journal lambda to lambdaFunctionMap: `'JournalFunction': 'journal'`  
11.2. Add journal entry routes to local-lambda-runner.js:
  - POST /journal/entries
  - GET /journal/entries
  - GET /journal/entries/:entryId
  - PUT /journal/entries/:entryId
  - DELETE /journal/entries/:entryId
11.3. Test all routes with curl or Postman against http://localhost:3000

## Task 12: Build Lambda Function
**Status**: pending  
**Requirements**: R9  
**Description**: Build and package journal lambda function

### Subtasks
12.1. Run `npm install` in journal lambda directory  
12.2. Run `npm run build` to compile TypeScript and bundle with webpack  
12.3. Verify dist/handler.js is created  

## *Task 13: Write Unit Tests for JournalService
**Status**: pending  
**Requirements**: R2  
**Description**: Create unit tests for service layer methods

### Subtasks
13.1. Create `src/lib/__tests__/journal-service.test.ts` file  
13.2. Mock PrismaClient for isolated testing  
13.3. Write tests for createEntry method  
13.4. Write tests for getEntries method with various filters  
13.5. Write tests for getEntryById method  
13.6. Write tests for updateEntry method  
13.7. Write tests for deleteEntry method

## *Task 14: Write Integration Tests for Lambda Handler
**Status**: pending  
**Requirements**: R3-R7  
**Description**: Create integration tests for Lambda endpoints

### Subtasks
14.1. Create `src/lambdas/journal/src/__tests__/handler.test.ts` file  
14.2. Set up test database connection  
14.3. Write tests for POST /journal/entries endpoint  
14.4. Write tests for GET /journal/entries endpoint with filters  
14.5. Write tests for GET /journal/entries/{entryId} endpoint  
14.6. Write tests for PUT /journal/entries/{entryId} endpoint  
14.7. Write tests for DELETE /journal/entries/{entryId} endpoint

## *Task 15: Write Error Handling Tests
**Status**: pending  
**Requirements**: R10  
**Description**: Create tests for error scenarios

### Subtasks
15.1. Write tests for 400 validation errors  
15.2. Write tests for 404 not found errors  
15.3. Write tests for 500 database errors  
15.4. Verify error response format and CORS headers

## *Task 16: Write Authorization Tests
**Status**: pending  
**Requirements**: R11  
**Description**: Create tests for authentication and authorization

### Subtasks
16.1. Write tests for 401 authentication errors  
16.2. Write tests for 403 authorization errors  
16.3. Verify users cannot access other users' data

## *Task 17: Manual Testing with Local Lambda Runner
**Status**: pending  
**Requirements**: R3-R7  
**Description**: Perform manual testing using local-lambda-runner.js

### Subtasks
17.1. Start local runner: `node local-lambda-runner.js`  
17.2. Test POST /journal/entries with curl/Postman  
17.3. Test GET /journal/entries with various filters  
17.4. Test GET /journal/entries/{entryId}  
17.5. Test PUT /journal/entries/{entryId}  
17.6. Test DELETE /journal/entries/{entryId}  
17.7. Verify CORS headers in all responses

## *Task 18: Performance Testing
**Status**: pending  
**Requirements**: R2  
**Description**: Test performance with large datasets

### Subtasks
18.1. Seed database with 1000+ journal entries  
18.2. Test getEntries query performance with various filters  
18.3. Verify database indexes are being used  
18.4. Test pagination if needed for large result sets

## *Task 19: Documentation
**Status**: pending  
**Requirements**: All  
**Description**: Create API documentation and usage guides

### Subtasks
19.1. Document all API endpoints with request/response examples  
19.2. Create Postman collection for journal API  
19.3. Add journal API section to project README

---

## Task Summary

**MVP Tasks (Required)**: 12 tasks  
**Testing Tasks (Optional)**: 7 tasks (marked with *)

**Total Tasks**: 19

## Implementation Order

1. Database layer (Tasks 1-3)
2. Service layer (Tasks 4-5)
3. Lambda layer (Tasks 6-10)
4. Infrastructure (Tasks 11-12)
5. Testing (Tasks 13-19) - Optional

## Notes

- Tasks marked with * are optional testing and documentation tasks
- MVP tasks focus on core functionality implementation
- Journal entries are simple text content only (no mood or tags)
- Testing tasks ensure quality but are not required for initial deployment
- Follow existing patterns from appointments lambda for consistency
