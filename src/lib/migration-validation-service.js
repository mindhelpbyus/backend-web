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
        var _a;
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
            return ((_a = result.Items) === null || _a === void 0 ? void 0 : _a[0]) || null;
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
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoibWlncmF0aW9uLXZhbGlkYXRpb24tc2VydmljZS5qcyIsInNvdXJjZVJvb3QiOiIiLCJzb3VyY2VzIjpbIm1pZ3JhdGlvbi12YWxpZGF0aW9uLXNlcnZpY2UudHMiXSwibmFtZXMiOltdLCJtYXBwaW5ncyI6Ijs7O0FBQ0Esd0RBQTRFO0FBQzVFLDZDQUEwQztBQUUxQyxNQUFNLE1BQU0sR0FBRyxJQUFJLGVBQU0sQ0FBQyw0QkFBNEIsQ0FBQyxDQUFDO0FBbUR4RDs7R0FFRztBQUNILE1BQWEsMEJBQTBCO0lBSXJDLFlBQVksTUFBb0IsRUFBRSxZQUFvQztRQUNwRSxJQUFJLENBQUMsTUFBTSxHQUFHLE1BQU0sQ0FBQztRQUNyQixJQUFJLENBQUMsWUFBWSxHQUFHLFlBQVksQ0FBQztJQUNuQyxDQUFDO0lBRUQ7O09BRUc7SUFDSCxLQUFLLENBQUMsa0JBQWtCLENBQ3RCLE9BQWUsRUFDZixRQUFnQixJQUFJO1FBRXBCLE1BQU0sQ0FBQyxJQUFJLENBQUMsbUNBQW1DLEVBQUUsRUFBRSxPQUFPLEVBQUUsS0FBSyxFQUFFLENBQUMsQ0FBQztRQUVyRSxNQUFNLG1CQUFtQixHQUFHLElBQUksSUFBSSxFQUFFLENBQUMsV0FBVyxFQUFFLENBQUM7UUFDckQsTUFBTSxpQkFBaUIsR0FBNkIsRUFBRSxDQUFDO1FBQ3ZELElBQUksWUFBWSxHQUFHLENBQUMsQ0FBQztRQUNyQixJQUFJLGNBQWMsR0FBRyxDQUFDLENBQUM7UUFDdkIsSUFBSSxtQkFBbUIsR0FBRyxDQUFDLENBQUM7UUFDNUIsSUFBSSxjQUFjLEdBQUcsQ0FBQyxDQUFDO1FBRXZCLElBQUksQ0FBQztZQUNILHVCQUF1QjtZQUN2QixNQUFNLFVBQVUsR0FBRyxNQUFNLElBQUksQ0FBQyxhQUFhLENBQUMsT0FBTyxFQUFFLEtBQUssQ0FBQyxDQUFDO1lBRTVELEtBQUssTUFBTSxNQUFNLElBQUksVUFBVSxFQUFFLENBQUM7Z0JBQ2hDLE1BQU0sZ0JBQWdCLEdBQUcsTUFBTSxJQUFJLENBQUMsY0FBYyxDQUFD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QUFDO0lBRUQ7O09BRUc7SUFDSyxjQUFjLENBQUMsS0FBVTtRQUMvQixJQUFJLEtBQUssS0FBSyxJQUFJLElBQUksS0FBSyxLQUFLLFNBQVMsRUFBRSxDQUFDO1lBQzFDLE9BQU8sTUFBTSxDQUFDO1FBQ2hCLENBQUM7UUFFRCxJQUFJLEtBQUssWUFBWSxJQUFJLEVBQUUsQ0FBQztZQUMxQixPQUFPLEtBQUssQ0FBQyxXQUFXLEVBQUUsQ0FBQztRQUM3QixDQUFDO1FBRUQsSUFBSSxPQUFPLEtBQUssS0FBSyxRQUFRLEVBQUUsQ0FBQztZQUM5QixPQUFPLElBQUksQ0FBQyxTQUFTLENBQUMsS0FBSyxDQUFDLENBQUM7UUFDL0IsQ0FBQztRQUVELE9BQU8sTUFBTSxDQUFDLEtBQUssQ0FBQyxDQUFDO0lBQ3ZCLENBQUM7SUFFRDs7T0FFRztJQUNLLFlBQVksQ0FBQyxPQUFlO1FBQ2xDLE1BQU0sUUFBUSxHQUEyQjtZQUN2QyxLQUFLLEVBQUUsT0FBTyxDQUFDLEdBQUcsQ0FBQyxXQUFXLElBQUksT0FBTztZQUN6QyxvQkFBb0IsRUFBRSxPQUFPLENBQUMsR0FBRyxDQUFDLHdCQUF3QixJQUFJLG9CQUFvQjtZQUNsRixpQkFBaUIsRUFBRSxPQUFPLENBQUMsR0FBRyxDQUFDLHFCQUFxQixJQUFJLGlCQUFpQjtZQUN6RSxZQUFZLEVBQUUsT0FBTyxDQUFDLEdBQUcsQ0FBQyxrQkFBa0IsSUFBSSxjQUFjO1lBQzlELGdCQUFnQixFQUFFLE9BQU8sQ0FBQyxHQUFHLENBQUMsb0JBQW9CLElBQUksZ0JBQWdCO1lBQ3RFLGFBQWEsRUFBRSxPQUFPLENBQUMsR0FBRyxDQUFDLG1CQUFtQixJQUFJLGVBQWU7U0FDbEUsQ0FBQztRQUVGLE9BQU8sUUFBUSxDQUFDLE9BQU8sQ0FBQyxJQUFJLE9BQU8sQ0FBQztJQUN0QyxDQUFDO0NBQ0Y7QUE3YkQsZ0VBNmJDIiwic291cmNlc0NvbnRlbnQiOlsiaW1wb3J0IHsgUHJpc21hQ2xpZW50IH0gZnJvbSAnQHByaXNtYS9jbGllbnQnO1xuaW1wb3J0IHsgRHluYW1vREJEb2N1bWVudENsaWVudCwgU2NhbkNvbW1hbmQgfSBmcm9tICdAYXdzLXNkay9saWItZHluYW1vZGInO1xuaW1wb3J0IHsgTG9nZ2VyIH0gZnJvbSAnLi4vc2hhcmVkL2xvZ2dlcic7XG5cbmNvbnN0IGxvZ2dlciA9IG5ldyBMb2dnZXIoJ01pZ3JhdGlvblZhbGlkYXRpb25TZXJ2aWNlJyk7XG5cbi8qKlxuICogRGV0YWlsZWQgdmFsaWRhdGlvbiByZXN1bHQgZm9yIGEgc2luZ2xlIHJlY29yZFxuICovXG5leHBvcnQgaW50ZXJmYWNlIFJlY29yZFZhbGlkYXRpb25SZXN1bHQge1xuICByZWNvcmRJZDogc3RyaW5nO1xuICBpc1ZhbGlkOiBib29sZWFuO1xuICBlcnJvcnM6IFZhbGlkYXRpb25FcnJvcltdO1xuICB3YXJuaW5nczogVmFsaWRhdGlvbldhcm5pbmdbXTtcbn1cblxuLyoqXG4gKiBWYWxpZGF0aW9uIGVycm9yXG4gKi9cbmV4cG9ydCBpbnRlcmZhY2UgVmFsaWRhdGlvbkVycm9yIHtcbiAgZmllbGQ6IHN0cmluZztcbiAgbWVzc2FnZTogc3RyaW5nO1xuICBleHBlY3RlZFZhbHVlPzogYW55O1xuICBhY3R1YWxWYWx1ZT86IGFueTtcbn1cblxuLyoqXG4gKiBWYWxpZGF0aW9uIHdhcm5pbmdcbiAqL1xuZXhwb3J0IGludGVyZmFjZSBWYWxpZGF0aW9uV2FybmluZyB7XG4gIGZpZWxkOiBzdHJpbmc7XG4gIG1lc3NhZ2U6IHN0cmluZztcbiAgdmFsdWU/OiBhbnk7XG59XG5cbi8qKlxuICogQ29tcHJlaGVuc2l2ZSB2YWxpZGF0aW9uIHJlcG9ydFxuICovXG5leHBvcnQgaW50ZXJmYWNlIFZhbGlkYXRpb25SZXBvcnQge1xuICBhcGlOYW1lOiBzdHJpbmc7XG4gIHRpbWVzdGFtcDogc3RyaW5nO1xuICB0b3RhbFJlY29yZHM6IG51bWJlcjtcbiAgdmFsaWRSZWNvcmRzOiBudW1iZXI7XG4gIGludmFsaWRSZWNvcmRzOiBudW1iZXI7XG4gIHJlY29yZHNXaXRoV2FybmluZ3M6IG51bWJlcjtcbiAgY3JpdGljYWxFcnJvcnM6IG51bWJlcjtcbiAgdmFsaWRhdGlvbkRldGFpbHM6IFJlY29yZFZhbGlkYXRpb25SZXN1bHRbXTtcbiAgc3VtbWFyeToge1xuICAgIGRhdGFJbnRlZ3JpdHk6IGJvb2xlYW47XG4gICAgc2NoZW1hQ29tcGxpYW5jZTogYm9vbGVhbjtcbiAgICByZWZlcmVudGlhbEludGVncml0eTogYm9vbGVhbjtcbiAgICBvdmVyYWxsU3RhdHVzOiAncGFzc2VkJyB8ICdmYWlsZWQnIHwgJ3dhcm5pbmdzJztcbiAgfTtcbn1cblxuLyoqXG4gKiBNaWdyYXRpb24gdmFsaWRhdGlvbiBzZXJ2aWNlIGZvciBjb21wcmVoZW5zaXZlIGRhdGEgY29uc2lzdGVuY3kgY2hlY2tzXG4gKi9cbmV4cG9ydCBjbGFzcyBNaWdyYXRpb25WYWxpZGF0aW9uU2VydmljZSB7XG4gIHByaXZhdGUgcHJpc21hOiBQcmlzbWFDbGllbnQ7XG4gIHByaXZhdGUgZHluYW1vQ2xpZW50OiBEeW5hbW9EQkRvY3VtZW50Q2xpZW50O1xuXG4gIGNvbnN0cnVjdG9yKHByaXNtYTogUHJpc21hQ2xpZW50LCBkeW5hbW9DbGllbnQ6IER5bmFtb0RCRG9jdW1lbnRDbGllbnQpIHtcbiAgICB0aGlzLnByaXNtYSA9IHByaXNtYTtcbiAgICB0aGlzLmR5bmFtb0NsaWVudCA9IGR5bmFtb0NsaWVudDtcbiAgfVxuXG4gIC8qKlxuICAgKiBWYWxpZGF0ZSBhbGwgcmVjb3JkcyBmb3IgYW4gQVBJIGVuZHBvaW50XG4gICAqL1xuICBhc3luYyB2YWxpZGF0ZUFsbFJlY29yZHMoXG4gICAgYXBpTmFtZTogc3RyaW5nLFxuICAgIGxpbWl0OiBudW1iZXIgPSAxMDAwXG4gICk6IFByb21pc2U8VmFsaWRhdGlvblJlcG9ydD4ge1xuICAgIGxvZ2dlci5pbmZvKCdTdGFydGluZyBjb21wcmVoZW5zaXZlIHZhbGlkYXRpb24nLCB7IGFwaU5hbWUsIGxpbWl0IH0pO1xuXG4gICAgY29uc3QgdmFsaWRhdGlvblN0YXJ0VGltZSA9IG5ldyBEYXRlKCkudG9JU09TdHJpbmcoKTtcbiAgICBjb25zdCB2YWxpZGF0aW9uRGV0YWlsczogUmVjb3JkVmFsaWRhdGlvblJlc3VsdFtdID0gW107XG4gICAgbGV0IHZhbGlkUmVjb3JkcyA9IDA7XG4gICAgbGV0IGludmFsaWRSZWNvcmRzID0gMDtcbiAgICBsZXQgcmVjb3Jkc1dpdGhXYXJuaW5ncyA9IDA7XG4gICAgbGV0IGNyaXRpY2FsRXJyb3JzID0gMDtcblxuICAgIHRyeSB7XG4gICAgICAvLyBHZXQgcmVjb3JkcyBmcm9tIFJEU1xuICAgICAgY29uc3QgcmRzUmVjb3JkcyA9IGF3YWl0IHRoaXMuZ2V0UmRzUmVjb3JkcyhhcGlOYW1lLCBsaW1pdCk7XG5cbiAgICAgIGZvciAoY29uc3QgcmVjb3JkIG9mIHJkc1JlY29yZHMpIHtcbiAgICAgICAgY29uc3QgdmFsaWRhdGlvblJlc3VsdCA9IGF3YWl0IHRoaXMudmFsaWRhdGVSZWNvcmQoYXBpTmFtZSwgcmVjb3JkKTtcblxuICAgICAgICB2YWxpZGF0aW9uRGV0YWlscy5wdXNoKHZhbGlkYXRpb25SZXN1bHQpO1xuXG4gICAgICAgIGlmICghdmFsaWRhdGlvblJlc3VsdC5pc1ZhbGlkKSB7XG4gICAgICAgICAgaW52YWxpZFJlY29yZHMrKztcbiAgICAgICAgICBjcml0aWNhbEVycm9ycyArPSB2YWxpZGF0aW9uUmVzdWx0LmVycm9ycy5sZW5ndGg7XG4gICAgICAgIH0gZWxzZSBpZiAodmFsaWRhdGlvblJlc3VsdC53YXJuaW5ncy5sZW5ndGggPiAwKSB7XG4gICAgICAgICAgcmVjb3Jkc1dpdGhXYXJuaW5ncysrO1xuICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgIHZhbGlkUmVjb3JkcysrO1xuICAgICAgICB9XG4gICAgICB9XG5cbiAgICAgIGNvbnN0IHJlcG9ydDogVmFsaWRhdGlvblJlcG9ydCA9IHtcbiAgICAgICAgYXBpTmFtZSxcbiAgICAgICAgdGltZXN0YW1wOiB2YWxpZGF0aW9uU3RhcnRUaW1lLFxuICAgICAgICB0b3RhbFJlY29yZHM6IHJkc1JlY29yZHMubGVuZ3RoLFxuICAgICAgICB2YWxpZFJlY29yZHMsXG4gICAgICAgIGludmFsaWRSZWNvcmRzLFxuICAgICAgICByZWNvcmRzV2l0aFdhcm5pbmdzLFxuICAgICAgICBjcml0aWNhbEVycm9ycyxcbiAgICAgICAgdmFsaWRhdGlvbkRldGFpbHMsXG4gICAgICAgIHN1bW1hcnk6IHtcbiAgICAgICAgICBkYXRhSW50ZWdyaXR5OiBpbnZhbGlkUmVjb3JkcyA9PT0gMCxcbiAgICAgICAgICBzY2hlbWFDb21wbGlhbmNlOiB0aGlzLmNoZWNrU2NoZW1hQ29tcGxpYW5jZSh2YWxpZGF0aW9uRGV0YWlscyksXG4gICAgICAgICAgcmVmZXJlbnRpYWxJbnRlZ3JpdHk6IGF3YWl0IHRoaXMuY2hlY2tSZWZlcmVudGlhbEludGVncml0eShhcGlOYW1lKSxcbiAgICAgICAgICBvdmVyYWxsU3RhdHVzOlxuICAgICAgICAgICAgaW52YWxpZFJlY29yZHMgPT09IDBcbiAgICAgICAgICAgICAgPyByZWNvcmRzV2l0aFdhcm5pbmdzID09PSAwXG4gICAgICAgICAgICAgICAgPyAncGFzc2VkJ1xuICAgICAgICAgICAgICAgIDogJ3dhcm5pbmdzJ1xuICAgICAgICAgICAgICA6ICdmYWlsZWQnLFxuICAgICAgICB9LFxuICAgICAgfTtcblxuICAgICAgbG9nZ2VyLmluZm8oJ1ZhbGlkYXRpb24gY29tcGxldGVkJywge1xuICAgICAgICBhcGlOYW1lLFxuICAgICAgICB2YWxpZFJlY29yZHMsXG4gICAgICAgIGludmFsaWRSZWNvcmRzLFxuICAgICAgICByZWNvcmRzV2l0aFdhcm5pbmdzLFxuICAgICAgICBvdmVyYWxsU3RhdHVzOiByZXBvcnQuc3VtbWFyeS5vdmVyYWxsU3RhdHVzLFxuICAgICAgfSk7XG5cbiAgICAgIHJldHVybiByZXBvcnQ7XG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIGxvZ2dlci5lcnJvcignVmFsaWRhdGlvbiBmYWlsZWQnLCB7XG4gICAgICAgIGFwaU5hbWUsXG4gICAgICAgIGVycm9yOiBlcnJvciBpbnN0YW5jZW9mIEVycm9yID8gZXJyb3IubWVzc2FnZSA6IFN0cmluZyhlcnJvciksXG4gICAgICB9KTtcbiAgICAgIHRocm93IGVycm9yO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBWYWxpZGF0ZSBhIHNpbmdsZSByZWNvcmRcbiAgICovXG4gIHByaXZhdGUgYXN5bmMgdmFsaWRhdGVSZWNvcmQoYXBpTmFtZTogc3RyaW5nLCByZWNvcmQ6IGFueSk6IFByb21pc2U8UmVjb3JkVmFsaWRhdGlvblJlc3VsdD4ge1xuICAgIGNvbnN0IGVycm9yczogVmFsaWRhdGlvbkVycm9yW10gPSBbXTtcbiAgICBjb25zdCB3YXJuaW5nczogVmFsaWRhdGlvbldhcm5pbmdbXSA9IFtdO1xuXG4gICAgdHJ5IHtcbiAgICAgIC8vIFZhbGlkYXRlIHJlcXVpcmVkIGZpZWxkc1xuICAgICAgY29uc3QgcmVxdWlyZWRGaWVsZHMgPSB0aGlzLmdldFJlcXVpcmVkRmllbGRzKGFwaU5hbWUpO1xuICAgICAgZm9yIChjb25zdCBmaWVsZCBvZiByZXF1aXJlZEZpZWxkcykge1xuICAgICAgICBpZiAoIShmaWVsZCBpbiByZWNvcmQpIHx8IHJlY29yZFtmaWVsZF0gPT09IG51bGwgfHwgcmVjb3JkW2ZpZWxkXSA9PT0gdW5kZWZpbmVkKSB7XG4gICAgICAgICAgZXJyb3JzLnB1c2goe1xuICAgICAgICAgICAgZmllbGQsXG4gICAgICAgICAgICBtZXNzYWdlOiBgUmVxdWlyZWQgZmllbGQgbWlzc2luZzogJHtmaWVsZH1gLFxuICAgICAgICAgICAgZXhwZWN0ZWRWYWx1ZTogJ25vbi1udWxsIHZhbHVlJyxcbiAgICAgICAgICAgIGFjdHVhbFZhbHVlOiByZWNvcmRbZmllbGRdLFxuICAgICAgICAgIH0pO1xuICAgICAgICB9XG4gICAgICB9XG5cbiAgICAgIC8vIFZhbGlkYXRlIGZpZWxkIHR5cGVzXG4gICAgICBjb25zdCBmaWVsZFR5cGVzID0gdGhpcy5nZXRGaWVsZFR5cGVzKGFwaU5hbWUpO1xuICAgICAgZm9yIChjb25zdCBbZmllbGQsIGV4cGVjdGVkVHlwZV0gb2YgT2JqZWN0LmVudHJpZXMoZmllbGRUeXBlcykpIHtcbiAgICAgICAgaWYgKGZpZWxkIGluIHJlY29yZCAmJiByZWNvcmRbZmllbGRdICE9PSBudWxsKSB7XG4gICAgICAgICAgY29uc3QgYWN0dWFsVHlwZSA9IHR5cGVvZiByZWNvcmRbZmllbGRdO1xuICAgICAgICAgIGlmIChhY3R1YWxUeXBlICE9PSBleHBlY3RlZFR5cGUpIHtcbiAgICAgICAgICAgIHdhcm5pbmdzLnB1c2goe1xuICAgICAgICAgICAgICBmaWVsZCxcbiAgICAgICAgICAgICAgbWVzc2FnZTogYFR5cGUgbWlzbWF0Y2g6IGV4cGVjdGVkICR7ZXhwZWN0ZWRUeXBlfSwgZ290ICR7YWN0dWFsVHlwZX1gLFxuICAgICAgICAgICAgICB2YWx1ZTogcmVjb3JkW2ZpZWxkXSxcbiAgICAgICAgICAgIH0pO1xuICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgfVxuXG4gICAgICAvLyBWYWxpZGF0ZSBmaWVsZCB2YWx1ZXNcbiAgICAgIGNvbnN0IGZpZWxkVmFsaWRhdGlvbnMgPSB0aGlzLmdldEZpZWxkVmFsaWRhdGlvbnMoYXBpTmFtZSk7XG4gICAgICBmb3IgKGNvbnN0IFtmaWVsZCwgdmFsaWRhdG9yXSBvZiBPYmplY3QuZW50cmllcyhmaWVsZFZhbGlkYXRpb25zKSkge1xuICAgICAgICBpZiAoZmllbGQgaW4gcmVjb3JkICYmIHJlY29yZFtmaWVsZF0gIT09IG51bGwpIHtcbiAgICAgICAgICBjb25zdCB2YWxpZGF0aW9uRXJyb3IgPSB2YWxpZGF0b3IocmVjb3JkW2ZpZWxkXSk7XG4gICAgICAgICAgaWYgKHZhbGlkYXRpb25FcnJvcikge1xuICAgICAgICAgICAgZXJyb3JzLnB1c2goe1xuICAgICAgICAgICAgICBmaWVsZCxcbiAgICAgICAgICAgICAgbWVzc2FnZTogdmFsaWRhdGlvbkVycm9yLFxuICAgICAgICAgICAgICBhY3R1YWxWYWx1ZTogcmVjb3JkW2ZpZWxkXSxcbiAgICAgICAgICAgIH0pO1xuICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgfVxuXG4gICAgICAvLyBDaGVjayBmb3IgRHluYW1vREIgY29uc2lzdGVuY3lcbiAgICAgIGNvbnN0IGR5bmFtb1JlY29yZCA9IGF3YWl0IHRoaXMuZ2V0RHluYW1vUmVjb3JkKGFwaU5hbWUsIHJlY29yZC5pZCk7XG4gICAgICBpZiAoIWR5bmFtb1JlY29yZCkge1xuICAgICAgICB3YXJuaW5ncy5wdXNoKHtcbiAgICAgICAgICBmaWVsZDogJ2R5bmFtb2RiX3N5bmMnLFxuICAgICAgICAgIG1lc3NhZ2U6ICdSZWNvcmQgbm90IGZvdW5kIGluIER5bmFtb0RCIC0gbWF5IG5vdCBiZSBzeW5jZWQgeWV0JyxcbiAgICAgICAgfSk7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICBjb25zdCBzeW5jRXJyb3JzID0gdGhpcy52YWxpZGF0ZUR5bmFtb1N5bmMocmVjb3JkLCBkeW5hbW9SZWNvcmQpO1xuICAgICAgICBlcnJvcnMucHVzaCguLi5zeW5jRXJyb3JzKTtcbiAgICAgIH1cblxuICAgICAgcmV0dXJuIHtcbiAgICAgICAgcmVjb3JkSWQ6IHJlY29yZC5pZCxcbiAgICAgICAgaXNWYWxpZDogZXJyb3JzLmxlbmd0aCA9PT0gMCxcbiAgICAgICAgZXJyb3JzLFxuICAgICAgICB3YXJuaW5ncyxcbiAgICAgIH07XG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIGxvZ2dlci5lcnJvcignUmVjb3JkIHZhbGlkYXRpb24gZXJyb3InLCB7XG4gICAgICAgIGFwaU5hbWUsXG4gICAgICAgIHJlY29yZElkOiByZWNvcmQuaWQsXG4gICAgICAgIGVycm9yOiBlcnJvciBpbnN0YW5jZW9mIEVycm9yID8gZXJyb3IubWVzc2FnZSA6IFN0cmluZyhlcnJvciksXG4gICAgICB9KTtcblxuICAgICAgcmV0dXJuIHtcbiAgICAgICAgcmVjb3JkSWQ6IHJlY29yZC5pZCxcbiAgICAgICAgaXNWYWxpZDogZmFsc2UsXG4gICAgICAgIGVycm9yczogW1xuICAgICAgICAgIHtcbiAgICAgICAgICAgIGZpZWxkOiAndmFsaWRhdGlvbl9wcm9jZXNzJyxcbiAgICAgICAgICAgIG1lc3NhZ2U6IGBWYWxpZGF0aW9uIGVycm9yOiAke2Vycm9yIGluc3RhbmNlb2YgRXJyb3IgPyBlcnJvci5tZXNzYWdlIDogU3RyaW5nKGVycm9yKX1gLFxuICAgICAgICAgIH0sXG4gICAgICAgIF0sXG4gICAgICAgIHdhcm5pbmdzOiBbXSxcbiAgICAgIH07XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEdldCByZXF1aXJlZCBmaWVsZHMgZm9yIGFuIEFQSVxuICAgKi9cbiAgcHJpdmF0ZSBnZXRSZXF1aXJlZEZpZWxkcyhhcGlOYW1lOiBzdHJpbmcpOiBzdHJpbmdbXSB7XG4gICAgY29uc3QgZmllbGRNYXA6IFJlY29yZDxzdHJpbmcsIHN0cmluZ1tdPiA9IHtcbiAgICAgIHVzZXJzOiBbJ2lkJywgJ2VtYWlsJywgJ3JvbGUnXSxcbiAgICAgICd0aGVyYXBpc3QtcHJvZmlsZXMnOiBbJ2lkJywgJ3VzZXJJZCcsICdsaWNlbnNlTnVtYmVyJ10sXG4gICAgICAnY2xpZW50LXByb2ZpbGVzJzogWydpZCcsICd1c2VySWQnXSxcbiAgICAgIGFwcG9pbnRtZW50czogWydpZCcsICd0aGVyYXBpc3RJZCcsICdzdGFydFRpbWUnLCAnZW5kVGltZSddLFxuICAgICAgJ2NsaW5pY2FsLW5vdGVzJzogWydpZCcsICdhcHBvaW50bWVudElkJywgJ2NvbnRlbnQnXSxcbiAgICAgIG9yZ2FuaXphdGlvbnM6IFsnaWQnLCAnbmFtZSddLFxuICAgIH07XG5cbiAgICByZXR1cm4gZmllbGRNYXBbYXBpTmFtZV0gfHwgWydpZCddO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldCBleHBlY3RlZCBmaWVsZCB0eXBlcyBmb3IgYW4gQVBJXG4gICAqL1xuICBwcml2YXRlIGdldEZpZWxkVHlwZXMoYXBpTmFtZTogc3RyaW5nKTogUmVjb3JkPHN0cmluZywgc3RyaW5nPiB7XG4gICAgY29uc3QgdHlwZU1hcDogUmVjb3JkPHN0cmluZywgUmVjb3JkPHN0cmluZywgc3RyaW5nPj4gPSB7XG4gICAgICB1c2Vyczoge1xuICAgICAgICBpZDogJ251bWJlcicsXG4gICAgICAgIGVtYWlsOiAnc3RyaW5nJyxcbiAgICAgICAgZmlyc3ROYW1lOiAnc3RyaW5nJyxcbiAgICAgICAgbGFzdE5hbWU6ICdzdHJpbmcnLFxuICAgICAgICByb2xlOiAnc3RyaW5nJyxcbiAgICAgICAgaXNBY3RpdmU6ICdib29sZWFuJyxcbiAgICAgIH0sXG4gICAgICAndGhlcmFwaXN0LXByb2ZpbGVzJzoge1xuICAgICAgICBpZDogJ251bWJlcicsXG4gICAgICAgIHVzZXJJZDogJ251bWJlcicsXG4gICAgICAgIGxpY2Vuc2VOdW1iZXI6ICdzdHJpbmcnLFxuICAgICAgICBzcGVjaWFsdGllczogJ29iamVjdCcsXG4gICAgICB9LFxuICAgICAgJ2NsaWVudC1wcm9maWxlcyc6IHtcbiAgICAgICAgaWQ6ICdudW1iZXInLFxuICAgICAgICB1c2VySWQ6ICdudW1iZXInLFxuICAgICAgICBtZWRpY2FsSGlzdG9yeTogJ29iamVjdCcsXG4gICAgICB9LFxuICAgICAgYXBwb2ludG1lbnRzOiB7XG4gICAgICAgIGlkOiAnbnVtYmVyJyxcbiAgICAgICAgdGhlcmFwaXN0SWQ6ICdudW1iZXInLFxuICAgICAgICBzdGFydFRpbWU6ICdvYmplY3QnLFxuICAgICAgICBlbmRUaW1lOiAnb2JqZWN0JyxcbiAgICAgICAgc3RhdHVzOiAnc3RyaW5nJyxcbiAgICAgIH0sXG4gICAgICAnY2xpbmljYWwtbm90ZXMnOiB7XG4gICAgICAgIGlkOiAnbnVtYmVyJyxcbiAgICAgICAgYXBwb2ludG1lbnRJZDogJ251bWJlcicsXG4gICAgICAgIGNvbnRlbnQ6ICdzdHJpbmcnLFxuICAgICAgICBub3RlVHlwZTogJ3N0cmluZycsXG4gICAgICB9LFxuICAgICAgb3JnYW5pemF0aW9uczoge1xuICAgICAgICBpZDogJ251bWJlcicsXG4gICAgICAgIG5hbWU6ICdzdHJpbmcnLFxuICAgICAgICBpc0FjdGl2ZTogJ2Jvb2xlYW4nLFxuICAgICAgfSxcbiAgICB9O1xuXG4gICAgcmV0dXJuIHR5cGVNYXBbYXBpTmFtZV0gfHwge307XG4gIH1cblxuICAvKipcbiAgICogR2V0IGZpZWxkIHZhbGlkYXRpb24gZnVuY3Rpb25zIGZvciBhbiBBUElcbiAgICovXG4gIHByaXZhdGUgZ2V0RmllbGRWYWxpZGF0aW9ucyhhcGlOYW1lOiBzdHJpbmcpOiBSZWNvcmQ8c3RyaW5nLCAodmFsdWU6IGFueSkgPT4gc3RyaW5nIHwgbnVsbD4ge1xuICAgIGNvbnN0IHZhbGlkYXRpb25zOiBSZWNvcmQ8c3RyaW5nLCBSZWNvcmQ8c3RyaW5nLCAodmFsdWU6IGFueSkgPT4gc3RyaW5nIHwgbnVsbD4+ID0ge1xuICAgICAgdXNlcnM6IHtcbiAgICAgICAgZW1haWw6ICh2YWx1ZSkgPT4ge1xuICAgICAgICAgIGNvbnN0IGVtYWlsUmVnZXggPSAvXlteXFxzQF0rQFteXFxzQF0rXFwuW15cXHNAXSskLztcbiAgICAgICAgICByZXR1cm4gZW1haWxSZWdleC50ZXN0KHZhbHVlKSA/IG51bGwgOiAnSW52YWxpZCBlbWFpbCBmb3JtYXQnO1xuICAgICAgICB9LFxuICAgICAgICByb2xlOiAodmFsdWUpID0+IHtcbiAgICAgICAgICBjb25zdCB2YWxpZFJvbGVzID0gWyd0aGVyYXBpc3QnLCAnY2xpZW50JywgJ2FkbWluJ107XG4gICAgICAgICAgcmV0dXJuIHZhbGlkUm9sZXMuaW5jbHVkZXModmFsdWUpID8gbnVsbCA6IGBJbnZhbGlkIHJvbGU6ICR7dmFsdWV9YDtcbiAgICAgICAgfSxcbiAgICAgIH0sXG4gICAgICBhcHBvaW50bWVudHM6IHtcbiAgICAgICAgc3RhdHVzOiAodmFsdWUpID0+IHtcbiAgICAgICAgICBjb25zdCB2YWxpZFN0YXR1c2VzID0gWydzY2hlZHVsZWQnLCAnY29uZmlybWVkJywgJ2NvbXBsZXRlZCcsICdjYW5jZWxsZWQnXTtcbiAgICAgICAgICByZXR1cm4gdmFsaWRTdGF0dXNlcy5pbmNsdWRlcyh2YWx1ZSkgPyBudWxsIDogYEludmFsaWQgc3RhdHVzOiAke3ZhbHVlfWA7XG4gICAgICAgIH0sXG4gICAgICB9LFxuICAgICAgJ2NsaW5pY2FsLW5vdGVzJzoge1xuICAgICAgICBub3RlVHlwZTogKHZhbHVlKSA9PiB7XG4gICAgICAgICAgY29uc3QgdmFsaWRUeXBlcyA9IFsnU09BUCcsICdEQVAnLCAncHJvZ3Jlc3Nfbm90ZSddO1xuICAgICAgICAgIHJldHVybiB2YWxpZFR5cGVzLmluY2x1ZGVzKHZhbHVlKSA/IG51bGwgOiBgSW52YWxpZCBub3RlIHR5cGU6ICR7dmFsdWV9YDtcbiAgICAgICAgfSxcbiAgICAgIH0sXG4gICAgfTtcblxuICAgIHJldHVybiB2YWxpZGF0aW9uc1thcGlOYW1lXSB8fCB7fTtcbiAgfVxuXG4gIC8qKlxuICAgKiBWYWxpZGF0ZSBEeW5hbW9EQiBzeW5jIGZvciBhIHJlY29yZFxuICAgKi9cbiAgcHJpdmF0ZSB2YWxpZGF0ZUR5bmFtb1N5bmMocmRzUmVjb3JkOiBhbnksIGR5bmFtb1JlY29yZDogYW55KTogVmFsaWRhdGlvbkVycm9yW10ge1xuICAgIGNvbnN0IGVycm9yczogVmFsaWRhdGlvbkVycm9yW10gPSBbXTtcbiAgICBjb25zdCBrZXlGaWVsZHMgPSBbJ2lkJywgJ2VtYWlsJywgJ3N0YXR1cyddO1xuXG4gICAgZm9yIChjb25zdCBmaWVsZCBvZiBrZXlGaWVsZHMpIHtcbiAgICAgIGlmIChmaWVsZCBpbiByZHNSZWNvcmQgJiYgZmllbGQgaW4gZHluYW1vUmVjb3JkKSB7XG4gICAgICAgIGNvbnN0IHJkc1ZhbHVlID0gdGhpcy5ub3JtYWxpemVWYWx1ZShyZHNSZWNvcmRbZmllbGRdKTtcbiAgICAgICAgY29uc3QgZHluYW1vVmFsdWUgPSB0aGlzLm5vcm1hbGl6ZVZhbHVlKGR5bmFtb1JlY29yZFtmaWVsZF0pO1xuXG4gICAgICAgIGlmIChyZHNWYWx1ZSAhPT0gZHluYW1vVmFsdWUpIHtcbiAgICAgICAgICBlcnJvcnMucHVzaCh7XG4gICAgICAgICAgICBmaWVsZDogYGR5bmFtb2RiX3N5bmNfJHtmaWVsZH1gLFxuICAgICAgICAgICAgbWVzc2FnZTogYER5bmFtb0RCIHN5bmMgbWlzbWF0Y2ggZm9yIGZpZWxkOiAke2ZpZWxkfWAsXG4gICAgICAgICAgICBleHBlY3RlZFZhbHVlOiByZHNWYWx1ZSxcbiAgICAgICAgICAgIGFjdHVhbFZhbHVlOiBkeW5hbW9WYWx1ZSxcbiAgICAgICAgICB9KTtcbiAgICAgICAgfVxuICAgICAgfVxuICAgIH1cblxuICAgIHJldHVybiBlcnJvcnM7XG4gIH1cblxuICAvKipcbiAgICogQ2hlY2sgc2NoZW1hIGNvbXBsaWFuY2UgYWNyb3NzIGFsbCByZWNvcmRzXG4gICAqL1xuICBwcml2YXRlIGNoZWNrU2NoZW1hQ29tcGxpYW5jZSh2YWxpZGF0aW9uRGV0YWlsczogUmVjb3JkVmFsaWRhdGlvblJlc3VsdFtdKTogYm9vbGVhbiB7XG4gICAgY29uc3Qgc2NoZW1hRXJyb3JzID0gdmFsaWRhdGlvbkRldGFpbHMuZmlsdGVyKChkZXRhaWwpID0+XG4gICAgICBkZXRhaWwuZXJyb3JzLnNvbWUoKGVycm9yKSA9PiBlcnJvci5maWVsZC5pbmNsdWRlcygndHlwZScpIHx8IGVycm9yLmZpZWxkLmluY2x1ZGVzKCdyZXF1aXJlZCcpKVxuICAgICk7XG5cbiAgICByZXR1cm4gc2NoZW1hRXJyb3JzLmxlbmd0aCA9PT0gMDtcbiAgfVxuXG4gIC8qKlxuICAgKiBDaGVjayByZWZlcmVudGlhbCBpbnRlZ3JpdHlcbiAgICovXG4gIHByaXZhdGUgYXN5bmMgY2hlY2tSZWZlcmVudGlhbEludGVncml0eShhcGlOYW1lOiBzdHJpbmcpOiBQcm9taXNlPGJvb2xlYW4+IHtcbiAgICB0cnkge1xuICAgICAgc3dpdGNoIChhcGlOYW1lKSB7XG4gICAgICAgIGNhc2UgJ3RoZXJhcGlzdC1wcm9maWxlcyc6XG4gICAgICAgICAgLy8gQ2hlY2sgdGhhdCBhbGwgdGhlcmFwaXN0IHByb2ZpbGVzIGhhdmUgdmFsaWQgdXNlciByZWZlcmVuY2VzXG4gICAgICAgICAgY29uc3QgdGhlcmFwaXN0cyA9IGF3YWl0IHRoaXMucHJpc21hLnRoZXJhcGlzdFByb2ZpbGUuZmluZE1hbnkoe1xuICAgICAgICAgICAgaW5jbHVkZTogeyB1c2VyOiB0cnVlIH0sXG4gICAgICAgICAgfSk7XG4gICAgICAgICAgcmV0dXJuIHRoZXJhcGlzdHMuZXZlcnkoKHQpID0+IHQudXNlciAhPT0gbnVsbCk7XG5cbiAgICAgICAgY2FzZSAnY2xpZW50LXByb2ZpbGVzJzpcbiAgICAgICAgICAvLyBDaGVjayB0aGF0IGFsbCBjbGllbnQgcHJvZmlsZXMgaGF2ZSB2YWxpZCB1c2VyIHJlZmVyZW5jZXNcbiAgICAgICAgICBjb25zdCBjbGllbnRzID0gYXdhaXQgdGhpcy5wcmlzbWEuY2xpZW50UHJvZmlsZS5maW5kTWFueSh7XG4gICAgICAgICAgICBpbmNsdWRlOiB7IHVzZXI6IHRydWUgfSxcbiAgICAgICAgICB9KTtcbiAgICAgICAgICByZXR1cm4gY2xpZW50cy5ldmVyeSgoYykgPT4gYy51c2VyICE9PSBudWxsKTtcblxuICAgICAgICBjYXNlICdhcHBvaW50bWVudHMnOlxuICAgICAgICAgIC8vIENoZWNrIHRoYXQgYWxsIGFwcG9pbnRtZW50cyBoYXZlIHZhbGlkIHRoZXJhcGlzdCBhbmQgY2xpZW50IHJlZmVyZW5jZXNcbiAgICAgICAgICBjb25zdCBhcHBvaW50bWVudHMgPSBhd2FpdCB0aGlzLnByaXNtYS5hcHBvaW50bWVudC5maW5kTWFueSh7XG4gICAgICAgICAgICBpbmNsdWRlOiB7IHRoZXJhcGlzdDogdHJ1ZSwgY2xpZW50OiB0cnVlIH0sXG4gICAgICAgICAgfSk7XG4gICAgICAgICAgcmV0dXJuIGFwcG9pbnRtZW50cy5ldmVyeSgoYSkgPT4gYS50aGVyYXBpc3QgIT09IG51bGwgJiYgYS5jbGllbnQgIT09IG51bGwpO1xuXG4gICAgICAgIGNhc2UgJ2NsaW5pY2FsLW5vdGVzJzpcbiAgICAgICAgICAvLyBDaGVjayB0aGF0IGFsbCBjbGluaWNhbCBub3RlcyBoYXZlIHZhbGlkIGFwcG9pbnRtZW50IHJlZmVyZW5jZXNcbiAgICAgICAgICBjb25zdCBub3RlcyA9IGF3YWl0IHRoaXMucHJpc21hLmNsaW5pY2FsTm90ZS5maW5kTWFueSh7XG4gICAgICAgICAgICBpbmNsdWRlOiB7IGFwcG9pbnRtZW50OiB0cnVlIH0sXG4gICAgICAgICAgfSk7XG4gICAgICAgICAgcmV0dXJuIG5vdGVzLmV2ZXJ5KChuKSA9PiBuLmFwcG9pbnRtZW50ICE9PSBudWxsKTtcblxuICAgICAgICBkZWZhdWx0OlxuICAgICAgICAgIHJldHVybiB0cnVlO1xuICAgICAgfVxuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBsb2dnZXIuZXJyb3IoJ1JlZmVyZW50aWFsIGludGVncml0eSBjaGVjayBmYWlsZWQnLCB7XG4gICAgICAgIGFwaU5hbWUsXG4gICAgICAgIGVycm9yOiBlcnJvciBpbnN0YW5jZW9mIEVycm9yID8gZXJyb3IubWVzc2FnZSA6IFN0cmluZyhlcnJvciksXG4gICAgICB9KTtcbiAgICAgIHJldHVybiBmYWxzZTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogR2V0IHJlY29yZHMgZnJvbSBSRFNcbiAgICovXG4gIHByaXZhdGUgYXN5bmMgZ2V0UmRzUmVjb3JkcyhhcGlOYW1lOiBzdHJpbmcsIGxpbWl0OiBudW1iZXIpOiBQcm9taXNlPGFueVtdPiB7XG4gICAgdHJ5IHtcbiAgICAgIHN3aXRjaCAoYXBpTmFtZSkge1xuICAgICAgICBjYXNlICd1c2Vycyc6XG4gICAgICAgICAgcmV0dXJuIGF3YWl0IHRoaXMucHJpc21hLnVzZXIuZmluZE1hbnkoeyB0YWtlOiBsaW1pdCB9KTtcbiAgICAgICAgY2FzZSAndGhlcmFwaXN0LXByb2ZpbGVzJzpcbiAgICAgICAgICByZXR1cm4gYXdhaXQgdGhpcy5wcmlzbWEudGhlcmFwaXN0UHJvZmlsZS5maW5kTWFueSh7IHRha2U6IGxpbWl0IH0pO1xuICAgICAgICBjYXNlICdjbGllbnQtcHJvZmlsZXMnOlxuICAgICAgICAgIHJldHVybiBhd2FpdCB0aGlzLnByaXNtYS5jbGllbnRQcm9maWxlLmZpbmRNYW55KHsgdGFrZTogbGltaXQgfSk7XG4gICAgICAgIGNhc2UgJ2FwcG9pbnRtZW50cyc6XG4gICAgICAgICAgcmV0dXJuIGF3YWl0IHRoaXMucHJpc21hLmFwcG9pbnRtZW50LmZpbmRNYW55KHsgdGFrZTogbGltaXQgfSk7XG4gICAgICAgIGNhc2UgJ2NsaW5pY2FsLW5vdGVzJzpcbiAgICAgICAgICByZXR1cm4gYXdhaXQgdGhpcy5wcmlzbWEuY2xpbmljYWxOb3RlLmZpbmRNYW55KHsgdGFrZTogbGltaXQgfSk7XG4gICAgICAgIGNhc2UgJ29yZ2FuaXphdGlvbnMnOlxuICAgICAgICAgIHJldHVybiBhd2FpdCB0aGlzLnByaXNtYS5vcmdhbml6YXRpb24uZmluZE1hbnkoeyB0YWtlOiBsaW1pdCB9KTtcbiAgICAgICAgZGVmYXVsdDpcbiAgICAgICAgICByZXR1cm4gW107XG4gICAgICB9XG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIGxvZ2dlci5lcnJvcignRmFpbGVkIHRvIGdldCBSRFMgcmVjb3JkcycsIHtcbiAgICAgICAgYXBpTmFtZSxcbiAgICAgICAgZXJyb3I6IGVycm9yIGluc3RhbmNlb2YgRXJyb3IgPyBlcnJvci5tZXNzYWdlIDogU3RyaW5nKGVycm9yKSxcbiAgICAgIH0pO1xuICAgICAgdGhyb3cgZXJyb3I7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEdldCByZWNvcmQgZnJvbSBEeW5hbW9EQlxuICAgKi9cbiAgcHJpdmF0ZSBhc3luYyBnZXREeW5hbW9SZWNvcmQoYXBpTmFtZTogc3RyaW5nLCByZWNvcmRJZDogc3RyaW5nKTogUHJvbWlzZTxhbnkgfCBudWxsPiB7XG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IHRhYmxlTmFtZSA9IHRoaXMuZ2V0VGFibGVOYW1lKGFwaU5hbWUpO1xuXG4gICAgICBjb25zdCByZXN1bHQgPSBhd2FpdCB0aGlzLmR5bmFtb0NsaWVudC5zZW5kKFxuICAgICAgICBuZXcgU2NhbkNvbW1hbmQoe1xuICAgICAgICAgIFRhYmxlTmFtZTogdGFibGVOYW1lLFxuICAgICAgICAgIEZpbHRlckV4cHJlc3Npb246ICdpZCA9IDppZCcsXG4gICAgICAgICAgRXhwcmVzc2lvbkF0dHJpYnV0ZVZhbHVlczoge1xuICAgICAgICAgICAgJzppZCc6IHJlY29yZElkLFxuICAgICAgICAgIH0sXG4gICAgICAgICAgTGltaXQ6IDEsXG4gICAgICAgIH0pXG4gICAgICApO1xuXG4gICAgICByZXR1cm4gcmVzdWx0Lkl0ZW1zPy5bMF0gfHwgbnVsbDtcbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgbG9nZ2VyLndhcm4oJ0ZhaWxlZCB0byBnZXQgRHluYW1vREIgcmVjb3JkJywge1xuICAgICAgICBhcGlOYW1lLFxuICAgICAgICByZWNvcmRJZCxcbiAgICAgICAgZXJyb3I6IGVycm9yIGluc3RhbmNlb2YgRXJyb3IgPyBlcnJvci5tZXNzYWdlIDogU3RyaW5nKGVycm9yKSxcbiAgICAgIH0pO1xuICAgICAgcmV0dXJuIG51bGw7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIE5vcm1hbGl6ZSB2YWx1ZSBmb3IgY29tcGFyaXNvblxuICAgKi9cbiAgcHJpdmF0ZSBub3JtYWxpemVWYWx1ZSh2YWx1ZTogYW55KTogc3RyaW5nIHtcbiAgICBpZiAodmFsdWUgPT09IG51bGwgfHwgdmFsdWUgPT09IHVuZGVmaW5lZCkge1xuICAgICAgcmV0dXJuICdudWxsJztcbiAgICB9XG5cbiAgICBpZiAodmFsdWUgaW5zdGFuY2VvZiBEYXRlKSB7XG4gICAgICByZXR1cm4gdmFsdWUudG9JU09TdHJpbmcoKTtcbiAgICB9XG5cbiAgICBpZiAodHlwZW9mIHZhbHVlID09PSAnb2JqZWN0Jykge1xuICAgICAgcmV0dXJuIEpTT04uc3RyaW5naWZ5KHZhbHVlKTtcbiAgICB9XG5cbiAgICByZXR1cm4gU3RyaW5nKHZhbHVlKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXQgRHluYW1vREIgdGFibGUgbmFtZSBmb3IgQVBJXG4gICAqL1xuICBwcml2YXRlIGdldFRhYmxlTmFtZShhcGlOYW1lOiBzdHJpbmcpOiBzdHJpbmcge1xuICAgIGNvbnN0IHRhYmxlTWFwOiBSZWNvcmQ8c3RyaW5nLCBzdHJpbmc+ID0ge1xuICAgICAgdXNlcnM6IHByb2Nlc3MuZW52LlVTRVJTX1RBQkxFIHx8ICd1c2VycycsXG4gICAgICAndGhlcmFwaXN0LXByb2ZpbGVzJzogcHJvY2Vzcy5lbnYuVEhFUkFQSVNUX1BST0ZJTEVTX1RBQkxFIHx8ICd0aGVyYXBpc3QtcHJvZmlsZXMnLFxuICAgICAgJ2NsaWVudC1wcm9maWxlcyc6IHByb2Nlc3MuZW52LkNMSUVOVF9QUk9GSUxFU19UQUJMRSB8fCAnY2xpZW50LXByb2ZpbGVzJyxcbiAgICAgIGFwcG9pbnRtZW50czogcHJvY2Vzcy5lbnYuQVBQT0lOVE1FTlRTX1RBQkxFIHx8ICdhcHBvaW50bWVudHMnLFxuICAgICAgJ2NsaW5pY2FsLW5vdGVzJzogcHJvY2Vzcy5lbnYuQ0xJTklDQUxfTk9URVNfVEFCTEUgfHwgJ2NsaW5pY2FsLW5vdGVzJyxcbiAgICAgIG9yZ2FuaXphdGlvbnM6IHByb2Nlc3MuZW52Lk9SR0FOSVpBVElPTlNfVEFCTEUgfHwgJ29yZ2FuaXphdGlvbnMnLFxuICAgIH07XG5cbiAgICByZXR1cm4gdGFibGVNYXBbYXBpTmFtZV0gfHwgYXBpTmFtZTtcbiAgfVxufVxuIl19