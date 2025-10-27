import { CacheEntry } from './types';
import { config } from './config';

/**
 * In-memory cache service for frequently accessed doctor profiles
 * Note: This is a simple in-memory cache. For production, consider using Redis or ElastiCache
 */
export class CacheService {
  private cache: Map<string, CacheEntry<any>> = new Map();
  private readonly maxEntries: number;

  constructor(maxEntries: number = config.cache.maxEntries) {
    this.maxEntries = maxEntries;
  }

  /**
   * Get cached data by key
   */
  get<T>(key: string): T | null {
    const entry = this.cache.get(key);
    
    if (!entry) {
      return null;
    }

    // Check if cache entry has expired
    const now = Date.now();
    if (now > entry.timestamp + entry.ttl) {
      this.cache.delete(key);
      return null;
    }

    return entry.data as T;
  }

  /**
   * Set cached data with TTL
   */
  set<T>(key: string, data: T, ttl: number = config.cache.defaultTtl): void {
    // If cache is at max capacity, remove oldest entry
    if (this.cache.size >= this.maxEntries) {
      const firstKey = this.cache.keys().next().value;
      if (firstKey) {
        this.cache.delete(firstKey);
      }
    }

    const entry: CacheEntry<T> = {
      data,
      timestamp: Date.now(),
      ttl,
    };

    this.cache.set(key, entry);
  }

  /**
   * Check if key exists and is not expired
   */
  has(key: string): boolean {
    return this.get(key) !== null;
  }

  /**
   * Delete cached entry
   */
  delete(key: string): boolean {
    return this.cache.delete(key);
  }

  /**
   * Clear all cached entries
   */
  clear(): void {
    this.cache.clear();
  }

  /**
   * Get cache statistics
   */
  getStats(): { size: number; maxEntries: number; hitRate?: number } {
    return {
      size: this.cache.size,
      maxEntries: this.maxEntries,
    };
  }

  /**
   * Generate cache key for doctor profile
   */
  static generateDoctorProfileKey(doctorId: string, options?: any): string {
    const optionsHash = options ? JSON.stringify(options) : '';
    return `doctor:${doctorId}:${optionsHash}`;
  }

  /**
   * Clean up expired entries
   */
  cleanup(): number {
    const now = Date.now();
    let removedCount = 0;

    for (const [key, entry] of this.cache.entries()) {
      if (now > entry.timestamp + entry.ttl) {
        this.cache.delete(key);
        removedCount++;
      }
    }

    return removedCount;
  }
}

// Global cache instance
export const cacheService = new CacheService();