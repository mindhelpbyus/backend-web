#!/bin/bash

# WebSocket Lambda Permissions Deployment Script
# This script automatically configures all required permissions for WebSocket chatbot functionality

set -e  # Exit on any error

echo "🚀 WebSocket Lambda Permissions Deployment Script"
echo "=================================================="

# Check if AWS CLI is installed
if ! command -v aws &> /dev/null; then
    echo "❌ AWS CLI is not installed. Please install it first."
    exit 1
fi

# Check if user is authenticated
if ! aws sts get-caller-identity &> /dev/null; then
    echo "❌ AWS CLI is not configured or authenticated. Please run 'aws configure' first."
    exit 1
fi

# Get AWS Account ID automatically
AWS_ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)
echo "📋 AWS Account ID: $AWS_ACCOUNT_ID"

# Set default values (can be overridden by environment variables)
AWS_REGION=${AWS_REGION:-"us-east-1"}
STAGE=${STAGE:-"prod"}
WEBSOCKET_API_ID=${WEBSOCKET_API_ID:-""}
LAMBDA_FUNCTION_NAME=${LAMBDA_FUNCTION_NAME:-""}
ROLE_NAME=${ROLE_NAME:-""}

echo "📋 Current Configuration:"
echo "   Region: $AWS_REGION"
echo "   Stage: $STAGE"
echo "   WebSocket API ID: ${WEBSOCKET_API_ID:-'[NOT SET]'}"
echo "   Lambda Function Name: ${LAMBDA_FUNCTION_NAME:-'[NOT SET]'}"
echo "   IAM Role Name: ${ROLE_NAME:-'[NOT SET]'}"
echo ""

# Prompt for missing values
if [ -z "$WEBSOCKET_API_ID" ]; then
    read -p "🔧 Enter WebSocket API Gateway ID: " WEBSOCKET_API_ID
fi

if [ -z "$LAMBDA_FUNCTION_NAME" ]; then
    read -p "🔧 Enter Lambda Function Name: " LAMBDA_FUNCTION_NAME
fi

if [ -z "$ROLE_NAME" ]; then
    read -p "🔧 Enter Lambda Execution Role Name: " ROLE_NAME
fi

# Validate inputs
if [ -z "$WEBSOCKET_API_ID" ] || [ -z "$LAMBDA_FUNCTION_NAME" ] || [ -z "$ROLE_NAME" ]; then
    echo "❌ Missing required parameters. Exiting."
    exit 1
fi

echo ""
echo "🔧 Final Configuration:"
echo "   AWS Account ID: $AWS_ACCOUNT_ID"
echo "   Region: $AWS_REGION"
echo "   Stage: $STAGE"
echo "   WebSocket API ID: $WEBSOCKET_API_ID"
echo "   Lambda Function Name: $LAMBDA_FUNCTION_NAME"
echo "   IAM Role Name: $ROLE_NAME"
echo ""

read -p "🤔 Continue with deployment? (y/N): " -n 1 -r
echo
if [[ ! $REPLY =~ ^[Yy]$ ]]; then
    echo "❌ Deployment cancelled."
    exit 1
fi

echo ""
echo "🚀 Starting deployment..."

# Step 1: Create policy file with replaced variables
echo "📝 Step 1: Creating policy file with actual values..."
POLICY_FILE="websocket-lambda-policy-deployed.json"

# Replace variables in policy file
sed -e "s/\${AWS::Region}/$AWS_REGION/g" \
    -e "s/\${AWS::AccountId}/$AWS_ACCOUNT_ID/g" \
    -e "s/\${WEBSOCKET_API_ID}/$WEBSOCKET_API_ID/g" \
    -e "s/\${STAGE}/$STAGE/g" \
    websocket-lambda-policy.json > $POLICY_FILE

# Remove documentation section for actual deployment
jq 'del(._documentation)' $POLICY_FILE > ${POLICY_FILE}.tmp && mv ${POLICY_FILE}.tmp $POLICY_FILE

echo "✅ Policy file created: $POLICY_FILE"

# Step 2: Apply IAM policy to Lambda execution role
echo "📝 Step 2: Applying IAM policy to Lambda execution role..."
if aws iam put-role-policy \
    --role-name "$ROLE_NAME" \
    --policy-name "WebSocketChatbotPermissions" \
    --policy-document "file://$POLICY_FILE"; then
    echo "✅ IAM policy applied successfully"
else
    echo "❌ Failed to apply IAM policy"
    exit 1
fi

# Step 3: Add Lambda invoke permissions
echo "📝 Step 3: Adding Lambda invoke permissions..."

# Function to add permission with error handling
add_lambda_permission() {
    local statement_id=$1
    local route=$2
    local description=$3
    
    echo "   Adding permission for $description..."
    
    # Remove existing permission if it exists (ignore errors)
    aws lambda remove-permission \
        --function-name "$LAMBDA_FUNCTION_NAME" \
        --statement-id "$statement_id" 2>/dev/null || true
    
    # Add new permission
    if aws lambda add-permission \
        --function-name "$LAMBDA_FUNCTION_NAME" \
        --statement-id "$statement_id" \
        --action "lambda:InvokeFunction" \
        --principal "apigateway.amazonaws.com" \
        --source-arn "arn:aws:execute-api:$AWS_REGION:$AWS_ACCOUNT_ID:$WEBSOCKET_API_ID/$route"; then
        echo "   ✅ $description permission added"
    else
        echo "   ❌ Failed to add $description permission"
        return 1
    fi
}

# Add all required permissions
add_lambda_permission "websocket-startChat-permission" "*/startChat" "startChat route"
add_lambda_permission "websocket-sendMessage-permission" "*/sendMessage" "sendMessage route"
add_lambda_permission "websocket-disconnect-permission" "*\$disconnect" "\$disconnect route"
add_lambda_permission "websocket-default-permission" "*\$default" "\$default route"

echo "✅ All Lambda invoke permissions added successfully"

# Step 4: Verify deployment
echo "📝 Step 4: Verifying deployment..."

# Check if Lambda function exists and has permissions
if aws lambda get-policy --function-name "$LAMBDA_FUNCTION_NAME" &>/dev/null; then
    echo "✅ Lambda function permissions verified"
else
    echo "⚠️  Could not verify Lambda function permissions"
fi

# Check if IAM role has the policy
if aws iam get-role-policy --role-name "$ROLE_NAME" --policy-name "WebSocketChatbotPermissions" &>/dev/null; then
    echo "✅ IAM role policy verified"
else
    echo "⚠️  Could not verify IAM role policy"
fi

echo ""
echo "🎉 Deployment completed successfully!"
echo ""
echo "📋 Summary:"
echo "   ✅ IAM policy applied to role: $ROLE_NAME"
echo "   ✅ Lambda invoke permissions added for all WebSocket routes"
echo "   ✅ WebSocket API Gateway can now invoke Lambda function"
echo ""
echo "🧪 Next Steps:"
echo "   1. Test WebSocket connection using: node test-websocket-connection.js"
echo "   2. Check API Explorer: open api-explorer-aws.html"
echo "   3. Monitor logs: aws logs tail /aws/lambda/WebSocketChatbotLambda --follow"
echo ""
echo "🗑️  Cleanup:"
echo "   - Temporary policy file created: $POLICY_FILE"
echo "   - You can delete this file after successful deployment"
echo ""
