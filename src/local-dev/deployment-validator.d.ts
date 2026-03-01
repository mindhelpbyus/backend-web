import { EventEmitter } from 'events';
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
export declare class DeploymentValidator extends EventEmitter {
    private config;
    private logger;
    private samManager;
    private deploymentStatuses;
    private validationHistory;
    constructor(samManager: SAMLocalManager, config: ValidationConfig);
    /**
     * Validate a function deployment
     */
    validateDeployment(functionName: string): Promise<ValidationResult>;
    private performBasicHealthChecks;
    private checkSAMHealth;
    private checkFunctionEndpoint;
    private checkFunctionResponse;
    private performCustomHealthChecks;
    private performPerformanceValidation;
    private validatePerformanceMetrics;
    private compareResponses;
    private updateDeploymentStatus;
    /**
     * Perform automatic rollback validation
     */
    shouldRollback(validationResult: ValidationResult): Promise<boolean>;
    /**
     * Monitor deployment status continuously
     */
    monitorDeployment(functionName: string, durationMs?: number): Promise<void>;
    /**
     * Get deployment status for a function
     */
    getDeploymentStatus(functionName: string): DeploymentStatus | undefined;
    /**
     * Get all deployment statuses
     */
    getAllDeploymentStatuses(): DeploymentStatus[];
    /**
     * Get validation history
     */
    getValidationHistory(functionName?: string, limit?: number): ValidationResult[];
    /**
     * Clear validation history
     */
    clearValidationHistory(): void;
    /**
     * Get configuration
     */
    getConfig(): ValidationConfig;
    /**
     * Update configuration
     */
    updateConfig(newConfig: Partial<ValidationConfig>): void;
}
