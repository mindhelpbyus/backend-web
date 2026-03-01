#!/bin/bash

# RDS Database Setup Script
# This script sets up the RDS database with schema and seed data

set -e

echo "🔍 Checking RDS instance status..."

# Wait for RDS to be available and publicly accessible
MAX_ATTEMPTS=20
ATTEMPT=0

while [ $ATTEMPT -lt $MAX_ATTEMPTS ]; do
  STATUS=$(aws rds describe-db-instances \
    --db-instance-identifier telehealthbackend-dev-telehealthrds26caa550-ycawcuvcfvku \
    --query 'DBInstances[0].{Status:DBInstanceStatus,PubliclyAccessible:PubliclyAccessible}' \
    --output json)
  
  DB_STATUS=$(echo $STATUS | jq -r '.Status')
  PUBLIC=$(echo $STATUS | jq -r '.PubliclyAccessible')
  
  echo "  Status: $DB_STATUS, Publicly Accessible: $PUBLIC"
  
  if [ "$DB_STATUS" = "available" ] && [ "$PUBLIC" = "true" ]; then
    echo "✅ RDS instance is ready!"
    break
  fi
  
  ATTEMPT=$((ATTEMPT + 1))
  echo "  Waiting... (attempt $ATTEMPT/$MAX_ATTEMPTS)"
  sleep 15
done

if [ $ATTEMPT -eq $MAX_ATTEMPTS ]; then
  echo "❌ Timeout waiting for RDS instance to be ready"
  exit 1
fi

# Set DATABASE_URL
export DATABASE_URL="postgresql://postgres:NafpOzsyw6FekBDaBJqt9Rf9h8ptM6go@telehealthbackend-dev-telehealthrds26caa550-ycawcuvcfvku.cyl2i04gkykn.us-east-1.rds.amazonaws.com:5432/bedrockhealth"

echo ""
echo "📦 Running Prisma migrations..."
cd prisma
npx prisma migrate deploy

if [ $? -eq 0 ]; then
  echo "✅ Migrations completed successfully!"
else
  echo "❌ Migration failed"
  exit 1
fi

echo ""
echo "🌱 Seeding database with sample data..."
node seed.js

if [ $? -eq 0 ]; then
  echo "✅ Database seeded successfully!"
else
  echo "❌ Seeding failed"
  exit 1
fi

echo ""
echo "🎉 Database setup complete!"
echo ""
echo "Database Details:"
echo "  Host: telehealthbackend-dev-telehealthrds26caa550-ycawcuvcfvku.cyl2i04gkykn.us-east-1.rds.amazonaws.com"
echo "  Port: 5432"
echo "  Database: bedrockhealth"
echo "  Username: postgres"
echo ""
echo "You can now test the API endpoints:"
echo "  curl https://xjddh43ksh.execute-api.us-east-1.amazonaws.com/therapists"
