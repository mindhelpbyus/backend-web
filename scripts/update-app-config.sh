#!/usr/bin/env bash
# =============================================================================
# update-app-config.sh
# Post-deploy script — reads CDK CloudFormation outputs and patches both
# Flutter apps so they point to the correct AWS resources automatically.
#
# Usage:
#   ./scripts/update-app-config.sh [environment]
#   ./scripts/update-app-config.sh dev       # default
#   ./scripts/update-app-config.sh prod
#
# Run this after every `cdk deploy` or let the CI pipeline call it automatically.
# =============================================================================

set -euo pipefail

ENVIRONMENT="${1:-dev}"
PREFIX="telehealth-${ENVIRONMENT}"

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
COMMUNITY_APP="${REPO_ROOT}/../community-app"
THERAPIST_APP="${REPO_ROOT}/../therapistApp"

echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "  update-app-config.sh — environment: ${ENVIRONMENT}"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"

# ── Helper: read a CloudFormation output value ─────────────────────────────
get_output() {
  local stack="$1"
  local key="$2"
  aws cloudformation describe-stacks \
    --stack-name "${stack}" \
    --query "Stacks[0].Outputs[?OutputKey=='${key}'].OutputValue" \
    --output text 2>/dev/null || echo ""
}

# ── 1. Read Auth Stack outputs ─────────────────────────────────────────────
echo ""
echo "▶ Reading AuthStack outputs..."
AUTH_STACK="${PREFIX}-auth"

USER_POOL_ID=$(get_output "${AUTH_STACK}" "UserPoolId")
APP_CLIENT_ID=$(get_output "${AUTH_STACK}" "AppClientId")

if [[ -z "${USER_POOL_ID}" || -z "${APP_CLIENT_ID}" ]]; then
  echo "  ⚠️  AuthStack outputs not found. Has it been deployed?"
  echo "     Stack: ${AUTH_STACK}"
  echo "     Skipping Cognito updates."
  USER_POOL_ID=""
  APP_CLIENT_ID=""
else
  echo "  ✓ UserPoolId:   ${USER_POOL_ID}"
  echo "  ✓ AppClientId:  ${APP_CLIENT_ID}"
fi

# ── 2. Read API Stack outputs ──────────────────────────────────────────────
echo ""
echo "▶ Reading ApiStack outputs..."
API_STACK="${PREFIX}-api"

# Prefer the stable custom domain URL; fall back to raw execute-api URL
API_URL=$(get_output "${API_STACK}" "ApiCustomDomainUrl")
if [[ -z "${API_URL}" ]]; then
  # Strip trailing slash from the raw URL
  RAW_URL=$(get_output "${API_STACK}" "HttpApiUrl")
  API_URL="${RAW_URL%/}"
fi

if [[ -z "${API_URL}" ]]; then
  echo "  ⚠️  ApiStack not deployed yet. Skipping API URL update."
else
  echo "  ✓ API URL: ${API_URL}"
fi

# ── 3. Read Community Stack outputs (AppSync) ──────────────────────────────
echo ""
echo "▶ Reading CommunityStack outputs (AppSync)..."
COMMUNITY_STACK="${PREFIX}-community"

APPSYNC_ENDPOINT=$(get_output "${COMMUNITY_STACK}" "AppSyncEndpoint")
PINPOINT_APP_ID=$(get_output "${COMMUNITY_STACK}" "PinpointAppId")
IDENTITY_POOL_ID=$(get_output "${COMMUNITY_STACK}" "IdentityPoolId")

if [[ -z "${APPSYNC_ENDPOINT}" ]]; then
  echo "  ⚠️  AppSync endpoint not found. CommunityStack may not be deployed yet."
else
  echo "  ✓ AppSync endpoint:  ${APPSYNC_ENDPOINT}"
fi
[[ -n "${PINPOINT_APP_ID}" ]]  && echo "  ✓ Pinpoint App ID:   ${PINPOINT_APP_ID}"
[[ -n "${IDENTITY_POOL_ID}" ]] && echo "  ✓ Identity Pool ID:  ${IDENTITY_POOL_ID}"

# ── 4. Patch amplifyconfiguration.dart (all CDK-managed values) ───────────
#
# All of the following are now CDK-managed and auto-patched:
#   - CognitoUserPool.PoolId        (AuthStack)
#   - CognitoUserPool.AppClientId   (AuthStack)
#   - EventsAPI AppSync endpoint    (CommunityStack)
#   - Pinpoint appId                (CommunityStack)
#   - Identity Pool ID              (CommunityStack)
#
# ─────────────────────────────────────────────────────────────────────────
patch_amplify_config() {
  local filepath="$1"
  local app_name="$2"

  if [[ ! -f "${filepath}" ]]; then
    echo "  ⚠️  ${app_name}: amplifyconfiguration.dart not found at ${filepath}"
    return
  fi

  echo ""
  echo "▶ Patching ${app_name}/amplifyconfiguration.dart..."

  if [[ -n "${USER_POOL_ID}" ]]; then
    # Extract region from pool ID (format: us-east-1_XXXXX)
    REGION="${USER_POOL_ID%%_*}"

    # Patch PoolId in CognitoUserPool section
    sed -i.bak \
      "s|\"PoolId\": \"[a-z]\{2\}-[a-z]*-[0-9]_[A-Za-z0-9]*\"|\"PoolId\": \"${USER_POOL_ID}\"|g" \
      "${filepath}"

    echo "  ✓ PoolId updated to: ${USER_POOL_ID}"
  fi

  if [[ -n "${APP_CLIENT_ID}" ]]; then
    # Patch AppClientId
    sed -i.bak \
      "s|\"AppClientId\": \"[A-Za-z0-9]*\"|\"AppClientId\": \"${APP_CLIENT_ID}\"|g" \
      "${filepath}"

    echo "  ✓ AppClientId updated to: ${APP_CLIENT_ID}"
  fi

  if [[ -n "${APPSYNC_ENDPOINT}" ]]; then
    # Patch the EventsAPI endpoint — matches the full appsync hostname URL
    sed -i.bak \
      "s|\"endpoint\": \"https://[A-Za-z0-9]*.appsync-api.[a-z0-9-]*.amazonaws.com/graphql\"|\"endpoint\": \"${APPSYNC_ENDPOINT}\"|g" \
      "${filepath}"

    echo "  ✓ AppSync EventsAPI endpoint updated to: ${APPSYNC_ENDPOINT}"
  fi

  if [[ -n "${PINPOINT_APP_ID}" ]]; then
    # Patch Pinpoint appId in both analytics and notifications plugin sections
    sed -i.bak \
      "s|\"appId\": \"[A-Za-z0-9]*\"|\"appId\": \"${PINPOINT_APP_ID}\"|g" \
      "${filepath}"

    echo "  ✓ Pinpoint appId updated to: ${PINPOINT_APP_ID}"
  fi

  if [[ -n "${IDENTITY_POOL_ID}" ]]; then
    # Patch Identity Pool ID in CredentialsProvider.CognitoIdentity.Default.PoolId
    # Format: "us-east-1:xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
    sed -i.bak \
      "s|\"PoolId\": \"[a-z0-9-]*:[a-z0-9-]*\"|\"PoolId\": \"${IDENTITY_POOL_ID}\"|g" \
      "${filepath}"

    echo "  ✓ Identity Pool ID updated to: ${IDENTITY_POOL_ID}"
  fi

  # Clean up sed backup files
  rm -f "${filepath}.bak"
  echo "  ✓ ${app_name}/amplifyconfiguration.dart patched"
}

patch_amplify_config "${COMMUNITY_APP}/lib/amplifyconfiguration.dart" "community-app"
patch_amplify_config "${THERAPIST_APP}/lib/amplifyconfiguration.dart" "therapistApp"

# ── 4. Patch app_config.dart (API base URL) ────────────────────────────────
patch_app_config() {
  local filepath="$1"
  local app_name="$2"

  if [[ ! -f "${filepath}" ]]; then
    echo "  ⚠️  ${app_name}: app_config.dart not found at ${filepath}"
    return
  fi

  if [[ -z "${API_URL}" ]]; then
    return
  fi

  echo ""
  echo "▶ Patching ${app_name}/app_config.dart..."

  # Update the prod and staging URLs (keep dev pointing to localhost)
  sed -i.bak \
    "s|'api_base_url_prod': '[^']*'|'api_base_url_prod': '${API_URL}'|g" \
    "${filepath}"

  sed -i.bak \
    "s|'api_base_url_staging': '[^']*'|'api_base_url_staging': '${API_URL}'|g" \
    "${filepath}"

  rm -f "${filepath}.bak"
  echo "  ✓ api_base_url_prod  → ${API_URL}"
  echo "  ✓ api_base_url_staging → ${API_URL}"
}

patch_app_config "${COMMUNITY_APP}/lib/config/app_config.dart" "community-app"
patch_app_config "${THERAPIST_APP}/lib/config/app_config.dart" "therapistApp"

# ── 5. Print summary ───────────────────────────────────────────────────────
echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "  ✅  App config update complete — ALL values CDK-managed"
echo ""
echo "  Auto-patched in both apps:"
echo "  ✓ Cognito User Pool ID     (AuthStack)"
echo "  ✓ Cognito App Client ID    (AuthStack)"
echo "  ✓ AppSync Events endpoint  (CommunityStack)"
echo "  ✓ Pinpoint App ID          (CommunityStack)"
echo "  ✓ Identity Pool ID         (CommunityStack)"
echo "  ✓ API Base URL             (ApiStack)"
echo ""
echo "  Next steps:"
echo "  1. Review changes:   git diff ../community-app ../therapistApp"
echo "  2. Rebuild apps:     flutter build apk (or ios)"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
