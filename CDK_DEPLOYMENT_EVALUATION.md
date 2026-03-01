# CDK Deployment Evaluation and Action Plan

## Executive Summary

This document provides a comprehensive evaluation of the CDK infrastructure template and outlines the steps needed to deploy it to AWS and verify endpoint functionality.

**Status**: ⚠️ **NOT READY FOR DEPLOYMENT** - Critical issues identified

---

## 1. Infrastructure Overview

### Resources Defined in CDK Stack

#### Networking (VPC)
- ✅ VPC with 3 subnet types (Public, Private with NAT, Isolated)
- ✅ 2 Availability Zones for high availability
- ✅ 1 NAT Gateway for Lambda internet access
- ✅ Security Groups for RDS and Lambda

#### Database (RDS PostgreSQL)
- ✅ RDS PostgreSQL 15.4 instance (db.t3.micro)
- ✅ Multi-AZ deployment for high availability
- ✅ RDS Proxy for connection pooling
- ✅ Secrets Manager for credentials
- ✅ 20 GB storage with autoscaling to 100 GB
- ✅ 7-day backup retention
- ✅ Deletion protection enabled
- ✅ CloudWatch logs enabled

#### DynamoDB Tables (Chatbot/WebSocket only)
- ✅ ChatSessionsTable (for chatbot functionality)
- ✅ WebSocketConnectionsTable (for WebSocket connections)

#### Lambda Functions (12 total)
1. ✅ clients
2. ❌ therapist-basic-info (MISSING - referenced but doesn't exist)
3. ✅ therapist-profile
4. ✅ consultation-services
5. ✅ therapist-availability
6. ✅ therapist-aggregation
7. ✅ therapist-search
8. ✅ therapists
9. ✅ appointments
10. ✅ clinical-notes
11. ✅ chatbot
12. ✅ chatbot-websocket

#### API Gateway
- ✅ HTTP API with CORS configuration
- ✅ WebSocket API for real-time chatbot
- ✅ Multiple routes configured for all endpoints

#### CloudWatch Monitoring
- ✅ Log Groups for all Lambda functions
- ✅ CloudWatch Alarms for:
  - RDS CPU, Connections, Storage
  - Lambda Errors and Duration
  - API Gateway 4XX/5XX errors
  - API Gateway Latency

---

## 2. Critical Issues Identified

### 🔴 BLOCKER: Missing Lambda Function

**Issue**: CDK references `therapist-basic-info` Lambda but the directory doesn't exist

**Location**: 
- `backend_stack.py` line 351: `code=_lambda.Code.from_asset("../src/lambdas/therapist-basic-info")`

**Impact**: CDK deployment will fail when trying to package this Lambda

**Resolution Options**:
1. **Option A**: Create the missing Lambda function
2. **Option B**: Remove references from CDK stack (if not needed)
3. **Option C**: Use `therapists` Lambda instead (consolidate functionality)

**Recommended**: Option C - Remove therapist-basic-info and use therapists Lambda

---

### ⚠️ WARNING: Missing dist/ Folder

**Issue**: `consultation-services` Lambda is missing `dist/` folder

**Location**: `backend-initial/src/lambdas/consultation-services/`

**Impact**: Lambda deployment will fail

**Resolution**: Build the Lambda function before deployment
```bash
cd backend-initial/src/lambdas/consultation-services
npm install
npm run build
```

---

### ⚠️ Configuration Issues

#### 1. Hardcoded JWT Secret
**Location**: All Lambda environment variables
```python
"JWT_SECRET": "your-super-secret-jwt-key-change-in-production"
```
**Risk**: Security vulnerability
**Resolution**: Use Secrets Manager or environment variable

#### 2. Missing OpenAI API Key
**Location**: Chatbot Lambda environment
```python
"OPENAI_API_KEY": "your-openai-api-key-here"
```
**Resolution**: Add to Secrets Manager and reference

#### 3. Lambda Role Permission Issue
**Location**: Line 186 in backend_stack.py
```python
resources=[db_credentials.secret_arn]
```
**Issue**: `db_credentials` is referenced before it's defined (line 218)
**Impact**: Python execution error
**Resolution**: Move Secrets Manager creation before Lambda role

---

## 3. Pre-Deployment Checklist

### Prerequisites

- [ ] AWS CLI installed and configured
  ```bash
  aws --version
  aws configure
  aws sts get-caller-identity
  ```

- [ ] AWS CDK CLI installed
  ```bash
  npm install -g aws-cdk
  cdk --version
  ```

- [ ] Python 3.9+ with venv
  ```bash
  python3 --version
  ```

- [ ] Node.js 18+ for Lambda functions
  ```bash
  node --version
  npm --version
  ```

### Code Fixes Required

#### Fix 1: Remove therapist-basic-info Lambda

**File**: `backend-initial/cdk/backend_stack.py`

**Changes**:
1. Remove lines 283-291 (Log Group)
2. Remove lines 348-374 (Lambda Function)
3. Remove lines 656-661 (Integration)
4. Remove lines 1024-1034 (Routes)
5. Remove line 1453 (Output)

#### Fix 2: Reorder Secrets Manager Creation

**File**: `backend-initial/cdk/backend_stack.py`

**Change**: Move lines 218-228 (db_credentials creation) to before line 150 (Lambda role creation)

#### Fix 3: Build Missing Lambda

```bash
cd backend-initial/src/lambdas/consultation-services
npm install
npm run build
```

#### Fix 4: Update Secrets

Create a `.env` file or use AWS Secrets Manager:
```bash
# Create JWT secret
aws secretsmanager create-secret \
  --name telehealth/jwt-secret \
  --secret-string "$(openssl rand -base64 32)"

# Create OpenAI API key (if using OpenAI)
aws secretsmanager create-secret \
  --name telehealth/openai-api-key \
  --secret-string "your-actual-openai-key"
```

---

## 4. Deployment Steps

### Step 1: Fix Code Issues

Apply all fixes from Section 3 above.

### Step 2: Build All Lambda Functions

```bash
cd backend-initial/src/lambdas

# Build each Lambda
for dir in appointments chatbot chatbot-websocket clients clinical-notes \
           consultation-services therapist-aggregation therapist-availability \
           therapist-profile therapist-search therapists; do
  echo "Building $dir..."
  cd "$dir"
  if [ -f "package.json" ]; then
    npm install
    npm run build
  fi
  cd ..
done
```

### Step 3: Setup CDK Environment

```bash
cd backend-initial/cdk

# Create virtual environment
python3 -m venv venv
source venv/bin/activate

# Install dependencies
pip install -r requirements.txt
```

### Step 4: Bootstrap CDK (First Time Only)

```bash
# Get your AWS account ID
ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)
REGION=$(aws configure get region)

# Bootstrap CDK
cdk bootstrap aws://$ACCOUNT_ID/$REGION
```

### Step 5: Synthesize and Review

```bash
# Generate CloudFormation template
cdk synth

# Review the template
cat cdk.out/TelehealthBackend-dev.template.json | jq .
```

### Step 6: Deploy

```bash
# Deploy with confirmation
cdk deploy

# Or deploy without confirmation
cdk deploy --require-approval never

# Save outputs to file
cdk deploy --outputs-file outputs.json
```

---

## 5. Post-Deployment Verification

### Step 1: Verify Stack Deployment

```bash
# Check stack status
aws cloudformation describe-stacks \
  --stack-name TelehealthBackend-dev \
  --query 'Stacks[0].StackStatus'

# Expected output: "CREATE_COMPLETE"
```

### Step 2: Get API Endpoints

```bash
# Get HTTP API URL
API_URL=$(aws cloudformation describe-stacks \
  --stack-name TelehealthBackend-dev \
  --query 'Stacks[0].Outputs[?OutputKey==`ApiUrl`].OutputValue' \
  --output text)

echo "HTTP API URL: $API_URL"

# Get WebSocket API URL
WS_URL=$(aws cloudformation describe-stacks \
  --stack-name TelehealthBackend-dev \
  --query 'Stacks[0].Outputs[?OutputKey==`WebSocketApiUrl`].OutputValue' \
  --output text)

echo "WebSocket API URL: $WS_URL"
```

### Step 3: Get RDS Connection Info

```bash
# Get RDS Proxy endpoint
RDS_PROXY=$(aws cloudformation describe-stacks \
  --stack-name TelehealthBackend-dev \
  --query 'Stacks[0].Outputs[?OutputKey==`RDSProxyEndpoint`].OutputValue' \
  --output text)

echo "RDS Proxy Endpoint: $RDS_PROXY"

# Get database credentials secret ARN
SECRET_ARN=$(aws cloudformation describe-stacks \
  --stack-name TelehealthBackend-dev \
  --query 'Stacks[0].Outputs[?OutputKey==`DBSecretArn`].OutputValue' \
  --output text)

# Retrieve database password
DB_PASSWORD=$(aws secretsmanager get-secret-value \
  --secret-id "$SECRET_ARN" \
  --query SecretString --output text | jq -r .password)

echo "Database Password: $DB_PASSWORD"
```

### Step 4: Initialize Database Schema

```bash
cd backend-initial

# Set DATABASE_URL
export DATABASE_URL="postgresql://postgres:$DB_PASSWORD@$RDS_PROXY:5432/bedrockhealth"

# Run Prisma migrations
npx prisma migrate deploy

# Seed database (optional)
npx prisma db seed
```

### Step 5: Test API Endpoints

Create a test script `test-endpoints.sh`:

```bash
#!/bin/bash

API_URL="$1"

echo "Testing API Endpoints..."
echo "========================"

# Test 1: GET /therapists
echo -e "\n1. GET /therapists"
curl -s -X GET "$API_URL/therapists" | jq .

# Test 2: GET /clients
echo -e "\n2. GET /clients"
curl -s -X GET "$API_URL/clients" | jq .

# Test 3: GET /appointments
echo -e "\n3. GET /appointments"
curl -s -X GET "$API_URL/appointments" | jq .

# Test 4: POST /clients (create client)
echo -e "\n4. POST /clients"
curl -s -X POST "$API_URL/clients" \
  -H "Content-Type: application/json" \
  -d '{
    "email": "test@example.com",
    "firstName": "Test",
    "lastName": "User",
    "phoneNumber": "+1234567890"
  }' | jq .

# Test 5: GET /therapists/search
echo -e "\n5. GET /therapists/search"
curl -s -X GET "$API_URL/therapists/search?specialization=anxiety" | jq .

# Test 6: GET /clinical-notes
echo -e "\n6. GET /clinical-notes"
curl -s -X GET "$API_URL/clinical-notes" | jq .

# Test 7: POST /chat/start (chatbot)
echo -e "\n7. POST /chat/start"
curl -s -X POST "$API_URL/chat/start" \
  -H "Content-Type: application/json" \
  -d '{
    "userId": "test-user-123",
    "userName": "Test User"
  }' | jq .

echo -e "\n========================"
echo "Testing complete!"
```

Run the tests:
```bash
chmod +x test-endpoints.sh
./test-endpoints.sh "$API_URL"
```

### Step 6: Test WebSocket Connection

Create a WebSocket test script `test-websocket.js`:

```javascript
const WebSocket = require('ws');

const WS_URL = process.argv[2];

if (!WS_URL) {
  console.error('Usage: node test-websocket.js <websocket-url>');
  process.exit(1);
}

const ws = new WebSocket(WS_URL);

ws.on('open', () => {
  console.log('✅ WebSocket connected');
  
  // Start chat
  ws.send(JSON.stringify({
    action: 'startChat',
    userId: 'test-user-123',
    userName: 'Test User'
  }));
});

ws.on('message', (data) => {
  console.log('📨 Received:', data.toString());
  
  // Send a test message
  setTimeout(() => {
    ws.send(JSON.stringify({
      action: 'sendMessage',
      message: 'Hello, chatbot!'
    }));
  }, 1000);
});

ws.on('error', (error) => {
  console.error('❌ WebSocket error:', error);
});

ws.on('close', () => {
  console.log('🔌 WebSocket disconnected');
});

// Close after 10 seconds
setTimeout(() => {
  ws.close();
  process.exit(0);
}, 10000);
```

Run the test:
```bash
npm install ws
node test-websocket.js "$WS_URL"
```

### Step 7: Monitor CloudWatch Logs

```bash
# Tail logs for a specific Lambda
aws logs tail /aws/lambda/therapists --follow

# Check for errors
aws logs filter-log-events \
  --log-group-name /aws/lambda/therapists \
  --filter-pattern "ERROR" \
  --max-items 20
```

### Step 8: Check CloudWatch Alarms

```bash
# List all alarms
aws cloudwatch describe-alarms \
  --alarm-name-prefix TelehealthRDS

# Check if any alarms are in ALARM state
aws cloudwatch describe-alarms \
  --state-value ALARM
```

---

## 6. Endpoint Testing Matrix

| Endpoint | Method | Expected Status | Test Command |
|----------|--------|----------------|--------------|
| `/clients` | GET | 200 | `curl -X GET $API_URL/clients` |
| `/clients` | POST | 201 | `curl -X POST $API_URL/clients -d '{...}'` |
| `/therapists` | GET | 200 | `curl -X GET $API_URL/therapists` |
| `/therapists/search` | GET | 200 | `curl -X GET $API_URL/therapists/search` |
| `/appointments` | GET | 200 | `curl -X GET $API_URL/appointments` |
| `/appointments` | POST | 201 | `curl -X POST $API_URL/appointments -d '{...}'` |
| `/clinical-notes` | GET | 200 | `curl -X GET $API_URL/clinical-notes` |
| `/chat/start` | POST | 200 | `curl -X POST $API_URL/chat/start -d '{...}'` |
| WebSocket `/` | CONNECT | 101 | Use WebSocket client |

---

## 7. Cost Estimation

### Monthly Costs (Estimated)

| Service | Configuration | Monthly Cost |
|---------|--------------|--------------|
| RDS PostgreSQL | db.t3.micro, Multi-AZ | ~$30 |
| Lambda | 12 functions, 1M requests | ~$10 |
| API Gateway | HTTP + WebSocket, 1M requests | ~$2 |
| CloudWatch | Logs + Alarms | ~$5 |
| VPC | NAT Gateway | ~$32 |
| DynamoDB | 2 tables, on-demand | ~$2 |
| Secrets Manager | 2 secrets | ~$1 |
| **Total** | | **~$82/month** |

### Cost Optimization Tips

1. **Development Environment**: Use Single-AZ RDS (saves ~$15/month)
2. **Remove NAT Gateway**: If Lambda doesn't need internet (saves ~$32/month)
3. **Reduce Log Retention**: Change from 1 month to 1 week (saves ~$2/month)

---

## 8. Troubleshooting Guide

### Issue: CDK Deployment Fails

**Error**: "Cannot find module 'dist/handler'"

**Solution**:
```bash
# Build all Lambda functions
cd backend-initial/src/lambdas
for dir in */; do
  cd "$dir"
  npm install && npm run build
  cd ..
done
```

### Issue: Lambda Can't Connect to RDS

**Error**: "Connection timeout"

**Checklist**:
- [ ] Lambda is in correct VPC subnets (Private with NAT)
- [ ] Security group allows Lambda → RDS on port 5432
- [ ] RDS Proxy endpoint is correct
- [ ] Database credentials are correct

**Debug**:
```bash
# Check Lambda VPC configuration
aws lambda get-function-configuration \
  --function-name dev-therapists \
  --query 'VpcConfig'

# Check security group rules
aws ec2 describe-security-groups \
  --group-ids <lambda-sg-id>
```

### Issue: API Returns 502 Bad Gateway

**Possible Causes**:
1. Lambda function error
2. Lambda timeout
3. Lambda out of memory

**Debug**:
```bash
# Check Lambda logs
aws logs tail /aws/lambda/therapists --follow

# Check Lambda metrics
aws cloudwatch get-metric-statistics \
  --namespace AWS/Lambda \
  --metric-name Errors \
  --dimensions Name=FunctionName,Value=dev-therapists \
  --start-time $(date -u -d '1 hour ago' +%Y-%m-%dT%H:%M:%S) \
  --end-time $(date -u +%Y-%m-%dT%H:%M:%S) \
  --period 300 \
  --statistics Sum
```

### Issue: High RDS CPU Usage

**Solution**:
1. Check slow queries in CloudWatch Logs
2. Add database indexes
3. Upgrade to larger instance (db.t3.small)

```bash
# Check RDS metrics
aws cloudwatch get-metric-statistics \
  --namespace AWS/RDS \
  --metric-name CPUUtilization \
  --dimensions Name=DBInstanceIdentifier,Value=<instance-id> \
  --start-time $(date -u -d '1 hour ago' +%Y-%m-%dT%H:%M:%S) \
  --end-time $(date -u +%Y-%m-%dT%H:%M:%S) \
  --period 300 \
  --statistics Average
```

---

## 9. Rollback Plan

### If Deployment Fails

```bash
# Destroy the stack
cdk destroy

# Or use CloudFormation
aws cloudformation delete-stack \
  --stack-name TelehealthBackend-dev

# Wait for deletion
aws cloudformation wait stack-delete-complete \
  --stack-name TelehealthBackend-dev
```

### If Deployment Succeeds but Has Issues

```bash
# Rollback to previous version
aws cloudformation cancel-update-stack \
  --stack-name TelehealthBackend-dev

# Or update with previous template
cdk deploy --previous-parameters
```

---

## 10. Next Steps After Deployment

1. **Security Hardening**
   - [ ] Rotate database credentials
   - [ ] Enable MFA for AWS account
   - [ ] Set up CloudTrail for audit logging
   - [ ] Configure WAF for API Gateway

2. **Monitoring Setup**
   - [ ] Create CloudWatch Dashboard
   - [ ] Set up SNS topics for alarms
   - [ ] Configure email notifications

3. **CI/CD Integration**
   - [ ] Set up GitHub Actions for automated deployment
   - [ ] Configure staging environment
   - [ ] Implement blue-green deployment

4. **Performance Optimization**
   - [ ] Enable API Gateway caching
   - [ ] Implement Lambda reserved concurrency
   - [ ] Add ElastiCache for session management

5. **Documentation**
   - [ ] Document API endpoints (OpenAPI/Swagger)
   - [ ] Create runbooks for common issues
   - [ ] Document database schema

---

## 11. Summary

### Current Status
- ❌ **NOT READY** for deployment due to critical issues
- 🔧 **Fixes Required**: 4 critical issues identified
- ⏱️ **Estimated Fix Time**: 2-3 hours

### Deployment Readiness Checklist
- [ ] Fix missing therapist-basic-info Lambda
- [ ] Fix Secrets Manager ordering issue
- [ ] Build consultation-services Lambda
- [ ] Update JWT and OpenAI secrets
- [ ] Test all Lambda functions locally
- [ ] Run CDK synth successfully
- [ ] Deploy to AWS
- [ ] Verify all endpoints
- [ ] Monitor CloudWatch metrics

### Recommended Action Plan
1. **Immediate**: Fix code issues (Section 3)
2. **Short-term**: Deploy to development environment
3. **Medium-term**: Set up monitoring and alerts
4. **Long-term**: Implement CI/CD and security hardening

---

**Document Version**: 1.0  
**Last Updated**: 2026-02-28  
**Author**: Kiro AI Assistant
