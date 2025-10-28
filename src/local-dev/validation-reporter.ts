import * as fs from 'fs';
import * as path from 'path';
import { createLogger } from '../shared/logger';
import { ValidationReport, ValidationResult } from './api-validator';

const logger = createLogger('validation-reporter');

export interface ReportConfig {
  outputDir: string;
  formats: ('json' | 'html' | 'csv' | 'junit')[];
  includeDetails: boolean;
  includePerformanceMetrics: boolean;
  includeHistoricalComparison: boolean;
}

export interface PerformanceMetrics {
  totalRequests: number;
  averageResponseTime: number;
  medianResponseTime: number;
  p95ResponseTime: number;
  p99ResponseTime: number;
  slowestEndpoints: Array<{ endpoint: string; responseTime: number }>;
  fastestEndpoints: Array<{ endpoint: string; responseTime: number }>;
  errorRate: number;
  throughput: number; // requests per second
}

export interface HistoricalComparison {
  previousReport?: ValidationReport;
  improvements: string[];
  regressions: string[];
  newTests: string[];
  removedTests: string[];
  performanceChanges: {
    averageResponseTimeChange: number;
    errorRateChange: number;
    successRateChange: number;
  };
}

export interface DetailedReport extends ValidationReport {
  performanceMetrics: PerformanceMetrics;
  historicalComparison?: HistoricalComparison;
  recommendations: string[];
  trends: {
    responseTimesTrend: 'improving' | 'degrading' | 'stable';
    errorRateTrend: 'improving' | 'degrading' | 'stable';
    coverageTrend: 'improving' | 'degrading' | 'stable';
  };
}

export class ValidationReporter {
  private config: ReportConfig;
  private reportHistory: ValidationReport[] = [];

  constructor(config: Partial<ReportConfig> = {}) {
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
  async generateDetailedReport(report: ValidationReport): Promise<DetailedReport> {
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

    const detailedReport: DetailedReport = {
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
  async generateReports(report: ValidationReport): Promise<string[]> {
    const detailedReport = await this.generateDetailedReport(report);
    const generatedFiles: string[] = [];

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
  private async generateReport(report: DetailedReport, format: string): Promise<string> {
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
  private async generateJsonReport(report: DetailedReport, filename: string): Promise<void> {
    const jsonContent = JSON.stringify(report, null, 2);
    fs.writeFileSync(filename, jsonContent);
    logger.debug('Generated JSON report', { filename });
  }

  /**
   * Generate HTML report
   */
  private async generateHtmlReport(report: DetailedReport, filename: string): Promise<void> {
    const htmlContent = this.generateHtmlContent(report);
    fs.writeFileSync(filename, htmlContent);
    logger.debug('Generated HTML report', { filename });
  }

  /**
   * Generate CSV report
   */
  private async generateCsvReport(report: DetailedReport, filename: string): Promise<void> {
    const csvContent = this.generateCsvContent(report);
    fs.writeFileSync(filename, csvContent);
    logger.debug('Generated CSV report', { filename });
  }

  /**
   * Generate JUnit XML report
   */
  private async generateJunitReport(report: DetailedReport, filename: string): Promise<void> {
    const junitContent = this.generateJunitContent(report);
    fs.writeFileSync(filename, junitContent);
    logger.debug('Generated JUnit report', { filename });
  }

  /**
   * Calculate performance metrics
   */
  private calculatePerformanceMetrics(report: ValidationReport): PerformanceMetrics {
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
  private generateHistoricalComparison(report: ValidationReport): HistoricalComparison | undefined {
    if (this.reportHistory.length === 0) {
      return undefined;
    }

    const previousReport = this.reportHistory[this.reportHistory.length - 1];
    const currentTests = new Set(report.results.map(r => r.testName));
    const previousTests = new Set(previousReport.results.map(r => r.testName));

    const improvements: string[] = [];
    const regressions: string[] = [];

    // Compare test results
    for (const result of report.results) {
      const previousResult = previousReport.results.find(r => r.testName === result.testName);
      if (previousResult) {
        if (!previousResult.passed && result.passed) {
          improvements.push(`${result.testName} now passes`);
        } else if (previousResult.passed && !result.passed) {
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
  private generateRecommendations(report: ValidationReport, metrics: PerformanceMetrics): string[] {
    const recommendations: string[] = [];

    // Error rate recommendations
    if (metrics.errorRate > 10) {
      recommendations.push('High error rate detected. Review failing tests and fix underlying issues.');
    } else if (metrics.errorRate > 5) {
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
  private analyzeTrends(report: ValidationReport): DetailedReport['trends'] {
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
  private calculateTrend(values: number[], lowerIsBetter = false): 'improving' | 'degrading' | 'stable' {
    if (values.length < 2) return 'stable';

    const first = values[0];
    const last = values[values.length - 1];
    const change = ((last - first) / first) * 100;

    const threshold = 5; // 5% change threshold

    if (Math.abs(change) < threshold) {
      return 'stable';
    }

    if (lowerIsBetter) {
      return change < 0 ? 'improving' : 'degrading';
    } else {
      return change > 0 ? 'improving' : 'degrading';
    }
  }

  /**
   * Generate HTML content
   */
  private generateHtmlContent(report: DetailedReport): string {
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
                ${report.results.map(result => `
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
                                        ${result.schemaValidation.errors?.map(error => `<li>${error}</li>`).join('') || ''}
                                    </ul>
                                </div>
                            ` : ''}
                        </div>
                    </div>
                `).join('')}
            </div>
        </div>
    </div>
</body>
</html>`;
  }

  /**
   * Generate CSV content
   */
  private generateCsvContent(report: DetailedReport): string {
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

    return [headers, ...rows].map(row => 
      row.map(cell => `"${cell.replace(/"/g, '""')}"`).join(',')
    ).join('\n');
  }

  /**
   * Generate JUnit XML content
   */
  private generateJunitContent(report: DetailedReport): string {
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
            xml += `        Schema validation errors: ${result.schemaValidation.errors?.join(', ')}\n`;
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
  private groupResultsByEndpoint(results: ValidationResult[]): Record<string, ValidationResult[]> {
    const grouped: Record<string, ValidationResult[]> = {};
    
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
  private loadReportHistory(): void {
    const historyFile = path.join(this.config.outputDir, 'report-history.json');
    
    if (fs.existsSync(historyFile)) {
      try {
        const content = fs.readFileSync(historyFile, 'utf8');
        this.reportHistory = JSON.parse(content);
        logger.debug('Loaded report history', { reportCount: this.reportHistory.length });
      } catch (error) {
        logger.warn('Failed to load report history', {}, error);
        this.reportHistory = [];
      }
    }
  }

  /**
   * Save report history to file
   */
  private saveReportHistory(): void {
    const historyFile = path.join(this.config.outputDir, 'report-history.json');
    
    try {
      // Keep only last 50 reports to prevent file from growing too large
      const recentHistory = this.reportHistory.slice(-50);
      fs.writeFileSync(historyFile, JSON.stringify(recentHistory, null, 2));
      logger.debug('Saved report history', { reportCount: recentHistory.length });
    } catch (error) {
      logger.warn('Failed to save report history', {}, error);
    }
  }

  /**
   * Get report statistics
   */
  getReportStatistics(): {
    totalReports: number;
    averageSuccessRate: number;
    averageResponseTime: number;
    trendAnalysis: {
      successRateTrend: 'improving' | 'degrading' | 'stable';
      responseTimeTrend: 'improving' | 'degrading' | 'stable';
    };
  } {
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
  cleanupOldReports(maxAge: number = 30): number {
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
    } catch (error) {
      logger.warn('Failed to cleanup old reports', {}, error);
    }

    return deletedCount;
  }
}