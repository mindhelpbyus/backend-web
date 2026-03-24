"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ErrorHandler = void 0;
class ErrorHandler {
    static handleValidationError(errors, requestId) {
        return {
            error: 'VALIDATION_ERROR',
            message: 'Request validation failed',
            details: { validationErrors: errors },
            timestamp: new Date().toISOString(),
            requestId
        };
    }
    static handleNotFoundError(resource, id, requestId) {
        return {
            error: 'NOT_FOUND',
            message: `${resource} with ID ${id} not found`,
            timestamp: new Date().toISOString(),
            requestId
        };
    }
    static handleDuplicateError(resource, field, requestId) {
        return {
            error: 'DUPLICATE_ERROR',
            message: `${resource} with this ${field} already exists`,
            timestamp: new Date().toISOString(),
            requestId
        };
    }
    static handleReferentialIntegrityError(doctorId, relatedTables, requestId) {
        return {
            error: 'REFERENTIAL_INTEGRITY_ERROR',
            message: `Cannot delete doctor with existing related data`,
            details: {
                doctorId,
                relatedTables,
                suggestion: 'Delete related data first or use cascade delete if available'
            },
            timestamp: new Date().toISOString(),
            requestId
        };
    }
    static handleInternalError(error, requestId) {
        return {
            error: 'INTERNAL_SERVER_ERROR',
            message: 'An unexpected error occurred',
            details: {
                errorMessage: error.message,
                errorType: error.constructor.name
            },
            timestamp: new Date().toISOString(),
            requestId
        };
    }
    static handleDatabaseError(operation, tableName, error, requestId) {
        return {
            error: 'DATABASE_ERROR',
            message: `Database ${operation} operation failed`,
            details: {
                tableName,
                errorMessage: error.message,
                errorType: error.constructor.name
            },
            timestamp: new Date().toISOString(),
            requestId
        };
    }
}
exports.ErrorHandler = ErrorHandler;
//# sourceMappingURL=error-handler.js.map