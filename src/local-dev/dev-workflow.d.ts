#!/usr/bin/env ts-node
/**
 * Development Workflow Scripts
 * Provides common development tasks like build, test, deploy, data management, and debugging
 */
interface WorkflowOptions {
    verbose: boolean;
    skipTests: boolean;
    skipValidation: boolean;
    environment: 'local' | 'test' | 'aws';
    parallel: boolean;
}
interface TaskResult {
    success: boolean;
    message: string;
    duration: number;
    details?: any;
    error?: string;
}
export declare class DevWorkflow {
    private config;
    private buildManager;
    private testDataSeeder;
    private apiValidator;
    private hotSwapService;
    constructor();
    private getLambdaDirectories;
    /**
     * Build all Lambda functions
     */
    build(options?: Partial<WorkflowOptions>): Promise<TaskResult>;
    /**
     * Run tests for Lambda functions
     */
    test(options?: Partial<WorkflowOptions>): Promise<TaskResult>;
    /**
     * Deploy to local environment (build + hot-swap)
     */
    deploy(functionName?: string, options?: Partial<WorkflowOptions>): Promise<TaskResult>;
    /**
     * Reset and seed test data
     */
    resetData(dataSet?: string, options?: Partial<WorkflowOptions>): Promise<TaskResult>;
    /**
     * Validate APIs
     */
    validate(suite?: string, options?: Partial<WorkflowOptions>): Promise<TaskResult>;
    /**
     * Clean build artifacts and temporary files
     */
    clean(options?: Partial<WorkflowOptions>): Promise<TaskResult>;
    /**
     * Full development workflow: clean, build, test, deploy, validate
     */
    fullWorkflow(options?: Partial<WorkflowOptions>): Promise<TaskResult>;
    /**
     * Debug utilities
     */
    debug(action: string, target?: string, options?: Partial<WorkflowOptions>): Promise<TaskResult>;
    private debugLogs;
    private debugHealth;
    private debugConfig;
    private debugConnections;
    private runCommand;
    private removeDirectory;
}
export { DevWorkflow, WorkflowOptions, TaskResult };
