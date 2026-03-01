"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.WatchRunner = void 0;
const file_watcher_1 = require("./file-watcher");
const build_manager_1 = require("./build-manager");
const build_queue_1 = require("./build-queue");
const path_1 = __importDefault(require("path"));
class WatchRunner {
    constructor(config) {
        this.isRunning = false;
        this.config = config;
        // Initialize file watcher
        const watcherConfig = {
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
        this.fileWatcher = new file_watcher_1.FileWatcher(watcherConfig);
        // Initialize build manager
        const buildConfig = {
            rootDir: config.rootDir,
            lambdaDirs: [],
            outputDir: 'dist',
            watchMode: true,
            parallelBuilds: true,
            maxParallelBuilds: 3,
            ...config.buildConfig
        };
        this.buildManager = new build_manager_1.BuildManager(buildConfig);
        // Initialize build queue
        const queueConfig = {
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
        this.buildQueue = new build_queue_1.BuildQueue(queueConfig, this.buildManager);
        this.setupEventHandlers();
    }
    setupEventHandlers() {
        // File watcher events
        this.fileWatcher.on('fileChange', (event) => {
            this.handleFileChange(event);
        });
        this.fileWatcher.on('batchChange', (event) => {
            this.handleBatchChange(event);
        });
        this.fileWatcher.on('error', (error) => {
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
    async start() {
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
            }
            else {
                console.log('✅ All functions are up to date');
            }
        }
        catch (error) {
            console.error('Failed to start watch runner:', error);
            throw error;
        }
    }
    async stop() {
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
        }
        catch (error) {
            console.error('Error stopping watch runner:', error);
            throw error;
        }
    }
    handleFileChange(event) {
        console.log(`📝 File ${event.type}: ${path_1.default.relative(this.config.rootDir, event.filePath)}`);
        // Determine priority based on file type
        let priority = this.buildQueue['config'].priorityLevels.normal;
        if (event.filePath.includes('/src/handler.') || event.filePath.includes('/src/index.')) {
            priority = this.buildQueue['config'].priorityLevels.high; // Main handler files
        }
        else if (event.filePath.includes('.test.') || event.filePath.includes('.spec.')) {
            priority = this.buildQueue['config'].priorityLevels.low; // Test files
        }
        this.buildQueue.addBuild(event.functionName, priority);
    }
    handleBatchChange(event) {
        console.log(`📦 Batch change: ${event.affectedFunctions.length} functions affected`);
        console.log(`   Functions: ${event.affectedFunctions.join(', ')}`);
        // Group changes by function and determine priority
        const functionPriorities = new Map();
        for (const change of event.changes) {
            const currentPriority = functionPriorities.get(change.functionName) || 0;
            let priority = this.buildQueue['config'].priorityLevels.normal;
            if (change.filePath.includes('/src/handler.') || change.filePath.includes('/src/index.')) {
                priority = this.buildQueue['config'].priorityLevels.high;
            }
            else if (change.filePath.includes('.test.') || change.filePath.includes('.spec.')) {
                priority = this.buildQueue['config'].priorityLevels.low;
            }
            functionPriorities.set(change.functionName, Math.max(currentPriority, priority));
        }
        // Queue builds with appropriate priorities
        for (const [functionName, priority] of functionPriorities) {
            this.buildQueue.addBuild(functionName, priority);
        }
    }
    getStatus() {
        return {
            isRunning: this.isRunning,
            watcherRunning: this.fileWatcher.isRunning(),
            queueStatus: this.buildQueue.getQueueStatus(),
            watchedPaths: this.fileWatcher.getWatchedPaths()
        };
    }
    getBuildHistory(functionName) {
        return this.buildQueue.getBuildHistory(functionName);
    }
    triggerBuild(functionName, priority) {
        console.log(`🔨 Manual build triggered for ${functionName}`);
        return this.buildQueue.addBuild(functionName, priority);
    }
    triggerBuildAll(priority) {
        console.log('🔨 Manual build triggered for all functions');
        const functions = this.buildManager.getLambdaFunctions();
        return this.buildQueue.addBulkBuilds(functions.map(f => f.name), priority);
    }
    cancelBuild(buildId) {
        return this.buildQueue.cancelBuild(buildId);
    }
    clearBuildHistory(functionName) {
        this.buildQueue.clearHistory(functionName);
    }
}
exports.WatchRunner = WatchRunner;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoid2F0Y2gtcnVubmVyLmpzIiwic291cmNlUm9vdCI6IiIsInNvdXJjZXMiOlsid2F0Y2gtcnVubmVyLnRzIl0sIm5hbWVzIjpbXSwibWFwcGluZ3MiOiI7Ozs7OztBQUFBLGlEQUErRjtBQUMvRixtREFBNEQ7QUFDNUQsK0NBQXdEO0FBQ3hELGdEQUF3QjtBQVN4QixNQUFhLFdBQVc7SUFPdEIsWUFBWSxNQUF5QjtRQUY3QixjQUFTLEdBQUcsS0FBSyxDQUFDO1FBR3hCLElBQUksQ0FBQyxNQUFNLEdBQUcsTUFBTSxDQUFDO1FBRXJCLDBCQUEwQjtRQUMxQixNQUFNLGFBQWEsR0FBa0I7WUFDbkMsT0FBTyxFQUFFLE1BQU0sQ0FBQyxPQUFPO1lBQ3ZCLFVBQVUsRUFBRSxDQUFDLGFBQWEsQ0FBQztZQUMzQixjQUFjLEVBQUU7Z0JBQ2Qsb0JBQW9CO2dCQUNwQixZQUFZO2dCQUNaLFdBQVc7Z0JBQ1gsYUFBYTtnQkFDYixZQUFZO2dCQUNaLGdCQUFnQjtnQkFDaEIsVUFBVTthQUNYO1lBQ0QsVUFBVSxFQUFFLEdBQUc7WUFDZixZQUFZLEVBQUUsSUFBSTtZQUNsQixjQUFjLEVBQUUsSUFBSTtZQUNwQixHQUFHLE1BQU0sQ0FBQyxhQUFhO1NBQ3hCLENBQUM7UUFFRixJQUFJLENBQUMsV0FBVyxHQUFHLElBQUksMEJBQVcsQ0FBQyxhQUFhLENBQUMsQ0FBQztRQUVsRCwyQkFBMkI7UUFDM0IsTUFBTSxXQUFXLEdBQWdCO1lBQy9CLE9BQU8sRUFBRSxNQUFNLENBQUMsT0FBTztZQUN2QixVQUFVLEVBQUUsRUFBRTtZQUNkLFNBQVMsRUFBRSxNQUFNO1lBQ2pCLFNBQVMsRUFBRSxJQUFJO1lBQ2YsY0FBYyxFQUFFLElBQUk7WUFDcEIsaUJBQWlCLEVBQUUsQ0FBQztZQUNwQixHQUFHLE1BQU0sQ0FBQyxXQUFXO1NBQ3RCLENBQUM7UUFFRixJQUFJLENBQUMsWUFBWSxHQUFHLElBQUksNEJBQVksQ0FBQyxXQUFXLENBQUMsQ0FBQztRQUVsRCx5QkFBeUI7UUFDekIsTUFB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QUFPLElBQUksQ0FBQyxVQUFVLENBQUMsV0FBVyxDQUFDLE9BQU8sQ0FBQyxDQUFDO0lBQzlDLENBQUM7SUFFRCxpQkFBaUIsQ0FBQyxZQUFxQjtRQUNyQyxJQUFJLENBQUMsVUFBVSxDQUFDLFlBQVksQ0FBQyxZQUFZLENBQUMsQ0FBQztJQUM3QyxDQUFDO0NBQ0Y7QUEvUEQsa0NBK1BDIiwic291cmNlc0NvbnRlbnQiOlsiaW1wb3J0IHsgRmlsZVdhdGNoZXIsIFdhdGNoZXJDb25maWcsIEZpbGVDaGFuZ2VFdmVudCwgQmF0Y2hDaGFuZ2VFdmVudCB9IGZyb20gJy4vZmlsZS13YXRjaGVyJztcbmltcG9ydCB7IEJ1aWxkTWFuYWdlciwgQnVpbGRDb25maWcgfSBmcm9tICcuL2J1aWxkLW1hbmFnZXInO1xuaW1wb3J0IHsgQnVpbGRRdWV1ZSwgUXVldWVDb25maWcgfSBmcm9tICcuL2J1aWxkLXF1ZXVlJztcbmltcG9ydCBwYXRoIGZyb20gJ3BhdGgnO1xuXG5leHBvcnQgaW50ZXJmYWNlIFdhdGNoUnVubmVyQ29uZmlnIHtcbiAgcm9vdERpcjogc3RyaW5nO1xuICB3YXRjaGVyQ29uZmlnOiBQYXJ0aWFsPFdhdGNoZXJDb25maWc+O1xuICBidWlsZENvbmZpZzogUGFydGlhbDxCdWlsZENvbmZpZz47XG4gIHF1ZXVlQ29uZmlnOiBQYXJ0aWFsPFF1ZXVlQ29uZmlnPjtcbn1cblxuZXhwb3J0IGNsYXNzIFdhdGNoUnVubmVyIHtcbiAgcHJpdmF0ZSBjb25maWc6IFdhdGNoUnVubmVyQ29uZmlnO1xuICBwcml2YXRlIGZpbGVXYXRjaGVyOiBGaWxlV2F0Y2hlcjtcbiAgcHJpdmF0ZSBidWlsZE1hbmFnZXI6IEJ1aWxkTWFuYWdlcjtcbiAgcHJpdmF0ZSBidWlsZFF1ZXVlOiBCdWlsZFF1ZXVlO1xuICBwcml2YXRlIGlzUnVubmluZyA9IGZhbHNlO1xuXG4gIGNvbnN0cnVjdG9yKGNvbmZpZzogV2F0Y2hSdW5uZXJDb25maWcpIHtcbiAgICB0aGlzLmNvbmZpZyA9IGNvbmZpZztcbiAgICBcbiAgICAvLyBJbml0aWFsaXplIGZpbGUgd2F0Y2hlclxuICAgIGNvbnN0IHdhdGNoZXJDb25maWc6IFdhdGNoZXJDb25maWcgPSB7XG4gICAgICByb290RGlyOiBjb25maWcucm9vdERpcixcbiAgICAgIHdhdGNoUGF0aHM6IFsnc3JjL2xhbWJkYXMnXSxcbiAgICAgIGlnbm9yZVBhdHRlcm5zOiBbXG4gICAgICAgICcqKi9ub2RlX21vZHVsZXMvKionLFxuICAgICAgICAnKiovZGlzdC8qKicsXG4gICAgICAgICcqKi8qLmQudHMnLFxuICAgICAgICAnKiovKi5qcy5tYXAnLFxuICAgICAgICAnKiovLmdpdC8qKicsXG4gICAgICAgICcqKi9jb3ZlcmFnZS8qKicsXG4gICAgICAgICcqKi8qLmxvZydcbiAgICAgIF0sXG4gICAgICBkZWJvdW5jZU1zOiAzMDAsXG4gICAgICBiYXRjaENoYW5nZXM6IHRydWUsXG4gICAgICBiYXRjaFRpbWVvdXRNczogMTAwMCxcbiAgICAgIC4uLmNvbmZpZy53YXRjaGVyQ29uZmlnXG4gICAgfTtcblxuICAgIHRoaXMuZmlsZVdhdGNoZXIgPSBuZXcgRmlsZVdhdGNoZXIod2F0Y2hlckNvbmZpZyk7XG5cbiAgICAvLyBJbml0aWFsaXplIGJ1aWxkIG1hbmFnZXJcbiAgICBjb25zdCBidWlsZENvbmZpZzogQnVpbGRDb25maWcgPSB7XG4gICAgICByb290RGlyOiBjb25maWcucm9vdERpcixcbiAgICAgIGxhbWJkYURpcnM6IFtdLFxuICAgICAgb3V0cHV0RGlyOiAnZGlzdCcsXG4gICAgICB3YXRjaE1vZGU6IHRydWUsXG4gICAgICBwYXJhbGxlbEJ1aWxkczogdHJ1ZSxcbiAgICAgIG1heFBhcmFsbGVsQnVpbGRzOiAzLFxuICAgICAgLi4uY29uZmlnLmJ1aWxkQ29uZmlnXG4gICAgfTtcblxuICAgIHRoaXMuYnVpbGRNYW5hZ2VyID0gbmV3IEJ1aWxkTWFuYWdlcihidWlsZENvbmZpZyk7XG5cbiAgICAvLyBJbml0aWFsaXplIGJ1aWxkIHF1ZXVlXG4gICAgY29uc3QgcXVldWVDb25maWc6IFF1ZXVlQ29uZmlnID0ge1xuICAgICAgbWF4Q29uY3VycmVudEJ1aWxkczogMyxcbiAgICAgIG1heFJldHJpZXM6IDIsXG4gICAgICByZXRyeURlbGF5TXM6IDIwMDAsXG4gICAgICBwcmlvcml0eUxldmVsczoge1xuICAgICAgICBoaWdoOiAxMCxcbiAgICAgICAgbm9ybWFsOiA1LFxuICAgICAgICBsb3c6IDFcbiAgICAgIH0sXG4gICAgICAuLi5jb25maWcucXVldWVDb25maWdcbiAgICB9O1xuXG4gICAgdGhpcy5idWlsZFF1ZXVlID0gbmV3IEJ1aWxkUXVldWUocXVldWVDb25maWcsIHRoaXMuYnVpbGRNYW5hZ2VyKTtcblxuICAgIHRoaXMuc2V0dXBFdmVudEhhbmRsZXJzKCk7XG4gIH1cblxuICBwcml2YXRlIHNldHVwRXZlbnRIYW5kbGVycygpOiB2b2lkIHtcbiAgICAvLyBGaWxlIHdhdGNoZXIgZXZlbnRzXG4gICAgdGhpcy5maWxlV2F0Y2hlci5vbignZmlsZUNoYW5nZScsIChldmVudDogRmlsZUNoYW5nZUV2ZW50KSA9PiB7XG4gICAgICB0aGlzLmhhbmRsZUZpbGVDaGFuZ2UoZXZlbnQpO1xuICAgIH0pO1xuXG4gICAgdGhpcy5maWxlV2F0Y2hlci5vbignYmF0Y2hDaGFuZ2UnLCAoZXZlbnQ6IEJhdGNoQ2hhbmdlRXZlbnQpID0+IHtcbiAgICAgIHRoaXMuaGFuZGxlQmF0Y2hDaGFuZ2UoZXZlbnQpO1xuICAgIH0pO1xuXG4gICAgdGhpcy5maWxlV2F0Y2hlci5vbignZXJyb3InLCAoZXJyb3I6IEVycm9yKSA9PiB7XG4gICAgICBjb25zb2xlLmVycm9yKCdGaWxlIHdhdGNoZXIgZXJyb3I6JywgZXJyb3IpO1xuICAgIH0pO1xuXG4gICAgLy8gQnVpbGQgcXVldWUgZXZlbnRzXG4gICAgdGhpcy5idWlsZFF1ZXVlLm9uKCdidWlsZFF1ZXVlZCcsIChidWlsZCkgPT4ge1xuICAgICAgY29uc29sZS5sb2coYPCfk4sgUXVldWVkOiAke2J1aWxkLmZ1bmN0aW9uTmFtZX0gKHByaW9yaXR5OiAke2J1aWxkLnByaW9yaXR5fSlgKTtcbiAgICB9KTtcblxuICAgIHRoaXMuYnVpbGRRdWV1ZS5vbignYnVpbGRTdGFydGVkJywgKGJ1aWxkKSA9PiB7XG4gICAgICBjb25zb2xlLmxvZyhg8J+UqCBCdWlsZGluZzogJHtidWlsZC5mdW5jdGlvbk5hbWV9YCk7XG4gICAgfSk7XG5cbiAgICB0aGlzLmJ1aWxkUXVldWUub24oJ2J1aWxkQ29tcGxldGVkJywgKHsgcXVldWVkQnVpbGQsIHJlc3VsdCB9KSA9PiB7XG4gICAgICBpZiAocmVzdWx0LnN1Y2Nlc3MpIHtcbiAgICAgICAgY29uc29sZS5sb2coYOKchSBDb21wbGV0ZWQ6ICR7cXVldWVkQnVpbGQuZnVuY3Rpb25OYW1lfSBpbiAke3Jlc3VsdC5idWlsZFRpbWV9bXNgKTtcbiAgICAgICAgaWYgKHJlc3VsdC53YXJuaW5ncy5sZW5ndGggPiAwKSB7XG4gICAgICAgICAgY29uc29sZS5sb2coYOKaoO+4jyAgV2FybmluZ3M6ICR7cmVzdWx0Lndhcm5pbmdzLmxlbmd0aH1gKTtcbiAgICAgICAgfVxuICAgICAgfVxuICAgIH0pO1xuXG4gICAgdGhpcy5idWlsZFF1ZXVlLm9uKCdidWlsZEZhaWxlZCcsICh7IHF1ZXVlZEJ1aWxkLCByZXN1bHQgfSkgPT4ge1xuICAgICAgY29uc29sZS5sb2coYOKdjCBGYWlsZWQ6ICR7cXVldWVkQnVpbGQuZnVuY3Rpb25OYW1lfWApO1xuICAgICAgY29uc29sZS5sb2coYCAgIEVycm9yczogJHtyZXN1bHQuZXJyb3JzLmpvaW4oJywgJyl9YCk7XG4gICAgfSk7XG5cbiAgICB0aGlzLmJ1aWxkUXVldWUub24oJ2J1aWxkUmV0cnknLCAoeyBxdWV1ZWRCdWlsZCB9KSA9PiB7XG4gICAgICBjb25zb2xlLmxvZyhg8J+UhCBSZXRyeWluZzogJHtxdWV1ZWRCdWlsZC5mdW5jdGlvbk5hbWV9IChhdHRlbXB0ICR7cXVldWVkQnVpbGQucmV0cnlDb3VudCArIDF9KWApO1xuICAgIH0pO1xuXG4gICAgdGhpcy5idWlsZFF1ZXVlLm9uKCdxdWV1ZUVtcHR5JywgKCkgPT4ge1xuICAgICAgY29uc29sZS5sb2coJ/Cfk60gQnVpbGQgcXVldWUgaXMgZW1wdHksIHdhdGNoaW5nIGZvciBjaGFuZ2VzLi4uJyk7XG4gICAgfSk7XG5cbiAgICAvLyBCdWlsZCBtYW5hZ2VyIGV2ZW50c1xuICAgIHRoaXMuYnVpbGRNYW5hZ2VyLm9uKCdidWlsZENvbXBsZXRlJywgKHJlc3VsdCkgPT4ge1xuICAgICAgLy8gQWRkaXRpb25hbCBsb2dnaW5nIG9yIHByb2Nlc3NpbmcgaWYgbmVlZGVkXG4gICAgfSk7XG4gIH1cblxuICBhc3luYyBzdGFydCgpOiBQcm9taXNlPHZvaWQ+IHtcbiAgICBpZiAodGhpcy5pc1J1bm5pbmcpIHtcbiAgICAgIGNvbnNvbGUubG9nKCdXYXRjaCBydW5uZXIgaXMgYWxyZWFkeSBydW5uaW5nJyk7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgY29uc29sZS5sb2coJ/CfmoAgU3RhcnRpbmcgd2F0Y2ggcnVubmVyLi4uJyk7XG4gICAgXG4gICAgdHJ5IHtcbiAgICAgIC8vIEluaXRpYWxpemUgYnVpbGQgbWFuYWdlclxuICAgICAgYXdhaXQgdGhpcy5idWlsZE1hbmFnZXIuaW5pdGlhbGl6ZSgpO1xuICAgICAgY29uc29sZS5sb2coJ+KchSBCdWlsZCBtYW5hZ2VyIGluaXRpYWxpemVkJyk7XG5cbiAgICAgIC8vIFN0YXJ0IGZpbGUgd2F0Y2hlclxuICAgICAgYXdhaXQgdGhpcy5maWxlV2F0Y2hlci5zdGFydCgpO1xuICAgICAgY29uc29sZS5sb2coJ+KchSBGaWxlIHdhdGNoZXIgc3RhcnRlZCcpO1xuXG4gICAgICB0aGlzLmlzUnVubmluZyA9IHRydWU7XG4gICAgICBjb25zb2xlLmxvZygn8J+RgCBXYXRjaGluZyBmb3IgZmlsZSBjaGFuZ2VzLi4uJyk7XG4gICAgICBjb25zb2xlLmxvZyhgICAgV2F0Y2hpbmc6ICR7dGhpcy5maWxlV2F0Y2hlci5nZXRXYXRjaGVkUGF0aHMoKS5qb2luKCcsICcpfWApO1xuICAgICAgXG4gICAgICAvLyBQZXJmb3JtIGluaXRpYWwgYnVpbGQgb2YgbW9kaWZpZWQgZnVuY3Rpb25zXG4gICAgICBjb25zb2xlLmxvZygn8J+UjSBDaGVja2luZyBmb3IgbW9kaWZpZWQgZnVuY3Rpb25zLi4uJyk7XG4gICAgICBjb25zdCBtb2RpZmllZFJlc3VsdHMgPSBhd2FpdCB0aGlzLmJ1aWxkTWFuYWdlci5idWlsZE1vZGlmaWVkKCk7XG4gICAgICBcbiAgICAgIGlmIChtb2RpZmllZFJlc3VsdHMubGVuZ3RoID4gMCkge1xuICAgICAgICBjb25zdCBzdWNjZXNzZnVsID0gbW9kaWZpZWRSZXN1bHRzLmZpbHRlcihyID0+IHIuc3VjY2VzcykubGVuZ3RoO1xuICAgICAgICBjb25zb2xlLmxvZyhg8J+TiiBJbml0aWFsIGJ1aWxkOiAke3N1Y2Nlc3NmdWx9LyR7bW9kaWZpZWRSZXN1bHRzLmxlbmd0aH0gZnVuY3Rpb25zIGJ1aWx0IHN1Y2Nlc3NmdWxseWApO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgY29uc29sZS5sb2coJ+KchSBBbGwgZnVuY3Rpb25zIGFyZSB1cCB0byBkYXRlJyk7XG4gICAgICB9XG5cbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgY29uc29sZS5lcnJvcignRmFpbGVkIHRvIHN0YXJ0IHdhdGNoIHJ1bm5lcjonLCBlcnJvcik7XG4gICAgICB0aHJvdyBlcnJvcjtcbiAgICB9XG4gIH1cblxuICBhc3luYyBzdG9wKCk6IFByb21pc2U8dm9pZD4ge1xuICAgIGlmICghdGhpcy5pc1J1bm5pbmcpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBjb25zb2xlLmxvZygn8J+bkSBTdG9wcGluZyB3YXRjaCBydW5uZXIuLi4nKTtcbiAgICBcbiAgICB0cnkge1xuICAgICAgLy8gQ2FuY2VsIGFsbCBwZW5kaW5nIGJ1aWxkc1xuICAgICAgdGhpcy5idWlsZFF1ZXVlLmNhbmNlbEFsbEJ1aWxkcygpO1xuICAgICAgXG4gICAgICAvLyBTdG9wIGZpbGUgd2F0Y2hlclxuICAgICAgYXdhaXQgdGhpcy5maWxlV2F0Y2hlci5zdG9wKCk7XG4gICAgICBjb25zb2xlLmxvZygn4pyFIEZpbGUgd2F0Y2hlciBzdG9wcGVkJyk7XG5cbiAgICAgIHRoaXMuaXNSdW5uaW5nID0gZmFsc2U7XG4gICAgICBjb25zb2xlLmxvZygn4pyFIFdhdGNoIHJ1bm5lciBzdG9wcGVkJyk7XG5cbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgY29uc29sZS5lcnJvcignRXJyb3Igc3RvcHBpbmcgd2F0Y2ggcnVubmVyOicsIGVycm9yKTtcbiAgICAgIHRocm93IGVycm9yO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgaGFuZGxlRmlsZUNoYW5nZShldmVudDogRmlsZUNoYW5nZUV2ZW50KTogdm9pZCB7XG4gICAgY29uc29sZS5sb2coYPCfk50gRmlsZSAke2V2ZW50LnR5cGV9OiAke3BhdGgucmVsYXRpdmUodGhpcy5jb25maWcucm9vdERpciwgZXZlbnQuZmlsZVBhdGgpfWApO1xuICAgIFxuICAgIC8vIERldGVybWluZSBwcmlvcml0eSBiYXNlZCBvbiBmaWxlIHR5cGVcbiAgICBsZXQgcHJpb3JpdHkgPSB0aGlzLmJ1aWxkUXVldWVbJ2NvbmZpZyddLnByaW9yaXR5TGV2ZWxzLm5vcm1hbDtcbiAgICBcbiAgICBpZiAoZXZlbnQuZmlsZVBhdGguaW5jbHVkZXMoJy9zcmMvaGFuZGxlci4nKSB8fCBldmVudC5maWxlUGF0aC5pbmNsdWRlcygnL3NyYy9pbmRleC4nKSkge1xuICAgICAgcHJpb3JpdHkgPSB0aGlzLmJ1aWxkUXVldWVbJ2NvbmZpZyddLnByaW9yaXR5TGV2ZWxzLmhpZ2g7IC8vIE1haW4gaGFuZGxlciBmaWxlc1xuICAgIH0gZWxzZSBpZiAoZXZlbnQuZmlsZVBhdGguaW5jbHVkZXMoJy50ZXN0LicpIHx8IGV2ZW50LmZpbGVQYXRoLmluY2x1ZGVzKCcuc3BlYy4nKSkge1xuICAgICAgcHJpb3JpdHkgPSB0aGlzLmJ1aWxkUXVldWVbJ2NvbmZpZyddLnByaW9yaXR5TGV2ZWxzLmxvdzsgLy8gVGVzdCBmaWxlc1xuICAgIH1cblxuICAgIHRoaXMuYnVpbGRRdWV1ZS5hZGRCdWlsZChldmVudC5mdW5jdGlvbk5hbWUsIHByaW9yaXR5KTtcbiAgfVxuXG4gIHByaXZhdGUgaGFuZGxlQmF0Y2hDaGFuZ2UoZXZlbnQ6IEJhdGNoQ2hhbmdlRXZlbnQpOiB2b2lkIHtcbiAgICBjb25zb2xlLmxvZyhg8J+TpiBCYXRjaCBjaGFuZ2U6ICR7ZXZlbnQuYWZmZWN0ZWRGdW5jdGlvbnMubGVuZ3RofSBmdW5jdGlvbnMgYWZmZWN0ZWRgKTtcbiAgICBjb25zb2xlLmxvZyhgICAgRnVuY3Rpb25zOiAke2V2ZW50LmFmZmVjdGVkRnVuY3Rpb25zLmpvaW4oJywgJyl9YCk7XG4gICAgXG4gICAgLy8gR3JvdXAgY2hhbmdlcyBieSBmdW5jdGlvbiBhbmQgZGV0ZXJtaW5lIHByaW9yaXR5XG4gICAgY29uc3QgZnVuY3Rpb25Qcmlvcml0aWVzID0gbmV3IE1hcDxzdHJpbmcsIG51bWJlcj4oKTtcbiAgICBcbiAgICBmb3IgKGNvbnN0IGNoYW5nZSBvZiBldmVudC5jaGFuZ2VzKSB7XG4gICAgICBjb25zdCBjdXJyZW50UHJpb3JpdHkgPSBmdW5jdGlvblByaW9yaXRpZXMuZ2V0KGNoYW5nZS5mdW5jdGlvbk5hbWUpIHx8IDA7XG4gICAgICBsZXQgcHJpb3JpdHkgPSB0aGlzLmJ1aWxkUXVldWVbJ2NvbmZpZyddLnByaW9yaXR5TGV2ZWxzLm5vcm1hbDtcbiAgICAgIFxuICAgICAgaWYgKGNoYW5nZS5maWxlUGF0aC5pbmNsdWRlcygnL3NyYy9oYW5kbGVyLicpIHx8IGNoYW5nZS5maWxlUGF0aC5pbmNsdWRlcygnL3NyYy9pbmRleC4nKSkge1xuICAgICAgICBwcmlvcml0eSA9IHRoaXMuYnVpbGRRdWV1ZVsnY29uZmlnJ10ucHJpb3JpdHlMZXZlbHMuaGlnaDtcbiAgICAgIH0gZWxzZSBpZiAoY2hhbmdlLmZpbGVQYXRoLmluY2x1ZGVzKCcudGVzdC4nKSB8fCBjaGFuZ2UuZmlsZVBhdGguaW5jbHVkZXMoJy5zcGVjLicpKSB7XG4gICAgICAgIHByaW9yaXR5ID0gdGhpcy5idWlsZFF1ZXVlWydjb25maWcnXS5wcmlvcml0eUxldmVscy5sb3c7XG4gICAgICB9XG4gICAgICBcbiAgICAgIGZ1bmN0aW9uUHJpb3JpdGllcy5zZXQoY2hhbmdlLmZ1bmN0aW9uTmFtZSwgTWF0aC5tYXgoY3VycmVudFByaW9yaXR5LCBwcmlvcml0eSkpO1xuICAgIH1cblxuICAgIC8vIFF1ZXVlIGJ1aWxkcyB3aXRoIGFwcHJvcHJpYXRlIHByaW9yaXRpZXNcbiAgICBmb3IgKGNvbnN0IFtmdW5jdGlvbk5hbWUsIHByaW9yaXR5XSBvZiBmdW5jdGlvblByaW9yaXRpZXMpIHtcbiAgICAgIHRoaXMuYnVpbGRRdWV1ZS5hZGRCdWlsZChmdW5jdGlvbk5hbWUsIHByaW9yaXR5KTtcbiAgICB9XG4gIH1cblxuICBnZXRTdGF0dXMoKToge1xuICAgIGlzUnVubmluZzogYm9vbGVhbjtcbiAgICB3YXRjaGVyUnVubmluZzogYm9vbGVhbjtcbiAgICBxdWV1ZVN0YXR1czogUmV0dXJuVHlwZTxCdWlsZFF1ZXVlWydnZXRRdWV1ZVN0YXR1cyddPjtcbiAgICB3YXRjaGVkUGF0aHM6IHN0cmluZ1tdO1xuICB9IHtcbiAgICByZXR1cm4ge1xuICAgICAgaXNSdW5uaW5nOiB0aGlzLmlzUnVubmluZyxcbiAgICAgIHdhdGNoZXJSdW5uaW5nOiB0aGlzLmZpbGVXYXRjaGVyLmlzUnVubmluZygpLFxuICAgICAgcXVldWVTdGF0dXM6IHRoaXMuYnVpbGRRdWV1ZS5nZXRRdWV1ZVN0YXR1cygpLFxuICAgICAgd2F0Y2hlZFBhdGhzOiB0aGlzLmZpbGVXYXRjaGVyLmdldFdhdGNoZWRQYXRocygpXG4gICAgfTtcbiAgfVxuXG4gIGdldEJ1aWxkSGlzdG9yeShmdW5jdGlvbk5hbWU/OiBzdHJpbmcpOiBSZXR1cm5UeXBlPEJ1aWxkUXVldWVbJ2dldEJ1aWxkSGlzdG9yeSddPiB7XG4gICAgcmV0dXJuIHRoaXMuYnVpbGRRdWV1ZS5nZXRCdWlsZEhpc3RvcnkoZnVuY3Rpb25OYW1lKTtcbiAgfVxuXG4gIHRyaWdnZXJCdWlsZChmdW5jdGlvbk5hbWU6IHN0cmluZywgcHJpb3JpdHk/OiBudW1iZXIpOiBzdHJpbmcge1xuICAgIGNvbnNvbGUubG9nKGDwn5SoIE1hbnVhbCBidWlsZCB0cmlnZ2VyZWQgZm9yICR7ZnVuY3Rpb25OYW1lfWApO1xuICAgIHJldHVybiB0aGlzLmJ1aWxkUXVldWUuYWRkQnVpbGQoZnVuY3Rpb25OYW1lLCBwcmlvcml0eSk7XG4gIH1cblxuICB0cmlnZ2VyQnVpbGRBbGwocHJpb3JpdHk/OiBudW1iZXIpOiBzdHJpbmdbXSB7XG4gICAgY29uc29sZS5sb2coJ/CflKggTWFudWFsIGJ1aWxkIHRyaWdnZXJlZCBmb3IgYWxsIGZ1bmN0aW9ucycpO1xuICAgIGNvbnN0IGZ1bmN0aW9ucyA9IHRoaXMuYnVpbGRNYW5hZ2VyLmdldExhbWJkYUZ1bmN0aW9ucygpO1xuICAgIHJldHVybiB0aGlzLmJ1aWxkUXVldWUuYWRkQnVsa0J1aWxkcyhcbiAgICAgIGZ1bmN0aW9ucy5tYXAoZiA9PiBmLm5hbWUpLCBcbiAgICAgIHByaW9yaXR5XG4gICAgKTtcbiAgfVxuXG4gIGNhbmNlbEJ1aWxkKGJ1aWxkSWQ6IHN0cmluZyk6IGJvb2xlYW4ge1xuICAgIHJldHVybiB0aGlzLmJ1aWxkUXVldWUuY2FuY2VsQnVpbGQoYnVpbGRJZCk7XG4gIH1cblxuICBjbGVhckJ1aWxkSGlzdG9yeShmdW5jdGlvbk5hbWU/OiBzdHJpbmcpOiB2b2lkIHtcbiAgICB0aGlzLmJ1aWxkUXVldWUuY2xlYXJIaXN0b3J5KGZ1bmN0aW9uTmFtZSk7XG4gIH1cbn0iXX0=