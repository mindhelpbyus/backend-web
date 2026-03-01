/**
 * Local Development Startup Orchestrator
 * Manages the complete startup sequence for the local development environment
 */
export interface ServiceConfig {
    name: string;
    command: string;
    args: string[];
    cwd?: string;
    env?: Record<string, string>;
    healthCheck: {
        url: string;
        timeout: number;
        retries: number;
        interval: number;
    };
    dependencies: string[];
    critical: boolean;
}
export interface StartupStatus {
    phase: 'initializing' | 'starting' | 'health-checking' | 'ready' | 'failed';
    services: Record<string, ServiceStatus>;
    startTime: Date;
    readyTime?: Date;
    errors: string[];
}
export interface ServiceStatus {
    name: string;
    status: 'pending' | 'starting' | 'running' | 'healthy' | 'failed' | 'stopped';
    pid?: number;
    startTime?: Date;
    healthyTime?: Date;
    error?: string;
    dependencies: string[];
    dependenciesMet: boolean;
}
export declare class StartupOrchestrator {
    private logger;
    private config;
    private services;
    private processes;
    private status;
    private samManager;
    private testDataSeeder;
    private buildManager;
    constructor();
    private initializeServices;
    private getLambdaDirectories;
    /**
     * Start the complete local development environment
     */
    start(): Promise<void>;
    /**
     * Stop all services
     */
    stop(): Promise<void>;
    /**
     * Restart the entire environment
     */
    restart(): Promise<void>;
    /**
     * Get current status
     */
    getStatus(): StartupStatus;
    private checkPrerequisites;
    private createDirectories;
    private startServicesInOrder;
    private startService;
    private performHealthChecks;
    private performServiceHealthCheck;
    private buildLambdas;
    private checkBuildOutput;
    private seedTestData;
    private validateTestData;
    private stopService;
    private stopDockerServices;
    private executeCommand;
    private displayReadyMessage;
}
