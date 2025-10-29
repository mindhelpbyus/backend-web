# Local Development Setup

This document describes the unified local development environment for the Telehealth API.

## Quick Start

1. **Prerequisites**
   - Node.js (v18 or later)
   - AWS SAM CLI
   - Java (for DynamoDB Local)

2. **Start Development Environment**
   ```bash
   ./start-local-dev.sh
   ```

3. **Access Services**
   - API Gateway: http://localhost:3000
   - DynamoDB Local: http://localhost:8000

## Commands

### Development Environment
```bash
# Start the complete environment
./start-local-dev.sh start
npm run dev:start

# Stop the environment
./start-local-dev.sh stop
npm run dev:stop

# Restart the environment
./start-local-dev.sh restart
npm run dev:restart

# Check service status
./start-local-dev.sh status
npm run dev:status

# View logs
./start-local-dev.sh logs
npm run dev:logs
```

### Build and Test
```bash
# Build Lambda functions
npm run build

# Run tests
npm test
npm run test:local

# Run integration tests
npm run test:integration
```

### SAM Commands
```bash
# Build SAM application
npm run sam:build

# Start SAM local (manual)
npm run sam:local
```

## Configuration

### Environment Files
- `local.env` - Local development configuration
- `aws.env` - AWS deployment configuration

### Key Environment Variables
- `NODE_ENV=local` - Environment type
- `DYNAMODB_ENDPOINT=http://localhost:8000` - Local DynamoDB
- `SAM_PORT=3000` - API Gateway port
- `LOG_LEVEL=debug` - Logging level

## API Endpoints

### Doctor APIs
- `GET /doctors/basic` - List doctors
- `POST /doctors/basic` - Create doctor
- `GET /doctors/basic/{id}` - Get doctor by ID
- `PUT /doctors/basic/{id}` - Update doctor
- `DELETE /doctors/basic/{id}` - Delete doctor

### Doctor Profile APIs
- `GET /doctors/{id}/profile` - Get doctor profile
- `POST /doctors/{id}/profile` - Create doctor profile
- `PUT /doctors/{id}/profile` - Update doctor profile
- `DELETE /doctors/{id}/profile` - Delete doctor profile

### Consultation Services APIs
- `GET /doctors/{id}/services` - Get doctor services
- `POST /doctors/{id}/services` - Add doctor service
- `PUT /doctors/{id}/services/{serviceId}` - Update service
- `DELETE /doctors/{id}/services/{serviceId}` - Delete service

### Doctor Availability APIs
- `GET /doctors/{id}/availability` - Get doctor availability
- `POST /doctors/{id}/availability` - Set availability
- `PUT /doctors/{id}/availability/{availabilityId}` - Update availability
- `DELETE /doctors/{id}/availability/{availabilityId}` - Delete availability

### Aggregation APIs
- `GET /doctors/{id}/complete` - Get complete doctor profile
- `GET /doctors/aggregated/{id}` - Get aggregated doctor data

## Troubleshooting

### Common Issues

1. **Port Already in Use**
   ```bash
   # Check what's using the port
   lsof -i :3000
   lsof -i :8000
   
   # Kill processes if needed
   ./start-local-dev.sh stop
   ```

2. **DynamoDB Connection Issues**
   ```bash
   # Check DynamoDB Local status
   curl http://localhost:8000/
   
   # Restart environment
   ./start-local-dev.sh restart
   ```

3. **Lambda Build Failures**
   ```bash
   # Manual build
   npm run build
   
   # Start without build
   ./start-local-dev.sh start --skip-build
   ```

4. **Missing Dependencies**
   ```bash
   # Reinstall dependencies
   rm -rf node_modules
   npm install
   ```

### Logs and Debugging

- Application logs: `./logs/`
- SAM logs: Use `sam logs` command
- Real-time logs: Check terminal output when starting environment

### Environment Validation

```bash
# Quick validation
./start-local-dev.sh start --skip-build

# Full validation
npm run dev:validate
```

## Migration from Old Setup

The new unified setup replaces:
- ❌ Docker Compose configurations
- ❌ Multiple environment files
- ❌ Separate startup scripts
- ❌ Fragmented SAM templates

With:
- ✅ Single SAM template (`template.yaml`)
- ✅ Unified environment file (`local.env`)
- ✅ Single startup script (`start-local-dev.sh`)
- ✅ Consistent configuration across all services

## Next Steps

1. **AWS Deployment**: Use CDK for AWS deployment
2. **Testing**: Run comprehensive test suites
3. **Monitoring**: Set up logging and monitoring
4. **Documentation**: Complete API documentation