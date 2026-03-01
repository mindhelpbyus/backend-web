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
        byEndpoint: Record<string, {
            passed: number;
            failed: number;
        }>;
        byMethod: Record<string, {
            passed: number;
            failed: number;
        }>;
        averageResponseTime: number;
        slowestEndpoint: {
            endpoint: string;
            responseTime: number;
        } | null;
        fastestEndpoint: {
            endpoint: string;
            responseTime: number;
        } | null;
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
export declare class APIValidator {
    private baseUrl;
    private ajv;
    private defaultTimeout;
    private defaultRetries;
    constructor(baseUrl?: string);
    /**
     * Run all validation tests
     */
    runAllTests(): Promise<ValidationReport>;
    /**
     * Run a specific test suite
     */
    runTestSuite(suiteName: string): Promise<ValidationReport>;
    /**
     * Run a collection of tests
     */
    runTests(tests: ValidationTest[], suiteName: string): Promise<ValidationReport>;
    /**
     * Validate a single endpoint
     */
    validateEndpoint(test: ValidationTest): Promise<ValidationResult>;
    /**
     * Validate response against JSON schema
     */
    private validateSchema;
    /**
     * Generate validation report summary
     */
    private generateSummary;
    /**
     * Format error message
     */
    private formatError;
    /**
     * Delay execution
     */
    private delay;
    /**
     * Get default test suites for all normalized doctor APIs
     */
    private getDefaultTestSuites;
    /**
     * Doctor Basic Info test suite
     */
    private getDoctorBasicInfoTestSuite;
    /**
     * Doctor Profile test suite
     */
    private getDoctorProfileTestSuite;
    /**
     * Consultation Services test suite
     */
    private getConsultationServicesTestSuite;
    /**
     * Doctor Availability test suite
     */
    private getDoctorAvailabilityTestSuite;
    /**
     * Doctor Aggregation test suite
     */
    private getDoctorAggregationTestSuite;
    /**
     * Generate validation report in different formats
     */
    generateReport(report: ValidationReport, format?: 'json' | 'html' | 'console'): string;
    /**
     * Generate HTML report
     */
    private generateHtmlReport;
    /**
     * Generate console report
     */
    private generateConsoleReport;
}
