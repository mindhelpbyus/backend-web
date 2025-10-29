import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { getConfig } from "../../../shared/config";

let dynamoDBClient: DynamoDBDocumentClient | null = null;

export function getDynamoDBClient(): DynamoDBDocumentClient {
  if (!dynamoDBClient) {
    const config = getConfig();
    
    const client = new DynamoDBClient({
      region: config.region,
      ...(config.dynamoDbEndpoint && {
        endpoint: config.dynamoDbEndpoint,
        credentials: {
          accessKeyId: config.aws.accessKeyId || "dummy",
          secretAccessKey: config.aws.secretAccessKey || "dummy"
        }
      })
    });
    
    dynamoDBClient = DynamoDBDocumentClient.from(client, {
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