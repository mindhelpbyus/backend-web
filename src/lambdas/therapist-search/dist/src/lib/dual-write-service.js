"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DualWriteService = void 0;
const lib_dynamodb_1 = require("@aws-sdk/lib-dynamodb");
const logger_1 = require("../shared/logger");
const logger = new logger_1.Logger('DualWriteService');
/**
 * Dual-write service for managing writes to both DynamoDB and RDS during migration
 * Ensures data consistency between the two systems during the transition period
 */
class DualWriteService {
    constructor(prisma, dynamoClient, featureFlagService) {
        this.prisma = prisma;
        this.dynamoClient = dynamoClient;
        this.featureFlagService = featureFlagService;
    }
    /**
     * Write user data to both DynamoDB and RDS based on feature flag
     */
    async writeUser(userId, userData, entityType) {
        const flagName = `${entityType}-rds`;
        const useRds = this.featureFlagService.isEnabled(flagName);
        logger.info('Writing user data', {
            userId,
            entityType,
            useRds,
        });
        if (useRds) {
            // Primary write to RDS via Prisma
            try {
                const rdsResult = await this.writeToRds(userData, entityType);
                logger.info('Primary write to RDS successful', {
                    userId,
                    entityType,
                });
                // Secondary write to DynamoDB for consistency
                try {
                    await this.writeToDynamoDB(userId, userData, entityType);
                    logger.info('Secondary write to DynamoDB successful', {
                        userId,
                        entityType,
                    });
                }
                catch (error) {
                    logger.warn('Secondary write to DynamoDB failed', {
                        userId,
                        entityType,
                        error: error instanceof Error ? error.message : String(error),
                    });
                    // Don't throw - primary write succeeded
                }
                return rdsResult;
            }
            catch (error) {
                logger.error('Primary write to RDS failed', {
                    userId,
                    entityType,
                    error: error instanceof Error ? error.message : String(error),
                });
                throw error;
            }
        }
        else {
            // Primary write to DynamoDB
            try {
                const dynamoResult = await this.writeToDynamoDB(userId, userData, entityType);
                logger.info('Primary write to DynamoDB successful', {
                    userId,
                    entityType,
                });
                // Secondary write to RDS for preparation
                try {
                    await this.writeToRds(userData, entityType);
                    logger.info('Secondary write to RDS successful', {
                        userId,
                        entityType,
                    });
                }
                catch (error) {
                    logger.warn('Secondary write to RDS failed', {
                        userId,
                        entityType,
                        error: error instanceof Error ? error.message : String(error),
                    });
                    // Don't throw - primary write succeeded
                }
                return dynamoResult;
            }
            catch (error) {
                logger.error('Primary write to DynamoDB failed', {
                    userId,
                    entityType,
                    error: error instanceof Error ? error.message : String(error),
                });
                throw error;
            }
        }
    }
    /**
     * Read user data from appropriate source based on feature flag
     */
    async readUser(userId, entityType) {
        const flagName = `${entityType}-rds`;
        const useRds = this.featureFlagService.isEnabled(flagName);
        logger.info('Reading user data', {
            userId,
            entityType,
            useRds,
        });
        if (useRds) {
            return await this.readFromRds(userId, entityType);
        }
        else {
            return await this.readFromDynamoDB(userId, entityType);
        }
    }
    /**
     * Write data to RDS via Prisma
     */
    async writeToRds(data, entityType) {
        try {
            // Transform data format if needed
            const transformedData = this.transformToPrismaFormat(data, entityType);
            // Write based on entity type
            switch (entityType) {
                case 'user':
                    return await this.prisma.user.create({
                        data: transformedData,
                    });
                case 'therapist-profile':
                    return await this.prisma.therapistProfile.create({
                        data: transformedData,
                    });
                case 'client-profile':
                    return await this.prisma.clientProfile.create({
                        data: transformedData,
                    });
                case 'appointment':
                    return await this.prisma.appointment.create({
                        data: transformedData,
                    });
                case 'clinical-note':
                    return await this.prisma.clinicalNote.create({
                        data: transformedData,
                    });
                default:
                    throw new Error(`Unknown entity type: ${entityType}`);
            }
        }
        catch (error) {
            logger.error('RDS write failed', {
                entityType,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Write data to DynamoDB
     */
    async writeToDynamoDB(id, data, entityType) {
        try {
            const tableName = this.getTableName(entityType);
            const item = {
                id,
                ...data,
                timestamp: new Date().toISOString(),
            };
            await this.dynamoClient.send(new lib_dynamodb_1.PutCommand({
                TableName: tableName,
                Item: item,
            }));
            return item;
        }
        catch (error) {
            logger.error('DynamoDB write failed', {
                entityType,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Read data from RDS via Prisma
     */
    async readFromRds(id, entityType) {
        try {
            const numId = parseInt(id, 10);
            switch (entityType) {
                case 'user':
                    return await this.prisma.user.findUnique({
                        where: { id: numId },
                    });
                case 'therapist-profile':
                    return await this.prisma.therapistProfile.findUnique({
                        where: { userId: numId },
                    });
                case 'client-profile':
                    return await this.prisma.clientProfile.findUnique({
                        where: { userId: numId },
                    });
                case 'appointment':
                    return await this.prisma.appointment.findUnique({
                        where: { id: numId },
                    });
                case 'clinical-note':
                    return await this.prisma.clinicalNote.findUnique({
                        where: { id: numId },
                    });
                default:
                    throw new Error(`Unknown entity type: ${entityType}`);
            }
        }
        catch (error) {
            logger.error('RDS read failed', {
                entityType,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Read data from DynamoDB
     */
    async readFromDynamoDB(id, entityType) {
        try {
            const tableName = this.getTableName(entityType);
            const result = await this.dynamoClient.send(new lib_dynamodb_1.GetCommand({
                TableName: tableName,
                Key: { id },
            }));
            return result.Item || null;
        }
        catch (error) {
            logger.error('DynamoDB read failed', {
                entityType,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Transform data from DynamoDB format to Prisma format
     */
    transformToPrismaFormat(data, entityType) {
        // Add entity-specific transformations as needed
        switch (entityType) {
            case 'user':
                return {
                    email: data.email,
                    firstName: data.firstName || '',
                    lastName: data.lastName || '',
                    role: data.role || 'client',
                    isActive: data.isActive !== false,
                };
            default:
                return data;
        }
    }
    /**
     * Get DynamoDB table name for entity type
     */
    getTableName(entityType) {
        const tableMap = {
            user: process.env.USERS_TABLE || 'users',
            'therapist-profile': process.env.THERAPIST_PROFILES_TABLE || 'therapist-profiles',
            'client-profile': process.env.CLIENT_PROFILES_TABLE || 'client-profiles',
            appointment: process.env.APPOINTMENTS_TABLE || 'appointments',
            'clinical-note': process.env.CLINICAL_NOTES_TABLE || 'clinical-notes',
        };
        return tableMap[entityType] || entityType;
    }
}
exports.DualWriteService = DualWriteService;
//# sourceMappingURL=dual-write-service.js.map