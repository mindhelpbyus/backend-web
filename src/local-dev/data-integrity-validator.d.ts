/**
 * Data Integrity Validator
 * Validates referential integrity across all normalized tables and API validation/error handling
 */
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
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
export declare class DataIntegrityValidator {
    private dynamoClient;
    private testDataSeeder;
    private apiValidator;
    private config;
    private tableNames;
    constructor(dynamoClient: DynamoDBClient, tableNames: Record<string, string>);
    /**
     * Validate complete data integrity across all tables
     * Requirements: 7.3, 5.4
     */
    validateDataIntegrity(): Promise<DataIntegrityReport>;
    /**
     * Validate API endpoints and error handling
     * Requirements: 5.4
     */
    validateAPIIntegrity(): Promise<APIValidationReport>;
    /**
     * Test data seeding and reset functionality
     * Requirements: 7.3
     */
    validateDataSeedingAndReset(): Promise<{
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
    }>;
    /**
     * Private validation methods
     */
    private validateReferentialIntegrity;
    private validateDataConsistency;
    private validateBusinessConstraints;
    private validateDataCompleteness;
    private testCRUDEndpoints;
    private testErrorHandling;
    private testSchemaValidation;
    private getMinimalPayload;
    private validateResponseSchema;
    private scanTable;
    private groupViolationsByType;
    private groupViolationsBySeverity;
    /**
     * Generate comprehensive integrity report
     */
    generateIntegrityReport(integrityReport: DataIntegrityReport, apiReport: APIValidationReport, seedingReport: any, format?: 'json' | 'html' | 'console'): string;
    private generateConsoleIntegrityReport;
    private generateHtmlIntegrityReport;
}
export { DataIntegrityValidator };
