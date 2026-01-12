# Database Monitoring and Logging Setup Guide

This guide explains how to use the comprehensive monitoring and logging infrastructure for database operations in the Prisma migration.

## Overview

The monitoring system consists of three main components:

1. **Database Operation Logger** (`database-operation-logger.ts`) - Logs all database operations with timing and status
2. **CloudWatch Metrics Service** (`cloudwatch-metrics-service.ts`) - Emits metrics to CloudWatch for monitoring
3. **Prisma Operations Logger** (`prisma-operations-logger.ts`) - Wraps Prisma operations with logging and metrics
4. **Lambda Monitoring Middleware** (`lambda-monitoring-middleware.ts`) - Wraps Lambda handlers with monitoring

## Components

### 1. Database Operation Logger

Provides structured logging for all database operations.

**Features:**
- Logs CREATE, READ, UPDATE, DELETE, QUERY, TRANSACTION, and BATCH operations
- Tracks operation duration and result status
- Logs rows affected/returned
- Handles connection pool metrics
- Logs transaction lifecycle (start, commit, rollback)
- Logs constraint violations and validation errors

**Usage:**

```typescript
import { getDatabaseOperationLogger, DatabaseOperationType } from '@/lib/database-operation-logger';

const dbLogger = getDatabaseOperationLogger();

// Log successful operation
dbLogger.logSuccess(
  DatabaseOperationType.CREATE,
  'User',
  150, // duration in ms
  1,   // rows affected
  { userId: '123' }
);

// Log failed operation
dbLogger.logError(
  DatabaseOperationType.UPDATE,
  'User',
  200,
  new Error('Constraint violation'),
  { userId: '123' }
);

// Log transaction
dbLogger.logTransactionStart('txn_123', { operation: 'bulk_update' });
// ... perform operations ...
dbLogger.logTransactionCommit('txn_123', 500, { operation: 'bulk_update' });
```

### 2. CloudWatch Metrics Service

Emits metrics to CloudWatch for real-time monitoring and alerting.

**Metrics Emitted:**
- `DatabaseOperationDuration` - Duration of database operations
- `DatabaseOperationStatus` - Success/failure count
- `DatabaseRowsAffected` - Number of rows affected
- `QueryDuration` - Query execution time
- `QueryRowsReturned` - Number of rows returned
- `DatabaseError` - Error count by type
- `ConnectionPoolActiveConnections` - Active connections
- `ConnectionPoolIdleConnections` - Idle connections
- `ConnectionPoolUtilization` - Pool utilization percentage
- `OperationLatency` - Operation latency
- `TransactionDuration` - Transaction execution time
- `BatchOperationDuration` - Batch operation duration
- `BatchOperationThroughput` - Items processed per second

**Usage:**

```typescript
import { getCloudWatchMetricsService } from '@/lib/cloudwatch-metrics-service';

const metricsService = getCloudWatchMetricsService();

// Record database operation
metricsService.recordDatabaseOperation(
  'CREATE',
  'User',
  150,  // duration
  true, // success
  1     // rows affected
);

// Record query performance
metricsService.recordQueryPerformance(
  'SELECT * FROM users WHERE id = ?',
  50,  // duration
  1    // rows returned
);

// Record error
metricsService.recordError('ConstraintViolation', 'UPDATE', 'User');

// Record connection pool metrics
metricsService.recordConnectionPoolMetrics(
  5,   // active connections
  10,  // idle connections
  15   // total connections
);

// Record batch operation
metricsService.recordBatchOperation(
  'CREATE',
  'User',
  1000,  // item count
  5000,  // duration
  true   // success
);
```

### 3. Prisma Operations Logger

Wraps Prisma operations with automatic logging and metrics collection.

**Usage:**

```typescript
import { getPrismaOperationsLogger } from '@/lib/prisma-operations-logger';

const prismaLogger = getPrismaOperationsLogger();

// Log create operation
const user = await prismaLogger.logCreate(
  'User',
  () => prisma.user.create({ data: { email: 'test@example.com' } }),
  { userId: '123' }
);

// Log read operation
const users = await prismaLogger.logRead(
  'User',
  () => prisma.user.findMany(),
  { operation: 'list_users' }
);

// Log update operation
const updated = await prismaLogger.logUpdate(
  'User',
  () => prisma.user.update({ where: { id: 1 }, data: { name: 'John' } }),
  { userId: '123' }
);

// Log delete operation
await prismaLogger.logDelete(
  'User',
  () => prisma.user.delete({ where: { id: 1 } }),
  { userId: '123' }
);

// Log batch operation
const created = await prismaLogger.logBatch(
  'User',
  'CREATE',
  1000,
  () => prisma.user.createMany({ data: users }),
  { operation: 'bulk_import' }
);

// Log connection pool metrics
prismaLogger.logConnectionPoolMetrics(5, 10, 15);

// Log data validation
prismaLogger.logDataValidation('User', true, undefined, { operation: 'validate' });

// Log constraint violation
prismaLogger.logConstraintViolation(
  'User',
  'unique_email',
  'test@example.com',
  { operation: 'create' }
);
```

### 4. Lambda Monitoring Middleware

Wraps Lambda handlers with automatic request/response logging and metrics.

**Usage:**

```typescript
import { withMonitoring } from '@/lib/lambda-monitoring-middleware';

const handler = async (event: APIGatewayProxyEventV2, context: Context) => {
  // Your handler logic
  return {
    statusCode: 200,
    body: JSON.stringify({ message: 'Success' }),
  };
};

export const lambdaHandler = withMonitoring(handler, 'therapist-profile');
```

**Or with manual middleware:**

```typescript
import { createMonitoringMiddleware } from '@/lib/lambda-monitoring-middleware';

const middleware = createMonitoringMiddleware('therapist-profile');

const handler = async (event: APIGatewayProxyEventV2, context: Context) => {
  // Wrap database operations
  const user = await middleware.wrapDatabaseOperation(
    'get_therapist',
    'User',
    () => prisma.user.findUnique({ where: { id: 1 } }),
    'READ'
  );

  return {
    statusCode: 200,
    body: JSON.stringify(user),
  };
};

export const lambdaHandler = middleware.wrap(handler, 'therapist-profile');
```

## Prisma Service Integration

The Prisma service automatically integrates logging and metrics:

```typescript
import { getPrisma, executeTransaction } from '@/lib/prisma-service';

// Get Prisma client with logging/metrics enabled
const prisma = getPrisma();

// Execute transaction with logging
const result = await executeTransaction(
  async (prisma) => {
    // Your transaction logic
    return await prisma.user.create({ data: { email: 'test@example.com' } });
  },
  'create_user_transaction'
);

// Health check with logging/metrics
const isHealthy = await checkDatabaseHealth();
```

## CloudWatch Dashboard

Create a CloudWatch dashboard for monitoring:

```typescript
import { createDatabaseMonitoringDashboard } from '@/lib/cloudwatch-dashboard-config';
import { CloudWatchClient, PutDashboardCommand } from '@aws-sdk/client-cloudwatch';

const cloudwatch = new CloudWatchClient();
const dashboard = createDatabaseMonitoringDashboard();

const command = new PutDashboardCommand({
  DashboardName: 'BedrockHealth-Database-Monitoring',
  DashboardBody: JSON.stringify(dashboard),
});

await cloudwatch.send(command);
```

## CloudWatch Alarms

Set up alarms for critical metrics:

```typescript
import { getRecommendedAlarms } from '@/lib/cloudwatch-dashboard-config';
import { CloudWatchClient, PutMetricAlarmCommand } from '@aws-sdk/client-cloudwatch';

const cloudwatch = new CloudWatchClient();
const alarms = getRecommendedAlarms('BedrockHealth/Database', 'arn:aws:sns:...');

for (const alarm of alarms) {
  const command = new PutMetricAlarmCommand({
    AlarmName: alarm.name,
    MetricName: alarm.metricName,
    Namespace: alarm.namespace,
    Statistic: alarm.statistic,
    Period: alarm.period,
    EvaluationPeriods: alarm.evaluationPeriods,
    Threshold: alarm.threshold,
    ComparisonOperator: alarm.comparisonOperator,
    AlarmActions: alarm.alarmActions,
    TreatMissingData: alarm.treatMissingData,
  });

  await cloudwatch.send(command);
}
```

## Environment Variables

Configure logging and metrics with environment variables:

```bash
# Logging level (DEBUG, INFO, WARN, ERROR)
LOG_LEVEL=INFO

# AWS Region for CloudWatch
AWS_REGION=us-east-1

# Node environment
NODE_ENV=production
```

## Best Practices

1. **Always wrap database operations** - Use the Prisma Operations Logger to ensure all operations are logged and metriced
2. **Use meaningful context** - Include relevant context (userId, operation name, etc.) in log entries
3. **Monitor slow queries** - Set up alerts for queries exceeding 1000ms
4. **Track error rates** - Monitor error metrics to catch issues early
5. **Monitor connection pool** - Watch connection pool utilization to prevent exhaustion
6. **Batch operations** - Use batch operation logging for bulk imports/updates
7. **Transaction monitoring** - Log transaction lifecycle for debugging
8. **Periodic flush** - Metrics are automatically flushed every 5 seconds or when buffer is full

## Troubleshooting

### Metrics not appearing in CloudWatch

1. Check AWS credentials and permissions
2. Verify CloudWatch API is accessible
3. Check LOG_LEVEL environment variable
4. Ensure metrics service is initialized before use

### High latency in logs

1. Check database connection pool utilization
2. Review slow query logs
3. Check for constraint violations
4. Monitor transaction duration

### Missing metrics

1. Ensure operations are wrapped with logging/metrics
2. Check CloudWatch namespace configuration
3. Verify metrics buffer is being flushed
4. Check CloudWatch API rate limits

## Performance Considerations

- Metrics are buffered and flushed asynchronously
- Logging is non-blocking
- Connection pool metrics are sampled periodically
- Slow query detection uses 1000ms threshold (configurable)
- Metrics retention is 24 hours by default

## Security

- All database credentials are managed via AWS Secrets Manager
- CloudWatch metrics do not contain sensitive data
- Logs are structured and can be filtered by requestId
- SSL/TLS encryption is enforced for database connections
