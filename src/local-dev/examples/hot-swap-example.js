#!/usr/bin/env node
"use strict";
/**
 * Hot-Swap System Example
 *
 * This example demonstrates how to use the hot-swap deployment system
 * for local Lambda development with zero-downtime updates.
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.main = main;
const build_manager_1 = require("../build-manager");
const sam_manager_1 = require("../sam-manager");
const file_watcher_1 = require("../file-watcher");
const hot_swap_manager_1 = require("../hot-swap-manager");
const config_manager_1 = require("../config-manager");
const path_1 = __importDefault(require("path"));
async function main() {
    console.log('🚀 Hot-Swap System Example');
    console.log('==========================\n');
    try {
        // Load configuration
        const config = config_manager_1.configManager.loadConfig();
        const rootDir = process.cwd();
        // Initialize build manager
        console.log('📦 Initializing build manager...');
        const buildManager = new build_manager_1.BuildManager({
            rootDir,
            lambdaDirs: ['src/lambdas'],
            outputDir: 'dist',
            watchMode: true,
            parallelBuilds: true,
            maxParallelBuilds: 3,
            enableValidation: true,
            enableReporting: true
        });
        await buildManager.initialize();
        console.log('✅ Build manager initialized');
        // Initialize SAM Local manager
        console.log('🔧 Initializing SAM Local manager...');
        const samManager = new sam_manager_1.SAMLocalManager({
            templatePath: path_1.default.join(rootDir, 'src/local-dev/template.yaml'),
            port: config.server.samPort,
            envVarsFile: path_1.default.join(rootDir, 'src/local-dev/sam-env-vars.json')
        });
        console.log('✅ SAM Local manager initialized');
        // Initialize file watcher
        console.log('👀 Initializing file watcher...');
        const fileWatcher = new file_watcher_1.FileWatcher({
            rootDir,
            watchPaths: ['src/lambdas'],
            ignorePatterns: ['**/node_modules/**', '**/dist/**', '**/*.test.ts'],
            debounceMs: 1000,
            batchChanges: true,
            batchTimeoutMs: 3000
        });
        console.log('✅ File watcher initialized');
        // Initialize hot-swap manager
        console.log('🔥 Initializing hot-swap manager...');
        const hotSwapManager = new hot_swap_manager_1.HotSwapManager(buildManager, samManager, fileWatcher, {
            enableAutoSwap: true,
            enableHealthMonitoring: true,
            enableValidation: true,
            hotSwap: {
                debounceMs: 2000,
                rollbackOnFailure: true,
                enableBatchSwap: true
            },
            validation: {
                healthCheckTimeout: 10000,
                enablePerformanceValidation: true,
                performanceThresholds: {
                    maxResponseTime: 5000,
                    maxMemoryUsage: 512 * 1024 * 1024,
                    maxCpuUsage: 80,
                    minSuccessRate: 95
                }
            },
            healthMonitor: {
                monitoringInterval: 30000,
                autoRollbackEnabled: true,
                alertThresholds: {
                    responseTimeWarning: 3000,
                    responseTimeError: 5000,
                    errorRateWarning: 5,
                    errorRateError: 10,
                    availabilityWarning: 98,
                    availabilityError: 95
                }
            }
        });
        await hotSwapManager.initialize();
        console.log('✅ Hot-swap manager initialized');
        // Set up event listeners
        setupEventListeners(hotSwapManager);
        // Start SAM Local
        console.log('🚀 Starting SAM Local...');
        await samManager.start();
        console.log('✅ SAM Local started');
        // Start hot-swap system
        console.log('🔥 Starting hot-swap system...');
        await hotSwapManager.start();
        console.log('✅ Hot-swap system started');
        // Display status
        displayStatus(hotSwapManager);
        // Example operations
        await demonstrateOperations(hotSwapManager);
        // Keep the process running
        console.log('\n🎯 Hot-swap system is now running!');
        console.log('   - Make changes to Lambda functions to see hot-swapping in action');
        console.log('   - Press Ctrl+C to stop\n');
        // Handle graceful shutdown
        process.on('SIGINT', async () => {
            console.log('\n🛑 Shutting down hot-swap system...');
            try {
                await hotSwapManager.stop();
                await samManager.stop();
                await fileWatcher.stop();
                console.log('✅ Hot-swap system stopped gracefully');
                process.exit(0);
            }
            catch (error) {
                console.error('❌ Error during shutdown:', error);
                process.exit(1);
            }
        });
        // Keep process alive
        await new Promise(() => { }); // Run indefinitely
    }
    catch (error) {
        console.error('❌ Error:', error);
        process.exit(1);
    }
}
function setupEventListeners(hotSwapManager) {
    console.log('📡 Setting up event listeners...');
    // Hot-swap events
    hotSwapManager.on('swapStarted', (event) => {
        console.log(`🔄 Hot-swap started: ${event.functionName} (${event.id})`);
    });
    hotSwapManager.on('swapCompleted', (event) => {
        const status = event.success ? '✅' : '❌';
        const time = `${event.totalTime}ms`;
        console.log(`${status} Hot-swap completed: ${event.functionName} in ${time}`);
        if (!event.success) {
            console.log(`   Error: ${event.error}`);
            if (event.rollbackPerformed) {
                console.log('   🔄 Rollback performed');
            }
        }
    });
    // Validation events
    hotSwapManager.on('validationCompleted', (result) => {
        const status = result.success ? '✅' : '❌';
        console.log(`${status} Validation completed: ${result.functionName} (${result.duration}ms)`);
        if (!result.success) {
            const failedChecks = result.checks.filter(c => !c.success);
            console.log(`   Failed checks: ${failedChecks.map(c => c.name).join(', ')}`);
        }
    });
    // Health monitoring events
    hotSwapManager.on('healthCheckCompleted', (report) => {
        const healthStatus = report.overallHealth === 'healthy' ? '💚' :
            report.overallHealth === 'warning' ? '⚠️' : '🔴';
        console.log(`${healthStatus} Health check: ${report.healthyFunctions}/${report.totalFunctions} functions healthy`);
    });
    hotSwapManager.on('alertCreated', (alert) => {
        const alertIcon = alert.type === 'warning' ? '⚠️' : '🚨';
        console.log(`${alertIcon} Alert: ${alert.message} (${alert.functionName})`);
    });
    hotSwapManager.on('autoRollbackTriggered', (event) => {
        console.log(`🔄 Auto-rollback triggered for ${event.functionName}`);
    });
    console.log('✅ Event listeners set up');
}
function displayStatus(hotSwapManager) {
    const status = hotSwapManager.getStatus();
    console.log('\n📊 Hot-Swap System Status');
    console.log('=========================');
    console.log(`Enabled: ${status.isEnabled ? '✅' : '❌'}`);
    console.log(`Auto-swap: ${status.hotSwapStatus.isEnabled ? '✅' : '❌'}`);
    console.log(`Validation: ${status.validationEnabled ? '✅' : '❌'}`);
    console.log(`Health monitoring: ${status.healthMonitoringEnabled ? '✅' : '❌'}`);
    console.log(`Active swaps: ${status.activeSwaps.length}`);
    console.log(`Queued swaps: ${status.queuedSwaps.length}`);
    if (status.lastMonitoringReport) {
        const report = status.lastMonitoringReport;
        console.log(`Overall health: ${report.overallHealth}`);
        console.log(`Functions: ${report.healthyFunctions}H ${report.warningFunctions}W ${report.errorFunctions}E`);
    }
}
async function demonstrateOperations(hotSwapManager) {
    console.log('\n🎮 Demonstrating hot-swap operations...');
    try {
        // Get available functions
        const buildManager = hotSwapManager['buildManager'];
        const functions = buildManager.getLambdaFunctions();
        if (functions.length === 0) {
            console.log('⚠️  No Lambda functions found to demonstrate with');
            return;
        }
        const testFunction = functions[0].name;
        console.log(`📝 Using function '${testFunction}' for demonstration`);
        // Manual validation
        console.log('🔍 Performing manual validation...');
        const validationResult = await hotSwapManager.validateFunction(testFunction);
        console.log(`   Result: ${validationResult.success ? '✅' : '❌'} (${validationResult.duration}ms)`);
        // Manual hot-swap (if validation passed)
        if (validationResult.success) {
            console.log('🔥 Performing manual hot-swap...');
            const swapResult = await hotSwapManager.swapFunction(testFunction);
            console.log(`   Result: ${swapResult.success ? '✅' : '❌'} (${swapResult.totalTime}ms)`);
        }
        // Display histories
        console.log('\n📈 Recent activity:');
        const swapHistory = hotSwapManager.getSwapHistory(3);
        const validationHistory = hotSwapManager.getValidationHistory(undefined, 3);
        console.log(`   Recent swaps: ${swapHistory.length}`);
        console.log(`   Recent validations: ${validationHistory.length}`);
    }
    catch (error) {
        console.error('❌ Error during demonstration:', error);
    }
}
// Run the example
if (require.main === module) {
    main().catch(console.error);
}
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiaG90LXN3YXAtZXhhbXBsZS5qcyIsInNvdXJjZVJvb3QiOiIiLCJzb3VyY2VzIjpbImhvdC1zd2FwLWV4YW1wbGUudHMiXSwibmFtZXMiOltdLCJtYXBwaW5ncyI6Ijs7QUFFQTs7Ozs7R0FLRzs7Ozs7QUF5UU0sb0JBQUk7QUF2UWIsb0RBQWdEO0FBQ2hELGdEQUFpRDtBQUNqRCxrREFBOEM7QUFDOUMsMERBQXFEO0FBQ3JELHNEQUFrRDtBQUNsRCxnREFBd0I7QUFFeEIsS0FBSyxVQUFVLElBQUk7SUFDakIsT0FBTyxDQUFDLEdBQUcsQ0FBQyw0QkFBNEIsQ0FBQyxDQUFDO0lBQzFDLE9BQU8sQ0FBQyxHQUFHLENBQUMsOEJBQThCLENBQUMsQ0FBQztJQUU1QyxJQUFJLENBQUM7UUFDSCxxQkFBcUI7UUFDckIsTUFBTSxNQUFNLEdBQUcsOEJBQWEsQ0FBQyxVQUFVLEVBQUUsQ0FBQztRQUMxQyxNQUFNLE9BQU8sR0FBRyxPQUFPLENBQUMsR0FBRyxFQUFFLENBQUM7UUFFOUIsMkJBQTJCO1FBQzNCLE9BQU8sQ0FBQyxHQUFHLENBQUMsa0NBQWtDLENBQUMsQ0FBQztRQUNoRCxNQUFNLFlBQVksR0FBRyxJQUFJLDRCQUFZLENBQUM7WUFDcEMsT0FBTztZQUNQLFVBQVUsRUFBRSxDQUFDLGFBQWEsQ0FBQztZQUMzQixTQUFTLEVBQUUsTUFBTTtZQUNqQixTQUFTLEVBQUUsSUFBSTtZQUNmLGNBQWMsRUFBRSxJQUFJO1lBQ3BCLGlCQUFpQixFQUFFLENBQUM7WUFDcEIsZ0JBQWdCLEVBQUUsSUFBSTtZQUN0QixlQUFlLEVBQUUsSUFBSTtTQUN0QixDQUFDLENBQUM7UUFFSCxNQUFNLFlBQVksQ0FBQyxVQUFVLEVBQUUsQ0FBQztRQUNoQyxPQUFPLENBQUMsR0FBRyxDQUFDLDZCQUE2QixDQUFDLENBQUM7UUFFM0MsK0JBQStCO1FBQy9CLE9BQU8sQ0FBQyxHQUFHLENBQUMsc0NBQXNDLENBQUMsQ0FBQztRQUNwRCxNQUFNLFVBQVUsR0FBRyxJQUFJLDZCQUFlLENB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XG5cbi8qKlxuICogSG90LVN3YXAgU3lzdGVtIEV4YW1wbGVcbiAqIFxuICogVGhpcyBleGFtcGxlIGRlbW9uc3RyYXRlcyBob3cgdG8gdXNlIHRoZSBob3Qtc3dhcCBkZXBsb3ltZW50IHN5c3RlbVxuICogZm9yIGxvY2FsIExhbWJkYSBkZXZlbG9wbWVudCB3aXRoIHplcm8tZG93bnRpbWUgdXBkYXRlcy5cbiAqL1xuXG5pbXBvcnQgeyBCdWlsZE1hbmFnZXIgfSBmcm9tICcuLi9idWlsZC1tYW5hZ2VyJztcbmltcG9ydCB7IFNBTUxvY2FsTWFuYWdlciB9IGZyb20gJy4uL3NhbS1tYW5hZ2VyJztcbmltcG9ydCB7IEZpbGVXYXRjaGVyIH0gZnJvbSAnLi4vZmlsZS13YXRjaGVyJztcbmltcG9ydCB7IEhvdFN3YXBNYW5hZ2VyIH0gZnJvbSAnLi4vaG90LXN3YXAtbWFuYWdlcic7XG5pbXBvcnQgeyBjb25maWdNYW5hZ2VyIH0gZnJvbSAnLi4vY29uZmlnLW1hbmFnZXInO1xuaW1wb3J0IHBhdGggZnJvbSAncGF0aCc7XG5cbmFzeW5jIGZ1bmN0aW9uIG1haW4oKSB7XG4gIGNvbnNvbGUubG9nKCfwn5qAIEhvdC1Td2FwIFN5c3RlbSBFeGFtcGxlJyk7XG4gIGNvbnNvbGUubG9nKCc9PT09PT09PT09PT09PT09PT09PT09PT09PVxcbicpO1xuXG4gIHRyeSB7XG4gICAgLy8gTG9hZCBjb25maWd1cmF0aW9uXG4gICAgY29uc3QgY29uZmlnID0gY29uZmlnTWFuYWdlci5sb2FkQ29uZmlnKCk7XG4gICAgY29uc3Qgcm9vdERpciA9IHByb2Nlc3MuY3dkKCk7XG5cbiAgICAvLyBJbml0aWFsaXplIGJ1aWxkIG1hbmFnZXJcbiAgICBjb25zb2xlLmxvZygn8J+TpiBJbml0aWFsaXppbmcgYnVpbGQgbWFuYWdlci4uLicpO1xuICAgIGNvbnN0IGJ1aWxkTWFuYWdlciA9IG5ldyBCdWlsZE1hbmFnZXIoe1xuICAgICAgcm9vdERpcixcbiAgICAgIGxhbWJkYURpcnM6IFsnc3JjL2xhbWJkYXMnXSxcbiAgICAgIG91dHB1dERpcjogJ2Rpc3QnLFxuICAgICAgd2F0Y2hNb2RlOiB0cnVlLFxuICAgICAgcGFyYWxsZWxCdWlsZHM6IHRydWUsXG4gICAgICBtYXhQYXJhbGxlbEJ1aWxkczogMyxcbiAgICAgIGVuYWJsZVZhbGlkYXRpb246IHRydWUsXG4gICAgICBlbmFibGVSZXBvcnRpbmc6IHRydWVcbiAgICB9KTtcblxuICAgIGF3YWl0IGJ1aWxkTWFuYWdlci5pbml0aWFsaXplKCk7XG4gICAgY29uc29sZS5sb2coJ+KchSBCdWlsZCBtYW5hZ2VyIGluaXRpYWxpemVkJyk7XG5cbiAgICAvLyBJbml0aWFsaXplIFNBTSBMb2NhbCBtYW5hZ2VyXG4gICAgY29uc29sZS5sb2coJ/CflKcgSW5pdGlhbGl6aW5nIFNBTSBMb2NhbCBtYW5hZ2VyLi4uJyk7XG4gICAgY29uc3Qgc2FtTWFuYWdlciA9IG5ldyBTQU1Mb2NhbE1hbmFnZXIoe1xuICAgICAgdGVtcGxhdGVQYXRoOiBwYXRoLmpvaW4ocm9vdERpciwgJ3NyYy9sb2NhbC1kZXYvdGVtcGxhdGUueWFtbCcpLFxuICAgICAgcG9ydDogY29uZmlnLnNlcnZlci5zYW1Qb3J0LFxuICAgICAgZW52VmFyc0ZpbGU6IHBhdGguam9pbihyb290RGlyLCAnc3JjL2xvY2FsLWRldi9zYW0tZW52LXZhcnMuanNvbicpXG4gICAgfSk7XG5cbiAgICBjb25zb2xlLmxvZygn4pyFIFNBTSBMb2NhbCBtYW5hZ2VyIGluaXRpYWxpemVkJyk7XG5cbiAgICAvLyBJbml0aWFsaXplIGZpbGUgd2F0Y2hlclxuICAgIGNvbnNvbGUubG9nKCfwn5GAIEluaXRpYWxpemluZyBmaWxlIHdhdGNoZXIuLi4nKTtcbiAgICBjb25zdCBmaWxlV2F0Y2hlciA9IG5ldyBGaWxlV2F0Y2hlcih7XG4gICAgICByb290RGlyLFxuICAgICAgd2F0Y2hQYXRoczogWydzcmMvbGFtYmRhcyddLFxuICAgICAgaWdub3JlUGF0dGVybnM6IFsnKiovbm9kZV9tb2R1bGVzLyoqJywgJyoqL2Rpc3QvKionLCAnKiovKi50ZXN0LnRzJ10sXG4gICAgICBkZWJvdW5jZU1zOiAxMDAwLFxuICAgICAgYmF0Y2hDaGFuZ2VzOiB0cnVlLFxuICAgICAgYmF0Y2hUaW1lb3V0TXM6IDMwMDBcbiAgICB9KTtcblxuICAgIGNvbnNvbGUubG9nKCfinIUgRmlsZSB3YXRjaGVyIGluaXRpYWxpemVkJyk7XG5cbiAgICAvLyBJbml0aWFsaXplIGhvdC1zd2FwIG1hbmFnZXJcbiAgICBjb25zb2xlLmxvZygn8J+UpSBJbml0aWFsaXppbmcgaG90LXN3YXAgbWFuYWdlci4uLicpO1xuICAgIGNvbnN0IGhvdFN3YXBNYW5hZ2VyID0gbmV3IEhvdFN3YXBNYW5hZ2VyKFxuICAgICAgYnVpbGRNYW5hZ2VyLFxuICAgICAgc2FtTWFuYWdlcixcbiAgICAgIGZpbGVXYXRjaGVyLFxuICAgICAge1xuICAgICAgICBlbmFibGVBdXRvU3dhcDogdHJ1ZSxcbiAgICAgICAgZW5hYmxlSGVhbHRoTW9uaXRvcmluZzogdHJ1ZSxcbiAgICAgICAgZW5hYmxlVmFsaWRhdGlvbjogdHJ1ZSxcbiAgICAgICAgaG90U3dhcDoge1xuICAgICAgICAgIGRlYm91bmNlTXM6IDIwMDAsXG4gICAgICAgICAgcm9sbGJhY2tPbkZhaWx1cmU6IHRydWUsXG4gICAgICAgICAgZW5hYmxlQmF0Y2hTd2FwOiB0cnVlXG4gICAgICAgIH0sXG4gICAgICAgIHZhbGlkYXRpb246IHtcbiAgICAgICAgICBoZWFsdGhDaGVja1RpbWVvdXQ6IDEwMDAwLFxuICAgICAgICAgIGVuYWJsZVBlcmZvcm1hbmNlVmFsaWRhdGlvbjogdHJ1ZSxcbiAgICAgICAgICBwZXJmb3JtYW5jZVRocmVzaG9sZHM6IHtcbiAgICAgICAgICAgIG1heFJlc3BvbnNlVGltZTogNTAwMCxcbiAgICAgICAgICAgIG1heE1lbW9yeVVzYWdlOiA1MTIgKiAxMDI0ICogMTAyNCxcbiAgICAgICAgICAgIG1heENwdVVzYWdlOiA4MCxcbiAgICAgICAgICAgIG1pblN1Y2Nlc3NSYXRlOiA5NVxuICAgICAgICAgIH1cbiAgICAgICAgfSxcbiAgICAgICAgaGVhbHRoTW9uaXRvcjoge1xuICAgICAgICAgIG1vbml0b3JpbmdJbnRlcnZhbDogMzAwMDAsXG4gICAgICAgICAgYXV0b1JvbGxiYWNrRW5hYmxlZDogdHJ1ZSxcbiAgICAgICAgICBhbGVydFRocmVzaG9sZHM6IHtcbiAgICAgICAgICAgIHJlc3BvbnNlVGltZVdhcm5pbmc6IDMwMDAsXG4gICAgICAgICAgICByZXNwb25zZVRpbWVFcnJvcjogNTAwMCxcbiAgICAgICAgICAgIGVycm9yUmF0ZVdhcm5pbmc6IDUsXG4gICAgICAgICAgICBlcnJvclJhdGVFcnJvcjogMTAsXG4gICAgICAgICAgICBhdmFpbGFiaWxpdHlXYXJuaW5nOiA5OCxcbiAgICAgICAgICAgIGF2YWlsYWJpbGl0eUVycm9yOiA5NVxuICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgfVxuICAgICk7XG5cbiAgICBhd2FpdCBob3RTd2FwTWFuYWdlci5pbml0aWFsaXplKCk7XG4gICAgY29uc29sZS5sb2coJ+KchSBIb3Qtc3dhcCBtYW5hZ2VyIGluaXRpYWxpemVkJyk7XG5cbiAgICAvLyBTZXQgdXAgZXZlbnQgbGlzdGVuZXJzXG4gICAgc2V0dXBFdmVudExpc3RlbmVycyhob3RTd2FwTWFuYWdlcik7XG5cbiAgICAvLyBTdGFydCBTQU0gTG9jYWxcbiAgICBjb25zb2xlLmxvZygn8J+agCBTdGFydGluZyBTQU0gTG9jYWwuLi4nKTtcbiAgICBhd2FpdCBzYW1NYW5hZ2VyLnN0YXJ0KCk7XG4gICAgY29uc29sZS5sb2coJ+KchSBTQU0gTG9jYWwgc3RhcnRlZCcpO1xuXG4gICAgLy8gU3RhcnQgaG90LXN3YXAgc3lzdGVtXG4gICAgY29uc29sZS5sb2coJ/CflKUgU3RhcnRpbmcgaG90LXN3YXAgc3lzdGVtLi4uJyk7XG4gICAgYXdhaXQgaG90U3dhcE1hbmFnZXIuc3RhcnQoKTtcbiAgICBjb25zb2xlLmxvZygn4pyFIEhvdC1zd2FwIHN5c3RlbSBzdGFydGVkJyk7XG5cbiAgICAvLyBEaXNwbGF5IHN0YXR1c1xuICAgIGRpc3BsYXlTdGF0dXMoaG90U3dhcE1hbmFnZXIpO1xuXG4gICAgLy8gRXhhbXBsZSBvcGVyYXRpb25zXG4gICAgYXdhaXQgZGVtb25zdHJhdGVPcGVyYXRpb25zKGhvdFN3YXBNYW5hZ2VyKTtcblxuICAgIC8vIEtlZXAgdGhlIHByb2Nlc3MgcnVubmluZ1xuICAgIGNvbnNvbGUubG9nKCdcXG7wn46vIEhvdC1zd2FwIHN5c3RlbSBpcyBub3cgcnVubmluZyEnKTtcbiAgICBjb25zb2xlLmxvZygnICAgLSBNYWtlIGNoYW5nZXMgdG8gTGFtYmRhIGZ1bmN0aW9ucyB0byBzZWUgaG90LXN3YXBwaW5nIGluIGFjdGlvbicpO1xuICAgIGNvbnNvbGUubG9nKCcgICAtIFByZXNzIEN0cmwrQyB0byBzdG9wXFxuJyk7XG5cbiAgICAvLyBIYW5kbGUgZ3JhY2VmdWwgc2h1dGRvd25cbiAgICBwcm9jZXNzLm9uKCdTSUdJTlQnLCBhc3luYyAoKSA9PiB7XG4gICAgICBjb25zb2xlLmxvZygnXFxu8J+bkSBTaHV0dGluZyBkb3duIGhvdC1zd2FwIHN5c3RlbS4uLicpO1xuICAgICAgXG4gICAgICB0cnkge1xuICAgICAgICBhd2FpdCBob3RTd2FwTWFuYWdlci5zdG9wKCk7XG4gICAgICAgIGF3YWl0IHNhbU1hbmFnZXIuc3RvcCgpO1xuICAgICAgICBhd2FpdCBmaWxlV2F0Y2hlci5zdG9wKCk7XG4gICAgICAgIGNvbnNvbGUubG9nKCfinIUgSG90LXN3YXAgc3lzdGVtIHN0b3BwZWQgZ3JhY2VmdWxseScpO1xuICAgICAgICBwcm9jZXNzLmV4aXQoMCk7XG4gICAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgICBjb25zb2xlLmVycm9yKCfinYwgRXJyb3IgZHVyaW5nIHNodXRkb3duOicsIGVycm9yKTtcbiAgICAgICAgcHJvY2Vzcy5leGl0KDEpO1xuICAgICAgfVxuICAgIH0pO1xuXG4gICAgLy8gS2VlcCBwcm9jZXNzIGFsaXZlXG4gICAgYXdhaXQgbmV3IFByb21pc2UoKCkgPT4ge30pOyAvLyBSdW4gaW5kZWZpbml0ZWx5XG5cbiAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICBjb25zb2xlLmVycm9yKCfinYwgRXJyb3I6JywgZXJyb3IpO1xuICAgIHByb2Nlc3MuZXhpdCgxKTtcbiAgfVxufVxuXG5mdW5jdGlvbiBzZXR1cEV2ZW50TGlzdGVuZXJzKGhvdFN3YXBNYW5hZ2VyOiBIb3RTd2FwTWFuYWdlcikge1xuICBjb25zb2xlLmxvZygn8J+ToSBTZXR0aW5nIHVwIGV2ZW50IGxpc3RlbmVycy4uLicpO1xuXG4gIC8vIEhvdC1zd2FwIGV2ZW50c1xuICBob3RTd2FwTWFuYWdlci5vbignc3dhcFN0YXJ0ZWQnLCAoZXZlbnQpID0+IHtcbiAgICBjb25zb2xlLmxvZyhg8J+UhCBIb3Qtc3dhcCBzdGFydGVkOiAke2V2ZW50LmZ1bmN0aW9uTmFtZX0gKCR7ZXZlbnQuaWR9KWApO1xuICB9KTtcblxuICBob3RTd2FwTWFuYWdlci5vbignc3dhcENvbXBsZXRlZCcsIChldmVudCkgPT4ge1xuICAgIGNvbnN0IHN0YXR1cyA9IGV2ZW50LnN1Y2Nlc3MgPyAn4pyFJyA6ICfinYwnO1xuICAgIGNvbnN0IHRpbWUgPSBgJHtldmVudC50b3RhbFRpbWV9bXNgO1xuICAgIGNvbnNvbGUubG9nKGAke3N0YXR1c30gSG90LXN3YXAgY29tcGxldGVkOiAke2V2ZW50LmZ1bmN0aW9uTmFtZX0gaW4gJHt0aW1lfWApO1xuICAgIFxuICAgIGlmICghZXZlbnQuc3VjY2Vzcykge1xuICAgICAgY29uc29sZS5sb2coYCAgIEVycm9yOiAke2V2ZW50LmVycm9yfWApO1xuICAgICAgaWYgKGV2ZW50LnJvbGxiYWNrUGVyZm9ybWVkKSB7XG4gICAgICAgIGNvbnNvbGUubG9nKCcgICDwn5SEIFJvbGxiYWNrIHBlcmZvcm1lZCcpO1xuICAgICAgfVxuICAgIH1cbiAgfSk7XG5cbiAgLy8gVmFsaWRhdGlvbiBldmVudHNcbiAgaG90U3dhcE1hbmFnZXIub24oJ3ZhbGlkYXRpb25Db21wbGV0ZWQnLCAocmVzdWx0KSA9PiB7XG4gICAgY29uc3Qgc3RhdHVzID0gcmVzdWx0LnN1Y2Nlc3MgPyAn4pyFJyA6ICfinYwnO1xuICAgIGNvbnNvbGUubG9nKGAke3N0YXR1c30gVmFsaWRhdGlvbiBjb21wbGV0ZWQ6ICR7cmVzdWx0LmZ1bmN0aW9uTmFtZX0gKCR7cmVzdWx0LmR1cmF0aW9ufW1zKWApO1xuICAgIFxuICAgIGlmICghcmVzdWx0LnN1Y2Nlc3MpIHtcbiAgICAgIGNvbnN0IGZhaWxlZENoZWNrcyA9IHJlc3VsdC5jaGVja3MuZmlsdGVyKGMgPT4gIWMuc3VjY2Vzcyk7XG4gICAgICBjb25zb2xlLmxvZyhgICAgRmFpbGVkIGNoZWNrczogJHtmYWlsZWRDaGVja3MubWFwKGMgPT4gYy5uYW1lKS5qb2luKCcsICcpfWApO1xuICAgIH1cbiAgfSk7XG5cbiAgLy8gSGVhbHRoIG1vbml0b3JpbmcgZXZlbnRzXG4gIGhvdFN3YXBNYW5hZ2VyLm9uKCdoZWFsdGhDaGVja0NvbXBsZXRlZCcsIChyZXBvcnQpID0+IHtcbiAgICBjb25zdCBoZWFsdGhTdGF0dXMgPSByZXBvcnQub3ZlcmFsbEhlYWx0aCA9PT0gJ2hlYWx0aHknID8gJ/CfkponIDogXG4gICAgICAgICAgICAgICAgICAgICAgICByZXBvcnQub3ZlcmFsbEhlYWx0aCA9PT0gJ3dhcm5pbmcnID8gJ+KaoO+4jycgOiAn8J+UtCc7XG4gICAgY29uc29sZS5sb2coYCR7aGVhbHRoU3RhdHVzfSBIZWFsdGggY2hlY2s6ICR7cmVwb3J0LmhlYWx0aHlGdW5jdGlvbnN9LyR7cmVwb3J0LnRvdGFsRnVuY3Rpb25zfSBmdW5jdGlvbnMgaGVhbHRoeWApO1xuICB9KTtcblxuICBob3RTd2FwTWFuYWdlci5vbignYWxlcnRDcmVhdGVkJywgKGFsZXJ0KSA9PiB7XG4gICAgY29uc3QgYWxlcnRJY29uID0gYWxlcnQudHlwZSA9PT0gJ3dhcm5pbmcnID8gJ+KaoO+4jycgOiAn8J+aqCc7XG4gICAgY29uc29sZS5sb2coYCR7YWxlcnRJY29ufSBBbGVydDogJHthbGVydC5tZXNzYWdlfSAoJHthbGVydC5mdW5jdGlvbk5hbWV9KWApO1xuICB9KTtcblxuICBob3RTd2FwTWFuYWdlci5vbignYXV0b1JvbGxiYWNrVHJpZ2dlcmVkJywgKGV2ZW50KSA9PiB7XG4gICAgY29uc29sZS5sb2coYPCflIQgQXV0by1yb2xsYmFjayB0cmlnZ2VyZWQgZm9yICR7ZXZlbnQuZnVuY3Rpb25OYW1lfWApO1xuICB9KTtcblxuICBjb25zb2xlLmxvZygn4pyFIEV2ZW50IGxpc3RlbmVycyBzZXQgdXAnKTtcbn1cblxuZnVuY3Rpb24gZGlzcGxheVN0YXR1cyhob3RTd2FwTWFuYWdlcjogSG90U3dhcE1hbmFnZXIpIHtcbiAgY29uc3Qgc3RhdHVzID0gaG90U3dhcE1hbmFnZXIuZ2V0U3RhdHVzKCk7XG4gIFxuICBjb25zb2xlLmxvZygnXFxu8J+TiiBIb3QtU3dhcCBTeXN0ZW0gU3RhdHVzJyk7XG4gIGNvbnNvbGUubG9nKCc9PT09PT09PT09PT09PT09PT09PT09PT09Jyk7XG4gIGNvbnNvbGUubG9nKGBFbmFibGVkOiAke3N0YXR1cy5pc0VuYWJsZWQgPyAn4pyFJyA6ICfinYwnfWApO1xuICBjb25zb2xlLmxvZyhgQXV0by1zd2FwOiAke3N0YXR1cy5ob3RTd2FwU3RhdHVzLmlzRW5hYmxlZCA/ICfinIUnIDogJ+KdjCd9YCk7XG4gIGNvbnNvbGUubG9nKGBWYWxpZGF0aW9uOiAke3N0YXR1cy52YWxpZGF0aW9uRW5hYmxlZCA/ICfinIUnIDogJ+KdjCd9YCk7XG4gIGNvbnNvbGUubG9nKGBIZWFsdGggbW9uaXRvcmluZzogJHtzdGF0dXMuaGVhbHRoTW9uaXRvcmluZ0VuYWJsZWQgPyAn4pyFJyA6ICfinYwnfWApO1xuICBjb25zb2xlLmxvZyhgQWN0aXZlIHN3YXBzOiAke3N0YXR1cy5hY3RpdmVTd2Fwcy5sZW5ndGh9YCk7XG4gIGNvbnNvbGUubG9nKGBRdWV1ZWQgc3dhcHM6ICR7c3RhdHVzLnF1ZXVlZFN3YXBzLmxlbmd0aH1gKTtcbiAgXG4gIGlmIChzdGF0dXMubGFzdE1vbml0b3JpbmdSZXBvcnQpIHtcbiAgICBjb25zdCByZXBvcnQgPSBzdGF0dXMubGFzdE1vbml0b3JpbmdSZXBvcnQ7XG4gICAgY29uc29sZS5sb2coYE92ZXJhbGwgaGVhbHRoOiAke3JlcG9ydC5vdmVyYWxsSGVhbHRofWApO1xuICAgIGNvbnNvbGUubG9nKGBGdW5jdGlvbnM6ICR7cmVwb3J0LmhlYWx0aHlGdW5jdGlvbnN9SCAke3JlcG9ydC53YXJuaW5nRnVuY3Rpb25zfVcgJHtyZXBvcnQuZXJyb3JGdW5jdGlvbnN9RWApO1xuICB9XG59XG5cbmFzeW5jIGZ1bmN0aW9uIGRlbW9uc3RyYXRlT3BlcmF0aW9ucyhob3RTd2FwTWFuYWdlcjogSG90U3dhcE1hbmFnZXIpIHtcbiAgY29uc29sZS5sb2coJ1xcbvCfjq4gRGVtb25zdHJhdGluZyBob3Qtc3dhcCBvcGVyYXRpb25zLi4uJyk7XG5cbiAgdHJ5IHtcbiAgICAvLyBHZXQgYXZhaWxhYmxlIGZ1bmN0aW9uc1xuICAgIGNvbnN0IGJ1aWxkTWFuYWdlciA9IGhvdFN3YXBNYW5hZ2VyWydidWlsZE1hbmFnZXInXTtcbiAgICBjb25zdCBmdW5jdGlvbnMgPSBidWlsZE1hbmFnZXIuZ2V0TGFtYmRhRnVuY3Rpb25zKCk7XG4gICAgXG4gICAgaWYgKGZ1bmN0aW9ucy5sZW5ndGggPT09IDApIHtcbiAgICAgIGNvbnNvbGUubG9nKCfimqDvuI8gIE5vIExhbWJkYSBmdW5jdGlvbnMgZm91bmQgdG8gZGVtb25zdHJhdGUgd2l0aCcpO1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGNvbnN0IHRlc3RGdW5jdGlvbiA9IGZ1bmN0aW9uc1swXS5uYW1lO1xuICAgIGNvbnNvbGUubG9nKGDwn5OdIFVzaW5nIGZ1bmN0aW9uICcke3Rlc3RGdW5jdGlvbn0nIGZvciBkZW1vbnN0cmF0aW9uYCk7XG5cbiAgICAvLyBNYW51YWwgdmFsaWRhdGlvblxuICAgIGNvbnNvbGUubG9nKCfwn5SNIFBlcmZvcm1pbmcgbWFudWFsIHZhbGlkYXRpb24uLi4nKTtcbiAgICBjb25zdCB2YWxpZGF0aW9uUmVzdWx0ID0gYXdhaXQgaG90U3dhcE1hbmFnZXIudmFsaWRhdGVGdW5jdGlvbih0ZXN0RnVuY3Rpb24pO1xuICAgIGNvbnNvbGUubG9nKGAgICBSZXN1bHQ6ICR7dmFsaWRhdGlvblJlc3VsdC5zdWNjZXNzID8gJ+KchScgOiAn4p2MJ30gKCR7dmFsaWRhdGlvblJlc3VsdC5kdXJhdGlvbn1tcylgKTtcblxuICAgIC8vIE1hbnVhbCBob3Qtc3dhcCAoaWYgdmFsaWRhdGlvbiBwYXNzZWQpXG4gICAgaWYgKHZhbGlkYXRpb25SZXN1bHQuc3VjY2Vzcykge1xuICAgICAgY29uc29sZS5sb2coJ/CflKUgUGVyZm9ybWluZyBtYW51YWwgaG90LXN3YXAuLi4nKTtcbiAgICAgIGNvbnN0IHN3YXBSZXN1bHQgPSBhd2FpdCBob3RTd2FwTWFuYWdlci5zd2FwRnVuY3Rpb24odGVzdEZ1bmN0aW9uKTtcbiAgICAgIGNvbnNvbGUubG9nKGAgICBSZXN1bHQ6ICR7c3dhcFJlc3VsdC5zdWNjZXNzID8gJ+KchScgOiAn4p2MJ30gKCR7c3dhcFJlc3VsdC50b3RhbFRpbWV9bXMpYCk7XG4gICAgfVxuXG4gICAgLy8gRGlzcGxheSBoaXN0b3JpZXNcbiAgICBjb25zb2xlLmxvZygnXFxu8J+TiCBSZWNlbnQgYWN0aXZpdHk6Jyk7XG4gICAgY29uc3Qgc3dhcEhpc3RvcnkgPSBob3RTd2FwTWFuYWdlci5nZXRTd2FwSGlzdG9yeSgzKTtcbiAgICBjb25zdCB2YWxpZGF0aW9uSGlzdG9yeSA9IGhvdFN3YXBNYW5hZ2VyLmdldFZhbGlkYXRpb25IaXN0b3J5KHVuZGVmaW5lZCwgMyk7XG4gICAgXG4gICAgY29uc29sZS5sb2coYCAgIFJlY2VudCBzd2FwczogJHtzd2FwSGlzdG9yeS5sZW5ndGh9YCk7XG4gICAgY29uc29sZS5sb2coYCAgIFJlY2VudCB2YWxpZGF0aW9uczogJHt2YWxpZGF0aW9uSGlzdG9yeS5sZW5ndGh9YCk7XG5cbiAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICBjb25zb2xlLmVycm9yKCfinYwgRXJyb3IgZHVyaW5nIGRlbW9uc3RyYXRpb246JywgZXJyb3IpO1xuICB9XG59XG5cbi8vIFJ1biB0aGUgZXhhbXBsZVxuaWYgKHJlcXVpcmUubWFpbiA9PT0gbW9kdWxlKSB7XG4gIG1haW4oKS5jYXRjaChjb25zb2xlLmVycm9yKTtcbn1cblxuZXhwb3J0IHsgbWFpbiB9OyJdfQ==