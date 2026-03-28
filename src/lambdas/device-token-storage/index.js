'use strict';

const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const {
  DynamoDBDocumentClient,
  PutCommand,
  QueryCommand,
  DeleteCommand,
} = require('@aws-sdk/lib-dynamodb');

const client = new DynamoDBClient({ region: process.env.AWS_REGION });
const dynamo = DynamoDBDocumentClient.from(client);

const DEVICE_TOKENS_TABLE = process.env.DEVICE_TOKENS_TABLE;
const USER_ENDPOINTS_TABLE = process.env.USER_ENDPOINTS_TABLE;

/**
 * DeviceTokensTable schema:
 *   PK: userId (STRING), SK: deviceId (STRING)
 *   GSI DeviceIdIndex: PK=deviceId
 *   GSI PlatformIndex: PK=platform, SK=userId
 *
 * UserEndpointsTable schema:
 *   PK: userId (STRING), SK: endpointId (STRING)
 *   GSI EndpointIdIndex: PK=endpointId
 */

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
 * Extract userId from Cognito JWT claims injected by API Gateway JWT authorizer.
 * Fallback: decode the bearer token payload (safe — API GW already validated sig).
 */
function getUserId(event) {
  const claims =
    event.requestContext?.authorizer?.jwt?.claims ||
    event.requestContext?.authorizer?.claims;
  if (claims?.sub) return claims.sub;

  const auth = event.headers?.authorization || event.headers?.Authorization || '';
  const token = auth.replace(/^Bearer\s+/i, '');
  if (token) {
    try {
      const payload = JSON.parse(
        Buffer.from(token.split('.')[1], 'base64').toString('utf8'),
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
    // ── POST /device-tokens ───────────────────────────────────────────────────
    if (method === 'POST') {
      const userId = getUserId(event);
      if (!userId) return respond(401, { error: 'Unauthorized' });

      const body = JSON.parse(event.body || '{}');
      
      // Support old client apps that sent deviceToken instead of deviceId + token
      const token = body.token || body.deviceToken;
      const platform = body.platform;
      const appVersion = body.appVersion || body.deviceInfo?.appVersion;
      
      let deviceId = body.deviceId || body.endpointId;
      if (!deviceId && token && platform) {
        const crypto = require('crypto');
        const hash = crypto.createHash('sha256')
          .update(`${token}-${platform}`)
          .digest('hex');
        deviceId = `${platform.toLowerCase()}-${hash.substring(0, 32)}`;
      }

      if (!deviceId || !token || !platform) {
        return respond(400, { error: 'deviceId, token, and platform are required' });
      }

      const now = new Date().toISOString();

      // DeviceTokensTable: PK=userId, SK=deviceId
      await dynamo.send(new PutCommand({
        TableName: DEVICE_TOKENS_TABLE,
        Item: {
          userId,
          deviceId,
          token,
          platform,
          appVersion: appVersion || 'unknown',
          active: true,
          registeredAt: now,
          updatedAt: now,
        },
      }));

      // UserEndpointsTable: PK=userId, SK=endpointId (same value as deviceId here)
      await dynamo.send(new PutCommand({
        TableName: USER_ENDPOINTS_TABLE,
        Item: {
          userId,
          endpointId: deviceId,   // SK is endpointId, not deviceId
          platform,
          active: true,
          updatedAt: now,
        },
      }));

      return respond(200, { message: 'Device token registered', deviceId });
    }

    // ── GET /device-tokens/{userId} ───────────────────────────────────────────
    if (method === 'GET') {
      const pathUserId = event.pathParameters?.userId;
      const callerUserId = getUserId(event);
      if (!callerUserId) return respond(401, { error: 'Unauthorized' });
      if (pathUserId && pathUserId !== callerUserId) {
        return respond(403, { error: 'Forbidden' });
      }

      const targetUserId = pathUserId || callerUserId;

      // userId IS the partition key — query the table directly, no GSI needed
      const result = await dynamo.send(new QueryCommand({
        TableName: DEVICE_TOKENS_TABLE,
        KeyConditionExpression: 'userId = :uid',
        FilterExpression: 'active = :t',
        ExpressionAttributeValues: { ':uid': targetUserId, ':t': true },
      }));

      return respond(200, { tokens: result.Items || [] });
    }

    // ── DELETE /device-tokens/{deviceId} ─────────────────────────────────────
    if (method === 'DELETE') {
      const callerUserId = getUserId(event);
      if (!callerUserId) return respond(401, { error: 'Unauthorized' });

      const deviceId = event.pathParameters?.deviceId;
      if (!deviceId) return respond(400, { error: 'deviceId path parameter required' });

      // Resolve userId via DeviceIdIndex (deviceId alone is not enough — composite key)
      const lookup = await dynamo.send(new QueryCommand({
        TableName: DEVICE_TOKENS_TABLE,
        IndexName: 'DeviceIdIndex',
        KeyConditionExpression: 'deviceId = :did',
        ExpressionAttributeValues: { ':did': deviceId },
        Limit: 1,
      }));

      const item = lookup.Items?.[0];
      if (!item) return respond(404, { error: 'Device token not found' });
      if (item.userId !== callerUserId) return respond(403, { error: 'Forbidden' });

      // Delete with full composite key: PK=userId, SK=deviceId
      await dynamo.send(new DeleteCommand({
        TableName: DEVICE_TOKENS_TABLE,
        Key: { userId: item.userId, deviceId },
      }));

      // Also remove from UserEndpointsTable: PK=userId, SK=endpointId
      await dynamo.send(new DeleteCommand({
        TableName: USER_ENDPOINTS_TABLE,
        Key: { userId: item.userId, endpointId: deviceId },
      })).catch((err) => console.warn('Failed to delete from endpoints table (non-fatal):', err.message));

      return respond(200, { message: 'Device token deleted', deviceId });
    }

    return respond(405, { error: 'Method not allowed' });
  } catch (err) {
    console.error('device-token-storage error:', err);
    return respond(500, { error: 'Internal server error' });
  }
};
