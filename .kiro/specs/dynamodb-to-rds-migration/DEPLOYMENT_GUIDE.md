# RDS Infrastructure Deployment Guide

This guide walks through deploying the updated CDK stack with RDS PostgreSQL infrastructure to AWS.

## Prerequisites

1. **AWS CLI configured** with appropriate credentials
2. **AWS CDK CLI installed** (`npm install -g aws-cdk`)
3. **Python 3.8+** installed
4. **AWS account** with permissions to create VPC, RDS, Lambda, and related resources

## Step 1: Install CDK Dependencies and Bootstrap Environment

### Install CDK CLI (if not already installed)

```bash
npm install -g aws-cdk
```

### Verify CDK installation

```bash
cdk --version
```

### Bootstrap CDK environment

Bootstrap is required once per AWS account/region combination:

```bash
cd cdk
cdk bootstrap aws://ACCOUNT-ID/REGION
```

Replace `ACCOUNT-ID` with your AWS account ID and `REGION` with your target region (e.g., `us-east-1`).

### Install Python dependencies

```bash
cd cdk
pip install -r requirements.txt
```

## Step 2: Synthesize and Review CDK Stack

### Synthesize CloudFormation template

```bash
cd cdk
cdk synth
```

This generates a CloudFormation template in `cdk.out/`. Review the generated template to verify:

- VPC with 2 AZs and proper subnet configuration
- RDS PostgreSQL 15.4 instance (db.t3.medium)
- RDS Proxy for connection pooling
- Security groups allowing Lambda-to-RDS connectivity
- Secrets Manager secret for database credentials
- Lambda functions with VPC configuration
- IAM permissions for RDS, Secrets Manager, and VPC networking
- CloudWatch alarms for RDS monitoring

### Check for differences

```bash
cdk diff
```

This shows what will change in your AWS environment.

## Step 3: Deploy CDK Stack to AWS

### Deploy the stack

```bash
cd cdk
cdk deploy
```

You'll be prompted to approve security-sensitive changes (IAM roles, security groups). Review and approve.

### Monitor deployment

The deployment will take approximately 15-20 minutes due to:
- VPC creation
- RDS instance provisioning (Multi-AZ)
- RDS Proxy setup
- Lambda function updates

### Capture stack outputs

After deployment completes, note the following outputs:
- `RDSInstanceEndpoint`: Direct RDS endpoint
- `RDSProxyEndpoint`: RDS Proxy endpoint (use this for Lambda connections)
- `DBSecretArn`: Secrets Manager ARN for database credentials
- `VPCId`: VPC ID
- `DatabaseName`: Database name (bedrockhealth)

## Step 4: Run Prisma Migrations Against Deployed RDS

### Get database credentials

```bash
aws secretsmanager get-secret-value \
  --secret-id telehealth/rds/credentials \
  --query SecretString \
  --output text
```

### Set DATABASE_URL environment variable

Use the RDS Proxy endpoint from stack outputs:

```bash
export DATABASE_URL="postgresql://postgres:PASSWORD@RDS_PROXY_ENDPOINT:5432/bedrockhealth"
```

Replace:
- `PASSWORD`: From Secrets Manager
- `RDS_PROXY_ENDPOINT`: From stack outputs

### Run Prisma migrations

```bash
cd ..  # Back to project root
npx prisma migrate deploy
```

This applies all migrations to create the bedrockhealth schema.

### Verify tables created

```bash
npx prisma db pull
```

Or connect directly using psql:

```bash
psql $DATABASE_URL -c "\dt"
```

You should see tables: `Organization`, `User`, `TherapistProfile`, `ClientProfile`, `Appointment`, `ClinicalNote`.

## Step 5: Verify Lambda Functions Can Connect to RDS

### Test Lambda connectivity

Invoke one of the Lambda functions to test RDS connectivity:

```bash
aws lambda invoke \
  --function-name TherapistBasicInfoLambda \
  --payload '{"httpMethod":"GET","path":"/therapists/basic"}' \
  response.json
```

### Check CloudWatch logs

```bash
aws logs tail /aws/lambda/therapist-basic-info --follow
```

Look for:
- Successful database connection messages
- No connection errors
- Feature flag status (should show RDS flags as `false`)

### Verify environment variables

```bash
aws lambda get-function-configuration \
  --function-name TherapistBasicInfoLambda \
  --query 'Environment.Variables'
```

Verify:
- `DATABASE_URL` is set
- `RDS_PROXY_ENDPOINT` is set
- `DB_SECRET_ARN` is set
- Feature flags are set to `false`

### Test feature flag functionality

The system should currently route all traffic to DynamoDB (feature flags are `false`). This is expected during the migration phase.

## Troubleshooting

### RDS connection timeout

If Lambda functions can't connect to RDS:

1. **Check security groups**: Ensure Lambda security group can access RDS security group on port 5432
2. **Check VPC configuration**: Ensure Lambda is in private subnets with NAT gateway
3. **Check RDS Proxy**: Ensure RDS Proxy is in the same VPC and subnets

### Secrets Manager resolution error

If DATABASE_URL can't resolve the secret:

1. **Check IAM permissions**: Ensure Lambda role has `secretsmanager:GetSecretValue`
2. **Check secret ARN**: Verify the secret ARN in environment variables matches the deployed secret

### Lambda ENI creation errors

If Lambda can't create network interfaces:

1. **Check IAM permissions**: Ensure Lambda role has EC2 network interface permissions
2. **Check subnet capacity**: Ensure subnets have available IP addresses

### Deployment failures

If CDK deployment fails:

1. **Check AWS quotas**: Ensure you haven't hit VPC, RDS, or Lambda limits
2. **Check existing resources**: Ensure no naming conflicts with existing resources
3. **Review CloudFormation events**: Check AWS Console → CloudFormation → Stack Events

## Post-Deployment Checklist

- [ ] RDS instance is running and accessible
- [ ] RDS Proxy is active
- [ ] Prisma migrations completed successfully
- [ ] All tables exist in bedrockhealth database
- [ ] Lambda functions can connect to RDS (check CloudWatch logs)
- [ ] Feature flags are set to `false` (DynamoDB routing)
- [ ] CloudWatch alarms are active
- [ ] Stack outputs captured for reference

## Next Steps

After successful deployment:

1. **Test API endpoints**: Verify all APIs work with DynamoDB (feature flags off)
2. **Monitor RDS metrics**: Check CloudWatch for RDS CPU, connections, storage
3. **Plan API migration**: Begin API-wise migration by enabling feature flags one at a time
4. **Document endpoints**: Update documentation with RDS connection details

## Rollback Procedure

If you need to rollback the deployment:

```bash
cd cdk
cdk destroy
```

**WARNING**: This will delete the RDS instance. Ensure you have backups if needed.

For partial rollback (keep RDS but revert Lambda changes), manually update Lambda functions in AWS Console.

## Cost Considerations

The deployed infrastructure will incur costs:

- **RDS db.t3.medium Multi-AZ**: ~$100-150/month
- **RDS Proxy**: ~$15/month
- **NAT Gateway**: ~$32/month
- **VPC**: Free
- **Lambda**: Pay per invocation (existing cost)
- **Secrets Manager**: ~$0.40/month

Total estimated cost: ~$150-200/month

## Support

For issues or questions:
1. Check CloudWatch logs for detailed error messages
2. Review AWS CloudFormation events for deployment issues
3. Consult AWS documentation for RDS, Lambda, and VPC
