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

