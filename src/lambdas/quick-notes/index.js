'use strict';

const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const {
  DynamoDBDocumentClient,
  PutCommand,
  QueryCommand,
  UpdateCommand,
  DeleteCommand,
} = require('@aws-sdk/lib-dynamodb');
const { randomUUID } = require('crypto');

const client = new DynamoDBClient({ region: process.env.AWS_REGION });
const dynamo = DynamoDBDocumentClient.from(client);

const QUICK_NOTES_TABLE = process.env.QUICK_NOTES_TABLE;

/**
 * QuickNotesTable schema:
 *   PK: therapistId (STRING)  — Cognito sub or integer therapist ID
 *   SK: noteId     (STRING)  — UUID
 *   GSI CreatedAtIndex: PK=therapistId, SK=createdAt (NUMBER, epoch ms)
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
 * Extract therapist identity from Cognito JWT claims injected by API Gateway.
 * Fallback: decode the bearer token payload (safe — API GW already validated sig).
 * Returns { sub, therapistId } where sub is the Cognito user ID.
 */
function getCallerInfo(event) {
  const claims =
    event.requestContext?.authorizer?.jwt?.claims ||
    event.requestContext?.authorizer?.claims;

  if (claims?.sub) {
    return { sub: claims.sub };
  }

  const auth = event.headers?.authorization || event.headers?.Authorization || '';
  const token = auth.replace(/^Bearer\s+/i, '');
  if (token) {
    try {
      const payload = JSON.parse(
        Buffer.from(token.split('.')[1], 'base64').toString('utf8'),
      );
      if (payload.sub) return { sub: payload.sub };
    } catch { /* ignore */ }
  }
  return null;
}

/**
 * Parse therapistId from body or query string.
 * The Flutter app sends therapistId (integer from the User table) so we can
 * partition notes by therapist.  If missing, fall back to Cognito sub.
 */
function resolveTherapistId(event, caller) {
  // POST/PUT body
  if (event.body) {
    try {
      const body = JSON.parse(event.body);
      if (body.therapistId) return String(body.therapistId);
    } catch { /* ignore */ }
  }

  // GET/DELETE query string
  const qs = event.queryStringParameters || {};
  if (qs.therapistId) return String(qs.therapistId);

  // Fallback to Cognito sub
  return caller?.sub || null;
}

exports.handler = async (event) => {
  const method = event.requestContext?.http?.method || event.httpMethod || 'GET';
  const path = event.rawPath || event.path || '';
  console.log(`quick-notes: ${method} ${path}`);

  try {
    const caller = getCallerInfo(event);
    if (!caller) return respond(401, { error: 'Unauthorized' });

    const therapistId = resolveTherapistId(event, caller);
    if (!therapistId) return respond(400, { error: 'therapistId is required' });

    // ── POST /quick-notes ─────────────────────────────────────────────────────
    if (method === 'POST' && !event.pathParameters?.noteId) {
      const body = JSON.parse(event.body || '{}');
      const content = body.content;

      if (!content || typeof content !== 'string' || content.trim().length === 0) {
        return respond(400, { error: 'content is required and must be a non-empty string' });
      }

      const now = Date.now();
      const noteId = randomUUID();

      const item = {
        therapistId,
        therapistName: body.therapistName || '',
        noteId,
        content: content.trim(),
        createdAt: now,
        updatedAt: now,
      };

      await dynamo.send(new PutCommand({
        TableName: QUICK_NOTES_TABLE,
        Item: item,
      }));

      console.log(`Created quick note ${noteId} for therapist ${therapistId}`);
      return respond(201, { success: true, data: item });
    }

    // ── GET /quick-notes ──────────────────────────────────────────────────────
    if (method === 'GET' && !event.pathParameters?.noteId) {
      const qs = event.queryStringParameters || {};
      const limit = Math.min(parseInt(qs.limit || '50', 10), 100);

      // Query the CreatedAtIndex GSI for reverse-chronological order
      const params = {
        TableName: QUICK_NOTES_TABLE,
        IndexName: 'CreatedAtIndex',
        KeyConditionExpression: 'therapistId = :tid',
        ExpressionAttributeValues: { ':tid': therapistId },
        ScanIndexForward: false, // newest first
        Limit: limit,
      };

      // Pagination: cursor-based via lastEvaluatedKey
      if (qs.cursor) {
        try {
          params.ExclusiveStartKey = JSON.parse(
            Buffer.from(qs.cursor, 'base64url').toString('utf8'),
          );
        } catch { /* ignore bad cursor */ }
      }

      const result = await dynamo.send(new QueryCommand(params));

      const response = {
        success: true,
        data: {
          items: result.Items || [],
          count: (result.Items || []).length,
        },
      };

      // Pagination cursor for next page
      if (result.LastEvaluatedKey) {
        response.data.nextCursor = Buffer.from(
          JSON.stringify(result.LastEvaluatedKey),
        ).toString('base64url');
      }

      return respond(200, response);
    }

    // ── PUT /quick-notes/{noteId} ─────────────────────────────────────────────
    if (method === 'PUT' && event.pathParameters?.noteId) {
      const noteId = event.pathParameters.noteId;
      const body = JSON.parse(event.body || '{}');
      const content = body.content;

      if (!content || typeof content !== 'string' || content.trim().length === 0) {
        return respond(400, { error: 'content is required and must be a non-empty string' });
      }

      const now = Date.now();

      const result = await dynamo.send(new UpdateCommand({
        TableName: QUICK_NOTES_TABLE,
        Key: { therapistId, noteId },
        UpdateExpression: 'SET content = :c, updatedAt = :u',
        ExpressionAttributeValues: {
          ':c': content.trim(),
          ':u': now,
        },
        ConditionExpression: 'attribute_exists(therapistId)',
        ReturnValues: 'ALL_NEW',
      }));

      console.log(`Updated quick note ${noteId} for therapist ${therapistId}`);
      return respond(200, { success: true, data: result.Attributes });
    }

    // ── DELETE /quick-notes/{noteId} ──────────────────────────────────────────
    if (method === 'DELETE' && event.pathParameters?.noteId) {
      const noteId = event.pathParameters.noteId;

      await dynamo.send(new DeleteCommand({
        TableName: QUICK_NOTES_TABLE,
        Key: { therapistId, noteId },
        ConditionExpression: 'attribute_exists(therapistId)',
      }));

      console.log(`Deleted quick note ${noteId} for therapist ${therapistId}`);
      return respond(200, { success: true, message: 'Note deleted' });
    }

    return respond(405, { error: 'Method not allowed' });
  } catch (err) {
    // ConditionalCheckFailed = item doesn't exist (update/delete on missing note)
    if (err.name === 'ConditionalCheckFailedException') {
      return respond(404, { error: 'Note not found' });
    }
    console.error('quick-notes error:', err);
    return respond(500, { error: 'Internal server error' });
  }
};
