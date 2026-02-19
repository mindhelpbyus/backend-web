# Telehealth CDK Infrastructure

This directory contains the AWS CDK infrastructure code for the Telehealth application, providing seamless deployment to AWS with environment parity to the local SAM setup.

## Architecture Overview

The infrastructure is organized into separate stacks for better maintainability and deployment flexibility:

- **DatabaseStack**: DynamoDB tables and related resources
- **ApiStack**: Lambda functions, API Gateway, and WebSocket API
- **MonitoringStack**: CloudWatch alarms, dashboards, and SNS notifications

## Directory Structure

```
infrastructure/
├── bin/
│   └── telehealth.ts          # CDK app entry point
├── lib/
│   ├── database-stack.ts      # DynamoDB tables and indexes
│   ├── api-stack.ts          # Lambda functions and API Gateway
│   ├── monitoring-stack.ts    # CloudWatch monitoring and alarms
│   └── telehealth-stack.ts    # Main stack (for backward compatibility)
├── config/
│   └── environment.ts         # Environment-specific configurations
├── package.json              # Dependencies and scripts
├── tsconfig.json             # TypeScript configuration
├── cdk.json                  # CDK configuration
└── README.md                 # This file
```

## Environment Configuration

The infrastructure supports multiple environments with different configurations:

### Supported Environments

- **local**: For local development (minimal resources)
- **dev**: Development environment
- **staging**: Staging environment (production-like)
- **prod**: Production environment (high availability, monitoring)

### Environment-Specific Settings

Each environment has different configurations for:

- **DynamoDB**: Billing mode, point-in-time recovery, removal policy
- **Lambda**: Memory size, timeout, log retention, X-Ray tracing
- **API Gateway**: Throttling limits, logging level
- **Monitoring**: Error thresholds, latency thresholds, alarm notifications
- **Security**: WAF enablement, CORS origins

## Prerequisites

Before deploying, ensure you have:

1. **Node.js** (version 18 or later)
2. **npm** (comes with Node.js)
3. **AWS CLI** configured with appropriate credentials
4. **AWS CDK** installed globally: `npm install -g aws-cdk`
5. **TypeScript** (installed via npm dependencies)

## Quick Start

### 1. Install Dependencies

```bash
cd infrastructure
npm install
```

### 2. Build the Project

```bash
npm run build
```

### 3. Bootstrap CDK (first time only)

```bash
npm run bootstrap
```

### 4. Deploy to Development

```bash
npm run deploy:dev
```

## Deployment Commands

### Using npm scripts (recommended)

```bash
# Deploy to specific environments
npm run deploy:dev      # Deploy to development
npm run deploy:staging  # Deploy to staging
npm run deploy:prod     # Deploy to production

# Validate deployment without deploying
npm run synth:dev       # Synthesize dev environment
npm run synth:staging   # Synthesize staging environment
npm run synth:prod      # Synthesize production environment

# Show differences before deployment
npm run diff:dev        # Show diff for dev environment
npm run diff:staging    # Show diff for staging environment
npm run diff:prod       # Show diff for production environment

# Destroy stacks (use with caution)
npm run destroy:dev     # Destroy dev environment
npm run destroy:staging # Destroy staging environment
npm run destroy:prod    # Destroy production environment
```

### Using deployment script (with validation)

```bash
# Deploy with validation and health checks
./scripts/deploy-cdk.sh dev           # Deploy to dev
./scripts/deploy-cdk.sh staging       # Deploy to staging
./scripts/deploy-cdk.sh prod          # Deploy to production

# Validate only (no deployment)
./scripts/deploy-cdk.sh dev --validate-only
```

## Environment Parity Validation

To ensure your local SAM setup matches the CDK deployment:

```bash
./scripts/validate-environment-parity.sh
```

This script validates:
- DynamoDB table consistency
- Lambda function configurations
- Environment variables
- API Gateway routes
- CORS settings
- Timeout and memory settings

## Stack Outputs

After deployment, the stacks provide useful outputs:

### Database Stack
- Table names for all DynamoDB tables
- Table ARNs for cross-stack references

### API Stack
- HTTP API URL
- WebSocket API URL
- API Gateway IDs
- Lambda function ARNs

### Monitoring Stack
- CloudWatch dashboard URL
- SNS topic ARN (if configured)

## Monitoring and Alarms

The monitoring stack creates comprehensive alarms for:

### Lambda Functions
- Error rate alarms
- Duration alarms (80% of timeout)
- Throttle alarms

### API Gateway
- 4XX error rate alarms
- 5XX error rate alarms
- High latency alarms

### Notifications
- SNS topic for alarm notifications (production only)
- Email subscriptions for critical alerts

## Security Considerations

### Production Environment
- WAF enabled for API Gateway
- Restricted CORS origins
- Point-in-time recovery enabled for DynamoDB
- X-Ray tracing enabled for debugging
- Detailed monitoring and alerting

### Development Environments
- More permissive CORS for development
- Shorter log retention periods
- Relaxed alarm thresholds
- Cost-optimized settings

## Cost Optimization

### Development Environments
- Pay-per-request DynamoDB billing
- Shorter log retention (7-14 days)
- Lower Lambda memory allocations
- Minimal monitoring

### Production Environment
- Optimized Lambda memory sizes
- Longer log retention (90 days)
- Enhanced monitoring and alerting
- Point-in-time recovery for data protection

## Troubleshooting

### Common Issues

1. **CDK Bootstrap Required**
   ```bash
   npm run bootstrap
   ```

2. **Lambda Build Failures**
   - Ensure all Lambda functions are built before deployment
   - Check that `dist/` directories exist in Lambda folders

3. **Permission Errors**
   - Verify AWS credentials are configured
   - Check IAM permissions for CDK deployment

4. **Stack Update Failures**
   - Review CloudFormation events in AWS Console
   - Check for resource conflicts or naming issues

### Debugging

1. **View CloudFormation Events**
   ```bash
   aws cloudformation describe-stack-events --stack-name telehealth-dev-api
   ```

2. **Check Lambda Logs**
   ```bash
   # Using consolidated entity naming
   aws logs tail /aws/lambda/therapist-basic-info --follow
   aws logs tail /aws/lambda/therapists --follow
   aws logs tail /aws/lambda/clients --follow
   aws logs tail /aws/lambda/appointments --follow
   ```

3. **Test API Endpoints**
   ```bash
   # Using consolidated entity naming
   curl -X GET https://your-api-id.execute-api.region.amazonaws.com/dev/therapists/basic
   curl -X GET https://your-api-id.execute-api.region.amazonaws.com/dev/clients
   curl -X GET https://your-api-id.execute-api.region.amazonaws.com/dev/appointments
   ```

## Development Workflow

### 1. Local Development
- Use SAM local for development and testing
- Ensure environment parity with CDK configuration

### 2. Validation
- Run environment parity validation
- Validate CDK synthesis before deployment

### 3. Deployment
- Deploy to dev environment first
- Run health checks and integration tests
- Promote to staging, then production

### 4. Monitoring
- Monitor CloudWatch dashboards
- Review alarm notifications
- Analyze performance metrics

## Contributing

When making changes to the infrastructure:

1. **Update Environment Configuration**
   - Modify `config/environment.ts` for new settings
   - Ensure all environments are updated consistently

2. **Add New Resources**
   - Add to appropriate stack (database, api, monitoring)
   - Update outputs and cross-stack references

3. **Test Changes**
   - Validate synthesis for all environments
   - Deploy to dev environment first
   - Run integration tests

4. **Documentation**
   - Update this README for significant changes
   - Document new environment variables or settings

## Support

For issues or questions:

1. Check the troubleshooting section above
2. Review CloudFormation events in AWS Console
3. Check Lambda function logs in CloudWatch
4. Validate environment parity with local setup

## Related Documentation

- [Local Development Setup](../docs/LOCAL_DEVELOPMENT_SETUP.md)
- [API Documentation](../docs/API_TESTING_AND_VALIDATION.md)
- [AWS CDK Documentation](https://docs.aws.amazon.com/cdk/)
- [AWS SAM Documentation](https://docs.aws.amazon.com/serverless-application-model/)