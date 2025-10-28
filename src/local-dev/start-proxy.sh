#!/bin/bash

# Start Local Development Proxy Server
# This script starts the Express.js proxy server for local development

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

echo -e "${BLUE}🚀 Starting Local Development Proxy Server${NC}"

# Check if Node.js is installed
if ! command -v node &> /dev/null; then
    echo -e "${RED}❌ Node.js is not installed. Please install Node.js first.${NC}"
    exit 1
fi

# Check if TypeScript is available
if ! command -v ts-node &> /dev/null; then
    echo -e "${YELLOW}⚠️  ts-node not found globally, using npx...${NC}"
    TS_NODE_CMD="npx ts-node"
else
    TS_NODE_CMD="ts-node"
fi

# Set environment variables
export NODE_ENV=local
export LOG_LEVEL=debug

# Get the directory of this script
SCRIPT_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" &> /dev/null && pwd )"
PROJECT_ROOT="$( cd "$SCRIPT_DIR/../.." &> /dev/null && pwd )"

echo -e "${BLUE}📁 Project root: ${PROJECT_ROOT}${NC}"
echo -e "${BLUE}🔧 Script directory: ${SCRIPT_DIR}${NC}"

# Change to project root
cd "$PROJECT_ROOT"

# Install dependencies if node_modules doesn't exist
if [ ! -d "node_modules" ]; then
    echo -e "${YELLOW}📦 Installing dependencies...${NC}"
    npm install
fi

# Check if configuration files exist
CONFIG_DIR="$SCRIPT_DIR/config"
if [ ! -f "$CONFIG_DIR/local.env" ]; then
    echo -e "${RED}❌ Configuration file not found: $CONFIG_DIR/local.env${NC}"
    echo -e "${YELLOW}💡 Please ensure the configuration files are set up correctly.${NC}"
    exit 1
fi

echo -e "${GREEN}✅ Configuration files found${NC}"

# Start the proxy server
echo -e "${GREEN}🌟 Starting proxy server...${NC}"
echo -e "${BLUE}📊 Environment: local${NC}"
echo -e "${BLUE}🔍 Health check will be available at: http://localhost:3001/health${NC}"
echo -e "${BLUE}🛑 Press Ctrl+C to stop the server${NC}"
echo ""

# Run the proxy server
$TS_NODE_CMD "$SCRIPT_DIR/proxy-server.ts"