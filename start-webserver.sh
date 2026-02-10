#!/bin/bash

# Webserver Rebuild and Restart Script
# Starts the Postgres-based Doctor API Server with automatic rebuild and restart capabilities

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
SERVER_FILE="$PROJECT_ROOT/postgres-api-server.js"
PID_FILE="$PROJECT_ROOT/.webserver.pid"
LOG_FILE="$PROJECT_ROOT/logs/webserver.log"
API_PORT="${API_PORT:-3001}"

# Ensure logs directory exists
mkdir -p "$PROJECT_ROOT/logs"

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
    echo "║        🚀 Postgres Doctor API Server - Rebuild & Restart     ║"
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
    
    if [ ${#missing_tools[@]} -ne 0 ]; then
        log_error "Missing required tools: ${missing_tools[*]}"
        exit 1
    fi
    
    log_success "All prerequisites are installed"
}

# Install dependencies
install_dependencies() {
    log_info "Installing dependencies..."
    
    cd "$PROJECT_ROOT"
    
    if [ ! -d "node_modules" ] || [ "package.json" -nt "node_modules" ]; then
        npm install
    else
        log_info "Dependencies already installed"
    fi
    
    log_success "Dependencies ready"
}

# Stop existing server
stop_server() {
    if [ -f "$PID_FILE" ]; then
        local pid=$(cat "$PID_FILE")
        if kill -0 "$pid" 2>/dev/null; then
            log_info "Stopping existing server (PID: $pid)..."
            kill "$pid" 2>/dev/null || true
            sleep 2
            kill -9 "$pid" 2>/dev/null || true
            log_success "Server stopped"
        fi
        rm -f "$PID_FILE"
    fi
    
    # Kill any remaining node processes running the server
    pkill -f "postgres-api-server.js" 2>/dev/null || true
}

# Start server
start_server() {
    log_info "Starting Postgres Doctor API Server..."
    
    cd "$PROJECT_ROOT"
    
    # Start server in background with logging
    node "$SERVER_FILE" >> "$LOG_FILE" 2>&1 &
    local pid=$!
    
    # Store PID
    echo $pid > "$PID_FILE"
    
    log_success "Server started (PID: $pid)"
    
    # Wait for server to be ready
    log_info "Waiting for server to be ready..."
    local max_attempts=30
    local attempt=1
    
    while [ $attempt -le $max_attempts ]; do
        if curl -s -f "http://localhost:$API_PORT/health" > /dev/null 2>&1; then
            log_success "Server is ready and responding"
            return 0
        fi
        
        if [ $attempt -eq $max_attempts ]; then
            log_error "Server failed to start or is not responding"
            log_error "Check logs at: $LOG_FILE"
            return 1
        fi
        
        log_info "Attempt $attempt/$max_attempts: Waiting for server..."
        sleep 1
        ((attempt++))
    done
}

# Validate server
validate_server() {
    log_info "Validating server endpoints..."
    
    local endpoints=(
        "/health"
        "/doctors/basic"
        "/appointments"
    )
    
    local failed=0
    
    for endpoint in "${endpoints[@]}"; do
        if curl -s -f "http://localhost:$API_PORT$endpoint" > /dev/null 2>&1; then
            log_success "✓ GET $endpoint"
        else
            log_warning "✗ GET $endpoint"
            ((failed++))
        fi
    done
    
    if [ $failed -eq 0 ]; then
        log_success "All endpoints validated"
        return 0
    else
        log_warning "$failed endpoint(s) failed validation"
        return 1
    fi
}

# Display server info
display_server_info() {
    log_success "🎉 Webserver is ready!"
    echo ""
    echo -e "${CYAN}Server Information:${NC}"
    echo "  🌐 API URL:           http://localhost:$API_PORT"
    echo "  📝 Log File:          $LOG_FILE"
    echo "  🔑 Process ID:        $(cat $PID_FILE)"
    echo ""
    echo -e "${CYAN}Available Endpoints:${NC}"
    echo "  GET    /health                     - Health check"
    echo "  POST   /doctors/basic              - Create doctor"
    echo "  GET    /doctors/basic              - Get all doctors"
    echo "  GET    /doctors/basic/:id          - Get doctor by ID"
    echo "  PUT    /doctors/basic/:id          - Update doctor"
    echo "  DELETE /doctors/basic/:id          - Delete doctor"
    echo "  GET    /doctors/:id/profile        - Get doctor profile"
    echo "  POST   /doctors/:id/profile        - Create profile"
    echo "  PUT    /doctors/:id/profile        - Update profile"
    echo "  GET    /doctors/search             - Search doctors"
    echo "  POST   /appointments               - Create appointment"
    echo "  GET    /appointments               - Get appointments"
    echo ""
    echo -e "${CYAN}Commands:${NC}"
    echo "  ./start-webserver.sh stop          - Stop the server"
    echo "  ./start-webserver.sh restart       - Restart the server"
    echo "  ./start-webserver.sh status        - Check server status"
    echo "  ./start-webserver.sh logs          - View server logs"
    echo ""
}

# Show server status
show_status() {
    log_info "Checking server status..."
    
    echo ""
    echo -e "${CYAN}Server Status:${NC}"
    
    if [ -f "$PID_FILE" ]; then
        local pid=$(cat "$PID_FILE")
        if kill -0 "$pid" 2>/dev/null; then
            echo -e "  🟢 Status:            ${GREEN}Running${NC} (PID: $pid)"
            
            # Check if responding
            if curl -s -f "http://localhost:$API_PORT/health" > /dev/null 2>&1; then
                echo -e "  📡 API:               ${GREEN}Responding${NC}"
            else
                echo -e "  📡 API:               ${RED}Not responding${NC}"
            fi
        else
            echo -e "  🔴 Status:            ${RED}Not running${NC} (stale PID file)"
            rm -f "$PID_FILE"
        fi
    else
        echo -e "  🔴 Status:            ${RED}Not running${NC}"
    fi
    
    echo -e "  🌐 API URL:           http://localhost:$API_PORT"
    echo -e "  📝 Log File:          $LOG_FILE"
    echo ""
}

# Show logs
show_logs() {
    log_info "Showing server logs..."
    
    if [ -f "$LOG_FILE" ]; then
        echo ""
        echo -e "${CYAN}Recent Logs (last 50 lines):${NC}"
        tail -n 50 "$LOG_FILE"
    else
        echo "No log file found"
    fi
}

# Display usage
display_usage() {
    echo -e "${BLUE}Usage:${NC}"
    echo "  $0 [command] [options]"
    echo ""
    echo -e "${BLUE}Commands:${NC}"
    echo "  start     Start the webserver with rebuild (default)"
    echo "  stop      Stop the webserver"
    echo "  restart   Stop and restart the webserver"
    echo "  status    Show server status"
    echo "  logs      Show server logs"
    echo "  help      Show this help message"
    echo ""
    echo -e "${BLUE}Options:${NC}"
    echo "  --skip-deps          Skip dependency installation"
    echo "  --verbose            Enable verbose output"
    echo ""
    echo -e "${BLUE}Examples:${NC}"
    echo "  $0                   # Start with rebuild"
    echo "  $0 --skip-deps       # Start without reinstalling dependencies"
    echo "  $0 stop              # Stop the server"
    echo "  $0 restart           # Restart the server"
    echo "  $0 status            # Check status"
    echo ""
}

# Main startup function
start_webserver() {
    local skip_deps=false
    local verbose=false
    
    # Parse options
    while [[ $# -gt 0 ]]; do
        case $1 in
            --skip-deps)
                skip_deps=true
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
    
    if [ "$skip_deps" = false ]; then
        install_dependencies
    else
        log_warning "Skipping dependency installation"
    fi
    
    stop_server
    start_server || exit 1
    validate_server
    display_server_info
}

# Handle script interruption
cleanup() {
    echo ""
    log_warning "Script interrupted"
    exit 130
}

trap cleanup INT TERM

# Main execution
case "${1:-start}" in
    "start")
        shift
        start_webserver "$@"
        ;;
    "stop")
        stop_server
        ;;
    "restart")
        stop_server
        sleep 2
        shift
        start_webserver "$@"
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
