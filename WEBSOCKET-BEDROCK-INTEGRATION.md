# WebSocket + Bedrock Nova Chatbot Integration

This document describes the implementation of a real-time WebSocket chatbot powered by AWS Bedrock Nova for mental health intake conversations.

## Architecture Overview

```
Frontend (WebSocket Client)
    ↓
API Gateway WebSocket API
    ↓
Lambda Function (WebSocket Handler)
    ↓
AWS Bedrock Nova (AI Model)
    ↓
DynamoDB (Session & Connection Storage)
```

## Components Created

### 1. WebSocket Lambda Function
- **Location**: `src/lambdas/chatbot-websocket/`
- **Runtime**: Node.js 18.x
- **Handler**: `dist/handler.handler`
- **Features**:
  - Real-time WebSocket connection management
  - AWS Bedrock Nova integration for AI responses
  - Session and conversation state management
  - Automatic connection cleanup
  - Structured intake data extraction

### 2. API Gateway WebSocket API
- **Type**: WebSocket API
- **Routes**:
  - `$connect` - Handle new connections
  - `$disconnect` - Handle connection cleanup
  - `startChat` - Initialize new chat session
  - `sendMessage` - Process user messages
- **Stage**: `prod` with auto-deploy

### 3. DynamoDB Tables
- **ChatSessionsTable**: Stores chat sessions and conversation history
- **WebSocketConnectionsTable**: Manages active WebSocket connections

### 4. Frontend Interface
- **File**: `frontend/kadhaippoma-websocket.html`
- **Features**:
  - Real-time WebSocket communication
  - Connection status indicators
  - Typing indicators
  - AI intent and confidence display
  - Intake data summary
  - Appointment scheduling suggestions

## Key Features

### Real-time Communication
- Bidirectional WebSocket connection
- Automatic reconnection with exponential backoff
- Connection status monitoring
- Typing indicators for better UX

### AI-Powered Conversations
- **Model**: Amazon Nova Lite v1.0
- **Capabilities**:
  - Empathetic mental health intake conversations
  - Intent classification and confidence scoring
  - Structured data extraction from conversations
  - Context-aware responses based on conversation history

### Data Extraction
The AI automatically extracts and structures intake information:
- **Current Concerns**: Primary concern, symptoms, severity (1-10), duration
- **Mental Health History**: Previous therapy, medication, hospitalizations
- **Support Systems**: Current support network, coping strategies
- **Goals**: Short-term and long-term therapy goals
- **Preferences**: Therapy type, communication style, availability

### Security & Permissions
- **IAM Roles**: Separate role for WebSocket Lambda with minimal required permissions
- **Bedrock Access**: `bedrock:InvokeModel` and `bedrock:InvokeModelWithResponseStream`
- **API Gateway Management**: `execute-api:ManageConnections` for sending messages
- **DynamoDB**: Read/write access to session and connection tables

## Deployment Instructions

### 1. Build the WebSocket Lambda
```bash
cd src/lambdas/chatbot-websocket
npm install
npm run build
```

### 2. Deploy Infrastructure
```bash
cd cdk
cdk deploy
```

### 3. Update Frontend Configuration
After deployment, update the WebSocket URL in `frontend/kadhaippoma-websocket.html`:
```javascript
this.wsUrl = 'wss://YOUR-WEBSOCKET-API-ID.execute-api.us-east-1.amazonaws.com/prod';
```

### 4. Test the Integration
1. Open `frontend/kadhaippoma-websocket.html` in a browser
2. The interface should automatically connect to the WebSocket API
3. Start a conversation to test Bedrock Nova integration

## Environment Variables

The WebSocket Lambda uses these environment variables:
- `CHAT_SESSIONS_TABLE`: DynamoDB table for chat sessions
- `CONNECTIONS_TABLE`: DynamoDB table for WebSocket connections
- `BEDROCK_MODEL_ID`: Amazon Nova model ID (default: amazon.nova-lite-v1:0)
- `MAX_TOKENS`: Maximum tokens for AI responses (default: 2000)
- `TEMPERATURE`: AI response creativity (default: 0.7)
- `AWS_REGION`: AWS region for services
- `LOG_LEVEL`: Logging level (INFO, DEBUG, etc.)

## Message Protocol

### Client to Server Messages
```json
{
  "action": "startChat"
}

{
  "action": "sendMessage",
  "sessionId": "uuid",
  "message": "user message text"
}
```

### Server to Client Messages
```json
{
  "type": "chatStarted",
  "sessionId": "uuid",
  "message": {
    "id": "uuid",
    "message": "AI response",
    "sender": "bot",
    "timestamp": "ISO string",
    "metadata": {
      "intent": "greeting",
      "confidence": 0.9
    }
  }
}

{
  "type": "message",
  "message": { /* message object */ },
  "shouldScheduleAppointment": false,
  "intakeData": { /* extracted data */ }
}

{
  "type": "typing",
  "isTyping": true
}

{
  "type": "error",
  "message": "error description"
}
```

## Monitoring & Logging

### CloudWatch Logs
- **Log Group**: `/aws/lambda/WebSocketChatbotLambda`
- **Retention**: 1 month
- **Structured Logging**: JSON format with request context

### Performance Monitoring
- Connection establishment time
- Message processing latency
- Bedrock API response time
- Database operation timing

### Error Handling
- Graceful WebSocket disconnection handling
- Bedrock API error fallbacks
- Database connection retry logic
- Client-side reconnection with exponential backoff

## Cost Optimization

### Bedrock Usage
- Uses Nova Lite model for cost efficiency
- Configurable token limits to control costs
- Context-aware conversations to minimize API calls

### Lambda Optimization
- 30-second timeout for WebSocket operations
- Efficient connection pooling for DynamoDB
- Minimal memory allocation (default: 128MB)

### DynamoDB
- On-demand billing for variable workloads
- Automatic cleanup of stale connections
- Efficient query patterns with proper indexing

## Security Considerations

### Data Privacy
- No persistent storage of sensitive health information
- Session data automatically expires
- Secure WebSocket connections (WSS)

### Access Control
- IAM roles with least privilege principle
- API Gateway throttling and rate limiting
- Connection-based session isolation

### Compliance
- Structured for HIPAA compliance considerations
- Audit logging for all interactions
- Data retention policies configurable

## Future Enhancements

### Advanced AI Features
- Multi-turn conversation context
- Sentiment analysis integration
- Risk assessment scoring
- Personalized response adaptation

### Integration Capabilities
- Electronic Health Record (EHR) integration
- Appointment scheduling system connection
- Provider matching based on intake data
- Crisis intervention protocols

### Scalability Improvements
- Multi-region deployment
- Connection pooling optimization
- Caching layer for frequent responses
- Load balancing for high availability

## Troubleshooting

### Common Issues
1. **WebSocket Connection Fails**
   - Check API Gateway WebSocket URL
   - Verify Lambda function deployment
   - Review CloudWatch logs for errors

2. **Bedrock API Errors**
   - Ensure Nova model access is enabled
   - Check IAM permissions for Bedrock
   - Verify model ID configuration

3. **DynamoDB Errors**
   - Confirm table creation and permissions
   - Check for throttling issues
   - Verify connection cleanup logic

### Debug Commands
```bash
# View Lambda logs
aws logs tail /aws/lambda/WebSocketChatbotLambda --follow

# Test WebSocket connection
wscat -c wss://YOUR-API-ID.execute-api.us-east-1.amazonaws.com/prod

# Check DynamoDB tables
aws dynamodb scan --table-name WebSocketConnectionsTable
```

This integration provides a robust, scalable foundation for real-time AI-powered mental health conversations using AWS's latest technologies.
