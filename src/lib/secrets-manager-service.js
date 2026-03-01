"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SecretsManagerService = void 0;
exports.getSecretsManagerService = getSecretsManagerService;
const client_secrets_manager_1 = require("@aws-sdk/client-secrets-manager");
const logger_1 = require("../shared/logger");
const logger = new logger_1.Logger('SecretsManagerService');
/**
 * Service for retrieving database credentials from AWS Secrets Manager
 * Supports both direct DATABASE_URL and individual credential components
 */
class SecretsManagerService {
    constructor() {
        this.secretCache = new Map();
        this.cacheTTL = 3600000; // 1 hour in milliseconds
        this.client = new client_secrets_manager_1.SecretsManagerClient({
            region: process.env.AWS_REGION || 'us-east-1',
        });
    }
    /**
     * Get database URL from Secrets Manager or environment
     * Priority: Secrets Manager > Environment variable
     */
    async getDatabaseUrl() {
        // First check environment variable
        if (process.env.DATABASE_URL) {
            logger.debug('Using DATABASE_URL from environment');
            return process.env.DATABASE_URL;
        }
        // Try to get from Secrets Manager
        const secretName = process.env.DATABASE_SECRET_NAME;
        if (!secretName) {
            throw new Error('DATABASE_URL environment variable or DATABASE_SECRET_NAME must be set');
        }
        try {
            const secret = await this.getSecret(secretName);
            const secretObj = JSON.parse(secret);
            // Build URL from components if not directly provided
            if (secretObj.url) {
                return secretObj.url;
            }
            if (secretObj.host && secretObj.username && secretObj.password && secretObj.dbname) {
                const port = secretObj.port || 5432;
                const url = `postgresql://${secretObj.username}:${secretObj.password}@${secretObj.host}:${port}/${secretObj.dbname}`;
                logger.info('Built DATABASE_URL from Secrets Manager components');
                return url;
            }
            throw new Error('Invalid secret format: missing required fields');
        }
        catch (error) {
            logger.error('Failed to retrieve database URL from Secrets Manager', { error });
            throw error;
        }
    }
    /**
     * Get a secret value from Secrets Manager with caching
     */
    async getSecret(secretName) {
        // Check cache first
        const cached = this.secretCache.get(secretName);
        if (cached && Date.now() - cached.timestamp < this.cacheTTL) {
            logger.debug(`Retrieved secret from cache: ${secretName}`);
            return cached.value;
        }
        try {
            logger.debug(`Retrieving secret from Secrets Manager: ${secretName}`);
            const command = new client_secrets_manager_1.GetSecretValueCommand({ SecretId: secretName });
            const response = await this.client.send(command);
            let secretValue;
            if (response.SecretString) {
                secretValue = response.SecretString;
            }
            else if (response.SecretBinary) {
                secretValue = Buffer.from(response.SecretBinary).toString('utf-8');
            }
            else {
                throw new Error('Secret value not found');
            }
            // Cache the secret
            this.secretCache.set(secretName, {
                value: secretValue,
                timestamp: Date.now(),
            });
            logger.info(`Successfully retrieved secret: ${secretName}`);
            return secretValue;
        }
        catch (error) {
            logger.error(`Failed to retrieve secret: ${secretName}`, { error });
            throw error;
        }
    }
    /**
     * Clear secret cache
     */
    clearCache() {
        this.secretCache.clear();
        logger.debug('Secret cache cleared');
    }
    /**
     * Clear specific secret from cache
     */
    clearCacheEntry(secretName) {
        this.secretCache.delete(secretName);
        logger.debug(`Cache entry cleared: ${secretName}`);
    }
    /**
     * Get cache statistics
     */
    getCacheStats() {
        return {
            size: this.secretCache.size,
            entries: Array.from(this.secretCache.keys()),
        };
    }
}
exports.SecretsManagerService = SecretsManagerService;
/**
 * Create singleton instance
 */
let secretsManagerService;
function getSecretsManagerService() {
    if (!secretsManagerService) {
        secretsManagerService = new SecretsManagerService();
    }
    return secretsManagerService;
}
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoic2VjcmV0cy1tYW5hZ2VyLXNlcnZpY2UuanMiLCJzb3VyY2VSb290IjoiIiwic291cmNlcyI6WyJzZWNyZXRzLW1hbmFnZXItc2VydmljZS50cyJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiOzs7QUF3SUEsNERBS0M7QUE3SUQsNEVBQThGO0FBQzlGLDZDQUEwQztBQUUxQyxNQUFNLE1BQU0sR0FBRyxJQUFJLGVBQU0sQ0FBQyx1QkFBdUIsQ0FBQyxDQUFDO0FBRW5EOzs7R0FHRztBQUNILE1BQWEscUJBQXFCO0lBS2hDO1FBSFEsZ0JBQVcsR0FBc0QsSUFBSSxHQUFHLEVBQUUsQ0FBQztRQUMzRSxhQUFRLEdBQVcsT0FBTyxDQUFDLENBQUMseUJBQXlCO1FBRzNELElBQUksQ0FBQyxNQUFNLEdBQUcsSUFBSSw2Q0FBb0IsQ0FBQztZQUNyQyxNQUFNLEVBQUUsT0FBTyxDQUFDLEdBQUcsQ0FBQyxVQUFVLElBQUksV0FBVztTQUM5QyxDQUFDLENBQUM7SUFDTCxDQUFDO0lBRUQ7OztPQUdHO0lBQ0gsS0FBSyxDQUFDLGNBQWM7UUFDbEIsbUNBQW1DO1FBQ25DLElBQUksT0FBTyxDQUFDLEdBQUcsQ0FBQyxZQUFZLEVBQUUsQ0FBQztZQUM3QixNQUFNLENBQUMsS0FBSyxDQUFDLHFDQUFxQyxDQUFDLENBQUM7WUFDcEQsT0FBTyxPQUFPLENBQUMsR0FBRyxDQUFDLFlBQVksQ0FBQztRQUNsQyxDQUFDO1FBRUQsa0NBQWtDO1FBQ2xDLE1BQU0sVUFBVSxHQUFHLE9BQU8sQ0FBQyxHQUFHLENBQUMsb0JBQW9CLENBQUM7UUFDcEQsSUFBSSxDQUFDLFVBQVUsRUFBRSxDQUFDO1lBQ2hCLE1BQU0sSUFBSSxLQUFLLENBQ2IsdUVBQXVFLENBQ3hFLENBQUM7UUFDSixDQUFDO1FBRUQsSUFBSSxDQUFDO1lBQ0gsTUFBTSxNQUFNLEdBQUcsTUFBTSxJQUFJLENBQUMsU0FBUyxDQUFDLFVBQVUsQ0FBQyxDQUFDO1lBQ2hELE1BQU0sU0FBUyxHQUFHLElBQUksQ0FBQyxLQUFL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QUNkLENBQUM7SUFDSCxDQUFDO0lBRUQ7O09BRUc7SUFDSCxVQUFVO1FBQ1IsSUFBSSxDQUFDLFdBQVcsQ0FBQyxLQUFLLEVBQUUsQ0FBQztRQUN6QixNQUFNLENBQUMsS0FBSyxDQUFDLHNCQUFzQixDQUFDLENBQUM7SUFDdkMsQ0FBQztJQUVEOztPQUVHO0lBQ0gsZUFBZSxDQUFDLFVBQWtCO1FBQ2hDLElBQUksQ0FBQyxXQUFXLENBQUMsTUFBTSxDQUFDLFVBQVUsQ0FBQyxDQUFDO1FBQ3BDLE1BQU0sQ0FBQyxLQUFLLENBQUMsd0JBQXdCLFVBQVUsRUFBRSxDQUFDLENBQUM7SUFDckQsQ0FBQztJQUVEOztPQUVHO0lBQ0gsYUFBYTtRQUlYLE9BQU87WUFDTCxJQUFJLEVBQUUsSUFBSSxDQUFDLFdBQVcsQ0FBQyxJQUFJO1lBQzNCLE9BQU8sRUFBRSxLQUFLLENBQUMsSUFBSSxDQUFDLElBQUksQ0FBQyxXQUFXLENBQUMsSUFBSSxFQUFFLENBQUM7U0FDN0MsQ0FBQztJQUNKLENBQUM7Q0FDRjtBQXhIRCxzREF3SEM7QUFFRDs7R0FFRztBQUNILElBQUkscUJBQTRDLENBQUM7QUFFakQsU0FBZ0Isd0JBQXdCO0lBQ3RDLElBQUksQ0FBQyxxQkFBcUIsRUFBRSxDQUFDO1FBQzNCLHFCQUFxQixHQUFHLElBQUkscUJBQXFCLEVBQUUsQ0FBQztJQUN0RCxDQUFDO0lBQ0QsT0FBTyxxQkFBcUIsQ0FBQztBQUMvQixDQUFDIiwic291cmNlc0NvbnRlbnQiOlsiaW1wb3J0IHsgU2VjcmV0c01hbmFnZXJDbGllbnQsIEdldFNlY3JldFZhbHVlQ29tbWFuZCB9IGZyb20gJ0Bhd3Mtc2RrL2NsaWVudC1zZWNyZXRzLW1hbmFnZXInO1xuaW1wb3J0IHsgTG9nZ2VyIH0gZnJvbSAnLi4vc2hhcmVkL2xvZ2dlcic7XG5cbmNvbnN0IGxvZ2dlciA9IG5ldyBMb2dnZXIoJ1NlY3JldHNNYW5hZ2VyU2VydmljZScpO1xuXG4vKipcbiAqIFNlcnZpY2UgZm9yIHJldHJpZXZpbmcgZGF0YWJhc2UgY3JlZGVudGlhbHMgZnJvbSBBV1MgU2VjcmV0cyBNYW5hZ2VyXG4gKiBTdXBwb3J0cyBib3RoIGRpcmVjdCBEQVRBQkFTRV9VUkwgYW5kIGluZGl2aWR1YWwgY3JlZGVudGlhbCBjb21wb25lbnRzXG4gKi9cbmV4cG9ydCBjbGFzcyBTZWNyZXRzTWFuYWdlclNlcnZpY2Uge1xuICBwcml2YXRlIGNsaWVudDogU2VjcmV0c01hbmFnZXJDbGllbnQ7XG4gIHByaXZhdGUgc2VjcmV0Q2FjaGU6IE1hcDxzdHJpbmcsIHsgdmFsdWU6IHN0cmluZzsgdGltZXN0YW1wOiBudW1iZXIgfT4gPSBuZXcgTWFwKCk7XG4gIHByaXZhdGUgY2FjaGVUVEw6IG51bWJlciA9IDM2MDAwMDA7IC8vIDEgaG91ciBpbiBtaWxsaXNlY29uZHNcblxuICBjb25zdHJ1Y3RvcigpIHtcbiAgICB0aGlzLmNsaWVudCA9IG5ldyBTZWNyZXRzTWFuYWdlckNsaWVudCh7XG4gICAgICByZWdpb246IHByb2Nlc3MuZW52LkFXU19SRUdJT04gfHwgJ3VzLWVhc3QtMScsXG4gICAgfSk7XG4gIH1cblxuICAvKipcbiAgICogR2V0IGRhdGFiYXNlIFVSTCBmcm9tIFNlY3JldHMgTWFuYWdlciBvciBlbnZpcm9ubWVudFxuICAgKiBQcmlvcml0eTogU2VjcmV0cyBNYW5hZ2VyID4gRW52aXJvbm1lbnQgdmFyaWFibGVcbiAgICovXG4gIGFzeW5jIGdldERhdGFiYXNlVXJsKCk6IFByb21pc2U8c3RyaW5nPiB7XG4gICAgLy8gRmlyc3QgY2hlY2sgZW52aXJvbm1lbnQgdmFyaWFibGVcbiAgICBpZiAocHJvY2Vzcy5lbnYuREFUQUJBU0VfVVJMKSB7XG4gICAgICBsb2dnZXIuZGVidWcoJ1VzaW5nIERBVEFCQVNFX1VSTCBmcm9tIGVudmlyb25tZW50Jyk7XG4gICAgICByZXR1cm4gcHJvY2Vzcy5lbnYuREFUQUJBU0VfVVJMO1xuICAgIH1cblxuICAgIC8vIFRyeSB0byBnZXQgZnJvbSBTZWNyZXRzIE1hbmFnZXJcbiAgICBjb25zdCBzZWNyZXROYW1lID0gcHJvY2Vzcy5lbnYuREFUQUJBU0VfU0VDUkVUX05BTUU7XG4gICAgaWYgKCFzZWNyZXROYW1lKSB7XG4gICAgICB0aHJvdyBuZXcgRXJyb3IoXG4gICAgICAgICdEQVRBQkFTRV9VUkwgZW52aXJvbm1lbnQgdmFyaWFibGUgb3IgREFUQUJBU0VfU0VDUkVUX05BTUUgbXVzdCBiZSBzZXQnXG4gICAgICApO1xuICAgIH1cblxuICAgIHRyeSB7XG4gICAgICBjb25zdCBzZWNyZXQgPSBhd2FpdCB0aGlzLmdldFNlY3JldChzZWNyZXROYW1lKTtcbiAgICAgIGNvbnN0IHNlY3JldE9iaiA9IEpTT04ucGFyc2Uoc2VjcmV0KTtcblxuICAgICAgLy8gQnVpbGQgVVJMIGZyb20gY29tcG9uZW50cyBpZiBub3QgZGlyZWN0bHkgcHJvdmlkZWRcbiAgICAgIGlmIChzZWNyZXRPYmoudXJsKSB7XG4gICAgICAgIHJldHVybiBzZWNyZXRPYmoudXJsO1xuICAgICAgfVxuXG4gICAgICBpZiAoc2VjcmV0T2JqLmhvc3QgJiYgc2VjcmV0T2JqLnVzZXJuYW1lICYmIHNlY3JldE9iai5wYXNzd29yZCAmJiBzZWNyZXRPYmouZGJuYW1lKSB7XG4gICAgICAgIGNvbnN0IHBvcnQgPSBzZWNyZXRPYmoucG9ydCB8fCA1NDMyO1xuICAgICAgICBjb25zdCB1cmwgPSBgcG9zdGdyZXNxbDovLyR7c2VjcmV0T2JqLnVzZXJuYW1lfToke3NlY3JldE9iai5wYXNzd29yZH1AJHtzZWNyZXRPYmouaG9zdH06JHtwb3J0fS8ke3NlY3JldE9iai5kYm5hbWV9YDtcbiAgICAgICAgbG9nZ2VyLmluZm8oJ0J1aWx0IERBVEFCQVNFX1VSTCBmcm9tIFNlY3JldHMgTWFuYWdlciBjb21wb25lbnRzJyk7XG4gICAgICAgIHJldHVybiB1cmw7XG4gICAgICB9XG5cbiAgICAgIHRocm93IG5ldyBFcnJvcignSW52YWxpZCBzZWNyZXQgZm9ybWF0OiBtaXNzaW5nIHJlcXVpcmVkIGZpZWxkcycpO1xuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBsb2dnZXIuZXJyb3IoJ0ZhaWxlZCB0byByZXRyaWV2ZSBkYXRhYmFzZSBVUkwgZnJvbSBTZWNyZXRzIE1hbmFnZXInLCB7IGVycm9yIH0pO1xuICAgICAgdGhyb3cgZXJyb3I7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEdldCBhIHNlY3JldCB2YWx1ZSBmcm9tIFNlY3JldHMgTWFuYWdlciB3aXRoIGNhY2hpbmdcbiAgICovXG4gIGFzeW5jIGdldFNlY3JldChzZWNyZXROYW1lOiBzdHJpbmcpOiBQcm9taXNlPHN0cmluZz4ge1xuICAgIC8vIENoZWNrIGNhY2hlIGZpcnN0XG4gICAgY29uc3QgY2FjaGVkID0gdGhpcy5zZWNyZXRDYWNoZS5nZXQoc2VjcmV0TmFtZSk7XG4gICAgaWYgKGNhY2hlZCAmJiBEYXRlLm5vdygpIC0gY2FjaGVkLnRpbWVzdGFtcCA8IHRoaXMuY2FjaGVUVEwpIHtcbiAgICAgIGxvZ2dlci5kZWJ1ZyhgUmV0cmlldmVkIHNlY3JldCBmcm9tIGNhY2hlOiAke3NlY3JldE5hbWV9YCk7XG4gICAgICByZXR1cm4gY2FjaGVkLnZhbHVlO1xuICAgIH1cblxuICAgIHRyeSB7XG4gICAgICBsb2dnZXIuZGVidWcoYFJldHJpZXZpbmcgc2VjcmV0IGZyb20gU2VjcmV0cyBNYW5hZ2VyOiAke3NlY3JldE5hbWV9YCk7XG4gICAgICBjb25zdCBjb21tYW5kID0gbmV3IEdldFNlY3JldFZhbHVlQ29tbWFuZCh7IFNlY3JldElkOiBzZWNyZXROYW1lIH0pO1xuICAgICAgY29uc3QgcmVzcG9uc2UgPSBhd2FpdCB0aGlzLmNsaWVudC5zZW5kKGNvbW1hbmQpO1xuXG4gICAgICBsZXQgc2VjcmV0VmFsdWU6IHN0cmluZztcbiAgICAgIGlmIChyZXNwb25zZS5TZWNyZXRTdHJpbmcpIHtcbiAgICAgICAgc2VjcmV0VmFsdWUgPSByZXNwb25zZS5TZWNyZXRTdHJpbmc7XG4gICAgICB9IGVsc2UgaWYgKHJlc3BvbnNlLlNlY3JldEJpbmFyeSkge1xuICAgICAgICBzZWNyZXRWYWx1ZSA9IEJ1ZmZlci5mcm9tKHJlc3BvbnNlLlNlY3JldEJpbmFyeSkudG9TdHJpbmcoJ3V0Zi04Jyk7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICB0aHJvdyBuZXcgRXJyb3IoJ1NlY3JldCB2YWx1ZSBub3QgZm91bmQnKTtcbiAgICAgIH1cblxuICAgICAgLy8gQ2FjaGUgdGhlIHNlY3JldFxuICAgICAgdGhpcy5zZWNyZXRDYWNoZS5zZXQoc2VjcmV0TmFtZSwge1xuICAgICAgICB2YWx1ZTogc2VjcmV0VmFsdWUsXG4gICAgICAgIHRpbWVzdGFtcDogRGF0ZS5ub3coKSxcbiAgICAgIH0pO1xuXG4gICAgICBsb2dnZXIuaW5mbyhgU3VjY2Vzc2Z1bGx5IHJldHJpZXZlZCBzZWNyZXQ6ICR7c2VjcmV0TmFtZX1gKTtcbiAgICAgIHJldHVybiBzZWNyZXRWYWx1ZTtcbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgbG9nZ2VyLmVycm9yKGBGYWlsZWQgdG8gcmV0cmlldmUgc2VjcmV0OiAke3NlY3JldE5hbWV9YCwgeyBlcnJvciB9KTtcbiAgICAgIHRocm93IGVycm9yO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBDbGVhciBzZWNyZXQgY2FjaGVcbiAgICovXG4gIGNsZWFyQ2FjaGUoKTogdm9pZCB7XG4gICAgdGhpcy5zZWNyZXRDYWNoZS5jbGVhcigpO1xuICAgIGxvZ2dlci5kZWJ1ZygnU2VjcmV0IGNhY2hlIGNsZWFyZWQnKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDbGVhciBzcGVjaWZpYyBzZWNyZXQgZnJvbSBjYWNoZVxuICAgKi9cbiAgY2xlYXJDYWNoZUVudHJ5KHNlY3JldE5hbWU6IHN0cmluZyk6IHZvaWQge1xuICAgIHRoaXMuc2VjcmV0Q2FjaGUuZGVsZXRlKHNlY3JldE5hbWUpO1xuICAgIGxvZ2dlci5kZWJ1ZyhgQ2FjaGUgZW50cnkgY2xlYXJlZDogJHtzZWNyZXROYW1lfWApO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldCBjYWNoZSBzdGF0aXN0aWNzXG4gICAqL1xuICBnZXRDYWNoZVN0YXRzKCk6IHtcbiAgICBzaXplOiBudW1iZXI7XG4gICAgZW50cmllczogc3RyaW5nW107XG4gIH0ge1xuICAgIHJldHVybiB7XG4gICAgICBzaXplOiB0aGlzLnNlY3JldENhY2hlLnNpemUsXG4gICAgICBlbnRyaWVzOiBBcnJheS5mcm9tKHRoaXMuc2VjcmV0Q2FjaGUua2V5cygpKSxcbiAgICB9O1xuICB9XG59XG5cbi8qKlxuICogQ3JlYXRlIHNpbmdsZXRvbiBpbnN0YW5jZVxuICovXG5sZXQgc2VjcmV0c01hbmFnZXJTZXJ2aWNlOiBTZWNyZXRzTWFuYWdlclNlcnZpY2U7XG5cbmV4cG9ydCBmdW5jdGlvbiBnZXRTZWNyZXRzTWFuYWdlclNlcnZpY2UoKTogU2VjcmV0c01hbmFnZXJTZXJ2aWNlIHtcbiAgaWYgKCFzZWNyZXRzTWFuYWdlclNlcnZpY2UpIHtcbiAgICBzZWNyZXRzTWFuYWdlclNlcnZpY2UgPSBuZXcgU2VjcmV0c01hbmFnZXJTZXJ2aWNlKCk7XG4gIH1cbiAgcmV0dXJuIHNlY3JldHNNYW5hZ2VyU2VydmljZTtcbn1cbiJdfQ==