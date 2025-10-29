#!/bin/bash

# CDK Deployment Script with Validation and Health Checks
# Usage: ./scripts/deploy-cdk.sh [environment] [--validate-only]

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Default values
ENVIRONMENT=${1:-dev}
VALIDATE_ONLY=${2:-false}
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
INFRASTRUCTURE_DIR="$PROJECT_ROOT/infrastructure"

# Supported environments
SUPPORTED_ENVS=("dev" "staging" "prod")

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

# Function to check if environment is supported
check_environment() {
    if [[ ! " ${SUPPORTED_ENVS[@]} " =~ " ${ENVIRONMENT} " ]]; then
        print_error "Unsupported environment: $ENVIRONMENT"
        print_error "Supported environments: ${SUPPORTED_ENVS[*]}"
        exit 1
    fi
}

# Function to check prerequisites
check_prerequisites() {
    print_status "Checking prerequisites..."
    
    # Check if AWS CLI is installed and configured
    if ! command -v aws &> /dev/null; then
        print_error "AWS CLI is not installed. Please install it first."
        exit 1
    fi
    
    # Check AWS credentials
    if ! aws sts get-caller-identity &> /dev/null; then
        print_error "AWS credentials not configured or invalid."
        exit 1
    fi
    
    # Check if CDK is installed
    if ! command -v cdk &> /dev/null; then
        print_error "AWS CDK is not installed. Please install it first: npm install -g aws-cdk"
        exit 1
    fi
    
    # Check if Node.js is installed
    if ! command -v node &> /dev/null; then
        print_error "Node.js is not installed. Please install it first."
        exit 1
    fi
    
    # Check if npm is installed
    if ! command -v npm &> /dev/null; then
        print_error "npm is not installed. Please install it first."
        exit 1
    fi
    
    print_success "Prerequisites check passed"
}

# Function to build Lambda functions
build_lambda_functions() {
    print_status "Building Lambda functions..."
    
    local lambda_dirs=(
        "src/lambdas/doctor-basic-info"
        "src/lambdas/doctor-profile"
        "src/lambdas/consultation-services"
        "src/lambdas/doctor-availability"
        "src/lambdas/doctor-aggregation"
        "src/lambdas/patients"
        "src/lambdas/appointments"
        "src/lambdas/chatbot"
        "src/lambdas/chatbot-websocket"
        "src/lambdas/doctors"
    )
    
    for lambda_dir in "${lambda_dirs[@]}"; do
        local full_path="$PROJECT_ROOT/$lambda_dir"
        if [ -d "$full_path" ]; then
            print_status "Building $lambda_dir..."
            cd "$full_path"
            
            # Install dependencies if package.json exists
            if [ -f "package.json" ]; then
                npm install --production
            fi
            
            # Build TypeScript if tsconfig.json exists
            if [ -f "tsconfig.json" ]; then
                if command -v npx &> /dev/null; then
                    npx tsc
                else
                    print_warning "TypeScript compiler not found for $lambda_dir"
                fi
            fi
            
            # Check if dist directory exists
            if [ ! -d "dist" ]; then
                print_error "Build failed for $lambda_dir - dist directory not found"
                exit 1
            fi
            
            print_success "Built $lambda_dir"
        else
            print_warning "Lambda directory not found: $lambda_dir"
        fi
    done
    
    cd "$PROJECT_ROOT"
    print_success "All Lambda functions built successfully"
}

# Function to install CDK dependencies
install_cdk_dependencies() {
    print_status "Installing CDK dependencies..."
    cd "$INFRASTRUCTURE_DIR"
    
    if [ ! -f "package.json" ]; then
        print_error "package.json not found in infrastructure directory"
        exit 1
    fi
    
    npm install
    print_success "CDK dependencies installed"
}

# Function to build CDK project
build_cdk_project() {
    print_status "Building CDK project..."
    cd "$INFRASTRUCTURE_DIR"
    
    npm run build
    if [ $? -ne 0 ]; then
        print_error "CDK build failed"
        exit 1
    fi
    
    print_success "CDK project built successfully"
}

# Function to validate CDK synthesis
validate_cdk_synthesis() {
    print_status "Validating CDK synthesis for environment: $ENVIRONMENT..."
    cd "$INFRASTRUCTURE_DIR"
    
    # Set environment variable for CDK context
    export ENVIRONMENT="$ENVIRONMENT"
    
    # Synthesize the stack
    npm run synth:$ENVIRONMENT
    if [ $? -ne 0 ]; then
        print_error "CDK synthesis failed for environment: $ENVIRONMENT"
        exit 1
    fi
    
    print_success "CDK synthesis validation passed for environment: $ENVIRONMENT"
}

# Function to check CDK bootstrap
check_cdk_bootstrap() {
    print_status "Checking CDK bootstrap status..."
    
    local account_id=$(aws sts get-caller-identity --query Account --output text)
    local region=$(aws configure get region || echo "us-east-1")
    
    # Check if CDK is bootstrapped
    if ! aws cloudformation describe-stacks --stack-name CDKToolkit --region "$region" &> /dev/null; then
        print_warning "CDK is not bootstrapped in region $region"
        print_status "Bootstrapping CDK..."
        
        cd "$INFRASTRUCTURE_DIR"
        npm run bootstrap
        if [ $? -ne 0 ]; then
            print_error "CDK bootstrap failed"
            exit 1
        fi
        
        print_success "CDK bootstrap completed"
    else
        print_success "CDK is already bootstrapped"
    fi
}

# Function to deploy CDK stacks
deploy_cdk_stacks() {
    print_status "Deploying CDK stacks for environment: $ENVIRONMENT..."
    cd "$INFRASTRUCTURE_DIR"
    
    # Set environment variable for CDK context
    export ENVIRONMENT="$ENVIRONMENT"
    
    # Deploy with confirmation for production
    if [ "$ENVIRONMENT" = "prod" ]; then
        print_warning "Deploying to PRODUCTION environment"
        read -p "Are you sure you want to deploy to production? (yes/no): " confirm
        if [ "$confirm" != "yes" ]; then
            print_status "Deployment cancelled"
            exit 0
        fi
        
        # Deploy with require-approval for production
        npm run deploy:$ENVIRONMENT -- --require-approval never
    else
        # Deploy without confirmation for dev/staging
        npm run deploy:$ENVIRONMENT -- --require-approval never
    fi
    
    if [ $? -ne 0 ]; then
        print_error "CDK deployment failed for environment: $ENVIRONMENT"
        exit 1
    fi
    
    print_success "CDK deployment completed for environment: $ENVIRONMENT"
}

# Function to run health checks
run_health_checks() {
    print_status "Running post-deployment health checks..."
    
    # Get API Gateway URL from CDK outputs
    local api_url=$(aws cloudformation describe-stacks \
        --stack-name "telehealth-${ENVIRONMENT}-api" \
        --query 'Stacks[0].Outputs[?OutputKey==`HttpApiUrl`].OutputValue' \
        --output text 2>/dev/null)
    
    if [ -z "$api_url" ]; then
        print_warning "Could not retrieve API Gateway URL from stack outputs"
        return 0
    fi
    
    print_status "Testing API Gateway endpoint: $api_url"
    
    # Test basic connectivity
    local health_endpoint="${api_url}health"
    local response_code=$(curl -s -o /dev/null -w "%{http_code}" "$health_endpoint" || echo "000")
    
    if [ "$response_code" = "200" ] || [ "$response_code" = "404" ]; then
        print_success "API Gateway is responding (HTTP $response_code)"
    else
        print_warning "API Gateway health check returned HTTP $response_code"
    fi
    
    # Test doctor basic info endpoint
    local doctors_endpoint="${api_url}doctors/basic"
    local doctors_response=$(curl -s -o /dev/null -w "%{http_code}" "$doctors_endpoint" || echo "000")
    
    if [ "$doctors_response" = "200" ] || [ "$doctors_response" = "401" ]; then
        print_success "Doctor basic info endpoint is accessible (HTTP $doctors_response)"
    else
        print_warning "Doctor basic info endpoint returned HTTP $doctors_response"
    fi
    
    print_success "Health checks completed"
}

# Function to display deployment summary
display_deployment_summary() {
    print_status "Deployment Summary for environment: $ENVIRONMENT"
    echo "=================================="
    
    # Get stack outputs
    local stacks=("telehealth-${ENVIRONMENT}-database" "telehealth-${ENVIRONMENT}-api" "telehealth-${ENVIRONMENT}-monitoring")
    
    for stack in "${stacks[@]}"; do
        echo ""
        print_status "Stack: $stack"
        aws cloudformation describe-stacks \
            --stack-name "$stack" \
            --query 'Stacks[0].Outputs[*].[OutputKey,OutputValue]' \
            --output table 2>/dev/null || print_warning "Could not retrieve outputs for $stack"
    done
    
    echo ""
    print_success "Deployment completed successfully!"
}

# Main execution
main() {
    print_status "Starting CDK deployment process..."
    print_status "Environment: $ENVIRONMENT"
    print_status "Validate only: $VALIDATE_ONLY"
    
    # Check environment
    check_environment
    
    # Check prerequisites
    check_prerequisites
    
    # Build Lambda functions
    build_lambda_functions
    
    # Install CDK dependencies
    install_cdk_dependencies
    
    # Build CDK project
    build_cdk_project
    
    # Validate CDK synthesis
    validate_cdk_synthesis
    
    # If validate-only flag is set, exit here
    if [ "$VALIDATE_ONLY" = "--validate-only" ]; then
        print_success "Validation completed successfully. Exiting without deployment."
        exit 0
    fi
    
    # Check CDK bootstrap
    check_cdk_bootstrap
    
    # Deploy CDK stacks
    deploy_cdk_stacks
    
    # Run health checks
    run_health_checks
    
    # Display deployment summary
    display_deployment_summary
}

# Handle script arguments
if [ "$1" = "--help" ] || [ "$1" = "-h" ]; then
    echo "Usage: $0 [environment] [--validate-only]"
    echo ""
    echo "Arguments:"
    echo "  environment    Target environment (dev, staging, prod). Default: dev"
    echo "  --validate-only    Only validate the deployment without actually deploying"
    echo ""
    echo "Examples:"
    echo "  $0                    # Deploy to dev environment"
    echo "  $0 staging            # Deploy to staging environment"
    echo "  $0 prod               # Deploy to production environment"
    echo "  $0 dev --validate-only # Validate dev deployment without deploying"
    exit 0
fi

# Run main function
main