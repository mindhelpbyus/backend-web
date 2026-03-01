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
            'therapists-rds',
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
            'therapists',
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
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiZmVhdHVyZS1mbGFnLXNlcnZpY2UuanMiLCJzb3VyY2VSb290IjoiIiwic291cmNlcyI6WyJmZWF0dXJlLWZsYWctc2VydmljZS50cyJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiOzs7QUFBQSw2Q0FBMEM7QUFFMUMsTUFBTSxNQUFNLEdBQUcsSUFBSSxlQUFNLENBQUMsb0JBQW9CLENBQUMsQ0FBQztBQUVoRDs7O0dBR0c7QUFDSCxNQUFhLGtCQUFrQjtJQUc3QjtRQUZRLFVBQUssR0FBeUIsSUFBSSxHQUFHLEVBQUUsQ0FBQztRQUc5QyxJQUFJLENBQUMsZUFBZSxFQUFFLENBQUM7SUFDekIsQ0FBQztJQUVEOzs7T0FHRztJQUNLLGVBQWU7UUFDckIsTUFBTSxXQUFXLEdBQUc7WUFDbEIsV0FBVztZQUNYLHdCQUF3QjtZQUN4QixxQkFBcUI7WUFDckIsa0JBQWtCO1lBQ2xCLG9CQUFvQjtZQUNwQixtQkFBbUI7WUFDbkIsZ0JBQWdCO1lBQ2hCLHVCQUF1QjtZQUN2QiwyQkFBMkI7WUFDM0IsNEJBQTRCO1NBQzdCLENBQUM7UUFFRixLQUFLLE1BQU0sUUFBUSxJQUFJLFdBQVcsRUFBRSxDQUFDO1lBQ25DLE1BQU0sVUFBVSxHQUFHLFFBQVEsQ0FBQyxXQUFXLEVBQUUsQ0FBQyxPQUFPLENBQUMsSUFBSSxFQUFFLEdBQUcsQ0FBQyxDQUFDO1lBQzdELE1BQU0sUUFBUSxHQUFHLE9BQU8sQ0FBQyxHQUFHLENBQUMsVUFBVSxDQUFDLENBQUM7WUFDekMsTUFBTSxTQUFTLEdBQUcsUUFBUSxLQUFLLE1BQU0sSUFBSSxRQUFRLEtBQUssR0FBRyxDQUFDO1lBRTFELElBQUksQ0FBQyxLQUFLLENBQUMsR0FBRyxDQUFDLFFBQVEsRUFBRSxTQUFTLENBQUMsQ0FBQztZQUVwQyxNQUFNLENBQUMsSUFBSSxDQUFDLDBCQUEwQixFQUFFO2dCQUN0QyxJQUFJLEVBQUUsUUFBUTtnQkFDZCxPQUFPLEVBQUUsU0FBUztnQkFDbEIsTUFBTSxFQUFFLFVBQVU7YUFDbkIsQ0FBQyxDQUFDO1FBQ0wsQ0FBQztJQUNILENBQUM7SUFFRDs7T0FFRztJQUNILFNBQVMsQ0FBQyxRQUFnQjtRQUN4QixNQUFNLE9BQU8sR0FBRyxJQUFJLENBQUMsS0FBSyxDQUFDLEdBQUcsQ0FBQyxRQUFRLENBQUMsSUFBSSxLQUFLLENBQUM7UUFDbEQsTUFBTSxDQUFDLEtBQUssQ0FBQyxvQkFBb0IsRUFBRTtZQUNqQyxJQUFJLEVBQUUsUUFBUTtZQUNkLE9BQU87U0FDUixDQUFDLENBQUM7UUFDSCxPQUFPLE9BQU8sQ0FBQztJQUNqQixDQUFDO0lBRUQ7O09BRUc7SUFDSCxPQUFPLENBQUMsUUFBZ0IsRUFBRSxPQUFnQjtRQUN4QyxJQUFJLENBQUMsS0FBSyxDQUFDLEdBQUcsQ0FBQyxRQUFRLEVBQUUsT0FBTyxDQUFDLENBQUM7UUFDbEMsTUFBTSxDQUFDLElBQUksQ0FBQyxzQkFBc0IsRUFBRTtZQUNsQyxJQUFJLEVBQUUsUUFBUTtZQUNkLE9BQU87U0FDUixDQUFDLENBQUM7SUFDTCxDQUFDO0lBRUQ7O09BRUc7SUFDSCxXQUFXO1FBQ1QsTUFBTSxNQUFNLEdBQTRCLEVBQUUsQ0FBQztRQUMzQyxLQUFLLE1BQU0sQ0FBQyxHQUFHLEVBQUUsS0FBSyxDQUFDLElBQUksSUFBSSxDQUFDLEtBQUssQ0FBQyxPQUFPLEVBQUUsRUFBRSxDQUFDO1lBQ2hELE1BQU0sQ0FBQyxHQUFHLENBQUMsR0FBRyxLQUFLLENBQUM7UUFDdEIsQ0FBQztRQUNELE9BQU8sTUFBTSxDQUFDO0lBQ2hCLENBQUM7SUFFRDs7T0FFRztJQUNILFlBQVksQ0FBQyxPQUFlO1FBQzFCLE1BQU0sUUFBUSxHQUFHLEdBQUcsT0FBTyxNQUFNLENBQUM7UUFDbEMsT0FBTyxJQUFJLENBQUMsU0FBUyxDQUFDLFFBQVEsQ0FBQyxDQUFDO0lBQ2xDLENBQUM7SUFFRDs7T0FFRztJQUNILGtCQUFrQjtRQUloQixNQUFNLElBQUksR0FBRztZQUNYLE9BQU87WUFDUCxvQkFBb0I7WUFDcEIsaUJBQWlCO1lBQ2pCLGNBQWM7WUFDZCxnQkFBZ0I7WUFDaEIsZUFBZTtZQUNmLFlBQVk7WUFDWixtQkFBbUI7WUFDbkIsdUJBQXVCO1lBQ3ZCLHdCQUF3QjtTQUN6QixDQUFDO1FBRUYsT0FBTyxJQUFJLENBQUMsR0FBRyxDQUFDLENBQUMsR0FBRyxFQUFFLEVBQUUsQ0FBQyxDQUFDO1lBQ3hCLEdBQUc7WUFDSCxhQUFhLEVBQUUsSUFBSSxDQUFDLFlBQVksQ0FBQyxHQUFHLENBQUM7U0FDdEMsQ0FBQyxDQUFDLENBQUM7SUFDTixDQUFDO0NBQ0Y7QUEzR0QsZ0RBMkdDO0FBRUQ7O0dBRUc7QUFDVSxRQUFBLGtCQUFrQixHQUFHLElBQUksa0JBQWtCLEVBQUUsQ0FBQyIsInNvdXJjZXNDb250ZW50IjpbImltcG9ydCB7IExvZ2dlciB9IGZyb20gJy4uL3NoYXJlZC9sb2dnZXInO1xuXG5jb25zdCBsb2dnZXIgPSBuZXcgTG9nZ2VyKCdGZWF0dXJlRmxhZ1NlcnZpY2UnKTtcblxuLyoqXG4gKiBGZWF0dXJlIGZsYWcgc2VydmljZSBmb3IgY29udHJvbGxpbmcgQVBJLXdpc2UgbWlncmF0aW9uIGZyb20gRHluYW1vREIgdG8gUkRTXG4gKiBFYWNoIEFQSSBlbmRwb2ludCBjYW4gYmUgaW5kZXBlbmRlbnRseSBtaWdyYXRlZCB1c2luZyBlbnZpcm9ubWVudCB2YXJpYWJsZXNcbiAqL1xuZXhwb3J0IGNsYXNzIEZlYXR1cmVGbGFnU2VydmljZSB7XG4gIHByaXZhdGUgZmxhZ3M6IE1hcDxzdHJpbmcsIGJvb2xlYW4+ID0gbmV3IE1hcCgpO1xuXG4gIGNvbnN0cnVjdG9yKCkge1xuICAgIHRoaXMuaW5pdGlhbGl6ZUZsYWdzKCk7XG4gIH1cblxuICAvKipcbiAgICogSW5pdGlhbGl6ZSBmZWF0dXJlIGZsYWdzIGZyb20gZW52aXJvbm1lbnQgdmFyaWFibGVzXG4gICAqIENvbnZlbnRpb246IHtBUElfTkFNRX1fUkRTPXRydWUvZmFsc2VcbiAgICovXG4gIHByaXZhdGUgaW5pdGlhbGl6ZUZsYWdzKCk6IHZvaWQge1xuICAgIGNvbnN0IGZsYWdDb25maWdzID0gW1xuICAgICAgJ3VzZXJzLXJkcycsXG4gICAgICAndGhlcmFwaXN0LXByb2ZpbGVzLXJkcycsXG4gICAgICAnY2xpZW50LXByb2ZpbGVzLXJkcycsXG4gICAgICAnYXBwb2ludG1lbnRzLXJkcycsXG4gICAgICAnY2xpbmljYWwtbm90ZXMtcmRzJyxcbiAgICAgICdvcmdhbml6YXRpb25zLXJkcycsXG4gICAgICAndGhlcmFwaXN0cy1yZHMnLFxuICAgICAgJ3RoZXJhcGlzdC1wcm9maWxlLXJkcycsXG4gICAgICAnY29uc3VsdGF0aW9uLXNlcnZpY2VzLXJkcycsXG4gICAgICAndGhlcmFwaXN0LWF2YWlsYWJpbGl0eS1yZHMnLFxuICAgIF07XG5cbiAgICBmb3IgKGNvbnN0IGZsYWdOYW1lIG9mIGZsYWdDb25maWdzKSB7XG4gICAgICBjb25zdCBlbnZWYXJOYW1lID0gZmxhZ05hbWUudG9VcHBlckNhc2UoKS5yZXBsYWNlKC8tL2csICdfJyk7XG4gICAgICBjb25zdCBlbnZWYWx1ZSA9IHByb2Nlc3MuZW52W2VudlZhck5hbWVdO1xuICAgICAgY29uc3QgaXNFbmFibGVkID0gZW52VmFsdWUgPT09ICd0cnVlJyB8fCBlbnZWYWx1ZSA9PT0gJzEnO1xuXG4gICAgICB0aGlzLmZsYWdzLnNldChmbGFnTmFtZSwgaXNFbmFibGVkKTtcblxuICAgICAgbG9nZ2VyLmluZm8oYEZlYXR1cmUgZmxhZyBpbml0aWFsaXplZGAsIHtcbiAgICAgICAgZmxhZzogZmxhZ05hbWUsXG4gICAgICAgIGVuYWJsZWQ6IGlzRW5hYmxlZCxcbiAgICAgICAgZW52VmFyOiBlbnZWYXJOYW1lLFxuICAgICAgfSk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIENoZWNrIGlmIGEgZmVhdHVyZSBmbGFnIGlzIGVuYWJsZWRcbiAgICovXG4gIGlzRW5hYmxlZChmbGFnTmFtZTogc3RyaW5nKTogYm9vbGVhbiB7XG4gICAgY29uc3QgZW5hYmxlZCA9IHRoaXMuZmxhZ3MuZ2V0KGZsYWdOYW1lKSB8fCBmYWxzZTtcbiAgICBsb2dnZXIuZGVidWcoYEZlYXR1cmUgZmxhZyBjaGVja2AsIHtcbiAgICAgIGZsYWc6IGZsYWdOYW1lLFxuICAgICAgZW5hYmxlZCxcbiAgICB9KTtcbiAgICByZXR1cm4gZW5hYmxlZDtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXQgYSBmZWF0dXJlIGZsYWcgYXQgcnVudGltZVxuICAgKi9cbiAgc2V0RmxhZyhmbGFnTmFtZTogc3RyaW5nLCBlbmFibGVkOiBib29sZWFuKTogdm9pZCB7XG4gICAgdGhpcy5mbGFncy5zZXQoZmxhZ05hbWUsIGVuYWJsZWQpO1xuICAgIGxvZ2dlci5pbmZvKGBGZWF0dXJlIGZsYWcgdXBkYXRlZGAsIHtcbiAgICAgIGZsYWc6IGZsYWdOYW1lLFxuICAgICAgZW5hYmxlZCxcbiAgICB9KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXQgYWxsIGZlYXR1cmUgZmxhZ3NcbiAgICovXG4gIGdldEFsbEZsYWdzKCk6IFJlY29yZDxzdHJpbmcsIGJvb2xlYW4+IHtcbiAgICBjb25zdCByZXN1bHQ6IFJlY29yZDxzdHJpbmcsIGJvb2xlYW4+ID0ge307XG4gICAgZm9yIChjb25zdCBba2V5LCB2YWx1ZV0gb2YgdGhpcy5mbGFncy5lbnRyaWVzKCkpIHtcbiAgICAgIHJlc3VsdFtrZXldID0gdmFsdWU7XG4gICAgfVxuICAgIHJldHVybiByZXN1bHQ7XG4gIH1cblxuICAvKipcbiAgICogQ2hlY2sgaWYgQVBJIHNob3VsZCB1c2UgUkRTXG4gICAqL1xuICBzaG91bGRVc2VSZHMoYXBpTmFtZTogc3RyaW5nKTogYm9vbGVhbiB7XG4gICAgY29uc3QgZmxhZ05hbWUgPSBgJHthcGlOYW1lfS1yZHNgO1xuICAgIHJldHVybiB0aGlzLmlzRW5hYmxlZChmbGFnTmFtZSk7XG4gIH1cblxuICAvKipcbiAgICogR2V0IG1pZ3JhdGlvbiBzdGF0dXMgZm9yIGFsbCBBUElzXG4gICAqL1xuICBnZXRNaWdyYXRpb25TdGF0dXMoKToge1xuICAgIGFwaTogc3RyaW5nO1xuICAgIG1pZ3JhdGVkVG9SZHM6IGJvb2xlYW47XG4gIH1bXSB7XG4gICAgY29uc3QgYXBpcyA9IFtcbiAgICAgICd1c2VycycsXG4gICAgICAndGhlcmFwaXN0LXByb2ZpbGVzJyxcbiAgICAgICdjbGllbnQtcHJvZmlsZXMnLFxuICAgICAgJ2FwcG9pbnRtZW50cycsXG4gICAgICAnY2xpbmljYWwtbm90ZXMnLFxuICAgICAgJ29yZ2FuaXphdGlvbnMnLFxuICAgICAgJ3RoZXJhcGlzdHMnLFxuICAgICAgJ3RoZXJhcGlzdC1wcm9maWxlJyxcbiAgICAgICdjb25zdWx0YXRpb24tc2VydmljZXMnLFxuICAgICAgJ3RoZXJhcGlzdC1hdmFpbGFiaWxpdHknLFxuICAgIF07XG5cbiAgICByZXR1cm4gYXBpcy5tYXAoKGFwaSkgPT4gKHtcbiAgICAgIGFwaSxcbiAgICAgIG1pZ3JhdGVkVG9SZHM6IHRoaXMuc2hvdWxkVXNlUmRzKGFwaSksXG4gICAgfSkpO1xuICB9XG59XG5cbi8qKlxuICogRXhwb3J0IHNpbmdsZXRvbiBpbnN0YW5jZVxuICovXG5leHBvcnQgY29uc3QgZmVhdHVyZUZsYWdTZXJ2aWNlID0gbmV3IEZlYXR1cmVGbGFnU2VydmljZSgpO1xuIl19