import { PrismaClient } from '@prisma/client';
import { Logger } from '../shared/logger';
import { getDatabaseOperationLogger, DatabaseOperationType } from './database-operation-logger';
import { getCloudWatchMetricsService } from './cloudwatch-metrics-service';

/**
 * Prisma Operations Logger
 * Wraps Prisma operations with comprehensive logging and metrics
 */
export class PrismaOperationsLogger {
  private logger: Logger;
  private dbLogger = getDatabaseOperationLogger();
  private metricsService = getCloudWatchMetricsService();

  constructor(service: string = 'PrismaOperations') {
    this.logger = new Logger(service);
  }

  /**
   * Log and measure a create operation
   */
  async logCreate<T>(
    model: string,
    operation: () => Promise<T>,
    context?: any
  ): Promise<T> {
    const startTime = Date.now();
    const operationContext = {
      ...context,
      model,
      operation: 'create',
    };

    try {
      this.logger.debug(`Creating ${model}`, operationContext);
      
      const result = await operation();
      
      const duration = Date.now() - startTime;
      this.dbLogger.logSuccess(DatabaseOperationType.CREATE, model, duration, 1, operationContext);
      this.metricsService.recordDatabaseOperation('CREATE', model, duration, true, 1);
      
      return result;
    } catch (error) {
      const duration = Date.now() - startTime;
      this.dbLogger.logError(DatabaseOperationType.CREATE, model, duration, error as Error, operationContext);
      this.metricsService.recordError('CreateFailed', 'CREATE', model);
      throw error;
    }
  }

  /**
   * Log and measure a read operation
   */
  async logRead<T>(
    model: string,
    operation: () => Promise<T>,
    context?: any
  ): Promise<T> {
    const startTime = Date.now();
    const operationContext = {
      ...context,
      model,
      operation: 'read',
    };

    try {
      this.logger.debug(`Reading ${model}`, operationContext);
      
      const result = await operation();
      
      const duration = Date.now() - startTime;
      const rowsReturned = Array.isArray(result) ? result.length : (result ? 1 : 0);
      
      this.dbLogger.logSuccess(DatabaseOperationType.READ, model, duration, rowsReturned, operationContext);
      this.metricsService.recordDatabaseOperation('READ', model, duration, true, rowsReturned);
      
      return result;
    } catch (error) {
      const duration = Date.now() - startTime;
      this.dbLogger.logError(DatabaseOperationType.READ, model, duration, error as Error, operationContext);
      this.metricsService.recordError('ReadFailed', 'READ', model);
      throw error;
    }
  }

  /**
   * Log and measure an update operation
   */
  async logUpdate<T>(
    model: string,
    operation: () => Promise<T>,
    context?: any
  ): Promise<T> {
    const startTime = Date.now();
    const operationContext = {
      ...context,
      model,
      operation: 'update',
    };

    try {
      this.logger.debug(`Updating ${model}`, operationContext);
      
      const result = await operation();
      
      const duration = Date.now() - startTime;
      this.dbLogger.logSuccess(DatabaseOperationType.UPDATE, model, duration, 1, operationContext);
      this.metricsService.recordDatabaseOperation('UPDATE', model, duration, true, 1);
      
      return result;
    } catch (error) {
      const duration = Date.now() - startTime;
      this.dbLogger.logError(DatabaseOperationType.UPDATE, model, duration, error as Error, operationContext);
      this.metricsService.recordError('UpdateFailed', 'UPDATE', model);
      throw error;
    }
  }

  /**
   * Log and measure a delete operation
   */
  async logDelete<T>(
    model: string,
    operation: () => Promise<T>,
    context?: any
  ): Promise<T> {
    const startTime = Date.now();
    const operationContext = {
      ...context,
      model,
      operation: 'delete',
    };

    try {
      this.logger.debug(`Deleting ${model}`, operationContext);
      
      const result = await operation();
      
      const duration = Date.now() - startTime;
      this.dbLogger.logSuccess(DatabaseOperationType.DELETE, model, duration, 1, operationContext);
      this.metricsService.recordDatabaseOperation('DELETE', model, duration, true, 1);
      
      return result;
    } catch (error) {
      const duration = Date.now() - startTime;
      this.dbLogger.logError(DatabaseOperationType.DELETE, model, duration, error as Error, operationContext);
      this.metricsService.recordError('DeleteFailed', 'DELETE', model);
      throw error;
    }
  }

  /**
   * Log and measure a query operation
   */
  async logQuery<T>(
    model: string,
    operation: () => Promise<T>,
    context?: any
  ): Promise<T> {
    const startTime = Date.now();
    const operationContext = {
      ...context,
      model,
      operation: 'query',
    };

    try {
      this.logger.debug(`Querying ${model}`, operationContext);
      
      const result = await operation();
      
      const duration = Date.now() - startTime;
      const rowsReturned = Array.isArray(result) ? result.length : (result ? 1 : 0);
      
      this.dbLogger.logSuccess(DatabaseOperationType.QUERY, model, duration, rowsReturned, operationContext);
      this.metricsService.recordDatabaseOperation('QUERY', model, duration, true, rowsReturned);
      
      return result;
    } catch (error) {
      const duration = Date.now() - startTime;
      this.dbLogger.logError(DatabaseOperationType.QUERY, model, duration, error as Error, operationContext);
      this.metricsService.recordError('QueryFailed', 'QUERY', model);
      throw error;
    }
  }

  /**
   * Log and measure a batch operation
   */
  async logBatch<T>(
    model: string,
    operationType: 'CREATE' | 'UPDATE' | 'DELETE',
    itemCount: number,
    operation: () => Promise<T>,
    context?: any
  ): Promise<T> {
    const startTime = Date.now();
    const operationContext = {
      ...context,
      model,
      operation: `batch_${operationType.toLowerCase()}`,
      itemCount,
    };

    try {
      this.logger.debug(`Batch ${operationType} on ${model}: ${itemCount} items`, operationContext);
      
      const result = await operation();
      
      const duration = Date.now() - startTime;
      this.dbLogger.logBatchOperation(
        DatabaseOperationType[operationType as keyof typeof DatabaseOperationType],
        model,
        itemCount,
        duration,
        true,
        operationContext
      );
      this.metricsService.recordBatchOperation(operationType, model, itemCount, duration, true);
      
      return result;
    } catch (error) {
      const duration = Date.now() - startTime;
      this.logger.error(`Batch ${operationType} on ${model} failed`, operationContext, error as Error);
      this.dbLogger.logBatchOperation(
        DatabaseOperationType[operationType as keyof typeof DatabaseOperationType],
        model,
        itemCount,
        duration,
        false,
        operationContext
      );
      this.metricsService.recordBatchOperation(operationType, model, itemCount, duration, false);
      throw error;
    }
  }

  /**
   * Log connection pool metrics
   */
  logConnectionPoolMetrics(
    activeConnections: number,
    idleConnections: number,
    totalConnections: number,
    context?: any
  ): void {
    const operationContext = {
      ...context,
      operation: 'connection_pool_metrics',
    };

    this.dbLogger.logConnectionPoolMetrics(
      activeConnections,
      idleConnections,
      totalConnections,
      operationContext
    );

    this.metricsService.recordConnectionPoolMetrics(
      activeConnections,
      idleConnections,
      totalConnections
    );
  }

  /**
   * Log data validation
   */
  logDataValidation(
    model: string,
    isValid: boolean,
    errors?: string[],
    context?: any
  ): void {
    const operationContext = {
      ...context,
      model,
      operation: 'data_validation',
    };

    this.dbLogger.logDataValidation(model, isValid, errors, operationContext);

    if (!isValid) {
      this.metricsService.recordError('ValidationFailed', 'validation', model);
    }
  }

  /**
   * Log constraint violation
   */
  logConstraintViolation(
    model: string,
    constraint: string,
    value: any,
    context?: any
  ): void {
    const operationContext = {
      ...context,
      model,
      constraint,
      operation: 'constraint_violation',
    };

    this.dbLogger.logConstraintViolation(model, constraint, value, operationContext);
    this.metricsService.recordError('ConstraintViolation', 'constraint', model);
  }

  /**
   * Get logger instance
   */
  getLogger(): Logger {
    return this.logger;
  }
}

/**
 * Singleton instance
 */
let prismaOperationsLogger: PrismaOperationsLogger;

/**
 * Get or create Prisma operations logger
 */
export function getPrismaOperationsLogger(): PrismaOperationsLogger {
  if (!prismaOperationsLogger) {
    prismaOperationsLogger = new PrismaOperationsLogger();
  }
  return prismaOperationsLogger;
}
