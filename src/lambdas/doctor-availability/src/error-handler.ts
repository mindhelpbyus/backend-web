export interface ApiErrorResponse {
  error: string;
  message: string;
  details?: any;
  timestamp: string;
  requestId: string;
}

export class ErrorHandler {
  static handleValidationError(errors: string[], requestId: string): ApiErrorResponse {
    return {
      error: 'VALIDATION_ERROR',
      message: 'Request validation failed',
      details: { validationErrors: errors },
      timestamp: new Date().toISOString(),
      requestId
    };
  }
  
  static handleNotFoundError(resourceType: string, resourceId: string, requestId: string): ApiErrorResponse {
    return {
      error: 'NOT_FOUND',
      message: `${resourceType} with ID ${resourceId} not found`,
      timestamp: new Date().toISOString(),
      requestId
    };
  }
  
  static handleDuplicateError(resourceType: string, field: string, requestId: string): ApiErrorResponse {
    return {
      error: 'DUPLICATE_RESOURCE',
      message: `${resourceType} with this ${field} already exists`,
      timestamp: new Date().toISOString(),
      requestId
    };
  }
  
  static handleReferentialIntegrityError(resourceId: string, relatedTables: string[], requestId: string): ApiErrorResponse {
    return {
      error: 'REFERENTIAL_INTEGRITY_ERROR',
      message: `Cannot delete resource ${resourceId} due to existing references`,
      details: { relatedTables },
      timestamp: new Date().toISOString(),
      requestId
    };
  }
  
  static handleSlotNotFoundError(slotId: string, requestId: string): ApiErrorResponse {
    return {
      error: 'SLOT_NOT_FOUND',
      message: `Time slot with ID ${slotId} not found`,
      timestamp: new Date().toISOString(),
      requestId
    };
  }
  
  static handleSlotUnavailableError(slotId: string, requestId: string): ApiErrorResponse {
    return {
      error: 'SLOT_UNAVAILABLE',
      message: `Time slot with ID ${slotId} is not available for booking`,
      timestamp: new Date().toISOString(),
      requestId
    };
  }
  
  static handleInternalError(error: any, requestId: string): ApiErrorResponse {
    return {
      error: 'INTERNAL_SERVER_ERROR',
      message: 'An unexpected error occurred',
      details: process.env.NODE_ENV === 'development' ? { 
        errorMessage: error.message,
        stack: error.stack 
      } : undefined,
      timestamp: new Date().toISOString(),
      requestId
    };
  }
}