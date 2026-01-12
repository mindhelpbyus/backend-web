#!/bin/bash

# Script to run Prisma migrations for RDS database setup
# Usage: ./scripts/run-prisma-migrations.sh [environment]

set -e

ENVIRONMENT=${1:-dev}
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"

echo "🔄 Running Prisma migrations for environment: $ENVIRONMENT"

# Check if .env file exists
if [ ! -f "$PROJECT_ROOT/.env" ]; then
    echo "❌ Error: .env file not found in project root"
    echo "Please create .env file with DATABASE_URL configured"
    exit 1
fi

# Load environment variables
export $(cat "$PROJECT_ROOT/.env" | grep -v '^#' | xargs)

# Check if DATABASE_URL is set
if [ -z "$DATABASE_URL" ]; then
    echo "❌ Error: DATABASE_URL environment variable not set"
    exit 1
fi

echo "📦 Installing Prisma dependencies..."
cd "$PROJECT_ROOT"
npm install

echo "🗄️  Running Prisma migrations..."
npx prisma migrate deploy

echo "✅ Prisma migrations completed successfully"

# Generate Prisma client
echo "🔧 Generating Prisma client..."
npx prisma generate

echo "✨ Database setup complete!"
