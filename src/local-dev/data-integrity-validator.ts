/**
 * Data Integrity Validator
 * Validates referential integrity across all normalized tables and API validation/error handling
 */

import { DynamoDBClient, ScanCommand, GetItemCommand } from '@aws-sdk/client-dynamodb';
import { marshall, unmarshall } from '@aws-sdk/util-dynamodb';
import axios from 'axios';
import { TestDataSeeder, ValidationResult } from './test-data-seeder';
import { APIValidator } from './api-validator';
import { configManager } from './config-manager';
import { createLogger } from '../shared/logger';

const logger = createLogger('data-integrity-validator');

export interface IntegrityViolation {
  type: 'missing_reference' | 'orphaned_record' | 'invalid_data' | 'constraint_violation';
  table: string;
  recordId: string;
  field?: string;
  referencedTable?: string;
  referencedId?: string;
  description: string;
  severity: 'error' | 'warning';
}

export interface DataIntegrityReport {
  valid: boolean;
  violations: IntegrityViolation[];
  summary: {
    totalRecords: number;
    tablesChecked: string[];
    violationsByType: Record<string, number>;
    violationsBySeverity: Record<string, number>;
  };
  performanceMetrics: {
    validationTime: number;
    recordsPerSecond: number;
    tablesPerSecond: number;
  };
  timestamp: string;
}

export interface APIValidationReport {
  endpointTests: {
    endpoint: string;
    method: string;
    passed: boolean;
    responseTime: number;
    error?: string;
  }[];
  errorHandlingTests: {
    testName: string;
    passed: boolean;
    expectedStatus: number;
    actualStatus: number;
    error?: string;
  }[];
  schemaValidationTests: {
    endpoint: string;
    passed: boolean;
    schemaErrors?: string[];
  }[];
  summary: {
    totalTests: number;
    passed: number;
    failed: number;
    averageResponseTime: number;
  };
}

export class DataIntegrityValidator {
  private dynamoClient: DynamoDBClient;
  private testDataSeeder: TestDataSeeder;
  private apiValidator: APIValidator;
  private config = configManager.loadConfig();
  private tableNames: Record<string, string>;

  constructor(dynamoClient: DynamoDBClient, tableNames: Record<string, string>) {
    this.dynamoClient = dynamoClient;
    this.tableNames = tableNames;
    this.testDataSeeder = new TestDataSeeder(dynamoClient, tableNames);
    this.apiValidator = new APIValidator();
  }

  /**
   * Validate complete data integrity across all tables
   * Requirements: 7.3, 5.4
   */
  async validateDataIntegrity(): Promise<DataIntegrityReport> {
    const startTime = Date.now();
    logger.info('Starting data integrity validation');

    const violations: IntegrityViolation[] = [];
    let totalRecords = 0;
    const tablesChecked: string[] = [];

    try {
      // 1. Validate referential integrity across normalized tables
      const referentialViolations = await this.validateReferentialIntegrity();
      violations.push(...referentialViolations.violations);
      totalRecords += referentialViolations.recordCount;
      tablesChecked.push(...referentialViolations.tablesChecked);

      // 2. Validate data consistency within tables
      const consistencyViolations = await this.validateDataConsistency();
      violations.push(...consistencyViolations.violations);
      totalRecords += consistencyViolations.recordCount;

      // 3. Validate business rule constraints
      const constraintViolations = await this.validateBusinessConstraints();
      violations.push(...constraintViolations.violations);

      // 4. Validate data completeness
      const completenessViolations = await this.validateDataCompleteness();
      violations.push(...completenessViolations.violations);

      const validationTime = Date.now() - startTime;

      const report: DataIntegrityReport = {
        valid: violations.filter(v => v.severity === 'error').length === 0,
        violations,
        summary: {
          totalRecords,
          tablesChecked: [...new Set(tablesChecked)],
          violationsByType: this.groupViolationsByType(violations),
          violationsBySeverity: this.groupViolationsBySeverity(violations)
        },
        performanceMetrics: {
          validationTime,
          recordsPerSecond: totalRecords > 0 ? Math.round((totalRecords / validationTime) * 1000) : 0,
          tablesPerSecond: tablesChecked.length > 0 ? Math.round((tablesChecked.length / validationTime) * 1000) : 0
        },
        timestamp: new Date().toISOString()
      };

      logger.info('Data integrity validation completed', {
        valid: report.valid,
        totalViolations: violations.length,
        errorViolations: violations.filter(v => v.severity === 'error').length,
        warningViolations: violations.filter(v => v.severity === 'warning').length,
        validationTime: `${validationTime}ms`
      });

      return report;

    } catch (error: any) {
      logger.error('Data integrity validation failed', {}, error);
      throw new Error(`Data integrity validation failed: ${error.message}`);
    }
  }

  /**
   * Validate API endpoints and error handling
   * Requirements: 5.4
   */
  async validateAPIIntegrity(): Promise<APIValidationReport> {
    logger.info('Starting API integrity validation');

    const endpointTests: APIValidationReport['endpointTests'] = [];
    const errorHandlingTests: APIValidationReport['errorHandlingTests'] = [];
    const schemaValidationTests: APIValidationReport['schemaValidationTests'] = [];

    try {
      // 1. Test all CRUD endpoints
      await this.testCRUDEndpoints(endpointTests);

      // 2. Test error handling scenarios
      await this.testErrorHandling(errorHandlingTests);

      // 3. Test schema validation
      await this.testSchemaValidation(schemaValidationTests);

      const totalTests = endpointTests.length + errorHandlingTests.length + schemaValidationTests.length;
      const passed = [
        ...endpointTests.filter(t => t.passed),
        ...errorHandlingTests.filter(t => t.passed),
        ...schemaValidationTests.filter(t => t.passed)
      ].length;

      const averageResponseTime = endpointTests.length > 0 
        ? endpointTests.reduce((sum, test) => sum + test.responseTime, 0) / endpointTests.length 
        : 0;

      return {
        endpointTests,
        errorHandlingTests,
        schemaValidationTests,
        summary: {
          totalTests,
          passed,
          failed: totalTests - passed,
          averageResponseTime
        }
      };

    } catch (error: any) {
      logger.error('API integrity validation failed', {}, error);
      throw new Error(`API integrity validation failed: ${error.message}`);
    }
  }

  /**
   * Test data seeding and reset functionality
   * Requirements: 7.3
   */
  async validateDataSeedingAndReset(): Promise<{
    seedingTests: Array<{
      dataSet: string;
      success: boolean;
      recordsCreated: number;
      validationPassed: boolean;
      error?: string;
    }>;
    resetTest: {
      success: boolean;
      recordsRemaining: number;
      error?: string;
    };
  }> {
    logger.info('Starting data seeding and reset validation');

    const seedingTests: Array<{
      dataSet: string;
      success: boolean;
      recordsCreated: number;
      validationPassed: boolean;
      error?: string;
    }> = [];

    let resetTest = {
      success: false,
      recordsRemaining: 0,
      error: undefined as string | undefined
    };

    try {
      // Test different data sets
      const dataSets = ['basic', 'comprehensive', 'edge-cases'];

      for (const dataSet of dataSets) {
        try {
          // Clear existing data
          await this.testDataSeeder.clearAllData();

          // Seed new data
          const seedResult = await this.testDataSeeder.seedData(dataSet);

          // Validate seeded data
          const validationResult = await this.testDataSeeder.validateData();

          seedingTests.push({
            dataSet,
            success: true,
            recordsCreated: seedResult.recordsCreated,
            validationPassed: validationResult.valid,
            error: validationResult.valid ? undefined : validationResult.errors.join(', ')
          });

          logger.info(`Data seeding test passed for ${dataSet}`, {
            recordsCreated: seedResult.recordsCreated,
            validationPassed: validationResult.valid
          });

        } catch (error: any) {
          seedingTests.push({
            dataSet,
            success: false,
            recordsCreated: 0,
            validationPassed: false,
            error: error.message
          });

          logger.error(`Data seeding test failed for ${dataSet}`, {}, error);
        }
      }

      // Test data reset
      try {
        await this.testDataSeeder.clearAllData();
        const validationResult = await this.testDataSeeder.validateData();

        resetTest = {
          success: validationResult.summary.totalRecords === 0,
          recordsRemaining: validationResult.summary.totalRecords,
          error: validationResult.summary.totalRecords > 0 
            ? `${validationResult.summary.totalRecords} records remaining after reset`
            : undefined
        };

        logger.info('Data reset test completed', {
          success: resetTest.success,
          recordsRemaining: resetTest.recordsRemaining
        });

      } catch (error: any) {
        resetTest = {
          success: false,
          recordsRemaining: -1,
          error: error.message
        };

        logger.error('Data reset test failed', {}, error);
      }

      return { seedingTests, resetTest };

    } catch (error: any) {
      logger.error('Data seeding and reset validation failed', {}, error);
      throw new Error(`Data seeding and reset validation failed: ${error.message}`);
    }
  }

  /**
   * Private validation methods
   */

  private async validateReferentialIntegrity(): Promise<{
    violations: IntegrityViolation[];
    recordCount: number;
    tablesChecked: string[];
  }> {
    const violations: IntegrityViolation[] = [];
    let recordCount = 0;
    const tablesChecked: string[] = [];

    // Get all doctor IDs from basic info table
    const doctorBasicInfoRecords = await this.scanTable(this.tableNames.doctorBasicInfo);
    const validDoctorIds = new Set(doctorBasicInfoRecords.map(r => r.doctorId));
    recordCount += doctorBasicInfoRecords.length;
    tablesChecked.push('DoctorBasicInfo');

    // Check doctor profiles
    const profileRecords = await this.scanTable(this.tableNames.doctorProfile);
    recordCount += profileRecords.length;
    tablesChecked.push('DoctorProfile');

    for (const profile of profileRecords) {
      if (!validDoctorIds.has(profile.doctorId)) {
        violations.push({
          type: 'missing_reference',
          table: 'DoctorProfile',
          recordId: profile.doctorId,
          field: 'doctorId',
          referencedTable: 'DoctorBasicInfo',
          referencedId: profile.doctorId,
          description: `Profile references non-existent doctor: ${profile.doctorId}`,
          severity: 'error'
        });
      }
    }

    // Check consultation services
    const serviceRecords = await this.scanTable(this.tableNames.consultationServices);
    recordCount += serviceRecords.length;
    tablesChecked.push('ConsultationServices');

    for (const service of serviceRecords) {
      if (!validDoctorIds.has(service.doctorId)) {
        violations.push({
          type: 'missing_reference',
          table: 'ConsultationServices',
          recordId: `${service.doctorId}-${service.type}`,
          field: 'doctorId',
          referencedTable: 'DoctorBasicInfo',
          referencedId: service.doctorId,
          description: `Service references non-existent doctor: ${service.doctorId}`,
          severity: 'error'
        });
      }
    }

    // Check doctor availability
    const availabilityRecords = await this.scanTable(this.tableNames.doctorAvailability);
    recordCount += availabilityRecords.length;
    tablesChecked.push('DoctorAvailability');

    for (const availability of availabilityRecords) {
      if (!validDoctorIds.has(availability.doctorId)) {
        violations.push({
          type: 'missing_reference',
          table: 'DoctorAvailability',
          recordId: availability.doctorId,
          field: 'doctorId',
          referencedTable: 'DoctorBasicInfo',
          referencedId: availability.doctorId,
          description: `Availability references non-existent doctor: ${availability.doctorId}`,
          severity: 'error'
        });
      }
    }

    // Check for orphaned basic info records (doctors without profiles)
    for (const doctor of doctorBasicInfoRecords) {
      const hasProfile = profileRecords.some(p => p.doctorId === doctor.doctorId);
      if (!hasProfile) {
        violations.push({
          type: 'orphaned_record',
          table: 'DoctorBasicInfo',
          recordId: doctor.doctorId,
          description: `Doctor has no profile: ${doctor.doctorId}`,
          severity: 'warning'
        });
      }

      const hasServices = serviceRecords.some(s => s.doctorId === doctor.doctorId);
      if (!hasServices) {
        violations.push({
          type: 'orphaned_record',
          table: 'DoctorBasicInfo',
          recordId: doctor.doctorId,
          description: `Doctor has no services: ${doctor.doctorId}`,
          severity: 'warning'
        });
      }

      const hasAvailability = availabilityRecords.some(a => a.doctorId === doctor.doctorId);
      if (!hasAvailability) {
        violations.push({
          type: 'orphaned_record',
          table: 'DoctorBasicInfo',
          recordId: doctor.doctorId,
          description: `Doctor has no availability: ${doctor.doctorId}`,
          severity: 'warning'
        });
      }
    }

    return { violations, recordCount, tablesChecked };
  }

  private async validateDataConsistency(): Promise<{
    violations: IntegrityViolation[];
    recordCount: number;
  }> {
    const violations: IntegrityViolation[] = [];
    let recordCount = 0;

    // Validate doctor basic info consistency
    const doctorRecords = await this.scanTable(this.tableNames.doctorBasicInfo);
    recordCount += doctorRecords.length;

    for (const doctor of doctorRecords) {
      // Check rating bounds
      if (typeof doctor.rating !== 'number' || doctor.rating < 0 || doctor.rating > 5) {
        violations.push({
          type: 'invalid_data',
          table: 'DoctorBasicInfo',
          recordId: doctor.doctorId,
          field: 'rating',
          description: `Invalid rating value: ${doctor.rating} (must be 0-5)`,
          severity: 'error'
        });
      }

      // Check years of experience
      if (typeof doctor.yearsExperience !== 'number' || doctor.yearsExperience < 0) {
        violations.push({
          type: 'invalid_data',
          table: 'DoctorBasicInfo',
          recordId: doctor.doctorId,
          field: 'yearsExperience',
          description: `Invalid years of experience: ${doctor.yearsExperience}`,
          severity: 'error'
        });
      }

      // Check required fields
      const requiredFields = ['name', 'title', 'location', 'imagePath'];
      for (const field of requiredFields) {
        if (!doctor[field] || typeof doctor[field] !== 'string' || doctor[field].trim() === '') {
          violations.push({
            type: 'invalid_data',
            table: 'DoctorBasicInfo',
            recordId: doctor.doctorId,
            field,
            description: `Missing or invalid ${field}`,
            severity: 'error'
          });
        }
      }
    }

    // Validate consultation services consistency
    const serviceRecords = await this.scanTable(this.tableNames.consultationServices);
    recordCount += serviceRecords.length;

    for (const service of serviceRecords) {
      // Check price
      if (typeof service.pricePerHour !== 'number' || service.pricePerHour <= 0) {
        violations.push({
          type: 'invalid_data',
          table: 'ConsultationServices',
          recordId: `${service.doctorId}-${service.type}`,
          field: 'pricePerHour',
          description: `Invalid price: ${service.pricePerHour}`,
          severity: 'error'
        });
      }

      // Check service type
      const validTypes = ['video', 'chat', 'phone', 'in-person'];
      if (!validTypes.includes(service.type)) {
        violations.push({
          type: 'invalid_data',
          table: 'ConsultationServices',
          recordId: `${service.doctorId}-${service.type}`,
          field: 'type',
          description: `Invalid service type: ${service.type}`,
          severity: 'error'
        });
      }
    }

    return { violations, recordCount };
  }

  private async validateBusinessConstraints(): Promise<{
    violations: IntegrityViolation[];
  }> {
    const violations: IntegrityViolation[] = [];

    // Check for duplicate doctor names (business rule: names should be unique)
    const doctorRecords = await this.scanTable(this.tableNames.doctorBasicInfo);
    const nameCount = new Map<string, string[]>();

    for (const doctor of doctorRecords) {
      const name = doctor.name?.toLowerCase();
      if (name) {
        if (!nameCount.has(name)) {
          nameCount.set(name, []);
        }
        nameCount.get(name)!.push(doctor.doctorId);
      }
    }

    for (const [name, doctorIds] of nameCount) {
      if (doctorIds.length > 1) {
        violations.push({
          type: 'constraint_violation',
          table: 'DoctorBasicInfo',
          recordId: doctorIds.join(', '),
          field: 'name',
          description: `Duplicate doctor name: ${name} (IDs: ${doctorIds.join(', ')})`,
          severity: 'warning'
        });
      }
    }

    // Check for doctors with very high ratings but no reviews
    const profileRecords = await this.scanTable(this.tableNames.doctorProfile);
    
    for (const doctor of doctorRecords) {
      if (doctor.rating >= 4.8) {
        const profile = profileRecords.find(p => p.doctorId === doctor.doctorId);
        if (!profile || !profile.reviews || profile.reviews.length === 0) {
          violations.push({
            type: 'constraint_violation',
            table: 'DoctorBasicInfo',
            recordId: doctor.doctorId,
            field: 'rating',
            description: `High rating (${doctor.rating}) without reviews`,
            severity: 'warning'
          });
        }
      }
    }

    return { violations };
  }

  private async validateDataCompleteness(): Promise<{
    violations: IntegrityViolation[];
  }> {
    const violations: IntegrityViolation[] = [];

    // Check if all doctors have complete profiles
    const doctorRecords = await this.scanTable(this.tableNames.doctorBasicInfo);
    const profileRecords = await this.scanTable(this.tableNames.doctorProfile);

    for (const doctor of doctorRecords) {
      const profile = profileRecords.find(p => p.doctorId === doctor.doctorId);
      
      if (profile) {
        // Check profile completeness
        if (!profile.bio || profile.bio.length < 50) {
          violations.push({
            type: 'invalid_data',
            table: 'DoctorProfile',
            recordId: doctor.doctorId,
            field: 'bio',
            description: `Bio too short or missing (${profile.bio?.length || 0} characters)`,
            severity: 'warning'
          });
        }

        if (!profile.specialties || profile.specialties.length === 0) {
          violations.push({
            type: 'invalid_data',
            table: 'DoctorProfile',
            recordId: doctor.doctorId,
            field: 'specialties',
            description: 'No specialties defined',
            severity: 'warning'
          });
        }
      }
    }

    return { violations };
  }

  private async testCRUDEndpoints(endpointTests: APIValidationReport['endpointTests']): Promise<void> {
    const baseUrl = `http://localhost:${this.config.server.proxyPort}`;
    
    const endpoints = [
      { endpoint: '/doctors/basic', method: 'GET' },
      { endpoint: '/doctors/basic', method: 'POST' },
      { endpoint: '/doctors/profile', method: 'POST' },
      { endpoint: '/doctors/services', method: 'POST' },
      { endpoint: '/doctors/availability', method: 'POST' }
    ];

    for (const { endpoint, method } of endpoints) {
      const startTime = Date.now();
      
      try {
        let response;
        
        if (method === 'GET') {
          response = await axios.get(`${baseUrl}${endpoint}`, { timeout: 10000 });
        } else {
          // Use minimal valid payload for POST requests
          const payload = this.getMinimalPayload(endpoint);
          response = await axios.post(`${baseUrl}${endpoint}`, payload, { 
            timeout: 10000,
            validateStatus: () => true // Don't throw on any status
          });
        }

        const responseTime = Date.now() - startTime;
        const passed = response.status >= 200 && response.status < 300;

        endpointTests.push({
          endpoint,
          method,
          passed,
          responseTime,
          error: passed ? undefined : `HTTP ${response.status}: ${response.statusText}`
        });

      } catch (error: any) {
        const responseTime = Date.now() - startTime;
        
        endpointTests.push({
          endpoint,
          method,
          passed: false,
          responseTime,
          error: error.message
        });
      }
    }
  }

  private async testErrorHandling(errorHandlingTests: APIValidationReport['errorHandlingTests']): Promise<void> {
    const baseUrl = `http://localhost:${this.config.server.proxyPort}`;
    
    const errorTests = [
      {
        testName: 'Invalid doctor creation - missing fields',
        endpoint: '/doctors/basic',
        method: 'POST',
        payload: { name: '' }, // Invalid: missing required fields
        expectedStatus: 400
      },
      {
        testName: 'Non-existent doctor retrieval',
        endpoint: '/doctors/basic/non-existent-id',
        method: 'GET',
        expectedStatus: 404
      },
      {
        testName: 'Invalid service creation - non-existent doctor',
        endpoint: '/doctors/services',
        method: 'POST',
        payload: { doctorId: 'non-existent', type: 'video' },
        expectedStatus: 404
      },
      {
        testName: 'Invalid profile creation - missing doctor',
        endpoint: '/doctors/profile',
        method: 'POST',
        payload: { doctorId: 'non-existent', bio: 'Test bio' },
        expectedStatus: 404
      }
    ];

    for (const test of errorTests) {
      try {
        const response = await axios({
          method: test.method as any,
          url: `${baseUrl}${test.endpoint}`,
          data: test.payload,
          timeout: 10000,
          validateStatus: () => true // Don't throw on any status
        });

        errorHandlingTests.push({
          testName: test.testName,
          passed: response.status === test.expectedStatus,
          expectedStatus: test.expectedStatus,
          actualStatus: response.status,
          error: response.status !== test.expectedStatus 
            ? `Expected ${test.expectedStatus}, got ${response.status}`
            : undefined
        });

      } catch (error: any) {
        errorHandlingTests.push({
          testName: test.testName,
          passed: false,
          expectedStatus: test.expectedStatus,
          actualStatus: 0,
          error: error.message
        });
      }
    }
  }

  private async testSchemaValidation(schemaValidationTests: APIValidationReport['schemaValidationTests']): Promise<void> {
    const baseUrl = `http://localhost:${this.config.server.proxyPort}`;
    
    const schemaTests = [
      { endpoint: '/doctors/basic', method: 'GET' },
      { endpoint: '/doctors/aggregated/test-doctor-1', method: 'GET' }
    ];

    for (const { endpoint, method } of schemaTests) {
      try {
        const response = await axios({
          method: method as any,
          url: `${baseUrl}${endpoint}`,
          timeout: 10000,
          validateStatus: () => true
        });

        if (response.status === 200) {
          // Basic schema validation - check if response has expected structure
          const schemaErrors = this.validateResponseSchema(endpoint, response.data);
          
          schemaValidationTests.push({
            endpoint,
            passed: schemaErrors.length === 0,
            schemaErrors: schemaErrors.length > 0 ? schemaErrors : undefined
          });
        } else {
          schemaValidationTests.push({
            endpoint,
            passed: false,
            schemaErrors: [`HTTP ${response.status}: ${response.statusText}`]
          });
        }

      } catch (error: any) {
        schemaValidationTests.push({
          endpoint,
          passed: false,
          schemaErrors: [error.message]
        });
      }
    }
  }

  private getMinimalPayload(endpoint: string): any {
    switch (endpoint) {
      case '/doctors/basic':
        return {
          name: 'Test Doctor',
          title: 'Test Specialist',
          location: 'Test City, TS',
          rating: 4.5,
          yearsExperience: 10,
          imagePath: 'test.png'
        };
      case '/doctors/profile':
        return {
          doctorId: 'test-doctor-1',
          educationalQualification: 'MD',
          specialties: ['test'],
          bio: 'Test bio',
          profileImagePath: 'test.png'
        };
      case '/doctors/services':
        return {
          doctorId: 'test-doctor-1',
          type: 'video',
          pricePerHour: 10000,
          displayName: 'Test Service',
          iconPath: 'test.svg'
        };
      case '/doctors/availability':
        return {
          doctorId: 'test-doctor-1',
          availableDays: ['Monday'],
          workStartTime: '09:00 AM',
          workEndTime: '05:00 PM',
          isRecurring: true
        };
      default:
        return {};
    }
  }

  private validateResponseSchema(endpoint: string, data: any): string[] {
    const errors: string[] = [];

    if (endpoint === '/doctors/basic') {
      if (!data.items || !Array.isArray(data.items)) {
        errors.push('Missing or invalid items array');
      }
      if (typeof data.count !== 'number') {
        errors.push('Missing or invalid count field');
      }
    }

    return errors;
  }

  private async scanTable(tableName: string): Promise<any[]> {
    try {
      const command = new ScanCommand({
        TableName: tableName
      });

      const result = await this.dynamoClient.send(command);
      return result.Items ? result.Items.map(item => unmarshall(item)) : [];
    } catch (error) {
      logger.warn(`Failed to scan table ${tableName}`, {}, error);
      return [];
    }
  }

  private groupViolationsByType(violations: IntegrityViolation[]): Record<string, number> {
    const groups: Record<string, number> = {};
    for (const violation of violations) {
      groups[violation.type] = (groups[violation.type] || 0) + 1;
    }
    return groups;
  }

  private groupViolationsBySeverity(violations: IntegrityViolation[]): Record<string, number> {
    const groups: Record<string, number> = {};
    for (const violation of violations) {
      groups[violation.severity] = (groups[violation.severity] || 0) + 1;
    }
    return groups;
  }

  /**
   * Generate comprehensive integrity report
   */
  generateIntegrityReport(
    integrityReport: DataIntegrityReport,
    apiReport: APIValidationReport,
    seedingReport: any,
    format: 'json' | 'html' | 'console' = 'console'
  ): string {
    const combinedReport = {
      dataIntegrity: integrityReport,
      apiValidation: apiReport,
      dataSeedingAndReset: seedingReport,
      timestamp: new Date().toISOString()
    };

    switch (format) {
      case 'json':
        return JSON.stringify(combinedReport, null, 2);
      
      case 'html':
        return this.generateHtmlIntegrityReport(combinedReport);
      
      case 'console':
      default:
        return this.generateConsoleIntegrityReport(combinedReport);
    }
  }

  private generateConsoleIntegrityReport(report: any): string {
    let output = '\n';
    output += '═══════════════════════════════════════════════════════════════\n';
    output += '              DATA INTEGRITY VALIDATION REPORT\n';
    output += '═══════════════════════════════════════════════════════════════\n';
    output += `Generated: ${report.timestamp}\n\n`;

    // Data Integrity Summary
    const integrityReport = report.dataIntegrity;
    output += 'DATA INTEGRITY:\n';
    output += `  Status: ${integrityReport.valid ? '✅ VALID' : '❌ INVALID'}\n`;
    output += `  Total Records: ${integrityReport.summary.totalRecords}\n`;
    output += `  Tables Checked: ${integrityReport.summary.tablesChecked.join(', ')}\n`;
    output += `  Validation Time: ${integrityReport.performanceMetrics.validationTime}ms\n`;
    output += `  Records/Second: ${integrityReport.performanceMetrics.recordsPerSecond}\n`;
    
    if (integrityReport.violations.length > 0) {
      output += '\n  VIOLATIONS:\n';
      for (const [type, count] of Object.entries(integrityReport.summary.violationsByType)) {
        output += `    ${type}: ${count}\n`;
      }
      
      output += '\n  BY SEVERITY:\n';
      for (const [severity, count] of Object.entries(integrityReport.summary.violationsBySeverity)) {
        output += `    ${severity}: ${count}\n`;
      }
    }

    // API Validation Summary
    const apiReport = report.apiValidation;
    output += '\n\nAPI VALIDATION:\n';
    output += `  Total Tests: ${apiReport.summary.totalTests}\n`;
    output += `  Passed: ${apiReport.summary.passed}\n`;
    output += `  Failed: ${apiReport.summary.failed}\n`;
    output += `  Success Rate: ${((apiReport.summary.passed / apiReport.summary.totalTests) * 100).toFixed(1)}%\n`;
    output += `  Average Response Time: ${apiReport.summary.averageResponseTime.toFixed(0)}ms\n`;

    // Data Seeding Summary
    const seedingReport = report.dataSeedingAndReset;
    output += '\n\nDATA SEEDING & RESET:\n';
    output += `  Seeding Tests: ${seedingReport.seedingTests.length}\n`;
    output += `  Successful Seeds: ${seedingReport.seedingTests.filter((t: any) => t.success).length}\n`;
    output += `  Reset Test: ${seedingReport.resetTest.success ? '✅ PASS' : '❌ FAIL'}\n`;
    output += `  Records After Reset: ${seedingReport.resetTest.recordsRemaining}\n`;

    output += '\n═══════════════════════════════════════════════════════════════\n';
    
    return output;
  }

  private generateHtmlIntegrityReport(report: any): string {
    return `
<!DOCTYPE html>
<html>
<head>
    <title>Data Integrity Validation Report</title>
    <style>
        body { font-family: Arial, sans-serif; margin: 20px; }
        .header { background: #f5f5f5; padding: 20px; border-radius: 5px; margin-bottom: 20px; }
        .section { margin-bottom: 30px; }
        .success { color: #28a745; }
        .warning { color: #ffc107; }
        .error { color: #dc3545; }
        .summary-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 20px; }
        .summary-card { background: #f8f9fa; padding: 15px; border-radius: 5px; }
        .violation { border-left: 4px solid #dc3545; padding: 10px; margin: 5px 0; background: #f8f9fa; }
        .violation.warning { border-left-color: #ffc107; }
    </style>
</head>
<body>
    <div class="header">
        <h1>Data Integrity Validation Report</h1>
        <p><strong>Generated:</strong> ${report.timestamp}</p>
    </div>

    <div class="section">
        <h2>Data Integrity</h2>
        <div class="summary-grid">
            <div class="summary-card">
                <h3>Overall Status</h3>
                <p class="${report.dataIntegrity.valid ? 'success' : 'error'}">
                    ${report.dataIntegrity.valid ? '✅ VALID' : '❌ INVALID'}
                </p>
                <p><strong>Total Records:</strong> ${report.dataIntegrity.summary.totalRecords}</p>
                <p><strong>Validation Time:</strong> ${report.dataIntegrity.performanceMetrics.validationTime}ms</p>
            </div>
            <div class="summary-card">
                <h3>Performance</h3>
                <p><strong>Records/Second:</strong> ${report.dataIntegrity.performanceMetrics.recordsPerSecond}</p>
                <p><strong>Tables/Second:</strong> ${report.dataIntegrity.performanceMetrics.tablesPerSecond}</p>
                <p><strong>Tables Checked:</strong> ${report.dataIntegrity.summary.tablesChecked.join(', ')}</p>
            </div>
        </div>
    </div>

    <div class="section">
        <h2>API Validation</h2>
        <div class="summary-grid">
            <div class="summary-card">
                <h3>Test Results</h3>
                <p><strong>Total Tests:</strong> ${report.apiValidation.summary.totalTests}</p>
                <p class="success"><strong>Passed:</strong> ${report.apiValidation.summary.passed}</p>
                <p class="error"><strong>Failed:</strong> ${report.apiValidation.summary.failed}</p>
                <p><strong>Success Rate:</strong> ${((report.apiValidation.summary.passed / report.apiValidation.summary.totalTests) * 100).toFixed(1)}%</p>
            </div>
            <div class="summary-card">
                <h3>Performance</h3>
                <p><strong>Average Response Time:</strong> ${report.apiValidation.summary.averageResponseTime.toFixed(0)}ms</p>
            </div>
        </div>
    </div>

    <div class="section">
        <h2>Data Seeding & Reset</h2>
        <div class="summary-grid">
            <div class="summary-card">
                <h3>Seeding Tests</h3>
                <p><strong>Total Tests:</strong> ${report.dataSeedingAndReset.seedingTests.length}</p>
                <p class="success"><strong>Successful:</strong> ${report.dataSeedingAndReset.seedingTests.filter((t: any) => t.success).length}</p>
            </div>
            <div class="summary-card">
                <h3>Reset Test</h3>
                <p class="${report.dataSeedingAndReset.resetTest.success ? 'success' : 'error'}">
                    <strong>Status:</strong> ${report.dataSeedingAndReset.resetTest.success ? '✅ PASS' : '❌ FAIL'}
                </p>
                <p><strong>Records Remaining:</strong> ${report.dataSeedingAndReset.resetTest.recordsRemaining}</p>
            </div>
        </div>
    </div>
</body>
</html>`;
  }
}

export { DataIntegrityValidator };