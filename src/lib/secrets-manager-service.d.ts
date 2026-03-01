/**
 * Service for retrieving database credentials from AWS Secrets Manager
 * Supports both direct DATABASE_URL and individual credential components
 */
export declare class SecretsManagerService {
    private client;
    private secretCache;
    private cacheTTL;
    constructor();
    /**
     * Get database URL from Secrets Manager or environment
     * Priority: Secrets Manager > Environment variable
     */
    getDatabaseUrl(): Promise<string>;
    /**
     * Get a secret value from Secrets Manager with caching
     */
    getSecret(secretName: string): Promise<string>;
    /**
     * Clear secret cache
     */
    clearCache(): void;
    /**
     * Clear specific secret from cache
     */
    clearCacheEntry(secretName: string): void;
    /**
     * Get cache statistics
     */
    getCacheStats(): {
        size: number;
        entries: string[];
    };
}
export declare function getSecretsManagerService(): SecretsManagerService;
