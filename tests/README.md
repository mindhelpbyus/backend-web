# Unified Test Infrastructure

This directory contains the consolidated test infrastructure for the telehealth platform, providing a unified approach to testing all APIs and components.

## Structure

```
tests/
├── unit/                    # Unit tests for individual components
│   ├── shared/             # Tests for shared infrastructure
│   └── lambdas/            # Tests for Lambda functions
├── integration/            # Integration tests for API interactions
├── e2e/                    # End-to-end workflow tests
├── fixtures/               # Shared test data and fixtures
├── helpers/                # Shared test utilities and helpers
└── config/                 # Test configuration and setup
```

## Test Categories

### Unit Tests
- Test individual functions and components in isolation
- Focus on business logic and validation
- Fast execution with minimal dependencies

### Integration Tests
- Test API endpoints and cross-service interactions
- Validate data consistency across services
- Test error scenarios and edge cases

### End-to-End Tests
- Test complete user workflows
- Validate system behavior from user perspective
- Test critical business processes

## Running Tests

```bash
# Run all tests
npm test

# Run specific test categories
npm run test:unit
npm run test:integration
npm run test:e2e

# Run tests with coverage
npm run test:coverage

# Run tests in watch mode
npm run test:watch
```

## Test Data Management

All test data is managed through shared fixtures and helpers to ensure consistency across test suites. Test data is automatically seeded and cleaned up between test runs.

## Configuration

Test configuration is centralized in the `config/` directory, providing consistent setup for all test environments.