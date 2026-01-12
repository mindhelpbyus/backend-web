import { PrismaClient } from '@prisma/client';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { FeatureFlagService } from './feature-flag-service';
import { DualWriteService } from './dual-write-service';
import { MigrationControlService } from './migration-control-service';
import { MigrationValidationService } from './migration-validation-service';
/**
 * Data service factory for creating appropriate data access services
 * based on feature flags and migration status
 */
export declare class DataServiceFactory {
    private static instance;
    private prisma;
    private dynamoClient;
    private featureFlagService;
    private dualWriteService;
    private migrationControlService;
    private migrationValidationService;
    private constructor();
    /**
     * Initialize factory with dependencies
     */
    static initialize(prisma: PrismaClient, dynamoClient: DynamoDBDocumentClient, featureFlagService: FeatureFlagService): void;
    /**
     * Get singleton instance
     */
    static getInstance(): DataServiceFactory;
    /**
     * Get Prisma client
     */
    getPrisma(): PrismaClient;
    /**
     * Get DynamoDB client
     */
    getDynamoClient(): DynamoDBDocumentClient;
    /**
     * Get feature flag service
     */
    getFeatureFlagService(): FeatureFlagService;
    /**
     * Get dual-write service
     */
    getDualWriteService(): DualWriteService;
    /**
     * Get migration control service
     */
    getMigrationControlService(): MigrationControlService;
    /**
     * Get migration validation service
     */
    getMigrationValidationService(): MigrationValidationService;
    /**
     * Check if API should use RDS
     */
    shouldUseRds(apiName: string): boolean;
    /**
     * Get migration status
     */
    getMigrationStatus(): {
        api: string;
        migratedToRds: boolean;
    }[];
    /**
     * Get all feature flags
     */
    getAllFeatureFlags(): Record<string, boolean>;
}
/**
 * Create and initialize factory with default dependencies
 */
export declare function createDataServiceFactory(dynamoClient: DynamoDBDocumentClient): Promise<DataServiceFactory>;
//# sourceMappingURL=data-service-factory.d.ts.map