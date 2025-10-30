# Local Development Setup

This comprehensive guide will help you set up the local development environment for the telehealth API project. The local development stack mirrors the AWS environment and provides hot-swapping, automated testing, and comprehensive API validation.

## Table of Contents

1. [Prerequisites](#prerequisites)
2. [Quick Setup](#quick-setup)
3. [Detailed Setup](#detailed-setup)
4. [Configuration](#configuration)
5. [Services Overview](#services-overview)
6. [Validation](#validation)
7. [Troubleshooting](#troubleshooting)

## Prerequisites

Before setting up the local development environment, ensure you have:

- **Node.js 18+** - [Installation Guide](../getting-started/prerequisites.md#nodejs)
- **Docker & Docker Compose** - [Installation Guide](../getting-started/prerequisites.md#docker)
- **AWS SAM CLI** - [Installation Guide](../getting-started/prerequisites.md#aws-sam-cli)
- **Git** - [Installation Guide](../getting-started/prerequisites.md#git)

## Quick Setup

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
# Configuration files are already set up with defaults
# You can customize them if needed:
# - src/local-dev/config/local.env (local development)
# - src/local-dev/config/test.env (testing)
# - src/local-dev/config/aws.env (AWS deployment)
```

### Step 3: Docker Setup

Ensure Docker is running and has sufficient resources:

```bash
# Check Docker status
docker info

# Pull required images (optional - will be pulled automatically)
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

## Services Overview

### DynamoDB Local (Port 8000)

Local DynamoDB instance with all normalized doctor tables:

**Tables Created:**
- `doctors-local`
- `patients-local`
- `appointments-local`
- `doctor-basic-info-local`
- `doctor-profile-local`
- `consultation-services-local`
- `doctor-availability-local`

**Access:**
- **Database Endpoint**: http://localhost:8000
- **Admin UI**: http://localhost:8001
- **Data Persistence**: `./docker/dynamodb/`

### API Proxy Server (Port 3001)

Express.js server that routes API requests to Lambda functions:

**Features:**
- **Health Check**: http://localhost:3001/health
- **CORS Enabled**: All origins allowed in development
- **Request Logging**: All requests logged with correlation IDs
- **Hot-Swap Support**: Automatic function reloading

**Endpoints:**
- All API endpoints are proxied through this server
- Adds CORS headers and request logging
- Handles authentication token validation

### API Explorer (Port 8080)

Web interface for interactive API testing:

**Features:**
- **URL**: http://localhost:8080
- **Interactive Testing**: All normalized doctor API endpoints
- **Request/Response Inspection**: Real-time debugging
- **Example Payloads**: Pre-filled request examples
- **Environment Switching**: Toggle between local/AWS
- **Authentication**: Built-in token management

### SAM Local (Port 3000)

AWS SAM Local runtime for Lambda functions:

**Features:**
- **Lambda Execution**: Identical to AWS Lambda environment
- **Environment Variables**: Injected from config files
- **Debugging Support**: Debug ports available for IDE integration
- **Function Isolation**: Each function runs in separate container

### Log Aggregation Service

Centralized logging with structured output:

**Features:**
- **Log Sources**: All services and Lambda functions
- **Log Format**: Structured JSON with correlation IDs
- **Log Levels**: debug, info, warn, error
- **Real-time Streaming**: Available via `npm run dev:logs`

## Validation

### Automated Validation

The system provides comprehensive validation for all components:

```bash
# Run all validation tests
npm run dev:validate

# Run specific validation suites
npm run dev:validate -- --suite basic-info
npm run dev:validate -- --suite profile
npm run dev:validate -- --suite services
npm run dev:validate -- --suite availability
npm run dev:validate -- --suite aggregation
```

### Manual Validation

#### Service Health Checks
```bash
# Check all services
npm run dev:status

# Individual health checks
curl http://localhost:3001/health    # API Proxy
curl http://localhost:8000           # DynamoDB Local
curl http://localhost:8080           # API Explorer
```

#### API Endpoint Testing
```bash
# Test basic endpoint
curl http://localhost:3001/doctors/basic

# Test with authentication (get token from API Explorer)
curl -H "Authorization: Bearer <token>" http://localhost:3001/doctors/basic
```

### Test Data Management

```bash
# Seed test data
npm run seed

# Load specific test scenario
npm run dev:load-scenario basic        # Basic test data
npm run dev:load-scenario comprehensive # Full test data
npm run dev:load-scenario edge-cases   # Edge case testing

# Reset database
npm run dev:reset-data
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

## Next Steps

Once your local environment is set up:

1. **Explore APIs**: Use the API Explorer at http://localhost:8080
2. **Learn the Workflow**: Check out [Development Workflow](./workflow.md)
3. **Try Hot-Swap**: Learn about [Hot-Swap Development](./hot-swap.md)
4. **Run Tests**: Execute the test suites with `npm test`
5. **API Documentation**: Review [API Reference](../api-reference/overview.md)

---

**Next**: [Development Workflow](./workflow.md) | [API Testing](../testing/api-testing.md)