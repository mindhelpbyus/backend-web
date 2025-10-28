#!/bin/bash

# Local Development Environment Startup Script
# This is a simple wrapper around the TypeScript startup orchestrator

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Get the directory of this script
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"

# Function to display header
display_header() {
    echo -e "${BLUE}"
    echo "╔══════════════════════════════════════════════════════════════╗"
    echo "║                                                              ║"
    echo "║           🚀 Local Development Environment Manager           ║"
    echo "║                                                              ║"
    echo "╚══════════════════════════════════════════════════════════════╝"
    echo -e "${NC}"
}

# Function to check if Node.js and required tools are available
check_prerequisites() {
    echo -e "${BLUE}🔍 Checking prerequisites...${NC}"
    
    # Check Node.js
    if ! command -v node &> /dev/null; then
        echo -e "${RED}❌ Node.js is not installed. Please install Node.js first.${NC}"
        exit 1
    fi
    
    # Check npm
    if ! command -v npm &> /dev/null; then
        echo -e "${RED}❌ npm is not installed. Please install npm first.${NC}"
        exit 1
    fi
    
    # Check if ts-node is available
    if ! command -v npx &> /dev/null; then
        echo -e "${RED}❌ npx is not available. Please ensure npm is properly installed.${NC}"
        exit 1
    fi
    
    # Check Docker
    if ! command -v docker &> /dev/null; then
        echo -e "${YELLOW}⚠️  Docker is not installed. Some features may not work.${NC}"
    fi
    
    # Check Docker Compose
    if ! command -v docker-compose &> /dev/null; then
        echo -e "${YELLOW}⚠️  Docker Compose is not installed. Some features may not work.${NC}"
    fi
    
    echo -e "${GREEN}✅ Prerequisites check completed${NC}"
}

# Function to install dependencies if needed
install_dependencies() {
    if [ ! -d "$PROJECT_ROOT/node_modules" ]; then
        echo -e "${BLUE}📦 Installing dependencies...${NC}"
        cd "$PROJECT_ROOT"
        npm install
        echo -e "${GREEN}✅ Dependencies installed${NC}"
    fi
}

# Function to display usage information
display_usage() {
    echo -e "${BLUE}Usage:${NC}"
    echo "  $0 [action] [options]"
    echo ""
    echo -e "${BLUE}Actions:${NC}"
    echo "  start     Start the complete local development environment (default)"
    echo "  stop      Stop all services and clean up resources"
    echo "  restart   Stop and then start the environment"
    echo "  status    Show current status of all services"
    echo "  logs      Show logs from all services"
    echo ""
    echo -e "${BLUE}Options:${NC}"
    echo "  --verbose, -v           Enable verbose logging"
    echo "  --skip-health-checks    Skip health check validation"
    echo "  --skip-test-data        Skip automatic test data seeding"
    echo "  --help, -h              Show this help message"
    echo ""
    echo -e "${BLUE}Examples:${NC}"
    echo "  $0                      # Start with default settings"
    echo "  $0 --verbose            # Start with verbose logging"
    echo "  $0 stop                 # Stop the environment"
    echo "  $0 restart --verbose    # Restart with verbose logging"
    echo "  $0 status               # Check service status"
    echo ""
    echo -e "${BLUE}Environment Variables:${NC}"
    echo "  NODE_ENV=local          Set environment (local, test, aws)"
    echo "  LOG_LEVEL=debug         Set logging level (debug, info, warn, error)"
    echo "  SKIP_DOCKER=true        Skip Docker services (for CI/testing)"
}

# Function to run the TypeScript startup script
run_startup_script() {
    cd "$PROJECT_ROOT"
    
    # Set default environment variables
    export NODE_ENV=${NODE_ENV:-local}
    export LOG_LEVEL=${LOG_LEVEL:-info}
    
    # Run the TypeScript startup script
    npx ts-node "$SCRIPT_DIR/start-dev-environment.ts" "$@"
}

# Main execution
main() {
    display_header
    
    # Handle help flag early
    for arg in "$@"; do
        if [[ "$arg" == "--help" || "$arg" == "-h" ]]; then
            display_usage
            exit 0
        fi
    done
    
    check_prerequisites
    install_dependencies
    
    echo -e "${BLUE}🚀 Starting local development environment...${NC}"
    echo ""
    
    # Run the main startup script with all arguments
    run_startup_script "$@"
}

# Handle script interruption
trap 'echo -e "\n${YELLOW}🛑 Script interrupted${NC}"; exit 130' INT

# Run main function with all arguments
main "$@"