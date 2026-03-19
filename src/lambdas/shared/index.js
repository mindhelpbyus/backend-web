/**
 * Shared Lambda Utilities - Main Export
 * Provides centralized access to all shared modules
 */

const { config, validateConfig, getConfig } = require('./config');
const { 
  getDynamoDBClient, 
  getDocumentClient, 
  getPinpointClient, 
  getCloudWatchClient 
} = require('./aws-clients');
const { publishMetric, publishMetrics } = require('./metrics');
const {
  isRetryableError,
  classifyError,
  isDynamoDBThrottlingError,
  isDynamoDBValidationError,
  isPinpointInvalidTokenError,
  isPinpointPlatformError,
  createErrorResponse,
  createSuccessResponse,
} = require('./errors');
const {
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
} = require('./utils');
const {
  validateNotificationRequest,
  validateTokenInput,
  validatePlatform,
  validateUserId,
  validateMessageContent,
  validateVideoCallEvent,
} = require('./validators');

module.exports = {
  // Configuration
  config,
  validateConfig,
  getConfig,
  
  // AWS Clients
  getDynamoDBClient,
  getDocumentClient,
  getPinpointClient,
  getCloudWatchClient,
  
  // Metrics
  publishMetric,
  publishMetrics,
  
  // Error Handling
  isRetryableError,
  classifyError,
  isDynamoDBThrottlingError,
  isDynamoDBValidationError,
  isPinpointInvalidTokenError,
  isPinpointPlatformError,
  createErrorResponse,
  createSuccessResponse,
  
  // Utilities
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
  
  // Validators
  validateNotificationRequest,
  validateTokenInput,
  validatePlatform,
  validateUserId,
  validateMessageContent,
  validateVideoCallEvent,
};
