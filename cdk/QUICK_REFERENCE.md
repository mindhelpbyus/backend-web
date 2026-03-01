# CDK Deployment Quick Reference Card

## 🚨 Before You Start

**Status**: ⚠️ NOT READY - 4 critical issues must be fixed first

**Read First**: `../DEPLOYMENT_SUMMARY.md` and `CDK_DEPLOYMENT_EVALUATION.md`

---

## ⚡ Quick Commands

### 1. Run Automated Fixes
```bash
cd backend-initial/cdk
./fix-deployment-issues.sh
```

### 2. Setup Environment
```bash
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
```

### 3. Bootstrap CDK (First Time)
```bash
cdk bootstrap
```

### 4. Deploy
```bash
cdk synth          # Validate
cdk deploy         # Deploy to AWS
```

### 5. Test Endpoints
```bash
API_URL=$(aws cloudformation describe-stacks \
  --stack-name TelehealthBackend-dev \
  --query 'Stacks[0].Outputs[?OutputKey==`ApiUrl`].OutputValue' \
  --output text)

./test-endpoints.sh "$API_URL"
```

---

## 🔴 Manual Fixes Required

### Fix 1: Remove therapist-basic-info
Edit `backend_stack.py`:
- Remove lines 283-291 (Log Group)
- Remove lines 348-374 (Lambda)
- Remove lines 656-661 (Integration)
- Remove lines 1024-1034 (Routes)
- Remove line 1453 (Output)

### Fix 2: Reorder Secrets Manager
Move lines 218-228 to before line 150

### Fix 3: Create Secrets
```bash
aws secretsmanager create-secret \
  --name telehealth/jwt-secret \
  --secret-string "$(openssl rand -base64 32)"
```

---

## 📊 Infrastructure Summary

- **VPC**: 3 subnet types, 2 AZs
- **RDS**: PostgreSQL 15.4, Multi-AZ, db.t3.micro
- **Lambda**: 11 functions (after fix)
- **API Gateway**: HTTP + WebSocket
- **Cost**: ~$82/month

---

## 🧪 Quick Test

```bash
# Get API URL
API_URL=$(aws cloudformation describe-stacks \
  --stack-name TelehealthBackend-dev \
  --query 'Stacks[0].Outputs[?OutputKey==`ApiUrl`].OutputValue' \
  --output text)

# Test endpoint
curl "$API_URL/therapists"
```

---

## 🔧 Common Issues

### CDK Synth Fails
```bash
# Build all Lambdas
cd ../src/lambdas
for dir in */; do cd "$dir"; npm install && npm run build; cd ..; done
```

### Lambda Can't Connect to RDS
```bash
# Check Lambda VPC config
aws lambda get-function-configuration \
  --function-name dev-therapists \
  --query 'VpcConfig'
```

### API Returns 502
```bash
# Check Lambda logs
aws logs tail /aws/lambda/therapists --follow
```

---

## 🔄 Rollback

```bash
cdk destroy
```

---

## 📚 Full Documentation

- **Complete Guide**: `CDK_DEPLOYMENT_EVALUATION.md`
- **Summary**: `../DEPLOYMENT_SUMMARY.md`
- **This Card**: `QUICK_REFERENCE.md`

---

## ✅ Deployment Checklist

- [ ] Run `./fix-deployment-issues.sh`
- [ ] Apply manual fixes (therapist-basic-info, Secrets Manager)
- [ ] Create secrets in AWS Secrets Manager
- [ ] Run `cdk bootstrap` (first time only)
- [ ] Run `cdk synth` to validate
- [ ] Run `cdk deploy`
- [ ] Initialize database with `npx prisma migrate deploy`
- [ ] Run `./test-endpoints.sh` to verify
- [ ] Monitor CloudWatch logs

---

**Estimated Time**: 3-4 hours total

**Need Help?** See `CDK_DEPLOYMENT_EVALUATION.md` Section 8 (Troubleshooting)
