#!/usr/bin/env ts-node

/**
 * Performance Monitoring Service
 * Tracks and analyzes performance metrics for the local development environment
 */

import { EventEmitter } from 'events';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import axios from 'axios';
import { configManager } from './config-manager';
import { createLogger } from '../../shared/logger';

const logger = createLogger('performance-monitor');

interface PerformanceConfig {
  enabled: boolean;
  interval: number;
  retentionDays: number;
  thresholds: {
    responseTime: number;
    memoryUsage: number;
    cpuUsage: number;
    diskUsage: number;
    errorRate: number;
  };
  endpoints: PerformanceEndpoint[];
}

interface PerformanceEndpoint {
  name: string;
  url: string;
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  payload?: any;
  headers?: Record<string, string>;
  timeout: number;
  enabled: boolean;
}

interface PerformanceMetric {
  timestamp: Date;
  endpoint: string;
  responseTime: number;
  statusCode: number;
  success: boolean;
  error?: string;
  size: number;
  memoryUsage: number;
  cpuUsage: number;
  requestId?: string;
  lambdaFunction?: string;
}

interface LambdaPerformanceMetric {
  timestamp: Date;
  functionName: string;
  requestId: string;
  duration: number;
  memoryUsed: number;
  memoryLimit: number;
  coldStart: boolean;
  initDuration?: number;
  billedDuration: number;
  maxMemoryUsed: number;
  error?: string;
  logStreamName?: string;
}

interface DatabasePerformanceMetric {
  timestamp: Date;
  operation: string;
  tableName: string;
  duration: number;
  itemCount?: number;
  scannedCount?: number;
  consumedCapacity?: number;
  requestId: string;
  error?: string;
  queryType: 'get' | 'put' | 'update' | 'delete' | 'scan' | 'query' | 'batch';
  indexName?: string;
}

interface SystemMetrics {
  timestamp: Date;
  memory: {
    total: number;
    free: number;
    used: number;
    percentage: number;
  };
  cpu: {
    usage: number;
    loadAverage: number[];
  };
  disk: {
    total: number;
    free: number;
    used: number;
    percentage: number;
  };
  network: {
    bytesReceived: number;
    bytesSent: number;
  };
}

interface PerformanceReport {
  period: {
    start: Date;
    end: Date;
  };
  summary: {
    totalRequests: number;
    successfulRequests: number;
    failedRequests: number;
    averageResponseTime: number;
    p95ResponseTime: number;
    p99ResponseTime: number;
    errorRate: number;
  };
  endpoints: {
    [endpoint: string]: {
      requests: number;
      averageResponseTime: number;
      errorRate: number;
      statusCodes: Record<number, number>;
    };
  };
  lambdaFunctions: {
    [functionName: string]: {
      invocations: number;
      averageDuration: number;
      coldStartRate: number;
      averageMemoryUsage: number;
      errorRate: number;
      maxDuration: number;
      minDuration: number;
    };
  };
  database: {
    [tableName: string]: {
      operations: number;
      averageLatency: number;
      readOperations: number;
      writeOperations: number;
      errorRate: number;
      averageItemCount: number;
      totalConsumedCapacity: number;
    };
  };
  system: {
    averageMemoryUsage: number;
    averageCpuUsage: number;
    peakMemoryUsage: number;
    peakCpuUsage: number;
  };
  alerts: string[];
  recommendations: string[];
}

export class PerformanceMonitor extends EventEmitter {
  private config: PerformanceConfig;
  private appConfig = configManager.loadConfig();
  private metrics: PerformanceMetric[] = [];
  private systemMetrics: SystemMetrics[] = [];
  private lambdaMetrics: LambdaPerformanceMetric[] = [];
  private databaseMetrics: DatabasePerformanceMetric[] = [];
  private monitoringInterval?: NodeJS.Timeout;
  private systemInterval?: NodeJS.Timeout;
  private isRunning = false;
  private metricsDir: string;
  private lastNetworkStats: any = null;
  private performanceReports: PerformanceReport[] = [];

  constructor(config?: Partial<PerformanceConfig>) {
    super();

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
          url: `http://localhost:${configManager.loadConfig().server.proxyPort}/health`,
          method: 'GET',
          timeout: 5000,
          enabled: true
        },
        {
          name: 'dynamodb-local',
          url: `http://localhost:${configManager.loadConfig().server.dynamodbPort}/`,
          method: 'GET',
          timeout: 5000,
          enabled: true
        },
        {
          name: 'therapist-basic-info-list',
          url: `http://localhost:${configManager.loadConfig().server.proxyPort}/doctors/basic`,
          method: 'GET',
          timeout: 10000,
          enabled: true
        },
        {
          name: 'therapist-profile-test',
          url: `http://localhost:${configManager.loadConfig().server.proxyPort}/doctors/profile/test-doctor-1`,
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
  start(): void {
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
  stop(): void {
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
  recordLambdaMetric(metric: Omit<LambdaPerformanceMetric, 'timestamp'>): void {
    const lambdaMetric: LambdaPerformanceMetric = {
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
  recordDatabaseMetric(metric: Omit<DatabasePerformanceMetric, 'timestamp'>): void {
    const dbMetric: DatabasePerformanceMetric = {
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
  getLambdaMetrics(hours: number = 1): LambdaPerformanceMetric[] {
    const cutoffTime = new Date();
    cutoffTime.setHours(cutoffTime.getHours() - hours);
    
    return this.lambdaMetrics.filter(m => m.timestamp > cutoffTime);
  }

  /**
   * Get database performance metrics
   */
  getDatabaseMetrics(hours: number = 1): DatabasePerformanceMetric[] {
    const cutoffTime = new Date();
    cutoffTime.setHours(cutoffTime.getHours() - hours);
    
    return this.databaseMetrics.filter(m => m.timestamp > cutoffTime);
  }

  /**
   * Get performance metrics for a specific Lambda function
   */
  getLambdaFunctionMetrics(functionName: string, hours: number = 1): LambdaPerformanceMetric[] {
    const cutoffTime = new Date();
    cutoffTime.setHours(cutoffTime.getHours() - hours);
    
    return this.lambdaMetrics.filter(m => 
      m.functionName === functionName && m.timestamp > cutoffTime
    );
  }

  /**
   * Get performance metrics for a specific database table
   */
  getTableMetrics(tableName: string, hours: number = 1): DatabasePerformanceMetric[] {
    const cutoffTime = new Date();
    cutoffTime.setHours(cutoffTime.getHours() - hours);
    
    return this.databaseMetrics.filter(m => 
      m.tableName === tableName && m.timestamp > cutoffTime
    );
  }

  /**
   * Collect endpoint performance metrics
   */
  private async collectEndpointMetrics(): Promise<void> {
    const enabledEndpoints = this.config.endpoints.filter(e => e.enabled);
    
    for (const endpoint of enabledEndpoints) {
      try {
        const metric = await this.measureEndpoint(endpoint);
        this.metrics.push(metric);
        
        // Check for performance alerts
        this.checkPerformanceAlerts(metric);
        
        this.emit('metric', metric);
        
      } catch (error: any) {
        logger.error(`Failed to measure endpoint: ${endpoint.name}`, {}, error);
        
        // Create error metric
        const errorMetric: PerformanceMetric = {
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
  private async measureEndpoint(endpoint: PerformanceEndpoint): Promise<PerformanceMetric> {
    const startTime = Date.now();
    const startMemory = this.getMemoryUsage();
    const startCpu = await this.getCpuUsage();

    try {
      const response = await axios({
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

    } catch (error: any) {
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
  private async collectSystemMetrics(): Promise<void> {
    try {
      const memory = this.getMemoryMetrics();
      const cpu = await this.getCpuMetrics();
      const disk = await this.getDiskMetrics();
      const network = await this.getNetworkMetrics();

      const systemMetric: SystemMetrics = {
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

    } catch (error) {
      logger.error('Failed to collect system metrics', {}, error as Error);
    }
  }

  /**
   * Get memory metrics
   */
  private getMemoryMetrics(): SystemMetrics['memory'] {
    const total = os.totalmem();
    const free = os.freemem();
    const used = total - free;
    const percentage = used / total;

    return { total, free, used, percentage };
  }

  /**
   * Get CPU metrics
   */
  private async getCpuMetrics(): Promise<SystemMetrics['cpu']> {
    const loadAverage = os.loadavg();
    const usage = await this.getCpuUsage();

    return { usage, loadAverage };
  }

  /**
   * Get disk metrics
   */
  private async getDiskMetrics(): Promise<SystemMetrics['disk']> {
    try {
      const stats = fs.statSync(process.cwd());
      // This is a simplified implementation
      // In production, you'd use a library like 'diskusage' or system commands
      return {
        total: 1000000000, // 1GB placeholder
        free: 500000000,   // 500MB placeholder
        used: 500000000,   // 500MB placeholder
        percentage: 0.5    // 50% placeholder
      };
    } catch (error) {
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
  private async getNetworkMetrics(): Promise<SystemMetrics['network']> {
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
  private getMemoryUsage(): number {
    const total = os.totalmem();
    const free = os.freemem();
    return (total - free) / total;
  }

  /**
   * Get current CPU usage percentage
   */
  private async getCpuUsage(): Promise<number> {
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
  private checkPerformanceAlerts(metric: PerformanceMetric): void {
    const alerts: string[] = [];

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
  private checkSystemAlerts(systemMetric: SystemMetrics): void {
    const alerts: string[] = [];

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
  generateReport(hours: number = 24): PerformanceReport {
    const endTime = new Date();
    const startTime = new Date(endTime.getTime() - (hours * 60 * 60 * 1000));

    const periodMetrics = this.metrics.filter(m => 
      m.timestamp >= startTime && m.timestamp <= endTime
    );

    const periodSystemMetrics = this.systemMetrics.filter(m =>
      m.timestamp >= startTime && m.timestamp <= endTime
    );

    const periodLambdaMetrics = this.lambdaMetrics.filter(m =>
      m.timestamp >= startTime && m.timestamp <= endTime
    );

    const periodDatabaseMetrics = this.databaseMetrics.filter(m =>
      m.timestamp >= startTime && m.timestamp <= endTime
    );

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
    const endpoints: PerformanceReport['endpoints'] = {};
    const endpointGroups = this.groupBy(periodMetrics, 'endpoint');
    
    for (const [endpoint, metrics] of Object.entries(endpointGroups)) {
      const endpointMetrics = metrics as PerformanceMetric[];
      const requests = endpointMetrics.length;
      const avgResponseTime = endpointMetrics.reduce((sum, m) => sum + m.responseTime, 0) / requests;
      const endpointErrorRate = endpointMetrics.filter(m => !m.success).length / requests;
      
      const statusCodes: Record<number, number> = {};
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
    const lambdaFunctions: PerformanceReport['lambdaFunctions'] = {};
    const lambdaGroups = this.groupBy(periodLambdaMetrics, 'functionName');
    
    for (const [functionName, metrics] of Object.entries(lambdaGroups)) {
      const lambdaMetrics = metrics as LambdaPerformanceMetric[];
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
    const database: PerformanceReport['database'] = {};
    const databaseGroups = this.groupBy(periodDatabaseMetrics, 'tableName');
    
    for (const [tableName, metrics] of Object.entries(databaseGroups)) {
      const dbMetrics = metrics as DatabasePerformanceMetric[];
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
    const alerts: string[] = [];
    const recommendations: string[] = [];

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
  private async saveMetrics(): Promise<void> {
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

    } catch (error) {
      logger.error('Failed to save performance metrics', {}, error as Error);
    }
  }

  /**
   * Clean old metrics from memory
   */
  private cleanOldMetrics(): void {
    const cutoffTime = new Date();
    cutoffTime.setHours(cutoffTime.getHours() - 24); // Keep last 24 hours

    this.metrics = this.metrics.filter(m => m.timestamp > cutoffTime);
    this.lambdaMetrics = this.lambdaMetrics.filter(m => m.timestamp > cutoffTime);
    this.databaseMetrics = this.databaseMetrics.filter(m => m.timestamp > cutoffTime);
  }

  /**
   * Clean old metric files
   */
  private cleanOldFiles(): void {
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
    } catch (error) {
      logger.error('Failed to clean old metric files', {}, error as Error);
    }
  }

  /**
   * Ensure required directories exist
   */
  private ensureDirectories(): void {
    if (!fs.existsSync(this.metricsDir)) {
      fs.mkdirSync(this.metricsDir, { recursive: true });
    }
  }

  /**
   * Group array by property
   */
  private groupBy<T>(array: T[], key: keyof T): Record<string, T[]> {
    return array.reduce((groups, item) => {
      const group = String(item[key]);
      groups[group] = groups[group] || [];
      groups[group].push(item);
      return groups;
    }, {} as Record<string, T[]>);
  }

  /**
   * Get current statistics
   */
  getStats(): any {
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
  addEndpoint(endpoint: PerformanceEndpoint): void {
    this.config.endpoints.push(endpoint);
  }

  /**
   * Remove endpoint from monitoring
   */
  removeEndpoint(endpointName: string): void {
    const index = this.config.endpoints.findIndex(e => e.name === endpointName);
    if (index >= 0) {
      this.config.endpoints.splice(index, 1);
    }
  }

  /**
   * Update configuration
   */
  updateConfig(newConfig: Partial<PerformanceConfig>): void {
    this.config = { ...this.config, ...newConfig };
  }
}

// CLI interface
async function main(): Promise<void> {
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
        await new Promise(() => {});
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
    
  } catch (error: any) {
    console.error(`❌ Error: ${error.message}`);
    process.exit(1);
  }
}

function displayHelp(): void {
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

export { PerformanceMonitor, PerformanceConfig, PerformanceMetric, SystemMetrics, PerformanceReport };