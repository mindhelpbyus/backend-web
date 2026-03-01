"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.BuildReporter = void 0;
const fs_1 = require("fs");
const path_1 = __importDefault(require("path"));
class BuildReporter {
    constructor(config) {
        this.reportHistory = [];
        this.config = config;
    }
    async generateReport(results, validations = []) {
        const report = {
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
    generateSummary(results) {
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
    generatePerformanceMetrics(results) {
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
    generateRecommendations(results, validations) {
        const recommendations = [];
        // Performance recommendations
        const slowBuilds = results.filter(r => r.buildTime > 10000); // > 10 seconds
        if (slowBuilds.length > 0) {
            recommendations.push(`Consider optimizing ${slowBuilds.length} slow builds: ${slowBuilds.map(b => b.functionName).join(', ')}`);
        }
        // Error pattern recommendations
        const commonErrors = this.findCommonErrors(results);
        if (commonErrors.length > 0) {
            recommendations.push(`Common build errors detected: ${commonErrors.join(', ')}. Consider fixing these patterns across functions.`);
        }
        // Validation recommendations
        const failedValidations = validations.filter(v => !v.isValid);
        if (failedValidations.length > 0) {
            recommendations.push(`${failedValidations.length} functions failed validation. Review error details and fix issues.`);
        }
        // Success rate recommendations
        const summary = this.generateSummary(results);
        if (summary.successRate < 80) {
            recommendations.push(`Build success rate is ${summary.successRate}%. Consider reviewing build configuration and dependencies.`);
        }
        // Warning recommendations
        if (summary.warnings > 0) {
            recommendations.push(`${summary.warnings} build warnings detected. Consider addressing warnings to improve code quality.`);
        }
        return recommendations;
    }
    findCommonErrors(results) {
        const errorCounts = new Map();
        for (const result of results) {
            for (const error of result.errors) {
                // Extract error type/pattern
                let errorType = 'Unknown error';
                if (error.includes('TS2307'))
                    errorType = 'Module not found';
                else if (error.includes('TS2304'))
                    errorType = 'Type not found';
                else if (error.includes('TS2322'))
                    errorType = 'Type mismatch';
                else if (error.includes('webpack'))
                    errorType = 'Webpack error';
                else if (error.includes('npm'))
                    errorType = 'NPM error';
                errorCounts.set(errorType, (errorCounts.get(errorType) || 0) + 1);
            }
        }
        // Return errors that appear in multiple functions
        return Array.from(errorCounts.entries())
            .filter(([_, count]) => count > 1)
            .map(([type, _]) => type);
    }
    async outputReports(report) {
        // Ensure output directory exists
        await fs_1.promises.mkdir(this.config.outputDir, { recursive: true });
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
    outputConsoleReport(report) {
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
    async outputJsonReport(report) {
        const filename = `build-report-${report.id}.json`;
        const filepath = path_1.default.join(this.config.outputDir, filename);
        await fs_1.promises.writeFile(filepath, JSON.stringify(report, null, 2));
        console.log(`📄 JSON report saved: ${filepath}`);
    }
    async outputHtmlReport(report) {
        const filename = `build-report-${report.id}.html`;
        const filepath = path_1.default.join(this.config.outputDir, filename);
        const html = this.generateHtmlReport(report);
        await fs_1.promises.writeFile(filepath, html);
        console.log(`🌐 HTML report saved: ${filepath}`);
    }
    generateHtmlReport(report) {
        var _a, _b;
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
                <div class="metric-value error">${(_a = performance.slowestBuild) === null || _a === void 0 ? void 0 : _a.time}ms</div>
                <div class="metric-label">Slowest: ${(_b = performance.slowestBuild) === null || _b === void 0 ? void 0 : _b.functionName}</div>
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
    generateReportId() {
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        return `${timestamp}-${Math.random().toString(36).substr(2, 6)}`;
    }
    getReportHistory() {
        return [...this.reportHistory];
    }
    async cleanupOldReports() {
        try {
            const files = await fs_1.promises.readdir(this.config.outputDir);
            const reportFiles = files.filter(f => f.startsWith('build-report-'));
            if (reportFiles.length > this.config.retainReports) {
                // Sort by creation time and remove oldest
                const sortedFiles = reportFiles.sort();
                const filesToDelete = sortedFiles.slice(0, sortedFiles.length - this.config.retainReports);
                for (const file of filesToDelete) {
                    await fs_1.promises.unlink(path_1.default.join(this.config.outputDir, file));
                }
                console.log(`🧹 Cleaned up ${filesToDelete.length} old report files`);
            }
        }
        catch (error) {
            console.warn('Failed to cleanup old reports:', error);
        }
    }
}
exports.BuildReporter = BuildReporter;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiYnVpbGQtcmVwb3J0ZXIuanMiLCJzb3VyY2VSb290IjoiIiwic291cmNlcyI6WyJidWlsZC1yZXBvcnRlci50cyJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiOzs7Ozs7QUFBQSwyQkFBb0M7QUFDcEMsZ0RBQXdCO0FBd0N4QixNQUFhLGFBQWE7SUFJeEIsWUFBWSxNQUFvQjtRQUZ4QixrQkFBYSxHQUFrQixFQUFFLENBQUM7UUFHeEMsSUFBSSxDQUFDLE1BQU0sR0FBRyxNQUFNLENBQUM7SUFDdkIsQ0FBQztJQUVELEtBQUssQ0FBQyxjQUFjLENBQ2xCLE9BQXNCLEVBQ3RCLGNBQWtDLEVBQUU7UUFFcEMsTUFBTSxNQUFNLEdBQWdCO1lBQzFCLEVBQUUsRUFBRSxJQUFJLENBQUMsZ0JBQWdCLEVBQUU7WUFDM0IsU0FBUyxFQUFFLElBQUksSUFBSSxFQUFFO1lBQ3JCLE9BQU8sRUFBRSxJQUFJLENBQUMsZUFBZSxDQUFDLE9BQU8sQ0FBQztZQUN0QyxPQUFPO1lBQ1AsV0FBVztZQUNYLFdBQVcsRUFBRSxJQUFJLENBQUMsMEJBQTBCLENBQUMsT0FBTyxDQUFDO1lBQ3JELGVBQWUsRUFBRSxJQUFJLENBQUMsdUJBQXVCLENBQUMsT0FBTyxFQUFFLFdBQVcsQ0FBQztTQUNwRSxDQUFDO1FBRUYsaUJBQWlCO1FBQ2pCLElBQUksQ0FBQyxhQUFhLENBQUMsSUFBSSxDQUFDLE1BQU0sQ0FBQyxDQUFDO1FBRWhDLHlCQUF5QjtRQUN6QixJQUFJLElBQUksQ0FBQyxhQUFhLENBQUMsTUFBTSxHQUFHLElBQUksQ0FBQyxNQUFNLENBQUMsYUFBYSxFQUFFLENBQUM7WUFDMUQsSUFBSSxDQUFDLGFBQWEsR0FBRyxJQUFJLENBQUMsYUFBYSxDQUFDLEtBQUssQ0FBQyxDQUFDLElBQUksQ0FBQyxNQUFNLENBQUMsYUFBYSxDQUFDLENBQUM7UUFDNUUsQ0FBQztRQUVELDBCQUEwQjtRQUMxQixNQUFNLElBQUksQ0FBQyxhQUFhLENBQUMsTUFBTSxDQUFDLENBQUM7UUFFakMsT0FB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QU0sQ0FBQyxDQUFDLENBQUMsRUFBRSxDQUFDLENBQUMsQ0FBQyxVQUFVLENBQUMsZUFBZSxDQUFDLENBQUMsQ0FBQztZQUVyRSxJQUFJLFdBQVcsQ0FBQyxNQUFNLEdBQUcsSUFBSSxDQUFDLE1BQU0sQ0FBQyxhQUFhLEVBQUUsQ0FBQztnQkFDbkQsMENBQTBDO2dCQUMxQyxNQUFNLFdBQVcsR0FBRyxXQUFXLENBQUMsSUFBSSxFQUFFLENBQUM7Z0JBQ3ZDLE1BQU0sYUFBYSxHQUFHLFdBQVcsQ0FBQyxLQUFLLENBQUMsQ0FBQyxFQUFFLFdBQVcsQ0FBQyxNQUFNLEdBQUcsSUFBSSxDQUFDLE1BQU0sQ0FBQyxhQUFhLENBQUMsQ0FBQztnQkFFM0YsS0FBSyxNQUFNLElBQUksSUFBSSxhQUFhLEVBQUUsQ0FBQztvQkFDakMsTUFBTSxhQUFFLENBQUMsTUFBTSxDQUFDLGNBQUksQ0FBQyxJQUFJLENBQUMsSUFBSSxDQUFDLE1BQU0sQ0FBQyxTQUFTLEVBQUUsSUFBSSxDQUFDLENBQUMsQ0FBQztnQkFDMUQsQ0FBQztnQkFFRCxPQUFPLENBQUMsR0FBRyxDQUFDLGlCQUFpQixhQUFhLENBQUMsTUFBTSxtQkFBbUIsQ0FBQyxDQUFDO1lBQ3hFLENBQUM7UUFDSCxDQUFDO1FBQUMsT0FBTyxLQUFLLEVBQUUsQ0FBQztZQUNmLE9BQU8sQ0FBQyxJQUFJLENBQUMsZ0NBQWdDLEVBQUUsS0FBSyxDQUFDLENBQUM7UUFDeEQsQ0FBQztJQUNILENBQUM7Q0FDRjtBQW5hRCxzQ0FtYUMiLCJzb3VyY2VzQ29udGVudCI6WyJpbXBvcnQgeyBwcm9taXNlcyBhcyBmcyB9IGZyb20gJ2ZzJztcbmltcG9ydCBwYXRoIGZyb20gJ3BhdGgnO1xuaW1wb3J0IHsgQnVpbGRSZXN1bHQgfSBmcm9tICcuL2J1aWxkLW1hbmFnZXInO1xuaW1wb3J0IHsgVmFsaWRhdGlvblJlc3VsdCB9IGZyb20gJy4vYnVpbGQtdmFsaWRhdG9yJztcblxuZXhwb3J0IGludGVyZmFjZSBCdWlsZFJlcG9ydCB7XG4gIGlkOiBzdHJpbmc7XG4gIHRpbWVzdGFtcDogRGF0ZTtcbiAgc3VtbWFyeTogQnVpbGRTdW1tYXJ5O1xuICByZXN1bHRzOiBCdWlsZFJlc3VsdFtdO1xuICB2YWxpZGF0aW9uczogVmFsaWRhdGlvblJlc3VsdFtdO1xuICBwZXJmb3JtYW5jZTogUGVyZm9ybWFuY2VNZXRyaWNzO1xuICByZWNvbW1lbmRhdGlvbnM6IHN0cmluZ1tdO1xufVxuXG5leHBvcnQgaW50ZXJmYWNlIEJ1aWxkU3VtbWFyeSB7XG4gIHRvdGFsRnVuY3Rpb25zOiBudW1iZXI7XG4gIHN1Y2Nlc3NmdWw6IG51bWJlcjtcbiAgZmFpbGVkOiBudW1iZXI7XG4gIHdhcm5pbmdzOiBudW1iZXI7XG4gIHRvdGFsVGltZTogbnVtYmVyO1xuICBhdmVyYWdlVGltZTogbnVtYmVyO1xuICBzdWNjZXNzUmF0ZTogbnVtYmVyO1xufVxuXG5leHBvcnQgaW50ZXJmYWNlIFBlcmZvcm1hbmNlTWV0cmljcyB7XG4gIGZhc3Rlc3RCdWlsZDogeyBmdW5jdGlvbk5hbWU6IHN0cmluZzsgdGltZTogbnVtYmVyIH0gfCBudWxsO1xuICBzbG93ZXN0QnVpbGQ6IHsgZnVuY3Rpb25OYW1lOiBzdHJpbmc7IHRpbWU6IG51bWJlciB9IHwgbnVsbDtcbiAgYXZlcmFnZUJ1aWxkVGltZTogbnVtYmVyO1xuICB0b3RhbEJ1aWxkVGltZTogbnVtYmVyO1xuICBidWlsZHNQZXJNaW51dGU6IG51bWJlcjtcbn1cblxuZXhwb3J0IGludGVyZmFjZSBSZXBvcnRDb25maWcge1xuICBvdXRwdXREaXI6IHN0cmluZztcbiAgZW5hYmxlSHRtbFJlcG9ydHM6IGJvb2xlYW47XG4gIGVuYWJsZUpzb25SZXBvcnRzOiBib29sZWFuO1xuICBlbmFibGVDb25zb2xlUmVwb3J0czogYm9vbGVhbjtcbiAgcmV0YWluUmVwb3J0czogbnVtYmVyOyAvLyBOdW1iZXIgb2YgcmVwb3J0cyB0byBrZWVwXG59XG5cbmV4cG9ydCBjbGFzcyBCdWlsZFJlcG9ydGVyIHtcbiAgcHJpdmF0ZSBjb25maWc6IFJlcG9ydENvbmZpZztcbiAgcHJpdmF0ZSByZXBvcnRIaXN0b3J5OiBCdWlsZFJlcG9ydFtdID0gW107XG5cbiAgY29uc3RydWN0b3IoY29uZmlnOiBSZXBvcnRDb25maWcpIHtcbiAgICB0aGlzLmNvbmZpZyA9IGNvbmZpZztcbiAgfVxuXG4gIGFzeW5jIGdlbmVyYXRlUmVwb3J0KFxuICAgIHJlc3VsdHM6IEJ1aWxkUmVzdWx0W10sIFxuICAgIHZhbGlkYXRpb25zOiBWYWxpZGF0aW9uUmVzdWx0W10gPSBbXVxuICApOiBQcm9taXNlPEJ1aWxkUmVwb3J0PiB7XG4gICAgY29uc3QgcmVwb3J0OiBCdWlsZFJlcG9ydCA9IHtcbiAgICAgIGlkOiB0aGlzLmdlbmVyYXRlUmVwb3J0SWQoKSxcbiAgICAgIHRpbWVzdGFtcDogbmV3IERhdGUoKSxcbiAgICAgIHN1bW1hcnk6IHRoaXMuZ2VuZXJhdGVTdW1tYXJ5KHJlc3VsdHMpLFxuICAgICAgcmVzdWx0cyxcbiAgICAgIHZhbGlkYXRpb25zLFxuICAgICAgcGVyZm9ybWFuY2U6IHRoaXMuZ2VuZXJhdGVQZXJmb3JtYW5jZU1ldHJpY3MocmVzdWx0cyksXG4gICAgICByZWNvbW1lbmRhdGlvbnM6IHRoaXMuZ2VuZXJhdGVSZWNvbW1lbmRhdGlvbnMocmVzdWx0cywgdmFsaWRhdGlvbnMpXG4gICAgfTtcblxuICAgIC8vIEFkZCB0byBoaXN0b3J5XG4gICAgdGhpcy5yZXBvcnRIaXN0b3J5LnB1c2gocmVwb3J0KTtcbiAgICBcbiAgICAvLyBUcmltIGhpc3RvcnkgaWYgbmVlZGVkXG4gICAgaWYgKHRoaXMucmVwb3J0SGlzdG9yeS5sZW5ndGggPiB0aGlzLmNvbmZpZy5yZXRhaW5SZXBvcnRzKSB7XG4gICAgICB0aGlzLnJlcG9ydEhpc3RvcnkgPSB0aGlzLnJlcG9ydEhpc3Rvcnkuc2xpY2UoLXRoaXMuY29uZmlnLnJldGFpblJlcG9ydHMpO1xuICAgIH1cblxuICAgIC8vIEdlbmVyYXRlIG91dHB1dCByZXBvcnRzXG4gICAgYXdhaXQgdGhpcy5vdXRwdXRSZXBvcnRzKHJlcG9ydCk7XG5cbiAgICByZXR1cm4gcmVwb3J0O1xuICB9XG5cbiAgcHJpdmF0ZSBnZW5lcmF0ZVN1bW1hcnkocmVzdWx0czogQnVpbGRSZXN1bHRbXSk6IEJ1aWxkU3VtbWFyeSB7XG4gICAgY29uc3Qgc3VjY2Vzc2Z1bCA9IHJlc3VsdHMuZmlsdGVyKHIgPT4gci5zdWNjZXNzKS5sZW5ndGg7XG4gICAgY29uc3QgZmFpbGVkID0gcmVzdWx0cy5maWx0ZXIociA9PiAhci5zdWNjZXNzKS5sZW5ndGg7XG4gICAgY29uc3Qgd2FybmluZ3MgPSByZXN1bHRzLnJlZHVjZSgoc3VtLCByKSA9PiBzdW0gKyByLndhcm5pbmdzLmxlbmd0aCwgMCk7XG4gICAgY29uc3QgdG90YWxUaW1lID0gcmVzdWx0cy5yZWR1Y2UoKHN1bSwgcikgPT4gc3VtICsgci5idWlsZFRpbWUsIDApO1xuXG4gICAgcmV0dXJuIHtcbiAgICAgIHRvdGFsRnVuY3Rpb25zOiByZXN1bHRzLmxlbmd0aCxcbiAgICAgIHN1Y2Nlc3NmdWwsXG4gICAgICBmYWlsZWQsXG4gICAgICB3YXJuaW5ncyxcbiAgICAgIHRvdGFsVGltZSxcbiAgICAgIGF2ZXJhZ2VUaW1lOiByZXN1bHRzLmxlbmd0aCA+IDAgPyBNYXRoLnJvdW5kKHRvdGFsVGltZSAvIHJlc3VsdHMubGVuZ3RoKSA6IDAsXG4gICAgICBzdWNjZXNzUmF0ZTogcmVzdWx0cy5sZW5ndGggPiAwID8gTWF0aC5yb3VuZCgoc3VjY2Vzc2Z1bCAvIHJlc3VsdHMubGVuZ3RoKSAqIDEwMCkgOiAwXG4gICAgfTtcbiAgfVxuXG4gIHByaXZhdGUgZ2VuZXJhdGVQZXJmb3JtYW5jZU1ldHJpY3MocmVzdWx0czogQnVpbGRSZXN1bHRbXSk6IFBlcmZvcm1hbmNlTWV0cmljcyB7XG4gICAgaWYgKHJlc3VsdHMubGVuZ3RoID09PSAwKSB7XG4gICAgICByZXR1cm4ge1xuICAgICAgICBmYXN0ZXN0QnVpbGQ6IG51bGwsXG4gICAgICAgIHNsb3dlc3RCdWlsZDogbnVsbCxcbiAgICAgICAgYXZlcmFnZUJ1aWxkVGltZTogMCxcbiAgICAgICAgdG90YWxCdWlsZFRpbWU6IDAsXG4gICAgICAgIGJ1aWxkc1Blck1pbnV0ZTogMFxuICAgICAgfTtcbiAgICB9XG5cbiAgICBjb25zdCBzb3J0ZWRCeVRpbWUgPSBbLi4ucmVzdWx0c10uc29ydCgoYSwgYikgPT4gYS5idWlsZFRpbWUgLSBiLmJ1aWxkVGltZSk7XG4gICAgY29uc3QgdG90YWxUaW1lID0gcmVzdWx0cy5yZWR1Y2UoKHN1bSwgcikgPT4gc3VtICsgci5idWlsZFRpbWUsIDApO1xuICAgIGNvbnN0IGF2ZXJhZ2VUaW1lID0gdG90YWxUaW1lIC8gcmVzdWx0cy5sZW5ndGg7XG5cbiAgICAvLyBDYWxjdWxhdGUgYnVpbGRzIHBlciBtaW51dGUgYmFzZWQgb24gdG90YWwgdGltZVxuICAgIGNvbnN0IGJ1aWxkc1Blck1pbnV0ZSA9IHRvdGFsVGltZSA+IDAgPyBNYXRoLnJvdW5kKChyZXN1bHRzLmxlbmd0aCAqIDYwMDAwKSAvIHRvdGFsVGltZSkgOiAwO1xuXG4gICAgcmV0dXJuIHtcbiAgICAgIGZhc3Rlc3RCdWlsZDoge1xuICAgICAgICBmdW5jdGlvbk5hbWU6IHNvcnRlZEJ5VGltZVswXS5mdW5jdGlvbk5hbWUsXG4gICAgICAgIHRpbWU6IHNvcnRlZEJ5VGltZVswXS5idWlsZFRpbWVcbiAgICAgIH0sXG4gICAgICBzbG93ZXN0QnVpbGQ6IHtcbiAgICAgICAgZnVuY3Rpb25OYW1lOiBzb3J0ZWRCeVRpbWVbc29ydGVkQnlUaW1lLmxlbmd0aCAtIDFdLmZ1bmN0aW9uTmFtZSxcbiAgICAgICAgdGltZTogc29ydGVkQnlUaW1lW3NvcnRlZEJ5VGltZS5sZW5ndGggLSAxXS5idWlsZFRpbWVcbiAgICAgIH0sXG4gICAgICBhdmVyYWdlQnVpbGRUaW1lOiBNYXRoLnJvdW5kKGF2ZXJhZ2VUaW1lKSxcbiAgICAgIHRvdGFsQnVpbGRUaW1lOiB0b3RhbFRpbWUsXG4gICAgICBidWlsZHNQZXJNaW51dGVcbiAgICB9O1xuICB9XG5cbiAgcHJpdmF0ZSBnZW5lcmF0ZVJlY29tbWVuZGF0aW9ucyhcbiAgICByZXN1bHRzOiBCdWlsZFJlc3VsdFtdLCBcbiAgICB2YWxpZGF0aW9uczogVmFsaWRhdGlvblJlc3VsdFtdXG4gICk6IHN0cmluZ1tdIHtcbiAgICBjb25zdCByZWNvbW1lbmRhdGlvbnM6IHN0cmluZ1tdID0gW107XG5cbiAgICAvLyBQZXJmb3JtYW5jZSByZWNvbW1lbmRhdGlvbnNcbiAgICBjb25zdCBzbG93QnVpbGRzID0gcmVzdWx0cy5maWx0ZXIociA9PiByLmJ1aWxkVGltZSA+IDEwMDAwKTsgLy8gPiAxMCBzZWNvbmRzXG4gICAgaWYgKHNsb3dCdWlsZHMubGVuZ3RoID4gMCkge1xuICAgICAgcmVjb21tZW5kYXRpb25zLnB1c2goXG4gICAgICAgIGBDb25zaWRlciBvcHRpbWl6aW5nICR7c2xvd0J1aWxkcy5sZW5ndGh9IHNsb3cgYnVpbGRzOiAke3Nsb3dCdWlsZHMubWFwKGIgPT4gYi5mdW5jdGlvbk5hbWUpLmpvaW4oJywgJyl9YFxuICAgICAgKTtcbiAgICB9XG5cbiAgICAvLyBFcnJvciBwYXR0ZXJuIHJlY29tbWVuZGF0aW9uc1xuICAgIGNvbnN0IGNvbW1vbkVycm9ycyA9IHRoaXMuZmluZENvbW1vbkVycm9ycyhyZXN1bHRzKTtcbiAgICBpZiAoY29tbW9uRXJyb3JzLmxlbmd0aCA+IDApIHtcbiAgICAgIHJlY29tbWVuZGF0aW9ucy5wdXNoKFxuICAgICAgICBgQ29tbW9uIGJ1aWxkIGVycm9ycyBkZXRlY3RlZDogJHtjb21tb25FcnJvcnMuam9pbignLCAnKX0uIENvbnNpZGVyIGZpeGluZyB0aGVzZSBwYXR0ZXJucyBhY3Jvc3MgZnVuY3Rpb25zLmBcbiAgICAgICk7XG4gICAgfVxuXG4gICAgLy8gVmFsaWRhdGlvbiByZWNvbW1lbmRhdGlvbnNcbiAgICBjb25zdCBmYWlsZWRWYWxpZGF0aW9ucyA9IHZhbGlkYXRpb25zLmZpbHRlcih2ID0+ICF2LmlzVmFsaWQpO1xuICAgIGlmIChmYWlsZWRWYWxpZGF0aW9ucy5sZW5ndGggPiAwKSB7XG4gICAgICByZWNvbW1lbmRhdGlvbnMucHVzaChcbiAgICAgICAgYCR7ZmFpbGVkVmFsaWRhdGlvbnMubGVuZ3RofSBmdW5jdGlvbnMgZmFpbGVkIHZhbGlkYXRpb24uIFJldmlldyBlcnJvciBkZXRhaWxzIGFuZCBmaXggaXNzdWVzLmBcbiAgICAgICk7XG4gICAgfVxuXG4gICAgLy8gU3VjY2VzcyByYXRlIHJlY29tbWVuZGF0aW9uc1xuICAgIGNvbnN0IHN1bW1hcnkgPSB0aGlzLmdlbmVyYXRlU3VtbWFyeShyZXN1bHRzKTtcbiAgICBpZiAoc3VtbWFyeS5zdWNjZXNzUmF0ZSA8IDgwKSB7XG4gICAgICByZWNvbW1lbmRhdGlvbnMucHVzaChcbiAgICAgICAgYEJ1aWxkIHN1Y2Nlc3MgcmF0ZSBpcyAke3N1bW1hcnkuc3VjY2Vzc1JhdGV9JS4gQ29uc2lkZXIgcmV2aWV3aW5nIGJ1aWxkIGNvbmZpZ3VyYXRpb24gYW5kIGRlcGVuZGVuY2llcy5gXG4gICAgICApO1xuICAgIH1cblxuICAgIC8vIFdhcm5pbmcgcmVjb21tZW5kYXRpb25zXG4gICAgaWYgKHN1bW1hcnkud2FybmluZ3MgPiAwKSB7XG4gICAgICByZWNvbW1lbmRhdGlvbnMucHVzaChcbiAgICAgICAgYCR7c3VtbWFyeS53YXJuaW5nc30gYnVpbGQgd2FybmluZ3MgZGV0ZWN0ZWQuIENvbnNpZGVyIGFkZHJlc3Npbmcgd2FybmluZ3MgdG8gaW1wcm92ZSBjb2RlIHF1YWxpdHkuYFxuICAgICAgKTtcbiAgICB9XG5cbiAgICByZXR1cm4gcmVjb21tZW5kYXRpb25zO1xuICB9XG5cbiAgcHJpdmF0ZSBmaW5kQ29tbW9uRXJyb3JzKHJlc3VsdHM6IEJ1aWxkUmVzdWx0W10pOiBzdHJpbmdbXSB7XG4gICAgY29uc3QgZXJyb3JDb3VudHMgPSBuZXcgTWFwPHN0cmluZywgbnVtYmVyPigpO1xuICAgIFxuICAgIGZvciAoY29uc3QgcmVzdWx0IG9mIHJlc3VsdHMpIHtcbiAgICAgIGZvciAoY29uc3QgZXJyb3Igb2YgcmVzdWx0LmVycm9ycykge1xuICAgICAgICAvLyBFeHRyYWN0IGVycm9yIHR5cGUvcGF0dGVyblxuICAgICAgICBsZXQgZXJyb3JUeXBlID0gJ1Vua25vd24gZXJyb3InO1xuICAgICAgICBcbiAgICAgICAgaWYgKGVycm9yLmluY2x1ZGVzKCdUUzIzMDcnKSkgZXJyb3JUeXBlID0gJ01vZHVsZSBub3QgZm91bmQnO1xuICAgICAgICBlbHNlIGlmIChlcnJvci5pbmNsdWRlcygnVFMyMzA0JykpIGVycm9yVHlwZSA9ICdUeXBlIG5vdCBmb3VuZCc7XG4gICAgICAgIGVsc2UgaWYgKGVycm9yLmluY2x1ZGVzKCdUUzIzMjInKSkgZXJyb3JUeXBlID0gJ1R5cGUgbWlzbWF0Y2gnO1xuICAgICAgICBlbHNlIGlmIChlcnJvci5pbmNsdWRlcygnd2VicGFjaycpKSBlcnJvclR5cGUgPSAnV2VicGFjayBlcnJvcic7XG4gICAgICAgIGVsc2UgaWYgKGVycm9yLmluY2x1ZGVzKCducG0nKSkgZXJyb3JUeXBlID0gJ05QTSBlcnJvcic7XG4gICAgICAgIFxuICAgICAgICBlcnJvckNvdW50cy5zZXQoZXJyb3JUeXBlLCAoZXJyb3JDb3VudHMuZ2V0KGVycm9yVHlwZSkgfHwgMCkgKyAxKTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICAvLyBSZXR1cm4gZXJyb3JzIHRoYXQgYXBwZWFyIGluIG11bHRpcGxlIGZ1bmN0aW9uc1xuICAgIHJldHVybiBBcnJheS5mcm9tKGVycm9yQ291bnRzLmVudHJpZXMoKSlcbiAgICAgIC5maWx0ZXIoKFtfLCBjb3VudF0pID0+IGNvdW50ID4gMSlcbiAgICAgIC5tYXAoKFt0eXBlLCBfXSkgPT4gdHlwZSk7XG4gIH1cblxuICBwcml2YXRlIGFzeW5jIG91dHB1dFJlcG9ydHMocmVwb3J0OiBCdWlsZFJlcG9ydCk6IFByb21pc2U8dm9pZD4ge1xuICAgIC8vIEVuc3VyZSBvdXRwdXQgZGlyZWN0b3J5IGV4aXN0c1xuICAgIGF3YWl0IGZzLm1rZGlyKHRoaXMuY29uZmlnLm91dHB1dERpciwgeyByZWN1cnNpdmU6IHRydWUgfSk7XG5cbiAgICAvLyBDb25zb2xlIHJlcG9ydFxuICAgIGlmICh0aGlzLmNvbmZpZy5lbmFibGVDb25zb2xlUmVwb3J0cykge1xuICAgICAgdGhpcy5vdXRwdXRDb25zb2xlUmVwb3J0KHJlcG9ydCk7XG4gICAgfVxuXG4gICAgLy8gSlNPTiByZXBvcnRcbiAgICBpZiAodGhpcy5jb25maWcuZW5hYmxlSnNvblJlcG9ydHMpIHtcbiAgICAgIGF3YWl0IHRoaXMub3V0cHV0SnNvblJlcG9ydChyZXBvcnQpO1xuICAgIH1cblxuICAgIC8vIEhUTUwgcmVwb3J0XG4gICAgaWYgKHRoaXMuY29uZmlnLmVuYWJsZUh0bWxSZXBvcnRzKSB7XG4gICAgICBhd2FpdCB0aGlzLm91dHB1dEh0bWxSZXBvcnQocmVwb3J0KTtcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIG91dHB1dENvbnNvbGVSZXBvcnQocmVwb3J0OiBCdWlsZFJlcG9ydCk6IHZvaWQge1xuICAgIGNvbnNvbGUubG9nKCdcXG7wn5OKIEJ1aWxkIFJlcG9ydCcpO1xuICAgIGNvbnNvbGUubG9nKCfilZAnLnJlcGVhdCg1MCkpO1xuICAgIFxuICAgIGNvbnN0IHsgc3VtbWFyeSwgcGVyZm9ybWFuY2UgfSA9IHJlcG9ydDtcbiAgICBcbiAgICAvLyBTdW1tYXJ5XG4gICAgY29uc29sZS5sb2coYPCfk4ggU3VtbWFyeTpgKTtcbiAgICBjb25zb2xlLmxvZyhgICAgRnVuY3Rpb25zOiAke3N1bW1hcnkudG90YWxGdW5jdGlvbnN9YCk7XG4gICAgY29uc29sZS5sb2coYCAgIFN1Y2Nlc3NmdWw6ICR7c3VtbWFyeS5zdWNjZXNzZnVsfSAoJHtzdW1tYXJ5LnN1Y2Nlc3NSYXRlfSUpYCk7XG4gICAgY29uc29sZS5sb2coYCAgIEZhaWxlZDogJHtzdW1tYXJ5LmZhaWxlZH1gKTtcbiAgICBjb25zb2xlLmxvZyhgICAgV2FybmluZ3M6ICR7c3VtbWFyeS53YXJuaW5nc31gKTtcbiAgICBjb25zb2xlLmxvZyhgICAgVG90YWwgdGltZTogJHtzdW1tYXJ5LnRvdGFsVGltZX1tc2ApO1xuICAgIGNvbnNvbGUubG9nKGAgICBBdmVyYWdlIHRpbWU6ICR7c3VtbWFyeS5hdmVyYWdlVGltZX1tc2ApO1xuXG4gICAgLy8gUGVyZm9ybWFuY2VcbiAgICBpZiAocGVyZm9ybWFuY2UuZmFzdGVzdEJ1aWxkICYmIHBlcmZvcm1hbmNlLnNsb3dlc3RCdWlsZCkge1xuICAgICAgY29uc29sZS5sb2coYFxcbuKaoSBQZXJmb3JtYW5jZTpgKTtcbiAgICAgIGNvbnNvbGUubG9nKGAgICBGYXN0ZXN0OiAke3BlcmZvcm1hbmNlLmZhc3Rlc3RCdWlsZC5mdW5jdGlvbk5hbWV9ICgke3BlcmZvcm1hbmNlLmZhc3Rlc3RCdWlsZC50aW1lfW1zKWApO1xuICAgICAgY29uc29sZS5sb2coYCAgIFNsb3dlc3Q6ICR7cGVyZm9ybWFuY2Uuc2xvd2VzdEJ1aWxkLmZ1bmN0aW9uTmFtZX0gKCR7cGVyZm9ybWFuY2Uuc2xvd2VzdEJ1aWxkLnRpbWV9bXMpYCk7XG4gICAgICBjb25zb2xlLmxvZyhgICAgQnVpbGRzL21pbjogJHtwZXJmb3JtYW5jZS5idWlsZHNQZXJNaW51dGV9YCk7XG4gICAgfVxuXG4gICAgLy8gRmFpbGVkIGJ1aWxkc1xuICAgIGNvbnN0IGZhaWxlZEJ1aWxkcyA9IHJlcG9ydC5yZXN1bHRzLmZpbHRlcihyID0+ICFyLnN1Y2Nlc3MpO1xuICAgIGlmIChmYWlsZWRCdWlsZHMubGVuZ3RoID4gMCkge1xuICAgICAgY29uc29sZS5sb2coYFxcbuKdjCBGYWlsZWQgQnVpbGRzOmApO1xuICAgICAgZmFpbGVkQnVpbGRzLmZvckVhY2gocmVzdWx0ID0+IHtcbiAgICAgICAgY29uc29sZS5sb2coYCAgICR7cmVzdWx0LmZ1bmN0aW9uTmFtZX06ICR7cmVzdWx0LmVycm9yc1swXSB8fCAnVW5rbm93biBlcnJvcid9YCk7XG4gICAgICB9KTtcbiAgICB9XG5cbiAgICAvLyBSZWNvbW1lbmRhdGlvbnNcbiAgICBpZiAocmVwb3J0LnJlY29tbWVuZGF0aW9ucy5sZW5ndGggPiAwKSB7XG4gICAgICBjb25zb2xlLmxvZyhgXFxu8J+SoSBSZWNvbW1lbmRhdGlvbnM6YCk7XG4gICAgICByZXBvcnQucmVjb21tZW5kYXRpb25zLmZvckVhY2gocmVjID0+IHtcbiAgICAgICAgY29uc29sZS5sb2coYCAgIOKAoiAke3JlY31gKTtcbiAgICAgIH0pO1xuICAgIH1cblxuICAgIGNvbnNvbGUubG9nKCfilZAnLnJlcGVhdCg1MCkpO1xuICB9XG5cbiAgcHJpdmF0ZSBhc3luYyBvdXRwdXRKc29uUmVwb3J0KHJlcG9ydDogQnVpbGRSZXBvcnQpOiBQcm9taXNlPHZvaWQ+IHtcbiAgICBjb25zdCBmaWxlbmFtZSA9IGBidWlsZC1yZXBvcnQtJHtyZXBvcnQuaWR9Lmpzb25gO1xuICAgIGNvbnN0IGZpbGVwYXRoID0gcGF0aC5qb2luKHRoaXMuY29uZmlnLm91dHB1dERpciwgZmlsZW5hbWUpO1xuICAgIFxuICAgIGF3YWl0IGZzLndyaXRlRmlsZShmaWxlcGF0aCwgSlNPTi5zdHJpbmdpZnkocmVwb3J0LCBudWxsLCAyKSk7XG4gICAgY29uc29sZS5sb2coYPCfk4QgSlNPTiByZXBvcnQgc2F2ZWQ6ICR7ZmlsZXBhdGh9YCk7XG4gIH1cblxuICBwcml2YXRlIGFzeW5jIG91dHB1dEh0bWxSZXBvcnQocmVwb3J0OiBCdWlsZFJlcG9ydCk6IFByb21pc2U8dm9pZD4ge1xuICAgIGNvbnN0IGZpbGVuYW1lID0gYGJ1aWxkLXJlcG9ydC0ke3JlcG9ydC5pZH0uaHRtbGA7XG4gICAgY29uc3QgZmlsZXBhdGggPSBwYXRoLmpvaW4odGhpcy5jb25maWcub3V0cHV0RGlyLCBmaWxlbmFtZSk7XG4gICAgXG4gICAgY29uc3QgaHRtbCA9IHRoaXMuZ2VuZXJhdGVIdG1sUmVwb3J0KHJlcG9ydCk7XG4gICAgYXdhaXQgZnMud3JpdGVGaWxlKGZpbGVwYXRoLCBodG1sKTtcbiAgICBjb25zb2xlLmxvZyhg8J+MkCBIVE1MIHJlcG9ydCBzYXZlZDogJHtmaWxlcGF0aH1gKTtcbiAgfVxuXG4gIHByaXZhdGUgZ2VuZXJhdGVIdG1sUmVwb3J0KHJlcG9ydDogQnVpbGRSZXBvcnQpOiBzdHJpbmcge1xuICAgIGNvbnN0IHsgc3VtbWFyeSwgcGVyZm9ybWFuY2UsIHJlc3VsdHMsIHZhbGlkYXRpb25zIH0gPSByZXBvcnQ7XG4gICAgXG4gICAgcmV0dXJuIGBcbjwhRE9DVFlQRSBodG1sPlxuPGh0bWwgbGFuZz1cImVuXCI+XG48aGVhZD5cbiAgICA8bWV0YSBjaGFyc2V0PVwiVVRGLThcIj5cbiAgICA8bWV0YSBuYW1lPVwidmlld3BvcnRcIiBjb250ZW50PVwid2lkdGg9ZGV2aWNlLXdpZHRoLCBpbml0aWFsLXNjYWxlPTEuMFwiPlxuICAgIDx0aXRsZT5CdWlsZCBSZXBvcnQgLSAke3JlcG9ydC50aW1lc3RhbXAudG9JU09TdHJpbmcoKX08L3RpdGxlPlxuICAgIDxzdHlsZT5cbiAgICAgICAgYm9keSB7IGZvbnQtZmFtaWx5OiBBcmlhbCwgc2Fucy1zZXJpZjsgbWFyZ2luOiAyMHB4OyBiYWNrZ3JvdW5kOiAjZjVmNWY1OyB9XG4gICAgICAgIC5jb250YWluZXIgeyBtYXgtd2lkdGg6IDEyMDBweDsgbWFyZ2luOiAwIGF1dG87IGJhY2tncm91bmQ6IHdoaXRlOyBwYWRkaW5nOiAyMHB4OyBib3JkZXItcmFkaXVzOiA4cHg7IGJveC1zaGFkb3c6IDAgMnB4IDRweCByZ2JhKDAsMCwwLDAuMSk7IH1cbiAgICAgICAgLmhlYWRlciB7IHRleHQtYWxpZ246IGNlbnRlcjsgbWFyZ2luLWJvdHRvbTogMzBweDsgfVxuICAgICAgICAuc3VtbWFyeSB7IGRpc3BsYXk6IGdyaWQ7IGdyaWQtdGVtcGxhdGUtY29sdW1uczogcmVwZWF0KGF1dG8tZml0LCBtaW5tYXgoMjAwcHgsIDFmcikpOyBnYXA6IDIwcHg7IG1hcmdpbi1ib3R0b206IDMwcHg7IH1cbiAgICAgICAgLm1ldHJpYyB7IGJhY2tncm91bmQ6ICNmOGY5ZmE7IHBhZGRpbmc6IDE1cHg7IGJvcmRlci1yYWRpdXM6IDZweDsgdGV4dC1hbGlnbjogY2VudGVyOyB9XG4gICAgICAgIC5tZXRyaWMtdmFsdWUgeyBmb250LXNpemU6IDJlbTsgZm9udC13ZWlnaHQ6IGJvbGQ7IGNvbG9yOiAjMDA3YmZmOyB9XG4gICAgICAgIC5tZXRyaWMtbGFiZWwgeyBjb2xvcjogIzY2NjsgbWFyZ2luLXRvcDogNXB4OyB9XG4gICAgICAgIC5zdWNjZXNzIHsgY29sb3I6ICMyOGE3NDU7IH1cbiAgICAgICAgLmVycm9yIHsgY29sb3I6ICNkYzM1NDU7IH1cbiAgICAgICAgLndhcm5pbmcgeyBjb2xvcjogI2ZmYzEwNzsgfVxuICAgICAgICAucmVzdWx0cy10YWJsZSB7IHdpZHRoOiAxMDAlOyBib3JkZXItY29sbGFwc2U6IGNvbGxhcHNlOyBtYXJnaW46IDIwcHggMDsgfVxuICAgICAgICAucmVzdWx0cy10YWJsZSB0aCwgLnJlc3VsdHMtdGFibGUgdGQgeyBwYWRkaW5nOiAxMHB4OyB0ZXh0LWFsaWduOiBsZWZ0OyBib3JkZXItYm90dG9tOiAxcHggc29saWQgI2RkZDsgfVxuICAgICAgICAucmVzdWx0cy10YWJsZSB0aCB7IGJhY2tncm91bmQ6ICNmOGY5ZmE7IH1cbiAgICAgICAgLnN0YXR1cy1zdWNjZXNzIHsgY29sb3I6ICMyOGE3NDU7IGZvbnQtd2VpZ2h0OiBib2xkOyB9XG4gICAgICAgIC5zdGF0dXMtZXJyb3IgeyBjb2xvcjogI2RjMzU0NTsgZm9udC13ZWlnaHQ6IGJvbGQ7IH1cbiAgICAgICAgLnJlY29tbWVuZGF0aW9ucyB7IGJhY2tncm91bmQ6ICNlN2YzZmY7IHBhZGRpbmc6IDE1cHg7IGJvcmRlci1yYWRpdXM6IDZweDsgbWFyZ2luOiAyMHB4IDA7IH1cbiAgICAgICAgLnJlY29tbWVuZGF0aW9ucyB1bCB7IG1hcmdpbjogMTBweCAwOyB9XG4gICAgPC9zdHlsZT5cbjwvaGVhZD5cbjxib2R5PlxuICAgIDxkaXYgY2xhc3M9XCJjb250YWluZXJcIj5cbiAgICAgICAgPGRpdiBjbGFzcz1cImhlYWRlclwiPlxuICAgICAgICAgICAgPGgxPvCflKggQnVpbGQgUmVwb3J0PC9oMT5cbiAgICAgICAgICAgIDxwPkdlbmVyYXRlZDogJHtyZXBvcnQudGltZXN0YW1wLnRvTG9jYWxlU3RyaW5nKCl9PC9wPlxuICAgICAgICAgICAgPHA+UmVwb3J0IElEOiAke3JlcG9ydC5pZH08L3A+XG4gICAgICAgIDwvZGl2PlxuXG4gICAgICAgIDxkaXYgY2xhc3M9XCJzdW1tYXJ5XCI+XG4gICAgICAgICAgICA8ZGl2IGNsYXNzPVwibWV0cmljXCI+XG4gICAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cIm1ldHJpYy12YWx1ZVwiPiR7c3VtbWFyeS50b3RhbEZ1bmN0aW9uc308L2Rpdj5cbiAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzPVwibWV0cmljLWxhYmVsXCI+VG90YWwgRnVuY3Rpb25zPC9kaXY+XG4gICAgICAgICAgICA8L2Rpdj5cbiAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJtZXRyaWNcIj5cbiAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzPVwibWV0cmljLXZhbHVlIHN1Y2Nlc3NcIj4ke3N1bW1hcnkuc3VjY2Vzc2Z1bH08L2Rpdj5cbiAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzPVwibWV0cmljLWxhYmVsXCI+U3VjY2Vzc2Z1bDwvZGl2PlxuICAgICAgICAgICAgPC9kaXY+XG4gICAgICAgICAgICA8ZGl2IGNsYXNzPVwibWV0cmljXCI+XG4gICAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cIm1ldHJpYy12YWx1ZSBlcnJvclwiPiR7c3VtbWFyeS5mYWlsZWR9PC9kaXY+XG4gICAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cIm1ldHJpYy1sYWJlbFwiPkZhaWxlZDwvZGl2PlxuICAgICAgICAgICAgPC9kaXY+XG4gICAgICAgICAgICA8ZGl2IGNsYXNzPVwibWV0cmljXCI+XG4gICAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cIm1ldHJpYy12YWx1ZSB3YXJuaW5nXCI+JHtzdW1tYXJ5Lndhcm5pbmdzfTwvZGl2PlxuICAgICAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJtZXRyaWMtbGFiZWxcIj5XYXJuaW5nczwvZGl2PlxuICAgICAgICAgICAgPC9kaXY+XG4gICAgICAgICAgICA8ZGl2IGNsYXNzPVwibWV0cmljXCI+XG4gICAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cIm1ldHJpYy12YWx1ZVwiPiR7c3VtbWFyeS5zdWNjZXNzUmF0ZX0lPC9kaXY+XG4gICAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cIm1ldHJpYy1sYWJlbFwiPlN1Y2Nlc3MgUmF0ZTwvZGl2PlxuICAgICAgICAgICAgPC9kaXY+XG4gICAgICAgICAgICA8ZGl2IGNsYXNzPVwibWV0cmljXCI+XG4gICAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cIm1ldHJpYy12YWx1ZVwiPiR7c3VtbWFyeS50b3RhbFRpbWV9bXM8L2Rpdj5cbiAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzPVwibWV0cmljLWxhYmVsXCI+VG90YWwgVGltZTwvZGl2PlxuICAgICAgICAgICAgPC9kaXY+XG4gICAgICAgIDwvZGl2PlxuXG4gICAgICAgICR7cGVyZm9ybWFuY2UuZmFzdGVzdEJ1aWxkID8gYFxuICAgICAgICA8aDI+4pqhIFBlcmZvcm1hbmNlIE1ldHJpY3M8L2gyPlxuICAgICAgICA8ZGl2IGNsYXNzPVwic3VtbWFyeVwiPlxuICAgICAgICAgICAgPGRpdiBjbGFzcz1cIm1ldHJpY1wiPlxuICAgICAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJtZXRyaWMtdmFsdWVcIj4ke3BlcmZvcm1hbmNlLmF2ZXJhZ2VCdWlsZFRpbWV9bXM8L2Rpdj5cbiAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzPVwibWV0cmljLWxhYmVsXCI+QXZlcmFnZSBCdWlsZCBUaW1lPC9kaXY+XG4gICAgICAgICAgICA8L2Rpdj5cbiAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJtZXRyaWNcIj5cbiAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzPVwibWV0cmljLXZhbHVlXCI+JHtwZXJmb3JtYW5jZS5idWlsZHNQZXJNaW51dGV9PC9kaXY+XG4gICAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cIm1ldHJpYy1sYWJlbFwiPkJ1aWxkcyBwZXIgTWludXRlPC9kaXY+XG4gICAgICAgICAgICA8L2Rpdj5cbiAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJtZXRyaWNcIj5cbiAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzPVwibWV0cmljLXZhbHVlIHN1Y2Nlc3NcIj4ke3BlcmZvcm1hbmNlLmZhc3Rlc3RCdWlsZC50aW1lfW1zPC9kaXY+XG4gICAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cIm1ldHJpYy1sYWJlbFwiPkZhc3Rlc3Q6ICR7cGVyZm9ybWFuY2UuZmFzdGVzdEJ1aWxkLmZ1bmN0aW9uTmFtZX08L2Rpdj5cbiAgICAgICAgICAgIDwvZGl2PlxuICAgICAgICAgICAgPGRpdiBjbGFzcz1cIm1ldHJpY1wiPlxuICAgICAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJtZXRyaWMtdmFsdWUgZXJyb3JcIj4ke3BlcmZvcm1hbmNlLnNsb3dlc3RCdWlsZD8udGltZX1tczwvZGl2PlxuICAgICAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJtZXRyaWMtbGFiZWxcIj5TbG93ZXN0OiAke3BlcmZvcm1hbmNlLnNsb3dlc3RCdWlsZD8uZnVuY3Rpb25OYW1lfTwvZGl2PlxuICAgICAgICAgICAgPC9kaXY+XG4gICAgICAgIDwvZGl2PlxuICAgICAgICBgIDogJyd9XG5cbiAgICAgICAgPGgyPvCfk4sgQnVpbGQgUmVzdWx0czwvaDI+XG4gICAgICAgIDx0YWJsZSBjbGFzcz1cInJlc3VsdHMtdGFibGVcIj5cbiAgICAgICAgICAgIDx0aGVhZD5cbiAgICAgICAgICAgICAgICA8dHI+XG4gICAgICAgICAgICAgICAgICAgIDx0aD5GdW5jdGlvbjwvdGg+XG4gICAgICAgICAgICAgICAgICAgIDx0aD5TdGF0dXM8L3RoPlxuICAgICAgICAgICAgICAgICAgICA8dGg+QnVpbGQgVGltZTwvdGg+XG4gICAgICAgICAgICAgICAgICAgIDx0aD5XYXJuaW5nczwvdGg+XG4gICAgICAgICAgICAgICAgICAgIDx0aD5FcnJvcnM8L3RoPlxuICAgICAgICAgICAgICAgIDwvdHI+XG4gICAgICAgICAgICA8L3RoZWFkPlxuICAgICAgICAgICAgPHRib2R5PlxuICAgICAgICAgICAgICAgICR7cmVzdWx0cy5tYXAocmVzdWx0ID0+IGBcbiAgICAgICAgICAgICAgICA8dHI+XG4gICAgICAgICAgICAgICAgICAgIDx0ZD4ke3Jlc3VsdC5mdW5jdGlvbk5hbWV9PC90ZD5cbiAgICAgICAgICAgICAgICAgICAgPHRkIGNsYXNzPVwiJHtyZXN1bHQuc3VjY2VzcyA/ICdzdGF0dXMtc3VjY2VzcycgOiAnc3RhdHVzLWVycm9yJ31cIj5cbiAgICAgICAgICAgICAgICAgICAgICAgICR7cmVzdWx0LnN1Y2Nlc3MgPyAn4pyFIFN1Y2Nlc3MnIDogJ+KdjCBGYWlsZWQnfVxuICAgICAgICAgICAgICAgICAgICA8L3RkPlxuICAgICAgICAgICAgICAgICAgICA8dGQ+JHtyZXN1bHQuYnVpbGRUaW1lfW1zPC90ZD5cbiAgICAgICAgICAgICAgICAgICAgPHRkPiR7cmVzdWx0Lndhcm5pbmdzLmxlbmd0aH08L3RkPlxuICAgICAgICAgICAgICAgICAgICA8dGQ+JHtyZXN1bHQuZXJyb3JzLmxlbmd0aH08L3RkPlxuICAgICAgICAgICAgICAgIDwvdHI+XG4gICAgICAgICAgICAgICAgYCkuam9pbignJyl9XG4gICAgICAgICAgICA8L3Rib2R5PlxuICAgICAgICA8L3RhYmxlPlxuXG4gICAgICAgICR7cmVwb3J0LnJlY29tbWVuZGF0aW9ucy5sZW5ndGggPiAwID8gYFxuICAgICAgICA8ZGl2IGNsYXNzPVwicmVjb21tZW5kYXRpb25zXCI+XG4gICAgICAgICAgICA8aDI+8J+SoSBSZWNvbW1lbmRhdGlvbnM8L2gyPlxuICAgICAgICAgICAgPHVsPlxuICAgICAgICAgICAgICAgICR7cmVwb3J0LnJlY29tbWVuZGF0aW9ucy5tYXAocmVjID0+IGA8bGk+JHtyZWN9PC9saT5gKS5qb2luKCcnKX1cbiAgICAgICAgICAgIDwvdWw+XG4gICAgICAgIDwvZGl2PlxuICAgICAgICBgIDogJyd9XG5cbiAgICAgICAgJHt2YWxpZGF0aW9ucy5sZW5ndGggPiAwID8gYFxuICAgICAgICA8aDI+4pyFIFZhbGlkYXRpb24gUmVzdWx0czwvaDI+XG4gICAgICAgIDx0YWJsZSBjbGFzcz1cInJlc3VsdHMtdGFibGVcIj5cbiAgICAgICAgICAgIDx0aGVhZD5cbiAgICAgICAgICAgICAgICA8dHI+XG4gICAgICAgICAgICAgICAgICAgIDx0aD5GdW5jdGlvbjwvdGg+XG4gICAgICAgICAgICAgICAgICAgIDx0aD5WYWxpZDwvdGg+XG4gICAgICAgICAgICAgICAgICAgIDx0aD5TY29yZTwvdGg+XG4gICAgICAgICAgICAgICAgICAgIDx0aD5Jc3N1ZXM8L3RoPlxuICAgICAgICAgICAgICAgIDwvdHI+XG4gICAgICAgICAgICA8L3RoZWFkPlxuICAgICAgICAgICAgPHRib2R5PlxuICAgICAgICAgICAgICAgICR7dmFsaWRhdGlvbnMubWFwKHZhbGlkYXRpb24gPT4gYFxuICAgICAgICAgICAgICAgIDx0cj5cbiAgICAgICAgICAgICAgICAgICAgPHRkPiR7dmFsaWRhdGlvbi5mdW5jdGlvbk5hbWV9PC90ZD5cbiAgICAgICAgICAgICAgICAgICAgPHRkIGNsYXNzPVwiJHt2YWxpZGF0aW9uLmlzVmFsaWQgPyAnc3RhdHVzLXN1Y2Nlc3MnIDogJ3N0YXR1cy1lcnJvcid9XCI+XG4gICAgICAgICAgICAgICAgICAgICAgICAke3ZhbGlkYXRpb24uaXNWYWxpZCA/ICfinIUgVmFsaWQnIDogJ+KdjCBJbnZhbGlkJ31cbiAgICAgICAgICAgICAgICAgICAgPC90ZD5cbiAgICAgICAgICAgICAgICAgICAgPHRkPiR7dmFsaWRhdGlvbi5zY29yZX0lPC90ZD5cbiAgICAgICAgICAgICAgICAgICAgPHRkPiR7dmFsaWRhdGlvbi5jaGVja3MuZmlsdGVyKGMgPT4gIWMucGFzc2VkKS5sZW5ndGh9PC90ZD5cbiAgICAgICAgICAgICAgICA8L3RyPlxuICAgICAgICAgICAgICAgIGApLmpvaW4oJycpfVxuICAgICAgICAgICAgPC90Ym9keT5cbiAgICAgICAgPC90YWJsZT5cbiAgICAgICAgYCA6ICcnfVxuICAgIDwvZGl2PlxuPC9ib2R5PlxuPC9odG1sPmA7XG4gIH1cblxuICBwcml2YXRlIGdlbmVyYXRlUmVwb3J0SWQoKTogc3RyaW5nIHtcbiAgICBjb25zdCB0aW1lc3RhbXAgPSBuZXcgRGF0ZSgpLnRvSVNPU3RyaW5nKCkucmVwbGFjZSgvWzouXS9nLCAnLScpO1xuICAgIHJldHVybiBgJHt0aW1lc3RhbXB9LSR7TWF0aC5yYW5kb20oKS50b1N0cmluZygzNikuc3Vic3RyKDIsIDYpfWA7XG4gIH1cblxuICBnZXRSZXBvcnRIaXN0b3J5KCk6IEJ1aWxkUmVwb3J0W10ge1xuICAgIHJldHVybiBbLi4udGhpcy5yZXBvcnRIaXN0b3J5XTtcbiAgfVxuXG4gIGFzeW5jIGNsZWFudXBPbGRSZXBvcnRzKCk6IFByb21pc2U8dm9pZD4ge1xuICAgIHRyeSB7XG4gICAgICBjb25zdCBmaWxlcyA9IGF3YWl0IGZzLnJlYWRkaXIodGhpcy5jb25maWcub3V0cHV0RGlyKTtcbiAgICAgIGNvbnN0IHJlcG9ydEZpbGVzID0gZmlsZXMuZmlsdGVyKGYgPT4gZi5zdGFydHNXaXRoKCdidWlsZC1yZXBvcnQtJykpO1xuICAgICAgXG4gICAgICBpZiAocmVwb3J0RmlsZXMubGVuZ3RoID4gdGhpcy5jb25maWcucmV0YWluUmVwb3J0cykge1xuICAgICAgICAvLyBTb3J0IGJ5IGNyZWF0aW9uIHRpbWUgYW5kIHJlbW92ZSBvbGRlc3RcbiAgICAgICAgY29uc3Qgc29ydGVkRmlsZXMgPSByZXBvcnRGaWxlcy5zb3J0KCk7XG4gICAgICAgIGNvbnN0IGZpbGVzVG9EZWxldGUgPSBzb3J0ZWRGaWxlcy5zbGljZSgwLCBzb3J0ZWRGaWxlcy5sZW5ndGggLSB0aGlzLmNvbmZpZy5yZXRhaW5SZXBvcnRzKTtcbiAgICAgICAgXG4gICAgICAgIGZvciAoY29uc3QgZmlsZSBvZiBmaWxlc1RvRGVsZXRlKSB7XG4gICAgICAgICAgYXdhaXQgZnMudW5saW5rKHBhdGguam9pbih0aGlzLmNvbmZpZy5vdXRwdXREaXIsIGZpbGUpKTtcbiAgICAgICAgfVxuICAgICAgICBcbiAgICAgICAgY29uc29sZS5sb2coYPCfp7kgQ2xlYW5lZCB1cCAke2ZpbGVzVG9EZWxldGUubGVuZ3RofSBvbGQgcmVwb3J0IGZpbGVzYCk7XG4gICAgICB9XG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIGNvbnNvbGUud2FybignRmFpbGVkIHRvIGNsZWFudXAgb2xkIHJlcG9ydHM6JywgZXJyb3IpO1xuICAgIH1cbiAgfVxufSJdfQ==