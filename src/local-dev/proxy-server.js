"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const axios_1 = __importDefault(require("axios"));
const config_manager_1 = require("./config-manager");
const logger_1 = require("../shared/logger");
const middleware_1 = require("./middleware");
const performance_optimizer_1 = require("./performance-optimizer");
const performance_monitor_1 = require("./performance-monitor");
const app = (0, express_1.default)();
const logger = (0, logger_1.createLogger)('proxy-server');
// Load configuration
const config = config_manager_1.configManager.loadConfig();
// Initialize performance optimizer and monitor
const performanceOptimizer = new performance_optimizer_1.PerformanceOptimizer();
const performanceMonitor = new performance_monitor_1.PerformanceMonitor();
// Start performance optimization
performanceOptimizer.start();
performanceMonitor.start();
const routeMappings = [
    // Doctor Basic Info routes
    { path: '/doctors/basic', method: 'GET', lambdaFunction: 'therapists', timeout: 30000 },
    { path: '/doctors/basic', method: 'POST', lambdaFunction: 'therapists', timeout: 30000 },
    { path: '/doctors/basic/:doctorId', method: 'GET', lambdaFunction: 'therapists', timeout: 30000 },
    { path: '/doctors/basic/:doctorId', method: 'PUT', lambdaFunction: 'therapists', timeout: 30000 },
    { path: '/doctors/basic/:doctorId', method: 'DELETE', lambdaFunction: 'therapists', timeout: 30000 },
    // Doctor Profile routes
    { path: '/doctors/profile', method: 'POST', lambdaFunction: 'therapist-profile', timeout: 30000 },
    { path: '/doctors/profile/:doctorId', method: 'GET', lambdaFunction: 'therapist-profile', timeout: 30000 },
    { path: '/doctors/profile/:doctorId', method: 'PUT', lambdaFunction: 'therapist-profile', timeout: 30000 },
    { path: '/doctors/profile/:doctorId/reviews', method: 'POST', lambdaFunction: 'therapist-profile', timeout: 30000 },
    { path: '/doctors/profile/:doctorId/reviews/:reviewId', method: 'PUT', lambdaFunction: 'therapist-profile', timeout: 30000 },
    { path: '/doctors/profile/:doctorId/reviews/:reviewId', method: 'DELETE', lambdaFunction: 'therapist-profile', timeout: 30000 },
    // Consultation Services routes
    { path: '/doctors/services', method: 'POST', lambdaFunction: 'consultation-services', timeout: 30000 },
    { path: '/doctors/services/:doctorId', method: 'GET', lambdaFunction: 'consultation-services', timeout: 30000 },
    { path: '/doctors/services/:doctorId', method: 'PUT', lambdaFunction: 'consultation-services', timeout: 30000 },
    { path: '/doctors/services/:doctorId', method: 'DELETE', lambdaFunction: 'consultation-services', timeout: 30000 },
    // Doctor Availability routes
    { path: '/doctors/availability', method: 'POST', lambdaFunction: 'therapist-availability', timeout: 30000 },
    { path: '/doctors/availability/:doctorId', method: 'GET', lambdaFunction: 'therapist-availability', timeout: 30000 },
    { path: '/doctors/availability/:doctorId', method: 'PUT', lambdaFunction: 'therapist-availability', timeout: 30000 },
    { path: '/doctors/availability/:doctorId', method: 'DELETE', lambdaFunction: 'therapist-availability', timeout: 30000 },
    // Doctor Aggregation routes
    { path: '/doctors/aggregated/:doctorId', method: 'GET', lambdaFunction: 'therapist-aggregation', timeout: 30000 },
    { path: '/doctors/:doctorId/complete', method: 'GET', lambdaFunction: 'therapist-aggregation', timeout: 30000 },
    // Legacy routes
    { path: '/doctors', method: 'GET', lambdaFunction: 'doctors', timeout: 30000 },
    { path: '/doctors', method: 'POST', lambdaFunction: 'doctors', timeout: 30000 },
    { path: '/patients', method: 'GET', lambdaFunction: 'patients', timeout: 30000 },
    { path: '/patients', method: 'POST', lambdaFunction: 'patients', timeout: 30000 },
    { path: '/appointments', method: 'GET', lambdaFunction: 'appointments', timeout: 30000 },
    { path: '/appointments', method: 'POST', lambdaFunction: 'appointments', timeout: 30000 }
];
// Apply middleware in order
app.use(middleware_1.securityHeadersMiddleware);
app.use(middleware_1.corsMiddleware);
// Request ID middleware
app.use((req, res, next) => {
    req.headers['x-request-id'] = req.headers['x-request-id'] ||
        `proxy-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    next();
});
app.use(middleware_1.requestLoggingMiddleware);
app.use((0, middleware_1.timeoutMiddleware)(parseInt(process.env.REQUEST_TIMEOUT || '30000')));
app.use((0, middleware_1.rateLimitMiddleware)(100, 60000)); // 100 requests per minute
app.use(middleware_1.validationMiddleware);
// Body parsing middleware
app.use(express_1.default.json({ limit: process.env.MAX_REQUEST_SIZE || '1mb' }));
app.use(express_1.default.urlencoded({ extended: true, limit: process.env.MAX_REQUEST_SIZE || '1mb' }));
app.use(middleware_1.responseFormattingMiddleware);
// Performance optimization middleware
app.use(async (req, res, next) => {
    const cacheKey = `${req.method}:${req.path}:${JSON.stringify(req.query)}`;
    // Try to get cached response
    const cachedResponse = performanceOptimizer.getCachedResponse(cacheKey);
    if (cachedResponse) {
        logger.debug('Serving cached response', { cacheKey });
        res.set('X-Cache', 'HIT');
        return res.json(cachedResponse);
    }
    // Store original json method to intercept response
    const originalJson = res.json;
    res.json = function (body) {
        // Cache successful responses
        if (res.statusCode >= 200 && res.statusCode < 300) {
            performanceOptimizer.setCachedResponse(cacheKey, body);
            res.set('X-Cache', 'MISS');
        }
        return originalJson.call(this, body);
    };
    next();
});
app.use(middleware_1.authMiddleware);
// Performance statistics endpoint
app.get('/performance/stats', (req, res) => {
    const requestId = req.headers['x-request-id'];
    try {
        const optimizationStats = performanceOptimizer.getOptimizationStats();
        const monitoringStats = performanceMonitor.getStats();
        const performanceReport = performanceMonitor.generateReport(1); // Last hour
        const stats = {
            timestamp: new Date().toISOString(),
            requestId,
            optimization: optimizationStats,
            monitoring: monitoringStats,
            report: performanceReport
        };
        logger.info('Performance stats requested', { requestId });
        res.json(stats);
    }
    catch (error) {
        logger.error('Failed to get performance stats', { requestId }, error);
        res.status(500).json({
            error: 'PERFORMANCE_STATS_ERROR',
            message: 'Failed to retrieve performance statistics',
            requestId,
            timestamp: new Date().toISOString()
        });
    }
});
// Performance report endpoint
app.get('/performance/report', (req, res) => {
    const requestId = req.headers['x-request-id'];
    const hours = parseInt(req.query.hours) || 24;
    try {
        const report = performanceMonitor.generateReport(hours);
        logger.info('Performance report requested', { requestId, hours });
        res.json(report);
    }
    catch (error) {
        logger.error('Failed to generate performance report', { requestId, hours }, error);
        res.status(500).json({
            error: 'PERFORMANCE_REPORT_ERROR',
            message: 'Failed to generate performance report',
            requestId,
            timestamp: new Date().toISOString()
        });
    }
});
// Cache management endpoints
app.post('/performance/cache/clear', (req, res) => {
    const requestId = req.headers['x-request-id'];
    try {
        performanceOptimizer.clearCache();
        logger.info('Cache cleared', { requestId });
        res.json({
            message: 'Cache cleared successfully',
            requestId,
            timestamp: new Date().toISOString()
        });
    }
    catch (error) {
        logger.error('Failed to clear cache', { requestId }, error);
        res.status(500).json({
            error: 'CACHE_CLEAR_ERROR',
            message: 'Failed to clear cache',
            requestId,
            timestamp: new Date().toISOString()
        });
    }
});
// Lambda warmup endpoint
app.post('/performance/warmup', async (req, res) => {
    const requestId = req.headers['x-request-id'];
    try {
        // Trigger immediate warmup
        performanceOptimizer.emit('triggerWarmup');
        logger.info('Lambda warmup triggered', { requestId });
        res.json({
            message: 'Lambda warmup triggered',
            requestId,
            timestamp: new Date().toISOString()
        });
    }
    catch (error) {
        logger.error('Failed to trigger warmup', { requestId }, error);
        res.status(500).json({
            error: 'WARMUP_ERROR',
            message: 'Failed to trigger Lambda warmup',
            requestId,
            timestamp: new Date().toISOString()
        });
    }
});
// Health check endpoint with comprehensive service status
app.get('/health', async (req, res) => {
    const requestId = req.headers['x-request-id'];
    try {
        // Check SAM Local availability
        let samStatus = 'unknown';
        try {
            const samResponse = await axios_1.default.get(`http://localhost:${config.server.samPort}/ping`, {
                timeout: 5000
            });
            samStatus = samResponse.status === 200 ? 'healthy' : 'unhealthy';
        }
        catch (error) {
            samStatus = 'unavailable';
        }
        // Check DynamoDB Local availability
        let dynamoStatus = 'unknown';
        try {
            const dynamoResponse = await axios_1.default.get(`${config.database.endpoint}/`, {
                timeout: 5000
            });
            dynamoStatus = 'healthy';
        }
        catch (error) {
            dynamoStatus = 'unavailable';
        }
        const optimizerStatus = performanceOptimizer.getStatus();
        const monitorStats = performanceMonitor.getStats();
        const healthStatus = {
            status: 'healthy',
            timestamp: new Date().toISOString(),
            environment: config.name,
            requestId,
            services: {
                proxy: 'healthy',
                sam: samStatus,
                dynamodb: dynamoStatus,
                performanceOptimizer: optimizerStatus.isRunning ? 'healthy' : 'stopped',
                performanceMonitor: monitorStats.isRunning ? 'healthy' : 'stopped'
            },
            endpoints: {
                sam: `http://localhost:${config.server.samPort}`,
                dynamodb: config.database.endpoint,
                apiExplorer: `http://localhost:${config.server.apiExplorerPort}`,
                performanceStats: `http://localhost:${config.server.proxyPort}/performance/stats`,
                performanceReport: `http://localhost:${config.server.proxyPort}/performance/report`
            },
            configuration: {
                logLevel: config.logging.level,
                hotSwapEnabled: config.build.hotSwapEnabled,
                watchMode: config.build.watchMode
            },
            performance: {
                optimizer: optimizerStatus,
                monitoring: {
                    isRunning: monitorStats.isRunning,
                    metricsCount: monitorStats.metricsCount,
                    lambdaMetricsCount: monitorStats.lambdaMetricsCount,
                    databaseMetricsCount: monitorStats.databaseMetricsCount
                }
            }
        };
        logger.info('Health check requested', { requestId, status: healthStatus });
        res.status(200).json(healthStatus);
    }
    catch (error) {
        logger.error('Health check failed', { requestId }, error);
        res.status(500).json({
            status: 'unhealthy',
            timestamp: new Date().toISOString(),
            error: 'Health check failed',
            requestId
        });
    }
});
// Function to find matching route
function findRoute(path, method) {
    return routeMappings.find(route => {
        // Convert Express-style path to regex
        const routeRegex = new RegExp('^' + route.path.replace(/:[^/]+/g, '[^/]+') + '$');
        return routeRegex.test(path) && route.method === method;
    }) || null;
}
// Lambda proxy middleware
app.use(async (req, res, next) => {
    const requestId = req.headers['x-request-id'];
    const route = findRoute(req.path, req.method);
    if (!route) {
        logger.warn('No route mapping found', {
            requestId,
            method: req.method,
            path: req.path
        });
        return next();
    }
    try {
        logger.info('Proxying request to Lambda', {
            requestId,
            lambdaFunction: route.lambdaFunction,
            method: req.method,
            path: req.path
        });
        // Construct Lambda event payload
        const lambdaEvent = {
            requestContext: {
                requestId,
                http: {
                    method: req.method,
                    path: req.path,
                    sourceIp: req.ip
                }
            },
            rawPath: req.path,
            queryStringParameters: Object.keys(req.query).length > 0 ? req.query : null,
            headers: req.headers,
            body: req.method !== 'GET' && req.body ? JSON.stringify(req.body) : null
        };
        // Make request to SAM Local
        const samUrl = `http://localhost:${config.server.samPort}/${route.lambdaFunction}`;
        const startTime = Date.now();
        const response = await axios_1.default.post(samUrl, lambdaEvent, {
            timeout: route.timeout,
            headers: {
                'Content-Type': 'application/json',
                'X-Request-ID': requestId
            }
        });
        const duration = Date.now() - startTime;
        // Record performance metrics
        performanceMonitor.recordLambdaMetric({
            functionName: route.lambdaFunction,
            requestId,
            duration,
            memoryUsed: 128, // Placeholder - would come from Lambda response
            memoryLimit: 512, // Placeholder - would come from Lambda configuration
            coldStart: duration > 1000, // Simple heuristic for cold start detection
            billedDuration: Math.ceil(duration / 100) * 100,
            maxMemoryUsed: 128,
            error: response.data.statusCode >= 400 ? `HTTP ${response.data.statusCode}` : undefined
        });
        logger.info('Lambda response received', {
            requestId,
            lambdaFunction: route.lambdaFunction,
            statusCode: response.data.statusCode,
            duration: `${duration}ms`
        });
        // Parse Lambda response
        const lambdaResponse = response.data;
        // Set response headers
        if (lambdaResponse.headers) {
            Object.entries(lambdaResponse.headers).forEach(([key, value]) => {
                res.set(key, value);
            });
        }
        // Set status code and send response
        res.status(lambdaResponse.statusCode || 200);
        if (lambdaResponse.body) {
            try {
                const parsedBody = JSON.parse(lambdaResponse.body);
                res.json(parsedBody);
            }
            catch (parseError) {
                res.send(lambdaResponse.body);
            }
        }
        else {
            res.end();
        }
    }
    catch (error) {
        const duration = Date.now() - Date.now();
        logger.error('Lambda proxy error', {
            requestId,
            lambdaFunction: route.lambdaFunction,
            error: error.message,
            duration: `${duration}ms`
        }, error);
        // Handle different types of errors
        if (error.code === 'ECONNREFUSED') {
            res.status(503).json({
                error: 'SERVICE_UNAVAILABLE',
                message: 'Lambda service is not available',
                requestId,
                timestamp: new Date().toISOString()
            });
        }
        else if (error.code === 'ETIMEDOUT') {
            res.status(504).json({
                error: 'GATEWAY_TIMEOUT',
                message: 'Lambda function timeout',
                requestId,
                timestamp: new Date().toISOString()
            });
        }
        else {
            res.status(500).json({
                error: 'INTERNAL_SERVER_ERROR',
                message: 'Proxy server error',
                requestId,
                timestamp: new Date().toISOString()
            });
        }
    }
});
// Fallback route for unmatched requests
app.all('*', (req, res) => {
    const requestId = req.headers['x-request-id'];
    logger.warn('Route not found', {
        requestId,
        method: req.method,
        path: req.path
    });
    res.status(404).json({
        error: 'NOT_FOUND',
        message: 'Route not found',
        method: req.method,
        path: req.path,
        requestId,
        timestamp: new Date().toISOString(),
        availableRoutes: routeMappings.map(route => ({
            method: route.method,
            path: route.path,
            function: route.lambdaFunction
        }))
    });
});
// Global error handling middleware
app.use(middleware_1.errorHandlingMiddleware);
// Graceful shutdown handling
process.on('SIGINT', () => {
    console.log('\n🛑 Shutting down API Proxy Server...');
    performanceOptimizer.stop();
    performanceMonitor.stop();
    process.exit(0);
});
process.on('SIGTERM', () => {
    console.log('\n🛑 Shutting down API Proxy Server...');
    performanceOptimizer.stop();
    performanceMonitor.stop();
    process.exit(0);
});
// Start server
const port = config.server.proxyPort;
const server = app.listen(port, () => {
    logger.info('API Proxy Server started', {
        port,
        environment: config.name,
        samEndpoint: `http://localhost:${config.server.samPort}`,
        dynamoEndpoint: config.database.endpoint,
        healthCheck: `http://localhost:${port}/health`,
        routeCount: routeMappings.length,
        performanceOptimization: true,
        performanceMonitoring: true
    });
    console.log(`🚀 API Proxy Server running on port ${port}`);
    console.log(`📊 Environment: ${config.name}`);
    console.log(`🔍 Health check: http://localhost:${port}/health`);
    console.log(`📈 Performance stats: http://localhost:${port}/performance/stats`);
    console.log(`📋 Routes configured: ${routeMappings.length}`);
    console.log(`⚡ Performance optimization enabled`);
});
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoicHJveHktc2VydmVyLmpzIiwic291cmNlUm9vdCI6IiIsInNvdXJjZXMiOlsicHJveHktc2VydmVyLnRzIl0sIm5hbWVzIjpbXSwibWFwcGluZ3MiOiI7Ozs7O0FBQUEsc0RBQThCO0FBRzlCLGtEQUEwQjtBQUMxQixxREFBaUQ7QUFDakQsNkNBQWdEO0FBQ2hELDZDQVVzQjtBQUN0QixtRUFBK0Q7QUFDL0QsK0RBQTJEO0FBRTNELE1BQU0sR0FBRyxHQUFHLElBQUEsaUJBQU8sR0FBRSxDQUFDO0FBQ3RCLE1BQU0sTUFBTSxHQUFHLElBQUEscUJBQVksRUFBQyxjQUFjLENBQUMsQ0FBQztBQUU1QyxxQkFBcUI7QUFDckIsTUFBTSxNQUFNLEdBQUcsOEJBQWEsQ0FBQyxVQUFVLEVBQUUsQ0FBQztBQUUxQywrQ0FBK0M7QUFDL0MsTUFBTSxvQkFBb0IsR0FBRyxJQUFJLDRDQUFvQixFQUFFLENBQUM7QUFDeEQsTUFBTSxrQkFBa0IsR0FBRyxJQUFJLHdDQUFrQixFQUFFLENBQUM7QUFFcEQsaUNBQWlDO0FBQ2pDLG9CQUFvQixDQUFDLEtBQUssRUFBRSxDQUFDO0FBQzdCLGtCQUFrQixDQUFDLEtBQUssRUFBRSxDQUFDO0FBVTNCLE1BQU0sYUFBYSxHQUFtQjtJQUNwQywyQkFBMkI7SUFDM0IsRUFBRSxJQUFJLEVBQUUsZ0JBQWdCLEVBQUUsTUFBTSxFQUFFLEtBQUssRUFBRSxjQUFjLEVBQUUsWUFBWSxFQUFFLE9BQU8sRUFBRSxLQUFLLEVBQUU7SUFDdkYsRUFBRSxJQUFJLEVBQUUsZ0JBQWdCLEVBQUUsTUFBTSxFQUFFLE1BQU0sRUFBRSxjQUFjLEVBQUUsWUFBWSxFQUFFLE9BQU8sRUFBRSxLQUFLLEVBQUU7SUFDeEYsRUFBRSxJQUFJLEVBQUUsMEJBQTBCLEVBQUUsTUFBTSxFQUFFLEtBQUssRUFBRSxjQUFjLEVBQUUsWUFBWSxFQUFFLE9BQU8sRUFBRSxLQUFLLEVBQUU7SUFDakcsRUFBRSxJQUFJLEVBQUUsMEJBQTBCLEVBQUUsTUFBTSxFQUFFLEtBQUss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Q0FBQyxDQUFDO0lBQ2hFLE9BQU8sQ0FBQyxHQUFHLENBQUMsMENBQTBDLElBQUksb0JBQW9CLENBQUMsQ0FBQztJQUNoRixPQUFPLENBQUMsR0FBRyxDQUFDLHlCQUF5QixhQUFhLENBQUMsTUFBTSxFQUFFLENBQUMsQ0FBQztJQUM3RCxPQUFPLENBQUMsR0FBRyxDQUFDLG9DQUFvQyxDQUFDLENBQUM7QUFDcEQsQ0FBQyxDQUFDLENBQUMiLCJzb3VyY2VzQ29udGVudCI6WyJpbXBvcnQgZXhwcmVzcyBmcm9tICdleHByZXNzJztcbmltcG9ydCBjb3JzIGZyb20gJ2NvcnMnO1xuaW1wb3J0IG1vcmdhbiBmcm9tICdtb3JnYW4nO1xuaW1wb3J0IGF4aW9zIGZyb20gJ2F4aW9zJztcbmltcG9ydCB7IGNvbmZpZ01hbmFnZXIgfSBmcm9tICcuL2NvbmZpZy1tYW5hZ2VyJztcbmltcG9ydCB7IGNyZWF0ZUxvZ2dlciB9IGZyb20gJy4uL3NoYXJlZC9sb2dnZXInO1xuaW1wb3J0IHtcbiAgYXV0aE1pZGRsZXdhcmUsXG4gIHZhbGlkYXRpb25NaWRkbGV3YXJlLFxuICB0aW1lb3V0TWlkZGxld2FyZSxcbiAgcmVzcG9uc2VGb3JtYXR0aW5nTWlkZGxld2FyZSxcbiAgY29yc01pZGRsZXdhcmUsXG4gIGVycm9ySGFuZGxpbmdNaWRkbGV3YXJlLFxuICByZXF1ZXN0TG9nZ2luZ01pZGRsZXdhcmUsXG4gIHJhdGVMaW1pdE1pZGRsZXdhcmUsXG4gIHNlY3VyaXR5SGVhZGVyc01pZGRsZXdhcmVcbn0gZnJvbSAnLi9taWRkbGV3YXJlJztcbmltcG9ydCB7IFBlcmZvcm1hbmNlT3B0aW1pemVyIH0gZnJvbSAnLi9wZXJmb3JtYW5jZS1vcHRpbWl6ZXInO1xuaW1wb3J0IHsgUGVyZm9ybWFuY2VNb25pdG9yIH0gZnJvbSAnLi9wZXJmb3JtYW5jZS1tb25pdG9yJztcblxuY29uc3QgYXBwID0gZXhwcmVzcygpO1xuY29uc3QgbG9nZ2VyID0gY3JlYXRlTG9nZ2VyKCdwcm94eS1zZXJ2ZXInKTtcblxuLy8gTG9hZCBjb25maWd1cmF0aW9uXG5jb25zdCBjb25maWcgPSBjb25maWdNYW5hZ2VyLmxvYWRDb25maWcoKTtcblxuLy8gSW5pdGlhbGl6ZSBwZXJmb3JtYW5jZSBvcHRpbWl6ZXIgYW5kIG1vbml0b3JcbmNvbnN0IHBlcmZvcm1hbmNlT3B0aW1pemVyID0gbmV3IFBlcmZvcm1hbmNlT3B0aW1pemVyKCk7XG5jb25zdCBwZXJmb3JtYW5jZU1vbml0b3IgPSBuZXcgUGVyZm9ybWFuY2VNb25pdG9yKCk7XG5cbi8vIFN0YXJ0IHBlcmZvcm1hbmNlIG9wdGltaXphdGlvblxucGVyZm9ybWFuY2VPcHRpbWl6ZXIuc3RhcnQoKTtcbnBlcmZvcm1hbmNlTW9uaXRvci5zdGFydCgpO1xuXG4vLyBSb3V0ZSBtYXBwaW5nIGZvciBMYW1iZGEgZnVuY3Rpb25zXG5pbnRlcmZhY2UgUm91dGVNYXBwaW5nIHtcbiAgcGF0aDogc3RyaW5nO1xuICBtZXRob2Q6IHN0cmluZztcbiAgbGFtYmRhRnVuY3Rpb246IHN0cmluZztcbiAgdGltZW91dDogbnVtYmVyO1xufVxuXG5jb25zdCByb3V0ZU1hcHBpbmdzOiBSb3V0ZU1hcHBpbmdbXSA9IFtcbiAgLy8gRG9jdG9yIEJhc2ljIEluZm8gcm91dGVzXG4gIHsgcGF0aDogJy9kb2N0b3JzL2Jhc2ljJywgbWV0aG9kOiAnR0VUJywgbGFtYmRhRnVuY3Rpb246ICd0aGVyYXBpc3RzJywgdGltZW91dDogMzAwMDAgfSxcbiAgeyBwYXRoOiAnL2RvY3RvcnMvYmFzaWMnLCBtZXRob2Q6ICdQT1NUJywgbGFtYmRhRnVuY3Rpb246ICd0aGVyYXBpc3RzJywgdGltZW91dDogMzAwMDAgfSxcbiAgeyBwYXRoOiAnL2RvY3RvcnMvYmFzaWMvOmRvY3RvcklkJywgbWV0aG9kOiAnR0VUJywgbGFtYmRhRnVuY3Rpb246ICd0aGVyYXBpc3RzJywgdGltZW91dDogMzAwMDAgfSxcbiAgeyBwYXRoOiAnL2RvY3RvcnMvYmFzaWMvOmRvY3RvcklkJywgbWV0aG9kOiAnUFVUJywgbGFtYmRhRnVuY3Rpb246ICd0aGVyYXBpc3RzJywgdGltZW91dDogMzAwMDAgfSxcbiAgeyBwYXRoOiAnL2RvY3RvcnMvYmFzaWMvOmRvY3RvcklkJywgbWV0aG9kOiAnREVMRVRFJywgbGFtYmRhRnVuY3Rpb246ICd0aGVyYXBpc3RzJywgdGltZW91dDogMzAwMDAgfSxcbiAgXG4gIC8vIERvY3RvciBQcm9maWxlIHJvdXRlc1xuICB7IHBhdGg6ICcvZG9jdG9ycy9wcm9maWxlJywgbWV0aG9kOiAnUE9TVCcsIGxhbWJkYUZ1bmN0aW9uOiAndGhlcmFwaXN0LXByb2ZpbGUnLCB0aW1lb3V0OiAzMDAwMCB9LFxuICB7IHBhdGg6ICcvZG9jdG9ycy9wcm9maWxlLzpkb2N0b3JJZCcsIG1ldGhvZDogJ0dFVCcsIGxhbWJkYUZ1bmN0aW9uOiAndGhlcmFwaXN0LXByb2ZpbGUnLCB0aW1lb3V0OiAzMDAwMCB9LFxuICB7IHBhdGg6ICcvZG9jdG9ycy9wcm9maWxlLzpkb2N0b3JJZCcsIG1ldGhvZDogJ1BVVCcsIGxhbWJkYUZ1bmN0aW9uOiAndGhlcmFwaXN0LXByb2ZpbGUnLCB0aW1lb3V0OiAzMDAwMCB9LFxuICB7IHBhdGg6ICcvZG9jdG9ycy9wcm9maWxlLzpkb2N0b3JJZC9yZXZpZXdzJywgbWV0aG9kOiAnUE9TVCcsIGxhbWJkYUZ1bmN0aW9uOiAndGhlcmFwaXN0LXByb2ZpbGUnLCB0aW1lb3V0OiAzMDAwMCB9LFxuICB7IHBhdGg6ICcvZG9jdG9ycy9wcm9maWxlLzpkb2N0b3JJZC9yZXZpZXdzLzpyZXZpZXdJZCcsIG1ldGhvZDogJ1BVVCcsIGxhbWJkYUZ1bmN0aW9uOiAndGhlcmFwaXN0LXByb2ZpbGUnLCB0aW1lb3V0OiAzMDAwMCB9LFxuICB7IHBhdGg6ICcvZG9jdG9ycy9wcm9maWxlLzpkb2N0b3JJZC9yZXZpZXdzLzpyZXZpZXdJZCcsIG1ldGhvZDogJ0RFTEVURScsIGxhbWJkYUZ1bmN0aW9uOiAndGhlcmFwaXN0LXByb2ZpbGUnLCB0aW1lb3V0OiAzMDAwMCB9LFxuICBcbiAgLy8gQ29uc3VsdGF0aW9uIFNlcnZpY2VzIHJvdXRlc1xuICB7IHBhdGg6ICcvZG9jdG9ycy9zZXJ2aWNlcycsIG1ldGhvZDogJ1BPU1QnLCBsYW1iZGFGdW5jdGlvbjogJ2NvbnN1bHRhdGlvbi1zZXJ2aWNlcycsIHRpbWVvdXQ6IDMwMDAwIH0sXG4gIHsgcGF0aDogJy9kb2N0b3JzL3NlcnZpY2VzLzpkb2N0b3JJZCcsIG1ldGhvZDogJ0dFVCcsIGxhbWJkYUZ1bmN0aW9uOiAnY29uc3VsdGF0aW9uLXNlcnZpY2VzJywgdGltZW91dDogMzAwMDAgfSxcbiAgeyBwYXRoOiAnL2RvY3RvcnMvc2VydmljZXMvOmRvY3RvcklkJywgbWV0aG9kOiAnUFVUJywgbGFtYmRhRnVuY3Rpb246ICdjb25zdWx0YXRpb24tc2VydmljZXMnLCB0aW1lb3V0OiAzMDAwMCB9LFxuICB7IHBhdGg6ICcvZG9jdG9ycy9zZXJ2aWNlcy86ZG9jdG9ySWQnLCBtZXRob2Q6ICdERUxFVEUnLCBsYW1iZGFGdW5jdGlvbjogJ2NvbnN1bHRhdGlvbi1zZXJ2aWNlcycsIHRpbWVvdXQ6IDMwMDAwIH0sXG4gIFxuICAvLyBEb2N0b3IgQXZhaWxhYmlsaXR5IHJvdXRlc1xuICB7IHBhdGg6ICcvZG9jdG9ycy9hdmFpbGFiaWxpdHknLCBtZXRob2Q6ICdQT1NUJywgbGFtYmRhRnVuY3Rpb246ICd0aGVyYXBpc3QtYXZhaWxhYmlsaXR5JywgdGltZW91dDogMzAwMDAgfSxcbiAgeyBwYXRoOiAnL2RvY3RvcnMvYXZhaWxhYmlsaXR5Lzpkb2N0b3JJZCcsIG1ldGhvZDogJ0dFVCcsIGxhbWJkYUZ1bmN0aW9uOiAndGhlcmFwaXN0LWF2YWlsYWJpbGl0eScsIHRpbWVvdXQ6IDMwMDAwIH0sXG4gIHsgcGF0aDogJy9kb2N0b3JzL2F2YWlsYWJpbGl0eS86ZG9jdG9ySWQnLCBtZXRob2Q6ICdQVVQnLCBsYW1iZGFGdW5jdGlvbjogJ3RoZXJhcGlzdC1hdmFpbGFiaWxpdHknLCB0aW1lb3V0OiAzMDAwMCB9LFxuICB7IHBhdGg6ICcvZG9jdG9ycy9hdmFpbGFiaWxpdHkvOmRvY3RvcklkJywgbWV0aG9kOiAnREVMRVRFJywgbGFtYmRhRnVuY3Rpb246ICd0aGVyYXBpc3QtYXZhaWxhYmlsaXR5JywgdGltZW91dDogMzAwMDAgfSxcbiAgXG4gIC8vIERvY3RvciBBZ2dyZWdhdGlvbiByb3V0ZXNcbiAgeyBwYXRoOiAnL2RvY3RvcnMvYWdncmVnYXRlZC86ZG9jdG9ySWQnLCBtZXRob2Q6ICdHRVQnLCBsYW1iZGFGdW5jdGlvbjogJ3RoZXJhcGlzdC1hZ2dyZWdhdGlvbicsIHRpbWVvdXQ6IDMwMDAwIH0sXG4gIHsgcGF0aDogJy9kb2N0b3JzLzpkb2N0b3JJZC9jb21wbGV0ZScsIG1ldGhvZDogJ0dFVCcsIGxhbWJkYUZ1bmN0aW9uOiAndGhlcmFwaXN0LWFnZ3JlZ2F0aW9uJywgdGltZW91dDogMzAwMDAgfSxcbiAgXG4gIC8vIExlZ2FjeSByb3V0ZXNcbiAgeyBwYXRoOiAnL2RvY3RvcnMnLCBtZXRob2Q6ICdHRVQnLCBsYW1iZGFGdW5jdGlvbjogJ2RvY3RvcnMnLCB0aW1lb3V0OiAzMDAwMCB9LFxuICB7IHBhdGg6ICcvZG9jdG9ycycsIG1ldGhvZDogJ1BPU1QnLCBsYW1iZGFGdW5jdGlvbjogJ2RvY3RvcnMnLCB0aW1lb3V0OiAzMDAwMCB9LFxuICB7IHBhdGg6ICcvcGF0aWVudHMnLCBtZXRob2Q6ICdHRVQnLCBsYW1iZGFGdW5jdGlvbjogJ3BhdGllbnRzJywgdGltZW91dDogMzAwMDAgfSxcbiAgeyBwYXRoOiAnL3BhdGllbnRzJywgbWV0aG9kOiAnUE9TVCcsIGxhbWJkYUZ1bmN0aW9uOiAncGF0aWVudHMnLCB0aW1lb3V0OiAzMDAwMCB9LFxuICB7IHBhdGg6ICcvYXBwb2ludG1lbnRzJywgbWV0aG9kOiAnR0VUJywgbGFtYmRhRnVuY3Rpb246ICdhcHBvaW50bWVudHMnLCB0aW1lb3V0OiAzMDAwMCB9LFxuICB7IHBhdGg6ICcvYXBwb2ludG1lbnRzJywgbWV0aG9kOiAnUE9TVCcsIGxhbWJkYUZ1bmN0aW9uOiAnYXBwb2ludG1lbnRzJywgdGltZW91dDogMzAwMDAgfVxuXTtcblxuLy8gQXBwbHkgbWlkZGxld2FyZSBpbiBvcmRlclxuYXBwLnVzZShzZWN1cml0eUhlYWRlcnNNaWRkbGV3YXJlKTtcbmFwcC51c2UoY29yc01pZGRsZXdhcmUpO1xuXG4vLyBSZXF1ZXN0IElEIG1pZGRsZXdhcmVcbmFwcC51c2UoKHJlcSwgcmVzLCBuZXh0KSA9PiB7XG4gIHJlcS5oZWFkZXJzWyd4LXJlcXVlc3QtaWQnXSA9IHJlcS5oZWFkZXJzWyd4LXJlcXVlc3QtaWQnXSB8fCBcbiAgICBgcHJveHktJHtEYXRlLm5vdygpfS0ke01hdGgucmFuZG9tKCkudG9TdHJpbmcoMzYpLnN1YnN0cigyLCA5KX1gO1xuICBuZXh0KCk7XG59KTtcblxuYXBwLnVzZShyZXF1ZXN0TG9nZ2luZ01pZGRsZXdhcmUpO1xuYXBwLnVzZSh0aW1lb3V0TWlkZGxld2FyZShwYXJzZUludChwcm9jZXNzLmVudi5SRVFVRVNUX1RJTUVPVVQgfHwgJzMwMDAwJykpKTtcbmFwcC51c2UocmF0ZUxpbWl0TWlkZGxld2FyZSgxMDAsIDYwMDAwKSk7IC8vIDEwMCByZXF1ZXN0cyBwZXIgbWludXRlXG5hcHAudXNlKHZhbGlkYXRpb25NaWRkbGV3YXJlKTtcblxuLy8gQm9keSBwYXJzaW5nIG1pZGRsZXdhcmVcbmFwcC51c2UoZXhwcmVzcy5qc29uKHsgbGltaXQ6IHByb2Nlc3MuZW52Lk1BWF9SRVFVRVNUX1NJWkUgfHwgJzFtYicgfSkpO1xuYXBwLnVzZShleHByZXNzLnVybGVuY29kZWQoeyBleHRlbmRlZDogdHJ1ZSwgbGltaXQ6IHByb2Nlc3MuZW52Lk1BWF9SRVFVRVNUX1NJWkUgfHwgJzFtYicgfSkpO1xuXG5hcHAudXNlKHJlc3BvbnNlRm9ybWF0dGluZ01pZGRsZXdhcmUpO1xuXG4vLyBQZXJmb3JtYW5jZSBvcHRpbWl6YXRpb24gbWlkZGxld2FyZVxuYXBwLnVzZShhc3luYyAocmVxLCByZXMsIG5leHQpID0+IHtcbiAgY29uc3QgY2FjaGVLZXkgPSBgJHtyZXEubWV0aG9kfToke3JlcS5wYXRofToke0pTT04uc3RyaW5naWZ5KHJlcS5xdWVyeSl9YDtcbiAgXG4gIC8vIFRyeSB0byBnZXQgY2FjaGVkIHJlc3BvbnNlXG4gIGNvbnN0IGNhY2hlZFJlc3BvbnNlID0gcGVyZm9ybWFuY2VPcHRpbWl6ZXIuZ2V0Q2FjaGVkUmVzcG9uc2UoY2FjaGVLZXkpO1xuICBpZiAoY2FjaGVkUmVzcG9uc2UpIHtcbiAgICBsb2dnZXIuZGVidWcoJ1NlcnZpbmcgY2FjaGVkIHJlc3BvbnNlJywgeyBjYWNoZUtleSB9KTtcbiAgICByZXMuc2V0KCdYLUNhY2hlJywgJ0hJVCcpO1xuICAgIHJldHVybiByZXMuanNvbihjYWNoZWRSZXNwb25zZSk7XG4gIH1cbiAgXG4gIC8vIFN0b3JlIG9yaWdpbmFsIGpzb24gbWV0aG9kIHRvIGludGVyY2VwdCByZXNwb25zZVxuICBjb25zdCBvcmlnaW5hbEpzb24gPSByZXMuanNvbjtcbiAgcmVzLmpzb24gPSBmdW5jdGlvbihib2R5OiBhbnkpIHtcbiAgICAvLyBDYWNoZSBzdWNjZXNzZnVsIHJlc3BvbnNlc1xuICAgIGlmIChyZXMuc3RhdHVzQ29kZSA+PSAyMDAgJiYgcmVzLnN0YXR1c0NvZGUgPCAzMDApIHtcbiAgICAgIHBlcmZvcm1hbmNlT3B0aW1pemVyLnNldENhY2hlZFJlc3BvbnNlKGNhY2hlS2V5LCBib2R5KTtcbiAgICAgIHJlcy5zZXQoJ1gtQ2FjaGUnLCAnTUlTUycpO1xuICAgIH1cbiAgICByZXR1cm4gb3JpZ2luYWxKc29uLmNhbGwodGhpcywgYm9keSk7XG4gIH07XG4gIFxuICBuZXh0KCk7XG59KTtcblxuYXBwLnVzZShhdXRoTWlkZGxld2FyZSk7XG5cbi8vIFBlcmZvcm1hbmNlIHN0YXRpc3RpY3MgZW5kcG9pbnRcbmFwcC5nZXQoJy9wZXJmb3JtYW5jZS9zdGF0cycsIChyZXEsIHJlcykgPT4ge1xuICBjb25zdCByZXF1ZXN0SWQgPSByZXEuaGVhZGVyc1sneC1yZXF1ZXN0LWlkJ10gYXMgc3RyaW5nO1xuICBcbiAgdHJ5IHtcbiAgICBjb25zdCBvcHRpbWl6YXRpb25TdGF0cyA9IHBlcmZvcm1hbmNlT3B0aW1pemVyLmdldE9wdGltaXphdGlvblN0YXRzKCk7XG4gICAgY29uc3QgbW9uaXRvcmluZ1N0YXRzID0gcGVyZm9ybWFuY2VNb25pdG9yLmdldFN0YXRzKCk7XG4gICAgY29uc3QgcGVyZm9ybWFuY2VSZXBvcnQgPSBwZXJmb3JtYW5jZU1vbml0b3IuZ2VuZXJhdGVSZXBvcnQoMSk7IC8vIExhc3QgaG91clxuICAgIFxuICAgIGNvbnN0IHN0YXRzID0ge1xuICAgICAgdGltZXN0YW1wOiBuZXcgRGF0ZSgpLnRvSVNPU3RyaW5nKCksXG4gICAgICByZXF1ZXN0SWQsXG4gICAgICBvcHRpbWl6YXRpb246IG9wdGltaXphdGlvblN0YXRzLFxuICAgICAgbW9uaXRvcmluZzogbW9uaXRvcmluZ1N0YXRzLFxuICAgICAgcmVwb3J0OiBwZXJmb3JtYW5jZVJlcG9ydFxuICAgIH07XG4gICAgXG4gICAgbG9nZ2VyLmluZm8oJ1BlcmZvcm1hbmNlIHN0YXRzIHJlcXVlc3RlZCcsIHsgcmVxdWVzdElkIH0pO1xuICAgIHJlcy5qc29uKHN0YXRzKTtcbiAgICBcbiAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICBsb2dnZXIuZXJyb3IoJ0ZhaWxlZCB0byBnZXQgcGVyZm9ybWFuY2Ugc3RhdHMnLCB7IHJlcXVlc3RJZCB9LCBlcnJvcik7XG4gICAgcmVzLnN0YXR1cyg1MDApLmpzb24oe1xuICAgICAgZXJyb3I6ICdQRVJGT1JNQU5DRV9TVEFUU19FUlJPUicsXG4gICAgICBtZXNzYWdlOiAnRmFpbGVkIHRvIHJldHJpZXZlIHBlcmZvcm1hbmNlIHN0YXRpc3RpY3MnLFxuICAgICAgcmVxdWVzdElkLFxuICAgICAgdGltZXN0YW1wOiBuZXcgRGF0ZSgpLnRvSVNPU3RyaW5nKClcbiAgICB9KTtcbiAgfVxufSk7XG5cbi8vIFBlcmZvcm1hbmNlIHJlcG9ydCBlbmRwb2ludFxuYXBwLmdldCgnL3BlcmZvcm1hbmNlL3JlcG9ydCcsIChyZXEsIHJlcykgPT4ge1xuICBjb25zdCByZXF1ZXN0SWQgPSByZXEuaGVhZGVyc1sneC1yZXF1ZXN0LWlkJ10gYXMgc3RyaW5nO1xuICBjb25zdCBob3VycyA9IHBhcnNlSW50KHJlcS5xdWVyeS5ob3VycyBhcyBzdHJpbmcpIHx8IDI0O1xuICBcbiAgdHJ5IHtcbiAgICBjb25zdCByZXBvcnQgPSBwZXJmb3JtYW5jZU1vbml0b3IuZ2VuZXJhdGVSZXBvcnQoaG91cnMpO1xuICAgIFxuICAgIGxvZ2dlci5pbmZvKCdQZXJmb3JtYW5jZSByZXBvcnQgcmVxdWVzdGVkJywgeyByZXF1ZXN0SWQsIGhvdXJzIH0pO1xuICAgIHJlcy5qc29uKHJlcG9ydCk7XG4gICAgXG4gIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgbG9nZ2VyLmVycm9yKCdGYWlsZWQgdG8gZ2VuZXJhdGUgcGVyZm9ybWFuY2UgcmVwb3J0JywgeyByZXF1ZXN0SWQsIGhvdXJzIH0sIGVycm9yKTtcbiAgICByZXMuc3RhdHVzKDUwMCkuanNvbih7XG4gICAgICBlcnJvcjogJ1BFUkZPUk1BTkNFX1JFUE9SVF9FUlJPUicsXG4gICAgICBtZXNzYWdlOiAnRmFpbGVkIHRvIGdlbmVyYXRlIHBlcmZvcm1hbmNlIHJlcG9ydCcsXG4gICAgICByZXF1ZXN0SWQsXG4gICAgICB0aW1lc3RhbXA6IG5ldyBEYXRlKCkudG9JU09TdHJpbmcoKVxuICAgIH0pO1xuICB9XG59KTtcblxuLy8gQ2FjaGUgbWFuYWdlbWVudCBlbmRwb2ludHNcbmFwcC5wb3N0KCcvcGVyZm9ybWFuY2UvY2FjaGUvY2xlYXInLCAocmVxLCByZXMpID0+IHtcbiAgY29uc3QgcmVxdWVzdElkID0gcmVxLmhlYWRlcnNbJ3gtcmVxdWVzdC1pZCddIGFzIHN0cmluZztcbiAgXG4gIHRyeSB7XG4gICAgcGVyZm9ybWFuY2VPcHRpbWl6ZXIuY2xlYXJDYWNoZSgpO1xuICAgIFxuICAgIGxvZ2dlci5pbmZvKCdDYWNoZSBjbGVhcmVkJywgeyByZXF1ZXN0SWQgfSk7XG4gICAgcmVzLmpzb24oe1xuICAgICAgbWVzc2FnZTogJ0NhY2hlIGNsZWFyZWQgc3VjY2Vzc2Z1bGx5JyxcbiAgICAgIHJlcXVlc3RJZCxcbiAgICAgIHRpbWVzdGFtcDogbmV3IERhdGUoKS50b0lTT1N0cmluZygpXG4gICAgfSk7XG4gICAgXG4gIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgbG9nZ2VyLmVycm9yKCdGYWlsZWQgdG8gY2xlYXIgY2FjaGUnLCB7IHJlcXVlc3RJZCB9LCBlcnJvcik7XG4gICAgcmVzLnN0YXR1cyg1MDApLmpzb24oe1xuICAgICAgZXJyb3I6ICdDQUNIRV9DTEVBUl9FUlJPUicsXG4gICAgICBtZXNzYWdlOiAnRmFpbGVkIHRvIGNsZWFyIGNhY2hlJyxcbiAgICAgIHJlcXVlc3RJZCxcbiAgICAgIHRpbWVzdGFtcDogbmV3IERhdGUoKS50b0lTT1N0cmluZygpXG4gICAgfSk7XG4gIH1cbn0pO1xuXG4vLyBMYW1iZGEgd2FybXVwIGVuZHBvaW50XG5hcHAucG9zdCgnL3BlcmZvcm1hbmNlL3dhcm11cCcsIGFzeW5jIChyZXEsIHJlcykgPT4ge1xuICBjb25zdCByZXF1ZXN0SWQgPSByZXEuaGVhZGVyc1sneC1yZXF1ZXN0LWlkJ10gYXMgc3RyaW5nO1xuICBcbiAgdHJ5IHtcbiAgICAvLyBUcmlnZ2VyIGltbWVkaWF0ZSB3YXJtdXBcbiAgICBwZXJmb3JtYW5jZU9wdGltaXplci5lbWl0KCd0cmlnZ2VyV2FybXVwJyk7XG4gICAgXG4gICAgbG9nZ2VyLmluZm8oJ0xhbWJkYSB3YXJtdXAgdHJpZ2dlcmVkJywgeyByZXF1ZXN0SWQgfSk7XG4gICAgcmVzLmpzb24oe1xuICAgICAgbWVzc2FnZTogJ0xhbWJkYSB3YXJtdXAgdHJpZ2dlcmVkJyxcbiAgICAgIHJlcXVlc3RJZCxcbiAgICAgIHRpbWVzdGFtcDogbmV3IERhdGUoKS50b0lTT1N0cmluZygpXG4gICAgfSk7XG4gICAgXG4gIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgbG9nZ2VyLmVycm9yKCdGYWlsZWQgdG8gdHJpZ2dlciB3YXJtdXAnLCB7IHJlcXVlc3RJZCB9LCBlcnJvcik7XG4gICAgcmVzLnN0YXR1cyg1MDApLmpzb24oe1xuICAgICAgZXJyb3I6ICdXQVJNVVBfRVJST1InLFxuICAgICAgbWVzc2FnZTogJ0ZhaWxlZCB0byB0cmlnZ2VyIExhbWJkYSB3YXJtdXAnLFxuICAgICAgcmVxdWVzdElkLFxuICAgICAgdGltZXN0YW1wOiBuZXcgRGF0ZSgpLnRvSVNPU3RyaW5nKClcbiAgICB9KTtcbiAgfVxufSk7XG5cbi8vIEhlYWx0aCBjaGVjayBlbmRwb2ludCB3aXRoIGNvbXByZWhlbnNpdmUgc2VydmljZSBzdGF0dXNcbmFwcC5nZXQoJy9oZWFsdGgnLCBhc3luYyAocmVxLCByZXMpID0+IHtcbiAgY29uc3QgcmVxdWVzdElkID0gcmVxLmhlYWRlcnNbJ3gtcmVxdWVzdC1pZCddIGFzIHN0cmluZztcbiAgXG4gIHRyeSB7XG4gICAgLy8gQ2hlY2sgU0FNIExvY2FsIGF2YWlsYWJpbGl0eVxuICAgIGxldCBzYW1TdGF0dXMgPSAndW5rbm93bic7XG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IHNhbVJlc3BvbnNlID0gYXdhaXQgYXhpb3MuZ2V0KGBodHRwOi8vbG9jYWxob3N0OiR7Y29uZmlnLnNlcnZlci5zYW1Qb3J0fS9waW5nYCwge1xuICAgICAgICB0aW1lb3V0OiA1MDAwXG4gICAgICB9KTtcbiAgICAgIHNhbVN0YXR1cyA9IHNhbVJlc3BvbnNlLnN0YXR1cyA9PT0gMjAwID8gJ2hlYWx0aHknIDogJ3VuaGVhbHRoeSc7XG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIHNhbVN0YXR1cyA9ICd1bmF2YWlsYWJsZSc7XG4gICAgfVxuICAgIFxuICAgIC8vIENoZWNrIER5bmFtb0RCIExvY2FsIGF2YWlsYWJpbGl0eVxuICAgIGxldCBkeW5hbW9TdGF0dXMgPSAndW5rbm93bic7XG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IGR5bmFtb1Jlc3BvbnNlID0gYXdhaXQgYXhpb3MuZ2V0KGAke2NvbmZpZy5kYXRhYmFzZS5lbmRwb2ludH0vYCwge1xuICAgICAgICB0aW1lb3V0OiA1MDAwXG4gICAgICB9KTtcbiAgICAgIGR5bmFtb1N0YXR1cyA9ICdoZWFsdGh5JztcbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgZHluYW1vU3RhdHVzID0gJ3VuYXZhaWxhYmxlJztcbiAgICB9XG4gICAgXG4gICAgY29uc3Qgb3B0aW1pemVyU3RhdHVzID0gcGVyZm9ybWFuY2VPcHRpbWl6ZXIuZ2V0U3RhdHVzKCk7XG4gICAgY29uc3QgbW9uaXRvclN0YXRzID0gcGVyZm9ybWFuY2VNb25pdG9yLmdldFN0YXRzKCk7XG4gICAgXG4gICAgY29uc3QgaGVhbHRoU3RhdHVzID0ge1xuICAgICAgc3RhdHVzOiAnaGVhbHRoeScsXG4gICAgICB0aW1lc3RhbXA6IG5ldyBEYXRlKCkudG9JU09TdHJpbmcoKSxcbiAgICAgIGVudmlyb25tZW50OiBjb25maWcubmFtZSxcbiAgICAgIHJlcXVlc3RJZCxcbiAgICAgIHNlcnZpY2VzOiB7XG4gICAgICAgIHByb3h5OiAnaGVhbHRoeScsXG4gICAgICAgIHNhbTogc2FtU3RhdHVzLFxuICAgICAgICBkeW5hbW9kYjogZHluYW1vU3RhdHVzLFxuICAgICAgICBwZXJmb3JtYW5jZU9wdGltaXplcjogb3B0aW1pemVyU3RhdHVzLmlzUnVubmluZyA/ICdoZWFsdGh5JyA6ICdzdG9wcGVkJyxcbiAgICAgICAgcGVyZm9ybWFuY2VNb25pdG9yOiBtb25pdG9yU3RhdHMuaXNSdW5uaW5nID8gJ2hlYWx0aHknIDogJ3N0b3BwZWQnXG4gICAgICB9LFxuICAgICAgZW5kcG9pbnRzOiB7XG4gICAgICAgIHNhbTogYGh0dHA6Ly9sb2NhbGhvc3Q6JHtjb25maWcuc2VydmVyLnNhbVBvcnR9YCxcbiAgICAgICAgZHluYW1vZGI6IGNvbmZpZy5kYXRhYmFzZS5lbmRwb2ludCxcbiAgICAgICAgYXBpRXhwbG9yZXI6IGBodHRwOi8vbG9jYWxob3N0OiR7Y29uZmlnLnNlcnZlci5hcGlFeHBsb3JlclBvcnR9YCxcbiAgICAgICAgcGVyZm9ybWFuY2VTdGF0czogYGh0dHA6Ly9sb2NhbGhvc3Q6JHtjb25maWcuc2VydmVyLnByb3h5UG9ydH0vcGVyZm9ybWFuY2Uvc3RhdHNgLFxuICAgICAgICBwZXJmb3JtYW5jZVJlcG9ydDogYGh0dHA6Ly9sb2NhbGhvc3Q6JHtjb25maWcuc2VydmVyLnByb3h5UG9ydH0vcGVyZm9ybWFuY2UvcmVwb3J0YFxuICAgICAgfSxcbiAgICAgIGNvbmZpZ3VyYXRpb246IHtcbiAgICAgICAgbG9nTGV2ZWw6IGNvbmZpZy5sb2dnaW5nLmxldmVsLFxuICAgICAgICBob3RTd2FwRW5hYmxlZDogY29uZmlnLmJ1aWxkLmhvdFN3YXBFbmFibGVkLFxuICAgICAgICB3YXRjaE1vZGU6IGNvbmZpZy5idWlsZC53YXRjaE1vZGVcbiAgICAgIH0sXG4gICAgICBwZXJmb3JtYW5jZToge1xuICAgICAgICBvcHRpbWl6ZXI6IG9wdGltaXplclN0YXR1cyxcbiAgICAgICAgbW9uaXRvcmluZzoge1xuICAgICAgICAgIGlzUnVubmluZzogbW9uaXRvclN0YXRzLmlzUnVubmluZyxcbiAgICAgICAgICBtZXRyaWNzQ291bnQ6IG1vbml0b3JTdGF0cy5tZXRyaWNzQ291bnQsXG4gICAgICAgICAgbGFtYmRhTWV0cmljc0NvdW50OiBtb25pdG9yU3RhdHMubGFtYmRhTWV0cmljc0NvdW50LFxuICAgICAgICAgIGRhdGFiYXNlTWV0cmljc0NvdW50OiBtb25pdG9yU3RhdHMuZGF0YWJhc2VNZXRyaWNzQ291bnRcbiAgICAgICAgfVxuICAgICAgfVxuICAgIH07XG4gICAgXG4gICAgbG9nZ2VyLmluZm8oJ0hlYWx0aCBjaGVjayByZXF1ZXN0ZWQnLCB7IHJlcXVlc3RJZCwgc3RhdHVzOiBoZWFsdGhTdGF0dXMgfSk7XG4gICAgcmVzLnN0YXR1cygyMDApLmpzb24oaGVhbHRoU3RhdHVzKTtcbiAgICBcbiAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICBsb2dnZXIuZXJyb3IoJ0hlYWx0aCBjaGVjayBmYWlsZWQnLCB7IHJlcXVlc3RJZCB9LCBlcnJvcik7XG4gICAgcmVzLnN0YXR1cyg1MDApLmpzb24oe1xuICAgICAgc3RhdHVzOiAndW5oZWFsdGh5JyxcbiAgICAgIHRpbWVzdGFtcDogbmV3IERhdGUoKS50b0lTT1N0cmluZygpLFxuICAgICAgZXJyb3I6ICdIZWFsdGggY2hlY2sgZmFpbGVkJyxcbiAgICAgIHJlcXVlc3RJZFxuICAgIH0pO1xuICB9XG59KTtcblxuLy8gRnVuY3Rpb24gdG8gZmluZCBtYXRjaGluZyByb3V0ZVxuZnVuY3Rpb24gZmluZFJvdXRlKHBhdGg6IHN0cmluZywgbWV0aG9kOiBzdHJpbmcpOiBSb3V0ZU1hcHBpbmcgfCBudWxsIHtcbiAgcmV0dXJuIHJvdXRlTWFwcGluZ3MuZmluZChyb3V0ZSA9PiB7XG4gICAgLy8gQ29udmVydCBFeHByZXNzLXN0eWxlIHBhdGggdG8gcmVnZXhcbiAgICBjb25zdCByb3V0ZVJlZ2V4ID0gbmV3IFJlZ0V4cChcbiAgICAgICdeJyArIHJvdXRlLnBhdGgucmVwbGFjZSgvOlteL10rL2csICdbXi9dKycpICsgJyQnXG4gICAgKTtcbiAgICByZXR1cm4gcm91dGVSZWdleC50ZXN0KHBhdGgpICYmIHJvdXRlLm1ldGhvZCA9PT0gbWV0aG9kO1xuICB9KSB8fCBudWxsO1xufVxuXG4vLyBMYW1iZGEgcHJveHkgbWlkZGxld2FyZVxuYXBwLnVzZShhc3luYyAocmVxLCByZXMsIG5leHQpID0+IHtcbiAgY29uc3QgcmVxdWVzdElkID0gcmVxLmhlYWRlcnNbJ3gtcmVxdWVzdC1pZCddIGFzIHN0cmluZztcbiAgY29uc3Qgcm91dGUgPSBmaW5kUm91dGUocmVxLnBhdGgsIHJlcS5tZXRob2QpO1xuICBcbiAgaWYgKCFyb3V0ZSkge1xuICAgIGxvZ2dlci53YXJuKCdObyByb3V0ZSBtYXBwaW5nIGZvdW5kJywge1xuICAgICAgcmVxdWVzdElkLFxuICAgICAgbWV0aG9kOiByZXEubWV0aG9kLFxuICAgICAgcGF0aDogcmVxLnBhdGhcbiAgICB9KTtcbiAgICByZXR1cm4gbmV4dCgpO1xuICB9XG4gIFxuICB0cnkge1xuICAgIGxvZ2dlci5pbmZvKCdQcm94eWluZyByZXF1ZXN0IHRvIExhbWJkYScsIHtcbiAgICAgIHJlcXVlc3RJZCxcbiAgICAgIGxhbWJkYUZ1bmN0aW9uOiByb3V0ZS5sYW1iZGFGdW5jdGlvbixcbiAgICAgIG1ldGhvZDogcmVxLm1ldGhvZCxcbiAgICAgIHBhdGg6IHJlcS5wYXRoXG4gICAgfSk7XG4gICAgXG4gICAgLy8gQ29uc3RydWN0IExhbWJkYSBldmVudCBwYXlsb2FkXG4gICAgY29uc3QgbGFtYmRhRXZlbnQgPSB7XG4gICAgICByZXF1ZXN0Q29udGV4dDoge1xuICAgICAgICByZXF1ZXN0SWQsXG4gICAgICAgIGh0dHA6IHtcbiAgICAgICAgICBtZXRob2Q6IHJlcS5tZXRob2QsXG4gICAgICAgICAgcGF0aDogcmVxLnBhdGgsXG4gICAgICAgICAgc291cmNlSXA6IHJlcS5pcFxuICAgICAgICB9XG4gICAgICB9LFxuICAgICAgcmF3UGF0aDogcmVxLnBhdGgsXG4gICAgICBxdWVyeVN0cmluZ1BhcmFtZXRlcnM6IE9iamVjdC5rZXlzKHJlcS5xdWVyeSkubGVuZ3RoID4gMCA/IHJlcS5xdWVyeSA6IG51bGwsXG4gICAgICBoZWFkZXJzOiByZXEuaGVhZGVycyxcbiAgICAgIGJvZHk6IHJlcS5tZXRob2QgIT09ICdHRVQnICYmIHJlcS5ib2R5ID8gSlNPTi5zdHJpbmdpZnkocmVxLmJvZHkpIDogbnVsbFxuICAgIH07XG4gICAgXG4gICAgLy8gTWFrZSByZXF1ZXN0IHRvIFNBTSBMb2NhbFxuICAgIGNvbnN0IHNhbVVybCA9IGBodHRwOi8vbG9jYWxob3N0OiR7Y29uZmlnLnNlcnZlci5zYW1Qb3J0fS8ke3JvdXRlLmxhbWJkYUZ1bmN0aW9ufWA7XG4gICAgY29uc3Qgc3RhcnRUaW1lID0gRGF0ZS5ub3coKTtcbiAgICBcbiAgICBjb25zdCByZXNwb25zZSA9IGF3YWl0IGF4aW9zLnBvc3Qoc2FtVXJsLCBsYW1iZGFFdmVudCwge1xuICAgICAgdGltZW91dDogcm91dGUudGltZW91dCxcbiAgICAgIGhlYWRlcnM6IHtcbiAgICAgICAgJ0NvbnRlbnQtVHlwZSc6ICdhcHBsaWNhdGlvbi9qc29uJyxcbiAgICAgICAgJ1gtUmVxdWVzdC1JRCc6IHJlcXVlc3RJZFxuICAgICAgfVxuICAgIH0pO1xuICAgIFxuICAgIGNvbnN0IGR1cmF0aW9uID0gRGF0ZS5ub3coKSAtIHN0YXJ0VGltZTtcbiAgICBcbiAgICAvLyBSZWNvcmQgcGVyZm9ybWFuY2UgbWV0cmljc1xuICAgIHBlcmZvcm1hbmNlTW9uaXRvci5yZWNvcmRMYW1iZGFNZXRyaWMoe1xuICAgICAgZnVuY3Rpb25OYW1lOiByb3V0ZS5sYW1iZGFGdW5jdGlvbixcbiAgICAgIHJlcXVlc3RJZCxcbiAgICAgIGR1cmF0aW9uLFxuICAgICAgbWVtb3J5VXNlZDogMTI4LCAvLyBQbGFjZWhvbGRlciAtIHdvdWxkIGNvbWUgZnJvbSBMYW1iZGEgcmVzcG9uc2VcbiAgICAgIG1lbW9yeUxpbWl0OiA1MTIsIC8vIFBsYWNlaG9sZGVyIC0gd291bGQgY29tZSBmcm9tIExhbWJkYSBjb25maWd1cmF0aW9uXG4gICAgICBjb2xkU3RhcnQ6IGR1cmF0aW9uID4gMTAwMCwgLy8gU2ltcGxlIGhldXJpc3RpYyBmb3IgY29sZCBzdGFydCBkZXRlY3Rpb25cbiAgICAgIGJpbGxlZER1cmF0aW9uOiBNYXRoLmNlaWwoZHVyYXRpb24gLyAxMDApICogMTAwLFxuICAgICAgbWF4TWVtb3J5VXNlZDogMTI4LFxuICAgICAgZXJyb3I6IHJlc3BvbnNlLmRhdGEuc3RhdHVzQ29kZSA+PSA0MDAgPyBgSFRUUCAke3Jlc3BvbnNlLmRhdGEuc3RhdHVzQ29kZX1gIDogdW5kZWZpbmVkXG4gICAgfSk7XG4gICAgXG4gICAgbG9nZ2VyLmluZm8oJ0xhbWJkYSByZXNwb25zZSByZWNlaXZlZCcsIHtcbiAgICAgIHJlcXVlc3RJZCxcbiAgICAgIGxhbWJkYUZ1bmN0aW9uOiByb3V0ZS5sYW1iZGFGdW5jdGlvbixcbiAgICAgIHN0YXR1c0NvZGU6IHJlc3BvbnNlLmRhdGEuc3RhdHVzQ29kZSxcbiAgICAgIGR1cmF0aW9uOiBgJHtkdXJhdGlvbn1tc2BcbiAgICB9KTtcbiAgICBcbiAgICAvLyBQYXJzZSBMYW1iZGEgcmVzcG9uc2VcbiAgICBjb25zdCBsYW1iZGFSZXNwb25zZSA9IHJlc3BvbnNlLmRhdGE7XG4gICAgXG4gICAgLy8gU2V0IHJlc3BvbnNlIGhlYWRlcnNcbiAgICBpZiAobGFtYmRhUmVzcG9uc2UuaGVhZGVycykge1xuICAgICAgT2JqZWN0LmVudHJpZXMobGFtYmRhUmVzcG9uc2UuaGVhZGVycykuZm9yRWFjaCgoW2tleSwgdmFsdWVdKSA9PiB7XG4gICAgICAgIHJlcy5zZXQoa2V5LCB2YWx1ZSBhcyBzdHJpbmcpO1xuICAgICAgfSk7XG4gICAgfVxuICAgIFxuICAgIC8vIFNldCBzdGF0dXMgY29kZSBhbmQgc2VuZCByZXNwb25zZVxuICAgIHJlcy5zdGF0dXMobGFtYmRhUmVzcG9uc2Uuc3RhdHVzQ29kZSB8fCAyMDApO1xuICAgIFxuICAgIGlmIChsYW1iZGFSZXNwb25zZS5ib2R5KSB7XG4gICAgICB0cnkge1xuICAgICAgICBjb25zdCBwYXJzZWRCb2R5ID0gSlNPTi5wYXJzZShsYW1iZGFSZXNwb25zZS5ib2R5KTtcbiAgICAgICAgcmVzLmpzb24ocGFyc2VkQm9keSk7XG4gICAgICB9IGNhdGNoIChwYXJzZUVycm9yKSB7XG4gICAgICAgIHJlcy5zZW5kKGxhbWJkYVJlc3BvbnNlLmJvZHkpO1xuICAgICAgfVxuICAgIH0gZWxzZSB7XG4gICAgICByZXMuZW5kKCk7XG4gICAgfVxuICAgIFxuICB9IGNhdGNoIChlcnJvcjogYW55KSB7XG4gICAgY29uc3QgZHVyYXRpb24gPSBEYXRlLm5vdygpIC0gRGF0ZS5ub3coKTtcbiAgICBcbiAgICBsb2dnZXIuZXJyb3IoJ0xhbWJkYSBwcm94eSBlcnJvcicsIHtcbiAgICAgIHJlcXVlc3RJZCxcbiAgICAgIGxhbWJkYUZ1bmN0aW9uOiByb3V0ZS5sYW1iZGFGdW5jdGlvbixcbiAgICAgIGVycm9yOiBlcnJvci5tZXNzYWdlLFxuICAgICAgZHVyYXRpb246IGAke2R1cmF0aW9ufW1zYFxuICAgIH0sIGVycm9yKTtcbiAgICBcbiAgICAvLyBIYW5kbGUgZGlmZmVyZW50IHR5cGVzIG9mIGVycm9yc1xuICAgIGlmIChlcnJvci5jb2RlID09PSAnRUNPTk5SRUZVU0VEJykge1xuICAgICAgcmVzLnN0YXR1cyg1MDMpLmpzb24oe1xuICAgICAgICBlcnJvcjogJ1NFUlZJQ0VfVU5BVkFJTEFCTEUnLFxuICAgICAgICBtZXNzYWdlOiAnTGFtYmRhIHNlcnZpY2UgaXMgbm90IGF2YWlsYWJsZScsXG4gICAgICAgIHJlcXVlc3RJZCxcbiAgICAgICAgdGltZXN0YW1wOiBuZXcgRGF0ZSgpLnRvSVNPU3RyaW5nKClcbiAgICAgIH0pO1xuICAgIH0gZWxzZSBpZiAoZXJyb3IuY29kZSA9PT0gJ0VUSU1FRE9VVCcpIHtcbiAgICAgIHJlcy5zdGF0dXMoNTA0KS5qc29uKHtcbiAgICAgICAgZXJyb3I6ICdHQVRFV0FZX1RJTUVPVVQnLFxuICAgICAgICBtZXNzYWdlOiAnTGFtYmRhIGZ1bmN0aW9uIHRpbWVvdXQnLFxuICAgICAgICByZXF1ZXN0SWQsXG4gICAgICAgIHRpbWVzdGFtcDogbmV3IERhdGUoKS50b0lTT1N0cmluZygpXG4gICAgICB9KTtcbiAgICB9IGVsc2Uge1xuICAgICAgcmVzLnN0YXR1cyg1MDApLmpzb24oe1xuICAgICAgICBlcnJvcjogJ0lOVEVSTkFMX1NFUlZFUl9FUlJPUicsXG4gICAgICAgIG1lc3NhZ2U6ICdQcm94eSBzZXJ2ZXIgZXJyb3InLFxuICAgICAgICByZXF1ZXN0SWQsXG4gICAgICAgIHRpbWVzdGFtcDogbmV3IERhdGUoKS50b0lTT1N0cmluZygpXG4gICAgICB9KTtcbiAgICB9XG4gIH1cbn0pO1xuXG4vLyBGYWxsYmFjayByb3V0ZSBmb3IgdW5tYXRjaGVkIHJlcXVlc3RzXG5hcHAuYWxsKCcqJywgKHJlcSwgcmVzKSA9PiB7XG4gIGNvbnN0IHJlcXVlc3RJZCA9IHJlcS5oZWFkZXJzWyd4LXJlcXVlc3QtaWQnXSBhcyBzdHJpbmc7XG4gIFxuICBsb2dnZXIud2FybignUm91dGUgbm90IGZvdW5kJywge1xuICAgIHJlcXVlc3RJZCxcbiAgICBtZXRob2Q6IHJlcS5tZXRob2QsXG4gICAgcGF0aDogcmVxLnBhdGhcbiAgfSk7XG4gIFxuICByZXMuc3RhdHVzKDQwNCkuanNvbih7XG4gICAgZXJyb3I6ICdOT1RfRk9VTkQnLFxuICAgIG1lc3NhZ2U6ICdSb3V0ZSBub3QgZm91bmQnLFxuICAgIG1ldGhvZDogcmVxLm1ldGhvZCxcbiAgICBwYXRoOiByZXEucGF0aCxcbiAgICByZXF1ZXN0SWQsXG4gICAgdGltZXN0YW1wOiBuZXcgRGF0ZSgpLnRvSVNPU3RyaW5nKCksXG4gICAgYXZhaWxhYmxlUm91dGVzOiByb3V0ZU1hcHBpbmdzLm1hcChyb3V0ZSA9PiAoe1xuICAgICAgbWV0aG9kOiByb3V0ZS5tZXRob2QsXG4gICAgICBwYXRoOiByb3V0ZS5wYXRoLFxuICAgICAgZnVuY3Rpb246IHJvdXRlLmxhbWJkYUZ1bmN0aW9uXG4gICAgfSkpXG4gIH0pO1xufSk7XG5cbi8vIEdsb2JhbCBlcnJvciBoYW5kbGluZyBtaWRkbGV3YXJlXG5hcHAudXNlKGVycm9ySGFuZGxpbmdNaWRkbGV3YXJlKTtcblxuLy8gR3JhY2VmdWwgc2h1dGRvd24gaGFuZGxpbmdcbnByb2Nlc3Mub24oJ1NJR0lOVCcsICgpID0+IHtcbiAgY29uc29sZS5sb2coJ1xcbvCfm5EgU2h1dHRpbmcgZG93biBBUEkgUHJveHkgU2VydmVyLi4uJyk7XG4gIFxuICBwZXJmb3JtYW5jZU9wdGltaXplci5zdG9wKCk7XG4gIHBlcmZvcm1hbmNlTW9uaXRvci5zdG9wKCk7XG4gIFxuICBwcm9jZXNzLmV4aXQoMCk7XG59KTtcblxucHJvY2Vzcy5vbignU0lHVEVSTScsICgpID0+IHtcbiAgY29uc29sZS5sb2coJ1xcbvCfm5EgU2h1dHRpbmcgZG93biBBUEkgUHJveHkgU2VydmVyLi4uJyk7XG4gIFxuICBwZXJmb3JtYW5jZU9wdGltaXplci5zdG9wKCk7XG4gIHBlcmZvcm1hbmNlTW9uaXRvci5zdG9wKCk7XG4gIFxuICBwcm9jZXNzLmV4aXQoMCk7XG59KTtcblxuLy8gU3RhcnQgc2VydmVyXG5jb25zdCBwb3J0ID0gY29uZmlnLnNlcnZlci5wcm94eVBvcnQ7XG5jb25zdCBzZXJ2ZXIgPSBhcHAubGlzdGVuKHBvcnQsICgpID0+IHtcbiAgbG9nZ2VyLmluZm8oJ0FQSSBQcm94eSBTZXJ2ZXIgc3RhcnRlZCcsIHtcbiAgICBwb3J0LFxuICAgIGVudmlyb25tZW50OiBjb25maWcubmFtZSxcbiAgICBzYW1FbmRwb2ludDogYGh0dHA6Ly9sb2NhbGhvc3Q6JHtjb25maWcuc2VydmVyLnNhbVBvcnR9YCxcbiAgICBkeW5hbW9FbmRwb2ludDogY29uZmlnLmRhdGFiYXNlLmVuZHBvaW50LFxuICAgIGhlYWx0aENoZWNrOiBgaHR0cDovL2xvY2FsaG9zdDoke3BvcnR9L2hlYWx0aGAsXG4gICAgcm91dGVDb3VudDogcm91dGVNYXBwaW5ncy5sZW5ndGgsXG4gICAgcGVyZm9ybWFuY2VPcHRpbWl6YXRpb246IHRydWUsXG4gICAgcGVyZm9ybWFuY2VNb25pdG9yaW5nOiB0cnVlXG4gIH0pO1xuICBcbiAgY29uc29sZS5sb2coYPCfmoAgQVBJIFByb3h5IFNlcnZlciBydW5uaW5nIG9uIHBvcnQgJHtwb3J0fWApO1xuICBjb25zb2xlLmxvZyhg8J+TiiBFbnZpcm9ubWVudDogJHtjb25maWcubmFtZX1gKTtcbiAgY29uc29sZS5sb2coYPCflI0gSGVhbHRoIGNoZWNrOiBodHRwOi8vbG9jYWxob3N0OiR7cG9ydH0vaGVhbHRoYCk7XG4gIGNvbnNvbGUubG9nKGDwn5OIIFBlcmZvcm1hbmNlIHN0YXRzOiBodHRwOi8vbG9jYWxob3N0OiR7cG9ydH0vcGVyZm9ybWFuY2Uvc3RhdHNgKTtcbiAgY29uc29sZS5sb2coYPCfk4sgUm91dGVzIGNvbmZpZ3VyZWQ6ICR7cm91dGVNYXBwaW5ncy5sZW5ndGh9YCk7XG4gIGNvbnNvbGUubG9nKGDimqEgUGVyZm9ybWFuY2Ugb3B0aW1pemF0aW9uIGVuYWJsZWRgKTtcbn0pOyJdfQ==