/**
 * Shared Error Handling Module
 * Provides error classification and response utilities
 */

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
    'BadRequestException',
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
 * Check if error is a Pinpoint invalid token error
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
 * Check if error is a Pinpoint platform configuration error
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
 * Create standardized success response
 */
function createSuccessResponse(data, message = 'Success') {
  return {
    success: true,
    message: message,
    ...data,
  };
}

module.exports = {
  isRetryableError,
  classifyError,
  isDynamoDBThrottlingError,
  isDynamoDBValidationError,
  isPinpointInvalidTokenError,
  isPinpointPlatformError,
  createErrorResponse,
  createSuccessResponse,
};
