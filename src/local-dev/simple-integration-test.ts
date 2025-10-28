#!/usr/bin/env ts-node

/**
 * Simple Integration Test
 * Basic validation of local development workflow without complex dependencies
 */

import axios from 'axios';
import * as fs from 'fs';
import * as path from 'path';

interface TestResult {
  testName: string;
  passed: boolean;
  duration: number;
  error?: string;
  details?: any;
}

class SimpleIntegrationTest {
  private results: TestResult[] = [];
  private baseUrl = 'http://localhost:3001';

  async runTests(): Promise<void> {
    console.log('🧪 Running Simple Integration Tests...\n');

    // Test 1: Check if API proxy is running
    await this.testAPIProxyHealth();

    // Test 2: Check if DynamoDB Local is accessible
    await this.testDynamoDBAccess();

    // Test 3: Test basic API endpoints
    await this.testBasicAPIEndpoints();

    // Test 4: Test error handling
    await this.testErrorHandling();

    // Generate report
    this.generateReport();
  }

  private async testAPIProxyHealth(): Promise<void> {
    const testName = 'API Proxy Health Check';
    const startTime = Date.now();

    try {
      const response = await axios.get(`${this.baseUrl}/health`, { timeout: 5000 });
      
      if (response.status === 200) {
        this.addResult(testName, true, Date.now() - startTime, undefined, {
          status: response.status,
          data: response.data
        });
      } else {
        this.addResult(testName, false, Date.now() - startTime, `Unexpected status: ${response.status}`);
      }
    } catch (error: any) {
      this.addResult(testName, false, Date.now() - startTime, error.message);
    }
  }

  private async testDynamoDBAccess(): Promise<void> {
    const testName = 'DynamoDB Local Access';
    const startTime = Date.now();

    try {
      const response = await axios.get('http://localhost:8000/', { timeout: 5000 });
      
      if (response.status === 400) { // DynamoDB returns 400 for root path, which is expected
        this.addResult(testName, true, Date.now() - startTime, undefined, {
          status: response.status,
          message: 'DynamoDB Local is accessible'
        });
      } else {
        this.addResult(testName, true, Date.now() - startTime, undefined, {
          status: response.status,
          message: 'DynamoDB Local responded'
        });
      }
    } catch (error: any) {
      if (error.response && error.response.status === 400) {
        // This is expected for DynamoDB Local root path
        this.addResult(testName, true, Date.now() - startTime, undefined, {
          status: 400,
          message: 'DynamoDB Local is accessible (expected 400 response)'
        });
      } else {
        this.addResult(testName, false, Date.now() - startTime, error.message);
      }
    }
  }

  private async testBasicAPIEndpoints(): Promise<void> {
    const endpoints = [
      { path: '/doctors/basic', method: 'GET', expectedStatus: 200 },
      { path: '/doctors/aggregated/test-doctor-1', method: 'GET', expectedStatus: [200, 404] } // 404 is acceptable if no test data
    ];

    for (const endpoint of endpoints) {
      const testName = `${endpoint.method} ${endpoint.path}`;
      const startTime = Date.now();

      try {
        const response = await axios({
          method: endpoint.method as any,
          url: `${this.baseUrl}${endpoint.path}`,
          timeout: 10000,
          validateStatus: () => true // Don't throw on any status
        });

        const expectedStatuses = Array.isArray(endpoint.expectedStatus) 
          ? endpoint.expectedStatus 
          : [endpoint.expectedStatus];

        if (expectedStatuses.includes(response.status)) {
          this.addResult(testName, true, Date.now() - startTime, undefined, {
            status: response.status,
            dataLength: JSON.stringify(response.data).length
          });
        } else {
          this.addResult(testName, false, Date.now() - startTime, 
            `Unexpected status: ${response.status}, expected: ${expectedStatuses.join(' or ')}`);
        }
      } catch (error: any) {
        this.addResult(testName, false, Date.now() - startTime, error.message);
      }
    }
  }

  private async testErrorHandling(): Promise<void> {
    const errorTests = [
      {
        name: 'Non-existent endpoint',
        path: '/non-existent-endpoint',
        method: 'GET',
        expectedStatus: 404
      },
      {
        name: 'Non-existent doctor',
        path: '/doctors/basic/non-existent-id',
        method: 'GET',
        expectedStatus: 404
      }
    ];

    for (const test of errorTests) {
      const testName = `Error Handling: ${test.name}`;
      const startTime = Date.now();

      try {
        const response = await axios({
          method: test.method as any,
          url: `${this.baseUrl}${test.path}`,
          timeout: 10000,
          validateStatus: () => true // Don't throw on any status
        });

        if (response.status === test.expectedStatus) {
          this.addResult(testName, true, Date.now() - startTime, undefined, {
            status: response.status,
            message: 'Correct error response'
          });
        } else {
          this.addResult(testName, false, Date.now() - startTime, 
            `Expected status ${test.expectedStatus}, got ${response.status}`);
        }
      } catch (error: any) {
        this.addResult(testName, false, Date.now() - startTime, error.message);
      }
    }
  }

  private addResult(testName: string, passed: boolean, duration: number, error?: string, details?: any): void {
    this.results.push({
      testName,
      passed,
      duration,
      error,
      details
    });
  }

  private generateReport(): void {
    const passed = this.results.filter(r => r.passed).length;
    const failed = this.results.length - passed;
    const successRate = ((passed / this.results.length) * 100).toFixed(1);

    console.log('\n═══════════════════════════════════════════════════════════════');
    console.log('                SIMPLE INTEGRATION TEST REPORT');
    console.log('═══════════════════════════════════════════════════════════════');
    console.log(`Total Tests: ${this.results.length}`);
    console.log(`Passed: ${passed}`);
    console.log(`Failed: ${failed}`);
    console.log(`Success Rate: ${successRate}%`);
    console.log('');

    console.log('DETAILED RESULTS:');
    console.log('───────────────────────────────────────────────────────────────');

    for (const result of this.results) {
      const status = result.passed ? '✅ PASS' : '❌ FAIL';
      console.log(`${status} ${result.testName}`);
      console.log(`      Duration: ${result.duration}ms`);
      
      if (result.error) {
        console.log(`      Error: ${result.error}`);
      }
      
      if (result.details) {
        console.log(`      Details: ${JSON.stringify(result.details)}`);
      }
      
      console.log('');
    }

    console.log('═══════════════════════════════════════════════════════════════');
    
    if (failed === 0) {
      console.log('🎉 ALL TESTS PASSED! Local development infrastructure is working.');
    } else {
      console.log('❌ SOME TESTS FAILED. Please check the local development stack.');
      console.log('');
      console.log('Troubleshooting:');
      console.log('  1. Ensure local development stack is running: npm run dev:start');
      console.log('  2. Check service status: npm run dev:status');
      console.log('  3. View logs: npm run dev:logs');
    }
    
    console.log('═══════════════════════════════════════════════════════════════');

    // Exit with appropriate code
    process.exit(failed === 0 ? 0 : 1);
  }
}

// Run the tests
async function main(): Promise<void> {
  const tester = new SimpleIntegrationTest();
  
  try {
    await tester.runTests();
  } catch (error: any) {
    console.error('❌ Test runner failed:', error.message);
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

export { SimpleIntegrationTest };