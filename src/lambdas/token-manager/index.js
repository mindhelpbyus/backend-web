const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocumentClient, PutCommand, UpdateCommand, QueryCommand, DeleteCommand } = require('@aws-sdk/lib-dynamodb');
const { PinpointClient, UpdateEndpointCommand, DeleteEndpointCommand, GetEndpointCommand } = require('@aws-sdk/client-pinpoint');
const { CloudWatchClient, PutMetricDataCommand } = require('@aws-sdk/client-cloudwatch');

// Initialize AWS clients
const dynamoClient = new DynamoDBClient({});
const docClient = DynamoDBDocumentClient.from(dynamoClient);
const pinpointClient = new PinpointClient({});
const cloudwatchClient = new CloudWatchClient({});

// Environment variables
const DEVICE_TOKENS_TABLE = process.env.DEVICE_TOKENS_TABLE;
const USER_ENDPOINTS_TABLE = process.env.USER_ENDPOINTS_TABLE || DEVICE_TOKENS_TABLE;
const ENVIRONMENT = process.env.ENVIRONMENT || 'dev';
const END_USER_MESSAGING_APP_ID = process.env.END_USER_MESSAGING_APP_ID;
const PINPOINT_APP_ID = process.env.PINPOINT_APP_ID || END_USER_MESSAGING_APP_ID;

/**
 * Main Lambda handler
 * Processes device token registration, update, and deactivation requests
 * Handles both AppSync Event API channel events and direct GraphQL invocations
 */
exports.handler = async (event) => {
  console.log('Received event:', JSON.stringify(event, null, 2));
  
  try {
    // Check if this is an AppSync Event API channel event
    // Event API format: { events: [{ payload: {...} }], requestContext: { identity: {...} } }
    if (event.events && Array.isArray(event.events)) {
      return await handleChannelEvents(event);
    }
    
    // Otherwise, handle as direct GraphQL invocation (legacy support)
    return await handleGraphQLInvocation(event);
  } catch (error) {
    console.error('❌ Unhandled error in Lambda handler:', {
      error: error.message,
      errorName: error.name,
      errorCode: error.code,
      stack: error.stack,
      event: JSON.stringify(event),
    });
    
    // Publish error metric
    await publishMetric('TokenManagerErrors', 1, {
      ErrorType: error.name || 'UnhandledError',
    });
    
    return createErrorResponse('INTERNAL_ERROR', error.message, 500);
  }
};

/**
 * Handle AppSync Event API channel events
 * Processes events from push-notifications/register and push-notifications/unregister channels
 */
async function handleChannelEvents(event) {
  console.log('Processing AppSync Event API channel events');
  
  try {
    // Extract userId from Cognito identity in requestContext
    const userId = event.requestContext?.identity?.sub || 
                   event.requestContext?.identity?.cognitoIdentityId;
    
    if (!userId) {
      console.error('User identity not found in requestContext', {
        requestContext: JSON.stringify(event.requestContext),
      });
      return createErrorResponse('UNAUTHORIZED', 'User identity not found', 401);
    }
    
    const events = event.events || [];
    const results = [];
    
    for (const eventWrapper of events) {
      // Extract the actual event payload
      const tokenEvent = eventWrapper.payload || eventWrapper;
      console.log('Processing token event:', JSON.stringify(tokenEvent));
      
      try {
        let result;
        
        // Route based on event type
        switch (tokenEvent.type) {
          case 'register':
            result = await registerToken(userId, tokenEvent);
            break;
          
          case 'unregister':
            result = await deactivateToken(userId, tokenEvent.deviceId);
            break;
          
          case 'update':
            result = await updateToken(userId, tokenEvent);
            break;
          
          default:
            console.warn('Unknown event type received', {
              userId,
              eventType: tokenEvent.type,
            });
            result = createErrorResponse('INVALID_TYPE', `Unknown event type: ${tokenEvent.type}`, 400);
        }
        
        results.push(result);
      } catch (error) {
        console.error('Error processing token event:', {
          userId,
          eventType: tokenEvent.type,
          error: error.message,
          errorName: error.name,
          errorCode: error.code,
          stack: error.stack,
        });
        
        // Classify error and create appropriate response
        const errorResponse = classifyAndCreateErrorResponse(error, userId, tokenEvent);
        results.push(errorResponse);
      }
    }
    
    return {
      statusCode: 200,
      body: JSON.stringify({
        message: 'Token events processed',
        results: results,
      }),
    };
  } catch (error) {
    console.error('Error in handleChannelEvents:', {
      error: error.message,
      errorName: error.name,
      stack: error.stack,
    });
    
    return createErrorResponse('INTERNAL_ERROR', 'Failed to process channel events', 500);
  }
}

/**
 * Handle direct GraphQL invocation (legacy support)
 */
async function handleGraphQLInvocation(event) {
  console.log('Processing GraphQL invocation');
  
  // Extract operation type and parameters
  const operation = event.operation || event.info?.fieldName;
  const arguments = event.arguments || event;
  
  // Extract userId from Cognito identity context
  const userId = event.identity?.claims?.sub || event.identity?.username;
  
  if (!userId) {
    return createErrorResponse('UNAUTHORIZED', 'User identity not found', 401);
  }
  
  console.log(`Processing operation: ${operation} for user: ${userId}`);
  
  // Route to appropriate handler
  switch (operation) {
    case 'registerDeviceToken':
      return await registerToken(userId, arguments.input);
    
    case 'unregisterDeviceToken':
      return await deactivateToken(userId, arguments.deviceId);
    
    case 'updateDeviceToken':
      return await updateToken(userId, arguments.input);
    
    default:
      return createErrorResponse('INVALID_OPERATION', `Unknown operation: ${operation}`, 400);
  }
}

/**
 * Register a new device token or update existing one
 */
async function registerToken(userId, input) {
  console.log(`Registering token for user ${userId}:`, JSON.stringify(input));
  
  try {
    // Validate input
    const validation = validateTokenInput(input);
    if (!validation.valid) {
      console.warn('Token registration validation failed', {
        userId,
        error: validation.error,
        input: JSON.stringify(input),
      });
      return createErrorResponse('INVALID_INPUT', validation.error, 400);
    }
    
    const { deviceToken, platform, deviceInfo } = input;
    const deviceId = input.deviceId || generateDeviceId(deviceToken, platform);
    
    // Sanitize device token
    const sanitizedToken = sanitizeDeviceToken(deviceToken);
    
    // Register/update endpoint with AWS End User Messaging (Pinpoint)
    let endpointId;
    try {
      endpointId = await registerEndpointWithPinpoint(sanitizedToken, platform, userId, deviceInfo);
    } catch (endpointError) {
      console.error('Failed to register endpoint with AWS End User Messaging', {
        userId,
        deviceId,
        platform,
        error: endpointError.message,
        errorName: endpointError.name,
      });
      
      // Return appropriate error based on error type
      if (endpointError.message.includes('Invalid device token')) {
        return createErrorResponse('INVALID_TOKEN', endpointError.message, 400);
      } else if (endpointError.message.includes('Platform configuration error')) {
        return createErrorResponse('PLATFORM_ERROR', endpointError.message, 500);
      } else if (endpointError.message.includes('not configured')) {
        return createErrorResponse('CONFIG_ERROR', endpointError.message, 500);
      }
      
      return createErrorResponse('ENDPOINT_ERROR', 'Failed to register endpoint', 500);
    }
    
    if (!endpointId) {
      console.error('Endpoint registration returned null', {
        userId,
        deviceId,
        platform,
      });
      return createErrorResponse('ENDPOINT_ERROR', 'Failed to register endpoint', 500);
    }
    
    // Store in DynamoDB
    const timestamp = new Date().toISOString();
    const ttl = Math.floor(Date.now() / 1000) + (90 * 24 * 60 * 60); // 90 days
    
    try {
      await docClient.send(new PutCommand({
        TableName: USER_ENDPOINTS_TABLE,
        Item: {
          userId: userId,
          endpointId: endpointId,
          deviceToken: sanitizedToken,
          platform: platform.toLowerCase(),
          deviceInfo: deviceInfo || {},
          isActive: true,
          createdAt: timestamp,
          updatedAt: timestamp,
          lastUsedAt: timestamp,
          ttl: ttl,
        },
      }));
    } catch (dynamoError) {
      console.error('DynamoDB error during token registration', {
        userId,
        endpointId,
        error: dynamoError.message,
        errorName: dynamoError.name,
        errorCode: dynamoError.code,
      });
      
      // Handle specific DynamoDB errors
      if (isDynamoDBThrottlingError(dynamoError)) {
        await publishMetric('DynamoDBThrottling', 1, {
          Operation: 'PutItem',
          Table: 'UserEndpoints',
        });
        throw new Error('Service temporarily unavailable due to high load');
      }
      
      throw dynamoError;
    }
    
    console.log(`✅ Device token registered successfully for user ${userId}, endpoint ${endpointId}`);
    
    // Publish success metric
    await publishMetric('TokenRegistrations', 1, {
      Platform: platform.toLowerCase(),
    });
    
    return {
      success: true,
      registrationId: endpointId,
      userId: userId,
      message: 'Device registered successfully',
    };
  } catch (error) {
    console.error('❌ Error registering token:', {
      userId,
      error: error.message,
      errorName: error.name,
      errorCode: error.code,
      deviceToken: input?.deviceToken ? '***' : 'missing',
      platform: input?.platform,
    });
    
    // Publish failure metric
    await publishMetric('TokenRegistrationsFailed', 1, {
      Platform: input?.platform?.toLowerCase() || 'unknown',
      ErrorType: error.name || 'Unknown',
    });
    
    throw error;
  }
}

/**
 * Update an existing device token
 */
async function updateToken(userId, input) {
  console.log(`Updating token for user ${userId}:`, JSON.stringify(input));
  
  try {
    const { deviceId, deviceToken, deviceInfo } = input;
    
    if (!deviceId) {
      console.warn('Token update missing deviceId', { userId });
      return createErrorResponse('INVALID_INPUT', 'deviceId is required', 400);
    }
    
    const timestamp = new Date().toISOString();
    const updateExpression = ['SET updatedAt = :now', 'lastUsedAt = :now'];
    const expressionValues = {
      ':now': timestamp,
    };
    
    // Update device token if provided
    if (deviceToken) {
      const sanitizedToken = sanitizeDeviceToken(deviceToken);
      updateExpression.push('deviceToken = :token');
      expressionValues[':token'] = sanitizedToken;
    }
    
    // Update device info if provided
    if (deviceInfo) {
      updateExpression.push('deviceInfo = :info');
      expressionValues[':info'] = deviceInfo;
    }
    
    try {
      await docClient.send(new UpdateCommand({
        TableName: DEVICE_TOKENS_TABLE,
        Key: {
          userId: userId,
          deviceId: deviceId,
        },
        UpdateExpression: updateExpression.join(', '),
        ExpressionAttributeValues: expressionValues,
      }));
    } catch (dynamoError) {
      console.error('DynamoDB error during token update', {
        userId,
        deviceId,
        error: dynamoError.message,
        errorName: dynamoError.name,
        errorCode: dynamoError.code,
      });
      
      // Handle specific DynamoDB errors
      if (isDynamoDBThrottlingError(dynamoError)) {
        await publishMetric('DynamoDBThrottling', 1, {
          Operation: 'UpdateItem',
          Table: 'DeviceTokens',
        });
        throw new Error('Service temporarily unavailable due to high load');
      }
      
      if (isDynamoDBValidationError(dynamoError)) {
        return createErrorResponse('INVALID_INPUT', 'Invalid token data format', 400);
      }
      
      throw dynamoError;
    }
    
    console.log(`✅ Device token updated successfully for user ${userId}, device ${deviceId}`);
    
    return {
      success: true,
      message: 'Device token updated successfully',
    };
  } catch (error) {
    console.error('❌ Error updating token:', {
      userId,
      deviceId: input?.deviceId,
      error: error.message,
      errorName: error.name,
      errorCode: error.code,
    });
    throw error;
  }
}

/**
 * Deactivate a device token (logout/unregister)
 */
async function deactivateToken(userId, endpointId) {
  console.log(`Deactivating token for user ${userId}, endpoint ${endpointId}`);
  
  try {
    if (!endpointId) {
      console.warn('Token deactivation missing endpointId', { userId });
      return createErrorResponse('INVALID_INPUT', 'endpointId is required', 400);
    }
    
    // Query to get the endpoint details
    let queryResult;
    try {
      queryResult = await docClient.send(new QueryCommand({
        TableName: USER_ENDPOINTS_TABLE,
        KeyConditionExpression: 'userId = :userId AND endpointId = :endpointId',
        ExpressionAttributeValues: {
          ':userId': userId,
          ':endpointId': endpointId,
        },
      }));
    } catch (dynamoError) {
      console.error('DynamoDB error during endpoint query', {
        userId,
        endpointId,
        error: dynamoError.message,
        errorName: dynamoError.name,
        errorCode: dynamoError.code,
      });
      
      if (isDynamoDBThrottlingError(dynamoError)) {
        await publishMetric('DynamoDBThrottling', 1, {
          Operation: 'Query',
          Table: 'UserEndpoints',
        });
        throw new Error('Service temporarily unavailable due to high load');
      }
      
      throw dynamoError;
    }
    
    if (!queryResult.Items || queryResult.Items.length === 0) {
      console.warn('Endpoint not found for deactivation', {
        userId,
        endpointId,
      });
      return createErrorResponse('ENDPOINT_NOT_FOUND', 'Endpoint not found', 404);
    }
    
    const endpointRecord = queryResult.Items[0];
    
    // Delete endpoint from AWS End User Messaging (Pinpoint)
    if (PINPOINT_APP_ID) {
      try {
        await pinpointClient.send(new DeleteEndpointCommand({
          ApplicationId: PINPOINT_APP_ID,
          EndpointId: endpointId,
        }));
        console.log(`✅ AWS End User Messaging endpoint deleted: ${endpointId}`);
        
        // Publish metric for endpoint deletion
        await publishMetric('EndpointsDeleted', 1, {
          Platform: endpointRecord.platform || 'unknown',
        });
      } catch (pinpointError) {
        console.warn('Failed to delete AWS End User Messaging endpoint (non-critical)', {
          userId,
          endpointId,
          error: pinpointError.message,
          errorCode: pinpointError.code,
          errorName: pinpointError.name,
        });
        
        // Publish metric for failed deletion
        await publishMetric('EndpointDeletionFailed', 1, {
          Platform: endpointRecord.platform || 'unknown',
          ErrorType: pinpointError.code || pinpointError.name || 'Unknown',
        });
        
        // Continue with deactivation even if AWS End User Messaging deletion fails
        // This is non-critical as the endpoint will be cleaned up eventually
      }
    }
    
    // Mark as inactive instead of deleting (for audit trail)
    try {
      await docClient.send(new UpdateCommand({
        TableName: USER_ENDPOINTS_TABLE,
        Key: {
          userId: userId,
          endpointId: endpointId,
        },
        UpdateExpression: 'SET isActive = :inactive, updatedAt = :now',
        ExpressionAttributeValues: {
          ':inactive': false,
          ':now': new Date().toISOString(),
        },
      }));
    } catch (dynamoError) {
      console.error('DynamoDB error during endpoint deactivation', {
        userId,
        endpointId,
        error: dynamoError.message,
        errorName: dynamoError.name,
        errorCode: dynamoError.code,
      });
      
      if (isDynamoDBThrottlingError(dynamoError)) {
        await publishMetric('DynamoDBThrottling', 1, {
          Operation: 'UpdateItem',
          Table: 'UserEndpoints',
        });
        throw new Error('Service temporarily unavailable due to high load');
      }
      
      throw dynamoError;
    }
    
    console.log(`✅ Endpoint deactivated successfully for user ${userId}, endpoint ${endpointId}`);
    
    return {
      success: true,
      message: 'Device unregistered successfully',
    };
  } catch (error) {
    console.error('❌ Error deactivating token:', {
      userId,
      endpointId,
      error: error.message,
      errorName: error.name,
      errorCode: error.code,
    });
    throw error;
  }
}

/**
 * Register or update endpoint with AWS End User Messaging (Pinpoint)
 * Uses AWS SDK v3 with proper error handling for invalid endpoints
 */
async function registerEndpointWithPinpoint(deviceToken, platform, userId, deviceInfo) {
  try {
    if (!PINPOINT_APP_ID) {
      console.error('AWS End User Messaging Application ID not configured', {
        platform,
        userId,
      });
      throw new Error('AWS End User Messaging Application ID not configured');
    }
    
    // Generate endpoint ID from device token and platform
    const endpointId = generateEndpointId(deviceToken, platform);
    
    // Determine channel type based on platform
    const channelType = platform.toUpperCase() === 'IOS' ? 'APNS' : 'GCM';
    
    // Build endpoint request with proper attributes
    const endpointRequest = {
      Address: deviceToken,
      ChannelType: channelType,
      User: {
        UserId: userId,
      },
      Attributes: {
        platform: [platform.toLowerCase()],
        environment: [ENVIRONMENT],
        ...(deviceInfo?.appVersion && { appVersion: [deviceInfo.appVersion] }),
        ...(deviceInfo?.deviceModel && { deviceModel: [deviceInfo.deviceModel] }),
        ...(deviceInfo?.osVersion && { osVersion: [deviceInfo.osVersion] }),
      },
      Metrics: {
        lastActive: Date.now(),
      },
      OptOut: 'NONE',
    };
    
    // Update endpoint (creates if doesn't exist)
    const command = new UpdateEndpointCommand({
      ApplicationId: PINPOINT_APP_ID,
      EndpointId: endpointId,
      EndpointRequest: endpointRequest,
    });
    
    const response = await pinpointClient.send(command);
    console.log(`✅ AWS End User Messaging endpoint registered: ${endpointId}`, {
      channelType,
      userId,
      platform,
      messageBody: response.MessageBody,
    });
    
    // Publish success metric
    await publishMetric('EndpointsRegistered', 1, {
      Platform: platform.toLowerCase(),
      ChannelType: channelType,
    });
    
    return endpointId;
  } catch (error) {
    console.error('❌ Error registering AWS End User Messaging endpoint:', {
      platform,
      userId,
      error: error.message,
      errorName: error.name,
      errorCode: error.code,
      stack: error.stack,
    });
    
    // Check if this is an invalid token error
    if (isPinpointInvalidTokenError(error)) {
      console.warn('Invalid device token detected', {
        platform,
        userId,
        errorCode: error.code,
        errorMessage: error.message,
      });
      await publishMetric('InvalidTokens', 1, {
        Platform: platform.toLowerCase(),
        ErrorType: 'InvalidToken',
      });
      throw new Error(`Invalid device token for platform ${platform}`);
    }
    
    // Check if this is a platform error (APNs/FCM configuration issue)
    if (isPinpointPlatformError(error)) {
      console.error('AWS End User Messaging platform configuration error', {
        platform,
        userId,
        errorCode: error.code,
        errorMessage: error.message,
      });
      await publishMetric('PinpointPlatformErrors', 1, {
        Platform: platform.toLowerCase(),
        ErrorType: 'PlatformConfiguration',
      });
      throw new Error(`Platform configuration error for ${platform}`);
    }
    
    // For other errors, log and throw
    await publishMetric('EndpointRegistrationFailed', 1, {
      Platform: platform.toLowerCase(),
      ErrorType: error.code || error.name || 'Unknown',
    });
    
    throw error;
  }
}

/**
 * Validate device token input
 */
function validateTokenInput(input) {
  if (!input) {
    return { valid: false, error: 'Input is required' };
  }
  
  if (!input.deviceToken || typeof input.deviceToken !== 'string') {
    return { valid: false, error: 'deviceToken is required and must be a string' };
  }
  
  if (!input.platform || !['IOS', 'ANDROID'].includes(input.platform.toUpperCase())) {
    return { valid: false, error: 'platform must be either IOS or ANDROID' };
  }
  
  if (input.deviceToken.length < 10 || input.deviceToken.length > 500) {
    return { valid: false, error: 'deviceToken length is invalid' };
  }
  
  return { valid: true };
}

/**
 * Sanitize device token (remove whitespace, validate format)
 */
function sanitizeDeviceToken(token) {
  return token.trim().replace(/\s+/g, '');
}

/**
 * Generate a unique device ID from token and platform
 */
function generateDeviceId(deviceToken, platform) {
  const crypto = require('crypto');
  const hash = crypto.createHash('sha256')
    .update(`${deviceToken}-${platform}`)
    .digest('hex');
  return `${platform.toLowerCase()}-${hash.substring(0, 16)}`;
}

/**
 * Generate a unique endpoint ID for Pinpoint from token and platform
 */
function generateEndpointId(deviceToken, platform) {
  const crypto = require('crypto');
  const hash = crypto.createHash('sha256')
    .update(`${deviceToken}-${platform}`)
    .digest('hex');
  return `${platform.toLowerCase()}-${hash.substring(0, 32)}`;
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
 * Create standardized error response
 */
function createErrorResponse(code, message, statusCode = 500) {
  return {
    success: false,
    error: {
      code: code,
      message: message,
      retryable: statusCode >= 500,
    },
    statusCode: statusCode,
  };
}

/**
 * Classify error and create appropriate error response
 */
function classifyAndCreateErrorResponse(error, userId, tokenEvent) {
  const errorMessage = error.message || 'Unknown error';
  const errorCode = error.name || error.code || '';
  
  // DynamoDB throttling errors (retryable)
  if (isDynamoDBThrottlingError(error)) {
    return createErrorResponse(
      'SERVICE_UNAVAILABLE',
      'Service temporarily unavailable due to high load',
      503
    );
  }
  
  // DynamoDB validation errors (non-retryable)
  if (isDynamoDBValidationError(error)) {
    return createErrorResponse(
      'INVALID_INPUT',
      'Invalid data format',
      400
    );
  }
  
  // Pinpoint invalid token errors (non-retryable)
  if (isPinpointInvalidTokenError(error)) {
    return createErrorResponse(
      'INVALID_TOKEN',
      'Invalid device token format',
      400
    );
  }
  
  // Pinpoint platform errors (non-retryable)
  if (isPinpointPlatformError(error)) {
    return createErrorResponse(
      'PLATFORM_ERROR',
      'Push notification platform configuration error',
      500
    );
  }
  
  // Default to internal error (retryable)
  return createErrorResponse(
    'INTERNAL_ERROR',
    errorMessage,
    500
  );
}

/**
 * Check if error is a DynamoDB throttling error
 */
function isDynamoDBThrottlingError(error) {
  const errorCode = error.name || error.code || '';
  return errorCode.includes('ProvisionedThroughputExceededException') ||
         errorCode.includes('ThrottlingException') ||
         errorCode.includes('RequestLimitExceeded');
}

/**
 * Check if error is a DynamoDB validation error
 */
function isDynamoDBValidationError(error) {
  const errorCode = error.name || error.code || '';
  const errorMessage = error.message || '';
  return errorCode.includes('ValidationException') ||
         errorMessage.includes('validation') ||
         errorMessage.includes('invalid');
}

/**
 * Check if error is an AWS End User Messaging invalid token error
 */
function isPinpointInvalidTokenError(error) {
  const errorCode = error.name || error.code || '';
  const errorMessage = error.message || '';
  return errorCode.includes('BadRequestException') ||
         errorCode.includes('InvalidParameter') ||
         errorCode.includes('ValidationException') ||
         errorMessage.toLowerCase().includes('invalid token') ||
         errorMessage.toLowerCase().includes('invalid address') ||
         errorMessage.toLowerCase().includes('malformed') ||
         errorMessage.toLowerCase().includes('invalid endpoint');
}

/**
 * Check if error is an AWS End User Messaging platform configuration error
 */
function isPinpointPlatformError(error) {
  const errorCode = error.name || error.code || '';
  const errorMessage = error.message || '';
  return errorCode.includes('NotFoundException') ||
         errorCode.includes('ForbiddenException') ||
         errorCode.includes('UnauthorizedException') ||
         errorMessage.toLowerCase().includes('certificate') ||
         errorMessage.toLowerCase().includes('credentials') ||
         errorMessage.toLowerCase().includes('authentication') ||
         errorMessage.toLowerCase().includes('channel not configured') ||
         errorMessage.toLowerCase().includes('application not found') ||
         errorMessage.toLowerCase().includes('push channel');
}
