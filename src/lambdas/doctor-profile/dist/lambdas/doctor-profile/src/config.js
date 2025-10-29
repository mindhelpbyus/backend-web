"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isProduction = exports.isLocalEnvironment = exports.getConfig = exports.getTableName = void 0;
exports.getDynamoDBClient = getDynamoDBClient;
const client_dynamodb_1 = require("@aws-sdk/client-dynamodb");
const lib_dynamodb_1 = require("@aws-sdk/lib-dynamodb");
let dynamoDBClient = null;
function getDynamoDBClient() {
    if (!dynamoDBClient) {
        const clientConfig = {
            region: process.env.AWS_REGION || process.env.REGION || "us-east-1"
        };
        // Only set endpoint for local development (when DYNAMODB_ENDPOINT is set)
        if (process.env.DYNAMODB_ENDPOINT) {
            clientConfig.endpoint = process.env.DYNAMODB_ENDPOINT;
            // Only set explicit credentials for local development
            clientConfig.credentials = {
                accessKeyId: process.env.AWS_ACCESS_KEY_ID || 'dummy',
                secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || 'dummy'
            };
        }
        // For AWS Lambda, don't set credentials - let IAM role handle it
        const client = new client_dynamodb_1.DynamoDBClient(clientConfig);
        dynamoDBClient = lib_dynamodb_1.DynamoDBDocumentClient.from(client, {
            marshallOptions: {
                convertEmptyValues: false,
                removeUndefinedValues: true,
                convertClassInstanceToMap: false,
            },
            unmarshallOptions: {
                wrapNumbers: false,
            },
        });
    }
    return dynamoDBClient;
}
// Re-export shared configuration for table names and other utilities
var config_1 = require("../../../shared/config");
Object.defineProperty(exports, "getTableName", { enumerable: true, get: function () { return config_1.getTableName; } });
Object.defineProperty(exports, "getConfig", { enumerable: true, get: function () { return config_1.getConfig; } });
Object.defineProperty(exports, "isLocalEnvironment", { enumerable: true, get: function () { return config_1.isLocalEnvironment; } });
Object.defineProperty(exports, "isProduction", { enumerable: true, get: function () { return config_1.isProduction; } });
//# sourceMappingURL=config.js.map