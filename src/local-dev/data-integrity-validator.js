"use strict";
/**
 * Data Integrity Validator
 * Validates referential integrity across all normalized tables and API validation/error handling
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DataIntegrityValidator = void 0;
const client_dynamodb_1 = require("@aws-sdk/client-dynamodb");
const util_dynamodb_1 = require("@aws-sdk/util-dynamodb");
const axios_1 = __importDefault(require("axios"));
const test_data_seeder_1 = require("./test-data-seeder");
const api_validator_1 = require("./api-validator");
const config_manager_1 = require("./config-manager");
const logger_1 = require("../shared/logger");
const logger = (0, logger_1.createLogger)('data-integrity-validator');
class DataIntegrityValidator {
    constructor(dynamoClient, tableNames) {
        this.config = config_manager_1.configManager.loadConfig();
        this.dynamoClient = dynamoClient;
        this.tableNames = tableNames;
        this.testDataSeeder = new test_data_seeder_1.TestDataSeeder(dynamoClient, tableNames);
        this.apiValidator = new api_validator_1.APIValidator();
    }
    /**
     * Validate complete data integrity across all tables
     * Requirements: 7.3, 5.4
     */
    async validateDataIntegrity() {
        const startTime = Date.now();
        logger.info('Starting data integrity validation');
        const violations = [];
        let totalRecords = 0;
        const tablesChecked = [];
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
            const report = {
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
        }
        catch (error) {
            logger.error('Data integrity validation failed', {}, error);
            throw new Error(`Data integrity validation failed: ${error.message}`);
        }
    }
    /**
     * Validate API endpoints and error handling
     * Requirements: 5.4
     */
    async validateAPIIntegrity() {
        logger.info('Starting API integrity validation');
        const endpointTests = [];
        const errorHandlingTests = [];
        const schemaValidationTests = [];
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
        }
        catch (error) {
            logger.error('API integrity validation failed', {}, error);
            throw new Error(`API integrity validation failed: ${error.message}`);
        }
    }
    /**
     * Test data seeding and reset functionality
     * Requirements: 7.3
     */
    async validateDataSeedingAndReset() {
        logger.info('Starting data seeding and reset validation');
        const seedingTests = [];
        let resetTest = {
            success: false,
            recordsRemaining: 0,
            error: undefined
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
                }
                catch (error) {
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
            }
            catch (error) {
                resetTest = {
                    success: false,
                    recordsRemaining: -1,
                    error: error.message
                };
                logger.error('Data reset test failed', {}, error);
            }
            return { seedingTests, resetTest };
        }
        catch (error) {
            logger.error('Data seeding and reset validation failed', {}, error);
            throw new Error(`Data seeding and reset validation failed: ${error.message}`);
        }
    }
    /**
     * Private validation methods
     */
    async validateReferentialIntegrity() {
        const violations = [];
        let recordCount = 0;
        const tablesChecked = [];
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
    async validateDataConsistency() {
        const violations = [];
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
    async validateBusinessConstraints() {
        var _a;
        const violations = [];
        // Check for duplicate doctor names (business rule: names should be unique)
        const doctorRecords = await this.scanTable(this.tableNames.doctorBasicInfo);
        const nameCount = new Map();
        for (const doctor of doctorRecords) {
            const name = (_a = doctor.name) === null || _a === void 0 ? void 0 : _a.toLowerCase();
            if (name) {
                if (!nameCount.has(name)) {
                    nameCount.set(name, []);
                }
                nameCount.get(name).push(doctor.doctorId);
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
    async validateDataCompleteness() {
        var _a;
        const violations = [];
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
                        description: `Bio too short or missing (${((_a = profile.bio) === null || _a === void 0 ? void 0 : _a.length) || 0} characters)`,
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
    async testCRUDEndpoints(endpointTests) {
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
                    response = await axios_1.default.get(`${baseUrl}${endpoint}`, { timeout: 10000 });
                }
                else {
                    // Use minimal valid payload for POST requests
                    const payload = this.getMinimalPayload(endpoint);
                    response = await axios_1.default.post(`${baseUrl}${endpoint}`, payload, {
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
            }
            catch (error) {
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
    async testErrorHandling(errorHandlingTests) {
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
                const response = await (0, axios_1.default)({
                    method: test.method,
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
            }
            catch (error) {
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
    async testSchemaValidation(schemaValidationTests) {
        const baseUrl = `http://localhost:${this.config.server.proxyPort}`;
        const schemaTests = [
            { endpoint: '/doctors/basic', method: 'GET' },
            { endpoint: '/doctors/aggregated/test-doctor-1', method: 'GET' }
        ];
        for (const { endpoint, method } of schemaTests) {
            try {
                const response = await (0, axios_1.default)({
                    method: method,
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
                }
                else {
                    schemaValidationTests.push({
                        endpoint,
                        passed: false,
                        schemaErrors: [`HTTP ${response.status}: ${response.statusText}`]
                    });
                }
            }
            catch (error) {
                schemaValidationTests.push({
                    endpoint,
                    passed: false,
                    schemaErrors: [error.message]
                });
            }
        }
    }
    getMinimalPayload(endpoint) {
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
    validateResponseSchema(endpoint, data) {
        const errors = [];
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
    async scanTable(tableName) {
        try {
            const command = new client_dynamodb_1.ScanCommand({
                TableName: tableName
            });
            const result = await this.dynamoClient.send(command);
            return result.Items ? result.Items.map(item => (0, util_dynamodb_1.unmarshall)(item)) : [];
        }
        catch (error) {
            logger.warn(`Failed to scan table ${tableName}`, {}, error);
            return [];
        }
    }
    groupViolationsByType(violations) {
        const groups = {};
        for (const violation of violations) {
            groups[violation.type] = (groups[violation.type] || 0) + 1;
        }
        return groups;
    }
    groupViolationsBySeverity(violations) {
        const groups = {};
        for (const violation of violations) {
            groups[violation.severity] = (groups[violation.severity] || 0) + 1;
        }
        return groups;
    }
    /**
     * Generate comprehensive integrity report
     */
    generateIntegrityReport(integrityReport, apiReport, seedingReport, format = 'console') {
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
    generateConsoleIntegrityReport(report) {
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
        output += `  Successful Seeds: ${seedingReport.seedingTests.filter((t) => t.success).length}\n`;
        output += `  Reset Test: ${seedingReport.resetTest.success ? '✅ PASS' : '❌ FAIL'}\n`;
        output += `  Records After Reset: ${seedingReport.resetTest.recordsRemaining}\n`;
        output += '\n═══════════════════════════════════════════════════════════════\n';
        return output;
    }
    generateHtmlIntegrityReport(report) {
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
                <p class="success"><strong>Successful:</strong> ${report.dataSeedingAndReset.seedingTests.filter((t) => t.success).length}</p>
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
exports.DataIntegrityValidator = DataIntegrityValidator;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiZGF0YS1pbnRlZ3JpdHktdmFsaWRhdG9yLmpzIiwic291cmNlUm9vdCI6IiIsInNvdXJjZXMiOlsiZGF0YS1pbnRlZ3JpdHktdmFsaWRhdG9yLnRzIl0sIm5hbWVzIjpbXSwibWFwcGluZ3MiOiI7QUFBQTs7O0dBR0c7Ozs7OztBQUVILDhEQUF1RjtBQUN2RiwwREFBOEQ7QUFDOUQsa0RBQTBCO0FBQzFCLHlEQUFzRTtBQUN0RSxtREFBK0M7QUFDL0MscURBQWlEO0FBQ2pELDZDQUFnRDtBQUVoRCxNQUFNLE1BQU0sR0FBRyxJQUFBLHFCQUFZLEVBQUMsMEJBQTBCLENBQUMsQ0FBQztBQTBEeEQsTUFBYSxzQkFBc0I7SUFPakMsWUFBWSxZQUE0QixFQUFFLFVBQWtDO1FBSHBFLFdBQU0sR0FBRyw4QkFBYSxDQUFDLFVBQVUsRUFBRSxDQUFDO1FBSTFDLElBQUksQ0FBQyxZQUFZLEdBQUcsWUFBWSxDQUFDO1FBQ2pDLElBQUksQ0FBQyxVQUFVLEdBQUcsVUFBVSxDQUFDO1FBQzdCLElBQUksQ0FBQyxjQUFjLEdBQUcsSUFBSSxpQ0FBYyxDQUFDLFlBQVksRUFBRSxVQUFVLENBQUMsQ0FBQztRQUNuRSxJQUFJLENBQUMsWUFBWSxHQUFHLElBQUksNEJBQVksRUFBRSxDQUFDO0lBQ3pDLENBQUM7SUFFRDs7O09BR0c7SUFDSCxLQUFLLENBQUMscUJBQXFCO1FBQ3pCLE1BQU0sU0FBUyxHQUFHLElBQUksQ0FBQyxHQUFHLEVBQUUsQ0FBQztRQUM3QixNQUFNLENBQUMsSUFBSSxDQUFDLG9DQUFvQyxDQUFDLENBQUM7UUFFbEQsTUFBTSxVQUFVLEdBQXlCLEVBQUUsQ0FBQztRQUM1QyxJQUFJLFlBQVksR0FBRyxDQUFDLENBQUM7UUFDckIsTUFBTSxhQUFhLEdBQWEsRUFBRSxDQUFDO1FBRW5DLElBQUksQ0FBQztZQUNILDZEQUE2RDtZQUM3RCxNQUFNLHFCQUFxQixHQUFHLE1BQU0sSUFBSSxDQUFDLDRCQUE0QixFQUFFLENBQUM7WUFDeEUsVUFBVSxDQUFDLElBQUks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QUFDOzs7Ozs7Ozs7O21EQVVyRSxNQUFNLENBQUMsbUJBQW1CLENBQUMsWUFBWSxDQUFDLE1BQU07a0VBQy9CLE1BQU0sQ0FBQyxtQkFBbUIsQ0FBQyxZQUFZLENBQUMsTUFBTSxDQUFDLENBQUMsQ0FBTSxFQUFFLEVBQUUsQ0FBQyxDQUFDLENBQUMsT0FBTyxDQUFDLENBQUMsTUFBTTs7Ozs0QkFJbEgsTUFBTSxDQUFDLG1CQUFtQixDQUFDLFNBQVMsQ0FBQyxPQUFPLENBQUMsQ0FBQyxDQUFDLFNBQVMsQ0FBQyxDQUFDLENBQUMsT0FBTzsrQ0FDL0MsTUFBTSxDQUFDLG1CQUFtQixDQUFDLFNBQVMsQ0FBQyxPQUFPLENBQUMsQ0FBQyxDQUFDLFFBQVEsQ0FBQyxDQUFDLENBQUMsUUFBUTs7eURBRXhELE1BQU0sQ0FBQyxtQkFBbUIsQ0FBQyxTQUFTLENBQUMsZ0JBQWdCOzs7OztRQUt0RyxDQUFDO0lBQ1AsQ0FBQztDQUNGO0FBcjdCRCx3REFxN0JDIiwic291cmNlc0NvbnRlbnQiOlsiLyoqXG4gKiBEYXRhIEludGVncml0eSBWYWxpZGF0b3JcbiAqIFZhbGlkYXRlcyByZWZlcmVudGlhbCBpbnRlZ3JpdHkgYWNyb3NzIGFsbCBub3JtYWxpemVkIHRhYmxlcyBhbmQgQVBJIHZhbGlkYXRpb24vZXJyb3IgaGFuZGxpbmdcbiAqL1xuXG5pbXBvcnQgeyBEeW5hbW9EQkNsaWVudCwgU2NhbkNvbW1hbmQsIEdldEl0ZW1Db21tYW5kIH0gZnJvbSAnQGF3cy1zZGsvY2xpZW50LWR5bmFtb2RiJztcbmltcG9ydCB7IG1hcnNoYWxsLCB1bm1hcnNoYWxsIH0gZnJvbSAnQGF3cy1zZGsvdXRpbC1keW5hbW9kYic7XG5pbXBvcnQgYXhpb3MgZnJvbSAnYXhpb3MnO1xuaW1wb3J0IHsgVGVzdERhdGFTZWVkZXIsIFZhbGlkYXRpb25SZXN1bHQgfSBmcm9tICcuL3Rlc3QtZGF0YS1zZWVkZXInO1xuaW1wb3J0IHsgQVBJVmFsaWRhdG9yIH0gZnJvbSAnLi9hcGktdmFsaWRhdG9yJztcbmltcG9ydCB7IGNvbmZpZ01hbmFnZXIgfSBmcm9tICcuL2NvbmZpZy1tYW5hZ2VyJztcbmltcG9ydCB7IGNyZWF0ZUxvZ2dlciB9IGZyb20gJy4uL3NoYXJlZC9sb2dnZXInO1xuXG5jb25zdCBsb2dnZXIgPSBjcmVhdGVMb2dnZXIoJ2RhdGEtaW50ZWdyaXR5LXZhbGlkYXRvcicpO1xuXG5leHBvcnQgaW50ZXJmYWNlIEludGVncml0eVZpb2xhdGlvbiB7XG4gIHR5cGU6ICdtaXNzaW5nX3JlZmVyZW5jZScgfCAnb3JwaGFuZWRfcmVjb3JkJyB8ICdpbnZhbGlkX2RhdGEnIHwgJ2NvbnN0cmFpbnRfdmlvbGF0aW9uJztcbiAgdGFibGU6IHN0cmluZztcbiAgcmVjb3JkSWQ6IHN0cmluZztcbiAgZmllbGQ/OiBzdHJpbmc7XG4gIHJlZmVyZW5jZWRUYWJsZT86IHN0cmluZztcbiAgcmVmZXJlbmNlZElkPzogc3RyaW5nO1xuICBkZXNjcmlwdGlvbjogc3RyaW5nO1xuICBzZXZlcml0eTogJ2Vycm9yJyB8ICd3YXJuaW5nJztcbn1cblxuZXhwb3J0IGludGVyZmFjZSBEYXRhSW50ZWdyaXR5UmVwb3J0IHtcbiAgdmFsaWQ6IGJvb2xlYW47XG4gIHZpb2xhdGlvbnM6IEludGVncml0eVZpb2xhdGlvbltdO1xuICBzdW1tYXJ5OiB7XG4gICAgdG90YWxSZWNvcmRzOiBudW1iZXI7XG4gICAgdGFibGVzQ2hlY2tlZDogc3RyaW5nW107XG4gICAgdmlvbGF0aW9uc0J5VHlwZTogUmVjb3JkPHN0cmluZywgbnVtYmVyPjtcbiAgICB2aW9sYXRpb25zQnlTZXZlcml0eTogUmVjb3JkPHN0cmluZywgbnVtYmVyPjtcbiAgfTtcbiAgcGVyZm9ybWFuY2VNZXRyaWNzOiB7XG4gICAgdmFsaWRhdGlvblRpbWU6IG51bWJlcjtcbiAgICByZWNvcmRzUGVyU2Vjb25kOiBudW1iZXI7XG4gICAgdGFibGVzUGVyU2Vjb25kOiBudW1iZXI7XG4gIH07XG4gIHRpbWVzdGFtcDogc3RyaW5nO1xufVxuXG5leHBvcnQgaW50ZXJmYWNlIEFQSVZhbGlkYXRpb25SZXBvcnQge1xuICBlbmRwb2ludFRlc3RzOiB7XG4gICAgZW5kcG9pbnQ6IHN0cmluZztcbiAgICBtZXRob2Q6IHN0cmluZztcbiAgICBwYXNzZWQ6IGJvb2xlYW47XG4gICAgcmVzcG9uc2VUaW1lOiBudW1iZXI7XG4gICAgZXJyb3I/OiBzdHJpbmc7XG4gIH1bXTtcbiAgZXJyb3JIYW5kbGluZ1Rlc3RzOiB7XG4gICAgdGVzdE5hbWU6IHN0cmluZztcbiAgICBwYXNzZWQ6IGJvb2xlYW47XG4gICAgZXhwZWN0ZWRTdGF0dXM6IG51bWJlcjtcbiAgICBhY3R1YWxTdGF0dXM6IG51bWJlcjtcbiAgICBlcnJvcj86IHN0cmluZztcbiAgfVtdO1xuICBzY2hlbWFWYWxpZGF0aW9uVGVzdHM6IHtcbiAgICBlbmRwb2ludDogc3RyaW5nO1xuICAgIHBhc3NlZDogYm9vbGVhbjtcbiAgICBzY2hlbWFFcnJvcnM/OiBzdHJpbmdbXTtcbiAgfVtdO1xuICBzdW1tYXJ5OiB7XG4gICAgdG90YWxUZXN0czogbnVtYmVyO1xuICAgIHBhc3NlZDogbnVtYmVyO1xuICAgIGZhaWxlZDogbnVtYmVyO1xuICAgIGF2ZXJhZ2VSZXNwb25zZVRpbWU6IG51bWJlcjtcbiAgfTtcbn1cblxuZXhwb3J0IGNsYXNzIERhdGFJbnRlZ3JpdHlWYWxpZGF0b3Ige1xuICBwcml2YXRlIGR5bmFtb0NsaWVudDogRHluYW1vREJDbGllbnQ7XG4gIHByaXZhdGUgdGVzdERhdGFTZWVkZXI6IFRlc3REYXRhU2VlZGVyO1xuICBwcml2YXRlIGFwaVZhbGlkYXRvcjogQVBJVmFsaWRhdG9yO1xuICBwcml2YXRlIGNvbmZpZyA9IGNvbmZpZ01hbmFnZXIubG9hZENvbmZpZygpO1xuICBwcml2YXRlIHRhYmxlTmFtZXM6IFJlY29yZDxzdHJpbmcsIHN0cmluZz47XG5cbiAgY29uc3RydWN0b3IoZHluYW1vQ2xpZW50OiBEeW5hbW9EQkNsaWVudCwgdGFibGVOYW1lczogUmVjb3JkPHN0cmluZywgc3RyaW5nPikge1xuICAgIHRoaXMuZHluYW1vQ2xpZW50ID0gZHluYW1vQ2xpZW50O1xuICAgIHRoaXMudGFibGVOYW1lcyA9IHRhYmxlTmFtZXM7XG4gICAgdGhpcy50ZXN0RGF0YVNlZWRlciA9IG5ldyBUZXN0RGF0YVNlZWRlcihkeW5hbW9DbGllbnQsIHRhYmxlTmFtZXMpO1xuICAgIHRoaXMuYXBpVmFsaWRhdG9yID0gbmV3IEFQSVZhbGlkYXRvcigpO1xuICB9XG5cbiAgLyoqXG4gICAqIFZhbGlkYXRlIGNvbXBsZXRlIGRhdGEgaW50ZWdyaXR5IGFjcm9zcyBhbGwgdGFibGVzXG4gICAqIFJlcXVpcmVtZW50czogNy4zLCA1LjRcbiAgICovXG4gIGFzeW5jIHZhbGlkYXRlRGF0YUludGVncml0eSgpOiBQcm9taXNlPERhdGFJbnRlZ3JpdHlSZXBvcnQ+IHtcbiAgICBjb25zdCBzdGFydFRpbWUgPSBEYXRlLm5vdygpO1xuICAgIGxvZ2dlci5pbmZvKCdTdGFydGluZyBkYXRhIGludGVncml0eSB2YWxpZGF0aW9uJyk7XG5cbiAgICBjb25zdCB2aW9sYXRpb25zOiBJbnRlZ3JpdHlWaW9sYXRpb25bXSA9IFtdO1xuICAgIGxldCB0b3RhbFJlY29yZHMgPSAwO1xuICAgIGNvbnN0IHRhYmxlc0NoZWNrZWQ6IHN0cmluZ1tdID0gW107XG5cbiAgICB0cnkge1xuICAgICAgLy8gMS4gVmFsaWRhdGUgcmVmZXJlbnRpYWwgaW50ZWdyaXR5IGFjcm9zcyBub3JtYWxpemVkIHRhYmxlc1xuICAgICAgY29uc3QgcmVmZXJlbnRpYWxWaW9sYXRpb25zID0gYXdhaXQgdGhpcy52YWxpZGF0ZVJlZmVyZW50aWFsSW50ZWdyaXR5KCk7XG4gICAgICB2aW9sYXRpb25zLnB1c2goLi4ucmVmZXJlbnRpYWxWaW9sYXRpb25zLnZpb2xhdGlvbnMpO1xuICAgICAgdG90YWxSZWNvcmRzICs9IHJlZmVyZW50aWFsVmlvbGF0aW9ucy5yZWNvcmRDb3VudDtcbiAgICAgIHRhYmxlc0NoZWNrZWQucHVzaCguLi5yZWZlcmVudGlhbFZpb2xhdGlvbnMudGFibGVzQ2hlY2tlZCk7XG5cbiAgICAgIC8vIDIuIFZhbGlkYXRlIGRhdGEgY29uc2lzdGVuY3kgd2l0aGluIHRhYmxlc1xuICAgICAgY29uc3QgY29uc2lzdGVuY3lWaW9sYXRpb25zID0gYXdhaXQgdGhpcy52YWxpZGF0ZURhdGFDb25zaXN0ZW5jeSgpO1xuICAgICAgdmlvbGF0aW9ucy5wdXNoKC4uLmNvbnNpc3RlbmN5VmlvbGF0aW9ucy52aW9sYXRpb25zKTtcbiAgICAgIHRvdGFsUmVjb3JkcyArPSBjb25zaXN0ZW5jeVZpb2xhdGlvbnMucmVjb3JkQ291bnQ7XG5cbiAgICAgIC8vIDMuIFZhbGlkYXRlIGJ1c2luZXNzIHJ1bGUgY29uc3RyYWludHNcbiAgICAgIGNvbnN0IGNvbnN0cmFpbnRWaW9sYXRpb25zID0gYXdhaXQgdGhpcy52YWxpZGF0ZUJ1c2luZXNzQ29uc3RyYWludHMoKTtcbiAgICAgIHZpb2xhdGlvbnMucHVzaCguLi5jb25zdHJhaW50VmlvbGF0aW9ucy52aW9sYXRpb25zKTtcblxuICAgICAgLy8gNC4gVmFsaWRhdGUgZGF0YSBjb21wbGV0ZW5lc3NcbiAgICAgIGNvbnN0IGNvbXBsZXRlbmVzc1Zpb2xhdGlvbnMgPSBhd2FpdCB0aGlzLnZhbGlkYXRlRGF0YUNvbXBsZXRlbmVzcygpO1xuICAgICAgdmlvbGF0aW9ucy5wdXNoKC4uLmNvbXBsZXRlbmVzc1Zpb2xhdGlvbnMudmlvbGF0aW9ucyk7XG5cbiAgICAgIGNvbnN0IHZhbGlkYXRpb25UaW1lID0gRGF0ZS5ub3coKSAtIHN0YXJ0VGltZTtcblxuICAgICAgY29uc3QgcmVwb3J0OiBEYXRhSW50ZWdyaXR5UmVwb3J0ID0ge1xuICAgICAgICB2YWxpZDogdmlvbGF0aW9ucy5maWx0ZXIodiA9PiB2LnNldmVyaXR5ID09PSAnZXJyb3InKS5sZW5ndGggPT09IDAsXG4gICAgICAgIHZpb2xhdGlvbnMsXG4gICAgICAgIHN1bW1hcnk6IHtcbiAgICAgICAgICB0b3RhbFJlY29yZHMsXG4gICAgICAgICAgdGFibGVzQ2hlY2tlZDogWy4uLm5ldyBTZXQodGFibGVzQ2hlY2tlZCldLFxuICAgICAgICAgIHZpb2xhdGlvbnNCeVR5cGU6IHRoaXMuZ3JvdXBWaW9sYXRpb25zQnlUeXBlKHZpb2xhdGlvbnMpLFxuICAgICAgICAgIHZpb2xhdGlvbnNCeVNldmVyaXR5OiB0aGlzLmdyb3VwVmlvbGF0aW9uc0J5U2V2ZXJpdHkodmlvbGF0aW9ucylcbiAgICAgICAgfSxcbiAgICAgICAgcGVyZm9ybWFuY2VNZXRyaWNzOiB7XG4gICAgICAgICAgdmFsaWRhdGlvblRpbWUsXG4gICAgICAgICAgcmVjb3Jkc1BlclNlY29uZDogdG90YWxSZWNvcmRzID4gMCA/IE1hdGgucm91bmQoKHRvdGFsUmVjb3JkcyAvIHZhbGlkYXRpb25UaW1lKSAqIDEwMDApIDogMCxcbiAgICAgICAgICB0YWJsZXNQZXJTZWNvbmQ6IHRhYmxlc0NoZWNrZWQubGVuZ3RoID4gMCA/IE1hdGgucm91bmQoKHRhYmxlc0NoZWNrZWQubGVuZ3RoIC8gdmFsaWRhdGlvblRpbWUpICogMTAwMCkgOiAwXG4gICAgICAgIH0sXG4gICAgICAgIHRpbWVzdGFtcDogbmV3IERhdGUoKS50b0lTT1N0cmluZygpXG4gICAgICB9O1xuXG4gICAgICBsb2dnZXIuaW5mbygnRGF0YSBpbnRlZ3JpdHkgdmFsaWRhdGlvbiBjb21wbGV0ZWQnLCB7XG4gICAgICAgIHZhbGlkOiByZXBvcnQudmFsaWQsXG4gICAgICAgIHRvdGFsVmlvbGF0aW9uczogdmlvbGF0aW9ucy5sZW5ndGgsXG4gICAgICAgIGVycm9yVmlvbGF0aW9uczogdmlvbGF0aW9ucy5maWx0ZXIodiA9PiB2LnNldmVyaXR5ID09PSAnZXJyb3InKS5sZW5ndGgsXG4gICAgICAgIHdhcm5pbmdWaW9sYXRpb25zOiB2aW9sYXRpb25zLmZpbHRlcih2ID0+IHYuc2V2ZXJpdHkgPT09ICd3YXJuaW5nJykubGVuZ3RoLFxuICAgICAgICB2YWxpZGF0aW9uVGltZTogYCR7dmFsaWRhdGlvblRpbWV9bXNgXG4gICAgICB9KTtcblxuICAgICAgcmV0dXJuIHJlcG9ydDtcblxuICAgIH0gY2F0Y2ggKGVycm9yOiBhbnkpIHtcbiAgICAgIGxvZ2dlci5lcnJvcignRGF0YSBpbnRlZ3JpdHkgdmFsaWRhdGlvbiBmYWlsZWQnLCB7fSwgZXJyb3IpO1xuICAgICAgdGhyb3cgbmV3IEVycm9yKGBEYXRhIGludGVncml0eSB2YWxpZGF0aW9uIGZhaWxlZDogJHtlcnJvci5tZXNzYWdlfWApO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBWYWxpZGF0ZSBBUEkgZW5kcG9pbnRzIGFuZCBlcnJvciBoYW5kbGluZ1xuICAgKiBSZXF1aXJlbWVudHM6IDUuNFxuICAgKi9cbiAgYXN5bmMgdmFsaWRhdGVBUElJbnRlZ3JpdHkoKTogUHJvbWlzZTxBUElWYWxpZGF0aW9uUmVwb3J0PiB7XG4gICAgbG9nZ2VyLmluZm8oJ1N0YXJ0aW5nIEFQSSBpbnRlZ3JpdHkgdmFsaWRhdGlvbicpO1xuXG4gICAgY29uc3QgZW5kcG9pbnRUZXN0czogQVBJVmFsaWRhdGlvblJlcG9ydFsnZW5kcG9pbnRUZXN0cyddID0gW107XG4gICAgY29uc3QgZXJyb3JIYW5kbGluZ1Rlc3RzOiBBUElWYWxpZGF0aW9uUmVwb3J0WydlcnJvckhhbmRsaW5nVGVzdHMnXSA9IFtdO1xuICAgIGNvbnN0IHNjaGVtYVZhbGlkYXRpb25UZXN0czogQVBJVmFsaWRhdGlvblJlcG9ydFsnc2NoZW1hVmFsaWRhdGlvblRlc3RzJ10gPSBbXTtcblxuICAgIHRyeSB7XG4gICAgICAvLyAxLiBUZXN0IGFsbCBDUlVEIGVuZHBvaW50c1xuICAgICAgYXdhaXQgdGhpcy50ZXN0Q1JVREVuZHBvaW50cyhlbmRwb2ludFRlc3RzKTtcblxuICAgICAgLy8gMi4gVGVzdCBlcnJvciBoYW5kbGluZyBzY2VuYXJpb3NcbiAgICAgIGF3YWl0IHRoaXMudGVzdEVycm9ySGFuZGxpbmcoZXJyb3JIYW5kbGluZ1Rlc3RzKTtcblxuICAgICAgLy8gMy4gVGVzdCBzY2hlbWEgdmFsaWRhdGlvblxuICAgICAgYXdhaXQgdGhpcy50ZXN0U2NoZW1hVmFsaWRhdGlvbihzY2hlbWFWYWxpZGF0aW9uVGVzdHMpO1xuXG4gICAgICBjb25zdCB0b3RhbFRlc3RzID0gZW5kcG9pbnRUZXN0cy5sZW5ndGggKyBlcnJvckhhbmRsaW5nVGVzdHMubGVuZ3RoICsgc2NoZW1hVmFsaWRhdGlvblRlc3RzLmxlbmd0aDtcbiAgICAgIGNvbnN0IHBhc3NlZCA9IFtcbiAgICAgICAgLi4uZW5kcG9pbnRUZXN0cy5maWx0ZXIodCA9PiB0LnBhc3NlZCksXG4gICAgICAgIC4uLmVycm9ySGFuZGxpbmdUZXN0cy5maWx0ZXIodCA9PiB0LnBhc3NlZCksXG4gICAgICAgIC4uLnNjaGVtYVZhbGlkYXRpb25UZXN0cy5maWx0ZXIodCA9PiB0LnBhc3NlZClcbiAgICAgIF0ubGVuZ3RoO1xuXG4gICAgICBjb25zdCBhdmVyYWdlUmVzcG9uc2VUaW1lID0gZW5kcG9pbnRUZXN0cy5sZW5ndGggPiAwIFxuICAgICAgICA/IGVuZHBvaW50VGVzdHMucmVkdWNlKChzdW0sIHRlc3QpID0+IHN1bSArIHRlc3QucmVzcG9uc2VUaW1lLCAwKSAvIGVuZHBvaW50VGVzdHMubGVuZ3RoIFxuICAgICAgICA6IDA7XG5cbiAgICAgIHJldHVybiB7XG4gICAgICAgIGVuZHBvaW50VGVzdHMsXG4gICAgICAgIGVycm9ySGFuZGxpbmdUZXN0cyxcbiAgICAgICAgc2NoZW1hVmFsaWRhdGlvblRlc3RzLFxuICAgICAgICBzdW1tYXJ5OiB7XG4gICAgICAgICAgdG90YWxUZXN0cyxcbiAgICAgICAgICBwYXNzZWQsXG4gICAgICAgICAgZmFpbGVkOiB0b3RhbFRlc3RzIC0gcGFzc2VkLFxuICAgICAgICAgIGF2ZXJhZ2VSZXNwb25zZVRpbWVcbiAgICAgICAgfVxuICAgICAgfTtcblxuICAgIH0gY2F0Y2ggKGVycm9yOiBhbnkpIHtcbiAgICAgIGxvZ2dlci5lcnJvcignQVBJIGludGVncml0eSB2YWxpZGF0aW9uIGZhaWxlZCcsIHt9LCBlcnJvcik7XG4gICAgICB0aHJvdyBuZXcgRXJyb3IoYEFQSSBpbnRlZ3JpdHkgdmFsaWRhdGlvbiBmYWlsZWQ6ICR7ZXJyb3IubWVzc2FnZX1gKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogVGVzdCBkYXRhIHNlZWRpbmcgYW5kIHJlc2V0IGZ1bmN0aW9uYWxpdHlcbiAgICogUmVxdWlyZW1lbnRzOiA3LjNcbiAgICovXG4gIGFzeW5jIHZhbGlkYXRlRGF0YVNlZWRpbmdBbmRSZXNldCgpOiBQcm9taXNlPHtcbiAgICBzZWVkaW5nVGVzdHM6IEFycmF5PHtcbiAgICAgIGRhdGFTZXQ6IHN0cmluZztcbiAgICAgIHN1Y2Nlc3M6IGJvb2xlYW47XG4gICAgICByZWNvcmRzQ3JlYXRlZDogbnVtYmVyO1xuICAgICAgdmFsaWRhdGlvblBhc3NlZDogYm9vbGVhbjtcbiAgICAgIGVycm9yPzogc3RyaW5nO1xuICAgIH0+O1xuICAgIHJlc2V0VGVzdDoge1xuICAgICAgc3VjY2VzczogYm9vbGVhbjtcbiAgICAgIHJlY29yZHNSZW1haW5pbmc6IG51bWJlcjtcbiAgICAgIGVycm9yPzogc3RyaW5nO1xuICAgIH07XG4gIH0+IHtcbiAgICBsb2dnZXIuaW5mbygnU3RhcnRpbmcgZGF0YSBzZWVkaW5nIGFuZCByZXNldCB2YWxpZGF0aW9uJyk7XG5cbiAgICBjb25zdCBzZWVkaW5nVGVzdHM6IEFycmF5PHtcbiAgICAgIGRhdGFTZXQ6IHN0cmluZztcbiAgICAgIHN1Y2Nlc3M6IGJvb2xlYW47XG4gICAgICByZWNvcmRzQ3JlYXRlZDogbnVtYmVyO1xuICAgICAgdmFsaWRhdGlvblBhc3NlZDogYm9vbGVhbjtcbiAgICAgIGVycm9yPzogc3RyaW5nO1xuICAgIH0+ID0gW107XG5cbiAgICBsZXQgcmVzZXRUZXN0ID0ge1xuICAgICAgc3VjY2VzczogZmFsc2UsXG4gICAgICByZWNvcmRzUmVtYWluaW5nOiAwLFxuICAgICAgZXJyb3I6IHVuZGVmaW5lZCBhcyBzdHJpbmcgfCB1bmRlZmluZWRcbiAgICB9O1xuXG4gICAgdHJ5IHtcbiAgICAgIC8vIFRlc3QgZGlmZmVyZW50IGRhdGEgc2V0c1xuICAgICAgY29uc3QgZGF0YVNldHMgPSBbJ2Jhc2ljJywgJ2NvbXByZWhlbnNpdmUnLCAnZWRnZS1jYXNlcyddO1xuXG4gICAgICBmb3IgKGNvbnN0IGRhdGFTZXQgb2YgZGF0YVNldHMpIHtcbiAgICAgICAgdHJ5IHtcbiAgICAgICAgICAvLyBDbGVhciBleGlzdGluZyBkYXRhXG4gICAgICAgICAgYXdhaXQgdGhpcy50ZXN0RGF0YVNlZWRlci5jbGVhckFsbERhdGEoKTtcblxuICAgICAgICAgIC8vIFNlZWQgbmV3IGRhdGFcbiAgICAgICAgICBjb25zdCBzZWVkUmVzdWx0ID0gYXdhaXQgdGhpcy50ZXN0RGF0YVNlZWRlci5zZWVkRGF0YShkYXRhU2V0KTtcblxuICAgICAgICAgIC8vIFZhbGlkYXRlIHNlZWRlZCBkYXRhXG4gICAgICAgICAgY29uc3QgdmFsaWRhdGlvblJlc3VsdCA9IGF3YWl0IHRoaXMudGVzdERhdGFTZWVkZXIudmFsaWRhdGVEYXRhKCk7XG5cbiAgICAgICAgICBzZWVkaW5nVGVzdHMucHVzaCh7XG4gICAgICAgICAgICBkYXRhU2V0LFxuICAgICAgICAgICAgc3VjY2VzczogdHJ1ZSxcbiAgICAgICAgICAgIHJlY29yZHNDcmVhdGVkOiBzZWVkUmVzdWx0LnJlY29yZHNDcmVhdGVkLFxuICAgICAgICAgICAgdmFsaWRhdGlvblBhc3NlZDogdmFsaWRhdGlvblJlc3VsdC52YWxpZCxcbiAgICAgICAgICAgIGVycm9yOiB2YWxpZGF0aW9uUmVzdWx0LnZhbGlkID8gdW5kZWZpbmVkIDogdmFsaWRhdGlvblJlc3VsdC5lcnJvcnMuam9pbignLCAnKVxuICAgICAgICAgIH0pO1xuXG4gICAgICAgICAgbG9nZ2VyLmluZm8oYERhdGEgc2VlZGluZyB0ZXN0IHBhc3NlZCBmb3IgJHtkYXRhU2V0fWAsIHtcbiAgICAgICAgICAgIHJlY29yZHNDcmVhdGVkOiBzZWVkUmVzdWx0LnJlY29yZHNDcmVhdGVkLFxuICAgICAgICAgICAgdmFsaWRhdGlvblBhc3NlZDogdmFsaWRhdGlvblJlc3VsdC52YWxpZFxuICAgICAgICAgIH0pO1xuXG4gICAgICAgIH0gY2F0Y2ggKGVycm9yOiBhbnkpIHtcbiAgICAgICAgICBzZWVkaW5nVGVzdHMucHVzaCh7XG4gICAgICAgICAgICBkYXRhU2V0LFxuICAgICAgICAgICAgc3VjY2VzczogZmFsc2UsXG4gICAgICAgICAgICByZWNvcmRzQ3JlYXRlZDogMCxcbiAgICAgICAgICAgIHZhbGlkYXRpb25QYXNzZWQ6IGZhbHNlLFxuICAgICAgICAgICAgZXJyb3I6IGVycm9yLm1lc3NhZ2VcbiAgICAgICAgICB9KTtcblxuICAgICAgICAgIGxvZ2dlci5lcnJvcihgRGF0YSBzZWVkaW5nIHRlc3QgZmFpbGVkIGZvciAke2RhdGFTZXR9YCwge30sIGVycm9yKTtcbiAgICAgICAgfVxuICAgICAgfVxuXG4gICAgICAvLyBUZXN0IGRhdGEgcmVzZXRcbiAgICAgIHRyeSB7XG4gICAgICAgIGF3YWl0IHRoaXMudGVzdERhdGFTZWVkZXIuY2xlYXJBbGxEYXRhKCk7XG4gICAgICAgIGNvbnN0IHZhbGlkYXRpb25SZXN1bHQgPSBhd2FpdCB0aGlzLnRlc3REYXRhU2VlZGVyLnZhbGlkYXRlRGF0YSgpO1xuXG4gICAgICAgIHJlc2V0VGVzdCA9IHtcbiAgICAgICAgICBzdWNjZXNzOiB2YWxpZGF0aW9uUmVzdWx0LnN1bW1hcnkudG90YWxSZWNvcmRzID09PSAwLFxuICAgICAgICAgIHJlY29yZHNSZW1haW5pbmc6IHZhbGlkYXRpb25SZXN1bHQuc3VtbWFyeS50b3RhbFJlY29yZHMsXG4gICAgICAgICAgZXJyb3I6IHZhbGlkYXRpb25SZXN1bHQuc3VtbWFyeS50b3RhbFJlY29yZHMgPiAwIFxuICAgICAgICAgICAgPyBgJHt2YWxpZGF0aW9uUmVzdWx0LnN1bW1hcnkudG90YWxSZWNvcmRzfSByZWNvcmRzIHJlbWFpbmluZyBhZnRlciByZXNldGBcbiAgICAgICAgICAgIDogdW5kZWZpbmVkXG4gICAgICAgIH07XG5cbiAgICAgICAgbG9nZ2VyLmluZm8oJ0RhdGEgcmVzZXQgdGVzdCBjb21wbGV0ZWQnLCB7XG4gICAgICAgICAgc3VjY2VzczogcmVzZXRUZXN0LnN1Y2Nlc3MsXG4gICAgICAgICAgcmVjb3Jkc1JlbWFpbmluZzogcmVzZXRUZXN0LnJlY29yZHNSZW1haW5pbmdcbiAgICAgICAgfSk7XG5cbiAgICAgIH0gY2F0Y2ggKGVycm9yOiBhbnkpIHtcbiAgICAgICAgcmVzZXRUZXN0ID0ge1xuICAgICAgICAgIHN1Y2Nlc3M6IGZhbHNlLFxuICAgICAgICAgIHJlY29yZHNSZW1haW5pbmc6IC0xLFxuICAgICAgICAgIGVycm9yOiBlcnJvci5tZXNzYWdlXG4gICAgICAgIH07XG5cbiAgICAgICAgbG9nZ2VyLmVycm9yKCdEYXRhIHJlc2V0IHRlc3QgZmFpbGVkJywge30sIGVycm9yKTtcbiAgICAgIH1cblxuICAgICAgcmV0dXJuIHsgc2VlZGluZ1Rlc3RzLCByZXNldFRlc3QgfTtcblxuICAgIH0gY2F0Y2ggKGVycm9yOiBhbnkpIHtcbiAgICAgIGxvZ2dlci5lcnJvcignRGF0YSBzZWVkaW5nIGFuZCByZXNldCB2YWxpZGF0aW9uIGZhaWxlZCcsIHt9LCBlcnJvcik7XG4gICAgICB0aHJvdyBuZXcgRXJyb3IoYERhdGEgc2VlZGluZyBhbmQgcmVzZXQgdmFsaWRhdGlvbiBmYWlsZWQ6ICR7ZXJyb3IubWVzc2FnZX1gKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogUHJpdmF0ZSB2YWxpZGF0aW9uIG1ldGhvZHNcbiAgICovXG5cbiAgcHJpdmF0ZSBhc3luYyB2YWxpZGF0ZVJlZmVyZW50aWFsSW50ZWdyaXR5KCk6IFByb21pc2U8e1xuICAgIHZpb2xhdGlvbnM6IEludGVncml0eVZpb2xhdGlvbltdO1xuICAgIHJlY29yZENvdW50OiBudW1iZXI7XG4gICAgdGFibGVzQ2hlY2tlZDogc3RyaW5nW107XG4gIH0+IHtcbiAgICBjb25zdCB2aW9sYXRpb25zOiBJbnRlZ3JpdHlWaW9sYXRpb25bXSA9IFtdO1xuICAgIGxldCByZWNvcmRDb3VudCA9IDA7XG4gICAgY29uc3QgdGFibGVzQ2hlY2tlZDogc3RyaW5nW10gPSBbXTtcblxuICAgIC8vIEdldCBhbGwgZG9jdG9yIElEcyBmcm9tIGJhc2ljIGluZm8gdGFibGVcbiAgICBjb25zdCBkb2N0b3JCYXNpY0luZm9SZWNvcmRzID0gYXdhaXQgdGhpcy5zY2FuVGFibGUodGhpcy50YWJsZU5hbWVzLmRvY3RvckJhc2ljSW5mbyk7XG4gICAgY29uc3QgdmFsaWREb2N0b3JJZHMgPSBuZXcgU2V0KGRvY3RvckJhc2ljSW5mb1JlY29yZHMubWFwKHIgPT4gci5kb2N0b3JJZCkpO1xuICAgIHJlY29yZENvdW50ICs9IGRvY3RvckJhc2ljSW5mb1JlY29yZHMubGVuZ3RoO1xuICAgIHRhYmxlc0NoZWNrZWQucHVzaCgnRG9jdG9yQmFzaWNJbmZvJyk7XG5cbiAgICAvLyBDaGVjayBkb2N0b3IgcHJvZmlsZXNcbiAgICBjb25zdCBwcm9maWxlUmVjb3JkcyA9IGF3YWl0IHRoaXMuc2NhblRhYmxlKHRoaXMudGFibGVOYW1lcy5kb2N0b3JQcm9maWxlKTtcbiAgICByZWNvcmRDb3VudCArPSBwcm9maWxlUmVjb3Jkcy5sZW5ndGg7XG4gICAgdGFibGVzQ2hlY2tlZC5wdXNoKCdEb2N0b3JQcm9maWxlJyk7XG5cbiAgICBmb3IgKGNvbnN0IHByb2ZpbGUgb2YgcHJvZmlsZVJlY29yZHMpIHtcbiAgICAgIGlmICghdmFsaWREb2N0b3JJZHMuaGFzKHByb2ZpbGUuZG9jdG9ySWQpKSB7XG4gICAgICAgIHZpb2xhdGlvbnMucHVzaCh7XG4gICAgICAgICAgdHlwZTogJ21pc3NpbmdfcmVmZXJlbmNlJyxcbiAgICAgICAgICB0YWJsZTogJ0RvY3RvclByb2ZpbGUnLFxuICAgICAgICAgIHJlY29yZElkOiBwcm9maWxlLmRvY3RvcklkLFxuICAgICAgICAgIGZpZWxkOiAnZG9jdG9ySWQnLFxuICAgICAgICAgIHJlZmVyZW5jZWRUYWJsZTogJ0RvY3RvckJhc2ljSW5mbycsXG4gICAgICAgICAgcmVmZXJlbmNlZElkOiBwcm9maWxlLmRvY3RvcklkLFxuICAgICAgICAgIGRlc2NyaXB0aW9uOiBgUHJvZmlsZSByZWZlcmVuY2VzIG5vbi1leGlzdGVudCBkb2N0b3I6ICR7cHJvZmlsZS5kb2N0b3JJZH1gLFxuICAgICAgICAgIHNldmVyaXR5OiAnZXJyb3InXG4gICAgICAgIH0pO1xuICAgICAgfVxuICAgIH1cblxuICAgIC8vIENoZWNrIGNvbnN1bHRhdGlvbiBzZXJ2aWNlc1xuICAgIGNvbnN0IHNlcnZpY2VSZWNvcmRzID0gYXdhaXQgdGhpcy5zY2FuVGFibGUodGhpcy50YWJsZU5hbWVzLmNvbnN1bHRhdGlvblNlcnZpY2VzKTtcbiAgICByZWNvcmRDb3VudCArPSBzZXJ2aWNlUmVjb3Jkcy5sZW5ndGg7XG4gICAgdGFibGVzQ2hlY2tlZC5wdXNoKCdDb25zdWx0YXRpb25TZXJ2aWNlcycpO1xuXG4gICAgZm9yIChjb25zdCBzZXJ2aWNlIG9mIHNlcnZpY2VSZWNvcmRzKSB7XG4gICAgICBpZiAoIXZhbGlkRG9jdG9ySWRzLmhhcyhzZXJ2aWNlLmRvY3RvcklkKSkge1xuICAgICAgICB2aW9sYXRpb25zLnB1c2goe1xuICAgICAgICAgIHR5cGU6ICdtaXNzaW5nX3JlZmVyZW5jZScsXG4gICAgICAgICAgdGFibGU6ICdDb25zdWx0YXRpb25TZXJ2aWNlcycsXG4gICAgICAgICAgcmVjb3JkSWQ6IGAke3NlcnZpY2UuZG9jdG9ySWR9LSR7c2VydmljZS50eXBlfWAsXG4gICAgICAgICAgZmllbGQ6ICdkb2N0b3JJZCcsXG4gICAgICAgICAgcmVmZXJlbmNlZFRhYmxlOiAnRG9jdG9yQmFzaWNJbmZvJyxcbiAgICAgICAgICByZWZlcmVuY2VkSWQ6IHNlcnZpY2UuZG9jdG9ySWQsXG4gICAgICAgICAgZGVzY3JpcHRpb246IGBTZXJ2aWNlIHJlZmVyZW5jZXMgbm9uLWV4aXN0ZW50IGRvY3RvcjogJHtzZXJ2aWNlLmRvY3RvcklkfWAsXG4gICAgICAgICAgc2V2ZXJpdHk6ICdlcnJvcidcbiAgICAgICAgfSk7XG4gICAgICB9XG4gICAgfVxuXG4gICAgLy8gQ2hlY2sgZG9jdG9yIGF2YWlsYWJpbGl0eVxuICAgIGNvbnN0IGF2YWlsYWJpbGl0eVJlY29yZHMgPSBhd2FpdCB0aGlzLnNjYW5UYWJsZSh0aGlzLnRhYmxlTmFtZXMuZG9jdG9yQXZhaWxhYmlsaXR5KTtcbiAgICByZWNvcmRDb3VudCArPSBhdmFpbGFiaWxpdHlSZWNvcmRzLmxlbmd0aDtcbiAgICB0YWJsZXNDaGVja2VkLnB1c2goJ0RvY3RvckF2YWlsYWJpbGl0eScpO1xuXG4gICAgZm9yIChjb25zdCBhdmFpbGFiaWxpdHkgb2YgYXZhaWxhYmlsaXR5UmVjb3Jkcykge1xuICAgICAgaWYgKCF2YWxpZERvY3Rvcklkcy5oYXMoYXZhaWxhYmlsaXR5LmRvY3RvcklkKSkge1xuICAgICAgICB2aW9sYXRpb25zLnB1c2goe1xuICAgICAgICAgIHR5cGU6ICdtaXNzaW5nX3JlZmVyZW5jZScsXG4gICAgICAgICAgdGFibGU6ICdEb2N0b3JBdmFpbGFiaWxpdHknLFxuICAgICAgICAgIHJlY29yZElkOiBhdmFpbGFiaWxpdHkuZG9jdG9ySWQsXG4gICAgICAgICAgZmllbGQ6ICdkb2N0b3JJZCcsXG4gICAgICAgICAgcmVmZXJlbmNlZFRhYmxlOiAnRG9jdG9yQmFzaWNJbmZvJyxcbiAgICAgICAgICByZWZlcmVuY2VkSWQ6IGF2YWlsYWJpbGl0eS5kb2N0b3JJZCxcbiAgICAgICAgICBkZXNjcmlwdGlvbjogYEF2YWlsYWJpbGl0eSByZWZlcmVuY2VzIG5vbi1leGlzdGVudCBkb2N0b3I6ICR7YXZhaWxhYmlsaXR5LmRvY3RvcklkfWAsXG4gICAgICAgICAgc2V2ZXJpdHk6ICdlcnJvcidcbiAgICAgICAgfSk7XG4gICAgICB9XG4gICAgfVxuXG4gICAgLy8gQ2hlY2sgZm9yIG9ycGhhbmVkIGJhc2ljIGluZm8gcmVjb3JkcyAoZG9jdG9ycyB3aXRob3V0IHByb2ZpbGVzKVxuICAgIGZvciAoY29uc3QgZG9jdG9yIG9mIGRvY3RvckJhc2ljSW5mb1JlY29yZHMpIHtcbiAgICAgIGNvbnN0IGhhc1Byb2ZpbGUgPSBwcm9maWxlUmVjb3Jkcy5zb21lKHAgPT4gcC5kb2N0b3JJZCA9PT0gZG9jdG9yLmRvY3RvcklkKTtcbiAgICAgIGlmICghaGFzUHJvZmlsZSkge1xuICAgICAgICB2aW9sYXRpb25zLnB1c2goe1xuICAgICAgICAgIHR5cGU6ICdvcnBoYW5lZF9yZWNvcmQnLFxuICAgICAgICAgIHRhYmxlOiAnRG9jdG9yQmFzaWNJbmZvJyxcbiAgICAgICAgICByZWNvcmRJZDogZG9jdG9yLmRvY3RvcklkLFxuICAgICAgICAgIGRlc2NyaXB0aW9uOiBgRG9jdG9yIGhhcyBubyBwcm9maWxlOiAke2RvY3Rvci5kb2N0b3JJZH1gLFxuICAgICAgICAgIHNldmVyaXR5OiAnd2FybmluZydcbiAgICAgICAgfSk7XG4gICAgICB9XG5cbiAgICAgIGNvbnN0IGhhc1NlcnZpY2VzID0gc2VydmljZVJlY29yZHMuc29tZShzID0+IHMuZG9jdG9ySWQgPT09IGRvY3Rvci5kb2N0b3JJZCk7XG4gICAgICBpZiAoIWhhc1NlcnZpY2VzKSB7XG4gICAgICAgIHZpb2xhdGlvbnMucHVzaCh7XG4gICAgICAgICAgdHlwZTogJ29ycGhhbmVkX3JlY29yZCcsXG4gICAgICAgICAgdGFibGU6ICdEb2N0b3JCYXNpY0luZm8nLFxuICAgICAgICAgIHJlY29yZElkOiBkb2N0b3IuZG9jdG9ySWQsXG4gICAgICAgICAgZGVzY3JpcHRpb246IGBEb2N0b3IgaGFzIG5vIHNlcnZpY2VzOiAke2RvY3Rvci5kb2N0b3JJZH1gLFxuICAgICAgICAgIHNldmVyaXR5OiAnd2FybmluZydcbiAgICAgICAgfSk7XG4gICAgICB9XG5cbiAgICAgIGNvbnN0IGhhc0F2YWlsYWJpbGl0eSA9IGF2YWlsYWJpbGl0eVJlY29yZHMuc29tZShhID0+IGEuZG9jdG9ySWQgPT09IGRvY3Rvci5kb2N0b3JJZCk7XG4gICAgICBpZiAoIWhhc0F2YWlsYWJpbGl0eSkge1xuICAgICAgICB2aW9sYXRpb25zLnB1c2goe1xuICAgICAgICAgIHR5cGU6ICdvcnBoYW5lZF9yZWNvcmQnLFxuICAgICAgICAgIHRhYmxlOiAnRG9jdG9yQmFzaWNJbmZvJyxcbiAgICAgICAgICByZWNvcmRJZDogZG9jdG9yLmRvY3RvcklkLFxuICAgICAgICAgIGRlc2NyaXB0aW9uOiBgRG9jdG9yIGhhcyBubyBhdmFpbGFiaWxpdHk6ICR7ZG9jdG9yLmRvY3RvcklkfWAsXG4gICAgICAgICAgc2V2ZXJpdHk6ICd3YXJuaW5nJ1xuICAgICAgICB9KTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICByZXR1cm4geyB2aW9sYXRpb25zLCByZWNvcmRDb3VudCwgdGFibGVzQ2hlY2tlZCB9O1xuICB9XG5cbiAgcHJpdmF0ZSBhc3luYyB2YWxpZGF0ZURhdGFDb25zaXN0ZW5jeSgpOiBQcm9taXNlPHtcbiAgICB2aW9sYXRpb25zOiBJbnRlZ3JpdHlWaW9sYXRpb25bXTtcbiAgICByZWNvcmRDb3VudDogbnVtYmVyO1xuICB9PiB7XG4gICAgY29uc3QgdmlvbGF0aW9uczogSW50ZWdyaXR5VmlvbGF0aW9uW10gPSBbXTtcbiAgICBsZXQgcmVjb3JkQ291bnQgPSAwO1xuXG4gICAgLy8gVmFsaWRhdGUgZG9jdG9yIGJhc2ljIGluZm8gY29uc2lzdGVuY3lcbiAgICBjb25zdCBkb2N0b3JSZWNvcmRzID0gYXdhaXQgdGhpcy5zY2FuVGFibGUodGhpcy50YWJsZU5hbWVzLmRvY3RvckJhc2ljSW5mbyk7XG4gICAgcmVjb3JkQ291bnQgKz0gZG9jdG9yUmVjb3Jkcy5sZW5ndGg7XG5cbiAgICBmb3IgKGNvbnN0IGRvY3RvciBvZiBkb2N0b3JSZWNvcmRzKSB7XG4gICAgICAvLyBDaGVjayByYXRpbmcgYm91bmRzXG4gICAgICBpZiAodHlwZW9mIGRvY3Rvci5yYXRpbmcgIT09ICdudW1iZXInIHx8IGRvY3Rvci5yYXRpbmcgPCAwIHx8IGRvY3Rvci5yYXRpbmcgPiA1KSB7XG4gICAgICAgIHZpb2xhdGlvbnMucHVzaCh7XG4gICAgICAgICAgdHlwZTogJ2ludmFsaWRfZGF0YScsXG4gICAgICAgICAgdGFibGU6ICdEb2N0b3JCYXNpY0luZm8nLFxuICAgICAgICAgIHJlY29yZElkOiBkb2N0b3IuZG9jdG9ySWQsXG4gICAgICAgICAgZmllbGQ6ICdyYXRpbmcnLFxuICAgICAgICAgIGRlc2NyaXB0aW9uOiBgSW52YWxpZCByYXRpbmcgdmFsdWU6ICR7ZG9jdG9yLnJhdGluZ30gKG11c3QgYmUgMC01KWAsXG4gICAgICAgICAgc2V2ZXJpdHk6ICdlcnJvcidcbiAgICAgICAgfSk7XG4gICAgICB9XG5cbiAgICAgIC8vIENoZWNrIHllYXJzIG9mIGV4cGVyaWVuY2VcbiAgICAgIGlmICh0eXBlb2YgZG9jdG9yLnllYXJzRXhwZXJpZW5jZSAhPT0gJ251bWJlcicgfHwgZG9jdG9yLnllYXJzRXhwZXJpZW5jZSA8IDApIHtcbiAgICAgICAgdmlvbGF0aW9ucy5wdXNoKHtcbiAgICAgICAgICB0eXBlOiAnaW52YWxpZF9kYXRhJyxcbiAgICAgICAgICB0YWJsZTogJ0RvY3RvckJhc2ljSW5mbycsXG4gICAgICAgICAgcmVjb3JkSWQ6IGRvY3Rvci5kb2N0b3JJZCxcbiAgICAgICAgICBmaWVsZDogJ3llYXJzRXhwZXJpZW5jZScsXG4gICAgICAgICAgZGVzY3JpcHRpb246IGBJbnZhbGlkIHllYXJzIG9mIGV4cGVyaWVuY2U6ICR7ZG9jdG9yLnllYXJzRXhwZXJpZW5jZX1gLFxuICAgICAgICAgIHNldmVyaXR5OiAnZXJyb3InXG4gICAgICAgIH0pO1xuICAgICAgfVxuXG4gICAgICAvLyBDaGVjayByZXF1aXJlZCBmaWVsZHNcbiAgICAgIGNvbnN0IHJlcXVpcmVkRmllbGRzID0gWyduYW1lJywgJ3RpdGxlJywgJ2xvY2F0aW9uJywgJ2ltYWdlUGF0aCddO1xuICAgICAgZm9yIChjb25zdCBmaWVsZCBvZiByZXF1aXJlZEZpZWxkcykge1xuICAgICAgICBpZiAoIWRvY3RvcltmaWVsZF0gfHwgdHlwZW9mIGRvY3RvcltmaWVsZF0gIT09ICdzdHJpbmcnIHx8IGRvY3RvcltmaWVsZF0udHJpbSgpID09PSAnJykge1xuICAgICAgICAgIHZpb2xhdGlvbnMucHVzaCh7XG4gICAgICAgICAgICB0eXBlOiAnaW52YWxpZF9kYXRhJyxcbiAgICAgICAgICAgIHRhYmxlOiAnRG9jdG9yQmFzaWNJbmZvJyxcbiAgICAgICAgICAgIHJlY29yZElkOiBkb2N0b3IuZG9jdG9ySWQsXG4gICAgICAgICAgICBmaWVsZCxcbiAgICAgICAgICAgIGRlc2NyaXB0aW9uOiBgTWlzc2luZyBvciBpbnZhbGlkICR7ZmllbGR9YCxcbiAgICAgICAgICAgIHNldmVyaXR5OiAnZXJyb3InXG4gICAgICAgICAgfSk7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9XG5cbiAgICAvLyBWYWxpZGF0ZSBjb25zdWx0YXRpb24gc2VydmljZXMgY29uc2lzdGVuY3lcbiAgICBjb25zdCBzZXJ2aWNlUmVjb3JkcyA9IGF3YWl0IHRoaXMuc2NhblRhYmxlKHRoaXMudGFibGVOYW1lcy5jb25zdWx0YXRpb25TZXJ2aWNlcyk7XG4gICAgcmVjb3JkQ291bnQgKz0gc2VydmljZVJlY29yZHMubGVuZ3RoO1xuXG4gICAgZm9yIChjb25zdCBzZXJ2aWNlIG9mIHNlcnZpY2VSZWNvcmRzKSB7XG4gICAgICAvLyBDaGVjayBwcmljZVxuICAgICAgaWYgKHR5cGVvZiBzZXJ2aWNlLnByaWNlUGVySG91ciAhPT0gJ251bWJlcicgfHwgc2VydmljZS5wcmljZVBlckhvdXIgPD0gMCkge1xuICAgICAgICB2aW9sYXRpb25zLnB1c2goe1xuICAgICAgICAgIHR5cGU6ICdpbnZhbGlkX2RhdGEnLFxuICAgICAgICAgIHRhYmxlOiAnQ29uc3VsdGF0aW9uU2VydmljZXMnLFxuICAgICAgICAgIHJlY29yZElkOiBgJHtzZXJ2aWNlLmRvY3RvcklkfS0ke3NlcnZpY2UudHlwZX1gLFxuICAgICAgICAgIGZpZWxkOiAncHJpY2VQZXJIb3VyJyxcbiAgICAgICAgICBkZXNjcmlwdGlvbjogYEludmFsaWQgcHJpY2U6ICR7c2VydmljZS5wcmljZVBlckhvdXJ9YCxcbiAgICAgICAgICBzZXZlcml0eTogJ2Vycm9yJ1xuICAgICAgICB9KTtcbiAgICAgIH1cblxuICAgICAgLy8gQ2hlY2sgc2VydmljZSB0eXBlXG4gICAgICBjb25zdCB2YWxpZFR5cGVzID0gWyd2aWRlbycsICdjaGF0JywgJ3Bob25lJywgJ2luLXBlcnNvbiddO1xuICAgICAgaWYgKCF2YWxpZFR5cGVzLmluY2x1ZGVzKHNlcnZpY2UudHlwZSkpIHtcbiAgICAgICAgdmlvbGF0aW9ucy5wdXNoKHtcbiAgICAgICAgICB0eXBlOiAnaW52YWxpZF9kYXRhJyxcbiAgICAgICAgICB0YWJsZTogJ0NvbnN1bHRhdGlvblNlcnZpY2VzJyxcbiAgICAgICAgICByZWNvcmRJZDogYCR7c2VydmljZS5kb2N0b3JJZH0tJHtzZXJ2aWNlLnR5cGV9YCxcbiAgICAgICAgICBmaWVsZDogJ3R5cGUnLFxuICAgICAgICAgIGRlc2NyaXB0aW9uOiBgSW52YWxpZCBzZXJ2aWNlIHR5cGU6ICR7c2VydmljZS50eXBlfWAsXG4gICAgICAgICAgc2V2ZXJpdHk6ICdlcnJvcidcbiAgICAgICAgfSk7XG4gICAgICB9XG4gICAgfVxuXG4gICAgcmV0dXJuIHsgdmlvbGF0aW9ucywgcmVjb3JkQ291bnQgfTtcbiAgfVxuXG4gIHByaXZhdGUgYXN5bmMgdmFsaWRhdGVCdXNpbmVzc0NvbnN0cmFpbnRzKCk6IFByb21pc2U8e1xuICAgIHZpb2xhdGlvbnM6IEludGVncml0eVZpb2xhdGlvbltdO1xuICB9PiB7XG4gICAgY29uc3QgdmlvbGF0aW9uczogSW50ZWdyaXR5VmlvbGF0aW9uW10gPSBbXTtcblxuICAgIC8vIENoZWNrIGZvciBkdXBsaWNhdGUgZG9jdG9yIG5hbWVzIChidXNpbmVzcyBydWxlOiBuYW1lcyBzaG91bGQgYmUgdW5pcXVlKVxuICAgIGNvbnN0IGRvY3RvclJlY29yZHMgPSBhd2FpdCB0aGlzLnNjYW5UYWJsZSh0aGlzLnRhYmxlTmFtZXMuZG9jdG9yQmFzaWNJbmZvKTtcbiAgICBjb25zdCBuYW1lQ291bnQgPSBuZXcgTWFwPHN0cmluZywgc3RyaW5nW10+KCk7XG5cbiAgICBmb3IgKGNvbnN0IGRvY3RvciBvZiBkb2N0b3JSZWNvcmRzKSB7XG4gICAgICBjb25zdCBuYW1lID0gZG9jdG9yLm5hbWU/LnRvTG93ZXJDYXNlKCk7XG4gICAgICBpZiAobmFtZSkge1xuICAgICAgICBpZiAoIW5hbWVDb3VudC5oYXMobmFtZSkpIHtcbiAgICAgICAgICBuYW1lQ291bnQuc2V0KG5hbWUsIFtdKTtcbiAgICAgICAgfVxuICAgICAgICBuYW1lQ291bnQuZ2V0KG5hbWUpIS5wdXNoKGRvY3Rvci5kb2N0b3JJZCk7XG4gICAgICB9XG4gICAgfVxuXG4gICAgZm9yIChjb25zdCBbbmFtZSwgZG9jdG9ySWRzXSBvZiBuYW1lQ291bnQpIHtcbiAgICAgIGlmIChkb2N0b3JJZHMubGVuZ3RoID4gMSkge1xuICAgICAgICB2aW9sYXRpb25zLnB1c2goe1xuICAgICAgICAgIHR5cGU6ICdjb25zdHJhaW50X3Zpb2xhdGlvbicsXG4gICAgICAgICAgdGFibGU6ICdEb2N0b3JCYXNpY0luZm8nLFxuICAgICAgICAgIHJlY29yZElkOiBkb2N0b3JJZHMuam9pbignLCAnKSxcbiAgICAgICAgICBmaWVsZDogJ25hbWUnLFxuICAgICAgICAgIGRlc2NyaXB0aW9uOiBgRHVwbGljYXRlIGRvY3RvciBuYW1lOiAke25hbWV9IChJRHM6ICR7ZG9jdG9ySWRzLmpvaW4oJywgJyl9KWAsXG4gICAgICAgICAgc2V2ZXJpdHk6ICd3YXJuaW5nJ1xuICAgICAgICB9KTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICAvLyBDaGVjayBmb3IgZG9jdG9ycyB3aXRoIHZlcnkgaGlnaCByYXRpbmdzIGJ1dCBubyByZXZpZXdzXG4gICAgY29uc3QgcHJvZmlsZVJlY29yZHMgPSBhd2FpdCB0aGlzLnNjYW5UYWJsZSh0aGlzLnRhYmxlTmFtZXMuZG9jdG9yUHJvZmlsZSk7XG4gICAgXG4gICAgZm9yIChjb25zdCBkb2N0b3Igb2YgZG9jdG9yUmVjb3Jkcykge1xuICAgICAgaWYgKGRvY3Rvci5yYXRpbmcgPj0gNC44KSB7XG4gICAgICAgIGNvbnN0IHByb2ZpbGUgPSBwcm9maWxlUmVjb3Jkcy5maW5kKHAgPT4gcC5kb2N0b3JJZCA9PT0gZG9jdG9yLmRvY3RvcklkKTtcbiAgICAgICAgaWYgKCFwcm9maWxlIHx8ICFwcm9maWxlLnJldmlld3MgfHwgcHJvZmlsZS5yZXZpZXdzLmxlbmd0aCA9PT0gMCkge1xuICAgICAgICAgIHZpb2xhdGlvbnMucHVzaCh7XG4gICAgICAgICAgICB0eXBlOiAnY29uc3RyYWludF92aW9sYXRpb24nLFxuICAgICAgICAgICAgdGFibGU6ICdEb2N0b3JCYXNpY0luZm8nLFxuICAgICAgICAgICAgcmVjb3JkSWQ6IGRvY3Rvci5kb2N0b3JJZCxcbiAgICAgICAgICAgIGZpZWxkOiAncmF0aW5nJyxcbiAgICAgICAgICAgIGRlc2NyaXB0aW9uOiBgSGlnaCByYXRpbmcgKCR7ZG9jdG9yLnJhdGluZ30pIHdpdGhvdXQgcmV2aWV3c2AsXG4gICAgICAgICAgICBzZXZlcml0eTogJ3dhcm5pbmcnXG4gICAgICAgICAgfSk7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9XG5cbiAgICByZXR1cm4geyB2aW9sYXRpb25zIH07XG4gIH1cblxuICBwcml2YXRlIGFzeW5jIHZhbGlkYXRlRGF0YUNvbXBsZXRlbmVzcygpOiBQcm9taXNlPHtcbiAgICB2aW9sYXRpb25zOiBJbnRlZ3JpdHlWaW9sYXRpb25bXTtcbiAgfT4ge1xuICAgIGNvbnN0IHZpb2xhdGlvbnM6IEludGVncml0eVZpb2xhdGlvbltdID0gW107XG5cbiAgICAvLyBDaGVjayBpZiBhbGwgZG9jdG9ycyBoYXZlIGNvbXBsZXRlIHByb2ZpbGVzXG4gICAgY29uc3QgZG9jdG9yUmVjb3JkcyA9IGF3YWl0IHRoaXMuc2NhblRhYmxlKHRoaXMudGFibGVOYW1lcy5kb2N0b3JCYXNpY0luZm8pO1xuICAgIGNvbnN0IHByb2ZpbGVSZWNvcmRzID0gYXdhaXQgdGhpcy5zY2FuVGFibGUodGhpcy50YWJsZU5hbWVzLmRvY3RvclByb2ZpbGUpO1xuXG4gICAgZm9yIChjb25zdCBkb2N0b3Igb2YgZG9jdG9yUmVjb3Jkcykge1xuICAgICAgY29uc3QgcHJvZmlsZSA9IHByb2ZpbGVSZWNvcmRzLmZpbmQocCA9PiBwLmRvY3RvcklkID09PSBkb2N0b3IuZG9jdG9ySWQpO1xuICAgICAgXG4gICAgICBpZiAocHJvZmlsZSkge1xuICAgICAgICAvLyBDaGVjayBwcm9maWxlIGNvbXBsZXRlbmVzc1xuICAgICAgICBpZiAoIXByb2ZpbGUuYmlvIHx8IHByb2ZpbGUuYmlvLmxlbmd0aCA8IDUwKSB7XG4gICAgICAgICAgdmlvbGF0aW9ucy5wdXNoKHtcbiAgICAgICAgICAgIHR5cGU6ICdpbnZhbGlkX2RhdGEnLFxuICAgICAgICAgICAgdGFibGU6ICdEb2N0b3JQcm9maWxlJyxcbiAgICAgICAgICAgIHJlY29yZElkOiBkb2N0b3IuZG9jdG9ySWQsXG4gICAgICAgICAgICBmaWVsZDogJ2JpbycsXG4gICAgICAgICAgICBkZXNjcmlwdGlvbjogYEJpbyB0b28gc2hvcnQgb3IgbWlzc2luZyAoJHtwcm9maWxlLmJpbz8ubGVuZ3RoIHx8IDB9IGNoYXJhY3RlcnMpYCxcbiAgICAgICAgICAgIHNldmVyaXR5OiAnd2FybmluZydcbiAgICAgICAgICB9KTtcbiAgICAgICAgfVxuXG4gICAgICAgIGlmICghcHJvZmlsZS5zcGVjaWFsdGllcyB8fCBwcm9maWxlLnNwZWNpYWx0aWVzLmxlbmd0aCA9PT0gMCkge1xuICAgICAgICAgIHZpb2xhdGlvbnMucHVzaCh7XG4gICAgICAgICAgICB0eXBlOiAnaW52YWxpZF9kYXRhJyxcbiAgICAgICAgICAgIHRhYmxlOiAnRG9jdG9yUHJvZmlsZScsXG4gICAgICAgICAgICByZWNvcmRJZDogZG9jdG9yLmRvY3RvcklkLFxuICAgICAgICAgICAgZmllbGQ6ICdzcGVjaWFsdGllcycsXG4gICAgICAgICAgICBkZXNjcmlwdGlvbjogJ05vIHNwZWNpYWx0aWVzIGRlZmluZWQnLFxuICAgICAgICAgICAgc2V2ZXJpdHk6ICd3YXJuaW5nJ1xuICAgICAgICAgIH0pO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgfVxuXG4gICAgcmV0dXJuIHsgdmlvbGF0aW9ucyB9O1xuICB9XG5cbiAgcHJpdmF0ZSBhc3luYyB0ZXN0Q1JVREVuZHBvaW50cyhlbmRwb2ludFRlc3RzOiBBUElWYWxpZGF0aW9uUmVwb3J0WydlbmRwb2ludFRlc3RzJ10pOiBQcm9taXNlPHZvaWQ+IHtcbiAgICBjb25zdCBiYXNlVXJsID0gYGh0dHA6Ly9sb2NhbGhvc3Q6JHt0aGlzLmNvbmZpZy5zZXJ2ZXIucHJveHlQb3J0fWA7XG4gICAgXG4gICAgY29uc3QgZW5kcG9pbnRzID0gW1xuICAgICAgeyBlbmRwb2ludDogJy9kb2N0b3JzL2Jhc2ljJywgbWV0aG9kOiAnR0VUJyB9LFxuICAgICAgeyBlbmRwb2ludDogJy9kb2N0b3JzL2Jhc2ljJywgbWV0aG9kOiAnUE9TVCcgfSxcbiAgICAgIHsgZW5kcG9pbnQ6ICcvZG9jdG9ycy9wcm9maWxlJywgbWV0aG9kOiAnUE9TVCcgfSxcbiAgICAgIHsgZW5kcG9pbnQ6ICcvZG9jdG9ycy9zZXJ2aWNlcycsIG1ldGhvZDogJ1BPU1QnIH0sXG4gICAgICB7IGVuZHBvaW50OiAnL2RvY3RvcnMvYXZhaWxhYmlsaXR5JywgbWV0aG9kOiAnUE9TVCcgfVxuICAgIF07XG5cbiAgICBmb3IgKGNvbnN0IHsgZW5kcG9pbnQsIG1ldGhvZCB9IG9mIGVuZHBvaW50cykge1xuICAgICAgY29uc3Qgc3RhcnRUaW1lID0gRGF0ZS5ub3coKTtcbiAgICAgIFxuICAgICAgdHJ5IHtcbiAgICAgICAgbGV0IHJlc3BvbnNlO1xuICAgICAgICBcbiAgICAgICAgaWYgKG1ldGhvZCA9PT0gJ0dFVCcpIHtcbiAgICAgICAgICByZXNwb25zZSA9IGF3YWl0IGF4aW9zLmdldChgJHtiYXNlVXJsfSR7ZW5kcG9pbnR9YCwgeyB0aW1lb3V0OiAxMDAwMCB9KTtcbiAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAvLyBVc2UgbWluaW1hbCB2YWxpZCBwYXlsb2FkIGZvciBQT1NUIHJlcXVlc3RzXG4gICAgICAgICAgY29uc3QgcGF5bG9hZCA9IHRoaXMuZ2V0TWluaW1hbFBheWxvYWQoZW5kcG9pbnQpO1xuICAgICAgICAgIHJlc3BvbnNlID0gYXdhaXQgYXhpb3MucG9zdChgJHtiYXNlVXJsfSR7ZW5kcG9pbnR9YCwgcGF5bG9hZCwgeyBcbiAgICAgICAgICAgIHRpbWVvdXQ6IDEwMDAwLFxuICAgICAgICAgICAgdmFsaWRhdGVTdGF0dXM6ICgpID0+IHRydWUgLy8gRG9uJ3QgdGhyb3cgb24gYW55IHN0YXR1c1xuICAgICAgICAgIH0pO1xuICAgICAgICB9XG5cbiAgICAgICAgY29uc3QgcmVzcG9uc2VUaW1lID0gRGF0ZS5ub3coKSAtIHN0YXJ0VGltZTtcbiAgICAgICAgY29uc3QgcGFzc2VkID0gcmVzcG9uc2Uuc3RhdHVzID49IDIwMCAmJiByZXNwb25zZS5zdGF0dXMgPCAzMDA7XG5cbiAgICAgICAgZW5kcG9pbnRUZXN0cy5wdXNoKHtcbiAgICAgICAgICBlbmRwb2ludCxcbiAgICAgICAgICBtZXRob2QsXG4gICAgICAgICAgcGFzc2VkLFxuICAgICAgICAgIHJlc3BvbnNlVGltZSxcbiAgICAgICAgICBlcnJvcjogcGFzc2VkID8gdW5kZWZpbmVkIDogYEhUVFAgJHtyZXNwb25zZS5zdGF0dXN9OiAke3Jlc3BvbnNlLnN0YXR1c1RleHR9YFxuICAgICAgICB9KTtcblxuICAgICAgfSBjYXRjaCAoZXJyb3I6IGFueSkge1xuICAgICAgICBjb25zdCByZXNwb25zZVRpbWUgPSBEYXRlLm5vdygpIC0gc3RhcnRUaW1lO1xuICAgICAgICBcbiAgICAgICAgZW5kcG9pbnRUZXN0cy5wdXNoKHtcbiAgICAgICAgICBlbmRwb2ludCxcbiAgICAgICAgICBtZXRob2QsXG4gICAgICAgICAgcGFzc2VkOiBmYWxzZSxcbiAgICAgICAgICByZXNwb25zZVRpbWUsXG4gICAgICAgICAgZXJyb3I6IGVycm9yLm1lc3NhZ2VcbiAgICAgICAgfSk7XG4gICAgICB9XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBhc3luYyB0ZXN0RXJyb3JIYW5kbGluZyhlcnJvckhhbmRsaW5nVGVzdHM6IEFQSVZhbGlkYXRpb25SZXBvcnRbJ2Vycm9ySGFuZGxpbmdUZXN0cyddKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgY29uc3QgYmFzZVVybCA9IGBodHRwOi8vbG9jYWxob3N0OiR7dGhpcy5jb25maWcuc2VydmVyLnByb3h5UG9ydH1gO1xuICAgIFxuICAgIGNvbnN0IGVycm9yVGVzdHMgPSBbXG4gICAgICB7XG4gICAgICAgIHRlc3ROYW1lOiAnSW52YWxpZCBkb2N0b3IgY3JlYXRpb24gLSBtaXNzaW5nIGZpZWxkcycsXG4gICAgICAgIGVuZHBvaW50OiAnL2RvY3RvcnMvYmFzaWMnLFxuICAgICAgICBtZXRob2Q6ICdQT1NUJyxcbiAgICAgICAgcGF5bG9hZDogeyBuYW1lOiAnJyB9LCAvLyBJbnZhbGlkOiBtaXNzaW5nIHJlcXVpcmVkIGZpZWxkc1xuICAgICAgICBleHBlY3RlZFN0YXR1czogNDAwXG4gICAgICB9LFxuICAgICAge1xuICAgICAgICB0ZXN0TmFtZTogJ05vbi1leGlzdGVudCBkb2N0b3IgcmV0cmlldmFsJyxcbiAgICAgICAgZW5kcG9pbnQ6ICcvZG9jdG9ycy9iYXNpYy9ub24tZXhpc3RlbnQtaWQnLFxuICAgICAgICBtZXRob2Q6ICdHRVQnLFxuICAgICAgICBleHBlY3RlZFN0YXR1czogNDA0XG4gICAgICB9LFxuICAgICAge1xuICAgICAgICB0ZXN0TmFtZTogJ0ludmFsaWQgc2VydmljZSBjcmVhdGlvbiAtIG5vbi1leGlzdGVudCBkb2N0b3InLFxuICAgICAgICBlbmRwb2ludDogJy9kb2N0b3JzL3NlcnZpY2VzJyxcbiAgICAgICAgbWV0aG9kOiAnUE9TVCcsXG4gICAgICAgIHBheWxvYWQ6IHsgZG9jdG9ySWQ6ICdub24tZXhpc3RlbnQnLCB0eXBlOiAndmlkZW8nIH0sXG4gICAgICAgIGV4cGVjdGVkU3RhdHVzOiA0MDRcbiAgICAgIH0sXG4gICAgICB7XG4gICAgICAgIHRlc3ROYW1lOiAnSW52YWxpZCBwcm9maWxlIGNyZWF0aW9uIC0gbWlzc2luZyBkb2N0b3InLFxuICAgICAgICBlbmRwb2ludDogJy9kb2N0b3JzL3Byb2ZpbGUnLFxuICAgICAgICBtZXRob2Q6ICdQT1NUJyxcbiAgICAgICAgcGF5bG9hZDogeyBkb2N0b3JJZDogJ25vbi1leGlzdGVudCcsIGJpbzogJ1Rlc3QgYmlvJyB9LFxuICAgICAgICBleHBlY3RlZFN0YXR1czogNDA0XG4gICAgICB9XG4gICAgXTtcblxuICAgIGZvciAoY29uc3QgdGVzdCBvZiBlcnJvclRlc3RzKSB7XG4gICAgICB0cnkge1xuICAgICAgICBjb25zdCByZXNwb25zZSA9IGF3YWl0IGF4aW9zKHtcbiAgICAgICAgICBtZXRob2Q6IHRlc3QubWV0aG9kIGFzIGFueSxcbiAgICAgICAgICB1cmw6IGAke2Jhc2VVcmx9JHt0ZXN0LmVuZHBvaW50fWAsXG4gICAgICAgICAgZGF0YTogdGVzdC5wYXlsb2FkLFxuICAgICAgICAgIHRpbWVvdXQ6IDEwMDAwLFxuICAgICAgICAgIHZhbGlkYXRlU3RhdHVzOiAoKSA9PiB0cnVlIC8vIERvbid0IHRocm93IG9uIGFueSBzdGF0dXNcbiAgICAgICAgfSk7XG5cbiAgICAgICAgZXJyb3JIYW5kbGluZ1Rlc3RzLnB1c2goe1xuICAgICAgICAgIHRlc3ROYW1lOiB0ZXN0LnRlc3ROYW1lLFxuICAgICAgICAgIHBhc3NlZDogcmVzcG9uc2Uuc3RhdHVzID09PSB0ZXN0LmV4cGVjdGVkU3RhdHVzLFxuICAgICAgICAgIGV4cGVjdGVkU3RhdHVzOiB0ZXN0LmV4cGVjdGVkU3RhdHVzLFxuICAgICAgICAgIGFjdHVhbFN0YXR1czogcmVzcG9uc2Uuc3RhdHVzLFxuICAgICAgICAgIGVycm9yOiByZXNwb25zZS5zdGF0dXMgIT09IHRlc3QuZXhwZWN0ZWRTdGF0dXMgXG4gICAgICAgICAgICA/IGBFeHBlY3RlZCAke3Rlc3QuZXhwZWN0ZWRTdGF0dXN9LCBnb3QgJHtyZXNwb25zZS5zdGF0dXN9YFxuICAgICAgICAgICAgOiB1bmRlZmluZWRcbiAgICAgICAgfSk7XG5cbiAgICAgIH0gY2F0Y2ggKGVycm9yOiBhbnkpIHtcbiAgICAgICAgZXJyb3JIYW5kbGluZ1Rlc3RzLnB1c2goe1xuICAgICAgICAgIHRlc3ROYW1lOiB0ZXN0LnRlc3ROYW1lLFxuICAgICAgICAgIHBhc3NlZDogZmFsc2UsXG4gICAgICAgICAgZXhwZWN0ZWRTdGF0dXM6IHRlc3QuZXhwZWN0ZWRTdGF0dXMsXG4gICAgICAgICAgYWN0dWFsU3RhdHVzOiAwLFxuICAgICAgICAgIGVycm9yOiBlcnJvci5tZXNzYWdlXG4gICAgICAgIH0pO1xuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgYXN5bmMgdGVzdFNjaGVtYVZhbGlkYXRpb24oc2NoZW1hVmFsaWRhdGlvblRlc3RzOiBBUElWYWxpZGF0aW9uUmVwb3J0WydzY2hlbWFWYWxpZGF0aW9uVGVzdHMnXSk6IFByb21pc2U8dm9pZD4ge1xuICAgIGNvbnN0IGJhc2VVcmwgPSBgaHR0cDovL2xvY2FsaG9zdDoke3RoaXMuY29uZmlnLnNlcnZlci5wcm94eVBvcnR9YDtcbiAgICBcbiAgICBjb25zdCBzY2hlbWFUZXN0cyA9IFtcbiAgICAgIHsgZW5kcG9pbnQ6ICcvZG9jdG9ycy9iYXNpYycsIG1ldGhvZDogJ0dFVCcgfSxcbiAgICAgIHsgZW5kcG9pbnQ6ICcvZG9jdG9ycy9hZ2dyZWdhdGVkL3Rlc3QtZG9jdG9yLTEnLCBtZXRob2Q6ICdHRVQnIH1cbiAgICBdO1xuXG4gICAgZm9yIChjb25zdCB7IGVuZHBvaW50LCBtZXRob2QgfSBvZiBzY2hlbWFUZXN0cykge1xuICAgICAgdHJ5IHtcbiAgICAgICAgY29uc3QgcmVzcG9uc2UgPSBhd2FpdCBheGlvcyh7XG4gICAgICAgICAgbWV0aG9kOiBtZXRob2QgYXMgYW55LFxuICAgICAgICAgIHVybDogYCR7YmFzZVVybH0ke2VuZHBvaW50fWAsXG4gICAgICAgICAgdGltZW91dDogMTAwMDAsXG4gICAgICAgICAgdmFsaWRhdGVTdGF0dXM6ICgpID0+IHRydWVcbiAgICAgICAgfSk7XG5cbiAgICAgICAgaWYgKHJlc3BvbnNlLnN0YXR1cyA9PT0gMjAwKSB7XG4gICAgICAgICAgLy8gQmFzaWMgc2NoZW1hIHZhbGlkYXRpb24gLSBjaGVjayBpZiByZXNwb25zZSBoYXMgZXhwZWN0ZWQgc3RydWN0dXJlXG4gICAgICAgICAgY29uc3Qgc2NoZW1hRXJyb3JzID0gdGhpcy52YWxpZGF0ZVJlc3BvbnNlU2NoZW1hKGVuZHBvaW50LCByZXNwb25zZS5kYXRhKTtcbiAgICAgICAgICBcbiAgICAgICAgICBzY2hlbWFWYWxpZGF0aW9uVGVzdHMucHVzaCh7XG4gICAgICAgICAgICBlbmRwb2ludCxcbiAgICAgICAgICAgIHBhc3NlZDogc2NoZW1hRXJyb3JzLmxlbmd0aCA9PT0gMCxcbiAgICAgICAgICAgIHNjaGVtYUVycm9yczogc2NoZW1hRXJyb3JzLmxlbmd0aCA+IDAgPyBzY2hlbWFFcnJvcnMgOiB1bmRlZmluZWRcbiAgICAgICAgICB9KTtcbiAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICBzY2hlbWFWYWxpZGF0aW9uVGVzdHMucHVzaCh7XG4gICAgICAgICAgICBlbmRwb2ludCxcbiAgICAgICAgICAgIHBhc3NlZDogZmFsc2UsXG4gICAgICAgICAgICBzY2hlbWFFcnJvcnM6IFtgSFRUUCAke3Jlc3BvbnNlLnN0YXR1c306ICR7cmVzcG9uc2Uuc3RhdHVzVGV4dH1gXVxuICAgICAgICAgIH0pO1xuICAgICAgICB9XG5cbiAgICAgIH0gY2F0Y2ggKGVycm9yOiBhbnkpIHtcbiAgICAgICAgc2NoZW1hVmFsaWRhdGlvblRlc3RzLnB1c2goe1xuICAgICAgICAgIGVuZHBvaW50LFxuICAgICAgICAgIHBhc3NlZDogZmFsc2UsXG4gICAgICAgICAgc2NoZW1hRXJyb3JzOiBbZXJyb3IubWVzc2FnZV1cbiAgICAgICAgfSk7XG4gICAgICB9XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBnZXRNaW5pbWFsUGF5bG9hZChlbmRwb2ludDogc3RyaW5nKTogYW55IHtcbiAgICBzd2l0Y2ggKGVuZHBvaW50KSB7XG4gICAgICBjYXNlICcvZG9jdG9ycy9iYXNpYyc6XG4gICAgICAgIHJldHVybiB7XG4gICAgICAgICAgbmFtZTogJ1Rlc3QgRG9jdG9yJyxcbiAgICAgICAgICB0aXRsZTogJ1Rlc3QgU3BlY2lhbGlzdCcsXG4gICAgICAgICAgbG9jYXRpb246ICdUZXN0IENpdHksIFRTJyxcbiAgICAgICAgICByYXRpbmc6IDQuNSxcbiAgICAgICAgICB5ZWFyc0V4cGVyaWVuY2U6IDEwLFxuICAgICAgICAgIGltYWdlUGF0aDogJ3Rlc3QucG5nJ1xuICAgICAgICB9O1xuICAgICAgY2FzZSAnL2RvY3RvcnMvcHJvZmlsZSc6XG4gICAgICAgIHJldHVybiB7XG4gICAgICAgICAgZG9jdG9ySWQ6ICd0ZXN0LWRvY3Rvci0xJyxcbiAgICAgICAgICBlZHVjYXRpb25hbFF1YWxpZmljYXRpb246ICdNRCcsXG4gICAgICAgICAgc3BlY2lhbHRpZXM6IFsndGVzdCddLFxuICAgICAgICAgIGJpbzogJ1Rlc3QgYmlvJyxcbiAgICAgICAgICBwcm9maWxlSW1hZ2VQYXRoOiAndGVzdC5wbmcnXG4gICAgICAgIH07XG4gICAgICBjYXNlICcvZG9jdG9ycy9zZXJ2aWNlcyc6XG4gICAgICAgIHJldHVybiB7XG4gICAgICAgICAgZG9jdG9ySWQ6ICd0ZXN0LWRvY3Rvci0xJyxcbiAgICAgICAgICB0eXBlOiAndmlkZW8nLFxuICAgICAgICAgIHByaWNlUGVySG91cjogMTAwMDAsXG4gICAgICAgICAgZGlzcGxheU5hbWU6ICdUZXN0IFNlcnZpY2UnLFxuICAgICAgICAgIGljb25QYXRoOiAndGVzdC5zdmcnXG4gICAgICAgIH07XG4gICAgICBjYXNlICcvZG9jdG9ycy9hdmFpbGFiaWxpdHknOlxuICAgICAgICByZXR1cm4ge1xuICAgICAgICAgIGRvY3RvcklkOiAndGVzdC1kb2N0b3ItMScsXG4gICAgICAgICAgYXZhaWxhYmxlRGF5czogWydNb25kYXknXSxcbiAgICAgICAgICB3b3JrU3RhcnRUaW1lOiAnMDk6MDAgQU0nLFxuICAgICAgICAgIHdvcmtFbmRUaW1lOiAnMDU6MDAgUE0nLFxuICAgICAgICAgIGlzUmVjdXJyaW5nOiB0cnVlXG4gICAgICAgIH07XG4gICAgICBkZWZhdWx0OlxuICAgICAgICByZXR1cm4ge307XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSB2YWxpZGF0ZVJlc3BvbnNlU2NoZW1hKGVuZHBvaW50OiBzdHJpbmcsIGRhdGE6IGFueSk6IHN0cmluZ1tdIHtcbiAgICBjb25zdCBlcnJvcnM6IHN0cmluZ1tdID0gW107XG5cbiAgICBpZiAoZW5kcG9pbnQgPT09ICcvZG9jdG9ycy9iYXNpYycpIHtcbiAgICAgIGlmICghZGF0YS5pdGVtcyB8fCAhQXJyYXkuaXNBcnJheShkYXRhLml0ZW1zKSkge1xuICAgICAgICBlcnJvcnMucHVzaCgnTWlzc2luZyBvciBpbnZhbGlkIGl0ZW1zIGFycmF5Jyk7XG4gICAgICB9XG4gICAgICBpZiAodHlwZW9mIGRhdGEuY291bnQgIT09ICdudW1iZXInKSB7XG4gICAgICAgIGVycm9ycy5wdXNoKCdNaXNzaW5nIG9yIGludmFsaWQgY291bnQgZmllbGQnKTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICByZXR1cm4gZXJyb3JzO1xuICB9XG5cbiAgcHJpdmF0ZSBhc3luYyBzY2FuVGFibGUodGFibGVOYW1lOiBzdHJpbmcpOiBQcm9taXNlPGFueVtdPiB7XG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IGNvbW1hbmQgPSBuZXcgU2NhbkNvbW1hbmQoe1xuICAgICAgICBUYWJsZU5hbWU6IHRhYmxlTmFtZVxuICAgICAgfSk7XG5cbiAgICAgIGNvbnN0IHJlc3VsdCA9IGF3YWl0IHRoaXMuZHluYW1vQ2xpZW50LnNlbmQoY29tbWFuZCk7XG4gICAgICByZXR1cm4gcmVzdWx0Lkl0ZW1zID8gcmVzdWx0Lkl0ZW1zLm1hcChpdGVtID0+IHVubWFyc2hhbGwoaXRlbSkpIDogW107XG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIGxvZ2dlci53YXJuKGBGYWlsZWQgdG8gc2NhbiB0YWJsZSAke3RhYmxlTmFtZX1gLCB7fSwgZXJyb3IpO1xuICAgICAgcmV0dXJuIFtdO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgZ3JvdXBWaW9sYXRpb25zQnlUeXBlKHZpb2xhdGlvbnM6IEludGVncml0eVZpb2xhdGlvbltdKTogUmVjb3JkPHN0cmluZywgbnVtYmVyPiB7XG4gICAgY29uc3QgZ3JvdXBzOiBSZWNvcmQ8c3RyaW5nLCBudW1iZXI+ID0ge307XG4gICAgZm9yIChjb25zdCB2aW9sYXRpb24gb2YgdmlvbGF0aW9ucykge1xuICAgICAgZ3JvdXBzW3Zpb2xhdGlvbi50eXBlXSA9IChncm91cHNbdmlvbGF0aW9uLnR5cGVdIHx8IDApICsgMTtcbiAgICB9XG4gICAgcmV0dXJuIGdyb3VwcztcbiAgfVxuXG4gIHByaXZhdGUgZ3JvdXBWaW9sYXRpb25zQnlTZXZlcml0eSh2aW9sYXRpb25zOiBJbnRlZ3JpdHlWaW9sYXRpb25bXSk6IFJlY29yZDxzdHJpbmcsIG51bWJlcj4ge1xuICAgIGNvbnN0IGdyb3VwczogUmVjb3JkPHN0cmluZywgbnVtYmVyPiA9IHt9O1xuICAgIGZvciAoY29uc3QgdmlvbGF0aW9uIG9mIHZpb2xhdGlvbnMpIHtcbiAgICAgIGdyb3Vwc1t2aW9sYXRpb24uc2V2ZXJpdHldID0gKGdyb3Vwc1t2aW9sYXRpb24uc2V2ZXJpdHldIHx8IDApICsgMTtcbiAgICB9XG4gICAgcmV0dXJuIGdyb3VwcztcbiAgfVxuXG4gIC8qKlxuICAgKiBHZW5lcmF0ZSBjb21wcmVoZW5zaXZlIGludGVncml0eSByZXBvcnRcbiAgICovXG4gIGdlbmVyYXRlSW50ZWdyaXR5UmVwb3J0KFxuICAgIGludGVncml0eVJlcG9ydDogRGF0YUludGVncml0eVJlcG9ydCxcbiAgICBhcGlSZXBvcnQ6IEFQSVZhbGlkYXRpb25SZXBvcnQsXG4gICAgc2VlZGluZ1JlcG9ydDogYW55LFxuICAgIGZvcm1hdDogJ2pzb24nIHwgJ2h0bWwnIHwgJ2NvbnNvbGUnID0gJ2NvbnNvbGUnXG4gICk6IHN0cmluZyB7XG4gICAgY29uc3QgY29tYmluZWRSZXBvcnQgPSB7XG4gICAgICBkYXRhSW50ZWdyaXR5OiBpbnRlZ3JpdHlSZXBvcnQsXG4gICAgICBhcGlWYWxpZGF0aW9uOiBhcGlSZXBvcnQsXG4gICAgICBkYXRhU2VlZGluZ0FuZFJlc2V0OiBzZWVkaW5nUmVwb3J0LFxuICAgICAgdGltZXN0YW1wOiBuZXcgRGF0ZSgpLnRvSVNPU3RyaW5nKClcbiAgICB9O1xuXG4gICAgc3dpdGNoIChmb3JtYXQpIHtcbiAgICAgIGNhc2UgJ2pzb24nOlxuICAgICAgICByZXR1cm4gSlNPTi5zdHJpbmdpZnkoY29tYmluZWRSZXBvcnQsIG51bGwsIDIpO1xuICAgICAgXG4gICAgICBjYXNlICdodG1sJzpcbiAgICAgICAgcmV0dXJuIHRoaXMuZ2VuZXJhdGVIdG1sSW50ZWdyaXR5UmVwb3J0KGNvbWJpbmVkUmVwb3J0KTtcbiAgICAgIFxuICAgICAgY2FzZSAnY29uc29sZSc6XG4gICAgICBkZWZhdWx0OlxuICAgICAgICByZXR1cm4gdGhpcy5nZW5lcmF0ZUNvbnNvbGVJbnRlZ3JpdHlSZXBvcnQoY29tYmluZWRSZXBvcnQpO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgZ2VuZXJhdGVDb25zb2xlSW50ZWdyaXR5UmVwb3J0KHJlcG9ydDogYW55KTogc3RyaW5nIHtcbiAgICBsZXQgb3V0cHV0ID0gJ1xcbic7XG4gICAgb3V0cHV0ICs9ICfilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZBcXG4nO1xuICAgIG91dHB1dCArPSAnICAgICAgICAgICAgICBEQVRBIElOVEVHUklUWSBWQUxJREFUSU9OIFJFUE9SVFxcbic7XG4gICAgb3V0cHV0ICs9ICfilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZDilZBcXG4nO1xuICAgIG91dHB1dCArPSBgR2VuZXJhdGVkOiAke3JlcG9ydC50aW1lc3RhbXB9XFxuXFxuYDtcblxuICAgIC8vIERhdGEgSW50ZWdyaXR5IFN1bW1hcnlcbiAgICBjb25zdCBpbnRlZ3JpdHlSZXBvcnQgPSByZXBvcnQuZGF0YUludGVncml0eTtcbiAgICBvdXRwdXQgKz0gJ0RBVEEgSU5URUdSSVRZOlxcbic7XG4gICAgb3V0cHV0ICs9IGAgIFN0YXR1czogJHtpbnRlZ3JpdHlSZXBvcnQudmFsaWQgPyAn4pyFIFZBTElEJyA6ICfinYwgSU5WQUxJRCd9XFxuYDtcbiAgICBvdXRwdXQgKz0gYCAgVG90YWwgUmVjb3JkczogJHtpbnRlZ3JpdHlSZXBvcnQuc3VtbWFyeS50b3RhbFJlY29yZHN9XFxuYDtcbiAgICBvdXRwdXQgKz0gYCAgVGFibGVzIENoZWNrZWQ6ICR7aW50ZWdyaXR5UmVwb3J0LnN1bW1hcnkudGFibGVzQ2hlY2tlZC5qb2luKCcsICcpfVxcbmA7XG4gICAgb3V0cHV0ICs9IGAgIFZhbGlkYXRpb24gVGltZTogJHtpbnRlZ3JpdHlSZXBvcnQucGVyZm9ybWFuY2VNZXRyaWNzLnZhbGlkYXRpb25UaW1lfW1zXFxuYDtcbiAgICBvdXRwdXQgKz0gYCAgUmVjb3Jkcy9TZWNvbmQ6ICR7aW50ZWdyaXR5UmVwb3J0LnBlcmZvcm1hbmNlTWV0cmljcy5yZWNvcmRzUGVyU2Vjb25kfVxcbmA7XG4gICAgXG4gICAgaWYgKGludGVncml0eVJlcG9ydC52aW9sYXRpb25zLmxlbmd0aCA+IDApIHtcbiAgICAgIG91dHB1dCArPSAnXFxuICBWSU9MQVRJT05TOlxcbic7XG4gICAgICBmb3IgKGNvbnN0IFt0eXBlLCBjb3VudF0gb2YgT2JqZWN0LmVudHJpZXMoaW50ZWdyaXR5UmVwb3J0LnN1bW1hcnkudmlvbGF0aW9uc0J5VHlwZSkpIHtcbiAgICAgICAgb3V0cHV0ICs9IGAgICAgJHt0eXBlfTogJHtjb3VudH1cXG5gO1xuICAgICAgfVxuICAgICAgXG4gICAgICBvdXRwdXQgKz0gJ1xcbiAgQlkgU0VWRVJJVFk6XFxuJztcbiAgICAgIGZvciAoY29uc3QgW3NldmVyaXR5LCBjb3VudF0gb2YgT2JqZWN0LmVudHJpZXMoaW50ZWdyaXR5UmVwb3J0LnN1bW1hcnkudmlvbGF0aW9uc0J5U2V2ZXJpdHkpKSB7XG4gICAgICAgIG91dHB1dCArPSBgICAgICR7c2V2ZXJpdHl9OiAke2NvdW50fVxcbmA7XG4gICAgICB9XG4gICAgfVxuXG4gICAgLy8gQVBJIFZhbGlkYXRpb24gU3VtbWFyeVxuICAgIGNvbnN0IGFwaVJlcG9ydCA9IHJlcG9ydC5hcGlWYWxpZGF0aW9uO1xuICAgIG91dHB1dCArPSAnXFxuXFxuQVBJIFZBTElEQVRJT046XFxuJztcbiAgICBvdXRwdXQgKz0gYCAgVG90YWwgVGVzdHM6ICR7YXBpUmVwb3J0LnN1bW1hcnkudG90YWxUZXN0c31cXG5gO1xuICAgIG91dHB1dCArPSBgICBQYXNzZWQ6ICR7YXBpUmVwb3J0LnN1bW1hcnkucGFzc2VkfVxcbmA7XG4gICAgb3V0cHV0ICs9IGAgIEZhaWxlZDogJHthcGlSZXBvcnQuc3VtbWFyeS5mYWlsZWR9XFxuYDtcbiAgICBvdXRwdXQgKz0gYCAgU3VjY2VzcyBSYXRlOiAkeygoYXBpUmVwb3J0LnN1bW1hcnkucGFzc2VkIC8gYXBpUmVwb3J0LnN1bW1hcnkudG90YWxUZXN0cykgKiAxMDApLnRvRml4ZWQoMSl9JVxcbmA7XG4gICAgb3V0cHV0ICs9IGAgIEF2ZXJhZ2UgUmVzcG9uc2UgVGltZTogJHthcGlSZXBvcnQuc3VtbWFyeS5hdmVyYWdlUmVzcG9uc2VUaW1lLnRvRml4ZWQoMCl9bXNcXG5gO1xuXG4gICAgLy8gRGF0YSBTZWVkaW5nIFN1bW1hcnlcbiAgICBjb25zdCBzZWVkaW5nUmVwb3J0ID0gcmVwb3J0LmRhdGFTZWVkaW5nQW5kUmVzZXQ7XG4gICAgb3V0cHV0ICs9ICdcXG5cXG5EQVRBIFNFRURJTkcgJiBSRVNFVDpcXG4nO1xuICAgIG91dHB1dCArPSBgICBTZWVkaW5nIFRlc3RzOiAke3NlZWRpbmdSZXBvcnQuc2VlZGluZ1Rlc3RzLmxlbmd0aH1cXG5gO1xuICAgIG91dHB1dCArPSBgICBTdWNjZXNzZnVsIFNlZWRzOiAke3NlZWRpbmdSZXBvcnQuc2VlZGluZ1Rlc3RzLmZpbHRlcigodDogYW55KSA9PiB0LnN1Y2Nlc3MpLmxlbmd0aH1cXG5gO1xuICAgIG91dHB1dCArPSBgICBSZXNldCBUZXN0OiAke3NlZWRpbmdSZXBvcnQucmVzZXRUZXN0LnN1Y2Nlc3MgPyAn4pyFIFBBU1MnIDogJ+KdjCBGQUlMJ31cXG5gO1xuICAgIG91dHB1dCArPSBgICBSZWNvcmRzIEFmdGVyIFJlc2V0OiAke3NlZWRpbmdSZXBvcnQucmVzZXRUZXN0LnJlY29yZHNSZW1haW5pbmd9XFxuYDtcblxuICAgIG91dHB1dCArPSAnXFxu4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQXFxuJztcbiAgICBcbiAgICByZXR1cm4gb3V0cHV0O1xuICB9XG5cbiAgcHJpdmF0ZSBnZW5lcmF0ZUh0bWxJbnRlZ3JpdHlSZXBvcnQocmVwb3J0OiBhbnkpOiBzdHJpbmcge1xuICAgIHJldHVybiBgXG48IURPQ1RZUEUgaHRtbD5cbjxodG1sPlxuPGhlYWQ+XG4gICAgPHRpdGxlPkRhdGEgSW50ZWdyaXR5IFZhbGlkYXRpb24gUmVwb3J0PC90aXRsZT5cbiAgICA8c3R5bGU+XG4gICAgICAgIGJvZHkgeyBmb250LWZhbWlseTogQXJpYWwsIHNhbnMtc2VyaWY7IG1hcmdpbjogMjBweDsgfVxuICAgICAgICAuaGVhZGVyIHsgYmFja2dyb3VuZDogI2Y1ZjVmNTsgcGFkZGluZzogMjBweDsgYm9yZGVyLXJhZGl1czogNXB4OyBtYXJnaW4tYm90dG9tOiAyMHB4OyB9XG4gICAgICAgIC5zZWN0aW9uIHsgbWFyZ2luLWJvdHRvbTogMzBweDsgfVxuICAgICAgICAuc3VjY2VzcyB7IGNvbG9yOiAjMjhhNzQ1OyB9XG4gICAgICAgIC53YXJuaW5nIHsgY29sb3I6ICNmZmMxMDc7IH1cbiAgICAgICAgLmVycm9yIHsgY29sb3I6ICNkYzM1NDU7IH1cbiAgICAgICAgLnN1bW1hcnktZ3JpZCB7IGRpc3BsYXk6IGdyaWQ7IGdyaWQtdGVtcGxhdGUtY29sdW1uczogcmVwZWF0KGF1dG8tZml0LCBtaW5tYXgoMzAwcHgsIDFmcikpOyBnYXA6IDIwcHg7IH1cbiAgICAgICAgLnN1bW1hcnktY2FyZCB7IGJhY2tncm91bmQ6ICNmOGY5ZmE7IHBhZGRpbmc6IDE1cHg7IGJvcmRlci1yYWRpdXM6IDVweDsgfVxuICAgICAgICAudmlvbGF0aW9uIHsgYm9yZGVyLWxlZnQ6IDRweCBzb2xpZCAjZGMzNTQ1OyBwYWRkaW5nOiAxMHB4OyBtYXJnaW46IDVweCAwOyBiYWNrZ3JvdW5kOiAjZjhmOWZhOyB9XG4gICAgICAgIC52aW9sYXRpb24ud2FybmluZyB7IGJvcmRlci1sZWZ0LWNvbG9yOiAjZmZjMTA3OyB9XG4gICAgPC9zdHlsZT5cbjwvaGVhZD5cbjxib2R5PlxuICAgIDxkaXYgY2xhc3M9XCJoZWFkZXJcIj5cbiAgICAgICAgPGgxPkRhdGEgSW50ZWdyaXR5IFZhbGlkYXRpb24gUmVwb3J0PC9oMT5cbiAgICAgICAgPHA+PHN0cm9uZz5HZW5lcmF0ZWQ6PC9zdHJvbmc+ICR7cmVwb3J0LnRpbWVzdGFtcH08L3A+XG4gICAgPC9kaXY+XG5cbiAgICA8ZGl2IGNsYXNzPVwic2VjdGlvblwiPlxuICAgICAgICA8aDI+RGF0YSBJbnRlZ3JpdHk8L2gyPlxuICAgICAgICA8ZGl2IGNsYXNzPVwic3VtbWFyeS1ncmlkXCI+XG4gICAgICAgICAgICA8ZGl2IGNsYXNzPVwic3VtbWFyeS1jYXJkXCI+XG4gICAgICAgICAgICAgICAgPGgzPk92ZXJhbGwgU3RhdHVzPC9oMz5cbiAgICAgICAgICAgICAgICA8cCBjbGFzcz1cIiR7cmVwb3J0LmRhdGFJbnRlZ3JpdHkudmFsaWQgPyAnc3VjY2VzcycgOiAnZXJyb3InfVwiPlxuICAgICAgICAgICAgICAgICAgICAke3JlcG9ydC5kYXRhSW50ZWdyaXR5LnZhbGlkID8gJ+KchSBWQUxJRCcgOiAn4p2MIElOVkFMSUQnfVxuICAgICAgICAgICAgICAgIDwvcD5cbiAgICAgICAgICAgICAgICA8cD48c3Ryb25nPlRvdGFsIFJlY29yZHM6PC9zdHJvbmc+ICR7cmVwb3J0LmRhdGFJbnRlZ3JpdHkuc3VtbWFyeS50b3RhbFJlY29yZHN9PC9wPlxuICAgICAgICAgICAgICAgIDxwPjxzdHJvbmc+VmFsaWRhdGlvbiBUaW1lOjwvc3Ryb25nPiAke3JlcG9ydC5kYXRhSW50ZWdyaXR5LnBlcmZvcm1hbmNlTWV0cmljcy52YWxpZGF0aW9uVGltZX1tczwvcD5cbiAgICAgICAgICAgIDwvZGl2PlxuICAgICAgICAgICAgPGRpdiBjbGFzcz1cInN1bW1hcnktY2FyZFwiPlxuICAgICAgICAgICAgICAgIDxoMz5QZXJmb3JtYW5jZTwvaDM+XG4gICAgICAgICAgICAgICAgPHA+PHN0cm9uZz5SZWNvcmRzL1NlY29uZDo8L3N0cm9uZz4gJHtyZXBvcnQuZGF0YUludGVncml0eS5wZXJmb3JtYW5jZU1ldHJpY3MucmVjb3Jkc1BlclNlY29uZH08L3A+XG4gICAgICAgICAgICAgICAgPHA+PHN0cm9uZz5UYWJsZXMvU2Vjb25kOjwvc3Ryb25nPiAke3JlcG9ydC5kYXRhSW50ZWdyaXR5LnBlcmZvcm1hbmNlTWV0cmljcy50YWJsZXNQZXJTZWNvbmR9PC9wPlxuICAgICAgICAgICAgICAgIDxwPjxzdHJvbmc+VGFibGVzIENoZWNrZWQ6PC9zdHJvbmc+ICR7cmVwb3J0LmRhdGFJbnRlZ3JpdHkuc3VtbWFyeS50YWJsZXNDaGVja2VkLmpvaW4oJywgJyl9PC9wPlxuICAgICAgICAgICAgPC9kaXY+XG4gICAgICAgIDwvZGl2PlxuICAgIDwvZGl2PlxuXG4gICAgPGRpdiBjbGFzcz1cInNlY3Rpb25cIj5cbiAgICAgICAgPGgyPkFQSSBWYWxpZGF0aW9uPC9oMj5cbiAgICAgICAgPGRpdiBjbGFzcz1cInN1bW1hcnktZ3JpZFwiPlxuICAgICAgICAgICAgPGRpdiBjbGFzcz1cInN1bW1hcnktY2FyZFwiPlxuICAgICAgICAgICAgICAgIDxoMz5UZXN0IFJlc3VsdHM8L2gzPlxuICAgICAgICAgICAgICAgIDxwPjxzdHJvbmc+VG90YWwgVGVzdHM6PC9zdHJvbmc+ICR7cmVwb3J0LmFwaVZhbGlkYXRpb24uc3VtbWFyeS50b3RhbFRlc3RzfTwvcD5cbiAgICAgICAgICAgICAgICA8cCBjbGFzcz1cInN1Y2Nlc3NcIj48c3Ryb25nPlBhc3NlZDo8L3N0cm9uZz4gJHtyZXBvcnQuYXBpVmFsaWRhdGlvbi5zdW1tYXJ5LnBhc3NlZH08L3A+XG4gICAgICAgICAgICAgICAgPHAgY2xhc3M9XCJlcnJvclwiPjxzdHJvbmc+RmFpbGVkOjwvc3Ryb25nPiAke3JlcG9ydC5hcGlWYWxpZGF0aW9uLnN1bW1hcnkuZmFpbGVkfTwvcD5cbiAgICAgICAgICAgICAgICA8cD48c3Ryb25nPlN1Y2Nlc3MgUmF0ZTo8L3N0cm9uZz4gJHsoKHJlcG9ydC5hcGlWYWxpZGF0aW9uLnN1bW1hcnkucGFzc2VkIC8gcmVwb3J0LmFwaVZhbGlkYXRpb24uc3VtbWFyeS50b3RhbFRlc3RzKSAqIDEwMCkudG9GaXhlZCgxKX0lPC9wPlxuICAgICAgICAgICAgPC9kaXY+XG4gICAgICAgICAgICA8ZGl2IGNsYXNzPVwic3VtbWFyeS1jYXJkXCI+XG4gICAgICAgICAgICAgICAgPGgzPlBlcmZvcm1hbmNlPC9oMz5cbiAgICAgICAgICAgICAgICA8cD48c3Ryb25nPkF2ZXJhZ2UgUmVzcG9uc2UgVGltZTo8L3N0cm9uZz4gJHtyZXBvcnQuYXBpVmFsaWRhdGlvbi5zdW1tYXJ5LmF2ZXJhZ2VSZXNwb25zZVRpbWUudG9GaXhlZCgwKX1tczwvcD5cbiAgICAgICAgICAgIDwvZGl2PlxuICAgICAgICA8L2Rpdj5cbiAgICA8L2Rpdj5cblxuICAgIDxkaXYgY2xhc3M9XCJzZWN0aW9uXCI+XG4gICAgICAgIDxoMj5EYXRhIFNlZWRpbmcgJiBSZXNldDwvaDI+XG4gICAgICAgIDxkaXYgY2xhc3M9XCJzdW1tYXJ5LWdyaWRcIj5cbiAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJzdW1tYXJ5LWNhcmRcIj5cbiAgICAgICAgICAgICAgICA8aDM+U2VlZGluZyBUZXN0czwvaDM+XG4gICAgICAgICAgICAgICAgPHA+PHN0cm9uZz5Ub3RhbCBUZXN0czo8L3N0cm9uZz4gJHtyZXBvcnQuZGF0YVNlZWRpbmdBbmRSZXNldC5zZWVkaW5nVGVzdHMubGVuZ3RofTwvcD5cbiAgICAgICAgICAgICAgICA8cCBjbGFzcz1cInN1Y2Nlc3NcIj48c3Ryb25nPlN1Y2Nlc3NmdWw6PC9zdHJvbmc+ICR7cmVwb3J0LmRhdGFTZWVkaW5nQW5kUmVzZXQuc2VlZGluZ1Rlc3RzLmZpbHRlcigodDogYW55KSA9PiB0LnN1Y2Nlc3MpLmxlbmd0aH08L3A+XG4gICAgICAgICAgICA8L2Rpdj5cbiAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJzdW1tYXJ5LWNhcmRcIj5cbiAgICAgICAgICAgICAgICA8aDM+UmVzZXQgVGVzdDwvaDM+XG4gICAgICAgICAgICAgICAgPHAgY2xhc3M9XCIke3JlcG9ydC5kYXRhU2VlZGluZ0FuZFJlc2V0LnJlc2V0VGVzdC5zdWNjZXNzID8gJ3N1Y2Nlc3MnIDogJ2Vycm9yJ31cIj5cbiAgICAgICAgICAgICAgICAgICAgPHN0cm9uZz5TdGF0dXM6PC9zdHJvbmc+ICR7cmVwb3J0LmRhdGFTZWVkaW5nQW5kUmVzZXQucmVzZXRUZXN0LnN1Y2Nlc3MgPyAn4pyFIFBBU1MnIDogJ+KdjCBGQUlMJ31cbiAgICAgICAgICAgICAgICA8L3A+XG4gICAgICAgICAgICAgICAgPHA+PHN0cm9uZz5SZWNvcmRzIFJlbWFpbmluZzo8L3N0cm9uZz4gJHtyZXBvcnQuZGF0YVNlZWRpbmdBbmRSZXNldC5yZXNldFRlc3QucmVjb3Jkc1JlbWFpbmluZ308L3A+XG4gICAgICAgICAgICA8L2Rpdj5cbiAgICAgICAgPC9kaXY+XG4gICAgPC9kaXY+XG48L2JvZHk+XG48L2h0bWw+YDtcbiAgfVxufVxuXG5leHBvcnQgeyBEYXRhSW50ZWdyaXR5VmFsaWRhdG9yIH07Il19