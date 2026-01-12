import { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from "aws-lambda";
import { createErrorHandler, withCorsHeaders } from "../../../shared/error-handling";
import { createEnhancedLogger, EnhancedPerformanceMonitor } from "../../../shared/logging";
import {
  DoctorAvailability,
  DoctorAvailabilityCreateRequest,
  DoctorAvailabilityUpdateRequest
} from "./types";
import {
  validateCreateRequest,
  validateUpdateRequest,
  validateDoctorId
} from "./validation";
import { AvailabilityService } from "../../../lib/availability-service";
import { AvailabilityTransformationService } from "../../../lib/availability-transformation-service";
import { getPrisma } from "../../../lib/prisma-service";

const SERVICE_NAME = 'therapist-availability';

const logger = createEnhancedLogger(SERVICE_NAME);
const errorHandler = createErrorHandler(SERVICE_NAME);
const availabilityService = new AvailabilityService();
const prisma = getPrisma();

// Log service initialization
logger.info('Therapist availability service initialized', {
  service: SERVICE_NAME,
  database: 'PostgreSQL via Prisma',
  operation: 'service_init',
});

/**
 * Transform doctor availability to weekly schedule format for therapist profile
 */
function transformAvailabilityToSchedule(availability: DoctorAvailability): any {
  return AvailabilityTransformationService.transformAvailabilityToWeeklySchedule(availability);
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

    // Create new doctor availability
    if (path === "/doctors/availability" && method === "POST") {
      const monitor = new EnhancedPerformanceMonitor(logger, 'create_doctor_availability', logContext);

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

      const doctorId = body.doctorId;
      const doctorContext = { ...logContext, doctorId };

      logger.logBusinessEvent('doctor_availability_creation_started', true, {
        isRecurring: body.isRecurring,
        specificDate: body.specificDate
      }, doctorContext);

      // Check if doctor exists
      const doctorValidation = await referentialIntegrityService.validateDoctorExists(doctorId, doctorContext);
      if (!doctorValidation.isValid || !doctorValidation.exists) {
        monitor.end(false);
        const response = errorHandler.handleNotFoundError('Doctor', doctorId, requestId, {
          operation: 'create_availability',
          ...doctorContext,
        });
        return withCorsHeaders(response);
      }

      // Check for duplicate availability
      const availabilityKey = body.isRecurring ? 'recurring' : body.specificDate;
      const duplicateCheck = await referentialIntegrityService.checkDuplicateAvailability(
        doctorId,
        availabilityKey,
        'availability',
        doctorContext
      );

      if (duplicateCheck.isDuplicate) {
        monitor.end(false);
        const response = errorHandler.handleDuplicateError(
          'Doctor availability',
          'doctor/date combination',
          requestId,
          {
            operation: 'create_availability',
            ...doctorContext,
          }
        );
        return withCorsHeaders(response);
      }

      // Generate availability ID
      const availabilityId = body.isRecurring
        ? `${doctorId}#recurring`
        : `${doctorId}#${body.specificDate}`;

      const now = new Date().toISOString();
      const availabilityContext = { ...doctorContext, availabilityId };

      const doctorAvailability: DoctorAvailability = {
        availabilityId,
        doctorId,
        availableDays: body.availableDays,
        workStartTime: body.workStartTime,
        workEndTime: body.workEndTime,
        timeSlots: body.timeSlots || [],
        timezone: body.timezone || 'UTC',
        isRecurring: body.isRecurring,
        specificDate: body.specificDate,
        createdAt: now
      };

      try {
        const putStart = Date.now();
        await (doc as any).send(new PutCommand({ TableName: getTableName('doctorAvailability'), Item: doctorAvailability }));
        const duration = Date.now() - putStart;
        logger.logDatabaseQuery('put', getTableName('doctorAvailability'), true, duration, availabilityContext);

        logger.logBusinessEvent('doctor_availability_creation', true, {
          availabilityId,
          isRecurring: body.isRecurring
        }, availabilityContext);
        monitor.end(true, { availabilityId });

        const response = errorHandler.formatSuccessResponse(
          {
            availabilityId,
            message: "Doctor availability created successfully",
            data: doctorAvailability
          },
          requestId,
          "Doctor availability created successfully"
        );
        response.statusCode = 201;
        return withCorsHeaders(response);

      } catch (error: any) {
        monitor.endWithError(error);
        const response = errorHandler.handleDatabaseError('create', requestId, error, {
          operation: 'create_availability',
          ...availabilityContext,
        });
        return withCorsHeaders(response);
      }
    }

    // Handle /doctors/availability/{doctorId} routes (matches CDK configuration)
    const availabilityForDoctorMatch = path.match(/^\/doctors\/availability\/([^\/]+)$/);
    if (availabilityForDoctorMatch) {
      const doctorId = decodeURIComponent(availabilityForDoctorMatch[1]);
      const doctorContext = { ...logContext, doctorId };

      if (!validateDoctorId(doctorId)) {
        const response = errorHandler.handleValidationError(['Invalid doctorId format'], requestId, {
          operation: 'validate_doctor_id',
          ...doctorContext,
        });
        return withCorsHeaders(response);
      }

      // GET doctor availability
      if (method === "GET") {
        const monitor = new EnhancedPerformanceMonitor(logger, 'get_availability_for_doctor', doctorContext);

        logger.logBusinessEvent('doctor_availability_fetch_started', true, { doctorId }, doctorContext);

        // Check if RDS is enabled for doctor-availability
        const useRds = featureFlagService.shouldUseRds('doctor-availability');
        
        if (useRds) {
          try {
            // Get availability from RDS via Prisma
            const availability = await availabilityService.getTherapistAvailability(parseInt(doctorId));
            
            if (availability) {
              // Transform to doctor availability format
              const filteredAvailabilities = [{
                availabilityId: `${doctorId}#recurring`,
                doctorId,
                availableDays: Object.keys(availability.weeklySchedule || {}),
                workStartTime: availability.weeklySchedule ? Object.values(availability.weeklySchedule)[0]?.startTime : '09:00 AM',
                workEndTime: availability.weeklySchedule ? Object.values(availability.weeklySchedule)[0]?.endTime : '05:00 PM',
                timezone: availability.timezone,
                isRecurring: true,
              }];

              logger.logBusinessEvent('doctor_availability_fetch', true, {
                availabilityCount: filteredAvailabilities.length,
                source: 'RDS'
              }, doctorContext);
              monitor.end(true, { availabilityCount: filteredAvailabilities.length });

              const response = errorHandler.formatPaginatedResponse(
                filteredAvailabilities,
                filteredAvailabilities.length,
                requestId
              );
              return withCorsHeaders(response);
            }
          } catch (error) {
            logger.warn('RDS lookup failed, falling back to DynamoDB', { ...doctorContext, error });
            // Fall through to DynamoDB
          }
        }

        let availabilities: DoctorAvailability[] = [];
        
        try {
          const queryStart = Date.now();
          const result = await (doc as any).send(new QueryCommand({
            TableName: getTableName('doctorAvailability'),
            IndexName: "available-slots-index",
            KeyConditionExpression: "doctorId = :doctorId",
            ExpressionAttributeValues: {
              ":doctorId": doctorId
            }
          }));
          const duration = Date.now() - queryStart;
          logger.logDatabaseQuery('query', getTableName('doctorAvailability'), true, duration, {
            ...doctorContext,
            itemCount: result.Items?.length
          });

          availabilities = (result.Items || []) as DoctorAvailability[];
        } catch (error: any) {
          logger.warn('Database query failed, returning empty result', { 
            ...doctorContext, 
            error: error.message,
            operation: 'get_availability_fallback'
          });
          
          // Return empty array instead of mock data for consistency
          availabilities = [];
        }

        // Return only essential availability fields (exclude specificDate and timeSlots)
        const filteredAvailabilities = availabilities.map(availability => ({
          availabilityId: availability.availabilityId,
          doctorId: availability.doctorId,
          availableDays: availability.availableDays,
          workStartTime: availability.workStartTime,
          workEndTime: availability.workEndTime,
          timezone: availability.timezone,
          isRecurring: availability.isRecurring,
          createdAt: availability.createdAt,
          updatedAt: availability.updatedAt
        }));

        logger.logBusinessEvent('doctor_availability_fetch', true, {
          availabilityCount: filteredAvailabilities.length
        }, doctorContext);
        monitor.end(true, { availabilityCount: filteredAvailabilities.length });

        const response = errorHandler.formatPaginatedResponse(
          filteredAvailabilities,
          filteredAvailabilities.length,
          requestId
        );
        return withCorsHeaders(response);
      }

      // PUT update doctor availability (for recurring availability)
      if (method === "PUT") {
        const monitor = new EnhancedPerformanceMonitor(logger, 'update_availability_for_doctor', doctorContext);

        const body = event.body ? JSON.parse(event.body) : {};
        const updateData: DoctorAvailabilityUpdateRequest = body;
        const validationErrors = validateUpdateRequest(updateData);

        if (validationErrors.length > 0) {
          monitor.end(false);
          const response = errorHandler.handleValidationError(validationErrors, requestId, {
            operation: 'update_availability_for_doctor',
            ...doctorContext,
          });
          return withCorsHeaders(response);
        }

        // For updates, we target the recurring availability
        const availabilityId = `${doctorId}#recurring`;
        const availabilityContext = { ...doctorContext, availabilityId };

        logger.logBusinessEvent('doctor_availability_update_started', true, {
          fieldsToUpdate: Object.keys(body)
        }, availabilityContext);

        // Check if RDS is enabled for doctor-availability
        const useRds = featureFlagService.shouldUseRds('doctor-availability');
        
        if (useRds) {
          try {
            // Update availability in RDS via Prisma
            const weeklySchedule = transformAvailabilityToSchedule({
              availableDays: updateData.availableDays || [],
              workStartTime: updateData.workStartTime || '09:00 AM',
              workEndTime: updateData.workEndTime || '05:00 PM',
            } as any);
            
            const updated = await availabilityService.setWeeklySchedule(parseInt(doctorId), weeklySchedule);
            
            if (updated) {
              logger.logBusinessEvent('doctor_availability_update', true, {
                fieldsUpdated: Object.keys(body),
                source: 'RDS'
              }, availabilityContext);
              monitor.end(true);

              const response = errorHandler.formatSuccessResponse(
                {
                  message: "Doctor availability updated successfully",
                  data: {
                    availabilityId,
                    doctorId,
                    availableDays: updateData.availableDays,
                    workStartTime: updateData.workStartTime,
                    workEndTime: updateData.workEndTime,
                    timezone: updateData.timezone || 'UTC',
                    isRecurring: true,
                  }
                },
                requestId,
                "Doctor availability updated successfully"
              );
              return withCorsHeaders(response);
            }
          } catch (error) {
            logger.warn('RDS update failed, falling back to DynamoDB', { ...availabilityContext, error });
            // Fall through to DynamoDB
          }
        }

        try {
          // Check if availability exists
          const existingResult = await (doc as any).send(new GetCommand({
            TableName: getTableName('doctorAvailability'),
            Key: { availabilityId }
          }));

          if (!existingResult.Item) {
            monitor.end(false);
            const response = errorHandler.handleNotFoundError('Doctor availability', availabilityId, requestId, {
              operation: 'update_availability_for_doctor',
              ...availabilityContext,
            });
            return withCorsHeaders(response);
          }

          const existingAvailability = existingResult.Item as DoctorAvailability;

          // Build update expression
          const expressions = [];
          const attrVals: any = {};
          const attrNames: any = {};
          let i = 0;

          for (const [key, value] of Object.entries(updateData)) {
            if (value !== undefined) {
              i++;
              const nameKey = `#n${i}`;
              const valKey = `:v${i}`;
              expressions.push(`${nameKey} = ${valKey}`);
              attrNames[nameKey] = key;
              attrVals[valKey] = value;
            }
          }

          if (expressions.length === 0) {
            monitor.end(false);
            const response = errorHandler.handleValidationError(['No fields to update'], requestId, {
              operation: 'update_availability_for_doctor',
              ...availabilityContext,
            });
            return withCorsHeaders(response);
          }

          // Add updatedAt timestamp
          i++;
          expressions.push(`#n${i} = :v${i}`);
          attrNames[`#n${i}`] = "updatedAt";
          attrVals[`:v${i}`] = new Date().toISOString();

          const updateExpr = "SET " + expressions.join(", ");

          const dbStart = Date.now();
          const updateResult = await (doc as any).send(new UpdateCommand({
            TableName: getTableName('doctorAvailability'),
            Key: { availabilityId },
            UpdateExpression: updateExpr,
            ExpressionAttributeNames: attrNames,
            ExpressionAttributeValues: attrVals,
            ReturnValues: "ALL_NEW"
          }));
          const duration = Date.now() - dbStart;
          logger.logDatabaseQuery('update', getTableName('doctorAvailability'), true, duration, availabilityContext);

          logger.logBusinessEvent('doctor_availability_update', true, {
            fieldsUpdated: Object.keys(body)
          }, availabilityContext);
          monitor.end(true);

          const response = errorHandler.formatSuccessResponse(
            {
              message: "Doctor availability updated successfully",
              data: updateResult.Attributes
            },
            requestId,
            "Doctor availability updated successfully"
          );
          return withCorsHeaders(response);

        } catch (error: any) {
          monitor.endWithError(error);
          const response = errorHandler.handleDatabaseError('update', requestId, error, {
            operation: 'update_availability_for_doctor',
            ...availabilityContext,
          });
          return withCorsHeaders(response);
        }
      }
    }

    // Handle doctor-specific availability routes
    const doctorAvailabilityMatch = path.match(/^\/doctors\/([^\/]+)\/availability$/);
    if (doctorAvailabilityMatch) {
      const doctorId = decodeURIComponent(doctorAvailabilityMatch[1]);
      const doctorContext = { ...logContext, doctorId };

      if (!validateDoctorId(doctorId)) {
        const response = errorHandler.handleValidationError(['Invalid doctorId format'], requestId, {
          operation: 'validate_doctor_id',
          ...doctorContext,
        });
        return withCorsHeaders(response);
      }

      // Get doctor availability
      if (method === "GET") {
        const monitor = new EnhancedPerformanceMonitor(logger, 'get_doctor_availability', doctorContext);

        logger.logBusinessEvent('doctor_availability_fetch_started', true, { doctorId }, doctorContext);

        // Check if RDS is enabled for doctor-availability
        const useRds = featureFlagService.shouldUseRds('doctor-availability');
        
        if (useRds) {
          try {
            // Get availability from RDS via Prisma
            const availability = await availabilityService.getTherapistAvailability(parseInt(doctorId));
            
            if (availability) {
              // Transform to doctor availability format
              const filteredAvailabilities = [{
                availabilityId: `${doctorId}#recurring`,
                doctorId,
                availableDays: Object.keys(availability.weeklySchedule || {}),
                workStartTime: availability.weeklySchedule ? Object.values(availability.weeklySchedule)[0]?.startTime : '09:00 AM',
                workEndTime: availability.weeklySchedule ? Object.values(availability.weeklySchedule)[0]?.endTime : '05:00 PM',
                timezone: availability.timezone,
                isRecurring: true,
              }];

              logger.logBusinessEvent('doctor_availability_fetch', true, {
                availabilityCount: filteredAvailabilities.length,
                source: 'RDS'
              }, doctorContext);
              monitor.end(true, { availabilityCount: filteredAvailabilities.length });

              const response = errorHandler.formatPaginatedResponse(
                filteredAvailabilities,
                filteredAvailabilities.length,
                requestId
              );
              return withCorsHeaders(response);
            }
          } catch (error) {
            logger.warn('RDS lookup failed, falling back to DynamoDB', { ...doctorContext, error });
            // Fall through to DynamoDB
          }
        }

        let availabilities: DoctorAvailability[] = [];
        
        try {
          const queryStart = Date.now();
          const result = await (doc as any).send(new QueryCommand({
            TableName: getTableName('doctorAvailability'),
            IndexName: "available-slots-index",
            KeyConditionExpression: "doctorId = :doctorId",
            ExpressionAttributeValues: {
              ":doctorId": doctorId
            }
          }));
          const duration = Date.now() - queryStart;
          logger.logDatabaseQuery('query', getTableName('doctorAvailability'), true, duration, {
            ...doctorContext,
            itemCount: result.Items?.length
          });

          availabilities = (result.Items || []) as DoctorAvailability[];
        } catch (error: any) {
          logger.warn('Database query failed, returning empty result', { 
            ...doctorContext, 
            error: error.message,
            operation: 'get_availability_fallback'
          });
          
          // Return empty array instead of mock data for consistency
          availabilities = [];
        }

        // Return only essential availability fields (exclude specificDate and timeSlots)
        const filteredAvailabilities = availabilities.map(availability => ({
          availabilityId: availability.availabilityId,
          doctorId: availability.doctorId,
          availableDays: availability.availableDays,
          workStartTime: availability.workStartTime,
          workEndTime: availability.workEndTime,
          timezone: availability.timezone,
          isRecurring: availability.isRecurring,
          createdAt: availability.createdAt,
          updatedAt: availability.updatedAt
        }));

        logger.logBusinessEvent('doctor_availability_fetch', true, {
          availabilityCount: filteredAvailabilities.length
        }, doctorContext);
        monitor.end(true, { availabilityCount: filteredAvailabilities.length });

        const response = errorHandler.formatPaginatedResponse(
          filteredAvailabilities,
          filteredAvailabilities.length,
          requestId
        );
        return withCorsHeaders(response);
      }

      // Create doctor availability (alternative route pattern)
      if (method === "POST") {
        const monitor = new EnhancedPerformanceMonitor(logger, 'create_doctor_availability', doctorContext);
        
        try {
          logger.info('Creating doctor availability', doctorContext);
          
          const body = event.body ? JSON.parse(event.body) : {};
          const requestData = { ...body, doctorId };
          
          // Basic validation
          if (!requestData.availableDays || !Array.isArray(requestData.availableDays) || requestData.availableDays.length === 0) {
            const response = {
              statusCode: 400,
              body: JSON.stringify({
                success: false,
                error: { code: 'VALIDATION_ERROR', message: 'availableDays is required and must be a non-empty array' },
                requestId
              })
            };
            return withCorsHeaders(response);
          }

          if (!requestData.workStartTime || !requestData.workEndTime) {
            const response = {
              statusCode: 400,
              body: JSON.stringify({
                success: false,
                error: { code: 'VALIDATION_ERROR', message: 'workStartTime and workEndTime are required' },
                requestId
              })
            };
            return withCorsHeaders(response);
          }

          const availabilityId = `${doctorId}#recurring`;
          const now = new Date().toISOString();

          const doctorAvailability = {
            availabilityId,
            doctorId,
            availableDays: requestData.availableDays,
            workStartTime: requestData.workStartTime,
            workEndTime: requestData.workEndTime,
            timezone: requestData.timezone || 'UTC',
            isRecurring: true,
            timeSlots: requestData.timeSlots || [],
            createdAt: now
          };

          // Check if RDS is enabled for doctor-availability
          const useRds = featureFlagService.shouldUseRds('doctor-availability');
          
          if (useRds) {
            try {
              // Create availability in RDS via Prisma
              const weeklySchedule = transformAvailabilityToSchedule(doctorAvailability);
              await availabilityService.setWeeklySchedule(parseInt(doctorId), weeklySchedule);
              
              logger.info('Doctor availability created in RDS', { ...doctorContext, availabilityId });
              monitor.end(true, { availabilityId });

              const response = {
                statusCode: 201,
                body: JSON.stringify({
                  success: true,
                  data: doctorAvailability,
                  message: "Doctor availability created successfully",
                  requestId
                })
              };
              return withCorsHeaders(response);
            } catch (error) {
              logger.warn('RDS creation failed, falling back to DynamoDB', { ...doctorContext, error });
              // Fall through to DynamoDB
            }
          }

          logger.info('Saving availability to DynamoDB', { ...doctorContext, availabilityId });
          
          // Convert boolean to string for DynamoDB compatibility
          const dbItem = {
            ...doctorAvailability,
            isRecurring: doctorAvailability.isRecurring.toString()
          };
          
          await (doc as any).send(new PutCommand({
            TableName: getTableName('doctorAvailability'),
            Item: dbItem
          }));

          logger.info('Doctor availability created successfully', { ...doctorContext, availabilityId });
          monitor.end(true, { availabilityId });

          const response = {
            statusCode: 201,
            body: JSON.stringify({
              success: true,
              data: doctorAvailability,
              message: "Doctor availability created successfully",
              requestId
            })
          };
          return withCorsHeaders(response);
          
        } catch (error: any) {
          logger.error('Error creating doctor availability', doctorContext, error);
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

      // Update doctor availability (for recurring availability)
      if (method === "PUT") {
        const monitor = new EnhancedPerformanceMonitor(logger, 'update_doctor_availability', doctorContext);

        const body = event.body ? JSON.parse(event.body) : {};
        const updateData: DoctorAvailabilityUpdateRequest = body;
        const validationErrors = validateUpdateRequest(updateData);

        if (validationErrors.length > 0) {
          monitor.end(false);
          const response = errorHandler.handleValidationError(validationErrors, requestId, {
            operation: 'update_availability',
            ...doctorContext,
          });
          return withCorsHeaders(response);
        }

        // For updates, we target the recurring availability
        const availabilityId = `${doctorId}#recurring`;
        const availabilityContext = { ...doctorContext, availabilityId };

        logger.logBusinessEvent('doctor_availability_update_started', true, {
          fieldsToUpdate: Object.keys(body)
        }, availabilityContext);

        // Check if RDS is enabled for doctor-availability
        const useRds = featureFlagService.shouldUseRds('doctor-availability');
        
        if (useRds) {
          try {
            // Update availability in RDS via Prisma
            const weeklySchedule = transformAvailabilityToSchedule({
              availableDays: updateData.availableDays || [],
              workStartTime: updateData.workStartTime || '09:00 AM',
              workEndTime: updateData.workEndTime || '05:00 PM',
            } as any);
            
            const updated = await availabilityService.setWeeklySchedule(parseInt(doctorId), weeklySchedule);
            
            if (updated) {
              logger.logBusinessEvent('doctor_availability_update', true, {
                fieldsUpdated: Object.keys(body),
                source: 'RDS'
              }, availabilityContext);
              monitor.end(true);

              const response = errorHandler.formatSuccessResponse(
                {
                  message: "Doctor availability updated successfully",
                  data: {
                    availabilityId,
                    doctorId,
                    availableDays: updateData.availableDays,
                    workStartTime: updateData.workStartTime,
                    workEndTime: updateData.workEndTime,
                    timezone: updateData.timezone || 'UTC',
                    isRecurring: true,
                  }
                },
                requestId,
                "Doctor availability updated successfully"
              );
              return withCorsHeaders(response);
            }
          } catch (error) {
            logger.warn('RDS update failed, falling back to DynamoDB', { ...availabilityContext, error });
            // Fall through to DynamoDB
          }
        }

        try {
          // Check if availability exists
          const existingResult = await (doc as any).send(new GetCommand({
            TableName: getTableName('doctorAvailability'),
            Key: { availabilityId }
          }));

          if (!existingResult.Item) {
            monitor.end(false);
            const response = errorHandler.handleNotFoundError('Doctor availability', availabilityId, requestId, {
              operation: 'update_availability',
              ...availabilityContext,
            });
            return withCorsHeaders(response);
          }

          const existingAvailability = existingResult.Item as DoctorAvailability;

          // Build update expression
          const expressions = [];
          const attrVals: any = {};
          const attrNames: any = {};
          let i = 0;

          for (const [key, value] of Object.entries(updateData)) {
            if (value !== undefined) {
              i++;
              const nameKey = `#n${i}`;
              const valKey = `:v${i}`;
              expressions.push(`${nameKey} = ${valKey}`);
              attrNames[nameKey] = key;
              attrVals[valKey] = value;
            }
          }

          if (expressions.length === 0) {
            monitor.end(false);
            const response = errorHandler.handleValidationError(['No fields to update'], requestId, {
              operation: 'update_availability',
              ...availabilityContext,
            });
            return withCorsHeaders(response);
          }

          // Add updatedAt timestamp
          i++;
          expressions.push(`#n${i} = :v${i}`);
          attrNames[`#n${i}`] = "updatedAt";
          attrVals[`:v${i}`] = new Date().toISOString();

          const updateExpr = "SET " + expressions.join(", ");

          const dbStart = Date.now();
          const updateResult = await (doc as any).send(new UpdateCommand({
            TableName: getTableName('doctorAvailability'),
            Key: { availabilityId },
            UpdateExpression: updateExpr,
            ExpressionAttributeNames: attrNames,
            ExpressionAttributeValues: attrVals,
            ReturnValues: "ALL_NEW"
          }));
          const duration = Date.now() - dbStart;
          logger.logDatabaseQuery('update', getTableName('doctorAvailability'), true, duration, availabilityContext);

          logger.logBusinessEvent('doctor_availability_update', true, {
            fieldsUpdated: Object.keys(body)
          }, availabilityContext);
          monitor.end(true);

          const response = errorHandler.formatSuccessResponse(
            {
              message: "Doctor availability updated successfully",
              data: updateResult.Attributes
            },
            requestId,
            "Doctor availability updated successfully"
          );
          return withCorsHeaders(response);

        } catch (error: any) {
          monitor.endWithError(error);
          const response = errorHandler.handleDatabaseError('update', requestId, error, {
            operation: 'update_availability',
            ...availabilityContext,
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
