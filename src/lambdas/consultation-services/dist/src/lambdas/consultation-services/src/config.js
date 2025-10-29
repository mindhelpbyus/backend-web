"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getDynamoDBClient = getDynamoDBClient;
const client_dynamodb_1 = require("@aws-sdk/client-dynamodb");
const lib_dynamodb_1 = require("@aws-sdk/lib-dynamodb");
const config_1 = require("../../../shared/config");
let dynamoDBClient = null;
function getDynamoDBClient() {
    if (!dynamoDBClient) {
        const config = (0, config_1.getConfig)();
        const client = new client_dynamodb_1.DynamoDBClient({
            region: config.region,
            ...(config.dynamoDbEndpoint && {
                endpoint: config.dynamoDbEndpoint,
                credentials: {
                    accessKeyId: config.aws.accessKeyId || "dummy",
                    secretAccessKey: config.aws.secretAccessKey || "dummy"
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