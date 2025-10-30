# Quick Start Guide

Get the Telehealth API up and running in 5 minutes.

## Prerequisites Check

Ensure you have the required software installed:

```bash
# Check Node.js (required: v18+)
node --version

# Check npm
npm --version

# Check Docker (for local DynamoDB)
docker --version
```

If any are missing, see the [Prerequisites Guide](./prerequisites.md).

## 1. Clone and Install

```bash
# Clone the repository
git clone <repository-url>
cd telehealth-backend

# Install dependencies
npm install
```

## 2. Start Local Development

```bash
# Start the complete local development stack
npm run dev:start
```

This command will:
- Start DynamoDB Local (port 8000)
- Start API Proxy Server (port 3001)  
- Start API Explorer (port 8080)
- Build and deploy Lambda functions
- Seed test data

## 3. Verify Setup

```bash
# Check service status
npm run dev:status

# Run API validation
npm run dev:validate
```

## 4. Explore the APIs

### Option A: API Explorer (Recommended)
Open http://localhost:8080 in your browser for an interactive API testing interface.

### Option B: Direct API Calls
```bash
# Test basic endpoint
curl http://localhost:3001/doctors/basic

# Test with authentication (get token from API Explorer)
curl -H "Authorization: Bearer <token>" http://localhost:3001/doctors/basic
```

## 5. Make Your First API Call

### Create a Doctor
```bash
curl -X POST http://localhost:3001/doctors/basic \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <token>" \
  -d '{
    "firstName": "John",
    "lastName": "Smith", 
    "email": "john.smith@example.com",
    "phone": "+1234567890",
    "specialization": "Cardiology",
    "licenseNumber": "MD123456"
  }'
```

### Get All Doctors
```bash
curl -H "Authorization: Bearer <token>" http://localhost:3001/doctors/basic
```

## Next Steps

Now that you have the system running:

1. **Explore APIs**: Use the API Explorer at http://localhost:8080
2. **Read Documentation**: Check out the [API Reference](../api-reference/overview.md)
3. **Development Workflow**: Learn the [Development Workflow](../local-development/workflow.md)
4. **Run Tests**: Execute `npm test` to run the test suite

## Common Issues

### Port Conflicts
If you get port conflict errors:
```bash
# Stop any conflicting services
npm run dev:stop

# Check what's using the ports
lsof -i :3001
lsof -i :8000

# Restart with different ports if needed
PROXY_PORT=4001 npm run dev:start
```

### Docker Issues
If Docker services fail to start:
```bash
# Check Docker is running
docker ps

# Restart Docker services
npm run dev:restart
```

### Build Failures
If Lambda functions fail to build:
```bash
# Manual build
npm run build

# Check for TypeScript errors
npx tsc --noEmit
```

## Getting Help

- **Troubleshooting**: See [Local Development Troubleshooting](../local-development/troubleshooting.md)
- **API Questions**: Check [API Reference](../api-reference/overview.md)
- **Development Help**: Review [Development Workflow](../local-development/workflow.md)

---

**Next**: [System Overview](./system-overview.md) | [Local Development Setup](../local-development/setup.md)