#!/bin/bash

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
NC='\033[0m'

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"
SAM_PID_FILE="$PROJECT_ROOT/.sam-local.pid"
API_PORT=${API_PORT:-3001}
API_BASE_URL="http://localhost:$API_PORT"
SAM_TEMPLATE="$PROJECT_ROOT/template.yaml"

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

# Stop any existing SAM server
stop_sam() {
    log_info "Stopping any existing processes on port $API_PORT..."
    
    # Kill processes using the port
    lsof -i :$API_PORT 2>/dev/null | grep -v COMMAND | awk '{print $2}' | xargs kill -9 2>/dev/null || true
    
    # Kill SAM processes
    pkill -9 -f "sam local start-api" 2>/dev/null || true
    pkill -9 -f "sam local" 2>/dev/null || true
    
    # Clean up PID file
    if [ -f "$SAM_PID_FILE" ]; then
        rm -f "$SAM_PID_FILE"
    fi
    
    sleep 2
}

# Cleanup on exit
cleanup() {
    echo ""
    log_warning "Interrupted, stopping SAM server..."
    stop_sam
    exit 130
}

trap cleanup INT TERM

echo -e "${CYAN}"
echo "╔══════════════════════════════════════════════════════════════╗"
echo "║                                                              ║"
echo "║              🔄 Rebuild and Restart SAM API                 ║"
echo "║                                                              ║"
echo "╚══════════════════════════════════════════════════════════════╝"
echo -e "${NC}"

# Stop existing server
stop_sam

# Clean build artifacts
log_info "Cleaning build artifacts..."
rm -rf "$PROJECT_ROOT/dist/"
rm -rf "$PROJECT_ROOT/src/lambdas/*/dist/"
rm -rf "$PROJECT_ROOT/src/lambdas/*/node_modules/"
rm -rf "$PROJECT_ROOT/.aws-sam/build/"

# Install dependencies
log_info "Installing dependencies..."
cd "$PROJECT_ROOT"
npm install

# Build lambdas
log_info "Building lambdas..."
npm run build

# Build SAM
log_info "Building SAM template..."
sam build --template-file "$SAM_TEMPLATE" || log_warning "SAM build had issues, continuing..."

# Start SAM local API in background
log_info "Starting SAM local API on port $API_PORT..."

# Verify port is free
if lsof -i :$API_PORT 2>/dev/null | grep -q LISTEN; then
    log_error "Port $API_PORT is still in use, forcing cleanup..."
    lsof -i :$API_PORT 2>/dev/null | grep -v COMMAND | awk '{print $2}' | xargs kill -9 2>/dev/null || true
    sleep 3
fi

cd "$PROJECT_ROOT"
sam local start-api \
    --template-file "$SAM_TEMPLATE" \
    --parameter-overrides "Environment=local" \
    --port "$API_PORT" \
    --host 0.0.0.0 \
    --env-vars src/local-dev/sam-env-vars.json > "$PROJECT_ROOT/logs/sam-local.log" 2>&1 &
SAM_PID=$!
echo $SAM_PID > "$SAM_PID_FILE"

log_success "SAM local API started (PID: $SAM_PID)"

# Wait for server to start
log_info "Waiting for SAM API to start..."
HEALTH_CHECK_PASSED=false
MAX_ATTEMPTS=30

for i in $(seq 1 $MAX_ATTEMPTS); do
  if curl -s "$API_BASE_URL/therapists" > /dev/null 2>&1; then
    log_success "API is responding"
    HEALTH_CHECK_PASSED=true
    break
  fi
  log_info "Attempt $i/$MAX_ATTEMPTS: Waiting for API..."
  sleep 2
done

if [ "$HEALTH_CHECK_PASSED" = false ]; then
  log_error "API failed to start or is not responding"
  log_error "Check logs at: $PROJECT_ROOT/logs/sam-local.log"
  stop_sam
  exit 1
fi

# Test key endpoints
log_info "Testing key API endpoints..."

# Test therapists endpoint
if curl -s "$API_BASE_URL/therapists" > /dev/null 2>&1; then
  log_success "GET /therapists - OK"
else
  log_warning "GET /therapists - FAILED"
fi

# Test appointments endpoint
if curl -s "$API_BASE_URL/appointments" > /dev/null 2>&1; then
  log_success "GET /appointments - OK"
else
  log_warning "GET /appointments - FAILED"
fi

echo ""
log_success "Rebuild and restart complete!"
echo ""
echo -e "${CYAN}Service Information:${NC}"
echo "  📡 API URL:           $API_BASE_URL"
echo "  🔧 Process ID:        $SAM_PID"
echo "  📝 Log file:          $PROJECT_ROOT/logs/sam-local.log"
echo "  🌐 API Explorer:      http://localhost:8000/api-explorer-normalized.html"
echo ""
echo -e "${CYAN}Available Endpoints:${NC}"
echo "  GET    /therapists                 - Get all therapists"
echo "  POST   /therapists                 - Create therapist"
echo "  GET    /therapists/{id}            - Get therapist by ID"
echo "  GET    /therapists/{id}/profile    - Get therapist profile"
echo "  GET    /therapists/availability    - Get availability"
echo "  POST   /appointments               - Create appointment"
echo "  GET    /appointments               - Get appointments"
echo ""
echo -e "${CYAN}Commands:${NC}"
echo "  View logs:            tail -f $PROJECT_ROOT/logs/sam-local.log"
echo "  Stop server:          kill $SAM_PID"
echo "  Check status:         curl $API_BASE_URL/therapists"
echo ""

# Keep the script running to maintain the server
wait $SAM_PID
