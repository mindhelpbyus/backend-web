"use strict";
/**
 * Connection Resilience Utility
 *
 * Provides retry logic, circuit breaker pattern, and connection health monitoring
 * for database operations. Handles transient failures gracefully with exponential backoff.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.createConnectionHealthMonitor = exports.createCircuitBreaker = exports.createRetryPolicy = exports.ConnectionHealthMonitor = exports.CircuitBreaker = exports.RetryPolicy = exports.CircuitBreakerState = void 0;
var CircuitBreakerState;
(function (CircuitBreakerState) {
    CircuitBreakerState["CLOSED"] = "CLOSED";
    CircuitBreakerState["OPEN"] = "OPEN";
    CircuitBreakerState["HALF_OPEN"] = "HALF_OPEN";
})(CircuitBreakerState || (exports.CircuitBreakerState = CircuitBreakerState = {}));
/**
 * Retry utility with exponential backoff
 */
class RetryPolicy {
    constructor(logger, options = {}) {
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
    async execute(operation, operationName, isRetryable) {
        let lastError;
        for (let attempt = 1; attempt <= this.maxAttempts; attempt++) {
            try {
                this.logger.debug(`Executing operation: ${operationName} (attempt ${attempt}/${this.maxAttempts})`);
                return await operation();
            }
            catch (error) {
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
    isRetryableError(error) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        const errorCode = error === null || error === void 0 ? void 0 : error.code;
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
        return retryablePatterns.some((pattern) => errorMessage.toLowerCase().includes(pattern.toLowerCase()) ||
            (errorCode === null || errorCode === void 0 ? void 0 : errorCode.toString().includes(pattern)));
    }
    /**
     * Calculate delay with exponential backoff and jitter
     */
    calculateDelay(attemptNumber) {
        const exponentialDelay = this.initialDelayMs * Math.pow(this.backoffMultiplier, attemptNumber - 1);
        const cappedDelay = Math.min(exponentialDelay, this.maxDelayMs);
        const jitter = cappedDelay * this.jitterFactor * Math.random();
        return Math.floor(cappedDelay + jitter);
    }
    /**
     * Sleep utility
     */
    sleep(ms) {
        return new Promise((resolve) => setTimeout(resolve, ms));
    }
}
exports.RetryPolicy = RetryPolicy;
/**
 * Circuit breaker pattern implementation
 */
class CircuitBreaker {
    constructor(logger, options = {}) {
        this.state = CircuitBreakerState.CLOSED;
        this.failureCount = 0;
        this.successCount = 0;
        this.logger = logger;
        this.failureThreshold = options.failureThreshold || 5;
        this.successThreshold = options.successThreshold || 2;
        this.timeout = options.timeout || 60000; // 60 seconds
    }
    /**
     * Execute operation with circuit breaker protection
     */
    async execute(operation, operationName) {
        // Check if circuit should transition from OPEN to HALF_OPEN
        if (this.state === CircuitBreakerState.OPEN) {
            if (this.shouldAttemptReset()) {
                this.state = CircuitBreakerState.HALF_OPEN;
                this.logger.info(`Circuit breaker transitioning to HALF_OPEN: ${operationName}`);
            }
            else {
                throw new Error(`Circuit breaker is OPEN for ${operationName}. Service temporarily unavailable.`);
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
        }
        catch (error) {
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
    shouldAttemptReset() {
        if (!this.lastFailureTime) {
            return true;
        }
        const timeSinceLastFailure = Date.now() - this.lastFailureTime.getTime();
        return timeSinceLastFailure >= this.timeout;
    }
    /**
     * Record successful operation
     */
    recordSuccess() {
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
    recordFailure() {
        this.failureCount++;
        this.lastFailureTime = new Date();
        this.successCount = 0;
    }
    /**
     * Get circuit breaker metrics
     */
    getMetrics() {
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
    reset() {
        this.state = CircuitBreakerState.CLOSED;
        this.failureCount = 0;
        this.successCount = 0;
        this.lastFailureTime = undefined;
        this.lastSuccessTime = undefined;
        this.logger.info('Circuit breaker reset');
    }
}
exports.CircuitBreaker = CircuitBreaker;
/**
 * Connection health monitor
 */
class ConnectionHealthMonitor {
    constructor(logger, healthCheckInterval = 30000, failureThreshold = 3) {
        this.isHealthy = true;
        this.consecutiveFailures = 0;
        this.logger = logger;
        this.healthCheckInterval = healthCheckInterval;
        this.failureThreshold = failureThreshold;
    }
    /**
     * Record health check result
     */
    recordHealthCheck(success) {
        this.lastHealthCheckTime = new Date();
        if (success) {
            this.consecutiveFailures = 0;
            if (!this.isHealthy) {
                this.isHealthy = true;
                this.logger.info('Database connection restored');
            }
        }
        else {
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
    isConnectionHealthy() {
        return this.isHealthy;
    }
    /**
     * Get health status
     */
    getHealthStatus() {
        return {
            isHealthy: this.isHealthy,
            consecutiveFailures: this.consecutiveFailures,
            lastHealthCheckTime: this.lastHealthCheckTime,
        };
    }
    /**
     * Reset health monitor
     */
    reset() {
        this.isHealthy = true;
        this.consecutiveFailures = 0;
        this.lastHealthCheckTime = undefined;
    }
}
exports.ConnectionHealthMonitor = ConnectionHealthMonitor;
/**
 * Factory functions
 */
const createRetryPolicy = (logger, options) => {
    return new RetryPolicy(logger, options);
};
exports.createRetryPolicy = createRetryPolicy;
const createCircuitBreaker = (logger, options) => {
    return new CircuitBreaker(logger, options);
};
exports.createCircuitBreaker = createCircuitBreaker;
const createConnectionHealthMonitor = (logger, healthCheckInterval, failureThreshold) => {
    return new ConnectionHealthMonitor(logger, healthCheckInterval, failureThreshold);
};
exports.createConnectionHealthMonitor = createConnectionHealthMonitor;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiY29ubmVjdGlvbi1yZXNpbGllbmNlLmpzIiwic291cmNlUm9vdCI6IiIsInNvdXJjZXMiOlsiY29ubmVjdGlvbi1yZXNpbGllbmNlLnRzIl0sIm5hbWVzIjpbXSwibWFwcGluZ3MiOiI7QUFBQTs7Ozs7R0FLRzs7O0FBa0JILElBQVksbUJBSVg7QUFKRCxXQUFZLG1CQUFtQjtJQUM3Qix3Q0FBaUIsQ0FBQTtJQUNqQixvQ0FBYSxDQUFBO0lBQ2IsOENBQXVCLENBQUE7QUFDekIsQ0FBQyxFQUpXLG1CQUFtQixtQ0FBbkIsbUJBQW1CLFFBSTlCO0FBVUQ7O0dBRUc7QUFDSCxNQUFhLFdBQVc7SUFRdEIsWUFBWSxNQUFjLEVBQUUsVUFBd0IsRUFBRTtRQUNwRCxJQUFJLENBQUMsTUFBTSxHQUFHLE1BQU0sQ0FBQztRQUNyQixJQUFJLENBQUMsV0FBVyxHQUFHLE9BQU8sQ0FBQyxXQUFXLElBQUksQ0FBQyxDQUFDO1FBQzVDLElBQUksQ0FBQyxjQUFjLEdBQUcsT0FBTyxDQUFDLGNBQWMsSUFBSSxHQUFHLENBQUM7UUFDcEQsSUFBSSxDQUFDLFVBQVUsR0FBRyxPQUFPLENBQUMsVUFBVSxJQUFJLElBQUksQ0FBQztRQUM3QyxJQUFJLENBQUMsaUJBQWlCLEdBQUcsT0FBTyxDQUFDLGlCQUFpQixJQUFJLENBQUMsQ0FBQztRQUN4RCxJQUFJLENBQUMsWUFBWSxHQUFHLE9BQU8sQ0FBQyxZQUFZLElBQUksR0FBRyxDQUFDO0lBQ2xELENBQUM7SUFFRDs7T0FFRztJQUNILEtBQUssQ0FBQyxPQUFPLENBQ1gsU0FBMkIsRUFDM0IsYUFBcUIsRUFDckIsV0FBcUM7UUFFckMsSUFBSSxTQUFjLENBQUM7UUFFbkIsS0FBSyxJQUFJLE9BQU8sR0FBRyxDQUFDLEVBQUUsT0FBTyxJQUFJLElBQUksQ0FBQyxXQUFXLEVBQUUsT0FBTyxFQUFFLEVBQUUsQ0FBQztZQUM3RCxJQUFJLENBQUM7Z0JBQ0gsSUFBSSxDQUFDLE1BQU0sQ0FBQyxLQUFLLENBQUMsd0JBQXdCLGFBQWEsYUFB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QSxFQUFFO0lBQzNCLE9BQU8sSUFBSSx1QkFBdUIsQ0FBQyxNQUFNLEVBQUUsbUJBQW1CLEVBQUUsZ0JBQWdCLENBQUMsQ0FBQztBQUNwRixDQUFDLENBQUM7QUFOVyxRQUFBLDZCQUE2QixpQ0FNeEMiLCJzb3VyY2VzQ29udGVudCI6WyIvKipcbiAqIENvbm5lY3Rpb24gUmVzaWxpZW5jZSBVdGlsaXR5XG4gKiBcbiAqIFByb3ZpZGVzIHJldHJ5IGxvZ2ljLCBjaXJjdWl0IGJyZWFrZXIgcGF0dGVybiwgYW5kIGNvbm5lY3Rpb24gaGVhbHRoIG1vbml0b3JpbmdcbiAqIGZvciBkYXRhYmFzZSBvcGVyYXRpb25zLiBIYW5kbGVzIHRyYW5zaWVudCBmYWlsdXJlcyBncmFjZWZ1bGx5IHdpdGggZXhwb25lbnRpYWwgYmFja29mZi5cbiAqL1xuXG5pbXBvcnQgeyBMb2dnZXIgfSBmcm9tICcuLi9zaGFyZWQvbG9nZ2VyJztcblxuZXhwb3J0IGludGVyZmFjZSBSZXRyeU9wdGlvbnMge1xuICBtYXhBdHRlbXB0cz86IG51bWJlcjtcbiAgaW5pdGlhbERlbGF5TXM/OiBudW1iZXI7XG4gIG1heERlbGF5TXM/OiBudW1iZXI7XG4gIGJhY2tvZmZNdWx0aXBsaWVyPzogbnVtYmVyO1xuICBqaXR0ZXJGYWN0b3I/OiBudW1iZXI7XG59XG5cbmV4cG9ydCBpbnRlcmZhY2UgQ2lyY3VpdEJyZWFrZXJPcHRpb25zIHtcbiAgZmFpbHVyZVRocmVzaG9sZD86IG51bWJlcjtcbiAgc3VjY2Vzc1RocmVzaG9sZD86IG51bWJlcjtcbiAgdGltZW91dD86IG51bWJlcjtcbn1cblxuZXhwb3J0IGVudW0gQ2lyY3VpdEJyZWFrZXJTdGF0ZSB7XG4gIENMT1NFRCA9ICdDTE9TRUQnLFxuICBPUEVOID0gJ09QRU4nLFxuICBIQUxGX09QRU4gPSAnSEFMRl9PUEVOJyxcbn1cblxuZXhwb3J0IGludGVyZmFjZSBDaXJjdWl0QnJlYWtlck1ldHJpY3Mge1xuICBzdGF0ZTogQ2lyY3VpdEJyZWFrZXJTdGF0ZTtcbiAgZmFpbHVyZUNvdW50OiBudW1iZXI7XG4gIHN1Y2Nlc3NDb3VudDogbnVtYmVyO1xuICBsYXN0RmFpbHVyZVRpbWU/OiBEYXRlO1xuICBsYXN0U3VjY2Vzc1RpbWU/OiBEYXRlO1xufVxuXG4vKipcbiAqIFJldHJ5IHV0aWxpdHkgd2l0aCBleHBvbmVudGlhbCBiYWNrb2ZmXG4gKi9cbmV4cG9ydCBjbGFzcyBSZXRyeVBvbGljeSB7XG4gIHByaXZhdGUgbWF4QXR0ZW1wdHM6IG51bWJlcjtcbiAgcHJpdmF0ZSBpbml0aWFsRGVsYXlNczogbnVtYmVyO1xuICBwcml2YXRlIG1heERlbGF5TXM6IG51bWJlcjtcbiAgcHJpdmF0ZSBiYWNrb2ZmTXVsdGlwbGllcjogbnVtYmVyO1xuICBwcml2YXRlIGppdHRlckZhY3RvcjogbnVtYmVyO1xuICBwcml2YXRlIGxvZ2dlcjogTG9nZ2VyO1xuXG4gIGNvbnN0cnVjdG9yKGxvZ2dlcjogTG9nZ2VyLCBvcHRpb25zOiBSZXRyeU9wdGlvbnMgPSB7fSkge1xuICAgIHRoaXMubG9nZ2VyID0gbG9nZ2VyO1xuICAgIHRoaXMubWF4QXR0ZW1wdHMgPSBvcHRpb25zLm1heEF0dGVtcHRzIHx8IDM7XG4gICAgdGhpcy5pbml0aWFsRGVsYXlNcyA9IG9wdGlvbnMuaW5pdGlhbERlbGF5TXMgfHwgMTAwO1xuICAgIHRoaXMubWF4RGVsYXlNcyA9IG9wdGlvbnMubWF4RGVsYXlNcyB8fCA1MDAwO1xuICAgIHRoaXMuYmFja29mZk11bHRpcGxpZXIgPSBvcHRpb25zLmJhY2tvZmZNdWx0aXBsaWVyIHx8IDI7XG4gICAgdGhpcy5qaXR0ZXJGYWN0b3IgPSBvcHRpb25zLmppdHRlckZhY3RvciB8fCAwLjE7XG4gIH1cblxuICAvKipcbiAgICogRXhlY3V0ZSBvcGVyYXRpb24gd2l0aCByZXRyeSBsb2dpY1xuICAgKi9cbiAgYXN5bmMgZXhlY3V0ZTxUPihcbiAgICBvcGVyYXRpb246ICgpID0+IFByb21pc2U8VD4sXG4gICAgb3BlcmF0aW9uTmFtZTogc3RyaW5nLFxuICAgIGlzUmV0cnlhYmxlPzogKGVycm9yOiBhbnkpID0+IGJvb2xlYW5cbiAgKTogUHJvbWlzZTxUPiB7XG4gICAgbGV0IGxhc3RFcnJvcjogYW55O1xuXG4gICAgZm9yIChsZXQgYXR0ZW1wdCA9IDE7IGF0dGVtcHQgPD0gdGhpcy5tYXhBdHRlbXB0czsgYXR0ZW1wdCsrKSB7XG4gICAgICB0cnkge1xuICAgICAgICB0aGlzLmxvZ2dlci5kZWJ1ZyhgRXhlY3V0aW5nIG9wZXJhdGlvbjogJHtvcGVyYXRpb25OYW1lfSAoYXR0ZW1wdCAke2F0dGVtcHR9LyR7dGhpcy5tYXhBdHRlbXB0c30pYCk7XG4gICAgICAgIHJldHVybiBhd2FpdCBvcGVyYXRpb24oKTtcbiAgICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICAgIGxhc3RFcnJvciA9IGVycm9yO1xuXG4gICAgICAgIC8vIENoZWNrIGlmIGVycm9yIGlzIHJldHJ5YWJsZVxuICAgICAgICBjb25zdCBzaG91bGRSZXRyeSA9IGlzUmV0cnlhYmxlID8gaXNSZXRyeWFibGUoZXJyb3IpIDogdGhpcy5pc1JldHJ5YWJsZUVycm9yKGVycm9yKTtcblxuICAgICAgICBpZiAoIXNob3VsZFJldHJ5IHx8IGF0dGVtcHQgPT09IHRoaXMubWF4QXR0ZW1wdHMpIHtcbiAgICAgICAgICB0aGlzLmxvZ2dlci5lcnJvcihgT3BlcmF0aW9uIGZhaWxlZCBhZnRlciAke2F0dGVtcHR9IGF0dGVtcHQocyk6ICR7b3BlcmF0aW9uTmFtZX1gLCB7XG4gICAgICAgICAgICBvcGVyYXRpb25OYW1lLFxuICAgICAgICAgICAgYXR0ZW1wdCxcbiAgICAgICAgICAgIG1heEF0dGVtcHRzOiB0aGlzLm1heEF0dGVtcHRzLFxuICAgICAgICAgICAgZXJyb3I6IGVycm9yIGluc3RhbmNlb2YgRXJyb3IgPyBlcnJvci5tZXNzYWdlIDogU3RyaW5nKGVycm9yKSxcbiAgICAgICAgICB9KTtcbiAgICAgICAgICB0aHJvdyBlcnJvcjtcbiAgICAgICAgfVxuXG4gICAgICAgIC8vIENhbGN1bGF0ZSBkZWxheSB3aXRoIGV4cG9uZW50aWFsIGJhY2tvZmYgYW5kIGppdHRlclxuICAgICAgICBjb25zdCBkZWxheSA9IHRoaXMuY2FsY3VsYXRlRGVsYXkoYXR0ZW1wdCk7XG4gICAgICAgIHRoaXMubG9nZ2VyLndhcm4oYE9wZXJhdGlvbiBmYWlsZWQsIHJldHJ5aW5nIGluICR7ZGVsYXl9bXM6ICR7b3BlcmF0aW9uTmFtZX1gLCB7XG4gICAgICAgICAgb3BlcmF0aW9uTmFtZSxcbiAgICAgICAgICBhdHRlbXB0LFxuICAgICAgICAgIGRlbGF5LFxuICAgICAgICAgIGVycm9yOiBlcnJvciBpbnN0YW5jZW9mIEVycm9yID8gZXJyb3IubWVzc2FnZSA6IFN0cmluZyhlcnJvciksXG4gICAgICAgIH0pO1xuXG4gICAgICAgIC8vIFdhaXQgYmVmb3JlIHJldHJ5aW5nXG4gICAgICAgIGF3YWl0IHRoaXMuc2xlZXAoZGVsYXkpO1xuICAgICAgfVxuICAgIH1cblxuICAgIHRocm93IGxhc3RFcnJvcjtcbiAgfVxuXG4gIC8qKlxuICAgKiBDaGVjayBpZiBlcnJvciBpcyByZXRyeWFibGVcbiAgICovXG4gIHByaXZhdGUgaXNSZXRyeWFibGVFcnJvcihlcnJvcjogYW55KTogYm9vbGVhbiB7XG4gICAgY29uc3QgZXJyb3JNZXNzYWdlID0gZXJyb3IgaW5zdGFuY2VvZiBFcnJvciA/IGVycm9yLm1lc3NhZ2UgOiBTdHJpbmcoZXJyb3IpO1xuICAgIGNvbnN0IGVycm9yQ29kZSA9IGVycm9yPy5jb2RlO1xuXG4gICAgLy8gUmV0cnlhYmxlIGVycm9yIHBhdHRlcm5zXG4gICAgY29uc3QgcmV0cnlhYmxlUGF0dGVybnMgPSBbXG4gICAgICAndGltZW91dCcsXG4gICAgICAnRVRJTUVET1VUJyxcbiAgICAgICdFQ09OTlJFRlVTRUQnLFxuICAgICAgJ0VOT1RGT1VORCcsXG4gICAgICAnRUNPTk5SRVNFVCcsXG4gICAgICAnRUhPU1RVTlJFQUNIJyxcbiAgICAgICdFTkVUVU5SRUFDSCcsXG4gICAgICAndGVtcG9yYXJpbHkgdW5hdmFpbGFibGUnLFxuICAgICAgJ3RvbyBtYW55IGNvbm5lY3Rpb25zJyxcbiAgICAgICdjb25uZWN0aW9uIHBvb2wgZXhoYXVzdGVkJyxcbiAgICBdO1xuXG4gICAgcmV0dXJuIHJldHJ5YWJsZVBhdHRlcm5zLnNvbWUoXG4gICAgICAocGF0dGVybikgPT5cbiAgICAgICAgZXJyb3JNZXNzYWdlLnRvTG93ZXJDYXNlKCkuaW5jbHVkZXMocGF0dGVybi50b0xvd2VyQ2FzZSgpKSB8fFxuICAgICAgICBlcnJvckNvZGU/LnRvU3RyaW5nKCkuaW5jbHVkZXMocGF0dGVybilcbiAgICApO1xuICB9XG5cbiAgLyoqXG4gICAqIENhbGN1bGF0ZSBkZWxheSB3aXRoIGV4cG9uZW50aWFsIGJhY2tvZmYgYW5kIGppdHRlclxuICAgKi9cbiAgcHJpdmF0ZSBjYWxjdWxhdGVEZWxheShhdHRlbXB0TnVtYmVyOiBudW1iZXIpOiBudW1iZXIge1xuICAgIGNvbnN0IGV4cG9uZW50aWFsRGVsYXkgPSB0aGlzLmluaXRpYWxEZWxheU1zICogTWF0aC5wb3codGhpcy5iYWNrb2ZmTXVsdGlwbGllciwgYXR0ZW1wdE51bWJlciAtIDEpO1xuICAgIGNvbnN0IGNhcHBlZERlbGF5ID0gTWF0aC5taW4oZXhwb25lbnRpYWxEZWxheSwgdGhpcy5tYXhEZWxheU1zKTtcbiAgICBjb25zdCBqaXR0ZXIgPSBjYXBwZWREZWxheSAqIHRoaXMuaml0dGVyRmFjdG9yICogTWF0aC5yYW5kb20oKTtcbiAgICByZXR1cm4gTWF0aC5mbG9vcihjYXBwZWREZWxheSArIGppdHRlcik7XG4gIH1cblxuICAvKipcbiAgICogU2xlZXAgdXRpbGl0eVxuICAgKi9cbiAgcHJpdmF0ZSBzbGVlcChtczogbnVtYmVyKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgcmV0dXJuIG5ldyBQcm9taXNlKChyZXNvbHZlKSA9PiBzZXRUaW1lb3V0KHJlc29sdmUsIG1zKSk7XG4gIH1cbn1cblxuLyoqXG4gKiBDaXJjdWl0IGJyZWFrZXIgcGF0dGVybiBpbXBsZW1lbnRhdGlvblxuICovXG5leHBvcnQgY2xhc3MgQ2lyY3VpdEJyZWFrZXIge1xuICBwcml2YXRlIHN0YXRlOiBDaXJjdWl0QnJlYWtlclN0YXRlID0gQ2lyY3VpdEJyZWFrZXJTdGF0ZS5DTE9TRUQ7XG4gIHByaXZhdGUgZmFpbHVyZUNvdW50OiBudW1iZXIgPSAwO1xuICBwcml2YXRlIHN1Y2Nlc3NDb3VudDogbnVtYmVyID0gMDtcbiAgcHJpdmF0ZSBsYXN0RmFpbHVyZVRpbWU/OiBEYXRlO1xuICBwcml2YXRlIGxhc3RTdWNjZXNzVGltZT86IERhdGU7XG4gIHByaXZhdGUgZmFpbHVyZVRocmVzaG9sZDogbnVtYmVyO1xuICBwcml2YXRlIHN1Y2Nlc3NUaHJlc2hvbGQ6IG51bWJlcjtcbiAgcHJpdmF0ZSB0aW1lb3V0OiBudW1iZXI7XG4gIHByaXZhdGUgbG9nZ2VyOiBMb2dnZXI7XG5cbiAgY29uc3RydWN0b3IobG9nZ2VyOiBMb2dnZXIsIG9wdGlvbnM6IENpcmN1aXRCcmVha2VyT3B0aW9ucyA9IHt9KSB7XG4gICAgdGhpcy5sb2dnZXIgPSBsb2dnZXI7XG4gICAgdGhpcy5mYWlsdXJlVGhyZXNob2xkID0gb3B0aW9ucy5mYWlsdXJlVGhyZXNob2xkIHx8IDU7XG4gICAgdGhpcy5zdWNjZXNzVGhyZXNob2xkID0gb3B0aW9ucy5zdWNjZXNzVGhyZXNob2xkIHx8IDI7XG4gICAgdGhpcy50aW1lb3V0ID0gb3B0aW9ucy50aW1lb3V0IHx8IDYwMDAwOyAvLyA2MCBzZWNvbmRzXG4gIH1cblxuICAvKipcbiAgICogRXhlY3V0ZSBvcGVyYXRpb24gd2l0aCBjaXJjdWl0IGJyZWFrZXIgcHJvdGVjdGlvblxuICAgKi9cbiAgYXN5bmMgZXhlY3V0ZTxUPihcbiAgICBvcGVyYXRpb246ICgpID0+IFByb21pc2U8VD4sXG4gICAgb3BlcmF0aW9uTmFtZTogc3RyaW5nXG4gICk6IFByb21pc2U8VD4ge1xuICAgIC8vIENoZWNrIGlmIGNpcmN1aXQgc2hvdWxkIHRyYW5zaXRpb24gZnJvbSBPUEVOIHRvIEhBTEZfT1BFTlxuICAgIGlmICh0aGlzLnN0YXRlID09PSBDaXJjdWl0QnJlYWtlclN0YXRlLk9QRU4pIHtcbiAgICAgIGlmICh0aGlzLnNob3VsZEF0dGVtcHRSZXNldCgpKSB7XG4gICAgICAgIHRoaXMuc3RhdGUgPSBDaXJjdWl0QnJlYWtlclN0YXRlLkhBTEZfT1BFTjtcbiAgICAgICAgdGhpcy5sb2dnZXIuaW5mbyhgQ2lyY3VpdCBicmVha2VyIHRyYW5zaXRpb25pbmcgdG8gSEFMRl9PUEVOOiAke29wZXJhdGlvbk5hbWV9YCk7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICB0aHJvdyBuZXcgRXJyb3IoXG4gICAgICAgICAgYENpcmN1aXQgYnJlYWtlciBpcyBPUEVOIGZvciAke29wZXJhdGlvbk5hbWV9LiBTZXJ2aWNlIHRlbXBvcmFyaWx5IHVuYXZhaWxhYmxlLmBcbiAgICAgICAgKTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICB0cnkge1xuICAgICAgY29uc3QgcmVzdWx0ID0gYXdhaXQgb3BlcmF0aW9uKCk7XG5cbiAgICAgIC8vIFJlY29yZCBzdWNjZXNzXG4gICAgICB0aGlzLnJlY29yZFN1Y2Nlc3MoKTtcblxuICAgICAgLy8gVHJhbnNpdGlvbiB0byBDTE9TRUQgaWYgaW4gSEFMRl9PUEVOXG4gICAgICBpZiAodGhpcy5zdGF0ZSA9PT0gQ2lyY3VpdEJyZWFrZXJTdGF0ZS5IQUxGX09QRU4pIHtcbiAgICAgICAgdGhpcy5zdGF0ZSA9IENpcmN1aXRCcmVha2VyU3RhdGUuQ0xPU0VEO1xuICAgICAgICB0aGlzLmZhaWx1cmVDb3VudCA9IDA7XG4gICAgICAgIHRoaXMubG9nZ2VyLmluZm8oYENpcmN1aXQgYnJlYWtlciBjbG9zZWQ6ICR7b3BlcmF0aW9uTmFtZX1gKTtcbiAgICAgIH1cblxuICAgICAgcmV0dXJuIHJlc3VsdDtcbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgLy8gUmVjb3JkIGZhaWx1cmVcbiAgICAgIHRoaXMucmVjb3JkRmFpbHVyZSgpO1xuXG4gICAgICAvLyBUcmFuc2l0aW9uIHRvIE9QRU4gaWYgdGhyZXNob2xkIGV4Y2VlZGVkXG4gICAgICBpZiAodGhpcy5mYWlsdXJlQ291bnQgPj0gdGhpcy5mYWlsdXJlVGhyZXNob2xkKSB7XG4gICAgICAgIHRoaXMuc3RhdGUgPSBDaXJjdWl0QnJlYWtlclN0YXRlLk9QRU47XG4gICAgICAgIHRoaXMubG9nZ2VyLmVycm9yKGBDaXJjdWl0IGJyZWFrZXIgb3BlbmVkOiAke29wZXJhdGlvbk5hbWV9YCwge1xuICAgICAgICAgIG9wZXJhdGlvbk5hbWUsXG4gICAgICAgICAgZmFpbHVyZUNvdW50OiB0aGlzLmZhaWx1cmVDb3VudCxcbiAgICAgICAgICBmYWlsdXJlVGhyZXNob2xkOiB0aGlzLmZhaWx1cmVUaHJlc2hvbGQsXG4gICAgICAgIH0pO1xuICAgICAgfVxuXG4gICAgICB0aHJvdyBlcnJvcjtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogQ2hlY2sgaWYgY2lyY3VpdCBzaG91bGQgYXR0ZW1wdCByZXNldFxuICAgKi9cbiAgcHJpdmF0ZSBzaG91bGRBdHRlbXB0UmVzZXQoKTogYm9vbGVhbiB7XG4gICAgaWYgKCF0aGlzLmxhc3RGYWlsdXJlVGltZSkge1xuICAgICAgcmV0dXJuIHRydWU7XG4gICAgfVxuXG4gICAgY29uc3QgdGltZVNpbmNlTGFzdEZhaWx1cmUgPSBEYXRlLm5vdygpIC0gdGhpcy5sYXN0RmFpbHVyZVRpbWUuZ2V0VGltZSgpO1xuICAgIHJldHVybiB0aW1lU2luY2VMYXN0RmFpbHVyZSA+PSB0aGlzLnRpbWVvdXQ7XG4gIH1cblxuICAvKipcbiAgICogUmVjb3JkIHN1Y2Nlc3NmdWwgb3BlcmF0aW9uXG4gICAqL1xuICBwcml2YXRlIHJlY29yZFN1Y2Nlc3MoKTogdm9pZCB7XG4gICAgdGhpcy5zdWNjZXNzQ291bnQrKztcbiAgICB0aGlzLmxhc3RTdWNjZXNzVGltZSA9IG5ldyBEYXRlKCk7XG5cbiAgICAvLyBSZXNldCBmYWlsdXJlIGNvdW50IG9uIHN1Y2Nlc3NcbiAgICBpZiAodGhpcy5zdGF0ZSA9PT0gQ2lyY3VpdEJyZWFrZXJTdGF0ZS5IQUxGX09QRU4pIHtcbiAgICAgIHRoaXMuZmFpbHVyZUNvdW50ID0gMDtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogUmVjb3JkIGZhaWxlZCBvcGVyYXRpb25cbiAgICovXG4gIHByaXZhdGUgcmVjb3JkRmFpbHVyZSgpOiB2b2lkIHtcbiAgICB0aGlzLmZhaWx1cmVDb3VudCsrO1xuICAgIHRoaXMubGFzdEZhaWx1cmVUaW1lID0gbmV3IERhdGUoKTtcbiAgICB0aGlzLnN1Y2Nlc3NDb3VudCA9IDA7XG4gIH1cblxuICAvKipcbiAgICogR2V0IGNpcmN1aXQgYnJlYWtlciBtZXRyaWNzXG4gICAqL1xuICBnZXRNZXRyaWNzKCk6IENpcmN1aXRCcmVha2VyTWV0cmljcyB7XG4gICAgcmV0dXJuIHtcbiAgICAgIHN0YXRlOiB0aGlzLnN0YXRlLFxuICAgICAgZmFpbHVyZUNvdW50OiB0aGlzLmZhaWx1cmVDb3VudCxcbiAgICAgIHN1Y2Nlc3NDb3VudDogdGhpcy5zdWNjZXNzQ291bnQsXG4gICAgICBsYXN0RmFpbHVyZVRpbWU6IHRoaXMubGFzdEZhaWx1cmVUaW1lLFxuICAgICAgbGFzdFN1Y2Nlc3NUaW1lOiB0aGlzLmxhc3RTdWNjZXNzVGltZSxcbiAgICB9O1xuICB9XG5cbiAgLyoqXG4gICAqIFJlc2V0IGNpcmN1aXQgYnJlYWtlclxuICAgKi9cbiAgcmVzZXQoKTogdm9pZCB7XG4gICAgdGhpcy5zdGF0ZSA9IENpcmN1aXRCcmVha2VyU3RhdGUuQ0xPU0VEO1xuICAgIHRoaXMuZmFpbHVyZUNvdW50ID0gMDtcbiAgICB0aGlzLnN1Y2Nlc3NDb3VudCA9IDA7XG4gICAgdGhpcy5sYXN0RmFpbHVyZVRpbWUgPSB1bmRlZmluZWQ7XG4gICAgdGhpcy5sYXN0U3VjY2Vzc1RpbWUgPSB1bmRlZmluZWQ7XG4gICAgdGhpcy5sb2dnZXIuaW5mbygnQ2lyY3VpdCBicmVha2VyIHJlc2V0Jyk7XG4gIH1cbn1cblxuLyoqXG4gKiBDb25uZWN0aW9uIGhlYWx0aCBtb25pdG9yXG4gKi9cbmV4cG9ydCBjbGFzcyBDb25uZWN0aW9uSGVhbHRoTW9uaXRvciB7XG4gIHByaXZhdGUgbGFzdEhlYWx0aENoZWNrVGltZT86IERhdGU7XG4gIHByaXZhdGUgaXNIZWFsdGh5OiBib29sZWFuID0gdHJ1ZTtcbiAgcHJpdmF0ZSBjb25zZWN1dGl2ZUZhaWx1cmVzOiBudW1iZXIgPSAwO1xuICBwcml2YXRlIGhlYWx0aENoZWNrSW50ZXJ2YWw6IG51bWJlcjtcbiAgcHJpdmF0ZSBmYWlsdXJlVGhyZXNob2xkOiBudW1iZXI7XG4gIHByaXZhdGUgbG9nZ2VyOiBMb2dnZXI7XG5cbiAgY29uc3RydWN0b3IobG9nZ2VyOiBMb2dnZXIsIGhlYWx0aENoZWNrSW50ZXJ2YWw6IG51bWJlciA9IDMwMDAwLCBmYWlsdXJlVGhyZXNob2xkOiBudW1iZXIgPSAzKSB7XG4gICAgdGhpcy5sb2dnZXIgPSBsb2dnZXI7XG4gICAgdGhpcy5oZWFsdGhDaGVja0ludGVydmFsID0gaGVhbHRoQ2hlY2tJbnRlcnZhbDtcbiAgICB0aGlzLmZhaWx1cmVUaHJlc2hvbGQgPSBmYWlsdXJlVGhyZXNob2xkO1xuICB9XG5cbiAgLyoqXG4gICAqIFJlY29yZCBoZWFsdGggY2hlY2sgcmVzdWx0XG4gICAqL1xuICByZWNvcmRIZWFsdGhDaGVjayhzdWNjZXNzOiBib29sZWFuKTogdm9pZCB7XG4gICAgdGhpcy5sYXN0SGVhbHRoQ2hlY2tUaW1lID0gbmV3IERhdGUoKTtcblxuICAgIGlmIChzdWNjZXNzKSB7XG4gICAgICB0aGlzLmNvbnNlY3V0aXZlRmFpbHVyZXMgPSAwO1xuICAgICAgaWYgKCF0aGlzLmlzSGVhbHRoeSkge1xuICAgICAgICB0aGlzLmlzSGVhbHRoeSA9IHRydWU7XG4gICAgICAgIHRoaXMubG9nZ2VyLmluZm8oJ0RhdGFiYXNlIGNvbm5lY3Rpb24gcmVzdG9yZWQnKTtcbiAgICAgIH1cbiAgICB9IGVsc2Uge1xuICAgICAgdGhpcy5jb25zZWN1dGl2ZUZhaWx1cmVzKys7XG4gICAgICBpZiAodGhpcy5jb25zZWN1dGl2ZUZhaWx1cmVzID49IHRoaXMuZmFpbHVyZVRocmVzaG9sZCkge1xuICAgICAgICB0aGlzLmlzSGVhbHRoeSA9IGZhbHNlO1xuICAgICAgICB0aGlzLmxvZ2dlci5lcnJvcignRGF0YWJhc2UgY29ubmVjdGlvbiB1bmhlYWx0aHknLCB7XG4gICAgICAgICAgY29uc2VjdXRpdmVGYWlsdXJlczogdGhpcy5jb25zZWN1dGl2ZUZhaWx1cmVzLFxuICAgICAgICAgIGZhaWx1cmVUaHJlc2hvbGQ6IHRoaXMuZmFpbHVyZVRocmVzaG9sZCxcbiAgICAgICAgfSk7XG4gICAgICB9XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIENoZWNrIGlmIGNvbm5lY3Rpb24gaXMgaGVhbHRoeVxuICAgKi9cbiAgaXNDb25uZWN0aW9uSGVhbHRoeSgpOiBib29sZWFuIHtcbiAgICByZXR1cm4gdGhpcy5pc0hlYWx0aHk7XG4gIH1cblxuICAvKipcbiAgICogR2V0IGhlYWx0aCBzdGF0dXNcbiAgICovXG4gIGdldEhlYWx0aFN0YXR1cygpOiB7XG4gICAgaXNIZWFsdGh5OiBib29sZWFuO1xuICAgIGNvbnNlY3V0aXZlRmFpbHVyZXM6IG51bWJlcjtcbiAgICBsYXN0SGVhbHRoQ2hlY2tUaW1lPzogRGF0ZTtcbiAgfSB7XG4gICAgcmV0dXJuIHtcbiAgICAgIGlzSGVhbHRoeTogdGhpcy5pc0hlYWx0aHksXG4gICAgICBjb25zZWN1dGl2ZUZhaWx1cmVzOiB0aGlzLmNvbnNlY3V0aXZlRmFpbHVyZXMsXG4gICAgICBsYXN0SGVhbHRoQ2hlY2tUaW1lOiB0aGlzLmxhc3RIZWFsdGhDaGVja1RpbWUsXG4gICAgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZXNldCBoZWFsdGggbW9uaXRvclxuICAgKi9cbiAgcmVzZXQoKTogdm9pZCB7XG4gICAgdGhpcy5pc0hlYWx0aHkgPSB0cnVlO1xuICAgIHRoaXMuY29uc2VjdXRpdmVGYWlsdXJlcyA9IDA7XG4gICAgdGhpcy5sYXN0SGVhbHRoQ2hlY2tUaW1lID0gdW5kZWZpbmVkO1xuICB9XG59XG5cbi8qKlxuICogRmFjdG9yeSBmdW5jdGlvbnNcbiAqL1xuZXhwb3J0IGNvbnN0IGNyZWF0ZVJldHJ5UG9saWN5ID0gKGxvZ2dlcjogTG9nZ2VyLCBvcHRpb25zPzogUmV0cnlPcHRpb25zKTogUmV0cnlQb2xpY3kgPT4ge1xuICByZXR1cm4gbmV3IFJldHJ5UG9saWN5KGxvZ2dlciwgb3B0aW9ucyk7XG59O1xuXG5leHBvcnQgY29uc3QgY3JlYXRlQ2lyY3VpdEJyZWFrZXIgPSAobG9nZ2VyOiBMb2dnZXIsIG9wdGlvbnM/OiBDaXJjdWl0QnJlYWtlck9wdGlvbnMpOiBDaXJjdWl0QnJlYWtlciA9PiB7XG4gIHJldHVybiBuZXcgQ2lyY3VpdEJyZWFrZXIobG9nZ2VyLCBvcHRpb25zKTtcbn07XG5cbmV4cG9ydCBjb25zdCBjcmVhdGVDb25uZWN0aW9uSGVhbHRoTW9uaXRvciA9IChcbiAgbG9nZ2VyOiBMb2dnZXIsXG4gIGhlYWx0aENoZWNrSW50ZXJ2YWw/OiBudW1iZXIsXG4gIGZhaWx1cmVUaHJlc2hvbGQ/OiBudW1iZXJcbik6IENvbm5lY3Rpb25IZWFsdGhNb25pdG9yID0+IHtcbiAgcmV0dXJuIG5ldyBDb25uZWN0aW9uSGVhbHRoTW9uaXRvcihsb2dnZXIsIGhlYWx0aENoZWNrSW50ZXJ2YWwsIGZhaWx1cmVUaHJlc2hvbGQpO1xufTtcbiJdfQ==