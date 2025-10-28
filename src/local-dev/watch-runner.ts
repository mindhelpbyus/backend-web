import { FileWatcher, WatcherConfig, FileChangeEvent, BatchChangeEvent } from './file-watcher';
import { BuildManager, BuildConfig } from './build-manager';
import { BuildQueue, QueueConfig } from './build-queue';
import path from 'path';

export interface WatchRunnerConfig {
  rootDir: string;
  watcherConfig: Partial<WatcherConfig>;
  buildConfig: Partial<BuildConfig>;
  queueConfig: Partial<QueueConfig>;
}

export class WatchRunner {
  private config: WatchRunnerConfig;
  private fileWatcher: FileWatcher;
  private buildManager: BuildManager;
  private buildQueue: BuildQueue;
  private isRunning = false;

  constructor(config: WatchRunnerConfig) {
    this.config = config;
    
    // Initialize file watcher
    const watcherConfig: WatcherConfig = {
      rootDir: config.rootDir,
      watchPaths: ['src/lambdas'],
      ignorePatterns: [
        '**/node_modules/**',
        '**/dist/**',
        '**/*.d.ts',
        '**/*.js.map',
        '**/.git/**',
        '**/coverage/**',
        '**/*.log'
      ],
      debounceMs: 300,
      batchChanges: true,
      batchTimeoutMs: 1000,
      ...config.watcherConfig
    };

    this.fileWatcher = new FileWatcher(watcherConfig);

    // Initialize build manager
    const buildConfig: BuildConfig = {
      rootDir: config.rootDir,
      lambdaDirs: [],
      outputDir: 'dist',
      watchMode: true,
      parallelBuilds: true,
      maxParallelBuilds: 3,
      ...config.buildConfig
    };

    this.buildManager = new BuildManager(buildConfig);

    // Initialize build queue
    const queueConfig: QueueConfig = {
      maxConcurrentBuilds: 3,
      maxRetries: 2,
      retryDelayMs: 2000,
      priorityLevels: {
        high: 10,
        normal: 5,
        low: 1
      },
      ...config.queueConfig
    };

    this.buildQueue = new BuildQueue(queueConfig, this.buildManager);

    this.setupEventHandlers();
  }

  private setupEventHandlers(): void {
    // File watcher events
    this.fileWatcher.on('fileChange', (event: FileChangeEvent) => {
      this.handleFileChange(event);
    });

    this.fileWatcher.on('batchChange', (event: BatchChangeEvent) => {
      this.handleBatchChange(event);
    });

    this.fileWatcher.on('error', (error: Error) => {
      console.error('File watcher error:', error);
    });

    // Build queue events
    this.buildQueue.on('buildQueued', (build) => {
      console.log(`📋 Queued: ${build.functionName} (priority: ${build.priority})`);
    });

    this.buildQueue.on('buildStarted', (build) => {
      console.log(`🔨 Building: ${build.functionName}`);
    });

    this.buildQueue.on('buildCompleted', ({ queuedBuild, result }) => {
      if (result.success) {
        console.log(`✅ Completed: ${queuedBuild.functionName} in ${result.buildTime}ms`);
        if (result.warnings.length > 0) {
          console.log(`⚠️  Warnings: ${result.warnings.length}`);
        }
      }
    });

    this.buildQueue.on('buildFailed', ({ queuedBuild, result }) => {
      console.log(`❌ Failed: ${queuedBuild.functionName}`);
      console.log(`   Errors: ${result.errors.join(', ')}`);
    });

    this.buildQueue.on('buildRetry', ({ queuedBuild }) => {
      console.log(`🔄 Retrying: ${queuedBuild.functionName} (attempt ${queuedBuild.retryCount + 1})`);
    });

    this.buildQueue.on('queueEmpty', () => {
      console.log('📭 Build queue is empty, watching for changes...');
    });

    // Build manager events
    this.buildManager.on('buildComplete', (result) => {
      // Additional logging or processing if needed
    });
  }

  async start(): Promise<void> {
    if (this.isRunning) {
      console.log('Watch runner is already running');
      return;
    }

    console.log('🚀 Starting watch runner...');
    
    try {
      // Initialize build manager
      await this.buildManager.initialize();
      console.log('✅ Build manager initialized');

      // Start file watcher
      await this.fileWatcher.start();
      console.log('✅ File watcher started');

      this.isRunning = true;
      console.log('👀 Watching for file changes...');
      console.log(`   Watching: ${this.fileWatcher.getWatchedPaths().join(', ')}`);
      
      // Perform initial build of modified functions
      console.log('🔍 Checking for modified functions...');
      const modifiedResults = await this.buildManager.buildModified();
      
      if (modifiedResults.length > 0) {
        const successful = modifiedResults.filter(r => r.success).length;
        console.log(`📊 Initial build: ${successful}/${modifiedResults.length} functions built successfully`);
      } else {
        console.log('✅ All functions are up to date');
      }

    } catch (error) {
      console.error('Failed to start watch runner:', error);
      throw error;
    }
  }

  async stop(): Promise<void> {
    if (!this.isRunning) {
      return;
    }

    console.log('🛑 Stopping watch runner...');
    
    try {
      // Cancel all pending builds
      this.buildQueue.cancelAllBuilds();
      
      // Stop file watcher
      await this.fileWatcher.stop();
      console.log('✅ File watcher stopped');

      this.isRunning = false;
      console.log('✅ Watch runner stopped');

    } catch (error) {
      console.error('Error stopping watch runner:', error);
      throw error;
    }
  }

  private handleFileChange(event: FileChangeEvent): void {
    console.log(`📝 File ${event.type}: ${path.relative(this.config.rootDir, event.filePath)}`);
    
    // Determine priority based on file type
    let priority = this.buildQueue['config'].priorityLevels.normal;
    
    if (event.filePath.includes('/src/handler.') || event.filePath.includes('/src/index.')) {
      priority = this.buildQueue['config'].priorityLevels.high; // Main handler files
    } else if (event.filePath.includes('.test.') || event.filePath.includes('.spec.')) {
      priority = this.buildQueue['config'].priorityLevels.low; // Test files
    }

    this.buildQueue.addBuild(event.functionName, priority);
  }

  private handleBatchChange(event: BatchChangeEvent): void {
    console.log(`📦 Batch change: ${event.affectedFunctions.length} functions affected`);
    console.log(`   Functions: ${event.affectedFunctions.join(', ')}`);
    
    // Group changes by function and determine priority
    const functionPriorities = new Map<string, number>();
    
    for (const change of event.changes) {
      const currentPriority = functionPriorities.get(change.functionName) || 0;
      let priority = this.buildQueue['config'].priorityLevels.normal;
      
      if (change.filePath.includes('/src/handler.') || change.filePath.includes('/src/index.')) {
        priority = this.buildQueue['config'].priorityLevels.high;
      } else if (change.filePath.includes('.test.') || change.filePath.includes('.spec.')) {
        priority = this.buildQueue['config'].priorityLevels.low;
      }
      
      functionPriorities.set(change.functionName, Math.max(currentPriority, priority));
    }

    // Queue builds with appropriate priorities
    for (const [functionName, priority] of functionPriorities) {
      this.buildQueue.addBuild(functionName, priority);
    }
  }

  getStatus(): {
    isRunning: boolean;
    watcherRunning: boolean;
    queueStatus: ReturnType<BuildQueue['getQueueStatus']>;
    watchedPaths: string[];
  } {
    return {
      isRunning: this.isRunning,
      watcherRunning: this.fileWatcher.isRunning(),
      queueStatus: this.buildQueue.getQueueStatus(),
      watchedPaths: this.fileWatcher.getWatchedPaths()
    };
  }

  getBuildHistory(functionName?: string): ReturnType<BuildQueue['getBuildHistory']> {
    return this.buildQueue.getBuildHistory(functionName);
  }

  triggerBuild(functionName: string, priority?: number): string {
    console.log(`🔨 Manual build triggered for ${functionName}`);
    return this.buildQueue.addBuild(functionName, priority);
  }

  triggerBuildAll(priority?: number): string[] {
    console.log('🔨 Manual build triggered for all functions');
    const functions = this.buildManager.getLambdaFunctions();
    return this.buildQueue.addBulkBuilds(
      functions.map(f => f.name), 
      priority
    );
  }

  cancelBuild(buildId: string): boolean {
    return this.buildQueue.cancelBuild(buildId);
  }

  clearBuildHistory(functionName?: string): void {
    this.buildQueue.clearHistory(functionName);
  }
}