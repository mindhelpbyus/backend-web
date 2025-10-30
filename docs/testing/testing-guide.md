# Testing Guide

This comprehensive guide covers all aspects of testing the Telehealth API, from unit tests to end-to-end integration testing, performance benchmarking, and automated validation workflows.

## Table of Contents

1. [Testing Overview](#testing-overview)
2. [Test Categories](#test-categories)
3. [Local Testing Setup](#local-testing-setup)
4. [Unit Testing](#unit-testing)
5. [Integration Testing](#integration-testing)
6. [API Testing](#api-testing)
7. [Performance Testing](#performance-testing)
8. [End-to-End Testing](#end-to-end-testing)
9. [Test Data Management](#test-data-management)
10. [Continuous Integration](#continuous-integration)

## Testing Overview

The Telehealth API testing strategy follows a comprehensive approach with multiple layers of testing to ensure reliability, performance, and correctness.

### Testing Pyramid

```
    ┌─────────────────┐
    │   E2E Tests     │  ← Few, high-level workflow tests
    │                 │
    ├─────────────────┤
    │ Integration     │  ← API endpoint and service integration
    │ Tests           │
    ├─────────────────┤
    │   Unit Tests    │  ← Many, fast, isolated component tests
    │                 │
    └─────────────────┘
```

### Testing Principles

- **Fast Feedback**: Unit tests provide immediate feedback
- **Realistic Testing**: Integration tests use real services (local DynamoDB)
- **Comprehensive Coverage**: All API endpoints and business logic tested
- **Data Integrity**: Referential integrity and business rules validated
- **Performance Validation**: Response times and throughput monitored
- **Automated Validation**: Continuous testing in development workflow

## Test Categories

### 1. Unit Tests
- **Scope**: Individual functions and components
- **Environment**: Isolated with mocks
- **Speed**: Very fast (< 1s per test)
- **Coverage**: Business logic, validation, utilities

### 2. Integration Tests
- **Scope**: API endpoints with real database
- **Environment**: Local DynamoDB, SAM Local
- **Speed**: Fast (< 5s per test suite)
- **Coverage**: CRUD operations, data consistency

### 3. API Tests
- **Scope**: Complete API workflows
- **Environment**: Full local development stack
- **Speed**: Medium (< 30s per test suite)
- **Coverage**: Authentication, authorization, error handling

### 4. Performance Tests
- **Scope**: Load testing and benchmarking
- **Environment**: Local or staging
- **Speed**: Slow (minutes)
- **Coverage**: Response times, throughput, resource usage

### 5. End-to-End Tests
- **Scope**: Complete user workflows
- **Environment**: Full application stack
- **Speed**: Slow (minutes)
- **Coverage**: Critical business processes

## Local Testing Setup

### Prerequisites

Ensure your local development environment is set up:

```bash
# Start local development stack
npm run dev:start

# Verify services are running
npm run dev:status
```

### Test Environment Configuration

The testing system uses isolated test configurations:

```bash
# Test environment uses separate ports
NODE_ENV=test npm run dev:start

# Test configuration in src/local-dev/config/test.env
PROXY_PORT=3101
DYNAMODB_PORT=8100
LOG_LEVEL=warn
```

## Unit Testing

### Running Unit Tests

```bash
# Run all unit tests
npm test

# Run tests in watch mode
npm run test:watch

# Run tests with coverage
npm run test:coverage

# Run specific test file
npm test -- doctor-basic-info.test.ts
```

### Unit Test Structure

Unit tests are located alongside source code:

```
src/lambdas/doctor-basic-info/
├── src/
│   ├── handler.ts
│   └── validation.ts
├── tests/
│   ├── handler.test.ts
│   ├── validation.test.ts
│   └── test-helpers.ts
└── package.json
```

### Example Unit Test

```typescript
// src/lambdas/doctor-basic-info/tests/validation.test.ts
import { validateDoctorData } from '../src/validation';

describe('Doctor Data Validation', () => {
  test('should validate correct doctor data', () => {
    const validData = {
      firstName: 'John',
      lastName: 'Smith',
      email: 'john.smith@example.com',
      specialization: 'Cardiology'
    };

    const result = validateDoctorData(validData);
    expect(result.isValid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  test('should reject invalid email format', () => {
    const invalidData = {
      firstName: 'John',
      lastName: 'Smith',
      email: 'invalid-email',
      specialization: 'Cardiology'
    };

    const result = validateDoctorData(invalidData);
    expect(result.isValid).toBe(false);
    expect(result.errors).toContain('Invalid email format');
  });
});
```

### Test Coverage

Maintain high test coverage for critical components:

```bash
# Generate coverage report
npm run test:coverage

# View coverage report
open coverage/lcov-report/index.html
```

**Coverage Targets:**
- **Business Logic**: 90%+ coverage
- **Validation Functions**: 95%+ coverage
- **API Handlers**: 80%+ coverage
- **Utility Functions**: 85%+ coverage

## Integration Testing

### Running Integration Tests

```bash
# Run integration tests (requires local stack)
npm run test:integration

# Run full integration test suite
npm run test:integration:full

# Run data integrity tests
npm run test:integrity
```

### Integration Test Features

- **Real Database**: Tests against local DynamoDB
- **Complete API Stack**: Full request/response cycle
- **Data Consistency**: Referential integrity validation
- **Error Scenarios**: Invalid data and edge cases
- **Performance Metrics**: Response time tracking

### Example Integration Test

```typescript
// tests/integration/doctor-basic-info.test.ts
import { APIValidator } from '../../src/local-dev/api-validator';

describe('Doctor Basic Info API Integration', () => {
  let validator: APIValidator;

  beforeAll(async () => {
    validator = new APIValidator('http://localhost:3001');
    await validator.authenticate();
  });

  test('should create and retrieve doctor', async () => {
    // Create doctor
    const createResponse = await validator.post('/doctors/basic', {
      firstName: 'John',
      lastName: 'Smith',
      email: 'john.smith@example.com',
      specialization: 'Cardiology'
    });

    expect(createResponse.status).toBe(201);
    expect(createResponse.data.doctorId).toBeDefined();

    // Retrieve doctor
    const getResponse = await validator.get(`/doctors/basic/${createResponse.data.doctorId}`);
    
    expect(getResponse.status).toBe(200);
    expect(getResponse.data.firstName).toBe('John');
    expect(getResponse.data.lastName).toBe('Smith');
  });
});
```

### Data Integrity Testing

```bash
# Run comprehensive data integrity validation
npm run test:integrity

# Test specific integrity rules
npm run test:integrity -- --suite referential-integrity
npm run test:integrity -- --suite business-rules
```

## API Testing

### Interactive API Testing

Use the API Explorer for manual testing:

```bash
# Start local development stack
npm run dev:start

# Open API Explorer
open http://localhost:8080
```

### Automated API Validation

```bash
# Run comprehensive API validation
npm run dev:validate

# Run specific test suites
npm run dev:validate -- --suite basic-info
npm run dev:validate -- --suite profile
npm run dev:validate -- --suite services
npm run dev:validate -- --suite availability
npm run dev:validate -- --suite aggregation
```

### API Test Scenarios

#### Authentication Testing
```bash
# Test user registration and login
curl -X POST http://localhost:3001/auth/signup \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"Test123!"}'

curl -X POST http://localhost:3001/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"Test123!"}'
```

#### CRUD Operations Testing
```bash
# Create doctor
curl -X POST http://localhost:3001/doctors/basic \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"firstName":"John","lastName":"Smith","email":"john@example.com"}'

# Get all doctors
curl -H "Authorization: Bearer <token>" http://localhost:3001/doctors/basic

# Update doctor
curl -X PUT http://localhost:3001/doctors/basic/<doctorId> \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"firstName":"John","lastName":"Doe"}'

# Delete doctor
curl -X DELETE http://localhost:3001/doctors/basic/<doctorId> \
  -H "Authorization: Bearer <token>"
```

#### Error Handling Testing
```bash
# Test invalid data
curl -X POST http://localhost:3001/doctors/basic \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"firstName":"","email":"invalid-email"}'

# Test unauthorized access
curl http://localhost:3001/doctors/basic

# Test non-existent resource
curl -H "Authorization: Bearer <token>" http://localhost:3001/doctors/basic/non-existent-id
```

## Performance Testing

### Running Performance Tests

```bash
# Run performance benchmarks
npm run dev:benchmark

# Test specific endpoints
npm run dev:benchmark -- --endpoint /doctors/basic
npm run dev:benchmark -- --endpoint /doctors/aggregated/{doctorId}

# Load testing with custom parameters
npm run dev:load-test -- --concurrent 10 --duration 60s --requests 1000
```

### Performance Metrics

The system tracks:
- **Response Time**: Average, median, 95th percentile, 99th percentile
- **Throughput**: Requests per second
- **Error Rate**: Percentage of failed requests
- **Memory Usage**: Lambda function memory consumption
- **Database Performance**: Query execution times

### Performance Thresholds

| Metric | Threshold | Action |
|--------|-----------|---------|
| Response Time | < 500ms | Pass |
| Response Time | 500ms - 1s | Warning |
| Response Time | > 1s | Fail |
| Error Rate | < 1% | Pass |
| Error Rate | 1% - 5% | Warning |
| Error Rate | > 5% | Fail |
| Throughput | > 100 req/s | Pass |

### Regression Testing

```bash
# Save current performance as baseline
npm run dev:benchmark -- --save-baseline

# Run regression test against baseline
npm run dev:regression

# Custom regression tolerances
npm run dev:regression -- --response-time-tolerance 15 --throughput-tolerance 10
```

## End-to-End Testing

### E2E Test Scenarios

#### Complete Doctor Onboarding
```bash
# Run complete onboarding test
npm run test:e2e -- --scenario doctor-onboarding
```

This test covers:
1. Create doctor basic information
2. Add detailed profile
3. Set up consultation services
4. Configure availability schedule
5. Verify aggregated data
6. Test search functionality

#### Patient Booking Flow
```bash
# Run patient booking test
npm run test:e2e -- --scenario patient-booking
```

This test covers:
1. Search for available doctors
2. View doctor details
3. Check availability
4. Book appointment
5. Confirm booking

### Custom E2E Tests

Create custom end-to-end test scenarios:

```typescript
// tests/e2e/custom-workflow.test.ts
import { E2ETestRunner } from '../helpers/e2e-runner';

describe('Custom Workflow', () => {
  let runner: E2ETestRunner;

  beforeAll(async () => {
    runner = new E2ETestRunner();
    await runner.initialize();
  });

  test('complete patient consultation workflow', async () => {
    // 1. Patient registration
    const patient = await runner.createPatient({
      firstName: 'Jane',
      lastName: 'Doe',
      email: 'jane.doe@example.com'
    });

    // 2. Search for doctors
    const doctors = await runner.searchDoctors({
      specialization: 'Cardiology',
      location: 'New York'
    });

    expect(doctors.length).toBeGreaterThan(0);

    // 3. Book appointment
    const appointment = await runner.bookAppointment({
      patientId: patient.id,
      doctorId: doctors[0].id,
      date: '2024-02-01',
      time: '10:00'
    });

    expect(appointment.status).toBe('confirmed');

    // 4. Verify appointment in both patient and doctor records
    const patientAppointments = await runner.getPatientAppointments(patient.id);
    const doctorAppointments = await runner.getDoctorAppointments(doctors[0].id);

    expect(patientAppointments).toContainEqual(expect.objectContaining({
      id: appointment.id
    }));
    expect(doctorAppointments).toContainEqual(expect.objectContaining({
      id: appointment.id
    }));
  });
});
```

## Test Data Management

### Test Data Scenarios

#### Basic Dataset
```bash
# Load basic test data (2 doctors, minimal data)
npm run dev:load-scenario basic
```

#### Comprehensive Dataset
```bash
# Load comprehensive test data (10 doctors, full profiles)
npm run dev:load-scenario comprehensive
```

#### Edge Cases Dataset
```bash
# Load edge cases test data (boundary conditions)
npm run dev:load-scenario edge-cases
```

### Custom Test Data

Create custom test data scenarios:

```javascript
// src/local-dev/test-data/custom-scenario.js
module.exports = {
  name: 'custom',
  description: 'Custom test scenario',
  doctors: [
    {
      doctorId: 'custom-doctor-1',
      firstName: 'Custom',
      lastName: 'Doctor',
      email: 'custom@example.com',
      specialization: 'Cardiology'
    }
  ],
  services: [
    {
      serviceId: 'custom-service-1',
      doctorId: 'custom-doctor-1',
      serviceName: 'Heart Consultation',
      price: 150,
      duration: 60
    }
  ]
};
```

### Data Reset and Cleanup

```bash
# Reset all data to empty state
npm run dev:reset-data

# Reset to default test data
npm run dev:reset-to-defaults

# Clear specific table
npm run dev:clear-table doctors-basic-info-local
```

## Test Reporting

### Report Formats

#### Console Report
```bash
npm run dev:validate

# Output:
# ✅ Doctor Basic Info Tests: 15/15 passed
# ✅ Doctor Profile Tests: 12/12 passed
# ✅ Consultation Services Tests: 10/10 passed
# ✅ Doctor Availability Tests: 8/8 passed
# ✅ Doctor Aggregation Tests: 5/5 passed
# 
# Total: 50/50 tests passed (100%)
# Duration: 2.3 seconds
```

#### HTML Report
```bash
# Generate HTML report
npm run dev:validate -- --format html --output ./reports

# Open report
open ./reports/validation-report-$(date +%Y%m%d).html
```

#### JSON Report
```bash
# Generate JSON report for CI/CD
npm run dev:validate -- --format json --output ./reports/results.json
```

#### JUnit XML Report
```bash
# Generate JUnit XML for CI/CD integration
npm run dev:validate -- --format junit --output ./reports/junit.xml
```

## Continuous Integration

### GitHub Actions Example

```yaml
# .github/workflows/test.yml
name: Test Suite
on: [push, pull_request]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - uses: actions/setup-node@v3
        with:
          node-version: '18'
      
      - name: Install dependencies
        run: npm install
      
      - name: Start local services
        run: npm run dev:start
      
      - name: Run unit tests
        run: npm test
      
      - name: Run integration tests
        run: npm run test:integration
      
      - name: Run API validation
        run: npm run dev:validate -- --format junit --output ./reports
      
      - name: Run performance tests
        run: npm run dev:benchmark
      
      - name: Upload test results
        uses: actions/upload-artifact@v3
        if: always()
        with:
          name: test-results
          path: reports/
      
      - name: Publish test results
        uses: dorny/test-reporter@v1
        if: always()
        with:
          name: Test Results
          path: reports/junit.xml
          reporter: java-junit
```

### Jenkins Pipeline Example

```groovy
pipeline {
    agent any
    stages {
        stage('Setup') {
            steps {
                sh 'npm install'
                sh 'npm run dev:start'
            }
        }
        stage('Unit Tests') {
            steps {
                sh 'npm test -- --coverage --ci'
            }
            post {
                always {
                    publishHTML([
                        allowMissing: false,
                        alwaysLinkToLastBuild: true,
                        keepAll: true,
                        reportDir: 'coverage/lcov-report',
                        reportFiles: 'index.html',
                        reportName: 'Coverage Report'
                    ])
                }
            }
        }
        stage('Integration Tests') {
            steps {
                sh 'npm run test:integration'
            }
        }
        stage('API Validation') {
            steps {
                sh 'npm run dev:validate -- --format junit --output ./reports'
            }
            post {
                always {
                    junit 'reports/junit.xml'
                }
            }
        }
        stage('Performance Tests') {
            steps {
                sh 'npm run dev:benchmark -- --format json --output ./reports'
            }
        }
    }
    post {
        always {
            archiveArtifacts artifacts: 'reports/*', fingerprint: true
        }
    }
}
```

## Best Practices

### Test Organization
- **Consistent Structure**: Follow established patterns for test organization
- **Clear Naming**: Use descriptive test names that explain the scenario
- **Isolated Tests**: Each test should be independent and repeatable
- **Fast Feedback**: Prioritize fast-running tests for development workflow

### Test Data Management
- **Consistent Data**: Use standardized test data across test suites
- **Clean State**: Reset data between test runs to ensure consistency
- **Realistic Data**: Use data that represents real-world scenarios
- **Edge Cases**: Include boundary conditions and error scenarios

### Performance Testing
- **Baseline Establishment**: Set performance baselines early in development
- **Regular Monitoring**: Run performance tests regularly to catch regressions
- **Realistic Load**: Use realistic load patterns for performance testing
- **Resource Monitoring**: Monitor system resources during performance tests

### CI/CD Integration
- **Automated Testing**: Run tests automatically on code changes
- **Fast Feedback**: Prioritize fast tests in CI pipeline
- **Comprehensive Coverage**: Include all test types in deployment pipeline
- **Quality Gates**: Block deployments on test failures

## Troubleshooting

### Common Issues

#### Test Environment Setup
```bash
# If tests fail due to environment issues
npm run dev:status
npm run dev:restart
npm run dev:validate
```

#### Database Connection Issues
```bash
# Check DynamoDB Local
curl http://localhost:8000/

# Reset test data
npm run dev:reset-data
npm run dev:load-scenario basic
```

#### Performance Test Issues
```bash
# Check system resources
docker stats

# Reduce load for testing
npm run dev:benchmark -- --requests 50 --concurrency 2
```

### Debug Mode

Enable debug logging for detailed test information:

```bash
# Debug unit tests
DEBUG=test npm test

# Debug integration tests
LOG_LEVEL=debug npm run test:integration

# Debug API validation
DEBUG=validation npm run dev:validate
```

---

**Next**: [API Testing](./api-testing.md) | [Integration Testing](./integration-testing.md) | [Performance Testing](./performance-testing.md)