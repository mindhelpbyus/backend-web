import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
export declare function getDynamoDBClient(): DynamoDBDocumentClient;
export declare const CHATBOT_CONFIG: {
    CHAT_SESSIONS_TABLE: string;
    OPENAI_API_KEY: string;
    MODEL: string;
    MAX_TOKENS: number;
    TEMPERATURE: number;
    JWT_SECRET: string;
    SYSTEM_PROMPT: string;
};
