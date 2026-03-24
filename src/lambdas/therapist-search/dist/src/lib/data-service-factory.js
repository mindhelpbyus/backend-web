"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DataServiceFactory = void 0;
exports.createDataServiceFactory = createDataServiceFactory;
const logger_1 = require("../shared/logger");
const feature_flag_service_1 = require("./feature-flag-service");
const dual_write_service_1 = require("./dual-write-service");
const migration_control_service_1 = require("./migration-control-service");
const migration_validation_service_1 = require("./migration-validation-service");
const prisma_service_1 = require("./prisma-service");
const logger = new logger_1.Logger('DataServiceFactory');
/**
 * Data service factory for creating appropriate data access services
 * based on feature flags and migration status
 */
class DataServiceFactory {
    constructor(prisma, dynamoClient, featureFlagService) {
        this.prisma = prisma;
        this.dynamoClient = dynamoClient;
        this.featureFlagService = featureFlagService;
        this.dualWriteService = new dual_write_service_1.DualWriteService(prisma, dynamoClient, featureFlagService);
        this.migrationControlService = new migration_control_service_1.MigrationControlService(prisma, dynamoClient, featureFlagService);
        this.migrationValidationService = new migration_validation_service_1.MigrationValidationService(prisma, dynamoClient);
        logger.info('DataServiceFactory initialized');
    }
    /**
     * Initialize factory with dependencies
     */
    static initialize(prisma, dynamoClient, featureFlagService) {
        if (!DataServiceFactory.instance) {
            DataServiceFactory.instance = new DataServiceFactory(prisma, dynamoClient, featureFlagService);
        }
    }
    /**
     * Get singleton instance
     */
    static getInstance() {
        if (!DataServiceFactory.instance) {
            throw new Error('DataServiceFactory not initialized. Call initialize() first.');
        }
        return DataServiceFactory.instance;
    }
    /**
     * Get Prisma client
     */
    getPrisma() {
        return this.prisma;
    }
    /**
     * Get DynamoDB client
     */
    getDynamoClient() {
        return this.dynamoClient;
    }
    /**
     * Get feature flag service
     */
    getFeatureFlagService() {
        return this.featureFlagService;
    }
    /**
     * Get dual-write service
     */
    getDualWriteService() {
        return this.dualWriteService;
    }
    /**
     * Get migration control service
     */
    getMigrationControlService() {
        return this.migrationControlService;
    }
    /**
     * Get migration validation service
     */
    getMigrationValidationService() {
        return this.migrationValidationService;
    }
    /**
     * Check if API should use RDS
     */
    shouldUseRds(apiName) {
        return this.featureFlagService.shouldUseRds(apiName);
    }
    /**
     * Get migration status
     */
    getMigrationStatus() {
        return this.featureFlagService.getMigrationStatus();
    }
    /**
     * Get all feature flags
     */
    getAllFeatureFlags() {
        return this.featureFlagService.getAllFlags();
    }
}
exports.DataServiceFactory = DataServiceFactory;
/**
 * Create and initialize factory with default dependencies
 */
async function createDataServiceFactory(dynamoClient) {
    const prisma = (0, prisma_service_1.getPrisma)();
    const featureFlagService = new feature_flag_service_1.FeatureFlagService();
    DataServiceFactory.initialize(prisma, dynamoClient, featureFlagService);
    return DataServiceFactory.getInstance();
}
//# sourceMappingURL=data-service-factory.js.map