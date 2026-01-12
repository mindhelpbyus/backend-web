/**
 * Prisma-Specific Error Handler
 * 
 * Handles Prisma and database-specific errors with appropriate HTTP status codes,
 * error messages, and logging context. Provides resilience patterns for connection
 * errors, constraint violations, and data integrity issues.
 */

import { Logger } from '../shared/logger';
import { PrismaClientKnownRequestError, PrismaClientValidationError, PrismaClientRustPanicError } from '@prisma/client/runtime/library';

export enum PrismaErrorCode {
  // Prisma-specific error codes
  UNIQUE_CONSTRAINT_FAILED = 'P2002',
  FOREIGN_KEY_CONSTRAINT_FAILED = 'P2003',
  REQUIRED_RELATION_VIOLATION = 'P2014',
  REQUIRED_FIELD_MISSING = 'P2011',
  RECORD_NOT_FOUND = 'P2025',
  OPERATION_FAILED = 'P2026',
  INVALID_QUERY = 'P2030',
  TRANSACTION_CONFLICT = 'P2034',
}

export interface PrismaErrorContext {
  operation: string;
  table?: string;
  userId?: string;
  requestId?: string;
  details?: Record<string, any>;
}

export interface ErrorResponse {
  statusCode: number;
  errorCode: string;
  message: string;
  details?: Record<string, any>;
  timestamp: string;
  requestId?: string;
}

export class PrismaErrorHandler {
  private logger: Logger;

  constructor(logger: Logger) {
    this.logger = logger;
  }

  /**
   * Handle Prisma-specific errors and return appropriate HTTP response
   */
  public handlePrismaError(
    error: any,
    context: PrismaErrorContext
  ): ErrorResponse {
    // Check for Prisma error code (works for both real and mock errors)
    if (error?.code && typeof error.code === 'string' && error.code.startsWith('P')) {
      return this.handleKnownRequestError(error, context);
    }

    // Handle known Prisma request errors
    if (error instanceof PrismaClientKnownRequestError) {
      return this.handleKnownRequestError(error, context);
    }

    // Handle Prisma validation errors
    if (error instanceof PrismaClientValidationError) {
      return this.handleValidationError(error, context);
    }

    // Handle Prisma runtime panics
    if (error instanceof PrismaClientRustPanicError) {
      return this.handleRustPanicError(error, context);
    }

    // Handle generic database errors
    return this.handleGenericDatabaseError(error, context);
  }

  /**
   * Handle known Prisma request errors (P2000-P2034)
   */
  private handleKnownRequestError(
    error: PrismaClientKnownRequestError,
    context: PrismaErrorContext
  ): ErrorResponse {
    const code = error.code as PrismaErrorCode;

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
  private handleUniqueConstraintError(
    error: PrismaClientKnownRequestError,
    context: PrismaErrorContext
  ): ErrorResponse {
    const target = (error.meta?.target as string[]) || [];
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
  private handleForeignKeyConstraintError(
    error: PrismaClientKnownRequestError,
    context: PrismaErrorContext
  ): ErrorResponse {
    const relationName = (error.meta?.relation_name as string) || 'unknown';
    const fieldName = (error.meta?.field_name as string) || 'unknown';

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
  private handleRequiredRelationError(
    error: PrismaClientKnownRequestError,
    context: PrismaErrorContext
  ): ErrorResponse {
    const relationName = (error.meta?.relation_name as string) || 'unknown';
    const modelName = (error.meta?.model_name as string) || 'unknown';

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
  private handleRequiredFieldError(
    error: PrismaClientKnownRequestError,
    context: PrismaErrorContext
  ): ErrorResponse {
    const fieldName = (error.meta?.field_name as string) || 'unknown';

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
  private handleRecordNotFoundError(
    error: PrismaClientKnownRequestError,
    context: PrismaErrorContext
  ): ErrorResponse {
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
  private handleTransactionConflictError(
    error: PrismaClientKnownRequestError,
    context: PrismaErrorContext
  ): ErrorResponse {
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
  private handleGenericPrismaError(
    error: PrismaClientKnownRequestError,
    context: PrismaErrorContext
  ): ErrorResponse {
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
  private handleValidationError(
    error: PrismaClientValidationError,
    context: PrismaErrorContext
  ): ErrorResponse {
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
  private handleRustPanicError(
    error: PrismaClientRustPanicError,
    context: PrismaErrorContext
  ): ErrorResponse {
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
  private handleGenericDatabaseError(
    error: any,
    context: PrismaErrorContext
  ): ErrorResponse {
    const errorMessage = error instanceof Error ? error.message : String(error);

    this.logger.error('Generic database error', {
      operation: context.operation,
      table: context.table,
      requestId: context.requestId,
      errorMessage,
      errorType: error?.constructor?.name,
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
  public handleConnectionError(
    error: any,
    context: PrismaErrorContext
  ): ErrorResponse {
    const errorMessage = error instanceof Error ? error.message : String(error);

    this.logger.error('Database connection error', {
      operation: context.operation,
      requestId: context.requestId,
      errorMessage,
      errorType: error?.code || error?.constructor?.name,
    });

    // Determine if it's a timeout or connection refused
    const isTimeout = errorMessage.includes('timeout') || errorMessage.includes('ETIMEDOUT');
    const isConnectionRefused = errorMessage.includes('ECONNREFUSED') || errorMessage.includes('connection refused');
    const isSSLError = errorMessage.includes('SSL') || errorMessage.includes('certificate');

    let message = 'Database connection failed';
    let details: Record<string, any> = { ...context.details };

    if (isTimeout) {
      message = 'Database connection timeout';
      details.suggestion = 'The database is not responding. Please try again later.';
    } else if (isConnectionRefused) {
      message = 'Database connection refused';
      details.suggestion = 'The database server is not available. Please check the connection configuration.';
    } else if (isSSLError) {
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
  public isRetryable(error: any): boolean {
    // Check for Prisma error code (works for both real and mock errors)
    if (error?.code === PrismaErrorCode.TRANSACTION_CONFLICT) {
      return true;
    }

    if (error instanceof PrismaClientKnownRequestError) {
      // Transaction conflicts can be retried
      if (error.code === PrismaErrorCode.TRANSACTION_CONFLICT) {
        return true;
      }
    }

    // Connection errors are retryable
    const errorMessage = error instanceof Error ? error.message : String(error);
    if (
      errorMessage.includes('timeout') ||
      errorMessage.includes('ETIMEDOUT') ||
      errorMessage.includes('ECONNREFUSED') ||
      errorMessage.includes('ENOTFOUND')
    ) {
      return true;
    }

    return false;
  }

  /**
   * Get retry delay in milliseconds with exponential backoff
   */
  public getRetryDelay(attemptNumber: number): number {
    // Exponential backoff: 100ms, 200ms, 400ms, 800ms, 1600ms (max 5 seconds)
    const delay = Math.min(100 * Math.pow(2, attemptNumber - 1), 5000);
    // Add jitter to prevent thundering herd (max 10% of delay)
    const jitter = Math.random() * 0.1 * delay;
    return Math.floor(delay + jitter);
  }
}

/**
 * Factory function to create Prisma error handler
 */
export const createPrismaErrorHandler = (logger: Logger): PrismaErrorHandler => {
  return new PrismaErrorHandler(logger);
};
