"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PrismaOperationsLogger = void 0;
exports.getPrismaOperationsLogger = getPrismaOperationsLogger;
const logger_1 = require("../shared/logger");
const database_operation_logger_1 = require("./database-operation-logger");
const cloudwatch_metrics_service_1 = require("./cloudwatch-metrics-service");
/**
 * Prisma Operations Logger
 * Wraps Prisma operations with comprehensive logging and metrics
 */
class PrismaOperationsLogger {
    constructor(service = 'PrismaOperations') {
        this.dbLogger = (0, database_operation_logger_1.getDatabaseOperationLogger)();
        this.metricsService = (0, cloudwatch_metrics_service_1.getCloudWatchMetricsService)();
        this.logger = new logger_1.Logger(service);
    }
    /**
     * Log and measure a create operation
     */
    async logCreate(model, operation, context) {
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
            this.dbLogger.logSuccess(database_operation_logger_1.DatabaseOperationType.CREATE, model, duration, 1, operationContext);
            this.metricsService.recordDatabaseOperation('CREATE', model, duration, true, 1);
            return result;
        }
        catch (error) {
            const duration = Date.now() - startTime;
            this.dbLogger.logError(database_operation_logger_1.DatabaseOperationType.CREATE, model, duration, error, operationContext);
            this.metricsService.recordError('CreateFailed', 'CREATE', model);
            throw error;
        }
    }
    /**
     * Log and measure a read operation
     */
    async logRead(model, operation, context) {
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
            this.dbLogger.logSuccess(database_operation_logger_1.DatabaseOperationType.READ, model, duration, rowsReturned, operationContext);
            this.metricsService.recordDatabaseOperation('READ', model, duration, true, rowsReturned);
            return result;
        }
        catch (error) {
            const duration = Date.now() - startTime;
            this.dbLogger.logError(database_operation_logger_1.DatabaseOperationType.READ, model, duration, error, operationContext);
            this.metricsService.recordError('ReadFailed', 'READ', model);
            throw error;
        }
    }
    /**
     * Log and measure an update operation
     */
    async logUpdate(model, operation, context) {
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
            this.dbLogger.logSuccess(database_operation_logger_1.DatabaseOperationType.UPDATE, model, duration, 1, operationContext);
            this.metricsService.recordDatabaseOperation('UPDATE', model, duration, true, 1);
            return result;
        }
        catch (error) {
            const duration = Date.now() - startTime;
            this.dbLogger.logError(database_operation_logger_1.DatabaseOperationType.UPDATE, model, duration, error, operationContext);
            this.metricsService.recordError('UpdateFailed', 'UPDATE', model);
            throw error;
        }
    }
    /**
     * Log and measure a delete operation
     */
    async logDelete(model, operation, context) {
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
            this.dbLogger.logSuccess(database_operation_logger_1.DatabaseOperationType.DELETE, model, duration, 1, operationContext);
            this.metricsService.recordDatabaseOperation('DELETE', model, duration, true, 1);
            return result;
        }
        catch (error) {
            const duration = Date.now() - startTime;
            this.dbLogger.logError(database_operation_logger_1.DatabaseOperationType.DELETE, model, duration, error, operationContext);
            this.metricsService.recordError('DeleteFailed', 'DELETE', model);
            throw error;
        }
    }
    /**
     * Log and measure a query operation
     */
    async logQuery(model, operation, context) {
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
            this.dbLogger.logSuccess(database_operation_logger_1.DatabaseOperationType.QUERY, model, duration, rowsReturned, operationContext);
            this.metricsService.recordDatabaseOperation('QUERY', model, duration, true, rowsReturned);
            return result;
        }
        catch (error) {
            const duration = Date.now() - startTime;
            this.dbLogger.logError(database_operation_logger_1.DatabaseOperationType.QUERY, model, duration, error, operationContext);
            this.metricsService.recordError('QueryFailed', 'QUERY', model);
            throw error;
        }
    }
    /**
     * Log and measure a batch operation
     */
    async logBatch(model, operationType, itemCount, operation, context) {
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
            this.dbLogger.logBatchOperation(database_operation_logger_1.DatabaseOperationType[operationType], model, itemCount, duration, true, operationContext);
            this.metricsService.recordBatchOperation(operationType, model, itemCount, duration, true);
            return result;
        }
        catch (error) {
            const duration = Date.now() - startTime;
            this.logger.error(`Batch ${operationType} on ${model} failed`, operationContext, error);
            this.dbLogger.logBatchOperation(database_operation_logger_1.DatabaseOperationType[operationType], model, itemCount, duration, false, operationContext);
            this.metricsService.recordBatchOperation(operationType, model, itemCount, duration, false);
            throw error;
        }
    }
    /**
     * Log connection pool metrics
     */
    logConnectionPoolMetrics(activeConnections, idleConnections, totalConnections, context) {
        const operationContext = {
            ...context,
            operation: 'connection_pool_metrics',
        };
        this.dbLogger.logConnectionPoolMetrics(activeConnections, idleConnections, totalConnections, operationContext);
        this.metricsService.recordConnectionPoolMetrics(activeConnections, idleConnections, totalConnections);
    }
    /**
     * Log data validation
     */
    logDataValidation(model, isValid, errors, context) {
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
    logConstraintViolation(model, constraint, value, context) {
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
    getLogger() {
        return this.logger;
    }
}
exports.PrismaOperationsLogger = PrismaOperationsLogger;
/**
 * Singleton instance
 */
let prismaOperationsLogger;
/**
 * Get or create Prisma operations logger
 */
function getPrismaOperationsLogger() {
    if (!prismaOperationsLogger) {
        prismaOperationsLogger = new PrismaOperationsLogger();
    }
    return prismaOperationsLogger;
}
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoicHJpc21hLW9wZXJhdGlvbnMtbG9nZ2VyLmpzIiwic291cmNlUm9vdCI6IiIsInNvdXJjZXMiOlsicHJpc21hLW9wZXJhdGlvbnMtbG9nZ2VyLnRzIl0sIm5hbWVzIjpbXSwibWFwcGluZ3MiOiI7OztBQW9VQSw4REFLQztBQXhVRCw2Q0FBMEM7QUFDMUMsMkVBQWdHO0FBQ2hHLDZFQUEyRTtBQUUzRTs7O0dBR0c7QUFDSCxNQUFhLHNCQUFzQjtJQUtqQyxZQUFZLFVBQWtCLGtCQUFrQjtRQUh4QyxhQUFRLEdBQUcsSUFBQSxzREFBMEIsR0FBRSxDQUFDO1FBQ3hDLG1CQUFjLEdBQUcsSUFBQSx3REFBMkIsR0FBRSxDQUFDO1FBR3JELElBQUksQ0FBQyxNQUFNLEdBQUcsSUFBSSxlQUFNLENBQUMsT0FBTyxDQUFDLENBQUM7SUFDcEMsQ0FBQztJQUVEOztPQUVHO0lBQ0gsS0FBSyxDQUFDLFNBQVMsQ0FDYixLQUFhLEVBQ2IsU0FBMkIsRUFDM0IsT0FBYTtRQUViLE1BQU0sU0FBUyxHQUFHLElBQUksQ0FBQyxHQUFHLEVBQUUsQ0FBQztRQUM3QixNQUFNLGdCQUFnQixHQUFHO1lBQ3ZCLEdBQUcsT0FBTztZQUNWLEtBQUs7WUFDTCxTQUFTLEVBQUUsUUFBUTtTQUNwQixDQUFDO1FBRUYsSUFBSSxDQUFDO1lBQ0gsSUFBSSxDQUFDLE1BQU0sQ0FBQyxLQUFLLENBQUMsWUFBWSxLQUFLLEVBQUUsRUFBRSxnQkFBZ0IsQ0FBQyxDQUFDO1lBRXpELE1BQU0sTUFBTSxHQUFHLE1BQU0sU0FBUyxFQUFFLENBQUM7WUFFakMsTUFBTSxRQUFRLEdBQUcsSUFBSSxDQUFDLEdBQUcsRUFBRSxHQUFHLFNBQVMsQ0FBQztZQUN4QyxJQUFJLENBQUMsUUFBUSxDQUFDLFVBQVUsQ0FBQyxpREFBcUIsQ0FBQyxNQUFNLEVBQUUsS0FBSyxFQUFFLFFBQVEsRUFBRSxDQUFDLEVBQUUsZ0JBQWdCLENBQUMsQ0FBQztZQUM3RixJQUFJLENBQUMsY0FBYyxDQUFDLHVCQUF1QixDQUFDLFFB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SyxFQUFFLFVBQVUsRUFBRSxLQUFLLEVBQUUsZ0JBQWdCLENBQUMsQ0FBQztRQUNqRixJQUFJLENBQUMsY0FBYyxDQUFDLFdBQVcsQ0FBQyxxQkFBcUIsRUFBRSxZQUFZLEVBQUUsS0FBSyxDQUFDLENBQUM7SUFDOUUsQ0FBQztJQUVEOztPQUVHO0lBQ0gsU0FBUztRQUNQLE9BQU8sSUFBSSxDQUFDLE1BQU0sQ0FBQztJQUNyQixDQUFDO0NBQ0Y7QUFqVEQsd0RBaVRDO0FBRUQ7O0dBRUc7QUFDSCxJQUFJLHNCQUE4QyxDQUFDO0FBRW5EOztHQUVHO0FBQ0gsU0FBZ0IseUJBQXlCO0lBQ3ZDLElBQUksQ0FBQyxzQkFBc0IsRUFBRSxDQUFDO1FBQzVCLHNCQUFzQixHQUFHLElBQUksc0JBQXNCLEVBQUUsQ0FBQztJQUN4RCxDQUFDO0lBQ0QsT0FBTyxzQkFBc0IsQ0FBQztBQUNoQyxDQUFDIiwic291cmNlc0NvbnRlbnQiOlsiaW1wb3J0IHsgUHJpc21hQ2xpZW50IH0gZnJvbSAnQHByaXNtYS9jbGllbnQnO1xuaW1wb3J0IHsgTG9nZ2VyIH0gZnJvbSAnLi4vc2hhcmVkL2xvZ2dlcic7XG5pbXBvcnQgeyBnZXREYXRhYmFzZU9wZXJhdGlvbkxvZ2dlciwgRGF0YWJhc2VPcGVyYXRpb25UeXBlIH0gZnJvbSAnLi9kYXRhYmFzZS1vcGVyYXRpb24tbG9nZ2VyJztcbmltcG9ydCB7IGdldENsb3VkV2F0Y2hNZXRyaWNzU2VydmljZSB9IGZyb20gJy4vY2xvdWR3YXRjaC1tZXRyaWNzLXNlcnZpY2UnO1xuXG4vKipcbiAqIFByaXNtYSBPcGVyYXRpb25zIExvZ2dlclxuICogV3JhcHMgUHJpc21hIG9wZXJhdGlvbnMgd2l0aCBjb21wcmVoZW5zaXZlIGxvZ2dpbmcgYW5kIG1ldHJpY3NcbiAqL1xuZXhwb3J0IGNsYXNzIFByaXNtYU9wZXJhdGlvbnNMb2dnZXIge1xuICBwcml2YXRlIGxvZ2dlcjogTG9nZ2VyO1xuICBwcml2YXRlIGRiTG9nZ2VyID0gZ2V0RGF0YWJhc2VPcGVyYXRpb25Mb2dnZXIoKTtcbiAgcHJpdmF0ZSBtZXRyaWNzU2VydmljZSA9IGdldENsb3VkV2F0Y2hNZXRyaWNzU2VydmljZSgpO1xuXG4gIGNvbnN0cnVjdG9yKHNlcnZpY2U6IHN0cmluZyA9ICdQcmlzbWFPcGVyYXRpb25zJykge1xuICAgIHRoaXMubG9nZ2VyID0gbmV3IExvZ2dlcihzZXJ2aWNlKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBMb2cgYW5kIG1lYXN1cmUgYSBjcmVhdGUgb3BlcmF0aW9uXG4gICAqL1xuICBhc3luYyBsb2dDcmVhdGU8VD4oXG4gICAgbW9kZWw6IHN0cmluZyxcbiAgICBvcGVyYXRpb246ICgpID0+IFByb21pc2U8VD4sXG4gICAgY29udGV4dD86IGFueVxuICApOiBQcm9taXNlPFQ+IHtcbiAgICBjb25zdCBzdGFydFRpbWUgPSBEYXRlLm5vdygpO1xuICAgIGNvbnN0IG9wZXJhdGlvbkNvbnRleHQgPSB7XG4gICAgICAuLi5jb250ZXh0LFxuICAgICAgbW9kZWwsXG4gICAgICBvcGVyYXRpb246ICdjcmVhdGUnLFxuICAgIH07XG5cbiAgICB0cnkge1xuICAgICAgdGhpcy5sb2dnZXIuZGVidWcoYENyZWF0aW5nICR7bW9kZWx9YCwgb3BlcmF0aW9uQ29udGV4dCk7XG4gICAgICBcbiAgICAgIGNvbnN0IHJlc3VsdCA9IGF3YWl0IG9wZXJhdGlvbigpO1xuICAgICAgXG4gICAgICBjb25zdCBkdXJhdGlvbiA9IERhdGUubm93KCkgLSBzdGFydFRpbWU7XG4gICAgICB0aGlzLmRiTG9nZ2VyLmxvZ1N1Y2Nlc3MoRGF0YWJhc2VPcGVyYXRpb25UeXBlLkNSRUFURSwgbW9kZWwsIGR1cmF0aW9uLCAxLCBvcGVyYXRpb25Db250ZXh0KTtcbiAgICAgIHRoaXMubWV0cmljc1NlcnZpY2UucmVjb3JkRGF0YWJhc2VPcGVyYXRpb24oJ0NSRUFURScsIG1vZGVsLCBkdXJhdGlvbiwgdHJ1ZSwgMSk7XG4gICAgICBcbiAgICAgIHJldHVybiByZXN1bHQ7XG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIGNvbnN0IGR1cmF0aW9uID0gRGF0ZS5ub3coKSAtIHN0YXJ0VGltZTtcbiAgICAgIHRoaXMuZGJMb2dnZXIubG9nRXJyb3IoRGF0YWJhc2VPcGVyYXRpb25UeXBlLkNSRUFURSwgbW9kZWwsIGR1cmF0aW9uLCBlcnJvciBhcyBFcnJvciwgb3BlcmF0aW9uQ29udGV4dCk7XG4gICAgICB0aGlzLm1ldHJpY3NTZXJ2aWNlLnJlY29yZEVycm9yKCdDcmVhdGVGYWlsZWQnLCAnQ1JFQVRFJywgbW9kZWwpO1xuICAgICAgdGhyb3cgZXJyb3I7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIExvZyBhbmQgbWVhc3VyZSBhIHJlYWQgb3BlcmF0aW9uXG4gICAqL1xuICBhc3luYyBsb2dSZWFkPFQ+KFxuICAgIG1vZGVsOiBzdHJpbmcsXG4gICAgb3BlcmF0aW9uOiAoKSA9PiBQcm9taXNlPFQ+LFxuICAgIGNvbnRleHQ/OiBhbnlcbiAgKTogUHJvbWlzZTxUPiB7XG4gICAgY29uc3Qgc3RhcnRUaW1lID0gRGF0ZS5ub3coKTtcbiAgICBjb25zdCBvcGVyYXRpb25Db250ZXh0ID0ge1xuICAgICAgLi4uY29udGV4dCxcbiAgICAgIG1vZGVsLFxuICAgICAgb3BlcmF0aW9uOiAncmVhZCcsXG4gICAgfTtcblxuICAgIHRyeSB7XG4gICAgICB0aGlzLmxvZ2dlci5kZWJ1ZyhgUmVhZGluZyAke21vZGVsfWAsIG9wZXJhdGlvbkNvbnRleHQpO1xuICAgICAgXG4gICAgICBjb25zdCByZXN1bHQgPSBhd2FpdCBvcGVyYXRpb24oKTtcbiAgICAgIFxuICAgICAgY29uc3QgZHVyYXRpb24gPSBEYXRlLm5vdygpIC0gc3RhcnRUaW1lO1xuICAgICAgY29uc3Qgcm93c1JldHVybmVkID0gQXJyYXkuaXNBcnJheShyZXN1bHQpID8gcmVzdWx0Lmxlbmd0aCA6IChyZXN1bHQgPyAxIDogMCk7XG4gICAgICBcbiAgICAgIHRoaXMuZGJMb2dnZXIubG9nU3VjY2VzcyhEYXRhYmFzZU9wZXJhdGlvblR5cGUuUkVBRCwgbW9kZWwsIGR1cmF0aW9uLCByb3dzUmV0dXJuZWQsIG9wZXJhdGlvbkNvbnRleHQpO1xuICAgICAgdGhpcy5tZXRyaWNzU2VydmljZS5yZWNvcmREYXRhYmFzZU9wZXJhdGlvbignUkVBRCcsIG1vZGVsLCBkdXJhdGlvbiwgdHJ1ZSwgcm93c1JldHVybmVkKTtcbiAgICAgIFxuICAgICAgcmV0dXJuIHJlc3VsdDtcbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgY29uc3QgZHVyYXRpb24gPSBEYXRlLm5vdygpIC0gc3RhcnRUaW1lO1xuICAgICAgdGhpcy5kYkxvZ2dlci5sb2dFcnJvcihEYXRhYmFzZU9wZXJhdGlvblR5cGUuUkVBRCwgbW9kZWwsIGR1cmF0aW9uLCBlcnJvciBhcyBFcnJvciwgb3BlcmF0aW9uQ29udGV4dCk7XG4gICAgICB0aGlzLm1ldHJpY3NTZXJ2aWNlLnJlY29yZEVycm9yKCdSZWFkRmFpbGVkJywgJ1JFQUQnLCBtb2RlbCk7XG4gICAgICB0aHJvdyBlcnJvcjtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogTG9nIGFuZCBtZWFzdXJlIGFuIHVwZGF0ZSBvcGVyYXRpb25cbiAgICovXG4gIGFzeW5jIGxvZ1VwZGF0ZTxUPihcbiAgICBtb2RlbDogc3RyaW5nLFxuICAgIG9wZXJhdGlvbjogKCkgPT4gUHJvbWlzZTxUPixcbiAgICBjb250ZXh0PzogYW55XG4gICk6IFByb21pc2U8VD4ge1xuICAgIGNvbnN0IHN0YXJ0VGltZSA9IERhdGUubm93KCk7XG4gICAgY29uc3Qgb3BlcmF0aW9uQ29udGV4dCA9IHtcbiAgICAgIC4uLmNvbnRleHQsXG4gICAgICBtb2RlbCxcbiAgICAgIG9wZXJhdGlvbjogJ3VwZGF0ZScsXG4gICAgfTtcblxuICAgIHRyeSB7XG4gICAgICB0aGlzLmxvZ2dlci5kZWJ1ZyhgVXBkYXRpbmcgJHttb2RlbH1gLCBvcGVyYXRpb25Db250ZXh0KTtcbiAgICAgIFxuICAgICAgY29uc3QgcmVzdWx0ID0gYXdhaXQgb3BlcmF0aW9uKCk7XG4gICAgICBcbiAgICAgIGNvbnN0IGR1cmF0aW9uID0gRGF0ZS5ub3coKSAtIHN0YXJ0VGltZTtcbiAgICAgIHRoaXMuZGJMb2dnZXIubG9nU3VjY2VzcyhEYXRhYmFzZU9wZXJhdGlvblR5cGUuVVBEQVRFLCBtb2RlbCwgZHVyYXRpb24sIDEsIG9wZXJhdGlvbkNvbnRleHQpO1xuICAgICAgdGhpcy5tZXRyaWNzU2VydmljZS5yZWNvcmREYXRhYmFzZU9wZXJhdGlvbignVVBEQVRFJywgbW9kZWwsIGR1cmF0aW9uLCB0cnVlLCAxKTtcbiAgICAgIFxuICAgICAgcmV0dXJuIHJlc3VsdDtcbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgY29uc3QgZHVyYXRpb24gPSBEYXRlLm5vdygpIC0gc3RhcnRUaW1lO1xuICAgICAgdGhpcy5kYkxvZ2dlci5sb2dFcnJvcihEYXRhYmFzZU9wZXJhdGlvblR5cGUuVVBEQVRFLCBtb2RlbCwgZHVyYXRpb24sIGVycm9yIGFzIEVycm9yLCBvcGVyYXRpb25Db250ZXh0KTtcbiAgICAgIHRoaXMubWV0cmljc1NlcnZpY2UucmVjb3JkRXJyb3IoJ1VwZGF0ZUZhaWxlZCcsICdVUERBVEUnLCBtb2RlbCk7XG4gICAgICB0aHJvdyBlcnJvcjtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogTG9nIGFuZCBtZWFzdXJlIGEgZGVsZXRlIG9wZXJhdGlvblxuICAgKi9cbiAgYXN5bmMgbG9nRGVsZXRlPFQ+KFxuICAgIG1vZGVsOiBzdHJpbmcsXG4gICAgb3BlcmF0aW9uOiAoKSA9PiBQcm9taXNlPFQ+LFxuICAgIGNvbnRleHQ/OiBhbnlcbiAgKTogUHJvbWlzZTxUPiB7XG4gICAgY29uc3Qgc3RhcnRUaW1lID0gRGF0ZS5ub3coKTtcbiAgICBjb25zdCBvcGVyYXRpb25Db250ZXh0ID0ge1xuICAgICAgLi4uY29udGV4dCxcbiAgICAgIG1vZGVsLFxuICAgICAgb3BlcmF0aW9uOiAnZGVsZXRlJyxcbiAgICB9O1xuXG4gICAgdHJ5IHtcbiAgICAgIHRoaXMubG9nZ2VyLmRlYnVnKGBEZWxldGluZyAke21vZGVsfWAsIG9wZXJhdGlvbkNvbnRleHQpO1xuICAgICAgXG4gICAgICBjb25zdCByZXN1bHQgPSBhd2FpdCBvcGVyYXRpb24oKTtcbiAgICAgIFxuICAgICAgY29uc3QgZHVyYXRpb24gPSBEYXRlLm5vdygpIC0gc3RhcnRUaW1lO1xuICAgICAgdGhpcy5kYkxvZ2dlci5sb2dTdWNjZXNzKERhdGFiYXNlT3BlcmF0aW9uVHlwZS5ERUxFVEUsIG1vZGVsLCBkdXJhdGlvbiwgMSwgb3BlcmF0aW9uQ29udGV4dCk7XG4gICAgICB0aGlzLm1ldHJpY3NTZXJ2aWNlLnJlY29yZERhdGFiYXNlT3BlcmF0aW9uKCdERUxFVEUnLCBtb2RlbCwgZHVyYXRpb24sIHRydWUsIDEpO1xuICAgICAgXG4gICAgICByZXR1cm4gcmVzdWx0O1xuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBjb25zdCBkdXJhdGlvbiA9IERhdGUubm93KCkgLSBzdGFydFRpbWU7XG4gICAgICB0aGlzLmRiTG9nZ2VyLmxvZ0Vycm9yKERhdGFiYXNlT3BlcmF0aW9uVHlwZS5ERUxFVEUsIG1vZGVsLCBkdXJhdGlvbiwgZXJyb3IgYXMgRXJyb3IsIG9wZXJhdGlvbkNvbnRleHQpO1xuICAgICAgdGhpcy5tZXRyaWNzU2VydmljZS5yZWNvcmRFcnJvcignRGVsZXRlRmFpbGVkJywgJ0RFTEVURScsIG1vZGVsKTtcbiAgICAgIHRocm93IGVycm9yO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBMb2cgYW5kIG1lYXN1cmUgYSBxdWVyeSBvcGVyYXRpb25cbiAgICovXG4gIGFzeW5jIGxvZ1F1ZXJ5PFQ+KFxuICAgIG1vZGVsOiBzdHJpbmcsXG4gICAgb3BlcmF0aW9uOiAoKSA9PiBQcm9taXNlPFQ+LFxuICAgIGNvbnRleHQ/OiBhbnlcbiAgKTogUHJvbWlzZTxUPiB7XG4gICAgY29uc3Qgc3RhcnRUaW1lID0gRGF0ZS5ub3coKTtcbiAgICBjb25zdCBvcGVyYXRpb25Db250ZXh0ID0ge1xuICAgICAgLi4uY29udGV4dCxcbiAgICAgIG1vZGVsLFxuICAgICAgb3BlcmF0aW9uOiAncXVlcnknLFxuICAgIH07XG5cbiAgICB0cnkge1xuICAgICAgdGhpcy5sb2dnZXIuZGVidWcoYFF1ZXJ5aW5nICR7bW9kZWx9YCwgb3BlcmF0aW9uQ29udGV4dCk7XG4gICAgICBcbiAgICAgIGNvbnN0IHJlc3VsdCA9IGF3YWl0IG9wZXJhdGlvbigpO1xuICAgICAgXG4gICAgICBjb25zdCBkdXJhdGlvbiA9IERhdGUubm93KCkgLSBzdGFydFRpbWU7XG4gICAgICBjb25zdCByb3dzUmV0dXJuZWQgPSBBcnJheS5pc0FycmF5KHJlc3VsdCkgPyByZXN1bHQubGVuZ3RoIDogKHJlc3VsdCA/IDEgOiAwKTtcbiAgICAgIFxuICAgICAgdGhpcy5kYkxvZ2dlci5sb2dTdWNjZXNzKERhdGFiYXNlT3BlcmF0aW9uVHlwZS5RVUVSWSwgbW9kZWwsIGR1cmF0aW9uLCByb3dzUmV0dXJuZWQsIG9wZXJhdGlvbkNvbnRleHQpO1xuICAgICAgdGhpcy5tZXRyaWNzU2VydmljZS5yZWNvcmREYXRhYmFzZU9wZXJhdGlvbignUVVFUlknLCBtb2RlbCwgZHVyYXRpb24sIHRydWUsIHJvd3NSZXR1cm5lZCk7XG4gICAgICBcbiAgICAgIHJldHVybiByZXN1bHQ7XG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIGNvbnN0IGR1cmF0aW9uID0gRGF0ZS5ub3coKSAtIHN0YXJ0VGltZTtcbiAgICAgIHRoaXMuZGJMb2dnZXIubG9nRXJyb3IoRGF0YWJhc2VPcGVyYXRpb25UeXBlLlFVRVJZLCBtb2RlbCwgZHVyYXRpb24sIGVycm9yIGFzIEVycm9yLCBvcGVyYXRpb25Db250ZXh0KTtcbiAgICAgIHRoaXMubWV0cmljc1NlcnZpY2UucmVjb3JkRXJyb3IoJ1F1ZXJ5RmFpbGVkJywgJ1FVRVJZJywgbW9kZWwpO1xuICAgICAgdGhyb3cgZXJyb3I7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIExvZyBhbmQgbWVhc3VyZSBhIGJhdGNoIG9wZXJhdGlvblxuICAgKi9cbiAgYXN5bmMgbG9nQmF0Y2g8VD4oXG4gICAgbW9kZWw6IHN0cmluZyxcbiAgICBvcGVyYXRpb25UeXBlOiAnQ1JFQVRFJyB8ICdVUERBVEUnIHwgJ0RFTEVURScsXG4gICAgaXRlbUNvdW50OiBudW1iZXIsXG4gICAgb3BlcmF0aW9uOiAoKSA9PiBQcm9taXNlPFQ+LFxuICAgIGNvbnRleHQ/OiBhbnlcbiAgKTogUHJvbWlzZTxUPiB7XG4gICAgY29uc3Qgc3RhcnRUaW1lID0gRGF0ZS5ub3coKTtcbiAgICBjb25zdCBvcGVyYXRpb25Db250ZXh0ID0ge1xuICAgICAgLi4uY29udGV4dCxcbiAgICAgIG1vZGVsLFxuICAgICAgb3BlcmF0aW9uOiBgYmF0Y2hfJHtvcGVyYXRpb25UeXBlLnRvTG93ZXJDYXNlKCl9YCxcbiAgICAgIGl0ZW1Db3VudCxcbiAgICB9O1xuXG4gICAgdHJ5IHtcbiAgICAgIHRoaXMubG9nZ2VyLmRlYnVnKGBCYXRjaCAke29wZXJhdGlvblR5cGV9IG9uICR7bW9kZWx9OiAke2l0ZW1Db3VudH0gaXRlbXNgLCBvcGVyYXRpb25Db250ZXh0KTtcbiAgICAgIFxuICAgICAgY29uc3QgcmVzdWx0ID0gYXdhaXQgb3BlcmF0aW9uKCk7XG4gICAgICBcbiAgICAgIGNvbnN0IGR1cmF0aW9uID0gRGF0ZS5ub3coKSAtIHN0YXJ0VGltZTtcbiAgICAgIHRoaXMuZGJMb2dnZXIubG9nQmF0Y2hPcGVyYXRpb24oXG4gICAgICAgIERhdGFiYXNlT3BlcmF0aW9uVHlwZVtvcGVyYXRpb25UeXBlIGFzIGtleW9mIHR5cGVvZiBEYXRhYmFzZU9wZXJhdGlvblR5cGVdLFxuICAgICAgICBtb2RlbCxcbiAgICAgICAgaXRlbUNvdW50LFxuICAgICAgICBkdXJhdGlvbixcbiAgICAgICAgdHJ1ZSxcbiAgICAgICAgb3BlcmF0aW9uQ29udGV4dFxuICAgICAgKTtcbiAgICAgIHRoaXMubWV0cmljc1NlcnZpY2UucmVjb3JkQmF0Y2hPcGVyYXRpb24ob3BlcmF0aW9uVHlwZSwgbW9kZWwsIGl0ZW1Db3VudCwgZHVyYXRpb24sIHRydWUpO1xuICAgICAgXG4gICAgICByZXR1cm4gcmVzdWx0O1xuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBjb25zdCBkdXJhdGlvbiA9IERhdGUubm93KCkgLSBzdGFydFRpbWU7XG4gICAgICB0aGlzLmxvZ2dlci5lcnJvcihgQmF0Y2ggJHtvcGVyYXRpb25UeXBlfSBvbiAke21vZGVsfSBmYWlsZWRgLCBvcGVyYXRpb25Db250ZXh0LCBlcnJvciBhcyBFcnJvcik7XG4gICAgICB0aGlzLmRiTG9nZ2VyLmxvZ0JhdGNoT3BlcmF0aW9uKFxuICAgICAgICBEYXRhYmFzZU9wZXJhdGlvblR5cGVbb3BlcmF0aW9uVHlwZSBhcyBrZXlvZiB0eXBlb2YgRGF0YWJhc2VPcGVyYXRpb25UeXBlXSxcbiAgICAgICAgbW9kZWwsXG4gICAgICAgIGl0ZW1Db3VudCxcbiAgICAgICAgZHVyYXRpb24sXG4gICAgICAgIGZhbHNlLFxuICAgICAgICBvcGVyYXRpb25Db250ZXh0XG4gICAgICApO1xuICAgICAgdGhpcy5tZXRyaWNzU2VydmljZS5yZWNvcmRCYXRjaE9wZXJhdGlvbihvcGVyYXRpb25UeXBlLCBtb2RlbCwgaXRlbUNvdW50LCBkdXJhdGlvbiwgZmFsc2UpO1xuICAgICAgdGhyb3cgZXJyb3I7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIExvZyBjb25uZWN0aW9uIHBvb2wgbWV0cmljc1xuICAgKi9cbiAgbG9nQ29ubmVjdGlvblBvb2xNZXRyaWNzKFxuICAgIGFjdGl2ZUNvbm5lY3Rpb25zOiBudW1iZXIsXG4gICAgaWRsZUNvbm5lY3Rpb25zOiBudW1iZXIsXG4gICAgdG90YWxDb25uZWN0aW9uczogbnVtYmVyLFxuICAgIGNvbnRleHQ/OiBhbnlcbiAgKTogdm9pZCB7XG4gICAgY29uc3Qgb3BlcmF0aW9uQ29udGV4dCA9IHtcbiAgICAgIC4uLmNvbnRleHQsXG4gICAgICBvcGVyYXRpb246ICdjb25uZWN0aW9uX3Bvb2xfbWV0cmljcycsXG4gICAgfTtcblxuICAgIHRoaXMuZGJMb2dnZXIubG9nQ29ubmVjdGlvblBvb2xNZXRyaWNzKFxuICAgICAgYWN0aXZlQ29ubmVjdGlvbnMsXG4gICAgICBpZGxlQ29ubmVjdGlvbnMsXG4gICAgICB0b3RhbENvbm5lY3Rpb25zLFxuICAgICAgb3BlcmF0aW9uQ29udGV4dFxuICAgICk7XG5cbiAgICB0aGlzLm1ldHJpY3NTZXJ2aWNlLnJlY29yZENvbm5lY3Rpb25Qb29sTWV0cmljcyhcbiAgICAgIGFjdGl2ZUNvbm5lY3Rpb25zLFxuICAgICAgaWRsZUNvbm5lY3Rpb25zLFxuICAgICAgdG90YWxDb25uZWN0aW9uc1xuICAgICk7XG4gIH1cblxuICAvKipcbiAgICogTG9nIGRhdGEgdmFsaWRhdGlvblxuICAgKi9cbiAgbG9nRGF0YVZhbGlkYXRpb24oXG4gICAgbW9kZWw6IHN0cmluZyxcbiAgICBpc1ZhbGlkOiBib29sZWFuLFxuICAgIGVycm9ycz86IHN0cmluZ1tdLFxuICAgIGNvbnRleHQ/OiBhbnlcbiAgKTogdm9pZCB7XG4gICAgY29uc3Qgb3BlcmF0aW9uQ29udGV4dCA9IHtcbiAgICAgIC4uLmNvbnRleHQsXG4gICAgICBtb2RlbCxcbiAgICAgIG9wZXJhdGlvbjogJ2RhdGFfdmFsaWRhdGlvbicsXG4gICAgfTtcblxuICAgIHRoaXMuZGJMb2dnZXIubG9nRGF0YVZhbGlkYXRpb24obW9kZWwsIGlzVmFsaWQsIGVycm9ycywgb3BlcmF0aW9uQ29udGV4dCk7XG5cbiAgICBpZiAoIWlzVmFsaWQpIHtcbiAgICAgIHRoaXMubWV0cmljc1NlcnZpY2UucmVjb3JkRXJyb3IoJ1ZhbGlkYXRpb25GYWlsZWQnLCAndmFsaWRhdGlvbicsIG1vZGVsKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogTG9nIGNvbnN0cmFpbnQgdmlvbGF0aW9uXG4gICAqL1xuICBsb2dDb25zdHJhaW50VmlvbGF0aW9uKFxuICAgIG1vZGVsOiBzdHJpbmcsXG4gICAgY29uc3RyYWludDogc3RyaW5nLFxuICAgIHZhbHVlOiBhbnksXG4gICAgY29udGV4dD86IGFueVxuICApOiB2b2lkIHtcbiAgICBjb25zdCBvcGVyYXRpb25Db250ZXh0ID0ge1xuICAgICAgLi4uY29udGV4dCxcbiAgICAgIG1vZGVsLFxuICAgICAgY29uc3RyYWludCxcbiAgICAgIG9wZXJhdGlvbjogJ2NvbnN0cmFpbnRfdmlvbGF0aW9uJyxcbiAgICB9O1xuXG4gICAgdGhpcy5kYkxvZ2dlci5sb2dDb25zdHJhaW50VmlvbGF0aW9uKG1vZGVsLCBjb25zdHJhaW50LCB2YWx1ZSwgb3BlcmF0aW9uQ29udGV4dCk7XG4gICAgdGhpcy5tZXRyaWNzU2VydmljZS5yZWNvcmRFcnJvcignQ29uc3RyYWludFZpb2xhdGlvbicsICdjb25zdHJhaW50JywgbW9kZWwpO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldCBsb2dnZXIgaW5zdGFuY2VcbiAgICovXG4gIGdldExvZ2dlcigpOiBMb2dnZXIge1xuICAgIHJldHVybiB0aGlzLmxvZ2dlcjtcbiAgfVxufVxuXG4vKipcbiAqIFNpbmdsZXRvbiBpbnN0YW5jZVxuICovXG5sZXQgcHJpc21hT3BlcmF0aW9uc0xvZ2dlcjogUHJpc21hT3BlcmF0aW9uc0xvZ2dlcjtcblxuLyoqXG4gKiBHZXQgb3IgY3JlYXRlIFByaXNtYSBvcGVyYXRpb25zIGxvZ2dlclxuICovXG5leHBvcnQgZnVuY3Rpb24gZ2V0UHJpc21hT3BlcmF0aW9uc0xvZ2dlcigpOiBQcmlzbWFPcGVyYXRpb25zTG9nZ2VyIHtcbiAgaWYgKCFwcmlzbWFPcGVyYXRpb25zTG9nZ2VyKSB7XG4gICAgcHJpc21hT3BlcmF0aW9uc0xvZ2dlciA9IG5ldyBQcmlzbWFPcGVyYXRpb25zTG9nZ2VyKCk7XG4gIH1cbiAgcmV0dXJuIHByaXNtYU9wZXJhdGlvbnNMb2dnZXI7XG59XG4iXX0=