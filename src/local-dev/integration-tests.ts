#!/usr/bin/env ts-node

/**
 * Integration Tests for Local Development Workflow
 * Tests complete local development stack startup, API endpoints, and hot-swap functionality
 */

import axios, { AxiosResponse } from 'axios';
import * as fs from 'fs';
import * as path from 'path';
import { spawn, ChildProcess } from 'child_process';
import { StartupOrchestrator } from './startup-orchestrator';
import { APIValidator } from './api-validator';
import { TestDataSeeder } from './test-data-seeder';
import { HotSwapService } from './hot-swap-service';
import { BuildManager } from './build-manager';
import { configManager } from './config-manager';
import { createLogger } from '../shared/logger';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';

const logger = createLogger('integration-tests');

export interface IntegrationTestResult {
  testName: string;
  passed: boolean;
  duration: number;
  error?: string;
  details?: any;
  timestamp: string;
}

export interface IntegrationTestReport {
  totalTests: number;
  passed: number;
  failed: number;
  duration: number;
  results: IntegrationTestResult[];
  summary: {
    stackStartup: boolean;
    apiEndpoints: boolean;
    hotSwapFunctionality: boolean;
    dataIntegrity: boolean;
  };
  timestamp: string;
}

export class LocalIntegrationTestRunner {
  private orchestrator: StartupOrchestrator;
  private apiValidator: APIValidator;
  private testDataSeeder: TestDataSeeder;
  private hotSwapService: HotSwapService;
  private buildManager: BuildManager;
  private config = configManager.loadConfig();
  private testResults: IntegrationTestResult[] = [];

  constructor() {
    this.orchestrator = new StartupOrchestrator();
    this.apiValidator = new APIValidator();
    
    // Initialize DynamoDB client for local development
    const dynamoClient = new DynamoDBClient({
      endpoint: `http://localhost:${this.config.server.dynamoPort}`,
      region: 'local',
      credentials: {
        accessKeyId: 'local',
        secretAccessKey: 'local'
      }
    });

    // Get table names from config - use fallback values since config may not have tables defined
    const tableNames = {
      doctorBasicInfo: 'DoctorBasicInfo',
      doctorProfile: 'DoctorProfile',
      consultationServices: 'ConsultationServices',
      doctorAvailability: 'DoctorAvailability',
      patients: 'Patients',
      appointments: 'Appointments'
    };

    this.buildManager = new BuildManager({
      rootDir: path.join(__dirname, '../..'),
      lambdaDirs: this.getLambdaDirectories(),
      outputDir: path.join(__dirname, '../../dist'),
      watchMode: false,
      parallelBuilds: true,
      maxParallelBuilds: 4,
      enableValidation: true,
      enableReporting: true
    });
    this.hotSwapService = new HotSwapService(this.buildManager);
    this.testDataSeeder = new TestDataSeeder(dynamoClient, tableNames);
  }

  /**
   * Run all integration tests
   */
  async runAllTests(): Promise<IntegrationTestReport> {
    const startTime = Date.now();
    logger.info('Starting integration tests');

    try {
      // Test 1: Complete stack startup and initialization
      await this.testStackStartupAndInitialization();

      // Test 2: All API endpoints through local environment
      await this.testAllAPIEndpoints();

      // Test 3: Hot-swap functionality with real code changes
      await this.testHotSwapFunctionality();

      // Test 4: Data consistency and integrity
      await this.testDataConsistencyAndIntegrity();

      // Test 5: API validation and error handling
      await this.testAPIValidationAndErrorHandling();

      // Test 6: Test data seeding and reset functionality
      await this.testDataSeedingAndReset();

    } catch (error: any) {
      logger.error('Integration tests failed with unhandled error', {}, error);
      this.addTestResult('Unhandled Error', false, 0, error.message);
    }

    const duration = Date.now() - startTime;
    const passed = this.testResults.filter(r => r.passed).length;
    const failed = this.testResults.length - passed;

    const report: IntegrationTestReport = {
      totalTests: this.testResults.length,
      passed,
      failed,
      duration,
      results: this.testResults,
      summary: {
        stackStartup: this.getTestResult('Stack Startup and Initialization'),
        apiEndpoints: this.getTestResult('API Endpoints Validation'),
        hotSwapFunctionality: this.getTestResult('Hot-Swap Functionality'),
        dataIntegrity: this.getTestResult('Data Consistency and Integrity')
      },
      timestamp: new Date().toISOString()
    };

    logger.info('Integration tests completed', {
      totalTests: report.totalTests,
      passed: report.passed,
      failed: report.failed,
      duration: duration,
      successRate: `${((passed / this.testResults.length) * 100).toFixed(1)}%`
    });

    return report;
  }

  /**
   * Test complete stack startup and initialization
   * Requirements: 1.1, 1.2, 4.1, 5.1
   */
  private async testStackStartupAndInitialization(): Promise<void> {
    const testName = 'Stack Startup and Initialization';
    const startTime = Date.now();

    try {
      logger.info('Testing stack startup and initialization');

      // Check if stack is already running
      const isRunning = await this.checkIfStackIsRunning();
      if (isRunning) {
        logger.info('Stack is already running, stopping first');
        await this.orchestrator.stop();
        await this.delay(3000);
      }

      // Start the complete stack
      logger.info('Starting local development stack');
      await this.orchestrator.start();

      // Verify all services are healthy
      const status = this.orchestrator.getStatus();
      if (status.phase !== 'ready') {
        throw new Error(`Stack not ready. Current phase: ${status.phase}`);
      }

      // Check service health
      const healthyServices = Object.values(status.services).filter(s => s.status === 'healthy');
      const totalServices = Object.keys(status.services).length;
      
      if (healthyServices.length < totalServices * 0.8) { // At least 80% services should be healthy
        throw new Error(`Insufficient healthy services: ${healthyServices.length}/${totalServices}`);
      }

      // Verify service URLs are accessible
      await this.verifyServiceURLs();

      const duration = Date.now() - startTime;
      this.addTestResult(testName, true, duration, undefined, {
        servicesHealthy: healthyServices.length,
        totalServices,
        startupTime: status.readyTime ? status.readyTime.getTime() - status.startTime.getTime() : 0
      });

      logger.info('Stack startup test passed', {
        servicesHealthy: healthyServices.length,
        totalServices,
        duration: duration
      });

    } catch (error: any) {
      const duration = Date.now() - startTime;
      this.addTestResult(testName, false, duration, error.message);
      logger.error('Stack startup test failed', {}, error);
      throw error; // Re-throw to stop further tests
    }
  }

  /**
   * Test all API endpoints through local environment
   * Requirements: 1.2, 5.1
   */
  private async testAllAPIEndpoints(): Promise<void> {
    const testName = 'API Endpoints Validation';
    const startTime = Date.now();

    try {
      logger.info('Testing all API endpoints');

      // Run comprehensive API validation
      const validationReport = await this.apiValidator.runAllTests();

      // Check if validation was successful
      const successRate = (validationReport.passed / validationReport.totalTests) * 100;
      const minimumSuccessRate = 80; // Require at least 80% success rate

      if (successRate < minimumSuccessRate) {
        throw new Error(`API validation failed. Success rate: ${successRate.toFixed(1)}% (minimum: ${minimumSuccessRate}%)`);
      }

      const duration = Date.now() - startTime;
      this.addTestResult(testName, true, duration, undefined, {
        totalTests: validationReport.totalTests,
        passed: validationReport.passed,
        failed: validationReport.failed,
        successRate: `${successRate.toFixed(1)}%`,
        averageResponseTime: `${validationReport.summary.averageResponseTime.toFixed(0)}ms`
      });

      logger.info('API endpoints test passed', {
        totalTests: validationReport.totalTests,
        passed: validationReport.passed,
        failed: validationReport.failed,
        successRate: `${successRate.toFixed(1)}%`
      });

    } catch (error: any) {
      const duration = Date.now() - startTime;
      this.addTestResult(testName, false, duration, error.message);
      logger.error('API endpoints test failed', {}, error);
    }
  }

  /**
   * Test hot-swap functionality with real code changes
   * Requirements: 4.1
   */
  private async testHotSwapFunctionality(): Promise<void> {
    const testName = 'Hot-Swap Functionality';
    const startTime = Date.now();

    try {
      logger.info('Testing hot-swap functionality');

      // Create a temporary code change
      const testFunction = 'doctor-basic-info';
      const testFile = path.join(__dirname, `../lambdas/${testFunction}/src/handler.ts`);
      
      if (!fs.existsSync(testFile)) {
        throw new Error(`Test file not found: ${testFile}`);
      }

      // Read original content
      const originalContent = fs.readFileSync(testFile, 'utf8');
      
      // Make a temporary change (add a comment)
      const modifiedContent = originalContent.replace(
        '// Handler implementation',
        `// Handler implementation - Test change ${Date.now()}`
      );

      try {
        // Write the change
        fs.writeFileSync(testFile, modifiedContent);
        logger.info('Made temporary code change');

        // Trigger hot-swap
        const hotSwapResult = await this.hotSwapService.triggerHotSwap(testFunction);
        
        if (!hotSwapResult.success) {
          throw new Error(`Hot-swap failed: ${hotSwapResult.error}`);
        }

        // Verify the change was deployed (check build time)
        if (!hotSwapResult.buildTime || hotSwapResult.buildTime > 30000) { // Should complete within 30 seconds
          throw new Error(`Hot-swap took too long: ${hotSwapResult.buildTime}ms`);
        }

        // Test that API still works after hot-swap
        const apiResponse = await axios.get(`http://localhost:${this.config.server.proxyPort}/doctors/basic`, {
          timeout: 10000
        });

        if (apiResponse.status !== 200) {
          throw new Error(`API not working after hot-swap: ${apiResponse.status}`);
        }

        const duration = Date.now() - startTime;
        this.addTestResult(testName, true, duration, undefined, {
          functionName: testFunction,
          buildTime: `${hotSwapResult.buildTime}ms`,
          deployTime: `${hotSwapResult.deployTime}ms`,
          totalTime: `${hotSwapResult.buildTime! + hotSwapResult.deployTime!}ms`
        });

        logger.info('Hot-swap test passed', {
          functionName: testFunction,
          buildTime: hotSwapResult.buildTime,
          deployTime: hotSwapResult.deployTime
        });

      } finally {
        // Restore original content
        fs.writeFileSync(testFile, originalContent);
        logger.info('Restored original code');
      }

    } catch (error: any) {
      const duration = Date.now() - startTime;
      this.addTestResult(testName, false, duration, error.message);
      logger.error('Hot-swap test failed', {}, error);
    }
  }

  /**
   * Test data consistency and integrity
   * Requirements: 7.3, 5.4
   */
  private async testDataConsistencyAndIntegrity(): Promise<void> {
    const testName = 'Data Consistency and Integrity';
    const startTime = Date.now();

    try {
      logger.info('Testing data consistency and integrity');

      // Seed test data
      const seedResult = await this.testDataSeeder.seedData('comprehensive');
      logger.info('Test data seeded', { recordsCreated: seedResult.recordsCreated });

      // Validate data integrity
      const validationResult = await this.testDataSeeder.validateData();
      
      if (!validationResult.valid) {
        throw new Error(`Data validation failed: ${validationResult.errors.join(', ')}`);
      }

      // Test referential integrity through API calls
      await this.testReferentialIntegrityThroughAPI();

      const duration = Date.now() - startTime;
      this.addTestResult(testName, true, duration, undefined, {
        recordsCreated: seedResult.recordsCreated,
        tablesSeeded: seedResult.tablesSeeded,
        validationErrors: validationResult.errors.length,
        validationWarnings: validationResult.warnings.length,
        totalRecords: validationResult.summary.totalRecords,
        validRecords: validationResult.summary.validRecords
      });

      logger.info('Data consistency test passed', {
        recordsCreated: seedResult.recordsCreated,
        validationErrors: validationResult.errors.length
      });

    } catch (error: any) {
      const duration = Date.now() - startTime;
      this.addTestResult(testName, false, duration, error.message);
      logger.error('Data consistency test failed', {}, error);
    }
  }

  /**
   * Test API validation and error handling
   * Requirements: 5.4
   */
  private async testAPIValidationAndErrorHandling(): Promise<void> {
    const testName = 'API Validation and Error Handling';
    const startTime = Date.now();

    try {
      logger.info('Testing API validation and error handling');

      const baseUrl = `http://localhost:${this.config.server.proxyPort}`;
      const errorTests = [
        {
          name: 'Invalid doctor creation',
          method: 'POST',
          url: `${baseUrl}/doctors/basic`,
          payload: { name: '', title: 'Test' }, // Invalid: missing required fields
          expectedStatus: 400
        },
        {
          name: 'Non-existent doctor retrieval',
          method: 'GET',
          url: `${baseUrl}/doctors/basic/non-existent-id`,
          expectedStatus: 404
        },
        {
          name: 'Invalid service creation',
          method: 'POST',
          url: `${baseUrl}/doctors/services`,
          payload: { doctorId: 'non-existent', type: 'video' }, // Invalid: non-existent doctor
          expectedStatus: 404
        }
      ];

      let passedTests = 0;
      for (const test of errorTests) {
        try {
          const response = await axios({
            method: test.method as any,
            url: test.url,
            data: test.payload,
            timeout: 10000,
            validateStatus: () => true // Don't throw on any status
          });

          if (response.status === test.expectedStatus) {
            passedTests++;
            logger.debug(`Error handling test passed: ${test.name}`);
          } else {
            logger.warn(`Error handling test failed: ${test.name}`, {
              expected: test.expectedStatus,
              actual: response.status
            });
          }
        } catch (error) {
          logger.warn(`Error handling test failed with exception: ${test.name}`, {}, error);
        }
      }

      if (passedTests < errorTests.length * 0.8) { // At least 80% should pass
        throw new Error(`Insufficient error handling tests passed: ${passedTests}/${errorTests.length}`);
      }

      const duration = Date.now() - startTime;
      this.addTestResult(testName, true, duration, undefined, {
        totalErrorTests: errorTests.length,
        passedErrorTests: passedTests,
        errorHandlingRate: `${((passedTests / errorTests.length) * 100).toFixed(1)}%`
      });

      logger.info('API validation and error handling test passed', {
        passedTests: passedTests,
        totalTests: errorTests.length
      });

    } catch (error: any) {
      const duration = Date.now() - startTime;
      this.addTestResult(testName, false, duration, error.message);
      logger.error('API validation and error handling test failed', {}, error);
    }
  }

  /**
   * Test data seeding and reset functionality
   * Requirements: 7.3
   */
  private async testDataSeedingAndReset(): Promise<void> {
    const testName = 'Data Seeding and Reset';
    const startTime = Date.now();

    try {
      logger.info('Testing data seeding and reset functionality');

      // Test different data sets
      const dataSets = ['basic', 'comprehensive', 'edge-cases'];
      const seedResults = [];

      for (const dataSet of dataSets) {
        // Clear existing data
        await this.testDataSeeder.clearAllData();
        
        // Seed new data
        const seedResult = await this.testDataSeeder.seedData(dataSet);
        seedResults.push({ dataSet, ...seedResult });
        
        // Validate seeded data
        const validationResult = await this.testDataSeeder.validateData();
        if (!validationResult.valid) {
          throw new Error(`Data validation failed for ${dataSet}: ${validationResult.errors.join(', ')}`);
        }
      }

      // Test final reset
      await this.testDataSeeder.clearAllData();
      const finalValidation = await this.testDataSeeder.validateData();
      
      // After clearing, there should be no records
      if (finalValidation.summary.totalRecords > 0) {
        throw new Error(`Data not properly cleared: ${finalValidation.summary.totalRecords} records remaining`);
      }

      const duration = Date.now() - startTime;
      this.addTestResult(testName, true, duration, undefined, {
        dataSetstested: dataSets.length,
        seedResults: seedResults,
        finalRecordsRemaining: finalValidation.summary.totalRecords
      });

      logger.info('Data seeding and reset test passed', {
        dataSetsTest: dataSets.length,
        finalRecordsRemaining: finalValidation.summary.totalRecords
      });

    } catch (error: any) {
      const duration = Date.now() - startTime;
      this.addTestResult(testName, false, duration, error.message);
      logger.error('Data seeding and reset test failed', {}, error);
    }
  }

  /**
   * Helper methods
   */

  private async checkIfStackIsRunning(): Promise<boolean> {
    try {
      const response = await axios.get(`http://localhost:${this.config.server.proxyPort}/health`, {
        timeout: 5000
      });
      return response.status === 200;
    } catch {
      return false;
    }
  }

  private async verifyServiceURLs(): Promise<void> {
    const serviceUrls = [
      { name: 'API Proxy', url: `http://localhost:${this.config.server.proxyPort}/health` },
      { name: 'SAM Local', url: `http://localhost:${this.config.server.samPort}/ping` },
      { name: 'DynamoDB Local', url: `http://localhost:${this.config.server.dynamoPort}/` }
    ];

    for (const service of serviceUrls) {
      try {
        const response = await axios.get(service.url, { timeout: 10000 });
        if (response.status !== 200) {
          throw new Error(`${service.name} returned status ${response.status}`);
        }
        logger.debug(`Service URL verified: ${service.name}`);
      } catch (error) {
        throw new Error(`Failed to verify ${service.name} at ${service.url}: ${error instanceof Error ? error.message : 'Unknown error'}`);
      }
    }
  }

  private async testReferentialIntegrityThroughAPI(): Promise<void> {
    const baseUrl = `http://localhost:${this.config.server.proxyPort}`;

    // Get all doctors
    const doctorsResponse = await axios.get(`${baseUrl}/doctors/basic`);
    const doctors = doctorsResponse.data.items || [];

    if (doctors.length === 0) {
      throw new Error('No doctors found for referential integrity test');
    }

    // Test that each doctor has corresponding profile, services, and availability
    for (const doctor of doctors.slice(0, 3)) { // Test first 3 doctors
      const doctorId = doctor.doctorId;

      // Check profile exists
      try {
        const profileResponse = await axios.get(`${baseUrl}/doctors/profile/${doctorId}`);
        if (profileResponse.status !== 200) {
          logger.warn(`Doctor ${doctorId} missing profile`);
        }
      } catch (error) {
        logger.warn(`Failed to get profile for doctor ${doctorId}`);
      }

      // Check services exist
      try {
        const servicesResponse = await axios.get(`${baseUrl}/doctors/services/${doctorId}`);
        if (servicesResponse.status !== 200) {
          logger.warn(`Doctor ${doctorId} missing services`);
        }
      } catch (error) {
        logger.warn(`Failed to get services for doctor ${doctorId}`);
      }

      // Check availability exists
      try {
        const availabilityResponse = await axios.get(`${baseUrl}/doctors/availability/${doctorId}`);
        if (availabilityResponse.status !== 200) {
          logger.warn(`Doctor ${doctorId} missing availability`);
        }
      } catch (error) {
        logger.warn(`Failed to get availability for doctor ${doctorId}`);
      }
    }
  }

  private getLambdaDirectories(): string[] {
    const lambdasDir = path.join(__dirname, '../lambdas');
    if (!fs.existsSync(lambdasDir)) {
      return [];
    }

    return fs.readdirSync(lambdasDir)
      .filter(dir => {
        const fullPath = path.join(lambdasDir, dir);
        return fs.statSync(fullPath).isDirectory() && 
               fs.existsSync(path.join(fullPath, 'package.json'));
      })
      .map(dir => path.join(lambdasDir, dir));
  }

  private addTestResult(
    testName: string, 
    passed: boolean, 
    duration: number, 
    error?: string, 
    details?: any
  ): void {
    this.testResults.push({
      testName,
      passed,
      duration,
      error,
      details,
      timestamp: new Date().toISOString()
    });
  }

  private getTestResult(testName: string): boolean {
    const result = this.testResults.find(r => r.testName === testName);
    return result ? result.passed : false;
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Generate test report
   */
  generateReport(report: IntegrationTestReport, format: 'json' | 'html' | 'console' = 'console'): string {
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

  private generateConsoleReport(report: IntegrationTestReport): string {
    const successRate = ((report.passed / report.totalTests) * 100).toFixed(1);
    
    let output = '\n';
    output += '═══════════════════════════════════════════════════════════════\n';
    output += '              INTEGRATION TEST REPORT\n';
    output += '═══════════════════════════════════════════════════════════════\n';
    output += `Generated: ${report.timestamp}\n`;
    output += `Duration: ${report.duration}ms\n`;
    output += `Success Rate: ${successRate}% (${report.passed}/${report.totalTests})\n`;
    output += '\n';

    output += 'SUMMARY:\n';
    output += `  Stack Startup:        ${report.summary.stackStartup ? '✅ PASS' : '❌ FAIL'}\n`;
    output += `  API Endpoints:        ${report.summary.apiEndpoints ? '✅ PASS' : '❌ FAIL'}\n`;
    output += `  Hot-Swap:            ${report.summary.hotSwapFunctionality ? '✅ PASS' : '❌ FAIL'}\n`;
    output += `  Data Integrity:       ${report.summary.dataIntegrity ? '✅ PASS' : '❌ FAIL'}\n`;
    output += '\n';

    output += 'DETAILED RESULTS:\n';
    output += '───────────────────────────────────────────────────────────────\n';
    
    for (const result of report.results) {
      const status = result.passed ? '✅ PASS' : '❌ FAIL';
      output += `${status} ${result.testName}\n`;
      output += `      Duration: ${result.duration}ms\n`;
      
      if (result.error) {
        output += `      Error: ${result.error}\n`;
      }
      
      if (result.details) {
        output += `      Details: ${JSON.stringify(result.details, null, 8)}\n`;
      }
      
      output += '\n';
    }

    output += '═══════════════════════════════════════════════════════════════\n';
    
    return output;
  }

  private generateHtmlReport(report: IntegrationTestReport): string {
    const successRate = ((report.passed / report.totalTests) * 100).toFixed(1);
    const statusClass = report.failed === 0 ? 'success' : 'warning';
    
    return `
<!DOCTYPE html>
<html>
<head>
    <title>Integration Test Report</title>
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
        .details pre { background: #f8f9fa; padding: 10px; border-radius: 3px; overflow-x: auto; }
    </style>
</head>
<body>
    <div class="header">
        <h1>Integration Test Report</h1>
        <p><strong>Generated:</strong> ${report.timestamp}</p>
        <p><strong>Duration:</strong> ${report.duration}ms</p>
        <p class="${statusClass}"><strong>Success Rate:</strong> ${successRate}% (${report.passed}/${report.totalTests})</p>
    </div>

    <div class="summary">
        <div class="summary-card">
            <h3>Test Summary</h3>
            <p><span class="success">✓ Passed: ${report.passed}</span></p>
            <p><span class="error">✗ Failed: ${report.failed}</span></p>
        </div>
        <div class="summary-card">
            <h3>Component Status</h3>
            <p>Stack Startup: ${report.summary.stackStartup ? '<span class="success">✓</span>' : '<span class="error">✗</span>'}</p>
            <p>API Endpoints: ${report.summary.apiEndpoints ? '<span class="success">✓</span>' : '<span class="error">✗</span>'}</p>
            <p>Hot-Swap: ${report.summary.hotSwapFunctionality ? '<span class="success">✓</span>' : '<span class="error">✗</span>'}</p>
            <p>Data Integrity: ${report.summary.dataIntegrity ? '<span class="success">✓</span>' : '<span class="error">✗</span>'}</p>
        </div>
    </div>

    <h2>Detailed Results</h2>
    ${report.results.map(result => `
        <div class="test-result ${result.passed ? 'passed' : 'failed'}">
            <h4>${result.passed ? '✓' : '✗'} ${result.testName}</h4>
            <div class="details">
                <p><strong>Duration:</strong> ${result.duration}ms</p>
                ${result.error ? `<p class="error"><strong>Error:</strong> ${result.error}</p>` : ''}
                ${result.details ? `
                    <div>
                        <strong>Details:</strong>
                        <pre>${JSON.stringify(result.details, null, 2)}</pre>
                    </div>
                ` : ''}
            </div>
        </div>
    `).join('')}
</body>
</html>`;
  }
}

// CLI interface
async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const format = args.includes('--format=html') ? 'html' : 
                args.includes('--format=json') ? 'json' : 'console';
  const outputFile = args.find(arg => arg.startsWith('--output='))?.split('=')[1];

  const runner = new LocalIntegrationTestRunner();
  
  try {
    console.log('🧪 Starting Integration Tests...\n');
    
    const report = await runner.runAllTests();
    const reportContent = runner.generateReport(report, format);
    
    if (outputFile) {
      fs.writeFileSync(outputFile, reportContent);
      console.log(`\n📄 Report saved to: ${outputFile}`);
    } else {
      console.log(reportContent);
    }
    
    // Exit with appropriate code
    process.exit(report.failed === 0 ? 0 : 1);
    
  } catch (error: any) {
    console.error('❌ Integration tests failed:', error.message);
    process.exit(1);
  }
}

// Run if called directly
if (require.main === module) {
  main().catch((error) => {
    console.error('❌ Fatal error:', error.message);
    process.exit(1);
  });
}

// Export is already done above with the class declaration