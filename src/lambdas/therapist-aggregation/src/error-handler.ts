import { ExtendedAPIGatewayProxyResultV2 } from './types';

export interface ApiError {
  statusCode: number;
  error: string;
  message: string;
  details?: any;
}

export class ErrorHandler {
  static createErrorResponse(
    statusCode: number,
    error: string,
    message: string,
    details?: any,
    requestId?: string
  ): ExtendedAPIGatewayProxyResultV2 {
    const errorResponse: ApiError & { timestamp: string; requestId?: string } = {
      statusCode,
      error,
      message,
      details,
      timestamp: new Date().toISOString(),
      requestId
    };

    return {
      statusCode,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type,Authorization',
        'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS'
      },
      body: JSON.stringify(errorResponse)
    };
  }

  static handleValidationError(
    errors: string[],
    requestId?: string
  ): ExtendedAPIGatewayProxyResultV2 {
    return this.createErrorResponse(
      400,
      'VALIDATION_ERROR',
      'Request validation failed',
      { validationErrors: errors },
      requestId
    );
  }

  static handleNotFoundError(
    resource: string,
    id: string,
    requestId?: string
  ): ExtendedAPIGatewayProxyResultV2 {
    return this.createErrorResponse(
      404,
      'NOT_FOUND',
      `${resource} with ID ${id} not found`,
      undefined,
      requestId
    );
  }

  static handleInternalError(
    error: Error,
    requestId?: string
  ): ExtendedAPIGatewayProxyResultV2 {
    console.error('Internal server error:', error);
    
    return this.createErrorResponse(
      500,
      'INTERNAL_SERVER_ERROR',
      'An internal server error occurred',
      process.env.NODE_ENV === 'development' ? {
        stack: error.stack,
        message: error.message
      } : undefined,
      requestId
    );
  }

  static handleDynamoDBError(
    error: any,
    operation: string,
    requestId?: string
  ): ExtendedAPIGatewayProxyResultV2 {
    console.error(`DynamoDB ${operation} error:`, error);

    // Handle specific DynamoDB errors
    if (error.name === 'ResourceNotFoundException') {
      return this.createErrorResponse(
        404,
        'RESOURCE_NOT_FOUND',
        'The requested resource was not found',
        undefined,
        requestId
      );
    }

    if (error.name === 'ConditionalCheckFailedException') {
      return this.createErrorResponse(
        409,
        'CONDITIONAL_CHECK_FAILED',
        'The conditional check failed',
        undefined,
        requestId
      );
    }

    if (error.name === 'ValidationException') {
      return this.createErrorResponse(
        400,
        'VALIDATION_ERROR',
        'Invalid request parameters',
        { dynamoError: error.message },
        requestId
      );
    }

    if (error.name === 'ProvisionedThroughputExceededException') {
      return this.createErrorResponse(
        429,
        'THROTTLED',
        'Request rate exceeded',
        undefined,
        requestId
      );
    }

    // Generic DynamoDB error
    return this.createErrorResponse(
      500,
      'DATABASE_ERROR',
      `Database ${operation} failed`,
      process.env.NODE_ENV === 'development' ? {
        dynamoError: error.message,
        errorName: error.name
      } : undefined,
      requestId
    );
  }

  static handleCacheError(
    error: Error,
    operation: string,
    requestId?: string
  ): ExtendedAPIGatewayProxyResultV2 {
    console.error(`Cache ${operation} error:`, error);
    
    return this.createErrorResponse(
      500,
      'CACHE_ERROR',
      `Cache ${operation} failed`,
      process.env.NODE_ENV === 'development' ? {
        cacheError: error.message
      } : undefined,
      requestId
    );
  }

  static handleAggregationError(
    error: Error,
    doctorId: string,
    requestId?: string
  ): ExtendedAPIGatewayProxyResultV2 {
    console.error(`Aggregation error for doctor ${doctorId}:`, error);
    
    return this.createErrorResponse(
      500,
      'AGGREGATION_ERROR',
      'Failed to aggregate doctor data',
      process.env.NODE_ENV === 'development' ? {
        doctorId,
        aggregationError: error.message
      } : undefined,
      requestId
    );
  }

  static handleTimeoutError(
    operation: string,
    requestId?: string
  ): ExtendedAPIGatewayProxyResultV2 {
    return this.createErrorResponse(
      408,
      'TIMEOUT_ERROR',
      `${operation} operation timed out`,
      undefined,
      requestId
    );
  }

  static handleAuthenticationError(
    message: string = 'Authentication failed',
    requestId?: string
  ): ExtendedAPIGatewayProxyResultV2 {
    return this.createErrorResponse(
      401,
      'AUTHENTICATION_ERROR',
      message,
      undefined,
      requestId
    );
  }

  static handleAuthorizationError(
    message: string = 'Access denied',
    requestId?: string
  ): ExtendedAPIGatewayProxyResultV2 {
    return this.createErrorResponse(
      403,
      'AUTHORIZATION_ERROR',
      message,
      undefined,
      requestId
    );
  }
}