"use strict";
/**
 * Hot Swap Service
 * Manages hot-swapping of Lambda functions in local development
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.HotSwapService = void 0;
const events_1 = require("events");
class HotSwapService extends events_1.EventEmitter {
    constructor(buildManager) {
        super();
        this.buildManager = buildManager;
        this.status = { status: 'ready' };
        this.swapHistory = [];
        // Listen to build manager events
        this.buildManager.on('buildStart', this.handleBuildStart.bind(this));
        this.buildManager.on('buildComplete', this.handleBuildComplete.bind(this));
        this.buildManager.on('buildError', this.handleBuildError.bind(this));
    }
    async triggerHotSwap(functionName) {
        const startTime = Date.now();
        try {
            this.updateStatus('building', functionName, 'Starting hot swap...');
            let buildResults;
            if (functionName) {
                // Build specific function
                const result = await this.buildManager.buildFunction(functionName);
                buildResults = [result];
            }
            else {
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
        }
        catch (error) {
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
    async getStatus() {
        return { ...this.status };
    }
    getSwapHistory() {
        return [...this.swapHistory];
    }
    async enableWatchMode() {
        // Enable file watching for automatic hot swaps
        this.buildManager.watchForChanges();
        this.emit('watchModeEnabled');
    }
    async disableWatchMode() {
        // Disable file watching
        this.buildManager.stopWatching();
        this.emit('watchModeDisabled');
    }
    updateStatus(status, functionName, message) {
        this.status = {
            status,
            lastSwap: status === 'ready' ? new Date() : this.status.lastSwap,
            currentFunction: functionName,
            message,
            error: status === 'error' ? message : undefined
        };
        this.emit('statusChanged', this.status);
    }
    addToHistory(functionName, success, duration) {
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
    handleBuildStart(functionName) {
        this.updateStatus('building', functionName, `Building ${functionName}...`);
    }
    handleBuildComplete(result) {
        if (result.success) {
            this.emit('buildSuccess', result);
        }
        else {
            this.handleBuildError(result);
        }
    }
    handleBuildError(result) {
        this.updateStatus('error', result.functionName, `Build failed: ${result.errors.join('; ')}`);
        this.emit('buildError', result);
    }
    async deployFunctions(buildResults) {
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
    async restartFunction(functionName) {
        // Restart a specific function without rebuilding
        this.emit('functionRestarted', {
            functionName,
            timestamp: new Date()
        });
    }
    async restartAllFunctions() {
        // Restart all functions without rebuilding
        this.emit('allFunctionsRestarted', {
            timestamp: new Date()
        });
    }
    async rollbackFunction(functionName) {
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
        }
        catch (error) {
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
    getMetrics() {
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
exports.HotSwapService = HotSwapService;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiaG90LXN3YXAtc2VydmljZS5qcyIsInNvdXJjZVJvb3QiOiIiLCJzb3VyY2VzIjpbImhvdC1zd2FwLXNlcnZpY2UudHMiXSwibmFtZXMiOltdLCJtYXBwaW5ncyI6IjtBQUFBOzs7R0FHRzs7O0FBRUgsbUNBQXNDO0FBb0J0QyxNQUFhLGNBQWUsU0FBUSxxQkFBWTtJQVU5QyxZQUFZLFlBQTBCO1FBQ3BDLEtBQUssRUFBRSxDQUFDO1FBQ1IsSUFBSSxDQUFDLFlBQVksR0FBRyxZQUFZLENBQUM7UUFDakMsSUFBSSxDQUFDLE1BQU0sR0FBRyxFQUFFLE1BQU0sRUFBRSxPQUFPLEVBQUUsQ0FBQztRQUNsQyxJQUFJLENBQUMsV0FBVyxHQUFHLEVBQUUsQ0FBQztRQUV0QixpQ0FBaUM7UUFDakMsSUFBSSxDQUFDLFlBQVksQ0FBQyxFQUFFLENBQUMsWUFBWSxFQUFFLElBQUksQ0FBQyxnQkFBZ0IsQ0FBQyxJQUFJLENBQUMsSUFBSSxDQUFDLENBQUMsQ0FBQztRQUNyRSxJQUFJLENBQUMsWUFBWSxDQUFDLEVBQUUsQ0FBQyxlQUFlLEVBQUUsSUFBSSxDQUFDLG1CQUFtQixDQUFDLElBQUksQ0FBQyxJQUFJLENBQUMsQ0FBQyxDQUFDO1FBQzNFLElBQUksQ0FBQyxZQUFZLENBQUMsRUFBRSxDQUFDLFlBQVksRUFBRSxJQUFJLENBQUMsZ0JBQWdCLENBQUMsSUFBSSxDQUFDLElBQUksQ0FBQyxDQUFDLENBQUM7SUFDdkUsQ0FBQztJQUVNLEtBQUssQ0FBQyxjQUFjLENBQUMsWUFBcUI7UUFDL0MsTUFBTSxTQUFTLEdBQUcsSUFBSSxDQUFDLEdBQUcsRUFBRSxDQUFDO1FBRTdCLElBQUksQ0FBQztZQUNILElBQUksQ0FBQyxZQUFZLENBQUMsVUFBVSxFQUFFLFlBQVksRUFBRSxzQkFBc0IsQ0FBQyxDQUFDO1lBRXBFLElBQUksWUFBMkIsQ0FBQztZQUVoQyxJQUFJLFlBQVksRUFBRSxDQUFDO2dCQUNqQiwwQkFBMEI7Z0JBQzFCLE1BQU0sTUFBTSxHQUFHLE1BQU0sSUFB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QU0sQ0FBQyxDQUFDLEdBQUcsRUFBRSxDQUFDLEVBQUUsRUFBRSxDQUFDLEdBQUcsR0FBRyxDQUFDLENBQUMsUUFBUSxFQUFFLENBQUMsQ0FBQyxHQUFHLFVBQVU7WUFDdkUsQ0FBQyxDQUFDLENBQUMsQ0FBQztRQUVOLE9BQU87WUFDTCxVQUFVO1lBQ1YsZUFBZTtZQUNmLFdBQVc7WUFDWCxlQUFlO1lBQ2YsWUFBWSxFQUFFLElBQUksQ0FBQyxNQUFNLENBQUMsUUFBUTtTQUNuQyxDQUFDO0lBQ0osQ0FBQztDQUNGO0FBcFFELHdDQW9RQyIsInNvdXJjZXNDb250ZW50IjpbIi8qKlxuICogSG90IFN3YXAgU2VydmljZVxuICogTWFuYWdlcyBob3Qtc3dhcHBpbmcgb2YgTGFtYmRhIGZ1bmN0aW9ucyBpbiBsb2NhbCBkZXZlbG9wbWVudFxuICovXG5cbmltcG9ydCB7IEV2ZW50RW1pdHRlciB9IGZyb20gJ2V2ZW50cyc7XG5pbXBvcnQgeyBCdWlsZE1hbmFnZXIsIEJ1aWxkUmVzdWx0IH0gZnJvbSAnLi9idWlsZC1tYW5hZ2VyJztcblxuZXhwb3J0IGludGVyZmFjZSBIb3RTd2FwU3RhdHVzIHtcbiAgc3RhdHVzOiAncmVhZHknIHwgJ2J1aWxkaW5nJyB8ICdkZXBsb3lpbmcnIHwgJ2Vycm9yJztcbiAgbGFzdFN3YXA/OiBEYXRlO1xuICBjdXJyZW50RnVuY3Rpb24/OiBzdHJpbmc7XG4gIG1lc3NhZ2U/OiBzdHJpbmc7XG4gIGVycm9yPzogc3RyaW5nO1xufVxuXG5leHBvcnQgaW50ZXJmYWNlIEhvdFN3YXBSZXN1bHQge1xuICBzdWNjZXNzOiBib29sZWFuO1xuICBmdW5jdGlvbk5hbWU/OiBzdHJpbmc7XG4gIGJ1aWxkVGltZT86IG51bWJlcjtcbiAgZGVwbG95VGltZT86IG51bWJlcjtcbiAgbWVzc2FnZTogc3RyaW5nO1xuICBlcnJvcj86IHN0cmluZztcbn1cblxuZXhwb3J0IGNsYXNzIEhvdFN3YXBTZXJ2aWNlIGV4dGVuZHMgRXZlbnRFbWl0dGVyIHtcbiAgcHJpdmF0ZSBidWlsZE1hbmFnZXI6IEJ1aWxkTWFuYWdlcjtcbiAgcHJpdmF0ZSBzdGF0dXM6IEhvdFN3YXBTdGF0dXM7XG4gIHByaXZhdGUgc3dhcEhpc3Rvcnk6IEFycmF5PHtcbiAgICB0aW1lc3RhbXA6IERhdGU7XG4gICAgZnVuY3Rpb25OYW1lOiBzdHJpbmc7XG4gICAgc3VjY2VzczogYm9vbGVhbjtcbiAgICBkdXJhdGlvbjogbnVtYmVyO1xuICB9PjtcblxuICBjb25zdHJ1Y3RvcihidWlsZE1hbmFnZXI6IEJ1aWxkTWFuYWdlcikge1xuICAgIHN1cGVyKCk7XG4gICAgdGhpcy5idWlsZE1hbmFnZXIgPSBidWlsZE1hbmFnZXI7XG4gICAgdGhpcy5zdGF0dXMgPSB7IHN0YXR1czogJ3JlYWR5JyB9O1xuICAgIHRoaXMuc3dhcEhpc3RvcnkgPSBbXTtcblxuICAgIC8vIExpc3RlbiB0byBidWlsZCBtYW5hZ2VyIGV2ZW50c1xuICAgIHRoaXMuYnVpbGRNYW5hZ2VyLm9uKCdidWlsZFN0YXJ0JywgdGhpcy5oYW5kbGVCdWlsZFN0YXJ0LmJpbmQodGhpcykpO1xuICAgIHRoaXMuYnVpbGRNYW5hZ2VyLm9uKCdidWlsZENvbXBsZXRlJywgdGhpcy5oYW5kbGVCdWlsZENvbXBsZXRlLmJpbmQodGhpcykpO1xuICAgIHRoaXMuYnVpbGRNYW5hZ2VyLm9uKCdidWlsZEVycm9yJywgdGhpcy5oYW5kbGVCdWlsZEVycm9yLmJpbmQodGhpcykpO1xuICB9XG5cbiAgcHVibGljIGFzeW5jIHRyaWdnZXJIb3RTd2FwKGZ1bmN0aW9uTmFtZT86IHN0cmluZyk6IFByb21pc2U8SG90U3dhcFJlc3VsdD4ge1xuICAgIGNvbnN0IHN0YXJ0VGltZSA9IERhdGUubm93KCk7XG5cbiAgICB0cnkge1xuICAgICAgdGhpcy51cGRhdGVTdGF0dXMoJ2J1aWxkaW5nJywgZnVuY3Rpb25OYW1lLCAnU3RhcnRpbmcgaG90IHN3YXAuLi4nKTtcblxuICAgICAgbGV0IGJ1aWxkUmVzdWx0czogQnVpbGRSZXN1bHRbXTtcbiAgICAgIFxuICAgICAgaWYgKGZ1bmN0aW9uTmFtZSkge1xuICAgICAgICAvLyBCdWlsZCBzcGVjaWZpYyBmdW5jdGlvblxuICAgICAgICBjb25zdCByZXN1bHQgPSBhd2FpdCB0aGlzLmJ1aWxkTWFuYWdlci5idWlsZEZ1bmN0aW9uKGZ1bmN0aW9uTmFtZSk7XG4gICAgICAgIGJ1aWxkUmVzdWx0cyA9IFtyZXN1bHRdO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgLy8gQnVpbGQgYWxsIGZ1bmN0aW9uc1xuICAgICAgICBidWlsZFJlc3VsdHMgPSBhd2FpdCB0aGlzLmJ1aWxkTWFuYWdlci5idWlsZEFsbCgpO1xuICAgICAgfVxuXG4gICAgICBjb25zdCBidWlsZFRpbWUgPSBEYXRlLm5vdygpIC0gc3RhcnRUaW1lO1xuXG4gICAgICAvLyBDaGVjayBpZiBidWlsZCB3YXMgc3VjY2Vzc2Z1bFxuICAgICAgY29uc3QgZmFpbGVkQnVpbGRzID0gYnVpbGRSZXN1bHRzLmZpbHRlcihyID0+ICFyLnN1Y2Nlc3MpO1xuICAgICAgaWYgKGZhaWxlZEJ1aWxkcy5sZW5ndGggPiAwKSB7XG4gICAgICAgIGNvbnN0IGVycm9yTWVzc2FnZSA9IGBCdWlsZCBmYWlsZWQgZm9yICR7ZmFpbGVkQnVpbGRzLmxlbmd0aH0gZnVuY3Rpb24ocyk6ICR7ZmFpbGVkQnVpbGRzLm1hcChmID0+IGYuZnVuY3Rpb25OYW1lKS5qb2luKCcsICcpfWA7XG4gICAgICAgIHRoaXMudXBkYXRlU3RhdHVzKCdlcnJvcicsIGZ1bmN0aW9uTmFtZSwgZXJyb3JNZXNzYWdlKTtcbiAgICAgICAgXG4gICAgICAgIHJldHVybiB7XG4gICAgICAgICAgc3VjY2VzczogZmFsc2UsXG4gICAgICAgICAgZnVuY3Rpb25OYW1lLFxuICAgICAgICAgIGJ1aWxkVGltZSxcbiAgICAgICAgICBtZXNzYWdlOiBlcnJvck1lc3NhZ2UsXG4gICAgICAgICAgZXJyb3I6IGZhaWxlZEJ1aWxkc1swXS5lcnJvcnMuam9pbignOyAnKVxuICAgICAgICB9O1xuICAgICAgfVxuXG4gICAgICAvLyBEZXBsb3kgdGhlIGZ1bmN0aW9ucyAoc2ltdWxhdGUgZGVwbG95bWVudClcbiAgICAgIHRoaXMudXBkYXRlU3RhdHVzKCdkZXBsb3lpbmcnLCBmdW5jdGlvbk5hbWUsICdEZXBsb3lpbmcgZnVuY3Rpb25zLi4uJyk7XG4gICAgICBcbiAgICAgIGNvbnN0IGRlcGxveVN0YXJ0VGltZSA9IERhdGUubm93KCk7XG4gICAgICBhd2FpdCB0aGlzLmRlcGxveUZ1bmN0aW9ucyhidWlsZFJlc3VsdHMpO1xuICAgICAgY29uc3QgZGVwbG95VGltZSA9IERhdGUubm93KCkgLSBkZXBsb3lTdGFydFRpbWU7XG5cbiAgICAgIGNvbnN0IHRvdGFsVGltZSA9IERhdGUubm93KCkgLSBzdGFydFRpbWU7XG5cbiAgICAgIC8vIFVwZGF0ZSBzdGF0dXMgYW5kIGhpc3RvcnlcbiAgICAgIHRoaXMudXBkYXRlU3RhdHVzKCdyZWFkeScsIHVuZGVmaW5lZCwgJ0hvdCBzd2FwIGNvbXBsZXRlZCBzdWNjZXNzZnVsbHknKTtcbiAgICAgIHRoaXMuYWRkVG9IaXN0b3J5KGZ1bmN0aW9uTmFtZSB8fCAnYWxsJywgdHJ1ZSwgdG90YWxUaW1lKTtcblxuICAgICAgcmV0dXJuIHtcbiAgICAgICAgc3VjY2VzczogdHJ1ZSxcbiAgICAgICAgZnVuY3Rpb25OYW1lLFxuICAgICAgICBidWlsZFRpbWUsXG4gICAgICAgIGRlcGxveVRpbWUsXG4gICAgICAgIG1lc3NhZ2U6IGBIb3Qgc3dhcCBjb21wbGV0ZWQgc3VjY2Vzc2Z1bGx5IGluICR7dG90YWxUaW1lfW1zYFxuICAgICAgfTtcblxuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBjb25zdCB0b3RhbFRpbWUgPSBEYXRlLm5vdygpIC0gc3RhcnRUaW1lO1xuICAgICAgY29uc3QgZXJyb3JNZXNzYWdlID0gZXJyb3IgaW5zdGFuY2VvZiBFcnJvciA/IGVycm9yLm1lc3NhZ2UgOiAnVW5rbm93biBlcnJvcic7XG4gICAgICBcbiAgICAgIHRoaXMudXBkYXRlU3RhdHVzKCdlcnJvcicsIGZ1bmN0aW9uTmFtZSwgZXJyb3JNZXNzYWdlKTtcbiAgICAgIHRoaXMuYWRkVG9IaXN0b3J5KGZ1bmN0aW9uTmFtZSB8fCAnYWxsJywgZmFsc2UsIHRvdGFsVGltZSk7XG5cbiAgICAgIHJldHVybiB7XG4gICAgICAgIHN1Y2Nlc3M6IGZhbHNlLFxuICAgICAgICBmdW5jdGlvbk5hbWUsXG4gICAgICAgIG1lc3NhZ2U6ICdIb3Qgc3dhcCBmYWlsZWQnLFxuICAgICAgICBlcnJvcjogZXJyb3JNZXNzYWdlXG4gICAgICB9O1xuICAgIH1cbiAgfVxuXG4gIHB1YmxpYyBhc3luYyBnZXRTdGF0dXMoKTogUHJvbWlzZTxIb3RTd2FwU3RhdHVzPiB7XG4gICAgcmV0dXJuIHsgLi4udGhpcy5zdGF0dXMgfTtcbiAgfVxuXG4gIHB1YmxpYyBnZXRTd2FwSGlzdG9yeSgpOiBBcnJheTx7XG4gICAgdGltZXN0YW1wOiBEYXRlO1xuICAgIGZ1bmN0aW9uTmFtZTogc3RyaW5nO1xuICAgIHN1Y2Nlc3M6IGJvb2xlYW47XG4gICAgZHVyYXRpb246IG51bWJlcjtcbiAgfT4ge1xuICAgIHJldHVybiBbLi4udGhpcy5zd2FwSGlzdG9yeV07XG4gIH1cblxuICBwdWJsaWMgYXN5bmMgZW5hYmxlV2F0Y2hNb2RlKCk6IFByb21pc2U8dm9pZD4ge1xuICAgIC8vIEVuYWJsZSBmaWxlIHdhdGNoaW5nIGZvciBhdXRvbWF0aWMgaG90IHN3YXBzXG4gICAgdGhpcy5idWlsZE1hbmFnZXIud2F0Y2hGb3JDaGFuZ2VzKCk7XG4gICAgdGhpcy5lbWl0KCd3YXRjaE1vZGVFbmFibGVkJyk7XG4gIH1cblxuICBwdWJsaWMgYXN5bmMgZGlzYWJsZVdhdGNoTW9kZSgpOiBQcm9taXNlPHZvaWQ+IHtcbiAgICAvLyBEaXNhYmxlIGZpbGUgd2F0Y2hpbmdcbiAgICB0aGlzLmJ1aWxkTWFuYWdlci5zdG9wV2F0Y2hpbmcoKTtcbiAgICB0aGlzLmVtaXQoJ3dhdGNoTW9kZURpc2FibGVkJyk7XG4gIH1cblxuICBwcml2YXRlIHVwZGF0ZVN0YXR1cyhzdGF0dXM6IEhvdFN3YXBTdGF0dXNbJ3N0YXR1cyddLCBmdW5jdGlvbk5hbWU/OiBzdHJpbmcsIG1lc3NhZ2U/OiBzdHJpbmcpOiB2b2lkIHtcbiAgICB0aGlzLnN0YXR1cyA9IHtcbiAgICAgIHN0YXR1cyxcbiAgICAgIGxhc3RTd2FwOiBzdGF0dXMgPT09ICdyZWFkeScgPyBuZXcgRGF0ZSgpIDogdGhpcy5zdGF0dXMubGFzdFN3YXAsXG4gICAgICBjdXJyZW50RnVuY3Rpb246IGZ1bmN0aW9uTmFtZSxcbiAgICAgIG1lc3NhZ2UsXG4gICAgICBlcnJvcjogc3RhdHVzID09PSAnZXJyb3InID8gbWVzc2FnZSA6IHVuZGVmaW5lZFxuICAgIH07XG5cbiAgICB0aGlzLmVtaXQoJ3N0YXR1c0NoYW5nZWQnLCB0aGlzLnN0YXR1cyk7XG4gIH1cblxuICBwcml2YXRlIGFkZFRvSGlzdG9yeShmdW5jdGlvbk5hbWU6IHN0cmluZywgc3VjY2VzczogYm9vbGVhbiwgZHVyYXRpb246IG51bWJlcik6IHZvaWQge1xuICAgIHRoaXMuc3dhcEhpc3RvcnkudW5zaGlmdCh7XG4gICAgICB0aW1lc3RhbXA6IG5ldyBEYXRlKCksXG4gICAgICBmdW5jdGlvbk5hbWUsXG4gICAgICBzdWNjZXNzLFxuICAgICAgZHVyYXRpb25cbiAgICB9KTtcblxuICAgIC8vIEtlZXAgb25seSBsYXN0IDUwIGVudHJpZXNcbiAgICBpZiAodGhpcy5zd2FwSGlzdG9yeS5sZW5ndGggPiA1MCkge1xuICAgICAgdGhpcy5zd2FwSGlzdG9yeSA9IHRoaXMuc3dhcEhpc3Rvcnkuc2xpY2UoMCwgNTApO1xuICAgIH1cblxuICAgIHRoaXMuZW1pdCgnaGlzdG9yeVVwZGF0ZWQnLCB0aGlzLnN3YXBIaXN0b3J5KTtcbiAgfVxuXG4gIHByaXZhdGUgaGFuZGxlQnVpbGRTdGFydChmdW5jdGlvbk5hbWU6IHN0cmluZyk6IHZvaWQge1xuICAgIHRoaXMudXBkYXRlU3RhdHVzKCdidWlsZGluZycsIGZ1bmN0aW9uTmFtZSwgYEJ1aWxkaW5nICR7ZnVuY3Rpb25OYW1lfS4uLmApO1xuICB9XG5cbiAgcHJpdmF0ZSBoYW5kbGVCdWlsZENvbXBsZXRlKHJlc3VsdDogQnVpbGRSZXN1bHQpOiB2b2lkIHtcbiAgICBpZiAocmVzdWx0LnN1Y2Nlc3MpIHtcbiAgICAgIHRoaXMuZW1pdCgnYnVpbGRTdWNjZXNzJywgcmVzdWx0KTtcbiAgICB9IGVsc2Uge1xuICAgICAgdGhpcy5oYW5kbGVCdWlsZEVycm9yKHJlc3VsdCk7XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBoYW5kbGVCdWlsZEVycm9yKHJlc3VsdDogQnVpbGRSZXN1bHQpOiB2b2lkIHtcbiAgICB0aGlzLnVwZGF0ZVN0YXR1cygnZXJyb3InLCByZXN1bHQuZnVuY3Rpb25OYW1lLCBgQnVpbGQgZmFpbGVkOiAke3Jlc3VsdC5lcnJvcnMuam9pbignOyAnKX1gKTtcbiAgICB0aGlzLmVtaXQoJ2J1aWxkRXJyb3InLCByZXN1bHQpO1xuICB9XG5cbiAgcHJpdmF0ZSBhc3luYyBkZXBsb3lGdW5jdGlvbnMoYnVpbGRSZXN1bHRzOiBCdWlsZFJlc3VsdFtdKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgLy8gU2ltdWxhdGUgZGVwbG95bWVudCBwcm9jZXNzXG4gICAgLy8gSW4gYSByZWFsIGltcGxlbWVudGF0aW9uLCB0aGlzIHdvdWxkOlxuICAgIC8vIDEuIFVwZGF0ZSBTQU0gTG9jYWwgd2l0aCBuZXcgZnVuY3Rpb24gY29kZVxuICAgIC8vIDIuIFJlc3RhcnQgYWZmZWN0ZWQgTGFtYmRhIGZ1bmN0aW9uc1xuICAgIC8vIDMuIFVwZGF0ZSBBUEkgR2F0ZXdheSByb3V0ZXMgaWYgbmVlZGVkXG4gICAgLy8gNC4gSW52YWxpZGF0ZSBhbnkgY2FjaGVzXG5cbiAgICBmb3IgKGNvbnN0IHJlc3VsdCBvZiBidWlsZFJlc3VsdHMpIHtcbiAgICAgIGlmIChyZXN1bHQuc3VjY2Vzcykge1xuICAgICAgICAvLyBTaW11bGF0ZSBkZXBsb3ltZW50IGRlbGF5XG4gICAgICAgIGF3YWl0IG5ldyBQcm9taXNlKHJlc29sdmUgPT4gc2V0VGltZW91dChyZXNvbHZlLCAxMDApKTtcbiAgICAgICAgXG4gICAgICAgIC8vIEVtaXQgZGVwbG95bWVudCBldmVudHNcbiAgICAgICAgdGhpcy5lbWl0KCdmdW5jdGlvbkRlcGxveWVkJywge1xuICAgICAgICAgIGZ1bmN0aW9uTmFtZTogcmVzdWx0LmZ1bmN0aW9uTmFtZSxcbiAgICAgICAgICBidWlsZFRpbWU6IHJlc3VsdC5idWlsZFRpbWUsXG4gICAgICAgICAgdGltZXN0YW1wOiBuZXcgRGF0ZSgpXG4gICAgICAgIH0pO1xuICAgICAgfVxuICAgIH1cblxuICAgIC8vIFNpbXVsYXRlIGZpbmFsIGRlcGxveW1lbnQgc3RlcHNcbiAgICBhd2FpdCBuZXcgUHJvbWlzZShyZXNvbHZlID0+IHNldFRpbWVvdXQocmVzb2x2ZSwgMjAwKSk7XG4gICAgXG4gICAgdGhpcy5lbWl0KCdkZXBsb3ltZW50Q29tcGxldGUnLCB7XG4gICAgICBmdW5jdGlvbnNEZXBsb3llZDogYnVpbGRSZXN1bHRzLmZpbHRlcihyID0+IHIuc3VjY2VzcykubGVuZ3RoLFxuICAgICAgdG90YWxGdW5jdGlvbnM6IGJ1aWxkUmVzdWx0cy5sZW5ndGgsXG4gICAgICB0aW1lc3RhbXA6IG5ldyBEYXRlKClcbiAgICB9KTtcbiAgfVxuXG4gIHB1YmxpYyBhc3luYyByZXN0YXJ0RnVuY3Rpb24oZnVuY3Rpb25OYW1lOiBzdHJpbmcpOiBQcm9taXNlPHZvaWQ+IHtcbiAgICAvLyBSZXN0YXJ0IGEgc3BlY2lmaWMgZnVuY3Rpb24gd2l0aG91dCByZWJ1aWxkaW5nXG4gICAgdGhpcy5lbWl0KCdmdW5jdGlvblJlc3RhcnRlZCcsIHtcbiAgICAgIGZ1bmN0aW9uTmFtZSxcbiAgICAgIHRpbWVzdGFtcDogbmV3IERhdGUoKVxuICAgIH0pO1xuICB9XG5cbiAgcHVibGljIGFzeW5jIHJlc3RhcnRBbGxGdW5jdGlvbnMoKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgLy8gUmVzdGFydCBhbGwgZnVuY3Rpb25zIHdpdGhvdXQgcmVidWlsZGluZ1xuICAgIHRoaXMuZW1pdCgnYWxsRnVuY3Rpb25zUmVzdGFydGVkJywge1xuICAgICAgdGltZXN0YW1wOiBuZXcgRGF0ZSgpXG4gICAgfSk7XG4gIH1cblxuICBwdWJsaWMgYXN5bmMgcm9sbGJhY2tGdW5jdGlvbihmdW5jdGlvbk5hbWU6IHN0cmluZyk6IFByb21pc2U8SG90U3dhcFJlc3VsdD4ge1xuICAgIHRyeSB7XG4gICAgICAvLyBTaW11bGF0ZSByb2xsYmFjayB0byBwcmV2aW91cyB2ZXJzaW9uXG4gICAgICB0aGlzLnVwZGF0ZVN0YXR1cygnZGVwbG95aW5nJywgZnVuY3Rpb25OYW1lLCAnUm9sbGluZyBiYWNrIGZ1bmN0aW9uLi4uJyk7XG4gICAgICBcbiAgICAgIGF3YWl0IG5ldyBQcm9taXNlKHJlc29sdmUgPT4gc2V0VGltZW91dChyZXNvbHZlLCA1MDApKTtcbiAgICAgIFxuICAgICAgdGhpcy51cGRhdGVTdGF0dXMoJ3JlYWR5JywgdW5kZWZpbmVkLCAnUm9sbGJhY2sgY29tcGxldGVkJyk7XG4gICAgICBcbiAgICAgIHJldHVybiB7XG4gICAgICAgIHN1Y2Nlc3M6IHRydWUsXG4gICAgICAgIGZ1bmN0aW9uTmFtZSxcbiAgICAgICAgbWVzc2FnZTogYEZ1bmN0aW9uICR7ZnVuY3Rpb25OYW1lfSByb2xsZWQgYmFjayBzdWNjZXNzZnVsbHlgXG4gICAgICB9O1xuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBjb25zdCBlcnJvck1lc3NhZ2UgPSBlcnJvciBpbnN0YW5jZW9mIEVycm9yID8gZXJyb3IubWVzc2FnZSA6ICdSb2xsYmFjayBmYWlsZWQnO1xuICAgICAgdGhpcy51cGRhdGVTdGF0dXMoJ2Vycm9yJywgZnVuY3Rpb25OYW1lLCBlcnJvck1lc3NhZ2UpO1xuICAgICAgXG4gICAgICByZXR1cm4ge1xuICAgICAgICBzdWNjZXNzOiBmYWxzZSxcbiAgICAgICAgZnVuY3Rpb25OYW1lLFxuICAgICAgICBtZXNzYWdlOiAnUm9sbGJhY2sgZmFpbGVkJyxcbiAgICAgICAgZXJyb3I6IGVycm9yTWVzc2FnZVxuICAgICAgfTtcbiAgICB9XG4gIH1cblxuICBwdWJsaWMgZ2V0TWV0cmljcygpOiB7XG4gICAgdG90YWxTd2FwczogbnVtYmVyO1xuICAgIHN1Y2Nlc3NmdWxTd2FwczogbnVtYmVyO1xuICAgIGZhaWxlZFN3YXBzOiBudW1iZXI7XG4gICAgYXZlcmFnZVN3YXBUaW1lOiBudW1iZXI7XG4gICAgbGFzdFN3YXBUaW1lPzogRGF0ZTtcbiAgfSB7XG4gICAgY29uc3QgdG90YWxTd2FwcyA9IHRoaXMuc3dhcEhpc3RvcnkubGVuZ3RoO1xuICAgIGNvbnN0IHN1Y2Nlc3NmdWxTd2FwcyA9IHRoaXMuc3dhcEhpc3RvcnkuZmlsdGVyKGggPT4gaC5zdWNjZXNzKS5sZW5ndGg7XG4gICAgY29uc3QgZmFpbGVkU3dhcHMgPSB0b3RhbFN3YXBzIC0gc3VjY2Vzc2Z1bFN3YXBzO1xuICAgIFxuICAgIGNvbnN0IGF2ZXJhZ2VTd2FwVGltZSA9IHRvdGFsU3dhcHMgPiAwIFxuICAgICAgPyB0aGlzLnN3YXBIaXN0b3J5LnJlZHVjZSgoc3VtLCBoKSA9PiBzdW0gKyBoLmR1cmF0aW9uLCAwKSAvIHRvdGFsU3dhcHMgXG4gICAgICA6IDA7XG5cbiAgICByZXR1cm4ge1xuICAgICAgdG90YWxTd2FwcyxcbiAgICAgIHN1Y2Nlc3NmdWxTd2FwcyxcbiAgICAgIGZhaWxlZFN3YXBzLFxuICAgICAgYXZlcmFnZVN3YXBUaW1lLFxuICAgICAgbGFzdFN3YXBUaW1lOiB0aGlzLnN0YXR1cy5sYXN0U3dhcFxuICAgIH07XG4gIH1cbn0iXX0=