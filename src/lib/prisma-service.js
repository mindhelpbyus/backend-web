"use strict";
/**
 * Prisma Service Layer
 * Provides singleton instance of Prisma Client for all Lambda functions
 * Handles connection pooling and lifecycle management
 * Integrates logging and CloudWatch metrics
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.getPrisma = getPrisma;
exports.disconnectPrisma = disconnectPrisma;
exports.checkDatabaseHealth = checkDatabaseHealth;
exports.executeTransaction = executeTransaction;
const client_1 = require("@prisma/client");
const logger_1 = require("../shared/logger");
const database_operation_logger_1 = require("./database-operation-logger");
const cloudwatch_metrics_service_1 = require("./cloudwatch-metrics-service");
let prisma = null;
const logger = new logger_1.Logger('PrismaService');
const dbLogger = (0, database_operation_logger_1.getDatabaseOperationLogger)();
const metricsService = new cloudwatch_metrics_service_1.CloudWatchMetricsService();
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
        prisma.$on('error', (e) => {
            logger.error('Prisma error event', {
                operation: 'prisma_error',
                errorCode: e.code,
                errorMessage: e.message,
            }, e);
            metricsService.recordError('PrismaError', e.message, { operation: 'connection' }).catch(err => {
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
    prismaClient.$on('query', (e) => {
        const duration = e.duration;
        logger.debug(`Prisma query executed in ${duration}ms`, {
            operation: 'prisma_query',
            duration,
            query: e.query.substring(0, 200),
        });
        // Log slow queries
        if (duration > 1000) {
            logger.warn(`Slow Prisma query detected: ${duration}ms`, {
                operation: 'prisma_slow_query',
                duration,
                query: e.query.substring(0, 200),
            });
        }
    });
}
/**
 * Set up metrics collection for Prisma operations
 */
function setupPrismaMetrics(prismaClient) {
    prismaClient.$on('query', (e) => {
        const duration = e.duration;
        // Record query performance metrics
        metricsService.recordQueryPerformance('query', duration, 0, true).catch(err => {
            logger.error('Failed to record query metrics', { error: err.message });
        });
    });
}
/**
 * Disconnect Prisma Client
 * Call this during Lambda shutdown or in tests
 */
async function disconnectPrisma() {
    if (prisma) {
        await prisma.$disconnect();
        prisma = null;
    }
}
/**
 * Health check for database connection
 */
async function checkDatabaseHealth() {
    try {
        const prismaClient = getPrisma();
        const startTime = Date.now();
        await prismaClient.$queryRaw `SELECT 1`;
        const duration = Date.now() - startTime;
        logger.info('Database health check passed', {
            operation: 'health_check',
            duration,
        });
        metricsService.recordCustomMetric('HealthCheckLatency', duration, 'Milliseconds').catch(err => {
            logger.error('Failed to record health check metrics', { error: err.message });
        });
        return true;
    }
    catch (error) {
        logger.error('Database health check failed', {
            operation: 'health_check_error',
        }, error);
        metricsService.recordError('HealthCheckFailed', error.message, { operation: 'health_check' }).catch(err => {
            logger.error('Failed to record error metrics', { error: err.message });
        });
        return false;
    }
}
/**
 * Execute a transaction with logging and metrics
 * Useful for operations that need to be atomic
 */
async function executeTransaction(callback, transactionName = 'transaction') {
    const prismaClient = getPrisma();
    const transactionId = `${transactionName}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const startTime = Date.now();
    dbLogger.logTransactionStart(transactionId, {
        operation: 'transaction_start',
        transactionName,
    });
    try {
        const result = await prismaClient.$transaction(callback);
        const duration = Date.now() - startTime;
        dbLogger.logTransactionCommit(transactionId, duration, {
            operation: 'transaction_commit',
            transactionName,
        });
        metricsService.recordDatabaseOperation('transaction', duration, true, 1).catch(err => {
            logger.error('Failed to record transaction metrics', { error: err.message });
        });
        return result;
    }
    catch (error) {
        const duration = Date.now() - startTime;
        dbLogger.logTransactionRollback(transactionId, duration, error.message, {
            operation: 'transaction_rollback',
            transactionName,
        });
        metricsService.recordDatabaseOperation('transaction', duration, false, 1).catch(err => {
            logger.error('Failed to record transaction metrics', { error: err.message });
        });
        metricsService.recordError('TransactionFailed', error.message, { operation: 'transaction' }).catch(err => {
            logger.error('Failed to record error metrics', { error: err.message });
        });
        throw error;
    }
}
//# sourceMappingURL=prisma-service.js.map