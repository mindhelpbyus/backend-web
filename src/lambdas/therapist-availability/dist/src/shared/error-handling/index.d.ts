/**
 * Centralized Error Handling System
 *
 * Provides consistent error responses, HTTP status codes, and error logging
 * across all Lambda functions in the telehealth platform.
 */
import { LogContext } from '../logger';
export declare enum ErrorType {
    VALIDATION_ERROR = "VALIDATION_ERROR",
    NOT_FOUND = "NOT_FOUND",
    DUPLICATE_ERROR = "DUPLICATE_ERROR",
    REFERENTIAL_INTEGRITY_ERROR = "REFERENTIAL_INTEGRITY_ERROR",
    DATABASE_ERROR = "DATABASE_ERROR",
    AUTHENTICATION_ERROR = "AUTHENTICATION_ERROR",
    AUTHORIZATION_ERROR = "AUTHORIZATION_ERROR",
    RATE_LIMIT_ERROR = "RATE_LIMIT_ERROR",
    INTERNAL_SERVER_ERROR = "INTERNAL_SERVER_ERROR",
    BAD_REQUEST = "BAD_REQUEST",
    CONFLICT = "CONFLICT",
    SERVICE_UNAVAILABLE = "SERVICE_UNAVAILABLE"
}
export interface ApiErrorResponse {
    success: false;
    error: {
        code: string;
        message: string;
        details?: any;
    };
    requestId: string;
    timestamp: string;
}
export interface ApiSuccessResponse<T = any> {
    success: true;
    data: T;
    message?: string;
    requestId: string;
    timestamp: string;
}
export interface PaginatedResponse<T = any> {
    success: true;
    data: {
        items: T[];
        count: number;
        totalCount?: number;
        lastEvaluatedKey?: string;
    };
    requestId: string;
    timestamp: string;
}
export interface ErrorContext extends LogContext {
    service: string;
    operation: string;
    errorType?: ErrorType;
    statusCode?: number;
}
export declare class ErrorHandler {
    private logger;
    private service;
    constructor(service: string);
    private getHttpStatusCode;
    private createErrorResponse;
    private logError;
    handleValidationError(errors: string[], requestId: string, context?: Partial<ErrorContext>): {
        statusCode: number;
        body: string;
    };
    handleNotFoundError(resource: string, id: string, requestId: string, context?: Partial<ErrorContext>): {
        statusCode: number;
        body: string;
    };
    handleDuplicateError(resource: string, field: string, requestId: string, context?: Partial<ErrorContext>): {
        statusCode: number;
        body: string;
    };
    handleReferentialIntegrityError(resource: string, id: string, relatedTables: string[], requestId: string, context?: Partial<ErrorContext>): {
        statusCode: number;
        body: string;
    };
    handleDatabaseError(operation: string, requestId: string, originalError: Error, context?: Partial<ErrorContext>): {
        statusCode: number;
        body: string;
    };
    handleInternalError(requestId: string, originalError: Error, context?: Partial<ErrorContext>): {
        statusCode: number;
        body: string;
    };
    createSuccessResponse<T>(data: T, requestId: string, message?: string): ApiSuccessResponse<T>;
    createPaginatedResponse<T>(items: T[], count: number, requestId: string, totalCount?: number, lastEvaluatedKey?: string): PaginatedResponse<T>;
    formatSuccessResponse<T>(data: T, requestId: string, message?: string): {
        statusCode: number;
        body: string;
    };
    formatPaginatedResponse<T>(items: T[], count: number, requestId: string, totalCount?: number, lastEvaluatedKey?: string): {
        statusCode: number;
        body: string;
    };
}
export declare const createErrorHandler: (service: string) => ErrorHandler;
export declare const getCorsHeaders: () => {
    'Access-Control-Allow-Origin': string;
    'Access-Control-Allow-Headers': string;
    'Access-Control-Allow-Methods': string;
    'Content-Type': string;
};
export declare const withCorsHeaders: (response: {
    statusCode: number;
    body: string;
}) => {
    headers: {
        'Access-Control-Allow-Origin': string;
        'Access-Control-Allow-Headers': string;
        'Access-Control-Allow-Methods': string;
        'Content-Type': string;
    };
    statusCode: number;
    body: string;
};
//# sourceMappingURL=index.d.ts.map