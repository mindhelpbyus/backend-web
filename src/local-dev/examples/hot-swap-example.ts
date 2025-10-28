#!/usr/bin/env node

/**
 * Hot-Swap System Example
 * 
 * This example demonstrates how to use the hot-swap deployment system
 * for local Lambda development with zero-downtime updates.
 */

import { BuildManager } from '../build-manager';
import { SAMLocalManager } from '../sam-manager';
import { FileWatcher } from '../file-watcher';
import { HotSwapManager } from '../hot-swap-manager';
import { configManager } from '../config-manager';
import path from 'path';

async function main() {
  console.log('🚀 Hot-Swap System Example');
  console.log('==========================\n');

  try {
    // Load configuration
    const config = configManager.loadConfig();
    const rootDir = process.cwd();

    // Initialize build manager
    console.log('📦 Initializing build manager...');
    const buildManager = new BuildManager({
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
    const samManager = new SAMLocalManager({
      templatePath: path.join(rootDir, 'src/local-dev/template.yaml'),
      port: config.server.samPort,
      envVarsFile: path.join(rootDir, 'src/local-dev/sam-env-vars.json')
    });

    console.log('✅ SAM Local manager initialized');

    // Initialize file watcher
    console.log('👀 Initializing file watcher...');
    const fileWatcher = new FileWatcher({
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
    const hotSwapManager = new HotSwapManager(
      buildManager,
      samManager,
      fileWatcher,
      {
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
      }
    );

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
      } catch (error) {
        console.error('❌ Error during shutdown:', error);
        process.exit(1);
      }
    });

    // Keep process alive
    await new Promise(() => {}); // Run indefinitely

  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  }
}

function setupEventListeners(hotSwapManager: HotSwapManager) {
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

function displayStatus(hotSwapManager: HotSwapManager) {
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

async function demonstrateOperations(hotSwapManager: HotSwapManager) {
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

  } catch (error) {
    console.error('❌ Error during demonstration:', error);
  }
}

// Run the example
if (require.main === module) {
  main().catch(console.error);
}

export { main };