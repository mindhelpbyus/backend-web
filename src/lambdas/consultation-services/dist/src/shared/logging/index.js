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
                ...context?.tags,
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
                ...context?.tags,
                responseType: 'api',
            },
            metrics: {
                ...context?.metrics,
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
                ...context?.tags,
                queryType: 'database',
                tableName: table,
            },
            metrics: {
                ...context?.metrics,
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
                ...context?.tags,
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
                ...context?.tags,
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
                ...context?.tags,
                metricType: 'performance',
            },
            metrics: {
                ...context?.metrics,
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
                ...additionalContext?.tags,
                monitoringType: 'performance',
            },
            metrics: {
                ...this.context.metrics,
                ...additionalContext?.metrics,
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
                ...additionalContext?.tags,
                monitoringType: 'performance',
                errorType: error.name,
            },
            metrics: {
                ...this.context.metrics,
                ...additionalContext?.metrics,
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
        const requestId = context.awsRequestId;
        const correlationId = EnhancedLogger.generateCorrelationId();
        const traceId = EnhancedLogger.generateTraceId();
        const startTime = Date.now();
        // Extract request information
        const method = event.requestContext?.http?.method || event.httpMethod || 'UNKNOWN';
        const path = event.rawPath || event.requestContext?.http?.path || event.path || 'UNKNOWN';
        const userAgent = event.headers?.['user-agent'] || 'UNKNOWN';
        const ip = event.requestContext?.http?.sourceIp || event.requestContext?.identity?.sourceIp || 'UNKNOWN';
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
//# sourceMappingURL=index.js.map