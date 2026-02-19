/**
 * Feature flag service for controlling API-wise migration from DynamoDB to RDS
 * Each API endpoint can be independently migrated using environment variables
 */
export declare class FeatureFlagService {
    private flags;
    constructor();
    /**
     * Initialize feature flags from environment variables
     * Convention: {API_NAME}_RDS=true/false
     */
    private initializeFlags;
    /**
     * Check if a feature flag is enabled
     */
    isEnabled(flagName: string): boolean;
    /**
     * Set a feature flag at runtime
     */
    setFlag(flagName: string, enabled: boolean): void;
    /**
     * Get all feature flags
     */
    getAllFlags(): Record<string, boolean>;
    /**
     * Check if API should use RDS
     */
    shouldUseRds(apiName: string): boolean;
    /**
     * Get migration status for all APIs
     */
    getMigrationStatus(): {
        api: string;
        migratedToRds: boolean;
    }[];
}
/**
 * Export singleton instance
 */
export declare const featureFlagService: FeatureFlagService;
//# sourceMappingURL=feature-flag-service.d.ts.map