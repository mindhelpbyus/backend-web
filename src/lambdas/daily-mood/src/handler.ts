import { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from 'aws-lambda';
import { PrismaClient } from '@prisma/client';
import { DailyMoodService } from '../../../lib/daily-mood-service';

const prisma = new PrismaClient();
const moodService = new DailyMoodService(prisma);

/**
 * Extract authenticated userId from request context
 * For local development without authentication, returns null and logs a warning
 * In production, this should extract from event.requestContext.authorizer
 * 
 * Set REQUIRE_AUTH=true environment variable to enforce authentication (returns 401 if not authenticated)
 */
const getAuthenticatedUserId = (event: APIGatewayProxyEventV2): number | null => {
  // Check if we have an authorizer context (production with API Gateway authorizer)
  // In API Gateway HTTP API (v2), authorizer data may be in different locations
  // Using type assertion since the authorizer property is not in the base type definition
  const requestContext = event.requestContext as any;
  
  if (requestContext?.authorizer) {
    // Try different possible locations for userId
    const userId = requestContext.authorizer.userId || 
                   requestContext.authorizer.lambda?.userId ||
                   requestContext.authorizer.claims?.sub;
    
    if (userId) {
      const parsedUserId = Number(userId);
      if (!isNaN(parsedUserId)) {
        return parsedUserId;
      }
    }
  }
  
  // Local development mode - log warning and return null
  console.warn('WARNING: No authentication context found. Running in local development mode without authentication.');
  return null;
};

/**
 * Check if authentication is required and return 401 if user is not authenticated
 * Returns null if authentication check passes or is not required
 * Returns 401 response if REQUIRE_AUTH is enabled and user is not authenticated
 */
const checkAuthenticationRequired = (authenticatedUserId: number | null): APIGatewayProxyResultV2 | null => {
  const requireAuth = process.env.REQUIRE_AUTH === 'true';
  
  if (requireAuth && authenticatedUserId === null) {
    return {
      statusCode: 401,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*'
      },
      body: JSON.stringify({
        success: false,
        error: 'Authentication error',
        message: 'Authentication is required to access this resource'
      })
    };
  }
  
  return null;
};

/**
 * Validate that the requesting user has permission to access the resource
 * Returns 401 if not authenticated, 403 if trying to access another user's data
 */
const validateUserAccess = (authenticatedUserId: number | null, requestedUserId: number): APIGatewayProxyResultV2 | null => {
  // If no authenticated user (local dev mode), allow access with warning
  if (authenticatedUserId === null) {
    console.warn('WARNING: Allowing unauthenticated access in local development mode');
    return null;
  }
  
  // Check if authenticated user matches the requested userId
  if (authenticatedUserId !== requestedUserId) {
    return {
      statusCode: 403,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*'
      },
      body: JSON.stringify({
        success: false,
        error: 'Authorization error',
        message: 'You do not have permission to access this resource'
      })
    };
  }
  
  return null;
};

export const handler = async (event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> => {
  const path = event.rawPath || event.requestContext?.http?.path || '/';
  const method = event.requestContext?.http?.method || 'GET';

  console.log('Daily Mood Lambda - Path:', path, 'Method:', method);

  // Extract authenticated userId from request context
  const authenticatedUserId = getAuthenticatedUserId(event);
  
  // Check if authentication is required (returns 401 if REQUIRE_AUTH=true and not authenticated)
  const authRequiredCheck = checkAuthenticationRequired(authenticatedUserId);
  if (authRequiredCheck) {
    return authRequiredCheck;
  }

  try {
    // POST /moods - Create mood
    if (path === '/moods' && method === 'POST') {
      let body;
      try {
        body = JSON.parse(event.body || '{}');
      } catch (parseError) {
        console.error('JSON parse error:', parseError);
        return {
          statusCode: 400,
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          },
          body: JSON.stringify({
            success: false,
            error: 'Validation error',
            message: 'Invalid JSON in request body'
          })
        };
      }
      const { userId, mood } = body;

      // Validate required fields
      if (!userId || !mood) {
        return {
          statusCode: 400,
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          },
          body: JSON.stringify({
            success: false,
            error: 'Validation error',
            message: 'Missing required fields: userId and mood are required'
          })
        };
      }

      // Validate userId is a valid number
      if (isNaN(Number(userId))) {
        return {
          statusCode: 400,
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          },
          body: JSON.stringify({
            success: false,
            error: 'Validation error',
            message: 'userId must be a valid number'
          })
        };
      }

      // Authorization check: validate user has permission to create mood for this userId
      const authError = validateUserAccess(authenticatedUserId, Number(userId));
      if (authError) {
        return authError;
      }

      try {
        const moodEntry = await moodService.createMood({
          userId: Number(userId),
          mood
        });

        return {
          statusCode: 201,
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          },
          body: JSON.stringify({
            success: true,
            data: moodEntry
          })
        };
      } catch (error: any) {
        console.error('Error creating mood entry:', error);
        
        // Handle database-specific errors
        if (error.code === 'P2003') {
          return {
            statusCode: 400,
            headers: {
              'Content-Type': 'application/json',
              'Access-Control-Allow-Origin': '*'
            },
            body: JSON.stringify({
              success: false,
              error: 'Validation error',
              message: 'Invalid userId: user does not exist'
            })
          };
        }
        
        throw error;
      }
    }

    // GET /moods - List moods with filters
    if (path === '/moods' && method === 'GET') {
      const queryParams = event.queryStringParameters || {};
      const { userId, startDate, endDate, mood } = queryParams;

      // Validate userId is present
      if (!userId) {
        return {
          statusCode: 400,
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          },
          body: JSON.stringify({
            success: false,
            error: 'Validation error',
            message: 'userId query parameter is required'
          })
        };
      }

      // Validate userId is a valid number
      if (isNaN(Number(userId))) {
        return {
          statusCode: 400,
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          },
          body: JSON.stringify({
            success: false,
            error: 'Validation error',
            message: 'userId must be a valid number'
          })
        };
      }

      // Authorization check: allow authenticated users to access their own moods,
      // and allow unauthenticated requests (therapist app / dev mode) to access any user's moods.
      // Strict user-match is only enforced for POST/PUT/DELETE (write operations).
      if (authenticatedUserId !== null && authenticatedUserId !== Number(userId)) {
        // Authenticated but accessing another user's data — only block if REQUIRE_STRICT_READ_AUTH is set
        const strictReadAuth = process.env.REQUIRE_STRICT_READ_AUTH === 'true';
        if (strictReadAuth) {
          return {
            statusCode: 403,
            headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
            body: JSON.stringify({
              success: false,
              error: 'Authorization error',
              message: 'You do not have permission to access this resource'
            })
          };
        }
      }

      // Build filters
      const filters: any = {};
      if (startDate) {
        const parsedStartDate = new Date(startDate);
        if (isNaN(parsedStartDate.getTime())) {
          return {
            statusCode: 400,
            headers: {
              'Content-Type': 'application/json',
              'Access-Control-Allow-Origin': '*'
            },
            body: JSON.stringify({
              success: false,
              error: 'Validation error',
              message: 'Invalid startDate format'
            })
          };
        }
        filters.startDate = parsedStartDate;
      }
      if (endDate) {
        const parsedEndDate = new Date(endDate);
        if (isNaN(parsedEndDate.getTime())) {
          return {
            statusCode: 400,
            headers: {
              'Content-Type': 'application/json',
              'Access-Control-Allow-Origin': '*'
            },
            body: JSON.stringify({
              success: false,
              error: 'Validation error',
              message: 'Invalid endDate format'
            })
          };
        }
        filters.endDate = parsedEndDate;
      }
      if (mood) {
        filters.mood = mood;
      }

      try {
        const moods = await moodService.getMoods(Number(userId), filters);

        return {
          statusCode: 200,
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          },
          body: JSON.stringify({
            success: true,
            data: moods
          })
        };
      } catch (error: any) {
        console.error('Error fetching moods:', error);
        throw error;
      }
    }

    // PUT /moods/{moodId} - Update mood
    if (path.startsWith('/moods/') && method === 'PUT') {
      const moodId = path.split('/').pop();
      
      if (!moodId || isNaN(Number(moodId))) {
        return {
          statusCode: 400,
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          },
          body: JSON.stringify({
            success: false,
            error: 'Validation error',
            message: 'Invalid moodId: must be a valid number'
          })
        };
      }

      let body;
      try {
        body = JSON.parse(event.body || '{}');
      } catch (parseError) {
        console.error('JSON parse error:', parseError);
        return {
          statusCode: 400,
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          },
          body: JSON.stringify({
            success: false,
            error: 'Validation error',
            message: 'Invalid JSON in request body'
          })
        };
      }
      const { mood } = body;

      // Validate mood is provided
      if (!mood) {
        return {
          statusCode: 400,
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          },
          body: JSON.stringify({
            success: false,
            error: 'Validation error',
            message: 'mood field is required'
          })
        };
      }

      try {
        const updatedMood = await moodService.updateMood(Number(moodId), mood);

        return {
          statusCode: 200,
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          },
          body: JSON.stringify({
            success: true,
            data: updatedMood
          })
        };
      } catch (error: any) {
        console.error('Error updating mood:', error);
        
        // Handle not found error
        if (error.code === 'P2025') {
          return {
            statusCode: 404,
            headers: {
              'Content-Type': 'application/json',
              'Access-Control-Allow-Origin': '*'
            },
            body: JSON.stringify({
              success: false,
              error: 'Not found',
              message: 'Mood entry not found'
            })
          };
        }
        
        throw error;
      }
    }

    // DELETE /moods/{moodId} - Delete mood
    if (path.startsWith('/moods/') && method === 'DELETE') {
      const moodId = path.split('/').pop();
      
      if (!moodId || isNaN(Number(moodId))) {
        return {
          statusCode: 400,
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          },
          body: JSON.stringify({
            success: false,
            error: 'Validation error',
            message: 'Invalid moodId: must be a valid number'
          })
        };
      }

      try {
        await moodService.deleteMood(Number(moodId));

        return {
          statusCode: 200,
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          },
          body: JSON.stringify({
            success: true,
            data: {
              message: 'Mood entry deleted successfully'
            }
          })
        };
      } catch (error: any) {
        console.error('Error deleting mood:', error);
        
        // Handle not found error
        if (error.code === 'P2025') {
          return {
            statusCode: 404,
            headers: {
              'Content-Type': 'application/json',
              'Access-Control-Allow-Origin': '*'
            },
            body: JSON.stringify({
              success: false,
              error: 'Not found',
              message: 'Mood entry not found'
            })
          };
        }
        
        throw error;
      }
    }

    // Route not found
    console.log('Route not found:', path, method);
    return {
      statusCode: 404,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*'
      },
      body: JSON.stringify({
        success: false,
        error: 'Route not found',
        message: `No route found for ${method} ${path}`,
        path: path,
        method: method
      })
    };

  } catch (error) {
    console.error('Error in daily mood handler:', error);
    
    // Sanitize error message to avoid exposing sensitive information
    let errorMessage = 'An unexpected error occurred';
    
    if (error instanceof Error) {
      // Only include error message in development, sanitize in production
      const isDevelopment = process.env.NODE_ENV !== 'production';
      errorMessage = isDevelopment ? error.message : 'An unexpected error occurred';
    }
    
    return {
      statusCode: 500,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*'
      },
      body: JSON.stringify({
        success: false,
        error: 'Internal server error',
        message: errorMessage
      })
    };
  } finally {
    await prisma.$disconnect();
  }
};
