'use strict';

const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocumentClient, PutCommand, UpdateCommand } = require('@aws-sdk/lib-dynamodb');

const client = new DynamoDBClient({ region: process.env.AWS_REGION });
const dynamo = DynamoDBDocumentClient.from(client);

const MESSAGES_TABLE        = process.env.MESSAGES_TABLE;
const CONVERSATIONS_TABLE   = process.env.CONVERSATIONS_TABLE;
const USER_CONV_MAP_TABLE   = process.env.USER_CONV_MAP_TABLE;  // UserConversationMappings

/**
 * AppSync Events onPublish handler.
 * Must return { events: [...] } — NOT an HTTP response shape.
 * AppSync forwards the returned events to channel subscribers.
 *
 * ChatMessagesTable schema:
 *   PK: conversationId (STRING), SK: messageId (STRING)
 *   GSI TimestampIndex: conversationId + timestamp (NUMBER)
 *   GSI SenderIndex:    senderId + timestamp (NUMBER)
 *
 * ConversationsTable schema:
 *   PK: conversationId (STRING)
 *   GSI UserConversationsIndex: userId + lastMessageTimestamp (NUMBER)
 *   NOTE: This GSI is not being used directly; see UserConversationMappings below.
 *
 * UserConversationMappings table schema (new — Option B):
 *   PK: userId (STRING), SK: conversationId (STRING)
 *   GSI UserLastMessageIndex: userId + lastMessageTimestamp (NUMBER)
 *   Attributes: lastMessage, lastMessageTimestamp, clientId, therapistId, updatedAt
 *   One item per participant — two writes per message (client + therapist).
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
          // Participant IDs — used to populate UserConversationMappings
          clientId,
          therapistId,
          // Attachment fields — all optional
          attachmentUrl,
          attachmentType,    // 'image' | 'video' | 'document' | 'audio'
          attachmentName,    // original filename
          attachmentSize,    // bytes (NUMBER)
          thumbnailUrl,      // for image/video previews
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

        const createdAt = new Date(timestamp).toISOString();

        // ── 1. Persist message — idempotent via condition on the sort key ──────
        await dynamo.send(new PutCommand({
          TableName: MESSAGES_TABLE,
          Item: {
            conversationId,
            messageId,
            senderId,
            content,
            messageType,
            timestamp,      // NUMBER — GSI sort-key
            createdAt,
            // Attachment fields — written only if present (backward-compatible)
            ...(attachmentUrl  && { attachmentUrl }),
            ...(attachmentType && { attachmentType }),
            ...(attachmentName && { attachmentName }),
            ...(attachmentSize != null && { attachmentSize: Number(attachmentSize) }),
            ...(thumbnailUrl   && { thumbnailUrl }),
          },
          ConditionExpression: 'attribute_not_exists(messageId)',
        }));

        // ── 2. Update conversation's last-message metadata ────────────────────
        // lastMessageTimestamp is NUMBER — matches the conversations GSI sort-key type
        await dynamo.send(new UpdateCommand({
          TableName: CONVERSATIONS_TABLE,
          Key: { conversationId },
          UpdateExpression:
            'SET lastMessage = :msg, lastMessageTimestamp = :ts, updatedAt = :iso',
          ExpressionAttributeValues: {
            ':msg': content,
            ':ts': timestamp,
            ':iso': createdAt,
          },
        }));

        // ── 3. Write per-user conversation mappings (Option B) ─────────────────
        // One item per participant so clients can list their conversations via
        // the UserConversationMappings GSI without changing ConversationsTable schema.
        if (USER_CONV_MAP_TABLE && (clientId || therapistId)) {
          const participants = [
            clientId     ? { userId: clientId,    role: 'client'    } : null,
            therapistId  ? { userId: therapistId, role: 'therapist' } : null,
          ].filter(Boolean);

          await Promise.all(participants.map(({ userId, role }) =>
            dynamo.send(new UpdateCommand({
              TableName: USER_CONV_MAP_TABLE,
              Key: { userId, conversationId },
              UpdateExpression:
                'SET lastMessage = :msg, lastMessageTimestamp = :ts, updatedAt = :iso, ' +
                'clientId = :cid, therapistId = :tid, #role = :role',
              ExpressionAttributeNames: { '#role': 'role' },
              ExpressionAttributeValues: {
                ':msg':  content,
                ':ts':   timestamp,
                ':iso':  createdAt,
                ':cid':  clientId    ?? null,
                ':tid':  therapistId ?? null,
                ':role': role,
              },
            }))
          ));
        }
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
