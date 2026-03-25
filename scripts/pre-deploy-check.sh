#!/bin/bash
# =============================================================================
# pre-deploy-check.sh
# Run before every deployment to catch broken builds before they reach AWS.
#
# Usage:
#   ./scripts/pre-deploy-check.sh [--env dev|staging|prod]
#
# Checks:
#   1. All Lambdas build successfully
#   2. Prisma layer has the engine binary
#   3. All Lambda handlers export a 'handler' function
#   4. CDK synthesises without errors
# =============================================================================

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
ENV="${1:-dev}"
if [[ "$1" == "--env" ]]; then ENV="${2:-dev}"; fi

GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

ok()   { echo -e "${GREEN}  ✓${NC} $1"; }
fail() { echo -e "${RED}  ✗ FAIL:${NC} $1"; FAILED=1; }
info() { echo -e "${BLUE}[CHECK]${NC} $1"; }

FAILED=0

echo ""
echo "═══════════════════════════════════════════════"
echo "  Pre-Deploy Checklist — environment: $ENV"
echo "═══════════════════════════════════════════════"
echo ""

# ── 1. Build all Lambdas ──────────────────────────────────────────────────────
info "Building all Lambda functions..."
cd "$PROJECT_ROOT"
if ./scripts/build-all.sh > /tmp/build-all.log 2>&1; then
  ok "All Lambdas built successfully"
else
  fail "build-all.sh failed — see /tmp/build-all.log"
  cat /tmp/build-all.log | tail -30
fi

# ── 2. Verify Prisma layer binary ─────────────────────────────────────────────
info "Checking Prisma engine binary..."
ENGINE=$(find layers/prisma-engine -name "libquery_engine-rhel-openssl-1.0.x.so.node" -type f 2>/dev/null | head -1)
if [ -z "$ENGINE" ]; then
  fail "Prisma engine binary missing — run ./scripts/build-prisma-layer.sh first"
else
  ok "Prisma engine binary: $(basename "$ENGINE")"
fi

# ── 3. Verify all handler exports ─────────────────────────────────────────────
info "Validating Lambda handler exports..."
HANDLER_FAILED=0
for handler_path in src/lambdas/*/dist/handler.js; do
  SERVICE=$(basename "$(dirname "$(dirname "$handler_path")")")
  result=$(node -e "
    const m = require('./$handler_path');
    if (typeof m.handler !== 'function') process.exit(1);
  " 2>&1)
  if [ $? -eq 0 ]; then
    ok "$SERVICE"
  else
    fail "$SERVICE — handler export missing or throws on require"
    HANDLER_FAILED=1
  fi
done
[ $HANDLER_FAILED -eq 1 ] && FAILED=1

# ── 4. CDK synth ─────────────────────────────────────────────────────────────
info "Running CDK synth (environment=$ENV)..."
cd "$PROJECT_ROOT/infrastructure"
if npm run build > /tmp/cdk-build.log 2>&1 && \
   npx cdk synth --context "environment=$ENV" --quiet > /tmp/cdk-synth.log 2>&1; then
  ok "CDK synth completed successfully"
else
  fail "CDK synth failed — see /tmp/cdk-synth.log"
  cat /tmp/cdk-synth.log | tail -20
fi
cd "$PROJECT_ROOT"

# ── Summary ───────────────────────────────────────────────────────────────────
echo ""
echo "═══════════════════════════════════════════════"
if [ $FAILED -eq 0 ]; then
  echo -e "${GREEN}  ✓ All checks passed — safe to deploy${NC}"
  echo "═══════════════════════════════════════════════"
  echo ""
  exit 0
else
  echo -e "${RED}  ✗ One or more checks failed — fix before deploying${NC}"
  echo "═══════════════════════════════════════════════"
  echo ""
  exit 1
fi
