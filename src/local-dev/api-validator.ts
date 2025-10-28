import axios, { AxiosResponse, AxiosError } from 'axios';
import Ajv, { JSONSchemaType } from 'ajv';
import addFormats from 'ajv-formats';
import { createLogger } from '../shared/logger';
import { configManager } from './config-manager';

const logger = createLogger('api-validator');

export interface ValidationTest {
  name: string;
  endpoint: string;
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  payload?: any;
  queryParams?: Record<string, string>;
  headers?: Record<string, string>;
  expectedStatus: number;
  expectedSchema?: any;
  timeout?: number;
  retries?: number;
}

export interface ValidationResult {
  testName: string;
  endpoint: string;
  method: string;
  passed: boolean;
  actualStatus: number;
  expectedStatus: number;
  responseTime: number;
  error?: string;
  schemaValidation?: {
    passed: boolean;
    errors?: string[];
  };
  response?: any;
  timestamp: string;
}

export interface ValidationReport {
  totalTests: number;
  passed: number;
  failed: number;
  duration: number;
  results: ValidationResult[];
  summary: {
    byEndpoint: Record<string, { passed: number; failed: number }>;
    byMethod: Record<string, { passed: number; failed: number }>;
    averageResponseTime: number;
    slowestEndpoint: { endpoint: string; responseTime: number } | null;
    fastestEndpoint: { endpoint: string; responseTime: number } | null;
  };
  timestamp: string;
}

export interface TestSuite {
  name: string;
  description: string;
  tests: ValidationTest[];
  setup?: () => Promise<void>;
  teardown?: () => Promise<void>;
}

export class APIValidator {
  private baseUrl: string;
  private ajv: Ajv;
  private defaultTimeout: number;
  private defaultRetries: number;

  constructor(baseUrl?: string) {
    this.baseUrl = baseUrl || `http://localhost:${configManager.get('server.proxyPort', 3001)}`;
    this.ajv = new Ajv({ allErrors: true, verbose: true });
    addFormats(this.ajv);
    this.defaultTimeout = 30000;
    this.defaultRetries = 1;
  }

  /**
   * Run all validation tests
   */
  async runAllTests(): Promise<ValidationReport> {
    const testSuites = this.getDefaultTestSuites();
    const allTests: ValidationTest[] = [];
    
    for (const suite of testSuites) {
      allTests.push(...suite.tests);
    }

    return this.runTests(allTests, 'All API Tests');
  }

  /**
   * Run a specific test suite
   */
  async runTestSuite(suiteName: string): Promise<ValidationReport> {
    const testSuites = this.getDefaultTestSuites();
    const suite = testSuites.find(s => s.name === suiteName);
    
    if (!suite) {
      throw new Error(`Test suite not found: ${suiteName}`);
    }

    logger.info('Running test suite', { suiteName, testCount: suite.tests.length });

    // Run setup if provided
    if (suite.setup) {
      logger.info('Running test suite setup', { suiteName });
      await suite.setup();
    }

    try {
      const report = await this.runTests(suite.tests, suite.name);
      return report;
    } finally {
      // Run teardown if provided
      if (suite.teardown) {
        logger.info('Running test suite teardown', { suiteName });
        await suite.teardown();
      }
    }
  }

  /**
   * Run a collection of tests
   */
  async runTests(tests: ValidationTest[], suiteName: string): Promise<ValidationReport> {
    const startTime = Date.now();
    const results: ValidationResult[] = [];
    
    logger.info('Starting API validation', { 
      suiteName, 
      testCount: tests.length,
      baseUrl: this.baseUrl 
    });

    for (const test of tests) {
      const result = await this.validateEndpoint(test);
      results.push(result);
      
      logger.info('Test completed', {
        testName: test.name,
        passed: result.passed,
        responseTime: result.responseTime,
        status: result.actualStatus
      });
    }

    const duration = Date.now() - startTime;
    const passed = results.filter(r => r.passed).length;
    const failed = results.length - passed;

    const report: ValidationReport = {
      totalTests: results.length,
      passed,
      failed,
      duration,
      results,
      summary: this.generateSummary(results),
      timestamp: new Date().toISOString()
    };

    logger.info('API validation completed', {
      suiteName,
      totalTests: report.totalTests,
      passed: report.passed,
      failed: report.failed,
      duration: `${duration}ms`,
      successRate: `${((passed / results.length) * 100).toFixed(1)}%`
    });

    return report;
  }

  /**
   * Validate a single endpoint
   */
  async validateEndpoint(test: ValidationTest): Promise<ValidationResult> {
    const startTime = Date.now();
    const timeout = test.timeout || this.defaultTimeout;
    const retries = test.retries || this.defaultRetries;
    
    let lastError: string | undefined;
    let response: AxiosResponse | undefined;
    let actualStatus = 0;

    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        const url = `${this.baseUrl}${test.endpoint}`;
        const config = {
          method: test.method,
          url,
          timeout,
          headers: {
            'Content-Type': 'application/json',
            'X-Request-ID': `validation-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
            ...test.headers
          },
          params: test.queryParams,
          data: test.payload,
          validateStatus: () => true // Don't throw on any status code
        };

        response = await axios(config);
        actualStatus = response?.status || 0;
        lastError = undefined;
        break;

      } catch (error: any) {
        actualStatus = error.response?.status || 0;
        lastError = this.formatError(error);
        
        if (attempt < retries) {
          logger.warn('Test attempt failed, retrying', {
            testName: test.name,
            attempt: attempt + 1,
            error: lastError
          });
          await this.delay(1000 * (attempt + 1)); // Exponential backoff
        }
      }
    }

    const responseTime = Date.now() - startTime;
    const passed = actualStatus === test.expectedStatus && !lastError;

    // Schema validation if provided
    let schemaValidation: { passed: boolean; errors?: string[] } | undefined;
    if (test.expectedSchema && response?.data && passed) {
      schemaValidation = this.validateSchema(response.data, test.expectedSchema);
    }

    const result: ValidationResult = {
      testName: test.name,
      endpoint: test.endpoint,
      method: test.method,
      passed: passed && (!schemaValidation || schemaValidation.passed),
      actualStatus,
      expectedStatus: test.expectedStatus,
      responseTime,
      error: lastError,
      schemaValidation,
      response: response?.data,
      timestamp: new Date().toISOString()
    };

    return result;
  }

  /**
   * Validate response against JSON schema
   */
  private validateSchema(data: any, schema: any): { passed: boolean; errors?: string[] } {
    try {
      const validate = this.ajv.compile(schema);
      const valid = validate(data);
      
      if (valid) {
        return { passed: true };
      } else {
        const errors = validate.errors?.map(error => 
          `${error.instancePath || 'root'}: ${error.message}`
        ) || ['Unknown schema validation error'];
        
        return { passed: false, errors };
      }
    } catch (error: any) {
      return { 
        passed: false, 
        errors: [`Schema validation error: ${error.message}`] 
      };
    }
  }

  /**
   * Generate validation report summary
   */
  private generateSummary(results: ValidationResult[]) {
    const byEndpoint: Record<string, { passed: number; failed: number }> = {};
    const byMethod: Record<string, { passed: number; failed: number }> = {};
    let totalResponseTime = 0;
    let slowestEndpoint: { endpoint: string; responseTime: number } | null = null;
    let fastestEndpoint: { endpoint: string; responseTime: number } | null = null;

    for (const result of results) {
      // By endpoint
      if (!byEndpoint[result.endpoint]) {
        byEndpoint[result.endpoint] = { passed: 0, failed: 0 };
      }
      if (result.passed) {
        byEndpoint[result.endpoint].passed++;
      } else {
        byEndpoint[result.endpoint].failed++;
      }

      // By method
      if (!byMethod[result.method]) {
        byMethod[result.method] = { passed: 0, failed: 0 };
      }
      if (result.passed) {
        byMethod[result.method].passed++;
      } else {
        byMethod[result.method].failed++;
      }

      // Response times
      totalResponseTime += result.responseTime;
      
      if (!slowestEndpoint || result.responseTime > slowestEndpoint.responseTime) {
        slowestEndpoint = { endpoint: result.endpoint, responseTime: result.responseTime };
      }
      
      if (!fastestEndpoint || result.responseTime < fastestEndpoint.responseTime) {
        fastestEndpoint = { endpoint: result.endpoint, responseTime: result.responseTime };
      }
    }

    return {
      byEndpoint,
      byMethod,
      averageResponseTime: results.length > 0 ? totalResponseTime / results.length : 0,
      slowestEndpoint,
      fastestEndpoint
    };
  }

  /**
   * Format error message
   */
  private formatError(error: AxiosError | Error): string {
    if (axios.isAxiosError(error)) {
      if (error.code === 'ECONNREFUSED') {
        return 'Connection refused - API server may not be running';
      } else if (error.code === 'ETIMEDOUT') {
        return 'Request timeout';
      } else if (error.response) {
        return `HTTP ${error.response.status}: ${error.response.statusText}`;
      } else {
        return error.message;
      }
    }
    return error.message;
  }

  /**
   * Delay execution
   */
  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Get default test suites for all normalized doctor APIs
   */
  private getDefaultTestSuites(): TestSuite[] {
    return [
      this.getDoctorBasicInfoTestSuite(),
      this.getDoctorProfileTestSuite(),
      this.getConsultationServicesTestSuite(),
      this.getDoctorAvailabilityTestSuite(),
      this.getDoctorAggregationTestSuite()
    ];
  }

  /**
   * Doctor Basic Info test suite
   */
  private getDoctorBasicInfoTestSuite(): TestSuite {
    return {
      name: 'Doctor Basic Info API',
      description: 'Tests for doctor basic information endpoints',
      tests: [
        {
          name: 'Get all doctors basic info',
          endpoint: '/doctors/basic',
          method: 'GET',
          expectedStatus: 200,
          expectedSchema: {
            type: 'object',
            properties: {
              items: {
                type: 'array',
                items: {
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
                }
              },
              count: { type: 'number' }
            },
            required: ['items', 'count']
          }
        },
        {
          name: 'Create doctor basic info',
          endpoint: '/doctors/basic',
          method: 'POST',
          payload: {
            name: 'Dr. Test Doctor',
            title: 'Test Specialist',
            location: 'Test City, TS',
            rating: 4.5,
            yearsExperience: 10,
            imagePath: 'public/images/test-doctor.png'
          },
          expectedStatus: 201,
          expectedSchema: {
            type: 'object',
            properties: {
              doctorId: { type: 'string' },
              message: { type: 'string' },
              data: {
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
              }
            },
            required: ['doctorId', 'message', 'data']
          }
        },
        {
          name: 'Create doctor with invalid data',
          endpoint: '/doctors/basic',
          method: 'POST',
          payload: {
            name: '',
            title: 'Test Specialist'
            // Missing required fields
          },
          expectedStatus: 400
        },
        {
          name: 'Get non-existent doctor',
          endpoint: '/doctors/basic/non-existent-id',
          method: 'GET',
          expectedStatus: 404
        }
      ]
    };
  }

  /**
   * Doctor Profile test suite
   */
  private getDoctorProfileTestSuite(): TestSuite {
    return {
      name: 'Doctor Profile API',
      description: 'Tests for doctor profile endpoints',
      tests: [
        {
          name: 'Create doctor profile with invalid doctor ID',
          endpoint: '/doctors/profile',
          method: 'POST',
          payload: {
            doctorId: 'non-existent-doctor',
            educationalQualification: 'MD, PhD',
            specialties: ['Cardiology'],
            bio: 'Test bio',
            profileImagePath: 'public/images/test-profile.png'
          },
          expectedStatus: 404
        },
        {
          name: 'Get non-existent doctor profile',
          endpoint: '/doctors/profile/non-existent-id',
          method: 'GET',
          expectedStatus: 404
        }
      ]
    };
  }

  /**
   * Consultation Services test suite
   */
  private getConsultationServicesTestSuite(): TestSuite {
    return {
      name: 'Consultation Services API',
      description: 'Tests for consultation services endpoints',
      tests: [
        {
          name: 'Create consultation service with invalid doctor ID',
          endpoint: '/doctors/services',
          method: 'POST',
          payload: {
            doctorId: 'non-existent-doctor',
            type: 'video',
            pricePerHour: 12000,
            iconPath: 'public/images/videocam.svg',
            displayName: 'Video Consultation'
          },
          expectedStatus: 404
        },
        {
          name: 'Get services for non-existent doctor',
          endpoint: '/doctors/services/non-existent-doctor',
          method: 'GET',
          expectedStatus: 200,
          expectedSchema: {
            type: 'object',
            properties: {
              doctorId: { type: 'string' },
              services: { type: 'array' },
              count: { type: 'number' }
            },
            required: ['doctorId', 'services', 'count']
          }
        }
      ]
    };
  }

  /**
   * Doctor Availability test suite
   */
  private getDoctorAvailabilityTestSuite(): TestSuite {
    return {
      name: 'Doctor Availability API',
      description: 'Tests for doctor availability endpoints',
      tests: [
        {
          name: 'Create availability with invalid doctor ID',
          endpoint: '/doctors/availability',
          method: 'POST',
          payload: {
            doctorId: 'non-existent-doctor',
            availableDays: ['Monday', 'Tuesday', 'Wednesday'],
            workStartTime: '09:00 AM',
            workEndTime: '05:00 PM',
            isRecurring: true
          },
          expectedStatus: 404
        },
        {
          name: 'Get availability for non-existent doctor',
          endpoint: '/doctors/availability/non-existent-doctor',
          method: 'GET',
          expectedStatus: 200,
          expectedSchema: {
            type: 'object',
            properties: {
              doctorId: { type: 'string' },
              availabilities: { type: 'array' },
              count: { type: 'number' }
            },
            required: ['doctorId', 'availabilities', 'count']
          }
        }
      ]
    };
  }

  /**
   * Doctor Aggregation test suite
   */
  private getDoctorAggregationTestSuite(): TestSuite {
    return {
      name: 'Doctor Aggregation API',
      description: 'Tests for doctor aggregation endpoints',
      tests: [
        {
          name: 'Get aggregated doctor profile for non-existent doctor',
          endpoint: '/doctors/aggregated/non-existent-doctor',
          method: 'GET',
          expectedStatus: 404
        }
      ]
    };
  }

  /**
   * Generate validation report in different formats
   */
  generateReport(report: ValidationReport, format: 'json' | 'html' | 'console' = 'console'): string {
    switch (format) {
      case 'json':
        return JSON.stringify(report, null, 2);
      
      case 'html':
        return this.generateHtmlReport(report);
      
      case 'console':
      default:
        return this.generateConsoleReport(report);
    }
  }

  /**
   * Generate HTML report
   */
  private generateHtmlReport(report: ValidationReport): string {
    const successRate = ((report.passed / report.totalTests) * 100).toFixed(1);
    const statusClass = report.failed === 0 ? 'success' : 'warning';
    
    return `
<!DOCTYPE html>
<html>
<head>
    <title>API Validation Report</title>
    <style>
        body { font-family: Arial, sans-serif; margin: 20px; }
        .header { background: #f5f5f5; padding: 20px; border-radius: 5px; margin-bottom: 20px; }
        .success { color: #28a745; }
        .warning { color: #ffc107; }
        .error { color: #dc3545; }
        .summary { display: flex; gap: 20px; margin-bottom: 20px; }
        .summary-card { background: #f8f9fa; padding: 15px; border-radius: 5px; flex: 1; }
        .test-result { border: 1px solid #ddd; margin-bottom: 10px; padding: 15px; border-radius: 5px; }
        .test-result.passed { border-left: 4px solid #28a745; }
        .test-result.failed { border-left: 4px solid #dc3545; }
        .details { margin-top: 10px; font-size: 0.9em; color: #666; }
        .schema-errors { background: #f8d7da; padding: 10px; border-radius: 3px; margin-top: 5px; }
    </style>
</head>
<body>
    <div class="header">
        <h1>API Validation Report</h1>
        <p><strong>Generated:</strong> ${report.timestamp}</p>
        <p><strong>Duration:</strong> ${report.duration}ms</p>
        <p class="${statusClass}"><strong>Success Rate:</strong> ${successRate}% (${report.passed}/${report.totalTests})</p>
    </div>

    <div class="summary">
        <div class="summary-card">
            <h3>Overall Results</h3>
            <p><span class="success">✓ Passed: ${report.passed}</span></p>
            <p><span class="error">✗ Failed: ${report.failed}</span></p>
            <p>Average Response Time: ${report.summary.averageResponseTime.toFixed(0)}ms</p>
        </div>
        <div class="summary-card">
            <h3>Performance</h3>
            <p><strong>Fastest:</strong> ${report.summary.fastestEndpoint?.endpoint} (${report.summary.fastestEndpoint?.responseTime}ms)</p>
            <p><strong>Slowest:</strong> ${report.summary.slowestEndpoint?.endpoint} (${report.summary.slowestEndpoint?.responseTime}ms)</p>
        </div>
    </div>

    <h2>Test Results</h2>
    ${report.results.map(result => `
        <div class="test-result ${result.passed ? 'passed' : 'failed'}">
            <h4>${result.passed ? '✓' : '✗'} ${result.testName}</h4>
            <div class="details">
                <p><strong>Endpoint:</strong> ${result.method} ${result.endpoint}</p>
                <p><strong>Status:</strong> ${result.actualStatus} (expected: ${result.expectedStatus})</p>
                <p><strong>Response Time:</strong> ${result.responseTime}ms</p>
                ${result.error ? `<p class="error"><strong>Error:</strong> ${result.error}</p>` : ''}
                ${result.schemaValidation && !result.schemaValidation.passed ? `
                    <div class="schema-errors">
                        <strong>Schema Validation Errors:</strong>
                        <ul>${result.schemaValidation.errors?.map(error => `<li>${error}</li>`).join('') || ''}</ul>
                    </div>
                ` : ''}
            </div>
        </div>
    `).join('')}
</body>
</html>`;
  }

  /**
   * Generate console report
   */
  private generateConsoleReport(report: ValidationReport): string {
    const successRate = ((report.passed / report.totalTests) * 100).toFixed(1);
    
    let output = '\n';
    output += '═══════════════════════════════════════════════════════════════\n';
    output += '                    API VALIDATION REPORT\n';
    output += '═══════════════════════════════════════════════════════════════\n';
    output += `Generated: ${report.timestamp}\n`;
    output += `Duration: ${report.duration}ms\n`;
    output += `Success Rate: ${successRate}% (${report.passed}/${report.totalTests})\n`;
    output += `Average Response Time: ${report.summary.averageResponseTime.toFixed(0)}ms\n`;
    output += '\n';

    if (report.summary.fastestEndpoint && report.summary.slowestEndpoint) {
      output += 'PERFORMANCE SUMMARY:\n';
      output += `  Fastest: ${report.summary.fastestEndpoint.endpoint} (${report.summary.fastestEndpoint.responseTime}ms)\n`;
      output += `  Slowest: ${report.summary.slowestEndpoint.endpoint} (${report.summary.slowestEndpoint.responseTime}ms)\n`;
      output += '\n';
    }

    output += 'RESULTS BY METHOD:\n';
    for (const [method, stats] of Object.entries(report.summary.byMethod)) {
      output += `  ${method}: ${stats.passed} passed, ${stats.failed} failed\n`;
    }
    output += '\n';

    output += 'TEST RESULTS:\n';
    output += '───────────────────────────────────────────────────────────────\n';
    
    for (const result of report.results) {
      const status = result.passed ? '✓ PASS' : '✗ FAIL';
      output += `${status} ${result.testName}\n`;
      output += `      ${result.method} ${result.endpoint}\n`;
      output += `      Status: ${result.actualStatus} (expected: ${result.expectedStatus})\n`;
      output += `      Response Time: ${result.responseTime}ms\n`;
      
      if (result.error) {
        output += `      Error: ${result.error}\n`;
      }
      
      if (result.schemaValidation && !result.schemaValidation.passed) {
        output += `      Schema Validation Failed:\n`;
        result.schemaValidation.errors?.forEach(error => {
          output += `        - ${error}\n`;
        });
      }
      
      output += '\n';
    }

    output += '═══════════════════════════════════════════════════════════════\n';
    
    return output;
  }
}