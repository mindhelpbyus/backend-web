/**
 * Shared Infrastructure Module
 *
 * This module exports all shared infrastructure components including configuration,
 * error handling, referential integrity, logging, and doctor-related utilities.
 */
export * from './config';
export * from './error-handling';
export * from './referential-integrity';
export * from './validation';
export * from './logging';
export * from './doctor-schemas';
export { validateDoctorBasicInfoCreate as validateDoctorBasicInfoCreateLegacy, validateDoctorBasicInfoUpdate as validateDoctorBasicInfoUpdateLegacy, validateReviewCreate, validateConsultationServiceCreate, validateDoctorAvailabilityCreate, ValidationError } from './therapist-validation';
export * from './doctor-transformers';
export { DataIntegrityService, ReferentialIntegrityResult, CascadeDeleteResult, ValidationResult as DataIntegrityValidationResult } from './data-integrity-service';
export * from './transaction-service';
export * from './doctor-operations-service';
export * from './data-consistency-validator';
export * from './logger';
//# sourceMappingURL=index.d.ts.map