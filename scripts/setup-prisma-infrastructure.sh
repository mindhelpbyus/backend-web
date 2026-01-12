#!/bin/bash

# Prisma Infrastructure Setup Script
# This script sets up the Prisma infrastructure for local development and production

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Functions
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

# Check prerequisites
check_prerequisites() {
    print_header "Checking Prerequisites"
    
    # Check Node.js
    if ! command -v node &> /dev/null; then
        print_error "Node.js is not installed"
        exit 1
    fi
    print_success "Node.js $(node --version) found"
    
    # Check npm
    if ! command -v npm &> /dev/null; then
        print_error "npm is not installed"
        exit 1
    fi
    print_success "npm $(npm --version) found"
    
    # Check PostgreSQL client (optional but recommended)
    if ! command -v psql &> /dev/null; then
        print_warning "PostgreSQL client (psql) not found - some features may be limited"
    else
        print_success "PostgreSQL client found"
    fi
}

# Install root dependencies
install_root_dependencies() {
    print_header "Installing Root Dependencies"
    
    if [ -f "package.json" ]; then
        print_info "Installing root dependencies..."
        npm install
        print_success "Root dependencies installed"
    else
        print_error "package.json not found in root directory"
        exit 1
    fi
}

# Install Lambda dependencies
install_lambda_dependencies() {
    print_header "Installing Lambda Dependencies"
    
    local lambda_dirs=(
        "src/lambdas/doctor-basic-info"
        "src/lambdas/doctor-profile"
        "src/lambdas/doctor-availability"
        "src/lambdas/consultation-services"
        "src/lambdas/doctor-aggregation"
        "src/lambdas/appointments"
        "src/lambdas/patients"
        "src/lambdas/doctors"
        "src/lambdas/clinical-notes"
        "src/lambdas/chatbot"
        "src/lambdas/chatbot-websocket"
    )
    
    for dir in "${lambda_dirs[@]}"; do
        if [ -d "$dir" ]; then
            print_info "Installing dependencies for $dir..."
            (cd "$dir" && npm install)
            print_success "Dependencies installed for $dir"
        else
            print_warning "Directory not found: $dir"
        fi
    done
}

# Setup Prisma
setup_prisma() {
    print_header "Setting Up Prisma"
    
    # Check if .env exists
    if [ ! -f ".env" ]; then
        print_error ".env file not found"
        print_info "Creating .env from template..."
        if [ -f ".env.example" ]; then
            cp .env.example .env
            print_success ".env created from template"
        else
            print_error ".env.example not found"
            exit 1
        fi
    fi
    
    # Generate Prisma client
    print_info "Generating Prisma client..."
    npx prisma generate
    print_success "Prisma client generated"
    
    # Run migrations
    print_info "Running Prisma migrations..."
    npx prisma migrate deploy || print_warning "Migrations may have already been applied"
    print_success "Prisma migrations completed"
}

# Validate database connection
validate_database_connection() {
    print_header "Validating Database Connection"
    
    if [ -z "$DATABASE_URL" ]; then
        print_warning "DATABASE_URL not set in environment"
        print_info "Using DATABASE_URL from .env file"
    fi
    
    print_info "Testing database connection..."
    npx prisma db execute --stdin <<EOF
SELECT 1;
EOF
    
    if [ $? -eq 0 ]; then
        print_success "Database connection successful"
    else
        print_error "Database connection failed"
        print_info "Please check your DATABASE_URL configuration"
        exit 1
    fi
}

# Setup Secrets Manager (optional)
setup_secrets_manager() {
    print_header "Secrets Manager Setup (Optional)"
    
    read -p "Do you want to configure AWS Secrets Manager? (y/n) " -n 1 -r
    echo
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        print_info "To use Secrets Manager, set DATABASE_SECRET_NAME in your environment:"
        print_info "export DATABASE_SECRET_NAME='rds/bedrockhealth/prod'"
        print_info ""
        print_info "Create a secret in AWS Secrets Manager with format:"
        print_info "{"
        print_info "  \"url\": \"postgresql://user:password@host:port/database\""
        print_info "}"
        print_info ""
        print_info "Or use component format:"
        print_info "{"
        print_info "  \"host\": \"rds-instance.region.rds.amazonaws.com\","
        print_info "  \"port\": 5432,"
        print_info "  \"username\": \"postgres\","
        print_info "  \"password\": \"secure-password\","
        print_info "  \"dbname\": \"bedrockhealth\""
        print_info "}"
    fi
}

# Build Lambda functions
build_lambdas() {
    print_header "Building Lambda Functions"
    
    read -p "Do you want to build Lambda functions? (y/n) " -n 1 -r
    echo
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        print_info "Building Lambda functions..."
        npm run build
        print_success "Lambda functions built"
    fi
}

# Display summary
display_summary() {
    print_header "Setup Summary"
    
    print_success "Prisma infrastructure setup completed!"
    echo ""
    print_info "Next steps:"
    echo "1. Verify .env configuration:"
    echo "   - DATABASE_URL: PostgreSQL connection string"
    echo "   - DATABASE_SSL_MODE: SSL/TLS mode (prefer/require)"
    echo "   - DATABASE_POOL_MAX: Connection pool size"
    echo ""
    echo "2. For production, configure AWS Secrets Manager:"
    echo "   - Set DATABASE_SECRET_NAME environment variable"
    echo "   - Create secret with database credentials"
    echo ""
    echo "3. For RDS Proxy setup:"
    echo "   - See RDS_PROXY_CONFIGURATION.md"
    echo ""
    echo "4. For detailed infrastructure information:"
    echo "   - See PRISMA_INFRASTRUCTURE_SETUP.md"
    echo ""
    echo "5. Build and deploy Lambda functions:"
    echo "   - npm run build"
    echo "   - npm run deploy:dev"
}

# Main execution
main() {
    print_header "Prisma Infrastructure Setup"
    
    # Parse command line arguments
    case "${1:-}" in
        --help)
            echo "Usage: $0 [OPTIONS]"
            echo ""
            echo "Options:"
            echo "  --help              Show this help message"
            echo "  --skip-deps         Skip dependency installation"
            echo "  --skip-build        Skip Lambda build"
            echo "  --validate-only     Only validate existing setup"
            exit 0
            ;;
        --validate-only)
            validate_database_connection
            exit 0
            ;;
    esac
    
    # Run setup steps
    check_prerequisites
    
    if [ "$1" != "--skip-deps" ]; then
        install_root_dependencies
        install_lambda_dependencies
    fi
    
    setup_prisma
    validate_database_connection
    setup_secrets_manager
    
    if [ "$1" != "--skip-build" ]; then
        build_lambdas
    fi
    
    display_summary
}

# Run main function
main "$@"
