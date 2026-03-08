# Design Document: Daily Mood API

## Introduction

This document describes the technical design for implementing daily mood tracking API endpoints. The design follows the existing backend architecture with Prisma schema, service layer, Lambda handler, and local runner configuration.

## Architecture Overview

Three-layer architecture:
1. **Database Layer**: Prisma schema with PostgreSQL
2. **Service Layer**: Business logic in `src/lib/daily-mood-service.ts`
3. **Lambda Handler Layer**: HTTP routing in `src/lambdas/daily-mood/src/handler.ts`
4. **Local Development**: Routes in `local-lambda-runner.js`

## Database Schema Design

### Prisma Schema Model

```prisma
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

```prisma
model User {
  // ... existing fields ...
  dailyMoods            DailyMood[]
}
```

### Database Indexes

- `DailyMood.userId` - for filtering by user
- `DailyMood.createdAt` - for date range queries and sorting
- `DailyMood.mood` - for mood-based analytics

## Service Layer Design

### DailyMoodService Class

Location: `src/lib/daily-mood-service.ts`

```typescript
import { PrismaClient, DailyMood } from '@prisma/client';

export interface CreateMoodInput {
  userId: number;
  mood: string;
}

export interface GetMoodsFilters {
  startDate?: Date;
  endDate?: Date;
  mood?: string;
}

export class DailyMoodService {
  constructor(private prisma: PrismaClient) {}
  
  async createMood(data: CreateMoodInput): Promise<DailyMood>
  async getMoods(userId: number, filters?: GetMoodsFilters): Promise<DailyMood[]>
  async updateMood(moodId: number, mood: string): Promise<DailyMood>
  async deleteMood(moodId: number): Promise<void>
}
```

### Service Method Implementations

#### createMood
- Validates userId and mood
- Creates DailyMood record
- Returns created mood entry

#### getMoods
- Accepts userId and optional filters (startDate, endDate, mood)
- Builds Prisma where clause dynamically
- Orders by createdAt descending
- Returns array of mood entries

#### updateMood
- Accepts moodId and new mood string
- Updates DailyMood record
- Returns updated mood entry

#### deleteMood
- Deletes mood entry by ID

## Lambda Handler Design

### Handler Structure

Location: `src/lambdas/daily-mood/src/handler.ts`

```typescript
import { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from 'aws-lambda';
import { PrismaClient } from '@prisma/client';
import { DailyMoodService } from '../../../lib/daily-mood-service';

const prisma = new PrismaClient();
const moodService = new DailyMoodService(prisma);

export const handler = async (event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> => {
  const path = event.rawPath || event.requestContext?.http?.path || '/';
  const method = event.requestContext?.http?.method || 'GET';
  
  try {
    // Route handling logic
  } catch (error) {
    // Error handling
  } finally {
    await prisma.$disconnect();
  }
};
```

### Route Handling

#### POST /moods
- Parse request body
- Validate required fields: userId, mood
- Call `moodService.createMood()`
- Return 201 with created mood or 400/500 on error

#### GET /moods
- Extract query parameters: userId, startDate, endDate, mood
- Validate userId is present
- Call `moodService.getMoods()` with filters
- Return 200 with moods array

#### PUT /moods/{moodId}
- Extract moodId from path
- Parse request body for mood string
- Call `moodService.updateMood()`
- Return 200 with updated mood or 404/500 on error

#### DELETE /moods/{moodId}
- Extract moodId from path
- Call `moodService.deleteMood()`
- Return 200 with success message or 404/500 on error

### Response Format

Success:
```json
{
  "success": true,
  "data": { /* mood data */ }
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

All responses include:
```typescript
{
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*'
}
```

## Lambda Configuration

### Directory Structure

```
src/lambdas/daily-mood/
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

```json
{
  "name": "daily-mood-lambda",
  "version": "1.0.0",
  "description": "Lambda function for daily mood tracking",
  "main": "src/handler.ts",
  "scripts": {
    "build": "webpack --mode production",
    "build:dev": "webpack --mode development"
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

Add to `local-lambda-runner.js`:

```javascript
// Add to lambdaFunctionMap
const lambdaFunctionMap = {
    // ... existing mappings ...
    'DailyMoodFunction': 'daily-mood',
};

// Daily Mood Routes
app.post('/moods', (req, res) => invokeLambda(req, res, 'DailyMoodFunction'));
app.get('/moods', (req, res) => invokeLambda(req, res, 'DailyMoodFunction'));
app.put('/moods/:moodId', (req, res) => invokeLambda(req, res, 'DailyMoodFunction'));
app.delete('/moods/:moodId', (req, res) => invokeLambda(req, res, 'DailyMoodFunction'));
```

### Running Locally

```bash
# Start local runner
node local-lambda-runner.js

# API available at http://localhost:3000
```

### Testing Endpoints

```bash
# Create mood
curl -X POST http://localhost:3000/moods \
  -H "Content-Type: application/json" \
  -d '{"userId": 1, "mood": "Happy"}'

# Get moods
curl "http://localhost:3000/moods?userId=1&startDate=2026-03-01&endDate=2026-03-07"

# Update mood
curl -X PUT http://localhost:3000/moods/1 \
  -H "Content-Type: application/json" \
  -d '{"mood": "Calm"}'

# Delete mood
curl -X DELETE http://localhost:3000/moods/1
```

## Error Handling

### Validation Errors (400)
- Missing required fields
- Invalid data types

### Not Found Errors (404)
- Mood entry not found

### Server Errors (500)
- Database connection failures
- Prisma query errors

## Authentication & Authorization

### User ID Extraction
- From request body (POST requests)
- From query parameters (GET requests)
- From authenticated request context (future)

### Authorization Checks
- Users can only access their own moods
- Validation before service layer calls

## Mood Options

Mood values are free-form strings. Frontend can define predefined options:
- Happy, Sad, Anxious, Calm, Angry, Excited, Tired, Grateful

Backend treats them as flexible strings for extensibility.

## Correctness Properties

1. Mood entries are always associated with a valid user
2. Cascade deletion maintains referential integrity
3. getMoods returns entries ordered by createdAt descending
4. Date range filters correctly apply gte and lte operators
5. Missing required fields return 400 with descriptive message
6. Non-existent resources return 404 with descriptive message
7. Database errors return 500 with sanitized error message
8. Prisma client disconnects in finally block
9. Success responses include success: true and data field
10. Error responses include success: false, error, and message fields
11. All responses include CORS headers
12. HTTP status codes match response semantics
