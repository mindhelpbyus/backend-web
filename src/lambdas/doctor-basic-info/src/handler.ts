import { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from "aws-lambda";
import {
  PutCommand,
  GetCommand,
  ScanCommand,
  UpdateCommand,
  DeleteCommand
} from "@aws-sdk/lib-dynamodb";
import { v4 as uuidv4 } from "uuid";
import {
  DoctorBasicInfo,
  DoctorBasicInfoCreateRequest,
  DoctorBasicInfoUpdateRequest,
  PaginationParams,
  PaginatedResponse
} from "./types";
// Use shared infrastructure components for configuration and error handling
import { getTableName } from "../../../shared/config";
import { createErrorHandler, withCorsHeaders } from "../../../shared/error-handling";
import { validateCreateRequest, validateUpdateRequest } from "./validation";
import { createLogger, withLogging, PerformanceMonitor } from "../../../shared/logger";

// Use local DynamoDB client to avoid version conflicts
import { getDynamoDBClient } from "./config";
import { ReferentialIntegrityService } from "./referential-integrity";

const SERVICE_NAME = 'doctor-basic-info';

const doc = getDynamoDBClient();
const logger = createLogger(SERVICE_NAME);
const errorHandler = createErrorHandler(SERVICE_NAME);
const referentialIntegrityService = new ReferentialIntegrityService();

// Ensure DynamoDB is using local endpoint in test environment
if (process.env.DYNAMODB_ENDPOINT) {
  logger.info("Using local DynamoDB endpoint", { endpoint: process.env.DYNAMODB_ENDPOINT });
}

function jsonResponse(statusCode: number, body: string): APIGatewayProxyResultV2 {
  return withCorsHeaders({
    statusCode,
    body
  });
}

const handlerImpl = async (event: any): Promise<APIGatewayProxyResultV2> => {
  // Handle both API Gateway v1 and v2 event formats
  const path = event.rawPath || event.path || (event.requestContext as any).http?.path || "/";
  const method = event.httpMethod || (event.requestContext as any).http?.method || event.requestContext?.http?.method;
  const requestId = (event.requestContext as any).requestId || event.requestContext?.requestId;

  const logContext = {
    requestId,
    path,
    method,
    userAgent: event.headers?.['user-agent'],
    ip: event.requestContext?.http?.sourceIp
  };

  try {
    // Handle CORS preflight requests
    if (method === "OPTIONS") {
      return jsonResponse(200, JSON.stringify({ message: "CORS preflight" }));
    }

    // Create new doctor basic info
    if (path === "/doctors/basic" && method === "POST") {
      const monitor = new PerformanceMonitor(logger, 'create_doctor_basic_info', logContext);

      const body = event.body ? JSON.parse(event.body) : {};
      const validationErrors = validateCreateRequest(body);
      const validationResult = {
        isValid: validationErrors.length === 0,
        errors: validationErrors
      };

      if (!validationResult.isValid) {
        logger.logValidationError(validationResult.errors, logContext);
        monitor.end(false);
        const errorResponse = errorHandler.handleValidationError(validationResult.errors, requestId, {
          operation: 'create_doctor_basic_info',
          ...logContext
        });
        return jsonResponse(errorResponse.statusCode, errorResponse.body);
      }

      logger.info('Processing doctor basic info creation request', {
        ...logContext,
        name: body.name,
        location: body.location
      });

      // Check for duplicate doctor in same location
      const isDuplicate = await referentialIntegrityService.checkDuplicateDoctor(
        body.name,
        body.location
      );

      if (isDuplicate) {
        logger.warn('Doctor creation attempt with duplicate name/location', {
          ...logContext,
          name: body.name,
          location: body.location
        });
        monitor.end(false);
        const errorResponse = errorHandler.handleDuplicateError(
          'Doctor',
          'name/location combination',
          requestId,
          {
            operation: 'create_doctor_basic_info',
            ...logContext
          }
        );
        return jsonResponse(errorResponse.statusCode, errorResponse.body);
      }

      const doctorId = uuidv4();
      const now = new Date().toISOString();
      const doctorContext = { ...logContext, doctorId };

      const doctorBasicInfo: DoctorBasicInfo = {
        doctorId,
        name: body.name,
        title: body.title,
        location: body.location,
        rating: body.rating,
        yearsExperience: body.yearsExperience,
        imagePath: body.imagePath,
        gender: body.gender,
        language: body.language,
        createdAt: now,
        isActive: true
      };

      const putStart = Date.now();
      await doc.send(new PutCommand({
        TableName: getTableName('doctorBasicInfo'),
        Item: doctorBasicInfo
      }));
      logger.logDatabaseOperation('put', getTableName('doctorBasicInfo'), true, Date.now() - putStart, doctorContext);

      logger.logBusinessLogic('doctor_basic_info_creation', true, {
        doctorId,
        name: body.name,
        location: body.location
      }, doctorContext);
      monitor.end(true, { doctorId });

      const successResponse = errorHandler.createSuccessResponse(
        doctorBasicInfo,
        requestId,
        "Doctor basic info created successfully"
      );

      return jsonResponse(201, JSON.stringify(successResponse));
    }

    // Get all doctors basic info with pagination
    if (path === "/doctors/basic" && method === "GET") {
      const monitor = new PerformanceMonitor(logger, 'get_doctors_basic_info', logContext);

      const queryParams = event.queryStringParameters || {};

      // Validate pagination parameters
      const paginationErrors: string[] = [];
      if (queryParams.limit !== undefined) {
        const limit = parseInt(queryParams.limit);
        if (isNaN(limit) || limit < 1 || limit > 100) {
          paginationErrors.push('Limit must be a number between 1 and 100');
        }
      }
      const paginationValidation = {
        isValid: paginationErrors.length === 0,
        errors: paginationErrors
      };
      if (!paginationValidation.isValid) {
        logger.logValidationError(paginationValidation.errors, logContext);
        monitor.end(false);
        const errorResponse = errorHandler.handleValidationError(
          paginationValidation.errors,
          requestId,
          {
            operation: 'get_doctors_basic_info',
            ...logContext
          }
        );
        return jsonResponse(errorResponse.statusCode, errorResponse.body);
      }

      const limit = parseInt(queryParams.limit || "20");
      const lastEvaluatedKey = queryParams.lastEvaluatedKey;

      logger.info('Fetching doctors basic info list', {
        ...logContext,
        limit,
        hasLastKey: !!lastEvaluatedKey
      });

      const scanParams: any = {
        TableName: getTableName('doctorBasicInfo'),
        Limit: Math.min(limit, 100) // Cap at 100 items per request
      };

      if (lastEvaluatedKey) {
        try {
          scanParams.ExclusiveStartKey = JSON.parse(decodeURIComponent(lastEvaluatedKey));
        } catch (error) {
          logger.logValidationError(['Invalid lastEvaluatedKey format'], logContext);
          monitor.end(false);
          const errorResponse = errorHandler.handleValidationError(
            ['Invalid lastEvaluatedKey format'],
            requestId,
            {
              operation: 'get_doctors_basic_info',
              ...logContext
            }
          );
          return jsonResponse(errorResponse.statusCode, errorResponse.body);
        }
      }

      const dbStart = Date.now();
      const result = await doc.send(new ScanCommand(scanParams));
      logger.logDatabaseOperation('scan', getTableName('doctorBasicInfo'), true, Date.now() - dbStart, {
        ...logContext,
        itemCount: result.Items?.length
      });

      const items = (result.Items || []) as DoctorBasicInfo[];
      const count = result.Items?.length || 0;
      const lastKey = result.LastEvaluatedKey ?
        encodeURIComponent(JSON.stringify(result.LastEvaluatedKey)) :
        undefined;

      monitor.end(true, { itemCount: count });

      const paginatedResponse = errorHandler.formatPaginatedResponse(
        items,
        count,
        requestId,
        undefined,
        lastKey
      );

      return jsonResponse(paginatedResponse.statusCode, paginatedResponse.body);
    }

    // Handle doctor-specific routes
    const doctorIdMatch = path.match(/^\/doctors\/basic\/([^\/]+)$/);
    if (doctorIdMatch) {
      const doctorId = decodeURIComponent(doctorIdMatch[1]);
      const doctorContext = { ...logContext, doctorId };

      // Get specific doctor basic info
      if (method === "GET") {
        const monitor = new PerformanceMonitor(logger, 'get_doctor_basic_info', doctorContext);

        logger.info('Fetching doctor basic info', doctorContext);

        const dbStart = Date.now();
        const result = await doc.send(new GetCommand({
          TableName: getTableName('doctorBasicInfo'),
          Key: { doctorId }
        }));
        logger.logDatabaseOperation('get', getTableName('doctorBasicInfo'), true, Date.now() - dbStart, doctorContext);

        if (!result.Item) {
          logger.warn('Doctor basic info not found', doctorContext);
          monitor.end(false);
          const errorResponse = errorHandler.handleNotFoundError(
            'Doctor',
            doctorId,
            requestId,
            {
              operation: 'get_doctor_basic_info',
              ...doctorContext
            }
          );
          return jsonResponse(errorResponse.statusCode, errorResponse.body);
        }

        monitor.end(true);
        const successResponse = errorHandler.formatSuccessResponse(
          result.Item,
          requestId
        );
        return jsonResponse(successResponse.statusCode, successResponse.body);
      }

      // Update doctor basic info
      if (method === "PUT") {
        const monitor = new PerformanceMonitor(logger, 'update_doctor_basic_info', doctorContext);

        const body = event.body ? JSON.parse(event.body) : {};
        const updateData: DoctorBasicInfoUpdateRequest = body;
        const validationErrors = validateUpdateRequest(updateData);
        const validationResult = {
          isValid: validationErrors.length === 0,
          errors: validationErrors
        };

        if (!validationResult.isValid) {
          logger.logValidationError(validationResult.errors, doctorContext);
          monitor.end(false);
          const errorResponse = errorHandler.handleValidationError(
            validationResult.errors,
            requestId,
            {
              operation: 'update_doctor_basic_info',
              ...doctorContext
            }
          );
          return jsonResponse(errorResponse.statusCode, errorResponse.body);
        }

        logger.info('Updating doctor basic info', {
          ...doctorContext,
          fieldsToUpdate: Object.keys(body)
        });

        // Check if doctor exists first
        const existingResult = await doc.send(new GetCommand({
          TableName: getTableName('doctorBasicInfo'),
          Key: { doctorId }
        }));

        if (!existingResult.Item) {
          logger.warn('Attempted to update non-existent doctor', doctorContext);
          monitor.end(false);
          const errorResponse = errorHandler.handleNotFoundError(
            'Doctor',
            doctorId,
            requestId,
            {
              operation: 'update_doctor_basic_info',
              ...doctorContext
            }
          );
          return jsonResponse(errorResponse.statusCode, errorResponse.body);
        }

        // Check for duplicate if name or location is being updated
        if (updateData.name || updateData.location) {
          const currentDoctor = existingResult.Item as DoctorBasicInfo;
          const newName = updateData.name || currentDoctor.name;
          const newLocation = updateData.location || currentDoctor.location;

          const isDuplicate = await referentialIntegrityService.checkDuplicateDoctor(
            newName,
            newLocation,
            doctorId
          );

          if (isDuplicate) {
            logger.warn('Doctor update attempt would create duplicate name/location', {
              ...doctorContext,
              name: newName,
              location: newLocation
            });
            monitor.end(false);
            const errorResponse = errorHandler.handleDuplicateError(
              'Doctor',
              'name/location combination',
              requestId,
              {
                operation: 'update_doctor_basic_info',
                ...doctorContext
              }
            );
            return jsonResponse(errorResponse.statusCode, errorResponse.body);
          }
        }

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
          logger.logValidationError(['no fields to update'], doctorContext);
          monitor.end(false);
          const errorResponse = errorHandler.handleValidationError(
            ['No fields to update'],
            requestId,
            {
              operation: 'update_doctor_basic_info',
              ...doctorContext
            }
          );
          return jsonResponse(errorResponse.statusCode, errorResponse.body);
        }

        // Add updatedAt timestamp
        i++;
        expressions.push(`#n${i} = :v${i}`);
        attrNames[`#n${i}`] = "updatedAt";
        attrVals[`:v${i}`] = new Date().toISOString();

        const updateExpr = "SET " + expressions.join(", ");

        const dbStart = Date.now();
        const updateResult = await doc.send(new UpdateCommand({
          TableName: getTableName('doctorBasicInfo'),
          Key: { doctorId },
          UpdateExpression: updateExpr,
          ExpressionAttributeNames: attrNames,
          ExpressionAttributeValues: attrVals,
          ReturnValues: "ALL_NEW"
        }));
        logger.logDatabaseOperation('update', getTableName('doctorBasicInfo'), true, Date.now() - dbStart, doctorContext);

        logger.logBusinessLogic('doctor_basic_info_update', true, {
          fieldsUpdated: Object.keys(body)
        }, doctorContext);
        monitor.end(true);

        const successResponse = errorHandler.formatSuccessResponse(
          updateResult.Attributes,
          requestId,
          "Doctor basic info updated successfully"
        );

        return jsonResponse(successResponse.statusCode, successResponse.body);
      }

      // Delete doctor basic info
      if (method === "DELETE") {
        const monitor = new PerformanceMonitor(logger, 'delete_doctor_basic_info', doctorContext);

        logger.info('Deleting doctor basic info', doctorContext);

        // Check if doctor exists first
        const existingResult = await doc.send(new GetCommand({
          TableName: getTableName('doctorBasicInfo'),
          Key: { doctorId }
        }));

        if (!existingResult.Item) {
          logger.warn('Attempted to delete non-existent doctor', doctorContext);
          monitor.end(false);
          const errorResponse = errorHandler.handleNotFoundError(
            'Doctor',
            doctorId,
            requestId,
            {
              operation: 'delete_doctor_basic_info',
              ...doctorContext
            }
          );
          return jsonResponse(errorResponse.statusCode, errorResponse.body);
        }

        // Validate referential integrity before deletion
        const integrityCheck = await referentialIntegrityService.validateDoctorDeletion(doctorId);

        if (!integrityCheck.canDelete) {
          logger.warn('Doctor deletion blocked by referential integrity', {
            ...doctorContext,
            relatedTables: integrityCheck.relatedTables
          });
          monitor.end(false);
          const errorResponse = errorHandler.handleReferentialIntegrityError(
            'Doctor',
            doctorId,
            integrityCheck.relatedTables,
            requestId,
            {
              operation: 'delete_doctor_basic_info',
              ...doctorContext
            }
          );
          return jsonResponse(errorResponse.statusCode, errorResponse.body);
        }

        const dbStart = Date.now();
        await doc.send(new DeleteCommand({
          TableName: getTableName('doctorBasicInfo'),
          Key: { doctorId }
        }));
        logger.logDatabaseOperation('delete', getTableName('doctorBasicInfo'), true, Date.now() - dbStart, doctorContext);

        logger.logBusinessLogic('doctor_basic_info_deletion', true, {}, doctorContext);
        monitor.end(true);

        const successResponse = errorHandler.formatSuccessResponse(
          { doctorId },
          requestId,
          "Doctor basic info deleted successfully"
        );

        return jsonResponse(successResponse.statusCode, successResponse.body);
      }
    }

    logger.warn('Route not found', logContext);
    const errorResponse = errorHandler.handleNotFoundError(
      'Route',
      path,
      requestId,
      {
        operation: 'route_handler',
        ...logContext
      }
    );
    return jsonResponse(errorResponse.statusCode, errorResponse.body);

  } catch (err: any) {
    logger.error('Unhandled error in handler', logContext, err);

    // Use shared error handler for consistent error responses
    const errorResponse = errorHandler.handleInternalError(
      requestId,
      err,
      {
        operation: 'handler_error',
        ...logContext
      }
    );

    return jsonResponse(errorResponse.statusCode, errorResponse.body);
  }
};

// Export handler with logging middleware
export const handler = withLogging(handlerImpl, logger);
