/**
 * Monitoring and Logging Automation System
 * Provides real-time monitoring, log aggregation, and performance tracking
 */
import { EventEmitter } from 'events';
interface MonitoringConfig {
    enabled: boolean;
    interval: number;
    alertThresholds: {
        responseTime: number;
        errorRate: number;
        memoryUsage: number;
        cpuUsage: number;
    };
    logRetention: {
        days: number;
        maxSizeMB: number;
    };
    notifications: {
        console: boolean;
        file: boolean;
        webhook?: string;
    };
}
interface ServiceMetrics {
    name: string;
    timestamp: Date;
    status: 'healthy' | 'unhealthy' | 'degraded';
    responseTime: number;
    errorCount: number;
    requestCount: number;
    memoryUsage?: number;
    cpuUsage?: number;
    customMetrics?: Record<string, number>;
}
interface Alert {
    id: string;
    timestamp: Date;
    severity: 'low' | 'medium' | 'high' | 'critical';
    service: string;
    metric: string;
    value: number;
    threshold: number;
    message: string;
    resolved: boolean;
}
interface LogEntry {
    timestamp: Date;
    level: 'debug' | 'info' | 'warn' | 'error';
    service: string;
    message: string;
    metadata?: any;
    correlationId?: string;
}
export declare class MonitoringSystem extends EventEmitter {
    private config;
    private appConfig;
    private metrics;
    private alerts;
    private logBuffer;
    private monitoringInterval?;
    private logRotationInterval?;
    private isRunning;
    private metricsDir;
    private logsDir;
    constructor(config?: Partial<MonitoringConfig>);
    /**
     * Start the monitoring system
     */
    start(): void;
    /**
     * Stop the monitoring system
     */
    stop(): void;
    /**
     * Collect metrics from all services
     */
    private collectMetrics;
    /**
     * Collect metrics for a specific service
     */
    private collectServiceMetrics;
    /**
     * Check for alert conditions
     */
    private checkAlerts;
    /**
     * Process and handle alerts
     */
    private processAlert;
    /**
     * Send alert notifications
     */
    private sendAlert;
    /**
     * Add log entry to the system
     */
    addLogEntry(entry: LogEntry): void;
    /**
     * Write log entry to file
     */
    private writeLogToFile;
    /**
     * Get current metrics for a service
     */
    getServiceMetrics(serviceName: string, limit?: number): ServiceMetrics[];
    /**
     * Get all current alerts
     */
    getAlerts(resolved?: boolean): Alert[];
    /**
     * Get recent log entries
     */
    getRecentLogs(service?: string, level?: string, limit?: number): LogEntry[];
    /**
     * Resolve an alert
     */
    resolveAlert(alertId: string): boolean;
    /**
     * Get monitoring statistics
     */
    getStats(): any;
    /**
     * Save metrics to disk
     */
    private saveMetrics;
    /**
     * Clean old metrics files
     */
    private cleanOldMetrics;
    /**
     * Setup log rotation
     */
    private setupLogRotation;
    /**
     * Rotate logs if needed
     */
    private rotateLogsIfNeeded;
    /**
     * Clean old log files
     */
    private cleanOldLogs;
    /**
     * Ensure required directories exist
     */
    private ensureDirectories;
}
export { MonitoringSystem, MonitoringConfig, ServiceMetrics, Alert, LogEntry };
