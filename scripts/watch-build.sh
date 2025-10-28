#!/usr/bin/env bash
set -euo pipefail

# Watch mode build script for Lambda functions
# Provides file watching with automatic rebuilds

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WATCH_SCRIPT="$ROOT_DIR/src/local-dev/watch-cli.ts"

# Default configuration
DEBOUNCE_MS=300
BATCH_TIMEOUT_MS=1000
MAX_PARALLEL=3
MAX_RETRIES=2
VERBOSE=false

# Parse command line arguments
while [[ $# -gt 0 ]]; do
  case $1 in
    --debounce)
      DEBOUNCE_MS="$2"
      shift 2
      ;;
    --batch-timeout)
      BATCH_TIMEOUT_MS="$2"
      shift 2
      ;;
    --max-parallel)
      MAX_PARALLEL="$2"
      shift 2
      ;;
    --max-retries)
      MAX_RETRIES="$2"
      shift 2
      ;;
    --verbose)
      VERBOSE=true
      shift
      ;;
    --help)
      echo "Watch Mode Build Script"
      echo ""
      echo "Usage: $0 [OPTIONS]"
      echo ""
      echo "Options:"
      echo "  --debounce MS           Debounce delay in milliseconds (default: 300)"
      echo "  --batch-timeout MS      Batch timeout in milliseconds (default: 1000)"
      echo "  --max-parallel N        Maximum parallel builds (default: 3)"
      echo "  --max-retries N         Maximum build retries (default: 2)"
      echo "  --verbose               Enable verbose output"
      echo "  --help                  Show this help message"
      echo ""
      echo "Controls:"
      echo "  Ctrl+C                  Stop watching and exit"
      echo "  'r' + Enter             Rebuild all functions"
      echo "  'q' + Enter             Quit"
      echo "  's' + Enter             Show status"
      echo "  'h' + Enter             Show help"
      echo ""
      echo "Examples:"
      echo "  $0                      # Start watching with default settings"
      echo "  $0 --debounce 500       # Use 500ms debounce delay"
      echo "  $0 --max-parallel 2     # Limit to 2 parallel builds"
      exit 0
      ;;
    *)
      echo "Unknown option: $1"
      echo "Use --help for usage information"
      exit 1
      ;;
  esac
done

# Ensure TypeScript and dependencies are available
if ! command -v npx &> /dev/null; then
    echo "Error: npx is required but not installed"
    exit 1
fi

# Install dependencies at root level if needed
if [ ! -d "$ROOT_DIR/node_modules" ]; then
    echo "Installing root dependencies..."
    pushd "$ROOT_DIR" > /dev/null
    npm install
    popd > /dev/null
fi

# Create watch CLI if it doesn't exist
if [ ! -f "$WATCH_SCRIPT" ]; then
    echo "Creating watch CLI..."
    cat > "$WATCH_SCRIPT" << 'EOF'
import { WatchRunner, WatchRunnerConfig } from './watch-runner';
import * as readline from 'readline';

async function main() {
  const args = process.argv.slice(2);
  const rootDir = process.cwd();
  
  // Parse arguments
  const debounceMs = parseInt(args.find(arg => arg.startsWith('--debounce='))?.split('=')[1] || '300');
  const batchTimeoutMs = parseInt(args.find(arg => arg.startsWith('--batch-timeout='))?.split('=')[1] || '1000');
  const maxParallel = parseInt(args.find(arg => arg.startsWith('--max-parallel='))?.split('=')[1] || '3');
  const maxRetries = parseInt(args.find(arg => arg.startsWith('--max-retries='))?.split('=')[1] || '2');
  const verbose = args.includes('--verbose');

  const config: WatchRunnerConfig = {
    rootDir,
    watcherConfig: {
      debounceMs,
      batchTimeoutMs
    },
    buildConfig: {
      parallelBuilds: true,
      maxParallelBuilds: maxParallel
    },
    queueConfig: {
      maxConcurrentBuilds: maxParallel,
      maxRetries
    }
  };

  const watchRunner = new WatchRunner(config);
  
  // Set up readline interface for interactive commands
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });

  // Handle graceful shutdown
  let isShuttingDown = false;
  
  const shutdown = async () => {
    if (isShuttingDown) return;
    isShuttingDown = true;
    
    console.log('\n🛑 Shutting down...');
    rl.close();
    
    try {
      await watchRunner.stop();
      console.log('✅ Watch runner stopped gracefully');
      process.exit(0);
    } catch (error) {
      console.error('Error during shutdown:', error);
      process.exit(1);
    }
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  // Set up interactive commands
  const showHelp = () => {
    console.log('\n📖 Interactive Commands:');
    console.log('  r + Enter    Rebuild all functions');
    console.log('  s + Enter    Show status');
    console.log('  h + Enter    Show this help');
    console.log('  q + Enter    Quit');
    console.log('  Ctrl+C       Force quit');
    console.log('');
  };

  const showStatus = () => {
    const status = watchRunner.getStatus();
    console.log('\n📊 Status:');
    console.log(`  Running: ${status.isRunning ? '✅' : '❌'}`);
    console.log(`  Watcher: ${status.watcherRunning ? '✅' : '❌'}`);
    console.log(`  Queue: ${status.queueStatus.queued} queued, ${status.queueStatus.active} active`);
    console.log(`  Watched paths: ${status.watchedPaths.length}`);
    
    if (status.queueStatus.queuedBuilds.length > 0) {
      console.log('  Queued builds:');
      status.queueStatus.queuedBuilds.forEach(build => {
        console.log(`    - ${build.functionName} (priority: ${build.priority})`);
      });
    }
    
    if (status.queueStatus.activeBuilds.length > 0) {
      console.log('  Active builds:');
      status.queueStatus.activeBuilds.forEach(build => {
        console.log(`    - ${build.functionName}`);
      });
    }
    console.log('');
  };

  rl.on('line', (input) => {
    const command = input.trim().toLowerCase();
    
    switch (command) {
      case 'r':
        console.log('🔨 Triggering rebuild of all functions...');
        watchRunner.triggerBuildAll();
        break;
      case 's':
        showStatus();
        break;
      case 'h':
        showHelp();
        break;
      case 'q':
        shutdown();
        break;
      case '':
        // Empty line, do nothing
        break;
      default:
        console.log(`Unknown command: ${command}. Type 'h' for help.`);
        break;
    }
  });

  try {
    console.log('🚀 Starting Lambda watch mode...');
    console.log(`Configuration:`);
    console.log(`  Debounce: ${debounceMs}ms`);
    console.log(`  Batch timeout: ${batchTimeoutMs}ms`);
    console.log(`  Max parallel: ${maxParallel}`);
    console.log(`  Max retries: ${maxRetries}`);
    console.log('');
    
    await watchRunner.start();
    
    console.log('');
    console.log('🎯 Watch mode is active! Type "h" for help or "q" to quit.');
    console.log('');
    
  } catch (error) {
    console.error('Failed to start watch mode:', error);
    process.exit(1);
  }
}

main().catch(console.error);
EOF
fi

# Build configuration arguments
WATCH_ARGS=""

if [ "$DEBOUNCE_MS" != "300" ]; then
    WATCH_ARGS="$WATCH_ARGS --debounce=$DEBOUNCE_MS"
fi

if [ "$BATCH_TIMEOUT_MS" != "1000" ]; then
    WATCH_ARGS="$WATCH_ARGS --batch-timeout=$BATCH_TIMEOUT_MS"
fi

if [ "$MAX_PARALLEL" != "3" ]; then
    WATCH_ARGS="$WATCH_ARGS --max-parallel=$MAX_PARALLEL"
fi

if [ "$MAX_RETRIES" != "2" ]; then
    WATCH_ARGS="$WATCH_ARGS --max-retries=$MAX_RETRIES"
fi

if [ "$VERBOSE" = "true" ]; then
    WATCH_ARGS="$WATCH_ARGS --verbose"
fi

# Execute the watch mode
echo "🚀 Starting Lambda watch mode..."
echo "Press Ctrl+C to stop watching"
echo ""

pushd "$ROOT_DIR" > /dev/null
npx ts-node "$WATCH_SCRIPT" $WATCH_ARGS
popd > /dev/null