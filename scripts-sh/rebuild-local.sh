#!/bin/bash

# Simple rebuild script for local development
# This script rebuilds Lambda functions, SAM, and restarts services

echo "🔄 Rebuilding local development environment..."

# Build Lambda functions
echo "📦 Building Lambda functions..."
npm run build

# Build SAM artifacts
echo "🏗️  Building SAM artifacts..."
sam build

# Stop existing SAM process
echo "🛑 Stopping existing SAM process..."
pkill -f "sam local start-api" 2>/dev/null || true

# Wait a moment for cleanup
sleep 2

# Start SAM Local API
echo "🚀 Starting SAM Local API..."
nohup sam local start-api --port 3000 --env-vars env.json > sam-local.log 2>&1 &

# Wait for SAM to start
echo "⏳ Waiting for SAM to start..."
sleep 10

# Test if SAM is running
if curl -s http://localhost:3000/ > /dev/null 2>&1; then
    echo "✅ SAM Local API is running on http://localhost:3000"
else
    echo "❌ SAM Local API failed to start"
    exit 1
fi

# Restart API Explorer to reflect any changes
echo "🔄 Restarting API Explorer..."
pkill -f "serve-api-explorer.py" 2>/dev/null || true
sleep 2
python3 scripts/serve-api-explorer.py &
sleep 3

echo "✅ Rebuild complete!"
echo ""
echo "🌐 Services running:"
echo "  📡 SAM Local API:    http://localhost:3000"
echo "  🗄️  DynamoDB Local:   http://localhost:8000"
echo "  🔍 API Explorer:     http://localhost:8080"
echo ""
echo "📋 Quick test commands:"
echo "  curl http://localhost:3000/doctors/basic"
echo "  curl http://localhost:3000/doctors/doctor-1-1761699165249/profile"
echo ""
echo "📝 View logs: tail -f sam-local.log"