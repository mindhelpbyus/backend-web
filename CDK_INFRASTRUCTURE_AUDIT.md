# CDK Infrastructure Audit Report

## Executive Summary

This document provides a comprehensive audit of the CDK infrastructure templates to ensure all APIs, Lambda functions, and resources are properly included.

## Current Infrastructure Overview

### 1. CDK Implementations Found

We have **TWO** CDK implementations:

1. **Python CDK** (`backend-initial/cdk/backend_stack.py`)
   - Uses RDS PostgreSQL with RDS Proxy
   - Includes VPC configuration
   - More comprehensive monitoring and alarms

2. **TypeScript CDK** (`backend-initial/infrastructure/`)
   - Uses DynamoDB tables
   - Modular stack architecture (database, api, monitoring)
   - Separate stacks for different concerns

3. **SAM Template** (`backend-initial/template.yaml`)
   - Used for local development
   - REST API Gateway (not HTTP API)

---

## Lambda Functions Audit

### Lambda Functions in Source Code (`src/lambdas/`)

1. ✅ **appointments** - Appointment management
2. ✅ **chatbot** - HTTP chatbot API
3. ✅ **chatbot-websocket** - WebSocket chatbot
4. ✅ **clients** - Client profile management
5. ✅ **clinical-notes** - Clinical notes management
6. ✅ **consultation-services** - Therapist consultation services
7. ✅ **therapist-aggregation** - Aggregated therapist data
8. ✅ **therapist-availability** - Therapist availability/scheduling
9. ✅ **therapist-profile** - Extended therapist profile
10. ✅ **therapist-search** - Therapist search functionality
11. ✅ **therapists** - Basic therapist CRUD

---

## Missing Resources in CDK Templates

### 🚨 CRITICAL MISSING ITEMS

#### 1. **Clinical Notes Lambda Function**
- **Status**: ❌ MISSING in Python CDK
- **Status**: ❌ MISSING in TypeScript CDK
- **Status**: ✅ Present in SAM template
- **Impact**: HIGH - Clinical notes API will not be deployed
- **Required Actions**:
  - Add Lambda function definition
  - Add CloudWatch log group
  - Add API routes
  - Configure RDS/database access

#### 2. **Therapist Search Lambda Function**
- **Status**: ❌ MISSING in Python CDK
- **Status**: ❌ MISSING in TypeScript CDK
- **Status**: ✅ Present in SAM template
- **Impact**: MEDIUM - Search functionality will not work
- **Required Actions**:
  - Add Lambda function definition
  - Add CloudWatch log group
  - Add API routes

#### 3. **Therapists Lambda Function (Basic CRUD)**
- **Status**: ❌ MISSING in Python CDK (uses therapist-basic-info instead)
- **Status**: ❌ MISSING in TypeScript CDK
- **Status**: ✅ Present in SAM template
- **Impact**: MEDIUM - May cause confusion with naming
- **Note**: Python CDK uses "therapist-basic-info" which may be equivalent

---

## API Routes Audit

### Python CDK Routes

#### ✅ Clients Routes
- GET/POST `/clients`
- GET/PUT/DELETE `/clients/{clientId}`
- GET `/clients/by-email`
- GET `/clients/{clientId}/appointments`
- POST `/clients/{clientId}/reviews`

#### ✅ Therapist Basic Info Routes
- GET/POST `/therapists/basic`
- GET/PUT/DELETE `/therapists/basic/{therapistId}`

#### ✅ Therapist Profile Routes
- GET/POST/PUT `/therapists/{therapistId}/profile`
- POST `/therapists/{therapistId}/profile/reviews`
- PUT/DELETE `/therapists/{therapistId}/profile/reviews/{reviewId}`

#### ✅ Consultation Services Routes
- POST `/therapists/services`
- GET `/therapists/services/{therapistId}`
- GET/PUT/DELETE `/therapists/services/{therapistId}/{serviceType}`

#### ✅ Therapist Availability Routes
- POST `/therapists/availability`
- GET/PUT `/therapists/availability/{therapistId}`
- GET `/therapists/availability/{therapistId}/slots`
- POST `/therapists/availability/{therapistId}/generate-slots`

#### ✅ Therapist Aggregation Routes
- GET `/therapists/aggregated/{therapistId}`
- POST `/therapists/aggregated/batch`
- GET `/therapists/aggregated/cache/stats`
- DELETE `/therapists/aggregated/cache/{therapistId}`
- POST `/therapists/aggregated/cache/cleanup`
- GET `/therapists/{therapistId}/complete` (backward compatibility)
- GET `/therapists/search`

#### ✅ Appointments Routes
- GET/POST `/appointments`
- GET/PUT/DELETE `/appointments/{appointmentId}`
- GET `/appointments/client`
- GET `/appointments/therapist`

#### ✅ Chatbot Routes
- POST `/chat/start`
- POST `/chat/message`
- GET `/chat/sessions/{sessionId}`

#### ❌ MISSING: Clinical Notes Routes
- GET/POST `/clinical-notes`
- GET/PUT/DELETE `/clinical-notes/{noteId}`
- POST `/clinical-notes/{noteId}/sign`
- POST `/clinical-notes/{noteId}/addendum`
- GET `/clinical-notes/therapist`
- GET `/clinical-notes/client`
- GET `/clinical-notes/appointment`
- GET `/clinical-notes/signed`
- GET `/clinical-notes/type`
- GET `/clinical-notes/diagnosis`

---

## Database Resources Audit

### Data Models from Prisma Schema

1. ✅ **Organization** - Multi-tenant support
2. ✅ **User** - Unified user model (therapists, clients, admins)
3. ✅ **TherapistProfile** - Therapist-specific data
4. ✅ **ClientProfile** - Client-specific data
5. ✅ **Appointment** - Appointment scheduling
6. ✅ **ClinicalNote** - Clinical documentation
7. ✅ **Review** - Therapist reviews

### Python CDK Database Configuration

- ✅ **RDS PostgreSQL** (db.t3.medium)
- ✅ **RDS Proxy** for connection pooling
- ✅ **VPC** with public, private, and isolated subnets
- ✅ **Security Groups** for Lambda and RDS
- ✅ **Secrets Manager** for database credentials
- ✅ **Multi-AZ** deployment for high availability
- ✅ **Automated backups** (7-day retention)
- ✅ **Storage autoscaling** (20GB → 100GB)
- ✅ **CloudWatch logs** enabled
- ❌ **DynamoDB Tables** (only for chatbot/websocket)
  - ChatSessionsTable
  - WebSocketConnectionsTable

### TypeScript CDK Database Configuration

- ✅ **DynamoDB Tables**:
  - patientsTable
  - doctorsTable
  - appointmentsTable
  - chatSessionsTable
  - websocketConnectionsTable
  - doctorBasicInfoTable
  - doctorProfileTable
  - consultationServicesTable
  - doctorAvailabilityTable

**⚠️ INCONSISTENCY**: TypeScript CDK uses DynamoDB while Python CDK uses RDS PostgreSQL

---

## Monitoring & Alarms Audit

### Python CDK Monitoring

#### ✅ RDS Alarms
- CPU Utilization (>80%)
- Database Connections (>80)
- Free Storage Space (<5GB)

#### ✅ Lambda Alarms (per function)
- Error count (>5 errors)
- Duration (>25 seconds)

#### ✅ API Gateway Alarms
- 4XX Errors (>50)
- 5XX Errors (>10)
- High Latency (>5 seconds)

#### ❌ MISSING Alarms for:
- Clinical Notes Lambda
- Therapist Search Lambda
- Therapists Lambda

### TypeScript CDK Monitoring

- ✅ Separate MonitoringStack exists
- ⚠️ Need to verify alarm coverage

---

## WebSocket API Audit

### Python CDK WebSocket

✅ **WebSocket API** configured with routes:
- `$connect`
- `$disconnect`
- `startChat`
- `sendMessage`

✅ **WebSocket Lambda** with:
- Bedrock permissions (amazon.nova-lite-v1:0)
- API Gateway Management permissions
- DynamoDB access (chat sessions, connections)

### TypeScript CDK WebSocket

✅ Similar configuration with WebSocket API and routes

---

## Security & IAM Audit

### Python CDK IAM

✅ **Lambda Role** with:
- CloudWatch Logs permissions
- RDS database connection (rds-db:connect)
- Secrets Manager access
- VPC networking (ENI management)
- DynamoDB access (chatbot tables)

✅ **WebSocket Lambda Role** with:
- CloudWatch Logs permissions
- Bedrock model invocation
- API Gateway Management
- DynamoDB access

### Missing IAM Permissions

❌ **Clinical Notes Lambda** - No role/permissions defined
❌ **Therapist Search Lambda** - No role/permissions defined

---

## Environment Variables Audit

### Common Environment Variables (Python CDK)

✅ All Lambda functions have:
- `DATABASE_URL` (RDS connection string)
- `RDS_PROXY_ENDPOINT`
- `DB_SECRET_ARN`
- `JWT_SECRET`
- `REGION`
- `NODE_ENV`
- `LOG_LEVEL`
- `SERVICE_NAME`

### Service-Specific Variables

✅ **Chatbot**:
- `CHAT_SESSIONS_TABLE`
- `OPENAI_API_KEY`
- `OPENAI_MODEL`
- `MAX_TOKENS`
- `TEMPERATURE`

✅ **WebSocket Chatbot**:
- `CHAT_SESSIONS_TABLE`
- `CONNECTIONS_TABLE`
- `BEDROCK_MODEL_ID`
- `MAX_TOKENS`
- `TEMPERATURE`

✅ **Therapist Aggregation**:
- `CACHE_TTL`
- `CACHE_MAX_ENTRIES`

---

## Recommendations

### Priority 1: CRITICAL (Must Fix Before Deployment)

1. **Add Clinical Notes Lambda to Python CDK**
   - Create Lambda function
   - Add CloudWatch log group
   - Configure VPC and security groups
   - Add all 10 API routes
   - Grant RDS and Secrets Manager permissions

2. **Add Therapist Search Lambda to Python CDK**
   - Create Lambda function
   - Add CloudWatch log group
   - Configure VPC and security groups
   - Add search API route
   - Grant RDS permissions

3. **Add Therapists Lambda to Python CDK** (if different from therapist-basic-info)
   - Clarify if "therapists" and "therapist-basic-info" are the same
   - If different, add separate Lambda function

### Priority 2: HIGH (Should Fix Soon)

4. **Add CloudWatch Alarms for Missing Lambdas**
   - Clinical Notes Lambda error and duration alarms
   - Therapist Search Lambda error and duration alarms

5. **Standardize Naming Conventions**
   - Python CDK uses: therapist-basic-info, therapist-profile, therapist-availability
   - SAM template uses: therapists, therapist-search, therapist-aggregation
   - TypeScript CDK uses: doctor-* naming
   - **Recommendation**: Align all to use "therapist" consistently

6. **Resolve Database Inconsistency**
   - Python CDK: RDS PostgreSQL (production-ready)
   - TypeScript CDK: DynamoDB (different data model)
   - **Recommendation**: Deprecate TypeScript CDK or update to use RDS

### Priority 3: MEDIUM (Nice to Have)

7. **Add Missing API Routes to TypeScript CDK**
   - Clinical notes routes
   - Therapist search routes

8. **Enhance Monitoring**
   - Add custom metrics for business KPIs
   - Add dashboard for operational visibility
   - Add SNS topics for alarm notifications

9. **Add Missing Resources**
   - S3 buckets for file storage (profile photos, documents)
   - CloudFront distribution for static assets
   - SES for email notifications
   - SNS for SMS notifications
   - EventBridge for scheduled tasks

### Priority 4: LOW (Future Enhancements)

10. **Add CI/CD Pipeline**
    - CodePipeline for automated deployments
    - CodeBuild for Lambda builds
    - Automated testing before deployment

11. **Add Backup and Disaster Recovery**
    - Automated RDS snapshots
    - Cross-region replication
    - Disaster recovery runbooks

12. **Add Cost Optimization**
    - Lambda reserved concurrency
    - RDS reserved instances
    - S3 lifecycle policies

---

## Action Items Summary

### Immediate Actions Required

- [ ] Add Clinical Notes Lambda function to Python CDK
- [ ] Add Clinical Notes API routes (10 routes)
- [ ] Add Therapist Search Lambda function to Python CDK
- [ ] Add Therapist Search API route
- [ ] Add CloudWatch alarms for new Lambda functions
- [ ] Verify Therapists vs Therapist-Basic-Info naming
- [ ] Test all API endpoints after deployment
- [ ] Update documentation with correct API endpoints

### Follow-up Actions

- [ ] Decide on primary CDK implementation (Python vs TypeScript)
- [ ] Standardize naming conventions across all templates
- [ ] Add comprehensive monitoring dashboard
- [ ] Set up SNS notifications for critical alarms
- [ ] Document deployment procedures
- [ ] Create runbooks for common operational tasks

---

## Conclusion

The Python CDK template is **mostly complete** but is **missing critical Lambda functions**:
1. Clinical Notes Lambda (HIGH PRIORITY)
2. Therapist Search Lambda (MEDIUM PRIORITY)

These must be added before production deployment to ensure all application features work correctly.

The infrastructure is well-designed with:
- ✅ RDS PostgreSQL with Multi-AZ
- ✅ RDS Proxy for connection pooling
- ✅ Proper VPC and security group configuration
- ✅ Comprehensive CloudWatch monitoring
- ✅ WebSocket support for real-time features

However, the missing Lambda functions will cause API failures for clinical notes and search functionality.
