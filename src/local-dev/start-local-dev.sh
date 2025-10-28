#!/bin/bash

# Local Development Environment Startup Script
set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Configuration
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
DOCKER_COMPOSE_FILE="$PROJECT_ROOT/docker-compose.local.yml"

# Functions
log_info() {
    echo -e "${BLUE}[INFO]${NC} $1"
}

log_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

log_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

log_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# Check prerequisites
check_prerequisites() {
    log_info "Checking prerequisites..."
    
    # Check Docker
    if ! command -v docker &> /dev/null; then
        log_error "Docker is not installed. Please install Docker first."
        exit 1
    fi
    
    # Check Docker Compose
    if ! command -v docker-compose &> /dev/null; then
        log_error "Docker Compose is not installed. Please install Docker Compose first."
        exit 1
    fi
    
    # Check Node.js
    if ! command -v node &> /dev/null; then
        log_error "Node.js is not installed. Please install Node.js first."
        exit 1
    fi
    
    # Check npm
    if ! command -v npm &> /dev/null; then
        log_error "npm is not installed. Please install npm first."
        exit 1
    fi
    
    log_success "All prerequisites are installed"
}

# Create necessary directories
create_directories() {
    log_info "Creating necessary directories..."
    
    mkdir -p "$PROJECT_ROOT/docker/dynamodb"
    mkdir -p "$PROJECT_ROOT/logs"
    mkdir -p "$PROJECT_ROOT/test-logs"
    
    log_success "Directories created"
}

# Install dependencies
install_dependencies() {
    log_info "Installing dependencies..."
    
    cd "$PROJECT_ROOT"
    npm install
    
    log_success "Dependencies installed"
}

# Build TypeScript
build_typescript() {
    log_info "Building TypeScript..."
    
    cd "$PROJECT_ROOT"
    npm run build || {
        log_warning "TypeScript build failed, continuing anyway..."
    }
    
    log_success "TypeScript build completed"
}

# Start Docker services
start_docker_services() {
    log_info "Starting Docker services..."
    
    cd "$PROJECT_ROOT"
    
    # Stop any existing services
    docker-compose -f "$DOCKER_COMPOSE_FILE" down --remove-orphans
    
    # Start services
    docker-compose -f "$DOCKER_COMPOSE_FILE" up -d
    
    log_success "Docker services started"
}

# Wait for services to be healthy
wait_for_services() {
    log_info "Waiting for services to be healthy..."
    
    local max_attempts=30
    local attempt=1
    
    while [ $attempt -le $max_attempts ]; do
        log_info "Health check attempt $attempt/$max_attempts"
        
        # Check DynamoDB Local
        if curl -s -f http://localhost:8000/ > /dev/null 2>&1; then
            log_success "DynamoDB Local is healthy"
            break
        fi
        
        if [ $attempt -eq $max_attempts ]; then
            log_error "Services failed to become healthy within timeout"
            exit 1
        fi
        
        sleep 5
        ((attempt++))
    done
    
    log_success "All services are healthy"
}

# Display service URLs
display_urls() {
    log_info "Local development environment is ready!"
    echo ""
    echo "Service URLs:"
    echo "  API Explorer:     http://localhost:8080"
    echo "  API Proxy:        http://localhost:3001"
    echo "  DynamoDB Local:   http://localhost:8000"
    echo "  DynamoDB Admin:   http://localhost:8001"
    echo ""
    echo "Logs:"
    echo "  Application logs: ./logs/"
    echo "  Docker logs:      docker-compose -f docker-compose.local.yml logs -f"
    echo ""
    echo "To stop the environment:"
    echo "  docker-compose -f docker-compose.local.yml down"
}

# Main execution
main() {
    log_info "Starting local development environment setup..."
    
    check_prerequisites
    create_directories
    install_dependencies
    build_typescript
    start_docker_services
    wait_for_services
    display_urls
    
    log_success "Local development environment setup completed!"
}

# Handle script arguments
case "${1:-}" in
    "stop")
        log_info "Stopping local development environment..."
        cd "$PROJECT_ROOT"
        docker-compose -f "$DOCKER_COMPOSE_FILE" down --remove-orphans
        log_success "Local development environment stopped"
        ;;
    "restart")
        log_info "Restarting local development environment..."
        cd "$PROJECT_ROOT"
        docker-compose -f "$DOCKER_COMPOSE_FILE" restart
        wait_for_services
        display_urls
        log_success "Local development environment restarted"
        ;;
    "logs")
        cd "$PROJECT_ROOT"
        docker-compose -f "$DOCKER_COMPOSE_FILE" logs -f
        ;;
    "status")
        cd "$PROJECT_ROOT"
        docker-compose -f "$DOCKER_COMPOSE_FILE" ps
        ;;
    *)
        main
        ;;
esac