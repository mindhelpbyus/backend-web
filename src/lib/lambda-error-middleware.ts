/**
 * Lambda Error Handling Middleware
 * 
 * Provides centralized error handling, logging, and response formatting for Lambda functions.
 * Handles all error types with appropriate HTTP status codes and error messages.
 */

import { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from 'aws-lambda';
import { Logger } from '../shared/logger';
import { PrismaErrorHandler, PrismaErrorContext } from './prisma-error-handler';
import { createErrorHandler, ErrorType } from '../shared/error-handling';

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
export class LambdaErrorMiddleware {
  private logger: Logger;
  private prismaErrorHandler: PrismaErrorHandler;
  private sharedErrorHandler: any;
  private serviceName: string;

  constructor(logger: Logger, serviceName: string) {
    this.logger = logger;
    this.serviceName = serviceName;
    this.prismaErrorHandler = new PrismaErrorHandler(logger);
    this.sharedErrorHandler = createErrorHandler(serviceName);
  }

  /**
   * Extract context from Lambda event
   */
  extractContext(event: APIGatewayProxyEventV2, operation: string): LambdaErrorContext {
    return {
      requestId: (event.requestContext as any).requestId || 'unknown',
      path: event.rawPath || '/',
      method: (event.requestContext as any).http?.method || 'UNKNOWN',
      userAgent: event.headers?.['user-agent'],
      sourceIp: (event.requestContext as any).http?.sourceIp,
      operation,
    };
  }

  /**
   * Handle database errors
   */
  handleDatabaseError(
    error: any,
    context: LambdaErrorContext,
    table?: string
  ): LambdaErrorResponse {
    const prismaContext: PrismaErrorContext = {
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
  handleValidationError(
    errors: string[],
    context: LambdaErrorContext
  ): LambdaErrorResponse {
    this.logger.warn('Validation error', {
      requestId: context.requestId,
      operation: context.operation,
      errors,
    });

    const response = this.sharedErrorHandler.handleValidationError(
      errors,
      context.requestId,
      {
        operation: context.operation,
        path: context.path,
      }
    );

    return {
      statusCode: response.statusCode,
      body: response.body,
      headers: this.getCorsHeaders(),
    };
  }

  /**
   * Handle not found errors
   */
  handleNotFoundError(
    resource: string,
    id: string,
    context: LambdaErrorContext
  ): LambdaErrorResponse {
    this.logger.warn('Resource not found', {
      requestId: context.requestId,
      operation: context.operation,
      resource,
      id,
    });

    const response = this.sharedErrorHandler.handleNotFoundError(
      resource,
      id,
      context.requestId,
      {
        operation: context.operation,
        path: context.path,
      }
    );

    return {
      statusCode: response.statusCode,
      body: response.body,
      headers: this.getCorsHeaders(),
    };
  }

  /**
   * Handle duplicate errors
   */
  handleDuplicateError(
    resource: string,
    field: string,
    context: LambdaErrorContext
  ): LambdaErrorResponse {
    this.logger.warn('Duplicate entry', {
      requestId: context.requestId,
      operation: context.operation,
      resource,
      field,
    });

    const response = this.sharedErrorHandler.handleDuplicateError(
      resource,
      field,
      context.requestId,
      {
        operation: context.operation,
        path: context.path,
      }
    );

    return {
      statusCode: response.statusCode,
      body: response.body,
      headers: this.getCorsHeaders(),
    };
  }

  /**
   * Handle referential integrity errors
   */
  handleReferentialIntegrityError(
    resource: string,
    id: string,
    relatedTables: string[],
    context: LambdaErrorContext
  ): LambdaErrorResponse {
    this.logger.warn('Referential integrity violation', {
      requestId: context.requestId,
      operation: context.operation,
      resource,
      id,
      relatedTables,
    });

    const response = this.sharedErrorHandler.handleReferentialIntegrityError(
      resource,
      id,
      relatedTables,
      context.requestId,
      {
        operation: context.operation,
        path: context.path,
      }
    );

    return {
      statusCode: response.statusCode,
      body: response.body,
      headers: this.getCorsHeaders(),
    };
  }

  /**
   * Handle internal server errors
   */
  handleInternalError(
    error: Error,
    context: LambdaErrorContext
  ): LambdaErrorResponse {
    this.logger.error('Internal server error', {
      requestId: context.requestId,
      operation: context.operation,
      path: context.path,
      method: context.method,
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
    });

    const response = this.sharedErrorHandler.handleInternalError(
      context.requestId,
      error,
      {
        operation: context.operation,
        path: context.path,
        method: context.method,
      }
    );

    return {
      statusCode: response.statusCode,
      body: response.body,
      headers: this.getCorsHeaders(),
    };
  }

  /**
   * Handle authorization errors
   */
  handleAuthorizationError(
    context: LambdaErrorContext
  ): LambdaErrorResponse {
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
  handleRateLimitError(
    context: LambdaErrorContext,
    retryAfter?: number
  ): LambdaErrorResponse {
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
  private formatErrorResponse(
    errorResponse: any,
    context: LambdaErrorContext
  ): LambdaErrorResponse {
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
  private getCorsHeaders(): Record<string, string> {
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
  private isConnectionError(error: any): boolean {
    const errorMessage = error instanceof Error ? error.message : String(error);
    const errorCode = error?.code;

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

    return connectionErrorPatterns.some(
      (pattern) =>
        errorMessage.toLowerCase().includes(pattern.toLowerCase()) ||
        errorCode?.toString().includes(pattern)
    );
  }

  /**
   * Check if error is retryable
   */
  isErrorRetryable(error: any): boolean {
    return this.prismaErrorHandler.isRetryable(error);
  }

  /**
   * Get retry delay
   */
  getRetryDelay(attemptNumber: number): number {
    return this.prismaErrorHandler.getRetryDelay(attemptNumber);
  }
}

/**
 * Factory function to create Lambda error middleware
 */
export const createLambdaErrorMiddleware = (
  logger: Logger,
  serviceName: string
): LambdaErrorMiddleware => {
  return new LambdaErrorMiddleware(logger, serviceName);
};

/**
 * Wrapper function for Lambda handlers with error handling
 */
export const withErrorHandling = (
  handler: (event: APIGatewayProxyEventV2) => Promise<APIGatewayProxyResultV2>,
  logger: Logger,
  serviceName: string
) => {
  const errorMiddleware = createLambdaErrorMiddleware(logger, serviceName);

  return async (event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> => {
    const context = errorMiddleware.extractContext(event, 'handler');

    try {
      return await handler(event);
    } catch (error) {
      const errorResponse = errorMiddleware.handleInternalError(
        error instanceof Error ? error : new Error(String(error)),
        context
      );

      return {
        statusCode: errorResponse.statusCode,
        body: errorResponse.body,
        headers: errorResponse.headers,
      };
    }
  };
};
