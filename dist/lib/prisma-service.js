"use strict";
/**
 * Prisma Service Layer
 * Provides singleton instance of Prisma Client for all Lambda functions
 * Handles connection pooling and lifecycle management
 * Integrates logging and CloudWatch metrics
 */
var __makeTemplateObject = (this && this.__makeTemplateObject) || function (cooked, raw) {
    if (Object.defineProperty) { Object.defineProperty(cooked, "raw", { value: raw }); } else { cooked.raw = raw; }
    return cooked;
};
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __generator = (this && this.__generator) || function (thisArg, body) {
    var _ = { label: 0, sent: function() { if (t[0] & 1) throw t[1]; return t[1]; }, trys: [], ops: [] }, f, y, t, g = Object.create((typeof Iterator === "function" ? Iterator : Object).prototype);
    return g.next = verb(0), g["throw"] = verb(1), g["return"] = verb(2), typeof Symbol === "function" && (g[Symbol.iterator] = function() { return this; }), g;
    function verb(n) { return function (v) { return step([n, v]); }; }
    function step(op) {
        if (f) throw new TypeError("Generator is already executing.");
        while (g && (g = 0, op[0] && (_ = 0)), _) try {
            if (f = 1, y && (t = op[0] & 2 ? y["return"] : op[0] ? y["throw"] || ((t = y["return"]) && t.call(y), 0) : y.next) && !(t = t.call(y, op[1])).done) return t;
            if (y = 0, t) op = [op[0] & 2, t.value];
            switch (op[0]) {
                case 0: case 1: t = op; break;
                case 4: _.label++; return { value: op[1], done: false };
                case 5: _.label++; y = op[1]; op = [0]; continue;
                case 7: op = _.ops.pop(); _.trys.pop(); continue;
                default:
                    if (!(t = _.trys, t = t.length > 0 && t[t.length - 1]) && (op[0] === 6 || op[0] === 2)) { _ = 0; continue; }
                    if (op[0] === 3 && (!t || (op[1] > t[0] && op[1] < t[3]))) { _.label = op[1]; break; }
                    if (op[0] === 6 && _.label < t[1]) { _.label = t[1]; t = op; break; }
                    if (t && _.label < t[2]) { _.label = t[2]; _.ops.push(op); break; }
                    if (t[2]) _.ops.pop();
                    _.trys.pop(); continue;
            }
            op = body.call(thisArg, _);
        } catch (e) { op = [6, e]; y = 0; } finally { f = t = 0; }
        if (op[0] & 5) throw op[1]; return { value: op[0] ? op[1] : void 0, done: true };
    }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getPrisma = getPrisma;
exports.disconnectPrisma = disconnectPrisma;
exports.checkDatabaseHealth = checkDatabaseHealth;
exports.executeTransaction = executeTransaction;
var client_1 = require("@prisma/client");
var logger_1 = require("../shared/logger");
var database_operation_logger_1 = require("./database-operation-logger");
var cloudwatch_metrics_service_1 = require("./cloudwatch-metrics-service");
var prisma = null;
var logger = new logger_1.Logger('PrismaService');
var dbLogger = (0, database_operation_logger_1.getDatabaseOperationLogger)();
var metricsService = new cloudwatch_metrics_service_1.CloudWatchMetricsService();
/**
 * Get or create Prisma Client instance
 * Uses singleton pattern to reuse connections across Lambda invocations
 * Integrates logging and metrics collection
 */
function getPrisma() {
    if (!prisma) {
        prisma = new client_1.PrismaClient({
            log: process.env.LOG_LEVEL === 'debug'
                ? ['query', 'error', 'warn']
                : ['error'],
            errorFormat: 'pretty',
        });
        // Set up event listeners for logging and metrics
        setupPrismaLogging(prisma);
        setupPrismaMetrics(prisma);
        // Handle connection errors
        prisma.$on('error', function (e) {
            logger.error('Prisma error event', {
                operation: 'prisma_error',
                errorCode: e.code,
                errorMessage: e.message,
            }, e);
            metricsService.recordError('PrismaError', e.message, { operation: 'connection' }).catch(function (err) {
                logger.error('Failed to record error metrics', { error: err.message });
            });
        });
    }
    return prisma;
}
/**
 * Set up logging for Prisma operations
 */
function setupPrismaLogging(prismaClient) {
    prismaClient.$on('query', function (e) {
        var duration = e.duration;
        logger.debug("Prisma query executed in ".concat(duration, "ms"), {
            operation: 'prisma_query',
            duration: duration,
            query: e.query.substring(0, 200),
        });
        // Log slow queries
        if (duration > 1000) {
            logger.warn("Slow Prisma query detected: ".concat(duration, "ms"), {
                operation: 'prisma_slow_query',
                duration: duration,
                query: e.query.substring(0, 200),
            });
        }
    });
}
/**
 * Set up metrics collection for Prisma operations
 */
function setupPrismaMetrics(prismaClient) {
    prismaClient.$on('query', function (e) {
        var duration = e.duration;
        // Record query performance metrics
        metricsService.recordQueryPerformance('query', duration, 0, true).catch(function (err) {
            logger.error('Failed to record query metrics', { error: err.message });
        });
    });
}
/**
 * Disconnect Prisma Client
 * Call this during Lambda shutdown or in tests
 */
function disconnectPrisma() {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!prisma) return [3 /*break*/, 2];
                    return [4 /*yield*/, prisma.$disconnect()];
                case 1:
                    _a.sent();
                    prisma = null;
                    _a.label = 2;
                case 2: return [2 /*return*/];
            }
        });
    });
}
/**
 * Health check for database connection
 */
function checkDatabaseHealth() {
    return __awaiter(this, void 0, void 0, function () {
        var prismaClient, startTime, duration, error_1;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    _a.trys.push([0, 2, , 3]);
                    prismaClient = getPrisma();
                    startTime = Date.now();
                    return [4 /*yield*/, prismaClient.$queryRaw(templateObject_1 || (templateObject_1 = __makeTemplateObject(["SELECT 1"], ["SELECT 1"])))];
                case 1:
                    _a.sent();
                    duration = Date.now() - startTime;
                    logger.info('Database health check passed', {
                        operation: 'health_check',
                        duration: duration,
                    });
                    metricsService.recordCustomMetric('HealthCheckLatency', duration, 'Milliseconds').catch(function (err) {
                        logger.error('Failed to record health check metrics', { error: err.message });
                    });
                    return [2 /*return*/, true];
                case 2:
                    error_1 = _a.sent();
                    logger.error('Database health check failed', {
                        operation: 'health_check_error',
                    }, error_1);
                    metricsService.recordError('HealthCheckFailed', error_1.message, { operation: 'health_check' }).catch(function (err) {
                        logger.error('Failed to record error metrics', { error: err.message });
                    });
                    return [2 /*return*/, false];
                case 3: return [2 /*return*/];
            }
        });
    });
}
/**
 * Execute a transaction with logging and metrics
 * Useful for operations that need to be atomic
 */
function executeTransaction(callback_1) {
    return __awaiter(this, arguments, void 0, function (callback, transactionName) {
        var prismaClient, transactionId, startTime, result, duration, error_2, duration;
        if (transactionName === void 0) { transactionName = 'transaction'; }
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    prismaClient = getPrisma();
                    transactionId = "".concat(transactionName, "_").concat(Date.now(), "_").concat(Math.random().toString(36).substr(2, 9));
                    startTime = Date.now();
                    dbLogger.logTransactionStart(transactionId, {
                        operation: 'transaction_start',
                        transactionName: transactionName,
                    });
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, , 4]);
                    return [4 /*yield*/, prismaClient.$transaction(callback)];
                case 2:
                    result = _a.sent();
                    duration = Date.now() - startTime;
                    dbLogger.logTransactionCommit(transactionId, duration, {
                        operation: 'transaction_commit',
                        transactionName: transactionName,
                    });
                    metricsService.recordDatabaseOperation('transaction', duration, true, 1).catch(function (err) {
                        logger.error('Failed to record transaction metrics', { error: err.message });
                    });
                    return [2 /*return*/, result];
                case 3:
                    error_2 = _a.sent();
                    duration = Date.now() - startTime;
                    dbLogger.logTransactionRollback(transactionId, duration, error_2.message, {
                        operation: 'transaction_rollback',
                        transactionName: transactionName,
                    });
                    metricsService.recordDatabaseOperation('transaction', duration, false, 1).catch(function (err) {
                        logger.error('Failed to record transaction metrics', { error: err.message });
                    });
                    metricsService.recordError('TransactionFailed', error_2.message, { operation: 'transaction' }).catch(function (err) {
                        logger.error('Failed to record error metrics', { error: err.message });
                    });
                    throw error_2;
                case 4: return [2 /*return*/];
            }
        });
    });
}
var templateObject_1;
