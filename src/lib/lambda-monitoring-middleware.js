"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LambdaMonitoringMiddleware = void 0;
exports.createMonitoringMiddleware = createMonitoringMiddleware;
exports.withMonitoring = withMonitoring;
const logger_1 = require("../shared/logger");
const prisma_operations_logger_1 = require("./prisma-operations-logger");
const cloudwatch_metrics_service_1 = require("./cloudwatch-metrics-service");
/**
 * Lambda Monitoring Middleware
 * Wraps Lambda handlers with comprehensive logging and metrics collection
 */
class LambdaMonitoringMiddleware {
    constructor(service = 'LambdaHandler') {
        this.prismaLogger = (0, prisma_operations_logger_1.getPrismaOperationsLogger)();
        this.metricsService = (0, cloudwatch_metrics_service_1.getCloudWatchMetricsService)();
        this.logger = new logger_1.Logger(service);
    }
    /**
     * Wrap a Lambda handler with monitoring
     */
    wrap(handler, handlerName = 'handler') {
        return async (event, context) => {
            var _a, _b, _c, _d, _e, _f, _g;
            const startTime = Date.now();
            const requestId = context.awsRequestId;
            // Extract request information
            const method = ((_b = (_a = event.requestContext) === null || _a === void 0 ? void 0 : _a.http) === null || _b === void 0 ? void 0 : _b.method) || 'UNKNOWN';
            const path = event.rawPath || ((_d = (_c = event.requestContext) === null || _c === void 0 ? void 0 : _c.http) === null || _d === void 0 ? void 0 : _d.path) || 'UNKNOWN';
            const userAgent = ((_e = event.headers) === null || _e === void 0 ? void 0 : _e['user-agent']) || 'UNKNOWN';
            const ip = ((_g = (_f = event.requestContext) === null || _f === void 0 ? void 0 : _f.http) === null || _g === void 0 ? void 0 : _g.sourceIp) || 'UNKNOWN';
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
            }
            catch (error) {
                const duration = Date.now() - startTime;
                // Log error
                this.logger.error('Unhandled error in Lambda handler', {
                    ...logContext,
                    duration,
                    errorType: error.name,
                }, error);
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
    async wrapDatabaseOperation(operationName, model, operation, operationType = 'READ') {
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
    async wrapBatchOperation(operationName, model, itemCount, operation, operationType = 'CREATE') {
        return this.prismaLogger.logBatch(model, operationType, itemCount, operation, {
            operation: operationName,
            itemCount,
        });
    }
    /**
     * Record custom metric
     */
    recordCustomMetric(metricName, value, unit = 'Count', dimensions) {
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
    getLogger() {
        return this.logger;
    }
}
exports.LambdaMonitoringMiddleware = LambdaMonitoringMiddleware;
/**
 * Create a monitoring middleware instance
 */
function createMonitoringMiddleware(service = 'LambdaHandler') {
    return new LambdaMonitoringMiddleware(service);
}
/**
 * Higher-order function to wrap a Lambda handler
 */
function withMonitoring(handler, handlerName = 'handler') {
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
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoibGFtYmRhLW1vbml0b3JpbmctbWlkZGxld2FyZS5qcyIsInNvdXJjZVJvb3QiOiIiLCJzb3VyY2VzIjpbImxhbWJkYS1tb25pdG9yaW5nLW1pZGRsZXdhcmUudHMiXSwibmFtZXMiOltdLCJtYXBwaW5ncyI6Ijs7O0FBdUxBLGdFQUVDO0FBS0Qsd0NBTUM7QUFuTUQsNkNBQTBDO0FBQzFDLHlFQUF1RTtBQUN2RSw2RUFBMkU7QUFFM0U7OztHQUdHO0FBQ0gsTUFBYSwwQkFBMEI7SUFLckMsWUFBWSxVQUFrQixlQUFlO1FBSHJDLGlCQUFZLEdBQUcsSUFBQSxvREFBeUIsR0FBRSxDQUFDO1FBQzNDLG1CQUFjLEdBQUcsSUFBQSx3REFBMkIsR0FBRSxDQUFDO1FBR3JELElBQUksQ0FBQyxNQUFNLEdBQUcsSUFBSSxlQUFNLENBQUMsT0FBTyxDQUFDLENBQUM7SUFDcEMsQ0FBQztJQUVEOztPQUVHO0lBQ0gsSUFBSSxDQUNGLE9BQThGLEVBQzlGLGNBQXNCLFNBQVM7UUFFL0IsT0FBTyxLQUFLLEVBQ1YsS0FBNkIsRUFDN0IsT0FBZ0IsRUFDa0IsRUFBRTs7WUFDcEMsTUFBTSxTQUFTLEdBQUcsSUFBSSxDQUFDLEdBQUcsRUFBRSxDQUFDO1lBQzdCLE1BQU0sU0FBUyxHQUFHLE9BQU8sQ0FBQyxZQUFZLENBQUM7WUFFdkMsOEJBQThCO1lBQzlCLE1BQU0sTUFBTSxHQUFHLENBQUEsTUFBQSxNQUFBLEtBQUssQ0FBQyxjQUFjLDBDQUFFLElBQUksMENBQUUsTUFBTSxLQUFJLFNBQVMsQ0FBQztZQUMvRCxNQUFNLElBQUksR0FBRyxLQUFLLENBQUMsT0FBTyxLQUFJLE1BQUEsTUFBQSxLQUFLLENBQUMsY0FBYywwQ0FBRSxJQUFJLDBDQUFFLElBQUksQ0FBQSxJQUFJLFNBQVMsQ0FBQztZQUM1RSxNQUFNLFNBQVMsR0FBRyxDQUFBLE1BQUEsS0FBSyxDQUFDLE9BQU8sMENBQUcsWUFBWSxDQUFDLEtBQUksU0FBUyxDQUFDO1lBQzdELE1BQU0sRUFBRSxHQUFHLENBQUEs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O0NBQ0Y7QUF6S0QsZ0VBeUtDO0FBRUQ7O0dBRUc7QUFDSCxTQUFnQiwwQkFBMEIsQ0FBQyxVQUFrQixlQUFlO0lBQzFFLE9BQU8sSUFBSSwwQkFBMEIsQ0FBQyxPQUFPLENBQUMsQ0FBQztBQUNqRCxDQUFDO0FBRUQ7O0dBRUc7QUFDSCxTQUFnQixjQUFjLENBQzVCLE9BQThGLEVBQzlGLGNBQXNCLFNBQVM7SUFFL0IsTUFBTSxVQUFVLEdBQUcsMEJBQTBCLENBQUMsV0FBVyxDQUFDLENBQUM7SUFDM0QsT0FBTyxVQUFVLENBQUMsSUFBSSxDQUFDLE9BQU8sRUFBRSxXQUFXLENBQUMsQ0FBQztBQUMvQyxDQUFDO0FBRUQ7Ozs7Ozs7Ozs7Ozs7O0dBY0ciLCJzb3VyY2VzQ29udGVudCI6WyJpbXBvcnQgeyBBUElHYXRld2F5UHJveHlFdmVudFYyLCBBUElHYXRld2F5UHJveHlSZXN1bHRWMiwgQ29udGV4dCB9IGZyb20gJ2F3cy1sYW1iZGEnO1xuaW1wb3J0IHsgTG9nZ2VyIH0gZnJvbSAnLi4vc2hhcmVkL2xvZ2dlcic7XG5pbXBvcnQgeyBnZXRQcmlzbWFPcGVyYXRpb25zTG9nZ2VyIH0gZnJvbSAnLi9wcmlzbWEtb3BlcmF0aW9ucy1sb2dnZXInO1xuaW1wb3J0IHsgZ2V0Q2xvdWRXYXRjaE1ldHJpY3NTZXJ2aWNlIH0gZnJvbSAnLi9jbG91ZHdhdGNoLW1ldHJpY3Mtc2VydmljZSc7XG5cbi8qKlxuICogTGFtYmRhIE1vbml0b3JpbmcgTWlkZGxld2FyZVxuICogV3JhcHMgTGFtYmRhIGhhbmRsZXJzIHdpdGggY29tcHJlaGVuc2l2ZSBsb2dnaW5nIGFuZCBtZXRyaWNzIGNvbGxlY3Rpb25cbiAqL1xuZXhwb3J0IGNsYXNzIExhbWJkYU1vbml0b3JpbmdNaWRkbGV3YXJlIHtcbiAgcHJpdmF0ZSBsb2dnZXI6IExvZ2dlcjtcbiAgcHJpdmF0ZSBwcmlzbWFMb2dnZXIgPSBnZXRQcmlzbWFPcGVyYXRpb25zTG9nZ2VyKCk7XG4gIHByaXZhdGUgbWV0cmljc1NlcnZpY2UgPSBnZXRDbG91ZFdhdGNoTWV0cmljc1NlcnZpY2UoKTtcblxuICBjb25zdHJ1Y3RvcihzZXJ2aWNlOiBzdHJpbmcgPSAnTGFtYmRhSGFuZGxlcicpIHtcbiAgICB0aGlzLmxvZ2dlciA9IG5ldyBMb2dnZXIoc2VydmljZSk7XG4gIH1cblxuICAvKipcbiAgICogV3JhcCBhIExhbWJkYSBoYW5kbGVyIHdpdGggbW9uaXRvcmluZ1xuICAgKi9cbiAgd3JhcChcbiAgICBoYW5kbGVyOiAoZXZlbnQ6IEFQSUdhdGV3YXlQcm94eUV2ZW50VjIsIGNvbnRleHQ6IENvbnRleHQpID0+IFByb21pc2U8QVBJR2F0ZXdheVByb3h5UmVzdWx0VjI+LFxuICAgIGhhbmRsZXJOYW1lOiBzdHJpbmcgPSAnaGFuZGxlcidcbiAgKSB7XG4gICAgcmV0dXJuIGFzeW5jIChcbiAgICAgIGV2ZW50OiBBUElHYXRld2F5UHJveHlFdmVudFYyLFxuICAgICAgY29udGV4dDogQ29udGV4dFxuICAgICk6IFByb21pc2U8QVBJR2F0ZXdheVByb3h5UmVzdWx0VjI+ID0+IHtcbiAgICAgIGNvbnN0IHN0YXJ0VGltZSA9IERhdGUubm93KCk7XG4gICAgICBjb25zdCByZXF1ZXN0SWQgPSBjb250ZXh0LmF3c1JlcXVlc3RJZDtcblxuICAgICAgLy8gRXh0cmFjdCByZXF1ZXN0IGluZm9ybWF0aW9uXG4gICAgICBjb25zdCBtZXRob2QgPSBldmVudC5yZXF1ZXN0Q29udGV4dD8uaHR0cD8ubWV0aG9kIHx8ICdVTktOT1dOJztcbiAgICAgIGNvbnN0IHBhdGggPSBldmVudC5yYXdQYXRoIHx8IGV2ZW50LnJlcXVlc3RDb250ZXh0Py5odHRwPy5wYXRoIHx8ICdVTktOT1dOJztcbiAgICAgIGNvbnN0IHVzZXJBZ2VudCA9IGV2ZW50LmhlYWRlcnM/LlsndXNlci1hZ2VudCddIHx8ICdVTktOT1dOJztcbiAgICAgIGNvbnN0IGlwID0gZXZlbnQucmVxdWVzdENvbnRleHQ/Lmh0dHA/LnNvdXJjZUlwIHx8ICdVTktOT1dOJztcblxuICAgICAgY29uc3QgbG9nQ29udGV4dCA9IHtcbiAgICAgICAgcmVxdWVzdElkLFxuICAgICAgICBtZXRob2QsXG4gICAgICAgIHBhdGgsXG4gICAgICAgIHVzZXJBZ2VudCxcbiAgICAgICAgaXAsXG4gICAgICAgIGhhbmRsZXI6IGhhbmRsZXJOYW1lLFxuICAgICAgfTtcblxuICAgICAgLy8gTG9nIHJlcXVlc3Qgc3RhcnRcbiAgICAgIHRoaXMubG9nZ2VyLmxvZ1JlcXVlc3QobWV0aG9kLCBwYXRoLCBsb2dDb250ZXh0KTtcblxuICAgICAgdHJ5IHtcbiAgICAgICAgLy8gRXhlY3V0ZSBoYW5kbGVyXG4gICAgICAgIGNvbnN0IHJlc3VsdCA9IGF3YWl0IGhhbmRsZXIoZXZlbnQsIGNvbnRleHQpO1xuXG4gICAgICAgIC8vIENhbGN1bGF0ZSBkdXJhdGlvblxuICAgICAgICBjb25zdCBkdXJhdGlvbiA9IERhdGUubm93KCkgLSBzdGFydFRpbWU7XG5cbiAgICAgICAgLy8gTG9nIHJlc3BvbnNlXG4gICAgICAgIHRoaXMubG9nZ2VyLmxvZ1Jlc3BvbnNlKG1ldGhvZCwgcGF0aCwgcmVzdWx0LnN0YXR1c0NvZGUgfHwgMjAwLCBkdXJhdGlvbiwge1xuICAgICAgICAgIC4uLmxvZ0NvbnRleHQsXG4gICAgICAgICAgcmVzcG9uc2VTaXplOiByZXN1bHQuYm9keSA/IHJlc3VsdC5ib2R5Lmxlbmd0aCA6IDAsXG4gICAgICAgIH0pO1xuXG4gICAgICAgIC8vIFJlY29yZCBtZXRyaWNzXG4gICAgICAgIHRoaXMubWV0cmljc1NlcnZpY2UucmVjb3JkTGF0ZW5jeShgJHttZXRob2R9XyR7cGF0aH1gLCBkdXJhdGlvbik7XG5cbiAgICAgICAgLy8gUmVjb3JkIHN0YXR1cyBjb2RlIG1ldHJpY1xuICAgICAgICBjb25zdCBzdGF0dXNDb2RlID0gcmVzdWx0LnN0YXR1c0NvZGUgfHwgMjAwO1xuICAgICAgICBpZiAoc3RhdHVzQ29kZSA+PSA0MDApIHtcbiAgICAgICAgICB0aGlzLm1ldHJpY3NTZXJ2aWNlLnJlY29yZEVycm9yKGBIVFRQJHtzdGF0dXNDb2RlfWAsIG1ldGhvZCwgcGF0aCk7XG4gICAgICAgIH1cblxuICAgICAgICByZXR1cm4gcmVzdWx0O1xuICAgICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgICAgY29uc3QgZHVyYXRpb24gPSBEYXRlLm5vdygpIC0gc3RhcnRUaW1lO1xuXG4gICAgICAgIC8vIExvZyBlcnJvclxuICAgICAgICB0aGlzLmxvZ2dlci5lcnJvcignVW5oYW5kbGVkIGVycm9yIGluIExhbWJkYSBoYW5kbGVyJywge1xuICAgICAgICAgIC4uLmxvZ0NvbnRleHQsXG4gICAgICAgICAgZHVyYXRpb24sXG4gICAgICAgICAgZXJyb3JUeXBlOiAoZXJyb3IgYXMgYW55KS5uYW1lLFxuICAgICAgICB9LCBlcnJvciBhcyBFcnJvcik7XG5cbiAgICAgICAgLy8gUmVjb3JkIGVycm9yIG1ldHJpY1xuICAgICAgICB0aGlzLm1ldHJpY3NTZXJ2aWNlLnJlY29yZEVycm9yKCdVbmhhbmRsZWRFcnJvcicsIG1ldGhvZCwgcGF0aCk7XG4gICAgICAgIHRoaXMubWV0cmljc1NlcnZpY2UucmVjb3JkTGF0ZW5jeShgJHttZXRob2R9XyR7cGF0aH1fZXJyb3JgLCBkdXJhdGlvbik7XG5cbiAgICAgICAgLy8gUmV0dXJuIGVycm9yIHJlc3BvbnNlXG4gICAgICAgIHJldHVybiB7XG4gICAgICAgICAgc3RhdHVzQ29kZTogNTAwLFxuICAgICAgICAgIGJvZHk6IEpTT04uc3RyaW5naWZ5KHtcbiAgICAgICAgICAgIGVycm9yOiAnSW50ZXJuYWwgU2VydmVyIEVycm9yJyxcbiAgICAgICAgICAgIHJlcXVlc3RJZCxcbiAgICAgICAgICB9KSxcbiAgICAgICAgICBoZWFkZXJzOiB7XG4gICAgICAgICAgICAnQ29udGVudC1UeXBlJzogJ2FwcGxpY2F0aW9uL2pzb24nLFxuICAgICAgICAgIH0sXG4gICAgICAgIH07XG4gICAgICB9XG4gICAgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBXcmFwIGEgZGF0YWJhc2Ugb3BlcmF0aW9uIHdpdGggbW9uaXRvcmluZ1xuICAgKi9cbiAgYXN5bmMgd3JhcERhdGFiYXNlT3BlcmF0aW9uPFQ+KFxuICAgIG9wZXJhdGlvbk5hbWU6IHN0cmluZyxcbiAgICBtb2RlbDogc3RyaW5nLFxuICAgIG9wZXJhdGlvbjogKCkgPT4gUHJvbWlzZTxUPixcbiAgICBvcGVyYXRpb25UeXBlOiAnQ1JFQVRFJyB8ICdSRUFEJyB8ICdVUERBVEUnIHwgJ0RFTEVURScgPSAnUkVBRCdcbiAgKTogUHJvbWlzZTxUPiB7XG4gICAgY29uc3QgY29udGV4dCA9IHtcbiAgICAgIG9wZXJhdGlvbjogb3BlcmF0aW9uTmFtZSxcbiAgICAgIG1vZGVsLFxuICAgICAgb3BlcmF0aW9uVHlwZSxcbiAgICB9O1xuXG4gICAgc3dpdGNoIChvcGVyYXRpb25UeXBlKSB7XG4gICAgICBjYXNlICdDUkVBVEUnOlxuICAgICAgICByZXR1cm4gdGhpcy5wcmlzbWFMb2dnZXIubG9nQ3JlYXRlKG1vZGVsLCBvcGVyYXRpb24sIGNvbnRleHQpO1xuICAgICAgY2FzZSAnVVBEQVRFJzpcbiAgICAgICAgcmV0dXJuIHRoaXMucHJpc21hTG9nZ2VyLmxvZ1VwZGF0ZShtb2RlbCwgb3BlcmF0aW9uLCBjb250ZXh0KTtcbiAgICAgIGNhc2UgJ0RFTEVURSc6XG4gICAgICAgIHJldHVybiB0aGlzLnByaXNtYUxvZ2dlci5sb2dEZWxldGUobW9kZWwsIG9wZXJhdGlvbiwgY29udGV4dCk7XG4gICAgICBjYXNlICdSRUFEJzpcbiAgICAgIGRlZmF1bHQ6XG4gICAgICAgIHJldHVybiB0aGlzLnByaXNtYUxvZ2dlci5sb2dSZWFkKG1vZGVsLCBvcGVyYXRpb24sIGNvbnRleHQpO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBXcmFwIGEgYmF0Y2ggb3BlcmF0aW9uIHdpdGggbW9uaXRvcmluZ1xuICAgKi9cbiAgYXN5bmMgd3JhcEJhdGNoT3BlcmF0aW9uPFQ+KFxuICAgIG9wZXJhdGlvbk5hbWU6IHN0cmluZyxcbiAgICBtb2RlbDogc3RyaW5nLFxuICAgIGl0ZW1Db3VudDogbnVtYmVyLFxuICAgIG9wZXJhdGlvbjogKCkgPT4gUHJvbWlzZTxUPixcbiAgICBvcGVyYXRpb25UeXBlOiAnQ1JFQVRFJyB8ICdVUERBVEUnIHwgJ0RFTEVURScgPSAnQ1JFQVRFJ1xuICApOiBQcm9taXNlPFQ+IHtcbiAgICByZXR1cm4gdGhpcy5wcmlzbWFMb2dnZXIubG9nQmF0Y2goXG4gICAgICBtb2RlbCxcbiAgICAgIG9wZXJhdGlvblR5cGUsXG4gICAgICBpdGVtQ291bnQsXG4gICAgICBvcGVyYXRpb24sXG4gICAgICB7XG4gICAgICAgIG9wZXJhdGlvbjogb3BlcmF0aW9uTmFtZSxcbiAgICAgICAgaXRlbUNvdW50LFxuICAgICAgfVxuICAgICk7XG4gIH1cblxuICAvKipcbiAgICogUmVjb3JkIGN1c3RvbSBtZXRyaWNcbiAgICovXG4gIHJlY29yZEN1c3RvbU1ldHJpYyhcbiAgICBtZXRyaWNOYW1lOiBzdHJpbmcsXG4gICAgdmFsdWU6IG51bWJlcixcbiAgICB1bml0OiBzdHJpbmcgPSAnQ291bnQnLFxuICAgIGRpbWVuc2lvbnM/OiBSZWNvcmQ8c3RyaW5nLCBzdHJpbmc+XG4gICk6IHZvaWQge1xuICAgIHRoaXMubG9nZ2VyLmRlYnVnKGBSZWNvcmRpbmcgY3VzdG9tIG1ldHJpYzogJHttZXRyaWNOYW1lfWAsIHtcbiAgICAgIG9wZXJhdGlvbjogJ2N1c3RvbV9tZXRyaWMnLFxuICAgICAgbWV0cmljTmFtZSxcbiAgICAgIHZhbHVlLFxuICAgICAgdW5pdCxcbiAgICAgIGRpbWVuc2lvbnMsXG4gICAgfSk7XG5cbiAgICAvLyBUaGlzIHdvdWxkIGJlIGV4dGVuZGVkIHRvIHN1cHBvcnQgY3VzdG9tIG1ldHJpY3MgaW4gQ2xvdWRXYXRjaFxuICB9XG5cbiAgLyoqXG4gICAqIEdldCBsb2dnZXIgaW5zdGFuY2VcbiAgICovXG4gIGdldExvZ2dlcigpOiBMb2dnZXIge1xuICAgIHJldHVybiB0aGlzLmxvZ2dlcjtcbiAgfVxufVxuXG4vKipcbiAqIENyZWF0ZSBhIG1vbml0b3JpbmcgbWlkZGxld2FyZSBpbnN0YW5jZVxuICovXG5leHBvcnQgZnVuY3Rpb24gY3JlYXRlTW9uaXRvcmluZ01pZGRsZXdhcmUoc2VydmljZTogc3RyaW5nID0gJ0xhbWJkYUhhbmRsZXInKTogTGFtYmRhTW9uaXRvcmluZ01pZGRsZXdhcmUge1xuICByZXR1cm4gbmV3IExhbWJkYU1vbml0b3JpbmdNaWRkbGV3YXJlKHNlcnZpY2UpO1xufVxuXG4vKipcbiAqIEhpZ2hlci1vcmRlciBmdW5jdGlvbiB0byB3cmFwIGEgTGFtYmRhIGhhbmRsZXJcbiAqL1xuZXhwb3J0IGZ1bmN0aW9uIHdpdGhNb25pdG9yaW5nKFxuICBoYW5kbGVyOiAoZXZlbnQ6IEFQSUdhdGV3YXlQcm94eUV2ZW50VjIsIGNvbnRleHQ6IENvbnRleHQpID0+IFByb21pc2U8QVBJR2F0ZXdheVByb3h5UmVzdWx0VjI+LFxuICBoYW5kbGVyTmFtZTogc3RyaW5nID0gJ2hhbmRsZXInXG4pIHtcbiAgY29uc3QgbWlkZGxld2FyZSA9IGNyZWF0ZU1vbml0b3JpbmdNaWRkbGV3YXJlKGhhbmRsZXJOYW1lKTtcbiAgcmV0dXJuIG1pZGRsZXdhcmUud3JhcChoYW5kbGVyLCBoYW5kbGVyTmFtZSk7XG59XG5cbi8qKlxuICogRXhhbXBsZSB1c2FnZSBpbiBhIExhbWJkYSBoYW5kbGVyOlxuICpcbiAqIGltcG9ydCB7IHdpdGhNb25pdG9yaW5nIH0gZnJvbSAnQC9saWIvbGFtYmRhLW1vbml0b3JpbmctbWlkZGxld2FyZSc7XG4gKlxuICogY29uc3QgaGFuZGxlciA9IGFzeW5jIChldmVudDogQVBJR2F0ZXdheVByb3h5RXZlbnRWMiwgY29udGV4dDogQ29udGV4dCkgPT4ge1xuICogICAvLyBZb3VyIGhhbmRsZXIgbG9naWMgaGVyZVxuICogICByZXR1cm4ge1xuICogICAgIHN0YXR1c0NvZGU6IDIwMCxcbiAqICAgICBib2R5OiBKU09OLnN0cmluZ2lmeSh7IG1lc3NhZ2U6ICdTdWNjZXNzJyB9KSxcbiAqICAgfTtcbiAqIH07XG4gKlxuICogZXhwb3J0IGNvbnN0IGxhbWJkYUhhbmRsZXIgPSB3aXRoTW9uaXRvcmluZyhoYW5kbGVyLCAndGhlcmFwaXN0LXByb2ZpbGUnKTtcbiAqL1xuIl19