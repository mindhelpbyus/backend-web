import { createLogger } from '../shared/logger';
import { APIValidator, ValidationTest, ValidationResult } from './api-validator';
import { ValidationReporter } from './validation-reporter';

const logger = createLogger('performance-benchmarker');

export interface BenchmarkConfig {
  warmupRequests: number;
  benchmarkRequests: number;
  concurrency: number;
  timeout: number;
  thresholds: {
    averageResponseTime: number;
    p95ResponseTime: number;
    p99ResponseTime: number;
    errorRate: number;
    throughput: number;
  };
}

export interface BenchmarkResult {
  endpoint: string;
  method: string;
  totalRequests: number;
  successfulRequests: number;
  failedRequests: number;
  averageResponseTime: number;
  medianResponseTime: number;
  p95ResponseTime: number;
  p99ResponseTime: number;
  minResponseTime: number;
  maxResponseTime: number;
  throughput: number;
  errorRate: number;
  duration: number;
  responseTimes: number[];
  errors: string[];
  thresholdViolations: string[];
}

export interface BenchmarkReport {
  timestamp: string;
  config: BenchmarkConfig;
  results: BenchmarkResult[];
  summary: {
    totalEndpoints: number;
    totalRequests: number;
    overallSuccessRate: number;
    overallAverageResponseTime: number;
    overallThroughput: number;
    thresholdViolations: number;
  };
  recommendations: string[];
}

export interface RegressionTestConfig {
  baselineFile?: string;
  tolerances: {
    responseTimeIncrease: number; // percentage
    throughputDecrease: number; // percentage
    errorRateIncrease: number; // percentage
  };
  criticalEndpoints: string[];
}

export interface RegressionResult {
  endpoint: string;
  metric: string;
  baseline: number;
  current: number;
  change: number;
  changePercentage: number;
  isRegression: boolean;
  severity: 'low' | 'medium' | 'high' | 'critical';
}

export interface RegressionReport {
  timestamp: string;
  baselineTimestamp?: string;
  regressions: RegressionResult[];
  improvements: RegressionResult[];
  summary: {
    totalRegressions: number;
    criticalRegressions: number;
    totalImprovements: number;
    overallStatus: 'pass' | 'warning' | 'fail';
  };
}

export class PerformanceBenchmarker {
  private validator: APIValidator;
  private reporter: ValidationReporter;
  private defaultConfig: BenchmarkConfig;

  constructor(baseUrl?: string) {
    this.validator = new APIValidator(baseUrl);
    this.reporter = new ValidationReporter();
    this.defaultConfig = {
      warmupRequests: 10,
      benchmarkRequests: 100,
      concurrency: 5,
      timeout: 30000,
      thresholds: {
        averageResponseTime: 2000, // 2 seconds
        p95ResponseTime: 5000, // 5 seconds
        p99ResponseTime: 10000, // 10 seconds
        errorRate: 5, // 5%
        throughput: 10 // 10 requests per second
      }
    };
  }

  /**
   * Run performance benchmark for all endpoints
   */
  async runBenchmark(config: Partial<BenchmarkConfig> = {}): Promise<BenchmarkReport> {
    const benchmarkConfig = { ...this.defaultConfig, ...config };
    
    logger.info('Starting performance benchmark', {
      warmupRequests: benchmarkConfig.warmupRequests,
      benchmarkRequests: benchmarkConfig.benchmarkRequests,
      concurrency: benchmarkConfig.concurrency
    });

    const testSuites = this.getPerformanceTestSuites();
    const results: BenchmarkResult[] = [];

    for (const test of testSuites) {
      const result = await this.benchmarkEndpoint(test, benchmarkConfig);
      results.push(result);
    }

    const report = this.generateBenchmarkReport(results, benchmarkConfig);
    
    logger.info('Performance benchmark completed', {
      totalEndpoints: report.summary.totalEndpoints,
      overallSuccessRate: report.summary.overallSuccessRate,
      overallAverageResponseTime: report.summary.overallAverageResponseTime,
      thresholdViolations: report.summary.thresholdViolations
    });

    return report;
  }

  /**
   * Benchmark a single endpoint
   */
  async benchmarkEndpoint(test: ValidationTest, config: BenchmarkConfig): Promise<BenchmarkResult> {
    logger.info('Benchmarking endpoint', {
      endpoint: test.endpoint,
      method: test.method,
      requests: config.benchmarkRequests
    });

    // Warmup phase
    await this.runWarmup(test, config.warmupRequests);

    // Benchmark phase
    const startTime = Date.now();
    const results = await this.runConcurrentRequests(test, config.benchmarkRequests, config.concurrency);
    const duration = Date.now() - startTime;

    const responseTimes = results.map(r => r.responseTime).sort((a, b) => a - b);
    const successfulRequests = results.filter(r => r.passed).length;
    const failedRequests = results.length - successfulRequests;
    const errors = results.filter(r => !r.passed).map(r => r.error || 'Unknown error');

    const benchmarkResult: BenchmarkResult = {
      endpoint: test.endpoint,
      method: test.method,
      totalRequests: results.length,
      successfulRequests,
      failedRequests,
      averageResponseTime: responseTimes.reduce((sum, time) => sum + time, 0) / responseTimes.length,
      medianResponseTime: responseTimes[Math.floor(responseTimes.length / 2)],
      p95ResponseTime: responseTimes[Math.floor(responseTimes.length * 0.95)],
      p99ResponseTime: responseTimes[Math.floor(responseTimes.length * 0.99)],
      minResponseTime: responseTimes[0],
      maxResponseTime: responseTimes[responseTimes.length - 1],
      throughput: (results.length / duration) * 1000, // requests per second
      errorRate: (failedRequests / results.length) * 100,
      duration,
      responseTimes,
      errors: [...new Set(errors)], // Remove duplicates
      thresholdViolations: []
    };

    // Check threshold violations
    benchmarkResult.thresholdViolations = this.checkThresholds(benchmarkResult, config.thresholds);

    logger.info('Endpoint benchmark completed', {
      endpoint: test.endpoint,
      averageResponseTime: benchmarkResult.averageResponseTime,
      throughput: benchmarkResult.throughput,
      errorRate: benchmarkResult.errorRate,
      violations: benchmarkResult.thresholdViolations.length
    });

    return benchmarkResult;
  }

  /**
   * Run warmup requests
   */
  private async runWarmup(test: ValidationTest, warmupRequests: number): Promise<void> {
    logger.debug('Running warmup', { endpoint: test.endpoint, requests: warmupRequests });
    
    const warmupPromises = Array(warmupRequests).fill(0).map(() => 
      this.validator.validateEndpoint(test)
    );

    await Promise.all(warmupPromises);
  }

  /**
   * Run concurrent requests
   */
  private async runConcurrentRequests(
    test: ValidationTest, 
    totalRequests: number, 
    concurrency: number
  ): Promise<ValidationResult[]> {
    const results: ValidationResult[] = [];
    const batches = Math.ceil(totalRequests / concurrency);

    for (let batch = 0; batch < batches; batch++) {
      const batchSize = Math.min(concurrency, totalRequests - batch * concurrency);
      const batchPromises = Array(batchSize).fill(0).map(() => 
        this.validator.validateEndpoint(test)
      );

      const batchResults = await Promise.all(batchPromises);
      results.push(...batchResults);

      // Small delay between batches to avoid overwhelming the server
      if (batch < batches - 1) {
        await this.delay(100);
      }
    }

    return results;
  }

  /**
   * Check threshold violations
   */
  private checkThresholds(result: BenchmarkResult, thresholds: BenchmarkConfig['thresholds']): string[] {
    const violations: string[] = [];

    if (result.averageResponseTime > thresholds.averageResponseTime) {
      violations.push(`Average response time ${result.averageResponseTime}ms exceeds threshold ${thresholds.averageResponseTime}ms`);
    }

    if (result.p95ResponseTime > thresholds.p95ResponseTime) {
      violations.push(`95th percentile response time ${result.p95ResponseTime}ms exceeds threshold ${thresholds.p95ResponseTime}ms`);
    }

    if (result.p99ResponseTime > thresholds.p99ResponseTime) {
      violations.push(`99th percentile response time ${result.p99ResponseTime}ms exceeds threshold ${thresholds.p99ResponseTime}ms`);
    }

    if (result.errorRate > thresholds.errorRate) {
      violations.push(`Error rate ${result.errorRate.toFixed(1)}% exceeds threshold ${thresholds.errorRate}%`);
    }

    if (result.throughput < thresholds.throughput) {
      violations.push(`Throughput ${result.throughput.toFixed(1)} req/sec below threshold ${thresholds.throughput} req/sec`);
    }

    return violations;
  }

  /**
   * Generate benchmark report
   */
  private generateBenchmarkReport(results: BenchmarkResult[], config: BenchmarkConfig): BenchmarkReport {
    const totalRequests = results.reduce((sum, r) => sum + r.totalRequests, 0);
    const totalSuccessful = results.reduce((sum, r) => sum + r.successfulRequests, 0);
    const totalViolations = results.reduce((sum, r) => sum + r.thresholdViolations.length, 0);
    const overallAverageResponseTime = results.reduce((sum, r) => sum + r.averageResponseTime, 0) / results.length;
    const overallThroughput = results.reduce((sum, r) => sum + r.throughput, 0);

    const recommendations = this.generatePerformanceRecommendations(results);

    return {
      timestamp: new Date().toISOString(),
      config,
      results,
      summary: {
        totalEndpoints: results.length,
        totalRequests,
        overallSuccessRate: (totalSuccessful / totalRequests) * 100,
        overallAverageResponseTime,
        overallThroughput,
        thresholdViolations: totalViolations
      },
      recommendations
    };
  }

  /**
   * Generate performance recommendations
   */
  private generatePerformanceRecommendations(results: BenchmarkResult[]): string[] {
    const recommendations: string[] = [];

    // Find slowest endpoints
    const slowestEndpoints = results
      .sort((a, b) => b.averageResponseTime - a.averageResponseTime)
      .slice(0, 3);

    if (slowestEndpoints.length > 0 && slowestEndpoints[0].averageResponseTime > 1000) {
      recommendations.push(`Optimize slowest endpoints: ${slowestEndpoints.map(e => `${e.method} ${e.endpoint} (${e.averageResponseTime.toFixed(0)}ms)`).join(', ')}`);
    }

    // Find endpoints with high error rates
    const errorProneEndpoints = results.filter(r => r.errorRate > 5);
    if (errorProneEndpoints.length > 0) {
      recommendations.push(`Fix high error rate endpoints: ${errorProneEndpoints.map(e => `${e.method} ${e.endpoint} (${e.errorRate.toFixed(1)}%)`).join(', ')}`);
    }

    // Find endpoints with low throughput
    const lowThroughputEndpoints = results.filter(r => r.throughput < 5);
    if (lowThroughputEndpoints.length > 0) {
      recommendations.push(`Improve throughput for: ${lowThroughputEndpoints.map(e => `${e.method} ${e.endpoint} (${e.throughput.toFixed(1)} req/sec)`).join(', ')}`);
    }

    // Check for high variance in response times
    const highVarianceEndpoints = results.filter(r => {
      const variance = r.maxResponseTime - r.minResponseTime;
      return variance > r.averageResponseTime * 2;
    });

    if (highVarianceEndpoints.length > 0) {
      recommendations.push(`Investigate response time variance for: ${highVarianceEndpoints.map(e => `${e.method} ${e.endpoint}`).join(', ')}`);
    }

    return recommendations;
  }

  /**
   * Run regression testing
   */
  async runRegressionTest(
    currentReport: BenchmarkReport,
    config: RegressionTestConfig
  ): Promise<RegressionReport> {
    logger.info('Running regression test', {
      baselineFile: config.baselineFile,
      criticalEndpoints: config.criticalEndpoints.length
    });

    let baselineReport: BenchmarkReport | undefined;

    if (config.baselineFile) {
      try {
        const fs = await import('fs');
        const baselineContent = fs.readFileSync(config.baselineFile, 'utf8');
        baselineReport = JSON.parse(baselineContent);
      } catch (error) {
        logger.warn('Failed to load baseline report', { baselineFile: config.baselineFile }, error);
      }
    }

    if (!baselineReport) {
      throw new Error('No baseline report available for regression testing');
    }

    const regressions: RegressionResult[] = [];
    const improvements: RegressionResult[] = [];

    // Compare each endpoint
    for (const currentResult of currentReport.results) {
      const baselineResult = baselineReport.results.find(
        r => r.endpoint === currentResult.endpoint && r.method === currentResult.method
      );

      if (!baselineResult) {
        continue; // Skip new endpoints
      }

      // Check response time regression
      const responseTimeChange = currentResult.averageResponseTime - baselineResult.averageResponseTime;
      const responseTimeChangePercent = (responseTimeChange / baselineResult.averageResponseTime) * 100;

      if (Math.abs(responseTimeChangePercent) > config.tolerances.responseTimeIncrease) {
        const result: RegressionResult = {
          endpoint: `${currentResult.method} ${currentResult.endpoint}`,
          metric: 'Average Response Time',
          baseline: baselineResult.averageResponseTime,
          current: currentResult.averageResponseTime,
          change: responseTimeChange,
          changePercentage: responseTimeChangePercent,
          isRegression: responseTimeChangePercent > 0,
          severity: this.calculateSeverity(responseTimeChangePercent, config.criticalEndpoints.includes(currentResult.endpoint))
        };

        if (result.isRegression) {
          regressions.push(result);
        } else {
          improvements.push(result);
        }
      }

      // Check throughput regression
      const throughputChange = currentResult.throughput - baselineResult.throughput;
      const throughputChangePercent = (throughputChange / baselineResult.throughput) * 100;

      if (Math.abs(throughputChangePercent) > config.tolerances.throughputDecrease) {
        const result: RegressionResult = {
          endpoint: `${currentResult.method} ${currentResult.endpoint}`,
          metric: 'Throughput',
          baseline: baselineResult.throughput,
          current: currentResult.throughput,
          change: throughputChange,
          changePercentage: throughputChangePercent,
          isRegression: throughputChangePercent < 0,
          severity: this.calculateSeverity(Math.abs(throughputChangePercent), config.criticalEndpoints.includes(currentResult.endpoint))
        };

        if (result.isRegression) {
          regressions.push(result);
        } else {
          improvements.push(result);
        }
      }

      // Check error rate regression
      const errorRateChange = currentResult.errorRate - baselineResult.errorRate;

      if (Math.abs(errorRateChange) > config.tolerances.errorRateIncrease) {
        const result: RegressionResult = {
          endpoint: `${currentResult.method} ${currentResult.endpoint}`,
          metric: 'Error Rate',
          baseline: baselineResult.errorRate,
          current: currentResult.errorRate,
          change: errorRateChange,
          changePercentage: baselineResult.errorRate > 0 ? (errorRateChange / baselineResult.errorRate) * 100 : 0,
          isRegression: errorRateChange > 0,
          severity: this.calculateSeverity(Math.abs(errorRateChange), config.criticalEndpoints.includes(currentResult.endpoint))
        };

        if (result.isRegression) {
          regressions.push(result);
        } else {
          improvements.push(result);
        }
      }
    }

    const criticalRegressions = regressions.filter(r => r.severity === 'critical').length;
    const overallStatus = criticalRegressions > 0 ? 'fail' : regressions.length > 0 ? 'warning' : 'pass';

    const report: RegressionReport = {
      timestamp: new Date().toISOString(),
      baselineTimestamp: baselineReport.timestamp,
      regressions,
      improvements,
      summary: {
        totalRegressions: regressions.length,
        criticalRegressions,
        totalImprovements: improvements.length,
        overallStatus
      }
    };

    logger.info('Regression test completed', {
      regressions: report.summary.totalRegressions,
      criticalRegressions: report.summary.criticalRegressions,
      improvements: report.summary.totalImprovements,
      status: report.summary.overallStatus
    });

    return report;
  }

  /**
   * Calculate severity of regression
   */
  private calculateSeverity(changePercent: number, isCriticalEndpoint: boolean): RegressionResult['severity'] {
    if (isCriticalEndpoint && changePercent > 10) return 'critical';
    if (changePercent > 50) return 'critical';
    if (changePercent > 25) return 'high';
    if (changePercent > 10) return 'medium';
    return 'low';
  }

  /**
   * Get performance test suites
   */
  private getPerformanceTestSuites(): ValidationTest[] {
    return [
      {
        name: 'Get all doctors basic info - Performance',
        endpoint: '/doctors/basic',
        method: 'GET',
        expectedStatus: 200
      },
      {
        name: 'Get doctor basic info by ID - Performance',
        endpoint: '/doctors/basic/test-doctor-1',
        method: 'GET',
        expectedStatus: 200
      },
      {
        name: 'Get doctor services - Performance',
        endpoint: '/doctors/services/test-doctor-1',
        method: 'GET',
        expectedStatus: 200
      },
      {
        name: 'Get doctor availability - Performance',
        endpoint: '/doctors/availability/test-doctor-1',
        method: 'GET',
        expectedStatus: 200
      },
      {
        name: 'Get aggregated doctor profile - Performance',
        endpoint: '/doctors/aggregated/test-doctor-1',
        method: 'GET',
        expectedStatus: 200
      }
    ];
  }

  /**
   * Delay execution
   */
  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Save benchmark report to file
   */
  async saveBenchmarkReport(report: BenchmarkReport, filename?: string): Promise<string> {
    const fs = await import('fs');
    const path = await import('path');
    
    if (!filename) {
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      filename = `benchmark-report-${timestamp}.json`;
    }

    const outputDir = './reports';
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }

    const filepath = path.join(outputDir, filename);
    fs.writeFileSync(filepath, JSON.stringify(report, null, 2));

    logger.info('Benchmark report saved', { filepath });
    return filepath;
  }

  /**
   * Load benchmark report from file
   */
  async loadBenchmarkReport(filepath: string): Promise<BenchmarkReport> {
    const fs = await import('fs');
    
    if (!fs.existsSync(filepath)) {
      throw new Error(`Benchmark report file not found: ${filepath}`);
    }

    const content = fs.readFileSync(filepath, 'utf8');
    return JSON.parse(content);
  }
}