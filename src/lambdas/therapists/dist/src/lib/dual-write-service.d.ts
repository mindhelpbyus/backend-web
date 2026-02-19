import { PrismaClient } from '@prisma/client';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { FeatureFlagService } from './feature-flag-service';
/**
 * Dual-write service for managing writes to both DynamoDB and RDS during migration
 * Ensures data consistency between the two systems during the transition period
 */
export declare class DualWriteService {
    private prisma;
    private dynamoClient;
    private featureFlagService;
    constructor(prisma: PrismaClient, dynamoClient: DynamoDBDocumentClient, featureFlagService: FeatureFlagService);
    /**
     * Write user data to both DynamoDB and RDS based on feature flag
     */
    writeUser(userId: string, userData: Record<string, any>, entityType: string): Promise<any>;
    /**
     * Read user data from appropriate source based on feature flag
     */
    readUser(userId: string, entityType: string): Promise<Record<string, any> | null>;
    /**
     * Write data to RDS via Prisma
     */
    private writeToRds;
    /**
     * Write data to DynamoDB
     */
    private writeToDynamoDB;
    /**
     * Read data from RDS via Prisma
     */
    private readFromRds;
    /**
     * Read data from DynamoDB
     */
    private readFromDynamoDB;
    /**
     * Transform data from DynamoDB format to Prisma format
     */
    private transformToPrismaFormat;
    /**
     * Get DynamoDB table name for entity type
     */
    private getTableName;
}
//# sourceMappingURL=dual-write-service.d.ts.map