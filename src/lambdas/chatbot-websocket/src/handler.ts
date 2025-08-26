import { 
  WebSocketEvent, 
  WebSocketResponse, 
  ChatMessage, 
  ChatSession, 
  BedrockNovaResponse, 
  ConnectionInfo 
} from "./types";
import {
  PutCommand,
  GetCommand,
  UpdateCommand,
  DeleteCommand
} from "@aws-sdk/lib-dynamodb";
import { 
  InvokeModelCommand,
  InvokeModelCommandInput
} from "@aws-sdk/client-bedrock-runtime";
import { 
  PostToConnectionCommand,
  DeleteConnectionCommand
} from "@aws-sdk/client-apigatewaymanagementapi";
import { 
  getDynamoDBClient, 
  getBedrockClient, 
  getApiGatewayManagementClient,
  WEBSOCKET_CONFIG 
} from "./config";
import { v4 as uuidv4 } from "uuid";
import { createLogger, withLogging, PerformanceMonitor } from "./logger";

const doc = getDynamoDBClient();
const bedrock = getBedrockClient();
const logger = createLogger(process.env.SERVICE_NAME || 'chatbot-websocket');

async function sendMessageToConnection(
  connectionId: string, 
  message: any, 
  endpoint: string
): Promise<boolean> {
  try {
    const apiGateway = getApiGatewayManagementClient(endpoint);
    
    await apiGateway.send(new PostToConnectionCommand({
      ConnectionId: connectionId,
      Data: JSON.stringify(message)
    }));
    
    return true;
  } catch (error: any) {
    logger.error('Failed to send message to connection', { connectionId }, error);
    
    // If connection is stale, clean it up
    if (error.statusCode === 410) {
      await cleanupConnection(connectionId);
    }
    
    return false;
  }
}

async function cleanupConnection(connectionId: string): Promise<void> {
  try {
    // Remove connection record
    await doc.send(new DeleteCommand({
      TableName: WEBSOCKET_CONFIG.CONNECTIONS_TABLE,
      Key: { connectionId }
    }));
    
    // Update any active sessions
    // Note: In a production system, you'd want to query for sessions by connectionId
    // For now, we'll handle this in the disconnect handler
    
    logger.info('Cleaned up stale connection', { connectionId });
  } catch (error) {
    logger.error('Failed to cleanup connection', { connectionId }, error as Error);
  }
}

async function callBedrockNova(
  messages: ChatMessage[], 
  sessionData?: ChatSession
): Promise<BedrockNovaResponse> {
  try {
    // If no messages, provide initial greeting
    if (messages.length === 0) {
      return {
        message: "Hello! I'm Kadhaippoma, your compassionate AI assistant for mental health support. I'm here to listen and help you through whatever you're experiencing. How are you feeling today?",
        intent: 'greeting',
        confidence: 0.9
      };
    }

    // Get the latest user message for context
    const latestUserMessage = messages[messages.length - 1];
    const userMessage = latestUserMessage?.message || '';
    
    // Build conversation context - include recent messages for better context
    const recentMessages = messages.slice(-6); // Last 6 messages for context
    const conversationContext = recentMessages.map(msg => 
      `${msg.sender === 'user' ? 'User' : 'Kadhaippoma'}: ${msg.message}`
    ).join('\n');

    // Create a comprehensive prompt that includes conversation history
    const fullPrompt = `${WEBSOCKET_CONFIG.SYSTEM_PROMPT}

Previous conversation:
${conversationContext}

Current user message: ${userMessage}

Please respond as Kadhaippoma, taking into account the full conversation context. If the user is speaking in Tamil or Tanglish, feel free to respond in the same language. Be empathetic and continue the natural flow of conversation.`;

    // Use the correct format for Nova models
    const input: InvokeModelCommandInput = {
      modelId: WEBSOCKET_CONFIG.BEDROCK_MODEL_ID,
      contentType: 'application/json',
      accept: 'application/json',
      body: JSON.stringify({
        messages: [
          {
            role: 'user',
            content: [
              {
                text: fullPrompt
              }
            ]
          }
        ],
        inferenceConfig: {
          maxTokens: WEBSOCKET_CONFIG.MAX_TOKENS,
          temperature: WEBSOCKET_CONFIG.TEMPERATURE,
          topP: 0.9
        }
      })
    };

    logger.debug('Calling Bedrock Nova with prompt', { 
      modelId: WEBSOCKET_CONFIG.BEDROCK_MODEL_ID,
      userMessage: userMessage.substring(0, 100) + '...',
      conversationLength: messages.length
    });

    const command = new InvokeModelCommand(input);
    const response = await bedrock.send(command);
    
    if (!response.body) {
      throw new Error('No response body from Bedrock');
    }

    const responseBody = JSON.parse(new TextDecoder().decode(response.body));
    logger.debug('Bedrock response received', { 
      hasOutput: !!responseBody.output,
      hasMessage: !!responseBody.output?.message
    });

    // Extract message from Nova response format
    let aiMessage = '';
    if (responseBody.output && responseBody.output.message && responseBody.output.message.content) {
      // Nova models return content as an array
      const content = responseBody.output.message.content;
      if (Array.isArray(content) && content.length > 0 && content[0].text) {
        aiMessage = content[0].text;
      }
    }

    // Fallback if no proper response
    if (!aiMessage || aiMessage.trim().length === 0) {
      logger.warn('Empty response from Bedrock, using fallback');
      aiMessage = generateContextualFallback(userMessage, messages.length);
    }

    // Clean up the AI message (remove any system artifacts)
    aiMessage = aiMessage.replace(/^(Kadhaippoma:|Assistant:|AI:)\s*/i, '').trim();

    // Enhanced intent detection based on user message and AI response
    const { intent, confidence, extractedData, shouldScheduleAppointment } = 
      analyzeConversation(userMessage, aiMessage, sessionData);

    logger.info('AI response generated', {
      intent,
      confidence,
      hasExtractedData: !!extractedData,
      shouldScheduleAppointment,
      responseLength: aiMessage.length
    });

    return {
      message: aiMessage,
      intent,
      confidence,
      extractedData,
      shouldScheduleAppointment
    };

  } catch (error) {
    logger.error('Failed to call Bedrock Nova', { 
      modelId: WEBSOCKET_CONFIG.BEDROCK_MODEL_ID,
      messagesCount: messages.length 
    }, error as Error);
    
    // Generate a contextual fallback instead of the same generic message
    const userMessage = messages[messages.length - 1]?.message || '';
    const fallbackMessage = generateContextualFallback(userMessage, messages.length);
    
    return {
      message: fallbackMessage,
      intent: 'fallback',
      confidence: 0.5
    };
  }
}

function generateContextualFallback(userMessage: string, conversationLength: number): string {
  // Generate different fallback responses based on context
  const fallbacks = [
    "I understand you're sharing something important with me. Could you help me understand a bit more about what you're experiencing?",
    "Thank you for opening up. I want to make sure I'm following along - could you tell me more about that?",
    "I appreciate you sharing that with me. Can you help me understand how you're feeling about this situation?",
    "I hear you. Sometimes it helps to talk through these things step by step. What's been on your mind the most lately?",
    "I'm here to listen and support you. Could you share a bit more about what's been troubling you?"
  ];

  // If user is speaking Tamil/Tanglish, respond accordingly
  if (userMessage.match(/[அ-ஹ]/) || userMessage.toLowerCase().includes('nalla') || 
      userMessage.toLowerCase().includes('iruken') || userMessage.toLowerCase().includes('illa')) {
    const tamilFallbacks = [
      "I understand you're sharing in Tamil. I'm here to listen and help. Could you tell me more about how you're feeling?",
      "Thank you for sharing. I want to understand better - could you help me know what's on your mind?",
      "I appreciate you opening up. Can you tell me more about what you're experiencing right now?"
    ];
    return tamilFallbacks[Math.floor(Math.random() * tamilFallbacks.length)];
  }

  // Use different fallbacks based on conversation length
  const index = Math.min(conversationLength - 1, fallbacks.length - 1);
  return fallbacks[index] || fallbacks[0];
}

function analyzeConversation(
  userMessage: string, 
  aiMessage: string, 
  sessionData?: ChatSession
): {
  intent: string;
  confidence: number;
  extractedData?: any;
  shouldScheduleAppointment: boolean;
} {
  const userLower = userMessage.toLowerCase();
  const aiLower = aiMessage.toLowerCase();
  
  let intent = 'general_conversation';
  let confidence = 0.7;
  let extractedData = {};
  let shouldScheduleAppointment = false;

  // Enhanced intent detection
  if (userLower.includes('anxiety') || userLower.includes('anxious') || userLower.includes('worried') || userLower.includes('panic')) {
    intent = 'anxiety_assessment';
    confidence = 0.85;
    extractedData = {
      currentConcerns: {
        primaryConcern: 'anxiety',
        symptoms: ['anxiety']
      }
    };
  } else if (userLower.includes('depression') || userLower.includes('depressed') || userLower.includes('sad') || userLower.includes('down')) {
    intent = 'depression_assessment';
    confidence = 0.85;
    extractedData = {
      currentConcerns: {
        primaryConcern: 'depression',
        symptoms: ['depression']
      }
    };
  } else if (userLower.includes('therapy') || userLower.includes('counseling') || userLower.includes('therapist')) {
    intent = 'therapy_discussion';
    confidence = 0.8;
  } else if (userLower.includes('appointment') || userLower.includes('schedule') || userLower.includes('meet')) {
    intent = 'appointment_recommendation';
    confidence = 0.9;
    shouldScheduleAppointment = true;
  } else if (userLower.includes('stress') || userLower.includes('overwhelmed')) {
    intent = 'stress_assessment';
    confidence = 0.8;
    extractedData = {
      currentConcerns: {
        primaryConcern: 'stress',
        symptoms: ['stress']
      }
    };
  } else if (userLower.includes('sleep') || userLower.includes('insomnia')) {
    intent = 'sleep_assessment';
    confidence = 0.8;
  } else if (userLower.match(/\b(good|fine|okay|well|nalla|iruken)\b/)) {
    intent = 'positive_response';
    confidence = 0.75;
  }

  // Extract severity rating
  const severityMatch = userMessage.match(/\b([1-9]|10)\b/);
  if (severityMatch) {
    extractedData = {
      ...extractedData,
      currentConcerns: {
        ...(extractedData as any).currentConcerns,
        severity: parseInt(severityMatch[1])
      }
    };
  }

  // Check if AI is recommending appointment
  if (aiLower.includes('appointment') || aiLower.includes('schedule') || aiLower.includes('professional help')) {
    shouldScheduleAppointment = true;
  }

  return {
    intent,
    confidence,
    extractedData: Object.keys(extractedData).length > 0 ? extractedData : undefined,
    shouldScheduleAppointment
  };
}

const handlerImpl = async (event: WebSocketEvent): Promise<WebSocketResponse> => {
  const { connectionId, routeKey, eventType, apiId, stage, domainName } = event.requestContext;
  const region = process.env.AWS_REGION || 'us-east-1';
  const endpoint = `https://${apiId}.execute-api.${region}.amazonaws.com/${stage}`;
  
  const logContext = {
    connectionId,
    routeKey,
    eventType,
    apiId,
    stage,
    region
  };

  try {
    logger.info('WebSocket event received', logContext);
    
    // Log environment variables for debugging
    logger.debug('Environment configuration', {
      ...logContext,
      chatSessionsTable: WEBSOCKET_CONFIG.CHAT_SESSIONS_TABLE,
      connectionsTable: WEBSOCKET_CONFIG.CONNECTIONS_TABLE,
      bedrockModelId: WEBSOCKET_CONFIG.BEDROCK_MODEL_ID,
      region: region
    });

    // Handle connection
    if (eventType === 'CONNECT') {
      const monitor = new PerformanceMonitor(logger, 'websocket_connect', logContext);
      
      const connectionInfo: ConnectionInfo = {
        connectionId,
        connectedAt: new Date().toISOString(),
        lastActivity: new Date().toISOString(),
        status: 'connected'
      };

      await doc.send(new PutCommand({
        TableName: WEBSOCKET_CONFIG.CONNECTIONS_TABLE,
        Item: connectionInfo
      }));

      logger.info('WebSocket connection established', logContext);
      monitor.end(true);
      
      return { statusCode: 200 };
    }

    // Handle disconnection
    if (eventType === 'DISCONNECT') {
      const monitor = new PerformanceMonitor(logger, 'websocket_disconnect', logContext);
      
      await cleanupConnection(connectionId);
      
      logger.info('WebSocket connection closed', logContext);
      monitor.end(true);
      
      return { statusCode: 200 };
    }

    // Handle messages - check for startChat in both routeKey and message body
    let messageBody: any = {};
    if (event.body) {
      try {
        messageBody = JSON.parse(event.body);
      } catch (error) {
        logger.error('Failed to parse message body', logContext, error as Error);
      }
    }

    logger.debug('Processing message', { 
      ...logContext, 
      routeKey, 
      messageBody, 
      hasBody: !!event.body 
    });

    if (routeKey === 'startChat' || routeKey === '$default' && messageBody.action === 'startChat') {
      const monitor = new PerformanceMonitor(logger, 'start_chat', logContext);
      
      const sessionId = uuidv4();
      const now = new Date().toISOString();
      
      const session: ChatSession = {
        sessionId,
        connectionId,
        startTime: now,
        lastActivity: now,
        status: 'active',
        messages: [],
        intakeData: {}
      };

      // Save session
      await doc.send(new PutCommand({
        TableName: WEBSOCKET_CONFIG.CHAT_SESSIONS_TABLE,
        Item: session
      }));

      // Update connection with session ID
      await doc.send(new UpdateCommand({
        TableName: WEBSOCKET_CONFIG.CONNECTIONS_TABLE,
        Key: { connectionId },
        UpdateExpression: "SET sessionId = :sessionId, lastActivity = :lastActivity",
        ExpressionAttributeValues: {
          ":sessionId": sessionId,
          ":lastActivity": now
        }
      }));

      // Generate initial greeting
      const aiResponse = await callBedrockNova([]);
      const botMessage: ChatMessage = {
        id: uuidv4(),
        sessionId,
        connectionId,
        message: aiResponse.message,
        sender: 'bot',
        timestamp: now,
        metadata: {
          intent: aiResponse.intent,
          confidence: aiResponse.confidence
        }
      };

      session.messages.push(botMessage);
      
      await doc.send(new UpdateCommand({
        TableName: WEBSOCKET_CONFIG.CHAT_SESSIONS_TABLE,
        Key: { sessionId },
        UpdateExpression: "SET messages = :messages",
        ExpressionAttributeValues: {
          ":messages": session.messages
        }
      }));

      // Send response to client
      await sendMessageToConnection(connectionId, {
        type: 'chatStarted',
        sessionId,
        message: botMessage
      }, endpoint);

      monitor.end(true, { sessionId });
      return { statusCode: 200 };
    }

    if (routeKey === 'sendMessage' || (event.body && JSON.parse(event.body).action === 'sendMessage')) {
      const monitor = new PerformanceMonitor(logger, 'send_message', logContext);
      
      const body = event.body ? JSON.parse(event.body) : {};
      const { sessionId, message } = body;

      if (!sessionId || !message) {
        await sendMessageToConnection(connectionId, {
          type: 'error',
          message: 'sessionId and message required'
        }, endpoint);
        monitor.end(false);
        return { statusCode: 400 };
      }

      // Get session
      const sessionResult = await doc.send(new GetCommand({
        TableName: WEBSOCKET_CONFIG.CHAT_SESSIONS_TABLE,
        Key: { sessionId }
      }));

      if (!sessionResult.Item) {
        await sendMessageToConnection(connectionId, {
          type: 'error',
          message: 'session not found'
        }, endpoint);
        monitor.end(false);
        return { statusCode: 404 };
      }

      const session = sessionResult.Item as ChatSession;
      const now = new Date().toISOString();

      // Add user message
      const userMessage: ChatMessage = {
        id: uuidv4(),
        sessionId,
        connectionId,
        message,
        sender: 'user',
        timestamp: now
      };

      session.messages.push(userMessage);

      // Send typing indicator
      await sendMessageToConnection(connectionId, {
        type: 'typing',
        isTyping: true
      }, endpoint);

      // Get AI response
      const aiResponse = await callBedrockNova(session.messages, session);
      
      // Add bot message
      const botMessage: ChatMessage = {
        id: uuidv4(),
        sessionId,
        connectionId,
        message: aiResponse.message,
        sender: 'bot',
        timestamp: now,
        metadata: {
          intent: aiResponse.intent,
          confidence: aiResponse.confidence
        }
      };

      session.messages.push(botMessage);
      session.lastActivity = now;

      // Update intake data if extracted
      if (aiResponse.extractedData) {
        session.intakeData = {
          ...session.intakeData,
          ...aiResponse.extractedData,
          currentConcerns: {
            ...session.intakeData?.currentConcerns,
            ...aiResponse.extractedData.currentConcerns
          }
        };
      }

      // Update session
      await doc.send(new UpdateCommand({
        TableName: WEBSOCKET_CONFIG.CHAT_SESSIONS_TABLE,
        Key: { sessionId },
        UpdateExpression: "SET messages = :messages, lastActivity = :lastActivity, intakeData = :intakeData",
        ExpressionAttributeValues: {
          ":messages": session.messages,
          ":lastActivity": session.lastActivity,
          ":intakeData": session.intakeData
        }
      }));

      // Send response to client
      await sendMessageToConnection(connectionId, {
        type: 'message',
        message: botMessage,
        shouldScheduleAppointment: aiResponse.shouldScheduleAppointment,
        intakeData: session.intakeData
      }, endpoint);

      monitor.end(true, { sessionId, messageCount: session.messages.length });
      return { statusCode: 200 };
    }

    // Default route
    await sendMessageToConnection(connectionId, {
      type: 'error',
      message: 'Unknown route'
    }, endpoint);

    return { statusCode: 400 };

  } catch (error: any) {
    logger.error('Unhandled error in WebSocket handler', logContext, error);
    
    try {
      await sendMessageToConnection(connectionId, {
        type: 'error',
        message: 'Internal server error'
      }, endpoint);
    } catch (sendError) {
      logger.error('Failed to send error message', logContext, sendError as Error);
    }
    
    return { statusCode: 500 };
  }
};

// Export handler with logging middleware
export const handler = withLogging(handlerImpl, logger);
