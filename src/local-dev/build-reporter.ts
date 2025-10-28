import { promises as fs } from 'fs';
import path from 'path';
import { BuildResult } from './build-manager';
import { ValidationResult } from './build-validator';

export interface BuildReport {
  id: string;
  timestamp: Date;
  summary: BuildSummary;
  results: BuildResult[];
  validations: ValidationResult[];
  performance: PerformanceMetrics;
  recommendations: string[];
}

export interface BuildSummary {
  totalFunctions: number;
  successful: number;
  failed: number;
  warnings: number;
  totalTime: number;
  averageTime: number;
  successRate: number;
}

export interface PerformanceMetrics {
  fastestBuild: { functionName: string; time: number } | null;
  slowestBuild: { functionName: string; time: number } | null;
  averageBuildTime: number;
  totalBuildTime: number;
  buildsPerMinute: number;
}

export interface ReportConfig {
  outputDir: string;
  enableHtmlReports: boolean;
  enableJsonReports: boolean;
  enableConsoleReports: boolean;
  retainReports: number; // Number of reports to keep
}

export class BuildReporter {
  private config: ReportConfig;
  private reportHistory: BuildReport[] = [];

  constructor(config: ReportConfig) {
    this.config = config;
  }

  async generateReport(
    results: BuildResult[], 
    validations: ValidationResult[] = []
  ): Promise<BuildReport> {
    const report: BuildReport = {
      id: this.generateReportId(),
      timestamp: new Date(),
      summary: this.generateSummary(results),
      results,
      validations,
      performance: this.generatePerformanceMetrics(results),
      recommendations: this.generateRecommendations(results, validations)
    };

    // Add to history
    this.reportHistory.push(report);
    
    // Trim history if needed
    if (this.reportHistory.length > this.config.retainReports) {
      this.reportHistory = this.reportHistory.slice(-this.config.retainReports);
    }

    // Generate output reports
    await this.outputReports(report);

    return report;
  }

  private generateSummary(results: BuildResult[]): BuildSummary {
    const successful = results.filter(r => r.success).length;
    const failed = results.filter(r => !r.success).length;
    const warnings = results.reduce((sum, r) => sum + r.warnings.length, 0);
    const totalTime = results.reduce((sum, r) => sum + r.buildTime, 0);

    return {
      totalFunctions: results.length,
      successful,
      failed,
      warnings,
      totalTime,
      averageTime: results.length > 0 ? Math.round(totalTime / results.length) : 0,
      successRate: results.length > 0 ? Math.round((successful / results.length) * 100) : 0
    };
  }

  private generatePerformanceMetrics(results: BuildResult[]): PerformanceMetrics {
    if (results.length === 0) {
      return {
        fastestBuild: null,
        slowestBuild: null,
        averageBuildTime: 0,
        totalBuildTime: 0,
        buildsPerMinute: 0
      };
    }

    const sortedByTime = [...results].sort((a, b) => a.buildTime - b.buildTime);
    const totalTime = results.reduce((sum, r) => sum + r.buildTime, 0);
    const averageTime = totalTime / results.length;

    // Calculate builds per minute based on total time
    const buildsPerMinute = totalTime > 0 ? Math.round((results.length * 60000) / totalTime) : 0;

    return {
      fastestBuild: {
        functionName: sortedByTime[0].functionName,
        time: sortedByTime[0].buildTime
      },
      slowestBuild: {
        functionName: sortedByTime[sortedByTime.length - 1].functionName,
        time: sortedByTime[sortedByTime.length - 1].buildTime
      },
      averageBuildTime: Math.round(averageTime),
      totalBuildTime: totalTime,
      buildsPerMinute
    };
  }

  private generateRecommendations(
    results: BuildResult[], 
    validations: ValidationResult[]
  ): string[] {
    const recommendations: string[] = [];

    // Performance recommendations
    const slowBuilds = results.filter(r => r.buildTime > 10000); // > 10 seconds
    if (slowBuilds.length > 0) {
      recommendations.push(
        `Consider optimizing ${slowBuilds.length} slow builds: ${slowBuilds.map(b => b.functionName).join(', ')}`
      );
    }

    // Error pattern recommendations
    const commonErrors = this.findCommonErrors(results);
    if (commonErrors.length > 0) {
      recommendations.push(
        `Common build errors detected: ${commonErrors.join(', ')}. Consider fixing these patterns across functions.`
      );
    }

    // Validation recommendations
    const failedValidations = validations.filter(v => !v.isValid);
    if (failedValidations.length > 0) {
      recommendations.push(
        `${failedValidations.length} functions failed validation. Review error details and fix issues.`
      );
    }

    // Success rate recommendations
    const summary = this.generateSummary(results);
    if (summary.successRate < 80) {
      recommendations.push(
        `Build success rate is ${summary.successRate}%. Consider reviewing build configuration and dependencies.`
      );
    }

    // Warning recommendations
    if (summary.warnings > 0) {
      recommendations.push(
        `${summary.warnings} build warnings detected. Consider addressing warnings to improve code quality.`
      );
    }

    return recommendations;
  }

  private findCommonErrors(results: BuildResult[]): string[] {
    const errorCounts = new Map<string, number>();
    
    for (const result of results) {
      for (const error of result.errors) {
        // Extract error type/pattern
        let errorType = 'Unknown error';
        
        if (error.includes('TS2307')) errorType = 'Module not found';
        else if (error.includes('TS2304')) errorType = 'Type not found';
        else if (error.includes('TS2322')) errorType = 'Type mismatch';
        else if (error.includes('webpack')) errorType = 'Webpack error';
        else if (error.includes('npm')) errorType = 'NPM error';
        
        errorCounts.set(errorType, (errorCounts.get(errorType) || 0) + 1);
      }
    }

    // Return errors that appear in multiple functions
    return Array.from(errorCounts.entries())
      .filter(([_, count]) => count > 1)
      .map(([type, _]) => type);
  }

  private async outputReports(report: BuildReport): Promise<void> {
    // Ensure output directory exists
    await fs.mkdir(this.config.outputDir, { recursive: true });

    // Console report
    if (this.config.enableConsoleReports) {
      this.outputConsoleReport(report);
    }

    // JSON report
    if (this.config.enableJsonReports) {
      await this.outputJsonReport(report);
    }

    // HTML report
    if (this.config.enableHtmlReports) {
      await this.outputHtmlReport(report);
    }
  }

  private outputConsoleReport(report: BuildReport): void {
    console.log('\n📊 Build Report');
    console.log('═'.repeat(50));
    
    const { summary, performance } = report;
    
    // Summary
    console.log(`📈 Summary:`);
    console.log(`   Functions: ${summary.totalFunctions}`);
    console.log(`   Successful: ${summary.successful} (${summary.successRate}%)`);
    console.log(`   Failed: ${summary.failed}`);
    console.log(`   Warnings: ${summary.warnings}`);
    console.log(`   Total time: ${summary.totalTime}ms`);
    console.log(`   Average time: ${summary.averageTime}ms`);

    // Performance
    if (performance.fastestBuild && performance.slowestBuild) {
      console.log(`\n⚡ Performance:`);
      console.log(`   Fastest: ${performance.fastestBuild.functionName} (${performance.fastestBuild.time}ms)`);
      console.log(`   Slowest: ${performance.slowestBuild.functionName} (${performance.slowestBuild.time}ms)`);
      console.log(`   Builds/min: ${performance.buildsPerMinute}`);
    }

    // Failed builds
    const failedBuilds = report.results.filter(r => !r.success);
    if (failedBuilds.length > 0) {
      console.log(`\n❌ Failed Builds:`);
      failedBuilds.forEach(result => {
        console.log(`   ${result.functionName}: ${result.errors[0] || 'Unknown error'}`);
      });
    }

    // Recommendations
    if (report.recommendations.length > 0) {
      console.log(`\n💡 Recommendations:`);
      report.recommendations.forEach(rec => {
        console.log(`   • ${rec}`);
      });
    }

    console.log('═'.repeat(50));
  }

  private async outputJsonReport(report: BuildReport): Promise<void> {
    const filename = `build-report-${report.id}.json`;
    const filepath = path.join(this.config.outputDir, filename);
    
    await fs.writeFile(filepath, JSON.stringify(report, null, 2));
    console.log(`📄 JSON report saved: ${filepath}`);
  }

  private async outputHtmlReport(report: BuildReport): Promise<void> {
    const filename = `build-report-${report.id}.html`;
    const filepath = path.join(this.config.outputDir, filename);
    
    const html = this.generateHtmlReport(report);
    await fs.writeFile(filepath, html);
    console.log(`🌐 HTML report saved: ${filepath}`);
  }

  private generateHtmlReport(report: BuildReport): string {
    const { summary, performance, results, validations } = report;
    
    return `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Build Report - ${report.timestamp.toISOString()}</title>
    <style>
        body { font-family: Arial, sans-serif; margin: 20px; background: #f5f5f5; }
        .container { max-width: 1200px; margin: 0 auto; background: white; padding: 20px; border-radius: 8px; box-shadow: 0 2px 4px rgba(0,0,0,0.1); }
        .header { text-align: center; margin-bottom: 30px; }
        .summary { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 20px; margin-bottom: 30px; }
        .metric { background: #f8f9fa; padding: 15px; border-radius: 6px; text-align: center; }
        .metric-value { font-size: 2em; font-weight: bold; color: #007bff; }
        .metric-label { color: #666; margin-top: 5px; }
        .success { color: #28a745; }
        .error { color: #dc3545; }
        .warning { color: #ffc107; }
        .results-table { width: 100%; border-collapse: collapse; margin: 20px 0; }
        .results-table th, .results-table td { padding: 10px; text-align: left; border-bottom: 1px solid #ddd; }
        .results-table th { background: #f8f9fa; }
        .status-success { color: #28a745; font-weight: bold; }
        .status-error { color: #dc3545; font-weight: bold; }
        .recommendations { background: #e7f3ff; padding: 15px; border-radius: 6px; margin: 20px 0; }
        .recommendations ul { margin: 10px 0; }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>🔨 Build Report</h1>
            <p>Generated: ${report.timestamp.toLocaleString()}</p>
            <p>Report ID: ${report.id}</p>
        </div>

        <div class="summary">
            <div class="metric">
                <div class="metric-value">${summary.totalFunctions}</div>
                <div class="metric-label">Total Functions</div>
            </div>
            <div class="metric">
                <div class="metric-value success">${summary.successful}</div>
                <div class="metric-label">Successful</div>
            </div>
            <div class="metric">
                <div class="metric-value error">${summary.failed}</div>
                <div class="metric-label">Failed</div>
            </div>
            <div class="metric">
                <div class="metric-value warning">${summary.warnings}</div>
                <div class="metric-label">Warnings</div>
            </div>
            <div class="metric">
                <div class="metric-value">${summary.successRate}%</div>
                <div class="metric-label">Success Rate</div>
            </div>
            <div class="metric">
                <div class="metric-value">${summary.totalTime}ms</div>
                <div class="metric-label">Total Time</div>
            </div>
        </div>

        ${performance.fastestBuild ? `
        <h2>⚡ Performance Metrics</h2>
        <div class="summary">
            <div class="metric">
                <div class="metric-value">${performance.averageBuildTime}ms</div>
                <div class="metric-label">Average Build Time</div>
            </div>
            <div class="metric">
                <div class="metric-value">${performance.buildsPerMinute}</div>
                <div class="metric-label">Builds per Minute</div>
            </div>
            <div class="metric">
                <div class="metric-value success">${performance.fastestBuild.time}ms</div>
                <div class="metric-label">Fastest: ${performance.fastestBuild.functionName}</div>
            </div>
            <div class="metric">
                <div class="metric-value error">${performance.slowestBuild?.time}ms</div>
                <div class="metric-label">Slowest: ${performance.slowestBuild?.functionName}</div>
            </div>
        </div>
        ` : ''}

        <h2>📋 Build Results</h2>
        <table class="results-table">
            <thead>
                <tr>
                    <th>Function</th>
                    <th>Status</th>
                    <th>Build Time</th>
                    <th>Warnings</th>
                    <th>Errors</th>
                </tr>
            </thead>
            <tbody>
                ${results.map(result => `
                <tr>
                    <td>${result.functionName}</td>
                    <td class="${result.success ? 'status-success' : 'status-error'}">
                        ${result.success ? '✅ Success' : '❌ Failed'}
                    </td>
                    <td>${result.buildTime}ms</td>
                    <td>${result.warnings.length}</td>
                    <td>${result.errors.length}</td>
                </tr>
                `).join('')}
            </tbody>
        </table>

        ${report.recommendations.length > 0 ? `
        <div class="recommendations">
            <h2>💡 Recommendations</h2>
            <ul>
                ${report.recommendations.map(rec => `<li>${rec}</li>`).join('')}
            </ul>
        </div>
        ` : ''}

        ${validations.length > 0 ? `
        <h2>✅ Validation Results</h2>
        <table class="results-table">
            <thead>
                <tr>
                    <th>Function</th>
                    <th>Valid</th>
                    <th>Score</th>
                    <th>Issues</th>
                </tr>
            </thead>
            <tbody>
                ${validations.map(validation => `
                <tr>
                    <td>${validation.functionName}</td>
                    <td class="${validation.isValid ? 'status-success' : 'status-error'}">
                        ${validation.isValid ? '✅ Valid' : '❌ Invalid'}
                    </td>
                    <td>${validation.score}%</td>
                    <td>${validation.checks.filter(c => !c.passed).length}</td>
                </tr>
                `).join('')}
            </tbody>
        </table>
        ` : ''}
    </div>
</body>
</html>`;
  }

  private generateReportId(): string {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    return `${timestamp}-${Math.random().toString(36).substr(2, 6)}`;
  }

  getReportHistory(): BuildReport[] {
    return [...this.reportHistory];
  }

  async cleanupOldReports(): Promise<void> {
    try {
      const files = await fs.readdir(this.config.outputDir);
      const reportFiles = files.filter(f => f.startsWith('build-report-'));
      
      if (reportFiles.length > this.config.retainReports) {
        // Sort by creation time and remove oldest
        const sortedFiles = reportFiles.sort();
        const filesToDelete = sortedFiles.slice(0, sortedFiles.length - this.config.retainReports);
        
        for (const file of filesToDelete) {
          await fs.unlink(path.join(this.config.outputDir, file));
        }
        
        console.log(`🧹 Cleaned up ${filesToDelete.length} old report files`);
      }
    } catch (error) {
      console.warn('Failed to cleanup old reports:', error);
    }
  }
}