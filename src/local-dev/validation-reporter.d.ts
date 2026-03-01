import { ValidationReport } from './api-validator';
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
    slowestEndpoints: Array<{
        endpoint: string;
        responseTime: number;
    }>;
    fastestEndpoints: Array<{
        endpoint: string;
        responseTime: number;
    }>;
    errorRate: number;
    throughput: number;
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
export declare class ValidationReporter {
    private config;
    private reportHistory;
    constructor(config?: Partial<ReportConfig>);
    /**
     * Generate comprehensive validation report
     */
    generateDetailedReport(report: ValidationReport): Promise<DetailedReport>;
    /**
     * Generate reports in multiple formats
     */
    generateReports(report: ValidationReport): Promise<string[]>;
    /**
     * Generate report in specific format
     */
    private generateReport;
    /**
     * Generate JSON report
     */
    private generateJsonReport;
    /**
     * Generate HTML report
     */
    private generateHtmlReport;
    /**
     * Generate CSV report
     */
    private generateCsvReport;
    /**
     * Generate JUnit XML report
     */
    private generateJunitReport;
    /**
     * Calculate performance metrics
     */
    private calculatePerformanceMetrics;
    /**
     * Generate historical comparison
     */
    private generateHistoricalComparison;
    /**
     * Generate recommendations based on report analysis
     */
    private generateRecommendations;
    /**
     * Analyze trends from historical data
     */
    private analyzeTrends;
    /**
     * Calculate trend direction
     */
    private calculateTrend;
    /**
     * Generate HTML content
     */
    private generateHtmlContent;
    /**
     * Generate CSV content
     */
    private generateCsvContent;
    /**
     * Generate JUnit XML content
     */
    private generateJunitContent;
    /**
     * Group results by endpoint
     */
    private groupResultsByEndpoint;
    /**
     * Load report history from file
     */
    private loadReportHistory;
    /**
     * Save report history to file
     */
    private saveReportHistory;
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
    };
    /**
     * Clean up old reports
     */
    cleanupOldReports(maxAge?: number): number;
}
