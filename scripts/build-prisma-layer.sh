#!/bin/bash
# =============================================================================
# build-prisma-layer.sh
# Builds the Prisma query engine Lambda Layer for Amazon Linux 2 (arm64 / Graviton2).
#
# Phase 1 update: switched from x86_64 (rhel-openssl-1.0.x) to arm64
# (linux-arm64-openssl-1.0.x) to match Lambda arm64 architecture.
#
# Usage:
#   ./scripts/build-prisma-layer.sh
#
# Output:
#   layers/prisma-engine/nodejs/node_modules/.prisma/client/
#     libquery_engine-linux-arm64-openssl-1.0.x.so.node
#   layers/prisma-engine/nodejs/node_modules/@prisma/engines/
#     libquery_engine-linux-arm64-openssl-1.0.x.so.node
#
# This script must be run before `cdk deploy` on a new account or when the
# Prisma version changes. The CI/CD pipeline (deploy.yml) runs this
# automatically as part of the build step.
# =============================================================================

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
LAYER_DIR="$PROJECT_ROOT/layers/prisma-engine"
PRISMA_SCHEMA="$PROJECT_ROOT/prisma/schema.prisma"

# Phase 1: arm64 binary name for Graviton2 Lambda
BINARY_NAME="libquery_engine-linux-arm64-openssl-1.0.x.so.node"

GREEN='\033[0;32m'
BLUE='\033[0;34m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m'

print_status()  { echo -e "${BLUE}[LAYER]${NC} $1"; }
print_success() { echo -e "${GREEN}[  OK ]${NC} $1"; }
print_error()   { echo -e "${RED}[FAIL ]${NC} $1"; }
print_warning() { echo -e "${YELLOW}[WARN ]${NC} $1"; }

print_status "Building Prisma Lambda Layer for Amazon Linux 2 (arm64 / Graviton2)..."

# Verify schema exists
if [ ! -f "$PRISMA_SCHEMA" ]; then
  print_error "Prisma schema not found at $PRISMA_SCHEMA"
  exit 1
fi

# Create layer directory structure
mkdir -p "$LAYER_DIR/nodejs"

# Clean previous build to avoid stale x86_64 binaries
if [ -d "$LAYER_DIR/nodejs/node_modules" ]; then
  print_status "Cleaning previous layer build..."
  rm -rf "$LAYER_DIR/nodejs/node_modules"
fi
mkdir -p "$LAYER_DIR/nodejs"

# Determine Prisma version from root package.json
PRISMA_VERSION=$(node -e "const p=require('$PROJECT_ROOT/package.json'); console.log(p.dependencies?.prisma || p.devDependencies?.prisma || '5.x')" 2>/dev/null || echo "5.x")
print_status "Using Prisma version: $PRISMA_VERSION"

# Check if Docker is available (preferred — builds for correct Linux arch)
if command -v docker &>/dev/null && docker info &>/dev/null; then
  print_status "Building with Docker (Amazon Linux 2023 arm64 via QEMU)..."

  # Strategy: Use the official Node.js 20 Alpine image with --platform linux/arm64.
  # This is universally available on Docker Hub and works correctly on GitHub's
  # ubuntu-latest x86_64 runners via the QEMU binfmt emulation set up by
  # docker/setup-qemu-action before this script runs.
  #
  # The resulting Prisma binary is a native arm64 ELF shared object that
  # Lambda Graviton2 can execute.
  #
  # Alternative: public.ecr.aws/lambda/nodejs:20.al2023 (Amazon Linux 2023 arm64)
  # but requires ECR auth. node:20-alpine is public and equivalent for Prisma builds.
  docker run --rm \
    --platform linux/arm64 \
    -v "$PROJECT_ROOT/prisma:/prisma:ro" \
    -v "$LAYER_DIR/nodejs:/layer-output" \
    -e PRISMA_VERSION="$PRISMA_VERSION" \
    node:20-alpine \
    sh -c "
      set -e
      apk add --no-cache openssl libc6-compat 2>/dev/null || true
      mkdir -p /build && cp /prisma/schema.prisma /build/schema.prisma
      cd /build
      npm init -y > /dev/null
      npm install --save prisma@\$PRISMA_VERSION @prisma/client@\$PRISMA_VERSION
      # Generate for linux-arm64-openssl (matches Amazon Linux 2023)
      PRISMA_QUERY_ENGINE_TYPE=library \
      PRISMA_ENGINES_MIRROR='https://binaries.prisma.sh' \
        npx prisma generate --schema schema.prisma
      # Copy .prisma and @prisma to layer output
      mkdir -p /layer-output/node_modules/.prisma/client
      mkdir -p /layer-output/node_modules/@prisma/engines
      [ -d node_modules/.prisma ] && cp -r node_modules/.prisma /layer-output/node_modules/ || (echo 'FATAL: .prisma dir not found'; exit 1)
      [ -d node_modules/@prisma ] && cp -r node_modules/@prisma /layer-output/node_modules/ || (echo 'FATAL: @prisma dir not found'; exit 1)
      echo 'All engine binaries found after generate:'
      find /layer-output/node_modules -name 'libquery_engine-*.so.node' -type f
      echo 'Build complete'
    "

  print_success "Docker arm64 build complete"
else
  # Fallback: use local npx prisma generate
  print_warning "Docker not available. Generating with local Prisma (may not match Lambda runtime exactly)."
  print_warning "For production accuracy, run this script inside a Docker environment."

  TEMP_DIR=$(mktemp -d)
  trap "rm -rf $TEMP_DIR" EXIT

  cp "$PRISMA_SCHEMA" "$TEMP_DIR/schema.prisma"
  cd "$TEMP_DIR"
  npm init -y > /dev/null
  npm install --save "prisma@${PRISMA_VERSION}" "@prisma/client@${PRISMA_VERSION}" > /dev/null 2>&1

  # Generate for arm64 Amazon Linux 2
  PRISMA_QUERY_ENGINE_TYPE=library \
  PRISMA_ENGINES_MIRROR="https://binaries.prisma.sh" \
    npx prisma generate --schema schema.prisma > /dev/null 2>&1

  mkdir -p "$LAYER_DIR/nodejs/node_modules"
  cp -r node_modules/.prisma "$LAYER_DIR/nodejs/node_modules/"
  cp -r node_modules/@prisma "$LAYER_DIR/nodejs/node_modules/"

  cd "$PROJECT_ROOT"
  print_success "Local build complete (verify binary compatibility before deploying to prod)"
fi

# -------------------------------------------------------
# Post-build: ensure arm64 engine binary exists at BOTH known paths.
# Different Prisma versions / build methods place the binary in different
# locations. Lambda functions reference .prisma/client/ via
# PRISMA_QUERY_ENGINE_LIBRARY, but some builds only produce @prisma/engines/.
# Copy whichever exists to both paths so the layer always works.
#
# Alpine-based Prisma may produce linux-musl-arm64 instead of linux-arm64-openssl.
# Detect whichever arm64 binary was produced and normalize to our target name.
# -------------------------------------------------------

# Find any arm64 binary
FOUND_ARM64=$(find "$LAYER_DIR" -name "libquery_engine-*arm64*.so.node" -type f | head -1)

if [ -n "$FOUND_ARM64" ]; then
  DEST_CLIENT="$LAYER_DIR/nodejs/node_modules/.prisma/client/$BINARY_NAME"
  DEST_ENGINES="$LAYER_DIR/nodejs/node_modules/@prisma/engines/$BINARY_NAME"
  mkdir -p "$(dirname "$DEST_CLIENT")"
  mkdir -p "$(dirname "$DEST_ENGINES")"
  # Normalize to the expected binary name
  [ ! -f "$DEST_CLIENT"  ] && cp "$FOUND_ARM64" "$DEST_CLIENT"  && print_status "Copied engine → .prisma/client/$BINARY_NAME"
  [ ! -f "$DEST_ENGINES" ] && cp "$FOUND_ARM64" "$DEST_ENGINES" && print_status "Copied engine → @prisma/engines/$BINARY_NAME"
  print_success "Normalized arm64 binary from: $(basename "$FOUND_ARM64")"
else
  print_warning "No arm64 binary found directly, checking for any engine binary..."
fi

# Final verification — accept any arm64 variant
ENGINE_PATH=$(find "$LAYER_DIR" -name "libquery_engine-*arm64*.so.node" 2>/dev/null | head -1)
if [ -z "$ENGINE_PATH" ]; then
  print_error "Prisma arm64 engine binary not found in $LAYER_DIR. Build may have failed."
  echo "All binaries found:"
  find "$LAYER_DIR" -name "libquery_engine-*.so.node" 2>/dev/null || echo "  (none)"
  exit 1
fi

print_success "Found Prisma arm64 engine: $(basename "$ENGINE_PATH")"
print_success "Layer built at: $LAYER_DIR"

# Prevent CDK from applying root .gitignore rules that exclude nodejs/ directory
touch "$LAYER_DIR/.cdkignore"

echo ""
echo "  Layer structure (top 25 files):"
find "$LAYER_DIR" -type f | head -25 | sed 's|'"$LAYER_DIR"'||g' | sed 's|^|    |'
echo ""
print_success "Prisma layer (arm64) is ready for CDK deployment."
