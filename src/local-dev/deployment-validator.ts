import axios, { AxiosResponse } from 'axios';
import { EventEmitter } from 'events';
import { createLogger } from '../../shared/logger';
import { SAMLocalManager } from './sam-manager';

export interface ValidationConfig {
  healthCheckTimeout: number;
  maxRetries: number;
  retryDelay: number;
  enableSchemaValidation: boolean;
  enablePerformanceValidation: boolean;
  performanceThresholds: PerformanceThresholds;
  customHealthChecks: CustomHealthCheck[];
}

export interface PerformanceThresholds {
  maxResponseTime: number;
  maxMemoryUsage: number;
  maxCpuUsage: number;
  minSuccessRate: number;
}

export interface CustomHealthCheck {
  name: string;
  endpoint: string;
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  payload?: any;
  expectedStatus: number;
  expectedResponse?: any;
  timeout: number;
}

export interface ValidationResult {
  functionName: string;
  timestamp: Date;
  success: boolean;
  checks: HealthCheckResult[];
  performanceMetrics?: PerformanceMetrics;
  error?: string;
  duration: number;
}

export interface HealthCheckResult {
  name: string;
  success: boolean;
  responseTime: number;
  statusCode?: number;
  error?: string;
  details?: any;
}

export interface PerformanceMetrics {
  responseTime: number;
  memoryUsage: number;
  cpuUsage: number;
  successRate: number;
  throughput: number;
}

export interface DeploymentStatus {
  functionName: string;
  status: 'deploying' | 'validating' | 'healthy' | 'unhealthy' | 'failed';
  timestamp: Date;
  validationResults?: ValidationResult;
  rollbackTriggered?: boolean;
  error?: string;
}

export class DeploymentValidator extends EventEmitter {
  private config: ValidationConfig;
  private logger = createLogger('deployment-validator');
  private samManager: SAMLocalManager;
  private deploymentStatuses: Map<string, DeploymentStatus> = new Map();
  private validationHistory: ValidationResult[] = [];

  constructor(samManager: SAMLocalManager, config: ValidationConfig) {
    super();
    this.samManager = samManager;
    this.config = config;
  }

  /**
   * Validate a function deployment
   */
  async validateDeployment(functionName: string): Promise<ValidationResult> {
    const startTime = Date.now();
    
    this.logger.info('Starting deployment validation', { functionName });
    
    // Update deployment status
    this.updateDeploymentStatus(functionName, 'validating');

    const validationResult: ValidationResult = {
      functionName,
      timestamp: new Date(),
      success: false,
      checks: [],
      duration: 0
    };

    try {
      // Perform basic health checks
      const basicChecks = await this.performBasicHealthChecks(functionName);
      validationResult.checks.push(...basicChecks);

      // Perform custom health checks
      const customChecks = await this.performCustomHealthChecks(functionName);
      validationResult.checks.push(...customChecks);

      // Perform performance validation if enabled
      if (this.config.enablePerformanceValidation) {
        validationResult.performanceMetrics = await this.performPerformanceValidation(functionName);
      }

      // Determine overall success
      const allChecksSuccessful = validationResult.checks.every(check => check.success);
      const performanceValid = this.config.enablePerformanceValidation 
        ? this.validatePerformanceMetrics(validationResult.performanceMetrics!)
        : true;

      validationResult.success = allChecksSuccessful && performanceValid;
      validationResult.duration = Date.now() - startTime;

      // Update deployment status
      this.updateDeploymentStatus(
        functionName, 
        validationResult.success ? 'healthy' : 'unhealthy',
        validationResult
      );

      this.logger.info('Deployment validation completed', {
        functionName,
        success: validationResult.success,
        duration: validationResult.duration,
        checksCount: validationResult.checks.length
      });

    } catch (error: any) {
      validationResult.success = false;
      validationResult.error = error.message;
      validationResult.duration = Date.now() - startTime;

      this.updateDeploymentStatus(functionName, 'failed', validationResult, error.message);

      this.logger.error('Deployment validation failed', {
        functionName,
        error: error.message,
        duration: validationResult.duration
      });
    }

    // Store validation result
    this.validationHistory.push(validationResult);
    
    // Keep only last 50 validation results
    if (this.validationHistory.length > 50) {
      this.validationHistory = this.validationHistory.slice(-50);
    }

    this.emit('validationCompleted', validationResult);
    return validationResult;
  }

  private async performBasicHealthChecks(functionName: string): Promise<HealthCheckResult[]> {
    const checks: HealthCheckResult[] = [];

    // Check 1: SAM Local health
    const samHealthCheck = await this.checkSAMHealth();
    checks.push(samHealthCheck);

    // Check 2: Function endpoint availability
    const endpointCheck = await this.checkFunctionEndpoint(functionName);
    checks.push(endpointCheck);

    // Check 3: Function response validation
    const responseCheck = await this.checkFunctionResponse(functionName);
    checks.push(responseCheck);

    return checks;
  }

  private async checkSAMHealth(): Promise<HealthCheckResult> {
    const startTime = Date.now();
    
    try {
      const isHealthy = await this.samManager.isHealthy();
      const responseTime = Date.now() - startTime;

      return {
        name: 'SAM Local Health',
        success: isHealthy,
        responseTime,
        details: { healthy: isHealthy }
      };
    } catch (error: any) {
      return {
        name: 'SAM Local Health',
        success: false,
        responseTime: Date.now() - startTime,
        error: error.message
      };
    }
  }

  private async checkFunctionEndpoint(functionName: string): Promise<HealthCheckResult> {
    const startTime = Date.now();
    const samConfig = this.samManager.getConfig();
    const baseUrl = `http://localhost:${samConfig.port}`;

    try {
      // Try to reach the function endpoint
      const response = await axios.get(`${baseUrl}/${functionName}`, {
        timeout: this.config.healthCheckTimeout,
        validateStatus: () => true // Accept any status code
      });

      const responseTime = Date.now() - startTime;
      const success = response.status < 500; // Consider 4xx as success (endpoint exists)

      return {
        name: 'Function Endpoint Availability',
        success,
        responseTime,
        statusCode: response.status,
        details: {
          url: `${baseUrl}/${functionName}`,
          status: response.status,
          statusText: response.statusText
        }
      };
    } catch (error: any) {
      return {
        name: 'Function Endpoint Availability',
        success: false,
        responseTime: Date.now() - startTime,
        error: error.message,
        details: {
          url: `${baseUrl}/${functionName}`,
          errorCode: error.code
        }
      };
    }
  }

  private async checkFunctionResponse(functionName: string): Promise<HealthCheckResult> {
    const startTime = Date.now();

    try {
      // Try to invoke the function with a simple health check payload
      const response = await this.samManager.invokeFunction(functionName, {
        httpMethod: 'GET',
        path: '/health',
        headers: {
          'Content-Type': 'application/json'
        },
        body: null
      });

      const responseTime = Date.now() - startTime;
      const success = response && typeof response === 'object';

      return {
        name: 'Function Response Validation',
        success,
        responseTime,
        details: {
          hasResponse: !!response,
          responseType: typeof response
        }
      };
    } catch (error: any) {
      return {
        name: 'Function Response Validation',
        success: false,
        responseTime: Date.now() - startTime,
        error: error.message
      };
    }
  }

  private async performCustomHealthChecks(functionName: string): Promise<HealthCheckResult[]> {
    const checks: HealthCheckResult[] = [];
    const samConfig = this.samManager.getConfig();
    const baseUrl = `http://localhost:${samConfig.port}`;

    for (const customCheck of this.config.customHealthChecks) {
      const startTime = Date.now();
      
      try {
        const url = `${baseUrl}${customCheck.endpoint}`;
        const axiosConfig = {
          method: customCheck.method,
          url,
          timeout: customCheck.timeout,
          validateStatus: () => true
        };

        if (customCheck.payload && ['POST', 'PUT'].includes(customCheck.method)) {
          axiosConfig['data'] = customCheck.payload;
          axiosConfig['headers'] = { 'Content-Type': 'application/json' };
        }

        const response: AxiosResponse = await axios(axiosConfig);
        const responseTime = Date.now() - startTime;
        
        const statusMatches = response.status === customCheck.expectedStatus;
        const responseMatches = customCheck.expectedResponse 
          ? this.compareResponses(response.data, customCheck.expectedResponse)
          : true;

        const success = statusMatches && responseMatches;

        checks.push({
          name: customCheck.name,
          success,
          responseTime,
          statusCode: response.status,
          details: {
            url,
            expectedStatus: customCheck.expectedStatus,
            actualStatus: response.status,
            statusMatches,
            responseMatches,
            response: response.data
          }
        });

      } catch (error: any) {
        checks.push({
          name: customCheck.name,
          success: false,
          responseTime: Date.now() - startTime,
          error: error.message,
          details: {
            url: `${baseUrl}${customCheck.endpoint}`,
            expectedStatus: customCheck.expectedStatus
          }
        });
      }
    }

    return checks;
  }

  private async performPerformanceValidation(functionName: string): Promise<PerformanceMetrics> {
    const iterations = 10;
    const responseTimes: number[] = [];
    let successCount = 0;

    this.logger.debug('Starting performance validation', { functionName, iterations });

    for (let i = 0; i < iterations; i++) {
      const startTime = Date.now();
      
      try {
        await this.samManager.invokeFunction(functionName, {
          httpMethod: 'GET',
          path: '/health',
          headers: {},
          body: null
        });
        
        const responseTime = Date.now() - startTime;
        responseTimes.push(responseTime);
        successCount++;
      } catch (error) {
        // Count as failed request
        responseTimes.push(this.config.healthCheckTimeout);
      }
    }

    const averageResponseTime = responseTimes.reduce((sum, time) => sum + time, 0) / responseTimes.length;
    const successRate = (successCount / iterations) * 100;
    const throughput = 1000 / averageResponseTime; // requests per second

    return {
      responseTime: averageResponseTime,
      memoryUsage: 0, // Would be implemented with actual memory monitoring
      cpuUsage: 0, // Would be implemented with actual CPU monitoring
      successRate,
      throughput
    };
  }

  private validatePerformanceMetrics(metrics: PerformanceMetrics): boolean {
    const thresholds = this.config.performanceThresholds;
    
    return (
      metrics.responseTime <= thresholds.maxResponseTime &&
      metrics.memoryUsage <= thresholds.maxMemoryUsage &&
      metrics.cpuUsage <= thresholds.maxCpuUsage &&
      metrics.successRate >= thresholds.minSuccessRate
    );
  }

  private compareResponses(actual: any, expected: any): boolean {
    try {
      return JSON.stringify(actual) === JSON.stringify(expected);
    } catch {
      return actual === expected;
    }
  }

  private updateDeploymentStatus(
    functionName: string, 
    status: DeploymentStatus['status'],
    validationResults?: ValidationResult,
    error?: string
  ): void {
    const deploymentStatus: DeploymentStatus = {
      functionName,
      status,
      timestamp: new Date(),
      validationResults,
      error
    };

    this.deploymentStatuses.set(functionName, deploymentStatus);
    this.emit('statusUpdated', deploymentStatus);
  }

  /**
   * Perform automatic rollback validation
   */
  async shouldRollback(validationResult: ValidationResult): Promise<boolean> {
    if (validationResult.success) {
      return false;
    }

    // Check if critical health checks failed
    const criticalChecks = ['SAM Local Health', 'Function Endpoint Availability'];
    const criticalFailures = validationResult.checks.filter(check => 
      criticalChecks.includes(check.name) && !check.success
    );

    if (criticalFailures.length > 0) {
      this.logger.warn('Critical health checks failed, recommending rollback', {
        functionName: validationResult.functionName,
        failedChecks: criticalFailures.map(c => c.name)
      });
      return true;
    }

    // Check performance thresholds
    if (this.config.enablePerformanceValidation && validationResult.performanceMetrics) {
      const performanceValid = this.validatePerformanceMetrics(validationResult.performanceMetrics);
      if (!performanceValid) {
        this.logger.warn('Performance thresholds exceeded, recommending rollback', {
          functionName: validationResult.functionName,
          metrics: validationResult.performanceMetrics
        });
        return true;
      }
    }

    return false;
  }

  /**
   * Monitor deployment status continuously
   */
  async monitorDeployment(functionName: string, durationMs: number = 30000): Promise<void> {
    const startTime = Date.now();
    const checkInterval = 5000; // Check every 5 seconds

    this.logger.info('Starting deployment monitoring', {
      functionName,
      duration: durationMs,
      checkInterval
    });

    const monitoringTimer = setInterval(async () => {
      try {
        const validationResult = await this.validateDeployment(functionName);
        
        if (!validationResult.success) {
          const shouldRollback = await this.shouldRollback(validationResult);
          if (shouldRollback) {
            this.updateDeploymentStatus(functionName, 'failed', validationResult);
            this.emit('rollbackRecommended', { functionName, validationResult });
            clearInterval(monitoringTimer);
            return;
          }
        }

        // Check if monitoring duration has elapsed
        if (Date.now() - startTime >= durationMs) {
          clearInterval(monitoringTimer);
          this.logger.info('Deployment monitoring completed', {
            functionName,
            finalStatus: validationResult.success ? 'healthy' : 'unhealthy'
          });
        }
      } catch (error) {
        this.logger.error('Error during deployment monitoring', { functionName }, error);
      }
    }, checkInterval);
  }

  /**
   * Get deployment status for a function
   */
  getDeploymentStatus(functionName: string): DeploymentStatus | undefined {
    return this.deploymentStatuses.get(functionName);
  }

  /**
   * Get all deployment statuses
   */
  getAllDeploymentStatuses(): DeploymentStatus[] {
    return Array.from(this.deploymentStatuses.values());
  }

  /**
   * Get validation history
   */
  getValidationHistory(functionName?: string, limit?: number): ValidationResult[] {
    let history = [...this.validationHistory].reverse(); // Most recent first
    
    if (functionName) {
      history = history.filter(result => result.functionName === functionName);
    }
    
    return limit ? history.slice(0, limit) : history;
  }

  /**
   * Clear validation history
   */
  clearValidationHistory(): void {
    this.validationHistory.length = 0;
    this.deploymentStatuses.clear();
    this.logger.info('Validation history cleared');
  }

  /**
   * Get configuration
   */
  getConfig(): ValidationConfig {
    return { ...this.config };
  }

  /**
   * Update configuration
   */
  updateConfig(newConfig: Partial<ValidationConfig>): void {
    this.config = { ...this.config, ...newConfig };
    this.logger.info('Deployment validator configuration updated', newConfig);
  }
}