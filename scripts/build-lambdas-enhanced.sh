#!/usr/bin/env bash
set -euo pipefail

# Enhanced Lambda build script with support for local development
# Supports incremental builds, parallel processing, and better error reporting

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BUILD_SCRIPT="$ROOT_DIR/src/local-dev/build-runner.ts"

# Default configuration
PARALLEL_BUILDS=true
MAX_PARALLEL=4
INCREMENTAL=false
WATCH_MODE=false
VERBOSE=false
FUNCTIONS=""

# Parse command line arguments
while [[ $# -gt 0 ]]; do
  case $1 in
    --parallel)
      PARALLEL_BUILDS=true
      shift
      ;;
    --sequential)
      PARALLEL_BUILDS=false
      shift
      ;;
    --max-parallel)
      MAX_PARALLEL="$2"
      shift 2
      ;;
    --incremental)
      INCREMENTAL=true
      shift
      ;;
    --watch)
      WATCH_MODE=true
      shift
      ;;
    --verbose)
      VERBOSE=true
      shift
      ;;
    --functions)
      FUNCTIONS="$2"
      shift 2
      ;;
    --help)
      echo "Enhanced Lambda Build Script"
      echo ""
      echo "Usage: $0 [OPTIONS]"
      echo ""
      echo "Options:"
      echo "  --parallel          Enable parallel builds (default)"
      echo "  --sequential        Disable parallel builds"
      echo "  --max-parallel N    Maximum parallel builds (default: 4)"
      echo "  --incremental       Only build modified functions"
      echo "  --watch             Enable watch mode for continuous building"
      echo "  --verbose           Enable verbose output"
      echo "  --functions LIST    Comma-separated list of specific functions to build"
      echo "  --help              Show this help message"
      echo ""
      echo "Examples:"
      echo "  $0                                    # Build all functions in parallel"
      echo "  $0 --incremental                     # Build only modified functions"
      echo "  $0 --functions patients,doctors      # Build specific functions"
      echo "  $0 --sequential --verbose            # Build sequentially with verbose output"
      echo "  $0 --watch                           # Enable watch mode"
      exit 0
      ;;
    *)
      echo "Unknown option: $1"
      echo "Use --help for usage information"
      exit 1
      ;;
  esac
done

# Ensure TypeScript is available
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

# Create build runner if it doesn't exist
if [ ! -f "$BUILD_SCRIPT" ]; then
    echo "Creating build runner..."
    cat > "$BUILD_SCRIPT" << 'EOF'
import { BuildManager, BuildConfig } from './build-manager';
import path from 'path';

async function main() {
  const args = process.argv.slice(2);
  const rootDir = process.cwd();
  
  const config: BuildConfig = {
    rootDir,
    lambdaDirs: [],
    outputDir: 'dist',
    watchMode: args.includes('--watch'),
    parallelBuilds: !args.includes('--sequential'),
    maxParallelBuilds: parseInt(args.find(arg => arg.startsWith('--max-parallel='))?.split('=')[1] || '4')
  };

  const buildManager = new BuildManager(config);
  
  // Set up event listeners
  buildManager.on('buildComplete', (result) => {
    if (result.success) {
      console.log(`✅ ${result.functionName} built successfully in ${result.buildTime}ms`);
      if (result.warnings.length > 0) {
        console.log(`⚠️  Warnings for ${result.functionName}:`);
        result.warnings.forEach(warning => console.log(`   ${warning}`));
      }
    } else {
      console.log(`❌ ${result.functionName} build failed in ${result.buildTime}ms`);
      result.errors.forEach(error => console.log(`   ${error}`));
    }
  });

  try {
    await buildManager.initialize();
    
    const incremental = args.includes('--incremental');
    const functionsArg = args.find(arg => arg.startsWith('--functions='));
    
    let results;
    
    if (functionsArg) {
      const functionNames = functionsArg.split('=')[1].split(',').map(s => s.trim());
      console.log(`Building specific functions: ${functionNames.join(', ')}`);
      results = [];
      for (const name of functionNames) {
        results.push(await buildManager.buildFunction(name));
      }
    } else if (incremental) {
      console.log('Building modified functions only...');
      results = await buildManager.buildModified();
    } else {
      console.log('Building all functions...');
      results = await buildManager.buildAll();
    }
    
    // Summary
    const successful = results.filter(r => r.success).length;
    const failed = results.filter(r => !r.success).length;
    const totalTime = results.reduce((sum, r) => sum + r.buildTime, 0);
    
    console.log('\n📊 Build Summary:');
    console.log(`   Total functions: ${results.length}`);
    console.log(`   Successful: ${successful}`);
    console.log(`   Failed: ${failed}`);
    console.log(`   Total time: ${totalTime}ms`);
    
    if (failed > 0) {
      console.log('\n❌ Failed builds:');
      results.filter(r => !r.success).forEach(result => {
        console.log(`   ${result.functionName}: ${result.errors[0] || 'Unknown error'}`);
      });
      process.exit(1);
    }
    
    console.log('\n✅ All builds completed successfully!');
    
  } catch (error) {
    console.error('Build process failed:', error);
    process.exit(1);
  }
}

main().catch(console.error);
EOF
fi

# Build configuration
BUILD_ARGS=""

if [ "$PARALLEL_BUILDS" = "false" ]; then
    BUILD_ARGS="$BUILD_ARGS --sequential"
fi

if [ "$MAX_PARALLEL" != "4" ]; then
    BUILD_ARGS="$BUILD_ARGS --max-parallel=$MAX_PARALLEL"
fi

if [ "$INCREMENTAL" = "true" ]; then
    BUILD_ARGS="$BUILD_ARGS --incremental"
fi

if [ "$WATCH_MODE" = "true" ]; then
    BUILD_ARGS="$BUILD_ARGS --watch"
fi

if [ -n "$FUNCTIONS" ]; then
    BUILD_ARGS="$BUILD_ARGS --functions=$FUNCTIONS"
fi

# Execute the build
echo "🚀 Starting enhanced Lambda build process..."
echo "Configuration:"
echo "  Parallel builds: $PARALLEL_BUILDS"
echo "  Max parallel: $MAX_PARALLEL"
echo "  Incremental: $INCREMENTAL"
echo "  Watch mode: $WATCH_MODE"
if [ -n "$FUNCTIONS" ]; then
    echo "  Specific functions: $FUNCTIONS"
fi
echo ""

pushd "$ROOT_DIR" > /dev/null
npx ts-node "$BUILD_SCRIPT" $BUILD_ARGS
popd > /dev/null

echo ""
echo "🎉 Enhanced build process completed!"