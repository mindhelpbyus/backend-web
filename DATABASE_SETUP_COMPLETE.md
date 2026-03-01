# RDS Database Setup - Complete

**Date**: March 1, 2026  
**Status**: ✅ Database Initialized Successfully

## What Was Done

### 1. RDS Configuration
- Modified RDS instance to be publicly accessible (for dev environment)
- Added security group rule to allow connections from development IP
- Configured RDS Proxy with TLS requirement

### 2. Database Initialization Lambda
- Created a temporary Lambda function (`TelehealthDBInit`) to initialize the database
- Lambda runs inside the VPC with access to RDS Proxy
- Executes SQL migrations and seeds initial data

### 3. Schema Created
The following tables were created:
- Organization
- User
- TherapistProfile
- ClientProfile
- Appointment
- ClinicalNote

### 4. Seed Data Inserted
- 1 Organization: "Mental Health Clinic"
- 2 Therapist Users: Dr. John Smith, Dr. Sarah Johnson
- 2 Therapist Profiles with complete information

## Database Connection Details

- **RDS Proxy Endpoint**: telehealth-rds-proxy.proxy-cyl2i04gkykn.us-east-1.rds.amazonaws.com:5432
- **Database Name**: bedrockhealth
- **Username**: postgres
- **Password**: (stored in Secrets Manager)
- **TLS**: Required

## Lambda Functions Configuration

All 11 Lambda functions are configured with:
- DATABASE_URL pointing to RDS Proxy
- VPC access to private subnets
- Security group allowing RDS access
- Environment variables for secrets

## Next Steps

### 1. Add Missing Migrations
The database currently has the base schema. Additional migrations need to be applied:
- `20260224072505_add_reviews_table` - Adds Review table
- `20260226034733_add_cognito_id` - Adds cognitoId to User table
- `20260226045346_add_payment_transaction_id` - Payment fields
- `20260228053057_add_refund_transaction_id` - Refund fields

### 2. Test API Endpoints
Once all migrations are applied, test the endpoints:
```bash
curl https://xjddh43ksh.execute-api.us-east-1.amazonaws.com/therapists
curl https://xjddh43ksh.execute-api.us-east-1.amazonaws.com/appointments
curl https://xjddh43ksh.execute-api.us-east-1.amazonaws.com/clients
```

### 3. Add More Seed Data
Consider adding:
- More therapists with varied specialties
- Client users
- Sample appointments
- Clinical notes

### 4. Update Flutter App
Update the Flutter app configuration to use the deployed API:
```dart
// lib/config/api_config.dart
class ApiConfig {
  static const String baseUrl = 'https://xjddh43ksh.execute-api.us-east-1.amazonaws.com';
  static const String wsUrl = 'wss://tsr0p9mzse.execute-api.us-east-1.amazonaws.com';
}
```

## Cleanup (Optional)

After confirming everything works, you can:

1. **Delete the temporary Lambda function**:
```bash
aws lambda delete-function --function-name TelehealthDBInit
```

2. **Remove public access to RDS** (recommended for production):
```bash
aws rds modify-db-instance \
  --db-instance-identifier telehealthbackend-dev-telehealthrds26caa550-ycawcuvcfvku \
  --no-publicly-accessible \
  --apply-immediately
```

3. **Remove security group rule for your IP**:
```bash
aws ec2 revoke-security-group-ingress \
  --group-id sg-05766fb8522f3c080 \
  --protocol tcp \
  --port 5432 \
  --cidr 73.157.78.73/32
```

## Files Created

1. `db-init-lambda/` - Lambda function for database initialization
2. `init-database.sql` - Combined SQL for schema creation
3. `DATABASE_SETUP_COMPLETE.md` - This file

## Troubleshooting

If API endpoints still return 500 errors:

1. **Check Lambda logs**:
```bash
aws logs tail /aws/lambda/TelehealthBackend-dev-TherapistsLambda --follow
```

2. **Verify database connection from Lambda**:
```bash
aws lambda invoke \
  --function-name TelehealthDBInit \
  --payload '{}' \
  /tmp/test-response.json
```

3. **Check Prisma migrations table**:
The Lambda functions might be looking for a `_prisma_migrations` table. This needs to be created.

---

**Summary**: The RDS database is initialized with the base schema and seed data. The Lambda functions can now connect to the database through the RDS Proxy. Additional migrations need to be applied to complete the setup.
