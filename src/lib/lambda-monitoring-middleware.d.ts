import { APIGatewayProxyEventV2, APIGatewayProxyResultV2, Context } from 'aws-lambda';
import { Logger } from '../shared/logger';
/**
 * Lambda Monitoring Middleware
 * Wraps Lambda handlers with comprehensive logging and metrics collection
 */
export declare class LambdaMonitoringMiddleware {
    private logger;
    private prismaLogger;
    private metricsService;
    constructor(service?: string);
    /**
     * Wrap a Lambda handler with monitoring
     */
    wrap(handler: (event: APIGatewayProxyEventV2, context: Context) => Promise<APIGatewayProxyResultV2>, handlerName?: string): (event: APIGatewayProxyEventV2, context: Context) => Promise<APIGatewayProxyResultV2>;
    /**
     * Wrap a database operation with monitoring
     */
    wrapDatabaseOperation<T>(operationName: string, model: string, operation: () => Promise<T>, operationType?: 'CREATE' | 'READ' | 'UPDATE' | 'DELETE'): Promise<T>;
    /**
     * Wrap a batch operation with monitoring
     */
    wrapBatchOperation<T>(operationName: string, model: string, itemCount: number, operation: () => Promise<T>, operationType?: 'CREATE' | 'UPDATE' | 'DELETE'): Promise<T>;
    /**
     * Record custom metric
     */
    recordCustomMetric(metricName: string, value: number, unit?: string, dimensions?: Record<string, string>): void;
    /**
     * Get logger instance
     */
    getLogger(): Logger;
}
/**
 * Create a monitoring middleware instance
 */
export declare function createMonitoringMiddleware(service?: string): LambdaMonitoringMiddleware;
/**
 * Higher-order function to wrap a Lambda handler
 */
export declare function withMonitoring(handler: (event: APIGatewayProxyEventV2, context: Context) => Promise<APIGatewayProxyResultV2>, handlerName?: string): (event: APIGatewayProxyEventV2, context: Context) => Promise<APIGatewayProxyResultV2>;
/**
 * Example usage in a Lambda handler:
 *
 * import { withMonitoring } from '@/lib/lambda-monitoring-middleware';
 *
 * const handler = async (event: APIGatewayProxyEventV2, context: Context) => {
 *   // Your handler logic here
 *   return {
 *     statusCode: 200,
 *     body: JSON.stringify({ message: 'Success' }),
 *   };
 * };
 *
 * export const lambdaHandler = withMonitoring(handler, 'therapist-profile');
 */
