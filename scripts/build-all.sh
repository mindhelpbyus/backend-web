#!/bin/bash

# ============================================================================
# Unified Build Script for Telehealth Backend
# Auto-discovers and builds all Lambda functions under src/lambdas/
# Usage: ./scripts/build-all.sh [--validate] [--parallel]
# ============================================================================

# Note: NOT using set -e — failures are tracked per-Lambda in BUILD_ERRORS[]

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
LAMBDAS_DIR="$PROJECT_ROOT/src/lambdas"
INFRA_DIR="$PROJECT_ROOT/infrastructure"

VALIDATE_CDK=false
PARALLEL=false
BUILD_ERRORS=()

# Parse arguments
for arg in "$@"; do
  case $arg in
    --validate) VALIDATE_CDK=true ;;
    --parallel) PARALLEL=true ;;
    --help|-h)
      echo "Usage: $0 [--validate] [--parallel]"
      echo ""
      echo "Options:"
      echo "  --validate   Run CDK synth after build to validate infrastructure"
      echo "  --parallel   Build Lambda functions in parallel (faster, noisier output)"
      echo ""
      exit 0
      ;;
  esac
done

print_status()  { echo -e "${BLUE}[BUILD]${NC} $1"; }
print_success() { echo -e "${GREEN}[  OK ]${NC} $1"; }
print_warning() { echo -e "${YELLOW}[WARN ]${NC} $1"; }
print_error()   { echo -e "${RED}[FAIL ]${NC} $1"; }

# -------------------------------------------------------
# Step 1: Discover all Lambda directories
# -------------------------------------------------------
print_status "Discovering Lambda functions..."

LAMBDA_DIRS=()
for dir in "$LAMBDAS_DIR"/*/; do
  if [ -f "$dir/package.json" ] || [ -d "$dir/src" ] || [ -d "$dir/dist" ]; then
    LAMBDA_DIRS+=("$(basename "$dir")")
  fi
done

echo "  Found ${#LAMBDA_DIRS[@]} Lambda functions: ${LAMBDA_DIRS[*]}"

# -------------------------------------------------------
# Step 2: Build each Lambda
# -------------------------------------------------------
build_lambda() {
  local name="$1"
  local dir="$LAMBDAS_DIR/$name"

  # If no source directory exists, the Lambda is either pre-built (dist/) or
  # a plain-JS lambda with an index.js at the root (chat-handler, device-token-storage, etc.)
  if [ ! -d "$dir/src" ]; then
    # Plain-JS lambdas: have index.js at the root + a build script that copies it to dist/.
    # CDK loads Code.fromAsset(root) so index.js just needs to exist at the root.
    if [ -f "$dir/index.js" ]; then
      # Install production dependencies so CDK bundles them into the zip.
      # Lambda Node.js 20.x runtime includes all @aws-sdk v3 packages, but explicitly
      # bundling them pins the exact version and avoids runtime-version drift.
      if [ -f "$dir/package.json" ]; then
        if [ ! -d "$dir/node_modules" ] || [ "$dir/package.json" -nt "$dir/node_modules/.package-lock.json" ]; then
          (cd "$dir" && npm install --omit=dev --silent) || {
            print_error "$name: npm install failed"
            return 1
          }
        fi
      fi
      print_success "$name (plain-JS, index.js present)"
      return 0
    fi

    # Pre-built lambdas: CDK uses Code.fromAsset(dist/).
    # If dist/lambda.zip exists but handler.js doesn't, extract the zip.
    # CDK uses Code.fromAsset(dist/) which uploads directory CONTENTS — it does NOT
    # open lambda.zip. So we must extract the zip to get handler.js at the top level.
    if [ -f "$dir/dist/lambda.zip" ] && [ ! -f "$dir/dist/handler.js" ]; then
      (cd "$dir/dist" && unzip -o lambda.zip -x '*.d.ts' '*.d.ts.map' '*.js.map' > /dev/null 2>&1) || {
        print_error "$name: failed to extract lambda.zip"
        return 1
      }
      print_success "$name (extracted from lambda.zip)"
    elif [ ! -d "$dir/dist" ]; then
      print_error "$name: no index.js, no dist/, and no lambda.zip — CDK deploy will fail"
      return 1
    elif [ ! -f "$dir/dist/handler.js" ]; then
      print_error "$name: dist/ exists but handler.js missing — check if lambda.zip needs to be tracked in git"
      return 1
    else
      print_success "$name (pre-built, handler.js present)"
    fi
    touch "$dir/dist/.cdkignore" 2>/dev/null || true
    return 0
  fi

  if [ -f "$dir/package.json" ]; then
    # Install dependencies if node_modules is missing or package.json is newer
    if [ ! -d "$dir/node_modules" ] || [ "$dir/package.json" -nt "$dir/node_modules/.package-lock.json" ]; then
      (cd "$dir" && npm install --omit=dev) || {
        print_error "$name: npm install failed"
        return 1
      }
    fi

    # Run build if build script exists
    if grep -q '"build"' "$dir/package.json" 2>/dev/null; then
      (cd "$dir" && npm run build) || {
        print_error "$name: npm run build failed"
        return 1
      }
    fi
  fi

  # Verify dist/ directory exists
  if [ ! -d "$dir/dist" ]; then
    print_error "$name: dist/ directory not found after build"
    return 1
  fi

  # Verify handler.js exists in dist/
  if [ ! -f "$dir/dist/handler.js" ]; then
    print_error "$name: dist/handler.js not found"
    return 1
  fi

  # Add .cdkignore so CDK bundles everything in dist/ instead of applying root .gitignore
  touch "$dir/dist/.cdkignore"

  print_success "$name"
  return 0
}

print_status "Building Lambda functions..."
FAILED=0

if $PARALLEL; then
  # Parallel build using background jobs
  PIDS=()
  for name in "${LAMBDA_DIRS[@]}"; do
    build_lambda "$name" &
    PIDS+=($!)
  done

  for i in "${!PIDS[@]}"; do
    if ! wait "${PIDS[$i]}"; then
      BUILD_ERRORS+=("${LAMBDA_DIRS[$i]}")
      FAILED=1
    fi
  done
else
  # Sequential build
  for name in "${LAMBDA_DIRS[@]}"; do
    if ! build_lambda "$name"; then
      BUILD_ERRORS+=("$name")
      FAILED=1
    fi
  done
fi

if [ $FAILED -ne 0 ]; then
  echo ""
  print_error "Build failed for: ${BUILD_ERRORS[*]}"
  exit 1
fi

echo ""
print_success "All ${#LAMBDA_DIRS[@]} Lambda functions built successfully"

# -------------------------------------------------------
# Step 3: Validate CDK synthesis (optional)
# -------------------------------------------------------
if $VALIDATE_CDK; then
  echo ""
  print_status "Validating CDK synthesis..."

  if [ ! -d "$INFRA_DIR/node_modules" ]; then
    print_status "Installing infrastructure dependencies..."
    (cd "$INFRA_DIR" && npm install --silent)
  fi

  (cd "$INFRA_DIR" && npm run build --silent && npx cdk synth --context environment=dev --quiet) || {
    print_error "CDK synthesis failed"
    exit 1
  }

  print_success "CDK synthesis validated"
fi

echo ""
print_success "Build complete!"
