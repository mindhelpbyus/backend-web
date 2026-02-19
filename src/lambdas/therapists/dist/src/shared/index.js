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
//# sourceMappingURL=index.js.map