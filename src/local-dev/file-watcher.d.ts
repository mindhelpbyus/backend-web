import { EventEmitter } from 'events';
export interface WatcherConfig {
    rootDir: string;
    watchPaths: string[];
    ignorePatterns: string[];
    debounceMs: number;
    batchChanges: boolean;
    batchTimeoutMs: number;
}
export interface FileChangeEvent {
    type: 'add' | 'change' | 'unlink';
    filePath: string;
    functionName: string;
    timestamp: Date;
}
export interface BatchChangeEvent {
    changes: FileChangeEvent[];
    affectedFunctions: string[];
    timestamp: Date;
}
export declare class FileWatcher extends EventEmitter {
    private config;
    private watcher;
    private debounceTimers;
    private pendingChanges;
    private batchTimer;
    private isWatching;
    constructor(config: WatcherConfig);
    start(): Promise<void>;
    stop(): Promise<void>;
    private handleFileChange;
    private handleDebouncedChange;
    private handleBatchedChange;
    private processBatchedChanges;
    private extractFunctionName;
    getWatchedPaths(): string[];
    isRunning(): boolean;
    getPendingChanges(): Map<string, FileChangeEvent[]>;
    clearPendingChanges(): void;
}
