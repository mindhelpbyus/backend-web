"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handler = void 0;
const lib_dynamodb_1 = require("@aws-sdk/lib-dynamodb");
const config_1 = require("../../../shared/config");
const error_handling_1 = require("../../../shared/error-handling");
const logging_1 = require("../../../shared/logging");
const validation_1 = require("./validation");
const SERVICE_NAME = 'consultation-services';
const doc = (0, config_1.getDynamoDBClient)();
const logger = (0, logging_1.createEnhancedLogger)(SERVICE_NAME);
const errorHandler = (0, error_handling_1.createErrorHandler)(SERVICE_NAME);
const handlerImpl = async (event) => {
    const path = event.rawPath || event.path || event.requestContext.http?.path || "/";
    const method = event.httpMethod || event.requestContext.http?.method || event.requestContext?.http?.method;
    const requestId = event.requestContext.requestId || 'unknown';
    logger.info('Request received', { path, method, requestId });
    try {
        // Handle CORS preflight requests
        if (method === "OPTIONS") {
            const response = errorHandler.formatSuccessResponse({ message: "CORS preflight" }, requestId);
            return (0, error_handling_1.withCorsHeaders)(response);
        }
        // Handle doctor-specific service routes
        const doctorServicesMatch = path.match(/^\/doctors\/([^\/]+)\/services$/);
        if (doctorServicesMatch && method === "POST") {
            const doctorId = decodeURIComponent(doctorServicesMatch[1]);
            const body = event.body ? JSON.parse(event.body) : {};
            const requestData = { ...body, doctorId };
            const validationErrors = (0, validation_1.validateCreateRequest)(requestData);
            if (validationErrors.length > 0) {
                logger.warn('Validation errors', { validationErrors });
                const errorResponse = errorHandler.handleValidationError(validationErrors, requestId, {
                    operation: 'create_consultation_service',
                    doctorId
                });
                return (0, error_handling_1.withCorsHeaders)(errorResponse);
            }
            logger.info('Creating consultation service', { doctorId, serviceType: requestData.type });
            const serviceId = `${doctorId}#${requestData.type}`;
            const now = new Date().toISOString();
            const consultationService = {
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
                await doc.send(new lib_dynamodb_1.PutCommand({
                    TableName: (0, config_1.getTableName)('consultationServices'),
                    Item: consultationService
                }));
                logger.info('Service created successfully', { serviceId, doctorId });
                const successResponse = errorHandler.formatSuccessResponse(consultationService, requestId, "Consultation service created successfully");
                successResponse.statusCode = 201;
                return (0, error_handling_1.withCorsHeaders)(successResponse);
            }
            catch (error) {
                logger.error('Database error', { error: error.message });
                const errorResponse = errorHandler.handleDatabaseError('create', requestId, error, {
                    operation: 'create_consultation_service',
                    doctorId
                });
                return (0, error_handling_1.withCorsHeaders)(errorResponse);
            }
        }
        // Handle GET requests
        if (doctorServicesMatch && method === "GET") {
            const doctorId = decodeURIComponent(doctorServicesMatch[1]);
            logger.info('Fetching services for doctor', { doctorId });
            // For now, return empty array since we're testing creation
            const successResponse = errorHandler.formatSuccessResponse({
                doctorId,
                services: [],
                count: 0
            }, requestId);
            return (0, error_handling_1.withCorsHeaders)(successResponse);
        }
        logger.warn('Route not found', { path, method });
        const errorResponse = errorHandler.handleNotFoundError('Route', path, requestId, {
            operation: 'route_matching',
            path,
            method
        });
        return (0, error_handling_1.withCorsHeaders)(errorResponse);
    }
    catch (err) {
        logger.error('Unhandled error in handler', { error: err.message });
        const errorResponse = errorHandler.handleInternalError(requestId, err, {
            operation: 'handler_execution',
            path,
            method
        });
        return (0, error_handling_1.withCorsHeaders)(errorResponse);
    }
};
const handler = async (event, context) => {
    const startTime = Date.now();
    try {
        const result = await handlerImpl(event);
        const duration = Date.now() - startTime;
        logger.info('Request completed', {
            requestId: event.requestContext.requestId,
            statusCode: result.statusCode || 200,
            duration
        });
        return result;
    }
    catch (error) {
        const duration = Date.now() - startTime;
        logger.error('Lambda handler error', {
            requestId: event.requestContext.requestId,
            duration,
            error: error.message
        });
        throw error;
    }
};
exports.handler = handler;
//# sourceMappingURL=handler-simple.js.map