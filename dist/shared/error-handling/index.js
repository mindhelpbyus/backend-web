"use strict";
/**
 * Centralized Error Handling System
 *
 * Provides consistent error responses, HTTP status codes, and error logging
 * across all Lambda functions in the telehealth platform.
 */
var __assign = (this && this.__assign) || function () {
    __assign = Object.assign || function(t) {
        for (var s, i = 1, n = arguments.length; i < n; i++) {
            s = arguments[i];
            for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p))
                t[p] = s[p];
        }
        return t;
    };
    return __assign.apply(this, arguments);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.withCorsHeaders = exports.getCorsHeaders = exports.createErrorHandler = exports.ErrorHandler = exports.ErrorType = void 0;
var logger_1 = require("../logger");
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
var ErrorHandler = /** @class */ (function () {
    function ErrorHandler(service) {
        this.service = service;
        this.logger = (0, logger_1.createLogger)(service);
    }
    ErrorHandler.prototype.getHttpStatusCode = function (errorType) {
        var _a;
        var statusMap = (_a = {},
            _a[ErrorType.VALIDATION_ERROR] = 400,
            _a[ErrorType.BAD_REQUEST] = 400,
            _a[ErrorType.NOT_FOUND] = 404,
            _a[ErrorType.AUTHENTICATION_ERROR] = 401,
            _a[ErrorType.AUTHORIZATION_ERROR] = 403,
            _a[ErrorType.DUPLICATE_ERROR] = 409,
            _a[ErrorType.CONFLICT] = 409,
            _a[ErrorType.REFERENTIAL_INTEGRITY_ERROR] = 409,
            _a[ErrorType.RATE_LIMIT_ERROR] = 429,
            _a[ErrorType.INTERNAL_SERVER_ERROR] = 500,
            _a[ErrorType.DATABASE_ERROR] = 500,
            _a[ErrorType.SERVICE_UNAVAILABLE] = 503,
            _a);
        return statusMap[errorType] || 500;
    };
    ErrorHandler.prototype.createErrorResponse = function (errorType, message, requestId, details) {
        return {
            success: false,
            error: {
                code: errorType,
                message: message,
                details: details,
            },
            requestId: requestId,
            timestamp: new Date().toISOString(),
        };
    };
    ErrorHandler.prototype.logError = function (errorType, message, context, originalError) {
        var logContext = __assign(__assign({}, context), { service: this.service, errorType: errorType, statusCode: this.getHttpStatusCode(errorType) });
        this.logger.error(message, logContext, originalError);
    };
    ErrorHandler.prototype.handleValidationError = function (errors, requestId, context) {
        if (context === void 0) { context = {}; }
        var errorType = ErrorType.VALIDATION_ERROR;
        var message = 'Request validation failed';
        this.logError(errorType, message, __assign(__assign({}, context), { service: this.service, operation: context.operation || 'validation', requestId: requestId, details: { validationErrors: errors } }));
        var response = this.createErrorResponse(errorType, message, requestId, {
            validationErrors: errors,
        });
        return {
            statusCode: this.getHttpStatusCode(errorType),
            body: JSON.stringify(response),
        };
    };
    ErrorHandler.prototype.handleNotFoundError = function (resource, id, requestId, context) {
        if (context === void 0) { context = {}; }
        var errorType = ErrorType.NOT_FOUND;
        var message = "".concat(resource, " with ID ").concat(id, " not found");
        this.logError(errorType, message, __assign(__assign({}, context), { service: this.service, operation: context.operation || 'get', requestId: requestId, resourceType: resource, resourceId: id }));
        var response = this.createErrorResponse(errorType, message, requestId);
        return {
            statusCode: this.getHttpStatusCode(errorType),
            body: JSON.stringify(response),
        };
    };
    ErrorHandler.prototype.handleDuplicateError = function (resource, field, requestId, context) {
        if (context === void 0) { context = {}; }
        var errorType = ErrorType.DUPLICATE_ERROR;
        var message = "".concat(resource, " with this ").concat(field, " already exists");
        this.logError(errorType, message, __assign(__assign({}, context), { service: this.service, operation: context.operation || 'create', requestId: requestId, resourceType: resource, duplicateField: field }));
        var response = this.createErrorResponse(errorType, message, requestId, {
            resource: resource,
            field: field,
        });
        return {
            statusCode: this.getHttpStatusCode(errorType),
            body: JSON.stringify(response),
        };
    };
    ErrorHandler.prototype.handleReferentialIntegrityError = function (resource, id, relatedTables, requestId, context) {
        if (context === void 0) { context = {}; }
        var errorType = ErrorType.REFERENTIAL_INTEGRITY_ERROR;
        var message = "Cannot modify ".concat(resource, " ").concat(id, " due to existing references");
        this.logError(errorType, message, __assign(__assign({}, context), { service: this.service, operation: context.operation || 'delete', requestId: requestId, resourceType: resource, resourceId: id, relatedTables: relatedTables }));
        var response = this.createErrorResponse(errorType, message, requestId, {
            relatedTables: relatedTables,
        });
        return {
            statusCode: this.getHttpStatusCode(errorType),
            body: JSON.stringify(response),
        };
    };
    ErrorHandler.prototype.handleDatabaseError = function (operation, requestId, originalError, context) {
        if (context === void 0) { context = {}; }
        var errorType = ErrorType.DATABASE_ERROR;
        var message = "Database operation failed: ".concat(operation);
        this.logError(errorType, message, __assign(__assign({}, context), { service: this.service, operation: operation, requestId: requestId }), originalError);
        var response = this.createErrorResponse(errorType, 'A database error occurred', requestId, process.env.NODE_ENV === 'development' ? originalError.message : undefined);
        return {
            statusCode: this.getHttpStatusCode(errorType),
            body: JSON.stringify(response),
        };
    };
    ErrorHandler.prototype.handleInternalError = function (requestId, originalError, context) {
        if (context === void 0) { context = {}; }
        var errorType = ErrorType.INTERNAL_SERVER_ERROR;
        var message = 'An internal server error occurred';
        this.logError(errorType, message, __assign(__assign({}, context), { service: this.service, operation: context.operation || 'unknown', requestId: requestId }), originalError);
        var response = this.createErrorResponse(errorType, message, requestId, process.env.NODE_ENV === 'development' ? originalError.message : undefined);
        return {
            statusCode: this.getHttpStatusCode(errorType),
            body: JSON.stringify(response),
        };
    };
    ErrorHandler.prototype.createSuccessResponse = function (data, requestId, message) {
        return {
            success: true,
            data: data,
            message: message,
            requestId: requestId,
            timestamp: new Date().toISOString(),
        };
    };
    ErrorHandler.prototype.createPaginatedResponse = function (items, count, requestId, totalCount, lastEvaluatedKey) {
        return {
            success: true,
            data: {
                items: items,
                count: count,
                totalCount: totalCount,
                lastEvaluatedKey: lastEvaluatedKey,
            },
            requestId: requestId,
            timestamp: new Date().toISOString(),
        };
    };
    ErrorHandler.prototype.formatSuccessResponse = function (data, requestId, message) {
        var response = this.createSuccessResponse(data, requestId, message);
        this.logger.info("Operation completed successfully", {
            service: this.service,
            requestId: requestId,
            operation: 'success_response',
        });
        return {
            statusCode: 200,
            body: JSON.stringify(response),
        };
    };
    ErrorHandler.prototype.formatPaginatedResponse = function (items, count, requestId, totalCount, lastEvaluatedKey) {
        var response = this.createPaginatedResponse(items, count, requestId, totalCount, lastEvaluatedKey);
        this.logger.info("Paginated operation completed successfully", {
            service: this.service,
            requestId: requestId,
            operation: 'paginated_response',
            count: count,
            totalCount: totalCount,
        });
        return {
            statusCode: 200,
            body: JSON.stringify(response),
        };
    };
    return ErrorHandler;
}());
exports.ErrorHandler = ErrorHandler;
// Utility function to create service-specific error handlers
var createErrorHandler = function (service) {
    return new ErrorHandler(service);
};
exports.createErrorHandler = createErrorHandler;
// Common CORS headers for all responses
var getCorsHeaders = function () { return ({
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token',
    'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
    'Content-Type': 'application/json',
}); };
exports.getCorsHeaders = getCorsHeaders;
// Wrapper function to add CORS headers to any response
var withCorsHeaders = function (response) { return (__assign(__assign({}, response), { headers: (0, exports.getCorsHeaders)() })); };
exports.withCorsHeaders = withCorsHeaders;
