import { PrismaClient } from '@prisma/client';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { FeatureFlagService } from './feature-flag-service';
/**
 * Migration status for an API endpoint
 */
export interface MigrationEndpointStatus {
    apiName: string;
    status: 'not_started' | 'in_progress' | 'completed' | 'rolled_back' | 'failed';
    migratedToRds: boolean;
    startTime?: string;
    completionTime?: string;
    lastModified: string;
    errorMessage?: string;
    dataValidationStatus?: 'pending' | 'passed' | 'failed';
    consistencyChecksPassed?: number;
    consistencyChecksFailed?: number;
}
/**
 * Rollback procedure for an API endpoint
 */
export interface RollbackProcedure {
    apiName: string;
    rollbackId: string;
    initiatedAt: string;
    completedAt?: string;
    status: 'pending' | 'in_progress' | 'completed' | 'failed';
    reason: string;
    affectedRecords?: number;
    errorMessage?: string;
}
/**
 * Migration validation result
 */
export interface MigrationValidationResult {
    apiName: string;
    isValid: boolean;
    totalRecords: number;
    validRecords: number;
    invalidRecords: number;
    inconsistencies: MigrationInconsistency[];
    validationTime: string;
}
/**
 * Data inconsistency between DynamoDB and RDS
 */
export interface MigrationInconsistency {
    recordId: string;
    field: string;
    dynamoValue: any;
    rdsValue: any;
    severity: 'critical' | 'warning' | 'info';
}
/**
 * Migration control service for managing API-wise migration from DynamoDB to RDS
 * Provides per-endpoint status tracking, rollback procedures, and consistency validation
 */
export declare class MigrationControlService {
    private prisma;
    private dynamoClient;
    private featureFlagService;
    private statusTableName;
    private rollbackTableName;
    constructor(prisma: PrismaClient, dynamoClient: DynamoDBDocumentClient, featureFlagService: FeatureFlagService, statusTableName?: string, rollbackTableName?: string);
    /**
     * Initialize migration status for an API endpoint
     */
    initializeMigrationStatus(apiName: string): Promise<MigrationEndpointStatus>;
    /**
     * Get migration status for an API endpoint
     */
    getMigrationStatus(apiName: string): Promise<MigrationEndpointStatus | null>;
    /**
     * Get migration status for all APIs
     */
    getAllMigrationStatuses(): Promise<MigrationEndpointStatus[]>;
    /**
     * Update migration status for an API endpoint
     */
    updateMigrationStatus(apiName: string, updates: Partial<MigrationEndpointStatus>): Promise<MigrationEndpointStatus>;
    /**
     * Start migration for an API endpoint
     */
    startMigration(apiName: string): Promise<MigrationEndpointStatus>;
    /**
     * Complete migration for an API endpoint
     */
    completeMigration(apiName: string): Promise<MigrationEndpointStatus>;
    /**
     * Mark migration as failed
     */
    failMigration(apiName: string, errorMessage: string): Promise<MigrationEndpointStatus>;
    /**
     * Initiate rollback for an API endpoint
     */
    initiateRollback(apiName: string, reason: string): Promise<RollbackProcedure>;
    /**
     * Execute rollback for an API endpoint
     */
    executeRollback(rollbackId: string): Promise<RollbackProcedure>;
    /**
     * Get rollback procedure
     */
    getRollbackProcedure(rollbackId: string): Promise<RollbackProcedure | null>;
    /**
     * Validate data consistency between DynamoDB and RDS for an API
     */
    validateDataConsistency(apiName: string, sampleSize?: number): Promise<MigrationValidationResult>;
    /**
     * Get sample records from RDS for validation
     */
    private getSampleRecordsFromRds;
    /**
     * Get record from DynamoDB
     */
    private getRecordFromDynamoDB;
    /**
     * Compare RDS and DynamoDB records for inconsistencies
     */
    private compareRecords;
    /**
     * Normalize value for comparison
     */
    private normalizeValue;
    /**
     * Get DynamoDB table name for API
     */
    private getTableName;
    /**
     * Get migration report for all APIs
     */
    getMigrationReport(): Promise<{
        timestamp: string;
        totalApis: number;
        migratedApis: number;
        inProgressApis: number;
        failedApis: number;
        statuses: MigrationEndpointStatus[];
    }>;
}
//# sourceMappingURL=migration-control-service.d.ts.map