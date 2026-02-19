"use strict";
/**
 * Centralized Error Handling System
 *
 * Provides consistent error responses, HTTP status codes, and error logging
 * across all Lambda functions in the telehealth platform.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.withCorsHeaders = exports.getCorsHeaders = exports.createErrorHandler = exports.ErrorHandler = exports.ErrorType = void 0;
const logger_1 = require("../logger");
var ErrorType;
(function (ErrorType) {
    ErrorType["VALIDATION_ERROR"] = "VALIDATION_ERROR";
    ErrorType["NOT_FOUND"] = "NOT_FOUND";
    ErrorType["DUPLICATE_ERROR"] = "DUPLICATE_ERROR";
    ErrorType["REFERENTIAL_INTEGRITY_ERROR"] = "REFERENTIAL_INTEGRITY_ERROR";
    ErrorType["DATABASE_ERROR"] = "DATABASE_ERROR";
    ErrorType["AUTHENTICATION_ERROR"] = "AUTHENTICATION_ERROR";
    ErrorType["AUTHORIZATION_ERROR"] = "AUTHORIZATION_ERROR";
    ErrorType["RATE_LIMIT_ERROR"] = "RATE_LIMIT_ERROR";
    ErrorType["INTERNAL_SERVER_ERROR"] = "INTERNAL_SERVER_ERROR";
    ErrorType["BAD_REQUEST"] = "BAD_REQUEST";
    ErrorType["CONFLICT"] = "CONFLICT";
    ErrorType["SERVICE_UNAVAILABLE"] = "SERVICE_UNAVAILABLE";
})(ErrorType || (exports.ErrorType = ErrorType = {}));
class ErrorHandler {
    constructor(service) {
        this.service = service;
        this.logger = (0, logger_1.createLogger)(service);
    }
    getHttpStatusCode(errorType) {
        const statusMap = {
            [ErrorType.VALIDATION_ERROR]: 400,
            [ErrorType.BAD_REQUEST]: 400,
            [ErrorType.NOT_FOUND]: 404,
            [ErrorType.AUTHENTICATION_ERROR]: 401,
            [ErrorType.AUTHORIZATION_ERROR]: 403,
            [ErrorType.DUPLICATE_ERROR]: 409,
            [ErrorType.CONFLICT]: 409,
            [ErrorType.REFERENTIAL_INTEGRITY_ERROR]: 409,
            [ErrorType.RATE_LIMIT_ERROR]: 429,
            [ErrorType.INTERNAL_SERVER_ERROR]: 500,
            [ErrorType.DATABASE_ERROR]: 500,
            [ErrorType.SERVICE_UNAVAILABLE]: 503,
        };
        return statusMap[errorType] || 500;
    }
    createErrorResponse(errorType, message, requestId, details) {
        return {
            success: false,
            error: {
                code: errorType,
                message,
                details,
            },
            requestId,
            timestamp: new Date().toISOString(),
        };
    }
    logError(errorType, message, context, originalError) {
        const logContext = {
            ...context,
            service: this.service,
            errorType,
            statusCode: this.getHttpStatusCode(errorType),
        };
        this.logger.error(message, logContext, originalError);
    }
    handleValidationError(errors, requestId, context = {}) {
        const errorType = ErrorType.VALIDATION_ERROR;
        const message = 'Request validation failed';
        this.logError(errorType, message, {
            ...context,
            service: this.service,
            operation: context.operation || 'validation',
            requestId,
            details: { validationErrors: errors },
        });
        const response = this.createErrorResponse(errorType, message, requestId, {
            validationErrors: errors,
        });
        return {
            statusCode: this.getHttpStatusCode(errorType),
            body: JSON.stringify(response),
        };
    }
    handleNotFoundError(resource, id, requestId, context = {}) {
        const errorType = ErrorType.NOT_FOUND;
        const message = `${resource} with ID ${id} not found`;
        this.logError(errorType, message, {
            ...context,
            service: this.service,
            operation: context.operation || 'get',
            requestId,
            resourceType: resource,
            resourceId: id,
        });
        const response = this.createErrorResponse(errorType, message, requestId);
        return {
            statusCode: this.getHttpStatusCode(errorType),
            body: JSON.stringify(response),
        };
    }
    handleDuplicateError(resource, field, requestId, context = {}) {
        const errorType = ErrorType.DUPLICATE_ERROR;
        const message = `${resource} with this ${field} already exists`;
        this.logError(errorType, message, {
            ...context,
            service: this.service,
            operation: context.operation || 'create',
            requestId,
            resourceType: resource,
            duplicateField: field,
        });
        const response = this.createErrorResponse(errorType, message, requestId, {
            resource,
            field,
        });
        return {
            statusCode: this.getHttpStatusCode(errorType),
            body: JSON.stringify(response),
        };
    }
    handleReferentialIntegrityError(resource, id, relatedTables, requestId, context = {}) {
        const errorType = ErrorType.REFERENTIAL_INTEGRITY_ERROR;
        const message = `Cannot modify ${resource} ${id} due to existing references`;
        this.logError(errorType, message, {
            ...context,
            service: this.service,
            operation: context.operation || 'delete',
            requestId,
            resourceType: resource,
            resourceId: id,
            relatedTables,
        });
        const response = this.createErrorResponse(errorType, message, requestId, {
            relatedTables,
        });
        return {
            statusCode: this.getHttpStatusCode(errorType),
            body: JSON.stringify(response),
        };
    }
    handleDatabaseError(operation, requestId, originalError, context = {}) {
        const errorType = ErrorType.DATABASE_ERROR;
        const message = `Database operation failed: ${operation}`;
        this.logError(errorType, message, {
            ...context,
            service: this.service,
            operation,
            requestId,
        }, originalError);
        const response = this.createErrorResponse(errorType, 'A database error occurred', requestId, process.env.NODE_ENV === 'development' ? originalError.message : undefined);
        return {
            statusCode: this.getHttpStatusCode(errorType),
            body: JSON.stringify(response),
        };
    }
    handleInternalError(requestId, originalError, context = {}) {
        const errorType = ErrorType.INTERNAL_SERVER_ERROR;
        const message = 'An internal server error occurred';
        this.logError(errorType, message, {
            ...context,
            service: this.service,
            operation: context.operation || 'unknown',
            requestId,
        }, originalError);
        const response = this.createErrorResponse(errorType, message, requestId, process.env.NODE_ENV === 'development' ? originalError.message : undefined);
        return {
            statusCode: this.getHttpStatusCode(errorType),
            body: JSON.stringify(response),
        };
    }
    createSuccessResponse(data, requestId, message) {
        return {
            success: true,
            data,
            message,
            requestId,
            timestamp: new Date().toISOString(),
        };
    }
    createPaginatedResponse(items, count, requestId, totalCount, lastEvaluatedKey) {
        return {
            success: true,
            data: {
                items,
                count,
                totalCount,
                lastEvaluatedKey,
            },
            requestId,
            timestamp: new Date().toISOString(),
        };
    }
    formatSuccessResponse(data, requestId, message) {
        const response = this.createSuccessResponse(data, requestId, message);
        this.logger.info(`Operation completed successfully`, {
            service: this.service,
            requestId,
            operation: 'success_response',
        });
        return {
            statusCode: 200,
            body: JSON.stringify(response),
        };
    }
    formatPaginatedResponse(items, count, requestId, totalCount, lastEvaluatedKey) {
        const response = this.createPaginatedResponse(items, count, requestId, totalCount, lastEvaluatedKey);
        this.logger.info(`Paginated operation completed successfully`, {
            service: this.service,
            requestId,
            operation: 'paginated_response',
            count,
            totalCount,
        });
        return {
            statusCode: 200,
            body: JSON.stringify(response),
        };
    }
}
exports.ErrorHandler = ErrorHandler;
// Utility function to create service-specific error handlers
const createErrorHandler = (service) => {
    return new ErrorHandler(service);
};
exports.createErrorHandler = createErrorHandler;
// Common CORS headers for all responses
const getCorsHeaders = () => ({
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token',
    'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
    'Content-Type': 'application/json',
});
exports.getCorsHeaders = getCorsHeaders;
// Wrapper function to add CORS headers to any response
const withCorsHeaders = (response) => ({
    ...response,
    headers: (0, exports.getCorsHeaders)(),
});
exports.withCorsHeaders = withCorsHeaders;
//# sourceMappingURL=index.js.map