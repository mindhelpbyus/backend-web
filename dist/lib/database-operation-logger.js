"use strict";
var __assign = (this && this.__assign) || function () {
    __assign = Object.assign || function(t) {
        for (var s, i = 1, n = arguments.length; i < n; i++) {
            s = arguments[i];
            for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p))
                t[p] = s[p];
        }
        return t;
    };
    return __assign.apply(this, arguments);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DatabaseOperationLogger = exports.DatabaseOperationType = void 0;
exports.getDatabaseOperationLogger = getDatabaseOperationLogger;
var logger_1 = require("../shared/logger");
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
var DatabaseOperationLogger = /** @class */ (function () {
    function DatabaseOperationLogger(service) {
        if (service === void 0) { service = 'DatabaseOperations'; }
        this.performanceMonitor = null;
        this.logger = new logger_1.Logger(service);
    }
    /**
     * Start logging a database operation
     */
    DatabaseOperationLogger.prototype.startOperation = function (operation, model, context) {
        var operationContext = __assign(__assign({}, context), { operation: "db_".concat(operation.toLowerCase()), model: model });
        this.performanceMonitor = new logger_1.PerformanceMonitor(this.logger, "".concat(operation, "_").concat(model), operationContext);
        return this.performanceMonitor;
    };
    /**
     * Log successful database operation
     */
    DatabaseOperationLogger.prototype.logSuccess = function (operation, model, duration, rowsAffected, context) {
        var logContext = __assign(__assign(__assign({}, context), { operation: "db_".concat(operation.toLowerCase()), model: model, duration: duration, success: true }), (rowsAffected !== undefined && { rowsAffected: rowsAffected }));
        this.logger.info("Database ".concat(operation, " on ").concat(model, " completed successfully in ").concat(duration, "ms"), logContext);
    };
    /**
     * Log failed database operation
     */
    DatabaseOperationLogger.prototype.logError = function (operation, model, duration, error, context) {
        var logContext = __assign(__assign({}, context), { operation: "db_".concat(operation.toLowerCase()), model: model, duration: duration, success: false, errorCode: error.code, errorMessage: error.message });
        this.logger.error("Database ".concat(operation, " on ").concat(model, " failed after ").concat(duration, "ms"), logContext, error);
    };
    /**
     * Log query performance metrics
     */
    DatabaseOperationLogger.prototype.logQueryMetrics = function (query, duration, rowsReturned, context) {
        var logContext = __assign(__assign(__assign(__assign({}, context), { operation: 'db_query', duration: duration }), (rowsReturned !== undefined && { rowsReturned: rowsReturned })), { queryLength: query.length });
        // Log slow queries at WARN level
        if (duration > 1000) {
            this.logger.warn("Slow query detected: ".concat(duration, "ms - ").concat(query.substring(0, 100), "..."), logContext);
        }
        else {
            this.logger.debug("Query executed in ".concat(duration, "ms"), logContext);
        }
    };
    /**
     * Log connection pool metrics
     */
    DatabaseOperationLogger.prototype.logConnectionPoolMetrics = function (activeConnections, idleConnections, totalConnections, context) {
        var logContext = __assign(__assign({}, context), { operation: 'db_connection_pool', activeConnections: activeConnections, idleConnections: idleConnections, totalConnections: totalConnections, utilizationPercent: Math.round((activeConnections / totalConnections) * 100) });
        this.logger.debug('Connection pool metrics', logContext);
    };
    /**
     * Log transaction start
     */
    DatabaseOperationLogger.prototype.logTransactionStart = function (transactionId, context) {
        var logContext = __assign(__assign({}, context), { operation: 'db_transaction_start', transactionId: transactionId });
        this.logger.info("Transaction started: ".concat(transactionId), logContext);
    };
    /**
     * Log transaction commit
     */
    DatabaseOperationLogger.prototype.logTransactionCommit = function (transactionId, duration, context) {
        var logContext = __assign(__assign({}, context), { operation: 'db_transaction_commit', transactionId: transactionId, duration: duration });
        this.logger.info("Transaction committed: ".concat(transactionId, " in ").concat(duration, "ms"), logContext);
    };
    /**
     * Log transaction rollback
     */
    DatabaseOperationLogger.prototype.logTransactionRollback = function (transactionId, duration, reason, context) {
        var logContext = __assign(__assign({}, context), { operation: 'db_transaction_rollback', transactionId: transactionId, duration: duration, reason: reason });
        this.logger.warn("Transaction rolled back: ".concat(transactionId, " after ").concat(duration, "ms"), logContext);
    };
    /**
     * Log batch operation
     */
    DatabaseOperationLogger.prototype.logBatchOperation = function (operation, model, itemCount, duration, success, context) {
        var logContext = __assign(__assign({}, context), { operation: "db_batch_".concat(operation.toLowerCase()), model: model, itemCount: itemCount, duration: duration, success: success, itemsPerSecond: Math.round((itemCount / duration) * 1000) });
        if (success) {
            this.logger.info("Batch ".concat(operation, " on ").concat(model, ": ").concat(itemCount, " items in ").concat(duration, "ms"), logContext);
        }
        else {
            this.logger.error("Batch ".concat(operation, " on ").concat(model, " failed: ").concat(itemCount, " items in ").concat(duration, "ms"), logContext);
        }
    };
    /**
     * Log data validation
     */
    DatabaseOperationLogger.prototype.logDataValidation = function (model, isValid, errors, context) {
        var logContext = __assign(__assign(__assign({}, context), { operation: 'db_validation', model: model, isValid: isValid }), (errors && { errors: errors, errorCount: errors.length }));
        if (isValid) {
            this.logger.debug("Data validation passed for ".concat(model), logContext);
        }
        else {
            this.logger.warn("Data validation failed for ".concat(model), logContext);
        }
    };
    /**
     * Log constraint violation
     */
    DatabaseOperationLogger.prototype.logConstraintViolation = function (model, constraint, value, context) {
        var logContext = __assign(__assign({}, context), { operation: 'db_constraint_violation', model: model, constraint: constraint, value: typeof value === 'object' ? JSON.stringify(value) : value });
        this.logger.warn("Constraint violation on ".concat(model, ": ").concat(constraint), logContext);
    };
    /**
     * Log connection error
     */
    DatabaseOperationLogger.prototype.logConnectionError = function (error, context) {
        var logContext = __assign(__assign({}, context), { operation: 'db_connection_error', errorCode: error.code, errorMessage: error.message });
        this.logger.error('Database connection error', logContext, error);
    };
    /**
     * Log authentication error
     */
    DatabaseOperationLogger.prototype.logAuthenticationError = function (reason, context) {
        var logContext = __assign(__assign({}, context), { operation: 'db_authentication_error', reason: reason });
        this.logger.error('Database authentication failed', logContext);
    };
    /**
     * Log SSL/TLS connection
     */
    DatabaseOperationLogger.prototype.logSSLConnection = function (protocol, cipher, context) {
        var logContext = __assign(__assign({}, context), { operation: 'db_ssl_connection', protocol: protocol, cipher: cipher });
        this.logger.info('Secure database connection established', logContext);
    };
    /**
     * Get logger instance for direct use
     */
    DatabaseOperationLogger.prototype.getLogger = function () {
        return this.logger;
    };
    return DatabaseOperationLogger;
}());
exports.DatabaseOperationLogger = DatabaseOperationLogger;
/**
 * Create a singleton instance of DatabaseOperationLogger
 */
var dbOperationLogger;
function getDatabaseOperationLogger() {
    if (!dbOperationLogger) {
        dbOperationLogger = new DatabaseOperationLogger();
    }
    return dbOperationLogger;
}
