import { ValidationTest } from './api-validator';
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
        responseTimeIncrease: number;
        throughputDecrease: number;
        errorRateIncrease: number;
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
export declare class PerformanceBenchmarker {
    private validator;
    private reporter;
    private defaultConfig;
    constructor(baseUrl?: string);
    /**
     * Run performance benchmark for all endpoints
     */
    runBenchmark(config?: Partial<BenchmarkConfig>): Promise<BenchmarkReport>;
    /**
     * Benchmark a single endpoint
     */
    benchmarkEndpoint(test: ValidationTest, config: BenchmarkConfig): Promise<BenchmarkResult>;
    /**
     * Run warmup requests
     */
    private runWarmup;
    /**
     * Run concurrent requests
     */
    private runConcurrentRequests;
    /**
     * Check threshold violations
     */
    private checkThresholds;
    /**
     * Generate benchmark report
     */
    private generateBenchmarkReport;
    /**
     * Generate performance recommendations
     */
    private generatePerformanceRecommendations;
    /**
     * Run regression testing
     */
    runRegressionTest(currentReport: BenchmarkReport, config: RegressionTestConfig): Promise<RegressionReport>;
    /**
     * Calculate severity of regression
     */
    private calculateSeverity;
    /**
     * Get performance test suites
     */
    private getPerformanceTestSuites;
    /**
     * Delay execution
     */
    private delay;
    /**
     * Save benchmark report to file
     */
    saveBenchmarkReport(report: BenchmarkReport, filename?: string): Promise<string>;
    /**
     * Load benchmark report from file
     */
    loadBenchmarkReport(filepath: string): Promise<BenchmarkReport>;
}
