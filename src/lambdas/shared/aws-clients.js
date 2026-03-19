/**
 * Shared AWS Client Module
 * Provides singleton AWS SDK clients for all Lambda functions
 */

const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocumentClient } = require('@aws-sdk/lib-dynamodb');
const { PinpointClient } = require('@aws-sdk/client-pinpoint');
const { CloudWatchClient } = require('@aws-sdk/client-cloudwatch');
const { config } = require('./config');

// Singleton instances
let dynamoClient = null;
let docClient = null;
let pinpointClient = null;
let cloudwatchClient = null;

/**
 * Get DynamoDB client (singleton)
 */
function getDynamoDBClient() {
  if (!dynamoClient) {
    dynamoClient = new DynamoDBClient({
      region: config.region,
    });
  }
  return dynamoClient;
}

/**
 * Get DynamoDB Document client (singleton)
 */
function getDocumentClient() {
  if (!docClient) {
    const client = getDynamoDBClient();
    docClient = DynamoDBDocumentClient.from(client, {
      marshallOptions: {
        removeUndefinedValues: true,
        convertClassInstanceToMap: true,
      },
    });
  }
  return docClient;
}

/**
 * Get Pinpoint client (singleton)
 */
function getPinpointClient() {
  if (!pinpointClient) {
    pinpointClient = new PinpointClient({
      region: config.region,
    });
  }
  return pinpointClient;
}

/**
 * Get CloudWatch client (singleton)
 */
function getCloudWatchClient() {
  if (!cloudwatchClient) {
    cloudwatchClient = new CloudWatchClient({
      region: config.region,
    });
  }
  return cloudwatchClient;
}

module.exports = {
  getDynamoDBClient,
  getDocumentClient,
  getPinpointClient,
  getCloudWatchClient,
};
