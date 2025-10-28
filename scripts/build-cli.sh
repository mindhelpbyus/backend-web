#!/usr/bin/env bash
set -euo pipefail

# Comprehensive build CLI for Lambda functions
# Supports enhanced builds, validation, reporting, and watch mode

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

# Default configuration
MODE="build"
PARALLEL_BUILDS=true
MAX_PARALLEL=4
INCREMENTAL=false
WATCH_MODE=false
VALIDATION=true
REPORTING=true
VERBOSE=false
FUNCTIONS=""

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

print_usage() {
    echo "🔨 Enhanced Lambda Build CLI"
    echo ""
    echo "Usage: $0 [MODE] [OPTIONS]"
    echo ""
    echo "Modes:"
    echo "  build                   Build Lambda functions (default)"
    echo "  watch                   Watch for changes and rebuild"
    echo "  validate                Validate existing builds"
    echo "  report                  Generate build report"
    echo "  clean                   Clean build artifacts"
    echo ""
    echo "Build Options:"
    echo "  --parallel              Enable parallel builds (default)"
    echo "  --sequential            Disable parallel builds"
    echo "  --max-parallel N        Maximum parallel builds (default: 4)"
    echo "  --incremental           Only build modified functions"
    echo "  --functions LIST        Comma-separated list of specific functions"
    echo ""
    echo "Feature Options:"
    echo "  --no-validation         Disable build validation"
    echo "  --no-reporting          Disable build reporting"
    echo "  --verbose               Enable verbose output"
    echo ""
    echo "Watch Options:"
    echo "  --debounce MS           Debounce delay in milliseconds (default: 300)"
    echo "  --batch-timeout MS      Batch timeout in milliseconds (default: 1000)"
    echo ""
    echo "Examples:"
    echo "  $0                                    # Build all functions"
    echo "  $0 build --incremental               # Build only modified functions"
    echo "  $0 build --functions patients,doctors # Build specific functions"
    echo "  $0 watch                             # Start watch mode"
    echo "  $0 validate                          # Validate existing builds"
    echo "  $0 clean                             # Clean all build artifacts"
    echo ""
}

print_header() {
    echo -e "${BLUE}🔨 Enhanced Lambda Build System${NC}"
    echo -e "${BLUE}=================================${NC}"
    echo ""
}

print_success() {
    echo -e "${GREEN}✅ $1${NC}"
}

print_error() {
    echo -e "${RED}❌ $1${NC}"
}

print_warning() {
    echo -e "${YELLOW}⚠️  $1${NC}"
}

print_info() {
    echo -e "${BLUE}ℹ️  $1${NC}"
}

# Parse command line arguments
if [[ $# -gt 0 ]] && [[ ! "$1" =~ ^-- ]]; then
    MODE="$1"
    shift
fi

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
        --functions)
            FUNCTIONS="$2"
            shift 2
            ;;
        --no-validation)
            VALIDATION=false
            shift
            ;;
        --no-reporting)
            REPORTING=false
            shift
            ;;
        --verbose)
            VERBOSE=true
            shift
            ;;
        --debounce)
            DEBOUNCE_MS="$2"
            shift 2
            ;;
        --batch-timeout)
            BATCH_TIMEOUT_MS="$2"
            shift 2
            ;;
        --help)
            print_usage
            exit 0
            ;;
        *)
            print_error "Unknown option: $1"
            echo "Use --help for usage information"
            exit 1
            ;;
    esac
done

# Ensure required tools are available
check_dependencies() {
    if ! command -v npx &> /dev/null; then
        print_error "npx is required but not installed"
        exit 1
    fi

    if ! command -v node &> /dev/null; then
        print_error "Node.js is required but not installed"
        exit 1
    fi
}

# Install dependencies if needed
ensure_dependencies() {
    if [ ! -d "$ROOT_DIR/node_modules" ]; then
        print_info "Installing dependencies..."
        pushd "$ROOT_DIR" > /dev/null
        npm install
        popd > /dev/null
        print_success "Dependencies installed"
    fi
}

# Build mode
run_build() {
    print_header
    print_info "Starting build process..."
    
    local build_args=""
    
    if [ "$PARALLEL_BUILDS" = "false" ]; then
        build_args="$build_args --sequential"
    fi
    
    if [ "$MAX_PARALLEL" != "4" ]; then
        build_args="$build_args --max-parallel=$MAX_PARALLEL"
    fi
    
    if [ "$INCREMENTAL" = "true" ]; then
        build_args="$build_args --incremental"
    fi
    
    if [ -n "$FUNCTIONS" ]; then
        build_args="$build_args --functions=$FUNCTIONS"
    fi
    
    if [ "$VALIDATION" = "false" ]; then
        build_args="$build_args --no-validation"
    fi
    
    if [ "$REPORTING" = "false" ]; then
        build_args="$build_args --no-reporting"
    fi
    
    if [ "$VERBOSE" = "true" ]; then
        build_args="$build_args --verbose"
    fi
    
    print_info "Configuration:"
    print_info "  Parallel builds: $PARALLEL_BUILDS"
    print_info "  Max parallel: $MAX_PARALLEL"
    print_info "  Incremental: $INCREMENTAL"
    print_info "  Validation: $VALIDATION"
    print_info "  Reporting: $REPORTING"
    if [ -n "$FUNCTIONS" ]; then
        print_info "  Functions: $FUNCTIONS"
    fi
    echo ""
    
    pushd "$ROOT_DIR" > /dev/null
    if npx ts-node src/local-dev/build-runner.ts $build_args; then
        print_success "Build completed successfully!"
    else
        print_error "Build failed!"
        exit 1
    fi
    popd > /dev/null
}

# Watch mode
run_watch() {
    print_header
    print_info "Starting watch mode..."
    
    local watch_args=""
    
    if [ "${DEBOUNCE_MS:-}" ]; then
        watch_args="$watch_args --debounce=$DEBOUNCE_MS"
    fi
    
    if [ "${BATCH_TIMEOUT_MS:-}" ]; then
        watch_args="$watch_args --batch-timeout=$BATCH_TIMEOUT_MS"
    fi
    
    if [ "$MAX_PARALLEL" != "4" ]; then
        watch_args="$watch_args --max-parallel=$MAX_PARALLEL"
    fi
    
    if [ "$VERBOSE" = "true" ]; then
        watch_args="$watch_args --verbose"
    fi
    
    exec "$ROOT_DIR/scripts/watch-build.sh" $watch_args
}

# Validate mode
run_validate() {
    print_header
    print_info "Validating existing builds..."
    
    pushd "$ROOT_DIR" > /dev/null
    if npx ts-node -e "
        import { BuildValidator } from './src/local-dev/build-validator';
        import { promises as fs } from 'fs';
        import path from 'path';
        
        async function validate() {
            const validator = new BuildValidator({
                rootDir: process.cwd(),
                enablePerformanceChecks: true,
                enableSizeChecks: true,
                enableDependencyChecks: true,
                maxBuildTime: 30000,
                maxBundleSize: 10 * 1024 * 1024
            });
            
            const lambdasDir = path.join(process.cwd(), 'src/lambdas');
            const functions = await fs.readdir(lambdasDir, { withFileTypes: true });
            
            for (const func of functions) {
                if (func.isDirectory()) {
                    const distPath = path.join(lambdasDir, func.name, 'dist');
                    try {
                        await fs.access(distPath);
                        console.log(\`✅ \${func.name}: Build output exists\`);
                    } catch {
                        console.log(\`❌ \${func.name}: No build output found\`);
                    }
                }
            }
        }
        
        validate().catch(console.error);
    "; then
        print_success "Validation completed!"
    else
        print_error "Validation failed!"
        exit 1
    fi
    popd > /dev/null
}

# Report mode
run_report() {
    print_header
    print_info "Generating build report..."
    
    local report_dir="$ROOT_DIR/build-reports"
    if [ -d "$report_dir" ]; then
        local latest_report=$(ls -t "$report_dir"/build-report-*.html 2>/dev/null | head -n1)
        if [ -n "$latest_report" ]; then
            print_success "Latest report: $latest_report"
            if command -v open &> /dev/null; then
                print_info "Opening report in browser..."
                open "$latest_report"
            elif command -v xdg-open &> /dev/null; then
                print_info "Opening report in browser..."
                xdg-open "$latest_report"
            else
                print_info "Open this file in your browser: $latest_report"
            fi
        else
            print_warning "No reports found. Run a build first to generate reports."
        fi
    else
        print_warning "No reports directory found. Run a build with reporting enabled first."
    fi
}

# Clean mode
run_clean() {
    print_header
    print_info "Cleaning build artifacts..."
    
    local cleaned=0
    
    # Clean Lambda dist directories
    find "$ROOT_DIR/src/lambdas" -name "dist" -type d -exec rm -rf {} + 2>/dev/null || true
    cleaned=$((cleaned + $(find "$ROOT_DIR/src/lambdas" -name "dist" -type d 2>/dev/null | wc -l)))
    
    # Clean build reports
    if [ -d "$ROOT_DIR/build-reports" ]; then
        rm -rf "$ROOT_DIR/build-reports"
        cleaned=$((cleaned + 1))
    fi
    
    # Clean node_modules in Lambda directories
    find "$ROOT_DIR/src/lambdas" -name "node_modules" -type d -exec rm -rf {} + 2>/dev/null || true
    
    print_success "Cleaned $cleaned build artifacts"
}

# Main execution
main() {
    check_dependencies
    ensure_dependencies
    
    case "$MODE" in
        build)
            run_build
            ;;
        watch)
            run_watch
            ;;
        validate)
            run_validate
            ;;
        report)
            run_report
            ;;
        clean)
            run_clean
            ;;
        *)
            print_error "Unknown mode: $MODE"
            print_usage
            exit 1
            ;;
    esac
}

# Handle Ctrl+C gracefully
trap 'echo -e "\n${YELLOW}Build interrupted by user${NC}"; exit 130' INT

main "$@"