import { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from "aws-lambda";
import {
  PutCommand,
  GetCommand,
  ScanCommand,
  UpdateCommand,
  DeleteCommand
} from "@aws-sdk/lib-dynamodb";
import { getDynamoDBClient } from "./config";
import { v4 as uuidv4 } from "uuid";
import { 
  DoctorBasicInfo, 
  DoctorBasicInfoCreateRequest, 
  DoctorBasicInfoUpdateRequest,
  PaginationParams,
  PaginatedResponse
} from "./types";
import { validateCreateRequest, validateUpdateRequest } from "./validation";
import { ReferentialIntegrityService } from "./referential-integrity";
import { ErrorHandler } from "./error-handler";
import { createLogger, withLogging, PerformanceMonitor } from "../../../shared/logger";

const TABLE = process.env.DOCTOR_BASIC_INFO_TABLE || "DoctorBasicInfoTable";

const doc = getDynamoDBClient();
const logger = createLogger(process.env.SERVICE_NAME || 'doctor-basic-info');
const referentialIntegrityService = new ReferentialIntegrityService();

// Ensure DynamoDB is using local endpoint in test environment
if (process.env.DYNAMODB_ENDPOINT) {
  logger.info("Using local DynamoDB endpoint", { endpoint: process.env.DYNAMODB_ENDPOINT });
}

function jsonResponse(statusCode: number, body: any): APIGatewayProxyResultV2 {
  return {
    statusCode,
    headers: { 
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "Content-Type,Authorization",
      "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS"
    },
    body: JSON.stringify(body)
  };
}

const handlerImpl = async (event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> => {
  const path = event.rawPath || (event.requestContext as any).http?.path || "/";
  const method = (event.requestContext as any).http?.method || event.requestContext?.http?.method;
  const requestId = (event.requestContext as any).requestId;
  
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
      return jsonResponse(200, { message: "CORS preflight" });
    }

    // Create new doctor basic info
    if (path === "/doctors/basic" && method === "POST") {
      const monitor = new PerformanceMonitor(logger, 'create_doctor_basic_info', logContext);
      
      const body = event.body ? JSON.parse(event.body) : {};
      const validationErrors = validateCreateRequest(body);
      
      if (validationErrors.length > 0) {
        logger.logValidationError(validationErrors, logContext);
        monitor.end(false);
        return jsonResponse(400, ErrorHandler.handleValidationError(validationErrors, requestId));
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
        return jsonResponse(409, ErrorHandler.handleDuplicateError(
          'Doctor', 
          'name/location combination', 
          requestId
        ));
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
        createdAt: now,
        isActive: true
      };
      
      const putStart = Date.now();
      await doc.send(new PutCommand({ TableName: TABLE, Item: doctorBasicInfo }));
      logger.logDatabaseOperation('put', TABLE, true, Date.now() - putStart, doctorContext);
      
      logger.logBusinessLogic('doctor_basic_info_creation', true, { 
        doctorId, 
        name: body.name, 
        location: body.location 
      }, doctorContext);
      monitor.end(true, { doctorId });
      
      return jsonResponse(201, { 
        doctorId, 
        message: "Doctor basic info created successfully",
        data: doctorBasicInfo
      });
    }

    // Get all doctors basic info with pagination
    if (path === "/doctors/basic" && method === "GET") {
      const monitor = new PerformanceMonitor(logger, 'get_doctors_basic_info', logContext);
      
      const queryParams = event.queryStringParameters || {};
      const limit = parseInt(queryParams.limit || "20");
      const lastEvaluatedKey = queryParams.lastEvaluatedKey;
      
      logger.info('Fetching doctors basic info list', { 
        ...logContext, 
        limit,
        hasLastKey: !!lastEvaluatedKey 
      });
      
      const scanParams: any = {
        TableName: TABLE,
        Limit: Math.min(limit, 100) // Cap at 100 items per request
      };
      
      if (lastEvaluatedKey) {
        try {
          scanParams.ExclusiveStartKey = JSON.parse(decodeURIComponent(lastEvaluatedKey));
        } catch (error) {
          logger.logValidationError(['Invalid lastEvaluatedKey format'], logContext);
          monitor.end(false);
          return jsonResponse(400, { message: "Invalid pagination key" });
        }
      }
      
      const dbStart = Date.now();
      const result = await doc.send(new ScanCommand(scanParams));
      logger.logDatabaseOperation('scan', TABLE, true, Date.now() - dbStart, { 
        ...logContext, 
        itemCount: result.Items?.length 
      });
      
      const response: PaginatedResponse<DoctorBasicInfo> = {
        items: (result.Items || []) as DoctorBasicInfo[],
        count: result.Items?.length || 0,
        ...(result.LastEvaluatedKey && {
          lastEvaluatedKey: encodeURIComponent(JSON.stringify(result.LastEvaluatedKey))
        })
      };
      
      monitor.end(true, { itemCount: response.count });
      return jsonResponse(200, response);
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
          TableName: TABLE, 
          Key: { doctorId } 
        }));
        logger.logDatabaseOperation('get', TABLE, true, Date.now() - dbStart, doctorContext);
        
        if (!result.Item) {
          logger.warn('Doctor basic info not found', doctorContext);
          monitor.end(false);
          return jsonResponse(404, ErrorHandler.handleNotFoundError('Doctor', doctorId, requestId));
        }
        
        monitor.end(true);
        return jsonResponse(200, result.Item);
      }

      // Update doctor basic info
      if (method === "PUT") {
        const monitor = new PerformanceMonitor(logger, 'update_doctor_basic_info', doctorContext);
        
        const body = event.body ? JSON.parse(event.body) : {};
        const updateData: DoctorBasicInfoUpdateRequest = body;
        const validationErrors = validateUpdateRequest(updateData);
        
        if (validationErrors.length > 0) {
          logger.logValidationError(validationErrors, doctorContext);
          monitor.end(false);
          return jsonResponse(400, ErrorHandler.handleValidationError(validationErrors, requestId));
        }
        
        logger.info('Updating doctor basic info', { 
          ...doctorContext, 
          fieldsToUpdate: Object.keys(body) 
        });
        
        // Check if doctor exists first
        const existingResult = await doc.send(new GetCommand({ 
          TableName: TABLE, 
          Key: { doctorId } 
        }));
        
        if (!existingResult.Item) {
          logger.warn('Attempted to update non-existent doctor', doctorContext);
          monitor.end(false);
          return jsonResponse(404, ErrorHandler.handleNotFoundError('Doctor', doctorId, requestId));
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
            return jsonResponse(409, ErrorHandler.handleDuplicateError(
              'Doctor', 
              'name/location combination', 
              requestId
            ));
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
          return jsonResponse(400, { message: "No fields to update" });
        }
        
        // Add updatedAt timestamp
        i++;
        expressions.push(`#n${i} = :v${i}`);
        attrNames[`#n${i}`] = "updatedAt";
        attrVals[`:v${i}`] = new Date().toISOString();
        
        const updateExpr = "SET " + expressions.join(", ");
        
        const dbStart = Date.now();
        await doc.send(new UpdateCommand({
          TableName: TABLE,
          Key: { doctorId },
          UpdateExpression: updateExpr,
          ExpressionAttributeNames: attrNames,
          ExpressionAttributeValues: attrVals,
          ReturnValues: "ALL_NEW"
        }));
        logger.logDatabaseOperation('update', TABLE, true, Date.now() - dbStart, doctorContext);
        
        logger.logBusinessLogic('doctor_basic_info_update', true, { 
          fieldsUpdated: Object.keys(body) 
        }, doctorContext);
        monitor.end(true);
        
        return jsonResponse(200, { 
          message: "Doctor basic info updated successfully" 
        });
      }

      // Delete doctor basic info
      if (method === "DELETE") {
        const monitor = new PerformanceMonitor(logger, 'delete_doctor_basic_info', doctorContext);
        
        logger.info('Deleting doctor basic info', doctorContext);
        
        // Check if doctor exists first
        const existingResult = await doc.send(new GetCommand({ 
          TableName: TABLE, 
          Key: { doctorId } 
        }));
        
        if (!existingResult.Item) {
          logger.warn('Attempted to delete non-existent doctor', doctorContext);
          monitor.end(false);
          return jsonResponse(404, ErrorHandler.handleNotFoundError('Doctor', doctorId, requestId));
        }
        
        // Validate referential integrity before deletion
        const integrityCheck = await referentialIntegrityService.validateDoctorDeletion(doctorId);
        
        if (!integrityCheck.canDelete) {
          logger.warn('Doctor deletion blocked by referential integrity', { 
            ...doctorContext, 
            relatedTables: integrityCheck.relatedTables 
          });
          monitor.end(false);
          return jsonResponse(409, ErrorHandler.handleReferentialIntegrityError(
            doctorId, 
            integrityCheck.relatedTables, 
            requestId
          ));
        }
        
        const dbStart = Date.now();
        await doc.send(new DeleteCommand({ 
          TableName: TABLE, 
          Key: { doctorId } 
        }));
        logger.logDatabaseOperation('delete', TABLE, true, Date.now() - dbStart, doctorContext);
        
        logger.logBusinessLogic('doctor_basic_info_deletion', true, {}, doctorContext);
        monitor.end(true);
        
        return jsonResponse(200, { 
          message: "Doctor basic info deleted successfully" 
        });
      }
    }

    logger.warn('Route not found', logContext);
    return jsonResponse(404, { message: "Route not found" });
    
  } catch (err: any) {
    logger.error('Unhandled error in handler', logContext, err);
    
    // Ensure we always return a valid JSON response
    try {
      return jsonResponse(500, ErrorHandler.handleInternalError(err, requestId));
    } catch (responseError: any) {
      // Fallback response if even error handling fails
      logger.error('Error creating error response', logContext, responseError);
      return {
        statusCode: 500,
        headers: { 
          "Content-Type": "application/json",
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Headers": "Content-Type,Authorization",
          "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS"
        },
        body: JSON.stringify({
          error: 'INTERNAL_SERVER_ERROR',
          message: 'An unexpected error occurred',
          timestamp: new Date().toISOString(),
          requestId
        })
      };
    }
  }
};

// Export handler with logging middleware
export const handler = withLogging(handlerImpl, logger);
