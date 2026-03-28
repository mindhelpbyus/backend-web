export interface ApiErrorResponse {
  error: string;
  message: string;
  details?: any;
  timestamp: string;
  requestId?: string;
}

export class ErrorHandler {
  static handleValidationError(errors: string[], requestId?: string): ApiErrorResponse {
    return {
      error: 'VALIDATION_ERROR',
      message: 'Request validation failed',
      details: { validationErrors: errors },
      timestamp: new Date().toISOString(),
      requestId
    };
  }
  
  static handleNotFoundError(resource: string, id: string, requestId?: string): ApiErrorResponse {
    return {
      error: 'NOT_FOUND',
      message: `${resource} with ID ${id} not found`,
      timestamp: new Date().toISOString(),
      requestId
    };
  }
  
  static handleDuplicateError(resource: string, field: string, requestId?: string): ApiErrorResponse {
    return {
      error: 'DUPLICATE_ERROR',
      message: `${resource} with this ${field} already exists`,
      timestamp: new Date().toISOString(),
      requestId
    };
  }
  
  static handleReferentialIntegrityError(doctorId: string, relatedTables: string[], requestId?: string): ApiErrorResponse {
    return {
      error: 'REFERENTIAL_INTEGRITY_ERROR',
      message: `Cannot delete doctor with existing related data`,
      details: { 
        doctorId, 
        relatedTables,
        suggestion: 'Delete related data first or use cascade delete if available'
      },
      timestamp: new Date().toISOString(),
      requestId
    };
  }
  
  static handleInternalError(error: Error, requestId?: string): ApiErrorResponse {
    return {
      error: 'INTERNAL_SERVER_ERROR',
      message: 'An unexpected error occurred',
      details: { 
        errorMessage: error.message,
        errorType: error.constructor.name
      },
      timestamp: new Date().toISOString(),
      requestId
    };
  }
  
  static handleDatabaseError(operation: string, tableName: string, error: Error, requestId?: string): ApiErrorResponse {
    return {
      error: 'DATABASE_ERROR',
      message: `Database ${operation} operation failed`,
      details: { 
        tableName,
        errorMessage: error.message,
        errorType: error.constructor.name
      },
      timestamp: new Date().toISOString(),
      requestId
    };
  }
}