/**
 * Connection Resilience Utility
 *
 * Provides retry logic, circuit breaker pattern, and connection health monitoring
 * for database operations. Handles transient failures gracefully with exponential backoff.
 */
import { Logger } from '../shared/logger';
export interface RetryOptions {
    maxAttempts?: number;
    initialDelayMs?: number;
    maxDelayMs?: number;
    backoffMultiplier?: number;
    jitterFactor?: number;
}
export interface CircuitBreakerOptions {
    failureThreshold?: number;
    successThreshold?: number;
    timeout?: number;
}
export declare enum CircuitBreakerState {
    CLOSED = "CLOSED",
    OPEN = "OPEN",
    HALF_OPEN = "HALF_OPEN"
}
export interface CircuitBreakerMetrics {
    state: CircuitBreakerState;
    failureCount: number;
    successCount: number;
    lastFailureTime?: Date;
    lastSuccessTime?: Date;
}
/**
 * Retry utility with exponential backoff
 */
export declare class RetryPolicy {
    private maxAttempts;
    private initialDelayMs;
    private maxDelayMs;
    private backoffMultiplier;
    private jitterFactor;
    private logger;
    constructor(logger: Logger, options?: RetryOptions);
    /**
     * Execute operation with retry logic
     */
    execute<T>(operation: () => Promise<T>, operationName: string, isRetryable?: (error: any) => boolean): Promise<T>;
    /**
     * Check if error is retryable
     */
    private isRetryableError;
    /**
     * Calculate delay with exponential backoff and jitter
     */
    private calculateDelay;
    /**
     * Sleep utility
     */
    private sleep;
}
/**
 * Circuit breaker pattern implementation
 */
export declare class CircuitBreaker {
    private state;
    private failureCount;
    private successCount;
    private lastFailureTime?;
    private lastSuccessTime?;
    private failureThreshold;
    private successThreshold;
    private timeout;
    private logger;
    constructor(logger: Logger, options?: CircuitBreakerOptions);
    /**
     * Execute operation with circuit breaker protection
     */
    execute<T>(operation: () => Promise<T>, operationName: string): Promise<T>;
    /**
     * Check if circuit should attempt reset
     */
    private shouldAttemptReset;
    /**
     * Record successful operation
     */
    private recordSuccess;
    /**
     * Record failed operation
     */
    private recordFailure;
    /**
     * Get circuit breaker metrics
     */
    getMetrics(): CircuitBreakerMetrics;
    /**
     * Reset circuit breaker
     */
    reset(): void;
}
/**
 * Connection health monitor
 */
export declare class ConnectionHealthMonitor {
    private lastHealthCheckTime?;
    private isHealthy;
    private consecutiveFailures;
    private healthCheckInterval;
    private failureThreshold;
    private logger;
    constructor(logger: Logger, healthCheckInterval?: number, failureThreshold?: number);
    /**
     * Record health check result
     */
    recordHealthCheck(success: boolean): void;
    /**
     * Check if connection is healthy
     */
    isConnectionHealthy(): boolean;
    /**
     * Get health status
     */
    getHealthStatus(): {
        isHealthy: boolean;
        consecutiveFailures: number;
        lastHealthCheckTime?: Date;
    };
    /**
     * Reset health monitor
     */
    reset(): void;
}
/**
 * Factory functions
 */
export declare const createRetryPolicy: (logger: Logger, options?: RetryOptions) => RetryPolicy;
export declare const createCircuitBreaker: (logger: Logger, options?: CircuitBreakerOptions) => CircuitBreaker;
export declare const createConnectionHealthMonitor: (logger: Logger, healthCheckInterval?: number, failureThreshold?: number) => ConnectionHealthMonitor;
