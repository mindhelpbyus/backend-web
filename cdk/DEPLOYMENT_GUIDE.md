# CDK Deployment Guide

## Prerequisites

Before deploying, ensure you have:

1. **AWS CLI installed and configured**
   ```bash
   aws --version
   aws configure
   ```

2. **AWS CDK CLI installed**
   ```bash
   npm install -g aws-cdk
   cdk --version
   ```

3. **Python 3.9+ installed**
   ```bash
   python3 --version
   ```

4. **AWS Account credentials configured**
   - Access Key ID
   - Secret Access Key
   - Default region (e.g., us-east-1)

5. **Lambda functions built**
   - All Lambda functions should have `dist/` folders
   - ✅ Already verified - all functions have dist folders

---

## Quick Start Deployment

### Step 1: Set up Python Virtual Environment

```bash
cd backend-initial/cdk

# Create virtual environment
python3 -m venv venv

# Activate virtual environment
# On macOS/Linux:
source venv/bin/activate
# On Windows:
# venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt
```

### Step 2: Configure AWS Credentials

```bash
# Check current AWS configuration
aws sts get-caller-identity

# If not configured, run:
aws configure
# Enter:
# - AWS Access Key ID
# - AWS Secret Access Key
# - Default region (e.g., us-east-1)
# - Default output format (json)
```

### Step 3: Bootstrap CDK (First Time Only)

```bash
# Bootstrap your AWS account for CDK
cdk bootstrap

# Or specify region explicitly:
cdk bootstrap aws://ACCOUNT-ID/REGION
```

### Step 4: Synthesize CloudFormation Template

```bash
# Generate CloudFormation template
cdk synth

# This will create cdk.out/ directory with the template
```

### Step 5: Deploy the Stack

```bash
# Deploy to AWS
cdk deploy

# Or deploy with auto-approval (no confirmation prompts)
cdk deploy --require-approval never

# Or deploy to specific stage
STAGE=dev cdk deploy
```

---

## Deployment Commands Reference

### Basic Commands

```bash
# List all stacks
cdk list

# Show differences between deployed and local
cdk diff

# Synthesize CloudFormation template
cdk synth

# Deploy stack
cdk deploy

# Destroy stack (delete all resources)
cdk destroy
```

### Advanced Commands

```bash
# Deploy with specific profile
cdk deploy --profile my-aws-profile

# Deploy with specific region
CDK_DEFAULT_REGION=us-west-2 cdk deploy

# Deploy with environment variables
STAGE=prod cdk deploy

# Deploy with outputs to file
cdk deploy --outputs-file outputs.json

# Deploy with verbose logging
cdk deploy --verbose

# Deploy without confirmation
cdk deploy --require-approval never
```

---

## Environment Configuration

### Environment Variables

Set these before deployment:

```bash
# Required
export CDK_DEFAULT_REGION=us-east-1
export CDK_DEFAULT_ACCOUNT=123456789012

# Optional
export STAGE=dev  # dev, staging, prod
```

### Stage-Specific Deployments

```bash
# Development
STAGE=dev cdk deploy

# Staging
STAGE=staging cdk deploy

# Production
STAGE=prod cdk deploy
```

---

## Post-Deployment Steps

### 1. Verify Deployment

```bash
# Check CloudFormation stack status
aws cloudformation describe-stacks \
  --stack-name TelehealthBackend-dev \
  --query 'Stacks[0].StackStatus'

# List all resources in the stack
aws cloudformation list-stack-resources \
  --stack-name TelehealthBackend-dev
```

### 2. Get Stack Outputs

```bash
# Get all outputs
aws cloudformation describe-stacks \
  --stack-name TelehealthBackend-dev \
  --query 'Stacks[0].Outputs'

# Or use CDK outputs file
cat cdk.out/outputs.json
```

### 3. Test API Endpoints

```bash
# Get API URL from outputs
API_URL=$(aws cloudformation describe-stacks \
  --stack-name TelehealthBackend-dev \
  --query 'Stacks[0].Outputs[?OutputKey==`ApiUrl`].OutputValue' \
  --output text)

echo "API URL: $API_URL"

# Test health endpoint (if available)
curl $API_URL/health
```

### 4. Initialize Database

```bash
# Get RDS endpoint
RDS_ENDPOINT=$(aws cloudformation describe-stacks \
  --stack-name TelehealthBackend-dev \
  --query 'Stacks[0].Outputs[?OutputKey==`RDSProxyEndpoint`].OutputValue' \
  --output text)

echo "RDS Endpoint: $RDS_ENDPOINT"

# Run Prisma migrations (from backend-initial directory)
cd ..
DATABASE_URL="postgresql://postgres:PASSWORD@$RDS_ENDPOINT:5432/bedrockhealth" \
  npx prisma migrate deploy
```

### 5. Verify Lambda Functions

```bash
# List all Lambda functions
aws lambda list-functions \
  --query 'Functions[?starts_with(FunctionName, `dev-`)].FunctionName'

# Test a Lambda function
aws lambda invoke \
  --function-name dev-clients \
  --payload '{"httpMethod":"GET","path":"/clients"}' \
  response.json

cat response.json
```

---

## Troubleshooting

### Issue: CDK Bootstrap Failed

**Error**: "This stack requires bootstrapping"

**Solution**:
```bash
cdk bootstrap aws://ACCOUNT-ID/REGION
```

### Issue: Insufficient Permissions

**Error**: "User is not authorized to perform..."

**Solution**:
- Ensure your IAM user has AdministratorAccess or required permissions
- Check AWS credentials: `aws sts get-caller-identity`

### Issue: Lambda Build Failed

**Error**: "Cannot find module 'dist/handler'"

**Solution**:
```bash
# Build all Lambda functions
cd backend-initial/src/lambdas

# Build each function
for dir in */; do
  cd "$dir"
  if [ -f "package.json" ]; then
    npm install
    npm run build
  fi
  cd ..
done
```

### Issue: RDS Connection Failed

**Error**: "Could not connect to database"

**Solution**:
- Lambda functions are in VPC - check security groups
- Verify RDS Proxy endpoint is correct
- Check database credentials in Secrets Manager
- Ensure NAT Gateway is working for internet access

### Issue: Stack Rollback

**Error**: "Stack rolled back due to failure"

**Solution**:
```bash
# Check CloudFormation events
aws cloudformation describe-stack-events \
  --stack-name TelehealthBackend-dev \
  --max-items 20

# Delete failed stack and retry
cdk destroy
cdk deploy
```

### Issue: Resource Limit Exceeded

**Error**: "LimitExceeded: Cannot create more..."

**Solution**:
- Check AWS service quotas
- Request limit increase in AWS Console
- Or deploy to different region

---

## Cost Estimation

### Expected Monthly Costs (db.t3.micro)

| Service | Configuration | Estimated Cost |
|---------|--------------|----------------|
| RDS PostgreSQL | db.t3.micro, Multi-AZ | ~$30/month |
| Lambda | 12 functions, 1M requests | ~$5-10/month |
| API Gateway | HTTP API, 1M requests | ~$1/month |
| CloudWatch | Logs + Alarms | ~$5/month |
| VPC | NAT Gateway | ~$32/month |
| DynamoDB | 2 tables, on-demand | ~$1-5/month |
| Secrets Manager | 1 secret | ~$0.40/month |
| **Total** | | **~$75-85/month** |

### Cost Optimization

To reduce costs:

1. **Use Single-AZ RDS** (dev/test only)
   - Saves ~50% on RDS costs (~$15/month)

2. **Remove NAT Gateway** (if Lambda doesn't need internet)
   - Saves ~$32/month
   - Note: Lambda won't be able to access internet

3. **Reduce CloudWatch Log Retention**
   - Change from 1 month to 1 week
   - Saves ~$2-3/month

4. **Use Smaller Storage**
   - Reduce max_allocated_storage to 50 GB
   - Saves ~$1-2/month

---

## Monitoring After Deployment

### CloudWatch Dashboards

```bash
# View Lambda metrics
aws cloudwatch get-metric-statistics \
  --namespace AWS/Lambda \
  --metric-name Invocations \
  --dimensions Name=FunctionName,Value=dev-clients \
  --start-time 2024-01-01T00:00:00Z \
  --end-time 2024-01-02T00:00:00Z \
  --period 3600 \
  --statistics Sum
```

### CloudWatch Alarms

```bash
# List all alarms
aws cloudwatch describe-alarms \
  --alarm-name-prefix TelehealthRDS

# Check alarm state
aws cloudwatch describe-alarms \
  --state-value ALARM
```

### RDS Monitoring

```bash
# Get RDS metrics
aws cloudwatch get-metric-statistics \
  --namespace AWS/RDS \
  --metric-name CPUUtilization \
  --dimensions Name=DBInstanceIdentifier,Value=telehealth-rds \
  --start-time 2024-01-01T00:00:00Z \
  --end-time 2024-01-02T00:00:00Z \
  --period 3600 \
  --statistics Average
```

---

## Updating the Stack

### Making Changes

1. **Modify CDK code** in `backend_stack.py`
2. **Synthesize** to see changes: `cdk diff`
3. **Deploy** changes: `cdk deploy`

### Example: Upgrade RDS Instance

```python
# In backend_stack.py, change:
instance_type=ec2.InstanceType.of(
    ec2.InstanceClass.BURSTABLE3,
    ec2.InstanceSize.SMALL  # Changed from MICRO
)

# Then deploy
cdk deploy
```

**Note**: Some changes require resource replacement (downtime)

---

## Rollback

### Rollback to Previous Version

```bash
# List stack versions
aws cloudformation list-stack-resources \
  --stack-name TelehealthBackend-dev

# Rollback via CloudFormation Console
# Or destroy and redeploy previous version
cdk destroy
git checkout <previous-commit>
cdk deploy
```

---

## Cleanup / Destroy Stack

### Delete All Resources

```bash
# Destroy the stack
cdk destroy

# Confirm deletion when prompted
# This will delete:
# - All Lambda functions
# - API Gateway
# - RDS instance (snapshot will be created)
# - VPC and networking
# - CloudWatch logs and alarms
# - DynamoDB tables
# - Secrets Manager secrets
```

### Manual Cleanup (if needed)

```bash
# Delete CloudFormation stack
aws cloudformation delete-stack \
  --stack-name TelehealthBackend-dev

# Wait for deletion
aws cloudformation wait stack-delete-complete \
  --stack-name TelehealthBackend-dev
```

---

## Security Best Practices

### 1. Use Secrets Manager for Sensitive Data

```bash
# Update JWT secret in Secrets Manager
aws secretsmanager create-secret \
  --name telehealth/jwt-secret \
  --secret-string "your-secure-jwt-secret"

# Update Lambda environment to reference secret
```

### 2. Enable MFA for AWS Account

### 3. Use IAM Roles (not IAM Users) for CI/CD

### 4. Enable CloudTrail for Audit Logging

### 5. Rotate Database Credentials Regularly

```bash
# Rotate RDS credentials
aws secretsmanager rotate-secret \
  --secret-id telehealth/rds/credentials
```

---

## CI/CD Integration

### GitHub Actions Example

```yaml
name: Deploy CDK

on:
  push:
    branches: [main]

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v2
      
      - name: Configure AWS Credentials
        uses: aws-actions/configure-aws-credentials@v1
        with:
          aws-access-key-id: ${{ secrets.AWS_ACCESS_KEY_ID }}
          aws-secret-access-key: ${{ secrets.AWS_SECRET_ACCESS_KEY }}
          aws-region: us-east-1
      
      - name: Install CDK
        run: npm install -g aws-cdk
      
      - name: Install Python Dependencies
        run: |
          cd backend-initial/cdk
          pip install -r requirements.txt
      
      - name: Deploy CDK
        run: |
          cd backend-initial/cdk
          cdk deploy --require-approval never
```

---

## Support & Resources

- [AWS CDK Documentation](https://docs.aws.amazon.com/cdk/)
- [AWS CDK Python Reference](https://docs.aws.amazon.com/cdk/api/v2/python/)
- [AWS CloudFormation Documentation](https://docs.aws.amazon.com/cloudformation/)
- [Troubleshooting CDK](https://docs.aws.amazon.com/cdk/v2/guide/troubleshooting.html)

---

## Quick Reference Commands

```bash
# Setup
python3 -m venv venv && source venv/bin/activate
pip install -r requirements.txt
cdk bootstrap

# Deploy
cdk synth
cdk diff
cdk deploy

# Monitor
aws cloudformation describe-stacks --stack-name TelehealthBackend-dev
aws lambda list-functions

# Cleanup
cdk destroy
```
