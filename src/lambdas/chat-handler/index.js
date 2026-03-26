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
 *
 * ChatMessagesTable schema:
 *   PK: conversationId (STRING), SK: messageId (STRING)
 *   GSI: conversationId + timestamp (NUMBER), senderId + timestamp (NUMBER)
 *
 * ConversationsTable schema:
 *   PK: conversationId (STRING)
 *   GSI: userId + lastMessageTimestamp (NUMBER)
 */
exports.handler = async (event) => {
  console.log('chat-handler invoked:', JSON.stringify(event, null, 2));

  const events = event.events || [];

  await Promise.allSettled(
    events.map(async (e) => {
      try {
        const payload = e.payload || {};
        const {
          conversationId,
          messageId,
          senderId,
          content,
          messageType = 'text',
        } = payload;

        if (!conversationId || !messageId || !senderId) {
          console.warn('Missing required fields in event payload:', payload);
          return;
        }

        // Timestamp must be a NUMBER to satisfy the GSI sort-key type constraint.
        // Accept Unix millis from client; fall back to now.
        const timestamp = typeof payload.timestamp === 'number'
          ? payload.timestamp
          : Date.now();

        // Persist message — idempotent via condition on the sort key
        await dynamo.send(new PutCommand({
          TableName: MESSAGES_TABLE,
          Item: {
            conversationId,
            messageId,
            senderId,
            content,
            messageType,
            timestamp,           // NUMBER — matches GSI sort-key type
            createdAt: new Date(timestamp).toISOString(),
          },
          ConditionExpression: 'attribute_not_exists(messageId)',
        }));

        // Update conversation's last-message metadata
        // lastMessageTimestamp is NUMBER — matches the conversations GSI sort-key type
        await dynamo.send(new UpdateCommand({
          TableName: CONVERSATIONS_TABLE,
          Key: { conversationId },
          UpdateExpression:
            'SET lastMessage = :msg, lastMessageTimestamp = :ts, updatedAt = :iso',
          ExpressionAttributeValues: {
            ':msg': content,
            ':ts': timestamp,
            ':iso': new Date(timestamp).toISOString(),
          },
        }));
      } catch (err) {
        if (err.name === 'ConditionalCheckFailedException') {
          console.log('Duplicate message, skipping:', e.payload?.messageId);
          return;
        }
        console.error('Failed to process chat event:', err);
      }
    }),
  );

  // Return ALL events so AppSync delivers them to subscribers even if persistence fails.
  return { events };
};
