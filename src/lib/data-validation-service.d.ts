import { LogContext } from '../shared/logger';
/**
 * Validation error details
 */
export interface ValidationError {
    field: string;
    message: string;
    value?: any;
}
/**
 * Validation result
 */
export interface ValidationResult {
    isValid: boolean;
    errors: ValidationError[];
    warnings?: string[];
}
/**
 * Schema compliance check result
 */
export interface SchemaComplianceResult {
    isCompliant: boolean;
    missingFields: string[];
    invalidFields: ValidationError[];
    constraintViolations: ValidationError[];
}
/**
 * Data integrity check result
 */
export interface DataIntegrityCheckResult {
    isIntegral: boolean;
    orphanedRecords: {
        model: string;
        count: number;
        examples?: any[];
    }[];
    referentialIntegrityViolations: ValidationError[];
    duplicateRecords: {
        model: string;
        field: string;
        count: number;
    }[];
}
/**
 * Data Validation Service for bedrockhealth schema
 * Provides schema compliance validation and data integrity checks
 */
export declare class DataValidationService {
    private logger;
    constructor();
    /**
     * Validate User data
     */
    validateUser(data: any, context?: LogContext): ValidationResult;
    /**
     * Validate TherapistProfile data
     */
    validateTherapistProfile(data: any, context?: LogContext): ValidationResult;
    /**
     * Validate ClientProfile data
     */
    validateClientProfile(data: any, context?: LogContext): ValidationResult;
    /**
     * Validate Appointment data
     */
    validateAppointment(data: any, context?: LogContext): ValidationResult;
    /**
     * Validate ClinicalNote data
     */
    validateClinicalNote(data: any, context?: LogContext): ValidationResult;
    /**
     * Validate Organization data
     */
    validateOrganization(data: any, context?: LogContext): ValidationResult;
    /**
     * Check schema compliance for a model
     */
    checkSchemaCompliance(model: string, data: any, context?: LogContext): Promise<SchemaComplianceResult>;
    /**
     * Check data integrity across models
     */
    checkDataIntegrity(context?: LogContext): Promise<DataIntegrityCheckResult>;
    /**
     * Helper: Validate email format
     */
    private isValidEmail;
    /**
     * Helper: Log validation result
     */
    private logValidationResult;
}
/**
 * Get or create singleton instance
 */
export declare function getDataValidationService(): DataValidationService;
