"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MigrationValidationService = void 0;
const lib_dynamodb_1 = require("@aws-sdk/lib-dynamodb");
const logger_1 = require("../shared/logger");
const logger = new logger_1.Logger('MigrationValidationService');
/**
 * Migration validation service for comprehensive data consistency checks
 */
class MigrationValidationService {
    constructor(prisma, dynamoClient) {
        this.prisma = prisma;
        this.dynamoClient = dynamoClient;
    }
    /**
     * Validate all records for an API endpoint
     */
    async validateAllRecords(apiName, limit = 1000) {
        logger.info('Starting comprehensive validation', { apiName, limit });
        const validationStartTime = new Date().toISOString();
        const validationDetails = [];
        let validRecords = 0;
        let invalidRecords = 0;
        let recordsWithWarnings = 0;
        let criticalErrors = 0;
        try {
            // Get records from RDS
            const rdsRecords = await this.getRdsRecords(apiName, limit);
            for (const record of rdsRecords) {
                const validationResult = await this.validateRecord(apiName, record);
                validationDetails.push(validationResult);
                if (!validationResult.isValid) {
                    invalidRecords++;
                    criticalErrors += validationResult.errors.length;
                }
                else if (validationResult.warnings.length > 0) {
                    recordsWithWarnings++;
                }
                else {
                    validRecords++;
                }
            }
            const report = {
                apiName,
                timestamp: validationStartTime,
                totalRecords: rdsRecords.length,
                validRecords,
                invalidRecords,
                recordsWithWarnings,
                criticalErrors,
                validationDetails,
                summary: {
                    dataIntegrity: invalidRecords === 0,
                    schemaCompliance: this.checkSchemaCompliance(validationDetails),
                    referentialIntegrity: await this.checkReferentialIntegrity(apiName),
                    overallStatus: invalidRecords === 0
                        ? recordsWithWarnings === 0
                            ? 'passed'
                            : 'warnings'
                        : 'failed',
                },
            };
            logger.info('Validation completed', {
                apiName,
                validRecords,
                invalidRecords,
                recordsWithWarnings,
                overallStatus: report.summary.overallStatus,
            });
            return report;
        }
        catch (error) {
            logger.error('Validation failed', {
                apiName,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Validate a single record
     */
    async validateRecord(apiName, record) {
        const errors = [];
        const warnings = [];
        try {
            // Validate required fields
            const requiredFields = this.getRequiredFields(apiName);
            for (const field of requiredFields) {
                if (!(field in record) || record[field] === null || record[field] === undefined) {
                    errors.push({
                        field,
                        message: `Required field missing: ${field}`,
                        expectedValue: 'non-null value',
                        actualValue: record[field],
                    });
                }
            }
            // Validate field types
            const fieldTypes = this.getFieldTypes(apiName);
            for (const [field, expectedType] of Object.entries(fieldTypes)) {
                if (field in record && record[field] !== null) {
                    const actualType = typeof record[field];
                    if (actualType !== expectedType) {
                        warnings.push({
                            field,
                            message: `Type mismatch: expected ${expectedType}, got ${actualType}`,
                            value: record[field],
                        });
                    }
                }
            }
            // Validate field values
            const fieldValidations = this.getFieldValidations(apiName);
            for (const [field, validator] of Object.entries(fieldValidations)) {
                if (field in record && record[field] !== null) {
                    const validationError = validator(record[field]);
                    if (validationError) {
                        errors.push({
                            field,
                            message: validationError,
                            actualValue: record[field],
                        });
                    }
                }
            }
            // Check for DynamoDB consistency
            const dynamoRecord = await this.getDynamoRecord(apiName, record.id);
            if (!dynamoRecord) {
                warnings.push({
                    field: 'dynamodb_sync',
                    message: 'Record not found in DynamoDB - may not be synced yet',
                });
            }
            else {
                const syncErrors = this.validateDynamoSync(record, dynamoRecord);
                errors.push(...syncErrors);
            }
            return {
                recordId: record.id,
                isValid: errors.length === 0,
                errors,
                warnings,
            };
        }
        catch (error) {
            logger.error('Record validation error', {
                apiName,
                recordId: record.id,
                error: error instanceof Error ? error.message : String(error),
            });
            return {
                recordId: record.id,
                isValid: false,
                errors: [
                    {
                        field: 'validation_process',
                        message: `Validation error: ${error instanceof Error ? error.message : String(error)}`,
                    },
                ],
                warnings: [],
            };
        }
    }
    /**
     * Get required fields for an API
     */
    getRequiredFields(apiName) {
        const fieldMap = {
            users: ['id', 'email', 'role'],
            'therapist-profiles': ['id', 'userId', 'licenseNumber'],
            'client-profiles': ['id', 'userId'],
            appointments: ['id', 'therapistId', 'startTime', 'endTime'],
            'clinical-notes': ['id', 'appointmentId', 'content'],
            organizations: ['id', 'name'],
        };
        return fieldMap[apiName] || ['id'];
    }
    /**
     * Get expected field types for an API
     */
    getFieldTypes(apiName) {
        const typeMap = {
            users: {
                id: 'number',
                email: 'string',
                firstName: 'string',
                lastName: 'string',
                role: 'string',
                isActive: 'boolean',
            },
            'therapist-profiles': {
                id: 'number',
                userId: 'number',
                licenseNumber: 'string',
                specialties: 'object',
            },
            'client-profiles': {
                id: 'number',
                userId: 'number',
                medicalHistory: 'object',
            },
            appointments: {
                id: 'number',
                therapistId: 'number',
                startTime: 'object',
                endTime: 'object',
                status: 'string',
            },
            'clinical-notes': {
                id: 'number',
                appointmentId: 'number',
                content: 'string',
                noteType: 'string',
            },
            organizations: {
                id: 'number',
                name: 'string',
                isActive: 'boolean',
            },
        };
        return typeMap[apiName] || {};
    }
    /**
     * Get field validation functions for an API
     */
    getFieldValidations(apiName) {
        const validations = {
            users: {
                email: (value) => {
                    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
                    return emailRegex.test(value) ? null : 'Invalid email format';
                },
                role: (value) => {
                    const validRoles = ['therapist', 'client', 'admin'];
                    return validRoles.includes(value) ? null : `Invalid role: ${value}`;
                },
            },
            appointments: {
                status: (value) => {
                    const validStatuses = ['scheduled', 'confirmed', 'completed', 'cancelled'];
                    return validStatuses.includes(value) ? null : `Invalid status: ${value}`;
                },
            },
            'clinical-notes': {
                noteType: (value) => {
                    const validTypes = ['SOAP', 'DAP', 'progress_note'];
                    return validTypes.includes(value) ? null : `Invalid note type: ${value}`;
                },
            },
        };
        return validations[apiName] || {};
    }
    /**
     * Validate DynamoDB sync for a record
     */
    validateDynamoSync(rdsRecord, dynamoRecord) {
        const errors = [];
        const keyFields = ['id', 'email', 'status'];
        for (const field of keyFields) {
            if (field in rdsRecord && field in dynamoRecord) {
                const rdsValue = this.normalizeValue(rdsRecord[field]);
                const dynamoValue = this.normalizeValue(dynamoRecord[field]);
                if (rdsValue !== dynamoValue) {
                    errors.push({
                        field: `dynamodb_sync_${field}`,
                        message: `DynamoDB sync mismatch for field: ${field}`,
                        expectedValue: rdsValue,
                        actualValue: dynamoValue,
                    });
                }
            }
        }
        return errors;
    }
    /**
     * Check schema compliance across all records
     */
    checkSchemaCompliance(validationDetails) {
        const schemaErrors = validationDetails.filter((detail) => detail.errors.some((error) => error.field.includes('type') || error.field.includes('required')));
        return schemaErrors.length === 0;
    }
    /**
     * Check referential integrity
     */
    async checkReferentialIntegrity(apiName) {
        try {
            switch (apiName) {
                case 'therapist-profiles':
                    // Check that all therapist profiles have valid user references
                    const therapists = await this.prisma.therapistProfile.findMany({
                        include: { user: true },
                    });
                    return therapists.every((t) => t.user !== null);
                case 'client-profiles':
                    // Check that all client profiles have valid user references
                    const clients = await this.prisma.clientProfile.findMany({
                        include: { user: true },
                    });
                    return clients.every((c) => c.user !== null);
                case 'appointments':
                    // Check that all appointments have valid therapist and client references
                    const appointments = await this.prisma.appointment.findMany({
                        include: { therapist: true, client: true },
                    });
                    return appointments.every((a) => a.therapist !== null && a.client !== null);
                case 'clinical-notes':
                    // Check that all clinical notes have valid appointment references
                    const notes = await this.prisma.clinicalNote.findMany({
                        include: { appointment: true },
                    });
                    return notes.every((n) => n.appointment !== null);
                default:
                    return true;
            }
        }
        catch (error) {
            logger.error('Referential integrity check failed', {
                apiName,
                error: error instanceof Error ? error.message : String(error),
            });
            return false;
        }
    }
    /**
     * Get records from RDS
     */
    async getRdsRecords(apiName, limit) {
        try {
            switch (apiName) {
                case 'users':
                    return await this.prisma.user.findMany({ take: limit });
                case 'therapist-profiles':
                    return await this.prisma.therapistProfile.findMany({ take: limit });
                case 'client-profiles':
                    return await this.prisma.clientProfile.findMany({ take: limit });
                case 'appointments':
                    return await this.prisma.appointment.findMany({ take: limit });
                case 'clinical-notes':
                    return await this.prisma.clinicalNote.findMany({ take: limit });
                case 'organizations':
                    return await this.prisma.organization.findMany({ take: limit });
                default:
                    return [];
            }
        }
        catch (error) {
            logger.error('Failed to get RDS records', {
                apiName,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Get record from DynamoDB
     */
    async getDynamoRecord(apiName, recordId) {
        try {
            const tableName = this.getTableName(apiName);
            const result = await this.dynamoClient.send(new lib_dynamodb_1.ScanCommand({
                TableName: tableName,
                FilterExpression: 'id = :id',
                ExpressionAttributeValues: {
                    ':id': recordId,
                },
                Limit: 1,
            }));
            return result.Items?.[0] || null;
        }
        catch (error) {
            logger.warn('Failed to get DynamoDB record', {
                apiName,
                recordId,
                error: error instanceof Error ? error.message : String(error),
            });
            return null;
        }
    }
    /**
     * Normalize value for comparison
     */
    normalizeValue(value) {
        if (value === null || value === undefined) {
            return 'null';
        }
        if (value instanceof Date) {
            return value.toISOString();
        }
        if (typeof value === 'object') {
            return JSON.stringify(value);
        }
        return String(value);
    }
    /**
     * Get DynamoDB table name for API
     */
    getTableName(apiName) {
        const tableMap = {
            users: process.env.USERS_TABLE || 'users',
            'therapist-profiles': process.env.THERAPIST_PROFILES_TABLE || 'therapist-profiles',
            'client-profiles': process.env.CLIENT_PROFILES_TABLE || 'client-profiles',
            appointments: process.env.APPOINTMENTS_TABLE || 'appointments',
            'clinical-notes': process.env.CLINICAL_NOTES_TABLE || 'clinical-notes',
            organizations: process.env.ORGANIZATIONS_TABLE || 'organizations',
        };
        return tableMap[apiName] || apiName;
    }
}
exports.MigrationValidationService = MigrationValidationService;
//# sourceMappingURL=migration-validation-service.js.map