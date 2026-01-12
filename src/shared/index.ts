/**
 * Shared Infrastructure Module
 * 
 * This module exports all shared infrastructure components including configuration,
 * error handling, referential integrity, logging, and doctor-related utilities.
 */

// Export shared infrastructure components
export * from './config';
export * from './error-handling';
export * from './referential-integrity';
export * from './validation';
export * from './logging';

// Export all schema types and interfaces
export * from './doctor-schemas';

// Export doctor-specific validation functions (avoiding conflicts with shared validation)
export { 
  validateDoctorBasicInfoCreate as validateDoctorBasicInfoCreateLegacy,
  validateDoctorBasicInfoUpdate as validateDoctorBasicInfoUpdateLegacy,
  validateReviewCreate,
  validateConsultationServiceCreate,
  validateDoctorAvailabilityCreate,
  ValidationError
} from './therapist-validation';

// Export all transformation utilities
export * from './doctor-transformers';

// Export data integrity and transaction services (avoiding ValidationResult conflict)
export { 
  DataIntegrityService,
  ReferentialIntegrityResult,
  CascadeDeleteResult,
  ValidationResult as DataIntegrityValidationResult
} from './data-integrity-service';
export * from './transaction-service';
export * from './doctor-operations-service';
export * from './data-consistency-validator';

// Export existing shared utilities
export * from './logger';