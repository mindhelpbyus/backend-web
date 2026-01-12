import { Logger, LogContext, PerformanceMonitor } from '../shared/logger';

/**
 * Database operation types
 */
export enum DatabaseOperationType {
  CREATE = 'CREATE',
  READ = 'READ',
  UPDATE = 'UPDATE',
  DELETE = 'DELETE',
  QUERY = 'QUERY',
  TRANSACTION = 'TRANSACTION',
  BATCH = 'BATCH',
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
export class DatabaseOperationLogger {
  private logger: Logger;
  private performanceMonitor: PerformanceMonitor | null = null;

  constructor(service: string = 'DatabaseOperations') {
    this.logger = new Logger(service);
  }

  /**
   * Start logging a database operation
   */
  startOperation(
    operation: DatabaseOperationType,
    model: string,
    context?: LogContext
  ): PerformanceMonitor {
    const operationContext = {
      ...context,
      operation: `db_${operation.toLowerCase()}`,
      model,
    };

    this.performanceMonitor = new PerformanceMonitor(
      this.logger,
      `${operation}_${model}`,
      operationContext
    );

    return this.performanceMonitor;
  }

  /**
   * Log successful database operation
   */
  logSuccess(
    operation: DatabaseOperationType,
    model: string,
    duration: number,
    rowsAffected?: number,
    context?: LogContext
  ): void {
    const logContext: LogContext = {
      ...context,
      operation: `db_${operation.toLowerCase()}`,
      model,
      duration,
      success: true,
      ...(rowsAffected !== undefined && { rowsAffected }),
    };

    this.logger.info(
      `Database ${operation} on ${model} completed successfully in ${duration}ms`,
      logContext
    );
  }

  /**
   * Log failed database operation
   */
  logError(
    operation: DatabaseOperationType,
    model: string,
    duration: number,
    error: Error,
    context?: LogContext
  ): void {
    const logContext: LogContext = {
      ...context,
      operation: `db_${operation.toLowerCase()}`,
      model,
      duration,
      success: false,
      errorCode: (error as any).code,
      errorMessage: error.message,
    };

    this.logger.error(
      `Database ${operation} on ${model} failed after ${duration}ms`,
      logContext,
      error
    );
  }

  /**
   * Log query performance metrics
   */
  logQueryMetrics(
    query: string,
    duration: number,
    rowsReturned?: number,
    context?: LogContext
  ): void {
    const logContext: LogContext = {
      ...context,
      operation: 'db_query',
      duration,
      ...(rowsReturned !== undefined && { rowsReturned }),
      queryLength: query.length,
    };

    // Log slow queries at WARN level
    if (duration > 1000) {
      this.logger.warn(
        `Slow query detected: ${duration}ms - ${query.substring(0, 100)}...`,
        logContext
      );
    } else {
      this.logger.debug(`Query executed in ${duration}ms`, logContext);
    }
  }

  /**
   * Log connection pool metrics
   */
  logConnectionPoolMetrics(
    activeConnections: number,
    idleConnections: number,
    totalConnections: number,
    context?: LogContext
  ): void {
    const logContext: LogContext = {
      ...context,
      operation: 'db_connection_pool',
      activeConnections,
      idleConnections,
      totalConnections,
      utilizationPercent: Math.round((activeConnections / totalConnections) * 100),
    };

    this.logger.debug('Connection pool metrics', logContext);
  }

  /**
   * Log transaction start
   */
  logTransactionStart(transactionId: string, context?: LogContext): void {
    const logContext: LogContext = {
      ...context,
      operation: 'db_transaction_start',
      transactionId,
    };

    this.logger.info(`Transaction started: ${transactionId}`, logContext);
  }

  /**
   * Log transaction commit
   */
  logTransactionCommit(
    transactionId: string,
    duration: number,
    context?: LogContext
  ): void {
    const logContext: LogContext = {
      ...context,
      operation: 'db_transaction_commit',
      transactionId,
      duration,
    };

    this.logger.info(
      `Transaction committed: ${transactionId} in ${duration}ms`,
      logContext
    );
  }

  /**
   * Log transaction rollback
   */
  logTransactionRollback(
    transactionId: string,
    duration: number,
    reason?: string,
    context?: LogContext
  ): void {
    const logContext: LogContext = {
      ...context,
      operation: 'db_transaction_rollback',
      transactionId,
      duration,
      reason,
    };

    this.logger.warn(
      `Transaction rolled back: ${transactionId} after ${duration}ms`,
      logContext
    );
  }

  /**
   * Log batch operation
   */
  logBatchOperation(
    operation: DatabaseOperationType,
    model: string,
    itemCount: number,
    duration: number,
    success: boolean,
    context?: LogContext
  ): void {
    const logContext: LogContext = {
      ...context,
      operation: `db_batch_${operation.toLowerCase()}`,
      model,
      itemCount,
      duration,
      success,
      itemsPerSecond: Math.round((itemCount / duration) * 1000),
    };

    if (success) {
      this.logger.info(
        `Batch ${operation} on ${model}: ${itemCount} items in ${duration}ms`,
        logContext
      );
    } else {
      this.logger.error(
        `Batch ${operation} on ${model} failed: ${itemCount} items in ${duration}ms`,
        logContext
      );
    }
  }

  /**
   * Log data validation
   */
  logDataValidation(
    model: string,
    isValid: boolean,
    errors?: string[],
    context?: LogContext
  ): void {
    const logContext: LogContext = {
      ...context,
      operation: 'db_validation',
      model,
      isValid,
      ...(errors && { errors, errorCount: errors.length }),
    };

    if (isValid) {
      this.logger.debug(`Data validation passed for ${model}`, logContext);
    } else {
      this.logger.warn(`Data validation failed for ${model}`, logContext);
    }
  }

  /**
   * Log constraint violation
   */
  logConstraintViolation(
    model: string,
    constraint: string,
    value: any,
    context?: LogContext
  ): void {
    const logContext: LogContext = {
      ...context,
      operation: 'db_constraint_violation',
      model,
      constraint,
      value: typeof value === 'object' ? JSON.stringify(value) : value,
    };

    this.logger.warn(
      `Constraint violation on ${model}: ${constraint}`,
      logContext
    );
  }

  /**
   * Log connection error
   */
  logConnectionError(
    error: Error,
    context?: LogContext
  ): void {
    const logContext: LogContext = {
      ...context,
      operation: 'db_connection_error',
      errorCode: (error as any).code,
      errorMessage: error.message,
    };

    this.logger.error('Database connection error', logContext, error);
  }

  /**
   * Log authentication error
   */
  logAuthenticationError(
    reason: string,
    context?: LogContext
  ): void {
    const logContext: LogContext = {
      ...context,
      operation: 'db_authentication_error',
      reason,
    };

    this.logger.error('Database authentication failed', logContext);
  }

  /**
   * Log SSL/TLS connection
   */
  logSSLConnection(
    protocol: string,
    cipher: string,
    context?: LogContext
  ): void {
    const logContext: LogContext = {
      ...context,
      operation: 'db_ssl_connection',
      protocol,
      cipher,
    };

    this.logger.info('Secure database connection established', logContext);
  }

  /**
   * Get logger instance for direct use
   */
  getLogger(): Logger {
    return this.logger;
  }
}

/**
 * Create a singleton instance of DatabaseOperationLogger
 */
let dbOperationLogger: DatabaseOperationLogger;

export function getDatabaseOperationLogger(): DatabaseOperationLogger {
  if (!dbOperationLogger) {
    dbOperationLogger = new DatabaseOperationLogger();
  }
  return dbOperationLogger;
}
