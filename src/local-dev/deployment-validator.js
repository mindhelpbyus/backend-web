"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DeploymentValidator = void 0;
const axios_1 = __importDefault(require("axios"));
const events_1 = require("events");
const logger_1 = require("../../shared/logger");
class DeploymentValidator extends events_1.EventEmitter {
    constructor(samManager, config) {
        super();
        this.logger = (0, logger_1.createLogger)('deployment-validator');
        this.deploymentStatuses = new Map();
        this.validationHistory = [];
        this.samManager = samManager;
        this.config = config;
    }
    /**
     * Validate a function deployment
     */
    async validateDeployment(functionName) {
        const startTime = Date.now();
        this.logger.info('Starting deployment validation', { functionName });
        // Update deployment status
        this.updateDeploymentStatus(functionName, 'validating');
        const validationResult = {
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
                ? this.validatePerformanceMetrics(validationResult.performanceMetrics)
                : true;
            validationResult.success = allChecksSuccessful && performanceValid;
            validationResult.duration = Date.now() - startTime;
            // Update deployment status
            this.updateDeploymentStatus(functionName, validationResult.success ? 'healthy' : 'unhealthy', validationResult);
            this.logger.info('Deployment validation completed', {
                functionName,
                success: validationResult.success,
                duration: validationResult.duration,
                checksCount: validationResult.checks.length
            });
        }
        catch (error) {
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
    async performBasicHealthChecks(functionName) {
        const checks = [];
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
    async checkSAMHealth() {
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
        }
        catch (error) {
            return {
                name: 'SAM Local Health',
                success: false,
                responseTime: Date.now() - startTime,
                error: error.message
            };
        }
    }
    async checkFunctionEndpoint(functionName) {
        const startTime = Date.now();
        const samConfig = this.samManager.getConfig();
        const baseUrl = `http://localhost:${samConfig.port}`;
        try {
            // Try to reach the function endpoint
            const response = await axios_1.default.get(`${baseUrl}/${functionName}`, {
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
        }
        catch (error) {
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
    async checkFunctionResponse(functionName) {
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
        }
        catch (error) {
            return {
                name: 'Function Response Validation',
                success: false,
                responseTime: Date.now() - startTime,
                error: error.message
            };
        }
    }
    async performCustomHealthChecks(functionName) {
        const checks = [];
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
                const response = await (0, axios_1.default)(axiosConfig);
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
            }
            catch (error) {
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
    async performPerformanceValidation(functionName) {
        const iterations = 10;
        const responseTimes = [];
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
            }
            catch (error) {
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
    validatePerformanceMetrics(metrics) {
        const thresholds = this.config.performanceThresholds;
        return (metrics.responseTime <= thresholds.maxResponseTime &&
            metrics.memoryUsage <= thresholds.maxMemoryUsage &&
            metrics.cpuUsage <= thresholds.maxCpuUsage &&
            metrics.successRate >= thresholds.minSuccessRate);
    }
    compareResponses(actual, expected) {
        try {
            return JSON.stringify(actual) === JSON.stringify(expected);
        }
        catch (_a) {
            return actual === expected;
        }
    }
    updateDeploymentStatus(functionName, status, validationResults, error) {
        const deploymentStatus = {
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
    async shouldRollback(validationResult) {
        if (validationResult.success) {
            return false;
        }
        // Check if critical health checks failed
        const criticalChecks = ['SAM Local Health', 'Function Endpoint Availability'];
        const criticalFailures = validationResult.checks.filter(check => criticalChecks.includes(check.name) && !check.success);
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
    async monitorDeployment(functionName, durationMs = 30000) {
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
            }
            catch (error) {
                this.logger.error('Error during deployment monitoring', { functionName }, error);
            }
        }, checkInterval);
    }
    /**
     * Get deployment status for a function
     */
    getDeploymentStatus(functionName) {
        return this.deploymentStatuses.get(functionName);
    }
    /**
     * Get all deployment statuses
     */
    getAllDeploymentStatuses() {
        return Array.from(this.deploymentStatuses.values());
    }
    /**
     * Get validation history
     */
    getValidationHistory(functionName, limit) {
        let history = [...this.validationHistory].reverse(); // Most recent first
        if (functionName) {
            history = history.filter(result => result.functionName === functionName);
        }
        return limit ? history.slice(0, limit) : history;
    }
    /**
     * Clear validation history
     */
    clearValidationHistory() {
        this.validationHistory.length = 0;
        this.deploymentStatuses.clear();
        this.logger.info('Validation history cleared');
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
        this.logger.info('Deployment validator configuration updated', newConfig);
    }
}
exports.DeploymentValidator = DeploymentValidator;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiZGVwbG95bWVudC12YWxpZGF0b3IuanMiLCJzb3VyY2VSb290IjoiIiwic291cmNlcyI6WyJkZXBsb3ltZW50LXZhbGlkYXRvci50cyJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiOzs7Ozs7QUFBQSxrREFBNkM7QUFDN0MsbUNBQXNDO0FBQ3RDLGdEQUFtRDtBQWtFbkQsTUFBYSxtQkFBb0IsU0FBUSxxQkFBWTtJQU9uRCxZQUFZLFVBQTJCLEVBQUUsTUFBd0I7UUFDL0QsS0FBSyxFQUFFLENBQUM7UUFORixXQUFNLEdBQUcsSUFBQSxxQkFBWSxFQUFDLHNCQUFzQixDQUFDLENBQUM7UUFFOUMsdUJBQWtCLEdBQWtDLElBQUksR0FBRyxFQUFFLENBQUM7UUFDOUQsc0JBQWlCLEdBQXVCLEVBQUUsQ0FBQztRQUlqRCxJQUFJLENBQUMsVUFBVSxHQUFHLFVBQVUsQ0FBQztRQUM3QixJQUFJLENBQUMsTUFBTSxHQUFHLE1BQU0sQ0FBQztJQUN2QixDQUFDO0lBRUQ7O09BRUc7SUFDSCxLQUFLLENBQUMsa0JBQWtCLENBQUMsWUFBb0I7UUFDM0MsTUFBTSxTQUFTLEdBQUcsSUFBSSxDQUFDLEdBQUcsRUFBRSxDQUFDO1FBRTdCLElBQUksQ0FBQyxNQUFNLENBQUMsSUFBSSxDQUFDLGdDQUFnQyxFQUFFLEVBQUUsWUFBWSxFQUFFLENBQUMsQ0FBQztRQUVyRSwyQkFBMkI7UUFDM0IsSUFBSSxDQUFDLHNCQUFzQixDQUFDLFlBQVksRUFBRSxZQUFZLENBQUMsQ0FBQztRQUV4RCxNQUFNLGdCQUFnQixHQUFxQjtZQUN6QyxZQUFZO1lBQ1osU0FBUyxFQUFFLElBQUksSUFBSSxFQUFFO1lBQ3JCLE9BQU8sRUFBRSxLQUFLO1lBQ2QsTUFBTSxFQUFFLEVBQUU7WUFDVixRQUFRLEVBQUUsQ0FBQztTQUNaLENBQUM7UUFFRixJQUFJLENBQUM7WUFDSCw4QkFBOEI7WUFDOUIsTUFBTSxXQUFXLEdBQUcsTUFBTSxJQUFJLENBQUMsd0JBQXdCLENBQUMsWUFBWSxDQUFDLENBQUM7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Q0FBQyxDQUFDLENBQUMsT0FBTyxDQUFDLEtBQUssQ0FBQyxDQUFDLEVBQUUsS0FBSyxDQUFDLENBQUMsQ0FBQyxDQUFDLE9BQU8sQ0FBQztJQUNuRCxDQUFDO0lBRUQ7O09BRUc7SUFDSCxzQkFBc0I7UUFDcEIsSUFBSSxDQUFDLGlCQUFpQixDQUFDLE1BQU0sR0FBRyxDQUFDLENBQUM7UUFDbEMsSUFBSSxDQUFDLGtCQUFrQixDQUFDLEtBQUssRUFBRSxDQUFDO1FBQ2hDLElBQUksQ0FBQyxNQUFNLENBQUMsSUFBSSxDQUFDLDRCQUE0QixDQUFDLENBQUM7SUFDakQsQ0FBQztJQUVEOztPQUVHO0lBQ0gsU0FBUztRQUNQLE9BQU8sRUFBRSxHQUFHLElBQUksQ0FBQyxNQUFNLEVBQUUsQ0FBQztJQUM1QixDQUFDO0lBRUQ7O09BRUc7SUFDSCxZQUFZLENBQUMsU0FBb0M7UUFDL0MsSUFBSSxDQUFDLE1BQU0sR0FBRyxFQUFFLEdBQUcsSUFBSSxDQUFDLE1BQU0sRUFBRSxHQUFHLFNBQVMsRUFBRSxDQUFDO1FBQy9DLElBQUksQ0FBQyxNQUFNLENBQUMsSUFBSSxDQUFDLDRDQUE0QyxFQUFFLFNBQVMsQ0FBQyxDQUFDO0lBQzVFLENBQUM7Q0FDRjtBQWplRCxrREFpZUMiLCJzb3VyY2VzQ29udGVudCI6WyJpbXBvcnQgYXhpb3MsIHsgQXhpb3NSZXNwb25zZSB9IGZyb20gJ2F4aW9zJztcbmltcG9ydCB7IEV2ZW50RW1pdHRlciB9IGZyb20gJ2V2ZW50cyc7XG5pbXBvcnQgeyBjcmVhdGVMb2dnZXIgfSBmcm9tICcuLi8uLi9zaGFyZWQvbG9nZ2VyJztcbmltcG9ydCB7IFNBTUxvY2FsTWFuYWdlciB9IGZyb20gJy4vc2FtLW1hbmFnZXInO1xuXG5leHBvcnQgaW50ZXJmYWNlIFZhbGlkYXRpb25Db25maWcge1xuICBoZWFsdGhDaGVja1RpbWVvdXQ6IG51bWJlcjtcbiAgbWF4UmV0cmllczogbnVtYmVyO1xuICByZXRyeURlbGF5OiBudW1iZXI7XG4gIGVuYWJsZVNjaGVtYVZhbGlkYXRpb246IGJvb2xlYW47XG4gIGVuYWJsZVBlcmZvcm1hbmNlVmFsaWRhdGlvbjogYm9vbGVhbjtcbiAgcGVyZm9ybWFuY2VUaHJlc2hvbGRzOiBQZXJmb3JtYW5jZVRocmVzaG9sZHM7XG4gIGN1c3RvbUhlYWx0aENoZWNrczogQ3VzdG9tSGVhbHRoQ2hlY2tbXTtcbn1cblxuZXhwb3J0IGludGVyZmFjZSBQZXJmb3JtYW5jZVRocmVzaG9sZHMge1xuICBtYXhSZXNwb25zZVRpbWU6IG51bWJlcjtcbiAgbWF4TWVtb3J5VXNhZ2U6IG51bWJlcjtcbiAgbWF4Q3B1VXNhZ2U6IG51bWJlcjtcbiAgbWluU3VjY2Vzc1JhdGU6IG51bWJlcjtcbn1cblxuZXhwb3J0IGludGVyZmFjZSBDdXN0b21IZWFsdGhDaGVjayB7XG4gIG5hbWU6IHN0cmluZztcbiAgZW5kcG9pbnQ6IHN0cmluZztcbiAgbWV0aG9kOiAnR0VUJyB8ICdQT1NUJyB8ICdQVVQnIHwgJ0RFTEVURSc7XG4gIHBheWxvYWQ/OiBhbnk7XG4gIGV4cGVjdGVkU3RhdHVzOiBudW1iZXI7XG4gIGV4cGVjdGVkUmVzcG9uc2U/OiBhbnk7XG4gIHRpbWVvdXQ6IG51bWJlcjtcbn1cblxuZXhwb3J0IGludGVyZmFjZSBWYWxpZGF0aW9uUmVzdWx0IHtcbiAgZnVuY3Rpb25OYW1lOiBzdHJpbmc7XG4gIHRpbWVzdGFtcDogRGF0ZTtcbiAgc3VjY2VzczogYm9vbGVhbjtcbiAgY2hlY2tzOiBIZWFsdGhDaGVja1Jlc3VsdFtdO1xuICBwZXJmb3JtYW5jZU1ldHJpY3M/OiBQZXJmb3JtYW5jZU1ldHJpY3M7XG4gIGVycm9yPzogc3RyaW5nO1xuICBkdXJhdGlvbjogbnVtYmVyO1xufVxuXG5leHBvcnQgaW50ZXJmYWNlIEhlYWx0aENoZWNrUmVzdWx0IHtcbiAgbmFtZTogc3RyaW5nO1xuICBzdWNjZXNzOiBib29sZWFuO1xuICByZXNwb25zZVRpbWU6IG51bWJlcjtcbiAgc3RhdHVzQ29kZT86IG51bWJlcjtcbiAgZXJyb3I/OiBzdHJpbmc7XG4gIGRldGFpbHM/OiBhbnk7XG59XG5cbmV4cG9ydCBpbnRlcmZhY2UgUGVyZm9ybWFuY2VNZXRyaWNzIHtcbiAgcmVzcG9uc2VUaW1lOiBudW1iZXI7XG4gIG1lbW9yeVVzYWdlOiBudW1iZXI7XG4gIGNwdVVzYWdlOiBudW1iZXI7XG4gIHN1Y2Nlc3NSYXRlOiBudW1iZXI7XG4gIHRocm91Z2hwdXQ6IG51bWJlcjtcbn1cblxuZXhwb3J0IGludGVyZmFjZSBEZXBsb3ltZW50U3RhdHVzIHtcbiAgZnVuY3Rpb25OYW1lOiBzdHJpbmc7XG4gIHN0YXR1czogJ2RlcGxveWluZycgfCAndmFsaWRhdGluZycgfCAnaGVhbHRoeScgfCAndW5oZWFsdGh5JyB8ICdmYWlsZWQnO1xuICB0aW1lc3RhbXA6IERhdGU7XG4gIHZhbGlkYXRpb25SZXN1bHRzPzogVmFsaWRhdGlvblJlc3VsdDtcbiAgcm9sbGJhY2tUcmlnZ2VyZWQ/OiBib29sZWFuO1xuICBlcnJvcj86IHN0cmluZztcbn1cblxuZXhwb3J0IGNsYXNzIERlcGxveW1lbnRWYWxpZGF0b3IgZXh0ZW5kcyBFdmVudEVtaXR0ZXIge1xuICBwcml2YXRlIGNvbmZpZzogVmFsaWRhdGlvbkNvbmZpZztcbiAgcHJpdmF0ZSBsb2dnZXIgPSBjcmVhdGVMb2dnZXIoJ2RlcGxveW1lbnQtdmFsaWRhdG9yJyk7XG4gIHByaXZhdGUgc2FtTWFuYWdlcjogU0FNTG9jYWxNYW5hZ2VyO1xuICBwcml2YXRlIGRlcGxveW1lbnRTdGF0dXNlczogTWFwPHN0cmluZywgRGVwbG95bWVudFN0YXR1cz4gPSBuZXcgTWFwKCk7XG4gIHByaXZhdGUgdmFsaWRhdGlvbkhpc3Rvcnk6IFZhbGlkYXRpb25SZXN1bHRbXSA9IFtdO1xuXG4gIGNvbnN0cnVjdG9yKHNhbU1hbmFnZXI6IFNBTUxvY2FsTWFuYWdlciwgY29uZmlnOiBWYWxpZGF0aW9uQ29uZmlnKSB7XG4gICAgc3VwZXIoKTtcbiAgICB0aGlzLnNhbU1hbmFnZXIgPSBzYW1NYW5hZ2VyO1xuICAgIHRoaXMuY29uZmlnID0gY29uZmlnO1xuICB9XG5cbiAgLyoqXG4gICAqIFZhbGlkYXRlIGEgZnVuY3Rpb24gZGVwbG95bWVudFxuICAgKi9cbiAgYXN5bmMgdmFsaWRhdGVEZXBsb3ltZW50KGZ1bmN0aW9uTmFtZTogc3RyaW5nKTogUHJvbWlzZTxWYWxpZGF0aW9uUmVzdWx0PiB7XG4gICAgY29uc3Qgc3RhcnRUaW1lID0gRGF0ZS5ub3coKTtcbiAgICBcbiAgICB0aGlzLmxvZ2dlci5pbmZvKCdTdGFydGluZyBkZXBsb3ltZW50IHZhbGlkYXRpb24nLCB7IGZ1bmN0aW9uTmFtZSB9KTtcbiAgICBcbiAgICAvLyBVcGRhdGUgZGVwbG95bWVudCBzdGF0dXNcbiAgICB0aGlzLnVwZGF0ZURlcGxveW1lbnRTdGF0dXMoZnVuY3Rpb25OYW1lLCAndmFsaWRhdGluZycpO1xuXG4gICAgY29uc3QgdmFsaWRhdGlvblJlc3VsdDogVmFsaWRhdGlvblJlc3VsdCA9IHtcbiAgICAgIGZ1bmN0aW9uTmFtZSxcbiAgICAgIHRpbWVzdGFtcDogbmV3IERhdGUoKSxcbiAgICAgIHN1Y2Nlc3M6IGZhbHNlLFxuICAgICAgY2hlY2tzOiBbXSxcbiAgICAgIGR1cmF0aW9uOiAwXG4gICAgfTtcblxuICAgIHRyeSB7XG4gICAgICAvLyBQZXJmb3JtIGJhc2ljIGhlYWx0aCBjaGVja3NcbiAgICAgIGNvbnN0IGJhc2ljQ2hlY2tzID0gYXdhaXQgdGhpcy5wZXJmb3JtQmFzaWNIZWFsdGhDaGVja3MoZnVuY3Rpb25OYW1lKTtcbiAgICAgIHZhbGlkYXRpb25SZXN1bHQuY2hlY2tzLnB1c2goLi4uYmFzaWNDaGVja3MpO1xuXG4gICAgICAvLyBQZXJmb3JtIGN1c3RvbSBoZWFsdGggY2hlY2tzXG4gICAgICBjb25zdCBjdXN0b21DaGVja3MgPSBhd2FpdCB0aGlzLnBlcmZvcm1DdXN0b21IZWFsdGhDaGVja3MoZnVuY3Rpb25OYW1lKTtcbiAgICAgIHZhbGlkYXRpb25SZXN1bHQuY2hlY2tzLnB1c2goLi4uY3VzdG9tQ2hlY2tzKTtcblxuICAgICAgLy8gUGVyZm9ybSBwZXJmb3JtYW5jZSB2YWxpZGF0aW9uIGlmIGVuYWJsZWRcbiAgICAgIGlmICh0aGlzLmNvbmZpZy5lbmFibGVQZXJmb3JtYW5jZVZhbGlkYXRpb24pIHtcbiAgICAgICAgdmFsaWRhdGlvblJlc3VsdC5wZXJmb3JtYW5jZU1ldHJpY3MgPSBhd2FpdCB0aGlzLnBlcmZvcm1QZXJmb3JtYW5jZVZhbGlkYXRpb24oZnVuY3Rpb25OYW1lKTtcbiAgICAgIH1cblxuICAgICAgLy8gRGV0ZXJtaW5lIG92ZXJhbGwgc3VjY2Vzc1xuICAgICAgY29uc3QgYWxsQ2hlY2tzU3VjY2Vzc2Z1bCA9IHZhbGlkYXRpb25SZXN1bHQuY2hlY2tzLmV2ZXJ5KGNoZWNrID0+IGNoZWNrLnN1Y2Nlc3MpO1xuICAgICAgY29uc3QgcGVyZm9ybWFuY2VWYWxpZCA9IHRoaXMuY29uZmlnLmVuYWJsZVBlcmZvcm1hbmNlVmFsaWRhdGlvbiBcbiAgICAgICAgPyB0aGlzLnZhbGlkYXRlUGVyZm9ybWFuY2VNZXRyaWNzKHZhbGlkYXRpb25SZXN1bHQucGVyZm9ybWFuY2VNZXRyaWNzISlcbiAgICAgICAgOiB0cnVlO1xuXG4gICAgICB2YWxpZGF0aW9uUmVzdWx0LnN1Y2Nlc3MgPSBhbGxDaGVja3NTdWNjZXNzZnVsICYmIHBlcmZvcm1hbmNlVmFsaWQ7XG4gICAgICB2YWxpZGF0aW9uUmVzdWx0LmR1cmF0aW9uID0gRGF0ZS5ub3coKSAtIHN0YXJ0VGltZTtcblxuICAgICAgLy8gVXBkYXRlIGRlcGxveW1lbnQgc3RhdHVzXG4gICAgICB0aGlzLnVwZGF0ZURlcGxveW1lbnRTdGF0dXMoXG4gICAgICAgIGZ1bmN0aW9uTmFtZSwgXG4gICAgICAgIHZhbGlkYXRpb25SZXN1bHQuc3VjY2VzcyA/ICdoZWFsdGh5JyA6ICd1bmhlYWx0aHknLFxuICAgICAgICB2YWxpZGF0aW9uUmVzdWx0XG4gICAgICApO1xuXG4gICAgICB0aGlzLmxvZ2dlci5pbmZvKCdEZXBsb3ltZW50IHZhbGlkYXRpb24gY29tcGxldGVkJywge1xuICAgICAgICBmdW5jdGlvbk5hbWUsXG4gICAgICAgIHN1Y2Nlc3M6IHZhbGlkYXRpb25SZXN1bHQuc3VjY2VzcyxcbiAgICAgICAgZHVyYXRpb246IHZhbGlkYXRpb25SZXN1bHQuZHVyYXRpb24sXG4gICAgICAgIGNoZWNrc0NvdW50OiB2YWxpZGF0aW9uUmVzdWx0LmNoZWNrcy5sZW5ndGhcbiAgICAgIH0pO1xuXG4gICAgfSBjYXRjaCAoZXJyb3I6IGFueSkge1xuICAgICAgdmFsaWRhdGlvblJlc3VsdC5zdWNjZXNzID0gZmFsc2U7XG4gICAgICB2YWxpZGF0aW9uUmVzdWx0LmVycm9yID0gZXJyb3IubWVzc2FnZTtcbiAgICAgIHZhbGlkYXRpb25SZXN1bHQuZHVyYXRpb24gPSBEYXRlLm5vdygpIC0gc3RhcnRUaW1lO1xuXG4gICAgICB0aGlzLnVwZGF0ZURlcGxveW1lbnRTdGF0dXMoZnVuY3Rpb25OYW1lLCAnZmFpbGVkJywgdmFsaWRhdGlvblJlc3VsdCwgZXJyb3IubWVzc2FnZSk7XG5cbiAgICAgIHRoaXMubG9nZ2VyLmVycm9yKCdEZXBsb3ltZW50IHZhbGlkYXRpb24gZmFpbGVkJywge1xuICAgICAgICBmdW5jdGlvbk5hbWUsXG4gICAgICAgIGVycm9yOiBlcnJvci5tZXNzYWdlLFxuICAgICAgICBkdXJhdGlvbjogdmFsaWRhdGlvblJlc3VsdC5kdXJhdGlvblxuICAgICAgfSk7XG4gICAgfVxuXG4gICAgLy8gU3RvcmUgdmFsaWRhdGlvbiByZXN1bHRcbiAgICB0aGlzLnZhbGlkYXRpb25IaXN0b3J5LnB1c2godmFsaWRhdGlvblJlc3VsdCk7XG4gICAgXG4gICAgLy8gS2VlcCBvbmx5IGxhc3QgNTAgdmFsaWRhdGlvbiByZXN1bHRzXG4gICAgaWYgKHRoaXMudmFsaWRhdGlvbkhpc3RvcnkubGVuZ3RoID4gNTApIHtcbiAgICAgIHRoaXMudmFsaWRhdGlvbkhpc3RvcnkgPSB0aGlzLnZhbGlkYXRpb25IaXN0b3J5LnNsaWNlKC01MCk7XG4gICAgfVxuXG4gICAgdGhpcy5lbWl0KCd2YWxpZGF0aW9uQ29tcGxldGVkJywgdmFsaWRhdGlvblJlc3VsdCk7XG4gICAgcmV0dXJuIHZhbGlkYXRpb25SZXN1bHQ7XG4gIH1cblxuICBwcml2YXRlIGFzeW5jIHBlcmZvcm1CYXNpY0hlYWx0aENoZWNrcyhmdW5jdGlvbk5hbWU6IHN0cmluZyk6IFByb21pc2U8SGVhbHRoQ2hlY2tSZXN1bHRbXT4ge1xuICAgIGNvbnN0IGNoZWNrczogSGVhbHRoQ2hlY2tSZXN1bHRbXSA9IFtdO1xuXG4gICAgLy8gQ2hlY2sgMTogU0FNIExvY2FsIGhlYWx0aFxuICAgIGNvbnN0IHNhbUhlYWx0aENoZWNrID0gYXdhaXQgdGhpcy5jaGVja1NBTUhlYWx0aCgpO1xuICAgIGNoZWNrcy5wdXNoKHNhbUhlYWx0aENoZWNrKTtcblxuICAgIC8vIENoZWNrIDI6IEZ1bmN0aW9uIGVuZHBvaW50IGF2YWlsYWJpbGl0eVxuICAgIGNvbnN0IGVuZHBvaW50Q2hlY2sgPSBhd2FpdCB0aGlzLmNoZWNrRnVuY3Rpb25FbmRwb2ludChmdW5jdGlvbk5hbWUpO1xuICAgIGNoZWNrcy5wdXNoKGVuZHBvaW50Q2hlY2spO1xuXG4gICAgLy8gQ2hlY2sgMzogRnVuY3Rpb24gcmVzcG9uc2UgdmFsaWRhdGlvblxuICAgIGNvbnN0IHJlc3BvbnNlQ2hlY2sgPSBhd2FpdCB0aGlzLmNoZWNrRnVuY3Rpb25SZXNwb25zZShmdW5jdGlvbk5hbWUpO1xuICAgIGNoZWNrcy5wdXNoKHJlc3BvbnNlQ2hlY2spO1xuXG4gICAgcmV0dXJuIGNoZWNrcztcbiAgfVxuXG4gIHByaXZhdGUgYXN5bmMgY2hlY2tTQU1IZWFsdGgoKTogUHJvbWlzZTxIZWFsdGhDaGVja1Jlc3VsdD4ge1xuICAgIGNvbnN0IHN0YXJ0VGltZSA9IERhdGUubm93KCk7XG4gICAgXG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IGlzSGVhbHRoeSA9IGF3YWl0IHRoaXMuc2FtTWFuYWdlci5pc0hlYWx0aHkoKTtcbiAgICAgIGNvbnN0IHJlc3BvbnNlVGltZSA9IERhdGUubm93KCkgLSBzdGFydFRpbWU7XG5cbiAgICAgIHJldHVybiB7XG4gICAgICAgIG5hbWU6ICdTQU0gTG9jYWwgSGVhbHRoJyxcbiAgICAgICAgc3VjY2VzczogaXNIZWFsdGh5LFxuICAgICAgICByZXNwb25zZVRpbWUsXG4gICAgICAgIGRldGFpbHM6IHsgaGVhbHRoeTogaXNIZWFsdGh5IH1cbiAgICAgIH07XG4gICAgfSBjYXRjaCAoZXJyb3I6IGFueSkge1xuICAgICAgcmV0dXJuIHtcbiAgICAgICAgbmFtZTogJ1NBTSBMb2NhbCBIZWFsdGgnLFxuICAgICAgICBzdWNjZXNzOiBmYWxzZSxcbiAgICAgICAgcmVzcG9uc2VUaW1lOiBEYXRlLm5vdygpIC0gc3RhcnRUaW1lLFxuICAgICAgICBlcnJvcjogZXJyb3IubWVzc2FnZVxuICAgICAgfTtcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIGFzeW5jIGNoZWNrRnVuY3Rpb25FbmRwb2ludChmdW5jdGlvbk5hbWU6IHN0cmluZyk6IFByb21pc2U8SGVhbHRoQ2hlY2tSZXN1bHQ+IHtcbiAgICBjb25zdCBzdGFydFRpbWUgPSBEYXRlLm5vdygpO1xuICAgIGNvbnN0IHNhbUNvbmZpZyA9IHRoaXMuc2FtTWFuYWdlci5nZXRDb25maWcoKTtcbiAgICBjb25zdCBiYXNlVXJsID0gYGh0dHA6Ly9sb2NhbGhvc3Q6JHtzYW1Db25maWcucG9ydH1gO1xuXG4gICAgdHJ5IHtcbiAgICAgIC8vIFRyeSB0byByZWFjaCB0aGUgZnVuY3Rpb24gZW5kcG9pbnRcbiAgICAgIGNvbnN0IHJlc3BvbnNlID0gYXdhaXQgYXhpb3MuZ2V0KGAke2Jhc2VVcmx9LyR7ZnVuY3Rpb25OYW1lfWAsIHtcbiAgICAgICAgdGltZW91dDogdGhpcy5jb25maWcuaGVhbHRoQ2hlY2tUaW1lb3V0LFxuICAgICAgICB2YWxpZGF0ZVN0YXR1czogKCkgPT4gdHJ1ZSAvLyBBY2NlcHQgYW55IHN0YXR1cyBjb2RlXG4gICAgICB9KTtcblxuICAgICAgY29uc3QgcmVzcG9uc2VUaW1lID0gRGF0ZS5ub3coKSAtIHN0YXJ0VGltZTtcbiAgICAgIGNvbnN0IHN1Y2Nlc3MgPSByZXNwb25zZS5zdGF0dXMgPCA1MDA7IC8vIENvbnNpZGVyIDR4eCBhcyBzdWNjZXNzIChlbmRwb2ludCBleGlzdHMpXG5cbiAgICAgIHJldHVybiB7XG4gICAgICAgIG5hbWU6ICdGdW5jdGlvbiBFbmRwb2ludCBBdmFpbGFiaWxpdHknLFxuICAgICAgICBzdWNjZXNzLFxuICAgICAgICByZXNwb25zZVRpbWUsXG4gICAgICAgIHN0YXR1c0NvZGU6IHJlc3BvbnNlLnN0YXR1cyxcbiAgICAgICAgZGV0YWlsczoge1xuICAgICAgICAgIHVybDogYCR7YmFzZVVybH0vJHtmdW5jdGlvbk5hbWV9YCxcbiAgICAgICAgICBzdGF0dXM6IHJlc3BvbnNlLnN0YXR1cyxcbiAgICAgICAgICBzdGF0dXNUZXh0OiByZXNwb25zZS5zdGF0dXNUZXh0XG4gICAgICAgIH1cbiAgICAgIH07XG4gICAgfSBjYXRjaCAoZXJyb3I6IGFueSkge1xuICAgICAgcmV0dXJuIHtcbiAgICAgICAgbmFtZTogJ0Z1bmN0aW9uIEVuZHBvaW50IEF2YWlsYWJpbGl0eScsXG4gICAgICAgIHN1Y2Nlc3M6IGZhbHNlLFxuICAgICAgICByZXNwb25zZVRpbWU6IERhdGUubm93KCkgLSBzdGFydFRpbWUsXG4gICAgICAgIGVycm9yOiBlcnJvci5tZXNzYWdlLFxuICAgICAgICBkZXRhaWxzOiB7XG4gICAgICAgICAgdXJsOiBgJHtiYXNlVXJsfS8ke2Z1bmN0aW9uTmFtZX1gLFxuICAgICAgICAgIGVycm9yQ29kZTogZXJyb3IuY29kZVxuICAgICAgICB9XG4gICAgICB9O1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgYXN5bmMgY2hlY2tGdW5jdGlvblJlc3BvbnNlKGZ1bmN0aW9uTmFtZTogc3RyaW5nKTogUHJvbWlzZTxIZWFsdGhDaGVja1Jlc3VsdD4ge1xuICAgIGNvbnN0IHN0YXJ0VGltZSA9IERhdGUubm93KCk7XG5cbiAgICB0cnkge1xuICAgICAgLy8gVHJ5IHRvIGludm9rZSB0aGUgZnVuY3Rpb24gd2l0aCBhIHNpbXBsZSBoZWFsdGggY2hlY2sgcGF5bG9hZFxuICAgICAgY29uc3QgcmVzcG9uc2UgPSBhd2FpdCB0aGlzLnNhbU1hbmFnZXIuaW52b2tlRnVuY3Rpb24oZnVuY3Rpb25OYW1lLCB7XG4gICAgICAgIGh0dHBNZXRob2Q6ICdHRVQnLFxuICAgICAgICBwYXRoOiAnL2hlYWx0aCcsXG4gICAgICAgIGhlYWRlcnM6IHtcbiAgICAgICAgICAnQ29udGVudC1UeXBlJzogJ2FwcGxpY2F0aW9uL2pzb24nXG4gICAgICAgIH0sXG4gICAgICAgIGJvZHk6IG51bGxcbiAgICAgIH0pO1xuXG4gICAgICBjb25zdCByZXNwb25zZVRpbWUgPSBEYXRlLm5vdygpIC0gc3RhcnRUaW1lO1xuICAgICAgY29uc3Qgc3VjY2VzcyA9IHJlc3BvbnNlICYmIHR5cGVvZiByZXNwb25zZSA9PT0gJ29iamVjdCc7XG5cbiAgICAgIHJldHVybiB7XG4gICAgICAgIG5hbWU6ICdGdW5jdGlvbiBSZXNwb25zZSBWYWxpZGF0aW9uJyxcbiAgICAgICAgc3VjY2VzcyxcbiAgICAgICAgcmVzcG9uc2VUaW1lLFxuICAgICAgICBkZXRhaWxzOiB7XG4gICAgICAgICAgaGFzUmVzcG9uc2U6ICEhcmVzcG9uc2UsXG4gICAgICAgICAgcmVzcG9uc2VUeXBlOiB0eXBlb2YgcmVzcG9uc2VcbiAgICAgICAgfVxuICAgICAgfTtcbiAgICB9IGNhdGNoIChlcnJvcjogYW55KSB7XG4gICAgICByZXR1cm4ge1xuICAgICAgICBuYW1lOiAnRnVuY3Rpb24gUmVzcG9uc2UgVmFsaWRhdGlvbicsXG4gICAgICAgIHN1Y2Nlc3M6IGZhbHNlLFxuICAgICAgICByZXNwb25zZVRpbWU6IERhdGUubm93KCkgLSBzdGFydFRpbWUsXG4gICAgICAgIGVycm9yOiBlcnJvci5tZXNzYWdlXG4gICAgICB9O1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgYXN5bmMgcGVyZm9ybUN1c3RvbUhlYWx0aENoZWNrcyhmdW5jdGlvbk5hbWU6IHN0cmluZyk6IFByb21pc2U8SGVhbHRoQ2hlY2tSZXN1bHRbXT4ge1xuICAgIGNvbnN0IGNoZWNrczogSGVhbHRoQ2hlY2tSZXN1bHRbXSA9IFtdO1xuICAgIGNvbnN0IHNhbUNvbmZpZyA9IHRoaXMuc2FtTWFuYWdlci5nZXRDb25maWcoKTtcbiAgICBjb25zdCBiYXNlVXJsID0gYGh0dHA6Ly9sb2NhbGhvc3Q6JHtzYW1Db25maWcucG9ydH1gO1xuXG4gICAgZm9yIChjb25zdCBjdXN0b21DaGVjayBvZiB0aGlzLmNvbmZpZy5jdXN0b21IZWFsdGhDaGVja3MpIHtcbiAgICAgIGNvbnN0IHN0YXJ0VGltZSA9IERhdGUubm93KCk7XG4gICAgICBcbiAgICAgIHRyeSB7XG4gICAgICAgIGNvbnN0IHVybCA9IGAke2Jhc2VVcmx9JHtjdXN0b21DaGVjay5lbmRwb2ludH1gO1xuICAgICAgICBjb25zdCBheGlvc0NvbmZpZyA9IHtcbiAgICAgICAgICBtZXRob2Q6IGN1c3RvbUNoZWNrLm1ldGhvZCxcbiAgICAgICAgICB1cmwsXG4gICAgICAgICAgdGltZW91dDogY3VzdG9tQ2hlY2sudGltZW91dCxcbiAgICAgICAgICB2YWxpZGF0ZVN0YXR1czogKCkgPT4gdHJ1ZVxuICAgICAgICB9O1xuXG4gICAgICAgIGlmIChjdXN0b21DaGVjay5wYXlsb2FkICYmIFsnUE9TVCcsICdQVVQnXS5pbmNsdWRlcyhjdXN0b21DaGVjay5tZXRob2QpKSB7XG4gICAgICAgICAgYXhpb3NDb25maWdbJ2RhdGEnXSA9IGN1c3RvbUNoZWNrLnBheWxvYWQ7XG4gICAgICAgICAgYXhpb3NDb25maWdbJ2hlYWRlcnMnXSA9IHsgJ0NvbnRlbnQtVHlwZSc6ICdhcHBsaWNhdGlvbi9qc29uJyB9O1xuICAgICAgICB9XG5cbiAgICAgICAgY29uc3QgcmVzcG9uc2U6IEF4aW9zUmVzcG9uc2UgPSBhd2FpdCBheGlvcyhheGlvc0NvbmZpZyk7XG4gICAgICAgIGNvbnN0IHJlc3BvbnNlVGltZSA9IERhdGUubm93KCkgLSBzdGFydFRpbWU7XG4gICAgICAgIFxuICAgICAgICBjb25zdCBzdGF0dXNNYXRjaGVzID0gcmVzcG9uc2Uuc3RhdHVzID09PSBjdXN0b21DaGVjay5leHBlY3RlZFN0YXR1cztcbiAgICAgICAgY29uc3QgcmVzcG9uc2VNYXRjaGVzID0gY3VzdG9tQ2hlY2suZXhwZWN0ZWRSZXNwb25zZSBcbiAgICAgICAgICA/IHRoaXMuY29tcGFyZVJlc3BvbnNlcyhyZXNwb25zZS5kYXRhLCBjdXN0b21DaGVjay5leHBlY3RlZFJlc3BvbnNlKVxuICAgICAgICAgIDogdHJ1ZTtcblxuICAgICAgICBjb25zdCBzdWNjZXNzID0gc3RhdHVzTWF0Y2hlcyAmJiByZXNwb25zZU1hdGNoZXM7XG5cbiAgICAgICAgY2hlY2tzLnB1c2goe1xuICAgICAgICAgIG5hbWU6IGN1c3RvbUNoZWNrLm5hbWUsXG4gICAgICAgICAgc3VjY2VzcyxcbiAgICAgICAgICByZXNwb25zZVRpbWUsXG4gICAgICAgICAgc3RhdHVzQ29kZTogcmVzcG9uc2Uuc3RhdHVzLFxuICAgICAgICAgIGRldGFpbHM6IHtcbiAgICAgICAgICAgIHVybCxcbiAgICAgICAgICAgIGV4cGVjdGVkU3RhdHVzOiBjdXN0b21DaGVjay5leHBlY3RlZFN0YXR1cyxcbiAgICAgICAgICAgIGFjdHVhbFN0YXR1czogcmVzcG9uc2Uuc3RhdHVzLFxuICAgICAgICAgICAgc3RhdHVzTWF0Y2hlcyxcbiAgICAgICAgICAgIHJlc3BvbnNlTWF0Y2hlcyxcbiAgICAgICAgICAgIHJlc3BvbnNlOiByZXNwb25zZS5kYXRhXG4gICAgICAgICAgfVxuICAgICAgICB9KTtcblxuICAgICAgfSBjYXRjaCAoZXJyb3I6IGFueSkge1xuICAgICAgICBjaGVja3MucHVzaCh7XG4gICAgICAgICAgbmFtZTogY3VzdG9tQ2hlY2submFtZSxcbiAgICAgICAgICBzdWNjZXNzOiBmYWxzZSxcbiAgICAgICAgICByZXNwb25zZVRpbWU6IERhdGUubm93KCkgLSBzdGFydFRpbWUsXG4gICAgICAgICAgZXJyb3I6IGVycm9yLm1lc3NhZ2UsXG4gICAgICAgICAgZGV0YWlsczoge1xuICAgICAgICAgICAgdXJsOiBgJHtiYXNlVXJsfSR7Y3VzdG9tQ2hlY2suZW5kcG9pbnR9YCxcbiAgICAgICAgICAgIGV4cGVjdGVkU3RhdHVzOiBjdXN0b21DaGVjay5leHBlY3RlZFN0YXR1c1xuICAgICAgICAgIH1cbiAgICAgICAgfSk7XG4gICAgICB9XG4gICAgfVxuXG4gICAgcmV0dXJuIGNoZWNrcztcbiAgfVxuXG4gIHByaXZhdGUgYXN5bmMgcGVyZm9ybVBlcmZvcm1hbmNlVmFsaWRhdGlvbihmdW5jdGlvbk5hbWU6IHN0cmluZyk6IFByb21pc2U8UGVyZm9ybWFuY2VNZXRyaWNzPiB7XG4gICAgY29uc3QgaXRlcmF0aW9ucyA9IDEwO1xuICAgIGNvbnN0IHJlc3BvbnNlVGltZXM6IG51bWJlcltdID0gW107XG4gICAgbGV0IHN1Y2Nlc3NDb3VudCA9IDA7XG5cbiAgICB0aGlzLmxvZ2dlci5kZWJ1ZygnU3RhcnRpbmcgcGVyZm9ybWFuY2UgdmFsaWRhdGlvbicsIHsgZnVuY3Rpb25OYW1lLCBpdGVyYXRpb25zIH0pO1xuXG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBpdGVyYXRpb25zOyBpKyspIHtcbiAgICAgIGNvbnN0IHN0YXJ0VGltZSA9IERhdGUubm93KCk7XG4gICAgICBcbiAgICAgIHRyeSB7XG4gICAgICAgIGF3YWl0IHRoaXMuc2FtTWFuYWdlci5pbnZva2VGdW5jdGlvbihmdW5jdGlvbk5hbWUsIHtcbiAgICAgICAgICBodHRwTWV0aG9kOiAnR0VUJyxcbiAgICAgICAgICBwYXRoOiAnL2hlYWx0aCcsXG4gICAgICAgICAgaGVhZGVyczoge30sXG4gICAgICAgICAgYm9keTogbnVsbFxuICAgICAgICB9KTtcbiAgICAgICAgXG4gICAgICAgIGNvbnN0IHJlc3BvbnNlVGltZSA9IERhdGUubm93KCkgLSBzdGFydFRpbWU7XG4gICAgICAgIHJlc3BvbnNlVGltZXMucHVzaChyZXNwb25zZVRpbWUpO1xuICAgICAgICBzdWNjZXNzQ291bnQrKztcbiAgICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICAgIC8vIENvdW50IGFzIGZhaWxlZCByZXF1ZXN0XG4gICAgICAgIHJlc3BvbnNlVGltZXMucHVzaCh0aGlzLmNvbmZpZy5oZWFsdGhDaGVja1RpbWVvdXQpO1xuICAgICAgfVxuICAgIH1cblxuICAgIGNvbnN0IGF2ZXJhZ2VSZXNwb25zZVRpbWUgPSByZXNwb25zZVRpbWVzLnJlZHVjZSgoc3VtLCB0aW1lKSA9PiBzdW0gKyB0aW1lLCAwKSAvIHJlc3BvbnNlVGltZXMubGVuZ3RoO1xuICAgIGNvbnN0IHN1Y2Nlc3NSYXRlID0gKHN1Y2Nlc3NDb3VudCAvIGl0ZXJhdGlvbnMpICogMTAwO1xuICAgIGNvbnN0IHRocm91Z2hwdXQgPSAxMDAwIC8gYXZlcmFnZVJlc3BvbnNlVGltZTsgLy8gcmVxdWVzdHMgcGVyIHNlY29uZFxuXG4gICAgcmV0dXJuIHtcbiAgICAgIHJlc3BvbnNlVGltZTogYXZlcmFnZVJlc3BvbnNlVGltZSxcbiAgICAgIG1lbW9yeVVzYWdlOiAwLCAvLyBXb3VsZCBiZSBpbXBsZW1lbnRlZCB3aXRoIGFjdHVhbCBtZW1vcnkgbW9uaXRvcmluZ1xuICAgICAgY3B1VXNhZ2U6IDAsIC8vIFdvdWxkIGJlIGltcGxlbWVudGVkIHdpdGggYWN0dWFsIENQVSBtb25pdG9yaW5nXG4gICAgICBzdWNjZXNzUmF0ZSxcbiAgICAgIHRocm91Z2hwdXRcbiAgICB9O1xuICB9XG5cbiAgcHJpdmF0ZSB2YWxpZGF0ZVBlcmZvcm1hbmNlTWV0cmljcyhtZXRyaWNzOiBQZXJmb3JtYW5jZU1ldHJpY3MpOiBib29sZWFuIHtcbiAgICBjb25zdCB0aHJlc2hvbGRzID0gdGhpcy5jb25maWcucGVyZm9ybWFuY2VUaHJlc2hvbGRzO1xuICAgIFxuICAgIHJldHVybiAoXG4gICAgICBtZXRyaWNzLnJlc3BvbnNlVGltZSA8PSB0aHJlc2hvbGRzLm1heFJlc3BvbnNlVGltZSAmJlxuICAgICAgbWV0cmljcy5tZW1vcnlVc2FnZSA8PSB0aHJlc2hvbGRzLm1heE1lbW9yeVVzYWdlICYmXG4gICAgICBtZXRyaWNzLmNwdVVzYWdlIDw9IHRocmVzaG9sZHMubWF4Q3B1VXNhZ2UgJiZcbiAgICAgIG1ldHJpY3Muc3VjY2Vzc1JhdGUgPj0gdGhyZXNob2xkcy5taW5TdWNjZXNzUmF0ZVxuICAgICk7XG4gIH1cblxuICBwcml2YXRlIGNvbXBhcmVSZXNwb25zZXMoYWN0dWFsOiBhbnksIGV4cGVjdGVkOiBhbnkpOiBib29sZWFuIHtcbiAgICB0cnkge1xuICAgICAgcmV0dXJuIEpTT04uc3RyaW5naWZ5KGFjdHVhbCkgPT09IEpTT04uc3RyaW5naWZ5KGV4cGVjdGVkKTtcbiAgICB9IGNhdGNoIHtcbiAgICAgIHJldHVybiBhY3R1YWwgPT09IGV4cGVjdGVkO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgdXBkYXRlRGVwbG95bWVudFN0YXR1cyhcbiAgICBmdW5jdGlvbk5hbWU6IHN0cmluZywgXG4gICAgc3RhdHVzOiBEZXBsb3ltZW50U3RhdHVzWydzdGF0dXMnXSxcbiAgICB2YWxpZGF0aW9uUmVzdWx0cz86IFZhbGlkYXRpb25SZXN1bHQsXG4gICAgZXJyb3I/OiBzdHJpbmdcbiAgKTogdm9pZCB7XG4gICAgY29uc3QgZGVwbG95bWVudFN0YXR1czogRGVwbG95bWVudFN0YXR1cyA9IHtcbiAgICAgIGZ1bmN0aW9uTmFtZSxcbiAgICAgIHN0YXR1cyxcbiAgICAgIHRpbWVzdGFtcDogbmV3IERhdGUoKSxcbiAgICAgIHZhbGlkYXRpb25SZXN1bHRzLFxuICAgICAgZXJyb3JcbiAgICB9O1xuXG4gICAgdGhpcy5kZXBsb3ltZW50U3RhdHVzZXMuc2V0KGZ1bmN0aW9uTmFtZSwgZGVwbG95bWVudFN0YXR1cyk7XG4gICAgdGhpcy5lbWl0KCdzdGF0dXNVcGRhdGVkJywgZGVwbG95bWVudFN0YXR1cyk7XG4gIH1cblxuICAvKipcbiAgICogUGVyZm9ybSBhdXRvbWF0aWMgcm9sbGJhY2sgdmFsaWRhdGlvblxuICAgKi9cbiAgYXN5bmMgc2hvdWxkUm9sbGJhY2sodmFsaWRhdGlvblJlc3VsdDogVmFsaWRhdGlvblJlc3VsdCk6IFByb21pc2U8Ym9vbGVhbj4ge1xuICAgIGlmICh2YWxpZGF0aW9uUmVzdWx0LnN1Y2Nlc3MpIHtcbiAgICAgIHJldHVybiBmYWxzZTtcbiAgICB9XG5cbiAgICAvLyBDaGVjayBpZiBjcml0aWNhbCBoZWFsdGggY2hlY2tzIGZhaWxlZFxuICAgIGNvbnN0IGNyaXRpY2FsQ2hlY2tzID0gWydTQU0gTG9jYWwgSGVhbHRoJywgJ0Z1bmN0aW9uIEVuZHBvaW50IEF2YWlsYWJpbGl0eSddO1xuICAgIGNvbnN0IGNyaXRpY2FsRmFpbHVyZXMgPSB2YWxpZGF0aW9uUmVzdWx0LmNoZWNrcy5maWx0ZXIoY2hlY2sgPT4gXG4gICAgICBjcml0aWNhbENoZWNrcy5pbmNsdWRlcyhjaGVjay5uYW1lKSAmJiAhY2hlY2suc3VjY2Vzc1xuICAgICk7XG5cbiAgICBpZiAoY3JpdGljYWxGYWlsdXJlcy5sZW5ndGggPiAwKSB7XG4gICAgICB0aGlzLmxvZ2dlci53YXJuKCdDcml0aWNhbCBoZWFsdGggY2hlY2tzIGZhaWxlZCwgcmVjb21tZW5kaW5nIHJvbGxiYWNrJywge1xuICAgICAgICBmdW5jdGlvbk5hbWU6IHZhbGlkYXRpb25SZXN1bHQuZnVuY3Rpb25OYW1lLFxuICAgICAgICBmYWlsZWRDaGVja3M6IGNyaXRpY2FsRmFpbHVyZXMubWFwKGMgPT4gYy5uYW1lKVxuICAgICAgfSk7XG4gICAgICByZXR1cm4gdHJ1ZTtcbiAgICB9XG5cbiAgICAvLyBDaGVjayBwZXJmb3JtYW5jZSB0aHJlc2hvbGRzXG4gICAgaWYgKHRoaXMuY29uZmlnLmVuYWJsZVBlcmZvcm1hbmNlVmFsaWRhdGlvbiAmJiB2YWxpZGF0aW9uUmVzdWx0LnBlcmZvcm1hbmNlTWV0cmljcykge1xuICAgICAgY29uc3QgcGVyZm9ybWFuY2VWYWxpZCA9IHRoaXMudmFsaWRhdGVQZXJmb3JtYW5jZU1ldHJpY3ModmFsaWRhdGlvblJlc3VsdC5wZXJmb3JtYW5jZU1ldHJpY3MpO1xuICAgICAgaWYgKCFwZXJmb3JtYW5jZVZhbGlkKSB7XG4gICAgICAgIHRoaXMubG9nZ2VyLndhcm4oJ1BlcmZvcm1hbmNlIHRocmVzaG9sZHMgZXhjZWVkZWQsIHJlY29tbWVuZGluZyByb2xsYmFjaycsIHtcbiAgICAgICAgICBmdW5jdGlvbk5hbWU6IHZhbGlkYXRpb25SZXN1bHQuZnVuY3Rpb25OYW1lLFxuICAgICAgICAgIG1ldHJpY3M6IHZhbGlkYXRpb25SZXN1bHQucGVyZm9ybWFuY2VNZXRyaWNzXG4gICAgICAgIH0pO1xuICAgICAgICByZXR1cm4gdHJ1ZTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICByZXR1cm4gZmFsc2U7XG4gIH1cblxuICAvKipcbiAgICogTW9uaXRvciBkZXBsb3ltZW50IHN0YXR1cyBjb250aW51b3VzbHlcbiAgICovXG4gIGFzeW5jIG1vbml0b3JEZXBsb3ltZW50KGZ1bmN0aW9uTmFtZTogc3RyaW5nLCBkdXJhdGlvbk1zOiBudW1iZXIgPSAzMDAwMCk6IFByb21pc2U8dm9pZD4ge1xuICAgIGNvbnN0IHN0YXJ0VGltZSA9IERhdGUubm93KCk7XG4gICAgY29uc3QgY2hlY2tJbnRlcnZhbCA9IDUwMDA7IC8vIENoZWNrIGV2ZXJ5IDUgc2Vjb25kc1xuXG4gICAgdGhpcy5sb2dnZXIuaW5mbygnU3RhcnRpbmcgZGVwbG95bWVudCBtb25pdG9yaW5nJywge1xuICAgICAgZnVuY3Rpb25OYW1lLFxuICAgICAgZHVyYXRpb246IGR1cmF0aW9uTXMsXG4gICAgICBjaGVja0ludGVydmFsXG4gICAgfSk7XG5cbiAgICBjb25zdCBtb25pdG9yaW5nVGltZXIgPSBzZXRJbnRlcnZhbChhc3luYyAoKSA9PiB7XG4gICAgICB0cnkge1xuICAgICAgICBjb25zdCB2YWxpZGF0aW9uUmVzdWx0ID0gYXdhaXQgdGhpcy52YWxpZGF0ZURlcGxveW1lbnQoZnVuY3Rpb25OYW1lKTtcbiAgICAgICAgXG4gICAgICAgIGlmICghdmFsaWRhdGlvblJlc3VsdC5zdWNjZXNzKSB7XG4gICAgICAgICAgY29uc3Qgc2hvdWxkUm9sbGJhY2sgPSBhd2FpdCB0aGlzLnNob3VsZFJvbGxiYWNrKHZhbGlkYXRpb25SZXN1bHQpO1xuICAgICAgICAgIGlmIChzaG91bGRSb2xsYmFjaykge1xuICAgICAgICAgICAgdGhpcy51cGRhdGVEZXBsb3ltZW50U3RhdHVzKGZ1bmN0aW9uTmFtZSwgJ2ZhaWxlZCcsIHZhbGlkYXRpb25SZXN1bHQpO1xuICAgICAgICAgICAgdGhpcy5lbWl0KCdyb2xsYmFja1JlY29tbWVuZGVkJywgeyBmdW5jdGlvbk5hbWUsIHZhbGlkYXRpb25SZXN1bHQgfSk7XG4gICAgICAgICAgICBjbGVhckludGVydmFsKG1vbml0b3JpbmdUaW1lcik7XG4gICAgICAgICAgICByZXR1cm47XG4gICAgICAgICAgfVxuICAgICAgICB9XG5cbiAgICAgICAgLy8gQ2hlY2sgaWYgbW9uaXRvcmluZyBkdXJhdGlvbiBoYXMgZWxhcHNlZFxuICAgICAgICBpZiAoRGF0ZS5ub3coKSAtIHN0YXJ0VGltZSA+PSBkdXJhdGlvbk1zKSB7XG4gICAgICAgICAgY2xlYXJJbnRlcnZhbChtb25pdG9yaW5nVGltZXIpO1xuICAgICAgICAgIHRoaXMubG9nZ2VyLmluZm8oJ0RlcGxveW1lbnQgbW9uaXRvcmluZyBjb21wbGV0ZWQnLCB7XG4gICAgICAgICAgICBmdW5jdGlvbk5hbWUsXG4gICAgICAgICAgICBmaW5hbFN0YXR1czogdmFsaWRhdGlvblJlc3VsdC5zdWNjZXNzID8gJ2hlYWx0aHknIDogJ3VuaGVhbHRoeSdcbiAgICAgICAgICB9KTtcbiAgICAgICAgfVxuICAgICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgICAgdGhpcy5sb2dnZXIuZXJyb3IoJ0Vycm9yIGR1cmluZyBkZXBsb3ltZW50IG1vbml0b3JpbmcnLCB7IGZ1bmN0aW9uTmFtZSB9LCBlcnJvcik7XG4gICAgICB9XG4gICAgfSwgY2hlY2tJbnRlcnZhbCk7XG4gIH1cblxuICAvKipcbiAgICogR2V0IGRlcGxveW1lbnQgc3RhdHVzIGZvciBhIGZ1bmN0aW9uXG4gICAqL1xuICBnZXREZXBsb3ltZW50U3RhdHVzKGZ1bmN0aW9uTmFtZTogc3RyaW5nKTogRGVwbG95bWVudFN0YXR1cyB8IHVuZGVmaW5lZCB7XG4gICAgcmV0dXJuIHRoaXMuZGVwbG95bWVudFN0YXR1c2VzLmdldChmdW5jdGlvbk5hbWUpO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldCBhbGwgZGVwbG95bWVudCBzdGF0dXNlc1xuICAgKi9cbiAgZ2V0QWxsRGVwbG95bWVudFN0YXR1c2VzKCk6IERlcGxveW1lbnRTdGF0dXNbXSB7XG4gICAgcmV0dXJuIEFycmF5LmZyb20odGhpcy5kZXBsb3ltZW50U3RhdHVzZXMudmFsdWVzKCkpO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldCB2YWxpZGF0aW9uIGhpc3RvcnlcbiAgICovXG4gIGdldFZhbGlkYXRpb25IaXN0b3J5KGZ1bmN0aW9uTmFtZT86IHN0cmluZywgbGltaXQ/OiBudW1iZXIpOiBWYWxpZGF0aW9uUmVzdWx0W10ge1xuICAgIGxldCBoaXN0b3J5ID0gWy4uLnRoaXMudmFsaWRhdGlvbkhpc3RvcnldLnJldmVyc2UoKTsgLy8gTW9zdCByZWNlbnQgZmlyc3RcbiAgICBcbiAgICBpZiAoZnVuY3Rpb25OYW1lKSB7XG4gICAgICBoaXN0b3J5ID0gaGlzdG9yeS5maWx0ZXIocmVzdWx0ID0+IHJlc3VsdC5mdW5jdGlvbk5hbWUgPT09IGZ1bmN0aW9uTmFtZSk7XG4gICAgfVxuICAgIFxuICAgIHJldHVybiBsaW1pdCA/IGhpc3Rvcnkuc2xpY2UoMCwgbGltaXQpIDogaGlzdG9yeTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDbGVhciB2YWxpZGF0aW9uIGhpc3RvcnlcbiAgICovXG4gIGNsZWFyVmFsaWRhdGlvbkhpc3RvcnkoKTogdm9pZCB7XG4gICAgdGhpcy52YWxpZGF0aW9uSGlzdG9yeS5sZW5ndGggPSAwO1xuICAgIHRoaXMuZGVwbG95bWVudFN0YXR1c2VzLmNsZWFyKCk7XG4gICAgdGhpcy5sb2dnZXIuaW5mbygnVmFsaWRhdGlvbiBoaXN0b3J5IGNsZWFyZWQnKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXQgY29uZmlndXJhdGlvblxuICAgKi9cbiAgZ2V0Q29uZmlnKCk6IFZhbGlkYXRpb25Db25maWcge1xuICAgIHJldHVybiB7IC4uLnRoaXMuY29uZmlnIH07XG4gIH1cblxuICAvKipcbiAgICogVXBkYXRlIGNvbmZpZ3VyYXRpb25cbiAgICovXG4gIHVwZGF0ZUNvbmZpZyhuZXdDb25maWc6IFBhcnRpYWw8VmFsaWRhdGlvbkNvbmZpZz4pOiB2b2lkIHtcbiAgICB0aGlzLmNvbmZpZyA9IHsgLi4udGhpcy5jb25maWcsIC4uLm5ld0NvbmZpZyB9O1xuICAgIHRoaXMubG9nZ2VyLmluZm8oJ0RlcGxveW1lbnQgdmFsaWRhdG9yIGNvbmZpZ3VyYXRpb24gdXBkYXRlZCcsIG5ld0NvbmZpZyk7XG4gIH1cbn0iXX0=