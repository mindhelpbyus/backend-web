#!/usr/bin/env bash
set -euo pipefail
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

echo "Building healthcare lambdas..."

# Install dependencies at root level for development
echo "Installing dependencies at root level..."
pushd "$ROOT_DIR" > /dev/null
npm install
popd > /dev/null

echo "Building clients lambda..."
pushd "$ROOT_DIR/src/lambdas/clients" > /dev/null
# Use root node_modules for TypeScript compilation
PATH="$ROOT_DIR/node_modules/.bin:$PATH" npm run build
if [ ! -d "dist" ]; then
  echo "clients dist not generated"
  exit 1
fi
popd > /dev/null
echo "Clients lambda build complete."

echo "Building therapist-basic-info lambda..."
pushd "$ROOT_DIR/src/lambdas/therapist-basic-info" > /dev/null
# Use root node_modules for TypeScript compilation
PATH="$ROOT_DIR/node_modules/.bin:$PATH" npm run build
if [ ! -d "dist" ]; then
  echo "therapist-basic-info dist not generated"
  exit 1
fi
popd > /dev/null
echo "Therapist-basic-info lambda build complete."

echo "Building therapist-profile lambda..."
pushd "$ROOT_DIR/src/lambdas/therapist-profile" > /dev/null
# Use root node_modules for TypeScript compilation
PATH="$ROOT_DIR/node_modules/.bin:$PATH" npm run build
if [ ! -d "dist" ]; then
  echo "therapist-profile dist not generated"
  exit 1
fi
popd > /dev/null
echo "Therapist-profile lambda build complete."

echo "Building appointments lambda..."
pushd "$ROOT_DIR/src/lambdas/appointments" > /dev/null
# Use root node_modules for TypeScript compilation
PATH="$ROOT_DIR/node_modules/.bin:$PATH" npm run build
if [ ! -d "dist" ]; then
  echo "appointments dist not generated"
  exit 1
fi
popd > /dev/null
echo "Appointments lambda build complete."

echo "Building chatbot lambda..."
pushd "$ROOT_DIR/src/lambdas/chatbot" > /dev/null
# Use root node_modules for TypeScript compilation
PATH="$ROOT_DIR/node_modules/.bin:$PATH" npm run build
if [ ! -d "dist" ]; then
  echo "chatbot dist not generated"
  exit 1
fi
popd > /dev/null
echo "Chatbot lambda build complete."

echo "Building chatbot-websocket lambda..."
pushd "$ROOT_DIR/src/lambdas/chatbot-websocket" > /dev/null
# Use root node_modules for TypeScript compilation
PATH="$ROOT_DIR/node_modules/.bin:$PATH" npm run build
if [ ! -d "dist" ]; then
  echo "chatbot-websocket dist not generated"
  exit 1
fi
popd > /dev/null
echo "Chatbot-websocket lambda build complete."

echo "Building therapist-availability lambda..."
pushd "$ROOT_DIR/src/lambdas/therapist-availability" > /dev/null
# Use root node_modules for TypeScript compilation
PATH="$ROOT_DIR/node_modules/.bin:$PATH" npm run build
if [ ! -d "dist" ]; then
  echo "therapist-availability dist not generated"
  exit 1
fi
popd > /dev/null
echo "Therapist-availability lambda build complete."

echo "Building therapist-aggregation lambda..."
pushd "$ROOT_DIR/src/lambdas/therapist-aggregation" > /dev/null
# Use root node_modules for TypeScript compilation
PATH="$ROOT_DIR/node_modules/.bin:$PATH" npm run build
if [ ! -d "dist" ]; then
  echo "therapist-aggregation dist not generated"
  exit 1
fi
popd > /dev/null
echo "Therapist-aggregation lambda build complete."

echo "Building therapist-search lambda..."
pushd "$ROOT_DIR/src/lambdas/therapist-search" > /dev/null
# Use root node_modules for TypeScript compilation
PATH="$ROOT_DIR/node_modules/.bin:$PATH" npm run build
if [ ! -d "dist" ]; then
  echo "therapist-search dist not generated"
  exit 1
fi
popd > /dev/null
echo "Therapist-search lambda build complete."

echo "All lambda builds complete."
echo "Note: Dependencies will be bundled by CDK during deployment."
