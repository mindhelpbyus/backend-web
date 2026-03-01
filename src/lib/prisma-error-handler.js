"use strict";
/**
 * Prisma-Specific Error Handler
 *
 * Handles Prisma and database-specific errors with appropriate HTTP status codes,
 * error messages, and logging context. Provides resilience patterns for connection
 * errors, constraint violations, and data integrity issues.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.createPrismaErrorHandler = exports.PrismaErrorHandler = exports.PrismaErrorCode = void 0;
const library_1 = require("@prisma/client/runtime/library");
var PrismaErrorCode;
(function (PrismaErrorCode) {
    // Prisma-specific error codes
    PrismaErrorCode["UNIQUE_CONSTRAINT_FAILED"] = "P2002";
    PrismaErrorCode["FOREIGN_KEY_CONSTRAINT_FAILED"] = "P2003";
    PrismaErrorCode["REQUIRED_RELATION_VIOLATION"] = "P2014";
    PrismaErrorCode["REQUIRED_FIELD_MISSING"] = "P2011";
    PrismaErrorCode["RECORD_NOT_FOUND"] = "P2025";
    PrismaErrorCode["OPERATION_FAILED"] = "P2026";
    PrismaErrorCode["INVALID_QUERY"] = "P2030";
    PrismaErrorCode["TRANSACTION_CONFLICT"] = "P2034";
})(PrismaErrorCode || (exports.PrismaErrorCode = PrismaErrorCode = {}));
class PrismaErrorHandler {
    constructor(logger) {
        this.logger = logger;
    }
    /**
     * Handle Prisma-specific errors and return appropriate HTTP response
     */
    handlePrismaError(error, context) {
        // Check for Prisma error code (works for both real and mock errors)
        if ((error === null || error === void 0 ? void 0 : error.code) && typeof error.code === 'string' && error.code.startsWith('P')) {
            return this.handleKnownRequestError(error, context);
        }
        // Handle known Prisma request errors
        if (error instanceof library_1.PrismaClientKnownRequestError) {
            return this.handleKnownRequestError(error, context);
        }
        // Handle Prisma validation errors
        if (error instanceof library_1.PrismaClientValidationError) {
            return this.handleValidationError(error, context);
        }
        // Handle Prisma runtime panics
        if (error instanceof library_1.PrismaClientRustPanicError) {
            return this.handleRustPanicError(error, context);
        }
        // Handle generic database errors
        return this.handleGenericDatabaseError(error, context);
    }
    /**
     * Handle known Prisma request errors (P2000-P2034)
     */
    handleKnownRequestError(error, context) {
        const code = error.code;
        this.logger.error(`Prisma error: ${code}`, {
            operation: context.operation,
            table: context.table,
            userId: context.userId,
            requestId: context.requestId,
            prismaCode: code,
            meta: error.meta,
        });
        switch (code) {
            case PrismaErrorCode.UNIQUE_CONSTRAINT_FAILED:
                return this.handleUniqueConstraintError(error, context);
            case PrismaErrorCode.FOREIGN_KEY_CONSTRAINT_FAILED:
                return this.handleForeignKeyConstraintError(error, context);
            case PrismaErrorCode.REQUIRED_RELATION_VIOLATION:
                return this.handleRequiredRelationError(error, context);
            case PrismaErrorCode.REQUIRED_FIELD_MISSING:
                return this.handleRequiredFieldError(error, context);
            case PrismaErrorCode.RECORD_NOT_FOUND:
                return this.handleRecordNotFoundError(error, context);
            case PrismaErrorCode.TRANSACTION_CONFLICT:
                return this.handleTransactionConflictError(error, context);
            default:
                return this.handleGenericPrismaError(error, context);
        }
    }
    /**
     * Handle unique constraint violations (P2002)
     * Occurs when trying to create/update with duplicate unique field
     */
    handleUniqueConstraintError(error, context) {
        var _a;
        const target = ((_a = error.meta) === null || _a === void 0 ? void 0 : _a.target) || [];
        const conflictingFields = target.join(', ');
        this.logger.warn('Unique constraint violation', {
            operation: context.operation,
            table: context.table,
            conflictingFields,
            requestId: context.requestId,
        });
        return {
            statusCode: 409,
            errorCode: 'DUPLICATE_ENTRY',
            message: `A record with the same ${conflictingFields} already exists`,
            details: {
                conflictingFields,
                table: context.table,
                ...context.details,
            },
            timestamp: new Date().toISOString(),
            requestId: context.requestId,
        };
    }
    /**
     * Handle foreign key constraint violations (P2003)
     * Occurs when referencing non-existent parent record
     */
    handleForeignKeyConstraintError(error, context) {
        var _a, _b;
        const relationName = ((_a = error.meta) === null || _a === void 0 ? void 0 : _a.relation_name) || 'unknown';
        const fieldName = ((_b = error.meta) === null || _b === void 0 ? void 0 : _b.field_name) || 'unknown';
        this.logger.warn('Foreign key constraint violation', {
            operation: context.operation,
            table: context.table,
            relationName,
            fieldName,
            requestId: context.requestId,
        });
        return {
            statusCode: 409,
            errorCode: 'REFERENTIAL_INTEGRITY_ERROR',
            message: `Cannot perform operation: referenced record does not exist (${relationName})`,
            details: {
                relationName,
                fieldName,
                table: context.table,
                suggestion: `Ensure the referenced record exists before performing this operation`,
                ...context.details,
            },
            timestamp: new Date().toISOString(),
            requestId: context.requestId,
        };
    }
    /**
     * Handle required relation violations (P2014)
     * Occurs when trying to delete parent with dependent children
     */
    handleRequiredRelationError(error, context) {
        var _a, _b;
        const relationName = ((_a = error.meta) === null || _a === void 0 ? void 0 : _a.relation_name) || 'unknown';
        const modelName = ((_b = error.meta) === null || _b === void 0 ? void 0 : _b.model_name) || 'unknown';
        this.logger.warn('Required relation violation', {
            operation: context.operation,
            table: context.table,
            relationName,
            modelName,
            requestId: context.requestId,
        });
        return {
            statusCode: 409,
            errorCode: 'REFERENTIAL_INTEGRITY_ERROR',
            message: `Cannot delete record: dependent ${modelName} records exist`,
            details: {
                relationName,
                modelName,
                table: context.table,
                suggestion: `Delete dependent records first or use cascade delete if available`,
                ...context.details,
            },
            timestamp: new Date().toISOString(),
            requestId: context.requestId,
        };
    }
    /**
     * Handle required field missing (P2011)
     * Occurs when required field is not provided
     */
    handleRequiredFieldError(error, context) {
        var _a;
        const fieldName = ((_a = error.meta) === null || _a === void 0 ? void 0 : _a.field_name) || 'unknown';
        this.logger.warn('Required field missing', {
            operation: context.operation,
            table: context.table,
            fieldName,
            requestId: context.requestId,
        });
        return {
            statusCode: 400,
            errorCode: 'VALIDATION_ERROR',
            message: `Required field is missing: ${fieldName}`,
            details: {
                fieldName,
                table: context.table,
                ...context.details,
            },
            timestamp: new Date().toISOString(),
            requestId: context.requestId,
        };
    }
    /**
     * Handle record not found (P2025)
     * Occurs when trying to access non-existent record
     */
    handleRecordNotFoundError(error, context) {
        this.logger.warn('Record not found', {
            operation: context.operation,
            table: context.table,
            requestId: context.requestId,
        });
        return {
            statusCode: 404,
            errorCode: 'NOT_FOUND',
            message: `Record not found in ${context.table || 'database'}`,
            details: {
                table: context.table,
                ...context.details,
            },
            timestamp: new Date().toISOString(),
            requestId: context.requestId,
        };
    }
    /**
     * Handle transaction conflicts (P2034)
     * Occurs when transaction conflicts with concurrent operations
     */
    handleTransactionConflictError(error, context) {
        this.logger.warn('Transaction conflict', {
            operation: context.operation,
            table: context.table,
            requestId: context.requestId,
        });
        return {
            statusCode: 409,
            errorCode: 'CONFLICT',
            message: 'Transaction conflict: concurrent modification detected',
            details: {
                table: context.table,
                suggestion: 'Retry the operation',
                ...context.details,
            },
            timestamp: new Date().toISOString(),
            requestId: context.requestId,
        };
    }
    /**
     * Handle generic Prisma errors
     */
    handleGenericPrismaError(error, context) {
        this.logger.error('Generic Prisma error', {
            operation: context.operation,
            table: context.table,
            requestId: context.requestId,
            code: error.code,
            message: error.message,
        });
        return {
            statusCode: 500,
            errorCode: 'DATABASE_ERROR',
            message: 'A database error occurred',
            details: {
                code: error.code,
                table: context.table,
                ...context.details,
            },
            timestamp: new Date().toISOString(),
            requestId: context.requestId,
        };
    }
    /**
     * Handle Prisma validation errors
     */
    handleValidationError(error, context) {
        this.logger.error('Prisma validation error', {
            operation: context.operation,
            table: context.table,
            requestId: context.requestId,
            message: error.message,
        });
        return {
            statusCode: 400,
            errorCode: 'VALIDATION_ERROR',
            message: 'Invalid query or data format',
            details: {
                table: context.table,
                ...context.details,
            },
            timestamp: new Date().toISOString(),
            requestId: context.requestId,
        };
    }
    /**
     * Handle Prisma runtime panics
     */
    handleRustPanicError(error, context) {
        this.logger.error('Prisma runtime panic', {
            operation: context.operation,
            table: context.table,
            requestId: context.requestId,
            message: error.message,
        });
        return {
            statusCode: 500,
            errorCode: 'INTERNAL_SERVER_ERROR',
            message: 'A critical database error occurred',
            details: {
                table: context.table,
                ...context.details,
            },
            timestamp: new Date().toISOString(),
            requestId: context.requestId,
        };
    }
    /**
     * Handle generic database errors (non-Prisma)
     */
    handleGenericDatabaseError(error, context) {
        var _a;
        const errorMessage = error instanceof Error ? error.message : String(error);
        this.logger.error('Generic database error', {
            operation: context.operation,
            table: context.table,
            requestId: context.requestId,
            errorMessage,
            errorType: (_a = error === null || error === void 0 ? void 0 : error.constructor) === null || _a === void 0 ? void 0 : _a.name,
        });
        return {
            statusCode: 500,
            errorCode: 'DATABASE_ERROR',
            message: 'A database error occurred',
            details: {
                table: context.table,
                ...context.details,
            },
            timestamp: new Date().toISOString(),
            requestId: context.requestId,
        };
    }
    /**
     * Handle connection errors
     */
    handleConnectionError(error, context) {
        var _a;
        const errorMessage = error instanceof Error ? error.message : String(error);
        this.logger.error('Database connection error', {
            operation: context.operation,
            requestId: context.requestId,
            errorMessage,
            errorType: (error === null || error === void 0 ? void 0 : error.code) || ((_a = error === null || error === void 0 ? void 0 : error.constructor) === null || _a === void 0 ? void 0 : _a.name),
        });
        // Determine if it's a timeout or connection refused
        const isTimeout = errorMessage.includes('timeout') || errorMessage.includes('ETIMEDOUT');
        const isConnectionRefused = errorMessage.includes('ECONNREFUSED') || errorMessage.includes('connection refused');
        const isSSLError = errorMessage.includes('SSL') || errorMessage.includes('certificate');
        let message = 'Database connection failed';
        let details = { ...context.details };
        if (isTimeout) {
            message = 'Database connection timeout';
            details.suggestion = 'The database is not responding. Please try again later.';
        }
        else if (isConnectionRefused) {
            message = 'Database connection refused';
            details.suggestion = 'The database server is not available. Please check the connection configuration.';
        }
        else if (isSSLError) {
            message = 'Database SSL/TLS connection error';
            details.suggestion = 'SSL certificate validation failed. Check your SSL configuration.';
        }
        return {
            statusCode: 503,
            errorCode: 'SERVICE_UNAVAILABLE',
            message,
            details,
            timestamp: new Date().toISOString(),
            requestId: context.requestId,
        };
    }
    /**
     * Check if error is retryable
     */
    isRetryable(error) {
        // Check for Prisma error code (works for both real and mock errors)
        if ((error === null || error === void 0 ? void 0 : error.code) === PrismaErrorCode.TRANSACTION_CONFLICT) {
            return true;
        }
        if (error instanceof library_1.PrismaClientKnownRequestError) {
            // Transaction conflicts can be retried
            if (error.code === PrismaErrorCode.TRANSACTION_CONFLICT) {
                return true;
            }
        }
        // Connection errors are retryable
        const errorMessage = error instanceof Error ? error.message : String(error);
        if (errorMessage.includes('timeout') ||
            errorMessage.includes('ETIMEDOUT') ||
            errorMessage.includes('ECONNREFUSED') ||
            errorMessage.includes('ENOTFOUND')) {
            return true;
        }
        return false;
    }
    /**
     * Get retry delay in milliseconds with exponential backoff
     */
    getRetryDelay(attemptNumber) {
        // Exponential backoff: 100ms, 200ms, 400ms, 800ms, 1600ms (max 5 seconds)
        const delay = Math.min(100 * Math.pow(2, attemptNumber - 1), 5000);
        // Add jitter to prevent thundering herd (max 10% of delay)
        const jitter = Math.random() * 0.1 * delay;
        return Math.floor(delay + jitter);
    }
}
exports.PrismaErrorHandler = PrismaErrorHandler;
/**
 * Factory function to create Prisma error handler
 */
const createPrismaErrorHandler = (logger) => {
    return new PrismaErrorHandler(logger);
};
exports.createPrismaErrorHandler = createPrismaErrorHandler;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoicHJpc21hLWVycm9yLWhhbmRsZXIuanMiLCJzb3VyY2VSb290IjoiIiwic291cmNlcyI6WyJwcmlzbWEtZXJyb3ItaGFuZGxlci50cyJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiO0FBQUE7Ozs7OztHQU1HOzs7QUFHSCw0REFBd0k7QUFFeEksSUFBWSxlQVVYO0FBVkQsV0FBWSxlQUFlO0lBQ3pCLDhCQUE4QjtJQUM5QixxREFBa0MsQ0FBQTtJQUNsQywwREFBdUMsQ0FBQTtJQUN2Qyx3REFBcUMsQ0FBQTtJQUNyQyxtREFBZ0MsQ0FBQTtJQUNoQyw2Q0FBMEIsQ0FBQTtJQUMxQiw2Q0FBMEIsQ0FBQTtJQUMxQiwwQ0FBdUIsQ0FBQTtJQUN2QixpREFBOEIsQ0FBQTtBQUNoQyxDQUFDLEVBVlcsZUFBZSwrQkFBZixlQUFlLFFBVTFCO0FBbUJELE1BQWEsa0JBQWtCO0lBRzdCLFlBQVksTUFBYztRQUN4QixJQUFJLENBQUMsTUFBTSxHQUFHLE1BQU0sQ0FBQztJQUN2QixDQUFDO0lBRUQ7O09BRUc7SUFDSSxpQkFBaUIsQ0FDdEIsS0FBVSxFQUNWLE9BQTJCO1FBRTNCLG9FQUFvRTtRQUNwRSxJQUFJLENBQUEsS0FBSyxhQUFMLEtBQUssdUJBQUwsS0FBSyxDQUFFLElBQUksS0FBSSxPQUFPLEtBQUssQ0FBQyxJQUFJLEtBQUssUUFBUSxJQUFJLEtBQUssQ0FBQyxJQUFJLENBQUMsVUFBVSxDQUFDLEdBQUcsQ0FBQyxFQUFFLENBQUM7WUFDaEYsT0FBTyxJQUFJLENBQUMsdUJBQXVCLENBQUMsS0FBSyxFQUFFLE9BQU8sQ0FBQyxDQUFDO1FBQ3RELENBQUM7UUFFRCxxQ0FBcUM7UUFDckMsSUFBSSxLQUFLLFlBQVksdUNBQTZCLEVBQUUsQ0FBQztZQUNuRCxPQUFPLElBQUksQ0FBQyx1QkFBdUIsQ0FBQyxLQUFLLEVBQUUsT0FBTyxDQUFDLENBQUM7UUFDdEQsQ0FBQztRQUVELGtDQUFrQztRQUNsQyxJQUFJLEtBQUssWUFBWSxxQ0FBMkIsRUFBRSxDQUFDO1lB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LDJEQUEyRDtRQUMzRCxNQUFNLE1BQU0sR0FBRyxJQUFJLENBQUMsTUFBTSxFQUFFLEdBQUcsR0FBRyxHQUFHLEtBQUssQ0FBQztRQUMzQyxPQUFPLElBQUksQ0FBQyxLQUFLLENBQUMsS0FBSyxHQUFHLE1BQU0sQ0FBQyxDQUFDO0lBQ3BDLENBQUM7Q0FDRjtBQWxkRCxnREFrZEM7QUFFRDs7R0FFRztBQUNJLE1BQU0sd0JBQXdCLEdBQUcsQ0FBQyxNQUFjLEVBQXNCLEVBQUU7SUFDN0UsT0FBTyxJQUFJLGtCQUFrQixDQUFDLE1BQU0sQ0FBQyxDQUFDO0FBQ3hDLENBQUMsQ0FBQztBQUZXLFFBQUEsd0JBQXdCLDRCQUVuQyIsInNvdXJjZXNDb250ZW50IjpbIi8qKlxuICogUHJpc21hLVNwZWNpZmljIEVycm9yIEhhbmRsZXJcbiAqIFxuICogSGFuZGxlcyBQcmlzbWEgYW5kIGRhdGFiYXNlLXNwZWNpZmljIGVycm9ycyB3aXRoIGFwcHJvcHJpYXRlIEhUVFAgc3RhdHVzIGNvZGVzLFxuICogZXJyb3IgbWVzc2FnZXMsIGFuZCBsb2dnaW5nIGNvbnRleHQuIFByb3ZpZGVzIHJlc2lsaWVuY2UgcGF0dGVybnMgZm9yIGNvbm5lY3Rpb25cbiAqIGVycm9ycywgY29uc3RyYWludCB2aW9sYXRpb25zLCBhbmQgZGF0YSBpbnRlZ3JpdHkgaXNzdWVzLlxuICovXG5cbmltcG9ydCB7IExvZ2dlciB9IGZyb20gJy4uL3NoYXJlZC9sb2dnZXInO1xuaW1wb3J0IHsgUHJpc21hQ2xpZW50S25vd25SZXF1ZXN0RXJyb3IsIFByaXNtYUNsaWVudFZhbGlkYXRpb25FcnJvciwgUHJpc21hQ2xpZW50UnVzdFBhbmljRXJyb3IgfSBmcm9tICdAcHJpc21hL2NsaWVudC9ydW50aW1lL2xpYnJhcnknO1xuXG5leHBvcnQgZW51bSBQcmlzbWFFcnJvckNvZGUge1xuICAvLyBQcmlzbWEtc3BlY2lmaWMgZXJyb3IgY29kZXNcbiAgVU5JUVVFX0NPTlNUUkFJTlRfRkFJTEVEID0gJ1AyMDAyJyxcbiAgRk9SRUlHTl9LRVlfQ09OU1RSQUlOVF9GQUlMRUQgPSAnUDIwMDMnLFxuICBSRVFVSVJFRF9SRUxBVElPTl9WSU9MQVRJT04gPSAnUDIwMTQnLFxuICBSRVFVSVJFRF9GSUVMRF9NSVNTSU5HID0gJ1AyMDExJyxcbiAgUkVDT1JEX05PVF9GT1VORCA9ICdQMjAyNScsXG4gIE9QRVJBVElPTl9GQUlMRUQgPSAnUDIwMjYnLFxuICBJTlZBTElEX1FVRVJZID0gJ1AyMDMwJyxcbiAgVFJBTlNBQ1RJT05fQ09ORkxJQ1QgPSAnUDIwMzQnLFxufVxuXG5leHBvcnQgaW50ZXJmYWNlIFByaXNtYUVycm9yQ29udGV4dCB7XG4gIG9wZXJhdGlvbjogc3RyaW5nO1xuICB0YWJsZT86IHN0cmluZztcbiAgdXNlcklkPzogc3RyaW5nO1xuICByZXF1ZXN0SWQ/OiBzdHJpbmc7XG4gIGRldGFpbHM/OiBSZWNvcmQ8c3RyaW5nLCBhbnk+O1xufVxuXG5leHBvcnQgaW50ZXJmYWNlIEVycm9yUmVzcG9uc2Uge1xuICBzdGF0dXNDb2RlOiBudW1iZXI7XG4gIGVycm9yQ29kZTogc3RyaW5nO1xuICBtZXNzYWdlOiBzdHJpbmc7XG4gIGRldGFpbHM/OiBSZWNvcmQ8c3RyaW5nLCBhbnk+O1xuICB0aW1lc3RhbXA6IHN0cmluZztcbiAgcmVxdWVzdElkPzogc3RyaW5nO1xufVxuXG5leHBvcnQgY2xhc3MgUHJpc21hRXJyb3JIYW5kbGVyIHtcbiAgcHJpdmF0ZSBsb2dnZXI6IExvZ2dlcjtcblxuICBjb25zdHJ1Y3Rvcihsb2dnZXI6IExvZ2dlcikge1xuICAgIHRoaXMubG9nZ2VyID0gbG9nZ2VyO1xuICB9XG5cbiAgLyoqXG4gICAqIEhhbmRsZSBQcmlzbWEtc3BlY2lmaWMgZXJyb3JzIGFuZCByZXR1cm4gYXBwcm9wcmlhdGUgSFRUUCByZXNwb25zZVxuICAgKi9cbiAgcHVibGljIGhhbmRsZVByaXNtYUVycm9yKFxuICAgIGVycm9yOiBhbnksXG4gICAgY29udGV4dDogUHJpc21hRXJyb3JDb250ZXh0XG4gICk6IEVycm9yUmVzcG9uc2Uge1xuICAgIC8vIENoZWNrIGZvciBQcmlzbWEgZXJyb3IgY29kZSAod29ya3MgZm9yIGJvdGggcmVhbCBhbmQgbW9jayBlcnJvcnMpXG4gICAgaWYgKGVycm9yPy5jb2RlICYmIHR5cGVvZiBlcnJvci5jb2RlID09PSAnc3RyaW5nJyAmJiBlcnJvci5jb2RlLnN0YXJ0c1dpdGgoJ1AnKSkge1xuICAgICAgcmV0dXJuIHRoaXMuaGFuZGxlS25vd25SZXF1ZXN0RXJyb3IoZXJyb3IsIGNvbnRleHQpO1xuICAgIH1cblxuICAgIC8vIEhhbmRsZSBrbm93biBQcmlzbWEgcmVxdWVzdCBlcnJvcnNcbiAgICBpZiAoZXJyb3IgaW5zdGFuY2VvZiBQcmlzbWFDbGllbnRLbm93blJlcXVlc3RFcnJvcikge1xuICAgICAgcmV0dXJuIHRoaXMuaGFuZGxlS25vd25SZXF1ZXN0RXJyb3IoZXJyb3IsIGNvbnRleHQpO1xuICAgIH1cblxuICAgIC8vIEhhbmRsZSBQcmlzbWEgdmFsaWRhdGlvbiBlcnJvcnNcbiAgICBpZiAoZXJyb3IgaW5zdGFuY2VvZiBQcmlzbWFDbGllbnRWYWxpZGF0aW9uRXJyb3IpIHtcbiAgICAgIHJldHVybiB0aGlzLmhhbmRsZVZhbGlkYXRpb25FcnJvcihlcnJvciwgY29udGV4dCk7XG4gICAgfVxuXG4gICAgLy8gSGFuZGxlIFByaXNtYSBydW50aW1lIHBhbmljc1xuICAgIGlmIChlcnJvciBpbnN0YW5jZW9mIFByaXNtYUNsaWVudFJ1c3RQYW5pY0Vycm9yKSB7XG4gICAgICByZXR1cm4gdGhpcy5oYW5kbGVSdXN0UGFuaWNFcnJvcihlcnJvciwgY29udGV4dCk7XG4gICAgfVxuXG4gICAgLy8gSGFuZGxlIGdlbmVyaWMgZGF0YWJhc2UgZXJyb3JzXG4gICAgcmV0dXJuIHRoaXMuaGFuZGxlR2VuZXJpY0RhdGFiYXNlRXJyb3IoZXJyb3IsIGNvbnRleHQpO1xuICB9XG5cbiAgLyoqXG4gICAqIEhhbmRsZSBrbm93biBQcmlzbWEgcmVxdWVzdCBlcnJvcnMgKFAyMDAwLVAyMDM0KVxuICAgKi9cbiAgcHJpdmF0ZSBoYW5kbGVLbm93blJlcXVlc3RFcnJvcihcbiAgICBlcnJvcjogUHJpc21hQ2xpZW50S25vd25SZXF1ZXN0RXJyb3IsXG4gICAgY29udGV4dDogUHJpc21hRXJyb3JDb250ZXh0XG4gICk6IEVycm9yUmVzcG9uc2Uge1xuICAgIGNvbnN0IGNvZGUgPSBlcnJvci5jb2RlIGFzIFByaXNtYUVycm9yQ29kZTtcblxuICAgIHRoaXMubG9nZ2VyLmVycm9yKGBQcmlzbWEgZXJyb3I6ICR7Y29kZX1gLCB7XG4gICAgICBvcGVyYXRpb246IGNvbnRleHQub3BlcmF0aW9uLFxuICAgICAgdGFibGU6IGNvbnRleHQudGFibGUsXG4gICAgICB1c2VySWQ6IGNvbnRleHQudXNlcklkLFxuICAgICAgcmVxdWVzdElkOiBjb250ZXh0LnJlcXVlc3RJZCxcbiAgICAgIHByaXNtYUNvZGU6IGNvZGUsXG4gICAgICBtZXRhOiBlcnJvci5tZXRhLFxuICAgIH0pO1xuXG4gICAgc3dpdGNoIChjb2RlKSB7XG4gICAgICBjYXNlIFByaXNtYUVycm9yQ29kZS5VTklRVUVfQ09OU1RSQUlOVF9GQUlMRUQ6XG4gICAgICAgIHJldHVybiB0aGlzLmhhbmRsZVVuaXF1ZUNvbnN0cmFpbnRFcnJvcihlcnJvciwgY29udGV4dCk7XG5cbiAgICAgIGNhc2UgUHJpc21hRXJyb3JDb2RlLkZPUkVJR05fS0VZX0NPTlNUUkFJTlRfRkFJTEVEOlxuICAgICAgICByZXR1cm4gdGhpcy5oYW5kbGVGb3JlaWduS2V5Q29uc3RyYWludEVycm9yKGVycm9yLCBjb250ZXh0KTtcblxuICAgICAgY2FzZSBQcmlzbWFFcnJvckNvZGUuUkVRVUlSRURfUkVMQVRJT05fVklPTEFUSU9OOlxuICAgICAgICByZXR1cm4gdGhpcy5oYW5kbGVSZXF1aXJlZFJlbGF0aW9uRXJyb3IoZXJyb3IsIGNvbnRleHQpO1xuXG4gICAgICBjYXNlIFByaXNtYUVycm9yQ29kZS5SRVFVSVJFRF9GSUVMRF9NSVNTSU5HOlxuICAgICAgICByZXR1cm4gdGhpcy5oYW5kbGVSZXF1aXJlZEZpZWxkRXJyb3IoZXJyb3IsIGNvbnRleHQpO1xuXG4gICAgICBjYXNlIFByaXNtYUVycm9yQ29kZS5SRUNPUkRfTk9UX0ZPVU5EOlxuICAgICAgICByZXR1cm4gdGhpcy5oYW5kbGVSZWNvcmROb3RGb3VuZEVycm9yKGVycm9yLCBjb250ZXh0KTtcblxuICAgICAgY2FzZSBQcmlzbWFFcnJvckNvZGUuVFJBTlNBQ1RJT05fQ09ORkxJQ1Q6XG4gICAgICAgIHJldHVybiB0aGlzLmhhbmRsZVRyYW5zYWN0aW9uQ29uZmxpY3RFcnJvcihlcnJvciwgY29udGV4dCk7XG5cbiAgICAgIGRlZmF1bHQ6XG4gICAgICAgIHJldHVybiB0aGlzLmhhbmRsZUdlbmVyaWNQcmlzbWFFcnJvcihlcnJvciwgY29udGV4dCk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEhhbmRsZSB1bmlxdWUgY29uc3RyYWludCB2aW9sYXRpb25zIChQMjAwMilcbiAgICogT2NjdXJzIHdoZW4gdHJ5aW5nIHRvIGNyZWF0ZS91cGRhdGUgd2l0aCBkdXBsaWNhdGUgdW5pcXVlIGZpZWxkXG4gICAqL1xuICBwcml2YXRlIGhhbmRsZVVuaXF1ZUNvbnN0cmFpbnRFcnJvcihcbiAgICBlcnJvcjogUHJpc21hQ2xpZW50S25vd25SZXF1ZXN0RXJyb3IsXG4gICAgY29udGV4dDogUHJpc21hRXJyb3JDb250ZXh0XG4gICk6IEVycm9yUmVzcG9uc2Uge1xuICAgIGNvbnN0IHRhcmdldCA9IChlcnJvci5tZXRhPy50YXJnZXQgYXMgc3RyaW5nW10pIHx8IFtdO1xuICAgIGNvbnN0IGNvbmZsaWN0aW5nRmllbGRzID0gdGFyZ2V0LmpvaW4oJywgJyk7XG5cbiAgICB0aGlzLmxvZ2dlci53YXJuKCdVbmlxdWUgY29uc3RyYWludCB2aW9sYXRpb24nLCB7XG4gICAgICBvcGVyYXRpb246IGNvbnRleHQub3BlcmF0aW9uLFxuICAgICAgdGFibGU6IGNvbnRleHQudGFibGUsXG4gICAgICBjb25mbGljdGluZ0ZpZWxkcyxcbiAgICAgIHJlcXVlc3RJZDogY29udGV4dC5yZXF1ZXN0SWQsXG4gICAgfSk7XG5cbiAgICByZXR1cm4ge1xuICAgICAgc3RhdHVzQ29kZTogNDA5LFxuICAgICAgZXJyb3JDb2RlOiAnRFVQTElDQVRFX0VOVFJZJyxcbiAgICAgIG1lc3NhZ2U6IGBBIHJlY29yZCB3aXRoIHRoZSBzYW1lICR7Y29uZmxpY3RpbmdGaWVsZHN9IGFscmVhZHkgZXhpc3RzYCxcbiAgICAgIGRldGFpbHM6IHtcbiAgICAgICAgY29uZmxpY3RpbmdGaWVsZHMsXG4gICAgICAgIHRhYmxlOiBjb250ZXh0LnRhYmxlLFxuICAgICAgICAuLi5jb250ZXh0LmRldGFpbHMsXG4gICAgICB9LFxuICAgICAgdGltZXN0YW1wOiBuZXcgRGF0ZSgpLnRvSVNPU3RyaW5nKCksXG4gICAgICByZXF1ZXN0SWQ6IGNvbnRleHQucmVxdWVzdElkLFxuICAgIH07XG4gIH1cblxuICAvKipcbiAgICogSGFuZGxlIGZvcmVpZ24ga2V5IGNvbnN0cmFpbnQgdmlvbGF0aW9ucyAoUDIwMDMpXG4gICAqIE9jY3VycyB3aGVuIHJlZmVyZW5jaW5nIG5vbi1leGlzdGVudCBwYXJlbnQgcmVjb3JkXG4gICAqL1xuICBwcml2YXRlIGhhbmRsZUZvcmVpZ25LZXlDb25zdHJhaW50RXJyb3IoXG4gICAgZXJyb3I6IFByaXNtYUNsaWVudEtub3duUmVxdWVzdEVycm9yLFxuICAgIGNvbnRleHQ6IFByaXNtYUVycm9yQ29udGV4dFxuICApOiBFcnJvclJlc3BvbnNlIHtcbiAgICBjb25zdCByZWxhdGlvbk5hbWUgPSAoZXJyb3IubWV0YT8ucmVsYXRpb25fbmFtZSBhcyBzdHJpbmcpIHx8ICd1bmtub3duJztcbiAgICBjb25zdCBmaWVsZE5hbWUgPSAoZXJyb3IubWV0YT8uZmllbGRfbmFtZSBhcyBzdHJpbmcpIHx8ICd1bmtub3duJztcblxuICAgIHRoaXMubG9nZ2VyLndhcm4oJ0ZvcmVpZ24ga2V5IGNvbnN0cmFpbnQgdmlvbGF0aW9uJywge1xuICAgICAgb3BlcmF0aW9uOiBjb250ZXh0Lm9wZXJhdGlvbixcbiAgICAgIHRhYmxlOiBjb250ZXh0LnRhYmxlLFxuICAgICAgcmVsYXRpb25OYW1lLFxuICAgICAgZmllbGROYW1lLFxuICAgICAgcmVxdWVzdElkOiBjb250ZXh0LnJlcXVlc3RJZCxcbiAgICB9KTtcblxuICAgIHJldHVybiB7XG4gICAgICBzdGF0dXNDb2RlOiA0MDksXG4gICAgICBlcnJvckNvZGU6ICdSRUZFUkVOVElBTF9JTlRFR1JJVFlfRVJST1InLFxuICAgICAgbWVzc2FnZTogYENhbm5vdCBwZXJmb3JtIG9wZXJhdGlvbjogcmVmZXJlbmNlZCByZWNvcmQgZG9lcyBub3QgZXhpc3QgKCR7cmVsYXRpb25OYW1lfSlgLFxuICAgICAgZGV0YWlsczoge1xuICAgICAgICByZWxhdGlvbk5hbWUsXG4gICAgICAgIGZpZWxkTmFtZSxcbiAgICAgICAgdGFibGU6IGNvbnRleHQudGFibGUsXG4gICAgICAgIHN1Z2dlc3Rpb246IGBFbnN1cmUgdGhlIHJlZmVyZW5jZWQgcmVjb3JkIGV4aXN0cyBiZWZvcmUgcGVyZm9ybWluZyB0aGlzIG9wZXJhdGlvbmAsXG4gICAgICAgIC4uLmNvbnRleHQuZGV0YWlscyxcbiAgICAgIH0sXG4gICAgICB0aW1lc3RhbXA6IG5ldyBEYXRlKCkudG9JU09TdHJpbmcoKSxcbiAgICAgIHJlcXVlc3RJZDogY29udGV4dC5yZXF1ZXN0SWQsXG4gICAgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBIYW5kbGUgcmVxdWlyZWQgcmVsYXRpb24gdmlvbGF0aW9ucyAoUDIwMTQpXG4gICAqIE9jY3VycyB3aGVuIHRyeWluZyB0byBkZWxldGUgcGFyZW50IHdpdGggZGVwZW5kZW50IGNoaWxkcmVuXG4gICAqL1xuICBwcml2YXRlIGhhbmRsZVJlcXVpcmVkUmVsYXRpb25FcnJvcihcbiAgICBlcnJvcjogUHJpc21hQ2xpZW50S25vd25SZXF1ZXN0RXJyb3IsXG4gICAgY29udGV4dDogUHJpc21hRXJyb3JDb250ZXh0XG4gICk6IEVycm9yUmVzcG9uc2Uge1xuICAgIGNvbnN0IHJlbGF0aW9uTmFtZSA9IChlcnJvci5tZXRhPy5yZWxhdGlvbl9uYW1lIGFzIHN0cmluZykgfHwgJ3Vua25vd24nO1xuICAgIGNvbnN0IG1vZGVsTmFtZSA9IChlcnJvci5tZXRhPy5tb2RlbF9uYW1lIGFzIHN0cmluZykgfHwgJ3Vua25vd24nO1xuXG4gICAgdGhpcy5sb2dnZXIud2FybignUmVxdWlyZWQgcmVsYXRpb24gdmlvbGF0aW9uJywge1xuICAgICAgb3BlcmF0aW9uOiBjb250ZXh0Lm9wZXJhdGlvbixcbiAgICAgIHRhYmxlOiBjb250ZXh0LnRhYmxlLFxuICAgICAgcmVsYXRpb25OYW1lLFxuICAgICAgbW9kZWxOYW1lLFxuICAgICAgcmVxdWVzdElkOiBjb250ZXh0LnJlcXVlc3RJZCxcbiAgICB9KTtcblxuICAgIHJldHVybiB7XG4gICAgICBzdGF0dXNDb2RlOiA0MDksXG4gICAgICBlcnJvckNvZGU6ICdSRUZFUkVOVElBTF9JTlRFR1JJVFlfRVJST1InLFxuICAgICAgbWVzc2FnZTogYENhbm5vdCBkZWxldGUgcmVjb3JkOiBkZXBlbmRlbnQgJHttb2RlbE5hbWV9IHJlY29yZHMgZXhpc3RgLFxuICAgICAgZGV0YWlsczoge1xuICAgICAgICByZWxhdGlvbk5hbWUsXG4gICAgICAgIG1vZGVsTmFtZSxcbiAgICAgICAgdGFibGU6IGNvbnRleHQudGFibGUsXG4gICAgICAgIHN1Z2dlc3Rpb246IGBEZWxldGUgZGVwZW5kZW50IHJlY29yZHMgZmlyc3Qgb3IgdXNlIGNhc2NhZGUgZGVsZXRlIGlmIGF2YWlsYWJsZWAsXG4gICAgICAgIC4uLmNvbnRleHQuZGV0YWlscyxcbiAgICAgIH0sXG4gICAgICB0aW1lc3RhbXA6IG5ldyBEYXRlKCkudG9JU09TdHJpbmcoKSxcbiAgICAgIHJlcXVlc3RJZDogY29udGV4dC5yZXF1ZXN0SWQsXG4gICAgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBIYW5kbGUgcmVxdWlyZWQgZmllbGQgbWlzc2luZyAoUDIwMTEpXG4gICAqIE9jY3VycyB3aGVuIHJlcXVpcmVkIGZpZWxkIGlzIG5vdCBwcm92aWRlZFxuICAgKi9cbiAgcHJpdmF0ZSBoYW5kbGVSZXF1aXJlZEZpZWxkRXJyb3IoXG4gICAgZXJyb3I6IFByaXNtYUNsaWVudEtub3duUmVxdWVzdEVycm9yLFxuICAgIGNvbnRleHQ6IFByaXNtYUVycm9yQ29udGV4dFxuICApOiBFcnJvclJlc3BvbnNlIHtcbiAgICBjb25zdCBmaWVsZE5hbWUgPSAoZXJyb3IubWV0YT8uZmllbGRfbmFtZSBhcyBzdHJpbmcpIHx8ICd1bmtub3duJztcblxuICAgIHRoaXMubG9nZ2VyLndhcm4oJ1JlcXVpcmVkIGZpZWxkIG1pc3NpbmcnLCB7XG4gICAgICBvcGVyYXRpb246IGNvbnRleHQub3BlcmF0aW9uLFxuICAgICAgdGFibGU6IGNvbnRleHQudGFibGUsXG4gICAgICBmaWVsZE5hbWUsXG4gICAgICByZXF1ZXN0SWQ6IGNvbnRleHQucmVxdWVzdElkLFxuICAgIH0pO1xuXG4gICAgcmV0dXJuIHtcbiAgICAgIHN0YXR1c0NvZGU6IDQwMCxcbiAgICAgIGVycm9yQ29kZTogJ1ZBTElEQVRJT05fRVJST1InLFxuICAgICAgbWVzc2FnZTogYFJlcXVpcmVkIGZpZWxkIGlzIG1pc3Npbmc6ICR7ZmllbGROYW1lfWAsXG4gICAgICBkZXRhaWxzOiB7XG4gICAgICAgIGZpZWxkTmFtZSxcbiAgICAgICAgdGFibGU6IGNvbnRleHQudGFibGUsXG4gICAgICAgIC4uLmNvbnRleHQuZGV0YWlscyxcbiAgICAgIH0sXG4gICAgICB0aW1lc3RhbXA6IG5ldyBEYXRlKCkudG9JU09TdHJpbmcoKSxcbiAgICAgIHJlcXVlc3RJZDogY29udGV4dC5yZXF1ZXN0SWQsXG4gICAgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBIYW5kbGUgcmVjb3JkIG5vdCBmb3VuZCAoUDIwMjUpXG4gICAqIE9jY3VycyB3aGVuIHRyeWluZyB0byBhY2Nlc3Mgbm9uLWV4aXN0ZW50IHJlY29yZFxuICAgKi9cbiAgcHJpdmF0ZSBoYW5kbGVSZWNvcmROb3RGb3VuZEVycm9yKFxuICAgIGVycm9yOiBQcmlzbWFDbGllbnRLbm93blJlcXVlc3RFcnJvcixcbiAgICBjb250ZXh0OiBQcmlzbWFFcnJvckNvbnRleHRcbiAgKTogRXJyb3JSZXNwb25zZSB7XG4gICAgdGhpcy5sb2dnZXIud2FybignUmVjb3JkIG5vdCBmb3VuZCcsIHtcbiAgICAgIG9wZXJhdGlvbjogY29udGV4dC5vcGVyYXRpb24sXG4gICAgICB0YWJsZTogY29udGV4dC50YWJsZSxcbiAgICAgIHJlcXVlc3RJZDogY29udGV4dC5yZXF1ZXN0SWQsXG4gICAgfSk7XG5cbiAgICByZXR1cm4ge1xuICAgICAgc3RhdHVzQ29kZTogNDA0LFxuICAgICAgZXJyb3JDb2RlOiAnTk9UX0ZPVU5EJyxcbiAgICAgIG1lc3NhZ2U6IGBSZWNvcmQgbm90IGZvdW5kIGluICR7Y29udGV4dC50YWJsZSB8fCAnZGF0YWJhc2UnfWAsXG4gICAgICBkZXRhaWxzOiB7XG4gICAgICAgIHRhYmxlOiBjb250ZXh0LnRhYmxlLFxuICAgICAgICAuLi5jb250ZXh0LmRldGFpbHMsXG4gICAgICB9LFxuICAgICAgdGltZXN0YW1wOiBuZXcgRGF0ZSgpLnRvSVNPU3RyaW5nKCksXG4gICAgICByZXF1ZXN0SWQ6IGNvbnRleHQucmVxdWVzdElkLFxuICAgIH07XG4gIH1cblxuICAvKipcbiAgICogSGFuZGxlIHRyYW5zYWN0aW9uIGNvbmZsaWN0cyAoUDIwMzQpXG4gICAqIE9jY3VycyB3aGVuIHRyYW5zYWN0aW9uIGNvbmZsaWN0cyB3aXRoIGNvbmN1cnJlbnQgb3BlcmF0aW9uc1xuICAgKi9cbiAgcHJpdmF0ZSBoYW5kbGVUcmFuc2FjdGlvbkNvbmZsaWN0RXJyb3IoXG4gICAgZXJyb3I6IFByaXNtYUNsaWVudEtub3duUmVxdWVzdEVycm9yLFxuICAgIGNvbnRleHQ6IFByaXNtYUVycm9yQ29udGV4dFxuICApOiBFcnJvclJlc3BvbnNlIHtcbiAgICB0aGlzLmxvZ2dlci53YXJuKCdUcmFuc2FjdGlvbiBjb25mbGljdCcsIHtcbiAgICAgIG9wZXJhdGlvbjogY29udGV4dC5vcGVyYXRpb24sXG4gICAgICB0YWJsZTogY29udGV4dC50YWJsZSxcbiAgICAgIHJlcXVlc3RJZDogY29udGV4dC5yZXF1ZXN0SWQsXG4gICAgfSk7XG5cbiAgICByZXR1cm4ge1xuICAgICAgc3RhdHVzQ29kZTogNDA5LFxuICAgICAgZXJyb3JDb2RlOiAnQ09ORkxJQ1QnLFxuICAgICAgbWVzc2FnZTogJ1RyYW5zYWN0aW9uIGNvbmZsaWN0OiBjb25jdXJyZW50IG1vZGlmaWNhdGlvbiBkZXRlY3RlZCcsXG4gICAgICBkZXRhaWxzOiB7XG4gICAgICAgIHRhYmxlOiBjb250ZXh0LnRhYmxlLFxuICAgICAgICBzdWdnZXN0aW9uOiAnUmV0cnkgdGhlIG9wZXJhdGlvbicsXG4gICAgICAgIC4uLmNvbnRleHQuZGV0YWlscyxcbiAgICAgIH0sXG4gICAgICB0aW1lc3RhbXA6IG5ldyBEYXRlKCkudG9JU09TdHJpbmcoKSxcbiAgICAgIHJlcXVlc3RJZDogY29udGV4dC5yZXF1ZXN0SWQsXG4gICAgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBIYW5kbGUgZ2VuZXJpYyBQcmlzbWEgZXJyb3JzXG4gICAqL1xuICBwcml2YXRlIGhhbmRsZUdlbmVyaWNQcmlzbWFFcnJvcihcbiAgICBlcnJvcjogUHJpc21hQ2xpZW50S25vd25SZXF1ZXN0RXJyb3IsXG4gICAgY29udGV4dDogUHJpc21hRXJyb3JDb250ZXh0XG4gICk6IEVycm9yUmVzcG9uc2Uge1xuICAgIHRoaXMubG9nZ2VyLmVycm9yKCdHZW5lcmljIFByaXNtYSBlcnJvcicsIHtcbiAgICAgIG9wZXJhdGlvbjogY29udGV4dC5vcGVyYXRpb24sXG4gICAgICB0YWJsZTogY29udGV4dC50YWJsZSxcbiAgICAgIHJlcXVlc3RJZDogY29udGV4dC5yZXF1ZXN0SWQsXG4gICAgICBjb2RlOiBlcnJvci5jb2RlLFxuICAgICAgbWVzc2FnZTogZXJyb3IubWVzc2FnZSxcbiAgICB9KTtcblxuICAgIHJldHVybiB7XG4gICAgICBzdGF0dXNDb2RlOiA1MDAsXG4gICAgICBlcnJvckNvZGU6ICdEQVRBQkFTRV9FUlJPUicsXG4gICAgICBtZXNzYWdlOiAnQSBkYXRhYmFzZSBlcnJvciBvY2N1cnJlZCcsXG4gICAgICBkZXRhaWxzOiB7XG4gICAgICAgIGNvZGU6IGVycm9yLmNvZGUsXG4gICAgICAgIHRhYmxlOiBjb250ZXh0LnRhYmxlLFxuICAgICAgICAuLi5jb250ZXh0LmRldGFpbHMsXG4gICAgICB9LFxuICAgICAgdGltZXN0YW1wOiBuZXcgRGF0ZSgpLnRvSVNPU3RyaW5nKCksXG4gICAgICByZXF1ZXN0SWQ6IGNvbnRleHQucmVxdWVzdElkLFxuICAgIH07XG4gIH1cblxuICAvKipcbiAgICogSGFuZGxlIFByaXNtYSB2YWxpZGF0aW9uIGVycm9yc1xuICAgKi9cbiAgcHJpdmF0ZSBoYW5kbGVWYWxpZGF0aW9uRXJyb3IoXG4gICAgZXJyb3I6IFByaXNtYUNsaWVudFZhbGlkYXRpb25FcnJvcixcbiAgICBjb250ZXh0OiBQcmlzbWFFcnJvckNvbnRleHRcbiAgKTogRXJyb3JSZXNwb25zZSB7XG4gICAgdGhpcy5sb2dnZXIuZXJyb3IoJ1ByaXNtYSB2YWxpZGF0aW9uIGVycm9yJywge1xuICAgICAgb3BlcmF0aW9uOiBjb250ZXh0Lm9wZXJhdGlvbixcbiAgICAgIHRhYmxlOiBjb250ZXh0LnRhYmxlLFxuICAgICAgcmVxdWVzdElkOiBjb250ZXh0LnJlcXVlc3RJZCxcbiAgICAgIG1lc3NhZ2U6IGVycm9yLm1lc3NhZ2UsXG4gICAgfSk7XG5cbiAgICByZXR1cm4ge1xuICAgICAgc3RhdHVzQ29kZTogNDAwLFxuICAgICAgZXJyb3JDb2RlOiAnVkFMSURBVElPTl9FUlJPUicsXG4gICAgICBtZXNzYWdlOiAnSW52YWxpZCBxdWVyeSBvciBkYXRhIGZvcm1hdCcsXG4gICAgICBkZXRhaWxzOiB7XG4gICAgICAgIHRhYmxlOiBjb250ZXh0LnRhYmxlLFxuICAgICAgICAuLi5jb250ZXh0LmRldGFpbHMsXG4gICAgICB9LFxuICAgICAgdGltZXN0YW1wOiBuZXcgRGF0ZSgpLnRvSVNPU3RyaW5nKCksXG4gICAgICByZXF1ZXN0SWQ6IGNvbnRleHQucmVxdWVzdElkLFxuICAgIH07XG4gIH1cblxuICAvKipcbiAgICogSGFuZGxlIFByaXNtYSBydW50aW1lIHBhbmljc1xuICAgKi9cbiAgcHJpdmF0ZSBoYW5kbGVSdXN0UGFuaWNFcnJvcihcbiAgICBlcnJvcjogUHJpc21hQ2xpZW50UnVzdFBhbmljRXJyb3IsXG4gICAgY29udGV4dDogUHJpc21hRXJyb3JDb250ZXh0XG4gICk6IEVycm9yUmVzcG9uc2Uge1xuICAgIHRoaXMubG9nZ2VyLmVycm9yKCdQcmlzbWEgcnVudGltZSBwYW5pYycsIHtcbiAgICAgIG9wZXJhdGlvbjogY29udGV4dC5vcGVyYXRpb24sXG4gICAgICB0YWJsZTogY29udGV4dC50YWJsZSxcbiAgICAgIHJlcXVlc3RJZDogY29udGV4dC5yZXF1ZXN0SWQsXG4gICAgICBtZXNzYWdlOiBlcnJvci5tZXNzYWdlLFxuICAgIH0pO1xuXG4gICAgcmV0dXJuIHtcbiAgICAgIHN0YXR1c0NvZGU6IDUwMCxcbiAgICAgIGVycm9yQ29kZTogJ0lOVEVSTkFMX1NFUlZFUl9FUlJPUicsXG4gICAgICBtZXNzYWdlOiAnQSBjcml0aWNhbCBkYXRhYmFzZSBlcnJvciBvY2N1cnJlZCcsXG4gICAgICBkZXRhaWxzOiB7XG4gICAgICAgIHRhYmxlOiBjb250ZXh0LnRhYmxlLFxuICAgICAgICAuLi5jb250ZXh0LmRldGFpbHMsXG4gICAgICB9LFxuICAgICAgdGltZXN0YW1wOiBuZXcgRGF0ZSgpLnRvSVNPU3RyaW5nKCksXG4gICAgICByZXF1ZXN0SWQ6IGNvbnRleHQucmVxdWVzdElkLFxuICAgIH07XG4gIH1cblxuICAvKipcbiAgICogSGFuZGxlIGdlbmVyaWMgZGF0YWJhc2UgZXJyb3JzIChub24tUHJpc21hKVxuICAgKi9cbiAgcHJpdmF0ZSBoYW5kbGVHZW5lcmljRGF0YWJhc2VFcnJvcihcbiAgICBlcnJvcjogYW55LFxuICAgIGNvbnRleHQ6IFByaXNtYUVycm9yQ29udGV4dFxuICApOiBFcnJvclJlc3BvbnNlIHtcbiAgICBjb25zdCBlcnJvck1lc3NhZ2UgPSBlcnJvciBpbnN0YW5jZW9mIEVycm9yID8gZXJyb3IubWVzc2FnZSA6IFN0cmluZyhlcnJvcik7XG5cbiAgICB0aGlzLmxvZ2dlci5lcnJvcignR2VuZXJpYyBkYXRhYmFzZSBlcnJvcicsIHtcbiAgICAgIG9wZXJhdGlvbjogY29udGV4dC5vcGVyYXRpb24sXG4gICAgICB0YWJsZTogY29udGV4dC50YWJsZSxcbiAgICAgIHJlcXVlc3RJZDogY29udGV4dC5yZXF1ZXN0SWQsXG4gICAgICBlcnJvck1lc3NhZ2UsXG4gICAgICBlcnJvclR5cGU6IGVycm9yPy5jb25zdHJ1Y3Rvcj8ubmFtZSxcbiAgICB9KTtcblxuICAgIHJldHVybiB7XG4gICAgICBzdGF0dXNDb2RlOiA1MDAsXG4gICAgICBlcnJvckNvZGU6ICdEQVRBQkFTRV9FUlJPUicsXG4gICAgICBtZXNzYWdlOiAnQSBkYXRhYmFzZSBlcnJvciBvY2N1cnJlZCcsXG4gICAgICBkZXRhaWxzOiB7XG4gICAgICAgIHRhYmxlOiBjb250ZXh0LnRhYmxlLFxuICAgICAgICAuLi5jb250ZXh0LmRldGFpbHMsXG4gICAgICB9LFxuICAgICAgdGltZXN0YW1wOiBuZXcgRGF0ZSgpLnRvSVNPU3RyaW5nKCksXG4gICAgICByZXF1ZXN0SWQ6IGNvbnRleHQucmVxdWVzdElkLFxuICAgIH07XG4gIH1cblxuICAvKipcbiAgICogSGFuZGxlIGNvbm5lY3Rpb24gZXJyb3JzXG4gICAqL1xuICBwdWJsaWMgaGFuZGxlQ29ubmVjdGlvbkVycm9yKFxuICAgIGVycm9yOiBhbnksXG4gICAgY29udGV4dDogUHJpc21hRXJyb3JDb250ZXh0XG4gICk6IEVycm9yUmVzcG9uc2Uge1xuICAgIGNvbnN0IGVycm9yTWVzc2FnZSA9IGVycm9yIGluc3RhbmNlb2YgRXJyb3IgPyBlcnJvci5tZXNzYWdlIDogU3RyaW5nKGVycm9yKTtcblxuICAgIHRoaXMubG9nZ2VyLmVycm9yKCdEYXRhYmFzZSBjb25uZWN0aW9uIGVycm9yJywge1xuICAgICAgb3BlcmF0aW9uOiBjb250ZXh0Lm9wZXJhdGlvbixcbiAgICAgIHJlcXVlc3RJZDogY29udGV4dC5yZXF1ZXN0SWQsXG4gICAgICBlcnJvck1lc3NhZ2UsXG4gICAgICBlcnJvclR5cGU6IGVycm9yPy5jb2RlIHx8IGVycm9yPy5jb25zdHJ1Y3Rvcj8ubmFtZSxcbiAgICB9KTtcblxuICAgIC8vIERldGVybWluZSBpZiBpdCdzIGEgdGltZW91dCBvciBjb25uZWN0aW9uIHJlZnVzZWRcbiAgICBjb25zdCBpc1RpbWVvdXQgPSBlcnJvck1lc3NhZ2UuaW5jbHVkZXMoJ3RpbWVvdXQnKSB8fCBlcnJvck1lc3NhZ2UuaW5jbHVkZXMoJ0VUSU1FRE9VVCcpO1xuICAgIGNvbnN0IGlzQ29ubmVjdGlvblJlZnVzZWQgPSBlcnJvck1lc3NhZ2UuaW5jbHVkZXMoJ0VDT05OUkVGVVNFRCcpIHx8IGVycm9yTWVzc2FnZS5pbmNsdWRlcygnY29ubmVjdGlvbiByZWZ1c2VkJyk7XG4gICAgY29uc3QgaXNTU0xFcnJvciA9IGVycm9yTWVzc2FnZS5pbmNsdWRlcygnU1NMJykgfHwgZXJyb3JNZXNzYWdlLmluY2x1ZGVzKCdjZXJ0aWZpY2F0ZScpO1xuXG4gICAgbGV0IG1lc3NhZ2UgPSAnRGF0YWJhc2UgY29ubmVjdGlvbiBmYWlsZWQnO1xuICAgIGxldCBkZXRhaWxzOiBSZWNvcmQ8c3RyaW5nLCBhbnk+ID0geyAuLi5jb250ZXh0LmRldGFpbHMgfTtcblxuICAgIGlmIChpc1RpbWVvdXQpIHtcbiAgICAgIG1lc3NhZ2UgPSAnRGF0YWJhc2UgY29ubmVjdGlvbiB0aW1lb3V0JztcbiAgICAgIGRldGFpbHMuc3VnZ2VzdGlvbiA9ICdUaGUgZGF0YWJhc2UgaXMgbm90IHJlc3BvbmRpbmcuIFBsZWFzZSB0cnkgYWdhaW4gbGF0ZXIuJztcbiAgICB9IGVsc2UgaWYgKGlzQ29ubmVjdGlvblJlZnVzZWQpIHtcbiAgICAgIG1lc3NhZ2UgPSAnRGF0YWJhc2UgY29ubmVjdGlvbiByZWZ1c2VkJztcbiAgICAgIGRldGFpbHMuc3VnZ2VzdGlvbiA9ICdUaGUgZGF0YWJhc2Ugc2VydmVyIGlzIG5vdCBhdmFpbGFibGUuIFBsZWFzZSBjaGVjayB0aGUgY29ubmVjdGlvbiBjb25maWd1cmF0aW9uLic7XG4gICAgfSBlbHNlIGlmIChpc1NTTEVycm9yKSB7XG4gICAgICBtZXNzYWdlID0gJ0RhdGFiYXNlIFNTTC9UTFMgY29ubmVjdGlvbiBlcnJvcic7XG4gICAgICBkZXRhaWxzLnN1Z2dlc3Rpb24gPSAnU1NMIGNlcnRpZmljYXRlIHZhbGlkYXRpb24gZmFpbGVkLiBDaGVjayB5b3VyIFNTTCBjb25maWd1cmF0aW9uLic7XG4gICAgfVxuXG4gICAgcmV0dXJuIHtcbiAgICAgIHN0YXR1c0NvZGU6IDUwMyxcbiAgICAgIGVycm9yQ29kZTogJ1NFUlZJQ0VfVU5BVkFJTEFCTEUnLFxuICAgICAgbWVzc2FnZSxcbiAgICAgIGRldGFpbHMsXG4gICAgICB0aW1lc3RhbXA6IG5ldyBEYXRlKCkudG9JU09TdHJpbmcoKSxcbiAgICAgIHJlcXVlc3RJZDogY29udGV4dC5yZXF1ZXN0SWQsXG4gICAgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDaGVjayBpZiBlcnJvciBpcyByZXRyeWFibGVcbiAgICovXG4gIHB1YmxpYyBpc1JldHJ5YWJsZShlcnJvcjogYW55KTogYm9vbGVhbiB7XG4gICAgLy8gQ2hlY2sgZm9yIFByaXNtYSBlcnJvciBjb2RlICh3b3JrcyBmb3IgYm90aCByZWFsIGFuZCBtb2NrIGVycm9ycylcbiAgICBpZiAoZXJyb3I/LmNvZGUgPT09IFByaXNtYUVycm9yQ29kZS5UUkFOU0FDVElPTl9DT05GTElDVCkge1xuICAgICAgcmV0dXJuIHRydWU7XG4gICAgfVxuXG4gICAgaWYgKGVycm9yIGluc3RhbmNlb2YgUHJpc21hQ2xpZW50S25vd25SZXF1ZXN0RXJyb3IpIHtcbiAgICAgIC8vIFRyYW5zYWN0aW9uIGNvbmZsaWN0cyBjYW4gYmUgcmV0cmllZFxuICAgICAgaWYgKGVycm9yLmNvZGUgPT09IFByaXNtYUVycm9yQ29kZS5UUkFOU0FDVElPTl9DT05GTElDVCkge1xuICAgICAgICByZXR1cm4gdHJ1ZTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICAvLyBDb25uZWN0aW9uIGVycm9ycyBhcmUgcmV0cnlhYmxlXG4gICAgY29uc3QgZXJyb3JNZXNzYWdlID0gZXJyb3IgaW5zdGFuY2VvZiBFcnJvciA/IGVycm9yLm1lc3NhZ2UgOiBTdHJpbmcoZXJyb3IpO1xuICAgIGlmIChcbiAgICAgIGVycm9yTWVzc2FnZS5pbmNsdWRlcygndGltZW91dCcpIHx8XG4gICAgICBlcnJvck1lc3NhZ2UuaW5jbHVkZXMoJ0VUSU1FRE9VVCcpIHx8XG4gICAgICBlcnJvck1lc3NhZ2UuaW5jbHVkZXMoJ0VDT05OUkVGVVNFRCcpIHx8XG4gICAgICBlcnJvck1lc3NhZ2UuaW5jbHVkZXMoJ0VOT1RGT1VORCcpXG4gICAgKSB7XG4gICAgICByZXR1cm4gdHJ1ZTtcbiAgICB9XG5cbiAgICByZXR1cm4gZmFsc2U7XG4gIH1cblxuICAvKipcbiAgICogR2V0IHJldHJ5IGRlbGF5IGluIG1pbGxpc2Vjb25kcyB3aXRoIGV4cG9uZW50aWFsIGJhY2tvZmZcbiAgICovXG4gIHB1YmxpYyBnZXRSZXRyeURlbGF5KGF0dGVtcHROdW1iZXI6IG51bWJlcik6IG51bWJlciB7XG4gICAgLy8gRXhwb25lbnRpYWwgYmFja29mZjogMTAwbXMsIDIwMG1zLCA0MDBtcywgODAwbXMsIDE2MDBtcyAobWF4IDUgc2Vjb25kcylcbiAgICBjb25zdCBkZWxheSA9IE1hdGgubWluKDEwMCAqIE1hdGgucG93KDIsIGF0dGVtcHROdW1iZXIgLSAxKSwgNTAwMCk7XG4gICAgLy8gQWRkIGppdHRlciB0byBwcmV2ZW50IHRodW5kZXJpbmcgaGVyZCAobWF4IDEwJSBvZiBkZWxheSlcbiAgICBjb25zdCBqaXR0ZXIgPSBNYXRoLnJhbmRvbSgpICogMC4xICogZGVsYXk7XG4gICAgcmV0dXJuIE1hdGguZmxvb3IoZGVsYXkgKyBqaXR0ZXIpO1xuICB9XG59XG5cbi8qKlxuICogRmFjdG9yeSBmdW5jdGlvbiB0byBjcmVhdGUgUHJpc21hIGVycm9yIGhhbmRsZXJcbiAqL1xuZXhwb3J0IGNvbnN0IGNyZWF0ZVByaXNtYUVycm9ySGFuZGxlciA9IChsb2dnZXI6IExvZ2dlcik6IFByaXNtYUVycm9ySGFuZGxlciA9PiB7XG4gIHJldHVybiBuZXcgUHJpc21hRXJyb3JIYW5kbGVyKGxvZ2dlcik7XG59O1xuIl19