"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DatabaseOperationLogger = exports.DatabaseOperationType = void 0;
exports.getDatabaseOperationLogger = getDatabaseOperationLogger;
const logger_1 = require("../shared/logger");
/**
 * Database operation types
 */
var DatabaseOperationType;
(function (DatabaseOperationType) {
    DatabaseOperationType["CREATE"] = "CREATE";
    DatabaseOperationType["READ"] = "READ";
    DatabaseOperationType["UPDATE"] = "UPDATE";
    DatabaseOperationType["DELETE"] = "DELETE";
    DatabaseOperationType["QUERY"] = "QUERY";
    DatabaseOperationType["TRANSACTION"] = "TRANSACTION";
    DatabaseOperationType["BATCH"] = "BATCH";
})(DatabaseOperationType || (exports.DatabaseOperationType = DatabaseOperationType = {}));
/**
 * Database operation logger for Prisma operations
 * Provides consistent logging for all database operations with performance metrics
 */
class DatabaseOperationLogger {
    constructor(service = 'DatabaseOperations') {
        this.performanceMonitor = null;
        this.logger = new logger_1.Logger(service);
    }
    /**
     * Start logging a database operation
     */
    startOperation(operation, model, context) {
        const operationContext = {
            ...context,
            operation: `db_${operation.toLowerCase()}`,
            model,
        };
        this.performanceMonitor = new logger_1.PerformanceMonitor(this.logger, `${operation}_${model}`, operationContext);
        return this.performanceMonitor;
    }
    /**
     * Log successful database operation
     */
    logSuccess(operation, model, duration, rowsAffected, context) {
        const logContext = {
            ...context,
            operation: `db_${operation.toLowerCase()}`,
            model,
            duration,
            success: true,
            ...(rowsAffected !== undefined && { rowsAffected }),
        };
        this.logger.info(`Database ${operation} on ${model} completed successfully in ${duration}ms`, logContext);
    }
    /**
     * Log failed database operation
     */
    logError(operation, model, duration, error, context) {
        const logContext = {
            ...context,
            operation: `db_${operation.toLowerCase()}`,
            model,
            duration,
            success: false,
            errorCode: error.code,
            errorMessage: error.message,
        };
        this.logger.error(`Database ${operation} on ${model} failed after ${duration}ms`, logContext, error);
    }
    /**
     * Log query performance metrics
     */
    logQueryMetrics(query, duration, rowsReturned, context) {
        const logContext = {
            ...context,
            operation: 'db_query',
            duration,
            ...(rowsReturned !== undefined && { rowsReturned }),
            queryLength: query.length,
        };
        // Log slow queries at WARN level
        if (duration > 1000) {
            this.logger.warn(`Slow query detected: ${duration}ms - ${query.substring(0, 100)}...`, logContext);
        }
        else {
            this.logger.debug(`Query executed in ${duration}ms`, logContext);
        }
    }
    /**
     * Log connection pool metrics
     */
    logConnectionPoolMetrics(activeConnections, idleConnections, totalConnections, context) {
        const logContext = {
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
    logTransactionStart(transactionId, context) {
        const logContext = {
            ...context,
            operation: 'db_transaction_start',
            transactionId,
        };
        this.logger.info(`Transaction started: ${transactionId}`, logContext);
    }
    /**
     * Log transaction commit
     */
    logTransactionCommit(transactionId, duration, context) {
        const logContext = {
            ...context,
            operation: 'db_transaction_commit',
            transactionId,
            duration,
        };
        this.logger.info(`Transaction committed: ${transactionId} in ${duration}ms`, logContext);
    }
    /**
     * Log transaction rollback
     */
    logTransactionRollback(transactionId, duration, reason, context) {
        const logContext = {
            ...context,
            operation: 'db_transaction_rollback',
            transactionId,
            duration,
            reason,
        };
        this.logger.warn(`Transaction rolled back: ${transactionId} after ${duration}ms`, logContext);
    }
    /**
     * Log batch operation
     */
    logBatchOperation(operation, model, itemCount, duration, success, context) {
        const logContext = {
            ...context,
            operation: `db_batch_${operation.toLowerCase()}`,
            model,
            itemCount,
            duration,
            success,
            itemsPerSecond: Math.round((itemCount / duration) * 1000),
        };
        if (success) {
            this.logger.info(`Batch ${operation} on ${model}: ${itemCount} items in ${duration}ms`, logContext);
        }
        else {
            this.logger.error(`Batch ${operation} on ${model} failed: ${itemCount} items in ${duration}ms`, logContext);
        }
    }
    /**
     * Log data validation
     */
    logDataValidation(model, isValid, errors, context) {
        const logContext = {
            ...context,
            operation: 'db_validation',
            model,
            isValid,
            ...(errors && { errors, errorCount: errors.length }),
        };
        if (isValid) {
            this.logger.debug(`Data validation passed for ${model}`, logContext);
        }
        else {
            this.logger.warn(`Data validation failed for ${model}`, logContext);
        }
    }
    /**
     * Log constraint violation
     */
    logConstraintViolation(model, constraint, value, context) {
        const logContext = {
            ...context,
            operation: 'db_constraint_violation',
            model,
            constraint,
            value: typeof value === 'object' ? JSON.stringify(value) : value,
        };
        this.logger.warn(`Constraint violation on ${model}: ${constraint}`, logContext);
    }
    /**
     * Log connection error
     */
    logConnectionError(error, context) {
        const logContext = {
            ...context,
            operation: 'db_connection_error',
            errorCode: error.code,
            errorMessage: error.message,
        };
        this.logger.error('Database connection error', logContext, error);
    }
    /**
     * Log authentication error
     */
    logAuthenticationError(reason, context) {
        const logContext = {
            ...context,
            operation: 'db_authentication_error',
            reason,
        };
        this.logger.error('Database authentication failed', logContext);
    }
    /**
     * Log SSL/TLS connection
     */
    logSSLConnection(protocol, cipher, context) {
        const logContext = {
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
    getLogger() {
        return this.logger;
    }
}
exports.DatabaseOperationLogger = DatabaseOperationLogger;
/**
 * Create a singleton instance of DatabaseOperationLogger
 */
let dbOperationLogger;
function getDatabaseOperationLogger() {
    if (!dbOperationLogger) {
        dbOperationLogger = new DatabaseOperationLogger();
    }
    return dbOperationLogger;
}
//# sourceMappingURL=database-operation-logger.js.map