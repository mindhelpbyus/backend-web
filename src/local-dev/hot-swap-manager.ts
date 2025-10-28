import { EventEmitter } from 'events';
import { HotSwapService, HotSwapConfig, SwapEvent, SwapStatus } from './hot-swap-service';
import { DeploymentValidator, ValidationConfig, ValidationResult } from './deployment-validator';
import { DeploymentHealthMonitor, HealthMonitorConfig, MonitoringReport } from './deployment-health-monitor';
import { BuildManager } from './build-manager';
import { SAMLocalManager } from './sam-manager';
import { FileWatcher } from './file-watcher';
import { configManager } from './config-manager';
import { createLogger } from '../../shared/logger';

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

export class HotSwapManager extends EventEmitter {
  private config: HotSwapManagerConfig;
  private logger = createLogger('hot-swap-manager');
  private buildManager: BuildManager;
  private samManager: SAMLocalManager;
  private fileWatcher: FileWatcher;
  private hotSwapService: HotSwapService;
  private deploymentValidator: DeploymentValidator;
  private healthMonitor: DeploymentHealthMonitor;
  private isInitialized = false;

  constructor(
    buildManager: BuildManager,
    samManager: SAMLocalManager,
    fileWatcher: FileWatcher,
    config?: Partial<HotSwapManagerConfig>
  ) {
    super();
    
    this.buildManager = buildManager;
    this.samManager = samManager;
    this.fileWatcher = fileWatcher;
    
    // Load configuration
    const appConfig = configManager.loadConfig();
    this.config = this.mergeConfig(config);
    
    this.logger.info('Hot-swap manager created', {
      enableAutoSwap: this.config.enableAutoSwap,
      enableHealthMonitoring: this.config.enableHealthMonitoring,
      enableValidation: this.config.enableValidation
    });
  }

  private mergeConfig(userConfig?: Partial<HotSwapManagerConfig>): HotSwapManagerConfig {
    const defaultConfig: HotSwapManagerConfig = {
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
      hotSwap: { ...defaultConfig.hotSwap, ...userConfig?.hotSwap },
      validation: { ...defaultConfig.validation, ...userConfig?.validation },
      healthMonitor: { ...defaultConfig.healthMonitor, ...userConfig?.healthMonitor }
    };
  }

  /**
   * Initialize the hot-swap manager and all its components
   */
  async initialize(): Promise<void> {
    if (this.isInitialized) {
      this.logger.warn('Hot-swap manager is already initialized');
      return;
    }

    this.logger.info('Initializing hot-swap manager...');

    try {
      // Initialize deployment validator
      if (this.config.enableValidation) {
        this.deploymentValidator = new DeploymentValidator(
          this.samManager,
          this.config.validation as ValidationConfig
        );
        this.logger.info('Deployment validator initialized');
      }

      // Initialize hot-swap service
      const hotSwapConfig: HotSwapConfig = {
        samManager: this.samManager,
        buildManager: this.buildManager,
        fileWatcher: this.fileWatcher,
        ...this.config.hotSwap
      } as HotSwapConfig;

      this.hotSwapService = new HotSwapService(hotSwapConfig);
      this.logger.info('Hot-swap service initialized');

      // Initialize health monitor
      if (this.config.enableHealthMonitoring && this.deploymentValidator) {
        this.healthMonitor = new DeploymentHealthMonitor(
          this.deploymentValidator,
          this.hotSwapService,
          this.config.healthMonitor as HealthMonitorConfig
        );
        this.logger.info('Health monitor initialized');
      }

      // Set up event forwarding
      this.setupEventForwarding();

      this.isInitialized = true;
      this.emit('initialized');
      
      this.logger.info('Hot-swap manager initialized successfully');

    } catch (error: any) {
      this.logger.error('Failed to initialize hot-swap manager', {}, error);
      throw error;
    }
  }

  private setupEventForwarding(): void {
    // Forward hot-swap events
    this.hotSwapService.on('swapStarted', (event: SwapEvent) => {
      this.emit('swapStarted', event);
    });

    this.hotSwapService.on('swapCompleted', (event: SwapEvent) => {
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
      this.deploymentValidator.on('validationCompleted', (result: ValidationResult) => {
        this.emit('validationCompleted', result);
      });

      this.deploymentValidator.on('rollbackRecommended', (event: any) => {
        this.emit('rollbackRecommended', event);
      });
    }

    // Forward health monitoring events
    if (this.healthMonitor) {
      this.healthMonitor.on('healthCheckCompleted', (report: MonitoringReport) => {
        this.emit('healthCheckCompleted', report);
      });

      this.healthMonitor.on('alertCreated', (alert: any) => {
        this.emit('alertCreated', alert);
      });

      this.healthMonitor.on('autoRollbackTriggered', (event: any) => {
        this.emit('autoRollbackTriggered', event);
      });
    }
  }

  /**
   * Start the hot-swap system
   */
  async start(): Promise<void> {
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

    } catch (error: any) {
      this.logger.error('Failed to start hot-swap system', {}, error);
      throw error;
    }
  }

  /**
   * Stop the hot-swap system
   */
  async stop(): Promise<void> {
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

    } catch (error: any) {
      this.logger.error('Failed to stop hot-swap system', {}, error);
      throw error;
    }
  }

  /**
   * Manually trigger hot-swap for a function
   */
  async swapFunction(functionName: string): Promise<SwapEvent> {
    if (!this.isInitialized || !this.hotSwapService) {
      throw new Error('Hot-swap service is not available');
    }

    this.logger.info('Manual hot-swap requested', { functionName });
    return this.hotSwapService.swapFunction(functionName);
  }

  /**
   * Manually trigger hot-swap for multiple functions
   */
  async swapFunctions(functionNames: string[]): Promise<SwapEvent[]> {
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
  async validateFunction(functionName: string): Promise<ValidationResult> {
    if (!this.deploymentValidator) {
      throw new Error('Deployment validator is not available');
    }

    this.logger.info('Manual validation requested', { functionName });
    return this.deploymentValidator.validateDeployment(functionName);
  }

  /**
   * Get comprehensive status
   */
  getStatus(): HotSwapManagerStatus {
    const hotSwapStatus = this.hotSwapService?.getStatus() || {
      isEnabled: false,
      activeSwaps: [],
      queuedSwaps: [],
      totalSwaps: 0,
      successfulSwaps: 0,
      failedSwaps: 0,
      averageSwapTime: 0
    };

    const lastMonitoringReport = this.healthMonitor?.getLatestReport();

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
  getSwapHistory(limit?: number): SwapEvent[] {
    if (!this.hotSwapService) {
      return [];
    }
    return this.hotSwapService.getSwapHistory(limit);
  }

  /**
   * Get validation history
   */
  getValidationHistory(functionName?: string, limit?: number): ValidationResult[] {
    if (!this.deploymentValidator) {
      return [];
    }
    return this.deploymentValidator.getValidationHistory(functionName, limit);
  }

  /**
   * Get health statuses
   */
  getHealthStatuses(): any[] {
    if (!this.healthMonitor) {
      return [];
    }
    return this.healthMonitor.getHealthStatuses();
  }

  /**
   * Get active alerts
   */
  getActiveAlerts(): any[] {
    if (!this.healthMonitor) {
      return [];
    }
    return this.healthMonitor.getActiveAlerts();
  }

  /**
   * Enable/disable auto-swap
   */
  async setAutoSwapEnabled(enabled: boolean): Promise<void> {
    this.config.enableAutoSwap = enabled;
    
    if (enabled && this.hotSwapService) {
      await this.hotSwapService.enable();
      this.logger.info('Auto-swap enabled');
    } else if (!enabled && this.hotSwapService) {
      await this.hotSwapService.disable();
      this.logger.info('Auto-swap disabled');
    }
  }

  /**
   * Enable/disable health monitoring
   */
  async setHealthMonitoringEnabled(enabled: boolean): Promise<void> {
    this.config.enableHealthMonitoring = enabled;
    
    if (enabled && this.healthMonitor) {
      await this.healthMonitor.startMonitoring();
      this.logger.info('Health monitoring enabled');
    } else if (!enabled && this.healthMonitor) {
      await this.healthMonitor.stopMonitoring();
      this.logger.info('Health monitoring disabled');
    }
  }

  /**
   * Update configuration
   */
  updateConfig(newConfig: Partial<HotSwapManagerConfig>): void {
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
  getConfig(): HotSwapManagerConfig {
    return { ...this.config };
  }

  /**
   * Check if the manager is initialized
   */
  isReady(): boolean {
    return this.isInitialized;
  }

  /**
   * Clean up resources
   */
  async cleanup(): Promise<void> {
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
    } catch (error: any) {
      this.logger.error('Error during cleanup', {}, error);
      throw error;
    }
  }
}