'use strict';

const {
  PinpointClient,
  SendMessagesCommand,
} = require('@aws-sdk/client-pinpoint');
const {
  SecretsManagerClient,
  GetSecretValueCommand,
} = require('@aws-sdk/client-secrets-manager');
const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const {
  DynamoDBDocumentClient,
  QueryCommand,
  PutCommand,
} = require('@aws-sdk/lib-dynamodb');

const region = process.env.AWS_REGION;
const pinpoint = new PinpointClient({ region });
const secrets = new SecretsManagerClient({ region });
const ddbClient = new DynamoDBClient({ region });
const dynamo = DynamoDBDocumentClient.from(ddbClient);

const DEVICE_TOKENS_TABLE = process.env.DEVICE_TOKENS_TABLE;
const NOTIFICATION_DELIVERIES_TABLE = process.env.NOTIFICATION_DELIVERIES_TABLE;
const PINPOINT_APP_ID = process.env.PINPOINT_APP_ID;

/**
 * AppSync Events notification handler.
 * Receives push-notification events and delivers them via Pinpoint.
 * Must return { events: [...] } so AppSync can forward to subscribers.
 */
exports.handler = async (event) => {
  console.log('notification-handler invoked:', JSON.stringify(event, null, 2));

  const events = event.events || [];

  await Promise.allSettled(
    events.map(async (e) => {
      try {
        const payload = e.payload || {};
        const { recipientUserId, title, body, data = {} } = payload;

        if (!recipientUserId || !title) {
          console.warn('Skipping notification — missing recipientUserId or title');
          return;
        }

        // Fetch active device tokens for the recipient
        const tokenResult = await dynamo.send(new QueryCommand({
          TableName: DEVICE_TOKENS_TABLE,
          IndexName: 'userId-index',
          KeyConditionExpression: 'userId = :uid',
          FilterExpression: 'active = :t',
          ExpressionAttributeValues: { ':uid': recipientUserId, ':t': true },
        }));

        const tokens = tokenResult.Items || [];
        if (tokens.length === 0) {
          console.log(`No active tokens for user ${recipientUserId}`);
          return;
        }

        // Send via Pinpoint to each device token
        const messageMap = {};
        for (const t of tokens) {
          messageMap[t.token] = {
            Addresses: {
              [t.token]: { ChannelType: t.platform === 'ios' ? 'APNS' : 'GCM' },
            },
          };
        }

        await pinpoint.send(new SendMessagesCommand({
          ApplicationId: PINPOINT_APP_ID,
          MessageRequest: {
            Addresses: tokens.reduce((acc, t) => {
              acc[t.token] = {
                ChannelType: t.platform === 'ios' ? 'APNS' : 'GCM',
              };
              return acc;
            }, {}),
            MessageConfiguration: {
              APNSMessage: {
                Action: 'OPEN_APP',
                Title: title,
                Body: body,
                Data: data,
              },
              GCMMessage: {
                Action: 'OPEN_APP',
                Title: title,
                Body: body,
                Data: data,
              },
            },
          },
        }));

        // Record delivery attempt
        await dynamo.send(new PutCommand({
          TableName: NOTIFICATION_DELIVERIES_TABLE,
          Item: {
            deliveryId: `${recipientUserId}-${Date.now()}`,
            recipientUserId,
            title,
            body,
            data,
            deviceCount: tokens.length,
            sentAt: new Date().toISOString(),
            status: 'sent',
          },
        }));
      } catch (err) {
        console.error('Failed to process notification event:', err);
        // Swallow error — don't block other notifications
      }
    }),
  );

  return { events };
};
