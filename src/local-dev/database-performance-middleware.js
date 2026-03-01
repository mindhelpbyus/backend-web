"use strict";
/**
 * Database Performance Middleware
 * Monitors DynamoDB operations and records performance metrics
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.DatabasePerformanceMiddleware = void 0;
exports.createDatabasePerformanceMiddleware = createDatabasePerformanceMiddleware;
exports.wrapDynamoDBClientWithPerformanceMonitoring = wrapDynamoDBClientWithPerformanceMonitoring;
const logger_1 = require("../../shared/logger");
const logger = (0, logger_1.createLogger)('database-performance');
class DatabasePerformanceMiddleware {
    constructor(performanceMonitor) {
        this.activeOperations = new Map();
        this.performanceMonitor = performanceMonitor;
    }
    /**
     * Wrap DynamoDB client with performance monitoring
     */
    wrapDynamoDBClient(client, requestId) {
        const self = this;
        // Create a proxy to intercept method calls
        return new Proxy(client, {
            get(target, prop, receiver) {
                const originalMethod = target[prop];
                // Only wrap DynamoDB operation methods
                if (typeof originalMethod === 'function' && self.isDynamoDBOperation(prop)) {
                    return function (...args) {
                        const operationId = `${requestId}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
                        const operation = prop;
                        const tableName = self.extractTableName(args[0]);
                        // Record operation start
                        self.recordOperationStart(operationId, operation, tableName, requestId);
                        // Call original method
                        const result = originalMethod.apply(target, args);
                        // Handle promise-based operations
                        if (result && typeof result.then === 'function') {
                            return result
                                .then((response) => {
                                self.recordOperationEnd(operationId, response, null);
                                return response;
                            })
                                .catch((error) => {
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
    isDynamoDBOperation(methodName) {
        const dynamoOperations = [
            'get', 'put', 'update', 'delete', 'scan', 'query',
            'batchGet', 'batchWrite', 'transactGet', 'transactWrite'
        ];
        return dynamoOperations.some(op => methodName.toLowerCase().includes(op.toLowerCase()));
    }
    /**
     * Extract table name from operation parameters
     */
    extractTableName(params) {
        var _a;
        if (!params)
            return 'unknown';
        // Handle different parameter structures
        if (params.TableName)
            return params.TableName;
        if (params.RequestItems) {
            // Batch operations
            const tableNames = Object.keys(params.RequestItems);
            return tableNames.length > 0 ? tableNames[0] : 'batch-operation';
        }
        if (params.TransactItems && params.TransactItems.length > 0) {
            // Transaction operations
            const firstItem = params.TransactItems[0];
            const operation = Object.keys(firstItem)[0];
            return ((_a = firstItem[operation]) === null || _a === void 0 ? void 0 : _a.TableName) || 'transaction-operation';
        }
        return 'unknown';
    }
    /**
     * Record operation start
     */
    recordOperationStart(operationId, operation, tableName, requestId) {
        const operationData = {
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
    recordOperationEnd(operationId, response, error) {
        const operationData = this.activeOperations.get(operationId);
        if (!operationData) {
            logger.warn('Operation data not found', { operationId });
            return;
        }
        const duration = Date.now() - operationData.startTime;
        const queryType = this.determineQueryType(operationData.operation);
        // Extract metrics from response
        let itemCount;
        let scannedCount;
        let consumedCapacity;
        if (response) {
            // Handle different response structures
            if (response.Count !== undefined)
                itemCount = response.Count;
            if (response.ScannedCount !== undefined)
                scannedCount = response.ScannedCount;
            if (response.ConsumedCapacity) {
                consumedCapacity = response.ConsumedCapacity.CapacityUnits;
            }
            if (response.Items && Array.isArray(response.Items)) {
                itemCount = response.Items.length;
            }
            if (response.Item)
                itemCount = 1;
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
    determineQueryType(operation) {
        const op = operation.toLowerCase();
        if (op.includes('get'))
            return 'get';
        if (op.includes('put'))
            return 'put';
        if (op.includes('update'))
            return 'update';
        if (op.includes('delete'))
            return 'delete';
        if (op.includes('scan'))
            return 'scan';
        if (op.includes('query'))
            return 'query';
        if (op.includes('batch') || op.includes('transact'))
            return 'batch';
        return 'get'; // Default fallback
    }
    /**
     * Get active operations count
     */
    getActiveOperationsCount() {
        return this.activeOperations.size;
    }
    /**
     * Get active operations details
     */
    getActiveOperations() {
        return Array.from(this.activeOperations.values());
    }
    /**
     * Clear stale operations (operations that have been running too long)
     */
    clearStaleOperations(maxAgeMs = 60000) {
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
exports.DatabasePerformanceMiddleware = DatabasePerformanceMiddleware;
/**
 * Create a database performance middleware instance
 */
function createDatabasePerformanceMiddleware(performanceMonitor) {
    return new DatabasePerformanceMiddleware(performanceMonitor);
}
/**
 * Utility function to wrap DynamoDB client with performance monitoring
 */
function wrapDynamoDBClientWithPerformanceMonitoring(client, performanceMonitor, requestId) {
    const middleware = new DatabasePerformanceMiddleware(performanceMonitor);
    return middleware.wrapDynamoDBClient(client, requestId);
}
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiZGF0YWJhc2UtcGVyZm9ybWFuY2UtbWlkZGxld2FyZS5qcyIsInNvdXJjZVJvb3QiOiIiLCJzb3VyY2VzIjpbImRhdGFiYXNlLXBlcmZvcm1hbmNlLW1pZGRsZXdhcmUudHMiXSwibmFtZXMiOltdLCJtYXBwaW5ncyI6IjtBQUFBOzs7R0FHRzs7O0FBa1JILGtGQUlDO0FBS0Qsa0dBT0M7QUE5UkQsZ0RBQW1EO0FBRW5ELE1BQU0sTUFBTSxHQUFHLElBQUEscUJBQVksRUFBQyxzQkFBc0IsQ0FBQyxDQUFDO0FBU3BELE1BQWEsNkJBQTZCO0lBSXhDLFlBQVksa0JBQXNDO1FBRjFDLHFCQUFnQixHQUFtQyxJQUFJLEdBQUcsRUFBRSxDQUFDO1FBR25FLElBQUksQ0FBQyxrQkFBa0IsR0FBRyxrQkFBa0IsQ0FBQztJQUMvQyxDQUFDO0lBRUQ7O09BRUc7SUFDSCxrQkFBa0IsQ0FBQyxNQUE4QixFQUFFLFNBQWlCO1FBQ2xFLE1BQU0sSUFBSSxHQUFHLElBQUksQ0FBQztRQUVsQiwyQ0FBMkM7UUFDM0MsT0FBTyxJQUFJLEtBQUssQ0FBQyxNQUFNLEVBQUU7WUFDdkIsR0FBRyxDQUFDLE1BQU0sRUFBRSxJQUFJLEVBQUUsUUFBUTtnQkFDeEIsTUFBTSxjQUFjLEdBQUcsTUFBTSxDQUFDLElBQW9DLENBQUMsQ0FBQztnQkFFcEUsdUNBQXVDO2dCQUN2QyxJQUFJLE9BQU8sY0FBYyxLQUFLLFVBQVUsSUFBSSxJQUFJLENBQUMsbUJBQW1CLENBQUMsSUFBYyxDQUFDLEVBQUUsQ0FBQztvQkFDckYsT0FBTyxVQUFTLEdBQUcsSUFBVzt3QkFDNUIsTUFBTSxXQUFXLEdBQUcsR0FBRyxTQUFTLElBQUksSUFBSSxDQUFDLEdBQUcsRUFBRSxJQUFJLElBQUksQ0FBQyxNQUFNLEVBQUUsQ0FBQyxRQUFRLENBQUMsRUFBRSxDQUFDLENBQUMsTUFBTSxDQUFDLENBQUMsRUFBRSxDQUFDLENBQUMsRUFBRSxDQUFDO3dCQUM1RixNQUFNLFNBQVMsR0FBRyxJQUFjLENBQUM7d0JBQ2pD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QUcsRUFBRSxHQUFHLEdBQUcsR0FBRyxTQUFTLENBQUMsU0FBUyxJQUFJO2lCQUN0QyxDQUFDLENBQUM7Z0JBRUgsSUFBSSxDQUFDLGdCQUFnQixDQUFDLE1BQU0sQ0FBQyxXQUFXLENBQUMsQ0FBQztnQkFDMUMsWUFBWSxFQUFFLENBQUM7WUFDakIsQ0FBQztRQUNILENBQUM7UUFFRCxPQUFPLFlBQVksQ0FBQztJQUN0QixDQUFDO0NBQ0Y7QUE5UEQsc0VBOFBDO0FBRUQ7O0dBRUc7QUFDSCxTQUFnQixtQ0FBbUMsQ0FDakQsa0JBQXNDO0lBRXRDLE9BQU8sSUFBSSw2QkFBNkIsQ0FBQyxrQkFBa0IsQ0FBQyxDQUFDO0FBQy9ELENBQUM7QUFFRDs7R0FFRztBQUNILFNBQWdCLDJDQUEyQyxDQUN6RCxNQUE4QixFQUM5QixrQkFBc0MsRUFDdEMsU0FBaUI7SUFFakIsTUFBTSxVQUFVLEdBQUcsSUFBSSw2QkFBNkIsQ0FBQyxrQkFBa0IsQ0FBQyxDQUFDO0lBQ3pFLE9BQU8sVUFBVSxDQUFDLGtCQUFrQixDQUFDLE1BQU0sRUFBRSxTQUFTLENBQUMsQ0FBQztBQUMxRCxDQUFDIiwic291cmNlc0NvbnRlbnQiOlsiLyoqXG4gKiBEYXRhYmFzZSBQZXJmb3JtYW5jZSBNaWRkbGV3YXJlXG4gKiBNb25pdG9ycyBEeW5hbW9EQiBvcGVyYXRpb25zIGFuZCByZWNvcmRzIHBlcmZvcm1hbmNlIG1ldHJpY3NcbiAqL1xuXG5pbXBvcnQgeyBEeW5hbW9EQkRvY3VtZW50Q2xpZW50IH0gZnJvbSAnQGF3cy1zZGsvbGliLWR5bmFtb2RiJztcbmltcG9ydCB7IFBlcmZvcm1hbmNlTW9uaXRvciB9IGZyb20gJy4vcGVyZm9ybWFuY2UtbW9uaXRvcic7XG5pbXBvcnQgeyBjcmVhdGVMb2dnZXIgfSBmcm9tICcuLi8uLi9zaGFyZWQvbG9nZ2VyJztcblxuY29uc3QgbG9nZ2VyID0gY3JlYXRlTG9nZ2VyKCdkYXRhYmFzZS1wZXJmb3JtYW5jZScpO1xuXG5pbnRlcmZhY2UgRGF0YWJhc2VPcGVyYXRpb24ge1xuICBvcGVyYXRpb246IHN0cmluZztcbiAgdGFibGVOYW1lOiBzdHJpbmc7XG4gIHJlcXVlc3RJZDogc3RyaW5nO1xuICBzdGFydFRpbWU6IG51bWJlcjtcbn1cblxuZXhwb3J0IGNsYXNzIERhdGFiYXNlUGVyZm9ybWFuY2VNaWRkbGV3YXJlIHtcbiAgcHJpdmF0ZSBwZXJmb3JtYW5jZU1vbml0b3I6IFBlcmZvcm1hbmNlTW9uaXRvcjtcbiAgcHJpdmF0ZSBhY3RpdmVPcGVyYXRpb25zOiBNYXA8c3RyaW5nLCBEYXRhYmFzZU9wZXJhdGlvbj4gPSBuZXcgTWFwKCk7XG5cbiAgY29uc3RydWN0b3IocGVyZm9ybWFuY2VNb25pdG9yOiBQZXJmb3JtYW5jZU1vbml0b3IpIHtcbiAgICB0aGlzLnBlcmZvcm1hbmNlTW9uaXRvciA9IHBlcmZvcm1hbmNlTW9uaXRvcjtcbiAgfVxuXG4gIC8qKlxuICAgKiBXcmFwIER5bmFtb0RCIGNsaWVudCB3aXRoIHBlcmZvcm1hbmNlIG1vbml0b3JpbmdcbiAgICovXG4gIHdyYXBEeW5hbW9EQkNsaWVudChjbGllbnQ6IER5bmFtb0RCRG9jdW1lbnRDbGllbnQsIHJlcXVlc3RJZDogc3RyaW5nKTogRHluYW1vREJEb2N1bWVudENsaWVudCB7XG4gICAgY29uc3Qgc2VsZiA9IHRoaXM7XG5cbiAgICAvLyBDcmVhdGUgYSBwcm94eSB0byBpbnRlcmNlcHQgbWV0aG9kIGNhbGxzXG4gICAgcmV0dXJuIG5ldyBQcm94eShjbGllbnQsIHtcbiAgICAgIGdldCh0YXJnZXQsIHByb3AsIHJlY2VpdmVyKSB7XG4gICAgICAgIGNvbnN0IG9yaWdpbmFsTWV0aG9kID0gdGFyZ2V0W3Byb3AgYXMga2V5b2YgRHluYW1vREJEb2N1bWVudENsaWVudF07XG5cbiAgICAgICAgLy8gT25seSB3cmFwIER5bmFtb0RCIG9wZXJhdGlvbiBtZXRob2RzXG4gICAgICAgIGlmICh0eXBlb2Ygb3JpZ2luYWxNZXRob2QgPT09ICdmdW5jdGlvbicgJiYgc2VsZi5pc0R5bmFtb0RCT3BlcmF0aW9uKHByb3AgYXMgc3RyaW5nKSkge1xuICAgICAgICAgIHJldHVybiBmdW5jdGlvbiguLi5hcmdzOiBhbnlbXSkge1xuICAgICAgICAgICAgY29uc3Qgb3BlcmF0aW9uSWQgPSBgJHtyZXF1ZXN0SWR9LSR7RGF0ZS5ub3coKX0tJHtNYXRoLnJhbmRvbSgpLnRvU3RyaW5nKDM2KS5zdWJzdHIoMiwgOSl9YDtcbiAgICAgICAgICAgIGNvbnN0IG9wZXJhdGlvbiA9IHByb3AgYXMgc3RyaW5nO1xuICAgICAgICAgICAgY29uc3QgdGFibGVOYW1lID0gc2VsZi5leHRyYWN0VGFibGVOYW1lKGFyZ3NbMF0pO1xuXG4gICAgICAgICAgICAvLyBSZWNvcmQgb3BlcmF0aW9uIHN0YXJ0XG4gICAgICAgICAgICBzZWxmLnJlY29yZE9wZXJhdGlvblN0YXJ0KG9wZXJhdGlvbklkLCBvcGVyYXRpb24sIHRhYmxlTmFtZSwgcmVxdWVzdElkKTtcblxuICAgICAgICAgICAgLy8gQ2FsbCBvcmlnaW5hbCBtZXRob2RcbiAgICAgICAgICAgIGNvbnN0IHJlc3VsdCA9IG9yaWdpbmFsTWV0aG9kLmFwcGx5KHRhcmdldCwgYXJncyk7XG5cbiAgICAgICAgICAgIC8vIEhhbmRsZSBwcm9taXNlLWJhc2VkIG9wZXJhdGlvbnNcbiAgICAgICAgICAgIGlmIChyZXN1bHQgJiYgdHlwZW9mIHJlc3VsdC50aGVuID09PSAnZnVuY3Rpb24nKSB7XG4gICAgICAgICAgICAgIHJldHVybiByZXN1bHRcbiAgICAgICAgICAgICAgICAudGhlbigocmVzcG9uc2U6IGFueSkgPT4ge1xuICAgICAgICAgICAgICAgICAgc2VsZi5yZWNvcmRPcGVyYXRpb25FbmQob3BlcmF0aW9uSWQsIHJlc3BvbnNlLCBudWxsKTtcbiAgICAgICAgICAgICAgICAgIHJldHVybiByZXNwb25zZTtcbiAgICAgICAgICAgICAgICB9KVxuICAgICAgICAgICAgICAgIC5jYXRjaCgoZXJyb3I6IGFueSkgPT4ge1xuICAgICAgICAgICAgICAgICAgc2VsZi5yZWNvcmRPcGVyYXRpb25FbmQob3BlcmF0aW9uSWQsIG51bGwsIGVycm9yKTtcbiAgICAgICAgICAgICAgICAgIHRocm93IGVycm9yO1xuICAgICAgICAgICAgICAgIH0pO1xuICAgICAgICAgICAgfVxuXG4gICAgICAgICAgICAvLyBIYW5kbGUgc3luY2hyb25vdXMgb3BlcmF0aW9ucyAodW5saWtlbHkgZm9yIER5bmFtb0RCKVxuICAgICAgICAgICAgc2VsZi5yZWNvcmRPcGVyYXRpb25FbmQob3BlcmF0aW9uSWQsIHJlc3VsdCwgbnVsbCk7XG4gICAgICAgICAgICByZXR1cm4gcmVzdWx0O1xuICAgICAgICAgIH07XG4gICAgICAgIH1cblxuICAgICAgICByZXR1cm4gUmVmbGVjdC5nZXQodGFyZ2V0LCBwcm9wLCByZWNlaXZlcik7XG4gICAgICB9XG4gICAgfSk7XG4gIH1cblxuICAvKipcbiAgICogQ2hlY2sgaWYgbWV0aG9kIGlzIGEgRHluYW1vREIgb3BlcmF0aW9uXG4gICAqL1xuICBwcml2YXRlIGlzRHluYW1vREJPcGVyYXRpb24obWV0aG9kTmFtZTogc3RyaW5nKTogYm9vbGVhbiB7XG4gICAgY29uc3QgZHluYW1vT3BlcmF0aW9ucyA9IFtcbiAgICAgICdnZXQnLCAncHV0JywgJ3VwZGF0ZScsICdkZWxldGUnLCAnc2NhbicsICdxdWVyeScsXG4gICAgICAnYmF0Y2hHZXQnLCAnYmF0Y2hXcml0ZScsICd0cmFuc2FjdEdldCcsICd0cmFuc2FjdFdyaXRlJ1xuICAgIF07XG4gICAgXG4gICAgcmV0dXJuIGR5bmFtb09wZXJhdGlvbnMuc29tZShvcCA9PiBtZXRob2ROYW1lLnRvTG93ZXJDYXNlKCkuaW5jbHVkZXMob3AudG9Mb3dlckNhc2UoKSkpO1xuICB9XG5cbiAgLyoqXG4gICAqIEV4dHJhY3QgdGFibGUgbmFtZSBmcm9tIG9wZXJhdGlvbiBwYXJhbWV0ZXJzXG4gICAqL1xuICBwcml2YXRlIGV4dHJhY3RUYWJsZU5hbWUocGFyYW1zOiBhbnkpOiBzdHJpbmcge1xuICAgIGlmICghcGFyYW1zKSByZXR1cm4gJ3Vua25vd24nO1xuICAgIFxuICAgIC8vIEhhbmRsZSBkaWZmZXJlbnQgcGFyYW1ldGVyIHN0cnVjdHVyZXNcbiAgICBpZiAocGFyYW1zLlRhYmxlTmFtZSkgcmV0dXJuIHBhcmFtcy5UYWJsZU5hbWU7XG4gICAgaWYgKHBhcmFtcy5SZXF1ZXN0SXRlbXMpIHtcbiAgICAgIC8vIEJhdGNoIG9wZXJhdGlvbnNcbiAgICAgIGNvbnN0IHRhYmxlTmFtZXMgPSBPYmplY3Qua2V5cyhwYXJhbXMuUmVxdWVzdEl0ZW1zKTtcbiAgICAgIHJldHVybiB0YWJsZU5hbWVzLmxlbmd0aCA+IDAgPyB0YWJsZU5hbWVzWzBdIDogJ2JhdGNoLW9wZXJhdGlvbic7XG4gICAgfVxuICAgIGlmIChwYXJhbXMuVHJhbnNhY3RJdGVtcyAmJiBwYXJhbXMuVHJhbnNhY3RJdGVtcy5sZW5ndGggPiAwKSB7XG4gICAgICAvLyBUcmFuc2FjdGlvbiBvcGVyYXRpb25zXG4gICAgICBjb25zdCBmaXJzdEl0ZW0gPSBwYXJhbXMuVHJhbnNhY3RJdGVtc1swXTtcbiAgICAgIGNvbnN0IG9wZXJhdGlvbiA9IE9iamVjdC5rZXlzKGZpcnN0SXRlbSlbMF07XG4gICAgICByZXR1cm4gZmlyc3RJdGVtW29wZXJhdGlvbl0/LlRhYmxlTmFtZSB8fCAndHJhbnNhY3Rpb24tb3BlcmF0aW9uJztcbiAgICB9XG4gICAgXG4gICAgcmV0dXJuICd1bmtub3duJztcbiAgfVxuXG4gIC8qKlxuICAgKiBSZWNvcmQgb3BlcmF0aW9uIHN0YXJ0XG4gICAqL1xuICBwcml2YXRlIHJlY29yZE9wZXJhdGlvblN0YXJ0KFxuICAgIG9wZXJhdGlvbklkOiBzdHJpbmcsXG4gICAgb3BlcmF0aW9uOiBzdHJpbmcsXG4gICAgdGFibGVOYW1lOiBzdHJpbmcsXG4gICAgcmVxdWVzdElkOiBzdHJpbmdcbiAgKTogdm9pZCB7XG4gICAgY29uc3Qgb3BlcmF0aW9uRGF0YTogRGF0YWJhc2VPcGVyYXRpb24gPSB7XG4gICAgICBvcGVyYXRpb24sXG4gICAgICB0YWJsZU5hbWUsXG4gICAgICByZXF1ZXN0SWQsXG4gICAgICBzdGFydFRpbWU6IERhdGUubm93KClcbiAgICB9O1xuXG4gICAgdGhpcy5hY3RpdmVPcGVyYXRpb25zLnNldChvcGVyYXRpb25JZCwgb3BlcmF0aW9uRGF0YSk7XG5cbiAgICBsb2dnZXIuZGVidWcoJ0RhdGFiYXNlIG9wZXJhdGlvbiBzdGFydGVkJywge1xuICAgICAgb3BlcmF0aW9uSWQsXG4gICAgICBvcGVyYXRpb24sXG4gICAgICB0YWJsZU5hbWUsXG4gICAgICByZXF1ZXN0SWRcbiAgICB9KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZWNvcmQgb3BlcmF0aW9uIGVuZFxuICAgKi9cbiAgcHJpdmF0ZSByZWNvcmRPcGVyYXRpb25FbmQoXG4gICAgb3BlcmF0aW9uSWQ6IHN0cmluZyxcbiAgICByZXNwb25zZTogYW55LFxuICAgIGVycm9yOiBhbnlcbiAgKTogdm9pZCB7XG4gICAgY29uc3Qgb3BlcmF0aW9uRGF0YSA9IHRoaXMuYWN0aXZlT3BlcmF0aW9ucy5nZXQob3BlcmF0aW9uSWQpO1xuICAgIGlmICghb3BlcmF0aW9uRGF0YSkge1xuICAgICAgbG9nZ2VyLndhcm4oJ09wZXJhdGlvbiBkYXRhIG5vdCBmb3VuZCcsIHsgb3BlcmF0aW9uSWQgfSk7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgY29uc3QgZHVyYXRpb24gPSBEYXRlLm5vdygpIC0gb3BlcmF0aW9uRGF0YS5zdGFydFRpbWU7XG4gICAgY29uc3QgcXVlcnlUeXBlID0gdGhpcy5kZXRlcm1pbmVRdWVyeVR5cGUob3BlcmF0aW9uRGF0YS5vcGVyYXRpb24pO1xuXG4gICAgLy8gRXh0cmFjdCBtZXRyaWNzIGZyb20gcmVzcG9uc2VcbiAgICBsZXQgaXRlbUNvdW50OiBudW1iZXIgfCB1bmRlZmluZWQ7XG4gICAgbGV0IHNjYW5uZWRDb3VudDogbnVtYmVyIHwgdW5kZWZpbmVkO1xuICAgIGxldCBjb25zdW1lZENhcGFjaXR5OiBudW1iZXIgfCB1bmRlZmluZWQ7XG5cbiAgICBpZiAocmVzcG9uc2UpIHtcbiAgICAgIC8vIEhhbmRsZSBkaWZmZXJlbnQgcmVzcG9uc2Ugc3RydWN0dXJlc1xuICAgICAgaWYgKHJlc3BvbnNlLkNvdW50ICE9PSB1bmRlZmluZWQpIGl0ZW1Db3VudCA9IHJlc3BvbnNlLkNvdW50O1xuICAgICAgaWYgKHJlc3BvbnNlLlNjYW5uZWRDb3VudCAhPT0gdW5kZWZpbmVkKSBzY2FubmVkQ291bnQgPSByZXNwb25zZS5TY2FubmVkQ291bnQ7XG4gICAgICBpZiAocmVzcG9uc2UuQ29uc3VtZWRDYXBhY2l0eSkge1xuICAgICAgICBjb25zdW1lZENhcGFjaXR5ID0gcmVzcG9uc2UuQ29uc3VtZWRDYXBhY2l0eS5DYXBhY2l0eVVuaXRzO1xuICAgICAgfVxuICAgICAgaWYgKHJlc3BvbnNlLkl0ZW1zICYmIEFycmF5LmlzQXJyYXkocmVzcG9uc2UuSXRlbXMpKSB7XG4gICAgICAgIGl0ZW1Db3VudCA9IHJlc3BvbnNlLkl0ZW1zLmxlbmd0aDtcbiAgICAgIH1cbiAgICAgIGlmIChyZXNwb25zZS5JdGVtKSBpdGVtQ291bnQgPSAxO1xuICAgIH1cblxuICAgIC8vIFJlY29yZCBwZXJmb3JtYW5jZSBtZXRyaWNcbiAgICB0aGlzLnBlcmZvcm1hbmNlTW9uaXRvci5yZWNvcmREYXRhYmFzZU1ldHJpYyh7XG4gICAgICBvcGVyYXRpb246IG9wZXJhdGlvbkRhdGEub3BlcmF0aW9uLFxuICAgICAgdGFibGVOYW1lOiBvcGVyYXRpb25EYXRhLnRhYmxlTmFtZSxcbiAgICAgIGR1cmF0aW9uLFxuICAgICAgaXRlbUNvdW50LFxuICAgICAgc2Nhbm5lZENvdW50LFxuICAgICAgY29uc3VtZWRDYXBhY2l0eSxcbiAgICAgIHJlcXVlc3RJZDogb3BlcmF0aW9uRGF0YS5yZXF1ZXN0SWQsXG4gICAgICBlcnJvcjogZXJyb3IgPyBlcnJvci5tZXNzYWdlIDogdW5kZWZpbmVkLFxuICAgICAgcXVlcnlUeXBlXG4gICAgfSk7XG5cbiAgICAvLyBDbGVhbiB1cFxuICAgIHRoaXMuYWN0aXZlT3BlcmF0aW9ucy5kZWxldGUob3BlcmF0aW9uSWQpO1xuXG4gICAgbG9nZ2VyLmRlYnVnKCdEYXRhYmFzZSBvcGVyYXRpb24gY29tcGxldGVkJywge1xuICAgICAgb3BlcmF0aW9uSWQsXG4gICAgICBvcGVyYXRpb246IG9wZXJhdGlvbkRhdGEub3BlcmF0aW9uLFxuICAgICAgdGFibGVOYW1lOiBvcGVyYXRpb25EYXRhLnRhYmxlTmFtZSxcbiAgICAgIGR1cmF0aW9uOiBgJHtkdXJhdGlvbn1tc2AsXG4gICAgICBpdGVtQ291bnQsXG4gICAgICBzY2FubmVkQ291bnQsXG4gICAgICBzdWNjZXNzOiAhZXJyb3JcbiAgICB9KTtcblxuICAgIC8vIExvZyBwZXJmb3JtYW5jZSB3YXJuaW5nc1xuICAgIGlmIChkdXJhdGlvbiA+IDEwMDApIHtcbiAgICAgIGxvZ2dlci53YXJuKCdTbG93IGRhdGFiYXNlIG9wZXJhdGlvbiBkZXRlY3RlZCcsIHtcbiAgICAgICAgb3BlcmF0aW9uOiBvcGVyYXRpb25EYXRhLm9wZXJhdGlvbixcbiAgICAgICAgdGFibGVOYW1lOiBvcGVyYXRpb25EYXRhLnRhYmxlTmFtZSxcbiAgICAgICAgZHVyYXRpb246IGAke2R1cmF0aW9ufW1zYCxcbiAgICAgICAgcmVxdWVzdElkOiBvcGVyYXRpb25EYXRhLnJlcXVlc3RJZFxuICAgICAgfSk7XG4gICAgfVxuXG4gICAgaWYgKHNjYW5uZWRDb3VudCAmJiBpdGVtQ291bnQgJiYgc2Nhbm5lZENvdW50ID4gaXRlbUNvdW50ICogNSkge1xuICAgICAgbG9nZ2VyLndhcm4oJ0luZWZmaWNpZW50IGRhdGFiYXNlIHF1ZXJ5IGRldGVjdGVkJywge1xuICAgICAgICBvcGVyYXRpb246IG9wZXJhdGlvbkRhdGEub3BlcmF0aW9uLFxuICAgICAgICB0YWJsZU5hbWU6IG9wZXJhdGlvbkRhdGEudGFibGVOYW1lLFxuICAgICAgICBpdGVtQ291bnQsXG4gICAgICAgIHNjYW5uZWRDb3VudCxcbiAgICAgICAgZWZmaWNpZW5jeTogYCR7KChpdGVtQ291bnQgLyBzY2FubmVkQ291bnQpICogMTAwKS50b0ZpeGVkKDEpfSVgLFxuICAgICAgICByZXF1ZXN0SWQ6IG9wZXJhdGlvbkRhdGEucmVxdWVzdElkXG4gICAgICB9KTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogRGV0ZXJtaW5lIHF1ZXJ5IHR5cGUgZnJvbSBvcGVyYXRpb24gbmFtZVxuICAgKi9cbiAgcHJpdmF0ZSBkZXRlcm1pbmVRdWVyeVR5cGUob3BlcmF0aW9uOiBzdHJpbmcpOiAnZ2V0JyB8ICdwdXQnIHwgJ3VwZGF0ZScgfCAnZGVsZXRlJyB8ICdzY2FuJyB8ICdxdWVyeScgfCAnYmF0Y2gnIHtcbiAgICBjb25zdCBvcCA9IG9wZXJhdGlvbi50b0xvd2VyQ2FzZSgpO1xuICAgIFxuICAgIGlmIChvcC5pbmNsdWRlcygnZ2V0JykpIHJldHVybiAnZ2V0JztcbiAgICBpZiAob3AuaW5jbHVkZXMoJ3B1dCcpKSByZXR1cm4gJ3B1dCc7XG4gICAgaWYgKG9wLmluY2x1ZGVzKCd1cGRhdGUnKSkgcmV0dXJuICd1cGRhdGUnO1xuICAgIGlmIChvcC5pbmNsdWRlcygnZGVsZXRlJykpIHJldHVybiAnZGVsZXRlJztcbiAgICBpZiAob3AuaW5jbHVkZXMoJ3NjYW4nKSkgcmV0dXJuICdzY2FuJztcbiAgICBpZiAob3AuaW5jbHVkZXMoJ3F1ZXJ5JykpIHJldHVybiAncXVlcnknO1xuICAgIGlmIChvcC5pbmNsdWRlcygnYmF0Y2gnKSB8fCBvcC5pbmNsdWRlcygndHJhbnNhY3QnKSkgcmV0dXJuICdiYXRjaCc7XG4gICAgXG4gICAgcmV0dXJuICdnZXQnOyAvLyBEZWZhdWx0IGZhbGxiYWNrXG4gIH1cblxuICAvKipcbiAgICogR2V0IGFjdGl2ZSBvcGVyYXRpb25zIGNvdW50XG4gICAqL1xuICBnZXRBY3RpdmVPcGVyYXRpb25zQ291bnQoKTogbnVtYmVyIHtcbiAgICByZXR1cm4gdGhpcy5hY3RpdmVPcGVyYXRpb25zLnNpemU7XG4gIH1cblxuICAvKipcbiAgICogR2V0IGFjdGl2ZSBvcGVyYXRpb25zIGRldGFpbHNcbiAgICovXG4gIGdldEFjdGl2ZU9wZXJhdGlvbnMoKTogRGF0YWJhc2VPcGVyYXRpb25bXSB7XG4gICAgcmV0dXJuIEFycmF5LmZyb20odGhpcy5hY3RpdmVPcGVyYXRpb25zLnZhbHVlcygpKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDbGVhciBzdGFsZSBvcGVyYXRpb25zIChvcGVyYXRpb25zIHRoYXQgaGF2ZSBiZWVuIHJ1bm5pbmcgdG9vIGxvbmcpXG4gICAqL1xuICBjbGVhclN0YWxlT3BlcmF0aW9ucyhtYXhBZ2VNczogbnVtYmVyID0gNjAwMDApOiBudW1iZXIge1xuICAgIGNvbnN0IG5vdyA9IERhdGUubm93KCk7XG4gICAgbGV0IGNsZWFyZWRDb3VudCA9IDA7XG5cbiAgICBmb3IgKGNvbnN0IFtvcGVyYXRpb25JZCwgb3BlcmF0aW9uXSBvZiB0aGlzLmFjdGl2ZU9wZXJhdGlvbnMpIHtcbiAgICAgIGlmIChub3cgLSBvcGVyYXRpb24uc3RhcnRUaW1lID4gbWF4QWdlTXMpIHtcbiAgICAgICAgbG9nZ2VyLndhcm4oJ0NsZWFyaW5nIHN0YWxlIGRhdGFiYXNlIG9wZXJhdGlvbicsIHtcbiAgICAgICAgICBvcGVyYXRpb25JZCxcbiAgICAgICAgICBvcGVyYXRpb246IG9wZXJhdGlvbi5vcGVyYXRpb24sXG4gICAgICAgICAgdGFibGVOYW1lOiBvcGVyYXRpb24udGFibGVOYW1lLFxuICAgICAgICAgIGFnZTogYCR7bm93IC0gb3BlcmF0aW9uLnN0YXJ0VGltZX1tc2BcbiAgICAgICAgfSk7XG4gICAgICAgIFxuICAgICAgICB0aGlzLmFjdGl2ZU9wZXJhdGlvbnMuZGVsZXRlKG9wZXJhdGlvbklkKTtcbiAgICAgICAgY2xlYXJlZENvdW50Kys7XG4gICAgICB9XG4gICAgfVxuXG4gICAgcmV0dXJuIGNsZWFyZWRDb3VudDtcbiAgfVxufVxuXG4vKipcbiAqIENyZWF0ZSBhIGRhdGFiYXNlIHBlcmZvcm1hbmNlIG1pZGRsZXdhcmUgaW5zdGFuY2VcbiAqL1xuZXhwb3J0IGZ1bmN0aW9uIGNyZWF0ZURhdGFiYXNlUGVyZm9ybWFuY2VNaWRkbGV3YXJlKFxuICBwZXJmb3JtYW5jZU1vbml0b3I6IFBlcmZvcm1hbmNlTW9uaXRvclxuKTogRGF0YWJhc2VQZXJmb3JtYW5jZU1pZGRsZXdhcmUge1xuICByZXR1cm4gbmV3IERhdGFiYXNlUGVyZm9ybWFuY2VNaWRkbGV3YXJlKHBlcmZvcm1hbmNlTW9uaXRvcik7XG59XG5cbi8qKlxuICogVXRpbGl0eSBmdW5jdGlvbiB0byB3cmFwIER5bmFtb0RCIGNsaWVudCB3aXRoIHBlcmZvcm1hbmNlIG1vbml0b3JpbmdcbiAqL1xuZXhwb3J0IGZ1bmN0aW9uIHdyYXBEeW5hbW9EQkNsaWVudFdpdGhQZXJmb3JtYW5jZU1vbml0b3JpbmcoXG4gIGNsaWVudDogRHluYW1vREJEb2N1bWVudENsaWVudCxcbiAgcGVyZm9ybWFuY2VNb25pdG9yOiBQZXJmb3JtYW5jZU1vbml0b3IsXG4gIHJlcXVlc3RJZDogc3RyaW5nXG4pOiBEeW5hbW9EQkRvY3VtZW50Q2xpZW50IHtcbiAgY29uc3QgbWlkZGxld2FyZSA9IG5ldyBEYXRhYmFzZVBlcmZvcm1hbmNlTWlkZGxld2FyZShwZXJmb3JtYW5jZU1vbml0b3IpO1xuICByZXR1cm4gbWlkZGxld2FyZS53cmFwRHluYW1vREJDbGllbnQoY2xpZW50LCByZXF1ZXN0SWQpO1xufSJdfQ==