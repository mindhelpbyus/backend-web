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
                'therapists',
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
            'therapists': process.env.DOCTORS_TABLE || 'doctors',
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
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoibWlncmF0aW9uLWNvbnRyb2wtc2VydmljZS5qcyIsInNvdXJjZVJvb3QiOiIiLCJzb3VyY2VzIjpbIm1pZ3JhdGlvbi1jb250cm9sLXNlcnZpY2UudHMiXSwibmFtZXMiOltdLCJtYXBwaW5ncyI6Ijs7O0FBQ0Esd0RBQXNHO0FBQ3RHLDZDQUEwQztBQUcxQyxNQUFNLE1BQU0sR0FBRyxJQUFJLGVBQU0sQ0FBQyx5QkFBeUIsQ0FBQyxDQUFDO0FBd0RyRDs7O0dBR0c7QUFDSCxNQUFhLHVCQUF1QjtJQU9sQyxZQUNFLE1BQW9CLEVBQ3BCLFlBQW9DLEVBQ3BDLGtCQUFzQyxFQUN0QyxrQkFBMEIsa0JBQWtCLEVBQzVDLG9CQUE0QixxQkFBcUI7UUFFakQsSUFBSSxDQUFDLE1BQU0sR0FBRyxNQUFNLENBQUM7UUFDckIsSUFBSSxDQUFDLFlBQVksR0FBRyxZQUFZLENBQUM7UUFDakMsSUFBSSxDQUFDLGtCQUFrQixHQUFHLGtCQUFrQixDQUFDO1FBQzdDLElBQUksQ0FBQyxlQUFlLEdBQUcsZUFBZSxDQUFDO1FBQ3ZDLElBQUksQ0FBQyxpQkFBaUIsR0FBRyxpQkFBaUIsQ0FBQztJQUM3QyxDQUFDO0lBRUQ7O09BRUc7SUFDSCxLQUFLLENBQUMseUJBQXlCLENBQUMsT0FBZTtRQUM3QyxNQUFNLE1BQU0sR0FBNEI7WUFDdEMsT0FBTztZQUNQLE1BQU0sRUFBRSxhQUFhO1lBQ3JCLGFBQWEsRUFBRSxLQUFLO1lBQ3BCLFlBQVksRUFBRSxJQUFJLElBQUksRUFBRSxDQUFDLFdBQVcsRUFBRTtZQUN0QyxvQkFBb0IsRUFBRSxTQUFTO1lBQy9CLHVCQUF1QixFQUFFLENBQUM7WUFDMUIsdUJBQXVCLEVBQUUsQ0FBQztTQUMzQixDQUFDO1FBRUYsSUFBSSxDQUFDO1lBQ0gsTUFBTSxJQUFJLENBQUMsWUFBWSxDQUFDLElBQUksQ0FDMUIsSUFBSSx5QkFBVSxDQUFDO2dCQUNiLFNBQVMsRUFBRSxJQUFJLENBQUMsZUFBZTtnQkFDL0IsSUFBSSxFQUFFO29CQUNKLEdBQUcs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Q0FBQyx1QkFBdUIsRUFBRSxDQUFDO1lBRXRELE1BQU0sWUFBWSxHQUFHLFFBQVEsQ0FBQyxNQUFNLENBQUMsQ0FBQyxDQUFDLEVBQUUsRUFBRSxDQUFDLENBQUMsQ0FBQyxNQUFNLEtBQUssV0FBVyxDQUFDLENBQUMsTUFBTSxDQUFDO1lBQzdFLE1BQU0sY0FBYyxHQUFHLFFBQVEsQ0FBQyxNQUFNLENBQUMsQ0FBQyxDQUFDLEVBQUUsRUFBRSxDQUFDLENBQUMsQ0FBQyxNQUFNLEtBQUssYUFBYSxDQUFDLENBQUMsTUFBTSxDQUFDO1lBQ2pGLE1BQU0sVUFBVSxHQUFHLFFBQVEsQ0FBQyxNQUFNLENBQUMsQ0FBQyxDQUFDLEVBQUUsRUFBRSxDQUFDLENBQUMsQ0FBQyxNQUFNLEtBQUssUUFBUSxDQUFDLENBQUMsTUFBTSxDQUFDO1lBRXhFLE9BQU87Z0JBQ0wsU0FBUyxFQUFFLElBQUksSUFBSSxFQUFFLENBQUMsV0FBVyxFQUFFO2dCQUNuQyxTQUFTLEVBQUUsUUFBUSxDQUFDLE1BQU07Z0JBQzFCLFlBQVk7Z0JBQ1osY0FBYztnQkFDZCxVQUFVO2dCQUNWLFFBQVE7YUFDVCxDQUFDO1FBQ0osQ0FBQztRQUFDLE9BQU8sS0FBSyxFQUFFLENBQUM7WUFDZixNQUFNLENBQUMsS0FBSyxDQUFDLGdDQUFnQyxFQUFFO2dCQUM3QyxLQUFLLEVBQUUsS0FBSyxZQUFZLEtBQUssQ0FBQyxDQUFDLENBQUMsS0FBSyxDQUFDLE9BQU8sQ0FBQyxDQUFDLENBQUMsTUFBTSxDQUFDLEtBQUssQ0FBQzthQUM5RCxDQUFDLENBQUM7WUFDSCxNQUFNLEtBQUssQ0FBQztRQUNkLENBQUM7SUFDSCxDQUFDO0NBQ0Y7QUFwbUJELDBEQW9tQkMiLCJzb3VyY2VzQ29udGVudCI6WyJpbXBvcnQgeyBQcmlzbWFDbGllbnQgfSBmcm9tICdAcHJpc21hL2NsaWVudCc7XG5pbXBvcnQgeyBEeW5hbW9EQkRvY3VtZW50Q2xpZW50LCBHZXRDb21tYW5kLCBQdXRDb21tYW5kLCBEZWxldGVDb21tYW5kIH0gZnJvbSAnQGF3cy1zZGsvbGliLWR5bmFtb2RiJztcbmltcG9ydCB7IExvZ2dlciB9IGZyb20gJy4uL3NoYXJlZC9sb2dnZXInO1xuaW1wb3J0IHsgRmVhdHVyZUZsYWdTZXJ2aWNlIH0gZnJvbSAnLi9mZWF0dXJlLWZsYWctc2VydmljZSc7XG5cbmNvbnN0IGxvZ2dlciA9IG5ldyBMb2dnZXIoJ01pZ3JhdGlvbkNvbnRyb2xTZXJ2aWNlJyk7XG5cbi8qKlxuICogTWlncmF0aW9uIHN0YXR1cyBmb3IgYW4gQVBJIGVuZHBvaW50XG4gKi9cbmV4cG9ydCBpbnRlcmZhY2UgTWlncmF0aW9uRW5kcG9pbnRTdGF0dXMge1xuICBhcGlOYW1lOiBzdHJpbmc7XG4gIHN0YXR1czogJ25vdF9zdGFydGVkJyB8ICdpbl9wcm9ncmVzcycgfCAnY29tcGxldGVkJyB8ICdyb2xsZWRfYmFjaycgfCAnZmFpbGVkJztcbiAgbWlncmF0ZWRUb1JkczogYm9vbGVhbjtcbiAgc3RhcnRUaW1lPzogc3RyaW5nO1xuICBjb21wbGV0aW9uVGltZT86IHN0cmluZztcbiAgbGFzdE1vZGlmaWVkOiBzdHJpbmc7XG4gIGVycm9yTWVzc2FnZT86IHN0cmluZztcbiAgZGF0YVZhbGlkYXRpb25TdGF0dXM/OiAncGVuZGluZycgfCAncGFzc2VkJyB8ICdmYWlsZWQnO1xuICBjb25zaXN0ZW5jeUNoZWNrc1Bhc3NlZD86IG51bWJlcjtcbiAgY29uc2lzdGVuY3lDaGVja3NGYWlsZWQ/OiBudW1iZXI7XG59XG5cbi8qKlxuICogUm9sbGJhY2sgcHJvY2VkdXJlIGZvciBhbiBBUEkgZW5kcG9pbnRcbiAqL1xuZXhwb3J0IGludGVyZmFjZSBSb2xsYmFja1Byb2NlZHVyZSB7XG4gIGFwaU5hbWU6IHN0cmluZztcbiAgcm9sbGJhY2tJZDogc3RyaW5nO1xuICBpbml0aWF0ZWRBdDogc3RyaW5nO1xuICBjb21wbGV0ZWRBdD86IHN0cmluZztcbiAgc3RhdHVzOiAncGVuZGluZycgfCAnaW5fcHJvZ3Jlc3MnIHwgJ2NvbXBsZXRlZCcgfCAnZmFpbGVkJztcbiAgcmVhc29uOiBzdHJpbmc7XG4gIGFmZmVjdGVkUmVjb3Jkcz86IG51bWJlcjtcbiAgZXJyb3JNZXNzYWdlPzogc3RyaW5nO1xufVxuXG4vKipcbiAqIE1pZ3JhdGlvbiB2YWxpZGF0aW9uIHJlc3VsdFxuICovXG5leHBvcnQgaW50ZXJmYWNlIE1pZ3JhdGlvblZhbGlkYXRpb25SZXN1bHQge1xuICBhcGlOYW1lOiBzdHJpbmc7XG4gIGlzVmFsaWQ6IGJvb2xlYW47XG4gIHRvdGFsUmVjb3JkczogbnVtYmVyO1xuICB2YWxpZFJlY29yZHM6IG51bWJlcjtcbiAgaW52YWxpZFJlY29yZHM6IG51bWJlcjtcbiAgaW5jb25zaXN0ZW5jaWVzOiBNaWdyYXRpb25JbmNvbnNpc3RlbmN5W107XG4gIHZhbGlkYXRpb25UaW1lOiBzdHJpbmc7XG59XG5cbi8qKlxuICogRGF0YSBpbmNvbnNpc3RlbmN5IGJldHdlZW4gRHluYW1vREIgYW5kIFJEU1xuICovXG5leHBvcnQgaW50ZXJmYWNlIE1pZ3JhdGlvbkluY29uc2lzdGVuY3kge1xuICByZWNvcmRJZDogc3RyaW5nO1xuICBmaWVsZDogc3RyaW5nO1xuICBkeW5hbW9WYWx1ZTogYW55O1xuICByZHNWYWx1ZTogYW55O1xuICBzZXZlcml0eTogJ2NyaXRpY2FsJyB8ICd3YXJuaW5nJyB8ICdpbmZvJztcbn1cblxuLyoqXG4gKiBNaWdyYXRpb24gY29udHJvbCBzZXJ2aWNlIGZvciBtYW5hZ2luZyBBUEktd2lzZSBtaWdyYXRpb24gZnJvbSBEeW5hbW9EQiB0byBSRFNcbiAqIFByb3ZpZGVzIHBlci1lbmRwb2ludCBzdGF0dXMgdHJhY2tpbmcsIHJvbGxiYWNrIHByb2NlZHVyZXMsIGFuZCBjb25zaXN0ZW5jeSB2YWxpZGF0aW9uXG4gKi9cbmV4cG9ydCBjbGFzcyBNaWdyYXRpb25Db250cm9sU2VydmljZSB7XG4gIHByaXZhdGUgcHJpc21hOiBQcmlzbWFDbGllbnQ7XG4gIHByaXZhdGUgZHluYW1vQ2xpZW50OiBEeW5hbW9EQkRvY3VtZW50Q2xpZW50O1xuICBwcml2YXRlIGZlYXR1cmVGbGFnU2VydmljZTogRmVhdHVyZUZsYWdTZXJ2aWNlO1xuICBwcml2YXRlIHN0YXR1c1RhYmxlTmFtZTogc3RyaW5nO1xuICBwcml2YXRlIHJvbGxiYWNrVGFibGVOYW1lOiBzdHJpbmc7XG5cbiAgY29uc3RydWN0b3IoXG4gICAgcHJpc21hOiBQcmlzbWFDbGllbnQsXG4gICAgZHluYW1vQ2xpZW50OiBEeW5hbW9EQkRvY3VtZW50Q2xpZW50LFxuICAgIGZlYXR1cmVGbGFnU2VydmljZTogRmVhdHVyZUZsYWdTZXJ2aWNlLFxuICAgIHN0YXR1c1RhYmxlTmFtZTogc3RyaW5nID0gJ21pZ3JhdGlvbi1zdGF0dXMnLFxuICAgIHJvbGxiYWNrVGFibGVOYW1lOiBzdHJpbmcgPSAnbWlncmF0aW9uLXJvbGxiYWNrcydcbiAgKSB7XG4gICAgdGhpcy5wcmlzbWEgPSBwcmlzbWE7XG4gICAgdGhpcy5keW5hbW9DbGllbnQgPSBkeW5hbW9DbGllbnQ7XG4gICAgdGhpcy5mZWF0dXJlRmxhZ1NlcnZpY2UgPSBmZWF0dXJlRmxhZ1NlcnZpY2U7XG4gICAgdGhpcy5zdGF0dXNUYWJsZU5hbWUgPSBzdGF0dXNUYWJsZU5hbWU7XG4gICAgdGhpcy5yb2xsYmFja1RhYmxlTmFtZSA9IHJvbGxiYWNrVGFibGVOYW1lO1xuICB9XG5cbiAgLyoqXG4gICAqIEluaXRpYWxpemUgbWlncmF0aW9uIHN0YXR1cyBmb3IgYW4gQVBJIGVuZHBvaW50XG4gICAqL1xuICBhc3luYyBpbml0aWFsaXplTWlncmF0aW9uU3RhdHVzKGFwaU5hbWU6IHN0cmluZyk6IFByb21pc2U8TWlncmF0aW9uRW5kcG9pbnRTdGF0dXM+IHtcbiAgICBjb25zdCBzdGF0dXM6IE1pZ3JhdGlvbkVuZHBvaW50U3RhdHVzID0ge1xuICAgICAgYXBpTmFtZSxcbiAgICAgIHN0YXR1czogJ25vdF9zdGFydGVkJyxcbiAgICAgIG1pZ3JhdGVkVG9SZHM6IGZhbHNlLFxuICAgICAgbGFzdE1vZGlmaWVkOiBuZXcgRGF0ZSgpLnRvSVNPU3RyaW5nKCksXG4gICAgICBkYXRhVmFsaWRhdGlvblN0YXR1czogJ3BlbmRpbmcnLFxuICAgICAgY29uc2lzdGVuY3lDaGVja3NQYXNzZWQ6IDAsXG4gICAgICBjb25zaXN0ZW5jeUNoZWNrc0ZhaWxlZDogMCxcbiAgICB9O1xuXG4gICAgdHJ5IHtcbiAgICAgIGF3YWl0IHRoaXMuZHluYW1vQ2xpZW50LnNlbmQoXG4gICAgICAgIG5ldyBQdXRDb21tYW5kKHtcbiAgICAgICAgICBUYWJsZU5hbWU6IHRoaXMuc3RhdHVzVGFibGVOYW1lLFxuICAgICAgICAgIEl0ZW06IHtcbiAgICAgICAgICAgIC4uLnN0YXR1cyxcbiAgICAgICAgICAgIGFwaU5hbWUsXG4gICAgICAgICAgfSxcbiAgICAgICAgfSlcbiAgICAgICk7XG5cbiAgICAgIGxvZ2dlci5pbmZvKCdNaWdyYXRpb24gc3RhdHVzIGluaXRpYWxpemVkJywgeyBhcGlOYW1lIH0pO1xuICAgICAgcmV0dXJuIHN0YXR1cztcbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgbG9nZ2VyLmVycm9yKCdGYWlsZWQgdG8gaW5pdGlhbGl6ZSBtaWdyYXRpb24gc3RhdHVzJywge1xuICAgICAgICBhcGlOYW1lLFxuICAgICAgICBlcnJvcjogZXJyb3IgaW5zdGFuY2VvZiBFcnJvciA/IGVycm9yLm1lc3NhZ2UgOiBTdHJpbmcoZXJyb3IpLFxuICAgICAgfSk7XG4gICAgICB0aHJvdyBlcnJvcjtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogR2V0IG1pZ3JhdGlvbiBzdGF0dXMgZm9yIGFuIEFQSSBlbmRwb2ludFxuICAgKi9cbiAgYXN5bmMgZ2V0TWlncmF0aW9uU3RhdHVzKGFwaU5hbWU6IHN0cmluZyk6IFByb21pc2U8TWlncmF0aW9uRW5kcG9pbnRTdGF0dXMgfCBudWxsPiB7XG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IHJlc3VsdCA9IGF3YWl0IHRoaXMuZHluYW1vQ2xpZW50LnNlbmQoXG4gICAgICAgIG5ldyBHZXRDb21tYW5kKHtcbiAgICAgICAgICBUYWJsZU5hbWU6IHRoaXMuc3RhdHVzVGFibGVOYW1lLFxuICAgICAgICAgIEtleTogeyBhcGlOYW1lIH0sXG4gICAgICAgIH0pXG4gICAgICApO1xuXG4gICAgICBpZiAoIXJlc3VsdC5JdGVtKSB7XG4gICAgICAgIGxvZ2dlci53YXJuKCdNaWdyYXRpb24gc3RhdHVzIG5vdCBmb3VuZCcsIHsgYXBpTmFtZSB9KTtcbiAgICAgICAgcmV0dXJuIG51bGw7XG4gICAgICB9XG5cbiAgICAgIHJldHVybiByZXN1bHQuSXRlbSBhcyBNaWdyYXRpb25FbmRwb2ludFN0YXR1cztcbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgbG9nZ2VyLmVycm9yKCdGYWlsZWQgdG8gZ2V0IG1pZ3JhdGlvbiBzdGF0dXMnLCB7XG4gICAgICAgIGFwaU5hbWUsXG4gICAgICAgIGVycm9yOiBlcnJvciBpbnN0YW5jZW9mIEVycm9yID8gZXJyb3IubWVzc2FnZSA6IFN0cmluZyhlcnJvciksXG4gICAgICB9KTtcbiAgICAgIHRocm93IGVycm9yO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBHZXQgbWlncmF0aW9uIHN0YXR1cyBmb3IgYWxsIEFQSXNcbiAgICovXG4gIGFzeW5jIGdldEFsbE1pZ3JhdGlvblN0YXR1c2VzKCk6IFByb21pc2U8TWlncmF0aW9uRW5kcG9pbnRTdGF0dXNbXT4ge1xuICAgIHRyeSB7XG4gICAgICBjb25zdCBhcGlzID0gW1xuICAgICAgICAndXNlcnMnLFxuICAgICAgICAndGhlcmFwaXN0LXByb2ZpbGVzJyxcbiAgICAgICAgJ2NsaWVudC1wcm9maWxlcycsXG4gICAgICAgICdhcHBvaW50bWVudHMnLFxuICAgICAgICAnY2xpbmljYWwtbm90ZXMnLFxuICAgICAgICAnb3JnYW5pemF0aW9ucycsXG4gICAgICAgICd0aGVyYXBpc3RzJyxcbiAgICAgICAgJ3RoZXJhcGlzdC1wcm9maWxlJyxcbiAgICAgICAgJ2NvbnN1bHRhdGlvbi1zZXJ2aWNlcycsXG4gICAgICAgICd0aGVyYXBpc3QtYXZhaWxhYmlsaXR5JyxcbiAgICAgIF07XG5cbiAgICAgIGNvbnN0IHN0YXR1c2VzOiBNaWdyYXRpb25FbmRwb2ludFN0YXR1c1tdID0gW107XG5cbiAgICAgIGZvciAoY29uc3QgYXBpIG9mIGFwaXMpIHtcbiAgICAgICAgY29uc3Qgc3RhdHVzID0gYXdhaXQgdGhpcy5nZXRNaWdyYXRpb25TdGF0dXMoYXBpKTtcbiAgICAgICAgaWYgKHN0YXR1cykge1xuICAgICAgICAgIHN0YXR1c2VzLnB1c2goc3RhdHVzKTtcbiAgICAgICAgfVxuICAgICAgfVxuXG4gICAgICByZXR1cm4gc3RhdHVzZXM7XG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIGxvZ2dlci5lcnJvcignRmFpbGVkIHRvIGdldCBhbGwgbWlncmF0aW9uIHN0YXR1c2VzJywge1xuICAgICAgICBlcnJvcjogZXJyb3IgaW5zdGFuY2VvZiBFcnJvciA/IGVycm9yLm1lc3NhZ2UgOiBTdHJpbmcoZXJyb3IpLFxuICAgICAgfSk7XG4gICAgICB0aHJvdyBlcnJvcjtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogVXBkYXRlIG1pZ3JhdGlvbiBzdGF0dXMgZm9yIGFuIEFQSSBlbmRwb2ludFxuICAgKi9cbiAgYXN5bmMgdXBkYXRlTWlncmF0aW9uU3RhdHVzKFxuICAgIGFwaU5hbWU6IHN0cmluZyxcbiAgICB1cGRhdGVzOiBQYXJ0aWFsPE1pZ3JhdGlvbkVuZHBvaW50U3RhdHVzPlxuICApOiBQcm9taXNlPE1pZ3JhdGlvbkVuZHBvaW50U3RhdHVzPiB7XG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IGN1cnJlbnRTdGF0dXMgPSBhd2FpdCB0aGlzLmdldE1pZ3JhdGlvblN0YXR1cyhhcGlOYW1lKTtcblxuICAgICAgaWYgKCFjdXJyZW50U3RhdHVzKSB7XG4gICAgICAgIHRocm93IG5ldyBFcnJvcihgTWlncmF0aW9uIHN0YXR1cyBub3QgZm91bmQgZm9yIEFQSTogJHthcGlOYW1lfWApO1xuICAgICAgfVxuXG4gICAgICBjb25zdCB1cGRhdGVkU3RhdHVzOiBNaWdyYXRpb25FbmRwb2ludFN0YXR1cyA9IHtcbiAgICAgICAgLi4uY3VycmVudFN0YXR1cyxcbiAgICAgICAgLi4udXBkYXRlcyxcbiAgICAgICAgbGFzdE1vZGlmaWVkOiBuZXcgRGF0ZSgpLnRvSVNPU3RyaW5nKCksXG4gICAgICB9O1xuXG4gICAgICBhd2FpdCB0aGlzLmR5bmFtb0NsaWVudC5zZW5kKFxuICAgICAgICBuZXcgUHV0Q29tbWFuZCh7XG4gICAgICAgICAgVGFibGVOYW1lOiB0aGlzLnN0YXR1c1RhYmxlTmFtZSxcbiAgICAgICAgICBJdGVtOiB7XG4gICAgICAgICAgICAuLi51cGRhdGVkU3RhdHVzLFxuICAgICAgICAgICAgYXBpTmFtZSxcbiAgICAgICAgICB9LFxuICAgICAgICB9KVxuICAgICAgKTtcblxuICAgICAgbG9nZ2VyLmluZm8oJ01pZ3JhdGlvbiBzdGF0dXMgdXBkYXRlZCcsIHtcbiAgICAgICAgYXBpTmFtZSxcbiAgICAgICAgdXBkYXRlcyxcbiAgICAgIH0pO1xuXG4gICAgICByZXR1cm4gdXBkYXRlZFN0YXR1cztcbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgbG9nZ2VyLmVycm9yKCdGYWlsZWQgdG8gdXBkYXRlIG1pZ3JhdGlvbiBzdGF0dXMnLCB7XG4gICAgICAgIGFwaU5hbWUsXG4gICAgICAgIGVycm9yOiBlcnJvciBpbnN0YW5jZW9mIEVycm9yID8gZXJyb3IubWVzc2FnZSA6IFN0cmluZyhlcnJvciksXG4gICAgICB9KTtcbiAgICAgIHRocm93IGVycm9yO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBTdGFydCBtaWdyYXRpb24gZm9yIGFuIEFQSSBlbmRwb2ludFxuICAgKi9cbiAgYXN5bmMgc3RhcnRNaWdyYXRpb24oYXBpTmFtZTogc3RyaW5nKTogUHJvbWlzZTxNaWdyYXRpb25FbmRwb2ludFN0YXR1cz4ge1xuICAgIGxvZ2dlci5pbmZvKCdTdGFydGluZyBtaWdyYXRpb24nLCB7IGFwaU5hbWUgfSk7XG5cbiAgICByZXR1cm4gYXdhaXQgdGhpcy51cGRhdGVNaWdyYXRpb25TdGF0dXMoYXBpTmFtZSwge1xuICAgICAgc3RhdHVzOiAnaW5fcHJvZ3Jlc3MnLFxuICAgICAgc3RhcnRUaW1lOiBuZXcgRGF0ZSgpLnRvSVNPU3RyaW5nKCksXG4gICAgfSk7XG4gIH1cblxuICAvKipcbiAgICogQ29tcGxldGUgbWlncmF0aW9uIGZvciBhbiBBUEkgZW5kcG9pbnRcbiAgICovXG4gIGFzeW5jIGNvbXBsZXRlTWlncmF0aW9uKGFwaU5hbWU6IHN0cmluZyk6IFByb21pc2U8TWlncmF0aW9uRW5kcG9pbnRTdGF0dXM+IHtcbiAgICBsb2dnZXIuaW5mbygnQ29tcGxldGluZyBtaWdyYXRpb24nLCB7IGFwaU5hbWUgfSk7XG5cbiAgICByZXR1cm4gYXdhaXQgdGhpcy51cGRhdGVNaWdyYXRpb25TdGF0dXMoYXBpTmFtZSwge1xuICAgICAgc3RhdHVzOiAnY29tcGxldGVkJyxcbiAgICAgIG1pZ3JhdGVkVG9SZHM6IHRydWUsXG4gICAgICBjb21wbGV0aW9uVGltZTogbmV3IERhdGUoKS50b0lTT1N0cmluZygpLFxuICAgIH0pO1xuICB9XG5cbiAgLyoqXG4gICAqIE1hcmsgbWlncmF0aW9uIGFzIGZhaWxlZFxuICAgKi9cbiAgYXN5bmMgZmFpbE1pZ3JhdGlvbihhcGlOYW1lOiBzdHJpbmcsIGVycm9yTWVzc2FnZTogc3RyaW5nKTogUHJvbWlzZTxNaWdyYXRpb25FbmRwb2ludFN0YXR1cz4ge1xuICAgIGxvZ2dlci5lcnJvcignTWlncmF0aW9uIGZhaWxlZCcsIHsgYXBpTmFtZSwgZXJyb3JNZXNzYWdlIH0pO1xuXG4gICAgcmV0dXJuIGF3YWl0IHRoaXMudXBkYXRlTWlncmF0aW9uU3RhdHVzKGFwaU5hbWUsIHtcbiAgICAgIHN0YXR1czogJ2ZhaWxlZCcsXG4gICAgICBlcnJvck1lc3NhZ2UsXG4gICAgfSk7XG4gIH1cblxuICAvKipcbiAgICogSW5pdGlhdGUgcm9sbGJhY2sgZm9yIGFuIEFQSSBlbmRwb2ludFxuICAgKi9cbiAgYXN5bmMgaW5pdGlhdGVSb2xsYmFjayhcbiAgICBhcGlOYW1lOiBzdHJpbmcsXG4gICAgcmVhc29uOiBzdHJpbmdcbiAgKTogUHJvbWlzZTxSb2xsYmFja1Byb2NlZHVyZT4ge1xuICAgIGNvbnN0IHJvbGxiYWNrSWQgPSBgcm9sbGJhY2stJHthcGlOYW1lfS0ke0RhdGUubm93KCl9YDtcbiAgICBjb25zdCBwcm9jZWR1cmU6IFJvbGxiYWNrUHJvY2VkdXJlID0ge1xuICAgICAgYXBpTmFtZSxcbiAgICAgIHJvbGxiYWNrSWQsXG4gICAgICBpbml0aWF0ZWRBdDogbmV3IERhdGUoKS50b0lTT1N0cmluZygpLFxuICAgICAgc3RhdHVzOiAncGVuZGluZycsXG4gICAgICByZWFzb24sXG4gICAgfTtcblxuICAgIHRyeSB7XG4gICAgICBhd2FpdCB0aGlzLmR5bmFtb0NsaWVudC5zZW5kKFxuICAgICAgICBuZXcgUHV0Q29tbWFuZCh7XG4gICAgICAgICAgVGFibGVOYW1lOiB0aGlzLnJvbGxiYWNrVGFibGVOYW1lLFxuICAgICAgICAgIEl0ZW06IHByb2NlZHVyZSxcbiAgICAgICAgfSlcbiAgICAgICk7XG5cbiAgICAgIGxvZ2dlci5pbmZvKCdSb2xsYmFjayBpbml0aWF0ZWQnLCB7XG4gICAgICAgIGFwaU5hbWUsXG4gICAgICAgIHJvbGxiYWNrSWQsXG4gICAgICAgIHJlYXNvbixcbiAgICAgIH0pO1xuXG4gICAgICByZXR1cm4gcHJvY2VkdXJlO1xuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBsb2dnZXIuZXJyb3IoJ0ZhaWxlZCB0byBpbml0aWF0ZSByb2xsYmFjaycsIHtcbiAgICAgICAgYXBpTmFtZSxcbiAgICAgICAgZXJyb3I6IGVycm9yIGluc3RhbmNlb2YgRXJyb3IgPyBlcnJvci5tZXNzYWdlIDogU3RyaW5nKGVycm9yKSxcbiAgICAgIH0pO1xuICAgICAgdGhyb3cgZXJyb3I7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEV4ZWN1dGUgcm9sbGJhY2sgZm9yIGFuIEFQSSBlbmRwb2ludFxuICAgKi9cbiAgYXN5bmMgZXhlY3V0ZVJvbGxiYWNrKHJvbGxiYWNrSWQ6IHN0cmluZyk6IFByb21pc2U8Um9sbGJhY2tQcm9jZWR1cmU+IHtcbiAgICB0cnkge1xuICAgICAgLy8gR2V0IHJvbGxiYWNrIHByb2NlZHVyZVxuICAgICAgY29uc3QgcmVzdWx0ID0gYXdhaXQgdGhpcy5keW5hbW9DbGllbnQuc2VuZChcbiAgICAgICAgbmV3IEdldENvbW1hbmQoe1xuICAgICAgICAgIFRhYmxlTmFtZTogdGhpcy5yb2xsYmFja1RhYmxlTmFtZSxcbiAgICAgICAgICBLZXk6IHsgcm9sbGJhY2tJZCB9LFxuICAgICAgICB9KVxuICAgICAgKTtcblxuICAgICAgaWYgKCFyZXN1bHQuSXRlbSkge1xuICAgICAgICB0aHJvdyBuZXcgRXJyb3IoYFJvbGxiYWNrIHByb2NlZHVyZSBub3QgZm91bmQ6ICR7cm9sbGJhY2tJZH1gKTtcbiAgICAgIH1cblxuICAgICAgY29uc3QgcHJvY2VkdXJlID0gcmVzdWx0Lkl0ZW0gYXMgUm9sbGJhY2tQcm9jZWR1cmU7XG5cbiAgICAgIGxvZ2dlci5pbmZvKCdFeGVjdXRpbmcgcm9sbGJhY2snLCB7XG4gICAgICAgIHJvbGxiYWNrSWQsXG4gICAgICAgIGFwaU5hbWU6IHByb2NlZHVyZS5hcGlOYW1lLFxuICAgICAgfSk7XG5cbiAgICAgIC8vIFVwZGF0ZSByb2xsYmFjayBzdGF0dXMgdG8gaW5fcHJvZ3Jlc3NcbiAgICAgIGNvbnN0IHVwZGF0ZWRQcm9jZWR1cmU6IFJvbGxiYWNrUHJvY2VkdXJlID0ge1xuICAgICAgICAuLi5wcm9jZWR1cmUsXG4gICAgICAgIHN0YXR1czogJ2luX3Byb2dyZXNzJyxcbiAgICAgIH07XG5cbiAgICAgIGF3YWl0IHRoaXMuZHluYW1vQ2xpZW50LnNlbmQoXG4gICAgICAgIG5ldyBQdXRDb21tYW5kKHtcbiAgICAgICAgICBUYWJsZU5hbWU6IHRoaXMucm9sbGJhY2tUYWJsZU5hbWUsXG4gICAgICAgICAgSXRlbTogdXBkYXRlZFByb2NlZHVyZSxcbiAgICAgICAgfSlcbiAgICAgICk7XG5cbiAgICAgIC8vIERpc2FibGUgUkRTIGZvciB0aGlzIEFQSVxuICAgICAgdGhpcy5mZWF0dXJlRmxhZ1NlcnZpY2Uuc2V0RmxhZyhgJHtwcm9jZWR1cmUuYXBpTmFtZX0tcmRzYCwgZmFsc2UpO1xuXG4gICAgICBsb2dnZXIuaW5mbygnUm9sbGJhY2sgZXhlY3V0ZWQnLCB7XG4gICAgICAgIHJvbGxiYWNrSWQsXG4gICAgICAgIGFwaU5hbWU6IHByb2NlZHVyZS5hcGlOYW1lLFxuICAgICAgfSk7XG5cbiAgICAgIC8vIFVwZGF0ZSByb2xsYmFjayBzdGF0dXMgdG8gY29tcGxldGVkXG4gICAgICBjb25zdCBjb21wbGV0ZWRQcm9jZWR1cmU6IFJvbGxiYWNrUHJvY2VkdXJlID0ge1xuICAgICAgICAuLi51cGRhdGVkUHJvY2VkdXJlLFxuICAgICAgICBzdGF0dXM6ICdjb21wbGV0ZWQnLFxuICAgICAgICBjb21wbGV0ZWRBdDogbmV3IERhdGUoKS50b0lTT1N0cmluZygpLFxuICAgICAgfTtcblxuICAgICAgYXdhaXQgdGhpcy5keW5hbW9DbGllbnQuc2VuZChcbiAgICAgICAgbmV3IFB1dENvbW1hbmQoe1xuICAgICAgICAgIFRhYmxlTmFtZTogdGhpcy5yb2xsYmFja1RhYmxlTmFtZSxcbiAgICAgICAgICBJdGVtOiBjb21wbGV0ZWRQcm9jZWR1cmUsXG4gICAgICAgIH0pXG4gICAgICApO1xuXG4gICAgICAvLyBVcGRhdGUgbWlncmF0aW9uIHN0YXR1c1xuICAgICAgYXdhaXQgdGhpcy51cGRhdGVNaWdyYXRpb25TdGF0dXMocHJvY2VkdXJlLmFwaU5hbWUsIHtcbiAgICAgICAgc3RhdHVzOiAncm9sbGVkX2JhY2snLFxuICAgICAgICBtaWdyYXRlZFRvUmRzOiBmYWxzZSxcbiAgICAgIH0pO1xuXG4gICAgICByZXR1cm4gY29tcGxldGVkUHJvY2VkdXJlO1xuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBsb2dnZXIuZXJyb3IoJ0ZhaWxlZCB0byBleGVjdXRlIHJvbGxiYWNrJywge1xuICAgICAgICByb2xsYmFja0lkLFxuICAgICAgICBlcnJvcjogZXJyb3IgaW5zdGFuY2VvZiBFcnJvciA/IGVycm9yLm1lc3NhZ2UgOiBTdHJpbmcoZXJyb3IpLFxuICAgICAgfSk7XG4gICAgICB0aHJvdyBlcnJvcjtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogR2V0IHJvbGxiYWNrIHByb2NlZHVyZVxuICAgKi9cbiAgYXN5bmMgZ2V0Um9sbGJhY2tQcm9jZWR1cmUocm9sbGJhY2tJZDogc3RyaW5nKTogUHJvbWlzZTxSb2xsYmFja1Byb2NlZHVyZSB8IG51bGw+IHtcbiAgICB0cnkge1xuICAgICAgY29uc3QgcmVzdWx0ID0gYXdhaXQgdGhpcy5keW5hbW9DbGllbnQuc2VuZChcbiAgICAgICAgbmV3IEdldENvbW1hbmQoe1xuICAgICAgICAgIFRhYmxlTmFtZTogdGhpcy5yb2xsYmFja1RhYmxlTmFtZSxcbiAgICAgICAgICBLZXk6IHsgcm9sbGJhY2tJZCB9LFxuICAgICAgICB9KVxuICAgICAgKTtcblxuICAgICAgcmV0dXJuIHJlc3VsdC5JdGVtIGFzIFJvbGxiYWNrUHJvY2VkdXJlIHwgbnVsbDtcbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgbG9nZ2VyLmVycm9yKCdGYWlsZWQgdG8gZ2V0IHJvbGxiYWNrIHByb2NlZHVyZScsIHtcbiAgICAgICAgcm9sbGJhY2tJZCxcbiAgICAgICAgZXJyb3I6IGVycm9yIGluc3RhbmNlb2YgRXJyb3IgPyBlcnJvci5tZXNzYWdlIDogU3RyaW5nKGVycm9yKSxcbiAgICAgIH0pO1xuICAgICAgdGhyb3cgZXJyb3I7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFZhbGlkYXRlIGRhdGEgY29uc2lzdGVuY3kgYmV0d2VlbiBEeW5hbW9EQiBhbmQgUkRTIGZvciBhbiBBUElcbiAgICovXG4gIGFzeW5jIHZhbGlkYXRlRGF0YUNvbnNpc3RlbmN5KFxuICAgIGFwaU5hbWU6IHN0cmluZyxcbiAgICBzYW1wbGVTaXplOiBudW1iZXIgPSAxMDBcbiAgKTogUHJvbWlzZTxNaWdyYXRpb25WYWxpZGF0aW9uUmVzdWx0PiB7XG4gICAgbG9nZ2VyLmluZm8oJ1N0YXJ0aW5nIGRhdGEgY29uc2lzdGVuY3kgdmFsaWRhdGlvbicsIHtcbiAgICAgIGFwaU5hbWUsXG4gICAgICBzYW1wbGVTaXplLFxuICAgIH0pO1xuXG4gICAgY29uc3QgdmFsaWRhdGlvblN0YXJ0VGltZSA9IG5ldyBEYXRlKCkudG9JU09TdHJpbmcoKTtcbiAgICBjb25zdCBpbmNvbnNpc3RlbmNpZXM6IE1pZ3JhdGlvbkluY29uc2lzdGVuY3lbXSA9IFtdO1xuICAgIGxldCB2YWxpZFJlY29yZHMgPSAwO1xuICAgIGxldCBpbnZhbGlkUmVjb3JkcyA9IDA7XG4gICAgbGV0IHRvdGFsUmVjb3JkcyA9IDA7XG5cbiAgICB0cnkge1xuICAgICAgLy8gR2V0IHNhbXBsZSByZWNvcmRzIGZyb20gUkRTIGJhc2VkIG9uIEFQSSB0eXBlXG4gICAgICBjb25zdCByZHNSZWNvcmRzID0gYXdhaXQgdGhpcy5nZXRTYW1wbGVSZWNvcmRzRnJvbVJkcyhhcGlOYW1lLCBzYW1wbGVTaXplKTtcbiAgICAgIHRvdGFsUmVjb3JkcyA9IHJkc1JlY29yZHMubGVuZ3RoO1xuXG4gICAgICAvLyBGb3IgZWFjaCBSRFMgcmVjb3JkLCBjaGVjayBjb25zaXN0ZW5jeSB3aXRoIER5bmFtb0RCXG4gICAgICBmb3IgKGNvbnN0IHJkc1JlY29yZCBvZiByZHNSZWNvcmRzKSB7XG4gICAgICAgIHRyeSB7XG4gICAgICAgICAgY29uc3QgZHluYW1vUmVjb3JkID0gYXdhaXQgdGhpcy5nZXRSZWNvcmRGcm9tRHluYW1vREIoYXBpTmFtZSwgcmRzUmVjb3JkLmlkKTtcblxuICAgICAgICAgIGlmICghZHluYW1vUmVjb3JkKSB7XG4gICAgICAgICAgICBpbmNvbnNpc3RlbmNpZXMucHVzaCh7XG4gICAgICAgICAgICAgIHJlY29yZElkOiByZHNSZWNvcmQuaWQsXG4gICAgICAgICAgICAgIGZpZWxkOiAncmVjb3JkX2V4aXN0ZW5jZScsXG4gICAgICAgICAgICAgIGR5bmFtb1ZhbHVlOiBudWxsLFxuICAgICAgICAgICAgICByZHNWYWx1ZTogcmRzUmVjb3JkLFxuICAgICAgICAgICAgICBzZXZlcml0eTogJ2NyaXRpY2FsJyxcbiAgICAgICAgICAgIH0pO1xuICAgICAgICAgICAgaW52YWxpZFJlY29yZHMrKztcbiAgICAgICAgICAgIGNvbnRpbnVlO1xuICAgICAgICAgIH1cblxuICAgICAgICAgIC8vIENvbXBhcmUga2V5IGZpZWxkc1xuICAgICAgICAgIGNvbnN0IGZpZWxkSW5jb25zaXN0ZW5jaWVzID0gdGhpcy5jb21wYXJlUmVjb3JkcyhyZHNSZWNvcmQsIGR5bmFtb1JlY29yZCk7XG5cbiAgICAgICAgICBpZiAoZmllbGRJbmNvbnNpc3RlbmNpZXMubGVuZ3RoID4gMCkge1xuICAgICAgICAgICAgaW5jb25zaXN0ZW5jaWVzLnB1c2goLi4uZmllbGRJbmNvbnNpc3RlbmNpZXMpO1xuICAgICAgICAgICAgaW52YWxpZFJlY29yZHMrKztcbiAgICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgdmFsaWRSZWNvcmRzKys7XG4gICAgICAgICAgfVxuICAgICAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgICAgIGxvZ2dlci53YXJuKCdFcnJvciB2YWxpZGF0aW5nIHJlY29yZCcsIHtcbiAgICAgICAgICAgIGFwaU5hbWUsXG4gICAgICAgICAgICByZWNvcmRJZDogcmRzUmVjb3JkLmlkLFxuICAgICAgICAgICAgZXJyb3I6IGVycm9yIGluc3RhbmNlb2YgRXJyb3IgPyBlcnJvci5tZXNzYWdlIDogU3RyaW5nKGVycm9yKSxcbiAgICAgICAgICB9KTtcbiAgICAgICAgICBpbnZhbGlkUmVjb3JkcysrO1xuICAgICAgICB9XG4gICAgICB9XG5cbiAgICAgIGNvbnN0IHJlc3VsdDogTWlncmF0aW9uVmFsaWRhdGlvblJlc3VsdCA9IHtcbiAgICAgICAgYXBpTmFtZSxcbiAgICAgICAgaXNWYWxpZDogaW52YWxpZFJlY29yZHMgPT09IDAsXG4gICAgICAgIHRvdGFsUmVjb3JkcyxcbiAgICAgICAgdmFsaWRSZWNvcmRzLFxuICAgICAgICBpbnZhbGlkUmVjb3JkcyxcbiAgICAgICAgaW5jb25zaXN0ZW5jaWVzLFxuICAgICAgICB2YWxpZGF0aW9uVGltZTogdmFsaWRhdGlvblN0YXJ0VGltZSxcbiAgICAgIH07XG5cbiAgICAgIGxvZ2dlci5pbmZvKCdEYXRhIGNvbnNpc3RlbmN5IHZhbGlkYXRpb24gY29tcGxldGVkJywge1xuICAgICAgICBhcGlOYW1lLFxuICAgICAgICBpc1ZhbGlkOiByZXN1bHQuaXNWYWxpZCxcbiAgICAgICAgdmFsaWRSZWNvcmRzLFxuICAgICAgICBpbnZhbGlkUmVjb3JkcyxcbiAgICAgICAgaW5jb25zaXN0ZW5jaWVzOiBpbmNvbnNpc3RlbmNpZXMubGVuZ3RoLFxuICAgICAgfSk7XG5cbiAgICAgIC8vIFVwZGF0ZSBtaWdyYXRpb24gc3RhdHVzIHdpdGggdmFsaWRhdGlvbiByZXN1bHRzXG4gICAgICBhd2FpdCB0aGlzLnVwZGF0ZU1pZ3JhdGlvblN0YXR1cyhhcGlOYW1lLCB7XG4gICAgICAgIGRhdGFWYWxpZGF0aW9uU3RhdHVzOiByZXN1bHQuaXNWYWxpZCA/ICdwYXNzZWQnIDogJ2ZhaWxlZCcsXG4gICAgICAgIGNvbnNpc3RlbmN5Q2hlY2tzUGFzc2VkOiB2YWxpZFJlY29yZHMsXG4gICAgICAgIGNvbnNpc3RlbmN5Q2hlY2tzRmFpbGVkOiBpbnZhbGlkUmVjb3JkcyxcbiAgICAgIH0pO1xuXG4gICAgICByZXR1cm4gcmVzdWx0O1xuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBsb2dnZXIuZXJyb3IoJ0RhdGEgY29uc2lzdGVuY3kgdmFsaWRhdGlvbiBmYWlsZWQnLCB7XG4gICAgICAgIGFwaU5hbWUsXG4gICAgICAgIGVycm9yOiBlcnJvciBpbnN0YW5jZW9mIEVycm9yID8gZXJyb3IubWVzc2FnZSA6IFN0cmluZyhlcnJvciksXG4gICAgICB9KTtcblxuICAgICAgYXdhaXQgdGhpcy51cGRhdGVNaWdyYXRpb25TdGF0dXMoYXBpTmFtZSwge1xuICAgICAgICBkYXRhVmFsaWRhdGlvblN0YXR1czogJ2ZhaWxlZCcsXG4gICAgICB9KTtcblxuICAgICAgdGhyb3cgZXJyb3I7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEdldCBzYW1wbGUgcmVjb3JkcyBmcm9tIFJEUyBmb3IgdmFsaWRhdGlvblxuICAgKi9cbiAgcHJpdmF0ZSBhc3luYyBnZXRTYW1wbGVSZWNvcmRzRnJvbVJkcyhcbiAgICBhcGlOYW1lOiBzdHJpbmcsXG4gICAgc2FtcGxlU2l6ZTogbnVtYmVyXG4gICk6IFByb21pc2U8YW55W10+IHtcbiAgICB0cnkge1xuICAgICAgc3dpdGNoIChhcGlOYW1lKSB7XG4gICAgICAgIGNhc2UgJ3VzZXJzJzpcbiAgICAgICAgICByZXR1cm4gYXdhaXQgdGhpcy5wcmlzbWEudXNlci5maW5kTWFueSh7XG4gICAgICAgICAgICB0YWtlOiBzYW1wbGVTaXplLFxuICAgICAgICAgIH0pO1xuICAgICAgICBjYXNlICd0aGVyYXBpc3QtcHJvZmlsZXMnOlxuICAgICAgICAgIHJldHVybiBhd2FpdCB0aGlzLnByaXNtYS50aGVyYXBpc3RQcm9maWxlLmZpbmRNYW55KHtcbiAgICAgICAgICAgIHRha2U6IHNhbXBsZVNpemUsXG4gICAgICAgICAgfSk7XG4gICAgICAgIGNhc2UgJ2NsaWVudC1wcm9maWxlcyc6XG4gICAgICAgICAgcmV0dXJuIGF3YWl0IHRoaXMucHJpc21hLmNsaWVudFByb2ZpbGUuZmluZE1hbnkoe1xuICAgICAgICAgICAgdGFrZTogc2FtcGxlU2l6ZSxcbiAgICAgICAgICB9KTtcbiAgICAgICAgY2FzZSAnYXBwb2ludG1lbnRzJzpcbiAgICAgICAgICByZXR1cm4gYXdhaXQgdGhpcy5wcmlzbWEuYXBwb2ludG1lbnQuZmluZE1hbnkoe1xuICAgICAgICAgICAgdGFrZTogc2FtcGxlU2l6ZSxcbiAgICAgICAgICB9KTtcbiAgICAgICAgY2FzZSAnY2xpbmljYWwtbm90ZXMnOlxuICAgICAgICAgIHJldHVybiBhd2FpdCB0aGlzLnByaXNtYS5jbGluaWNhbE5vdGUuZmluZE1hbnkoe1xuICAgICAgICAgICAgdGFrZTogc2FtcGxlU2l6ZSxcbiAgICAgICAgICB9KTtcbiAgICAgICAgY2FzZSAnb3JnYW5pemF0aW9ucyc6XG4gICAgICAgICAgcmV0dXJuIGF3YWl0IHRoaXMucHJpc21hLm9yZ2FuaXphdGlvbi5maW5kTWFueSh7XG4gICAgICAgICAgICB0YWtlOiBzYW1wbGVTaXplLFxuICAgICAgICAgIH0pO1xuICAgICAgICBkZWZhdWx0OlxuICAgICAgICAgIGxvZ2dlci53YXJuKCdVbmtub3duIEFQSSBmb3IgUkRTIHNhbXBsaW5nJywgeyBhcGlOYW1lIH0pO1xuICAgICAgICAgIHJldHVybiBbXTtcbiAgICAgIH1cbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgbG9nZ2VyLmVycm9yKCdGYWlsZWQgdG8gZ2V0IHNhbXBsZSByZWNvcmRzIGZyb20gUkRTJywge1xuICAgICAgICBhcGlOYW1lLFxuICAgICAgICBlcnJvcjogZXJyb3IgaW5zdGFuY2VvZiBFcnJvciA/IGVycm9yLm1lc3NhZ2UgOiBTdHJpbmcoZXJyb3IpLFxuICAgICAgfSk7XG4gICAgICB0aHJvdyBlcnJvcjtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogR2V0IHJlY29yZCBmcm9tIER5bmFtb0RCXG4gICAqL1xuICBwcml2YXRlIGFzeW5jIGdldFJlY29yZEZyb21EeW5hbW9EQihhcGlOYW1lOiBzdHJpbmcsIHJlY29yZElkOiBzdHJpbmcpOiBQcm9taXNlPGFueSB8IG51bGw+IHtcbiAgICB0cnkge1xuICAgICAgY29uc3QgdGFibGVOYW1lID0gdGhpcy5nZXRUYWJsZU5hbWUoYXBpTmFtZSk7XG5cbiAgICAgIGNvbnN0IHJlc3VsdCA9IGF3YWl0IHRoaXMuZHluYW1vQ2xpZW50LnNlbmQoXG4gICAgICAgIG5ldyBHZXRDb21tYW5kKHtcbiAgICAgICAgICBUYWJsZU5hbWU6IHRhYmxlTmFtZSxcbiAgICAgICAgICBLZXk6IHsgaWQ6IHJlY29yZElkIH0sXG4gICAgICAgIH0pXG4gICAgICApO1xuXG4gICAgICByZXR1cm4gcmVzdWx0Lkl0ZW0gfHwgbnVsbDtcbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgbG9nZ2VyLmVycm9yKCdGYWlsZWQgdG8gZ2V0IHJlY29yZCBmcm9tIER5bmFtb0RCJywge1xuICAgICAgICBhcGlOYW1lLFxuICAgICAgICByZWNvcmRJZCxcbiAgICAgICAgZXJyb3I6IGVycm9yIGluc3RhbmNlb2YgRXJyb3IgPyBlcnJvci5tZXNzYWdlIDogU3RyaW5nKGVycm9yKSxcbiAgICAgIH0pO1xuICAgICAgdGhyb3cgZXJyb3I7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIENvbXBhcmUgUkRTIGFuZCBEeW5hbW9EQiByZWNvcmRzIGZvciBpbmNvbnNpc3RlbmNpZXNcbiAgICovXG4gIHByaXZhdGUgY29tcGFyZVJlY29yZHMocmRzUmVjb3JkOiBhbnksIGR5bmFtb1JlY29yZDogYW55KTogTWlncmF0aW9uSW5jb25zaXN0ZW5jeVtdIHtcbiAgICBjb25zdCBpbmNvbnNpc3RlbmNpZXM6IE1pZ3JhdGlvbkluY29uc2lzdGVuY3lbXSA9IFtdO1xuICAgIGNvbnN0IGtleUZpZWxkcyA9IFsnaWQnLCAnZW1haWwnLCAnbmFtZScsICdzdGF0dXMnLCAnY3JlYXRlZEF0JywgJ3VwZGF0ZWRBdCddO1xuXG4gICAgZm9yIChjb25zdCBmaWVsZCBvZiBrZXlGaWVsZHMpIHtcbiAgICAgIGlmIChmaWVsZCBpbiByZHNSZWNvcmQgJiYgZmllbGQgaW4gZHluYW1vUmVjb3JkKSB7XG4gICAgICAgIGNvbnN0IHJkc1ZhbHVlID0gcmRzUmVjb3JkW2ZpZWxkXTtcbiAgICAgICAgY29uc3QgZHluYW1vVmFsdWUgPSBkeW5hbW9SZWNvcmRbZmllbGRdO1xuXG4gICAgICAgIC8vIE5vcm1hbGl6ZSB2YWx1ZXMgZm9yIGNvbXBhcmlzb25cbiAgICAgICAgY29uc3QgcmRzTm9ybWFsaXplZCA9IHRoaXMubm9ybWFsaXplVmFsdWUocmRzVmFsdWUpO1xuICAgICAgICBjb25zdCBkeW5hbW9Ob3JtYWxpemVkID0gdGhpcy5ub3JtYWxpemVWYWx1ZShkeW5hbW9WYWx1ZSk7XG5cbiAgICAgICAgaWYgKHJkc05vcm1hbGl6ZWQgIT09IGR5bmFtb05vcm1hbGl6ZWQpIHtcbiAgICAgICAgICBpbmNvbnNpc3RlbmNpZXMucHVzaCh7XG4gICAgICAgICAgICByZWNvcmRJZDogcmRzUmVjb3JkLmlkLFxuICAgICAgICAgICAgZmllbGQsXG4gICAgICAgICAgICBkeW5hbW9WYWx1ZSxcbiAgICAgICAgICAgIHJkc1ZhbHVlLFxuICAgICAgICAgICAgc2V2ZXJpdHk6ICd3YXJuaW5nJyxcbiAgICAgICAgICB9KTtcbiAgICAgICAgfVxuICAgICAgfVxuICAgIH1cblxuICAgIHJldHVybiBpbmNvbnNpc3RlbmNpZXM7XG4gIH1cblxuICAvKipcbiAgICogTm9ybWFsaXplIHZhbHVlIGZvciBjb21wYXJpc29uXG4gICAqL1xuICBwcml2YXRlIG5vcm1hbGl6ZVZhbHVlKHZhbHVlOiBhbnkpOiBzdHJpbmcge1xuICAgIGlmICh2YWx1ZSA9PT0gbnVsbCB8fCB2YWx1ZSA9PT0gdW5kZWZpbmVkKSB7XG4gICAgICByZXR1cm4gJ251bGwnO1xuICAgIH1cblxuICAgIGlmICh2YWx1ZSBpbnN0YW5jZW9mIERhdGUpIHtcbiAgICAgIHJldHVybiB2YWx1ZS50b0lTT1N0cmluZygpO1xuICAgIH1cblxuICAgIGlmICh0eXBlb2YgdmFsdWUgPT09ICdvYmplY3QnKSB7XG4gICAgICByZXR1cm4gSlNPTi5zdHJpbmdpZnkodmFsdWUpO1xuICAgIH1cblxuICAgIHJldHVybiBTdHJpbmcodmFsdWUpO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldCBEeW5hbW9EQiB0YWJsZSBuYW1lIGZvciBBUElcbiAgICovXG4gIHByaXZhdGUgZ2V0VGFibGVOYW1lKGFwaU5hbWU6IHN0cmluZyk6IHN0cmluZyB7XG4gICAgY29uc3QgdGFibGVNYXA6IFJlY29yZDxzdHJpbmcsIHN0cmluZz4gPSB7XG4gICAgICB1c2VyczogcHJvY2Vzcy5lbnYuVVNFUlNfVEFCTEUgfHwgJ3VzZXJzJyxcbiAgICAgICd0aGVyYXBpc3QtcHJvZmlsZXMnOiBwcm9jZXNzLmVudi5USEVSQVBJU1RfUFJPRklMRVNfVEFCTEUgfHwgJ3RoZXJhcGlzdC1wcm9maWxlcycsXG4gICAgICAnY2xpZW50LXByb2ZpbGVzJzogcHJvY2Vzcy5lbnYuQ0xJRU5UX1BST0ZJTEVTX1RBQkxFIHx8ICdjbGllbnQtcHJvZmlsZXMnLFxuICAgICAgYXBwb2ludG1lbnRzOiBwcm9jZXNzLmVudi5BUFBPSU5UTUVOVFNfVEFCTEUgfHwgJ2FwcG9pbnRtZW50cycsXG4gICAgICAnY2xpbmljYWwtbm90ZXMnOiBwcm9jZXNzLmVudi5DTElOSUNBTF9OT1RFU19UQUJMRSB8fCAnY2xpbmljYWwtbm90ZXMnLFxuICAgICAgb3JnYW5pemF0aW9uczogcHJvY2Vzcy5lbnYuT1JHQU5JWkFUSU9OU19UQUJMRSB8fCAnb3JnYW5pemF0aW9ucycsXG4gICAgICAndGhlcmFwaXN0cyc6IHByb2Nlc3MuZW52LkRPQ1RPUlNfVEFCTEUgfHwgJ2RvY3RvcnMnLFxuICAgICAgJ3RoZXJhcGlzdC1wcm9maWxlJzogcHJvY2Vzcy5lbnYuRE9DVE9SX1BST0ZJTEVTX1RBQkxFIHx8ICdkb2N0b3ItcHJvZmlsZXMnLFxuICAgICAgJ2NvbnN1bHRhdGlvbi1zZXJ2aWNlcyc6IHByb2Nlc3MuZW52LkNPTlNVTFRBVElPTl9TRVJWSUNFU19UQUJMRSB8fCAnY29uc3VsdGF0aW9uLXNlcnZpY2VzJyxcbiAgICAgICd0aGVyYXBpc3QtYXZhaWxhYmlsaXR5JzogcHJvY2Vzcy5lbnYuRE9DVE9SX0FWQUlMQUJJTElUWV9UQUJMRSB8fCAnZG9jdG9yLWF2YWlsYWJpbGl0eScsXG4gICAgfTtcblxuICAgIHJldHVybiB0YWJsZU1hcFthcGlOYW1lXSB8fCBhcGlOYW1lO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldCBtaWdyYXRpb24gcmVwb3J0IGZvciBhbGwgQVBJc1xuICAgKi9cbiAgYXN5bmMgZ2V0TWlncmF0aW9uUmVwb3J0KCk6IFByb21pc2U8e1xuICAgIHRpbWVzdGFtcDogc3RyaW5nO1xuICAgIHRvdGFsQXBpczogbnVtYmVyO1xuICAgIG1pZ3JhdGVkQXBpczogbnVtYmVyO1xuICAgIGluUHJvZ3Jlc3NBcGlzOiBudW1iZXI7XG4gICAgZmFpbGVkQXBpczogbnVtYmVyO1xuICAgIHN0YXR1c2VzOiBNaWdyYXRpb25FbmRwb2ludFN0YXR1c1tdO1xuICB9PiB7XG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IHN0YXR1c2VzID0gYXdhaXQgdGhpcy5nZXRBbGxNaWdyYXRpb25TdGF0dXNlcygpO1xuXG4gICAgICBjb25zdCBtaWdyYXRlZEFwaXMgPSBzdGF0dXNlcy5maWx0ZXIoKHMpID0+IHMuc3RhdHVzID09PSAnY29tcGxldGVkJykubGVuZ3RoO1xuICAgICAgY29uc3QgaW5Qcm9ncmVzc0FwaXMgPSBzdGF0dXNlcy5maWx0ZXIoKHMpID0+IHMuc3RhdHVzID09PSAnaW5fcHJvZ3Jlc3MnKS5sZW5ndGg7XG4gICAgICBjb25zdCBmYWlsZWRBcGlzID0gc3RhdHVzZXMuZmlsdGVyKChzKSA9PiBzLnN0YXR1cyA9PT0gJ2ZhaWxlZCcpLmxlbmd0aDtcblxuICAgICAgcmV0dXJuIHtcbiAgICAgICAgdGltZXN0YW1wOiBuZXcgRGF0ZSgpLnRvSVNPU3RyaW5nKCksXG4gICAgICAgIHRvdGFsQXBpczogc3RhdHVzZXMubGVuZ3RoLFxuICAgICAgICBtaWdyYXRlZEFwaXMsXG4gICAgICAgIGluUHJvZ3Jlc3NBcGlzLFxuICAgICAgICBmYWlsZWRBcGlzLFxuICAgICAgICBzdGF0dXNlcyxcbiAgICAgIH07XG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIGxvZ2dlci5lcnJvcignRmFpbGVkIHRvIGdldCBtaWdyYXRpb24gcmVwb3J0Jywge1xuICAgICAgICBlcnJvcjogZXJyb3IgaW5zdGFuY2VvZiBFcnJvciA/IGVycm9yLm1lc3NhZ2UgOiBTdHJpbmcoZXJyb3IpLFxuICAgICAgfSk7XG4gICAgICB0aHJvdyBlcnJvcjtcbiAgICB9XG4gIH1cbn1cbiJdfQ==