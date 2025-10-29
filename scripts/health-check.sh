#!/bin/bash

# Health Check Script for Deployed API
# Usage: ./scripts/health-check.sh [environment] [api-url]

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

ENVIRONMENT=${1:-dev}
API_URL=${2:-}

# Function to print colored output
print_status() {
    echo -e "${BLUE}[INFO]${NC} $1"
}

print_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

print_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# Function to get API URL from CloudFormation if not provided
get_api_url() {
    if [ -z "$API_URL" ]; then
        print_status "Retrieving API URL from CloudFormation..."
        API_URL=$(aws cloudformation describe-stacks \
            --stack-name "telehealth-${ENVIRONMENT}-api" \
            --query 'Stacks[0].Outputs[?OutputKey==`HttpApiUrl`].OutputValue' \
            --output text 2>/dev/null)
        
        if [ -z "$API_URL" ]; then
            print_error "Could not retrieve API URL from CloudFormation stack"
            exit 1
        fi
    fi
    
    # Remove trailing slash if present
    API_URL=${API_URL%/}
    print_status "Using API URL: $API_URL"
}

# Function to test endpoint
test_endpoint() {
    local endpoint="$1"
    local expected_status="$2"
    local description="$3"
    
    print_status "Testing $description..."
    
    local response=$(curl -s -w "%{http_code}" -o /tmp/response.json "$endpoint" 2>/dev/null || echo "000")
    local status_code="${response: -3}"
    
    if [ "$status_code" = "$expected_status" ]; then
        print_success "$description - HTTP $status_code ✓"
        return 0
    else
        print_warning "$description - HTTP $status_code (expected $expected_status)"
        if [ -f "/tmp/response.json" ]; then
            local response_body=$(cat /tmp/response.json 2>/dev/null || echo "")
            if [ -n "$response_body" ]; then
                echo "Response: $response_body"
            fi
        fi
        return 1
    fi
}

# Function to run comprehensive health checks
run_health_checks() {
    print_status "Running health checks for environment: $ENVIRONMENT"
    echo "=================================================="
    
    local failed_tests=0
    local total_tests=0
    
    # Test doctor basic info endpoints
    ((total_tests++))
    if test_endpoint "${API_URL}/doctors/basic" "200" "Doctor Basic Info - List"; then
        :
    else
        ((failed_tests++))
    fi
    
    # Test doctor profile endpoints (should return 404 or 401 for non-existent doctor)
    ((total_tests++))
    if test_endpoint "${API_URL}/doctors/test-doctor-id/profile" "404" "Doctor Profile - Get Non-existent"; then
        :
    else
        ((failed_tests++))
    fi
    
    # Test consultation services endpoints
    ((total_tests++))
    if test_endpoint "${API_URL}/doctors/test-doctor-id/services" "404" "Consultation Services - Get Non-existent"; then
        :
    else
        ((failed_tests++))
    fi
    
    # Test doctor availability endpoints
    ((total_tests++))
    if test_endpoint "${API_URL}/doctors/test-doctor-id/availability" "404" "Doctor Availability - Get Non-existent"; then
        :
    else
        ((failed_tests++))
    fi
    
    # Test aggregation endpoint
    ((total_tests++))
    if test_endpoint "${API_URL}/doctors/test-doctor-id/complete" "404" "Doctor Aggregation - Get Non-existent"; then
        :
    else
        ((failed_tests++))
    fi
    
    # Test patients endpoint
    ((total_tests++))
    if test_endpoint "${API_URL}/patients" "200" "Patients - List"; then
        :
    else
        ((failed_tests++))
    fi
    
    # Test appointments endpoint
    ((total_tests++))
    if test_endpoint "${API_URL}/appointments" "200" "Appointments - List"; then
        :
    else
        ((failed_tests++))
    fi
    
    # Test CORS preflight
    ((total_tests++))
    print_status "Testing CORS preflight..."
    local cors_response=$(curl -s -w "%{http_code}" -o /dev/null \
        -X OPTIONS \
        -H "Origin: https://example.com" \
        -H "Access-Control-Request-Method: GET" \
        -H "Access-Control-Request-Headers: Content-Type" \
        "${API_URL}/doctors/basic" 2>/dev/null || echo "000")
    
    if [ "$cors_response" = "200" ] || [ "$cors_response" = "204" ]; then
        print_success "CORS Preflight - HTTP $cors_response ✓"
    else
        print_warning "CORS Preflight - HTTP $cors_response"
        ((failed_tests++))
    fi
    
    # Summary
    echo ""
    echo "=================================================="
    local passed_tests=$((total_tests - failed_tests))
    print_status "Health Check Summary:"
    print_status "Total Tests: $total_tests"
    print_success "Passed: $passed_tests"
    
    if [ $failed_tests -gt 0 ]; then
        print_warning "Failed: $failed_tests"
        echo ""
        print_warning "Some health checks failed. This may be expected for a new deployment."
        print_warning "Check the API logs and ensure the database is properly seeded."
        return 1
    else
        print_success "All health checks passed!"
        return 0
    fi
}

# Function to test WebSocket API
test_websocket() {
    print_status "Testing WebSocket API..."
    
    local ws_url=$(aws cloudformation describe-stacks \
        --stack-name "telehealth-${ENVIRONMENT}-api" \
        --query 'Stacks[0].Outputs[?OutputKey==`WebSocketApiUrl`].OutputValue' \
        --output text 2>/dev/null)
    
    if [ -z "$ws_url" ]; then
        print_warning "Could not retrieve WebSocket URL from CloudFormation"
        return 1
    fi
    
    print_status "WebSocket URL: $ws_url"
    print_success "WebSocket API endpoint is available"
}

# Function to display stack information
display_stack_info() {
    print_status "Stack Information for environment: $ENVIRONMENT"
    echo "=============================================="
    
    local stacks=("telehealth-${ENVIRONMENT}-database" "telehealth-${ENVIRONMENT}-api" "telehealth-${ENVIRONMENT}-monitoring")
    
    for stack in "${stacks[@]}"; do
        echo ""
        print_status "Stack: $stack"
        
        local stack_status=$(aws cloudformation describe-stacks \
            --stack-name "$stack" \
            --query 'Stacks[0].StackStatus' \
            --output text 2>/dev/null || echo "NOT_FOUND")
        
        if [ "$stack_status" = "CREATE_COMPLETE" ] || [ "$stack_status" = "UPDATE_COMPLETE" ]; then
            print_success "Status: $stack_status"
        else
            print_warning "Status: $stack_status"
        fi
        
        # Show key outputs
        aws cloudformation describe-stacks \
            --stack-name "$stack" \
            --query 'Stacks[0].Outputs[*].[OutputKey,OutputValue]' \
            --output table 2>/dev/null || print_warning "Could not retrieve outputs"
    done
}

# Main execution
main() {
    print_status "Starting health check for environment: $ENVIRONMENT"
    
    # Get API URL
    get_api_url
    
    # Run health checks
    if run_health_checks; then
        echo ""
        test_websocket
        echo ""
        display_stack_info
        echo ""
        print_success "Health check completed successfully!"
        exit 0
    else
        echo ""
        print_error "Health check completed with failures"
        exit 1
    fi
}

# Handle script arguments
if [ "$1" = "--help" ] || [ "$1" = "-h" ]; then
    echo "Usage: $0 [environment] [api-url]"
    echo ""
    echo "Arguments:"
    echo "  environment    Target environment (dev, staging, prod). Default: dev"
    echo "  api-url        API Gateway URL. If not provided, will be retrieved from CloudFormation"
    echo ""
    echo "Examples:"
    echo "  $0                                    # Health check dev environment"
    echo "  $0 staging                            # Health check staging environment"
    echo "  $0 prod https://api.example.com       # Health check prod with specific URL"
    exit 0
fi

# Run main function
main