# Local Development Setup Guide

This comprehensive guide will help you set up the local development environment for the telehealth API project. The local development stack mirrors the AWS environment and provides hot-swapping, automated testing, and comprehensive API validation.

## Table of Contents

1. [Prerequisites](#prerequisites)
2. [Quick Start](#quick-start)
3. [Detailed Setup](#detailed-setup)
4. [Configuration](#configuration)
5. [Development Workflow](#development-workflow)
6. [Available Scripts](#available-scripts)
7. [Services Overview](#services-overview)
8. [Troubleshooting](#troubleshooting)
9. [Advanced Configuration](#advanced-configuration)

## Prerequisites

Before setting up the local development environment, ensure you have the following installed:

### Required Software

1. **Node.js 18+**
   ```bash
   # Check version
   node --version
   
   # Install via nvm (recommended)
   curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.0/install.sh | bash
   nvm install 18
   nvm use 18
   ```

2. **Docker and Docker Compose**
   ```bash
   # Check Docker installation
   docker --version
   docker-compose --version
   
   # Install Docker Desktop (macOS/Windows)
   # Visit: https://www.docker.com/products/docker-desktop
   
   # Install Docker (Linux)
   curl -fsSL https://get.docker.com -o get-docker.sh
   sh get-docker.sh
   ```

3. **AWS SAM CLI** (for Lambda local execution)
   ```bash
   # Install SAM CLI
   pip install aws-sam-cli
   
   # Verify installation
   sam --version
   ```

4. **Git**
   ```bash
   # Check version
   git --version
   ```

### Optional Tools

- **AWS CLI** (for AWS environment testing)
- **DynamoDB Admin** (web UI for DynamoDB Local)
- **Postman** or **Insomnia** (API testing)

## Quick Start

For experienced developers who want to get started immediately:

```bash
# 1. Clone and setup
git clone <repository-url>
cd telehealth-backend
npm install

# 2. Start local development stack
npm run dev:start

# 3. Access services
# - API Explorer: http://localhost:8080
# - API Proxy: http://localhost:3001
# - DynamoDB Local: http://localhost:8000
# - DynamoDB Admin: http://localhost:8001

# 4. Validate setup
npm run dev:validate

# 5. Stop when done
npm run dev:stop
```

## Detailed Setup

### Step 1: Clone and Install Dependencies

```bash
# Clone the repository
git clone <repository-url>
cd telehealth-backend

# Install Node.js dependencies
npm install

# Install Python dependencies (for CDK)
pip install -r requirements.txt
```

### Step 2: Environment Configuration

The system uses environment-specific configuration files located in `src/local-dev/config/`:

```bash
# Copy example configurations (if needed)
cp src/local-dev/config/local.env.example src/local-dev/config/local.env
cp src/local-dev/config/test.env.example src/local-dev/config/test.env
```

### Step 3: Docker Setup

Ensure Docker is running and has sufficient resources:

```bash
# Check Docker status
docker info

# Pull required images
docker pull amazon/dynamodb-local
docker pull nginx:alpine
```

### Step 4: Build Lambda Functions

```bash
# Build all Lambda functions
npm run build

# This will:
# - Compile TypeScript to JavaScript
# - Bundle dependencies
# - Create deployment packages
# - Validate function configurations
```

### Step 5: Start Local Development Stack

```bash
# Start all services
npm run dev:start

# This will start:
# - DynamoDB Local (port 8000)
# - DynamoDB Admin UI (port 8001)
# - API Proxy Server (port 3001)
# - API Explorer (port 8080)
# - SAM Local (port 3000)
# - Log aggregation service
```

### Step 6: Validate Setup

```bash
# Run comprehensive validation
npm run dev:validate

# Check individual services
npm run dev:status

# View logs
npm run dev:logs
```

## Configuration

### Environment Files

The system uses multiple configuration files for different environments:

#### `src/local-dev/config/local.env`
Local development configuration with debug logging and hot-swap enabled.

```env
# Server Ports
PROXY_PORT=3001
SAM_PORT=3000
API_EXPLORER_PORT=8080
DYNAMODB_PORT=8000

# Development Features
WATCH_MODE=true
HOT_SWAP_ENABLED=true
LOG_LEVEL=debug

# Database
DYNAMODB_ENDPOINT=http://localhost:8000
```

#### `src/local-dev/config/aws.env`
AWS environment configuration for production deployment.

```env
NODE_ENV=aws
LOG_LEVEL=info
WATCH_MODE=false
HOT_SWAP_ENABLED=false
```

#### `src/local-dev/config/test.env`
Testing environment configuration with isolated ports.

```env
NODE_ENV=test
LOG_LEVEL=warn
PROXY_PORT=3101
DYNAMODB_PORT=8100
```

#### `src/local-dev/config/shared.env`
Common configuration shared across all environments.

```env
APP_NAME=telehealth-api
LAMBDA_RUNTIME=nodejs18.x
API_CORS_ORIGINS=*
```

### Configuration Validation

The system automatically validates configuration on startup:

```bash
# Manual configuration validation
npm run dev:validate

# Check specific environment
NODE_ENV=local npm run dev:validate
NODE_ENV=test npm run dev:validate
```

### Environment Variables Override

You can override any configuration using environment variables:

```bash
# Override proxy port
PROXY_PORT=4001 npm run dev:start

# Override log level
LOG_LEVEL=error npm run dev:start

# Override multiple variables
PROXY_PORT=4001 LOG_LEVEL=debug WATCH_MODE=false npm run dev:start
```

## Development Workflow

### Standard Development Flow

1. **Start Development Environment**
   ```bash
   npm run dev:start
   ```

2. **Make Code Changes**
   - Edit Lambda function code in `src/lambdas/`
   - Hot-swap will automatically detect changes
   - Functions will be rebuilt and redeployed

3. **Test APIs**
   - Open API Explorer: http://localhost:8080
   - Test endpoints interactively
   - View request/response details

4. **Monitor and Debug**
   ```bash
   # View real-time logs
   npm run dev:logs
   
   # Check service status
   npm run dev:status
   ```

5. **Validate Changes**
   ```bash
   # Run API validation tests
   npm run dev:validate
   
   # Run unit tests
   npm test
   ```

### Hot-Swap Development

Hot-swap enables rapid development by automatically rebuilding and deploying changed Lambda functions:

```bash
# Hot-swap is enabled by default in local environment
# Edit any file in src/lambdas/*/src/
# Watch the console for rebuild notifications

# Disable hot-swap temporarily
HOT_SWAP_ENABLED=false npm run dev:start

# Check hot-swap status
curl http://localhost:3001/health
```

### Test Data Management

```bash
# Seed test data
npm run seed

# Reset database
npm run dev:reset-data

# Load specific test scenario
npm run dev:load-scenario comprehensive
```

## Available Scripts

### Development Scripts

| Script | Description |
|--------|-------------|
| `npm run dev:start` | Start complete local development stack |
| `npm run dev:stop` | Stop all local services |
| `npm run dev:restart` | Restart all services |
| `npm run dev:logs` | View aggregated logs from all services |
| `npm run dev:status` | Check status of all services |
| `npm run dev:validate` | Run comprehensive validation tests |

### Build Scripts

| Script | Description |
|--------|-------------|
| `npm run build` | Build all Lambda functions |
| `npm run build:watch` | Build with file watching enabled |
| `npm run build:clean` | Clean build artifacts |

### Testing Scripts

| Script | Description |
|--------|-------------|
| `npm test` | Run unit tests |
| `npm run test:local` | Run tests against local DynamoDB |
| `npm run test:integration` | Run integration tests |
| `npm run test:e2e` | Run end-to-end tests |

### Data Management Scripts

| Script | Description |
|--------|-------------|
| `npm run seed` | Seed test data |
| `npm run dev:reset-data` | Reset all data |
| `npm run dev:load-scenario <name>` | Load specific test scenario |

## Services Overview

### DynamoDB Local (Port 8000)

Local DynamoDB instance with all normalized doctor tables:

- **Tables Created:**
  - `doctors-local`
  - `patients-local`
  - `appointments-local`
  - `doctor-basic-info-local`
  - `doctor-profile-local`
  - `consultation-services-local`
  - `doctor-availability-local`

- **Admin UI:** http://localhost:8001
- **Data Persistence:** `./docker/dynamodb/`

### API Proxy Server (Port 3001)

Express.js server that routes API requests to Lambda functions:

- **Health Check:** http://localhost:3001/health
- **CORS Enabled:** All origins allowed in development
- **Request Logging:** All requests logged with correlation IDs
- **Hot-Swap Support:** Automatic function reloading

### API Explorer (Port 8080)

Web interface for interactive API testing:

- **URL:** http://localhost:8080
- **Features:**
  - All normalized doctor API endpoints
  - Request/response inspection
  - Example payloads
  - Environment switching (local/AWS)
  - Real-time status monitoring

### SAM Local (Port 3000)

AWS SAM Local runtime for Lambda functions:

- **Lambda Execution:** Identical to AWS Lambda
- **Environment Variables:** Injected from config files
- **Debugging Support:** Debug ports available
- **Function Isolation:** Each function runs in separate container

### Log Aggregation Service

Centralized logging with Fluent Bit:

- **Log Sources:** All services and Lambda functions
- **Log Format:** Structured JSON with correlation IDs
- **Log Levels:** debug, info, warn, error
- **Real-time Streaming:** Available via `npm run dev:logs`

## Troubleshooting

### Common Issues

#### Port Conflicts

**Problem:** Port already in use errors

**Solution:**
```bash
# Check what's using the port
lsof -i :3001
lsof -i :8000

# Kill process using port
kill -9 <PID>

# Or change port in configuration
echo "PROXY_PORT=4001" >> src/local-dev/config/local.env
```

#### Docker Issues

**Problem:** Docker containers not starting

**Solution:**
```bash
# Check Docker status
docker ps
docker-compose ps

# View container logs
docker-compose logs dynamodb-local
docker-compose logs api-proxy

# Restart Docker services
npm run dev:restart

# Clean Docker resources
docker system prune -f
```

#### Build Failures

**Problem:** Lambda functions fail to build

**Solution:**
```bash
# Check build logs
npm run build 2>&1 | tee build.log

# Clean and rebuild
rm -rf src/lambdas/*/dist
rm -rf src/lambdas/*/node_modules
npm run build

# Check TypeScript errors
npx tsc --noEmit
```

#### Configuration Issues

**Problem:** Invalid configuration errors

**Solution:**
```bash
# Validate configuration
npm run dev:validate

# Check environment variables
env | grep -E "(PROXY_PORT|DYNAMODB_PORT|LOG_LEVEL)"

# Reset to defaults
git checkout src/local-dev/config/local.env
```

#### Hot-Swap Not Working

**Problem:** Code changes not reflected

**Solution:**
```bash
# Check hot-swap status
curl http://localhost:3001/health

# Restart with hot-swap enabled
HOT_SWAP_ENABLED=true npm run dev:restart

# Manual rebuild
npm run build
```

#### Database Connection Issues

**Problem:** Cannot connect to DynamoDB Local

**Solution:**
```bash
# Check DynamoDB Local status
curl http://localhost:8000

# Restart DynamoDB Local
docker-compose restart dynamodb-local

# Check table creation
aws dynamodb list-tables --endpoint-url http://localhost:8000
```

### Debug Mode

Enable debug mode for detailed troubleshooting:

```bash
# Start with debug logging
LOG_LEVEL=debug npm run dev:start

# Enable debug for specific service
DEBUG=proxy-server npm run start:proxy

# View debug logs
npm run dev:logs | grep DEBUG
```

### Health Checks

Verify all services are healthy:

```bash
# Check all services
npm run dev:status

# Individual health checks
curl http://localhost:3001/health    # API Proxy
curl http://localhost:8000           # DynamoDB Local
curl http://localhost:8080           # API Explorer
```

### Performance Issues

If experiencing slow performance:

```bash
# Check resource usage
docker stats

# Increase Docker resources in Docker Desktop
# Recommended: 4GB RAM, 2 CPUs

# Disable hot-swap temporarily
HOT_SWAP_ENABLED=false npm run dev:start

# Use parallel builds
PARALLEL_BUILDS=true npm run build
```

## Advanced Configuration

### Custom Environment

Create custom environment configuration:

```bash
# Create custom config
cp src/local-dev/config/local.env src/local-dev/config/custom.env

# Edit custom.env with your settings
# Start with custom environment
NODE_ENV=custom npm run dev:start
```

### Development with AWS Services

Mix local and AWS services:

```bash
# Use AWS DynamoDB with local Lambda
DYNAMODB_ENDPOINT=https://dynamodb.us-east-1.amazonaws.com npm run dev:start

# Use local DynamoDB with AWS Lambda
# (Configure AWS credentials first)
AWS_PROFILE=development npm run dev:start
```

### Performance Tuning

Optimize for your development machine:

```bash
# Increase build timeout
BUILD_TIMEOUT=120 npm run dev:start

# Enable parallel builds
PARALLEL_BUILDS=true npm run build

# Adjust Lambda memory
LAMBDA_MEMORY_SIZE=1024 npm run dev:start
```

### Custom Test Data

Create custom test data scenarios:

```javascript
// src/local-dev/test-data/custom-scenario.js
module.exports = {
  name: 'custom',
  description: 'Custom test scenario',
  doctors: [
    // Your custom doctor data
  ],
  patients: [
    // Your custom patient data
  ]
};
```

```bash
# Load custom scenario
npm run dev:load-scenario custom
```

### Integration with IDEs

#### VS Code Configuration

Create `.vscode/launch.json`:

```json
{
  "version": "0.2.0",
  "configurations": [
    {
      "name": "Debug Lambda Function",
      "type": "node",
      "request": "attach",
      "port": 5858,
      "address": "localhost",
      "localRoot": "${workspaceRoot}",
      "remoteRoot": "/var/task"
    }
  ]
}
```

#### IntelliJ/WebStorm Configuration

1. Create Node.js run configuration
2. Set working directory to project root
3. Set environment variables from `local.env`
4. Enable debugging on port 5858

### Monitoring and Metrics

Enable advanced monitoring:

```bash
# Start with metrics collection
ENABLE_METRICS=true npm run dev:start

# View metrics dashboard
open http://localhost:3001/metrics

# Export metrics to file
curl http://localhost:3001/metrics > metrics.json
```

This completes the comprehensive local development setup guide. The system is designed to be developer-friendly with automatic configuration validation, comprehensive error messages, and extensive troubleshooting support.