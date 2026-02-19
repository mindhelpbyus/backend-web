"use strict";
/**
 * Clinical Notes Lambda Configuration
 * Uses Prisma ORM with PostgreSQL (bedrockhealth schema)
 * No DynamoDB dependencies
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.VALID_DIAGNOSIS_CODES_PATTERN = exports.VALID_NOTE_TYPES = void 0;
exports.VALID_NOTE_TYPES = ['SOAP', 'DAP', 'progress_note'];
exports.VALID_DIAGNOSIS_CODES_PATTERN = /^[A-Z]\d{2}(\.\d{1,2})?$/; // ICD-10 format
//# sourceMappingURL=config.js.map