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
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiZGF0YWJhc2Utb3BlcmF0aW9uLWxvZ2dlci5qcyIsInNvdXJjZVJvb3QiOiIiLCJzb3VyY2VzIjpbImRhdGFiYXNlLW9wZXJhdGlvbi1sb2dnZXIudHMiXSwibmFtZXMiOltdLCJtYXBwaW5ncyI6Ijs7O0FBOFdBLGdFQUtDO0FBblhELDZDQUEwRTtBQUUxRTs7R0FFRztBQUNILElBQVkscUJBUVg7QUFSRCxXQUFZLHFCQUFxQjtJQUMvQiwwQ0FBaUIsQ0FBQTtJQUNqQixzQ0FBYSxDQUFBO0lBQ2IsMENBQWlCLENBQUE7SUFDakIsMENBQWlCLENBQUE7SUFDakIsd0NBQWUsQ0FBQTtJQUNmLG9EQUEyQixDQUFBO0lBQzNCLHdDQUFlLENBQUE7QUFDakIsQ0FBQyxFQVJXLHFCQUFxQixxQ0FBckIscUJBQXFCLFFBUWhDO0FBZUQ7OztHQUdHO0FBQ0gsTUFBYSx1QkFBdUI7SUFJbEMsWUFBWSxVQUFrQixvQkFBb0I7UUFGMUMsdUJBQWtCLEdBQThCLElBQUksQ0FBQztRQUczRCxJQUFJLENBQUMsTUFBTSxHQUFHLElBQUksZUFBTSxDQUFDLE9BQU8sQ0FBQyxDQUFDO0lBQ3BDLENBQUM7SUFFRDs7T0FFRztJQUNILGNBQWMsQ0FDWixTQUFnQyxFQUNoQyxLQUFhLEVBQ2IsT0FBb0I7UUFFcEIsTUFBTSxnQkFBZ0IsR0FBRztZQUN2QixHQUFHLE9BQU87WUFDVixTQUFTLEVBQUUsTUFBTSxTQUFTLENBQUMsV0FBVyxFQUFFLEVBQUU7WUFDMUMsS0FBSztTQUNOLENBQUM7UUFFRixJQUFJLENBQUMsa0JBQWtCLEdBQUcsSUFBSSwyQkFBa0IsQ0FDOUMsSUFBSSxDQUFDLE1BQU0sRUFDWCxHQUFHLFNBQVMsSUFBSSxLQUFLLEVBQUUsRUFDdkIsZ0JBQWdCLENBQ2pCLENBQUM7UUFFRixPQUFPLElBQUksQ0FBQyxrQkFBa0IsQ0FBQztJQUNqQyxDQUFDO0lBRUQ7O09BRUc7SUFDSCxVQUFVLENBQ1IsU0FBZ0MsRUFDaEMsS0FBYSxFQUNiLFFBQWdCLEVBQ2hCLFlBQXFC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O0lBQ0QsT0FBTyxpQkFBaUIsQ0FBQztBQUMzQixDQUFDIiwic291cmNlc0NvbnRlbnQiOlsiaW1wb3J0IHsgTG9nZ2VyLCBMb2dDb250ZXh0LCBQZXJmb3JtYW5jZU1vbml0b3IgfSBmcm9tICcuLi9zaGFyZWQvbG9nZ2VyJztcblxuLyoqXG4gKiBEYXRhYmFzZSBvcGVyYXRpb24gdHlwZXNcbiAqL1xuZXhwb3J0IGVudW0gRGF0YWJhc2VPcGVyYXRpb25UeXBlIHtcbiAgQ1JFQVRFID0gJ0NSRUFURScsXG4gIFJFQUQgPSAnUkVBRCcsXG4gIFVQREFURSA9ICdVUERBVEUnLFxuICBERUxFVEUgPSAnREVMRVRFJyxcbiAgUVVFUlkgPSAnUVVFUlknLFxuICBUUkFOU0FDVElPTiA9ICdUUkFOU0FDVElPTicsXG4gIEJBVENIID0gJ0JBVENIJyxcbn1cblxuLyoqXG4gKiBEYXRhYmFzZSBvcGVyYXRpb24gbWV0cmljc1xuICovXG5leHBvcnQgaW50ZXJmYWNlIERhdGFiYXNlT3BlcmF0aW9uTWV0cmljcyB7XG4gIG9wZXJhdGlvbjogRGF0YWJhc2VPcGVyYXRpb25UeXBlO1xuICBtb2RlbDogc3RyaW5nO1xuICBkdXJhdGlvbjogbnVtYmVyO1xuICBzdWNjZXNzOiBib29sZWFuO1xuICByb3dzQWZmZWN0ZWQ/OiBudW1iZXI7XG4gIGVycm9yPzogRXJyb3I7XG4gIGNvbnRleHQ/OiBMb2dDb250ZXh0O1xufVxuXG4vKipcbiAqIERhdGFiYXNlIG9wZXJhdGlvbiBsb2dnZXIgZm9yIFByaXNtYSBvcGVyYXRpb25zXG4gKiBQcm92aWRlcyBjb25zaXN0ZW50IGxvZ2dpbmcgZm9yIGFsbCBkYXRhYmFzZSBvcGVyYXRpb25zIHdpdGggcGVyZm9ybWFuY2UgbWV0cmljc1xuICovXG5leHBvcnQgY2xhc3MgRGF0YWJhc2VPcGVyYXRpb25Mb2dnZXIge1xuICBwcml2YXRlIGxvZ2dlcjogTG9nZ2VyO1xuICBwcml2YXRlIHBlcmZvcm1hbmNlTW9uaXRvcjogUGVyZm9ybWFuY2VNb25pdG9yIHwgbnVsbCA9IG51bGw7XG5cbiAgY29uc3RydWN0b3Ioc2VydmljZTogc3RyaW5nID0gJ0RhdGFiYXNlT3BlcmF0aW9ucycpIHtcbiAgICB0aGlzLmxvZ2dlciA9IG5ldyBMb2dnZXIoc2VydmljZSk7XG4gIH1cblxuICAvKipcbiAgICogU3RhcnQgbG9nZ2luZyBhIGRhdGFiYXNlIG9wZXJhdGlvblxuICAgKi9cbiAgc3RhcnRPcGVyYXRpb24oXG4gICAgb3BlcmF0aW9uOiBEYXRhYmFzZU9wZXJhdGlvblR5cGUsXG4gICAgbW9kZWw6IHN0cmluZyxcbiAgICBjb250ZXh0PzogTG9nQ29udGV4dFxuICApOiBQZXJmb3JtYW5jZU1vbml0b3Ige1xuICAgIGNvbnN0IG9wZXJhdGlvbkNvbnRleHQgPSB7XG4gICAgICAuLi5jb250ZXh0LFxuICAgICAgb3BlcmF0aW9uOiBgZGJfJHtvcGVyYXRpb24udG9Mb3dlckNhc2UoKX1gLFxuICAgICAgbW9kZWwsXG4gICAgfTtcblxuICAgIHRoaXMucGVyZm9ybWFuY2VNb25pdG9yID0gbmV3IFBlcmZvcm1hbmNlTW9uaXRvcihcbiAgICAgIHRoaXMubG9nZ2VyLFxuICAgICAgYCR7b3BlcmF0aW9ufV8ke21vZGVsfWAsXG4gICAgICBvcGVyYXRpb25Db250ZXh0XG4gICAgKTtcblxuICAgIHJldHVybiB0aGlzLnBlcmZvcm1hbmNlTW9uaXRvcjtcbiAgfVxuXG4gIC8qKlxuICAgKiBMb2cgc3VjY2Vzc2Z1bCBkYXRhYmFzZSBvcGVyYXRpb25cbiAgICovXG4gIGxvZ1N1Y2Nlc3MoXG4gICAgb3BlcmF0aW9uOiBEYXRhYmFzZU9wZXJhdGlvblR5cGUsXG4gICAgbW9kZWw6IHN0cmluZyxcbiAgICBkdXJhdGlvbjogbnVtYmVyLFxuICAgIHJvd3NBZmZlY3RlZD86IG51bWJlcixcbiAgICBjb250ZXh0PzogTG9nQ29udGV4dFxuICApOiB2b2lkIHtcbiAgICBjb25zdCBsb2dDb250ZXh0OiBMb2dDb250ZXh0ID0ge1xuICAgICAgLi4uY29udGV4dCxcbiAgICAgIG9wZXJhdGlvbjogYGRiXyR7b3BlcmF0aW9uLnRvTG93ZXJDYXNlKCl9YCxcbiAgICAgIG1vZGVsLFxuICAgICAgZHVyYXRpb24sXG4gICAgICBzdWNjZXNzOiB0cnVlLFxuICAgICAgLi4uKHJvd3NBZmZlY3RlZCAhPT0gdW5kZWZpbmVkICYmIHsgcm93c0FmZmVjdGVkIH0pLFxuICAgIH07XG5cbiAgICB0aGlzLmxvZ2dlci5pbmZvKFxuICAgICAgYERhdGFiYXNlICR7b3BlcmF0aW9ufSBvbiAke21vZGVsfSBjb21wbGV0ZWQgc3VjY2Vzc2Z1bGx5IGluICR7ZHVyYXRpb259bXNgLFxuICAgICAgbG9nQ29udGV4dFxuICAgICk7XG4gIH1cblxuICAvKipcbiAgICogTG9nIGZhaWxlZCBkYXRhYmFzZSBvcGVyYXRpb25cbiAgICovXG4gIGxvZ0Vycm9yKFxuICAgIG9wZXJhdGlvbjogRGF0YWJhc2VPcGVyYXRpb25UeXBlLFxuICAgIG1vZGVsOiBzdHJpbmcsXG4gICAgZHVyYXRpb246IG51bWJlcixcbiAgICBlcnJvcjogRXJyb3IsXG4gICAgY29udGV4dD86IExvZ0NvbnRleHRcbiAgKTogdm9pZCB7XG4gICAgY29uc3QgbG9nQ29udGV4dDogTG9nQ29udGV4dCA9IHtcbiAgICAgIC4uLmNvbnRleHQsXG4gICAgICBvcGVyYXRpb246IGBkYl8ke29wZXJhdGlvbi50b0xvd2VyQ2FzZSgpfWAsXG4gICAgICBtb2RlbCxcbiAgICAgIGR1cmF0aW9uLFxuICAgICAgc3VjY2VzczogZmFsc2UsXG4gICAgICBlcnJvckNvZGU6IChlcnJvciBhcyBhbnkpLmNvZGUsXG4gICAgICBlcnJvck1lc3NhZ2U6IGVycm9yLm1lc3NhZ2UsXG4gICAgfTtcblxuICAgIHRoaXMubG9nZ2VyLmVycm9yKFxuICAgICAgYERhdGFiYXNlICR7b3BlcmF0aW9ufSBvbiAke21vZGVsfSBmYWlsZWQgYWZ0ZXIgJHtkdXJhdGlvbn1tc2AsXG4gICAgICBsb2dDb250ZXh0LFxuICAgICAgZXJyb3JcbiAgICApO1xuICB9XG5cbiAgLyoqXG4gICAqIExvZyBxdWVyeSBwZXJmb3JtYW5jZSBtZXRyaWNzXG4gICAqL1xuICBsb2dRdWVyeU1ldHJpY3MoXG4gICAgcXVlcnk6IHN0cmluZyxcbiAgICBkdXJhdGlvbjogbnVtYmVyLFxuICAgIHJvd3NSZXR1cm5lZD86IG51bWJlcixcbiAgICBjb250ZXh0PzogTG9nQ29udGV4dFxuICApOiB2b2lkIHtcbiAgICBjb25zdCBsb2dDb250ZXh0OiBMb2dDb250ZXh0ID0ge1xuICAgICAgLi4uY29udGV4dCxcbiAgICAgIG9wZXJhdGlvbjogJ2RiX3F1ZXJ5JyxcbiAgICAgIGR1cmF0aW9uLFxuICAgICAgLi4uKHJvd3NSZXR1cm5lZCAhPT0gdW5kZWZpbmVkICYmIHsgcm93c1JldHVybmVkIH0pLFxuICAgICAgcXVlcnlMZW5ndGg6IHF1ZXJ5Lmxlbmd0aCxcbiAgICB9O1xuXG4gICAgLy8gTG9nIHNsb3cgcXVlcmllcyBhdCBXQVJOIGxldmVsXG4gICAgaWYgKGR1cmF0aW9uID4gMTAwMCkge1xuICAgICAgdGhpcy5sb2dnZXIud2FybihcbiAgICAgICAgYFNsb3cgcXVlcnkgZGV0ZWN0ZWQ6ICR7ZHVyYXRpb259bXMgLSAke3F1ZXJ5LnN1YnN0cmluZygwLCAxMDApfS4uLmAsXG4gICAgICAgIGxvZ0NvbnRleHRcbiAgICAgICk7XG4gICAgfSBlbHNlIHtcbiAgICAgIHRoaXMubG9nZ2VyLmRlYnVnKGBRdWVyeSBleGVjdXRlZCBpbiAke2R1cmF0aW9ufW1zYCwgbG9nQ29udGV4dCk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIExvZyBjb25uZWN0aW9uIHBvb2wgbWV0cmljc1xuICAgKi9cbiAgbG9nQ29ubmVjdGlvblBvb2xNZXRyaWNzKFxuICAgIGFjdGl2ZUNvbm5lY3Rpb25zOiBudW1iZXIsXG4gICAgaWRsZUNvbm5lY3Rpb25zOiBudW1iZXIsXG4gICAgdG90YWxDb25uZWN0aW9uczogbnVtYmVyLFxuICAgIGNvbnRleHQ/OiBMb2dDb250ZXh0XG4gICk6IHZvaWQge1xuICAgIGNvbnN0IGxvZ0NvbnRleHQ6IExvZ0NvbnRleHQgPSB7XG4gICAgICAuLi5jb250ZXh0LFxuICAgICAgb3BlcmF0aW9uOiAnZGJfY29ubmVjdGlvbl9wb29sJyxcbiAgICAgIGFjdGl2ZUNvbm5lY3Rpb25zLFxuICAgICAgaWRsZUNvbm5lY3Rpb25zLFxuICAgICAgdG90YWxDb25uZWN0aW9ucyxcbiAgICAgIHV0aWxpemF0aW9uUGVyY2VudDogTWF0aC5yb3VuZCgoYWN0aXZlQ29ubmVjdGlvbnMgLyB0b3RhbENvbm5lY3Rpb25zKSAqIDEwMCksXG4gICAgfTtcblxuICAgIHRoaXMubG9nZ2VyLmRlYnVnKCdDb25uZWN0aW9uIHBvb2wgbWV0cmljcycsIGxvZ0NvbnRleHQpO1xuICB9XG5cbiAgLyoqXG4gICAqIExvZyB0cmFuc2FjdGlvbiBzdGFydFxuICAgKi9cbiAgbG9nVHJhbnNhY3Rpb25TdGFydCh0cmFuc2FjdGlvbklkOiBzdHJpbmcsIGNvbnRleHQ/OiBMb2dDb250ZXh0KTogdm9pZCB7XG4gICAgY29uc3QgbG9nQ29udGV4dDogTG9nQ29udGV4dCA9IHtcbiAgICAgIC4uLmNvbnRleHQsXG4gICAgICBvcGVyYXRpb246ICdkYl90cmFuc2FjdGlvbl9zdGFydCcsXG4gICAgICB0cmFuc2FjdGlvbklkLFxuICAgIH07XG5cbiAgICB0aGlzLmxvZ2dlci5pbmZvKGBUcmFuc2FjdGlvbiBzdGFydGVkOiAke3RyYW5zYWN0aW9uSWR9YCwgbG9nQ29udGV4dCk7XG4gIH1cblxuICAvKipcbiAgICogTG9nIHRyYW5zYWN0aW9uIGNvbW1pdFxuICAgKi9cbiAgbG9nVHJhbnNhY3Rpb25Db21taXQoXG4gICAgdHJhbnNhY3Rpb25JZDogc3RyaW5nLFxuICAgIGR1cmF0aW9uOiBudW1iZXIsXG4gICAgY29udGV4dD86IExvZ0NvbnRleHRcbiAgKTogdm9pZCB7XG4gICAgY29uc3QgbG9nQ29udGV4dDogTG9nQ29udGV4dCA9IHtcbiAgICAgIC4uLmNvbnRleHQsXG4gICAgICBvcGVyYXRpb246ICdkYl90cmFuc2FjdGlvbl9jb21taXQnLFxuICAgICAgdHJhbnNhY3Rpb25JZCxcbiAgICAgIGR1cmF0aW9uLFxuICAgIH07XG5cbiAgICB0aGlzLmxvZ2dlci5pbmZvKFxuICAgICAgYFRyYW5zYWN0aW9uIGNvbW1pdHRlZDogJHt0cmFuc2FjdGlvbklkfSBpbiAke2R1cmF0aW9ufW1zYCxcbiAgICAgIGxvZ0NvbnRleHRcbiAgICApO1xuICB9XG5cbiAgLyoqXG4gICAqIExvZyB0cmFuc2FjdGlvbiByb2xsYmFja1xuICAgKi9cbiAgbG9nVHJhbnNhY3Rpb25Sb2xsYmFjayhcbiAgICB0cmFuc2FjdGlvbklkOiBzdHJpbmcsXG4gICAgZHVyYXRpb246IG51bWJlcixcbiAgICByZWFzb24/OiBzdHJpbmcsXG4gICAgY29udGV4dD86IExvZ0NvbnRleHRcbiAgKTogdm9pZCB7XG4gICAgY29uc3QgbG9nQ29udGV4dDogTG9nQ29udGV4dCA9IHtcbiAgICAgIC4uLmNvbnRleHQsXG4gICAgICBvcGVyYXRpb246ICdkYl90cmFuc2FjdGlvbl9yb2xsYmFjaycsXG4gICAgICB0cmFuc2FjdGlvbklkLFxuICAgICAgZHVyYXRpb24sXG4gICAgICByZWFzb24sXG4gICAgfTtcblxuICAgIHRoaXMubG9nZ2VyLndhcm4oXG4gICAgICBgVHJhbnNhY3Rpb24gcm9sbGVkIGJhY2s6ICR7dHJhbnNhY3Rpb25JZH0gYWZ0ZXIgJHtkdXJhdGlvbn1tc2AsXG4gICAgICBsb2dDb250ZXh0XG4gICAgKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBMb2cgYmF0Y2ggb3BlcmF0aW9uXG4gICAqL1xuICBsb2dCYXRjaE9wZXJhdGlvbihcbiAgICBvcGVyYXRpb246IERhdGFiYXNlT3BlcmF0aW9uVHlwZSxcbiAgICBtb2RlbDogc3RyaW5nLFxuICAgIGl0ZW1Db3VudDogbnVtYmVyLFxuICAgIGR1cmF0aW9uOiBudW1iZXIsXG4gICAgc3VjY2VzczogYm9vbGVhbixcbiAgICBjb250ZXh0PzogTG9nQ29udGV4dFxuICApOiB2b2lkIHtcbiAgICBjb25zdCBsb2dDb250ZXh0OiBMb2dDb250ZXh0ID0ge1xuICAgICAgLi4uY29udGV4dCxcbiAgICAgIG9wZXJhdGlvbjogYGRiX2JhdGNoXyR7b3BlcmF0aW9uLnRvTG93ZXJDYXNlKCl9YCxcbiAgICAgIG1vZGVsLFxuICAgICAgaXRlbUNvdW50LFxuICAgICAgZHVyYXRpb24sXG4gICAgICBzdWNjZXNzLFxuICAgICAgaXRlbXNQZXJTZWNvbmQ6IE1hdGgucm91bmQoKGl0ZW1Db3VudCAvIGR1cmF0aW9uKSAqIDEwMDApLFxuICAgIH07XG5cbiAgICBpZiAoc3VjY2Vzcykge1xuICAgICAgdGhpcy5sb2dnZXIuaW5mbyhcbiAgICAgICAgYEJhdGNoICR7b3BlcmF0aW9ufSBvbiAke21vZGVsfTogJHtpdGVtQ291bnR9IGl0ZW1zIGluICR7ZHVyYXRpb259bXNgLFxuICAgICAgICBsb2dDb250ZXh0XG4gICAgICApO1xuICAgIH0gZWxzZSB7XG4gICAgICB0aGlzLmxvZ2dlci5lcnJvcihcbiAgICAgICAgYEJhdGNoICR7b3BlcmF0aW9ufSBvbiAke21vZGVsfSBmYWlsZWQ6ICR7aXRlbUNvdW50fSBpdGVtcyBpbiAke2R1cmF0aW9ufW1zYCxcbiAgICAgICAgbG9nQ29udGV4dFxuICAgICAgKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogTG9nIGRhdGEgdmFsaWRhdGlvblxuICAgKi9cbiAgbG9nRGF0YVZhbGlkYXRpb24oXG4gICAgbW9kZWw6IHN0cmluZyxcbiAgICBpc1ZhbGlkOiBib29sZWFuLFxuICAgIGVycm9ycz86IHN0cmluZ1tdLFxuICAgIGNvbnRleHQ/OiBMb2dDb250ZXh0XG4gICk6IHZvaWQge1xuICAgIGNvbnN0IGxvZ0NvbnRleHQ6IExvZ0NvbnRleHQgPSB7XG4gICAgICAuLi5jb250ZXh0LFxuICAgICAgb3BlcmF0aW9uOiAnZGJfdmFsaWRhdGlvbicsXG4gICAgICBtb2RlbCxcbiAgICAgIGlzVmFsaWQsXG4gICAgICAuLi4oZXJyb3JzICYmIHsgZXJyb3JzLCBlcnJvckNvdW50OiBlcnJvcnMubGVuZ3RoIH0pLFxuICAgIH07XG5cbiAgICBpZiAoaXNWYWxpZCkge1xuICAgICAgdGhpcy5sb2dnZXIuZGVidWcoYERhdGEgdmFsaWRhdGlvbiBwYXNzZWQgZm9yICR7bW9kZWx9YCwgbG9nQ29udGV4dCk7XG4gICAgfSBlbHNlIHtcbiAgICAgIHRoaXMubG9nZ2VyLndhcm4oYERhdGEgdmFsaWRhdGlvbiBmYWlsZWQgZm9yICR7bW9kZWx9YCwgbG9nQ29udGV4dCk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIExvZyBjb25zdHJhaW50IHZpb2xhdGlvblxuICAgKi9cbiAgbG9nQ29uc3RyYWludFZpb2xhdGlvbihcbiAgICBtb2RlbDogc3RyaW5nLFxuICAgIGNvbnN0cmFpbnQ6IHN0cmluZyxcbiAgICB2YWx1ZTogYW55LFxuICAgIGNvbnRleHQ/OiBMb2dDb250ZXh0XG4gICk6IHZvaWQge1xuICAgIGNvbnN0IGxvZ0NvbnRleHQ6IExvZ0NvbnRleHQgPSB7XG4gICAgICAuLi5jb250ZXh0LFxuICAgICAgb3BlcmF0aW9uOiAnZGJfY29uc3RyYWludF92aW9sYXRpb24nLFxuICAgICAgbW9kZWwsXG4gICAgICBjb25zdHJhaW50LFxuICAgICAgdmFsdWU6IHR5cGVvZiB2YWx1ZSA9PT0gJ29iamVjdCcgPyBKU09OLnN0cmluZ2lmeSh2YWx1ZSkgOiB2YWx1ZSxcbiAgICB9O1xuXG4gICAgdGhpcy5sb2dnZXIud2FybihcbiAgICAgIGBDb25zdHJhaW50IHZpb2xhdGlvbiBvbiAke21vZGVsfTogJHtjb25zdHJhaW50fWAsXG4gICAgICBsb2dDb250ZXh0XG4gICAgKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBMb2cgY29ubmVjdGlvbiBlcnJvclxuICAgKi9cbiAgbG9nQ29ubmVjdGlvbkVycm9yKFxuICAgIGVycm9yOiBFcnJvcixcbiAgICBjb250ZXh0PzogTG9nQ29udGV4dFxuICApOiB2b2lkIHtcbiAgICBjb25zdCBsb2dDb250ZXh0OiBMb2dDb250ZXh0ID0ge1xuICAgICAgLi4uY29udGV4dCxcbiAgICAgIG9wZXJhdGlvbjogJ2RiX2Nvbm5lY3Rpb25fZXJyb3InLFxuICAgICAgZXJyb3JDb2RlOiAoZXJyb3IgYXMgYW55KS5jb2RlLFxuICAgICAgZXJyb3JNZXNzYWdlOiBlcnJvci5tZXNzYWdlLFxuICAgIH07XG5cbiAgICB0aGlzLmxvZ2dlci5lcnJvcignRGF0YWJhc2UgY29ubmVjdGlvbiBlcnJvcicsIGxvZ0NvbnRleHQsIGVycm9yKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBMb2cgYXV0aGVudGljYXRpb24gZXJyb3JcbiAgICovXG4gIGxvZ0F1dGhlbnRpY2F0aW9uRXJyb3IoXG4gICAgcmVhc29uOiBzdHJpbmcsXG4gICAgY29udGV4dD86IExvZ0NvbnRleHRcbiAgKTogdm9pZCB7XG4gICAgY29uc3QgbG9nQ29udGV4dDogTG9nQ29udGV4dCA9IHtcbiAgICAgIC4uLmNvbnRleHQsXG4gICAgICBvcGVyYXRpb246ICdkYl9hdXRoZW50aWNhdGlvbl9lcnJvcicsXG4gICAgICByZWFzb24sXG4gICAgfTtcblxuICAgIHRoaXMubG9nZ2VyLmVycm9yKCdEYXRhYmFzZSBhdXRoZW50aWNhdGlvbiBmYWlsZWQnLCBsb2dDb250ZXh0KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBMb2cgU1NML1RMUyBjb25uZWN0aW9uXG4gICAqL1xuICBsb2dTU0xDb25uZWN0aW9uKFxuICAgIHByb3RvY29sOiBzdHJpbmcsXG4gICAgY2lwaGVyOiBzdHJpbmcsXG4gICAgY29udGV4dD86IExvZ0NvbnRleHRcbiAgKTogdm9pZCB7XG4gICAgY29uc3QgbG9nQ29udGV4dDogTG9nQ29udGV4dCA9IHtcbiAgICAgIC4uLmNvbnRleHQsXG4gICAgICBvcGVyYXRpb246ICdkYl9zc2xfY29ubmVjdGlvbicsXG4gICAgICBwcm90b2NvbCxcbiAgICAgIGNpcGhlcixcbiAgICB9O1xuXG4gICAgdGhpcy5sb2dnZXIuaW5mbygnU2VjdXJlIGRhdGFiYXNlIGNvbm5lY3Rpb24gZXN0YWJsaXNoZWQnLCBsb2dDb250ZXh0KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXQgbG9nZ2VyIGluc3RhbmNlIGZvciBkaXJlY3QgdXNlXG4gICAqL1xuICBnZXRMb2dnZXIoKTogTG9nZ2VyIHtcbiAgICByZXR1cm4gdGhpcy5sb2dnZXI7XG4gIH1cbn1cblxuLyoqXG4gKiBDcmVhdGUgYSBzaW5nbGV0b24gaW5zdGFuY2Ugb2YgRGF0YWJhc2VPcGVyYXRpb25Mb2dnZXJcbiAqL1xubGV0IGRiT3BlcmF0aW9uTG9nZ2VyOiBEYXRhYmFzZU9wZXJhdGlvbkxvZ2dlcjtcblxuZXhwb3J0IGZ1bmN0aW9uIGdldERhdGFiYXNlT3BlcmF0aW9uTG9nZ2VyKCk6IERhdGFiYXNlT3BlcmF0aW9uTG9nZ2VyIHtcbiAgaWYgKCFkYk9wZXJhdGlvbkxvZ2dlcikge1xuICAgIGRiT3BlcmF0aW9uTG9nZ2VyID0gbmV3IERhdGFiYXNlT3BlcmF0aW9uTG9nZ2VyKCk7XG4gIH1cbiAgcmV0dXJuIGRiT3BlcmF0aW9uTG9nZ2VyO1xufVxuIl19