import { Logger } from '../shared/logger';

const logger = new Logger('FeatureFlagService');

/**
 * Feature flag service for controlling API-wise migration from DynamoDB to RDS
 * Each API endpoint can be independently migrated using environment variables
 */
export class FeatureFlagService {
  private flags: Map<string, boolean> = new Map();

  constructor() {
    this.initializeFlags();
  }

  /**
   * Initialize feature flags from environment variables
   * Convention: {API_NAME}_RDS=true/false
   */
  private initializeFlags(): void {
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
  isEnabled(flagName: string): boolean {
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
  setFlag(flagName: string, enabled: boolean): void {
    this.flags.set(flagName, enabled);
    logger.info(`Feature flag updated`, {
      flag: flagName,
      enabled,
    });
  }

  /**
   * Get all feature flags
   */
  getAllFlags(): Record<string, boolean> {
    const result: Record<string, boolean> = {};
    for (const [key, value] of this.flags.entries()) {
      result[key] = value;
    }
    return result;
  }

  /**
   * Check if API should use RDS
   */
  shouldUseRds(apiName: string): boolean {
    const flagName = `${apiName}-rds`;
    return this.isEnabled(flagName);
  }

  /**
   * Get migration status for all APIs
   */
  getMigrationStatus(): {
    api: string;
    migratedToRds: boolean;
  }[] {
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

/**
 * Export singleton instance
 */
export const featureFlagService = new FeatureFlagService();
