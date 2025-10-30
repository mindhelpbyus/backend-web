# Telehealth API Documentation

Welcome to the comprehensive documentation for the Telehealth API platform. This documentation provides everything you need to understand, set up, develop, test, and deploy the telehealth backend system.

## 📚 Documentation Structure

### 🚀 Getting Started
- **[Quick Start Guide](./getting-started/quick-start.md)** - Get up and running in 5 minutes
- **[System Overview](./getting-started/system-overview.md)** - Architecture and component overview
- **[Prerequisites](./getting-started/prerequisites.md)** - Required software and setup

### 🛠️ Local Development
- **[Local Development Setup](./local-development/setup.md)** - Complete local environment setup
- **[Development Workflow](./local-development/workflow.md)** - Day-to-day development processes
- **[Hot-Swap Development](./local-development/hot-swap.md)** - Zero-downtime development workflow
- **[Troubleshooting](./local-development/troubleshooting.md)** - Common issues and solutions

### 🔌 API Reference
- **[API Overview](./api-reference/overview.md)** - API architecture and conventions
- **[Authentication](./api-reference/authentication.md)** - Authentication and authorization
- **[Doctor APIs](./api-reference/doctor-apis.md)** - Complete doctor-related endpoints
- **[Patient APIs](./api-reference/patient-apis.md)** - Patient management endpoints
- **[Error Handling](./api-reference/error-handling.md)** - Error codes and responses

### 🧪 Testing
- **[Testing Guide](./testing/testing-guide.md)** - Comprehensive testing documentation
- **[API Testing](./testing/api-testing.md)** - API testing workflows and tools
- **[Integration Testing](./testing/integration-testing.md)** - Integration test suites
- **[Performance Testing](./testing/performance-testing.md)** - Load testing and benchmarks

### 🚀 Deployment
- **[AWS Deployment](./deployment/aws-deployment.md)** - CDK deployment to AWS
- **[Environment Configuration](./deployment/environment-config.md)** - Environment-specific settings
- **[Monitoring & Health Checks](./deployment/monitoring.md)** - Production monitoring setup
- **[Deployment Troubleshooting](./deployment/troubleshooting.md)** - Deployment issue resolution

### 🏗️ Architecture
- **[System Architecture](./architecture/system-architecture.md)** - Overall system design
- **[Database Schema](./architecture/database-schema.md)** - DynamoDB table structure
- **[API Design](./architecture/api-design.md)** - API design principles and patterns
- **[Security](./architecture/security.md)** - Security considerations and implementation

## 🎯 Quick Navigation

### For New Developers
1. Start with [Prerequisites](./getting-started/prerequisites.md)
2. Follow [Local Development Setup](./local-development/setup.md)
3. Review [Development Workflow](./local-development/workflow.md)
4. Explore [API Reference](./api-reference/overview.md)

### For API Consumers
1. Review [API Overview](./api-reference/overview.md)
2. Check [Authentication](./api-reference/authentication.md)
3. Browse specific API documentation:
   - [Doctor APIs](./api-reference/doctor-apis.md)
   - [Patient APIs](./api-reference/patient-apis.md)

### For DevOps/Deployment
1. Review [AWS Deployment](./deployment/aws-deployment.md)
2. Configure [Environment Settings](./deployment/environment-config.md)
3. Set up [Monitoring](./deployment/monitoring.md)

### For QA/Testing
1. Start with [Testing Guide](./testing/testing-guide.md)
2. Use [API Testing](./testing/api-testing.md) workflows
3. Run [Integration Tests](./testing/integration-testing.md)

## 🔧 Development Tools

### Local Development
- **API Explorer**: http://localhost:8080 (when local stack is running)
- **DynamoDB Admin**: http://localhost:8001
- **API Proxy**: http://localhost:3001

### Key Commands
```bash
# Start local development
npm run dev:start

# Run tests
npm test

# Deploy to AWS
npm run deploy:dev

# API validation
npm run dev:validate
```

## 📋 Common Tasks

### Setting Up Local Environment
```bash
git clone <repository-url>
cd telehealth-backend
npm install
npm run dev:start
```

### Testing APIs
```bash
# Start local environment
npm run dev:start

# Open API Explorer
open http://localhost:8080

# Run API validation
npm run dev:validate
```

### Deploying to AWS
```bash
# Build and validate
npm run build
npm run deploy:validate

# Deploy to development
npm run deploy:dev
```

## 🆘 Getting Help

### Documentation Issues
- Check the [Troubleshooting](./local-development/troubleshooting.md) section
- Review [Common Issues](./deployment/troubleshooting.md) for deployment problems

### Development Support
- Local development issues: See [Local Development Troubleshooting](./local-development/troubleshooting.md)
- API questions: Check [API Reference](./api-reference/overview.md)
- Testing help: Review [Testing Guide](./testing/testing-guide.md)

### Deployment Support
- AWS deployment: See [AWS Deployment Guide](./deployment/aws-deployment.md)
- Environment issues: Check [Environment Configuration](./deployment/environment-config.md)

## 📝 Contributing

When contributing to the project:
1. Follow the [Development Workflow](./local-development/workflow.md)
2. Run tests before submitting: `npm test`
3. Update documentation for new features
4. Follow the API design patterns in [API Design](./architecture/api-design.md)

## 📄 License

This project is licensed under the MIT License. See the LICENSE file for details.

---

**Last Updated**: $(date)
**Version**: 1.0.0