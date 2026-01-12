#!/bin/bash

set -e

echo "🔄 Starting rebuild and restart process..."

# Clean build artifacts
echo "🧹 Cleaning build artifacts..."
rm -rf dist/
rm -rf src/lambdas/*/dist/
rm -rf src/lambdas/*/node_modules/

# Install dependencies
echo "📦 Installing dependencies..."
npm install

# Build lambdas
echo "🔨 Building lambdas..."
npm run build

# Start local development server in background
echo "🚀 Starting local development server..."
npm run dev &
DEV_PID=$!

# Wait for server to start
echo "⏳ Waiting for server to start..."
sleep 5

# Validate API endpoints
echo "🔍 Validating API endpoints..."

API_BASE_URL="http://localhost:3001"
HEALTH_CHECK_PASSED=false

# Check if server is responding
for i in {1..10}; do
  if curl -s "$API_BASE_URL/clients" > /dev/null 2>&1; then
    echo "✅ Server is responding"
    HEALTH_CHECK_PASSED=true
    break
  fi
  echo "⏳ Attempt $i/10: Waiting for server..."
  sleep 2
done

if [ "$HEALTH_CHECK_PASSED" = false ]; then
  echo "❌ Server failed to start or is not responding"
  kill $DEV_PID 2>/dev/null || true
  exit 1
fi

# Test key endpoints
echo "🧪 Testing key API endpoints..."

# Test clients endpoint
echo "Testing GET /clients..."
if curl -s "$API_BASE_URL/clients" > /dev/null 2>&1; then
  echo "✅ GET /clients - OK"
else
  echo "❌ GET /clients - FAILED"
fi

# Test therapist-availability endpoint
echo "Testing GET /therapists/availability..."
if curl -s "$API_BASE_URL/therapists/availability" > /dev/null 2>&1; then
  echo "✅ GET /therapists/availability - OK"
else
  echo "⚠️  GET /therapists/availability - Not available (expected if not configured)"
fi

echo ""
echo "✅ Rebuild and restart complete!"
echo "📝 Server is running at $API_BASE_URL"
echo "🛑 To stop the server, press Ctrl+C or run: kill $DEV_PID"
echo ""

# Keep the script running to maintain the server
wait $DEV_PID
