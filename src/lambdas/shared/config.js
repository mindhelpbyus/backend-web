/**
 * Shared Configuration Module
 * Provides centralized configuration management for all Lambda functions
 */

// Environment variables with defaults
const config = {
  // AWS Region
  region: process.env.AWS_REGION || 'us-east-1',
  
  // Environment (dev, staging, prod)
  environment: process.env.ENVIRONMENT || 'dev',
  
  // DynamoDB Tables
  tables: {
    messages: process.env.MESSAGES_TABLE || 'chat-messages',
    conversations: process.env.CONVERSATIONS_TABLE || 'conversations',
    deviceTokens: process.env.DEVICE_TOKENS_TABLE || 'device-tokens',
    userEndpoints: process.env.USER_ENDPOINTS_TABLE || process.env.DEVICE_TOKENS_TABLE || 'user-endpoints',
    videoSessions: process.env.VIDEO_SESSIONS_TABLE || 'video-sessions',
    notificationDeliveries: process.env.NOTIFICATION_DELIVERIES_TABLE || 'notification-deliveries',
  },
  
  // AWS End User Messaging (Pinpoint)
  endUserMessaging: {
    appId: process.env.END_USER_MESSAGING_APP_ID || process.env.PINPOINT_APP_ID,
  },
  
  // AppSync Event API
  appSync: {
    eventEndpoint: process.env.APPSYNC_EVENT_ENDPOINT,
    apiId: process.env.APPSYNC_API_ID,
  },
  
  // CloudWatch
  cloudWatch: {
    namespace: 'PushNotifications',
    logRetentionDays: parseInt(process.env.LOG_RETENTION_DAYS || '7', 10),
  },
  
  // Retry Configuration
  retry: {
    maxAttempts: parseInt(process.env.MAX_RETRY_ATTEMPTS || '3', 10),
    delays: [1000, 2000, 4000], // Exponential backoff in milliseconds
  },
  
  // Notification Configuration
  notifications: {
    types: ['message', 'video_call', 'appointment', 'system_alert'],
    defaultTtl: 3600, // 1 hour
    videoCallTtl: 60, // 1 minute (time-sensitive)
  },
  
  // Token Configuration
  tokens: {
    ttlDays: 90, // Device token TTL in days
    minLength: 10,
    maxLength: 500,
  },
};

/**
 * Validate required configuration
 * Throws error if critical configuration is missing
 */
function validateConfig() {
  const errors = [];
  
  if (!config.endUserMessaging.appId) {
    errors.push('END_USER_MESSAGING_APP_ID or PINPOINT_APP_ID is required');
  }
  
  if (!config.appSync.eventEndpoint) {
    errors.push('APPSYNC_EVENT_ENDPOINT is required');
  }
  
  if (errors.length > 0) {
    throw new Error(`Configuration validation failed:\n${errors.join('\n')}`);
  }
}

/**
 * Get configuration value by path
 * Example: getConfig('tables.messages')
 */
function getConfig(path) {
  return path.split('.').reduce((obj, key) => obj?.[key], config);
}

module.exports = {
  config,
  validateConfig,
  getConfig,
};
