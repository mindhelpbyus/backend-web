/**
 * Shared Validation Module
 * Provides validation functions for common data types
 */

const { config } = require('./config');

/**
 * Validate notification request
 */
function validateNotificationRequest(request) {
  if (!request) {
    return { valid: false, error: 'Request is required' };
  }
  
  if (!request.type || !config.notifications.types.includes(request.type)) {
    return { 
      valid: false, 
      error: `type must be one of: ${config.notifications.types.join(', ')}` 
    };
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
 * Validate device token input
 */
function validateTokenInput(input) {
  if (!input) {
    return { valid: false, error: 'Input is required' };
  }
  
  if (!input.deviceToken || typeof input.deviceToken !== 'string') {
    return { valid: false, error: 'deviceToken is required and must be a string' };
  }
  
  if (!input.platform || !['IOS', 'ANDROID', 'ios', 'android'].includes(input.platform)) {
    return { valid: false, error: 'platform must be either IOS or ANDROID' };
  }
  
  if (input.deviceToken.length < config.tokens.minLength || 
      input.deviceToken.length > config.tokens.maxLength) {
    return { valid: false, error: 'deviceToken length is invalid' };
  }
  
  return { valid: true };
}

/**
 * Validate platform
 */
function validatePlatform(platform) {
  const validPlatforms = ['IOS', 'ANDROID', 'ios', 'android'];
  return validPlatforms.includes(platform);
}

/**
 * Validate user ID
 */
function validateUserId(userId) {
  return userId && typeof userId === 'string' && userId.length > 0;
}

/**
 * Validate message content
 */
function validateMessageContent(content) {
  if (!content || typeof content !== 'string') {
    return { valid: false, error: 'Content is required and must be a string' };
  }
  
  if (content.length === 0) {
    return { valid: false, error: 'Content cannot be empty' };
  }
  
  if (content.length > 10000) {
    return { valid: false, error: 'Content exceeds maximum length' };
  }
  
  return { valid: true };
}

/**
 * Validate video call event
 */
function validateVideoCallEvent(event) {
  if (!event) {
    return { valid: false, error: 'Event is required' };
  }
  
  if (!event.sessionId || typeof event.sessionId !== 'string') {
    return { valid: false, error: 'sessionId is required and must be a string' };
  }
  
  if (!event.type || typeof event.type !== 'string') {
    return { valid: false, error: 'type is required and must be a string' };
  }
  
  const validTypes = ['call_initiated', 'call_cancelled', 'call_ended', 'call_joined'];
  if (!validTypes.includes(event.type)) {
    return { 
      valid: false, 
      error: `type must be one of: ${validTypes.join(', ')}` 
    };
  }
  
  return { valid: true };
}

module.exports = {
  validateNotificationRequest,
  validateTokenInput,
  validatePlatform,
  validateUserId,
  validateMessageContent,
  validateVideoCallEvent,
};
