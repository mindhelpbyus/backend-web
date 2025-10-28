/**
 * Hot Swap Service
 * Manages hot-swapping of Lambda functions in local development
 */

import { EventEmitter } from 'events';
import { BuildManager, BuildResult } from './build-manager';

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

export class HotSwapService extends EventEmitter {
  private buildManager: BuildManager;
  private status: HotSwapStatus;
  private swapHistory: Array<{
    timestamp: Date;
    functionName: string;
    success: boolean;
    duration: number;
  }>;

  constructor(buildManager: BuildManager) {
    super();
    this.buildManager = buildManager;
    this.status = { status: 'ready' };
    this.swapHistory = [];

    // Listen to build manager events
    this.buildManager.on('buildStart', this.handleBuildStart.bind(this));
    this.buildManager.on('buildComplete', this.handleBuildComplete.bind(this));
    this.buildManager.on('buildError', this.handleBuildError.bind(this));
  }

  public async triggerHotSwap(functionName?: string): Promise<HotSwapResult> {
    const startTime = Date.now();

    try {
      this.updateStatus('building', functionName, 'Starting hot swap...');

      let buildResults: BuildResult[];
      
      if (functionName) {
        // Build specific function
        const result = await this.buildManager.buildFunction(functionName);
        buildResults = [result];
      } else {
        // Build all functions
        buildResults = await this.buildManager.buildAll();
      }

      const buildTime = Date.now() - startTime;

      // Check if build was successful
      const failedBuilds = buildResults.filter(r => !r.success);
      if (failedBuilds.length > 0) {
        const errorMessage = `Build failed for ${failedBuilds.length} function(s): ${failedBuilds.map(f => f.functionName).join(', ')}`;
        this.updateStatus('error', functionName, errorMessage);
        
        return {
          success: false,
          functionName,
          buildTime,
          message: errorMessage,
          error: failedBuilds[0].errors.join('; ')
        };
      }

      // Deploy the functions (simulate deployment)
      this.updateStatus('deploying', functionName, 'Deploying functions...');
      
      const deployStartTime = Date.now();
      await this.deployFunctions(buildResults);
      const deployTime = Date.now() - deployStartTime;

      const totalTime = Date.now() - startTime;

      // Update status and history
      this.updateStatus('ready', undefined, 'Hot swap completed successfully');
      this.addToHistory(functionName || 'all', true, totalTime);

      return {
        success: true,
        functionName,
        buildTime,
        deployTime,
        message: `Hot swap completed successfully in ${totalTime}ms`
      };

    } catch (error) {
      const totalTime = Date.now() - startTime;
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      
      this.updateStatus('error', functionName, errorMessage);
      this.addToHistory(functionName || 'all', false, totalTime);

      return {
        success: false,
        functionName,
        message: 'Hot swap failed',
        error: errorMessage
      };
    }
  }

  public async getStatus(): Promise<HotSwapStatus> {
    return { ...this.status };
  }

  public getSwapHistory(): Array<{
    timestamp: Date;
    functionName: string;
    success: boolean;
    duration: number;
  }> {
    return [...this.swapHistory];
  }

  public async enableWatchMode(): Promise<void> {
    // Enable file watching for automatic hot swaps
    this.buildManager.watchForChanges();
    this.emit('watchModeEnabled');
  }

  public async disableWatchMode(): Promise<void> {
    // Disable file watching
    this.buildManager.stopWatching();
    this.emit('watchModeDisabled');
  }

  private updateStatus(status: HotSwapStatus['status'], functionName?: string, message?: string): void {
    this.status = {
      status,
      lastSwap: status === 'ready' ? new Date() : this.status.lastSwap,
      currentFunction: functionName,
      message,
      error: status === 'error' ? message : undefined
    };

    this.emit('statusChanged', this.status);
  }

  private addToHistory(functionName: string, success: boolean, duration: number): void {
    this.swapHistory.unshift({
      timestamp: new Date(),
      functionName,
      success,
      duration
    });

    // Keep only last 50 entries
    if (this.swapHistory.length > 50) {
      this.swapHistory = this.swapHistory.slice(0, 50);
    }

    this.emit('historyUpdated', this.swapHistory);
  }

  private handleBuildStart(functionName: string): void {
    this.updateStatus('building', functionName, `Building ${functionName}...`);
  }

  private handleBuildComplete(result: BuildResult): void {
    if (result.success) {
      this.emit('buildSuccess', result);
    } else {
      this.handleBuildError(result);
    }
  }

  private handleBuildError(result: BuildResult): void {
    this.updateStatus('error', result.functionName, `Build failed: ${result.errors.join('; ')}`);
    this.emit('buildError', result);
  }

  private async deployFunctions(buildResults: BuildResult[]): Promise<void> {
    // Simulate deployment process
    // In a real implementation, this would:
    // 1. Update SAM Local with new function code
    // 2. Restart affected Lambda functions
    // 3. Update API Gateway routes if needed
    // 4. Invalidate any caches

    for (const result of buildResults) {
      if (result.success) {
        // Simulate deployment delay
        await new Promise(resolve => setTimeout(resolve, 100));
        
        // Emit deployment events
        this.emit('functionDeployed', {
          functionName: result.functionName,
          buildTime: result.buildTime,
          timestamp: new Date()
        });
      }
    }

    // Simulate final deployment steps
    await new Promise(resolve => setTimeout(resolve, 200));
    
    this.emit('deploymentComplete', {
      functionsDeployed: buildResults.filter(r => r.success).length,
      totalFunctions: buildResults.length,
      timestamp: new Date()
    });
  }

  public async restartFunction(functionName: string): Promise<void> {
    // Restart a specific function without rebuilding
    this.emit('functionRestarted', {
      functionName,
      timestamp: new Date()
    });
  }

  public async restartAllFunctions(): Promise<void> {
    // Restart all functions without rebuilding
    this.emit('allFunctionsRestarted', {
      timestamp: new Date()
    });
  }

  public async rollbackFunction(functionName: string): Promise<HotSwapResult> {
    try {
      // Simulate rollback to previous version
      this.updateStatus('deploying', functionName, 'Rolling back function...');
      
      await new Promise(resolve => setTimeout(resolve, 500));
      
      this.updateStatus('ready', undefined, 'Rollback completed');
      
      return {
        success: true,
        functionName,
        message: `Function ${functionName} rolled back successfully`
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Rollback failed';
      this.updateStatus('error', functionName, errorMessage);
      
      return {
        success: false,
        functionName,
        message: 'Rollback failed',
        error: errorMessage
      };
    }
  }

  public getMetrics(): {
    totalSwaps: number;
    successfulSwaps: number;
    failedSwaps: number;
    averageSwapTime: number;
    lastSwapTime?: Date;
  } {
    const totalSwaps = this.swapHistory.length;
    const successfulSwaps = this.swapHistory.filter(h => h.success).length;
    const failedSwaps = totalSwaps - successfulSwaps;
    
    const averageSwapTime = totalSwaps > 0 
      ? this.swapHistory.reduce((sum, h) => sum + h.duration, 0) / totalSwaps 
      : 0;

    return {
      totalSwaps,
      successfulSwaps,
      failedSwaps,
      averageSwapTime,
      lastSwapTime: this.status.lastSwap
    };
  }
}