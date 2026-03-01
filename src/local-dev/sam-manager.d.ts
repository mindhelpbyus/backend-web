export interface SAMConfig {
    templatePath: string;
    port: number;
    debugPort?: number;
    envVarsFile?: string;
    dockerNetwork?: string;
}
export interface SAMStatus {
    isRunning: boolean;
    pid?: number;
    port: number;
    startTime?: Date;
    functions: string[];
    errors: string[];
}
export interface FunctionDeployment {
    functionName: string;
    success: boolean;
    error?: string;
    deployTime: number;
}
export declare class SAMLocalManager {
    private config;
    private process;
    private logger;
    private startTime;
    private functions;
    constructor(config?: Partial<SAMConfig>);
    /**
     * Start SAM Local API Gateway
     */
    start(): Promise<void>;
    /**
     * Stop SAM Local
     */
    stop(): Promise<void>;
    /**
     * Restart SAM Local
     */
    restart(): Promise<void>;
    /**
     * Deploy a specific function (for hot-swap)
     */
    deployFunction(functionName: string): Promise<FunctionDeployment>;
    /**
     * Get SAM Local status
     */
    getStatus(): Promise<SAMStatus>;
    /**
     * Check if SAM Local is healthy
     */
    isHealthy(): Promise<boolean>;
    /**
     * Get function logs
     */
    getFunctionLogs(functionName: string, lines?: number): Promise<string[]>;
    /**
     * Invoke a function directly
     */
    invokeFunction(functionName: string, payload: any): Promise<any>;
    /**
     * Get configuration
     */
    getConfig(): SAMConfig;
    /**
     * Update configuration
     */
    updateConfig(newConfig: Partial<SAMConfig>): void;
}
export declare const samManager: SAMLocalManager;
