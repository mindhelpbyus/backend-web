interface QueryAnalysis {
    queryName: string;
    description: string;
    estimatedComplexity: string;
    indexRequirements: string[];
    optimizationTips: string[];
    expectedPerformance: {
        minMs: number;
        maxMs: number;
        avgMs: number;
    };
}
interface OptimizationReport {
    timestamp: string;
    queries: QueryAnalysis[];
    recommendations: string[];
    indexingStrategy: string;
}
export declare class QueryOptimizationAnalysis {
    private queries;
    constructor();
    private initializeQueries;
    generateReport(): OptimizationReport;
    private generateRecommendations;
    private generateIndexingStrategy;
    printReport(report: OptimizationReport): void;
}
export default QueryOptimizationAnalysis;
