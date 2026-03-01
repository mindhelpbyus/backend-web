#!/bin/bash

# CDK Deployment Issues Fix Script
# This script fixes the critical issues identified in the CDK stack

set -e  # Exit on error

echo "========================================="
echo "CDK Deployment Issues Fix Script"
echo "========================================="
echo ""

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Function to print colored output
print_status() {
    echo -e "${GREEN}✓${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}⚠${NC} $1"
}

print_error() {
    echo -e "${RED}✗${NC} $1"
}

# Check if we're in the correct directory
if [ ! -f "backend_stack.py" ]; then
    print_error "Error: backend_stack.py not found. Please run this script from the cdk/ directory."
    exit 1
fi

print_status "Starting fixes..."
echo ""

# ============================================
# Fix 1: Build consultation-services Lambda
# ============================================
echo "Fix 1: Building consultation-services Lambda..."

if [ -d "../src/lambdas/consultation-services" ]; then
    cd ../src/lambdas/consultation-services
    
    if [ ! -d "dist" ]; then
        print_warning "dist/ folder missing. Building..."
        
        if [ -f "package.json" ]; then
            npm install
            npm run build
            print_status "consultation-services Lambda built successfully"
        else
            print_error "package.json not found in consultation-services"
            exit 1
        fi
    else
        print_status "consultation-services Lambda already built"
    fi
    
    cd ../../../cdk
else
    print_error "consultation-services directory not found"
    exit 1
fi

echo ""

# ============================================
# Fix 2: Check all Lambda dist/ folders
# ============================================
echo "Fix 2: Checking all Lambda dist/ folders..."

LAMBDA_DIRS=(
    "appointments"
    "chatbot"
    "chatbot-websocket"
    "clients"
    "clinical-notes"
    "consultation-services"
    "therapist-aggregation"
    "therapist-availability"
    "therapist-profile"
    "therapist-search"
    "therapists"
)

MISSING_DIST=()

for lambda_dir in "${LAMBDA_DIRS[@]}"; do
    if [ ! -d "../src/lambdas/$lambda_dir/dist" ]; then
        MISSING_DIST+=("$lambda_dir")
    fi
done

if [ ${#MISSING_DIST[@]} -eq 0 ]; then
    print_status "All Lambda functions have dist/ folders"
else
    print_warning "The following Lambda functions are missing dist/ folders:"
    for lambda_dir in "${MISSING_DIST[@]}"; do
        echo "  - $lambda_dir"
    done
    echo ""
    echo "Building missing Lambda functions..."
    
    for lambda_dir in "${MISSING_DIST[@]}"; do
        echo "Building $lambda_dir..."
        cd "../src/lambdas/$lambda_dir"
        
        if [ -f "package.json" ]; then
            npm install
            npm run build
            print_status "$lambda_dir built successfully"
        else
            print_warning "$lambda_dir has no package.json, skipping"
        fi
        
        cd ../../../cdk
    done
fi

echo ""

# ============================================
# Fix 3: Create backup of backend_stack.py
# ============================================
echo "Fix 3: Creating backup of backend_stack.py..."

if [ ! -f "backend_stack.py.backup" ]; then
    cp backend_stack.py backend_stack.py.backup
    print_status "Backup created: backend_stack.py.backup"
else
    print_warning "Backup already exists, skipping"
fi

echo ""

# ============================================
# Fix 4: Check Python dependencies
# ============================================
echo "Fix 4: Checking Python dependencies..."

if [ ! -d "venv" ]; then
    print_warning "Virtual environment not found. Creating..."
    python3 -m venv venv
    print_status "Virtual environment created"
fi

source venv/bin/activate

if ! pip show aws-cdk-lib > /dev/null 2>&1; then
    print_warning "CDK dependencies not installed. Installing..."
    pip install -r requirements.txt
    print_status "Dependencies installed"
else
    print_status "CDK dependencies already installed"
fi

echo ""

# ============================================
# Fix 5: Validate CDK synthesis
# ============================================
echo "Fix 5: Validating CDK synthesis..."

print_warning "Note: CDK synthesis will fail due to therapist-basic-info Lambda issue"
print_warning "This is expected and documented in CDK_DEPLOYMENT_EVALUATION.md"
echo ""

# Try to synthesize (will likely fail, but that's okay)
if cdk synth > /dev/null 2>&1; then
    print_status "CDK synthesis successful!"
else
    print_error "CDK synthesis failed (expected due to therapist-basic-info issue)"
    echo ""
    echo "To fix this, you need to either:"
    echo "  1. Create the therapist-basic-info Lambda function"
    echo "  2. Remove references to therapist-basic-info from backend_stack.py"
    echo "  3. Use the therapists Lambda instead"
    echo ""
    echo "See CDK_DEPLOYMENT_EVALUATION.md for detailed instructions"
fi

echo ""

# ============================================
# Summary
# ============================================
echo "========================================="
echo "Fix Summary"
echo "========================================="
echo ""

print_status "Completed fixes:"
echo "  ✓ Built consultation-services Lambda"
echo "  ✓ Checked all Lambda dist/ folders"
echo "  ✓ Created backup of backend_stack.py"
echo "  ✓ Verified Python dependencies"
echo ""

print_warning "Remaining issues:"
echo "  ⚠ therapist-basic-info Lambda missing (manual fix required)"
echo "  ⚠ Secrets Manager ordering issue (manual fix required)"
echo "  ⚠ Hardcoded JWT secret (manual fix required)"
echo ""

echo "Next steps:"
echo "  1. Review CDK_DEPLOYMENT_EVALUATION.md for detailed instructions"
echo "  2. Fix the therapist-basic-info Lambda issue"
echo "  3. Fix the Secrets Manager ordering issue"
echo "  4. Update JWT and OpenAI secrets"
echo "  5. Run 'cdk synth' to validate"
echo "  6. Run 'cdk deploy' to deploy to AWS"
echo ""

print_status "Script completed!"
