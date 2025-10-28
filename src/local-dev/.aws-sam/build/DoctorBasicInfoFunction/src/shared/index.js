"use strict";
/**
 * Shared Doctor Schema Module
 *
 * This module exports all doctor-related schemas, validation functions,
 * and transformation utilities for the normalized doctor database structure.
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
// Export all schema types and interfaces
__exportStar(require("./doctor-schemas"), exports);
// Export all validation functions and utilities
__exportStar(require("./doctor-validation"), exports);
// Export all transformation utilities
__exportStar(require("./doctor-transformers"), exports);
// Export data integrity and transaction services
__exportStar(require("./data-integrity-service"), exports);
__exportStar(require("./transaction-service"), exports);
__exportStar(require("./doctor-operations-service"), exports);
__exportStar(require("./data-consistency-validator"), exports);
// Export existing shared utilities
__exportStar(require("./logger"), exports);
//# sourceMappingURL=index.js.map