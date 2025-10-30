# Prerequisites

This guide covers all the software and tools you need to develop, test, and deploy the Telehealth API.

## Required Software

### 1. Node.js (v18 or later)

**Why needed**: Runtime for Lambda functions and development tools

**Installation**:

#### Using Node Version Manager (Recommended)
```bash
# Install nvm (macOS/Linux)
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.0/install.sh | bash

# Restart terminal or source profile
source ~/.bashrc

# Install and use Node.js 18
nvm install 18
nvm use 18
nvm alias default 18

# Verify installation
node --version  # Should show v18.x.x
npm --version   # Should show 9.x.x or later
```

#### Direct Installation
- **macOS**: Download from [nodejs.org](https://nodejs.org/) or use Homebrew: `brew install node@18`
- **Windows**: Download installer from [nodejs.org](https://nodejs.org/)
- **Linux**: Use package manager: `sudo apt install nodejs npm` (Ubuntu/Debian)

### 2. Docker & Docker Compose

**Why needed**: Local DynamoDB, service containerization, and development environment

**Installation**:

#### Docker Desktop (Recommended for macOS/Windows)
1. Download from [docker.com/products/docker-desktop](https://www.docker.com/products/docker-desktop)
2. Install and start Docker Desktop
3. Verify installation:
   ```bash
   docker --version
   docker-compose --version
   ```

#### Linux Installation
```bash
# Install Docker
curl -fsSL https://get.docker.com -o get-docker.sh
sudo sh get-docker.sh

# Install Docker Compose
sudo curl -L "https://github.com/docker/compose/releases/latest/download/docker-compose-$(uname -s)-$(uname -m)" -o /usr/local/bin/docker-compose
sudo chmod +x /usr/local/bin/docker-compose

# Add user to docker group
sudo usermod -aG docker $USER
# Log out and back in for group changes to take effect
```

### 3. AWS SAM CLI

**Why needed**: Local Lambda development and testing

**Installation**:

#### Using pip (Recommended)
```bash
# Install AWS SAM CLI
pip install aws-sam-cli

# Verify installation
sam --version
```

#### Alternative Installation Methods
- **macOS**: `brew install aws-sam-cli`
- **Windows**: Download MSI installer from [AWS SAM releases](https://github.com/aws/aws-sam-cli/releases)
- **Linux**: Follow [AWS SAM installation guide](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/serverless-sam-cli-install.html)

### 4. Git

**Why needed**: Version control and repository management

**Installation**:
- **macOS**: `brew install git` or use Xcode Command Line Tools
- **Windows**: Download from [git-scm.com](https://git-scm.com/)
- **Linux**: `sudo apt install git` (Ubuntu/Debian) or equivalent

**Verify**: `git --version`

## Optional but Recommended

### 1. AWS CLI

**Why useful**: AWS resource management and debugging

**Installation**:
```bash
# Using pip
pip install awscli

# Or download installer from AWS
# https://aws.amazon.com/cli/
```

**Configuration** (for AWS deployment):
```bash
aws configure
# Enter your AWS Access Key ID, Secret Access Key, region, and output format
```

### 2. Python 3.8+

**Why needed**: CDK deployment and some utility scripts

**Installation**:
- **macOS**: `brew install python3` or use system Python
- **Windows**: Download from [python.org](https://python.org/)
- **Linux**: Usually pre-installed, or `sudo apt install python3 python3-pip`

### 3. Java 8+ (for DynamoDB Local)

**Why needed**: DynamoDB Local requires Java runtime

**Installation**:
- **macOS**: `brew install openjdk@11`
- **Windows**: Download from [Oracle](https://www.oracle.com/java/technologies/downloads/) or [OpenJDK](https://openjdk.org/)
- **Linux**: `sudo apt install openjdk-11-jdk`

### 4. Visual Studio Code

**Why recommended**: Excellent TypeScript support and debugging

**Installation**:
1. Download from [code.visualstudio.com](https://code.visualstudio.com/)
2. Install recommended extensions:
   - TypeScript and JavaScript Language Features
   - AWS Toolkit
   - Docker
   - REST Client

## Development Environment Setup

### 1. Verify All Prerequisites

Run this verification script to check your setup:

```bash
# Create a verification script
cat > verify-prerequisites.sh << 'EOF'
#!/bin/bash

echo "🔍 Verifying Prerequisites..."
echo

# Check Node.js
if command -v node &> /dev/null; then
    NODE_VERSION=$(node --version)
    echo "✅ Node.js: $NODE_VERSION"
    if [[ "$NODE_VERSION" < "v18" ]]; then
        echo "⚠️  Warning: Node.js v18+ recommended"
    fi
else
    echo "❌ Node.js: Not installed"
fi

# Check npm
if command -v npm &> /dev/null; then
    NPM_VERSION=$(npm --version)
    echo "✅ npm: $NPM_VERSION"
else
    echo "❌ npm: Not installed"
fi

# Check Docker
if command -v docker &> /dev/null; then
    DOCKER_VERSION=$(docker --version)
    echo "✅ Docker: $DOCKER_VERSION"
else
    echo "❌ Docker: Not installed"
fi

# Check Docker Compose
if command -v docker-compose &> /dev/null; then
    COMPOSE_VERSION=$(docker-compose --version)
    echo "✅ Docker Compose: $COMPOSE_VERSION"
else
    echo "❌ Docker Compose: Not installed"
fi

# Check AWS SAM CLI
if command -v sam &> /dev/null; then
    SAM_VERSION=$(sam --version)
    echo "✅ AWS SAM CLI: $SAM_VERSION"
else
    echo "❌ AWS SAM CLI: Not installed"
fi

# Check Git
if command -v git &> /dev/null; then
    GIT_VERSION=$(git --version)
    echo "✅ Git: $GIT_VERSION"
else
    echo "❌ Git: Not installed"
fi

# Check Python (optional)
if command -v python3 &> /dev/null; then
    PYTHON_VERSION=$(python3 --version)
    echo "✅ Python: $PYTHON_VERSION"
else
    echo "⚠️  Python: Not installed (optional for CDK)"
fi

# Check Java (optional)
if command -v java &> /dev/null; then
    JAVA_VERSION=$(java -version 2>&1 | head -n 1)
    echo "✅ Java: $JAVA_VERSION"
else
    echo "⚠️  Java: Not installed (optional for DynamoDB Local)"
fi

# Check AWS CLI (optional)
if command -v aws &> /dev/null; then
    AWS_VERSION=$(aws --version)
    echo "✅ AWS CLI: $AWS_VERSION"
else
    echo "⚠️  AWS CLI: Not installed (optional)"
fi

echo
echo "🎯 Prerequisites check complete!"
EOF

chmod +x verify-prerequisites.sh
./verify-prerequisites.sh
```

### 2. Configure Development Environment

#### Set up npm configuration (optional)
```bash
# Set npm registry (if using private registry)
npm config set registry https://registry.npmjs.org/

# Set npm cache directory
npm config set cache ~/.npm-cache

# Enable package-lock
npm config set package-lock true
```

#### Configure Git (if not already done)
```bash
git config --global user.name "Your Name"
git config --global user.email "your.email@example.com"
git config --global init.defaultBranch main
```

## System Requirements

### Minimum Hardware Requirements
- **RAM**: 8GB (16GB recommended for optimal performance)
- **Storage**: 10GB free space for dependencies and Docker images
- **CPU**: Multi-core processor (4+ cores recommended)

### Operating System Support
- **macOS**: 10.15+ (Catalina or later)
- **Windows**: Windows 10/11 with WSL2 (recommended) or native
- **Linux**: Ubuntu 18.04+, CentOS 7+, or equivalent

### Network Requirements
- **Internet Connection**: Required for downloading dependencies and AWS services
- **Ports**: Ensure these ports are available:
  - 3000 (SAM Local)
  - 3001 (API Proxy)
  - 8000 (DynamoDB Local)
  - 8001 (DynamoDB Admin)
  - 8080 (API Explorer)

## IDE and Editor Setup

### Visual Studio Code (Recommended)

#### Required Extensions
```bash
# Install VS Code extensions via command line
code --install-extension ms-vscode.vscode-typescript-next
code --install-extension amazonwebservices.aws-toolkit-vscode
code --install-extension ms-azuretools.vscode-docker
code --install-extension humao.rest-client
```

#### Workspace Settings
Create `.vscode/settings.json`:
```json
{
  "typescript.preferences.importModuleSpecifier": "relative",
  "editor.formatOnSave": true,
  "editor.codeActionsOnSave": {
    "source.fixAll.eslint": true
  },
  "files.exclude": {
    "**/node_modules": true,
    "**/dist": true,
    "**/.aws-sam": true
  }
}
```

#### Launch Configuration
Create `.vscode/launch.json`:
```json
{
  "version": "0.2.0",
  "configurations": [
    {
      "name": "Debug Lambda Function",
      "type": "node",
      "request": "attach",
      "port": 5858,
      "address": "localhost",
      "localRoot": "${workspaceRoot}",
      "remoteRoot": "/var/task"
    }
  ]
}
```

### Alternative IDEs
- **IntelliJ IDEA/WebStorm**: Excellent TypeScript support
- **Sublime Text**: Lightweight with TypeScript packages
- **Vim/Neovim**: With appropriate TypeScript plugins

## Troubleshooting Prerequisites

### Common Issues

#### Node.js Version Issues
```bash
# If you have multiple Node versions
nvm list
nvm use 18

# If npm is outdated
npm install -g npm@latest
```

#### Docker Permission Issues (Linux)
```bash
# Add user to docker group
sudo usermod -aG docker $USER

# Log out and back in, then test
docker run hello-world
```

#### SAM CLI Installation Issues
```bash
# If pip install fails, try with --user flag
pip install --user aws-sam-cli

# Add to PATH if needed
export PATH=$PATH:~/.local/bin
```

#### Port Conflicts
```bash
# Check what's using a port
lsof -i :3001
lsof -i :8000

# Kill process if needed
kill -9 <PID>
```

### Getting Help

If you encounter issues with prerequisites:

1. **Check the official documentation** for each tool
2. **Search for error messages** in the tool's GitHub issues
3. **Use package managers** when available (brew, apt, chocolatey)
4. **Consider using Docker** for tools that are difficult to install natively

## Next Steps

Once you have all prerequisites installed:

1. **Verify your setup** using the verification script above
2. **Clone the repository** and follow the [Quick Start Guide](./quick-start.md)
3. **Set up your local development environment** with the [Local Development Setup](../local-development/setup.md)

---

**Next**: [Quick Start Guide](./quick-start.md) | [Local Development Setup](../local-development/setup.md)