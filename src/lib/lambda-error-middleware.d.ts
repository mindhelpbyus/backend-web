/**
 * Lambda Error Handling Middleware
 *
 * Provides centralized error handling, logging, and response formatting for Lambda functions.
 * Handles all error types with appropriate HTTP status codes and error messages.
 */
import { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from 'aws-lambda';
import { Logger } from '../shared/logger';
export interface LambdaErrorContext {
    requestId: string;
    path: string;
    method: string;
    userAgent?: string;
    sourceIp?: string;
    operation: string;
    userId?: string;
    resourceId?: string;
    details?: Record<string, any>;
}
export interface LambdaErrorResponse {
    statusCode: number;
    body: string;
    headers: Record<string, string>;
}
/**
 * Lambda error middleware for consistent error handling
 */
export declare class LambdaErrorMiddleware {
    private logger;
    private prismaErrorHandler;
    private sharedErrorHandler;
    private serviceName;
    constructor(logger: Logger, serviceName: string);
    /**
     * Extract context from Lambda event
     */
    extractContext(event: APIGatewayProxyEventV2, operation: string): LambdaErrorContext;
    /**
     * Handle database errors
     */
    handleDatabaseError(error: any, context: LambdaErrorContext, table?: string): LambdaErrorResponse;
    /**
     * Handle validation errors
     */
    handleValidationError(errors: string[], context: LambdaErrorContext): LambdaErrorResponse;
    /**
     * Handle not found errors
     */
    handleNotFoundError(resource: string, id: string, context: LambdaErrorContext): LambdaErrorResponse;
    /**
     * Handle duplicate errors
     */
    handleDuplicateError(resource: string, field: string, context: LambdaErrorContext): LambdaErrorResponse;
    /**
     * Handle referential integrity errors
     */
    handleReferentialIntegrityError(resource: string, id: string, relatedTables: string[], context: LambdaErrorContext): LambdaErrorResponse;
    /**
     * Handle internal server errors
     */
    handleInternalError(error: Error, context: LambdaErrorContext): LambdaErrorResponse;
    /**
     * Handle authorization errors
     */
    handleAuthorizationError(context: LambdaErrorContext): LambdaErrorResponse;
    /**
     * Handle rate limit errors
     */
    handleRateLimitError(context: LambdaErrorContext, retryAfter?: number): LambdaErrorResponse;
    /**
     * Format error response with CORS headers
     */
    private formatErrorResponse;
    /**
     * Get CORS headers
     */
    private getCorsHeaders;
    /**
     * Check if error is a connection error
     */
    private isConnectionError;
    /**
     * Check if error is retryable
     */
    isErrorRetryable(error: any): boolean;
    /**
     * Get retry delay
     */
    getRetryDelay(attemptNumber: number): number;
}
/**
 * Factory function to create Lambda error middleware
 */
export declare const createLambdaErrorMiddleware: (logger: Logger, serviceName: string) => LambdaErrorMiddleware;
/**
 * Wrapper function for Lambda handlers with error handling
 */
export declare const withErrorHandling: (handler: (event: APIGatewayProxyEventV2) => Promise<APIGatewayProxyResultV2>, logger: Logger, serviceName: string) => (event: APIGatewayProxyEventV2) => Promise<APIGatewayProxyResultV2>;
