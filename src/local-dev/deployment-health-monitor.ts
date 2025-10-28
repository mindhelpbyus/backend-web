import { EventEmitter } from 'events';
import { createLogger } from '../../shared/logger';
import { DeploymentValidator, ValidationResult, DeploymentStatus } from './deployment-validator';
import { HotSwapService, SwapEvent } from './hot-swap-service';

export interface HealthMonitorConfig {
  monitoringInterval: number;
  healthCheckTimeout: number;
  maxConsecutiveFailures: number;
  autoRollbackEnabled: boolean;
  alertThresholds: AlertThresholds;
  retentionPeriod: number; // in milliseconds
}

export interface AlertThresholds {
  responseTimeWarning: number;
  responseTimeError: number;
  errorRateWarning: number; // percentage
  errorRateError: number; // percentage
  availabilityWarning: number; // percentage
  availabilityError: number; // percentage
}

export interface HealthStatus {
  functionName: string;
  status: 'healthy' | 'warning' | 'error' | 'unknown';
  lastCheck: Date;
  consecutiveFailures: number;
  metrics: HealthMetrics;
  alerts: Alert[];
}

export interface HealthMetrics {
  availability: number; // percentage
  averageResponseTime: number;
  errorRate: number; // percentage
  totalRequests: number;
  successfulRequests: number;
  failedRequests: number;
  lastResponseTime: number;
}

export interface Alert {
  id: string;
  type: 'warning' | 'error';
  message: string;
  timestamp: Date;
  functionName: string;
  metric: string;
  value: number;
  threshold: number;
  resolved: boolean;
}

export interface MonitoringReport {
  timestamp: Date;
  totalFunctions: number;
  healthyFunctions: number;
  warningFunctions: number;
  errorFunctions: number;
  unknownFunctions: number;
  overallHealth: 'healthy' | 'warning' | 'error';
  functionStatuses: HealthStatus[];
  activeAlerts: Alert[];
}

export class DeploymentHealthMonitor extends EventEmitter {
  private config: HealthMonitorConfig;
  private logger = createLogger('deployment-health-monitor');
  private validator: DeploymentValidator;
  private hotSwapService: HotSwapService;
  private functionHealthStatuses: Map<string, HealthStatus> = new Map();
  private alerts: Map<string, Alert> = new Map();
  private monitoringTimer: NodeJS.Timeout | null = null;
  private isMonitoring = false;
  private monitoringHistory: MonitoringReport[] = [];

  constructor(
    validator: DeploymentValidator,
    hotSwapService: HotSwapService,
    config: HealthMonitorConfig
  ) {
    super();
    this.validator = validator;
    this.hotSwapService = hotSwapService;
    this.config = config;
    this.setupEventListeners();
  }

  private setupEventListeners(): void {
    // Listen for validation results
    this.validator.on('validationCompleted', (result: ValidationResult) => {
      this.processValidationResult(result);
    });

    // Listen for hot-swap events
    this.hotSwapService.on('swapCompleted', (swapEvent: SwapEvent) => {
      this.processSwapEvent(swapEvent);
    });

    // Listen for deployment status updates
    this.validator.on('statusUpdated', (status: DeploymentStatus) => {
      this.processDeploymentStatus(status);
    });

    // Listen for rollback recommendations
    this.validator.on('rollbackRecommended', async (event: { functionName: string; validationResult: ValidationResult }) => {
      await this.handleRollbackRecommendation(event.functionName, event.validationResult);
    });
  }

  /**
   * Start health monitoring
   */
  async startMonitoring(): Promise<void> {
    if (this.isMonitoring) {
      this.logger.warn('Health monitoring is already running');
      return;
    }

    this.logger.info('Starting deployment health monitoring', {
      interval: this.config.monitoringInterval,
      autoRollback: this.config.autoRollbackEnabled
    });

    this.isMonitoring = true;
    
    // Perform initial health check
    await this.performHealthCheck();

    // Set up periodic monitoring
    this.monitoringTimer = setInterval(async () => {
      try {
        await this.performHealthCheck();
      } catch (error) {
        this.logger.error('Error during periodic health check', {}, error);
      }
    }, this.config.monitoringInterval);

    this.emit('monitoringStarted');
  }

  /**
   * Stop health monitoring
   */
  async stopMonitoring(): Promise<void> {
    if (!this.isMonitoring) {
      this.logger.warn('Health monitoring is not running');
      return;
    }

    this.logger.info('Stopping deployment health monitoring');

    if (this.monitoringTimer) {
      clearInterval(this.monitoringTimer);
      this.monitoringTimer = null;
    }

    this.isMonitoring = false;
    this.emit('monitoringStopped');
  }

  private async performHealthCheck(): Promise<void> {
    const functions = this.hotSwapService.getConfig().buildManager.getLambdaFunctions();
    
    this.logger.debug('Performing health check for all functions', {
      functionCount: functions.length
    });

    const healthCheckPromises = functions.map(func => 
      this.checkFunctionHealth(func.name)
    );

    await Promise.allSettled(healthCheckPromises);

    // Generate monitoring report
    const report = this.generateMonitoringReport();
    this.monitoringHistory.push(report);

    // Clean up old history
    this.cleanupHistory();

    this.emit('healthCheckCompleted', report);
  }

  private async checkFunctionHealth(functionName: string): Promise<void> {
    try {
      const validationResult = await this.validator.validateDeployment(functionName);
      this.updateFunctionHealth(functionName, validationResult);
    } catch (error: any) {
      this.logger.error('Health check failed for function', { functionName }, error);
      
      // Update health status with error
      const healthStatus = this.functionHealthStatuses.get(functionName) || this.createInitialHealthStatus(functionName);
      healthStatus.status = 'error';
      healthStatus.lastCheck = new Date();
      healthStatus.consecutiveFailures++;
      
      this.functionHealthStatuses.set(functionName, healthStatus);
    }
  }

  private updateFunctionHealth(functionName: string, validationResult: ValidationResult): void {
    const existingStatus = this.functionHealthStatuses.get(functionName);
    const healthStatus = existingStatus || this.createInitialHealthStatus(functionName);

    // Update basic status
    healthStatus.lastCheck = new Date();
    
    if (validationResult.success) {
      healthStatus.consecutiveFailures = 0;
      healthStatus.status = 'healthy';
    } else {
      healthStatus.consecutiveFailures++;
      healthStatus.status = healthStatus.consecutiveFailures >= this.config.maxConsecutiveFailures ? 'error' : 'warning';
    }

    // Update metrics
    this.updateHealthMetrics(healthStatus, validationResult);

    // Check for alerts
    this.checkAlertThresholds(healthStatus);

    this.functionHealthStatuses.set(functionName, healthStatus);
    this.emit('functionHealthUpdated', healthStatus);
  }

  private createInitialHealthStatus(functionName: string): HealthStatus {
    return {
      functionName,
      status: 'unknown',
      lastCheck: new Date(),
      consecutiveFailures: 0,
      metrics: {
        availability: 100,
        averageResponseTime: 0,
        errorRate: 0,
        totalRequests: 0,
        successfulRequests: 0,
        failedRequests: 0,
        lastResponseTime: 0
      },
      alerts: []
    };
  }

  private updateHealthMetrics(healthStatus: HealthStatus, validationResult: ValidationResult): void {
    const metrics = healthStatus.metrics;
    
    // Update request counts
    metrics.totalRequests++;
    if (validationResult.success) {
      metrics.successfulRequests++;
    } else {
      metrics.failedRequests++;
    }

    // Update availability
    metrics.availability = (metrics.successfulRequests / metrics.totalRequests) * 100;

    // Update error rate
    metrics.errorRate = (metrics.failedRequests / metrics.totalRequests) * 100;

    // Update response time
    metrics.lastResponseTime = validationResult.duration;
    
    // Calculate average response time (simple moving average)
    if (metrics.averageResponseTime === 0) {
      metrics.averageResponseTime = validationResult.duration;
    } else {
      metrics.averageResponseTime = (metrics.averageResponseTime + validationResult.duration) / 2;
    }
  }

  private checkAlertThresholds(healthStatus: HealthStatus): void {
    const { functionName, metrics } = healthStatus;
    const thresholds = this.config.alertThresholds;

    // Check response time thresholds
    if (metrics.lastResponseTime > thresholds.responseTimeError) {
      this.createAlert(functionName, 'error', 'Response time exceeded error threshold', 
        'responseTime', metrics.lastResponseTime, thresholds.responseTimeError);
    } else if (metrics.lastResponseTime > thresholds.responseTimeWarning) {
      this.createAlert(functionName, 'warning', 'Response time exceeded warning threshold',
        'responseTime', metrics.lastResponseTime, thresholds.responseTimeWarning);
    }

    // Check error rate thresholds
    if (metrics.errorRate > thresholds.errorRateError) {
      this.createAlert(functionName, 'error', 'Error rate exceeded error threshold',
        'errorRate', metrics.errorRate, thresholds.errorRateError);
    } else if (metrics.errorRate > thresholds.errorRateWarning) {
      this.createAlert(functionName, 'warning', 'Error rate exceeded warning threshold',
        'errorRate', metrics.errorRate, thresholds.errorRateWarning);
    }

    // Check availability thresholds
    if (metrics.availability < thresholds.availabilityError) {
      this.createAlert(functionName, 'error', 'Availability below error threshold',
        'availability', metrics.availability, thresholds.availabilityError);
    } else if (metrics.availability < thresholds.availabilityWarning) {
      this.createAlert(functionName, 'warning', 'Availability below warning threshold',
        'availability', metrics.availability, thresholds.availabilityWarning);
    }

    // Update health status alerts
    healthStatus.alerts = Array.from(this.alerts.values())
      .filter(alert => alert.functionName === functionName && !alert.resolved);
  }

  private createAlert(
    functionName: string,
    type: 'warning' | 'error',
    message: string,
    metric: string,
    value: number,
    threshold: number
  ): void {
    const alertId = `${functionName}-${metric}-${type}`;
    
    // Check if alert already exists
    const existingAlert = this.alerts.get(alertId);
    if (existingAlert && !existingAlert.resolved) {
      return; // Don't create duplicate alerts
    }

    const alert: Alert = {
      id: alertId,
      type,
      message,
      timestamp: new Date(),
      functionName,
      metric,
      value,
      threshold,
      resolved: false
    };

    this.alerts.set(alertId, alert);
    this.emit('alertCreated', alert);

    this.logger.warn('Health alert created', {
      functionName,
      type,
      message,
      metric,
      value,
      threshold
    });
  }

  private async handleRollbackRecommendation(functionName: string, validationResult: ValidationResult): Promise<void> {
    if (!this.config.autoRollbackEnabled) {
      this.logger.info('Auto-rollback disabled, skipping automatic rollback', { functionName });
      return;
    }

    this.logger.warn('Initiating automatic rollback due to health check failure', {
      functionName,
      validationErrors: validationResult.checks.filter(c => !c.success).map(c => c.name)
    });

    try {
      // Trigger rollback through hot-swap service
      // Note: This would need to be implemented in the hot-swap service
      this.emit('autoRollbackTriggered', { functionName, validationResult });
      
      this.logger.info('Automatic rollback initiated', { functionName });
    } catch (error: any) {
      this.logger.error('Automatic rollback failed', { functionName }, error);
      
      // Create critical alert
      this.createAlert(
        functionName,
        'error',
        `Automatic rollback failed: ${error.message}`,
        'rollback',
        0,
        0
      );
    }
  }

  private processValidationResult(result: ValidationResult): void {
    this.updateFunctionHealth(result.functionName, result);
  }

  private processSwapEvent(swapEvent: SwapEvent): void {
    // Reset health status after successful swap
    if (swapEvent.success) {
      const healthStatus = this.functionHealthStatuses.get(swapEvent.functionName);
      if (healthStatus) {
        healthStatus.consecutiveFailures = 0;
        healthStatus.status = 'healthy';
        this.functionHealthStatuses.set(swapEvent.functionName, healthStatus);
      }
    }
  }

  private processDeploymentStatus(status: DeploymentStatus): void {
    // Update health status based on deployment status
    const healthStatus = this.functionHealthStatuses.get(status.functionName);
    if (healthStatus) {
      switch (status.status) {
        case 'healthy':
          healthStatus.status = 'healthy';
          healthStatus.consecutiveFailures = 0;
          break;
        case 'unhealthy':
        case 'failed':
          healthStatus.status = 'error';
          healthStatus.consecutiveFailures++;
          break;
        case 'validating':
        case 'deploying':
          // Keep current status during validation/deployment
          break;
      }
      this.functionHealthStatuses.set(status.functionName, healthStatus);
    }
  }

  private generateMonitoringReport(): MonitoringReport {
    const functionStatuses = Array.from(this.functionHealthStatuses.values());
    const activeAlerts = Array.from(this.alerts.values()).filter(alert => !alert.resolved);

    const healthyCount = functionStatuses.filter(s => s.status === 'healthy').length;
    const warningCount = functionStatuses.filter(s => s.status === 'warning').length;
    const errorCount = functionStatuses.filter(s => s.status === 'error').length;
    const unknownCount = functionStatuses.filter(s => s.status === 'unknown').length;

    let overallHealth: 'healthy' | 'warning' | 'error' = 'healthy';
    if (errorCount > 0) {
      overallHealth = 'error';
    } else if (warningCount > 0) {
      overallHealth = 'warning';
    }

    return {
      timestamp: new Date(),
      totalFunctions: functionStatuses.length,
      healthyFunctions: healthyCount,
      warningFunctions: warningCount,
      errorFunctions: errorCount,
      unknownFunctions: unknownCount,
      overallHealth,
      functionStatuses,
      activeAlerts
    };
  }

  private cleanupHistory(): void {
    const cutoffTime = Date.now() - this.config.retentionPeriod;
    this.monitoringHistory = this.monitoringHistory.filter(
      report => report.timestamp.getTime() > cutoffTime
    );

    // Clean up resolved alerts older than retention period
    for (const [alertId, alert] of this.alerts) {
      if (alert.resolved && alert.timestamp.getTime() < cutoffTime) {
        this.alerts.delete(alertId);
      }
    }
  }

  /**
   * Get current health status for all functions
   */
  getHealthStatuses(): HealthStatus[] {
    return Array.from(this.functionHealthStatuses.values());
  }

  /**
   * Get health status for a specific function
   */
  getFunctionHealth(functionName: string): HealthStatus | undefined {
    return this.functionHealthStatuses.get(functionName);
  }

  /**
   * Get active alerts
   */
  getActiveAlerts(): Alert[] {
    return Array.from(this.alerts.values()).filter(alert => !alert.resolved);
  }

  /**
   * Get all alerts (including resolved)
   */
  getAllAlerts(): Alert[] {
    return Array.from(this.alerts.values());
  }

  /**
   * Resolve an alert
   */
  resolveAlert(alertId: string): boolean {
    const alert = this.alerts.get(alertId);
    if (alert) {
      alert.resolved = true;
      this.emit('alertResolved', alert);
      return true;
    }
    return false;
  }

  /**
   * Get monitoring history
   */
  getMonitoringHistory(limit?: number): MonitoringReport[] {
    const history = [...this.monitoringHistory].reverse(); // Most recent first
    return limit ? history.slice(0, limit) : history;
  }

  /**
   * Get latest monitoring report
   */
  getLatestReport(): MonitoringReport | undefined {
    return this.monitoringHistory[this.monitoringHistory.length - 1];
  }

  /**
   * Clear monitoring history
   */
  clearHistory(): void {
    this.monitoringHistory.length = 0;
    this.alerts.clear();
    this.functionHealthStatuses.clear();
    this.logger.info('Monitoring history cleared');
  }

  /**
   * Check if monitoring is active
   */
  isActive(): boolean {
    return this.isMonitoring;
  }

  /**
   * Get configuration
   */
  getConfig(): HealthMonitorConfig {
    return { ...this.config };
  }

  /**
   * Update configuration
   */
  updateConfig(newConfig: Partial<HealthMonitorConfig>): void {
    this.config = { ...this.config, ...newConfig };
    this.logger.info('Health monitor configuration updated', newConfig);
  }
}