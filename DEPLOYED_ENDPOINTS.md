# Deployed API Endpoints

## Base URLs

- **HTTP API**: `https://xjddh43ksh.execute-api.us-east-1.amazonaws.com/`
- **WebSocket API**: `wss://tsr0p9mzse.execute-api.us-east-1.amazonaws.com`

## Database Connection

- **RDS Proxy** (recommended): `telehealth-rds-proxy.proxy-cyl2i04gkykn.us-east-1.rds.amazonaws.com:5432`
- **Direct RDS**: `telehealthbackend-dev-telehealthrds26caa550-ycawcuvcfvku.cyl2i04gkykn.us-east-1.rds.amazonaws.com:5432`
- **Database Name**: `bedrockhealth`

## Secrets Manager ARNs

```bash
# Database Credentials
arn:aws:secretsmanager:us-east-1:121775527089:secret:telehealth/rds/credentials-mPdkKp

# JWT Secret
arn:aws:secretsmanager:us-east-1:121775527089:secret:telehealth/jwt-secret-YRIkdf

# OpenAI API Key (needs to be configured)
arn:aws:secretsmanager:us-east-1:121775527089:secret:telehealth/openai-api-key-Bgo0zs
```

## Quick Commands

### Get Database Credentials
```bash
aws secretsmanager get-secret-value \
  --secret-id arn:aws:secretsmanager:us-east-1:121775527089:secret:telehealth/rds/credentials-mPdkKp \
  --query SecretString --output text | jq
```

### Set OpenAI API Key
```bash
aws secretsmanager put-secret-value \
  --secret-id arn:aws:secretsmanager:us-east-1:121775527089:secret:telehealth/openai-api-key-Bgo0zs \
  --secret-string '{"apiKey":"sk-your-key-here"}'
```

### Test API Health
```bash
curl https://xjddh43ksh.execute-api.us-east-1.amazonaws.com/health
```

### View Lambda Logs
```bash
# Appointments Lambda
aws logs tail /aws/lambda/TelehealthBackend-dev-AppointmentsLambda --follow

# Therapists Lambda
aws logs tail /aws/lambda/TelehealthBackend-dev-TherapistsLambda --follow

# Chatbot Lambda
aws logs tail /aws/lambda/TelehealthBackend-dev-ChatbotLambda --follow
```

## Flutter App Configuration

Update your Flutter app's API configuration:

```dart
// lib/config/api_config.dart
class ApiConfig {
  static const String baseUrl = 'https://xjddh43ksh.execute-api.us-east-1.amazonaws.com';
  static const String wsUrl = 'wss://tsr0p9mzse.execute-api.us-east-1.amazonaws.com';
}
```

## Stack Management

### View Stack Status
```bash
aws cloudformation describe-stacks --stack-name TelehealthBackend-dev
```

### Update Stack
```bash
cd backend-initial/cdk
cdk deploy
```

### Delete Stack (when needed)
```bash
cd backend-initial/cdk
cdk destroy
```

---

**Deployment Date**: March 1, 2026  
**Region**: us-east-1  
**Stack Name**: TelehealthBackend-dev
