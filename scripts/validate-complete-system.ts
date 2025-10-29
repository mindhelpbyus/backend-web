#!/usr/bin/env ts-node

import { spawn, ChildProcess } from 'child_process';
import { existsSync } from 'fs';
import { join } from 'path';
import axios from 'axios';

interface ValidationResult {
  category: string;
  test: string;
  status: 'PASS' | 'FAIL' | 'SKIP';
  message: string;
  duration?: number;
}

class SystemIntegrationValidator {
  private results: ValidationResult[] = [];
  private startTime: number = Date.now();

  constructor() {
    console.log('🔍 Complete System Integration Validator');
    console.log('=' .repeat(60));
  }

  async validateAll(): Promise<void> {
    try {
      await this.validateLocalEnvironment();
      await this.validateApiEndpoints();
      await this.validateDatabaseConnectivity();
      await this.validateCrossApiConsistency();
      await this.runComprehensiveTests();
      await this.validateErrorHandling();
      await this.performLoadTesting();
      
      this.displayResults();
    } catch (error) {
      console.error('❌ Validation failed:', error);
      process.exit(1);
    }
  }

  private async validateLocalEnvironment(): Promise<void> {
    console.log('\n📋 1. Local Development Environment Validation');
    
    // Check if local.env exists
    this.addResult('Environment', 'Local configuration file exists', 
      existsSync('local.env') ? 'PASS' : 'FAIL',
      existsSync('local.env') ? 'local.env found' : 'local.env not found'
    );

    // Check required environment variables
    const requiredVars = ['NODE_ENV', 'AWS_REGION', 'DYNAMODB_ENDPOINT'];
    for (const envVar of requiredVars) {
      this.addResult('Environment', `${envVar} is set`,
        process.env[envVar] ? 'PASS' : 'FAIL',
        process.env[envVar] ? `Set to: ${process.env[envVar]}` : 'Not set'
      );
    }
  }

  private async validateApiEndpoints(): Promise<void> {
    console.log('\n🌐 2. API Endpoint Validation');
    
    const baseUrl = 'http://localhost:3000';
    const endpoints = [
      '/health',
      '/api-proxy/doctors',
      '/api-proxy/patients',
      '/api-proxy/appointments'
    ];

    for (const endpoint of endpoints) {
      try {
        const response = await axios.get(`${baseUrl}${endpoint}`, { timeout: 5000 });
        this.addResult('API', `${endpoint} responds`,
          response.status < 400 ? 'PASS' : 'FAIL',
          `Status: ${response.status}`
        );
      } catch (error) {
        this.addResult('API', `${endpoint} responds`, 'FAIL',
          `Error: ${error instanceof Error ? error.message : 'Unknown error'}`
        );
      }
    }
  }

  private  private 
async validateDatabaseConnectivity(): Promise<void> {
    console.log('\n🗄️ 3. Database Connectivity Validation');
    
    const dynamoEndpoint = process.env.DYNAMODB_ENDPOINT || 'http://localhost:8000';
    
    try {
      const response = await axios.get(dynamoEndpoint, { timeout: 5000 });
      this.addResult('Database', 'DynamoDB Local connectivity',
        response.status === 400 ? 'PASS' : 'FAIL', // DynamoDB returns 400 for root endpoint
        'DynamoDB Local is accessible'
      );
    } catch (error) {
      this.addResult('Database', 'DynamoDB Local connectivity', 'FAIL',
        `Cannot connect to DynamoDB: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }

    // Test table operations
    try {
      const testResponse = await axios.post(`${dynamoEndpoint}`, {
        headers: {
          'X-Amz-Target': 'DynamoDB_20120810.ListTables',
          'Content-Type': 'application/x-amz-json-1.0'
        }
      });
      
      this.addResult('Database', 'DynamoDB operations', 'PASS',
        'Can perform DynamoDB operations'
      );
    } catch (error) {
      this.addResult('Database', 'DynamoDB operations', 'FAIL',
        `DynamoDB operation failed: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }

  private async validateCrossApiConsistency(): Promise<void> {
    console.log('\n🔄 4. Cross-API Consistency Validation');
    
    const baseUrl = 'http://localhost:3000/api-proxy';
    
    try {
      // Create a test doctor
      const doctorData = {
        firstName: 'Test',
        lastName: 'Doctor',
        email: 'test.doctor@validation.com',
        specialization: 'Validation Medicine',
        licenseNumber: 'VAL123456',
        phoneNumber: '+1555000000'
      };

      const createResponse = await axios.post(`${baseUrl}/doctors`, doctorData);
      
      if (createResponse.status === 201) {
        const doctorId = createResponse.data.data.doctorId;
        
        // Test profile creation
        const profileData = {
          bio: 'Test doctor for validation',
          education: 'Validation University',
          certifications: ['Validation Certified'],
          languages: ['English'],
          yearsOfExperience: 1
        };

        const profileResponse = await axios.post(`${baseUrl}/doctors/${doctorId}/profile`, profileData);
        this.addResult('Consistency', 'Profile creation for existing doctor',
          profileResponse.status === 201 ? 'PASS' : 'FAIL',
          `Profile creation status: ${profileResponse.status}`
        );

        // Test service creation
        const serviceData = {
          serviceName: 'Validation Service',
          description: 'Test service for validation',
          duration: 30,
          price: 100,
          isActive: true
        };

        const serviceResponse = await axios.post(`${baseUrl}/doctors/${doctorId}/services`, serviceData);
        this.addResult('Consistency', 'Service creation for existing doctor',
          serviceResponse.status === 201 ? 'PASS' : 'FAIL',
          `Service creation status: ${serviceResponse.status}`
        );

        // Cleanup
        await axios.delete(`${baseUrl}/doctors/${doctorId}`).catch(() => {});
        
      } else {
        this.addResult('Consistency', 'Doctor creation', 'FAIL',
          `Failed to create test doctor: ${createResponse.status}`
        );
      }
    } catch (error) {
      this.addResult('Consistency', 'Cross-API operations', 'FAIL',
        `Error during consistency validation: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }

  private async runComprehensiveTests(): Promise<void> {
    console.log('\n🧪 5. Comprehensive Test Suite Execution');
    
    const testCommands = [
      { name: 'Unit Tests', command: 'npm', args: ['run', 'test:unit', '--', '--run'] },
      { name: 'Integration Tests', command: 'npm', args: ['run', 'test:integration', '--', '--run'] },
      { name: 'E2E Tests', command: 'npm', args: ['run', 'test:e2e', '--', '--run'] }
    ];

    for (const test of testCommands) {
      try {
        const startTime = Date.now();
        const result = await this.runCommand(test.command, test.args, 60000); // 60 second timeout
        const duration = Date.now() - startTime;
        
        this.addResult('Testing', test.name,
          result.success ? 'PASS' : 'FAIL',
          result.success ? `Completed in ${duration}ms` : `Failed: ${result.error}`,
          duration
        );
      } catch (error) {
        this.addResult('Testing', test.name, 'FAIL',
          `Test execution failed: ${error instanceof Error ? error.message : 'Unknown error'}`
        );
      }
    }
  }

  private async validateErrorHandling(): Promise<void> {
    console.log('\n⚠️ 6. Error Handling Validation');
    
    const baseUrl = 'http://localhost:3000/api-proxy';
    
    // Test 404 error consistency
    const notFoundEndpoints = [
      '/doctors/non-existent-id',
      '/doctors/non-existent-id/profile',
      '/doctors/non-existent-id/services',
      '/doctors/non-existent-id/availability'
    ];

    for (const endpoint of notFoundEndpoints) {
      try {
        const response = await axios.get(`${baseUrl}${endpoint}`);
        this.addResult('Error Handling', `404 handling for ${endpoint}`,
          response.status === 404 ? 'PASS' : 'FAIL',
          `Status: ${response.status}`
        );
      } catch (error) {
        if (error && typeof error === 'object' && 'response' in error && 
            error.response && typeof error.response === 'object' && 'status' in error.response && 
            error.response.status === 404) {
          this.addResult('Error Handling', `404 handling for ${endpoint}`, 'PASS',
            'Correctly returns 404'
          );
        } else {
          this.addResult('Error Handling', `404 handling for ${endpoint}`, 'FAIL',
            `Unexpected error: ${error instanceof Error ? error.message : 'Unknown error'}`
          );
        }
      }
    }

    // Test validation error handling
    try {
      const invalidData = { firstName: '', email: 'invalid-email' };
      const response = await axios.post(`${baseUrl}/doctors`, invalidData);
      
      this.addResult('Error Handling', 'Validation error handling',
        response.status === 400 ? 'PASS' : 'FAIL',
        `Validation response status: ${response.status}`
      );
    } catch (error) {
      if (error && typeof error === 'object' && 'response' in error && 
          error.response && typeof error.response === 'object' && 'status' in error.response && 
          error.response.status === 400) {
        this.addResult('Error Handling', 'Validation error handling', 'PASS',
          'Correctly returns 400 for invalid data'
        );
      } else {
        this.addResult('Error Handling', 'Validation error handling', 'FAIL',
          `Unexpected validation error: ${error instanceof Error ? error.message : 'Unknown error'}`
        );
      }
    }
  }

  private async performLoadTesting(): Promise<void> {
    console.log('\n🚀 7. Load Testing and Performance Validation');
    
    const baseUrl = 'http://localhost:3000/api-proxy';
    const concurrentRequests = 10;
    
    try {
      // Test concurrent doctor creation
      const startTime = Date.now();
      const promises = [];
      
      for (let i = 0; i < concurrentRequests; i++) {
        const doctorData = {
          firstName: `Doctor${i}`,
          lastName: 'LoadTest',
          email: `doctor${i}@loadtest.com`,
          specialization: 'Load Testing',
          licenseNumber: `LOAD${i.toString().padStart(3, '0')}`,
          phoneNumber: `+155500${i.toString().padStart(4, '0')}`
        };
        
        promises.push(axios.post(`${baseUrl}/doctors`, doctorData));
      }
      
      const results = await Promise.allSettled(promises);
      const duration = Date.now() - startTime;
      const successCount = results.filter(r => r.status === 'fulfilled' && r.value.status === 201).length;
      
      this.addResult('Performance', 'Concurrent doctor creation',
        successCount === concurrentRequests ? 'PASS' : 'FAIL',
        `${successCount}/${concurrentRequests} requests succeeded in ${duration}ms`,
        duration
      );

      // Cleanup created doctors
      const doctorIds = results
        .filter((r): r is PromiseFulfilledResult<any> => r.status === 'fulfilled' && r.value.status === 201)
        .map(r => r.value.data.data.doctorId);
      
      for (const doctorId of doctorIds) {
        await axios.delete(`${baseUrl}/doctors/${doctorId}`).catch(() => {});
      }
      
    } catch (error) {
      this.addResult('Performance', 'Load testing', 'FAIL',
        `Load test failed: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }

  private async runCommand(command: string, args: string[], timeout: number = 30000): Promise<{ success: boolean; error?: string }> {
    return new Promise((resolve) => {
      const process = spawn(command, args, { stdio: 'pipe' });
      
      let output = '';
      let errorOutput = '';
      
      process.stdout.on('data', (data) => {
        output += data.toString();
      });
      
      process.stderr.on('data', (data) => {
        errorOutput += data.toString();
      });
      
      const timer = setTimeout(() => {
        process.kill();
        resolve({ success: false, error: 'Command timed out' });
      }, timeout);
      
      process.on('close', (code) => {
        clearTimeout(timer);
        resolve({
          success: code === 0,
          error: code !== 0 ? errorOutput || `Process exited with code ${code}` : undefined
        });
      });
    });
  }

  private addResult(category: string, test: string, status: 'PASS' | 'FAIL' | 'SKIP', message: string, duration?: number): void {
    this.results.push({ category, test, status, message, duration });
    
    const statusIcon = status === 'PASS' ? '✅' : status === 'FAIL' ? '❌' : '⏭️';
    const durationText = duration ? ` (${duration}ms)` : '';
    console.log(`  ${statusIcon} ${test}: ${message}${durationText}`);
  }

  private displayResults(): void {
    const totalTime = Date.now() - this.startTime;
    
    console.log('\n' + '='.repeat(60));
    console.log('📊 VALIDATION SUMMARY');
    console.log('='.repeat(60));
    
    const categories = [...new Set(this.results.map(r => r.category))];
    
    for (const category of categories) {
      const categoryResults = this.results.filter(r => r.category === category);
      const passed = categoryResults.filter(r => r.status === 'PASS').length;
      const failed = categoryResults.filter(r => r.status === 'FAIL').length;
      const skipped = categoryResults.filter(r => r.status === 'SKIP').length;
      
      console.log(`\n${category}:`);
      console.log(`  ✅ Passed: ${passed}`);
      console.log(`  ❌ Failed: ${failed}`);
      console.log(`  ⏭️ Skipped: ${skipped}`);
      console.log(`  📊 Total: ${categoryResults.length}`);
    }
    
    const totalPassed = this.results.filter(r => r.status === 'PASS').length;
    const totalFailed = this.results.filter(r => r.status === 'FAIL').length;
    const totalSkipped = this.results.filter(r => r.status === 'SKIP').length;
    
    console.log('\n' + '='.repeat(60));
    console.log('🎯 OVERALL RESULTS');
    console.log('='.repeat(60));
    console.log(`✅ Total Passed: ${totalPassed}`);
    console.log(`❌ Total Failed: ${totalFailed}`);
    console.log(`⏭️ Total Skipped: ${totalSkipped}`);
    console.log(`📊 Total Tests: ${this.results.length}`);
    console.log(`⏱️ Total Time: ${totalTime}ms`);
    
    const successRate = (totalPassed / (totalPassed + totalFailed)) * 100;
    console.log(`📈 Success Rate: ${successRate.toFixed(1)}%`);
    
    if (totalFailed > 0) {
      console.log('\n❌ FAILED TESTS:');
      this.results
        .filter(r => r.status === 'FAIL')
        .forEach(r => console.log(`  • ${r.category} - ${r.test}: ${r.message}`));
      
      console.log('\n🚨 System validation FAILED. Please address the failed tests before proceeding.');
      process.exit(1);
    } else {
      console.log('\n🎉 System validation PASSED! All tests completed successfully.');
      process.exit(0);
    }
  }
}

// CLI interface
async function main() {
  const args = process.argv.slice(2);
  
  if (args.includes('--help') || args.includes('-h')) {
    console.log(`
🔍 Complete System Integration Validator

Usage: ts-node scripts/validate-complete-system.ts [options]

This script performs comprehensive validation of the entire system including:
- Local development environment setup
- API endpoint connectivity and responses
- Database connectivity and operations
- Cross-API data consistency
- Comprehensive test suite execution
- Error handling validation
- Load testing and performance validation

Options:
  --help, -h    Show this help message

Examples:
  ts-node scripts/validate-complete-system.ts
  npm run validate:system
`);
    return;
  }
  
  const validator = new SystemIntegrationValidator();
  await validator.validateAll();
}

// Run if called directly
if (require.main === module) {
  main().catch(error => {
    console.error('❌ Validation script failed:', error);
    process.exit(1);
  });
}

export { SystemIntegrationValidator };