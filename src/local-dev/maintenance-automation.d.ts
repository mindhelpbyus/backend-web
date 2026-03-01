#!/usr/bin/env ts-node
/**
 * Maintenance Automation System
 * Provides automated cleanup, maintenance, and optimization tasks
 */
interface MaintenanceConfig {
    enabled: boolean;
    schedule: {
        daily: string[];
        weekly: string[];
        monthly: string[];
    };
    cleanup: {
        logs: {
            enabled: boolean;
            retentionDays: number;
            maxSizeMB: number;
        };
        metrics: {
            enabled: boolean;
            retentionDays: number;
        };
        builds: {
            enabled: boolean;
            retentionDays: number;
        };
        docker: {
            enabled: boolean;
            cleanImages: boolean;
            cleanVolumes: boolean;
            cleanNetworks: boolean;
        };
        temp: {
            enabled: boolean;
            directories: string[];
        };
    };
    optimization: {
        enabled: boolean;
        compressLogs: boolean;
        optimizeImages: boolean;
        defragmentDatabase: boolean;
    };
    monitoring: {
        enabled: boolean;
        diskSpaceThreshold: number;
        memoryThreshold: number;
    };
}
interface MaintenanceTask {
    name: string;
    description: string;
    category: 'cleanup' | 'optimization' | 'monitoring' | 'backup';
    frequency: 'daily' | 'weekly' | 'monthly' | 'manual';
    enabled: boolean;
    lastRun?: Date;
    nextRun?: Date;
    execute: () => Promise<MaintenanceResult>;
}
interface MaintenanceResult {
    success: boolean;
    message: string;
    details?: any;
    duration: number;
    bytesFreed?: number;
    filesProcessed?: number;
    error?: string;
}
interface MaintenanceReport {
    timestamp: Date;
    tasksRun: number;
    tasksSuccessful: number;
    tasksFailed: number;
    totalDuration: number;
    totalBytesFreed: number;
    results: {
        [taskName: string]: MaintenanceResult;
    };
    recommendations: string[];
}
export declare class MaintenanceAutomation {
    private config;
    private appConfig;
    private tasks;
    private isRunning;
    private schedulerInterval?;
    constructor(config?: Partial<MaintenanceConfig>);
    /**
     * Initialize maintenance tasks
     */
    private initializeTasks;
    /**
     * Start maintenance automation
     */
    start(): void;
    /**
     * Stop maintenance automation
     */
    stop(): void;
    /**
     * Run scheduled tasks
     */
    private runScheduledTasks;
    /**
     * Run specific maintenance tasks
     */
    runTasks(taskNames: string[]): Promise<MaintenanceReport>;
    /**
     * Clean up log files
     */
    private cleanupLogs;
    /**
     * Clean up metric files
     */
    private cleanupMetrics;
    /**
     * Clean up build artifacts
     */
    private cleanupBuilds;
    /**
     * Clean up Docker resources
     */
    private cleanupDocker;
    /**
     * Clean up temporary files
     */
    private cleanupTemp;
    /**
     * Optimize log files
     */
    private optimizeLogs;
    /**
     * Optimize database
     */
    private optimizeDatabase;
    /**
     * Monitor system resources
     */
    private monitorResources;
    /**
     * Clean directory recursively
     */
    private cleanDirectory;
    /**
     * Execute shell command
     */
    private executeCommand;
    /**
     * Parse disk usage from df output
     */
    private parseDiskUsage;
    /**
     * Parse memory usage from free output
     */
    private parseMemoryUsage;
    /**
     * Calculate days since date
     */
    private daysSince;
    /**
     * Generate recommendations based on maintenance results
     */
    private generateRecommendations;
    /**
     * Get maintenance statistics
     */
    getStats(): any;
    /**
     * Run maintenance tasks manually
     */
    runManualMaintenance(taskNames?: string[]): Promise<MaintenanceReport>;
}
export { MaintenanceAutomation, MaintenanceConfig, MaintenanceTask, MaintenanceResult, MaintenanceReport };
