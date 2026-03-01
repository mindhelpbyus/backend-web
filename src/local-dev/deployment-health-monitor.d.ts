import { EventEmitter } from 'events';
import { DeploymentValidator } from './deployment-validator';
import { HotSwapService } from './hot-swap-service';
export interface HealthMonitorConfig {
    monitoringInterval: number;
    healthCheckTimeout: number;
    maxConsecutiveFailures: number;
    autoRollbackEnabled: boolean;
    alertThresholds: AlertThresholds;
    retentionPeriod: number;
}
export interface AlertThresholds {
    responseTimeWarning: number;
    responseTimeError: number;
    errorRateWarning: number;
    errorRateError: number;
    availabilityWarning: number;
    availabilityError: number;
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
    availability: number;
    averageResponseTime: number;
    errorRate: number;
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
export declare class DeploymentHealthMonitor extends EventEmitter {
    private config;
    private logger;
    private validator;
    private hotSwapService;
    private functionHealthStatuses;
    private alerts;
    private monitoringTimer;
    private isMonitoring;
    private monitoringHistory;
    constructor(validator: DeploymentValidator, hotSwapService: HotSwapService, config: HealthMonitorConfig);
    private setupEventListeners;
    /**
     * Start health monitoring
     */
    startMonitoring(): Promise<void>;
    /**
     * Stop health monitoring
     */
    stopMonitoring(): Promise<void>;
    private performHealthCheck;
    private checkFunctionHealth;
    private updateFunctionHealth;
    private createInitialHealthStatus;
    private updateHealthMetrics;
    private checkAlertThresholds;
    private createAlert;
    private handleRollbackRecommendation;
    private processValidationResult;
    private processSwapEvent;
    private processDeploymentStatus;
    private generateMonitoringReport;
    private cleanupHistory;
    /**
     * Get current health status for all functions
     */
    getHealthStatuses(): HealthStatus[];
    /**
     * Get health status for a specific function
     */
    getFunctionHealth(functionName: string): HealthStatus | undefined;
    /**
     * Get active alerts
     */
    getActiveAlerts(): Alert[];
    /**
     * Get all alerts (including resolved)
     */
    getAllAlerts(): Alert[];
    /**
     * Resolve an alert
     */
    resolveAlert(alertId: string): boolean;
    /**
     * Get monitoring history
     */
    getMonitoringHistory(limit?: number): MonitoringReport[];
    /**
     * Get latest monitoring report
     */
    getLatestReport(): MonitoringReport | undefined;
    /**
     * Clear monitoring history
     */
    clearHistory(): void;
    /**
     * Check if monitoring is active
     */
    isActive(): boolean;
    /**
     * Get configuration
     */
    getConfig(): HealthMonitorConfig;
    /**
     * Update configuration
     */
    updateConfig(newConfig: Partial<HealthMonitorConfig>): void;
}
