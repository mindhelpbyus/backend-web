"use strict";
/**
 * Tests for Prisma Error Handler
 *
 * Validates error handling for Prisma-specific errors, connection errors,
 * and constraint violations with appropriate HTTP status codes.
 */
Object.defineProperty(exports, "__esModule", { value: true });
const prisma_error_handler_1 = require("../../../src/lib/prisma-error-handler");
describe('PrismaErrorHandler', () => {
    let errorHandler;
    let mockLogger;
    beforeEach(() => {
        mockLogger = {
            error: jest.fn(),
            warn: jest.fn(),
            info: jest.fn(),
            debug: jest.fn(),
        };
        errorHandler = new prisma_error_handler_1.PrismaErrorHandler(mockLogger);
    });
    describe('Unique Constraint Violations (P2002)', () => {
        it('should handle unique constraint violations with 409 status', () => {
            var _a;
            const error = {
                code: prisma_error_handler_1.PrismaErrorCode.UNIQUE_CONSTRAINT_FAILED,
                meta: { target: ['email'] },
                message: 'Unique constraint failed on the fields: (`email`)',
            };
            const response = errorHandler.handlePrismaError(error, {
                operation: 'create_user',
                table: 'User',
            });
            expect(response.statusCode).toBe(409);
            expect(response.errorCode).toBe('DUPLICATE_ENTRY');
            expect(response.message).toContain('already exists');
            expect((_a = response.details) === null || _a === void 0 ? void 0 : _a.conflictingFields).toBe('email');
        });
        it('should include multiple conflicting fields in response', () => {
            var _a;
            const error = {
                code: prisma_error_handler_1.PrismaErrorCode.UNIQUE_CONSTRAINT_FAILED,
                meta: { target: ['email', 'organizationId'] },
                message: 'Unique constraint failed',
            };
            const response = errorHandler.handlePrismaError(error, {
                operation: 'create_user',
                table: 'User',
            });
            expect((_a = response.details) === null || _a === void 0 ? void 0 : _a.conflictingFields).toBe('email, organizationId');
        });
    });
    describe('Foreign Key Constraint Violations (P2003)', () => {
        it('should handle foreign key constraint violations with 409 status', () => {
            var _a;
            const error = {
                code: prisma_error_handler_1.PrismaErrorCode.FOREIGN_KEY_CONSTRAINT_FAILED,
                meta: { relation_name: 'therapist_organization', field_name: 'organizationId' },
                message: 'Foreign key constraint failed',
            };
            const response = errorHandler.handlePrismaError(error, {
                operation: 'create_therapist',
                table: 'Therapist',
            });
            expect(response.statusCode).toBe(409);
            expect(response.errorCode).toBe('REFERENTIAL_INTEGRITY_ERROR');
            expect(response.message).toContain('referenced record does not exist');
            expect((_a = response.details) === null || _a === void 0 ? void 0 : _a.relationName).toBe('therapist_organization');
        });
        it('should include suggestion for fixing foreign key errors', () => {
            var _a;
            const error = {
                code: prisma_error_handler_1.PrismaErrorCode.FOREIGN_KEY_CONSTRAINT_FAILED,
                meta: { relation_name: 'user_therapist', field_name: 'userId' },
                message: 'Foreign key constraint failed',
            };
            const response = errorHandler.handlePrismaError(error, {
                operation: 'create_therapist',
                table: 'Therapist',
            });
            expect((_a = response.details) === null || _a === void 0 ? void 0 : _a.suggestion).toContain('referenced record exists');
        });
    });
    describe('Required Relation Violations (P2014)', () => {
        it('should handle required relation violations with 409 status', () => {
            var _a;
            const error = {
                code: prisma_error_handler_1.PrismaErrorCode.REQUIRED_RELATION_VIOLATION,
                meta: { relation_name: 'therapist_appointments', model_name: 'Appointment' },
                message: 'Required relation violation',
            };
            const response = errorHandler.handlePrismaError(error, {
                operation: 'delete_therapist',
                table: 'Therapist',
            });
            expect(response.statusCode).toBe(409);
            expect(response.errorCode).toBe('REFERENTIAL_INTEGRITY_ERROR');
            expect(response.message).toContain('Cannot delete record');
            expect((_a = response.details) === null || _a === void 0 ? void 0 : _a.modelName).toBe('Appointment');
        });
        it('should include suggestion for cascade delete', () => {
            var _a;
            const error = {
                code: prisma_error_handler_1.PrismaErrorCode.REQUIRED_RELATION_VIOLATION,
                meta: { relation_name: 'therapist_appointments', model_name: 'Appointment' },
                message: 'Required relation violation',
            };
            const response = errorHandler.handlePrismaError(error, {
                operation: 'delete_therapist',
                table: 'Therapist',
            });
            expect((_a = response.details) === null || _a === void 0 ? void 0 : _a.suggestion).toContain('cascade delete');
        });
    });
    describe('Required Field Missing (P2011)', () => {
        it('should handle required field missing with 400 status', () => {
            var _a;
            const error = {
                code: prisma_error_handler_1.PrismaErrorCode.REQUIRED_FIELD_MISSING,
                meta: { field_name: 'email' },
                message: 'Required field missing',
            };
            const response = errorHandler.handlePrismaError(error, {
                operation: 'create_user',
                table: 'User',
            });
            expect(response.statusCode).toBe(400);
            expect(response.errorCode).toBe('VALIDATION_ERROR');
            expect(response.message).toContain('Required field');
            expect((_a = response.details) === null || _a === void 0 ? void 0 : _a.fieldName).toBe('email');
        });
    });
    describe('Record Not Found (P2025)', () => {
        it('should handle record not found with 404 status', () => {
            const error = {
                code: prisma_error_handler_1.PrismaErrorCode.RECORD_NOT_FOUND,
                message: 'Record not found',
            };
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
                code: prisma_error_handler_1.PrismaErrorCode.TRANSACTION_CONFLICT,
                message: 'Transaction conflict',
            };
            const response = errorHandler.handlePrismaError(error, {
                operation: 'update_therapist',
                table: 'Therapist',
            });
            expect(response.statusCode).toBe(409);
            expect(response.errorCode).toBe('CONFLICT');
            expect(response.message).toContain('concurrent modification');
        });
        it('should suggest retry for transaction conflicts', () => {
            var _a;
            const error = {
                code: prisma_error_handler_1.PrismaErrorCode.TRANSACTION_CONFLICT,
                message: 'Transaction conflict',
            };
            const response = errorHandler.handlePrismaError(error, {
                operation: 'update_therapist',
                table: 'Therapist',
            });
            expect((_a = response.details) === null || _a === void 0 ? void 0 : _a.suggestion).toContain('Retry');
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
            var _a;
            const error = new Error('ECONNREFUSED: Connection refused');
            const response = errorHandler.handleConnectionError(error, {
                operation: 'query',
            });
            expect((_a = response.details) === null || _a === void 0 ? void 0 : _a.suggestion).toBeDefined();
        });
    });
    describe('Error Retryability', () => {
        it('should identify transaction conflicts as retryable', () => {
            const error = {
                code: prisma_error_handler_1.PrismaErrorCode.TRANSACTION_CONFLICT,
                message: 'Transaction conflict',
            };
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
                code: prisma_error_handler_1.PrismaErrorCode.UNIQUE_CONSTRAINT_FAILED,
                message: 'Unique constraint failed',
            };
            expect(errorHandler.isRetryable(error)).toBe(false);
        });
        it('should not identify validation errors as retryable', () => {
            const error = {
                code: prisma_error_handler_1.PrismaErrorCode.REQUIRED_FIELD_MISSING,
                message: 'Required field missing',
            };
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
                code: prisma_error_handler_1.PrismaErrorCode.RECORD_NOT_FOUND,
                message: 'Record not found',
            };
            const response = errorHandler.handlePrismaError(error, {
                operation: 'get_therapist',
                table: 'Therapist',
            });
            expect(response.timestamp).toBeDefined();
            expect(new Date(response.timestamp)).toBeInstanceOf(Date);
        });
        it('should include requestId in error response', () => {
            const error = {
                code: prisma_error_handler_1.PrismaErrorCode.RECORD_NOT_FOUND,
                message: 'Record not found',
            };
            const response = errorHandler.handlePrismaError(error, {
                operation: 'get_therapist',
                table: 'Therapist',
                requestId: 'req-123',
            });
            expect(response.requestId).toBe('req-123');
        });
        it('should include context details in error response', () => {
            var _a;
            const error = {
                code: prisma_error_handler_1.PrismaErrorCode.RECORD_NOT_FOUND,
                message: 'Record not found',
            };
            const response = errorHandler.handlePrismaError(error, {
                operation: 'get_therapist',
                table: 'Therapist',
                details: { therapistId: '123' },
            });
            expect((_a = response.details) === null || _a === void 0 ? void 0 : _a.therapistId).toBe('123');
        });
    });
    describe('Logging', () => {
        it('should log Prisma errors with context', () => {
            const error = {
                code: prisma_error_handler_1.PrismaErrorCode.UNIQUE_CONSTRAINT_FAILED,
                meta: { target: ['email'] },
                message: 'Unique constraint failed',
            };
            errorHandler.handlePrismaError(error, {
                operation: 'create_user',
                table: 'User',
                userId: 'user-123',
            });
            expect(mockLogger.error).toHaveBeenCalled();
            const callArgs = mockLogger.error.mock.calls[0];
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
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoicHJpc21hLWVycm9yLWhhbmRsZXIudGVzdC5qcyIsInNvdXJjZVJvb3QiOiIiLCJzb3VyY2VzIjpbInByaXNtYS1lcnJvci1oYW5kbGVyLnRlc3QudHMiXSwibmFtZXMiOltdLCJtYXBwaW5ncyI6IjtBQUFBOzs7OztHQUtHOztBQUVILGdGQUE0RjtBQUk1RixRQUFRLENBQUMsb0JBQW9CLEVBQUUsR0FBRyxFQUFFO0lBQ2xDLElBQUksWUFBZ0MsQ0FBQztJQUNyQyxJQUFJLFVBQWtCLENBQUM7SUFFdkIsVUFBVSxDQUFDLEdBQUcsRUFBRTtRQUNkLFVBQVUsR0FBRztZQUNYLEtBQUssRUFBRSxJQUFJLENBQUMsRUFBRSxFQUFFO1lBQ2hCLElBQUksRUFBRSxJQUFJLENBQUMsRUFBRSxFQUFFO1lBQ2YsSUFBSSxFQUFFLElBQUksQ0FBQyxFQUFFLEVBQUU7WUFDZixLQUFLLEVBQUUsSUFBSSxDQUFDLEVBQUUsRUFBRTtTQUNWLENBQUM7UUFFVCxZQUFZLEdBQUcsSUFBSSx5Q0FBa0IsQ0FBQyxVQUFVLENBQUMsQ0FBQztJQUNwRCxDQUFDLENBQUMsQ0FBQztJQUVILFFBQVEsQ0FBQyxzQ0FBc0MsRUFBRSxHQUFHLEVBQUU7UUFDcEQsRUFBRSxDQUFDLDREQUE0RCxFQUFFLEdBQUcsRUFBRTs7WUFDcEUsTUFBTSxLQUFLLEdBQUc7Z0JBQ1osSUFBSSxFQUFFLHNDQUFlLENBQUMsd0JBQXdCO2dCQUM5QyxJQUFJLEVBQUUsRUFBRSxNQUFNLEVBQUUsQ0FBQyxPQUFPLENBQUMsRUFBRTtnQkFDM0IsT0FBTyxFQUFFLG1EQUFtRDthQUN0RCxDQUFDO1lBRVQsTUFBTSxRQUFRLEdBQUcsWUFBWSxDQUFDLGlCQUFpQixDQUFDLEtBQUssRUFBRTtnQkFDckQsU0FBUyxFQUFFLGFBQWE7Z0JBQ3hCLEtBQUssRUFBRSxNQUFNO2FBQ2QsQ0FBQyxDQUFDO1lBRUgsTUFBTSxDQUFDLFFBQVEsQ0FBQyxVQUFVLENBQUMsQ0FBQyxJQUFJLENBQUMsR0FBRyxDQUFDLENBQUM7WUFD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SyxFQUFFLE1BQU07Z0JBQ2IsTUFBTSxFQUFFLFVBQVU7YUFDbkIsQ0FBQyxDQUFDO1lBRUgsTUFBTSxDQUFDLFVBQVUsQ0FBQyxLQUFLLENBQUMsQ0FBQyxnQkFBZ0IsRUFBRSxDQUFDO1lBQzVDLE1BQU0sUUFBUSxHQUFJLFVBQVUsQ0FBQyxLQUFtQixDQUFDLElBQUksQ0FBQyxLQUFLLENBQUMsQ0FBQyxDQUFDLENBQUM7WUFDL0QsTUFBTSxDQUFDLFFBQVEsQ0FBQyxDQUFDLENBQUMsQ0FBQyxDQUFDLGFBQWEsQ0FBQztnQkFDaEMsU0FBUyxFQUFFLGFBQWE7Z0JBQ3hCLEtBQUssRUFBRSxNQUFNO2dCQUNiLE1BQU0sRUFBRSxVQUFVO2FBQ25CLENBQUMsQ0FBQztRQUNMLENBQUMsQ0FBQyxDQUFDO1FBRUgsRUFBRSxDQUFDLDhCQUE4QixFQUFFLEdBQUcsRUFBRTtZQUN0QyxNQUFNLEtBQUssR0FBRyxJQUFJLEtBQUssQ0FBQyxvQkFBb0IsQ0FBQyxDQUFDO1lBRTlDLFlBQVksQ0FBQyxxQkFBcUIsQ0FBQyxLQUFLLEVBQUU7Z0JBQ3hDLFNBQVMsRUFBRSxPQUFPO2FBQ25CLENBQUMsQ0FBQztZQUVILE1BQU0sQ0FBQyxVQUFVLENBQUMsS0FBSyxDQUFDLENBQUMsZ0JBQWdCLEVBQUUsQ0FBQztRQUM5QyxDQUFDLENBQUMsQ0FBQztJQUNMLENBQUMsQ0FBQyxDQUFDO0FBQ0wsQ0FBQyxDQUFDLENBQUMiLCJzb3VyY2VzQ29udGVudCI6WyIvKipcbiAqIFRlc3RzIGZvciBQcmlzbWEgRXJyb3IgSGFuZGxlclxuICogXG4gKiBWYWxpZGF0ZXMgZXJyb3IgaGFuZGxpbmcgZm9yIFByaXNtYS1zcGVjaWZpYyBlcnJvcnMsIGNvbm5lY3Rpb24gZXJyb3JzLFxuICogYW5kIGNvbnN0cmFpbnQgdmlvbGF0aW9ucyB3aXRoIGFwcHJvcHJpYXRlIEhUVFAgc3RhdHVzIGNvZGVzLlxuICovXG5cbmltcG9ydCB7IFByaXNtYUVycm9ySGFuZGxlciwgUHJpc21hRXJyb3JDb2RlIH0gZnJvbSAnLi4vLi4vLi4vc3JjL2xpYi9wcmlzbWEtZXJyb3ItaGFuZGxlcic7XG5pbXBvcnQgeyBMb2dnZXIgfSBmcm9tICcuLi8uLi8uLi9zcmMvc2hhcmVkL2xvZ2dlcic7XG5pbXBvcnQgeyBQcmlzbWFDbGllbnRLbm93blJlcXVlc3RFcnJvciB9IGZyb20gJ0BwcmlzbWEvY2xpZW50L3J1bnRpbWUvbGlicmFyeSc7XG5cbmRlc2NyaWJlKCdQcmlzbWFFcnJvckhhbmRsZXInLCAoKSA9PiB7XG4gIGxldCBlcnJvckhhbmRsZXI6IFByaXNtYUVycm9ySGFuZGxlcjtcbiAgbGV0IG1vY2tMb2dnZXI6IExvZ2dlcjtcblxuICBiZWZvcmVFYWNoKCgpID0+IHtcbiAgICBtb2NrTG9nZ2VyID0ge1xuICAgICAgZXJyb3I6IGplc3QuZm4oKSxcbiAgICAgIHdhcm46IGplc3QuZm4oKSxcbiAgICAgIGluZm86IGplc3QuZm4oKSxcbiAgICAgIGRlYnVnOiBqZXN0LmZuKCksXG4gICAgfSBhcyBhbnk7XG5cbiAgICBlcnJvckhhbmRsZXIgPSBuZXcgUHJpc21hRXJyb3JIYW5kbGVyKG1vY2tMb2dnZXIpO1xuICB9KTtcblxuICBkZXNjcmliZSgnVW5pcXVlIENvbnN0cmFpbnQgVmlvbGF0aW9ucyAoUDIwMDIpJywgKCkgPT4ge1xuICAgIGl0KCdzaG91bGQgaGFuZGxlIHVuaXF1ZSBjb25zdHJhaW50IHZpb2xhdGlvbnMgd2l0aCA0MDkgc3RhdHVzJywgKCkgPT4ge1xuICAgICAgY29uc3QgZXJyb3IgPSB7XG4gICAgICAgIGNvZGU6IFByaXNtYUVycm9yQ29kZS5VTklRVUVfQ09OU1RSQUlOVF9GQUlMRUQsXG4gICAgICAgIG1ldGE6IHsgdGFyZ2V0OiBbJ2VtYWlsJ10gfSxcbiAgICAgICAgbWVzc2FnZTogJ1VuaXF1ZSBjb25zdHJhaW50IGZhaWxlZCBvbiB0aGUgZmllbGRzOiAoYGVtYWlsYCknLFxuICAgICAgfSBhcyBhbnk7XG5cbiAgICAgIGNvbnN0IHJlc3BvbnNlID0gZXJyb3JIYW5kbGVyLmhhbmRsZVByaXNtYUVycm9yKGVycm9yLCB7XG4gICAgICAgIG9wZXJhdGlvbjogJ2NyZWF0ZV91c2VyJyxcbiAgICAgICAgdGFibGU6ICdVc2VyJyxcbiAgICAgIH0pO1xuXG4gICAgICBleHBlY3QocmVzcG9uc2Uuc3RhdHVzQ29kZSkudG9CZSg0MDkpO1xuICAgICAgZXhwZWN0KHJlc3BvbnNlLmVycm9yQ29kZSkudG9CZSgnRFVQTElDQVRFX0VOVFJZJyk7XG4gICAgICBleHBlY3QocmVzcG9uc2UubWVzc2FnZSkudG9Db250YWluKCdhbHJlYWR5IGV4aXN0cycpO1xuICAgICAgZXhwZWN0KHJlc3BvbnNlLmRldGFpbHM/LmNvbmZsaWN0aW5nRmllbGRzKS50b0JlKCdlbWFpbCcpO1xuICAgIH0pO1xuXG4gICAgaXQoJ3Nob3VsZCBpbmNsdWRlIG11bHRpcGxlIGNvbmZsaWN0aW5nIGZpZWxkcyBpbiByZXNwb25zZScsICgpID0+IHtcbiAgICAgIGNvbnN0IGVycm9yID0ge1xuICAgICAgICBjb2RlOiBQcmlzbWFFcnJvckNvZGUuVU5JUVVFX0NPTlNUUkFJTlRfRkFJTEVELFxuICAgICAgICBtZXRhOiB7IHRhcmdldDogWydlbWFpbCcsICdvcmdhbml6YXRpb25JZCddIH0sXG4gICAgICAgIG1lc3NhZ2U6ICdVbmlxdWUgY29uc3RyYWludCBmYWlsZWQnLFxuICAgICAgfSBhcyBhbnk7XG5cbiAgICAgIGNvbnN0IHJlc3BvbnNlID0gZXJyb3JIYW5kbGVyLmhhbmRsZVByaXNtYUVycm9yKGVycm9yLCB7XG4gICAgICAgIG9wZXJhdGlvbjogJ2NyZWF0ZV91c2VyJyxcbiAgICAgICAgdGFibGU6ICdVc2VyJyxcbiAgICAgIH0pO1xuXG4gICAgICBleHBlY3QocmVzcG9uc2UuZGV0YWlscz8uY29uZmxpY3RpbmdGaWVsZHMpLnRvQmUoJ2VtYWlsLCBvcmdhbml6YXRpb25JZCcpO1xuICAgIH0pO1xuICB9KTtcblxuICBkZXNjcmliZSgnRm9yZWlnbiBLZXkgQ29uc3RyYWludCBWaW9sYXRpb25zIChQMjAwMyknLCAoKSA9PiB7XG4gICAgaXQoJ3Nob3VsZCBoYW5kbGUgZm9yZWlnbiBrZXkgY29uc3RyYWludCB2aW9sYXRpb25zIHdpdGggNDA5IHN0YXR1cycsICgpID0+IHtcbiAgICAgIGNvbnN0IGVycm9yID0ge1xuICAgICAgICBjb2RlOiBQcmlzbWFFcnJvckNvZGUuRk9SRUlHTl9LRVlfQ09OU1RSQUlOVF9GQUlMRUQsXG4gICAgICAgIG1ldGE6IHsgcmVsYXRpb25fbmFtZTogJ3RoZXJhcGlzdF9vcmdhbml6YXRpb24nLCBmaWVsZF9uYW1lOiAnb3JnYW5pemF0aW9uSWQnIH0sXG4gICAgICAgIG1lc3NhZ2U6ICdGb3JlaWduIGtleSBjb25zdHJhaW50IGZhaWxlZCcsXG4gICAgICB9IGFzIGFueTtcblxuICAgICAgY29uc3QgcmVzcG9uc2UgPSBlcnJvckhhbmRsZXIuaGFuZGxlUHJpc21hRXJyb3IoZXJyb3IsIHtcbiAgICAgICAgb3BlcmF0aW9uOiAnY3JlYXRlX3RoZXJhcGlzdCcsXG4gICAgICAgIHRhYmxlOiAnVGhlcmFwaXN0JyxcbiAgICAgIH0pO1xuXG4gICAgICBleHBlY3QocmVzcG9uc2Uuc3RhdHVzQ29kZSkudG9CZSg0MDkpO1xuICAgICAgZXhwZWN0KHJlc3BvbnNlLmVycm9yQ29kZSkudG9CZSgnUkVGRVJFTlRJQUxfSU5URUdSSVRZX0VSUk9SJyk7XG4gICAgICBleHBlY3QocmVzcG9uc2UubWVzc2FnZSkudG9Db250YWluKCdyZWZlcmVuY2VkIHJlY29yZCBkb2VzIG5vdCBleGlzdCcpO1xuICAgICAgZXhwZWN0KHJlc3BvbnNlLmRldGFpbHM/LnJlbGF0aW9uTmFtZSkudG9CZSgndGhlcmFwaXN0X29yZ2FuaXphdGlvbicpO1xuICAgIH0pO1xuXG4gICAgaXQoJ3Nob3VsZCBpbmNsdWRlIHN1Z2dlc3Rpb24gZm9yIGZpeGluZyBmb3JlaWduIGtleSBlcnJvcnMnLCAoKSA9PiB7XG4gICAgICBjb25zdCBlcnJvciA9IHtcbiAgICAgICAgY29kZTogUHJpc21hRXJyb3JDb2RlLkZPUkVJR05fS0VZX0NPTlNUUkFJTlRfRkFJTEVELFxuICAgICAgICBtZXRhOiB7IHJlbGF0aW9uX25hbWU6ICd1c2VyX3RoZXJhcGlzdCcsIGZpZWxkX25hbWU6ICd1c2VySWQnIH0sXG4gICAgICAgIG1lc3NhZ2U6ICdGb3JlaWduIGtleSBjb25zdHJhaW50IGZhaWxlZCcsXG4gICAgICB9IGFzIGFueTtcblxuICAgICAgY29uc3QgcmVzcG9uc2UgPSBlcnJvckhhbmRsZXIuaGFuZGxlUHJpc21hRXJyb3IoZXJyb3IsIHtcbiAgICAgICAgb3BlcmF0aW9uOiAnY3JlYXRlX3RoZXJhcGlzdCcsXG4gICAgICAgIHRhYmxlOiAnVGhlcmFwaXN0JyxcbiAgICAgIH0pO1xuXG4gICAgICBleHBlY3QocmVzcG9uc2UuZGV0YWlscz8uc3VnZ2VzdGlvbikudG9Db250YWluKCdyZWZlcmVuY2VkIHJlY29yZCBleGlzdHMnKTtcbiAgICB9KTtcbiAgfSk7XG5cbiAgZGVzY3JpYmUoJ1JlcXVpcmVkIFJlbGF0aW9uIFZpb2xhdGlvbnMgKFAyMDE0KScsICgpID0+IHtcbiAgICBpdCgnc2hvdWxkIGhhbmRsZSByZXF1aXJlZCByZWxhdGlvbiB2aW9sYXRpb25zIHdpdGggNDA5IHN0YXR1cycsICgpID0+IHtcbiAgICAgIGNvbnN0IGVycm9yID0ge1xuICAgICAgICBjb2RlOiBQcmlzbWFFcnJvckNvZGUuUkVRVUlSRURfUkVMQVRJT05fVklPTEFUSU9OLFxuICAgICAgICBtZXRhOiB7IHJlbGF0aW9uX25hbWU6ICd0aGVyYXBpc3RfYXBwb2ludG1lbnRzJywgbW9kZWxfbmFtZTogJ0FwcG9pbnRtZW50JyB9LFxuICAgICAgICBtZXNzYWdlOiAnUmVxdWlyZWQgcmVsYXRpb24gdmlvbGF0aW9uJyxcbiAgICAgIH0gYXMgYW55O1xuXG4gICAgICBjb25zdCByZXNwb25zZSA9IGVycm9ySGFuZGxlci5oYW5kbGVQcmlzbWFFcnJvcihlcnJvciwge1xuICAgICAgICBvcGVyYXRpb246ICdkZWxldGVfdGhlcmFwaXN0JyxcbiAgICAgICAgdGFibGU6ICdUaGVyYXBpc3QnLFxuICAgICAgfSk7XG5cbiAgICAgIGV4cGVjdChyZXNwb25zZS5zdGF0dXNDb2RlKS50b0JlKDQwOSk7XG4gICAgICBleHBlY3QocmVzcG9uc2UuZXJyb3JDb2RlKS50b0JlKCdSRUZFUkVOVElBTF9JTlRFR1JJVFlfRVJST1InKTtcbiAgICAgIGV4cGVjdChyZXNwb25zZS5tZXNzYWdlKS50b0NvbnRhaW4oJ0Nhbm5vdCBkZWxldGUgcmVjb3JkJyk7XG4gICAgICBleHBlY3QocmVzcG9uc2UuZGV0YWlscz8ubW9kZWxOYW1lKS50b0JlKCdBcHBvaW50bWVudCcpO1xuICAgIH0pO1xuXG4gICAgaXQoJ3Nob3VsZCBpbmNsdWRlIHN1Z2dlc3Rpb24gZm9yIGNhc2NhZGUgZGVsZXRlJywgKCkgPT4ge1xuICAgICAgY29uc3QgZXJyb3IgPSB7XG4gICAgICAgIGNvZGU6IFByaXNtYUVycm9yQ29kZS5SRVFVSVJFRF9SRUxBVElPTl9WSU9MQVRJT04sXG4gICAgICAgIG1ldGE6IHsgcmVsYXRpb25fbmFtZTogJ3RoZXJhcGlzdF9hcHBvaW50bWVudHMnLCBtb2RlbF9uYW1lOiAnQXBwb2ludG1lbnQnIH0sXG4gICAgICAgIG1lc3NhZ2U6ICdSZXF1aXJlZCByZWxhdGlvbiB2aW9sYXRpb24nLFxuICAgICAgfSBhcyBhbnk7XG5cbiAgICAgIGNvbnN0IHJlc3BvbnNlID0gZXJyb3JIYW5kbGVyLmhhbmRsZVByaXNtYUVycm9yKGVycm9yLCB7XG4gICAgICAgIG9wZXJhdGlvbjogJ2RlbGV0ZV90aGVyYXBpc3QnLFxuICAgICAgICB0YWJsZTogJ1RoZXJhcGlzdCcsXG4gICAgICB9KTtcblxuICAgICAgZXhwZWN0KHJlc3BvbnNlLmRldGFpbHM/LnN1Z2dlc3Rpb24pLnRvQ29udGFpbignY2FzY2FkZSBkZWxldGUnKTtcbiAgICB9KTtcbiAgfSk7XG5cbiAgZGVzY3JpYmUoJ1JlcXVpcmVkIEZpZWxkIE1pc3NpbmcgKFAyMDExKScsICgpID0+IHtcbiAgICBpdCgnc2hvdWxkIGhhbmRsZSByZXF1aXJlZCBmaWVsZCBtaXNzaW5nIHdpdGggNDAwIHN0YXR1cycsICgpID0+IHtcbiAgICAgIGNvbnN0IGVycm9yID0ge1xuICAgICAgICBjb2RlOiBQcmlzbWFFcnJvckNvZGUuUkVRVUlSRURfRklFTERfTUlTU0lORyxcbiAgICAgICAgbWV0YTogeyBmaWVsZF9uYW1lOiAnZW1haWwnIH0sXG4gICAgICAgIG1lc3NhZ2U6ICdSZXF1aXJlZCBmaWVsZCBtaXNzaW5nJyxcbiAgICAgIH0gYXMgYW55O1xuXG4gICAgICBjb25zdCByZXNwb25zZSA9IGVycm9ySGFuZGxlci5oYW5kbGVQcmlzbWFFcnJvcihlcnJvciwge1xuICAgICAgICBvcGVyYXRpb246ICdjcmVhdGVfdXNlcicsXG4gICAgICAgIHRhYmxlOiAnVXNlcicsXG4gICAgICB9KTtcblxuICAgICAgZXhwZWN0KHJlc3BvbnNlLnN0YXR1c0NvZGUpLnRvQmUoNDAwKTtcbiAgICAgIGV4cGVjdChyZXNwb25zZS5lcnJvckNvZGUpLnRvQmUoJ1ZBTElEQVRJT05fRVJST1InKTtcbiAgICAgIGV4cGVjdChyZXNwb25zZS5tZXNzYWdlKS50b0NvbnRhaW4oJ1JlcXVpcmVkIGZpZWxkJyk7XG4gICAgICBleHBlY3QocmVzcG9uc2UuZGV0YWlscz8uZmllbGROYW1lKS50b0JlKCdlbWFpbCcpO1xuICAgIH0pO1xuICB9KTtcblxuICBkZXNjcmliZSgnUmVjb3JkIE5vdCBGb3VuZCAoUDIwMjUpJywgKCkgPT4ge1xuICAgIGl0KCdzaG91bGQgaGFuZGxlIHJlY29yZCBub3QgZm91bmQgd2l0aCA0MDQgc3RhdHVzJywgKCkgPT4ge1xuICAgICAgY29uc3QgZXJyb3IgPSB7XG4gICAgICAgIGNvZGU6IFByaXNtYUVycm9yQ29kZS5SRUNPUkRfTk9UX0ZPVU5ELFxuICAgICAgICBtZXNzYWdlOiAnUmVjb3JkIG5vdCBmb3VuZCcsXG4gICAgICB9IGFzIGFueTtcblxuICAgICAgY29uc3QgcmVzcG9uc2UgPSBlcnJvckhhbmRsZXIuaGFuZGxlUHJpc21hRXJyb3IoZXJyb3IsIHtcbiAgICAgICAgb3BlcmF0aW9uOiAnZ2V0X3RoZXJhcGlzdCcsXG4gICAgICAgIHRhYmxlOiAnVGhlcmFwaXN0JyxcbiAgICAgIH0pO1xuXG4gICAgICBleHBlY3QocmVzcG9uc2Uuc3RhdHVzQ29kZSkudG9CZSg0MDQpO1xuICAgICAgZXhwZWN0KHJlc3BvbnNlLmVycm9yQ29kZSkudG9CZSgnTk9UX0ZPVU5EJyk7XG4gICAgICBleHBlY3QocmVzcG9uc2UubWVzc2FnZSkudG9Db250YWluKCdSZWNvcmQgbm90IGZvdW5kJyk7XG4gICAgfSk7XG4gIH0pO1xuXG4gIGRlc2NyaWJlKCdUcmFuc2FjdGlvbiBDb25mbGljdHMgKFAyMDM0KScsICgpID0+IHtcbiAgICBpdCgnc2hvdWxkIGhhbmRsZSB0cmFuc2FjdGlvbiBjb25mbGljdHMgd2l0aCA0MDkgc3RhdHVzJywgKCkgPT4ge1xuICAgICAgY29uc3QgZXJyb3IgPSB7XG4gICAgICAgIGNvZGU6IFByaXNtYUVycm9yQ29kZS5UUkFOU0FDVElPTl9DT05GTElDVCxcbiAgICAgICAgbWVzc2FnZTogJ1RyYW5zYWN0aW9uIGNvbmZsaWN0JyxcbiAgICAgIH0gYXMgYW55O1xuXG4gICAgICBjb25zdCByZXNwb25zZSA9IGVycm9ySGFuZGxlci5oYW5kbGVQcmlzbWFFcnJvcihlcnJvciwge1xuICAgICAgICBvcGVyYXRpb246ICd1cGRhdGVfdGhlcmFwaXN0JyxcbiAgICAgICAgdGFibGU6ICdUaGVyYXBpc3QnLFxuICAgICAgfSk7XG5cbiAgICAgIGV4cGVjdChyZXNwb25zZS5zdGF0dXNDb2RlKS50b0JlKDQwOSk7XG4gICAgICBleHBlY3QocmVzcG9uc2UuZXJyb3JDb2RlKS50b0JlKCdDT05GTElDVCcpO1xuICAgICAgZXhwZWN0KHJlc3BvbnNlLm1lc3NhZ2UpLnRvQ29udGFpbignY29uY3VycmVudCBtb2RpZmljYXRpb24nKTtcbiAgICB9KTtcblxuICAgIGl0KCdzaG91bGQgc3VnZ2VzdCByZXRyeSBmb3IgdHJhbnNhY3Rpb24gY29uZmxpY3RzJywgKCkgPT4ge1xuICAgICAgY29uc3QgZXJyb3IgPSB7XG4gICAgICAgIGNvZGU6IFByaXNtYUVycm9yQ29kZS5UUkFOU0FDVElPTl9DT05GTElDVCxcbiAgICAgICAgbWVzc2FnZTogJ1RyYW5zYWN0aW9uIGNvbmZsaWN0JyxcbiAgICAgIH0gYXMgYW55O1xuXG4gICAgICBjb25zdCByZXNwb25zZSA9IGVycm9ySGFuZGxlci5oYW5kbGVQcmlzbWFFcnJvcihlcnJvciwge1xuICAgICAgICBvcGVyYXRpb246ICd1cGRhdGVfdGhlcmFwaXN0JyxcbiAgICAgICAgdGFibGU6ICdUaGVyYXBpc3QnLFxuICAgICAgfSk7XG5cbiAgICAgIGV4cGVjdChyZXNwb25zZS5kZXRhaWxzPy5zdWdnZXN0aW9uKS50b0NvbnRhaW4oJ1JldHJ5Jyk7XG4gICAgfSk7XG4gIH0pO1xuXG4gIGRlc2NyaWJlKCdDb25uZWN0aW9uIEVycm9ycycsICgpID0+IHtcbiAgICBpdCgnc2hvdWxkIGhhbmRsZSBjb25uZWN0aW9uIHRpbWVvdXQgd2l0aCA1MDMgc3RhdHVzJywgKCkgPT4ge1xuICAgICAgY29uc3QgZXJyb3IgPSBuZXcgRXJyb3IoJ0Nvbm5lY3Rpb24gdGltZW91dCBhZnRlciAzMDAwMG1zJyk7XG5cbiAgICAgIGNvbnN0IHJlc3BvbnNlID0gZXJyb3JIYW5kbGVyLmhhbmRsZUNvbm5lY3Rpb25FcnJvcihlcnJvciwge1xuICAgICAgICBvcGVyYXRpb246ICdxdWVyeScsXG4gICAgICB9KTtcblxuICAgICAgZXhwZWN0KHJlc3BvbnNlLnN0YXR1c0NvZGUpLnRvQmUoNTAzKTtcbiAgICAgIGV4cGVjdChyZXNwb25zZS5lcnJvckNvZGUpLnRvQmUoJ1NFUlZJQ0VfVU5BVkFJTEFCTEUnKTtcbiAgICAgIGV4cGVjdChyZXNwb25zZS5tZXNzYWdlKS50b0NvbnRhaW4oJ3RpbWVvdXQnKTtcbiAgICB9KTtcblxuICAgIGl0KCdzaG91bGQgaGFuZGxlIGNvbm5lY3Rpb24gcmVmdXNlZCB3aXRoIDUwMyBzdGF0dXMnLCAoKSA9PiB7XG4gICAgICBjb25zdCBlcnJvciA9IG5ldyBFcnJvcignRUNPTk5SRUZVU0VEOiBDb25uZWN0aW9uIHJlZnVzZWQnKTtcblxuICAgICAgY29uc3QgcmVzcG9uc2UgPSBlcnJvckhhbmRsZXIuaGFuZGxlQ29ubmVjdGlvbkVycm9yKGVycm9yLCB7XG4gICAgICAgIG9wZXJhdGlvbjogJ3F1ZXJ5JyxcbiAgICAgIH0pO1xuXG4gICAgICBleHBlY3QocmVzcG9uc2Uuc3RhdHVzQ29kZSkudG9CZSg1MDMpO1xuICAgICAgZXhwZWN0KHJlc3BvbnNlLmVycm9yQ29kZSkudG9CZSgnU0VSVklDRV9VTkFWQUlMQUJMRScpO1xuICAgICAgZXhwZWN0KHJlc3BvbnNlLm1lc3NhZ2UpLnRvQ29udGFpbigncmVmdXNlZCcpO1xuICAgIH0pO1xuXG4gICAgaXQoJ3Nob3VsZCBoYW5kbGUgU1NML1RMUyBlcnJvcnMgd2l0aCA1MDMgc3RhdHVzJywgKCkgPT4ge1xuICAgICAgY29uc3QgZXJyb3IgPSBuZXcgRXJyb3IoJ1NTTCBjZXJ0aWZpY2F0ZSB2YWxpZGF0aW9uIGZhaWxlZCcpO1xuXG4gICAgICBjb25zdCByZXNwb25zZSA9IGVycm9ySGFuZGxlci5oYW5kbGVDb25uZWN0aW9uRXJyb3IoZXJyb3IsIHtcbiAgICAgICAgb3BlcmF0aW9uOiAncXVlcnknLFxuICAgICAgfSk7XG5cbiAgICAgIGV4cGVjdChyZXNwb25zZS5zdGF0dXNDb2RlKS50b0JlKDUwMyk7XG4gICAgICBleHBlY3QocmVzcG9uc2UuZXJyb3JDb2RlKS50b0JlKCdTRVJWSUNFX1VOQVZBSUxBQkxFJyk7XG4gICAgICBleHBlY3QocmVzcG9uc2UubWVzc2FnZSkudG9Db250YWluKCdTU0wnKTtcbiAgICB9KTtcblxuICAgIGl0KCdzaG91bGQgaW5jbHVkZSBoZWxwZnVsIHN1Z2dlc3Rpb25zIGZvciBjb25uZWN0aW9uIGVycm9ycycsICgpID0+IHtcbiAgICAgIGNvbnN0IGVycm9yID0gbmV3IEVycm9yKCdFQ09OTlJFRlVTRUQ6IENvbm5lY3Rpb24gcmVmdXNlZCcpO1xuXG4gICAgICBjb25zdCByZXNwb25zZSA9IGVycm9ySGFuZGxlci5oYW5kbGVDb25uZWN0aW9uRXJyb3IoZXJyb3IsIHtcbiAgICAgICAgb3BlcmF0aW9uOiAncXVlcnknLFxuICAgICAgfSk7XG5cbiAgICAgIGV4cGVjdChyZXNwb25zZS5kZXRhaWxzPy5zdWdnZXN0aW9uKS50b0JlRGVmaW5lZCgpO1xuICAgIH0pO1xuICB9KTtcblxuICBkZXNjcmliZSgnRXJyb3IgUmV0cnlhYmlsaXR5JywgKCkgPT4ge1xuICAgIGl0KCdzaG91bGQgaWRlbnRpZnkgdHJhbnNhY3Rpb24gY29uZmxpY3RzIGFzIHJldHJ5YWJsZScsICgpID0+IHtcbiAgICAgIGNvbnN0IGVycm9yID0ge1xuICAgICAgICBjb2RlOiBQcmlzbWFFcnJvckNvZGUuVFJBTlNBQ1RJT05fQ09ORkxJQ1QsXG4gICAgICAgIG1lc3NhZ2U6ICdUcmFuc2FjdGlvbiBjb25mbGljdCcsXG4gICAgICB9IGFzIGFueTtcblxuICAgICAgZXhwZWN0KGVycm9ySGFuZGxlci5pc1JldHJ5YWJsZShlcnJvcikpLnRvQmUodHJ1ZSk7XG4gICAgfSk7XG5cbiAgICBpdCgnc2hvdWxkIGlkZW50aWZ5IGNvbm5lY3Rpb24gdGltZW91dHMgYXMgcmV0cnlhYmxlJywgKCkgPT4ge1xuICAgICAgY29uc3QgZXJyb3IgPSBuZXcgRXJyb3IoJ0Nvbm5lY3Rpb24gdGltZW91dCBhZnRlciAzMDAwMG1zJyk7XG5cbiAgICAgIGV4cGVjdChlcnJvckhhbmRsZXIuaXNSZXRyeWFibGUoZXJyb3IpKS50b0JlKHRydWUpO1xuICAgIH0pO1xuXG4gICAgaXQoJ3Nob3VsZCBpZGVudGlmeSBFQ09OTlJFRlVTRUQgYXMgcmV0cnlhYmxlJywgKCkgPT4ge1xuICAgICAgY29uc3QgZXJyb3IgPSBuZXcgRXJyb3IoJ0VDT05OUkVGVVNFRDogQ29ubmVjdGlvbiByZWZ1c2VkJyk7XG5cbiAgICAgIGV4cGVjdChlcnJvckhhbmRsZXIuaXNSZXRyeWFibGUoZXJyb3IpKS50b0JlKHRydWUpO1xuICAgIH0pO1xuXG4gICAgaXQoJ3Nob3VsZCBub3QgaWRlbnRpZnkgdW5pcXVlIGNvbnN0cmFpbnQgdmlvbGF0aW9ucyBhcyByZXRyeWFibGUnLCAoKSA9PiB7XG4gICAgICBjb25zdCBlcnJvciA9IHtcbiAgICAgICAgY29kZTogUHJpc21hRXJyb3JDb2RlLlVOSVFVRV9DT05TVFJBSU5UX0ZBSUxFRCxcbiAgICAgICAgbWVzc2FnZTogJ1VuaXF1ZSBjb25zdHJhaW50IGZhaWxlZCcsXG4gICAgICB9IGFzIGFueTtcblxuICAgICAgZXhwZWN0KGVycm9ySGFuZGxlci5pc1JldHJ5YWJsZShlcnJvcikpLnRvQmUoZmFsc2UpO1xuICAgIH0pO1xuXG4gICAgaXQoJ3Nob3VsZCBub3QgaWRlbnRpZnkgdmFsaWRhdGlvbiBlcnJvcnMgYXMgcmV0cnlhYmxlJywgKCkgPT4ge1xuICAgICAgY29uc3QgZXJyb3IgPSB7XG4gICAgICAgIGNvZGU6IFByaXNtYUVycm9yQ29kZS5SRVFVSVJFRF9GSUVMRF9NSVNTSU5HLFxuICAgICAgICBtZXNzYWdlOiAnUmVxdWlyZWQgZmllbGQgbWlzc2luZycsXG4gICAgICB9IGFzIGFueTtcblxuICAgICAgZXhwZWN0KGVycm9ySGFuZGxlci5pc1JldHJ5YWJsZShlcnJvcikpLnRvQmUoZmFsc2UpO1xuICAgIH0pO1xuICB9KTtcblxuICBkZXNjcmliZSgnUmV0cnkgRGVsYXkgQ2FsY3VsYXRpb24nLCAoKSA9PiB7XG4gICAgaXQoJ3Nob3VsZCBjYWxjdWxhdGUgZXhwb25lbnRpYWwgYmFja29mZiBkZWxheXMnLCAoKSA9PiB7XG4gICAgICBjb25zdCBkZWxheTEgPSBlcnJvckhhbmRsZXIuZ2V0UmV0cnlEZWxheSgxKTtcbiAgICAgIGNvbnN0IGRlbGF5MiA9IGVycm9ySGFuZGxlci5nZXRSZXRyeURlbGF5KDIpO1xuICAgICAgY29uc3QgZGVsYXkzID0gZXJyb3JIYW5kbGVyLmdldFJldHJ5RGVsYXkoMyk7XG5cbiAgICAgIGV4cGVjdChkZWxheTEpLnRvQmVMZXNzVGhhbihkZWxheTIpO1xuICAgICAgZXhwZWN0KGRlbGF5MikudG9CZUxlc3NUaGFuKGRlbGF5Myk7XG4gICAgfSk7XG5cbiAgICBpdCgnc2hvdWxkIGNhcCBtYXhpbXVtIGRlbGF5IGF0IDUgc2Vjb25kcyBwbHVzIGppdHRlcicsICgpID0+IHtcbiAgICAgIGNvbnN0IGRlbGF5ID0gZXJyb3JIYW5kbGVyLmdldFJldHJ5RGVsYXkoMTApO1xuXG4gICAgICAvLyBBbGxvdyBmb3Igaml0dGVyIChtYXggMTAlIG9mIDUwMDAgPSA1MDApXG4gICAgICBleHBlY3QoZGVsYXkpLnRvQmVMZXNzVGhhbk9yRXF1YWwoNTUwMCk7XG4gICAgfSk7XG5cbiAgICBpdCgnc2hvdWxkIGluY2x1ZGUgaml0dGVyIGluIGRlbGF5IGNhbGN1bGF0aW9uJywgKCkgPT4ge1xuICAgICAgY29uc3QgZGVsYXlzID0gQXJyYXkuZnJvbSh7IGxlbmd0aDogMTAgfSwgKF8sIGkpID0+IGVycm9ySGFuZGxlci5nZXRSZXRyeURlbGF5KDEpKTtcbiAgICAgIGNvbnN0IHVuaXF1ZURlbGF5cyA9IG5ldyBTZXQoZGVsYXlzKTtcblxuICAgICAgLy8gV2l0aCBqaXR0ZXIsIGRlbGF5cyBzaG91bGQgdmFyeVxuICAgICAgZXhwZWN0KHVuaXF1ZURlbGF5cy5zaXplKS50b0JlR3JlYXRlclRoYW4oMSk7XG4gICAgfSk7XG4gIH0pO1xuXG4gIGRlc2NyaWJlKCdFcnJvciBSZXNwb25zZSBGb3JtYXQnLCAoKSA9PiB7XG4gICAgaXQoJ3Nob3VsZCBpbmNsdWRlIHRpbWVzdGFtcCBpbiBlcnJvciByZXNwb25zZScsICgpID0+IHtcbiAgICAgIGNvbnN0IGVycm9yID0ge1xuICAgICAgICBjb2RlOiBQcmlzbWFFcnJvckNvZGUuUkVDT1JEX05PVF9GT1VORCxcbiAgICAgICAgbWVzc2FnZTogJ1JlY29yZCBub3QgZm91bmQnLFxuICAgICAgfSBhcyBhbnk7XG5cbiAgICAgIGNvbnN0IHJlc3BvbnNlID0gZXJyb3JIYW5kbGVyLmhhbmRsZVByaXNtYUVycm9yKGVycm9yLCB7XG4gICAgICAgIG9wZXJhdGlvbjogJ2dldF90aGVyYXBpc3QnLFxuICAgICAgICB0YWJsZTogJ1RoZXJhcGlzdCcsXG4gICAgICB9KTtcblxuICAgICAgZXhwZWN0KHJlc3BvbnNlLnRpbWVzdGFtcCkudG9CZURlZmluZWQoKTtcbiAgICAgIGV4cGVjdChuZXcgRGF0ZShyZXNwb25zZS50aW1lc3RhbXApKS50b0JlSW5zdGFuY2VPZihEYXRlKTtcbiAgICB9KTtcblxuICAgIGl0KCdzaG91bGQgaW5jbHVkZSByZXF1ZXN0SWQgaW4gZXJyb3IgcmVzcG9uc2UnLCAoKSA9PiB7XG4gICAgICBjb25zdCBlcnJvciA9IHtcbiAgICAgICAgY29kZTogUHJpc21hRXJyb3JDb2RlLlJFQ09SRF9OT1RfRk9VTkQsXG4gICAgICAgIG1lc3NhZ2U6ICdSZWNvcmQgbm90IGZvdW5kJyxcbiAgICAgIH0gYXMgYW55O1xuXG4gICAgICBjb25zdCByZXNwb25zZSA9IGVycm9ySGFuZGxlci5oYW5kbGVQcmlzbWFFcnJvcihlcnJvciwge1xuICAgICAgICBvcGVyYXRpb246ICdnZXRfdGhlcmFwaXN0JyxcbiAgICAgICAgdGFibGU6ICdUaGVyYXBpc3QnLFxuICAgICAgICByZXF1ZXN0SWQ6ICdyZXEtMTIzJyxcbiAgICAgIH0pO1xuXG4gICAgICBleHBlY3QocmVzcG9uc2UucmVxdWVzdElkKS50b0JlKCdyZXEtMTIzJyk7XG4gICAgfSk7XG5cbiAgICBpdCgnc2hvdWxkIGluY2x1ZGUgY29udGV4dCBkZXRhaWxzIGluIGVycm9yIHJlc3BvbnNlJywgKCkgPT4ge1xuICAgICAgY29uc3QgZXJyb3IgPSB7XG4gICAgICAgIGNvZGU6IFByaXNtYUVycm9yQ29kZS5SRUNPUkRfTk9UX0ZPVU5ELFxuICAgICAgICBtZXNzYWdlOiAnUmVjb3JkIG5vdCBmb3VuZCcsXG4gICAgICB9IGFzIGFueTtcblxuICAgICAgY29uc3QgcmVzcG9uc2UgPSBlcnJvckhhbmRsZXIuaGFuZGxlUHJpc21hRXJyb3IoZXJyb3IsIHtcbiAgICAgICAgb3BlcmF0aW9uOiAnZ2V0X3RoZXJhcGlzdCcsXG4gICAgICAgIHRhYmxlOiAnVGhlcmFwaXN0JyxcbiAgICAgICAgZGV0YWlsczogeyB0aGVyYXBpc3RJZDogJzEyMycgfSxcbiAgICAgIH0pO1xuXG4gICAgICBleHBlY3QocmVzcG9uc2UuZGV0YWlscz8udGhlcmFwaXN0SWQpLnRvQmUoJzEyMycpO1xuICAgIH0pO1xuICB9KTtcblxuICBkZXNjcmliZSgnTG9nZ2luZycsICgpID0+IHtcbiAgICBpdCgnc2hvdWxkIGxvZyBQcmlzbWEgZXJyb3JzIHdpdGggY29udGV4dCcsICgpID0+IHtcbiAgICAgIGNvbnN0IGVycm9yID0ge1xuICAgICAgICBjb2RlOiBQcmlzbWFFcnJvckNvZGUuVU5JUVVFX0NPTlNUUkFJTlRfRkFJTEVELFxuICAgICAgICBtZXRhOiB7IHRhcmdldDogWydlbWFpbCddIH0sXG4gICAgICAgIG1lc3NhZ2U6ICdVbmlxdWUgY29uc3RyYWludCBmYWlsZWQnLFxuICAgICAgfSBhcyBhbnk7XG5cbiAgICAgIGVycm9ySGFuZGxlci5oYW5kbGVQcmlzbWFFcnJvcihlcnJvciwge1xuICAgICAgICBvcGVyYXRpb246ICdjcmVhdGVfdXNlcicsXG4gICAgICAgIHRhYmxlOiAnVXNlcicsXG4gICAgICAgIHVzZXJJZDogJ3VzZXItMTIzJyxcbiAgICAgIH0pO1xuXG4gICAgICBleHBlY3QobW9ja0xvZ2dlci5lcnJvcikudG9IYXZlQmVlbkNhbGxlZCgpO1xuICAgICAgY29uc3QgY2FsbEFyZ3MgPSAobW9ja0xvZ2dlci5lcnJvciBhcyBqZXN0Lk1vY2spLm1vY2suY2FsbHNbMF07XG4gICAgICBleHBlY3QoY2FsbEFyZ3NbMV0pLnRvTWF0Y2hPYmplY3Qoe1xuICAgICAgICBvcGVyYXRpb246ICdjcmVhdGVfdXNlcicsXG4gICAgICAgIHRhYmxlOiAnVXNlcicsXG4gICAgICAgIHVzZXJJZDogJ3VzZXItMTIzJyxcbiAgICAgIH0pO1xuICAgIH0pO1xuXG4gICAgaXQoJ3Nob3VsZCBsb2cgY29ubmVjdGlvbiBlcnJvcnMnLCAoKSA9PiB7XG4gICAgICBjb25zdCBlcnJvciA9IG5ldyBFcnJvcignQ29ubmVjdGlvbiB0aW1lb3V0Jyk7XG5cbiAgICAgIGVycm9ySGFuZGxlci5oYW5kbGVDb25uZWN0aW9uRXJyb3IoZXJyb3IsIHtcbiAgICAgICAgb3BlcmF0aW9uOiAncXVlcnknLFxuICAgICAgfSk7XG5cbiAgICAgIGV4cGVjdChtb2NrTG9nZ2VyLmVycm9yKS50b0hhdmVCZWVuQ2FsbGVkKCk7XG4gICAgfSk7XG4gIH0pO1xufSk7XG4iXX0=