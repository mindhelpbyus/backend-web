"use strict";
/**
 * Shared Infrastructure Module
 *
 * This module exports all shared infrastructure components including configuration,
 * error handling, referential integrity, logging, and doctor-related utilities.
 */
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __exportStar = (this && this.__exportStar) || function(m, exports) {
    for (var p in m) if (p !== "default" && !Object.prototype.hasOwnProperty.call(exports, p)) __createBinding(exports, m, p);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DataIntegrityService = exports.ValidationError = exports.validateDoctorAvailabilityCreate = exports.validateConsultationServiceCreate = exports.validateReviewCreate = exports.validateDoctorBasicInfoUpdateLegacy = exports.validateDoctorBasicInfoCreateLegacy = void 0;
// Export shared infrastructure components
__exportStar(require("./config"), exports);
__exportStar(require("./error-handling"), exports);
__exportStar(require("./referential-integrity"), exports);
__exportStar(require("./validation"), exports);
__exportStar(require("./logging"), exports);
// Export all schema types and interfaces
__exportStar(require("./doctor-schemas"), exports);
// Export doctor-specific validation functions (avoiding conflicts with shared validation)
var therapist_validation_1 = require("./therapist-validation");
Object.defineProperty(exports, "validateDoctorBasicInfoCreateLegacy", { enumerable: true, get: function () { return therapist_validation_1.validateDoctorBasicInfoCreate; } });
Object.defineProperty(exports, "validateDoctorBasicInfoUpdateLegacy", { enumerable: true, get: function () { return therapist_validation_1.validateDoctorBasicInfoUpdate; } });
Object.defineProperty(exports, "validateReviewCreate", { enumerable: true, get: function () { return therapist_validation_1.validateReviewCreate; } });
Object.defineProperty(exports, "validateConsultationServiceCreate", { enumerable: true, get: function () { return therapist_validation_1.validateConsultationServiceCreate; } });
Object.defineProperty(exports, "validateDoctorAvailabilityCreate", { enumerable: true, get: function () { return therapist_validation_1.validateDoctorAvailabilityCreate; } });
Object.defineProperty(exports, "ValidationError", { enumerable: true, get: function () { return therapist_validation_1.ValidationError; } });
// Export all transformation utilities
__exportStar(require("./doctor-transformers"), exports);
// Export data integrity and transaction services (avoiding ValidationResult conflict)
var data_integrity_service_1 = require("./data-integrity-service");
Object.defineProperty(exports, "DataIntegrityService", { enumerable: true, get: function () { return data_integrity_service_1.DataIntegrityService; } });
__exportStar(require("./transaction-service"), exports);
__exportStar(require("./doctor-operations-service"), exports);
__exportStar(require("./data-consistency-validator"), exports);
// Export existing shared utilities
__exportStar(require("./logger"), exports);
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiaW5kZXguanMiLCJzb3VyY2VSb290IjoiIiwic291cmNlcyI6WyJpbmRleC50cyJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiO0FBQUE7Ozs7O0dBS0c7Ozs7Ozs7Ozs7Ozs7Ozs7O0FBRUgsMENBQTBDO0FBQzFDLDJDQUF5QjtBQUN6QixtREFBaUM7QUFDakMsMERBQXdDO0FBQ3hDLCtDQUE2QjtBQUM3Qiw0Q0FBMEI7QUFFMUIseUNBQXlDO0FBQ3pDLG1EQUFpQztBQUVqQywwRkFBMEY7QUFDMUYsK0RBT2dDO0FBTjlCLDJJQUFBLDZCQUE2QixPQUF1QztBQUNwRSwySUFBQSw2QkFBNkIsT0FBdUM7QUFDcEUsNEhBQUEsb0JBQW9CLE9BQUE7QUFDcEIseUlBQUEsaUNBQWlDLE9BQUE7QUFDakMsd0lBQUEsZ0NBQWdDLE9BQUE7QUFDaEMsdUhBQUEsZUFBZSxPQUFBO0FBR2pCLHNDQUFzQztBQUN0Qyx3REFBc0M7QUFFdEMsc0ZBQXNGO0FBQ3RGLG1FQUtrQztBQUpoQyw4SEFBQSxvQkFBb0IsT0FBQTtBQUt0Qix3REFBc0M7QUFDdEMsOERBQTRDO0FBQzVDLCtEQUE2QztBQUU3QyxtQ0FBbUM7QUFDbkMsMkNBQXlCIiwic291cmNlc0NvbnRlbnQiOlsiLyoqXG4gKiBTaGFyZWQgSW5mcmFzdHJ1Y3R1cmUgTW9kdWxlXG4gKiBcbiAqIFRoaXMgbW9kdWxlIGV4cG9ydHMgYWxsIHNoYXJlZCBpbmZyYXN0cnVjdHVyZSBjb21wb25lbnRzIGluY2x1ZGluZyBjb25maWd1cmF0aW9uLFxuICogZXJyb3IgaGFuZGxpbmcsIHJlZmVyZW50aWFsIGludGVncml0eSwgbG9nZ2luZywgYW5kIGRvY3Rvci1yZWxhdGVkIHV0aWxpdGllcy5cbiAqL1xuXG4vLyBFeHBvcnQgc2hhcmVkIGluZnJhc3RydWN0dXJlIGNvbXBvbmVudHNcbmV4cG9ydCAqIGZyb20gJy4vY29uZmlnJztcbmV4cG9ydCAqIGZyb20gJy4vZXJyb3ItaGFuZGxpbmcnO1xuZXhwb3J0ICogZnJvbSAnLi9yZWZlcmVudGlhbC1pbnRlZ3JpdHknO1xuZXhwb3J0ICogZnJvbSAnLi92YWxpZGF0aW9uJztcbmV4cG9ydCAqIGZyb20gJy4vbG9nZ2luZyc7XG5cbi8vIEV4cG9ydCBhbGwgc2NoZW1hIHR5cGVzIGFuZCBpbnRlcmZhY2VzXG5leHBvcnQgKiBmcm9tICcuL2RvY3Rvci1zY2hlbWFzJztcblxuLy8gRXhwb3J0IGRvY3Rvci1zcGVjaWZpYyB2YWxpZGF0aW9uIGZ1bmN0aW9ucyAoYXZvaWRpbmcgY29uZmxpY3RzIHdpdGggc2hhcmVkIHZhbGlkYXRpb24pXG5leHBvcnQgeyBcbiAgdmFsaWRhdGVEb2N0b3JCYXNpY0luZm9DcmVhdGUgYXMgdmFsaWRhdGVEb2N0b3JCYXNpY0luZm9DcmVhdGVMZWdhY3ksXG4gIHZhbGlkYXRlRG9jdG9yQmFzaWNJbmZvVXBkYXRlIGFzIHZhbGlkYXRlRG9jdG9yQmFzaWNJbmZvVXBkYXRlTGVnYWN5LFxuICB2YWxpZGF0ZVJldmlld0NyZWF0ZSxcbiAgdmFsaWRhdGVDb25zdWx0YXRpb25TZXJ2aWNlQ3JlYXRlLFxuICB2YWxpZGF0ZURvY3RvckF2YWlsYWJpbGl0eUNyZWF0ZSxcbiAgVmFsaWRhdGlvbkVycm9yXG59IGZyb20gJy4vdGhlcmFwaXN0LXZhbGlkYXRpb24nO1xuXG4vLyBFeHBvcnQgYWxsIHRyYW5zZm9ybWF0aW9uIHV0aWxpdGllc1xuZXhwb3J0ICogZnJvbSAnLi9kb2N0b3ItdHJhbnNmb3JtZXJzJztcblxuLy8gRXhwb3J0IGRhdGEgaW50ZWdyaXR5IGFuZCB0cmFuc2FjdGlvbiBzZXJ2aWNlcyAoYXZvaWRpbmcgVmFsaWRhdGlvblJlc3VsdCBjb25mbGljdClcbmV4cG9ydCB7IFxuICBEYXRhSW50ZWdyaXR5U2VydmljZSxcbiAgUmVmZXJlbnRpYWxJbnRlZ3JpdHlSZXN1bHQsXG4gIENhc2NhZGVEZWxldGVSZXN1bHQsXG4gIFZhbGlkYXRpb25SZXN1bHQgYXMgRGF0YUludGVncml0eVZhbGlkYXRpb25SZXN1bHRcbn0gZnJvbSAnLi9kYXRhLWludGVncml0eS1zZXJ2aWNlJztcbmV4cG9ydCAqIGZyb20gJy4vdHJhbnNhY3Rpb24tc2VydmljZSc7XG5leHBvcnQgKiBmcm9tICcuL2RvY3Rvci1vcGVyYXRpb25zLXNlcnZpY2UnO1xuZXhwb3J0ICogZnJvbSAnLi9kYXRhLWNvbnNpc3RlbmN5LXZhbGlkYXRvcic7XG5cbi8vIEV4cG9ydCBleGlzdGluZyBzaGFyZWQgdXRpbGl0aWVzXG5leHBvcnQgKiBmcm9tICcuL2xvZ2dlcic7Il19