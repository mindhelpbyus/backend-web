import { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from "aws-lambda";
import {
  PutCommand,
  GetCommand,
  ScanCommand,
  UpdateCommand,
  DeleteCommand
} from "@aws-sdk/lib-dynamodb";
import { getDynamoDBClient, getTableName } from "../../../shared/config/index";
import { createErrorHandler, withCorsHeaders } from "../../../shared/error-handling";
import { 
  validateDoctorExists, 
  checkDuplicateConsultationService,
  getReferentialIntegrityService 
} from "../../../shared/referential-integrity";
import { createEnhancedLogger, EnhancedPerformanceMonitor } from "../../../shared/logging";
import { 
  ConsultationService, 
  ConsultationServiceCreateRequest, 
  ConsultationServiceUpdateRequest
} from "./types";
import { validateCreateRequest, validateUpdateRequest, validateServiceType, validateDoctorId } from "./validation";

const SERVICE_NAME = 'consultation-services';
const doc = getDynamoDBClient();
const logger = createEnhancedLogger(SERVICE_NAME);
const errorHandler = createErrorHandler(SERVICE_NAME);
const referentialIntegrityService = getReferentialIntegrityService(SERVICE_NAME);

// Log configuration for debugging
logger.info("Consultation services handler initialized", {
  service: SERVICE_NAME,
  tableName: getTableName('consultationServices'),
  isLocal: process.env.DYNAMODB_ENDPOINT ? true : false
});

function createResponse(statusCode: number, body: string): APIGatewayProxyResultV2 {
  return withCorsHeaders({
    statusCode,
    body
  });
}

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

  try {
    // Handle CORS preflight requests
    if (method === "OPTIONS") {
      const response = errorHandler.formatSuccessResponse({ message: "CORS preflight" }, requestId);
      return createResponse(response.statusCode, response.body);
    }

    // Create new consultation service
    if (path === "/doctors/services" && method === "POST") {
      const monitor = new EnhancedPerformanceMonitor(logger, 'create_consultation_service', logContext);
      
      const body = event.body ? JSON.parse(event.body) : {};
      const validationErrors = validateCreateRequest(body);
      
      if (validationErrors.length > 0) {
        logger.logValidationError(validationErrors, logContext);
        monitor.end(false);
        const errorResponse = errorHandler.handleValidationError(validationErrors, requestId, {
          operation: 'create_consultation_service',
          ...logContext
        });
        return createResponse(errorResponse.statusCode, errorResponse.body);
      }
      
      logger.info('Processing consultation service creation request', { 
        ...logContext, 
        doctorId: body.doctorId,
        serviceType: body.type 
      });

      // Check if doctor exists using shared service
      const doctorValidation = await validateDoctorExists(body.doctorId, logContext);
      if (!doctorValidation.isValid || !doctorValidation.exists) {
        logger.warn('Consultation service creation attempt for non-existent doctor', { 
          ...logContext, 
          doctorId: body.doctorId,
          validationError: doctorValidation.error
        });
        monitor.end(false);
        const errorResponse = errorHandler.handleNotFoundError('Doctor', body.doctorId, requestId, {
          operation: 'create_consultation_service',
          ...logContext
        });
        return createResponse(errorResponse.statusCode, errorResponse.body);
      }

      // Check for duplicate service using shared service
      const duplicateCheck = await checkDuplicateConsultationService(body.doctorId, body.type, logContext);
      
      if (duplicateCheck.isDuplicate) {
        logger.warn('Consultation service creation attempt with duplicate doctor/type', { 
          ...logContext, 
          doctorId: body.doctorId,
          serviceType: body.type 
        });
        monitor.end(false);
        const errorResponse = errorHandler.handleDuplicateError(
          'Consultation service', 
          'doctor/type combination', 
          requestId,
          {
            operation: 'create_consultation_service',
            ...logContext
          }
        );
        return createResponse(errorResponse.statusCode, errorResponse.body);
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
      await doc.send(new PutCommand({ 
        TableName: getTableName('consultationServices'), 
        Item: consultationService 
      }));
      logger.logDatabaseOperation('put', getTableName('consultationServices'), true, Date.now() - putStart, serviceContext);
      
      logger.logBusinessLogic('consultation_service_creation', true, { 
        serviceId, 
        doctorId: body.doctorId, 
        serviceType: body.type 
      }, serviceContext);
      monitor.end(true, { serviceId });
      
      const successResponse = errorHandler.formatSuccessResponse(
        consultationService,
        requestId,
        "Consultation service created successfully"
      );
      return createResponse(201, successResponse.body);
    }

    // Handle GET /doctors/services/{doctorId} route (matches CDK configuration)
    const servicesForDoctorMatch = path.match(/^\/doctors\/services\/([^\/]+)$/);
    if (servicesForDoctorMatch && method === "GET") {
      const doctorId = decodeURIComponent(servicesForDoctorMatch[1]);
      const doctorContext = { ...logContext, doctorId };
      const monitor = new EnhancedPerformanceMonitor(logger, 'get_services_for_doctor', doctorContext);
      
      if (!validateDoctorId(doctorId)) {
        logger.logValidationError(['Invalid doctorId format'], doctorContext);
        monitor.end(false);
        const errorResponse = errorHandler.handleValidationError(['Invalid doctorId format'], requestId, {
          operation: 'get_services_for_doctor',
          ...doctorContext
        });
        return createResponse(errorResponse.statusCode, errorResponse.body);
      }
      
      logger.info('Fetching consultation services for doctor (CDK route)', doctorContext);
      
      // Validate doctor exists first
      const doctorValidation = await validateDoctorExists(doctorId, doctorContext);
      if (!doctorValidation.isValid || !doctorValidation.exists) {
        logger.warn('Attempted to get services for non-existent doctor', { 
          ...doctorContext,
          validationError: doctorValidation.error
        });
        monitor.end(false);
        const errorResponse = errorHandler.handleNotFoundError('Doctor', doctorId, requestId, {
          operation: 'get_services_for_doctor',
          ...doctorContext
        });
        return createResponse(errorResponse.statusCode, errorResponse.body);
      }
      
      // Use scan with filter to get all services for this doctor
      const queryStart = Date.now();
      const result = await doc.send(new ScanCommand({
        TableName: getTableName('consultationServices'),
        FilterExpression: "doctorId = :doctorId",
        ExpressionAttributeValues: {
          ":doctorId": doctorId
        }
      }));
      logger.logDatabaseOperation('scan', getTableName('consultationServices'), true, Date.now() - queryStart, { 
        ...doctorContext, 
        itemCount: result.Items?.length 
      });
      
      const services = (result.Items || []) as ConsultationService[];
      
      monitor.end(true, { serviceCount: services.length });
      
      const successResponse = errorHandler.formatSuccessResponse({
        doctorId,
        services,
        count: services.length
      }, requestId);
      return createResponse(successResponse.statusCode, successResponse.body);
    }

    // Handle /doctors/services/{doctorId}/{serviceType} routes (matches CDK configuration)
    const serviceByDoctorAndTypeMatch = path.match(/^\/doctors\/services\/([^\/]+)\/([^\/]+)$/);
    if (serviceByDoctorAndTypeMatch) {
      const doctorId = decodeURIComponent(serviceByDoctorAndTypeMatch[1]);
      const serviceType = decodeURIComponent(serviceByDoctorAndTypeMatch[2]);
      const serviceId = `${doctorId}#${serviceType}`;
      const serviceContext = { ...logContext, doctorId, serviceType, serviceId };

      if (!validateDoctorId(doctorId) || !validateServiceType(serviceType)) {
        logger.logValidationError(['Invalid doctorId or serviceType format'], serviceContext);
        const errorResponse = errorHandler.handleValidationError(['Invalid doctorId or serviceType format'], requestId, {
          operation: 'validate_service_params',
          ...serviceContext
        });
        return createResponse(errorResponse.statusCode, errorResponse.body);
      }

      // GET specific consultation service
      if (method === "GET") {
        const monitor = new EnhancedPerformanceMonitor(logger, 'get_service_by_doctor_and_type', serviceContext);
        
        logger.info('Fetching specific consultation service by doctor and type (CDK route)', serviceContext);
        
        // Validate doctor exists first
        const doctorValidation = await validateDoctorExists(doctorId, serviceContext);
        if (!doctorValidation.isValid || !doctorValidation.exists) {
          logger.warn('Attempted to get service for non-existent doctor', { 
            ...serviceContext,
            validationError: doctorValidation.error
          });
          monitor.end(false);
          const errorResponse = errorHandler.handleNotFoundError('Doctor', doctorId, requestId, {
            operation: 'get_service_by_doctor_and_type',
            ...serviceContext
          });
          return createResponse(errorResponse.statusCode, errorResponse.body);
        }
        
        const dbStart = Date.now();
        const result = await doc.send(new GetCommand({ 
          TableName: getTableName('consultationServices'), 
          Key: { serviceId } 
        }));
        logger.logDatabaseOperation('get', getTableName('consultationServices'), true, Date.now() - dbStart, serviceContext);
        
        if (!result.Item) {
          logger.warn('Consultation service not found', serviceContext);
          monitor.end(false);
          const errorResponse = errorHandler.handleNotFoundError('Consultation service', serviceId, requestId, {
            operation: 'get_service_by_doctor_and_type',
            ...serviceContext
          });
          return createResponse(errorResponse.statusCode, errorResponse.body);
        }
        
        monitor.end(true);
        const successResponse = errorHandler.formatSuccessResponse(result.Item, requestId);
        return createResponse(successResponse.statusCode, successResponse.body);
      }

      // PUT update consultation service
      if (method === "PUT") {
        const monitor = new EnhancedPerformanceMonitor(logger, 'update_service_by_doctor_and_type', serviceContext);
        
        const body = event.body ? JSON.parse(event.body) : {};
        const updateData: ConsultationServiceUpdateRequest = body;
        const validationErrors = validateUpdateRequest(updateData);
        
        if (validationErrors.length > 0) {
          logger.logValidationError(validationErrors, serviceContext);
          monitor.end(false);
          const errorResponse = errorHandler.handleValidationError(validationErrors, requestId, {
            operation: 'update_service_by_doctor_and_type',
            ...serviceContext
          });
          return createResponse(errorResponse.statusCode, errorResponse.body);
        }
        
        logger.info('Updating consultation service by doctor and type (CDK route)', { 
          ...serviceContext, 
          fieldsToUpdate: Object.keys(body) 
        });
        
        // Validate doctor exists first
        const doctorValidation = await validateDoctorExists(doctorId, serviceContext);
        if (!doctorValidation.isValid || !doctorValidation.exists) {
          logger.warn('Attempted to update service for non-existent doctor', { 
            ...serviceContext,
            validationError: doctorValidation.error
          });
          monitor.end(false);
          const errorResponse = errorHandler.handleNotFoundError('Doctor', doctorId, requestId, {
            operation: 'update_service_by_doctor_and_type',
            ...serviceContext
          });
          return createResponse(errorResponse.statusCode, errorResponse.body);
        }
        
        // Check if service exists first
        const existingResult = await doc.send(new GetCommand({ 
          TableName: getTableName('consultationServices'), 
          Key: { serviceId } 
        }));
        
        if (!existingResult.Item) {
          logger.warn('Attempted to update non-existent consultation service', serviceContext);
          monitor.end(false);
          const errorResponse = errorHandler.handleNotFoundError('Consultation service', serviceId, requestId, {
            operation: 'update_service_by_doctor_and_type',
            ...serviceContext
          });
          return createResponse(errorResponse.statusCode, errorResponse.body);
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
          const errorResponse = errorHandler.handleValidationError(['No fields to update'], requestId, {
            operation: 'update_service_by_doctor_and_type',
            ...serviceContext
          });
          return createResponse(errorResponse.statusCode, errorResponse.body);
        }
        
        // Add updatedAt timestamp
        i++;
        expressions.push(`#n${i} = :v${i}`);
        attrNames[`#n${i}`] = "updatedAt";
        attrVals[`:v${i}`] = new Date().toISOString();
        
        const updateExpr = "SET " + expressions.join(", ");
        
        const dbStart = Date.now();
        const updateResult = await doc.send(new UpdateCommand({
          TableName: getTableName('consultationServices'),
          Key: { serviceId },
          UpdateExpression: updateExpr,
          ExpressionAttributeNames: attrNames,
          ExpressionAttributeValues: attrVals,
          ReturnValues: "ALL_NEW"
        }));
        logger.logDatabaseOperation('update', getTableName('consultationServices'), true, Date.now() - dbStart, serviceContext);
        
        logger.logBusinessLogic('consultation_service_update', true, { 
          fieldsUpdated: Object.keys(body) 
        }, serviceContext);
        monitor.end(true);
        
        const successResponse = errorHandler.formatSuccessResponse(
          updateResult.Attributes,
          requestId,
          "Consultation service updated successfully"
        );
        return createResponse(successResponse.statusCode, successResponse.body);
      }

      // DELETE consultation service
      if (method === "DELETE") {
        const monitor = new EnhancedPerformanceMonitor(logger, 'delete_service_by_doctor_and_type', serviceContext);
        
        logger.info('Deleting consultation service by doctor and type (CDK route)', serviceContext);
        
        // Validate doctor exists first
        const doctorValidation = await validateDoctorExists(doctorId, serviceContext);
        if (!doctorValidation.isValid || !doctorValidation.exists) {
          logger.warn('Attempted to delete service for non-existent doctor', { 
            ...serviceContext,
            validationError: doctorValidation.error
          });
          monitor.end(false);
          const errorResponse = errorHandler.handleNotFoundError('Doctor', doctorId, requestId, {
            operation: 'delete_service_by_doctor_and_type',
            ...serviceContext
          });
          return createResponse(errorResponse.statusCode, errorResponse.body);
        }
        
        // Check if service exists first
        const existingResult = await doc.send(new GetCommand({ 
          TableName: getTableName('consultationServices'), 
          Key: { serviceId } 
        }));
        
        if (!existingResult.Item) {
          logger.warn('Attempted to delete non-existent consultation service', serviceContext);
          monitor.end(false);
          const errorResponse = errorHandler.handleNotFoundError('Consultation service', serviceId, requestId, {
            operation: 'delete_service_by_doctor_and_type',
            ...serviceContext
          });
          return createResponse(errorResponse.statusCode, errorResponse.body);
        }
        
        const dbStart = Date.now();
        await doc.send(new DeleteCommand({ 
          TableName: getTableName('consultationServices'), 
          Key: { serviceId } 
        }));
        logger.logDatabaseOperation('delete', getTableName('consultationServices'), true, Date.now() - dbStart, serviceContext);
        
        logger.logBusinessLogic('consultation_service_deletion', true, {}, serviceContext);
        monitor.end(true);
        
        const successResponse = errorHandler.formatSuccessResponse(
          { serviceId },
          requestId,
          "Consultation service deleted successfully"
        );
        return createResponse(successResponse.statusCode, successResponse.body);
      }
    }

    // Handle doctor-specific service routes
    const doctorServicesMatch = path.match(/^\/doctors\/([^\/]+)\/services$/);
    if (doctorServicesMatch && method === "GET") {
      const doctorId = decodeURIComponent(doctorServicesMatch[1]);
      const doctorContext = { ...logContext, doctorId };
      const monitor = new EnhancedPerformanceMonitor(logger, 'get_doctor_services', doctorContext);
      
      if (!validateDoctorId(doctorId)) {
        logger.logValidationError(['Invalid doctorId format'], doctorContext);
        monitor.end(false);
        const errorResponse = errorHandler.handleValidationError(['Invalid doctorId format'], requestId, {
          operation: 'get_doctor_services',
          ...doctorContext
        });
        return createResponse(errorResponse.statusCode, errorResponse.body);
      }
      
      logger.info('Fetching consultation services for doctor', doctorContext);
      
      // Validate doctor exists first
      const doctorValidation = await validateDoctorExists(doctorId, doctorContext);
      if (!doctorValidation.isValid || !doctorValidation.exists) {
        logger.warn('Attempted to get services for non-existent doctor', { 
          ...doctorContext,
          validationError: doctorValidation.error
        });
        monitor.end(false);
        const errorResponse = errorHandler.handleNotFoundError('Doctor', doctorId, requestId, {
          operation: 'get_doctor_services',
          ...doctorContext
        });
        return createResponse(errorResponse.statusCode, errorResponse.body);
      }
      
      // Use scan with filter instead of GSI to avoid data type issues
      const queryStart = Date.now();
      const result = await doc.send(new ScanCommand({
        TableName: getTableName('consultationServices'),
        FilterExpression: "doctorId = :doctorId",
        ExpressionAttributeValues: {
          ":doctorId": doctorId
        }
      }));
      logger.logDatabaseOperation('scan', getTableName('consultationServices'), true, Date.now() - queryStart, { 
        ...doctorContext, 
        itemCount: result.Items?.length 
      });
      
      const services = (result.Items || []) as ConsultationService[];
      
      monitor.end(true, { serviceCount: services.length });
      
      const successResponse = errorHandler.formatSuccessResponse({
        doctorId,
        services,
        count: services.length
      }, requestId);
      return createResponse(successResponse.statusCode, successResponse.body);
    }

    if (doctorServicesMatch && method === "POST") {
      const doctorId = decodeURIComponent(doctorServicesMatch[1]);
      const doctorContext = { ...logContext, doctorId };
      const monitor = new EnhancedPerformanceMonitor(logger, 'create_consultation_service', doctorContext);
      
      const body = event.body ? JSON.parse(event.body) : {};
      // Ensure doctorId from URL path is used
      const requestData = { ...body, doctorId };
      const validationErrors = validateCreateRequest(requestData);
      
      if (validationErrors.length > 0) {
        logger.warn('Validation errors', { ...doctorContext, validationErrors });
        monitor.end(false);
        const errorResponse = errorHandler.handleValidationError(validationErrors, requestId, {
          operation: 'create_consultation_service',
          ...doctorContext
        });
        return createResponse(errorResponse.statusCode, errorResponse.body);
      }
      
      logger.info('Processing consultation service creation request', { 
        ...doctorContext, 
        serviceType: requestData.type,
        pricePerHour: requestData.pricePerHour 
      });

      // TODO: Add doctor validation and duplicate checking back later
      
      const serviceId = `${doctorId}#${requestData.type}`;
      const now = new Date().toISOString();
      const serviceContext = { ...doctorContext, serviceId };
      
      const consultationService: ConsultationService = {
        serviceId,
        doctorId,
        type: requestData.type,
        pricePerHour: requestData.pricePerHour,
        displayName: requestData.displayName,
        description: requestData.description,
        duration: requestData.duration,
        iconPath: requestData.iconPath,
        isEnabled: requestData.isEnabled !== undefined ? requestData.isEnabled : true,
        createdAt: now
      };
      
      try {
        const tableName = getTableName('consultationServices');
        logger.info('About to create service', { serviceId, doctorId, tableName });
        
        const putStart = Date.now();
        await doc.send(new PutCommand({ 
          TableName: tableName, 
          Item: consultationService 
        }));
        logger.info('Service created successfully', { serviceId, doctorId });
        
        logger.info('Service created successfully', { serviceId, doctorId, serviceType: requestData.type });
        monitor.end(true, { serviceId });
        
        const successResponse = errorHandler.formatSuccessResponse(
          consultationService,
          requestId,
          "Consultation service created successfully"
        );
        successResponse.statusCode = 201;
        return createResponse(successResponse.statusCode, successResponse.body);
        
      } catch (error: any) {
        logger.error('Database error', { error: error.message });
        monitor.endWithError(error);
        const errorResponse = errorHandler.handleDatabaseError('create', requestId, error, {
          operation: 'create_consultation_service',
          ...serviceContext
        });
        return createResponse(errorResponse.statusCode, errorResponse.body);
      }
    }

    // Handle specific service routes
    const specificServiceMatch = path.match(/^\/doctors\/([^\/]+)\/services\/([^\/]+)$/);
    if (specificServiceMatch) {
      const doctorId = decodeURIComponent(specificServiceMatch[1]);
      const serviceType = decodeURIComponent(specificServiceMatch[2]);
      const serviceId = `${doctorId}#${serviceType}`;
      const serviceContext = { ...logContext, doctorId, serviceType, serviceId };

      if (!validateDoctorId(doctorId) || !validateServiceType(serviceType)) {
        logger.logValidationError(['Invalid doctorId or serviceType format'], serviceContext);
        const errorResponse = errorHandler.handleValidationError(['Invalid doctorId or serviceType format'], requestId, {
          operation: 'validate_service_params',
          ...serviceContext
        });
        return createResponse(errorResponse.statusCode, errorResponse.body);
      }

      // Get specific consultation service
      if (method === "GET") {
        const monitor = new EnhancedPerformanceMonitor(logger, 'get_consultation_service', serviceContext);
        
        logger.info('Fetching specific consultation service', serviceContext);
        
        // Validate doctor exists first
        const doctorValidation = await validateDoctorExists(doctorId, serviceContext);
        if (!doctorValidation.isValid || !doctorValidation.exists) {
          logger.warn('Attempted to get service for non-existent doctor', { 
            ...serviceContext,
            validationError: doctorValidation.error
          });
          monitor.end(false);
          const errorResponse = errorHandler.handleNotFoundError('Doctor', doctorId, requestId, {
            operation: 'get_consultation_service',
            ...serviceContext
          });
          return createResponse(errorResponse.statusCode, errorResponse.body);
        }
        
        const dbStart = Date.now();
        const result = await doc.send(new GetCommand({ 
          TableName: getTableName('consultationServices'), 
          Key: { serviceId } 
        }));
        logger.logDatabaseOperation('get', getTableName('consultationServices'), true, Date.now() - dbStart, serviceContext);
        
        if (!result.Item) {
          logger.warn('Consultation service not found', serviceContext);
          monitor.end(false);
          const errorResponse = errorHandler.handleNotFoundError('Consultation service', serviceId, requestId, {
            operation: 'get_consultation_service',
            ...serviceContext
          });
          return createResponse(errorResponse.statusCode, errorResponse.body);
        }
        
        monitor.end(true);
        const successResponse = errorHandler.formatSuccessResponse(result.Item, requestId);
        return createResponse(successResponse.statusCode, successResponse.body);
      }

      // Update consultation service
      if (method === "PUT") {
        const monitor = new EnhancedPerformanceMonitor(logger, 'update_consultation_service', serviceContext);
        
        const body = event.body ? JSON.parse(event.body) : {};
        const updateData: ConsultationServiceUpdateRequest = body;
        const validationErrors = validateUpdateRequest(updateData);
        
        if (validationErrors.length > 0) {
          logger.logValidationError(validationErrors, serviceContext);
          monitor.end(false);
          const errorResponse = errorHandler.handleValidationError(validationErrors, requestId, {
            operation: 'update_consultation_service',
            ...serviceContext
          });
          return createResponse(errorResponse.statusCode, errorResponse.body);
        }
        
        logger.info('Updating consultation service', { 
          ...serviceContext, 
          fieldsToUpdate: Object.keys(body) 
        });
        
        // Validate doctor exists first
        const doctorValidation = await validateDoctorExists(doctorId, serviceContext);
        if (!doctorValidation.isValid || !doctorValidation.exists) {
          logger.warn('Attempted to update service for non-existent doctor', { 
            ...serviceContext,
            validationError: doctorValidation.error
          });
          monitor.end(false);
          const errorResponse = errorHandler.handleNotFoundError('Doctor', doctorId, requestId, {
            operation: 'update_consultation_service',
            ...serviceContext
          });
          return createResponse(errorResponse.statusCode, errorResponse.body);
        }
        
        // Check if service exists first
        const existingResult = await doc.send(new GetCommand({ 
          TableName: getTableName('consultationServices'), 
          Key: { serviceId } 
        }));
        
        if (!existingResult.Item) {
          logger.warn('Attempted to update non-existent consultation service', serviceContext);
          monitor.end(false);
          const errorResponse = errorHandler.handleNotFoundError('Consultation service', serviceId, requestId, {
            operation: 'update_consultation_service',
            ...serviceContext
          });
          return createResponse(errorResponse.statusCode, errorResponse.body);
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
          const errorResponse = errorHandler.handleValidationError(['No fields to update'], requestId, {
            operation: 'update_consultation_service',
            ...serviceContext
          });
          return createResponse(errorResponse.statusCode, errorResponse.body);
        }
        
        // Add updatedAt timestamp
        i++;
        expressions.push(`#n${i} = :v${i}`);
        attrNames[`#n${i}`] = "updatedAt";
        attrVals[`:v${i}`] = new Date().toISOString();
        
        const updateExpr = "SET " + expressions.join(", ");
        
        const dbStart = Date.now();
        const updateResult = await doc.send(new UpdateCommand({
          TableName: getTableName('consultationServices'),
          Key: { serviceId },
          UpdateExpression: updateExpr,
          ExpressionAttributeNames: attrNames,
          ExpressionAttributeValues: attrVals,
          ReturnValues: "ALL_NEW"
        }));
        logger.logDatabaseOperation('update', getTableName('consultationServices'), true, Date.now() - dbStart, serviceContext);
        
        logger.logBusinessLogic('consultation_service_update', true, { 
          fieldsUpdated: Object.keys(body) 
        }, serviceContext);
        monitor.end(true);
        
        const successResponse = errorHandler.formatSuccessResponse(
          updateResult.Attributes,
          requestId,
          "Consultation service updated successfully"
        );
        return createResponse(successResponse.statusCode, successResponse.body);
      }

      // Delete consultation service
      if (method === "DELETE") {
        const monitor = new EnhancedPerformanceMonitor(logger, 'delete_consultation_service', serviceContext);
        
        logger.info('Deleting consultation service', serviceContext);
        
        // Validate doctor exists first
        const doctorValidation = await validateDoctorExists(doctorId, serviceContext);
        if (!doctorValidation.isValid || !doctorValidation.exists) {
          logger.warn('Attempted to delete service for non-existent doctor', { 
            ...serviceContext,
            validationError: doctorValidation.error
          });
          monitor.end(false);
          const errorResponse = errorHandler.handleNotFoundError('Doctor', doctorId, requestId, {
            operation: 'delete_consultation_service',
            ...serviceContext
          });
          return createResponse(errorResponse.statusCode, errorResponse.body);
        }
        
        // Check if service exists first
        const existingResult = await doc.send(new GetCommand({ 
          TableName: getTableName('consultationServices'), 
          Key: { serviceId } 
        }));
        
        if (!existingResult.Item) {
          logger.warn('Attempted to delete non-existent consultation service', serviceContext);
          monitor.end(false);
          const errorResponse = errorHandler.handleNotFoundError('Consultation service', serviceId, requestId, {
            operation: 'delete_consultation_service',
            ...serviceContext
          });
          return createResponse(errorResponse.statusCode, errorResponse.body);
        }
        
        // Validate referential integrity before deletion using shared service
        const integrityCheck = await referentialIntegrityService.validateDoctorDeletion(doctorId, serviceContext);
        
        // For service deletion, we allow it even if there are related records
        // since we're only deleting the service, not the doctor
        
        const dbStart = Date.now();
        await doc.send(new DeleteCommand({ 
          TableName: getTableName('consultationServices'), 
          Key: { serviceId } 
        }));
        logger.logDatabaseOperation('delete', getTableName('consultationServices'), true, Date.now() - dbStart, serviceContext);
        
        logger.logBusinessLogic('consultation_service_deletion', true, {}, serviceContext);
        monitor.end(true);
        
        const successResponse = errorHandler.formatSuccessResponse(
          { serviceId },
          requestId,
          "Consultation service deleted successfully"
        );
        return createResponse(successResponse.statusCode, successResponse.body);
      }
    }

    logger.warn('Route not found', logContext);
    const errorResponse = errorHandler.handleNotFoundError('Route', path, requestId, {
      operation: 'route_matching',
      ...logContext
    });
    return createResponse(errorResponse.statusCode, errorResponse.body);
    
  } catch (err: any) {
    logger.error('Unhandled error in handler', logContext, err);
    const errorResponse = errorHandler.handleInternalError(requestId, err, {
      operation: 'handler_execution',
      ...logContext
    });
    return createResponse(errorResponse.statusCode, errorResponse.body);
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
