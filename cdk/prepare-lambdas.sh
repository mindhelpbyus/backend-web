#!/bin/bash

# Script to prepare Lambda functions for deployment by removing unnecessary files
# This reduces the deployment package size significantly

echo "Preparing Lambda functions for deployment..."

# List of Lambda directories
LAMBDA_DIRS=(
  "../src/lambdas/appointments"
  "../src/lambdas/chatbot"
  "../src/lambdas/chatbot-websocket"
  "../src/lambdas/clinical-notes"
  "../src/lambdas/clients"
  "../src/lambdas/consultation-services"
  "../src/lambdas/therapist-aggregation"
  "../src/lambdas/therapist-availability"
  "../src/lambdas/therapist-profile"
  "../src/lambdas/therapist-search"
  "../src/lambdas/therapists"
)

for lambda_dir in "${LAMBDA_DIRS[@]}"; do
  if [ -d "$lambda_dir" ]; then
    echo "Processing $lambda_dir..."
    
    # Remove node_modules (will be bundled in dist)
    if [ -d "$lambda_dir/node_modules" ]; then
      echo "  Removing node_modules..."
      rm -rf "$lambda_dir/node_modules"
    fi
    
    # Remove test files
    if [ -d "$lambda_dir/tests" ]; then
      echo "  Removing tests..."
      rm -rf "$lambda_dir/tests"
    fi
    
    # Remove source files (we only need dist)
    if [ -d "$lambda_dir/src" ]; then
      echo "  Removing src..."
      rm -rf "$lambda_dir/src"
    fi
    
    # Remove Prisma query engine files (not needed for Lambda)
    find "$lambda_dir" -name "libquery_engine-*.node" -delete 2>/dev/null
    
    # Remove other unnecessary files
    rm -f "$lambda_dir/tsconfig.json" 2>/dev/null
    rm -f "$lambda_dir/webpack.config.js" 2>/dev/null
    rm -f "$lambda_dir/jest.config.js" 2>/dev/null
    rm -f "$lambda_dir/.eslintrc.js" 2>/dev/null
    
    echo "  Done!"
  fi
done

echo "Lambda preparation complete!"
