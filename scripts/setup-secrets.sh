#!/bin/bash

# ============================================================================
# Setup AWS Secrets Manager for Telehealth Backend
# One-time script to create required secrets per environment.
#
# Usage: ./scripts/setup-secrets.sh <environment>
# Example: ./scripts/setup-secrets.sh dev
# ============================================================================

set -e

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

ENVIRONMENT=${1:-dev}
REGION=${AWS_REGION:-ap-south-1}

if [[ ! "$ENVIRONMENT" =~ ^(dev|staging|prod)$ ]]; then
  echo -e "${RED}[ERROR]${NC} Invalid environment: $ENVIRONMENT"
  echo "Usage: $0 <dev|staging|prod>"
  exit 1
fi

echo -e "${BLUE}[INFO]${NC} Setting up secrets for environment: ${ENVIRONMENT} in region: ${REGION}"
echo ""

# -------------------------------------------------------
# Helper: create or update a secret
# -------------------------------------------------------
create_or_update_secret() {
  local name="$1"
  local description="$2"
  local value="$3"

  if aws secretsmanager describe-secret --secret-id "$name" --region "$REGION" &>/dev/null; then
    echo -e "${YELLOW}[SKIP]${NC} Secret '$name' already exists"
    read -p "  Update it? (y/N): " update
    if [[ "$update" =~ ^[Yy]$ ]]; then
      aws secretsmanager put-secret-value \
        --secret-id "$name" \
        --secret-string "$value" \
        --region "$REGION" &>/dev/null
      echo -e "${GREEN}[  OK]${NC} Updated '$name'"
    fi
  else
    aws secretsmanager create-secret \
      --name "$name" \
      --description "$description" \
      --secret-string "$value" \
      --region "$REGION" &>/dev/null
    echo -e "${GREEN}[  OK]${NC} Created '$name'"
  fi
}

# -------------------------------------------------------
# 1. JWT Secret
# -------------------------------------------------------
echo -e "${BLUE}[INFO]${NC} 1/3 — JWT Secret"
JWT_VALUE=$(openssl rand -base64 48)
create_or_update_secret \
  "telehealth/${ENVIRONMENT}/jwt-secret" \
  "JWT signing secret for telehealth ${ENVIRONMENT}" \
  "$JWT_VALUE"

# -------------------------------------------------------
# 2. OpenAI / Bedrock API Key
# -------------------------------------------------------
echo -e "${BLUE}[INFO]${NC} 2/3 — OpenAI API Key"
read -p "  Enter OpenAI API key (or press Enter to skip): " OPENAI_KEY
if [ -n "$OPENAI_KEY" ]; then
  create_or_update_secret \
    "telehealth/${ENVIRONMENT}/openai-api-key" \
    "OpenAI API key for telehealth chatbot ${ENVIRONMENT}" \
    "$OPENAI_KEY"
else
  # Create with placeholder so CDK doesn't fail
  create_or_update_secret \
    "telehealth/${ENVIRONMENT}/openai-api-key" \
    "OpenAI API key for telehealth chatbot ${ENVIRONMENT}" \
    "placeholder-configure-later"
  echo -e "${YELLOW}[NOTE]${NC} Created with placeholder — update when ready"
fi
# -------------------------------------------------------
# 3. Razorpay API Keys
# -------------------------------------------------------
echo -e "${BLUE}[INFO]${NC} 3/4 — Razorpay API Keys"
read -p "  Enter Razorpay Key ID (or press Enter to skip): " RAZORPAY_KEY
read -p "  Enter Razorpay Key Secret (or press Enter to skip): " RAZORPAY_SECRET

if [ -n "$RAZORPAY_KEY" ] && [ -n "$RAZORPAY_SECRET" ]; then
  # Fetch existing if any to preserve other fields
  EXISTING=$(aws secretsmanager get-secret-value --secret-id "telehealth/${ENVIRONMENT}/api-keys/third-party" --region "$REGION" --query SecretString --output text 2>/dev/null || echo "{}")
  # Update JSON
  UPDATED_JSON=$(node -e "
    let data = {};
    try { data = JSON.parse('$EXISTING'); } catch(e) {}
    data.razorpayKeyId = '$RAZORPAY_KEY';
    data.razorpayKeySecret = '$RAZORPAY_SECRET';
    // Remove newlines and single quotes just in case
    console.log(JSON.stringify(data));
  ")
  
  create_or_update_secret \
    "telehealth/${ENVIRONMENT}/api-keys/third-party" \
    "Third-party API keys (Razorpay, Twilio, SendGrid)" \
    "$UPDATED_JSON"
else
  echo -e "${YELLOW}[NOTE]${NC} Skipping Razorpay keys update"
fi


# -------------------------------------------------------
# 3. Database credentials (created by CDK, but verify)
# -------------------------------------------------------
echo -e "${BLUE}[INFO]${NC} 3/3 — Database Secret"
DB_SECRET_NAME="telehealth/${ENVIRONMENT}/database"
if aws secretsmanager describe-secret --secret-id "$DB_SECRET_NAME" --region "$REGION" &>/dev/null; then
  echo -e "${GREEN}[  OK]${NC} Database secret '$DB_SECRET_NAME' exists (managed by CDK)"
else
  echo -e "${YELLOW}[NOTE]${NC} Database secret '$DB_SECRET_NAME' will be created by CDK deploy"
fi

# -------------------------------------------------------
# Summary
# -------------------------------------------------------
echo ""
echo -e "${GREEN}=== Secrets Setup Complete ===${NC}"
echo ""
echo "Secrets created/verified:"
echo "  telehealth/${ENVIRONMENT}/jwt-secret"
echo "  telehealth/${ENVIRONMENT}/openai-api-key"
echo "  telehealth/${ENVIRONMENT}/database (managed by CDK)"
echo ""
echo "Next steps:"
echo "  1. Run: npm run deploy:${ENVIRONMENT}"
echo "  2. CDK will create the database secret automatically"
echo "  3. Lambda functions will read secrets at runtime via AWS SDK"
