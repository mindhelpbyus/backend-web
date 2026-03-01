"use strict";
/**
 * Monitoring and Logging Automation System
 * Provides real-time monitoring, log aggregation, and performance tracking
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
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.MonitoringSystem = void 0;
const events_1 = require("events");
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const axios_1 = __importDefault(require("axios"));
const config_manager_1 = require("./config-manager");
const logger_1 = require("../../shared/logger");
const logger = (0, logger_1.createLogger)('monitoring-system');
class MonitoringSystem extends events_1.EventEmitter {
    constructor(config) {
        super();
        this.appConfig = config_manager_1.configManager.loadConfig();
        this.metrics = new Map();
        this.alerts = [];
        this.logBuffer = [];
        this.isRunning = false;
        this.config = {
            enabled: true,
            interval: 30000, // 30 seconds
            alertThresholds: {
                responseTime: 5000, // 5 seconds
                errorRate: 0.1, // 10%
                memoryUsage: 0.9, // 90%
                cpuUsage: 0.8 // 80%
            },
            logRetention: {
                days: 7,
                maxSizeMB: 100
            },
            notifications: {
                console: true,
                file: true
            },
            ...config
        };
        this.metricsDir = path.join(__dirname, '../../metrics');
        this.logsDir = path.join(__dirname, '../../logs');
        this.ensureDirectories();
        this.setupLogRotation();
    }
    /**
     * Start the monitoring system
     */
    start() {
        if (this.isRunning) {
            logger.warn('Monitoring system is already running');
            return;
        }
        if (!this.config.enabled) {
            logger.info('Monitoring system is disabled');
            return;
        }
        logger.info('Starting monitoring system', {
            interval: this.config.interval,
            alertThresholds: this.config.alertThresholds
        });
        this.isRunning = true;
        // Start periodic monitoring
        this.monitoringInterval = setInterval(() => {
            this.collectMetrics().catch(error => {
                logger.error('Error collecting metrics', {}, error);
            });
        }, this.config.interval);
        // Start log rotation
        this.logRotationInterval = setInterval(() => {
            this.rotateLogsIfNeeded().catch(error => {
                logger.error('Error rotating logs', {}, error);
            });
        }, 60000 * 60); // Every hour
        console.log('📊 Monitoring system started');
        this.emit('started');
    }
    /**
     * Stop the monitoring system
     */
    stop() {
        if (!this.isRunning) {
            return;
        }
        logger.info('Stopping monitoring system');
        this.isRunning = false;
        if (this.monitoringInterval) {
            clearInterval(this.monitoringInterval);
            this.monitoringInterval = undefined;
        }
        if (this.logRotationInterval) {
            clearInterval(this.logRotationInterval);
            this.logRotationInterval = undefined;
        }
        // Save final metrics
        this.saveMetrics().catch(error => {
            logger.error('Error saving final metrics', {}, error);
        });
        console.log('📊 Monitoring system stopped');
        this.emit('stopped');
    }
    /**
     * Collect metrics from all services
     */
    async collectMetrics() {
        const services = [
            {
                name: 'dynamodb-local',
                url: `http://localhost:${this.appConfig.server.dynamodbPort}/`,
                healthCheck: true
            },
            {
                name: 'api-proxy',
                url: `http://localhost:${this.appConfig.server.proxyPort}/health`,
                healthCheck: true
            },
            {
                name: 'sam-local',
                url: `http://localhost:${this.appConfig.server.samPort}/ping`,
                healthCheck: true
            },
            {
                name: 'api-explorer',
                url: `http://localhost:${this.appConfig.server.apiExplorerPort}/`,
                healthCheck: false
            }
        ];
        const timestamp = new Date();
        for (const service of services) {
            try {
                const metrics = await this.collectServiceMetrics(service.name, service.url, service.healthCheck);
                // Store metrics
                if (!this.metrics.has(service.name)) {
                    this.metrics.set(service.name, []);
                }
                const serviceMetrics = this.metrics.get(service.name);
                serviceMetrics.push(metrics);
                // Keep only last 1000 metrics per service
                if (serviceMetrics.length > 1000) {
                    serviceMetrics.splice(0, serviceMetrics.length - 1000);
                }
                // Check for alerts
                this.checkAlerts(metrics);
                this.emit('metrics', metrics);
            }
            catch (error) {
                logger.error(`Failed to collect metrics for ${service.name}`, {}, error);
                // Create error metric
                const errorMetrics = {
                    name: service.name,
                    timestamp,
                    status: 'unhealthy',
                    responseTime: 0,
                    errorCount: 1,
                    requestCount: 1
                };
                if (!this.metrics.has(service.name)) {
                    this.metrics.set(service.name, []);
                }
                this.metrics.get(service.name).push(errorMetrics);
                this.emit('metrics', errorMetrics);
            }
        }
        // Save metrics periodically
        if (timestamp.getMinutes() % 5 === 0) { // Every 5 minutes
            await this.saveMetrics();
        }
    }
    /**
     * Collect metrics for a specific service
     */
    async collectServiceMetrics(serviceName, url, healthCheck) {
        const startTime = Date.now();
        try {
            const response = await axios_1.default.get(url, {
                timeout: 10000,
                validateStatus: () => true // Accept any status code
            });
            const responseTime = Date.now() - startTime;
            const isHealthy = response.status >= 200 && response.status < 400;
            let status = 'healthy';
            if (!isHealthy) {
                status = 'unhealthy';
            }
            else if (responseTime > this.config.alertThresholds.responseTime / 2) {
                status = 'degraded';
            }
            const metrics = {
                name: serviceName,
                timestamp: new Date(),
                status,
                responseTime,
                errorCount: isHealthy ? 0 : 1,
                requestCount: 1
            };
            // Add custom metrics for specific services
            if (serviceName === 'api-proxy' && healthCheck && response.data) {
                const healthData = response.data;
                if (healthData.services) {
                    metrics.customMetrics = {
                        servicesHealthy: Object.values(healthData.services).filter(s => s === 'healthy').length,
                        servicesTotal: Object.keys(healthData.services).length
                    };
                }
            }
            return metrics;
        }
        catch (error) {
            const responseTime = Date.now() - startTime;
            return {
                name: serviceName,
                timestamp: new Date(),
                status: 'unhealthy',
                responseTime,
                errorCount: 1,
                requestCount: 1
            };
        }
    }
    /**
     * Check for alert conditions
     */
    checkAlerts(metrics) {
        const alerts = [];
        // Response time alert
        if (metrics.responseTime > this.config.alertThresholds.responseTime) {
            alerts.push({
                id: `${metrics.name}-response-time-${Date.now()}`,
                timestamp: new Date(),
                severity: metrics.responseTime > this.config.alertThresholds.responseTime * 2 ? 'high' : 'medium',
                service: metrics.name,
                metric: 'responseTime',
                value: metrics.responseTime,
                threshold: this.config.alertThresholds.responseTime,
                message: `High response time: ${metrics.responseTime}ms (threshold: ${this.config.alertThresholds.responseTime}ms)`,
                resolved: false
            });
        }
        // Service unhealthy alert
        if (metrics.status === 'unhealthy') {
            alerts.push({
                id: `${metrics.name}-unhealthy-${Date.now()}`,
                timestamp: new Date(),
                severity: 'high',
                service: metrics.name,
                metric: 'status',
                value: 0,
                threshold: 1,
                message: `Service is unhealthy`,
                resolved: false
            });
        }
        // Error rate alert (if we have historical data)
        const serviceMetrics = this.metrics.get(metrics.name);
        if (serviceMetrics && serviceMetrics.length >= 10) {
            const recentMetrics = serviceMetrics.slice(-10);
            const errorRate = recentMetrics.reduce((sum, m) => sum + m.errorCount, 0) /
                recentMetrics.reduce((sum, m) => sum + m.requestCount, 0);
            if (errorRate > this.config.alertThresholds.errorRate) {
                alerts.push({
                    id: `${metrics.name}-error-rate-${Date.now()}`,
                    timestamp: new Date(),
                    severity: errorRate > this.config.alertThresholds.errorRate * 2 ? 'critical' : 'high',
                    service: metrics.name,
                    metric: 'errorRate',
                    value: errorRate,
                    threshold: this.config.alertThresholds.errorRate,
                    message: `High error rate: ${(errorRate * 100).toFixed(1)}% (threshold: ${(this.config.alertThresholds.errorRate * 100).toFixed(1)}%)`,
                    resolved: false
                });
            }
        }
        // Process alerts
        for (const alert of alerts) {
            this.processAlert(alert);
        }
    }
    /**
     * Process and handle alerts
     */
    processAlert(alert) {
        // Check if similar alert already exists and is not resolved
        const existingAlert = this.alerts.find(a => a.service === alert.service &&
            a.metric === alert.metric &&
            !a.resolved &&
            (Date.now() - a.timestamp.getTime()) < 300000 // Within 5 minutes
        );
        if (existingAlert) {
            return; // Don't duplicate alerts
        }
        this.alerts.push(alert);
        // Keep only last 1000 alerts
        if (this.alerts.length > 1000) {
            this.alerts.splice(0, this.alerts.length - 1000);
        }
        // Send notifications
        this.sendAlert(alert);
        this.emit('alert', alert);
    }
    /**
     * Send alert notifications
     */
    sendAlert(alert) {
        const severityIcon = {
            low: '🟡',
            medium: '🟠',
            high: '🔴',
            critical: '🚨'
        };
        const message = `${severityIcon[alert.severity]} ALERT: ${alert.service} - ${alert.message}`;
        // Console notification
        if (this.config.notifications.console) {
            console.log(`\n${message}`);
            console.log(`   Time: ${alert.timestamp.toISOString()}`);
            console.log(`   Severity: ${alert.severity.toUpperCase()}`);
            console.log('');
        }
        // File notification
        if (this.config.notifications.file) {
            const alertLogPath = path.join(this.logsDir, 'alerts.log');
            const logEntry = `${alert.timestamp.toISOString()} [${alert.severity.toUpperCase()}] ${alert.service}: ${alert.message}\n`;
            fs.appendFileSync(alertLogPath, logEntry);
        }
        // Webhook notification
        if (this.config.notifications.webhook) {
            axios_1.default.post(this.config.notifications.webhook, {
                alert,
                message
            }).catch(error => {
                logger.error('Failed to send webhook alert', {}, error);
            });
        }
        logger.warn('Alert triggered', {
            alertId: alert.id,
            service: alert.service,
            metric: alert.metric,
            severity: alert.severity,
            value: alert.value,
            threshold: alert.threshold
        });
    }
    /**
     * Add log entry to the system
     */
    addLogEntry(entry) {
        this.logBuffer.push(entry);
        // Keep buffer size manageable
        if (this.logBuffer.length > 10000) {
            this.logBuffer.splice(0, this.logBuffer.length - 10000);
        }
        // Write to file immediately for important logs
        if (entry.level === 'error' || entry.level === 'warn') {
            this.writeLogToFile(entry);
        }
        this.emit('log', entry);
    }
    /**
     * Write log entry to file
     */
    writeLogToFile(entry) {
        try {
            const logFile = path.join(this.logsDir, `${entry.service}.log`);
            const logLine = `${entry.timestamp.toISOString()} [${entry.level.toUpperCase()}] ${entry.message}`;
            const metadata = entry.metadata ? ` ${JSON.stringify(entry.metadata)}` : '';
            const correlationId = entry.correlationId ? ` [${entry.correlationId}]` : '';
            fs.appendFileSync(logFile, `${logLine}${metadata}${correlationId}\n`);
        }
        catch (error) {
            logger.error('Failed to write log to file', {}, error);
        }
    }
    /**
     * Get current metrics for a service
     */
    getServiceMetrics(serviceName, limit = 100) {
        const metrics = this.metrics.get(serviceName);
        if (!metrics) {
            return [];
        }
        return metrics.slice(-limit);
    }
    /**
     * Get all current alerts
     */
    getAlerts(resolved = false) {
        return this.alerts.filter(alert => alert.resolved === resolved);
    }
    /**
     * Get recent log entries
     */
    getRecentLogs(service, level, limit = 100) {
        let logs = this.logBuffer;
        if (service) {
            logs = logs.filter(log => log.service === service);
        }
        if (level) {
            logs = logs.filter(log => log.level === level);
        }
        return logs.slice(-limit);
    }
    /**
     * Resolve an alert
     */
    resolveAlert(alertId) {
        const alert = this.alerts.find(a => a.id === alertId);
        if (alert) {
            alert.resolved = true;
            this.emit('alertResolved', alert);
            return true;
        }
        return false;
    }
    /**
     * Get monitoring statistics
     */
    getStats() {
        var _a;
        const stats = {
            isRunning: this.isRunning,
            uptime: this.isRunning ? Date.now() - ((_a = this.monitoringInterval) === null || _a === void 0 ? void 0 : _a._idleStart) : 0,
            services: Array.from(this.metrics.keys()),
            totalMetrics: Array.from(this.metrics.values()).reduce((sum, metrics) => sum + metrics.length, 0),
            totalAlerts: this.alerts.length,
            unresolvedAlerts: this.alerts.filter(a => !a.resolved).length,
            logBufferSize: this.logBuffer.length
        };
        return stats;
    }
    /**
     * Save metrics to disk
     */
    async saveMetrics() {
        try {
            const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
            const metricsFile = path.join(this.metricsDir, `metrics-${timestamp}.json`);
            const metricsData = {
                timestamp: new Date(),
                services: Object.fromEntries(this.metrics)
            };
            fs.writeFileSync(metricsFile, JSON.stringify(metricsData, null, 2));
            // Clean old metrics files (keep last 24 hours)
            this.cleanOldMetrics();
        }
        catch (error) {
            logger.error('Failed to save metrics', {}, error);
        }
    }
    /**
     * Clean old metrics files
     */
    cleanOldMetrics() {
        try {
            const files = fs.readdirSync(this.metricsDir);
            const cutoffTime = Date.now() - (24 * 60 * 60 * 1000); // 24 hours ago
            for (const file of files) {
                if (file.startsWith('metrics-') && file.endsWith('.json')) {
                    const filePath = path.join(this.metricsDir, file);
                    const stats = fs.statSync(filePath);
                    if (stats.mtime.getTime() < cutoffTime) {
                        fs.unlinkSync(filePath);
                    }
                }
            }
        }
        catch (error) {
            logger.error('Failed to clean old metrics', {}, error);
        }
    }
    /**
     * Setup log rotation
     */
    setupLogRotation() {
        // This will be called periodically to rotate logs
    }
    /**
     * Rotate logs if needed
     */
    async rotateLogsIfNeeded() {
        try {
            const logFiles = fs.readdirSync(this.logsDir).filter(file => file.endsWith('.log'));
            for (const logFile of logFiles) {
                const logPath = path.join(this.logsDir, logFile);
                const stats = fs.statSync(logPath);
                const sizeMB = stats.size / (1024 * 1024);
                if (sizeMB > this.config.logRetention.maxSizeMB) {
                    // Rotate the log
                    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
                    const rotatedPath = path.join(this.logsDir, `${logFile}.${timestamp}`);
                    fs.renameSync(logPath, rotatedPath);
                    fs.writeFileSync(logPath, ''); // Create new empty log file
                    logger.info(`Rotated log file: ${logFile}`, { sizeMB, rotatedPath });
                }
            }
            // Clean old rotated logs
            this.cleanOldLogs();
        }
        catch (error) {
            logger.error('Failed to rotate logs', {}, error);
        }
    }
    /**
     * Clean old log files
     */
    cleanOldLogs() {
        try {
            const files = fs.readdirSync(this.logsDir);
            const cutoffTime = Date.now() - (this.config.logRetention.days * 24 * 60 * 60 * 1000);
            for (const file of files) {
                if (file.includes('.log.')) { // Rotated log files
                    const filePath = path.join(this.logsDir, file);
                    const stats = fs.statSync(filePath);
                    if (stats.mtime.getTime() < cutoffTime) {
                        fs.unlinkSync(filePath);
                        logger.info(`Cleaned old log file: ${file}`);
                    }
                }
            }
        }
        catch (error) {
            logger.error('Failed to clean old logs', {}, error);
        }
    }
    /**
     * Ensure required directories exist
     */
    ensureDirectories() {
        const directories = [this.metricsDir, this.logsDir];
        for (const dir of directories) {
            if (!fs.existsSync(dir)) {
                fs.mkdirSync(dir, { recursive: true });
            }
        }
    }
}
exports.MonitoringSystem = MonitoringSystem;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoibW9uaXRvcmluZy1zeXN0ZW0uanMiLCJzb3VyY2VSb290IjoiIiwic291cmNlcyI6WyJtb25pdG9yaW5nLXN5c3RlbS50cyJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiO0FBQUE7OztHQUdHOzs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7QUFFSCxtQ0FBc0M7QUFDdEMsdUNBQXlCO0FBQ3pCLDJDQUE2QjtBQUM3QixrREFBMEI7QUFDMUIscURBQWlEO0FBQ2pELGdEQUFtRDtBQUVuRCxNQUFNLE1BQU0sR0FBRyxJQUFBLHFCQUFZLEVBQUMsbUJBQW1CLENBQUMsQ0FBQztBQXVEakQsTUFBYSxnQkFBaUIsU0FBUSxxQkFBWTtJQVloRCxZQUFZLE1BQWtDO1FBQzVDLEtBQUssRUFBRSxDQUFDO1FBWEYsY0FBUyxHQUFHLDhCQUFhLENBQUMsVUFBVSxFQUFFLENBQUM7UUFDdkMsWUFBTyxHQUFrQyxJQUFJLEdBQUcsRUFBRSxDQUFDO1FBQ25ELFdBQU0sR0FBWSxFQUFFLENBQUM7UUFDckIsY0FBUyxHQUFlLEVBQUUsQ0FBQztRQUczQixjQUFTLEdBQUcsS0FBSyxDQUFDO1FBT3hCLElBQUksQ0FBQyxNQUFNLEdBQUc7WUFDWixPQUFPLEVBQUUsSUFBSTtZQUNiLFFBQVEsRUFBRSxLQUFLLEVBQUUsYUFBYTtZQUM5QixlQUFlLEVBQUU7Z0JBQ2YsWUFBWSxFQUFFLElBQUksRUFBRSxZQUFZO2dCQUNoQyxTQUFTLEVBQUUsR0FBRyxFQUFFLE1BQU07Z0JBQ3RCLFdBQVcsRUFBRSxHQUFHLEVBQUUsTUFBTTtnQkFDeEIsUUFBUSxFQUFFLEdBQUcsQ0FBQyxNQUFNO2FBQ3JCO1lBQ0QsWUFBWSxFQUFFO2dCQUNaLElBQUksRUFBRSxDQUFDO2dCQUNQLFNBQVMsRUFBRSxHQUFHO2FBQ2Y7WUFDRCxhQUFhLEVBQUU7Z0JBQ2IsT0FBTyxFQUFFLElBQUk7Z0JBQ2IsSUFBSSxFQUFFLElBQUk7YUFDWDtZQUNELEdBQUcsTUFBTTtTQUNWLENBQUM7UUFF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Z0JBQ3hCLEVBQUUsQ0FBQyxTQUFTLENBQUMsR0FBRyxFQUFFLEVBQUUsU0FBUyxFQUFFLElBQUksRUFBRSxDQUFDLENBQUM7WUFDekMsQ0FBQztRQUNILENBQUM7SUFDSCxDQUFDO0NBQ0Y7QUF4bUJELDRDQXdtQkMiLCJzb3VyY2VzQ29udGVudCI6WyIvKipcbiAqIE1vbml0b3JpbmcgYW5kIExvZ2dpbmcgQXV0b21hdGlvbiBTeXN0ZW1cbiAqIFByb3ZpZGVzIHJlYWwtdGltZSBtb25pdG9yaW5nLCBsb2cgYWdncmVnYXRpb24sIGFuZCBwZXJmb3JtYW5jZSB0cmFja2luZ1xuICovXG5cbmltcG9ydCB7IEV2ZW50RW1pdHRlciB9IGZyb20gJ2V2ZW50cyc7XG5pbXBvcnQgKiBhcyBmcyBmcm9tICdmcyc7XG5pbXBvcnQgKiBhcyBwYXRoIGZyb20gJ3BhdGgnO1xuaW1wb3J0IGF4aW9zIGZyb20gJ2F4aW9zJztcbmltcG9ydCB7IGNvbmZpZ01hbmFnZXIgfSBmcm9tICcuL2NvbmZpZy1tYW5hZ2VyJztcbmltcG9ydCB7IGNyZWF0ZUxvZ2dlciB9IGZyb20gJy4uLy4uL3NoYXJlZC9sb2dnZXInO1xuXG5jb25zdCBsb2dnZXIgPSBjcmVhdGVMb2dnZXIoJ21vbml0b3Jpbmctc3lzdGVtJyk7XG5cbmludGVyZmFjZSBNb25pdG9yaW5nQ29uZmlnIHtcbiAgZW5hYmxlZDogYm9vbGVhbjtcbiAgaW50ZXJ2YWw6IG51bWJlcjtcbiAgYWxlcnRUaHJlc2hvbGRzOiB7XG4gICAgcmVzcG9uc2VUaW1lOiBudW1iZXI7XG4gICAgZXJyb3JSYXRlOiBudW1iZXI7XG4gICAgbWVtb3J5VXNhZ2U6IG51bWJlcjtcbiAgICBjcHVVc2FnZTogbnVtYmVyO1xuICB9O1xuICBsb2dSZXRlbnRpb246IHtcbiAgICBkYXlzOiBudW1iZXI7XG4gICAgbWF4U2l6ZU1COiBudW1iZXI7XG4gIH07XG4gIG5vdGlmaWNhdGlvbnM6IHtcbiAgICBjb25zb2xlOiBib29sZWFuO1xuICAgIGZpbGU6IGJvb2xlYW47XG4gICAgd2ViaG9vaz86IHN0cmluZztcbiAgfTtcbn1cblxuaW50ZXJmYWNlIFNlcnZpY2VNZXRyaWNzIHtcbiAgbmFtZTogc3RyaW5nO1xuICB0aW1lc3RhbXA6IERhdGU7XG4gIHN0YXR1czogJ2hlYWx0aHknIHwgJ3VuaGVhbHRoeScgfCAnZGVncmFkZWQnO1xuICByZXNwb25zZVRpbWU6IG51bWJlcjtcbiAgZXJyb3JDb3VudDogbnVtYmVyO1xuICByZXF1ZXN0Q291bnQ6IG51bWJlcjtcbiAgbWVtb3J5VXNhZ2U/OiBudW1iZXI7XG4gIGNwdVVzYWdlPzogbnVtYmVyO1xuICBjdXN0b21NZXRyaWNzPzogUmVjb3JkPHN0cmluZywgbnVtYmVyPjtcbn1cblxuaW50ZXJmYWNlIEFsZXJ0IHtcbiAgaWQ6IHN0cmluZztcbiAgdGltZXN0YW1wOiBEYXRlO1xuICBzZXZlcml0eTogJ2xvdycgfCAnbWVkaXVtJyB8ICdoaWdoJyB8ICdjcml0aWNhbCc7XG4gIHNlcnZpY2U6IHN0cmluZztcbiAgbWV0cmljOiBzdHJpbmc7XG4gIHZhbHVlOiBudW1iZXI7XG4gIHRocmVzaG9sZDogbnVtYmVyO1xuICBtZXNzYWdlOiBzdHJpbmc7XG4gIHJlc29sdmVkOiBib29sZWFuO1xufVxuXG5pbnRlcmZhY2UgTG9nRW50cnkge1xuICB0aW1lc3RhbXA6IERhdGU7XG4gIGxldmVsOiAnZGVidWcnIHwgJ2luZm8nIHwgJ3dhcm4nIHwgJ2Vycm9yJztcbiAgc2VydmljZTogc3RyaW5nO1xuICBtZXNzYWdlOiBzdHJpbmc7XG4gIG1ldGFkYXRhPzogYW55O1xuICBjb3JyZWxhdGlvbklkPzogc3RyaW5nO1xufVxuXG5leHBvcnQgY2xhc3MgTW9uaXRvcmluZ1N5c3RlbSBleHRlbmRzIEV2ZW50RW1pdHRlciB7XG4gIHByaXZhdGUgY29uZmlnOiBNb25pdG9yaW5nQ29uZmlnO1xuICBwcml2YXRlIGFwcENvbmZpZyA9IGNvbmZpZ01hbmFnZXIubG9hZENvbmZpZygpO1xuICBwcml2YXRlIG1ldHJpY3M6IE1hcDxzdHJpbmcsIFNlcnZpY2VNZXRyaWNzW10+ID0gbmV3IE1hcCgpO1xuICBwcml2YXRlIGFsZXJ0czogQWxlcnRbXSA9IFtdO1xuICBwcml2YXRlIGxvZ0J1ZmZlcjogTG9nRW50cnlbXSA9IFtdO1xuICBwcml2YXRlIG1vbml0b3JpbmdJbnRlcnZhbD86IE5vZGVKUy5UaW1lb3V0O1xuICBwcml2YXRlIGxvZ1JvdGF0aW9uSW50ZXJ2YWw/OiBOb2RlSlMuVGltZW91dDtcbiAgcHJpdmF0ZSBpc1J1bm5pbmcgPSBmYWxzZTtcbiAgcHJpdmF0ZSBtZXRyaWNzRGlyOiBzdHJpbmc7XG4gIHByaXZhdGUgbG9nc0Rpcjogc3RyaW5nO1xuXG4gIGNvbnN0cnVjdG9yKGNvbmZpZz86IFBhcnRpYWw8TW9uaXRvcmluZ0NvbmZpZz4pIHtcbiAgICBzdXBlcigpO1xuXG4gICAgdGhpcy5jb25maWcgPSB7XG4gICAgICBlbmFibGVkOiB0cnVlLFxuICAgICAgaW50ZXJ2YWw6IDMwMDAwLCAvLyAzMCBzZWNvbmRzXG4gICAgICBhbGVydFRocmVzaG9sZHM6IHtcbiAgICAgICAgcmVzcG9uc2VUaW1lOiA1MDAwLCAvLyA1IHNlY29uZHNcbiAgICAgICAgZXJyb3JSYXRlOiAwLjEsIC8vIDEwJVxuICAgICAgICBtZW1vcnlVc2FnZTogMC45LCAvLyA5MCVcbiAgICAgICAgY3B1VXNhZ2U6IDAuOCAvLyA4MCVcbiAgICAgIH0sXG4gICAgICBsb2dSZXRlbnRpb246IHtcbiAgICAgICAgZGF5czogNyxcbiAgICAgICAgbWF4U2l6ZU1COiAxMDBcbiAgICAgIH0sXG4gICAgICBub3RpZmljYXRpb25zOiB7XG4gICAgICAgIGNvbnNvbGU6IHRydWUsXG4gICAgICAgIGZpbGU6IHRydWVcbiAgICAgIH0sXG4gICAgICAuLi5jb25maWdcbiAgICB9O1xuXG4gICAgdGhpcy5tZXRyaWNzRGlyID0gcGF0aC5qb2luKF9fZGlybmFtZSwgJy4uLy4uL21ldHJpY3MnKTtcbiAgICB0aGlzLmxvZ3NEaXIgPSBwYXRoLmpvaW4oX19kaXJuYW1lLCAnLi4vLi4vbG9ncycpO1xuXG4gICAgdGhpcy5lbnN1cmVEaXJlY3RvcmllcygpO1xuICAgIHRoaXMuc2V0dXBMb2dSb3RhdGlvbigpO1xuICB9XG5cbiAgLyoqXG4gICAqIFN0YXJ0IHRoZSBtb25pdG9yaW5nIHN5c3RlbVxuICAgKi9cbiAgc3RhcnQoKTogdm9pZCB7XG4gICAgaWYgKHRoaXMuaXNSdW5uaW5nKSB7XG4gICAgICBsb2dnZXIud2FybignTW9uaXRvcmluZyBzeXN0ZW0gaXMgYWxyZWFkeSBydW5uaW5nJyk7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgaWYgKCF0aGlzLmNvbmZpZy5lbmFibGVkKSB7XG4gICAgICBsb2dnZXIuaW5mbygnTW9uaXRvcmluZyBzeXN0ZW0gaXMgZGlzYWJsZWQnKTtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBsb2dnZXIuaW5mbygnU3RhcnRpbmcgbW9uaXRvcmluZyBzeXN0ZW0nLCB7XG4gICAgICBpbnRlcnZhbDogdGhpcy5jb25maWcuaW50ZXJ2YWwsXG4gICAgICBhbGVydFRocmVzaG9sZHM6IHRoaXMuY29uZmlnLmFsZXJ0VGhyZXNob2xkc1xuICAgIH0pO1xuXG4gICAgdGhpcy5pc1J1bm5pbmcgPSB0cnVlO1xuXG4gICAgLy8gU3RhcnQgcGVyaW9kaWMgbW9uaXRvcmluZ1xuICAgIHRoaXMubW9uaXRvcmluZ0ludGVydmFsID0gc2V0SW50ZXJ2YWwoKCkgPT4ge1xuICAgICAgdGhpcy5jb2xsZWN0TWV0cmljcygpLmNhdGNoKGVycm9yID0+IHtcbiAgICAgICAgbG9nZ2VyLmVycm9yKCdFcnJvciBjb2xsZWN0aW5nIG1ldHJpY3MnLCB7fSwgZXJyb3IpO1xuICAgICAgfSk7XG4gICAgfSwgdGhpcy5jb25maWcuaW50ZXJ2YWwpO1xuXG4gICAgLy8gU3RhcnQgbG9nIHJvdGF0aW9uXG4gICAgdGhpcy5sb2dSb3RhdGlvbkludGVydmFsID0gc2V0SW50ZXJ2YWwoKCkgPT4ge1xuICAgICAgdGhpcy5yb3RhdGVMb2dzSWZOZWVkZWQoKS5jYXRjaChlcnJvciA9PiB7XG4gICAgICAgIGxvZ2dlci5lcnJvcignRXJyb3Igcm90YXRpbmcgbG9ncycsIHt9LCBlcnJvcik7XG4gICAgICB9KTtcbiAgICB9LCA2MDAwMCAqIDYwKTsgLy8gRXZlcnkgaG91clxuXG4gICAgY29uc29sZS5sb2coJ/Cfk4ogTW9uaXRvcmluZyBzeXN0ZW0gc3RhcnRlZCcpO1xuICAgIHRoaXMuZW1pdCgnc3RhcnRlZCcpO1xuICB9XG5cbiAgLyoqXG4gICAqIFN0b3AgdGhlIG1vbml0b3Jpbmcgc3lzdGVtXG4gICAqL1xuICBzdG9wKCk6IHZvaWQge1xuICAgIGlmICghdGhpcy5pc1J1bm5pbmcpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBsb2dnZXIuaW5mbygnU3RvcHBpbmcgbW9uaXRvcmluZyBzeXN0ZW0nKTtcblxuICAgIHRoaXMuaXNSdW5uaW5nID0gZmFsc2U7XG5cbiAgICBpZiAodGhpcy5tb25pdG9yaW5nSW50ZXJ2YWwpIHtcbiAgICAgIGNsZWFySW50ZXJ2YWwodGhpcy5tb25pdG9yaW5nSW50ZXJ2YWwpO1xuICAgICAgdGhpcy5tb25pdG9yaW5nSW50ZXJ2YWwgPSB1bmRlZmluZWQ7XG4gICAgfVxuXG4gICAgaWYgKHRoaXMubG9nUm90YXRpb25JbnRlcnZhbCkge1xuICAgICAgY2xlYXJJbnRlcnZhbCh0aGlzLmxvZ1JvdGF0aW9uSW50ZXJ2YWwpO1xuICAgICAgdGhpcy5sb2dSb3RhdGlvbkludGVydmFsID0gdW5kZWZpbmVkO1xuICAgIH1cblxuICAgIC8vIFNhdmUgZmluYWwgbWV0cmljc1xuICAgIHRoaXMuc2F2ZU1ldHJpY3MoKS5jYXRjaChlcnJvciA9PiB7XG4gICAgICBsb2dnZXIuZXJyb3IoJ0Vycm9yIHNhdmluZyBmaW5hbCBtZXRyaWNzJywge30sIGVycm9yKTtcbiAgICB9KTtcblxuICAgIGNvbnNvbGUubG9nKCfwn5OKIE1vbml0b3Jpbmcgc3lzdGVtIHN0b3BwZWQnKTtcbiAgICB0aGlzLmVtaXQoJ3N0b3BwZWQnKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDb2xsZWN0IG1ldHJpY3MgZnJvbSBhbGwgc2VydmljZXNcbiAgICovXG4gIHByaXZhdGUgYXN5bmMgY29sbGVjdE1ldHJpY3MoKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgY29uc3Qgc2VydmljZXMgPSBbXG4gICAgICB7XG4gICAgICAgIG5hbWU6ICdkeW5hbW9kYi1sb2NhbCcsXG4gICAgICAgIHVybDogYGh0dHA6Ly9sb2NhbGhvc3Q6JHt0aGlzLmFwcENvbmZpZy5zZXJ2ZXIuZHluYW1vZGJQb3J0fS9gLFxuICAgICAgICBoZWFsdGhDaGVjazogdHJ1ZVxuICAgICAgfSxcbiAgICAgIHtcbiAgICAgICAgbmFtZTogJ2FwaS1wcm94eScsXG4gICAgICAgIHVybDogYGh0dHA6Ly9sb2NhbGhvc3Q6JHt0aGlzLmFwcENvbmZpZy5zZXJ2ZXIucHJveHlQb3J0fS9oZWFsdGhgLFxuICAgICAgICBoZWFsdGhDaGVjazogdHJ1ZVxuICAgICAgfSxcbiAgICAgIHtcbiAgICAgICAgbmFtZTogJ3NhbS1sb2NhbCcsXG4gICAgICAgIHVybDogYGh0dHA6Ly9sb2NhbGhvc3Q6JHt0aGlzLmFwcENvbmZpZy5zZXJ2ZXIuc2FtUG9ydH0vcGluZ2AsXG4gICAgICAgIGhlYWx0aENoZWNrOiB0cnVlXG4gICAgICB9LFxuICAgICAge1xuICAgICAgICBuYW1lOiAnYXBpLWV4cGxvcmVyJyxcbiAgICAgICAgdXJsOiBgaHR0cDovL2xvY2FsaG9zdDoke3RoaXMuYXBwQ29uZmlnLnNlcnZlci5hcGlFeHBsb3JlclBvcnR9L2AsXG4gICAgICAgIGhlYWx0aENoZWNrOiBmYWxzZVxuICAgICAgfVxuICAgIF07XG5cbiAgICBjb25zdCB0aW1lc3RhbXAgPSBuZXcgRGF0ZSgpO1xuXG4gICAgZm9yIChjb25zdCBzZXJ2aWNlIG9mIHNlcnZpY2VzKSB7XG4gICAgICB0cnkge1xuICAgICAgICBjb25zdCBtZXRyaWNzID0gYXdhaXQgdGhpcy5jb2xsZWN0U2VydmljZU1ldHJpY3Moc2VydmljZS5uYW1lLCBzZXJ2aWNlLnVybCwgc2VydmljZS5oZWFsdGhDaGVjayk7XG4gICAgICAgIFxuICAgICAgICAvLyBTdG9yZSBtZXRyaWNzXG4gICAgICAgIGlmICghdGhpcy5tZXRyaWNzLmhhcyhzZXJ2aWNlLm5hbWUpKSB7XG4gICAgICAgICAgdGhpcy5tZXRyaWNzLnNldChzZXJ2aWNlLm5hbWUsIFtdKTtcbiAgICAgICAgfVxuICAgICAgICBcbiAgICAgICAgY29uc3Qgc2VydmljZU1ldHJpY3MgPSB0aGlzLm1ldHJpY3MuZ2V0KHNlcnZpY2UubmFtZSkhO1xuICAgICAgICBzZXJ2aWNlTWV0cmljcy5wdXNoKG1ldHJpY3MpO1xuXG4gICAgICAgIC8vIEtlZXAgb25seSBsYXN0IDEwMDAgbWV0cmljcyBwZXIgc2VydmljZVxuICAgICAgICBpZiAoc2VydmljZU1ldHJpY3MubGVuZ3RoID4gMTAwMCkge1xuICAgICAgICAgIHNlcnZpY2VNZXRyaWNzLnNwbGljZSgwLCBzZXJ2aWNlTWV0cmljcy5sZW5ndGggLSAxMDAwKTtcbiAgICAgICAgfVxuXG4gICAgICAgIC8vIENoZWNrIGZvciBhbGVydHNcbiAgICAgICAgdGhpcy5jaGVja0FsZXJ0cyhtZXRyaWNzKTtcblxuICAgICAgICB0aGlzLmVtaXQoJ21ldHJpY3MnLCBtZXRyaWNzKTtcblxuICAgICAgfSBjYXRjaCAoZXJyb3I6IGFueSkge1xuICAgICAgICBsb2dnZXIuZXJyb3IoYEZhaWxlZCB0byBjb2xsZWN0IG1ldHJpY3MgZm9yICR7c2VydmljZS5uYW1lfWAsIHt9LCBlcnJvcik7XG4gICAgICAgIFxuICAgICAgICAvLyBDcmVhdGUgZXJyb3IgbWV0cmljXG4gICAgICAgIGNvbnN0IGVycm9yTWV0cmljczogU2VydmljZU1ldHJpY3MgPSB7XG4gICAgICAgICAgbmFtZTogc2VydmljZS5uYW1lLFxuICAgICAgICAgIHRpbWVzdGFtcCxcbiAgICAgICAgICBzdGF0dXM6ICd1bmhlYWx0aHknLFxuICAgICAgICAgIHJlc3BvbnNlVGltZTogMCxcbiAgICAgICAgICBlcnJvckNvdW50OiAxLFxuICAgICAgICAgIHJlcXVlc3RDb3VudDogMVxuICAgICAgICB9O1xuXG4gICAgICAgIGlmICghdGhpcy5tZXRyaWNzLmhhcyhzZXJ2aWNlLm5hbWUpKSB7XG4gICAgICAgICAgdGhpcy5tZXRyaWNzLnNldChzZXJ2aWNlLm5hbWUsIFtdKTtcbiAgICAgICAgfVxuICAgICAgICB0aGlzLm1ldHJpY3MuZ2V0KHNlcnZpY2UubmFtZSkhLnB1c2goZXJyb3JNZXRyaWNzKTtcblxuICAgICAgICB0aGlzLmVtaXQoJ21ldHJpY3MnLCBlcnJvck1ldHJpY3MpO1xuICAgICAgfVxuICAgIH1cblxuICAgIC8vIFNhdmUgbWV0cmljcyBwZXJpb2RpY2FsbHlcbiAgICBpZiAodGltZXN0YW1wLmdldE1pbnV0ZXMoKSAlIDUgPT09IDApIHsgLy8gRXZlcnkgNSBtaW51dGVzXG4gICAgICBhd2FpdCB0aGlzLnNhdmVNZXRyaWNzKCk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIENvbGxlY3QgbWV0cmljcyBmb3IgYSBzcGVjaWZpYyBzZXJ2aWNlXG4gICAqL1xuICBwcml2YXRlIGFzeW5jIGNvbGxlY3RTZXJ2aWNlTWV0cmljcyhcbiAgICBzZXJ2aWNlTmFtZTogc3RyaW5nLCBcbiAgICB1cmw6IHN0cmluZywgXG4gICAgaGVhbHRoQ2hlY2s6IGJvb2xlYW5cbiAgKTogUHJvbWlzZTxTZXJ2aWNlTWV0cmljcz4ge1xuICAgIGNvbnN0IHN0YXJ0VGltZSA9IERhdGUubm93KCk7XG4gICAgXG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IHJlc3BvbnNlID0gYXdhaXQgYXhpb3MuZ2V0KHVybCwge1xuICAgICAgICB0aW1lb3V0OiAxMDAwMCxcbiAgICAgICAgdmFsaWRhdGVTdGF0dXM6ICgpID0+IHRydWUgLy8gQWNjZXB0IGFueSBzdGF0dXMgY29kZVxuICAgICAgfSk7XG5cbiAgICAgIGNvbnN0IHJlc3BvbnNlVGltZSA9IERhdGUubm93KCkgLSBzdGFydFRpbWU7XG4gICAgICBjb25zdCBpc0hlYWx0aHkgPSByZXNwb25zZS5zdGF0dXMgPj0gMjAwICYmIHJlc3BvbnNlLnN0YXR1cyA8IDQwMDtcbiAgICAgIFxuICAgICAgbGV0IHN0YXR1czogJ2hlYWx0aHknIHwgJ3VuaGVhbHRoeScgfCAnZGVncmFkZWQnID0gJ2hlYWx0aHknO1xuICAgICAgaWYgKCFpc0hlYWx0aHkpIHtcbiAgICAgICAgc3RhdHVzID0gJ3VuaGVhbHRoeSc7XG4gICAgICB9IGVsc2UgaWYgKHJlc3BvbnNlVGltZSA+IHRoaXMuY29uZmlnLmFsZXJ0VGhyZXNob2xkcy5yZXNwb25zZVRpbWUgLyAyKSB7XG4gICAgICAgIHN0YXR1cyA9ICdkZWdyYWRlZCc7XG4gICAgICB9XG5cbiAgICAgIGNvbnN0IG1ldHJpY3M6IFNlcnZpY2VNZXRyaWNzID0ge1xuICAgICAgICBuYW1lOiBzZXJ2aWNlTmFtZSxcbiAgICAgICAgdGltZXN0YW1wOiBuZXcgRGF0ZSgpLFxuICAgICAgICBzdGF0dXMsXG4gICAgICAgIHJlc3BvbnNlVGltZSxcbiAgICAgICAgZXJyb3JDb3VudDogaXNIZWFsdGh5ID8gMCA6IDEsXG4gICAgICAgIHJlcXVlc3RDb3VudDogMVxuICAgICAgfTtcblxuICAgICAgLy8gQWRkIGN1c3RvbSBtZXRyaWNzIGZvciBzcGVjaWZpYyBzZXJ2aWNlc1xuICAgICAgaWYgKHNlcnZpY2VOYW1lID09PSAnYXBpLXByb3h5JyAmJiBoZWFsdGhDaGVjayAmJiByZXNwb25zZS5kYXRhKSB7XG4gICAgICAgIGNvbnN0IGhlYWx0aERhdGEgPSByZXNwb25zZS5kYXRhO1xuICAgICAgICBpZiAoaGVhbHRoRGF0YS5zZXJ2aWNlcykge1xuICAgICAgICAgIG1ldHJpY3MuY3VzdG9tTWV0cmljcyA9IHtcbiAgICAgICAgICAgIHNlcnZpY2VzSGVhbHRoeTogT2JqZWN0LnZhbHVlcyhoZWFsdGhEYXRhLnNlcnZpY2VzKS5maWx0ZXIocyA9PiBzID09PSAnaGVhbHRoeScpLmxlbmd0aCxcbiAgICAgICAgICAgIHNlcnZpY2VzVG90YWw6IE9iamVjdC5rZXlzKGhlYWx0aERhdGEuc2VydmljZXMpLmxlbmd0aFxuICAgICAgICAgIH07XG4gICAgICAgIH1cbiAgICAgIH1cblxuICAgICAgcmV0dXJuIG1ldHJpY3M7XG5cbiAgICB9IGNhdGNoIChlcnJvcjogYW55KSB7XG4gICAgICBjb25zdCByZXNwb25zZVRpbWUgPSBEYXRlLm5vdygpIC0gc3RhcnRUaW1lO1xuICAgICAgXG4gICAgICByZXR1cm4ge1xuICAgICAgICBuYW1lOiBzZXJ2aWNlTmFtZSxcbiAgICAgICAgdGltZXN0YW1wOiBuZXcgRGF0ZSgpLFxuICAgICAgICBzdGF0dXM6ICd1bmhlYWx0aHknLFxuICAgICAgICByZXNwb25zZVRpbWUsXG4gICAgICAgIGVycm9yQ291bnQ6IDEsXG4gICAgICAgIHJlcXVlc3RDb3VudDogMVxuICAgICAgfTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogQ2hlY2sgZm9yIGFsZXJ0IGNvbmRpdGlvbnNcbiAgICovXG4gIHByaXZhdGUgY2hlY2tBbGVydHMobWV0cmljczogU2VydmljZU1ldHJpY3MpOiB2b2lkIHtcbiAgICBjb25zdCBhbGVydHM6IEFsZXJ0W10gPSBbXTtcblxuICAgIC8vIFJlc3BvbnNlIHRpbWUgYWxlcnRcbiAgICBpZiAobWV0cmljcy5yZXNwb25zZVRpbWUgPiB0aGlzLmNvbmZpZy5hbGVydFRocmVzaG9sZHMucmVzcG9uc2VUaW1lKSB7XG4gICAgICBhbGVydHMucHVzaCh7XG4gICAgICAgIGlkOiBgJHttZXRyaWNzLm5hbWV9LXJlc3BvbnNlLXRpbWUtJHtEYXRlLm5vdygpfWAsXG4gICAgICAgIHRpbWVzdGFtcDogbmV3IERhdGUoKSxcbiAgICAgICAgc2V2ZXJpdHk6IG1ldHJpY3MucmVzcG9uc2VUaW1lID4gdGhpcy5jb25maWcuYWxlcnRUaHJlc2hvbGRzLnJlc3BvbnNlVGltZSAqIDIgPyAnaGlnaCcgOiAnbWVkaXVtJyxcbiAgICAgICAgc2VydmljZTogbWV0cmljcy5uYW1lLFxuICAgICAgICBtZXRyaWM6ICdyZXNwb25zZVRpbWUnLFxuICAgICAgICB2YWx1ZTogbWV0cmljcy5yZXNwb25zZVRpbWUsXG4gICAgICAgIHRocmVzaG9sZDogdGhpcy5jb25maWcuYWxlcnRUaHJlc2hvbGRzLnJlc3BvbnNlVGltZSxcbiAgICAgICAgbWVzc2FnZTogYEhpZ2ggcmVzcG9uc2UgdGltZTogJHttZXRyaWNzLnJlc3BvbnNlVGltZX1tcyAodGhyZXNob2xkOiAke3RoaXMuY29uZmlnLmFsZXJ0VGhyZXNob2xkcy5yZXNwb25zZVRpbWV9bXMpYCxcbiAgICAgICAgcmVzb2x2ZWQ6IGZhbHNlXG4gICAgICB9KTtcbiAgICB9XG5cbiAgICAvLyBTZXJ2aWNlIHVuaGVhbHRoeSBhbGVydFxuICAgIGlmIChtZXRyaWNzLnN0YXR1cyA9PT0gJ3VuaGVhbHRoeScpIHtcbiAgICAgIGFsZXJ0cy5wdXNoKHtcbiAgICAgICAgaWQ6IGAke21ldHJpY3MubmFtZX0tdW5oZWFsdGh5LSR7RGF0ZS5ub3coKX1gLFxuICAgICAgICB0aW1lc3RhbXA6IG5ldyBEYXRlKCksXG4gICAgICAgIHNldmVyaXR5OiAnaGlnaCcsXG4gICAgICAgIHNlcnZpY2U6IG1ldHJpY3MubmFtZSxcbiAgICAgICAgbWV0cmljOiAnc3RhdHVzJyxcbiAgICAgICAgdmFsdWU6IDAsXG4gICAgICAgIHRocmVzaG9sZDogMSxcbiAgICAgICAgbWVzc2FnZTogYFNlcnZpY2UgaXMgdW5oZWFsdGh5YCxcbiAgICAgICAgcmVzb2x2ZWQ6IGZhbHNlXG4gICAgICB9KTtcbiAgICB9XG5cbiAgICAvLyBFcnJvciByYXRlIGFsZXJ0IChpZiB3ZSBoYXZlIGhpc3RvcmljYWwgZGF0YSlcbiAgICBjb25zdCBzZXJ2aWNlTWV0cmljcyA9IHRoaXMubWV0cmljcy5nZXQobWV0cmljcy5uYW1lKTtcbiAgICBpZiAoc2VydmljZU1ldHJpY3MgJiYgc2VydmljZU1ldHJpY3MubGVuZ3RoID49IDEwKSB7XG4gICAgICBjb25zdCByZWNlbnRNZXRyaWNzID0gc2VydmljZU1ldHJpY3Muc2xpY2UoLTEwKTtcbiAgICAgIGNvbnN0IGVycm9yUmF0ZSA9IHJlY2VudE1ldHJpY3MucmVkdWNlKChzdW0sIG0pID0+IHN1bSArIG0uZXJyb3JDb3VudCwgMCkgLyBcbiAgICAgICAgICAgICAgICAgICAgICAgcmVjZW50TWV0cmljcy5yZWR1Y2UoKHN1bSwgbSkgPT4gc3VtICsgbS5yZXF1ZXN0Q291bnQsIDApO1xuICAgICAgXG4gICAgICBpZiAoZXJyb3JSYXRlID4gdGhpcy5jb25maWcuYWxlcnRUaHJlc2hvbGRzLmVycm9yUmF0ZSkge1xuICAgICAgICBhbGVydHMucHVzaCh7XG4gICAgICAgICAgaWQ6IGAke21ldHJpY3MubmFtZX0tZXJyb3ItcmF0ZS0ke0RhdGUubm93KCl9YCxcbiAgICAgICAgICB0aW1lc3RhbXA6IG5ldyBEYXRlKCksXG4gICAgICAgICAgc2V2ZXJpdHk6IGVycm9yUmF0ZSA+IHRoaXMuY29uZmlnLmFsZXJ0VGhyZXNob2xkcy5lcnJvclJhdGUgKiAyID8gJ2NyaXRpY2FsJyA6ICdoaWdoJyxcbiAgICAgICAgICBzZXJ2aWNlOiBtZXRyaWNzLm5hbWUsXG4gICAgICAgICAgbWV0cmljOiAnZXJyb3JSYXRlJyxcbiAgICAgICAgICB2YWx1ZTogZXJyb3JSYXRlLFxuICAgICAgICAgIHRocmVzaG9sZDogdGhpcy5jb25maWcuYWxlcnRUaHJlc2hvbGRzLmVycm9yUmF0ZSxcbiAgICAgICAgICBtZXNzYWdlOiBgSGlnaCBlcnJvciByYXRlOiAkeyhlcnJvclJhdGUgKiAxMDApLnRvRml4ZWQoMSl9JSAodGhyZXNob2xkOiAkeyh0aGlzLmNvbmZpZy5hbGVydFRocmVzaG9sZHMuZXJyb3JSYXRlICogMTAwKS50b0ZpeGVkKDEpfSUpYCxcbiAgICAgICAgICByZXNvbHZlZDogZmFsc2VcbiAgICAgICAgfSk7XG4gICAgICB9XG4gICAgfVxuXG4gICAgLy8gUHJvY2VzcyBhbGVydHNcbiAgICBmb3IgKGNvbnN0IGFsZXJ0IG9mIGFsZXJ0cykge1xuICAgICAgdGhpcy5wcm9jZXNzQWxlcnQoYWxlcnQpO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBQcm9jZXNzIGFuZCBoYW5kbGUgYWxlcnRzXG4gICAqL1xuICBwcml2YXRlIHByb2Nlc3NBbGVydChhbGVydDogQWxlcnQpOiB2b2lkIHtcbiAgICAvLyBDaGVjayBpZiBzaW1pbGFyIGFsZXJ0IGFscmVhZHkgZXhpc3RzIGFuZCBpcyBub3QgcmVzb2x2ZWRcbiAgICBjb25zdCBleGlzdGluZ0FsZXJ0ID0gdGhpcy5hbGVydHMuZmluZChhID0+IFxuICAgICAgYS5zZXJ2aWNlID09PSBhbGVydC5zZXJ2aWNlICYmIFxuICAgICAgYS5tZXRyaWMgPT09IGFsZXJ0Lm1ldHJpYyAmJiBcbiAgICAgICFhLnJlc29sdmVkICYmXG4gICAgICAoRGF0ZS5ub3coKSAtIGEudGltZXN0YW1wLmdldFRpbWUoKSkgPCAzMDAwMDAgLy8gV2l0aGluIDUgbWludXRlc1xuICAgICk7XG5cbiAgICBpZiAoZXhpc3RpbmdBbGVydCkge1xuICAgICAgcmV0dXJuOyAvLyBEb24ndCBkdXBsaWNhdGUgYWxlcnRzXG4gICAgfVxuXG4gICAgdGhpcy5hbGVydHMucHVzaChhbGVydCk7XG5cbiAgICAvLyBLZWVwIG9ubHkgbGFzdCAxMDAwIGFsZXJ0c1xuICAgIGlmICh0aGlzLmFsZXJ0cy5sZW5ndGggPiAxMDAwKSB7XG4gICAgICB0aGlzLmFsZXJ0cy5zcGxpY2UoMCwgdGhpcy5hbGVydHMubGVuZ3RoIC0gMTAwMCk7XG4gICAgfVxuXG4gICAgLy8gU2VuZCBub3RpZmljYXRpb25zXG4gICAgdGhpcy5zZW5kQWxlcnQoYWxlcnQpO1xuXG4gICAgdGhpcy5lbWl0KCdhbGVydCcsIGFsZXJ0KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZW5kIGFsZXJ0IG5vdGlmaWNhdGlvbnNcbiAgICovXG4gIHByaXZhdGUgc2VuZEFsZXJ0KGFsZXJ0OiBBbGVydCk6IHZvaWQge1xuICAgIGNvbnN0IHNldmVyaXR5SWNvbiA9IHtcbiAgICAgIGxvdzogJ/Cfn6EnLFxuICAgICAgbWVkaXVtOiAn8J+foCcsXG4gICAgICBoaWdoOiAn8J+UtCcsXG4gICAgICBjcml0aWNhbDogJ/CfmqgnXG4gICAgfTtcblxuICAgIGNvbnN0IG1lc3NhZ2UgPSBgJHtzZXZlcml0eUljb25bYWxlcnQuc2V2ZXJpdHldfSBBTEVSVDogJHthbGVydC5zZXJ2aWNlfSAtICR7YWxlcnQubWVzc2FnZX1gO1xuXG4gICAgLy8gQ29uc29sZSBub3RpZmljYXRpb25cbiAgICBpZiAodGhpcy5jb25maWcubm90aWZpY2F0aW9ucy5jb25zb2xlKSB7XG4gICAgICBjb25zb2xlLmxvZyhgXFxuJHttZXNzYWdlfWApO1xuICAgICAgY29uc29sZS5sb2coYCAgIFRpbWU6ICR7YWxlcnQudGltZXN0YW1wLnRvSVNPU3RyaW5nKCl9YCk7XG4gICAgICBjb25zb2xlLmxvZyhgICAgU2V2ZXJpdHk6ICR7YWxlcnQuc2V2ZXJpdHkudG9VcHBlckNhc2UoKX1gKTtcbiAgICAgIGNvbnNvbGUubG9nKCcnKTtcbiAgICB9XG5cbiAgICAvLyBGaWxlIG5vdGlmaWNhdGlvblxuICAgIGlmICh0aGlzLmNvbmZpZy5ub3RpZmljYXRpb25zLmZpbGUpIHtcbiAgICAgIGNvbnN0IGFsZXJ0TG9nUGF0aCA9IHBhdGguam9pbih0aGlzLmxvZ3NEaXIsICdhbGVydHMubG9nJyk7XG4gICAgICBjb25zdCBsb2dFbnRyeSA9IGAke2FsZXJ0LnRpbWVzdGFtcC50b0lTT1N0cmluZygpfSBbJHthbGVydC5zZXZlcml0eS50b1VwcGVyQ2FzZSgpfV0gJHthbGVydC5zZXJ2aWNlfTogJHthbGVydC5tZXNzYWdlfVxcbmA7XG4gICAgICBmcy5hcHBlbmRGaWxlU3luYyhhbGVydExvZ1BhdGgsIGxvZ0VudHJ5KTtcbiAgICB9XG5cbiAgICAvLyBXZWJob29rIG5vdGlmaWNhdGlvblxuICAgIGlmICh0aGlzLmNvbmZpZy5ub3RpZmljYXRpb25zLndlYmhvb2spIHtcbiAgICAgIGF4aW9zLnBvc3QodGhpcy5jb25maWcubm90aWZpY2F0aW9ucy53ZWJob29rLCB7XG4gICAgICAgIGFsZXJ0LFxuICAgICAgICBtZXNzYWdlXG4gICAgICB9KS5jYXRjaChlcnJvciA9PiB7XG4gICAgICAgIGxvZ2dlci5lcnJvcignRmFpbGVkIHRvIHNlbmQgd2ViaG9vayBhbGVydCcsIHt9LCBlcnJvcik7XG4gICAgICB9KTtcbiAgICB9XG5cbiAgICBsb2dnZXIud2FybignQWxlcnQgdHJpZ2dlcmVkJywge1xuICAgICAgYWxlcnRJZDogYWxlcnQuaWQsXG4gICAgICBzZXJ2aWNlOiBhbGVydC5zZXJ2aWNlLFxuICAgICAgbWV0cmljOiBhbGVydC5tZXRyaWMsXG4gICAgICBzZXZlcml0eTogYWxlcnQuc2V2ZXJpdHksXG4gICAgICB2YWx1ZTogYWxlcnQudmFsdWUsXG4gICAgICB0aHJlc2hvbGQ6IGFsZXJ0LnRocmVzaG9sZFxuICAgIH0pO1xuICB9XG5cbiAgLyoqXG4gICAqIEFkZCBsb2cgZW50cnkgdG8gdGhlIHN5c3RlbVxuICAgKi9cbiAgYWRkTG9nRW50cnkoZW50cnk6IExvZ0VudHJ5KTogdm9pZCB7XG4gICAgdGhpcy5sb2dCdWZmZXIucHVzaChlbnRyeSk7XG5cbiAgICAvLyBLZWVwIGJ1ZmZlciBzaXplIG1hbmFnZWFibGVcbiAgICBpZiAodGhpcy5sb2dCdWZmZXIubGVuZ3RoID4gMTAwMDApIHtcbiAgICAgIHRoaXMubG9nQnVmZmVyLnNwbGljZSgwLCB0aGlzLmxvZ0J1ZmZlci5sZW5ndGggLSAxMDAwMCk7XG4gICAgfVxuXG4gICAgLy8gV3JpdGUgdG8gZmlsZSBpbW1lZGlhdGVseSBmb3IgaW1wb3J0YW50IGxvZ3NcbiAgICBpZiAoZW50cnkubGV2ZWwgPT09ICdlcnJvcicgfHwgZW50cnkubGV2ZWwgPT09ICd3YXJuJykge1xuICAgICAgdGhpcy53cml0ZUxvZ1RvRmlsZShlbnRyeSk7XG4gICAgfVxuXG4gICAgdGhpcy5lbWl0KCdsb2cnLCBlbnRyeSk7XG4gIH1cblxuICAvKipcbiAgICogV3JpdGUgbG9nIGVudHJ5IHRvIGZpbGVcbiAgICovXG4gIHByaXZhdGUgd3JpdGVMb2dUb0ZpbGUoZW50cnk6IExvZ0VudHJ5KTogdm9pZCB7XG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IGxvZ0ZpbGUgPSBwYXRoLmpvaW4odGhpcy5sb2dzRGlyLCBgJHtlbnRyeS5zZXJ2aWNlfS5sb2dgKTtcbiAgICAgIGNvbnN0IGxvZ0xpbmUgPSBgJHtlbnRyeS50aW1lc3RhbXAudG9JU09TdHJpbmcoKX0gWyR7ZW50cnkubGV2ZWwudG9VcHBlckNhc2UoKX1dICR7ZW50cnkubWVzc2FnZX1gO1xuICAgICAgY29uc3QgbWV0YWRhdGEgPSBlbnRyeS5tZXRhZGF0YSA/IGAgJHtKU09OLnN0cmluZ2lmeShlbnRyeS5tZXRhZGF0YSl9YCA6ICcnO1xuICAgICAgY29uc3QgY29ycmVsYXRpb25JZCA9IGVudHJ5LmNvcnJlbGF0aW9uSWQgPyBgIFske2VudHJ5LmNvcnJlbGF0aW9uSWR9XWAgOiAnJztcbiAgICAgIFxuICAgICAgZnMuYXBwZW5kRmlsZVN5bmMobG9nRmlsZSwgYCR7bG9nTGluZX0ke21ldGFkYXRhfSR7Y29ycmVsYXRpb25JZH1cXG5gKTtcbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgbG9nZ2VyLmVycm9yKCdGYWlsZWQgdG8gd3JpdGUgbG9nIHRvIGZpbGUnLCB7fSwgZXJyb3IgYXMgRXJyb3IpO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBHZXQgY3VycmVudCBtZXRyaWNzIGZvciBhIHNlcnZpY2VcbiAgICovXG4gIGdldFNlcnZpY2VNZXRyaWNzKHNlcnZpY2VOYW1lOiBzdHJpbmcsIGxpbWl0OiBudW1iZXIgPSAxMDApOiBTZXJ2aWNlTWV0cmljc1tdIHtcbiAgICBjb25zdCBtZXRyaWNzID0gdGhpcy5tZXRyaWNzLmdldChzZXJ2aWNlTmFtZSk7XG4gICAgaWYgKCFtZXRyaWNzKSB7XG4gICAgICByZXR1cm4gW107XG4gICAgfVxuXG4gICAgcmV0dXJuIG1ldHJpY3Muc2xpY2UoLWxpbWl0KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXQgYWxsIGN1cnJlbnQgYWxlcnRzXG4gICAqL1xuICBnZXRBbGVydHMocmVzb2x2ZWQ6IGJvb2xlYW4gPSBmYWxzZSk6IEFsZXJ0W10ge1xuICAgIHJldHVybiB0aGlzLmFsZXJ0cy5maWx0ZXIoYWxlcnQgPT4gYWxlcnQucmVzb2x2ZWQgPT09IHJlc29sdmVkKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXQgcmVjZW50IGxvZyBlbnRyaWVzXG4gICAqL1xuICBnZXRSZWNlbnRMb2dzKHNlcnZpY2U/OiBzdHJpbmcsIGxldmVsPzogc3RyaW5nLCBsaW1pdDogbnVtYmVyID0gMTAwKTogTG9nRW50cnlbXSB7XG4gICAgbGV0IGxvZ3MgPSB0aGlzLmxvZ0J1ZmZlcjtcblxuICAgIGlmIChzZXJ2aWNlKSB7XG4gICAgICBsb2dzID0gbG9ncy5maWx0ZXIobG9nID0+IGxvZy5zZXJ2aWNlID09PSBzZXJ2aWNlKTtcbiAgICB9XG5cbiAgICBpZiAobGV2ZWwpIHtcbiAgICAgIGxvZ3MgPSBsb2dzLmZpbHRlcihsb2cgPT4gbG9nLmxldmVsID09PSBsZXZlbCk7XG4gICAgfVxuXG4gICAgcmV0dXJuIGxvZ3Muc2xpY2UoLWxpbWl0KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZXNvbHZlIGFuIGFsZXJ0XG4gICAqL1xuICByZXNvbHZlQWxlcnQoYWxlcnRJZDogc3RyaW5nKTogYm9vbGVhbiB7XG4gICAgY29uc3QgYWxlcnQgPSB0aGlzLmFsZXJ0cy5maW5kKGEgPT4gYS5pZCA9PT0gYWxlcnRJZCk7XG4gICAgaWYgKGFsZXJ0KSB7XG4gICAgICBhbGVydC5yZXNvbHZlZCA9IHRydWU7XG4gICAgICB0aGlzLmVtaXQoJ2FsZXJ0UmVzb2x2ZWQnLCBhbGVydCk7XG4gICAgICByZXR1cm4gdHJ1ZTtcbiAgICB9XG4gICAgcmV0dXJuIGZhbHNlO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldCBtb25pdG9yaW5nIHN0YXRpc3RpY3NcbiAgICovXG4gIGdldFN0YXRzKCk6IGFueSB7XG4gICAgY29uc3Qgc3RhdHMgPSB7XG4gICAgICBpc1J1bm5pbmc6IHRoaXMuaXNSdW5uaW5nLFxuICAgICAgdXB0aW1lOiB0aGlzLmlzUnVubmluZyA/IERhdGUubm93KCkgLSAodGhpcy5tb25pdG9yaW5nSW50ZXJ2YWwgYXMgYW55KT8uX2lkbGVTdGFydCA6IDAsXG4gICAgICBzZXJ2aWNlczogQXJyYXkuZnJvbSh0aGlzLm1ldHJpY3Mua2V5cygpKSxcbiAgICAgIHRvdGFsTWV0cmljczogQXJyYXkuZnJvbSh0aGlzLm1ldHJpY3MudmFsdWVzKCkpLnJlZHVjZSgoc3VtLCBtZXRyaWNzKSA9PiBzdW0gKyBtZXRyaWNzLmxlbmd0aCwgMCksXG4gICAgICB0b3RhbEFsZXJ0czogdGhpcy5hbGVydHMubGVuZ3RoLFxuICAgICAgdW5yZXNvbHZlZEFsZXJ0czogdGhpcy5hbGVydHMuZmlsdGVyKGEgPT4gIWEucmVzb2x2ZWQpLmxlbmd0aCxcbiAgICAgIGxvZ0J1ZmZlclNpemU6IHRoaXMubG9nQnVmZmVyLmxlbmd0aFxuICAgIH07XG5cbiAgICByZXR1cm4gc3RhdHM7XG4gIH1cblxuICAvKipcbiAgICogU2F2ZSBtZXRyaWNzIHRvIGRpc2tcbiAgICovXG4gIHByaXZhdGUgYXN5bmMgc2F2ZU1ldHJpY3MoKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IHRpbWVzdGFtcCA9IG5ldyBEYXRlKCkudG9JU09TdHJpbmcoKS5yZXBsYWNlKC9bOi5dL2csICctJyk7XG4gICAgICBjb25zdCBtZXRyaWNzRmlsZSA9IHBhdGguam9pbih0aGlzLm1ldHJpY3NEaXIsIGBtZXRyaWNzLSR7dGltZXN0YW1wfS5qc29uYCk7XG4gICAgICBcbiAgICAgIGNvbnN0IG1ldHJpY3NEYXRhID0ge1xuICAgICAgICB0aW1lc3RhbXA6IG5ldyBEYXRlKCksXG4gICAgICAgIHNlcnZpY2VzOiBPYmplY3QuZnJvbUVudHJpZXModGhpcy5tZXRyaWNzKVxuICAgICAgfTtcblxuICAgICAgZnMud3JpdGVGaWxlU3luYyhtZXRyaWNzRmlsZSwgSlNPTi5zdHJpbmdpZnkobWV0cmljc0RhdGEsIG51bGwsIDIpKTtcblxuICAgICAgLy8gQ2xlYW4gb2xkIG1ldHJpY3MgZmlsZXMgKGtlZXAgbGFzdCAyNCBob3VycylcbiAgICAgIHRoaXMuY2xlYW5PbGRNZXRyaWNzKCk7XG5cbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgbG9nZ2VyLmVycm9yKCdGYWlsZWQgdG8gc2F2ZSBtZXRyaWNzJywge30sIGVycm9yIGFzIEVycm9yKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogQ2xlYW4gb2xkIG1ldHJpY3MgZmlsZXNcbiAgICovXG4gIHByaXZhdGUgY2xlYW5PbGRNZXRyaWNzKCk6IHZvaWQge1xuICAgIHRyeSB7XG4gICAgICBjb25zdCBmaWxlcyA9IGZzLnJlYWRkaXJTeW5jKHRoaXMubWV0cmljc0Rpcik7XG4gICAgICBjb25zdCBjdXRvZmZUaW1lID0gRGF0ZS5ub3coKSAtICgyNCAqIDYwICogNjAgKiAxMDAwKTsgLy8gMjQgaG91cnMgYWdvXG5cbiAgICAgIGZvciAoY29uc3QgZmlsZSBvZiBmaWxlcykge1xuICAgICAgICBpZiAoZmlsZS5zdGFydHNXaXRoKCdtZXRyaWNzLScpICYmIGZpbGUuZW5kc1dpdGgoJy5qc29uJykpIHtcbiAgICAgICAgICBjb25zdCBmaWxlUGF0aCA9IHBhdGguam9pbih0aGlzLm1ldHJpY3NEaXIsIGZpbGUpO1xuICAgICAgICAgIGNvbnN0IHN0YXRzID0gZnMuc3RhdFN5bmMoZmlsZVBhdGgpO1xuICAgICAgICAgIFxuICAgICAgICAgIGlmIChzdGF0cy5tdGltZS5nZXRUaW1lKCkgPCBjdXRvZmZUaW1lKSB7XG4gICAgICAgICAgICBmcy51bmxpbmtTeW5jKGZpbGVQYXRoKTtcbiAgICAgICAgICB9XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgbG9nZ2VyLmVycm9yKCdGYWlsZWQgdG8gY2xlYW4gb2xkIG1ldHJpY3MnLCB7fSwgZXJyb3IgYXMgRXJyb3IpO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBTZXR1cCBsb2cgcm90YXRpb25cbiAgICovXG4gIHByaXZhdGUgc2V0dXBMb2dSb3RhdGlvbigpOiB2b2lkIHtcbiAgICAvLyBUaGlzIHdpbGwgYmUgY2FsbGVkIHBlcmlvZGljYWxseSB0byByb3RhdGUgbG9nc1xuICB9XG5cbiAgLyoqXG4gICAqIFJvdGF0ZSBsb2dzIGlmIG5lZWRlZFxuICAgKi9cbiAgcHJpdmF0ZSBhc3luYyByb3RhdGVMb2dzSWZOZWVkZWQoKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IGxvZ0ZpbGVzID0gZnMucmVhZGRpclN5bmModGhpcy5sb2dzRGlyKS5maWx0ZXIoZmlsZSA9PiBmaWxlLmVuZHNXaXRoKCcubG9nJykpO1xuICAgICAgXG4gICAgICBmb3IgKGNvbnN0IGxvZ0ZpbGUgb2YgbG9nRmlsZXMpIHtcbiAgICAgICAgY29uc3QgbG9nUGF0aCA9IHBhdGguam9pbih0aGlzLmxvZ3NEaXIsIGxvZ0ZpbGUpO1xuICAgICAgICBjb25zdCBzdGF0cyA9IGZzLnN0YXRTeW5jKGxvZ1BhdGgpO1xuICAgICAgICBjb25zdCBzaXplTUIgPSBzdGF0cy5zaXplIC8gKDEwMjQgKiAxMDI0KTtcbiAgICAgICAgXG4gICAgICAgIGlmIChzaXplTUIgPiB0aGlzLmNvbmZpZy5sb2dSZXRlbnRpb24ubWF4U2l6ZU1CKSB7XG4gICAgICAgICAgLy8gUm90YXRlIHRoZSBsb2dcbiAgICAgICAgICBjb25zdCB0aW1lc3RhbXAgPSBuZXcgRGF0ZSgpLnRvSVNPU3RyaW5nKCkucmVwbGFjZSgvWzouXS9nLCAnLScpO1xuICAgICAgICAgIGNvbnN0IHJvdGF0ZWRQYXRoID0gcGF0aC5qb2luKHRoaXMubG9nc0RpciwgYCR7bG9nRmlsZX0uJHt0aW1lc3RhbXB9YCk7XG4gICAgICAgICAgXG4gICAgICAgICAgZnMucmVuYW1lU3luYyhsb2dQYXRoLCByb3RhdGVkUGF0aCk7XG4gICAgICAgICAgZnMud3JpdGVGaWxlU3luYyhsb2dQYXRoLCAnJyk7IC8vIENyZWF0ZSBuZXcgZW1wdHkgbG9nIGZpbGVcbiAgICAgICAgICBcbiAgICAgICAgICBsb2dnZXIuaW5mbyhgUm90YXRlZCBsb2cgZmlsZTogJHtsb2dGaWxlfWAsIHsgc2l6ZU1CLCByb3RhdGVkUGF0aCB9KTtcbiAgICAgICAgfVxuICAgICAgfVxuXG4gICAgICAvLyBDbGVhbiBvbGQgcm90YXRlZCBsb2dzXG4gICAgICB0aGlzLmNsZWFuT2xkTG9ncygpO1xuXG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIGxvZ2dlci5lcnJvcignRmFpbGVkIHRvIHJvdGF0ZSBsb2dzJywge30sIGVycm9yIGFzIEVycm9yKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogQ2xlYW4gb2xkIGxvZyBmaWxlc1xuICAgKi9cbiAgcHJpdmF0ZSBjbGVhbk9sZExvZ3MoKTogdm9pZCB7XG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IGZpbGVzID0gZnMucmVhZGRpclN5bmModGhpcy5sb2dzRGlyKTtcbiAgICAgIGNvbnN0IGN1dG9mZlRpbWUgPSBEYXRlLm5vdygpIC0gKHRoaXMuY29uZmlnLmxvZ1JldGVudGlvbi5kYXlzICogMjQgKiA2MCAqIDYwICogMTAwMCk7XG5cbiAgICAgIGZvciAoY29uc3QgZmlsZSBvZiBmaWxlcykge1xuICAgICAgICBpZiAoZmlsZS5pbmNsdWRlcygnLmxvZy4nKSkgeyAvLyBSb3RhdGVkIGxvZyBmaWxlc1xuICAgICAgICAgIGNvbnN0IGZpbGVQYXRoID0gcGF0aC5qb2luKHRoaXMubG9nc0RpciwgZmlsZSk7XG4gICAgICAgICAgY29uc3Qgc3RhdHMgPSBmcy5zdGF0U3luYyhmaWxlUGF0aCk7XG4gICAgICAgICAgXG4gICAgICAgICAgaWYgKHN0YXRzLm10aW1lLmdldFRpbWUoKSA8IGN1dG9mZlRpbWUpIHtcbiAgICAgICAgICAgIGZzLnVubGlua1N5bmMoZmlsZVBhdGgpO1xuICAgICAgICAgICAgbG9nZ2VyLmluZm8oYENsZWFuZWQgb2xkIGxvZyBmaWxlOiAke2ZpbGV9YCk7XG4gICAgICAgICAgfVxuICAgICAgICB9XG4gICAgICB9XG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIGxvZ2dlci5lcnJvcignRmFpbGVkIHRvIGNsZWFuIG9sZCBsb2dzJywge30sIGVycm9yIGFzIEVycm9yKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogRW5zdXJlIHJlcXVpcmVkIGRpcmVjdG9yaWVzIGV4aXN0XG4gICAqL1xuICBwcml2YXRlIGVuc3VyZURpcmVjdG9yaWVzKCk6IHZvaWQge1xuICAgIGNvbnN0IGRpcmVjdG9yaWVzID0gW3RoaXMubWV0cmljc0RpciwgdGhpcy5sb2dzRGlyXTtcbiAgICBcbiAgICBmb3IgKGNvbnN0IGRpciBvZiBkaXJlY3Rvcmllcykge1xuICAgICAgaWYgKCFmcy5leGlzdHNTeW5jKGRpcikpIHtcbiAgICAgICAgZnMubWtkaXJTeW5jKGRpciwgeyByZWN1cnNpdmU6IHRydWUgfSk7XG4gICAgICB9XG4gICAgfVxuICB9XG59XG5cbmV4cG9ydCB7IE1vbml0b3JpbmdTeXN0ZW0sIE1vbml0b3JpbmdDb25maWcsIFNlcnZpY2VNZXRyaWNzLCBBbGVydCwgTG9nRW50cnkgfTsiXX0=