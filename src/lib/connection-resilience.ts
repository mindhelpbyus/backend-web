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

export enum CircuitBreakerState {
  CLOSED = 'CLOSED',
  OPEN = 'OPEN',
  HALF_OPEN = 'HALF_OPEN',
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
export class RetryPolicy {
  private maxAttempts: number;
  private initialDelayMs: number;
  private maxDelayMs: number;
  private backoffMultiplier: number;
  private jitterFactor: number;
  private logger: Logger;

  constructor(logger: Logger, options: RetryOptions = {}) {
    this.logger = logger;
    this.maxAttempts = options.maxAttempts || 3;
    this.initialDelayMs = options.initialDelayMs || 100;
    this.maxDelayMs = options.maxDelayMs || 5000;
    this.backoffMultiplier = options.backoffMultiplier || 2;
    this.jitterFactor = options.jitterFactor || 0.1;
  }

  /**
   * Execute operation with retry logic
   */
  async execute<T>(
    operation: () => Promise<T>,
    operationName: string,
    isRetryable?: (error: any) => boolean
  ): Promise<T> {
    let lastError: any;

    for (let attempt = 1; attempt <= this.maxAttempts; attempt++) {
      try {
        this.logger.debug(`Executing operation: ${operationName} (attempt ${attempt}/${this.maxAttempts})`);
        return await operation();
      } catch (error) {
        lastError = error;

        // Check if error is retryable
        const shouldRetry = isRetryable ? isRetryable(error) : this.isRetryableError(error);

        if (!shouldRetry || attempt === this.maxAttempts) {
          this.logger.error(`Operation failed after ${attempt} attempt(s): ${operationName}`, {
            operationName,
            attempt,
            maxAttempts: this.maxAttempts,
            error: error instanceof Error ? error.message : String(error),
          });
          throw error;
        }

        // Calculate delay with exponential backoff and jitter
        const delay = this.calculateDelay(attempt);
        this.logger.warn(`Operation failed, retrying in ${delay}ms: ${operationName}`, {
          operationName,
          attempt,
          delay,
          error: error instanceof Error ? error.message : String(error),
        });

        // Wait before retrying
        await this.sleep(delay);
      }
    }

    throw lastError;
  }

  /**
   * Check if error is retryable
   */
  private isRetryableError(error: any): boolean {
    const errorMessage = error instanceof Error ? error.message : String(error);
    const errorCode = error?.code;

    // Retryable error patterns
    const retryablePatterns = [
      'timeout',
      'ETIMEDOUT',
      'ECONNREFUSED',
      'ENOTFOUND',
      'ECONNRESET',
      'EHOSTUNREACH',
      'ENETUNREACH',
      'temporarily unavailable',
      'too many connections',
      'connection pool exhausted',
    ];

    return retryablePatterns.some(
      (pattern) =>
        errorMessage.toLowerCase().includes(pattern.toLowerCase()) ||
        errorCode?.toString().includes(pattern)
    );
  }

  /**
   * Calculate delay with exponential backoff and jitter
   */
  private calculateDelay(attemptNumber: number): number {
    const exponentialDelay = this.initialDelayMs * Math.pow(this.backoffMultiplier, attemptNumber - 1);
    const cappedDelay = Math.min(exponentialDelay, this.maxDelayMs);
    const jitter = cappedDelay * this.jitterFactor * Math.random();
    return Math.floor(cappedDelay + jitter);
  }

  /**
   * Sleep utility
   */
  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}

/**
 * Circuit breaker pattern implementation
 */
export class CircuitBreaker {
  private state: CircuitBreakerState = CircuitBreakerState.CLOSED;
  private failureCount: number = 0;
  private successCount: number = 0;
  private lastFailureTime?: Date;
  private lastSuccessTime?: Date;
  private failureThreshold: number;
  private successThreshold: number;
  private timeout: number;
  private logger: Logger;

  constructor(logger: Logger, options: CircuitBreakerOptions = {}) {
    this.logger = logger;
    this.failureThreshold = options.failureThreshold || 5;
    this.successThreshold = options.successThreshold || 2;
    this.timeout = options.timeout || 60000; // 60 seconds
  }

  /**
   * Execute operation with circuit breaker protection
   */
  async execute<T>(
    operation: () => Promise<T>,
    operationName: string
  ): Promise<T> {
    // Check if circuit should transition from OPEN to HALF_OPEN
    if (this.state === CircuitBreakerState.OPEN) {
      if (this.shouldAttemptReset()) {
        this.state = CircuitBreakerState.HALF_OPEN;
        this.logger.info(`Circuit breaker transitioning to HALF_OPEN: ${operationName}`);
      } else {
        throw new Error(
          `Circuit breaker is OPEN for ${operationName}. Service temporarily unavailable.`
        );
      }
    }

    try {
      const result = await operation();

      // Record success
      this.recordSuccess();

      // Transition to CLOSED if in HALF_OPEN
      if (this.state === CircuitBreakerState.HALF_OPEN) {
        this.state = CircuitBreakerState.CLOSED;
        this.failureCount = 0;
        this.logger.info(`Circuit breaker closed: ${operationName}`);
      }

      return result;
    } catch (error) {
      // Record failure
      this.recordFailure();

      // Transition to OPEN if threshold exceeded
      if (this.failureCount >= this.failureThreshold) {
        this.state = CircuitBreakerState.OPEN;
        this.logger.error(`Circuit breaker opened: ${operationName}`, {
          operationName,
          failureCount: this.failureCount,
          failureThreshold: this.failureThreshold,
        });
      }

      throw error;
    }
  }

  /**
   * Check if circuit should attempt reset
   */
  private shouldAttemptReset(): boolean {
    if (!this.lastFailureTime) {
      return true;
    }

    const timeSinceLastFailure = Date.now() - this.lastFailureTime.getTime();
    return timeSinceLastFailure >= this.timeout;
  }

  /**
   * Record successful operation
   */
  private recordSuccess(): void {
    this.successCount++;
    this.lastSuccessTime = new Date();

    // Reset failure count on success
    if (this.state === CircuitBreakerState.HALF_OPEN) {
      this.failureCount = 0;
    }
  }

  /**
   * Record failed operation
   */
  private recordFailure(): void {
    this.failureCount++;
    this.lastFailureTime = new Date();
    this.successCount = 0;
  }

  /**
   * Get circuit breaker metrics
   */
  getMetrics(): CircuitBreakerMetrics {
    return {
      state: this.state,
      failureCount: this.failureCount,
      successCount: this.successCount,
      lastFailureTime: this.lastFailureTime,
      lastSuccessTime: this.lastSuccessTime,
    };
  }

  /**
   * Reset circuit breaker
   */
  reset(): void {
    this.state = CircuitBreakerState.CLOSED;
    this.failureCount = 0;
    this.successCount = 0;
    this.lastFailureTime = undefined;
    this.lastSuccessTime = undefined;
    this.logger.info('Circuit breaker reset');
  }
}

/**
 * Connection health monitor
 */
export class ConnectionHealthMonitor {
  private lastHealthCheckTime?: Date;
  private isHealthy: boolean = true;
  private consecutiveFailures: number = 0;
  private healthCheckInterval: number;
  private failureThreshold: number;
  private logger: Logger;

  constructor(logger: Logger, healthCheckInterval: number = 30000, failureThreshold: number = 3) {
    this.logger = logger;
    this.healthCheckInterval = healthCheckInterval;
    this.failureThreshold = failureThreshold;
  }

  /**
   * Record health check result
   */
  recordHealthCheck(success: boolean): void {
    this.lastHealthCheckTime = new Date();

    if (success) {
      this.consecutiveFailures = 0;
      if (!this.isHealthy) {
        this.isHealthy = true;
        this.logger.info('Database connection restored');
      }
    } else {
      this.consecutiveFailures++;
      if (this.consecutiveFailures >= this.failureThreshold) {
        this.isHealthy = false;
        this.logger.error('Database connection unhealthy', {
          consecutiveFailures: this.consecutiveFailures,
          failureThreshold: this.failureThreshold,
        });
      }
    }
  }

  /**
   * Check if connection is healthy
   */
  isConnectionHealthy(): boolean {
    return this.isHealthy;
  }

  /**
   * Get health status
   */
  getHealthStatus(): {
    isHealthy: boolean;
    consecutiveFailures: number;
    lastHealthCheckTime?: Date;
  } {
    return {
      isHealthy: this.isHealthy,
      consecutiveFailures: this.consecutiveFailures,
      lastHealthCheckTime: this.lastHealthCheckTime,
    };
  }

  /**
   * Reset health monitor
   */
  reset(): void {
    this.isHealthy = true;
    this.consecutiveFailures = 0;
    this.lastHealthCheckTime = undefined;
  }
}

/**
 * Factory functions
 */
export const createRetryPolicy = (logger: Logger, options?: RetryOptions): RetryPolicy => {
  return new RetryPolicy(logger, options);
};

export const createCircuitBreaker = (logger: Logger, options?: CircuitBreakerOptions): CircuitBreaker => {
  return new CircuitBreaker(logger, options);
};

export const createConnectionHealthMonitor = (
  logger: Logger,
  healthCheckInterval?: number,
  failureThreshold?: number
): ConnectionHealthMonitor => {
  return new ConnectionHealthMonitor(logger, healthCheckInterval, failureThreshold);
};
