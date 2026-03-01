"use strict";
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
Object.defineProperty(exports, "__esModule", { value: true });
exports.PerformanceBenchmarker = void 0;
const logger_1 = require("../shared/logger");
const api_validator_1 = require("./api-validator");
const validation_reporter_1 = require("./validation-reporter");
const logger = (0, logger_1.createLogger)('performance-benchmarker');
class PerformanceBenchmarker {
    constructor(baseUrl) {
        this.validator = new api_validator_1.APIValidator(baseUrl);
        this.reporter = new validation_reporter_1.ValidationReporter();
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
    async runBenchmark(config = {}) {
        const benchmarkConfig = { ...this.defaultConfig, ...config };
        logger.info('Starting performance benchmark', {
            warmupRequests: benchmarkConfig.warmupRequests,
            benchmarkRequests: benchmarkConfig.benchmarkRequests,
            concurrency: benchmarkConfig.concurrency
        });
        const testSuites = this.getPerformanceTestSuites();
        const results = [];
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
    async benchmarkEndpoint(test, config) {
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
        const benchmarkResult = {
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
    async runWarmup(test, warmupRequests) {
        logger.debug('Running warmup', { endpoint: test.endpoint, requests: warmupRequests });
        const warmupPromises = Array(warmupRequests).fill(0).map(() => this.validator.validateEndpoint(test));
        await Promise.all(warmupPromises);
    }
    /**
     * Run concurrent requests
     */
    async runConcurrentRequests(test, totalRequests, concurrency) {
        const results = [];
        const batches = Math.ceil(totalRequests / concurrency);
        for (let batch = 0; batch < batches; batch++) {
            const batchSize = Math.min(concurrency, totalRequests - batch * concurrency);
            const batchPromises = Array(batchSize).fill(0).map(() => this.validator.validateEndpoint(test));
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
    checkThresholds(result, thresholds) {
        const violations = [];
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
    generateBenchmarkReport(results, config) {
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
    generatePerformanceRecommendations(results) {
        const recommendations = [];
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
    async runRegressionTest(currentReport, config) {
        logger.info('Running regression test', {
            baselineFile: config.baselineFile,
            criticalEndpoints: config.criticalEndpoints.length
        });
        let baselineReport;
        if (config.baselineFile) {
            try {
                const fs = await Promise.resolve().then(() => __importStar(require('fs')));
                const baselineContent = fs.readFileSync(config.baselineFile, 'utf8');
                baselineReport = JSON.parse(baselineContent);
            }
            catch (error) {
                logger.warn('Failed to load baseline report', { baselineFile: config.baselineFile }, error);
            }
        }
        if (!baselineReport) {
            throw new Error('No baseline report available for regression testing');
        }
        const regressions = [];
        const improvements = [];
        // Compare each endpoint
        for (const currentResult of currentReport.results) {
            const baselineResult = baselineReport.results.find(r => r.endpoint === currentResult.endpoint && r.method === currentResult.method);
            if (!baselineResult) {
                continue; // Skip new endpoints
            }
            // Check response time regression
            const responseTimeChange = currentResult.averageResponseTime - baselineResult.averageResponseTime;
            const responseTimeChangePercent = (responseTimeChange / baselineResult.averageResponseTime) * 100;
            if (Math.abs(responseTimeChangePercent) > config.tolerances.responseTimeIncrease) {
                const result = {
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
                }
                else {
                    improvements.push(result);
                }
            }
            // Check throughput regression
            const throughputChange = currentResult.throughput - baselineResult.throughput;
            const throughputChangePercent = (throughputChange / baselineResult.throughput) * 100;
            if (Math.abs(throughputChangePercent) > config.tolerances.throughputDecrease) {
                const result = {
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
                }
                else {
                    improvements.push(result);
                }
            }
            // Check error rate regression
            const errorRateChange = currentResult.errorRate - baselineResult.errorRate;
            if (Math.abs(errorRateChange) > config.tolerances.errorRateIncrease) {
                const result = {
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
                }
                else {
                    improvements.push(result);
                }
            }
        }
        const criticalRegressions = regressions.filter(r => r.severity === 'critical').length;
        const overallStatus = criticalRegressions > 0 ? 'fail' : regressions.length > 0 ? 'warning' : 'pass';
        const report = {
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
    calculateSeverity(changePercent, isCriticalEndpoint) {
        if (isCriticalEndpoint && changePercent > 10)
            return 'critical';
        if (changePercent > 50)
            return 'critical';
        if (changePercent > 25)
            return 'high';
        if (changePercent > 10)
            return 'medium';
        return 'low';
    }
    /**
     * Get performance test suites
     */
    getPerformanceTestSuites() {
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
    delay(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }
    /**
     * Save benchmark report to file
     */
    async saveBenchmarkReport(report, filename) {
        const fs = await Promise.resolve().then(() => __importStar(require('fs')));
        const path = await Promise.resolve().then(() => __importStar(require('path')));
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
    async loadBenchmarkReport(filepath) {
        const fs = await Promise.resolve().then(() => __importStar(require('fs')));
        if (!fs.existsSync(filepath)) {
            throw new Error(`Benchmark report file not found: ${filepath}`);
        }
        const content = fs.readFileSync(filepath, 'utf8');
        return JSON.parse(content);
    }
}
exports.PerformanceBenchmarker = PerformanceBenchmarker;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoicGVyZm9ybWFuY2UtYmVuY2htYXJrZXIuanMiLCJzb3VyY2VSb290IjoiIiwic291cmNlcyI6WyJwZXJmb3JtYW5jZS1iZW5jaG1hcmtlci50cyJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiOzs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7QUFBQSw2Q0FBZ0Q7QUFDaEQsbURBQWlGO0FBQ2pGLCtEQUEyRDtBQUUzRCxNQUFNLE1BQU0sR0FBRyxJQUFBLHFCQUFZLEVBQUMseUJBQXlCLENBQUMsQ0FBQztBQXFGdkQsTUFBYSxzQkFBc0I7SUFLakMsWUFBWSxPQUFnQjtRQUMxQixJQUFJLENBQUMsU0FBUyxHQUFHLElBQUksNEJBQVksQ0FBQyxPQUFPLENBQUMsQ0FBQztRQUMzQyxJQUFJLENBQUMsUUFBUSxHQUFHLElBQUksd0NBQWtCLEVBQUUsQ0FBQztRQUN6QyxJQUFJLENBQUMsYUFBYSxHQUFHO1lBQ25CLGNBQWMsRUFBRSxFQUFFO1lBQ2xCLGlCQUFpQixFQUFFLEdBQUc7WUFDdEIsV0FBVyxFQUFFLENBQUM7WUFDZCxPQUFPLEVBQUUsS0FBSztZQUNkLFVBQVUsRUFBRTtnQkFDVixtQkFBbUIsRUFBRSxJQUFJLEVBQUUsWUFBWTtnQkFDdkMsZUFBZSxFQUFFLElBQUksRUFBRSxZQUFZO2dCQUNuQyxlQUFlLEVBQUUsS0FBSyxFQUFFLGFBQWE7Z0JBQ3JDLFNBQVMsRUFBRSxDQUFDLEVBQUUsS0FBSztnQkFDbkIsVUFBVSxFQUFFLEVBQUUsQ0FBQyx5QkFBeUI7YUFDekM7U0FDRixDQUFDO0lBQ0osQ0FBQztJQUVEOztPQUVHO0lBQ0gsS0FBSyxDQUFDLFlBQVksQ0FBQyxTQUFtQyxFQUFFO1FBQ3RELE1BQU0sZUFBZSxHQUFHLEVBQUUsR0FBRyxJQUFJLENBQUMsYUFBYSxFQUFFLEdBQUcsTUFBTSxFQUFFLENBQUM7UUFFN0QsTUFBTSxDQUFDLElBQUksQ0FBQyxnQ0FBZ0MsRUFBRTtZQUM1QyxjQUFjLEVBQUUsZUFBZSxDQUFDLGNBQWM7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SUFDbEIsQ0FBQztJQUVEOztPQUVHO0lBQ0gsS0FBSyxDQUFDLG1CQUFtQixDQUFDLFFBQWdCO1FBQ3hDLE1BQU0sRUFBRSxHQUFHLHdEQUFhLElBQUksR0FBQyxDQUFDO1FBRTlCLElBQUksQ0FBQyxFQUFFLENBQUMsVUFBVSxDQUFDLFFBQVEsQ0FBQyxFQUFFLENBQUM7WUFDN0IsTUFBTSxJQUFJLEtBQUssQ0FBQyxvQ0FBb0MsUUFBUSxFQUFFLENBQUMsQ0FBQztRQUNsRSxDQUFDO1FBRUQsTUFBTSxPQUFPLEdBQUcsRUFBRSxDQUFDLFlBQVksQ0FBQyxRQUFRLEVBQUUsTUFBTSxDQUFDLENBQUM7UUFDbEQsT0FBTyxJQUFJLENBQUMsS0FBSyxDQUFDLE9BQU8sQ0FBQyxDQUFDO0lBQzdCLENBQUM7Q0FDRjtBQWhlRCx3REFnZUMiLCJzb3VyY2VzQ29udGVudCI6WyJpbXBvcnQgeyBjcmVhdGVMb2dnZXIgfSBmcm9tICcuLi9zaGFyZWQvbG9nZ2VyJztcbmltcG9ydCB7IEFQSVZhbGlkYXRvciwgVmFsaWRhdGlvblRlc3QsIFZhbGlkYXRpb25SZXN1bHQgfSBmcm9tICcuL2FwaS12YWxpZGF0b3InO1xuaW1wb3J0IHsgVmFsaWRhdGlvblJlcG9ydGVyIH0gZnJvbSAnLi92YWxpZGF0aW9uLXJlcG9ydGVyJztcblxuY29uc3QgbG9nZ2VyID0gY3JlYXRlTG9nZ2VyKCdwZXJmb3JtYW5jZS1iZW5jaG1hcmtlcicpO1xuXG5leHBvcnQgaW50ZXJmYWNlIEJlbmNobWFya0NvbmZpZyB7XG4gIHdhcm11cFJlcXVlc3RzOiBudW1iZXI7XG4gIGJlbmNobWFya1JlcXVlc3RzOiBudW1iZXI7XG4gIGNvbmN1cnJlbmN5OiBudW1iZXI7XG4gIHRpbWVvdXQ6IG51bWJlcjtcbiAgdGhyZXNob2xkczoge1xuICAgIGF2ZXJhZ2VSZXNwb25zZVRpbWU6IG51bWJlcjtcbiAgICBwOTVSZXNwb25zZVRpbWU6IG51bWJlcjtcbiAgICBwOTlSZXNwb25zZVRpbWU6IG51bWJlcjtcbiAgICBlcnJvclJhdGU6IG51bWJlcjtcbiAgICB0aHJvdWdocHV0OiBudW1iZXI7XG4gIH07XG59XG5cbmV4cG9ydCBpbnRlcmZhY2UgQmVuY2htYXJrUmVzdWx0IHtcbiAgZW5kcG9pbnQ6IHN0cmluZztcbiAgbWV0aG9kOiBzdHJpbmc7XG4gIHRvdGFsUmVxdWVzdHM6IG51bWJlcjtcbiAgc3VjY2Vzc2Z1bFJlcXVlc3RzOiBudW1iZXI7XG4gIGZhaWxlZFJlcXVlc3RzOiBudW1iZXI7XG4gIGF2ZXJhZ2VSZXNwb25zZVRpbWU6IG51bWJlcjtcbiAgbWVkaWFuUmVzcG9uc2VUaW1lOiBudW1iZXI7XG4gIHA5NVJlc3BvbnNlVGltZTogbnVtYmVyO1xuICBwOTlSZXNwb25zZVRpbWU6IG51bWJlcjtcbiAgbWluUmVzcG9uc2VUaW1lOiBudW1iZXI7XG4gIG1heFJlc3BvbnNlVGltZTogbnVtYmVyO1xuICB0aHJvdWdocHV0OiBudW1iZXI7XG4gIGVycm9yUmF0ZTogbnVtYmVyO1xuICBkdXJhdGlvbjogbnVtYmVyO1xuICByZXNwb25zZVRpbWVzOiBudW1iZXJbXTtcbiAgZXJyb3JzOiBzdHJpbmdbXTtcbiAgdGhyZXNob2xkVmlvbGF0aW9uczogc3RyaW5nW107XG59XG5cbmV4cG9ydCBpbnRlcmZhY2UgQmVuY2htYXJrUmVwb3J0IHtcbiAgdGltZXN0YW1wOiBzdHJpbmc7XG4gIGNvbmZpZzogQmVuY2htYXJrQ29uZmlnO1xuICByZXN1bHRzOiBCZW5jaG1hcmtSZXN1bHRbXTtcbiAgc3VtbWFyeToge1xuICAgIHRvdGFsRW5kcG9pbnRzOiBudW1iZXI7XG4gICAgdG90YWxSZXF1ZXN0czogbnVtYmVyO1xuICAgIG92ZXJhbGxTdWNjZXNzUmF0ZTogbnVtYmVyO1xuICAgIG92ZXJhbGxBdmVyYWdlUmVzcG9uc2VUaW1lOiBudW1iZXI7XG4gICAgb3ZlcmFsbFRocm91Z2hwdXQ6IG51bWJlcjtcbiAgICB0aHJlc2hvbGRWaW9sYXRpb25zOiBudW1iZXI7XG4gIH07XG4gIHJlY29tbWVuZGF0aW9uczogc3RyaW5nW107XG59XG5cbmV4cG9ydCBpbnRlcmZhY2UgUmVncmVzc2lvblRlc3RDb25maWcge1xuICBiYXNlbGluZUZpbGU/OiBzdHJpbmc7XG4gIHRvbGVyYW5jZXM6IHtcbiAgICByZXNwb25zZVRpbWVJbmNyZWFzZTogbnVtYmVyOyAvLyBwZXJjZW50YWdlXG4gICAgdGhyb3VnaHB1dERlY3JlYXNlOiBudW1iZXI7IC8vIHBlcmNlbnRhZ2VcbiAgICBlcnJvclJhdGVJbmNyZWFzZTogbnVtYmVyOyAvLyBwZXJjZW50YWdlXG4gIH07XG4gIGNyaXRpY2FsRW5kcG9pbnRzOiBzdHJpbmdbXTtcbn1cblxuZXhwb3J0IGludGVyZmFjZSBSZWdyZXNzaW9uUmVzdWx0IHtcbiAgZW5kcG9pbnQ6IHN0cmluZztcbiAgbWV0cmljOiBzdHJpbmc7XG4gIGJhc2VsaW5lOiBudW1iZXI7XG4gIGN1cnJlbnQ6IG51bWJlcjtcbiAgY2hhbmdlOiBudW1iZXI7XG4gIGNoYW5nZVBlcmNlbnRhZ2U6IG51bWJlcjtcbiAgaXNSZWdyZXNzaW9uOiBib29sZWFuO1xuICBzZXZlcml0eTogJ2xvdycgfCAnbWVkaXVtJyB8ICdoaWdoJyB8ICdjcml0aWNhbCc7XG59XG5cbmV4cG9ydCBpbnRlcmZhY2UgUmVncmVzc2lvblJlcG9ydCB7XG4gIHRpbWVzdGFtcDogc3RyaW5nO1xuICBiYXNlbGluZVRpbWVzdGFtcD86IHN0cmluZztcbiAgcmVncmVzc2lvbnM6IFJlZ3Jlc3Npb25SZXN1bHRbXTtcbiAgaW1wcm92ZW1lbnRzOiBSZWdyZXNzaW9uUmVzdWx0W107XG4gIHN1bW1hcnk6IHtcbiAgICB0b3RhbFJlZ3Jlc3Npb25zOiBudW1iZXI7XG4gICAgY3JpdGljYWxSZWdyZXNzaW9uczogbnVtYmVyO1xuICAgIHRvdGFsSW1wcm92ZW1lbnRzOiBudW1iZXI7XG4gICAgb3ZlcmFsbFN0YXR1czogJ3Bhc3MnIHwgJ3dhcm5pbmcnIHwgJ2ZhaWwnO1xuICB9O1xufVxuXG5leHBvcnQgY2xhc3MgUGVyZm9ybWFuY2VCZW5jaG1hcmtlciB7XG4gIHByaXZhdGUgdmFsaWRhdG9yOiBBUElWYWxpZGF0b3I7XG4gIHByaXZhdGUgcmVwb3J0ZXI6IFZhbGlkYXRpb25SZXBvcnRlcjtcbiAgcHJpdmF0ZSBkZWZhdWx0Q29uZmlnOiBCZW5jaG1hcmtDb25maWc7XG5cbiAgY29uc3RydWN0b3IoYmFzZVVybD86IHN0cmluZykge1xuICAgIHRoaXMudmFsaWRhdG9yID0gbmV3IEFQSVZhbGlkYXRvcihiYXNlVXJsKTtcbiAgICB0aGlzLnJlcG9ydGVyID0gbmV3IFZhbGlkYXRpb25SZXBvcnRlcigpO1xuICAgIHRoaXMuZGVmYXVsdENvbmZpZyA9IHtcbiAgICAgIHdhcm11cFJlcXVlc3RzOiAxMCxcbiAgICAgIGJlbmNobWFya1JlcXVlc3RzOiAxMDAsXG4gICAgICBjb25jdXJyZW5jeTogNSxcbiAgICAgIHRpbWVvdXQ6IDMwMDAwLFxuICAgICAgdGhyZXNob2xkczoge1xuICAgICAgICBhdmVyYWdlUmVzcG9uc2VUaW1lOiAyMDAwLCAvLyAyIHNlY29uZHNcbiAgICAgICAgcDk1UmVzcG9uc2VUaW1lOiA1MDAwLCAvLyA1IHNlY29uZHNcbiAgICAgICAgcDk5UmVzcG9uc2VUaW1lOiAxMDAwMCwgLy8gMTAgc2Vjb25kc1xuICAgICAgICBlcnJvclJhdGU6IDUsIC8vIDUlXG4gICAgICAgIHRocm91Z2hwdXQ6IDEwIC8vIDEwIHJlcXVlc3RzIHBlciBzZWNvbmRcbiAgICAgIH1cbiAgICB9O1xuICB9XG5cbiAgLyoqXG4gICAqIFJ1biBwZXJmb3JtYW5jZSBiZW5jaG1hcmsgZm9yIGFsbCBlbmRwb2ludHNcbiAgICovXG4gIGFzeW5jIHJ1bkJlbmNobWFyayhjb25maWc6IFBhcnRpYWw8QmVuY2htYXJrQ29uZmlnPiA9IHt9KTogUHJvbWlzZTxCZW5jaG1hcmtSZXBvcnQ+IHtcbiAgICBjb25zdCBiZW5jaG1hcmtDb25maWcgPSB7IC4uLnRoaXMuZGVmYXVsdENvbmZpZywgLi4uY29uZmlnIH07XG4gICAgXG4gICAgbG9nZ2VyLmluZm8oJ1N0YXJ0aW5nIHBlcmZvcm1hbmNlIGJlbmNobWFyaycsIHtcbiAgICAgIHdhcm11cFJlcXVlc3RzOiBiZW5jaG1hcmtDb25maWcud2FybXVwUmVxdWVzdHMsXG4gICAgICBiZW5jaG1hcmtSZXF1ZXN0czogYmVuY2htYXJrQ29uZmlnLmJlbmNobWFya1JlcXVlc3RzLFxuICAgICAgY29uY3VycmVuY3k6IGJlbmNobWFya0NvbmZpZy5jb25jdXJyZW5jeVxuICAgIH0pO1xuXG4gICAgY29uc3QgdGVzdFN1aXRlcyA9IHRoaXMuZ2V0UGVyZm9ybWFuY2VUZXN0U3VpdGVzKCk7XG4gICAgY29uc3QgcmVzdWx0czogQmVuY2htYXJrUmVzdWx0W10gPSBbXTtcblxuICAgIGZvciAoY29uc3QgdGVzdCBvZiB0ZXN0U3VpdGVzKSB7XG4gICAgICBjb25zdCByZXN1bHQgPSBhd2FpdCB0aGlzLmJlbmNobWFya0VuZHBvaW50KHRlc3QsIGJlbmNobWFya0NvbmZpZyk7XG4gICAgICByZXN1bHRzLnB1c2gocmVzdWx0KTtcbiAgICB9XG5cbiAgICBjb25zdCByZXBvcnQgPSB0aGlzLmdlbmVyYXRlQmVuY2htYXJrUmVwb3J0KHJlc3VsdHMsIGJlbmNobWFya0NvbmZpZyk7XG4gICAgXG4gICAgbG9nZ2VyLmluZm8oJ1BlcmZvcm1hbmNlIGJlbmNobWFyayBjb21wbGV0ZWQnLCB7XG4gICAgICB0b3RhbEVuZHBvaW50czogcmVwb3J0LnN1bW1hcnkudG90YWxFbmRwb2ludHMsXG4gICAgICBvdmVyYWxsU3VjY2Vzc1JhdGU6IHJlcG9ydC5zdW1tYXJ5Lm92ZXJhbGxTdWNjZXNzUmF0ZSxcbiAgICAgIG92ZXJhbGxBdmVyYWdlUmVzcG9uc2VUaW1lOiByZXBvcnQuc3VtbWFyeS5vdmVyYWxsQXZlcmFnZVJlc3BvbnNlVGltZSxcbiAgICAgIHRocmVzaG9sZFZpb2xhdGlvbnM6IHJlcG9ydC5zdW1tYXJ5LnRocmVzaG9sZFZpb2xhdGlvbnNcbiAgICB9KTtcblxuICAgIHJldHVybiByZXBvcnQ7XG4gIH1cblxuICAvKipcbiAgICogQmVuY2htYXJrIGEgc2luZ2xlIGVuZHBvaW50XG4gICAqL1xuICBhc3luYyBiZW5jaG1hcmtFbmRwb2ludCh0ZXN0OiBWYWxpZGF0aW9uVGVzdCwgY29uZmlnOiBCZW5jaG1hcmtDb25maWcpOiBQcm9taXNlPEJlbmNobWFya1Jlc3VsdD4ge1xuICAgIGxvZ2dlci5pbmZvKCdCZW5jaG1hcmtpbmcgZW5kcG9pbnQnLCB7XG4gICAgICBlbmRwb2ludDogdGVzdC5lbmRwb2ludCxcbiAgICAgIG1ldGhvZDogdGVzdC5tZXRob2QsXG4gICAgICByZXF1ZXN0czogY29uZmlnLmJlbmNobWFya1JlcXVlc3RzXG4gICAgfSk7XG5cbiAgICAvLyBXYXJtdXAgcGhhc2VcbiAgICBhd2FpdCB0aGlzLnJ1bldhcm11cCh0ZXN0LCBjb25maWcud2FybXVwUmVxdWVzdHMpO1xuXG4gICAgLy8gQmVuY2htYXJrIHBoYXNlXG4gICAgY29uc3Qgc3RhcnRUaW1lID0gRGF0ZS5ub3coKTtcbiAgICBjb25zdCByZXN1bHRzID0gYXdhaXQgdGhpcy5ydW5Db25jdXJyZW50UmVxdWVzdHModGVzdCwgY29uZmlnLmJlbmNobWFya1JlcXVlc3RzLCBjb25maWcuY29uY3VycmVuY3kpO1xuICAgIGNvbnN0IGR1cmF0aW9uID0gRGF0ZS5ub3coKSAtIHN0YXJ0VGltZTtcblxuICAgIGNvbnN0IHJlc3BvbnNlVGltZXMgPSByZXN1bHRzLm1hcChyID0+IHIucmVzcG9uc2VUaW1lKS5zb3J0KChhLCBiKSA9PiBhIC0gYik7XG4gICAgY29uc3Qgc3VjY2Vzc2Z1bFJlcXVlc3RzID0gcmVzdWx0cy5maWx0ZXIociA9PiByLnBhc3NlZCkubGVuZ3RoO1xuICAgIGNvbnN0IGZhaWxlZFJlcXVlc3RzID0gcmVzdWx0cy5sZW5ndGggLSBzdWNjZXNzZnVsUmVxdWVzdHM7XG4gICAgY29uc3QgZXJyb3JzID0gcmVzdWx0cy5maWx0ZXIociA9PiAhci5wYXNzZWQpLm1hcChyID0+IHIuZXJyb3IgfHwgJ1Vua25vd24gZXJyb3InKTtcblxuICAgIGNvbnN0IGJlbmNobWFya1Jlc3VsdDogQmVuY2htYXJrUmVzdWx0ID0ge1xuICAgICAgZW5kcG9pbnQ6IHRlc3QuZW5kcG9pbnQsXG4gICAgICBtZXRob2Q6IHRlc3QubWV0aG9kLFxuICAgICAgdG90YWxSZXF1ZXN0czogcmVzdWx0cy5sZW5ndGgsXG4gICAgICBzdWNjZXNzZnVsUmVxdWVzdHMsXG4gICAgICBmYWlsZWRSZXF1ZXN0cyxcbiAgICAgIGF2ZXJhZ2VSZXNwb25zZVRpbWU6IHJlc3BvbnNlVGltZXMucmVkdWNlKChzdW0sIHRpbWUpID0+IHN1bSArIHRpbWUsIDApIC8gcmVzcG9uc2VUaW1lcy5sZW5ndGgsXG4gICAgICBtZWRpYW5SZXNwb25zZVRpbWU6IHJlc3BvbnNlVGltZXNbTWF0aC5mbG9vcihyZXNwb25zZVRpbWVzLmxlbmd0aCAvIDIpXSxcbiAgICAgIHA5NVJlc3BvbnNlVGltZTogcmVzcG9uc2VUaW1lc1tNYXRoLmZsb29yKHJlc3BvbnNlVGltZXMubGVuZ3RoICogMC45NSldLFxuICAgICAgcDk5UmVzcG9uc2VUaW1lOiByZXNwb25zZVRpbWVzW01hdGguZmxvb3IocmVzcG9uc2VUaW1lcy5sZW5ndGggKiAwLjk5KV0sXG4gICAgICBtaW5SZXNwb25zZVRpbWU6IHJlc3BvbnNlVGltZXNbMF0sXG4gICAgICBtYXhSZXNwb25zZVRpbWU6IHJlc3BvbnNlVGltZXNbcmVzcG9uc2VUaW1lcy5sZW5ndGggLSAxXSxcbiAgICAgIHRocm91Z2hwdXQ6IChyZXN1bHRzLmxlbmd0aCAvIGR1cmF0aW9uKSAqIDEwMDAsIC8vIHJlcXVlc3RzIHBlciBzZWNvbmRcbiAgICAgIGVycm9yUmF0ZTogKGZhaWxlZFJlcXVlc3RzIC8gcmVzdWx0cy5sZW5ndGgpICogMTAwLFxuICAgICAgZHVyYXRpb24sXG4gICAgICByZXNwb25zZVRpbWVzLFxuICAgICAgZXJyb3JzOiBbLi4ubmV3IFNldChlcnJvcnMpXSwgLy8gUmVtb3ZlIGR1cGxpY2F0ZXNcbiAgICAgIHRocmVzaG9sZFZpb2xhdGlvbnM6IFtdXG4gICAgfTtcblxuICAgIC8vIENoZWNrIHRocmVzaG9sZCB2aW9sYXRpb25zXG4gICAgYmVuY2htYXJrUmVzdWx0LnRocmVzaG9sZFZpb2xhdGlvbnMgPSB0aGlzLmNoZWNrVGhyZXNob2xkcyhiZW5jaG1hcmtSZXN1bHQsIGNvbmZpZy50aHJlc2hvbGRzKTtcblxuICAgIGxvZ2dlci5pbmZvKCdFbmRwb2ludCBiZW5jaG1hcmsgY29tcGxldGVkJywge1xuICAgICAgZW5kcG9pbnQ6IHRlc3QuZW5kcG9pbnQsXG4gICAgICBhdmVyYWdlUmVzcG9uc2VUaW1lOiBiZW5jaG1hcmtSZXN1bHQuYXZlcmFnZVJlc3BvbnNlVGltZSxcbiAgICAgIHRocm91Z2hwdXQ6IGJlbmNobWFya1Jlc3VsdC50aHJvdWdocHV0LFxuICAgICAgZXJyb3JSYXRlOiBiZW5jaG1hcmtSZXN1bHQuZXJyb3JSYXRlLFxuICAgICAgdmlvbGF0aW9uczogYmVuY2htYXJrUmVzdWx0LnRocmVzaG9sZFZpb2xhdGlvbnMubGVuZ3RoXG4gICAgfSk7XG5cbiAgICByZXR1cm4gYmVuY2htYXJrUmVzdWx0O1xuICB9XG5cbiAgLyoqXG4gICAqIFJ1biB3YXJtdXAgcmVxdWVzdHNcbiAgICovXG4gIHByaXZhdGUgYXN5bmMgcnVuV2FybXVwKHRlc3Q6IFZhbGlkYXRpb25UZXN0LCB3YXJtdXBSZXF1ZXN0czogbnVtYmVyKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgbG9nZ2VyLmRlYnVnKCdSdW5uaW5nIHdhcm11cCcsIHsgZW5kcG9pbnQ6IHRlc3QuZW5kcG9pbnQsIHJlcXVlc3RzOiB3YXJtdXBSZXF1ZXN0cyB9KTtcbiAgICBcbiAgICBjb25zdCB3YXJtdXBQcm9taXNlcyA9IEFycmF5KHdhcm11cFJlcXVlc3RzKS5maWxsKDApLm1hcCgoKSA9PiBcbiAgICAgIHRoaXMudmFsaWRhdG9yLnZhbGlkYXRlRW5kcG9pbnQodGVzdClcbiAgICApO1xuXG4gICAgYXdhaXQgUHJvbWlzZS5hbGwod2FybXVwUHJvbWlzZXMpO1xuICB9XG5cbiAgLyoqXG4gICAqIFJ1biBjb25jdXJyZW50IHJlcXVlc3RzXG4gICAqL1xuICBwcml2YXRlIGFzeW5jIHJ1bkNvbmN1cnJlbnRSZXF1ZXN0cyhcbiAgICB0ZXN0OiBWYWxpZGF0aW9uVGVzdCwgXG4gICAgdG90YWxSZXF1ZXN0czogbnVtYmVyLCBcbiAgICBjb25jdXJyZW5jeTogbnVtYmVyXG4gICk6IFByb21pc2U8VmFsaWRhdGlvblJlc3VsdFtdPiB7XG4gICAgY29uc3QgcmVzdWx0czogVmFsaWRhdGlvblJlc3VsdFtdID0gW107XG4gICAgY29uc3QgYmF0Y2hlcyA9IE1hdGguY2VpbCh0b3RhbFJlcXVlc3RzIC8gY29uY3VycmVuY3kpO1xuXG4gICAgZm9yIChsZXQgYmF0Y2ggPSAwOyBiYXRjaCA8IGJhdGNoZXM7IGJhdGNoKyspIHtcbiAgICAgIGNvbnN0IGJhdGNoU2l6ZSA9IE1hdGgubWluKGNvbmN1cnJlbmN5LCB0b3RhbFJlcXVlc3RzIC0gYmF0Y2ggKiBjb25jdXJyZW5jeSk7XG4gICAgICBjb25zdCBiYXRjaFByb21pc2VzID0gQXJyYXkoYmF0Y2hTaXplKS5maWxsKDApLm1hcCgoKSA9PiBcbiAgICAgICAgdGhpcy52YWxpZGF0b3IudmFsaWRhdGVFbmRwb2ludCh0ZXN0KVxuICAgICAgKTtcblxuICAgICAgY29uc3QgYmF0Y2hSZXN1bHRzID0gYXdhaXQgUHJvbWlzZS5hbGwoYmF0Y2hQcm9taXNlcyk7XG4gICAgICByZXN1bHRzLnB1c2goLi4uYmF0Y2hSZXN1bHRzKTtcblxuICAgICAgLy8gU21hbGwgZGVsYXkgYmV0d2VlbiBiYXRjaGVzIHRvIGF2b2lkIG92ZXJ3aGVsbWluZyB0aGUgc2VydmVyXG4gICAgICBpZiAoYmF0Y2ggPCBiYXRjaGVzIC0gMSkge1xuICAgICAgICBhd2FpdCB0aGlzLmRlbGF5KDEwMCk7XG4gICAgICB9XG4gICAgfVxuXG4gICAgcmV0dXJuIHJlc3VsdHM7XG4gIH1cblxuICAvKipcbiAgICogQ2hlY2sgdGhyZXNob2xkIHZpb2xhdGlvbnNcbiAgICovXG4gIHByaXZhdGUgY2hlY2tUaHJlc2hvbGRzKHJlc3VsdDogQmVuY2htYXJrUmVzdWx0LCB0aHJlc2hvbGRzOiBCZW5jaG1hcmtDb25maWdbJ3RocmVzaG9sZHMnXSk6IHN0cmluZ1tdIHtcbiAgICBjb25zdCB2aW9sYXRpb25zOiBzdHJpbmdbXSA9IFtdO1xuXG4gICAgaWYgKHJlc3VsdC5hdmVyYWdlUmVzcG9uc2VUaW1lID4gdGhyZXNob2xkcy5hdmVyYWdlUmVzcG9uc2VUaW1lKSB7XG4gICAgICB2aW9sYXRpb25zLnB1c2goYEF2ZXJhZ2UgcmVzcG9uc2UgdGltZSAke3Jlc3VsdC5hdmVyYWdlUmVzcG9uc2VUaW1lfW1zIGV4Y2VlZHMgdGhyZXNob2xkICR7dGhyZXNob2xkcy5hdmVyYWdlUmVzcG9uc2VUaW1lfW1zYCk7XG4gICAgfVxuXG4gICAgaWYgKHJlc3VsdC5wOTVSZXNwb25zZVRpbWUgPiB0aHJlc2hvbGRzLnA5NVJlc3BvbnNlVGltZSkge1xuICAgICAgdmlvbGF0aW9ucy5wdXNoKGA5NXRoIHBlcmNlbnRpbGUgcmVzcG9uc2UgdGltZSAke3Jlc3VsdC5wOTVSZXNwb25zZVRpbWV9bXMgZXhjZWVkcyB0aHJlc2hvbGQgJHt0aHJlc2hvbGRzLnA5NVJlc3BvbnNlVGltZX1tc2ApO1xuICAgIH1cblxuICAgIGlmIChyZXN1bHQucDk5UmVzcG9uc2VUaW1lID4gdGhyZXNob2xkcy5wOTlSZXNwb25zZVRpbWUpIHtcbiAgICAgIHZpb2xhdGlvbnMucHVzaChgOTl0aCBwZXJjZW50aWxlIHJlc3BvbnNlIHRpbWUgJHtyZXN1bHQucDk5UmVzcG9uc2VUaW1lfW1zIGV4Y2VlZHMgdGhyZXNob2xkICR7dGhyZXNob2xkcy5wOTlSZXNwb25zZVRpbWV9bXNgKTtcbiAgICB9XG5cbiAgICBpZiAocmVzdWx0LmVycm9yUmF0ZSA+IHRocmVzaG9sZHMuZXJyb3JSYXRlKSB7XG4gICAgICB2aW9sYXRpb25zLnB1c2goYEVycm9yIHJhdGUgJHtyZXN1bHQuZXJyb3JSYXRlLnRvRml4ZWQoMSl9JSBleGNlZWRzIHRocmVzaG9sZCAke3RocmVzaG9sZHMuZXJyb3JSYXRlfSVgKTtcbiAgICB9XG5cbiAgICBpZiAocmVzdWx0LnRocm91Z2hwdXQgPCB0aHJlc2hvbGRzLnRocm91Z2hwdXQpIHtcbiAgICAgIHZpb2xhdGlvbnMucHVzaChgVGhyb3VnaHB1dCAke3Jlc3VsdC50aHJvdWdocHV0LnRvRml4ZWQoMSl9IHJlcS9zZWMgYmVsb3cgdGhyZXNob2xkICR7dGhyZXNob2xkcy50aHJvdWdocHV0fSByZXEvc2VjYCk7XG4gICAgfVxuXG4gICAgcmV0dXJuIHZpb2xhdGlvbnM7XG4gIH1cblxuICAvKipcbiAgICogR2VuZXJhdGUgYmVuY2htYXJrIHJlcG9ydFxuICAgKi9cbiAgcHJpdmF0ZSBnZW5lcmF0ZUJlbmNobWFya1JlcG9ydChyZXN1bHRzOiBCZW5jaG1hcmtSZXN1bHRbXSwgY29uZmlnOiBCZW5jaG1hcmtDb25maWcpOiBCZW5jaG1hcmtSZXBvcnQge1xuICAgIGNvbnN0IHRvdGFsUmVxdWVzdHMgPSByZXN1bHRzLnJlZHVjZSgoc3VtLCByKSA9PiBzdW0gKyByLnRvdGFsUmVxdWVzdHMsIDApO1xuICAgIGNvbnN0IHRvdGFsU3VjY2Vzc2Z1bCA9IHJlc3VsdHMucmVkdWNlKChzdW0sIHIpID0+IHN1bSArIHIuc3VjY2Vzc2Z1bFJlcXVlc3RzLCAwKTtcbiAgICBjb25zdCB0b3RhbFZpb2xhdGlvbnMgPSByZXN1bHRzLnJlZHVjZSgoc3VtLCByKSA9PiBzdW0gKyByLnRocmVzaG9sZFZpb2xhdGlvbnMubGVuZ3RoLCAwKTtcbiAgICBjb25zdCBvdmVyYWxsQXZlcmFnZVJlc3BvbnNlVGltZSA9IHJlc3VsdHMucmVkdWNlKChzdW0sIHIpID0+IHN1bSArIHIuYXZlcmFnZVJlc3BvbnNlVGltZSwgMCkgLyByZXN1bHRzLmxlbmd0aDtcbiAgICBjb25zdCBvdmVyYWxsVGhyb3VnaHB1dCA9IHJlc3VsdHMucmVkdWNlKChzdW0sIHIpID0+IHN1bSArIHIudGhyb3VnaHB1dCwgMCk7XG5cbiAgICBjb25zdCByZWNvbW1lbmRhdGlvbnMgPSB0aGlzLmdlbmVyYXRlUGVyZm9ybWFuY2VSZWNvbW1lbmRhdGlvbnMocmVzdWx0cyk7XG5cbiAgICByZXR1cm4ge1xuICAgICAgdGltZXN0YW1wOiBuZXcgRGF0ZSgpLnRvSVNPU3RyaW5nKCksXG4gICAgICBjb25maWcsXG4gICAgICByZXN1bHRzLFxuICAgICAgc3VtbWFyeToge1xuICAgICAgICB0b3RhbEVuZHBvaW50czogcmVzdWx0cy5sZW5ndGgsXG4gICAgICAgIHRvdGFsUmVxdWVzdHMsXG4gICAgICAgIG92ZXJhbGxTdWNjZXNzUmF0ZTogKHRvdGFsU3VjY2Vzc2Z1bCAvIHRvdGFsUmVxdWVzdHMpICogMTAwLFxuICAgICAgICBvdmVyYWxsQXZlcmFnZVJlc3BvbnNlVGltZSxcbiAgICAgICAgb3ZlcmFsbFRocm91Z2hwdXQsXG4gICAgICAgIHRocmVzaG9sZFZpb2xhdGlvbnM6IHRvdGFsVmlvbGF0aW9uc1xuICAgICAgfSxcbiAgICAgIHJlY29tbWVuZGF0aW9uc1xuICAgIH07XG4gIH1cblxuICAvKipcbiAgICogR2VuZXJhdGUgcGVyZm9ybWFuY2UgcmVjb21tZW5kYXRpb25zXG4gICAqL1xuICBwcml2YXRlIGdlbmVyYXRlUGVyZm9ybWFuY2VSZWNvbW1lbmRhdGlvbnMocmVzdWx0czogQmVuY2htYXJrUmVzdWx0W10pOiBzdHJpbmdbXSB7XG4gICAgY29uc3QgcmVjb21tZW5kYXRpb25zOiBzdHJpbmdbXSA9IFtdO1xuXG4gICAgLy8gRmluZCBzbG93ZXN0IGVuZHBvaW50c1xuICAgIGNvbnN0IHNsb3dlc3RFbmRwb2ludHMgPSByZXN1bHRzXG4gICAgICAuc29ydCgoYSwgYikgPT4gYi5hdmVyYWdlUmVzcG9uc2VUaW1lIC0gYS5hdmVyYWdlUmVzcG9uc2VUaW1lKVxuICAgICAgLnNsaWNlKDAsIDMpO1xuXG4gICAgaWYgKHNsb3dlc3RFbmRwb2ludHMubGVuZ3RoID4gMCAmJiBzbG93ZXN0RW5kcG9pbnRzWzBdLmF2ZXJhZ2VSZXNwb25zZVRpbWUgPiAxMDAwKSB7XG4gICAgICByZWNvbW1lbmRhdGlvbnMucHVzaChgT3B0aW1pemUgc2xvd2VzdCBlbmRwb2ludHM6ICR7c2xvd2VzdEVuZHBvaW50cy5tYXAoZSA9PiBgJHtlLm1ldGhvZH0gJHtlLmVuZHBvaW50fSAoJHtlLmF2ZXJhZ2VSZXNwb25zZVRpbWUudG9GaXhlZCgwKX1tcylgKS5qb2luKCcsICcpfWApO1xuICAgIH1cblxuICAgIC8vIEZpbmQgZW5kcG9pbnRzIHdpdGggaGlnaCBlcnJvciByYXRlc1xuICAgIGNvbnN0IGVycm9yUHJvbmVFbmRwb2ludHMgPSByZXN1bHRzLmZpbHRlcihyID0+IHIuZXJyb3JSYXRlID4gNSk7XG4gICAgaWYgKGVycm9yUHJvbmVFbmRwb2ludHMubGVuZ3RoID4gMCkge1xuICAgICAgcmVjb21tZW5kYXRpb25zLnB1c2goYEZpeCBoaWdoIGVycm9yIHJhdGUgZW5kcG9pbnRzOiAke2Vycm9yUHJvbmVFbmRwb2ludHMubWFwKGUgPT4gYCR7ZS5tZXRob2R9ICR7ZS5lbmRwb2ludH0gKCR7ZS5lcnJvclJhdGUudG9GaXhlZCgxKX0lKWApLmpvaW4oJywgJyl9YCk7XG4gICAgfVxuXG4gICAgLy8gRmluZCBlbmRwb2ludHMgd2l0aCBsb3cgdGhyb3VnaHB1dFxuICAgIGNvbnN0IGxvd1Rocm91Z2hwdXRFbmRwb2ludHMgPSByZXN1bHRzLmZpbHRlcihyID0+IHIudGhyb3VnaHB1dCA8IDUpO1xuICAgIGlmIChsb3dUaHJvdWdocHV0RW5kcG9pbnRzLmxlbmd0aCA+IDApIHtcbiAgICAgIHJlY29tbWVuZGF0aW9ucy5wdXNoKGBJbXByb3ZlIHRocm91Z2hwdXQgZm9yOiAke2xvd1Rocm91Z2hwdXRFbmRwb2ludHMubWFwKGUgPT4gYCR7ZS5tZXRob2R9ICR7ZS5lbmRwb2ludH0gKCR7ZS50aHJvdWdocHV0LnRvRml4ZWQoMSl9IHJlcS9zZWMpYCkuam9pbignLCAnKX1gKTtcbiAgICB9XG5cbiAgICAvLyBDaGVjayBmb3IgaGlnaCB2YXJpYW5jZSBpbiByZXNwb25zZSB0aW1lc1xuICAgIGNvbnN0IGhpZ2hWYXJpYW5jZUVuZHBvaW50cyA9IHJlc3VsdHMuZmlsdGVyKHIgPT4ge1xuICAgICAgY29uc3QgdmFyaWFuY2UgPSByLm1heFJlc3BvbnNlVGltZSAtIHIubWluUmVzcG9uc2VUaW1lO1xuICAgICAgcmV0dXJuIHZhcmlhbmNlID4gci5hdmVyYWdlUmVzcG9uc2VUaW1lICogMjtcbiAgICB9KTtcblxuICAgIGlmIChoaWdoVmFyaWFuY2VFbmRwb2ludHMubGVuZ3RoID4gMCkge1xuICAgICAgcmVjb21tZW5kYXRpb25zLnB1c2goYEludmVzdGlnYXRlIHJlc3BvbnNlIHRpbWUgdmFyaWFuY2UgZm9yOiAke2hpZ2hWYXJpYW5jZUVuZHBvaW50cy5tYXAoZSA9PiBgJHtlLm1ldGhvZH0gJHtlLmVuZHBvaW50fWApLmpvaW4oJywgJyl9YCk7XG4gICAgfVxuXG4gICAgcmV0dXJuIHJlY29tbWVuZGF0aW9ucztcbiAgfVxuXG4gIC8qKlxuICAgKiBSdW4gcmVncmVzc2lvbiB0ZXN0aW5nXG4gICAqL1xuICBhc3luYyBydW5SZWdyZXNzaW9uVGVzdChcbiAgICBjdXJyZW50UmVwb3J0OiBCZW5jaG1hcmtSZXBvcnQsXG4gICAgY29uZmlnOiBSZWdyZXNzaW9uVGVzdENvbmZpZ1xuICApOiBQcm9taXNlPFJlZ3Jlc3Npb25SZXBvcnQ+IHtcbiAgICBsb2dnZXIuaW5mbygnUnVubmluZyByZWdyZXNzaW9uIHRlc3QnLCB7XG4gICAgICBiYXNlbGluZUZpbGU6IGNvbmZpZy5iYXNlbGluZUZpbGUsXG4gICAgICBjcml0aWNhbEVuZHBvaW50czogY29uZmlnLmNyaXRpY2FsRW5kcG9pbnRzLmxlbmd0aFxuICAgIH0pO1xuXG4gICAgbGV0IGJhc2VsaW5lUmVwb3J0OiBCZW5jaG1hcmtSZXBvcnQgfCB1bmRlZmluZWQ7XG5cbiAgICBpZiAoY29uZmlnLmJhc2VsaW5lRmlsZSkge1xuICAgICAgdHJ5IHtcbiAgICAgICAgY29uc3QgZnMgPSBhd2FpdCBpbXBvcnQoJ2ZzJyk7XG4gICAgICAgIGNvbnN0IGJhc2VsaW5lQ29udGVudCA9IGZzLnJlYWRGaWxlU3luYyhjb25maWcuYmFzZWxpbmVGaWxlLCAndXRmOCcpO1xuICAgICAgICBiYXNlbGluZVJlcG9ydCA9IEpTT04ucGFyc2UoYmFzZWxpbmVDb250ZW50KTtcbiAgICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICAgIGxvZ2dlci53YXJuKCdGYWlsZWQgdG8gbG9hZCBiYXNlbGluZSByZXBvcnQnLCB7IGJhc2VsaW5lRmlsZTogY29uZmlnLmJhc2VsaW5lRmlsZSB9LCBlcnJvcik7XG4gICAgICB9XG4gICAgfVxuXG4gICAgaWYgKCFiYXNlbGluZVJlcG9ydCkge1xuICAgICAgdGhyb3cgbmV3IEVycm9yKCdObyBiYXNlbGluZSByZXBvcnQgYXZhaWxhYmxlIGZvciByZWdyZXNzaW9uIHRlc3RpbmcnKTtcbiAgICB9XG5cbiAgICBjb25zdCByZWdyZXNzaW9uczogUmVncmVzc2lvblJlc3VsdFtdID0gW107XG4gICAgY29uc3QgaW1wcm92ZW1lbnRzOiBSZWdyZXNzaW9uUmVzdWx0W10gPSBbXTtcblxuICAgIC8vIENvbXBhcmUgZWFjaCBlbmRwb2ludFxuICAgIGZvciAoY29uc3QgY3VycmVudFJlc3VsdCBvZiBjdXJyZW50UmVwb3J0LnJlc3VsdHMpIHtcbiAgICAgIGNvbnN0IGJhc2VsaW5lUmVzdWx0ID0gYmFzZWxpbmVSZXBvcnQucmVzdWx0cy5maW5kKFxuICAgICAgICByID0+IHIuZW5kcG9pbnQgPT09IGN1cnJlbnRSZXN1bHQuZW5kcG9pbnQgJiYgci5tZXRob2QgPT09IGN1cnJlbnRSZXN1bHQubWV0aG9kXG4gICAgICApO1xuXG4gICAgICBpZiAoIWJhc2VsaW5lUmVzdWx0KSB7XG4gICAgICAgIGNvbnRpbnVlOyAvLyBTa2lwIG5ldyBlbmRwb2ludHNcbiAgICAgIH1cblxuICAgICAgLy8gQ2hlY2sgcmVzcG9uc2UgdGltZSByZWdyZXNzaW9uXG4gICAgICBjb25zdCByZXNwb25zZVRpbWVDaGFuZ2UgPSBjdXJyZW50UmVzdWx0LmF2ZXJhZ2VSZXNwb25zZVRpbWUgLSBiYXNlbGluZVJlc3VsdC5hdmVyYWdlUmVzcG9uc2VUaW1lO1xuICAgICAgY29uc3QgcmVzcG9uc2VUaW1lQ2hhbmdlUGVyY2VudCA9IChyZXNwb25zZVRpbWVDaGFuZ2UgLyBiYXNlbGluZVJlc3VsdC5hdmVyYWdlUmVzcG9uc2VUaW1lKSAqIDEwMDtcblxuICAgICAgaWYgKE1hdGguYWJzKHJlc3BvbnNlVGltZUNoYW5nZVBlcmNlbnQpID4gY29uZmlnLnRvbGVyYW5jZXMucmVzcG9uc2VUaW1lSW5jcmVhc2UpIHtcbiAgICAgICAgY29uc3QgcmVzdWx0OiBSZWdyZXNzaW9uUmVzdWx0ID0ge1xuICAgICAgICAgIGVuZHBvaW50OiBgJHtjdXJyZW50UmVzdWx0Lm1ldGhvZH0gJHtjdXJyZW50UmVzdWx0LmVuZHBvaW50fWAsXG4gICAgICAgICAgbWV0cmljOiAnQXZlcmFnZSBSZXNwb25zZSBUaW1lJyxcbiAgICAgICAgICBiYXNlbGluZTogYmFzZWxpbmVSZXN1bHQuYXZlcmFnZVJlc3BvbnNlVGltZSxcbiAgICAgICAgICBjdXJyZW50OiBjdXJyZW50UmVzdWx0LmF2ZXJhZ2VSZXNwb25zZVRpbWUsXG4gICAgICAgICAgY2hhbmdlOiByZXNwb25zZVRpbWVDaGFuZ2UsXG4gICAgICAgICAgY2hhbmdlUGVyY2VudGFnZTogcmVzcG9uc2VUaW1lQ2hhbmdlUGVyY2VudCxcbiAgICAgICAgICBpc1JlZ3Jlc3Npb246IHJlc3BvbnNlVGltZUNoYW5nZVBlcmNlbnQgPiAwLFxuICAgICAgICAgIHNldmVyaXR5OiB0aGlzLmNhbGN1bGF0ZVNldmVyaXR5KHJlc3BvbnNlVGltZUNoYW5nZVBlcmNlbnQsIGNvbmZpZy5jcml0aWNhbEVuZHBvaW50cy5pbmNsdWRlcyhjdXJyZW50UmVzdWx0LmVuZHBvaW50KSlcbiAgICAgICAgfTtcblxuICAgICAgICBpZiAocmVzdWx0LmlzUmVncmVzc2lvbikge1xuICAgICAgICAgIHJlZ3Jlc3Npb25zLnB1c2gocmVzdWx0KTtcbiAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICBpbXByb3ZlbWVudHMucHVzaChyZXN1bHQpO1xuICAgICAgICB9XG4gICAgICB9XG5cbiAgICAgIC8vIENoZWNrIHRocm91Z2hwdXQgcmVncmVzc2lvblxuICAgICAgY29uc3QgdGhyb3VnaHB1dENoYW5nZSA9IGN1cnJlbnRSZXN1bHQudGhyb3VnaHB1dCAtIGJhc2VsaW5lUmVzdWx0LnRocm91Z2hwdXQ7XG4gICAgICBjb25zdCB0aHJvdWdocHV0Q2hhbmdlUGVyY2VudCA9ICh0aHJvdWdocHV0Q2hhbmdlIC8gYmFzZWxpbmVSZXN1bHQudGhyb3VnaHB1dCkgKiAxMDA7XG5cbiAgICAgIGlmIChNYXRoLmFicyh0aHJvdWdocHV0Q2hhbmdlUGVyY2VudCkgPiBjb25maWcudG9sZXJhbmNlcy50aHJvdWdocHV0RGVjcmVhc2UpIHtcbiAgICAgICAgY29uc3QgcmVzdWx0OiBSZWdyZXNzaW9uUmVzdWx0ID0ge1xuICAgICAgICAgIGVuZHBvaW50OiBgJHtjdXJyZW50UmVzdWx0Lm1ldGhvZH0gJHtjdXJyZW50UmVzdWx0LmVuZHBvaW50fWAsXG4gICAgICAgICAgbWV0cmljOiAnVGhyb3VnaHB1dCcsXG4gICAgICAgICAgYmFzZWxpbmU6IGJhc2VsaW5lUmVzdWx0LnRocm91Z2hwdXQsXG4gICAgICAgICAgY3VycmVudDogY3VycmVudFJlc3VsdC50aHJvdWdocHV0LFxuICAgICAgICAgIGNoYW5nZTogdGhyb3VnaHB1dENoYW5nZSxcbiAgICAgICAgICBjaGFuZ2VQZXJjZW50YWdlOiB0aHJvdWdocHV0Q2hhbmdlUGVyY2VudCxcbiAgICAgICAgICBpc1JlZ3Jlc3Npb246IHRocm91Z2hwdXRDaGFuZ2VQZXJjZW50IDwgMCxcbiAgICAgICAgICBzZXZlcml0eTogdGhpcy5jYWxjdWxhdGVTZXZlcml0eShNYXRoLmFicyh0aHJvdWdocHV0Q2hhbmdlUGVyY2VudCksIGNvbmZpZy5jcml0aWNhbEVuZHBvaW50cy5pbmNsdWRlcyhjdXJyZW50UmVzdWx0LmVuZHBvaW50KSlcbiAgICAgICAgfTtcblxuICAgICAgICBpZiAocmVzdWx0LmlzUmVncmVzc2lvbikge1xuICAgICAgICAgIHJlZ3Jlc3Npb25zLnB1c2gocmVzdWx0KTtcbiAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICBpbXByb3ZlbWVudHMucHVzaChyZXN1bHQpO1xuICAgICAgICB9XG4gICAgICB9XG5cbiAgICAgIC8vIENoZWNrIGVycm9yIHJhdGUgcmVncmVzc2lvblxuICAgICAgY29uc3QgZXJyb3JSYXRlQ2hhbmdlID0gY3VycmVudFJlc3VsdC5lcnJvclJhdGUgLSBiYXNlbGluZVJlc3VsdC5lcnJvclJhdGU7XG5cbiAgICAgIGlmIChNYXRoLmFicyhlcnJvclJhdGVDaGFuZ2UpID4gY29uZmlnLnRvbGVyYW5jZXMuZXJyb3JSYXRlSW5jcmVhc2UpIHtcbiAgICAgICAgY29uc3QgcmVzdWx0OiBSZWdyZXNzaW9uUmVzdWx0ID0ge1xuICAgICAgICAgIGVuZHBvaW50OiBgJHtjdXJyZW50UmVzdWx0Lm1ldGhvZH0gJHtjdXJyZW50UmVzdWx0LmVuZHBvaW50fWAsXG4gICAgICAgICAgbWV0cmljOiAnRXJyb3IgUmF0ZScsXG4gICAgICAgICAgYmFzZWxpbmU6IGJhc2VsaW5lUmVzdWx0LmVycm9yUmF0ZSxcbiAgICAgICAgICBjdXJyZW50OiBjdXJyZW50UmVzdWx0LmVycm9yUmF0ZSxcbiAgICAgICAgICBjaGFuZ2U6IGVycm9yUmF0ZUNoYW5nZSxcbiAgICAgICAgICBjaGFuZ2VQZXJjZW50YWdlOiBiYXNlbGluZVJlc3VsdC5lcnJvclJhdGUgPiAwID8gKGVycm9yUmF0ZUNoYW5nZSAvIGJhc2VsaW5lUmVzdWx0LmVycm9yUmF0ZSkgKiAxMDAgOiAwLFxuICAgICAgICAgIGlzUmVncmVzc2lvbjogZXJyb3JSYXRlQ2hhbmdlID4gMCxcbiAgICAgICAgICBzZXZlcml0eTogdGhpcy5jYWxjdWxhdGVTZXZlcml0eShNYXRoLmFicyhlcnJvclJhdGVDaGFuZ2UpLCBjb25maWcuY3JpdGljYWxFbmRwb2ludHMuaW5jbHVkZXMoY3VycmVudFJlc3VsdC5lbmRwb2ludCkpXG4gICAgICAgIH07XG5cbiAgICAgICAgaWYgKHJlc3VsdC5pc1JlZ3Jlc3Npb24pIHtcbiAgICAgICAgICByZWdyZXNzaW9ucy5wdXNoKHJlc3VsdCk7XG4gICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgaW1wcm92ZW1lbnRzLnB1c2gocmVzdWx0KTtcbiAgICAgICAgfVxuICAgICAgfVxuICAgIH1cblxuICAgIGNvbnN0IGNyaXRpY2FsUmVncmVzc2lvbnMgPSByZWdyZXNzaW9ucy5maWx0ZXIociA9PiByLnNldmVyaXR5ID09PSAnY3JpdGljYWwnKS5sZW5ndGg7XG4gICAgY29uc3Qgb3ZlcmFsbFN0YXR1cyA9IGNyaXRpY2FsUmVncmVzc2lvbnMgPiAwID8gJ2ZhaWwnIDogcmVncmVzc2lvbnMubGVuZ3RoID4gMCA/ICd3YXJuaW5nJyA6ICdwYXNzJztcblxuICAgIGNvbnN0IHJlcG9ydDogUmVncmVzc2lvblJlcG9ydCA9IHtcbiAgICAgIHRpbWVzdGFtcDogbmV3IERhdGUoKS50b0lTT1N0cmluZygpLFxuICAgICAgYmFzZWxpbmVUaW1lc3RhbXA6IGJhc2VsaW5lUmVwb3J0LnRpbWVzdGFtcCxcbiAgICAgIHJlZ3Jlc3Npb25zLFxuICAgICAgaW1wcm92ZW1lbnRzLFxuICAgICAgc3VtbWFyeToge1xuICAgICAgICB0b3RhbFJlZ3Jlc3Npb25zOiByZWdyZXNzaW9ucy5sZW5ndGgsXG4gICAgICAgIGNyaXRpY2FsUmVncmVzc2lvbnMsXG4gICAgICAgIHRvdGFsSW1wcm92ZW1lbnRzOiBpbXByb3ZlbWVudHMubGVuZ3RoLFxuICAgICAgICBvdmVyYWxsU3RhdHVzXG4gICAgICB9XG4gICAgfTtcblxuICAgIGxvZ2dlci5pbmZvKCdSZWdyZXNzaW9uIHRlc3QgY29tcGxldGVkJywge1xuICAgICAgcmVncmVzc2lvbnM6IHJlcG9ydC5zdW1tYXJ5LnRvdGFsUmVncmVzc2lvbnMsXG4gICAgICBjcml0aWNhbFJlZ3Jlc3Npb25zOiByZXBvcnQuc3VtbWFyeS5jcml0aWNhbFJlZ3Jlc3Npb25zLFxuICAgICAgaW1wcm92ZW1lbnRzOiByZXBvcnQuc3VtbWFyeS50b3RhbEltcHJvdmVtZW50cyxcbiAgICAgIHN0YXR1czogcmVwb3J0LnN1bW1hcnkub3ZlcmFsbFN0YXR1c1xuICAgIH0pO1xuXG4gICAgcmV0dXJuIHJlcG9ydDtcbiAgfVxuXG4gIC8qKlxuICAgKiBDYWxjdWxhdGUgc2V2ZXJpdHkgb2YgcmVncmVzc2lvblxuICAgKi9cbiAgcHJpdmF0ZSBjYWxjdWxhdGVTZXZlcml0eShjaGFuZ2VQZXJjZW50OiBudW1iZXIsIGlzQ3JpdGljYWxFbmRwb2ludDogYm9vbGVhbik6IFJlZ3Jlc3Npb25SZXN1bHRbJ3NldmVyaXR5J10ge1xuICAgIGlmIChpc0NyaXRpY2FsRW5kcG9pbnQgJiYgY2hhbmdlUGVyY2VudCA+IDEwKSByZXR1cm4gJ2NyaXRpY2FsJztcbiAgICBpZiAoY2hhbmdlUGVyY2VudCA+IDUwKSByZXR1cm4gJ2NyaXRpY2FsJztcbiAgICBpZiAoY2hhbmdlUGVyY2VudCA+IDI1KSByZXR1cm4gJ2hpZ2gnO1xuICAgIGlmIChjaGFuZ2VQZXJjZW50ID4gMTApIHJldHVybiAnbWVkaXVtJztcbiAgICByZXR1cm4gJ2xvdyc7XG4gIH1cblxuICAvKipcbiAgICogR2V0IHBlcmZvcm1hbmNlIHRlc3Qgc3VpdGVzXG4gICAqL1xuICBwcml2YXRlIGdldFBlcmZvcm1hbmNlVGVzdFN1aXRlcygpOiBWYWxpZGF0aW9uVGVzdFtdIHtcbiAgICByZXR1cm4gW1xuICAgICAge1xuICAgICAgICBuYW1lOiAnR2V0IGFsbCBkb2N0b3JzIGJhc2ljIGluZm8gLSBQZXJmb3JtYW5jZScsXG4gICAgICAgIGVuZHBvaW50OiAnL2RvY3RvcnMvYmFzaWMnLFxuICAgICAgICBtZXRob2Q6ICdHRVQnLFxuICAgICAgICBleHBlY3RlZFN0YXR1czogMjAwXG4gICAgICB9LFxuICAgICAge1xuICAgICAgICBuYW1lOiAnR2V0IGRvY3RvciBiYXNpYyBpbmZvIGJ5IElEIC0gUGVyZm9ybWFuY2UnLFxuICAgICAgICBlbmRwb2ludDogJy9kb2N0b3JzL2Jhc2ljL3Rlc3QtZG9jdG9yLTEnLFxuICAgICAgICBtZXRob2Q6ICdHRVQnLFxuICAgICAgICBleHBlY3RlZFN0YXR1czogMjAwXG4gICAgICB9LFxuICAgICAge1xuICAgICAgICBuYW1lOiAnR2V0IGRvY3RvciBzZXJ2aWNlcyAtIFBlcmZvcm1hbmNlJyxcbiAgICAgICAgZW5kcG9pbnQ6ICcvZG9jdG9ycy9zZXJ2aWNlcy90ZXN0LWRvY3Rvci0xJyxcbiAgICAgICAgbWV0aG9kOiAnR0VUJyxcbiAgICAgICAgZXhwZWN0ZWRTdGF0dXM6IDIwMFxuICAgICAgfSxcbiAgICAgIHtcbiAgICAgICAgbmFtZTogJ0dldCBkb2N0b3IgYXZhaWxhYmlsaXR5IC0gUGVyZm9ybWFuY2UnLFxuICAgICAgICBlbmRwb2ludDogJy9kb2N0b3JzL2F2YWlsYWJpbGl0eS90ZXN0LWRvY3Rvci0xJyxcbiAgICAgICAgbWV0aG9kOiAnR0VUJyxcbiAgICAgICAgZXhwZWN0ZWRTdGF0dXM6IDIwMFxuICAgICAgfSxcbiAgICAgIHtcbiAgICAgICAgbmFtZTogJ0dldCBhZ2dyZWdhdGVkIGRvY3RvciBwcm9maWxlIC0gUGVyZm9ybWFuY2UnLFxuICAgICAgICBlbmRwb2ludDogJy9kb2N0b3JzL2FnZ3JlZ2F0ZWQvdGVzdC1kb2N0b3ItMScsXG4gICAgICAgIG1ldGhvZDogJ0dFVCcsXG4gICAgICAgIGV4cGVjdGVkU3RhdHVzOiAyMDBcbiAgICAgIH1cbiAgICBdO1xuICB9XG5cbiAgLyoqXG4gICAqIERlbGF5IGV4ZWN1dGlvblxuICAgKi9cbiAgcHJpdmF0ZSBkZWxheShtczogbnVtYmVyKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgcmV0dXJuIG5ldyBQcm9taXNlKHJlc29sdmUgPT4gc2V0VGltZW91dChyZXNvbHZlLCBtcykpO1xuICB9XG5cbiAgLyoqXG4gICAqIFNhdmUgYmVuY2htYXJrIHJlcG9ydCB0byBmaWxlXG4gICAqL1xuICBhc3luYyBzYXZlQmVuY2htYXJrUmVwb3J0KHJlcG9ydDogQmVuY2htYXJrUmVwb3J0LCBmaWxlbmFtZT86IHN0cmluZyk6IFByb21pc2U8c3RyaW5nPiB7XG4gICAgY29uc3QgZnMgPSBhd2FpdCBpbXBvcnQoJ2ZzJyk7XG4gICAgY29uc3QgcGF0aCA9IGF3YWl0IGltcG9ydCgncGF0aCcpO1xuICAgIFxuICAgIGlmICghZmlsZW5hbWUpIHtcbiAgICAgIGNvbnN0IHRpbWVzdGFtcCA9IG5ldyBEYXRlKCkudG9JU09TdHJpbmcoKS5yZXBsYWNlKC9bOi5dL2csICctJyk7XG4gICAgICBmaWxlbmFtZSA9IGBiZW5jaG1hcmstcmVwb3J0LSR7dGltZXN0YW1wfS5qc29uYDtcbiAgICB9XG5cbiAgICBjb25zdCBvdXRwdXREaXIgPSAnLi9yZXBvcnRzJztcbiAgICBpZiAoIWZzLmV4aXN0c1N5bmMob3V0cHV0RGlyKSkge1xuICAgICAgZnMubWtkaXJTeW5jKG91dHB1dERpciwgeyByZWN1cnNpdmU6IHRydWUgfSk7XG4gICAgfVxuXG4gICAgY29uc3QgZmlsZXBhdGggPSBwYXRoLmpvaW4ob3V0cHV0RGlyLCBmaWxlbmFtZSk7XG4gICAgZnMud3JpdGVGaWxlU3luYyhmaWxlcGF0aCwgSlNPTi5zdHJpbmdpZnkocmVwb3J0LCBudWxsLCAyKSk7XG5cbiAgICBsb2dnZXIuaW5mbygnQmVuY2htYXJrIHJlcG9ydCBzYXZlZCcsIHsgZmlsZXBhdGggfSk7XG4gICAgcmV0dXJuIGZpbGVwYXRoO1xuICB9XG5cbiAgLyoqXG4gICAqIExvYWQgYmVuY2htYXJrIHJlcG9ydCBmcm9tIGZpbGVcbiAgICovXG4gIGFzeW5jIGxvYWRCZW5jaG1hcmtSZXBvcnQoZmlsZXBhdGg6IHN0cmluZyk6IFByb21pc2U8QmVuY2htYXJrUmVwb3J0PiB7XG4gICAgY29uc3QgZnMgPSBhd2FpdCBpbXBvcnQoJ2ZzJyk7XG4gICAgXG4gICAgaWYgKCFmcy5leGlzdHNTeW5jKGZpbGVwYXRoKSkge1xuICAgICAgdGhyb3cgbmV3IEVycm9yKGBCZW5jaG1hcmsgcmVwb3J0IGZpbGUgbm90IGZvdW5kOiAke2ZpbGVwYXRofWApO1xuICAgIH1cblxuICAgIGNvbnN0IGNvbnRlbnQgPSBmcy5yZWFkRmlsZVN5bmMoZmlsZXBhdGgsICd1dGY4Jyk7XG4gICAgcmV0dXJuIEpTT04ucGFyc2UoY29udGVudCk7XG4gIH1cbn0iXX0=