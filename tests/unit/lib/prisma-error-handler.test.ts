/**
 * Tests for Prisma Error Handler
 * 
 * Validates error handling for Prisma-specific errors, connection errors,
 * and constraint violations with appropriate HTTP status codes.
 */

import { PrismaErrorHandler, PrismaErrorCode } from '../../../src/lib/prisma-error-handler';
import { Logger } from '../../../src/shared/logger';
import { PrismaClientKnownRequestError } from '@prisma/client/runtime/library';

describe('PrismaErrorHandler', () => {
  let errorHandler: PrismaErrorHandler;
  let mockLogger: Logger;

  beforeEach(() => {
    mockLogger = {
      error: jest.fn(),
      warn: jest.fn(),
      info: jest.fn(),
      debug: jest.fn(),
    } as any;

    errorHandler = new PrismaErrorHandler(mockLogger);
  });

  describe('Unique Constraint Violations (P2002)', () => {
    it('should handle unique constraint violations with 409 status', () => {
      const error = {
        code: PrismaErrorCode.UNIQUE_CONSTRAINT_FAILED,
        meta: { target: ['email'] },
        message: 'Unique constraint failed on the fields: (`email`)',
      } as any;

      const response = errorHandler.handlePrismaError(error, {
        operation: 'create_user',
        table: 'User',
      });

      expect(response.statusCode).toBe(409);
      expect(response.errorCode).toBe('DUPLICATE_ENTRY');
      expect(response.message).toContain('already exists');
      expect(response.details?.conflictingFields).toBe('email');
    });

    it('should include multiple conflicting fields in response', () => {
      const error = {
        code: PrismaErrorCode.UNIQUE_CONSTRAINT_FAILED,
        meta: { target: ['email', 'organizationId'] },
        message: 'Unique constraint failed',
      } as any;

      const response = errorHandler.handlePrismaError(error, {
        operation: 'create_user',
        table: 'User',
      });

      expect(response.details?.conflictingFields).toBe('email, organizationId');
    });
  });

  describe('Foreign Key Constraint Violations (P2003)', () => {
    it('should handle foreign key constraint violations with 409 status', () => {
      const error = {
        code: PrismaErrorCode.FOREIGN_KEY_CONSTRAINT_FAILED,
        meta: { relation_name: 'therapist_organization', field_name: 'organizationId' },
        message: 'Foreign key constraint failed',
      } as any;

      const response = errorHandler.handlePrismaError(error, {
        operation: 'create_therapist',
        table: 'Therapist',
      });

      expect(response.statusCode).toBe(409);
      expect(response.errorCode).toBe('REFERENTIAL_INTEGRITY_ERROR');
      expect(response.message).toContain('referenced record does not exist');
      expect(response.details?.relationName).toBe('therapist_organization');
    });

    it('should include suggestion for fixing foreign key errors', () => {
      const error = {
        code: PrismaErrorCode.FOREIGN_KEY_CONSTRAINT_FAILED,
        meta: { relation_name: 'user_therapist', field_name: 'userId' },
        message: 'Foreign key constraint failed',
      } as any;

      const response = errorHandler.handlePrismaError(error, {
        operation: 'create_therapist',
        table: 'Therapist',
      });

      expect(response.details?.suggestion).toContain('referenced record exists');
    });
  });

  describe('Required Relation Violations (P2014)', () => {
    it('should handle required relation violations with 409 status', () => {
      const error = {
        code: PrismaErrorCode.REQUIRED_RELATION_VIOLATION,
        meta: { relation_name: 'therapist_appointments', model_name: 'Appointment' },
        message: 'Required relation violation',
      } as any;

      const response = errorHandler.handlePrismaError(error, {
        operation: 'delete_therapist',
        table: 'Therapist',
      });

      expect(response.statusCode).toBe(409);
      expect(response.errorCode).toBe('REFERENTIAL_INTEGRITY_ERROR');
      expect(response.message).toContain('Cannot delete record');
      expect(response.details?.modelName).toBe('Appointment');
    });

    it('should include suggestion for cascade delete', () => {
      const error = {
        code: PrismaErrorCode.REQUIRED_RELATION_VIOLATION,
        meta: { relation_name: 'therapist_appointments', model_name: 'Appointment' },
        message: 'Required relation violation',
      } as any;

      const response = errorHandler.handlePrismaError(error, {
        operation: 'delete_therapist',
        table: 'Therapist',
      });

      expect(response.details?.suggestion).toContain('cascade delete');
    });
  });

  describe('Required Field Missing (P2011)', () => {
    it('should handle required field missing with 400 status', () => {
      const error = {
        code: PrismaErrorCode.REQUIRED_FIELD_MISSING,
        meta: { field_name: 'email' },
        message: 'Required field missing',
      } as any;

      const response = errorHandler.handlePrismaError(error, {
        operation: 'create_user',
        table: 'User',
      });

      expect(response.statusCode).toBe(400);
      expect(response.errorCode).toBe('VALIDATION_ERROR');
      expect(response.message).toContain('Required field');
      expect(response.details?.fieldName).toBe('email');
    });
  });

  describe('Record Not Found (P2025)', () => {
    it('should handle record not found with 404 status', () => {
      const error = {
        code: PrismaErrorCode.RECORD_NOT_FOUND,
        message: 'Record not found',
      } as any;

      const response = errorHandler.handlePrismaError(error, {
        operation: 'get_therapist',
        table: 'Therapist',
      });

      expect(response.statusCode).toBe(404);
      expect(response.errorCode).toBe('NOT_FOUND');
      expect(response.message).toContain('Record not found');
    });
  });

  describe('Transaction Conflicts (P2034)', () => {
    it('should handle transaction conflicts with 409 status', () => {
      const error = {
        code: PrismaErrorCode.TRANSACTION_CONFLICT,
        message: 'Transaction conflict',
      } as any;

      const response = errorHandler.handlePrismaError(error, {
        operation: 'update_therapist',
        table: 'Therapist',
      });

      expect(response.statusCode).toBe(409);
      expect(response.errorCode).toBe('CONFLICT');
      expect(response.message).toContain('concurrent modification');
    });

    it('should suggest retry for transaction conflicts', () => {
      const error = {
        code: PrismaErrorCode.TRANSACTION_CONFLICT,
        message: 'Transaction conflict',
      } as any;

      const response = errorHandler.handlePrismaError(error, {
        operation: 'update_therapist',
        table: 'Therapist',
      });

      expect(response.details?.suggestion).toContain('Retry');
    });
  });

  describe('Connection Errors', () => {
    it('should handle connection timeout with 503 status', () => {
      const error = new Error('Connection timeout after 30000ms');

      const response = errorHandler.handleConnectionError(error, {
        operation: 'query',
      });

      expect(response.statusCode).toBe(503);
      expect(response.errorCode).toBe('SERVICE_UNAVAILABLE');
      expect(response.message).toContain('timeout');
    });

    it('should handle connection refused with 503 status', () => {
      const error = new Error('ECONNREFUSED: Connection refused');

      const response = errorHandler.handleConnectionError(error, {
        operation: 'query',
      });

      expect(response.statusCode).toBe(503);
      expect(response.errorCode).toBe('SERVICE_UNAVAILABLE');
      expect(response.message).toContain('refused');
    });

    it('should handle SSL/TLS errors with 503 status', () => {
      const error = new Error('SSL certificate validation failed');

      const response = errorHandler.handleConnectionError(error, {
        operation: 'query',
      });

      expect(response.statusCode).toBe(503);
      expect(response.errorCode).toBe('SERVICE_UNAVAILABLE');
      expect(response.message).toContain('SSL');
    });

    it('should include helpful suggestions for connection errors', () => {
      const error = new Error('ECONNREFUSED: Connection refused');

      const response = errorHandler.handleConnectionError(error, {
        operation: 'query',
      });

      expect(response.details?.suggestion).toBeDefined();
    });
  });

  describe('Error Retryability', () => {
    it('should identify transaction conflicts as retryable', () => {
      const error = {
        code: PrismaErrorCode.TRANSACTION_CONFLICT,
        message: 'Transaction conflict',
      } as any;

      expect(errorHandler.isRetryable(error)).toBe(true);
    });

    it('should identify connection timeouts as retryable', () => {
      const error = new Error('Connection timeout after 30000ms');

      expect(errorHandler.isRetryable(error)).toBe(true);
    });

    it('should identify ECONNREFUSED as retryable', () => {
      const error = new Error('ECONNREFUSED: Connection refused');

      expect(errorHandler.isRetryable(error)).toBe(true);
    });

    it('should not identify unique constraint violations as retryable', () => {
      const error = {
        code: PrismaErrorCode.UNIQUE_CONSTRAINT_FAILED,
        message: 'Unique constraint failed',
      } as any;

      expect(errorHandler.isRetryable(error)).toBe(false);
    });

    it('should not identify validation errors as retryable', () => {
      const error = {
        code: PrismaErrorCode.REQUIRED_FIELD_MISSING,
        message: 'Required field missing',
      } as any;

      expect(errorHandler.isRetryable(error)).toBe(false);
    });
  });

  describe('Retry Delay Calculation', () => {
    it('should calculate exponential backoff delays', () => {
      const delay1 = errorHandler.getRetryDelay(1);
      const delay2 = errorHandler.getRetryDelay(2);
      const delay3 = errorHandler.getRetryDelay(3);

      expect(delay1).toBeLessThan(delay2);
      expect(delay2).toBeLessThan(delay3);
    });

    it('should cap maximum delay at 5 seconds plus jitter', () => {
      const delay = errorHandler.getRetryDelay(10);

      // Allow for jitter (max 10% of 5000 = 500)
      expect(delay).toBeLessThanOrEqual(5500);
    });

    it('should include jitter in delay calculation', () => {
      const delays = Array.from({ length: 10 }, (_, i) => errorHandler.getRetryDelay(1));
      const uniqueDelays = new Set(delays);

      // With jitter, delays should vary
      expect(uniqueDelays.size).toBeGreaterThan(1);
    });
  });

  describe('Error Response Format', () => {
    it('should include timestamp in error response', () => {
      const error = {
        code: PrismaErrorCode.RECORD_NOT_FOUND,
        message: 'Record not found',
      } as any;

      const response = errorHandler.handlePrismaError(error, {
        operation: 'get_therapist',
        table: 'Therapist',
      });

      expect(response.timestamp).toBeDefined();
      expect(new Date(response.timestamp)).toBeInstanceOf(Date);
    });

    it('should include requestId in error response', () => {
      const error = {
        code: PrismaErrorCode.RECORD_NOT_FOUND,
        message: 'Record not found',
      } as any;

      const response = errorHandler.handlePrismaError(error, {
        operation: 'get_therapist',
        table: 'Therapist',
        requestId: 'req-123',
      });

      expect(response.requestId).toBe('req-123');
    });

    it('should include context details in error response', () => {
      const error = {
        code: PrismaErrorCode.RECORD_NOT_FOUND,
        message: 'Record not found',
      } as any;

      const response = errorHandler.handlePrismaError(error, {
        operation: 'get_therapist',
        table: 'Therapist',
        details: { therapistId: '123' },
      });

      expect(response.details?.therapistId).toBe('123');
    });
  });

  describe('Logging', () => {
    it('should log Prisma errors with context', () => {
      const error = {
        code: PrismaErrorCode.UNIQUE_CONSTRAINT_FAILED,
        meta: { target: ['email'] },
        message: 'Unique constraint failed',
      } as any;

      errorHandler.handlePrismaError(error, {
        operation: 'create_user',
        table: 'User',
        userId: 'user-123',
      });

      expect(mockLogger.error).toHaveBeenCalled();
      const callArgs = (mockLogger.error as jest.Mock).mock.calls[0];
      expect(callArgs[1]).toMatchObject({
        operation: 'create_user',
        table: 'User',
        userId: 'user-123',
      });
    });

    it('should log connection errors', () => {
      const error = new Error('Connection timeout');

      errorHandler.handleConnectionError(error, {
        operation: 'query',
      });

      expect(mockLogger.error).toHaveBeenCalled();
    });
  });
});
