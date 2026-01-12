#!/bin/bash

# Quick rebuild - one-liner version
npm run build && sam build && pkill -f "sam local start-api" && sleep 2 && nohup sam local start-api --port 3000 --env-vars env.json > sam-local.log 2>&1 & && echo "✅ Quick rebuild complete! SAM restarting..." && sleep 8 && echo "🚀 Ready at http://localhost:3000"