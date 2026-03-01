#!/bin/bash

# API Endpoint Testing Script
# Tests all deployed API endpoints to verify functionality

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Check if API URL is provided
if [ -z "$1" ]; then
    echo -e "${RED}Error: API URL not provided${NC}"
    echo "Usage: $0 <api-url>"
    echo "Example: $0 https://abc123.execute-api.us-east-1.amazonaws.com"
    exit 1
fi

API_URL="$1"

# Remove trailing slash if present
API_URL="${API_URL%/}"

echo "========================================="
echo "API Endpoint Testing"
echo "========================================="
echo "API URL: $API_URL"
echo "Time: $(date)"
echo ""

# Test counter
TOTAL_TESTS=0
PASSED_TESTS=0
FAILED_TESTS=0

# Function to test an endpoint
test_endpoint() {
    local method="$1"
    local path="$2"
    local expected_status="$3"
    local description="$4"
    local data="$5"
    
    TOTAL_TESTS=$((TOTAL_TESTS + 1))
    
    echo -e "${BLUE}Test $TOTAL_TESTS: $description${NC}"
    echo "  Method: $method"
    echo "  Path: $path"
    echo "  Expected: $expected_status"
    
    # Build curl command
    if [ -z "$data" ]; then
        response=$(curl -s -w "\n%{http_code}" -X "$method" "$API_URL$path" \
            -H "Content-Type: application/json" 2>&1)
    else
        response=$(curl -s -w "\n%{http_code}" -X "$method" "$API_URL$path" \
            -H "Content-Type: application/json" \
            -d "$data" 2>&1)
    fi
    
    # Extract status code (last line)
    status_code=$(echo "$response" | tail -n 1)
    
    # Extract body (all but last line)
    body=$(echo "$response" | sed '$d')
    
    # Check if status code matches expected
    if [ "$status_code" = "$expected_status" ]; then
        echo -e "  ${GREEN}✓ PASSED${NC} (Status: $status_code)"
        PASSED_TESTS=$((PASSED_TESTS + 1))
        
        # Pretty print JSON response if available
        if echo "$body" | jq . > /dev/null 2>&1; then
            echo "  Response:"
            echo "$body" | jq . | sed 's/^/    /'
        else
            echo "  Response: $body"
        fi
    else
        echo -e "  ${RED}✗ FAILED${NC} (Expected: $expected_status, Got: $status_code)"
        FAILED_TESTS=$((FAILED_TESTS + 1))
        echo "  Response: $body"
    fi
    
    echo ""
}

# ============================================
# Client Endpoints
# ============================================
echo "========================================="
echo "Testing Client Endpoints"
echo "========================================="
echo ""

test_endpoint "GET" "/clients" "200" "Get all clients"

test_endpoint "POST" "/clients" "201" "Create a new client" \
    '{
        "email": "test@example.com",
        "firstName": "Test",
        "lastName": "User",
        "phoneNumber": "+1234567890",
        "dateOfBirth": "1990-01-01"
    }'

test_endpoint "GET" "/clients/by-email?email=test@example.com" "200" "Get client by email"

# ============================================
# Therapist Endpoints
# ============================================
echo "========================================="
echo "Testing Therapist Endpoints"
echo "========================================="
echo ""

test_endpoint "GET" "/therapists" "200" "Get all therapists"

test_endpoint "GET" "/therapists/search" "200" "Search therapists"

test_endpoint "GET" "/therapists/search?specialization=anxiety" "200" "Search therapists by specialization"

test_endpoint "GET" "/therapists/search?gender=female&language=english" "200" "Search therapists with filters"

# ============================================
# Therapist Profile Endpoints
# ============================================
echo "========================================="
echo "Testing Therapist Profile Endpoints"
echo "========================================="
echo ""

# Note: These will likely return 404 if no therapists exist
test_endpoint "GET" "/therapists/test-id/profile" "200" "Get therapist profile" || true

# ============================================
# Consultation Services Endpoints
# ============================================
echo "========================================="
echo "Testing Consultation Services Endpoints"
echo "========================================="
echo ""

test_endpoint "GET" "/therapists/services/test-id" "200" "Get therapist services" || true

# ============================================
# Therapist Availability Endpoints
# ============================================
echo "========================================="
echo "Testing Therapist Availability Endpoints"
echo "========================================="
echo ""

test_endpoint "GET" "/therapists/availability/test-id" "200" "Get therapist availability" || true

test_endpoint "GET" "/therapists/availability/test-id/slots?date=2026-03-01" "200" "Get available slots" || true

# ============================================
# Appointment Endpoints
# ============================================
echo "========================================="
echo "Testing Appointment Endpoints"
echo "========================================="
echo ""

test_endpoint "GET" "/appointments" "200" "Get all appointments"

test_endpoint "POST" "/appointments" "201" "Create a new appointment" \
    '{
        "clientId": "test-client-id",
        "therapistId": "test-therapist-id",
        "startTime": "2026-03-01T10:00:00Z",
        "endTime": "2026-03-01T11:00:00Z",
        "type": "video",
        "status": "scheduled"
    }' || true

test_endpoint "GET" "/appointments/client?clientId=test-client-id" "200" "Get client appointments" || true

test_endpoint "GET" "/appointments/therapist?therapistId=test-therapist-id" "200" "Get therapist appointments" || true

# ============================================
# Clinical Notes Endpoints
# ============================================
echo "========================================="
echo "Testing Clinical Notes Endpoints"
echo "========================================="
echo ""

test_endpoint "GET" "/clinical-notes" "200" "Get all clinical notes"

test_endpoint "GET" "/clinical-notes/therapist?therapistId=test-id" "200" "Get therapist clinical notes" || true

test_endpoint "GET" "/clinical-notes/client?clientId=test-id" "200" "Get client clinical notes" || true

# ============================================
# Chatbot Endpoints
# ============================================
echo "========================================="
echo "Testing Chatbot Endpoints"
echo "========================================="
echo ""

test_endpoint "POST" "/chat/start" "200" "Start chat session" \
    '{
        "userId": "test-user-123",
        "userName": "Test User"
    }'

test_endpoint "POST" "/chat/message" "200" "Send chat message" \
    '{
        "sessionId": "test-session-id",
        "message": "Hello, chatbot!"
    }' || true

# ============================================
# Aggregation Endpoints
# ============================================
echo "========================================="
echo "Testing Aggregation Endpoints"
echo "========================================="
echo ""

test_endpoint "GET" "/therapists/aggregated/test-id" "200" "Get aggregated therapist data" || true

test_endpoint "GET" "/therapists/aggregated/cache/stats" "200" "Get cache statistics"

# ============================================
# CORS Preflight Tests
# ============================================
echo "========================================="
echo "Testing CORS Preflight (OPTIONS)"
echo "========================================="
echo ""

test_endpoint "OPTIONS" "/therapists" "200" "CORS preflight for therapists"

test_endpoint "OPTIONS" "/clients" "200" "CORS preflight for clients"

test_endpoint "OPTIONS" "/appointments" "200" "CORS preflight for appointments"

# ============================================
# Summary
# ============================================
echo "========================================="
echo "Test Summary"
echo "========================================="
echo ""
echo "Total Tests: $TOTAL_TESTS"
echo -e "${GREEN}Passed: $PASSED_TESTS${NC}"
echo -e "${RED}Failed: $FAILED_TESTS${NC}"
echo ""

if [ $FAILED_TESTS -eq 0 ]; then
    echo -e "${GREEN}✓ All tests passed!${NC}"
    exit 0
else
    echo -e "${RED}✗ Some tests failed${NC}"
    echo ""
    echo "Common reasons for failures:"
    echo "  - Database is empty (no data seeded)"
    echo "  - Lambda functions have errors"
    echo "  - Database connection issues"
    echo "  - Missing environment variables"
    echo ""
    echo "Check CloudWatch Logs for detailed error messages:"
    echo "  aws logs tail /aws/lambda/<function-name> --follow"
    exit 1
fi
