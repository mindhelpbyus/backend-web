import { WatcherConfig } from './file-watcher';
import { BuildConfig } from './build-manager';
import { BuildQueue, QueueConfig } from './build-queue';
export interface WatchRunnerConfig {
    rootDir: string;
    watcherConfig: Partial<WatcherConfig>;
    buildConfig: Partial<BuildConfig>;
    queueConfig: Partial<QueueConfig>;
}
export declare class WatchRunner {
    private config;
    private fileWatcher;
    private buildManager;
    private buildQueue;
    private isRunning;
    constructor(config: WatchRunnerConfig);
    private setupEventHandlers;
    start(): Promise<void>;
    stop(): Promise<void>;
    private handleFileChange;
    private handleBatchChange;
    getStatus(): {
        isRunning: boolean;
        watcherRunning: boolean;
        queueStatus: ReturnType<BuildQueue['getQueueStatus']>;
        watchedPaths: string[];
    };
    getBuildHistory(functionName?: string): ReturnType<BuildQueue['getBuildHistory']>;
    triggerBuild(functionName: string, priority?: number): string;
    triggerBuildAll(priority?: number): string[];
    cancelBuild(buildId: string): boolean;
    clearBuildHistory(functionName?: string): void;
}
