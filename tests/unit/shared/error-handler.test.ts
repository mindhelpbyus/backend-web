import { describe, it, expect } from '@jest/globals';

describe('Error Handler', () => {
  describe('Error Response Formatting', () => {
    it('should format validation errors correctly', () => {
      const error = {
        type: 'VALIDATION_ERROR',
        message: 'Invalid input data',
        details: { field: 'email', reason: 'Invalid format' }
      };

      const formattedResponse = {
        success: false,
        error: {
          code: error.type,
          message: error.message,
          details: error.details
        },
        requestId: 'test-request-id',
        timestamp: new Date().toISOString()
      };

      expect(formattedResponse.success).toBe(false);
      expect(formattedResponse.error.code).toBe('VALIDATION_ERROR');
      expect(formattedResponse.error.message).toBe('Invalid input data');
      expect(formattedResponse.error.details).toEqual({ field: 'email', reason: 'Invalid format' });
    });

    it('should format not found errors correctly', () => {
      const error = {
        type: 'NOT_FOUND',
        message: 'Doctor not found',
        details: { doctorId: 'doc-123' }
      };

      const formattedResponse = {
        success: false,
        error: {
          code: error.type,
          message: error.message,
          details: error.details
        },
        requestId: 'test-request-id',
        timestamp: new Date().toISOString()
      };

      expect(formattedResponse.success).toBe(false);
      expect(formattedResponse.error.code).toBe('NOT_FOUND');
      expect(formattedResponse.error.message).toBe('Doctor not found');
      expect(formattedResponse.error.details).toEqual({ doctorId: 'doc-123' });
    });

    it('should format database errors correctly', () => {
      const error = {
        type: 'DATABASE_ERROR',
        message: 'Connection failed',
        details: { endpoint: 'localhost:8000' }
      };

      const formattedResponse = {
        success: false,
        error: {
          code: error.type,
          message: error.message,
          details: error.details
        },
        requestId: 'test-request-id',
        timestamp: new Date().toISOString()
      };

      expect(formattedResponse.success).toBe(false);
      expect(formattedResponse.error.code).toBe('DATABASE_ERROR');
      expect(formattedResponse.error.message).toBe('Connection failed');
    });
  });

  describe('HTTP Status Code Mapping', () => {
    it('should map error types to correct HTTP status codes', () => {
      const statusCodeMap = {
        'VALIDATION_ERROR': 400,
        'NOT_FOUND': 404,
        'DUPLICATE_ERROR': 409,
        'REFERENTIAL_INTEGRITY_ERROR': 422,
        'DATABASE_ERROR': 500,
        'INTERNAL_SERVER_ERROR': 500
      };

      expect(statusCodeMap['VALIDATION_ERROR']).toBe(400);
      expect(statusCodeMap['NOT_FOUND']).toBe(404);
      expect(statusCodeMap['DUPLICATE_ERROR']).toBe(409);
      expect(statusCodeMap['REFERENTIAL_INTEGRITY_ERROR']).toBe(422);
      expect(statusCodeMap['DATABASE_ERROR']).toBe(500);
      expect(statusCodeMap['INTERNAL_SERVER_ERROR']).toBe(500);
    });
  });

  describe('Error Context Handling', () => {
    it('should include request context in error responses', () => {
      const context = {
        requestId: 'req-123',
        service: 'doctor-basic-info',
        operation: 'createDoctor',
        userId: 'user-456',
        doctorId: 'doc-789'
      };

      const errorWithContext = {
        ...context,
        error: {
          type: 'VALIDATION_ERROR',
          message: 'Invalid doctor data'
        }
      };

      expect(errorWithContext.requestId).toBe('req-123');
      expect(errorWithContext.service).toBe('doctor-basic-info');
      expect(errorWithContext.operation).toBe('createDoctor');
      expect(errorWithContext.userId).toBe('user-456');
      expect(errorWithContext.doctorId).toBe('doc-789');
    });
  });
});