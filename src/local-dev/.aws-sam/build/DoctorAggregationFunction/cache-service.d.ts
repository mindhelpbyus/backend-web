/**
 * In-memory cache service for frequently accessed doctor profiles
 * Note: This is a simple in-memory cache. For production, consider using Redis or ElastiCache
 */
export declare class CacheService {
    private cache;
    private readonly maxEntries;
    constructor(maxEntries?: number);
    /**
     * Get cached data by key
     */
    get<T>(key: string): T | null;
    /**
     * Set cached data with TTL
     */
    set<T>(key: string, data: T, ttl?: number): void;
    /**
     * Check if key exists and is not expired
     */
    has(key: string): boolean;
    /**
     * Delete cached entry
     */
    delete(key: string): boolean;
    /**
     * Clear all cached entries
     */
    clear(): void;
    /**
     * Get cache statistics
     */
    getStats(): {
        size: number;
        maxEntries: number;
        hitRate?: number;
    };
    /**
     * Generate cache key for doctor profile
     */
    static generateDoctorProfileKey(doctorId: string, options?: any): string;
    /**
     * Clean up expired entries
     */
    cleanup(): number;
}
export declare const cacheService: CacheService;
//# sourceMappingURL=cache-service.d.ts.map