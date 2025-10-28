#!/bin/bash

# Local Development Environment Validation Script
set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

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

# Validation functions
validate_prerequisites() {
    log_info "Validating prerequisites..."
    
    local errors=0
    
    # Check Docker
    if command -v docker &> /dev/null; then
        log_success "Docker is installed: $(docker --version)"
    else
        log_error "Docker is not installed"
        ((errors++))
    fi
    
    # Check Docker Compose
    if command -v docker-compose &> /dev/null; then
        log_success "Docker Compose is installed: $(docker-compose --version)"
    else
        log_error "Docker Compose is not installed"
        ((errors++))
    fi
    
    # Check Node.js
    if command -v node &> /dev/null; then
        log_success "Node.js is installed: $(node --version)"
    else
        log_error "Node.js is not installed"
        ((errors++))
    fi
    
    # Check npm
    if command -v npm &> /dev/null; then
        log_success "npm is installed: $(npm --version)"
    else
        log_error "npm is not installed"
        ((errors++))
    fi
    
    return $errors
}

validate_configuration() {
    log_info "Validating configuration files..."
    
    local errors=0
    
    # Check config files exist
    local config_files=(
        "src/local-dev/config/local.env"
        "src/local-dev/config/aws.env"
        "src/local-dev/config/test.env"
        "src/local-dev/config/shared.env"
    )
    
    for file in "${config_files[@]}"; do
        if [[ -f "$file" ]]; then
            log_success "Configuration file exists: $file"
        else
            log_error "Configuration file missing: $file"
            ((errors++))
        fi
    done
    
    # Test configuration loading
    if npx ts-node -e "
        import { ConfigManager } from './src/local-dev/config-manager';
        const config = new ConfigManager('local');
        config.loadConfig();
        console.log('Configuration loaded successfully');
    " > /dev/null 2>&1; then
        log_success "Configuration validation passed"
    else
        log_error "Configuration validation failed"
        ((errors++))
    fi
    
    return $errors
}

validate_docker_compose() {
    log_info "Validating Docker Compose configuration..."
    
    local errors=0
    
    # Check Docker Compose file exists
    if [[ -f "docker-compose.local.yml" ]]; then
        log_success "Docker Compose file exists"
    else
        log_error "Docker Compose file missing: docker-compose.local.yml"
        ((errors++))
    fi
    
    # Validate Docker Compose syntax
    if docker-compose -f docker-compose.local.yml config > /dev/null 2>&1; then
        log_success "Docker Compose configuration is valid"
    else
        log_error "Docker Compose configuration is invalid"
        ((errors++))
    fi
    
    return $errors
}

validate_scripts() {
    log_info "Validating scripts and permissions..."
    
    local errors=0
    
    # Check startup script exists and is executable
    if [[ -f "src/local-dev/start-local-dev.sh" ]]; then
        if [[ -x "src/local-dev/start-local-dev.sh" ]]; then
            log_success "Startup script is executable"
        else
            log_warning "Startup script exists but is not executable"
            chmod +x src/local-dev/start-local-dev.sh
            log_success "Made startup script executable"
        fi
    else
        log_error "Startup script missing: src/local-dev/start-local-dev.sh"
        ((errors++))
    fi
    
    # Check package.json scripts
    if npm run | grep -q "dev:start"; then
        log_success "npm scripts are configured"
    else
        log_error "npm scripts are not properly configured"
        ((errors++))
    fi
    
    return $errors
}

validate_directories() {
    log_info "Validating directory structure..."
    
    local errors=0
    
    # Check required directories
    local directories=(
        "src/local-dev"
        "src/local-dev/config"
        "docker/dynamodb"
        "logs"
    )
    
    for dir in "${directories[@]}"; do
        if [[ -d "$dir" ]]; then
            log_success "Directory exists: $dir"
        else
            log_warning "Directory missing: $dir (will be created automatically)"
            mkdir -p "$dir"
            log_success "Created directory: $dir"
        fi
    done
    
    return $errors
}

# Main validation
main() {
    log_info "Starting local development environment validation..."
    echo ""
    
    local total_errors=0
    
    validate_prerequisites
    total_errors=$((total_errors + $?))
    echo ""
    
    validate_configuration
    total_errors=$((total_errors + $?))
    echo ""
    
    validate_docker_compose
    total_errors=$((total_errors + $?))
    echo ""
    
    validate_scripts
    total_errors=$((total_errors + $?))
    echo ""
    
    validate_directories
    total_errors=$((total_errors + $?))
    echo ""
    
    if [[ $total_errors -eq 0 ]]; then
        log_success "All validations passed! Local development environment is ready."
        echo ""
        echo "Next steps:"
        echo "  1. Start the environment: npm run dev:start"
        echo "  2. Access API Explorer: http://localhost:8080"
        echo "  3. Check service status: npm run dev:status"
        echo ""
    else
        log_error "Validation failed with $total_errors error(s). Please fix the issues above."
        exit 1
    fi
}

main "$@"