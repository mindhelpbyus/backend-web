"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DeploymentHealthMonitor = void 0;
const events_1 = require("events");
const logger_1 = require("../../shared/logger");
class DeploymentHealthMonitor extends events_1.EventEmitter {
    constructor(validator, hotSwapService, config) {
        super();
        this.logger = (0, logger_1.createLogger)('deployment-health-monitor');
        this.functionHealthStatuses = new Map();
        this.alerts = new Map();
        this.monitoringTimer = null;
        this.isMonitoring = false;
        this.monitoringHistory = [];
        this.validator = validator;
        this.hotSwapService = hotSwapService;
        this.config = config;
        this.setupEventListeners();
    }
    setupEventListeners() {
        // Listen for validation results
        this.validator.on('validationCompleted', (result) => {
            this.processValidationResult(result);
        });
        // Listen for hot-swap events
        this.hotSwapService.on('swapCompleted', (swapEvent) => {
            this.processSwapEvent(swapEvent);
        });
        // Listen for deployment status updates
        this.validator.on('statusUpdated', (status) => {
            this.processDeploymentStatus(status);
        });
        // Listen for rollback recommendations
        this.validator.on('rollbackRecommended', async (event) => {
            await this.handleRollbackRecommendation(event.functionName, event.validationResult);
        });
    }
    /**
     * Start health monitoring
     */
    async startMonitoring() {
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
            }
            catch (error) {
                this.logger.error('Error during periodic health check', {}, error);
            }
        }, this.config.monitoringInterval);
        this.emit('monitoringStarted');
    }
    /**
     * Stop health monitoring
     */
    async stopMonitoring() {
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
    async performHealthCheck() {
        const functions = this.hotSwapService.getConfig().buildManager.getLambdaFunctions();
        this.logger.debug('Performing health check for all functions', {
            functionCount: functions.length
        });
        const healthCheckPromises = functions.map(func => this.checkFunctionHealth(func.name));
        await Promise.allSettled(healthCheckPromises);
        // Generate monitoring report
        const report = this.generateMonitoringReport();
        this.monitoringHistory.push(report);
        // Clean up old history
        this.cleanupHistory();
        this.emit('healthCheckCompleted', report);
    }
    async checkFunctionHealth(functionName) {
        try {
            const validationResult = await this.validator.validateDeployment(functionName);
            this.updateFunctionHealth(functionName, validationResult);
        }
        catch (error) {
            this.logger.error('Health check failed for function', { functionName }, error);
            // Update health status with error
            const healthStatus = this.functionHealthStatuses.get(functionName) || this.createInitialHealthStatus(functionName);
            healthStatus.status = 'error';
            healthStatus.lastCheck = new Date();
            healthStatus.consecutiveFailures++;
            this.functionHealthStatuses.set(functionName, healthStatus);
        }
    }
    updateFunctionHealth(functionName, validationResult) {
        const existingStatus = this.functionHealthStatuses.get(functionName);
        const healthStatus = existingStatus || this.createInitialHealthStatus(functionName);
        // Update basic status
        healthStatus.lastCheck = new Date();
        if (validationResult.success) {
            healthStatus.consecutiveFailures = 0;
            healthStatus.status = 'healthy';
        }
        else {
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
    createInitialHealthStatus(functionName) {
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
    updateHealthMetrics(healthStatus, validationResult) {
        const metrics = healthStatus.metrics;
        // Update request counts
        metrics.totalRequests++;
        if (validationResult.success) {
            metrics.successfulRequests++;
        }
        else {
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
        }
        else {
            metrics.averageResponseTime = (metrics.averageResponseTime + validationResult.duration) / 2;
        }
    }
    checkAlertThresholds(healthStatus) {
        const { functionName, metrics } = healthStatus;
        const thresholds = this.config.alertThresholds;
        // Check response time thresholds
        if (metrics.lastResponseTime > thresholds.responseTimeError) {
            this.createAlert(functionName, 'error', 'Response time exceeded error threshold', 'responseTime', metrics.lastResponseTime, thresholds.responseTimeError);
        }
        else if (metrics.lastResponseTime > thresholds.responseTimeWarning) {
            this.createAlert(functionName, 'warning', 'Response time exceeded warning threshold', 'responseTime', metrics.lastResponseTime, thresholds.responseTimeWarning);
        }
        // Check error rate thresholds
        if (metrics.errorRate > thresholds.errorRateError) {
            this.createAlert(functionName, 'error', 'Error rate exceeded error threshold', 'errorRate', metrics.errorRate, thresholds.errorRateError);
        }
        else if (metrics.errorRate > thresholds.errorRateWarning) {
            this.createAlert(functionName, 'warning', 'Error rate exceeded warning threshold', 'errorRate', metrics.errorRate, thresholds.errorRateWarning);
        }
        // Check availability thresholds
        if (metrics.availability < thresholds.availabilityError) {
            this.createAlert(functionName, 'error', 'Availability below error threshold', 'availability', metrics.availability, thresholds.availabilityError);
        }
        else if (metrics.availability < thresholds.availabilityWarning) {
            this.createAlert(functionName, 'warning', 'Availability below warning threshold', 'availability', metrics.availability, thresholds.availabilityWarning);
        }
        // Update health status alerts
        healthStatus.alerts = Array.from(this.alerts.values())
            .filter(alert => alert.functionName === functionName && !alert.resolved);
    }
    createAlert(functionName, type, message, metric, value, threshold) {
        const alertId = `${functionName}-${metric}-${type}`;
        // Check if alert already exists
        const existingAlert = this.alerts.get(alertId);
        if (existingAlert && !existingAlert.resolved) {
            return; // Don't create duplicate alerts
        }
        const alert = {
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
    async handleRollbackRecommendation(functionName, validationResult) {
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
        }
        catch (error) {
            this.logger.error('Automatic rollback failed', { functionName }, error);
            // Create critical alert
            this.createAlert(functionName, 'error', `Automatic rollback failed: ${error.message}`, 'rollback', 0, 0);
        }
    }
    processValidationResult(result) {
        this.updateFunctionHealth(result.functionName, result);
    }
    processSwapEvent(swapEvent) {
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
    processDeploymentStatus(status) {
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
    generateMonitoringReport() {
        const functionStatuses = Array.from(this.functionHealthStatuses.values());
        const activeAlerts = Array.from(this.alerts.values()).filter(alert => !alert.resolved);
        const healthyCount = functionStatuses.filter(s => s.status === 'healthy').length;
        const warningCount = functionStatuses.filter(s => s.status === 'warning').length;
        const errorCount = functionStatuses.filter(s => s.status === 'error').length;
        const unknownCount = functionStatuses.filter(s => s.status === 'unknown').length;
        let overallHealth = 'healthy';
        if (errorCount > 0) {
            overallHealth = 'error';
        }
        else if (warningCount > 0) {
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
    cleanupHistory() {
        const cutoffTime = Date.now() - this.config.retentionPeriod;
        this.monitoringHistory = this.monitoringHistory.filter(report => report.timestamp.getTime() > cutoffTime);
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
    getHealthStatuses() {
        return Array.from(this.functionHealthStatuses.values());
    }
    /**
     * Get health status for a specific function
     */
    getFunctionHealth(functionName) {
        return this.functionHealthStatuses.get(functionName);
    }
    /**
     * Get active alerts
     */
    getActiveAlerts() {
        return Array.from(this.alerts.values()).filter(alert => !alert.resolved);
    }
    /**
     * Get all alerts (including resolved)
     */
    getAllAlerts() {
        return Array.from(this.alerts.values());
    }
    /**
     * Resolve an alert
     */
    resolveAlert(alertId) {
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
    getMonitoringHistory(limit) {
        const history = [...this.monitoringHistory].reverse(); // Most recent first
        return limit ? history.slice(0, limit) : history;
    }
    /**
     * Get latest monitoring report
     */
    getLatestReport() {
        return this.monitoringHistory[this.monitoringHistory.length - 1];
    }
    /**
     * Clear monitoring history
     */
    clearHistory() {
        this.monitoringHistory.length = 0;
        this.alerts.clear();
        this.functionHealthStatuses.clear();
        this.logger.info('Monitoring history cleared');
    }
    /**
     * Check if monitoring is active
     */
    isActive() {
        return this.isMonitoring;
    }
    /**
     * Get configuration
     */
    getConfig() {
        return { ...this.config };
    }
    /**
     * Update configuration
     */
    updateConfig(newConfig) {
        this.config = { ...this.config, ...newConfig };
        this.logger.info('Health monitor configuration updated', newConfig);
    }
}
exports.DeploymentHealthMonitor = DeploymentHealthMonitor;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiZGVwbG95bWVudC1oZWFsdGgtbW9uaXRvci5qcyIsInNvdXJjZVJvb3QiOiIiLCJzb3VyY2VzIjpbImRlcGxveW1lbnQtaGVhbHRoLW1vbml0b3IudHMiXSwibmFtZXMiOltdLCJtYXBwaW5ncyI6Ijs7O0FBQUEsbUNBQXNDO0FBQ3RDLGdEQUFtRDtBQWlFbkQsTUFBYSx1QkFBd0IsU0FBUSxxQkFBWTtJQVd2RCxZQUNFLFNBQThCLEVBQzlCLGNBQThCLEVBQzlCLE1BQTJCO1FBRTNCLEtBQUssRUFBRSxDQUFDO1FBZEYsV0FBTSxHQUFHLElBQUEscUJBQVksRUFBQywyQkFBMkIsQ0FBQyxDQUFDO1FBR25ELDJCQUFzQixHQUE4QixJQUFJLEdBQUcsRUFBRSxDQUFDO1FBQzlELFdBQU0sR0FBdUIsSUFBSSxHQUFHLEVBQUUsQ0FBQztRQUN2QyxvQkFBZSxHQUEwQixJQUFJLENBQUM7UUFDOUMsaUJBQVksR0FBRyxLQUFLLENBQUM7UUFDckIsc0JBQWlCLEdBQXVCLEVBQUUsQ0FBQztRQVFqRCxJQUFJLENBQUMsU0FBUyxHQUFHLFNBQVMsQ0FBQztRQUMzQixJQUFJLENBQUMsY0FBYyxHQUFHLGNBQWMsQ0FBQztRQUNyQyxJQUFJLENBQUMsTUFBTSxHQUFHLE1BQU0sQ0FBQztRQUNyQixJQUFJLENBQUMsbUJBQW1CLEVBQUUsQ0FBQztJQUM3QixDQUFDO0lBRU8sbUJBQW1CO1FBQ3pCLGdDQUFnQztRQUNoQyxJQUFJLENBQUMsU0FBUyxDQUFDLEVBQUUsQ0FBQyxxQkFBcUIsRUFBRSxDQUFDLE1BQXdCLEVBQUUsRUFBRTtZQUNwRSxJQUFJLENBQUMsdUJBQXVCLENBQUMsTUFBTSxDQUFDLENBQUM7UUFDdkMsQ0FBQyxDQUFDLENBQUM7UUFFSCw2QkFBNkI7UUFDN0IsSUFBSSxDQUFDLGNBQWMsQ0FBQyxFQUFFLENBQUMsZUFBZSxFQUFFLENBQUMsU0FBb0IsRUFBRSxFQUFFO1lBQy9ELElBQUksQ0FBQyxnQkFBZ0IsQ0FBQyxTQUFTLENBQUMsQ0FBQztRQUNuQyxDQUFDLENBQUMsQ0FBQztRQUVILHVDQUF1QztRQUN2QyxJQUFJLENBQUMsU0FBUyxDQUFDLEVBQUUsQ0FBQyxlQUFlLEVBQUUsQ0FBQyxNQUF3QixFQUFFLEVBQUU7WUFDOUQsSUFBSSxDQUFDLHVCQUF1QixDQUFDLE1BQU0sQ0FBQyxDQUFDO1FBQ3ZDLENBQUMsQ0FBQyxDQUFDO1FBRUgsc0NBQXNDO1FBQ3RDLElBQUksQ0FBQyxTQUFTLENBQUMsRUFBRSxDQUFDLHFCQUFxQixFQUFFLEtBQUssRUFBRSxLQUFtRSxFQUFFLEVBQUU7WUFDckgsTUFBTSxJQUFJLENBQUMsNEJBQTRCLENBQUMsS0FBSyxDQUFDLFlBQVksRUFBRSxLQUFLLENBQUMsZ0JBQWdCLENBQUMsQ0FBQztRQUN0RixDQUFDLENBQUMsQ0FBQztJQUNMLENBQUM7SUFFRDs7T0FFRztJQUNILEtBQUssQ0FBQyxlQUFlO1FBQ25CLElBQUksSUFBSSxDQUFDLFlBQVksRUFBRSxDQUFDO1lBQ3RCLElBQUksQ0FBQyxNQUFNLENBQUMsSUFBSSxDQUFDLHNDQUFzQyxDQUFDLENBQUM7WUFDekQsT0FBTztRQUNULENBQUM7UUFFRCxJQUFJLENBQUMsTUFBTSxDQUFDLElBQUksQ0FBQyx1Q0FBdUMsRUFBRTtZQUN4RCxRQUFRLEVBQUUsSUFBSSxDQUFDLE1BQU0sQ0FBQyxrQkFBa0I7WUFDeEMsWUFBWSxFQUFFLElBQUksQ0FBQyxNQUFNLENBQUMsbUJBQW1CO1NBQzlDLENBQUMsQ0FBQztRQUVILElBQUksQ0FBQyxZQUFZLEdBQUcsSUFBSSxDQUFDO1FBRXpCLCtCQUErQjtRQUMvQixNQUFNLElBQUksQ0FBQyxrQkFBa0IsRUFBRSxDQUFDO1FBRWhDLDZCQUE2QjtRQUM3QixJQUFJLENBQUMsZUFBZSxHQUFHLFdBQVcsQ0FBQyxLQUFLLElBQUksRUFBRTtZQUM1QyxJQUFJLENBQUM7Z0JBQ0gsTUFBTSxJQUFJLENBQUMsa0JBQWtCLEVBQUUsQ0FBQztZQUNsQyxDQUFDO1lBQUMsT0FBTyxLQUFLLEVBQUUsQ0FBQztnQkFDZixJQUFJLENBQUMsTUFBTSxDQUFDLEtBQUssQ0FBQyxvQ0FBb0MsRUFBRSxFQUFFLEVBQUUsS0FBSyxDQUFDLENBQUM7WUFDckUsQ0FBQztRQUNILENBQUMsRUFBRSxJQUFJLENBQUMsTUFBTSxDQUFDLGtCQUFrQixDQUFDLENBQUM7UUFFbkMsSUFBSSxDQUFDLElBQUksQ0FBQyxtQkFBbUIsQ0FBQyxDQUFDO0lBQ2pDLENBQUM7SUFFRDs7T0FFRztJQUNILEtBQUssQ0FBQyxjQUFjO1FBQ2xCLElBQUksQ0FBQyxJQUFJLENBQUMsWUFBWSxFQUFFLENBQUM7WUFDdkIsSUFBSSxDQUFDLE1BQU0sQ0FBQyxJQUFJLENBQUMsa0NBQWtDLENBQUMsQ0FBQztZQUNyRCxPQUFPO1FBQ1QsQ0FBQztRQUVELElBQUksQ0FBQyxNQUFNLENBQUMsSUFBSSxDQUFDLHVDQUF1QyxDQUFDLENBQUM7UUFFMUQsSUFBSSxJQUFJLENBQUMsZUFBZSxFQUFFLENBQUM7WUFDekIsYUFBYSxDQUFDLElBQUksQ0FBQyxlQUFlLENBQUMsQ0FBQztZQUNwQyxJQUFJLENBQUMsZUFBZSxHQUFHLElBQUksQ0FBQztRQUM5QixDQUFDO1FBRUQsSUFBSSxDQUFDLFlBQVksR0FBRyxLQUFLLENBQUM7UUFDMUIsSUFBSSxDQUFDLElBQUksQ0FBQyxtQkFBbUIsQ0FBQyxDQUFDO0lBQ2pDLENBQUM7SUFFTyxLQUFLLENBQUMsa0JBQWtCO1FBQzlCLE1BQU0sU0FBUyxHQUFHLElBQUksQ0FBQyxjQUFjLENBQUMsU0FBUyxFQUFFLENBQUMsWUFBWSxDQUFDLGtCQUFrQixFQUFFLENBQUM7UUFFcEYsSUFBSSxDQUFDLE1BQU0sQ0FBQyxLQUFLLENBQUMsMkNBQTJDLEVBQUU7WUFDN0QsYUFBYSxFQUFFLFNBQVMsQ0FBQyxNQUFNO1NBQ2hDLENBQUMsQ0FBQztRQUVILE1BQU0sbUJBQW1CLEdBQUcsU0FBUyxDQUFDLEdBQUcsQ0FBQyxJQUFJLENBQUMsRUFBRSxDQUMvQyxJQUFJLENBQUMsbUJBQW1CLENBQUMsSUFBSSxDQUFDLElBQUksQ0FBQyxDQUNwQyxDQUFDO1FBRUYsTUFBTSxPQUFPLENBQUMsVUFBVSxDQUFDLG1CQUFtQixDQUFDLENBQUM7UUFFOUMsNkJBQTZCO1FBQzdCLE1BQU0sTUFBTSxHQUFHLElBQUksQ0FBQyx3QkFBd0IsRUFBRSxDQUFDO1FBQy9DLElBQUksQ0FBQyxpQkFBaUIsQ0FBQyxJQUFJLENBQUMsTUFBTSxDQUFDLENBQUM7UUFFcEMsdUJBQXVCO1FBQ3ZCLElBQUksQ0FBQyxjQUFjLEVBQUUsQ0FBQztRQUV0QixJQUFJLENBQUMsSUFBSSxDQUFDLHNCQUFzQixFQUFFLE1BQU0sQ0FBQyxDQUFDO0lBQzVDLENBQUM7SUFFTyxLQUFLLENBQUMsbUJBQW1CLENBQUMsWUFBb0I7UUFDcEQsSUFBSSxDQUFDO1lBQ0gsTUFBTSxnQkFBZ0IsR0FBRyxNQUFNLElBQUksQ0FBQyxTQUFTLENBQUMsa0JBQWtCLENBQUMsWUFBWSxDQUFDLENBQUM7WUFDL0UsSUFBSSxDQUFDLG9CQUFvQixDQUFDLFlBQVksRUFBRSxnQkFBZ0IsQ0FBQyxDQUFDO1FBQzVELENBQUM7UUFBQyxPQUFPLEtBQVUsRUFBRSxDQUFDO1lBQ3BCLElBQUksQ0FBQyxNQUFNLENBQUMsS0FBSyxDQUFDLGtDQUFrQyxFQUFFLEVBQUUsWUFBWSxFQUFFLEVBQUUsS0FBSyxDQUFDLENBQUM7WUFFL0Usa0NBQWtDO1lBQ2xDLE1BQU0sWUFBWSxHQUFHLElBQUksQ0FBQyxzQkFBc0IsQ0FBQyxHQUFHLENBQUMsWUFBWSxDQUFDLElBQUksSUFBSSxDQUFDLHlCQUF5QixDQUFDLFlBQVksQ0FBQyxDQUFDO1lBQ25ILFlBQVksQ0FBQyxNQUFNLEdBQUcsT0FBTyxDQUFDO1lBQzlCLFlBQVksQ0FBQyxTQUFTLEdBQUcsSUFBSSxJQUFJLEVBQUUsQ0FBQztZQUNwQyxZQUFZLENBQUMsbUJBQW1CLEVBQUUsQ0FBQztZQUVuQyxJQUFJLENBQUMsc0JBQXNCLENBQUMsR0FBRyxDQUFDLFlBQVksRUFBRSxZQUFZLENBQUMsQ0FBQztRQUM5RCxDQUFDO0lBQ0gsQ0FBQztJQUVPLG9CQUFvQixDQUFDLFlBQW9CLEVBQUUsZ0JBQWtDO1FBQ25GLE1BQU0sY0FBYyxHQUFHLElBQUksQ0FBQyxzQkFBc0IsQ0FBQyxHQUFHLENBQUMsWUFBWSxDQUFDLENBQUM7UUFDckUsTUFBTSxZQUFZLEdBQUcsY0FBYyxJQUFJLElBQUksQ0FBQyx5QkFBeUIsQ0FBQyxZQUFZLENBQUMsQ0FBQztRQUVwRixzQkFBc0I7UUFDdEIsWUFBWSxDQUFDLFNBQVMsR0FBRyxJQUFJLElBQUksRUFBRSxDQUFDO1FBRXBDLElBQUksZ0JBQWdCLENBQUMsT0FBTyxFQUFFLENBQUM7WUFDN0IsWUFBWSxDQUFDLG1CQUFtQixHQUFHLENBQUMsQ0FBQztZQUNyQyxZQUFZLENBQUMsTUFBTSxHQUFHLFNBQVMsQ0FBQztRQUNsQyxDQUFDO2FBQU0sQ0FBQztZQUNOLFlBQVksQ0FBQyxtQkFBbUIsRUFBRSxDQUFDO1lBQ25DLFlBQVksQ0FBQyxNQUFNLEdBQUcsWUFBWSxDQUFDLG1CQUFtQixJQUFJLElBQUksQ0FBQyxNQUFNLENBQUMsc0JBQXNCLENBQUMsQ0FBQyxDQUFDLE9BQU8sQ0FBQyxDQUFDLENBQUMsU0FBUyxDQUFDO1FBQ3JILENBQUM7UUFFRCxpQkFBaUI7UUFDakIsSUFBSSxDQUFDLG1CQUFtQixDQUFDLFlBQVksRUFBRSxnQkFBZ0IsQ0FBQyxDQUFDO1FBRXpELG1CQUFtQjtRQUNuQixJQUFJLENBQUMsb0JBQW9CLENBQUMsWUFBWSxDQUFDLENBQUM7UUFFeEMsSUFBSSxDQUFDLHNCQUFzQixDQUFDLEdBQUcsQ0FBQyxZQUFZLEVBQUUsWUFBWSxDQUFDLENBQUM7UUFDNUQsSUFBSSxDQUFDLElBQUksQ0FBQyx1QkFBdUIsRUFBRSxZQUFZLENBQUMsQ0FBQztJQUNuRCxDQUFDO0lBRU8seUJBQXlCLENBQUMsWUFBb0I7UUFDcEQsT0FBTztZQUNMLFlBQVk7WUFDWixNQUFNLEVBQUUsU0FBUztZQUNqQixTQUFTLEVBQUUsSUFBSSxJQUFJLEVBQUU7WUFDckIsbUJBQW1CLEVBQUUsQ0FBQztZQUN0QixPQUFPLEVBQUU7Z0JBQ1AsWUFBWSxFQUFFLEdBQUc7Z0JBQ2pCLG1CQUFtQixFQUFFLENBQUM7Z0JBQ3RCLFNBQVMsRUFBRSxDQUFDO2dCQUNaLGFBQWEsRUFBRSxDQUFDO2dCQUNoQixrQkFBa0IsRUFBRSxDQUFDO2dCQUNyQixjQUFjLEVBQUUsQ0FBQztnQkFDakIsZ0JBQWdCLEVBQUUsQ0FBQzthQUNwQjtZQUNELE1BQU0sRUFBRSxFQUFFO1NBQ1gsQ0FBQztJQUNKLENBQUM7SUFFTyxtQkFBbUIsQ0FBQyxZQUEwQixFQUFFLGdCQUFrQztRQUN4RixNQUFNLE9BQU8sR0FBRyxZQUFZLENBQUMsT0FBTyxDQUFDO1FBRXJDLHdCQUF3QjtRQUN4QixPQUFPLENBQUMsYUFBYSxFQUFFLENBQUM7UUFDeEIsSUFBSSxnQkFBZ0IsQ0FBQyxPQUFPLEVBQUUsQ0FBQztZQUM3QixPQUFPLENBQUMsa0JBQWtCLEVBQUUsQ0FBQztRQUMvQixDQUFDO2FBQU0sQ0FBQztZQUNOLE9BQU8sQ0FBQyxjQUFjLEVBQUUsQ0FBQztRQUMzQixDQUFDO1FBRUQsc0JBQXNCO1FBQ3RCLE9BQU8sQ0FBQyxZQUFZLEdBQUcsQ0FBQyxPQUFPLENBQUMsa0JBQWtCLEdBQUcsT0FBTyxDQUFDLGFBQWEsQ0FBQyxHQUFHLEdBQUcsQ0FBQztRQUVsRixvQkFBb0I7UUFDcEIsT0FBTyxDQUFDLFNBQVMsR0FBRyxDQUFDLE9BQU8sQ0FBQyxjQUFjLEdBQUcsT0FBTyxDQUFDLGFBQWEsQ0FBQyxHQUFHLEdBQUcsQ0FBQztRQUUzRSx1QkFBdUI7UUFDdkIsT0FBTyxDQUFDLGdCQUFnQixHQUFHLGdCQUFnQixDQUFDLFFBQVEsQ0FBQztRQUVyRCwwREFBMEQ7UUFDMUQsSUFBSSxPQUFPLENBQUMsbUJBQW1CLEtBQUssQ0FBQyxFQUFFLENBQUM7WUFDdEMsT0FBTyxDQUFDLG1CQUFtQixHQUFHLGdCQUFnQixDQUFDLFFBQVEsQ0FBQztRQUMxRCxDQUFDO2FBQU0sQ0FBQztZQUNOLE9BQU8sQ0FBQyxtQkFBbUIsR0FBRyxDQUFDLE9BQU8sQ0FBQyxtQkFBbUIsR0FBRyxnQkFBZ0IsQ0FBQyxRQUFRLENBQUMsR0FBRyxDQUFDLENBQUM7UUFDOUYsQ0FBQztJQUNILENBQUM7SUFFTyxvQkFBb0IsQ0FBQyxZQUEwQjtRQUNyRCxNQUFNLEVBQUUsWUFBWSxFQUFFLE9BQU8sRUFBRSxHQUFHLFlBQVksQ0FBQztRQUMvQyxNQUFNLFVBQVUsR0FBRyxJQUFJLENBQUMsTUFBTSxDQUFDLGVBQWUsQ0FBQztRQUUvQyxpQ0FBaUM7UUFDakMsSUFBSSxPQUFPLENBQUMsZ0JBQWdCLEdBQUcsVUFBVSxDQUFDLGlCQUFpQixFQUFFLENBQUM7WUFDNUQsSUFBSSxDQUFDLFdBQVcsQ0FBQyxZQUFZLEVBQUUsT0FBTyxFQUFFLHdDQUF3QyxFQUM5RSxjQUFjLEVBQUUsT0FBTyxDQUFDLGdCQUFnQixFQUFFLFVBQVUsQ0FBQyxpQkFBaUIsQ0FBQyxDQUFDO1FBQzVFLENBQUM7YUFBTSxJQUFJLE9BQU8sQ0FBQyxnQkFBZ0IsR0FBRyxVQUFVLENBQUMsbUJBQW1CLEVBQUUsQ0FBQztZQUNyRSxJQUFJLENBQUMsV0FBVyxDQUFDLFlBQVksRUFBRSxTQUFTLEVBQUUsMENBQTBDLEVBQ2xGLGNBQWMsRUFBRSxPQUFPLENBQUMsZ0JBQWdCLEVBQUUsVUFBVSxDQUFDLG1CQUFtQixDQUFDLENBQUM7UUFDOUUsQ0FBQztRQUVELDhCQUE4QjtRQUM5QixJQUFJLE9BQU8sQ0FBQyxTQUFTLEdBQUcsVUFBVSxDQUFDLGNBQWMsRUFBRSxDQUFDO1lBQ2xELElBQUksQ0FBQyxXQUFXLENBQUMsWUFBWSxFQUFFLE9BQU8sRUFBRSxxQ0FBcUMsRUFDM0UsV0FBVyxFQUFFLE9BQU8sQ0FBQyxTQUFTLEVBQUUsVUFBVSxDQUFDLGNBQWMsQ0FBQyxDQUFDO1FBQy9ELENBQUM7YUFBTSxJQUFJLE9BQU8sQ0FBQyxTQUFTLEdBQUcsVUFBVSxDQUFDLGdCQUFnQixFQUFFLENBQUM7WUFDM0QsSUFBSSxDQUFDLFdBQVcsQ0FBQyxZQUFZLEVBQUUsU0FBUyxFQUFFLHVDQUF1QyxFQUMvRSxXQUFXLEVBQUUsT0FBTyxDQUFDLFNBQVMsRUFBRSxVQUFVLENBQUMsZ0JBQWdCLENBQUMsQ0FBQztRQUNqRSxDQUFDO1FBRUQsZ0NBQWdDO1FBQ2hDLElBQUksT0FBTyxDQUFDLFlBQVksR0FBRyxVQUFVLENBQUMsaUJBQWlCLEVBQUUsQ0FBQztZQUN4RCxJQUFJLENBQUMsV0FBVyxDQUFDLFlBQVksRUFBRSxPQUFPLEVBQUUsb0NBQW9DLEVBQzFFLGNBQWMsRUFBRSxPQUFPLENBQUMsWUFBWSxFQUFFLFVBQVUsQ0FBQyxpQkFBaUIsQ0FBQyxDQUFDO1FBQ3hFLENBQUM7YUFBTSxJQUFJLE9BQU8sQ0FBQyxZQUFZLEdBQUcsVUFBVSxDQUFDLG1CQUFtQixFQUFFLENBQUM7WUFDakUsSUFBSSxDQUFDLFdBQVcsQ0FBQyxZQUFZLEVBQUUsU0FBUyxFQUFFLHNDQUFzQyxFQUM5RSxjQUFjLEVBQUUsT0FBTyxDQUFDLFlBQVksRUFBRSxVQUFVLENBQUMsbUJBQW1CLENBQUMsQ0FBQztRQUMxRSxDQUFDO1FBRUQsOEJBQThCO1FBQzlCLFlBQVksQ0FBQyxNQUFNLEdBQUcsS0FBSyxDQUFDLElBQUksQ0FBQyxJQUFJLENBQUMsTUFBTSxDQUFDLE1BQU0sRUFBRSxDQUFDO2FBQ25ELE1BQU0sQ0FBQyxLQUFLLENBQUMsRUFBRSxDQUFDLEtBQUssQ0FBQyxZQUFZLEtBQUssWUFBWSxJQUFJLENBQUMsS0FBSyxDQUFDLFFBQVEsQ0FBQyxDQUFDO0lBQzdFLENBQUM7SUFFTyxXQUFXLENBQ2pCLFlBQW9CLEVBQ3BCLElBQXlCLEVBQ3pCLE9BQWUsRUFDZixNQUFjLEVBQ2QsS0FBYSxFQUNiLFNBQWlCO1FBRWpCLE1BQU0sT0FBTyxHQUFHLEdBQUcsWUFBWSxJQUFJLE1BQU0sSUFBSSxJQUFJLEVBQUUsQ0FBQztRQUVwRCxnQ0FBZ0M7UUFDaEMsTUFBTSxhQUFhLEdBQUcsSUFBSSxDQUFDLE1BQU0sQ0FBQyxHQUFHLENBQUMsT0FBTyxDQUFDLENBQUM7UUFDL0MsSUFBSSxhQUFhLElBQUksQ0FBQyxhQUFhLENBQUMsUUFBUSxFQUFFLENBQUM7WUFDN0MsT0FBTyxDQUFDLGdDQUFnQztRQUMxQyxDQUFDO1FBRUQsTUFBTSxLQUFLLEdBQVU7WUFDbkIsRUFBRSxFQUFFLE9BQU87WUFDWCxJQUFJO1lBQ0osT0FBTztZQUNQLFNBQVMsRUFBRSxJQUFJLElBQUksRUFBRTtZQUNyQixZQUFZO1lBQ1osTUFBTTtZQUNOLEtBQUs7WUFDTCxTQUFTO1lBQ1QsUUFBUSxFQUFFLEtBQUs7U0FDaEIsQ0FBQztRQUVGLElBQUksQ0FBQyxNQUFNLENBQUMsR0FBRyxDQUFDLE9BQU8sRUFBRSxLQUFLLENBQUMsQ0FBQztRQUNoQyxJQUFJLENBQUMsSUFBSSxDQUFDLGNBQWMsRUFBRSxLQUFLLENBQUMsQ0FBQztRQUVqQyxJQUFJLENBQUMsTUFBTSxDQUFDLElBQUksQ0FBQyxzQkFBc0IsRUFBRTtZQUN2QyxZQUFZO1lBQ1osSUFBSTtZQUNKLE9BQU87WUFDUCxNQUFNO1lBQ04sS0FBSztZQUNMLFNBQVM7U0FDVixDQUFDLENBQUM7SUFDTCxDQUFDO0lBRU8sS0FBSyxDQUFDLDRCQUE0QixDQUFDLFlBQW9CLEVBQUUsZ0JBQWtDO1FBQ2pHLElBQUksQ0FBQyxJQUFJLENBQUMsTUFBTSxDQUFDLG1CQUFtQixFQUFFLENBQUM7WUFDckMsSUFBSSxDQUFDLE1BQU0sQ0FBQyxJQUFJLENBQUMscURBQXFELEVBQUUsRUFBRSxZQUFZLEVBQUUsQ0FBQyxDQUFDO1lBQzFGLE9BQU87UUFDVCxDQUFDO1FBRUQsSUFBSSxDQUFDLE1BQU0sQ0FBQyxJQUFJLENBQUMsMkRBQTJELEVBQUU7WUFDNUUsWUFBWTtZQUNaLGdCQUFnQixFQUFFLGdCQUFnQixDQUFDLE1BQU0sQ0FBQyxNQUFNLENBQUMsQ0FBQyxDQUFDLEVBQUUsQ0FBQyxDQUFDLENBQUMsQ0FBQyxPQUFPLENBQUMsQ0FBQyxHQUFHLENBQUMsQ0FBQyxDQUFDLEVBQUUsQ0FBQyxDQUFDLENBQUMsSUFBSSxDQUFDO1NBQ25GLENBQUMsQ0FBQztRQUVILElBQUksQ0FBQztZQUNILDRDQUE0QztZQUM1QyxrRUFBa0U7WUFDbEUsSUFBSSxDQUFDLElBQUksQ0FBQyx1QkFBdUIsRUFBRSxFQUFFLFlBQVksRUFBRSxnQkFBZ0IsRUFBRSxDQUFDLENBQUM7WUFFdkUsSUFBSSxDQUFDLE1BQU0sQ0FBQyxJQUFJLENBQUMsOEJBQThCLEVBQUUsRUFBRSxZQUFZLEVBQUUsQ0FBQyxDQUFDO1FBQ3JFLENBQUM7UUFBQyxPQUFPLEtBQVUsRUFBRSxDQUFDO1lBQ3BCLElBQUksQ0FBQyxNQUFNLENBQUMsS0FBSyxDQUFDLDJCQUEyQixFQUFFLEVBQUUsWUFBWSxFQUFFLEVBQUUsS0FBSyxDQUFDLENBQUM7WUFFeEUsd0JBQXdCO1lBQ3hCLElBQUksQ0FBQyxXQUFXLENBQ2QsWUFBWSxFQUNaLE9BQU8sRUFDUCw4QkFBOEIsS0FBSyxDQUFDLE9BQU8sRUFBRSxFQUM3QyxVQUFVLEVBQ1YsQ0FBQyxFQUNELENBQUMsQ0FDRixDQUFDO1FBQ0osQ0FBQztJQUNILENBQUM7SUFFTyx1QkFBdUIsQ0FBQyxNQUF3QjtRQUN0RCxJQUFJLENBQUMsb0JBQW9CLENBQUMsTUFBTSxDQUFDLFlBQVksRUFBRSxNQUFNLENBQUMsQ0FBQztJQUN6RCxDQUFDO0lBRU8sZ0JBQWdCLENBQUMsU0FBb0I7UUFDM0MsNENBQTRDO1FBQzVDLElBQUksU0FBUyxDQUFDLE9BQU8sRUFBRSxDQUFDO1lBQ3RCLE1BQU0sWUFBWSxHQUFHLElBQUksQ0FBQyxzQkFBc0IsQ0FBQyxHQUFHLENBQUMsU0FBUyxDQUFDLFlBQVksQ0FBQyxDQUFDO1lBQzdFLElBQUksWUFBWSxFQUFFLENBQUM7Z0JBQ2pCLFlBQVksQ0FBQyxtQkFBbUIsR0FBRyxDQUFDLENBQUM7Z0JBQ3JDLFlBQVksQ0FBQyxNQUFNLEdBQUcsU0FBUyxDQUFDO2dCQUNoQyxJQUFJLENBQUMsc0JBQXNCLENBQUMsR0FBRyxDQUFDLFNBQVMsQ0FBQyxZQUFZLEVBQUUsWUFBWSxDQUFDLENBQUM7WUFDeEUsQ0FBQztRQUNILENBQUM7SUFDSCxDQUFDO0lBRU8sdUJBQXVCLENBQUMsTUFBd0I7UUFDdEQsa0RBQWtEO1FBQ2xELE1BQU0sWUFBWSxHQUFHLElBQUksQ0FBQyxzQkFBc0IsQ0FBQyxHQUFHLENBQUMsTUFBTSxDQUFDLFlBQVksQ0FBQyxDQUFDO1FBQzFFLElBQUksWUFBWSxFQUFFLENBQUM7WUFDakIsUUFBUSxNQUFNLENBQUMsTUFBTSxFQUFFLENBQUM7Z0JBQ3RCLEtBQUssU0FBUztvQkFDWixZQUFZLENBQUMsTUFBTSxHQUFHLFNBQVMsQ0FBQztvQkFDaEMsWUFBWSxDQUFDLG1CQUFtQixHQUFHLENBQUMsQ0FBQztvQkFDckMsTUFBTTtnQkFDUixLQUFLLFdBQVcsQ0FBQztnQkFDakIsS0FBSyxRQUFRO29CQUNYLFlBQVksQ0FBQyxNQUFNLEdBQUcsT0FBTyxDQUFDO29CQUM5QixZQUFZLENBQUMsbUJBQW1CLEVBQUUsQ0FBQztvQkFDbkMsTUFBTTtnQkFDUixLQUFLLFlBQVksQ0FBQztnQkFDbEIsS0FBSyxXQUFXO29CQUNkLG1EQUFtRDtvQkFDbkQsTUFBTTtZQUNWLENBQUM7WUFDRCxJQUFJLENBQUMsc0JBQXNCLENBQUMsR0FBRyxDQUFDLE1BQU0sQ0FBQyxZQUFZLEVBQUUsWUFBWSxDQUFDLENBQUM7UUFDckUsQ0FBQztJQUNILENBQUM7SUFFTyx3QkFBd0I7UUFDOUIsTUFBTSxnQkFBZ0IsR0FBRyxLQUFLLENBQUMsSUFBSSxDQUFDLElBQUksQ0FBQyxzQkFBc0IsQ0FBQyxNQUFNLEVBQUUsQ0FBQyxDQUFDO1FBQzFFLE1BQU0sWUFBWSxHQUFHLEtBQUssQ0FBQyxJQUFJLENBQUMsSUFBSSxDQUFDLE1BQU0sQ0FBQyxNQUFNLEVBQUUsQ0FBQyxDQUFDLE1BQU0sQ0FBQyxLQUFLLENBQUMsRUFBRSxDQUFDLENBQUMsS0FBSyxDQUFDLFFBQVEsQ0FBQyxDQUFDO1FBRXZGLE1BQU0sWUFBWSxHQUFHLGdCQUFnQixDQUFDLE1BQU0sQ0FBQyxDQUFDLENBQUMsRUFBRSxDQUFDLENBQUMsQ0FBQyxNQUFNLEtBQUssU0FBUyxDQUFDLENBQUMsTUFBTSxDQUFDO1FBQ2pGLE1BQU0sWUFBWSxHQUFHLGdCQUFnQixDQUFDLE1BQU0sQ0FBQyxDQUFDLENBQUMsRUFBRSxDQUFDLENBQUMsQ0FBQyxNQUFNLEtBQUssU0FBUyxDQUFDLENBQUMsTUFBTSxDQUFDO1FBQ2pGLE1BQU0sVUFBVSxHQUFHLGdCQUFnQixDQUFDLE1BQU0sQ0FBQyxDQUFDLENBQUMsRUFBRSxDQUFDLENBQUMsQ0FBQyxNQUFNLEtBQUssT0FBTyxDQUFDLENBQUMsTUFBTSxDQUFDO1FBQzdFLE1BQU0sWUFBWSxHQUFHLGdCQUFnQixDQUFDLE1BQU0sQ0FBQyxDQUFDLENBQUMsRUFBRSxDQUFDLENBQUMsQ0FBQyxNQUFNLEtBQUssU0FBUyxDQUFDLENBQUMsTUFBTSxDQUFDO1FBRWpGLElBQUksYUFBYSxHQUFvQyxTQUFTLENBQUM7UUFDL0QsSUFBSSxVQUFVLEdBQUcsQ0FBQyxFQUFFLENBQUM7WUFDbkIsYUFBYSxHQUFHLE9BQU8sQ0FBQztRQUMxQixDQUFDO2FBQU0sSUFBSSxZQUFZLEdBQUcsQ0FBQyxFQUFFLENBQUM7WUFDNUIsYUFBYSxHQUFHLFNBQVMsQ0FBQztRQUM1QixDQUFDO1FBRUQsT0FBTztZQUNMLFNBQVMsRUFBRSxJQUFJLElBQUksRUFBRTtZQUNyQixjQUFjLEVBQUUsZ0JBQWdCLENBQUMsTUFBTTtZQUN2QyxnQkFBZ0IsRUFBRSxZQUFZO1lBQzlCLGdCQUFnQixFQUFFLFlBQVk7WUFDOUIsY0FBYyxFQUFFLFVBQVU7WUFDMUIsZ0JBQWdCLEVBQUUsWUFBWTtZQUM5QixhQUFhO1lBQ2IsZ0JBQWdCO1lBQ2hCLFlBQVk7U0FDYixDQUFDO0lBQ0osQ0FBQztJQUVPLGNBQWM7UUFDcEIsTUFBTSxVQUFVLEdBQUcsSUFBSSxDQUFDLEdBQUcsRUFBRSxHQUFHLElBQUksQ0FBQyxNQUFNLENBQUMsZUFBZSxDQUFDO1FBQzVELElBQUksQ0FBQyxpQkFBaUIsR0FBRyxJQUFJLENBQUMsaUJBQWlCLENBQUMsTUFBTSxDQUNwRCxNQUFNLENBQUMsRUFBRSxDQUFDLE1BQU0sQ0FBQyxTQUFTLENBQUMsT0FBTyxFQUFFLEdBQUcsVUFBVSxDQUNsRCxDQUFDO1FBRUYsdURBQXVEO1FBQ3ZELEtBQUssTUFBTSxDQUFDLE9BQU8sRUFBRSxLQUFLLENBQUMsSUFBSSxJQUFJLENBQUMsTUFBTSxFQUFFLENBQUM7WUFDM0MsSUFBSSxLQUFLLENBQUMsUUFBUSxJQUFJLEtBQUssQ0FBQyxTQUFTLENBQUMsT0FBTyxFQUFFLEdBQUcsVUFBVSxFQUFFLENBQUM7Z0JBQzdELElBQUksQ0FBQyxNQUFNLENBQUMsTUFBTSxDQUFDLE9BQU8sQ0FBQyxDQUFDO1lBQzlCLENBQUM7UUFDSCxDQUFDO0lBQ0gsQ0FBQztJQUVEOztPQUVHO0lBQ0gsaUJBQWlCO1FBQ2YsT0FBTyxLQUFLLENBQUMsSUFBSSxDQUFDLElBQUksQ0FBQyxzQkFBc0IsQ0FBQyxNQUFNLEVBQUUsQ0FBQyxDQUFDO0lBQzFELENBQUM7SUFFRDs7T0FFRztJQUNILGlCQUFpQixDQUFDLFlBQW9CO1FBQ3BDLE9BQU8sSUFBSSxDQUFDLHNCQUFzQixDQUFDLEdBQUcsQ0FBQyxZQUFZLENBQUMsQ0FBQztJQUN2RCxDQUFDO0lBRUQ7O09BRUc7SUFDSCxlQUFlO1FBQ2IsT0FBTyxLQUFLLENBQUMsSUFBSSxDQUFDLElBQUksQ0FBQyxNQUFNLENBQUMsTUFBTSxFQUFFLENBQUMsQ0FBQyxNQUFNLENBQUMsS0FBSyxDQUFDLEVBQUUsQ0FBQyxDQUFDLEtBQUssQ0FBQyxRQUFRLENBQUMsQ0FBQztJQUMzRSxDQUFDO0lBRUQ7O09BRUc7SUFDSCxZQUFZO1FBQ1YsT0FBTyxLQUFLLENBQUMsSUFBSSxDQUFDLElBQUksQ0FBQyxNQUFNLENBQUMsTUFBTSxFQUFFLENBQUMsQ0FBQztJQUMxQyxDQUFDO0lBRUQ7O09BRUc7SUFDSCxZQUFZLENBQUMsT0FBZTtRQUMxQixNQUFNLEtBQUssR0FBRyxJQUFJLENBQUMsTUFBTSxDQUFDLEdBQUcsQ0FBQyxPQUFPLENBQUMsQ0FBQztRQUN2QyxJQUFJLEtBQUssRUFBRSxDQUFDO1lBQ1YsS0FBSyxDQUFDLFFBQVEsR0FBRyxJQUFJLENBQUM7WUFDdEIsSUFBSSxDQUFDLElBQUksQ0FBQyxlQUFlLEVBQUUsS0FBSyxDQUFDLENBQUM7WUFDbEMsT0FBTyxJQUFJLENBQUM7UUFDZCxDQUFDO1FBQ0QsT0FBTyxLQUFLLENBQUM7SUFDZixDQUFDO0lBRUQ7O09BRUc7SUFDSCxvQkFBb0IsQ0FBQyxLQUFjO1FBQ2pDLE1BQU0sT0FBTyxHQUFHLENBQUMsR0FBRyxJQUFJLENBQUMsaUJBQWlCLENBQUMsQ0FBQyxPQUFPLEVBQUUsQ0FBQyxDQUFDLG9CQUFvQjtRQUMzRSxPQUFPLEtBQUssQ0FBQyxDQUFDLENBQUMsT0FBTyxDQUFDLEtBQUssQ0FBQyxDQUFDLEVBQUUsS0FBSyxDQUFDLENBQUMsQ0FBQyxDQUFDLE9BQU8sQ0FBQztJQUNuRCxDQUFDO0lBRUQ7O09BRUc7SUFDSCxlQUFlO1FBQ2IsT0FBTyxJQUFJLENBQUMsaUJBQWlCLENBQUMsSUFBSSxDQUFDLGlCQUFpQixDQUFDLE1BQU0sR0FBRyxDQUFDLENBQUMsQ0FBQztJQUNuRSxDQUFDO0lBRUQ7O09BRUc7SUFDSCxZQUFZO1FBQ1YsSUFBSSxDQUFDLGlCQUFpQixDQUFDLE1BQU0sR0FBRyxDQUFDLENBQUM7UUFDbEMsSUFBSSxDQUFDLE1BQU0sQ0FBQyxLQUFLLEVBQUUsQ0FBQztRQUNwQixJQUFJLENBQUMsc0JBQXNCLENBQUMsS0FBSyxFQUFFLENBQUM7UUFDcEMsSUFBSSxDQUFDLE1BQU0sQ0FBQyxJQUFJLENBQUMsNEJBQTRCLENBQUMsQ0FBQztJQUNqRCxDQUFDO0lBRUQ7O09BRUc7SUFDSCxRQUFRO1FBQ04sT0FBTyxJQUFJLENBQUMsWUFBWSxDQUFDO0lBQzNCLENBQUM7SUFFRDs7T0FFRztJQUNILFNBQVM7UUFDUCxPQUFPLEVBQUUsR0FBRyxJQUFJLENBQUMsTUFBTSxFQUFFLENBQUM7SUFDNUIsQ0FBQztJQUVEOztPQUVHO0lBQ0gsWUFBWSxDQUFDLFNBQXVDO1FBQ2xELElBQUksQ0FBQyxNQUFNLEdBQUcsRUFBRSxHQUFHLElBQUksQ0FBQyxNQUFNLEVBQUUsR0FBRyxTQUFTLEVBQUUsQ0FBQztRQUMvQyxJQUFJLENBQUMsTUFBTSxDQUFDLElBQUksQ0FBQyxzQ0FBc0MsRUFBRSxTQUFTLENBQUMsQ0FBQztJQUN0RSxDQUFDO0NBQ0Y7QUF0ZUQsMERBc2VDIiwic291cmNlc0NvbnRlbnQiOlsiaW1wb3J0IHsgRXZlbnRFbWl0dGVyIH0gZnJvbSAnZXZlbnRzJztcbmltcG9ydCB7IGNyZWF0ZUxvZ2dlciB9IGZyb20gJy4uLy4uL3NoYXJlZC9sb2dnZXInO1xuaW1wb3J0IHsgRGVwbG95bWVudFZhbGlkYXRvciwgVmFsaWRhdGlvblJlc3VsdCwgRGVwbG95bWVudFN0YXR1cyB9IGZyb20gJy4vZGVwbG95bWVudC12YWxpZGF0b3InO1xuaW1wb3J0IHsgSG90U3dhcFNlcnZpY2UsIFN3YXBFdmVudCB9IGZyb20gJy4vaG90LXN3YXAtc2VydmljZSc7XG5cbmV4cG9ydCBpbnRlcmZhY2UgSGVhbHRoTW9uaXRvckNvbmZpZyB7XG4gIG1vbml0b3JpbmdJbnRlcnZhbDogbnVtYmVyO1xuICBoZWFsdGhDaGVja1RpbWVvdXQ6IG51bWJlcjtcbiAgbWF4Q29uc2VjdXRpdmVGYWlsdXJlczogbnVtYmVyO1xuICBhdXRvUm9sbGJhY2tFbmFibGVkOiBib29sZWFuO1xuICBhbGVydFRocmVzaG9sZHM6IEFsZXJ0VGhyZXNob2xkcztcbiAgcmV0ZW50aW9uUGVyaW9kOiBudW1iZXI7IC8vIGluIG1pbGxpc2Vjb25kc1xufVxuXG5leHBvcnQgaW50ZXJmYWNlIEFsZXJ0VGhyZXNob2xkcyB7XG4gIHJlc3BvbnNlVGltZVdhcm5pbmc6IG51bWJlcjtcbiAgcmVzcG9uc2VUaW1lRXJyb3I6IG51bWJlcjtcbiAgZXJyb3JSYXRlV2FybmluZzogbnVtYmVyOyAvLyBwZXJjZW50YWdlXG4gIGVycm9yUmF0ZUVycm9yOiBudW1iZXI7IC8vIHBlcmNlbnRhZ2VcbiAgYXZhaWxhYmlsaXR5V2FybmluZzogbnVtYmVyOyAvLyBwZXJjZW50YWdlXG4gIGF2YWlsYWJpbGl0eUVycm9yOiBudW1iZXI7IC8vIHBlcmNlbnRhZ2Vcbn1cblxuZXhwb3J0IGludGVyZmFjZSBIZWFsdGhTdGF0dXMge1xuICBmdW5jdGlvbk5hbWU6IHN0cmluZztcbiAgc3RhdHVzOiAnaGVhbHRoeScgfCAnd2FybmluZycgfCAnZXJyb3InIHwgJ3Vua25vd24nO1xuICBsYXN0Q2hlY2s6IERhdGU7XG4gIGNvbnNlY3V0aXZlRmFpbHVyZXM6IG51bWJlcjtcbiAgbWV0cmljczogSGVhbHRoTWV0cmljcztcbiAgYWxlcnRzOiBBbGVydFtdO1xufVxuXG5leHBvcnQgaW50ZXJmYWNlIEhlYWx0aE1ldHJpY3Mge1xuICBhdmFpbGFiaWxpdHk6IG51bWJlcjsgLy8gcGVyY2VudGFnZVxuICBhdmVyYWdlUmVzcG9uc2VUaW1lOiBudW1iZXI7XG4gIGVycm9yUmF0ZTogbnVtYmVyOyAvLyBwZXJjZW50YWdlXG4gIHRvdGFsUmVxdWVzdHM6IG51bWJlcjtcbiAgc3VjY2Vzc2Z1bFJlcXVlc3RzOiBudW1iZXI7XG4gIGZhaWxlZFJlcXVlc3RzOiBudW1iZXI7XG4gIGxhc3RSZXNwb25zZVRpbWU6IG51bWJlcjtcbn1cblxuZXhwb3J0IGludGVyZmFjZSBBbGVydCB7XG4gIGlkOiBzdHJpbmc7XG4gIHR5cGU6ICd3YXJuaW5nJyB8ICdlcnJvcic7XG4gIG1lc3NhZ2U6IHN0cmluZztcbiAgdGltZXN0YW1wOiBEYXRlO1xuICBmdW5jdGlvbk5hbWU6IHN0cmluZztcbiAgbWV0cmljOiBzdHJpbmc7XG4gIHZhbHVlOiBudW1iZXI7XG4gIHRocmVzaG9sZDogbnVtYmVyO1xuICByZXNvbHZlZDogYm9vbGVhbjtcbn1cblxuZXhwb3J0IGludGVyZmFjZSBNb25pdG9yaW5nUmVwb3J0IHtcbiAgdGltZXN0YW1wOiBEYXRlO1xuICB0b3RhbEZ1bmN0aW9uczogbnVtYmVyO1xuICBoZWFsdGh5RnVuY3Rpb25zOiBudW1iZXI7XG4gIHdhcm5pbmdGdW5jdGlvbnM6IG51bWJlcjtcbiAgZXJyb3JGdW5jdGlvbnM6IG51bWJlcjtcbiAgdW5rbm93bkZ1bmN0aW9uczogbnVtYmVyO1xuICBvdmVyYWxsSGVhbHRoOiAnaGVhbHRoeScgfCAnd2FybmluZycgfCAnZXJyb3InO1xuICBmdW5jdGlvblN0YXR1c2VzOiBIZWFsdGhTdGF0dXNbXTtcbiAgYWN0aXZlQWxlcnRzOiBBbGVydFtdO1xufVxuXG5leHBvcnQgY2xhc3MgRGVwbG95bWVudEhlYWx0aE1vbml0b3IgZXh0ZW5kcyBFdmVudEVtaXR0ZXIge1xuICBwcml2YXRlIGNvbmZpZzogSGVhbHRoTW9uaXRvckNvbmZpZztcbiAgcHJpdmF0ZSBsb2dnZXIgPSBjcmVhdGVMb2dnZXIoJ2RlcGxveW1lbnQtaGVhbHRoLW1vbml0b3InKTtcbiAgcHJpdmF0ZSB2YWxpZGF0b3I6IERlcGxveW1lbnRWYWxpZGF0b3I7XG4gIHByaXZhdGUgaG90U3dhcFNlcnZpY2U6IEhvdFN3YXBTZXJ2aWNlO1xuICBwcml2YXRlIGZ1bmN0aW9uSGVhbHRoU3RhdHVzZXM6IE1hcDxzdHJpbmcsIEhlYWx0aFN0YXR1cz4gPSBuZXcgTWFwKCk7XG4gIHByaXZhdGUgYWxlcnRzOiBNYXA8c3RyaW5nLCBBbGVydD4gPSBuZXcgTWFwKCk7XG4gIHByaXZhdGUgbW9uaXRvcmluZ1RpbWVyOiBOb2RlSlMuVGltZW91dCB8IG51bGwgPSBudWxsO1xuICBwcml2YXRlIGlzTW9uaXRvcmluZyA9IGZhbHNlO1xuICBwcml2YXRlIG1vbml0b3JpbmdIaXN0b3J5OiBNb25pdG9yaW5nUmVwb3J0W10gPSBbXTtcblxuICBjb25zdHJ1Y3RvcihcbiAgICB2YWxpZGF0b3I6IERlcGxveW1lbnRWYWxpZGF0b3IsXG4gICAgaG90U3dhcFNlcnZpY2U6IEhvdFN3YXBTZXJ2aWNlLFxuICAgIGNvbmZpZzogSGVhbHRoTW9uaXRvckNvbmZpZ1xuICApIHtcbiAgICBzdXBlcigpO1xuICAgIHRoaXMudmFsaWRhdG9yID0gdmFsaWRhdG9yO1xuICAgIHRoaXMuaG90U3dhcFNlcnZpY2UgPSBob3RTd2FwU2VydmljZTtcbiAgICB0aGlzLmNvbmZpZyA9IGNvbmZpZztcbiAgICB0aGlzLnNldHVwRXZlbnRMaXN0ZW5lcnMoKTtcbiAgfVxuXG4gIHByaXZhdGUgc2V0dXBFdmVudExpc3RlbmVycygpOiB2b2lkIHtcbiAgICAvLyBMaXN0ZW4gZm9yIHZhbGlkYXRpb24gcmVzdWx0c1xuICAgIHRoaXMudmFsaWRhdG9yLm9uKCd2YWxpZGF0aW9uQ29tcGxldGVkJywgKHJlc3VsdDogVmFsaWRhdGlvblJlc3VsdCkgPT4ge1xuICAgICAgdGhpcy5wcm9jZXNzVmFsaWRhdGlvblJlc3VsdChyZXN1bHQpO1xuICAgIH0pO1xuXG4gICAgLy8gTGlzdGVuIGZvciBob3Qtc3dhcCBldmVudHNcbiAgICB0aGlzLmhvdFN3YXBTZXJ2aWNlLm9uKCdzd2FwQ29tcGxldGVkJywgKHN3YXBFdmVudDogU3dhcEV2ZW50KSA9PiB7XG4gICAgICB0aGlzLnByb2Nlc3NTd2FwRXZlbnQoc3dhcEV2ZW50KTtcbiAgICB9KTtcblxuICAgIC8vIExpc3RlbiBmb3IgZGVwbG95bWVudCBzdGF0dXMgdXBkYXRlc1xuICAgIHRoaXMudmFsaWRhdG9yLm9uKCdzdGF0dXNVcGRhdGVkJywgKHN0YXR1czogRGVwbG95bWVudFN0YXR1cykgPT4ge1xuICAgICAgdGhpcy5wcm9jZXNzRGVwbG95bWVudFN0YXR1cyhzdGF0dXMpO1xuICAgIH0pO1xuXG4gICAgLy8gTGlzdGVuIGZvciByb2xsYmFjayByZWNvbW1lbmRhdGlvbnNcbiAgICB0aGlzLnZhbGlkYXRvci5vbigncm9sbGJhY2tSZWNvbW1lbmRlZCcsIGFzeW5jIChldmVudDogeyBmdW5jdGlvbk5hbWU6IHN0cmluZzsgdmFsaWRhdGlvblJlc3VsdDogVmFsaWRhdGlvblJlc3VsdCB9KSA9PiB7XG4gICAgICBhd2FpdCB0aGlzLmhhbmRsZVJvbGxiYWNrUmVjb21tZW5kYXRpb24oZXZlbnQuZnVuY3Rpb25OYW1lLCBldmVudC52YWxpZGF0aW9uUmVzdWx0KTtcbiAgICB9KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBTdGFydCBoZWFsdGggbW9uaXRvcmluZ1xuICAgKi9cbiAgYXN5bmMgc3RhcnRNb25pdG9yaW5nKCk6IFByb21pc2U8dm9pZD4ge1xuICAgIGlmICh0aGlzLmlzTW9uaXRvcmluZykge1xuICAgICAgdGhpcy5sb2dnZXIud2FybignSGVhbHRoIG1vbml0b3JpbmcgaXMgYWxyZWFkeSBydW5uaW5nJyk7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgdGhpcy5sb2dnZXIuaW5mbygnU3RhcnRpbmcgZGVwbG95bWVudCBoZWFsdGggbW9uaXRvcmluZycsIHtcbiAgICAgIGludGVydmFsOiB0aGlzLmNvbmZpZy5tb25pdG9yaW5nSW50ZXJ2YWwsXG4gICAgICBhdXRvUm9sbGJhY2s6IHRoaXMuY29uZmlnLmF1dG9Sb2xsYmFja0VuYWJsZWRcbiAgICB9KTtcblxuICAgIHRoaXMuaXNNb25pdG9yaW5nID0gdHJ1ZTtcbiAgICBcbiAgICAvLyBQZXJmb3JtIGluaXRpYWwgaGVhbHRoIGNoZWNrXG4gICAgYXdhaXQgdGhpcy5wZXJmb3JtSGVhbHRoQ2hlY2soKTtcblxuICAgIC8vIFNldCB1cCBwZXJpb2RpYyBtb25pdG9yaW5nXG4gICAgdGhpcy5tb25pdG9yaW5nVGltZXIgPSBzZXRJbnRlcnZhbChhc3luYyAoKSA9PiB7XG4gICAgICB0cnkge1xuICAgICAgICBhd2FpdCB0aGlzLnBlcmZvcm1IZWFsdGhDaGVjaygpO1xuICAgICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgICAgdGhpcy5sb2dnZXIuZXJyb3IoJ0Vycm9yIGR1cmluZyBwZXJpb2RpYyBoZWFsdGggY2hlY2snLCB7fSwgZXJyb3IpO1xuICAgICAgfVxuICAgIH0sIHRoaXMuY29uZmlnLm1vbml0b3JpbmdJbnRlcnZhbCk7XG5cbiAgICB0aGlzLmVtaXQoJ21vbml0b3JpbmdTdGFydGVkJyk7XG4gIH1cblxuICAvKipcbiAgICogU3RvcCBoZWFsdGggbW9uaXRvcmluZ1xuICAgKi9cbiAgYXN5bmMgc3RvcE1vbml0b3JpbmcoKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgaWYgKCF0aGlzLmlzTW9uaXRvcmluZykge1xuICAgICAgdGhpcy5sb2dnZXIud2FybignSGVhbHRoIG1vbml0b3JpbmcgaXMgbm90IHJ1bm5pbmcnKTtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICB0aGlzLmxvZ2dlci5pbmZvKCdTdG9wcGluZyBkZXBsb3ltZW50IGhlYWx0aCBtb25pdG9yaW5nJyk7XG5cbiAgICBpZiAodGhpcy5tb25pdG9yaW5nVGltZXIpIHtcbiAgICAgIGNsZWFySW50ZXJ2YWwodGhpcy5tb25pdG9yaW5nVGltZXIpO1xuICAgICAgdGhpcy5tb25pdG9yaW5nVGltZXIgPSBudWxsO1xuICAgIH1cblxuICAgIHRoaXMuaXNNb25pdG9yaW5nID0gZmFsc2U7XG4gICAgdGhpcy5lbWl0KCdtb25pdG9yaW5nU3RvcHBlZCcpO1xuICB9XG5cbiAgcHJpdmF0ZSBhc3luYyBwZXJmb3JtSGVhbHRoQ2hlY2soKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgY29uc3QgZnVuY3Rpb25zID0gdGhpcy5ob3RTd2FwU2VydmljZS5nZXRDb25maWcoKS5idWlsZE1hbmFnZXIuZ2V0TGFtYmRhRnVuY3Rpb25zKCk7XG4gICAgXG4gICAgdGhpcy5sb2dnZXIuZGVidWcoJ1BlcmZvcm1pbmcgaGVhbHRoIGNoZWNrIGZvciBhbGwgZnVuY3Rpb25zJywge1xuICAgICAgZnVuY3Rpb25Db3VudDogZnVuY3Rpb25zLmxlbmd0aFxuICAgIH0pO1xuXG4gICAgY29uc3QgaGVhbHRoQ2hlY2tQcm9taXNlcyA9IGZ1bmN0aW9ucy5tYXAoZnVuYyA9PiBcbiAgICAgIHRoaXMuY2hlY2tGdW5jdGlvbkhlYWx0aChmdW5jLm5hbWUpXG4gICAgKTtcblxuICAgIGF3YWl0IFByb21pc2UuYWxsU2V0dGxlZChoZWFsdGhDaGVja1Byb21pc2VzKTtcblxuICAgIC8vIEdlbmVyYXRlIG1vbml0b3JpbmcgcmVwb3J0XG4gICAgY29uc3QgcmVwb3J0ID0gdGhpcy5nZW5lcmF0ZU1vbml0b3JpbmdSZXBvcnQoKTtcbiAgICB0aGlzLm1vbml0b3JpbmdIaXN0b3J5LnB1c2gocmVwb3J0KTtcblxuICAgIC8vIENsZWFuIHVwIG9sZCBoaXN0b3J5XG4gICAgdGhpcy5jbGVhbnVwSGlzdG9yeSgpO1xuXG4gICAgdGhpcy5lbWl0KCdoZWFsdGhDaGVja0NvbXBsZXRlZCcsIHJlcG9ydCk7XG4gIH1cblxuICBwcml2YXRlIGFzeW5jIGNoZWNrRnVuY3Rpb25IZWFsdGgoZnVuY3Rpb25OYW1lOiBzdHJpbmcpOiBQcm9taXNlPHZvaWQ+IHtcbiAgICB0cnkge1xuICAgICAgY29uc3QgdmFsaWRhdGlvblJlc3VsdCA9IGF3YWl0IHRoaXMudmFsaWRhdG9yLnZhbGlkYXRlRGVwbG95bWVudChmdW5jdGlvbk5hbWUpO1xuICAgICAgdGhpcy51cGRhdGVGdW5jdGlvbkhlYWx0aChmdW5jdGlvbk5hbWUsIHZhbGlkYXRpb25SZXN1bHQpO1xuICAgIH0gY2F0Y2ggKGVycm9yOiBhbnkpIHtcbiAgICAgIHRoaXMubG9nZ2VyLmVycm9yKCdIZWFsdGggY2hlY2sgZmFpbGVkIGZvciBmdW5jdGlvbicsIHsgZnVuY3Rpb25OYW1lIH0sIGVycm9yKTtcbiAgICAgIFxuICAgICAgLy8gVXBkYXRlIGhlYWx0aCBzdGF0dXMgd2l0aCBlcnJvclxuICAgICAgY29uc3QgaGVhbHRoU3RhdHVzID0gdGhpcy5mdW5jdGlvbkhlYWx0aFN0YXR1c2VzLmdldChmdW5jdGlvbk5hbWUpIHx8IHRoaXMuY3JlYXRlSW5pdGlhbEhlYWx0aFN0YXR1cyhmdW5jdGlvbk5hbWUpO1xuICAgICAgaGVhbHRoU3RhdHVzLnN0YXR1cyA9ICdlcnJvcic7XG4gICAgICBoZWFsdGhTdGF0dXMubGFzdENoZWNrID0gbmV3IERhdGUoKTtcbiAgICAgIGhlYWx0aFN0YXR1cy5jb25zZWN1dGl2ZUZhaWx1cmVzKys7XG4gICAgICBcbiAgICAgIHRoaXMuZnVuY3Rpb25IZWFsdGhTdGF0dXNlcy5zZXQoZnVuY3Rpb25OYW1lLCBoZWFsdGhTdGF0dXMpO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgdXBkYXRlRnVuY3Rpb25IZWFsdGgoZnVuY3Rpb25OYW1lOiBzdHJpbmcsIHZhbGlkYXRpb25SZXN1bHQ6IFZhbGlkYXRpb25SZXN1bHQpOiB2b2lkIHtcbiAgICBjb25zdCBleGlzdGluZ1N0YXR1cyA9IHRoaXMuZnVuY3Rpb25IZWFsdGhTdGF0dXNlcy5nZXQoZnVuY3Rpb25OYW1lKTtcbiAgICBjb25zdCBoZWFsdGhTdGF0dXMgPSBleGlzdGluZ1N0YXR1cyB8fCB0aGlzLmNyZWF0ZUluaXRpYWxIZWFsdGhTdGF0dXMoZnVuY3Rpb25OYW1lKTtcblxuICAgIC8vIFVwZGF0ZSBiYXNpYyBzdGF0dXNcbiAgICBoZWFsdGhTdGF0dXMubGFzdENoZWNrID0gbmV3IERhdGUoKTtcbiAgICBcbiAgICBpZiAodmFsaWRhdGlvblJlc3VsdC5zdWNjZXNzKSB7XG4gICAgICBoZWFsdGhTdGF0dXMuY29uc2VjdXRpdmVGYWlsdXJlcyA9IDA7XG4gICAgICBoZWFsdGhTdGF0dXMuc3RhdHVzID0gJ2hlYWx0aHknO1xuICAgIH0gZWxzZSB7XG4gICAgICBoZWFsdGhTdGF0dXMuY29uc2VjdXRpdmVGYWlsdXJlcysrO1xuICAgICAgaGVhbHRoU3RhdHVzLnN0YXR1cyA9IGhlYWx0aFN0YXR1cy5jb25zZWN1dGl2ZUZhaWx1cmVzID49IHRoaXMuY29uZmlnLm1heENvbnNlY3V0aXZlRmFpbHVyZXMgPyAnZXJyb3InIDogJ3dhcm5pbmcnO1xuICAgIH1cblxuICAgIC8vIFVwZGF0ZSBtZXRyaWNzXG4gICAgdGhpcy51cGRhdGVIZWFsdGhNZXRyaWNzKGhlYWx0aFN0YXR1cywgdmFsaWRhdGlvblJlc3VsdCk7XG5cbiAgICAvLyBDaGVjayBmb3IgYWxlcnRzXG4gICAgdGhpcy5jaGVja0FsZXJ0VGhyZXNob2xkcyhoZWFsdGhTdGF0dXMpO1xuXG4gICAgdGhpcy5mdW5jdGlvbkhlYWx0aFN0YXR1c2VzLnNldChmdW5jdGlvbk5hbWUsIGhlYWx0aFN0YXR1cyk7XG4gICAgdGhpcy5lbWl0KCdmdW5jdGlvbkhlYWx0aFVwZGF0ZWQnLCBoZWFsdGhTdGF0dXMpO1xuICB9XG5cbiAgcHJpdmF0ZSBjcmVhdGVJbml0aWFsSGVhbHRoU3RhdHVzKGZ1bmN0aW9uTmFtZTogc3RyaW5nKTogSGVhbHRoU3RhdHVzIHtcbiAgICByZXR1cm4ge1xuICAgICAgZnVuY3Rpb25OYW1lLFxuICAgICAgc3RhdHVzOiAndW5rbm93bicsXG4gICAgICBsYXN0Q2hlY2s6IG5ldyBEYXRlKCksXG4gICAgICBjb25zZWN1dGl2ZUZhaWx1cmVzOiAwLFxuICAgICAgbWV0cmljczoge1xuICAgICAgICBhdmFpbGFiaWxpdHk6IDEwMCxcbiAgICAgICAgYXZlcmFnZVJlc3BvbnNlVGltZTogMCxcbiAgICAgICAgZXJyb3JSYXRlOiAwLFxuICAgICAgICB0b3RhbFJlcXVlc3RzOiAwLFxuICAgICAgICBzdWNjZXNzZnVsUmVxdWVzdHM6IDAsXG4gICAgICAgIGZhaWxlZFJlcXVlc3RzOiAwLFxuICAgICAgICBsYXN0UmVzcG9uc2VUaW1lOiAwXG4gICAgICB9LFxuICAgICAgYWxlcnRzOiBbXVxuICAgIH07XG4gIH1cblxuICBwcml2YXRlIHVwZGF0ZUhlYWx0aE1ldHJpY3MoaGVhbHRoU3RhdHVzOiBIZWFsdGhTdGF0dXMsIHZhbGlkYXRpb25SZXN1bHQ6IFZhbGlkYXRpb25SZXN1bHQpOiB2b2lkIHtcbiAgICBjb25zdCBtZXRyaWNzID0gaGVhbHRoU3RhdHVzLm1ldHJpY3M7XG4gICAgXG4gICAgLy8gVXBkYXRlIHJlcXVlc3QgY291bnRzXG4gICAgbWV0cmljcy50b3RhbFJlcXVlc3RzKys7XG4gICAgaWYgKHZhbGlkYXRpb25SZXN1bHQuc3VjY2Vzcykge1xuICAgICAgbWV0cmljcy5zdWNjZXNzZnVsUmVxdWVzdHMrKztcbiAgICB9IGVsc2Uge1xuICAgICAgbWV0cmljcy5mYWlsZWRSZXF1ZXN0cysrO1xuICAgIH1cblxuICAgIC8vIFVwZGF0ZSBhdmFpbGFiaWxpdHlcbiAgICBtZXRyaWNzLmF2YWlsYWJpbGl0eSA9IChtZXRyaWNzLnN1Y2Nlc3NmdWxSZXF1ZXN0cyAvIG1ldHJpY3MudG90YWxSZXF1ZXN0cykgKiAxMDA7XG5cbiAgICAvLyBVcGRhdGUgZXJyb3IgcmF0ZVxuICAgIG1ldHJpY3MuZXJyb3JSYXRlID0gKG1ldHJpY3MuZmFpbGVkUmVxdWVzdHMgLyBtZXRyaWNzLnRvdGFsUmVxdWVzdHMpICogMTAwO1xuXG4gICAgLy8gVXBkYXRlIHJlc3BvbnNlIHRpbWVcbiAgICBtZXRyaWNzLmxhc3RSZXNwb25zZVRpbWUgPSB2YWxpZGF0aW9uUmVzdWx0LmR1cmF0aW9uO1xuICAgIFxuICAgIC8vIENhbGN1bGF0ZSBhdmVyYWdlIHJlc3BvbnNlIHRpbWUgKHNpbXBsZSBtb3ZpbmcgYXZlcmFnZSlcbiAgICBpZiAobWV0cmljcy5hdmVyYWdlUmVzcG9uc2VUaW1lID09PSAwKSB7XG4gICAgICBtZXRyaWNzLmF2ZXJhZ2VSZXNwb25zZVRpbWUgPSB2YWxpZGF0aW9uUmVzdWx0LmR1cmF0aW9uO1xuICAgIH0gZWxzZSB7XG4gICAgICBtZXRyaWNzLmF2ZXJhZ2VSZXNwb25zZVRpbWUgPSAobWV0cmljcy5hdmVyYWdlUmVzcG9uc2VUaW1lICsgdmFsaWRhdGlvblJlc3VsdC5kdXJhdGlvbikgLyAyO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgY2hlY2tBbGVydFRocmVzaG9sZHMoaGVhbHRoU3RhdHVzOiBIZWFsdGhTdGF0dXMpOiB2b2lkIHtcbiAgICBjb25zdCB7IGZ1bmN0aW9uTmFtZSwgbWV0cmljcyB9ID0gaGVhbHRoU3RhdHVzO1xuICAgIGNvbnN0IHRocmVzaG9sZHMgPSB0aGlzLmNvbmZpZy5hbGVydFRocmVzaG9sZHM7XG5cbiAgICAvLyBDaGVjayByZXNwb25zZSB0aW1lIHRocmVzaG9sZHNcbiAgICBpZiAobWV0cmljcy5sYXN0UmVzcG9uc2VUaW1lID4gdGhyZXNob2xkcy5yZXNwb25zZVRpbWVFcnJvcikge1xuICAgICAgdGhpcy5jcmVhdGVBbGVydChmdW5jdGlvbk5hbWUsICdlcnJvcicsICdSZXNwb25zZSB0aW1lIGV4Y2VlZGVkIGVycm9yIHRocmVzaG9sZCcsIFxuICAgICAgICAncmVzcG9uc2VUaW1lJywgbWV0cmljcy5sYXN0UmVzcG9uc2VUaW1lLCB0aHJlc2hvbGRzLnJlc3BvbnNlVGltZUVycm9yKTtcbiAgICB9IGVsc2UgaWYgKG1ldHJpY3MubGFzdFJlc3BvbnNlVGltZSA+IHRocmVzaG9sZHMucmVzcG9uc2VUaW1lV2FybmluZykge1xuICAgICAgdGhpcy5jcmVhdGVBbGVydChmdW5jdGlvbk5hbWUsICd3YXJuaW5nJywgJ1Jlc3BvbnNlIHRpbWUgZXhjZWVkZWQgd2FybmluZyB0aHJlc2hvbGQnLFxuICAgICAgICAncmVzcG9uc2VUaW1lJywgbWV0cmljcy5sYXN0UmVzcG9uc2VUaW1lLCB0aHJlc2hvbGRzLnJlc3BvbnNlVGltZVdhcm5pbmcpO1xuICAgIH1cblxuICAgIC8vIENoZWNrIGVycm9yIHJhdGUgdGhyZXNob2xkc1xuICAgIGlmIChtZXRyaWNzLmVycm9yUmF0ZSA+IHRocmVzaG9sZHMuZXJyb3JSYXRlRXJyb3IpIHtcbiAgICAgIHRoaXMuY3JlYXRlQWxlcnQoZnVuY3Rpb25OYW1lLCAnZXJyb3InLCAnRXJyb3IgcmF0ZSBleGNlZWRlZCBlcnJvciB0aHJlc2hvbGQnLFxuICAgICAgICAnZXJyb3JSYXRlJywgbWV0cmljcy5lcnJvclJhdGUsIHRocmVzaG9sZHMuZXJyb3JSYXRlRXJyb3IpO1xuICAgIH0gZWxzZSBpZiAobWV0cmljcy5lcnJvclJhdGUgPiB0aHJlc2hvbGRzLmVycm9yUmF0ZVdhcm5pbmcpIHtcbiAgICAgIHRoaXMuY3JlYXRlQWxlcnQoZnVuY3Rpb25OYW1lLCAnd2FybmluZycsICdFcnJvciByYXRlIGV4Y2VlZGVkIHdhcm5pbmcgdGhyZXNob2xkJyxcbiAgICAgICAgJ2Vycm9yUmF0ZScsIG1ldHJpY3MuZXJyb3JSYXRlLCB0aHJlc2hvbGRzLmVycm9yUmF0ZVdhcm5pbmcpO1xuICAgIH1cblxuICAgIC8vIENoZWNrIGF2YWlsYWJpbGl0eSB0aHJlc2hvbGRzXG4gICAgaWYgKG1ldHJpY3MuYXZhaWxhYmlsaXR5IDwgdGhyZXNob2xkcy5hdmFpbGFiaWxpdHlFcnJvcikge1xuICAgICAgdGhpcy5jcmVhdGVBbGVydChmdW5jdGlvbk5hbWUsICdlcnJvcicsICdBdmFpbGFiaWxpdHkgYmVsb3cgZXJyb3IgdGhyZXNob2xkJyxcbiAgICAgICAgJ2F2YWlsYWJpbGl0eScsIG1ldHJpY3MuYXZhaWxhYmlsaXR5LCB0aHJlc2hvbGRzLmF2YWlsYWJpbGl0eUVycm9yKTtcbiAgICB9IGVsc2UgaWYgKG1ldHJpY3MuYXZhaWxhYmlsaXR5IDwgdGhyZXNob2xkcy5hdmFpbGFiaWxpdHlXYXJuaW5nKSB7XG4gICAgICB0aGlzLmNyZWF0ZUFsZXJ0KGZ1bmN0aW9uTmFtZSwgJ3dhcm5pbmcnLCAnQXZhaWxhYmlsaXR5IGJlbG93IHdhcm5pbmcgdGhyZXNob2xkJyxcbiAgICAgICAgJ2F2YWlsYWJpbGl0eScsIG1ldHJpY3MuYXZhaWxhYmlsaXR5LCB0aHJlc2hvbGRzLmF2YWlsYWJpbGl0eVdhcm5pbmcpO1xuICAgIH1cblxuICAgIC8vIFVwZGF0ZSBoZWFsdGggc3RhdHVzIGFsZXJ0c1xuICAgIGhlYWx0aFN0YXR1cy5hbGVydHMgPSBBcnJheS5mcm9tKHRoaXMuYWxlcnRzLnZhbHVlcygpKVxuICAgICAgLmZpbHRlcihhbGVydCA9PiBhbGVydC5mdW5jdGlvbk5hbWUgPT09IGZ1bmN0aW9uTmFtZSAmJiAhYWxlcnQucmVzb2x2ZWQpO1xuICB9XG5cbiAgcHJpdmF0ZSBjcmVhdGVBbGVydChcbiAgICBmdW5jdGlvbk5hbWU6IHN0cmluZyxcbiAgICB0eXBlOiAnd2FybmluZycgfCAnZXJyb3InLFxuICAgIG1lc3NhZ2U6IHN0cmluZyxcbiAgICBtZXRyaWM6IHN0cmluZyxcbiAgICB2YWx1ZTogbnVtYmVyLFxuICAgIHRocmVzaG9sZDogbnVtYmVyXG4gICk6IHZvaWQge1xuICAgIGNvbnN0IGFsZXJ0SWQgPSBgJHtmdW5jdGlvbk5hbWV9LSR7bWV0cmljfS0ke3R5cGV9YDtcbiAgICBcbiAgICAvLyBDaGVjayBpZiBhbGVydCBhbHJlYWR5IGV4aXN0c1xuICAgIGNvbnN0IGV4aXN0aW5nQWxlcnQgPSB0aGlzLmFsZXJ0cy5nZXQoYWxlcnRJZCk7XG4gICAgaWYgKGV4aXN0aW5nQWxlcnQgJiYgIWV4aXN0aW5nQWxlcnQucmVzb2x2ZWQpIHtcbiAgICAgIHJldHVybjsgLy8gRG9uJ3QgY3JlYXRlIGR1cGxpY2F0ZSBhbGVydHNcbiAgICB9XG5cbiAgICBjb25zdCBhbGVydDogQWxlcnQgPSB7XG4gICAgICBpZDogYWxlcnRJZCxcbiAgICAgIHR5cGUsXG4gICAgICBtZXNzYWdlLFxuICAgICAgdGltZXN0YW1wOiBuZXcgRGF0ZSgpLFxuICAgICAgZnVuY3Rpb25OYW1lLFxuICAgICAgbWV0cmljLFxuICAgICAgdmFsdWUsXG4gICAgICB0aHJlc2hvbGQsXG4gICAgICByZXNvbHZlZDogZmFsc2VcbiAgICB9O1xuXG4gICAgdGhpcy5hbGVydHMuc2V0KGFsZXJ0SWQsIGFsZXJ0KTtcbiAgICB0aGlzLmVtaXQoJ2FsZXJ0Q3JlYXRlZCcsIGFsZXJ0KTtcblxuICAgIHRoaXMubG9nZ2VyLndhcm4oJ0hlYWx0aCBhbGVydCBjcmVhdGVkJywge1xuICAgICAgZnVuY3Rpb25OYW1lLFxuICAgICAgdHlwZSxcbiAgICAgIG1lc3NhZ2UsXG4gICAgICBtZXRyaWMsXG4gICAgICB2YWx1ZSxcbiAgICAgIHRocmVzaG9sZFxuICAgIH0pO1xuICB9XG5cbiAgcHJpdmF0ZSBhc3luYyBoYW5kbGVSb2xsYmFja1JlY29tbWVuZGF0aW9uKGZ1bmN0aW9uTmFtZTogc3RyaW5nLCB2YWxpZGF0aW9uUmVzdWx0OiBWYWxpZGF0aW9uUmVzdWx0KTogUHJvbWlzZTx2b2lkPiB7XG4gICAgaWYgKCF0aGlzLmNvbmZpZy5hdXRvUm9sbGJhY2tFbmFibGVkKSB7XG4gICAgICB0aGlzLmxvZ2dlci5pbmZvKCdBdXRvLXJvbGxiYWNrIGRpc2FibGVkLCBza2lwcGluZyBhdXRvbWF0aWMgcm9sbGJhY2snLCB7IGZ1bmN0aW9uTmFtZSB9KTtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICB0aGlzLmxvZ2dlci53YXJuKCdJbml0aWF0aW5nIGF1dG9tYXRpYyByb2xsYmFjayBkdWUgdG8gaGVhbHRoIGNoZWNrIGZhaWx1cmUnLCB7XG4gICAgICBmdW5jdGlvbk5hbWUsXG4gICAgICB2YWxpZGF0aW9uRXJyb3JzOiB2YWxpZGF0aW9uUmVzdWx0LmNoZWNrcy5maWx0ZXIoYyA9PiAhYy5zdWNjZXNzKS5tYXAoYyA9PiBjLm5hbWUpXG4gICAgfSk7XG5cbiAgICB0cnkge1xuICAgICAgLy8gVHJpZ2dlciByb2xsYmFjayB0aHJvdWdoIGhvdC1zd2FwIHNlcnZpY2VcbiAgICAgIC8vIE5vdGU6IFRoaXMgd291bGQgbmVlZCB0byBiZSBpbXBsZW1lbnRlZCBpbiB0aGUgaG90LXN3YXAgc2VydmljZVxuICAgICAgdGhpcy5lbWl0KCdhdXRvUm9sbGJhY2tUcmlnZ2VyZWQnLCB7IGZ1bmN0aW9uTmFtZSwgdmFsaWRhdGlvblJlc3VsdCB9KTtcbiAgICAgIFxuICAgICAgdGhpcy5sb2dnZXIuaW5mbygnQXV0b21hdGljIHJvbGxiYWNrIGluaXRpYXRlZCcsIHsgZnVuY3Rpb25OYW1lIH0pO1xuICAgIH0gY2F0Y2ggKGVycm9yOiBhbnkpIHtcbiAgICAgIHRoaXMubG9nZ2VyLmVycm9yKCdBdXRvbWF0aWMgcm9sbGJhY2sgZmFpbGVkJywgeyBmdW5jdGlvbk5hbWUgfSwgZXJyb3IpO1xuICAgICAgXG4gICAgICAvLyBDcmVhdGUgY3JpdGljYWwgYWxlcnRcbiAgICAgIHRoaXMuY3JlYXRlQWxlcnQoXG4gICAgICAgIGZ1bmN0aW9uTmFtZSxcbiAgICAgICAgJ2Vycm9yJyxcbiAgICAgICAgYEF1dG9tYXRpYyByb2xsYmFjayBmYWlsZWQ6ICR7ZXJyb3IubWVzc2FnZX1gLFxuICAgICAgICAncm9sbGJhY2snLFxuICAgICAgICAwLFxuICAgICAgICAwXG4gICAgICApO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgcHJvY2Vzc1ZhbGlkYXRpb25SZXN1bHQocmVzdWx0OiBWYWxpZGF0aW9uUmVzdWx0KTogdm9pZCB7XG4gICAgdGhpcy51cGRhdGVGdW5jdGlvbkhlYWx0aChyZXN1bHQuZnVuY3Rpb25OYW1lLCByZXN1bHQpO1xuICB9XG5cbiAgcHJpdmF0ZSBwcm9jZXNzU3dhcEV2ZW50KHN3YXBFdmVudDogU3dhcEV2ZW50KTogdm9pZCB7XG4gICAgLy8gUmVzZXQgaGVhbHRoIHN0YXR1cyBhZnRlciBzdWNjZXNzZnVsIHN3YXBcbiAgICBpZiAoc3dhcEV2ZW50LnN1Y2Nlc3MpIHtcbiAgICAgIGNvbnN0IGhlYWx0aFN0YXR1cyA9IHRoaXMuZnVuY3Rpb25IZWFsdGhTdGF0dXNlcy5nZXQoc3dhcEV2ZW50LmZ1bmN0aW9uTmFtZSk7XG4gICAgICBpZiAoaGVhbHRoU3RhdHVzKSB7XG4gICAgICAgIGhlYWx0aFN0YXR1cy5jb25zZWN1dGl2ZUZhaWx1cmVzID0gMDtcbiAgICAgICAgaGVhbHRoU3RhdHVzLnN0YXR1cyA9ICdoZWFsdGh5JztcbiAgICAgICAgdGhpcy5mdW5jdGlvbkhlYWx0aFN0YXR1c2VzLnNldChzd2FwRXZlbnQuZnVuY3Rpb25OYW1lLCBoZWFsdGhTdGF0dXMpO1xuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgcHJvY2Vzc0RlcGxveW1lbnRTdGF0dXMoc3RhdHVzOiBEZXBsb3ltZW50U3RhdHVzKTogdm9pZCB7XG4gICAgLy8gVXBkYXRlIGhlYWx0aCBzdGF0dXMgYmFzZWQgb24gZGVwbG95bWVudCBzdGF0dXNcbiAgICBjb25zdCBoZWFsdGhTdGF0dXMgPSB0aGlzLmZ1bmN0aW9uSGVhbHRoU3RhdHVzZXMuZ2V0KHN0YXR1cy5mdW5jdGlvbk5hbWUpO1xuICAgIGlmIChoZWFsdGhTdGF0dXMpIHtcbiAgICAgIHN3aXRjaCAoc3RhdHVzLnN0YXR1cykge1xuICAgICAgICBjYXNlICdoZWFsdGh5JzpcbiAgICAgICAgICBoZWFsdGhTdGF0dXMuc3RhdHVzID0gJ2hlYWx0aHknO1xuICAgICAgICAgIGhlYWx0aFN0YXR1cy5jb25zZWN1dGl2ZUZhaWx1cmVzID0gMDtcbiAgICAgICAgICBicmVhaztcbiAgICAgICAgY2FzZSAndW5oZWFsdGh5JzpcbiAgICAgICAgY2FzZSAnZmFpbGVkJzpcbiAgICAgICAgICBoZWFsdGhTdGF0dXMuc3RhdHVzID0gJ2Vycm9yJztcbiAgICAgICAgICBoZWFsdGhTdGF0dXMuY29uc2VjdXRpdmVGYWlsdXJlcysrO1xuICAgICAgICAgIGJyZWFrO1xuICAgICAgICBjYXNlICd2YWxpZGF0aW5nJzpcbiAgICAgICAgY2FzZSAnZGVwbG95aW5nJzpcbiAgICAgICAgICAvLyBLZWVwIGN1cnJlbnQgc3RhdHVzIGR1cmluZyB2YWxpZGF0aW9uL2RlcGxveW1lbnRcbiAgICAgICAgICBicmVhaztcbiAgICAgIH1cbiAgICAgIHRoaXMuZnVuY3Rpb25IZWFsdGhTdGF0dXNlcy5zZXQoc3RhdHVzLmZ1bmN0aW9uTmFtZSwgaGVhbHRoU3RhdHVzKTtcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIGdlbmVyYXRlTW9uaXRvcmluZ1JlcG9ydCgpOiBNb25pdG9yaW5nUmVwb3J0IHtcbiAgICBjb25zdCBmdW5jdGlvblN0YXR1c2VzID0gQXJyYXkuZnJvbSh0aGlzLmZ1bmN0aW9uSGVhbHRoU3RhdHVzZXMudmFsdWVzKCkpO1xuICAgIGNvbnN0IGFjdGl2ZUFsZXJ0cyA9IEFycmF5LmZyb20odGhpcy5hbGVydHMudmFsdWVzKCkpLmZpbHRlcihhbGVydCA9PiAhYWxlcnQucmVzb2x2ZWQpO1xuXG4gICAgY29uc3QgaGVhbHRoeUNvdW50ID0gZnVuY3Rpb25TdGF0dXNlcy5maWx0ZXIocyA9PiBzLnN0YXR1cyA9PT0gJ2hlYWx0aHknKS5sZW5ndGg7XG4gICAgY29uc3Qgd2FybmluZ0NvdW50ID0gZnVuY3Rpb25TdGF0dXNlcy5maWx0ZXIocyA9PiBzLnN0YXR1cyA9PT0gJ3dhcm5pbmcnKS5sZW5ndGg7XG4gICAgY29uc3QgZXJyb3JDb3VudCA9IGZ1bmN0aW9uU3RhdHVzZXMuZmlsdGVyKHMgPT4gcy5zdGF0dXMgPT09ICdlcnJvcicpLmxlbmd0aDtcbiAgICBjb25zdCB1bmtub3duQ291bnQgPSBmdW5jdGlvblN0YXR1c2VzLmZpbHRlcihzID0+IHMuc3RhdHVzID09PSAndW5rbm93bicpLmxlbmd0aDtcblxuICAgIGxldCBvdmVyYWxsSGVhbHRoOiAnaGVhbHRoeScgfCAnd2FybmluZycgfCAnZXJyb3InID0gJ2hlYWx0aHknO1xuICAgIGlmIChlcnJvckNvdW50ID4gMCkge1xuICAgICAgb3ZlcmFsbEhlYWx0aCA9ICdlcnJvcic7XG4gICAgfSBlbHNlIGlmICh3YXJuaW5nQ291bnQgPiAwKSB7XG4gICAgICBvdmVyYWxsSGVhbHRoID0gJ3dhcm5pbmcnO1xuICAgIH1cblxuICAgIHJldHVybiB7XG4gICAgICB0aW1lc3RhbXA6IG5ldyBEYXRlKCksXG4gICAgICB0b3RhbEZ1bmN0aW9uczogZnVuY3Rpb25TdGF0dXNlcy5sZW5ndGgsXG4gICAgICBoZWFsdGh5RnVuY3Rpb25zOiBoZWFsdGh5Q291bnQsXG4gICAgICB3YXJuaW5nRnVuY3Rpb25zOiB3YXJuaW5nQ291bnQsXG4gICAgICBlcnJvckZ1bmN0aW9uczogZXJyb3JDb3VudCxcbiAgICAgIHVua25vd25GdW5jdGlvbnM6IHVua25vd25Db3VudCxcbiAgICAgIG92ZXJhbGxIZWFsdGgsXG4gICAgICBmdW5jdGlvblN0YXR1c2VzLFxuICAgICAgYWN0aXZlQWxlcnRzXG4gICAgfTtcbiAgfVxuXG4gIHByaXZhdGUgY2xlYW51cEhpc3RvcnkoKTogdm9pZCB7XG4gICAgY29uc3QgY3V0b2ZmVGltZSA9IERhdGUubm93KCkgLSB0aGlzLmNvbmZpZy5yZXRlbnRpb25QZXJpb2Q7XG4gICAgdGhpcy5tb25pdG9yaW5nSGlzdG9yeSA9IHRoaXMubW9uaXRvcmluZ0hpc3RvcnkuZmlsdGVyKFxuICAgICAgcmVwb3J0ID0+IHJlcG9ydC50aW1lc3RhbXAuZ2V0VGltZSgpID4gY3V0b2ZmVGltZVxuICAgICk7XG5cbiAgICAvLyBDbGVhbiB1cCByZXNvbHZlZCBhbGVydHMgb2xkZXIgdGhhbiByZXRlbnRpb24gcGVyaW9kXG4gICAgZm9yIChjb25zdCBbYWxlcnRJZCwgYWxlcnRdIG9mIHRoaXMuYWxlcnRzKSB7XG4gICAgICBpZiAoYWxlcnQucmVzb2x2ZWQgJiYgYWxlcnQudGltZXN0YW1wLmdldFRpbWUoKSA8IGN1dG9mZlRpbWUpIHtcbiAgICAgICAgdGhpcy5hbGVydHMuZGVsZXRlKGFsZXJ0SWQpO1xuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBHZXQgY3VycmVudCBoZWFsdGggc3RhdHVzIGZvciBhbGwgZnVuY3Rpb25zXG4gICAqL1xuICBnZXRIZWFsdGhTdGF0dXNlcygpOiBIZWFsdGhTdGF0dXNbXSB7XG4gICAgcmV0dXJuIEFycmF5LmZyb20odGhpcy5mdW5jdGlvbkhlYWx0aFN0YXR1c2VzLnZhbHVlcygpKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXQgaGVhbHRoIHN0YXR1cyBmb3IgYSBzcGVjaWZpYyBmdW5jdGlvblxuICAgKi9cbiAgZ2V0RnVuY3Rpb25IZWFsdGgoZnVuY3Rpb25OYW1lOiBzdHJpbmcpOiBIZWFsdGhTdGF0dXMgfCB1bmRlZmluZWQge1xuICAgIHJldHVybiB0aGlzLmZ1bmN0aW9uSGVhbHRoU3RhdHVzZXMuZ2V0KGZ1bmN0aW9uTmFtZSk7XG4gIH1cblxuICAvKipcbiAgICogR2V0IGFjdGl2ZSBhbGVydHNcbiAgICovXG4gIGdldEFjdGl2ZUFsZXJ0cygpOiBBbGVydFtdIHtcbiAgICByZXR1cm4gQXJyYXkuZnJvbSh0aGlzLmFsZXJ0cy52YWx1ZXMoKSkuZmlsdGVyKGFsZXJ0ID0+ICFhbGVydC5yZXNvbHZlZCk7XG4gIH1cblxuICAvKipcbiAgICogR2V0IGFsbCBhbGVydHMgKGluY2x1ZGluZyByZXNvbHZlZClcbiAgICovXG4gIGdldEFsbEFsZXJ0cygpOiBBbGVydFtdIHtcbiAgICByZXR1cm4gQXJyYXkuZnJvbSh0aGlzLmFsZXJ0cy52YWx1ZXMoKSk7XG4gIH1cblxuICAvKipcbiAgICogUmVzb2x2ZSBhbiBhbGVydFxuICAgKi9cbiAgcmVzb2x2ZUFsZXJ0KGFsZXJ0SWQ6IHN0cmluZyk6IGJvb2xlYW4ge1xuICAgIGNvbnN0IGFsZXJ0ID0gdGhpcy5hbGVydHMuZ2V0KGFsZXJ0SWQpO1xuICAgIGlmIChhbGVydCkge1xuICAgICAgYWxlcnQucmVzb2x2ZWQgPSB0cnVlO1xuICAgICAgdGhpcy5lbWl0KCdhbGVydFJlc29sdmVkJywgYWxlcnQpO1xuICAgICAgcmV0dXJuIHRydWU7XG4gICAgfVxuICAgIHJldHVybiBmYWxzZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXQgbW9uaXRvcmluZyBoaXN0b3J5XG4gICAqL1xuICBnZXRNb25pdG9yaW5nSGlzdG9yeShsaW1pdD86IG51bWJlcik6IE1vbml0b3JpbmdSZXBvcnRbXSB7XG4gICAgY29uc3QgaGlzdG9yeSA9IFsuLi50aGlzLm1vbml0b3JpbmdIaXN0b3J5XS5yZXZlcnNlKCk7IC8vIE1vc3QgcmVjZW50IGZpcnN0XG4gICAgcmV0dXJuIGxpbWl0ID8gaGlzdG9yeS5zbGljZSgwLCBsaW1pdCkgOiBoaXN0b3J5O1xuICB9XG5cbiAgLyoqXG4gICAqIEdldCBsYXRlc3QgbW9uaXRvcmluZyByZXBvcnRcbiAgICovXG4gIGdldExhdGVzdFJlcG9ydCgpOiBNb25pdG9yaW5nUmVwb3J0IHwgdW5kZWZpbmVkIHtcbiAgICByZXR1cm4gdGhpcy5tb25pdG9yaW5nSGlzdG9yeVt0aGlzLm1vbml0b3JpbmdIaXN0b3J5Lmxlbmd0aCAtIDFdO1xuICB9XG5cbiAgLyoqXG4gICAqIENsZWFyIG1vbml0b3JpbmcgaGlzdG9yeVxuICAgKi9cbiAgY2xlYXJIaXN0b3J5KCk6IHZvaWQge1xuICAgIHRoaXMubW9uaXRvcmluZ0hpc3RvcnkubGVuZ3RoID0gMDtcbiAgICB0aGlzLmFsZXJ0cy5jbGVhcigpO1xuICAgIHRoaXMuZnVuY3Rpb25IZWFsdGhTdGF0dXNlcy5jbGVhcigpO1xuICAgIHRoaXMubG9nZ2VyLmluZm8oJ01vbml0b3JpbmcgaGlzdG9yeSBjbGVhcmVkJyk7XG4gIH1cblxuICAvKipcbiAgICogQ2hlY2sgaWYgbW9uaXRvcmluZyBpcyBhY3RpdmVcbiAgICovXG4gIGlzQWN0aXZlKCk6IGJvb2xlYW4ge1xuICAgIHJldHVybiB0aGlzLmlzTW9uaXRvcmluZztcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXQgY29uZmlndXJhdGlvblxuICAgKi9cbiAgZ2V0Q29uZmlnKCk6IEhlYWx0aE1vbml0b3JDb25maWcge1xuICAgIHJldHVybiB7IC4uLnRoaXMuY29uZmlnIH07XG4gIH1cblxuICAvKipcbiAgICogVXBkYXRlIGNvbmZpZ3VyYXRpb25cbiAgICovXG4gIHVwZGF0ZUNvbmZpZyhuZXdDb25maWc6IFBhcnRpYWw8SGVhbHRoTW9uaXRvckNvbmZpZz4pOiB2b2lkIHtcbiAgICB0aGlzLmNvbmZpZyA9IHsgLi4udGhpcy5jb25maWcsIC4uLm5ld0NvbmZpZyB9O1xuICAgIHRoaXMubG9nZ2VyLmluZm8oJ0hlYWx0aCBtb25pdG9yIGNvbmZpZ3VyYXRpb24gdXBkYXRlZCcsIG5ld0NvbmZpZyk7XG4gIH1cbn0iXX0=