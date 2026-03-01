import { EventEmitter } from 'events';
import { BuildManager, BuildResult } from './build-manager';
export interface QueuedBuild {
    id: string;
    functionName: string;
    priority: number;
    timestamp: Date;
    retryCount: number;
    maxRetries: number;
}
export interface QueueConfig {
    maxConcurrentBuilds: number;
    maxRetries: number;
    retryDelayMs: number;
    priorityLevels: {
        high: number;
        normal: number;
        low: number;
    };
}
export declare class BuildQueue extends EventEmitter {
    private config;
    private buildManager;
    private queue;
    private activeBuilds;
    private buildHistory;
    private isProcessing;
    constructor(config: QueueConfig, buildManager: BuildManager);
    addBuild(functionName: string, priority?: number): string;
    addBulkBuilds(functionNames: string[], priority?: number): string[];
    private insertByPriority;
    private processQueue;
    private startBuild;
    private handleBuildComplete;
    private handleBuildFailure;
    private handleBuildError;
    cancelBuild(buildId: string): boolean;
    cancelAllBuilds(): void;
    getQueueStatus(): {
        queued: number;
        active: number;
        queuedBuilds: QueuedBuild[];
        activeBuilds: QueuedBuild[];
    };
    getBuildHistory(functionName?: string): BuildResult[];
    clearHistory(functionName?: string): void;
    private generateBuildId;
    private sleep;
    isQueueEmpty(): boolean;
    getEstimatedWaitTime(functionName: string): number;
    private calculateAverageBuildTime;
}
