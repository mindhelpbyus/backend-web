import { APIGatewayProxyEventV2, APIGatewayProxyResultV2, Context } from 'aws-lambda';
import { DoctorAggregationService } from './aggregation-service';
import { ErrorHandler } from './error-handler';
import { ExtendedAPIGatewayProxyResultV2, AggregationOptions } from './types';
import { config } from './config';

const aggregationService = new DoctorAggregationService();

export const handler = async (
  event: APIGatewayProxyEventV2,
  context: Context
): Promise<APIGatewayProxyResultV2> => {
  console.log('Event:', JSON.stringify(event, null, 2));
  console.log('Context:', JSON.stringify(context, null, 2));

  const requestId = context.awsRequestId;

  try {
    const { pathParameters, queryStringParameters, body } = event;
    const method = event.requestContext?.http?.method;
    const path = event.requestContext?.http?.path || event.rawPath;

    // Handle CORS preflight requests
    if (method === 'OPTIONS') {
      return createSuccessResponse({}, 200, requestId);
    }

    // Route handling
    if (path?.includes('/doctors/') && path?.includes('/complete')) {
      // GET /doctors/{doctorId}/complete - Backward compatibility endpoint
      if (method === 'GET') {
        return await handleGetCompleteDoctorProfile(pathParameters as Record<string, string>, queryStringParameters as Record<string, string>, requestId);
      }
    } else if (path?.includes('/doctors/aggregated/')) {
      // GET /doctors/aggregated/{doctorId} - New aggregated endpoint
      if (method === 'GET') {
        return await handleGetAggregatedDoctorProfile(pathParameters as Record<string, string>, queryStringParameters as Record<string, string>, requestId);
      }
    } else if (path?.includes('/doctors/aggregated/batch')) {
      // POST /doctors/aggregated/batch - Batch aggregation endpoint
      if (method === 'POST') {
        return await handleBatchAggregation(body, queryStringParameters as Record<string, string>, requestId);
      }
    } else if (path?.includes('/doctors/aggregated/cache')) {
      // GET /doctors/aggregated/cache/stats - Cache statistics
      if (method === 'GET' && path?.includes('/stats')) {
        return await handleGetCacheStats(requestId);
      }
      // DELETE /doctors/aggregated/cache/{doctorId} - Invalidate cache
      if (method === 'DELETE') {
        return await handleInvalidateCache(pathParameters as Record<string, string>, requestId);
      }
      // POST /doctors/aggregated/cache/cleanup - Cleanup expired cache
      if (method === 'POST' && path?.includes('/cleanup')) {
        return await handleCacheCleanup(requestId);
      }
    }

    return ErrorHandler.createErrorResponse(
      404,
      'NOT_FOUND',
      'Endpoint not found',
      { path, method },
      requestId
    );

  } catch (error) {
    console.error('Unhandled error in handler:', error);
    return ErrorHandler.handleInternalError(error as Error, requestId);
  }
};

/**
 * Handle GET /doctors/{doctorId}/complete - Backward compatibility endpoint
 */
async function handleGetCompleteDoctorProfile(
  pathParameters: Record<string, string> | undefined,
  queryStringParameters: Record<string, string> | undefined,
  requestId: string
): Promise<ExtendedAPIGatewayProxyResultV2> {
  try {
    const doctorId = pathParameters?.doctorId;
    if (!doctorId) {
      return ErrorHandler.handleValidationError(['doctorId is required'], requestId);
    }

    const options = parseAggregationOptions(queryStringParameters);
    const result = await aggregationService.getCompleteDoctorProfile(doctorId, options);

    if (!result.data) {
      return ErrorHandler.handleNotFoundError('Doctor', doctorId, requestId);
    }

    // Transform to legacy format for backward compatibility
    const legacyDoctor = aggregationService.transformToLegacyFormat(result.data);

    return createSuccessResponse({
      doctor: legacyDoctor,
      cached: result.cached,
      timestamp: result.timestamp
    }, 200, requestId);

  } catch (error) {
    console.error('Error in handleGetCompleteDoctorProfile:', error);
    return ErrorHandler.handleAggregationError(error as Error, pathParameters?.doctorId || 'unknown', requestId);
  }
}

/**
 * Handle GET /doctors/aggregated/{doctorId} - New aggregated endpoint
 */
async function handleGetAggregatedDoctorProfile(
  pathParameters: Record<string, string> | undefined,
  queryStringParameters: Record<string, string> | undefined,
  requestId: string
): Promise<ExtendedAPIGatewayProxyResultV2> {
  try {
    const doctorId = pathParameters?.doctorId;
    if (!doctorId) {
      return ErrorHandler.handleValidationError(['doctorId is required'], requestId);
    }

    const options = parseAggregationOptions(queryStringParameters);
    const result = await aggregationService.getCompleteDoctorProfile(doctorId, options);

    if (!result.data) {
      return ErrorHandler.handleNotFoundError('Doctor', doctorId, requestId);
    }

    return createSuccessResponse({
      doctor: result.data,
      cached: result.cached,
      timestamp: result.timestamp
    }, 200, requestId);

  } catch (error) {
    console.error('Error in handleGetAggregatedDoctorProfile:', error);
    return ErrorHandler.handleAggregationError(error as Error, pathParameters?.doctorId || 'unknown', requestId);
  }
}

/**
 * Handle POST /doctors/aggregated/batch - Batch aggregation endpoint
 */
async function handleBatchAggregation(
  body: string | undefined,
  queryStringParameters: Record<string, string> | undefined,
  requestId: string
): Promise<ExtendedAPIGatewayProxyResultV2> {
  try {
    if (!body) {
      return ErrorHandler.handleValidationError(['Request body is required'], requestId);
    }

    const requestData = JSON.parse(body);
    const { doctorIds } = requestData;

    if (!Array.isArray(doctorIds) || doctorIds.length === 0) {
      return ErrorHandler.handleValidationError(['doctorIds array is required and must not be empty'], requestId);
    }

    if (doctorIds.length > 50) {
      return ErrorHandler.handleValidationError(['Maximum 50 doctor IDs allowed per batch request'], requestId);
    }

    const options = parseAggregationOptions(queryStringParameters);
    const result = await aggregationService.getMultipleCompleteDoctorProfiles(doctorIds, options);

    return createSuccessResponse({
      doctors: result.data,
      count: result.data.length,
      requestedCount: doctorIds.length,
      cached: result.cached,
      timestamp: result.timestamp
    }, 200, requestId);

  } catch (error) {
    console.error('Error in handleBatchAggregation:', error);
    if (error instanceof SyntaxError) {
      return ErrorHandler.handleValidationError(['Invalid JSON in request body'], requestId);
    }
    return ErrorHandler.handleAggregationError(error as Error, 'batch', requestId);
  }
}

/**
 * Handle GET /doctors/aggregated/cache/stats - Cache statistics
 */
async function handleGetCacheStats(requestId: string): Promise<ExtendedAPIGatewayProxyResultV2> {
  try {
    const stats = aggregationService.getCacheStats();
    
    return createSuccessResponse({
      cache: stats,
      timestamp: new Date().toISOString()
    }, 200, requestId);

  } catch (error) {
    console.error('Error in handleGetCacheStats:', error);
    return ErrorHandler.handleCacheError(error as Error, 'get stats', requestId);
  }
}

/**
 * Handle DELETE /doctors/aggregated/cache/{doctorId} - Invalidate cache
 */
async function handleInvalidateCache(
  pathParameters: Record<string, string> | undefined,
  requestId: string
): Promise<ExtendedAPIGatewayProxyResultV2> {
  try {
    const doctorId = pathParameters?.doctorId;
    if (!doctorId) {
      return ErrorHandler.handleValidationError(['doctorId is required'], requestId);
    }

    aggregationService.invalidateCache(doctorId);

    return createSuccessResponse({
      message: `Cache invalidated for doctor ${doctorId}`,
      doctorId,
      timestamp: new Date().toISOString()
    }, 200, requestId);

  } catch (error) {
    console.error('Error in handleInvalidateCache:', error);
    return ErrorHandler.handleCacheError(error as Error, 'invalidate', requestId);
  }
}

/**
 * Handle POST /doctors/aggregated/cache/cleanup - Cleanup expired cache
 */
async function handleCacheCleanup(requestId: string): Promise<ExtendedAPIGatewayProxyResultV2> {
  try {
    const removedCount = aggregationService.cleanupCache();

    return createSuccessResponse({
      message: `Cleaned up ${removedCount} expired cache entries`,
      removedCount,
      timestamp: new Date().toISOString()
    }, 200, requestId);

  } catch (error) {
    console.error('Error in handleCacheCleanup:', error);
    return ErrorHandler.handleCacheError(error as Error, 'cleanup', requestId);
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

/**
 * Create success response with CORS headers
 */
function createSuccessResponse(
  data: any,
  statusCode: number = 200,
  requestId?: string
): ExtendedAPIGatewayProxyResultV2 {
  const response = {
    ...data,
    requestId,
    timestamp: new Date().toISOString()
  };

  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type,Authorization',
      'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS'
    },
    body: JSON.stringify(response)
  };
}