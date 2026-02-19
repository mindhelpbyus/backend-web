import { APIGatewayProxyResultV2 } from "aws-lambda";
import { createErrorHandler, withCorsHeaders } from "../../../shared/error-handling";
import { createEnhancedLogger, EnhancedPerformanceMonitor } from "../../../shared/logging";
import { Therapist, TherapistProfile } from "../../../shared/types";
import {
  DoctorAvailabilityUpdateRequest
} from "./types";
import {
  validateCreateRequest,
  validateUpdateRequest,
  validateDoctorId
} from "./validation";
import { AvailabilityTransformationService } from "../../../lib/availability-transformation-service";
import { getPrisma } from "../../../lib/prisma-service";

const SERVICE_NAME = 'therapist-availability';

const logger = createEnhancedLogger(SERVICE_NAME);
const errorHandler = createErrorHandler(SERVICE_NAME);
const prisma = getPrisma();

// Log service initialization
logger.info('Therapist availability service initialized', {
  service: SERVICE_NAME,
  database: 'PostgreSQL via Prisma',
  operation: 'service_init',
});

/**
 * Convert camelCase keys to snake_case for API responses
 */
function toSnakeCase(obj: any): any {
  if (obj === null || obj === undefined) {
    return obj;
  }
  
  if (Array.isArray(obj)) {
    return obj.map(item => toSnakeCase(item));
  }
  
  if (typeof obj === 'object' && obj.constructor === Object) {
    const snakeCaseObj: any = {};
    for (const key in obj) {
      if (obj.hasOwnProperty(key)) {
        const snakeKey = key.replace(/[A-Z]/g, letter => `_${letter.toLowerCase()}`);
        snakeCaseObj[snakeKey] = toSnakeCase(obj[key]);
      }
    }
    return snakeCaseObj;
  }
  
  return obj;
}

const handlerImpl = async (event: any): Promise<APIGatewayProxyResultV2> => {
  // Handle both API Gateway v1 and v2 event formats
  const path = event.rawPath || event.path || (event.requestContext as any).http?.path || "/";
  const method = event.httpMethod || (event.requestContext as any).http?.method || event.requestContext?.http?.method;
  const requestId = (event.requestContext as any).requestId;

  const logContext = {
    requestId,
    path,
    method,
    userAgent: event.headers?.['user-agent'],
    ip: event.requestContext?.http?.sourceIp,
    service: SERVICE_NAME,
  };

  logger.logApiRequest(method, path, logContext);

  try {
    // Handle CORS preflight requests
    if (method === "OPTIONS") {
      const response = errorHandler.formatSuccessResponse(
        { message: "CORS preflight" },
        requestId
      );
      return withCorsHeaders(response);
    }

    // Create new therapist availability
    if (path === "/therapists/availability" && method === "POST") {
      const monitor = new EnhancedPerformanceMonitor(logger, 'create_therapist_availability', logContext);

      const body = event.body ? JSON.parse(event.body) : {};
      const validationErrors = validateCreateRequest(body);

      if (validationErrors.length > 0) {
        monitor.end(false);
        const response = errorHandler.handleValidationError(validationErrors, requestId, {
          operation: 'create_availability',
          ...logContext,
        });
        return withCorsHeaders(response);
      }

      const therapistId = body.doctorId;
      const therapistContext = { ...logContext, therapistId };

      logger.logBusinessEvent('therapist_availability_creation_started', true, {
        workScheduleDays: Object.keys(body.workSchedule || {})
      }, therapistContext);

      try {
        // Check if therapist exists in Prisma
        const therapist = await prisma.user.findUnique({
          where: { id: parseInt(therapistId) },
          include: { therapistProfile: true }
        });

        if (!therapist || therapist.role !== 'therapist') {
          monitor.end(false);
          const response = errorHandler.handleNotFoundError('Therapist', therapistId, requestId, {
            operation: 'create_availability',
            ...therapistContext,
          });
          return withCorsHeaders(response);
        }

        // Store workSchedule directly
        const dbStart = Date.now();
        await prisma.therapistProfile.update({
          where: { userId: parseInt(therapistId) },
          data: {
            weeklySchedule: body.workSchedule,
            timezone: body.timezone || 'UTC'
          },
          include: { user: true }
        });
        const duration = Date.now() - dbStart;
        logger.logDatabaseQuery('update', 'TherapistProfile', true, duration, therapistContext);

        logger.logBusinessEvent('therapist_availability_creation', true, {
          therapistId,
          daysConfigured: Object.keys(body.workSchedule || {}).length
        }, therapistContext);
        monitor.end(true, { therapistId });

        // Transform to response format
        const doctorAvailability = AvailabilityTransformationService.transformWeeklyScheduleToDoctorAvailability(
          therapistId,
          body.workSchedule,
          body.timezone || 'UTC'
        );

        // Convert to snake_case for API response
        const responseData = toSnakeCase(doctorAvailability);

        const response = errorHandler.formatSuccessResponse(
          {
            availability_id: responseData.availability_id,
            message: "Therapist availability created successfully",
            data: responseData
          },
          requestId,
          "Therapist availability created successfully"
        );
        response.statusCode = 201;
        return withCorsHeaders(response);

      } catch (error: any) {
        monitor.endWithError(error);
        const response = errorHandler.handleDatabaseError('create', requestId, error, {
          operation: 'create_availability',
          ...therapistContext,
        });
        return withCorsHeaders(response);
      }
    }

    // Handle /therapists/availability/{therapistId} routes
    const availabilityForTherapistMatch = path.match(/^\/therapists\/availability\/([^\/]+)$/);
    if (availabilityForTherapistMatch) {
      const therapistId = decodeURIComponent(availabilityForTherapistMatch[1]);
      const therapistContext = { ...logContext, therapistId };

      if (!validateDoctorId(therapistId)) {
        const response = errorHandler.handleValidationError(['Invalid therapistId format'], requestId, {
          operation: 'validate_therapist_id',
          ...therapistContext,
        });
        return withCorsHeaders(response);
      }

      // GET therapist availability
      if (method === "GET") {
        const monitor = new EnhancedPerformanceMonitor(logger, 'get_availability_for_therapist', therapistContext);

        logger.logBusinessEvent('therapist_availability_fetch_started', true, { therapistId }, therapistContext);

        try {
          const dbStart = Date.now();
          const therapist = await prisma.user.findUnique({
            where: { id: parseInt(therapistId) },
            include: { therapistProfile: true }
          });
          const duration = Date.now() - dbStart;
          logger.logDatabaseQuery('query', 'TherapistProfile', true, duration, therapistContext);

          if (!therapist || !therapist.therapistProfile) {
            monitor.end(false);
            const response = errorHandler.handleNotFoundError('Therapist', therapistId, requestId, {
              operation: 'get_availability',
              ...therapistContext,
            });
            return withCorsHeaders(response);
          }

          // Transform Prisma data to doctor availability format
          const weeklySchedule = therapist.therapistProfile.weeklySchedule as any || {};
          
          logger.logBusinessEvent('therapist_availability_raw_data', true, {
            weeklyScheduleKeys: Object.keys(weeklySchedule),
            weeklyScheduleData: JSON.stringify(weeklySchedule),
            timezone: therapist.therapistProfile.timezone
          }, therapistContext);

          const doctorAvailability = AvailabilityTransformationService.transformWeeklyScheduleToDoctorAvailability(
            therapistId,
            weeklySchedule,
            therapist.therapistProfile.timezone
          );

          const filteredAvailabilities = [doctorAvailability];

          logger.logBusinessEvent('therapist_availability_fetch', true, {
            availabilityCount: filteredAvailabilities.length,
            source: 'Prisma'
          }, therapistContext);
          monitor.end(true, { availabilityCount: filteredAvailabilities.length });

          // Convert to snake_case for API response
          const responseData = filteredAvailabilities.map(item => toSnakeCase(item));

          const response = errorHandler.formatPaginatedResponse(
            responseData,
            responseData.length,
            requestId
          );
          return withCorsHeaders(response);

        } catch (error: any) {
          monitor.endWithError(error);
          const response = errorHandler.handleDatabaseError('query', requestId, error, {
            operation: 'get_availability',
            ...therapistContext,
          });
          return withCorsHeaders(response);
        }
      }

      // PUT update therapist availability
      if (method === "PUT") {
        const monitor = new EnhancedPerformanceMonitor(logger, 'update_availability_for_therapist', therapistContext);

        const body = event.body ? JSON.parse(event.body) : {};
        const updateData: DoctorAvailabilityUpdateRequest = body;
        const validationErrors = validateUpdateRequest(updateData);

        if (validationErrors.length > 0) {
          monitor.end(false);
          const response = errorHandler.handleValidationError(validationErrors, requestId, {
            operation: 'update_availability',
            ...therapistContext,
          });
          return withCorsHeaders(response);
        }

        logger.logBusinessEvent('therapist_availability_update_started', true, {
          fieldsToUpdate: Object.keys(body)
        }, therapistContext);

        try {
          // Get current therapist profile
          const therapist = await prisma.user.findUnique({
            where: { id: parseInt(therapistId) },
            include: { therapistProfile: true }
          });

          if (!therapist || !therapist.therapistProfile) {
            monitor.end(false);
            const response = errorHandler.handleNotFoundError('Therapist', therapistId, requestId, {
              operation: 'update_availability',
              ...therapistContext,
            });
            return withCorsHeaders(response);
          }

          // Use provided workSchedule or keep existing
          const workSchedule = updateData.workSchedule || therapist.therapistProfile.weeklySchedule;

          // Update therapist profile
          const dbStart = Date.now();
          await prisma.therapistProfile.update({
            where: { userId: parseInt(therapistId) },
            data: {
              weeklySchedule: workSchedule as any,
              timezone: updateData.timezone || therapist.therapistProfile.timezone
            }
          });
          const duration = Date.now() - dbStart;
          logger.logDatabaseQuery('update', 'TherapistProfile', true, duration, therapistContext);

          logger.logBusinessEvent('therapist_availability_update', true, {
            fieldsUpdated: Object.keys(body)
          }, therapistContext);
          monitor.end(true);

          // Transform back to doctor availability format for response
          const doctorAvailability = AvailabilityTransformationService.transformWeeklyScheduleToDoctorAvailability(
            therapistId,
            workSchedule as any,
            updateData.timezone || therapist.therapistProfile.timezone
          );

          // Convert to snake_case for API response
          const responseData = toSnakeCase(doctorAvailability);

          const response = errorHandler.formatSuccessResponse(
            {
              message: "Therapist availability updated successfully",
              data: responseData
            },
            requestId,
            "Therapist availability updated successfully"
          );
          return withCorsHeaders(response);

        } catch (error: any) {
          monitor.endWithError(error);
          const response = errorHandler.handleDatabaseError('update', requestId, error, {
            operation: 'update_availability',
            ...therapistContext,
          });
          return withCorsHeaders(response);
        }
      }
    }

    // Handle therapist-specific availability routes
    const therapistAvailabilityMatch = path.match(/^\/therapists\/([^\/]+)\/availability$/);
    if (therapistAvailabilityMatch) {
      const therapistId = decodeURIComponent(therapistAvailabilityMatch[1]);
      const therapistContext = { ...logContext, therapistId };

      if (!validateDoctorId(therapistId)) {
        const response = errorHandler.handleValidationError(['Invalid therapistId format'], requestId, {
          operation: 'validate_therapist_id',
          ...therapistContext,
        });
        return withCorsHeaders(response);
      }

      // GET therapist availability
      if (method === "GET") {
        const monitor = new EnhancedPerformanceMonitor(logger, 'get_therapist_availability', therapistContext);

        logger.logBusinessEvent('therapist_availability_fetch_started', true, { therapistId }, therapistContext);

        try {
          const dbStart = Date.now();
          const therapist = await prisma.user.findUnique({
            where: { id: parseInt(therapistId) },
            include: { therapistProfile: true }
          });
          const duration = Date.now() - dbStart;
          logger.logDatabaseQuery('query', 'TherapistProfile', true, duration, therapistContext);

          if (!therapist || !therapist.therapistProfile) {
            monitor.end(false);
            const response = errorHandler.handleNotFoundError('Therapist', therapistId, requestId, {
              operation: 'get_availability',
              ...therapistContext,
            });
            return withCorsHeaders(response);
          }

          // Transform Prisma data to doctor availability format
          const weeklySchedule = therapist.therapistProfile.weeklySchedule as any || {};
          const doctorAvailability = AvailabilityTransformationService.transformWeeklyScheduleToDoctorAvailability(
            therapistId,
            weeklySchedule as any,
            therapist.therapistProfile.timezone
          );

          const filteredAvailabilities = [doctorAvailability];

          logger.logBusinessEvent('therapist_availability_fetch', true, {
            availabilityCount: filteredAvailabilities.length,
            source: 'Prisma'
          }, therapistContext);
          monitor.end(true, { availabilityCount: filteredAvailabilities.length });

          // Convert to snake_case for API response
          const responseData = filteredAvailabilities.map(item => toSnakeCase(item));

          const response = errorHandler.formatPaginatedResponse(
            responseData,
            responseData.length,
            requestId
          );
          return withCorsHeaders(response);

        } catch (error: any) {
          monitor.endWithError(error);
          const response = errorHandler.handleDatabaseError('query', requestId, error, {
            operation: 'get_availability',
            ...therapistContext,
          });
          return withCorsHeaders(response);
        }
      }

      // POST create therapist availability
      if (method === "POST") {
        const monitor = new EnhancedPerformanceMonitor(logger, 'create_therapist_availability', therapistContext);

        try {
          logger.info('Creating therapist availability', therapistContext);

          const body = event.body ? JSON.parse(event.body) : {};
          const requestData = { ...body, doctorId: therapistId };

          // Validate using the validation function
          const validationErrors = validateCreateRequest(requestData);
          if (validationErrors.length > 0) {
            const response = {
              statusCode: 400,
              body: JSON.stringify({
                success: false,
                error: { code: 'VALIDATION_ERROR', message: validationErrors.join('; ') },
                requestId
              })
            };
            return withCorsHeaders(response);
          }

          // Check if therapist exists
          const therapist = await prisma.user.findUnique({
            where: { id: parseInt(therapistId) },
            include: { therapistProfile: true }
          });

          if (!therapist || therapist.role !== 'therapist') {
            const response = {
              statusCode: 404,
              body: JSON.stringify({
                success: false,
                error: { code: 'NOT_FOUND', message: `Therapist ${therapistId} not found` },
                requestId
              })
            };
            return withCorsHeaders(response);
          }

          // Update therapist profile with workSchedule
          const dbStart = Date.now();
          await prisma.therapistProfile.update({
            where: { userId: parseInt(therapistId) },
            data: {
              weeklySchedule: requestData.workSchedule,
              timezone: requestData.timezone || 'UTC'
            }
          });
          const duration = Date.now() - dbStart;
          logger.logDatabaseQuery('update', 'TherapistProfile', true, duration, therapistContext);

          logger.info('Therapist availability created successfully', { ...therapistContext });
          monitor.end(true, { therapistId });

          // Transform to response format
          const doctorAvailability = AvailabilityTransformationService.transformWeeklyScheduleToDoctorAvailability(
            therapistId,
            requestData.workSchedule,
            requestData.timezone || 'UTC'
          );

          // Convert to snake_case for API response
          const responseData = toSnakeCase(doctorAvailability);

          const response = {
            statusCode: 201,
            body: JSON.stringify({
              success: true,
              data: responseData,
              message: "Therapist availability created successfully",
              requestId
            })
          };
          return withCorsHeaders(response);

        } catch (error: any) {
          logger.error('Error creating therapist availability', therapistContext, error);
          monitor.endWithError(error);
          const response = {
            statusCode: 500,
            body: JSON.stringify({
              success: false,
              error: {
                code: 'INTERNAL_SERVER_ERROR',
                message: 'An internal server error occurred'
              },
              requestId
            })
          };
          return withCorsHeaders(response);
        }
      }

      // PUT update therapist availability
      if (method === "PUT") {
        const monitor = new EnhancedPerformanceMonitor(logger, 'update_therapist_availability', therapistContext);

        const body = event.body ? JSON.parse(event.body) : {};
        const updateData: DoctorAvailabilityUpdateRequest = body;
        const validationErrors = validateUpdateRequest(updateData);

        if (validationErrors.length > 0) {
          monitor.end(false);
          const response = errorHandler.handleValidationError(validationErrors, requestId, {
            operation: 'update_availability',
            ...therapistContext,
          });
          return withCorsHeaders(response);
        }

        logger.logBusinessEvent('therapist_availability_update_started', true, {
          fieldsToUpdate: Object.keys(body)
        }, therapistContext);

        try {
          // Get current therapist profile
          const therapist = await prisma.user.findUnique({
            where: { id: parseInt(therapistId) },
            include: { therapistProfile: true }
          });

          if (!therapist || !therapist.therapistProfile) {
            monitor.end(false);
            const response = errorHandler.handleNotFoundError('Therapist', therapistId, requestId, {
              operation: 'update_availability',
              ...therapistContext,
            });
            return withCorsHeaders(response);
          }

          // Use provided workSchedule or keep existing
          const workSchedule = updateData.workSchedule || therapist.therapistProfile.weeklySchedule;

          // Update therapist profile
          const dbStart = Date.now();
          await prisma.therapistProfile.update({
            where: { userId: parseInt(therapistId) },
            data: {
              weeklySchedule: workSchedule as any,
              timezone: updateData.timezone || therapist.therapistProfile.timezone
            }
          });
          const duration = Date.now() - dbStart;
          logger.logDatabaseQuery('update', 'TherapistProfile', true, duration, therapistContext);

          logger.logBusinessEvent('therapist_availability_update', true, {
            fieldsUpdated: Object.keys(body)
          }, therapistContext);
          monitor.end(true);

          // Transform back to doctor availability format for response
          const doctorAvailability = AvailabilityTransformationService.transformWeeklyScheduleToDoctorAvailability(
            therapistId,
            workSchedule as any,
            updateData.timezone || therapist.therapistProfile.timezone
          );

          // Convert to snake_case for API response
          const responseData = toSnakeCase(doctorAvailability);

          const response = errorHandler.formatSuccessResponse(
            {
              message: "Therapist availability updated successfully",
              data: responseData
            },
            requestId,
            "Therapist availability updated successfully"
          );
          return withCorsHeaders(response);

        } catch (error: any) {
          monitor.endWithError(error);
          const response = errorHandler.handleDatabaseError('update', requestId, error, {
            operation: 'update_availability',
            ...therapistContext,
          });
          return withCorsHeaders(response);
        }
      }
    }

    logger.warn('Route not found', { ...logContext, operation: 'route_not_found' });
    const response = errorHandler.handleNotFoundError('Route', path, requestId, {
      operation: 'route_not_found',
      ...logContext,
    });
    return withCorsHeaders(response);

  } catch (err: any) {
    logger.error('Unhandled error in handler', { ...logContext, operation: 'unhandled_error' }, err);
    const response = errorHandler.handleInternalError(requestId, err, {
      operation: 'unhandled_error',
      ...logContext,
    });
    return withCorsHeaders(response);
  }
};

// Export handler with enhanced logging middleware
export const handler = async (event: any, _context: any) => {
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
