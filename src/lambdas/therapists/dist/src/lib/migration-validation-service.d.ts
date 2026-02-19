import { PrismaClient } from '@prisma/client';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
/**
 * Detailed validation result for a single record
 */
export interface RecordValidationResult {
    recordId: string;
    isValid: boolean;
    errors: ValidationError[];
    warnings: ValidationWarning[];
}
/**
 * Validation error
 */
export interface ValidationError {
    field: string;
    message: string;
    expectedValue?: any;
    actualValue?: any;
}
/**
 * Validation warning
 */
export interface ValidationWarning {
    field: string;
    message: string;
    value?: any;
}
/**
 * Comprehensive validation report
 */
export interface ValidationReport {
    apiName: string;
    timestamp: string;
    totalRecords: number;
    validRecords: number;
    invalidRecords: number;
    recordsWithWarnings: number;
    criticalErrors: number;
    validationDetails: RecordValidationResult[];
    summary: {
        dataIntegrity: boolean;
        schemaCompliance: boolean;
        referentialIntegrity: boolean;
        overallStatus: 'passed' | 'failed' | 'warnings';
    };
}
/**
 * Migration validation service for comprehensive data consistency checks
 */
export declare class MigrationValidationService {
    private prisma;
    private dynamoClient;
    constructor(prisma: PrismaClient, dynamoClient: DynamoDBDocumentClient);
    /**
     * Validate all records for an API endpoint
     */
    validateAllRecords(apiName: string, limit?: number): Promise<ValidationReport>;
    /**
     * Validate a single record
     */
    private validateRecord;
    /**
     * Get required fields for an API
     */
    private getRequiredFields;
    /**
     * Get expected field types for an API
     */
    private getFieldTypes;
    /**
     * Get field validation functions for an API
     */
    private getFieldValidations;
    /**
     * Validate DynamoDB sync for a record
     */
    private validateDynamoSync;
    /**
     * Check schema compliance across all records
     */
    private checkSchemaCompliance;
    /**
     * Check referential integrity
     */
    private checkReferentialIntegrity;
    /**
     * Get records from RDS
     */
    private getRdsRecords;
    /**
     * Get record from DynamoDB
     */
    private getDynamoRecord;
    /**
     * Normalize value for comparison
     */
    private normalizeValue;
    /**
     * Get DynamoDB table name for API
     */
    private getTableName;
}
//# sourceMappingURL=migration-validation-service.d.ts.map