#!/usr/bin/env bash
set -euo pipefail
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

echo "Building healthcare lambdas..."

# Install dependencies at root level for development
echo "Installing dependencies at root level..."
pushd "$ROOT_DIR" > /dev/null
npm install
popd > /dev/null

echo "Building patients lambda..."
pushd "$ROOT_DIR/src/lambdas/patients" > /dev/null
# Use root node_modules for TypeScript compilation
PATH="$ROOT_DIR/node_modules/.bin:$PATH" npm run build
if [ ! -d "dist" ]; then
  echo "patients dist not generated"
  exit 1
fi
popd > /dev/null
echo "Patients lambda build complete."

echo "Building doctors lambda..."
pushd "$ROOT_DIR/src/lambdas/doctors" > /dev/null
# Use root node_modules for TypeScript compilation
PATH="$ROOT_DIR/node_modules/.bin:$PATH" npm run build
if [ ! -d "dist" ]; then
  echo "doctors dist not generated"
  exit 1
fi
popd > /dev/null
echo "Doctors lambda build complete."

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

echo "Building consultation-services lambda..."
pushd "$ROOT_DIR/src/lambdas/consultation-services" > /dev/null
# Use root node_modules for TypeScript compilation
PATH="$ROOT_DIR/node_modules/.bin:$PATH" npm run build
if [ ! -d "dist" ]; then
  echo "consultation-services dist not generated"
  exit 1
fi
popd > /dev/null
echo "Consultation-services lambda build complete."

echo "All lambda builds complete."
echo "Note: Dependencies will be bundled by CDK during deployment."
