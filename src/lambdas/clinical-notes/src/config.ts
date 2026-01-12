/**
 * Clinical Notes Lambda Configuration
 * Uses Prisma ORM with PostgreSQL (bedrockhealth schema)
 * No DynamoDB dependencies
 */

export const VALID_NOTE_TYPES = ['SOAP', 'DAP', 'progress_note'];
export const VALID_DIAGNOSIS_CODES_PATTERN = /^[A-Z]\d{2}(\.\d{1,2})?$/; // ICD-10 format
