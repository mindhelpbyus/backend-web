const { PinpointClient, SendMessagesCommand, GetUserEndpointsCommand, UpdateEndpointCommand } = require('@aws-sdk/client-pinpoint');
const { CloudWatchClient, PutMetricDataCommand } = require('@aws-sdk/client-cloudwatch');
const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocumentClient, QueryCommand } = require('@aws-sdk/lib-dynamodb');

// Initialize AWS clients
const pinpointClient = new PinpointClient({});
const cloudwatchClient = new CloudWatchClient({});
const dynamoClient = new DynamoDBClient({});
const docClient = DynamoDBDocumentClient.from(dynamoClient);

// Environment variables
const END_USER_MESSAGING_APP_ID = process.env.END_USER_MESSAGING_APP_ID || process.env.PINPOINT_APP_ID;
const DEVICE_TOKENS_TABLE = process.env.DEVICE_TOKENS_TABLE || 'DeviceTokens';
const ENVIRONMENT = process.env.ENVIRONMENT || 'dev';

// Constants
const MAX_RETRY_ATTEMPTS = 3;
const RETRY_DELAYS = [1000, 2000, 4000]; // Exponential backoff in milliseconds
const NOTIFICATION_TYPES = ['message', 'video_call', 'appointment', 'system_alert'];
const CODE_VERSION = '2025-12-06-23:36'; // Force cold start

/**
 * Main Lambda handler
 * Processes notification events from AppSync Event API channels
 * Handles events from: notifications/message, notifications/video_call, 
 * notifications/appointment, notifications/system
 */
exports.handler = async (event) => {
  console.log('Received event:', JSON.stringify(event, null, 2));
  
  try {
    // AppSync Event API can send events in two formats:
    // Format 1 (batch): { events: [{ payload: {...} }], requestContext: {...} }
    // Format 2 (direct): { type, userId, title, body, data, priority, ttl }
    
    let eventsToProcess = [];
    
    if (event.events && Array.isArray(event.events)) {
      // Format 1: Batch of events
      eventsToProcess = event.events;
    } else if (event.type && event.userId) {
      // Format 2: Direct event (wrap it)
      eventsToProcess = [{ payload: event }];
    } else {
      console.warn('No events to process - invalid format');
      return createSuccessResponse('No events to process');
    }
    
    if (eventsToProcess.length === 0) {
      console.warn('No events to process - empty array');
      return createSuccessResponse('No events to process');
    }
    
    const results = [];
    
    for (const eventWrapper of eventsToProcess) {
      // Extract the actual event payload
      const notificationEvent = eventWrapper.payload || eventWrapper;
      console.log('Processing notification event:', JSON.stringify(notificationEvent));
      
      // Validate that this is a notification event
      if (!notificationEvent.type || !NOTIFICATION_TYPES.includes(notificationEvent.type)) {
        console.warn('Invalid notification type received', {
          type: notificationEvent.type,
          validTypes: NOTIFICATION_TYPES,
        });
        results.push({
          success: false,
          error: `Invalid notification type: ${notificationEvent.type}`,
        });
        continue;
      }
      
      try {
        const result = await handleNotification(notificationEvent);
        results.push(result);
      } catch (error) {
        console.error('Error processing notification:', {
          notificationType: notificationEvent.type,
          userId: notificationEvent.userId,
          error: error.message,
          errorName: error.name,
          errorCode: error.code,
          stack: error.stack,
        });
        
        // Publish error metric
        await publishMetric('NotificationHandlerErrors', 1, {
          NotificationType: notificationEvent.type || 'unknown',
          ErrorType: error.name || 'Unknown',
        });
        
        results.push({
          success: false,
          error: error.message,
          retryable: isRetryableError(error),
        });
      }
    }
    
    // For AppSync Event API handlers, return events array (empty to not forward)
    // or error object
    return {
      events: [], // Don't forward events to subscribers
    };
  } catch (error) {
    console.error('❌ Unhandled error in Lambda handler:', {
      error: error.message,
      errorName: error.name,
      errorCode: error.code,
      stack: error.stack,
    });
    
    // Publish error metric
    await publishMetric('NotificationHandlerErrors', 1, {
      ErrorType: 'UnhandledError',
    });
    
    // For AppSync Event API handlers, return error object
    return {
      error: {
        message: error.message,
        type: 'UnhandledError',
      },
    };
  }
};

/**
 * Handle a single notification request
 */
async function handleNotification(notificationEvent) {
  const { type, userId, title, body, data, priority, ttl, deviceTokens: providedTokens } = notificationEvent;
  const notificationId = generateNotificationId();
  
  try {
    // Validate notification request
    const validation = validateNotificationRequest(notificationEvent);
    if (!validation.valid) {
      console.error('Validation failed:', {
        notificationId,
        userId,
        type,
        error: validation.error,
      });
      await publishMetric('NotificationsFailed', 1, { 
        ErrorType: 'ValidationError',
        NotificationType: type || 'unknown',
      });
      throw new Error(`Validation failed: ${validation.error}`);
    }
    
    console.log(`Processing ${type} notification for user ${userId}`, {
      notificationId,
      priority: priority || 'normal',
      hasProvidedTokens: !!providedTokens,
    });
    
    // Get device tokens: use provided tokens or query Pinpoint
    let deviceTokens;
    try {
      if (providedTokens && Array.isArray(providedTokens) && providedTokens.length > 0) {
        console.log(`Using ${providedTokens.length} device token(s) provided in event`);
        deviceTokens = providedTokens.map((token, index) => ({
          endpointId: `direct-${userId}-${index}`,
          platform: token.platform || 'android',
          deviceToken: token.deviceToken || token.token,
          userId: userId,
          isActive: true,
        }));
      } else {
        console.log(`No device tokens provided, querying Pinpoint for user ${userId}`);
        deviceTokens = await getUserDeviceTokens(userId);
      }
    } catch (error) {
      console.error('Failed to retrieve endpoints from Pinpoint', {
        notificationId,
        userId,
        error: error.message,
        errorCode: error.code,
      });
      
      throw error;
    }
    
    if (deviceTokens.length === 0) {
      console.warn('No registered devices found for user', {
        notificationId,
        userId,
        type,
      });
      await publishMetric('NotificationsFailed', 1, { 
        ErrorType: 'NoDevices',
        NotificationType: type,
      });
      
      // Record the attempt even though no devices found
      await recordNotificationAttempt(notificationId, {
        userId,
        notificationType: type,
        title,
        body,
        data,
        recipients: [],
        status: 'no_devices',
      });
      
      return {
        success: false,
        notificationId,
        message: 'No registered devices found for user',
      };
    }
    
    console.log(`Found ${deviceTokens.length} device(s) for user ${userId}`);
    
    // Process each endpoint
    const recipients = [];
    
    for (const endpoint of deviceTokens) {
      try {
        const result = await sendNotificationToDevice(
          endpoint,
          type,
          title,
          body,
          data,
          priority,
          ttl
        );
        
        recipients.push({
          endpointId: endpoint.endpointId,
          platform: endpoint.platform,
          status: result.success ? 'sent' : 'failed',
          messageId: result.messageId,
          errorMessage: result.error,
          errorType: result.errorType,
        });
        
        if (result.success) {
          await publishMetric('NotificationsSent', 1, {
            Platform: endpoint.platform,
            NotificationType: type,
          });
        } else {
          await publishMetric('NotificationsFailed', 1, {
            Platform: endpoint.platform,
            NotificationType: type,
            ErrorType: result.errorType || 'Unknown',
          });
          
          // Handle invalid token errors - mark endpoint as inactive
          if (result.errorType === 'InvalidToken' || result.errorType === 'EndpointDisabled') {
            console.warn('Invalid endpoint detected, marking as inactive', {
              notificationId,
              userId,
              endpointId: endpoint.endpointId,
              platform: endpoint.platform,
              errorType: result.errorType,
            });
            await markTokenAsInactive(userId, endpoint.endpointId);
            await publishMetric('InvalidTokens', 1, { Platform: endpoint.platform });
          }
        }
      } catch (error) {
        console.error('Error sending to endpoint', {
          notificationId,
          userId,
          endpointId: endpoint.endpointId,
          platform: endpoint.platform,
          error: error.message,
          errorCode: error.code,
        });
        
        recipients.push({
          endpointId: endpoint.endpointId,
          platform: endpoint.platform,
          status: 'failed',
          errorMessage: error.message,
          errorType: classifyError(error),
        });
      }
    }
    
    // Record notification attempt
    await recordNotificationAttempt(notificationId, {
      userId,
      notificationType: type,
      title,
      body,
      data,
      recipients,
    });
    
    const successCount = recipients.filter(r => r.status === 'sent').length;
    console.log(`✅ Notification ${notificationId} processed: ${successCount}/${recipients.length} sent`);
    
    return {
      success: successCount > 0,
      notificationId,
      sentCount: successCount,
      totalDevices: recipients.length,
    };
  } catch (error) {
    console.error('Error in handleNotification', {
      notificationId,
      userId,
      type,
      error: error.message,
      errorName: error.name,
      stack: error.stack,
    });
    
    // Record failed notification attempt
    await recordNotificationAttempt(notificationId, {
      userId,
      notificationType: type,
      title,
      body,
      data,
      recipients: [],
      status: 'error',
      errorMessage: error.message,
    });
    
    throw error;
  }
}

/**
 * Validate notification request
 */
function validateNotificationRequest(request) {
  if (!request) {
    return { valid: false, error: 'Request is required' };
  }
  
  if (!request.type || !NOTIFICATION_TYPES.includes(request.type)) {
    return { valid: false, error: `type must be one of: ${NOTIFICATION_TYPES.join(', ')}` };
  }
  
  if (!request.userId || typeof request.userId !== 'string') {
    return { valid: false, error: 'userId is required and must be a string' };
  }
  
  if (!request.title || typeof request.title !== 'string') {
    return { valid: false, error: 'title is required and must be a string' };
  }
  
  if (!request.body || typeof request.body !== 'string') {
    return { valid: false, error: 'body is required and must be a string' };
  }
  
  return { valid: true };
}

/**
 * Retrieve user's device tokens from DynamoDB
 * Device tokens are stored in DynamoDB by the device-token-storage Lambda
 */
async function getUserDeviceTokens(userId) {
  try {
    console.log(`Querying DynamoDB for user ${userId} device tokens`);
    
    const command = new QueryCommand({
      TableName: DEVICE_TOKENS_TABLE,
      KeyConditionExpression: 'userId = :userId',
      FilterExpression: 'isActive = :active',
      ExpressionAttributeValues: {
        ':userId': userId,
        ':active': true,
      },
    });
    
    const response = await docClient.send(command);
    let tokens = response.Items || [];
    
    console.log(`Retrieved ${tokens.length} active device token(s) for user ${userId} from DynamoDB`);
    
    // Sort by lastUpdated (most recent first) to prioritize latest tokens
    tokens.sort((a, b) => {
      const dateA = a.lastUpdated ? new Date(a.lastUpdated).getTime() : 0;
      const dateB = b.lastUpdated ? new Date(b.lastUpdated).getTime() : 0;
      return dateB - dateA; // Descending order (newest first)
    });
    
    if (tokens.length > 0) {
      console.log(`Using most recent token: ${tokens[0].deviceToken.substring(0, 20)}... (updated: ${tokens[0].lastUpdated || 'unknown'})`);
    }
    
    return tokens.map(token => ({
      endpointId: `token-${userId}-${token.platform}`,
      platform: token.platform.toUpperCase(),
      deviceToken: token.deviceToken,
      userId: token.userId,
      isActive: token.isActive,
      lastUpdated: token.lastUpdated,
    }));
  } catch (error) {
    console.error('Error retrieving device tokens from DynamoDB:', {
      userId,
      error: error.message,
      errorName: error.name,
      errorCode: error.code,
    });
    
    // If query fails, return empty array to avoid blocking notifications
    if (error.name === 'ResourceNotFoundException') {
      console.log(`Table not found or user ${userId} has no device tokens`);
      return [];
    }
    
    throw error;
  }
}

/**
 * Send notification to a specific device via AWS End User Messaging
 */
async function sendNotificationToDevice(device, type, title, body, data, priority, ttl) {
  const platform = device.platform.toLowerCase();
  const deviceToken = device.deviceToken;
  const endpointId = device.endpointId;
  
  if (!deviceToken) {
    console.error('Device token missing for device', {
      userId: device.userId,
      platform,
      endpointId,
    });
    return {
      success: false,
      error: 'Device token missing',
      errorType: 'MissingToken',
    };
  }
  
  // Send via AWS End User Messaging with retry logic
  // Use deviceToken as the address for direct token delivery
  return await sendViaEndUserMessagingWithRetry(
    deviceToken,
    platform,
    type,
    title,
    body,
    data,
    priority,
    ttl
  );
}

/**
 * Build iOS (APNs) message configuration for AWS End User Messaging
 */
function buildAPNSMessage(type, title, body, data, priority, ttl) {
  const isHighPriority = priority === 'high' || type === 'video_call';
  
  const apnsPayload = {
    aps: {
      alert: {
        title: title,
        body: body,
      },
      sound: 'default',
      badge: 1,
      'content-available': 1,
      'mutable-content': 1,
    },
    notificationType: type,
    ...(data || {}),
  };
  
  // Add category for video calls to show answer/decline actions
  if (type === 'video_call') {
    apnsPayload.aps.category = 'VIDEO_CALL';
    apnsPayload.aps['thread-id'] = data?.callId || 'video-call';
  }
  
  // Add thread-id for messages to group notifications
  if (type === 'message' && data?.conversationId) {
    apnsPayload.aps['thread-id'] = data.conversationId;
  }
  
  return {
    Body: JSON.stringify(apnsPayload),
    Title: title,
    Priority: isHighPriority ? '10' : '5',
    TimeToLive: ttl || 3600,
    RawContent: JSON.stringify(apnsPayload),
  };
}

/**
 * Build Android (FCM/GCM) message configuration for AWS End User Messaging
 * 
 * IMPORTANT: We send data-only messages (no notification payload) so that
 * MyFirebaseMessagingService.onMessageReceived() is ALWAYS called, even when
 * the app is in the background. This gives us full control over notification
 * display and tap handling.
 */
function buildGCMMessage(type, title, body, data, priority, ttl) {
  const isHighPriority = priority === 'high' || type === 'video_call';
  
  // Data-only payload - no "notification" field
  // This ensures onMessageReceived() is called in all app states
  const gcmPayload = {
    data: {
      // Include title and body in data so MyFirebaseMessagingService can display them
      title: title,
      body: body,
      notificationType: type,
      ...(data || {}),
    },
    priority: isHighPriority ? 'high' : 'normal',
  };
  
  return {
    Body: JSON.stringify(gcmPayload),
    Title: title,
    Priority: isHighPriority ? 'high' : 'normal',
    TimeToLive: ttl || 3600,
    RawContent: JSON.stringify(gcmPayload),
  };
}

/**
 * Send notification via AWS End User Messaging with retry logic
 * Implements exponential backoff: 1s, 2s, 4s
 * Max 3 attempts for retryable errors
 * No retry for invalid tokens (4xx errors)
 */
async function sendViaEndUserMessagingWithRetry(deviceToken, platform, type, title, body, data, priority, ttl) {
  let lastError = null;
  
  for (let attempt = 0; attempt < MAX_RETRY_ATTEMPTS; attempt++) {
    try {
      if (attempt > 0) {
        // Wait before retry with exponential backoff
        const delay = RETRY_DELAYS[attempt - 1];
        console.log(`Retry attempt ${attempt} for device token ${deviceToken.substring(0, 20)}... after ${delay}ms delay`);
        await sleep(delay);
      }
      
      const result = await sendViaEndUserMessaging(deviceToken, platform, type, title, body, data, priority, ttl);
      
      // Success - log if this was a retry
      if (attempt > 0) {
        console.log(`✅ Retry successful on attempt ${attempt + 1}`, {
          deviceToken: deviceToken.substring(0, 20) + '...',
          platform,
          notificationType: type,
        });
      }
      
      return result;
    } catch (error) {
      lastError = error;
      
      console.warn(`Attempt ${attempt + 1} failed`, {
        deviceToken: deviceToken.substring(0, 20) + '...',
        platform,
        notificationType: type,
        error: error.message,
        errorCode: error.code,
        retryable: isRetryableError(error),
      });
      
      // Don't retry for non-retryable errors
      if (!isRetryableError(error)) {
        console.log('Non-retryable error detected, stopping retry attempts', {
          deviceToken: deviceToken.substring(0, 20) + '...',
          errorType: classifyError(error),
        });
        break;
      }
      
      // Log if we're going to retry
      if (attempt < MAX_RETRY_ATTEMPTS - 1) {
        console.log(`Will retry (${attempt + 1}/${MAX_RETRY_ATTEMPTS})`);
      } else {
        console.error('Max retry attempts reached', {
          deviceToken: deviceToken.substring(0, 20) + '...',
          platform,
          attempts: MAX_RETRY_ATTEMPTS,
        });
      }
    }
  }
  
  // All retries failed or non-retryable error
  const errorType = classifyError(lastError);
  console.error('AWS End User Messaging send failed after all retries', {
    deviceToken: deviceToken.substring(0, 20) + '...',
    platform,
    notificationType: type,
    attempts: MAX_RETRY_ATTEMPTS,
    finalError: lastError?.message,
    errorType,
  });
  
  return {
    success: false,
    error: lastError?.message || 'Unknown error',
    errorType: errorType,
  };
}

/**
 * Send notification via AWS End User Messaging (Pinpoint SendMessages API)
 */
async function sendViaEndUserMessaging(deviceToken, platform, type, title, body, data, priority, ttl) {
  try {
    if (!END_USER_MESSAGING_APP_ID) {
      throw new Error('AWS End User Messaging Application ID not configured');
    }
    
    // Determine channel type
    const channelType = platform.toLowerCase() === 'ios' ? 'APNS' : 'GCM';
    
    // Build message configuration based on platform
    let messageConfiguration;
    if (platform.toLowerCase() === 'ios') {
      messageConfiguration = {
        APNSMessage: buildAPNSMessage(type, title, body, data, priority, ttl),
      };
    } else {
      messageConfiguration = {
        GCMMessage: buildGCMMessage(type, title, body, data, priority, ttl),
      };
    }
    
    // Build SendMessages request
    // Use deviceToken as the address for direct token delivery
    // The deviceToken is the actual FCM/APNs token
    const messageRequest = {
      Addresses: {
        [deviceToken]: {
          ChannelType: channelType,
        },
      },
      MessageConfiguration: messageConfiguration,
    };
    
    const command = new SendMessagesCommand({
      ApplicationId: END_USER_MESSAGING_APP_ID,
      MessageRequest: messageRequest,
    });
    
    const response = await pinpointClient.send(command);
    
    // Check response for delivery status
    const tokenResult = response.MessageResponse?.Result?.[deviceToken];
    
    if (tokenResult?.DeliveryStatus === 'SUCCESSFUL') {
      console.log('✅ AWS End User Messaging send successful', {
        deviceToken: deviceToken.substring(0, 20) + '...',
        platform,
        notificationType: type,
        messageId: tokenResult.MessageId,
        statusCode: tokenResult.StatusCode,
      });
      
      // Publish delivery metric
      await publishMetric('NotificationsDelivered', 1, {
        Platform: platform,
        NotificationType: type,
      });
      
      return {
        success: true,
        messageId: tokenResult.MessageId,
      };
    } else {
      // Delivery failed
      const statusMessage = tokenResult?.StatusMessage || 'Unknown error';
      console.error('AWS End User Messaging delivery failed', {
        deviceToken: deviceToken.substring(0, 20) + '...',
        platform,
        notificationType: type,
        deliveryStatus: tokenResult?.DeliveryStatus,
        statusCode: tokenResult?.StatusCode,
        statusMessage,
      });
      
      throw new Error(`Delivery failed: ${statusMessage}`);
    }
  } catch (error) {
    console.error('AWS End User Messaging send error:', {
      deviceToken: deviceToken.substring(0, 20) + '...',
      platform,
      notificationType: type,
      error: error.message,
      errorName: error.name,
      errorCode: error.code,
    });
    throw error;
  }
}

/**
 * Log notification attempt (no DynamoDB storage)
 */
async function recordNotificationAttempt(notificationId, details) {
  console.log('Notification attempt:', {
    notificationId,
    userId: details.userId,
    type: details.notificationType,
    recipientCount: details.recipients?.length || 0,
    status: details.status || 'processed',
  });
}

/**
 * Mark endpoint as inactive in Pinpoint
 * Updates the endpoint status to INACTIVE so it won't receive future notifications
 */
async function markTokenAsInactive(userId, endpointId) {
  try {
    const { UpdateEndpointCommand } = require('@aws-sdk/client-pinpoint');
    
    // Update endpoint status to INACTIVE in Pinpoint
    await pinpointClient.send(new UpdateEndpointCommand({
      ApplicationId: END_USER_MESSAGING_APP_ID,
      EndpointId: endpointId,
      EndpointRequest: {
        EndpointStatus: 'INACTIVE',
        OptOut: 'ALL', // Opt out of all notifications
        User: {
          UserId: userId,
        },
      },
    }));
    
    console.log('✅ Endpoint marked as inactive in Pinpoint', {
      userId,
      endpointId,
    });
    
    // Publish metric
    await publishMetric('EndpointsInactive', 1, {
      Platform: 'unknown', // Platform not available in this context
    });
  } catch (error) {
    console.error('Error marking endpoint as inactive in Pinpoint (non-critical)', {
      userId,
      endpointId,
      error: error.message,
      errorCode: error.code,
    });
    // Don't throw - this is non-critical
    // The notification system will continue to work even if we can't mark the endpoint as inactive
  }
}

/**
 * Publish CloudWatch metric
 */
async function publishMetric(metricName, value, dimensions = {}) {
  try {
    const metricData = {
      MetricName: metricName,
      Value: value,
      Unit: 'Count',
      Timestamp: new Date(),
      Dimensions: [
        {
          Name: 'Environment',
          Value: ENVIRONMENT,
        },
        ...Object.entries(dimensions).map(([name, value]) => ({
          Name: name,
          Value: String(value),
        })),
      ],
    };
    
    await cloudwatchClient.send(new PutMetricDataCommand({
      Namespace: 'PushNotifications',
      MetricData: [metricData],
    }));
  } catch (error) {
    console.error('Error publishing metric:', error);
    // Don't throw - metrics are non-critical
  }
}

/**
 * Determine if error is retryable
 * Returns false for 4xx client errors (invalid token, malformed request)
 * Returns true for 5xx server errors (throttling, service unavailable)
 */
function isRetryableError(error) {
  if (!error) return false;
  
  const errorCode = error.name || error.code || '';
  const errorMessage = error.message || '';
  
  // Non-retryable errors (4xx) - client errors that won't succeed on retry
  const nonRetryablePatterns = [
    'InvalidParameter',
    'EndpointDisabled',
    'NotFound',
    'InvalidToken',
    'Malformed',
    'ValidationException',
  ];
  
  for (const pattern of nonRetryablePatterns) {
    if (errorCode.includes(pattern) || errorMessage.includes(pattern)) {
      return false;
    }
  }
  
  // Retryable errors (5xx) - server errors that may succeed on retry
  const retryablePatterns = [
    'ServiceUnavailable',
    'InternalError',
    'Throttling',
    'ProvisionedThroughputExceeded',
    'RequestLimitExceeded',
    'Timeout',
    'NetworkingError',
    'TooManyRequests',
  ];
  
  for (const pattern of retryablePatterns) {
    if (errorCode.includes(pattern) || errorMessage.includes(pattern)) {
      return true;
    }
  }
  
  // Default to retryable for unknown errors (safer to retry)
  return true;
}

/**
 * Classify error type for metrics and logging
 */
function classifyError(error) {
  if (!error) return 'Unknown';
  
  const errorMessage = error.message || '';
  const errorCode = error.name || error.code || '';
  
  // Invalid token errors
  if (errorCode.includes('InvalidParameter') || errorMessage.includes('Invalid token')) {
    return 'InvalidToken';
  }
  
  // Endpoint disabled errors
  if (errorCode.includes('EndpointDisabled') || errorMessage.includes('disabled')) {
    return 'EndpointDisabled';
  }
  
  // Throttling errors
  if (errorCode.includes('Throttling') || 
      errorCode.includes('ProvisionedThroughputExceeded') ||
      errorCode.includes('RequestLimitExceeded') ||
      errorCode.includes('TooManyRequests')) {
    return 'Throttling';
  }
  
  // Service errors
  if (errorCode.includes('ServiceUnavailable') || 
      errorCode.includes('InternalError') ||
      errorCode.includes('InternalFailure')) {
    return 'ServiceError';
  }
  
  // Timeout errors
  if (errorCode.includes('Timeout') || errorMessage.includes('timeout')) {
    return 'Timeout';
  }
  
  // Network errors
  if (errorCode.includes('NetworkingError') || errorMessage.includes('network')) {
    return 'NetworkError';
  }
  
  // Validation errors
  if (errorCode.includes('ValidationException') || errorMessage.includes('validation')) {
    return 'ValidationError';
  }
  
  return 'Unknown';
}



/**
 * Generate unique notification ID
 */
function generateNotificationId() {
  const crypto = require('crypto');
  return `notif-${Date.now()}-${crypto.randomBytes(8).toString('hex')}`;
}

/**
 * Sleep utility for retry delays
 */
function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Create success response
 */
function createSuccessResponse(message) {
  return {
    statusCode: 200,
    body: JSON.stringify({ message }),
  };
}
