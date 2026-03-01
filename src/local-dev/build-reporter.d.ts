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
    fastestBuild: {
        functionName: string;
        time: number;
    } | null;
    slowestBuild: {
        functionName: string;
        time: number;
    } | null;
    averageBuildTime: number;
    totalBuildTime: number;
    buildsPerMinute: number;
}
export interface ReportConfig {
    outputDir: string;
    enableHtmlReports: boolean;
    enableJsonReports: boolean;
    enableConsoleReports: boolean;
    retainReports: number;
}
export declare class BuildReporter {
    private config;
    private reportHistory;
    constructor(config: ReportConfig);
    generateReport(results: BuildResult[], validations?: ValidationResult[]): Promise<BuildReport>;
    private generateSummary;
    private generatePerformanceMetrics;
    private generateRecommendations;
    private findCommonErrors;
    private outputReports;
    private outputConsoleReport;
    private outputJsonReport;
    private outputHtmlReport;
    private generateHtmlReport;
    private generateReportId;
    getReportHistory(): BuildReport[];
    cleanupOldReports(): Promise<void>;
}
