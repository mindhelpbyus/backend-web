import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import axios from 'axios';
import { configManager } from './config-manager';
import { createLogger } from '../shared/logger';
import {
  authMiddleware,
  validationMiddleware,
  timeoutMiddleware,
  responseFormattingMiddleware,
  corsMiddleware,
  errorHandlingMiddleware,
  requestLoggingMiddleware,
  rateLimitMiddleware,
  securityHeadersMiddleware
} from './middleware';
import { PerformanceOptimizer } from './performance-optimizer';
import { PerformanceMonitor } from './performance-monitor';

const app = express();
const logger = createLogger('proxy-server');

// Load configuration
const config = configManager.loadConfig();

// Initialize performance optimizer and monitor
const performanceOptimizer = new PerformanceOptimizer();
const performanceMonitor = new PerformanceMonitor();

// Start performance optimization
performanceOptimizer.start();
performanceMonitor.start();

// Route mapping for Lambda functions
interface RouteMapping {
  path: string;
  method: string;
  lambdaFunction: string;
  timeout: number;
}

const routeMappings: RouteMapping[] = [
  // Doctor Basic Info routes
  { path: '/doctors/basic', method: 'GET', lambdaFunction: 'therapist-basic-info', timeout: 30000 },
  { path: '/doctors/basic', method: 'POST', lambdaFunction: 'therapist-basic-info', timeout: 30000 },
  { path: '/doctors/basic/:doctorId', method: 'GET', lambdaFunction: 'therapist-basic-info', timeout: 30000 },
  { path: '/doctors/basic/:doctorId', method: 'PUT', lambdaFunction: 'therapist-basic-info', timeout: 30000 },
  { path: '/doctors/basic/:doctorId', method: 'DELETE', lambdaFunction: 'therapist-basic-info', timeout: 30000 },
  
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
app.use(securityHeadersMiddleware);
app.use(corsMiddleware);

// Request ID middleware
app.use((req, res, next) => {
  req.headers['x-request-id'] = req.headers['x-request-id'] || 
    `proxy-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  next();
});

app.use(requestLoggingMiddleware);
app.use(timeoutMiddleware(parseInt(process.env.REQUEST_TIMEOUT || '30000')));
app.use(rateLimitMiddleware(100, 60000)); // 100 requests per minute
app.use(validationMiddleware);

// Body parsing middleware
app.use(express.json({ limit: process.env.MAX_REQUEST_SIZE || '1mb' }));
app.use(express.urlencoded({ extended: true, limit: process.env.MAX_REQUEST_SIZE || '1mb' }));

app.use(responseFormattingMiddleware);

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
  res.json = function(body: any) {
    // Cache successful responses
    if (res.statusCode >= 200 && res.statusCode < 300) {
      performanceOptimizer.setCachedResponse(cacheKey, body);
      res.set('X-Cache', 'MISS');
    }
    return originalJson.call(this, body);
  };
  
  next();
});

app.use(authMiddleware);

// Performance statistics endpoint
app.get('/performance/stats', (req, res) => {
  const requestId = req.headers['x-request-id'] as string;
  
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
    
  } catch (error) {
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
  const requestId = req.headers['x-request-id'] as string;
  const hours = parseInt(req.query.hours as string) || 24;
  
  try {
    const report = performanceMonitor.generateReport(hours);
    
    logger.info('Performance report requested', { requestId, hours });
    res.json(report);
    
  } catch (error) {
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
  const requestId = req.headers['x-request-id'] as string;
  
  try {
    performanceOptimizer.clearCache();
    
    logger.info('Cache cleared', { requestId });
    res.json({
      message: 'Cache cleared successfully',
      requestId,
      timestamp: new Date().toISOString()
    });
    
  } catch (error) {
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
  const requestId = req.headers['x-request-id'] as string;
  
  try {
    // Trigger immediate warmup
    performanceOptimizer.emit('triggerWarmup');
    
    logger.info('Lambda warmup triggered', { requestId });
    res.json({
      message: 'Lambda warmup triggered',
      requestId,
      timestamp: new Date().toISOString()
    });
    
  } catch (error) {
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
  const requestId = req.headers['x-request-id'] as string;
  
  try {
    // Check SAM Local availability
    let samStatus = 'unknown';
    try {
      const samResponse = await axios.get(`http://localhost:${config.server.samPort}/ping`, {
        timeout: 5000
      });
      samStatus = samResponse.status === 200 ? 'healthy' : 'unhealthy';
    } catch (error) {
      samStatus = 'unavailable';
    }
    
    // Check DynamoDB Local availability
    let dynamoStatus = 'unknown';
    try {
      const dynamoResponse = await axios.get(`${config.database.endpoint}/`, {
        timeout: 5000
      });
      dynamoStatus = 'healthy';
    } catch (error) {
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
    
  } catch (error) {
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
function findRoute(path: string, method: string): RouteMapping | null {
  return routeMappings.find(route => {
    // Convert Express-style path to regex
    const routeRegex = new RegExp(
      '^' + route.path.replace(/:[^/]+/g, '[^/]+') + '$'
    );
    return routeRegex.test(path) && route.method === method;
  }) || null;
}

// Lambda proxy middleware
app.use(async (req, res, next) => {
  const requestId = req.headers['x-request-id'] as string;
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
    
    const response = await axios.post(samUrl, lambdaEvent, {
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
        res.set(key, value as string);
      });
    }
    
    // Set status code and send response
    res.status(lambdaResponse.statusCode || 200);
    
    if (lambdaResponse.body) {
      try {
        const parsedBody = JSON.parse(lambdaResponse.body);
        res.json(parsedBody);
      } catch (parseError) {
        res.send(lambdaResponse.body);
      }
    } else {
      res.end();
    }
    
  } catch (error: any) {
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
    } else if (error.code === 'ETIMEDOUT') {
      res.status(504).json({
        error: 'GATEWAY_TIMEOUT',
        message: 'Lambda function timeout',
        requestId,
        timestamp: new Date().toISOString()
      });
    } else {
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
  const requestId = req.headers['x-request-id'] as string;
  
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
app.use(errorHandlingMiddleware);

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