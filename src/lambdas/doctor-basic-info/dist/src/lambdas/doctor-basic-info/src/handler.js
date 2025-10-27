"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handler = void 0;
const lib_dynamodb_1 = require("@aws-sdk/lib-dynamodb");
const config_1 = require("./config");
const uuid_1 = require("uuid");
const validation_1 = require("./validation");
const referential_integrity_1 = require("./referential-integrity");
const error_handler_1 = require("./error-handler");
const logger_1 = require("../../../shared/logger");
const TABLE = process.env.DOCTOR_BASIC_INFO_TABLE || "DoctorBasicInfoTable";
const doc = (0, config_1.getDynamoDBClient)();
const logger = (0, logger_1.createLogger)(process.env.SERVICE_NAME || 'doctor-basic-info');
const referentialIntegrityService = new referential_integrity_1.ReferentialIntegrityService();
// Ensure DynamoDB is using local endpoint in test environment
if (process.env.DYNAMODB_ENDPOINT) {
    logger.info("Using local DynamoDB endpoint", { endpoint: process.env.DYNAMODB_ENDPOINT });
}
function jsonResponse(statusCode, body) {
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
const handlerImpl = async (event) => {
    const path = event.rawPath || event.requestContext.http?.path || "/";
    const method = event.requestContext.http?.method || event.requestContext?.http?.method;
    const requestId = event.requestContext.requestId;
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
            const monitor = new logger_1.PerformanceMonitor(logger, 'create_doctor_basic_info', logContext);
            const body = event.body ? JSON.parse(event.body) : {};
            const validationErrors = (0, validation_1.validateCreateRequest)(body);
            if (validationErrors.length > 0) {
                logger.logValidationError(validationErrors, logContext);
                monitor.end(false);
                return jsonResponse(400, error_handler_1.ErrorHandler.handleValidationError(validationErrors, requestId));
            }
            logger.info('Processing doctor basic info creation request', {
                ...logContext,
                name: body.name,
                location: body.location
            });
            // Check for duplicate doctor in same location
            const isDuplicate = await referentialIntegrityService.checkDuplicateDoctor(body.name, body.location);
            if (isDuplicate) {
                logger.warn('Doctor creation attempt with duplicate name/location', {
                    ...logContext,
                    name: body.name,
                    location: body.location
                });
                monitor.end(false);
                return jsonResponse(409, error_handler_1.ErrorHandler.handleDuplicateError('Doctor', 'name/location combination', requestId));
            }
            const doctorId = (0, uuid_1.v4)();
            const now = new Date().toISOString();
            const doctorContext = { ...logContext, doctorId };
            const doctorBasicInfo = {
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
            await doc.send(new lib_dynamodb_1.PutCommand({ TableName: TABLE, Item: doctorBasicInfo }));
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
            const monitor = new logger_1.PerformanceMonitor(logger, 'get_doctors_basic_info', logContext);
            const queryParams = event.queryStringParameters || {};
            const limit = parseInt(queryParams.limit || "20");
            const lastEvaluatedKey = queryParams.lastEvaluatedKey;
            logger.info('Fetching doctors basic info list', {
                ...logContext,
                limit,
                hasLastKey: !!lastEvaluatedKey
            });
            const scanParams = {
                TableName: TABLE,
                Limit: Math.min(limit, 100) // Cap at 100 items per request
            };
            if (lastEvaluatedKey) {
                try {
                    scanParams.ExclusiveStartKey = JSON.parse(decodeURIComponent(lastEvaluatedKey));
                }
                catch (error) {
                    logger.logValidationError(['Invalid lastEvaluatedKey format'], logContext);
                    monitor.end(false);
                    return jsonResponse(400, { message: "Invalid pagination key" });
                }
            }
            const dbStart = Date.now();
            const result = await doc.send(new lib_dynamodb_1.ScanCommand(scanParams));
            logger.logDatabaseOperation('scan', TABLE, true, Date.now() - dbStart, {
                ...logContext,
                itemCount: result.Items?.length
            });
            const response = {
                items: (result.Items || []),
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
                const monitor = new logger_1.PerformanceMonitor(logger, 'get_doctor_basic_info', doctorContext);
                logger.info('Fetching doctor basic info', doctorContext);
                const dbStart = Date.now();
                const result = await doc.send(new lib_dynamodb_1.GetCommand({
                    TableName: TABLE,
                    Key: { doctorId }
                }));
                logger.logDatabaseOperation('get', TABLE, true, Date.now() - dbStart, doctorContext);
                if (!result.Item) {
                    logger.warn('Doctor basic info not found', doctorContext);
                    monitor.end(false);
                    return jsonResponse(404, error_handler_1.ErrorHandler.handleNotFoundError('Doctor', doctorId, requestId));
                }
                monitor.end(true);
                return jsonResponse(200, result.Item);
            }
            // Update doctor basic info
            if (method === "PUT") {
                const monitor = new logger_1.PerformanceMonitor(logger, 'update_doctor_basic_info', doctorContext);
                const body = event.body ? JSON.parse(event.body) : {};
                const updateData = body;
                const validationErrors = (0, validation_1.validateUpdateRequest)(updateData);
                if (validationErrors.length > 0) {
                    logger.logValidationError(validationErrors, doctorContext);
                    monitor.end(false);
                    return jsonResponse(400, error_handler_1.ErrorHandler.handleValidationError(validationErrors, requestId));
                }
                logger.info('Updating doctor basic info', {
                    ...doctorContext,
                    fieldsToUpdate: Object.keys(body)
                });
                // Check if doctor exists first
                const existingResult = await doc.send(new lib_dynamodb_1.GetCommand({
                    TableName: TABLE,
                    Key: { doctorId }
                }));
                if (!existingResult.Item) {
                    logger.warn('Attempted to update non-existent doctor', doctorContext);
                    monitor.end(false);
                    return jsonResponse(404, error_handler_1.ErrorHandler.handleNotFoundError('Doctor', doctorId, requestId));
                }
                // Check for duplicate if name or location is being updated
                if (updateData.name || updateData.location) {
                    const currentDoctor = existingResult.Item;
                    const newName = updateData.name || currentDoctor.name;
                    const newLocation = updateData.location || currentDoctor.location;
                    const isDuplicate = await referentialIntegrityService.checkDuplicateDoctor(newName, newLocation, doctorId);
                    if (isDuplicate) {
                        logger.warn('Doctor update attempt would create duplicate name/location', {
                            ...doctorContext,
                            name: newName,
                            location: newLocation
                        });
                        monitor.end(false);
                        return jsonResponse(409, error_handler_1.ErrorHandler.handleDuplicateError('Doctor', 'name/location combination', requestId));
                    }
                }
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
                await doc.send(new lib_dynamodb_1.UpdateCommand({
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
                const monitor = new logger_1.PerformanceMonitor(logger, 'delete_doctor_basic_info', doctorContext);
                logger.info('Deleting doctor basic info', doctorContext);
                // Check if doctor exists first
                const existingResult = await doc.send(new lib_dynamodb_1.GetCommand({
                    TableName: TABLE,
                    Key: { doctorId }
                }));
                if (!existingResult.Item) {
                    logger.warn('Attempted to delete non-existent doctor', doctorContext);
                    monitor.end(false);
                    return jsonResponse(404, error_handler_1.ErrorHandler.handleNotFoundError('Doctor', doctorId, requestId));
                }
                // Validate referential integrity before deletion
                const integrityCheck = await referentialIntegrityService.validateDoctorDeletion(doctorId);
                if (!integrityCheck.canDelete) {
                    logger.warn('Doctor deletion blocked by referential integrity', {
                        ...doctorContext,
                        relatedTables: integrityCheck.relatedTables
                    });
                    monitor.end(false);
                    return jsonResponse(409, error_handler_1.ErrorHandler.handleReferentialIntegrityError(doctorId, integrityCheck.relatedTables, requestId));
                }
                const dbStart = Date.now();
                await doc.send(new lib_dynamodb_1.DeleteCommand({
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
    }
    catch (err) {
        logger.error('Unhandled error in handler', logContext, err);
        // Ensure we always return a valid JSON response
        try {
            return jsonResponse(500, error_handler_1.ErrorHandler.handleInternalError(err, requestId));
        }
        catch (responseError) {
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
exports.handler = (0, logger_1.withLogging)(handlerImpl, logger);
//# sourceMappingURL=handler.js.map