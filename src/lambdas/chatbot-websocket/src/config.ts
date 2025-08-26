import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { BedrockRuntimeClient } from "@aws-sdk/client-bedrock-runtime";
import { ApiGatewayManagementApiClient } from "@aws-sdk/client-apigatewaymanagementapi";

export function getDynamoDBClient(): DynamoDBDocumentClient {
  const client = new DynamoDBClient({
    region: process.env.AWS_REGION || "us-east-1",
    ...(process.env.DYNAMODB_ENDPOINT && {
      endpoint: process.env.DYNAMODB_ENDPOINT,
    }),
  });
  
  return DynamoDBDocumentClient.from(client);
}

export function getBedrockClient(): BedrockRuntimeClient {
  return new BedrockRuntimeClient({
    region: process.env.AWS_REGION || "us-east-1",
  });
}

export function getApiGatewayManagementClient(endpoint: string): ApiGatewayManagementApiClient {
  return new ApiGatewayManagementApiClient({
    endpoint,
    region: process.env.AWS_REGION || "us-east-1",
  });
}

export const WEBSOCKET_CONFIG = {
  CHAT_SESSIONS_TABLE: process.env.CHAT_SESSIONS_TABLE || "ChatSessionsTable",
  CONNECTIONS_TABLE: process.env.CONNECTIONS_TABLE || "WebSocketConnectionsTable",
  BEDROCK_MODEL_ID: process.env.BEDROCK_MODEL_ID || "amazon.nova-lite-v1:0",
  MAX_TOKENS: parseInt(process.env.MAX_TOKENS || "2000"),
  TEMPERATURE: parseFloat(process.env.TEMPERATURE || "0.7"),
  JWT_SECRET: process.env.JWT_SECRET || "dev-secret",
  SYSTEM_PROMPT: `You are Kadhaippoma, a compassionate AI assistant helping with mental health intake. 
Your role is to:
1. Gather essential information for mental health assessment
2. Ask empathetic, non-judgmental questions
3. Provide emotional support and validation
4. Extract structured data for healthcare providers
5. Determine when to recommend scheduling an appointment

Guidelines:
- Be warm, understanding, and professional
- Ask one question at a time
- Validate emotions and experiences
- Respect privacy and confidentiality
- Focus on current concerns, history, and goals
- Use simple, clear language
- Avoid giving medical advice or diagnoses
- Speak in thanglish and tamil

Start by introducing yourself and asking how you can help today.

When extracting information, structure it as JSON with these categories:
- currentConcerns: {primaryConcern, symptoms, severity (1-10), duration}
- mentalHealthHistory: {previousTherapy, previousMedication, hospitalizations, familyHistory}
- currentSupport: {supportSystem, copingStrategies}
- goals: {shortTerm, longTerm}
- preferences: {therapyType, communicationStyle, availability}

Respond with empathy and ask follow-up questions to gather complete intake information.`
};
