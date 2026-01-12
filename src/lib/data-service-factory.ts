import { PrismaClient } from '@prisma/client';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { Logger } from '../shared/logger';
import { FeatureFlagService } from './feature-flag-service';
import { DualWriteService } from './dual-write-service';
import { MigrationControlService } from './migration-control-service';
import { MigrationValidationService } from './migration-validation-service';
import { getPrisma } from './prisma-service';

const logger = new Logger('DataServiceFactory');

/**
 * Data service factory for creating appropriate data access services
 * based on feature flags and migration status
 */
export class DataServiceFactory {
  private static instance: DataServiceFactory;
  private prisma: PrismaClient;
  private dynamoClient: DynamoDBDocumentClient;
  private featureFlagService: FeatureFlagService;
  private dualWriteService: DualWriteService;
  private migrationControlService: MigrationControlService;
  private migrationValidationService: MigrationValidationService;

  private constructor(
    prisma: PrismaClient,
    dynamoClient: DynamoDBDocumentClient,
    featureFlagService: FeatureFlagService
  ) {
    this.prisma = prisma;
    this.dynamoClient = dynamoClient;
    this.featureFlagService = featureFlagService;
    this.dualWriteService = new DualWriteService(
      prisma,
      dynamoClient,
      featureFlagService
    );
    this.migrationControlService = new MigrationControlService(
      prisma,
      dynamoClient,
      featureFlagService
    );
    this.migrationValidationService = new MigrationValidationService(
      prisma,
      dynamoClient
    );

    logger.info('DataServiceFactory initialized');
  }

  /**
   * Initialize factory with dependencies
   */
  static initialize(
    prisma: PrismaClient,
    dynamoClient: DynamoDBDocumentClient,
    featureFlagService: FeatureFlagService
  ): void {
    if (!DataServiceFactory.instance) {
      DataServiceFactory.instance = new DataServiceFactory(
        prisma,
        dynamoClient,
        featureFlagService
      );
    }
  }

  /**
   * Get singleton instance
   */
  static getInstance(): DataServiceFactory {
    if (!DataServiceFactory.instance) {
      throw new Error(
        'DataServiceFactory not initialized. Call initialize() first.'
      );
    }
    return DataServiceFactory.instance;
  }

  /**
   * Get Prisma client
   */
  getPrisma(): PrismaClient {
    return this.prisma;
  }

  /**
   * Get DynamoDB client
   */
  getDynamoClient(): DynamoDBDocumentClient {
    return this.dynamoClient;
  }

  /**
   * Get feature flag service
   */
  getFeatureFlagService(): FeatureFlagService {
    return this.featureFlagService;
  }

  /**
   * Get dual-write service
   */
  getDualWriteService(): DualWriteService {
    return this.dualWriteService;
  }

  /**
   * Get migration control service
   */
  getMigrationControlService(): MigrationControlService {
    return this.migrationControlService;
  }

  /**
   * Get migration validation service
   */
  getMigrationValidationService(): MigrationValidationService {
    return this.migrationValidationService;
  }

  /**
   * Check if API should use RDS
   */
  shouldUseRds(apiName: string): boolean {
    return this.featureFlagService.shouldUseRds(apiName);
  }

  /**
   * Get migration status
   */
  getMigrationStatus(): {
    api: string;
    migratedToRds: boolean;
  }[] {
    return this.featureFlagService.getMigrationStatus();
  }

  /**
   * Get all feature flags
   */
  getAllFeatureFlags(): Record<string, boolean> {
    return this.featureFlagService.getAllFlags();
  }
}

/**
 * Create and initialize factory with default dependencies
 */
export async function createDataServiceFactory(
  dynamoClient: DynamoDBDocumentClient
): Promise<DataServiceFactory> {
  const prisma: PrismaClient = getPrisma();
  const featureFlagService = new FeatureFlagService();

  DataServiceFactory.initialize(prisma, dynamoClient, featureFlagService);

  return DataServiceFactory.getInstance();
}
