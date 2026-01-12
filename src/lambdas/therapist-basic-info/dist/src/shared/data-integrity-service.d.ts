/**
 * Data Integrity Service for Doctor Schema Refactor
 *
 * This service provides comprehensive referential integrity validation and
 * cascade operations across all doctor-related tables. It ensures data consistency
 * and manages foreign key relationships between normalized tables.
 */
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
export interface ReferentialIntegrityResult {
    canDelete: boolean;
    relatedTables: string[];
    relatedRecords: {
        tableName: string;
        recordCount: number;
        recordIds?: string[];
    }[];
}
export interface CascadeDeleteResult {
    success: boolean;
    deletedRecords: {
        tableName: string;
        recordCount: number;
        recordIds: string[];
    }[];
    errors?: string[];
}
export interface ValidationResult {
    isValid: boolean;
    errors: string[];
}
export declare class DataIntegrityService {
    private doc;
    constructor(dynamoClient?: DynamoDBDocumentClient);
    /**
     * Validates that a doctor exists in the DoctorBasicInfo table
     */
    validateDoctorExists(doctorId: string): Promise<boolean>;
    /**
     * Validates foreign key constraints for a given table and data
     */
    validateForeignKeys(tableName: string, data: any): Promise<ValidationResult>;
    /**
     * Check for duplicate doctor names in the same location
     */
    checkDuplicateDoctor(name: string, location: string, excludeDoctorId?: string): Promise<boolean>;
    /**
     * Checks if a doctor profile already exists
     */
    checkDuplicateProfile(doctorId: string): Promise<boolean>;
    /**
     * Checks if a consultation service already exists for a doctor
     */
    checkDuplicateService(doctorId: string, serviceType: string): Promise<boolean>;
    /**
     * Checks if availability already exists for a doctor
     */
    checkDuplicateAvailability(doctorId: string, isRecurring: boolean, specificDate?: string): Promise<boolean>;
    /**
     * Comprehensive referential integrity check for doctor deletion
     */
    validateDoctorDeletion(doctorId: string): Promise<ReferentialIntegrityResult>;
    /**
     * Performs cascade delete for a doctor across all related tables
     */
    cascadeDeleteDoctor(doctorId: string): Promise<CascadeDeleteResult>;
    /**
     * Validates data consistency across all doctor-related tables
     */
    validateDataConsistency(doctorId: string): Promise<ValidationResult>;
    /**
     * Gets all table names managed by this service
     */
    getManagedTables(): string[];
    /**
     * Checks if a table is managed by this service
     */
    isManagedTable(tableName: string): boolean;
}
//# sourceMappingURL=data-integrity-service.d.ts.map