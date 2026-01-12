import { APIGatewayProxyEventV2, APIGatewayProxyResultV2, Context } from 'aws-lambda';
import { Logger } from '../shared/logger';
import { getPrismaOperationsLogger } from './prisma-operations-logger';
import { getCloudWatchMetricsService } from './cloudwatch-metrics-service';

/**
 * Lambda Monitoring Middleware
 * Wraps Lambda handlers with comprehensive logging and metrics collection
 */
export class LambdaMonitoringMiddleware {
  private logger: Logger;
  private prismaLogger = getPrismaOperationsLogger();
  private metricsService = getCloudWatchMetricsService();

  constructor(service: string = 'LambdaHandler') {
    this.logger = new Logger(service);
  }

  /**
   * Wrap a Lambda handler with monitoring
   */
  wrap(
    handler: (event: APIGatewayProxyEventV2, context: Context) => Promise<APIGatewayProxyResultV2>,
    handlerName: string = 'handler'
  ) {
    return async (
      event: APIGatewayProxyEventV2,
      context: Context
    ): Promise<APIGatewayProxyResultV2> => {
      const startTime = Date.now();
      const requestId = context.awsRequestId;

      // Extract request information
      const method = event.requestContext?.http?.method || 'UNKNOWN';
      const path = event.rawPath || event.requestContext?.http?.path || 'UNKNOWN';
      const userAgent = event.headers?.['user-agent'] || 'UNKNOWN';
      const ip = event.requestContext?.http?.sourceIp || 'UNKNOWN';

      const logContext = {
        requestId,
        method,
        path,
        userAgent,
        ip,
        handler: handlerName,
      };

      // Log request start
      this.logger.logRequest(method, path, logContext);

      try {
        // Execute handler
        const result = await handler(event, context);

        // Calculate duration
        const duration = Date.now() - startTime;

        // Log response
        this.logger.logResponse(method, path, result.statusCode || 200, duration, {
          ...logContext,
          responseSize: result.body ? result.body.length : 0,
        });

        // Record metrics
        this.metricsService.recordLatency(`${method}_${path}`, duration);

        // Record status code metric
        const statusCode = result.statusCode || 200;
        if (statusCode >= 400) {
          this.metricsService.recordError(`HTTP${statusCode}`, method, path);
        }

        return result;
      } catch (error) {
        const duration = Date.now() - startTime;

        // Log error
        this.logger.error('Unhandled error in Lambda handler', {
          ...logContext,
          duration,
          errorType: (error as any).name,
        }, error as Error);

        // Record error metric
        this.metricsService.recordError('UnhandledError', method, path);
        this.metricsService.recordLatency(`${method}_${path}_error`, duration);

        // Return error response
        return {
          statusCode: 500,
          body: JSON.stringify({
            error: 'Internal Server Error',
            requestId,
          }),
          headers: {
            'Content-Type': 'application/json',
          },
        };
      }
    };
  }

  /**
   * Wrap a database operation with monitoring
   */
  async wrapDatabaseOperation<T>(
    operationName: string,
    model: string,
    operation: () => Promise<T>,
    operationType: 'CREATE' | 'READ' | 'UPDATE' | 'DELETE' = 'READ'
  ): Promise<T> {
    const context = {
      operation: operationName,
      model,
      operationType,
    };

    switch (operationType) {
      case 'CREATE':
        return this.prismaLogger.logCreate(model, operation, context);
      case 'UPDATE':
        return this.prismaLogger.logUpdate(model, operation, context);
      case 'DELETE':
        return this.prismaLogger.logDelete(model, operation, context);
      case 'READ':
      default:
        return this.prismaLogger.logRead(model, operation, context);
    }
  }

  /**
   * Wrap a batch operation with monitoring
   */
  async wrapBatchOperation<T>(
    operationName: string,
    model: string,
    itemCount: number,
    operation: () => Promise<T>,
    operationType: 'CREATE' | 'UPDATE' | 'DELETE' = 'CREATE'
  ): Promise<T> {
    return this.prismaLogger.logBatch(
      model,
      operationType,
      itemCount,
      operation,
      {
        operation: operationName,
        itemCount,
      }
    );
  }

  /**
   * Record custom metric
   */
  recordCustomMetric(
    metricName: string,
    value: number,
    unit: string = 'Count',
    dimensions?: Record<string, string>
  ): void {
    this.logger.debug(`Recording custom metric: ${metricName}`, {
      operation: 'custom_metric',
      metricName,
      value,
      unit,
      dimensions,
    });

    // This would be extended to support custom metrics in CloudWatch
  }

  /**
   * Get logger instance
   */
  getLogger(): Logger {
    return this.logger;
  }
}

/**
 * Create a monitoring middleware instance
 */
export function createMonitoringMiddleware(service: string = 'LambdaHandler'): LambdaMonitoringMiddleware {
  return new LambdaMonitoringMiddleware(service);
}

/**
 * Higher-order function to wrap a Lambda handler
 */
export function withMonitoring(
  handler: (event: APIGatewayProxyEventV2, context: Context) => Promise<APIGatewayProxyResultV2>,
  handlerName: string = 'handler'
) {
  const middleware = createMonitoringMiddleware(handlerName);
  return middleware.wrap(handler, handlerName);
}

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
