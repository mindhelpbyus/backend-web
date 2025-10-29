#!/bin/bash

# Cleanup script for duplicate test files and ad-hoc testing scripts
# This script removes duplicate HTML explorers and testing interfaces

set -e

echo "🧹 Cleaning up duplicate test files and ad-hoc testing scripts..."

# Remove duplicate HTML explorers (keep only the normalized one)
echo "📄 Removing duplicate HTML explorers..."

# Keep api-explorer-normalized.html as the main explorer
# Remove other explorers
if [ -f "api-explorer.html" ]; then
    echo "  - Removing api-explorer.html"
    rm -f "api-explorer.html"
fi

if [ -f "api-explorer.html.bak" ]; then
    echo "  - Removing api-explorer.html.bak"
    rm -f "api-explorer.html.bak"
fi

if [ -f "api-explorer-aws.html" ]; then
    echo "  - Removing api-explorer-aws.html"
    rm -f "api-explorer-aws.html"
fi

if [ -f "api-explorer-local-dev.html" ]; then
    echo "  - Removing api-explorer-local-dev.html"
    rm -f "api-explorer-local-dev.html"
fi

if [ -f "api-explorer-normalized.html.bak" ]; then
    echo "  - Removing api-explorer-normalized.html.bak"
    rm -f "api-explorer-normalized.html.bak"
fi

# Remove ad-hoc testing scripts
echo "🧪 Removing ad-hoc testing scripts..."

ad_hoc_scripts=(
    "test-appointment-payload.json"
    "test-consultation-service-fixed.js"
    "test-consultation-services-api.js"
    "test-consultation-services-complete.js"
    "test-consultation-services-fixed.js"
    "test-curl-aws.sh"
    "test-direct-aws.py"
    "test-doctor-basic-info-api.js"
    "test-normalized-api.js"
    "test-payload.json"
    "test-post-endpoint.js"
    "test-websocket-connection.js"
)

for script in "${ad_hoc_scripts[@]}"; do
    if [ -f "$script" ]; then
        echo "  - Removing $script"
        rm -f "$script"
    fi
done

# Remove duplicate test files from lambda directories
echo "🔄 Removing duplicate test files from lambda directories..."

# Remove duplicate test files in patients lambda
if [ -f "src/lambdas/patients/tests/patients-post.test.ts" ] && [ -f "src/lambdas/patients/tests/integration/patients-post.test.ts" ]; then
    echo "  - Removing duplicate patients-post.test.ts"
    rm -f "src/lambdas/patients/tests/patients-post.test.ts"
fi

if [ -f "src/lambdas/patients/tests/simple-connection.test.ts" ] && [ -f "src/lambdas/patients/tests/integration/simple-connection.test.ts" ]; then
    echo "  - Removing duplicate simple-connection.test.ts"
    rm -f "src/lambdas/patients/tests/simple-connection.test.ts"
fi

# Remove old test setup files that are now consolidated
old_test_files=(
    "src/lambdas/patients/tests/setup.ts"
    "src/lambdas/patients/tests/test-api.ts"
)

for file in "${old_test_files[@]}"; do
    if [ -f "$file" ]; then
        echo "  - Removing $file (consolidated into unified test infrastructure)"
        rm -f "$file"
    fi
done

# Remove duplicate jest configs (keep individual ones for now, but note they're superseded)
echo "📝 Noting superseded configurations..."
echo "  ℹ️  Individual lambda jest.config.js files are superseded by unified config"
echo "  ℹ️  Root jest.config.js is superseded by tests/config/jest.config.js"

# Remove old integration test files from src/local-dev
echo "🔧 Removing old integration test files..."

old_integration_files=(
    "src/local-dev/integration-test-standalone.ts"
    "src/local-dev/simple-integration-test.ts"
    "src/local-dev/integration-tests.ts"
    "src/local-dev/comprehensive-test-runner.ts"
    "src/local-dev/validation-system.test.ts"
)

for file in "${old_integration_files[@]}"; do
    if [ -f "$file" ]; then
        echo "  - Removing $file (replaced by unified test infrastructure)"
        rm -f "$file"
    fi
done

# Create a migration notice
echo "📋 Creating migration notice..."
cat > TESTING_MIGRATION_NOTICE.md << 'EOF'
# Testing Infrastructure Migration Notice

## What Changed

The testing infrastructure has been consolidated and modernized:

### Removed Files

#### Duplicate HTML Explorers
- `api-explorer.html` (legacy)
- `api-explorer-aws.html` (AWS-specific)
- `api-explorer-local-dev.html` (local dev specific)
- `*.html.bak` (backup files)

**Replacement:** Use `api-explorer-normalized.html` as the single API explorer interface.

#### Ad-hoc Testing Scripts
- `test-*.js` files in root directory
- `test-*.py` files in root directory
- `test-*.json` payload files
- `test-*.sh` curl scripts

**Replacement:** Use the unified test infrastructure in `tests/` directory.

#### Duplicate Test Files
- Duplicate test files in lambda directories
- Old integration test files in `src/local-dev/`

**Replacement:** Consolidated into `tests/unit/`, `tests/integration/`, and `tests/e2e/`.

### New Testing Structure

```
tests/
├── unit/           # Unit tests
├── integration/    # Integration tests  
├── e2e/           # End-to-end tests
├── helpers/       # Shared test utilities
└── config/        # Test configuration
```

### New Test Commands

```bash
npm run test:unit          # Run unit tests
npm run test:integration   # Run integration tests
npm run test:e2e          # Run end-to-end tests
npm run test:all          # Run all tests
npm run test:coverage     # Run with coverage
npm run test:watch        # Run in watch mode
npm run test:health       # Health check
```

## Migration Benefits

1. **Consistency:** Unified test structure across all components
2. **Maintainability:** Single source of truth for test configuration
3. **Efficiency:** Shared test utilities and data factories
4. **Clarity:** Clear separation between unit, integration, and e2e tests
5. **Reliability:** Consistent test setup and teardown procedures

## Next Steps

1. Update any CI/CD pipelines to use new test commands
2. Update documentation references to old test files
3. Train team members on new testing structure
4. Remove references to old HTML explorers in documentation

EOF

echo "✅ Cleanup completed!"
echo ""
echo "📋 Summary:"
echo "  - Removed duplicate HTML explorers"
echo "  - Removed ad-hoc testing scripts"
echo "  - Removed duplicate test files"
echo "  - Created unified test infrastructure"
echo "  - Generated migration notice"
echo ""
echo "🔗 Next steps:"
echo "  1. Review TESTING_MIGRATION_NOTICE.md"
echo "  2. Update documentation to reference new test structure"
echo "  3. Run 'npm run test:health' to verify test environment"
echo "  4. Run 'npm run test:all' to execute unified tests"