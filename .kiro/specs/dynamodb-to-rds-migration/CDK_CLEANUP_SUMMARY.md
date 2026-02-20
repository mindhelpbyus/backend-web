# CDK DynamoDB Removal Summary

## Changes Made

Successfully removed all DynamoDB dependencies from the CDK stack for core application data (therapists, clients, appointments). The infrastructure now uses RDS PostgreSQL exclusively for application data.

## What Was Removed

### DynamoDB Tables Removed:
- ✅ ClientsTable
- ✅ TherapistsTable  
- ✅ TherapistBasicInfoTable
- ✅ TherapistProfileTable
- ✅ ConsultationServicesTable
- ✅ TherapistAvailabilityTable
- ✅ AppointmentsTable

### DynamoDB Tables Kept:
- ✅ ChatSessionsTable (for chatbot functionality)
- ✅ WebSocketConnectionsTable (for WebSocket connections)

These tables remain because they're used for real-time chat/WebSocket functionality which is separate from the core application data migration.

### Lambda Environment Variables Cleaned:
- Removed all `*_TABLE` environment variables referencing DynamoDB tables
- Removed all feature flag variables (`USERS_RDS`, `THERAPIST_PROFILES_RDS`, etc.)
- Kept only RDS configuration variables:
  - `DATABASE_URL`
  - `RDS_PROXY_ENDPOINT`
  - `DB_SECRET_ARN`

### IAM Permissions Updated:
- Removed DynamoDB table grants for core application tables
- Kept DynamoDB grants only for chatbot tables
- All RDS/Secrets Manager/VPC permissions remain intact

### CDK Outputs Updated:
- Removed DynamoDB table name outputs for core tables
- Added comprehensive RDS outputs:
  - `RDSInstanceEndpoint`
  - `RDSProxyEndpoint`
  - `DBSecretArn`
  - `VPCId`
  - `DatabaseName`
- Kept chatbot DynamoDB table outputs

## Infrastructure Summary

### Current Stack:
```
VPC (Multi-AZ)
├── RDS PostgreSQL 15.4 (db.t3.medium, Multi-AZ)
├── RDS Proxy (connection pooling)
├── Lambda Functions (in VPC)
│   ├── clients
│   ├── therapist-basic-info
│   ├── therapist-profile
│   ├── consultation-services
│   ├── therapist-availability
│   ├── therapist-aggregation
│   ├── appointments
│   ├── chatbot
│   └── chatbot-websocket
├── DynamoDB (chatbot only)
│   ├── ChatSessionsTable
│   └── WebSocketConnectionsTable
├── API Gateway (HTTP + WebSocket)
└── CloudWatch (monitoring & alarms)
```

## Next Steps

1. **Deploy the updated stack:**
   ```bash
   cd cdk
   cdk diff  # Review changes
   cdk deploy  # Deploy to AWS
   ```

2. **Run Prisma migrations:**
   ```bash
   export DATABASE_URL="postgresql://postgres:PASSWORD@RDS_PROXY_ENDPOINT:5432/bedrockhealth"
   npx prisma migrate deploy
   ```

3. **Verify deployment:**
   - Check RDS instance is running
   - Verify Lambda functions can connect to RDS
   - Test API endpoints
   - Monitor CloudWatch logs

## Cost Impact

### Removed:
- DynamoDB tables for core data (~$10-50/month depending on usage)

### Added:
- RDS db.t3.medium Multi-AZ: ~$100-150/month
- RDS Proxy: ~$15/month
- NAT Gateway: ~$32/month

### Net Change:
Estimated increase of ~$100-150/month, but with benefits of:
- Relational database capabilities
- ACID transactions
- Complex queries and joins
- Better data consistency

## Rollback Plan

If issues arise, you can rollback by:

1. **Revert CDK changes:**
   ```bash
   git checkout HEAD~1 cdk/backend_stack.py
   cdk deploy
   ```

2. **Note:** This will recreate DynamoDB tables but they'll be empty. You'd need to restore from backups if you had data.

## Important Notes

- ⚠️ **No dual-write capability**: All traffic goes directly to RDS
- ⚠️ **No feature flags**: Cannot toggle between DynamoDB and RDS
- ✅ **Chatbot functionality preserved**: Chat and WebSocket still use DynamoDB
- ✅ **All Lambda functions updated**: Environment variables cleaned up
- ✅ **Monitoring in place**: CloudWatch alarms for RDS and Lambda

## Deployment Checklist

- [ ] Review `cdk diff` output
- [ ] Backup any existing DynamoDB data (if needed)
- [ ] Deploy CDK stack (`cdk deploy`)
- [ ] Run Prisma migrations
- [ ] Verify RDS connectivity
- [ ] Test all API endpoints
- [ ] Monitor CloudWatch logs and metrics
- [ ] Update documentation with new endpoints
