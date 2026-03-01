"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.HotSwapManager = void 0;
const events_1 = require("events");
const hot_swap_service_1 = require("./hot-swap-service");
const deployment_validator_1 = require("./deployment-validator");
const deployment_health_monitor_1 = require("./deployment-health-monitor");
const config_manager_1 = require("./config-manager");
const logger_1 = require("../../shared/logger");
class HotSwapManager extends events_1.EventEmitter {
    constructor(buildManager, samManager, fileWatcher, config) {
        super();
        this.logger = (0, logger_1.createLogger)('hot-swap-manager');
        this.isInitialized = false;
        this.buildManager = buildManager;
        this.samManager = samManager;
        this.fileWatcher = fileWatcher;
        // Load configuration
        const appConfig = config_manager_1.configManager.loadConfig();
        this.config = this.mergeConfig(config);
        this.logger.info('Hot-swap manager created', {
            enableAutoSwap: this.config.enableAutoSwap,
            enableHealthMonitoring: this.config.enableHealthMonitoring,
            enableValidation: this.config.enableValidation
        });
    }
    mergeConfig(userConfig) {
        const defaultConfig = {
            hotSwap: {
                debounceMs: 2000,
                maxRetries: 3,
                rollbackOnFailure: true,
                healthCheckTimeout: 10000,
                enableBatchSwap: true,
                batchTimeoutMs: 5000
            },
            validation: {
                healthCheckTimeout: 10000,
                maxRetries: 3,
                retryDelay: 1000,
                enableSchemaValidation: true,
                enablePerformanceValidation: true,
                performanceThresholds: {
                    maxResponseTime: 5000,
                    maxMemoryUsage: 512 * 1024 * 1024, // 512MB
                    maxCpuUsage: 80, // 80%
                    minSuccessRate: 95 // 95%
                },
                customHealthChecks: []
            },
            healthMonitor: {
                monitoringInterval: 30000, // 30 seconds
                healthCheckTimeout: 10000,
                maxConsecutiveFailures: 3,
                autoRollbackEnabled: true,
                alertThresholds: {
                    responseTimeWarning: 3000,
                    responseTimeError: 5000,
                    errorRateWarning: 5, // 5%
                    errorRateError: 10, // 10%
                    availabilityWarning: 98, // 98%
                    availabilityError: 95 // 95%
                },
                retentionPeriod: 24 * 60 * 60 * 1000 // 24 hours
            },
            enableAutoSwap: true,
            enableHealthMonitoring: true,
            enableValidation: true
        };
        return {
            ...defaultConfig,
            ...userConfig,
            hotSwap: { ...defaultConfig.hotSwap, ...userConfig === null || userConfig === void 0 ? void 0 : userConfig.hotSwap },
            validation: { ...defaultConfig.validation, ...userConfig === null || userConfig === void 0 ? void 0 : userConfig.validation },
            healthMonitor: { ...defaultConfig.healthMonitor, ...userConfig === null || userConfig === void 0 ? void 0 : userConfig.healthMonitor }
        };
    }
    /**
     * Initialize the hot-swap manager and all its components
     */
    async initialize() {
        if (this.isInitialized) {
            this.logger.warn('Hot-swap manager is already initialized');
            return;
        }
        this.logger.info('Initializing hot-swap manager...');
        try {
            // Initialize deployment validator
            if (this.config.enableValidation) {
                this.deploymentValidator = new deployment_validator_1.DeploymentValidator(this.samManager, this.config.validation);
                this.logger.info('Deployment validator initialized');
            }
            // Initialize hot-swap service
            const hotSwapConfig = {
                samManager: this.samManager,
                buildManager: this.buildManager,
                fileWatcher: this.fileWatcher,
                ...this.config.hotSwap
            };
            this.hotSwapService = new hot_swap_service_1.HotSwapService(hotSwapConfig);
            this.logger.info('Hot-swap service initialized');
            // Initialize health monitor
            if (this.config.enableHealthMonitoring && this.deploymentValidator) {
                this.healthMonitor = new deployment_health_monitor_1.DeploymentHealthMonitor(this.deploymentValidator, this.hotSwapService, this.config.healthMonitor);
                this.logger.info('Health monitor initialized');
            }
            // Set up event forwarding
            this.setupEventForwarding();
            this.isInitialized = true;
            this.emit('initialized');
            this.logger.info('Hot-swap manager initialized successfully');
        }
        catch (error) {
            this.logger.error('Failed to initialize hot-swap manager', {}, error);
            throw error;
        }
    }
    setupEventForwarding() {
        // Forward hot-swap events
        this.hotSwapService.on('swapStarted', (event) => {
            this.emit('swapStarted', event);
        });
        this.hotSwapService.on('swapCompleted', (event) => {
            this.emit('swapCompleted', event);
        });
        this.hotSwapService.on('enabled', () => {
            this.emit('hotSwapEnabled');
        });
        this.hotSwapService.on('disabled', () => {
            this.emit('hotSwapDisabled');
        });
        // Forward validation events
        if (this.deploymentValidator) {
            this.deploymentValidator.on('validationCompleted', (result) => {
                this.emit('validationCompleted', result);
            });
            this.deploymentValidator.on('rollbackRecommended', (event) => {
                this.emit('rollbackRecommended', event);
            });
        }
        // Forward health monitoring events
        if (this.healthMonitor) {
            this.healthMonitor.on('healthCheckCompleted', (report) => {
                this.emit('healthCheckCompleted', report);
            });
            this.healthMonitor.on('alertCreated', (alert) => {
                this.emit('alertCreated', alert);
            });
            this.healthMonitor.on('autoRollbackTriggered', (event) => {
                this.emit('autoRollbackTriggered', event);
            });
        }
    }
    /**
     * Start the hot-swap system
     */
    async start() {
        if (!this.isInitialized) {
            throw new Error('Hot-swap manager must be initialized before starting');
        }
        this.logger.info('Starting hot-swap system...');
        try {
            // Start hot-swap service if auto-swap is enabled
            if (this.config.enableAutoSwap) {
                await this.hotSwapService.enable();
                this.logger.info('Hot-swap service started');
            }
            // Start health monitoring if enabled
            if (this.config.enableHealthMonitoring && this.healthMonitor) {
                await this.healthMonitor.startMonitoring();
                this.logger.info('Health monitoring started');
            }
            this.emit('started');
            this.logger.info('Hot-swap system started successfully');
        }
        catch (error) {
            this.logger.error('Failed to start hot-swap system', {}, error);
            throw error;
        }
    }
    /**
     * Stop the hot-swap system
     */
    async stop() {
        this.logger.info('Stopping hot-swap system...');
        try {
            // Stop health monitoring
            if (this.healthMonitor) {
                await this.healthMonitor.stopMonitoring();
                this.logger.info('Health monitoring stopped');
            }
            // Stop hot-swap service
            if (this.hotSwapService) {
                await this.hotSwapService.disable();
                this.logger.info('Hot-swap service stopped');
            }
            this.emit('stopped');
            this.logger.info('Hot-swap system stopped successfully');
        }
        catch (error) {
            this.logger.error('Failed to stop hot-swap system', {}, error);
            throw error;
        }
    }
    /**
     * Manually trigger hot-swap for a function
     */
    async swapFunction(functionName) {
        if (!this.isInitialized || !this.hotSwapService) {
            throw new Error('Hot-swap service is not available');
        }
        this.logger.info('Manual hot-swap requested', { functionName });
        return this.hotSwapService.swapFunction(functionName);
    }
    /**
     * Manually trigger hot-swap for multiple functions
     */
    async swapFunctions(functionNames) {
        if (!this.isInitialized || !this.hotSwapService) {
            throw new Error('Hot-swap service is not available');
        }
        this.logger.info('Manual batch hot-swap requested', {
            functionNames,
            count: functionNames.length
        });
        return this.hotSwapService.swapFunctions(functionNames);
    }
    /**
     * Validate a function deployment
     */
    async validateFunction(functionName) {
        if (!this.deploymentValidator) {
            throw new Error('Deployment validator is not available');
        }
        this.logger.info('Manual validation requested', { functionName });
        return this.deploymentValidator.validateDeployment(functionName);
    }
    /**
     * Get comprehensive status
     */
    getStatus() {
        var _a, _b;
        const hotSwapStatus = ((_a = this.hotSwapService) === null || _a === void 0 ? void 0 : _a.getStatus()) || {
            isEnabled: false,
            activeSwaps: [],
            queuedSwaps: [],
            totalSwaps: 0,
            successfulSwaps: 0,
            failedSwaps: 0,
            averageSwapTime: 0
        };
        const lastMonitoringReport = (_b = this.healthMonitor) === null || _b === void 0 ? void 0 : _b.getLatestReport();
        return {
            isEnabled: this.isInitialized,
            hotSwapStatus,
            validationEnabled: this.config.enableValidation,
            healthMonitoringEnabled: this.config.enableHealthMonitoring,
            lastMonitoringReport,
            activeSwaps: hotSwapStatus.activeSwaps,
            queuedSwaps: hotSwapStatus.queuedSwaps
        };
    }
    /**
     * Get swap history
     */
    getSwapHistory(limit) {
        if (!this.hotSwapService) {
            return [];
        }
        return this.hotSwapService.getSwapHistory(limit);
    }
    /**
     * Get validation history
     */
    getValidationHistory(functionName, limit) {
        if (!this.deploymentValidator) {
            return [];
        }
        return this.deploymentValidator.getValidationHistory(functionName, limit);
    }
    /**
     * Get health statuses
     */
    getHealthStatuses() {
        if (!this.healthMonitor) {
            return [];
        }
        return this.healthMonitor.getHealthStatuses();
    }
    /**
     * Get active alerts
     */
    getActiveAlerts() {
        if (!this.healthMonitor) {
            return [];
        }
        return this.healthMonitor.getActiveAlerts();
    }
    /**
     * Enable/disable auto-swap
     */
    async setAutoSwapEnabled(enabled) {
        this.config.enableAutoSwap = enabled;
        if (enabled && this.hotSwapService) {
            await this.hotSwapService.enable();
            this.logger.info('Auto-swap enabled');
        }
        else if (!enabled && this.hotSwapService) {
            await this.hotSwapService.disable();
            this.logger.info('Auto-swap disabled');
        }
    }
    /**
     * Enable/disable health monitoring
     */
    async setHealthMonitoringEnabled(enabled) {
        this.config.enableHealthMonitoring = enabled;
        if (enabled && this.healthMonitor) {
            await this.healthMonitor.startMonitoring();
            this.logger.info('Health monitoring enabled');
        }
        else if (!enabled && this.healthMonitor) {
            await this.healthMonitor.stopMonitoring();
            this.logger.info('Health monitoring disabled');
        }
    }
    /**
     * Update configuration
     */
    updateConfig(newConfig) {
        this.config = { ...this.config, ...newConfig };
        // Update component configurations
        if (this.hotSwapService && newConfig.hotSwap) {
            this.hotSwapService.updateConfig({ ...this.hotSwapService.getConfig(), ...newConfig.hotSwap });
        }
        if (this.deploymentValidator && newConfig.validation) {
            this.deploymentValidator.updateConfig({ ...this.deploymentValidator.getConfig(), ...newConfig.validation });
        }
        if (this.healthMonitor && newConfig.healthMonitor) {
            this.healthMonitor.updateConfig({ ...this.healthMonitor.getConfig(), ...newConfig.healthMonitor });
        }
        this.logger.info('Hot-swap manager configuration updated', newConfig);
    }
    /**
     * Get current configuration
     */
    getConfig() {
        return { ...this.config };
    }
    /**
     * Check if the manager is initialized
     */
    isReady() {
        return this.isInitialized;
    }
    /**
     * Clean up resources
     */
    async cleanup() {
        this.logger.info('Cleaning up hot-swap manager...');
        try {
            await this.stop();
            // Clear histories
            if (this.hotSwapService) {
                this.hotSwapService.clearHistory();
            }
            if (this.deploymentValidator) {
                this.deploymentValidator.clearValidationHistory();
            }
            if (this.healthMonitor) {
                this.healthMonitor.clearHistory();
            }
            this.logger.info('Hot-swap manager cleanup completed');
        }
        catch (error) {
            this.logger.error('Error during cleanup', {}, error);
            throw error;
        }
    }
}
exports.HotSwapManager = HotSwapManager;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiaG90LXN3YXAtbWFuYWdlci5qcyIsInNvdXJjZVJvb3QiOiIiLCJzb3VyY2VzIjpbImhvdC1zd2FwLW1hbmFnZXIudHMiXSwibmFtZXMiOltdLCJtYXBwaW5ncyI6Ijs7O0FBQUEsbUNBQXNDO0FBQ3RDLHlEQUEwRjtBQUMxRixpRUFBaUc7QUFDakcsMkVBQTZHO0FBSTdHLHFEQUFpRDtBQUNqRCxnREFBbUQ7QUFxQm5ELE1BQWEsY0FBZSxTQUFRLHFCQUFZO0lBVzlDLFlBQ0UsWUFBMEIsRUFDMUIsVUFBMkIsRUFDM0IsV0FBd0IsRUFDeEIsTUFBc0M7UUFFdEMsS0FBSyxFQUFFLENBQUM7UUFmRixXQUFNLEdBQUcsSUFBQSxxQkFBWSxFQUFDLGtCQUFrQixDQUFDLENBQUM7UUFPMUMsa0JBQWEsR0FBRyxLQUFLLENBQUM7UUFVNUIsSUFBSSxDQUFDLFlBQVksR0FBRyxZQUFZLENBQUM7UUFDakMsSUFBSSxDQUFDLFVBQVUsR0FBRyxVQUFVLENBQUM7UUFDN0IsSUFBSSxDQUFDLFdBQVcsR0FBRyxXQUFXLENBQUM7UUFFL0IscUJBQXFCO1FBQ3JCLE1BQU0sU0FBUyxHQUFHLDhCQUFhLENBQUMsVUFBVSxFQUFFLENBQUM7UUFDN0MsSUFBSSxDQUFDLE1BQU0sR0FBRyxJQUFJLENBQUMsV0FBVyxDQUFDLE1BQU0sQ0FBQyxDQUFDO1FBRXZDLElBQUksQ0FBQyxNQUFNLENBQUMsSUFBSSxDQUFDLDBCQUEwQixFQUFFO1lBQzNDLGNBQWMsRUFBRSxJQUFJLENBQUMsTUFBTSxDQUFDLGNBQWM7WUFDMUMsc0JBQXNCLEVBQUUsSUFBSSxDQUFDLE1BQU0sQ0FBQyxzQkFBc0I7WUFDMUQsZ0JBQWdCLEVBQUUsSUFBSSxDQUFDLE1BQU0sQ0FBQyxnQkFBZ0I7U0FDL0MsQ0FBQyxDQUFDO0lBQ0wsQ0FBQztJQUVPLFdBQVcsQ0FBQyxVQUEwQztRQUM1RCxNQUFNLGFBQWEsR0FBeUI7WUFDMUMsT0FBTyxFQUFFO2dCQUNQLFVBQVUsRUFBRSxJQUFJO2dCQUNoQixVQUFVLEVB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aW1wb3J0IHsgRXZlbnRFbWl0dGVyIH0gZnJvbSAnZXZlbnRzJztcbmltcG9ydCB7IEhvdFN3YXBTZXJ2aWNlLCBIb3RTd2FwQ29uZmlnLCBTd2FwRXZlbnQsIFN3YXBTdGF0dXMgfSBmcm9tICcuL2hvdC1zd2FwLXNlcnZpY2UnO1xuaW1wb3J0IHsgRGVwbG95bWVudFZhbGlkYXRvciwgVmFsaWRhdGlvbkNvbmZpZywgVmFsaWRhdGlvblJlc3VsdCB9IGZyb20gJy4vZGVwbG95bWVudC12YWxpZGF0b3InO1xuaW1wb3J0IHsgRGVwbG95bWVudEhlYWx0aE1vbml0b3IsIEhlYWx0aE1vbml0b3JDb25maWcsIE1vbml0b3JpbmdSZXBvcnQgfSBmcm9tICcuL2RlcGxveW1lbnQtaGVhbHRoLW1vbml0b3InO1xuaW1wb3J0IHsgQnVpbGRNYW5hZ2VyIH0gZnJvbSAnLi9idWlsZC1tYW5hZ2VyJztcbmltcG9ydCB7IFNBTUxvY2FsTWFuYWdlciB9IGZyb20gJy4vc2FtLW1hbmFnZXInO1xuaW1wb3J0IHsgRmlsZVdhdGNoZXIgfSBmcm9tICcuL2ZpbGUtd2F0Y2hlcic7XG5pbXBvcnQgeyBjb25maWdNYW5hZ2VyIH0gZnJvbSAnLi9jb25maWctbWFuYWdlcic7XG5pbXBvcnQgeyBjcmVhdGVMb2dnZXIgfSBmcm9tICcuLi8uLi9zaGFyZWQvbG9nZ2VyJztcblxuZXhwb3J0IGludGVyZmFjZSBIb3RTd2FwTWFuYWdlckNvbmZpZyB7XG4gIGhvdFN3YXA6IFBhcnRpYWw8SG90U3dhcENvbmZpZz47XG4gIHZhbGlkYXRpb246IFBhcnRpYWw8VmFsaWRhdGlvbkNvbmZpZz47XG4gIGhlYWx0aE1vbml0b3I6IFBhcnRpYWw8SGVhbHRoTW9uaXRvckNvbmZpZz47XG4gIGVuYWJsZUF1dG9Td2FwOiBib29sZWFuO1xuICBlbmFibGVIZWFsdGhNb25pdG9yaW5nOiBib29sZWFuO1xuICBlbmFibGVWYWxpZGF0aW9uOiBib29sZWFuO1xufVxuXG5leHBvcnQgaW50ZXJmYWNlIEhvdFN3YXBNYW5hZ2VyU3RhdHVzIHtcbiAgaXNFbmFibGVkOiBib29sZWFuO1xuICBob3RTd2FwU3RhdHVzOiBTd2FwU3RhdHVzO1xuICB2YWxpZGF0aW9uRW5hYmxlZDogYm9vbGVhbjtcbiAgaGVhbHRoTW9uaXRvcmluZ0VuYWJsZWQ6IGJvb2xlYW47XG4gIGxhc3RNb25pdG9yaW5nUmVwb3J0PzogTW9uaXRvcmluZ1JlcG9ydDtcbiAgYWN0aXZlU3dhcHM6IHN0cmluZ1tdO1xuICBxdWV1ZWRTd2Fwczogc3RyaW5nW107XG59XG5cbmV4cG9ydCBjbGFzcyBIb3RTd2FwTWFuYWdlciBleHRlbmRzIEV2ZW50RW1pdHRlciB7XG4gIHByaXZhdGUgY29uZmlnOiBIb3RTd2FwTWFuYWdlckNvbmZpZztcbiAgcHJpdmF0ZSBsb2dnZXIgPSBjcmVhdGVMb2dnZXIoJ2hvdC1zd2FwLW1hbmFnZXInKTtcbiAgcHJpdmF0ZSBidWlsZE1hbmFnZXI6IEJ1aWxkTWFuYWdlcjtcbiAgcHJpdmF0ZSBzYW1NYW5hZ2VyOiBTQU1Mb2NhbE1hbmFnZXI7XG4gIHByaXZhdGUgZmlsZVdhdGNoZXI6IEZpbGVXYXRjaGVyO1xuICBwcml2YXRlIGhvdFN3YXBTZXJ2aWNlOiBIb3RTd2FwU2VydmljZTtcbiAgcHJpdmF0ZSBkZXBsb3ltZW50VmFsaWRhdG9yOiBEZXBsb3ltZW50VmFsaWRhdG9yO1xuICBwcml2YXRlIGhlYWx0aE1vbml0b3I6IERlcGxveW1lbnRIZWFsdGhNb25pdG9yO1xuICBwcml2YXRlIGlzSW5pdGlhbGl6ZWQgPSBmYWxzZTtcblxuICBjb25zdHJ1Y3RvcihcbiAgICBidWlsZE1hbmFnZXI6IEJ1aWxkTWFuYWdlcixcbiAgICBzYW1NYW5hZ2VyOiBTQU1Mb2NhbE1hbmFnZXIsXG4gICAgZmlsZVdhdGNoZXI6IEZpbGVXYXRjaGVyLFxuICAgIGNvbmZpZz86IFBhcnRpYWw8SG90U3dhcE1hbmFnZXJDb25maWc+XG4gICkge1xuICAgIHN1cGVyKCk7XG4gICAgXG4gICAgdGhpcy5idWlsZE1hbmFnZXIgPSBidWlsZE1hbmFnZXI7XG4gICAgdGhpcy5zYW1NYW5hZ2VyID0gc2FtTWFuYWdlcjtcbiAgICB0aGlzLmZpbGVXYXRjaGVyID0gZmlsZVdhdGNoZXI7XG4gICAgXG4gICAgLy8gTG9hZCBjb25maWd1cmF0aW9uXG4gICAgY29uc3QgYXBwQ29uZmlnID0gY29uZmlnTWFuYWdlci5sb2FkQ29uZmlnKCk7XG4gICAgdGhpcy5jb25maWcgPSB0aGlzLm1lcmdlQ29uZmlnKGNvbmZpZyk7XG4gICAgXG4gICAgdGhpcy5sb2dnZXIuaW5mbygnSG90LXN3YXAgbWFuYWdlciBjcmVhdGVkJywge1xuICAgICAgZW5hYmxlQXV0b1N3YXA6IHRoaXMuY29uZmlnLmVuYWJsZUF1dG9Td2FwLFxuICAgICAgZW5hYmxlSGVhbHRoTW9uaXRvcmluZzogdGhpcy5jb25maWcuZW5hYmxlSGVhbHRoTW9uaXRvcmluZyxcbiAgICAgIGVuYWJsZVZhbGlkYXRpb246IHRoaXMuY29uZmlnLmVuYWJsZVZhbGlkYXRpb25cbiAgICB9KTtcbiAgfVxuXG4gIHByaXZhdGUgbWVyZ2VDb25maWcodXNlckNvbmZpZz86IFBhcnRpYWw8SG90U3dhcE1hbmFnZXJDb25maWc+KTogSG90U3dhcE1hbmFnZXJDb25maWcge1xuICAgIGNvbnN0IGRlZmF1bHRDb25maWc6IEhvdFN3YXBNYW5hZ2VyQ29uZmlnID0ge1xuICAgICAgaG90U3dhcDoge1xuICAgICAgICBkZWJvdW5jZU1zOiAyMDAwLFxuICAgICAgICBtYXhSZXRyaWVzOiAzLFxuICAgICAgICByb2xsYmFja09uRmFpbHVyZTogdHJ1ZSxcbiAgICAgICAgaGVhbHRoQ2hlY2tUaW1lb3V0OiAxMDAwMCxcbiAgICAgICAgZW5hYmxlQmF0Y2hTd2FwOiB0cnVlLFxuICAgICAgICBiYXRjaFRpbWVvdXRNczogNTAwMFxuICAgICAgfSxcbiAgICAgIHZhbGlkYXRpb246IHtcbiAgICAgICAgaGVhbHRoQ2hlY2tUaW1lb3V0OiAxMDAwMCxcbiAgICAgICAgbWF4UmV0cmllczogMyxcbiAgICAgICAgcmV0cnlEZWxheTogMTAwMCxcbiAgICAgICAgZW5hYmxlU2NoZW1hVmFsaWRhdGlvbjogdHJ1ZSxcbiAgICAgICAgZW5hYmxlUGVyZm9ybWFuY2VWYWxpZGF0aW9uOiB0cnVlLFxuICAgICAgICBwZXJmb3JtYW5jZVRocmVzaG9sZHM6IHtcbiAgICAgICAgICBtYXhSZXNwb25zZVRpbWU6IDUwMDAsXG4gICAgICAgICAgbWF4TWVtb3J5VXNhZ2U6IDUxMiAqIDEwMjQgKiAxMDI0LCAvLyA1MTJNQlxuICAgICAgICAgIG1heENwdVVzYWdlOiA4MCwgLy8gODAlXG4gICAgICAgICAgbWluU3VjY2Vzc1JhdGU6IDk1IC8vIDk1JVxuICAgICAgICB9LFxuICAgICAgICBjdXN0b21IZWFsdGhDaGVja3M6IFtdXG4gICAgICB9LFxuICAgICAgaGVhbHRoTW9uaXRvcjoge1xuICAgICAgICBtb25pdG9yaW5nSW50ZXJ2YWw6IDMwMDAwLCAvLyAzMCBzZWNvbmRzXG4gICAgICAgIGhlYWx0aENoZWNrVGltZW91dDogMTAwMDAsXG4gICAgICAgIG1heENvbnNlY3V0aXZlRmFpbHVyZXM6IDMsXG4gICAgICAgIGF1dG9Sb2xsYmFja0VuYWJsZWQ6IHRydWUsXG4gICAgICAgIGFsZXJ0VGhyZXNob2xkczoge1xuICAgICAgICAgIHJlc3BvbnNlVGltZVdhcm5pbmc6IDMwMDAsXG4gICAgICAgICAgcmVzcG9uc2VUaW1lRXJyb3I6IDUwMDAsXG4gICAgICAgICAgZXJyb3JSYXRlV2FybmluZzogNSwgLy8gNSVcbiAgICAgICAgICBlcnJvclJhdGVFcnJvcjogMTAsIC8vIDEwJVxuICAgICAgICAgIGF2YWlsYWJpbGl0eVdhcm5pbmc6IDk4LCAvLyA5OCVcbiAgICAgICAgICBhdmFpbGFiaWxpdHlFcnJvcjogOTUgLy8gOTUlXG4gICAgICAgIH0sXG4gICAgICAgIHJldGVudGlvblBlcmlvZDogMjQgKiA2MCAqIDYwICogMTAwMCAvLyAyNCBob3Vyc1xuICAgICAgfSxcbiAgICAgIGVuYWJsZUF1dG9Td2FwOiB0cnVlLFxuICAgICAgZW5hYmxlSGVhbHRoTW9uaXRvcmluZzogdHJ1ZSxcbiAgICAgIGVuYWJsZVZhbGlkYXRpb246IHRydWVcbiAgICB9O1xuXG4gICAgcmV0dXJuIHtcbiAgICAgIC4uLmRlZmF1bHRDb25maWcsXG4gICAgICAuLi51c2VyQ29uZmlnLFxuICAgICAgaG90U3dhcDogeyAuLi5kZWZhdWx0Q29uZmlnLmhvdFN3YXAsIC4uLnVzZXJDb25maWc/LmhvdFN3YXAgfSxcbiAgICAgIHZhbGlkYXRpb246IHsgLi4uZGVmYXVsdENvbmZpZy52YWxpZGF0aW9uLCAuLi51c2VyQ29uZmlnPy52YWxpZGF0aW9uIH0sXG4gICAgICBoZWFsdGhNb25pdG9yOiB7IC4uLmRlZmF1bHRDb25maWcuaGVhbHRoTW9uaXRvciwgLi4udXNlckNvbmZpZz8uaGVhbHRoTW9uaXRvciB9XG4gICAgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBJbml0aWFsaXplIHRoZSBob3Qtc3dhcCBtYW5hZ2VyIGFuZCBhbGwgaXRzIGNvbXBvbmVudHNcbiAgICovXG4gIGFzeW5jIGluaXRpYWxpemUoKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgaWYgKHRoaXMuaXNJbml0aWFsaXplZCkge1xuICAgICAgdGhpcy5sb2dnZXIud2FybignSG90LXN3YXAgbWFuYWdlciBpcyBhbHJlYWR5IGluaXRpYWxpemVkJyk7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgdGhpcy5sb2dnZXIuaW5mbygnSW5pdGlhbGl6aW5nIGhvdC1zd2FwIG1hbmFnZXIuLi4nKTtcblxuICAgIHRyeSB7XG4gICAgICAvLyBJbml0aWFsaXplIGRlcGxveW1lbnQgdmFsaWRhdG9yXG4gICAgICBpZiAodGhpcy5jb25maWcuZW5hYmxlVmFsaWRhdGlvbikge1xuICAgICAgICB0aGlzLmRlcGxveW1lbnRWYWxpZGF0b3IgPSBuZXcgRGVwbG95bWVudFZhbGlkYXRvcihcbiAgICAgICAgICB0aGlzLnNhbU1hbmFnZXIsXG4gICAgICAgICAgdGhpcy5jb25maWcudmFsaWRhdGlvbiBhcyBWYWxpZGF0aW9uQ29uZmlnXG4gICAgICAgICk7XG4gICAgICAgIHRoaXMubG9nZ2VyLmluZm8oJ0RlcGxveW1lbnQgdmFsaWRhdG9yIGluaXRpYWxpemVkJyk7XG4gICAgICB9XG5cbiAgICAgIC8vIEluaXRpYWxpemUgaG90LXN3YXAgc2VydmljZVxuICAgICAgY29uc3QgaG90U3dhcENvbmZpZzogSG90U3dhcENvbmZpZyA9IHtcbiAgICAgICAgc2FtTWFuYWdlcjogdGhpcy5zYW1NYW5hZ2VyLFxuICAgICAgICBidWlsZE1hbmFnZXI6IHRoaXMuYnVpbGRNYW5hZ2VyLFxuICAgICAgICBmaWxlV2F0Y2hlcjogdGhpcy5maWxlV2F0Y2hlcixcbiAgICAgICAgLi4udGhpcy5jb25maWcuaG90U3dhcFxuICAgICAgfSBhcyBIb3RTd2FwQ29uZmlnO1xuXG4gICAgICB0aGlzLmhvdFN3YXBTZXJ2aWNlID0gbmV3IEhvdFN3YXBTZXJ2aWNlKGhvdFN3YXBDb25maWcpO1xuICAgICAgdGhpcy5sb2dnZXIuaW5mbygnSG90LXN3YXAgc2VydmljZSBpbml0aWFsaXplZCcpO1xuXG4gICAgICAvLyBJbml0aWFsaXplIGhlYWx0aCBtb25pdG9yXG4gICAgICBpZiAodGhpcy5jb25maWcuZW5hYmxlSGVhbHRoTW9uaXRvcmluZyAmJiB0aGlzLmRlcGxveW1lbnRWYWxpZGF0b3IpIHtcbiAgICAgICAgdGhpcy5oZWFsdGhNb25pdG9yID0gbmV3IERlcGxveW1lbnRIZWFsdGhNb25pdG9yKFxuICAgICAgICAgIHRoaXMuZGVwbG95bWVudFZhbGlkYXRvcixcbiAgICAgICAgICB0aGlzLmhvdFN3YXBTZXJ2aWNlLFxuICAgICAgICAgIHRoaXMuY29uZmlnLmhlYWx0aE1vbml0b3IgYXMgSGVhbHRoTW9uaXRvckNvbmZpZ1xuICAgICAgICApO1xuICAgICAgICB0aGlzLmxvZ2dlci5pbmZvKCdIZWFsdGggbW9uaXRvciBpbml0aWFsaXplZCcpO1xuICAgICAgfVxuXG4gICAgICAvLyBTZXQgdXAgZXZlbnQgZm9yd2FyZGluZ1xuICAgICAgdGhpcy5zZXR1cEV2ZW50Rm9yd2FyZGluZygpO1xuXG4gICAgICB0aGlzLmlzSW5pdGlhbGl6ZWQgPSB0cnVlO1xuICAgICAgdGhpcy5lbWl0KCdpbml0aWFsaXplZCcpO1xuICAgICAgXG4gICAgICB0aGlzLmxvZ2dlci5pbmZvKCdIb3Qtc3dhcCBtYW5hZ2VyIGluaXRpYWxpemVkIHN1Y2Nlc3NmdWxseScpO1xuXG4gICAgfSBjYXRjaCAoZXJyb3I6IGFueSkge1xuICAgICAgdGhpcy5sb2dnZXIuZXJyb3IoJ0ZhaWxlZCB0byBpbml0aWFsaXplIGhvdC1zd2FwIG1hbmFnZXInLCB7fSwgZXJyb3IpO1xuICAgICAgdGhyb3cgZXJyb3I7XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBzZXR1cEV2ZW50Rm9yd2FyZGluZygpOiB2b2lkIHtcbiAgICAvLyBGb3J3YXJkIGhvdC1zd2FwIGV2ZW50c1xuICAgIHRoaXMuaG90U3dhcFNlcnZpY2Uub24oJ3N3YXBTdGFydGVkJywgKGV2ZW50OiBTd2FwRXZlbnQpID0+IHtcbiAgICAgIHRoaXMuZW1pdCgnc3dhcFN0YXJ0ZWQnLCBldmVudCk7XG4gICAgfSk7XG5cbiAgICB0aGlzLmhvdFN3YXBTZXJ2aWNlLm9uKCdzd2FwQ29tcGxldGVkJywgKGV2ZW50OiBTd2FwRXZlbnQpID0+IHtcbiAgICAgIHRoaXMuZW1pdCgnc3dhcENvbXBsZXRlZCcsIGV2ZW50KTtcbiAgICB9KTtcblxuICAgIHRoaXMuaG90U3dhcFNlcnZpY2Uub24oJ2VuYWJsZWQnLCAoKSA9PiB7XG4gICAgICB0aGlzLmVtaXQoJ2hvdFN3YXBFbmFibGVkJyk7XG4gICAgfSk7XG5cbiAgICB0aGlzLmhvdFN3YXBTZXJ2aWNlLm9uKCdkaXNhYmxlZCcsICgpID0+IHtcbiAgICAgIHRoaXMuZW1pdCgnaG90U3dhcERpc2FibGVkJyk7XG4gICAgfSk7XG5cbiAgICAvLyBGb3J3YXJkIHZhbGlkYXRpb24gZXZlbnRzXG4gICAgaWYgKHRoaXMuZGVwbG95bWVudFZhbGlkYXRvcikge1xuICAgICAgdGhpcy5kZXBsb3ltZW50VmFsaWRhdG9yLm9uKCd2YWxpZGF0aW9uQ29tcGxldGVkJywgKHJlc3VsdDogVmFsaWRhdGlvblJlc3VsdCkgPT4ge1xuICAgICAgICB0aGlzLmVtaXQoJ3ZhbGlkYXRpb25Db21wbGV0ZWQnLCByZXN1bHQpO1xuICAgICAgfSk7XG5cbiAgICAgIHRoaXMuZGVwbG95bWVudFZhbGlkYXRvci5vbigncm9sbGJhY2tSZWNvbW1lbmRlZCcsIChldmVudDogYW55KSA9PiB7XG4gICAgICAgIHRoaXMuZW1pdCgncm9sbGJhY2tSZWNvbW1lbmRlZCcsIGV2ZW50KTtcbiAgICAgIH0pO1xuICAgIH1cblxuICAgIC8vIEZvcndhcmQgaGVhbHRoIG1vbml0b3JpbmcgZXZlbnRzXG4gICAgaWYgKHRoaXMuaGVhbHRoTW9uaXRvcikge1xuICAgICAgdGhpcy5oZWFsdGhNb25pdG9yLm9uKCdoZWFsdGhDaGVja0NvbXBsZXRlZCcsIChyZXBvcnQ6IE1vbml0b3JpbmdSZXBvcnQpID0+IHtcbiAgICAgICAgdGhpcy5lbWl0KCdoZWFsdGhDaGVja0NvbXBsZXRlZCcsIHJlcG9ydCk7XG4gICAgICB9KTtcblxuICAgICAgdGhpcy5oZWFsdGhNb25pdG9yLm9uKCdhbGVydENyZWF0ZWQnLCAoYWxlcnQ6IGFueSkgPT4ge1xuICAgICAgICB0aGlzLmVtaXQoJ2FsZXJ0Q3JlYXRlZCcsIGFsZXJ0KTtcbiAgICAgIH0pO1xuXG4gICAgICB0aGlzLmhlYWx0aE1vbml0b3Iub24oJ2F1dG9Sb2xsYmFja1RyaWdnZXJlZCcsIChldmVudDogYW55KSA9PiB7XG4gICAgICAgIHRoaXMuZW1pdCgnYXV0b1JvbGxiYWNrVHJpZ2dlcmVkJywgZXZlbnQpO1xuICAgICAgfSk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFN0YXJ0IHRoZSBob3Qtc3dhcCBzeXN0ZW1cbiAgICovXG4gIGFzeW5jIHN0YXJ0KCk6IFByb21pc2U8dm9pZD4ge1xuICAgIGlmICghdGhpcy5pc0luaXRpYWxpemVkKSB7XG4gICAgICB0aHJvdyBuZXcgRXJyb3IoJ0hvdC1zd2FwIG1hbmFnZXIgbXVzdCBiZSBpbml0aWFsaXplZCBiZWZvcmUgc3RhcnRpbmcnKTtcbiAgICB9XG5cbiAgICB0aGlzLmxvZ2dlci5pbmZvKCdTdGFydGluZyBob3Qtc3dhcCBzeXN0ZW0uLi4nKTtcblxuICAgIHRyeSB7XG4gICAgICAvLyBTdGFydCBob3Qtc3dhcCBzZXJ2aWNlIGlmIGF1dG8tc3dhcCBpcyBlbmFibGVkXG4gICAgICBpZiAodGhpcy5jb25maWcuZW5hYmxlQXV0b1N3YXApIHtcbiAgICAgICAgYXdhaXQgdGhpcy5ob3RTd2FwU2VydmljZS5lbmFibGUoKTtcbiAgICAgICAgdGhpcy5sb2dnZXIuaW5mbygnSG90LXN3YXAgc2VydmljZSBzdGFydGVkJyk7XG4gICAgICB9XG5cbiAgICAgIC8vIFN0YXJ0IGhlYWx0aCBtb25pdG9yaW5nIGlmIGVuYWJsZWRcbiAgICAgIGlmICh0aGlzLmNvbmZpZy5lbmFibGVIZWFsdGhNb25pdG9yaW5nICYmIHRoaXMuaGVhbHRoTW9uaXRvcikge1xuICAgICAgICBhd2FpdCB0aGlzLmhlYWx0aE1vbml0b3Iuc3RhcnRNb25pdG9yaW5nKCk7XG4gICAgICAgIHRoaXMubG9nZ2VyLmluZm8oJ0hlYWx0aCBtb25pdG9yaW5nIHN0YXJ0ZWQnKTtcbiAgICAgIH1cblxuICAgICAgdGhpcy5lbWl0KCdzdGFydGVkJyk7XG4gICAgICB0aGlzLmxvZ2dlci5pbmZvKCdIb3Qtc3dhcCBzeXN0ZW0gc3RhcnRlZCBzdWNjZXNzZnVsbHknKTtcblxuICAgIH0gY2F0Y2ggKGVycm9yOiBhbnkpIHtcbiAgICAgIHRoaXMubG9nZ2VyLmVycm9yKCdGYWlsZWQgdG8gc3RhcnQgaG90LXN3YXAgc3lzdGVtJywge30sIGVycm9yKTtcbiAgICAgIHRocm93IGVycm9yO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBTdG9wIHRoZSBob3Qtc3dhcCBzeXN0ZW1cbiAgICovXG4gIGFzeW5jIHN0b3AoKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgdGhpcy5sb2dnZXIuaW5mbygnU3RvcHBpbmcgaG90LXN3YXAgc3lzdGVtLi4uJyk7XG5cbiAgICB0cnkge1xuICAgICAgLy8gU3RvcCBoZWFsdGggbW9uaXRvcmluZ1xuICAgICAgaWYgKHRoaXMuaGVhbHRoTW9uaXRvcikge1xuICAgICAgICBhd2FpdCB0aGlzLmhlYWx0aE1vbml0b3Iuc3RvcE1vbml0b3JpbmcoKTtcbiAgICAgICAgdGhpcy5sb2dnZXIuaW5mbygnSGVhbHRoIG1vbml0b3Jpbmcgc3RvcHBlZCcpO1xuICAgICAgfVxuXG4gICAgICAvLyBTdG9wIGhvdC1zd2FwIHNlcnZpY2VcbiAgICAgIGlmICh0aGlzLmhvdFN3YXBTZXJ2aWNlKSB7XG4gICAgICAgIGF3YWl0IHRoaXMuaG90U3dhcFNlcnZpY2UuZGlzYWJsZSgpO1xuICAgICAgICB0aGlzLmxvZ2dlci5pbmZvKCdIb3Qtc3dhcCBzZXJ2aWNlIHN0b3BwZWQnKTtcbiAgICAgIH1cblxuICAgICAgdGhpcy5lbWl0KCdzdG9wcGVkJyk7XG4gICAgICB0aGlzLmxvZ2dlci5pbmZvKCdIb3Qtc3dhcCBzeXN0ZW0gc3RvcHBlZCBzdWNjZXNzZnVsbHknKTtcblxuICAgIH0gY2F0Y2ggKGVycm9yOiBhbnkpIHtcbiAgICAgIHRoaXMubG9nZ2VyLmVycm9yKCdGYWlsZWQgdG8gc3RvcCBob3Qtc3dhcCBzeXN0ZW0nLCB7fSwgZXJyb3IpO1xuICAgICAgdGhyb3cgZXJyb3I7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIE1hbnVhbGx5IHRyaWdnZXIgaG90LXN3YXAgZm9yIGEgZnVuY3Rpb25cbiAgICovXG4gIGFzeW5jIHN3YXBGdW5jdGlvbihmdW5jdGlvbk5hbWU6IHN0cmluZyk6IFByb21pc2U8U3dhcEV2ZW50PiB7XG4gICAgaWYgKCF0aGlzLmlzSW5pdGlhbGl6ZWQgfHwgIXRoaXMuaG90U3dhcFNlcnZpY2UpIHtcbiAgICAgIHRocm93IG5ldyBFcnJvcignSG90LXN3YXAgc2VydmljZSBpcyBub3QgYXZhaWxhYmxlJyk7XG4gICAgfVxuXG4gICAgdGhpcy5sb2dnZXIuaW5mbygnTWFudWFsIGhvdC1zd2FwIHJlcXVlc3RlZCcsIHsgZnVuY3Rpb25OYW1lIH0pO1xuICAgIHJldHVybiB0aGlzLmhvdFN3YXBTZXJ2aWNlLnN3YXBGdW5jdGlvbihmdW5jdGlvbk5hbWUpO1xuICB9XG5cbiAgLyoqXG4gICAqIE1hbnVhbGx5IHRyaWdnZXIgaG90LXN3YXAgZm9yIG11bHRpcGxlIGZ1bmN0aW9uc1xuICAgKi9cbiAgYXN5bmMgc3dhcEZ1bmN0aW9ucyhmdW5jdGlvbk5hbWVzOiBzdHJpbmdbXSk6IFByb21pc2U8U3dhcEV2ZW50W10+IHtcbiAgICBpZiAoIXRoaXMuaXNJbml0aWFsaXplZCB8fCAhdGhpcy5ob3RTd2FwU2VydmljZSkge1xuICAgICAgdGhyb3cgbmV3IEVycm9yKCdIb3Qtc3dhcCBzZXJ2aWNlIGlzIG5vdCBhdmFpbGFibGUnKTtcbiAgICB9XG5cbiAgICB0aGlzLmxvZ2dlci5pbmZvKCdNYW51YWwgYmF0Y2ggaG90LXN3YXAgcmVxdWVzdGVkJywgeyBcbiAgICAgIGZ1bmN0aW9uTmFtZXMsIFxuICAgICAgY291bnQ6IGZ1bmN0aW9uTmFtZXMubGVuZ3RoIFxuICAgIH0pO1xuICAgIHJldHVybiB0aGlzLmhvdFN3YXBTZXJ2aWNlLnN3YXBGdW5jdGlvbnMoZnVuY3Rpb25OYW1lcyk7XG4gIH1cblxuICAvKipcbiAgICogVmFsaWRhdGUgYSBmdW5jdGlvbiBkZXBsb3ltZW50XG4gICAqL1xuICBhc3luYyB2YWxpZGF0ZUZ1bmN0aW9uKGZ1bmN0aW9uTmFtZTogc3RyaW5nKTogUHJvbWlzZTxWYWxpZGF0aW9uUmVzdWx0PiB7XG4gICAgaWYgKCF0aGlzLmRlcGxveW1lbnRWYWxpZGF0b3IpIHtcbiAgICAgIHRocm93IG5ldyBFcnJvcignRGVwbG95bWVudCB2YWxpZGF0b3IgaXMgbm90IGF2YWlsYWJsZScpO1xuICAgIH1cblxuICAgIHRoaXMubG9nZ2VyLmluZm8oJ01hbnVhbCB2YWxpZGF0aW9uIHJlcXVlc3RlZCcsIHsgZnVuY3Rpb25OYW1lIH0pO1xuICAgIHJldHVybiB0aGlzLmRlcGxveW1lbnRWYWxpZGF0b3IudmFsaWRhdGVEZXBsb3ltZW50KGZ1bmN0aW9uTmFtZSk7XG4gIH1cblxuICAvKipcbiAgICogR2V0IGNvbXByZWhlbnNpdmUgc3RhdHVzXG4gICAqL1xuICBnZXRTdGF0dXMoKTogSG90U3dhcE1hbmFnZXJTdGF0dXMge1xuICAgIGNvbnN0IGhvdFN3YXBTdGF0dXMgPSB0aGlzLmhvdFN3YXBTZXJ2aWNlPy5nZXRTdGF0dXMoKSB8fCB7XG4gICAgICBpc0VuYWJsZWQ6IGZhbHNlLFxuICAgICAgYWN0aXZlU3dhcHM6IFtdLFxuICAgICAgcXVldWVkU3dhcHM6IFtdLFxuICAgICAgdG90YWxTd2FwczogMCxcbiAgICAgIHN1Y2Nlc3NmdWxTd2FwczogMCxcbiAgICAgIGZhaWxlZFN3YXBzOiAwLFxuICAgICAgYXZlcmFnZVN3YXBUaW1lOiAwXG4gICAgfTtcblxuICAgIGNvbnN0IGxhc3RNb25pdG9yaW5nUmVwb3J0ID0gdGhpcy5oZWFsdGhNb25pdG9yPy5nZXRMYXRlc3RSZXBvcnQoKTtcblxuICAgIHJldHVybiB7XG4gICAgICBpc0VuYWJsZWQ6IHRoaXMuaXNJbml0aWFsaXplZCxcbiAgICAgIGhvdFN3YXBTdGF0dXMsXG4gICAgICB2YWxpZGF0aW9uRW5hYmxlZDogdGhpcy5jb25maWcuZW5hYmxlVmFsaWRhdGlvbixcbiAgICAgIGhlYWx0aE1vbml0b3JpbmdFbmFibGVkOiB0aGlzLmNvbmZpZy5lbmFibGVIZWFsdGhNb25pdG9yaW5nLFxuICAgICAgbGFzdE1vbml0b3JpbmdSZXBvcnQsXG4gICAgICBhY3RpdmVTd2FwczogaG90U3dhcFN0YXR1cy5hY3RpdmVTd2FwcyxcbiAgICAgIHF1ZXVlZFN3YXBzOiBob3RTd2FwU3RhdHVzLnF1ZXVlZFN3YXBzXG4gICAgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXQgc3dhcCBoaXN0b3J5XG4gICAqL1xuICBnZXRTd2FwSGlzdG9yeShsaW1pdD86IG51bWJlcik6IFN3YXBFdmVudFtdIHtcbiAgICBpZiAoIXRoaXMuaG90U3dhcFNlcnZpY2UpIHtcbiAgICAgIHJldHVybiBbXTtcbiAgICB9XG4gICAgcmV0dXJuIHRoaXMuaG90U3dhcFNlcnZpY2UuZ2V0U3dhcEhpc3RvcnkobGltaXQpO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldCB2YWxpZGF0aW9uIGhpc3RvcnlcbiAgICovXG4gIGdldFZhbGlkYXRpb25IaXN0b3J5KGZ1bmN0aW9uTmFtZT86IHN0cmluZywgbGltaXQ/OiBudW1iZXIpOiBWYWxpZGF0aW9uUmVzdWx0W10ge1xuICAgIGlmICghdGhpcy5kZXBsb3ltZW50VmFsaWRhdG9yKSB7XG4gICAgICByZXR1cm4gW107XG4gICAgfVxuICAgIHJldHVybiB0aGlzLmRlcGxveW1lbnRWYWxpZGF0b3IuZ2V0VmFsaWRhdGlvbkhpc3RvcnkoZnVuY3Rpb25OYW1lLCBsaW1pdCk7XG4gIH1cblxuICAvKipcbiAgICogR2V0IGhlYWx0aCBzdGF0dXNlc1xuICAgKi9cbiAgZ2V0SGVhbHRoU3RhdHVzZXMoKTogYW55W10ge1xuICAgIGlmICghdGhpcy5oZWFsdGhNb25pdG9yKSB7XG4gICAgICByZXR1cm4gW107XG4gICAgfVxuICAgIHJldHVybiB0aGlzLmhlYWx0aE1vbml0b3IuZ2V0SGVhbHRoU3RhdHVzZXMoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXQgYWN0aXZlIGFsZXJ0c1xuICAgKi9cbiAgZ2V0QWN0aXZlQWxlcnRzKCk6IGFueVtdIHtcbiAgICBpZiAoIXRoaXMuaGVhbHRoTW9uaXRvcikge1xuICAgICAgcmV0dXJuIFtdO1xuICAgIH1cbiAgICByZXR1cm4gdGhpcy5oZWFsdGhNb25pdG9yLmdldEFjdGl2ZUFsZXJ0cygpO1xuICB9XG5cbiAgLyoqXG4gICAqIEVuYWJsZS9kaXNhYmxlIGF1dG8tc3dhcFxuICAgKi9cbiAgYXN5bmMgc2V0QXV0b1N3YXBFbmFibGVkKGVuYWJsZWQ6IGJvb2xlYW4pOiBQcm9taXNlPHZvaWQ+IHtcbiAgICB0aGlzLmNvbmZpZy5lbmFibGVBdXRvU3dhcCA9IGVuYWJsZWQ7XG4gICAgXG4gICAgaWYgKGVuYWJsZWQgJiYgdGhpcy5ob3RTd2FwU2VydmljZSkge1xuICAgICAgYXdhaXQgdGhpcy5ob3RTd2FwU2VydmljZS5lbmFibGUoKTtcbiAgICAgIHRoaXMubG9nZ2VyLmluZm8oJ0F1dG8tc3dhcCBlbmFibGVkJyk7XG4gICAgfSBlbHNlIGlmICghZW5hYmxlZCAmJiB0aGlzLmhvdFN3YXBTZXJ2aWNlKSB7XG4gICAgICBhd2FpdCB0aGlzLmhvdFN3YXBTZXJ2aWNlLmRpc2FibGUoKTtcbiAgICAgIHRoaXMubG9nZ2VyLmluZm8oJ0F1dG8tc3dhcCBkaXNhYmxlZCcpO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBFbmFibGUvZGlzYWJsZSBoZWFsdGggbW9uaXRvcmluZ1xuICAgKi9cbiAgYXN5bmMgc2V0SGVhbHRoTW9uaXRvcmluZ0VuYWJsZWQoZW5hYmxlZDogYm9vbGVhbik6IFByb21pc2U8dm9pZD4ge1xuICAgIHRoaXMuY29uZmlnLmVuYWJsZUhlYWx0aE1vbml0b3JpbmcgPSBlbmFibGVkO1xuICAgIFxuICAgIGlmIChlbmFibGVkICYmIHRoaXMuaGVhbHRoTW9uaXRvcikge1xuICAgICAgYXdhaXQgdGhpcy5oZWFsdGhNb25pdG9yLnN0YXJ0TW9uaXRvcmluZygpO1xuICAgICAgdGhpcy5sb2dnZXIuaW5mbygnSGVhbHRoIG1vbml0b3JpbmcgZW5hYmxlZCcpO1xuICAgIH0gZWxzZSBpZiAoIWVuYWJsZWQgJiYgdGhpcy5oZWFsdGhNb25pdG9yKSB7XG4gICAgICBhd2FpdCB0aGlzLmhlYWx0aE1vbml0b3Iuc3RvcE1vbml0b3JpbmcoKTtcbiAgICAgIHRoaXMubG9nZ2VyLmluZm8oJ0hlYWx0aCBtb25pdG9yaW5nIGRpc2FibGVkJyk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFVwZGF0ZSBjb25maWd1cmF0aW9uXG4gICAqL1xuICB1cGRhdGVDb25maWcobmV3Q29uZmlnOiBQYXJ0aWFsPEhvdFN3YXBNYW5hZ2VyQ29uZmlnPik6IHZvaWQge1xuICAgIHRoaXMuY29uZmlnID0geyAuLi50aGlzLmNvbmZpZywgLi4ubmV3Q29uZmlnIH07XG4gICAgXG4gICAgLy8gVXBkYXRlIGNvbXBvbmVudCBjb25maWd1cmF0aW9uc1xuICAgIGlmICh0aGlzLmhvdFN3YXBTZXJ2aWNlICYmIG5ld0NvbmZpZy5ob3RTd2FwKSB7XG4gICAgICB0aGlzLmhvdFN3YXBTZXJ2aWNlLnVwZGF0ZUNvbmZpZyh7IC4uLnRoaXMuaG90U3dhcFNlcnZpY2UuZ2V0Q29uZmlnKCksIC4uLm5ld0NvbmZpZy5ob3RTd2FwIH0pO1xuICAgIH1cbiAgICBcbiAgICBpZiAodGhpcy5kZXBsb3ltZW50VmFsaWRhdG9yICYmIG5ld0NvbmZpZy52YWxpZGF0aW9uKSB7XG4gICAgICB0aGlzLmRlcGxveW1lbnRWYWxpZGF0b3IudXBkYXRlQ29uZmlnKHsgLi4udGhpcy5kZXBsb3ltZW50VmFsaWRhdG9yLmdldENvbmZpZygpLCAuLi5uZXdDb25maWcudmFsaWRhdGlvbiB9KTtcbiAgICB9XG4gICAgXG4gICAgaWYgKHRoaXMuaGVhbHRoTW9uaXRvciAmJiBuZXdDb25maWcuaGVhbHRoTW9uaXRvcikge1xuICAgICAgdGhpcy5oZWFsdGhNb25pdG9yLnVwZGF0ZUNvbmZpZyh7IC4uLnRoaXMuaGVhbHRoTW9uaXRvci5nZXRDb25maWcoKSwgLi4ubmV3Q29uZmlnLmhlYWx0aE1vbml0b3IgfSk7XG4gICAgfVxuXG4gICAgdGhpcy5sb2dnZXIuaW5mbygnSG90LXN3YXAgbWFuYWdlciBjb25maWd1cmF0aW9uIHVwZGF0ZWQnLCBuZXdDb25maWcpO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldCBjdXJyZW50IGNvbmZpZ3VyYXRpb25cbiAgICovXG4gIGdldENvbmZpZygpOiBIb3RTd2FwTWFuYWdlckNvbmZpZyB7XG4gICAgcmV0dXJuIHsgLi4udGhpcy5jb25maWcgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDaGVjayBpZiB0aGUgbWFuYWdlciBpcyBpbml0aWFsaXplZFxuICAgKi9cbiAgaXNSZWFkeSgpOiBib29sZWFuIHtcbiAgICByZXR1cm4gdGhpcy5pc0luaXRpYWxpemVkO1xuICB9XG5cbiAgLyoqXG4gICAqIENsZWFuIHVwIHJlc291cmNlc1xuICAgKi9cbiAgYXN5bmMgY2xlYW51cCgpOiBQcm9taXNlPHZvaWQ+IHtcbiAgICB0aGlzLmxvZ2dlci5pbmZvKCdDbGVhbmluZyB1cCBob3Qtc3dhcCBtYW5hZ2VyLi4uJyk7XG5cbiAgICB0cnkge1xuICAgICAgYXdhaXQgdGhpcy5zdG9wKCk7XG4gICAgICBcbiAgICAgIC8vIENsZWFyIGhpc3Rvcmllc1xuICAgICAgaWYgKHRoaXMuaG90U3dhcFNlcnZpY2UpIHtcbiAgICAgICAgdGhpcy5ob3RTd2FwU2VydmljZS5jbGVhckhpc3RvcnkoKTtcbiAgICAgIH1cbiAgICAgIFxuICAgICAgaWYgKHRoaXMuZGVwbG95bWVudFZhbGlkYXRvcikge1xuICAgICAgICB0aGlzLmRlcGxveW1lbnRWYWxpZGF0b3IuY2xlYXJWYWxpZGF0aW9uSGlzdG9yeSgpO1xuICAgICAgfVxuICAgICAgXG4gICAgICBpZiAodGhpcy5oZWFsdGhNb25pdG9yKSB7XG4gICAgICAgIHRoaXMuaGVhbHRoTW9uaXRvci5jbGVhckhpc3RvcnkoKTtcbiAgICAgIH1cblxuICAgICAgdGhpcy5sb2dnZXIuaW5mbygnSG90LXN3YXAgbWFuYWdlciBjbGVhbnVwIGNvbXBsZXRlZCcpO1xuICAgIH0gY2F0Y2ggKGVycm9yOiBhbnkpIHtcbiAgICAgIHRoaXMubG9nZ2VyLmVycm9yKCdFcnJvciBkdXJpbmcgY2xlYW51cCcsIHt9LCBlcnJvcik7XG4gICAgICB0aHJvdyBlcnJvcjtcbiAgICB9XG4gIH1cbn0iXX0=