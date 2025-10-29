# Design Document

## Overview

This design addresses the systematic API consistency issues across all doctor-related endpoints in the telehealth platform. The current system suffers from inconsistent error handling, Lambda invocation failures, referential integrity problems, and a fragmented local development setup with duplicate approaches. This design provides a unified solution that ensures all APIs work reliably together.

## Architecture

### Current Problems Identified

1. **Inconsistent Configuration**: Different Lambda functions use different config approaches
2. **Fragmented Error Handling**: Each service has its own error handling patterns
3. **Referential Integrity Issues**: Cross-service validation is unreliable
4. **Duplicate Setup Approaches**: Both SAM and Docker Compose with conflicting configurations
5. **Lambda Invocation Failures**: Environment and dependency issues
6. **Scattered Documentation**: Multiple README files and setup guides

### Proposed Solution Architecture

The solution implements a layered architecture with shared infrastructure components that ensure consistency across all doctor-related APIs.

## Components and Interfaces

### 1. Shared Infrastructure Layer

#### Unified Configuration Service
- **Location**: `src/shared/config/`
- **Purpose**: Single source of configuration for all Lambda functions
- **Key Features**:
  - Environment-aware configuration loading
  - DynamoDB client factory with consistent settings
  - Table name resolution with environment prefixes
  - Validation of required environment variables

#### Centralized Error Handler
- **Location**: `src/shared/error-handling/`
- **Purpose**: Consistent error responses across all APIs
- **Key Features**:
  - Standardized error response formats
  - HTTP status code mapping
  - Request ID tracking
  - Detailed error logging

#### Enhanced Referential Integrity Service
- **Location**: `src/shared/referential-integrity/`
- **Purpose**: Reliable cross-service data validation
- **Key Features**:
  - Doctor existence validation with caching
  - Cross-table relationship validation
  - Graceful handling of missing tables
  - Consistent duplicate checking

### 2. Local Development Standardization

#### SAM-Only Approach
- **Remove**: Docker Compose setup entirely
- **Standardize**: Single SAM template for all services
- **Benefits**: 
  - Native AWS Lambda simulation
  - Consistent API Gateway routing
  - Simplified dependency management

#### Unified Environment Configuration
- **Single Config File**: `local.env` with all required variables
- **Consistent Naming**: Standardized environment variable names
- **Table Management**: Automated table creation and seeding

### 3. API Consistency Framework

#### Request/Response Standardization
- **Consistent Headers**: CORS, Content-Type, Request-ID
- **Standard Response Format**: Success and error response schemas
- **Validation Pipeline**: Shared validation middleware

#### Lambda Function Structure
- **Common Handler Pattern**: Standardized event processing
- **Shared Middleware**: Logging, error handling, validation
- **Consistent Routing**: Unified path matching and parameter extraction

## Data Models

### Shared Response Models

```typescript
// Standard Success Response
interface ApiSuccessResponse<T> {
  success: true;
  data: T;
  message?: string;
  requestId: string;
  timestamp: string;
}

// Standard Error Response
interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: any;
  };
  requestId: string;
  timestamp: string;
}

// Pagination Response
interface PaginatedResponse<T> {
  success: true;
  data: {
    items: T[];
    count: number;
    totalCount?: number;
    lastEvaluatedKey?: string;
  };
  requestId: string;
  timestamp: string;
}
```

### Configuration Models

```typescript
// Environment Configuration
interface EnvironmentConfig {
  nodeEnv: 'local' | 'development' | 'staging' | 'production';
  region: string;
  dynamoDbEndpoint?: string;
  tableNames: {
    doctorBasicInfo: string;
    doctorProfile: string;
    consultationServices: string;
    doctorAvailability: string;
  };
  logging: {
    level: string;
    enableFileLogging: boolean;
  };
}
```

## Error Handling

### Centralized Error Classification

```typescript
enum ErrorType {
  VALIDATION_ERROR = 'VALIDATION_ERROR',
  NOT_FOUND = 'NOT_FOUND',
  DUPLICATE_ERROR = 'DUPLICATE_ERROR',
  REFERENTIAL_INTEGRITY_ERROR = 'REFERENTIAL_INTEGRITY_ERROR',
  DATABASE_ERROR = 'DATABASE_ERROR',
  INTERNAL_SERVER_ERROR = 'INTERNAL_SERVER_ERROR'
}

interface ErrorContext {
  requestId: string;
  service: string;
  operation: string;
  userId?: string;
  doctorId?: string;
}
```

### Error Handling Flow

1. **Validation Errors**: Caught at request validation layer
2. **Business Logic Errors**: Handled by service-specific logic
3. **Database Errors**: Wrapped with context and retry logic
4. **Unexpected Errors**: Logged with full context and sanitized for response

## Testing Strategy

### Consolidated Test Structure

```
tests/
├── unit/
│   ├── shared/
│   │   ├── config.test.ts
│   │   ├── error-handler.test.ts
│   │   └── referential-integrity.test.ts
│   └── lambdas/
│       ├── doctor-basic-info.test.ts
│       ├── doctor-profile.test.ts
│       ├── consultation-services.test.ts
│       └── doctor-availability.test.ts
├── integration/
│   ├── api-consistency.test.ts
│   ├── cross-service-validation.test.ts
│   └── local-environment.test.ts
└── e2e/
    ├── doctor-workflow.test.ts
    └── error-scenarios.test.ts
```

### Test Data Management

- **Shared Test Data**: Common doctor records for consistent testing
- **Test Database**: Isolated test database with predictable data
- **Cleanup Strategy**: Automated cleanup between test runs

## Local Development Setup

### Single SAM Configuration

The local development environment will use only SAM Local with a unified configuration that eliminates the current Docker Compose conflicts.

### Environment Management

A single startup script will handle all local development setup:
- Start DynamoDB Local
- Create required tables
- Seed test data
- Start SAM local
- Validate all endpoints

### Development Workflow

1. **Single Command Start**: `npm run dev:start`
2. **Automated Validation**: Health checks for all APIs
3. **Live Reload**: Code changes trigger automatic rebuilds
4. **Integrated Logging**: Centralized log aggregation

## AWS Deployment Strategy

### CDK Infrastructure as Code

#### Unified CDK Stack
- **Location**: `infrastructure/`
- **Purpose**: Single CDK application that mirrors local SAM configuration
- **Key Features**:
  - Environment-specific configurations (dev, staging, prod)
  - Automatic API Gateway setup matching local routes
  - DynamoDB tables with proper indexes and scaling
  - Lambda functions with consistent environment variables
  - IAM roles and policies for secure access

#### Deployment Pipeline
```typescript
// CDK Stack Structure
infrastructure/
├── lib/
│   ├── telehealth-stack.ts (main stack)
│   ├── database-stack.ts (DynamoDB tables)
│   ├── api-stack.ts (API Gateway + Lambdas)
│   └── monitoring-stack.ts (CloudWatch, alarms)
├── bin/
│   └── telehealth.ts (CDK app entry point)
└── config/
    ├── dev.json
    ├── staging.json
    └── prod.json
```

#### Environment Parity
- **Local SAM Template** → **CDK API Gateway + Lambda**
- **Local DynamoDB** → **CDK DynamoDB with same table structure**
- **Local Environment Variables** → **CDK Lambda Environment Configuration**
- **Local Routing** → **CDK API Gateway Routes**

### Seamless Deployment Process

#### Single Command Deployment
```bash
# Deploy to development
npm run deploy:dev

# Deploy to staging  
npm run deploy:staging

# Deploy to production
npm run deploy:prod
```

#### Configuration Management
- **Environment-Specific**: Different configs for each environment
- **Secret Management**: AWS Secrets Manager integration
- **Parameter Store**: Environment variables through AWS Systems Manager
- **Database Migration**: Automated table creation and data migration

#### Deployment Validation
- **Health Checks**: Automated API endpoint validation post-deployment
- **Integration Tests**: Run against deployed environment
- **Rollback Strategy**: Automatic rollback on deployment failures
- **Monitoring Setup**: CloudWatch dashboards and alarms

## Documentation Structure

### Consolidated Documentation

```
docs/
├── README.md (main entry point)
├── local-development/
│   ├── setup.md
│   ├── troubleshooting.md
│   └── testing.md
├── api-reference/
│   ├── doctor-basic-info.md
│   ├── doctor-profile.md
│   ├── consultation-services.md
│   └── doctor-availability.md
└── architecture/
    ├── overview.md
    ├── data-models.md
    └── error-handling.md
```

### API Documentation Standards

- **OpenAPI Specification**: Complete API definitions
- **Request/Response Examples**: Real-world usage examples
- **Error Code Reference**: Complete error code documentation
- **Integration Examples**: Cross-API usage patterns

## Implementation Phases

### Phase 1: Shared Infrastructure
1. Create unified configuration service
2. Implement centralized error handler
3. Enhance referential integrity service
4. Set up centralized logging

### Phase 2: Local Development Cleanup
1. Remove Docker Compose setup
2. Consolidate SAM configuration
3. Create unified environment configuration
4. Implement single startup script

### Phase 3: CDK Infrastructure Setup
1. Create CDK application structure
2. Implement database stack (DynamoDB tables)
3. Implement API stack (API Gateway + Lambda functions)
4. Configure environment-specific settings
5. Set up deployment scripts and validation

### Phase 4: API Standardization
1. Update all Lambda functions to use shared infrastructure
2. Standardize request/response formats
3. Implement consistent validation
4. Add comprehensive error handling
5. Ensure local/AWS environment parity

### Phase 5: Testing & Documentation
1. Consolidate test infrastructure
2. Create comprehensive test suites
3. Unify documentation structure
4. Create API explorer interface
5. Add deployment and AWS-specific documentation

### Phase 6: Validation & Optimization
1. End-to-end testing of all APIs (local and AWS)
2. Performance optimization
3. Error scenario validation
4. Documentation review and updates
5. Deployment pipeline validation

## Success Metrics

- **API Reliability**: 100% success rate for valid requests across all endpoints
- **Error Consistency**: Standardized error responses with proper HTTP status codes
- **Development Experience**: Single command setup with < 2 minute startup time
- **Test Coverage**: > 90% code coverage with comprehensive integration tests
- **Documentation Quality**: Complete API documentation with working examples