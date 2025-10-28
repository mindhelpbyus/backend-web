# Local Development Infrastructure

This directory contains the local development infrastructure for the telehealth API project. It provides a complete local development stack that mirrors the AWS environment.

## Quick Start

1. **Start the local development environment:**
   ```bash
   npm run dev:start
   ```

2. **Access the services:**
   - API Explorer: http://localhost:8080
   - API Proxy: http://localhost:3001
   - DynamoDB Local: http://localhost:8000
   - DynamoDB Admin: http://localhost:8001

3. **Stop the environment:**
   ```bash
   npm run dev:stop
   ```

## Available Scripts

- `npm run dev:start` - Start the complete local development stack
- `npm run dev:stop` - Stop all local development services
- `npm run dev:restart` - Restart all services
- `npm run dev:logs` - View logs from all services
- `npm run dev:status` - Check status of all services

## Directory Structure

```
src/local-dev/
├── config/                 # Environment configurations
│   ├── local.env          # Local development settings
│   ├── aws.env            # AWS environment settings
│   ├── test.env           # Test environment settings
│   └── shared.env         # Shared configuration
├── config-manager.ts      # Configuration management system
├── proxy-server.ts        # API proxy server
├── start-local-dev.sh     # Startup script
├── Dockerfile.proxy       # Docker configuration for proxy
├── nginx.conf            # Nginx configuration for API Explorer
└── README.md             # This file
```

## Configuration

The system uses environment-specific configuration files:

### Local Development (local.env)
- DynamoDB Local on port 8000
- API Proxy on port 3001
- API Explorer on port 8080
- Hot-swap and watch mode enabled
- Debug logging enabled

### AWS Environment (aws.env)
- Uses actual AWS services
- Production-optimized settings
- Info-level logging

### Test Environment (test.env)
- Separate ports to avoid conflicts
- Minimal test data
- Warning-level logging

## Services

### DynamoDB Local
- Runs on port 8000
- Persists data in `./docker/dynamodb/`
- Web admin interface on port 8001

### API Proxy Server
- Runs on port 3001
- Routes requests to Lambda functions (via SAM Local)
- Handles CORS and logging
- Health check at `/health`

### API Explorer
- Runs on port 8080
- Web interface for testing APIs
- Supports both local and AWS environments

## Docker Services

The local environment uses Docker Compose with the following services:

- **dynamodb-local**: Amazon DynamoDB Local
- **dynamodb-admin**: Web UI for DynamoDB
- **api-proxy**: Express.js proxy server
- **api-explorer**: Nginx serving the web interface
- **log-aggregator**: Fluent Bit for log aggregation (optional)

## Environment Variables

Key environment variables (see config files for complete list):

- `NODE_ENV`: Environment name (local/aws/test)
- `DYNAMODB_ENDPOINT`: DynamoDB endpoint URL
- `PROXY_PORT`: API proxy server port
- `LOG_LEVEL`: Logging level (debug/info/warn/error)
- `WATCH_MODE`: Enable file watching for hot-swap
- `HOT_SWAP_ENABLED`: Enable hot-swap functionality

## Prerequisites

- Docker and Docker Compose
- Node.js 18+
- npm

## Troubleshooting

### Port Conflicts
If you encounter port conflicts, modify the ports in the appropriate config file:
- `config/local.env` for local development
- `config/test.env` for testing

### Docker Issues
- Check if Docker is running: `docker ps`
- View service logs: `npm run dev:logs`
- Restart services: `npm run dev:restart`

### Configuration Issues
The configuration manager validates all settings on startup. Check the console output for validation errors.

## Next Steps

This foundation supports the following upcoming features:
- DynamoDB Local setup with normalized tables (Task 2)
- Lambda function integration via SAM Local (Task 3)
- Hot-swap development workflow (Task 6)
- Comprehensive API validation (Task 7)

## Development Workflow

1. Start the local environment: `npm run dev:start`
2. Make code changes to Lambda functions
3. Hot-swap will automatically rebuild and deploy changes
4. Test APIs through the API Explorer
5. View logs and monitor performance
6. Stop when done: `npm run dev:stop`