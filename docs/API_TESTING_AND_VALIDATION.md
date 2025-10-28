# API Testing and Validation Workflows

This guide provides comprehensive documentation for testing and validating the normalized doctor APIs using the local development infrastructure. It covers the API Explorer interface, test data management, automated validation workflows, and common development scenarios.

## Table of Contents

1. [API Explorer Overview](#api-explorer-overview)
2. [Test Data Management](#test-data-management)
3. [Automated Validation](#automated-validation)
4. [Manual Testing Workflows](#manual-testing-workflows)
5. [Common Development Scenarios](#common-development-scenarios)
6. [Performance Testing](#performance-testing)
7. [Error Testing and Edge Cases](#error-testing-and-edge-cases)
8. [Integration Testing](#integration-testing)
9. [Troubleshooting](#troubleshooting)

## API Explorer Overview

The API Explorer is a web-based interface for interactive API testing, accessible at http://localhost:8080 when the local development stack is running.

### Features

- **Interactive API Testing**: Test all endpoints with real-time request/response inspection
- **Environment Switching**: Toggle between local and AWS environments
- **Authentication Management**: Built-in token management for authenticated endpoints
- **Request History**: Track and replay previous requests
- **Schema Validation**: Automatic response schema validation
- **Performance Monitoring**: Real-time response time tracking

### Accessing the API Explorer

```bash
# Start local development stack
npm run dev:start

# Open API Explorer
open http://localhost:8080

# Or access directly in browser
# http://localhost:8080
```

### API Explorer Interface

#### Environment Selection

The API Explorer supports multiple environments:

- **Local Development**: Uses localhost endpoints (default)
- **AWS Staging**: Uses AWS staging environment
- **AWS Production**: Uses AWS production environment

```javascript
// Environment configuration is automatically loaded
// Switch environments using the dropdown in the header
```

#### Authentication

The API Explorer includes built-in authentication management:

1. **Quick Signup**: Create test user account
2. **Login**: Authenticate with existing credentials
3. **Token Management**: Automatic token storage and injection
4. **Token Refresh**: Automatic token renewal

```bash
# Quick signup creates a test user
# Username: test-user-{timestamp}
# Password: TestPassword123!
```

### Available API Endpoints

#### Authentication Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/auth/signup` | Create new user account |
| POST | `/auth/login` | Authenticate user |

#### Doctor Basic Information

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/doctors/basic` | Create doctor basic information |
| GET | `/doctors/basic` | Get all doctors basic information |
| GET | `/doctors/basic/{doctorId}` | Get doctor basic information by ID |
| PUT | `/doctors/basic/{doctorId}` | Update doctor basic information |
| DELETE | `/doctors/basic/{doctorId}` | Delete doctor (cascades to all tables) |

#### Doctor Profile

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/doctors/profile` | Create doctor profile |
| GET | `/doctors/profile/{doctorId}` | Get doctor profile |
| PUT | `/doctors/profile/{doctorId}` | Update doctor profile |
| POST | `/doctors/profile/{doctorId}/reviews` | Add doctor review |

#### Consultation Services

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/doctors/services` | Create consultation service |
| GET | `/doctors/services/{doctorId}` | Get doctor services |
| PUT | `/doctors/services/{serviceId}` | Update consultation service |
| DELETE | `/doctors/services/{serviceId}` | Delete consultation service |

#### Doctor Availability

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/doctors/availability` | Create availability schedule |
| GET | `/doctors/availability/{doctorId}` | Get doctor availability |
| PUT | `/doctors/availability/{availabilityId}` | Update availability |
| DELETE | `/doctors/availability/{availabilityId}` | Delete availability |

#### Doctor Aggregation

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/doctors/aggregated/{doctorId}` | Get complete doctor information |
| GET | `/doctors/search` | Search doctors with filters |

## Test Data Management

The system provides comprehensive test data management for various testing scenarios.

### Test Data Scenarios

#### Basic Scenario
Minimal test data for basic functionality testing:

```bash
# Load basic test data
npm run dev:load-scenario basic

# Contains:
# - 3 doctors with basic information
# - 2 consultation services per doctor
# - Basic availability schedules
# - 5 patients for testing
```

#### Comprehensive Scenario
Complete test data for full feature testing:

```bash
# Load comprehensive test data
npm run dev:load-scenario comprehensive

# Contains:
# - 10 doctors with complete profiles
# - Multiple consultation services per doctor
# - Complex availability schedules
# - 20 patients with various profiles
# - Sample appointments and reviews
```

#### Edge Cases Scenario
Test data for edge case and error testing:

```bash
# Load edge cases test data
npm run dev:load-scenario edge-cases

# Contains:
# - Doctors with minimal required fields
# - Invalid data scenarios
# - Boundary value test cases
# - Conflicting schedules
```

### Custom Test Data

Create custom test data for specific testing needs:

```javascript
// Create custom-test-data.js
const customTestData = {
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

module.exports = customTestData;
```

```bash
# Load custom test data
npm run dev:load-scenario custom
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

## Automated Validation

The system provides comprehensive automated validation for all API endpoints.

### Running Validation Tests

```bash
# Run all validation tests
npm run dev:validate

# Run specific test suite
npm run dev:validate -- --suite basic-info
npm run dev:validate -- --suite profile
npm run dev:validate -- --suite services
npm run dev:validate -- --suite availability
npm run dev:validate -- --suite aggregation

# Run with specific output format
npm run dev:validate -- --format json --output ./reports
npm run dev:validate -- --format html --output ./reports
npm run dev:validate -- --format csv --output ./reports
```

### Validation Test Suites

#### Basic Information Tests
```bash
npm run dev:validate -- --suite basic-info

# Tests:
# - Create doctor basic information
# - Get all doctors basic information
# - Get doctor by ID
# - Update doctor basic information
# - Delete doctor (cascade validation)
# - Schema validation for all responses
# - Error handling for invalid data
```

#### Profile Tests
```bash
npm run dev:validate -- --suite profile

# Tests:
# - Create doctor profile
# - Get doctor profile
# - Update doctor profile
# - Add doctor reviews
# - Profile image upload validation
# - Biography and specialization validation
```

#### Services Tests
```bash
npm run dev:validate -- --suite services

# Tests:
# - Create consultation services
# - Get doctor services
# - Update service information
# - Delete services
# - Price and duration validation
# - Service availability validation
```

#### Availability Tests
```bash
npm run dev:validate -- --suite availability

# Tests:
# - Create availability schedules
# - Get doctor availability
# - Update availability
# - Delete availability
# - Time slot validation
# - Conflict detection
```

#### Aggregation Tests
```bash
npm run dev:validate -- --suite aggregation

# Tests:
# - Get complete doctor information
# - Search doctors with filters
# - Performance validation
# - Data consistency validation
# - Cache validation
```

### Validation Reports

Validation reports are generated in multiple formats:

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

#### JSON Report
```bash
npm run dev:validate -- --format json --output ./reports

# Generates: ./reports/validation-report-{timestamp}.json
```

#### HTML Report
```bash
npm run dev:validate -- --format html --output ./reports

# Generates: ./reports/validation-report-{timestamp}.html
# Interactive HTML report with detailed test results
```

### Continuous Validation

Enable automatic validation on code changes:

```bash
# Start with auto-validation enabled
AUTO_VALIDATION=true npm run dev:start

# Validation runs automatically after:
# - Hot-swap deployments
# - Test data changes
# - Configuration updates
```

## Manual Testing Workflows

### Basic API Testing Workflow

1. **Start Local Environment**
   ```bash
   npm run dev:start
   ```

2. **Load Test Data**
   ```bash
   npm run dev:load-scenario comprehensive
   ```

3. **Open API Explorer**
   ```bash
   open http://localhost:8080
   ```

4. **Authenticate**
   - Click "Quick Signup" to create test user
   - Note the generated token in the token display

5. **Test Basic Operations**
   - Create doctor basic information
   - Retrieve doctor by ID
   - Update doctor information
   - Test error scenarios

### Complete Doctor Profile Testing

1. **Create Doctor Basic Information**
   ```json
   POST /doctors/basic
   {
     "firstName": "John",
     "lastName": "Smith",
     "email": "john.smith@example.com",
     "phone": "+1234567890",
     "specialization": "Cardiology",
     "licenseNumber": "MD123456"
   }
   ```

2. **Create Doctor Profile**
   ```json
   POST /doctors/profile
   {
     "doctorId": "{doctorId-from-step-1}",
     "biography": "Experienced cardiologist with 15 years of practice",
     "education": ["MD from Harvard Medical School"],
     "certifications": ["Board Certified Cardiologist"],
     "languages": ["English", "Spanish"],
     "profileImageUrl": "https://example.com/profile.jpg"
   }
   ```

3. **Add Consultation Services**
   ```json
   POST /doctors/services
   {
     "doctorId": "{doctorId}",
     "serviceName": "Heart Consultation",
     "description": "Comprehensive cardiac evaluation",
     "price": 200,
     "duration": 60,
     "isActive": true
   }
   ```

4. **Set Availability**
   ```json
   POST /doctors/availability
   {
     "doctorId": "{doctorId}",
     "dayOfWeek": "Monday",
     "startTime": "09:00",
     "endTime": "17:00",
     "isAvailable": true
   }
   ```

5. **Test Aggregated Data**
   ```bash
   GET /doctors/aggregated/{doctorId}
   # Should return complete doctor information
   ```

### Error Testing Workflow

1. **Test Invalid Data**
   ```json
   POST /doctors/basic
   {
     "firstName": "",  // Invalid: empty name
     "email": "invalid-email",  // Invalid: bad email format
     "phone": "123"  // Invalid: bad phone format
   }
   ```

2. **Test Missing Required Fields**
   ```json
   POST /doctors/basic
   {
     "firstName": "John"
     // Missing required fields
   }
   ```

3. **Test Non-existent Resources**
   ```bash
   GET /doctors/basic/non-existent-id
   # Should return 404 Not Found
   ```

4. **Test Unauthorized Access**
   ```bash
   # Remove authentication token
   POST /doctors/basic
   # Should return 401 Unauthorized
   ```

## Common Development Scenarios

### Scenario 1: Adding New Doctor

**Objective**: Test complete doctor onboarding flow

**Steps**:
1. Create doctor basic information
2. Verify doctor appears in listings
3. Add detailed profile information
4. Add consultation services
5. Set availability schedule
6. Test aggregated doctor data
7. Verify search functionality

**Expected Results**:
- All operations succeed with 200/201 status codes
- Data consistency across all tables
- Doctor appears in search results
- Aggregated data includes all information

### Scenario 2: Updating Doctor Information

**Objective**: Test doctor information updates

**Steps**:
1. Create complete doctor profile
2. Update basic information
3. Update profile details
4. Modify consultation services
5. Change availability schedule
6. Verify all updates are reflected

**Expected Results**:
- Updates succeed with 200 status codes
- Changes are immediately visible
- Related data remains consistent
- Aggregated data reflects updates

### Scenario 3: Doctor Deletion

**Objective**: Test cascading deletion

**Steps**:
1. Create complete doctor profile with all related data
2. Delete doctor using basic info endpoint
3. Verify all related data is deleted
4. Confirm doctor no longer appears in searches

**Expected Results**:
- Deletion succeeds with 200 status code
- All related records are removed
- No orphaned data remains
- Search results are updated

### Scenario 4: Search and Filtering

**Objective**: Test doctor search functionality

**Steps**:
1. Create multiple doctors with different specializations
2. Test search by specialization
3. Test search by location
4. Test search by availability
5. Test combined filters

**Expected Results**:
- Search returns relevant results
- Filters work correctly
- Performance is acceptable
- Results are properly formatted

### Scenario 5: Performance Testing

**Objective**: Test API performance under load

**Steps**:
1. Load comprehensive test data
2. Run concurrent requests
3. Monitor response times
4. Test with large datasets
5. Verify memory usage

**Expected Results**:
- Response times under 500ms
- No memory leaks
- Consistent performance
- Proper error handling under load

## Performance Testing

### Basic Performance Testing

```bash
# Run performance benchmarks
npm run dev:benchmark

# Test specific endpoints
npm run dev:benchmark -- --endpoint /doctors/basic
npm run dev:benchmark -- --endpoint /doctors/aggregated/{doctorId}

# Load testing
npm run dev:load-test -- --concurrent 10 --duration 60s
```

### Performance Metrics

The system tracks the following performance metrics:

- **Response Time**: Average, median, 95th percentile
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

## Error Testing and Edge Cases

### Common Error Scenarios

#### Validation Errors
```bash
# Test invalid email format
POST /doctors/basic
{
  "email": "invalid-email"
}
# Expected: 400 Bad Request with validation details

# Test missing required fields
POST /doctors/basic
{
  "firstName": "John"
}
# Expected: 400 Bad Request with missing field details
```

#### Authentication Errors
```bash
# Test without authentication token
POST /doctors/basic
# Expected: 401 Unauthorized

# Test with invalid token
POST /doctors/basic
Authorization: Bearer invalid-token
# Expected: 401 Unauthorized
```

#### Resource Not Found
```bash
# Test non-existent doctor
GET /doctors/basic/non-existent-id
# Expected: 404 Not Found

# Test non-existent service
GET /doctors/services/non-existent-service
# Expected: 404 Not Found
```

#### Conflict Errors
```bash
# Test duplicate email
POST /doctors/basic
{
  "email": "existing@example.com"
}
# Expected: 409 Conflict
```

### Edge Case Testing

#### Boundary Values
```bash
# Test maximum field lengths
POST /doctors/basic
{
  "firstName": "A".repeat(100),  # Test max length
  "biography": "B".repeat(5000)  # Test max biography length
}

# Test minimum values
POST /doctors/services
{
  "price": 0.01,  # Minimum price
  "duration": 1   # Minimum duration
}
```

#### Special Characters
```bash
# Test special characters in names
POST /doctors/basic
{
  "firstName": "José María",
  "lastName": "O'Connor-Smith"
}
```

#### Time Zone Testing
```bash
# Test availability across time zones
POST /doctors/availability
{
  "startTime": "23:30",  # Late night
  "endTime": "01:30"     # Next day
}
```

## Integration Testing

### End-to-End Workflows

#### Complete Doctor Onboarding
```bash
# Run complete onboarding test
npm run test:e2e -- --scenario doctor-onboarding

# This test:
# 1. Creates doctor basic info
# 2. Adds profile details
# 3. Sets up services
# 4. Configures availability
# 5. Verifies aggregated data
# 6. Tests search functionality
```

#### Patient Booking Flow
```bash
# Run patient booking test
npm run test:e2e -- --scenario patient-booking

# This test:
# 1. Searches for available doctors
# 2. Views doctor details
# 3. Checks availability
# 4. Books appointment
# 5. Confirms booking
```

### Cross-Service Testing

Test interactions between different services:

```bash
# Test referential integrity
npm run test:integration -- --suite referential-integrity

# Test data consistency
npm run test:integration -- --suite data-consistency

# Test transaction handling
npm run test:integration -- --suite transactions
```

## Troubleshooting

### Common Issues

#### API Explorer Not Loading
```bash
# Check if services are running
npm run dev:status

# Restart services
npm run dev:restart

# Check logs
npm run dev:logs
```

#### Authentication Issues
```bash
# Clear stored tokens
localStorage.clear()  # In browser console

# Generate new test user
# Click "Quick Signup" in API Explorer

# Check token format
# Token should be JWT format: header.payload.signature
```

#### Test Data Issues
```bash
# Reset test data
npm run dev:reset-data

# Reload default scenario
npm run dev:load-scenario comprehensive

# Verify data was loaded
curl http://localhost:3001/doctors/basic
```

#### Validation Failures
```bash
# Run validation with debug output
DEBUG=validation npm run dev:validate

# Check specific endpoint
curl -v http://localhost:3001/doctors/basic

# Verify database state
npm run dev:db-status
```

#### Performance Issues
```bash
# Check resource usage
docker stats

# Increase timeout
VALIDATION_TIMEOUT=60 npm run dev:validate

# Check for memory leaks
npm run dev:memory-check
```

### Debug Mode

Enable debug mode for detailed troubleshooting:

```bash
# Start with debug logging
LOG_LEVEL=debug npm run dev:start

# Enable API request debugging
DEBUG=api-validator npm run dev:validate

# Enable database debugging
DEBUG=database npm run dev:start
```

### Log Analysis

```bash
# View real-time logs
npm run dev:logs

# Filter logs by service
npm run dev:logs | grep "api-proxy"
npm run dev:logs | grep "validation"

# Export logs for analysis
npm run dev:logs > debug.log
```

This comprehensive guide covers all aspects of API testing and validation workflows. The system is designed to support both manual testing through the API Explorer and automated validation through the CLI tools, providing a complete testing solution for the normalized doctor APIs.