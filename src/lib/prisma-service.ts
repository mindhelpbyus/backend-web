/**
 * Prisma Service Layer
 * Provides singleton instance of Prisma Client for all Lambda functions
 * Handles connection pooling and lifecycle management
 * Integrates logging and CloudWatch metrics
 */

import { PrismaClient } from '@prisma/client';
import { Logger } from '../shared/logger';
import { getDatabaseOperationLogger } from './database-operation-logger';
import { CloudWatchMetricsService } from './cloudwatch-metrics-service';

let prisma: PrismaClient | null = null;
const logger = new Logger('PrismaService');
const dbLogger = getDatabaseOperationLogger();
const metricsService = new CloudWatchMetricsService();

/**
 * Get or create Prisma Client instance
 * Uses singleton pattern to reuse connections across Lambda invocations
 * Integrates logging and metrics collection
 */
export function getPrisma(): PrismaClient {
  if (!prisma) {
    prisma = new PrismaClient({
      log: process.env.LOG_LEVEL === 'debug' 
        ? ['query', 'error', 'warn'] 
        : ['error'],
      errorFormat: 'pretty',
    });

    // Set up event listeners for logging and metrics
    setupPrismaLogging(prisma);
    setupPrismaMetrics(prisma);

    // Handle connection errors
    (prisma as any).$on('error', (e: any) => {
      logger.error('Prisma error event', {
        operation: 'prisma_error',
        errorCode: (e as any).code,
        errorMessage: e.message,
      }, e as Error);
      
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
function setupPrismaLogging(prismaClient: PrismaClient): void {
  (prismaClient as any).$on('query', (e: any) => {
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
function setupPrismaMetrics(prismaClient: PrismaClient): void {
  (prismaClient as any).$on('query', (e: any) => {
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
export async function disconnectPrisma(): Promise<void> {
  if (prisma) {
    await prisma.$disconnect();
    prisma = null;
  }
}

/**
 * Health check for database connection
 */
export async function checkDatabaseHealth(): Promise<boolean> {
  try {
    const prismaClient = getPrisma();
    const startTime = Date.now();
    
    await prismaClient.$queryRaw`SELECT 1`;
    
    const duration = Date.now() - startTime;
    logger.info('Database health check passed', {
      operation: 'health_check',
      duration,
    });
    
    metricsService.recordCustomMetric('HealthCheckLatency', duration, 'Milliseconds').catch(err => {
      logger.error('Failed to record health check metrics', { error: err.message });
    });
    
    return true;
  } catch (error) {
    logger.error('Database health check failed', {
      operation: 'health_check_error',
    }, error as Error);
    
    metricsService.recordError('HealthCheckFailed', (error as Error).message, { operation: 'health_check' }).catch(err => {
      logger.error('Failed to record error metrics', { error: err.message });
    });
    
    return false;
  }
}

/**
 * Execute a transaction with logging and metrics
 * Useful for operations that need to be atomic
 */
export async function executeTransaction<T>(
  callback: (prisma: PrismaClient) => Promise<T>,
  transactionName: string = 'transaction'
): Promise<T> {
  const prismaClient = getPrisma();
  const transactionId = `${transactionName}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  const startTime = Date.now();
  
  dbLogger.logTransactionStart(transactionId, {
    operation: 'transaction_start',
    transactionName,
  });
  
  try {
    const result = await (prismaClient as any).$transaction(callback);
    
    const duration = Date.now() - startTime;
    dbLogger.logTransactionCommit(transactionId, duration, {
      operation: 'transaction_commit',
      transactionName,
    });
    
    metricsService.recordDatabaseOperation('transaction', duration, true, 1).catch(err => {
      logger.error('Failed to record transaction metrics', { error: err.message });
    });
    
    return result;
  } catch (error) {
    const duration = Date.now() - startTime;
    dbLogger.logTransactionRollback(transactionId, duration, (error as Error).message, {
      operation: 'transaction_rollback',
      transactionName,
    });
    
    metricsService.recordDatabaseOperation('transaction', duration, false, 1).catch(err => {
      logger.error('Failed to record transaction metrics', { error: err.message });
    });
    metricsService.recordError('TransactionFailed', (error as Error).message, { operation: 'transaction' }).catch(err => {
      logger.error('Failed to record error metrics', { error: err.message });
    });
    
    throw error;
  }
}
