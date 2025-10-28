import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { BedrockRuntimeClient } from "@aws-sdk/client-bedrock-runtime";
import { ApiGatewayManagementApiClient } from "@aws-sdk/client-apigatewaymanagementapi";
export declare function getDynamoDBClient(): DynamoDBDocumentClient;
export declare function getBedrockClient(): BedrockRuntimeClient;
export declare function getApiGatewayManagementClient(endpoint: string): ApiGatewayManagementApiClient;
export declare const WEBSOCKET_CONFIG: {
    CHAT_SESSIONS_TABLE: string;
    CONNECTIONS_TABLE: string;
    BEDROCK_MODEL_ID: string;
    MAX_TOKENS: number;
    TEMPERATURE: number;
    JWT_SECRET: string;
    SYSTEM_PROMPT: string;
};
//# sourceMappingURL=config.d.ts.map