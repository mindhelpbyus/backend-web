import { EventEmitter } from 'events';
import { HotSwapConfig, SwapEvent, SwapStatus } from './hot-swap-service';
import { ValidationConfig, ValidationResult } from './deployment-validator';
import { HealthMonitorConfig, MonitoringReport } from './deployment-health-monitor';
import { BuildManager } from './build-manager';
import { SAMLocalManager } from './sam-manager';
import { FileWatcher } from './file-watcher';
export interface HotSwapManagerConfig {
    hotSwap: Partial<HotSwapConfig>;
    validation: Partial<ValidationConfig>;
    healthMonitor: Partial<HealthMonitorConfig>;
    enableAutoSwap: boolean;
    enableHealthMonitoring: boolean;
    enableValidation: boolean;
}
export interface HotSwapManagerStatus {
    isEnabled: boolean;
    hotSwapStatus: SwapStatus;
    validationEnabled: boolean;
    healthMonitoringEnabled: boolean;
    lastMonitoringReport?: MonitoringReport;
    activeSwaps: string[];
    queuedSwaps: string[];
}
export declare class HotSwapManager extends EventEmitter {
    private config;
    private logger;
    private buildManager;
    private samManager;
    private fileWatcher;
    private hotSwapService;
    private deploymentValidator;
    private healthMonitor;
    private isInitialized;
    constructor(buildManager: BuildManager, samManager: SAMLocalManager, fileWatcher: FileWatcher, config?: Partial<HotSwapManagerConfig>);
    private mergeConfig;
    /**
     * Initialize the hot-swap manager and all its components
     */
    initialize(): Promise<void>;
    private setupEventForwarding;
    /**
     * Start the hot-swap system
     */
    start(): Promise<void>;
    /**
     * Stop the hot-swap system
     */
    stop(): Promise<void>;
    /**
     * Manually trigger hot-swap for a function
     */
    swapFunction(functionName: string): Promise<SwapEvent>;
    /**
     * Manually trigger hot-swap for multiple functions
     */
    swapFunctions(functionNames: string[]): Promise<SwapEvent[]>;
    /**
     * Validate a function deployment
     */
    validateFunction(functionName: string): Promise<ValidationResult>;
    /**
     * Get comprehensive status
     */
    getStatus(): HotSwapManagerStatus;
    /**
     * Get swap history
     */
    getSwapHistory(limit?: number): SwapEvent[];
    /**
     * Get validation history
     */
    getValidationHistory(functionName?: string, limit?: number): ValidationResult[];
    /**
     * Get health statuses
     */
    getHealthStatuses(): any[];
    /**
     * Get active alerts
     */
    getActiveAlerts(): any[];
    /**
     * Enable/disable auto-swap
     */
    setAutoSwapEnabled(enabled: boolean): Promise<void>;
    /**
     * Enable/disable health monitoring
     */
    setHealthMonitoringEnabled(enabled: boolean): Promise<void>;
    /**
     * Update configuration
     */
    updateConfig(newConfig: Partial<HotSwapManagerConfig>): void;
    /**
     * Get current configuration
     */
    getConfig(): HotSwapManagerConfig;
    /**
     * Check if the manager is initialized
     */
    isReady(): boolean;
    /**
     * Clean up resources
     */
    cleanup(): Promise<void>;
}
