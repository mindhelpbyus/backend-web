'use strict';

const { PinpointClient, CreateEndpointCommand, UpdateEndpointCommand, DeleteEndpointCommand } = require('@aws-sdk/client-pinpoint');
const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocumentClient, PutCommand, DeleteCommand, UpdateCommand } = require('@aws-sdk/lib-dynamodb');

const region = process.env.AWS_REGION;
const pinpoint = new PinpointClient({ region });
const ddbClient = new DynamoDBClient({ region });
const dynamo = DynamoDBDocumentClient.from(ddbClient);

const DEVICE_TOKENS_TABLE = process.env.DEVICE_TOKENS_TABLE;
const USER_ENDPOINTS_TABLE = process.env.USER_ENDPOINTS_TABLE;
const PINPOINT_APP_ID = process.env.PINPOINT_APP_ID || process.env.END_USER_MESSAGING_APP_ID;

/**
 * AppSync Events token-manager handler.
 * Manages device token lifecycle: register, update, deactivate.
 * Returns { events: [...] } so AppSync can forward to subscribers.
 *
 * DeviceTokensTable schema:
 *   PK: userId (STRING), SK: deviceId (STRING)
 *
 * UserEndpointsTable schema:
 *   PK: userId (STRING), SK: endpointId (STRING)
 *   — endpointId maps to deviceId (same physical device, different attribute name)
 *
 * Expected payload shapes:
 *   register:   { action: 'register',   userId, deviceId, token, platform, appVersion }
 *   update:     { action: 'update',     userId, deviceId, token }
 *   deactivate: { action: 'deactivate', userId, deviceId }
 */
exports.handler = async (event) => {
  console.log('token-manager invoked:', JSON.stringify(event, null, 2));

  const events = event.events || [];

  await Promise.allSettled(
    events.map(async (e) => {
      const payload = e.payload || {};
      const { action, userId, deviceId, token, platform, appVersion } = payload;

      if (!userId || !deviceId) {
        console.warn('token-manager: missing userId or deviceId', payload);
        return;
      }

      const now = new Date().toISOString();

      try {
        switch (action) {
          case 'register': {
            if (!token || !platform) {
              console.warn('token-manager register: missing token or platform');
              return;
            }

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

            // UserEndpointsTable: PK=userId, SK=endpointId (= deviceId)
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

            // Register Pinpoint endpoint
            if (PINPOINT_APP_ID) {
              await pinpoint.send(new CreateEndpointCommand({
                ApplicationId: PINPOINT_APP_ID,
                EndpointId: deviceId,
                EndpointRequest: {
                  Address: token,
                  ChannelType: platform === 'ios' ? 'APNS' : 'GCM',
                  EffectiveDate: now,
                  OptOut: 'NONE',
                  RequestId: deviceId,
                  User: { UserId: userId },
                },
              })).catch((err) => console.warn('Pinpoint register error (non-fatal):', err.message));
            }
            break;
          }

          case 'update': {
            if (!token) {
              console.warn('token-manager update: missing token');
              return;
            }

            // DeviceTokensTable composite key: PK=userId, SK=deviceId
            await dynamo.send(new UpdateCommand({
              TableName: DEVICE_TOKENS_TABLE,
              Key: { userId, deviceId },
              UpdateExpression: 'SET #tk = :token, updatedAt = :now',
              ExpressionAttributeNames: { '#tk': 'token' },
              ExpressionAttributeValues: { ':token': token, ':now': now },
            }));

            if (PINPOINT_APP_ID) {
              await pinpoint.send(new UpdateEndpointCommand({
                ApplicationId: PINPOINT_APP_ID,
                EndpointId: deviceId,
                EndpointRequest: {
                  Address: token,
                  EffectiveDate: now,
                  OptOut: 'NONE',
                  User: { UserId: userId },
                },
              })).catch((err) => console.warn('Pinpoint update error (non-fatal):', err.message));
            }
            break;
          }

          case 'deactivate': {
            // DeviceTokensTable composite key: PK=userId, SK=deviceId
            await dynamo.send(new UpdateCommand({
              TableName: DEVICE_TOKENS_TABLE,
              Key: { userId, deviceId },
              UpdateExpression: 'SET active = :f, updatedAt = :now',
              ExpressionAttributeValues: { ':f': false, ':now': now },
            }));

            // UserEndpointsTable: PK=userId, SK=endpointId (= deviceId)
            await dynamo.send(new UpdateCommand({
              TableName: USER_ENDPOINTS_TABLE,
              Key: { userId, endpointId: deviceId },
              UpdateExpression: 'SET active = :f, updatedAt = :now',
              ExpressionAttributeValues: { ':f': false, ':now': now },
            })).catch(() => { /* item might not exist */ });

            if (PINPOINT_APP_ID) {
              await pinpoint.send(new DeleteEndpointCommand({
                ApplicationId: PINPOINT_APP_ID,
                EndpointId: deviceId,
              })).catch((err) => console.warn('Pinpoint deactivate error (non-fatal):', err.message));
            }
            break;
          }

          default:
            console.warn('token-manager: unknown action', action);
        }
      } catch (err) {
        console.error(`token-manager ${action} failed:`, err);
      }
    }),
  );

  return { events };
};
