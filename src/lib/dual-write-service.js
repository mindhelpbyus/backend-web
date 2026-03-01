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
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiZHVhbC13cml0ZS1zZXJ2aWNlLmpzIiwic291cmNlUm9vdCI6IiIsInNvdXJjZXMiOlsiZHVhbC13cml0ZS1zZXJ2aWNlLnRzIl0sIm5hbWVzIjpbXSwibWFwcGluZ3MiOiI7OztBQUVBLHdEQUF1RjtBQUN2Riw2Q0FBMEM7QUFHMUMsTUFBTSxNQUFNLEdBQUcsSUFBSSxlQUFNLENBQUMsa0JBQWtCLENBQUMsQ0FBQztBQUU5Qzs7O0dBR0c7QUFDSCxNQUFhLGdCQUFnQjtJQUszQixZQUNFLE1BQW9CLEVBQ3BCLFlBQW9DLEVBQ3BDLGtCQUFzQztRQUV0QyxJQUFJLENBQUMsTUFBTSxHQUFHLE1BQU0sQ0FBQztRQUNyQixJQUFJLENBQUMsWUFBWSxHQUFHLFlBQVksQ0FBQztRQUNqQyxJQUFJLENBQUMsa0JBQWtCLEdBQUcsa0JBQWtCLENBQUM7SUFDL0MsQ0FBQztJQUVEOztPQUVHO0lBQ0gsS0FBSyxDQUFDLFNBQVMsQ0FDYixNQUFjLEVBQ2QsUUFBNkIsRUFDN0IsVUFBa0I7UUFFbEIsTUFBTSxRQUFRLEdBQUcsR0FBRyxVQUFVLE1BQU0sQ0FBQztRQUNyQyxNQUFNLE1BQU0sR0FBRyxJQUFJLENBQUMsa0JBQWtCLENBQUMsU0FBUyxDQUFDLFFBQVEsQ0FBQyxDQUFDO1FBRTNELE1BQU0sQ0FBQyxJQUFJLENBQUMsbUJBQW1CLEVBQUU7WUFDL0IsTUFBTTtZQUNOLFVBQVU7WUFDVixNQUFNO1NBQ1AsQ0FBQyxDQUFDO1FBRUgsSUFBSSxNQUFNLEVBQUUsQ0FBQztZQUNYLGtDQUFrQztZQUNsQyxJQUFJLENBQUM7Z0JBQ0gsTUFBTSxTQUFTLEdBQUcsTUFBTSxJQUFJLENBQUMsVUFBVSxDQUFDLFFBQVEsRUFBRSxVQUFVLENBQUMsQ0FBQztnQkFDOUQsTUFBTSxDQUFDLElBQUksQ0FBQyxpQ0FBaUMsRUFBRTtvQkFDN0MsTUFBTTtvQkFDTixVQUFVO2lCQUNYLENBQUMsQ0FBQztnQkFFSCw4Q0FBOEM7Z0JBQzlDLElBQUksQ0FBQztvQkFDSCxNQUFNLElBQUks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LE1BQU07Z0JBQ1QsT0FBTztvQkFDTCxLQUFLLEVBQUUsSUFBSSxDQUFDLEtBQUs7b0JBQ2pCLFNBQVMsRUFBRSxJQUFJLENBQUMsU0FBUyxJQUFJLEVBQUU7b0JBQy9CLFFBQVEsRUFBRSxJQUFJLENBQUMsUUFBUSxJQUFJLEVBQUU7b0JBQzdCLElBQUksRUFBRSxJQUFJLENBQUMsSUFBSSxJQUFJLFFBQVE7b0JBQzNCLFFBQVEsRUFBRSxJQUFJLENBQUMsUUFBUSxLQUFLLEtBQUs7aUJBQ2xDLENBQUM7WUFDSjtnQkFDRSxPQUFPLElBQUksQ0FBQztRQUNoQixDQUFDO0lBQ0gsQ0FBQztJQUVEOztPQUVHO0lBQ0ssWUFBWSxDQUFDLFVBQWtCO1FBQ3JDLE1BQU0sUUFBUSxHQUEyQjtZQUN2QyxJQUFJLEVBQUUsT0FBTyxDQUFDLEdBQUcsQ0FBQyxXQUFXLElBQUksT0FBTztZQUN4QyxtQkFBbUIsRUFBRSxPQUFPLENBQUMsR0FBRyxDQUFDLHdCQUF3QixJQUFJLG9CQUFvQjtZQUNqRixnQkFBZ0IsRUFBRSxPQUFPLENBQUMsR0FBRyxDQUFDLHFCQUFxQixJQUFJLGlCQUFpQjtZQUN4RSxXQUFXLEVBQUUsT0FBTyxDQUFDLEdBQUcsQ0FBQyxrQkFBa0IsSUFBSSxjQUFjO1lBQzdELGVBQWUsRUFBRSxPQUFPLENBQUMsR0FBRyxDQUFDLG9CQUFvQixJQUFJLGdCQUFnQjtTQUN0RSxDQUFDO1FBRUYsT0FBTyxRQUFRLENBQUMsVUFBVSxDQUFDLElBQUksVUFBVSxDQUFDO0lBQzVDLENBQUM7Q0FDRjtBQXRURCw0Q0FzVEMiLCJzb3VyY2VzQ29udGVudCI6WyJpbXBvcnQgeyBQcmlzbWFDbGllbnQgfSBmcm9tICdAcHJpc21hL2NsaWVudCc7XG5pbXBvcnQgeyBEeW5hbW9EQkNsaWVudCB9IGZyb20gJ0Bhd3Mtc2RrL2NsaWVudC1keW5hbW9kYic7XG5pbXBvcnQgeyBEeW5hbW9EQkRvY3VtZW50Q2xpZW50LCBQdXRDb21tYW5kLCBHZXRDb21tYW5kIH0gZnJvbSAnQGF3cy1zZGsvbGliLWR5bmFtb2RiJztcbmltcG9ydCB7IExvZ2dlciB9IGZyb20gJy4uL3NoYXJlZC9sb2dnZXInO1xuaW1wb3J0IHsgRmVhdHVyZUZsYWdTZXJ2aWNlIH0gZnJvbSAnLi9mZWF0dXJlLWZsYWctc2VydmljZSc7XG5cbmNvbnN0IGxvZ2dlciA9IG5ldyBMb2dnZXIoJ0R1YWxXcml0ZVNlcnZpY2UnKTtcblxuLyoqXG4gKiBEdWFsLXdyaXRlIHNlcnZpY2UgZm9yIG1hbmFnaW5nIHdyaXRlcyB0byBib3RoIER5bmFtb0RCIGFuZCBSRFMgZHVyaW5nIG1pZ3JhdGlvblxuICogRW5zdXJlcyBkYXRhIGNvbnNpc3RlbmN5IGJldHdlZW4gdGhlIHR3byBzeXN0ZW1zIGR1cmluZyB0aGUgdHJhbnNpdGlvbiBwZXJpb2RcbiAqL1xuZXhwb3J0IGNsYXNzIER1YWxXcml0ZVNlcnZpY2Uge1xuICBwcml2YXRlIHByaXNtYTogUHJpc21hQ2xpZW50O1xuICBwcml2YXRlIGR5bmFtb0NsaWVudDogRHluYW1vREJEb2N1bWVudENsaWVudDtcbiAgcHJpdmF0ZSBmZWF0dXJlRmxhZ1NlcnZpY2U6IEZlYXR1cmVGbGFnU2VydmljZTtcblxuICBjb25zdHJ1Y3RvcihcbiAgICBwcmlzbWE6IFByaXNtYUNsaWVudCxcbiAgICBkeW5hbW9DbGllbnQ6IER5bmFtb0RCRG9jdW1lbnRDbGllbnQsXG4gICAgZmVhdHVyZUZsYWdTZXJ2aWNlOiBGZWF0dXJlRmxhZ1NlcnZpY2VcbiAgKSB7XG4gICAgdGhpcy5wcmlzbWEgPSBwcmlzbWE7XG4gICAgdGhpcy5keW5hbW9DbGllbnQgPSBkeW5hbW9DbGllbnQ7XG4gICAgdGhpcy5mZWF0dXJlRmxhZ1NlcnZpY2UgPSBmZWF0dXJlRmxhZ1NlcnZpY2U7XG4gIH1cblxuICAvKipcbiAgICogV3JpdGUgdXNlciBkYXRhIHRvIGJvdGggRHluYW1vREIgYW5kIFJEUyBiYXNlZCBvbiBmZWF0dXJlIGZsYWdcbiAgICovXG4gIGFzeW5jIHdyaXRlVXNlcihcbiAgICB1c2VySWQ6IHN0cmluZyxcbiAgICB1c2VyRGF0YTogUmVjb3JkPHN0cmluZywgYW55PixcbiAgICBlbnRpdHlUeXBlOiBzdHJpbmdcbiAgKTogUHJvbWlzZTxhbnk+IHtcbiAgICBjb25zdCBmbGFnTmFtZSA9IGAke2VudGl0eVR5cGV9LXJkc2A7XG4gICAgY29uc3QgdXNlUmRzID0gdGhpcy5mZWF0dXJlRmxhZ1NlcnZpY2UuaXNFbmFibGVkKGZsYWdOYW1lKTtcblxuICAgIGxvZ2dlci5pbmZvKCdXcml0aW5nIHVzZXIgZGF0YScsIHtcbiAgICAgIHVzZXJJZCxcbiAgICAgIGVudGl0eVR5cGUsXG4gICAgICB1c2VSZHMsXG4gICAgfSk7XG5cbiAgICBpZiAodXNlUmRzKSB7XG4gICAgICAvLyBQcmltYXJ5IHdyaXRlIHRvIFJEUyB2aWEgUHJpc21hXG4gICAgICB0cnkge1xuICAgICAgICBjb25zdCByZHNSZXN1bHQgPSBhd2FpdCB0aGlzLndyaXRlVG9SZHModXNlckRhdGEsIGVudGl0eVR5cGUpO1xuICAgICAgICBsb2dnZXIuaW5mbygnUHJpbWFyeSB3cml0ZSB0byBSRFMgc3VjY2Vzc2Z1bCcsIHtcbiAgICAgICAgICB1c2VySWQsXG4gICAgICAgICAgZW50aXR5VHlwZSxcbiAgICAgICAgfSk7XG5cbiAgICAgICAgLy8gU2Vjb25kYXJ5IHdyaXRlIHRvIER5bmFtb0RCIGZvciBjb25zaXN0ZW5jeVxuICAgICAgICB0cnkge1xuICAgICAgICAgIGF3YWl0IHRoaXMud3JpdGVUb0R5bmFtb0RCKHVzZXJJZCwgdXNlckRhdGEsIGVudGl0eVR5cGUpO1xuICAgICAgICAgIGxvZ2dlci5pbmZvKCdTZWNvbmRhcnkgd3JpdGUgdG8gRHluYW1vREIgc3VjY2Vzc2Z1bCcsIHtcbiAgICAgICAgICAgIHVzZXJJZCxcbiAgICAgICAgICAgIGVudGl0eVR5cGUsXG4gICAgICAgICAgfSk7XG4gICAgICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICAgICAgbG9nZ2VyLndhcm4oJ1NlY29uZGFyeSB3cml0ZSB0byBEeW5hbW9EQiBmYWlsZWQnLCB7XG4gICAgICAgICAgICB1c2VySWQsXG4gICAgICAgICAgICBlbnRpdHlUeXBlLFxuICAgICAgICAgICAgZXJyb3I6IGVycm9yIGluc3RhbmNlb2YgRXJyb3IgPyBlcnJvci5tZXNzYWdlIDogU3RyaW5nKGVycm9yKSxcbiAgICAgICAgICB9KTtcbiAgICAgICAgICAvLyBEb24ndCB0aHJvdyAtIHByaW1hcnkgd3JpdGUgc3VjY2VlZGVkXG4gICAgICAgIH1cblxuICAgICAgICByZXR1cm4gcmRzUmVzdWx0O1xuICAgICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgICAgbG9nZ2VyLmVycm9yKCdQcmltYXJ5IHdyaXRlIHRvIFJEUyBmYWlsZWQnLCB7XG4gICAgICAgICAgdXNlcklkLFxuICAgICAgICAgIGVudGl0eVR5cGUsXG4gICAgICAgICAgZXJyb3I6IGVycm9yIGluc3RhbmNlb2YgRXJyb3IgPyBlcnJvci5tZXNzYWdlIDogU3RyaW5nKGVycm9yKSxcbiAgICAgICAgfSk7XG4gICAgICAgIHRocm93IGVycm9yO1xuICAgICAgfVxuICAgIH0gZWxzZSB7XG4gICAgICAvLyBQcmltYXJ5IHdyaXRlIHRvIER5bmFtb0RCXG4gICAgICB0cnkge1xuICAgICAgICBjb25zdCBkeW5hbW9SZXN1bHQgPSBhd2FpdCB0aGlzLndyaXRlVG9EeW5hbW9EQih1c2VySWQsIHVzZXJEYXRhLCBlbnRpdHlUeXBlKTtcbiAgICAgICAgbG9nZ2VyLmluZm8oJ1ByaW1hcnkgd3JpdGUgdG8gRHluYW1vREIgc3VjY2Vzc2Z1bCcsIHtcbiAgICAgICAgICB1c2VySWQsXG4gICAgICAgICAgZW50aXR5VHlwZSxcbiAgICAgICAgfSk7XG5cbiAgICAgICAgLy8gU2Vjb25kYXJ5IHdyaXRlIHRvIFJEUyBmb3IgcHJlcGFyYXRpb25cbiAgICAgICAgdHJ5IHtcbiAgICAgICAgICBhd2FpdCB0aGlzLndyaXRlVG9SZHModXNlckRhdGEsIGVudGl0eVR5cGUpO1xuICAgICAgICAgIGxvZ2dlci5pbmZvKCdTZWNvbmRhcnkgd3JpdGUgdG8gUkRTIHN1Y2Nlc3NmdWwnLCB7XG4gICAgICAgICAgICB1c2VySWQsXG4gICAgICAgICAgICBlbnRpdHlUeXBlLFxuICAgICAgICAgIH0pO1xuICAgICAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgICAgIGxvZ2dlci53YXJuKCdTZWNvbmRhcnkgd3JpdGUgdG8gUkRTIGZhaWxlZCcsIHtcbiAgICAgICAgICAgIHVzZXJJZCxcbiAgICAgICAgICAgIGVudGl0eVR5cGUsXG4gICAgICAgICAgICBlcnJvcjogZXJyb3IgaW5zdGFuY2VvZiBFcnJvciA/IGVycm9yLm1lc3NhZ2UgOiBTdHJpbmcoZXJyb3IpLFxuICAgICAgICAgIH0pO1xuICAgICAgICAgIC8vIERvbid0IHRocm93IC0gcHJpbWFyeSB3cml0ZSBzdWNjZWVkZWRcbiAgICAgICAgfVxuXG4gICAgICAgIHJldHVybiBkeW5hbW9SZXN1bHQ7XG4gICAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgICBsb2dnZXIuZXJyb3IoJ1ByaW1hcnkgd3JpdGUgdG8gRHluYW1vREIgZmFpbGVkJywge1xuICAgICAgICAgIHVzZXJJZCxcbiAgICAgICAgICBlbnRpdHlUeXBlLFxuICAgICAgICAgIGVycm9yOiBlcnJvciBpbnN0YW5jZW9mIEVycm9yID8gZXJyb3IubWVzc2FnZSA6IFN0cmluZyhlcnJvciksXG4gICAgICAgIH0pO1xuICAgICAgICB0aHJvdyBlcnJvcjtcbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogUmVhZCB1c2VyIGRhdGEgZnJvbSBhcHByb3ByaWF0ZSBzb3VyY2UgYmFzZWQgb24gZmVhdHVyZSBmbGFnXG4gICAqL1xuICBhc3luYyByZWFkVXNlcihcbiAgICB1c2VySWQ6IHN0cmluZyxcbiAgICBlbnRpdHlUeXBlOiBzdHJpbmdcbiAgKTogUHJvbWlzZTxSZWNvcmQ8c3RyaW5nLCBhbnk+IHwgbnVsbD4ge1xuICAgIGNvbnN0IGZsYWdOYW1lID0gYCR7ZW50aXR5VHlwZX0tcmRzYDtcbiAgICBjb25zdCB1c2VSZHMgPSB0aGlzLmZlYXR1cmVGbGFnU2VydmljZS5pc0VuYWJsZWQoZmxhZ05hbWUpO1xuXG4gICAgbG9nZ2VyLmluZm8oJ1JlYWRpbmcgdXNlciBkYXRhJywge1xuICAgICAgdXNlcklkLFxuICAgICAgZW50aXR5VHlwZSxcbiAgICAgIHVzZVJkcyxcbiAgICB9KTtcblxuICAgIGlmICh1c2VSZHMpIHtcbiAgICAgIHJldHVybiBhd2FpdCB0aGlzLnJlYWRGcm9tUmRzKHVzZXJJZCwgZW50aXR5VHlwZSk7XG4gICAgfSBlbHNlIHtcbiAgICAgIHJldHVybiBhd2FpdCB0aGlzLnJlYWRGcm9tRHluYW1vREIodXNlcklkLCBlbnRpdHlUeXBlKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogV3JpdGUgZGF0YSB0byBSRFMgdmlhIFByaXNtYVxuICAgKi9cbiAgcHJpdmF0ZSBhc3luYyB3cml0ZVRvUmRzKFxuICAgIGRhdGE6IFJlY29yZDxzdHJpbmcsIGFueT4sXG4gICAgZW50aXR5VHlwZTogc3RyaW5nXG4gICk6IFByb21pc2U8YW55PiB7XG4gICAgdHJ5IHtcbiAgICAgIC8vIFRyYW5zZm9ybSBkYXRhIGZvcm1hdCBpZiBuZWVkZWRcbiAgICAgIGNvbnN0IHRyYW5zZm9ybWVkRGF0YSA9IHRoaXMudHJhbnNmb3JtVG9QcmlzbWFGb3JtYXQoZGF0YSwgZW50aXR5VHlwZSk7XG5cbiAgICAgIC8vIFdyaXRlIGJhc2VkIG9uIGVudGl0eSB0eXBlXG4gICAgICBzd2l0Y2ggKGVudGl0eVR5cGUpIHtcbiAgICAgICAgY2FzZSAndXNlcic6XG4gICAgICAgICAgcmV0dXJuIGF3YWl0IHRoaXMucHJpc21hLnVzZXIuY3JlYXRlKHtcbiAgICAgICAgICAgIGRhdGE6IHRyYW5zZm9ybWVkRGF0YSBhcyBhbnksXG4gICAgICAgICAgfSk7XG4gICAgICAgIGNhc2UgJ3RoZXJhcGlzdC1wcm9maWxlJzpcbiAgICAgICAgICByZXR1cm4gYXdhaXQgdGhpcy5wcmlzbWEudGhlcmFwaXN0UHJvZmlsZS5jcmVhdGUoe1xuICAgICAgICAgICAgZGF0YTogdHJhbnNmb3JtZWREYXRhIGFzIGFueSxcbiAgICAgICAgICB9KTtcbiAgICAgICAgY2FzZSAnY2xpZW50LXByb2ZpbGUnOlxuICAgICAgICAgIHJldHVybiBhd2FpdCB0aGlzLnByaXNtYS5jbGllbnRQcm9maWxlLmNyZWF0ZSh7XG4gICAgICAgICAgICBkYXRhOiB0cmFuc2Zvcm1lZERhdGEgYXMgYW55LFxuICAgICAgICAgIH0pO1xuICAgICAgICBjYXNlICdhcHBvaW50bWVudCc6XG4gICAgICAgICAgcmV0dXJuIGF3YWl0IHRoaXMucHJpc21hLmFwcG9pbnRtZW50LmNyZWF0ZSh7XG4gICAgICAgICAgICBkYXRhOiB0cmFuc2Zvcm1lZERhdGEgYXMgYW55LFxuICAgICAgICAgIH0pO1xuICAgICAgICBjYXNlICdjbGluaWNhbC1ub3RlJzpcbiAgICAgICAgICByZXR1cm4gYXdhaXQgdGhpcy5wcmlzbWEuY2xpbmljYWxOb3RlLmNyZWF0ZSh7XG4gICAgICAgICAgICBkYXRhOiB0cmFuc2Zvcm1lZERhdGEgYXMgYW55LFxuICAgICAgICAgIH0pO1xuICAgICAgICBkZWZhdWx0OlxuICAgICAgICAgIHRocm93IG5ldyBFcnJvcihgVW5rbm93biBlbnRpdHkgdHlwZTogJHtlbnRpdHlUeXBlfWApO1xuICAgICAgfVxuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBsb2dnZXIuZXJyb3IoJ1JEUyB3cml0ZSBmYWlsZWQnLCB7XG4gICAgICAgIGVudGl0eVR5cGUsXG4gICAgICAgIGVycm9yOiBlcnJvciBpbnN0YW5jZW9mIEVycm9yID8gZXJyb3IubWVzc2FnZSA6IFN0cmluZyhlcnJvciksXG4gICAgICB9KTtcbiAgICAgIHRocm93IGVycm9yO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBXcml0ZSBkYXRhIHRvIER5bmFtb0RCXG4gICAqL1xuICBwcml2YXRlIGFzeW5jIHdyaXRlVG9EeW5hbW9EQihcbiAgICBpZDogc3RyaW5nLFxuICAgIGRhdGE6IFJlY29yZDxzdHJpbmcsIGFueT4sXG4gICAgZW50aXR5VHlwZTogc3RyaW5nXG4gICk6IFByb21pc2U8YW55PiB7XG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IHRhYmxlTmFtZSA9IHRoaXMuZ2V0VGFibGVOYW1lKGVudGl0eVR5cGUpO1xuICAgICAgY29uc3QgaXRlbSA9IHtcbiAgICAgICAgaWQsXG4gICAgICAgIC4uLmRhdGEsXG4gICAgICAgIHRpbWVzdGFtcDogbmV3IERhdGUoKS50b0lTT1N0cmluZygpLFxuICAgICAgfTtcblxuICAgICAgYXdhaXQgdGhpcy5keW5hbW9DbGllbnQuc2VuZChcbiAgICAgICAgbmV3IFB1dENvbW1hbmQoe1xuICAgICAgICAgIFRhYmxlTmFtZTogdGFibGVOYW1lLFxuICAgICAgICAgIEl0ZW06IGl0ZW0sXG4gICAgICAgIH0pXG4gICAgICApO1xuXG4gICAgICByZXR1cm4gaXRlbTtcbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgbG9nZ2VyLmVycm9yKCdEeW5hbW9EQiB3cml0ZSBmYWlsZWQnLCB7XG4gICAgICAgIGVudGl0eVR5cGUsXG4gICAgICAgIGVycm9yOiBlcnJvciBpbnN0YW5jZW9mIEVycm9yID8gZXJyb3IubWVzc2FnZSA6IFN0cmluZyhlcnJvciksXG4gICAgICB9KTtcbiAgICAgIHRocm93IGVycm9yO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBSZWFkIGRhdGEgZnJvbSBSRFMgdmlhIFByaXNtYVxuICAgKi9cbiAgcHJpdmF0ZSBhc3luYyByZWFkRnJvbVJkcyhcbiAgICBpZDogc3RyaW5nLFxuICAgIGVudGl0eVR5cGU6IHN0cmluZ1xuICApOiBQcm9taXNlPFJlY29yZDxzdHJpbmcsIGFueT4gfCBudWxsPiB7XG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IG51bUlkID0gcGFyc2VJbnQoaWQsIDEwKTtcblxuICAgICAgc3dpdGNoIChlbnRpdHlUeXBlKSB7XG4gICAgICAgIGNhc2UgJ3VzZXInOlxuICAgICAgICAgIHJldHVybiBhd2FpdCB0aGlzLnByaXNtYS51c2VyLmZpbmRVbmlxdWUoe1xuICAgICAgICAgICAgd2hlcmU6IHsgaWQ6IG51bUlkIH0sXG4gICAgICAgICAgfSk7XG4gICAgICAgIGNhc2UgJ3RoZXJhcGlzdC1wcm9maWxlJzpcbiAgICAgICAgICByZXR1cm4gYXdhaXQgdGhpcy5wcmlzbWEudGhlcmFwaXN0UHJvZmlsZS5maW5kVW5pcXVlKHtcbiAgICAgICAgICAgIHdoZXJlOiB7IHVzZXJJZDogbnVtSWQgfSxcbiAgICAgICAgICB9KTtcbiAgICAgICAgY2FzZSAnY2xpZW50LXByb2ZpbGUnOlxuICAgICAgICAgIHJldHVybiBhd2FpdCB0aGlzLnByaXNtYS5jbGllbnRQcm9maWxlLmZpbmRVbmlxdWUoe1xuICAgICAgICAgICAgd2hlcmU6IHsgdXNlcklkOiBudW1JZCB9LFxuICAgICAgICAgIH0pO1xuICAgICAgICBjYXNlICdhcHBvaW50bWVudCc6XG4gICAgICAgICAgcmV0dXJuIGF3YWl0IHRoaXMucHJpc21hLmFwcG9pbnRtZW50LmZpbmRVbmlxdWUoe1xuICAgICAgICAgICAgd2hlcmU6IHsgaWQ6IG51bUlkIH0sXG4gICAgICAgICAgfSk7XG4gICAgICAgIGNhc2UgJ2NsaW5pY2FsLW5vdGUnOlxuICAgICAgICAgIHJldHVybiBhd2FpdCB0aGlzLnByaXNtYS5jbGluaWNhbE5vdGUuZmluZFVuaXF1ZSh7XG4gICAgICAgICAgICB3aGVyZTogeyBpZDogbnVtSWQgfSxcbiAgICAgICAgICB9KTtcbiAgICAgICAgZGVmYXVsdDpcbiAgICAgICAgICB0aHJvdyBuZXcgRXJyb3IoYFVua25vd24gZW50aXR5IHR5cGU6ICR7ZW50aXR5VHlwZX1gKTtcbiAgICAgIH1cbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgbG9nZ2VyLmVycm9yKCdSRFMgcmVhZCBmYWlsZWQnLCB7XG4gICAgICAgIGVudGl0eVR5cGUsXG4gICAgICAgIGVycm9yOiBlcnJvciBpbnN0YW5jZW9mIEVycm9yID8gZXJyb3IubWVzc2FnZSA6IFN0cmluZyhlcnJvciksXG4gICAgICB9KTtcbiAgICAgIHRocm93IGVycm9yO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBSZWFkIGRhdGEgZnJvbSBEeW5hbW9EQlxuICAgKi9cbiAgcHJpdmF0ZSBhc3luYyByZWFkRnJvbUR5bmFtb0RCKFxuICAgIGlkOiBzdHJpbmcsXG4gICAgZW50aXR5VHlwZTogc3RyaW5nXG4gICk6IFByb21pc2U8UmVjb3JkPHN0cmluZywgYW55PiB8IG51bGw+IHtcbiAgICB0cnkge1xuICAgICAgY29uc3QgdGFibGVOYW1lID0gdGhpcy5nZXRUYWJsZU5hbWUoZW50aXR5VHlwZSk7XG5cbiAgICAgIGNvbnN0IHJlc3VsdCA9IGF3YWl0IHRoaXMuZHluYW1vQ2xpZW50LnNlbmQoXG4gICAgICAgIG5ldyBHZXRDb21tYW5kKHtcbiAgICAgICAgICBUYWJsZU5hbWU6IHRhYmxlTmFtZSxcbiAgICAgICAgICBLZXk6IHsgaWQgfSxcbiAgICAgICAgfSlcbiAgICAgICk7XG5cbiAgICAgIHJldHVybiByZXN1bHQuSXRlbSB8fCBudWxsO1xuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBsb2dnZXIuZXJyb3IoJ0R5bmFtb0RCIHJlYWQgZmFpbGVkJywge1xuICAgICAgICBlbnRpdHlUeXBlLFxuICAgICAgICBlcnJvcjogZXJyb3IgaW5zdGFuY2VvZiBFcnJvciA/IGVycm9yLm1lc3NhZ2UgOiBTdHJpbmcoZXJyb3IpLFxuICAgICAgfSk7XG4gICAgICB0aHJvdyBlcnJvcjtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogVHJhbnNmb3JtIGRhdGEgZnJvbSBEeW5hbW9EQiBmb3JtYXQgdG8gUHJpc21hIGZvcm1hdFxuICAgKi9cbiAgcHJpdmF0ZSB0cmFuc2Zvcm1Ub1ByaXNtYUZvcm1hdChcbiAgICBkYXRhOiBSZWNvcmQ8c3RyaW5nLCBhbnk+LFxuICAgIGVudGl0eVR5cGU6IHN0cmluZ1xuICApOiBSZWNvcmQ8c3RyaW5nLCBhbnk+IHtcbiAgICAvLyBBZGQgZW50aXR5LXNwZWNpZmljIHRyYW5zZm9ybWF0aW9ucyBhcyBuZWVkZWRcbiAgICBzd2l0Y2ggKGVudGl0eVR5cGUpIHtcbiAgICAgIGNhc2UgJ3VzZXInOlxuICAgICAgICByZXR1cm4ge1xuICAgICAgICAgIGVtYWlsOiBkYXRhLmVtYWlsLFxuICAgICAgICAgIGZpcnN0TmFtZTogZGF0YS5maXJzdE5hbWUgfHwgJycsXG4gICAgICAgICAgbGFzdE5hbWU6IGRhdGEubGFzdE5hbWUgfHwgJycsXG4gICAgICAgICAgcm9sZTogZGF0YS5yb2xlIHx8ICdjbGllbnQnLFxuICAgICAgICAgIGlzQWN0aXZlOiBkYXRhLmlzQWN0aXZlICE9PSBmYWxzZSxcbiAgICAgICAgfTtcbiAgICAgIGRlZmF1bHQ6XG4gICAgICAgIHJldHVybiBkYXRhO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBHZXQgRHluYW1vREIgdGFibGUgbmFtZSBmb3IgZW50aXR5IHR5cGVcbiAgICovXG4gIHByaXZhdGUgZ2V0VGFibGVOYW1lKGVudGl0eVR5cGU6IHN0cmluZyk6IHN0cmluZyB7XG4gICAgY29uc3QgdGFibGVNYXA6IFJlY29yZDxzdHJpbmcsIHN0cmluZz4gPSB7XG4gICAgICB1c2VyOiBwcm9jZXNzLmVudi5VU0VSU19UQUJMRSB8fCAndXNlcnMnLFxuICAgICAgJ3RoZXJhcGlzdC1wcm9maWxlJzogcHJvY2Vzcy5lbnYuVEhFUkFQSVNUX1BST0ZJTEVTX1RBQkxFIHx8ICd0aGVyYXBpc3QtcHJvZmlsZXMnLFxuICAgICAgJ2NsaWVudC1wcm9maWxlJzogcHJvY2Vzcy5lbnYuQ0xJRU5UX1BST0ZJTEVTX1RBQkxFIHx8ICdjbGllbnQtcHJvZmlsZXMnLFxuICAgICAgYXBwb2ludG1lbnQ6IHByb2Nlc3MuZW52LkFQUE9JTlRNRU5UU19UQUJMRSB8fCAnYXBwb2ludG1lbnRzJyxcbiAgICAgICdjbGluaWNhbC1ub3RlJzogcHJvY2Vzcy5lbnYuQ0xJTklDQUxfTk9URVNfVEFCTEUgfHwgJ2NsaW5pY2FsLW5vdGVzJyxcbiAgICB9O1xuXG4gICAgcmV0dXJuIHRhYmxlTWFwW2VudGl0eVR5cGVdIHx8IGVudGl0eVR5cGU7XG4gIH1cbn1cbiJdfQ==