import { BuildResult } from './build-manager';
export interface ValidationResult {
    isValid: boolean;
    functionName: string;
    checks: ValidationCheck[];
    score: number;
    timestamp: Date;
}
export interface ValidationCheck {
    name: string;
    passed: boolean;
    message: string;
    severity: 'error' | 'warning' | 'info';
    suggestion?: string;
}
export interface BuildValidationConfig {
    rootDir: string;
    enablePerformanceChecks: boolean;
    enableSizeChecks: boolean;
    enableDependencyChecks: boolean;
    maxBuildTime: number;
    maxBundleSize: number;
}
export declare class BuildValidator {
    private config;
    constructor(config: BuildValidationConfig);
    validateBuild(result: BuildResult): Promise<ValidationResult>;
    private analyzeErrors;
    private analyzeError;
    private analyzeWarnings;
    private getWarningSuggestion;
    private performanceChecks;
    private sizeChecks;
    private dependencyChecks;
    private outputValidation;
    private getBundleSize;
    private pathExists;
    private formatBytes;
    private checkVulnerablePackages;
    private checkOutdatedPackages;
    private calculateScore;
}
