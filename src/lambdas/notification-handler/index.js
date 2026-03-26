'use strict';

const { PinpointClient, SendMessagesCommand } = require('@aws-sdk/client-pinpoint');
const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocumentClient, QueryCommand, PutCommand } = require('@aws-sdk/lib-dynamodb');

const region = process.env.AWS_REGION;
const pinpoint = new PinpointClient({ region });
const ddbClient = new DynamoDBClient({ region });
const dynamo = DynamoDBDocumentClient.from(ddbClient);

const DEVICE_TOKENS_TABLE = process.env.DEVICE_TOKENS_TABLE;
const NOTIFICATION_DELIVERIES_TABLE = process.env.NOTIFICATION_DELIVERIES_TABLE;
const PINPOINT_APP_ID = process.env.PINPOINT_APP_ID;

/**
 * AppSync Events notification handler.
 * Receives push-notification events and delivers them via Pinpoint.
 * Must return { events: [...] } so AppSync can forward to subscribers.
 *
 * DeviceTokensTable schema:
 *   PK: userId (STRING), SK: deviceId (STRING)
 *   — userId IS the partition key, query directly, no GSI needed
 *
 * NotificationDeliveriesTable schema:
 *   PK: notificationId (STRING)
 *   GSI UserNotificationsIndex: PK=userId, SK=timestamp (NUMBER)
 */
exports.handler = async (event) => {
  console.log('notification-handler invoked:', JSON.stringify(event, null, 2));

  const events = event.events || [];

  await Promise.allSettled(
    events.map(async (e) => {
      try {
        const payload = e.payload || {};
        const { recipientUserId, title, body, data = {}, notificationId } = payload;

        if (!recipientUserId || !title) {
          console.warn('Skipping notification — missing recipientUserId or title');
          return;
        }

        // userId is the partition key on DeviceTokensTable — query directly
        const tokenResult = await dynamo.send(new QueryCommand({
          TableName: DEVICE_TOKENS_TABLE,
          KeyConditionExpression: 'userId = :uid',
          FilterExpression: 'active = :t',
          ExpressionAttributeValues: { ':uid': recipientUserId, ':t': true },
        }));

        const tokens = tokenResult.Items || [];
        if (tokens.length === 0) {
          console.log(`No active tokens for user ${recipientUserId}`);
          return;
        }

        // Build Pinpoint address map: { token → { ChannelType } }
        const addresses = tokens.reduce((acc, t) => {
          acc[t.token] = { ChannelType: t.platform === 'ios' ? 'APNS' : 'GCM' };
          return acc;
        }, {});

        await pinpoint.send(new SendMessagesCommand({
          ApplicationId: PINPOINT_APP_ID,
          MessageRequest: {
            Addresses: addresses,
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

        const now = Date.now();

        // Record delivery — PK is notificationId (not deliveryId)
        await dynamo.send(new PutCommand({
          TableName: NOTIFICATION_DELIVERIES_TABLE,
          Item: {
            notificationId: notificationId || `${recipientUserId}-${now}`,
            userId: recipientUserId,
            title,
            body,
            data,
            deviceCount: tokens.length,
            timestamp: now,                          // NUMBER — matches GSI sort key type
            sentAt: new Date(now).toISOString(),
            status: 'sent',
          },
        }));
      } catch (err) {
        console.error('Failed to process notification event:', err);
      }
    }),
  );

  return { events };
};
