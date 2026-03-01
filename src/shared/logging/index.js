"use strict";
/**
 * Enhanced Centralized Logging System
 *
 * Extends the existing logger with additional features for consistent log formats,
 * context tracking, and structured logging across all Lambda functions.
 */
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __exportStar = (this && this.__exportStar) || function(m, exports) {
    for (var p in m) if (p !== "default" && !Object.prototype.hasOwnProperty.call(exports, p)) __createBinding(exports, m, p);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createStructuredLogger = exports.withEnhancedLogging = exports.createEnhancedPerformanceMonitor = exports.createEnhancedLogger = exports.EnhancedPerformanceMonitor = exports.EnhancedLogger = void 0;
__exportStar(require("../logger"), exports);
const logger_1 = require("../logger");
const config_1 = require("../config");
class EnhancedLogger extends logger_1.Logger {
    constructor(service, defaultContext = {}) {
        super(service, defaultContext.environment || process.env.NODE_ENV);
        this.config = (0, config_1.getConfig)();
        this.defaultContext = {
            service,
            version: process.env.SERVICE_VERSION || '1.0.0',
            environment: this.config.nodeEnv,
            ...defaultContext,
        };
    }
    mergeContext(context) {
        return {
            ...this.defaultContext,
            ...context,
        };
    }
    // Override parent methods to use enhanced context
    debug(message, context) {
        super.debug(message, this.mergeContext(context));
    }
    info(message, context) {
        super.info(message, this.mergeContext(context));
    }
    warn(message, context, error) {
        super.warn(message, this.mergeContext(context), error);
    }
    error(message, context, error) {
        super.error(message, this.mergeContext(context), error);
    }
    // Enhanced logging methods
    logApiRequest(method, path, context) {
        this.info(`API Request: ${method} ${path}`, {
            ...this.mergeContext(context),
            operation: 'api_request',
            httpMethod: method,
            httpPath: path,
            tags: {
                ...context === null || context === void 0 ? void 0 : context.tags,
                requestType: 'api',
            },
        });
    }
    logApiResponse(method, path, statusCode, duration, context) {
        const logLevel = statusCode >= 400 ? 'error' : statusCode >= 300 ? 'warn' : 'info';
        const message = `API Response: ${method} ${path} - ${statusCode} (${duration}ms)`;
        const enhancedContext = {
            ...this.mergeContext(context),
            operation: 'api_response',
            httpMethod: method,
            httpPath: path,
            statusCode,
            duration,
            tags: {
                ...context === null || context === void 0 ? void 0 : context.tags,
                responseType: 'api',
            },
            metrics: {
                ...context === null || context === void 0 ? void 0 : context.metrics,
                responseTime: duration,
                statusCode,
            },
        };
        if (logLevel === 'error') {
            this.error(message, enhancedContext);
        }
        else if (logLevel === 'warn') {
            this.warn(message, enhancedContext);
        }
        else {
            this.info(message, enhancedContext);
        }
    }
    logDatabaseQuery(operation, table, success, duration, context) {
        const message = `Database ${operation} on ${table} - ${success ? 'SUCCESS' : 'FAILED'} (${duration}ms)`;
        const enhancedContext = {
            ...this.mergeContext(context),
            operation: `db_${operation}`,
            table,
            duration,
            success,
            tags: {
                ...context === null || context === void 0 ? void 0 : context.tags,
                queryType: 'database',
                tableName: table,
            },
            metrics: {
                ...context === null || context === void 0 ? void 0 : context.metrics,
                queryTime: duration,
            },
        };
        if (success) {
            this.info(message, enhancedContext);
        }
        else {
            this.error(message, enhancedContext);
        }
    }
    logBusinessEvent(event, success, details, context) {
        const message = `Business Event: ${event} - ${success ? 'SUCCESS' : 'FAILED'}`;
        const enhancedContext = {
            ...this.mergeContext(context),
            operation: `business_${event}`,
            success,
            details,
            tags: {
                ...context === null || context === void 0 ? void 0 : context.tags,
                eventType: 'business',
                eventName: event,
            },
        };
        if (success) {
            this.info(message, enhancedContext);
        }
        else {
            this.error(message, enhancedContext);
        }
    }
    logSecurityEvent(event, severity, details, context) {
        const message = `Security Event: ${event} - Severity: ${severity.toUpperCase()}`;
        const enhancedContext = {
            ...this.mergeContext(context),
            operation: `security_${event}`,
            severity,
            details,
            tags: {
                ...context === null || context === void 0 ? void 0 : context.tags,
                eventType: 'security',
                securityEvent: event,
                severity,
            },
        };
        if (severity === 'critical' || severity === 'high') {
            this.error(message, enhancedContext);
        }
        else if (severity === 'medium') {
            this.warn(message, enhancedContext);
        }
        else {
            this.info(message, enhancedContext);
        }
    }
    logPerformanceMetric(metric, value, unit, context) {
        const message = `Performance Metric: ${metric} = ${value} ${unit}`;
        this.info(message, {
            ...this.mergeContext(context),
            operation: 'performance_metric',
            metricName: metric,
            metricValue: value,
            metricUnit: unit,
            tags: {
                ...context === null || context === void 0 ? void 0 : context.tags,
                metricType: 'performance',
            },
            metrics: {
                ...context === null || context === void 0 ? void 0 : context.metrics,
                [metric]: value,
            },
        });
    }
    // Create a child logger with additional default context
    createChildLogger(additionalContext) {
        return new EnhancedLogger(this.defaultContext.service || 'unknown', {
            ...this.defaultContext,
            ...additionalContext,
        });
    }
    // Create a correlation ID for request tracking
    static generateCorrelationId() {
        return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    }
    // Create a trace ID for distributed tracing
    static generateTraceId() {
        return `trace-${Date.now()}-${Math.random().toString(36).substr(2, 16)}`;
    }
}
exports.EnhancedLogger = EnhancedLogger;
// Enhanced Performance Monitor with structured logging
class EnhancedPerformanceMonitor {
    constructor(logger, operation, context = {}) {
        this.enhancedLogger = logger;
        this.operation = operation;
        this.context = context;
        this.startTime = Date.now();
        this.enhancedLogger.debug(`Performance monitoring started: ${operation}`, {
            ...context,
            operation: `${operation}_start`,
            tags: {
                ...context.tags,
                monitoringType: 'performance',
            },
        });
    }
    end(success = true, additionalContext) {
        const duration = Date.now() - this.startTime;
        const message = `Performance monitoring completed: ${this.operation} (${duration}ms) - ${success ? 'SUCCESS' : 'FAILED'}`;
        const logContext = {
            ...this.context,
            ...additionalContext,
            operation: `${this.operation}_complete`,
            duration,
            success,
            tags: {
                ...this.context.tags,
                ...additionalContext === null || additionalContext === void 0 ? void 0 : additionalContext.tags,
                monitoringType: 'performance',
            },
            metrics: {
                ...this.context.metrics,
                ...additionalContext === null || additionalContext === void 0 ? void 0 : additionalContext.metrics,
                operationDuration: duration,
            },
        };
        if (success) {
            this.enhancedLogger.info(message, logContext);
        }
        else {
            this.enhancedLogger.error(message, logContext);
        }
        return duration;
    }
    endWithError(error, additionalContext) {
        const duration = Date.now() - this.startTime;
        this.enhancedLogger.error(`Performance monitoring failed: ${this.operation} (${duration}ms)`, {
            ...this.context,
            ...additionalContext,
            operation: `${this.operation}_error`,
            duration,
            tags: {
                ...this.context.tags,
                ...additionalContext === null || additionalContext === void 0 ? void 0 : additionalContext.tags,
                monitoringType: 'performance',
                errorType: error.name,
            },
            metrics: {
                ...this.context.metrics,
                ...additionalContext === null || additionalContext === void 0 ? void 0 : additionalContext.metrics,
                operationDuration: duration,
            },
        }, error);
        return duration;
    }
}
exports.EnhancedPerformanceMonitor = EnhancedPerformanceMonitor;
// Factory functions
const createEnhancedLogger = (service, defaultContext) => {
    return new EnhancedLogger(service, defaultContext);
};
exports.createEnhancedLogger = createEnhancedLogger;
const createEnhancedPerformanceMonitor = (logger, operation, context) => {
    return new EnhancedPerformanceMonitor(logger, operation, context);
};
exports.createEnhancedPerformanceMonitor = createEnhancedPerformanceMonitor;
// Enhanced middleware for Lambda request/response logging
const withEnhancedLogging = (handler, logger, serviceName) => {
    return async (event, context) => {
        var _a, _b, _c, _d, _e, _f, _g, _h, _j;
        const requestId = context.awsRequestId;
        const correlationId = EnhancedLogger.generateCorrelationId();
        const traceId = EnhancedLogger.generateTraceId();
        const startTime = Date.now();
        // Extract request information
        const method = ((_b = (_a = event.requestContext) === null || _a === void 0 ? void 0 : _a.http) === null || _b === void 0 ? void 0 : _b.method) || event.httpMethod || 'UNKNOWN';
        const path = event.rawPath || ((_d = (_c = event.requestContext) === null || _c === void 0 ? void 0 : _c.http) === null || _d === void 0 ? void 0 : _d.path) || event.path || 'UNKNOWN';
        const userAgent = ((_e = event.headers) === null || _e === void 0 ? void 0 : _e['user-agent']) || 'UNKNOWN';
        const ip = ((_g = (_f = event.requestContext) === null || _f === void 0 ? void 0 : _f.http) === null || _g === void 0 ? void 0 : _g.sourceIp) || ((_j = (_h = event.requestContext) === null || _h === void 0 ? void 0 : _h.identity) === null || _j === void 0 ? void 0 : _j.sourceIp) || 'UNKNOWN';
        const logContext = {
            requestId,
            correlationId,
            traceId,
            method,
            path,
            userAgent,
            ip,
            service: serviceName,
            tags: {
                requestType: 'lambda',
                httpMethod: method,
            },
        };
        // Create a child logger for this request
        const requestLogger = logger.createChildLogger(logContext);
        requestLogger.logApiRequest(method, path, logContext);
        try {
            const result = await handler(event, context);
            const duration = Date.now() - startTime;
            requestLogger.logApiResponse(method, path, result.statusCode || 200, duration, {
                ...logContext,
                responseSize: result.body ? result.body.length : 0,
            });
            return result;
        }
        catch (error) {
            const duration = Date.now() - startTime;
            requestLogger.error('Unhandled error in Lambda handler', {
                ...logContext,
                duration,
                operation: 'lambda_handler_error',
            }, error);
            // Re-throw the error to maintain original behavior
            throw error;
        }
    };
};
exports.withEnhancedLogging = withEnhancedLogging;
// Structured logging for CloudWatch Insights
const createStructuredLogger = (service) => {
    const config = (0, config_1.getConfig)();
    return new EnhancedLogger(service, {
        service,
        environment: config.nodeEnv,
        version: process.env.SERVICE_VERSION || '1.0.0',
        tags: {
            service,
            environment: config.nodeEnv,
        },
    });
};
exports.createStructuredLogger = createStructuredLogger;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiaW5kZXguanMiLCJzb3VyY2VSb290IjoiIiwic291cmNlcyI6WyJpbmRleC50cyJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiO0FBQUE7Ozs7O0dBS0c7Ozs7Ozs7Ozs7Ozs7Ozs7O0FBRUgsNENBQTBCO0FBQzFCLHNDQUE4RjtBQUM5RixzQ0FBc0M7QUFldEMsTUFBYSxjQUFlLFNBQVEsZUFBTTtJQUl4QyxZQUFZLE9BQWUsRUFBRSxpQkFBcUMsRUFBRTtRQUNsRSxLQUFLLENBQUMsT0FBTyxFQUFFLGNBQWMsQ0FBQyxXQUFXLElBQUksT0FBTyxDQUFDLEdBQUcsQ0FBQyxRQUFRLENBQUMsQ0FBQztRQUg3RCxXQUFNLEdBQUcsSUFBQSxrQkFBUyxHQUFFLENBQUM7UUFLM0IsSUFBSSxDQUFDLGNBQWMsR0FBRztZQUNwQixPQUFPO1lBQ1AsT0FBTyxFQUFFLE9BQU8sQ0FBQyxHQUFHLENBQUMsZUFBZSxJQUFJLE9BQU87WUFDL0MsV0FBVyxFQUFFLElBQUksQ0FBQyxNQUFNLENBQUMsT0FBTztZQUNoQyxHQUFHLGNBQWM7U0FDbEIsQ0FBQztJQUNKLENBQUM7SUFFTyxZQUFZLENBQUMsT0FBNEI7UUFDL0MsT0FBTztZQUNMLEdBQUcsSUFBSSxDQUFDLGNBQWM7WUFDdEIsR0FBRyxPQUFPO1NBQ1gsQ0FBQztJQUNKLENBQUM7SUFFRCxrREFBa0Q7SUFDbEQsS0FBSyxDQUFDLE9BQWUsRUFBRSxPQUE0QjtRQUNqRCxLQUFLLENBQUMsS0FBSyxDQUFDLE9BQU8sRUFBRSxJQUFJLENBQUMsWUFBWSxDQUFDLE9BQU8sQ0FBQyxDQUFDLENBQUM7SUFDbkQsQ0FBQztJQUVELElBQUksQ0FBQyxPQUFlLEVBQUUsT0FBNEI7UUFDaEQsS0FBSyxDQUFDLElBQUksQ0FBQyxPQUFPLEVBQUUsSUFBSSxDQUFDLFlBQVksQ0FBQyxPQUFPLENBQUMsQ0FBQyxDQUFDO0lBQ2xELENBQUM7SUFFRCxJQUFJLENBQUMsT0FBZSxFQUFFLE9BQTRCLEVBQUUsS0FBYTtRQUMvRCxLQUFLLENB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QUMsT0FBTyxLQUFLLEVBQUUsQ0FBQztZQUNmLE1BQU0sUUFBUSxHQUFHLElBQUksQ0FBQyxHQUFHLEVBQUUsR0FBRyxTQUFTLENBQUM7WUFDeEMsYUFBYSxDQUFDLEtBQUssQ0FBQyxtQ0FBbUMsRUFBRTtnQkFDdkQsR0FBRyxVQUFVO2dCQUNiLFFBQVE7Z0JBQ1IsU0FBUyxFQUFFLHNCQUFzQjthQUNsQyxFQUFFLEtBQWMsQ0FBQyxDQUFDO1lBRW5CLG1EQUFtRDtZQUNuRCxNQUFNLEtBQUssQ0FBQztRQUNkLENBQUM7SUFDSCxDQUFDLENBQUM7QUFDSixDQUFDLENBQUM7QUEzRFcsUUFBQSxtQkFBbUIsdUJBMkQ5QjtBQUVGLDZDQUE2QztBQUN0QyxNQUFNLHNCQUFzQixHQUFHLENBQUMsT0FBZSxFQUFrQixFQUFFO0lBQ3hFLE1BQU0sTUFBTSxHQUFHLElBQUEsa0JBQVMsR0FBRSxDQUFDO0lBRTNCLE9BQU8sSUFBSSxjQUFjLENBQUMsT0FBTyxFQUFFO1FBQ2pDLE9BQU87UUFDUCxXQUFXLEVBQUUsTUFBTSxDQUFDLE9BQU87UUFDM0IsT0FBTyxFQUFFLE9BQU8sQ0FBQyxHQUFHLENBQUMsZUFBZSxJQUFJLE9BQU87UUFDL0MsSUFBSSxFQUFFO1lBQ0osT0FBTztZQUNQLFdBQVcsRUFBRSxNQUFNLENBQUMsT0FBTztTQUM1QjtLQUNGLENBQUMsQ0FBQztBQUNMLENBQUMsQ0FBQztBQVpXLFFBQUEsc0JBQXNCLDBCQVlqQyIsInNvdXJjZXNDb250ZW50IjpbIi8qKlxuICogRW5oYW5jZWQgQ2VudHJhbGl6ZWQgTG9nZ2luZyBTeXN0ZW1cbiAqIFxuICogRXh0ZW5kcyB0aGUgZXhpc3RpbmcgbG9nZ2VyIHdpdGggYWRkaXRpb25hbCBmZWF0dXJlcyBmb3IgY29uc2lzdGVudCBsb2cgZm9ybWF0cyxcbiAqIGNvbnRleHQgdHJhY2tpbmcsIGFuZCBzdHJ1Y3R1cmVkIGxvZ2dpbmcgYWNyb3NzIGFsbCBMYW1iZGEgZnVuY3Rpb25zLlxuICovXG5cbmV4cG9ydCAqIGZyb20gJy4uL2xvZ2dlcic7XG5pbXBvcnQgeyBMb2dnZXIsIExvZ0NvbnRleHQsIGNyZWF0ZUxvZ2dlciwgUGVyZm9ybWFuY2VNb25pdG9yLCB3aXRoTG9nZ2luZyB9IGZyb20gJy4uL2xvZ2dlcic7XG5pbXBvcnQgeyBnZXRDb25maWcgfSBmcm9tICcuLi9jb25maWcnO1xuXG5leHBvcnQgaW50ZXJmYWNlIEVuaGFuY2VkTG9nQ29udGV4dCBleHRlbmRzIExvZ0NvbnRleHQge1xuICBzZXJ2aWNlPzogc3RyaW5nO1xuICB2ZXJzaW9uPzogc3RyaW5nO1xuICBlbnZpcm9ubWVudD86IHN0cmluZztcbiAgY29ycmVsYXRpb25JZD86IHN0cmluZztcbiAgc2Vzc2lvbklkPzogc3RyaW5nO1xuICB0cmFjZUlkPzogc3RyaW5nO1xuICBzcGFuSWQ/OiBzdHJpbmc7XG4gIHBhcmVudFNwYW5JZD86IHN0cmluZztcbiAgdGFncz86IFJlY29yZDxzdHJpbmcsIHN0cmluZz47XG4gIG1ldHJpY3M/OiBSZWNvcmQ8c3RyaW5nLCBudW1iZXI+O1xufVxuXG5leHBvcnQgY2xhc3MgRW5oYW5jZWRMb2dnZXIgZXh0ZW5kcyBMb2dnZXIge1xuICBwcml2YXRlIGRlZmF1bHRDb250ZXh0OiBFbmhhbmNlZExvZ0NvbnRleHQ7XG4gIHByaXZhdGUgY29uZmlnID0gZ2V0Q29uZmlnKCk7XG5cbiAgY29uc3RydWN0b3Ioc2VydmljZTogc3RyaW5nLCBkZWZhdWx0Q29udGV4dDogRW5oYW5jZWRMb2dDb250ZXh0ID0ge30pIHtcbiAgICBzdXBlcihzZXJ2aWNlLCBkZWZhdWx0Q29udGV4dC5lbnZpcm9ubWVudCB8fCBwcm9jZXNzLmVudi5OT0RFX0VOVik7XG4gICAgXG4gICAgdGhpcy5kZWZhdWx0Q29udGV4dCA9IHtcbiAgICAgIHNlcnZpY2UsXG4gICAgICB2ZXJzaW9uOiBwcm9jZXNzLmVudi5TRVJWSUNFX1ZFUlNJT04gfHwgJzEuMC4wJyxcbiAgICAgIGVudmlyb25tZW50OiB0aGlzLmNvbmZpZy5ub2RlRW52LFxuICAgICAgLi4uZGVmYXVsdENvbnRleHQsXG4gICAgfTtcbiAgfVxuXG4gIHByaXZhdGUgbWVyZ2VDb250ZXh0KGNvbnRleHQ/OiBFbmhhbmNlZExvZ0NvbnRleHQpOiBFbmhhbmNlZExvZ0NvbnRleHQge1xuICAgIHJldHVybiB7XG4gICAgICAuLi50aGlzLmRlZmF1bHRDb250ZXh0LFxuICAgICAgLi4uY29udGV4dCxcbiAgICB9O1xuICB9XG5cbiAgLy8gT3ZlcnJpZGUgcGFyZW50IG1ldGhvZHMgdG8gdXNlIGVuaGFuY2VkIGNvbnRleHRcbiAgZGVidWcobWVzc2FnZTogc3RyaW5nLCBjb250ZXh0PzogRW5oYW5jZWRMb2dDb250ZXh0KTogdm9pZCB7XG4gICAgc3VwZXIuZGVidWcobWVzc2FnZSwgdGhpcy5tZXJnZUNvbnRleHQoY29udGV4dCkpO1xuICB9XG5cbiAgaW5mbyhtZXNzYWdlOiBzdHJpbmcsIGNvbnRleHQ/OiBFbmhhbmNlZExvZ0NvbnRleHQpOiB2b2lkIHtcbiAgICBzdXBlci5pbmZvKG1lc3NhZ2UsIHRoaXMubWVyZ2VDb250ZXh0KGNvbnRleHQpKTtcbiAgfVxuXG4gIHdhcm4obWVzc2FnZTogc3RyaW5nLCBjb250ZXh0PzogRW5oYW5jZWRMb2dDb250ZXh0LCBlcnJvcj86IEVycm9yKTogdm9pZCB7XG4gICAgc3VwZXIud2FybihtZXNzYWdlLCB0aGlzLm1lcmdlQ29udGV4dChjb250ZXh0KSwgZXJyb3IpO1xuICB9XG5cbiAgZXJyb3IobWVzc2FnZTogc3RyaW5nLCBjb250ZXh0PzogRW5oYW5jZWRMb2dDb250ZXh0LCBlcnJvcj86IEVycm9yKTogdm9pZCB7XG4gICAgc3VwZXIuZXJyb3IobWVzc2FnZSwgdGhpcy5tZXJnZUNvbnRleHQoY29udGV4dCksIGVycm9yKTtcbiAgfVxuXG4gIC8vIEVuaGFuY2VkIGxvZ2dpbmcgbWV0aG9kc1xuICBsb2dBcGlSZXF1ZXN0KFxuICAgIG1ldGhvZDogc3RyaW5nLFxuICAgIHBhdGg6IHN0cmluZyxcbiAgICBjb250ZXh0PzogRW5oYW5jZWRMb2dDb250ZXh0XG4gICk6IHZvaWQge1xuICAgIHRoaXMuaW5mbyhgQVBJIFJlcXVlc3Q6ICR7bWV0aG9kfSAke3BhdGh9YCwge1xuICAgICAgLi4udGhpcy5tZXJnZUNvbnRleHQoY29udGV4dCksXG4gICAgICBvcGVyYXRpb246ICdhcGlfcmVxdWVzdCcsXG4gICAgICBodHRwTWV0aG9kOiBtZXRob2QsXG4gICAgICBodHRwUGF0aDogcGF0aCxcbiAgICAgIHRhZ3M6IHtcbiAgICAgICAgLi4uY29udGV4dD8udGFncyxcbiAgICAgICAgcmVxdWVzdFR5cGU6ICdhcGknLFxuICAgICAgfSxcbiAgICB9KTtcbiAgfVxuXG4gIGxvZ0FwaVJlc3BvbnNlKFxuICAgIG1ldGhvZDogc3RyaW5nLFxuICAgIHBhdGg6IHN0cmluZyxcbiAgICBzdGF0dXNDb2RlOiBudW1iZXIsXG4gICAgZHVyYXRpb246IG51bWJlcixcbiAgICBjb250ZXh0PzogRW5oYW5jZWRMb2dDb250ZXh0XG4gICk6IHZvaWQge1xuICAgIGNvbnN0IGxvZ0xldmVsID0gc3RhdHVzQ29kZSA+PSA0MDAgPyAnZXJyb3InIDogc3RhdHVzQ29kZSA+PSAzMDAgPyAnd2FybicgOiAnaW5mbyc7XG4gICAgY29uc3QgbWVzc2FnZSA9IGBBUEkgUmVzcG9uc2U6ICR7bWV0aG9kfSAke3BhdGh9IC0gJHtzdGF0dXNDb2RlfSAoJHtkdXJhdGlvbn1tcylgO1xuICAgIFxuICAgIGNvbnN0IGVuaGFuY2VkQ29udGV4dCA9IHtcbiAgICAgIC4uLnRoaXMubWVyZ2VDb250ZXh0KGNvbnRleHQpLFxuICAgICAgb3BlcmF0aW9uOiAnYXBpX3Jlc3BvbnNlJyxcbiAgICAgIGh0dHBNZXRob2Q6IG1ldGhvZCxcbiAgICAgIGh0dHBQYXRoOiBwYXRoLFxuICAgICAgc3RhdHVzQ29kZSxcbiAgICAgIGR1cmF0aW9uLFxuICAgICAgdGFnczoge1xuICAgICAgICAuLi5jb250ZXh0Py50YWdzLFxuICAgICAgICByZXNwb25zZVR5cGU6ICdhcGknLFxuICAgICAgfSxcbiAgICAgIG1ldHJpY3M6IHtcbiAgICAgICAgLi4uY29udGV4dD8ubWV0cmljcyxcbiAgICAgICAgcmVzcG9uc2VUaW1lOiBkdXJhdGlvbixcbiAgICAgICAgc3RhdHVzQ29kZSxcbiAgICAgIH0sXG4gICAgfTtcblxuICAgIGlmIChsb2dMZXZlbCA9PT0gJ2Vycm9yJykge1xuICAgICAgdGhpcy5lcnJvcihtZXNzYWdlLCBlbmhhbmNlZENvbnRleHQpO1xuICAgIH0gZWxzZSBpZiAobG9nTGV2ZWwgPT09ICd3YXJuJykge1xuICAgICAgdGhpcy53YXJuKG1lc3NhZ2UsIGVuaGFuY2VkQ29udGV4dCk7XG4gICAgfSBlbHNlIHtcbiAgICAgIHRoaXMuaW5mbyhtZXNzYWdlLCBlbmhhbmNlZENvbnRleHQpO1xuICAgIH1cbiAgfVxuXG4gIGxvZ0RhdGFiYXNlUXVlcnkoXG4gICAgb3BlcmF0aW9uOiBzdHJpbmcsXG4gICAgdGFibGU6IHN0cmluZyxcbiAgICBzdWNjZXNzOiBib29sZWFuLFxuICAgIGR1cmF0aW9uOiBudW1iZXIsXG4gICAgY29udGV4dD86IEVuaGFuY2VkTG9nQ29udGV4dFxuICApOiB2b2lkIHtcbiAgICBjb25zdCBtZXNzYWdlID0gYERhdGFiYXNlICR7b3BlcmF0aW9ufSBvbiAke3RhYmxlfSAtICR7c3VjY2VzcyA/ICdTVUNDRVNTJyA6ICdGQUlMRUQnfSAoJHtkdXJhdGlvbn1tcylgO1xuICAgIFxuICAgIGNvbnN0IGVuaGFuY2VkQ29udGV4dCA9IHtcbiAgICAgIC4uLnRoaXMubWVyZ2VDb250ZXh0KGNvbnRleHQpLFxuICAgICAgb3BlcmF0aW9uOiBgZGJfJHtvcGVyYXRpb259YCxcbiAgICAgIHRhYmxlLFxuICAgICAgZHVyYXRpb24sXG4gICAgICBzdWNjZXNzLFxuICAgICAgdGFnczoge1xuICAgICAgICAuLi5jb250ZXh0Py50YWdzLFxuICAgICAgICBxdWVyeVR5cGU6ICdkYXRhYmFzZScsXG4gICAgICAgIHRhYmxlTmFtZTogdGFibGUsXG4gICAgICB9LFxuICAgICAgbWV0cmljczoge1xuICAgICAgICAuLi5jb250ZXh0Py5tZXRyaWNzLFxuICAgICAgICBxdWVyeVRpbWU6IGR1cmF0aW9uLFxuICAgICAgfSxcbiAgICB9O1xuXG4gICAgaWYgKHN1Y2Nlc3MpIHtcbiAgICAgIHRoaXMuaW5mbyhtZXNzYWdlLCBlbmhhbmNlZENvbnRleHQpO1xuICAgIH0gZWxzZSB7XG4gICAgICB0aGlzLmVycm9yKG1lc3NhZ2UsIGVuaGFuY2VkQ29udGV4dCk7XG4gICAgfVxuICB9XG5cbiAgbG9nQnVzaW5lc3NFdmVudChcbiAgICBldmVudDogc3RyaW5nLFxuICAgIHN1Y2Nlc3M6IGJvb2xlYW4sXG4gICAgZGV0YWlscz86IGFueSxcbiAgICBjb250ZXh0PzogRW5oYW5jZWRMb2dDb250ZXh0XG4gICk6IHZvaWQge1xuICAgIGNvbnN0IG1lc3NhZ2UgPSBgQnVzaW5lc3MgRXZlbnQ6ICR7ZXZlbnR9IC0gJHtzdWNjZXNzID8gJ1NVQ0NFU1MnIDogJ0ZBSUxFRCd9YDtcbiAgICBcbiAgICBjb25zdCBlbmhhbmNlZENvbnRleHQgPSB7XG4gICAgICAuLi50aGlzLm1lcmdlQ29udGV4dChjb250ZXh0KSxcbiAgICAgIG9wZXJhdGlvbjogYGJ1c2luZXNzXyR7ZXZlbnR9YCxcbiAgICAgIHN1Y2Nlc3MsXG4gICAgICBkZXRhaWxzLFxuICAgICAgdGFnczoge1xuICAgICAgICAuLi5jb250ZXh0Py50YWdzLFxuICAgICAgICBldmVudFR5cGU6ICdidXNpbmVzcycsXG4gICAgICAgIGV2ZW50TmFtZTogZXZlbnQsXG4gICAgICB9LFxuICAgIH07XG5cbiAgICBpZiAoc3VjY2Vzcykge1xuICAgICAgdGhpcy5pbmZvKG1lc3NhZ2UsIGVuaGFuY2VkQ29udGV4dCk7XG4gICAgfSBlbHNlIHtcbiAgICAgIHRoaXMuZXJyb3IobWVzc2FnZSwgZW5oYW5jZWRDb250ZXh0KTtcbiAgICB9XG4gIH1cblxuICBsb2dTZWN1cml0eUV2ZW50KFxuICAgIGV2ZW50OiBzdHJpbmcsXG4gICAgc2V2ZXJpdHk6ICdsb3cnIHwgJ21lZGl1bScgfCAnaGlnaCcgfCAnY3JpdGljYWwnLFxuICAgIGRldGFpbHM/OiBhbnksXG4gICAgY29udGV4dD86IEVuaGFuY2VkTG9nQ29udGV4dFxuICApOiB2b2lkIHtcbiAgICBjb25zdCBtZXNzYWdlID0gYFNlY3VyaXR5IEV2ZW50OiAke2V2ZW50fSAtIFNldmVyaXR5OiAke3NldmVyaXR5LnRvVXBwZXJDYXNlKCl9YDtcbiAgICBcbiAgICBjb25zdCBlbmhhbmNlZENvbnRleHQgPSB7XG4gICAgICAuLi50aGlzLm1lcmdlQ29udGV4dChjb250ZXh0KSxcbiAgICAgIG9wZXJhdGlvbjogYHNlY3VyaXR5XyR7ZXZlbnR9YCxcbiAgICAgIHNldmVyaXR5LFxuICAgICAgZGV0YWlscyxcbiAgICAgIHRhZ3M6IHtcbiAgICAgICAgLi4uY29udGV4dD8udGFncyxcbiAgICAgICAgZXZlbnRUeXBlOiAnc2VjdXJpdHknLFxuICAgICAgICBzZWN1cml0eUV2ZW50OiBldmVudCxcbiAgICAgICAgc2V2ZXJpdHksXG4gICAgICB9LFxuICAgIH07XG5cbiAgICBpZiAoc2V2ZXJpdHkgPT09ICdjcml0aWNhbCcgfHwgc2V2ZXJpdHkgPT09ICdoaWdoJykge1xuICAgICAgdGhpcy5lcnJvcihtZXNzYWdlLCBlbmhhbmNlZENvbnRleHQpO1xuICAgIH0gZWxzZSBpZiAoc2V2ZXJpdHkgPT09ICdtZWRpdW0nKSB7XG4gICAgICB0aGlzLndhcm4obWVzc2FnZSwgZW5oYW5jZWRDb250ZXh0KTtcbiAgICB9IGVsc2Uge1xuICAgICAgdGhpcy5pbmZvKG1lc3NhZ2UsIGVuaGFuY2VkQ29udGV4dCk7XG4gICAgfVxuICB9XG5cbiAgbG9nUGVyZm9ybWFuY2VNZXRyaWMoXG4gICAgbWV0cmljOiBzdHJpbmcsXG4gICAgdmFsdWU6IG51bWJlcixcbiAgICB1bml0OiBzdHJpbmcsXG4gICAgY29udGV4dD86IEVuaGFuY2VkTG9nQ29udGV4dFxuICApOiB2b2lkIHtcbiAgICBjb25zdCBtZXNzYWdlID0gYFBlcmZvcm1hbmNlIE1ldHJpYzogJHttZXRyaWN9ID0gJHt2YWx1ZX0gJHt1bml0fWA7XG4gICAgXG4gICAgdGhpcy5pbmZvKG1lc3NhZ2UsIHtcbiAgICAgIC4uLnRoaXMubWVyZ2VDb250ZXh0KGNvbnRleHQpLFxuICAgICAgb3BlcmF0aW9uOiAncGVyZm9ybWFuY2VfbWV0cmljJyxcbiAgICAgIG1ldHJpY05hbWU6IG1ldHJpYyxcbiAgICAgIG1ldHJpY1ZhbHVlOiB2YWx1ZSxcbiAgICAgIG1ldHJpY1VuaXQ6IHVuaXQsXG4gICAgICB0YWdzOiB7XG4gICAgICAgIC4uLmNvbnRleHQ/LnRhZ3MsXG4gICAgICAgIG1ldHJpY1R5cGU6ICdwZXJmb3JtYW5jZScsXG4gICAgICB9LFxuICAgICAgbWV0cmljczoge1xuICAgICAgICAuLi5jb250ZXh0Py5tZXRyaWNzLFxuICAgICAgICBbbWV0cmljXTogdmFsdWUsXG4gICAgICB9LFxuICAgIH0pO1xuICB9XG5cbiAgLy8gQ3JlYXRlIGEgY2hpbGQgbG9nZ2VyIHdpdGggYWRkaXRpb25hbCBkZWZhdWx0IGNvbnRleHRcbiAgY3JlYXRlQ2hpbGRMb2dnZXIoYWRkaXRpb25hbENvbnRleHQ6IEVuaGFuY2VkTG9nQ29udGV4dCk6IEVuaGFuY2VkTG9nZ2VyIHtcbiAgICByZXR1cm4gbmV3IEVuaGFuY2VkTG9nZ2VyKFxuICAgICAgdGhpcy5kZWZhdWx0Q29udGV4dC5zZXJ2aWNlIHx8ICd1bmtub3duJyxcbiAgICAgIHtcbiAgICAgICAgLi4udGhpcy5kZWZhdWx0Q29udGV4dCxcbiAgICAgICAgLi4uYWRkaXRpb25hbENvbnRleHQsXG4gICAgICB9XG4gICAgKTtcbiAgfVxuXG4gIC8vIENyZWF0ZSBhIGNvcnJlbGF0aW9uIElEIGZvciByZXF1ZXN0IHRyYWNraW5nXG4gIHN0YXRpYyBnZW5lcmF0ZUNvcnJlbGF0aW9uSWQoKTogc3RyaW5nIHtcbiAgICByZXR1cm4gYCR7RGF0ZS5ub3coKX0tJHtNYXRoLnJhbmRvbSgpLnRvU3RyaW5nKDM2KS5zdWJzdHIoMiwgOSl9YDtcbiAgfVxuXG4gIC8vIENyZWF0ZSBhIHRyYWNlIElEIGZvciBkaXN0cmlidXRlZCB0cmFjaW5nXG4gIHN0YXRpYyBnZW5lcmF0ZVRyYWNlSWQoKTogc3RyaW5nIHtcbiAgICByZXR1cm4gYHRyYWNlLSR7RGF0ZS5ub3coKX0tJHtNYXRoLnJhbmRvbSgpLnRvU3RyaW5nKDM2KS5zdWJzdHIoMiwgMTYpfWA7XG4gIH1cbn1cblxuLy8gRW5oYW5jZWQgUGVyZm9ybWFuY2UgTW9uaXRvciB3aXRoIHN0cnVjdHVyZWQgbG9nZ2luZ1xuZXhwb3J0IGNsYXNzIEVuaGFuY2VkUGVyZm9ybWFuY2VNb25pdG9yIHtcbiAgcHJpdmF0ZSBlbmhhbmNlZExvZ2dlcjogRW5oYW5jZWRMb2dnZXI7XG4gIHByaXZhdGUgc3RhcnRUaW1lOiBudW1iZXI7XG4gIHByaXZhdGUgb3BlcmF0aW9uOiBzdHJpbmc7XG4gIHByaXZhdGUgY29udGV4dDogRW5oYW5jZWRMb2dDb250ZXh0O1xuXG4gIGNvbnN0cnVjdG9yKGxvZ2dlcjogRW5oYW5jZWRMb2dnZXIsIG9wZXJhdGlvbjogc3RyaW5nLCBjb250ZXh0OiBFbmhhbmNlZExvZ0NvbnRleHQgPSB7fSkge1xuICAgIHRoaXMuZW5oYW5jZWRMb2dnZXIgPSBsb2dnZXI7XG4gICAgdGhpcy5vcGVyYXRpb24gPSBvcGVyYXRpb247XG4gICAgdGhpcy5jb250ZXh0ID0gY29udGV4dDtcbiAgICB0aGlzLnN0YXJ0VGltZSA9IERhdGUubm93KCk7XG4gICAgXG4gICAgdGhpcy5lbmhhbmNlZExvZ2dlci5kZWJ1ZyhgUGVyZm9ybWFuY2UgbW9uaXRvcmluZyBzdGFydGVkOiAke29wZXJhdGlvbn1gLCB7XG4gICAgICAuLi5jb250ZXh0LFxuICAgICAgb3BlcmF0aW9uOiBgJHtvcGVyYXRpb259X3N0YXJ0YCxcbiAgICAgIHRhZ3M6IHtcbiAgICAgICAgLi4uY29udGV4dC50YWdzLFxuICAgICAgICBtb25pdG9yaW5nVHlwZTogJ3BlcmZvcm1hbmNlJyxcbiAgICAgIH0sXG4gICAgfSk7XG4gIH1cblxuICBlbmQoc3VjY2VzczogYm9vbGVhbiA9IHRydWUsIGFkZGl0aW9uYWxDb250ZXh0PzogRW5oYW5jZWRMb2dDb250ZXh0KTogbnVtYmVyIHtcbiAgICBjb25zdCBkdXJhdGlvbiA9IERhdGUubm93KCkgLSB0aGlzLnN0YXJ0VGltZTtcbiAgICBjb25zdCBtZXNzYWdlID0gYFBlcmZvcm1hbmNlIG1vbml0b3JpbmcgY29tcGxldGVkOiAke3RoaXMub3BlcmF0aW9ufSAoJHtkdXJhdGlvbn1tcykgLSAke3N1Y2Nlc3MgPyAnU1VDQ0VTUycgOiAnRkFJTEVEJ31gO1xuICAgIFxuICAgIGNvbnN0IGxvZ0NvbnRleHQgPSB7XG4gICAgICAuLi50aGlzLmNvbnRleHQsXG4gICAgICAuLi5hZGRpdGlvbmFsQ29udGV4dCxcbiAgICAgIG9wZXJhdGlvbjogYCR7dGhpcy5vcGVyYXRpb259X2NvbXBsZXRlYCxcbiAgICAgIGR1cmF0aW9uLFxuICAgICAgc3VjY2VzcyxcbiAgICAgIHRhZ3M6IHtcbiAgICAgICAgLi4udGhpcy5jb250ZXh0LnRhZ3MsXG4gICAgICAgIC4uLmFkZGl0aW9uYWxDb250ZXh0Py50YWdzLFxuICAgICAgICBtb25pdG9yaW5nVHlwZTogJ3BlcmZvcm1hbmNlJyxcbiAgICAgIH0sXG4gICAgICBtZXRyaWNzOiB7XG4gICAgICAgIC4uLnRoaXMuY29udGV4dC5tZXRyaWNzLFxuICAgICAgICAuLi5hZGRpdGlvbmFsQ29udGV4dD8ubWV0cmljcyxcbiAgICAgICAgb3BlcmF0aW9uRHVyYXRpb246IGR1cmF0aW9uLFxuICAgICAgfSxcbiAgICB9O1xuICAgIFxuICAgIGlmIChzdWNjZXNzKSB7XG4gICAgICB0aGlzLmVuaGFuY2VkTG9nZ2VyLmluZm8obWVzc2FnZSwgbG9nQ29udGV4dCk7XG4gICAgfSBlbHNlIHtcbiAgICAgIHRoaXMuZW5oYW5jZWRMb2dnZXIuZXJyb3IobWVzc2FnZSwgbG9nQ29udGV4dCk7XG4gICAgfVxuXG4gICAgcmV0dXJuIGR1cmF0aW9uO1xuICB9XG5cbiAgZW5kV2l0aEVycm9yKGVycm9yOiBFcnJvciwgYWRkaXRpb25hbENvbnRleHQ/OiBFbmhhbmNlZExvZ0NvbnRleHQpOiBudW1iZXIge1xuICAgIGNvbnN0IGR1cmF0aW9uID0gRGF0ZS5ub3coKSAtIHRoaXMuc3RhcnRUaW1lO1xuICAgIFxuICAgIHRoaXMuZW5oYW5jZWRMb2dnZXIuZXJyb3IoYFBlcmZvcm1hbmNlIG1vbml0b3JpbmcgZmFpbGVkOiAke3RoaXMub3BlcmF0aW9ufSAoJHtkdXJhdGlvbn1tcylgLCB7XG4gICAgICAuLi50aGlzLmNvbnRleHQsXG4gICAgICAuLi5hZGRpdGlvbmFsQ29udGV4dCxcbiAgICAgIG9wZXJhdGlvbjogYCR7dGhpcy5vcGVyYXRpb259X2Vycm9yYCxcbiAgICAgIGR1cmF0aW9uLFxuICAgICAgdGFnczoge1xuICAgICAgICAuLi50aGlzLmNvbnRleHQudGFncyxcbiAgICAgICAgLi4uYWRkaXRpb25hbENvbnRleHQ/LnRhZ3MsXG4gICAgICAgIG1vbml0b3JpbmdUeXBlOiAncGVyZm9ybWFuY2UnLFxuICAgICAgICBlcnJvclR5cGU6IGVycm9yLm5hbWUsXG4gICAgICB9LFxuICAgICAgbWV0cmljczoge1xuICAgICAgICAuLi50aGlzLmNvbnRleHQubWV0cmljcyxcbiAgICAgICAgLi4uYWRkaXRpb25hbENvbnRleHQ/Lm1ldHJpY3MsXG4gICAgICAgIG9wZXJhdGlvbkR1cmF0aW9uOiBkdXJhdGlvbixcbiAgICAgIH0sXG4gICAgfSwgZXJyb3IpO1xuXG4gICAgcmV0dXJuIGR1cmF0aW9uO1xuICB9XG59XG5cbi8vIEZhY3RvcnkgZnVuY3Rpb25zXG5leHBvcnQgY29uc3QgY3JlYXRlRW5oYW5jZWRMb2dnZXIgPSAoXG4gIHNlcnZpY2U6IHN0cmluZyxcbiAgZGVmYXVsdENvbnRleHQ/OiBFbmhhbmNlZExvZ0NvbnRleHRcbik6IEVuaGFuY2VkTG9nZ2VyID0+IHtcbiAgcmV0dXJuIG5ldyBFbmhhbmNlZExvZ2dlcihzZXJ2aWNlLCBkZWZhdWx0Q29udGV4dCk7XG59O1xuXG5leHBvcnQgY29uc3QgY3JlYXRlRW5oYW5jZWRQZXJmb3JtYW5jZU1vbml0b3IgPSAoXG4gIGxvZ2dlcjogRW5oYW5jZWRMb2dnZXIsXG4gIG9wZXJhdGlvbjogc3RyaW5nLFxuICBjb250ZXh0PzogRW5oYW5jZWRMb2dDb250ZXh0XG4pOiBFbmhhbmNlZFBlcmZvcm1hbmNlTW9uaXRvciA9PiB7XG4gIHJldHVybiBuZXcgRW5oYW5jZWRQZXJmb3JtYW5jZU1vbml0b3IobG9nZ2VyLCBvcGVyYXRpb24sIGNvbnRleHQpO1xufTtcblxuLy8gRW5oYW5jZWQgbWlkZGxld2FyZSBmb3IgTGFtYmRhIHJlcXVlc3QvcmVzcG9uc2UgbG9nZ2luZ1xuZXhwb3J0IGNvbnN0IHdpdGhFbmhhbmNlZExvZ2dpbmcgPSAoXG4gIGhhbmRsZXI6IEZ1bmN0aW9uLFxuICBsb2dnZXI6IEVuaGFuY2VkTG9nZ2VyLFxuICBzZXJ2aWNlTmFtZT86IHN0cmluZ1xuKSA9PiB7XG4gIHJldHVybiBhc3luYyAoZXZlbnQ6IGFueSwgY29udGV4dDogYW55KSA9PiB7XG4gICAgY29uc3QgcmVxdWVzdElkID0gY29udGV4dC5hd3NSZXF1ZXN0SWQ7XG4gICAgY29uc3QgY29ycmVsYXRpb25JZCA9IEVuaGFuY2VkTG9nZ2VyLmdlbmVyYXRlQ29ycmVsYXRpb25JZCgpO1xuICAgIGNvbnN0IHRyYWNlSWQgPSBFbmhhbmNlZExvZ2dlci5nZW5lcmF0ZVRyYWNlSWQoKTtcbiAgICBjb25zdCBzdGFydFRpbWUgPSBEYXRlLm5vdygpO1xuICAgIFxuICAgIC8vIEV4dHJhY3QgcmVxdWVzdCBpbmZvcm1hdGlvblxuICAgIGNvbnN0IG1ldGhvZCA9IGV2ZW50LnJlcXVlc3RDb250ZXh0Py5odHRwPy5tZXRob2QgfHwgZXZlbnQuaHR0cE1ldGhvZCB8fCAnVU5LTk9XTic7XG4gICAgY29uc3QgcGF0aCA9IGV2ZW50LnJhd1BhdGggfHwgZXZlbnQucmVxdWVzdENvbnRleHQ/Lmh0dHA/LnBhdGggfHwgZXZlbnQucGF0aCB8fCAnVU5LTk9XTic7XG4gICAgY29uc3QgdXNlckFnZW50ID0gZXZlbnQuaGVhZGVycz8uWyd1c2VyLWFnZW50J10gfHwgJ1VOS05PV04nO1xuICAgIGNvbnN0IGlwID0gZXZlbnQucmVxdWVzdENvbnRleHQ/Lmh0dHA/LnNvdXJjZUlwIHx8IGV2ZW50LnJlcXVlc3RDb250ZXh0Py5pZGVudGl0eT8uc291cmNlSXAgfHwgJ1VOS05PV04nO1xuXG4gICAgY29uc3QgbG9nQ29udGV4dDogRW5oYW5jZWRMb2dDb250ZXh0ID0ge1xuICAgICAgcmVxdWVzdElkLFxuICAgICAgY29ycmVsYXRpb25JZCxcbiAgICAgIHRyYWNlSWQsXG4gICAgICBtZXRob2QsXG4gICAgICBwYXRoLFxuICAgICAgdXNlckFnZW50LFxuICAgICAgaXAsXG4gICAgICBzZXJ2aWNlOiBzZXJ2aWNlTmFtZSxcbiAgICAgIHRhZ3M6IHtcbiAgICAgICAgcmVxdWVzdFR5cGU6ICdsYW1iZGEnLFxuICAgICAgICBodHRwTWV0aG9kOiBtZXRob2QsXG4gICAgICB9LFxuICAgIH07XG5cbiAgICAvLyBDcmVhdGUgYSBjaGlsZCBsb2dnZXIgZm9yIHRoaXMgcmVxdWVzdFxuICAgIGNvbnN0IHJlcXVlc3RMb2dnZXIgPSBsb2dnZXIuY3JlYXRlQ2hpbGRMb2dnZXIobG9nQ29udGV4dCk7XG5cbiAgICByZXF1ZXN0TG9nZ2VyLmxvZ0FwaVJlcXVlc3QobWV0aG9kLCBwYXRoLCBsb2dDb250ZXh0KTtcblxuICAgIHRyeSB7XG4gICAgICBjb25zdCByZXN1bHQgPSBhd2FpdCBoYW5kbGVyKGV2ZW50LCBjb250ZXh0KTtcbiAgICAgIGNvbnN0IGR1cmF0aW9uID0gRGF0ZS5ub3coKSAtIHN0YXJ0VGltZTtcbiAgICAgIFxuICAgICAgcmVxdWVzdExvZ2dlci5sb2dBcGlSZXNwb25zZShtZXRob2QsIHBhdGgsIHJlc3VsdC5zdGF0dXNDb2RlIHx8IDIwMCwgZHVyYXRpb24sIHtcbiAgICAgICAgLi4ubG9nQ29udGV4dCxcbiAgICAgICAgcmVzcG9uc2VTaXplOiByZXN1bHQuYm9keSA/IHJlc3VsdC5ib2R5Lmxlbmd0aCA6IDAsXG4gICAgICB9KTtcblxuICAgICAgcmV0dXJuIHJlc3VsdDtcbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgY29uc3QgZHVyYXRpb24gPSBEYXRlLm5vdygpIC0gc3RhcnRUaW1lO1xuICAgICAgcmVxdWVzdExvZ2dlci5lcnJvcignVW5oYW5kbGVkIGVycm9yIGluIExhbWJkYSBoYW5kbGVyJywge1xuICAgICAgICAuLi5sb2dDb250ZXh0LFxuICAgICAgICBkdXJhdGlvbixcbiAgICAgICAgb3BlcmF0aW9uOiAnbGFtYmRhX2hhbmRsZXJfZXJyb3InLFxuICAgICAgfSwgZXJyb3IgYXMgRXJyb3IpO1xuXG4gICAgICAvLyBSZS10aHJvdyB0aGUgZXJyb3IgdG8gbWFpbnRhaW4gb3JpZ2luYWwgYmVoYXZpb3JcbiAgICAgIHRocm93IGVycm9yO1xuICAgIH1cbiAgfTtcbn07XG5cbi8vIFN0cnVjdHVyZWQgbG9nZ2luZyBmb3IgQ2xvdWRXYXRjaCBJbnNpZ2h0c1xuZXhwb3J0IGNvbnN0IGNyZWF0ZVN0cnVjdHVyZWRMb2dnZXIgPSAoc2VydmljZTogc3RyaW5nKTogRW5oYW5jZWRMb2dnZXIgPT4ge1xuICBjb25zdCBjb25maWcgPSBnZXRDb25maWcoKTtcbiAgXG4gIHJldHVybiBuZXcgRW5oYW5jZWRMb2dnZXIoc2VydmljZSwge1xuICAgIHNlcnZpY2UsXG4gICAgZW52aXJvbm1lbnQ6IGNvbmZpZy5ub2RlRW52LFxuICAgIHZlcnNpb246IHByb2Nlc3MuZW52LlNFUlZJQ0VfVkVSU0lPTiB8fCAnMS4wLjAnLFxuICAgIHRhZ3M6IHtcbiAgICAgIHNlcnZpY2UsXG4gICAgICBlbnZpcm9ubWVudDogY29uZmlnLm5vZGVFbnYsXG4gICAgfSxcbiAgfSk7XG59OyJdfQ==