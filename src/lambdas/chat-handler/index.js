const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocumentClient, PutCommand, UpdateCommand } = require('@aws-sdk/lib-dynamodb');

// Inline notification publisher functions to avoid import issues
const https = require('https');
const { SignatureV4 } = require('@aws-sdk/signature-v4');
const { Sha256 } = require('@aws-crypto/sha256-js');
const { HttpRequest } = require('@smithy/protocol-http');
const { defaultProvider } = require('@aws-sdk/credential-provider-node');

const client = new DynamoDBClient({});
const docClient = DynamoDBDocumentClient.from(client);

// Environment variables
const APPSYNC_EVENT_ENDPOINT = process.env.APPSYNC_EVENT_ENDPOINT;
const AWS_REGION = process.env.AWS_REGION;

/**
 * Make HTTPS request with signed headers
 */
function makeHttpsRequest(signedRequest) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: signedRequest.hostname,
      path: signedRequest.path,
      method: signedRequest.method,
      headers: signedRequest.headers,
    };
    
    const req = https.request(options, (res) => {
      let body = '';
      
      res.on('data', (chunk) => {
        body += chunk;
      });
      
      res.on('end', () => {
        resolve({
          statusCode: res.statusCode,
          body: body,
        });
      });
    });
    
    req.on('error', (error) => {
      reject(error);
    });
    
    if (signedRequest.body) {
      req.write(signedRequest.body);
    }
    
    req.end();
  });
}

/**
 * Publish an event to AppSync Event API channel
 */
async function publishEvent(channel, event) {
  try {
    console.log(`📤 Publishing event to channel: ${channel}`);
    console.log(`📦 Event payload:`, JSON.stringify(event));
    
    if (!APPSYNC_EVENT_ENDPOINT) {
      console.warn('⚠️ APPSYNC_EVENT_ENDPOINT not configured, skipping notification');
      return { success: false, error: 'AppSync endpoint not configured' };
    }
    
    // Convert event to JSON string as required by AppSync Event API
    const eventString = JSON.stringify(event);
    
    // Prepare the event payload
    const eventPayload = {
      channel: channel,
      events: [eventString], // Array of JSON strings
    };
    
    const body = JSON.stringify(eventPayload);
    
    // Parse endpoint URL
    const endpointUrl = new URL(APPSYNC_EVENT_ENDPOINT);
    
    // Create HTTP request
    const request = new HttpRequest({
      hostname: endpointUrl.hostname,
      path: endpointUrl.pathname,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'host': endpointUrl.hostname,
      },
      body: body,
    });
    
    // Sign request with IAM credentials (SigV4)
    const signer = new SignatureV4({
      service: 'appsync',
      region: AWS_REGION,
      credentials: defaultProvider(),
      sha256: Sha256,
    });
    
    const signedRequest = await signer.sign(request);
    
    // Make HTTPS request
    const response = await makeHttpsRequest(signedRequest);
    
    if (response.statusCode >= 200 && response.statusCode < 300) {
      console.log(`✅ Event published successfully to ${channel}`);
      return { success: true };
    } else {
      console.error(`❌ Failed to publish event to ${channel}`);
      console.error(`   Status: ${response.statusCode}`);
      console.error(`   Response: ${response.body}`);
      return {
        success: false,
        error: `HTTP ${response.statusCode}: ${response.body}`,
      };
    }
  } catch (error) {
    console.error(`❌ Error publishing event to ${channel}:`, {
      error: error.message,
      stack: error.stack,
    });
    return {
      success: false,
      error: error.message,
    };
  }
}

/**
 * Publish a message notification event
 */
async function publishMessageNotification(
  userId,
  conversationId,
  senderName,
  messagePreview,
  additionalData = {}
) {
  console.log(`📨 Publishing message notification for user ${userId}`);
  
  const event = {
    type: 'message',
    userId: userId,
    title: `New message from ${senderName}`,
    body: messagePreview,
    data: {
      conversationId: conversationId,
      senderId: additionalData.senderId,
      messageId: additionalData.messageId,
      ...additionalData,
    },
    priority: 'normal',
    ttl: 3600, // 1 hour
  };
  
  return await publishEvent('notifications/message', event);
}

exports.handler = async (event) => {
  console.log('Received event:', JSON.stringify(event, null, 2));
  
  // AppSync Events API onPublish contract:
  //   Input:  { events: [{ payload: { type, conversationId, payload } }] }
  //   Output: { events: [...] }  ← MUST return this shape to forward to subscribers
  //
  // Returning { statusCode, body } (HTTP-style) causes a 502 DependencyFailedException.
  // Always return { events } on both success and error paths — even on failure, returning
  // the original events ensures AppSync still delivers them to subscribers.
  const originalEvents = event.events || [];
  
  try {
    const events = originalEvents;
    
    for (const eventWrapper of events) {
      // Extract the actual event payload
      const messageEvent = eventWrapper.payload || eventWrapper;
      console.log('Processing message event:', JSON.stringify(messageEvent));
      
      if (messageEvent.type === 'message') {
        const { conversationId, payload } = messageEvent;
        
        if (!payload || !payload.id) {
          console.warn('Invalid message payload, skipping');
          continue;
        }
        
        // Store message in DynamoDB
        await docClient.send(new PutCommand({
          TableName: process.env.MESSAGES_TABLE,
          Item: {
            conversationId: conversationId,
            messageId: payload.id,
            timestamp: new Date(payload.timestamp).getTime(),
            senderId: payload.senderId,
            senderName: payload.senderName,
            content: payload.content,
            type: payload.type,
            status: 'delivered',
            attachments: payload.attachments || [],
            createdAt: new Date().toISOString(),
          },
        }));
        
        console.log(`Message ${payload.id} stored in DynamoDB`);
        
        // Update conversation metadata
        try {
          await docClient.send(new UpdateCommand({
            TableName: process.env.CONVERSATIONS_TABLE,
            Key: { conversationId: conversationId },
            UpdateExpression: 'SET lastMessage = :msg, lastMessageTime = :time, updatedAt = :now',
            ExpressionAttributeValues: {
              ':msg': payload.content,
              ':time': new Date(payload.timestamp).getTime(),
              ':now': new Date().toISOString(),
            },
          }));
          console.log(`Conversation ${conversationId} metadata updated`);
        } catch (updateError) {
          console.warn('Failed to update conversation metadata:', updateError.message);
          // Don't fail the whole operation if conversation update fails
        }
        
        // Publish push notification event
        // Determine recipient: if sender is patient, notify doctor; if sender is doctor, notify patient
        try {
          const recipientId = messageEvent.doctorId === payload.senderId 
            ? messageEvent.patientId 
            : messageEvent.doctorId;
          
          if (recipientId) {
            // Create message preview (truncate if too long)
            const messagePreview = payload.content.length > 100 
              ? payload.content.substring(0, 97) + '...'
              : payload.content;
            
            const notificationResult = await publishMessageNotification(
              recipientId,
              conversationId,
              payload.senderName,
              messagePreview,
              {
                senderId: payload.senderId,
                messageId: payload.id,
                messageType: payload.type,
              }
            );
            
            if (notificationResult.success) {
              console.log(`✅ Push notification published for message ${payload.id}`);
            } else {
              console.warn(`⚠️ Failed to publish push notification: ${notificationResult.error}`);
              // Don't fail the whole operation if notification fails
            }
          } else {
            console.warn('⚠️ Could not determine recipient for push notification');
          }
        } catch (notificationError) {
          console.error('❌ Error publishing push notification:', {
            error: notificationError.message,
            messageId: payload.id,
          });
          // Don't fail the whole operation if notification fails
        }
        
        console.log(`✅ Message ${payload.id} processed successfully`);
      }
    }
    
    // Return events array to allow AppSync to forward them to subscribers
    return { events: originalEvents };
    
  } catch (error) {
    console.error('❌ Error processing events:', error);
    // Even on error, return the events so AppSync doesn't 502
    return { events: originalEvents };
  }
};
