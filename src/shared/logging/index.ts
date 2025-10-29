/**
 * Enhanced Centralized Logging System
 * 
 * Extends the existing logger with additional features for consistent log formats,
 * context tracking, and structured logging across all Lambda functions.
 */

export * from '../logger';
import { Logger, LogContext, createLogger, PerformanceMonitor, withLogging } from '../logger';
import { getConfig } from '../config';

export interface EnhancedLogContext extends LogContext {
  service?: string;
  version?: string;
  environment?: string;
  correlationId?: string;
  sessionId?: string;
  traceId?: string;
  spanId?: string;
  parentSpanId?: string;
  tags?: Record<string, string>;
  metrics?: Record<string, number>;
}

export class EnhancedLogger extends Logger {
  private defaultContext: EnhancedLogContext;
  private config = getConfig();

  constructor(service: string, defaultContext: EnhancedLogContext = {}) {
    super(service, defaultContext.environment || process.env.NODE_ENV);
    
    this.defaultContext = {
      service,
      version: process.env.SERVICE_VERSION || '1.0.0',
      environment: this.config.nodeEnv,
      ...defaultContext,
    };
  }

  private mergeContext(context?: EnhancedLogContext): EnhancedLogContext {
    return {
      ...this.defaultContext,
      ...context,
    };
  }

  // Override parent methods to use enhanced context
  debug(message: string, context?: EnhancedLogContext): void {
    super.debug(message, this.mergeContext(context));
  }

  info(message: string, context?: EnhancedLogContext): void {
    super.info(message, this.mergeContext(context));
  }

  warn(message: string, context?: EnhancedLogContext, error?: Error): void {
    super.warn(message, this.mergeContext(context), error);
  }

  error(message: string, context?: EnhancedLogContext, error?: Error): void {
    super.error(message, this.mergeContext(context), error);
  }

  // Enhanced logging methods
  logApiRequest(
    method: string,
    path: string,
    context?: EnhancedLogContext
  ): void {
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

  logApiResponse(
    method: string,
    path: string,
    statusCode: number,
    duration: number,
    context?: EnhancedLogContext
  ): void {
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
    } else if (logLevel === 'warn') {
      this.warn(message, enhancedContext);
    } else {
      this.info(message, enhancedContext);
    }
  }

  logDatabaseQuery(
    operation: string,
    table: string,
    success: boolean,
    duration: number,
    context?: EnhancedLogContext
  ): void {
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
    } else {
      this.error(message, enhancedContext);
    }
  }

  logBusinessEvent(
    event: string,
    success: boolean,
    details?: any,
    context?: EnhancedLogContext
  ): void {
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
    } else {
      this.error(message, enhancedContext);
    }
  }

  logSecurityEvent(
    event: string,
    severity: 'low' | 'medium' | 'high' | 'critical',
    details?: any,
    context?: EnhancedLogContext
  ): void {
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
    } else if (severity === 'medium') {
      this.warn(message, enhancedContext);
    } else {
      this.info(message, enhancedContext);
    }
  }

  logPerformanceMetric(
    metric: string,
    value: number,
    unit: string,
    context?: EnhancedLogContext
  ): void {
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
  createChildLogger(additionalContext: EnhancedLogContext): EnhancedLogger {
    return new EnhancedLogger(
      this.defaultContext.service || 'unknown',
      {
        ...this.defaultContext,
        ...additionalContext,
      }
    );
  }

  // Create a correlation ID for request tracking
  static generateCorrelationId(): string {
    return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }

  // Create a trace ID for distributed tracing
  static generateTraceId(): string {
    return `trace-${Date.now()}-${Math.random().toString(36).substr(2, 16)}`;
  }
}

// Enhanced Performance Monitor with structured logging
export class EnhancedPerformanceMonitor {
  private enhancedLogger: EnhancedLogger;
  private startTime: number;
  private operation: string;
  private context: EnhancedLogContext;

  constructor(logger: EnhancedLogger, operation: string, context: EnhancedLogContext = {}) {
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

  end(success: boolean = true, additionalContext?: EnhancedLogContext): number {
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
    } else {
      this.enhancedLogger.error(message, logContext);
    }

    return duration;
  }

  endWithError(error: Error, additionalContext?: EnhancedLogContext): number {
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

// Factory functions
export const createEnhancedLogger = (
  service: string,
  defaultContext?: EnhancedLogContext
): EnhancedLogger => {
  return new EnhancedLogger(service, defaultContext);
};

export const createEnhancedPerformanceMonitor = (
  logger: EnhancedLogger,
  operation: string,
  context?: EnhancedLogContext
): EnhancedPerformanceMonitor => {
  return new EnhancedPerformanceMonitor(logger, operation, context);
};

// Enhanced middleware for Lambda request/response logging
export const withEnhancedLogging = (
  handler: Function,
  logger: EnhancedLogger,
  serviceName?: string
) => {
  return async (event: any, context: any) => {
    const requestId = context.awsRequestId;
    const correlationId = EnhancedLogger.generateCorrelationId();
    const traceId = EnhancedLogger.generateTraceId();
    const startTime = Date.now();
    
    // Extract request information
    const method = event.requestContext?.http?.method || event.httpMethod || 'UNKNOWN';
    const path = event.rawPath || event.requestContext?.http?.path || event.path || 'UNKNOWN';
    const userAgent = event.headers?.['user-agent'] || 'UNKNOWN';
    const ip = event.requestContext?.http?.sourceIp || event.requestContext?.identity?.sourceIp || 'UNKNOWN';

    const logContext: EnhancedLogContext = {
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
    } catch (error) {
      const duration = Date.now() - startTime;
      requestLogger.error('Unhandled error in Lambda handler', {
        ...logContext,
        duration,
        operation: 'lambda_handler_error',
      }, error as Error);

      // Re-throw the error to maintain original behavior
      throw error;
    }
  };
};

// Structured logging for CloudWatch Insights
export const createStructuredLogger = (service: string): EnhancedLogger => {
  const config = getConfig();
  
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