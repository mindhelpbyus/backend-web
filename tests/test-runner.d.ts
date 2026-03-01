#!/usr/bin/env ts-node
interface TestRunnerOptions {
    type?: 'unit' | 'integration' | 'e2e' | 'all';
    coverage?: boolean;
    watch?: boolean;
    verbose?: boolean;
    pattern?: string;
    maxWorkers?: number;
}
declare class UnifiedTestRunner {
    private rootDir;
    private jestConfigPath;
    constructor();
    run(options?: TestRunnerOptions): Promise<void>;
    private validateEnvironment;
    private buildJestArgs;
    private executeJest;
    runHealthCheck(): Promise<void>;
    private checkDynamoDB;
    private checkApiEndpoint;
    private checkTestData;
}
export { UnifiedTestRunner, TestRunnerOptions };
