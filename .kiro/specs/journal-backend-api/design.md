# Design Document

## Introduction

This document describes the technical design for implementing journal API endpoints in the backend system. The design follows the existing backend architecture patterns, including Prisma schema definitions, service layer abstraction, Lambda handler routing, and SAM template configuration.

## Architecture Overview

The journal backend implementation follows the established three-layer architecture:

1. **Database Layer**: Prisma schema models with PostgreSQL database
2. **Service Layer**: Business logic abstraction in `src/lib/journal-service.ts`
3. **Lambda Handler Layer**: HTTP request routing and response handling in `src/lambdas/journal/src/handler.ts`
4. **Infrastructure Layer**: SAM template configuration in `template.yaml`

## Database Schema Design

### Prisma Schema Models

The following models will be added to `prisma/schema.prisma`:

```prisma
// Journal Entry model
model JournalEntry {
  id          Int                @id @default(autoincrement())
  userId      Int
  content     String
  mood        String?            // Optional mood string
  tags        String[]           @default([])  // Array of tag strings
  createdAt   DateTime           @default(now())
  updatedAt   DateTime           @updatedAt
  
  // Relations
  user        User               @relation(fields: [userId], references: [id], onDelete: Cascade)
  
  @@index([userId])
  @@index([createdAt])
  @@index([mood])
}

// Daily Mood tracking model
model DailyMood {
  id          Int                @id @default(autoincrement())
  userId      Int
  mood        String             // Mood string (e.g., "Happy", "Sad", "Anxious")
  createdAt   DateTime           @default(now())
  updatedAt   DateTime           @updatedAt
  
  // Relations
  user        User               @relation(fields: [userId], references: [id], onDelete: Cascade)
  
  @@index([userId])
  @@index([createdAt])
  @@index([mood])
}
```

### User Model Updates

Add journal and mood relations to existing User model:

```prisma
model User {
  // ... existing fields ...
  journalEntries        JournalEntry[]
  dailyMoods            DailyMood[]
}
```

### Database Indexes

Indexes are strategically placed for query performance:
- `JournalEntry.userId` - for filtering entries by user
- `JournalEntry.createdAt` - for date range queries and sorting
- `JournalEntry.mood` - for mood-based filtering
- `DailyMood.userId` - for filtering mood records by user
- `DailyMood.createdAt` - for date range queries and sorting
- `DailyMood.mood` - for mood-based analytics

## Service Layer Design

### JournalService Class

Location: `src/lib/journal-service.ts`

The service follows the pattern established by `AppointmentService`:

```typescript
import { PrismaClient, JournalEntry, DailyMood } from '@prisma/client';

export interface CreateEntryInput {
  userId: number;
  content: string;
  mood?: string;
  tags?: string[];
}

export interface UpdateEntryInput {
  content?: string;
  mood?: string;
  tags?: string[];
}

export interface GetEntriesFilters {
  startDate?: Date;
  endDate?: Date;
  mood?: string;
  tags?: string[];
}

export interface CreateDailyMoodInput {
  userId: number;
  mood: string;
}

export interface GetDailyMoodsFilters {
  startDate?: Date;
  endDate?: Date;
  mood?: string;
}

export class JournalService {
  constructor(private prisma: PrismaClient) {}
  
  // Entry methods
  async createEntry(data: CreateEntryInput): Promise<JournalEntry>
  async getEntries(userId: number, filters?: GetEntriesFilters): Promise<JournalEntry[]>
  async getEntryById(entryId: number): Promise<JournalEntry | null>
  async updateEntry(entryId: number, data: UpdateEntryInput): Promise<JournalEntry>
  async deleteEntry(entryId: number): Promise<void>
  
  // Tag methods
  async getUserTags(userId: number): Promise<string[]>
  
  // Daily Mood methods
  async createDailyMood(data: CreateDailyMoodInput): Promise<DailyMood>
  async getDailyMoods(userId: number, filters?: GetDailyMoodsFilters): Promise<DailyMood[]>
  async updateDailyMood(moodId: number, mood: string): Promise<DailyMood>
  async deleteDailyMood(moodId: number): Promise<void>
}
```

### Service Method Implementations

#### createEntry
- Validates userId, content, and mood
- Creates JournalEntry record with tags array
- Returns created entry

#### getEntries
- Accepts userId and optional filters (startDate, endDate, mood, tags)
- Builds Prisma where clause dynamically
- For tag filtering, uses array overlap operator (hasEvery or hasSome)
- Orders by createdAt descending
- Returns array of entries

#### getEntryById
- Fetches single entry by ID
- Returns entry or null

#### updateEntry
- Accepts entryId and partial update data
- If tags provided, replaces entire tags array
- Returns updated entry

#### deleteEntry
- Deletes entry by ID

#### getUserTags
- Queries all entries for userId
- Extracts unique tag values from tags arrays
- Returns sorted array of unique tag strings

#### createDailyMood
- Validates userId and mood
- Creates DailyMood record
- Returns created mood entry

#### getDailyMoods
- Accepts userId and optional filters (startDate, endDate, mood)
- Builds Prisma where clause dynamically
- Orders by createdAt descending
- Returns array of mood entries

#### updateDailyMood
- Accepts moodId and new mood string
- Updates DailyMood record
- Returns updated mood entry

#### deleteDailyMood
- Deletes mood entry by ID

## Lambda Handler Design

### Handler Structure

Location: `src/lambdas/journal/src/handler.ts`

The handler follows the pattern from `appointments/src/handler.ts`:

```typescript
import { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from 'aws-lambda';
import { PrismaClient } from '@prisma/client';
import { JournalService } from '../../../lib/journal-service';

const prisma = new PrismaClient();
const journalService = new JournalService(prisma);

export const handler = async (event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> => {
  const path = event.rawPath || event.requestContext?.http?.path || '/';
  const method = event.requestContext?.http?.method || 'GET';
  
  try {
    // Route handling logic
    // ...
  } catch (error) {
    // Error handling
  } finally {
    await prisma.$disconnect();
  }
};
```

### Route Handling

The handler uses path matching and method checking to route requests:

#### POST /journal/entries
- Parse request body
- Validate required fields: userId, content, mood
- Extract optional tags array (strings)
- Call `journalService.createEntry()`
- Return 201 with created entry or 400/500 on error

#### GET /journal/entries
- Extract query parameters: userId, startDate, endDate, mood, tags (comma-separated)
- Validate userId is present
- Parse tags string into array if provided
- Call `journalService.getEntries()` with filters
- Return 200 with entries array

#### GET /journal/entries/{entryId}
- Extract entryId from path
- Call `journalService.getEntryById()`
- Return 200 with entry or 404 if not found

#### PUT /journal/entries/{entryId}
- Extract entryId from path
- Parse request body
- Extract optional tags array (strings)
- Call `journalService.updateEntry()`
- Return 200 with updated entry or 404/500 on error

#### DELETE /journal/entries/{entryId}
- Extract entryId from path
- Call `journalService.deleteEntry()`
- Return 200 with success message or 404/500 on error

#### GET /journal/tags
- Extract query parameter: userId
- Validate userId is present
- Call `journalService.getUserTags()`
- Return 200 with array of unique tag strings

#### POST /journal/moods
- Parse request body
- Validate required fields: userId, mood
- Call `journalService.createDailyMood()`
- Return 201 with created mood entry or 400/500 on error

#### GET /journal/moods
- Extract query parameters: userId, startDate, endDate, mood
- Validate userId is present
- Call `journalService.getDailyMoods()` with filters
- Return 200 with mood entries array

#### PUT /journal/moods/{moodId}
- Extract moodId from path
- Parse request body for mood string
- Call `journalService.updateDailyMood()`
- Return 200 with updated mood entry or 404/500 on error

#### DELETE /journal/moods/{moodId}
- Extract moodId from path
- Call `journalService.deleteDailyMood()`
- Return 200 with success message or 404/500 on error

### Response Format

All responses follow the standard format:

Success:
```json
{
  "success": true,
  "data": { /* response data */ }
}
```

Error:
```json
{
  "success": false,
  "error": "Error type",
  "message": "Detailed error message"
}
```

### CORS Headers

All responses include CORS headers:
```typescript
{
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*'
}
```

## Lambda Configuration

### Directory Structure

```
src/lambdas/journal/
├── dist/
│   └── handler.js
├── src/
│   ├── handler.ts
│   └── tsconfig.json
├── package.json
├── tsconfig.json
└── webpack.config.js
```

### package.json

Following the appointments lambda pattern:

```json
{
  "name": "journal-lambda",
  "version": "1.0.0",
  "description": "Lambda function for managing journal entries",
  "main": "src/handler.ts",
  "scripts": {
    "build": "webpack --mode production",
    "build:dev": "webpack --mode development",
    "test": "jest"
  },
  "dependencies": {
    "@prisma/client": "^5.7.1",
    "aws-lambda": "^1.0.7"
  },
  "devDependencies": {
    "@types/aws-lambda": "^8.10.161",
    "@types/node": "^18.19.130",
    "typescript": "^5.9.3",
    "webpack": "^5.0.0",
    "webpack-cli": "^5.0.0",
    "ts-loader": "^9.0.0"
  }
}
```

## Local Development Configuration

### Local Lambda Runner Setup

Location: `local-lambda-runner.js`

Add journal routes to the existing Express server:

```javascript
// Add to lambdaFunctionMap
const lambdaFunctionMap = {
    // ... existing mappings ...
    'JournalFunction': 'journal',
};

// Journal Entry Routes
app.post('/journal/entries', (req, res) => invokeLambda(req, res, 'JournalFunction'));
app.get('/journal/entries', (req, res) => invokeLambda(req, res, 'JournalFunction'));
app.get('/journal/entries/:entryId', (req, res) => invokeLambda(req, res, 'JournalFunction'));
app.put('/journal/entries/:entryId', (req, res) => invokeLambda(req, res, 'JournalFunction'));
app.delete('/journal/entries/:entryId', (req, res) => invokeLambda(req, res, 'JournalFunction'));

// Tag Route
app.get('/journal/tags', (req, res) => invokeLambda(req, res, 'JournalFunction'));

// Daily Mood Routes
app.post('/journal/moods', (req, res) => invokeLambda(req, res, 'JournalFunction'));
app.get('/journal/moods', (req, res) => invokeLambda(req, res, 'JournalFunction'));
app.put('/journal/moods/:moodId', (req, res) => invokeLambda(req, res, 'JournalFunction'));
app.delete('/journal/moods/:moodId', (req, res) => invokeLambda(req, res, 'JournalFunction'));
```

### Running Locally

```bash
# Start PostgreSQL (if not running)
docker-compose up -d postgres

# Start local lambda runner
node local-lambda-runner.js

# API available at http://localhost:3000
```

### Testing Endpoints

```bash
# Create journal entry
curl -X POST http://localhost:3000/journal/entries \
  -H "Content-Type: application/json" \
  -d '{"userId": 1, "content": "Great day!", "mood": "Happy", "tags": ["work"]}'

# Get entries
curl http://localhost:3000/journal/entries?userId=1

# Create daily mood
curl -X POST http://localhost:3000/journal/moods \
  -H "Content-Type: application/json" \
  -d '{"userId": 1, "mood": "Happy"}'

# Get daily moods
curl http://localhost:3000/journal/moods?userId=1&startDate=2026-03-01&endDate=2026-03-07
```

## Error Handling

### Validation Errors (400)
- Missing required fields
- Invalid data types
- Invalid date formats

### Not Found Errors (404)
- Entry not found
- Tag not found



### Server Errors (500)
- Database connection failures
- Prisma query errors
- Unexpected exceptions

### Error Response Structure

```typescript
{
  statusCode: number,
  headers: {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*'
  },
  body: JSON.stringify({
    success: false,
    error: string,
    message: string
  })
}
```

## Authentication & Authorization

### User ID Extraction

The handler will extract userId from:
1. Request body (for POST requests)
2. Query parameters (for GET requests)
3. Authenticated request context (future enhancement)

### Authorization Checks

- Users can only access their own journal entries
- Users can only access their own tags
- Validation occurs before service layer calls

## Mood Options

Mood values are simple strings stored directly in JournalEntry and DailyMood records. The frontend can define predefined mood options (e.g., "Happy", "Sad", "Anxious", "Calm", "Angry", "Excited", "Tired", "Grateful") but the backend treats them as free-form strings for flexibility.

## Correctness Properties

### Data Integrity
1. Journal entries are always associated with a valid user
2. Cascade deletion maintains referential integrity
3. Tags array is always initialized (empty array by default)

### Query Correctness
4. getEntries returns entries ordered by createdAt descending
5. Date range filters correctly apply gte and lte operators
6. Mood filters match exact mood names
7. Tag filters return entries with ANY of the specified tags (array overlap)

### Tag Management
8. getUserTags returns unique tag strings across all user entries
9. Tags are stored as simple strings in entry.tags array
10. Duplicate tags within an entry are allowed but not recommended

### Entry Management
11. Creating entry with tags stores them in tags array
12. Updating entry with tags replaces entire tags array
13. Tags are case-sensitive strings

### Error Handling
14. Missing required fields return 400 with descriptive message
15. Non-existent resources return 404 with descriptive message
16. Database errors return 500 with sanitized error message
17. Prisma client disconnects in finally block

### Response Format
18. Success responses include success: true and data field
19. Error responses include success: false, error, and message fields
20. All responses include CORS headers
21. HTTP status codes match response semantics

## Testing Strategy

### Unit Tests
- Service layer methods with mocked Prisma client
- Input validation logic
- Error handling paths

### Integration Tests
- End-to-end API requests with test database
- Database constraint validation
- Cascade deletion behavior

### Manual Testing
- Postman/curl requests against local SAM API
- Verify CORS headers
- Test error scenarios
