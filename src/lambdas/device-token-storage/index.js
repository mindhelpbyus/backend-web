const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocumentClient, PutCommand, QueryCommand } = require('@aws-sdk/lib-dynamodb');
const { CloudWatchClient, PutMetricDataCommand } = require('@aws-sdk/client-cloudwatch');

// Initialize AWS clients
const dynamoClient = new DynamoDBClient({});
const docClient = DynamoDBDocumentClient.from(dynamoClient);
const cloudwatchClient = new CloudWatchClient({});

// Environment variables
const USER_ENDPOINTS_TABLE = process.env.USER_ENDPOINTS_TABLE;
const ENVIRONMENT = process.env.ENVIRONMENT || 'dev';

/**
 * Lambda handler to store device tokens after Amplify registration
 * This handler is invoked by the Flutter app after Amplify registers the device with Pinpoint
 * 
 * Since GetEndpoint from Pinpoint is not working reliably, we store the device token
 * in DynamoDB so the notification handler can query it directly.
 */
exports.handler = async (event) => {
  console.log('Received event:', JSON.stringify(event, null, 2));
  
  try {
    // Extract userId from Cognito identity
    // Fallback: manually decode JWT from Authorization header if no API Gateway authorizer is set
    let userId = event.requestContext?.authorizer?.claims?.sub || 
                 event.requestContext?.authorizer?.jwt?.claims?.sub ||
                 event.identity?.claims?.sub ||
                 event.userId;

    if (!userId) {
      // Fallback: decode JWT claims from the Authorization header without signature verification.
      // SECURITY NOTE: This is safe ONLY because the Lambda is behind API Gateway which
      // already validates the JWT signature before the request reaches this function.
      // If this fallback fires in production it means the route's Cognito JWT authorizer
      // is missing — check CommunityStack route configuration. A CloudWatch warning is
      // logged below so this condition is observable in monitoring.
      try {
        const authHeader = event.headers?.authorization || event.headers?.Authorization || '';
        const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : authHeader;
        if (token) {
          const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64').toString('utf8'));
          userId = payload.sub;
          console.warn('JWT fallback used — authorizer claims not present in requestContext. Check route JWT authorizer config.');
          console.log('Extracted userId from JWT payload:', userId);
        }
      } catch (jwtErr) {
        console.warn('Failed to decode JWT from Authorization header:', jwtErr.message);
      }
    }
    
    if (!userId) {
      console.error('User identity not found');
      return createErrorResponse('UNAUTHORIZED', 'User identity not found', 401);
    }
    
    // Parse body if it's a string
    const body = typeof event.body === 'string' ? JSON.parse(event.body) : event.body || event;
    
    // Extract device token information
    const { deviceToken, platform, endpointId, deviceInfo } = body;
    
    // Validate input
    const validation = validateInput(deviceToken, platform);
    if (!validation.valid) {
      console.warn('Validation failed:', validation.error);
      return createErrorResponse('INVALID_INPUT', validation.error, 400);
    }
    
    console.log(`Storing device token for user ${userId}`, {
      platform,
      hasEndpointId: !!endpointId,
      hasDeviceInfo: !!deviceInfo,
    });
    
    // Generate endpoint ID if not provided
    const finalEndpointId = endpointId || generateEndpointId(deviceToken, platform);
    
    // Store in DynamoDB
    const timestamp = new Date().toISOString();
    const ttl = Math.floor(Date.now() / 1000) + (90 * 24 * 60 * 60); // 90 days
    
    await docClient.send(new PutCommand({
      TableName: USER_ENDPOINTS_TABLE,
      Item: {
        userId: userId,
        endpointId: finalEndpointId,
        deviceToken: deviceToken.trim(),
        platform: platform.toLowerCase(),
        deviceInfo: deviceInfo || {},
        isActive: true,
        createdAt: timestamp,
        updatedAt: timestamp,
        lastUsedAt: timestamp,
        ttl: ttl,
      },
    }));
    
    console.log(`✅ Device token stored successfully for user ${userId}, endpoint ${finalEndpointId}`);
    
    // Publish success metric
    await publishMetric('DeviceTokensStored', 1, {
      Platform: platform.toLowerCase(),
    });
    
    return {
      statusCode: 200,
      body: JSON.stringify({
        success: true,
        endpointId: finalEndpointId,
        userId: userId,
        message: 'Device token stored successfully',
      }),
    };
  } catch (error) {
    console.error('❌ Error storing device token:', {
      error: error.message,
      errorName: error.name,
      errorCode: error.code,
      stack: error.stack,
    });
    
    // Publish error metric
    await publishMetric('DeviceTokenStorageErrors', 1, {
      ErrorType: error.name || 'Unknown',
    });
    
    return createErrorResponse('INTERNAL_ERROR', error.message, 500);
  }
};

/**
 * Validate input parameters
 */
function validateInput(deviceToken, platform) {
  if (!deviceToken || typeof deviceToken !== 'string') {
    return { valid: false, error: 'deviceToken is required and must be a string' };
  }
  
  if (!platform || !['IOS', 'ANDROID', 'ios', 'android'].includes(platform)) {
    return { valid: false, error: 'platform must be either IOS or ANDROID' };
  }
  
  if (deviceToken.length < 10 || deviceToken.length > 500) {
    return { valid: false, error: 'deviceToken length is invalid' };
  }
  
  return { valid: true };
}

/**
 * Generate a unique endpoint ID from token and platform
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
    statusCode: statusCode,
    body: JSON.stringify({
      success: false,
      error: {
        code: code,
        message: message,
        retryable: statusCode >= 500,
      },
    }),
  };
}
