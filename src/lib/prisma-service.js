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
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoicHJpc21hLXNlcnZpY2UuanMiLCJzb3VyY2VSb290IjoiIiwic291cmNlcyI6WyJwcmlzbWEtc2VydmljZS50cyJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiO0FBQUE7Ozs7O0dBS0c7O0FBaUJILDhCQTRCQztBQTRDRCw0Q0FLQztBQUtELGtEQTZCQztBQU1ELGdEQTJDQztBQS9LRCwyQ0FBOEM7QUFDOUMsNkNBQTBDO0FBQzFDLDJFQUF5RTtBQUN6RSw2RUFBd0U7QUFFeEUsSUFBSSxNQUFNLEdBQXdCLElBQUksQ0FBQztBQUN2QyxNQUFNLE1BQU0sR0FBRyxJQUFJLGVBQU0sQ0FBQyxlQUFlLENBQUMsQ0FBQztBQUMzQyxNQUFNLFFBQVEsR0FBRyxJQUFBLHNEQUEwQixHQUFFLENBQUM7QUFDOUMsTUFBTSxjQUFjLEdBQUcsSUFBSSxxREFBd0IsRUFBRSxDQUFDO0FBRXREOzs7O0dBSUc7QUFDSCxTQUFnQixTQUFTO0lBQ3ZCLElBQUksQ0FBQyxNQUFNLEVBQUUsQ0FBQztRQUNaLE1BQU0sR0FBRyxJQUFJLHFCQUFZLENBQUM7WUFDeEIsR0FBRyxFQUFFLE9BQU8sQ0FBQyxHQUFHLENBQUMsU0FBUyxLQUFLLE9BQU87Z0JBQ3BDLENBQUMsQ0FBQyxDQUFDLE9BQU8sRUFBRSxPQUFPLEVBQUUsTUFBTSxDQUFDO2dCQUM1QixDQUFDLENBQUMsQ0FBQyxPQUFPLENBQUM7WUFDYixXQUFXLEVBQUUsUUFBUTtTQUN0QixDQUFDLENBQUM7UUFFSCxpREFBaUQ7UUFDakQsa0JBQWtCLENBQUMsTUFBTSxDQUFDLENBQUM7UUFDM0Isa0JBQWtCLENBQUMsTUFBTSxDQUFDLENBQUM7UUFFM0IsMkJBQTJCO1FBQzFCLE1BQWMsQ0FBQyxHQUFHLENBQUMsT0FBTyxFQUFFLENBQUMsQ0FBTSxFQUFFLEVBQUU7WUFDdEMsTUFBTSxDQUFDLEtBQUssQ0FBQyxvQkFBb0IsRUFBRTtnQkFDakMsU0FBUyxFQUFFLGNBQWM7Z0JBQ3pCLFNBQVMsRUFBRyxDQUFTLENBQUMsSUFBSTtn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RUFBRyxLQUFlLENBQUMsT0FBTyxFQUFFLEVBQUUsU0FBUyxFQUFFLGFBQWEsRUFBRSxDQUFDLENBQUMsS0FBSyxDQUFDLEdBQUcsQ0FBQyxFQUFFO1lBQ2xILE1BQU0sQ0FBQyxLQUFLLENBQUMsZ0NBQWdDLEVBQUUsRUFBRSxLQUFLLEVBQUUsR0FBRyxDQUFDLE9BQU8sRUFBRSxDQUFDLENBQUM7UUFDekUsQ0FBQyxDQUFDLENBQUM7UUFFSCxNQUFNLEtBQUssQ0FBQztJQUNkLENBQUM7QUFDSCxDQUFDIiwic291cmNlc0NvbnRlbnQiOlsiLyoqXG4gKiBQcmlzbWEgU2VydmljZSBMYXllclxuICogUHJvdmlkZXMgc2luZ2xldG9uIGluc3RhbmNlIG9mIFByaXNtYSBDbGllbnQgZm9yIGFsbCBMYW1iZGEgZnVuY3Rpb25zXG4gKiBIYW5kbGVzIGNvbm5lY3Rpb24gcG9vbGluZyBhbmQgbGlmZWN5Y2xlIG1hbmFnZW1lbnRcbiAqIEludGVncmF0ZXMgbG9nZ2luZyBhbmQgQ2xvdWRXYXRjaCBtZXRyaWNzXG4gKi9cblxuaW1wb3J0IHsgUHJpc21hQ2xpZW50IH0gZnJvbSAnQHByaXNtYS9jbGllbnQnO1xuaW1wb3J0IHsgTG9nZ2VyIH0gZnJvbSAnLi4vc2hhcmVkL2xvZ2dlcic7XG5pbXBvcnQgeyBnZXREYXRhYmFzZU9wZXJhdGlvbkxvZ2dlciB9IGZyb20gJy4vZGF0YWJhc2Utb3BlcmF0aW9uLWxvZ2dlcic7XG5pbXBvcnQgeyBDbG91ZFdhdGNoTWV0cmljc1NlcnZpY2UgfSBmcm9tICcuL2Nsb3Vkd2F0Y2gtbWV0cmljcy1zZXJ2aWNlJztcblxubGV0IHByaXNtYTogUHJpc21hQ2xpZW50IHwgbnVsbCA9IG51bGw7XG5jb25zdCBsb2dnZXIgPSBuZXcgTG9nZ2VyKCdQcmlzbWFTZXJ2aWNlJyk7XG5jb25zdCBkYkxvZ2dlciA9IGdldERhdGFiYXNlT3BlcmF0aW9uTG9nZ2VyKCk7XG5jb25zdCBtZXRyaWNzU2VydmljZSA9IG5ldyBDbG91ZFdhdGNoTWV0cmljc1NlcnZpY2UoKTtcblxuLyoqXG4gKiBHZXQgb3IgY3JlYXRlIFByaXNtYSBDbGllbnQgaW5zdGFuY2VcbiAqIFVzZXMgc2luZ2xldG9uIHBhdHRlcm4gdG8gcmV1c2UgY29ubmVjdGlvbnMgYWNyb3NzIExhbWJkYSBpbnZvY2F0aW9uc1xuICogSW50ZWdyYXRlcyBsb2dnaW5nIGFuZCBtZXRyaWNzIGNvbGxlY3Rpb25cbiAqL1xuZXhwb3J0IGZ1bmN0aW9uIGdldFByaXNtYSgpOiBQcmlzbWFDbGllbnQge1xuICBpZiAoIXByaXNtYSkge1xuICAgIHByaXNtYSA9IG5ldyBQcmlzbWFDbGllbnQoe1xuICAgICAgbG9nOiBwcm9jZXNzLmVudi5MT0dfTEVWRUwgPT09ICdkZWJ1ZycgXG4gICAgICAgID8gWydxdWVyeScsICdlcnJvcicsICd3YXJuJ10gXG4gICAgICAgIDogWydlcnJvciddLFxuICAgICAgZXJyb3JGb3JtYXQ6ICdwcmV0dHknLFxuICAgIH0pO1xuXG4gICAgLy8gU2V0IHVwIGV2ZW50IGxpc3RlbmVycyBmb3IgbG9nZ2luZyBhbmQgbWV0cmljc1xuICAgIHNldHVwUHJpc21hTG9nZ2luZyhwcmlzbWEpO1xuICAgIHNldHVwUHJpc21hTWV0cmljcyhwcmlzbWEpO1xuXG4gICAgLy8gSGFuZGxlIGNvbm5lY3Rpb24gZXJyb3JzXG4gICAgKHByaXNtYSBhcyBhbnkpLiRvbignZXJyb3InLCAoZTogYW55KSA9PiB7XG4gICAgICBsb2dnZXIuZXJyb3IoJ1ByaXNtYSBlcnJvciBldmVudCcsIHtcbiAgICAgICAgb3BlcmF0aW9uOiAncHJpc21hX2Vycm9yJyxcbiAgICAgICAgZXJyb3JDb2RlOiAoZSBhcyBhbnkpLmNvZGUsXG4gICAgICAgIGVycm9yTWVzc2FnZTogZS5tZXNzYWdlLFxuICAgICAgfSwgZSBhcyBFcnJvcik7XG4gICAgICBcbiAgICAgIG1ldHJpY3NTZXJ2aWNlLnJlY29yZEVycm9yKCdQcmlzbWFFcnJvcicsIGUubWVzc2FnZSwgeyBvcGVyYXRpb246ICdjb25uZWN0aW9uJyB9KS5jYXRjaChlcnIgPT4ge1xuICAgICAgICBsb2dnZXIuZXJyb3IoJ0ZhaWxlZCB0byByZWNvcmQgZXJyb3IgbWV0cmljcycsIHsgZXJyb3I6IGVyci5tZXNzYWdlIH0pO1xuICAgICAgfSk7XG4gICAgfSk7XG4gIH1cblxuICByZXR1cm4gcHJpc21hO1xufVxuXG4vKipcbiAqIFNldCB1cCBsb2dnaW5nIGZvciBQcmlzbWEgb3BlcmF0aW9uc1xuICovXG5mdW5jdGlvbiBzZXR1cFByaXNtYUxvZ2dpbmcocHJpc21hQ2xpZW50OiBQcmlzbWFDbGllbnQpOiB2b2lkIHtcbiAgKHByaXNtYUNsaWVudCBhcyBhbnkpLiRvbigncXVlcnknLCAoZTogYW55KSA9PiB7XG4gICAgY29uc3QgZHVyYXRpb24gPSBlLmR1cmF0aW9uO1xuICAgIFxuICAgIGxvZ2dlci5kZWJ1ZyhgUHJpc21hIHF1ZXJ5IGV4ZWN1dGVkIGluICR7ZHVyYXRpb259bXNgLCB7XG4gICAgICBvcGVyYXRpb246ICdwcmlzbWFfcXVlcnknLFxuICAgICAgZHVyYXRpb24sXG4gICAgICBxdWVyeTogZS5xdWVyeS5zdWJzdHJpbmcoMCwgMjAwKSxcbiAgICB9KTtcblxuICAgIC8vIExvZyBzbG93IHF1ZXJpZXNcbiAgICBpZiAoZHVyYXRpb24gPiAxMDAwKSB7XG4gICAgICBsb2dnZXIud2FybihgU2xvdyBQcmlzbWEgcXVlcnkgZGV0ZWN0ZWQ6ICR7ZHVyYXRpb259bXNgLCB7XG4gICAgICAgIG9wZXJhdGlvbjogJ3ByaXNtYV9zbG93X3F1ZXJ5JyxcbiAgICAgICAgZHVyYXRpb24sXG4gICAgICAgIHF1ZXJ5OiBlLnF1ZXJ5LnN1YnN0cmluZygwLCAyMDApLFxuICAgICAgfSk7XG4gICAgfVxuICB9KTtcbn1cblxuLyoqXG4gKiBTZXQgdXAgbWV0cmljcyBjb2xsZWN0aW9uIGZvciBQcmlzbWEgb3BlcmF0aW9uc1xuICovXG5mdW5jdGlvbiBzZXR1cFByaXNtYU1ldHJpY3MocHJpc21hQ2xpZW50OiBQcmlzbWFDbGllbnQpOiB2b2lkIHtcbiAgKHByaXNtYUNsaWVudCBhcyBhbnkpLiRvbigncXVlcnknLCAoZTogYW55KSA9PiB7XG4gICAgY29uc3QgZHVyYXRpb24gPSBlLmR1cmF0aW9uO1xuICAgIFxuICAgIC8vIFJlY29yZCBxdWVyeSBwZXJmb3JtYW5jZSBtZXRyaWNzXG4gICAgbWV0cmljc1NlcnZpY2UucmVjb3JkUXVlcnlQZXJmb3JtYW5jZSgncXVlcnknLCBkdXJhdGlvbiwgMCwgdHJ1ZSkuY2F0Y2goZXJyID0+IHtcbiAgICAgIGxvZ2dlci5lcnJvcignRmFpbGVkIHRvIHJlY29yZCBxdWVyeSBtZXRyaWNzJywgeyBlcnJvcjogZXJyLm1lc3NhZ2UgfSk7XG4gICAgfSk7XG4gIH0pO1xufVxuXG4vKipcbiAqIERpc2Nvbm5lY3QgUHJpc21hIENsaWVudFxuICogQ2FsbCB0aGlzIGR1cmluZyBMYW1iZGEgc2h1dGRvd24gb3IgaW4gdGVzdHNcbiAqL1xuZXhwb3J0IGFzeW5jIGZ1bmN0aW9uIGRpc2Nvbm5lY3RQcmlzbWEoKTogUHJvbWlzZTx2b2lkPiB7XG4gIGlmIChwcmlzbWEpIHtcbiAgICBhd2FpdCBwcmlzbWEuJGRpc2Nvbm5lY3QoKTtcbiAgICBwcmlzbWEgPSBudWxsO1xuICB9XG59XG5cbi8qKlxuICogSGVhbHRoIGNoZWNrIGZvciBkYXRhYmFzZSBjb25uZWN0aW9uXG4gKi9cbmV4cG9ydCBhc3luYyBmdW5jdGlvbiBjaGVja0RhdGFiYXNlSGVhbHRoKCk6IFByb21pc2U8Ym9vbGVhbj4ge1xuICB0cnkge1xuICAgIGNvbnN0IHByaXNtYUNsaWVudCA9IGdldFByaXNtYSgpO1xuICAgIGNvbnN0IHN0YXJ0VGltZSA9IERhdGUubm93KCk7XG4gICAgXG4gICAgYXdhaXQgcHJpc21hQ2xpZW50LiRxdWVyeVJhd2BTRUxFQ1QgMWA7XG4gICAgXG4gICAgY29uc3QgZHVyYXRpb24gPSBEYXRlLm5vdygpIC0gc3RhcnRUaW1lO1xuICAgIGxvZ2dlci5pbmZvKCdEYXRhYmFzZSBoZWFsdGggY2hlY2sgcGFzc2VkJywge1xuICAgICAgb3BlcmF0aW9uOiAnaGVhbHRoX2NoZWNrJyxcbiAgICAgIGR1cmF0aW9uLFxuICAgIH0pO1xuICAgIFxuICAgIG1ldHJpY3NTZXJ2aWNlLnJlY29yZEN1c3RvbU1ldHJpYygnSGVhbHRoQ2hlY2tMYXRlbmN5JywgZHVyYXRpb24sICdNaWxsaXNlY29uZHMnKS5jYXRjaChlcnIgPT4ge1xuICAgICAgbG9nZ2VyLmVycm9yKCdGYWlsZWQgdG8gcmVjb3JkIGhlYWx0aCBjaGVjayBtZXRyaWNzJywgeyBlcnJvcjogZXJyLm1lc3NhZ2UgfSk7XG4gICAgfSk7XG4gICAgXG4gICAgcmV0dXJuIHRydWU7XG4gIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgbG9nZ2VyLmVycm9yKCdEYXRhYmFzZSBoZWFsdGggY2hlY2sgZmFpbGVkJywge1xuICAgICAgb3BlcmF0aW9uOiAnaGVhbHRoX2NoZWNrX2Vycm9yJyxcbiAgICB9LCBlcnJvciBhcyBFcnJvcik7XG4gICAgXG4gICAgbWV0cmljc1NlcnZpY2UucmVjb3JkRXJyb3IoJ0hlYWx0aENoZWNrRmFpbGVkJywgKGVycm9yIGFzIEVycm9yKS5tZXNzYWdlLCB7IG9wZXJhdGlvbjogJ2hlYWx0aF9jaGVjaycgfSkuY2F0Y2goZXJyID0+IHtcbiAgICAgIGxvZ2dlci5lcnJvcignRmFpbGVkIHRvIHJlY29yZCBlcnJvciBtZXRyaWNzJywgeyBlcnJvcjogZXJyLm1lc3NhZ2UgfSk7XG4gICAgfSk7XG4gICAgXG4gICAgcmV0dXJuIGZhbHNlO1xuICB9XG59XG5cbi8qKlxuICogRXhlY3V0ZSBhIHRyYW5zYWN0aW9uIHdpdGggbG9nZ2luZyBhbmQgbWV0cmljc1xuICogVXNlZnVsIGZvciBvcGVyYXRpb25zIHRoYXQgbmVlZCB0byBiZSBhdG9taWNcbiAqL1xuZXhwb3J0IGFzeW5jIGZ1bmN0aW9uIGV4ZWN1dGVUcmFuc2FjdGlvbjxUPihcbiAgY2FsbGJhY2s6IChwcmlzbWE6IFByaXNtYUNsaWVudCkgPT4gUHJvbWlzZTxUPixcbiAgdHJhbnNhY3Rpb25OYW1lOiBzdHJpbmcgPSAndHJhbnNhY3Rpb24nXG4pOiBQcm9taXNlPFQ+IHtcbiAgY29uc3QgcHJpc21hQ2xpZW50ID0gZ2V0UHJpc21hKCk7XG4gIGNvbnN0IHRyYW5zYWN0aW9uSWQgPSBgJHt0cmFuc2FjdGlvbk5hbWV9XyR7RGF0ZS5ub3coKX1fJHtNYXRoLnJhbmRvbSgpLnRvU3RyaW5nKDM2KS5zdWJzdHIoMiwgOSl9YDtcbiAgY29uc3Qgc3RhcnRUaW1lID0gRGF0ZS5ub3coKTtcbiAgXG4gIGRiTG9nZ2VyLmxvZ1RyYW5zYWN0aW9uU3RhcnQodHJhbnNhY3Rpb25JZCwge1xuICAgIG9wZXJhdGlvbjogJ3RyYW5zYWN0aW9uX3N0YXJ0JyxcbiAgICB0cmFuc2FjdGlvbk5hbWUsXG4gIH0pO1xuICBcbiAgdHJ5IHtcbiAgICBjb25zdCByZXN1bHQgPSBhd2FpdCAocHJpc21hQ2xpZW50IGFzIGFueSkuJHRyYW5zYWN0aW9uKGNhbGxiYWNrKTtcbiAgICBcbiAgICBjb25zdCBkdXJhdGlvbiA9IERhdGUubm93KCkgLSBzdGFydFRpbWU7XG4gICAgZGJMb2dnZXIubG9nVHJhbnNhY3Rpb25Db21taXQodHJhbnNhY3Rpb25JZCwgZHVyYXRpb24sIHtcbiAgICAgIG9wZXJhdGlvbjogJ3RyYW5zYWN0aW9uX2NvbW1pdCcsXG4gICAgICB0cmFuc2FjdGlvbk5hbWUsXG4gICAgfSk7XG4gICAgXG4gICAgbWV0cmljc1NlcnZpY2UucmVjb3JkRGF0YWJhc2VPcGVyYXRpb24oJ3RyYW5zYWN0aW9uJywgZHVyYXRpb24sIHRydWUsIDEpLmNhdGNoKGVyciA9PiB7XG4gICAgICBsb2dnZXIuZXJyb3IoJ0ZhaWxlZCB0byByZWNvcmQgdHJhbnNhY3Rpb24gbWV0cmljcycsIHsgZXJyb3I6IGVyci5tZXNzYWdlIH0pO1xuICAgIH0pO1xuICAgIFxuICAgIHJldHVybiByZXN1bHQ7XG4gIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgY29uc3QgZHVyYXRpb24gPSBEYXRlLm5vdygpIC0gc3RhcnRUaW1lO1xuICAgIGRiTG9nZ2VyLmxvZ1RyYW5zYWN0aW9uUm9sbGJhY2sodHJhbnNhY3Rpb25JZCwgZHVyYXRpb24sIChlcnJvciBhcyBFcnJvcikubWVzc2FnZSwge1xuICAgICAgb3BlcmF0aW9uOiAndHJhbnNhY3Rpb25fcm9sbGJhY2snLFxuICAgICAgdHJhbnNhY3Rpb25OYW1lLFxuICAgIH0pO1xuICAgIFxuICAgIG1ldHJpY3NTZXJ2aWNlLnJlY29yZERhdGFiYXNlT3BlcmF0aW9uKCd0cmFuc2FjdGlvbicsIGR1cmF0aW9uLCBmYWxzZSwgMSkuY2F0Y2goZXJyID0+IHtcbiAgICAgIGxvZ2dlci5lcnJvcignRmFpbGVkIHRvIHJlY29yZCB0cmFuc2FjdGlvbiBtZXRyaWNzJywgeyBlcnJvcjogZXJyLm1lc3NhZ2UgfSk7XG4gICAgfSk7XG4gICAgbWV0cmljc1NlcnZpY2UucmVjb3JkRXJyb3IoJ1RyYW5zYWN0aW9uRmFpbGVkJywgKGVycm9yIGFzIEVycm9yKS5tZXNzYWdlLCB7IG9wZXJhdGlvbjogJ3RyYW5zYWN0aW9uJyB9KS5jYXRjaChlcnIgPT4ge1xuICAgICAgbG9nZ2VyLmVycm9yKCdGYWlsZWQgdG8gcmVjb3JkIGVycm9yIG1ldHJpY3MnLCB7IGVycm9yOiBlcnIubWVzc2FnZSB9KTtcbiAgICB9KTtcbiAgICBcbiAgICB0aHJvdyBlcnJvcjtcbiAgfVxufVxuIl19