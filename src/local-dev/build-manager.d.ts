import { EventEmitter } from 'events';
import { BuildValidationConfig } from './build-validator';
import { ReportConfig } from './build-reporter';
export interface BuildConfig {
    rootDir: string;
    lambdaDirs: string[];
    outputDir: string;
    watchMode: boolean;
    parallelBuilds: boolean;
    maxParallelBuilds: number;
    enableValidation: boolean;
    enableReporting: boolean;
    validationConfig?: Partial<BuildValidationConfig>;
    reportConfig?: Partial<ReportConfig>;
}
export interface BuildResult {
    success: boolean;
    functionName: string;
    buildTime: number;
    errors: string[];
    warnings: string[];
    outputPath?: string;
    timestamp: Date;
}
export interface LambdaFunction {
    name: string;
    path: string;
    packageJsonPath: string;
    hasPackageJson: boolean;
    lastModified: Date;
    lastBuilt?: Date;
}
export declare class BuildManager extends EventEmitter {
    private config;
    private lambdaFunctions;
    private buildQueue;
    private activeBuildProcesses;
    private buildCache;
    private validator?;
    private reporter?;
    constructor(config: BuildConfig);
    initialize(): Promise<void>;
    private discoverLambdaFunctions;
    buildAll(): Promise<BuildResult[]>;
    buildFunction(functionName: string): Promise<BuildResult>;
    private buildParallel;
    private buildSequential;
    private createBatches;
    private executeBuild;
    private parseErrors;
    private parseWarnings;
    needsRebuild(functionName: string): Promise<boolean>;
    buildModified(): Promise<BuildResult[]>;
    getBuildHistory(): BuildResult[];
    getActiveBuildProcesses(): string[];
    cancelBuild(functionName: string): Promise<boolean>;
    cancelAllBuilds(): Promise<void>;
    getLambdaFunctions(): LambdaFunction[];
    private validateResults;
}
