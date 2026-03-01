"use strict";
/**
 * Lambda Error Handling Middleware
 *
 * Provides centralized error handling, logging, and response formatting for Lambda functions.
 * Handles all error types with appropriate HTTP status codes and error messages.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.withErrorHandling = exports.createLambdaErrorMiddleware = exports.LambdaErrorMiddleware = void 0;
const prisma_error_handler_1 = require("./prisma-error-handler");
const error_handling_1 = require("../shared/error-handling");
/**
 * Lambda error middleware for consistent error handling
 */
class LambdaErrorMiddleware {
    constructor(logger, serviceName) {
        this.logger = logger;
        this.serviceName = serviceName;
        this.prismaErrorHandler = new prisma_error_handler_1.PrismaErrorHandler(logger);
        this.sharedErrorHandler = (0, error_handling_1.createErrorHandler)(serviceName);
    }
    /**
     * Extract context from Lambda event
     */
    extractContext(event, operation) {
        var _a, _b, _c;
        return {
            requestId: event.requestContext.requestId || 'unknown',
            path: event.rawPath || '/',
            method: ((_a = event.requestContext.http) === null || _a === void 0 ? void 0 : _a.method) || 'UNKNOWN',
            userAgent: (_b = event.headers) === null || _b === void 0 ? void 0 : _b['user-agent'],
            sourceIp: (_c = event.requestContext.http) === null || _c === void 0 ? void 0 : _c.sourceIp,
            operation,
        };
    }
    /**
     * Handle database errors
     */
    handleDatabaseError(error, context, table) {
        const prismaContext = {
            operation: context.operation,
            table,
            userId: context.userId,
            requestId: context.requestId,
            details: context.details,
        };
        // Check if it's a connection error
        if (this.isConnectionError(error)) {
            const errorResponse = this.prismaErrorHandler.handleConnectionError(error, prismaContext);
            return this.formatErrorResponse(errorResponse, context);
        }
        // Handle Prisma-specific errors
        const errorResponse = this.prismaErrorHandler.handlePrismaError(error, prismaContext);
        return this.formatErrorResponse(errorResponse, context);
    }
    /**
     * Handle validation errors
     */
    handleValidationError(errors, context) {
        this.logger.warn('Validation error', {
            requestId: context.requestId,
            operation: context.operation,
            errors,
        });
        const response = this.sharedErrorHandler.handleValidationError(errors, context.requestId, {
            operation: context.operation,
            path: context.path,
        });
        return {
            statusCode: response.statusCode,
            body: response.body,
            headers: this.getCorsHeaders(),
        };
    }
    /**
     * Handle not found errors
     */
    handleNotFoundError(resource, id, context) {
        this.logger.warn('Resource not found', {
            requestId: context.requestId,
            operation: context.operation,
            resource,
            id,
        });
        const response = this.sharedErrorHandler.handleNotFoundError(resource, id, context.requestId, {
            operation: context.operation,
            path: context.path,
        });
        return {
            statusCode: response.statusCode,
            body: response.body,
            headers: this.getCorsHeaders(),
        };
    }
    /**
     * Handle duplicate errors
     */
    handleDuplicateError(resource, field, context) {
        this.logger.warn('Duplicate entry', {
            requestId: context.requestId,
            operation: context.operation,
            resource,
            field,
        });
        const response = this.sharedErrorHandler.handleDuplicateError(resource, field, context.requestId, {
            operation: context.operation,
            path: context.path,
        });
        return {
            statusCode: response.statusCode,
            body: response.body,
            headers: this.getCorsHeaders(),
        };
    }
    /**
     * Handle referential integrity errors
     */
    handleReferentialIntegrityError(resource, id, relatedTables, context) {
        this.logger.warn('Referential integrity violation', {
            requestId: context.requestId,
            operation: context.operation,
            resource,
            id,
            relatedTables,
        });
        const response = this.sharedErrorHandler.handleReferentialIntegrityError(resource, id, relatedTables, context.requestId, {
            operation: context.operation,
            path: context.path,
        });
        return {
            statusCode: response.statusCode,
            body: response.body,
            headers: this.getCorsHeaders(),
        };
    }
    /**
     * Handle internal server errors
     */
    handleInternalError(error, context) {
        this.logger.error('Internal server error', {
            requestId: context.requestId,
            operation: context.operation,
            path: context.path,
            method: context.method,
            error: error instanceof Error ? error.message : String(error),
            stack: error instanceof Error ? error.stack : undefined,
        });
        const response = this.sharedErrorHandler.handleInternalError(context.requestId, error, {
            operation: context.operation,
            path: context.path,
            method: context.method,
        });
        return {
            statusCode: response.statusCode,
            body: response.body,
            headers: this.getCorsHeaders(),
        };
    }
    /**
     * Handle authorization errors
     */
    handleAuthorizationError(context) {
        this.logger.warn('Authorization failed', {
            requestId: context.requestId,
            operation: context.operation,
            userId: context.userId,
        });
        return {
            statusCode: 403,
            body: JSON.stringify({
                success: false,
                error: {
                    code: 'AUTHORIZATION_ERROR',
                    message: 'You do not have permission to perform this operation',
                    details: {},
                },
                requestId: context.requestId,
                timestamp: new Date().toISOString(),
            }),
            headers: this.getCorsHeaders(),
        };
    }
    /**
     * Handle rate limit errors
     */
    handleRateLimitError(context, retryAfter) {
        this.logger.warn('Rate limit exceeded', {
            requestId: context.requestId,
            operation: context.operation,
            userId: context.userId,
        });
        const headers = this.getCorsHeaders();
        if (retryAfter) {
            headers['Retry-After'] = retryAfter.toString();
        }
        return {
            statusCode: 429,
            body: JSON.stringify({
                success: false,
                error: {
                    code: 'RATE_LIMIT_ERROR',
                    message: 'Too many requests. Please try again later.',
                    details: {},
                },
                requestId: context.requestId,
                timestamp: new Date().toISOString(),
            }),
            headers,
        };
    }
    /**
     * Format error response with CORS headers
     */
    formatErrorResponse(errorResponse, context) {
        return {
            statusCode: errorResponse.statusCode,
            body: JSON.stringify({
                success: false,
                error: {
                    code: errorResponse.errorCode,
                    message: errorResponse.message,
                    details: errorResponse.details,
                },
                requestId: context.requestId,
                timestamp: errorResponse.timestamp,
            }),
            headers: this.getCorsHeaders(),
        };
    }
    /**
     * Get CORS headers
     */
    getCorsHeaders() {
        return {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Headers': 'Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token',
            'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
            'Content-Type': 'application/json',
        };
    }
    /**
     * Check if error is a connection error
     */
    isConnectionError(error) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        const errorCode = error === null || error === void 0 ? void 0 : error.code;
        const connectionErrorPatterns = [
            'timeout',
            'ETIMEDOUT',
            'ECONNREFUSED',
            'ENOTFOUND',
            'ECONNRESET',
            'EHOSTUNREACH',
            'ENETUNREACH',
            'connection',
            'SSL',
            'certificate',
        ];
        return connectionErrorPatterns.some((pattern) => errorMessage.toLowerCase().includes(pattern.toLowerCase()) ||
            (errorCode === null || errorCode === void 0 ? void 0 : errorCode.toString().includes(pattern)));
    }
    /**
     * Check if error is retryable
     */
    isErrorRetryable(error) {
        return this.prismaErrorHandler.isRetryable(error);
    }
    /**
     * Get retry delay
     */
    getRetryDelay(attemptNumber) {
        return this.prismaErrorHandler.getRetryDelay(attemptNumber);
    }
}
exports.LambdaErrorMiddleware = LambdaErrorMiddleware;
/**
 * Factory function to create Lambda error middleware
 */
const createLambdaErrorMiddleware = (logger, serviceName) => {
    return new LambdaErrorMiddleware(logger, serviceName);
};
exports.createLambdaErrorMiddleware = createLambdaErrorMiddleware;
/**
 * Wrapper function for Lambda handlers with error handling
 */
const withErrorHandling = (handler, logger, serviceName) => {
    const errorMiddleware = (0, exports.createLambdaErrorMiddleware)(logger, serviceName);
    return async (event) => {
        const context = errorMiddleware.extractContext(event, 'handler');
        try {
            return await handler(event);
        }
        catch (error) {
            const errorResponse = errorMiddleware.handleInternalError(error instanceof Error ? error : new Error(String(error)), context);
            return {
                statusCode: errorResponse.statusCode,
                body: errorResponse.body,
                headers: errorResponse.headers,
            };
        }
    };
};
exports.withErrorHandling = withErrorHandling;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoibGFtYmRhLWVycm9yLW1pZGRsZXdhcmUuanMiLCJzb3VyY2VSb290IjoiIiwic291cmNlcyI6WyJsYW1iZGEtZXJyb3ItbWlkZGxld2FyZS50cyJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiO0FBQUE7Ozs7O0dBS0c7OztBQUlILGlFQUFnRjtBQUNoRiw2REFBeUU7QUFvQnpFOztHQUVHO0FBQ0gsTUFBYSxxQkFBcUI7SUFNaEMsWUFBWSxNQUFjLEVBQUUsV0FBbUI7UUFDN0MsSUFBSSxDQUFDLE1BQU0sR0FBRyxNQUFNLENBQUM7UUFDckIsSUFBSSxDQUFDLFdBQVcsR0FBRyxXQUFXLENBQUM7UUFDL0IsSUFBSSxDQUFDLGtCQUFrQixHQUFHLElBQUkseUNBQWtCLENBQUMsTUFBTSxDQUFDLENBQUM7UUFDekQsSUFBSSxDQUFDLGtCQUFrQixHQUFHLElBQUEsbUNBQWtCLEVBQUMsV0FBVyxDQUFDLENBQUM7SUFDNUQsQ0FBQztJQUVEOztPQUVHO0lBQ0gsY0FBYyxDQUFDLEtBQTZCLEVBQUUsU0FBaUI7O1FBQzdELE9BQU87WUFDTCxTQUFTLEVBQUcsS0FBSyxDQUFDLGNBQXNCLENBQUMsU0FBUyxJQUFJLFNBQVM7WUFDL0QsSUFBSSxFQUFFLEtBQUssQ0FBQyxPQUFPLElBQUksR0FBRztZQUMxQixNQUFNLEVBQUUsQ0FBQSxNQUFDLEtBQUssQ0FBQyxjQUFzQixDQUFDLElBQUksMENBQUUsTUFBTSxLQUFJLFNBQVM7WUFDL0QsU0FBUyxFQUFFLE1BQUEsS0FBSyxDQUFDLE9BQU8sMENBQUcsWUFBWSxDQUFDO1lBQ3hDLFFBQVEsRUFBRSxNQUFDLEtBQUssQ0FBQyxjQUFzQixDQUFDLElBQUksMENBQUUsUUFBUTtZQUN0RCxTQUFTO1NBQ1YsQ0FBQztJQUNKLENBQUM7SUFFRDs7T0FFRztJQUNILG1CQUFtQixDQUNqQixLQUFVLEVBQ1YsT0FBMkIsRUFDM0IsS0FBYztRQUVkLE1BQU0sYUFBYSxHQUF1QjtZQUN4QyxTQUFTLEVBQUUsT0FBTyxDQUFDLFNBQVM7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QUMsTUFBTSxDQUFDLEtBQUssQ0FBQyxDQUFDLEVBQ3pELE9BQU8sQ0FDUixDQUFDO1lBRUYsT0FBTztnQkFDTCxVQUFVLEVBQUUsYUFBYSxDQUFDLFVBQVU7Z0JBQ3BDLElBQUksRUFBRSxhQUFhLENBQUMsSUFBSTtnQkFDeEIsT0FBTyxFQUFFLGFBQWEsQ0FBQyxPQUFPO2FBQy9CLENBQUM7UUFDSixDQUFDO0lBQ0gsQ0FBQyxDQUFDO0FBQ0osQ0FBQyxDQUFDO0FBekJXLFFBQUEsaUJBQWlCLHFCQXlCNUIiLCJzb3VyY2VzQ29udGVudCI6WyIvKipcbiAqIExhbWJkYSBFcnJvciBIYW5kbGluZyBNaWRkbGV3YXJlXG4gKiBcbiAqIFByb3ZpZGVzIGNlbnRyYWxpemVkIGVycm9yIGhhbmRsaW5nLCBsb2dnaW5nLCBhbmQgcmVzcG9uc2UgZm9ybWF0dGluZyBmb3IgTGFtYmRhIGZ1bmN0aW9ucy5cbiAqIEhhbmRsZXMgYWxsIGVycm9yIHR5cGVzIHdpdGggYXBwcm9wcmlhdGUgSFRUUCBzdGF0dXMgY29kZXMgYW5kIGVycm9yIG1lc3NhZ2VzLlxuICovXG5cbmltcG9ydCB7IEFQSUdhdGV3YXlQcm94eUV2ZW50VjIsIEFQSUdhdGV3YXlQcm94eVJlc3VsdFYyIH0gZnJvbSAnYXdzLWxhbWJkYSc7XG5pbXBvcnQgeyBMb2dnZXIgfSBmcm9tICcuLi9zaGFyZWQvbG9nZ2VyJztcbmltcG9ydCB7IFByaXNtYUVycm9ySGFuZGxlciwgUHJpc21hRXJyb3JDb250ZXh0IH0gZnJvbSAnLi9wcmlzbWEtZXJyb3ItaGFuZGxlcic7XG5pbXBvcnQgeyBjcmVhdGVFcnJvckhhbmRsZXIsIEVycm9yVHlwZSB9IGZyb20gJy4uL3NoYXJlZC9lcnJvci1oYW5kbGluZyc7XG5cbmV4cG9ydCBpbnRlcmZhY2UgTGFtYmRhRXJyb3JDb250ZXh0IHtcbiAgcmVxdWVzdElkOiBzdHJpbmc7XG4gIHBhdGg6IHN0cmluZztcbiAgbWV0aG9kOiBzdHJpbmc7XG4gIHVzZXJBZ2VudD86IHN0cmluZztcbiAgc291cmNlSXA/OiBzdHJpbmc7XG4gIG9wZXJhdGlvbjogc3RyaW5nO1xuICB1c2VySWQ/OiBzdHJpbmc7XG4gIHJlc291cmNlSWQ/OiBzdHJpbmc7XG4gIGRldGFpbHM/OiBSZWNvcmQ8c3RyaW5nLCBhbnk+O1xufVxuXG5leHBvcnQgaW50ZXJmYWNlIExhbWJkYUVycm9yUmVzcG9uc2Uge1xuICBzdGF0dXNDb2RlOiBudW1iZXI7XG4gIGJvZHk6IHN0cmluZztcbiAgaGVhZGVyczogUmVjb3JkPHN0cmluZywgc3RyaW5nPjtcbn1cblxuLyoqXG4gKiBMYW1iZGEgZXJyb3IgbWlkZGxld2FyZSBmb3IgY29uc2lzdGVudCBlcnJvciBoYW5kbGluZ1xuICovXG5leHBvcnQgY2xhc3MgTGFtYmRhRXJyb3JNaWRkbGV3YXJlIHtcbiAgcHJpdmF0ZSBsb2dnZXI6IExvZ2dlcjtcbiAgcHJpdmF0ZSBwcmlzbWFFcnJvckhhbmRsZXI6IFByaXNtYUVycm9ySGFuZGxlcjtcbiAgcHJpdmF0ZSBzaGFyZWRFcnJvckhhbmRsZXI6IGFueTtcbiAgcHJpdmF0ZSBzZXJ2aWNlTmFtZTogc3RyaW5nO1xuXG4gIGNvbnN0cnVjdG9yKGxvZ2dlcjogTG9nZ2VyLCBzZXJ2aWNlTmFtZTogc3RyaW5nKSB7XG4gICAgdGhpcy5sb2dnZXIgPSBsb2dnZXI7XG4gICAgdGhpcy5zZXJ2aWNlTmFtZSA9IHNlcnZpY2VOYW1lO1xuICAgIHRoaXMucHJpc21hRXJyb3JIYW5kbGVyID0gbmV3IFByaXNtYUVycm9ySGFuZGxlcihsb2dnZXIpO1xuICAgIHRoaXMuc2hhcmVkRXJyb3JIYW5kbGVyID0gY3JlYXRlRXJyb3JIYW5kbGVyKHNlcnZpY2VOYW1lKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBFeHRyYWN0IGNvbnRleHQgZnJvbSBMYW1iZGEgZXZlbnRcbiAgICovXG4gIGV4dHJhY3RDb250ZXh0KGV2ZW50OiBBUElHYXRld2F5UHJveHlFdmVudFYyLCBvcGVyYXRpb246IHN0cmluZyk6IExhbWJkYUVycm9yQ29udGV4dCB7XG4gICAgcmV0dXJuIHtcbiAgICAgIHJlcXVlc3RJZDogKGV2ZW50LnJlcXVlc3RDb250ZXh0IGFzIGFueSkucmVxdWVzdElkIHx8ICd1bmtub3duJyxcbiAgICAgIHBhdGg6IGV2ZW50LnJhd1BhdGggfHwgJy8nLFxuICAgICAgbWV0aG9kOiAoZXZlbnQucmVxdWVzdENvbnRleHQgYXMgYW55KS5odHRwPy5tZXRob2QgfHwgJ1VOS05PV04nLFxuICAgICAgdXNlckFnZW50OiBldmVudC5oZWFkZXJzPy5bJ3VzZXItYWdlbnQnXSxcbiAgICAgIHNvdXJjZUlwOiAoZXZlbnQucmVxdWVzdENvbnRleHQgYXMgYW55KS5odHRwPy5zb3VyY2VJcCxcbiAgICAgIG9wZXJhdGlvbixcbiAgICB9O1xuICB9XG5cbiAgLyoqXG4gICAqIEhhbmRsZSBkYXRhYmFzZSBlcnJvcnNcbiAgICovXG4gIGhhbmRsZURhdGFiYXNlRXJyb3IoXG4gICAgZXJyb3I6IGFueSxcbiAgICBjb250ZXh0OiBMYW1iZGFFcnJvckNvbnRleHQsXG4gICAgdGFibGU/OiBzdHJpbmdcbiAgKTogTGFtYmRhRXJyb3JSZXNwb25zZSB7XG4gICAgY29uc3QgcHJpc21hQ29udGV4dDogUHJpc21hRXJyb3JDb250ZXh0ID0ge1xuICAgICAgb3BlcmF0aW9uOiBjb250ZXh0Lm9wZXJhdGlvbixcbiAgICAgIHRhYmxlLFxuICAgICAgdXNlcklkOiBjb250ZXh0LnVzZXJJZCxcbiAgICAgIHJlcXVlc3RJZDogY29udGV4dC5yZXF1ZXN0SWQsXG4gICAgICBkZXRhaWxzOiBjb250ZXh0LmRldGFpbHMsXG4gICAgfTtcblxuICAgIC8vIENoZWNrIGlmIGl0J3MgYSBjb25uZWN0aW9uIGVycm9yXG4gICAgaWYgKHRoaXMuaXNDb25uZWN0aW9uRXJyb3IoZXJyb3IpKSB7XG4gICAgICBjb25zdCBlcnJvclJlc3BvbnNlID0gdGhpcy5wcmlzbWFFcnJvckhhbmRsZXIuaGFuZGxlQ29ubmVjdGlvbkVycm9yKGVycm9yLCBwcmlzbWFDb250ZXh0KTtcbiAgICAgIHJldHVybiB0aGlzLmZvcm1hdEVycm9yUmVzcG9uc2UoZXJyb3JSZXNwb25zZSwgY29udGV4dCk7XG4gICAgfVxuXG4gICAgLy8gSGFuZGxlIFByaXNtYS1zcGVjaWZpYyBlcnJvcnNcbiAgICBjb25zdCBlcnJvclJlc3BvbnNlID0gdGhpcy5wcmlzbWFFcnJvckhhbmRsZXIuaGFuZGxlUHJpc21hRXJyb3IoZXJyb3IsIHByaXNtYUNvbnRleHQpO1xuICAgIHJldHVybiB0aGlzLmZvcm1hdEVycm9yUmVzcG9uc2UoZXJyb3JSZXNwb25zZSwgY29udGV4dCk7XG4gIH1cblxuICAvKipcbiAgICogSGFuZGxlIHZhbGlkYXRpb24gZXJyb3JzXG4gICAqL1xuICBoYW5kbGVWYWxpZGF0aW9uRXJyb3IoXG4gICAgZXJyb3JzOiBzdHJpbmdbXSxcbiAgICBjb250ZXh0OiBMYW1iZGFFcnJvckNvbnRleHRcbiAgKTogTGFtYmRhRXJyb3JSZXNwb25zZSB7XG4gICAgdGhpcy5sb2dnZXIud2FybignVmFsaWRhdGlvbiBlcnJvcicsIHtcbiAgICAgIHJlcXVlc3RJZDogY29udGV4dC5yZXF1ZXN0SWQsXG4gICAgICBvcGVyYXRpb246IGNvbnRleHQub3BlcmF0aW9uLFxuICAgICAgZXJyb3JzLFxuICAgIH0pO1xuXG4gICAgY29uc3QgcmVzcG9uc2UgPSB0aGlzLnNoYXJlZEVycm9ySGFuZGxlci5oYW5kbGVWYWxpZGF0aW9uRXJyb3IoXG4gICAgICBlcnJvcnMsXG4gICAgICBjb250ZXh0LnJlcXVlc3RJZCxcbiAgICAgIHtcbiAgICAgICAgb3BlcmF0aW9uOiBjb250ZXh0Lm9wZXJhdGlvbixcbiAgICAgICAgcGF0aDogY29udGV4dC5wYXRoLFxuICAgICAgfVxuICAgICk7XG5cbiAgICByZXR1cm4ge1xuICAgICAgc3RhdHVzQ29kZTogcmVzcG9uc2Uuc3RhdHVzQ29kZSxcbiAgICAgIGJvZHk6IHJlc3BvbnNlLmJvZHksXG4gICAgICBoZWFkZXJzOiB0aGlzLmdldENvcnNIZWFkZXJzKCksXG4gICAgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBIYW5kbGUgbm90IGZvdW5kIGVycm9yc1xuICAgKi9cbiAgaGFuZGxlTm90Rm91bmRFcnJvcihcbiAgICByZXNvdXJjZTogc3RyaW5nLFxuICAgIGlkOiBzdHJpbmcsXG4gICAgY29udGV4dDogTGFtYmRhRXJyb3JDb250ZXh0XG4gICk6IExhbWJkYUVycm9yUmVzcG9uc2Uge1xuICAgIHRoaXMubG9nZ2VyLndhcm4oJ1Jlc291cmNlIG5vdCBmb3VuZCcsIHtcbiAgICAgIHJlcXVlc3RJZDogY29udGV4dC5yZXF1ZXN0SWQsXG4gICAgICBvcGVyYXRpb246IGNvbnRleHQub3BlcmF0aW9uLFxuICAgICAgcmVzb3VyY2UsXG4gICAgICBpZCxcbiAgICB9KTtcblxuICAgIGNvbnN0IHJlc3BvbnNlID0gdGhpcy5zaGFyZWRFcnJvckhhbmRsZXIuaGFuZGxlTm90Rm91bmRFcnJvcihcbiAgICAgIHJlc291cmNlLFxuICAgICAgaWQsXG4gICAgICBjb250ZXh0LnJlcXVlc3RJZCxcbiAgICAgIHtcbiAgICAgICAgb3BlcmF0aW9uOiBjb250ZXh0Lm9wZXJhdGlvbixcbiAgICAgICAgcGF0aDogY29udGV4dC5wYXRoLFxuICAgICAgfVxuICAgICk7XG5cbiAgICByZXR1cm4ge1xuICAgICAgc3RhdHVzQ29kZTogcmVzcG9uc2Uuc3RhdHVzQ29kZSxcbiAgICAgIGJvZHk6IHJlc3BvbnNlLmJvZHksXG4gICAgICBoZWFkZXJzOiB0aGlzLmdldENvcnNIZWFkZXJzKCksXG4gICAgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBIYW5kbGUgZHVwbGljYXRlIGVycm9yc1xuICAgKi9cbiAgaGFuZGxlRHVwbGljYXRlRXJyb3IoXG4gICAgcmVzb3VyY2U6IHN0cmluZyxcbiAgICBmaWVsZDogc3RyaW5nLFxuICAgIGNvbnRleHQ6IExhbWJkYUVycm9yQ29udGV4dFxuICApOiBMYW1iZGFFcnJvclJlc3BvbnNlIHtcbiAgICB0aGlzLmxvZ2dlci53YXJuKCdEdXBsaWNhdGUgZW50cnknLCB7XG4gICAgICByZXF1ZXN0SWQ6IGNvbnRleHQucmVxdWVzdElkLFxuICAgICAgb3BlcmF0aW9uOiBjb250ZXh0Lm9wZXJhdGlvbixcbiAgICAgIHJlc291cmNlLFxuICAgICAgZmllbGQsXG4gICAgfSk7XG5cbiAgICBjb25zdCByZXNwb25zZSA9IHRoaXMuc2hhcmVkRXJyb3JIYW5kbGVyLmhhbmRsZUR1cGxpY2F0ZUVycm9yKFxuICAgICAgcmVzb3VyY2UsXG4gICAgICBmaWVsZCxcbiAgICAgIGNvbnRleHQucmVxdWVzdElkLFxuICAgICAge1xuICAgICAgICBvcGVyYXRpb246IGNvbnRleHQub3BlcmF0aW9uLFxuICAgICAgICBwYXRoOiBjb250ZXh0LnBhdGgsXG4gICAgICB9XG4gICAgKTtcblxuICAgIHJldHVybiB7XG4gICAgICBzdGF0dXNDb2RlOiByZXNwb25zZS5zdGF0dXNDb2RlLFxuICAgICAgYm9keTogcmVzcG9uc2UuYm9keSxcbiAgICAgIGhlYWRlcnM6IHRoaXMuZ2V0Q29yc0hlYWRlcnMoKSxcbiAgICB9O1xuICB9XG5cbiAgLyoqXG4gICAqIEhhbmRsZSByZWZlcmVudGlhbCBpbnRlZ3JpdHkgZXJyb3JzXG4gICAqL1xuICBoYW5kbGVSZWZlcmVudGlhbEludGVncml0eUVycm9yKFxuICAgIHJlc291cmNlOiBzdHJpbmcsXG4gICAgaWQ6IHN0cmluZyxcbiAgICByZWxhdGVkVGFibGVzOiBzdHJpbmdbXSxcbiAgICBjb250ZXh0OiBMYW1iZGFFcnJvckNvbnRleHRcbiAgKTogTGFtYmRhRXJyb3JSZXNwb25zZSB7XG4gICAgdGhpcy5sb2dnZXIud2FybignUmVmZXJlbnRpYWwgaW50ZWdyaXR5IHZpb2xhdGlvbicsIHtcbiAgICAgIHJlcXVlc3RJZDogY29udGV4dC5yZXF1ZXN0SWQsXG4gICAgICBvcGVyYXRpb246IGNvbnRleHQub3BlcmF0aW9uLFxuICAgICAgcmVzb3VyY2UsXG4gICAgICBpZCxcbiAgICAgIHJlbGF0ZWRUYWJsZXMsXG4gICAgfSk7XG5cbiAgICBjb25zdCByZXNwb25zZSA9IHRoaXMuc2hhcmVkRXJyb3JIYW5kbGVyLmhhbmRsZVJlZmVyZW50aWFsSW50ZWdyaXR5RXJyb3IoXG4gICAgICByZXNvdXJjZSxcbiAgICAgIGlkLFxuICAgICAgcmVsYXRlZFRhYmxlcyxcbiAgICAgIGNvbnRleHQucmVxdWVzdElkLFxuICAgICAge1xuICAgICAgICBvcGVyYXRpb246IGNvbnRleHQub3BlcmF0aW9uLFxuICAgICAgICBwYXRoOiBjb250ZXh0LnBhdGgsXG4gICAgICB9XG4gICAgKTtcblxuICAgIHJldHVybiB7XG4gICAgICBzdGF0dXNDb2RlOiByZXNwb25zZS5zdGF0dXNDb2RlLFxuICAgICAgYm9keTogcmVzcG9uc2UuYm9keSxcbiAgICAgIGhlYWRlcnM6IHRoaXMuZ2V0Q29yc0hlYWRlcnMoKSxcbiAgICB9O1xuICB9XG5cbiAgLyoqXG4gICAqIEhhbmRsZSBpbnRlcm5hbCBzZXJ2ZXIgZXJyb3JzXG4gICAqL1xuICBoYW5kbGVJbnRlcm5hbEVycm9yKFxuICAgIGVycm9yOiBFcnJvcixcbiAgICBjb250ZXh0OiBMYW1iZGFFcnJvckNvbnRleHRcbiAgKTogTGFtYmRhRXJyb3JSZXNwb25zZSB7XG4gICAgdGhpcy5sb2dnZXIuZXJyb3IoJ0ludGVybmFsIHNlcnZlciBlcnJvcicsIHtcbiAgICAgIHJlcXVlc3RJZDogY29udGV4dC5yZXF1ZXN0SWQsXG4gICAgICBvcGVyYXRpb246IGNvbnRleHQub3BlcmF0aW9uLFxuICAgICAgcGF0aDogY29udGV4dC5wYXRoLFxuICAgICAgbWV0aG9kOiBjb250ZXh0Lm1ldGhvZCxcbiAgICAgIGVycm9yOiBlcnJvciBpbnN0YW5jZW9mIEVycm9yID8gZXJyb3IubWVzc2FnZSA6IFN0cmluZyhlcnJvciksXG4gICAgICBzdGFjazogZXJyb3IgaW5zdGFuY2VvZiBFcnJvciA/IGVycm9yLnN0YWNrIDogdW5kZWZpbmVkLFxuICAgIH0pO1xuXG4gICAgY29uc3QgcmVzcG9uc2UgPSB0aGlzLnNoYXJlZEVycm9ySGFuZGxlci5oYW5kbGVJbnRlcm5hbEVycm9yKFxuICAgICAgY29udGV4dC5yZXF1ZXN0SWQsXG4gICAgICBlcnJvcixcbiAgICAgIHtcbiAgICAgICAgb3BlcmF0aW9uOiBjb250ZXh0Lm9wZXJhdGlvbixcbiAgICAgICAgcGF0aDogY29udGV4dC5wYXRoLFxuICAgICAgICBtZXRob2Q6IGNvbnRleHQubWV0aG9kLFxuICAgICAgfVxuICAgICk7XG5cbiAgICByZXR1cm4ge1xuICAgICAgc3RhdHVzQ29kZTogcmVzcG9uc2Uuc3RhdHVzQ29kZSxcbiAgICAgIGJvZHk6IHJlc3BvbnNlLmJvZHksXG4gICAgICBoZWFkZXJzOiB0aGlzLmdldENvcnNIZWFkZXJzKCksXG4gICAgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBIYW5kbGUgYXV0aG9yaXphdGlvbiBlcnJvcnNcbiAgICovXG4gIGhhbmRsZUF1dGhvcml6YXRpb25FcnJvcihcbiAgICBjb250ZXh0OiBMYW1iZGFFcnJvckNvbnRleHRcbiAgKTogTGFtYmRhRXJyb3JSZXNwb25zZSB7XG4gICAgdGhpcy5sb2dnZXIud2FybignQXV0aG9yaXphdGlvbiBmYWlsZWQnLCB7XG4gICAgICByZXF1ZXN0SWQ6IGNvbnRleHQucmVxdWVzdElkLFxuICAgICAgb3BlcmF0aW9uOiBjb250ZXh0Lm9wZXJhdGlvbixcbiAgICAgIHVzZXJJZDogY29udGV4dC51c2VySWQsXG4gICAgfSk7XG5cbiAgICByZXR1cm4ge1xuICAgICAgc3RhdHVzQ29kZTogNDAzLFxuICAgICAgYm9keTogSlNPTi5zdHJpbmdpZnkoe1xuICAgICAgICBzdWNjZXNzOiBmYWxzZSxcbiAgICAgICAgZXJyb3I6IHtcbiAgICAgICAgICBjb2RlOiAnQVVUSE9SSVpBVElPTl9FUlJPUicsXG4gICAgICAgICAgbWVzc2FnZTogJ1lvdSBkbyBub3QgaGF2ZSBwZXJtaXNzaW9uIHRvIHBlcmZvcm0gdGhpcyBvcGVyYXRpb24nLFxuICAgICAgICAgIGRldGFpbHM6IHt9LFxuICAgICAgICB9LFxuICAgICAgICByZXF1ZXN0SWQ6IGNvbnRleHQucmVxdWVzdElkLFxuICAgICAgICB0aW1lc3RhbXA6IG5ldyBEYXRlKCkudG9JU09TdHJpbmcoKSxcbiAgICAgIH0pLFxuICAgICAgaGVhZGVyczogdGhpcy5nZXRDb3JzSGVhZGVycygpLFxuICAgIH07XG4gIH1cblxuICAvKipcbiAgICogSGFuZGxlIHJhdGUgbGltaXQgZXJyb3JzXG4gICAqL1xuICBoYW5kbGVSYXRlTGltaXRFcnJvcihcbiAgICBjb250ZXh0OiBMYW1iZGFFcnJvckNvbnRleHQsXG4gICAgcmV0cnlBZnRlcj86IG51bWJlclxuICApOiBMYW1iZGFFcnJvclJlc3BvbnNlIHtcbiAgICB0aGlzLmxvZ2dlci53YXJuKCdSYXRlIGxpbWl0IGV4Y2VlZGVkJywge1xuICAgICAgcmVxdWVzdElkOiBjb250ZXh0LnJlcXVlc3RJZCxcbiAgICAgIG9wZXJhdGlvbjogY29udGV4dC5vcGVyYXRpb24sXG4gICAgICB1c2VySWQ6IGNvbnRleHQudXNlcklkLFxuICAgIH0pO1xuXG4gICAgY29uc3QgaGVhZGVycyA9IHRoaXMuZ2V0Q29yc0hlYWRlcnMoKTtcbiAgICBpZiAocmV0cnlBZnRlcikge1xuICAgICAgaGVhZGVyc1snUmV0cnktQWZ0ZXInXSA9IHJldHJ5QWZ0ZXIudG9TdHJpbmcoKTtcbiAgICB9XG5cbiAgICByZXR1cm4ge1xuICAgICAgc3RhdHVzQ29kZTogNDI5LFxuICAgICAgYm9keTogSlNPTi5zdHJpbmdpZnkoe1xuICAgICAgICBzdWNjZXNzOiBmYWxzZSxcbiAgICAgICAgZXJyb3I6IHtcbiAgICAgICAgICBjb2RlOiAnUkFURV9MSU1JVF9FUlJPUicsXG4gICAgICAgICAgbWVzc2FnZTogJ1RvbyBtYW55IHJlcXVlc3RzLiBQbGVhc2UgdHJ5IGFnYWluIGxhdGVyLicsXG4gICAgICAgICAgZGV0YWlsczoge30sXG4gICAgICAgIH0sXG4gICAgICAgIHJlcXVlc3RJZDogY29udGV4dC5yZXF1ZXN0SWQsXG4gICAgICAgIHRpbWVzdGFtcDogbmV3IERhdGUoKS50b0lTT1N0cmluZygpLFxuICAgICAgfSksXG4gICAgICBoZWFkZXJzLFxuICAgIH07XG4gIH1cblxuICAvKipcbiAgICogRm9ybWF0IGVycm9yIHJlc3BvbnNlIHdpdGggQ09SUyBoZWFkZXJzXG4gICAqL1xuICBwcml2YXRlIGZvcm1hdEVycm9yUmVzcG9uc2UoXG4gICAgZXJyb3JSZXNwb25zZTogYW55LFxuICAgIGNvbnRleHQ6IExhbWJkYUVycm9yQ29udGV4dFxuICApOiBMYW1iZGFFcnJvclJlc3BvbnNlIHtcbiAgICByZXR1cm4ge1xuICAgICAgc3RhdHVzQ29kZTogZXJyb3JSZXNwb25zZS5zdGF0dXNDb2RlLFxuICAgICAgYm9keTogSlNPTi5zdHJpbmdpZnkoe1xuICAgICAgICBzdWNjZXNzOiBmYWxzZSxcbiAgICAgICAgZXJyb3I6IHtcbiAgICAgICAgICBjb2RlOiBlcnJvclJlc3BvbnNlLmVycm9yQ29kZSxcbiAgICAgICAgICBtZXNzYWdlOiBlcnJvclJlc3BvbnNlLm1lc3NhZ2UsXG4gICAgICAgICAgZGV0YWlsczogZXJyb3JSZXNwb25zZS5kZXRhaWxzLFxuICAgICAgICB9LFxuICAgICAgICByZXF1ZXN0SWQ6IGNvbnRleHQucmVxdWVzdElkLFxuICAgICAgICB0aW1lc3RhbXA6IGVycm9yUmVzcG9uc2UudGltZXN0YW1wLFxuICAgICAgfSksXG4gICAgICBoZWFkZXJzOiB0aGlzLmdldENvcnNIZWFkZXJzKCksXG4gICAgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXQgQ09SUyBoZWFkZXJzXG4gICAqL1xuICBwcml2YXRlIGdldENvcnNIZWFkZXJzKCk6IFJlY29yZDxzdHJpbmcsIHN0cmluZz4ge1xuICAgIHJldHVybiB7XG4gICAgICAnQWNjZXNzLUNvbnRyb2wtQWxsb3ctT3JpZ2luJzogJyonLFxuICAgICAgJ0FjY2Vzcy1Db250cm9sLUFsbG93LUhlYWRlcnMnOiAnQ29udGVudC1UeXBlLFgtQW16LURhdGUsQXV0aG9yaXphdGlvbixYLUFwaS1LZXksWC1BbXotU2VjdXJpdHktVG9rZW4nLFxuICAgICAgJ0FjY2Vzcy1Db250cm9sLUFsbG93LU1ldGhvZHMnOiAnR0VULFBPU1QsUFVULERFTEVURSxPUFRJT05TJyxcbiAgICAgICdDb250ZW50LVR5cGUnOiAnYXBwbGljYXRpb24vanNvbicsXG4gICAgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDaGVjayBpZiBlcnJvciBpcyBhIGNvbm5lY3Rpb24gZXJyb3JcbiAgICovXG4gIHByaXZhdGUgaXNDb25uZWN0aW9uRXJyb3IoZXJyb3I6IGFueSk6IGJvb2xlYW4ge1xuICAgIGNvbnN0IGVycm9yTWVzc2FnZSA9IGVycm9yIGluc3RhbmNlb2YgRXJyb3IgPyBlcnJvci5tZXNzYWdlIDogU3RyaW5nKGVycm9yKTtcbiAgICBjb25zdCBlcnJvckNvZGUgPSBlcnJvcj8uY29kZTtcblxuICAgIGNvbnN0IGNvbm5lY3Rpb25FcnJvclBhdHRlcm5zID0gW1xuICAgICAgJ3RpbWVvdXQnLFxuICAgICAgJ0VUSU1FRE9VVCcsXG4gICAgICAnRUNPTk5SRUZVU0VEJyxcbiAgICAgICdFTk9URk9VTkQnLFxuICAgICAgJ0VDT05OUkVTRVQnLFxuICAgICAgJ0VIT1NUVU5SRUFDSCcsXG4gICAgICAnRU5FVFVOUkVBQ0gnLFxuICAgICAgJ2Nvbm5lY3Rpb24nLFxuICAgICAgJ1NTTCcsXG4gICAgICAnY2VydGlmaWNhdGUnLFxuICAgIF07XG5cbiAgICByZXR1cm4gY29ubmVjdGlvbkVycm9yUGF0dGVybnMuc29tZShcbiAgICAgIChwYXR0ZXJuKSA9PlxuICAgICAgICBlcnJvck1lc3NhZ2UudG9Mb3dlckNhc2UoKS5pbmNsdWRlcyhwYXR0ZXJuLnRvTG93ZXJDYXNlKCkpIHx8XG4gICAgICAgIGVycm9yQ29kZT8udG9TdHJpbmcoKS5pbmNsdWRlcyhwYXR0ZXJuKVxuICAgICk7XG4gIH1cblxuICAvKipcbiAgICogQ2hlY2sgaWYgZXJyb3IgaXMgcmV0cnlhYmxlXG4gICAqL1xuICBpc0Vycm9yUmV0cnlhYmxlKGVycm9yOiBhbnkpOiBib29sZWFuIHtcbiAgICByZXR1cm4gdGhpcy5wcmlzbWFFcnJvckhhbmRsZXIuaXNSZXRyeWFibGUoZXJyb3IpO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldCByZXRyeSBkZWxheVxuICAgKi9cbiAgZ2V0UmV0cnlEZWxheShhdHRlbXB0TnVtYmVyOiBudW1iZXIpOiBudW1iZXIge1xuICAgIHJldHVybiB0aGlzLnByaXNtYUVycm9ySGFuZGxlci5nZXRSZXRyeURlbGF5KGF0dGVtcHROdW1iZXIpO1xuICB9XG59XG5cbi8qKlxuICogRmFjdG9yeSBmdW5jdGlvbiB0byBjcmVhdGUgTGFtYmRhIGVycm9yIG1pZGRsZXdhcmVcbiAqL1xuZXhwb3J0IGNvbnN0IGNyZWF0ZUxhbWJkYUVycm9yTWlkZGxld2FyZSA9IChcbiAgbG9nZ2VyOiBMb2dnZXIsXG4gIHNlcnZpY2VOYW1lOiBzdHJpbmdcbik6IExhbWJkYUVycm9yTWlkZGxld2FyZSA9PiB7XG4gIHJldHVybiBuZXcgTGFtYmRhRXJyb3JNaWRkbGV3YXJlKGxvZ2dlciwgc2VydmljZU5hbWUpO1xufTtcblxuLyoqXG4gKiBXcmFwcGVyIGZ1bmN0aW9uIGZvciBMYW1iZGEgaGFuZGxlcnMgd2l0aCBlcnJvciBoYW5kbGluZ1xuICovXG5leHBvcnQgY29uc3Qgd2l0aEVycm9ySGFuZGxpbmcgPSAoXG4gIGhhbmRsZXI6IChldmVudDogQVBJR2F0ZXdheVByb3h5RXZlbnRWMikgPT4gUHJvbWlzZTxBUElHYXRld2F5UHJveHlSZXN1bHRWMj4sXG4gIGxvZ2dlcjogTG9nZ2VyLFxuICBzZXJ2aWNlTmFtZTogc3RyaW5nXG4pID0+IHtcbiAgY29uc3QgZXJyb3JNaWRkbGV3YXJlID0gY3JlYXRlTGFtYmRhRXJyb3JNaWRkbGV3YXJlKGxvZ2dlciwgc2VydmljZU5hbWUpO1xuXG4gIHJldHVybiBhc3luYyAoZXZlbnQ6IEFQSUdhdGV3YXlQcm94eUV2ZW50VjIpOiBQcm9taXNlPEFQSUdhdGV3YXlQcm94eVJlc3VsdFYyPiA9PiB7XG4gICAgY29uc3QgY29udGV4dCA9IGVycm9yTWlkZGxld2FyZS5leHRyYWN0Q29udGV4dChldmVudCwgJ2hhbmRsZXInKTtcblxuICAgIHRyeSB7XG4gICAgICByZXR1cm4gYXdhaXQgaGFuZGxlcihldmVudCk7XG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIGNvbnN0IGVycm9yUmVzcG9uc2UgPSBlcnJvck1pZGRsZXdhcmUuaGFuZGxlSW50ZXJuYWxFcnJvcihcbiAgICAgICAgZXJyb3IgaW5zdGFuY2VvZiBFcnJvciA/IGVycm9yIDogbmV3IEVycm9yKFN0cmluZyhlcnJvcikpLFxuICAgICAgICBjb250ZXh0XG4gICAgICApO1xuXG4gICAgICByZXR1cm4ge1xuICAgICAgICBzdGF0dXNDb2RlOiBlcnJvclJlc3BvbnNlLnN0YXR1c0NvZGUsXG4gICAgICAgIGJvZHk6IGVycm9yUmVzcG9uc2UuYm9keSxcbiAgICAgICAgaGVhZGVyczogZXJyb3JSZXNwb25zZS5oZWFkZXJzLFxuICAgICAgfTtcbiAgICB9XG4gIH07XG59O1xuIl19