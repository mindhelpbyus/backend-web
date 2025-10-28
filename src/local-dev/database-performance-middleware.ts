/**
 * Database Performance Middleware
 * Monitors DynamoDB operations and records performance metrics
 */

import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { PerformanceMonitor } from './performance-monitor';
import { createLogger } from '../../shared/logger';

const logger = createLogger('database-performance');

interface DatabaseOperation {
  operation: string;
  tableName: string;
  requestId: string;
  startTime: number;
}

export class DatabasePerformanceMiddleware {
  private performanceMonitor: PerformanceMonitor;
  private activeOperations: Map<string, DatabaseOperation> = new Map();

  constructor(performanceMonitor: PerformanceMonitor) {
    this.performanceMonitor = performanceMonitor;
  }

  /**
   * Wrap DynamoDB client with performance monitoring
   */
  wrapDynamoDBClient(client: DynamoDBDocumentClient, requestId: string): DynamoDBDocumentClient {
    const self = this;

    // Create a proxy to intercept method calls
    return new Proxy(client, {
      get(target, prop, receiver) {
        const originalMethod = target[prop as keyof DynamoDBDocumentClient];

        // Only wrap DynamoDB operation methods
        if (typeof originalMethod === 'function' && self.isDynamoDBOperation(prop as string)) {
          return function(...args: any[]) {
            const operationId = `${requestId}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
            const operation = prop as string;
            const tableName = self.extractTableName(args[0]);

            // Record operation start
            self.recordOperationStart(operationId, operation, tableName, requestId);

            // Call original method
            const result = originalMethod.apply(target, args);

            // Handle promise-based operations
            if (result && typeof result.then === 'function') {
              return result
                .then((response: any) => {
                  self.recordOperationEnd(operationId, response, null);
                  return response;
                })
                .catch((error: any) => {
                  self.recordOperationEnd(operationId, null, error);
                  throw error;
                });
            }

            // Handle synchronous operations (unlikely for DynamoDB)
            self.recordOperationEnd(operationId, result, null);
            return result;
          };
        }

        return Reflect.get(target, prop, receiver);
      }
    });
  }

  /**
   * Check if method is a DynamoDB operation
   */
  private isDynamoDBOperation(methodName: string): boolean {
    const dynamoOperations = [
      'get', 'put', 'update', 'delete', 'scan', 'query',
      'batchGet', 'batchWrite', 'transactGet', 'transactWrite'
    ];
    
    return dynamoOperations.some(op => methodName.toLowerCase().includes(op.toLowerCase()));
  }

  /**
   * Extract table name from operation parameters
   */
  private extractTableName(params: any): string {
    if (!params) return 'unknown';
    
    // Handle different parameter structures
    if (params.TableName) return params.TableName;
    if (params.RequestItems) {
      // Batch operations
      const tableNames = Object.keys(params.RequestItems);
      return tableNames.length > 0 ? tableNames[0] : 'batch-operation';
    }
    if (params.TransactItems && params.TransactItems.length > 0) {
      // Transaction operations
      const firstItem = params.TransactItems[0];
      const operation = Object.keys(firstItem)[0];
      return firstItem[operation]?.TableName || 'transaction-operation';
    }
    
    return 'unknown';
  }

  /**
   * Record operation start
   */
  private recordOperationStart(
    operationId: string,
    operation: string,
    tableName: string,
    requestId: string
  ): void {
    const operationData: DatabaseOperation = {
      operation,
      tableName,
      requestId,
      startTime: Date.now()
    };

    this.activeOperations.set(operationId, operationData);

    logger.debug('Database operation started', {
      operationId,
      operation,
      tableName,
      requestId
    });
  }

  /**
   * Record operation end
   */
  private recordOperationEnd(
    operationId: string,
    response: any,
    error: any
  ): void {
    const operationData = this.activeOperations.get(operationId);
    if (!operationData) {
      logger.warn('Operation data not found', { operationId });
      return;
    }

    const duration = Date.now() - operationData.startTime;
    const queryType = this.determineQueryType(operationData.operation);

    // Extract metrics from response
    let itemCount: number | undefined;
    let scannedCount: number | undefined;
    let consumedCapacity: number | undefined;

    if (response) {
      // Handle different response structures
      if (response.Count !== undefined) itemCount = response.Count;
      if (response.ScannedCount !== undefined) scannedCount = response.ScannedCount;
      if (response.ConsumedCapacity) {
        consumedCapacity = response.ConsumedCapacity.CapacityUnits;
      }
      if (response.Items && Array.isArray(response.Items)) {
        itemCount = response.Items.length;
      }
      if (response.Item) itemCount = 1;
    }

    // Record performance metric
    this.performanceMonitor.recordDatabaseMetric({
      operation: operationData.operation,
      tableName: operationData.tableName,
      duration,
      itemCount,
      scannedCount,
      consumedCapacity,
      requestId: operationData.requestId,
      error: error ? error.message : undefined,
      queryType
    });

    // Clean up
    this.activeOperations.delete(operationId);

    logger.debug('Database operation completed', {
      operationId,
      operation: operationData.operation,
      tableName: operationData.tableName,
      duration: `${duration}ms`,
      itemCount,
      scannedCount,
      success: !error
    });

    // Log performance warnings
    if (duration > 1000) {
      logger.warn('Slow database operation detected', {
        operation: operationData.operation,
        tableName: operationData.tableName,
        duration: `${duration}ms`,
        requestId: operationData.requestId
      });
    }

    if (scannedCount && itemCount && scannedCount > itemCount * 5) {
      logger.warn('Inefficient database query detected', {
        operation: operationData.operation,
        tableName: operationData.tableName,
        itemCount,
        scannedCount,
        efficiency: `${((itemCount / scannedCount) * 100).toFixed(1)}%`,
        requestId: operationData.requestId
      });
    }
  }

  /**
   * Determine query type from operation name
   */
  private determineQueryType(operation: string): 'get' | 'put' | 'update' | 'delete' | 'scan' | 'query' | 'batch' {
    const op = operation.toLowerCase();
    
    if (op.includes('get')) return 'get';
    if (op.includes('put')) return 'put';
    if (op.includes('update')) return 'update';
    if (op.includes('delete')) return 'delete';
    if (op.includes('scan')) return 'scan';
    if (op.includes('query')) return 'query';
    if (op.includes('batch') || op.includes('transact')) return 'batch';
    
    return 'get'; // Default fallback
  }

  /**
   * Get active operations count
   */
  getActiveOperationsCount(): number {
    return this.activeOperations.size;
  }

  /**
   * Get active operations details
   */
  getActiveOperations(): DatabaseOperation[] {
    return Array.from(this.activeOperations.values());
  }

  /**
   * Clear stale operations (operations that have been running too long)
   */
  clearStaleOperations(maxAgeMs: number = 60000): number {
    const now = Date.now();
    let clearedCount = 0;

    for (const [operationId, operation] of this.activeOperations) {
      if (now - operation.startTime > maxAgeMs) {
        logger.warn('Clearing stale database operation', {
          operationId,
          operation: operation.operation,
          tableName: operation.tableName,
          age: `${now - operation.startTime}ms`
        });
        
        this.activeOperations.delete(operationId);
        clearedCount++;
      }
    }

    return clearedCount;
  }
}

/**
 * Create a database performance middleware instance
 */
export function createDatabasePerformanceMiddleware(
  performanceMonitor: PerformanceMonitor
): DatabasePerformanceMiddleware {
  return new DatabasePerformanceMiddleware(performanceMonitor);
}

/**
 * Utility function to wrap DynamoDB client with performance monitoring
 */
export function wrapDynamoDBClientWithPerformanceMonitoring(
  client: DynamoDBDocumentClient,
  performanceMonitor: PerformanceMonitor,
  requestId: string
): DynamoDBDocumentClient {
  const middleware = new DatabasePerformanceMiddleware(performanceMonitor);
  return middleware.wrapDynamoDBClient(client, requestId);
}