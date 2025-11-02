"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handler = void 0;
const lib_dynamodb_1 = require("@aws-sdk/lib-dynamodb");
const index_1 = require("../../../shared/config/index");
const error_handling_1 = require("../../../shared/error-handling");
const referential_integrity_1 = require("../../../shared/referential-integrity");
const logging_1 = require("../../../shared/logging");
const validation_1 = require("./validation");
const SERVICE_NAME = 'doctor-availability';
const doc = (0, index_1.getDynamoDBClient)();
const logger = (0, logging_1.createEnhancedLogger)(SERVICE_NAME);
const errorHandler = (0, error_handling_1.createErrorHandler)(SERVICE_NAME);
const referentialIntegrityService = (0, referential_integrity_1.getReferentialIntegrityService)(SERVICE_NAME);
// Log service initialization
logger.info('Doctor availability service initialized', {
    service: SERVICE_NAME,
    table: (0, index_1.getTableName)('doctorAvailability'),
    operation: 'service_init',
});
const handlerImpl = async (event) => {
    // Handle both API Gateway v1 and v2 event formats
    const path = event.rawPath || event.path || event.requestContext.http?.path || "/";
    const method = event.httpMethod || event.requestContext.http?.method || event.requestContext?.http?.method;
    const requestId = event.requestContext.requestId;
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
            const response = errorHandler.formatSuccessResponse({ message: "CORS preflight" }, requestId);
            return (0, error_handling_1.withCorsHeaders)(response);
        }
        // Create new doctor availability
        if (path === "/doctors/availability" && method === "POST") {
            const monitor = new logging_1.EnhancedPerformanceMonitor(logger, 'create_doctor_availability', logContext);
            const body = event.body ? JSON.parse(event.body) : {};
            const validationErrors = (0, validation_1.validateCreateRequest)(body);
            if (validationErrors.length > 0) {
                monitor.end(false);
                const response = errorHandler.handleValidationError(validationErrors, requestId, {
                    operation: 'create_availability',
                    ...logContext,
                });
                return (0, error_handling_1.withCorsHeaders)(response);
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
                return (0, error_handling_1.withCorsHeaders)(response);
            }
            // Check for duplicate availability
            const availabilityKey = body.isRecurring ? 'recurring' : body.specificDate;
            const duplicateCheck = await referentialIntegrityService.checkDuplicateAvailability(doctorId, availabilityKey, 'availability', doctorContext);
            if (duplicateCheck.isDuplicate) {
                monitor.end(false);
                const response = errorHandler.handleDuplicateError('Doctor availability', 'doctor/date combination', requestId, {
                    operation: 'create_availability',
                    ...doctorContext,
                });
                return (0, error_handling_1.withCorsHeaders)(response);
            }
            // Generate availability ID
            const availabilityId = body.isRecurring
                ? `${doctorId}#recurring`
                : `${doctorId}#${body.specificDate}`;
            const now = new Date().toISOString();
            const availabilityContext = { ...doctorContext, availabilityId };
            const doctorAvailability = {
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
                await doc.send(new lib_dynamodb_1.PutCommand({ TableName: (0, index_1.getTableName)('doctorAvailability'), Item: doctorAvailability }));
                const duration = Date.now() - putStart;
                logger.logDatabaseQuery('put', (0, index_1.getTableName)('doctorAvailability'), true, duration, availabilityContext);
                logger.logBusinessEvent('doctor_availability_creation', true, {
                    availabilityId,
                    isRecurring: body.isRecurring
                }, availabilityContext);
                monitor.end(true, { availabilityId });
                const response = errorHandler.formatSuccessResponse({
                    availabilityId,
                    message: "Doctor availability created successfully",
                    data: doctorAvailability
                }, requestId, "Doctor availability created successfully");
                response.statusCode = 201;
                return (0, error_handling_1.withCorsHeaders)(response);
            }
            catch (error) {
                monitor.endWithError(error);
                const response = errorHandler.handleDatabaseError('create', requestId, error, {
                    operation: 'create_availability',
                    ...availabilityContext,
                });
                return (0, error_handling_1.withCorsHeaders)(response);
            }
        }
        // Handle /doctors/availability/{doctorId} routes (matches CDK configuration)
        const availabilityForDoctorMatch = path.match(/^\/doctors\/availability\/([^\/]+)$/);
        if (availabilityForDoctorMatch) {
            const doctorId = decodeURIComponent(availabilityForDoctorMatch[1]);
            const doctorContext = { ...logContext, doctorId };
            if (!(0, validation_1.validateDoctorId)(doctorId)) {
                const response = errorHandler.handleValidationError(['Invalid doctorId format'], requestId, {
                    operation: 'validate_doctor_id',
                    ...doctorContext,
                });
                return (0, error_handling_1.withCorsHeaders)(response);
            }
            // GET doctor availability
            if (method === "GET") {
                const monitor = new logging_1.EnhancedPerformanceMonitor(logger, 'get_availability_for_doctor', doctorContext);
                logger.logBusinessEvent('doctor_availability_fetch_started', true, { doctorId }, doctorContext);
                let availabilities = [];
                try {
                    const queryStart = Date.now();
                    const result = await doc.send(new lib_dynamodb_1.QueryCommand({
                        TableName: (0, index_1.getTableName)('doctorAvailability'),
                        IndexName: "available-slots-index",
                        KeyConditionExpression: "doctorId = :doctorId",
                        ExpressionAttributeValues: {
                            ":doctorId": doctorId
                        }
                    }));
                    const duration = Date.now() - queryStart;
                    logger.logDatabaseQuery('query', (0, index_1.getTableName)('doctorAvailability'), true, duration, {
                        ...doctorContext,
                        itemCount: result.Items?.length
                    });
                    availabilities = (result.Items || []);
                }
                catch (error) {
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
                const response = errorHandler.formatPaginatedResponse(filteredAvailabilities, filteredAvailabilities.length, requestId);
                return (0, error_handling_1.withCorsHeaders)(response);
            }
            // PUT update doctor availability (for recurring availability)
            if (method === "PUT") {
                const monitor = new logging_1.EnhancedPerformanceMonitor(logger, 'update_availability_for_doctor', doctorContext);
                const body = event.body ? JSON.parse(event.body) : {};
                const updateData = body;
                const validationErrors = (0, validation_1.validateUpdateRequest)(updateData);
                if (validationErrors.length > 0) {
                    monitor.end(false);
                    const response = errorHandler.handleValidationError(validationErrors, requestId, {
                        operation: 'update_availability_for_doctor',
                        ...doctorContext,
                    });
                    return (0, error_handling_1.withCorsHeaders)(response);
                }
                // For updates, we target the recurring availability
                const availabilityId = `${doctorId}#recurring`;
                const availabilityContext = { ...doctorContext, availabilityId };
                logger.logBusinessEvent('doctor_availability_update_started', true, {
                    fieldsToUpdate: Object.keys(body)
                }, availabilityContext);
                try {
                    // Check if availability exists
                    const existingResult = await doc.send(new lib_dynamodb_1.GetCommand({
                        TableName: (0, index_1.getTableName)('doctorAvailability'),
                        Key: { availabilityId }
                    }));
                    if (!existingResult.Item) {
                        monitor.end(false);
                        const response = errorHandler.handleNotFoundError('Doctor availability', availabilityId, requestId, {
                            operation: 'update_availability_for_doctor',
                            ...availabilityContext,
                        });
                        return (0, error_handling_1.withCorsHeaders)(response);
                    }
                    const existingAvailability = existingResult.Item;
                    // Build update expression
                    const expressions = [];
                    const attrVals = {};
                    const attrNames = {};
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
                        return (0, error_handling_1.withCorsHeaders)(response);
                    }
                    // Add updatedAt timestamp
                    i++;
                    expressions.push(`#n${i} = :v${i}`);
                    attrNames[`#n${i}`] = "updatedAt";
                    attrVals[`:v${i}`] = new Date().toISOString();
                    const updateExpr = "SET " + expressions.join(", ");
                    const dbStart = Date.now();
                    const updateResult = await doc.send(new lib_dynamodb_1.UpdateCommand({
                        TableName: (0, index_1.getTableName)('doctorAvailability'),
                        Key: { availabilityId },
                        UpdateExpression: updateExpr,
                        ExpressionAttributeNames: attrNames,
                        ExpressionAttributeValues: attrVals,
                        ReturnValues: "ALL_NEW"
                    }));
                    const duration = Date.now() - dbStart;
                    logger.logDatabaseQuery('update', (0, index_1.getTableName)('doctorAvailability'), true, duration, availabilityContext);
                    logger.logBusinessEvent('doctor_availability_update', true, {
                        fieldsUpdated: Object.keys(body)
                    }, availabilityContext);
                    monitor.end(true);
                    const response = errorHandler.formatSuccessResponse({
                        message: "Doctor availability updated successfully",
                        data: updateResult.Attributes
                    }, requestId, "Doctor availability updated successfully");
                    return (0, error_handling_1.withCorsHeaders)(response);
                }
                catch (error) {
                    monitor.endWithError(error);
                    const response = errorHandler.handleDatabaseError('update', requestId, error, {
                        operation: 'update_availability_for_doctor',
                        ...availabilityContext,
                    });
                    return (0, error_handling_1.withCorsHeaders)(response);
                }
            }
        }
        // Handle doctor-specific availability routes
        const doctorAvailabilityMatch = path.match(/^\/doctors\/([^\/]+)\/availability$/);
        if (doctorAvailabilityMatch) {
            const doctorId = decodeURIComponent(doctorAvailabilityMatch[1]);
            const doctorContext = { ...logContext, doctorId };
            if (!(0, validation_1.validateDoctorId)(doctorId)) {
                const response = errorHandler.handleValidationError(['Invalid doctorId format'], requestId, {
                    operation: 'validate_doctor_id',
                    ...doctorContext,
                });
                return (0, error_handling_1.withCorsHeaders)(response);
            }
            // Get doctor availability
            if (method === "GET") {
                const monitor = new logging_1.EnhancedPerformanceMonitor(logger, 'get_doctor_availability', doctorContext);
                logger.logBusinessEvent('doctor_availability_fetch_started', true, { doctorId }, doctorContext);
                let availabilities = [];
                try {
                    const queryStart = Date.now();
                    const result = await doc.send(new lib_dynamodb_1.QueryCommand({
                        TableName: (0, index_1.getTableName)('doctorAvailability'),
                        IndexName: "available-slots-index",
                        KeyConditionExpression: "doctorId = :doctorId",
                        ExpressionAttributeValues: {
                            ":doctorId": doctorId
                        }
                    }));
                    const duration = Date.now() - queryStart;
                    logger.logDatabaseQuery('query', (0, index_1.getTableName)('doctorAvailability'), true, duration, {
                        ...doctorContext,
                        itemCount: result.Items?.length
                    });
                    availabilities = (result.Items || []);
                }
                catch (error) {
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
                const response = errorHandler.formatPaginatedResponse(filteredAvailabilities, filteredAvailabilities.length, requestId);
                return (0, error_handling_1.withCorsHeaders)(response);
            }
            // Create doctor availability (alternative route pattern)
            if (method === "POST") {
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
                        return (0, error_handling_1.withCorsHeaders)(response);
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
                        return (0, error_handling_1.withCorsHeaders)(response);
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
                    logger.info('Saving availability to DynamoDB', { ...doctorContext, availabilityId });
                    // Convert boolean to string for DynamoDB compatibility
                    const dbItem = {
                        ...doctorAvailability,
                        isRecurring: doctorAvailability.isRecurring.toString()
                    };
                    await doc.send(new lib_dynamodb_1.PutCommand({
                        TableName: (0, index_1.getTableName)('doctorAvailability'),
                        Item: dbItem
                    }));
                    logger.info('Doctor availability created successfully', { ...doctorContext, availabilityId });
                    const response = {
                        statusCode: 201,
                        body: JSON.stringify({
                            success: true,
                            data: doctorAvailability,
                            message: "Doctor availability created successfully",
                            requestId
                        })
                    };
                    return (0, error_handling_1.withCorsHeaders)(response);
                }
                catch (error) {
                    logger.error('Error creating doctor availability', doctorContext, error);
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
                    return (0, error_handling_1.withCorsHeaders)(response);
                }
            }
            // Update doctor availability (for recurring availability)
            if (method === "PUT") {
                const monitor = new logging_1.EnhancedPerformanceMonitor(logger, 'update_doctor_availability', doctorContext);
                const body = event.body ? JSON.parse(event.body) : {};
                const updateData = body;
                const validationErrors = (0, validation_1.validateUpdateRequest)(updateData);
                if (validationErrors.length > 0) {
                    monitor.end(false);
                    const response = errorHandler.handleValidationError(validationErrors, requestId, {
                        operation: 'update_availability',
                        ...doctorContext,
                    });
                    return (0, error_handling_1.withCorsHeaders)(response);
                }
                // For updates, we target the recurring availability
                const availabilityId = `${doctorId}#recurring`;
                const availabilityContext = { ...doctorContext, availabilityId };
                logger.logBusinessEvent('doctor_availability_update_started', true, {
                    fieldsToUpdate: Object.keys(body)
                }, availabilityContext);
                try {
                    // Check if availability exists
                    const existingResult = await doc.send(new lib_dynamodb_1.GetCommand({
                        TableName: (0, index_1.getTableName)('doctorAvailability'),
                        Key: { availabilityId }
                    }));
                    if (!existingResult.Item) {
                        monitor.end(false);
                        const response = errorHandler.handleNotFoundError('Doctor availability', availabilityId, requestId, {
                            operation: 'update_availability',
                            ...availabilityContext,
                        });
                        return (0, error_handling_1.withCorsHeaders)(response);
                    }
                    const existingAvailability = existingResult.Item;
                    // Build update expression
                    const expressions = [];
                    const attrVals = {};
                    const attrNames = {};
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
                        return (0, error_handling_1.withCorsHeaders)(response);
                    }
                    // Add updatedAt timestamp
                    i++;
                    expressions.push(`#n${i} = :v${i}`);
                    attrNames[`#n${i}`] = "updatedAt";
                    attrVals[`:v${i}`] = new Date().toISOString();
                    const updateExpr = "SET " + expressions.join(", ");
                    const dbStart = Date.now();
                    const updateResult = await doc.send(new lib_dynamodb_1.UpdateCommand({
                        TableName: (0, index_1.getTableName)('doctorAvailability'),
                        Key: { availabilityId },
                        UpdateExpression: updateExpr,
                        ExpressionAttributeNames: attrNames,
                        ExpressionAttributeValues: attrVals,
                        ReturnValues: "ALL_NEW"
                    }));
                    const duration = Date.now() - dbStart;
                    logger.logDatabaseQuery('update', (0, index_1.getTableName)('doctorAvailability'), true, duration, availabilityContext);
                    logger.logBusinessEvent('doctor_availability_update', true, {
                        fieldsUpdated: Object.keys(body)
                    }, availabilityContext);
                    monitor.end(true);
                    const response = errorHandler.formatSuccessResponse({
                        message: "Doctor availability updated successfully",
                        data: updateResult.Attributes
                    }, requestId, "Doctor availability updated successfully");
                    return (0, error_handling_1.withCorsHeaders)(response);
                }
                catch (error) {
                    monitor.endWithError(error);
                    const response = errorHandler.handleDatabaseError('update', requestId, error, {
                        operation: 'update_availability',
                        ...availabilityContext,
                    });
                    return (0, error_handling_1.withCorsHeaders)(response);
                }
            }
        }
        logger.warn('Route not found', { ...logContext, operation: 'route_not_found' });
        const response = errorHandler.handleNotFoundError('Route', path, requestId, {
            operation: 'route_not_found',
            ...logContext,
        });
        return (0, error_handling_1.withCorsHeaders)(response);
    }
    catch (err) {
        logger.error('Unhandled error in handler', { ...logContext, operation: 'unhandled_error' }, err);
        const response = errorHandler.handleInternalError(requestId, err, {
            operation: 'unhandled_error',
            ...logContext,
        });
        return (0, error_handling_1.withCorsHeaders)(response);
    }
};
// Export handler with enhanced logging middleware
const handler = async (event, context) => {
    const startTime = Date.now();
    try {
        const result = await handlerImpl(event);
        const duration = Date.now() - startTime;
        logger.logApiResponse(event.requestContext.http?.method || 'UNKNOWN', event.rawPath || 'UNKNOWN', result.statusCode || 200, duration, {
            requestId: event.requestContext.requestId,
            service: SERVICE_NAME,
        });
        return result;
    }
    catch (error) {
        const duration = Date.now() - startTime;
        logger.error('Lambda handler error', {
            requestId: event.requestContext.requestId,
            service: SERVICE_NAME,
            duration,
            operation: 'lambda_handler_error',
        }, error);
        throw error;
    }
};
exports.handler = handler;
//# sourceMappingURL=handler.js.map