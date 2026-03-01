interface PerformanceMetrics {
    operationName: string;
    iterations: number;
    totalTime: number;
    averageTime: number;
    minTime: number;
    maxTime: number;
    p95Time: number;
    p99Time: number;
    throughput: number;
    successCount: number;
    errorCount: number;
    errorRate: number;
}
interface BenchmarkResult {
    timestamp: string;
    environment: string;
    metrics: PerformanceMetrics[];
    summary: {
        totalOperations: number;
        totalErrors: number;
        overallSuccessRate: number;
        totalExecutionTime: number;
    };
}
export declare class PerformanceBenchmark {
    private client;
    private baseUrl;
    private metrics;
    constructor(baseUrl?: string);
    runBenchmark(): Promise<BenchmarkResult>;
    private benchmarkDoctorCreation;
    private benchmarkDoctorRetrieval;
    private benchmarkDoctorListing;
    private benchmarkConcurrentOperations;
    private benchmarkDataConsistency;
    private printMetrics;
    private generateReport;
    private printReport;
}
export default PerformanceBenchmark;
