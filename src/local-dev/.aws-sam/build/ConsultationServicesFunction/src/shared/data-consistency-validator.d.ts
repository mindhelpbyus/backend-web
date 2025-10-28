/**
 * Data Consistency Validation Utilities
 *
 * This module provides comprehensive data consistency validation utilities
 * for the normalized doctor schema. It ensures data integrity across
 * all related tables and validates business rules.
 */
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
export interface ConsistencyValidationResult {
    isConsistent: boolean;
    violations: ConsistencyViolation[];
    warnings: ConsistencyWarning[];
    summary: {
        totalChecks: number;
        passedChecks: number;
        failedChecks: number;
        warningCount: number;
    };
}
export interface ConsistencyViolation {
    type: 'FOREIGN_KEY' | 'DATA_INTEGRITY' | 'BUSINESS_RULE' | 'REFERENTIAL_INTEGRITY';
    severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
    tableName: string;
    recordId: string;
    field?: string;
    message: string;
    expectedValue?: any;
    actualValue?: any;
}
export interface ConsistencyWarning {
    type: 'DATA_QUALITY' | 'PERFORMANCE' | 'BEST_PRACTICE';
    tableName: string;
    recordId: string;
    field?: string;
    message: string;
    recommendation?: string;
}
export interface CrossTableValidationResult {
    doctorId: string;
    basicInfoExists: boolean;
    profileExists: boolean;
    servicesCount: number;
    availabilityCount: number;
    violations: ConsistencyViolation[];
    warnings: ConsistencyWarning[];
}
export declare class DataConsistencyValidator {
    private doc;
    constructor(dynamoClient: DynamoDBDocumentClient);
    /**
     * Performs comprehensive data consistency validation across all doctor tables
     */
    validateAllDoctorData(): Promise<ConsistencyValidationResult>;
    /**
     * Validates consistency for a single doctor across all tables
     */
    validateSingleDoctorConsistency(doctorId: string): Promise<CrossTableValidationResult>;
    /**
     * Validates business rules across doctor data
     */
    private validateBusinessRules;
    /**
     * Validates data quality across doctor data
     */
    private validateDataQuality;
    /**
     * Validates system-wide consistency issues
     */
    private validateSystemWideConsistency;
    private getDoctorBasicInfo;
    private getDoctorProfile;
    private getDoctorServices;
    private getDoctorAvailability;
    private findOrphanedProfiles;
    private findOrphanedServices;
    private findOrphanedAvailability;
}
//# sourceMappingURL=data-consistency-validator.d.ts.map