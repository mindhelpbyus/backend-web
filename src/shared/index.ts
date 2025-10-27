/**
 * Shared Doctor Schema Module
 * 
 * This module exports all doctor-related schemas, validation functions,
 * and transformation utilities for the normalized doctor database structure.
 */

// Export all schema types and interfaces
export * from './doctor-schemas';

// Export all validation functions and utilities
export * from './doctor-validation';

// Export all transformation utilities
export * from './doctor-transformers';

// Export data integrity and transaction services
export * from './data-integrity-service';
export * from './transaction-service';
export * from './doctor-operations-service';
export * from './data-consistency-validator';

// Export existing shared utilities
export * from './logger';