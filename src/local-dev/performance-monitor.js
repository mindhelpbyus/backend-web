#!/usr/bin/env ts-node
"use strict";
/**
 * Performance Monitoring Service
 * Tracks and analyzes performance metrics for the local development environment
 */
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PerformanceMonitor = void 0;
const events_1 = require("events");
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const os = __importStar(require("os"));
const axios_1 = __importDefault(require("axios"));
const config_manager_1 = require("./config-manager");
const logger_1 = require("../../shared/logger");
const logger = (0, logger_1.createLogger)('performance-monitor');
class PerformanceMonitor extends events_1.EventEmitter {
    constructor(config) {
        super();
        this.appConfig = config_manager_1.configManager.loadConfig();
        this.metrics = [];
        this.systemMetrics = [];
        this.lambdaMetrics = [];
        this.databaseMetrics = [];
        this.isRunning = false;
        this.lastNetworkStats = null;
        this.performanceReports = [];
        this.config = {
            enabled: true,
            interval: 30000, // 30 seconds
            retentionDays: 7,
            thresholds: {
                responseTime: 2000, // 2 seconds
                memoryUsage: 0.8, // 80%
                cpuUsage: 0.7, // 70%
                diskUsage: 0.9, // 90%
                errorRate: 0.05 // 5%
            },
            endpoints: [
                {
                    name: 'api-proxy-health',
                    url: `http://localhost:${config_manager_1.configManager.loadConfig().server.proxyPort}/health`,
                    method: 'GET',
                    timeout: 5000,
                    enabled: true
                },
                {
                    name: 'dynamodb-local',
                    url: `http://localhost:${config_manager_1.configManager.loadConfig().server.dynamodbPort}/`,
                    method: 'GET',
                    timeout: 5000,
                    enabled: true
                },
                {
                    name: 'therapists-list',
                    url: `http://localhost:${config_manager_1.configManager.loadConfig().server.proxyPort}/doctors/basic`,
                    method: 'GET',
                    timeout: 10000,
                    enabled: true
                },
                {
                    name: 'therapist-profile-test',
                    url: `http://localhost:${config_manager_1.configManager.loadConfig().server.proxyPort}/doctors/profile/test-doctor-1`,
                    method: 'GET',
                    timeout: 10000,
                    enabled: false // Disabled by default as it requires test data
                }
            ],
            ...config
        };
        this.metricsDir = path.join(__dirname, '../../performance-metrics');
        this.ensureDirectories();
    }
    /**
     * Start performance monitoring
     */
    start() {
        if (this.isRunning) {
            logger.warn('Performance monitor is already running');
            return;
        }
        if (!this.config.enabled) {
            logger.info('Performance monitor is disabled');
            return;
        }
        logger.info('Starting performance monitor', {
            interval: this.config.interval,
            endpoints: this.config.endpoints.filter(e => e.enabled).length
        });
        this.isRunning = true;
        // Start endpoint monitoring
        this.monitoringInterval = setInterval(() => {
            this.collectEndpointMetrics().catch(error => {
                logger.error('Error collecting endpoint metrics', {}, error);
            });
        }, this.config.interval);
        // Start system monitoring (more frequent)
        this.systemInterval = setInterval(() => {
            this.collectSystemMetrics().catch(error => {
                logger.error('Error collecting system metrics', {}, error);
            });
        }, 10000); // Every 10 seconds
        // Initial collection
        this.collectEndpointMetrics().catch(error => {
            logger.error('Error in initial endpoint metrics collection', {}, error);
        });
        this.collectSystemMetrics().catch(error => {
            logger.error('Error in initial system metrics collection', {}, error);
        });
        console.log('📈 Performance monitor started');
        this.emit('started');
    }
    /**
     * Stop performance monitoring
     */
    stop() {
        if (!this.isRunning) {
            return;
        }
        logger.info('Stopping performance monitor');
        this.isRunning = false;
        if (this.monitoringInterval) {
            clearInterval(this.monitoringInterval);
            this.monitoringInterval = undefined;
        }
        if (this.systemInterval) {
            clearInterval(this.systemInterval);
            this.systemInterval = undefined;
        }
        // Save final metrics
        this.saveMetrics().catch(error => {
            logger.error('Error saving final metrics', {}, error);
        });
        console.log('📈 Performance monitor stopped');
        this.emit('stopped');
    }
    /**
     * Record Lambda function performance metric
     */
    recordLambdaMetric(metric) {
        const lambdaMetric = {
            ...metric,
            timestamp: new Date()
        };
        this.lambdaMetrics.push(lambdaMetric);
        // Keep only last 10000 metrics
        if (this.lambdaMetrics.length > 10000) {
            this.lambdaMetrics.splice(0, this.lambdaMetrics.length - 10000);
        }
        this.emit('lambdaMetric', lambdaMetric);
        // Check for performance alerts
        if (metric.duration > 10000) { // 10 seconds
            this.emit('alert', {
                timestamp: new Date(),
                level: 'warning',
                message: `Long-running Lambda function: ${metric.functionName} took ${metric.duration}ms`,
                lambdaMetric
            });
        }
        if (metric.memoryUsed / metric.memoryLimit > 0.9) { // 90% memory usage
            this.emit('alert', {
                timestamp: new Date(),
                level: 'warning',
                message: `High memory usage in Lambda function: ${metric.functionName} used ${((metric.memoryUsed / metric.memoryLimit) * 100).toFixed(1)}%`,
                lambdaMetric
            });
        }
        if (metric.error) {
            this.emit('alert', {
                timestamp: new Date(),
                level: 'error',
                message: `Lambda function error: ${metric.functionName} - ${metric.error}`,
                lambdaMetric
            });
        }
    }
    /**
     * Record database performance metric
     */
    recordDatabaseMetric(metric) {
        const dbMetric = {
            ...metric,
            timestamp: new Date()
        };
        this.databaseMetrics.push(dbMetric);
        // Keep only last 10000 metrics
        if (this.databaseMetrics.length > 10000) {
            this.databaseMetrics.splice(0, this.databaseMetrics.length - 10000);
        }
        this.emit('databaseMetric', dbMetric);
        // Check for performance alerts
        if (metric.duration > 1000) { // 1 second
            this.emit('alert', {
                timestamp: new Date(),
                level: 'warning',
                message: `Slow database query: ${metric.operation} on ${metric.tableName} took ${metric.duration}ms`,
                databaseMetric: dbMetric
            });
        }
        if (metric.scannedCount && metric.itemCount && metric.scannedCount > metric.itemCount * 10) {
            this.emit('alert', {
                timestamp: new Date(),
                level: 'warning',
                message: `Inefficient database query: ${metric.operation} on ${metric.tableName} scanned ${metric.scannedCount} items but returned ${metric.itemCount}`,
                databaseMetric: dbMetric
            });
        }
        if (metric.error) {
            this.emit('alert', {
                timestamp: new Date(),
                level: 'error',
                message: `Database operation error: ${metric.operation} on ${metric.tableName} - ${metric.error}`,
                databaseMetric: dbMetric
            });
        }
    }
    /**
     * Get Lambda performance metrics
     */
    getLambdaMetrics(hours = 1) {
        const cutoffTime = new Date();
        cutoffTime.setHours(cutoffTime.getHours() - hours);
        return this.lambdaMetrics.filter(m => m.timestamp > cutoffTime);
    }
    /**
     * Get database performance metrics
     */
    getDatabaseMetrics(hours = 1) {
        const cutoffTime = new Date();
        cutoffTime.setHours(cutoffTime.getHours() - hours);
        return this.databaseMetrics.filter(m => m.timestamp > cutoffTime);
    }
    /**
     * Get performance metrics for a specific Lambda function
     */
    getLambdaFunctionMetrics(functionName, hours = 1) {
        const cutoffTime = new Date();
        cutoffTime.setHours(cutoffTime.getHours() - hours);
        return this.lambdaMetrics.filter(m => m.functionName === functionName && m.timestamp > cutoffTime);
    }
    /**
     * Get performance metrics for a specific database table
     */
    getTableMetrics(tableName, hours = 1) {
        const cutoffTime = new Date();
        cutoffTime.setHours(cutoffTime.getHours() - hours);
        return this.databaseMetrics.filter(m => m.tableName === tableName && m.timestamp > cutoffTime);
    }
    /**
     * Collect endpoint performance metrics
     */
    async collectEndpointMetrics() {
        const enabledEndpoints = this.config.endpoints.filter(e => e.enabled);
        for (const endpoint of enabledEndpoints) {
            try {
                const metric = await this.measureEndpoint(endpoint);
                this.metrics.push(metric);
                // Check for performance alerts
                this.checkPerformanceAlerts(metric);
                this.emit('metric', metric);
            }
            catch (error) {
                logger.error(`Failed to measure endpoint: ${endpoint.name}`, {}, error);
                // Create error metric
                const errorMetric = {
                    timestamp: new Date(),
                    endpoint: endpoint.name,
                    responseTime: 0,
                    statusCode: 0,
                    success: false,
                    error: error.message,
                    size: 0,
                    memoryUsage: this.getMemoryUsage(),
                    cpuUsage: await this.getCpuUsage()
                };
                this.metrics.push(errorMetric);
                this.emit('metric', errorMetric);
            }
        }
        // Clean old metrics
        this.cleanOldMetrics();
    }
    /**
     * Measure individual endpoint performance
     */
    async measureEndpoint(endpoint) {
        const startTime = Date.now();
        const startMemory = this.getMemoryUsage();
        const startCpu = await this.getCpuUsage();
        try {
            const response = await (0, axios_1.default)({
                method: endpoint.method,
                url: endpoint.url,
                data: endpoint.payload,
                headers: endpoint.headers,
                timeout: endpoint.timeout,
                validateStatus: () => true // Accept any status code
            });
            const endTime = Date.now();
            const responseTime = endTime - startTime;
            const endMemory = this.getMemoryUsage();
            const endCpu = await this.getCpuUsage();
            const responseSize = JSON.stringify(response.data).length;
            const success = response.status >= 200 && response.status < 400;
            return {
                timestamp: new Date(),
                endpoint: endpoint.name,
                responseTime,
                statusCode: response.status,
                success,
                size: responseSize,
                memoryUsage: Math.max(startMemory, endMemory),
                cpuUsage: Math.max(startCpu, endCpu)
            };
        }
        catch (error) {
            const endTime = Date.now();
            const responseTime = endTime - startTime;
            return {
                timestamp: new Date(),
                endpoint: endpoint.name,
                responseTime,
                statusCode: 0,
                success: false,
                error: error.message,
                size: 0,
                memoryUsage: this.getMemoryUsage(),
                cpuUsage: await this.getCpuUsage()
            };
        }
    }
    /**
     * Collect system performance metrics
     */
    async collectSystemMetrics() {
        try {
            const memory = this.getMemoryMetrics();
            const cpu = await this.getCpuMetrics();
            const disk = await this.getDiskMetrics();
            const network = await this.getNetworkMetrics();
            const systemMetric = {
                timestamp: new Date(),
                memory,
                cpu,
                disk,
                network
            };
            this.systemMetrics.push(systemMetric);
            // Keep only last 1000 system metrics
            if (this.systemMetrics.length > 1000) {
                this.systemMetrics.splice(0, this.systemMetrics.length - 1000);
            }
            // Check system alerts
            this.checkSystemAlerts(systemMetric);
            this.emit('systemMetric', systemMetric);
        }
        catch (error) {
            logger.error('Failed to collect system metrics', {}, error);
        }
    }
    /**
     * Get memory metrics
     */
    getMemoryMetrics() {
        const total = os.totalmem();
        const free = os.freemem();
        const used = total - free;
        const percentage = used / total;
        return { total, free, used, percentage };
    }
    /**
     * Get CPU metrics
     */
    async getCpuMetrics() {
        const loadAverage = os.loadavg();
        const usage = await this.getCpuUsage();
        return { usage, loadAverage };
    }
    /**
     * Get disk metrics
     */
    async getDiskMetrics() {
        try {
            const stats = fs.statSync(process.cwd());
            // This is a simplified implementation
            // In production, you'd use a library like 'diskusage' or system commands
            return {
                total: 1000000000, // 1GB placeholder
                free: 500000000, // 500MB placeholder
                used: 500000000, // 500MB placeholder
                percentage: 0.5 // 50% placeholder
            };
        }
        catch (error) {
            return {
                total: 0,
                free: 0,
                used: 0,
                percentage: 0
            };
        }
    }
    /**
     * Get network metrics
     */
    async getNetworkMetrics() {
        // This is a simplified implementation
        // In production, you'd read from /proc/net/dev or use system commands
        const current = {
            bytesReceived: Math.random() * 1000000,
            bytesSent: Math.random() * 1000000
        };
        if (this.lastNetworkStats) {
            return {
                bytesReceived: current.bytesReceived - this.lastNetworkStats.bytesReceived,
                bytesSent: current.bytesSent - this.lastNetworkStats.bytesSent
            };
        }
        this.lastNetworkStats = current;
        return { bytesReceived: 0, bytesSent: 0 };
    }
    /**
     * Get current memory usage percentage
     */
    getMemoryUsage() {
        const total = os.totalmem();
        const free = os.freemem();
        return (total - free) / total;
    }
    /**
     * Get current CPU usage percentage
     */
    async getCpuUsage() {
        return new Promise((resolve) => {
            const startUsage = process.cpuUsage();
            const startTime = Date.now();
            setTimeout(() => {
                const endUsage = process.cpuUsage(startUsage);
                const endTime = Date.now();
                const totalTime = (endTime - startTime) * 1000; // Convert to microseconds
                const totalUsage = endUsage.user + endUsage.system;
                const usage = totalUsage / totalTime;
                resolve(Math.min(usage, 1)); // Cap at 100%
            }, 100);
        });
    }
    /**
     * Check for performance alerts
     */
    checkPerformanceAlerts(metric) {
        const alerts = [];
        // Response time alert
        if (metric.responseTime > this.config.thresholds.responseTime) {
            alerts.push(`High response time for ${metric.endpoint}: ${metric.responseTime}ms`);
        }
        // Memory usage alert
        if (metric.memoryUsage > this.config.thresholds.memoryUsage) {
            alerts.push(`High memory usage during ${metric.endpoint}: ${(metric.memoryUsage * 100).toFixed(1)}%`);
        }
        // CPU usage alert
        if (metric.cpuUsage > this.config.thresholds.cpuUsage) {
            alerts.push(`High CPU usage during ${metric.endpoint}: ${(metric.cpuUsage * 100).toFixed(1)}%`);
        }
        // Error alert
        if (!metric.success) {
            alerts.push(`Endpoint failure: ${metric.endpoint} - ${metric.error || 'Unknown error'}`);
        }
        for (const alert of alerts) {
            this.emit('alert', {
                timestamp: new Date(),
                level: 'warning',
                message: alert,
                metric
            });
        }
    }
    /**
     * Check for system alerts
     */
    checkSystemAlerts(systemMetric) {
        const alerts = [];
        if (systemMetric.memory.percentage > this.config.thresholds.memoryUsage) {
            alerts.push(`High system memory usage: ${(systemMetric.memory.percentage * 100).toFixed(1)}%`);
        }
        if (systemMetric.cpu.usage > this.config.thresholds.cpuUsage) {
            alerts.push(`High system CPU usage: ${(systemMetric.cpu.usage * 100).toFixed(1)}%`);
        }
        if (systemMetric.disk.percentage > this.config.thresholds.diskUsage) {
            alerts.push(`High disk usage: ${(systemMetric.disk.percentage * 100).toFixed(1)}%`);
        }
        for (const alert of alerts) {
            this.emit('alert', {
                timestamp: new Date(),
                level: 'warning',
                message: alert,
                systemMetric
            });
        }
    }
    /**
     * Generate performance report
     */
    generateReport(hours = 24) {
        const endTime = new Date();
        const startTime = new Date(endTime.getTime() - (hours * 60 * 60 * 1000));
        const periodMetrics = this.metrics.filter(m => m.timestamp >= startTime && m.timestamp <= endTime);
        const periodSystemMetrics = this.systemMetrics.filter(m => m.timestamp >= startTime && m.timestamp <= endTime);
        const periodLambdaMetrics = this.lambdaMetrics.filter(m => m.timestamp >= startTime && m.timestamp <= endTime);
        const periodDatabaseMetrics = this.databaseMetrics.filter(m => m.timestamp >= startTime && m.timestamp <= endTime);
        // Calculate summary statistics
        const totalRequests = periodMetrics.length;
        const successfulRequests = periodMetrics.filter(m => m.success).length;
        const failedRequests = totalRequests - successfulRequests;
        const responseTimes = periodMetrics.map(m => m.responseTime).sort((a, b) => a - b);
        const averageResponseTime = responseTimes.length > 0
            ? responseTimes.reduce((sum, rt) => sum + rt, 0) / responseTimes.length
            : 0;
        const p95ResponseTime = responseTimes.length > 0
            ? responseTimes[Math.floor(responseTimes.length * 0.95)]
            : 0;
        const p99ResponseTime = responseTimes.length > 0
            ? responseTimes[Math.floor(responseTimes.length * 0.99)]
            : 0;
        const errorRate = totalRequests > 0 ? failedRequests / totalRequests : 0;
        // Calculate endpoint statistics
        const endpoints = {};
        const endpointGroups = this.groupBy(periodMetrics, 'endpoint');
        for (const [endpoint, metrics] of Object.entries(endpointGroups)) {
            const endpointMetrics = metrics;
            const requests = endpointMetrics.length;
            const avgResponseTime = endpointMetrics.reduce((sum, m) => sum + m.responseTime, 0) / requests;
            const endpointErrorRate = endpointMetrics.filter(m => !m.success).length / requests;
            const statusCodes = {};
            endpointMetrics.forEach(m => {
                statusCodes[m.statusCode] = (statusCodes[m.statusCode] || 0) + 1;
            });
            endpoints[endpoint] = {
                requests,
                averageResponseTime: avgResponseTime,
                errorRate: endpointErrorRate,
                statusCodes
            };
        }
        // Calculate Lambda function statistics
        const lambdaFunctions = {};
        const lambdaGroups = this.groupBy(periodLambdaMetrics, 'functionName');
        for (const [functionName, metrics] of Object.entries(lambdaGroups)) {
            const lambdaMetrics = metrics;
            const invocations = lambdaMetrics.length;
            const durations = lambdaMetrics.map(m => m.duration);
            const avgDuration = durations.reduce((sum, d) => sum + d, 0) / invocations;
            const coldStarts = lambdaMetrics.filter(m => m.coldStart).length;
            const coldStartRate = invocations > 0 ? coldStarts / invocations : 0;
            const avgMemoryUsage = lambdaMetrics.reduce((sum, m) => sum + (m.memoryUsed / m.memoryLimit), 0) / invocations;
            const errors = lambdaMetrics.filter(m => m.error).length;
            const errorRate = invocations > 0 ? errors / invocations : 0;
            lambdaFunctions[functionName] = {
                invocations,
                averageDuration: avgDuration,
                coldStartRate,
                averageMemoryUsage: avgMemoryUsage,
                errorRate,
                maxDuration: Math.max(...durations),
                minDuration: Math.min(...durations)
            };
        }
        // Calculate database statistics
        const database = {};
        const databaseGroups = this.groupBy(periodDatabaseMetrics, 'tableName');
        for (const [tableName, metrics] of Object.entries(databaseGroups)) {
            const dbMetrics = metrics;
            const operations = dbMetrics.length;
            const durations = dbMetrics.map(m => m.duration);
            const avgLatency = durations.reduce((sum, d) => sum + d, 0) / operations;
            const readOps = dbMetrics.filter(m => ['get', 'scan', 'query'].includes(m.queryType)).length;
            const writeOps = operations - readOps;
            const errors = dbMetrics.filter(m => m.error).length;
            const errorRate = operations > 0 ? errors / operations : 0;
            const avgItemCount = dbMetrics.reduce((sum, m) => sum + (m.itemCount || 0), 0) / operations;
            const totalConsumedCapacity = dbMetrics.reduce((sum, m) => sum + (m.consumedCapacity || 0), 0);
            database[tableName] = {
                operations,
                averageLatency: avgLatency,
                readOperations: readOps,
                writeOperations: writeOps,
                errorRate,
                averageItemCount: avgItemCount,
                totalConsumedCapacity
            };
        }
        // Calculate system statistics
        const memoryUsages = periodSystemMetrics.map(m => m.memory.percentage);
        const cpuUsages = periodSystemMetrics.map(m => m.cpu.usage);
        const system = {
            averageMemoryUsage: memoryUsages.length > 0
                ? memoryUsages.reduce((sum, usage) => sum + usage, 0) / memoryUsages.length
                : 0,
            averageCpuUsage: cpuUsages.length > 0
                ? cpuUsages.reduce((sum, usage) => sum + usage, 0) / cpuUsages.length
                : 0,
            peakMemoryUsage: memoryUsages.length > 0 ? Math.max(...memoryUsages) : 0,
            peakCpuUsage: cpuUsages.length > 0 ? Math.max(...cpuUsages) : 0
        };
        // Generate alerts and recommendations
        const alerts = [];
        const recommendations = [];
        if (errorRate > this.config.thresholds.errorRate) {
            alerts.push(`High error rate: ${(errorRate * 100).toFixed(1)}%`);
            recommendations.push('Investigate failing endpoints and fix underlying issues');
        }
        if (averageResponseTime > this.config.thresholds.responseTime) {
            alerts.push(`High average response time: ${averageResponseTime.toFixed(0)}ms`);
            recommendations.push('Optimize slow endpoints or increase timeout thresholds');
        }
        if (system.averageMemoryUsage > this.config.thresholds.memoryUsage) {
            alerts.push(`High average memory usage: ${(system.averageMemoryUsage * 100).toFixed(1)}%`);
            recommendations.push('Consider increasing available memory or optimizing memory usage');
        }
        if (system.averageCpuUsage > this.config.thresholds.cpuUsage) {
            alerts.push(`High average CPU usage: ${(system.averageCpuUsage * 100).toFixed(1)}%`);
            recommendations.push('Optimize CPU-intensive operations or increase CPU resources');
        }
        // Lambda-specific alerts and recommendations
        for (const [functionName, stats] of Object.entries(lambdaFunctions)) {
            if (stats.coldStartRate > 0.3) { // 30% cold start rate
                alerts.push(`High cold start rate for ${functionName}: ${(stats.coldStartRate * 100).toFixed(1)}%`);
                recommendations.push(`Consider implementing Lambda warming for ${functionName}`);
            }
            if (stats.averageDuration > 10000) { // 10 seconds
                alerts.push(`Long average duration for ${functionName}: ${stats.averageDuration.toFixed(0)}ms`);
                recommendations.push(`Optimize performance for ${functionName}`);
            }
            if (stats.averageMemoryUsage > 0.8) { // 80% memory usage
                alerts.push(`High memory usage for ${functionName}: ${(stats.averageMemoryUsage * 100).toFixed(1)}%`);
                recommendations.push(`Consider increasing memory allocation for ${functionName}`);
            }
        }
        // Database-specific alerts and recommendations
        for (const [tableName, stats] of Object.entries(database)) {
            if (stats.averageLatency > 500) { // 500ms
                alerts.push(`High average latency for ${tableName}: ${stats.averageLatency.toFixed(0)}ms`);
                recommendations.push(`Optimize queries for ${tableName} or add appropriate indexes`);
            }
            if (stats.errorRate > 0.05) { // 5% error rate
                alerts.push(`High error rate for ${tableName}: ${(stats.errorRate * 100).toFixed(1)}%`);
                recommendations.push(`Investigate database errors for ${tableName}`);
            }
        }
        return {
            period: { start: startTime, end: endTime },
            summary: {
                totalRequests,
                successfulRequests,
                failedRequests,
                averageResponseTime,
                p95ResponseTime,
                p99ResponseTime,
                errorRate
            },
            endpoints,
            lambdaFunctions,
            database,
            system,
            alerts,
            recommendations
        };
    }
    /**
     * Save metrics to disk
     */
    async saveMetrics() {
        try {
            const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
            const metricsFile = path.join(this.metricsDir, `performance-${timestamp}.json`);
            const data = {
                timestamp: new Date(),
                metrics: this.metrics.slice(-1000), // Save last 1000 metrics
                systemMetrics: this.systemMetrics.slice(-1000),
                lambdaMetrics: this.lambdaMetrics.slice(-1000),
                databaseMetrics: this.databaseMetrics.slice(-1000)
            };
            fs.writeFileSync(metricsFile, JSON.stringify(data, null, 2));
            // Clean old files
            this.cleanOldFiles();
        }
        catch (error) {
            logger.error('Failed to save performance metrics', {}, error);
        }
    }
    /**
     * Clean old metrics from memory
     */
    cleanOldMetrics() {
        const cutoffTime = new Date();
        cutoffTime.setHours(cutoffTime.getHours() - 24); // Keep last 24 hours
        this.metrics = this.metrics.filter(m => m.timestamp > cutoffTime);
        this.lambdaMetrics = this.lambdaMetrics.filter(m => m.timestamp > cutoffTime);
        this.databaseMetrics = this.databaseMetrics.filter(m => m.timestamp > cutoffTime);
    }
    /**
     * Clean old metric files
     */
    cleanOldFiles() {
        try {
            const files = fs.readdirSync(this.metricsDir);
            const cutoffTime = Date.now() - (this.config.retentionDays * 24 * 60 * 60 * 1000);
            for (const file of files) {
                if (file.startsWith('performance-') && file.endsWith('.json')) {
                    const filePath = path.join(this.metricsDir, file);
                    const stats = fs.statSync(filePath);
                    if (stats.mtime.getTime() < cutoffTime) {
                        fs.unlinkSync(filePath);
                    }
                }
            }
        }
        catch (error) {
            logger.error('Failed to clean old metric files', {}, error);
        }
    }
    /**
     * Ensure required directories exist
     */
    ensureDirectories() {
        if (!fs.existsSync(this.metricsDir)) {
            fs.mkdirSync(this.metricsDir, { recursive: true });
        }
    }
    /**
     * Group array by property
     */
    groupBy(array, key) {
        return array.reduce((groups, item) => {
            const group = String(item[key]);
            groups[group] = groups[group] || [];
            groups[group].push(item);
            return groups;
        }, {});
    }
    /**
     * Get current statistics
     */
    getStats() {
        return {
            isRunning: this.isRunning,
            metricsCount: this.metrics.length,
            systemMetricsCount: this.systemMetrics.length,
            lambdaMetricsCount: this.lambdaMetrics.length,
            databaseMetricsCount: this.databaseMetrics.length,
            enabledEndpoints: this.config.endpoints.filter(e => e.enabled).length,
            totalEndpoints: this.config.endpoints.length,
            lastMetricTime: this.metrics.length > 0 ? this.metrics[this.metrics.length - 1].timestamp : null,
            lastLambdaMetricTime: this.lambdaMetrics.length > 0 ? this.lambdaMetrics[this.lambdaMetrics.length - 1].timestamp : null,
            lastDatabaseMetricTime: this.databaseMetrics.length > 0 ? this.databaseMetrics[this.databaseMetrics.length - 1].timestamp : null
        };
    }
    /**
     * Add endpoint for monitoring
     */
    addEndpoint(endpoint) {
        this.config.endpoints.push(endpoint);
    }
    /**
     * Remove endpoint from monitoring
     */
    removeEndpoint(endpointName) {
        const index = this.config.endpoints.findIndex(e => e.name === endpointName);
        if (index >= 0) {
            this.config.endpoints.splice(index, 1);
        }
    }
    /**
     * Update configuration
     */
    updateConfig(newConfig) {
        this.config = { ...this.config, ...newConfig };
    }
}
exports.PerformanceMonitor = PerformanceMonitor;
// CLI interface
async function main() {
    const args = process.argv.slice(2);
    if (args.includes('--help') || args.includes('-h')) {
        displayHelp();
        return;
    }
    const monitor = new PerformanceMonitor();
    const action = args[0] || 'start';
    try {
        switch (action) {
            case 'start':
                monitor.start();
                // Keep running until interrupted
                process.on('SIGINT', () => {
                    console.log('\n🛑 Stopping performance monitor...');
                    monitor.stop();
                    process.exit(0);
                });
                // Keep process alive
                await new Promise(() => { });
                break;
            case 'report':
                const hours = args[1] ? parseInt(args[1]) : 24;
                const report = monitor.generateReport(hours);
                console.log(JSON.stringify(report, null, 2));
                break;
            case 'stats':
                const stats = monitor.getStats();
                console.log(JSON.stringify(stats, null, 2));
                break;
            default:
                console.error(`Unknown action: ${action}`);
                displayHelp();
                process.exit(1);
        }
    }
    catch (error) {
        console.error(`❌ Error: ${error.message}`);
        process.exit(1);
    }
}
function displayHelp() {
    console.log(`
📈 Performance Monitoring Service

Usage: npm run dev:performance [action] [options]

Actions:
  start                      Start performance monitoring (default)
  report [hours]             Generate performance report for last N hours (default: 24)
  stats                      Show current monitoring statistics

Options:
  --help, -h                 Show this help message

Examples:
  npm run dev:performance                    # Start monitoring
  npm run dev:performance report             # Generate 24-hour report
  npm run dev:performance report 12          # Generate 12-hour report
  npm run dev:performance stats              # Show current stats

The performance monitor tracks:
  • API endpoint response times
  • System resource usage (CPU, memory, disk)
  • Error rates and status codes
  • Network metrics
  • Performance alerts and recommendations

Environment Variables:
  PERFORMANCE_INTERVAL       Monitoring interval in milliseconds
  PERFORMANCE_RETENTION       Data retention in days
  PERFORMANCE_THRESHOLDS      JSON string with custom thresholds
`);
}
if (require.main === module) {
    main().catch((error) => {
        console.error('❌ Fatal error:', error.message);
        process.exit(1);
    });
}
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoicGVyZm9ybWFuY2UtbW9uaXRvci5qcyIsInNvdXJjZVJvb3QiOiIiLCJzb3VyY2VzIjpbInBlcmZvcm1hbmNlLW1vbml0b3IudHMiXSwibmFtZXMiOltdLCJtYXBwaW5ncyI6Ijs7QUFFQTs7O0dBR0c7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7OztBQUVILG1DQUFzQztBQUN0Qyx1Q0FBeUI7QUFDekIsMkNBQTZCO0FBQzdCLHVDQUF5QjtBQUN6QixrREFBMEI7QUFDMUIscURBQWlEO0FBQ2pELGdEQUFtRDtBQUVuRCxNQUFNLE1BQU0sR0FBRyxJQUFBLHFCQUFZLEVBQUMscUJBQXFCLENBQUMsQ0FBQztBQW1KbkQsTUFBYSxrQkFBbUIsU0FBUSxxQkFBWTtJQWNsRCxZQUFZLE1BQW1DO1FBQzdDLEtBQUssRUFBRSxDQUFDO1FBYkYsY0FBUyxHQUFHLDhCQUFhLENBQUMsVUFBVSxFQUFFLENBQUM7UUFDdkMsWUFBTyxHQUF3QixFQUFFLENBQUM7UUFDbEMsa0JBQWEsR0FBb0IsRUFBRSxDQUFDO1FBQ3BDLGtCQUFhLEdBQThCLEVBQUUsQ0FBQztRQUM5QyxvQkFBZSxHQUFnQyxFQUFFLENBQUM7UUFHbEQsY0FBUyxHQUFHLEtBQUssQ0FBQztRQUVsQixxQkFBZ0IsR0FBUSxJQUFJLENBQUM7UUFDN0IsdUJBQWtCLEdBQXdCLEVBQUUsQ0FBQztRQUtuRCxJQUFJLENBQUMsTUFBTSxHQUFHO1lBQ1osT0FBTyxFQUFFLElBQUk7WUFDYixRQUFRLEVBQUUsS0FBSyxFQUFFLGFBQWE7WUFDOUIsYUFBYSxFQUFFLENBQUM7WUFDaEIsVUFBVSxFQUFFO2dCQUNWLFlBQVksRUFBRSxJQUFJLEVBQUUsWUFBWTtnQkFDaEMsV0FBVyxFQUFFLEdBQUcsRUFBRSxNQUFNO2dCQUN4QixRQUFRLEVBQUUsR0FBRyxFQUFFLE1BQU07Z0JBQ3JCLFNBQVMsRUFBRSxHQUFHLEVBQUUsTUFBTTtnQkFDdEIsU0FBUyxFQUFFLElBQUksQ0FBQyxLQUFLO2FBQ3RCO1lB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RUQsU0FBUyxXQUFXO0lBQ2xCLE9BQU8sQ0FBQyxHQUFHLENBQUM7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7OztDQThCYixDQUFDLENBQUM7QUFDSCxDQUFDO0FBRUQsSUFBSSxPQUFPLENBQUMsSUFBSSxLQUFLLE1BQU0sRUFBRSxDQUFDO0lBQzVCLElBQUksRUFBRSxDQUFDLEtBQUssQ0FBQyxDQUFDLEtBQUssRUFBRSxFQUFFO1FBQ3JCLE9BQU8sQ0FBQyxLQUFLLENBQUMsZ0JBQWdCLEVBQUUsS0FBSyxDQUFDLE9BQU8sQ0FBQyxDQUFDO1FBQy9DLE9BQU8sQ0FBQyxJQUFJLENBQUMsQ0FBQyxDQUFDLENBQUM7SUFDbEIsQ0FBQyxDQUFDLENBQUM7QUFDTCxDQUFDIiwic291cmNlc0NvbnRlbnQiOlsiIyEvdXNyL2Jpbi9lbnYgdHMtbm9kZVxuXG4vKipcbiAqIFBlcmZvcm1hbmNlIE1vbml0b3JpbmcgU2VydmljZVxuICogVHJhY2tzIGFuZCBhbmFseXplcyBwZXJmb3JtYW5jZSBtZXRyaWNzIGZvciB0aGUgbG9jYWwgZGV2ZWxvcG1lbnQgZW52aXJvbm1lbnRcbiAqL1xuXG5pbXBvcnQgeyBFdmVudEVtaXR0ZXIgfSBmcm9tICdldmVudHMnO1xuaW1wb3J0ICogYXMgZnMgZnJvbSAnZnMnO1xuaW1wb3J0ICogYXMgcGF0aCBmcm9tICdwYXRoJztcbmltcG9ydCAqIGFzIG9zIGZyb20gJ29zJztcbmltcG9ydCBheGlvcyBmcm9tICdheGlvcyc7XG5pbXBvcnQgeyBjb25maWdNYW5hZ2VyIH0gZnJvbSAnLi9jb25maWctbWFuYWdlcic7XG5pbXBvcnQgeyBjcmVhdGVMb2dnZXIgfSBmcm9tICcuLi8uLi9zaGFyZWQvbG9nZ2VyJztcblxuY29uc3QgbG9nZ2VyID0gY3JlYXRlTG9nZ2VyKCdwZXJmb3JtYW5jZS1tb25pdG9yJyk7XG5cbmludGVyZmFjZSBQZXJmb3JtYW5jZUNvbmZpZyB7XG4gIGVuYWJsZWQ6IGJvb2xlYW47XG4gIGludGVydmFsOiBudW1iZXI7XG4gIHJldGVudGlvbkRheXM6IG51bWJlcjtcbiAgdGhyZXNob2xkczoge1xuICAgIHJlc3BvbnNlVGltZTogbnVtYmVyO1xuICAgIG1lbW9yeVVzYWdlOiBudW1iZXI7XG4gICAgY3B1VXNhZ2U6IG51bWJlcjtcbiAgICBkaXNrVXNhZ2U6IG51bWJlcjtcbiAgICBlcnJvclJhdGU6IG51bWJlcjtcbiAgfTtcbiAgZW5kcG9pbnRzOiBQZXJmb3JtYW5jZUVuZHBvaW50W107XG59XG5cbmludGVyZmFjZSBQZXJmb3JtYW5jZUVuZHBvaW50IHtcbiAgbmFtZTogc3RyaW5nO1xuICB1cmw6IHN0cmluZztcbiAgbWV0aG9kOiAnR0VUJyB8ICdQT1NUJyB8ICdQVVQnIHwgJ0RFTEVURSc7XG4gIHBheWxvYWQ/OiBhbnk7XG4gIGhlYWRlcnM/OiBSZWNvcmQ8c3RyaW5nLCBzdHJpbmc+O1xuICB0aW1lb3V0OiBudW1iZXI7XG4gIGVuYWJsZWQ6IGJvb2xlYW47XG59XG5cbmludGVyZmFjZSBQZXJmb3JtYW5jZU1ldHJpYyB7XG4gIHRpbWVzdGFtcDogRGF0ZTtcbiAgZW5kcG9pbnQ6IHN0cmluZztcbiAgcmVzcG9uc2VUaW1lOiBudW1iZXI7XG4gIHN0YXR1c0NvZGU6IG51bWJlcjtcbiAgc3VjY2VzczogYm9vbGVhbjtcbiAgZXJyb3I/OiBzdHJpbmc7XG4gIHNpemU6IG51bWJlcjtcbiAgbWVtb3J5VXNhZ2U6IG51bWJlcjtcbiAgY3B1VXNhZ2U6IG51bWJlcjtcbiAgcmVxdWVzdElkPzogc3RyaW5nO1xuICBsYW1iZGFGdW5jdGlvbj86IHN0cmluZztcbn1cblxuaW50ZXJmYWNlIExhbWJkYVBlcmZvcm1hbmNlTWV0cmljIHtcbiAgdGltZXN0YW1wOiBEYXRlO1xuICBmdW5jdGlvbk5hbWU6IHN0cmluZztcbiAgcmVxdWVzdElkOiBzdHJpbmc7XG4gIGR1cmF0aW9uOiBudW1iZXI7XG4gIG1lbW9yeVVzZWQ6IG51bWJlcjtcbiAgbWVtb3J5TGltaXQ6IG51bWJlcjtcbiAgY29sZFN0YXJ0OiBib29sZWFuO1xuICBpbml0RHVyYXRpb24/OiBudW1iZXI7XG4gIGJpbGxlZER1cmF0aW9uOiBudW1iZXI7XG4gIG1heE1lbW9yeVVzZWQ6IG51bWJlcjtcbiAgZXJyb3I/OiBzdHJpbmc7XG4gIGxvZ1N0cmVhbU5hbWU/OiBzdHJpbmc7XG59XG5cbmludGVyZmFjZSBEYXRhYmFzZVBlcmZvcm1hbmNlTWV0cmljIHtcbiAgdGltZXN0YW1wOiBEYXRlO1xuICBvcGVyYXRpb246IHN0cmluZztcbiAgdGFibGVOYW1lOiBzdHJpbmc7XG4gIGR1cmF0aW9uOiBudW1iZXI7XG4gIGl0ZW1Db3VudD86IG51bWJlcjtcbiAgc2Nhbm5lZENvdW50PzogbnVtYmVyO1xuICBjb25zdW1lZENhcGFjaXR5PzogbnVtYmVyO1xuICByZXF1ZXN0SWQ6IHN0cmluZztcbiAgZXJyb3I/OiBzdHJpbmc7XG4gIHF1ZXJ5VHlwZTogJ2dldCcgfCAncHV0JyB8ICd1cGRhdGUnIHwgJ2RlbGV0ZScgfCAnc2NhbicgfCAncXVlcnknIHwgJ2JhdGNoJztcbiAgaW5kZXhOYW1lPzogc3RyaW5nO1xufVxuXG5pbnRlcmZhY2UgU3lzdGVtTWV0cmljcyB7XG4gIHRpbWVzdGFtcDogRGF0ZTtcbiAgbWVtb3J5OiB7XG4gICAgdG90YWw6IG51bWJlcjtcbiAgICBmcmVlOiBudW1iZXI7XG4gICAgdXNlZDogbnVtYmVyO1xuICAgIHBlcmNlbnRhZ2U6IG51bWJlcjtcbiAgfTtcbiAgY3B1OiB7XG4gICAgdXNhZ2U6IG51bWJlcjtcbiAgICBsb2FkQXZlcmFnZTogbnVtYmVyW107XG4gIH07XG4gIGRpc2s6IHtcbiAgICB0b3RhbDogbnVtYmVyO1xuICAgIGZyZWU6IG51bWJlcjtcbiAgICB1c2VkOiBudW1iZXI7XG4gICAgcGVyY2VudGFnZTogbnVtYmVyO1xuICB9O1xuICBuZXR3b3JrOiB7XG4gICAgYnl0ZXNSZWNlaXZlZDogbnVtYmVyO1xuICAgIGJ5dGVzU2VudDogbnVtYmVyO1xuICB9O1xufVxuXG5pbnRlcmZhY2UgUGVyZm9ybWFuY2VSZXBvcnQge1xuICBwZXJpb2Q6IHtcbiAgICBzdGFydDogRGF0ZTtcbiAgICBlbmQ6IERhdGU7XG4gIH07XG4gIHN1bW1hcnk6IHtcbiAgICB0b3RhbFJlcXVlc3RzOiBudW1iZXI7XG4gICAgc3VjY2Vzc2Z1bFJlcXVlc3RzOiBudW1iZXI7XG4gICAgZmFpbGVkUmVxdWVzdHM6IG51bWJlcjtcbiAgICBhdmVyYWdlUmVzcG9uc2VUaW1lOiBudW1iZXI7XG4gICAgcDk1UmVzcG9uc2VUaW1lOiBudW1iZXI7XG4gICAgcDk5UmVzcG9uc2VUaW1lOiBudW1iZXI7XG4gICAgZXJyb3JSYXRlOiBudW1iZXI7XG4gIH07XG4gIGVuZHBvaW50czoge1xuICAgIFtlbmRwb2ludDogc3RyaW5nXToge1xuICAgICAgcmVxdWVzdHM6IG51bWJlcjtcbiAgICAgIGF2ZXJhZ2VSZXNwb25zZVRpbWU6IG51bWJlcjtcbiAgICAgIGVycm9yUmF0ZTogbnVtYmVyO1xuICAgICAgc3RhdHVzQ29kZXM6IFJlY29yZDxudW1iZXIsIG51bWJlcj47XG4gICAgfTtcbiAgfTtcbiAgbGFtYmRhRnVuY3Rpb25zOiB7XG4gICAgW2Z1bmN0aW9uTmFtZTogc3RyaW5nXToge1xuICAgICAgaW52b2NhdGlvbnM6IG51bWJlcjtcbiAgICAgIGF2ZXJhZ2VEdXJhdGlvbjogbnVtYmVyO1xuICAgICAgY29sZFN0YXJ0UmF0ZTogbnVtYmVyO1xuICAgICAgYXZlcmFnZU1lbW9yeVVzYWdlOiBudW1iZXI7XG4gICAgICBlcnJvclJhdGU6IG51bWJlcjtcbiAgICAgIG1heER1cmF0aW9uOiBudW1iZXI7XG4gICAgICBtaW5EdXJhdGlvbjogbnVtYmVyO1xuICAgIH07XG4gIH07XG4gIGRhdGFiYXNlOiB7XG4gICAgW3RhYmxlTmFtZTogc3RyaW5nXToge1xuICAgICAgb3BlcmF0aW9uczogbnVtYmVyO1xuICAgICAgYXZlcmFnZUxhdGVuY3k6IG51bWJlcjtcbiAgICAgIHJlYWRPcGVyYXRpb25zOiBudW1iZXI7XG4gICAgICB3cml0ZU9wZXJhdGlvbnM6IG51bWJlcjtcbiAgICAgIGVycm9yUmF0ZTogbnVtYmVyO1xuICAgICAgYXZlcmFnZUl0ZW1Db3VudDogbnVtYmVyO1xuICAgICAgdG90YWxDb25zdW1lZENhcGFjaXR5OiBudW1iZXI7XG4gICAgfTtcbiAgfTtcbiAgc3lzdGVtOiB7XG4gICAgYXZlcmFnZU1lbW9yeVVzYWdlOiBudW1iZXI7XG4gICAgYXZlcmFnZUNwdVVzYWdlOiBudW1iZXI7XG4gICAgcGVha01lbW9yeVVzYWdlOiBudW1iZXI7XG4gICAgcGVha0NwdVVzYWdlOiBudW1iZXI7XG4gIH07XG4gIGFsZXJ0czogc3RyaW5nW107XG4gIHJlY29tbWVuZGF0aW9uczogc3RyaW5nW107XG59XG5cbmV4cG9ydCBjbGFzcyBQZXJmb3JtYW5jZU1vbml0b3IgZXh0ZW5kcyBFdmVudEVtaXR0ZXIge1xuICBwcml2YXRlIGNvbmZpZzogUGVyZm9ybWFuY2VDb25maWc7XG4gIHByaXZhdGUgYXBwQ29uZmlnID0gY29uZmlnTWFuYWdlci5sb2FkQ29uZmlnKCk7XG4gIHByaXZhdGUgbWV0cmljczogUGVyZm9ybWFuY2VNZXRyaWNbXSA9IFtdO1xuICBwcml2YXRlIHN5c3RlbU1ldHJpY3M6IFN5c3RlbU1ldHJpY3NbXSA9IFtdO1xuICBwcml2YXRlIGxhbWJkYU1ldHJpY3M6IExhbWJkYVBlcmZvcm1hbmNlTWV0cmljW10gPSBbXTtcbiAgcHJpdmF0ZSBkYXRhYmFzZU1ldHJpY3M6IERhdGFiYXNlUGVyZm9ybWFuY2VNZXRyaWNbXSA9IFtdO1xuICBwcml2YXRlIG1vbml0b3JpbmdJbnRlcnZhbD86IE5vZGVKUy5UaW1lb3V0O1xuICBwcml2YXRlIHN5c3RlbUludGVydmFsPzogTm9kZUpTLlRpbWVvdXQ7XG4gIHByaXZhdGUgaXNSdW5uaW5nID0gZmFsc2U7XG4gIHByaXZhdGUgbWV0cmljc0Rpcjogc3RyaW5nO1xuICBwcml2YXRlIGxhc3ROZXR3b3JrU3RhdHM6IGFueSA9IG51bGw7XG4gIHByaXZhdGUgcGVyZm9ybWFuY2VSZXBvcnRzOiBQZXJmb3JtYW5jZVJlcG9ydFtdID0gW107XG5cbiAgY29uc3RydWN0b3IoY29uZmlnPzogUGFydGlhbDxQZXJmb3JtYW5jZUNvbmZpZz4pIHtcbiAgICBzdXBlcigpO1xuXG4gICAgdGhpcy5jb25maWcgPSB7XG4gICAgICBlbmFibGVkOiB0cnVlLFxuICAgICAgaW50ZXJ2YWw6IDMwMDAwLCAvLyAzMCBzZWNvbmRzXG4gICAgICByZXRlbnRpb25EYXlzOiA3LFxuICAgICAgdGhyZXNob2xkczoge1xuICAgICAgICByZXNwb25zZVRpbWU6IDIwMDAsIC8vIDIgc2Vjb25kc1xuICAgICAgICBtZW1vcnlVc2FnZTogMC44LCAvLyA4MCVcbiAgICAgICAgY3B1VXNhZ2U6IDAuNywgLy8gNzAlXG4gICAgICAgIGRpc2tVc2FnZTogMC45LCAvLyA5MCVcbiAgICAgICAgZXJyb3JSYXRlOiAwLjA1IC8vIDUlXG4gICAgICB9LFxuICAgICAgZW5kcG9pbnRzOiBbXG4gICAgICAgIHtcbiAgICAgICAgICBuYW1lOiAnYXBpLXByb3h5LWhlYWx0aCcsXG4gICAgICAgICAgdXJsOiBgaHR0cDovL2xvY2FsaG9zdDoke2NvbmZpZ01hbmFnZXIubG9hZENvbmZpZygpLnNlcnZlci5wcm94eVBvcnR9L2hlYWx0aGAsXG4gICAgICAgICAgbWV0aG9kOiAnR0VUJyxcbiAgICAgICAgICB0aW1lb3V0OiA1MDAwLFxuICAgICAgICAgIGVuYWJsZWQ6IHRydWVcbiAgICAgICAgfSxcbiAgICAgICAge1xuICAgICAgICAgIG5hbWU6ICdkeW5hbW9kYi1sb2NhbCcsXG4gICAgICAgICAgdXJsOiBgaHR0cDovL2xvY2FsaG9zdDoke2NvbmZpZ01hbmFnZXIubG9hZENvbmZpZygpLnNlcnZlci5keW5hbW9kYlBvcnR9L2AsXG4gICAgICAgICAgbWV0aG9kOiAnR0VUJyxcbiAgICAgICAgICB0aW1lb3V0OiA1MDAwLFxuICAgICAgICAgIGVuYWJsZWQ6IHRydWVcbiAgICAgICAgfSxcbiAgICAgICAge1xuICAgICAgICAgIG5hbWU6ICd0aGVyYXBpc3RzLWxpc3QnLFxuICAgICAgICAgIHVybDogYGh0dHA6Ly9sb2NhbGhvc3Q6JHtjb25maWdNYW5hZ2VyLmxvYWRDb25maWcoKS5zZXJ2ZXIucHJveHlQb3J0fS9kb2N0b3JzL2Jhc2ljYCxcbiAgICAgICAgICBtZXRob2Q6ICdHRVQnLFxuICAgICAgICAgIHRpbWVvdXQ6IDEwMDAwLFxuICAgICAgICAgIGVuYWJsZWQ6IHRydWVcbiAgICAgICAgfSxcbiAgICAgICAge1xuICAgICAgICAgIG5hbWU6ICd0aGVyYXBpc3QtcHJvZmlsZS10ZXN0JyxcbiAgICAgICAgICB1cmw6IGBodHRwOi8vbG9jYWxob3N0OiR7Y29uZmlnTWFuYWdlci5sb2FkQ29uZmlnKCkuc2VydmVyLnByb3h5UG9ydH0vZG9jdG9ycy9wcm9maWxlL3Rlc3QtZG9jdG9yLTFgLFxuICAgICAgICAgIG1ldGhvZDogJ0dFVCcsXG4gICAgICAgICAgdGltZW91dDogMTAwMDAsXG4gICAgICAgICAgZW5hYmxlZDogZmFsc2UgLy8gRGlzYWJsZWQgYnkgZGVmYXVsdCBhcyBpdCByZXF1aXJlcyB0ZXN0IGRhdGFcbiAgICAgICAgfVxuICAgICAgXSxcbiAgICAgIC4uLmNvbmZpZ1xuICAgIH07XG5cbiAgICB0aGlzLm1ldHJpY3NEaXIgPSBwYXRoLmpvaW4oX19kaXJuYW1lLCAnLi4vLi4vcGVyZm9ybWFuY2UtbWV0cmljcycpO1xuICAgIHRoaXMuZW5zdXJlRGlyZWN0b3JpZXMoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBTdGFydCBwZXJmb3JtYW5jZSBtb25pdG9yaW5nXG4gICAqL1xuICBzdGFydCgpOiB2b2lkIHtcbiAgICBpZiAodGhpcy5pc1J1bm5pbmcpIHtcbiAgICAgIGxvZ2dlci53YXJuKCdQZXJmb3JtYW5jZSBtb25pdG9yIGlzIGFscmVhZHkgcnVubmluZycpO1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGlmICghdGhpcy5jb25maWcuZW5hYmxlZCkge1xuICAgICAgbG9nZ2VyLmluZm8oJ1BlcmZvcm1hbmNlIG1vbml0b3IgaXMgZGlzYWJsZWQnKTtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBsb2dnZXIuaW5mbygnU3RhcnRpbmcgcGVyZm9ybWFuY2UgbW9uaXRvcicsIHtcbiAgICAgIGludGVydmFsOiB0aGlzLmNvbmZpZy5pbnRlcnZhbCxcbiAgICAgIGVuZHBvaW50czogdGhpcy5jb25maWcuZW5kcG9pbnRzLmZpbHRlcihlID0+IGUuZW5hYmxlZCkubGVuZ3RoXG4gICAgfSk7XG5cbiAgICB0aGlzLmlzUnVubmluZyA9IHRydWU7XG5cbiAgICAvLyBTdGFydCBlbmRwb2ludCBtb25pdG9yaW5nXG4gICAgdGhpcy5tb25pdG9yaW5nSW50ZXJ2YWwgPSBzZXRJbnRlcnZhbCgoKSA9PiB7XG4gICAgICB0aGlzLmNvbGxlY3RFbmRwb2ludE1ldHJpY3MoKS5jYXRjaChlcnJvciA9PiB7XG4gICAgICAgIGxvZ2dlci5lcnJvcignRXJyb3IgY29sbGVjdGluZyBlbmRwb2ludCBtZXRyaWNzJywge30sIGVycm9yKTtcbiAgICAgIH0pO1xuICAgIH0sIHRoaXMuY29uZmlnLmludGVydmFsKTtcblxuICAgIC8vIFN0YXJ0IHN5c3RlbSBtb25pdG9yaW5nIChtb3JlIGZyZXF1ZW50KVxuICAgIHRoaXMuc3lzdGVtSW50ZXJ2YWwgPSBzZXRJbnRlcnZhbCgoKSA9PiB7XG4gICAgICB0aGlzLmNvbGxlY3RTeXN0ZW1NZXRyaWNzKCkuY2F0Y2goZXJyb3IgPT4ge1xuICAgICAgICBsb2dnZXIuZXJyb3IoJ0Vycm9yIGNvbGxlY3Rpbmcgc3lzdGVtIG1ldHJpY3MnLCB7fSwgZXJyb3IpO1xuICAgICAgfSk7XG4gICAgfSwgMTAwMDApOyAvLyBFdmVyeSAxMCBzZWNvbmRzXG5cbiAgICAvLyBJbml0aWFsIGNvbGxlY3Rpb25cbiAgICB0aGlzLmNvbGxlY3RFbmRwb2ludE1ldHJpY3MoKS5jYXRjaChlcnJvciA9PiB7XG4gICAgICBsb2dnZXIuZXJyb3IoJ0Vycm9yIGluIGluaXRpYWwgZW5kcG9pbnQgbWV0cmljcyBjb2xsZWN0aW9uJywge30sIGVycm9yKTtcbiAgICB9KTtcbiAgICBcbiAgICB0aGlzLmNvbGxlY3RTeXN0ZW1NZXRyaWNzKCkuY2F0Y2goZXJyb3IgPT4ge1xuICAgICAgbG9nZ2VyLmVycm9yKCdFcnJvciBpbiBpbml0aWFsIHN5c3RlbSBtZXRyaWNzIGNvbGxlY3Rpb24nLCB7fSwgZXJyb3IpO1xuICAgIH0pO1xuXG4gICAgY29uc29sZS5sb2coJ/Cfk4ggUGVyZm9ybWFuY2UgbW9uaXRvciBzdGFydGVkJyk7XG4gICAgdGhpcy5lbWl0KCdzdGFydGVkJyk7XG4gIH1cblxuICAvKipcbiAgICogU3RvcCBwZXJmb3JtYW5jZSBtb25pdG9yaW5nXG4gICAqL1xuICBzdG9wKCk6IHZvaWQge1xuICAgIGlmICghdGhpcy5pc1J1bm5pbmcpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBsb2dnZXIuaW5mbygnU3RvcHBpbmcgcGVyZm9ybWFuY2UgbW9uaXRvcicpO1xuXG4gICAgdGhpcy5pc1J1bm5pbmcgPSBmYWxzZTtcblxuICAgIGlmICh0aGlzLm1vbml0b3JpbmdJbnRlcnZhbCkge1xuICAgICAgY2xlYXJJbnRlcnZhbCh0aGlzLm1vbml0b3JpbmdJbnRlcnZhbCk7XG4gICAgICB0aGlzLm1vbml0b3JpbmdJbnRlcnZhbCA9IHVuZGVmaW5lZDtcbiAgICB9XG5cbiAgICBpZiAodGhpcy5zeXN0ZW1JbnRlcnZhbCkge1xuICAgICAgY2xlYXJJbnRlcnZhbCh0aGlzLnN5c3RlbUludGVydmFsKTtcbiAgICAgIHRoaXMuc3lzdGVtSW50ZXJ2YWwgPSB1bmRlZmluZWQ7XG4gICAgfVxuXG4gICAgLy8gU2F2ZSBmaW5hbCBtZXRyaWNzXG4gICAgdGhpcy5zYXZlTWV0cmljcygpLmNhdGNoKGVycm9yID0+IHtcbiAgICAgIGxvZ2dlci5lcnJvcignRXJyb3Igc2F2aW5nIGZpbmFsIG1ldHJpY3MnLCB7fSwgZXJyb3IpO1xuICAgIH0pO1xuXG4gICAgY29uc29sZS5sb2coJ/Cfk4ggUGVyZm9ybWFuY2UgbW9uaXRvciBzdG9wcGVkJyk7XG4gICAgdGhpcy5lbWl0KCdzdG9wcGVkJyk7XG4gIH1cblxuICAvKipcbiAgICogUmVjb3JkIExhbWJkYSBmdW5jdGlvbiBwZXJmb3JtYW5jZSBtZXRyaWNcbiAgICovXG4gIHJlY29yZExhbWJkYU1ldHJpYyhtZXRyaWM6IE9taXQ8TGFtYmRhUGVyZm9ybWFuY2VNZXRyaWMsICd0aW1lc3RhbXAnPik6IHZvaWQge1xuICAgIGNvbnN0IGxhbWJkYU1ldHJpYzogTGFtYmRhUGVyZm9ybWFuY2VNZXRyaWMgPSB7XG4gICAgICAuLi5tZXRyaWMsXG4gICAgICB0aW1lc3RhbXA6IG5ldyBEYXRlKClcbiAgICB9O1xuXG4gICAgdGhpcy5sYW1iZGFNZXRyaWNzLnB1c2gobGFtYmRhTWV0cmljKTtcbiAgICBcbiAgICAvLyBLZWVwIG9ubHkgbGFzdCAxMDAwMCBtZXRyaWNzXG4gICAgaWYgKHRoaXMubGFtYmRhTWV0cmljcy5sZW5ndGggPiAxMDAwMCkge1xuICAgICAgdGhpcy5sYW1iZGFNZXRyaWNzLnNwbGljZSgwLCB0aGlzLmxhbWJkYU1ldHJpY3MubGVuZ3RoIC0gMTAwMDApO1xuICAgIH1cblxuICAgIHRoaXMuZW1pdCgnbGFtYmRhTWV0cmljJywgbGFtYmRhTWV0cmljKTtcblxuICAgIC8vIENoZWNrIGZvciBwZXJmb3JtYW5jZSBhbGVydHNcbiAgICBpZiAobWV0cmljLmR1cmF0aW9uID4gMTAwMDApIHsgLy8gMTAgc2Vjb25kc1xuICAgICAgdGhpcy5lbWl0KCdhbGVydCcsIHtcbiAgICAgICAgdGltZXN0YW1wOiBuZXcgRGF0ZSgpLFxuICAgICAgICBsZXZlbDogJ3dhcm5pbmcnLFxuICAgICAgICBtZXNzYWdlOiBgTG9uZy1ydW5uaW5nIExhbWJkYSBmdW5jdGlvbjogJHttZXRyaWMuZnVuY3Rpb25OYW1lfSB0b29rICR7bWV0cmljLmR1cmF0aW9ufW1zYCxcbiAgICAgICAgbGFtYmRhTWV0cmljXG4gICAgICB9KTtcbiAgICB9XG5cbiAgICBpZiAobWV0cmljLm1lbW9yeVVzZWQgLyBtZXRyaWMubWVtb3J5TGltaXQgPiAwLjkpIHsgLy8gOTAlIG1lbW9yeSB1c2FnZVxuICAgICAgdGhpcy5lbWl0KCdhbGVydCcsIHtcbiAgICAgICAgdGltZXN0YW1wOiBuZXcgRGF0ZSgpLFxuICAgICAgICBsZXZlbDogJ3dhcm5pbmcnLFxuICAgICAgICBtZXNzYWdlOiBgSGlnaCBtZW1vcnkgdXNhZ2UgaW4gTGFtYmRhIGZ1bmN0aW9uOiAke21ldHJpYy5mdW5jdGlvbk5hbWV9IHVzZWQgJHsoKG1ldHJpYy5tZW1vcnlVc2VkIC8gbWV0cmljLm1lbW9yeUxpbWl0KSAqIDEwMCkudG9GaXhlZCgxKX0lYCxcbiAgICAgICAgbGFtYmRhTWV0cmljXG4gICAgICB9KTtcbiAgICB9XG5cbiAgICBpZiAobWV0cmljLmVycm9yKSB7XG4gICAgICB0aGlzLmVtaXQoJ2FsZXJ0Jywge1xuICAgICAgICB0aW1lc3RhbXA6IG5ldyBEYXRlKCksXG4gICAgICAgIGxldmVsOiAnZXJyb3InLFxuICAgICAgICBtZXNzYWdlOiBgTGFtYmRhIGZ1bmN0aW9uIGVycm9yOiAke21ldHJpYy5mdW5jdGlvbk5hbWV9IC0gJHttZXRyaWMuZXJyb3J9YCxcbiAgICAgICAgbGFtYmRhTWV0cmljXG4gICAgICB9KTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogUmVjb3JkIGRhdGFiYXNlIHBlcmZvcm1hbmNlIG1ldHJpY1xuICAgKi9cbiAgcmVjb3JkRGF0YWJhc2VNZXRyaWMobWV0cmljOiBPbWl0PERhdGFiYXNlUGVyZm9ybWFuY2VNZXRyaWMsICd0aW1lc3RhbXAnPik6IHZvaWQge1xuICAgIGNvbnN0IGRiTWV0cmljOiBEYXRhYmFzZVBlcmZvcm1hbmNlTWV0cmljID0ge1xuICAgICAgLi4ubWV0cmljLFxuICAgICAgdGltZXN0YW1wOiBuZXcgRGF0ZSgpXG4gICAgfTtcblxuICAgIHRoaXMuZGF0YWJhc2VNZXRyaWNzLnB1c2goZGJNZXRyaWMpO1xuICAgIFxuICAgIC8vIEtlZXAgb25seSBsYXN0IDEwMDAwIG1ldHJpY3NcbiAgICBpZiAodGhpcy5kYXRhYmFzZU1ldHJpY3MubGVuZ3RoID4gMTAwMDApIHtcbiAgICAgIHRoaXMuZGF0YWJhc2VNZXRyaWNzLnNwbGljZSgwLCB0aGlzLmRhdGFiYXNlTWV0cmljcy5sZW5ndGggLSAxMDAwMCk7XG4gICAgfVxuXG4gICAgdGhpcy5lbWl0KCdkYXRhYmFzZU1ldHJpYycsIGRiTWV0cmljKTtcblxuICAgIC8vIENoZWNrIGZvciBwZXJmb3JtYW5jZSBhbGVydHNcbiAgICBpZiAobWV0cmljLmR1cmF0aW9uID4gMTAwMCkgeyAvLyAxIHNlY29uZFxuICAgICAgdGhpcy5lbWl0KCdhbGVydCcsIHtcbiAgICAgICAgdGltZXN0YW1wOiBuZXcgRGF0ZSgpLFxuICAgICAgICBsZXZlbDogJ3dhcm5pbmcnLFxuICAgICAgICBtZXNzYWdlOiBgU2xvdyBkYXRhYmFzZSBxdWVyeTogJHttZXRyaWMub3BlcmF0aW9ufSBvbiAke21ldHJpYy50YWJsZU5hbWV9IHRvb2sgJHttZXRyaWMuZHVyYXRpb259bXNgLFxuICAgICAgICBkYXRhYmFzZU1ldHJpYzogZGJNZXRyaWNcbiAgICAgIH0pO1xuICAgIH1cblxuICAgIGlmIChtZXRyaWMuc2Nhbm5lZENvdW50ICYmIG1ldHJpYy5pdGVtQ291bnQgJiYgbWV0cmljLnNjYW5uZWRDb3VudCA+IG1ldHJpYy5pdGVtQ291bnQgKiAxMCkge1xuICAgICAgdGhpcy5lbWl0KCdhbGVydCcsIHtcbiAgICAgICAgdGltZXN0YW1wOiBuZXcgRGF0ZSgpLFxuICAgICAgICBsZXZlbDogJ3dhcm5pbmcnLFxuICAgICAgICBtZXNzYWdlOiBgSW5lZmZpY2llbnQgZGF0YWJhc2UgcXVlcnk6ICR7bWV0cmljLm9wZXJhdGlvbn0gb24gJHttZXRyaWMudGFibGVOYW1lfSBzY2FubmVkICR7bWV0cmljLnNjYW5uZWRDb3VudH0gaXRlbXMgYnV0IHJldHVybmVkICR7bWV0cmljLml0ZW1Db3VudH1gLFxuICAgICAgICBkYXRhYmFzZU1ldHJpYzogZGJNZXRyaWNcbiAgICAgIH0pO1xuICAgIH1cblxuICAgIGlmIChtZXRyaWMuZXJyb3IpIHtcbiAgICAgIHRoaXMuZW1pdCgnYWxlcnQnLCB7XG4gICAgICAgIHRpbWVzdGFtcDogbmV3IERhdGUoKSxcbiAgICAgICAgbGV2ZWw6ICdlcnJvcicsXG4gICAgICAgIG1lc3NhZ2U6IGBEYXRhYmFzZSBvcGVyYXRpb24gZXJyb3I6ICR7bWV0cmljLm9wZXJhdGlvbn0gb24gJHttZXRyaWMudGFibGVOYW1lfSAtICR7bWV0cmljLmVycm9yfWAsXG4gICAgICAgIGRhdGFiYXNlTWV0cmljOiBkYk1ldHJpY1xuICAgICAgfSk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEdldCBMYW1iZGEgcGVyZm9ybWFuY2UgbWV0cmljc1xuICAgKi9cbiAgZ2V0TGFtYmRhTWV0cmljcyhob3VyczogbnVtYmVyID0gMSk6IExhbWJkYVBlcmZvcm1hbmNlTWV0cmljW10ge1xuICAgIGNvbnN0IGN1dG9mZlRpbWUgPSBuZXcgRGF0ZSgpO1xuICAgIGN1dG9mZlRpbWUuc2V0SG91cnMoY3V0b2ZmVGltZS5nZXRIb3VycygpIC0gaG91cnMpO1xuICAgIFxuICAgIHJldHVybiB0aGlzLmxhbWJkYU1ldHJpY3MuZmlsdGVyKG0gPT4gbS50aW1lc3RhbXAgPiBjdXRvZmZUaW1lKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXQgZGF0YWJhc2UgcGVyZm9ybWFuY2UgbWV0cmljc1xuICAgKi9cbiAgZ2V0RGF0YWJhc2VNZXRyaWNzKGhvdXJzOiBudW1iZXIgPSAxKTogRGF0YWJhc2VQZXJmb3JtYW5jZU1ldHJpY1tdIHtcbiAgICBjb25zdCBjdXRvZmZUaW1lID0gbmV3IERhdGUoKTtcbiAgICBjdXRvZmZUaW1lLnNldEhvdXJzKGN1dG9mZlRpbWUuZ2V0SG91cnMoKSAtIGhvdXJzKTtcbiAgICBcbiAgICByZXR1cm4gdGhpcy5kYXRhYmFzZU1ldHJpY3MuZmlsdGVyKG0gPT4gbS50aW1lc3RhbXAgPiBjdXRvZmZUaW1lKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXQgcGVyZm9ybWFuY2UgbWV0cmljcyBmb3IgYSBzcGVjaWZpYyBMYW1iZGEgZnVuY3Rpb25cbiAgICovXG4gIGdldExhbWJkYUZ1bmN0aW9uTWV0cmljcyhmdW5jdGlvbk5hbWU6IHN0cmluZywgaG91cnM6IG51bWJlciA9IDEpOiBMYW1iZGFQZXJmb3JtYW5jZU1ldHJpY1tdIHtcbiAgICBjb25zdCBjdXRvZmZUaW1lID0gbmV3IERhdGUoKTtcbiAgICBjdXRvZmZUaW1lLnNldEhvdXJzKGN1dG9mZlRpbWUuZ2V0SG91cnMoKSAtIGhvdXJzKTtcbiAgICBcbiAgICByZXR1cm4gdGhpcy5sYW1iZGFNZXRyaWNzLmZpbHRlcihtID0+IFxuICAgICAgbS5mdW5jdGlvbk5hbWUgPT09IGZ1bmN0aW9uTmFtZSAmJiBtLnRpbWVzdGFtcCA+IGN1dG9mZlRpbWVcbiAgICApO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldCBwZXJmb3JtYW5jZSBtZXRyaWNzIGZvciBhIHNwZWNpZmljIGRhdGFiYXNlIHRhYmxlXG4gICAqL1xuICBnZXRUYWJsZU1ldHJpY3ModGFibGVOYW1lOiBzdHJpbmcsIGhvdXJzOiBudW1iZXIgPSAxKTogRGF0YWJhc2VQZXJmb3JtYW5jZU1ldHJpY1tdIHtcbiAgICBjb25zdCBjdXRvZmZUaW1lID0gbmV3IERhdGUoKTtcbiAgICBjdXRvZmZUaW1lLnNldEhvdXJzKGN1dG9mZlRpbWUuZ2V0SG91cnMoKSAtIGhvdXJzKTtcbiAgICBcbiAgICByZXR1cm4gdGhpcy5kYXRhYmFzZU1ldHJpY3MuZmlsdGVyKG0gPT4gXG4gICAgICBtLnRhYmxlTmFtZSA9PT0gdGFibGVOYW1lICYmIG0udGltZXN0YW1wID4gY3V0b2ZmVGltZVxuICAgICk7XG4gIH1cblxuICAvKipcbiAgICogQ29sbGVjdCBlbmRwb2ludCBwZXJmb3JtYW5jZSBtZXRyaWNzXG4gICAqL1xuICBwcml2YXRlIGFzeW5jIGNvbGxlY3RFbmRwb2ludE1ldHJpY3MoKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgY29uc3QgZW5hYmxlZEVuZHBvaW50cyA9IHRoaXMuY29uZmlnLmVuZHBvaW50cy5maWx0ZXIoZSA9PiBlLmVuYWJsZWQpO1xuICAgIFxuICAgIGZvciAoY29uc3QgZW5kcG9pbnQgb2YgZW5hYmxlZEVuZHBvaW50cykge1xuICAgICAgdHJ5IHtcbiAgICAgICAgY29uc3QgbWV0cmljID0gYXdhaXQgdGhpcy5tZWFzdXJlRW5kcG9pbnQoZW5kcG9pbnQpO1xuICAgICAgICB0aGlzLm1ldHJpY3MucHVzaChtZXRyaWMpO1xuICAgICAgICBcbiAgICAgICAgLy8gQ2hlY2sgZm9yIHBlcmZvcm1hbmNlIGFsZXJ0c1xuICAgICAgICB0aGlzLmNoZWNrUGVyZm9ybWFuY2VBbGVydHMobWV0cmljKTtcbiAgICAgICAgXG4gICAgICAgIHRoaXMuZW1pdCgnbWV0cmljJywgbWV0cmljKTtcbiAgICAgICAgXG4gICAgICB9IGNhdGNoIChlcnJvcjogYW55KSB7XG4gICAgICAgIGxvZ2dlci5lcnJvcihgRmFpbGVkIHRvIG1lYXN1cmUgZW5kcG9pbnQ6ICR7ZW5kcG9pbnQubmFtZX1gLCB7fSwgZXJyb3IpO1xuICAgICAgICBcbiAgICAgICAgLy8gQ3JlYXRlIGVycm9yIG1ldHJpY1xuICAgICAgICBjb25zdCBlcnJvck1ldHJpYzogUGVyZm9ybWFuY2VNZXRyaWMgPSB7XG4gICAgICAgICAgdGltZXN0YW1wOiBuZXcgRGF0ZSgpLFxuICAgICAgICAgIGVuZHBvaW50OiBlbmRwb2ludC5uYW1lLFxuICAgICAgICAgIHJlc3BvbnNlVGltZTogMCxcbiAgICAgICAgICBzdGF0dXNDb2RlOiAwLFxuICAgICAgICAgIHN1Y2Nlc3M6IGZhbHNlLFxuICAgICAgICAgIGVycm9yOiBlcnJvci5tZXNzYWdlLFxuICAgICAgICAgIHNpemU6IDAsXG4gICAgICAgICAgbWVtb3J5VXNhZ2U6IHRoaXMuZ2V0TWVtb3J5VXNhZ2UoKSxcbiAgICAgICAgICBjcHVVc2FnZTogYXdhaXQgdGhpcy5nZXRDcHVVc2FnZSgpXG4gICAgICAgIH07XG4gICAgICAgIFxuICAgICAgICB0aGlzLm1ldHJpY3MucHVzaChlcnJvck1ldHJpYyk7XG4gICAgICAgIHRoaXMuZW1pdCgnbWV0cmljJywgZXJyb3JNZXRyaWMpO1xuICAgICAgfVxuICAgIH1cblxuICAgIC8vIENsZWFuIG9sZCBtZXRyaWNzXG4gICAgdGhpcy5jbGVhbk9sZE1ldHJpY3MoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBNZWFzdXJlIGluZGl2aWR1YWwgZW5kcG9pbnQgcGVyZm9ybWFuY2VcbiAgICovXG4gIHByaXZhdGUgYXN5bmMgbWVhc3VyZUVuZHBvaW50KGVuZHBvaW50OiBQZXJmb3JtYW5jZUVuZHBvaW50KTogUHJvbWlzZTxQZXJmb3JtYW5jZU1ldHJpYz4ge1xuICAgIGNvbnN0IHN0YXJ0VGltZSA9IERhdGUubm93KCk7XG4gICAgY29uc3Qgc3RhcnRNZW1vcnkgPSB0aGlzLmdldE1lbW9yeVVzYWdlKCk7XG4gICAgY29uc3Qgc3RhcnRDcHUgPSBhd2FpdCB0aGlzLmdldENwdVVzYWdlKCk7XG5cbiAgICB0cnkge1xuICAgICAgY29uc3QgcmVzcG9uc2UgPSBhd2FpdCBheGlvcyh7XG4gICAgICAgIG1ldGhvZDogZW5kcG9pbnQubWV0aG9kLFxuICAgICAgICB1cmw6IGVuZHBvaW50LnVybCxcbiAgICAgICAgZGF0YTogZW5kcG9pbnQucGF5bG9hZCxcbiAgICAgICAgaGVhZGVyczogZW5kcG9pbnQuaGVhZGVycyxcbiAgICAgICAgdGltZW91dDogZW5kcG9pbnQudGltZW91dCxcbiAgICAgICAgdmFsaWRhdGVTdGF0dXM6ICgpID0+IHRydWUgLy8gQWNjZXB0IGFueSBzdGF0dXMgY29kZVxuICAgICAgfSk7XG5cbiAgICAgIGNvbnN0IGVuZFRpbWUgPSBEYXRlLm5vdygpO1xuICAgICAgY29uc3QgcmVzcG9uc2VUaW1lID0gZW5kVGltZSAtIHN0YXJ0VGltZTtcbiAgICAgIGNvbnN0IGVuZE1lbW9yeSA9IHRoaXMuZ2V0TWVtb3J5VXNhZ2UoKTtcbiAgICAgIGNvbnN0IGVuZENwdSA9IGF3YWl0IHRoaXMuZ2V0Q3B1VXNhZ2UoKTtcblxuICAgICAgY29uc3QgcmVzcG9uc2VTaXplID0gSlNPTi5zdHJpbmdpZnkocmVzcG9uc2UuZGF0YSkubGVuZ3RoO1xuICAgICAgY29uc3Qgc3VjY2VzcyA9IHJlc3BvbnNlLnN0YXR1cyA+PSAyMDAgJiYgcmVzcG9uc2Uuc3RhdHVzIDwgNDAwO1xuXG4gICAgICByZXR1cm4ge1xuICAgICAgICB0aW1lc3RhbXA6IG5ldyBEYXRlKCksXG4gICAgICAgIGVuZHBvaW50OiBlbmRwb2ludC5uYW1lLFxuICAgICAgICByZXNwb25zZVRpbWUsXG4gICAgICAgIHN0YXR1c0NvZGU6IHJlc3BvbnNlLnN0YXR1cyxcbiAgICAgICAgc3VjY2VzcyxcbiAgICAgICAgc2l6ZTogcmVzcG9uc2VTaXplLFxuICAgICAgICBtZW1vcnlVc2FnZTogTWF0aC5tYXgoc3RhcnRNZW1vcnksIGVuZE1lbW9yeSksXG4gICAgICAgIGNwdVVzYWdlOiBNYXRoLm1heChzdGFydENwdSwgZW5kQ3B1KVxuICAgICAgfTtcblxuICAgIH0gY2F0Y2ggKGVycm9yOiBhbnkpIHtcbiAgICAgIGNvbnN0IGVuZFRpbWUgPSBEYXRlLm5vdygpO1xuICAgICAgY29uc3QgcmVzcG9uc2VUaW1lID0gZW5kVGltZSAtIHN0YXJ0VGltZTtcblxuICAgICAgcmV0dXJuIHtcbiAgICAgICAgdGltZXN0YW1wOiBuZXcgRGF0ZSgpLFxuICAgICAgICBlbmRwb2ludDogZW5kcG9pbnQubmFtZSxcbiAgICAgICAgcmVzcG9uc2VUaW1lLFxuICAgICAgICBzdGF0dXNDb2RlOiAwLFxuICAgICAgICBzdWNjZXNzOiBmYWxzZSxcbiAgICAgICAgZXJyb3I6IGVycm9yLm1lc3NhZ2UsXG4gICAgICAgIHNpemU6IDAsXG4gICAgICAgIG1lbW9yeVVzYWdlOiB0aGlzLmdldE1lbW9yeVVzYWdlKCksXG4gICAgICAgIGNwdVVzYWdlOiBhd2FpdCB0aGlzLmdldENwdVVzYWdlKClcbiAgICAgIH07XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIENvbGxlY3Qgc3lzdGVtIHBlcmZvcm1hbmNlIG1ldHJpY3NcbiAgICovXG4gIHByaXZhdGUgYXN5bmMgY29sbGVjdFN5c3RlbU1ldHJpY3MoKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IG1lbW9yeSA9IHRoaXMuZ2V0TWVtb3J5TWV0cmljcygpO1xuICAgICAgY29uc3QgY3B1ID0gYXdhaXQgdGhpcy5nZXRDcHVNZXRyaWNzKCk7XG4gICAgICBjb25zdCBkaXNrID0gYXdhaXQgdGhpcy5nZXREaXNrTWV0cmljcygpO1xuICAgICAgY29uc3QgbmV0d29yayA9IGF3YWl0IHRoaXMuZ2V0TmV0d29ya01ldHJpY3MoKTtcblxuICAgICAgY29uc3Qgc3lzdGVtTWV0cmljOiBTeXN0ZW1NZXRyaWNzID0ge1xuICAgICAgICB0aW1lc3RhbXA6IG5ldyBEYXRlKCksXG4gICAgICAgIG1lbW9yeSxcbiAgICAgICAgY3B1LFxuICAgICAgICBkaXNrLFxuICAgICAgICBuZXR3b3JrXG4gICAgICB9O1xuXG4gICAgICB0aGlzLnN5c3RlbU1ldHJpY3MucHVzaChzeXN0ZW1NZXRyaWMpO1xuXG4gICAgICAvLyBLZWVwIG9ubHkgbGFzdCAxMDAwIHN5c3RlbSBtZXRyaWNzXG4gICAgICBpZiAodGhpcy5zeXN0ZW1NZXRyaWNzLmxlbmd0aCA+IDEwMDApIHtcbiAgICAgICAgdGhpcy5zeXN0ZW1NZXRyaWNzLnNwbGljZSgwLCB0aGlzLnN5c3RlbU1ldHJpY3MubGVuZ3RoIC0gMTAwMCk7XG4gICAgICB9XG5cbiAgICAgIC8vIENoZWNrIHN5c3RlbSBhbGVydHNcbiAgICAgIHRoaXMuY2hlY2tTeXN0ZW1BbGVydHMoc3lzdGVtTWV0cmljKTtcblxuICAgICAgdGhpcy5lbWl0KCdzeXN0ZW1NZXRyaWMnLCBzeXN0ZW1NZXRyaWMpO1xuXG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIGxvZ2dlci5lcnJvcignRmFpbGVkIHRvIGNvbGxlY3Qgc3lzdGVtIG1ldHJpY3MnLCB7fSwgZXJyb3IgYXMgRXJyb3IpO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBHZXQgbWVtb3J5IG1ldHJpY3NcbiAgICovXG4gIHByaXZhdGUgZ2V0TWVtb3J5TWV0cmljcygpOiBTeXN0ZW1NZXRyaWNzWydtZW1vcnknXSB7XG4gICAgY29uc3QgdG90YWwgPSBvcy50b3RhbG1lbSgpO1xuICAgIGNvbnN0IGZyZWUgPSBvcy5mcmVlbWVtKCk7XG4gICAgY29uc3QgdXNlZCA9IHRvdGFsIC0gZnJlZTtcbiAgICBjb25zdCBwZXJjZW50YWdlID0gdXNlZCAvIHRvdGFsO1xuXG4gICAgcmV0dXJuIHsgdG90YWwsIGZyZWUsIHVzZWQsIHBlcmNlbnRhZ2UgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXQgQ1BVIG1ldHJpY3NcbiAgICovXG4gIHByaXZhdGUgYXN5bmMgZ2V0Q3B1TWV0cmljcygpOiBQcm9taXNlPFN5c3RlbU1ldHJpY3NbJ2NwdSddPiB7XG4gICAgY29uc3QgbG9hZEF2ZXJhZ2UgPSBvcy5sb2FkYXZnKCk7XG4gICAgY29uc3QgdXNhZ2UgPSBhd2FpdCB0aGlzLmdldENwdVVzYWdlKCk7XG5cbiAgICByZXR1cm4geyB1c2FnZSwgbG9hZEF2ZXJhZ2UgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXQgZGlzayBtZXRyaWNzXG4gICAqL1xuICBwcml2YXRlIGFzeW5jIGdldERpc2tNZXRyaWNzKCk6IFByb21pc2U8U3lzdGVtTWV0cmljc1snZGlzayddPiB7XG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IHN0YXRzID0gZnMuc3RhdFN5bmMocHJvY2Vzcy5jd2QoKSk7XG4gICAgICAvLyBUaGlzIGlzIGEgc2ltcGxpZmllZCBpbXBsZW1lbnRhdGlvblxuICAgICAgLy8gSW4gcHJvZHVjdGlvbiwgeW91J2QgdXNlIGEgbGlicmFyeSBsaWtlICdkaXNrdXNhZ2UnIG9yIHN5c3RlbSBjb21tYW5kc1xuICAgICAgcmV0dXJuIHtcbiAgICAgICAgdG90YWw6IDEwMDAwMDAwMDAsIC8vIDFHQiBwbGFjZWhvbGRlclxuICAgICAgICBmcmVlOiA1MDAwMDAwMDAsICAgLy8gNTAwTUIgcGxhY2Vob2xkZXJcbiAgICAgICAgdXNlZDogNTAwMDAwMDAwLCAgIC8vIDUwME1CIHBsYWNlaG9sZGVyXG4gICAgICAgIHBlcmNlbnRhZ2U6IDAuNSAgICAvLyA1MCUgcGxhY2Vob2xkZXJcbiAgICAgIH07XG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIHJldHVybiB7XG4gICAgICAgIHRvdGFsOiAwLFxuICAgICAgICBmcmVlOiAwLFxuICAgICAgICB1c2VkOiAwLFxuICAgICAgICBwZXJjZW50YWdlOiAwXG4gICAgICB9O1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBHZXQgbmV0d29yayBtZXRyaWNzXG4gICAqL1xuICBwcml2YXRlIGFzeW5jIGdldE5ldHdvcmtNZXRyaWNzKCk6IFByb21pc2U8U3lzdGVtTWV0cmljc1snbmV0d29yayddPiB7XG4gICAgLy8gVGhpcyBpcyBhIHNpbXBsaWZpZWQgaW1wbGVtZW50YXRpb25cbiAgICAvLyBJbiBwcm9kdWN0aW9uLCB5b3UnZCByZWFkIGZyb20gL3Byb2MvbmV0L2RldiBvciB1c2Ugc3lzdGVtIGNvbW1hbmRzXG4gICAgY29uc3QgY3VycmVudCA9IHtcbiAgICAgIGJ5dGVzUmVjZWl2ZWQ6IE1hdGgucmFuZG9tKCkgKiAxMDAwMDAwLFxuICAgICAgYnl0ZXNTZW50OiBNYXRoLnJhbmRvbSgpICogMTAwMDAwMFxuICAgIH07XG5cbiAgICBpZiAodGhpcy5sYXN0TmV0d29ya1N0YXRzKSB7XG4gICAgICByZXR1cm4ge1xuICAgICAgICBieXRlc1JlY2VpdmVkOiBjdXJyZW50LmJ5dGVzUmVjZWl2ZWQgLSB0aGlzLmxhc3ROZXR3b3JrU3RhdHMuYnl0ZXNSZWNlaXZlZCxcbiAgICAgICAgYnl0ZXNTZW50OiBjdXJyZW50LmJ5dGVzU2VudCAtIHRoaXMubGFzdE5ldHdvcmtTdGF0cy5ieXRlc1NlbnRcbiAgICAgIH07XG4gICAgfVxuXG4gICAgdGhpcy5sYXN0TmV0d29ya1N0YXRzID0gY3VycmVudDtcbiAgICByZXR1cm4geyBieXRlc1JlY2VpdmVkOiAwLCBieXRlc1NlbnQ6IDAgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXQgY3VycmVudCBtZW1vcnkgdXNhZ2UgcGVyY2VudGFnZVxuICAgKi9cbiAgcHJpdmF0ZSBnZXRNZW1vcnlVc2FnZSgpOiBudW1iZXIge1xuICAgIGNvbnN0IHRvdGFsID0gb3MudG90YWxtZW0oKTtcbiAgICBjb25zdCBmcmVlID0gb3MuZnJlZW1lbSgpO1xuICAgIHJldHVybiAodG90YWwgLSBmcmVlKSAvIHRvdGFsO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldCBjdXJyZW50IENQVSB1c2FnZSBwZXJjZW50YWdlXG4gICAqL1xuICBwcml2YXRlIGFzeW5jIGdldENwdVVzYWdlKCk6IFByb21pc2U8bnVtYmVyPiB7XG4gICAgcmV0dXJuIG5ldyBQcm9taXNlKChyZXNvbHZlKSA9PiB7XG4gICAgICBjb25zdCBzdGFydFVzYWdlID0gcHJvY2Vzcy5jcHVVc2FnZSgpO1xuICAgICAgY29uc3Qgc3RhcnRUaW1lID0gRGF0ZS5ub3coKTtcblxuICAgICAgc2V0VGltZW91dCgoKSA9PiB7XG4gICAgICAgIGNvbnN0IGVuZFVzYWdlID0gcHJvY2Vzcy5jcHVVc2FnZShzdGFydFVzYWdlKTtcbiAgICAgICAgY29uc3QgZW5kVGltZSA9IERhdGUubm93KCk7XG4gICAgICAgIFxuICAgICAgICBjb25zdCB0b3RhbFRpbWUgPSAoZW5kVGltZSAtIHN0YXJ0VGltZSkgKiAxMDAwOyAvLyBDb252ZXJ0IHRvIG1pY3Jvc2Vjb25kc1xuICAgICAgICBjb25zdCB0b3RhbFVzYWdlID0gZW5kVXNhZ2UudXNlciArIGVuZFVzYWdlLnN5c3RlbTtcbiAgICAgICAgXG4gICAgICAgIGNvbnN0IHVzYWdlID0gdG90YWxVc2FnZSAvIHRvdGFsVGltZTtcbiAgICAgICAgcmVzb2x2ZShNYXRoLm1pbih1c2FnZSwgMSkpOyAvLyBDYXAgYXQgMTAwJVxuICAgICAgfSwgMTAwKTtcbiAgICB9KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDaGVjayBmb3IgcGVyZm9ybWFuY2UgYWxlcnRzXG4gICAqL1xuICBwcml2YXRlIGNoZWNrUGVyZm9ybWFuY2VBbGVydHMobWV0cmljOiBQZXJmb3JtYW5jZU1ldHJpYyk6IHZvaWQge1xuICAgIGNvbnN0IGFsZXJ0czogc3RyaW5nW10gPSBbXTtcblxuICAgIC8vIFJlc3BvbnNlIHRpbWUgYWxlcnRcbiAgICBpZiAobWV0cmljLnJlc3BvbnNlVGltZSA+IHRoaXMuY29uZmlnLnRocmVzaG9sZHMucmVzcG9uc2VUaW1lKSB7XG4gICAgICBhbGVydHMucHVzaChgSGlnaCByZXNwb25zZSB0aW1lIGZvciAke21ldHJpYy5lbmRwb2ludH06ICR7bWV0cmljLnJlc3BvbnNlVGltZX1tc2ApO1xuICAgIH1cblxuICAgIC8vIE1lbW9yeSB1c2FnZSBhbGVydFxuICAgIGlmIChtZXRyaWMubWVtb3J5VXNhZ2UgPiB0aGlzLmNvbmZpZy50aHJlc2hvbGRzLm1lbW9yeVVzYWdlKSB7XG4gICAgICBhbGVydHMucHVzaChgSGlnaCBtZW1vcnkgdXNhZ2UgZHVyaW5nICR7bWV0cmljLmVuZHBvaW50fTogJHsobWV0cmljLm1lbW9yeVVzYWdlICogMTAwKS50b0ZpeGVkKDEpfSVgKTtcbiAgICB9XG5cbiAgICAvLyBDUFUgdXNhZ2UgYWxlcnRcbiAgICBpZiAobWV0cmljLmNwdVVzYWdlID4gdGhpcy5jb25maWcudGhyZXNob2xkcy5jcHVVc2FnZSkge1xuICAgICAgYWxlcnRzLnB1c2goYEhpZ2ggQ1BVIHVzYWdlIGR1cmluZyAke21ldHJpYy5lbmRwb2ludH06ICR7KG1ldHJpYy5jcHVVc2FnZSAqIDEwMCkudG9GaXhlZCgxKX0lYCk7XG4gICAgfVxuXG4gICAgLy8gRXJyb3IgYWxlcnRcbiAgICBpZiAoIW1ldHJpYy5zdWNjZXNzKSB7XG4gICAgICBhbGVydHMucHVzaChgRW5kcG9pbnQgZmFpbHVyZTogJHttZXRyaWMuZW5kcG9pbnR9IC0gJHttZXRyaWMuZXJyb3IgfHwgJ1Vua25vd24gZXJyb3InfWApO1xuICAgIH1cblxuICAgIGZvciAoY29uc3QgYWxlcnQgb2YgYWxlcnRzKSB7XG4gICAgICB0aGlzLmVtaXQoJ2FsZXJ0Jywge1xuICAgICAgICB0aW1lc3RhbXA6IG5ldyBEYXRlKCksXG4gICAgICAgIGxldmVsOiAnd2FybmluZycsXG4gICAgICAgIG1lc3NhZ2U6IGFsZXJ0LFxuICAgICAgICBtZXRyaWNcbiAgICAgIH0pO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBDaGVjayBmb3Igc3lzdGVtIGFsZXJ0c1xuICAgKi9cbiAgcHJpdmF0ZSBjaGVja1N5c3RlbUFsZXJ0cyhzeXN0ZW1NZXRyaWM6IFN5c3RlbU1ldHJpY3MpOiB2b2lkIHtcbiAgICBjb25zdCBhbGVydHM6IHN0cmluZ1tdID0gW107XG5cbiAgICBpZiAoc3lzdGVtTWV0cmljLm1lbW9yeS5wZXJjZW50YWdlID4gdGhpcy5jb25maWcudGhyZXNob2xkcy5tZW1vcnlVc2FnZSkge1xuICAgICAgYWxlcnRzLnB1c2goYEhpZ2ggc3lzdGVtIG1lbW9yeSB1c2FnZTogJHsoc3lzdGVtTWV0cmljLm1lbW9yeS5wZXJjZW50YWdlICogMTAwKS50b0ZpeGVkKDEpfSVgKTtcbiAgICB9XG5cbiAgICBpZiAoc3lzdGVtTWV0cmljLmNwdS51c2FnZSA+IHRoaXMuY29uZmlnLnRocmVzaG9sZHMuY3B1VXNhZ2UpIHtcbiAgICAgIGFsZXJ0cy5wdXNoKGBIaWdoIHN5c3RlbSBDUFUgdXNhZ2U6ICR7KHN5c3RlbU1ldHJpYy5jcHUudXNhZ2UgKiAxMDApLnRvRml4ZWQoMSl9JWApO1xuICAgIH1cblxuICAgIGlmIChzeXN0ZW1NZXRyaWMuZGlzay5wZXJjZW50YWdlID4gdGhpcy5jb25maWcudGhyZXNob2xkcy5kaXNrVXNhZ2UpIHtcbiAgICAgIGFsZXJ0cy5wdXNoKGBIaWdoIGRpc2sgdXNhZ2U6ICR7KHN5c3RlbU1ldHJpYy5kaXNrLnBlcmNlbnRhZ2UgKiAxMDApLnRvRml4ZWQoMSl9JWApO1xuICAgIH1cblxuICAgIGZvciAoY29uc3QgYWxlcnQgb2YgYWxlcnRzKSB7XG4gICAgICB0aGlzLmVtaXQoJ2FsZXJ0Jywge1xuICAgICAgICB0aW1lc3RhbXA6IG5ldyBEYXRlKCksXG4gICAgICAgIGxldmVsOiAnd2FybmluZycsXG4gICAgICAgIG1lc3NhZ2U6IGFsZXJ0LFxuICAgICAgICBzeXN0ZW1NZXRyaWNcbiAgICAgIH0pO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBHZW5lcmF0ZSBwZXJmb3JtYW5jZSByZXBvcnRcbiAgICovXG4gIGdlbmVyYXRlUmVwb3J0KGhvdXJzOiBudW1iZXIgPSAyNCk6IFBlcmZvcm1hbmNlUmVwb3J0IHtcbiAgICBjb25zdCBlbmRUaW1lID0gbmV3IERhdGUoKTtcbiAgICBjb25zdCBzdGFydFRpbWUgPSBuZXcgRGF0ZShlbmRUaW1lLmdldFRpbWUoKSAtIChob3VycyAqIDYwICogNjAgKiAxMDAwKSk7XG5cbiAgICBjb25zdCBwZXJpb2RNZXRyaWNzID0gdGhpcy5tZXRyaWNzLmZpbHRlcihtID0+IFxuICAgICAgbS50aW1lc3RhbXAgPj0gc3RhcnRUaW1lICYmIG0udGltZXN0YW1wIDw9IGVuZFRpbWVcbiAgICApO1xuXG4gICAgY29uc3QgcGVyaW9kU3lzdGVtTWV0cmljcyA9IHRoaXMuc3lzdGVtTWV0cmljcy5maWx0ZXIobSA9PlxuICAgICAgbS50aW1lc3RhbXAgPj0gc3RhcnRUaW1lICYmIG0udGltZXN0YW1wIDw9IGVuZFRpbWVcbiAgICApO1xuXG4gICAgY29uc3QgcGVyaW9kTGFtYmRhTWV0cmljcyA9IHRoaXMubGFtYmRhTWV0cmljcy5maWx0ZXIobSA9PlxuICAgICAgbS50aW1lc3RhbXAgPj0gc3RhcnRUaW1lICYmIG0udGltZXN0YW1wIDw9IGVuZFRpbWVcbiAgICApO1xuXG4gICAgY29uc3QgcGVyaW9kRGF0YWJhc2VNZXRyaWNzID0gdGhpcy5kYXRhYmFzZU1ldHJpY3MuZmlsdGVyKG0gPT5cbiAgICAgIG0udGltZXN0YW1wID49IHN0YXJ0VGltZSAmJiBtLnRpbWVzdGFtcCA8PSBlbmRUaW1lXG4gICAgKTtcblxuICAgIC8vIENhbGN1bGF0ZSBzdW1tYXJ5IHN0YXRpc3RpY3NcbiAgICBjb25zdCB0b3RhbFJlcXVlc3RzID0gcGVyaW9kTWV0cmljcy5sZW5ndGg7XG4gICAgY29uc3Qgc3VjY2Vzc2Z1bFJlcXVlc3RzID0gcGVyaW9kTWV0cmljcy5maWx0ZXIobSA9PiBtLnN1Y2Nlc3MpLmxlbmd0aDtcbiAgICBjb25zdCBmYWlsZWRSZXF1ZXN0cyA9IHRvdGFsUmVxdWVzdHMgLSBzdWNjZXNzZnVsUmVxdWVzdHM7XG4gICAgY29uc3QgcmVzcG9uc2VUaW1lcyA9IHBlcmlvZE1ldHJpY3MubWFwKG0gPT4gbS5yZXNwb25zZVRpbWUpLnNvcnQoKGEsIGIpID0+IGEgLSBiKTtcbiAgICBcbiAgICBjb25zdCBhdmVyYWdlUmVzcG9uc2VUaW1lID0gcmVzcG9uc2VUaW1lcy5sZW5ndGggPiAwIFxuICAgICAgPyByZXNwb25zZVRpbWVzLnJlZHVjZSgoc3VtLCBydCkgPT4gc3VtICsgcnQsIDApIC8gcmVzcG9uc2VUaW1lcy5sZW5ndGggXG4gICAgICA6IDA7XG4gICAgXG4gICAgY29uc3QgcDk1UmVzcG9uc2VUaW1lID0gcmVzcG9uc2VUaW1lcy5sZW5ndGggPiAwIFxuICAgICAgPyByZXNwb25zZVRpbWVzW01hdGguZmxvb3IocmVzcG9uc2VUaW1lcy5sZW5ndGggKiAwLjk1KV0gXG4gICAgICA6IDA7XG4gICAgXG4gICAgY29uc3QgcDk5UmVzcG9uc2VUaW1lID0gcmVzcG9uc2VUaW1lcy5sZW5ndGggPiAwIFxuICAgICAgPyByZXNwb25zZVRpbWVzW01hdGguZmxvb3IocmVzcG9uc2VUaW1lcy5sZW5ndGggKiAwLjk5KV0gXG4gICAgICA6IDA7XG4gICAgXG4gICAgY29uc3QgZXJyb3JSYXRlID0gdG90YWxSZXF1ZXN0cyA+IDAgPyBmYWlsZWRSZXF1ZXN0cyAvIHRvdGFsUmVxdWVzdHMgOiAwO1xuXG4gICAgLy8gQ2FsY3VsYXRlIGVuZHBvaW50IHN0YXRpc3RpY3NcbiAgICBjb25zdCBlbmRwb2ludHM6IFBlcmZvcm1hbmNlUmVwb3J0WydlbmRwb2ludHMnXSA9IHt9O1xuICAgIGNvbnN0IGVuZHBvaW50R3JvdXBzID0gdGhpcy5ncm91cEJ5KHBlcmlvZE1ldHJpY3MsICdlbmRwb2ludCcpO1xuICAgIFxuICAgIGZvciAoY29uc3QgW2VuZHBvaW50LCBtZXRyaWNzXSBvZiBPYmplY3QuZW50cmllcyhlbmRwb2ludEdyb3VwcykpIHtcbiAgICAgIGNvbnN0IGVuZHBvaW50TWV0cmljcyA9IG1ldHJpY3MgYXMgUGVyZm9ybWFuY2VNZXRyaWNbXTtcbiAgICAgIGNvbnN0IHJlcXVlc3RzID0gZW5kcG9pbnRNZXRyaWNzLmxlbmd0aDtcbiAgICAgIGNvbnN0IGF2Z1Jlc3BvbnNlVGltZSA9IGVuZHBvaW50TWV0cmljcy5yZWR1Y2UoKHN1bSwgbSkgPT4gc3VtICsgbS5yZXNwb25zZVRpbWUsIDApIC8gcmVxdWVzdHM7XG4gICAgICBjb25zdCBlbmRwb2ludEVycm9yUmF0ZSA9IGVuZHBvaW50TWV0cmljcy5maWx0ZXIobSA9PiAhbS5zdWNjZXNzKS5sZW5ndGggLyByZXF1ZXN0cztcbiAgICAgIFxuICAgICAgY29uc3Qgc3RhdHVzQ29kZXM6IFJlY29yZDxudW1iZXIsIG51bWJlcj4gPSB7fTtcbiAgICAgIGVuZHBvaW50TWV0cmljcy5mb3JFYWNoKG0gPT4ge1xuICAgICAgICBzdGF0dXNDb2Rlc1ttLnN0YXR1c0NvZGVdID0gKHN0YXR1c0NvZGVzW20uc3RhdHVzQ29kZV0gfHwgMCkgKyAxO1xuICAgICAgfSk7XG5cbiAgICAgIGVuZHBvaW50c1tlbmRwb2ludF0gPSB7XG4gICAgICAgIHJlcXVlc3RzLFxuICAgICAgICBhdmVyYWdlUmVzcG9uc2VUaW1lOiBhdmdSZXNwb25zZVRpbWUsXG4gICAgICAgIGVycm9yUmF0ZTogZW5kcG9pbnRFcnJvclJhdGUsXG4gICAgICAgIHN0YXR1c0NvZGVzXG4gICAgICB9O1xuICAgIH1cblxuICAgIC8vIENhbGN1bGF0ZSBMYW1iZGEgZnVuY3Rpb24gc3RhdGlzdGljc1xuICAgIGNvbnN0IGxhbWJkYUZ1bmN0aW9uczogUGVyZm9ybWFuY2VSZXBvcnRbJ2xhbWJkYUZ1bmN0aW9ucyddID0ge307XG4gICAgY29uc3QgbGFtYmRhR3JvdXBzID0gdGhpcy5ncm91cEJ5KHBlcmlvZExhbWJkYU1ldHJpY3MsICdmdW5jdGlvbk5hbWUnKTtcbiAgICBcbiAgICBmb3IgKGNvbnN0IFtmdW5jdGlvbk5hbWUsIG1ldHJpY3NdIG9mIE9iamVjdC5lbnRyaWVzKGxhbWJkYUdyb3VwcykpIHtcbiAgICAgIGNvbnN0IGxhbWJkYU1ldHJpY3MgPSBtZXRyaWNzIGFzIExhbWJkYVBlcmZvcm1hbmNlTWV0cmljW107XG4gICAgICBjb25zdCBpbnZvY2F0aW9ucyA9IGxhbWJkYU1ldHJpY3MubGVuZ3RoO1xuICAgICAgY29uc3QgZHVyYXRpb25zID0gbGFtYmRhTWV0cmljcy5tYXAobSA9PiBtLmR1cmF0aW9uKTtcbiAgICAgIGNvbnN0IGF2Z0R1cmF0aW9uID0gZHVyYXRpb25zLnJlZHVjZSgoc3VtLCBkKSA9PiBzdW0gKyBkLCAwKSAvIGludm9jYXRpb25zO1xuICAgICAgY29uc3QgY29sZFN0YXJ0cyA9IGxhbWJkYU1ldHJpY3MuZmlsdGVyKG0gPT4gbS5jb2xkU3RhcnQpLmxlbmd0aDtcbiAgICAgIGNvbnN0IGNvbGRTdGFydFJhdGUgPSBpbnZvY2F0aW9ucyA+IDAgPyBjb2xkU3RhcnRzIC8gaW52b2NhdGlvbnMgOiAwO1xuICAgICAgY29uc3QgYXZnTWVtb3J5VXNhZ2UgPSBsYW1iZGFNZXRyaWNzLnJlZHVjZSgoc3VtLCBtKSA9PiBzdW0gKyAobS5tZW1vcnlVc2VkIC8gbS5tZW1vcnlMaW1pdCksIDApIC8gaW52b2NhdGlvbnM7XG4gICAgICBjb25zdCBlcnJvcnMgPSBsYW1iZGFNZXRyaWNzLmZpbHRlcihtID0+IG0uZXJyb3IpLmxlbmd0aDtcbiAgICAgIGNvbnN0IGVycm9yUmF0ZSA9IGludm9jYXRpb25zID4gMCA/IGVycm9ycyAvIGludm9jYXRpb25zIDogMDtcblxuICAgICAgbGFtYmRhRnVuY3Rpb25zW2Z1bmN0aW9uTmFtZV0gPSB7XG4gICAgICAgIGludm9jYXRpb25zLFxuICAgICAgICBhdmVyYWdlRHVyYXRpb246IGF2Z0R1cmF0aW9uLFxuICAgICAgICBjb2xkU3RhcnRSYXRlLFxuICAgICAgICBhdmVyYWdlTWVtb3J5VXNhZ2U6IGF2Z01lbW9yeVVzYWdlLFxuICAgICAgICBlcnJvclJhdGUsXG4gICAgICAgIG1heER1cmF0aW9uOiBNYXRoLm1heCguLi5kdXJhdGlvbnMpLFxuICAgICAgICBtaW5EdXJhdGlvbjogTWF0aC5taW4oLi4uZHVyYXRpb25zKVxuICAgICAgfTtcbiAgICB9XG5cbiAgICAvLyBDYWxjdWxhdGUgZGF0YWJhc2Ugc3RhdGlzdGljc1xuICAgIGNvbnN0IGRhdGFiYXNlOiBQZXJmb3JtYW5jZVJlcG9ydFsnZGF0YWJhc2UnXSA9IHt9O1xuICAgIGNvbnN0IGRhdGFiYXNlR3JvdXBzID0gdGhpcy5ncm91cEJ5KHBlcmlvZERhdGFiYXNlTWV0cmljcywgJ3RhYmxlTmFtZScpO1xuICAgIFxuICAgIGZvciAoY29uc3QgW3RhYmxlTmFtZSwgbWV0cmljc10gb2YgT2JqZWN0LmVudHJpZXMoZGF0YWJhc2VHcm91cHMpKSB7XG4gICAgICBjb25zdCBkYk1ldHJpY3MgPSBtZXRyaWNzIGFzIERhdGFiYXNlUGVyZm9ybWFuY2VNZXRyaWNbXTtcbiAgICAgIGNvbnN0IG9wZXJhdGlvbnMgPSBkYk1ldHJpY3MubGVuZ3RoO1xuICAgICAgY29uc3QgZHVyYXRpb25zID0gZGJNZXRyaWNzLm1hcChtID0+IG0uZHVyYXRpb24pO1xuICAgICAgY29uc3QgYXZnTGF0ZW5jeSA9IGR1cmF0aW9ucy5yZWR1Y2UoKHN1bSwgZCkgPT4gc3VtICsgZCwgMCkgLyBvcGVyYXRpb25zO1xuICAgICAgY29uc3QgcmVhZE9wcyA9IGRiTWV0cmljcy5maWx0ZXIobSA9PiBbJ2dldCcsICdzY2FuJywgJ3F1ZXJ5J10uaW5jbHVkZXMobS5xdWVyeVR5cGUpKS5sZW5ndGg7XG4gICAgICBjb25zdCB3cml0ZU9wcyA9IG9wZXJhdGlvbnMgLSByZWFkT3BzO1xuICAgICAgY29uc3QgZXJyb3JzID0gZGJNZXRyaWNzLmZpbHRlcihtID0+IG0uZXJyb3IpLmxlbmd0aDtcbiAgICAgIGNvbnN0IGVycm9yUmF0ZSA9IG9wZXJhdGlvbnMgPiAwID8gZXJyb3JzIC8gb3BlcmF0aW9ucyA6IDA7XG4gICAgICBjb25zdCBhdmdJdGVtQ291bnQgPSBkYk1ldHJpY3MucmVkdWNlKChzdW0sIG0pID0+IHN1bSArIChtLml0ZW1Db3VudCB8fCAwKSwgMCkgLyBvcGVyYXRpb25zO1xuICAgICAgY29uc3QgdG90YWxDb25zdW1lZENhcGFjaXR5ID0gZGJNZXRyaWNzLnJlZHVjZSgoc3VtLCBtKSA9PiBzdW0gKyAobS5jb25zdW1lZENhcGFjaXR5IHx8IDApLCAwKTtcblxuICAgICAgZGF0YWJhc2VbdGFibGVOYW1lXSA9IHtcbiAgICAgICAgb3BlcmF0aW9ucyxcbiAgICAgICAgYXZlcmFnZUxhdGVuY3k6IGF2Z0xhdGVuY3ksXG4gICAgICAgIHJlYWRPcGVyYXRpb25zOiByZWFkT3BzLFxuICAgICAgICB3cml0ZU9wZXJhdGlvbnM6IHdyaXRlT3BzLFxuICAgICAgICBlcnJvclJhdGUsXG4gICAgICAgIGF2ZXJhZ2VJdGVtQ291bnQ6IGF2Z0l0ZW1Db3VudCxcbiAgICAgICAgdG90YWxDb25zdW1lZENhcGFjaXR5XG4gICAgICB9O1xuICAgIH1cblxuICAgIC8vIENhbGN1bGF0ZSBzeXN0ZW0gc3RhdGlzdGljc1xuICAgIGNvbnN0IG1lbW9yeVVzYWdlcyA9IHBlcmlvZFN5c3RlbU1ldHJpY3MubWFwKG0gPT4gbS5tZW1vcnkucGVyY2VudGFnZSk7XG4gICAgY29uc3QgY3B1VXNhZ2VzID0gcGVyaW9kU3lzdGVtTWV0cmljcy5tYXAobSA9PiBtLmNwdS51c2FnZSk7XG4gICAgXG4gICAgY29uc3Qgc3lzdGVtID0ge1xuICAgICAgYXZlcmFnZU1lbW9yeVVzYWdlOiBtZW1vcnlVc2FnZXMubGVuZ3RoID4gMCBcbiAgICAgICAgPyBtZW1vcnlVc2FnZXMucmVkdWNlKChzdW0sIHVzYWdlKSA9PiBzdW0gKyB1c2FnZSwgMCkgLyBtZW1vcnlVc2FnZXMubGVuZ3RoIFxuICAgICAgICA6IDAsXG4gICAgICBhdmVyYWdlQ3B1VXNhZ2U6IGNwdVVzYWdlcy5sZW5ndGggPiAwIFxuICAgICAgICA/IGNwdVVzYWdlcy5yZWR1Y2UoKHN1bSwgdXNhZ2UpID0+IHN1bSArIHVzYWdlLCAwKSAvIGNwdVVzYWdlcy5sZW5ndGggXG4gICAgICAgIDogMCxcbiAgICAgIHBlYWtNZW1vcnlVc2FnZTogbWVtb3J5VXNhZ2VzLmxlbmd0aCA+IDAgPyBNYXRoLm1heCguLi5tZW1vcnlVc2FnZXMpIDogMCxcbiAgICAgIHBlYWtDcHVVc2FnZTogY3B1VXNhZ2VzLmxlbmd0aCA+IDAgPyBNYXRoLm1heCguLi5jcHVVc2FnZXMpIDogMFxuICAgIH07XG5cbiAgICAvLyBHZW5lcmF0ZSBhbGVydHMgYW5kIHJlY29tbWVuZGF0aW9uc1xuICAgIGNvbnN0IGFsZXJ0czogc3RyaW5nW10gPSBbXTtcbiAgICBjb25zdCByZWNvbW1lbmRhdGlvbnM6IHN0cmluZ1tdID0gW107XG5cbiAgICBpZiAoZXJyb3JSYXRlID4gdGhpcy5jb25maWcudGhyZXNob2xkcy5lcnJvclJhdGUpIHtcbiAgICAgIGFsZXJ0cy5wdXNoKGBIaWdoIGVycm9yIHJhdGU6ICR7KGVycm9yUmF0ZSAqIDEwMCkudG9GaXhlZCgxKX0lYCk7XG4gICAgICByZWNvbW1lbmRhdGlvbnMucHVzaCgnSW52ZXN0aWdhdGUgZmFpbGluZyBlbmRwb2ludHMgYW5kIGZpeCB1bmRlcmx5aW5nIGlzc3VlcycpO1xuICAgIH1cblxuICAgIGlmIChhdmVyYWdlUmVzcG9uc2VUaW1lID4gdGhpcy5jb25maWcudGhyZXNob2xkcy5yZXNwb25zZVRpbWUpIHtcbiAgICAgIGFsZXJ0cy5wdXNoKGBIaWdoIGF2ZXJhZ2UgcmVzcG9uc2UgdGltZTogJHthdmVyYWdlUmVzcG9uc2VUaW1lLnRvRml4ZWQoMCl9bXNgKTtcbiAgICAgIHJlY29tbWVuZGF0aW9ucy5wdXNoKCdPcHRpbWl6ZSBzbG93IGVuZHBvaW50cyBvciBpbmNyZWFzZSB0aW1lb3V0IHRocmVzaG9sZHMnKTtcbiAgICB9XG5cbiAgICBpZiAoc3lzdGVtLmF2ZXJhZ2VNZW1vcnlVc2FnZSA+IHRoaXMuY29uZmlnLnRocmVzaG9sZHMubWVtb3J5VXNhZ2UpIHtcbiAgICAgIGFsZXJ0cy5wdXNoKGBIaWdoIGF2ZXJhZ2UgbWVtb3J5IHVzYWdlOiAkeyhzeXN0ZW0uYXZlcmFnZU1lbW9yeVVzYWdlICogMTAwKS50b0ZpeGVkKDEpfSVgKTtcbiAgICAgIHJlY29tbWVuZGF0aW9ucy5wdXNoKCdDb25zaWRlciBpbmNyZWFzaW5nIGF2YWlsYWJsZSBtZW1vcnkgb3Igb3B0aW1pemluZyBtZW1vcnkgdXNhZ2UnKTtcbiAgICB9XG5cbiAgICBpZiAoc3lzdGVtLmF2ZXJhZ2VDcHVVc2FnZSA+IHRoaXMuY29uZmlnLnRocmVzaG9sZHMuY3B1VXNhZ2UpIHtcbiAgICAgIGFsZXJ0cy5wdXNoKGBIaWdoIGF2ZXJhZ2UgQ1BVIHVzYWdlOiAkeyhzeXN0ZW0uYXZlcmFnZUNwdVVzYWdlICogMTAwKS50b0ZpeGVkKDEpfSVgKTtcbiAgICAgIHJlY29tbWVuZGF0aW9ucy5wdXNoKCdPcHRpbWl6ZSBDUFUtaW50ZW5zaXZlIG9wZXJhdGlvbnMgb3IgaW5jcmVhc2UgQ1BVIHJlc291cmNlcycpO1xuICAgIH1cblxuICAgIC8vIExhbWJkYS1zcGVjaWZpYyBhbGVydHMgYW5kIHJlY29tbWVuZGF0aW9uc1xuICAgIGZvciAoY29uc3QgW2Z1bmN0aW9uTmFtZSwgc3RhdHNdIG9mIE9iamVjdC5lbnRyaWVzKGxhbWJkYUZ1bmN0aW9ucykpIHtcbiAgICAgIGlmIChzdGF0cy5jb2xkU3RhcnRSYXRlID4gMC4zKSB7IC8vIDMwJSBjb2xkIHN0YXJ0IHJhdGVcbiAgICAgICAgYWxlcnRzLnB1c2goYEhpZ2ggY29sZCBzdGFydCByYXRlIGZvciAke2Z1bmN0aW9uTmFtZX06ICR7KHN0YXRzLmNvbGRTdGFydFJhdGUgKiAxMDApLnRvRml4ZWQoMSl9JWApO1xuICAgICAgICByZWNvbW1lbmRhdGlvbnMucHVzaChgQ29uc2lkZXIgaW1wbGVtZW50aW5nIExhbWJkYSB3YXJtaW5nIGZvciAke2Z1bmN0aW9uTmFtZX1gKTtcbiAgICAgIH1cblxuICAgICAgaWYgKHN0YXRzLmF2ZXJhZ2VEdXJhdGlvbiA+IDEwMDAwKSB7IC8vIDEwIHNlY29uZHNcbiAgICAgICAgYWxlcnRzLnB1c2goYExvbmcgYXZlcmFnZSBkdXJhdGlvbiBmb3IgJHtmdW5jdGlvbk5hbWV9OiAke3N0YXRzLmF2ZXJhZ2VEdXJhdGlvbi50b0ZpeGVkKDApfW1zYCk7XG4gICAgICAgIHJlY29tbWVuZGF0aW9ucy5wdXNoKGBPcHRpbWl6ZSBwZXJmb3JtYW5jZSBmb3IgJHtmdW5jdGlvbk5hbWV9YCk7XG4gICAgICB9XG5cbiAgICAgIGlmIChzdGF0cy5hdmVyYWdlTWVtb3J5VXNhZ2UgPiAwLjgpIHsgLy8gODAlIG1lbW9yeSB1c2FnZVxuICAgICAgICBhbGVydHMucHVzaChgSGlnaCBtZW1vcnkgdXNhZ2UgZm9yICR7ZnVuY3Rpb25OYW1lfTogJHsoc3RhdHMuYXZlcmFnZU1lbW9yeVVzYWdlICogMTAwKS50b0ZpeGVkKDEpfSVgKTtcbiAgICAgICAgcmVjb21tZW5kYXRpb25zLnB1c2goYENvbnNpZGVyIGluY3JlYXNpbmcgbWVtb3J5IGFsbG9jYXRpb24gZm9yICR7ZnVuY3Rpb25OYW1lfWApO1xuICAgICAgfVxuICAgIH1cblxuICAgIC8vIERhdGFiYXNlLXNwZWNpZmljIGFsZXJ0cyBhbmQgcmVjb21tZW5kYXRpb25zXG4gICAgZm9yIChjb25zdCBbdGFibGVOYW1lLCBzdGF0c10gb2YgT2JqZWN0LmVudHJpZXMoZGF0YWJhc2UpKSB7XG4gICAgICBpZiAoc3RhdHMuYXZlcmFnZUxhdGVuY3kgPiA1MDApIHsgLy8gNTAwbXNcbiAgICAgICAgYWxlcnRzLnB1c2goYEhpZ2ggYXZlcmFnZSBsYXRlbmN5IGZvciAke3RhYmxlTmFtZX06ICR7c3RhdHMuYXZlcmFnZUxhdGVuY3kudG9GaXhlZCgwKX1tc2ApO1xuICAgICAgICByZWNvbW1lbmRhdGlvbnMucHVzaChgT3B0aW1pemUgcXVlcmllcyBmb3IgJHt0YWJsZU5hbWV9IG9yIGFkZCBhcHByb3ByaWF0ZSBpbmRleGVzYCk7XG4gICAgICB9XG5cbiAgICAgIGlmIChzdGF0cy5lcnJvclJhdGUgPiAwLjA1KSB7IC8vIDUlIGVycm9yIHJhdGVcbiAgICAgICAgYWxlcnRzLnB1c2goYEhpZ2ggZXJyb3IgcmF0ZSBmb3IgJHt0YWJsZU5hbWV9OiAkeyhzdGF0cy5lcnJvclJhdGUgKiAxMDApLnRvRml4ZWQoMSl9JWApO1xuICAgICAgICByZWNvbW1lbmRhdGlvbnMucHVzaChgSW52ZXN0aWdhdGUgZGF0YWJhc2UgZXJyb3JzIGZvciAke3RhYmxlTmFtZX1gKTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICByZXR1cm4ge1xuICAgICAgcGVyaW9kOiB7IHN0YXJ0OiBzdGFydFRpbWUsIGVuZDogZW5kVGltZSB9LFxuICAgICAgc3VtbWFyeToge1xuICAgICAgICB0b3RhbFJlcXVlc3RzLFxuICAgICAgICBzdWNjZXNzZnVsUmVxdWVzdHMsXG4gICAgICAgIGZhaWxlZFJlcXVlc3RzLFxuICAgICAgICBhdmVyYWdlUmVzcG9uc2VUaW1lLFxuICAgICAgICBwOTVSZXNwb25zZVRpbWUsXG4gICAgICAgIHA5OVJlc3BvbnNlVGltZSxcbiAgICAgICAgZXJyb3JSYXRlXG4gICAgICB9LFxuICAgICAgZW5kcG9pbnRzLFxuICAgICAgbGFtYmRhRnVuY3Rpb25zLFxuICAgICAgZGF0YWJhc2UsXG4gICAgICBzeXN0ZW0sXG4gICAgICBhbGVydHMsXG4gICAgICByZWNvbW1lbmRhdGlvbnNcbiAgICB9O1xuICB9XG5cbiAgLyoqXG4gICAqIFNhdmUgbWV0cmljcyB0byBkaXNrXG4gICAqL1xuICBwcml2YXRlIGFzeW5jIHNhdmVNZXRyaWNzKCk6IFByb21pc2U8dm9pZD4ge1xuICAgIHRyeSB7XG4gICAgICBjb25zdCB0aW1lc3RhbXAgPSBuZXcgRGF0ZSgpLnRvSVNPU3RyaW5nKCkucmVwbGFjZSgvWzouXS9nLCAnLScpO1xuICAgICAgY29uc3QgbWV0cmljc0ZpbGUgPSBwYXRoLmpvaW4odGhpcy5tZXRyaWNzRGlyLCBgcGVyZm9ybWFuY2UtJHt0aW1lc3RhbXB9Lmpzb25gKTtcbiAgICAgIFxuICAgICAgY29uc3QgZGF0YSA9IHtcbiAgICAgICAgdGltZXN0YW1wOiBuZXcgRGF0ZSgpLFxuICAgICAgICBtZXRyaWNzOiB0aGlzLm1ldHJpY3Muc2xpY2UoLTEwMDApLCAvLyBTYXZlIGxhc3QgMTAwMCBtZXRyaWNzXG4gICAgICAgIHN5c3RlbU1ldHJpY3M6IHRoaXMuc3lzdGVtTWV0cmljcy5zbGljZSgtMTAwMCksXG4gICAgICAgIGxhbWJkYU1ldHJpY3M6IHRoaXMubGFtYmRhTWV0cmljcy5zbGljZSgtMTAwMCksXG4gICAgICAgIGRhdGFiYXNlTWV0cmljczogdGhpcy5kYXRhYmFzZU1ldHJpY3Muc2xpY2UoLTEwMDApXG4gICAgICB9O1xuXG4gICAgICBmcy53cml0ZUZpbGVTeW5jKG1ldHJpY3NGaWxlLCBKU09OLnN0cmluZ2lmeShkYXRhLCBudWxsLCAyKSk7XG5cbiAgICAgIC8vIENsZWFuIG9sZCBmaWxlc1xuICAgICAgdGhpcy5jbGVhbk9sZEZpbGVzKCk7XG5cbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgbG9nZ2VyLmVycm9yKCdGYWlsZWQgdG8gc2F2ZSBwZXJmb3JtYW5jZSBtZXRyaWNzJywge30sIGVycm9yIGFzIEVycm9yKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogQ2xlYW4gb2xkIG1ldHJpY3MgZnJvbSBtZW1vcnlcbiAgICovXG4gIHByaXZhdGUgY2xlYW5PbGRNZXRyaWNzKCk6IHZvaWQge1xuICAgIGNvbnN0IGN1dG9mZlRpbWUgPSBuZXcgRGF0ZSgpO1xuICAgIGN1dG9mZlRpbWUuc2V0SG91cnMoY3V0b2ZmVGltZS5nZXRIb3VycygpIC0gMjQpOyAvLyBLZWVwIGxhc3QgMjQgaG91cnNcblxuICAgIHRoaXMubWV0cmljcyA9IHRoaXMubWV0cmljcy5maWx0ZXIobSA9PiBtLnRpbWVzdGFtcCA+IGN1dG9mZlRpbWUpO1xuICAgIHRoaXMubGFtYmRhTWV0cmljcyA9IHRoaXMubGFtYmRhTWV0cmljcy5maWx0ZXIobSA9PiBtLnRpbWVzdGFtcCA+IGN1dG9mZlRpbWUpO1xuICAgIHRoaXMuZGF0YWJhc2VNZXRyaWNzID0gdGhpcy5kYXRhYmFzZU1ldHJpY3MuZmlsdGVyKG0gPT4gbS50aW1lc3RhbXAgPiBjdXRvZmZUaW1lKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDbGVhbiBvbGQgbWV0cmljIGZpbGVzXG4gICAqL1xuICBwcml2YXRlIGNsZWFuT2xkRmlsZXMoKTogdm9pZCB7XG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IGZpbGVzID0gZnMucmVhZGRpclN5bmModGhpcy5tZXRyaWNzRGlyKTtcbiAgICAgIGNvbnN0IGN1dG9mZlRpbWUgPSBEYXRlLm5vdygpIC0gKHRoaXMuY29uZmlnLnJldGVudGlvbkRheXMgKiAyNCAqIDYwICogNjAgKiAxMDAwKTtcblxuICAgICAgZm9yIChjb25zdCBmaWxlIG9mIGZpbGVzKSB7XG4gICAgICAgIGlmIChmaWxlLnN0YXJ0c1dpdGgoJ3BlcmZvcm1hbmNlLScpICYmIGZpbGUuZW5kc1dpdGgoJy5qc29uJykpIHtcbiAgICAgICAgICBjb25zdCBmaWxlUGF0aCA9IHBhdGguam9pbih0aGlzLm1ldHJpY3NEaXIsIGZpbGUpO1xuICAgICAgICAgIGNvbnN0IHN0YXRzID0gZnMuc3RhdFN5bmMoZmlsZVBhdGgpO1xuICAgICAgICAgIFxuICAgICAgICAgIGlmIChzdGF0cy5tdGltZS5nZXRUaW1lKCkgPCBjdXRvZmZUaW1lKSB7XG4gICAgICAgICAgICBmcy51bmxpbmtTeW5jKGZpbGVQYXRoKTtcbiAgICAgICAgICB9XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgbG9nZ2VyLmVycm9yKCdGYWlsZWQgdG8gY2xlYW4gb2xkIG1ldHJpYyBmaWxlcycsIHt9LCBlcnJvciBhcyBFcnJvcik7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEVuc3VyZSByZXF1aXJlZCBkaXJlY3RvcmllcyBleGlzdFxuICAgKi9cbiAgcHJpdmF0ZSBlbnN1cmVEaXJlY3RvcmllcygpOiB2b2lkIHtcbiAgICBpZiAoIWZzLmV4aXN0c1N5bmModGhpcy5tZXRyaWNzRGlyKSkge1xuICAgICAgZnMubWtkaXJTeW5jKHRoaXMubWV0cmljc0RpciwgeyByZWN1cnNpdmU6IHRydWUgfSk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEdyb3VwIGFycmF5IGJ5IHByb3BlcnR5XG4gICAqL1xuICBwcml2YXRlIGdyb3VwQnk8VD4oYXJyYXk6IFRbXSwga2V5OiBrZXlvZiBUKTogUmVjb3JkPHN0cmluZywgVFtdPiB7XG4gICAgcmV0dXJuIGFycmF5LnJlZHVjZSgoZ3JvdXBzLCBpdGVtKSA9PiB7XG4gICAgICBjb25zdCBncm91cCA9IFN0cmluZyhpdGVtW2tleV0pO1xuICAgICAgZ3JvdXBzW2dyb3VwXSA9IGdyb3Vwc1tncm91cF0gfHwgW107XG4gICAgICBncm91cHNbZ3JvdXBdLnB1c2goaXRlbSk7XG4gICAgICByZXR1cm4gZ3JvdXBzO1xuICAgIH0sIHt9IGFzIFJlY29yZDxzdHJpbmcsIFRbXT4pO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldCBjdXJyZW50IHN0YXRpc3RpY3NcbiAgICovXG4gIGdldFN0YXRzKCk6IGFueSB7XG4gICAgcmV0dXJuIHtcbiAgICAgIGlzUnVubmluZzogdGhpcy5pc1J1bm5pbmcsXG4gICAgICBtZXRyaWNzQ291bnQ6IHRoaXMubWV0cmljcy5sZW5ndGgsXG4gICAgICBzeXN0ZW1NZXRyaWNzQ291bnQ6IHRoaXMuc3lzdGVtTWV0cmljcy5sZW5ndGgsXG4gICAgICBsYW1iZGFNZXRyaWNzQ291bnQ6IHRoaXMubGFtYmRhTWV0cmljcy5sZW5ndGgsXG4gICAgICBkYXRhYmFzZU1ldHJpY3NDb3VudDogdGhpcy5kYXRhYmFzZU1ldHJpY3MubGVuZ3RoLFxuICAgICAgZW5hYmxlZEVuZHBvaW50czogdGhpcy5jb25maWcuZW5kcG9pbnRzLmZpbHRlcihlID0+IGUuZW5hYmxlZCkubGVuZ3RoLFxuICAgICAgdG90YWxFbmRwb2ludHM6IHRoaXMuY29uZmlnLmVuZHBvaW50cy5sZW5ndGgsXG4gICAgICBsYXN0TWV0cmljVGltZTogdGhpcy5tZXRyaWNzLmxlbmd0aCA+IDAgPyB0aGlzLm1ldHJpY3NbdGhpcy5tZXRyaWNzLmxlbmd0aCAtIDFdLnRpbWVzdGFtcCA6IG51bGwsXG4gICAgICBsYXN0TGFtYmRhTWV0cmljVGltZTogdGhpcy5sYW1iZGFNZXRyaWNzLmxlbmd0aCA+IDAgPyB0aGlzLmxhbWJkYU1ldHJpY3NbdGhpcy5sYW1iZGFNZXRyaWNzLmxlbmd0aCAtIDFdLnRpbWVzdGFtcCA6IG51bGwsXG4gICAgICBsYXN0RGF0YWJhc2VNZXRyaWNUaW1lOiB0aGlzLmRhdGFiYXNlTWV0cmljcy5sZW5ndGggPiAwID8gdGhpcy5kYXRhYmFzZU1ldHJpY3NbdGhpcy5kYXRhYmFzZU1ldHJpY3MubGVuZ3RoIC0gMV0udGltZXN0YW1wIDogbnVsbFxuICAgIH07XG4gIH1cblxuICAvKipcbiAgICogQWRkIGVuZHBvaW50IGZvciBtb25pdG9yaW5nXG4gICAqL1xuICBhZGRFbmRwb2ludChlbmRwb2ludDogUGVyZm9ybWFuY2VFbmRwb2ludCk6IHZvaWQge1xuICAgIHRoaXMuY29uZmlnLmVuZHBvaW50cy5wdXNoKGVuZHBvaW50KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZW1vdmUgZW5kcG9pbnQgZnJvbSBtb25pdG9yaW5nXG4gICAqL1xuICByZW1vdmVFbmRwb2ludChlbmRwb2ludE5hbWU6IHN0cmluZyk6IHZvaWQge1xuICAgIGNvbnN0IGluZGV4ID0gdGhpcy5jb25maWcuZW5kcG9pbnRzLmZpbmRJbmRleChlID0+IGUubmFtZSA9PT0gZW5kcG9pbnROYW1lKTtcbiAgICBpZiAoaW5kZXggPj0gMCkge1xuICAgICAgdGhpcy5jb25maWcuZW5kcG9pbnRzLnNwbGljZShpbmRleCwgMSk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFVwZGF0ZSBjb25maWd1cmF0aW9uXG4gICAqL1xuICB1cGRhdGVDb25maWcobmV3Q29uZmlnOiBQYXJ0aWFsPFBlcmZvcm1hbmNlQ29uZmlnPik6IHZvaWQge1xuICAgIHRoaXMuY29uZmlnID0geyAuLi50aGlzLmNvbmZpZywgLi4ubmV3Q29uZmlnIH07XG4gIH1cbn1cblxuLy8gQ0xJIGludGVyZmFjZVxuYXN5bmMgZnVuY3Rpb24gbWFpbigpOiBQcm9taXNlPHZvaWQ+IHtcbiAgY29uc3QgYXJncyA9IHByb2Nlc3MuYXJndi5zbGljZSgyKTtcbiAgXG4gIGlmIChhcmdzLmluY2x1ZGVzKCctLWhlbHAnKSB8fCBhcmdzLmluY2x1ZGVzKCctaCcpKSB7XG4gICAgZGlzcGxheUhlbHAoKTtcbiAgICByZXR1cm47XG4gIH1cbiAgXG4gIGNvbnN0IG1vbml0b3IgPSBuZXcgUGVyZm9ybWFuY2VNb25pdG9yKCk7XG4gIGNvbnN0IGFjdGlvbiA9IGFyZ3NbMF0gfHwgJ3N0YXJ0JztcbiAgXG4gIHRyeSB7XG4gICAgc3dpdGNoIChhY3Rpb24pIHtcbiAgICAgIGNhc2UgJ3N0YXJ0JzpcbiAgICAgICAgbW9uaXRvci5zdGFydCgpO1xuICAgICAgICBcbiAgICAgICAgLy8gS2VlcCBydW5uaW5nIHVudGlsIGludGVycnVwdGVkXG4gICAgICAgIHByb2Nlc3Mub24oJ1NJR0lOVCcsICgpID0+IHtcbiAgICAgICAgICBjb25zb2xlLmxvZygnXFxu8J+bkSBTdG9wcGluZyBwZXJmb3JtYW5jZSBtb25pdG9yLi4uJyk7XG4gICAgICAgICAgbW9uaXRvci5zdG9wKCk7XG4gICAgICAgICAgcHJvY2Vzcy5leGl0KDApO1xuICAgICAgICB9KTtcbiAgICAgICAgXG4gICAgICAgIC8vIEtlZXAgcHJvY2VzcyBhbGl2ZVxuICAgICAgICBhd2FpdCBuZXcgUHJvbWlzZSgoKSA9PiB7fSk7XG4gICAgICAgIGJyZWFrO1xuICAgICAgICBcbiAgICAgIGNhc2UgJ3JlcG9ydCc6XG4gICAgICAgIGNvbnN0IGhvdXJzID0gYXJnc1sxXSA/IHBhcnNlSW50KGFyZ3NbMV0pIDogMjQ7XG4gICAgICAgIGNvbnN0IHJlcG9ydCA9IG1vbml0b3IuZ2VuZXJhdGVSZXBvcnQoaG91cnMpO1xuICAgICAgICBjb25zb2xlLmxvZyhKU09OLnN0cmluZ2lmeShyZXBvcnQsIG51bGwsIDIpKTtcbiAgICAgICAgYnJlYWs7XG4gICAgICAgIFxuICAgICAgY2FzZSAnc3RhdHMnOlxuICAgICAgICBjb25zdCBzdGF0cyA9IG1vbml0b3IuZ2V0U3RhdHMoKTtcbiAgICAgICAgY29uc29sZS5sb2coSlNPTi5zdHJpbmdpZnkoc3RhdHMsIG51bGwsIDIpKTtcbiAgICAgICAgYnJlYWs7XG4gICAgICAgIFxuICAgICAgZGVmYXVsdDpcbiAgICAgICAgY29uc29sZS5lcnJvcihgVW5rbm93biBhY3Rpb246ICR7YWN0aW9ufWApO1xuICAgICAgICBkaXNwbGF5SGVscCgpO1xuICAgICAgICBwcm9jZXNzLmV4aXQoMSk7XG4gICAgfVxuICAgIFxuICB9IGNhdGNoIChlcnJvcjogYW55KSB7XG4gICAgY29uc29sZS5lcnJvcihg4p2MIEVycm9yOiAke2Vycm9yLm1lc3NhZ2V9YCk7XG4gICAgcHJvY2Vzcy5leGl0KDEpO1xuICB9XG59XG5cbmZ1bmN0aW9uIGRpc3BsYXlIZWxwKCk6IHZvaWQge1xuICBjb25zb2xlLmxvZyhgXG7wn5OIIFBlcmZvcm1hbmNlIE1vbml0b3JpbmcgU2VydmljZVxuXG5Vc2FnZTogbnBtIHJ1biBkZXY6cGVyZm9ybWFuY2UgW2FjdGlvbl0gW29wdGlvbnNdXG5cbkFjdGlvbnM6XG4gIHN0YXJ0ICAgICAgICAgICAgICAgICAgICAgIFN0YXJ0IHBlcmZvcm1hbmNlIG1vbml0b3JpbmcgKGRlZmF1bHQpXG4gIHJlcG9ydCBbaG91cnNdICAgICAgICAgICAgIEdlbmVyYXRlIHBlcmZvcm1hbmNlIHJlcG9ydCBmb3IgbGFzdCBOIGhvdXJzIChkZWZhdWx0OiAyNClcbiAgc3RhdHMgICAgICAgICAgICAgICAgICAgICAgU2hvdyBjdXJyZW50IG1vbml0b3Jpbmcgc3RhdGlzdGljc1xuXG5PcHRpb25zOlxuICAtLWhlbHAsIC1oICAgICAgICAgICAgICAgICBTaG93IHRoaXMgaGVscCBtZXNzYWdlXG5cbkV4YW1wbGVzOlxuICBucG0gcnVuIGRldjpwZXJmb3JtYW5jZSAgICAgICAgICAgICAgICAgICAgIyBTdGFydCBtb25pdG9yaW5nXG4gIG5wbSBydW4gZGV2OnBlcmZvcm1hbmNlIHJlcG9ydCAgICAgICAgICAgICAjIEdlbmVyYXRlIDI0LWhvdXIgcmVwb3J0XG4gIG5wbSBydW4gZGV2OnBlcmZvcm1hbmNlIHJlcG9ydCAxMiAgICAgICAgICAjIEdlbmVyYXRlIDEyLWhvdXIgcmVwb3J0XG4gIG5wbSBydW4gZGV2OnBlcmZvcm1hbmNlIHN0YXRzICAgICAgICAgICAgICAjIFNob3cgY3VycmVudCBzdGF0c1xuXG5UaGUgcGVyZm9ybWFuY2UgbW9uaXRvciB0cmFja3M6XG4gIOKAoiBBUEkgZW5kcG9pbnQgcmVzcG9uc2UgdGltZXNcbiAg4oCiIFN5c3RlbSByZXNvdXJjZSB1c2FnZSAoQ1BVLCBtZW1vcnksIGRpc2spXG4gIOKAoiBFcnJvciByYXRlcyBhbmQgc3RhdHVzIGNvZGVzXG4gIOKAoiBOZXR3b3JrIG1ldHJpY3NcbiAg4oCiIFBlcmZvcm1hbmNlIGFsZXJ0cyBhbmQgcmVjb21tZW5kYXRpb25zXG5cbkVudmlyb25tZW50IFZhcmlhYmxlczpcbiAgUEVSRk9STUFOQ0VfSU5URVJWQUwgICAgICAgTW9uaXRvcmluZyBpbnRlcnZhbCBpbiBtaWxsaXNlY29uZHNcbiAgUEVSRk9STUFOQ0VfUkVURU5USU9OICAgICAgIERhdGEgcmV0ZW50aW9uIGluIGRheXNcbiAgUEVSRk9STUFOQ0VfVEhSRVNIT0xEUyAgICAgIEpTT04gc3RyaW5nIHdpdGggY3VzdG9tIHRocmVzaG9sZHNcbmApO1xufVxuXG5pZiAocmVxdWlyZS5tYWluID09PSBtb2R1bGUpIHtcbiAgbWFpbigpLmNhdGNoKChlcnJvcikgPT4ge1xuICAgIGNvbnNvbGUuZXJyb3IoJ+KdjCBGYXRhbCBlcnJvcjonLCBlcnJvci5tZXNzYWdlKTtcbiAgICBwcm9jZXNzLmV4aXQoMSk7XG4gIH0pO1xufVxuXG5leHBvcnQgeyBQZXJmb3JtYW5jZU1vbml0b3IsIFBlcmZvcm1hbmNlQ29uZmlnLCBQZXJmb3JtYW5jZU1ldHJpYywgU3lzdGVtTWV0cmljcywgUGVyZm9ybWFuY2VSZXBvcnQgfTsiXX0=