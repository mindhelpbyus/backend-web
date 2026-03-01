/**
 * Database Performance Middleware
 * Monitors DynamoDB operations and records performance metrics
 */
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { PerformanceMonitor } from './performance-monitor';
interface DatabaseOperation {
    operation: string;
    tableName: string;
    requestId: string;
    startTime: number;
}
export declare class DatabasePerformanceMiddleware {
    private performanceMonitor;
    private activeOperations;
    constructor(performanceMonitor: PerformanceMonitor);
    /**
     * Wrap DynamoDB client with performance monitoring
     */
    wrapDynamoDBClient(client: DynamoDBDocumentClient, requestId: string): DynamoDBDocumentClient;
    /**
     * Check if method is a DynamoDB operation
     */
    private isDynamoDBOperation;
    /**
     * Extract table name from operation parameters
     */
    private extractTableName;
    /**
     * Record operation start
     */
    private recordOperationStart;
    /**
     * Record operation end
     */
    private recordOperationEnd;
    /**
     * Determine query type from operation name
     */
    private determineQueryType;
    /**
     * Get active operations count
     */
    getActiveOperationsCount(): number;
    /**
     * Get active operations details
     */
    getActiveOperations(): DatabaseOperation[];
    /**
     * Clear stale operations (operations that have been running too long)
     */
    clearStaleOperations(maxAgeMs?: number): number;
}
/**
 * Create a database performance middleware instance
 */
export declare function createDatabasePerformanceMiddleware(performanceMonitor: PerformanceMonitor): DatabasePerformanceMiddleware;
/**
 * Utility function to wrap DynamoDB client with performance monitoring
 */
export declare function wrapDynamoDBClientWithPerformanceMonitoring(client: DynamoDBDocumentClient, performanceMonitor: PerformanceMonitor, requestId: string): DynamoDBDocumentClient;
export {};
