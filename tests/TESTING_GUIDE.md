# Unified Testing Guide

This guide covers the consolidated test infrastructure for the telehealth platform.

## Overview

The testing infrastructure has been unified to provide consistent, reliable, and maintainable tests across all components. The system supports three types of tests:

- **Unit Tests**: Test individual functions and components in isolation
- **Integration Tests**: Test API endpoints and cross-service interactions  
- **End-to-End Tests**: Test complete user workflows

## Quick Start

```bash
# Install dependencies
npm install

# Run health check
npm run test:health

# Run all tests
npm run test:all

# Run specific test types
npm run test:unit
npm run test:integration
npm run test:e2e

# Run with coverage
npm run test:coverage

# Run in watch mode
npm run test:watch
```

## Test Structure

```
tests/
├── unit/                    # Unit tests
│   ├── shared/             # Shared infrastructure tests
│   │   ├── config.test.ts
│   │   └── error-handler.test.ts
│   └── lambdas/            # Lambda function tests
│       └── doctor-basic-info.test.ts
├── integration/            # Integration tests
│   └── api-consistency.test.ts
├── e2e/                    # End-to-end tests
│   └── doctor-workflow.test.ts
├── helpers/                # Shared test utilities
│   ├── test-data.ts       # Test data factories
│   ├── database.ts        # Database test helpers
│   └── api-client.ts      # API test client
├── config/                 # Test configuration
│   ├── jest.config.js     # Jest configuration
│   └── setup.ts           # Global test setup
└── test-runner.ts         # Unified test runner
```

## Writing Tests

### Unit Tests

Unit tests focus on individual functions and components:

```typescript
import { describe, it, expect } from '@jest/globals';
import { TestDataFactory } from '@tests/helpers';

describe('Doctor Validation', () => {
  it('should validate email format', () => {
    const doctor = TestDataFactory.createDoctor({
      email: 'invalid-email'
    });
    
    const isValid = validateEmail(doctor.email);
    expect(isValid).toBe(false);
  });
});
```

### Integration Tests

Integration tests validate API interactions:

```typescript
import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { TestDataFactory, DatabaseTestHelper, ApiTestClient } from '@tests/helpers';

describe('Doctor API Integration', () => {
  let dbHelper: DatabaseTestHelper;
  let apiClient: ApiTestClient;

  beforeAll(async () => {
    dbHelper = new DatabaseTestHelper();
    apiClient = new ApiTestClient();
    await dbHelper.createTablesIfNotExist();
  });

  it('should create and retrieve doctor', async () => {
    const doctorData = TestDataFactory.createDoctor();
    
    const createResponse = await apiClient.createDoctor(doctorData);
    expect(createResponse.status).toBe(201);
    
    const getResponse = await apiClient.getDoctor(createResponse.data.data.doctorId);
    expect(getResponse.status).toBe(200);
  });
});
```

### End-to-End Tests

E2E tests validate complete user workflows:

```typescript
import { describe, it, expect } from '@jest/globals';
import { TestDataFactory, ApiTestClient } from '@tests/helpers';

describe('Doctor Onboarding Workflow', () => {
  it('should complete full doctor registration', async () => {
    const apiClient = new ApiTestClient();
    
    // Step 1: Create doctor
    const doctorData = TestDataFactory.createDoctor();
    const doctorResponse = await apiClient.createDoctor(doctorData);
    
    // Step 2: Add services
    const serviceData = TestDataFactory.createConsultationService(doctorId);
    const serviceResponse = await apiClient.createConsultationService(doctorId, serviceData);
    
    // Step 3: Set availability
    const availabilityData = TestDataFactory.createDoctorAvailability(doctorId);
    const availabilityResponse = await apiClient.createDoctorAvailability(doctorId, availabilityData);
    
    // Verify complete setup
    expect(doctorResponse.status).toBe(201);
    expect(serviceResponse.status).toBe(201);
    expect(availabilityResponse.status).toBe(201);
  });
});
```

## Test Data Management

### Test Data Factory

Use the `TestDataFactory` to create consistent test data:

```typescript
import { TestDataFactory } from '@tests/helpers';

// Create single doctor
const doctor = TestDataFactory.createDoctor();

// Create doctor with overrides
const specialist = TestDataFactory.createDoctor({
  specialization: 'Cardiology',
  yearsOfExperience: 15
});

// Create multiple doctors
const doctors = TestDataFactory.createMultipleDoctors(5);
```

### Database Helper

Use the `DatabaseTestHelper` for database operations:

```typescript
import { DatabaseTestHelper } from '@tests/helpers';

const dbHelper = new DatabaseTestHelper();

// Setup tables
await dbHelper.createTablesIfNotExist();

// Seed data
await dbHelper.seedDoctor(doctor);
await dbHelper.seedPatient(patient);

// Cleanup
await dbHelper.cleanupAllTables();
```

### API Client

Use the `ApiTestClient` for API interactions:

```typescript
import { ApiTestClient } from '@tests/helpers';

const apiClient = new ApiTestClient();

// Wait for API to be ready
await apiClient.waitForApiReady();

// Make API calls
const response = await apiClient.createDoctor(doctorData);
const doctor = await apiClient.getDoctor(doctorId);
```

## Test Configuration

### Environment Variables

Set these environment variables for testing:

```bash
# DynamoDB endpoint for local testing
DYNAMODB_ENDPOINT=http://localhost:8000

# AWS region
AWS_REGION=us-east-1

# API endpoint for integration tests
API_ENDPOINT=http://localhost:8080

# Test database table names
DOCTOR_BASIC_INFO_TABLE=DoctorBasicInfo-test
DOCTOR_PROFILE_TABLE=DoctorProfile-test
CONSULTATION_SERVICES_TABLE=ConsultationServices-test
DOCTOR_AVAILABILITY_TABLE=DoctorAvailability-test
PATIENTS_TABLE=Patients-test
APPOINTMENTS_TABLE=Appointments-test
```

### Jest Configuration

The unified Jest configuration supports:

- TypeScript compilation with ts-jest
- Multiple test projects (unit, integration, e2e)
- Coverage reporting
- Custom test timeouts
- Module path mapping

## Best Practices

### Test Organization

1. **Group related tests** using `describe` blocks
2. **Use descriptive test names** that explain what is being tested
3. **Follow AAA pattern**: Arrange, Act, Assert
4. **Keep tests independent** - each test should be able to run in isolation

### Test Data

1. **Use factories** for creating test data
2. **Clean up after tests** to prevent data pollution
3. **Use realistic data** that matches production patterns
4. **Avoid hardcoded values** - use variables and constants

### Assertions

1. **Be specific** in assertions - test exact values when possible
2. **Test both success and failure cases**
3. **Validate error messages and codes**
4. **Check response structure** not just status codes

### Performance

1. **Keep unit tests fast** (< 100ms each)
2. **Limit integration test scope** to essential interactions
3. **Use test doubles** when appropriate to reduce dependencies
4. **Run expensive tests in CI only** if needed

## Troubleshooting

### Common Issues

#### Tests Hanging
- Check for unclosed database connections
- Ensure proper cleanup in `afterEach`/`afterAll`
- Use `--forceExit` flag if needed

#### Database Connection Errors
- Verify DynamoDB Local is running
- Check `DYNAMODB_ENDPOINT` environment variable
- Ensure tables are created before tests run

#### API Connection Errors
- Verify local development server is running
- Check `API_ENDPOINT` environment variable
- Use `apiClient.waitForApiReady()` before tests

#### Flaky Tests
- Add proper wait conditions
- Increase test timeouts if needed
- Check for race conditions in async operations

### Debug Mode

Run tests with verbose output:

```bash
npm run test:all -- --verbose
```

Run specific test pattern:

```bash
npm run test:all -- --testNamePattern="doctor creation"
```

Run with coverage:

```bash
npm run test:coverage
```

## Migration from Old Tests

If migrating from the old test structure:

1. **Move unit tests** from `src/lambdas/*/tests/unit/` to `tests/unit/lambdas/`
2. **Consolidate integration tests** into `tests/integration/`
3. **Update imports** to use `@tests/helpers`
4. **Replace custom test utilities** with unified helpers
5. **Update test scripts** in package.json

## Continuous Integration

For CI/CD pipelines:

```yaml
# Example GitHub Actions workflow
- name: Run Tests
  run: |
    npm run test:health
    npm run test:coverage
    
- name: Upload Coverage
  uses: codecov/codecov-action@v1
  with:
    file: ./coverage/lcov.info
```

## Contributing

When adding new tests:

1. Follow the established patterns in existing tests
2. Add appropriate test data to factories
3. Update this guide if adding new testing patterns
4. Ensure tests pass in CI environment
5. Add tests for both success and error scenarios