"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.APIValidator = void 0;
const axios_1 = __importDefault(require("axios"));
const ajv_1 = __importDefault(require("ajv"));
const ajv_formats_1 = __importDefault(require("ajv-formats"));
const logger_1 = require("../shared/logger");
const config_manager_1 = require("./config-manager");
const logger = (0, logger_1.createLogger)('api-validator');
class APIValidator {
    constructor(baseUrl) {
        this.baseUrl = baseUrl || `http://localhost:${config_manager_1.configManager.get('server.proxyPort', 3001)}`;
        this.ajv = new ajv_1.default({ allErrors: true, verbose: true });
        (0, ajv_formats_1.default)(this.ajv);
        this.defaultTimeout = 30000;
        this.defaultRetries = 1;
    }
    /**
     * Run all validation tests
     */
    async runAllTests() {
        const testSuites = this.getDefaultTestSuites();
        const allTests = [];
        for (const suite of testSuites) {
            allTests.push(...suite.tests);
        }
        return this.runTests(allTests, 'All API Tests');
    }
    /**
     * Run a specific test suite
     */
    async runTestSuite(suiteName) {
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
        }
        finally {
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
    async runTests(tests, suiteName) {
        const startTime = Date.now();
        const results = [];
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
        const report = {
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
    async validateEndpoint(test) {
        var _a;
        const startTime = Date.now();
        const timeout = test.timeout || this.defaultTimeout;
        const retries = test.retries || this.defaultRetries;
        let lastError;
        let response;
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
                response = await (0, axios_1.default)(config);
                actualStatus = (response === null || response === void 0 ? void 0 : response.status) || 0;
                lastError = undefined;
                break;
            }
            catch (error) {
                actualStatus = ((_a = error.response) === null || _a === void 0 ? void 0 : _a.status) || 0;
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
        let schemaValidation;
        if (test.expectedSchema && (response === null || response === void 0 ? void 0 : response.data) && passed) {
            schemaValidation = this.validateSchema(response.data, test.expectedSchema);
        }
        const result = {
            testName: test.name,
            endpoint: test.endpoint,
            method: test.method,
            passed: passed && (!schemaValidation || schemaValidation.passed),
            actualStatus,
            expectedStatus: test.expectedStatus,
            responseTime,
            error: lastError,
            schemaValidation,
            response: response === null || response === void 0 ? void 0 : response.data,
            timestamp: new Date().toISOString()
        };
        return result;
    }
    /**
     * Validate response against JSON schema
     */
    validateSchema(data, schema) {
        var _a;
        try {
            const validate = this.ajv.compile(schema);
            const valid = validate(data);
            if (valid) {
                return { passed: true };
            }
            else {
                const errors = ((_a = validate.errors) === null || _a === void 0 ? void 0 : _a.map(error => `${error.instancePath || 'root'}: ${error.message}`)) || ['Unknown schema validation error'];
                return { passed: false, errors };
            }
        }
        catch (error) {
            return {
                passed: false,
                errors: [`Schema validation error: ${error.message}`]
            };
        }
    }
    /**
     * Generate validation report summary
     */
    generateSummary(results) {
        const byEndpoint = {};
        const byMethod = {};
        let totalResponseTime = 0;
        let slowestEndpoint = null;
        let fastestEndpoint = null;
        for (const result of results) {
            // By endpoint
            if (!byEndpoint[result.endpoint]) {
                byEndpoint[result.endpoint] = { passed: 0, failed: 0 };
            }
            if (result.passed) {
                byEndpoint[result.endpoint].passed++;
            }
            else {
                byEndpoint[result.endpoint].failed++;
            }
            // By method
            if (!byMethod[result.method]) {
                byMethod[result.method] = { passed: 0, failed: 0 };
            }
            if (result.passed) {
                byMethod[result.method].passed++;
            }
            else {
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
    formatError(error) {
        if (axios_1.default.isAxiosError(error)) {
            if (error.code === 'ECONNREFUSED') {
                return 'Connection refused - API server may not be running';
            }
            else if (error.code === 'ETIMEDOUT') {
                return 'Request timeout';
            }
            else if (error.response) {
                return `HTTP ${error.response.status}: ${error.response.statusText}`;
            }
            else {
                return error.message;
            }
        }
        return error.message;
    }
    /**
     * Delay execution
     */
    delay(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }
    /**
     * Get default test suites for all normalized doctor APIs
     */
    getDefaultTestSuites() {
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
    getDoctorBasicInfoTestSuite() {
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
    getDoctorProfileTestSuite() {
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
    getConsultationServicesTestSuite() {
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
    getDoctorAvailabilityTestSuite() {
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
    getDoctorAggregationTestSuite() {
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
    generateReport(report, format = 'console') {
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
    generateHtmlReport(report) {
        var _a, _b, _c, _d;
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
            <p><strong>Fastest:</strong> ${(_a = report.summary.fastestEndpoint) === null || _a === void 0 ? void 0 : _a.endpoint} (${(_b = report.summary.fastestEndpoint) === null || _b === void 0 ? void 0 : _b.responseTime}ms)</p>
            <p><strong>Slowest:</strong> ${(_c = report.summary.slowestEndpoint) === null || _c === void 0 ? void 0 : _c.endpoint} (${(_d = report.summary.slowestEndpoint) === null || _d === void 0 ? void 0 : _d.responseTime}ms)</p>
        </div>
    </div>

    <h2>Test Results</h2>
    ${report.results.map(result => {
            var _a;
            return `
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
                        <ul>${((_a = result.schemaValidation.errors) === null || _a === void 0 ? void 0 : _a.map(error => `<li>${error}</li>`).join('')) || ''}</ul>
                    </div>
                ` : ''}
            </div>
        </div>
    `;
        }).join('')}
</body>
</html>`;
    }
    /**
     * Generate console report
     */
    generateConsoleReport(report) {
        var _a;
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
                (_a = result.schemaValidation.errors) === null || _a === void 0 ? void 0 : _a.forEach(error => {
                    output += `        - ${error}\n`;
                });
            }
            output += '\n';
        }
        output += '═══════════════════════════════════════════════════════════════\n';
        return output;
    }
}
exports.APIValidator = APIValidator;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiYXBpLXZhbGlkYXRvci5qcyIsInNvdXJjZVJvb3QiOiIiLCJzb3VyY2VzIjpbImFwaS12YWxpZGF0b3IudHMiXSwibmFtZXMiOltdLCJtYXBwaW5ncyI6Ijs7Ozs7O0FBQUEsa0RBQXlEO0FBQ3pELDhDQUEwQztBQUMxQyw4REFBcUM7QUFDckMsNkNBQWdEO0FBQ2hELHFEQUFpRDtBQUVqRCxNQUFNLE1BQU0sR0FBRyxJQUFBLHFCQUFZLEVBQUMsZUFBZSxDQUFDLENBQUM7QUF3RDdDLE1BQWEsWUFBWTtJQU12QixZQUFZLE9BQWdCO1FBQzFCLElBQUksQ0FBQyxPQUFPLEdBQUcsT0FBTyxJQUFJLG9CQUFvQiw4QkFBYSxDQUFDLEdBQUcsQ0FBQyxrQkFBa0IsRUFBRSxJQUFJLENBQUMsRUFBRSxDQUFDO1FBQzVGLElBQUksQ0FBQyxHQUFHLEdBQUcsSUFBSSxhQUFHLENBQUMsRUFBRSxTQUFTLEVBQUUsSUFBSSxFQUFFLE9BQU8sRUFBRSxJQUFJLEVBQUUsQ0FBQyxDQUFDO1FBQ3ZELElBQUEscUJBQVUsRUFBQyxJQUFJLENBQUMsR0FBRyxDQUFDLENBQUM7UUFDckIsSUFBSSxDQUFDLGNBQWMsR0FBRyxLQUFLLENBQUM7UUFDNUIsSUFBSSxDQUFDLGNBQWMsR0FBRyxDQUFDLENBQUM7SUFDMUIsQ0FBQztJQUVEOztPQUVHO0lBQ0gsS0FBSyxDQUFDLFdBQVc7UUFDZixNQUFNLFVBQVUsR0FBRyxJQUFJLENBQUMsb0JBQW9CLEVBQUUsQ0FBQztRQUMvQyxNQUFNLFFBQVEsR0FBcUIsRUFBRSxDQUFDO1FBRXRDLEtBQUssTUFBTSxLQUFLLElBQUksVUFBVSxFQUFFLENBQUM7WUFDL0IsUUFBUSxDQUFDLElBQUksQ0FBQyxHQUFHLEtBQUssQ0FBQyxLQUFLLENBQUMsQ0FBQztRQUNoQyxDQUFDO1FBRUQsT0FBTyxJQUFJLENBQUMsUUFBUSxDQUFDLFFBQVEsRUFBRSxlQUFlLENBQUMsQ0FBQztJQUNsRCxDQUFDO0lBRUQ7O09BRUc7SUFDSCxLQUFLLENBQUMsWUFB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SSxhQUFhLEtBQUssSUFBSSxDQUFDO2dCQUNuQyxDQUFDLENBQUMsQ0FBQztZQUNMLENBQUM7WUFFRCxNQUFNLElBQUksSUFBSSxDQUFDO1FBQ2pCLENBQUM7UUFFRCxNQUFNLElBQUksbUVBQW1FLENBQUM7UUFFOUUsT0FBTyxNQUFNLENBQUM7SUFDaEIsQ0FBQztDQUNGO0FBL3BCRCxvQ0ErcEJDIiwic291cmNlc0NvbnRlbnQiOlsiaW1wb3J0IGF4aW9zLCB7IEF4aW9zUmVzcG9uc2UsIEF4aW9zRXJyb3IgfSBmcm9tICdheGlvcyc7XG5pbXBvcnQgQWp2LCB7IEpTT05TY2hlbWFUeXBlIH0gZnJvbSAnYWp2JztcbmltcG9ydCBhZGRGb3JtYXRzIGZyb20gJ2Fqdi1mb3JtYXRzJztcbmltcG9ydCB7IGNyZWF0ZUxvZ2dlciB9IGZyb20gJy4uL3NoYXJlZC9sb2dnZXInO1xuaW1wb3J0IHsgY29uZmlnTWFuYWdlciB9IGZyb20gJy4vY29uZmlnLW1hbmFnZXInO1xuXG5jb25zdCBsb2dnZXIgPSBjcmVhdGVMb2dnZXIoJ2FwaS12YWxpZGF0b3InKTtcblxuZXhwb3J0IGludGVyZmFjZSBWYWxpZGF0aW9uVGVzdCB7XG4gIG5hbWU6IHN0cmluZztcbiAgZW5kcG9pbnQ6IHN0cmluZztcbiAgbWV0aG9kOiAnR0VUJyB8ICdQT1NUJyB8ICdQVVQnIHwgJ0RFTEVURSc7XG4gIHBheWxvYWQ/OiBhbnk7XG4gIHF1ZXJ5UGFyYW1zPzogUmVjb3JkPHN0cmluZywgc3RyaW5nPjtcbiAgaGVhZGVycz86IFJlY29yZDxzdHJpbmcsIHN0cmluZz47XG4gIGV4cGVjdGVkU3RhdHVzOiBudW1iZXI7XG4gIGV4cGVjdGVkU2NoZW1hPzogYW55O1xuICB0aW1lb3V0PzogbnVtYmVyO1xuICByZXRyaWVzPzogbnVtYmVyO1xufVxuXG5leHBvcnQgaW50ZXJmYWNlIFZhbGlkYXRpb25SZXN1bHQge1xuICB0ZXN0TmFtZTogc3RyaW5nO1xuICBlbmRwb2ludDogc3RyaW5nO1xuICBtZXRob2Q6IHN0cmluZztcbiAgcGFzc2VkOiBib29sZWFuO1xuICBhY3R1YWxTdGF0dXM6IG51bWJlcjtcbiAgZXhwZWN0ZWRTdGF0dXM6IG51bWJlcjtcbiAgcmVzcG9uc2VUaW1lOiBudW1iZXI7XG4gIGVycm9yPzogc3RyaW5nO1xuICBzY2hlbWFWYWxpZGF0aW9uPzoge1xuICAgIHBhc3NlZDogYm9vbGVhbjtcbiAgICBlcnJvcnM/OiBzdHJpbmdbXTtcbiAgfTtcbiAgcmVzcG9uc2U/OiBhbnk7XG4gIHRpbWVzdGFtcDogc3RyaW5nO1xufVxuXG5leHBvcnQgaW50ZXJmYWNlIFZhbGlkYXRpb25SZXBvcnQge1xuICB0b3RhbFRlc3RzOiBudW1iZXI7XG4gIHBhc3NlZDogbnVtYmVyO1xuICBmYWlsZWQ6IG51bWJlcjtcbiAgZHVyYXRpb246IG51bWJlcjtcbiAgcmVzdWx0czogVmFsaWRhdGlvblJlc3VsdFtdO1xuICBzdW1tYXJ5OiB7XG4gICAgYnlFbmRwb2ludDogUmVjb3JkPHN0cmluZywgeyBwYXNzZWQ6IG51bWJlcjsgZmFpbGVkOiBudW1iZXIgfT47XG4gICAgYnlNZXRob2Q6IFJlY29yZDxzdHJpbmcsIHsgcGFzc2VkOiBudW1iZXI7IGZhaWxlZDogbnVtYmVyIH0+O1xuICAgIGF2ZXJhZ2VSZXNwb25zZVRpbWU6IG51bWJlcjtcbiAgICBzbG93ZXN0RW5kcG9pbnQ6IHsgZW5kcG9pbnQ6IHN0cmluZzsgcmVzcG9uc2VUaW1lOiBudW1iZXIgfSB8IG51bGw7XG4gICAgZmFzdGVzdEVuZHBvaW50OiB7IGVuZHBvaW50OiBzdHJpbmc7IHJlc3BvbnNlVGltZTogbnVtYmVyIH0gfCBudWxsO1xuICB9O1xuICB0aW1lc3RhbXA6IHN0cmluZztcbn1cblxuZXhwb3J0IGludGVyZmFjZSBUZXN0U3VpdGUge1xuICBuYW1lOiBzdHJpbmc7XG4gIGRlc2NyaXB0aW9uOiBzdHJpbmc7XG4gIHRlc3RzOiBWYWxpZGF0aW9uVGVzdFtdO1xuICBzZXR1cD86ICgpID0+IFByb21pc2U8dm9pZD47XG4gIHRlYXJkb3duPzogKCkgPT4gUHJvbWlzZTx2b2lkPjtcbn1cblxuZXhwb3J0IGNsYXNzIEFQSVZhbGlkYXRvciB7XG4gIHByaXZhdGUgYmFzZVVybDogc3RyaW5nO1xuICBwcml2YXRlIGFqdjogQWp2O1xuICBwcml2YXRlIGRlZmF1bHRUaW1lb3V0OiBudW1iZXI7XG4gIHByaXZhdGUgZGVmYXVsdFJldHJpZXM6IG51bWJlcjtcblxuICBjb25zdHJ1Y3RvcihiYXNlVXJsPzogc3RyaW5nKSB7XG4gICAgdGhpcy5iYXNlVXJsID0gYmFzZVVybCB8fCBgaHR0cDovL2xvY2FsaG9zdDoke2NvbmZpZ01hbmFnZXIuZ2V0KCdzZXJ2ZXIucHJveHlQb3J0JywgMzAwMSl9YDtcbiAgICB0aGlzLmFqdiA9IG5ldyBBanYoeyBhbGxFcnJvcnM6IHRydWUsIHZlcmJvc2U6IHRydWUgfSk7XG4gICAgYWRkRm9ybWF0cyh0aGlzLmFqdik7XG4gICAgdGhpcy5kZWZhdWx0VGltZW91dCA9IDMwMDAwO1xuICAgIHRoaXMuZGVmYXVsdFJldHJpZXMgPSAxO1xuICB9XG5cbiAgLyoqXG4gICAqIFJ1biBhbGwgdmFsaWRhdGlvbiB0ZXN0c1xuICAgKi9cbiAgYXN5bmMgcnVuQWxsVGVzdHMoKTogUHJvbWlzZTxWYWxpZGF0aW9uUmVwb3J0PiB7XG4gICAgY29uc3QgdGVzdFN1aXRlcyA9IHRoaXMuZ2V0RGVmYXVsdFRlc3RTdWl0ZXMoKTtcbiAgICBjb25zdCBhbGxUZXN0czogVmFsaWRhdGlvblRlc3RbXSA9IFtdO1xuICAgIFxuICAgIGZvciAoY29uc3Qgc3VpdGUgb2YgdGVzdFN1aXRlcykge1xuICAgICAgYWxsVGVzdHMucHVzaCguLi5zdWl0ZS50ZXN0cyk7XG4gICAgfVxuXG4gICAgcmV0dXJuIHRoaXMucnVuVGVzdHMoYWxsVGVzdHMsICdBbGwgQVBJIFRlc3RzJyk7XG4gIH1cblxuICAvKipcbiAgICogUnVuIGEgc3BlY2lmaWMgdGVzdCBzdWl0ZVxuICAgKi9cbiAgYXN5bmMgcnVuVGVzdFN1aXRlKHN1aXRlTmFtZTogc3RyaW5nKTogUHJvbWlzZTxWYWxpZGF0aW9uUmVwb3J0PiB7XG4gICAgY29uc3QgdGVzdFN1aXRlcyA9IHRoaXMuZ2V0RGVmYXVsdFRlc3RTdWl0ZXMoKTtcbiAgICBjb25zdCBzdWl0ZSA9IHRlc3RTdWl0ZXMuZmluZChzID0+IHMubmFtZSA9PT0gc3VpdGVOYW1lKTtcbiAgICBcbiAgICBpZiAoIXN1aXRlKSB7XG4gICAgICB0aHJvdyBuZXcgRXJyb3IoYFRlc3Qgc3VpdGUgbm90IGZvdW5kOiAke3N1aXRlTmFtZX1gKTtcbiAgICB9XG5cbiAgICBsb2dnZXIuaW5mbygnUnVubmluZyB0ZXN0IHN1aXRlJywgeyBzdWl0ZU5hbWUsIHRlc3RDb3VudDogc3VpdGUudGVzdHMubGVuZ3RoIH0pO1xuXG4gICAgLy8gUnVuIHNldHVwIGlmIHByb3ZpZGVkXG4gICAgaWYgKHN1aXRlLnNldHVwKSB7XG4gICAgICBsb2dnZXIuaW5mbygnUnVubmluZyB0ZXN0IHN1aXRlIHNldHVwJywgeyBzdWl0ZU5hbWUgfSk7XG4gICAgICBhd2FpdCBzdWl0ZS5zZXR1cCgpO1xuICAgIH1cblxuICAgIHRyeSB7XG4gICAgICBjb25zdCByZXBvcnQgPSBhd2FpdCB0aGlzLnJ1blRlc3RzKHN1aXRlLnRlc3RzLCBzdWl0ZS5uYW1lKTtcbiAgICAgIHJldHVybiByZXBvcnQ7XG4gICAgfSBmaW5hbGx5IHtcbiAgICAgIC8vIFJ1biB0ZWFyZG93biBpZiBwcm92aWRlZFxuICAgICAgaWYgKHN1aXRlLnRlYXJkb3duKSB7XG4gICAgICAgIGxvZ2dlci5pbmZvKCdSdW5uaW5nIHRlc3Qgc3VpdGUgdGVhcmRvd24nLCB7IHN1aXRlTmFtZSB9KTtcbiAgICAgICAgYXdhaXQgc3VpdGUudGVhcmRvd24oKTtcbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogUnVuIGEgY29sbGVjdGlvbiBvZiB0ZXN0c1xuICAgKi9cbiAgYXN5bmMgcnVuVGVzdHModGVzdHM6IFZhbGlkYXRpb25UZXN0W10sIHN1aXRlTmFtZTogc3RyaW5nKTogUHJvbWlzZTxWYWxpZGF0aW9uUmVwb3J0PiB7XG4gICAgY29uc3Qgc3RhcnRUaW1lID0gRGF0ZS5ub3coKTtcbiAgICBjb25zdCByZXN1bHRzOiBWYWxpZGF0aW9uUmVzdWx0W10gPSBbXTtcbiAgICBcbiAgICBsb2dnZXIuaW5mbygnU3RhcnRpbmcgQVBJIHZhbGlkYXRpb24nLCB7IFxuICAgICAgc3VpdGVOYW1lLCBcbiAgICAgIHRlc3RDb3VudDogdGVzdHMubGVuZ3RoLFxuICAgICAgYmFzZVVybDogdGhpcy5iYXNlVXJsIFxuICAgIH0pO1xuXG4gICAgZm9yIChjb25zdCB0ZXN0IG9mIHRlc3RzKSB7XG4gICAgICBjb25zdCByZXN1bHQgPSBhd2FpdCB0aGlzLnZhbGlkYXRlRW5kcG9pbnQodGVzdCk7XG4gICAgICByZXN1bHRzLnB1c2gocmVzdWx0KTtcbiAgICAgIFxuICAgICAgbG9nZ2VyLmluZm8oJ1Rlc3QgY29tcGxldGVkJywge1xuICAgICAgICB0ZXN0TmFtZTogdGVzdC5uYW1lLFxuICAgICAgICBwYXNzZWQ6IHJlc3VsdC5wYXNzZWQsXG4gICAgICAgIHJlc3BvbnNlVGltZTogcmVzdWx0LnJlc3BvbnNlVGltZSxcbiAgICAgICAgc3RhdHVzOiByZXN1bHQuYWN0dWFsU3RhdHVzXG4gICAgICB9KTtcbiAgICB9XG5cbiAgICBjb25zdCBkdXJhdGlvbiA9IERhdGUubm93KCkgLSBzdGFydFRpbWU7XG4gICAgY29uc3QgcGFzc2VkID0gcmVzdWx0cy5maWx0ZXIociA9PiByLnBhc3NlZCkubGVuZ3RoO1xuICAgIGNvbnN0IGZhaWxlZCA9IHJlc3VsdHMubGVuZ3RoIC0gcGFzc2VkO1xuXG4gICAgY29uc3QgcmVwb3J0OiBWYWxpZGF0aW9uUmVwb3J0ID0ge1xuICAgICAgdG90YWxUZXN0czogcmVzdWx0cy5sZW5ndGgsXG4gICAgICBwYXNzZWQsXG4gICAgICBmYWlsZWQsXG4gICAgICBkdXJhdGlvbixcbiAgICAgIHJlc3VsdHMsXG4gICAgICBzdW1tYXJ5OiB0aGlzLmdlbmVyYXRlU3VtbWFyeShyZXN1bHRzKSxcbiAgICAgIHRpbWVzdGFtcDogbmV3IERhdGUoKS50b0lTT1N0cmluZygpXG4gICAgfTtcblxuICAgIGxvZ2dlci5pbmZvKCdBUEkgdmFsaWRhdGlvbiBjb21wbGV0ZWQnLCB7XG4gICAgICBzdWl0ZU5hbWUsXG4gICAgICB0b3RhbFRlc3RzOiByZXBvcnQudG90YWxUZXN0cyxcbiAgICAgIHBhc3NlZDogcmVwb3J0LnBhc3NlZCxcbiAgICAgIGZhaWxlZDogcmVwb3J0LmZhaWxlZCxcbiAgICAgIGR1cmF0aW9uOiBgJHtkdXJhdGlvbn1tc2AsXG4gICAgICBzdWNjZXNzUmF0ZTogYCR7KChwYXNzZWQgLyByZXN1bHRzLmxlbmd0aCkgKiAxMDApLnRvRml4ZWQoMSl9JWBcbiAgICB9KTtcblxuICAgIHJldHVybiByZXBvcnQ7XG4gIH1cblxuICAvKipcbiAgICogVmFsaWRhdGUgYSBzaW5nbGUgZW5kcG9pbnRcbiAgICovXG4gIGFzeW5jIHZhbGlkYXRlRW5kcG9pbnQodGVzdDogVmFsaWRhdGlvblRlc3QpOiBQcm9taXNlPFZhbGlkYXRpb25SZXN1bHQ+IHtcbiAgICBjb25zdCBzdGFydFRpbWUgPSBEYXRlLm5vdygpO1xuICAgIGNvbnN0IHRpbWVvdXQgPSB0ZXN0LnRpbWVvdXQgfHwgdGhpcy5kZWZhdWx0VGltZW91dDtcbiAgICBjb25zdCByZXRyaWVzID0gdGVzdC5yZXRyaWVzIHx8IHRoaXMuZGVmYXVsdFJldHJpZXM7XG4gICAgXG4gICAgbGV0IGxhc3RFcnJvcjogc3RyaW5nIHwgdW5kZWZpbmVkO1xuICAgIGxldCByZXNwb25zZTogQXhpb3NSZXNwb25zZSB8IHVuZGVmaW5lZDtcbiAgICBsZXQgYWN0dWFsU3RhdHVzID0gMDtcblxuICAgIGZvciAobGV0IGF0dGVtcHQgPSAwOyBhdHRlbXB0IDw9IHJldHJpZXM7IGF0dGVtcHQrKykge1xuICAgICAgdHJ5IHtcbiAgICAgICAgY29uc3QgdXJsID0gYCR7dGhpcy5iYXNlVXJsfSR7dGVzdC5lbmRwb2ludH1gO1xuICAgICAgICBjb25zdCBjb25maWcgPSB7XG4gICAgICAgICAgbWV0aG9kOiB0ZXN0Lm1ldGhvZCxcbiAgICAgICAgICB1cmwsXG4gICAgICAgICAgdGltZW91dCxcbiAgICAgICAgICBoZWFkZXJzOiB7XG4gICAgICAgICAgICAnQ29udGVudC1UeXBlJzogJ2FwcGxpY2F0aW9uL2pzb24nLFxuICAgICAgICAgICAgJ1gtUmVxdWVzdC1JRCc6IGB2YWxpZGF0aW9uLSR7RGF0ZS5ub3coKX0tJHtNYXRoLnJhbmRvbSgpLnRvU3RyaW5nKDM2KS5zdWJzdHIoMiwgOSl9YCxcbiAgICAgICAgICAgIC4uLnRlc3QuaGVhZGVyc1xuICAgICAgICAgIH0sXG4gICAgICAgICAgcGFyYW1zOiB0ZXN0LnF1ZXJ5UGFyYW1zLFxuICAgICAgICAgIGRhdGE6IHRlc3QucGF5bG9hZCxcbiAgICAgICAgICB2YWxpZGF0ZVN0YXR1czogKCkgPT4gdHJ1ZSAvLyBEb24ndCB0aHJvdyBvbiBhbnkgc3RhdHVzIGNvZGVcbiAgICAgICAgfTtcblxuICAgICAgICByZXNwb25zZSA9IGF3YWl0IGF4aW9zKGNvbmZpZyk7XG4gICAgICAgIGFjdHVhbFN0YXR1cyA9IHJlc3BvbnNlPy5zdGF0dXMgfHwgMDtcbiAgICAgICAgbGFzdEVycm9yID0gdW5kZWZpbmVkO1xuICAgICAgICBicmVhaztcblxuICAgICAgfSBjYXRjaCAoZXJyb3I6IGFueSkge1xuICAgICAgICBhY3R1YWxTdGF0dXMgPSBlcnJvci5yZXNwb25zZT8uc3RhdHVzIHx8IDA7XG4gICAgICAgIGxhc3RFcnJvciA9IHRoaXMuZm9ybWF0RXJyb3IoZXJyb3IpO1xuICAgICAgICBcbiAgICAgICAgaWYgKGF0dGVtcHQgPCByZXRyaWVzKSB7XG4gICAgICAgICAgbG9nZ2VyLndhcm4oJ1Rlc3QgYXR0ZW1wdCBmYWlsZWQsIHJldHJ5aW5nJywge1xuICAgICAgICAgICAgdGVzdE5hbWU6IHRlc3QubmFtZSxcbiAgICAgICAgICAgIGF0dGVtcHQ6IGF0dGVtcHQgKyAxLFxuICAgICAgICAgICAgZXJyb3I6IGxhc3RFcnJvclxuICAgICAgICAgIH0pO1xuICAgICAgICAgIGF3YWl0IHRoaXMuZGVsYXkoMTAwMCAqIChhdHRlbXB0ICsgMSkpOyAvLyBFeHBvbmVudGlhbCBiYWNrb2ZmXG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9XG5cbiAgICBjb25zdCByZXNwb25zZVRpbWUgPSBEYXRlLm5vdygpIC0gc3RhcnRUaW1lO1xuICAgIGNvbnN0IHBhc3NlZCA9IGFjdHVhbFN0YXR1cyA9PT0gdGVzdC5leHBlY3RlZFN0YXR1cyAmJiAhbGFzdEVycm9yO1xuXG4gICAgLy8gU2NoZW1hIHZhbGlkYXRpb24gaWYgcHJvdmlkZWRcbiAgICBsZXQgc2NoZW1hVmFsaWRhdGlvbjogeyBwYXNzZWQ6IGJvb2xlYW47IGVycm9ycz86IHN0cmluZ1tdIH0gfCB1bmRlZmluZWQ7XG4gICAgaWYgKHRlc3QuZXhwZWN0ZWRTY2hlbWEgJiYgcmVzcG9uc2U/LmRhdGEgJiYgcGFzc2VkKSB7XG4gICAgICBzY2hlbWFWYWxpZGF0aW9uID0gdGhpcy52YWxpZGF0ZVNjaGVtYShyZXNwb25zZS5kYXRhLCB0ZXN0LmV4cGVjdGVkU2NoZW1hKTtcbiAgICB9XG5cbiAgICBjb25zdCByZXN1bHQ6IFZhbGlkYXRpb25SZXN1bHQgPSB7XG4gICAgICB0ZXN0TmFtZTogdGVzdC5uYW1lLFxuICAgICAgZW5kcG9pbnQ6IHRlc3QuZW5kcG9pbnQsXG4gICAgICBtZXRob2Q6IHRlc3QubWV0aG9kLFxuICAgICAgcGFzc2VkOiBwYXNzZWQgJiYgKCFzY2hlbWFWYWxpZGF0aW9uIHx8IHNjaGVtYVZhbGlkYXRpb24ucGFzc2VkKSxcbiAgICAgIGFjdHVhbFN0YXR1cyxcbiAgICAgIGV4cGVjdGVkU3RhdHVzOiB0ZXN0LmV4cGVjdGVkU3RhdHVzLFxuICAgICAgcmVzcG9uc2VUaW1lLFxuICAgICAgZXJyb3I6IGxhc3RFcnJvcixcbiAgICAgIHNjaGVtYVZhbGlkYXRpb24sXG4gICAgICByZXNwb25zZTogcmVzcG9uc2U/LmRhdGEsXG4gICAgICB0aW1lc3RhbXA6IG5ldyBEYXRlKCkudG9JU09TdHJpbmcoKVxuICAgIH07XG5cbiAgICByZXR1cm4gcmVzdWx0O1xuICB9XG5cbiAgLyoqXG4gICAqIFZhbGlkYXRlIHJlc3BvbnNlIGFnYWluc3QgSlNPTiBzY2hlbWFcbiAgICovXG4gIHByaXZhdGUgdmFsaWRhdGVTY2hlbWEoZGF0YTogYW55LCBzY2hlbWE6IGFueSk6IHsgcGFzc2VkOiBib29sZWFuOyBlcnJvcnM/OiBzdHJpbmdbXSB9IHtcbiAgICB0cnkge1xuICAgICAgY29uc3QgdmFsaWRhdGUgPSB0aGlzLmFqdi5jb21waWxlKHNjaGVtYSk7XG4gICAgICBjb25zdCB2YWxpZCA9IHZhbGlkYXRlKGRhdGEpO1xuICAgICAgXG4gICAgICBpZiAodmFsaWQpIHtcbiAgICAgICAgcmV0dXJuIHsgcGFzc2VkOiB0cnVlIH07XG4gICAgICB9IGVsc2Uge1xuICAgICAgICBjb25zdCBlcnJvcnMgPSB2YWxpZGF0ZS5lcnJvcnM/Lm1hcChlcnJvciA9PiBcbiAgICAgICAgICBgJHtlcnJvci5pbnN0YW5jZVBhdGggfHwgJ3Jvb3QnfTogJHtlcnJvci5tZXNzYWdlfWBcbiAgICAgICAgKSB8fCBbJ1Vua25vd24gc2NoZW1hIHZhbGlkYXRpb24gZXJyb3InXTtcbiAgICAgICAgXG4gICAgICAgIHJldHVybiB7IHBhc3NlZDogZmFsc2UsIGVycm9ycyB9O1xuICAgICAgfVxuICAgIH0gY2F0Y2ggKGVycm9yOiBhbnkpIHtcbiAgICAgIHJldHVybiB7IFxuICAgICAgICBwYXNzZWQ6IGZhbHNlLCBcbiAgICAgICAgZXJyb3JzOiBbYFNjaGVtYSB2YWxpZGF0aW9uIGVycm9yOiAke2Vycm9yLm1lc3NhZ2V9YF0gXG4gICAgICB9O1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBHZW5lcmF0ZSB2YWxpZGF0aW9uIHJlcG9ydCBzdW1tYXJ5XG4gICAqL1xuICBwcml2YXRlIGdlbmVyYXRlU3VtbWFyeShyZXN1bHRzOiBWYWxpZGF0aW9uUmVzdWx0W10pIHtcbiAgICBjb25zdCBieUVuZHBvaW50OiBSZWNvcmQ8c3RyaW5nLCB7IHBhc3NlZDogbnVtYmVyOyBmYWlsZWQ6IG51bWJlciB9PiA9IHt9O1xuICAgIGNvbnN0IGJ5TWV0aG9kOiBSZWNvcmQ8c3RyaW5nLCB7IHBhc3NlZDogbnVtYmVyOyBmYWlsZWQ6IG51bWJlciB9PiA9IHt9O1xuICAgIGxldCB0b3RhbFJlc3BvbnNlVGltZSA9IDA7XG4gICAgbGV0IHNsb3dlc3RFbmRwb2ludDogeyBlbmRwb2ludDogc3RyaW5nOyByZXNwb25zZVRpbWU6IG51bWJlciB9IHwgbnVsbCA9IG51bGw7XG4gICAgbGV0IGZhc3Rlc3RFbmRwb2ludDogeyBlbmRwb2ludDogc3RyaW5nOyByZXNwb25zZVRpbWU6IG51bWJlciB9IHwgbnVsbCA9IG51bGw7XG5cbiAgICBmb3IgKGNvbnN0IHJlc3VsdCBvZiByZXN1bHRzKSB7XG4gICAgICAvLyBCeSBlbmRwb2ludFxuICAgICAgaWYgKCFieUVuZHBvaW50W3Jlc3VsdC5lbmRwb2ludF0pIHtcbiAgICAgICAgYnlFbmRwb2ludFtyZXN1bHQuZW5kcG9pbnRdID0geyBwYXNzZWQ6IDAsIGZhaWxlZDogMCB9O1xuICAgICAgfVxuICAgICAgaWYgKHJlc3VsdC5wYXNzZWQpIHtcbiAgICAgICAgYnlFbmRwb2ludFtyZXN1bHQuZW5kcG9pbnRdLnBhc3NlZCsrO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgYnlFbmRwb2ludFtyZXN1bHQuZW5kcG9pbnRdLmZhaWxlZCsrO1xuICAgICAgfVxuXG4gICAgICAvLyBCeSBtZXRob2RcbiAgICAgIGlmICghYnlNZXRob2RbcmVzdWx0Lm1ldGhvZF0pIHtcbiAgICAgICAgYnlNZXRob2RbcmVzdWx0Lm1ldGhvZF0gPSB7IHBhc3NlZDogMCwgZmFpbGVkOiAwIH07XG4gICAgICB9XG4gICAgICBpZiAocmVzdWx0LnBhc3NlZCkge1xuICAgICAgICBieU1ldGhvZFtyZXN1bHQubWV0aG9kXS5wYXNzZWQrKztcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIGJ5TWV0aG9kW3Jlc3VsdC5tZXRob2RdLmZhaWxlZCsrO1xuICAgICAgfVxuXG4gICAgICAvLyBSZXNwb25zZSB0aW1lc1xuICAgICAgdG90YWxSZXNwb25zZVRpbWUgKz0gcmVzdWx0LnJlc3BvbnNlVGltZTtcbiAgICAgIFxuICAgICAgaWYgKCFzbG93ZXN0RW5kcG9pbnQgfHwgcmVzdWx0LnJlc3BvbnNlVGltZSA+IHNsb3dlc3RFbmRwb2ludC5yZXNwb25zZVRpbWUpIHtcbiAgICAgICAgc2xvd2VzdEVuZHBvaW50ID0geyBlbmRwb2ludDogcmVzdWx0LmVuZHBvaW50LCByZXNwb25zZVRpbWU6IHJlc3VsdC5yZXNwb25zZVRpbWUgfTtcbiAgICAgIH1cbiAgICAgIFxuICAgICAgaWYgKCFmYXN0ZXN0RW5kcG9pbnQgfHwgcmVzdWx0LnJlc3BvbnNlVGltZSA8IGZhc3Rlc3RFbmRwb2ludC5yZXNwb25zZVRpbWUpIHtcbiAgICAgICAgZmFzdGVzdEVuZHBvaW50ID0geyBlbmRwb2ludDogcmVzdWx0LmVuZHBvaW50LCByZXNwb25zZVRpbWU6IHJlc3VsdC5yZXNwb25zZVRpbWUgfTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICByZXR1cm4ge1xuICAgICAgYnlFbmRwb2ludCxcbiAgICAgIGJ5TWV0aG9kLFxuICAgICAgYXZlcmFnZVJlc3BvbnNlVGltZTogcmVzdWx0cy5sZW5ndGggPiAwID8gdG90YWxSZXNwb25zZVRpbWUgLyByZXN1bHRzLmxlbmd0aCA6IDAsXG4gICAgICBzbG93ZXN0RW5kcG9pbnQsXG4gICAgICBmYXN0ZXN0RW5kcG9pbnRcbiAgICB9O1xuICB9XG5cbiAgLyoqXG4gICAqIEZvcm1hdCBlcnJvciBtZXNzYWdlXG4gICAqL1xuICBwcml2YXRlIGZvcm1hdEVycm9yKGVycm9yOiBBeGlvc0Vycm9yIHwgRXJyb3IpOiBzdHJpbmcge1xuICAgIGlmIChheGlvcy5pc0F4aW9zRXJyb3IoZXJyb3IpKSB7XG4gICAgICBpZiAoZXJyb3IuY29kZSA9PT0gJ0VDT05OUkVGVVNFRCcpIHtcbiAgICAgICAgcmV0dXJuICdDb25uZWN0aW9uIHJlZnVzZWQgLSBBUEkgc2VydmVyIG1heSBub3QgYmUgcnVubmluZyc7XG4gICAgICB9IGVsc2UgaWYgKGVycm9yLmNvZGUgPT09ICdFVElNRURPVVQnKSB7XG4gICAgICAgIHJldHVybiAnUmVxdWVzdCB0aW1lb3V0JztcbiAgICAgIH0gZWxzZSBpZiAoZXJyb3IucmVzcG9uc2UpIHtcbiAgICAgICAgcmV0dXJuIGBIVFRQICR7ZXJyb3IucmVzcG9uc2Uuc3RhdHVzfTogJHtlcnJvci5yZXNwb25zZS5zdGF0dXNUZXh0fWA7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICByZXR1cm4gZXJyb3IubWVzc2FnZTtcbiAgICAgIH1cbiAgICB9XG4gICAgcmV0dXJuIGVycm9yLm1lc3NhZ2U7XG4gIH1cblxuICAvKipcbiAgICogRGVsYXkgZXhlY3V0aW9uXG4gICAqL1xuICBwcml2YXRlIGRlbGF5KG1zOiBudW1iZXIpOiBQcm9taXNlPHZvaWQ+IHtcbiAgICByZXR1cm4gbmV3IFByb21pc2UocmVzb2x2ZSA9PiBzZXRUaW1lb3V0KHJlc29sdmUsIG1zKSk7XG4gIH1cblxuICAvKipcbiAgICogR2V0IGRlZmF1bHQgdGVzdCBzdWl0ZXMgZm9yIGFsbCBub3JtYWxpemVkIGRvY3RvciBBUElzXG4gICAqL1xuICBwcml2YXRlIGdldERlZmF1bHRUZXN0U3VpdGVzKCk6IFRlc3RTdWl0ZVtdIHtcbiAgICByZXR1cm4gW1xuICAgICAgdGhpcy5nZXREb2N0b3JCYXNpY0luZm9UZXN0U3VpdGUoKSxcbiAgICAgIHRoaXMuZ2V0RG9jdG9yUHJvZmlsZVRlc3RTdWl0ZSgpLFxuICAgICAgdGhpcy5nZXRDb25zdWx0YXRpb25TZXJ2aWNlc1Rlc3RTdWl0ZSgpLFxuICAgICAgdGhpcy5nZXREb2N0b3JBdmFpbGFiaWxpdHlUZXN0U3VpdGUoKSxcbiAgICAgIHRoaXMuZ2V0RG9jdG9yQWdncmVnYXRpb25UZXN0U3VpdGUoKVxuICAgIF07XG4gIH1cblxuICAvKipcbiAgICogRG9jdG9yIEJhc2ljIEluZm8gdGVzdCBzdWl0ZVxuICAgKi9cbiAgcHJpdmF0ZSBnZXREb2N0b3JCYXNpY0luZm9UZXN0U3VpdGUoKTogVGVzdFN1aXRlIHtcbiAgICByZXR1cm4ge1xuICAgICAgbmFtZTogJ0RvY3RvciBCYXNpYyBJbmZvIEFQSScsXG4gICAgICBkZXNjcmlwdGlvbjogJ1Rlc3RzIGZvciBkb2N0b3IgYmFzaWMgaW5mb3JtYXRpb24gZW5kcG9pbnRzJyxcbiAgICAgIHRlc3RzOiBbXG4gICAgICAgIHtcbiAgICAgICAgICBuYW1lOiAnR2V0IGFsbCBkb2N0b3JzIGJhc2ljIGluZm8nLFxuICAgICAgICAgIGVuZHBvaW50OiAnL2RvY3RvcnMvYmFzaWMnLFxuICAgICAgICAgIG1ldGhvZDogJ0dFVCcsXG4gICAgICAgICAgZXhwZWN0ZWRTdGF0dXM6IDIwMCxcbiAgICAgICAgICBleHBlY3RlZFNjaGVtYToge1xuICAgICAgICAgICAgdHlwZTogJ29iamVjdCcsXG4gICAgICAgICAgICBwcm9wZXJ0aWVzOiB7XG4gICAgICAgICAgICAgIGl0ZW1zOiB7XG4gICAgICAgICAgICAgICAgdHlwZTogJ2FycmF5JyxcbiAgICAgICAgICAgICAgICBpdGVtczoge1xuICAgICAgICAgICAgICAgICAgdHlwZTogJ29iamVjdCcsXG4gICAgICAgICAgICAgICAgICBwcm9wZXJ0aWVzOiB7XG4gICAgICAgICAgICAgICAgICAgIGRvY3RvcklkOiB7IHR5cGU6ICdzdHJpbmcnIH0sXG4gICAgICAgICAgICAgICAgICAgIG5hbWU6IHsgdHlwZTogJ3N0cmluZycgfSxcbiAgICAgICAgICAgICAgICAgICAgdGl0bGU6IHsgdHlwZTogJ3N0cmluZycgfSxcbiAgICAgICAgICAgICAgICAgICAgbG9jYXRpb246IHsgdHlwZTogJ3N0cmluZycgfSxcbiAgICAgICAgICAgICAgICAgICAgcmF0aW5nOiB7IHR5cGU6ICdudW1iZXInIH0sXG4gICAgICAgICAgICAgICAgICAgIHllYXJzRXhwZXJpZW5jZTogeyB0eXBlOiAnbnVtYmVyJyB9LFxuICAgICAgICAgICAgICAgICAgICBpbWFnZVBhdGg6IHsgdHlwZTogJ3N0cmluZycgfSxcbiAgICAgICAgICAgICAgICAgICAgaXNBY3RpdmU6IHsgdHlwZTogJ2Jvb2xlYW4nIH0sXG4gICAgICAgICAgICAgICAgICAgIGNyZWF0ZWRBdDogeyB0eXBlOiAnc3RyaW5nJyB9XG4gICAgICAgICAgICAgICAgICB9LFxuICAgICAgICAgICAgICAgICAgcmVxdWlyZWQ6IFsnZG9jdG9ySWQnLCAnbmFtZScsICd0aXRsZScsICdsb2NhdGlvbicsICdyYXRpbmcnLCAneWVhcnNFeHBlcmllbmNlJywgJ2ltYWdlUGF0aCcsICdpc0FjdGl2ZScsICdjcmVhdGVkQXQnXVxuICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgfSxcbiAgICAgICAgICAgICAgY291bnQ6IHsgdHlwZTogJ251bWJlcicgfVxuICAgICAgICAgICAgfSxcbiAgICAgICAgICAgIHJlcXVpcmVkOiBbJ2l0ZW1zJywgJ2NvdW50J11cbiAgICAgICAgICB9XG4gICAgICAgIH0sXG4gICAgICAgIHtcbiAgICAgICAgICBuYW1lOiAnQ3JlYXRlIGRvY3RvciBiYXNpYyBpbmZvJyxcbiAgICAgICAgICBlbmRwb2ludDogJy9kb2N0b3JzL2Jhc2ljJyxcbiAgICAgICAgICBtZXRob2Q6ICdQT1NUJyxcbiAgICAgICAgICBwYXlsb2FkOiB7XG4gICAgICAgICAgICBuYW1lOiAnRHIuIFRlc3QgRG9jdG9yJyxcbiAgICAgICAgICAgIHRpdGxlOiAnVGVzdCBTcGVjaWFsaXN0JyxcbiAgICAgICAgICAgIGxvY2F0aW9uOiAnVGVzdCBDaXR5LCBUUycsXG4gICAgICAgICAgICByYXRpbmc6IDQuNSxcbiAgICAgICAgICAgIHllYXJzRXhwZXJpZW5jZTogMTAsXG4gICAgICAgICAgICBpbWFnZVBhdGg6ICdwdWJsaWMvaW1hZ2VzL3Rlc3QtZG9jdG9yLnBuZydcbiAgICAgICAgICB9LFxuICAgICAgICAgIGV4cGVjdGVkU3RhdHVzOiAyMDEsXG4gICAgICAgICAgZXhwZWN0ZWRTY2hlbWE6IHtcbiAgICAgICAgICAgIHR5cGU6ICdvYmplY3QnLFxuICAgICAgICAgICAgcHJvcGVydGllczoge1xuICAgICAgICAgICAgICBkb2N0b3JJZDogeyB0eXBlOiAnc3RyaW5nJyB9LFxuICAgICAgICAgICAgICBtZXNzYWdlOiB7IHR5cGU6ICdzdHJpbmcnIH0sXG4gICAgICAgICAgICAgIGRhdGE6IHtcbiAgICAgICAgICAgICAgICB0eXBlOiAnb2JqZWN0JyxcbiAgICAgICAgICAgICAgICBwcm9wZXJ0aWVzOiB7XG4gICAgICAgICAgICAgICAgICBkb2N0b3JJZDogeyB0eXBlOiAnc3RyaW5nJyB9LFxuICAgICAgICAgICAgICAgICAgbmFtZTogeyB0eXBlOiAnc3RyaW5nJyB9LFxuICAgICAgICAgICAgICAgICAgdGl0bGU6IHsgdHlwZTogJ3N0cmluZycgfSxcbiAgICAgICAgICAgICAgICAgIGxvY2F0aW9uOiB7IHR5cGU6ICdzdHJpbmcnIH0sXG4gICAgICAgICAgICAgICAgICByYXRpbmc6IHsgdHlwZTogJ251bWJlcicgfSxcbiAgICAgICAgICAgICAgICAgIHllYXJzRXhwZXJpZW5jZTogeyB0eXBlOiAnbnVtYmVyJyB9LFxuICAgICAgICAgICAgICAgICAgaW1hZ2VQYXRoOiB7IHR5cGU6ICdzdHJpbmcnIH0sXG4gICAgICAgICAgICAgICAgICBpc0FjdGl2ZTogeyB0eXBlOiAnYm9vbGVhbicgfSxcbiAgICAgICAgICAgICAgICAgIGNyZWF0ZWRBdDogeyB0eXBlOiAnc3RyaW5nJyB9XG4gICAgICAgICAgICAgICAgfSxcbiAgICAgICAgICAgICAgICByZXF1aXJlZDogWydkb2N0b3JJZCcsICduYW1lJywgJ3RpdGxlJywgJ2xvY2F0aW9uJywgJ3JhdGluZycsICd5ZWFyc0V4cGVyaWVuY2UnLCAnaW1hZ2VQYXRoJywgJ2lzQWN0aXZlJywgJ2NyZWF0ZWRBdCddXG4gICAgICAgICAgICAgIH1cbiAgICAgICAgICAgIH0sXG4gICAgICAgICAgICByZXF1aXJlZDogWydkb2N0b3JJZCcsICdtZXNzYWdlJywgJ2RhdGEnXVxuICAgICAgICAgIH1cbiAgICAgICAgfSxcbiAgICAgICAge1xuICAgICAgICAgIG5hbWU6ICdDcmVhdGUgZG9jdG9yIHdpdGggaW52YWxpZCBkYXRhJyxcbiAgICAgICAgICBlbmRwb2ludDogJy9kb2N0b3JzL2Jhc2ljJyxcbiAgICAgICAgICBtZXRob2Q6ICdQT1NUJyxcbiAgICAgICAgICBwYXlsb2FkOiB7XG4gICAgICAgICAgICBuYW1lOiAnJyxcbiAgICAgICAgICAgIHRpdGxlOiAnVGVzdCBTcGVjaWFsaXN0J1xuICAgICAgICAgICAgLy8gTWlzc2luZyByZXF1aXJlZCBmaWVsZHNcbiAgICAgICAgICB9LFxuICAgICAgICAgIGV4cGVjdGVkU3RhdHVzOiA0MDBcbiAgICAgICAgfSxcbiAgICAgICAge1xuICAgICAgICAgIG5hbWU6ICdHZXQgbm9uLWV4aXN0ZW50IGRvY3RvcicsXG4gICAgICAgICAgZW5kcG9pbnQ6ICcvZG9jdG9ycy9iYXNpYy9ub24tZXhpc3RlbnQtaWQnLFxuICAgICAgICAgIG1ldGhvZDogJ0dFVCcsXG4gICAgICAgICAgZXhwZWN0ZWRTdGF0dXM6IDQwNFxuICAgICAgICB9XG4gICAgICBdXG4gICAgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBEb2N0b3IgUHJvZmlsZSB0ZXN0IHN1aXRlXG4gICAqL1xuICBwcml2YXRlIGdldERvY3RvclByb2ZpbGVUZXN0U3VpdGUoKTogVGVzdFN1aXRlIHtcbiAgICByZXR1cm4ge1xuICAgICAgbmFtZTogJ0RvY3RvciBQcm9maWxlIEFQSScsXG4gICAgICBkZXNjcmlwdGlvbjogJ1Rlc3RzIGZvciBkb2N0b3IgcHJvZmlsZSBlbmRwb2ludHMnLFxuICAgICAgdGVzdHM6IFtcbiAgICAgICAge1xuICAgICAgICAgIG5hbWU6ICdDcmVhdGUgZG9jdG9yIHByb2ZpbGUgd2l0aCBpbnZhbGlkIGRvY3RvciBJRCcsXG4gICAgICAgICAgZW5kcG9pbnQ6ICcvZG9jdG9ycy9wcm9maWxlJyxcbiAgICAgICAgICBtZXRob2Q6ICdQT1NUJyxcbiAgICAgICAgICBwYXlsb2FkOiB7XG4gICAgICAgICAgICBkb2N0b3JJZDogJ25vbi1leGlzdGVudC1kb2N0b3InLFxuICAgICAgICAgICAgZWR1Y2F0aW9uYWxRdWFsaWZpY2F0aW9uOiAnTUQsIFBoRCcsXG4gICAgICAgICAgICBzcGVjaWFsdGllczogWydDYXJkaW9sb2d5J10sXG4gICAgICAgICAgICBiaW86ICdUZXN0IGJpbycsXG4gICAgICAgICAgICBwcm9maWxlSW1hZ2VQYXRoOiAncHVibGljL2ltYWdlcy90ZXN0LXByb2ZpbGUucG5nJ1xuICAgICAgICAgIH0sXG4gICAgICAgICAgZXhwZWN0ZWRTdGF0dXM6IDQwNFxuICAgICAgICB9LFxuICAgICAgICB7XG4gICAgICAgICAgbmFtZTogJ0dldCBub24tZXhpc3RlbnQgZG9jdG9yIHByb2ZpbGUnLFxuICAgICAgICAgIGVuZHBvaW50OiAnL2RvY3RvcnMvcHJvZmlsZS9ub24tZXhpc3RlbnQtaWQnLFxuICAgICAgICAgIG1ldGhvZDogJ0dFVCcsXG4gICAgICAgICAgZXhwZWN0ZWRTdGF0dXM6IDQwNFxuICAgICAgICB9XG4gICAgICBdXG4gICAgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDb25zdWx0YXRpb24gU2VydmljZXMgdGVzdCBzdWl0ZVxuICAgKi9cbiAgcHJpdmF0ZSBnZXRDb25zdWx0YXRpb25TZXJ2aWNlc1Rlc3RTdWl0ZSgpOiBUZXN0U3VpdGUge1xuICAgIHJldHVybiB7XG4gICAgICBuYW1lOiAnQ29uc3VsdGF0aW9uIFNlcnZpY2VzIEFQSScsXG4gICAgICBkZXNjcmlwdGlvbjogJ1Rlc3RzIGZvciBjb25zdWx0YXRpb24gc2VydmljZXMgZW5kcG9pbnRzJyxcbiAgICAgIHRlc3RzOiBbXG4gICAgICAgIHtcbiAgICAgICAgICBuYW1lOiAnQ3JlYXRlIGNvbnN1bHRhdGlvbiBzZXJ2aWNlIHdpdGggaW52YWxpZCBkb2N0b3IgSUQnLFxuICAgICAgICAgIGVuZHBvaW50OiAnL2RvY3RvcnMvc2VydmljZXMnLFxuICAgICAgICAgIG1ldGhvZDogJ1BPU1QnLFxuICAgICAgICAgIHBheWxvYWQ6IHtcbiAgICAgICAgICAgIGRvY3RvcklkOiAnbm9uLWV4aXN0ZW50LWRvY3RvcicsXG4gICAgICAgICAgICB0eXBlOiAndmlkZW8nLFxuICAgICAgICAgICAgcHJpY2VQZXJIb3VyOiAxMjAwMCxcbiAgICAgICAgICAgIGljb25QYXRoOiAncHVibGljL2ltYWdlcy92aWRlb2NhbS5zdmcnLFxuICAgICAgICAgICAgZGlzcGxheU5hbWU6ICdWaWRlbyBDb25zdWx0YXRpb24nXG4gICAgICAgICAgfSxcbiAgICAgICAgICBleHBlY3RlZFN0YXR1czogNDA0XG4gICAgICAgIH0sXG4gICAgICAgIHtcbiAgICAgICAgICBuYW1lOiAnR2V0IHNlcnZpY2VzIGZvciBub24tZXhpc3RlbnQgZG9jdG9yJyxcbiAgICAgICAgICBlbmRwb2ludDogJy9kb2N0b3JzL3NlcnZpY2VzL25vbi1leGlzdGVudC1kb2N0b3InLFxuICAgICAgICAgIG1ldGhvZDogJ0dFVCcsXG4gICAgICAgICAgZXhwZWN0ZWRTdGF0dXM6IDIwMCxcbiAgICAgICAgICBleHBlY3RlZFNjaGVtYToge1xuICAgICAgICAgICAgdHlwZTogJ29iamVjdCcsXG4gICAgICAgICAgICBwcm9wZXJ0aWVzOiB7XG4gICAgICAgICAgICAgIGRvY3RvcklkOiB7IHR5cGU6ICdzdHJpbmcnIH0sXG4gICAgICAgICAgICAgIHNlcnZpY2VzOiB7IHR5cGU6ICdhcnJheScgfSxcbiAgICAgICAgICAgICAgY291bnQ6IHsgdHlwZTogJ251bWJlcicgfVxuICAgICAgICAgICAgfSxcbiAgICAgICAgICAgIHJlcXVpcmVkOiBbJ2RvY3RvcklkJywgJ3NlcnZpY2VzJywgJ2NvdW50J11cbiAgICAgICAgICB9XG4gICAgICAgIH1cbiAgICAgIF1cbiAgICB9O1xuICB9XG5cbiAgLyoqXG4gICAqIERvY3RvciBBdmFpbGFiaWxpdHkgdGVzdCBzdWl0ZVxuICAgKi9cbiAgcHJpdmF0ZSBnZXREb2N0b3JBdmFpbGFiaWxpdHlUZXN0U3VpdGUoKTogVGVzdFN1aXRlIHtcbiAgICByZXR1cm4ge1xuICAgICAgbmFtZTogJ0RvY3RvciBBdmFpbGFiaWxpdHkgQVBJJyxcbiAgICAgIGRlc2NyaXB0aW9uOiAnVGVzdHMgZm9yIGRvY3RvciBhdmFpbGFiaWxpdHkgZW5kcG9pbnRzJyxcbiAgICAgIHRlc3RzOiBbXG4gICAgICAgIHtcbiAgICAgICAgICBuYW1lOiAnQ3JlYXRlIGF2YWlsYWJpbGl0eSB3aXRoIGludmFsaWQgZG9jdG9yIElEJyxcbiAgICAgICAgICBlbmRwb2ludDogJy9kb2N0b3JzL2F2YWlsYWJpbGl0eScsXG4gICAgICAgICAgbWV0aG9kOiAnUE9TVCcsXG4gICAgICAgICAgcGF5bG9hZDoge1xuICAgICAgICAgICAgZG9jdG9ySWQ6ICdub24tZXhpc3RlbnQtZG9jdG9yJyxcbiAgICAgICAgICAgIGF2YWlsYWJsZURheXM6IFsnTW9uZGF5JywgJ1R1ZXNkYXknLCAnV2VkbmVzZGF5J10sXG4gICAgICAgICAgICB3b3JrU3RhcnRUaW1lOiAnMDk6MDAgQU0nLFxuICAgICAgICAgICAgd29ya0VuZFRpbWU6ICcwNTowMCBQTScsXG4gICAgICAgICAgICBpc1JlY3VycmluZzogdHJ1ZVxuICAgICAgICAgIH0sXG4gICAgICAgICAgZXhwZWN0ZWRTdGF0dXM6IDQwNFxuICAgICAgICB9LFxuICAgICAgICB7XG4gICAgICAgICAgbmFtZTogJ0dldCBhdmFpbGFiaWxpdHkgZm9yIG5vbi1leGlzdGVudCBkb2N0b3InLFxuICAgICAgICAgIGVuZHBvaW50OiAnL2RvY3RvcnMvYXZhaWxhYmlsaXR5L25vbi1leGlzdGVudC1kb2N0b3InLFxuICAgICAgICAgIG1ldGhvZDogJ0dFVCcsXG4gICAgICAgICAgZXhwZWN0ZWRTdGF0dXM6IDIwMCxcbiAgICAgICAgICBleHBlY3RlZFNjaGVtYToge1xuICAgICAgICAgICAgdHlwZTogJ29iamVjdCcsXG4gICAgICAgICAgICBwcm9wZXJ0aWVzOiB7XG4gICAgICAgICAgICAgIGRvY3RvcklkOiB7IHR5cGU6ICdzdHJpbmcnIH0sXG4gICAgICAgICAgICAgIGF2YWlsYWJpbGl0aWVzOiB7IHR5cGU6ICdhcnJheScgfSxcbiAgICAgICAgICAgICAgY291bnQ6IHsgdHlwZTogJ251bWJlcicgfVxuICAgICAgICAgICAgfSxcbiAgICAgICAgICAgIHJlcXVpcmVkOiBbJ2RvY3RvcklkJywgJ2F2YWlsYWJpbGl0aWVzJywgJ2NvdW50J11cbiAgICAgICAgICB9XG4gICAgICAgIH1cbiAgICAgIF1cbiAgICB9O1xuICB9XG5cbiAgLyoqXG4gICAqIERvY3RvciBBZ2dyZWdhdGlvbiB0ZXN0IHN1aXRlXG4gICAqL1xuICBwcml2YXRlIGdldERvY3RvckFnZ3JlZ2F0aW9uVGVzdFN1aXRlKCk6IFRlc3RTdWl0ZSB7XG4gICAgcmV0dXJuIHtcbiAgICAgIG5hbWU6ICdEb2N0b3IgQWdncmVnYXRpb24gQVBJJyxcbiAgICAgIGRlc2NyaXB0aW9uOiAnVGVzdHMgZm9yIGRvY3RvciBhZ2dyZWdhdGlvbiBlbmRwb2ludHMnLFxuICAgICAgdGVzdHM6IFtcbiAgICAgICAge1xuICAgICAgICAgIG5hbWU6ICdHZXQgYWdncmVnYXRlZCBkb2N0b3IgcHJvZmlsZSBmb3Igbm9uLWV4aXN0ZW50IGRvY3RvcicsXG4gICAgICAgICAgZW5kcG9pbnQ6ICcvZG9jdG9ycy9hZ2dyZWdhdGVkL25vbi1leGlzdGVudC1kb2N0b3InLFxuICAgICAgICAgIG1ldGhvZDogJ0dFVCcsXG4gICAgICAgICAgZXhwZWN0ZWRTdGF0dXM6IDQwNFxuICAgICAgICB9XG4gICAgICBdXG4gICAgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZW5lcmF0ZSB2YWxpZGF0aW9uIHJlcG9ydCBpbiBkaWZmZXJlbnQgZm9ybWF0c1xuICAgKi9cbiAgZ2VuZXJhdGVSZXBvcnQocmVwb3J0OiBWYWxpZGF0aW9uUmVwb3J0LCBmb3JtYXQ6ICdqc29uJyB8ICdodG1sJyB8ICdjb25zb2xlJyA9ICdjb25zb2xlJyk6IHN0cmluZyB7XG4gICAgc3dpdGNoIChmb3JtYXQpIHtcbiAgICAgIGNhc2UgJ2pzb24nOlxuICAgICAgICByZXR1cm4gSlNPTi5zdHJpbmdpZnkocmVwb3J0LCBudWxsLCAyKTtcbiAgICAgIFxuICAgICAgY2FzZSAnaHRtbCc6XG4gICAgICAgIHJldHVybiB0aGlzLmdlbmVyYXRlSHRtbFJlcG9ydChyZXBvcnQpO1xuICAgICAgXG4gICAgICBjYXNlICdjb25zb2xlJzpcbiAgICAgIGRlZmF1bHQ6XG4gICAgICAgIHJldHVybiB0aGlzLmdlbmVyYXRlQ29uc29sZVJlcG9ydChyZXBvcnQpO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBHZW5lcmF0ZSBIVE1MIHJlcG9ydFxuICAgKi9cbiAgcHJpdmF0ZSBnZW5lcmF0ZUh0bWxSZXBvcnQocmVwb3J0OiBWYWxpZGF0aW9uUmVwb3J0KTogc3RyaW5nIHtcbiAgICBjb25zdCBzdWNjZXNzUmF0ZSA9ICgocmVwb3J0LnBhc3NlZCAvIHJlcG9ydC50b3RhbFRlc3RzKSAqIDEwMCkudG9GaXhlZCgxKTtcbiAgICBjb25zdCBzdGF0dXNDbGFzcyA9IHJlcG9ydC5mYWlsZWQgPT09IDAgPyAnc3VjY2VzcycgOiAnd2FybmluZyc7XG4gICAgXG4gICAgcmV0dXJuIGBcbjwhRE9DVFlQRSBodG1sPlxuPGh0bWw+XG48aGVhZD5cbiAgICA8dGl0bGU+QVBJIFZhbGlkYXRpb24gUmVwb3J0PC90aXRsZT5cbiAgICA8c3R5bGU+XG4gICAgICAgIGJvZHkgeyBmb250LWZhbWlseTogQXJpYWwsIHNhbnMtc2VyaWY7IG1hcmdpbjogMjBweDsgfVxuICAgICAgICAuaGVhZGVyIHsgYmFja2dyb3VuZDogI2Y1ZjVmNTsgcGFkZGluZzogMjBweDsgYm9yZGVyLXJhZGl1czogNXB4OyBtYXJnaW4tYm90dG9tOiAyMHB4OyB9XG4gICAgICAgIC5zdWNjZXNzIHsgY29sb3I6ICMyOGE3NDU7IH1cbiAgICAgICAgLndhcm5pbmcgeyBjb2xvcjogI2ZmYzEwNzsgfVxuICAgICAgICAuZXJyb3IgeyBjb2xvcjogI2RjMzU0NTsgfVxuICAgICAgICAuc3VtbWFyeSB7IGRpc3BsYXk6IGZsZXg7IGdhcDogMjBweDsgbWFyZ2luLWJvdHRvbTogMjBweDsgfVxuICAgICAgICAuc3VtbWFyeS1jYXJkIHsgYmFja2dyb3VuZDogI2Y4ZjlmYTsgcGFkZGluZzogMTVweDsgYm9yZGVyLXJhZGl1czogNXB4OyBmbGV4OiAxOyB9XG4gICAgICAgIC50ZXN0LXJlc3VsdCB7IGJvcmRlcjogMXB4IHNvbGlkICNkZGQ7IG1hcmdpbi1ib3R0b206IDEwcHg7IHBhZGRpbmc6IDE1cHg7IGJvcmRlci1yYWRpdXM6IDVweDsgfVxuICAgICAgICAudGVzdC1yZXN1bHQucGFzc2VkIHsgYm9yZGVyLWxlZnQ6IDRweCBzb2xpZCAjMjhhNzQ1OyB9XG4gICAgICAgIC50ZXN0LXJlc3VsdC5mYWlsZWQgeyBib3JkZXItbGVmdDogNHB4IHNvbGlkICNkYzM1NDU7IH1cbiAgICAgICAgLmRldGFpbHMgeyBtYXJnaW4tdG9wOiAxMHB4OyBmb250LXNpemU6IDAuOWVtOyBjb2xvcjogIzY2NjsgfVxuICAgICAgICAuc2NoZW1hLWVycm9ycyB7IGJhY2tncm91bmQ6ICNmOGQ3ZGE7IHBhZGRpbmc6IDEwcHg7IGJvcmRlci1yYWRpdXM6IDNweDsgbWFyZ2luLXRvcDogNXB4OyB9XG4gICAgPC9zdHlsZT5cbjwvaGVhZD5cbjxib2R5PlxuICAgIDxkaXYgY2xhc3M9XCJoZWFkZXJcIj5cbiAgICAgICAgPGgxPkFQSSBWYWxpZGF0aW9uIFJlcG9ydDwvaDE+XG4gICAgICAgIDxwPjxzdHJvbmc+R2VuZXJhdGVkOjwvc3Ryb25nPiAke3JlcG9ydC50aW1lc3RhbXB9PC9wPlxuICAgICAgICA8cD48c3Ryb25nPkR1cmF0aW9uOjwvc3Ryb25nPiAke3JlcG9ydC5kdXJhdGlvbn1tczwvcD5cbiAgICAgICAgPHAgY2xhc3M9XCIke3N0YXR1c0NsYXNzfVwiPjxzdHJvbmc+U3VjY2VzcyBSYXRlOjwvc3Ryb25nPiAke3N1Y2Nlc3NSYXRlfSUgKCR7cmVwb3J0LnBhc3NlZH0vJHtyZXBvcnQudG90YWxUZXN0c30pPC9wPlxuICAgIDwvZGl2PlxuXG4gICAgPGRpdiBjbGFzcz1cInN1bW1hcnlcIj5cbiAgICAgICAgPGRpdiBjbGFzcz1cInN1bW1hcnktY2FyZFwiPlxuICAgICAgICAgICAgPGgzPk92ZXJhbGwgUmVzdWx0czwvaDM+XG4gICAgICAgICAgICA8cD48c3BhbiBjbGFzcz1cInN1Y2Nlc3NcIj7inJMgUGFzc2VkOiAke3JlcG9ydC5wYXNzZWR9PC9zcGFuPjwvcD5cbiAgICAgICAgICAgIDxwPjxzcGFuIGNsYXNzPVwiZXJyb3JcIj7inJcgRmFpbGVkOiAke3JlcG9ydC5mYWlsZWR9PC9zcGFuPjwvcD5cbiAgICAgICAgICAgIDxwPkF2ZXJhZ2UgUmVzcG9uc2UgVGltZTogJHtyZXBvcnQuc3VtbWFyeS5hdmVyYWdlUmVzcG9uc2VUaW1lLnRvRml4ZWQoMCl9bXM8L3A+XG4gICAgICAgIDwvZGl2PlxuICAgICAgICA8ZGl2IGNsYXNzPVwic3VtbWFyeS1jYXJkXCI+XG4gICAgICAgICAgICA8aDM+UGVyZm9ybWFuY2U8L2gzPlxuICAgICAgICAgICAgPHA+PHN0cm9uZz5GYXN0ZXN0Ojwvc3Ryb25nPiAke3JlcG9ydC5zdW1tYXJ5LmZhc3Rlc3RFbmRwb2ludD8uZW5kcG9pbnR9ICgke3JlcG9ydC5zdW1tYXJ5LmZhc3Rlc3RFbmRwb2ludD8ucmVzcG9uc2VUaW1lfW1zKTwvcD5cbiAgICAgICAgICAgIDxwPjxzdHJvbmc+U2xvd2VzdDo8L3N0cm9uZz4gJHtyZXBvcnQuc3VtbWFyeS5zbG93ZXN0RW5kcG9pbnQ/LmVuZHBvaW50fSAoJHtyZXBvcnQuc3VtbWFyeS5zbG93ZXN0RW5kcG9pbnQ/LnJlc3BvbnNlVGltZX1tcyk8L3A+XG4gICAgICAgIDwvZGl2PlxuICAgIDwvZGl2PlxuXG4gICAgPGgyPlRlc3QgUmVzdWx0czwvaDI+XG4gICAgJHtyZXBvcnQucmVzdWx0cy5tYXAocmVzdWx0ID0+IGBcbiAgICAgICAgPGRpdiBjbGFzcz1cInRlc3QtcmVzdWx0ICR7cmVzdWx0LnBhc3NlZCA/ICdwYXNzZWQnIDogJ2ZhaWxlZCd9XCI+XG4gICAgICAgICAgICA8aDQ+JHtyZXN1bHQucGFzc2VkID8gJ+KckycgOiAn4pyXJ30gJHtyZXN1bHQudGVzdE5hbWV9PC9oND5cbiAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJkZXRhaWxzXCI+XG4gICAgICAgICAgICAgICAgPHA+PHN0cm9uZz5FbmRwb2ludDo8L3N0cm9uZz4gJHtyZXN1bHQubWV0aG9kfSAke3Jlc3VsdC5lbmRwb2ludH08L3A+XG4gICAgICAgICAgICAgICAgPHA+PHN0cm9uZz5TdGF0dXM6PC9zdHJvbmc+ICR7cmVzdWx0LmFjdHVhbFN0YXR1c30gKGV4cGVjdGVkOiAke3Jlc3VsdC5leHBlY3RlZFN0YXR1c30pPC9wPlxuICAgICAgICAgICAgICAgIDxwPjxzdHJvbmc+UmVzcG9uc2UgVGltZTo8L3N0cm9uZz4gJHtyZXN1bHQucmVzcG9uc2VUaW1lfW1zPC9wPlxuICAgICAgICAgICAgICAgICR7cmVzdWx0LmVycm9yID8gYDxwIGNsYXNzPVwiZXJyb3JcIj48c3Ryb25nPkVycm9yOjwvc3Ryb25nPiAke3Jlc3VsdC5lcnJvcn08L3A+YCA6ICcnfVxuICAgICAgICAgICAgICAgICR7cmVzdWx0LnNjaGVtYVZhbGlkYXRpb24gJiYgIXJlc3VsdC5zY2hlbWFWYWxpZGF0aW9uLnBhc3NlZCA/IGBcbiAgICAgICAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cInNjaGVtYS1lcnJvcnNcIj5cbiAgICAgICAgICAgICAgICAgICAgICAgIDxzdHJvbmc+U2NoZW1hIFZhbGlkYXRpb24gRXJyb3JzOjwvc3Ryb25nPlxuICAgICAgICAgICAgICAgICAgICAgICAgPHVsPiR7cmVzdWx0LnNjaGVtYVZhbGlkYXRpb24uZXJyb3JzPy5tYXAoZXJyb3IgPT4gYDxsaT4ke2Vycm9yfTwvbGk+YCkuam9pbignJykgfHwgJyd9PC91bD5cbiAgICAgICAgICAgICAgICAgICAgPC9kaXY+XG4gICAgICAgICAgICAgICAgYCA6ICcnfVxuICAgICAgICAgICAgPC9kaXY+XG4gICAgICAgIDwvZGl2PlxuICAgIGApLmpvaW4oJycpfVxuPC9ib2R5PlxuPC9odG1sPmA7XG4gIH1cblxuICAvKipcbiAgICogR2VuZXJhdGUgY29uc29sZSByZXBvcnRcbiAgICovXG4gIHByaXZhdGUgZ2VuZXJhdGVDb25zb2xlUmVwb3J0KHJlcG9ydDogVmFsaWRhdGlvblJlcG9ydCk6IHN0cmluZyB7XG4gICAgY29uc3Qgc3VjY2Vzc1JhdGUgPSAoKHJlcG9ydC5wYXNzZWQgLyByZXBvcnQudG90YWxUZXN0cykgKiAxMDApLnRvRml4ZWQoMSk7XG4gICAgXG4gICAgbGV0IG91dHB1dCA9ICdcXG4nO1xuICAgIG91dHB1dCArPSAn4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQ4pWQXFxuJztcbiAgICBvdXRwdXQgKz0gJyAgICAgICAgICAgICAgICAgICAgQVBJIFZBTElEQVRJT04gUkVQT1JUXFxuJztcbiAgICBvdXRwdXQgKz0gJ+KVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkFxcbic7XG4gICAgb3V0cHV0ICs9IGBHZW5lcmF0ZWQ6ICR7cmVwb3J0LnRpbWVzdGFtcH1cXG5gO1xuICAgIG91dHB1dCArPSBgRHVyYXRpb246ICR7cmVwb3J0LmR1cmF0aW9ufW1zXFxuYDtcbiAgICBvdXRwdXQgKz0gYFN1Y2Nlc3MgUmF0ZTogJHtzdWNjZXNzUmF0ZX0lICgke3JlcG9ydC5wYXNzZWR9LyR7cmVwb3J0LnRvdGFsVGVzdHN9KVxcbmA7XG4gICAgb3V0cHV0ICs9IGBBdmVyYWdlIFJlc3BvbnNlIFRpbWU6ICR7cmVwb3J0LnN1bW1hcnkuYXZlcmFnZVJlc3BvbnNlVGltZS50b0ZpeGVkKDApfW1zXFxuYDtcbiAgICBvdXRwdXQgKz0gJ1xcbic7XG5cbiAgICBpZiAocmVwb3J0LnN1bW1hcnkuZmFzdGVzdEVuZHBvaW50ICYmIHJlcG9ydC5zdW1tYXJ5LnNsb3dlc3RFbmRwb2ludCkge1xuICAgICAgb3V0cHV0ICs9ICdQRVJGT1JNQU5DRSBTVU1NQVJZOlxcbic7XG4gICAgICBvdXRwdXQgKz0gYCAgRmFzdGVzdDogJHtyZXBvcnQuc3VtbWFyeS5mYXN0ZXN0RW5kcG9pbnQuZW5kcG9pbnR9ICgke3JlcG9ydC5zdW1tYXJ5LmZhc3Rlc3RFbmRwb2ludC5yZXNwb25zZVRpbWV9bXMpXFxuYDtcbiAgICAgIG91dHB1dCArPSBgICBTbG93ZXN0OiAke3JlcG9ydC5zdW1tYXJ5LnNsb3dlc3RFbmRwb2ludC5lbmRwb2ludH0gKCR7cmVwb3J0LnN1bW1hcnkuc2xvd2VzdEVuZHBvaW50LnJlc3BvbnNlVGltZX1tcylcXG5gO1xuICAgICAgb3V0cHV0ICs9ICdcXG4nO1xuICAgIH1cblxuICAgIG91dHB1dCArPSAnUkVTVUxUUyBCWSBNRVRIT0Q6XFxuJztcbiAgICBmb3IgKGNvbnN0IFttZXRob2QsIHN0YXRzXSBvZiBPYmplY3QuZW50cmllcyhyZXBvcnQuc3VtbWFyeS5ieU1ldGhvZCkpIHtcbiAgICAgIG91dHB1dCArPSBgICAke21ldGhvZH06ICR7c3RhdHMucGFzc2VkfSBwYXNzZWQsICR7c3RhdHMuZmFpbGVkfSBmYWlsZWRcXG5gO1xuICAgIH1cbiAgICBvdXRwdXQgKz0gJ1xcbic7XG5cbiAgICBvdXRwdXQgKz0gJ1RFU1QgUkVTVUxUUzpcXG4nO1xuICAgIG91dHB1dCArPSAn4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSAXFxuJztcbiAgICBcbiAgICBmb3IgKGNvbnN0IHJlc3VsdCBvZiByZXBvcnQucmVzdWx0cykge1xuICAgICAgY29uc3Qgc3RhdHVzID0gcmVzdWx0LnBhc3NlZCA/ICfinJMgUEFTUycgOiAn4pyXIEZBSUwnO1xuICAgICAgb3V0cHV0ICs9IGAke3N0YXR1c30gJHtyZXN1bHQudGVzdE5hbWV9XFxuYDtcbiAgICAgIG91dHB1dCArPSBgICAgICAgJHtyZXN1bHQubWV0aG9kfSAke3Jlc3VsdC5lbmRwb2ludH1cXG5gO1xuICAgICAgb3V0cHV0ICs9IGAgICAgICBTdGF0dXM6ICR7cmVzdWx0LmFjdHVhbFN0YXR1c30gKGV4cGVjdGVkOiAke3Jlc3VsdC5leHBlY3RlZFN0YXR1c30pXFxuYDtcbiAgICAgIG91dHB1dCArPSBgICAgICAgUmVzcG9uc2UgVGltZTogJHtyZXN1bHQucmVzcG9uc2VUaW1lfW1zXFxuYDtcbiAgICAgIFxuICAgICAgaWYgKHJlc3VsdC5lcnJvcikge1xuICAgICAgICBvdXRwdXQgKz0gYCAgICAgIEVycm9yOiAke3Jlc3VsdC5lcnJvcn1cXG5gO1xuICAgICAgfVxuICAgICAgXG4gICAgICBpZiAocmVzdWx0LnNjaGVtYVZhbGlkYXRpb24gJiYgIXJlc3VsdC5zY2hlbWFWYWxpZGF0aW9uLnBhc3NlZCkge1xuICAgICAgICBvdXRwdXQgKz0gYCAgICAgIFNjaGVtYSBWYWxpZGF0aW9uIEZhaWxlZDpcXG5gO1xuICAgICAgICByZXN1bHQuc2NoZW1hVmFsaWRhdGlvbi5lcnJvcnM/LmZvckVhY2goZXJyb3IgPT4ge1xuICAgICAgICAgIG91dHB1dCArPSBgICAgICAgICAtICR7ZXJyb3J9XFxuYDtcbiAgICAgICAgfSk7XG4gICAgICB9XG4gICAgICBcbiAgICAgIG91dHB1dCArPSAnXFxuJztcbiAgICB9XG5cbiAgICBvdXRwdXQgKz0gJ+KVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkOKVkFxcbic7XG4gICAgXG4gICAgcmV0dXJuIG91dHB1dDtcbiAgfVxufSJdfQ==