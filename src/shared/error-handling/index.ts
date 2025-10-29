/**
 * Centralized Error Handling System
 * 
 * Provides consistent error responses, HTTP status codes, and error logging
 * across all Lambda functions in the telehealth platform.
 */

import { createLogger, Logger, LogContext } from '../logger';

export enum ErrorType {
  VALIDATION_ERROR = 'VALIDATION_ERROR',
  NOT_FOUND = 'NOT_FOUND',
  DUPLICATE_ERROR = 'DUPLICATE_ERROR',
  REFERENTIAL_INTEGRITY_ERROR = 'REFERENTIAL_INTEGRITY_ERROR',
  DATABASE_ERROR = 'DATABASE_ERROR',
  AUTHENTICATION_ERROR = 'AUTHENTICATION_ERROR',
  AUTHORIZATION_ERROR = 'AUTHORIZATION_ERROR',
  RATE_LIMIT_ERROR = 'RATE_LIMIT_ERROR',
  INTERNAL_SERVER_ERROR = 'INTERNAL_SERVER_ERROR',
  BAD_REQUEST = 'BAD_REQUEST',
  CONFLICT = 'CONFLICT',
  SERVICE_UNAVAILABLE = 'SERVICE_UNAVAILABLE'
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

export class ErrorHandler {
  private logger: Logger;
  private service: string;

  constructor(service: string) {
    this.service = service;
    this.logger = createLogger(service);
  }

  private getHttpStatusCode(errorType: ErrorType): number {
    const statusMap: Record<ErrorType, number> = {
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

  private createErrorResponse(
    errorType: ErrorType,
    message: string,
    requestId: string,
    details?: any
  ): ApiErrorResponse {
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

  private logError(
    errorType: ErrorType,
    message: string,
    context: ErrorContext,
    originalError?: Error
  ): void {
    const logContext: ErrorContext = {
      ...context,
      service: this.service,
      errorType,
      statusCode: this.getHttpStatusCode(errorType),
    };

    this.logger.error(message, logContext, originalError);
  }

  public handleValidationError(
    errors: string[],
    requestId: string,
    context: Partial<ErrorContext> = {}
  ): { statusCode: number; body: string } {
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

  public handleNotFoundError(
    resource: string,
    id: string,
    requestId: string,
    context: Partial<ErrorContext> = {}
  ): { statusCode: number; body: string } {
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

  public handleDuplicateError(
    resource: string,
    field: string,
    requestId: string,
    context: Partial<ErrorContext> = {}
  ): { statusCode: number; body: string } {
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

  public handleReferentialIntegrityError(
    resource: string,
    id: string,
    relatedTables: string[],
    requestId: string,
    context: Partial<ErrorContext> = {}
  ): { statusCode: number; body: string } {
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

  public handleDatabaseError(
    operation: string,
    requestId: string,
    originalError: Error,
    context: Partial<ErrorContext> = {}
  ): { statusCode: number; body: string } {
    const errorType = ErrorType.DATABASE_ERROR;
    const message = `Database operation failed: ${operation}`;
    
    this.logError(errorType, message, {
      ...context,
      service: this.service,
      operation,
      requestId,
    }, originalError);

    const response = this.createErrorResponse(
      errorType,
      'A database error occurred',
      requestId,
      process.env.NODE_ENV === 'development' ? originalError.message : undefined
    );

    return {
      statusCode: this.getHttpStatusCode(errorType),
      body: JSON.stringify(response),
    };
  }

  public handleInternalError(
    requestId: string,
    originalError: Error,
    context: Partial<ErrorContext> = {}
  ): { statusCode: number; body: string } {
    const errorType = ErrorType.INTERNAL_SERVER_ERROR;
    const message = 'An internal server error occurred';
    
    this.logError(errorType, message, {
      ...context,
      service: this.service,
      operation: context.operation || 'unknown',
      requestId,
    }, originalError);

    const response = this.createErrorResponse(
      errorType,
      message,
      requestId,
      process.env.NODE_ENV === 'development' ? originalError.message : undefined
    );

    return {
      statusCode: this.getHttpStatusCode(errorType),
      body: JSON.stringify(response),
    };
  }

  public createSuccessResponse<T>(
    data: T,
    requestId: string,
    message?: string
  ): ApiSuccessResponse<T> {
    return {
      success: true,
      data,
      message,
      requestId,
      timestamp: new Date().toISOString(),
    };
  }

  public createPaginatedResponse<T>(
    items: T[],
    count: number,
    requestId: string,
    totalCount?: number,
    lastEvaluatedKey?: string
  ): PaginatedResponse<T> {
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

  public formatSuccessResponse<T>(
    data: T,
    requestId: string,
    message?: string
  ): { statusCode: number; body: string } {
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

  public formatPaginatedResponse<T>(
    items: T[],
    count: number,
    requestId: string,
    totalCount?: number,
    lastEvaluatedKey?: string
  ): { statusCode: number; body: string } {
    const response = this.createPaginatedResponse(
      items,
      count,
      requestId,
      totalCount,
      lastEvaluatedKey
    );
    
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

// Utility function to create service-specific error handlers
export const createErrorHandler = (service: string): ErrorHandler => {
  return new ErrorHandler(service);
};

// Common CORS headers for all responses
export const getCorsHeaders = () => ({
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token',
  'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
  'Content-Type': 'application/json',
});

// Wrapper function to add CORS headers to any response
export const withCorsHeaders = (response: { statusCode: number; body: string }) => ({
  ...response,
  headers: getCorsHeaders(),
});