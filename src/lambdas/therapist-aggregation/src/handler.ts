import { APIGatewayProxyEventV2, APIGatewayProxyResultV2, Context } from 'aws-lambda';
import { DoctorAggregationService } from './aggregation-service';
import { AggregationOptions } from './types';
// Use shared infrastructure components for consistency
import { createErrorHandler, withCorsHeaders } from '../../../shared/error-handling';
import { createEnhancedLogger, EnhancedPerformanceMonitor } from '../../../shared/logging';
import { validateDoctorExists } from '../../../shared/referential-integrity';
// Import consolidated types
import { Therapist, TherapistProfile } from '../../../shared/types';

/**
 * Convert camelCase object keys to snake_case for API responses
 * This ensures API responses follow the snake_case naming convention
 */
function toSnakeCase(obj: any): any {
  if (obj === null || obj === undefined) {
    return obj;
  }
  
  if (Array.isArray(obj)) {
    return obj.map(item => toSnakeCase(item));
  }
  
  if (obj instanceof Date) {
    return obj.toISOString();
  }
  
  if (typeof obj !== 'object') {
    return obj;
  }
  
  const snakeCaseObj: any = {};
  
  for (const key in obj) {
    if (obj.hasOwnProperty(key)) {
      // Convert camelCase to snake_case
      const snakeKey = key.replace(/[A-Z]/g, letter => `_${letter.toLowerCase()}`);
      snakeCaseObj[snakeKey] = toSnakeCase(obj[key]);
    }
  }
  
  return snakeCaseObj;
}


const SERVICE_NAME = 'doctor-aggregation';
const aggregationService = new DoctorAggregationService();
const logger = createEnhancedLogger(SERVICE_NAME);
const errorHandler = createErrorHandler(SERVICE_NAME);

const handlerImpl = async (event: any): Promise<APIGatewayProxyResultV2> => {
  // Handle both API Gateway v1 and v2 event formats
  const path = event.rawPath || event.path || (event.requestContext as any).http?.path || "/";
  const method = event.httpMethod || (event.requestContext as any).http?.method || event.requestContext?.http?.method;
  const requestId = (event.requestContext as any).requestId || 'unknown';
  
  const logContext = {
    requestId,
    path,
    method,
    userAgent: event.headers?.['user-agent'],
    ip: event.requestContext?.http?.sourceIp,
    service: SERVICE_NAME
  };

  logger.logApiRequest(method, path, logContext);

  try {
    const { pathParameters, queryStringParameters, body } = event;

    // Handle CORS preflight requests
    if (method === 'OPTIONS') {
      const response = errorHandler.formatSuccessResponse({ message: "CORS preflight" }, requestId);
      return withCorsHeaders(response);
    }

    // Route handling
    if (path?.includes('/therapists/') && path?.includes('/complete')) {
      // GET /therapists/{therapistId}/complete - Therapist complete profile endpoint
      if (method === 'GET') {
        return await handleGetCompleteTherapistProfile(pathParameters as Record<string, string>, queryStringParameters as Record<string, string>, requestId, logContext);
      }
    } else if (path?.includes('/therapists/search')) {
      // GET /therapists/search - Search therapists endpoint
      if (method === 'GET') {
        return await handleSearchTherapists(queryStringParameters as Record<string, string>, requestId, logContext);
      }
    } else if (path?.includes('/doctors/') && path?.includes('/complete')) {
      // GET /doctors/{doctorId}/complete - Backward compatibility endpoint
      if (method === 'GET') {
        return await handleGetCompleteDoctorProfile(pathParameters as Record<string, string>, queryStringParameters as Record<string, string>, requestId, logContext);
      }
    } else if (path?.includes('/doctors/aggregated/')) {
      // GET /doctors/aggregated/{doctorId} - New aggregated endpoint
      if (method === 'GET') {
        return await handleGetAggregatedDoctorProfile(pathParameters as Record<string, string>, queryStringParameters as Record<string, string>, requestId, logContext);
      }
    } else if (path?.includes('/doctors/search')) {
      // GET /doctors/search - Search doctors endpoint
      if (method === 'GET') {
        return await handleSearchDoctors(queryStringParameters as Record<string, string>, requestId, logContext);
      }
    } else if (path?.includes('/doctors/aggregated/batch')) {
      // POST /doctors/aggregated/batch - Batch aggregation endpoint
      if (method === 'POST') {
        return await handleBatchAggregation(body, queryStringParameters as Record<string, string>, requestId, logContext);
      }
    } else if (path?.includes('/doctors/aggregated/cache')) {
      // GET /doctors/aggregated/cache/stats - Cache statistics
      if (method === 'GET' && path?.includes('/stats')) {
        return await handleGetCacheStats(requestId, logContext);
      }
      // DELETE /doctors/aggregated/cache/{doctorId} - Invalidate cache
      if (method === 'DELETE') {
        return await handleInvalidateCache(pathParameters as Record<string, string>, requestId, logContext);
      }
      // POST /doctors/aggregated/cache/cleanup - Cleanup expired cache
      if (method === 'POST' && path?.includes('/cleanup')) {
        return await handleCacheCleanup(requestId, logContext);
      }
    }

    logger.warn('Route not found', { ...logContext, operation: 'route_not_found' });
    const response = errorHandler.handleNotFoundError('Route', path, requestId, {
      operation: 'route_not_found',
      ...logContext,
    });
    return withCorsHeaders(response);

  } catch (error: any) {
    logger.error('Unhandled error in handler', { ...logContext, operation: 'unhandled_error' }, error);
    const response = errorHandler.handleInternalError(requestId, error, {
      operation: 'unhandled_error',
      ...logContext,
    });
    return withCorsHeaders(response);
  }
};

// Export handler with enhanced logging middleware
export const handler = async (event: any, context: any) => {
  const startTime = Date.now();
  
  try {
    const result = await handlerImpl(event);
    const duration = Date.now() - startTime;
    
    logger.logApiResponse(
      (event.requestContext as any).http?.method || 'UNKNOWN',
      event.rawPath || 'UNKNOWN',
      (result as any).statusCode || 200,
      duration,
      {
        requestId: (event.requestContext as any).requestId,
        service: SERVICE_NAME,
      }
    );
    
    return result;
  } catch (error) {
    const duration = Date.now() - startTime;
    logger.error('Lambda handler error', {
      requestId: (event.requestContext as any).requestId,
      service: SERVICE_NAME,
      duration,
      operation: 'lambda_handler_error',
    }, error as Error);
    
    throw error;
  }
};

/**
 * Handle GET /therapists/{therapistId}/complete - Therapist complete profile endpoint
 */
async function handleGetCompleteTherapistProfile(
  pathParameters: Record<string, string> | undefined,
  queryStringParameters: Record<string, string> | undefined,
  requestId: string,
  logContext: any
): Promise<APIGatewayProxyResultV2> {
  const monitor = new EnhancedPerformanceMonitor(logger, 'get_complete_therapist_profile', logContext);
  
  try {
    const therapistId = pathParameters?.therapistId;
    if (!therapistId) {
      monitor.end(false);
      const response = errorHandler.handleValidationError(['therapistId is required'], requestId, {
        operation: 'get_complete_therapist_profile',
        ...logContext
      });
      return withCorsHeaders(response);
    }

    const therapistContext = { ...logContext, therapistId };
    logger.logBusinessEvent('complete_therapist_profile_fetch_started', true, { therapistId }, therapistContext);

    const options = parseAggregationOptions(queryStringParameters);
    const result = await aggregationService.getCompleteTherapistProfile(therapistId, options);

    if (!result.data) {
      monitor.end(false);
      const response = errorHandler.handleNotFoundError('Therapist profile', therapistId, requestId, {
        operation: 'get_complete_therapist_profile',
        ...therapistContext
      });
      return withCorsHeaders(response);
    }

    logger.logBusinessEvent('complete_therapist_profile_fetch', true, {
      cached: result.cached,
      therapistId
    }, therapistContext);
    monitor.end(true, { cached: result.cached });

    // Convert response to snake_case for API consistency
    const response = errorHandler.formatSuccessResponse(toSnakeCase({
      therapist: result.data,
      cached: result.cached,
      timestamp: result.timestamp
    }), requestId);
    return withCorsHeaders(response);

  } catch (error: any) {
    monitor.endWithError(error);
    logger.error('Error in handleGetCompleteTherapistProfile', logContext, error);
    const response = errorHandler.handleInternalError(requestId, error, {
      operation: 'get_complete_therapist_profile',
      ...logContext
    });
    return withCorsHeaders(response);
  }
}

/**
 * Handle GET /doctors/{doctorId}/complete - Backward compatibility endpoint
 */
async function handleGetCompleteDoctorProfile(
  pathParameters: Record<string, string> | undefined,
  queryStringParameters: Record<string, string> | undefined,
  requestId: string,
  logContext: any
): Promise<APIGatewayProxyResultV2> {
  const monitor = new EnhancedPerformanceMonitor(logger, 'get_complete_doctor_profile', logContext);
  
  try {
    const doctorId = pathParameters?.doctorId;
    if (!doctorId) {
      monitor.end(false);
      const response = errorHandler.handleValidationError(['doctorId is required'], requestId, {
        operation: 'get_complete_doctor_profile',
        ...logContext
      });
      return withCorsHeaders(response);
    }

    const doctorContext = { ...logContext, doctorId };
    logger.logBusinessEvent('complete_doctor_profile_fetch_started', true, { doctorId }, doctorContext);

    // Validate doctor exists first
    const doctorValidation = await validateDoctorExists(doctorId, doctorContext);
    if (!doctorValidation.isValid || !doctorValidation.exists) {
      monitor.end(false);
      const response = errorHandler.handleNotFoundError('Doctor', doctorId, requestId, {
        operation: 'get_complete_doctor_profile',
        ...doctorContext
      });
      return withCorsHeaders(response);
    }

    const options = parseAggregationOptions(queryStringParameters);
    const result = await aggregationService.getCompleteDoctorProfile(doctorId, options);

    if (!result.data) {
      monitor.end(false);
      const response = errorHandler.handleNotFoundError('Doctor profile', doctorId, requestId, {
        operation: 'get_complete_doctor_profile',
        ...doctorContext
      });
      return withCorsHeaders(response);
    }

    // Transform to legacy format for backward compatibility
    const legacyDoctor = aggregationService.transformToLegacyFormat(result.data);

    logger.logBusinessEvent('complete_doctor_profile_fetch', true, {
      cached: result.cached,
      servicesCount: result.data.consultationServices.length
    }, doctorContext);
    monitor.end(true, { cached: result.cached });

    // Convert response to snake_case for API consistency
    const response = errorHandler.formatSuccessResponse(toSnakeCase({
      doctor: legacyDoctor,
      cached: result.cached,
      timestamp: result.timestamp
    }), requestId);
    return withCorsHeaders(response);

  } catch (error: any) {
    monitor.endWithError(error);
    logger.error('Error in handleGetCompleteDoctorProfile', logContext, error);
    const response = errorHandler.handleInternalError(requestId, error, {
      operation: 'get_complete_doctor_profile',
      ...logContext
    });
    return withCorsHeaders(response);
  }
}

/**
 * Handle GET /doctors/aggregated/{doctorId} - New aggregated endpoint
 */
async function handleGetAggregatedDoctorProfile(
  pathParameters: Record<string, string> | undefined,
  queryStringParameters: Record<string, string> | undefined,
  requestId: string,
  logContext: any
): Promise<APIGatewayProxyResultV2> {
  const monitor = new EnhancedPerformanceMonitor(logger, 'get_aggregated_doctor_profile', logContext);
  
  try {
    const doctorId = pathParameters?.doctorId;
    if (!doctorId) {
      monitor.end(false);
      const response = errorHandler.handleValidationError(['doctorId is required'], requestId, {
        operation: 'get_aggregated_doctor_profile',
        ...logContext
      });
      return withCorsHeaders(response);
    }

    const doctorContext = { ...logContext, doctorId };
    logger.logBusinessEvent('aggregated_doctor_profile_fetch_started', true, { doctorId }, doctorContext);

    // Validate doctor exists first
    const doctorValidation = await validateDoctorExists(doctorId, doctorContext);
    if (!doctorValidation.isValid || !doctorValidation.exists) {
      monitor.end(false);
      const response = errorHandler.handleNotFoundError('Doctor', doctorId, requestId, {
        operation: 'get_aggregated_doctor_profile',
        ...doctorContext
      });
      return withCorsHeaders(response);
    }

    const options = parseAggregationOptions(queryStringParameters);
    const result = await aggregationService.getCompleteDoctorProfile(doctorId, options);

    if (!result.data) {
      monitor.end(false);
      const response = errorHandler.handleNotFoundError('Doctor profile', doctorId, requestId, {
        operation: 'get_aggregated_doctor_profile',
        ...doctorContext
      });
      return withCorsHeaders(response);
    }

    logger.logBusinessEvent('aggregated_doctor_profile_fetch', true, {
      cached: result.cached,
      servicesCount: result.data.consultationServices.length,
      reviewsCount: result.data.reviews.length
    }, doctorContext);
    monitor.end(true, { cached: result.cached });

    // Convert response to snake_case for API consistency
    const response = errorHandler.formatSuccessResponse(toSnakeCase({
      doctor: result.data,
      cached: result.cached,
      timestamp: result.timestamp
    }), requestId);
    return withCorsHeaders(response);

  } catch (error: any) {
    monitor.endWithError(error);
    logger.error('Error in handleGetAggregatedDoctorProfile', logContext, error);
    const response = errorHandler.handleInternalError(requestId, error, {
      operation: 'get_aggregated_doctor_profile',
      ...logContext
    });
    return withCorsHeaders(response);
  }
}

/**
 * Handle POST /doctors/aggregated/batch - Batch aggregation endpoint
 */
async function handleBatchAggregation(
  body: string | undefined,
  queryStringParameters: Record<string, string> | undefined,
  requestId: string,
  logContext: any
): Promise<APIGatewayProxyResultV2> {
  const monitor = new EnhancedPerformanceMonitor(logger, 'batch_aggregation', logContext);
  
  try {
    if (!body) {
      monitor.end(false);
      const response = errorHandler.handleValidationError(['Request body is required'], requestId, {
        operation: 'batch_aggregation',
        ...logContext
      });
      return withCorsHeaders(response);
    }

    let requestData;
    try {
      requestData = JSON.parse(body);
    } catch (parseError) {
      monitor.end(false);
      const response = errorHandler.handleValidationError(['Invalid JSON in request body'], requestId, {
        operation: 'batch_aggregation',
        ...logContext
      });
      return withCorsHeaders(response);
    }

    const { doctorIds } = requestData;

    if (!Array.isArray(doctorIds) || doctorIds.length === 0) {
      monitor.end(false);
      const response = errorHandler.handleValidationError(['doctorIds array is required and must not be empty'], requestId, {
        operation: 'batch_aggregation',
        ...logContext
      });
      return withCorsHeaders(response);
    }

    if (doctorIds.length > 50) {
      monitor.end(false);
      const response = errorHandler.handleValidationError(['Maximum 50 doctor IDs allowed per batch request'], requestId, {
        operation: 'batch_aggregation',
        ...logContext
      });
      return withCorsHeaders(response);
    }

    logger.logBusinessEvent('batch_aggregation_started', true, {
      requestedCount: doctorIds.length
    }, logContext);

    const options = parseAggregationOptions(queryStringParameters);
    const result = await aggregationService.getMultipleCompleteDoctorProfiles(doctorIds, options);

    logger.logBusinessEvent('batch_aggregation', true, {
      requestedCount: doctorIds.length,
      returnedCount: result.data.length,
      cached: result.cached
    }, logContext);
    monitor.end(true, { 
      requestedCount: doctorIds.length,
      returnedCount: result.data.length 
    });

    // Convert response to snake_case for API consistency
    const response = errorHandler.formatSuccessResponse(toSnakeCase({
      doctors: result.data,
      count: result.data.length,
      requestedCount: doctorIds.length,
      cached: result.cached,
      timestamp: result.timestamp
    }), requestId);
    return withCorsHeaders(response);

  } catch (error: any) {
    monitor.endWithError(error);
    logger.error('Error in handleBatchAggregation', logContext, error);
    const response = errorHandler.handleInternalError(requestId, error, {
      operation: 'batch_aggregation',
      ...logContext
    });
    return withCorsHeaders(response);
  }
}

/**
 * Handle GET /doctors/aggregated/cache/stats - Cache statistics
 */
async function handleGetCacheStats(requestId: string, logContext: any): Promise<APIGatewayProxyResultV2> {
  const monitor = new EnhancedPerformanceMonitor(logger, 'get_cache_stats', logContext);
  
  try {
    logger.logBusinessEvent('cache_stats_fetch_started', true, {}, logContext);
    
    const stats = aggregationService.getCacheStats();
    
    logger.logBusinessEvent('cache_stats_fetch', true, { stats }, logContext);
    monitor.end(true);
    
    // Convert response to snake_case for API consistency
    const response = errorHandler.formatSuccessResponse(toSnakeCase({
      cache: stats,
      timestamp: new Date().toISOString()
    }), requestId);
    return withCorsHeaders(response);

  } catch (error: any) {
    monitor.endWithError(error);
    logger.error('Error in handleGetCacheStats', logContext, error);
    const response = errorHandler.handleInternalError(requestId, error, {
      operation: 'get_cache_stats',
      ...logContext
    });
    return withCorsHeaders(response);
  }
}

/**
 * Handle DELETE /doctors/aggregated/cache/{doctorId} - Invalidate cache
 */
async function handleInvalidateCache(
  pathParameters: Record<string, string> | undefined,
  requestId: string,
  logContext: any
): Promise<APIGatewayProxyResultV2> {
  const monitor = new EnhancedPerformanceMonitor(logger, 'invalidate_cache', logContext);
  
  try {
    const doctorId = pathParameters?.doctorId;
    if (!doctorId) {
      monitor.end(false);
      const response = errorHandler.handleValidationError(['doctorId is required'], requestId, {
        operation: 'invalidate_cache',
        ...logContext
      });
      return withCorsHeaders(response);
    }

    const doctorContext = { ...logContext, doctorId };
    logger.logBusinessEvent('cache_invalidation_started', true, { doctorId }, doctorContext);

    aggregationService.invalidateCache(doctorId);

    logger.logBusinessEvent('cache_invalidation', true, { doctorId }, doctorContext);
    monitor.end(true, { doctorId });

    // Convert response to snake_case for API consistency
    const response = errorHandler.formatSuccessResponse(toSnakeCase({
      message: `Cache invalidated for doctor ${doctorId}`,
      doctorId,
      timestamp: new Date().toISOString()
    }), requestId);
    return withCorsHeaders(response);

  } catch (error: any) {
    monitor.endWithError(error);
    logger.error('Error in handleInvalidateCache', logContext, error);
    const response = errorHandler.handleInternalError(requestId, error, {
      operation: 'invalidate_cache',
      ...logContext
    });
    return withCorsHeaders(response);
  }
}

/**
 * Handle POST /doctors/aggregated/cache/cleanup - Cleanup expired cache
 */
async function handleCacheCleanup(requestId: string, logContext: any): Promise<APIGatewayProxyResultV2> {
  const monitor = new EnhancedPerformanceMonitor(logger, 'cache_cleanup', logContext);
  
  try {
    logger.logBusinessEvent('cache_cleanup_started', true, {}, logContext);
    
    const removedCount = aggregationService.cleanupCache();

    logger.logBusinessEvent('cache_cleanup', true, { removedCount }, logContext);
    monitor.end(true, { removedCount });

    // Convert response to snake_case for API consistency
    const response = errorHandler.formatSuccessResponse(toSnakeCase({
      message: `Cleaned up ${removedCount} expired cache entries`,
      removedCount,
      timestamp: new Date().toISOString()
    }), requestId);
    return withCorsHeaders(response);

  } catch (error: any) {
    monitor.endWithError(error);
    logger.error('Error in handleCacheCleanup', logContext, error);
    const response = errorHandler.handleInternalError(requestId, error, {
      operation: 'cache_cleanup',
      ...logContext
    });
    return withCorsHeaders(response);
  }
}

/**
 * Handle GET /therapists/search - Search therapists endpoint
 */
async function handleSearchTherapists(
  queryStringParameters: Record<string, string> | undefined,
  requestId: string,
  logContext: any
): Promise<APIGatewayProxyResultV2> {
  const monitor = new EnhancedPerformanceMonitor(logger, 'search_therapists', logContext);
  
  try {
    logger.logBusinessEvent('therapist_search_started', true, { 
      queryParams: queryStringParameters 
    }, logContext);
    
    // Parse search parameters
    const searchParams = {
      firstName: queryStringParameters?.firstName,
      lastName: queryStringParameters?.lastName,
      email: queryStringParameters?.email,
      specialty: queryStringParameters?.specialty,
      modality: queryStringParameters?.modality,
      language: queryStringParameters?.language,
      location: queryStringParameters?.location,
      minYearsExperience: queryStringParameters?.minYearsExperience ? parseInt(queryStringParameters.minYearsExperience) : undefined,
      maxYearsExperience: queryStringParameters?.maxYearsExperience ? parseInt(queryStringParameters.maxYearsExperience) : undefined,
      acceptingNewClients: queryStringParameters?.acceptingNewClients ? queryStringParameters.acceptingNewClients === 'true' : undefined,
      timezone: queryStringParameters?.timezone,
      licenseState: queryStringParameters?.licenseState,
      npi: queryStringParameters?.npi,
      isActive: queryStringParameters?.isActive !== 'false',
      limit: queryStringParameters?.limit ? parseInt(queryStringParameters.limit) : 20,
      offset: queryStringParameters?.offset ? parseInt(queryStringParameters.offset) : 0
    };

    // Use the aggregation service to search therapists
    const searchResults = await aggregationService.searchTherapists(searchParams, logContext);

    logger.logBusinessEvent('therapist_search', true, { 
      resultCount: searchResults.length,
      searchParams 
    }, logContext);
    monitor.end(true, { resultCount: searchResults.length });

    // Convert response to snake_case for API consistency
    const response = errorHandler.formatSuccessResponse(toSnakeCase({
      therapists: searchResults,
      count: searchResults.length,
      searchParams,
      timestamp: new Date().toISOString()
    }), requestId);
    return withCorsHeaders(response);

  } catch (error: any) {
    monitor.endWithError(error);
    logger.error('Error in handleSearchTherapists', logContext, error);
    const response = errorHandler.handleInternalError(requestId, error, {
      operation: 'search_therapists',
      ...logContext
    });
    return withCorsHeaders(response);
  }
}

/**
 * Handle GET /doctors/search - Search doctors endpoint (now uses therapist search)
 */
async function handleSearchDoctors(
  queryStringParameters: Record<string, string> | undefined,
  requestId: string,
  logContext: any
): Promise<APIGatewayProxyResultV2> {
  const monitor = new EnhancedPerformanceMonitor(logger, 'search_doctors', logContext);
  
  try {
    logger.logBusinessEvent('doctor_search_started', true, { 
      queryParams: queryStringParameters 
    }, logContext);
    
    // Parse search parameters - support both doctor and therapist parameter names
    const searchParams = {
      firstName: queryStringParameters?.firstName,
      lastName: queryStringParameters?.lastName,
      email: queryStringParameters?.email,
      specialty: queryStringParameters?.specialty,
      modality: queryStringParameters?.modality,
      language: queryStringParameters?.language,
      location: queryStringParameters?.location,
      minYearsExperience: queryStringParameters?.minYearsExperience ? parseInt(queryStringParameters.minYearsExperience) : undefined,
      maxYearsExperience: queryStringParameters?.maxYearsExperience ? parseInt(queryStringParameters.maxYearsExperience) : undefined,
      acceptingNewClients: queryStringParameters?.acceptingNewClients ? queryStringParameters.acceptingNewClients === 'true' : undefined,
      timezone: queryStringParameters?.timezone,
      licenseState: queryStringParameters?.licenseState,
      npi: queryStringParameters?.npi,
      isActive: queryStringParameters?.isActive !== 'false',
      limit: queryStringParameters?.limit ? parseInt(queryStringParameters.limit) : 20,
      offset: queryStringParameters?.offset ? parseInt(queryStringParameters.offset) : 0
    };

    // Use the aggregation service to search therapists
    const searchResults = await aggregationService.searchTherapists(searchParams, logContext);

    logger.logBusinessEvent('doctor_search', true, { 
      resultCount: searchResults.length,
      searchParams 
    }, logContext);
    monitor.end(true, { resultCount: searchResults.length });

    // Convert response to snake_case for API consistency
    const response = errorHandler.formatSuccessResponse(toSnakeCase({
      doctors: searchResults,
      count: searchResults.length,
      searchParams,
      timestamp: new Date().toISOString()
    }), requestId);
    return withCorsHeaders(response);

  } catch (error: any) {
    monitor.endWithError(error);
    logger.error('Error in handleSearchDoctors', logContext, error);
    const response = errorHandler.handleInternalError(requestId, error, {
      operation: 'search_doctors',
      ...logContext
    });
    return withCorsHeaders(response);
  }
}

/**
 * Parse aggregation options from query parameters
 */
function parseAggregationOptions(queryStringParameters: Record<string, string> | undefined): AggregationOptions {
  const options: AggregationOptions = {};

  if (queryStringParameters) {
    if (queryStringParameters.includeInactiveServices === 'true') {
      options.includeInactiveServices = true;
    }
    if (queryStringParameters.includeUnavailableSlots === 'true') {
      options.includeUnavailableSlots = true;
    }
    if (queryStringParameters.useCache === 'false') {
      options.useCache = false;
    }
    if (queryStringParameters.cacheTtl) {
      const ttl = parseInt(queryStringParameters.cacheTtl);
      if (!isNaN(ttl) && ttl > 0) {
        options.cacheTtl = ttl;
      }
    }
  }

  return options;
}

