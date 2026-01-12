/**
 * Tests for Lambda Error Middleware
 * 
 * Validates error handling, response formatting, and CORS headers for Lambda functions.
 */

import { LambdaErrorMiddleware, createLambdaErrorMiddleware } from '../../../src/lib/lambda-error-middleware';
import { Logger } from '../../../src/shared/logger';
import { APIGatewayProxyEventV2 } from 'aws-lambda';

describe('LambdaErrorMiddleware', () => {
  let middleware: LambdaErrorMiddleware;
  let mockLogger: Logger;
  let mockEvent: APIGatewayProxyEventV2;

  beforeEach(() => {
    mockLogger = {
      error: jest.fn(),
      warn: jest.fn(),
      info: jest.fn(),
      debug: jest.fn(),
    } as any;

    middleware = new LambdaErrorMiddleware(mockLogger, 'test-service');

    mockEvent = {
      requestContext: {
        requestId: 'req-123',
        http: {
          method: 'POST',
          path: '/therapists',
          sourceIp: '192.168.1.1',
        },
      },
      rawPath: '/therapists',
      headers: {
        'user-agent': 'test-client',
      },
    } as any;
  });

  describe('Context Extraction', () => {
    it('should extract context from Lambda event', () => {
      const context = middleware.extractContext(mockEvent, 'create_therapist');

      expect(context.requestId).toBe('req-123');
      expect(context.path).toBe('/therapists');
      expect(context.method).toBe('POST');
      expect(context.operation).toBe('create_therapist');
      expect(context.userAgent).toBe('test-client');
      expect(context.sourceIp).toBe('192.168.1.1');
    });

    it('should handle missing requestId', () => {
      const event = { ...mockEvent, requestContext: {} } as any;

      const context = middleware.extractContext(event, 'test_operation');

      expect(context.requestId).toBe('unknown');
    });
  });

  describe('Database Error Handling', () => {
    it('should handle Prisma unique constraint errors', () => {
      const error = {
        code: 'P2002',
        meta: { target: ['email'] },
        message: 'Unique constraint failed',
      };

      const context = middleware.extractContext(mockEvent, 'create_therapist');
      const response = middleware.handleDatabaseError(error, context, 'Therapist');

      expect(response.statusCode).toBe(409);
      const body = JSON.parse(response.body);
      expect(body.error.code).toBe('DUPLICATE_ENTRY');
      expect(body.requestId).toBe('req-123');
    });

    it('should handle Prisma foreign key errors', () => {
      const error = {
        code: 'P2003',
        meta: { relation_name: 'therapist_organization' },
        message: 'Foreign key constraint failed',
      };

      const context = middleware.extractContext(mockEvent, 'create_therapist');
      const response = middleware.handleDatabaseError(error, context, 'Therapist');

      expect(response.statusCode).toBe(409);
      const body = JSON.parse(response.body);
      expect(body.error.code).toBe('REFERENTIAL_INTEGRITY_ERROR');
    });

    it('should handle Prisma record not found errors', () => {
      const error = {
        code: 'P2025',
        message: 'Record not found',
      };

      const context = middleware.extractContext(mockEvent, 'get_therapist');
      const response = middleware.handleDatabaseError(error, context, 'Therapist');

      expect(response.statusCode).toBe(404);
      const body = JSON.parse(response.body);
      expect(body.error.code).toBe('NOT_FOUND');
    });

    it('should handle connection errors', () => {
      const error = new Error('Connection timeout after 30000ms');

      const context = middleware.extractContext(mockEvent, 'query');
      const response = middleware.handleDatabaseError(error, context, 'Therapist');

      expect(response.statusCode).toBe(503);
      const body = JSON.parse(response.body);
      expect(body.error.code).toBe('SERVICE_UNAVAILABLE');
    });
  });

  describe('Validation Error Handling', () => {
    it('should handle validation errors', () => {
      const context = middleware.extractContext(mockEvent, 'create_therapist');
      const response = middleware.handleValidationError(['Email is required', 'Name is required'], context);

      expect(response.statusCode).toBe(400);
      const body = JSON.parse(response.body);
      expect(body.error.code).toBe('VALIDATION_ERROR');
      expect(body.error.details.validationErrors).toContain('Email is required');
    });

    it('should include requestId in validation error response', () => {
      const context = middleware.extractContext(mockEvent, 'create_therapist');
      const response = middleware.handleValidationError(['Email is required'], context);

      const body = JSON.parse(response.body);
      expect(body.requestId).toBe('req-123');
    });
  });

  describe('Not Found Error Handling', () => {
    it('should handle not found errors', () => {
      const context = middleware.extractContext(mockEvent, 'get_therapist');
      const response = middleware.handleNotFoundError('Therapist', '123', context);

      expect(response.statusCode).toBe(404);
      const body = JSON.parse(response.body);
      expect(body.error.code).toBe('NOT_FOUND');
      expect(body.error.message).toContain('Therapist');
      expect(body.error.message).toContain('123');
    });
  });

  describe('Duplicate Error Handling', () => {
    it('should handle duplicate errors', () => {
      const context = middleware.extractContext(mockEvent, 'create_therapist');
      const response = middleware.handleDuplicateError('Therapist', 'email', context);

      expect(response.statusCode).toBe(409);
      const body = JSON.parse(response.body);
      expect(body.error.code).toBe('DUPLICATE_ERROR');
      expect(body.error.message).toContain('email');
    });
  });

  describe('Referential Integrity Error Handling', () => {
    it('should handle referential integrity errors', () => {
      const context = middleware.extractContext(mockEvent, 'delete_therapist');
      const response = middleware.handleReferentialIntegrityError(
        'Therapist',
        '123',
        ['Appointment', 'ClinicalNote'],
        context
      );

      expect(response.statusCode).toBe(409);
      const body = JSON.parse(response.body);
      expect(body.error.code).toBe('REFERENTIAL_INTEGRITY_ERROR');
      expect(body.error.details.relatedTables).toContain('Appointment');
    });
  });

  describe('Internal Error Handling', () => {
    it('should handle internal server errors', () => {
      const error = new Error('Unexpected error');
      const context = middleware.extractContext(mockEvent, 'create_therapist');
      const response = middleware.handleInternalError(error, context);

      expect(response.statusCode).toBe(500);
      const body = JSON.parse(response.body);
      expect(body.error.code).toBe('INTERNAL_SERVER_ERROR');
    });

    it('should include error details in development mode', () => {
      process.env.NODE_ENV = 'development';
      const error = new Error('Unexpected error');
      const context = middleware.extractContext(mockEvent, 'create_therapist');
      const response = middleware.handleInternalError(error, context);

      const body = JSON.parse(response.body);
      expect(body.error.details).toBeDefined();
    });
  });

  describe('Authorization Error Handling', () => {
    it('should handle authorization errors', () => {
      const context = middleware.extractContext(mockEvent, 'delete_therapist');
      context.userId = 'user-123';
      const response = middleware.handleAuthorizationError(context);

      expect(response.statusCode).toBe(403);
      const body = JSON.parse(response.body);
      expect(body.error.code).toBe('AUTHORIZATION_ERROR');
      expect(body.error.message).toContain('permission');
    });
  });

  describe('Rate Limit Error Handling', () => {
    it('should handle rate limit errors', () => {
      const context = middleware.extractContext(mockEvent, 'create_therapist');
      const response = middleware.handleRateLimitError(context, 60);

      expect(response.statusCode).toBe(429);
      const body = JSON.parse(response.body);
      expect(body.error.code).toBe('RATE_LIMIT_ERROR');
      expect(response.headers['Retry-After']).toBe('60');
    });

    it('should include Retry-After header', () => {
      const context = middleware.extractContext(mockEvent, 'create_therapist');
      const response = middleware.handleRateLimitError(context, 120);

      expect(response.headers['Retry-After']).toBe('120');
    });
  });

  describe('CORS Headers', () => {
    it('should include CORS headers in all responses', () => {
      const context = middleware.extractContext(mockEvent, 'create_therapist');
      const response = middleware.handleValidationError(['Error'], context);

      expect(response.headers['Access-Control-Allow-Origin']).toBe('*');
      expect(response.headers['Access-Control-Allow-Methods']).toBeDefined();
      expect(response.headers['Content-Type']).toBe('application/json');
    });

    it('should include all required CORS headers', () => {
      const context = middleware.extractContext(mockEvent, 'create_therapist');
      const response = middleware.handleValidationError(['Error'], context);

      expect(response.headers['Access-Control-Allow-Origin']).toBeDefined();
      expect(response.headers['Access-Control-Allow-Headers']).toBeDefined();
      expect(response.headers['Access-Control-Allow-Methods']).toBeDefined();
      expect(response.headers['Content-Type']).toBeDefined();
    });
  });

  describe('Error Response Format', () => {
    it('should include success flag in error response', () => {
      const context = middleware.extractContext(mockEvent, 'create_therapist');
      const response = middleware.handleValidationError(['Error'], context);

      const body = JSON.parse(response.body);
      expect(body.success).toBe(false);
    });

    it('should include timestamp in error response', () => {
      const context = middleware.extractContext(mockEvent, 'create_therapist');
      const response = middleware.handleValidationError(['Error'], context);

      const body = JSON.parse(response.body);
      expect(body.timestamp).toBeDefined();
      expect(new Date(body.timestamp)).toBeInstanceOf(Date);
    });

    it('should include requestId in error response', () => {
      const context = middleware.extractContext(mockEvent, 'create_therapist');
      const response = middleware.handleValidationError(['Error'], context);

      const body = JSON.parse(response.body);
      expect(body.requestId).toBe('req-123');
    });

    it('should include error code and message', () => {
      const context = middleware.extractContext(mockEvent, 'create_therapist');
      const response = middleware.handleValidationError(['Email is required'], context);

      const body = JSON.parse(response.body);
      expect(body.error.code).toBeDefined();
      expect(body.error.message).toBeDefined();
    });
  });

  describe('Error Retryability', () => {
    it('should identify retryable errors', () => {
      const error = new Error('Connection timeout');

      expect(middleware.isErrorRetryable(error)).toBe(true);
    });

    it('should identify non-retryable errors', () => {
      const error = {
        code: 'P2002',
        message: 'Unique constraint failed',
      };

      expect(middleware.isErrorRetryable(error)).toBe(false);
    });

    it('should calculate retry delay', () => {
      const delay = middleware.getRetryDelay(1);

      expect(delay).toBeGreaterThan(0);
      expect(delay).toBeLessThanOrEqual(5000);
    });
  });

  describe('Logging', () => {
    it('should log validation errors', () => {
      const context = middleware.extractContext(mockEvent, 'create_therapist');
      middleware.handleValidationError(['Email is required'], context);

      expect(mockLogger.warn).toHaveBeenCalled();
    });

    it('should log not found errors', () => {
      const context = middleware.extractContext(mockEvent, 'get_therapist');
      middleware.handleNotFoundError('Therapist', '123', context);

      expect(mockLogger.warn).toHaveBeenCalled();
    });

    it('should log internal errors', () => {
      const error = new Error('Unexpected error');
      const context = middleware.extractContext(mockEvent, 'create_therapist');
      middleware.handleInternalError(error, context);

      expect(mockLogger.error).toHaveBeenCalled();
    });
  });

  describe('Factory Function', () => {
    it('should create middleware instance', () => {
      const instance = createLambdaErrorMiddleware(mockLogger, 'test-service');

      expect(instance).toBeInstanceOf(LambdaErrorMiddleware);
    });
  });
});
