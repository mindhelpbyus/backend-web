import { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from "aws-lambda";
import {
  PutCommand,
  GetCommand,
  QueryCommand,
  UpdateCommand,
  DeleteCommand
} from "@aws-sdk/lib-dynamodb";
import { getDynamoDBClient } from "./config";
import { 
  ConsultationService, 
  ConsultationServiceCreateRequest, 
  ConsultationServiceUpdateRequest,
  PaginatedResponse
} from "./types";
import { validateCreateRequest, validateUpdateRequest, validateServiceType, validateDoctorId } from "./validation";
import { ReferentialIntegrityService } from "./referential-integrity";
import { ErrorHandler } from "./error-handler";
import { createLogger, withLogging, PerformanceMonitor } from "../../../shared/logger";

const TABLE = process.env.CONSULTATION_SERVICES_TABLE || "ConsultationServicesTable";

const doc = getDynamoDBClient();
const logger = createLogger(process.env.SERVICE_NAME || 'consultation-services');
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

    // Create new consultation service
    if (path === "/doctors/services" && method === "POST") {
      const monitor = new PerformanceMonitor(logger, 'create_consultation_service', logContext);
      
      const body = event.body ? JSON.parse(event.body) : {};
      const validationErrors = validateCreateRequest(body);
      
      if (validationErrors.length > 0) {
        logger.logValidationError(validationErrors, logContext);
        monitor.end(false);
        return jsonResponse(400, ErrorHandler.handleValidationError(validationErrors, requestId));
      }
      
      logger.info('Processing consultation service creation request', { 
        ...logContext, 
        doctorId: body.doctorId,
        serviceType: body.type 
      });

      // Check if doctor exists
      const doctorExists = await referentialIntegrityService.validateDoctorExists(body.doctorId);
      if (!doctorExists) {
        logger.warn('Consultation service creation attempt for non-existent doctor', { 
          ...logContext, 
          doctorId: body.doctorId 
        });
        monitor.end(false);
        return jsonResponse(404, ErrorHandler.handleNotFoundError('Doctor', body.doctorId, requestId));
      }

      // Check for duplicate service
      const isDuplicate = await referentialIntegrityService.checkDuplicateService(
        body.doctorId, 
        body.type
      );
      
      if (isDuplicate) {
        logger.warn('Consultation service creation attempt with duplicate doctor/type', { 
          ...logContext, 
          doctorId: body.doctorId,
          serviceType: body.type 
        });
        monitor.end(false);
        return jsonResponse(409, ErrorHandler.handleDuplicateError(
          'Consultation service', 
          'doctor/type combination', 
          requestId
        ));
      }
      
      const serviceId = `${body.doctorId}#${body.type}`;
      const now = new Date().toISOString();
      const serviceContext = { ...logContext, serviceId, doctorId: body.doctorId };
      
      const consultationService: ConsultationService = {
        serviceId,
        doctorId: body.doctorId,
        type: body.type,
        pricePerHour: body.pricePerHour,
        isEnabled: true, // Default to enabled
        iconPath: body.iconPath,
        displayName: body.displayName,
        description: body.description,
        duration: body.duration,
        createdAt: now
      };
      
      const putStart = Date.now();
      await doc.send(new PutCommand({ TableName: TABLE, Item: consultationService }));
      logger.logDatabaseOperation('put', TABLE, true, Date.now() - putStart, serviceContext);
      
      logger.logBusinessLogic('consultation_service_creation', true, { 
        serviceId, 
        doctorId: body.doctorId, 
        serviceType: body.type 
      }, serviceContext);
      monitor.end(true, { serviceId });
      
      return jsonResponse(201, { 
        serviceId, 
        message: "Consultation service created successfully",
        data: consultationService
      });
    }

    // Handle doctor-specific service routes
    const doctorServicesMatch = path.match(/^\/doctors\/services\/([^\/]+)$/);
    if (doctorServicesMatch && method === "GET") {
      const doctorId = decodeURIComponent(doctorServicesMatch[1]);
      const doctorContext = { ...logContext, doctorId };
      const monitor = new PerformanceMonitor(logger, 'get_doctor_services', doctorContext);
      
      if (!validateDoctorId(doctorId)) {
        logger.logValidationError(['Invalid doctorId format'], doctorContext);
        monitor.end(false);
        return jsonResponse(400, ErrorHandler.handleValidationError(['Invalid doctorId format'], requestId));
      }
      
      logger.info('Fetching consultation services for doctor', doctorContext);
      
      // Use scan with filter instead of GSI to avoid data type issues
      const queryStart = Date.now();
      const { ScanCommand } = await import("@aws-sdk/lib-dynamodb");
      const result = await doc.send(new ScanCommand({
        TableName: TABLE,
        FilterExpression: "doctorId = :doctorId",
        ExpressionAttributeValues: {
          ":doctorId": doctorId
        }
      }));
      logger.logDatabaseOperation('scan', TABLE, true, Date.now() - queryStart, { 
        ...doctorContext, 
        itemCount: result.Items?.length 
      });
      
      const services = (result.Items || []) as ConsultationService[];
      
      monitor.end(true, { serviceCount: services.length });
      return jsonResponse(200, {
        doctorId,
        services,
        count: services.length
      });
    }

    // Handle specific service routes
    const specificServiceMatch = path.match(/^\/doctors\/services\/([^\/]+)\/([^\/]+)$/);
    if (specificServiceMatch) {
      const doctorId = decodeURIComponent(specificServiceMatch[1]);
      const serviceType = decodeURIComponent(specificServiceMatch[2]);
      const serviceId = `${doctorId}#${serviceType}`;
      const serviceContext = { ...logContext, doctorId, serviceType, serviceId };

      if (!validateDoctorId(doctorId) || !validateServiceType(serviceType)) {
        logger.logValidationError(['Invalid doctorId or serviceType format'], serviceContext);
        return jsonResponse(400, ErrorHandler.handleValidationError(['Invalid doctorId or serviceType format'], requestId));
      }

      // Get specific consultation service
      if (method === "GET") {
        const monitor = new PerformanceMonitor(logger, 'get_consultation_service', serviceContext);
        
        logger.info('Fetching specific consultation service', serviceContext);
        
        const dbStart = Date.now();
        const result = await doc.send(new GetCommand({ 
          TableName: TABLE, 
          Key: { serviceId } 
        }));
        logger.logDatabaseOperation('get', TABLE, true, Date.now() - dbStart, serviceContext);
        
        if (!result.Item) {
          logger.warn('Consultation service not found', serviceContext);
          monitor.end(false);
          return jsonResponse(404, ErrorHandler.handleNotFoundError('Consultation service', serviceId, requestId));
        }
        
        monitor.end(true);
        return jsonResponse(200, result.Item);
      }

      // Update consultation service
      if (method === "PUT") {
        const monitor = new PerformanceMonitor(logger, 'update_consultation_service', serviceContext);
        
        const body = event.body ? JSON.parse(event.body) : {};
        const updateData: ConsultationServiceUpdateRequest = body;
        const validationErrors = validateUpdateRequest(updateData);
        
        if (validationErrors.length > 0) {
          logger.logValidationError(validationErrors, serviceContext);
          monitor.end(false);
          return jsonResponse(400, ErrorHandler.handleValidationError(validationErrors, requestId));
        }
        
        logger.info('Updating consultation service', { 
          ...serviceContext, 
          fieldsToUpdate: Object.keys(body) 
        });
        
        // Check if service exists first
        const existingResult = await doc.send(new GetCommand({ 
          TableName: TABLE, 
          Key: { serviceId } 
        }));
        
        if (!existingResult.Item) {
          logger.warn('Attempted to update non-existent consultation service', serviceContext);
          monitor.end(false);
          return jsonResponse(404, ErrorHandler.handleNotFoundError('Consultation service', serviceId, requestId));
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
          logger.logValidationError(['no fields to update'], serviceContext);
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
        const updateResult = await doc.send(new UpdateCommand({
          TableName: TABLE,
          Key: { serviceId },
          UpdateExpression: updateExpr,
          ExpressionAttributeNames: attrNames,
          ExpressionAttributeValues: attrVals,
          ReturnValues: "ALL_NEW"
        }));
        logger.logDatabaseOperation('update', TABLE, true, Date.now() - dbStart, serviceContext);
        
        logger.logBusinessLogic('consultation_service_update', true, { 
          fieldsUpdated: Object.keys(body) 
        }, serviceContext);
        monitor.end(true);
        
        return jsonResponse(200, { 
          message: "Consultation service updated successfully",
          data: updateResult.Attributes
        });
      }

      // Delete consultation service
      if (method === "DELETE") {
        const monitor = new PerformanceMonitor(logger, 'delete_consultation_service', serviceContext);
        
        logger.info('Deleting consultation service', serviceContext);
        
        // Check if service exists first
        const existingResult = await doc.send(new GetCommand({ 
          TableName: TABLE, 
          Key: { serviceId } 
        }));
        
        if (!existingResult.Item) {
          logger.warn('Attempted to delete non-existent consultation service', serviceContext);
          monitor.end(false);
          return jsonResponse(404, ErrorHandler.handleNotFoundError('Consultation service', serviceId, requestId));
        }
        
        // Validate referential integrity before deletion
        const integrityCheck = await referentialIntegrityService.validateServiceDeletion(serviceId);
        
        if (!integrityCheck.canDelete) {
          logger.warn('Consultation service deletion blocked by referential integrity', { 
            ...serviceContext, 
            relatedTables: integrityCheck.relatedTables 
          });
          monitor.end(false);
          return jsonResponse(409, ErrorHandler.handleReferentialIntegrityError(
            serviceId, 
            integrityCheck.relatedTables, 
            requestId
          ));
        }
        
        const dbStart = Date.now();
        await doc.send(new DeleteCommand({ 
          TableName: TABLE, 
          Key: { serviceId } 
        }));
        logger.logDatabaseOperation('delete', TABLE, true, Date.now() - dbStart, serviceContext);
        
        logger.logBusinessLogic('consultation_service_deletion', true, {}, serviceContext);
        monitor.end(true);
        
        return jsonResponse(200, { 
          message: "Consultation service deleted successfully" 
        });
      }
    }

    logger.warn('Route not found', logContext);
    return jsonResponse(404, { message: "Route not found" });
    
  } catch (err: any) {
    logger.error('Unhandled error in handler', logContext, err);
    return jsonResponse(500, ErrorHandler.handleInternalError(err, requestId));
  }
};

// Export handler with logging middleware
export const handler = withLogging(handlerImpl, logger);
