"use strict";
/**
 * Tests for Connection Resilience Utilities
 *
 * Validates retry logic, circuit breaker pattern, and connection health monitoring.
 */
Object.defineProperty(exports, "__esModule", { value: true });
const connection_resilience_1 = require("../../../src/lib/connection-resilience");
describe('RetryPolicy', () => {
    let retryPolicy;
    let mockLogger;
    beforeEach(() => {
        mockLogger = {
            debug: jest.fn(),
            warn: jest.fn(),
            error: jest.fn(),
            info: jest.fn(),
        };
        retryPolicy = new connection_resilience_1.RetryPolicy(mockLogger, {
            maxAttempts: 3,
            initialDelayMs: 100,
            maxDelayMs: 1000,
        });
    });
    describe('Successful Operations', () => {
        it('should execute operation successfully on first attempt', async () => {
            const operation = jest.fn().mockResolvedValue('success');
            const result = await retryPolicy.execute(operation, 'test_operation');
            expect(result).toBe('success');
            expect(operation).toHaveBeenCalledTimes(1);
        });
        it('should not retry on successful operation', async () => {
            const operation = jest.fn().mockResolvedValue('success');
            await retryPolicy.execute(operation, 'test_operation');
            expect(operation).toHaveBeenCalledTimes(1);
        });
    });
    describe('Retryable Errors', () => {
        it('should retry on connection timeout', async () => {
            const operation = jest
                .fn()
                .mockRejectedValueOnce(new Error('Connection timeout'))
                .mockResolvedValueOnce('success');
            const result = await retryPolicy.execute(operation, 'test_operation');
            expect(result).toBe('success');
            expect(operation).toHaveBeenCalledTimes(2);
        });
        it('should retry on ECONNREFUSED', async () => {
            const operation = jest
                .fn()
                .mockRejectedValueOnce(new Error('ECONNREFUSED: Connection refused'))
                .mockResolvedValueOnce('success');
            const result = await retryPolicy.execute(operation, 'test_operation');
            expect(result).toBe('success');
            expect(operation).toHaveBeenCalledTimes(2);
        });
        it('should retry on ENOTFOUND', async () => {
            const operation = jest
                .fn()
                .mockRejectedValueOnce(new Error('ENOTFOUND: getaddrinfo ENOTFOUND'))
                .mockResolvedValueOnce('success');
            const result = await retryPolicy.execute(operation, 'test_operation');
            expect(result).toBe('success');
            expect(operation).toHaveBeenCalledTimes(2);
        });
        it('should retry on connection pool exhausted', async () => {
            const operation = jest
                .fn()
                .mockRejectedValueOnce(new Error('Connection pool exhausted'))
                .mockResolvedValueOnce('success');
            const result = await retryPolicy.execute(operation, 'test_operation');
            expect(result).toBe('success');
            expect(operation).toHaveBeenCalledTimes(2);
        });
    });
    describe('Non-Retryable Errors', () => {
        it('should not retry on validation error', async () => {
            const operation = jest
                .fn()
                .mockRejectedValue(new Error('Validation error'));
            await expect(retryPolicy.execute(operation, 'test_operation')).rejects.toThrow('Validation error');
            expect(operation).toHaveBeenCalledTimes(1);
        });
        it('should not retry on unique constraint violation', async () => {
            const operation = jest
                .fn()
                .mockRejectedValue(new Error('Unique constraint failed'));
            await expect(retryPolicy.execute(operation, 'test_operation')).rejects.toThrow('Unique constraint failed');
            expect(operation).toHaveBeenCalledTimes(1);
        });
    });
    describe('Max Attempts', () => {
        it('should fail after max attempts exceeded', async () => {
            const operation = jest
                .fn()
                .mockRejectedValue(new Error('Connection timeout'));
            await expect(retryPolicy.execute(operation, 'test_operation')).rejects.toThrow('Connection timeout');
            expect(operation).toHaveBeenCalledTimes(3);
        });
        it('should log error after max attempts', async () => {
            const operation = jest
                .fn()
                .mockRejectedValue(new Error('Connection timeout'));
            try {
                await retryPolicy.execute(operation, 'test_operation');
            }
            catch (e) {
                // Expected
            }
            expect(mockLogger.error).toHaveBeenCalled();
        });
    });
    describe('Custom Retry Predicate', () => {
        it('should use custom retry predicate', async () => {
            const operation = jest
                .fn()
                .mockRejectedValueOnce(new Error('Custom error'))
                .mockResolvedValueOnce('success');
            const isRetryable = (error) => error.message === 'Custom error';
            const result = await retryPolicy.execute(operation, 'test_operation', isRetryable);
            expect(result).toBe('success');
            expect(operation).toHaveBeenCalledTimes(2);
        });
        it('should not retry if custom predicate returns false', async () => {
            const operation = jest
                .fn()
                .mockRejectedValue(new Error('Custom error'));
            const isRetryable = (error) => error.message === 'Different error';
            await expect(retryPolicy.execute(operation, 'test_operation', isRetryable)).rejects.toThrow('Custom error');
            expect(operation).toHaveBeenCalledTimes(1);
        });
    });
    describe('Exponential Backoff', () => {
        it('should increase delay between retries', async () => {
            const delays = [];
            const operation = jest
                .fn()
                .mockImplementation(() => {
                delays.push(Date.now());
                if (delays.length < 3) {
                    throw new Error('Connection timeout');
                }
                return Promise.resolve('success');
            });
            await retryPolicy.execute(operation, 'test_operation');
            // Check that delays increase
            if (delays.length >= 3) {
                const delay1 = delays[1] - delays[0];
                const delay2 = delays[2] - delays[1];
                expect(delay2).toBeGreaterThan(delay1);
            }
        });
    });
});
describe('CircuitBreaker', () => {
    let circuitBreaker;
    let mockLogger;
    beforeEach(() => {
        mockLogger = {
            info: jest.fn(),
            error: jest.fn(),
            warn: jest.fn(),
            debug: jest.fn(),
        };
        circuitBreaker = new connection_resilience_1.CircuitBreaker(mockLogger, {
            failureThreshold: 3,
            successThreshold: 2,
            timeout: 1000,
        });
    });
    describe('Closed State', () => {
        it('should start in CLOSED state', () => {
            const metrics = circuitBreaker.getMetrics();
            expect(metrics.state).toBe(connection_resilience_1.CircuitBreakerState.CLOSED);
        });
        it('should execute operations in CLOSED state', async () => {
            const operation = jest.fn().mockResolvedValue('success');
            const result = await circuitBreaker.execute(operation, 'test_operation');
            expect(result).toBe('success');
            expect(operation).toHaveBeenCalled();
        });
        it('should transition to OPEN after failure threshold', async () => {
            const operation = jest.fn().mockRejectedValue(new Error('Failed'));
            for (let i = 0; i < 3; i++) {
                try {
                    await circuitBreaker.execute(operation, 'test_operation');
                }
                catch (e) {
                    // Expected
                }
            }
            const metrics = circuitBreaker.getMetrics();
            expect(metrics.state).toBe(connection_resilience_1.CircuitBreakerState.OPEN);
        });
    });
    describe('Open State', () => {
        it('should reject operations in OPEN state', async () => {
            const operation = jest.fn().mockRejectedValue(new Error('Failed'));
            // Trigger OPEN state
            for (let i = 0; i < 3; i++) {
                try {
                    await circuitBreaker.execute(operation, 'test_operation');
                }
                catch (e) {
                    // Expected
                }
            }
            // Try to execute in OPEN state
            await expect(circuitBreaker.execute(operation, 'test_operation')).rejects.toThrow('Circuit breaker is OPEN');
        });
        it('should not call operation in OPEN state', async () => {
            const operation = jest.fn().mockRejectedValue(new Error('Failed'));
            // Trigger OPEN state
            for (let i = 0; i < 3; i++) {
                try {
                    await circuitBreaker.execute(operation, 'test_operation');
                }
                catch (e) {
                    // Expected
                }
            }
            const callCountBefore = operation.mock.calls.length;
            // Try to execute in OPEN state
            try {
                await circuitBreaker.execute(operation, 'test_operation');
            }
            catch (e) {
                // Expected
            }
            expect(operation.mock.calls.length).toBe(callCountBefore);
        });
        it('should transition to HALF_OPEN after timeout', async () => {
            const operation = jest.fn().mockRejectedValue(new Error('Failed'));
            // Trigger OPEN state
            for (let i = 0; i < 3; i++) {
                try {
                    await circuitBreaker.execute(operation, 'test_operation');
                }
                catch (e) {
                    // Expected
                }
            }
            // Wait for timeout
            await new Promise((resolve) => setTimeout(resolve, 1100));
            // Next operation should transition to HALF_OPEN
            operation.mockResolvedValueOnce('success');
            const result = await circuitBreaker.execute(operation, 'test_operation');
            expect(result).toBe('success');
            const metrics = circuitBreaker.getMetrics();
            expect(metrics.state).toBe(connection_resilience_1.CircuitBreakerState.CLOSED);
        });
    });
    describe('Half-Open State', () => {
        it('should transition to CLOSED on success', async () => {
            const operation = jest.fn().mockRejectedValue(new Error('Failed'));
            // Trigger OPEN state
            for (let i = 0; i < 3; i++) {
                try {
                    await circuitBreaker.execute(operation, 'test_operation');
                }
                catch (e) {
                    // Expected
                }
            }
            // Wait for timeout
            await new Promise((resolve) => setTimeout(resolve, 1100));
            // Succeed in HALF_OPEN
            operation.mockResolvedValueOnce('success');
            await circuitBreaker.execute(operation, 'test_operation');
            const metrics = circuitBreaker.getMetrics();
            expect(metrics.state).toBe(connection_resilience_1.CircuitBreakerState.CLOSED);
        });
        it('should transition back to OPEN on failure in HALF_OPEN', async () => {
            const operation = jest.fn().mockRejectedValue(new Error('Failed'));
            // Trigger OPEN state
            for (let i = 0; i < 3; i++) {
                try {
                    await circuitBreaker.execute(operation, 'test_operation');
                }
                catch (e) {
                    // Expected
                }
            }
            // Wait for timeout
            await new Promise((resolve) => setTimeout(resolve, 1100));
            // Fail in HALF_OPEN
            try {
                await circuitBreaker.execute(operation, 'test_operation');
            }
            catch (e) {
                // Expected
            }
            const metrics = circuitBreaker.getMetrics();
            expect(metrics.state).toBe(connection_resilience_1.CircuitBreakerState.OPEN);
        });
    });
    describe('Metrics', () => {
        it('should track failure count', async () => {
            const operation = jest.fn().mockRejectedValue(new Error('Failed'));
            try {
                await circuitBreaker.execute(operation, 'test_operation');
            }
            catch (e) {
                // Expected
            }
            const metrics = circuitBreaker.getMetrics();
            expect(metrics.failureCount).toBe(1);
        });
        it('should track success count', async () => {
            const operation = jest.fn().mockResolvedValue('success');
            await circuitBreaker.execute(operation, 'test_operation');
            const metrics = circuitBreaker.getMetrics();
            expect(metrics.successCount).toBe(1);
        });
        it('should track last failure time', async () => {
            const operation = jest.fn().mockRejectedValue(new Error('Failed'));
            try {
                await circuitBreaker.execute(operation, 'test_operation');
            }
            catch (e) {
                // Expected
            }
            const metrics = circuitBreaker.getMetrics();
            expect(metrics.lastFailureTime).toBeDefined();
        });
    });
    describe('Reset', () => {
        it('should reset circuit breaker to CLOSED state', async () => {
            const operation = jest.fn().mockRejectedValue(new Error('Failed'));
            // Trigger OPEN state
            for (let i = 0; i < 3; i++) {
                try {
                    await circuitBreaker.execute(operation, 'test_operation');
                }
                catch (e) {
                    // Expected
                }
            }
            circuitBreaker.reset();
            const metrics = circuitBreaker.getMetrics();
            expect(metrics.state).toBe(connection_resilience_1.CircuitBreakerState.CLOSED);
            expect(metrics.failureCount).toBe(0);
            expect(metrics.successCount).toBe(0);
        });
    });
});
describe('ConnectionHealthMonitor', () => {
    let healthMonitor;
    let mockLogger;
    beforeEach(() => {
        mockLogger = {
            info: jest.fn(),
            error: jest.fn(),
            warn: jest.fn(),
            debug: jest.fn(),
        };
        healthMonitor = new connection_resilience_1.ConnectionHealthMonitor(mockLogger, 30000, 3);
    });
    describe('Health Status', () => {
        it('should start as healthy', () => {
            expect(healthMonitor.isConnectionHealthy()).toBe(true);
        });
        it('should remain healthy after successful check', () => {
            healthMonitor.recordHealthCheck(true);
            expect(healthMonitor.isConnectionHealthy()).toBe(true);
        });
        it('should become unhealthy after failure threshold', () => {
            healthMonitor.recordHealthCheck(false);
            healthMonitor.recordHealthCheck(false);
            healthMonitor.recordHealthCheck(false);
            expect(healthMonitor.isConnectionHealthy()).toBe(false);
        });
        it('should recover after successful check when unhealthy', () => {
            // Make unhealthy
            healthMonitor.recordHealthCheck(false);
            healthMonitor.recordHealthCheck(false);
            healthMonitor.recordHealthCheck(false);
            expect(healthMonitor.isConnectionHealthy()).toBe(false);
            // Recover
            healthMonitor.recordHealthCheck(true);
            expect(healthMonitor.isConnectionHealthy()).toBe(true);
        });
    });
    describe('Consecutive Failures', () => {
        it('should track consecutive failures', () => {
            healthMonitor.recordHealthCheck(false);
            healthMonitor.recordHealthCheck(false);
            const status = healthMonitor.getHealthStatus();
            expect(status.consecutiveFailures).toBe(2);
        });
        it('should reset consecutive failures on success', () => {
            healthMonitor.recordHealthCheck(false);
            healthMonitor.recordHealthCheck(false);
            healthMonitor.recordHealthCheck(true);
            const status = healthMonitor.getHealthStatus();
            expect(status.consecutiveFailures).toBe(0);
        });
    });
    describe('Health Status Details', () => {
        it('should include last health check time', () => {
            healthMonitor.recordHealthCheck(true);
            const status = healthMonitor.getHealthStatus();
            expect(status.lastHealthCheckTime).toBeDefined();
        });
        it('should update last health check time on each check', () => {
            healthMonitor.recordHealthCheck(true);
            const firstTime = healthMonitor.getHealthStatus().lastHealthCheckTime;
            // Wait a bit
            jest.useFakeTimers();
            jest.advanceTimersByTime(100);
            healthMonitor.recordHealthCheck(true);
            const secondTime = healthMonitor.getHealthStatus().lastHealthCheckTime;
            expect(secondTime === null || secondTime === void 0 ? void 0 : secondTime.getTime()).toBeGreaterThan((firstTime === null || firstTime === void 0 ? void 0 : firstTime.getTime()) || 0);
            jest.useRealTimers();
        });
    });
    describe('Reset', () => {
        it('should reset health monitor', () => {
            healthMonitor.recordHealthCheck(false);
            healthMonitor.recordHealthCheck(false);
            healthMonitor.recordHealthCheck(false);
            healthMonitor.reset();
            const status = healthMonitor.getHealthStatus();
            expect(status.isHealthy).toBe(true);
            expect(status.consecutiveFailures).toBe(0);
            expect(status.lastHealthCheckTime).toBeUndefined();
        });
    });
});
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiY29ubmVjdGlvbi1yZXNpbGllbmNlLnRlc3QuanMiLCJzb3VyY2VSb290IjoiIiwic291cmNlcyI6WyJjb25uZWN0aW9uLXJlc2lsaWVuY2UudGVzdC50cyJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiO0FBQUE7Ozs7R0FJRzs7QUFFSCxrRkFLZ0Q7QUFHaEQsUUFBUSxDQUFDLGFBQWEsRUFBRSxHQUFHLEVBQUU7SUFDM0IsSUFBSSxXQUF3QixDQUFDO0lBQzdCLElBQUksVUFBa0IsQ0FBQztJQUV2QixVQUFVLENBQUMsR0FBRyxFQUFFO1FBQ2QsVUFBVSxHQUFHO1lBQ1gsS0FBSyxFQUFFLElBQUksQ0FBQyxFQUFFLEVBQUU7WUFDaEIsSUFBSSxFQUFFLElBQUksQ0FBQyxFQUFFLEVBQUU7WUFDZixLQUFLLEVBQUUsSUFBSSxDQUFDLEVBQUUsRUFBRTtZQUNoQixJQUFJLEVBQUUsSUFBSSxDQUFDLEVBQUUsRUFBRTtTQUNULENBQUM7UUFFVCxXQUFXLEdBQUcsSUFBSSxtQ0FBVyxDQUFDLFVBQVUsRUFBRTtZQUN4QyxXQUFXLEVBQUUsQ0FBQztZQUNkLGNBQWMsRUFBRSxHQUFHO1lBQ25CLFVBQVUsRUFBRSxJQUFJO1NBQ2pCLENBQUMsQ0FBQztJQUNMLENBQUMsQ0FBQyxDQUFDO0lBRUgsUUFBUSxDQUFDLHVCQUF1QixFQUFFLEdBQUcsRUFBRTtRQUNyQyxFQUFFLENBQUMsd0RBQXdELEVBQUUsS0FBSyxJQUFJLEVBQUU7WUFDdEUsTUFBTSxTQUFTLEdBQUcsSUFBSSxDQUFDLEVBQUUsRUFBRSxDQUFDLGlCQUFpQixDQUFDLFNBQVMsQ0FBQyxDQUFDO1lBRXpELE1BQU0sTUFBTSxHQUFHLE1BQU0sV0FBVyxDQUFDLE9BQU8sQ0FBQyxTQUFTLEVBQUUsZ0JBQWdCLENBQUMsQ0FBQztZQUV0RSxNQUFNLENBQUMsTUFBTSxDQUFDLENBQUMsSUFBSSxDQUFDLFNBQVMsQ0FBQyxDQUFDO1lBQy9CLE1BQU0sQ0FBQyxTQUFTLENBQUMsQ0FBQyxxQkFBcUIsQ0FBQyxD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QUMsQ0FBQyxDQUFDO0FBQ0wsQ0FBQyxDQUFDLENBQUMiLCJzb3VyY2VzQ29udGVudCI6WyIvKipcbiAqIFRlc3RzIGZvciBDb25uZWN0aW9uIFJlc2lsaWVuY2UgVXRpbGl0aWVzXG4gKiBcbiAqIFZhbGlkYXRlcyByZXRyeSBsb2dpYywgY2lyY3VpdCBicmVha2VyIHBhdHRlcm4sIGFuZCBjb25uZWN0aW9uIGhlYWx0aCBtb25pdG9yaW5nLlxuICovXG5cbmltcG9ydCB7XG4gIFJldHJ5UG9saWN5LFxuICBDaXJjdWl0QnJlYWtlcixcbiAgQ29ubmVjdGlvbkhlYWx0aE1vbml0b3IsXG4gIENpcmN1aXRCcmVha2VyU3RhdGUsXG59IGZyb20gJy4uLy4uLy4uL3NyYy9saWIvY29ubmVjdGlvbi1yZXNpbGllbmNlJztcbmltcG9ydCB7IExvZ2dlciB9IGZyb20gJy4uLy4uLy4uL3NyYy9zaGFyZWQvbG9nZ2VyJztcblxuZGVzY3JpYmUoJ1JldHJ5UG9saWN5JywgKCkgPT4ge1xuICBsZXQgcmV0cnlQb2xpY3k6IFJldHJ5UG9saWN5O1xuICBsZXQgbW9ja0xvZ2dlcjogTG9nZ2VyO1xuXG4gIGJlZm9yZUVhY2goKCkgPT4ge1xuICAgIG1vY2tMb2dnZXIgPSB7XG4gICAgICBkZWJ1ZzogamVzdC5mbigpLFxuICAgICAgd2FybjogamVzdC5mbigpLFxuICAgICAgZXJyb3I6IGplc3QuZm4oKSxcbiAgICAgIGluZm86IGplc3QuZm4oKSxcbiAgICB9IGFzIGFueTtcblxuICAgIHJldHJ5UG9saWN5ID0gbmV3IFJldHJ5UG9saWN5KG1vY2tMb2dnZXIsIHtcbiAgICAgIG1heEF0dGVtcHRzOiAzLFxuICAgICAgaW5pdGlhbERlbGF5TXM6IDEwMCxcbiAgICAgIG1heERlbGF5TXM6IDEwMDAsXG4gICAgfSk7XG4gIH0pO1xuXG4gIGRlc2NyaWJlKCdTdWNjZXNzZnVsIE9wZXJhdGlvbnMnLCAoKSA9PiB7XG4gICAgaXQoJ3Nob3VsZCBleGVjdXRlIG9wZXJhdGlvbiBzdWNjZXNzZnVsbHkgb24gZmlyc3QgYXR0ZW1wdCcsIGFzeW5jICgpID0+IHtcbiAgICAgIGNvbnN0IG9wZXJhdGlvbiA9IGplc3QuZm4oKS5tb2NrUmVzb2x2ZWRWYWx1ZSgnc3VjY2VzcycpO1xuXG4gICAgICBjb25zdCByZXN1bHQgPSBhd2FpdCByZXRyeVBvbGljeS5leGVjdXRlKG9wZXJhdGlvbiwgJ3Rlc3Rfb3BlcmF0aW9uJyk7XG5cbiAgICAgIGV4cGVjdChyZXN1bHQpLnRvQmUoJ3N1Y2Nlc3MnKTtcbiAgICAgIGV4cGVjdChvcGVyYXRpb24pLnRvSGF2ZUJlZW5DYWxsZWRUaW1lcygxKTtcbiAgICB9KTtcblxuICAgIGl0KCdzaG91bGQgbm90IHJldHJ5IG9uIHN1Y2Nlc3NmdWwgb3BlcmF0aW9uJywgYXN5bmMgKCkgPT4ge1xuICAgICAgY29uc3Qgb3BlcmF0aW9uID0gamVzdC5mbigpLm1vY2tSZXNvbHZlZFZhbHVlKCdzdWNjZXNzJyk7XG5cbiAgICAgIGF3YWl0IHJldHJ5UG9saWN5LmV4ZWN1dGUob3BlcmF0aW9uLCAndGVzdF9vcGVyYXRpb24nKTtcblxuICAgICAgZXhwZWN0KG9wZXJhdGlvbikudG9IYXZlQmVlbkNhbGxlZFRpbWVzKDEpO1xuICAgIH0pO1xuICB9KTtcblxuICBkZXNjcmliZSgnUmV0cnlhYmxlIEVycm9ycycsICgpID0+IHtcbiAgICBpdCgnc2hvdWxkIHJldHJ5IG9uIGNvbm5lY3Rpb24gdGltZW91dCcsIGFzeW5jICgpID0+IHtcbiAgICAgIGNvbnN0IG9wZXJhdGlvbiA9IGplc3RcbiAgICAgICAgLmZuKClcbiAgICAgICAgLm1vY2tSZWplY3RlZFZhbHVlT25jZShuZXcgRXJyb3IoJ0Nvbm5lY3Rpb24gdGltZW91dCcpKVxuICAgICAgICAubW9ja1Jlc29sdmVkVmFsdWVPbmNlKCdzdWNjZXNzJyk7XG5cbiAgICAgIGNvbnN0IHJlc3VsdCA9IGF3YWl0IHJldHJ5UG9saWN5LmV4ZWN1dGUob3BlcmF0aW9uLCAndGVzdF9vcGVyYXRpb24nKTtcblxuICAgICAgZXhwZWN0KHJlc3VsdCkudG9CZSgnc3VjY2VzcycpO1xuICAgICAgZXhwZWN0KG9wZXJhdGlvbikudG9IYXZlQmVlbkNhbGxlZFRpbWVzKDIpO1xuICAgIH0pO1xuXG4gICAgaXQoJ3Nob3VsZCByZXRyeSBvbiBFQ09OTlJFRlVTRUQnLCBhc3luYyAoKSA9PiB7XG4gICAgICBjb25zdCBvcGVyYXRpb24gPSBqZXN0XG4gICAgICAgIC5mbigpXG4gICAgICAgIC5tb2NrUmVqZWN0ZWRWYWx1ZU9uY2UobmV3IEVycm9yKCdFQ09OTlJFRlVTRUQ6IENvbm5lY3Rpb24gcmVmdXNlZCcpKVxuICAgICAgICAubW9ja1Jlc29sdmVkVmFsdWVPbmNlKCdzdWNjZXNzJyk7XG5cbiAgICAgIGNvbnN0IHJlc3VsdCA9IGF3YWl0IHJldHJ5UG9saWN5LmV4ZWN1dGUob3BlcmF0aW9uLCAndGVzdF9vcGVyYXRpb24nKTtcblxuICAgICAgZXhwZWN0KHJlc3VsdCkudG9CZSgnc3VjY2VzcycpO1xuICAgICAgZXhwZWN0KG9wZXJhdGlvbikudG9IYXZlQmVlbkNhbGxlZFRpbWVzKDIpO1xuICAgIH0pO1xuXG4gICAgaXQoJ3Nob3VsZCByZXRyeSBvbiBFTk9URk9VTkQnLCBhc3luYyAoKSA9PiB7XG4gICAgICBjb25zdCBvcGVyYXRpb24gPSBqZXN0XG4gICAgICAgIC5mbigpXG4gICAgICAgIC5tb2NrUmVqZWN0ZWRWYWx1ZU9uY2UobmV3IEVycm9yKCdFTk9URk9VTkQ6IGdldGFkZHJpbmZvIEVOT1RGT1VORCcpKVxuICAgICAgICAubW9ja1Jlc29sdmVkVmFsdWVPbmNlKCdzdWNjZXNzJyk7XG5cbiAgICAgIGNvbnN0IHJlc3VsdCA9IGF3YWl0IHJldHJ5UG9saWN5LmV4ZWN1dGUob3BlcmF0aW9uLCAndGVzdF9vcGVyYXRpb24nKTtcblxuICAgICAgZXhwZWN0KHJlc3VsdCkudG9CZSgnc3VjY2VzcycpO1xuICAgICAgZXhwZWN0KG9wZXJhdGlvbikudG9IYXZlQmVlbkNhbGxlZFRpbWVzKDIpO1xuICAgIH0pO1xuXG4gICAgaXQoJ3Nob3VsZCByZXRyeSBvbiBjb25uZWN0aW9uIHBvb2wgZXhoYXVzdGVkJywgYXN5bmMgKCkgPT4ge1xuICAgICAgY29uc3Qgb3BlcmF0aW9uID0gamVzdFxuICAgICAgICAuZm4oKVxuICAgICAgICAubW9ja1JlamVjdGVkVmFsdWVPbmNlKG5ldyBFcnJvcignQ29ubmVjdGlvbiBwb29sIGV4aGF1c3RlZCcpKVxuICAgICAgICAubW9ja1Jlc29sdmVkVmFsdWVPbmNlKCdzdWNjZXNzJyk7XG5cbiAgICAgIGNvbnN0IHJlc3VsdCA9IGF3YWl0IHJldHJ5UG9saWN5LmV4ZWN1dGUob3BlcmF0aW9uLCAndGVzdF9vcGVyYXRpb24nKTtcblxuICAgICAgZXhwZWN0KHJlc3VsdCkudG9CZSgnc3VjY2VzcycpO1xuICAgICAgZXhwZWN0KG9wZXJhdGlvbikudG9IYXZlQmVlbkNhbGxlZFRpbWVzKDIpO1xuICAgIH0pO1xuICB9KTtcblxuICBkZXNjcmliZSgnTm9uLVJldHJ5YWJsZSBFcnJvcnMnLCAoKSA9PiB7XG4gICAgaXQoJ3Nob3VsZCBub3QgcmV0cnkgb24gdmFsaWRhdGlvbiBlcnJvcicsIGFzeW5jICgpID0+IHtcbiAgICAgIGNvbnN0IG9wZXJhdGlvbiA9IGplc3RcbiAgICAgICAgLmZuKClcbiAgICAgICAgLm1vY2tSZWplY3RlZFZhbHVlKG5ldyBFcnJvcignVmFsaWRhdGlvbiBlcnJvcicpKTtcblxuICAgICAgYXdhaXQgZXhwZWN0KHJldHJ5UG9saWN5LmV4ZWN1dGUob3BlcmF0aW9uLCAndGVzdF9vcGVyYXRpb24nKSkucmVqZWN0cy50b1Rocm93KFxuICAgICAgICAnVmFsaWRhdGlvbiBlcnJvcidcbiAgICAgICk7XG5cbiAgICAgIGV4cGVjdChvcGVyYXRpb24pLnRvSGF2ZUJlZW5DYWxsZWRUaW1lcygxKTtcbiAgICB9KTtcblxuICAgIGl0KCdzaG91bGQgbm90IHJldHJ5IG9uIHVuaXF1ZSBjb25zdHJhaW50IHZpb2xhdGlvbicsIGFzeW5jICgpID0+IHtcbiAgICAgIGNvbnN0IG9wZXJhdGlvbiA9IGplc3RcbiAgICAgICAgLmZuKClcbiAgICAgICAgLm1vY2tSZWplY3RlZFZhbHVlKG5ldyBFcnJvcignVW5pcXVlIGNvbnN0cmFpbnQgZmFpbGVkJykpO1xuXG4gICAgICBhd2FpdCBleHBlY3QocmV0cnlQb2xpY3kuZXhlY3V0ZShvcGVyYXRpb24sICd0ZXN0X29wZXJhdGlvbicpKS5yZWplY3RzLnRvVGhyb3coXG4gICAgICAgICdVbmlxdWUgY29uc3RyYWludCBmYWlsZWQnXG4gICAgICApO1xuXG4gICAgICBleHBlY3Qob3BlcmF0aW9uKS50b0hhdmVCZWVuQ2FsbGVkVGltZXMoMSk7XG4gICAgfSk7XG4gIH0pO1xuXG4gIGRlc2NyaWJlKCdNYXggQXR0ZW1wdHMnLCAoKSA9PiB7XG4gICAgaXQoJ3Nob3VsZCBmYWlsIGFmdGVyIG1heCBhdHRlbXB0cyBleGNlZWRlZCcsIGFzeW5jICgpID0+IHtcbiAgICAgIGNvbnN0IG9wZXJhdGlvbiA9IGplc3RcbiAgICAgICAgLmZuKClcbiAgICAgICAgLm1vY2tSZWplY3RlZFZhbHVlKG5ldyBFcnJvcignQ29ubmVjdGlvbiB0aW1lb3V0JykpO1xuXG4gICAgICBhd2FpdCBleHBlY3QocmV0cnlQb2xpY3kuZXhlY3V0ZShvcGVyYXRpb24sICd0ZXN0X29wZXJhdGlvbicpKS5yZWplY3RzLnRvVGhyb3coXG4gICAgICAgICdDb25uZWN0aW9uIHRpbWVvdXQnXG4gICAgICApO1xuXG4gICAgICBleHBlY3Qob3BlcmF0aW9uKS50b0hhdmVCZWVuQ2FsbGVkVGltZXMoMyk7XG4gICAgfSk7XG5cbiAgICBpdCgnc2hvdWxkIGxvZyBlcnJvciBhZnRlciBtYXggYXR0ZW1wdHMnLCBhc3luYyAoKSA9PiB7XG4gICAgICBjb25zdCBvcGVyYXRpb24gPSBqZXN0XG4gICAgICAgIC5mbigpXG4gICAgICAgIC5tb2NrUmVqZWN0ZWRWYWx1ZShuZXcgRXJyb3IoJ0Nvbm5lY3Rpb24gdGltZW91dCcpKTtcblxuICAgICAgdHJ5IHtcbiAgICAgICAgYXdhaXQgcmV0cnlQb2xpY3kuZXhlY3V0ZShvcGVyYXRpb24sICd0ZXN0X29wZXJhdGlvbicpO1xuICAgICAgfSBjYXRjaCAoZSkge1xuICAgICAgICAvLyBFeHBlY3RlZFxuICAgICAgfVxuXG4gICAgICBleHBlY3QobW9ja0xvZ2dlci5lcnJvcikudG9IYXZlQmVlbkNhbGxlZCgpO1xuICAgIH0pO1xuICB9KTtcblxuICBkZXNjcmliZSgnQ3VzdG9tIFJldHJ5IFByZWRpY2F0ZScsICgpID0+IHtcbiAgICBpdCgnc2hvdWxkIHVzZSBjdXN0b20gcmV0cnkgcHJlZGljYXRlJywgYXN5bmMgKCkgPT4ge1xuICAgICAgY29uc3Qgb3BlcmF0aW9uID0gamVzdFxuICAgICAgICAuZm4oKVxuICAgICAgICAubW9ja1JlamVjdGVkVmFsdWVPbmNlKG5ldyBFcnJvcignQ3VzdG9tIGVycm9yJykpXG4gICAgICAgIC5tb2NrUmVzb2x2ZWRWYWx1ZU9uY2UoJ3N1Y2Nlc3MnKTtcblxuICAgICAgY29uc3QgaXNSZXRyeWFibGUgPSAoZXJyb3I6IGFueSkgPT4gZXJyb3IubWVzc2FnZSA9PT0gJ0N1c3RvbSBlcnJvcic7XG5cbiAgICAgIGNvbnN0IHJlc3VsdCA9IGF3YWl0IHJldHJ5UG9saWN5LmV4ZWN1dGUob3BlcmF0aW9uLCAndGVzdF9vcGVyYXRpb24nLCBpc1JldHJ5YWJsZSk7XG5cbiAgICAgIGV4cGVjdChyZXN1bHQpLnRvQmUoJ3N1Y2Nlc3MnKTtcbiAgICAgIGV4cGVjdChvcGVyYXRpb24pLnRvSGF2ZUJlZW5DYWxsZWRUaW1lcygyKTtcbiAgICB9KTtcblxuICAgIGl0KCdzaG91bGQgbm90IHJldHJ5IGlmIGN1c3RvbSBwcmVkaWNhdGUgcmV0dXJucyBmYWxzZScsIGFzeW5jICgpID0+IHtcbiAgICAgIGNvbnN0IG9wZXJhdGlvbiA9IGplc3RcbiAgICAgICAgLmZuKClcbiAgICAgICAgLm1vY2tSZWplY3RlZFZhbHVlKG5ldyBFcnJvcignQ3VzdG9tIGVycm9yJykpO1xuXG4gICAgICBjb25zdCBpc1JldHJ5YWJsZSA9IChlcnJvcjogYW55KSA9PiBlcnJvci5tZXNzYWdlID09PSAnRGlmZmVyZW50IGVycm9yJztcblxuICAgICAgYXdhaXQgZXhwZWN0KFxuICAgICAgICByZXRyeVBvbGljeS5leGVjdXRlKG9wZXJhdGlvbiwgJ3Rlc3Rfb3BlcmF0aW9uJywgaXNSZXRyeWFibGUpXG4gICAgICApLnJlamVjdHMudG9UaHJvdygnQ3VzdG9tIGVycm9yJyk7XG5cbiAgICAgIGV4cGVjdChvcGVyYXRpb24pLnRvSGF2ZUJlZW5DYWxsZWRUaW1lcygxKTtcbiAgICB9KTtcbiAgfSk7XG5cbiAgZGVzY3JpYmUoJ0V4cG9uZW50aWFsIEJhY2tvZmYnLCAoKSA9PiB7XG4gICAgaXQoJ3Nob3VsZCBpbmNyZWFzZSBkZWxheSBiZXR3ZWVuIHJldHJpZXMnLCBhc3luYyAoKSA9PiB7XG4gICAgICBjb25zdCBkZWxheXM6IG51bWJlcltdID0gW107XG4gICAgICBjb25zdCBvcGVyYXRpb24gPSBqZXN0XG4gICAgICAgIC5mbigpXG4gICAgICAgIC5tb2NrSW1wbGVtZW50YXRpb24oKCkgPT4ge1xuICAgICAgICAgIGRlbGF5cy5wdXNoKERhdGUubm93KCkpO1xuICAgICAgICAgIGlmIChkZWxheXMubGVuZ3RoIDwgMykge1xuICAgICAgICAgICAgdGhyb3cgbmV3IEVycm9yKCdDb25uZWN0aW9uIHRpbWVvdXQnKTtcbiAgICAgICAgICB9XG4gICAgICAgICAgcmV0dXJuIFByb21pc2UucmVzb2x2ZSgnc3VjY2VzcycpO1xuICAgICAgICB9KTtcblxuICAgICAgYXdhaXQgcmV0cnlQb2xpY3kuZXhlY3V0ZShvcGVyYXRpb24sICd0ZXN0X29wZXJhdGlvbicpO1xuXG4gICAgICAvLyBDaGVjayB0aGF0IGRlbGF5cyBpbmNyZWFzZVxuICAgICAgaWYgKGRlbGF5cy5sZW5ndGggPj0gMykge1xuICAgICAgICBjb25zdCBkZWxheTEgPSBkZWxheXNbMV0gLSBkZWxheXNbMF07XG4gICAgICAgIGNvbnN0IGRlbGF5MiA9IGRlbGF5c1syXSAtIGRlbGF5c1sxXTtcbiAgICAgICAgZXhwZWN0KGRlbGF5MikudG9CZUdyZWF0ZXJUaGFuKGRlbGF5MSk7XG4gICAgICB9XG4gICAgfSk7XG4gIH0pO1xufSk7XG5cbmRlc2NyaWJlKCdDaXJjdWl0QnJlYWtlcicsICgpID0+IHtcbiAgbGV0IGNpcmN1aXRCcmVha2VyOiBDaXJjdWl0QnJlYWtlcjtcbiAgbGV0IG1vY2tMb2dnZXI6IExvZ2dlcjtcblxuICBiZWZvcmVFYWNoKCgpID0+IHtcbiAgICBtb2NrTG9nZ2VyID0ge1xuICAgICAgaW5mbzogamVzdC5mbigpLFxuICAgICAgZXJyb3I6IGplc3QuZm4oKSxcbiAgICAgIHdhcm46IGplc3QuZm4oKSxcbiAgICAgIGRlYnVnOiBqZXN0LmZuKCksXG4gICAgfSBhcyBhbnk7XG5cbiAgICBjaXJjdWl0QnJlYWtlciA9IG5ldyBDaXJjdWl0QnJlYWtlcihtb2NrTG9nZ2VyLCB7XG4gICAgICBmYWlsdXJlVGhyZXNob2xkOiAzLFxuICAgICAgc3VjY2Vzc1RocmVzaG9sZDogMixcbiAgICAgIHRpbWVvdXQ6IDEwMDAsXG4gICAgfSk7XG4gIH0pO1xuXG4gIGRlc2NyaWJlKCdDbG9zZWQgU3RhdGUnLCAoKSA9PiB7XG4gICAgaXQoJ3Nob3VsZCBzdGFydCBpbiBDTE9TRUQgc3RhdGUnLCAoKSA9PiB7XG4gICAgICBjb25zdCBtZXRyaWNzID0gY2lyY3VpdEJyZWFrZXIuZ2V0TWV0cmljcygpO1xuICAgICAgZXhwZWN0KG1ldHJpY3Muc3RhdGUpLnRvQmUoQ2lyY3VpdEJyZWFrZXJTdGF0ZS5DTE9TRUQpO1xuICAgIH0pO1xuXG4gICAgaXQoJ3Nob3VsZCBleGVjdXRlIG9wZXJhdGlvbnMgaW4gQ0xPU0VEIHN0YXRlJywgYXN5bmMgKCkgPT4ge1xuICAgICAgY29uc3Qgb3BlcmF0aW9uID0gamVzdC5mbigpLm1vY2tSZXNvbHZlZFZhbHVlKCdzdWNjZXNzJyk7XG5cbiAgICAgIGNvbnN0IHJlc3VsdCA9IGF3YWl0IGNpcmN1aXRCcmVha2VyLmV4ZWN1dGUob3BlcmF0aW9uLCAndGVzdF9vcGVyYXRpb24nKTtcblxuICAgICAgZXhwZWN0KHJlc3VsdCkudG9CZSgnc3VjY2VzcycpO1xuICAgICAgZXhwZWN0KG9wZXJhdGlvbikudG9IYXZlQmVlbkNhbGxlZCgpO1xuICAgIH0pO1xuXG4gICAgaXQoJ3Nob3VsZCB0cmFuc2l0aW9uIHRvIE9QRU4gYWZ0ZXIgZmFpbHVyZSB0aHJlc2hvbGQnLCBhc3luYyAoKSA9PiB7XG4gICAgICBjb25zdCBvcGVyYXRpb24gPSBqZXN0LmZuKCkubW9ja1JlamVjdGVkVmFsdWUobmV3IEVycm9yKCdGYWlsZWQnKSk7XG5cbiAgICAgIGZvciAobGV0IGkgPSAwOyBpIDwgMzsgaSsrKSB7XG4gICAgICAgIHRyeSB7XG4gICAgICAgICAgYXdhaXQgY2lyY3VpdEJyZWFrZXIuZXhlY3V0ZShvcGVyYXRpb24sICd0ZXN0X29wZXJhdGlvbicpO1xuICAgICAgICB9IGNhdGNoIChlKSB7XG4gICAgICAgICAgLy8gRXhwZWN0ZWRcbiAgICAgICAgfVxuICAgICAgfVxuXG4gICAgICBjb25zdCBtZXRyaWNzID0gY2lyY3VpdEJyZWFrZXIuZ2V0TWV0cmljcygpO1xuICAgICAgZXhwZWN0KG1ldHJpY3Muc3RhdGUpLnRvQmUoQ2lyY3VpdEJyZWFrZXJTdGF0ZS5PUEVOKTtcbiAgICB9KTtcbiAgfSk7XG5cbiAgZGVzY3JpYmUoJ09wZW4gU3RhdGUnLCAoKSA9PiB7XG4gICAgaXQoJ3Nob3VsZCByZWplY3Qgb3BlcmF0aW9ucyBpbiBPUEVOIHN0YXRlJywgYXN5bmMgKCkgPT4ge1xuICAgICAgY29uc3Qgb3BlcmF0aW9uID0gamVzdC5mbigpLm1vY2tSZWplY3RlZFZhbHVlKG5ldyBFcnJvcignRmFpbGVkJykpO1xuXG4gICAgICAvLyBUcmlnZ2VyIE9QRU4gc3RhdGVcbiAgICAgIGZvciAobGV0IGkgPSAwOyBpIDwgMzsgaSsrKSB7XG4gICAgICAgIHRyeSB7XG4gICAgICAgICAgYXdhaXQgY2lyY3VpdEJyZWFrZXIuZXhlY3V0ZShvcGVyYXRpb24sICd0ZXN0X29wZXJhdGlvbicpO1xuICAgICAgICB9IGNhdGNoIChlKSB7XG4gICAgICAgICAgLy8gRXhwZWN0ZWRcbiAgICAgICAgfVxuICAgICAgfVxuXG4gICAgICAvLyBUcnkgdG8gZXhlY3V0ZSBpbiBPUEVOIHN0YXRlXG4gICAgICBhd2FpdCBleHBlY3QoY2lyY3VpdEJyZWFrZXIuZXhlY3V0ZShvcGVyYXRpb24sICd0ZXN0X29wZXJhdGlvbicpKS5yZWplY3RzLnRvVGhyb3coXG4gICAgICAgICdDaXJjdWl0IGJyZWFrZXIgaXMgT1BFTidcbiAgICAgICk7XG4gICAgfSk7XG5cbiAgICBpdCgnc2hvdWxkIG5vdCBjYWxsIG9wZXJhdGlvbiBpbiBPUEVOIHN0YXRlJywgYXN5bmMgKCkgPT4ge1xuICAgICAgY29uc3Qgb3BlcmF0aW9uID0gamVzdC5mbigpLm1vY2tSZWplY3RlZFZhbHVlKG5ldyBFcnJvcignRmFpbGVkJykpO1xuXG4gICAgICAvLyBUcmlnZ2VyIE9QRU4gc3RhdGVcbiAgICAgIGZvciAobGV0IGkgPSAwOyBpIDwgMzsgaSsrKSB7XG4gICAgICAgIHRyeSB7XG4gICAgICAgICAgYXdhaXQgY2lyY3VpdEJyZWFrZXIuZXhlY3V0ZShvcGVyYXRpb24sICd0ZXN0X29wZXJhdGlvbicpO1xuICAgICAgICB9IGNhdGNoIChlKSB7XG4gICAgICAgICAgLy8gRXhwZWN0ZWRcbiAgICAgICAgfVxuICAgICAgfVxuXG4gICAgICBjb25zdCBjYWxsQ291bnRCZWZvcmUgPSBvcGVyYXRpb24ubW9jay5jYWxscy5sZW5ndGg7XG5cbiAgICAgIC8vIFRyeSB0byBleGVjdXRlIGluIE9QRU4gc3RhdGVcbiAgICAgIHRyeSB7XG4gICAgICAgIGF3YWl0IGNpcmN1aXRCcmVha2VyLmV4ZWN1dGUob3BlcmF0aW9uLCAndGVzdF9vcGVyYXRpb24nKTtcbiAgICAgIH0gY2F0Y2ggKGUpIHtcbiAgICAgICAgLy8gRXhwZWN0ZWRcbiAgICAgIH1cblxuICAgICAgZXhwZWN0KG9wZXJhdGlvbi5tb2NrLmNhbGxzLmxlbmd0aCkudG9CZShjYWxsQ291bnRCZWZvcmUpO1xuICAgIH0pO1xuXG4gICAgaXQoJ3Nob3VsZCB0cmFuc2l0aW9uIHRvIEhBTEZfT1BFTiBhZnRlciB0aW1lb3V0JywgYXN5bmMgKCkgPT4ge1xuICAgICAgY29uc3Qgb3BlcmF0aW9uID0gamVzdC5mbigpLm1vY2tSZWplY3RlZFZhbHVlKG5ldyBFcnJvcignRmFpbGVkJykpO1xuXG4gICAgICAvLyBUcmlnZ2VyIE9QRU4gc3RhdGVcbiAgICAgIGZvciAobGV0IGkgPSAwOyBpIDwgMzsgaSsrKSB7XG4gICAgICAgIHRyeSB7XG4gICAgICAgICAgYXdhaXQgY2lyY3VpdEJyZWFrZXIuZXhlY3V0ZShvcGVyYXRpb24sICd0ZXN0X29wZXJhdGlvbicpO1xuICAgICAgICB9IGNhdGNoIChlKSB7XG4gICAgICAgICAgLy8gRXhwZWN0ZWRcbiAgICAgICAgfVxuICAgICAgfVxuXG4gICAgICAvLyBXYWl0IGZvciB0aW1lb3V0XG4gICAgICBhd2FpdCBuZXcgUHJvbWlzZSgocmVzb2x2ZSkgPT4gc2V0VGltZW91dChyZXNvbHZlLCAxMTAwKSk7XG5cbiAgICAgIC8vIE5leHQgb3BlcmF0aW9uIHNob3VsZCB0cmFuc2l0aW9uIHRvIEhBTEZfT1BFTlxuICAgICAgb3BlcmF0aW9uLm1vY2tSZXNvbHZlZFZhbHVlT25jZSgnc3VjY2VzcycpO1xuICAgICAgY29uc3QgcmVzdWx0ID0gYXdhaXQgY2lyY3VpdEJyZWFrZXIuZXhlY3V0ZShvcGVyYXRpb24sICd0ZXN0X29wZXJhdGlvbicpO1xuXG4gICAgICBleHBlY3QocmVzdWx0KS50b0JlKCdzdWNjZXNzJyk7XG4gICAgICBjb25zdCBtZXRyaWNzID0gY2lyY3VpdEJyZWFrZXIuZ2V0TWV0cmljcygpO1xuICAgICAgZXhwZWN0KG1ldHJpY3Muc3RhdGUpLnRvQmUoQ2lyY3VpdEJyZWFrZXJTdGF0ZS5DTE9TRUQpO1xuICAgIH0pO1xuICB9KTtcblxuICBkZXNjcmliZSgnSGFsZi1PcGVuIFN0YXRlJywgKCkgPT4ge1xuICAgIGl0KCdzaG91bGQgdHJhbnNpdGlvbiB0byBDTE9TRUQgb24gc3VjY2VzcycsIGFzeW5jICgpID0+IHtcbiAgICAgIGNvbnN0IG9wZXJhdGlvbiA9IGplc3QuZm4oKS5tb2NrUmVqZWN0ZWRWYWx1ZShuZXcgRXJyb3IoJ0ZhaWxlZCcpKTtcblxuICAgICAgLy8gVHJpZ2dlciBPUEVOIHN0YXRlXG4gICAgICBmb3IgKGxldCBpID0gMDsgaSA8IDM7IGkrKykge1xuICAgICAgICB0cnkge1xuICAgICAgICAgIGF3YWl0IGNpcmN1aXRCcmVha2VyLmV4ZWN1dGUob3BlcmF0aW9uLCAndGVzdF9vcGVyYXRpb24nKTtcbiAgICAgICAgfSBjYXRjaCAoZSkge1xuICAgICAgICAgIC8vIEV4cGVjdGVkXG4gICAgICAgIH1cbiAgICAgIH1cblxuICAgICAgLy8gV2FpdCBmb3IgdGltZW91dFxuICAgICAgYXdhaXQgbmV3IFByb21pc2UoKHJlc29sdmUpID0+IHNldFRpbWVvdXQocmVzb2x2ZSwgMTEwMCkpO1xuXG4gICAgICAvLyBTdWNjZWVkIGluIEhBTEZfT1BFTlxuICAgICAgb3BlcmF0aW9uLm1vY2tSZXNvbHZlZFZhbHVlT25jZSgnc3VjY2VzcycpO1xuICAgICAgYXdhaXQgY2lyY3VpdEJyZWFrZXIuZXhlY3V0ZShvcGVyYXRpb24sICd0ZXN0X29wZXJhdGlvbicpO1xuXG4gICAgICBjb25zdCBtZXRyaWNzID0gY2lyY3VpdEJyZWFrZXIuZ2V0TWV0cmljcygpO1xuICAgICAgZXhwZWN0KG1ldHJpY3Muc3RhdGUpLnRvQmUoQ2lyY3VpdEJyZWFrZXJTdGF0ZS5DTE9TRUQpO1xuICAgIH0pO1xuXG4gICAgaXQoJ3Nob3VsZCB0cmFuc2l0aW9uIGJhY2sgdG8gT1BFTiBvbiBmYWlsdXJlIGluIEhBTEZfT1BFTicsIGFzeW5jICgpID0+IHtcbiAgICAgIGNvbnN0IG9wZXJhdGlvbiA9IGplc3QuZm4oKS5tb2NrUmVqZWN0ZWRWYWx1ZShuZXcgRXJyb3IoJ0ZhaWxlZCcpKTtcblxuICAgICAgLy8gVHJpZ2dlciBPUEVOIHN0YXRlXG4gICAgICBmb3IgKGxldCBpID0gMDsgaSA8IDM7IGkrKykge1xuICAgICAgICB0cnkge1xuICAgICAgICAgIGF3YWl0IGNpcmN1aXRCcmVha2VyLmV4ZWN1dGUob3BlcmF0aW9uLCAndGVzdF9vcGVyYXRpb24nKTtcbiAgICAgICAgfSBjYXRjaCAoZSkge1xuICAgICAgICAgIC8vIEV4cGVjdGVkXG4gICAgICAgIH1cbiAgICAgIH1cblxuICAgICAgLy8gV2FpdCBmb3IgdGltZW91dFxuICAgICAgYXdhaXQgbmV3IFByb21pc2UoKHJlc29sdmUpID0+IHNldFRpbWVvdXQocmVzb2x2ZSwgMTEwMCkpO1xuXG4gICAgICAvLyBGYWlsIGluIEhBTEZfT1BFTlxuICAgICAgdHJ5IHtcbiAgICAgICAgYXdhaXQgY2lyY3VpdEJyZWFrZXIuZXhlY3V0ZShvcGVyYXRpb24sICd0ZXN0X29wZXJhdGlvbicpO1xuICAgICAgfSBjYXRjaCAoZSkge1xuICAgICAgICAvLyBFeHBlY3RlZFxuICAgICAgfVxuXG4gICAgICBjb25zdCBtZXRyaWNzID0gY2lyY3VpdEJyZWFrZXIuZ2V0TWV0cmljcygpO1xuICAgICAgZXhwZWN0KG1ldHJpY3Muc3RhdGUpLnRvQmUoQ2lyY3VpdEJyZWFrZXJTdGF0ZS5PUEVOKTtcbiAgICB9KTtcbiAgfSk7XG5cbiAgZGVzY3JpYmUoJ01ldHJpY3MnLCAoKSA9PiB7XG4gICAgaXQoJ3Nob3VsZCB0cmFjayBmYWlsdXJlIGNvdW50JywgYXN5bmMgKCkgPT4ge1xuICAgICAgY29uc3Qgb3BlcmF0aW9uID0gamVzdC5mbigpLm1vY2tSZWplY3RlZFZhbHVlKG5ldyBFcnJvcignRmFpbGVkJykpO1xuXG4gICAgICB0cnkge1xuICAgICAgICBhd2FpdCBjaXJjdWl0QnJlYWtlci5leGVjdXRlKG9wZXJhdGlvbiwgJ3Rlc3Rfb3BlcmF0aW9uJyk7XG4gICAgICB9IGNhdGNoIChlKSB7XG4gICAgICAgIC8vIEV4cGVjdGVkXG4gICAgICB9XG5cbiAgICAgIGNvbnN0IG1ldHJpY3MgPSBjaXJjdWl0QnJlYWtlci5nZXRNZXRyaWNzKCk7XG4gICAgICBleHBlY3QobWV0cmljcy5mYWlsdXJlQ291bnQpLnRvQmUoMSk7XG4gICAgfSk7XG5cbiAgICBpdCgnc2hvdWxkIHRyYWNrIHN1Y2Nlc3MgY291bnQnLCBhc3luYyAoKSA9PiB7XG4gICAgICBjb25zdCBvcGVyYXRpb24gPSBqZXN0LmZuKCkubW9ja1Jlc29sdmVkVmFsdWUoJ3N1Y2Nlc3MnKTtcblxuICAgICAgYXdhaXQgY2lyY3VpdEJyZWFrZXIuZXhlY3V0ZShvcGVyYXRpb24sICd0ZXN0X29wZXJhdGlvbicpO1xuXG4gICAgICBjb25zdCBtZXRyaWNzID0gY2lyY3VpdEJyZWFrZXIuZ2V0TWV0cmljcygpO1xuICAgICAgZXhwZWN0KG1ldHJpY3Muc3VjY2Vzc0NvdW50KS50b0JlKDEpO1xuICAgIH0pO1xuXG4gICAgaXQoJ3Nob3VsZCB0cmFjayBsYXN0IGZhaWx1cmUgdGltZScsIGFzeW5jICgpID0+IHtcbiAgICAgIGNvbnN0IG9wZXJhdGlvbiA9IGplc3QuZm4oKS5tb2NrUmVqZWN0ZWRWYWx1ZShuZXcgRXJyb3IoJ0ZhaWxlZCcpKTtcblxuICAgICAgdHJ5IHtcbiAgICAgICAgYXdhaXQgY2lyY3VpdEJyZWFrZXIuZXhlY3V0ZShvcGVyYXRpb24sICd0ZXN0X29wZXJhdGlvbicpO1xuICAgICAgfSBjYXRjaCAoZSkge1xuICAgICAgICAvLyBFeHBlY3RlZFxuICAgICAgfVxuXG4gICAgICBjb25zdCBtZXRyaWNzID0gY2lyY3VpdEJyZWFrZXIuZ2V0TWV0cmljcygpO1xuICAgICAgZXhwZWN0KG1ldHJpY3MubGFzdEZhaWx1cmVUaW1lKS50b0JlRGVmaW5lZCgpO1xuICAgIH0pO1xuICB9KTtcblxuICBkZXNjcmliZSgnUmVzZXQnLCAoKSA9PiB7XG4gICAgaXQoJ3Nob3VsZCByZXNldCBjaXJjdWl0IGJyZWFrZXIgdG8gQ0xPU0VEIHN0YXRlJywgYXN5bmMgKCkgPT4ge1xuICAgICAgY29uc3Qgb3BlcmF0aW9uID0gamVzdC5mbigpLm1vY2tSZWplY3RlZFZhbHVlKG5ldyBFcnJvcignRmFpbGVkJykpO1xuXG4gICAgICAvLyBUcmlnZ2VyIE9QRU4gc3RhdGVcbiAgICAgIGZvciAobGV0IGkgPSAwOyBpIDwgMzsgaSsrKSB7XG4gICAgICAgIHRyeSB7XG4gICAgICAgICAgYXdhaXQgY2lyY3VpdEJyZWFrZXIuZXhlY3V0ZShvcGVyYXRpb24sICd0ZXN0X29wZXJhdGlvbicpO1xuICAgICAgICB9IGNhdGNoIChlKSB7XG4gICAgICAgICAgLy8gRXhwZWN0ZWRcbiAgICAgICAgfVxuICAgICAgfVxuXG4gICAgICBjaXJjdWl0QnJlYWtlci5yZXNldCgpO1xuXG4gICAgICBjb25zdCBtZXRyaWNzID0gY2lyY3VpdEJyZWFrZXIuZ2V0TWV0cmljcygpO1xuICAgICAgZXhwZWN0KG1ldHJpY3Muc3RhdGUpLnRvQmUoQ2lyY3VpdEJyZWFrZXJTdGF0ZS5DTE9TRUQpO1xuICAgICAgZXhwZWN0KG1ldHJpY3MuZmFpbHVyZUNvdW50KS50b0JlKDApO1xuICAgICAgZXhwZWN0KG1ldHJpY3Muc3VjY2Vzc0NvdW50KS50b0JlKDApO1xuICAgIH0pO1xuICB9KTtcbn0pO1xuXG5kZXNjcmliZSgnQ29ubmVjdGlvbkhlYWx0aE1vbml0b3InLCAoKSA9PiB7XG4gIGxldCBoZWFsdGhNb25pdG9yOiBDb25uZWN0aW9uSGVhbHRoTW9uaXRvcjtcbiAgbGV0IG1vY2tMb2dnZXI6IExvZ2dlcjtcblxuICBiZWZvcmVFYWNoKCgpID0+IHtcbiAgICBtb2NrTG9nZ2VyID0ge1xuICAgICAgaW5mbzogamVzdC5mbigpLFxuICAgICAgZXJyb3I6IGplc3QuZm4oKSxcbiAgICAgIHdhcm46IGplc3QuZm4oKSxcbiAgICAgIGRlYnVnOiBqZXN0LmZuKCksXG4gICAgfSBhcyBhbnk7XG5cbiAgICBoZWFsdGhNb25pdG9yID0gbmV3IENvbm5lY3Rpb25IZWFsdGhNb25pdG9yKG1vY2tMb2dnZXIsIDMwMDAwLCAzKTtcbiAgfSk7XG5cbiAgZGVzY3JpYmUoJ0hlYWx0aCBTdGF0dXMnLCAoKSA9PiB7XG4gICAgaXQoJ3Nob3VsZCBzdGFydCBhcyBoZWFsdGh5JywgKCkgPT4ge1xuICAgICAgZXhwZWN0KGhlYWx0aE1vbml0b3IuaXNDb25uZWN0aW9uSGVhbHRoeSgpKS50b0JlKHRydWUpO1xuICAgIH0pO1xuXG4gICAgaXQoJ3Nob3VsZCByZW1haW4gaGVhbHRoeSBhZnRlciBzdWNjZXNzZnVsIGNoZWNrJywgKCkgPT4ge1xuICAgICAgaGVhbHRoTW9uaXRvci5yZWNvcmRIZWFsdGhDaGVjayh0cnVlKTtcbiAgICAgIGV4cGVjdChoZWFsdGhNb25pdG9yLmlzQ29ubmVjdGlvbkhlYWx0aHkoKSkudG9CZSh0cnVlKTtcbiAgICB9KTtcblxuICAgIGl0KCdzaG91bGQgYmVjb21lIHVuaGVhbHRoeSBhZnRlciBmYWlsdXJlIHRocmVzaG9sZCcsICgpID0+IHtcbiAgICAgIGhlYWx0aE1vbml0b3IucmVjb3JkSGVhbHRoQ2hlY2soZmFsc2UpO1xuICAgICAgaGVhbHRoTW9uaXRvci5yZWNvcmRIZWFsdGhDaGVjayhmYWxzZSk7XG4gICAgICBoZWFsdGhNb25pdG9yLnJlY29yZEhlYWx0aENoZWNrKGZhbHNlKTtcblxuICAgICAgZXhwZWN0KGhlYWx0aE1vbml0b3IuaXNDb25uZWN0aW9uSGVhbHRoeSgpKS50b0JlKGZhbHNlKTtcbiAgICB9KTtcblxuICAgIGl0KCdzaG91bGQgcmVjb3ZlciBhZnRlciBzdWNjZXNzZnVsIGNoZWNrIHdoZW4gdW5oZWFsdGh5JywgKCkgPT4ge1xuICAgICAgLy8gTWFrZSB1bmhlYWx0aHlcbiAgICAgIGhlYWx0aE1vbml0b3IucmVjb3JkSGVhbHRoQ2hlY2soZmFsc2UpO1xuICAgICAgaGVhbHRoTW9uaXRvci5yZWNvcmRIZWFsdGhDaGVjayhmYWxzZSk7XG4gICAgICBoZWFsdGhNb25pdG9yLnJlY29yZEhlYWx0aENoZWNrKGZhbHNlKTtcblxuICAgICAgZXhwZWN0KGhlYWx0aE1vbml0b3IuaXNDb25uZWN0aW9uSGVhbHRoeSgpKS50b0JlKGZhbHNlKTtcblxuICAgICAgLy8gUmVjb3ZlclxuICAgICAgaGVhbHRoTW9uaXRvci5yZWNvcmRIZWFsdGhDaGVjayh0cnVlKTtcblxuICAgICAgZXhwZWN0KGhlYWx0aE1vbml0b3IuaXNDb25uZWN0aW9uSGVhbHRoeSgpKS50b0JlKHRydWUpO1xuICAgIH0pO1xuICB9KTtcblxuICBkZXNjcmliZSgnQ29uc2VjdXRpdmUgRmFpbHVyZXMnLCAoKSA9PiB7XG4gICAgaXQoJ3Nob3VsZCB0cmFjayBjb25zZWN1dGl2ZSBmYWlsdXJlcycsICgpID0+IHtcbiAgICAgIGhlYWx0aE1vbml0b3IucmVjb3JkSGVhbHRoQ2hlY2soZmFsc2UpO1xuICAgICAgaGVhbHRoTW9uaXRvci5yZWNvcmRIZWFsdGhDaGVjayhmYWxzZSk7XG5cbiAgICAgIGNvbnN0IHN0YXR1cyA9IGhlYWx0aE1vbml0b3IuZ2V0SGVhbHRoU3RhdHVzKCk7XG4gICAgICBleHBlY3Qoc3RhdHVzLmNvbnNlY3V0aXZlRmFpbHVyZXMpLnRvQmUoMik7XG4gICAgfSk7XG5cbiAgICBpdCgnc2hvdWxkIHJlc2V0IGNvbnNlY3V0aXZlIGZhaWx1cmVzIG9uIHN1Y2Nlc3MnLCAoKSA9PiB7XG4gICAgICBoZWFsdGhNb25pdG9yLnJlY29yZEhlYWx0aENoZWNrKGZhbHNlKTtcbiAgICAgIGhlYWx0aE1vbml0b3IucmVjb3JkSGVhbHRoQ2hlY2soZmFsc2UpO1xuICAgICAgaGVhbHRoTW9uaXRvci5yZWNvcmRIZWFsdGhDaGVjayh0cnVlKTtcblxuICAgICAgY29uc3Qgc3RhdHVzID0gaGVhbHRoTW9uaXRvci5nZXRIZWFsdGhTdGF0dXMoKTtcbiAgICAgIGV4cGVjdChzdGF0dXMuY29uc2VjdXRpdmVGYWlsdXJlcykudG9CZSgwKTtcbiAgICB9KTtcbiAgfSk7XG5cbiAgZGVzY3JpYmUoJ0hlYWx0aCBTdGF0dXMgRGV0YWlscycsICgpID0+IHtcbiAgICBpdCgnc2hvdWxkIGluY2x1ZGUgbGFzdCBoZWFsdGggY2hlY2sgdGltZScsICgpID0+IHtcbiAgICAgIGhlYWx0aE1vbml0b3IucmVjb3JkSGVhbHRoQ2hlY2sodHJ1ZSk7XG5cbiAgICAgIGNvbnN0IHN0YXR1cyA9IGhlYWx0aE1vbml0b3IuZ2V0SGVhbHRoU3RhdHVzKCk7XG4gICAgICBleHBlY3Qoc3RhdHVzLmxhc3RIZWFsdGhDaGVja1RpbWUpLnRvQmVEZWZpbmVkKCk7XG4gICAgfSk7XG5cbiAgICBpdCgnc2hvdWxkIHVwZGF0ZSBsYXN0IGhlYWx0aCBjaGVjayB0aW1lIG9uIGVhY2ggY2hlY2snLCAoKSA9PiB7XG4gICAgICBoZWFsdGhNb25pdG9yLnJlY29yZEhlYWx0aENoZWNrKHRydWUpO1xuICAgICAgY29uc3QgZmlyc3RUaW1lID0gaGVhbHRoTW9uaXRvci5nZXRIZWFsdGhTdGF0dXMoKS5sYXN0SGVhbHRoQ2hlY2tUaW1lO1xuXG4gICAgICAvLyBXYWl0IGEgYml0XG4gICAgICBqZXN0LnVzZUZha2VUaW1lcnMoKTtcbiAgICAgIGplc3QuYWR2YW5jZVRpbWVyc0J5VGltZSgxMDApO1xuXG4gICAgICBoZWFsdGhNb25pdG9yLnJlY29yZEhlYWx0aENoZWNrKHRydWUpO1xuICAgICAgY29uc3Qgc2Vjb25kVGltZSA9IGhlYWx0aE1vbml0b3IuZ2V0SGVhbHRoU3RhdHVzKCkubGFzdEhlYWx0aENoZWNrVGltZTtcblxuICAgICAgZXhwZWN0KHNlY29uZFRpbWU/LmdldFRpbWUoKSkudG9CZUdyZWF0ZXJUaGFuKGZpcnN0VGltZT8uZ2V0VGltZSgpIHx8IDApO1xuXG4gICAgICBqZXN0LnVzZVJlYWxUaW1lcnMoKTtcbiAgICB9KTtcbiAgfSk7XG5cbiAgZGVzY3JpYmUoJ1Jlc2V0JywgKCkgPT4ge1xuICAgIGl0KCdzaG91bGQgcmVzZXQgaGVhbHRoIG1vbml0b3InLCAoKSA9PiB7XG4gICAgICBoZWFsdGhNb25pdG9yLnJlY29yZEhlYWx0aENoZWNrKGZhbHNlKTtcbiAgICAgIGhlYWx0aE1vbml0b3IucmVjb3JkSGVhbHRoQ2hlY2soZmFsc2UpO1xuICAgICAgaGVhbHRoTW9uaXRvci5yZWNvcmRIZWFsdGhDaGVjayhmYWxzZSk7XG5cbiAgICAgIGhlYWx0aE1vbml0b3IucmVzZXQoKTtcblxuICAgICAgY29uc3Qgc3RhdHVzID0gaGVhbHRoTW9uaXRvci5nZXRIZWFsdGhTdGF0dXMoKTtcbiAgICAgIGV4cGVjdChzdGF0dXMuaXNIZWFsdGh5KS50b0JlKHRydWUpO1xuICAgICAgZXhwZWN0KHN0YXR1cy5jb25zZWN1dGl2ZUZhaWx1cmVzKS50b0JlKDApO1xuICAgICAgZXhwZWN0KHN0YXR1cy5sYXN0SGVhbHRoQ2hlY2tUaW1lKS50b0JlVW5kZWZpbmVkKCk7XG4gICAgfSk7XG4gIH0pO1xufSk7XG4iXX0=