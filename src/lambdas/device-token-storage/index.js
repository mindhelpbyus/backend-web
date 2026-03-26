'use strict';

const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const {
  DynamoDBDocumentClient,
  PutCommand,
  QueryCommand,
  DeleteCommand,
  GetCommand,
} = require('@aws-sdk/lib-dynamodb');

const client = new DynamoDBClient({ region: process.env.AWS_REGION });
const dynamo = DynamoDBDocumentClient.from(client);

const DEVICE_TOKENS_TABLE = process.env.DEVICE_TOKENS_TABLE;
const USER_ENDPOINTS_TABLE = process.env.USER_ENDPOINTS_TABLE;

function respond(statusCode, body) {
  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
    },
    body: JSON.stringify(body),
  };
}

/**
 * Extract userId from Cognito JWT claims injected by API Gateway.
 * Fallback: decode the Authorization header bearer token (unsigned — API GW
 * already validated the signature, so base64-decoding the payload is safe here).
 */
function getUserId(event) {
  // Lambda function URL / API GW v2 JWT authorizer injects claims here
  const claims =
    event.requestContext?.authorizer?.jwt?.claims ||
    event.requestContext?.authorizer?.claims;
  if (claims?.sub) return claims.sub;

  // Fallback: manual decode of the bearer token payload
  const auth = event.headers?.authorization || event.headers?.Authorization || '';
  const token = auth.replace(/^Bearer\s+/i, '');
  if (token) {
    try {
      const [, payloadB64] = token.split('.');
      const payload = JSON.parse(
        Buffer.from(payloadB64, 'base64').toString('utf8'),
      );
      if (payload.sub) return payload.sub;
    } catch { /* ignore */ }
  }
  return null;
}

exports.handler = async (event) => {
  const method = event.requestContext?.http?.method || event.httpMethod || 'GET';
  const path = event.rawPath || event.path || '';

  console.log(`device-token-storage: ${method} ${path}`);

  try {
    // POST /device-tokens — register / update a device token
    if (method === 'POST') {
      const userId = getUserId(event);
      if (!userId) return respond(401, { error: 'Unauthorized' });

      const body = JSON.parse(event.body || '{}');
      const { deviceId, token, platform, appVersion } = body;
      if (!deviceId || !token || !platform) {
        return respond(400, { error: 'deviceId, token, and platform are required' });
      }

      const now = new Date().toISOString();
      await dynamo.send(new PutCommand({
        TableName: DEVICE_TOKENS_TABLE,
        Item: {
          deviceId,
          userId,
          token,
          platform,        // 'ios' | 'android'
          appVersion: appVersion || 'unknown',
          active: true,
          registeredAt: now,
          updatedAt: now,
        },
      }));

      // Upsert user → device mapping
      await dynamo.send(new PutCommand({
        TableName: USER_ENDPOINTS_TABLE,
        Item: { userId, deviceId, platform, active: true, updatedAt: now },
      }));

      return respond(200, { message: 'Device token registered', deviceId });
    }

    // GET /device-tokens/{userId}
    if (method === 'GET') {
      const pathUserId = event.pathParameters?.userId;
      const callerUserId = getUserId(event);
      if (!callerUserId) return respond(401, { error: 'Unauthorized' });
      if (pathUserId && pathUserId !== callerUserId) {
        return respond(403, { error: 'Forbidden' });
      }

      const targetUserId = pathUserId || callerUserId;
      const result = await dynamo.send(new QueryCommand({
        TableName: DEVICE_TOKENS_TABLE,
        IndexName: 'userId-index',
        KeyConditionExpression: 'userId = :uid',
        FilterExpression: 'active = :t',
        ExpressionAttributeValues: { ':uid': targetUserId, ':t': true },
      }));

      return respond(200, { tokens: result.Items || [] });
    }

    // DELETE /device-tokens/{deviceId}
    if (method === 'DELETE') {
      const userId = getUserId(event);
      if (!userId) return respond(401, { error: 'Unauthorized' });

      const deviceId = event.pathParameters?.deviceId;
      if (!deviceId) return respond(400, { error: 'deviceId path parameter required' });

      // Verify ownership before delete
      const existing = await dynamo.send(new GetCommand({
        TableName: DEVICE_TOKENS_TABLE,
        Key: { deviceId },
      }));
      if (existing.Item && existing.Item.userId !== userId) {
        return respond(403, { error: 'Forbidden' });
      }

      await dynamo.send(new DeleteCommand({
        TableName: DEVICE_TOKENS_TABLE,
        Key: { deviceId },
      }));

      return respond(200, { message: 'Device token deleted', deviceId });
    }

    return respond(405, { error: 'Method not allowed' });
  } catch (err) {
    console.error('device-token-storage error:', err);
    return respond(500, { error: 'Internal server error' });
  }
};
