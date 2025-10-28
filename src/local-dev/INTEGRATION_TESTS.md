# Integration Tests for Local Development Infrastructure

This document describes the comprehensive integration testing system for the local development infrastructure.

## Overview

The integration testing system validates the complete local development workflow including:

1. **Stack Startup and Initialization** (Task 12.1)
   - Complete local development stack startup
   - Service health validation
   - API endpoint accessibility
   - Hot-swap functionality with real code changes

2. **Data Consistency and Integrity** (Task 12.2)
   - Referential integrity across normalized tables
   - Test data seeding and reset functionality
   - API validation and error handling
   - Schema validation

## Test Components

### 1. Integration Test Runner (`integration-tests.ts`)

Tests the complete local development workflow:

- **Stack Startup**: Validates entire stack initialization within 30 seconds
- **API Endpoints**: Tests all normalized doctor API endpoints through local environment
- **Hot-Swap**: Verifies hot-swap functionality with real code changes (< 10 seconds)
- **Service Health**: Ensures all services are accessible and responding

### 2. Data Integrity Validator (`data-integrity-validator.ts`)

Validates data consistency and integrity:

- **Referential Integrity**: Checks relationships between normalized tables
- **Data Consistency**: Validates data within tables (ratings, required fields, etc.)
- **Business Constraints**: Enforces business rules (unique names, rating consistency)
- **API Error Handling**: Tests error scenarios and validation

### 3. Comprehensive Test Runner (`comprehensive-test-runner.ts`)

Orchestrates all tests and generates comprehensive reports:

- Runs both integration and data integrity tests
- Generates detailed HTML, JSON, and console reports
- Provides performance metrics and summaries
- Supports partial test execution

## Usage

### Running Tests

```bash
# Run all integration tests
npm run test:integration

# Run data integrity tests only
npm run test:integrity

# Run comprehensive test suite
npm run test:comprehensive

# Run with verbose output
npm run test:comprehensive -- --verbose

# Generate HTML report
npm run test:comprehensive -- --format=html --output=./reports/test-report.html
```

### Command Line Options

- `integration` - Run integration tests only
- `integrity` - Run data integrity tests only  
- `all` - Run comprehensive test suite (default)
- `--format=html|json|console` - Output format
- `--output=<file>` - Save report to file
- `--verbose` - Enable verbose logging

### Prerequisites

Before running tests, ensure:

1. Local development stack is not running (tests will start/stop it)
2. Docker is running and accessible
3. All required dependencies are installed
4. Ports 3000, 3001, 8000, 8080 are available

## Test Categories

### Stack Startup Tests
- Service initialization and health checks
- Dependency resolution and startup ordering
- Service URL accessibility
- Configuration validation

### API Endpoint Tests
- CRUD operations on all normalized doctor endpoints
- Response schema validation
- Performance benchmarking
- Error handling and status codes

### Hot-Swap Tests
- File change detection
- Incremental builds
- Zero-downtime deployment
- API functionality after hot-swap

### Data Integrity Tests
- Referential integrity across tables
- Data validation and constraints
- Business rule enforcement
- Orphaned record detection

### API Validation Tests
- Error handling scenarios
- Invalid input validation
- Non-existent resource handling
- Schema compliance

### Data Seeding Tests
- Multiple data set seeding (basic, comprehensive, edge-cases)
- Data validation after seeding
- Complete data reset functionality
- Referential integrity maintenance

## Report Generation

### Console Report
```
═══════════════════════════════════════════════════════════════
           COMPREHENSIVE TEST SUITE REPORT
═══════════════════════════════════════════════════════════════
Generated: 2024-03-15T10:30:00.000Z
Total Execution Time: 45000ms
Overall Status: ✅ PASSED
Success Rate: 95.2% (40/42)

TEST CATEGORIES:
  Stack Startup:           ✅ PASS
  API Endpoints:           ✅ PASS
  Hot-Swap Functionality:  ✅ PASS
  Data Integrity:          ✅ PASS
  API Validation:          ✅ PASS
  Data Seeding & Reset:    ✅ PASS
```

### HTML Report
Generates a comprehensive HTML report with:
- Interactive test results
- Performance metrics
- Detailed failure information
- Visual status indicators

### JSON Report
Machine-readable format for CI/CD integration and automated analysis.

## Performance Metrics

The test suite tracks:
- **Total execution time** - Complete test suite duration
- **Individual test times** - Per-test performance
- **API response times** - Endpoint performance
- **Hot-swap times** - Build and deployment speed
- **Data validation speed** - Records processed per second

## Error Handling

Tests validate proper error handling for:
- Invalid API requests (400 Bad Request)
- Non-existent resources (404 Not Found)
- Missing required fields
- Invalid data types and formats
- Referential integrity violations

## Integration with CI/CD

The test suite can be integrated into CI/CD pipelines:

```yaml
# Example GitHub Actions workflow
- name: Run Integration Tests
  run: |
    npm run test:comprehensive -- --format=json --output=./reports/test-results.json
    
- name: Upload Test Results
  uses: actions/upload-artifact@v2
  with:
    name: test-results
    path: ./reports/test-results.json
```

## Troubleshooting

### Common Issues

1. **Port conflicts**: Ensure ports 3000, 3001, 8000, 8080 are available
2. **Docker not running**: Start Docker before running tests
3. **Permission errors**: Ensure scripts have execute permissions
4. **Timeout errors**: Increase timeout values in test configuration

### Debug Mode

Enable debug logging:
```bash
LOG_LEVEL=debug npm run test:comprehensive -- --verbose
```

### Manual Validation

If tests fail, manually validate:
1. Stack startup: `npm run dev:start`
2. API health: `curl http://localhost:3001/health`
3. DynamoDB: `curl http://localhost:8000/`
4. Service status: `npm run dev:status`

## Requirements Mapping

This testing system fulfills the following requirements:

- **Requirement 1.1, 1.2**: Complete local development stack validation
- **Requirement 4.1**: Hot-swap functionality testing
- **Requirement 5.1**: API endpoint validation through local environment
- **Requirement 5.4**: API validation and error handling
- **Requirement 7.3**: Data consistency and integrity validation

## Future Enhancements

Potential improvements:
- Load testing capabilities
- Performance regression detection
- Automated test data generation
- Integration with monitoring systems
- Parallel test execution
- Test result trending and analysis