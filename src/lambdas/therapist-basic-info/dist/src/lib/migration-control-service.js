"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MigrationControlService = void 0;
const lib_dynamodb_1 = require("@aws-sdk/lib-dynamodb");
const logger_1 = require("../shared/logger");
const logger = new logger_1.Logger('MigrationControlService');
/**
 * Migration control service for managing API-wise migration from DynamoDB to RDS
 * Provides per-endpoint status tracking, rollback procedures, and consistency validation
 */
class MigrationControlService {
    constructor(prisma, dynamoClient, featureFlagService, statusTableName = 'migration-status', rollbackTableName = 'migration-rollbacks') {
        this.prisma = prisma;
        this.dynamoClient = dynamoClient;
        this.featureFlagService = featureFlagService;
        this.statusTableName = statusTableName;
        this.rollbackTableName = rollbackTableName;
    }
    /**
     * Initialize migration status for an API endpoint
     */
    async initializeMigrationStatus(apiName) {
        const status = {
            apiName,
            status: 'not_started',
            migratedToRds: false,
            lastModified: new Date().toISOString(),
            dataValidationStatus: 'pending',
            consistencyChecksPassed: 0,
            consistencyChecksFailed: 0,
        };
        try {
            await this.dynamoClient.send(new lib_dynamodb_1.PutCommand({
                TableName: this.statusTableName,
                Item: {
                    ...status,
                    apiName,
                },
            }));
            logger.info('Migration status initialized', { apiName });
            return status;
        }
        catch (error) {
            logger.error('Failed to initialize migration status', {
                apiName,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Get migration status for an API endpoint
     */
    async getMigrationStatus(apiName) {
        try {
            const result = await this.dynamoClient.send(new lib_dynamodb_1.GetCommand({
                TableName: this.statusTableName,
                Key: { apiName },
            }));
            if (!result.Item) {
                logger.warn('Migration status not found', { apiName });
                return null;
            }
            return result.Item;
        }
        catch (error) {
            logger.error('Failed to get migration status', {
                apiName,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Get migration status for all APIs
     */
    async getAllMigrationStatuses() {
        try {
            const apis = [
                'users',
                'therapist-profiles',
                'client-profiles',
                'appointments',
                'clinical-notes',
                'organizations',
                'therapist-basic-info',
                'therapist-profile',
                'consultation-services',
                'therapist-availability',
            ];
            const statuses = [];
            for (const api of apis) {
                const status = await this.getMigrationStatus(api);
                if (status) {
                    statuses.push(status);
                }
            }
            return statuses;
        }
        catch (error) {
            logger.error('Failed to get all migration statuses', {
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Update migration status for an API endpoint
     */
    async updateMigrationStatus(apiName, updates) {
        try {
            const currentStatus = await this.getMigrationStatus(apiName);
            if (!currentStatus) {
                throw new Error(`Migration status not found for API: ${apiName}`);
            }
            const updatedStatus = {
                ...currentStatus,
                ...updates,
                lastModified: new Date().toISOString(),
            };
            await this.dynamoClient.send(new lib_dynamodb_1.PutCommand({
                TableName: this.statusTableName,
                Item: {
                    ...updatedStatus,
                    apiName,
                },
            }));
            logger.info('Migration status updated', {
                apiName,
                updates,
            });
            return updatedStatus;
        }
        catch (error) {
            logger.error('Failed to update migration status', {
                apiName,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Start migration for an API endpoint
     */
    async startMigration(apiName) {
        logger.info('Starting migration', { apiName });
        return await this.updateMigrationStatus(apiName, {
            status: 'in_progress',
            startTime: new Date().toISOString(),
        });
    }
    /**
     * Complete migration for an API endpoint
     */
    async completeMigration(apiName) {
        logger.info('Completing migration', { apiName });
        return await this.updateMigrationStatus(apiName, {
            status: 'completed',
            migratedToRds: true,
            completionTime: new Date().toISOString(),
        });
    }
    /**
     * Mark migration as failed
     */
    async failMigration(apiName, errorMessage) {
        logger.error('Migration failed', { apiName, errorMessage });
        return await this.updateMigrationStatus(apiName, {
            status: 'failed',
            errorMessage,
        });
    }
    /**
     * Initiate rollback for an API endpoint
     */
    async initiateRollback(apiName, reason) {
        const rollbackId = `rollback-${apiName}-${Date.now()}`;
        const procedure = {
            apiName,
            rollbackId,
            initiatedAt: new Date().toISOString(),
            status: 'pending',
            reason,
        };
        try {
            await this.dynamoClient.send(new lib_dynamodb_1.PutCommand({
                TableName: this.rollbackTableName,
                Item: procedure,
            }));
            logger.info('Rollback initiated', {
                apiName,
                rollbackId,
                reason,
            });
            return procedure;
        }
        catch (error) {
            logger.error('Failed to initiate rollback', {
                apiName,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Execute rollback for an API endpoint
     */
    async executeRollback(rollbackId) {
        try {
            // Get rollback procedure
            const result = await this.dynamoClient.send(new lib_dynamodb_1.GetCommand({
                TableName: this.rollbackTableName,
                Key: { rollbackId },
            }));
            if (!result.Item) {
                throw new Error(`Rollback procedure not found: ${rollbackId}`);
            }
            const procedure = result.Item;
            logger.info('Executing rollback', {
                rollbackId,
                apiName: procedure.apiName,
            });
            // Update rollback status to in_progress
            const updatedProcedure = {
                ...procedure,
                status: 'in_progress',
            };
            await this.dynamoClient.send(new lib_dynamodb_1.PutCommand({
                TableName: this.rollbackTableName,
                Item: updatedProcedure,
            }));
            // Disable RDS for this API
            this.featureFlagService.setFlag(`${procedure.apiName}-rds`, false);
            logger.info('Rollback executed', {
                rollbackId,
                apiName: procedure.apiName,
            });
            // Update rollback status to completed
            const completedProcedure = {
                ...updatedProcedure,
                status: 'completed',
                completedAt: new Date().toISOString(),
            };
            await this.dynamoClient.send(new lib_dynamodb_1.PutCommand({
                TableName: this.rollbackTableName,
                Item: completedProcedure,
            }));
            // Update migration status
            await this.updateMigrationStatus(procedure.apiName, {
                status: 'rolled_back',
                migratedToRds: false,
            });
            return completedProcedure;
        }
        catch (error) {
            logger.error('Failed to execute rollback', {
                rollbackId,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Get rollback procedure
     */
    async getRollbackProcedure(rollbackId) {
        try {
            const result = await this.dynamoClient.send(new lib_dynamodb_1.GetCommand({
                TableName: this.rollbackTableName,
                Key: { rollbackId },
            }));
            return result.Item;
        }
        catch (error) {
            logger.error('Failed to get rollback procedure', {
                rollbackId,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Validate data consistency between DynamoDB and RDS for an API
     */
    async validateDataConsistency(apiName, sampleSize = 100) {
        logger.info('Starting data consistency validation', {
            apiName,
            sampleSize,
        });
        const validationStartTime = new Date().toISOString();
        const inconsistencies = [];
        let validRecords = 0;
        let invalidRecords = 0;
        let totalRecords = 0;
        try {
            // Get sample records from RDS based on API type
            const rdsRecords = await this.getSampleRecordsFromRds(apiName, sampleSize);
            totalRecords = rdsRecords.length;
            // For each RDS record, check consistency with DynamoDB
            for (const rdsRecord of rdsRecords) {
                try {
                    const dynamoRecord = await this.getRecordFromDynamoDB(apiName, rdsRecord.id);
                    if (!dynamoRecord) {
                        inconsistencies.push({
                            recordId: rdsRecord.id,
                            field: 'record_existence',
                            dynamoValue: null,
                            rdsValue: rdsRecord,
                            severity: 'critical',
                        });
                        invalidRecords++;
                        continue;
                    }
                    // Compare key fields
                    const fieldInconsistencies = this.compareRecords(rdsRecord, dynamoRecord);
                    if (fieldInconsistencies.length > 0) {
                        inconsistencies.push(...fieldInconsistencies);
                        invalidRecords++;
                    }
                    else {
                        validRecords++;
                    }
                }
                catch (error) {
                    logger.warn('Error validating record', {
                        apiName,
                        recordId: rdsRecord.id,
                        error: error instanceof Error ? error.message : String(error),
                    });
                    invalidRecords++;
                }
            }
            const result = {
                apiName,
                isValid: invalidRecords === 0,
                totalRecords,
                validRecords,
                invalidRecords,
                inconsistencies,
                validationTime: validationStartTime,
            };
            logger.info('Data consistency validation completed', {
                apiName,
                isValid: result.isValid,
                validRecords,
                invalidRecords,
                inconsistencies: inconsistencies.length,
            });
            // Update migration status with validation results
            await this.updateMigrationStatus(apiName, {
                dataValidationStatus: result.isValid ? 'passed' : 'failed',
                consistencyChecksPassed: validRecords,
                consistencyChecksFailed: invalidRecords,
            });
            return result;
        }
        catch (error) {
            logger.error('Data consistency validation failed', {
                apiName,
                error: error instanceof Error ? error.message : String(error),
            });
            await this.updateMigrationStatus(apiName, {
                dataValidationStatus: 'failed',
            });
            throw error;
        }
    }
    /**
     * Get sample records from RDS for validation
     */
    async getSampleRecordsFromRds(apiName, sampleSize) {
        try {
            switch (apiName) {
                case 'users':
                    return await this.prisma.user.findMany({
                        take: sampleSize,
                    });
                case 'therapist-profiles':
                    return await this.prisma.therapistProfile.findMany({
                        take: sampleSize,
                    });
                case 'client-profiles':
                    return await this.prisma.clientProfile.findMany({
                        take: sampleSize,
                    });
                case 'appointments':
                    return await this.prisma.appointment.findMany({
                        take: sampleSize,
                    });
                case 'clinical-notes':
                    return await this.prisma.clinicalNote.findMany({
                        take: sampleSize,
                    });
                case 'organizations':
                    return await this.prisma.organization.findMany({
                        take: sampleSize,
                    });
                default:
                    logger.warn('Unknown API for RDS sampling', { apiName });
                    return [];
            }
        }
        catch (error) {
            logger.error('Failed to get sample records from RDS', {
                apiName,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Get record from DynamoDB
     */
    async getRecordFromDynamoDB(apiName, recordId) {
        try {
            const tableName = this.getTableName(apiName);
            const result = await this.dynamoClient.send(new lib_dynamodb_1.GetCommand({
                TableName: tableName,
                Key: { id: recordId },
            }));
            return result.Item || null;
        }
        catch (error) {
            logger.error('Failed to get record from DynamoDB', {
                apiName,
                recordId,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Compare RDS and DynamoDB records for inconsistencies
     */
    compareRecords(rdsRecord, dynamoRecord) {
        const inconsistencies = [];
        const keyFields = ['id', 'email', 'name', 'status', 'createdAt', 'updatedAt'];
        for (const field of keyFields) {
            if (field in rdsRecord && field in dynamoRecord) {
                const rdsValue = rdsRecord[field];
                const dynamoValue = dynamoRecord[field];
                // Normalize values for comparison
                const rdsNormalized = this.normalizeValue(rdsValue);
                const dynamoNormalized = this.normalizeValue(dynamoValue);
                if (rdsNormalized !== dynamoNormalized) {
                    inconsistencies.push({
                        recordId: rdsRecord.id,
                        field,
                        dynamoValue,
                        rdsValue,
                        severity: 'warning',
                    });
                }
            }
        }
        return inconsistencies;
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
            'therapist-basic-info': process.env.DOCTORS_TABLE || 'doctors',
            'therapist-profile': process.env.DOCTOR_PROFILES_TABLE || 'doctor-profiles',
            'consultation-services': process.env.CONSULTATION_SERVICES_TABLE || 'consultation-services',
            'therapist-availability': process.env.DOCTOR_AVAILABILITY_TABLE || 'doctor-availability',
        };
        return tableMap[apiName] || apiName;
    }
    /**
     * Get migration report for all APIs
     */
    async getMigrationReport() {
        try {
            const statuses = await this.getAllMigrationStatuses();
            const migratedApis = statuses.filter((s) => s.status === 'completed').length;
            const inProgressApis = statuses.filter((s) => s.status === 'in_progress').length;
            const failedApis = statuses.filter((s) => s.status === 'failed').length;
            return {
                timestamp: new Date().toISOString(),
                totalApis: statuses.length,
                migratedApis,
                inProgressApis,
                failedApis,
                statuses,
            };
        }
        catch (error) {
            logger.error('Failed to get migration report', {
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
}
exports.MigrationControlService = MigrationControlService;
//# sourceMappingURL=migration-control-service.js.map