# Telehealth Backend

Backend system for the telehealth platform with AWS CDK and Lambda.

## Documentation

For comprehensive documentation, see the [docs](./docs/README.md) directory.

## Quick Start

```bash
# Install dependencies
npm install

# Start local development
npm run dev:start

# Run tests
npm test
```

## Database Setup

### Running Migrations

```bash
npm run db:migrate
```

### Seeding Data

The project includes several seed scripts for populating the database with test data:

#### Seed All Data
```bash
npm run db:seed
```

#### Seed Specific Data

**Seed Patients:**
```bash
npm run seed
```

**Seed PostgreSQL Data:**
```bash
npm run seed:postgres
```

**Seed Daily Moods:**
```bash
npm run seed:moods
```

The mood seed script will:
- Find all users with role 'client'
- Generate 10-20 mood entries per client
- Spread entries across the last 30 days
- Include variety of moods: Happy, Sad, Anxious, Calm, Angry, Excited, Tired, Grateful
- Use idempotent seeding (can be run multiple times safely)

**Note:** Make sure to seed users/clients first before running the mood seed script.

## Development

### Local Development
```bash
npm run dev:local
```

### Build
```bash
npm run build
```

### Deploy
```bash
# Development environment
npm run deploy:dev

# Staging environment
npm run deploy:staging

# Production environment
npm run deploy:prod
```

## Testing

```bash
# Run all tests
npm test

# Run unit tests
npm run test:unit

# Run integration tests
npm run test:integration

# Run e2e tests
npm run test:e2e

# Run with coverage
npm run test:coverage
```

## Project Structure

```
backend-initial/
├── docs/              # Comprehensive documentation
├── infrastructure/    # AWS CDK infrastructure code
├── prisma/           # Database schema and migrations
│   └── seeds/        # Database seed scripts
├── src/              # Source code
│   ├── lambdas/      # Lambda function handlers
│   ├── lib/          # Shared libraries and services
│   └── shared/       # Shared utilities
├── scripts/          # Utility scripts
└── tests/            # Test suites
```

## License

MIT
