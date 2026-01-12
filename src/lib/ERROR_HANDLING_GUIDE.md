# Comprehensive Error Handling Guide

## Overview

This guide documents the complete error handling and resilience system for the production Prisma migration. The system provides:

- **Prisma-specific error handling** with appropriate HTTP status codes
- **Connection resilience** with retry logic and circuit breaker pattern
- **Lambda error middleware** for consistent error responses
- **Comprehensive logging** with context and timing information
- **Automatic error recovery** with exponential backoff

## Components

### 1. PrismaErrorHandler (`src/lib/prisma-error-handler.ts`)

Handles all Prisma-specific errors and maps them to appropriate HTTP status codes.

#### Supported Error Codes

| Prisma Code | HTTP Status | Error Type | Description |
|-------------|------------|-----------|-------------|
| P2002 | 409 | DUPLICATE_ENTRY | Unique constraint violation |
| P2003 | 409 | REFERENTIAL_INTEGRITY_ERROR | Foreign key constraint violation |
| P2014 | 409 | REFERENTIAL_INTEGRITY_ERROR | Required relation violation |
| P2011 | 400 | VALIDATION_ERROR | Required field missing |
| P2025 | 404 | NOT_FOUND | Record not found |
| P2034 | 409 | CONFLICT | Transaction conflict |
| Connection errors | 503 | SERVICE_UNAVAILABLE | Database unavailable |

#### Usage

```typescript
import { PrismaErrorHandler } from './prisma-error-handler';
import { Logger } from '../shared/logger';

const logger = new Logger('MyService');
const errorHandler = new PrismaErrorHandler(logger);

try {
  // Database operation
} catch (error) {
  const response = errorHandler.handlePrismaError(error, {
    operation: 'create_user',
    table: 'User',
    userId: 'user-123',
    requestId: 'req-456',
  });

  // response.statusCode: 409
  // response.errorCode: 'DUPLICATE_ENTRY'
  // response.message: 'A record with the same email already exists'
}
```

#### Error Retryability

The handler identifies retryable errors:

```typescript
const isRetryable = errorHandler.isRetryable(error);
const delayMs = errorHandler.getRetryDelay(attemptNumber);
```

Retryable errors:
- Transaction conflicts (P2034)
- Connection timeouts
- Connection refused (ECONNREFUSED)
- DNS resolution failures (ENOTFOUND)

### 2. Connection Resilience (`src/lib/connection-resilience.ts`)

Provides retry logic, circuit breaker pattern, and health monitoring.

#### RetryPolicy

Implements exponential backoff with jitter:

```typescript
import { createRetryPolicy } from './connection-resilience';

const retryPolicy = createRetryPolicy(logger, {
  maxAttempts: 3,
  initialDelayMs: 100,
  maxDelayMs: 5000,
  backoffMultiplier: 2,
  jitterFactor: 0.1,
});

const result = await retryPolicy.execute(
  async () => {
    // Database operation
  },
  'operation_name',
  (error) => errorHandler.isRetryable(error)
);
```

Delay calculation:
- Attempt 1: 100ms + jitter
- Attempt 2: 200ms + jitter
- Attempt 3: 400ms + jitter
- Max: 5000ms + jitter

#### CircuitBreaker

Implements circuit breaker pattern to prevent cascading failures:

```typescript
import { createCircuitBreaker } from './connection-resilience';

const circuitBreaker = createCircuitBreaker(logger, {
  failureThreshold: 5,
  successThreshold: 2,
  timeout: 60000, // 60 seconds
});

try {
  const result = await circuitBreaker.execute(
    async () => {
      // Database operation
    },
    'operation_name'
  );
} catch (error) {
  if (error.message.includes('Circuit breaker is OPEN')) {
    // Service temporarily unavailable
    return { statusCode: 503, body: 'Service unavailable' };
  }
}
```

States:
- **CLOSED**: Normal operation, requests pass through
- **OPEN**: Too many failures, requests rejected immediately
- **HALF_OPEN**: Testing if service recovered, limited requests allowed

#### ConnectionHealthMonitor

Tracks connection health and detects degradation:

```typescript
import { createConnectionHealthMonitor } from './connection-resilience';

const healthMonitor = createConnectionHealthMonitor(
  logger,
  30000, // health check interval
  3      // failure threshold
);

// Record health check results
healthMonitor.recordHealthCheck(true);  // Success
healthMonitor.recordHealthCheck(false); // Failure

// Check health status
const isHealthy = healthMonitor.isConnectionHealthy();
const status = healthMonitor.getHealthStatus();
```

### 3. Lambda Error Middleware (`src/lib/lambda-error-middleware.ts`)

Provides centralized error handling for Lambda functions with consistent response formatting.

#### Usage

```typescript
import { createLambdaErrorMiddleware } from './lambda-error-middleware';
import { APIGatewayProxyEventV2 } from 'aws-lambda';

const middleware = createLambdaErrorMiddleware(logger, 'therapist-profile');

export const handler = async (event: APIGatewayProxyEventV2) => {
  const context = middleware.extractContext(event, 'create_therapist');

  try {
    // Handler logic
  } catch (error) {
    if (error.code === 'P2002') {
      const response = middleware.handleDatabaseError(error, context, 'Therapist');
      return {
        statusCode: response.statusCode,
        body: response.body,
        headers: response.headers,
      };
    }

    const response = middleware.handleInternalError(error, context);
    return {
      statusCode: response.statusCode,
      body: response.body,
      headers: response.headers,
    };
  }
};
```

#### Error Handling Methods

```typescript
// Database errors
middleware.handleDatabaseError(error, context, 'TableName');

// Validation errors
middleware.handleValidationError(['Email is required'], context);

// Not found errors
middleware.handleNotFoundError('Therapist', '123', context);

// Duplicate errors
middleware.handleDuplicateError('Therapist', 'email', context);

// Referential integrity errors
middleware.handleReferentialIntegrityError('Therapist', '123', ['Appointment'], context);

// Internal errors
middleware.handleInternalError(error, context);

// Authorization errors
middleware.handleAuthorizationError(context);

// Rate limit errors
middleware.handleRateLimitError(context, 60); // 60 second retry-after
```

#### Response Format

All error responses include:

```json
{
  "success": false,
  "error": {
    "code": "ERROR_CODE",
    "message": "Human-readable error message",
    "details": {
      "field": "value"
    }
  },
  "requestId": "req-123",
  "timestamp": "2026-01-06T04:00:00.000Z"
}
```

CORS headers are automatically included:

```
Access-Control-Allow-Origin: *
Access-Control-Allow-Methods: GET,POST,PUT,DELETE,OPTIONS
Access-Control-Allow-Headers: Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token
Content-Type: application/json
```

## Error Handling Patterns

### Pattern 1: Basic Error Handling

```typescript
try {
  const therapist = await therapistService.getTherapist(id);
  if (!therapist) {
    const response = middleware.handleNotFoundError('Therapist', id, context);
    return { statusCode: response.statusCode, body: response.body };
  }
} catch (error) {
  const response = middleware.handleDatabaseError(error, context, 'Therapist');
  return { statusCode: response.statusCode, body: response.body };
}
```

### Pattern 2: Retry with Circuit Breaker

```typescript
const retryPolicy = createRetryPolicy(logger);
const circuitBreaker = createCircuitBreaker(logger);

try {
  const result = await circuitBreaker.execute(
    async () => {
      return await retryPolicy.execute(
        async () => {
          return await therapistService.getTherapist(id);
        },
        'get_therapist',
        (error) => errorHandler.isRetryable(error)
      );
    },
    'get_therapist'
  );
} catch (error) {
  if (error.message.includes('Circuit breaker is OPEN')) {
    return { statusCode: 503, body: 'Service temporarily unavailable' };
  }
  const response = middleware.handleInternalError(error, context);
  return { statusCode: response.statusCode, body: response.body };
}
```

### Pattern 3: Validation with Error Handling

```typescript
const validationErrors = validateCreateRequest(body);
if (validationErrors.length > 0) {
  const response = middleware.handleValidationError(validationErrors, context);
  return { statusCode: response.statusCode, body: response.body };
}

try {
  const therapist = await therapistService.createTherapist(body);
  return { statusCode: 201, body: JSON.stringify(therapist) };
} catch (error) {
  if (error.code === 'P2002') {
    const response = middleware.handleDuplicateError('Therapist', 'email', context);
    return { statusCode: response.statusCode, body: response.body };
  }
  const response = middleware.handleDatabaseError(error, context, 'Therapist');
  return { statusCode: response.statusCode, body: response.body };
}
```

## HTTP Status Codes

| Status | Meaning | When to Use |
|--------|---------|------------|
| 400 | Bad Request | Validation errors, missing required fields |
| 401 | Unauthorized | Authentication failed |
| 403 | Forbidden | Authorization failed |
| 404 | Not Found | Resource doesn't exist |
| 409 | Conflict | Duplicate entry, constraint violation, transaction conflict |
| 429 | Too Many Requests | Rate limit exceeded |
| 500 | Internal Server Error | Unexpected errors |
| 503 | Service Unavailable | Database connection failed, circuit breaker open |

## Logging

All errors are logged with context:

```typescript
logger.error('Operation failed', {
  operation: 'create_therapist',
  table: 'Therapist',
  userId: 'user-123',
  requestId: 'req-456',
  error: error.message,
});
```

Log levels:
- **ERROR**: Unexpected errors, database failures, internal errors
- **WARN**: Validation errors, not found, duplicate entries
- **INFO**: Successful operations, state transitions
- **DEBUG**: Detailed operation information

## Testing

Comprehensive test suites validate error handling:

```bash
npm test -- tests/unit/lib/prisma-error-handler.test.ts
npm test -- tests/unit/lib/connection-resilience.test.ts
npm test -- tests/unit/lib/lambda-error-middleware.test.ts
```

Test coverage includes:
- All Prisma error codes
- Connection error scenarios
- Retry logic and exponential backoff
- Circuit breaker state transitions
- Error response formatting
- CORS header inclusion
- Logging verification

## Best Practices

1. **Always extract context** from Lambda events at the start of handlers
2. **Use specific error handlers** for different error types
3. **Include requestId** in all error responses for tracing
4. **Log with context** to aid debugging
5. **Use retry policy** for transient failures
6. **Use circuit breaker** to prevent cascading failures
7. **Test error scenarios** with property-based tests
8. **Monitor error rates** with CloudWatch metrics

## Migration Checklist

- [ ] Add PrismaErrorHandler to all Lambda functions
- [ ] Add LambdaErrorMiddleware to all Lambda handlers
- [ ] Implement retry logic for transient failures
- [ ] Add circuit breaker for critical operations
- [ ] Configure CloudWatch alarms for error rates
- [ ] Test all error scenarios
- [ ] Verify CORS headers in responses
- [ ] Monitor error logs in production
- [ ] Document error handling in runbooks
- [ ] Train team on error handling patterns

## Troubleshooting

### Circuit Breaker Stuck in OPEN State

**Symptom**: All requests return 503 Service Unavailable

**Solution**:
1. Check database connectivity
2. Verify RDS Proxy is healthy
3. Check security group rules
4. Monitor CloudWatch logs for connection errors
5. Manually reset circuit breaker if needed

### High Retry Counts

**Symptom**: Increased latency, many retries in logs

**Solution**:
1. Check database performance
2. Verify connection pool settings
3. Monitor RDS CPU and memory
4. Check for long-running queries
5. Increase timeout values if appropriate

### Cascading Failures

**Symptom**: One service failure causes others to fail

**Solution**:
1. Ensure circuit breaker is enabled
2. Verify timeout values are reasonable
3. Check for synchronous dependencies
4. Implement bulkheads for critical operations
5. Monitor error propagation

## References

- [Prisma Error Codes](https://www.prisma.io/docs/reference/api-reference/error-reference)
- [Circuit Breaker Pattern](https://martinfowler.com/bliki/CircuitBreaker.html)
- [Exponential Backoff](https://aws.amazon.com/blogs/architecture/exponential-backoff-and-jitter/)
- [AWS Lambda Best Practices](https://docs.aws.amazon.com/lambda/latest/dg/best-practices.html)
