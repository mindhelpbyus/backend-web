/**
 * Monitoring and Logging Automation System
 * Provides real-time monitoring, log aggregation, and performance tracking
 */

import { EventEmitter } from 'events';
import * as fs from 'fs';
import * as path from 'path';
import axios from 'axios';
import { configManager } from './config-manager';
import { createLogger } from '../../shared/logger';

const logger = createLogger('monitoring-system');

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

export class MonitoringSystem extends EventEmitter {
  private config: MonitoringConfig;
  private appConfig = configManager.loadConfig();
  private metrics: Map<string, ServiceMetrics[]> = new Map();
  private alerts: Alert[] = [];
  private logBuffer: LogEntry[] = [];
  private monitoringInterval?: NodeJS.Timeout;
  private logRotationInterval?: NodeJS.Timeout;
  private isRunning = false;
  private metricsDir: string;
  private logsDir: string;

  constructor(config?: Partial<MonitoringConfig>) {
    super();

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
  start(): void {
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
  stop(): void {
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
  private async collectMetrics(): Promise<void> {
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
        
        const serviceMetrics = this.metrics.get(service.name)!;
        serviceMetrics.push(metrics);

        // Keep only last 1000 metrics per service
        if (serviceMetrics.length > 1000) {
          serviceMetrics.splice(0, serviceMetrics.length - 1000);
        }

        // Check for alerts
        this.checkAlerts(metrics);

        this.emit('metrics', metrics);

      } catch (error: any) {
        logger.error(`Failed to collect metrics for ${service.name}`, {}, error);
        
        // Create error metric
        const errorMetrics: ServiceMetrics = {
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
        this.metrics.get(service.name)!.push(errorMetrics);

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
  private async collectServiceMetrics(
    serviceName: string, 
    url: string, 
    healthCheck: boolean
  ): Promise<ServiceMetrics> {
    const startTime = Date.now();
    
    try {
      const response = await axios.get(url, {
        timeout: 10000,
        validateStatus: () => true // Accept any status code
      });

      const responseTime = Date.now() - startTime;
      const isHealthy = response.status >= 200 && response.status < 400;
      
      let status: 'healthy' | 'unhealthy' | 'degraded' = 'healthy';
      if (!isHealthy) {
        status = 'unhealthy';
      } else if (responseTime > this.config.alertThresholds.responseTime / 2) {
        status = 'degraded';
      }

      const metrics: ServiceMetrics = {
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

    } catch (error: any) {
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
  private checkAlerts(metrics: ServiceMetrics): void {
    const alerts: Alert[] = [];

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
  private processAlert(alert: Alert): void {
    // Check if similar alert already exists and is not resolved
    const existingAlert = this.alerts.find(a => 
      a.service === alert.service && 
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
  private sendAlert(alert: Alert): void {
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
      axios.post(this.config.notifications.webhook, {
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
  addLogEntry(entry: LogEntry): void {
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
  private writeLogToFile(entry: LogEntry): void {
    try {
      const logFile = path.join(this.logsDir, `${entry.service}.log`);
      const logLine = `${entry.timestamp.toISOString()} [${entry.level.toUpperCase()}] ${entry.message}`;
      const metadata = entry.metadata ? ` ${JSON.stringify(entry.metadata)}` : '';
      const correlationId = entry.correlationId ? ` [${entry.correlationId}]` : '';
      
      fs.appendFileSync(logFile, `${logLine}${metadata}${correlationId}\n`);
    } catch (error) {
      logger.error('Failed to write log to file', {}, error as Error);
    }
  }

  /**
   * Get current metrics for a service
   */
  getServiceMetrics(serviceName: string, limit: number = 100): ServiceMetrics[] {
    const metrics = this.metrics.get(serviceName);
    if (!metrics) {
      return [];
    }

    return metrics.slice(-limit);
  }

  /**
   * Get all current alerts
   */
  getAlerts(resolved: boolean = false): Alert[] {
    return this.alerts.filter(alert => alert.resolved === resolved);
  }

  /**
   * Get recent log entries
   */
  getRecentLogs(service?: string, level?: string, limit: number = 100): LogEntry[] {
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
  resolveAlert(alertId: string): boolean {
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
  getStats(): any {
    const stats = {
      isRunning: this.isRunning,
      uptime: this.isRunning ? Date.now() - (this.monitoringInterval as any)?._idleStart : 0,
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
  private async saveMetrics(): Promise<void> {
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

    } catch (error) {
      logger.error('Failed to save metrics', {}, error as Error);
    }
  }

  /**
   * Clean old metrics files
   */
  private cleanOldMetrics(): void {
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
    } catch (error) {
      logger.error('Failed to clean old metrics', {}, error as Error);
    }
  }

  /**
   * Setup log rotation
   */
  private setupLogRotation(): void {
    // This will be called periodically to rotate logs
  }

  /**
   * Rotate logs if needed
   */
  private async rotateLogsIfNeeded(): Promise<void> {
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

    } catch (error) {
      logger.error('Failed to rotate logs', {}, error as Error);
    }
  }

  /**
   * Clean old log files
   */
  private cleanOldLogs(): void {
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
    } catch (error) {
      logger.error('Failed to clean old logs', {}, error as Error);
    }
  }

  /**
   * Ensure required directories exist
   */
  private ensureDirectories(): void {
    const directories = [this.metricsDir, this.logsDir];
    
    for (const dir of directories) {
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
    }
  }
}

export { MonitoringSystem, MonitoringConfig, ServiceMetrics, Alert, LogEntry };