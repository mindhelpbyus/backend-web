"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.featureFlagService = exports.FeatureFlagService = void 0;
const logger_1 = require("../shared/logger");
const logger = new logger_1.Logger('FeatureFlagService');
/**
 * Feature flag service for controlling API-wise migration from DynamoDB to RDS
 * Each API endpoint can be independently migrated using environment variables
 */
class FeatureFlagService {
    constructor() {
        this.flags = new Map();
        this.initializeFlags();
    }
    /**
     * Initialize feature flags from environment variables
     * Convention: {API_NAME}_RDS=true/false
     */
    initializeFlags() {
        const flagConfigs = [
            'users-rds',
            'therapist-profiles-rds',
            'client-profiles-rds',
            'appointments-rds',
            'clinical-notes-rds',
            'organizations-rds',
            'therapist-basic-info-rds',
            'therapist-profile-rds',
            'consultation-services-rds',
            'therapist-availability-rds',
        ];
        for (const flagName of flagConfigs) {
            const envVarName = flagName.toUpperCase().replace(/-/g, '_');
            const envValue = process.env[envVarName];
            const isEnabled = envValue === 'true' || envValue === '1';
            this.flags.set(flagName, isEnabled);
            logger.info(`Feature flag initialized`, {
                flag: flagName,
                enabled: isEnabled,
                envVar: envVarName,
            });
        }
    }
    /**
     * Check if a feature flag is enabled
     */
    isEnabled(flagName) {
        const enabled = this.flags.get(flagName) || false;
        logger.debug(`Feature flag check`, {
            flag: flagName,
            enabled,
        });
        return enabled;
    }
    /**
     * Set a feature flag at runtime
     */
    setFlag(flagName, enabled) {
        this.flags.set(flagName, enabled);
        logger.info(`Feature flag updated`, {
            flag: flagName,
            enabled,
        });
    }
    /**
     * Get all feature flags
     */
    getAllFlags() {
        const result = {};
        for (const [key, value] of this.flags.entries()) {
            result[key] = value;
        }
        return result;
    }
    /**
     * Check if API should use RDS
     */
    shouldUseRds(apiName) {
        const flagName = `${apiName}-rds`;
        return this.isEnabled(flagName);
    }
    /**
     * Get migration status for all APIs
     */
    getMigrationStatus() {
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
        return apis.map((api) => ({
            api,
            migratedToRds: this.shouldUseRds(api),
        }));
    }
}
exports.FeatureFlagService = FeatureFlagService;
/**
 * Export singleton instance
 */
exports.featureFlagService = new FeatureFlagService();
//# sourceMappingURL=feature-flag-service.js.map