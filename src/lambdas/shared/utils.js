/**
 * Shared Utility Functions Module
 * Provides common utility functions for all Lambda functions
 */

const crypto = require('crypto');

/**
 * Generate unique notification ID
 */
function generateNotificationId() {
  return `notif-${Date.now()}-${crypto.randomBytes(8).toString('hex')}`;
}

/**
 * Generate unique device ID from token and platform
 */
function generateDeviceId(deviceToken, platform) {
  const hash = crypto.createHash('sha256')
    .update(`${deviceToken}-${platform}`)
    .digest('hex');
  return `${platform.toLowerCase()}-${hash.substring(0, 16)}`;
}

/**
 * Generate unique endpoint ID for Pinpoint from token and platform
 */
function generateEndpointId(deviceToken, platform) {
  const hash = crypto.createHash('sha256')
    .update(`${deviceToken}-${platform}`)
    .digest('hex');
  return `${platform.toLowerCase()}-${hash.substring(0, 32)}`;
}

/**
 * Sanitize device token (remove whitespace, validate format)
 */
function sanitizeDeviceToken(token) {
  return token.trim().replace(/\s+/g, '');
}

/**
 * Sleep utility for retry delays
 */
function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Extract user ID from event context
 * Supports multiple event formats (AppSync, API Gateway, direct invocation)
 */
function extractUserId(event) {
  return event.requestContext?.identity?.sub ||
         event.requestContext?.identity?.cognitoIdentityId ||
         event.requestContext?.authorizer?.claims?.sub ||
         event.identity?.claims?.sub ||
         event.identity?.username ||
         event.userId;
}

/**
 * Parse event body (handles string and object)
 */
function parseEventBody(event) {
  if (typeof event.body === 'string') {
    try {
      return JSON.parse(event.body);
    } catch (error) {
      console.error('Failed to parse event body:', error.message);
      return event.body;
    }
  }
  return event.body || event;
}

/**
 * Calculate TTL timestamp (current time + days)
 */
function calculateTTL(days) {
  return Math.floor(Date.now() / 1000) + (days * 24 * 60 * 60);
}

/**
 * Validate required fields in object
 */
function validateRequiredFields(obj, requiredFields) {
  const missing = [];
  
  for (const field of requiredFields) {
    if (!obj[field]) {
      missing.push(field);
    }
  }
  
  if (missing.length > 0) {
    return {
      valid: false,
      error: `Missing required fields: ${missing.join(', ')}`,
    };
  }
  
  return { valid: true };
}

/**
 * Truncate string to max length with ellipsis
 */
function truncateString(str, maxLength) {
  if (!str || str.length <= maxLength) {
    return str;
  }
  return str.substring(0, maxLength - 3) + '...';
}

/**
 * Format timestamp to ISO string
 */
function formatTimestamp(timestamp) {
  if (timestamp instanceof Date) {
    return timestamp.toISOString();
  }
  if (typeof timestamp === 'number') {
    return new Date(timestamp).toISOString();
  }
  if (typeof timestamp === 'string') {
    return new Date(timestamp).toISOString();
  }
  return new Date().toISOString();
}

module.exports = {
  generateNotificationId,
  generateDeviceId,
  generateEndpointId,
  sanitizeDeviceToken,
  sleep,
  extractUserId,
  parseEventBody,
  calculateTTL,
  validateRequiredFields,
  truncateString,
  formatTimestamp,
};
