"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getDynamoDBClient = getDynamoDBClient;
const client_dynamodb_1 = require("@aws-sdk/client-dynamodb");
const lib_dynamodb_1 = require("@aws-sdk/lib-dynamodb");
let dynamoDBClient = null;
function getDynamoDBClient() {
    if (!dynamoDBClient) {
        const client = new client_dynamodb_1.DynamoDBClient({
            region: process.env.AWS_REGION || process.env.REGION || "us-east-1",
            ...(process.env.DYNAMODB_ENDPOINT && {
                endpoint: process.env.DYNAMODB_ENDPOINT,
                credentials: {
                    accessKeyId: "dummy",
                    secretAccessKey: "dummy"
                }
            })
        });
        dynamoDBClient = lib_dynamodb_1.DynamoDBDocumentClient.from(client, {
            marshallOptions: {
                convertEmptyValues: false,
                removeUndefinedValues: true,
                convertClassInstanceToMap: false
            },
            unmarshallOptions: {
                wrapNumbers: false
            }
        });
    }
    return dynamoDBClient;
}
//# sourceMappingURL=config.js.map