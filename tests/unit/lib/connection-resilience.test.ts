/**
 * Tests for Connection Resilience Utilities
 * 
 * Validates retry logic, circuit breaker pattern, and connection health monitoring.
 */

import {
  RetryPolicy,
  CircuitBreaker,
  ConnectionHealthMonitor,
  CircuitBreakerState,
} from '../../../src/lib/connection-resilience';
import { Logger } from '../../../src/shared/logger';

describe('RetryPolicy', () => {
  let retryPolicy: RetryPolicy;
  let mockLogger: Logger;

  beforeEach(() => {
    mockLogger = {
      debug: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
      info: jest.fn(),
    } as any;

    retryPolicy = new RetryPolicy(mockLogger, {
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

      await expect(retryPolicy.execute(operation, 'test_operation')).rejects.toThrow(
        'Validation error'
      );

      expect(operation).toHaveBeenCalledTimes(1);
    });

    it('should not retry on unique constraint violation', async () => {
      const operation = jest
        .fn()
        .mockRejectedValue(new Error('Unique constraint failed'));

      await expect(retryPolicy.execute(operation, 'test_operation')).rejects.toThrow(
        'Unique constraint failed'
      );

      expect(operation).toHaveBeenCalledTimes(1);
    });
  });

  describe('Max Attempts', () => {
    it('should fail after max attempts exceeded', async () => {
      const operation = jest
        .fn()
        .mockRejectedValue(new Error('Connection timeout'));

      await expect(retryPolicy.execute(operation, 'test_operation')).rejects.toThrow(
        'Connection timeout'
      );

      expect(operation).toHaveBeenCalledTimes(3);
    });

    it('should log error after max attempts', async () => {
      const operation = jest
        .fn()
        .mockRejectedValue(new Error('Connection timeout'));

      try {
        await retryPolicy.execute(operation, 'test_operation');
      } catch (e) {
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

      const isRetryable = (error: any) => error.message === 'Custom error';

      const result = await retryPolicy.execute(operation, 'test_operation', isRetryable);

      expect(result).toBe('success');
      expect(operation).toHaveBeenCalledTimes(2);
    });

    it('should not retry if custom predicate returns false', async () => {
      const operation = jest
        .fn()
        .mockRejectedValue(new Error('Custom error'));

      const isRetryable = (error: any) => error.message === 'Different error';

      await expect(
        retryPolicy.execute(operation, 'test_operation', isRetryable)
      ).rejects.toThrow('Custom error');

      expect(operation).toHaveBeenCalledTimes(1);
    });
  });

  describe('Exponential Backoff', () => {
    it('should increase delay between retries', async () => {
      const delays: number[] = [];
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
  let circuitBreaker: CircuitBreaker;
  let mockLogger: Logger;

  beforeEach(() => {
    mockLogger = {
      info: jest.fn(),
      error: jest.fn(),
      warn: jest.fn(),
      debug: jest.fn(),
    } as any;

    circuitBreaker = new CircuitBreaker(mockLogger, {
      failureThreshold: 3,
      successThreshold: 2,
      timeout: 1000,
    });
  });

  describe('Closed State', () => {
    it('should start in CLOSED state', () => {
      const metrics = circuitBreaker.getMetrics();
      expect(metrics.state).toBe(CircuitBreakerState.CLOSED);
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
        } catch (e) {
          // Expected
        }
      }

      const metrics = circuitBreaker.getMetrics();
      expect(metrics.state).toBe(CircuitBreakerState.OPEN);
    });
  });

  describe('Open State', () => {
    it('should reject operations in OPEN state', async () => {
      const operation = jest.fn().mockRejectedValue(new Error('Failed'));

      // Trigger OPEN state
      for (let i = 0; i < 3; i++) {
        try {
          await circuitBreaker.execute(operation, 'test_operation');
        } catch (e) {
          // Expected
        }
      }

      // Try to execute in OPEN state
      await expect(circuitBreaker.execute(operation, 'test_operation')).rejects.toThrow(
        'Circuit breaker is OPEN'
      );
    });

    it('should not call operation in OPEN state', async () => {
      const operation = jest.fn().mockRejectedValue(new Error('Failed'));

      // Trigger OPEN state
      for (let i = 0; i < 3; i++) {
        try {
          await circuitBreaker.execute(operation, 'test_operation');
        } catch (e) {
          // Expected
        }
      }

      const callCountBefore = operation.mock.calls.length;

      // Try to execute in OPEN state
      try {
        await circuitBreaker.execute(operation, 'test_operation');
      } catch (e) {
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
        } catch (e) {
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
      expect(metrics.state).toBe(CircuitBreakerState.CLOSED);
    });
  });

  describe('Half-Open State', () => {
    it('should transition to CLOSED on success', async () => {
      const operation = jest.fn().mockRejectedValue(new Error('Failed'));

      // Trigger OPEN state
      for (let i = 0; i < 3; i++) {
        try {
          await circuitBreaker.execute(operation, 'test_operation');
        } catch (e) {
          // Expected
        }
      }

      // Wait for timeout
      await new Promise((resolve) => setTimeout(resolve, 1100));

      // Succeed in HALF_OPEN
      operation.mockResolvedValueOnce('success');
      await circuitBreaker.execute(operation, 'test_operation');

      const metrics = circuitBreaker.getMetrics();
      expect(metrics.state).toBe(CircuitBreakerState.CLOSED);
    });

    it('should transition back to OPEN on failure in HALF_OPEN', async () => {
      const operation = jest.fn().mockRejectedValue(new Error('Failed'));

      // Trigger OPEN state
      for (let i = 0; i < 3; i++) {
        try {
          await circuitBreaker.execute(operation, 'test_operation');
        } catch (e) {
          // Expected
        }
      }

      // Wait for timeout
      await new Promise((resolve) => setTimeout(resolve, 1100));

      // Fail in HALF_OPEN
      try {
        await circuitBreaker.execute(operation, 'test_operation');
      } catch (e) {
        // Expected
      }

      const metrics = circuitBreaker.getMetrics();
      expect(metrics.state).toBe(CircuitBreakerState.OPEN);
    });
  });

  describe('Metrics', () => {
    it('should track failure count', async () => {
      const operation = jest.fn().mockRejectedValue(new Error('Failed'));

      try {
        await circuitBreaker.execute(operation, 'test_operation');
      } catch (e) {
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
      } catch (e) {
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
        } catch (e) {
          // Expected
        }
      }

      circuitBreaker.reset();

      const metrics = circuitBreaker.getMetrics();
      expect(metrics.state).toBe(CircuitBreakerState.CLOSED);
      expect(metrics.failureCount).toBe(0);
      expect(metrics.successCount).toBe(0);
    });
  });
});

describe('ConnectionHealthMonitor', () => {
  let healthMonitor: ConnectionHealthMonitor;
  let mockLogger: Logger;

  beforeEach(() => {
    mockLogger = {
      info: jest.fn(),
      error: jest.fn(),
      warn: jest.fn(),
      debug: jest.fn(),
    } as any;

    healthMonitor = new ConnectionHealthMonitor(mockLogger, 30000, 3);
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

      expect(secondTime?.getTime()).toBeGreaterThan(firstTime?.getTime() || 0);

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
