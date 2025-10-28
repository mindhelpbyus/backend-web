# Local Development Infrastructure Design

## Overview

This design document outlines a comprehensive local development infrastructure that enables seamless development, testing, and validation of the normalized doctor APIs. The system provides a complete local stack that mirrors the AWS environment, with automated build processes, hot-swapping capabilities, and integrated testing tools.

## Architecture

### High-Level Architecture

```mermaid
graph TB
    subgraph "Developer Machine"
        subgraph "Local Development Stack"
            API[API Explorer<br/>localhost:8080] --> Proxy[API Proxy Server<br/>localhost:3001]
            Proxy --> SAM[AWS SAM Local<br/>localhost:3000]
            SAM --> Lambda1[Doctor Basic Info λ]
            SAM --> Lambda2[Doctor Profile λ]
            SAM --> Lambda3[Consultation Services λ]
            SAM --> Lambda4[Doctor Availability λ]
            SAM --> Lambda5[Doctor Aggregation λ]
            Lambda1 --> DDB[DynamoDB Local<br/>localhost:8000]
            Lambda2 --> DDB
            Lambda3 --> DDB
            Lambda4 --> DDB
            Lambda5 --> DDB
        end
        
        subgraph "Development Tools"
            Watcher[File Watcher] --> Builder[Build System]
            Builder --> HotSwap[Hot Swap Service]
            HotSwap --> SAM
            TestRunner[Test Runner] --> Validator[API Validator]
            Validator --> Proxy
        end
        
        subgraph "Configuration Management"
            LocalConfig[local.env]
            AWSConfig[aws.env]
            ConfigLoader[Config Loader]
            LocalConfig --> ConfigLoader
            AWSConfig --> ConfigLoader
            ConfigLoader --> SAM
        end
    end
```

### Component Architecture

#### 1. Local Development Stack Components

**API Proxy Server (Express.js)**
- Runs on localhost:3001
- Routes API requests to appropriate Lambda functions
- Handles CORS and authentication
- Provides request/response logging
- Supports hot-swapping of Lambda functions

**AWS SAM Local Runtime**
- Simulates API Gateway and Lambda execution environment
- Runs on localhost:3000
- Provides identical behavior to AWS Lambda
- Supports debugging and profiling

**DynamoDB Local**
- Runs on localhost:8000
- Provides identical DynamoDB functionality
- Persists data across sessions
- Supports all normalized doctor tables

**API Explorer Interface**
- Enhanced version of existing api-explorer-normalized.html
- Accessible at localhost:8080
- Supports both local and AWS environments
- Real-time API testing and validation

#### 2. Build and Deployment System

**Build Automation Pipeline**
```mermaid
graph LR
    Source[Source Code] --> Detect[Change Detection]
    Detect --> Build[TypeScript Build]
    Build --> Package[Lambda Packaging]
    Package --> Deploy[Local Deploy]
    Deploy --> Validate[Health Check]
    Validate --> Notify[Developer Notification]
```

**Hot Swap System**
- File system watcher for source code changes
- Incremental builds for modified Lambda functions
- Zero-downtime deployment to local stack
- Automatic cache invalidation

#### 3. Configuration Management

**Environment-Specific Configurations**
```
config/
├── local.env              # Local development settings
├── aws.env               # AWS deployment settings
├── test.env              # Testing environment settings
└── shared.env            # Common settings
```

**Configuration Loader**
- Automatic environment detection
- Configuration validation and merging
- Environment variable injection
- Secrets management for local development

## Components and Interfaces

### 1. Local Development Server

**API Proxy Server (src/local-dev/proxy-server.ts)**
```typescript
interface ProxyServerConfig {
  port: number;
  samLocalEndpoint: string;
  corsOrigins: string[];
  logLevel: 'debug' | 'info' | 'warn' | 'error';
}

interface RouteMapping {
  path: string;
  method: string;
  lambdaFunction: string;
  timeout: number;
}

class LocalProxyServer {
  constructor(config: ProxyServerConfig);
  start(): Promise<void>;
  addRoute(mapping: RouteMapping): void;
  enableHotSwap(): void;
  getHealthStatus(): HealthStatus;
}
```

**SAM Local Manager (src/local-dev/sam-manager.ts)**
```typescript
interface SAMConfig {
  templatePath: string;
  port: number;
  debugPort?: number;
  envVarsFile: string;
}

class SAMLocalManager {
  constructor(config: SAMConfig);
  start(): Promise<void>;
  stop(): Promise<void>;
  restart(): Promise<void>;
  deployFunction(functionName: string): Promise<void>;
  getStatus(): SAMStatus;
}
```

### 2. Build System

**Build Manager (src/local-dev/build-manager.ts)**
```typescript
interface BuildConfig {
  rootDir: string;
  lambdaDirs: string[];
  outputDir: string;
  watchMode: boolean;
}

interface BuildResult {
  success: boolean;
  functionName: string;
  buildTime: number;
  errors: string[];
  warnings: string[];
}

class BuildManager {
  constructor(config: BuildConfig);
  buildAll(): Promise<BuildResult[]>;
  buildFunction(functionName: string): Promise<BuildResult>;
  watchForChanges(): void;
  onBuildComplete(callback: (result: BuildResult) => void): void;
}
```

**Hot Swap Service (src/local-dev/hot-swap.ts)**
```typescript
interface HotSwapConfig {
  samManager: SAMLocalManager;
  buildManager: BuildManager;
  debounceMs: number;
}

class HotSwapService {
  constructor(config: HotSwapConfig);
  enable(): void;
  disable(): void;
  swapFunction(functionName: string): Promise<void>;
  getSwapHistory(): SwapEvent[];
}
```

### 3. Configuration Management

**Config Manager (src/local-dev/config-manager.ts)**
```typescript
interface EnvironmentConfig {
  name: string;
  dynamodbEndpoint: string;
  apiGatewayEndpoint: string;
  lambdaTimeout: number;
  logLevel: string;
  tables: Record<string, string>;
}

class ConfigManager {
  constructor(environment: 'local' | 'aws' | 'test');
  loadConfig(): EnvironmentConfig;
  validateConfig(): ValidationResult;
  getTableNames(): Record<string, string>;
  getDatabaseConfig(): DatabaseConfig;
}
```

### 4. Test Data Management

**Test Data Seeder (src/local-dev/test-data-seeder.ts)**
```typescript
interface TestDataSet {
  name: string;
  description: string;
  doctors: DoctorTestData[];
  patients: PatientTestData[];
  appointments: AppointmentTestData[];
}

class TestDataSeeder {
  constructor(dynamoClient: DynamoDBClient);
  seedData(dataSet: TestDataSet): Promise<void>;
  clearAllData(): Promise<void>;
  resetToDefaults(): Promise<void>;
  createCustomScenario(scenario: TestScenario): Promise<void>;
}
```

### 5. API Validation System

**API Validator (src/local-dev/api-validator.ts)**
```typescript
interface ValidationTest {
  name: string;
  endpoint: string;
  method: string;
  payload?: any;
  expectedStatus: number;
  expectedSchema: JSONSchema;
}

interface ValidationReport {
  totalTests: number;
  passed: number;
  failed: number;
  results: ValidationResult[];
  duration: number;
}

class APIValidator {
  constructor(baseUrl: string);
  runAllTests(): Promise<ValidationReport>;
  runTestSuite(suiteName: string): Promise<ValidationReport>;
  validateEndpoint(test: ValidationTest): Promise<ValidationResult>;
  generateReport(format: 'json' | 'html' | 'console'): string;
}
```

## Data Models

### Local Development Configuration

```typescript
interface LocalDevConfig {
  server: {
    proxyPort: number;
    samPort: number;
    apiExplorerPort: number;
    dynamoPort: number;
  };
  
  build: {
    watchMode: boolean;
    hotSwapEnabled: boolean;
    buildTimeout: number;
    parallelBuilds: boolean;
  };
  
  database: {
    endpoint: string;
    region: string;
    accessKeyId: string;
    secretAccessKey: string;
    tables: Record<string, TableConfig>;
  };
  
  logging: {
    level: 'debug' | 'info' | 'warn' | 'error';
    enableFileLogging: boolean;
    logDirectory: string;
  };
  
  testing: {
    autoValidation: boolean;
    testDataSet: string;
    validationTimeout: number;
  };
}
```

### Build Configuration

```typescript
interface LambdaBuildConfig {
  functionName: string;
  sourceDir: string;
  handler: string;
  runtime: string;
  timeout: number;
  memorySize: number;
  environmentVariables: Record<string, string>;
  dependencies: string[];
}
```

### Test Data Models

```typescript
interface DoctorTestData {
  basicInfo: DoctorBasicInfo;
  profile: DoctorProfile;
  services: ConsultationService[];
  availability: DoctorAvailability[];
}

interface TestScenario {
  name: string;
  description: string;
  setup: () => Promise<void>;
  teardown: () => Promise<void>;
  data: TestDataSet;
}
```

## Error Handling

### Build Error Management

```typescript
interface BuildError {
  type: 'compilation' | 'dependency' | 'packaging' | 'deployment';
  functionName: string;
  message: string;
  file?: string;
  line?: number;
  column?: number;
  stack?: string;
}

class BuildErrorHandler {
  handleError(error: BuildError): void;
  suggestFix(error: BuildError): string[];
  reportError(error: BuildError): void;
}
```

### Runtime Error Handling

```typescript
interface RuntimeError {
  timestamp: Date;
  functionName: string;
  requestId: string;
  error: Error;
  context: any;
}

class RuntimeErrorHandler {
  captureError(error: RuntimeError): void;
  formatError(error: RuntimeError): string;
  shouldRetry(error: RuntimeError): boolean;
}
```

## Testing Strategy

### 1. Unit Testing
- Test individual Lambda functions in isolation
- Mock DynamoDB interactions
- Validate business logic and error handling
- Use Jest with TypeScript support

### 2. Integration Testing
- Test complete API workflows
- Use real DynamoDB Local instance
- Validate data consistency across tables
- Test referential integrity constraints

### 3. End-to-End Testing
- Test through API Explorer interface
- Validate complete user workflows
- Test error scenarios and edge cases
- Performance and load testing

### 4. Automated Validation
- Schema validation for all API responses
- Data integrity checks
- Performance benchmarking
- Regression testing

## Performance Considerations

### 1. Build Performance
- Incremental TypeScript compilation
- Parallel Lambda function builds
- Dependency caching
- Source map generation for debugging

### 2. Runtime Performance
- Connection pooling for DynamoDB
- Lambda function warming
- Response caching where appropriate
- Optimized query patterns

### 3. Development Experience
- Fast hot-swap (< 5 seconds)
- Real-time error reporting
- Comprehensive logging
- Visual feedback in API Explorer

## Security Considerations

### 1. Local Development Security
- Isolated local environment
- No real AWS credentials required
- Secure test data generation
- Local-only network access

### 2. Configuration Security
- Environment variable validation
- Secrets management for local development
- Configuration file encryption
- Access control for sensitive settings

### 3. API Security
- JWT token validation in local environment
- CORS configuration for development
- Request rate limiting
- Input validation and sanitization

## Monitoring and Logging

### 1. Application Monitoring
- Lambda function performance metrics
- API response times
- Error rates and patterns
- Resource utilization

### 2. Development Metrics
- Build times and success rates
- Hot-swap frequency and performance
- Test execution results
- Developer productivity metrics

### 3. Logging Strategy
- Structured logging with correlation IDs
- Log aggregation and searching
- Real-time log streaming
- Log level configuration per component

## Deployment and Scaling

### 1. Local Stack Deployment
- Docker Compose for service orchestration
- Automated service discovery
- Health checks and monitoring
- Graceful shutdown handling

### 2. Configuration Management
- Environment-specific configurations
- Configuration validation
- Hot configuration reloading
- Configuration versioning

### 3. Resource Management
- Memory and CPU optimization
- Port management and conflict resolution
- Cleanup and resource disposal
- Development environment isolation