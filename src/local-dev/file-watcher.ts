import { watch, FSWatcher } from 'chokidar';
import { EventEmitter } from 'events';
import path from 'path';
import { promises as fs } from 'fs';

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

export class FileWatcher extends EventEmitter {
  private config: WatcherConfig;
  private watcher: FSWatcher | null = null;
  private debounceTimers: Map<string, NodeJS.Timeout> = new Map();
  private pendingChanges: Map<string, FileChangeEvent[]> = new Map();
  private batchTimer: NodeJS.Timeout | null = null;
  private isWatching = false;

  constructor(config: WatcherConfig) {
    super();
    this.config = config;
  }

  async start(): Promise<void> {
    if (this.isWatching) {
      console.log('File watcher is already running');
      return;
    }

    console.log('Starting file watcher...');
    
    // Validate watch paths exist
    for (const watchPath of this.config.watchPaths) {
      const fullPath = path.resolve(this.config.rootDir, watchPath);
      try {
        await fs.access(fullPath);
      } catch (error) {
        console.warn(`Watch path does not exist: ${fullPath}`);
      }
    }

    const watchPaths = this.config.watchPaths.map(p => 
      path.resolve(this.config.rootDir, p)
    );

    this.watcher = watch(watchPaths, {
      ignored: this.config.ignorePatterns,
      ignoreInitial: true,
      persistent: true,
      depth: 10,
      awaitWriteFinish: {
        stabilityThreshold: 100,
        pollInterval: 50
      }
    });

    this.watcher.on('add', (filePath) => this.handleFileChange('add', filePath));
    this.watcher.on('change', (filePath) => this.handleFileChange('change', filePath));
    this.watcher.on('unlink', (filePath) => this.handleFileChange('unlink', filePath));

    this.watcher.on('error', (error) => {
      console.error('File watcher error:', error);
      this.emit('error', error);
    });

    this.watcher.on('ready', () => {
      console.log('File watcher is ready');
      this.isWatching = true;
      this.emit('ready');
    });

    // Wait for watcher to be ready
    await new Promise<void>((resolve) => {
      this.once('ready', resolve);
    });
  }

  async stop(): Promise<void> {
    if (!this.isWatching) {
      return;
    }

    console.log('Stopping file watcher...');
    
    // Clear all timers
    this.debounceTimers.forEach(timer => clearTimeout(timer));
    this.debounceTimers.clear();
    
    if (this.batchTimer) {
      clearTimeout(this.batchTimer);
      this.batchTimer = null;
    }

    if (this.watcher) {
      await this.watcher.close();
      this.watcher = null;
    }

    this.isWatching = false;
    this.emit('stopped');
  }

  private handleFileChange(type: 'add' | 'change' | 'unlink', filePath: string): void {
    const functionName = this.extractFunctionName(filePath);
    if (!functionName) {
      return; // Not a Lambda function file
    }

    const changeEvent: FileChangeEvent = {
      type,
      filePath,
      functionName,
      timestamp: new Date()
    };

    if (this.config.batchChanges) {
      this.handleBatchedChange(changeEvent);
    } else {
      this.handleDebouncedChange(changeEvent);
    }
  }

  private handleDebouncedChange(changeEvent: FileChangeEvent): void {
    const { functionName } = changeEvent;
    
    // Clear existing timer for this function
    const existingTimer = this.debounceTimers.get(functionName);
    if (existingTimer) {
      clearTimeout(existingTimer);
    }

    // Set new debounce timer
    const timer = setTimeout(() => {
      this.debounceTimers.delete(functionName);
      this.emit('fileChange', changeEvent);
    }, this.config.debounceMs);

    this.debounceTimers.set(functionName, timer);
  }

  private handleBatchedChange(changeEvent: FileChangeEvent): void {
    const { functionName } = changeEvent;
    
    // Add to pending changes
    if (!this.pendingChanges.has(functionName)) {
      this.pendingChanges.set(functionName, []);
    }
    this.pendingChanges.get(functionName)!.push(changeEvent);

    // Reset batch timer
    if (this.batchTimer) {
      clearTimeout(this.batchTimer);
    }

    this.batchTimer = setTimeout(() => {
      this.processBatchedChanges();
    }, this.config.batchTimeoutMs);
  }

  private processBatchedChanges(): void {
    if (this.pendingChanges.size === 0) {
      return;
    }

    const allChanges: FileChangeEvent[] = [];
    const affectedFunctions: string[] = [];

    for (const [functionName, changes] of this.pendingChanges) {
      allChanges.push(...changes);
      affectedFunctions.push(functionName);
    }

    const batchEvent: BatchChangeEvent = {
      changes: allChanges,
      affectedFunctions: [...new Set(affectedFunctions)], // Remove duplicates
      timestamp: new Date()
    };

    // Clear pending changes
    this.pendingChanges.clear();
    this.batchTimer = null;

    this.emit('batchChange', batchEvent);
  }

  private extractFunctionName(filePath: string): string | null {
    // Extract function name from path like: /path/to/src/lambdas/function-name/src/handler.ts
    const relativePath = path.relative(this.config.rootDir, filePath);
    const pathParts = relativePath.split(path.sep);
    
    // Look for src/lambdas/function-name pattern
    const lambdasIndex = pathParts.findIndex(part => part === 'lambdas');
    if (lambdasIndex >= 0 && lambdasIndex + 1 < pathParts.length) {
      return pathParts[lambdasIndex + 1];
    }

    return null;
  }

  getWatchedPaths(): string[] {
    return this.config.watchPaths.map(p => 
      path.resolve(this.config.rootDir, p)
    );
  }

  isRunning(): boolean {
    return this.isWatching;
  }

  getPendingChanges(): Map<string, FileChangeEvent[]> {
    return new Map(this.pendingChanges);
  }

  clearPendingChanges(): void {
    this.pendingChanges.clear();
    if (this.batchTimer) {
      clearTimeout(this.batchTimer);
      this.batchTimer = null;
    }
  }
}