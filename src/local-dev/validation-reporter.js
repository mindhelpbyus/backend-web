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
exports.ValidationReporter = void 0;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const logger_1 = require("../shared/logger");
const logger = (0, logger_1.createLogger)('validation-reporter');
class ValidationReporter {
    constructor(config = {}) {
        this.reportHistory = [];
        this.config = {
            outputDir: './reports',
            formats: ['html', 'json'],
            includeDetails: true,
            includePerformanceMetrics: true,
            includeHistoricalComparison: true,
            ...config
        };
        // Ensure output directory exists
        if (!fs.existsSync(this.config.outputDir)) {
            fs.mkdirSync(this.config.outputDir, { recursive: true });
        }
        // Load report history
        this.loadReportHistory();
    }
    /**
     * Generate comprehensive validation report
     */
    async generateDetailedReport(report) {
        logger.info('Generating detailed validation report', {
            totalTests: report.totalTests,
            passed: report.passed,
            failed: report.failed
        });
        const performanceMetrics = this.calculatePerformanceMetrics(report);
        const historicalComparison = this.config.includeHistoricalComparison
            ? this.generateHistoricalComparison(report)
            : undefined;
        const recommendations = this.generateRecommendations(report, performanceMetrics);
        const trends = this.analyzeTrends(report);
        const detailedReport = {
            ...report,
            performanceMetrics,
            historicalComparison,
            recommendations,
            trends
        };
        // Save to history
        this.reportHistory.push(report);
        this.saveReportHistory();
        return detailedReport;
    }
    /**
     * Generate reports in multiple formats
     */
    async generateReports(report) {
        const detailedReport = await this.generateDetailedReport(report);
        const generatedFiles = [];
        for (const format of this.config.formats) {
            const filename = await this.generateReport(detailedReport, format);
            generatedFiles.push(filename);
        }
        logger.info('Generated validation reports', {
            formats: this.config.formats,
            files: generatedFiles
        });
        return generatedFiles;
    }
    /**
     * Generate report in specific format
     */
    async generateReport(report, format) {
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        const filename = path.join(this.config.outputDir, `validation-report-${timestamp}.${format}`);
        switch (format) {
            case 'json':
                await this.generateJsonReport(report, filename);
                break;
            case 'html':
                await this.generateHtmlReport(report, filename);
                break;
            case 'csv':
                await this.generateCsvReport(report, filename);
                break;
            case 'junit':
                await this.generateJunitReport(report, filename);
                break;
            default:
                throw new Error(`Unsupported report format: ${format}`);
        }
        return filename;
    }
    /**
     * Generate JSON report
     */
    async generateJsonReport(report, filename) {
        const jsonContent = JSON.stringify(report, null, 2);
        fs.writeFileSync(filename, jsonContent);
        logger.debug('Generated JSON report', { filename });
    }
    /**
     * Generate HTML report
     */
    async generateHtmlReport(report, filename) {
        const htmlContent = this.generateHtmlContent(report);
        fs.writeFileSync(filename, htmlContent);
        logger.debug('Generated HTML report', { filename });
    }
    /**
     * Generate CSV report
     */
    async generateCsvReport(report, filename) {
        const csvContent = this.generateCsvContent(report);
        fs.writeFileSync(filename, csvContent);
        logger.debug('Generated CSV report', { filename });
    }
    /**
     * Generate JUnit XML report
     */
    async generateJunitReport(report, filename) {
        const junitContent = this.generateJunitContent(report);
        fs.writeFileSync(filename, junitContent);
        logger.debug('Generated JUnit report', { filename });
    }
    /**
     * Calculate performance metrics
     */
    calculatePerformanceMetrics(report) {
        const responseTimes = report.results.map(r => r.responseTime).sort((a, b) => a - b);
        const totalRequests = report.results.length;
        const errors = report.results.filter(r => !r.passed).length;
        const duration = report.duration / 1000; // Convert to seconds
        return {
            totalRequests,
            averageResponseTime: responseTimes.reduce((sum, time) => sum + time, 0) / totalRequests,
            medianResponseTime: responseTimes[Math.floor(responseTimes.length / 2)],
            p95ResponseTime: responseTimes[Math.floor(responseTimes.length * 0.95)],
            p99ResponseTime: responseTimes[Math.floor(responseTimes.length * 0.99)],
            slowestEndpoints: report.results
                .sort((a, b) => b.responseTime - a.responseTime)
                .slice(0, 5)
                .map(r => ({ endpoint: `${r.method} ${r.endpoint}`, responseTime: r.responseTime })),
            fastestEndpoints: report.results
                .sort((a, b) => a.responseTime - b.responseTime)
                .slice(0, 5)
                .map(r => ({ endpoint: `${r.method} ${r.endpoint}`, responseTime: r.responseTime })),
            errorRate: (errors / totalRequests) * 100,
            throughput: totalRequests / duration
        };
    }
    /**
     * Generate historical comparison
     */
    generateHistoricalComparison(report) {
        if (this.reportHistory.length === 0) {
            return undefined;
        }
        const previousReport = this.reportHistory[this.reportHistory.length - 1];
        const currentTests = new Set(report.results.map(r => r.testName));
        const previousTests = new Set(previousReport.results.map(r => r.testName));
        const improvements = [];
        const regressions = [];
        // Compare test results
        for (const result of report.results) {
            const previousResult = previousReport.results.find(r => r.testName === result.testName);
            if (previousResult) {
                if (!previousResult.passed && result.passed) {
                    improvements.push(`${result.testName} now passes`);
                }
                else if (previousResult.passed && !result.passed) {
                    regressions.push(`${result.testName} now fails`);
                }
            }
        }
        const newTests = Array.from(currentTests).filter(test => !previousTests.has(test));
        const removedTests = Array.from(previousTests).filter(test => !currentTests.has(test));
        const currentSuccessRate = (report.passed / report.totalTests) * 100;
        const previousSuccessRate = (previousReport.passed / previousReport.totalTests) * 100;
        return {
            previousReport,
            improvements,
            regressions,
            newTests,
            removedTests,
            performanceChanges: {
                averageResponseTimeChange: report.summary.averageResponseTime - previousReport.summary.averageResponseTime,
                errorRateChange: ((report.failed / report.totalTests) - (previousReport.failed / previousReport.totalTests)) * 100,
                successRateChange: currentSuccessRate - previousSuccessRate
            }
        };
    }
    /**
     * Generate recommendations based on report analysis
     */
    generateRecommendations(report, metrics) {
        const recommendations = [];
        // Error rate recommendations
        if (metrics.errorRate > 10) {
            recommendations.push('High error rate detected. Review failing tests and fix underlying issues.');
        }
        else if (metrics.errorRate > 5) {
            recommendations.push('Moderate error rate. Consider investigating failing tests.');
        }
        // Performance recommendations
        if (metrics.averageResponseTime > 5000) {
            recommendations.push('High average response time. Consider optimizing slow endpoints.');
        }
        if (metrics.p95ResponseTime > 10000) {
            recommendations.push('95th percentile response time is high. Investigate performance bottlenecks.');
        }
        // Coverage recommendations
        const endpointCoverage = Object.keys(report.summary.byEndpoint).length;
        if (endpointCoverage < 10) {
            recommendations.push('Low endpoint coverage. Consider adding more comprehensive tests.');
        }
        // Method coverage recommendations
        const methodCoverage = Object.keys(report.summary.byMethod);
        if (!methodCoverage.includes('POST')) {
            recommendations.push('No POST method tests found. Add create operation tests.');
        }
        if (!methodCoverage.includes('PUT')) {
            recommendations.push('No PUT method tests found. Add update operation tests.');
        }
        if (!methodCoverage.includes('DELETE')) {
            recommendations.push('No DELETE method tests found. Add delete operation tests.');
        }
        // Specific endpoint recommendations
        for (const [endpoint, stats] of Object.entries(report.summary.byEndpoint)) {
            if (stats.failed > stats.passed) {
                recommendations.push(`Endpoint ${endpoint} has more failures than successes. Investigate issues.`);
            }
        }
        return recommendations;
    }
    /**
     * Analyze trends from historical data
     */
    analyzeTrends(report) {
        if (this.reportHistory.length < 3) {
            return {
                responseTimesTrend: 'stable',
                errorRateTrend: 'stable',
                coverageTrend: 'stable'
            };
        }
        const recentReports = this.reportHistory.slice(-3);
        const responseTimes = recentReports.map(r => r.summary.averageResponseTime);
        const errorRates = recentReports.map(r => (r.failed / r.totalTests) * 100);
        const coverages = recentReports.map(r => Object.keys(r.summary.byEndpoint).length);
        return {
            responseTimesTrend: this.calculateTrend(responseTimes),
            errorRateTrend: this.calculateTrend(errorRates, true), // Lower is better for error rates
            coverageTrend: this.calculateTrend(coverages)
        };
    }
    /**
     * Calculate trend direction
     */
    calculateTrend(values, lowerIsBetter = false) {
        if (values.length < 2)
            return 'stable';
        const first = values[0];
        const last = values[values.length - 1];
        const change = ((last - first) / first) * 100;
        const threshold = 5; // 5% change threshold
        if (Math.abs(change) < threshold) {
            return 'stable';
        }
        if (lowerIsBetter) {
            return change < 0 ? 'improving' : 'degrading';
        }
        else {
            return change > 0 ? 'improving' : 'degrading';
        }
    }
    /**
     * Generate HTML content
     */
    generateHtmlContent(report) {
        const successRate = ((report.passed / report.totalTests) * 100).toFixed(1);
        const statusClass = report.failed === 0 ? 'success' : report.failed < report.passed ? 'warning' : 'danger';
        return `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>API Validation Report</title>
    <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; margin: 0; padding: 20px; background: #f8f9fa; }
        .container { max-width: 1200px; margin: 0 auto; }
        .header { background: white; padding: 30px; border-radius: 8px; box-shadow: 0 2px 4px rgba(0,0,0,0.1); margin-bottom: 20px; }
        .success { color: #28a745; }
        .warning { color: #ffc107; }
        .danger { color: #dc3545; }
        .info { color: #17a2b8; }
        .card { background: white; border-radius: 8px; box-shadow: 0 2px 4px rgba(0,0,0,0.1); margin-bottom: 20px; }
        .card-header { padding: 20px; border-bottom: 1px solid #e9ecef; font-weight: 600; }
        .card-body { padding: 20px; }
        .metrics-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(250px, 1fr)); gap: 20px; margin-bottom: 20px; }
        .metric-card { background: #f8f9fa; padding: 20px; border-radius: 6px; text-align: center; }
        .metric-value { font-size: 2em; font-weight: bold; margin-bottom: 5px; }
        .metric-label { color: #6c757d; font-size: 0.9em; }
        .test-result { border: 1px solid #e9ecef; margin-bottom: 10px; padding: 15px; border-radius: 6px; }
        .test-result.passed { border-left: 4px solid #28a745; background: #f8fff9; }
        .test-result.failed { border-left: 4px solid #dc3545; background: #fff8f8; }
        .test-details { margin-top: 10px; font-size: 0.9em; color: #6c757d; }
        .recommendations { background: #e7f3ff; border: 1px solid #b8daff; border-radius: 6px; padding: 15px; }
        .recommendations ul { margin: 0; padding-left: 20px; }
        .trend-indicator { display: inline-block; padding: 2px 8px; border-radius: 12px; font-size: 0.8em; font-weight: 500; }
        .trend-improving { background: #d4edda; color: #155724; }
        .trend-degrading { background: #f8d7da; color: #721c24; }
        .trend-stable { background: #e2e3e5; color: #383d41; }
        .performance-chart { height: 200px; background: #f8f9fa; border-radius: 6px; display: flex; align-items: center; justify-content: center; color: #6c757d; }
        table { width: 100%; border-collapse: collapse; }
        th, td { padding: 12px; text-align: left; border-bottom: 1px solid #e9ecef; }
        th { background: #f8f9fa; font-weight: 600; }
        .status-badge { padding: 4px 8px; border-radius: 4px; font-size: 0.8em; font-weight: 500; }
        .status-pass { background: #d4edda; color: #155724; }
        .status-fail { background: #f8d7da; color: #721c24; }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>API Validation Report</h1>
            <p><strong>Generated:</strong> ${report.timestamp}</p>
            <p><strong>Duration:</strong> ${report.duration}ms</p>
            <p class="${statusClass}"><strong>Success Rate:</strong> ${successRate}% (${report.passed}/${report.totalTests})</p>
            ${report.trends ? `
                <div style="margin-top: 15px;">
                    <span class="trend-indicator trend-${report.trends.responseTimesTrend}">Response Times: ${report.trends.responseTimesTrend}</span>
                    <span class="trend-indicator trend-${report.trends.errorRateTrend}">Error Rate: ${report.trends.errorRateTrend}</span>
                    <span class="trend-indicator trend-${report.trends.coverageTrend}">Coverage: ${report.trends.coverageTrend}</span>
                </div>
            ` : ''}
        </div>

        <div class="metrics-grid">
            <div class="metric-card">
                <div class="metric-value success">${report.passed}</div>
                <div class="metric-label">Tests Passed</div>
            </div>
            <div class="metric-card">
                <div class="metric-value ${report.failed > 0 ? 'danger' : 'success'}">${report.failed}</div>
                <div class="metric-label">Tests Failed</div>
            </div>
            <div class="metric-card">
                <div class="metric-value info">${report.performanceMetrics.averageResponseTime.toFixed(0)}ms</div>
                <div class="metric-label">Avg Response Time</div>
            </div>
            <div class="metric-card">
                <div class="metric-value info">${report.performanceMetrics.throughput.toFixed(1)}</div>
                <div class="metric-label">Requests/sec</div>
            </div>
        </div>

        ${report.recommendations.length > 0 ? `
            <div class="card">
                <div class="card-header">Recommendations</div>
                <div class="card-body">
                    <div class="recommendations">
                        <ul>
                            ${report.recommendations.map(rec => `<li>${rec}</li>`).join('')}
                        </ul>
                    </div>
                </div>
            </div>
        ` : ''}

        <div class="card">
            <div class="card-header">Performance Metrics</div>
            <div class="card-body">
                <table>
                    <tr><td>Average Response Time</td><td>${report.performanceMetrics.averageResponseTime.toFixed(0)}ms</td></tr>
                    <tr><td>Median Response Time</td><td>${report.performanceMetrics.medianResponseTime.toFixed(0)}ms</td></tr>
                    <tr><td>95th Percentile</td><td>${report.performanceMetrics.p95ResponseTime.toFixed(0)}ms</td></tr>
                    <tr><td>99th Percentile</td><td>${report.performanceMetrics.p99ResponseTime.toFixed(0)}ms</td></tr>
                    <tr><td>Error Rate</td><td>${report.performanceMetrics.errorRate.toFixed(1)}%</td></tr>
                    <tr><td>Throughput</td><td>${report.performanceMetrics.throughput.toFixed(1)} req/sec</td></tr>
                </table>
            </div>
        </div>

        ${report.historicalComparison ? `
            <div class="card">
                <div class="card-header">Historical Comparison</div>
                <div class="card-body">
                    ${report.historicalComparison.improvements.length > 0 ? `
                        <h4 class="success">Improvements</h4>
                        <ul>${report.historicalComparison.improvements.map(imp => `<li>${imp}</li>`).join('')}</ul>
                    ` : ''}
                    ${report.historicalComparison.regressions.length > 0 ? `
                        <h4 class="danger">Regressions</h4>
                        <ul>${report.historicalComparison.regressions.map(reg => `<li>${reg}</li>`).join('')}</ul>
                    ` : ''}
                    ${report.historicalComparison.newTests.length > 0 ? `
                        <h4 class="info">New Tests</h4>
                        <ul>${report.historicalComparison.newTests.map(test => `<li>${test}</li>`).join('')}</ul>
                    ` : ''}
                </div>
            </div>
        ` : ''}

        <div class="card">
            <div class="card-header">Test Results</div>
            <div class="card-body">
                ${report.results.map(result => {
            var _a;
            return `
                    <div class="test-result ${result.passed ? 'passed' : 'failed'}">
                        <h4>
                            <span class="status-badge status-${result.passed ? 'pass' : 'fail'}">
                                ${result.passed ? 'PASS' : 'FAIL'}
                            </span>
                            ${result.testName}
                        </h4>
                        <div class="test-details">
                            <p><strong>Endpoint:</strong> ${result.method} ${result.endpoint}</p>
                            <p><strong>Status:</strong> ${result.actualStatus} (expected: ${result.expectedStatus})</p>
                            <p><strong>Response Time:</strong> ${result.responseTime}ms</p>
                            ${result.error ? `<p class="danger"><strong>Error:</strong> ${result.error}</p>` : ''}
                            ${result.schemaValidation && !result.schemaValidation.passed ? `
                                <div style="background: #f8d7da; padding: 10px; border-radius: 4px; margin-top: 10px;">
                                    <strong>Schema Validation Errors:</strong>
                                    <ul style="margin: 5px 0 0 20px;">
                                        ${((_a = result.schemaValidation.errors) === null || _a === void 0 ? void 0 : _a.map(error => `<li>${error}</li>`).join('')) || ''}
                                    </ul>
                                </div>
                            ` : ''}
                        </div>
                    </div>
                `;
        }).join('')}
            </div>
        </div>
    </div>
</body>
</html>`;
    }
    /**
     * Generate CSV content
     */
    generateCsvContent(report) {
        const headers = [
            'Test Name',
            'Endpoint',
            'Method',
            'Status',
            'Expected Status',
            'Actual Status',
            'Response Time (ms)',
            'Error',
            'Schema Valid'
        ];
        const rows = report.results.map(result => [
            result.testName,
            result.endpoint,
            result.method,
            result.passed ? 'PASS' : 'FAIL',
            result.expectedStatus.toString(),
            result.actualStatus.toString(),
            result.responseTime.toString(),
            result.error || '',
            result.schemaValidation ? (result.schemaValidation.passed ? 'YES' : 'NO') : 'N/A'
        ]);
        return [headers, ...rows].map(row => row.map(cell => `"${cell.replace(/"/g, '""')}"`).join(',')).join('\n');
    }
    /**
     * Generate JUnit XML content
     */
    generateJunitContent(report) {
        var _a;
        const testSuites = this.groupResultsByEndpoint(report.results);
        let xml = '<?xml version="1.0" encoding="UTF-8"?>\n';
        xml += `<testsuites name="API Validation" tests="${report.totalTests}" failures="${report.failed}" time="${(report.duration / 1000).toFixed(3)}">\n`;
        for (const [endpoint, results] of Object.entries(testSuites)) {
            const suiteFailed = results.filter(r => !r.passed).length;
            const suiteTime = results.reduce((sum, r) => sum + r.responseTime, 0) / 1000;
            xml += `  <testsuite name="${endpoint}" tests="${results.length}" failures="${suiteFailed}" time="${suiteTime.toFixed(3)}">\n`;
            for (const result of results) {
                xml += `    <testcase name="${result.testName}" classname="${result.method} ${result.endpoint}" time="${(result.responseTime / 1000).toFixed(3)}">\n`;
                if (!result.passed) {
                    xml += `      <failure message="${result.error || 'Test failed'}" type="AssertionError">\n`;
                    xml += `        Expected status: ${result.expectedStatus}, Actual status: ${result.actualStatus}\n`;
                    if (result.error) {
                        xml += `        Error: ${result.error}\n`;
                    }
                    if (result.schemaValidation && !result.schemaValidation.passed) {
                        xml += `        Schema validation errors: ${(_a = result.schemaValidation.errors) === null || _a === void 0 ? void 0 : _a.join(', ')}\n`;
                    }
                    xml += `      </failure>\n`;
                }
                xml += `    </testcase>\n`;
            }
            xml += `  </testsuite>\n`;
        }
        xml += `</testsuites>\n`;
        return xml;
    }
    /**
     * Group results by endpoint
     */
    groupResultsByEndpoint(results) {
        const grouped = {};
        for (const result of results) {
            const key = `${result.method} ${result.endpoint}`;
            if (!grouped[key]) {
                grouped[key] = [];
            }
            grouped[key].push(result);
        }
        return grouped;
    }
    /**
     * Load report history from file
     */
    loadReportHistory() {
        const historyFile = path.join(this.config.outputDir, 'report-history.json');
        if (fs.existsSync(historyFile)) {
            try {
                const content = fs.readFileSync(historyFile, 'utf8');
                this.reportHistory = JSON.parse(content);
                logger.debug('Loaded report history', { reportCount: this.reportHistory.length });
            }
            catch (error) {
                logger.warn('Failed to load report history', {}, error);
                this.reportHistory = [];
            }
        }
    }
    /**
     * Save report history to file
     */
    saveReportHistory() {
        const historyFile = path.join(this.config.outputDir, 'report-history.json');
        try {
            // Keep only last 50 reports to prevent file from growing too large
            const recentHistory = this.reportHistory.slice(-50);
            fs.writeFileSync(historyFile, JSON.stringify(recentHistory, null, 2));
            logger.debug('Saved report history', { reportCount: recentHistory.length });
        }
        catch (error) {
            logger.warn('Failed to save report history', {}, error);
        }
    }
    /**
     * Get report statistics
     */
    getReportStatistics() {
        if (this.reportHistory.length === 0) {
            return {
                totalReports: 0,
                averageSuccessRate: 0,
                averageResponseTime: 0,
                trendAnalysis: {
                    successRateTrend: 'stable',
                    responseTimeTrend: 'stable'
                }
            };
        }
        const successRates = this.reportHistory.map(r => (r.passed / r.totalTests) * 100);
        const responseTimes = this.reportHistory.map(r => r.summary.averageResponseTime);
        return {
            totalReports: this.reportHistory.length,
            averageSuccessRate: successRates.reduce((sum, rate) => sum + rate, 0) / successRates.length,
            averageResponseTime: responseTimes.reduce((sum, time) => sum + time, 0) / responseTimes.length,
            trendAnalysis: {
                successRateTrend: this.calculateTrend(successRates.slice(-5)),
                responseTimeTrend: this.calculateTrend(responseTimes.slice(-5), true)
            }
        };
    }
    /**
     * Clean up old reports
     */
    cleanupOldReports(maxAge = 30) {
        const cutoffDate = new Date();
        cutoffDate.setDate(cutoffDate.getDate() - maxAge);
        let deletedCount = 0;
        try {
            const files = fs.readdirSync(this.config.outputDir);
            for (const file of files) {
                if (file.startsWith('validation-report-')) {
                    const filePath = path.join(this.config.outputDir, file);
                    const stats = fs.statSync(filePath);
                    if (stats.mtime < cutoffDate) {
                        fs.unlinkSync(filePath);
                        deletedCount++;
                    }
                }
            }
            logger.info('Cleaned up old reports', { deletedCount, maxAge });
        }
        catch (error) {
            logger.warn('Failed to cleanup old reports', {}, error);
        }
        return deletedCount;
    }
}
exports.ValidationReporter = ValidationReporter;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoidmFsaWRhdGlvbi1yZXBvcnRlci5qcyIsInNvdXJjZVJvb3QiOiIiLCJzb3VyY2VzIjpbInZhbGlkYXRpb24tcmVwb3J0ZXIudHMiXSwibmFtZXMiOltdLCJtYXBwaW5ncyI6Ijs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7O0FBQUEsdUNBQXlCO0FBQ3pCLDJDQUE2QjtBQUM3Qiw2Q0FBZ0Q7QUFHaEQsTUFBTSxNQUFNLEdBQUcsSUFBQSxxQkFBWSxFQUFDLHFCQUFxQixDQUFDLENBQUM7QUE4Q25ELE1BQWEsa0JBQWtCO0lBSTdCLFlBQVksU0FBZ0MsRUFBRTtRQUZ0QyxrQkFBYSxHQUF1QixFQUFFLENBQUM7UUFHN0MsSUFBSSxDQUFDLE1BQU0sR0FBRztZQUNaLFNBQVMsRUFBRSxXQUFXO1lBQ3RCLE9BQU8sRUFBRSxDQUFDLE1BQU0sRUFBRSxNQUFNLENBQUM7WUFDekIsY0FBYyxFQUFFLElBQUk7WUFDcEIseUJBQXlCLEVBQUUsSUFBSTtZQUMvQiwyQkFBMkIsRUFBRSxJQUFJO1lBQ2pDLEdBQUcsTUFBTTtTQUNWLENBQUM7UUFFRixpQ0FBaUM7UUFDakMsSUFBSSxDQUFDLEVBQUUsQ0FBQyxVQUFVLENBQUMsSUFBSSxDQUFDLE1BQU0sQ0FBQyxTQUFTLENBQUMsRUFBRSxDQUFDO1lBQzFDLEVBQUUsQ0FBQyxTQUFTLENBQUMsSUFBSSxDQUFDLE1BQU0sQ0FBQyxTQUFTLEVBQUUsRUFBRSxTQUFTLEVBQUUsSUFBSSxFQUFFLENBQUMsQ0FBQztRQUMzRCxDQUFDO1FBRUQsc0JBQXNCO1FBQ3RCLElBQUksQ0FBQyxpQkFBaUIsRUFBRSxDQUFDO0lBQzNCLENBQUM7SUFFRDs7T0FFRztJQUNILEtBQUssQ0FBQyxzQkFBc0IsQ0FBQyxNQUF3QjtRQUNuRCxNQUFNLENBQUMsSUFBSSxDQUFDLHVDQUF1QyxFQUFFO1lBQ25ELFVBQVUsRUFBRSxNQUFNLENBQUMsVUFBVTtZQUM3QixNQUFNLEVBQUUsTUFBTSxDQUFDLE1BQU07WUFDckIsTUFBTSxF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USxHQUFHLElBQUksQ0FBQyxJQUFJLENBQUMsSUFBSSxDQUFDLE1BQU0sQ0FBQyxTQUFTLEVBQUUsSUFBSSxDQUFDLENBQUM7b0JBQ3hELE1BQU0sS0FBSyxHQUFHLEVBQUUsQ0FBQyxRQUFRLENBQUMsUUFBUSxDQUFDLENBQUM7b0JBRXBDLElBQUksS0FBSyxDQUFDLEtBQUssR0FBRyxVQUFVLEVBQUUsQ0FBQzt3QkFDN0IsRUFBRSxDQUFDLFVBQVUsQ0FBQyxRQUFRLENBQUMsQ0FBQzt3QkFDeEIsWUFBWSxFQUFFLENBQUM7b0JBQ2pCLENBQUM7Z0JBQ0gsQ0FBQztZQUNILENBQUM7WUFFRCxNQUFNLENBQUMsSUFBSSxDQUFDLHdCQUF3QixFQUFFLEVBQUUsWUFBWSxFQUFFLE1BQU0sRUFBRSxDQUFDLENBQUM7UUFDbEUsQ0FBQztRQUFDLE9BQU8sS0FBSyxFQUFFLENBQUM7WUFDZixNQUFNLENBQUMsSUFBSSxDQUFDLCtCQUErQixFQUFFLEVBQUUsRUFBRSxLQUFLLENBQUMsQ0FBQztRQUMxRCxDQUFDO1FBRUQsT0FBTyxZQUFZLENBQUM7SUFDdEIsQ0FBQztDQUNGO0FBM3BCRCxnREEycEJDIiwic291cmNlc0NvbnRlbnQiOlsiaW1wb3J0ICogYXMgZnMgZnJvbSAnZnMnO1xuaW1wb3J0ICogYXMgcGF0aCBmcm9tICdwYXRoJztcbmltcG9ydCB7IGNyZWF0ZUxvZ2dlciB9IGZyb20gJy4uL3NoYXJlZC9sb2dnZXInO1xuaW1wb3J0IHsgVmFsaWRhdGlvblJlcG9ydCwgVmFsaWRhdGlvblJlc3VsdCB9IGZyb20gJy4vYXBpLXZhbGlkYXRvcic7XG5cbmNvbnN0IGxvZ2dlciA9IGNyZWF0ZUxvZ2dlcigndmFsaWRhdGlvbi1yZXBvcnRlcicpO1xuXG5leHBvcnQgaW50ZXJmYWNlIFJlcG9ydENvbmZpZyB7XG4gIG91dHB1dERpcjogc3RyaW5nO1xuICBmb3JtYXRzOiAoJ2pzb24nIHwgJ2h0bWwnIHwgJ2NzdicgfCAnanVuaXQnKVtdO1xuICBpbmNsdWRlRGV0YWlsczogYm9vbGVhbjtcbiAgaW5jbHVkZVBlcmZvcm1hbmNlTWV0cmljczogYm9vbGVhbjtcbiAgaW5jbHVkZUhpc3RvcmljYWxDb21wYXJpc29uOiBib29sZWFuO1xufVxuXG5leHBvcnQgaW50ZXJmYWNlIFBlcmZvcm1hbmNlTWV0cmljcyB7XG4gIHRvdGFsUmVxdWVzdHM6IG51bWJlcjtcbiAgYXZlcmFnZVJlc3BvbnNlVGltZTogbnVtYmVyO1xuICBtZWRpYW5SZXNwb25zZVRpbWU6IG51bWJlcjtcbiAgcDk1UmVzcG9uc2VUaW1lOiBudW1iZXI7XG4gIHA5OVJlc3BvbnNlVGltZTogbnVtYmVyO1xuICBzbG93ZXN0RW5kcG9pbnRzOiBBcnJheTx7IGVuZHBvaW50OiBzdHJpbmc7IHJlc3BvbnNlVGltZTogbnVtYmVyIH0+O1xuICBmYXN0ZXN0RW5kcG9pbnRzOiBBcnJheTx7IGVuZHBvaW50OiBzdHJpbmc7IHJlc3BvbnNlVGltZTogbnVtYmVyIH0+O1xuICBlcnJvclJhdGU6IG51bWJlcjtcbiAgdGhyb3VnaHB1dDogbnVtYmVyOyAvLyByZXF1ZXN0cyBwZXIgc2Vjb25kXG59XG5cbmV4cG9ydCBpbnRlcmZhY2UgSGlzdG9yaWNhbENvbXBhcmlzb24ge1xuICBwcmV2aW91c1JlcG9ydD86IFZhbGlkYXRpb25SZXBvcnQ7XG4gIGltcHJvdmVtZW50czogc3RyaW5nW107XG4gIHJlZ3Jlc3Npb25zOiBzdHJpbmdbXTtcbiAgbmV3VGVzdHM6IHN0cmluZ1tdO1xuICByZW1vdmVkVGVzdHM6IHN0cmluZ1tdO1xuICBwZXJmb3JtYW5jZUNoYW5nZXM6IHtcbiAgICBhdmVyYWdlUmVzcG9uc2VUaW1lQ2hhbmdlOiBudW1iZXI7XG4gICAgZXJyb3JSYXRlQ2hhbmdlOiBudW1iZXI7XG4gICAgc3VjY2Vzc1JhdGVDaGFuZ2U6IG51bWJlcjtcbiAgfTtcbn1cblxuZXhwb3J0IGludGVyZmFjZSBEZXRhaWxlZFJlcG9ydCBleHRlbmRzIFZhbGlkYXRpb25SZXBvcnQge1xuICBwZXJmb3JtYW5jZU1ldHJpY3M6IFBlcmZvcm1hbmNlTWV0cmljcztcbiAgaGlzdG9yaWNhbENvbXBhcmlzb24/OiBIaXN0b3JpY2FsQ29tcGFyaXNvbjtcbiAgcmVjb21tZW5kYXRpb25zOiBzdHJpbmdbXTtcbiAgdHJlbmRzOiB7XG4gICAgcmVzcG9uc2VUaW1lc1RyZW5kOiAnaW1wcm92aW5nJyB8ICdkZWdyYWRpbmcnIHwgJ3N0YWJsZSc7XG4gICAgZXJyb3JSYXRlVHJlbmQ6ICdpbXByb3ZpbmcnIHwgJ2RlZ3JhZGluZycgfCAnc3RhYmxlJztcbiAgICBjb3ZlcmFnZVRyZW5kOiAnaW1wcm92aW5nJyB8ICdkZWdyYWRpbmcnIHwgJ3N0YWJsZSc7XG4gIH07XG59XG5cbmV4cG9ydCBjbGFzcyBWYWxpZGF0aW9uUmVwb3J0ZXIge1xuICBwcml2YXRlIGNvbmZpZzogUmVwb3J0Q29uZmlnO1xuICBwcml2YXRlIHJlcG9ydEhpc3Rvcnk6IFZhbGlkYXRpb25SZXBvcnRbXSA9IFtdO1xuXG4gIGNvbnN0cnVjdG9yKGNvbmZpZzogUGFydGlhbDxSZXBvcnRDb25maWc+ID0ge30pIHtcbiAgICB0aGlzLmNvbmZpZyA9IHtcbiAgICAgIG91dHB1dERpcjogJy4vcmVwb3J0cycsXG4gICAgICBmb3JtYXRzOiBbJ2h0bWwnLCAnanNvbiddLFxuICAgICAgaW5jbHVkZURldGFpbHM6IHRydWUsXG4gICAgICBpbmNsdWRlUGVyZm9ybWFuY2VNZXRyaWNzOiB0cnVlLFxuICAgICAgaW5jbHVkZUhpc3RvcmljYWxDb21wYXJpc29uOiB0cnVlLFxuICAgICAgLi4uY29uZmlnXG4gICAgfTtcblxuICAgIC8vIEVuc3VyZSBvdXRwdXQgZGlyZWN0b3J5IGV4aXN0c1xuICAgIGlmICghZnMuZXhpc3RzU3luYyh0aGlzLmNvbmZpZy5vdXRwdXREaXIpKSB7XG4gICAgICBmcy5ta2RpclN5bmModGhpcy5jb25maWcub3V0cHV0RGlyLCB7IHJlY3Vyc2l2ZTogdHJ1ZSB9KTtcbiAgICB9XG5cbiAgICAvLyBMb2FkIHJlcG9ydCBoaXN0b3J5XG4gICAgdGhpcy5sb2FkUmVwb3J0SGlzdG9yeSgpO1xuICB9XG5cbiAgLyoqXG4gICAqIEdlbmVyYXRlIGNvbXByZWhlbnNpdmUgdmFsaWRhdGlvbiByZXBvcnRcbiAgICovXG4gIGFzeW5jIGdlbmVyYXRlRGV0YWlsZWRSZXBvcnQocmVwb3J0OiBWYWxpZGF0aW9uUmVwb3J0KTogUHJvbWlzZTxEZXRhaWxlZFJlcG9ydD4ge1xuICAgIGxvZ2dlci5pbmZvKCdHZW5lcmF0aW5nIGRldGFpbGVkIHZhbGlkYXRpb24gcmVwb3J0Jywge1xuICAgICAgdG90YWxUZXN0czogcmVwb3J0LnRvdGFsVGVzdHMsXG4gICAgICBwYXNzZWQ6IHJlcG9ydC5wYXNzZWQsXG4gICAgICBmYWlsZWQ6IHJlcG9ydC5mYWlsZWRcbiAgICB9KTtcblxuICAgIGNvbnN0IHBlcmZvcm1hbmNlTWV0cmljcyA9IHRoaXMuY2FsY3VsYXRlUGVyZm9ybWFuY2VNZXRyaWNzKHJlcG9ydCk7XG4gICAgY29uc3QgaGlzdG9yaWNhbENvbXBhcmlzb24gPSB0aGlzLmNvbmZpZy5pbmNsdWRlSGlzdG9yaWNhbENvbXBhcmlzb24gXG4gICAgICA/IHRoaXMuZ2VuZXJhdGVIaXN0b3JpY2FsQ29tcGFyaXNvbihyZXBvcnQpXG4gICAgICA6IHVuZGVmaW5lZDtcbiAgICBjb25zdCByZWNvbW1lbmRhdGlvbnMgPSB0aGlzLmdlbmVyYXRlUmVjb21tZW5kYXRpb25zKHJlcG9ydCwgcGVyZm9ybWFuY2VNZXRyaWNzKTtcbiAgICBjb25zdCB0cmVuZHMgPSB0aGlzLmFuYWx5emVUcmVuZHMocmVwb3J0KTtcblxuICAgIGNvbnN0IGRldGFpbGVkUmVwb3J0OiBEZXRhaWxlZFJlcG9ydCA9IHtcbiAgICAgIC4uLnJlcG9ydCxcbiAgICAgIHBlcmZvcm1hbmNlTWV0cmljcyxcbiAgICAgIGhpc3RvcmljYWxDb21wYXJpc29uLFxuICAgICAgcmVjb21tZW5kYXRpb25zLFxuICAgICAgdHJlbmRzXG4gICAgfTtcblxuICAgIC8vIFNhdmUgdG8gaGlzdG9yeVxuICAgIHRoaXMucmVwb3J0SGlzdG9yeS5wdXNoKHJlcG9ydCk7XG4gICAgdGhpcy5zYXZlUmVwb3J0SGlzdG9yeSgpO1xuXG4gICAgcmV0dXJuIGRldGFpbGVkUmVwb3J0O1xuICB9XG5cbiAgLyoqXG4gICAqIEdlbmVyYXRlIHJlcG9ydHMgaW4gbXVsdGlwbGUgZm9ybWF0c1xuICAgKi9cbiAgYXN5bmMgZ2VuZXJhdGVSZXBvcnRzKHJlcG9ydDogVmFsaWRhdGlvblJlcG9ydCk6IFByb21pc2U8c3RyaW5nW10+IHtcbiAgICBjb25zdCBkZXRhaWxlZFJlcG9ydCA9IGF3YWl0IHRoaXMuZ2VuZXJhdGVEZXRhaWxlZFJlcG9ydChyZXBvcnQpO1xuICAgIGNvbnN0IGdlbmVyYXRlZEZpbGVzOiBzdHJpbmdbXSA9IFtdO1xuXG4gICAgZm9yIChjb25zdCBmb3JtYXQgb2YgdGhpcy5jb25maWcuZm9ybWF0cykge1xuICAgICAgY29uc3QgZmlsZW5hbWUgPSBhd2FpdCB0aGlzLmdlbmVyYXRlUmVwb3J0KGRldGFpbGVkUmVwb3J0LCBmb3JtYXQpO1xuICAgICAgZ2VuZXJhdGVkRmlsZXMucHVzaChmaWxlbmFtZSk7XG4gICAgfVxuXG4gICAgbG9nZ2VyLmluZm8oJ0dlbmVyYXRlZCB2YWxpZGF0aW9uIHJlcG9ydHMnLCB7XG4gICAgICBmb3JtYXRzOiB0aGlzLmNvbmZpZy5mb3JtYXRzLFxuICAgICAgZmlsZXM6IGdlbmVyYXRlZEZpbGVzXG4gICAgfSk7XG5cbiAgICByZXR1cm4gZ2VuZXJhdGVkRmlsZXM7XG4gIH1cblxuICAvKipcbiAgICogR2VuZXJhdGUgcmVwb3J0IGluIHNwZWNpZmljIGZvcm1hdFxuICAgKi9cbiAgcHJpdmF0ZSBhc3luYyBnZW5lcmF0ZVJlcG9ydChyZXBvcnQ6IERldGFpbGVkUmVwb3J0LCBmb3JtYXQ6IHN0cmluZyk6IFByb21pc2U8c3RyaW5nPiB7XG4gICAgY29uc3QgdGltZXN0YW1wID0gbmV3IERhdGUoKS50b0lTT1N0cmluZygpLnJlcGxhY2UoL1s6Ll0vZywgJy0nKTtcbiAgICBjb25zdCBmaWxlbmFtZSA9IHBhdGguam9pbih0aGlzLmNvbmZpZy5vdXRwdXREaXIsIGB2YWxpZGF0aW9uLXJlcG9ydC0ke3RpbWVzdGFtcH0uJHtmb3JtYXR9YCk7XG5cbiAgICBzd2l0Y2ggKGZvcm1hdCkge1xuICAgICAgY2FzZSAnanNvbic6XG4gICAgICAgIGF3YWl0IHRoaXMuZ2VuZXJhdGVKc29uUmVwb3J0KHJlcG9ydCwgZmlsZW5hbWUpO1xuICAgICAgICBicmVhaztcbiAgICAgIGNhc2UgJ2h0bWwnOlxuICAgICAgICBhd2FpdCB0aGlzLmdlbmVyYXRlSHRtbFJlcG9ydChyZXBvcnQsIGZpbGVuYW1lKTtcbiAgICAgICAgYnJlYWs7XG4gICAgICBjYXNlICdjc3YnOlxuICAgICAgICBhd2FpdCB0aGlzLmdlbmVyYXRlQ3N2UmVwb3J0KHJlcG9ydCwgZmlsZW5hbWUpO1xuICAgICAgICBicmVhaztcbiAgICAgIGNhc2UgJ2p1bml0JzpcbiAgICAgICAgYXdhaXQgdGhpcy5nZW5lcmF0ZUp1bml0UmVwb3J0KHJlcG9ydCwgZmlsZW5hbWUpO1xuICAgICAgICBicmVhaztcbiAgICAgIGRlZmF1bHQ6XG4gICAgICAgIHRocm93IG5ldyBFcnJvcihgVW5zdXBwb3J0ZWQgcmVwb3J0IGZvcm1hdDogJHtmb3JtYXR9YCk7XG4gICAgfVxuXG4gICAgcmV0dXJuIGZpbGVuYW1lO1xuICB9XG5cbiAgLyoqXG4gICAqIEdlbmVyYXRlIEpTT04gcmVwb3J0XG4gICAqL1xuICBwcml2YXRlIGFzeW5jIGdlbmVyYXRlSnNvblJlcG9ydChyZXBvcnQ6IERldGFpbGVkUmVwb3J0LCBmaWxlbmFtZTogc3RyaW5nKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgY29uc3QganNvbkNvbnRlbnQgPSBKU09OLnN0cmluZ2lmeShyZXBvcnQsIG51bGwsIDIpO1xuICAgIGZzLndyaXRlRmlsZVN5bmMoZmlsZW5hbWUsIGpzb25Db250ZW50KTtcbiAgICBsb2dnZXIuZGVidWcoJ0dlbmVyYXRlZCBKU09OIHJlcG9ydCcsIHsgZmlsZW5hbWUgfSk7XG4gIH1cblxuICAvKipcbiAgICogR2VuZXJhdGUgSFRNTCByZXBvcnRcbiAgICovXG4gIHByaXZhdGUgYXN5bmMgZ2VuZXJhdGVIdG1sUmVwb3J0KHJlcG9ydDogRGV0YWlsZWRSZXBvcnQsIGZpbGVuYW1lOiBzdHJpbmcpOiBQcm9taXNlPHZvaWQ+IHtcbiAgICBjb25zdCBodG1sQ29udGVudCA9IHRoaXMuZ2VuZXJhdGVIdG1sQ29udGVudChyZXBvcnQpO1xuICAgIGZzLndyaXRlRmlsZVN5bmMoZmlsZW5hbWUsIGh0bWxDb250ZW50KTtcbiAgICBsb2dnZXIuZGVidWcoJ0dlbmVyYXRlZCBIVE1MIHJlcG9ydCcsIHsgZmlsZW5hbWUgfSk7XG4gIH1cblxuICAvKipcbiAgICogR2VuZXJhdGUgQ1NWIHJlcG9ydFxuICAgKi9cbiAgcHJpdmF0ZSBhc3luYyBnZW5lcmF0ZUNzdlJlcG9ydChyZXBvcnQ6IERldGFpbGVkUmVwb3J0LCBmaWxlbmFtZTogc3RyaW5nKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgY29uc3QgY3N2Q29udGVudCA9IHRoaXMuZ2VuZXJhdGVDc3ZDb250ZW50KHJlcG9ydCk7XG4gICAgZnMud3JpdGVGaWxlU3luYyhmaWxlbmFtZSwgY3N2Q29udGVudCk7XG4gICAgbG9nZ2VyLmRlYnVnKCdHZW5lcmF0ZWQgQ1NWIHJlcG9ydCcsIHsgZmlsZW5hbWUgfSk7XG4gIH1cblxuICAvKipcbiAgICogR2VuZXJhdGUgSlVuaXQgWE1MIHJlcG9ydFxuICAgKi9cbiAgcHJpdmF0ZSBhc3luYyBnZW5lcmF0ZUp1bml0UmVwb3J0KHJlcG9ydDogRGV0YWlsZWRSZXBvcnQsIGZpbGVuYW1lOiBzdHJpbmcpOiBQcm9taXNlPHZvaWQ+IHtcbiAgICBjb25zdCBqdW5pdENvbnRlbnQgPSB0aGlzLmdlbmVyYXRlSnVuaXRDb250ZW50KHJlcG9ydCk7XG4gICAgZnMud3JpdGVGaWxlU3luYyhmaWxlbmFtZSwganVuaXRDb250ZW50KTtcbiAgICBsb2dnZXIuZGVidWcoJ0dlbmVyYXRlZCBKVW5pdCByZXBvcnQnLCB7IGZpbGVuYW1lIH0pO1xuICB9XG5cbiAgLyoqXG4gICAqIENhbGN1bGF0ZSBwZXJmb3JtYW5jZSBtZXRyaWNzXG4gICAqL1xuICBwcml2YXRlIGNhbGN1bGF0ZVBlcmZvcm1hbmNlTWV0cmljcyhyZXBvcnQ6IFZhbGlkYXRpb25SZXBvcnQpOiBQZXJmb3JtYW5jZU1ldHJpY3Mge1xuICAgIGNvbnN0IHJlc3BvbnNlVGltZXMgPSByZXBvcnQucmVzdWx0cy5tYXAociA9PiByLnJlc3BvbnNlVGltZSkuc29ydCgoYSwgYikgPT4gYSAtIGIpO1xuICAgIGNvbnN0IHRvdGFsUmVxdWVzdHMgPSByZXBvcnQucmVzdWx0cy5sZW5ndGg7XG4gICAgY29uc3QgZXJyb3JzID0gcmVwb3J0LnJlc3VsdHMuZmlsdGVyKHIgPT4gIXIucGFzc2VkKS5sZW5ndGg7XG4gICAgY29uc3QgZHVyYXRpb24gPSByZXBvcnQuZHVyYXRpb24gLyAxMDAwOyAvLyBDb252ZXJ0IHRvIHNlY29uZHNcblxuICAgIHJldHVybiB7XG4gICAgICB0b3RhbFJlcXVlc3RzLFxuICAgICAgYXZlcmFnZVJlc3BvbnNlVGltZTogcmVzcG9uc2VUaW1lcy5yZWR1Y2UoKHN1bSwgdGltZSkgPT4gc3VtICsgdGltZSwgMCkgLyB0b3RhbFJlcXVlc3RzLFxuICAgICAgbWVkaWFuUmVzcG9uc2VUaW1lOiByZXNwb25zZVRpbWVzW01hdGguZmxvb3IocmVzcG9uc2VUaW1lcy5sZW5ndGggLyAyKV0sXG4gICAgICBwOTVSZXNwb25zZVRpbWU6IHJlc3BvbnNlVGltZXNbTWF0aC5mbG9vcihyZXNwb25zZVRpbWVzLmxlbmd0aCAqIDAuOTUpXSxcbiAgICAgIHA5OVJlc3BvbnNlVGltZTogcmVzcG9uc2VUaW1lc1tNYXRoLmZsb29yKHJlc3BvbnNlVGltZXMubGVuZ3RoICogMC45OSldLFxuICAgICAgc2xvd2VzdEVuZHBvaW50czogcmVwb3J0LnJlc3VsdHNcbiAgICAgICAgLnNvcnQoKGEsIGIpID0+IGIucmVzcG9uc2VUaW1lIC0gYS5yZXNwb25zZVRpbWUpXG4gICAgICAgIC5zbGljZSgwLCA1KVxuICAgICAgICAubWFwKHIgPT4gKHsgZW5kcG9pbnQ6IGAke3IubWV0aG9kfSAke3IuZW5kcG9pbnR9YCwgcmVzcG9uc2VUaW1lOiByLnJlc3BvbnNlVGltZSB9KSksXG4gICAgICBmYXN0ZXN0RW5kcG9pbnRzOiByZXBvcnQucmVzdWx0c1xuICAgICAgICAuc29ydCgoYSwgYikgPT4gYS5yZXNwb25zZVRpbWUgLSBiLnJlc3BvbnNlVGltZSlcbiAgICAgICAgLnNsaWNlKDAsIDUpXG4gICAgICAgIC5tYXAociA9PiAoeyBlbmRwb2ludDogYCR7ci5tZXRob2R9ICR7ci5lbmRwb2ludH1gLCByZXNwb25zZVRpbWU6IHIucmVzcG9uc2VUaW1lIH0pKSxcbiAgICAgIGVycm9yUmF0ZTogKGVycm9ycyAvIHRvdGFsUmVxdWVzdHMpICogMTAwLFxuICAgICAgdGhyb3VnaHB1dDogdG90YWxSZXF1ZXN0cyAvIGR1cmF0aW9uXG4gICAgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZW5lcmF0ZSBoaXN0b3JpY2FsIGNvbXBhcmlzb25cbiAgICovXG4gIHByaXZhdGUgZ2VuZXJhdGVIaXN0b3JpY2FsQ29tcGFyaXNvbihyZXBvcnQ6IFZhbGlkYXRpb25SZXBvcnQpOiBIaXN0b3JpY2FsQ29tcGFyaXNvbiB8IHVuZGVmaW5lZCB7XG4gICAgaWYgKHRoaXMucmVwb3J0SGlzdG9yeS5sZW5ndGggPT09IDApIHtcbiAgICAgIHJldHVybiB1bmRlZmluZWQ7XG4gICAgfVxuXG4gICAgY29uc3QgcHJldmlvdXNSZXBvcnQgPSB0aGlzLnJlcG9ydEhpc3RvcnlbdGhpcy5yZXBvcnRIaXN0b3J5Lmxlbmd0aCAtIDFdO1xuICAgIGNvbnN0IGN1cnJlbnRUZXN0cyA9IG5ldyBTZXQocmVwb3J0LnJlc3VsdHMubWFwKHIgPT4gci50ZXN0TmFtZSkpO1xuICAgIGNvbnN0IHByZXZpb3VzVGVzdHMgPSBuZXcgU2V0KHByZXZpb3VzUmVwb3J0LnJlc3VsdHMubWFwKHIgPT4gci50ZXN0TmFtZSkpO1xuXG4gICAgY29uc3QgaW1wcm92ZW1lbnRzOiBzdHJpbmdbXSA9IFtdO1xuICAgIGNvbnN0IHJlZ3Jlc3Npb25zOiBzdHJpbmdbXSA9IFtdO1xuXG4gICAgLy8gQ29tcGFyZSB0ZXN0IHJlc3VsdHNcbiAgICBmb3IgKGNvbnN0IHJlc3VsdCBvZiByZXBvcnQucmVzdWx0cykge1xuICAgICAgY29uc3QgcHJldmlvdXNSZXN1bHQgPSBwcmV2aW91c1JlcG9ydC5yZXN1bHRzLmZpbmQociA9PiByLnRlc3ROYW1lID09PSByZXN1bHQudGVzdE5hbWUpO1xuICAgICAgaWYgKHByZXZpb3VzUmVzdWx0KSB7XG4gICAgICAgIGlmICghcHJldmlvdXNSZXN1bHQucGFzc2VkICYmIHJlc3VsdC5wYXNzZWQpIHtcbiAgICAgICAgICBpbXByb3ZlbWVudHMucHVzaChgJHtyZXN1bHQudGVzdE5hbWV9IG5vdyBwYXNzZXNgKTtcbiAgICAgICAgfSBlbHNlIGlmIChwcmV2aW91c1Jlc3VsdC5wYXNzZWQgJiYgIXJlc3VsdC5wYXNzZWQpIHtcbiAgICAgICAgICByZWdyZXNzaW9ucy5wdXNoKGAke3Jlc3VsdC50ZXN0TmFtZX0gbm93IGZhaWxzYCk7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9XG5cbiAgICBjb25zdCBuZXdUZXN0cyA9IEFycmF5LmZyb20oY3VycmVudFRlc3RzKS5maWx0ZXIodGVzdCA9PiAhcHJldmlvdXNUZXN0cy5oYXModGVzdCkpO1xuICAgIGNvbnN0IHJlbW92ZWRUZXN0cyA9IEFycmF5LmZyb20ocHJldmlvdXNUZXN0cykuZmlsdGVyKHRlc3QgPT4gIWN1cnJlbnRUZXN0cy5oYXModGVzdCkpO1xuXG4gICAgY29uc3QgY3VycmVudFN1Y2Nlc3NSYXRlID0gKHJlcG9ydC5wYXNzZWQgLyByZXBvcnQudG90YWxUZXN0cykgKiAxMDA7XG4gICAgY29uc3QgcHJldmlvdXNTdWNjZXNzUmF0ZSA9IChwcmV2aW91c1JlcG9ydC5wYXNzZWQgLyBwcmV2aW91c1JlcG9ydC50b3RhbFRlc3RzKSAqIDEwMDtcblxuICAgIHJldHVybiB7XG4gICAgICBwcmV2aW91c1JlcG9ydCxcbiAgICAgIGltcHJvdmVtZW50cyxcbiAgICAgIHJlZ3Jlc3Npb25zLFxuICAgICAgbmV3VGVzdHMsXG4gICAgICByZW1vdmVkVGVzdHMsXG4gICAgICBwZXJmb3JtYW5jZUNoYW5nZXM6IHtcbiAgICAgICAgYXZlcmFnZVJlc3BvbnNlVGltZUNoYW5nZTogcmVwb3J0LnN1bW1hcnkuYXZlcmFnZVJlc3BvbnNlVGltZSAtIHByZXZpb3VzUmVwb3J0LnN1bW1hcnkuYXZlcmFnZVJlc3BvbnNlVGltZSxcbiAgICAgICAgZXJyb3JSYXRlQ2hhbmdlOiAoKHJlcG9ydC5mYWlsZWQgLyByZXBvcnQudG90YWxUZXN0cykgLSAocHJldmlvdXNSZXBvcnQuZmFpbGVkIC8gcHJldmlvdXNSZXBvcnQudG90YWxUZXN0cykpICogMTAwLFxuICAgICAgICBzdWNjZXNzUmF0ZUNoYW5nZTogY3VycmVudFN1Y2Nlc3NSYXRlIC0gcHJldmlvdXNTdWNjZXNzUmF0ZVxuICAgICAgfVxuICAgIH07XG4gIH1cblxuICAvKipcbiAgICogR2VuZXJhdGUgcmVjb21tZW5kYXRpb25zIGJhc2VkIG9uIHJlcG9ydCBhbmFseXNpc1xuICAgKi9cbiAgcHJpdmF0ZSBnZW5lcmF0ZVJlY29tbWVuZGF0aW9ucyhyZXBvcnQ6IFZhbGlkYXRpb25SZXBvcnQsIG1ldHJpY3M6IFBlcmZvcm1hbmNlTWV0cmljcyk6IHN0cmluZ1tdIHtcbiAgICBjb25zdCByZWNvbW1lbmRhdGlvbnM6IHN0cmluZ1tdID0gW107XG5cbiAgICAvLyBFcnJvciByYXRlIHJlY29tbWVuZGF0aW9uc1xuICAgIGlmIChtZXRyaWNzLmVycm9yUmF0ZSA+IDEwKSB7XG4gICAgICByZWNvbW1lbmRhdGlvbnMucHVzaCgnSGlnaCBlcnJvciByYXRlIGRldGVjdGVkLiBSZXZpZXcgZmFpbGluZyB0ZXN0cyBhbmQgZml4IHVuZGVybHlpbmcgaXNzdWVzLicpO1xuICAgIH0gZWxzZSBpZiAobWV0cmljcy5lcnJvclJhdGUgPiA1KSB7XG4gICAgICByZWNvbW1lbmRhdGlvbnMucHVzaCgnTW9kZXJhdGUgZXJyb3IgcmF0ZS4gQ29uc2lkZXIgaW52ZXN0aWdhdGluZyBmYWlsaW5nIHRlc3RzLicpO1xuICAgIH1cblxuICAgIC8vIFBlcmZvcm1hbmNlIHJlY29tbWVuZGF0aW9uc1xuICAgIGlmIChtZXRyaWNzLmF2ZXJhZ2VSZXNwb25zZVRpbWUgPiA1MDAwKSB7XG4gICAgICByZWNvbW1lbmRhdGlvbnMucHVzaCgnSGlnaCBhdmVyYWdlIHJlc3BvbnNlIHRpbWUuIENvbnNpZGVyIG9wdGltaXppbmcgc2xvdyBlbmRwb2ludHMuJyk7XG4gICAgfVxuXG4gICAgaWYgKG1ldHJpY3MucDk1UmVzcG9uc2VUaW1lID4gMTAwMDApIHtcbiAgICAgIHJlY29tbWVuZGF0aW9ucy5wdXNoKCc5NXRoIHBlcmNlbnRpbGUgcmVzcG9uc2UgdGltZSBpcyBoaWdoLiBJbnZlc3RpZ2F0ZSBwZXJmb3JtYW5jZSBib3R0bGVuZWNrcy4nKTtcbiAgICB9XG5cbiAgICAvLyBDb3ZlcmFnZSByZWNvbW1lbmRhdGlvbnNcbiAgICBjb25zdCBlbmRwb2ludENvdmVyYWdlID0gT2JqZWN0LmtleXMocmVwb3J0LnN1bW1hcnkuYnlFbmRwb2ludCkubGVuZ3RoO1xuICAgIGlmIChlbmRwb2ludENvdmVyYWdlIDwgMTApIHtcbiAgICAgIHJlY29tbWVuZGF0aW9ucy5wdXNoKCdMb3cgZW5kcG9pbnQgY292ZXJhZ2UuIENvbnNpZGVyIGFkZGluZyBtb3JlIGNvbXByZWhlbnNpdmUgdGVzdHMuJyk7XG4gICAgfVxuXG4gICAgLy8gTWV0aG9kIGNvdmVyYWdlIHJlY29tbWVuZGF0aW9uc1xuICAgIGNvbnN0IG1ldGhvZENvdmVyYWdlID0gT2JqZWN0LmtleXMocmVwb3J0LnN1bW1hcnkuYnlNZXRob2QpO1xuICAgIGlmICghbWV0aG9kQ292ZXJhZ2UuaW5jbHVkZXMoJ1BPU1QnKSkge1xuICAgICAgcmVjb21tZW5kYXRpb25zLnB1c2goJ05vIFBPU1QgbWV0aG9kIHRlc3RzIGZvdW5kLiBBZGQgY3JlYXRlIG9wZXJhdGlvbiB0ZXN0cy4nKTtcbiAgICB9XG4gICAgaWYgKCFtZXRob2RDb3ZlcmFnZS5pbmNsdWRlcygnUFVUJykpIHtcbiAgICAgIHJlY29tbWVuZGF0aW9ucy5wdXNoKCdObyBQVVQgbWV0aG9kIHRlc3RzIGZvdW5kLiBBZGQgdXBkYXRlIG9wZXJhdGlvbiB0ZXN0cy4nKTtcbiAgICB9XG4gICAgaWYgKCFtZXRob2RDb3ZlcmFnZS5pbmNsdWRlcygnREVMRVRFJykpIHtcbiAgICAgIHJlY29tbWVuZGF0aW9ucy5wdXNoKCdObyBERUxFVEUgbWV0aG9kIHRlc3RzIGZvdW5kLiBBZGQgZGVsZXRlIG9wZXJhdGlvbiB0ZXN0cy4nKTtcbiAgICB9XG5cbiAgICAvLyBTcGVjaWZpYyBlbmRwb2ludCByZWNvbW1lbmRhdGlvbnNcbiAgICBmb3IgKGNvbnN0IFtlbmRwb2ludCwgc3RhdHNdIG9mIE9iamVjdC5lbnRyaWVzKHJlcG9ydC5zdW1tYXJ5LmJ5RW5kcG9pbnQpKSB7XG4gICAgICBpZiAoc3RhdHMuZmFpbGVkID4gc3RhdHMucGFzc2VkKSB7XG4gICAgICAgIHJlY29tbWVuZGF0aW9ucy5wdXNoKGBFbmRwb2ludCAke2VuZHBvaW50fSBoYXMgbW9yZSBmYWlsdXJlcyB0aGFuIHN1Y2Nlc3Nlcy4gSW52ZXN0aWdhdGUgaXNzdWVzLmApO1xuICAgICAgfVxuICAgIH1cblxuICAgIHJldHVybiByZWNvbW1lbmRhdGlvbnM7XG4gIH1cblxuICAvKipcbiAgICogQW5hbHl6ZSB0cmVuZHMgZnJvbSBoaXN0b3JpY2FsIGRhdGFcbiAgICovXG4gIHByaXZhdGUgYW5hbHl6ZVRyZW5kcyhyZXBvcnQ6IFZhbGlkYXRpb25SZXBvcnQpOiBEZXRhaWxlZFJlcG9ydFsndHJlbmRzJ10ge1xuICAgIGlmICh0aGlzLnJlcG9ydEhpc3RvcnkubGVuZ3RoIDwgMykge1xuICAgICAgcmV0dXJuIHtcbiAgICAgICAgcmVzcG9uc2VUaW1lc1RyZW5kOiAnc3RhYmxlJyxcbiAgICAgICAgZXJyb3JSYXRlVHJlbmQ6ICdzdGFibGUnLFxuICAgICAgICBjb3ZlcmFnZVRyZW5kOiAnc3RhYmxlJ1xuICAgICAgfTtcbiAgICB9XG5cbiAgICBjb25zdCByZWNlbnRSZXBvcnRzID0gdGhpcy5yZXBvcnRIaXN0b3J5LnNsaWNlKC0zKTtcbiAgICBjb25zdCByZXNwb25zZVRpbWVzID0gcmVjZW50UmVwb3J0cy5tYXAociA9PiByLnN1bW1hcnkuYXZlcmFnZVJlc3BvbnNlVGltZSk7XG4gICAgY29uc3QgZXJyb3JSYXRlcyA9IHJlY2VudFJlcG9ydHMubWFwKHIgPT4gKHIuZmFpbGVkIC8gci50b3RhbFRlc3RzKSAqIDEwMCk7XG4gICAgY29uc3QgY292ZXJhZ2VzID0gcmVjZW50UmVwb3J0cy5tYXAociA9PiBPYmplY3Qua2V5cyhyLnN1bW1hcnkuYnlFbmRwb2ludCkubGVuZ3RoKTtcblxuICAgIHJldHVybiB7XG4gICAgICByZXNwb25zZVRpbWVzVHJlbmQ6IHRoaXMuY2FsY3VsYXRlVHJlbmQocmVzcG9uc2VUaW1lcyksXG4gICAgICBlcnJvclJhdGVUcmVuZDogdGhpcy5jYWxjdWxhdGVUcmVuZChlcnJvclJhdGVzLCB0cnVlKSwgLy8gTG93ZXIgaXMgYmV0dGVyIGZvciBlcnJvciByYXRlc1xuICAgICAgY292ZXJhZ2VUcmVuZDogdGhpcy5jYWxjdWxhdGVUcmVuZChjb3ZlcmFnZXMpXG4gICAgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDYWxjdWxhdGUgdHJlbmQgZGlyZWN0aW9uXG4gICAqL1xuICBwcml2YXRlIGNhbGN1bGF0ZVRyZW5kKHZhbHVlczogbnVtYmVyW10sIGxvd2VySXNCZXR0ZXIgPSBmYWxzZSk6ICdpbXByb3ZpbmcnIHwgJ2RlZ3JhZGluZycgfCAnc3RhYmxlJyB7XG4gICAgaWYgKHZhbHVlcy5sZW5ndGggPCAyKSByZXR1cm4gJ3N0YWJsZSc7XG5cbiAgICBjb25zdCBmaXJzdCA9IHZhbHVlc1swXTtcbiAgICBjb25zdCBsYXN0ID0gdmFsdWVzW3ZhbHVlcy5sZW5ndGggLSAxXTtcbiAgICBjb25zdCBjaGFuZ2UgPSAoKGxhc3QgLSBmaXJzdCkgLyBmaXJzdCkgKiAxMDA7XG5cbiAgICBjb25zdCB0aHJlc2hvbGQgPSA1OyAvLyA1JSBjaGFuZ2UgdGhyZXNob2xkXG5cbiAgICBpZiAoTWF0aC5hYnMoY2hhbmdlKSA8IHRocmVzaG9sZCkge1xuICAgICAgcmV0dXJuICdzdGFibGUnO1xuICAgIH1cblxuICAgIGlmIChsb3dlcklzQmV0dGVyKSB7XG4gICAgICByZXR1cm4gY2hhbmdlIDwgMCA/ICdpbXByb3ZpbmcnIDogJ2RlZ3JhZGluZyc7XG4gICAgfSBlbHNlIHtcbiAgICAgIHJldHVybiBjaGFuZ2UgPiAwID8gJ2ltcHJvdmluZycgOiAnZGVncmFkaW5nJztcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogR2VuZXJhdGUgSFRNTCBjb250ZW50XG4gICAqL1xuICBwcml2YXRlIGdlbmVyYXRlSHRtbENvbnRlbnQocmVwb3J0OiBEZXRhaWxlZFJlcG9ydCk6IHN0cmluZyB7XG4gICAgY29uc3Qgc3VjY2Vzc1JhdGUgPSAoKHJlcG9ydC5wYXNzZWQgLyByZXBvcnQudG90YWxUZXN0cykgKiAxMDApLnRvRml4ZWQoMSk7XG4gICAgY29uc3Qgc3RhdHVzQ2xhc3MgPSByZXBvcnQuZmFpbGVkID09PSAwID8gJ3N1Y2Nlc3MnIDogcmVwb3J0LmZhaWxlZCA8IHJlcG9ydC5wYXNzZWQgPyAnd2FybmluZycgOiAnZGFuZ2VyJztcblxuICAgIHJldHVybiBgXG48IURPQ1RZUEUgaHRtbD5cbjxodG1sIGxhbmc9XCJlblwiPlxuPGhlYWQ+XG4gICAgPG1ldGEgY2hhcnNldD1cIlVURi04XCI+XG4gICAgPG1ldGEgbmFtZT1cInZpZXdwb3J0XCIgY29udGVudD1cIndpZHRoPWRldmljZS13aWR0aCwgaW5pdGlhbC1zY2FsZT0xLjBcIj5cbiAgICA8dGl0bGU+QVBJIFZhbGlkYXRpb24gUmVwb3J0PC90aXRsZT5cbiAgICA8c3R5bGU+XG4gICAgICAgIGJvZHkgeyBmb250LWZhbWlseTogLWFwcGxlLXN5c3RlbSwgQmxpbmtNYWNTeXN0ZW1Gb250LCAnU2Vnb2UgVUknLCBSb2JvdG8sIHNhbnMtc2VyaWY7IG1hcmdpbjogMDsgcGFkZGluZzogMjBweDsgYmFja2dyb3VuZDogI2Y4ZjlmYTsgfVxuICAgICAgICAuY29udGFpbmVyIHsgbWF4LXdpZHRoOiAxMjAwcHg7IG1hcmdpbjogMCBhdXRvOyB9XG4gICAgICAgIC5oZWFkZXIgeyBiYWNrZ3JvdW5kOiB3aGl0ZTsgcGFkZGluZzogMzBweDsgYm9yZGVyLXJhZGl1czogOHB4OyBib3gtc2hhZG93OiAwIDJweCA0cHggcmdiYSgwLDAsMCwwLjEpOyBtYXJnaW4tYm90dG9tOiAyMHB4OyB9XG4gICAgICAgIC5zdWNjZXNzIHsgY29sb3I6ICMyOGE3NDU7IH1cbiAgICAgICAgLndhcm5pbmcgeyBjb2xvcjogI2ZmYzEwNzsgfVxuICAgICAgICAuZGFuZ2VyIHsgY29sb3I6ICNkYzM1NDU7IH1cbiAgICAgICAgLmluZm8geyBjb2xvcjogIzE3YTJiODsgfVxuICAgICAgICAuY2FyZCB7IGJhY2tncm91bmQ6IHdoaXRlOyBib3JkZXItcmFkaXVzOiA4cHg7IGJveC1zaGFkb3c6IDAgMnB4IDRweCByZ2JhKDAsMCwwLDAuMSk7IG1hcmdpbi1ib3R0b206IDIwcHg7IH1cbiAgICAgICAgLmNhcmQtaGVhZGVyIHsgcGFkZGluZzogMjBweDsgYm9yZGVyLWJvdHRvbTogMXB4IHNvbGlkICNlOWVjZWY7IGZvbnQtd2VpZ2h0OiA2MDA7IH1cbiAgICAgICAgLmNhcmQtYm9keSB7IHBhZGRpbmc6IDIwcHg7IH1cbiAgICAgICAgLm1ldHJpY3MtZ3JpZCB7IGRpc3BsYXk6IGdyaWQ7IGdyaWQtdGVtcGxhdGUtY29sdW1uczogcmVwZWF0KGF1dG8tZml0LCBtaW5tYXgoMjUwcHgsIDFmcikpOyBnYXA6IDIwcHg7IG1hcmdpbi1ib3R0b206IDIwcHg7IH1cbiAgICAgICAgLm1ldHJpYy1jYXJkIHsgYmFja2dyb3VuZDogI2Y4ZjlmYTsgcGFkZGluZzogMjBweDsgYm9yZGVyLXJhZGl1czogNnB4OyB0ZXh0LWFsaWduOiBjZW50ZXI7IH1cbiAgICAgICAgLm1ldHJpYy12YWx1ZSB7IGZvbnQtc2l6ZTogMmVtOyBmb250LXdlaWdodDogYm9sZDsgbWFyZ2luLWJvdHRvbTogNXB4OyB9XG4gICAgICAgIC5tZXRyaWMtbGFiZWwgeyBjb2xvcjogIzZjNzU3ZDsgZm9udC1zaXplOiAwLjllbTsgfVxuICAgICAgICAudGVzdC1yZXN1bHQgeyBib3JkZXI6IDFweCBzb2xpZCAjZTllY2VmOyBtYXJnaW4tYm90dG9tOiAxMHB4OyBwYWRkaW5nOiAxNXB4OyBib3JkZXItcmFkaXVzOiA2cHg7IH1cbiAgICAgICAgLnRlc3QtcmVzdWx0LnBhc3NlZCB7IGJvcmRlci1sZWZ0OiA0cHggc29saWQgIzI4YTc0NTsgYmFja2dyb3VuZDogI2Y4ZmZmOTsgfVxuICAgICAgICAudGVzdC1yZXN1bHQuZmFpbGVkIHsgYm9yZGVyLWxlZnQ6IDRweCBzb2xpZCAjZGMzNTQ1OyBiYWNrZ3JvdW5kOiAjZmZmOGY4OyB9XG4gICAgICAgIC50ZXN0LWRldGFpbHMgeyBtYXJnaW4tdG9wOiAxMHB4OyBmb250LXNpemU6IDAuOWVtOyBjb2xvcjogIzZjNzU3ZDsgfVxuICAgICAgICAucmVjb21tZW5kYXRpb25zIHsgYmFja2dyb3VuZDogI2U3ZjNmZjsgYm9yZGVyOiAxcHggc29saWQgI2I4ZGFmZjsgYm9yZGVyLXJhZGl1czogNnB4OyBwYWRkaW5nOiAxNXB4OyB9XG4gICAgICAgIC5yZWNvbW1lbmRhdGlvbnMgdWwgeyBtYXJnaW46IDA7IHBhZGRpbmctbGVmdDogMjBweDsgfVxuICAgICAgICAudHJlbmQtaW5kaWNhdG9yIHsgZGlzcGxheTogaW5saW5lLWJsb2NrOyBwYWRkaW5nOiAycHggOHB4OyBib3JkZXItcmFkaXVzOiAxMnB4OyBmb250LXNpemU6IDAuOGVtOyBmb250LXdlaWdodDogNTAwOyB9XG4gICAgICAgIC50cmVuZC1pbXByb3ZpbmcgeyBiYWNrZ3JvdW5kOiAjZDRlZGRhOyBjb2xvcjogIzE1NTcyNDsgfVxuICAgICAgICAudHJlbmQtZGVncmFkaW5nIHsgYmFja2dyb3VuZDogI2Y4ZDdkYTsgY29sb3I6ICM3MjFjMjQ7IH1cbiAgICAgICAgLnRyZW5kLXN0YWJsZSB7IGJhY2tncm91bmQ6ICNlMmUzZTU7IGNvbG9yOiAjMzgzZDQxOyB9XG4gICAgICAgIC5wZXJmb3JtYW5jZS1jaGFydCB7IGhlaWdodDogMjAwcHg7IGJhY2tncm91bmQ6ICNmOGY5ZmE7IGJvcmRlci1yYWRpdXM6IDZweDsgZGlzcGxheTogZmxleDsgYWxpZ24taXRlbXM6IGNlbnRlcjsganVzdGlmeS1jb250ZW50OiBjZW50ZXI7IGNvbG9yOiAjNmM3NTdkOyB9XG4gICAgICAgIHRhYmxlIHsgd2lkdGg6IDEwMCU7IGJvcmRlci1jb2xsYXBzZTogY29sbGFwc2U7IH1cbiAgICAgICAgdGgsIHRkIHsgcGFkZGluZzogMTJweDsgdGV4dC1hbGlnbjogbGVmdDsgYm9yZGVyLWJvdHRvbTogMXB4IHNvbGlkICNlOWVjZWY7IH1cbiAgICAgICAgdGggeyBiYWNrZ3JvdW5kOiAjZjhmOWZhOyBmb250LXdlaWdodDogNjAwOyB9XG4gICAgICAgIC5zdGF0dXMtYmFkZ2UgeyBwYWRkaW5nOiA0cHggOHB4OyBib3JkZXItcmFkaXVzOiA0cHg7IGZvbnQtc2l6ZTogMC44ZW07IGZvbnQtd2VpZ2h0OiA1MDA7IH1cbiAgICAgICAgLnN0YXR1cy1wYXNzIHsgYmFja2dyb3VuZDogI2Q0ZWRkYTsgY29sb3I6ICMxNTU3MjQ7IH1cbiAgICAgICAgLnN0YXR1cy1mYWlsIHsgYmFja2dyb3VuZDogI2Y4ZDdkYTsgY29sb3I6ICM3MjFjMjQ7IH1cbiAgICA8L3N0eWxlPlxuPC9oZWFkPlxuPGJvZHk+XG4gICAgPGRpdiBjbGFzcz1cImNvbnRhaW5lclwiPlxuICAgICAgICA8ZGl2IGNsYXNzPVwiaGVhZGVyXCI+XG4gICAgICAgICAgICA8aDE+QVBJIFZhbGlkYXRpb24gUmVwb3J0PC9oMT5cbiAgICAgICAgICAgIDxwPjxzdHJvbmc+R2VuZXJhdGVkOjwvc3Ryb25nPiAke3JlcG9ydC50aW1lc3RhbXB9PC9wPlxuICAgICAgICAgICAgPHA+PHN0cm9uZz5EdXJhdGlvbjo8L3N0cm9uZz4gJHtyZXBvcnQuZHVyYXRpb259bXM8L3A+XG4gICAgICAgICAgICA8cCBjbGFzcz1cIiR7c3RhdHVzQ2xhc3N9XCI+PHN0cm9uZz5TdWNjZXNzIFJhdGU6PC9zdHJvbmc+ICR7c3VjY2Vzc1JhdGV9JSAoJHtyZXBvcnQucGFzc2VkfS8ke3JlcG9ydC50b3RhbFRlc3RzfSk8L3A+XG4gICAgICAgICAgICAke3JlcG9ydC50cmVuZHMgPyBgXG4gICAgICAgICAgICAgICAgPGRpdiBzdHlsZT1cIm1hcmdpbi10b3A6IDE1cHg7XCI+XG4gICAgICAgICAgICAgICAgICAgIDxzcGFuIGNsYXNzPVwidHJlbmQtaW5kaWNhdG9yIHRyZW5kLSR7cmVwb3J0LnRyZW5kcy5yZXNwb25zZVRpbWVzVHJlbmR9XCI+UmVzcG9uc2UgVGltZXM6ICR7cmVwb3J0LnRyZW5kcy5yZXNwb25zZVRpbWVzVHJlbmR9PC9zcGFuPlxuICAgICAgICAgICAgICAgICAgICA8c3BhbiBjbGFzcz1cInRyZW5kLWluZGljYXRvciB0cmVuZC0ke3JlcG9ydC50cmVuZHMuZXJyb3JSYXRlVHJlbmR9XCI+RXJyb3IgUmF0ZTogJHtyZXBvcnQudHJlbmRzLmVycm9yUmF0ZVRyZW5kfTwvc3Bhbj5cbiAgICAgICAgICAgICAgICAgICAgPHNwYW4gY2xhc3M9XCJ0cmVuZC1pbmRpY2F0b3IgdHJlbmQtJHtyZXBvcnQudHJlbmRzLmNvdmVyYWdlVHJlbmR9XCI+Q292ZXJhZ2U6ICR7cmVwb3J0LnRyZW5kcy5jb3ZlcmFnZVRyZW5kfTwvc3Bhbj5cbiAgICAgICAgICAgICAgICA8L2Rpdj5cbiAgICAgICAgICAgIGAgOiAnJ31cbiAgICAgICAgPC9kaXY+XG5cbiAgICAgICAgPGRpdiBjbGFzcz1cIm1ldHJpY3MtZ3JpZFwiPlxuICAgICAgICAgICAgPGRpdiBjbGFzcz1cIm1ldHJpYy1jYXJkXCI+XG4gICAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cIm1ldHJpYy12YWx1ZSBzdWNjZXNzXCI+JHtyZXBvcnQucGFzc2VkfTwvZGl2PlxuICAgICAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJtZXRyaWMtbGFiZWxcIj5UZXN0cyBQYXNzZWQ8L2Rpdj5cbiAgICAgICAgICAgIDwvZGl2PlxuICAgICAgICAgICAgPGRpdiBjbGFzcz1cIm1ldHJpYy1jYXJkXCI+XG4gICAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cIm1ldHJpYy12YWx1ZSAke3JlcG9ydC5mYWlsZWQgPiAwID8gJ2RhbmdlcicgOiAnc3VjY2Vzcyd9XCI+JHtyZXBvcnQuZmFpbGVkfTwvZGl2PlxuICAgICAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJtZXRyaWMtbGFiZWxcIj5UZXN0cyBGYWlsZWQ8L2Rpdj5cbiAgICAgICAgICAgIDwvZGl2PlxuICAgICAgICAgICAgPGRpdiBjbGFzcz1cIm1ldHJpYy1jYXJkXCI+XG4gICAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cIm1ldHJpYy12YWx1ZSBpbmZvXCI+JHtyZXBvcnQucGVyZm9ybWFuY2VNZXRyaWNzLmF2ZXJhZ2VSZXNwb25zZVRpbWUudG9GaXhlZCgwKX1tczwvZGl2PlxuICAgICAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJtZXRyaWMtbGFiZWxcIj5BdmcgUmVzcG9uc2UgVGltZTwvZGl2PlxuICAgICAgICAgICAgPC9kaXY+XG4gICAgICAgICAgICA8ZGl2IGNsYXNzPVwibWV0cmljLWNhcmRcIj5cbiAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzPVwibWV0cmljLXZhbHVlIGluZm9cIj4ke3JlcG9ydC5wZXJmb3JtYW5jZU1ldHJpY3MudGhyb3VnaHB1dC50b0ZpeGVkKDEpfTwvZGl2PlxuICAgICAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJtZXRyaWMtbGFiZWxcIj5SZXF1ZXN0cy9zZWM8L2Rpdj5cbiAgICAgICAgICAgIDwvZGl2PlxuICAgICAgICA8L2Rpdj5cblxuICAgICAgICAke3JlcG9ydC5yZWNvbW1lbmRhdGlvbnMubGVuZ3RoID4gMCA/IGBcbiAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJjYXJkXCI+XG4gICAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cImNhcmQtaGVhZGVyXCI+UmVjb21tZW5kYXRpb25zPC9kaXY+XG4gICAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cImNhcmQtYm9keVwiPlxuICAgICAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzPVwicmVjb21tZW5kYXRpb25zXCI+XG4gICAgICAgICAgICAgICAgICAgICAgICA8dWw+XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgJHtyZXBvcnQucmVjb21tZW5kYXRpb25zLm1hcChyZWMgPT4gYDxsaT4ke3JlY308L2xpPmApLmpvaW4oJycpfVxuICAgICAgICAgICAgICAgICAgICAgICAgPC91bD5cbiAgICAgICAgICAgICAgICAgICAgPC9kaXY+XG4gICAgICAgICAgICAgICAgPC9kaXY+XG4gICAgICAgICAgICA8L2Rpdj5cbiAgICAgICAgYCA6ICcnfVxuXG4gICAgICAgIDxkaXYgY2xhc3M9XCJjYXJkXCI+XG4gICAgICAgICAgICA8ZGl2IGNsYXNzPVwiY2FyZC1oZWFkZXJcIj5QZXJmb3JtYW5jZSBNZXRyaWNzPC9kaXY+XG4gICAgICAgICAgICA8ZGl2IGNsYXNzPVwiY2FyZC1ib2R5XCI+XG4gICAgICAgICAgICAgICAgPHRhYmxlPlxuICAgICAgICAgICAgICAgICAgICA8dHI+PHRkPkF2ZXJhZ2UgUmVzcG9uc2UgVGltZTwvdGQ+PHRkPiR7cmVwb3J0LnBlcmZvcm1hbmNlTWV0cmljcy5hdmVyYWdlUmVzcG9uc2VUaW1lLnRvRml4ZWQoMCl9bXM8L3RkPjwvdHI+XG4gICAgICAgICAgICAgICAgICAgIDx0cj48dGQ+TWVkaWFuIFJlc3BvbnNlIFRpbWU8L3RkPjx0ZD4ke3JlcG9ydC5wZXJmb3JtYW5jZU1ldHJpY3MubWVkaWFuUmVzcG9uc2VUaW1lLnRvRml4ZWQoMCl9bXM8L3RkPjwvdHI+XG4gICAgICAgICAgICAgICAgICAgIDx0cj48dGQ+OTV0aCBQZXJjZW50aWxlPC90ZD48dGQ+JHtyZXBvcnQucGVyZm9ybWFuY2VNZXRyaWNzLnA5NVJlc3BvbnNlVGltZS50b0ZpeGVkKDApfW1zPC90ZD48L3RyPlxuICAgICAgICAgICAgICAgICAgICA8dHI+PHRkPjk5dGggUGVyY2VudGlsZTwvdGQ+PHRkPiR7cmVwb3J0LnBlcmZvcm1hbmNlTWV0cmljcy5wOTlSZXNwb25zZVRpbWUudG9GaXhlZCgwKX1tczwvdGQ+PC90cj5cbiAgICAgICAgICAgICAgICAgICAgPHRyPjx0ZD5FcnJvciBSYXRlPC90ZD48dGQ+JHtyZXBvcnQucGVyZm9ybWFuY2VNZXRyaWNzLmVycm9yUmF0ZS50b0ZpeGVkKDEpfSU8L3RkPjwvdHI+XG4gICAgICAgICAgICAgICAgICAgIDx0cj48dGQ+VGhyb3VnaHB1dDwvdGQ+PHRkPiR7cmVwb3J0LnBlcmZvcm1hbmNlTWV0cmljcy50aHJvdWdocHV0LnRvRml4ZWQoMSl9IHJlcS9zZWM8L3RkPjwvdHI+XG4gICAgICAgICAgICAgICAgPC90YWJsZT5cbiAgICAgICAgICAgIDwvZGl2PlxuICAgICAgICA8L2Rpdj5cblxuICAgICAgICAke3JlcG9ydC5oaXN0b3JpY2FsQ29tcGFyaXNvbiA/IGBcbiAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJjYXJkXCI+XG4gICAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cImNhcmQtaGVhZGVyXCI+SGlzdG9yaWNhbCBDb21wYXJpc29uPC9kaXY+XG4gICAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cImNhcmQtYm9keVwiPlxuICAgICAgICAgICAgICAgICAgICAke3JlcG9ydC5oaXN0b3JpY2FsQ29tcGFyaXNvbi5pbXByb3ZlbWVudHMubGVuZ3RoID4gMCA/IGBcbiAgICAgICAgICAgICAgICAgICAgICAgIDxoNCBjbGFzcz1cInN1Y2Nlc3NcIj5JbXByb3ZlbWVudHM8L2g0PlxuICAgICAgICAgICAgICAgICAgICAgICAgPHVsPiR7cmVwb3J0Lmhpc3RvcmljYWxDb21wYXJpc29uLmltcHJvdmVtZW50cy5tYXAoaW1wID0+IGA8bGk+JHtpbXB9PC9saT5gKS5qb2luKCcnKX08L3VsPlxuICAgICAgICAgICAgICAgICAgICBgIDogJyd9XG4gICAgICAgICAgICAgICAgICAgICR7cmVwb3J0Lmhpc3RvcmljYWxDb21wYXJpc29uLnJlZ3Jlc3Npb25zLmxlbmd0aCA+IDAgPyBgXG4gICAgICAgICAgICAgICAgICAgICAgICA8aDQgY2xhc3M9XCJkYW5nZXJcIj5SZWdyZXNzaW9uczwvaDQ+XG4gICAgICAgICAgICAgICAgICAgICAgICA8dWw+JHtyZXBvcnQuaGlzdG9yaWNhbENvbXBhcmlzb24ucmVncmVzc2lvbnMubWFwKHJlZyA9PiBgPGxpPiR7cmVnfTwvbGk+YCkuam9pbignJyl9PC91bD5cbiAgICAgICAgICAgICAgICAgICAgYCA6ICcnfVxuICAgICAgICAgICAgICAgICAgICAke3JlcG9ydC5oaXN0b3JpY2FsQ29tcGFyaXNvbi5uZXdUZXN0cy5sZW5ndGggPiAwID8gYFxuICAgICAgICAgICAgICAgICAgICAgICAgPGg0IGNsYXNzPVwiaW5mb1wiPk5ldyBUZXN0czwvaDQ+XG4gICAgICAgICAgICAgICAgICAgICAgICA8dWw+JHtyZXBvcnQuaGlzdG9yaWNhbENvbXBhcmlzb24ubmV3VGVzdHMubWFwKHRlc3QgPT4gYDxsaT4ke3Rlc3R9PC9saT5gKS5qb2luKCcnKX08L3VsPlxuICAgICAgICAgICAgICAgICAgICBgIDogJyd9XG4gICAgICAgICAgICAgICAgPC9kaXY+XG4gICAgICAgICAgICA8L2Rpdj5cbiAgICAgICAgYCA6ICcnfVxuXG4gICAgICAgIDxkaXYgY2xhc3M9XCJjYXJkXCI+XG4gICAgICAgICAgICA8ZGl2IGNsYXNzPVwiY2FyZC1oZWFkZXJcIj5UZXN0IFJlc3VsdHM8L2Rpdj5cbiAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJjYXJkLWJvZHlcIj5cbiAgICAgICAgICAgICAgICAke3JlcG9ydC5yZXN1bHRzLm1hcChyZXN1bHQgPT4gYFxuICAgICAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzPVwidGVzdC1yZXN1bHQgJHtyZXN1bHQucGFzc2VkID8gJ3Bhc3NlZCcgOiAnZmFpbGVkJ31cIj5cbiAgICAgICAgICAgICAgICAgICAgICAgIDxoND5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICA8c3BhbiBjbGFzcz1cInN0YXR1cy1iYWRnZSBzdGF0dXMtJHtyZXN1bHQucGFzc2VkID8gJ3Bhc3MnIDogJ2ZhaWwnfVwiPlxuICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAke3Jlc3VsdC5wYXNzZWQgPyAnUEFTUycgOiAnRkFJTCd9XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgPC9zcGFuPlxuICAgICAgICAgICAgICAgICAgICAgICAgICAgICR7cmVzdWx0LnRlc3ROYW1lfVxuICAgICAgICAgICAgICAgICAgICAgICAgPC9oND5cbiAgICAgICAgICAgICAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJ0ZXN0LWRldGFpbHNcIj5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICA8cD48c3Ryb25nPkVuZHBvaW50Ojwvc3Ryb25nPiAke3Jlc3VsdC5tZXRob2R9ICR7cmVzdWx0LmVuZHBvaW50fTwvcD5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICA8cD48c3Ryb25nPlN0YXR1czo8L3N0cm9uZz4gJHtyZXN1bHQuYWN0dWFsU3RhdHVzfSAoZXhwZWN0ZWQ6ICR7cmVzdWx0LmV4cGVjdGVkU3RhdHVzfSk8L3A+XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgPHA+PHN0cm9uZz5SZXNwb25zZSBUaW1lOjwvc3Ryb25nPiAke3Jlc3VsdC5yZXNwb25zZVRpbWV9bXM8L3A+XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgJHtyZXN1bHQuZXJyb3IgPyBgPHAgY2xhc3M9XCJkYW5nZXJcIj48c3Ryb25nPkVycm9yOjwvc3Ryb25nPiAke3Jlc3VsdC5lcnJvcn08L3A+YCA6ICcnfVxuICAgICAgICAgICAgICAgICAgICAgICAgICAgICR7cmVzdWx0LnNjaGVtYVZhbGlkYXRpb24gJiYgIXJlc3VsdC5zY2hlbWFWYWxpZGF0aW9uLnBhc3NlZCA/IGBcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgPGRpdiBzdHlsZT1cImJhY2tncm91bmQ6ICNmOGQ3ZGE7IHBhZGRpbmc6IDEwcHg7IGJvcmRlci1yYWRpdXM6IDRweDsgbWFyZ2luLXRvcDogMTBweDtcIj5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIDxzdHJvbmc+U2NoZW1hIFZhbGlkYXRpb24gRXJyb3JzOjwvc3Ryb25nPlxuICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgPHVsIHN0eWxlPVwibWFyZ2luOiA1cHggMCAwIDIwcHg7XCI+XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgJHtyZXN1bHQuc2NoZW1hVmFsaWRhdGlvbi5lcnJvcnM/Lm1hcChlcnJvciA9PiBgPGxpPiR7ZXJyb3J9PC9saT5gKS5qb2luKCcnKSB8fCAnJ31cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIDwvdWw+XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIDwvZGl2PlxuICAgICAgICAgICAgICAgICAgICAgICAgICAgIGAgOiAnJ31cbiAgICAgICAgICAgICAgICAgICAgICAgIDwvZGl2PlxuICAgICAgICAgICAgICAgICAgICA8L2Rpdj5cbiAgICAgICAgICAgICAgICBgKS5qb2luKCcnKX1cbiAgICAgICAgICAgIDwvZGl2PlxuICAgICAgICA8L2Rpdj5cbiAgICA8L2Rpdj5cbjwvYm9keT5cbjwvaHRtbD5gO1xuICB9XG5cbiAgLyoqXG4gICAqIEdlbmVyYXRlIENTViBjb250ZW50XG4gICAqL1xuICBwcml2YXRlIGdlbmVyYXRlQ3N2Q29udGVudChyZXBvcnQ6IERldGFpbGVkUmVwb3J0KTogc3RyaW5nIHtcbiAgICBjb25zdCBoZWFkZXJzID0gW1xuICAgICAgJ1Rlc3QgTmFtZScsXG4gICAgICAnRW5kcG9pbnQnLFxuICAgICAgJ01ldGhvZCcsXG4gICAgICAnU3RhdHVzJyxcbiAgICAgICdFeHBlY3RlZCBTdGF0dXMnLFxuICAgICAgJ0FjdHVhbCBTdGF0dXMnLFxuICAgICAgJ1Jlc3BvbnNlIFRpbWUgKG1zKScsXG4gICAgICAnRXJyb3InLFxuICAgICAgJ1NjaGVtYSBWYWxpZCdcbiAgICBdO1xuXG4gICAgY29uc3Qgcm93cyA9IHJlcG9ydC5yZXN1bHRzLm1hcChyZXN1bHQgPT4gW1xuICAgICAgcmVzdWx0LnRlc3ROYW1lLFxuICAgICAgcmVzdWx0LmVuZHBvaW50LFxuICAgICAgcmVzdWx0Lm1ldGhvZCxcbiAgICAgIHJlc3VsdC5wYXNzZWQgPyAnUEFTUycgOiAnRkFJTCcsXG4gICAgICByZXN1bHQuZXhwZWN0ZWRTdGF0dXMudG9TdHJpbmcoKSxcbiAgICAgIHJlc3VsdC5hY3R1YWxTdGF0dXMudG9TdHJpbmcoKSxcbiAgICAgIHJlc3VsdC5yZXNwb25zZVRpbWUudG9TdHJpbmcoKSxcbiAgICAgIHJlc3VsdC5lcnJvciB8fCAnJyxcbiAgICAgIHJlc3VsdC5zY2hlbWFWYWxpZGF0aW9uID8gKHJlc3VsdC5zY2hlbWFWYWxpZGF0aW9uLnBhc3NlZCA/ICdZRVMnIDogJ05PJykgOiAnTi9BJ1xuICAgIF0pO1xuXG4gICAgcmV0dXJuIFtoZWFkZXJzLCAuLi5yb3dzXS5tYXAocm93ID0+IFxuICAgICAgcm93Lm1hcChjZWxsID0+IGBcIiR7Y2VsbC5yZXBsYWNlKC9cIi9nLCAnXCJcIicpfVwiYCkuam9pbignLCcpXG4gICAgKS5qb2luKCdcXG4nKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZW5lcmF0ZSBKVW5pdCBYTUwgY29udGVudFxuICAgKi9cbiAgcHJpdmF0ZSBnZW5lcmF0ZUp1bml0Q29udGVudChyZXBvcnQ6IERldGFpbGVkUmVwb3J0KTogc3RyaW5nIHtcbiAgICBjb25zdCB0ZXN0U3VpdGVzID0gdGhpcy5ncm91cFJlc3VsdHNCeUVuZHBvaW50KHJlcG9ydC5yZXN1bHRzKTtcbiAgICBcbiAgICBsZXQgeG1sID0gJzw/eG1sIHZlcnNpb249XCIxLjBcIiBlbmNvZGluZz1cIlVURi04XCI/Plxcbic7XG4gICAgeG1sICs9IGA8dGVzdHN1aXRlcyBuYW1lPVwiQVBJIFZhbGlkYXRpb25cIiB0ZXN0cz1cIiR7cmVwb3J0LnRvdGFsVGVzdHN9XCIgZmFpbHVyZXM9XCIke3JlcG9ydC5mYWlsZWR9XCIgdGltZT1cIiR7KHJlcG9ydC5kdXJhdGlvbiAvIDEwMDApLnRvRml4ZWQoMyl9XCI+XFxuYDtcblxuICAgIGZvciAoY29uc3QgW2VuZHBvaW50LCByZXN1bHRzXSBvZiBPYmplY3QuZW50cmllcyh0ZXN0U3VpdGVzKSkge1xuICAgICAgY29uc3Qgc3VpdGVGYWlsZWQgPSByZXN1bHRzLmZpbHRlcihyID0+ICFyLnBhc3NlZCkubGVuZ3RoO1xuICAgICAgY29uc3Qgc3VpdGVUaW1lID0gcmVzdWx0cy5yZWR1Y2UoKHN1bSwgcikgPT4gc3VtICsgci5yZXNwb25zZVRpbWUsIDApIC8gMTAwMDtcblxuICAgICAgeG1sICs9IGAgIDx0ZXN0c3VpdGUgbmFtZT1cIiR7ZW5kcG9pbnR9XCIgdGVzdHM9XCIke3Jlc3VsdHMubGVuZ3RofVwiIGZhaWx1cmVzPVwiJHtzdWl0ZUZhaWxlZH1cIiB0aW1lPVwiJHtzdWl0ZVRpbWUudG9GaXhlZCgzKX1cIj5cXG5gO1xuXG4gICAgICBmb3IgKGNvbnN0IHJlc3VsdCBvZiByZXN1bHRzKSB7XG4gICAgICAgIHhtbCArPSBgICAgIDx0ZXN0Y2FzZSBuYW1lPVwiJHtyZXN1bHQudGVzdE5hbWV9XCIgY2xhc3NuYW1lPVwiJHtyZXN1bHQubWV0aG9kfSAke3Jlc3VsdC5lbmRwb2ludH1cIiB0aW1lPVwiJHsocmVzdWx0LnJlc3BvbnNlVGltZSAvIDEwMDApLnRvRml4ZWQoMyl9XCI+XFxuYDtcbiAgICAgICAgXG4gICAgICAgIGlmICghcmVzdWx0LnBhc3NlZCkge1xuICAgICAgICAgIHhtbCArPSBgICAgICAgPGZhaWx1cmUgbWVzc2FnZT1cIiR7cmVzdWx0LmVycm9yIHx8ICdUZXN0IGZhaWxlZCd9XCIgdHlwZT1cIkFzc2VydGlvbkVycm9yXCI+XFxuYDtcbiAgICAgICAgICB4bWwgKz0gYCAgICAgICAgRXhwZWN0ZWQgc3RhdHVzOiAke3Jlc3VsdC5leHBlY3RlZFN0YXR1c30sIEFjdHVhbCBzdGF0dXM6ICR7cmVzdWx0LmFjdHVhbFN0YXR1c31cXG5gO1xuICAgICAgICAgIGlmIChyZXN1bHQuZXJyb3IpIHtcbiAgICAgICAgICAgIHhtbCArPSBgICAgICAgICBFcnJvcjogJHtyZXN1bHQuZXJyb3J9XFxuYDtcbiAgICAgICAgICB9XG4gICAgICAgICAgaWYgKHJlc3VsdC5zY2hlbWFWYWxpZGF0aW9uICYmICFyZXN1bHQuc2NoZW1hVmFsaWRhdGlvbi5wYXNzZWQpIHtcbiAgICAgICAgICAgIHhtbCArPSBgICAgICAgICBTY2hlbWEgdmFsaWRhdGlvbiBlcnJvcnM6ICR7cmVzdWx0LnNjaGVtYVZhbGlkYXRpb24uZXJyb3JzPy5qb2luKCcsICcpfVxcbmA7XG4gICAgICAgICAgfVxuICAgICAgICAgIHhtbCArPSBgICAgICAgPC9mYWlsdXJlPlxcbmA7XG4gICAgICAgIH1cbiAgICAgICAgXG4gICAgICAgIHhtbCArPSBgICAgIDwvdGVzdGNhc2U+XFxuYDtcbiAgICAgIH1cblxuICAgICAgeG1sICs9IGAgIDwvdGVzdHN1aXRlPlxcbmA7XG4gICAgfVxuXG4gICAgeG1sICs9IGA8L3Rlc3RzdWl0ZXM+XFxuYDtcbiAgICByZXR1cm4geG1sO1xuICB9XG5cbiAgLyoqXG4gICAqIEdyb3VwIHJlc3VsdHMgYnkgZW5kcG9pbnRcbiAgICovXG4gIHByaXZhdGUgZ3JvdXBSZXN1bHRzQnlFbmRwb2ludChyZXN1bHRzOiBWYWxpZGF0aW9uUmVzdWx0W10pOiBSZWNvcmQ8c3RyaW5nLCBWYWxpZGF0aW9uUmVzdWx0W10+IHtcbiAgICBjb25zdCBncm91cGVkOiBSZWNvcmQ8c3RyaW5nLCBWYWxpZGF0aW9uUmVzdWx0W10+ID0ge307XG4gICAgXG4gICAgZm9yIChjb25zdCByZXN1bHQgb2YgcmVzdWx0cykge1xuICAgICAgY29uc3Qga2V5ID0gYCR7cmVzdWx0Lm1ldGhvZH0gJHtyZXN1bHQuZW5kcG9pbnR9YDtcbiAgICAgIGlmICghZ3JvdXBlZFtrZXldKSB7XG4gICAgICAgIGdyb3VwZWRba2V5XSA9IFtdO1xuICAgICAgfVxuICAgICAgZ3JvdXBlZFtrZXldLnB1c2gocmVzdWx0KTtcbiAgICB9XG5cbiAgICByZXR1cm4gZ3JvdXBlZDtcbiAgfVxuXG4gIC8qKlxuICAgKiBMb2FkIHJlcG9ydCBoaXN0b3J5IGZyb20gZmlsZVxuICAgKi9cbiAgcHJpdmF0ZSBsb2FkUmVwb3J0SGlzdG9yeSgpOiB2b2lkIHtcbiAgICBjb25zdCBoaXN0b3J5RmlsZSA9IHBhdGguam9pbih0aGlzLmNvbmZpZy5vdXRwdXREaXIsICdyZXBvcnQtaGlzdG9yeS5qc29uJyk7XG4gICAgXG4gICAgaWYgKGZzLmV4aXN0c1N5bmMoaGlzdG9yeUZpbGUpKSB7XG4gICAgICB0cnkge1xuICAgICAgICBjb25zdCBjb250ZW50ID0gZnMucmVhZEZpbGVTeW5jKGhpc3RvcnlGaWxlLCAndXRmOCcpO1xuICAgICAgICB0aGlzLnJlcG9ydEhpc3RvcnkgPSBKU09OLnBhcnNlKGNvbnRlbnQpO1xuICAgICAgICBsb2dnZXIuZGVidWcoJ0xvYWRlZCByZXBvcnQgaGlzdG9yeScsIHsgcmVwb3J0Q291bnQ6IHRoaXMucmVwb3J0SGlzdG9yeS5sZW5ndGggfSk7XG4gICAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgICBsb2dnZXIud2FybignRmFpbGVkIHRvIGxvYWQgcmVwb3J0IGhpc3RvcnknLCB7fSwgZXJyb3IpO1xuICAgICAgICB0aGlzLnJlcG9ydEhpc3RvcnkgPSBbXTtcbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogU2F2ZSByZXBvcnQgaGlzdG9yeSB0byBmaWxlXG4gICAqL1xuICBwcml2YXRlIHNhdmVSZXBvcnRIaXN0b3J5KCk6IHZvaWQge1xuICAgIGNvbnN0IGhpc3RvcnlGaWxlID0gcGF0aC5qb2luKHRoaXMuY29uZmlnLm91dHB1dERpciwgJ3JlcG9ydC1oaXN0b3J5Lmpzb24nKTtcbiAgICBcbiAgICB0cnkge1xuICAgICAgLy8gS2VlcCBvbmx5IGxhc3QgNTAgcmVwb3J0cyB0byBwcmV2ZW50IGZpbGUgZnJvbSBncm93aW5nIHRvbyBsYXJnZVxuICAgICAgY29uc3QgcmVjZW50SGlzdG9yeSA9IHRoaXMucmVwb3J0SGlzdG9yeS5zbGljZSgtNTApO1xuICAgICAgZnMud3JpdGVGaWxlU3luYyhoaXN0b3J5RmlsZSwgSlNPTi5zdHJpbmdpZnkocmVjZW50SGlzdG9yeSwgbnVsbCwgMikpO1xuICAgICAgbG9nZ2VyLmRlYnVnKCdTYXZlZCByZXBvcnQgaGlzdG9yeScsIHsgcmVwb3J0Q291bnQ6IHJlY2VudEhpc3RvcnkubGVuZ3RoIH0pO1xuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBsb2dnZXIud2FybignRmFpbGVkIHRvIHNhdmUgcmVwb3J0IGhpc3RvcnknLCB7fSwgZXJyb3IpO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBHZXQgcmVwb3J0IHN0YXRpc3RpY3NcbiAgICovXG4gIGdldFJlcG9ydFN0YXRpc3RpY3MoKToge1xuICAgIHRvdGFsUmVwb3J0czogbnVtYmVyO1xuICAgIGF2ZXJhZ2VTdWNjZXNzUmF0ZTogbnVtYmVyO1xuICAgIGF2ZXJhZ2VSZXNwb25zZVRpbWU6IG51bWJlcjtcbiAgICB0cmVuZEFuYWx5c2lzOiB7XG4gICAgICBzdWNjZXNzUmF0ZVRyZW5kOiAnaW1wcm92aW5nJyB8ICdkZWdyYWRpbmcnIHwgJ3N0YWJsZSc7XG4gICAgICByZXNwb25zZVRpbWVUcmVuZDogJ2ltcHJvdmluZycgfCAnZGVncmFkaW5nJyB8ICdzdGFibGUnO1xuICAgIH07XG4gIH0ge1xuICAgIGlmICh0aGlzLnJlcG9ydEhpc3RvcnkubGVuZ3RoID09PSAwKSB7XG4gICAgICByZXR1cm4ge1xuICAgICAgICB0b3RhbFJlcG9ydHM6IDAsXG4gICAgICAgIGF2ZXJhZ2VTdWNjZXNzUmF0ZTogMCxcbiAgICAgICAgYXZlcmFnZVJlc3BvbnNlVGltZTogMCxcbiAgICAgICAgdHJlbmRBbmFseXNpczoge1xuICAgICAgICAgIHN1Y2Nlc3NSYXRlVHJlbmQ6ICdzdGFibGUnLFxuICAgICAgICAgIHJlc3BvbnNlVGltZVRyZW5kOiAnc3RhYmxlJ1xuICAgICAgICB9XG4gICAgICB9O1xuICAgIH1cblxuICAgIGNvbnN0IHN1Y2Nlc3NSYXRlcyA9IHRoaXMucmVwb3J0SGlzdG9yeS5tYXAociA9PiAoci5wYXNzZWQgLyByLnRvdGFsVGVzdHMpICogMTAwKTtcbiAgICBjb25zdCByZXNwb25zZVRpbWVzID0gdGhpcy5yZXBvcnRIaXN0b3J5Lm1hcChyID0+IHIuc3VtbWFyeS5hdmVyYWdlUmVzcG9uc2VUaW1lKTtcblxuICAgIHJldHVybiB7XG4gICAgICB0b3RhbFJlcG9ydHM6IHRoaXMucmVwb3J0SGlzdG9yeS5sZW5ndGgsXG4gICAgICBhdmVyYWdlU3VjY2Vzc1JhdGU6IHN1Y2Nlc3NSYXRlcy5yZWR1Y2UoKHN1bSwgcmF0ZSkgPT4gc3VtICsgcmF0ZSwgMCkgLyBzdWNjZXNzUmF0ZXMubGVuZ3RoLFxuICAgICAgYXZlcmFnZVJlc3BvbnNlVGltZTogcmVzcG9uc2VUaW1lcy5yZWR1Y2UoKHN1bSwgdGltZSkgPT4gc3VtICsgdGltZSwgMCkgLyByZXNwb25zZVRpbWVzLmxlbmd0aCxcbiAgICAgIHRyZW5kQW5hbHlzaXM6IHtcbiAgICAgICAgc3VjY2Vzc1JhdGVUcmVuZDogdGhpcy5jYWxjdWxhdGVUcmVuZChzdWNjZXNzUmF0ZXMuc2xpY2UoLTUpKSxcbiAgICAgICAgcmVzcG9uc2VUaW1lVHJlbmQ6IHRoaXMuY2FsY3VsYXRlVHJlbmQocmVzcG9uc2VUaW1lcy5zbGljZSgtNSksIHRydWUpXG4gICAgICB9XG4gICAgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDbGVhbiB1cCBvbGQgcmVwb3J0c1xuICAgKi9cbiAgY2xlYW51cE9sZFJlcG9ydHMobWF4QWdlOiBudW1iZXIgPSAzMCk6IG51bWJlciB7XG4gICAgY29uc3QgY3V0b2ZmRGF0ZSA9IG5ldyBEYXRlKCk7XG4gICAgY3V0b2ZmRGF0ZS5zZXREYXRlKGN1dG9mZkRhdGUuZ2V0RGF0ZSgpIC0gbWF4QWdlKTtcblxuICAgIGxldCBkZWxldGVkQ291bnQgPSAwO1xuXG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IGZpbGVzID0gZnMucmVhZGRpclN5bmModGhpcy5jb25maWcub3V0cHV0RGlyKTtcbiAgICAgIFxuICAgICAgZm9yIChjb25zdCBmaWxlIG9mIGZpbGVzKSB7XG4gICAgICAgIGlmIChmaWxlLnN0YXJ0c1dpdGgoJ3ZhbGlkYXRpb24tcmVwb3J0LScpKSB7XG4gICAgICAgICAgY29uc3QgZmlsZVBhdGggPSBwYXRoLmpvaW4odGhpcy5jb25maWcub3V0cHV0RGlyLCBmaWxlKTtcbiAgICAgICAgICBjb25zdCBzdGF0cyA9IGZzLnN0YXRTeW5jKGZpbGVQYXRoKTtcbiAgICAgICAgICBcbiAgICAgICAgICBpZiAoc3RhdHMubXRpbWUgPCBjdXRvZmZEYXRlKSB7XG4gICAgICAgICAgICBmcy51bmxpbmtTeW5jKGZpbGVQYXRoKTtcbiAgICAgICAgICAgIGRlbGV0ZWRDb3VudCsrO1xuICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgfVxuXG4gICAgICBsb2dnZXIuaW5mbygnQ2xlYW5lZCB1cCBvbGQgcmVwb3J0cycsIHsgZGVsZXRlZENvdW50LCBtYXhBZ2UgfSk7XG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIGxvZ2dlci53YXJuKCdGYWlsZWQgdG8gY2xlYW51cCBvbGQgcmVwb3J0cycsIHt9LCBlcnJvcik7XG4gICAgfVxuXG4gICAgcmV0dXJuIGRlbGV0ZWRDb3VudDtcbiAgfVxufSJdfQ==