# AWS Deployment Guide

This comprehensive guide covers deploying the Telehealth API to AWS using CDK infrastructure as code, with environment parity validation and comprehensive monitoring.

## Table of Contents

1. [Prerequisites](#prerequisites)
2. [Quick Deployment](#quick-deployment)
3. [Environment Configuration](#environment-configuration)
4. [Deployment Process](#deployment-process)
5. [Environment Parity](#environment-parity)
6. [Monitoring and Health Checks](#monitoring-and-health-checks)
7. [Troubleshooting](#troubleshooting)
8. [Best Practices](#best-practices)

## Prerequisites

### Required Software

1. **Node.js** (version 18 or later)
   ```bash
   node --version  # Should be 18.x or higher
   ```

2. **npm** (comes with Node.js)
   ```bash
   npm --version
   ```

3. **AWS CLI** (version 2 recommended)
   ```bash
   aws --version
   aws configure list  # Verify credentials are configured
   ```

4. **AWS CDK** (installed globally)
   ```bash
   npm install -g aws-cdk
   cdk --version  # Should be 2.114.1 or compatible
   ```

### AWS Account Setup

1. **AWS Account**: Ensure you have an AWS account with appropriate permissions
2. **IAM Permissions**: Your AWS credentials should have permissions for:
   - CloudFormation (full access)
   - DynamoDB (full access)
   - Lambda (full access)
   - API Gateway (full access)
   - IAM (create/manage roles and policies)
   - CloudWatch (create/manage logs, alarms, dashboards)
   - SNS (create/manage topics and subscriptions)

3. **AWS Region**: Choose your deployment region (default: us-east-1)

## Quick Deployment

### 1. Install Dependencies

```bash
# Install main project dependencies
npm install

# Install CDK infrastructure dependencies
cd infrastructure
npm install
cd ..
```

### 2. Build Lambda Functions

```bash
# Build all Lambda functions
npm run build
```

### 3. Validate Configuration

```bash
# Validate environment parity between SAM and CDK
npm run validate:parity

# Validate CDK deployment without deploying
npm run deploy:validate
```

### 4. Deploy to Development

```bash
# Deploy to development environment
npm run deploy:dev
```

### 5. Run Health Checks

```bash
# Run health checks on deployed API
./scripts/health-check.sh dev
```

## Environment Configuration

### Supported Environments

| Environment | Purpose | Configuration |
|-------------|---------|---------------|
| `dev` | Development | Cost-optimized, relaxed monitoring |
| `staging` | Pre-production | Production-like, enhanced monitoring |
| `prod` | Production | High availability, strict monitoring |

### Environment-Specific Settings

#### Development (`dev`)
- **DynamoDB**: Pay-per-request, 14-day log retention
- **Lambda**: 512MB memory, 30s timeout, basic logging
- **Monitoring**: Relaxed thresholds, no email alerts
- **Security**: Permissive CORS, no WAF

#### Staging (`staging`)
- **DynamoDB**: Pay-per-request, point-in-time recovery
- **Lambda**: 512MB memory, X-Ray tracing enabled
- **Monitoring**: Production-like thresholds
- **Security**: WAF enabled, restricted CORS

#### Production (`prod`)
- **DynamoDB**: Point-in-time recovery, 90-day retention
- **Lambda**: 1024MB memory, X-Ray tracing, enhanced monitoring
- **Monitoring**: Strict thresholds, email notifications
- **Security**: WAF enabled, strict CORS, enhanced logging

### Configuration Files

Environment configurations are defined in `infrastructure/config/environment.ts`:

```typescript
export const environmentConfig = {
  dev: {
    dynamodb: {
      billingMode: 'PAY_PER_REQUEST',
      pointInTimeRecovery: false,
      removalPolicy: 'DESTROY'
    },
    lambda: {
      memorySize: 512,
      timeout: 30,
      logRetention: 14,
      tracingConfig: 'PassThrough'
    },
    monitoring: {
      errorThreshold: 10,
      latencyThreshold: 5000,
      enableAlerts: false
    }
  },
  // ... staging and prod configurations
};
```

## Deployment Process

### Method 1: Using npm Scripts (Recommended)

```bash
# Deploy to specific environments
npm run deploy:dev      # Development
npm run deploy:staging  # Staging
npm run deploy:prod     # Production

# Validate before deployment
npm run deploy:validate
```

### Method 2: Using Deployment Script

```bash
# Deploy with comprehensive validation and health checks
./scripts/deploy-cdk.sh dev           # Development
./scripts/deploy-cdk.sh staging       # Staging
./scripts/deploy-cdk.sh prod          # Production

# Validate only (no deployment)
./scripts/deploy-cdk.sh dev --validate-only
```

### Method 3: Manual CDK Commands

```bash
cd infrastructure

# Install dependencies and build
npm install
npm run build

# Bootstrap CDK (first time only)
cdk bootstrap

# Deploy with environment context
cdk deploy --context environment=dev --require-approval never
```

### Deployment Steps Explained

1. **Prerequisites Check**: Validates AWS CLI, CDK, and credentials
2. **Lambda Build**: Compiles and packages all Lambda functions
3. **CDK Build**: Compiles TypeScript CDK code
4. **Synthesis**: Generates CloudFormation templates
5. **Bootstrap Check**: Ensures CDK is bootstrapped in the region
6. **Deployment**: Deploys stacks in dependency order:
   - Database Stack (DynamoDB tables)
   - API Stack (Lambda functions, API Gateway)
   - Monitoring Stack (CloudWatch alarms, dashboards)
7. **Health Checks**: Validates deployed endpoints
8. **Summary**: Displays deployment outputs and URLs

### Stack Architecture

The deployment creates three main stacks:

#### Database Stack (`telehealth-{env}-database`)
- DynamoDB tables with appropriate indexes
- Point-in-time recovery (staging/prod)
- Backup and retention policies

#### API Stack (`telehealth-{env}-api`)
- Lambda functions with proper IAM roles
- API Gateway with CORS configuration
- WebSocket API for real-time communication
- CloudWatch log groups

#### Monitoring Stack (`telehealth-{env}-monitoring`)
- CloudWatch alarms for errors and latency
- SNS topics for notifications (prod only)
- CloudWatch dashboard

## Environment Parity

### Validation Script

```bash
# Validate that local SAM setup matches CDK configuration
./scripts/validate-environment-parity.sh
```

This script checks:
- **DynamoDB Tables**: Consistent table names and structure
- **Lambda Functions**: Matching function configurations
- **Environment Variables**: Consistent variable mapping
- **API Routes**: Matching endpoint definitions
- **CORS Settings**: Identical CORS configuration
- **Timeouts/Memory**: Consistent Lambda settings

### Maintaining Parity

1. **Update Both Configurations**: When changing settings, update both SAM template and CDK configuration
2. **Regular Validation**: Run parity validation before deployments
3. **Environment Variables**: Use consistent naming and values
4. **API Routes**: Ensure route definitions match exactly

### Parity Configuration

The parity validation compares:

```yaml
# template.yaml (SAM)
Resources:
  DoctorBasicInfoFunction:
    Type: AWS::Serverless::Function
    Properties:
      MemorySize: 512
      Timeout: 30
      Environment:
        Variables:
          DOCTOR_BASIC_INFO_TABLE: !Ref DoctorBasicInfoTable
```

```typescript
// infrastructure/lib/api-stack.ts (CDK)
const doctorBasicInfoFunction = new Function(this, 'DoctorBasicInfoFunction', {
  memorySize: 512,
  timeout: Duration.seconds(30),
  environment: {
    DOCTOR_BASIC_INFO_TABLE: databaseStack.doctorBasicInfoTable.tableName
  }
});
```

## Monitoring and Health Checks

### Built-in Monitoring

The CDK deployment includes comprehensive monitoring:

#### CloudWatch Alarms
- **Lambda Errors**: Triggers on error rate threshold
- **Lambda Duration**: Alerts on high execution time
- **Lambda Throttles**: Monitors function throttling
- **API Gateway 4XX/5XX**: Tracks client and server errors
- **API Gateway Latency**: Monitors response times

#### CloudWatch Dashboard
- **API Metrics**: Request count, latency, errors
- **Lambda Metrics**: Invocations, errors, duration
- **Error Rates**: Visual representation of error trends

### Health Check Script

```bash
# Run comprehensive health checks
./scripts/health-check.sh [environment] [api-url]

# Examples
./scripts/health-check.sh dev
./scripts/health-check.sh staging
./scripts/health-check.sh prod https://api.example.com
```

The health check validates:
- **API Endpoints**: Tests all major API routes
- **CORS Configuration**: Validates preflight requests
- **WebSocket API**: Checks WebSocket endpoint availability
- **Stack Status**: Verifies CloudFormation stack health

### Accessing Monitoring

1. **CloudWatch Dashboard**:
   ```bash
   # Get dashboard URL from deployment output
   aws cloudformation describe-stacks \
     --stack-name telehealth-dev-monitoring \
     --query 'Stacks[0].Outputs[?OutputKey==`DashboardUrl`].OutputValue' \
     --output text
   ```

2. **Lambda Logs**:
   ```bash
   # Tail Lambda function logs
   aws logs tail /aws/lambda/dev-doctor-basic-info --follow
   ```

3. **API Gateway Logs**:
   ```bash
   # View API Gateway access logs
   aws logs describe-log-groups --log-group-name-prefix "/aws/apigateway"
   ```

### Monitoring Configuration

```typescript
// Monitoring stack configuration
const errorAlarm = new Alarm(this, 'LambdaErrorAlarm', {
  metric: lambdaFunction.metricErrors(),
  threshold: environmentConfig.monitoring.errorThreshold,
  evaluationPeriods: 2,
  treatMissingData: TreatMissingData.NOT_BREACHING
});

const latencyAlarm = new Alarm(this, 'ApiLatencyAlarm', {
  metric: api.metricLatency(),
  threshold: environmentConfig.monitoring.latencyThreshold,
  evaluationPeriods: 3
});
```

## Deployment Outputs

After successful deployment, the following outputs are available:

### API Stack Outputs
```bash
# Get API Gateway URL
aws cloudformation describe-stacks \
  --stack-name telehealth-dev-api \
  --query 'Stacks[0].Outputs[?OutputKey==`ApiUrl`].OutputValue' \
  --output text

# Get WebSocket URL
aws cloudformation describe-stacks \
  --stack-name telehealth-dev-api \
  --query 'Stacks[0].Outputs[?OutputKey==`WebSocketUrl`].OutputValue' \
  --output text
```

### Database Stack Outputs
```bash
# Get table names
aws cloudformation describe-stacks \
  --stack-name telehealth-dev-database \
  --query 'Stacks[0].Outputs[?contains(OutputKey, `Table`)].{Key:OutputKey,Value:OutputValue}' \
  --output table
```

## Troubleshooting

### Common Issues

#### 1. CDK Bootstrap Required
**Error**: `Need to perform AWS CDK bootstrap`
**Solution**:
```bash
cd infrastructure
npm run bootstrap
```

#### 2. Lambda Build Failures
**Error**: `Cannot find module` or `dist directory not found`
**Solution**:
```bash
# Build all Lambda functions
npm run build

# Or build individual function
cd src/lambdas/doctor-basic-info
npm install
npx tsc
```

#### 3. Permission Errors
**Error**: `User is not authorized to perform: cloudformation:CreateStack`
**Solution**:
- Verify AWS credentials: `aws sts get-caller-identity`
- Check IAM permissions for CloudFormation, Lambda, DynamoDB, API Gateway
- Ensure CDK execution role has necessary permissions

#### 4. Stack Update Failures
**Error**: `Resource already exists` or `UPDATE_ROLLBACK_COMPLETE`
**Solution**:
```bash
# Check CloudFormation events
aws cloudformation describe-stack-events --stack-name telehealth-dev-api

# If needed, delete and redeploy (dev only)
npm run destroy:dev
npm run deploy:dev
```

#### 5. API Gateway 5XX Errors
**Error**: `Internal Server Error` from API endpoints
**Solution**:
```bash
# Check Lambda function logs
aws logs tail /aws/lambda/dev-doctor-basic-info --follow

# Verify environment variables are set correctly
aws lambda get-function-configuration --function-name dev-doctor-basic-info
```

### Debugging Steps

1. **Check Stack Status**:
   ```bash
   aws cloudformation describe-stacks --stack-name telehealth-dev-api
   ```

2. **View Stack Events**:
   ```bash
   aws cloudformation describe-stack-events --stack-name telehealth-dev-api
   ```

3. **Test Lambda Functions Directly**:
   ```bash
   aws lambda invoke \
     --function-name dev-doctor-basic-info \
     --payload '{"httpMethod":"GET","path":"/doctors/basic"}' \
     response.json
   ```

4. **Check DynamoDB Tables**:
   ```bash
   aws dynamodb list-tables
   aws dynamodb describe-table --table-name dev-doctor-basic-info
   ```

## Best Practices

### Development Workflow

1. **Local Development First**:
   - Develop and test locally using SAM
   - Ensure all tests pass before deployment
   - Validate environment parity

2. **Incremental Deployment**:
   - Deploy to dev environment first
   - Run comprehensive tests
   - Promote to staging, then production

3. **Version Control**:
   - Tag releases before production deployment
   - Maintain deployment logs and rollback procedures

### Security Best Practices

1. **Environment Separation**:
   - Use separate AWS accounts for production
   - Implement least-privilege IAM policies
   - Enable CloudTrail for audit logging

2. **Secrets Management**:
   - Use AWS Secrets Manager for sensitive data
   - Rotate credentials regularly
   - Never commit secrets to version control

3. **Network Security**:
   - Enable WAF for production environments
   - Implement API rate limiting
   - Use VPC endpoints where appropriate

### Cost Optimization

1. **Development Environments**:
   - Use pay-per-request DynamoDB billing
   - Set shorter log retention periods
   - Use smaller Lambda memory allocations

2. **Production Environments**:
   - Monitor and optimize Lambda memory/timeout
   - Use reserved capacity for predictable workloads
   - Implement lifecycle policies for logs

3. **Regular Reviews**:
   - Monitor AWS Cost Explorer
   - Review and optimize resource usage
   - Clean up unused resources

### Monitoring Best Practices

1. **Proactive Monitoring**:
   - Set up meaningful alarms with appropriate thresholds
   - Configure SNS notifications for critical alerts
   - Create runbooks for common issues

2. **Performance Monitoring**:
   - Monitor API latency and error rates
   - Track Lambda cold starts and duration
   - Analyze DynamoDB performance metrics

3. **Log Management**:
   - Use structured logging with consistent formats
   - Implement log aggregation and analysis
   - Set appropriate retention periods

## Rollback Procedures

### Automatic Rollback

CloudFormation provides automatic rollback on deployment failures:

```bash
# Check rollback status
aws cloudformation describe-stacks --stack-name telehealth-dev-api \
  --query 'Stacks[0].StackStatus'
```

### Manual Rollback

```bash
# Rollback to previous version
aws cloudformation cancel-update-stack --stack-name telehealth-dev-api

# Or deploy previous version
git checkout <previous-tag>
npm run deploy:dev
```

### Blue-Green Deployment

For zero-downtime production deployments:

```bash
# Deploy to staging environment
npm run deploy:staging

# Validate staging deployment
./scripts/health-check.sh staging

# Switch traffic to staging (manual DNS/load balancer update)
# Monitor for issues
# If successful, update production
```

## Support and Resources

### Documentation
- [AWS CDK Documentation](https://docs.aws.amazon.com/cdk/)
- [AWS Lambda Documentation](https://docs.aws.amazon.com/lambda/)
- [Amazon DynamoDB Documentation](https://docs.aws.amazon.com/dynamodb/)
- [Amazon API Gateway Documentation](https://docs.aws.amazon.com/apigateway/)

### Useful Commands

```bash
# CDK Commands
cdk diff --context environment=dev     # Show differences
cdk synth --context environment=dev    # Generate CloudFormation
cdk deploy --context environment=dev   # Deploy stacks
cdk destroy --context environment=dev  # Delete stacks

# AWS CLI Commands
aws cloudformation list-stacks         # List all stacks
aws lambda list-functions              # List Lambda functions
aws dynamodb list-tables               # List DynamoDB tables
aws apigatewayv2 get-apis             # List API Gateway APIs

# Health and Monitoring
./scripts/health-check.sh dev          # Run health checks
aws logs tail /aws/lambda/function-name --follow  # Tail logs
```

### Getting Help

1. **Check Logs**: Always start by checking CloudWatch logs
2. **Validate Configuration**: Run environment parity validation
3. **Test Locally**: Ensure the issue isn't in local development
4. **Check AWS Status**: Verify AWS service health in your region
5. **Review Documentation**: Check this guide and AWS documentation

---

**Next**: [Environment Configuration](./environment-config.md) | [Monitoring](./monitoring.md) | [Troubleshooting](./troubleshooting.md)