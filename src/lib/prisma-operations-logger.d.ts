import { Logger } from '../shared/logger';
/**
 * Prisma Operations Logger
 * Wraps Prisma operations with comprehensive logging and metrics
 */
export declare class PrismaOperationsLogger {
    private logger;
    private dbLogger;
    private metricsService;
    constructor(service?: string);
    /**
     * Log and measure a create operation
     */
    logCreate<T>(model: string, operation: () => Promise<T>, context?: any): Promise<T>;
    /**
     * Log and measure a read operation
     */
    logRead<T>(model: string, operation: () => Promise<T>, context?: any): Promise<T>;
    /**
     * Log and measure an update operation
     */
    logUpdate<T>(model: string, operation: () => Promise<T>, context?: any): Promise<T>;
    /**
     * Log and measure a delete operation
     */
    logDelete<T>(model: string, operation: () => Promise<T>, context?: any): Promise<T>;
    /**
     * Log and measure a query operation
     */
    logQuery<T>(model: string, operation: () => Promise<T>, context?: any): Promise<T>;
    /**
     * Log and measure a batch operation
     */
    logBatch<T>(model: string, operationType: 'CREATE' | 'UPDATE' | 'DELETE', itemCount: number, operation: () => Promise<T>, context?: any): Promise<T>;
    /**
     * Log connection pool metrics
     */
    logConnectionPoolMetrics(activeConnections: number, idleConnections: number, totalConnections: number, context?: any): void;
    /**
     * Log data validation
     */
    logDataValidation(model: string, isValid: boolean, errors?: string[], context?: any): void;
    /**
     * Log constraint violation
     */
    logConstraintViolation(model: string, constraint: string, value: any, context?: any): void;
    /**
     * Get logger instance
     */
    getLogger(): Logger;
}
/**
 * Get or create Prisma operations logger
 */
export declare function getPrismaOperationsLogger(): PrismaOperationsLogger;
