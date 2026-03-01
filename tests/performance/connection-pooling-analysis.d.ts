interface ConnectionPoolConfig {
    name: string;
    description: string;
    minConnections: number;
    maxConnections: number;
    idleTimeout: number;
    maxLifetime: number;
    connectionTimeout: number;
    validationQuery: string;
    recommendations: string[];
}
interface PoolingAnalysisReport {
    timestamp: string;
    currentConfig: ConnectionPoolConfig;
    recommendations: string[];
    performanceImpact: {
        withPooling: string;
        withoutPooling: string;
        improvement: string;
    };
    scalingGuidelines: string[];
}
export declare class ConnectionPoolingAnalysis {
    private configs;
    constructor();
    private initializeConfigs;
    generateReport(): PoolingAnalysisReport;
    private generateRecommendations;
    private generateScalingGuidelines;
    printReport(report: PoolingAnalysisReport): void;
    printComparison(): void;
}
export default ConnectionPoolingAnalysis;
