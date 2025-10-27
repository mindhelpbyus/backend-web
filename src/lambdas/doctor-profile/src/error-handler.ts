interface ApiErrorResponse {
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
  
  static handleNotFoundError(resource: string, id: string, requestId: string): ApiErrorResponse {
    return {
      error: 'NOT_FOUND',
      message: `${resource} with ID ${id} not found`,
      timestamp: new Date().toISOString(),
      requestId
    };
  }
  
  static handleDuplicateError(resource: string, field: string, requestId: string): ApiErrorResponse {
    return {
      error: 'DUPLICATE_ERROR',
      message: `${resource} with this ${field} already exists`,
      timestamp: new Date().toISOString(),
      requestId
    };
  }
  
  static handleReferentialIntegrityError(doctorId: string, relatedTables: string[], requestId: string): ApiErrorResponse {
    return {
      error: 'REFERENTIAL_INTEGRITY_ERROR',
      message: `Cannot delete doctor ${doctorId} due to existing references in: ${relatedTables.join(', ')}`,
      timestamp: new Date().toISOString(),
      requestId
    };
  }
  
  static handleInternalError(error: any, requestId: string): ApiErrorResponse {
    return {
      error: 'INTERNAL_ERROR',
      message: 'An internal server error occurred',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined,
      timestamp: new Date().toISOString(),
      requestId
    };
  }
  
  static handleReviewNotFoundError(reviewId: string, requestId: string): ApiErrorResponse {
    return {
      error: 'REVIEW_NOT_FOUND',
      message: `Review with ID ${reviewId} not found`,
      timestamp: new Date().toISOString(),
      requestId
    };
  }
}