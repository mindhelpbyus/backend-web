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

export class BuildQueue extends EventEmitter {
  private config: QueueConfig;
  private buildManager: BuildManager;
  private queue: QueuedBuild[] = [];
  private activeBuilds: Map<string, QueuedBuild> = new Map();
  private buildHistory: Map<string, BuildResult[]> = new Map();
  private isProcessing = false;

  constructor(config: QueueConfig, buildManager: BuildManager) {
    super();
    this.config = config;
    this.buildManager = buildManager;
    
    // Listen to build completion events
    this.buildManager.on('buildComplete', (result: BuildResult) => {
      this.handleBuildComplete(result);
    });
  }

  addBuild(functionName: string, priority: number = this.config.priorityLevels.normal): string {
    const id = this.generateBuildId();
    const queuedBuild: QueuedBuild = {
      id,
      functionName,
      priority,
      timestamp: new Date(),
      retryCount: 0,
      maxRetries: this.config.maxRetries
    };

    // Remove any existing builds for the same function (replace with newer)
    this.queue = this.queue.filter(build => build.functionName !== functionName);
    
    // Insert in priority order
    this.insertByPriority(queuedBuild);
    
    console.log(`Queued build for ${functionName} (priority: ${priority}, queue size: ${this.queue.length})`);
    this.emit('buildQueued', queuedBuild);
    
    // Start processing if not already running
    if (!this.isProcessing) {
      this.processQueue();
    }
    
    return id;
  }

  addBulkBuilds(functionNames: string[], priority: number = this.config.priorityLevels.normal): string[] {
    const ids: string[] = [];
    
    for (const functionName of functionNames) {
      const id = this.addBuild(functionName, priority);
      ids.push(id);
    }
    
    return ids;
  }

  private insertByPriority(queuedBuild: QueuedBuild): void {
    let inserted = false;
    
    for (let i = 0; i < this.queue.length; i++) {
      if (queuedBuild.priority > this.queue[i].priority) {
        this.queue.splice(i, 0, queuedBuild);
        inserted = true;
        break;
      }
    }
    
    if (!inserted) {
      this.queue.push(queuedBuild);
    }
  }

  private async processQueue(): Promise<void> {
    if (this.isProcessing) {
      return;
    }

    this.isProcessing = true;
    console.log('Starting build queue processing...');

    while (this.queue.length > 0 || this.activeBuilds.size > 0) {
      // Start new builds if we have capacity
      while (this.queue.length > 0 && this.activeBuilds.size < this.config.maxConcurrentBuilds) {
        const queuedBuild = this.queue.shift()!;
        await this.startBuild(queuedBuild);
      }

      // Wait a bit before checking again
      if (this.activeBuilds.size > 0) {
        await this.sleep(100);
      }
    }

    this.isProcessing = false;
    console.log('Build queue processing completed');
    this.emit('queueEmpty');
  }

  private async startBuild(queuedBuild: QueuedBuild): Promise<void> {
    console.log(`Starting build for ${queuedBuild.functionName} (attempt ${queuedBuild.retryCount + 1})`);
    
    this.activeBuilds.set(queuedBuild.id, queuedBuild);
    this.emit('buildStarted', queuedBuild);

    try {
      // Start the build (non-blocking)
      this.buildManager.buildFunction(queuedBuild.functionName);
    } catch (error) {
      console.error(`Failed to start build for ${queuedBuild.functionName}:`, error);
      this.activeBuilds.delete(queuedBuild.id);
      this.handleBuildError(queuedBuild, error as Error);
    }
  }

  private handleBuildComplete(result: BuildResult): void {
    // Find the corresponding queued build
    const queuedBuild = Array.from(this.activeBuilds.values())
      .find(build => build.functionName === result.functionName);

    if (!queuedBuild) {
      return; // Build not from queue
    }

    this.activeBuilds.delete(queuedBuild.id);
    
    // Store build history
    if (!this.buildHistory.has(result.functionName)) {
      this.buildHistory.set(result.functionName, []);
    }
    this.buildHistory.get(result.functionName)!.push(result);

    if (result.success) {
      console.log(`✅ Queue build completed for ${result.functionName}`);
      this.emit('buildCompleted', { queuedBuild, result });
    } else {
      console.log(`❌ Queue build failed for ${result.functionName}`);
      this.handleBuildFailure(queuedBuild, result);
    }
  }

  private async handleBuildFailure(queuedBuild: QueuedBuild, result: BuildResult): Promise<void> {
    if (queuedBuild.retryCount < queuedBuild.maxRetries) {
      // Retry the build
      queuedBuild.retryCount++;
      queuedBuild.timestamp = new Date();
      
      console.log(`Retrying build for ${queuedBuild.functionName} (attempt ${queuedBuild.retryCount + 1}/${queuedBuild.maxRetries + 1})`);
      
      // Add delay before retry
      setTimeout(() => {
        this.insertByPriority(queuedBuild);
      }, this.config.retryDelayMs);
      
      this.emit('buildRetry', { queuedBuild, result });
    } else {
      console.log(`❌ Build failed permanently for ${queuedBuild.functionName} after ${queuedBuild.maxRetries} retries`);
      this.emit('buildFailed', { queuedBuild, result });
    }
  }

  private handleBuildError(queuedBuild: QueuedBuild, error: Error): void {
    const result: BuildResult = {
      success: false,
      functionName: queuedBuild.functionName,
      buildTime: 0,
      errors: [error.message],
      warnings: [],
      timestamp: new Date()
    };

    this.handleBuildFailure(queuedBuild, result);
  }

  cancelBuild(buildId: string): boolean {
    // Remove from queue
    const queueIndex = this.queue.findIndex(build => build.id === buildId);
    if (queueIndex >= 0) {
      const cancelled = this.queue.splice(queueIndex, 1)[0];
      console.log(`Cancelled queued build for ${cancelled.functionName}`);
      this.emit('buildCancelled', cancelled);
      return true;
    }

    // Cancel active build
    const activeBuild = this.activeBuilds.get(buildId);
    if (activeBuild) {
      this.buildManager.cancelBuild(activeBuild.functionName);
      this.activeBuilds.delete(buildId);
      console.log(`Cancelled active build for ${activeBuild.functionName}`);
      this.emit('buildCancelled', activeBuild);
      return true;
    }

    return false;
  }

  cancelAllBuilds(): void {
    // Cancel queued builds
    const queuedBuilds = [...this.queue];
    this.queue = [];
    queuedBuilds.forEach(build => this.emit('buildCancelled', build));

    // Cancel active builds
    const activeBuilds = Array.from(this.activeBuilds.values());
    this.buildManager.cancelAllBuilds();
    this.activeBuilds.clear();
    activeBuilds.forEach(build => this.emit('buildCancelled', build));

    console.log(`Cancelled ${queuedBuilds.length + activeBuilds.length} builds`);
  }

  getQueueStatus(): {
    queued: number;
    active: number;
    queuedBuilds: QueuedBuild[];
    activeBuilds: QueuedBuild[];
  } {
    return {
      queued: this.queue.length,
      active: this.activeBuilds.size,
      queuedBuilds: [...this.queue],
      activeBuilds: Array.from(this.activeBuilds.values())
    };
  }

  getBuildHistory(functionName?: string): BuildResult[] {
    if (functionName) {
      return this.buildHistory.get(functionName) || [];
    }

    const allHistory: BuildResult[] = [];
    for (const history of this.buildHistory.values()) {
      allHistory.push(...history);
    }

    return allHistory.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
  }

  clearHistory(functionName?: string): void {
    if (functionName) {
      this.buildHistory.delete(functionName);
    } else {
      this.buildHistory.clear();
    }
  }

  private generateBuildId(): string {
    return `build_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  isQueueEmpty(): boolean {
    return this.queue.length === 0 && this.activeBuilds.size === 0;
  }

  getEstimatedWaitTime(functionName: string): number {
    const position = this.queue.findIndex(build => build.functionName === functionName);
    if (position === -1) {
      return 0; // Not in queue
    }

    // Estimate based on average build time and queue position
    const avgBuildTime = this.calculateAverageBuildTime();
    const buildsAhead = position;
    const concurrentBuilds = Math.min(this.config.maxConcurrentBuilds, buildsAhead + 1);
    
    return Math.ceil((buildsAhead * avgBuildTime) / concurrentBuilds);
  }

  private calculateAverageBuildTime(): number {
    const allHistory = this.getBuildHistory();
    if (allHistory.length === 0) {
      return 5000; // Default 5 seconds
    }

    const recentHistory = allHistory.slice(0, 20); // Last 20 builds
    const totalTime = recentHistory.reduce((sum, result) => sum + result.buildTime, 0);
    return totalTime / recentHistory.length;
  }
}