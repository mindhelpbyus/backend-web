/**
 * Prisma-Specific Error Handler
 *
 * Handles Prisma and database-specific errors with appropriate HTTP status codes,
 * error messages, and logging context. Provides resilience patterns for connection
 * errors, constraint violations, and data integrity issues.
 */
import { Logger } from '../shared/logger';
export declare enum PrismaErrorCode {
    UNIQUE_CONSTRAINT_FAILED = "P2002",
    FOREIGN_KEY_CONSTRAINT_FAILED = "P2003",
    REQUIRED_RELATION_VIOLATION = "P2014",
    REQUIRED_FIELD_MISSING = "P2011",
    RECORD_NOT_FOUND = "P2025",
    OPERATION_FAILED = "P2026",
    INVALID_QUERY = "P2030",
    TRANSACTION_CONFLICT = "P2034"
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
export declare class PrismaErrorHandler {
    private logger;
    constructor(logger: Logger);
    /**
     * Handle Prisma-specific errors and return appropriate HTTP response
     */
    handlePrismaError(error: any, context: PrismaErrorContext): ErrorResponse;
    /**
     * Handle known Prisma request errors (P2000-P2034)
     */
    private handleKnownRequestError;
    /**
     * Handle unique constraint violations (P2002)
     * Occurs when trying to create/update with duplicate unique field
     */
    private handleUniqueConstraintError;
    /**
     * Handle foreign key constraint violations (P2003)
     * Occurs when referencing non-existent parent record
     */
    private handleForeignKeyConstraintError;
    /**
     * Handle required relation violations (P2014)
     * Occurs when trying to delete parent with dependent children
     */
    private handleRequiredRelationError;
    /**
     * Handle required field missing (P2011)
     * Occurs when required field is not provided
     */
    private handleRequiredFieldError;
    /**
     * Handle record not found (P2025)
     * Occurs when trying to access non-existent record
     */
    private handleRecordNotFoundError;
    /**
     * Handle transaction conflicts (P2034)
     * Occurs when transaction conflicts with concurrent operations
     */
    private handleTransactionConflictError;
    /**
     * Handle generic Prisma errors
     */
    private handleGenericPrismaError;
    /**
     * Handle Prisma validation errors
     */
    private handleValidationError;
    /**
     * Handle Prisma runtime panics
     */
    private handleRustPanicError;
    /**
     * Handle generic database errors (non-Prisma)
     */
    private handleGenericDatabaseError;
    /**
     * Handle connection errors
     */
    handleConnectionError(error: any, context: PrismaErrorContext): ErrorResponse;
    /**
     * Check if error is retryable
     */
    isRetryable(error: any): boolean;
    /**
     * Get retry delay in milliseconds with exponential backoff
     */
    getRetryDelay(attemptNumber: number): number;
}
/**
 * Factory function to create Prisma error handler
 */
export declare const createPrismaErrorHandler: (logger: Logger) => PrismaErrorHandler;
