"use strict";
/**
 * Performance Metrics Service
 * Collects and provides performance metrics for local development
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.PerformanceMetricsService = void 0;
const events_1 = require("events");
class PerformanceMetricsService extends events_1.EventEmitter {
    constructor() {
        super();
        this.apiMetrics = [];
        this.lambdaMetrics = [];
        this.databaseMetrics = [];
        this.systemMetrics = [];
        this.maxMetricsAge = 24 * 60 * 60 * 1000; // 24 hours
        this.maxMetricsCount = 10000;
        this.startCleanupInterval();
        this.startSystemMetricsCollection();
    }
    // API Metrics
    recordAPIMetric(metric) {
        const apiMetric = {
            ...metric,
            timestamp: new Date()
        };
        this.apiMetrics.push(apiMetric);
        this.trimMetrics('api');
        this.emit('apiMetric', apiMetric);
        // Emit alerts for slow requests
        if (metric.responseTime > 5000) {
            this.emit('slowRequest', apiMetric);
        }
        // Emit alerts for errors
        if (metric.statusCode >= 400) {
            this.emit('apiError', apiMetric);
        }
    }
    // Lambda Metrics
    recordLambdaMetric(metric) {
        const lambdaMetric = {
            ...metric,
            timestamp: new Date()
        };
        this.lambdaMetrics.push(lambdaMetric);
        this.trimMetrics('lambda');
        this.emit('lambdaMetric', lambdaMetric);
        // Emit alerts for long-running functions
        if (metric.duration > 10000) {
            this.emit('longRunningFunction', lambdaMetric);
        }
        // Emit alerts for high memory usage
        const memoryUtilization = (metric.memoryUsed / metric.memoryLimit) * 100;
        if (memoryUtilization > 80) {
            this.emit('highMemoryUsage', lambdaMetric);
        }
    }
    // Database Metrics
    recordDatabaseMetric(metric) {
        const dbMetric = {
            ...metric,
            timestamp: new Date()
        };
        this.databaseMetrics.push(dbMetric);
        this.trimMetrics('database');
        this.emit('databaseMetric', dbMetric);
        // Emit alerts for slow queries
        if (metric.duration > 1000) {
            this.emit('slowQuery', dbMetric);
        }
    }
    // System Metrics
    recordSystemMetric(metric) {
        const systemMetric = {
            ...metric,
            timestamp: new Date()
        };
        this.systemMetrics.push(systemMetric);
        this.trimMetrics('system');
        this.emit('systemMetric', systemMetric);
        // Emit alerts for high resource usage
        if (metric.cpuUsage > 80) {
            this.emit('highCpuUsage', systemMetric);
        }
        if (metric.memoryUsage > 80) {
            this.emit('highMemoryUsage', systemMetric);
        }
    }
    // Get performance summary
    getPerformanceSummary(timeRange = 60 * 60 * 1000) {
        const cutoffTime = new Date(Date.now() - timeRange);
        const recentApiMetrics = this.apiMetrics.filter(m => m.timestamp > cutoffTime);
        const recentLambdaMetrics = this.lambdaMetrics.filter(m => m.timestamp > cutoffTime);
        const recentDatabaseMetrics = this.databaseMetrics.filter(m => m.timestamp > cutoffTime);
        const recentSystemMetrics = this.systemMetrics.filter(m => m.timestamp > cutoffTime);
        return {
            apiMetrics: this.calculateAPIMetricsSummary(recentApiMetrics),
            lambdaMetrics: this.calculateLambdaMetricsSummary(recentLambdaMetrics),
            databaseMetrics: this.calculateDatabaseMetricsSummary(recentDatabaseMetrics),
            systemMetrics: this.calculateSystemMetricsSummary(recentSystemMetrics)
        };
    }
    calculateAPIMetricsSummary(metrics) {
        if (metrics.length === 0) {
            return {
                totalRequests: 0,
                averageResponseTime: 0,
                errorRate: 0,
                requestsPerMinute: 0,
                slowestEndpoints: []
            };
        }
        const totalRequests = metrics.length;
        const averageResponseTime = metrics.reduce((sum, m) => sum + m.responseTime, 0) / totalRequests;
        const errorCount = metrics.filter(m => m.statusCode >= 400).length;
        const errorRate = (errorCount / totalRequests) * 100;
        // Calculate requests per minute
        const timeSpan = Math.max(1, (Date.now() - metrics[0].timestamp.getTime()) / (60 * 1000));
        const requestsPerMinute = totalRequests / timeSpan;
        // Calculate slowest endpoints
        const endpointStats = new Map();
        metrics.forEach(metric => {
            const key = `${metric.method} ${metric.endpoint}`;
            const existing = endpointStats.get(key) || { totalTime: 0, count: 0 };
            endpointStats.set(key, {
                totalTime: existing.totalTime + metric.responseTime,
                count: existing.count + 1
            });
        });
        const slowestEndpoints = Array.from(endpointStats.entries())
            .map(([endpoint, stats]) => ({
            endpoint,
            averageTime: stats.totalTime / stats.count,
            requestCount: stats.count
        }))
            .sort((a, b) => b.averageTime - a.averageTime)
            .slice(0, 5);
        return {
            totalRequests,
            averageResponseTime,
            errorRate,
            requestsPerMinute,
            slowestEndpoints
        };
    }
    calculateLambdaMetricsSummary(metrics) {
        if (metrics.length === 0) {
            return {
                totalInvocations: 0,
                averageDuration: 0,
                coldStartRate: 0,
                memoryUtilization: 0,
                errorRate: 0
            };
        }
        const totalInvocations = metrics.length;
        const averageDuration = metrics.reduce((sum, m) => sum + m.duration, 0) / totalInvocations;
        const coldStarts = metrics.filter(m => m.coldStart).length;
        const coldStartRate = (coldStarts / totalInvocations) * 100;
        const averageMemoryUtilization = metrics.reduce((sum, m) => {
            return sum + (m.memoryUsed / m.memoryLimit) * 100;
        }, 0) / totalInvocations;
        const errors = metrics.filter(m => m.errorMessage).length;
        const errorRate = (errors / totalInvocations) * 100;
        return {
            totalInvocations,
            averageDuration,
            coldStartRate,
            memoryUtilization: averageMemoryUtilization,
            errorRate
        };
    }
    calculateDatabaseMetricsSummary(metrics) {
        if (metrics.length === 0) {
            return {
                totalOperations: 0,
                averageLatency: 0,
                readWriteRatio: 0,
                errorRate: 0
            };
        }
        const totalOperations = metrics.length;
        const averageLatency = metrics.reduce((sum, m) => sum + m.duration, 0) / totalOperations;
        const readOperations = metrics.filter(m => m.operation.toLowerCase().includes('get') ||
            m.operation.toLowerCase().includes('scan') ||
            m.operation.toLowerCase().includes('query')).length;
        const writeOperations = totalOperations - readOperations;
        const readWriteRatio = writeOperations > 0 ? readOperations / writeOperations : readOperations;
        const errors = metrics.filter(m => m.errorMessage).length;
        const errorRate = (errors / totalOperations) * 100;
        return {
            totalOperations,
            averageLatency,
            readWriteRatio,
            errorRate
        };
    }
    calculateSystemMetricsSummary(metrics) {
        if (metrics.length === 0) {
            return {
                averageCpuUsage: 0,
                averageMemoryUsage: 0,
                peakMemoryUsage: 0,
                diskUsage: 0
            };
        }
        const averageCpuUsage = metrics.reduce((sum, m) => sum + m.cpuUsage, 0) / metrics.length;
        const averageMemoryUsage = metrics.reduce((sum, m) => sum + m.memoryUsage, 0) / metrics.length;
        const peakMemoryUsage = Math.max(...metrics.map(m => m.memoryUsage));
        const diskUsage = metrics[metrics.length - 1].diskUsage; // Latest disk usage
        return {
            averageCpuUsage,
            averageMemoryUsage,
            peakMemoryUsage,
            diskUsage
        };
    }
    // Get metrics for specific time ranges
    getAPIMetrics(timeRange = 60 * 60 * 1000) {
        const cutoffTime = new Date(Date.now() - timeRange);
        return this.apiMetrics.filter(m => m.timestamp > cutoffTime);
    }
    getLambdaMetrics(timeRange = 60 * 60 * 1000) {
        const cutoffTime = new Date(Date.now() - timeRange);
        return this.lambdaMetrics.filter(m => m.timestamp > cutoffTime);
    }
    getDatabaseMetrics(timeRange = 60 * 60 * 1000) {
        const cutoffTime = new Date(Date.now() - timeRange);
        return this.databaseMetrics.filter(m => m.timestamp > cutoffTime);
    }
    getSystemMetrics(timeRange = 60 * 60 * 1000) {
        const cutoffTime = new Date(Date.now() - timeRange);
        return this.systemMetrics.filter(m => m.timestamp > cutoffTime);
    }
    // Get metrics for specific functions or endpoints
    getMetricsForFunction(functionName, timeRange = 60 * 60 * 1000) {
        const cutoffTime = new Date(Date.now() - timeRange);
        return {
            api: this.apiMetrics.filter(m => m.functionName === functionName && m.timestamp > cutoffTime),
            lambda: this.lambdaMetrics.filter(m => m.functionName === functionName && m.timestamp > cutoffTime)
        };
    }
    getMetricsForEndpoint(endpoint, method, timeRange = 60 * 60 * 1000) {
        const cutoffTime = new Date(Date.now() - timeRange);
        return this.apiMetrics.filter(m => m.endpoint === endpoint &&
            (!method || m.method === method) &&
            m.timestamp > cutoffTime);
    }
    // Export metrics
    exportMetrics(format = 'json', timeRange = 60 * 60 * 1000) {
        const summary = this.getPerformanceSummary(timeRange);
        if (format === 'json') {
            return JSON.stringify({
                summary,
                rawMetrics: {
                    api: this.getAPIMetrics(timeRange),
                    lambda: this.getLambdaMetrics(timeRange),
                    database: this.getDatabaseMetrics(timeRange),
                    system: this.getSystemMetrics(timeRange)
                }
            }, null, 2);
        }
        // CSV format - simplified summary
        const csvData = [
            'Metric,Value',
            `Total API Requests,${summary.apiMetrics.totalRequests}`,
            `Average Response Time,${summary.apiMetrics.averageResponseTime.toFixed(2)}ms`,
            `API Error Rate,${summary.apiMetrics.errorRate.toFixed(2)}%`,
            `Total Lambda Invocations,${summary.lambdaMetrics.totalInvocations}`,
            `Average Lambda Duration,${summary.lambdaMetrics.averageDuration.toFixed(2)}ms`,
            `Cold Start Rate,${summary.lambdaMetrics.coldStartRate.toFixed(2)}%`,
            `Average CPU Usage,${summary.systemMetrics.averageCpuUsage.toFixed(2)}%`,
            `Average Memory Usage,${summary.systemMetrics.averageMemoryUsage.toFixed(2)}%`
        ];
        return csvData.join('\n');
    }
    // Clear metrics
    clearMetrics() {
        this.apiMetrics = [];
        this.lambdaMetrics = [];
        this.databaseMetrics = [];
        this.systemMetrics = [];
        this.emit('metricsCleared');
    }
    // Private helper methods
    trimMetrics(type) {
        let metrics;
        switch (type) {
            case 'api':
                metrics = this.apiMetrics;
                break;
            case 'lambda':
                metrics = this.lambdaMetrics;
                break;
            case 'database':
                metrics = this.databaseMetrics;
                break;
            case 'system':
                metrics = this.systemMetrics;
                break;
        }
        if (metrics.length > this.maxMetricsCount) {
            const excess = metrics.length - this.maxMetricsCount;
            metrics.splice(0, excess);
        }
    }
    startCleanupInterval() {
        this.cleanupInterval = setInterval(() => {
            this.cleanupOldMetrics();
        }, 60 * 60 * 1000); // Run every hour
    }
    cleanupOldMetrics() {
        const cutoffTime = new Date(Date.now() - this.maxMetricsAge);
        const originalCounts = {
            api: this.apiMetrics.length,
            lambda: this.lambdaMetrics.length,
            database: this.databaseMetrics.length,
            system: this.systemMetrics.length
        };
        this.apiMetrics = this.apiMetrics.filter(m => m.timestamp > cutoffTime);
        this.lambdaMetrics = this.lambdaMetrics.filter(m => m.timestamp > cutoffTime);
        this.databaseMetrics = this.databaseMetrics.filter(m => m.timestamp > cutoffTime);
        this.systemMetrics = this.systemMetrics.filter(m => m.timestamp > cutoffTime);
        const removedCounts = {
            api: originalCounts.api - this.apiMetrics.length,
            lambda: originalCounts.lambda - this.lambdaMetrics.length,
            database: originalCounts.database - this.databaseMetrics.length,
            system: originalCounts.system - this.systemMetrics.length
        };
        const totalRemoved = Object.values(removedCounts).reduce((sum, count) => sum + count, 0);
        if (totalRemoved > 0) {
            console.log(`Cleaned up ${totalRemoved} old metrics`);
            this.emit('metricsCleanup', removedCounts);
        }
    }
    startSystemMetricsCollection() {
        // Collect system metrics every 30 seconds
        this.systemMetricsInterval = setInterval(() => {
            this.collectSystemMetrics();
        }, 30 * 1000);
    }
    async collectSystemMetrics() {
        try {
            // In a real implementation, this would collect actual system metrics
            // For now, we'll simulate some metrics
            const cpuUsage = Math.random() * 100;
            const memoryUsage = Math.random() * 100;
            const diskUsage = 45 + Math.random() * 20; // Simulate disk usage between 45-65%
            const networkIn = Math.random() * 1000;
            const networkOut = Math.random() * 1000;
            this.recordSystemMetric({
                cpuUsage,
                memoryUsage,
                diskUsage,
                networkIn,
                networkOut
            });
        }
        catch (error) {
            console.error('Failed to collect system metrics:', error);
        }
    }
    close() {
        if (this.cleanupInterval) {
            clearInterval(this.cleanupInterval);
        }
        if (this.systemMetricsInterval) {
            clearInterval(this.systemMetricsInterval);
        }
        this.emit('closed');
    }
}
exports.PerformanceMetricsService = PerformanceMetricsService;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoicGVyZm9ybWFuY2UtbWV0cmljcy1zZXJ2aWNlLmpzIiwic291cmNlUm9vdCI6IiIsInNvdXJjZXMiOlsicGVyZm9ybWFuY2UtbWV0cmljcy1zZXJ2aWNlLnRzIl0sIm5hbWVzIjpbXSwibWFwcGluZ3MiOiI7QUFBQTs7O0dBR0c7OztBQUVILG1DQUFzQztBQTZFdEMsTUFBYSx5QkFBMEIsU0FBUSxxQkFBWTtJQVd6RDtRQUNFLEtBQUssRUFBRSxDQUFDO1FBWEYsZUFBVSxHQUFpQixFQUFFLENBQUM7UUFDOUIsa0JBQWEsR0FBb0IsRUFBRSxDQUFDO1FBQ3BDLG9CQUFlLEdBQXNCLEVBQUUsQ0FBQztRQUN4QyxrQkFBYSxHQUFvQixFQUFFLENBQUM7UUFFcEMsa0JBQWEsR0FBRyxFQUFFLEdBQUcsRUFBRSxHQUFHLEVBQUUsR0FBRyxJQUFJLENBQUMsQ0FBQyxXQUFXO1FBQ2hELG9CQUFlLEdBQUcsS0FBSyxDQUFDO1FBTTlCLElBQUksQ0FBQyxvQkFBb0IsRUFBRSxDQUFDO1FBQzVCLElBQUksQ0FBQyw0QkFBNEIsRUFBRSxDQUFDO0lBQ3RDLENBQUM7SUFFRCxjQUFjO0lBQ1AsZUFBZSxDQUFDLE1BQXFDO1FBQzFELE1BQU0sU0FBUyxHQUFlO1lBQzVCLEdBQUcsTUFBTTtZQUNULFNBQVMsRUFBRSxJQUFJLElBQUksRUFBRTtTQUN0QixDQUFDO1FBRUYsSUFBSSxDQUFDLFVBQVUsQ0FBQyxJQUFJLENBQUMsU0FBUyxDQUFDLENBQUM7UUFDaEMsSUFBSSxDQUFDLFdBQVcsQ0FBQyxLQUFLLENBQUMsQ0FBQztRQUN4QixJQUFJLENBQUMsSUFBSSxDQUFDLFdBQVcsRUFBRSxTQUFTLENBQUMsQ0FBQztRQUVsQyxnQ0FBZ0M7UUFDaEMsSUFBSSxNQUFNLENBQUMsWUFBWSxHQUFHLElBQUksRUFBRSxDQUFDO1lBQy9CLElBQUksQ0FBQyxJQUFJLENBQUMsYUFBYSxFQUFFLFNBQVMsQ0FBQyxDQUFDO1FBQ3RDLENBQUM7UUFFRCx5QkFBeUI7UUFDekIsSUFBSSxNQUFNLENBQUMsVUFBVSxJQUFJLEdBQUcsRUFBRSxDQUFDO1lBQzdCLElBQUksQ0FBQyxJQUFJLENBQUMsVUFBVSxFQUFFLFNBQVMsQ0FBQyxDQUFDO1FBQ25DLENBQUM7SUFDSCxDQUFDO0lBRUQsaUJBQWlCO0lBQ1Ysa0JBQWtCLENBQUMsTUFBd0M7UUFDaEUsTUFBTSxZQUFZLEdBQWtCO1lBQ2xDLEdBQUcsTUFBTTtZQUNULFNBQVMsRUFBRSxJQUFJLElBQUksRUFBRTtTQUN0QixDQUFDO1FBRUYsSUFBSSxDQUFDLGFBQWEsQ0FBQyxJQUFJLENBQUMsWUFBWSxDQUFDLENBQUM7UUFDdEMsSUFBSSxDQUFDLFdBQVcsQ0FBQyxRQUFRLENBQUMsQ0FBQztRQUMzQixJQUFJLENBQUMsSUFBSSxDQUFDLGNBQWMsRUFBRSxZQUFZLENBQUMsQ0FBQztRQUV4Qyx5Q0FBeUM7UUFDekMsSUFBSSxNQUFNLENBQUMsUUFBUSxHQUFHLEtBQUssRUFBRSxDQUFDO1lBQzVCLElBQUksQ0FBQyxJQUFJLENBQUMscUJBQXFCLEVBQUUsWUFBWSxDQUFDLENBQUM7UUFDakQsQ0FBQztRQUVELG9DQUFvQztRQUNwQyxNQUFNLGlCQUFpQixHQUFHLENBQUMsTUFBTSxDQUFDLFVBQVUsR0FBRyxNQUFNLENBQUMsV0FBVyxDQUFDLEdBQUcsR0FBRyxDQUFDO1FBQ3pFLElBQUksaUJBQWlCLEdBQUcsRUFBRSxFQUFFLENBQUM7WUFDM0IsSUFBSSxDQUFDLElBQUksQ0FBQyxpQkFBaUIsRUFBRSxZQUFZLENBQUMsQ0FBQztRQUM3QyxDQUFDO0lBQ0gsQ0FBQztJQUVELG1CQUFtQjtJQUNaLG9CQUFvQixDQUFDLE1BQTBDO1FBQ3BFLE1BQU0sUUFBUSxHQUFvQjtZQUNoQyxHQUFHLE1BQU07WUFDVCxTQUFTLEVBQUUsSUFBSSxJQUFJLEVBQUU7U0FDdEIsQ0FBQztRQUVGLElBQUksQ0FBQyxlQUFlLENBQUMsSUFBSSxDQUFDLFFBQVEsQ0FBQyxDQUFDO1FBQ3BDLElBQUksQ0FBQyxXQUFXLENBQUMsVUFBVSxDQUFDLENBQUM7UUFDN0IsSUFBSSxDQUFDLElBQUksQ0FBQyxnQkFBZ0IsRUFBRSxRQUFRLENBQUMsQ0FBQztRQUV0QywrQkFBK0I7UUFDL0IsSUFBSSxNQUFNLENBQUMsUUFBUSxHQUFHLElBQUksRUFBRSxDQUFDO1lBQzNCLElBQUksQ0FBQyxJQUFJLENBQUMsV0FBVyxFQUFFLFFBQVEsQ0FBQyxDQUFDO1FBQ25DLENBQUM7SUFDSCxDQUFDO0lBRUQsaUJBQWlCO0lBQ1Ysa0JBQWtCLENBQUMsTUFBd0M7UUFDaEUsTUFBTSxZQUFZLEdBQWtCO1lBQ2xDLEdBQUcsTUFBTTtZQUNULFNBQVMsRUFBRSxJQUFJLElBQUksRUFBRTtTQUN0QixDQUFDO1FBRUYsSUFBSSxDQUFDLGFBQWEsQ0FBQyxJQUFJLENBQUMsWUFBWSxDQUFDLENBQUM7UUFDdEMsSUFBSSxDQUFDLFdBQVcsQ0FBQyxRQUFRLENBQUMsQ0FBQztRQUMzQixJQUFJLENBQUMsSUFBSSxDQUFDLGNBQWMsRUFBRSxZQUFZLENBQUMsQ0FBQztRQUV4QyxzQ0FBc0M7UUFDdEMsSUFBSSxNQUFNLENBQUMsUUFBUSxHQUFHLEVBQUUsRUFBRSxDQUFDO1lBQ3pCLElBQUksQ0FBQyxJQUFJLENBQUMsY0FBYyxFQUFFLFlBQVksQ0FBQyxDQUFDO1FBQzFDLENBQUM7UUFFRCxJQUFJLE1BQU0sQ0FBQyxXQUFXLEdBQUcsRUFBRSxFQUFFLENBQUM7WUFDNUIsSUFBSSxDQUFDLElBQUksQ0FBQyxpQkFBaUIsRUFBRSxZQUFZLENBQUMsQ0FBQztRQUM3QyxDQUFDO0lBQ0gsQ0FBQztJQUVELDBCQUEwQjtJQUNuQixxQkFBcUIsQ0FBQyxZQUFvQixFQUFFLEdBQUcsRUFBRSxHQUFHLElBQUk7UUFDN0QsTUFBTSxVQUFVLEdBQUcsSUFBSSxJQUFJLENBQUMsSUFBSSxDQUFDLEdBQUcsRUFBRSxHQUFHLFNBQVMsQ0FBQyxDQUFDO1FBRXBELE1BQU0sZ0JBQWdCLEdBQUcsSUFBSSxDQUFDLFVBQVUsQ0FBQyxNQUFNLENBQUMsQ0FBQyxDQUFDLEVBQUUsQ0FBQyxDQUFDLENBQUMsU0FBUyxHQUFHLFVBQVUsQ0FBQyxDQUFDO1FBQy9FLE1BQU0sbUJBQW1CLEdBQUcsSUFBSSxDQUFDLGFBQWEsQ0FBQyxNQUFNLENBQUMsQ0FBQyxDQUFDLEVBQUUsQ0FBQyxDQUFDLENBQUMsU0FBUyxHQUFHLFVBQVUsQ0FBQyxDQUFDO1FBQ3JGLE1BQU0scUJBQXFCLEdBQUcsSUFBSSxDQUFDLGVBQWUsQ0FBQyxNQUFNLENBQUMsQ0FBQyxDQUFDLEVBQUUsQ0FBQyxDQUFDLENBQUMsU0FBUyxHQUFHLFVBQVUsQ0FBQyxDQUFDO1FBQ3pGLE1BQU0sbUJBQW1CLEdBQUcsSUFBSSxDQUFDLGFBQWEsQ0FBQyxNQUFNLENBQUMsQ0FBQyxDQUFDLEVBQUUsQ0FBQyxDQUFDLENBQUMsU0FBUyxHQUFHLFVBQVUsQ0FBQyxDQUFDO1FBRXJGLE9BQU87WUFDTCxVQUFVLEVBQUUsSUFBSSxDQUFDLDBCQUEwQixDQUFDLGdCQUFnQixDQUFDO1lBQzdELGFBQWEsRUFBRSxJQUFJLENBQUMsNkJBQTZCLENBQUMsbUJBQW1CLENBQUM7WUFDdEUsZUFBZSxFQUFFLElBQUksQ0FBQywrQkFBK0IsQ0FBQyxxQkFBcUIsQ0FBQztZQUM1RSxhQUFhLEVBQUUsSUFBSSxDQUFDLDZCQUE2QixDQUFDLG1CQUFtQixDQUFDO1NBQ3ZFLENBQUM7SUFDSixDQUFDO0lBRU8sMEJBQTBCLENBQUMsT0FBcUI7UUFDdEQsSUFBSSxPQUFPLENBQUMsTUFBTSxLQUFLLENBQUMsRUFBRSxDQUFDO1lBQ3pCLE9BQU87Z0JBQ0wsYUFBYSxFQUFFLENBQUM7Z0JBQ2hCLG1CQUFtQixFQUFFLENBQUM7Z0JBQ3RCLFNBQVMsRUFBRSxDQUFDO2dCQUNaLGlCQUFpQixFQUFFLENBQUM7Z0JBQ3BCLGdCQUFnQixFQUFFLEVBQUU7YUFDckIsQ0FBQztRQUNKLENBQUM7UUFFRCxNQUFNLGFBQWEsR0FBRyxPQUFPLENBQUMsTUFBTSxDQUFDO1FBQ3JDLE1BQU0sbUJBQW1CLEdBQUcsT0FBTyxDQUFDLE1BQU0sQ0FBQyxDQUFDLEdBQUcsRUFBRSxDQUFDLEVBQUUsRUFBRSxDQUFDLEdBQUcsR0FBRyxDQUFDLENBQUMsWUFBWSxFQUFFLENBQUMsQ0FBQyxHQUFHLGFBQWEsQ0FBQztRQUNoRyxNQUFNLFVBQVUsR0FBRyxPQUFPLENBQUMsTUFBTSxDQUFDLENBQUMsQ0FBQyxFQUFFLENBQUMsQ0FBQyxDQUFDLFVBQVUsSUFBSSxHQUFHLENBQUMsQ0FBQyxNQUFNLENBQUM7UUFDbkUsTUFBTSxTQUFTLEdBQUcsQ0FBQyxVQUFVLEdBQUcsYUFBYSxDQUFDLEdBQUcsR0FBRyxDQUFDO1FBRXJELGdDQUFnQztRQUNoQyxNQUFNLFFBQVEsR0FBRyxJQUFJLENBQUMsR0FBRyxDQUFDLENBQUMsRUFBRSxDQUFDLElBQUksQ0FBQyxHQUFHLEVBQUUsR0FBRyxPQUFPLENBQUMsQ0FBQyxDQUFDLENBQUMsU0FBUyxDQUFDLE9BQU8sRUFBRSxDQUFDLEdBQUcsQ0FBQyxFQUFFLEdBQUcsSUFBSSxDQUFDLENBQUMsQ0FBQztRQUMxRixNQUFNLGlCQUFpQixHQUFHLGFBQWEsR0FBRyxRQUFRLENBQUM7UUFFbkQsOEJBQThCO1FBQzlCLE1BQU0sYUFBYSxHQUFHLElBQUksR0FBRyxFQUFnRCxDQUFDO1FBRTlFLE9BQU8sQ0FBQyxPQUFPLENBQUMsTUFBTSxDQUFDLEVBQUU7WUFDdkIsTUFBTSxHQUFHLEdBQUcsR0FBRyxNQUFNLENBQUMsTUFBTSxJQUFJLE1BQU0sQ0FBQyxRQUFRLEVBQUUsQ0FBQztZQUNsRCxNQUFNLFFBQVEsR0FBRyxhQUFhLENBQUMsR0FBRyxDQUFDLEdBQUcsQ0FBQyxJQUFJLEVBQUUsU0FBUyxFQUFFLENBQUMsRUFBRSxLQUFLLEVBQUUsQ0FBQyxFQUFFLENBQUM7WUFDdEUsYUFBYSxDQUFDLEdBQUcsQ0FBQyxHQUFHLEVBQUU7Z0JBQ3JCLFNBQVMsRUFBRSxRQUFRLENBQUMsU0FBUyxHQUFHLE1BQU0sQ0FBQyxZQUFZO2dCQUNuRCxLQUFLLEVBQUUsUUFBUSxDQUFDLEtBQUssR0FBRyxDQUFDO2FBQzFCLENBQUMsQ0FBQztRQUNMLENBQUMsQ0FBQyxDQUFDO1FBRUgsTUFBTSxnQkFBZ0IsR0FBRyxLQUFLLENBQUMsSUFBSSxDQUFDLGFBQWEsQ0FBQyxPQUFPLEVBQUUsQ0FBQzthQUN6RCxHQUFHLENBQUMsQ0FBQyxDQUFDLFFBQVEsRUFBRSxLQUFLLENBQUMsRUFBRSxFQUFFLENBQUMsQ0FBQztZQUMzQixRQUFRO1lBQ1IsV0FBVyxFQUFFLEtBQUssQ0FBQyxTQUFTLEdBQUcsS0FBSyxDQUFDLEtBQUs7WUFDMUMsWUFBWSxFQUFFLEtBQUssQ0FBQyxLQUFLO1NBQzFCLENBQUMsQ0FBQzthQUNGLElBQUksQ0FBQyxDQUFDLENBQUMsRUFBRSxDQUFDLEVBQUUsRUFBRSxDQUFDLENBQUMsQ0FBQyxXQUFXLEdBQUcsQ0FBQyxDQUFDLFdBQVcsQ0FBQzthQUM3QyxLQUFLLENBQUMsQ0FBQyxFQUFFLENBQUMsQ0FBQyxDQUFDO1FBRWYsT0FBTztZQUNMLGFBQWE7WUFDYixtQkFBbUI7WUFDbkIsU0FBUztZQUNULGlCQUFpQjtZQUNqQixnQkFBZ0I7U0FDakIsQ0FBQztJQUNKLENBQUM7SUFFTyw2QkFBNkIsQ0FBQyxPQUF3QjtRQUM1RCxJQUFJLE9BQU8sQ0FBQyxNQUFNLEtBQUssQ0FBQyxFQUFFLENBQUM7WUFDekIsT0FBTztnQkFDTCxnQkFBZ0IsRUFBRSxDQUFDO2dCQUNuQixlQUFlLEVBQUUsQ0FBQztnQkFDbEIsYUFBYSxFQUFFLENBQUM7Z0JBQ2hCLGlCQUFpQixFQUFFLENBQUM7Z0JBQ3BCLFNBQVMsRUFBRSxDQUFDO2FBQ2IsQ0FBQztRQUNKLENBQUM7UUFFRCxNQUFNLGdCQUFnQixHQUFHLE9BQU8sQ0FBQyxNQUFNLENBQUM7UUFDeEMsTUFBTSxlQUFlLEdBQUcsT0FBTyxDQUFDLE1BQU0sQ0FBQyxDQUFDLEdBQUcsRUFBRSxDQUFDLEVBQUUsRUFBRSxDQUFDLEdBQUcsR0FBRyxDQUFDLENBQUMsUUFBUSxFQUFFLENBQUMsQ0FBQyxHQUFHLGdCQUFnQixDQUFDO1FBQzNGLE1BQU0sVUFBVSxHQUFHLE9BQU8sQ0FBQyxNQUFNLENBQUMsQ0FBQyxDQUFDLEVBQUUsQ0FBQyxDQUFDLENBQUMsU0FBUyxDQUFDLENBQUMsTUFBTSxDQUFDO1FBQzNELE1BQU0sYUFBYSxHQUFHLENBQUMsVUFBVSxHQUFHLGdCQUFnQixDQUFDLEdBQUcsR0FBRyxDQUFDO1FBRTVELE1BQU0sd0JBQXdCLEdBQUcsT0FBTyxDQUFDLE1BQU0sQ0FBQyxDQUFDLEdBQUcsRUFBRSxDQUFDLEVBQUUsRUFBRTtZQUN6RCxPQUFPLEdBQUcsR0FBRyxDQUFDLENBQUMsQ0FBQyxVQUFVLEdBQUcsQ0FBQyxDQUFDLFdBQVcsQ0FBQyxHQUFHLEdBQUcsQ0FBQztRQUNwRCxDQUFDLEVBQUUsQ0FBQyxDQUFDLEdBQUcsZ0JBQWdCLENBQUM7UUFFekIsTUFBTSxNQUFNLEdBQUcsT0FBTyxDQUFDLE1BQU0sQ0FBQyxDQUFDLENBQUMsRUFBRSxDQUFDLENBQUMsQ0FBQyxZQUFZLENBQUMsQ0FBQyxNQUFNLENBQUM7UUFDMUQsTUFBTSxTQUFTLEdBQUcsQ0FBQyxNQUFNLEdBQUcsZ0JBQWdCLENBQUMsR0FBRyxHQUFHLENBQUM7UUFFcEQsT0FBTztZQUNMLGdCQUFnQjtZQUNoQixlQUFlO1lBQ2YsYUFBYTtZQUNiLGlCQUFpQixFQUFFLHdCQUF3QjtZQUMzQyxTQUFTO1NBQ1YsQ0FBQztJQUNKLENBQUM7SUFFTywrQkFBK0IsQ0FBQyxPQUEwQjtRQUNoRSxJQUFJLE9BQU8sQ0FBQyxNQUFNLEtBQUssQ0FBQyxFQUFFLENBQUM7WUFDekIsT0FBTztnQkFDTCxlQUFlLEVBQUUsQ0FBQztnQkFDbEIsY0FBYyxFQUFFLENBQUM7Z0JBQ2pCLGNBQWMsRUFBRSxDQUFDO2dCQUNqQixTQUFTLEVBQUUsQ0FBQzthQUNiLENBQUM7UUFDSixDQUFDO1FBRUQsTUFBTSxlQUFlLEdBQUcsT0FBTyxDQUFDLE1BQU0sQ0FBQztRQUN2QyxNQUFNLGNBQWMsR0FBRyxPQUFPLENBQUMsTUFBTSxDQUFDLENBQUMsR0FBRyxFQUFFLENBQUMsRUFBRSxFQUFFLENBQUMsR0FBRyxHQUFHLENBQUMsQ0FBQyxRQUFRLEVBQUUsQ0FBQyxDQUFDLEdBQUcsZUFBZSxDQUFDO1FBRXpGLE1BQU0sY0FBYyxHQUFHLE9BQU8sQ0FBQyxNQUFNLENBQUMsQ0FBQyxDQUFDLEVBQUUsQ0FDeEMsQ0FBQyxDQUFDLFNBQVMsQ0FBQyxXQUFXLEVBQUUsQ0FBQyxRQUFRLENBQUMsS0FBSyxDQUFDO1lBQ3pDLENBQUMsQ0FBQyxTQUFTLENBQUMsV0FBVyxFQUFFLENBQUMsUUFBUSxDQUFDLE1BQU0sQ0FBQztZQUMxQyxDQUFDLENBQUMsU0FBUyxDQUFDLFdBQVcsRUFBRSxDQUFDLFFBQVEsQ0FBQyxPQUFPLENBQUMsQ0FDNUMsQ0FBQyxNQUFNLENBQUM7UUFFVCxNQUFNLGVBQWUsR0FBRyxlQUFlLEdBQUcsY0FBYyxDQUFDO1FBQ3pELE1BQU0sY0FBYyxHQUFHLGVBQWUsR0FBRyxDQUFDLENBQUMsQ0FBQyxDQUFDLGNBQWMsR0FBRyxlQUFlLENBQUMsQ0FBQyxDQUFDLGNBQWMsQ0FBQztRQUUvRixNQUFNLE1BQU0sR0FBRyxPQUFPLENBQUMsTUFBTSxDQUFDLENBQUMsQ0FBQyxFQUFFLENBQUMsQ0FBQyxDQUFDLFlBQVksQ0FBQyxDQUFDLE1BQU0sQ0FBQztRQUMxRCxNQUFNLFNBQVMsR0FBRyxDQUFDLE1BQU0sR0FBRyxlQUFlLENBQUMsR0FBRyxHQUFHLENBQUM7UUFFbkQsT0FBTztZQUNMLGVBQWU7WUFDZixjQUFjO1lBQ2QsY0FBYztZQUNkLFNBQVM7U0FDVixDQUFDO0lBQ0osQ0FBQztJQUVPLDZCQUE2QixDQUFDLE9BQXdCO1FBQzVELElBQUksT0FBTyxDQUFDLE1BQU0sS0FBSyxDQUFDLEVBQUUsQ0FBQztZQUN6QixPQUFPO2dCQUNMLGVBQWUsRUFBRSxDQUFDO2dCQUNsQixrQkFBa0IsRUFBRSxDQUFDO2dCQUNyQixlQUFlLEVBQUUsQ0FBQztnQkFDbEIsU0FBUyxFQUFFLENBQUM7YUFDYixDQUFDO1FBQ0osQ0FBQztRQUVELE1BQU0sZUFBZSxHQUFHLE9BQU8sQ0FBQyxNQUFNLENBQUMsQ0FBQyxHQUFHLEVBQUUsQ0FBQyxFQUFFLEVBQUUsQ0FBQyxHQUFHLEdBQUcsQ0FBQyxDQUFDLFFBQVEsRUFBRSxDQUFDLENBQUMsR0FBRyxPQUFPLENBQUMsTUFBTSxDQUFDO1FBQ3pGLE1BQU0sa0JBQWtCLEdBQUcsT0FBTyxDQUFDLE1BQU0sQ0FBQyxDQUFDLEdBQUcsRUFBRSxDQUFDLEVBQUUsRUFBRSxDQUFDLEdBQUcsR0FBRyxDQUFDLENBQUMsV0FBVyxFQUFFLENBQUMsQ0FBQyxHQUFHLE9BQU8sQ0FBQyxNQUFNLENBQUM7UUFDL0YsTUFBTSxlQUFlLEdBQUcsSUFBSSxDQUFDLEdBQUcsQ0FBQyxHQUFHLE9BQU8sQ0FBQyxHQUFHLENBQUMsQ0FBQyxDQUFDLEVBQUUsQ0FBQyxDQUFDLENBQUMsV0FBVyxDQUFDLENBQUMsQ0FBQztRQUNyRSxNQUFNLFNBQVMsR0FBRyxPQUFPLENBQUMsT0FBTyxDQUFDLE1BQU0sR0FBRyxDQUFDLENBQUMsQ0FBQyxTQUFTLENBQUMsQ0FBQyxvQkFBb0I7UUFFN0UsT0FBTztZQUNMLGVBQWU7WUFDZixrQkFBa0I7WUFDbEIsZUFBZTtZQUNmLFNBQVM7U0FDVixDQUFDO0lBQ0osQ0FBQztJQUVELHVDQUF1QztJQUNoQyxhQUFhLENBQUMsWUFBb0IsRUFBRSxHQUFHLEVBQUUsR0FBRyxJQUFJO1FBQ3JELE1BQU0sVUFBVSxHQUFHLElBQUksSUFBSSxDQUFDLElBQUksQ0FBQyxHQUFHLEVBQUUsR0FBRyxTQUFTLENBQUMsQ0FBQztRQUNwRCxPQUFPLElBQUksQ0FBQyxVQUFVLENBQUMsTUFBTSxDQUFDLENBQUMsQ0FBQyxFQUFFLENBQUMsQ0FBQyxDQUFDLFNBQVMsR0FBRyxVQUFVLENBQUMsQ0FBQztJQUMvRCxDQUFDO0lBRU0sZ0JBQWdCLENBQUMsWUFBb0IsRUFBRSxHQUFHLEVBQUUsR0FBRyxJQUFJO1FBQ3hELE1BQU0sVUFBVSxHQUFHLElBQUksSUFBSSxDQUFDLElBQUksQ0FBQyxHQUFHLEVBQUUsR0FBRyxTQUFTLENBQUMsQ0FBQztRQUNwRCxPQUFPLElBQUksQ0FBQyxhQUFhLENBQUMsTUFBTSxDQUFDLENBQUMsQ0FBQyxFQUFFLENBQUMsQ0FBQyxDQUFDLFNBQVMsR0FBRyxVQUFVLENBQUMsQ0FBQztJQUNsRSxDQUFDO0lBRU0sa0JBQWtCLENBQUMsWUFBb0IsRUFBRSxHQUFHLEVBQUUsR0FBRyxJQUFJO1FBQzFELE1BQU0sVUFBVSxHQUFHLElBQUksSUFBSSxDQUFDLElBQUksQ0FBQyxHQUFHLEVBQUUsR0FBRyxTQUFTLENBQUMsQ0FBQztRQUNwRCxPQUFPLElBQUksQ0FBQyxlQUFlLENBQUMsTUFBTSxDQUFDLENBQUMsQ0FBQyxFQUFFLENBQUMsQ0FBQyxDQUFDLFNBQVMsR0FBRyxVQUFVLENBQUMsQ0FBQztJQUNwRSxDQUFDO0lBRU0sZ0JBQWdCLENBQUMsWUFBb0IsRUFBRSxHQUFHLEVBQUUsR0FBRyxJQUFJO1FBQ3hELE1BQU0sVUFBVSxHQUFHLElBQUksSUFBSSxDQUFDLElBQUksQ0FBQyxHQUFHLEVBQUUsR0FBRyxTQUFTLENBQUMsQ0FBQztRQUNwRCxPQUFPLElBQUksQ0FBQyxhQUFhLENBQUMsTUFBTSxDQUFDLENBQUMsQ0FBQyxFQUFFLENBQUMsQ0FBQyxDQUFDLFNBQVMsR0FBRyxVQUFVLENBQUMsQ0FBQztJQUNsRSxDQUFDO0lBRUQsa0RBQWtEO0lBQzNDLHFCQUFxQixDQUFDLFlBQW9CLEVBQUUsWUFBb0IsRUFBRSxHQUFHLEVBQUUsR0FBRyxJQUFJO1FBSW5GLE1BQU0sVUFBVSxHQUFHLElBQUksSUFBSSxDQUFDLElBQUksQ0FBQyxHQUFHLEVBQUUsR0FBRyxTQUFTLENBQUMsQ0FBQztRQUVwRCxPQUFPO1lBQ0wsR0FBRyxFQUFFLElBQUksQ0FBQyxVQUFVLENBQUMsTUFBTSxDQUFDLENBQUMsQ0FBQyxFQUFFLENBQzlCLENBQUMsQ0FBQyxZQUFZLEtBQUssWUFBWSxJQUFJLENBQUMsQ0FBQyxTQUFTLEdBQUcsVUFBVSxDQUM1RDtZQUNELE1BQU0sRUFBRSxJQUFJLENBQUMsYUFBYSxDQUFDLE1BQU0sQ0FBQyxDQUFDLENBQUMsRUFBRSxDQUNwQyxDQUFDLENBQUMsWUFBWSxLQUFLLFlBQVksSUFBSSxDQUFDLENBQUMsU0FBUyxHQUFHLFVBQVUsQ0FDNUQ7U0FDRixDQUFDO0lBQ0osQ0FBQztJQUVNLHFCQUFxQixDQUFDLFFBQWdCLEVBQUUsTUFBZSxFQUFFLFlBQW9CLEVBQUUsR0FBRyxFQUFFLEdBQUcsSUFBSTtRQUNoRyxNQUFNLFVBQVUsR0FBRyxJQUFJLElBQUksQ0FBQyxJQUFJLENBQUMsR0FBRyxFQUFFLEdBQUcsU0FBUyxDQUFDLENBQUM7UUFFcEQsT0FBTyxJQUFJLENBQUMsVUFBVSxDQUFDLE1BQU0sQ0FBQyxDQUFDLENBQUMsRUFBRSxDQUNoQyxDQUFDLENBQUMsUUFBUSxLQUFLLFFBQVE7WUFDdkIsQ0FBQyxDQUFDLE1BQU0sSUFBSSxDQUFDLENBQUMsTUFBTSxLQUFLLE1BQU0sQ0FBQztZQUNoQyxDQUFDLENBQUMsU0FBUyxHQUFHLFVBQVUsQ0FDekIsQ0FBQztJQUNKLENBQUM7SUFFRCxpQkFBaUI7SUFDVixhQUFhLENBQUMsU0FBeUIsTUFBTSxFQUFFLFlBQW9CLEVBQUUsR0FBRyxFQUFFLEdBQUcsSUFBSTtRQUN0RixNQUFNLE9BQU8sR0FBRyxJQUFJLENBQUMscUJBQXFCLENBQUMsU0FBUyxDQUFDLENBQUM7UUFFdEQsSUFBSSxNQUFNLEtBQUssTUFBTSxFQUFFLENBQUM7WUFDdEIsT0FBTyxJQUFJLENBQUMsU0FBUyxDQUFDO2dCQUNwQixPQUFPO2dCQUNQLFVBQVUsRUFBRTtvQkFDVixHQUFHLEVBQUUsSUFBSSxDQUFDLGFBQWEsQ0FBQyxTQUFTLENBQUM7b0JBQ2xDLE1BQU0sRUFBRSxJQUFJLENBQUMsZ0JBQWdCLENBQUMsU0FBUyxDQUFDO29CQUN4QyxRQUFRLEVBQUUsSUFBSSxDQUFDLGtCQUFrQixDQUFDLFNBQVMsQ0FBQztvQkFDNUMsTUFBTSxFQUFFLElBQUksQ0FBQyxnQkFBZ0IsQ0FBQyxTQUFTLENBQUM7aUJBQ3pDO2FBQ0YsRUFBRSxJQUFJLEVBQUUsQ0FBQyxDQUFDLENBQUM7UUFDZCxDQUFDO1FBRUQsa0NBQWtDO1FBQ2xDLE1BQU0sT0FBTyxHQUFHO1lBQ2QsY0FBYztZQUNkLHNCQUFzQixPQUFPLENBQUMsVUFBVSxDQUFDLGFBQWEsRUFBRTtZQUN4RCx5QkFBeUIsT0FBTyxDQUFDLFVBQVUsQ0FBQyxtQkFBbUIsQ0FBQyxPQUFPLENBQUMsQ0FBQyxDQUFDLElBQUk7WUFDOUUsa0JBQWtCLE9BQU8sQ0FBQyxVQUFVLENBQUMsU0FBUyxDQUFDLE9BQU8sQ0FBQyxDQUFDLENBQUMsR0FBRztZQUM1RCw0QkFBNEIsT0FBTyxDQUFDLGFBQWEsQ0FBQyxnQkFBZ0IsRUFBRTtZQUNwRSwyQkFBMkIsT0FBTyxDQUFDLGFBQWEsQ0FBQyxlQUFlLENBQUMsT0FBTyxDQUFDLENBQUMsQ0FBQyxJQUFJO1lBQy9FLG1CQUFtQixPQUFPLENBQUMsYUFBYSxDQUFDLGFBQWEsQ0FBQyxPQUFPLENBQUMsQ0FBQyxDQUFDLEdBQUc7WUFDcEUscUJBQXFCLE9BQU8sQ0FBQyxhQUFhLENBQUMsZUFBZSxDQUFDLE9BQU8sQ0FBQyxDQUFDLENBQUMsR0FBRztZQUN4RSx3QkFBd0IsT0FBTyxDQUFDLGFBQWEsQ0FBQyxrQkFBa0IsQ0FBQyxPQUFPLENBQUMsQ0FBQyxDQUFDLEdBQUc7U0FDL0UsQ0FBQztRQUVGLE9BQU8sT0FBTyxDQUFDLElBQUksQ0FBQyxJQUFJLENBQUMsQ0FBQztJQUM1QixDQUFDO0lBRUQsZ0JBQWdCO0lBQ1QsWUFBWTtRQUNqQixJQUFJLENBQUMsVUFBVSxHQUFHLEVBQUUsQ0FBQztRQUNyQixJQUFJLENBQUMsYUFBYSxHQUFHLEVBQUUsQ0FBQztRQUN4QixJQUFJLENBQUMsZUFBZSxHQUFHLEVBQUUsQ0FBQztRQUMxQixJQUFJLENBQUMsYUFBYSxHQUFHLEVBQUUsQ0FBQztRQUN4QixJQUFJLENBQUMsSUFBSSxDQUFDLGdCQUFnQixDQUFDLENBQUM7SUFDOUIsQ0FBQztJQUVELHlCQUF5QjtJQUNqQixXQUFXLENBQUMsSUFBOEM7UUFDaEUsSUFBSSxPQUFjLENBQUM7UUFFbkIsUUFBUSxJQUFJLEVBQUUsQ0FBQztZQUNiLEtBQUssS0FBSztnQkFDUixPQUFPLEdBQUcsSUFBSSxDQUFDLFVBQVUsQ0FBQztnQkFDMUIsTUFBTTtZQUNSLEtBQUssUUFBUTtnQkFDWCxPQUFPLEdBQUcsSUFBSSxDQUFDLGFBQWEsQ0FBQztnQkFDN0IsTUFBTTtZQUNSLEtBQUssVUFBVTtnQkFDYixPQUFPLEdBQUcsSUFBSSxDQUFDLGVBQWUsQ0FBQztnQkFDL0IsTUFBTTtZQUNSLEtBQUssUUFBUTtnQkFDWCxPQUFPLEdBQUcsSUFBSSxDQUFDLGFBQWEsQ0FBQztnQkFDN0IsTUFBTTtRQUNWLENBQUM7UUFFRCxJQUFJLE9BQU8sQ0FBQyxNQUFNLEdBQUcsSUFBSSxDQUFDLGVBQWUsRUFBRSxDQUFDO1lBQzFDLE1BQU0sTUFBTSxHQUFHLE9BQU8sQ0FBQyxNQUFNLEdBQUcsSUFBSSxDQUFDLGVBQWUsQ0FBQztZQUNyRCxPQUFPLENBQUMsTUFBTSxDQUFDLENBQUMsRUFBRSxNQUFNLENBQUMsQ0FBQztRQUM1QixDQUFDO0lBQ0gsQ0FBQztJQUVPLG9CQUFvQjtRQUMxQixJQUFJLENBQUMsZUFBZSxHQUFHLFdBQVcsQ0FBQyxHQUFHLEVBQUU7WUFDdEMsSUFBSSxDQUFDLGlCQUFpQixFQUFFLENBQUM7UUFDM0IsQ0FBQyxFQUFFLEVBQUUsR0FBRyxFQUFFLEdBQUcsSUFBSSxDQUFDLENBQUMsQ0FBQyxpQkFBaUI7SUFDdkMsQ0FBQztJQUVPLGlCQUFpQjtRQUN2QixNQUFNLFVBQVUsR0FBRyxJQUFJLElBQUksQ0FBQyxJQUFJLENBQUMsR0FBRyxFQUFFLEdBQUcsSUFBSSxDQUFDLGFBQWEsQ0FBQyxDQUFDO1FBRTdELE1BQU0sY0FBYyxHQUFHO1lBQ3JCLEdBQUcsRUFBRSxJQUFJLENBQUMsVUFBVSxDQUFDLE1BQU07WUFDM0IsTUFBTSxFQUFFLElBQUksQ0FBQyxhQUFhLENBQUMsTUFBTTtZQUNqQyxRQUFRLEVBQUUsSUFBSSxDQUFDLGVBQWUsQ0FBQyxNQUFNO1lBQ3JDLE1BQU0sRUFBRSxJQUFJLENBQUMsYUFBYSxDQUFDLE1BQU07U0FDbEMsQ0FBQztRQUVGLElBQUksQ0FBQyxVQUFVLEdBQUcsSUFBSSxDQUFDLFVBQVUsQ0FBQyxNQUFNLENBQUMsQ0FBQyxDQUFDLEVBQUUsQ0FBQyxDQUFDLENBQUMsU0FBUyxHQUFHLFVBQVUsQ0FBQyxDQUFDO1FBQ3hFLElBQUksQ0FBQyxhQUFhLEdBQUcsSUFBSSxDQUFDLGFBQWEsQ0FBQyxNQUFNLENBQUMsQ0FBQyxDQUFDLEVBQUUsQ0FBQyxDQUFDLENBQUMsU0FBUyxHQUFHLFVBQVUsQ0FBQyxDQUFDO1FBQzlFLElBQUksQ0FBQyxlQUFlLEdBQUcsSUFBSSxDQUFDLGVBQWUsQ0FBQyxNQUFNLENBQUMsQ0FBQyxDQUFDLEVBQUUsQ0FBQyxDQUFDLENBQUMsU0FBUyxHQUFHLFVBQVUsQ0FBQyxDQUFDO1FBQ2xGLElBQUksQ0FBQyxhQUFhLEdBQUcsSUFBSSxDQUFDLGFBQWEsQ0FBQyxNQUFNLENBQUMsQ0FBQyxDQUFDLEVBQUUsQ0FBQyxDQUFDLENBQUMsU0FBUyxHQUFHLFVBQVUsQ0FBQyxDQUFDO1FBRTlFLE1BQU0sYUFBYSxHQUFHO1lBQ3BCLEdBQUcsRUFBRSxjQUFjLENBQUMsR0FBRyxHQUFHLElBQUksQ0FBQyxVQUFVLENBQUMsTUFBTTtZQUNoRCxNQUFNLEVBQUUsY0FBYyxDQUFDLE1BQU0sR0FBRyxJQUFJLENBQUMsYUFBYSxDQUFDLE1BQU07WUFDekQsUUFBUSxFQUFFLGNBQWMsQ0FBQyxRQUFRLEdBQUcsSUFBSSxDQUFDLGVBQWUsQ0FBQyxNQUFNO1lBQy9ELE1BQU0sRUFBRSxjQUFjLENBQUMsTUFBTSxHQUFHLElBQUksQ0FBQyxhQUFhLENBQUMsTUFBTTtTQUMxRCxDQUFDO1FBRUYsTUFBTSxZQUFZLEdBQUcsTUFBTSxDQUFDLE1BQU0sQ0FBQyxhQUFhLENBQUMsQ0FBQyxNQUFNLENBQUMsQ0FBQyxHQUFHLEVBQUUsS0FBSyxFQUFFLEVBQUUsQ0FBQyxHQUFHLEdBQUcsS0FBSyxFQUFFLENBQUMsQ0FBQyxDQUFDO1FBRXpGLElBQUksWUFBWSxHQUFHLENBQUMsRUFBRSxDQUFDO1lBQ3JCLE9BQU8sQ0FBQyxHQUFHLENBQUMsY0FBYyxZQUFZLGNBQWMsQ0FBQyxDQUFDO1lBQ3RELElBQUksQ0FBQyxJQUFJLENBQUMsZ0JBQWdCLEVBQUUsYUFBYSxDQUFDLENBQUM7UUFDN0MsQ0FBQztJQUNILENBQUM7SUFFTyw0QkFBNEI7UUFDbEMsMENBQTBDO1FBQzFDLElBQUksQ0FBQyxxQkFBcUIsR0FBRyxXQUFXLENBQUMsR0FBRyxFQUFFO1lBQzVDLElBQUksQ0FBQyxvQkFBb0IsRUFBRSxDQUFDO1FBQzlCLENBQUMsRUFBRSxFQUFFLEdBQUcsSUFBSSxDQUFDLENBQUM7SUFDaEIsQ0FBQztJQUVPLEtBQUssQ0FBQyxvQkFBb0I7UUFDaEMsSUFBSSxDQUFDO1lBQ0gscUVBQXFFO1lBQ3JFLHVDQUF1QztZQUN2QyxNQUFNLFFBQVEsR0FBRyxJQUFJLENBQUMsTUFBTSxFQUFFLEdBQUcsR0FBRyxDQUFDO1lBQ3JDLE1BQU0sV0FBVyxHQUFHLElBQUksQ0FBQyxNQUFNLEVBQUUsR0FBRyxHQUFHLENBQUM7WUFDeEMsTUFBTSxTQUFTLEdBQUcsRUFBRSxHQUFHLElBQUksQ0FBQyxNQUFNLEVBQUUsR0FBRyxFQUFFLENBQUMsQ0FBQyxxQ0FBcUM7WUFDaEYsTUFBTSxTQUFTLEdBQUcsSUFBSSxDQUFDLE1BQU0sRUFBRSxHQUFHLElBQUksQ0FBQztZQUN2QyxNQUFNLFVBQVUsR0FBRyxJQUFJLENBQUMsTUFBTSxFQUFFLEdBQUcsSUFBSSxDQUFDO1lBRXhDLElBQUksQ0FBQyxrQkFBa0IsQ0FBQztnQkFDdEIsUUFBUTtnQkFDUixXQUFXO2dCQUNYLFNBQVM7Z0JBQ1QsU0FBUztnQkFDVCxVQUFVO2FBQ1gsQ0FBQyxDQUFDO1FBQ0wsQ0FBQztRQUFDLE9BQU8sS0FBSyxFQUFFLENBQUM7WUFDZixPQUFPLENBQUMsS0FBSyxDQUFDLG1DQUFtQyxFQUFFLEtBQUssQ0FBQyxDQUFDO1FBQzVELENBQUM7SUFDSCxDQUFDO0lBRU0sS0FBSztRQUNWLElBQUksSUFBSSxDQUFDLGVBQWUsRUFBRSxDQUFDO1lBQ3pCLGFBQWEsQ0FBQyxJQUFJLENBQUMsZUFBZSxDQUFDLENBQUM7UUFDdEMsQ0FBQztRQUVELElBQUksSUFBSSxDQUFDLHFCQUFxQixFQUFFLENBQUM7WUFDL0IsYUFBYSxDQUFDLElBQUksQ0FBQyxxQkFBcUIsQ0FBQyxDQUFDO1FBQzVDLENBQUM7UUFFRCxJQUFJLENBQUMsSUFBSSxDQUFDLFFBQVEsQ0FBQyxDQUFDO0lBQ3RCLENBQUM7Q0FDRjtBQTdiRCw4REE2YkMiLCJzb3VyY2VzQ29udGVudCI6WyIvKipcbiAqIFBlcmZvcm1hbmNlIE1ldHJpY3MgU2VydmljZVxuICogQ29sbGVjdHMgYW5kIHByb3ZpZGVzIHBlcmZvcm1hbmNlIG1ldHJpY3MgZm9yIGxvY2FsIGRldmVsb3BtZW50XG4gKi9cblxuaW1wb3J0IHsgRXZlbnRFbWl0dGVyIH0gZnJvbSAnZXZlbnRzJztcblxuZXhwb3J0IGludGVyZmFjZSBBUElNZXRyaWNzIHtcbiAgZW5kcG9pbnQ6IHN0cmluZztcbiAgbWV0aG9kOiBzdHJpbmc7XG4gIHJlc3BvbnNlVGltZTogbnVtYmVyO1xuICBzdGF0dXNDb2RlOiBudW1iZXI7XG4gIHRpbWVzdGFtcDogRGF0ZTtcbiAgcmVxdWVzdFNpemU/OiBudW1iZXI7XG4gIHJlc3BvbnNlU2l6ZT86IG51bWJlcjtcbiAgZnVuY3Rpb25OYW1lPzogc3RyaW5nO1xuICBlcnJvck1lc3NhZ2U/OiBzdHJpbmc7XG59XG5cbmV4cG9ydCBpbnRlcmZhY2UgTGFtYmRhTWV0cmljcyB7XG4gIGZ1bmN0aW9uTmFtZTogc3RyaW5nO1xuICBkdXJhdGlvbjogbnVtYmVyO1xuICBtZW1vcnlVc2VkOiBudW1iZXI7XG4gIG1lbW9yeUxpbWl0OiBudW1iZXI7XG4gIGNvbGRTdGFydDogYm9vbGVhbjtcbiAgdGltZXN0YW1wOiBEYXRlO1xuICByZXF1ZXN0SWQ6IHN0cmluZztcbiAgZXJyb3JNZXNzYWdlPzogc3RyaW5nO1xufVxuXG5leHBvcnQgaW50ZXJmYWNlIERhdGFiYXNlTWV0cmljcyB7XG4gIG9wZXJhdGlvbjogc3RyaW5nO1xuICB0YWJsZU5hbWU6IHN0cmluZztcbiAgZHVyYXRpb246IG51bWJlcjtcbiAgaXRlbUNvdW50PzogbnVtYmVyO1xuICBjb25zdW1lZENhcGFjaXR5PzogbnVtYmVyO1xuICB0aW1lc3RhbXA6IERhdGU7XG4gIGVycm9yTWVzc2FnZT86IHN0cmluZztcbn1cblxuZXhwb3J0IGludGVyZmFjZSBTeXN0ZW1NZXRyaWNzIHtcbiAgY3B1VXNhZ2U6IG51bWJlcjtcbiAgbWVtb3J5VXNhZ2U6IG51bWJlcjtcbiAgZGlza1VzYWdlOiBudW1iZXI7XG4gIG5ldHdvcmtJbjogbnVtYmVyO1xuICBuZXR3b3JrT3V0OiBudW1iZXI7XG4gIHRpbWVzdGFtcDogRGF0ZTtcbn1cblxuZXhwb3J0IGludGVyZmFjZSBQZXJmb3JtYW5jZVN1bW1hcnkge1xuICBhcGlNZXRyaWNzOiB7XG4gICAgdG90YWxSZXF1ZXN0czogbnVtYmVyO1xuICAgIGF2ZXJhZ2VSZXNwb25zZVRpbWU6IG51bWJlcjtcbiAgICBlcnJvclJhdGU6IG51bWJlcjtcbiAgICByZXF1ZXN0c1Blck1pbnV0ZTogbnVtYmVyO1xuICAgIHNsb3dlc3RFbmRwb2ludHM6IEFycmF5PHtcbiAgICAgIGVuZHBvaW50OiBzdHJpbmc7XG4gICAgICBhdmVyYWdlVGltZTogbnVtYmVyO1xuICAgICAgcmVxdWVzdENvdW50OiBudW1iZXI7XG4gICAgfT47XG4gIH07XG4gIGxhbWJkYU1ldHJpY3M6IHtcbiAgICB0b3RhbEludm9jYXRpb25zOiBudW1iZXI7XG4gICAgYXZlcmFnZUR1cmF0aW9uOiBudW1iZXI7XG4gICAgY29sZFN0YXJ0UmF0ZTogbnVtYmVyO1xuICAgIG1lbW9yeVV0aWxpemF0aW9uOiBudW1iZXI7XG4gICAgZXJyb3JSYXRlOiBudW1iZXI7XG4gIH07XG4gIGRhdGFiYXNlTWV0cmljczoge1xuICAgIHRvdGFsT3BlcmF0aW9uczogbnVtYmVyO1xuICAgIGF2ZXJhZ2VMYXRlbmN5OiBudW1iZXI7XG4gICAgcmVhZFdyaXRlUmF0aW86IG51bWJlcjtcbiAgICBlcnJvclJhdGU6IG51bWJlcjtcbiAgfTtcbiAgc3lzdGVtTWV0cmljczoge1xuICAgIGF2ZXJhZ2VDcHVVc2FnZTogbnVtYmVyO1xuICAgIGF2ZXJhZ2VNZW1vcnlVc2FnZTogbnVtYmVyO1xuICAgIHBlYWtNZW1vcnlVc2FnZTogbnVtYmVyO1xuICAgIGRpc2tVc2FnZTogbnVtYmVyO1xuICB9O1xufVxuXG5leHBvcnQgY2xhc3MgUGVyZm9ybWFuY2VNZXRyaWNzU2VydmljZSBleHRlbmRzIEV2ZW50RW1pdHRlciB7XG4gIHByaXZhdGUgYXBpTWV0cmljczogQVBJTWV0cmljc1tdID0gW107XG4gIHByaXZhdGUgbGFtYmRhTWV0cmljczogTGFtYmRhTWV0cmljc1tdID0gW107XG4gIHByaXZhdGUgZGF0YWJhc2VNZXRyaWNzOiBEYXRhYmFzZU1ldHJpY3NbXSA9IFtdO1xuICBwcml2YXRlIHN5c3RlbU1ldHJpY3M6IFN5c3RlbU1ldHJpY3NbXSA9IFtdO1xuICBcbiAgcHJpdmF0ZSBtYXhNZXRyaWNzQWdlID0gMjQgKiA2MCAqIDYwICogMTAwMDsgLy8gMjQgaG91cnNcbiAgcHJpdmF0ZSBtYXhNZXRyaWNzQ291bnQgPSAxMDAwMDtcbiAgcHJpdmF0ZSBjbGVhbnVwSW50ZXJ2YWw6IE5vZGVKUy5UaW1lb3V0O1xuICBwcml2YXRlIHN5c3RlbU1ldHJpY3NJbnRlcnZhbDogTm9kZUpTLlRpbWVvdXQ7XG5cbiAgY29uc3RydWN0b3IoKSB7XG4gICAgc3VwZXIoKTtcbiAgICB0aGlzLnN0YXJ0Q2xlYW51cEludGVydmFsKCk7XG4gICAgdGhpcy5zdGFydFN5c3RlbU1ldHJpY3NDb2xsZWN0aW9uKCk7XG4gIH1cblxuICAvLyBBUEkgTWV0cmljc1xuICBwdWJsaWMgcmVjb3JkQVBJTWV0cmljKG1ldHJpYzogT21pdDxBUElNZXRyaWNzLCAndGltZXN0YW1wJz4pOiB2b2lkIHtcbiAgICBjb25zdCBhcGlNZXRyaWM6IEFQSU1ldHJpY3MgPSB7XG4gICAgICAuLi5tZXRyaWMsXG4gICAgICB0aW1lc3RhbXA6IG5ldyBEYXRlKClcbiAgICB9O1xuXG4gICAgdGhpcy5hcGlNZXRyaWNzLnB1c2goYXBpTWV0cmljKTtcbiAgICB0aGlzLnRyaW1NZXRyaWNzKCdhcGknKTtcbiAgICB0aGlzLmVtaXQoJ2FwaU1ldHJpYycsIGFwaU1ldHJpYyk7XG5cbiAgICAvLyBFbWl0IGFsZXJ0cyBmb3Igc2xvdyByZXF1ZXN0c1xuICAgIGlmIChtZXRyaWMucmVzcG9uc2VUaW1lID4gNTAwMCkge1xuICAgICAgdGhpcy5lbWl0KCdzbG93UmVxdWVzdCcsIGFwaU1ldHJpYyk7XG4gICAgfVxuXG4gICAgLy8gRW1pdCBhbGVydHMgZm9yIGVycm9yc1xuICAgIGlmIChtZXRyaWMuc3RhdHVzQ29kZSA+PSA0MDApIHtcbiAgICAgIHRoaXMuZW1pdCgnYXBpRXJyb3InLCBhcGlNZXRyaWMpO1xuICAgIH1cbiAgfVxuXG4gIC8vIExhbWJkYSBNZXRyaWNzXG4gIHB1YmxpYyByZWNvcmRMYW1iZGFNZXRyaWMobWV0cmljOiBPbWl0PExhbWJkYU1ldHJpY3MsICd0aW1lc3RhbXAnPik6IHZvaWQge1xuICAgIGNvbnN0IGxhbWJkYU1ldHJpYzogTGFtYmRhTWV0cmljcyA9IHtcbiAgICAgIC4uLm1ldHJpYyxcbiAgICAgIHRpbWVzdGFtcDogbmV3IERhdGUoKVxuICAgIH07XG5cbiAgICB0aGlzLmxhbWJkYU1ldHJpY3MucHVzaChsYW1iZGFNZXRyaWMpO1xuICAgIHRoaXMudHJpbU1ldHJpY3MoJ2xhbWJkYScpO1xuICAgIHRoaXMuZW1pdCgnbGFtYmRhTWV0cmljJywgbGFtYmRhTWV0cmljKTtcblxuICAgIC8vIEVtaXQgYWxlcnRzIGZvciBsb25nLXJ1bm5pbmcgZnVuY3Rpb25zXG4gICAgaWYgKG1ldHJpYy5kdXJhdGlvbiA+IDEwMDAwKSB7XG4gICAgICB0aGlzLmVtaXQoJ2xvbmdSdW5uaW5nRnVuY3Rpb24nLCBsYW1iZGFNZXRyaWMpO1xuICAgIH1cblxuICAgIC8vIEVtaXQgYWxlcnRzIGZvciBoaWdoIG1lbW9yeSB1c2FnZVxuICAgIGNvbnN0IG1lbW9yeVV0aWxpemF0aW9uID0gKG1ldHJpYy5tZW1vcnlVc2VkIC8gbWV0cmljLm1lbW9yeUxpbWl0KSAqIDEwMDtcbiAgICBpZiAobWVtb3J5VXRpbGl6YXRpb24gPiA4MCkge1xuICAgICAgdGhpcy5lbWl0KCdoaWdoTWVtb3J5VXNhZ2UnLCBsYW1iZGFNZXRyaWMpO1xuICAgIH1cbiAgfVxuXG4gIC8vIERhdGFiYXNlIE1ldHJpY3NcbiAgcHVibGljIHJlY29yZERhdGFiYXNlTWV0cmljKG1ldHJpYzogT21pdDxEYXRhYmFzZU1ldHJpY3MsICd0aW1lc3RhbXAnPik6IHZvaWQge1xuICAgIGNvbnN0IGRiTWV0cmljOiBEYXRhYmFzZU1ldHJpY3MgPSB7XG4gICAgICAuLi5tZXRyaWMsXG4gICAgICB0aW1lc3RhbXA6IG5ldyBEYXRlKClcbiAgICB9O1xuXG4gICAgdGhpcy5kYXRhYmFzZU1ldHJpY3MucHVzaChkYk1ldHJpYyk7XG4gICAgdGhpcy50cmltTWV0cmljcygnZGF0YWJhc2UnKTtcbiAgICB0aGlzLmVtaXQoJ2RhdGFiYXNlTWV0cmljJywgZGJNZXRyaWMpO1xuXG4gICAgLy8gRW1pdCBhbGVydHMgZm9yIHNsb3cgcXVlcmllc1xuICAgIGlmIChtZXRyaWMuZHVyYXRpb24gPiAxMDAwKSB7XG4gICAgICB0aGlzLmVtaXQoJ3Nsb3dRdWVyeScsIGRiTWV0cmljKTtcbiAgICB9XG4gIH1cblxuICAvLyBTeXN0ZW0gTWV0cmljc1xuICBwdWJsaWMgcmVjb3JkU3lzdGVtTWV0cmljKG1ldHJpYzogT21pdDxTeXN0ZW1NZXRyaWNzLCAndGltZXN0YW1wJz4pOiB2b2lkIHtcbiAgICBjb25zdCBzeXN0ZW1NZXRyaWM6IFN5c3RlbU1ldHJpY3MgPSB7XG4gICAgICAuLi5tZXRyaWMsXG4gICAgICB0aW1lc3RhbXA6IG5ldyBEYXRlKClcbiAgICB9O1xuXG4gICAgdGhpcy5zeXN0ZW1NZXRyaWNzLnB1c2goc3lzdGVtTWV0cmljKTtcbiAgICB0aGlzLnRyaW1NZXRyaWNzKCdzeXN0ZW0nKTtcbiAgICB0aGlzLmVtaXQoJ3N5c3RlbU1ldHJpYycsIHN5c3RlbU1ldHJpYyk7XG5cbiAgICAvLyBFbWl0IGFsZXJ0cyBmb3IgaGlnaCByZXNvdXJjZSB1c2FnZVxuICAgIGlmIChtZXRyaWMuY3B1VXNhZ2UgPiA4MCkge1xuICAgICAgdGhpcy5lbWl0KCdoaWdoQ3B1VXNhZ2UnLCBzeXN0ZW1NZXRyaWMpO1xuICAgIH1cblxuICAgIGlmIChtZXRyaWMubWVtb3J5VXNhZ2UgPiA4MCkge1xuICAgICAgdGhpcy5lbWl0KCdoaWdoTWVtb3J5VXNhZ2UnLCBzeXN0ZW1NZXRyaWMpO1xuICAgIH1cbiAgfVxuXG4gIC8vIEdldCBwZXJmb3JtYW5jZSBzdW1tYXJ5XG4gIHB1YmxpYyBnZXRQZXJmb3JtYW5jZVN1bW1hcnkodGltZVJhbmdlOiBudW1iZXIgPSA2MCAqIDYwICogMTAwMCk6IFBlcmZvcm1hbmNlU3VtbWFyeSB7XG4gICAgY29uc3QgY3V0b2ZmVGltZSA9IG5ldyBEYXRlKERhdGUubm93KCkgLSB0aW1lUmFuZ2UpO1xuXG4gICAgY29uc3QgcmVjZW50QXBpTWV0cmljcyA9IHRoaXMuYXBpTWV0cmljcy5maWx0ZXIobSA9PiBtLnRpbWVzdGFtcCA+IGN1dG9mZlRpbWUpO1xuICAgIGNvbnN0IHJlY2VudExhbWJkYU1ldHJpY3MgPSB0aGlzLmxhbWJkYU1ldHJpY3MuZmlsdGVyKG0gPT4gbS50aW1lc3RhbXAgPiBjdXRvZmZUaW1lKTtcbiAgICBjb25zdCByZWNlbnREYXRhYmFzZU1ldHJpY3MgPSB0aGlzLmRhdGFiYXNlTWV0cmljcy5maWx0ZXIobSA9PiBtLnRpbWVzdGFtcCA+IGN1dG9mZlRpbWUpO1xuICAgIGNvbnN0IHJlY2VudFN5c3RlbU1ldHJpY3MgPSB0aGlzLnN5c3RlbU1ldHJpY3MuZmlsdGVyKG0gPT4gbS50aW1lc3RhbXAgPiBjdXRvZmZUaW1lKTtcblxuICAgIHJldHVybiB7XG4gICAgICBhcGlNZXRyaWNzOiB0aGlzLmNhbGN1bGF0ZUFQSU1ldHJpY3NTdW1tYXJ5KHJlY2VudEFwaU1ldHJpY3MpLFxuICAgICAgbGFtYmRhTWV0cmljczogdGhpcy5jYWxjdWxhdGVMYW1iZGFNZXRyaWNzU3VtbWFyeShyZWNlbnRMYW1iZGFNZXRyaWNzKSxcbiAgICAgIGRhdGFiYXNlTWV0cmljczogdGhpcy5jYWxjdWxhdGVEYXRhYmFzZU1ldHJpY3NTdW1tYXJ5KHJlY2VudERhdGFiYXNlTWV0cmljcyksXG4gICAgICBzeXN0ZW1NZXRyaWNzOiB0aGlzLmNhbGN1bGF0ZVN5c3RlbU1ldHJpY3NTdW1tYXJ5KHJlY2VudFN5c3RlbU1ldHJpY3MpXG4gICAgfTtcbiAgfVxuXG4gIHByaXZhdGUgY2FsY3VsYXRlQVBJTWV0cmljc1N1bW1hcnkobWV0cmljczogQVBJTWV0cmljc1tdKTogUGVyZm9ybWFuY2VTdW1tYXJ5WydhcGlNZXRyaWNzJ10ge1xuICAgIGlmIChtZXRyaWNzLmxlbmd0aCA9PT0gMCkge1xuICAgICAgcmV0dXJuIHtcbiAgICAgICAgdG90YWxSZXF1ZXN0czogMCxcbiAgICAgICAgYXZlcmFnZVJlc3BvbnNlVGltZTogMCxcbiAgICAgICAgZXJyb3JSYXRlOiAwLFxuICAgICAgICByZXF1ZXN0c1Blck1pbnV0ZTogMCxcbiAgICAgICAgc2xvd2VzdEVuZHBvaW50czogW11cbiAgICAgIH07XG4gICAgfVxuXG4gICAgY29uc3QgdG90YWxSZXF1ZXN0cyA9IG1ldHJpY3MubGVuZ3RoO1xuICAgIGNvbnN0IGF2ZXJhZ2VSZXNwb25zZVRpbWUgPSBtZXRyaWNzLnJlZHVjZSgoc3VtLCBtKSA9PiBzdW0gKyBtLnJlc3BvbnNlVGltZSwgMCkgLyB0b3RhbFJlcXVlc3RzO1xuICAgIGNvbnN0IGVycm9yQ291bnQgPSBtZXRyaWNzLmZpbHRlcihtID0+IG0uc3RhdHVzQ29kZSA+PSA0MDApLmxlbmd0aDtcbiAgICBjb25zdCBlcnJvclJhdGUgPSAoZXJyb3JDb3VudCAvIHRvdGFsUmVxdWVzdHMpICogMTAwO1xuXG4gICAgLy8gQ2FsY3VsYXRlIHJlcXVlc3RzIHBlciBtaW51dGVcbiAgICBjb25zdCB0aW1lU3BhbiA9IE1hdGgubWF4KDEsIChEYXRlLm5vdygpIC0gbWV0cmljc1swXS50aW1lc3RhbXAuZ2V0VGltZSgpKSAvICg2MCAqIDEwMDApKTtcbiAgICBjb25zdCByZXF1ZXN0c1Blck1pbnV0ZSA9IHRvdGFsUmVxdWVzdHMgLyB0aW1lU3BhbjtcblxuICAgIC8vIENhbGN1bGF0ZSBzbG93ZXN0IGVuZHBvaW50c1xuICAgIGNvbnN0IGVuZHBvaW50U3RhdHMgPSBuZXcgTWFwPHN0cmluZywgeyB0b3RhbFRpbWU6IG51bWJlcjsgY291bnQ6IG51bWJlciB9PigpO1xuICAgIFxuICAgIG1ldHJpY3MuZm9yRWFjaChtZXRyaWMgPT4ge1xuICAgICAgY29uc3Qga2V5ID0gYCR7bWV0cmljLm1ldGhvZH0gJHttZXRyaWMuZW5kcG9pbnR9YDtcbiAgICAgIGNvbnN0IGV4aXN0aW5nID0gZW5kcG9pbnRTdGF0cy5nZXQoa2V5KSB8fCB7IHRvdGFsVGltZTogMCwgY291bnQ6IDAgfTtcbiAgICAgIGVuZHBvaW50U3RhdHMuc2V0KGtleSwge1xuICAgICAgICB0b3RhbFRpbWU6IGV4aXN0aW5nLnRvdGFsVGltZSArIG1ldHJpYy5yZXNwb25zZVRpbWUsXG4gICAgICAgIGNvdW50OiBleGlzdGluZy5jb3VudCArIDFcbiAgICAgIH0pO1xuICAgIH0pO1xuXG4gICAgY29uc3Qgc2xvd2VzdEVuZHBvaW50cyA9IEFycmF5LmZyb20oZW5kcG9pbnRTdGF0cy5lbnRyaWVzKCkpXG4gICAgICAubWFwKChbZW5kcG9pbnQsIHN0YXRzXSkgPT4gKHtcbiAgICAgICAgZW5kcG9pbnQsXG4gICAgICAgIGF2ZXJhZ2VUaW1lOiBzdGF0cy50b3RhbFRpbWUgLyBzdGF0cy5jb3VudCxcbiAgICAgICAgcmVxdWVzdENvdW50OiBzdGF0cy5jb3VudFxuICAgICAgfSkpXG4gICAgICAuc29ydCgoYSwgYikgPT4gYi5hdmVyYWdlVGltZSAtIGEuYXZlcmFnZVRpbWUpXG4gICAgICAuc2xpY2UoMCwgNSk7XG5cbiAgICByZXR1cm4ge1xuICAgICAgdG90YWxSZXF1ZXN0cyxcbiAgICAgIGF2ZXJhZ2VSZXNwb25zZVRpbWUsXG4gICAgICBlcnJvclJhdGUsXG4gICAgICByZXF1ZXN0c1Blck1pbnV0ZSxcbiAgICAgIHNsb3dlc3RFbmRwb2ludHNcbiAgICB9O1xuICB9XG5cbiAgcHJpdmF0ZSBjYWxjdWxhdGVMYW1iZGFNZXRyaWNzU3VtbWFyeShtZXRyaWNzOiBMYW1iZGFNZXRyaWNzW10pOiBQZXJmb3JtYW5jZVN1bW1hcnlbJ2xhbWJkYU1ldHJpY3MnXSB7XG4gICAgaWYgKG1ldHJpY3MubGVuZ3RoID09PSAwKSB7XG4gICAgICByZXR1cm4ge1xuICAgICAgICB0b3RhbEludm9jYXRpb25zOiAwLFxuICAgICAgICBhdmVyYWdlRHVyYXRpb246IDAsXG4gICAgICAgIGNvbGRTdGFydFJhdGU6IDAsXG4gICAgICAgIG1lbW9yeVV0aWxpemF0aW9uOiAwLFxuICAgICAgICBlcnJvclJhdGU6IDBcbiAgICAgIH07XG4gICAgfVxuXG4gICAgY29uc3QgdG90YWxJbnZvY2F0aW9ucyA9IG1ldHJpY3MubGVuZ3RoO1xuICAgIGNvbnN0IGF2ZXJhZ2VEdXJhdGlvbiA9IG1ldHJpY3MucmVkdWNlKChzdW0sIG0pID0+IHN1bSArIG0uZHVyYXRpb24sIDApIC8gdG90YWxJbnZvY2F0aW9ucztcbiAgICBjb25zdCBjb2xkU3RhcnRzID0gbWV0cmljcy5maWx0ZXIobSA9PiBtLmNvbGRTdGFydCkubGVuZ3RoO1xuICAgIGNvbnN0IGNvbGRTdGFydFJhdGUgPSAoY29sZFN0YXJ0cyAvIHRvdGFsSW52b2NhdGlvbnMpICogMTAwO1xuICAgIFxuICAgIGNvbnN0IGF2ZXJhZ2VNZW1vcnlVdGlsaXphdGlvbiA9IG1ldHJpY3MucmVkdWNlKChzdW0sIG0pID0+IHtcbiAgICAgIHJldHVybiBzdW0gKyAobS5tZW1vcnlVc2VkIC8gbS5tZW1vcnlMaW1pdCkgKiAxMDA7XG4gICAgfSwgMCkgLyB0b3RhbEludm9jYXRpb25zO1xuXG4gICAgY29uc3QgZXJyb3JzID0gbWV0cmljcy5maWx0ZXIobSA9PiBtLmVycm9yTWVzc2FnZSkubGVuZ3RoO1xuICAgIGNvbnN0IGVycm9yUmF0ZSA9IChlcnJvcnMgLyB0b3RhbEludm9jYXRpb25zKSAqIDEwMDtcblxuICAgIHJldHVybiB7XG4gICAgICB0b3RhbEludm9jYXRpb25zLFxuICAgICAgYXZlcmFnZUR1cmF0aW9uLFxuICAgICAgY29sZFN0YXJ0UmF0ZSxcbiAgICAgIG1lbW9yeVV0aWxpemF0aW9uOiBhdmVyYWdlTWVtb3J5VXRpbGl6YXRpb24sXG4gICAgICBlcnJvclJhdGVcbiAgICB9O1xuICB9XG5cbiAgcHJpdmF0ZSBjYWxjdWxhdGVEYXRhYmFzZU1ldHJpY3NTdW1tYXJ5KG1ldHJpY3M6IERhdGFiYXNlTWV0cmljc1tdKTogUGVyZm9ybWFuY2VTdW1tYXJ5WydkYXRhYmFzZU1ldHJpY3MnXSB7XG4gICAgaWYgKG1ldHJpY3MubGVuZ3RoID09PSAwKSB7XG4gICAgICByZXR1cm4ge1xuICAgICAgICB0b3RhbE9wZXJhdGlvbnM6IDAsXG4gICAgICAgIGF2ZXJhZ2VMYXRlbmN5OiAwLFxuICAgICAgICByZWFkV3JpdGVSYXRpbzogMCxcbiAgICAgICAgZXJyb3JSYXRlOiAwXG4gICAgICB9O1xuICAgIH1cblxuICAgIGNvbnN0IHRvdGFsT3BlcmF0aW9ucyA9IG1ldHJpY3MubGVuZ3RoO1xuICAgIGNvbnN0IGF2ZXJhZ2VMYXRlbmN5ID0gbWV0cmljcy5yZWR1Y2UoKHN1bSwgbSkgPT4gc3VtICsgbS5kdXJhdGlvbiwgMCkgLyB0b3RhbE9wZXJhdGlvbnM7XG4gICAgXG4gICAgY29uc3QgcmVhZE9wZXJhdGlvbnMgPSBtZXRyaWNzLmZpbHRlcihtID0+IFxuICAgICAgbS5vcGVyYXRpb24udG9Mb3dlckNhc2UoKS5pbmNsdWRlcygnZ2V0JykgfHwgXG4gICAgICBtLm9wZXJhdGlvbi50b0xvd2VyQ2FzZSgpLmluY2x1ZGVzKCdzY2FuJykgfHwgXG4gICAgICBtLm9wZXJhdGlvbi50b0xvd2VyQ2FzZSgpLmluY2x1ZGVzKCdxdWVyeScpXG4gICAgKS5sZW5ndGg7XG4gICAgXG4gICAgY29uc3Qgd3JpdGVPcGVyYXRpb25zID0gdG90YWxPcGVyYXRpb25zIC0gcmVhZE9wZXJhdGlvbnM7XG4gICAgY29uc3QgcmVhZFdyaXRlUmF0aW8gPSB3cml0ZU9wZXJhdGlvbnMgPiAwID8gcmVhZE9wZXJhdGlvbnMgLyB3cml0ZU9wZXJhdGlvbnMgOiByZWFkT3BlcmF0aW9ucztcblxuICAgIGNvbnN0IGVycm9ycyA9IG1ldHJpY3MuZmlsdGVyKG0gPT4gbS5lcnJvck1lc3NhZ2UpLmxlbmd0aDtcbiAgICBjb25zdCBlcnJvclJhdGUgPSAoZXJyb3JzIC8gdG90YWxPcGVyYXRpb25zKSAqIDEwMDtcblxuICAgIHJldHVybiB7XG4gICAgICB0b3RhbE9wZXJhdGlvbnMsXG4gICAgICBhdmVyYWdlTGF0ZW5jeSxcbiAgICAgIHJlYWRXcml0ZVJhdGlvLFxuICAgICAgZXJyb3JSYXRlXG4gICAgfTtcbiAgfVxuXG4gIHByaXZhdGUgY2FsY3VsYXRlU3lzdGVtTWV0cmljc1N1bW1hcnkobWV0cmljczogU3lzdGVtTWV0cmljc1tdKTogUGVyZm9ybWFuY2VTdW1tYXJ5WydzeXN0ZW1NZXRyaWNzJ10ge1xuICAgIGlmIChtZXRyaWNzLmxlbmd0aCA9PT0gMCkge1xuICAgICAgcmV0dXJuIHtcbiAgICAgICAgYXZlcmFnZUNwdVVzYWdlOiAwLFxuICAgICAgICBhdmVyYWdlTWVtb3J5VXNhZ2U6IDAsXG4gICAgICAgIHBlYWtNZW1vcnlVc2FnZTogMCxcbiAgICAgICAgZGlza1VzYWdlOiAwXG4gICAgICB9O1xuICAgIH1cblxuICAgIGNvbnN0IGF2ZXJhZ2VDcHVVc2FnZSA9IG1ldHJpY3MucmVkdWNlKChzdW0sIG0pID0+IHN1bSArIG0uY3B1VXNhZ2UsIDApIC8gbWV0cmljcy5sZW5ndGg7XG4gICAgY29uc3QgYXZlcmFnZU1lbW9yeVVzYWdlID0gbWV0cmljcy5yZWR1Y2UoKHN1bSwgbSkgPT4gc3VtICsgbS5tZW1vcnlVc2FnZSwgMCkgLyBtZXRyaWNzLmxlbmd0aDtcbiAgICBjb25zdCBwZWFrTWVtb3J5VXNhZ2UgPSBNYXRoLm1heCguLi5tZXRyaWNzLm1hcChtID0+IG0ubWVtb3J5VXNhZ2UpKTtcbiAgICBjb25zdCBkaXNrVXNhZ2UgPSBtZXRyaWNzW21ldHJpY3MubGVuZ3RoIC0gMV0uZGlza1VzYWdlOyAvLyBMYXRlc3QgZGlzayB1c2FnZVxuXG4gICAgcmV0dXJuIHtcbiAgICAgIGF2ZXJhZ2VDcHVVc2FnZSxcbiAgICAgIGF2ZXJhZ2VNZW1vcnlVc2FnZSxcbiAgICAgIHBlYWtNZW1vcnlVc2FnZSxcbiAgICAgIGRpc2tVc2FnZVxuICAgIH07XG4gIH1cblxuICAvLyBHZXQgbWV0cmljcyBmb3Igc3BlY2lmaWMgdGltZSByYW5nZXNcbiAgcHVibGljIGdldEFQSU1ldHJpY3ModGltZVJhbmdlOiBudW1iZXIgPSA2MCAqIDYwICogMTAwMCk6IEFQSU1ldHJpY3NbXSB7XG4gICAgY29uc3QgY3V0b2ZmVGltZSA9IG5ldyBEYXRlKERhdGUubm93KCkgLSB0aW1lUmFuZ2UpO1xuICAgIHJldHVybiB0aGlzLmFwaU1ldHJpY3MuZmlsdGVyKG0gPT4gbS50aW1lc3RhbXAgPiBjdXRvZmZUaW1lKTtcbiAgfVxuXG4gIHB1YmxpYyBnZXRMYW1iZGFNZXRyaWNzKHRpbWVSYW5nZTogbnVtYmVyID0gNjAgKiA2MCAqIDEwMDApOiBMYW1iZGFNZXRyaWNzW10ge1xuICAgIGNvbnN0IGN1dG9mZlRpbWUgPSBuZXcgRGF0ZShEYXRlLm5vdygpIC0gdGltZVJhbmdlKTtcbiAgICByZXR1cm4gdGhpcy5sYW1iZGFNZXRyaWNzLmZpbHRlcihtID0+IG0udGltZXN0YW1wID4gY3V0b2ZmVGltZSk7XG4gIH1cblxuICBwdWJsaWMgZ2V0RGF0YWJhc2VNZXRyaWNzKHRpbWVSYW5nZTogbnVtYmVyID0gNjAgKiA2MCAqIDEwMDApOiBEYXRhYmFzZU1ldHJpY3NbXSB7XG4gICAgY29uc3QgY3V0b2ZmVGltZSA9IG5ldyBEYXRlKERhdGUubm93KCkgLSB0aW1lUmFuZ2UpO1xuICAgIHJldHVybiB0aGlzLmRhdGFiYXNlTWV0cmljcy5maWx0ZXIobSA9PiBtLnRpbWVzdGFtcCA+IGN1dG9mZlRpbWUpO1xuICB9XG5cbiAgcHVibGljIGdldFN5c3RlbU1ldHJpY3ModGltZVJhbmdlOiBudW1iZXIgPSA2MCAqIDYwICogMTAwMCk6IFN5c3RlbU1ldHJpY3NbXSB7XG4gICAgY29uc3QgY3V0b2ZmVGltZSA9IG5ldyBEYXRlKERhdGUubm93KCkgLSB0aW1lUmFuZ2UpO1xuICAgIHJldHVybiB0aGlzLnN5c3RlbU1ldHJpY3MuZmlsdGVyKG0gPT4gbS50aW1lc3RhbXAgPiBjdXRvZmZUaW1lKTtcbiAgfVxuXG4gIC8vIEdldCBtZXRyaWNzIGZvciBzcGVjaWZpYyBmdW5jdGlvbnMgb3IgZW5kcG9pbnRzXG4gIHB1YmxpYyBnZXRNZXRyaWNzRm9yRnVuY3Rpb24oZnVuY3Rpb25OYW1lOiBzdHJpbmcsIHRpbWVSYW5nZTogbnVtYmVyID0gNjAgKiA2MCAqIDEwMDApOiB7XG4gICAgYXBpOiBBUElNZXRyaWNzW107XG4gICAgbGFtYmRhOiBMYW1iZGFNZXRyaWNzW107XG4gIH0ge1xuICAgIGNvbnN0IGN1dG9mZlRpbWUgPSBuZXcgRGF0ZShEYXRlLm5vdygpIC0gdGltZVJhbmdlKTtcbiAgICBcbiAgICByZXR1cm4ge1xuICAgICAgYXBpOiB0aGlzLmFwaU1ldHJpY3MuZmlsdGVyKG0gPT4gXG4gICAgICAgIG0uZnVuY3Rpb25OYW1lID09PSBmdW5jdGlvbk5hbWUgJiYgbS50aW1lc3RhbXAgPiBjdXRvZmZUaW1lXG4gICAgICApLFxuICAgICAgbGFtYmRhOiB0aGlzLmxhbWJkYU1ldHJpY3MuZmlsdGVyKG0gPT4gXG4gICAgICAgIG0uZnVuY3Rpb25OYW1lID09PSBmdW5jdGlvbk5hbWUgJiYgbS50aW1lc3RhbXAgPiBjdXRvZmZUaW1lXG4gICAgICApXG4gICAgfTtcbiAgfVxuXG4gIHB1YmxpYyBnZXRNZXRyaWNzRm9yRW5kcG9pbnQoZW5kcG9pbnQ6IHN0cmluZywgbWV0aG9kPzogc3RyaW5nLCB0aW1lUmFuZ2U6IG51bWJlciA9IDYwICogNjAgKiAxMDAwKTogQVBJTWV0cmljc1tdIHtcbiAgICBjb25zdCBjdXRvZmZUaW1lID0gbmV3IERhdGUoRGF0ZS5ub3coKSAtIHRpbWVSYW5nZSk7XG4gICAgXG4gICAgcmV0dXJuIHRoaXMuYXBpTWV0cmljcy5maWx0ZXIobSA9PiBcbiAgICAgIG0uZW5kcG9pbnQgPT09IGVuZHBvaW50ICYmIFxuICAgICAgKCFtZXRob2QgfHwgbS5tZXRob2QgPT09IG1ldGhvZCkgJiZcbiAgICAgIG0udGltZXN0YW1wID4gY3V0b2ZmVGltZVxuICAgICk7XG4gIH1cblxuICAvLyBFeHBvcnQgbWV0cmljc1xuICBwdWJsaWMgZXhwb3J0TWV0cmljcyhmb3JtYXQ6ICdqc29uJyB8ICdjc3YnID0gJ2pzb24nLCB0aW1lUmFuZ2U6IG51bWJlciA9IDYwICogNjAgKiAxMDAwKTogc3RyaW5nIHtcbiAgICBjb25zdCBzdW1tYXJ5ID0gdGhpcy5nZXRQZXJmb3JtYW5jZVN1bW1hcnkodGltZVJhbmdlKTtcbiAgICBcbiAgICBpZiAoZm9ybWF0ID09PSAnanNvbicpIHtcbiAgICAgIHJldHVybiBKU09OLnN0cmluZ2lmeSh7XG4gICAgICAgIHN1bW1hcnksXG4gICAgICAgIHJhd01ldHJpY3M6IHtcbiAgICAgICAgICBhcGk6IHRoaXMuZ2V0QVBJTWV0cmljcyh0aW1lUmFuZ2UpLFxuICAgICAgICAgIGxhbWJkYTogdGhpcy5nZXRMYW1iZGFNZXRyaWNzKHRpbWVSYW5nZSksXG4gICAgICAgICAgZGF0YWJhc2U6IHRoaXMuZ2V0RGF0YWJhc2VNZXRyaWNzKHRpbWVSYW5nZSksXG4gICAgICAgICAgc3lzdGVtOiB0aGlzLmdldFN5c3RlbU1ldHJpY3ModGltZVJhbmdlKVxuICAgICAgICB9XG4gICAgICB9LCBudWxsLCAyKTtcbiAgICB9XG5cbiAgICAvLyBDU1YgZm9ybWF0IC0gc2ltcGxpZmllZCBzdW1tYXJ5XG4gICAgY29uc3QgY3N2RGF0YSA9IFtcbiAgICAgICdNZXRyaWMsVmFsdWUnLFxuICAgICAgYFRvdGFsIEFQSSBSZXF1ZXN0cywke3N1bW1hcnkuYXBpTWV0cmljcy50b3RhbFJlcXVlc3RzfWAsXG4gICAgICBgQXZlcmFnZSBSZXNwb25zZSBUaW1lLCR7c3VtbWFyeS5hcGlNZXRyaWNzLmF2ZXJhZ2VSZXNwb25zZVRpbWUudG9GaXhlZCgyKX1tc2AsXG4gICAgICBgQVBJIEVycm9yIFJhdGUsJHtzdW1tYXJ5LmFwaU1ldHJpY3MuZXJyb3JSYXRlLnRvRml4ZWQoMil9JWAsXG4gICAgICBgVG90YWwgTGFtYmRhIEludm9jYXRpb25zLCR7c3VtbWFyeS5sYW1iZGFNZXRyaWNzLnRvdGFsSW52b2NhdGlvbnN9YCxcbiAgICAgIGBBdmVyYWdlIExhbWJkYSBEdXJhdGlvbiwke3N1bW1hcnkubGFtYmRhTWV0cmljcy5hdmVyYWdlRHVyYXRpb24udG9GaXhlZCgyKX1tc2AsXG4gICAgICBgQ29sZCBTdGFydCBSYXRlLCR7c3VtbWFyeS5sYW1iZGFNZXRyaWNzLmNvbGRTdGFydFJhdGUudG9GaXhlZCgyKX0lYCxcbiAgICAgIGBBdmVyYWdlIENQVSBVc2FnZSwke3N1bW1hcnkuc3lzdGVtTWV0cmljcy5hdmVyYWdlQ3B1VXNhZ2UudG9GaXhlZCgyKX0lYCxcbiAgICAgIGBBdmVyYWdlIE1lbW9yeSBVc2FnZSwke3N1bW1hcnkuc3lzdGVtTWV0cmljcy5hdmVyYWdlTWVtb3J5VXNhZ2UudG9GaXhlZCgyKX0lYFxuICAgIF07XG5cbiAgICByZXR1cm4gY3N2RGF0YS5qb2luKCdcXG4nKTtcbiAgfVxuXG4gIC8vIENsZWFyIG1ldHJpY3NcbiAgcHVibGljIGNsZWFyTWV0cmljcygpOiB2b2lkIHtcbiAgICB0aGlzLmFwaU1ldHJpY3MgPSBbXTtcbiAgICB0aGlzLmxhbWJkYU1ldHJpY3MgPSBbXTtcbiAgICB0aGlzLmRhdGFiYXNlTWV0cmljcyA9IFtdO1xuICAgIHRoaXMuc3lzdGVtTWV0cmljcyA9IFtdO1xuICAgIHRoaXMuZW1pdCgnbWV0cmljc0NsZWFyZWQnKTtcbiAgfVxuXG4gIC8vIFByaXZhdGUgaGVscGVyIG1ldGhvZHNcbiAgcHJpdmF0ZSB0cmltTWV0cmljcyh0eXBlOiAnYXBpJyB8ICdsYW1iZGEnIHwgJ2RhdGFiYXNlJyB8ICdzeXN0ZW0nKTogdm9pZCB7XG4gICAgbGV0IG1ldHJpY3M6IGFueVtdO1xuICAgIFxuICAgIHN3aXRjaCAodHlwZSkge1xuICAgICAgY2FzZSAnYXBpJzpcbiAgICAgICAgbWV0cmljcyA9IHRoaXMuYXBpTWV0cmljcztcbiAgICAgICAgYnJlYWs7XG4gICAgICBjYXNlICdsYW1iZGEnOlxuICAgICAgICBtZXRyaWNzID0gdGhpcy5sYW1iZGFNZXRyaWNzO1xuICAgICAgICBicmVhaztcbiAgICAgIGNhc2UgJ2RhdGFiYXNlJzpcbiAgICAgICAgbWV0cmljcyA9IHRoaXMuZGF0YWJhc2VNZXRyaWNzO1xuICAgICAgICBicmVhaztcbiAgICAgIGNhc2UgJ3N5c3RlbSc6XG4gICAgICAgIG1ldHJpY3MgPSB0aGlzLnN5c3RlbU1ldHJpY3M7XG4gICAgICAgIGJyZWFrO1xuICAgIH1cblxuICAgIGlmIChtZXRyaWNzLmxlbmd0aCA+IHRoaXMubWF4TWV0cmljc0NvdW50KSB7XG4gICAgICBjb25zdCBleGNlc3MgPSBtZXRyaWNzLmxlbmd0aCAtIHRoaXMubWF4TWV0cmljc0NvdW50O1xuICAgICAgbWV0cmljcy5zcGxpY2UoMCwgZXhjZXNzKTtcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIHN0YXJ0Q2xlYW51cEludGVydmFsKCk6IHZvaWQge1xuICAgIHRoaXMuY2xlYW51cEludGVydmFsID0gc2V0SW50ZXJ2YWwoKCkgPT4ge1xuICAgICAgdGhpcy5jbGVhbnVwT2xkTWV0cmljcygpO1xuICAgIH0sIDYwICogNjAgKiAxMDAwKTsgLy8gUnVuIGV2ZXJ5IGhvdXJcbiAgfVxuXG4gIHByaXZhdGUgY2xlYW51cE9sZE1ldHJpY3MoKTogdm9pZCB7XG4gICAgY29uc3QgY3V0b2ZmVGltZSA9IG5ldyBEYXRlKERhdGUubm93KCkgLSB0aGlzLm1heE1ldHJpY3NBZ2UpO1xuICAgIFxuICAgIGNvbnN0IG9yaWdpbmFsQ291bnRzID0ge1xuICAgICAgYXBpOiB0aGlzLmFwaU1ldHJpY3MubGVuZ3RoLFxuICAgICAgbGFtYmRhOiB0aGlzLmxhbWJkYU1ldHJpY3MubGVuZ3RoLFxuICAgICAgZGF0YWJhc2U6IHRoaXMuZGF0YWJhc2VNZXRyaWNzLmxlbmd0aCxcbiAgICAgIHN5c3RlbTogdGhpcy5zeXN0ZW1NZXRyaWNzLmxlbmd0aFxuICAgIH07XG5cbiAgICB0aGlzLmFwaU1ldHJpY3MgPSB0aGlzLmFwaU1ldHJpY3MuZmlsdGVyKG0gPT4gbS50aW1lc3RhbXAgPiBjdXRvZmZUaW1lKTtcbiAgICB0aGlzLmxhbWJkYU1ldHJpY3MgPSB0aGlzLmxhbWJkYU1ldHJpY3MuZmlsdGVyKG0gPT4gbS50aW1lc3RhbXAgPiBjdXRvZmZUaW1lKTtcbiAgICB0aGlzLmRhdGFiYXNlTWV0cmljcyA9IHRoaXMuZGF0YWJhc2VNZXRyaWNzLmZpbHRlcihtID0+IG0udGltZXN0YW1wID4gY3V0b2ZmVGltZSk7XG4gICAgdGhpcy5zeXN0ZW1NZXRyaWNzID0gdGhpcy5zeXN0ZW1NZXRyaWNzLmZpbHRlcihtID0+IG0udGltZXN0YW1wID4gY3V0b2ZmVGltZSk7XG5cbiAgICBjb25zdCByZW1vdmVkQ291bnRzID0ge1xuICAgICAgYXBpOiBvcmlnaW5hbENvdW50cy5hcGkgLSB0aGlzLmFwaU1ldHJpY3MubGVuZ3RoLFxuICAgICAgbGFtYmRhOiBvcmlnaW5hbENvdW50cy5sYW1iZGEgLSB0aGlzLmxhbWJkYU1ldHJpY3MubGVuZ3RoLFxuICAgICAgZGF0YWJhc2U6IG9yaWdpbmFsQ291bnRzLmRhdGFiYXNlIC0gdGhpcy5kYXRhYmFzZU1ldHJpY3MubGVuZ3RoLFxuICAgICAgc3lzdGVtOiBvcmlnaW5hbENvdW50cy5zeXN0ZW0gLSB0aGlzLnN5c3RlbU1ldHJpY3MubGVuZ3RoXG4gICAgfTtcblxuICAgIGNvbnN0IHRvdGFsUmVtb3ZlZCA9IE9iamVjdC52YWx1ZXMocmVtb3ZlZENvdW50cykucmVkdWNlKChzdW0sIGNvdW50KSA9PiBzdW0gKyBjb3VudCwgMCk7XG4gICAgXG4gICAgaWYgKHRvdGFsUmVtb3ZlZCA+IDApIHtcbiAgICAgIGNvbnNvbGUubG9nKGBDbGVhbmVkIHVwICR7dG90YWxSZW1vdmVkfSBvbGQgbWV0cmljc2ApO1xuICAgICAgdGhpcy5lbWl0KCdtZXRyaWNzQ2xlYW51cCcsIHJlbW92ZWRDb3VudHMpO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgc3RhcnRTeXN0ZW1NZXRyaWNzQ29sbGVjdGlvbigpOiB2b2lkIHtcbiAgICAvLyBDb2xsZWN0IHN5c3RlbSBtZXRyaWNzIGV2ZXJ5IDMwIHNlY29uZHNcbiAgICB0aGlzLnN5c3RlbU1ldHJpY3NJbnRlcnZhbCA9IHNldEludGVydmFsKCgpID0+IHtcbiAgICAgIHRoaXMuY29sbGVjdFN5c3RlbU1ldHJpY3MoKTtcbiAgICB9LCAzMCAqIDEwMDApO1xuICB9XG5cbiAgcHJpdmF0ZSBhc3luYyBjb2xsZWN0U3lzdGVtTWV0cmljcygpOiBQcm9taXNlPHZvaWQ+IHtcbiAgICB0cnkge1xuICAgICAgLy8gSW4gYSByZWFsIGltcGxlbWVudGF0aW9uLCB0aGlzIHdvdWxkIGNvbGxlY3QgYWN0dWFsIHN5c3RlbSBtZXRyaWNzXG4gICAgICAvLyBGb3Igbm93LCB3ZSdsbCBzaW11bGF0ZSBzb21lIG1ldHJpY3NcbiAgICAgIGNvbnN0IGNwdVVzYWdlID0gTWF0aC5yYW5kb20oKSAqIDEwMDtcbiAgICAgIGNvbnN0IG1lbW9yeVVzYWdlID0gTWF0aC5yYW5kb20oKSAqIDEwMDtcbiAgICAgIGNvbnN0IGRpc2tVc2FnZSA9IDQ1ICsgTWF0aC5yYW5kb20oKSAqIDIwOyAvLyBTaW11bGF0ZSBkaXNrIHVzYWdlIGJldHdlZW4gNDUtNjUlXG4gICAgICBjb25zdCBuZXR3b3JrSW4gPSBNYXRoLnJhbmRvbSgpICogMTAwMDtcbiAgICAgIGNvbnN0IG5ldHdvcmtPdXQgPSBNYXRoLnJhbmRvbSgpICogMTAwMDtcblxuICAgICAgdGhpcy5yZWNvcmRTeXN0ZW1NZXRyaWMoe1xuICAgICAgICBjcHVVc2FnZSxcbiAgICAgICAgbWVtb3J5VXNhZ2UsXG4gICAgICAgIGRpc2tVc2FnZSxcbiAgICAgICAgbmV0d29ya0luLFxuICAgICAgICBuZXR3b3JrT3V0XG4gICAgICB9KTtcbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgY29uc29sZS5lcnJvcignRmFpbGVkIHRvIGNvbGxlY3Qgc3lzdGVtIG1ldHJpY3M6JywgZXJyb3IpO1xuICAgIH1cbiAgfVxuXG4gIHB1YmxpYyBjbG9zZSgpOiB2b2lkIHtcbiAgICBpZiAodGhpcy5jbGVhbnVwSW50ZXJ2YWwpIHtcbiAgICAgIGNsZWFySW50ZXJ2YWwodGhpcy5jbGVhbnVwSW50ZXJ2YWwpO1xuICAgIH1cbiAgICBcbiAgICBpZiAodGhpcy5zeXN0ZW1NZXRyaWNzSW50ZXJ2YWwpIHtcbiAgICAgIGNsZWFySW50ZXJ2YWwodGhpcy5zeXN0ZW1NZXRyaWNzSW50ZXJ2YWwpO1xuICAgIH1cbiAgICBcbiAgICB0aGlzLmVtaXQoJ2Nsb3NlZCcpO1xuICB9XG59Il19