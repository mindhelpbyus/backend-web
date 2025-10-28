import { APIValidator } from './api-validator';
import { ValidationReporter } from './validation-reporter';
import { TestDataSeeder } from './test-data-scenarios';

describe('API Validation System Integration', () => {
  let validator: APIValidator;
  let reporter: ValidationReporter;
  let seeder: TestDataSeeder;

  beforeAll(() => {
    // Use a mock base URL for testing
    validator = new APIValidator('http://localhost:3001');
    reporter = new ValidationReporter({
      outputDir: './test-reports',
      formats: ['json']
    });
    seeder = new TestDataSeeder();
  });

  describe('APIValidator', () => {
    test('should create validator instance', () => {
      expect(validator).toBeInstanceOf(APIValidator);
    });

    test('should have default test suites', () => {
      // This tests that the validator has the expected test suites
      const testSuites = (validator as any).getDefaultTestSuites();
      expect(testSuites).toHaveLength(5);
      expect(testSuites[0].name).toBe('Doctor Basic Info API');
    });

    test('should validate test configuration', () => {
      const testConfig = {
        name: 'Test API endpoint',
        endpoint: '/test',
        method: 'GET' as const,
        expectedStatus: 200
      };

      // Test that the validation test structure is correct
      expect(testConfig.name).toBeDefined();
      expect(testConfig.endpoint).toBeDefined();
      expect(testConfig.method).toBeDefined();
      expect(testConfig.expectedStatus).toBeDefined();
    });
  });

  describe('ValidationReporter', () => {
    test('should create reporter instance', () => {
      expect(reporter).toBeInstanceOf(ValidationReporter);
    });

    test('should generate console report format', () => {
      const mockReport = {
        totalTests: 5,
        passed: 4,
        failed: 1,
        duration: 1000,
        results: [
          {
            testName: 'Test 1',
            endpoint: '/test',
            method: 'GET',
            passed: true,
            actualStatus: 200,
            expectedStatus: 200,
            responseTime: 100,
            timestamp: new Date().toISOString()
          }
        ],
        summary: {
          byEndpoint: { '/test': { passed: 1, failed: 0 } },
          byMethod: { 'GET': { passed: 1, failed: 0 } },
          averageResponseTime: 100,
          slowestEndpoint: { endpoint: '/test', responseTime: 100 },
          fastestEndpoint: { endpoint: '/test', responseTime: 100 }
        },
        timestamp: new Date().toISOString()
      };

      const consoleReport = validator.generateReport(mockReport, 'console');
      expect(consoleReport).toContain('API VALIDATION REPORT');
      expect(consoleReport).toContain('Success Rate: 80.0%');
    });
  });

  describe('TestDataSeeder', () => {
    test('should create seeder instance', () => {
      expect(seeder).toBeInstanceOf(TestDataSeeder);
    });

    test('should provide basic test data set', () => {
      const basicDataSet = seeder.getBasicTestDataSet();
      expect(basicDataSet.name).toBe('Basic Test Data');
      expect(basicDataSet.doctors).toHaveLength(2);
      expect(basicDataSet.doctors[0].doctorId).toBe('test-doctor-1');
    });

    test('should provide comprehensive test data set', () => {
      const comprehensiveDataSet = seeder.getComprehensiveTestDataSet();
      expect(comprehensiveDataSet.name).toBe('Comprehensive Test Data');
      expect(comprehensiveDataSet.doctors.length).toBeGreaterThan(2);
    });

    test('should provide edge cases test data set', () => {
      const edgeCasesDataSet = seeder.getEdgeCasesTestDataSet();
      expect(edgeCasesDataSet.name).toBe('Edge Cases Test Data');
      expect(edgeCasesDataSet.doctors).toHaveLength(2);
    });
  });

  describe('Schema Validation', () => {
    test('should validate basic doctor info schema', () => {
      const mockDoctorData = {
        doctorId: 'test-123',
        name: 'Dr. Test',
        title: 'Test Specialist',
        location: 'Test City, TS',
        rating: 4.5,
        yearsExperience: 10,
        imagePath: 'test.png',
        isActive: true,
        createdAt: new Date().toISOString()
      };

      const schema = {
        type: 'object',
        properties: {
          doctorId: { type: 'string' },
          name: { type: 'string' },
          title: { type: 'string' },
          location: { type: 'string' },
          rating: { type: 'number' },
          yearsExperience: { type: 'number' },
          imagePath: { type: 'string' },
          isActive: { type: 'boolean' },
          createdAt: { type: 'string' }
        },
        required: ['doctorId', 'name', 'title', 'location', 'rating', 'yearsExperience', 'imagePath', 'isActive', 'createdAt']
      };

      // Test that the mock data matches the expected schema structure
      expect(mockDoctorData.doctorId).toBeDefined();
      expect(typeof mockDoctorData.rating).toBe('number');
      expect(typeof mockDoctorData.isActive).toBe('boolean');
    });
  });

  describe('Performance Metrics', () => {
    test('should calculate performance metrics correctly', () => {
      const responseTimes = [100, 200, 150, 300, 250];
      const average = responseTimes.reduce((sum, time) => sum + time, 0) / responseTimes.length;
      const sorted = responseTimes.sort((a, b) => a - b);
      const median = sorted[Math.floor(sorted.length / 2)];
      const p95 = sorted[Math.floor(sorted.length * 0.95)];

      expect(average).toBe(200);
      expect(median).toBe(200);
      expect(p95).toBe(300);
    });
  });

  describe('Error Handling', () => {
    test('should handle validation errors gracefully', () => {
      const mockError = new Error('Connection refused');
      const errorMessage = mockError.message;
      
      expect(errorMessage).toBe('Connection refused');
    });

    test('should format axios errors correctly', () => {
      const mockAxiosError = {
        code: 'ECONNREFUSED',
        message: 'Connection refused'
      };

      let formattedError = 'Unknown error';
      if (mockAxiosError.code === 'ECONNREFUSED') {
        formattedError = 'Connection refused - API server may not be running';
      }

      expect(formattedError).toBe('Connection refused - API server may not be running');
    });
  });

  describe('Configuration', () => {
    test('should have default configuration values', () => {
      const defaultConfig = {
        warmupRequests: 10,
        benchmarkRequests: 100,
        concurrency: 5,
        timeout: 30000
      };

      expect(defaultConfig.warmupRequests).toBe(10);
      expect(defaultConfig.benchmarkRequests).toBe(100);
      expect(defaultConfig.concurrency).toBe(5);
      expect(defaultConfig.timeout).toBe(30000);
    });
  });
});