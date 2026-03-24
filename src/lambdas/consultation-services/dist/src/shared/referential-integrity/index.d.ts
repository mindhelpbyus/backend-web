/**
 * Enhanced Referential Integrity Service
 *
 * Provides reliable cross-service data validation with caching and graceful error handling
 * across all Lambda functions in the telehealth platform.
 */
import { LogContext } from '../logger';
export interface ValidationResult {
    isValid: boolean;
    exists?: boolean;
    error?: string;
    details?: any;
}
export interface DuplicateCheckResult {
    isDuplicate: boolean;
    existingItem?: any;
    error?: string;
}
export interface DeletionValidationResult {
    canDelete: boolean;
    relatedTables: string[];
    relatedRecords?: any[];
    error?: string;
}
export declare class ReferentialIntegrityService {
    private logger;
    private dynamoClient;
    private cache;
    private cacheTimeout;
    constructor(service?: string);
    private getCacheKey;
    private getCachedResult;
    private setCachedResult;
    private clearCache;
    /**
     * Validate if a doctor exists in the basic info table
     */
    validateDoctorExists(doctorId: string, context?: LogContext): Promise<ValidationResult>;
    /**
     * Check if a consultation service already exists for a doctor and service type
     */
    checkDuplicateConsultationService(doctorId: string, serviceType: string, context?: LogContext): Promise<DuplicateCheckResult>;
    /**
     * Check if a doctor with the same name and location already exists
     */
    checkDuplicateDoctor(name: string, location: string, context?: LogContext, excludeDoctorId?: string): Promise<DuplicateCheckResult>;
    /**
     * Check if a doctor profile already exists
     */
    checkDuplicateProfile(doctorId: string, context?: LogContext): Promise<DuplicateCheckResult>;
    /**
     * Check if a doctor availability slot already exists
     */
    checkDuplicateAvailability(doctorId: string, date: string, timeSlot: string, context?: LogContext): Promise<DuplicateCheckResult>;
    /**
     * Get all services for a doctor
     */
    getDoctorServices(doctorId: string, context?: LogContext): Promise<any[]>;
    /**
     * Validate if a doctor can be deleted (check for related records)
     */
    validateDoctorDeletion(doctorId: string, context?: LogContext): Promise<DeletionValidationResult>;
    /**
     * Clear all cached data
     */
    clearAllCache(): void;
    /**
     * Determine if operation should be allowed in development environment
     */
    private shouldAllowInDevelopment;
}
export declare const getReferentialIntegrityService: (service?: string) => ReferentialIntegrityService;
export declare const validateDoctorExists: (doctorId: string, context?: LogContext) => Promise<ValidationResult>;
export declare const checkDuplicateConsultationService: (doctorId: string, serviceType: string, context?: LogContext) => Promise<DuplicateCheckResult>;
export declare const checkDuplicateDoctor: (name: string, location: string, context?: LogContext, excludeDoctorId?: string) => Promise<DuplicateCheckResult>;
export declare const checkDuplicateProfile: (doctorId: string, context?: LogContext) => Promise<DuplicateCheckResult>;
export declare const checkDuplicateAvailability: (doctorId: string, date: string, timeSlot: string, context?: LogContext) => Promise<DuplicateCheckResult>;
//# sourceMappingURL=index.d.ts.map