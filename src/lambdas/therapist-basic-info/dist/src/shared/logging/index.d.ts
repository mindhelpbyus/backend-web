/**
 * Enhanced Centralized Logging System
 *
 * Extends the existing logger with additional features for consistent log formats,
 * context tracking, and structured logging across all Lambda functions.
 */
export * from '../logger';
import { Logger, LogContext } from '../logger';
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
export declare class EnhancedLogger extends Logger {
    private defaultContext;
    private config;
    constructor(service: string, defaultContext?: EnhancedLogContext);
    private mergeContext;
    debug(message: string, context?: EnhancedLogContext): void;
    info(message: string, context?: EnhancedLogContext): void;
    warn(message: string, context?: EnhancedLogContext, error?: Error): void;
    error(message: string, context?: EnhancedLogContext, error?: Error): void;
    logApiRequest(method: string, path: string, context?: EnhancedLogContext): void;
    logApiResponse(method: string, path: string, statusCode: number, duration: number, context?: EnhancedLogContext): void;
    logDatabaseQuery(operation: string, table: string, success: boolean, duration: number, context?: EnhancedLogContext): void;
    logBusinessEvent(event: string, success: boolean, details?: any, context?: EnhancedLogContext): void;
    logSecurityEvent(event: string, severity: 'low' | 'medium' | 'high' | 'critical', details?: any, context?: EnhancedLogContext): void;
    logPerformanceMetric(metric: string, value: number, unit: string, context?: EnhancedLogContext): void;
    createChildLogger(additionalContext: EnhancedLogContext): EnhancedLogger;
    static generateCorrelationId(): string;
    static generateTraceId(): string;
}
export declare class EnhancedPerformanceMonitor {
    private enhancedLogger;
    private startTime;
    private operation;
    private context;
    constructor(logger: EnhancedLogger, operation: string, context?: EnhancedLogContext);
    end(success?: boolean, additionalContext?: EnhancedLogContext): number;
    endWithError(error: Error, additionalContext?: EnhancedLogContext): number;
}
export declare const createEnhancedLogger: (service: string, defaultContext?: EnhancedLogContext) => EnhancedLogger;
export declare const createEnhancedPerformanceMonitor: (logger: EnhancedLogger, operation: string, context?: EnhancedLogContext) => EnhancedPerformanceMonitor;
export declare const withEnhancedLogging: (handler: Function, logger: EnhancedLogger, serviceName?: string) => (event: any, context: any) => Promise<any>;
export declare const createStructuredLogger: (service: string) => EnhancedLogger;
//# sourceMappingURL=index.d.ts.map