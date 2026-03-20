#!/bin/bash
# =============================================================================
# bootstrap-new-account.sh
# Zero-touch provisioning for a brand-new AWS account.
#
# This is the ONLY script you need to run manually when migrating to a new
# AWS account. Everything else is automated via GitHub Actions from this point.
#
# Pre-requisites:
#   1. AWS CLI configured for the TARGET account (admin credentials)
#   2. Node.js 18+ installed
#   3. Docker installed (for Prisma layer build)
#   4. The GitHub repository org/name configured in environment.ts (github.repoSubjectClaim)
#
# Usage:
#   AWS_PROFILE=new-account ./scripts/bootstrap-new-account.sh [environment] [region]
#
# Example:
#   AWS_PROFILE=mindhelpbyus-prod ./scripts/bootstrap-new-account.sh prod us-east-1
# =============================================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"

GREEN='\033[0;32m'
BLUE='\033[0;34m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
NC='\033[0m'

ENV=${1:-dev}
REGION=${2:-ap-south-1}

print_header()  { echo -e "\n${CYAN}━━━ $1 ━━━${NC}"; }
print_status()  { echo -e "${BLUE}[BOOT]${NC} $1"; }
print_success() { echo -e "${GREEN}[  OK]${NC} $1"; }
print_error()   { echo -e "${RED}[FAIL]${NC} $1"; }
print_warning() { echo -e "${YELLOW}[WARN]${NC} $1"; }

# ─── Validate input ───────────────────────────────────────────────────────────
if [[ ! "$ENV" =~ ^(dev|staging|prod)$ ]]; then
  print_error "Invalid environment '$ENV'. Must be: dev | staging | prod"
  exit 1
fi

# ─── Verify AWS identity ──────────────────────────────────────────────────────
print_header "Step 1/8: Verify AWS Identity"
ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text 2>/dev/null || true)
if [ -z "$ACCOUNT_ID" ]; then
  print_error "Could not authenticate to AWS. Check your credentials / AWS_PROFILE."
  exit 1
fi
CURRENT_IDENTITY=$(aws sts get-caller-identity --output text --query 'Arn' 2>/dev/null)
print_success "Account:  $ACCOUNT_ID"
print_success "Identity: $CURRENT_IDENTITY"
print_status  "Region:   $REGION"
print_status  "Environment: $ENV"
echo ""
read -p "Continue bootstrapping account $ACCOUNT_ID for '$ENV'? (y/N): " confirm
if [[ ! "$confirm" =~ ^[Yy]$ ]]; then
  echo "Aborted."
  exit 0
fi

# ─── Clear stale CDK context cache ────────────────────────────────────────────
print_header "Step 2/8: Clear CDK Context Cache"
print_status "Removing stale cdk.context.json files (contain old account AZ lookups)..."
rm -f "$PROJECT_ROOT/cdk.context.json" "$PROJECT_ROOT/infrastructure/cdk.context.json"
print_success "CDK context cache cleared — will regenerate for account $ACCOUNT_ID"

# ─── Install dependencies ─────────────────────────────────────────────────────
print_header "Step 3/8: Install Dependencies"
cd "$PROJECT_ROOT"
print_status "Installing root dependencies..."
npm ci --silent
print_status "Installing infrastructure dependencies..."
cd infrastructure && npm ci --silent && cd ..
print_success "Dependencies installed"

# ─── Build Prisma Layer ───────────────────────────────────────────────────────
print_header "Step 4/8: Build Prisma Engine Lambda Layer"
print_status "Building Prisma engine for Amazon Linux 2..."
PRISMA_LAYER_DIR="$PROJECT_ROOT/layers/prisma-engine"
if [ -f "$PRISMA_LAYER_DIR/nodejs/node_modules/.prisma/client/libquery_engine-rhel-openssl-1.0.x.so.node" ]; then
  print_success "Prisma layer already built — skipping (delete $PRISMA_LAYER_DIR to force rebuild)"
else
  chmod +x "$SCRIPT_DIR/build-prisma-layer.sh"
  "$SCRIPT_DIR/build-prisma-layer.sh"
fi

# ─── Build Lambda functions ───────────────────────────────────────────────────
print_header "Step 5/8: Build Lambda Functions"
chmod +x "$SCRIPT_DIR/build-all.sh"
"$SCRIPT_DIR/build-all.sh"

# ─── CDK Bootstrap ───────────────────────────────────────────────────────────
print_header "Step 6/8: CDK Bootstrap (Toolkit Stack)"
print_status "Running cdk bootstrap for account $ACCOUNT_ID / region $REGION..."
cd "$PROJECT_ROOT/infrastructure"
npx cdk bootstrap "aws://$ACCOUNT_ID/$REGION" \
  --cloudformation-execution-policies arn:aws:iam::aws:policy/AdministratorAccess \
  --trust "$ACCOUNT_ID"
print_success "CDK toolkit stack bootstrapped"

# ─── Ensure GitHub OIDC Provider exists (global IAM resource) ────────────────
print_header "Step 7/9: Ensure GitHub OIDC Provider"
print_status "Checking for GitHub OIDC provider (global IAM resource — one per account)..."
OIDC_ARN="arn:aws:iam::${ACCOUNT_ID}:oidc-provider/token.actions.githubusercontent.com"
if aws iam get-open-id-connect-provider --open-id-connect-provider-arn "$OIDC_ARN" &>/dev/null; then
  print_success "GitHub OIDC provider already exists — skipping creation"
else
  print_status "Creating GitHub OIDC provider..."
  aws iam create-open-id-connect-provider \
    --url "https://token.actions.githubusercontent.com" \
    --client-id-list "sts.amazonaws.com" \
    --thumbprint-list "6938fd4d98bab03faadb97b34396831e3780aea1"
  print_success "GitHub OIDC provider created: $OIDC_ARN"
fi

# ─── Deploy Bootstrap Stack (IAM Role + Route53) ─────────────────────────────
print_header "Step 8/9: Deploy Bootstrap Stack (IAM deployer role + Route53)"
print_status "Deploying BootstrapStack to create: GitHub deployer IAM role, Route53 HostedZone..."
npm run build
CDK_DEFAULT_REGION="$REGION" CDK_DEFAULT_ACCOUNT="$ACCOUNT_ID" \
npx cdk deploy "telehealth-${ENV}-bootstrap" \
  --context "environment=$ENV" \
  --require-approval never \
  --outputs-file "$PROJECT_ROOT/bootstrap-outputs.json"

print_success "Bootstrap stack deployed"

# ─── Extract and display outputs ──────────────────────────────────────────────
DEPLOYER_ROLE_ARN=$(jq -r ".\"telehealth-${ENV}-bootstrap\".DeployerRoleArn // empty" "$PROJECT_ROOT/bootstrap-outputs.json" 2>/dev/null || echo "")
NAME_SERVERS=$(jq -r ".\"telehealth-${ENV}-bootstrap\".NameServers // empty" "$PROJECT_ROOT/bootstrap-outputs.json" 2>/dev/null || echo "")

echo ""
echo -e "${GREEN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${GREEN}  Bootstrap Complete!${NC}"
echo -e "${GREEN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo ""

# ─── Post-bootstrap manual actions ────────────────────────────────────────────
print_header "Step 9/9: Required Post-Bootstrap Actions"

if [ -n "$DEPLOYER_ROLE_ARN" ]; then
  echo -e "${YELLOW}Action 1 (GitHub → Settings → Secrets and variables → Actions):${NC}"
  echo "  Set secret: AWS_DEPLOY_ROLE_ARN"
  echo "  Value:      $DEPLOYER_ROLE_ARN"
  echo ""
fi

if [ -n "$NAME_SERVERS" ]; then
  echo -e "${YELLOW}Action 2 (Domain Registrar — one-time DNS delegation):${NC}"
  echo "  Navigate to your domain registrar for your domain"
  echo "  Set NameServers to:"
  echo "$NAME_SERVERS" | tr ',' '\n' | sed 's/^ */    /' | sed 's/ *$//'
  echo ""
fi

echo -e "${YELLOW}Action 3 (Populate real secret values after first full CDK deploy):${NC}"
echo "  Run: ./scripts/setup-secrets.sh $ENV"
echo "  Then update FCM, APNs, Zoom, Razorpay secrets in AWS Secrets Manager"
echo ""
echo -e "${GREEN}What happens next (fully automated via GitHub Actions):${NC}"
echo "  • Push to 'main' branch → triggers deploy-dev pipeline"
echo "  • Pipeline assumes the OIDC role using the ARN above"
echo "  • All stacks deploy automatically: database → auth → api → community → monitoring"
echo "  • DB migrations run via DbMigratorTrigger Lambda (already automated)"
echo ""
echo -e "${CYAN}Account migration is complete. Enjoy the zero-touch deployments! 🚀${NC}"
