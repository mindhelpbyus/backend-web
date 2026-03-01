#!/bin/bash

###############################################################################
# CDK Deployment Script for Telehealth Backend
# 
# This script automates the deployment of the Telehealth backend infrastructure
# to AWS using AWS CDK.
#
# Usage:
#   ./deploy.sh [options]
#
# Options:
#   --stage <stage>       Deployment stage (dev, staging, prod) [default: dev]
#   --region <region>     AWS region [default: us-east-1]
#   --profile <profile>   AWS CLI profile to use
#   --skip-bootstrap      Skip CDK bootstrap step
#   --auto-approve        Skip confirmation prompts
#   --build-lambdas       Build Lambda functions before deployment
#   --help                Show this help message
#
###############################################################################

set -e  # Exit on error

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Default values
STAGE="${STAGE:-dev}"
REGION="${CDK_DEFAULT_REGION:-us-east-1}"
AWS_PROFILE=""
SKIP_BOOTSTRAP=false
AUTO_APPROVE=false
BUILD_LAMBDAS=false

# Script directory
SCRIPT_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"

###############################################################################
# Helper Functions
###############################################################################

print_header() {
    echo -e "${BLUE}========================================${NC}"
    echo -e "${BLUE}$1${NC}"
    echo -e "${BLUE}========================================${NC}"
}

print_success() {
    echo -e "${GREEN}✓ $1${NC}"
}

print_error() {
    echo -e "${RED}✗ $1${NC}"
}

print_warning() {
    echo -e "${YELLOW}⚠ $1${NC}"
}

print_info() {
    echo -e "${BLUE}ℹ $1${NC}"
}

show_help() {
    cat << EOF
CDK Deployment Script for Telehealth Backend

Usage:
  ./deploy.sh [options]

Options:
  --stage <stage>       Deployment stage (dev, staging, prod) [default: dev]
  --region <region>     AWS region [default: us-east-1]
  --profile <profile>   AWS CLI profile to use
  --skip-bootstrap      Skip CDK bootstrap step
  --auto-approve        Skip confirmation prompts
  --build-lambdas       Build Lambda functions before deployment
  --help                Show this help message

Examples:
  # Deploy to dev environment
  ./deploy.sh

  # Deploy to production with specific profile
  ./deploy.sh --stage prod --profile production

  # Deploy with auto-approval (CI/CD)
  ./deploy.sh --auto-approve

  # Build Lambda functions and deploy
  ./deploy.sh --build-lambdas

EOF
}

###############################################################################
# Parse Command Line Arguments
###############################################################################

while [[ $# -gt 0 ]]; do
    case $1 in
        --stage)
            STAGE="$2"
            shift 2
            ;;
        --region)
            REGION="$2"
            shift 2
            ;;
        --profile)
            AWS_PROFILE="$2"
            shift 2
            ;;
        --skip-bootstrap)
            SKIP_BOOTSTRAP=true
            shift
            ;;
        --auto-approve)
            AUTO_APPROVE=true
            shift
            ;;
        --build-lambdas)
            BUILD_LAMBDAS=true
            shift
            ;;
        --help)
            show_help
            exit 0
            ;;
        *)
            print_error "Unknown option: $1"
            show_help
            exit 1
            ;;
    esac
done

###############################################################################
# Validation
###############################################################################

validate_stage() {
    if [[ ! "$STAGE" =~ ^(dev|staging|prod)$ ]]; then
        print_error "Invalid stage: $STAGE. Must be dev, staging, or prod"
        exit 1
    fi
}

check_prerequisites() {
    print_header "Checking Prerequisites"
    
    # Check AWS CLI
    if ! command -v aws &> /dev/null; then
        print_error "AWS CLI is not installed"
        print_info "Install from: https://aws.amazon.com/cli/"
        exit 1
    fi
    print_success "AWS CLI installed: $(aws --version)"
    
    # Check CDK CLI
    if ! command -v cdk &> /dev/null; then
        print_error "AWS CDK CLI is not installed"
        print_info "Install with: npm install -g aws-cdk"
        exit 1
    fi
    print_success "CDK CLI installed: $(cdk --version)"
    
    # Check Python
    if ! command -v python3 &> /dev/null; then
        print_error "Python 3 is not installed"
        exit 1
    fi
    print_success "Python installed: $(python3 --version)"
    
    # Check Node.js (for Lambda builds)
    if [ "$BUILD_LAMBDAS" = true ]; then
        if ! command -v node &> /dev/null; then
            print_error "Node.js is not installed (required for Lambda builds)"
            exit 1
        fi
        print_success "Node.js installed: $(node --version)"
    fi
    
    echo ""
}

check_aws_credentials() {
    print_header "Checking AWS Credentials"
    
    local aws_cmd="aws"
    if [ -n "$AWS_PROFILE" ]; then
        aws_cmd="aws --profile $AWS_PROFILE"
    fi
    
    if ! $aws_cmd sts get-caller-identity &> /dev/null; then
        print_error "AWS credentials not configured or invalid"
        print_info "Run: aws configure"
        exit 1
    fi
    
    local account_id=$($aws_cmd sts get-caller-identity --query Account --output text)
    local user_arn=$($aws_cmd sts get-caller-identity --query Arn --output text)
    
    print_success "AWS Account: $account_id"
    print_success "AWS User: $user_arn"
    print_success "AWS Region: $REGION"
    
    export CDK_DEFAULT_ACCOUNT="$account_id"
    export CDK_DEFAULT_REGION="$REGION"
    
    echo ""
}

###############################################################################
# Setup Functions
###############################################################################

setup_python_env() {
    print_header "Setting Up Python Environment"
    
    cd "$SCRIPT_DIR"
    
    # Create virtual environment if it doesn't exist
    if [ ! -d "venv" ]; then
        print_info "Creating Python virtual environment..."
        python3 -m venv venv
        print_success "Virtual environment created"
    else
        print_info "Virtual environment already exists"
    fi
    
    # Activate virtual environment
    print_info "Activating virtual environment..."
    source venv/bin/activate
    
    # Install/upgrade dependencies
    print_info "Installing Python dependencies..."
    pip install --quiet --upgrade pip
    pip install --quiet -r requirements.txt
    print_success "Python dependencies installed"
    
    echo ""
}

build_lambda_functions() {
    print_header "Building Lambda Functions"
    
    cd "$PROJECT_ROOT/src/lambdas"
    
    local lambda_dirs=(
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
    
    for dir in "${lambda_dirs[@]}"; do
        if [ -d "$dir" ]; then
            print_info "Building $dir..."
            cd "$dir"
            
            if [ -f "package.json" ]; then
                # Install dependencies
                npm install --silent
                
                # Build if build script exists
                if grep -q '"build"' package.json; then
                    npm run build --silent
                    print_success "$dir built successfully"
                else
                    print_warning "$dir has no build script"
                fi
            else
                print_warning "$dir has no package.json"
            fi
            
            cd ..
        else
            print_warning "$dir directory not found"
        fi
    done
    
    cd "$SCRIPT_DIR"
    echo ""
}

bootstrap_cdk() {
    print_header "Bootstrapping CDK"
    
    if [ "$SKIP_BOOTSTRAP" = true ]; then
        print_info "Skipping CDK bootstrap (--skip-bootstrap flag)"
        echo ""
        return
    fi
    
    print_info "Bootstrapping CDK in region $REGION..."
    
    local cdk_cmd="cdk bootstrap"
    if [ -n "$AWS_PROFILE" ]; then
        cdk_cmd="$cdk_cmd --profile $AWS_PROFILE"
    fi
    
    if $cdk_cmd aws://$CDK_DEFAULT_ACCOUNT/$REGION; then
        print_success "CDK bootstrap completed"
    else
        print_warning "CDK bootstrap failed or already bootstrapped"
    fi
    
    echo ""
}

###############################################################################
# Deployment Functions
###############################################################################

synthesize_stack() {
    print_header "Synthesizing CloudFormation Template"
    
    cd "$SCRIPT_DIR"
    
    print_info "Running CDK synth..."
    
    local cdk_cmd="cdk synth"
    if [ -n "$AWS_PROFILE" ]; then
        cdk_cmd="$cdk_cmd --profile $AWS_PROFILE"
    fi
    
    if STAGE=$STAGE $cdk_cmd > /dev/null; then
        print_success "CloudFormation template synthesized"
        print_info "Template location: $SCRIPT_DIR/cdk.out/"
    else
        print_error "CDK synthesis failed"
        exit 1
    fi
    
    echo ""
}

show_diff() {
    print_header "Showing Stack Differences"
    
    cd "$SCRIPT_DIR"
    
    print_info "Comparing local changes with deployed stack..."
    
    local cdk_cmd="cdk diff"
    if [ -n "$AWS_PROFILE" ]; then
        cdk_cmd="$cdk_cmd --profile $AWS_PROFILE"
    fi
    
    STAGE=$STAGE $cdk_cmd || true
    
    echo ""
}

deploy_stack() {
    print_header "Deploying Stack to AWS"
    
    cd "$SCRIPT_DIR"
    
    print_info "Deploying to stage: $STAGE"
    print_info "Region: $REGION"
    print_info "Stack name: TelehealthBackend-$STAGE"
    
    # Confirmation prompt
    if [ "$AUTO_APPROVE" = false ]; then
        echo ""
        read -p "Do you want to proceed with deployment? (yes/no): " confirm
        if [[ ! "$confirm" =~ ^[Yy][Ee][Ss]$ ]]; then
            print_warning "Deployment cancelled"
            exit 0
        fi
    fi
    
    echo ""
    print_info "Starting deployment..."
    
    local cdk_cmd="cdk deploy"
    if [ -n "$AWS_PROFILE" ]; then
        cdk_cmd="$cdk_cmd --profile $AWS_PROFILE"
    fi
    if [ "$AUTO_APPROVE" = true ]; then
        cdk_cmd="$cdk_cmd --require-approval never"
    fi
    
    # Add outputs file
    cdk_cmd="$cdk_cmd --outputs-file outputs.json"
    
    if STAGE=$STAGE $cdk_cmd; then
        print_success "Deployment completed successfully!"
    else
        print_error "Deployment failed"
        exit 1
    fi
    
    echo ""
}

show_outputs() {
    print_header "Stack Outputs"
    
    if [ -f "$SCRIPT_DIR/outputs.json" ]; then
        print_info "Stack outputs saved to: $SCRIPT_DIR/outputs.json"
        echo ""
        cat "$SCRIPT_DIR/outputs.json" | python3 -m json.tool
    else
        print_warning "No outputs file found"
    fi
    
    echo ""
}

show_next_steps() {
    print_header "Next Steps"
    
    cat << EOF
${GREEN}Deployment completed successfully!${NC}

Next steps:

1. Verify deployment:
   ${BLUE}aws cloudformation describe-stacks --stack-name TelehealthBackend-$STAGE${NC}

2. Get API endpoint:
   ${BLUE}Check outputs.json for ApiUrl${NC}

3. Initialize database:
   ${BLUE}cd $PROJECT_ROOT${NC}
   ${BLUE}DATABASE_URL="<from outputs>" npx prisma migrate deploy${NC}

4. Test API:
   ${BLUE}curl <API_URL>/health${NC}

5. Monitor logs:
   ${BLUE}aws logs tail /aws/lambda/clients --follow${NC}

6. View CloudWatch dashboard:
   ${BLUE}https://console.aws.amazon.com/cloudwatch/${NC}

For more information, see: $SCRIPT_DIR/DEPLOYMENT_GUIDE.md

EOF
}

###############################################################################
# Main Execution
###############################################################################

main() {
    print_header "Telehealth Backend CDK Deployment"
    echo ""
    print_info "Stage: $STAGE"
    print_info "Region: $REGION"
    if [ -n "$AWS_PROFILE" ]; then
        print_info "AWS Profile: $AWS_PROFILE"
    fi
    echo ""
    
    # Validate inputs
    validate_stage
    
    # Run checks
    check_prerequisites
    check_aws_credentials
    
    # Setup environment
    setup_python_env
    
    # Build Lambda functions if requested
    if [ "$BUILD_LAMBDAS" = true ]; then
        build_lambda_functions
    fi
    
    # Bootstrap CDK
    bootstrap_cdk
    
    # Synthesize template
    synthesize_stack
    
    # Show differences
    show_diff
    
    # Deploy stack
    deploy_stack
    
    # Show outputs
    show_outputs
    
    # Show next steps
    show_next_steps
    
    print_success "All done! 🚀"
}

# Run main function
main
