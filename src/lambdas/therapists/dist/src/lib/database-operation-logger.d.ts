import { Logger, LogContext, PerformanceMonitor } from '../shared/logger';
/**
 * Database operation types
 */
export declare enum DatabaseOperationType {
    CREATE = "CREATE",
    READ = "READ",
    UPDATE = "UPDATE",
    DELETE = "DELETE",
    QUERY = "QUERY",
    TRANSACTION = "TRANSACTION",
    BATCH = "BATCH"
}
/**
 * Database operation metrics
 */
export interface DatabaseOperationMetrics {
    operation: DatabaseOperationType;
    model: string;
    duration: number;
    success: boolean;
    rowsAffected?: number;
    error?: Error;
    context?: LogContext;
}
/**
 * Database operation logger for Prisma operations
 * Provides consistent logging for all database operations with performance metrics
 */
export declare class DatabaseOperationLogger {
    private logger;
    private performanceMonitor;
    constructor(service?: string);
    /**
     * Start logging a database operation
     */
    startOperation(operation: DatabaseOperationType, model: string, context?: LogContext): PerformanceMonitor;
    /**
     * Log successful database operation
     */
    logSuccess(operation: DatabaseOperationType, model: string, duration: number, rowsAffected?: number, context?: LogContext): void;
    /**
     * Log failed database operation
     */
    logError(operation: DatabaseOperationType, model: string, duration: number, error: Error, context?: LogContext): void;
    /**
     * Log query performance metrics
     */
    logQueryMetrics(query: string, duration: number, rowsReturned?: number, context?: LogContext): void;
    /**
     * Log connection pool metrics
     */
    logConnectionPoolMetrics(activeConnections: number, idleConnections: number, totalConnections: number, context?: LogContext): void;
    /**
     * Log transaction start
     */
    logTransactionStart(transactionId: string, context?: LogContext): void;
    /**
     * Log transaction commit
     */
    logTransactionCommit(transactionId: string, duration: number, context?: LogContext): void;
    /**
     * Log transaction rollback
     */
    logTransactionRollback(transactionId: string, duration: number, reason?: string, context?: LogContext): void;
    /**
     * Log batch operation
     */
    logBatchOperation(operation: DatabaseOperationType, model: string, itemCount: number, duration: number, success: boolean, context?: LogContext): void;
    /**
     * Log data validation
     */
    logDataValidation(model: string, isValid: boolean, errors?: string[], context?: LogContext): void;
    /**
     * Log constraint violation
     */
    logConstraintViolation(model: string, constraint: string, value: any, context?: LogContext): void;
    /**
     * Log connection error
     */
    logConnectionError(error: Error, context?: LogContext): void;
    /**
     * Log authentication error
     */
    logAuthenticationError(reason: string, context?: LogContext): void;
    /**
     * Log SSL/TLS connection
     */
    logSSLConnection(protocol: string, cipher: string, context?: LogContext): void;
    /**
     * Get logger instance for direct use
     */
    getLogger(): Logger;
}
export declare function getDatabaseOperationLogger(): DatabaseOperationLogger;
//# sourceMappingURL=database-operation-logger.d.ts.map