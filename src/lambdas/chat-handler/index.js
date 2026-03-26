'use strict';

const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocumentClient, PutCommand, UpdateCommand } = require('@aws-sdk/lib-dynamodb');

const client = new DynamoDBClient({ region: process.env.AWS_REGION });
const dynamo = DynamoDBDocumentClient.from(client);

const MESSAGES_TABLE = process.env.MESSAGES_TABLE;
const CONVERSATIONS_TABLE = process.env.CONVERSATIONS_TABLE;

/**
 * AppSync Events onPublish handler.
 * Must return { events: [...] } — NOT an HTTP response shape.
 * AppSync forwards the returned events to channel subscribers.
 */
exports.handler = async (event) => {
  console.log('chat-handler invoked:', JSON.stringify(event, null, 2));

  const events = event.events || [];

  const processed = await Promise.allSettled(
    events.map(async (e) => {
      try {
        const payload = e.payload || {};
        const {
          conversationId,
          messageId,
          senderId,
          content,
          messageType = 'text',
          timestamp = new Date().toISOString(),
        } = payload;

        if (!conversationId || !messageId || !senderId) {
          console.warn('Missing required fields in event payload:', payload);
          return e;
        }

        // Store message
        await dynamo.send(new PutCommand({
          TableName: MESSAGES_TABLE,
          Item: {
            conversationId,
            messageId,
            senderId,
            content,
            messageType,
            timestamp,
            createdAt: timestamp,
          },
          ConditionExpression: 'attribute_not_exists(messageId)',
        }));

        // Update conversation's last message
        await dynamo.send(new UpdateCommand({
          TableName: CONVERSATIONS_TABLE,
          Key: { conversationId },
          UpdateExpression:
            'SET lastMessage = :msg, lastMessageAt = :ts, updatedAt = :ts',
          ExpressionAttributeValues: {
            ':msg': content,
            ':ts': timestamp,
          },
        }));

        return e;
      } catch (err) {
        // ConditionalCheckFailedException = duplicate message — idempotent, not an error
        if (err.name === 'ConditionalCheckFailedException') {
          console.log('Duplicate message, skipping:', e.payload?.messageId);
          return e;
        }
        console.error('Failed to process event:', err);
        return e;
      }
    }),
  );

  // Return ALL events regardless of individual DDB errors so AppSync
  // still delivers messages to subscribers even if persistence fails.
  return { events };
};
