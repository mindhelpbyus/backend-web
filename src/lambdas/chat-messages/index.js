'use strict';

const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const {
  DynamoDBDocumentClient,
  QueryCommand,
  GetCommand,
  UpdateCommand,
} = require('@aws-sdk/lib-dynamodb');

const client = new DynamoDBClient({ region: process.env.AWS_REGION });
const dynamo = DynamoDBDocumentClient.from(client);

const MESSAGES_TABLE      = process.env.MESSAGES_TABLE;
const CONVERSATIONS_TABLE = process.env.CONVERSATIONS_TABLE;
const USER_CONV_MAP_TABLE = process.env.USER_CONV_MAP_TABLE;

/**
 * HTTP API Gateway handler for chat message retrieval.
 *
 * Routes:
 *   GET /chat/messages/{conversationId}
 *       Query params:
 *         - limit      (default 50, max 100)
 *         - before     (Unix ms — fetch messages with timestamp < this value)
 *         - after      (Unix ms — fetch messages with timestamp > this value)
 *         - nextToken  (pagination cursor, base64url-encoded LastEvaluatedKey)
 *       Response: { messages: [...], nextToken? }
 *
 *   GET /chat/conversations/{userId}
 *       Lists all conversations for a user via UserConversationMappings table.
 *       Query params:
 *         - limit     (default 20, max 50)
 *         - nextToken
 *       Response: { conversations: [...], nextToken? }
 *
 *   GET /chat/conversation/{conversationId}
 *       Returns metadata for a single conversation.
 *       Response: { conversation: {...} }
 */
exports.handler = async (event) => {
  console.log('chat-messages handler invoked:', JSON.stringify(event, null, 2));

  const method     = event.requestContext?.http?.method || event.httpMethod || 'GET';
  const rawPath    = event.rawPath || event.path || '';
  const pathParams = event.pathParameters || {};
  const query      = event.queryStringParameters || {};

  try {
    // ── GET /chat/messages/{conversationId} ───────────────────────────────────
    if (method === 'GET' && rawPath.match(/\/chat\/messages\//)) {
      const conversationId = pathParams.conversationId;
      if (!conversationId) {
        return res(400, { error: 'Missing conversationId path parameter' });
      }

      const limit  = Math.min(parseInt(query.limit || '50', 10), 100);
      const before = query.before ? parseInt(query.before, 10) : undefined;
      const after  = query.after  ? parseInt(query.after,  10) : undefined;

      // Build KeyConditionExpression — 'timestamp' is a DDB reserved word, use alias
      let keyExpr = 'conversationId = :cid';
      const exprValues = { ':cid': conversationId };
      const exprNames  = {};

      if (before !== undefined && after !== undefined) {
        keyExpr += ' AND #ts BETWEEN :after AND :before';
        exprNames['#ts'] = 'timestamp';
        exprValues[':before'] = before;
        exprValues[':after']  = after;
      } else if (before !== undefined) {
        keyExpr += ' AND #ts < :before';
        exprNames['#ts'] = 'timestamp';
        exprValues[':before'] = before;
      } else if (after !== undefined) {
        keyExpr += ' AND #ts > :after';
        exprNames['#ts'] = 'timestamp';
        exprValues[':after'] = after;
      }

      const queryInput = {
        TableName:                 MESSAGES_TABLE,
        IndexName:                 'TimestampIndex',
        KeyConditionExpression:    keyExpr,
        ExpressionAttributeValues: exprValues,
        ScanIndexForward:          false,   // newest first
        Limit:                     limit,
      };

      // Only include ExpressionAttributeNames if we have aliases
      if (Object.keys(exprNames).length > 0) {
        queryInput.ExpressionAttributeNames = exprNames;
      }

      // Pagination
      if (query.nextToken) {
        try {
          queryInput.ExclusiveStartKey = JSON.parse(
            Buffer.from(query.nextToken, 'base64url').toString('utf8')
          );
        } catch {
          return res(400, { error: 'Invalid nextToken' });
        }
      }

      const result = await dynamo.send(new QueryCommand(queryInput));

      const body = { messages: (result.Items || []).map(formatMessage) };
      if (result.LastEvaluatedKey) {
        body.nextToken = Buffer.from(
          JSON.stringify(result.LastEvaluatedKey)
        ).toString('base64url');
      }
      return res(200, body);
    }

    // ── GET /chat/conversations/{userId} ──────────────────────────────────────
    if (method === 'GET' && rawPath.match(/\/chat\/conversations\//)) {
      const userId = pathParams.userId;
      if (!userId) {
        return res(400, { error: 'Missing userId path parameter' });
      }

      const limit = Math.min(parseInt(query.limit || '20', 10), 50);

      const queryInput = {
        TableName:                 USER_CONV_MAP_TABLE,
        KeyConditionExpression:    'userId = :uid',
        ExpressionAttributeValues: { ':uid': userId },
        ScanIndexForward:          false,   // most recent first
        Limit:                     limit,
      };

      if (query.nextToken) {
        try {
          queryInput.ExclusiveStartKey = JSON.parse(
            Buffer.from(query.nextToken, 'base64url').toString('utf8')
          );
        } catch {
          return res(400, { error: 'Invalid nextToken' });
        }
      }

      const result = await dynamo.send(new QueryCommand(queryInput));

      const body = { conversations: (result.Items || []).map(formatConversation) };
      if (result.LastEvaluatedKey) {
        body.nextToken = Buffer.from(
          JSON.stringify(result.LastEvaluatedKey)
        ).toString('base64url');
      }
      return res(200, body);
    }

    // ── GET /chat/conversation/{conversationId} ────────────────────────────────
    if (method === 'GET' && rawPath.match(/\/chat\/conversation\//)) {
      const conversationId = pathParams.conversationId;
      if (!conversationId) {
        return res(400, { error: 'Missing conversationId path parameter' });
      }

      const result = await dynamo.send(new GetCommand({
        TableName: CONVERSATIONS_TABLE,
        Key: { conversationId },
      }));

      if (!result.Item) {
        return res(404, { error: 'Conversation not found' });
      }
      return res(200, { conversation: formatConversation(result.Item) });
    }

    // ── PATCH /chat/conversations/{conversationId}/read ───────────────────────
    if (method === 'PATCH' && rawPath.match(/\/chat\/conversations\/[^/]+\/read$/)) {
      const conversationId = pathParams.conversationId;
      if (!conversationId) {
        return res(400, { error: 'Missing conversationId path parameter' });
      }

      let body = {};
      try {
        body = JSON.parse(event.body || '{}');
      } catch {
        return res(400, { error: 'Invalid JSON body' });
      }

      const userId = body.userId;
      if (!userId) {
        return res(400, { error: 'userId required in request body' });
      }

      await dynamo.send(new UpdateCommand({
        TableName: USER_CONV_MAP_TABLE,
        Key: { userId, conversationId },
        UpdateExpression: 'SET unreadCount = :zero',
        ExpressionAttributeValues: { ':zero': 0 },
        ConditionExpression: 'attribute_exists(userId)', // only update if record exists
      }));

      return res(200, { success: true });
    }

    return res(404, { error: `Route not found: ${method} ${rawPath}` });
  } catch (err) {
    console.error('chat-messages handler error:', err);
    return res(500, { error: 'Internal server error' });
  }
};

// ── Formatters ────────────────────────────────────────────────────────────────

function formatMessage(item) {
  const msg = {
    conversationId:  item.conversationId,
    id:              item.messageId,
    senderId:        item.senderId,
    senderName:      item.senderName || 'Unknown',
    content:         item.content,
    type:            item.messageType || 'text',
    timestamp:       item.createdAt || new Date(item.timestamp).toISOString(),
    status:          'delivered',
  };
  
  // Create an attachment object if attachmentUrl exists
  if (item.attachmentUrl) {
    msg.attachments = [{
      url: item.attachmentUrl,
      fileType: item.attachmentType || 'unknown',
      fileName: item.attachmentName || 'attachment',
      fileSize: item.attachmentSize,
      thumbnailUrl: item.thumbnailUrl
    }];
  }
  
  return msg;
}

function formatConversation(item) {
  return {
    conversationId:       item.conversationId,
    userId:               item.userId,
    clientId:             item.clientId,
    therapistId:          item.therapistId,
    role:                 item.role,   // 'client' | 'therapist'
    lastMessage:          item.lastMessage,
    lastMessageTimestamp: item.lastMessageTimestamp,
    updatedAt:            item.updatedAt,
    unreadCount:          item.unreadCount || 0,
  };
}

// ── HTTP response helper ───────────────────────────────────────────────────────

function res(statusCode, body) {
  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type,Authorization',
    },
    body: JSON.stringify(body),
  };
}
