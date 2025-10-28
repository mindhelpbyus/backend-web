# API Validation System

A comprehensive API validation and performance testing system for the local development infrastructure.

## Features

- **Automated API Testing**: Comprehensive test suites for all normalized doctor API endpoints
- **Schema Validation**: JSON schema validation for API responses
- **Performance Benchmarking**: Load testing and performance metrics collection
- **Regression Testing**: Compare performance against baseline measurements
- **Multiple Report Formats**: HTML, JSON, CSV, and JUnit XML reports
- **Test Data Management**: Automated test data seeding and cleanup
- **Historical Analysis**: Track performance trends over time

## Quick Start

### 1. Install Dependencies

```bash
npm install
```

### 2. Start Local Development Stack

```bash
npm run dev:start
```

### 3. Seed Test Data

```bash
npx ts-node src/local-dev/validation-cli.ts seed --dataset basic
```

### 4. Run API Validation

```bash
npx ts-node src/local-dev/validation-cli.ts validate
```

## CLI Commands

### Validation Commands

#### Run All Validation Tests
```bash
npx ts-node src/local-dev/validation-cli.ts validate
```

#### Run Specific Test Suite
```bash
npx ts-node src/local-dev/validation-cli.ts validate --suite basic-info
npx ts-node src/local-dev/validation-cli.ts validate --suite profile
npx ts-node src/local-dev/validation-cli.ts validate --suite services
```

#### Generate HTML Report
```bash
npx ts-node src/local-dev/validation-cli.ts validate --format html --output ./reports
```

### Performance Testing Commands

#### Run Performance Benchmark
```bash
npx ts-node src/local-dev/validation-cli.ts benchmark
```

#### Run with Custom Configuration
```bash
npx ts-node src/local-dev/validation-cli.ts benchmark \
  --warmup 20 \
  --requests 200 \
  --concurrency 10
```

#### Save as Baseline for Regression Testing
```bash
npx ts-node src/local-dev/validation-cli.ts benchmark --save-baseline
```

### Regression Testing Commands

#### Run Regression Test Against Baseline
```bash
npx ts-node src/local-dev/validation-cli.ts regression
```

#### Custom Regression Tolerances
```bash
npx ts-node src/local-dev/validation-cli.ts regression \
  --response-time-tolerance 15 \
  --throughput-tolerance 10 \
  --error-rate-tolerance 2
```

### Data Management Commands

#### Seed Test Data
```bash
# Basic test data (2 doctors with minimal data)
npx ts-node src/local-dev/validation-cli.ts seed --dataset basic

# Comprehensive test data (4 doctors with full profiles)
npx ts-node src/local-dev/validation-cli.ts seed --dataset comprehensive

# Edge cases test data (boundary conditions)
npx ts-node src/local-dev/validation-cli.ts seed --dataset edge-cases
```

#### Clear and Reseed Data
```bash
npx ts-node src/local-dev/validation-cli.ts seed --dataset basic --clear
```

### System Status Commands

#### Check System Status
```bash
npx ts-node src/local-dev/validation-cli.ts status
```

#### Clean Up Old Reports
```bash
npx ts-node src/local-dev/validation-cli.ts clean --reports --max-age 7
```

## Programmatic Usage

### Basic API Validation

```typescript
import { APIValidator } from './src/local-dev/api-validator';
import { ValidationReporter } from './src/local-dev/validation-reporter';

const validator = new APIValidator('http://localhost:3001');
const reporter = new ValidationReporter();

// Run all tests
const report = await validator.runAllTests();

// Generate reports
const files = await reporter.generateReports(report);
console.log('Reports generated:', files);
```

### Performance Benchmarking

```typescript
import { PerformanceBenchmarker } from './src/local-dev/performance-benchmarker';

const benchmarker = new PerformanceBenchmarker('http://localhost:3001');

// Run benchmark
const report = await benchmarker.runBenchmark({
  warmupRequests: 10,
  benchmarkRequests: 100,
  concurrency: 5
});

// Save results
await benchmarker.saveBenchmarkReport(report);
```

### Test Data Management

```typescript
import { TestDataSeeder } from './src/local-dev/test-data-scenarios';

const seeder = new TestDataSeeder();

// Seed basic test data
const dataSet = seeder.getBasicTestDataSet();
await seeder.seedData(dataSet);

// Validate data integrity
const integrity = await seeder.validateDataIntegrity();
console.log('Data integrity:', integrity.isValid);
```

## Test Suites

### Doctor Basic Info API
- GET /doctors/basic (list all)
- POST /doctors/basic (create)
- GET /doctors/basic/{id} (get by ID)
- PUT /doctors/basic/{id} (update)
- DELETE /doctors/basic/{id} (delete)

### Doctor Profile API
- POST /doctors/profile (create profile)
- GET /doctors/profile/{id} (get profile)
- PUT /doctors/profile/{id} (update profile)
- POST /doctors/profile/{id}/reviews (add review)
- PUT /doctors/profile/{id}/reviews/{reviewId} (update review)
- DELETE /doctors/profile/{id}/reviews/{reviewId} (delete review)

### Consultation Services API
- POST /doctors/services (create service)
- GET /doctors/services/{doctorId} (get services)
- PUT /doctors/services/{doctorId}/{type} (update service)
- DELETE /doctors/services/{doctorId}/{type} (delete service)

### Doctor Availability API
- POST /doctors/availability (create availability)
- GET /doctors/availability/{doctorId} (get availability)
- PUT /doctors/availability/{doctorId} (update availability)

### Doctor Aggregation API
- GET /doctors/aggregated/{doctorId} (get complete profile)

## Test Data Sets

### Basic Dataset
- 2 doctors with minimal required data
- 1 doctor with complete profile and services
- 1 doctor with basic info only
- Suitable for quick validation tests

### Comprehensive Dataset
- 4 doctors with varying levels of completeness
- Multiple reviews, services, and availability schedules
- Covers most common use cases
- Suitable for thorough testing

### Edge Cases Dataset
- Boundary condition testing
- Very long names, descriptions, and content
- Minimum and maximum values
- Empty and null value handling
- Suitable for robustness testing

## Performance Metrics

### Response Time Metrics
- Average response time
- Median response time
- 95th percentile response time
- 99th percentile response time
- Min/max response times

### Throughput Metrics
- Requests per second
- Concurrent request handling
- Error rates under load

### Regression Detection
- Response time changes
- Throughput changes
- Error rate changes
- Configurable tolerance thresholds

## Report Formats

### Console Output
Real-time test results with color coding and summary statistics.

### HTML Reports
Comprehensive web-based reports with:
- Interactive charts and graphs
- Detailed test results
- Performance metrics
- Historical comparisons
- Recommendations

### JSON Reports
Machine-readable format for:
- CI/CD integration
- Custom analysis tools
- Data export and import

### CSV Reports
Tabular format for:
- Spreadsheet analysis
- Data visualization tools
- Statistical analysis

### JUnit XML
Standard format for:
- CI/CD test reporting
- Test result aggregation
- Integration with testing frameworks

## Configuration

### Environment Variables
```bash
# API endpoint configuration
PROXY_PORT=3001
DYNAMODB_ENDPOINT=http://localhost:8000

# Validation configuration
VALIDATION_TIMEOUT=30000
MAX_RETRIES=3

# Performance testing configuration
DEFAULT_WARMUP_REQUESTS=10
DEFAULT_BENCHMARK_REQUESTS=100
DEFAULT_CONCURRENCY=5

# Report configuration
REPORT_OUTPUT_DIR=./reports
REPORT_FORMATS=html,json
```

### Thresholds Configuration
```typescript
const thresholds = {
  averageResponseTime: 2000, // 2 seconds
  p95ResponseTime: 5000,     // 5 seconds
  p99ResponseTime: 10000,    // 10 seconds
  errorRate: 5,              // 5%
  throughput: 10             // 10 req/sec
};
```

## Integration with CI/CD

### GitHub Actions Example
```yaml
name: API Validation
on: [push, pull_request]

jobs:
  validate:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v2
      - uses: actions/setup-node@v2
        with:
          node-version: '18'
      
      - name: Install dependencies
        run: npm install
      
      - name: Start local services
        run: npm run dev:start
      
      - name: Seed test data
        run: npx ts-node src/local-dev/validation-cli.ts seed
      
      - name: Run API validation
        run: npx ts-node src/local-dev/validation-cli.ts validate --format junit
      
      - name: Run performance benchmark
        run: npx ts-node src/local-dev/validation-cli.ts benchmark
      
      - name: Upload test results
        uses: actions/upload-artifact@v2
        with:
          name: test-results
          path: reports/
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
        stage('Seed Data') {
            steps {
                sh 'npx ts-node src/local-dev/validation-cli.ts seed'
            }
        }
        stage('Validate APIs') {
            steps {
                sh 'npx ts-node src/local-dev/validation-cli.ts validate --format junit'
            }
            post {
                always {
                    junit 'reports/*.xml'
                }
            }
        }
        stage('Performance Test') {
            steps {
                sh 'npx ts-node src/local-dev/validation-cli.ts benchmark'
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

## Troubleshooting

### Common Issues

#### API Server Not Running
```bash
# Check if the proxy server is running
curl http://localhost:3001/health

# Start the local development stack
npm run dev:start
```

#### DynamoDB Connection Issues
```bash
# Check DynamoDB Local status
curl http://localhost:8000/

# Restart DynamoDB Local
docker-compose restart dynamodb-local
```

#### Test Data Issues
```bash
# Clear and reseed test data
npx ts-node src/local-dev/validation-cli.ts seed --clear --dataset basic

# Validate data integrity
npx ts-node src/local-dev/validation-cli.ts status
```

#### Performance Issues
```bash
# Check system status
npx ts-node src/local-dev/validation-cli.ts status

# Run with reduced load
npx ts-node src/local-dev/validation-cli.ts benchmark --requests 50 --concurrency 2
```

### Debug Mode
Enable debug logging by setting the LOG_LEVEL environment variable:
```bash
LOG_LEVEL=debug npx ts-node src/local-dev/validation-cli.ts validate
```

### Verbose Output
Get detailed information about test execution:
```bash
npx ts-node src/local-dev/validation-cli.ts validate --format console
```

## Best Practices

### Test Data Management
- Use the basic dataset for quick validation
- Use comprehensive dataset for thorough testing
- Clear and reseed data regularly to ensure consistency
- Validate data integrity after seeding

### Performance Testing
- Always run warmup requests before benchmarking
- Use appropriate concurrency levels for your system
- Establish baselines early in development
- Monitor trends over time

### Regression Testing
- Set realistic tolerance thresholds
- Identify critical endpoints for stricter monitoring
- Run regression tests on every deployment
- Investigate all critical regressions immediately

### Report Management
- Generate HTML reports for human review
- Use JSON reports for automated analysis
- Archive important baseline reports
- Clean up old reports regularly

### CI/CD Integration
- Run validation tests on every commit
- Use JUnit format for test result integration
- Set up performance regression alerts
- Archive test reports as build artifacts

## Contributing

### Adding New Test Cases
1. Add test definitions to the appropriate test suite in `api-validator.ts`
2. Update schema definitions for response validation
3. Add test data scenarios if needed
4. Update documentation

### Adding New Metrics
1. Extend the performance metrics interface in `performance-benchmarker.ts`
2. Update report generation logic
3. Add threshold configurations
4. Update documentation

### Adding New Report Formats
1. Implement format generation in `validation-reporter.ts`
2. Add CLI option support
3. Update configuration options
4. Add examples to documentation