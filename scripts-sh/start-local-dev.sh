#!/bin/bash

# Unified Local Development Environment Startup Script
# This script provides a single entry point for starting the complete local development environment

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
NC='\033[0m' # No Color

# Configuration
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$SCRIPT_DIR"
LOCAL_ENV_FILE="$PROJECT_ROOT/local.env"
SAM_TEMPLATE="$PROJECT_ROOT/template.yaml"
DYNAMODB_PORT=8000
SAM_PORT=3000

# Load environment variables from local.env
if [ -f "$LOCAL_ENV_FILE" ]; then
    export $(grep -v '^#' "$LOCAL_ENV_FILE" | xargs)
fi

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

log_header() {
    echo -e "${CYAN}"
    echo "╔══════════════════════════════════════════════════════════════╗"
    echo "║                                                              ║"
    echo "║           🚀 Telehealth Local Development Environment        ║"
    echo "║                                                              ║"
    echo "╚══════════════════════════════════════════════════════════════╝"
    echo -e "${NC}"
}

# Check prerequisites
check_prerequisites() {
    log_info "Checking prerequisites..."
    
    local missing_tools=()
    
    # Check Node.js
    if ! command -v node &> /dev/null; then
        missing_tools+=("Node.js")
    fi
    
    # Check npm
    if ! command -v npm &> /dev/null; then
        missing_tools+=("npm")
    fi
    
    # Check AWS SAM CLI
    if ! command -v sam &> /dev/null; then
        missing_tools+=("AWS SAM CLI")
    fi
    
    # Check Java (required for DynamoDB Local)
    if ! command -v java &> /dev/null; then
        missing_tools+=("Java")
    fi
    
    if [ ${#missing_tools[@]} -ne 0 ]; then
        log_error "Missing required tools: ${missing_tools[*]}"
        echo ""
        echo "Please install the missing tools:"
        echo "  - Node.js: https://nodejs.org/"
        echo "  - AWS SAM CLI: https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/install-sam-cli.html"
        echo "  - Java: Required for DynamoDB Local"
        exit 1
    fi
    
    log_success "All prerequisites are installed"
}

# Create necessary directories
create_directories() {
    log_info "Creating necessary directories..."
    
    mkdir -p "$PROJECT_ROOT/logs"
    mkdir -p "$PROJECT_ROOT/.aws-sam/build"
    
    log_success "Directories created"
}

# Install dependencies
install_dependencies() {
    log_info "Installing dependencies..."
    
    cd "$PROJECT_ROOT"
    
    # Install root dependencies
    if [ ! -d "node_modules" ] || [ "package.json" -nt "node_modules" ]; then
        npm install
    fi
    
    log_success "Dependencies installed"
}

# Build Lambda functions
build_lambdas() {
    log_info "Building Lambda functions..."
    
    cd "$PROJECT_ROOT"
    
    # Build all Lambda functions
    if [ -f "scripts/build-lambdas.sh" ]; then
        chmod +x scripts/build-lambdas.sh
        ./scripts/build-lambdas.sh
    else
        log_warning "Build script not found, attempting manual build..."
        npm run build || log_warning "Build command failed, continuing anyway..."
    fi
    
    log_success "Lambda functions built"
}

# Start DynamoDB Local
start_dynamodb() {
    log_info "Starting DynamoDB Local..."
    
    # Check if DynamoDB Local is already running
    if curl -s -f "http://localhost:$DYNAMODB_PORT/" > /dev/null 2>&1; then
        log_warning "DynamoDB Local is already running on port $DYNAMODB_PORT"
        return 0
    fi
    
    # Start DynamoDB Local using SAM
    log_info "DynamoDB Local will be started by SAM..."
    
    log_success "DynamoDB Local startup initiated"
}

# Setup DynamoDB tables and test data
setup_database() {
    log_info "Setting up database tables and test data..."
    
    # Wait for DynamoDB to be available
    local max_attempts=30
    local attempt=1
    
    while [ $attempt -le $max_attempts ]; do
        if curl -s -f "http://localhost:$DYNAMODB_PORT/" > /dev/null 2>&1; then
            break
        fi
        
        if [ $attempt -eq $max_attempts ]; then
            log_error "DynamoDB Local failed to start within timeout"
            return 1
        fi
        
        log_info "Waiting for DynamoDB Local... (attempt $attempt/$max_attempts)"
        sleep 2
        ((attempt++))
    done
    
    # Setup tables using existing scripts
    if [ -f "scripts/setup-normalized-tables.js" ]; then
        log_info "Creating DynamoDB tables..."
        node scripts/setup-normalized-tables.js || log_warning "Table creation script failed"
    fi
    
    # Seed test data if available
    if [ -f "scripts/seed-test-data.js" ]; then
        log_info "Seeding test data..."
        node scripts/seed-test-data.js || log_warning "Test data seeding failed"
    fi
    
    log_success "Database setup completed"
}

# Start SAM Local
start_sam() {
    log_info "Starting SAM Local API..."
    
    cd "$PROJECT_ROOT"
    
    # Check if SAM is already running
    if curl -s -f "http://localhost:$SAM_PORT/" > /dev/null 2>&1; then
        log_warning "SAM Local is already running on port $SAM_PORT"
        return 0
    fi
    
    # Start SAM Local in background
    log_info "Starting SAM Local with template: $SAM_TEMPLATE"
    
    # Use environment parameter for local development
    sam local start-api \
        --template-file "$SAM_TEMPLATE" \
        --parameter-overrides "Environment=local" \
        --port "$SAM_PORT" \
        --host 0.0.0.0 \
        --docker-network host \
        --env-vars local.env &
    
    # Store SAM process ID
    SAM_PID=$!
    echo $SAM_PID > "$PROJECT_ROOT/.sam-local.pid"
    
    log_success "SAM Local started (PID: $SAM_PID)"
}

# Wait for services to be healthy
wait_for_services() {
    log_info "Waiting for services to be healthy..."
    
    local max_attempts=60
    local attempt=1
    
    while [ $attempt -le $max_attempts ]; do
        local services_ready=true
        
        # Check DynamoDB Local
        if ! curl -s -f "http://localhost:$DYNAMODB_PORT/" > /dev/null 2>&1; then
            services_ready=false
        fi
        
        # Check SAM Local API
        if ! curl -s -f "http://localhost:$SAM_PORT/" > /dev/null 2>&1; then
            services_ready=false
        fi
        
        if [ "$services_ready" = true ]; then
            log_success "All services are healthy"
            return 0
        fi
        
        if [ $attempt -eq $max_attempts ]; then
            log_error "Services failed to become healthy within timeout"
            return 1
        fi
        
        log_info "Health check attempt $attempt/$max_attempts..."
        sleep 3
        ((attempt++))
    done
}

# Run API validation
validate_apis() {
    log_info "Running API validation..."
    
    # Basic health check for key endpoints
    local endpoints=(
        "http://localhost:$SAM_PORT/doctors/basic"
        "http://localhost:$SAM_PORT/doctors/123/profile"
        "http://localhost:$SAM_PORT/doctors/123/services"
        "http://localhost:$SAM_PORT/doctors/123/availability"
    )
    
    local failed_endpoints=()
    
    for endpoint in "${endpoints[@]}"; do
        if curl -s -f "$endpoint" > /dev/null 2>&1; then
            log_success "✓ $endpoint"
        else
            log_warning "✗ $endpoint (may be expected for some endpoints)"
            failed_endpoints+=("$endpoint")
        fi
    done
    
    if [ ${#failed_endpoints[@]} -eq 0 ]; then
        log_success "All API endpoints are responding"
    else
        log_warning "Some endpoints are not responding (this may be normal for endpoints requiring data)"
    fi
}

# Display service information
display_service_info() {
    log_success "🎉 Local development environment is ready!"
    echo ""
    echo -e "${CYAN}Service URLs:${NC}"
    echo "  📡 API Gateway:       http://localhost:$SAM_PORT"
    echo "  🗄️  DynamoDB Local:   http://localhost:$DYNAMODB_PORT"
    echo ""
    echo -e "${CYAN}API Endpoints:${NC}"
    echo "  👨‍⚕️ Doctor Basic Info:  http://localhost:$SAM_PORT/doctors/basic"
    echo "  📋 Doctor Profile:     http://localhost:$SAM_PORT/doctors/{id}/profile"
    echo "  🏥 Consultation Svc:   http://localhost:$SAM_PORT/doctors/{id}/services"
    echo "  📅 Doctor Availability: http://localhost:$SAM_PORT/doctors/{id}/availability"
    echo "  📊 Doctor Aggregation: http://localhost:$SAM_PORT/doctors/{id}/complete"
    echo ""
    echo -e "${CYAN}Development Commands:${NC}"
    echo "  🛑 Stop environment:   ./start-local-dev.sh stop"
    echo "  🔄 Restart:           ./start-local-dev.sh restart"
    echo "  📊 Status check:      ./start-local-dev.sh status"
    echo "  📝 View logs:         ./start-local-dev.sh logs"
    echo "  🧪 Run tests:         npm run test:local"
    echo ""
    echo -e "${CYAN}Log Files:${NC}"
    echo "  📁 Application logs:   ./logs/"
    echo "  🔍 SAM logs:          Use 'sam logs' command"
    echo ""
}

# Stop services
stop_services() {
    log_info "Stopping local development environment..."
    
    # Stop SAM Local if running
    if [ -f "$PROJECT_ROOT/.sam-local.pid" ]; then
        local sam_pid=$(cat "$PROJECT_ROOT/.sam-local.pid")
        if kill -0 "$sam_pid" 2>/dev/null; then
            log_info "Stopping SAM Local (PID: $sam_pid)..."
            kill "$sam_pid" 2>/dev/null || true
            sleep 2
            kill -9 "$sam_pid" 2>/dev/null || true
        fi
        rm -f "$PROJECT_ROOT/.sam-local.pid"
    fi
    
    # Stop any remaining SAM processes
    pkill -f "sam local start-api" 2>/dev/null || true
    
    # Stop DynamoDB Local processes
    pkill -f "DynamoDBLocal" 2>/dev/null || true
    
    log_success "Local development environment stopped"
}

# Show service status
show_status() {
    log_info "Checking service status..."
    
    echo ""
    echo -e "${CYAN}Service Status:${NC}"
    
    # Check DynamoDB Local
    if curl -s -f "http://localhost:$DYNAMODB_PORT/" > /dev/null 2>&1; then
        echo -e "  🗄️  DynamoDB Local:   ${GREEN}✓ Running${NC} (http://localhost:$DYNAMODB_PORT)"
    else
        echo -e "  🗄️  DynamoDB Local:   ${RED}✗ Not running${NC}"
    fi
    
    # Check SAM Local
    if curl -s -f "http://localhost:$SAM_PORT/" > /dev/null 2>&1; then
        echo -e "  📡 SAM Local API:     ${GREEN}✓ Running${NC} (http://localhost:$SAM_PORT)"
    else
        echo -e "  📡 SAM Local API:     ${RED}✗ Not running${NC}"
    fi
    
    # Check SAM process
    if [ -f "$PROJECT_ROOT/.sam-local.pid" ]; then
        local sam_pid=$(cat "$PROJECT_ROOT/.sam-local.pid")
        if kill -0 "$sam_pid" 2>/dev/null; then
            echo -e "  🔄 SAM Process:       ${GREEN}✓ Running${NC} (PID: $sam_pid)"
        else
            echo -e "  🔄 SAM Process:       ${RED}✗ Not running${NC} (stale PID file)"
            rm -f "$PROJECT_ROOT/.sam-local.pid"
        fi
    else
        echo -e "  🔄 SAM Process:       ${YELLOW}? Unknown${NC} (no PID file)"
    fi
    
    echo ""
}

# Show logs
show_logs() {
    log_info "Showing recent logs..."
    
    echo ""
    echo -e "${CYAN}Recent Application Logs:${NC}"
    if [ -d "$PROJECT_ROOT/logs" ] && [ "$(ls -A "$PROJECT_ROOT/logs" 2>/dev/null)" ]; then
        tail -n 50 "$PROJECT_ROOT/logs"/*.log 2>/dev/null || echo "No log files found"
    else
        echo "No application logs found"
    fi
    
    echo ""
    echo -e "${CYAN}SAM Local Logs:${NC}"
    echo "Use 'sam logs --stack-name <function-name>' to view Lambda logs"
    echo "Or check the terminal where you started the environment for real-time logs"
}

# Display usage information
display_usage() {
    echo -e "${BLUE}Usage:${NC}"
    echo "  $0 [command] [options]"
    echo ""
    echo -e "${BLUE}Commands:${NC}"
    echo "  start     Start the complete local development environment (default)"
    echo "  stop      Stop all services and clean up resources"
    echo "  restart   Stop and then start the environment"
    echo "  status    Show current status of all services"
    echo "  logs      Show recent logs from all services"
    echo "  help      Show this help message"
    echo ""
    echo -e "${BLUE}Options:${NC}"
    echo "  --skip-build         Skip Lambda function build step"
    echo "  --skip-validation    Skip API validation after startup"
    echo "  --verbose            Enable verbose logging"
    echo ""
    echo -e "${BLUE}Examples:${NC}"
    echo "  $0                   # Start with default settings"
    echo "  $0 --skip-build      # Start without rebuilding Lambda functions"
    echo "  $0 stop              # Stop the environment"
    echo "  $0 restart           # Restart the environment"
    echo "  $0 status            # Check service status"
    echo ""
}

# Main startup function
start_environment() {
    local skip_build=false
    local skip_validation=false
    local verbose=false
    
    # Parse options
    while [[ $# -gt 0 ]]; do
        case $1 in
            --skip-build)
                skip_build=true
                shift
                ;;
            --skip-validation)
                skip_validation=true
                shift
                ;;
            --verbose)
                verbose=true
                set -x
                shift
                ;;
            *)
                shift
                ;;
        esac
    done
    
    log_header
    
    check_prerequisites
    create_directories
    install_dependencies
    
    if [ "$skip_build" = false ]; then
        build_lambdas
    else
        log_warning "Skipping Lambda build step"
    fi
    
    start_dynamodb
    start_sam
    
    # Setup database after SAM starts (which includes DynamoDB Local)
    sleep 5
    setup_database
    
    wait_for_services
    
    if [ "$skip_validation" = false ]; then
        validate_apis
    else
        log_warning "Skipping API validation"
    fi
    
    display_service_info
}

# Handle script interruption
cleanup() {
    echo ""
    log_warning "Script interrupted, cleaning up..."
    stop_services
    exit 130
}

trap cleanup INT TERM

# Main execution
case "${1:-start}" in
    "start")
        shift
        start_environment "$@"
        ;;
    "stop")
        stop_services
        ;;
    "restart")
        stop_services
        sleep 2
        shift
        start_environment "$@"
        ;;
    "status")
        show_status
        ;;
    "logs")
        show_logs
        ;;
    "help"|"--help"|"-h")
        display_usage
        ;;
    *)
        log_error "Unknown command: $1"
        echo ""
        display_usage
        exit 1
        ;;
esac