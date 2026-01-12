# Performance Testing and Optimization Guide

## Overview

This guide covers comprehensive performance testing and optimization for the DynamoDB to RDS migration. It includes benchmarking, query optimization analysis, and connection pooling configuration.

## Performance Testing Components

### 1. Performance Benchmark (`performance-benchmark.ts`)

Measures actual system performance across various operations:

- **Doctor Creation**: Tests write performance with 50 iterations
- **Doctor Retrieval**: Tests read performance with 100 iterations
- **Doctor Listing**: Tests list operations with 50 iterations
- **Concurrent Operations**: Tests parallel requests (20 concurrent)
- **Data Consistency**: Tests write-read cycles (30 iterations)

#### Running the Benchmark

```bash
npm run perf:benchmark
```

#### Expected Output

```
📊 PERFORMANCE BENCHMARK REPORT
==================================================
Total Execution Time: 15234.56ms
Total Operations: 250
Total Errors: 2
Overall Success Rate: 99.20%

📈 Detailed Metrics:
Doctor Creation:
  Iterations: 50
  Success: 49, Errors: 1 (2.00%)
  Avg: 45.23ms
  Min: 32.15ms | Max: 89.45ms
  P95: 78.90ms | P99: 85.23ms
  Throughput: 22.15 ops/sec
```

### 2. Query Optimization Analysis (`query-optimization-analysis.ts`)

Analyzes critical queries and provides optimization recommendations:

- **Query Complexity Analysis**: O(1), O(log n), O(n) complexity assessment
- **Index Requirements**: Identifies necessary indexes for each query
- **Performance Targets**: Expected response times for each query
- **Optimization Tips**: Specific recommendations for each query

#### Running the Analysis

```bash
npm run perf:query-analysis
```

#### Key Queries Analyzed

1. **Find Doctor by ID** - O(1) - Primary key lookup
2. **List All Doctors** - O(n) - Full table scan with pagination
3. **Search Doctors by Specialization** - O(n) - Index-based search
4. **Search Doctors by Languages** - O(n) - Array/JSON search
5. **Find Appointments by Doctor and Date Range** - O(log n) - Range query
6. **Check Appointment Conflicts** - O(log n) - Conflict detection
7. **Find Clinical Notes by Client** - O(log n) - Composite index lookup
8. **Search Clinical Notes by Content** - O(n) - Full-text search
9. **Find User with Profile** - O(1) - JOIN with indexes
10. **Find Clients by Therapist** - O(log n) - Foreign key lookup

### 3. Connection Pooling Analysis (`connection-pooling-analysis.ts`)

Analyzes connection pooling configuration and provides scaling guidelines:

- **RDS Proxy Configuration**: Optimized for Lambda
- **Prisma Connection Pool**: ORM-level pooling
- **Performance Impact**: 80-90% improvement with pooling
- **Scaling Guidelines**: Based on Lambda concurrency

#### Running the Analysis

```bash
npm run perf:pooling-analysis
```

#### Configuration Recommendations

**RDS Proxy for Lambda:**
- Min Connections: 1
- Max Connections: 100
- Idle Timeout: 15 minutes
- Max Lifetime: 1 hour
- Connection Timeout: 30 seconds

**Prisma Connection Pool:**
- Min Connections: 2
- Max Connections: 10
- Idle Timeout: 10 minutes
- Max Lifetime: 30 minutes
- Connection Timeout: 10 seconds

### 4. Comprehensive Performance Test Suite (`run-performance-tests.ts`)

Runs all performance tests and generates a comprehensive report:

```bash
npm run perf:all
```

This will:
1. Run performance benchmark
2. Analyze query optimization
3. Analyze connection pooling
4. Generate recommendations
5. Save results to `tests/performance/results/`

## Performance Targets

### Response Time Targets

| Operation | Target | P95 | P99 |
|-----------|--------|-----|-----|
| Single Record Lookup | < 10ms | < 20ms | < 30ms |
| List with Pagination | < 100ms | < 150ms | < 200ms |
| Complex Search | < 200ms | < 300ms | < 400ms |
| Concurrent (20 parallel) | < 500ms | < 700ms | < 1000ms |
| Data Consistency (write-read) | < 50ms | < 75ms | < 100ms |

### Throughput Targets

| Operation | Target |
|-----------|--------|
| Doctor Creation | > 20 ops/sec |
| Doctor Retrieval | > 50 ops/sec |
| Doctor Listing | > 10 ops/sec |
| Concurrent Operations | > 40 ops/sec |
| Data Consistency | > 20 ops/sec |

### Error Rate Targets

| Metric | Target |
|--------|--------|
| Overall Success Rate | > 99% |
| Individual Operation Error Rate | < 1% |
| Connection Pool Exhaustion | < 0.1% |

## Indexing Strategy

### Recommended Indexes

#### Users Table
```sql
CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_role ON users(role);
CREATE INDEX idx_users_org_role ON users(organizationId, role, isActive);
```

#### Therapist Profiles Table
```sql
CREATE INDEX idx_therapist_user ON therapist_profiles(userId);
CREATE INDEX idx_therapist_specialization ON therapist_profiles(specialization);
CREATE INDEX idx_therapist_languages ON therapist_profiles USING GIN(languagesSpoken);
```

#### Client Profiles Table
```sql
CREATE INDEX idx_client_user ON client_profiles(userId);
CREATE INDEX idx_client_therapist ON client_profiles(assignedTherapistId);
CREATE INDEX idx_client_therapist_active ON client_profiles(assignedTherapistId, isActive);
```

#### Appointments Table
```sql
CREATE INDEX idx_appointment_therapist_time ON appointments(therapistId, startTime, endTime);
CREATE INDEX idx_appointment_client_time ON appointments(clientId, startTime);
CREATE INDEX idx_appointment_status_time ON appointments(status, startTime);
```

#### Clinical Notes Table
```sql
CREATE INDEX idx_clinical_note_client_date ON clinical_notes(clientId, createdAt);
CREATE INDEX idx_clinical_note_therapist_date ON clinical_notes(therapistId, createdAt);
CREATE INDEX idx_clinical_note_type ON clinical_notes(noteType);
CREATE INDEX idx_clinical_note_content ON clinical_notes USING GIN(to_tsvector('english', content));
```

## Connection Pooling Configuration

### Lambda Concurrency Scaling

```
1-10 concurrent Lambdas: 10-20 max connections
10-50 concurrent Lambdas: 20-50 max connections
50-100 concurrent Lambdas: 50-100 max connections
100+ concurrent Lambdas: Use RDS Proxy with auto-scaling
```

### Connection Pool Sizing Formula

```
max_connections = (lambda_concurrency * 2) / number_of_functions
```

Example:
- 100 concurrent Lambdas
- 5 Lambda functions
- max_connections = (100 * 2) / 5 = 40 connections per function

### Monitoring Thresholds

| Metric | Threshold | Action |
|--------|-----------|--------|
| Connection Pool Utilization | > 80% | Increase pool size |
| Connection Wait Time | > 100ms | Increase pool size or RDS capacity |
| Connection Errors | > 1% | Check pool configuration |
| Idle Connections | > 50% | Consider reducing pool size |

## Performance Optimization Checklist

### Database Level
- [ ] Create all recommended indexes
- [ ] Enable query statistics collection
- [ ] Configure slow query logging
- [ ] Set up CloudWatch monitoring
- [ ] Enable RDS Performance Insights
- [ ] Configure automated backups
- [ ] Enable Multi-AZ for high availability

### Application Level
- [ ] Implement connection pooling (RDS Proxy)
- [ ] Configure Prisma connection pool
- [ ] Implement application-level caching
- [ ] Use batch operations where possible
- [ ] Optimize N+1 query problems
- [ ] Implement query result pagination
- [ ] Use prepared statements

### Infrastructure Level
- [ ] Deploy RDS Proxy
- [ ] Configure Lambda provisioned concurrency
- [ ] Set up CloudWatch alarms
- [ ] Enable VPC Flow Logs
- [ ] Configure security groups properly
- [ ] Use IAM database authentication
- [ ] Enable encryption at rest and in transit

### Monitoring and Alerting
- [ ] Monitor query performance metrics
- [ ] Track connection pool metrics
- [ ] Monitor Lambda cold start times
- [ ] Track error rates and types
- [ ] Monitor database CPU and memory
- [ ] Track network latency
- [ ] Set up automated alerts

## Troubleshooting Performance Issues

### High Response Times

1. **Check Query Performance**
   ```bash
   npm run perf:query-analysis
   ```
   - Review slow queries
   - Check if indexes are being used
   - Consider query optimization

2. **Check Connection Pooling**
   ```bash
   npm run perf:pooling-analysis
   ```
   - Verify pool size is adequate
   - Check for connection exhaustion
   - Monitor connection wait times

3. **Check Database Metrics**
   - CPU utilization
   - Memory usage
   - Disk I/O
   - Network throughput

### High Error Rates

1. **Connection Errors**
   - Check RDS Proxy status
   - Verify security groups
   - Check connection pool configuration
   - Review CloudWatch logs

2. **Query Errors**
   - Check query syntax
   - Verify table and column names
   - Check data types
   - Review error logs

3. **Timeout Errors**
   - Increase timeout values
   - Optimize slow queries
   - Increase connection pool size
   - Check database performance

## Performance Comparison: RDS vs DynamoDB

### RDS with Connection Pooling
- **Pros**: Complex queries, transactions, relational integrity
- **Cons**: Connection management, cold start overhead
- **Best for**: Complex data relationships, ACID requirements
- **Performance**: 50-100ms average response time

### DynamoDB
- **Pros**: Serverless, no connection pooling, automatic scaling
- **Cons**: Limited query capabilities, higher per-request cost
- **Best for**: Simple key-value access, extreme scalability
- **Performance**: 10-50ms average response time (but limited functionality)

## Continuous Performance Monitoring

### Automated Performance Testing

Add to CI/CD pipeline:

```bash
# Run performance tests on every deployment
npm run perf:all

# Compare results with baseline
# Alert if performance degrades > 10%
```

### Performance Regression Detection

1. Establish baseline metrics
2. Run performance tests regularly
3. Compare against baseline
4. Alert on significant deviations
5. Investigate and optimize

### Performance Metrics to Track

- Average response time
- P95 and P99 response times
- Throughput (operations per second)
- Error rate
- Connection pool utilization
- Database CPU and memory
- Network latency
- Query execution time

## References

- [AWS RDS Performance Best Practices](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/CHAP_BestPractices.html)
- [RDS Proxy Documentation](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/rds-proxy.html)
- [Prisma Performance Optimization](https://www.prisma.io/docs/guides/performance-and-optimization)
- [PostgreSQL Query Optimization](https://www.postgresql.org/docs/current/sql-explain.html)
- [AWS Lambda Performance Optimization](https://docs.aws.amazon.com/lambda/latest/dg/best-practices.html)
