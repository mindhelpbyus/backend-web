# System Overview

The Telehealth API is a comprehensive backend system for managing telehealth services, built with AWS serverless technologies and designed for scalability, reliability, and developer productivity.

## Architecture Overview

```
┌─────────────────┐    ┌──────────────────┐    ┌─────────────────┐
│   Frontend      │───▶│   API Gateway    │───▶│  Lambda Functions│
│   Applications  │    │                  │    │                 │
└─────────────────┘    └──────────────────┘    └─────────────────┘
                                │                        │
                                ▼                        ▼
                       ┌──────────────────┐    ┌─────────────────┐
                       │   WebSocket API  │    │   DynamoDB      │
                       │                  │    │   Tables        │
                       └──────────────────┘    └─────────────────┘
```

## Core Components

### 1. API Gateway
- **HTTP API**: RESTful endpoints for CRUD operations
- **WebSocket API**: Real-time communication for chat features
- **CORS Configuration**: Cross-origin resource sharing setup
- **Authentication**: JWT token validation and user management

### 2. Lambda Functions
Serverless functions handling business logic:

#### Doctor Management
- **doctor-basic-info**: Core doctor information (CRUD)
- **doctor-profile**: Detailed profiles, education, reviews
- **doctor-availability**: Schedule and time slot management
- **consultation-services**: Service types and pricing
- **doctor-aggregation**: Combined doctor data retrieval

#### Patient Management
- **patients**: Patient registration and profile management
- **appointments**: Appointment booking and management

#### Communication
- **chatbot**: AI-powered patient assistance
- **chatbot-websocket**: Real-time chat functionality

### 3. Database Layer
DynamoDB tables with normalized schema:

#### Core Tables
- **DoctorBasicInfoTable**: Essential doctor information
- **DoctorProfileTable**: Detailed profiles and reviews
- **ConsultationServicesTable**: Available services and pricing
- **DoctorAvailabilityTable**: Schedules and time slots
- **PatientsTable**: Patient information and profiles
- **AppointmentsTable**: Booking and appointment data

#### Relationships
- Doctor tables linked by `doctorId`
- Appointments reference both doctors and patients
- Reviews and ratings stored in profile table
- Services and availability tied to specific doctors

## Technology Stack

### Backend Technologies
- **AWS Lambda**: Serverless compute functions
- **Amazon DynamoDB**: NoSQL database with global secondary indexes
- **Amazon API Gateway**: HTTP and WebSocket API management
- **AWS CDK**: Infrastructure as Code for deployment
- **TypeScript**: Type-safe development with Node.js runtime

### Development Tools
- **AWS SAM**: Local Lambda development and testing
- **Docker**: Local DynamoDB and service containerization
- **Jest**: Unit and integration testing framework
- **ESLint/Prettier**: Code quality and formatting

### Local Development Stack
- **DynamoDB Local**: Local database for development
- **SAM Local**: Local Lambda execution environment
- **API Proxy**: Development server with hot-reload
- **API Explorer**: Interactive API testing interface

## Data Flow

### Typical Request Flow
1. **Client Request**: Frontend sends HTTP request to API Gateway
2. **Authentication**: JWT token validated (if required)
3. **Routing**: API Gateway routes to appropriate Lambda function
4. **Business Logic**: Lambda function processes request
5. **Database Operations**: DynamoDB queries/updates performed
6. **Response**: Formatted response returned to client

### Real-time Communication
1. **WebSocket Connection**: Client establishes WebSocket connection
2. **Message Routing**: Messages routed to chatbot Lambda
3. **AI Processing**: Bedrock AI processes patient queries
4. **Response Delivery**: Real-time responses sent via WebSocket

## Key Features

### 1. Normalized Database Schema
- **Separation of Concerns**: Different aspects of doctor data in separate tables
- **Referential Integrity**: Consistent relationships across tables
- **Scalability**: Optimized for high-volume operations
- **Flexibility**: Easy to extend with new data types

### 2. Comprehensive API Coverage
- **CRUD Operations**: Full create, read, update, delete support
- **Search and Filtering**: Advanced query capabilities
- **Batch Operations**: Efficient bulk data operations
- **Error Handling**: Consistent error responses and validation

### 3. Developer Experience
- **Hot-Swap Development**: Zero-downtime code updates
- **Interactive Testing**: Web-based API explorer
- **Comprehensive Logging**: Structured logging with correlation IDs
- **Automated Validation**: Continuous API health checking

### 4. Production Ready
- **Environment Parity**: Local development mirrors AWS deployment
- **Monitoring**: CloudWatch integration with alarms and dashboards
- **Security**: IAM roles, CORS, input validation
- **Performance**: Optimized queries and caching strategies

## Environment Architecture

### Local Development
```
┌─────────────────┐    ┌──────────────────┐    ┌─────────────────┐
│   API Explorer  │    │   Proxy Server   │    │  SAM Local      │
│   (Port 8080)   │───▶│   (Port 3001)    │───▶│  (Port 3000)    │
└─────────────────┘    └──────────────────┘    └─────────────────┘
                                │                        │
                                ▼                        ▼
                       ┌──────────────────┐    ┌─────────────────┐
                       │  DynamoDB Local  │    │  Lambda         │
                       │  (Port 8000)     │    │  Functions      │
                       └──────────────────┘    └─────────────────┘
```

### AWS Production
```
┌─────────────────┐    ┌──────────────────┐    ┌─────────────────┐
│   CloudFront    │───▶│   API Gateway    │───▶│  Lambda@Edge    │
│   Distribution  │    │                  │    │                 │
└─────────────────┘    └──────────────────┘    └─────────────────┘
                                │                        │
                                ▼                        ▼
                       ┌──────────────────┐    ┌─────────────────┐
                       │   DynamoDB       │    │  CloudWatch     │
                       │   Tables         │    │  Monitoring     │
                       └──────────────────┘    └─────────────────┘
```

## Security Model

### Authentication & Authorization
- **JWT Tokens**: Stateless authentication with configurable expiration
- **Role-Based Access**: Different permissions for patients, doctors, admins
- **API Key Management**: Secure API key rotation and validation

### Data Protection
- **Input Validation**: Comprehensive request validation and sanitization
- **SQL Injection Prevention**: NoSQL database with parameterized queries
- **CORS Configuration**: Controlled cross-origin access
- **Rate Limiting**: API throttling to prevent abuse

### Infrastructure Security
- **IAM Roles**: Least-privilege access for Lambda functions
- **VPC Configuration**: Network isolation for sensitive operations
- **Encryption**: Data encryption at rest and in transit
- **Audit Logging**: Comprehensive access and operation logging

## Scalability Considerations

### Horizontal Scaling
- **Lambda Concurrency**: Automatic scaling based on demand
- **DynamoDB Auto-scaling**: Read/write capacity adjustment
- **API Gateway Throttling**: Configurable rate limits
- **CDN Integration**: Global content delivery

### Performance Optimization
- **Connection Pooling**: Efficient database connections
- **Caching Strategies**: In-memory and distributed caching
- **Query Optimization**: Efficient DynamoDB query patterns
- **Batch Operations**: Reduced API call overhead

## Monitoring & Observability

### Metrics Collection
- **Application Metrics**: Custom business metrics
- **Infrastructure Metrics**: AWS service metrics
- **Performance Metrics**: Response times and throughput
- **Error Tracking**: Comprehensive error monitoring

### Logging Strategy
- **Structured Logging**: JSON-formatted logs with correlation IDs
- **Log Aggregation**: Centralized log collection and analysis
- **Real-time Monitoring**: Live log streaming and alerting
- **Log Retention**: Configurable retention policies

## Development Workflow

### Local Development Cycle
1. **Code Changes**: Modify Lambda function code
2. **Hot-Swap**: Automatic rebuild and deployment
3. **Testing**: Interactive API testing via explorer
4. **Validation**: Automated API health checks
5. **Commit**: Version control with validated changes

### Deployment Pipeline
1. **Build**: Compile TypeScript and package functions
2. **Test**: Run unit and integration tests
3. **Deploy**: CDK deployment to target environment
4. **Validate**: Post-deployment health checks
5. **Monitor**: Continuous monitoring and alerting

---

**Next**: [Prerequisites](./prerequisites.md) | [Local Development Setup](../local-development/setup.md)