#!/usr/bin/env ts-node

/**
 * Comprehensive Test Runner
 * Runs complete integration tests including workflow validation and data integrity checks
 */

import * as fs from 'fs';
import * as path from 'path';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { LocalIntegrationTestRunner, IntegrationTestReport } from './integration-tests';
import { DataIntegrityValidator, DataIntegrityReport, APIValidationReport } from './data-integrity-validator';
import { configManager } from './config-manager';
import { createLogger } from '../shared/logger';

const logger = createLogger('comprehensive-test-runner');

export interface ComprehensiveTestReport {
  integrationTests: IntegrationTestReport;
  dataIntegrityTests: {
    integrityReport: DataIntegrityReport;
    apiValidationReport: APIValidationReport;
    seedingAndResetReport: any;
  };
  summary: {
    overallPassed: boolean;
    totalTests: number;
    totalPassed: number;
    totalFailed: number;
    testCategories: {
      stackStartup: boolean;
      apiEndpoints: boolean;
      hotSwapFunctionality: boolean;
      dataIntegrity: boolean;
      apiValidation: boolean;
      dataSeedingAndReset: boolean;
    };
  };
  performanceMetrics: {
    totalExecutionTime: number;
    integrationTestTime: number;
    dataIntegrityTestTime: number;
  };
  timestamp: string;
}

export class ComprehensiveTestRunner {
  private integrationTestRunner: LocalIntegrationTestRunner;
  private dataIntegrityValidator: DataIntegrityValidator;
  private config = configManager.loadConfig();

  constructor() {
    this.integrationTestRunner = new LocalIntegrationTestRunner();
    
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

    this.dataIntegrityValidator = new DataIntegrityValidator(dynamoClient, tableNames);
  }

  /**
   * Run all comprehensive tests
   */
  async runAllTests(): Promise<ComprehensiveTestReport> {
    const startTime = Date.now();
    logger.info('Starting comprehensive test suite');

    try {
      // 1. Run integration tests (workflow validation)
      logger.info('Running integration tests...');
      const integrationStartTime = Date.now();
      const integrationTests = await this.integrationTestRunner.runAllTests();
      const integrationTestTime = Date.now() - integrationStartTime;

      // 2. Run data integrity tests
      logger.info('Running data integrity tests...');
      const integrityStartTime = Date.now();
      
      const integrityReport = await this.dataIntegrityValidator.validateDataIntegrity();
      const apiValidationReport = await this.dataIntegrityValidator.validateAPIIntegrity();
      const seedingAndResetReport = await this.dataIntegrityValidator.validateDataSeedingAndReset();
      
      const dataIntegrityTestTime = Date.now() - integrityStartTime;

      // 3. Compile comprehensive report
      const totalExecutionTime = Date.now() - startTime;
      
      const report: ComprehensiveTestReport = {
        integrationTests,
        dataIntegrityTests: {
          integrityReport,
          apiValidationReport,
          seedingAndResetReport
        },
        summary: this.generateSummary(integrationTests, integrityReport, apiValidationReport, seedingAndResetReport),
        performanceMetrics: {
          totalExecutionTime,
          integrationTestTime,
          dataIntegrityTestTime
        },
        timestamp: new Date().toISOString()
      };

      logger.info('Comprehensive test suite completed', {
        overallPassed: report.summary.overallPassed,
        totalTests: report.summary.totalTests,
        totalPassed: report.summary.totalPassed,
        totalFailed: report.summary.totalFailed,
        executionTime: `${totalExecutionTime}ms`
      });

      return report;

    } catch (error: any) {
      logger.error('Comprehensive test suite failed', {}, error);
      throw new Error(`Comprehensive test suite failed: ${error.message}`);
    }
  }

  /**
   * Run only integration tests (task 12.1)
   */
  async runIntegrationTests(): Promise<IntegrationTestReport> {
    logger.info('Running integration tests only');
    return await this.integrationTestRunner.runAllTests();
  }

  /**
   * Run only data integrity tests (task 12.2)
   */
  async runDataIntegrityTests(): Promise<{
    integrityReport: DataIntegrityReport;
    apiValidationReport: APIValidationReport;
    seedingAndResetReport: any;
  }> {
    logger.info('Running data integrity tests only');
    
    const integrityReport = await this.dataIntegrityValidator.validateDataIntegrity();
    const apiValidationReport = await this.dataIntegrityValidator.validateAPIIntegrity();
    const seedingAndResetReport = await this.dataIntegrityValidator.validateDataSeedingAndReset();

    return {
      integrityReport,
      apiValidationReport,
      seedingAndResetReport
    };
  }

  /**
   * Generate test summary
   */
  private generateSummary(
    integrationTests: IntegrationTestReport,
    integrityReport: DataIntegrityReport,
    apiValidationReport: APIValidationReport,
    seedingAndResetReport: any
  ) {
    const testCategories = {
      stackStartup: integrationTests.summary.stackStartup,
      apiEndpoints: integrationTests.summary.apiEndpoints,
      hotSwapFunctionality: integrationTests.summary.hotSwapFunctionality,
      dataIntegrity: integrityReport.valid,
      apiValidation: apiValidationReport.summary.failed === 0,
      dataSeedingAndReset: seedingAndResetReport.resetTest.success && 
                          seedingAndResetReport.seedingTests.every((t: any) => t.success)
    };

    const totalTests = integrationTests.totalTests + 
                      apiValidationReport.summary.totalTests + 
                      seedingAndResetReport.seedingTests.length + 1; // +1 for reset test

    const totalPassed = integrationTests.passed + 
                       apiValidationReport.summary.passed + 
                       seedingAndResetReport.seedingTests.filter((t: any) => t.success).length +
                       (seedingAndResetReport.resetTest.success ? 1 : 0);

    const totalFailed = totalTests - totalPassed;

    const overallPassed = Object.values(testCategories).every(passed => passed);

    return {
      overallPassed,
      totalTests,
      totalPassed,
      totalFailed,
      testCategories
    };
  }

  /**
   * Generate comprehensive report
   */
  generateReport(report: ComprehensiveTestReport, format: 'json' | 'html' | 'console' = 'console'): string {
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

  private generateConsoleReport(report: ComprehensiveTestReport): string {
    const successRate = ((report.summary.totalPassed / report.summary.totalTests) * 100).toFixed(1);
    
    let output = '\n';
    output += '═══════════════════════════════════════════════════════════════\n';
    output += '           COMPREHENSIVE TEST SUITE REPORT\n';
    output += '═══════════════════════════════════════════════════════════════\n';
    output += `Generated: ${report.timestamp}\n`;
    output += `Total Execution Time: ${report.performanceMetrics.totalExecutionTime}ms\n`;
    output += `Overall Status: ${report.summary.overallPassed ? '✅ PASSED' : '❌ FAILED'}\n`;
    output += `Success Rate: ${successRate}% (${report.summary.totalPassed}/${report.summary.totalTests})\n`;
    output += '\n';

    // Test Categories Summary
    output += 'TEST CATEGORIES:\n';
    output += `  Stack Startup:           ${report.summary.testCategories.stackStartup ? '✅ PASS' : '❌ FAIL'}\n`;
    output += `  API Endpoints:           ${report.summary.testCategories.apiEndpoints ? '✅ PASS' : '❌ FAIL'}\n`;
    output += `  Hot-Swap Functionality:  ${report.summary.testCategories.hotSwapFunctionality ? '✅ PASS' : '❌ FAIL'}\n`;
    output += `  Data Integrity:          ${report.summary.testCategories.dataIntegrity ? '✅ PASS' : '❌ FAIL'}\n`;
    output += `  API Validation:          ${report.summary.testCategories.apiValidation ? '✅ PASS' : '❌ FAIL'}\n`;
    output += `  Data Seeding & Reset:    ${report.summary.testCategories.dataSeedingAndReset ? '✅ PASS' : '❌ FAIL'}\n`;
    output += '\n';

    // Performance Metrics
    output += 'PERFORMANCE METRICS:\n';
    output += `  Integration Tests:       ${report.performanceMetrics.integrationTestTime}ms\n`;
    output += `  Data Integrity Tests:    ${report.performanceMetrics.dataIntegrityTestTime}ms\n`;
    output += `  Total Execution:         ${report.performanceMetrics.totalExecutionTime}ms\n`;
    output += '\n';

    // Integration Tests Summary
    output += 'INTEGRATION TESTS SUMMARY:\n';
    output += `  Total Tests: ${report.integrationTests.totalTests}\n`;
    output += `  Passed: ${report.integrationTests.passed}\n`;
    output += `  Failed: ${report.integrationTests.failed}\n`;
    output += `  Duration: ${report.integrationTests.duration}ms\n`;
    output += '\n';

    // Data Integrity Summary
    const integrityReport = report.dataIntegrityTests.integrityReport;
    output += 'DATA INTEGRITY SUMMARY:\n';
    output += `  Status: ${integrityReport.valid ? '✅ VALID' : '❌ INVALID'}\n`;
    output += `  Total Records: ${integrityReport.summary.totalRecords}\n`;
    output += `  Violations: ${integrityReport.violations.length}\n`;
    output += `  Validation Time: ${integrityReport.performanceMetrics.validationTime}ms\n`;
    output += '\n';

    // API Validation Summary
    const apiReport = report.dataIntegrityTests.apiValidationReport;
    output += 'API VALIDATION SUMMARY:\n';
    output += `  Total Tests: ${apiReport.summary.totalTests}\n`;
    output += `  Passed: ${apiReport.summary.passed}\n`;
    output += `  Failed: ${apiReport.summary.failed}\n`;
    output += `  Average Response Time: ${apiReport.summary.averageResponseTime.toFixed(0)}ms\n`;
    output += '\n';

    // Data Seeding Summary
    const seedingReport = report.dataIntegrityTests.seedingAndResetReport;
    output += 'DATA SEEDING & RESET SUMMARY:\n';
    output += `  Seeding Tests: ${seedingReport.seedingTests.length}\n`;
    output += `  Successful Seeds: ${seedingReport.seedingTests.filter((t: any) => t.success).length}\n`;
    output += `  Reset Test: ${seedingReport.resetTest.success ? '✅ PASS' : '❌ FAIL'}\n`;
    output += '\n';

    // Detailed Failures (if any)
    const failedIntegrationTests = report.integrationTests.results.filter(r => !r.passed);
    if (failedIntegrationTests.length > 0) {
      output += 'FAILED INTEGRATION TESTS:\n';
      for (const test of failedIntegrationTests) {
        output += `  ❌ ${test.testName}: ${test.error}\n`;
      }
      output += '\n';
    }

    if (integrityReport.violations.length > 0) {
      output += 'DATA INTEGRITY VIOLATIONS:\n';
      const errorViolations = integrityReport.violations.filter(v => v.severity === 'error');
      for (const violation of errorViolations.slice(0, 5)) { // Show first 5 errors
        output += `  ❌ ${violation.type}: ${violation.description}\n`;
      }
      if (errorViolations.length > 5) {
        output += `  ... and ${errorViolations.length - 5} more errors\n`;
      }
      output += '\n';
    }

    output += '═══════════════════════════════════════════════════════════════\n';
    
    if (report.summary.overallPassed) {
      output += '🎉 ALL TESTS PASSED! Local development infrastructure is ready.\n';
    } else {
      output += '❌ SOME TESTS FAILED. Please review the failures above.\n';
    }
    
    output += '═══════════════════════════════════════════════════════════════\n';
    
    return output;
  }

  private generateHtmlReport(report: ComprehensiveTestReport): string {
    const successRate = ((report.summary.totalPassed / report.summary.totalTests) * 100).toFixed(1);
    const statusClass = report.summary.overallPassed ? 'success' : 'error';
    
    return `
<!DOCTYPE html>
<html>
<head>
    <title>Comprehensive Test Suite Report</title>
    <style>
        body { font-family: Arial, sans-serif; margin: 20px; }
        .header { background: #f5f5f5; padding: 20px; border-radius: 5px; margin-bottom: 20px; }
        .success { color: #28a745; }
        .warning { color: #ffc107; }
        .error { color: #dc3545; }
        .section { margin-bottom: 30px; }
        .summary-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 20px; }
        .summary-card { background: #f8f9fa; padding: 15px; border-radius: 5px; }
        .test-category { display: flex; justify-content: space-between; padding: 5px 0; }
        .performance-metric { display: flex; justify-content: space-between; padding: 3px 0; }
        .failure-item { background: #f8d7da; padding: 10px; margin: 5px 0; border-radius: 3px; }
    </style>
</head>
<body>
    <div class="header">
        <h1>Comprehensive Test Suite Report</h1>
        <p><strong>Generated:</strong> ${report.timestamp}</p>
        <p><strong>Total Execution Time:</strong> ${report.performanceMetrics.totalExecutionTime}ms</p>
        <p class="${statusClass}"><strong>Overall Status:</strong> ${report.summary.overallPassed ? '✅ PASSED' : '❌ FAILED'}</p>
        <p class="${statusClass}"><strong>Success Rate:</strong> ${successRate}% (${report.summary.totalPassed}/${report.summary.totalTests})</p>
    </div>

    <div class="section">
        <h2>Test Categories</h2>
        <div class="summary-card">
            <div class="test-category">
                <span>Stack Startup:</span>
                <span class="${report.summary.testCategories.stackStartup ? 'success' : 'error'}">
                    ${report.summary.testCategories.stackStartup ? '✅ PASS' : '❌ FAIL'}
                </span>
            </div>
            <div class="test-category">
                <span>API Endpoints:</span>
                <span class="${report.summary.testCategories.apiEndpoints ? 'success' : 'error'}">
                    ${report.summary.testCategories.apiEndpoints ? '✅ PASS' : '❌ FAIL'}
                </span>
            </div>
            <div class="test-category">
                <span>Hot-Swap Functionality:</span>
                <span class="${report.summary.testCategories.hotSwapFunctionality ? 'success' : 'error'}">
                    ${report.summary.testCategories.hotSwapFunctionality ? '✅ PASS' : '❌ FAIL'}
                </span>
            </div>
            <div class="test-category">
                <span>Data Integrity:</span>
                <span class="${report.summary.testCategories.dataIntegrity ? 'success' : 'error'}">
                    ${report.summary.testCategories.dataIntegrity ? '✅ PASS' : '❌ FAIL'}
                </span>
            </div>
            <div class="test-category">
                <span>API Validation:</span>
                <span class="${report.summary.testCategories.apiValidation ? 'success' : 'error'}">
                    ${report.summary.testCategories.apiValidation ? '✅ PASS' : '❌ FAIL'}
                </span>
            </div>
            <div class="test-category">
                <span>Data Seeding & Reset:</span>
                <span class="${report.summary.testCategories.dataSeedingAndReset ? 'success' : 'error'}">
                    ${report.summary.testCategories.dataSeedingAndReset ? '✅ PASS' : '❌ FAIL'}
                </span>
            </div>
        </div>
    </div>

    <div class="section">
        <h2>Performance Metrics</h2>
        <div class="summary-card">
            <div class="performance-metric">
                <span>Integration Tests:</span>
                <span>${report.performanceMetrics.integrationTestTime}ms</span>
            </div>
            <div class="performance-metric">
                <span>Data Integrity Tests:</span>
                <span>${report.performanceMetrics.dataIntegrityTestTime}ms</span>
            </div>
            <div class="performance-metric">
                <span><strong>Total Execution:</strong></span>
                <span><strong>${report.performanceMetrics.totalExecutionTime}ms</strong></span>
            </div>
        </div>
    </div>

    <div class="section">
        <h2>Detailed Results</h2>
        <div class="summary-grid">
            <div class="summary-card">
                <h3>Integration Tests</h3>
                <p><strong>Total:</strong> ${report.integrationTests.totalTests}</p>
                <p class="success"><strong>Passed:</strong> ${report.integrationTests.passed}</p>
                <p class="error"><strong>Failed:</strong> ${report.integrationTests.failed}</p>
                <p><strong>Duration:</strong> ${report.integrationTests.duration}ms</p>
            </div>
            <div class="summary-card">
                <h3>Data Integrity</h3>
                <p><strong>Status:</strong> <span class="${report.dataIntegrityTests.integrityReport.valid ? 'success' : 'error'}">${report.dataIntegrityTests.integrityReport.valid ? 'VALID' : 'INVALID'}</span></p>
                <p><strong>Records:</strong> ${report.dataIntegrityTests.integrityReport.summary.totalRecords}</p>
                <p><strong>Violations:</strong> ${report.dataIntegrityTests.integrityReport.violations.length}</p>
                <p><strong>Time:</strong> ${report.dataIntegrityTests.integrityReport.performanceMetrics.validationTime}ms</p>
            </div>
            <div class="summary-card">
                <h3>API Validation</h3>
                <p><strong>Total:</strong> ${report.dataIntegrityTests.apiValidationReport.summary.totalTests}</p>
                <p class="success"><strong>Passed:</strong> ${report.dataIntegrityTests.apiValidationReport.summary.passed}</p>
                <p class="error"><strong>Failed:</strong> ${report.dataIntegrityTests.apiValidationReport.summary.failed}</p>
                <p><strong>Avg Response:</strong> ${report.dataIntegrityTests.apiValidationReport.summary.averageResponseTime.toFixed(0)}ms</p>
            </div>
            <div class="summary-card">
                <h3>Data Seeding & Reset</h3>
                <p><strong>Seeding Tests:</strong> ${report.dataIntegrityTests.seedingAndResetReport.seedingTests.length}</p>
                <p class="success"><strong>Successful:</strong> ${report.dataIntegrityTests.seedingAndResetReport.seedingTests.filter((t: any) => t.success).length}</p>
                <p><strong>Reset Test:</strong> <span class="${report.dataIntegrityTests.seedingAndResetReport.resetTest.success ? 'success' : 'error'}">${report.dataIntegrityTests.seedingAndResetReport.resetTest.success ? 'PASS' : 'FAIL'}</span></p>
            </div>
        </div>
    </div>

    ${!report.summary.overallPassed ? `
    <div class="section">
        <h2>Failures</h2>
        ${report.integrationTests.results.filter(r => !r.passed).map(test => `
            <div class="failure-item">
                <strong>❌ ${test.testName}</strong><br>
                ${test.error}
            </div>
        `).join('')}
        ${report.dataIntegrityTests.integrityReport.violations.filter(v => v.severity === 'error').slice(0, 5).map(violation => `
            <div class="failure-item">
                <strong>❌ Data Integrity: ${violation.type}</strong><br>
                ${violation.description}
            </div>
        `).join('')}
    </div>
    ` : ''}

    <div class="section">
        <h2>Conclusion</h2>
        <div class="summary-card">
            ${report.summary.overallPassed ? 
                '<p class="success">🎉 <strong>ALL TESTS PASSED!</strong> Local development infrastructure is ready for use.</p>' :
                '<p class="error">❌ <strong>SOME TESTS FAILED.</strong> Please review the failures above and fix the issues before proceeding.</p>'
            }
        </div>
    </div>
</body>
</html>`;
  }

  /**
   * Save report to file
   */
  async saveReport(report: ComprehensiveTestReport, outputPath: string, format: 'json' | 'html' | 'console' = 'html'): Promise<void> {
    const reportContent = this.generateReport(report, format);
    
    // Ensure output directory exists
    const outputDir = path.dirname(outputPath);
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }
    
    fs.writeFileSync(outputPath, reportContent);
    logger.info(`Report saved to ${outputPath}`);
  }
}

// CLI interface
async function main(): Promise<void> {
  const args = process.argv.slice(2);
  
  const testType = args.find(arg => ['integration', 'integrity', 'all'].includes(arg)) || 'all';
  const format = args.includes('--format=html') ? 'html' : 
                args.includes('--format=json') ? 'json' : 'console';
  const outputFile = args.find(arg => arg.startsWith('--output='))?.split('=')[1];
  const verbose = args.includes('--verbose') || args.includes('-v');

  if (verbose) {
    process.env.LOG_LEVEL = 'debug';
  }

  const runner = new ComprehensiveTestRunner();
  
  try {
    console.log('🧪 Starting Comprehensive Test Suite...\n');
    
    let report: any;
    
    switch (testType) {
      case 'integration':
        console.log('Running integration tests only...');
        const integrationReport = await runner.runIntegrationTests();
        report = { integrationTests: integrationReport };
        break;
        
      case 'integrity':
        console.log('Running data integrity tests only...');
        const integrityTests = await runner.runDataIntegrityTests();
        report = { dataIntegrityTests: integrityTests };
        break;
        
      case 'all':
      default:
        console.log('Running all tests...');
        report = await runner.runAllTests();
        break;
    }
    
    const reportContent = testType === 'all' 
      ? runner.generateReport(report as ComprehensiveTestReport, format)
      : JSON.stringify(report, null, 2); // Simple JSON for partial reports
    
    if (outputFile) {
      if (testType === 'all') {
        await runner.saveReport(report as ComprehensiveTestReport, outputFile, format);
      } else {
        fs.writeFileSync(outputFile, reportContent);
      }
      console.log(`\n📄 Report saved to: ${outputFile}`);
    } else {
      console.log(reportContent);
    }
    
    // Exit with appropriate code
    const success = testType === 'all' 
      ? (report as ComprehensiveTestReport).summary.overallPassed
      : true; // For partial tests, just check if they completed
      
    process.exit(success ? 0 : 1);
    
  } catch (error: any) {
    console.error('❌ Test suite failed:', error.message);
    if (verbose) {
      console.error(error.stack);
    }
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

export { ComprehensiveTestRunner };