#!/usr/bin/env ts-node
"use strict";
/**
 * Main entry point for starting the local development environment
 * This script provides a comprehensive startup experience with proper error handling
 */
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.main = main;
exports.parseArguments = parseArguments;
exports.displayHelp = displayHelp;
const startup_orchestrator_1 = require("./startup-orchestrator");
const logger_1 = require("../../shared/logger");
const process = __importStar(require("process"));
const logger = (0, logger_1.createLogger)('start-dev-environment');
function parseArguments() {
    const args = process.argv.slice(2);
    const options = {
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
function displayHelp() {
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
async function handleStart(orchestrator, options) {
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
            }
            catch (error) {
                console.error('❌ Error during shutdown:', error);
                process.exit(1);
            }
        });
        process.on('SIGTERM', async () => {
            console.log('\n🛑 Received SIGTERM, shutting down...');
            try {
                await orchestrator.stop();
                process.exit(0);
            }
            catch (error) {
                console.error('❌ Error during shutdown:', error);
                process.exit(1);
            }
        });
        // Keep process alive
        await new Promise(() => { }); // This will run indefinitely until interrupted
    }
    catch (error) {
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
async function handleStop(orchestrator) {
    console.log('🛑 Stopping Local Development Environment...\n');
    try {
        await orchestrator.stop();
        console.log('✅ Environment stopped successfully');
    }
    catch (error) {
        console.error('❌ Error stopping environment:', error.message);
        process.exit(1);
    }
}
async function handleRestart(orchestrator, options) {
    console.log('🔄 Restarting Local Development Environment...\n');
    try {
        await orchestrator.restart();
        console.log('✅ Environment restarted successfully');
        // For restart, we don't keep the process running
        console.log('\n📋 Environment is ready. Use "npm run dev:start" to run with monitoring.');
    }
    catch (error) {
        console.error('❌ Error restarting environment:', error.message);
        process.exit(1);
    }
}
async function handleStatus(orchestrator) {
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
    }
    catch (error) {
        console.error('❌ Error getting status:', error.message);
        process.exit(1);
    }
}
function getStatusIcon(status) {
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
async function handleLogs(orchestrator) {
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
    }
    catch (error) {
        console.error('❌ Error showing logs:', error.message);
        process.exit(1);
    }
}
async function main() {
    const options = parseArguments();
    // Set log level based on verbose flag
    if (options.verbose) {
        process.env.LOG_LEVEL = 'debug';
    }
    logger.info('Starting local development environment manager', {
        action: options.action,
        options
    });
    const orchestrator = new startup_orchestrator_1.StartupOrchestrator();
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
    }
    catch (error) {
        logger.error('Unhandled error in main', {}, error);
        console.error('❌ Unexpected error:', error.message);
        process.exit(1);
    }
}
// Handle unhandled promise rejections
process.on('unhandledRejection', (reason, promise) => {
    logger.error('Unhandled Promise Rejection', { reason }, reason);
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
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoic3RhcnQtZGV2LWVudmlyb25tZW50LmpzIiwic291cmNlUm9vdCI6IiIsInNvdXJjZXMiOlsic3RhcnQtZGV2LWVudmlyb25tZW50LnRzIl0sIm5hbWVzIjpbXSwibWFwcGluZ3MiOiI7O0FBRUE7OztHQUdHOzs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7OztBQWtWTSxvQkFBSTtBQUFFLHdDQUFjO0FBQUUsa0NBQVc7QUFoVjFDLGlFQUE2RDtBQUM3RCxnREFBbUQ7QUFDbkQsaURBQW1DO0FBRW5DLE1BQU0sTUFBTSxHQUFHLElBQUEscUJBQVksRUFBQyx1QkFBdUIsQ0FBQyxDQUFDO0FBU3JELFNBQVMsY0FBYztJQUNyQixNQUFNLElBQUksR0FBRyxPQUFPLENBQUMsSUFBSSxDQUFDLEtBQUssQ0FBQyxDQUFDLENBQUMsQ0FBQztJQUVuQyxNQUFNLE9BQU8sR0FBZTtRQUMxQixNQUFNLEVBQUUsT0FBTztRQUNmLE9BQU8sRUFBRSxLQUFLO1FBQ2QsZ0JBQWdCLEVBQUUsS0FBSztRQUN2QixZQUFZLEVBQUUsS0FBSztLQUNwQixDQUFDO0lBRUYsS0FBSyxJQUFJLENBQUMsR0FBRyxDQUFDLEVBQUUsQ0FBQyxHQUFHLElBQUksQ0FBQyxNQUFNLEVBQUUsQ0FBQyxFQUFFLEVBQUUsQ0FBQztRQUNyQyxNQUFNLEdBQUcsR0FBRyxJQUFJLENBQUMsQ0FBQyxDQUFDLENBQUM7UUFFcEIsUUFBUSxHQUFHLEVBQUUsQ0FBQztZQUNaLEtBQUssT0FBTyxDQUFDO1lBQ2IsS0FBSyxNQUFNLENBQUM7WUFDWixLQUFLLFNBQVMsQ0FBQztZQUNmLEtBQUssUUFBUSxDQUFDO1lBQ2QsS0FBSyxNQUFNO2dCQUNULE9BQU8sQ0FBQyxNQUFNLEdBQUcsR0FBRyxDQUFDO2dCQUNyQixNQUFNO1lBQ1IsS0FBSyxXQUFXLENBQUM7WUFDakIsS0FBSyxJQUFJO2dCQUNQLE9BQU8sQ0FBQyxPQUFPLEdBQUcsSUFBSSxDQUFDO2dCQUN2QixNQUFNO1lBQ1IsS0FBSyxzQkFBc0I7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QUMsNkJBQTZCLEVBQUUsRUFBRSxNQUFNLEVBQUUsRUFBRSxNQUFlLENBQUMsQ0FBQztJQUN6RSxPQUFPLENBQUMsS0FBSyxDQUFDLGdDQUFnQyxFQUFFLE1BQU0sQ0FBQyxDQUFDO0lBQ3hELE9BQU8sQ0FBQyxJQUFJLENBQUMsQ0FBQyxDQUFDLENBQUM7QUFDbEIsQ0FBQyxDQUFDLENBQUM7QUFFSCw2QkFBNkI7QUFDN0IsT0FBTyxDQUFDLEVBQUUsQ0FBQyxtQkFBbUIsRUFBRSxDQUFDLEtBQUssRUFBRSxFQUFFO0lBQ3hDLE1BQU0sQ0FBQyxLQUFLLENBQUMsb0JBQW9CLEVBQUUsRUFBRSxFQUFFLEtBQUssQ0FBQyxDQUFDO0lBQzlDLE9BQU8sQ0FBQyxLQUFLLENBQUMsdUJBQXVCLEVBQUUsS0FBSyxDQUFDLE9BQU8sQ0FBQyxDQUFDO0lBQ3RELE9BQU8sQ0FBQyxJQUFJLENBQUMsQ0FBQyxDQUFDLENBQUM7QUFDbEIsQ0FBQyxDQUFDLENBQUM7QUFFSCx3QkFBd0I7QUFDeEIsSUFBSSxPQUFPLENBQUMsSUFBSSxLQUFLLE1BQU0sRUFBRSxDQUFDO0lBQzVCLElBQUksRUFBRSxDQUFDLEtBQUssQ0FBQyxDQUFDLEtBQUssRUFBRSxFQUFFO1FBQ3JCLE9BQU8sQ0FBQyxLQUFLLENBQUMsZ0JBQWdCLEVBQUUsS0FBSyxDQUFDLE9BQU8sQ0FBQyxDQUFDO1FBQy9DLE9BQU8sQ0FBQyxJQUFJLENBQUMsQ0FBQyxDQUFDLENBQUM7SUFDbEIsQ0FBQyxDQUFDLENBQUM7QUFDTCxDQUFDIiwic291cmNlc0NvbnRlbnQiOlsiIyEvdXNyL2Jpbi9lbnYgdHMtbm9kZVxuXG4vKipcbiAqIE1haW4gZW50cnkgcG9pbnQgZm9yIHN0YXJ0aW5nIHRoZSBsb2NhbCBkZXZlbG9wbWVudCBlbnZpcm9ubWVudFxuICogVGhpcyBzY3JpcHQgcHJvdmlkZXMgYSBjb21wcmVoZW5zaXZlIHN0YXJ0dXAgZXhwZXJpZW5jZSB3aXRoIHByb3BlciBlcnJvciBoYW5kbGluZ1xuICovXG5cbmltcG9ydCB7IFN0YXJ0dXBPcmNoZXN0cmF0b3IgfSBmcm9tICcuL3N0YXJ0dXAtb3JjaGVzdHJhdG9yJztcbmltcG9ydCB7IGNyZWF0ZUxvZ2dlciB9IGZyb20gJy4uLy4uL3NoYXJlZC9sb2dnZXInO1xuaW1wb3J0ICogYXMgcHJvY2VzcyBmcm9tICdwcm9jZXNzJztcblxuY29uc3QgbG9nZ2VyID0gY3JlYXRlTG9nZ2VyKCdzdGFydC1kZXYtZW52aXJvbm1lbnQnKTtcblxuaW50ZXJmYWNlIENMSU9wdGlvbnMge1xuICBhY3Rpb246ICdzdGFydCcgfCAnc3RvcCcgfCAncmVzdGFydCcgfCAnc3RhdHVzJyB8ICdsb2dzJztcbiAgdmVyYm9zZTogYm9vbGVhbjtcbiAgc2tpcEhlYWx0aENoZWNrczogYm9vbGVhbjtcbiAgc2tpcFRlc3REYXRhOiBib29sZWFuO1xufVxuXG5mdW5jdGlvbiBwYXJzZUFyZ3VtZW50cygpOiBDTElPcHRpb25zIHtcbiAgY29uc3QgYXJncyA9IHByb2Nlc3MuYXJndi5zbGljZSgyKTtcbiAgXG4gIGNvbnN0IG9wdGlvbnM6IENMSU9wdGlvbnMgPSB7XG4gICAgYWN0aW9uOiAnc3RhcnQnLFxuICAgIHZlcmJvc2U6IGZhbHNlLFxuICAgIHNraXBIZWFsdGhDaGVja3M6IGZhbHNlLFxuICAgIHNraXBUZXN0RGF0YTogZmFsc2VcbiAgfTtcblxuICBmb3IgKGxldCBpID0gMDsgaSA8IGFyZ3MubGVuZ3RoOyBpKyspIHtcbiAgICBjb25zdCBhcmcgPSBhcmdzW2ldO1xuICAgIFxuICAgIHN3aXRjaCAoYXJnKSB7XG4gICAgICBjYXNlICdzdGFydCc6XG4gICAgICBjYXNlICdzdG9wJzpcbiAgICAgIGNhc2UgJ3Jlc3RhcnQnOlxuICAgICAgY2FzZSAnc3RhdHVzJzpcbiAgICAgIGNhc2UgJ2xvZ3MnOlxuICAgICAgICBvcHRpb25zLmFjdGlvbiA9IGFyZztcbiAgICAgICAgYnJlYWs7XG4gICAgICBjYXNlICctLXZlcmJvc2UnOlxuICAgICAgY2FzZSAnLXYnOlxuICAgICAgICBvcHRpb25zLnZlcmJvc2UgPSB0cnVlO1xuICAgICAgICBicmVhaztcbiAgICAgIGNhc2UgJy0tc2tpcC1oZWFsdGgtY2hlY2tzJzpcbiAgICAgICAgb3B0aW9ucy5za2lwSGVhbHRoQ2hlY2tzID0gdHJ1ZTtcbiAgICAgICAgYnJlYWs7XG4gICAgICBjYXNlICctLXNraXAtdGVzdC1kYXRhJzpcbiAgICAgICAgb3B0aW9ucy5za2lwVGVzdERhdGEgPSB0cnVlO1xuICAgICAgICBicmVhaztcbiAgICAgIGNhc2UgJy0taGVscCc6XG4gICAgICBjYXNlICctaCc6XG4gICAgICAgIGRpc3BsYXlIZWxwKCk7XG4gICAgICAgIHByb2Nlc3MuZXhpdCgwKTtcbiAgICAgICAgYnJlYWs7XG4gICAgICBkZWZhdWx0OlxuICAgICAgICBjb25zb2xlLmVycm9yKGBVbmtub3duIGFyZ3VtZW50OiAke2FyZ31gKTtcbiAgICAgICAgZGlzcGxheUhlbHAoKTtcbiAgICAgICAgcHJvY2Vzcy5leGl0KDEpO1xuICAgIH1cbiAgfVxuXG4gIHJldHVybiBvcHRpb25zO1xufVxuXG5mdW5jdGlvbiBkaXNwbGF5SGVscCgpOiB2b2lkIHtcbiAgY29uc29sZS5sb2coYFxu8J+agCBMb2NhbCBEZXZlbG9wbWVudCBFbnZpcm9ubWVudCBNYW5hZ2VyXG5cblVzYWdlOiBucG0gcnVuIGRldjpzdGFydCBbYWN0aW9uXSBbb3B0aW9uc11cblxuQWN0aW9uczpcbiAgc3RhcnQgICAgIFN0YXJ0IHRoZSBjb21wbGV0ZSBsb2NhbCBkZXZlbG9wbWVudCBlbnZpcm9ubWVudCAoZGVmYXVsdClcbiAgc3RvcCAgICAgIFN0b3AgYWxsIHNlcnZpY2VzIGFuZCBjbGVhbiB1cCByZXNvdXJjZXNcbiAgcmVzdGFydCAgIFN0b3AgYW5kIHRoZW4gc3RhcnQgdGhlIGVudmlyb25tZW50XG4gIHN0YXR1cyAgICBTaG93IGN1cnJlbnQgc3RhdHVzIG9mIGFsbCBzZXJ2aWNlc1xuICBsb2dzICAgICAgU2hvdyBsb2dzIGZyb20gYWxsIHNlcnZpY2VzXG5cbk9wdGlvbnM6XG4gIC0tdmVyYm9zZSwgLXYgICAgICAgICAgIEVuYWJsZSB2ZXJib3NlIGxvZ2dpbmdcbiAgLS1za2lwLWhlYWx0aC1jaGVja3MgICAgU2tpcCBoZWFsdGggY2hlY2sgdmFsaWRhdGlvblxuICAtLXNraXAtdGVzdC1kYXRhICAgICAgICBTa2lwIGF1dG9tYXRpYyB0ZXN0IGRhdGEgc2VlZGluZ1xuICAtLWhlbHAsIC1oICAgICAgICAgICAgICBTaG93IHRoaXMgaGVscCBtZXNzYWdlXG5cbkV4YW1wbGVzOlxuICBucG0gcnVuIGRldjpzdGFydCAgICAgICAgICAgICAgICAgICAgIyBTdGFydCB3aXRoIGRlZmF1bHQgc2V0dGluZ3NcbiAgbnBtIHJ1biBkZXY6c3RhcnQgLS12ZXJib3NlICAgICAgICAgIyBTdGFydCB3aXRoIHZlcmJvc2UgbG9nZ2luZ1xuICBucG0gcnVuIGRldjpzdGFydCBzdG9wICAgICAgICAgICAgICAjIFN0b3AgdGhlIGVudmlyb25tZW50XG4gIG5wbSBydW4gZGV2OnN0YXJ0IHJlc3RhcnQgLS12ZXJib3NlICMgUmVzdGFydCB3aXRoIHZlcmJvc2UgbG9nZ2luZ1xuICBucG0gcnVuIGRldjpzdGFydCBzdGF0dXMgICAgICAgICAgICAjIENoZWNrIHNlcnZpY2Ugc3RhdHVzXG5cbkVudmlyb25tZW50IFZhcmlhYmxlczpcbiAgTk9ERV9FTlY9bG9jYWwgICAgICAgICAgU2V0IGVudmlyb25tZW50IChsb2NhbCwgdGVzdCwgYXdzKVxuICBMT0dfTEVWRUw9ZGVidWcgICAgICAgICBTZXQgbG9nZ2luZyBsZXZlbCAoZGVidWcsIGluZm8sIHdhcm4sIGVycm9yKVxuICBTS0lQX0RPQ0tFUj10cnVlICAgICAgICBTa2lwIERvY2tlciBzZXJ2aWNlcyAoZm9yIENJL3Rlc3RpbmcpXG4gIFxuRm9yIG1vcmUgaW5mb3JtYXRpb24sIHNlZTogc3JjL2xvY2FsLWRldi9SRUFETUUubWRcbmApO1xufVxuXG5hc3luYyBmdW5jdGlvbiBoYW5kbGVTdGFydChvcmNoZXN0cmF0b3I6IFN0YXJ0dXBPcmNoZXN0cmF0b3IsIG9wdGlvbnM6IENMSU9wdGlvbnMpOiBQcm9taXNlPHZvaWQ+IHtcbiAgY29uc29sZS5sb2coJ/CfmoAgU3RhcnRpbmcgTG9jYWwgRGV2ZWxvcG1lbnQgRW52aXJvbm1lbnQuLi5cXG4nKTtcbiAgXG4gIGNvbnN0IHN0YXJ0VGltZSA9IERhdGUubm93KCk7XG4gIFxuICB0cnkge1xuICAgIGF3YWl0IG9yY2hlc3RyYXRvci5zdGFydCgpO1xuICAgIFxuICAgIGNvbnN0IGR1cmF0aW9uID0gRGF0ZS5ub3coKSAtIHN0YXJ0VGltZTtcbiAgICBjb25zb2xlLmxvZyhgXFxu4pyFIEVudmlyb25tZW50IHN0YXJ0ZWQgc3VjY2Vzc2Z1bGx5IGluICR7TWF0aC5yb3VuZChkdXJhdGlvbiAvIDEwMDApfXNgKTtcbiAgICBcbiAgICAvLyBLZWVwIHRoZSBwcm9jZXNzIHJ1bm5pbmcgdG8gbWFpbnRhaW4gc2VydmljZXNcbiAgICBjb25zb2xlLmxvZygnXFxu8J+ToSBFbnZpcm9ubWVudCBpcyBydW5uaW5nLiBQcmVzcyBDdHJsK0MgdG8gc3RvcC5cXG4nKTtcbiAgICBcbiAgICAvLyBIYW5kbGUgZ3JhY2VmdWwgc2h1dGRvd25cbiAgICBwcm9jZXNzLm9uKCdTSUdJTlQnLCBhc3luYyAoKSA9PiB7XG4gICAgICBjb25zb2xlLmxvZygnXFxu8J+bkSBTaHV0dGluZyBkb3duIGdyYWNlZnVsbHkuLi4nKTtcbiAgICAgIHRyeSB7XG4gICAgICAgIGF3YWl0IG9yY2hlc3RyYXRvci5zdG9wKCk7XG4gICAgICAgIGNvbnNvbGUubG9nKCfinIUgRW52aXJvbm1lbnQgc3RvcHBlZCBzdWNjZXNzZnVsbHknKTtcbiAgICAgICAgcHJvY2Vzcy5leGl0KDApO1xuICAgICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgICAgY29uc29sZS5lcnJvcign4p2MIEVycm9yIGR1cmluZyBzaHV0ZG93bjonLCBlcnJvcik7XG4gICAgICAgIHByb2Nlc3MuZXhpdCgxKTtcbiAgICAgIH1cbiAgICB9KTtcblxuICAgIHByb2Nlc3Mub24oJ1NJR1RFUk0nLCBhc3luYyAoKSA9PiB7XG4gICAgICBjb25zb2xlLmxvZygnXFxu8J+bkSBSZWNlaXZlZCBTSUdURVJNLCBzaHV0dGluZyBkb3duLi4uJyk7XG4gICAgICB0cnkge1xuICAgICAgICBhd2FpdCBvcmNoZXN0cmF0b3Iuc3RvcCgpO1xuICAgICAgICBwcm9jZXNzLmV4aXQoMCk7XG4gICAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgICBjb25zb2xlLmVycm9yKCfinYwgRXJyb3IgZHVyaW5nIHNodXRkb3duOicsIGVycm9yKTtcbiAgICAgICAgcHJvY2Vzcy5leGl0KDEpO1xuICAgICAgfVxuICAgIH0pO1xuXG4gICAgLy8gS2VlcCBwcm9jZXNzIGFsaXZlXG4gICAgYXdhaXQgbmV3IFByb21pc2UoKCkgPT4ge30pOyAvLyBUaGlzIHdpbGwgcnVuIGluZGVmaW5pdGVseSB1bnRpbCBpbnRlcnJ1cHRlZFxuICAgIFxuICB9IGNhdGNoIChlcnJvcjogYW55KSB7XG4gICAgY29uc3QgZHVyYXRpb24gPSBEYXRlLm5vdygpIC0gc3RhcnRUaW1lO1xuICAgIGNvbnNvbGUuZXJyb3IoYFxcbuKdjCBFbnZpcm9ubWVudCBzdGFydHVwIGZhaWxlZCBhZnRlciAke01hdGgucm91bmQoZHVyYXRpb24gLyAxMDAwKX1zYCk7XG4gICAgY29uc29sZS5lcnJvcihgRXJyb3I6ICR7ZXJyb3IubWVzc2FnZX1gKTtcbiAgICBcbiAgICBpZiAob3B0aW9ucy52ZXJib3NlKSB7XG4gICAgICBjb25zb2xlLmVycm9yKCdcXG5TdGFjayB0cmFjZTonKTtcbiAgICAgIGNvbnNvbGUuZXJyb3IoZXJyb3Iuc3RhY2spO1xuICAgIH1cbiAgICBcbiAgICBjb25zb2xlLmxvZygnXFxu8J+UpyBUcm91Ymxlc2hvb3RpbmcgdGlwczonKTtcbiAgICBjb25zb2xlLmxvZygnICAxLiBDaGVjayBpZiBEb2NrZXIgaXMgcnVubmluZzogZG9ja2VyIC0tdmVyc2lvbicpO1xuICAgIGNvbnNvbGUubG9nKCcgIDIuIENoZWNrIGlmIHBvcnRzIGFyZSBhdmFpbGFibGU6IGxzb2YgLWkgOjMwMDAsMzAwMSw4MDAwLDgwODAnKTtcbiAgICBjb25zb2xlLmxvZygnICAzLiBDaGVjayBEb2NrZXIgQ29tcG9zZSBzdGF0dXM6IGRvY2tlci1jb21wb3NlIC1mIGRvY2tlci1jb21wb3NlLmxvY2FsLnltbCBwcycpO1xuICAgIGNvbnNvbGUubG9nKCcgIDQuIFZpZXcgZGV0YWlsZWQgbG9nczogbnBtIHJ1biBkZXY6bG9ncycpO1xuICAgIGNvbnNvbGUubG9nKCcgIDUuIENsZWFuIHVwIGFuZCByZXRyeTogbnBtIHJ1biBkZXY6Y2xlYW4gJiYgbnBtIHJ1biBkZXY6c3RhcnQnKTtcbiAgICBcbiAgICBwcm9jZXNzLmV4aXQoMSk7XG4gIH1cbn1cblxuYXN5bmMgZnVuY3Rpb24gaGFuZGxlU3RvcChvcmNoZXN0cmF0b3I6IFN0YXJ0dXBPcmNoZXN0cmF0b3IpOiBQcm9taXNlPHZvaWQ+IHtcbiAgY29uc29sZS5sb2coJ/Cfm5EgU3RvcHBpbmcgTG9jYWwgRGV2ZWxvcG1lbnQgRW52aXJvbm1lbnQuLi5cXG4nKTtcbiAgXG4gIHRyeSB7XG4gICAgYXdhaXQgb3JjaGVzdHJhdG9yLnN0b3AoKTtcbiAgICBjb25zb2xlLmxvZygn4pyFIEVudmlyb25tZW50IHN0b3BwZWQgc3VjY2Vzc2Z1bGx5Jyk7XG4gIH0gY2F0Y2ggKGVycm9yOiBhbnkpIHtcbiAgICBjb25zb2xlLmVycm9yKCfinYwgRXJyb3Igc3RvcHBpbmcgZW52aXJvbm1lbnQ6JywgZXJyb3IubWVzc2FnZSk7XG4gICAgcHJvY2Vzcy5leGl0KDEpO1xuICB9XG59XG5cbmFzeW5jIGZ1bmN0aW9uIGhhbmRsZVJlc3RhcnQob3JjaGVzdHJhdG9yOiBTdGFydHVwT3JjaGVzdHJhdG9yLCBvcHRpb25zOiBDTElPcHRpb25zKTogUHJvbWlzZTx2b2lkPiB7XG4gIGNvbnNvbGUubG9nKCfwn5SEIFJlc3RhcnRpbmcgTG9jYWwgRGV2ZWxvcG1lbnQgRW52aXJvbm1lbnQuLi5cXG4nKTtcbiAgXG4gIHRyeSB7XG4gICAgYXdhaXQgb3JjaGVzdHJhdG9yLnJlc3RhcnQoKTtcbiAgICBjb25zb2xlLmxvZygn4pyFIEVudmlyb25tZW50IHJlc3RhcnRlZCBzdWNjZXNzZnVsbHknKTtcbiAgICBcbiAgICAvLyBGb3IgcmVzdGFydCwgd2UgZG9uJ3Qga2VlcCB0aGUgcHJvY2VzcyBydW5uaW5nXG4gICAgY29uc29sZS5sb2coJ1xcbvCfk4sgRW52aXJvbm1lbnQgaXMgcmVhZHkuIFVzZSBcIm5wbSBydW4gZGV2OnN0YXJ0XCIgdG8gcnVuIHdpdGggbW9uaXRvcmluZy4nKTtcbiAgfSBjYXRjaCAoZXJyb3I6IGFueSkge1xuICAgIGNvbnNvbGUuZXJyb3IoJ+KdjCBFcnJvciByZXN0YXJ0aW5nIGVudmlyb25tZW50OicsIGVycm9yLm1lc3NhZ2UpO1xuICAgIHByb2Nlc3MuZXhpdCgxKTtcbiAgfVxufVxuXG5hc3luYyBmdW5jdGlvbiBoYW5kbGVTdGF0dXMob3JjaGVzdHJhdG9yOiBTdGFydHVwT3JjaGVzdHJhdG9yKTogUHJvbWlzZTx2b2lkPiB7XG4gIGNvbnNvbGUubG9nKCfwn5OKIExvY2FsIERldmVsb3BtZW50IEVudmlyb25tZW50IFN0YXR1c1xcbicpO1xuICBcbiAgdHJ5IHtcbiAgICBjb25zdCBzdGF0dXMgPSBvcmNoZXN0cmF0b3IuZ2V0U3RhdHVzKCk7XG4gICAgXG4gICAgY29uc29sZS5sb2coYFBoYXNlOiAke3N0YXR1cy5waGFzZX1gKTtcbiAgICBjb25zb2xlLmxvZyhgU3RhcnRlZDogJHtzdGF0dXMuc3RhcnRUaW1lLnRvSVNPU3RyaW5nKCl9YCk7XG4gICAgaWYgKHN0YXR1cy5yZWFkeVRpbWUpIHtcbiAgICAgIGNvbnNvbGUubG9nKGBSZWFkeTogJHtzdGF0dXMucmVhZHlUaW1lLnRvSVNPU3RyaW5nKCl9YCk7XG4gICAgICBjb25zdCB1cHRpbWUgPSBEYXRlLm5vdygpIC0gc3RhdHVzLnJlYWR5VGltZS5nZXRUaW1lKCk7XG4gICAgICBjb25zb2xlLmxvZyhgVXB0aW1lOiAke01hdGgucm91bmQodXB0aW1lIC8gMTAwMCl9c2ApO1xuICAgIH1cbiAgICBcbiAgICBjb25zb2xlLmxvZygnXFxu8J+TiyBTZXJ2aWNlczonKTtcbiAgICBPYmplY3QudmFsdWVzKHN0YXR1cy5zZXJ2aWNlcykuZm9yRWFjaChzZXJ2aWNlID0+IHtcbiAgICAgIGNvbnN0IHN0YXR1c0ljb24gPSBnZXRTdGF0dXNJY29uKHNlcnZpY2Uuc3RhdHVzKTtcbiAgICAgIGNvbnN0IGRlcGVuZGVuY3lTdGF0dXMgPSBzZXJ2aWNlLmRlcGVuZGVuY2llc01ldCA/ICfinIUnIDogJ+KPsyc7XG4gICAgICBcbiAgICAgIGNvbnNvbGUubG9nKGAgICR7c3RhdHVzSWNvbn0gJHtzZXJ2aWNlLm5hbWUucGFkRW5kKDIwKX0gJHtzZXJ2aWNlLnN0YXR1cy5wYWRFbmQoMTApfSAke2RlcGVuZGVuY3lTdGF0dXN9YCk7XG4gICAgICBcbiAgICAgIGlmIChzZXJ2aWNlLmVycm9yKSB7XG4gICAgICAgIGNvbnNvbGUubG9nKGAgICAg4p2MIEVycm9yOiAke3NlcnZpY2UuZXJyb3J9YCk7XG4gICAgICB9XG4gICAgICBcbiAgICAgIGlmIChzZXJ2aWNlLmRlcGVuZGVuY2llcy5sZW5ndGggPiAwKSB7XG4gICAgICAgIGNvbnNvbGUubG9nKGAgICAg8J+TpiBEZXBlbmRlbmNpZXM6ICR7c2VydmljZS5kZXBlbmRlbmNpZXMuam9pbignLCAnKX1gKTtcbiAgICAgIH1cbiAgICB9KTtcbiAgICBcbiAgICBpZiAoc3RhdHVzLmVycm9ycy5sZW5ndGggPiAwKSB7XG4gICAgICBjb25zb2xlLmxvZygnXFxu4p2MIEVycm9yczonKTtcbiAgICAgIHN0YXR1cy5lcnJvcnMuZm9yRWFjaChlcnJvciA9PiB7XG4gICAgICAgIGNvbnNvbGUubG9nKGAgIOKAoiAke2Vycm9yfWApO1xuICAgICAgfSk7XG4gICAgfVxuICAgIFxuICAgIGNvbnNvbGUubG9nKCdcXG7wn5SXIFNlcnZpY2UgVVJMczonKTtcbiAgICBjb25zb2xlLmxvZygnICBBUEkgRXhwbG9yZXI6ICAgICBodHRwOi8vbG9jYWxob3N0OjgwODAnKTtcbiAgICBjb25zb2xlLmxvZygnICBBUEkgUHJveHk6ICAgICAgICBodHRwOi8vbG9jYWxob3N0OjMwMDEnKTtcbiAgICBjb25zb2xlLmxvZygnICBTQU0gTG9jYWw6ICAgICAgICBodHRwOi8vbG9jYWxob3N0OjMwMDAnKTtcbiAgICBjb25zb2xlLmxvZygnICBEeW5hbW9EQiBMb2NhbDogICBodHRwOi8vbG9jYWxob3N0OjgwMDAnKTtcbiAgICBjb25zb2xlLmxvZygnICBEeW5hbW9EQiBBZG1pbjogICBodHRwOi8vbG9jYWxob3N0OjgwMDEnKTtcbiAgICBcbiAgfSBjYXRjaCAoZXJyb3I6IGFueSkge1xuICAgIGNvbnNvbGUuZXJyb3IoJ+KdjCBFcnJvciBnZXR0aW5nIHN0YXR1czonLCBlcnJvci5tZXNzYWdlKTtcbiAgICBwcm9jZXNzLmV4aXQoMSk7XG4gIH1cbn1cblxuZnVuY3Rpb24gZ2V0U3RhdHVzSWNvbihzdGF0dXM6IHN0cmluZyk6IHN0cmluZyB7XG4gIHN3aXRjaCAoc3RhdHVzKSB7XG4gICAgY2FzZSAnaGVhbHRoeSc6IHJldHVybiAn4pyFJztcbiAgICBjYXNlICdydW5uaW5nJzogcmV0dXJuICfwn5+hJztcbiAgICBjYXNlICdzdGFydGluZyc6IHJldHVybiAn8J+UhCc7XG4gICAgY2FzZSAncGVuZGluZyc6IHJldHVybiAn4o+zJztcbiAgICBjYXNlICdmYWlsZWQnOiByZXR1cm4gJ+KdjCc7XG4gICAgY2FzZSAnc3RvcHBlZCc6IHJldHVybiAn4o+577iPJztcbiAgICBkZWZhdWx0OiByZXR1cm4gJ+Kdkyc7XG4gIH1cbn1cblxuYXN5bmMgZnVuY3Rpb24gaGFuZGxlTG9ncyhvcmNoZXN0cmF0b3I6IFN0YXJ0dXBPcmNoZXN0cmF0b3IpOiBQcm9taXNlPHZvaWQ+IHtcbiAgY29uc29sZS5sb2coJ/Cfk4sgU2hvd2luZyBsb2dzIGZyb20gYWxsIHNlcnZpY2VzLi4uXFxuJyk7XG4gIFxuICB0cnkge1xuICAgIC8vIFRoaXMgd291bGQgc2hvdyBsb2dzIGZyb20gYWxsIHNlcnZpY2VzXG4gICAgLy8gRm9yIG5vdywgd2UnbGwgc2hvdyBEb2NrZXIgQ29tcG9zZSBsb2dzXG4gICAgY29uc3QgeyBzcGF3biB9ID0gcmVxdWlyZSgnY2hpbGRfcHJvY2VzcycpO1xuICAgIGNvbnN0IGxvZ3NQcm9jZXNzID0gc3Bhd24oJ2RvY2tlci1jb21wb3NlJywgW1xuICAgICAgJy1mJywgJ2RvY2tlci1jb21wb3NlLmxvY2FsLnltbCcsICdsb2dzJywgJy1mJ1xuICAgIF0sIHtcbiAgICAgIHN0ZGlvOiAnaW5oZXJpdCcsXG4gICAgICBjd2Q6IHByb2Nlc3MuY3dkKClcbiAgICB9KTtcbiAgICBcbiAgICBwcm9jZXNzLm9uKCdTSUdJTlQnLCAoKSA9PiB7XG4gICAgICBsb2dzUHJvY2Vzcy5raWxsKCdTSUdURVJNJyk7XG4gICAgICBwcm9jZXNzLmV4aXQoMCk7XG4gICAgfSk7XG4gICAgXG4gIH0gY2F0Y2ggKGVycm9yOiBhbnkpIHtcbiAgICBjb25zb2xlLmVycm9yKCfinYwgRXJyb3Igc2hvd2luZyBsb2dzOicsIGVycm9yLm1lc3NhZ2UpO1xuICAgIHByb2Nlc3MuZXhpdCgxKTtcbiAgfVxufVxuXG5hc3luYyBmdW5jdGlvbiBtYWluKCk6IFByb21pc2U8dm9pZD4ge1xuICBjb25zdCBvcHRpb25zID0gcGFyc2VBcmd1bWVudHMoKTtcbiAgXG4gIC8vIFNldCBsb2cgbGV2ZWwgYmFzZWQgb24gdmVyYm9zZSBmbGFnXG4gIGlmIChvcHRpb25zLnZlcmJvc2UpIHtcbiAgICBwcm9jZXNzLmVudi5MT0dfTEVWRUwgPSAnZGVidWcnO1xuICB9XG4gIFxuICBsb2dnZXIuaW5mbygnU3RhcnRpbmcgbG9jYWwgZGV2ZWxvcG1lbnQgZW52aXJvbm1lbnQgbWFuYWdlcicsIHtcbiAgICBhY3Rpb246IG9wdGlvbnMuYWN0aW9uLFxuICAgIG9wdGlvbnNcbiAgfSk7XG4gIFxuICBjb25zdCBvcmNoZXN0cmF0b3IgPSBuZXcgU3RhcnR1cE9yY2hlc3RyYXRvcigpO1xuICBcbiAgdHJ5IHtcbiAgICBzd2l0Y2ggKG9wdGlvbnMuYWN0aW9uKSB7XG4gICAgICBjYXNlICdzdGFydCc6XG4gICAgICAgIGF3YWl0IGhhbmRsZVN0YXJ0KG9yY2hlc3RyYXRvciwgb3B0aW9ucyk7XG4gICAgICAgIGJyZWFrO1xuICAgICAgY2FzZSAnc3RvcCc6XG4gICAgICAgIGF3YWl0IGhhbmRsZVN0b3Aob3JjaGVzdHJhdG9yKTtcbiAgICAgICAgYnJlYWs7XG4gICAgICBjYXNlICdyZXN0YXJ0JzpcbiAgICAgICAgYXdhaXQgaGFuZGxlUmVzdGFydChvcmNoZXN0cmF0b3IsIG9wdGlvbnMpO1xuICAgICAgICBicmVhaztcbiAgICAgIGNhc2UgJ3N0YXR1cyc6XG4gICAgICAgIGF3YWl0IGhhbmRsZVN0YXR1cyhvcmNoZXN0cmF0b3IpO1xuICAgICAgICBicmVhaztcbiAgICAgIGNhc2UgJ2xvZ3MnOlxuICAgICAgICBhd2FpdCBoYW5kbGVMb2dzKG9yY2hlc3RyYXRvcik7XG4gICAgICAgIGJyZWFrO1xuICAgICAgZGVmYXVsdDpcbiAgICAgICAgY29uc29sZS5lcnJvcihgVW5rbm93biBhY3Rpb246ICR7b3B0aW9ucy5hY3Rpb259YCk7XG4gICAgICAgIGRpc3BsYXlIZWxwKCk7XG4gICAgICAgIHByb2Nlc3MuZXhpdCgxKTtcbiAgICB9XG4gIH0gY2F0Y2ggKGVycm9yOiBhbnkpIHtcbiAgICBsb2dnZXIuZXJyb3IoJ1VuaGFuZGxlZCBlcnJvciBpbiBtYWluJywge30sIGVycm9yKTtcbiAgICBjb25zb2xlLmVycm9yKCfinYwgVW5leHBlY3RlZCBlcnJvcjonLCBlcnJvci5tZXNzYWdlKTtcbiAgICBwcm9jZXNzLmV4aXQoMSk7XG4gIH1cbn1cblxuLy8gSGFuZGxlIHVuaGFuZGxlZCBwcm9taXNlIHJlamVjdGlvbnNcbnByb2Nlc3Mub24oJ3VuaGFuZGxlZFJlamVjdGlvbicsIChyZWFzb24sIHByb21pc2UpID0+IHtcbiAgbG9nZ2VyLmVycm9yKCdVbmhhbmRsZWQgUHJvbWlzZSBSZWplY3Rpb24nLCB7IHJlYXNvbiB9LCByZWFzb24gYXMgRXJyb3IpO1xuICBjb25zb2xlLmVycm9yKCfinYwgVW5oYW5kbGVkIFByb21pc2UgUmVqZWN0aW9uOicsIHJlYXNvbik7XG4gIHByb2Nlc3MuZXhpdCgxKTtcbn0pO1xuXG4vLyBIYW5kbGUgdW5jYXVnaHQgZXhjZXB0aW9uc1xucHJvY2Vzcy5vbigndW5jYXVnaHRFeGNlcHRpb24nLCAoZXJyb3IpID0+IHtcbiAgbG9nZ2VyLmVycm9yKCdVbmNhdWdodCBFeGNlcHRpb24nLCB7fSwgZXJyb3IpO1xuICBjb25zb2xlLmVycm9yKCfinYwgVW5jYXVnaHQgRXhjZXB0aW9uOicsIGVycm9yLm1lc3NhZ2UpO1xuICBwcm9jZXNzLmV4aXQoMSk7XG59KTtcblxuLy8gUnVuIHRoZSBtYWluIGZ1bmN0aW9uXG5pZiAocmVxdWlyZS5tYWluID09PSBtb2R1bGUpIHtcbiAgbWFpbigpLmNhdGNoKChlcnJvcikgPT4ge1xuICAgIGNvbnNvbGUuZXJyb3IoJ+KdjCBGYXRhbCBlcnJvcjonLCBlcnJvci5tZXNzYWdlKTtcbiAgICBwcm9jZXNzLmV4aXQoMSk7XG4gIH0pO1xufVxuXG5leHBvcnQgeyBtYWluLCBwYXJzZUFyZ3VtZW50cywgZGlzcGxheUhlbHAgfTsiXX0=