/**
 * Hot Swap Service
 * Manages hot-swapping of Lambda functions in local development
 */
import { EventEmitter } from 'events';
import { BuildManager } from './build-manager';
export interface HotSwapStatus {
    status: 'ready' | 'building' | 'deploying' | 'error';
    lastSwap?: Date;
    currentFunction?: string;
    message?: string;
    error?: string;
}
export interface HotSwapResult {
    success: boolean;
    functionName?: string;
    buildTime?: number;
    deployTime?: number;
    message: string;
    error?: string;
}
export declare class HotSwapService extends EventEmitter {
    private buildManager;
    private status;
    private swapHistory;
    constructor(buildManager: BuildManager);
    triggerHotSwap(functionName?: string): Promise<HotSwapResult>;
    getStatus(): Promise<HotSwapStatus>;
    getSwapHistory(): Array<{
        timestamp: Date;
        functionName: string;
        success: boolean;
        duration: number;
    }>;
    enableWatchMode(): Promise<void>;
    disableWatchMode(): Promise<void>;
    private updateStatus;
    private addToHistory;
    private handleBuildStart;
    private handleBuildComplete;
    private handleBuildError;
    private deployFunctions;
    restartFunction(functionName: string): Promise<void>;
    restartAllFunctions(): Promise<void>;
    rollbackFunction(functionName: string): Promise<HotSwapResult>;
    getMetrics(): {
        totalSwaps: number;
        successfulSwaps: number;
        failedSwaps: number;
        averageSwapTime: number;
        lastSwapTime?: Date;
    };
}
