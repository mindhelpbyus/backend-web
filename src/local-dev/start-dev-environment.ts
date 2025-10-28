#!/usr/bin/env ts-node

/**
 * Main entry point for starting the local development environment
 * This script provides a comprehensive startup experience with proper error handling
 */

import { StartupOrchestrator } from './startup-orchestrator';
import { createLogger } from '../../shared/logger';
import * as process from 'process';

const logger = createLogger('start-dev-environment');

interface CLIOptions {
  action: 'start' | 'stop' | 'restart' | 'status' | 'logs';
  verbose: boolean;
  skipHealthChecks: boolean;
  skipTestData: boolean;
}

function parseArguments(): CLIOptions {
  const args = process.argv.slice(2);
  
  const options: CLIOptions = {
    action: 'start',
    verbose: false,
    skipHealthChecks: false,
    skipTestData: false
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    
    switch (arg) {
      case 'start':
      case 'stop':
      case 'restart':
      case 'status':
      case 'logs':
        options.action = arg;
        break;
      case '--verbose':
      case '-v':
        options.verbose = true;
        break;
      case '--skip-health-checks':
        options.skipHealthChecks = true;
        break;
      case '--skip-test-data':
        options.skipTestData = true;
        break;
      case '--help':
      case '-h':
        displayHelp();
        process.exit(0);
        break;
      default:
        console.error(`Unknown argument: ${arg}`);
        displayHelp();
        process.exit(1);
    }
  }

  return options;
}

function displayHelp(): void {
  console.log(`
🚀 Local Development Environment Manager

Usage: npm run dev:start [action] [options]

Actions:
  start     Start the complete local development environment (default)
  stop      Stop all services and clean up resources
  restart   Stop and then start the environment
  status    Show current status of all services
  logs      Show logs from all services

Options:
  --verbose, -v           Enable verbose logging
  --skip-health-checks    Skip health check validation
  --skip-test-data        Skip automatic test data seeding
  --help, -h              Show this help message

Examples:
  npm run dev:start                    # Start with default settings
  npm run dev:start --verbose         # Start with verbose logging
  npm run dev:start stop              # Stop the environment
  npm run dev:start restart --verbose # Restart with verbose logging
  npm run dev:start status            # Check service status

Environment Variables:
  NODE_ENV=local          Set environment (local, test, aws)
  LOG_LEVEL=debug         Set logging level (debug, info, warn, error)
  SKIP_DOCKER=true        Skip Docker services (for CI/testing)
  
For more information, see: src/local-dev/README.md
`);
}

async function handleStart(orchestrator: StartupOrchestrator, options: CLIOptions): Promise<void> {
  console.log('🚀 Starting Local Development Environment...\n');
  
  const startTime = Date.now();
  
  try {
    await orchestrator.start();
    
    const duration = Date.now() - startTime;
    console.log(`\n✅ Environment started successfully in ${Math.round(duration / 1000)}s`);
    
    // Keep the process running to maintain services
    console.log('\n📡 Environment is running. Press Ctrl+C to stop.\n');
    
    // Handle graceful shutdown
    process.on('SIGINT', async () => {
      console.log('\n🛑 Shutting down gracefully...');
      try {
        await orchestrator.stop();
        console.log('✅ Environment stopped successfully');
        process.exit(0);
      } catch (error) {
        console.error('❌ Error during shutdown:', error);
        process.exit(1);
      }
    });

    process.on('SIGTERM', async () => {
      console.log('\n🛑 Received SIGTERM, shutting down...');
      try {
        await orchestrator.stop();
        process.exit(0);
      } catch (error) {
        console.error('❌ Error during shutdown:', error);
        process.exit(1);
      }
    });

    // Keep process alive
    await new Promise(() => {}); // This will run indefinitely until interrupted
    
  } catch (error: any) {
    const duration = Date.now() - startTime;
    console.error(`\n❌ Environment startup failed after ${Math.round(duration / 1000)}s`);
    console.error(`Error: ${error.message}`);
    
    if (options.verbose) {
      console.error('\nStack trace:');
      console.error(error.stack);
    }
    
    console.log('\n🔧 Troubleshooting tips:');
    console.log('  1. Check if Docker is running: docker --version');
    console.log('  2. Check if ports are available: lsof -i :3000,3001,8000,8080');
    console.log('  3. Check Docker Compose status: docker-compose -f docker-compose.local.yml ps');
    console.log('  4. View detailed logs: npm run dev:logs');
    console.log('  5. Clean up and retry: npm run dev:clean && npm run dev:start');
    
    process.exit(1);
  }
}

async function handleStop(orchestrator: StartupOrchestrator): Promise<void> {
  console.log('🛑 Stopping Local Development Environment...\n');
  
  try {
    await orchestrator.stop();
    console.log('✅ Environment stopped successfully');
  } catch (error: any) {
    console.error('❌ Error stopping environment:', error.message);
    process.exit(1);
  }
}

async function handleRestart(orchestrator: StartupOrchestrator, options: CLIOptions): Promise<void> {
  console.log('🔄 Restarting Local Development Environment...\n');
  
  try {
    await orchestrator.restart();
    console.log('✅ Environment restarted successfully');
    
    // For restart, we don't keep the process running
    console.log('\n📋 Environment is ready. Use "npm run dev:start" to run with monitoring.');
  } catch (error: any) {
    console.error('❌ Error restarting environment:', error.message);
    process.exit(1);
  }
}

async function handleStatus(orchestrator: StartupOrchestrator): Promise<void> {
  console.log('📊 Local Development Environment Status\n');
  
  try {
    const status = orchestrator.getStatus();
    
    console.log(`Phase: ${status.phase}`);
    console.log(`Started: ${status.startTime.toISOString()}`);
    if (status.readyTime) {
      console.log(`Ready: ${status.readyTime.toISOString()}`);
      const uptime = Date.now() - status.readyTime.getTime();
      console.log(`Uptime: ${Math.round(uptime / 1000)}s`);
    }
    
    console.log('\n📋 Services:');
    Object.values(status.services).forEach(service => {
      const statusIcon = getStatusIcon(service.status);
      const dependencyStatus = service.dependenciesMet ? '✅' : '⏳';
      
      console.log(`  ${statusIcon} ${service.name.padEnd(20)} ${service.status.padEnd(10)} ${dependencyStatus}`);
      
      if (service.error) {
        console.log(`    ❌ Error: ${service.error}`);
      }
      
      if (service.dependencies.length > 0) {
        console.log(`    📦 Dependencies: ${service.dependencies.join(', ')}`);
      }
    });
    
    if (status.errors.length > 0) {
      console.log('\n❌ Errors:');
      status.errors.forEach(error => {
        console.log(`  • ${error}`);
      });
    }
    
    console.log('\n🔗 Service URLs:');
    console.log('  API Explorer:     http://localhost:8080');
    console.log('  API Proxy:        http://localhost:3001');
    console.log('  SAM Local:        http://localhost:3000');
    console.log('  DynamoDB Local:   http://localhost:8000');
    console.log('  DynamoDB Admin:   http://localhost:8001');
    
  } catch (error: any) {
    console.error('❌ Error getting status:', error.message);
    process.exit(1);
  }
}

function getStatusIcon(status: string): string {
  switch (status) {
    case 'healthy': return '✅';
    case 'running': return '🟡';
    case 'starting': return '🔄';
    case 'pending': return '⏳';
    case 'failed': return '❌';
    case 'stopped': return '⏹️';
    default: return '❓';
  }
}

async function handleLogs(orchestrator: StartupOrchestrator): Promise<void> {
  console.log('📋 Showing logs from all services...\n');
  
  try {
    // This would show logs from all services
    // For now, we'll show Docker Compose logs
    const { spawn } = require('child_process');
    const logsProcess = spawn('docker-compose', [
      '-f', 'docker-compose.local.yml', 'logs', '-f'
    ], {
      stdio: 'inherit',
      cwd: process.cwd()
    });
    
    process.on('SIGINT', () => {
      logsProcess.kill('SIGTERM');
      process.exit(0);
    });
    
  } catch (error: any) {
    console.error('❌ Error showing logs:', error.message);
    process.exit(1);
  }
}

async function main(): Promise<void> {
  const options = parseArguments();
  
  // Set log level based on verbose flag
  if (options.verbose) {
    process.env.LOG_LEVEL = 'debug';
  }
  
  logger.info('Starting local development environment manager', {
    action: options.action,
    options
  });
  
  const orchestrator = new StartupOrchestrator();
  
  try {
    switch (options.action) {
      case 'start':
        await handleStart(orchestrator, options);
        break;
      case 'stop':
        await handleStop(orchestrator);
        break;
      case 'restart':
        await handleRestart(orchestrator, options);
        break;
      case 'status':
        await handleStatus(orchestrator);
        break;
      case 'logs':
        await handleLogs(orchestrator);
        break;
      default:
        console.error(`Unknown action: ${options.action}`);
        displayHelp();
        process.exit(1);
    }
  } catch (error: any) {
    logger.error('Unhandled error in main', {}, error);
    console.error('❌ Unexpected error:', error.message);
    process.exit(1);
  }
}

// Handle unhandled promise rejections
process.on('unhandledRejection', (reason, promise) => {
  logger.error('Unhandled Promise Rejection', { reason }, reason as Error);
  console.error('❌ Unhandled Promise Rejection:', reason);
  process.exit(1);
});

// Handle uncaught exceptions
process.on('uncaughtException', (error) => {
  logger.error('Uncaught Exception', {}, error);
  console.error('❌ Uncaught Exception:', error.message);
  process.exit(1);
});

// Run the main function
if (require.main === module) {
  main().catch((error) => {
    console.error('❌ Fatal error:', error.message);
    process.exit(1);
  });
}

export { main, parseArguments, displayHelp };