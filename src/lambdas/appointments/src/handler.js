"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handler = void 0;
// Use shared infrastructure components for configuration, error handling, logging, and validation
const error_handling_1 = require("../../../shared/error-handling");
const logger_1 = require("../../../shared/logger");
// Import Prisma services
const appointment_service_1 = require("../../../lib/appointment-service");
const appointment_business_logic_service_1 = require("../../../lib/appointment-business-logic-service");
const prisma_service_1 = require("../../../lib/prisma-service");
const SERVICE_NAME = 'appointments';
const logger = (0, logger_1.createLogger)(SERVICE_NAME);
const errorHandler = (0, error_handling_1.createErrorHandler)(SERVICE_NAME);
// Helper function to convert camelCase keys to snake_case
function toSnakeCase(obj) {
    if (obj === null || obj === undefined) {
        return obj;
    }
    if (obj instanceof Date) {
        return obj.toISOString();
    }
    if (Array.isArray(obj)) {
        return obj.map(item => toSnakeCase(item));
    }
    if (typeof obj === 'object') {
        const snakeCaseObj = {};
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
// Initialize Prisma services
let appointmentService = null;
let appointmentBusinessLogicService = null;
async function getAppointmentService() {
    if (!appointmentService) {
        const prisma = (0, prisma_service_1.getPrisma)();
        appointmentService = new appointment_service_1.AppointmentService(prisma);
    }
    return appointmentService;
}
async function getAppointmentBusinessLogicService() {
    if (!appointmentBusinessLogicService) {
        const prisma = (0, prisma_service_1.getPrisma)();
        appointmentBusinessLogicService = new appointment_business_logic_service_1.AppointmentBusinessLogicService(prisma);
    }
    return appointmentBusinessLogicService;
}
function jsonResponse(statusCode, body) {
    return (0, error_handling_1.withCorsHeaders)({
        statusCode,
        body
    });
}
function validateAppointmentCreate(data) {
    const errors = [];
    // Required field validations
    if (!data.clientId || typeof data.clientId !== 'string' || data.clientId.trim().length === 0) {
        errors.push("Client ID is required and must be a non-empty string");
    }
    if (!data.therapistId || typeof data.therapistId !== 'string' || data.therapistId.trim().length === 0) {
        errors.push("Therapist ID is required and must be a non-empty string");
    }
    if (!data.startTime || typeof data.startTime !== 'string') {
        errors.push("Start time is required and must be a valid ISO string");
    }
    else {
        const startTime = new Date(data.startTime);
        if (isNaN(startTime.getTime())) {
            errors.push("Invalid start time format - must be a valid ISO date string");
        }
        else if (startTime < new Date()) {
            errors.push("Start time cannot be in the past");
        }
    }
    if (!data.endTime || typeof data.endTime !== 'string') {
        errors.push("End time is required and must be a valid ISO string");
    }
    else {
        const endTime = new Date(data.endTime);
        if (isNaN(endTime.getTime())) {
            errors.push("Invalid end time format - must be a valid ISO date string");
        }
    }
    // Validate time range
    if (data.startTime && data.endTime) {
        const startTime = new Date(data.startTime);
        const endTime = new Date(data.endTime);
        if (startTime >= endTime) {
            errors.push("Start time must be before end time");
        }
    }
    // Optional field validations
    if (data.type !== undefined && typeof data.type !== 'string') {
        errors.push("Type must be a string");
    }
    if (data.notes !== undefined && typeof data.notes !== 'string') {
        errors.push("Notes must be a string");
    }
    return {
        isValid: errors.length === 0,
        errors
    };
}
function validateAppointmentUpdate(data) {
    const errors = [];
    // Validate appointment status if provided
    if (data.status !== undefined) {
        const validStatuses = ['scheduled', 'confirmed', 'in-progress', 'completed', 'cancelled', 'no-show'];
        if (!validStatuses.includes(data.status)) {
            errors.push(`Appointment status must be one of: ${validStatuses.join(', ')}`);
        }
    }
    // Validate start time if provided
    if (data.startTime !== undefined) {
        if (typeof data.startTime !== 'string') {
            errors.push("Start time must be a valid ISO string");
        }
        else {
            const startTime = new Date(data.startTime);
            if (isNaN(startTime.getTime())) {
                errors.push("Invalid start time format - must be a valid ISO date string");
            }
        }
    }
    // Validate end time if provided
    if (data.endTime !== undefined) {
        if (typeof data.endTime !== 'string') {
            errors.push("End time must be a valid ISO string");
        }
        else {
            const endTime = new Date(data.endTime);
            if (isNaN(endTime.getTime())) {
                errors.push("Invalid end time format - must be a valid ISO date string");
            }
        }
    }
    // Validate time range if both provided
    if (data.startTime && data.endTime) {
        const startTime = new Date(data.startTime);
        const endTime = new Date(data.endTime);
        if (startTime >= endTime) {
            errors.push("Start time must be before end time");
        }
    }
    // Validate string fields if provided
    const stringFields = ['type', 'notes', 'videoRoomUrl', 'videoRoomId', 'cancellationReason'];
    stringFields.forEach(field => {
        if (data[field] !== undefined && typeof data[field] !== 'string') {
            errors.push(`${field} must be a string`);
        }
    });
    return {
        isValid: errors.length === 0,
        errors
    };
}
function parseFilters(queryParams) {
    const filters = {};
    if (!queryParams)
        return filters;
    if (queryParams.status) {
        const statuses = queryParams.status.split(',');
        filters.status = statuses.length === 1 ? statuses[0] : statuses;
    }
    if (queryParams.startTime) {
        filters.startTime = queryParams.startTime;
    }
    if (queryParams.endTime) {
        let endTime = queryParams.endTime;
        // Auto-adjust endTime to end-of-day if it's at midnight (00:00:00.000Z)
        // This makes date-only filters inclusive of the entire end date
        const endDate = new Date(endTime);
        if (endDate.getUTCHours() === 0 &&
            endDate.getUTCMinutes() === 0 &&
            endDate.getUTCSeconds() === 0 &&
            endDate.getUTCMilliseconds() === 0) {
            // Set to end of day: 23:59:59.999Z
            endDate.setUTCHours(23, 59, 59, 999);
            endTime = endDate.toISOString();
        }
        filters.endTime = endTime;
    }
    if (queryParams.clientId) {
        filters.clientId = queryParams.clientId;
    }
    if (queryParams.therapistId) {
        filters.therapistId = queryParams.therapistId;
    }
    return filters;
}
const handlerImpl = async (event) => {
    // Handle both API Gateway v1 and v2 event formats
    const path = event.rawPath || event.path || event.requestContext.http?.path || "/";
    const method = event.httpMethod || event.requestContext.http?.method || event.requestContext?.http?.method;
    const requestId = event.requestContext.requestId || event.requestContext?.requestId;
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
        // Create a new Razorpay Order
        if (path === "/appointments/order" && method === "POST") {
            const monitor = new logger_1.PerformanceMonitor(logger, 'create_razorpay_order', logContext);
            try {
                const body = event.body ? JSON.parse(event.body) : {};
                if (!body.amount) {
                    monitor.end(false);
                    return jsonResponse(400, JSON.stringify({
                        success: false,
                        error: { code: 'VALIDATION_ERROR', message: 'amount is required' },
                        requestId,
                        timestamp: new Date().toISOString()
                    }));
                }
                // Use require inside the handler to avoid top-level issues and types
                const Razorpay = require('razorpay');
                const instance = new Razorpay({
                    key_id: process.env.RAZORPAY_KEY_ID || 'rzp_test_YourTempKeyId',
                    key_secret: process.env.RAZORPAY_KEY_SECRET || 'YourTempSecretKey'
                });
                const options = {
                    amount: Math.round(body.amount * 100), // amount in the smallest currency unit
                    currency: body.currency || "INR",
                    receipt: "rcpt_" + Date.now() + "_" + Math.floor(Math.random() * 1000)
                };
                const order = await instance.orders.create(options);
                logger.info('Razorpay order created successfully', { ...logContext, orderId: order.id });
                monitor.end(true);
                return jsonResponse(201, JSON.stringify({
                    success: true,
                    data: {
                        orderId: order.id,
                        amount: order.amount,
                        currency: order.currency
                    },
                    requestId,
                    timestamp: new Date().toISOString()
                }));
            }
            catch (error) {
                logger.error('Failed to create Razorpay order', {
                    ...logContext,
                    error: error instanceof Error ? error.message : String(error),
                });
                monitor.end(false);
                const errorResponse = errorHandler.handleInternalError(requestId, error instanceof Error ? error : new Error(String(error)), { operation: 'create_razorpay_order', ...logContext });
                return jsonResponse(errorResponse.statusCode, errorResponse.body);
            }
        }
        // Create a new appointment
        if (path === "/appointments" && method === "POST") {
            const monitor = new logger_1.PerformanceMonitor(logger, 'create_appointment', logContext);
            const body = event.body ? JSON.parse(event.body) : {};
            const validationResult = validateAppointmentCreate(body);
            if (!validationResult.isValid) {
                logger.logValidationError(validationResult.errors, logContext);
                monitor.end(false);
                const errorResponse = errorHandler.handleValidationError(validationResult.errors, requestId, {
                    operation: 'create_appointment',
                    ...logContext
                });
                return jsonResponse(errorResponse.statusCode, errorResponse.body);
            }
            const appointmentContext = {
                ...logContext,
                clientId: body.clientId,
                therapistId: body.therapistId
            };
            logger.info('Processing appointment creation request', appointmentContext);
            try {
                const appointmentService = await getAppointmentService();
                // Create appointment with validation
                const appointmentData = {
                    therapistId: parseInt(body.therapistId, 10),
                    clientId: body.clientId ? parseInt(body.clientId, 10) : undefined,
                    startTime: new Date(body.startTime),
                    endTime: new Date(body.endTime),
                    type: body.type || 'individual',
                    notes: body.notes,
                };
                const appointment = await appointmentService.createAppointmentWithValidation(appointmentData);
                logger.logBusinessLogic('appointment_creation', true, {
                    appointmentId: appointment.id.toString(),
                    therapistId: appointment.therapistId.toString(),
                    clientId: appointment.clientId?.toString(),
                    startTime: appointment.startTime
                }, appointmentContext);
                monitor.end(true, { appointmentId: appointment.id.toString() });
                // Convert to snake_case for API response
                const responseAppointment = toSnakeCase(appointment);
                const successResponse = errorHandler.createSuccessResponse(responseAppointment, requestId, "Appointment created successfully");
                return jsonResponse(201, JSON.stringify(successResponse));
            }
            catch (error) {
                const errorMessage = error instanceof Error ? error.message : String(error);
                // Handle scheduling conflicts as 409 Conflict
                if (errorMessage.includes('Scheduling conflict')) {
                    logger.warn('Appointment creation failed - scheduling conflict', {
                        ...appointmentContext,
                        error: errorMessage
                    });
                    return jsonResponse(409, JSON.stringify({
                        success: false,
                        error: {
                            code: 'SCHEDULING_CONFLICT',
                            message: errorMessage
                        },
                        requestId,
                        timestamp: new Date().toISOString()
                    }));
                }
                logger.error('Appointment creation failed', {
                    ...appointmentContext,
                    error: errorMessage,
                });
                const errorResponse = errorHandler.handleInternalError(requestId, error instanceof Error ? error : new Error(String(error)), {
                    operation: 'create_appointment',
                    ...appointmentContext
                });
                return jsonResponse(errorResponse.statusCode, errorResponse.body);
            }
        }
        // Get all appointments with filters
        if (path === "/appointments" && method === "GET") {
            const monitor = new logger_1.PerformanceMonitor(logger, 'get_appointments', logContext);
            const filters = parseFilters(event.queryStringParameters || null);
            logger.info('Fetching appointments with filters', { ...logContext, filters });
            try {
                const appointmentService = await getAppointmentService();
                const { appointments, total } = await appointmentService.getAppointments(20, 0, {
                    therapistId: filters.therapistId ? parseInt(filters.therapistId, 10) : undefined,
                    clientId: filters.clientId ? parseInt(filters.clientId, 10) : undefined,
                    status: Array.isArray(filters.status) ? filters.status[0] : filters.status,
                    startDate: filters.startTime ? new Date(filters.startTime) : undefined,
                    endDate: filters.endTime ? new Date(filters.endTime) : undefined,
                });
                monitor.end(true, { itemCount: appointments.length });
                const transformedAppointments = appointments.map(apt => toSnakeCase(apt));
                const successResponse = errorHandler.formatPaginatedResponse(transformedAppointments, total, requestId);
                return jsonResponse(successResponse.statusCode, successResponse.body);
            }
            catch (error) {
                logger.error('Failed to fetch appointments', {
                    ...logContext,
                    error: error instanceof Error ? error.message : String(error),
                });
                const errorResponse = errorHandler.handleInternalError(requestId, error instanceof Error ? error : new Error(String(error)), {
                    operation: 'get_appointments',
                    ...logContext
                });
                return jsonResponse(errorResponse.statusCode, errorResponse.body);
            }
        }
        // Get appointments for a specific therapist
        if (path === "/appointments/therapist" && method === "GET") {
            const monitor = new logger_1.PerformanceMonitor(logger, 'get_therapist_appointments', logContext);
            const therapistId = (event.queryStringParameters || {})["therapistId"];
            if (!therapistId) {
                logger.logValidationError(['therapistId query parameter required'], logContext);
                monitor.end(false);
                const errorResponse = errorHandler.handleValidationError(['therapistId query parameter is required'], requestId, {
                    operation: 'get_therapist_appointments',
                    ...logContext
                });
                return jsonResponse(errorResponse.statusCode, errorResponse.body);
            }
            const therapistContext = { ...logContext, therapistId };
            logger.info('Fetching appointments for therapist', therapistContext);
            try {
                const appointmentService = await getAppointmentService();
                // Parse filters from query parameters
                const filters = parseFilters(event.queryStringParameters || null);
                const appointments = await appointmentService.getTherapistAppointments(parseInt(therapistId, 10), 20, {
                    status: Array.isArray(filters.status) ? filters.status[0] : filters.status,
                    startDate: filters.startTime ? new Date(filters.startTime) : undefined,
                    endDate: filters.endTime ? new Date(filters.endTime) : undefined,
                });
                monitor.end(true, { itemCount: appointments.length });
                const transformedAppointments = appointments.map(apt => toSnakeCase(apt));
                const successResponse = errorHandler.formatPaginatedResponse(transformedAppointments, appointments.length, requestId);
                return jsonResponse(successResponse.statusCode, successResponse.body);
            }
            catch (error) {
                logger.error('Failed to fetch therapist appointments', {
                    ...therapistContext,
                    error: error instanceof Error ? error.message : String(error),
                });
                const errorResponse = errorHandler.handleInternalError(requestId, error instanceof Error ? error : new Error(String(error)), {
                    operation: 'get_therapist_appointments',
                    ...therapistContext
                });
                return jsonResponse(errorResponse.statusCode, errorResponse.body);
            }
        }
        // Get appointments for a specific client/patient
        if ((path === "/appointments/client" || path === "/appointments/patient") && method === "GET") {
            const monitor = new logger_1.PerformanceMonitor(logger, 'get_client_appointments', logContext);
            const clientId = (event.queryStringParameters || {})["clientId"] || (event.queryStringParameters || {})["patientId"];
            if (!clientId) {
                logger.logValidationError(['clientId or patientId query parameter required'], logContext);
                monitor.end(false);
                const errorResponse = errorHandler.handleValidationError(['clientId or patientId query parameter is required'], requestId, {
                    operation: 'get_client_appointments',
                    ...logContext
                });
                return jsonResponse(errorResponse.statusCode, errorResponse.body);
            }
            const clientContext = { ...logContext, clientId };
            logger.info('Fetching appointments for client', clientContext);
            try {
                const appointmentService = await getAppointmentService();
                // Parse filters from query parameters
                const filters = parseFilters(event.queryStringParameters || null);
                const appointments = await appointmentService.getClientAppointments(parseInt(clientId, 10), 20, {
                    status: Array.isArray(filters.status) ? filters.status[0] : filters.status,
                    startDate: filters.startTime ? new Date(filters.startTime) : undefined,
                    endDate: filters.endTime ? new Date(filters.endTime) : undefined,
                });
                monitor.end(true, { itemCount: appointments.length });
                const transformedAppointments = appointments.map(apt => toSnakeCase(apt));
                const successResponse = errorHandler.formatPaginatedResponse(transformedAppointments, appointments.length, requestId);
                return jsonResponse(successResponse.statusCode, successResponse.body);
            }
            catch (error) {
                logger.error('Failed to fetch client appointments', {
                    ...clientContext,
                    error: error instanceof Error ? error.message : String(error),
                });
                const errorResponse = errorHandler.handleInternalError(requestId, error instanceof Error ? error : new Error(String(error)), {
                    operation: 'get_client_appointments',
                    ...clientContext
                });
                return jsonResponse(errorResponse.statusCode, errorResponse.body);
            }
        }
        // Handle appointment-specific routes (MUST come after specific routes like /appointments/client, /appointments/patient and /appointments/therapist)
        const appointmentIdMatch = path.match(/^\/appointments\/([^\/]+)(\/.*)?$/);
        if (appointmentIdMatch && !path.includes('/client') && !path.includes('/therapist') && !path.includes('/patient')) {
            const appointmentId = parseInt(decodeURIComponent(appointmentIdMatch[1]), 10);
            const subPath = appointmentIdMatch[2] || "";
            const appointmentContext = { ...logContext, appointmentId: appointmentId.toString() };
            // Get specific appointment details
            if (subPath === "" && method === "GET") {
                const monitor = new logger_1.PerformanceMonitor(logger, 'get_appointment', appointmentContext);
                logger.info('Fetching appointment details', appointmentContext);
                try {
                    const appointmentService = await getAppointmentService();
                    const appointment = await appointmentService.getAppointmentById(appointmentId);
                    if (!appointment) {
                        logger.warn('Appointment not found', appointmentContext);
                        monitor.end(false);
                        const errorResponse = errorHandler.handleNotFoundError('Appointment', appointmentId.toString(), requestId, {
                            operation: 'get_appointment',
                            ...appointmentContext
                        });
                        return jsonResponse(errorResponse.statusCode, errorResponse.body);
                    }
                    monitor.end(true);
                    const responseAppointment = toSnakeCase(appointment);
                    const successResponse = errorHandler.formatSuccessResponse(responseAppointment, requestId);
                    return jsonResponse(successResponse.statusCode, successResponse.body);
                }
                catch (error) {
                    logger.error('Failed to fetch appointment', {
                        ...appointmentContext,
                        error: error instanceof Error ? error.message : String(error),
                    });
                    const errorResponse = errorHandler.handleInternalError(requestId, error instanceof Error ? error : new Error(String(error)), {
                        operation: 'get_appointment',
                        ...appointmentContext
                    });
                    return jsonResponse(errorResponse.statusCode, errorResponse.body);
                }
            }
            // Update appointment
            if (subPath === "" && method === "PUT") {
                const monitor = new logger_1.PerformanceMonitor(logger, 'update_appointment', appointmentContext);
                const body = event.body ? JSON.parse(event.body) : {};
                const updateData = body;
                const validationResult = validateAppointmentUpdate(updateData);
                if (!validationResult.isValid) {
                    logger.logValidationError(validationResult.errors, appointmentContext);
                    monitor.end(false);
                    const errorResponse = errorHandler.handleValidationError(validationResult.errors, requestId, {
                        operation: 'update_appointment',
                        ...appointmentContext
                    });
                    return jsonResponse(errorResponse.statusCode, errorResponse.body);
                }
                logger.info('Updating appointment', { ...appointmentContext, fieldsToUpdate: Object.keys(body) });
                try {
                    const appointmentService = await getAppointmentService();
                    const businessLogicService = await getAppointmentBusinessLogicService();
                    // Get existing appointment
                    const existing = await appointmentService.getAppointmentById(appointmentId);
                    if (!existing) {
                        logger.warn('Appointment not found for update', appointmentContext);
                        monitor.end(false);
                        const errorResponse = errorHandler.handleNotFoundError('Appointment', appointmentId.toString(), requestId, {
                            operation: 'update_appointment',
                            ...appointmentContext
                        });
                        return jsonResponse(errorResponse.statusCode, errorResponse.body);
                    }
                    // Validate status transition if status is being updated
                    if (updateData.status) {
                        const validation = businessLogicService.validateStatusTransition(existing.status, updateData.status);
                        if (!validation.isValid) {
                            logger.warn('Invalid status transition', {
                                ...appointmentContext,
                                currentStatus: existing.status,
                                newStatus: updateData.status,
                                error: validation.error,
                            });
                            monitor.end(false);
                            const errorResponse = errorHandler.handleValidationError([validation.error || 'Invalid status transition'], requestId, {
                                operation: 'update_appointment',
                                ...appointmentContext
                            });
                            return jsonResponse(errorResponse.statusCode, errorResponse.body);
                        }
                        // If transitioning to in-progress, create video room if needed
                        if (updateData.status === 'in-progress' && !existing.videoRoomUrl) {
                            const updated = await businessLogicService.updateAppointmentWithVideoRoom(appointmentId);
                            logger.logBusinessLogic('appointment_update', true, {
                                fieldsUpdated: Object.keys(body),
                                videoRoomCreated: true
                            }, appointmentContext);
                            monitor.end(true);
                            const responseAppointment = toSnakeCase(updated);
                            const successResponse = errorHandler.formatSuccessResponse(responseAppointment, requestId, "Appointment updated successfully with video room");
                            return jsonResponse(successResponse.statusCode, successResponse.body);
                        }
                    }
                    // Build update data
                    const updatePayload = {};
                    if (updateData.status)
                        updatePayload.status = updateData.status;
                    if (updateData.startTime)
                        updatePayload.startTime = new Date(updateData.startTime);
                    if (updateData.endTime)
                        updatePayload.endTime = new Date(updateData.endTime);
                    if (updateData.type)
                        updatePayload.type = updateData.type;
                    if (updateData.notes)
                        updatePayload.notes = updateData.notes;
                    if (updateData.videoRoomUrl)
                        updatePayload.videoRoomUrl = updateData.videoRoomUrl;
                    if (updateData.videoRoomId)
                        updatePayload.videoRoomId = updateData.videoRoomId;
                    if (updateData.cancellationReason)
                        updatePayload.cancellationReason = updateData.cancellationReason;
                    const appointment = await appointmentService.updateAppointment(appointmentId, updatePayload);
                    logger.logBusinessLogic('appointment_update', true, { fieldsUpdated: Object.keys(body) }, appointmentContext);
                    monitor.end(true);
                    const responseAppointment = toSnakeCase(appointment);
                    const successResponse = errorHandler.formatSuccessResponse(responseAppointment, requestId, "Appointment updated successfully");
                    return jsonResponse(successResponse.statusCode, successResponse.body);
                }
                catch (error) {
                    logger.error('Failed to update appointment', {
                        ...appointmentContext,
                        error: error instanceof Error ? error.message : String(error),
                    });
                    const errorResponse = errorHandler.handleInternalError(requestId, error instanceof Error ? error : new Error(String(error)), {
                        operation: 'update_appointment',
                        ...appointmentContext
                    });
                    return jsonResponse(errorResponse.statusCode, errorResponse.body);
                }
            }
            // Cancel appointment
            if (subPath === "" && method === "DELETE") {
                const monitor = new logger_1.PerformanceMonitor(logger, 'cancel_appointment', appointmentContext);
                const queryParams = event.queryStringParameters || {};
                const clientId = queryParams.clientId;
                const therapistId = queryParams.therapistId;
                if (!clientId && !therapistId) {
                    logger.logValidationError(['clientId or therapistId query parameter required for cancellation'], appointmentContext);
                    monitor.end(false);
                    const errorResponse = errorHandler.handleValidationError(['clientId or therapistId query parameter is required for cancellation'], requestId, {
                        operation: 'cancel_appointment',
                        ...appointmentContext
                    });
                    return jsonResponse(errorResponse.statusCode, errorResponse.body);
                }
                const fullContext = { ...appointmentContext, clientId, therapistId };
                logger.info('Processing appointment cancellation', fullContext);
                try {
                    const appointmentService = await getAppointmentService();
                    // const clientId_num = parseInt(clientId, 10); // Removed as we handle multiple IDs now
                    // Get appointment to verify ownership
                    const existing = await appointmentService.getAppointmentById(appointmentId);
                    if (!existing) {
                        logger.warn('Appointment not found for cancellation', fullContext);
                        monitor.end(false);
                        const errorResponse = errorHandler.handleNotFoundError('Appointment', appointmentId.toString(), requestId, {
                            operation: 'cancel_appointment',
                            ...fullContext
                        });
                        return jsonResponse(errorResponse.statusCode, errorResponse.body);
                    }
                    if (clientId) {
                        if (existing.clientId !== parseInt(clientId, 10)) {
                            logger.warn('Unauthorized cancellation attempt by client', { ...fullContext, actualClientId: existing.clientId });
                            monitor.end(false);
                            return jsonResponse(403, JSON.stringify({
                                success: false,
                                error: {
                                    code: error_handling_1.ErrorType.AUTHORIZATION_ERROR,
                                    message: 'You can only cancel your own appointments'
                                },
                                requestId,
                                timestamp: new Date().toISOString()
                            }));
                        }
                    }
                    else if (therapistId) {
                        if (existing.therapistId !== parseInt(therapistId, 10)) {
                            logger.warn('Unauthorized cancellation attempt by therapist', { ...fullContext, actualTherapistId: existing.therapistId });
                            monitor.end(false);
                            return jsonResponse(403, JSON.stringify({
                                success: false,
                                error: {
                                    code: error_handling_1.ErrorType.AUTHORIZATION_ERROR,
                                    message: 'You can only cancel your own appointments'
                                },
                                requestId,
                                timestamp: new Date().toISOString()
                            }));
                        }
                    }
                    const cancelledBy = clientId ? parseInt(clientId, 10) : parseInt(therapistId, 10);
                    if (existing.status === 'cancelled') {
                        logger.warn('Attempt to cancel already cancelled appointment', fullContext);
                        monitor.end(false);
                        const errorResponse = errorHandler.handleValidationError(['Appointment is already cancelled'], requestId, {
                            operation: 'cancel_appointment',
                            ...fullContext
                        });
                        return jsonResponse(errorResponse.statusCode, errorResponse.body);
                    }
                    if (existing.status === 'completed') {
                        logger.warn('Attempt to cancel completed appointment', fullContext);
                        monitor.end(false);
                        const errorResponse = errorHandler.handleValidationError(['Cannot cancel a completed appointment'], requestId, {
                            operation: 'cancel_appointment',
                            ...fullContext
                        });
                        return jsonResponse(errorResponse.statusCode, errorResponse.body);
                    }
                    const cancelled = await appointmentService.cancelAppointment(appointmentId, {
                        cancelledBy,
                        cancellationReason: event.body ? JSON.parse(event.body).cancellationReason : undefined,
                    });
                    logger.logBusinessLogic('appointment_cancellation', true, { cancelledBy }, fullContext);
                    monitor.end(true);
                    const responseAppointment = toSnakeCase(cancelled);
                    const successResponse = errorHandler.formatSuccessResponse(responseAppointment, requestId, "Appointment cancelled successfully");
                    return jsonResponse(successResponse.statusCode, successResponse.body);
                }
                catch (error) {
                    logger.error('Failed to cancel appointment', {
                        ...fullContext,
                        error: error instanceof Error ? error.message : String(error),
                    });
                    const errorResponse = errorHandler.handleInternalError(requestId, error instanceof Error ? error : new Error(String(error)), {
                        operation: 'cancel_appointment',
                        ...fullContext
                    });
                    return jsonResponse(errorResponse.statusCode, errorResponse.body);
                }
            }
        }
        logger.warn('Route not found', logContext);
        const errorResponse = errorHandler.handleNotFoundError('Route', path, requestId, {
            operation: 'route_handler',
            ...logContext
        });
        return jsonResponse(errorResponse.statusCode, errorResponse.body);
    }
    catch (err) {
        logger.error('Unhandled error in handler', logContext, err);
        // Use shared error handler for consistent error responses
        const errorResponse = errorHandler.handleInternalError(requestId, err, {
            operation: 'handler_error',
            ...logContext
        });
        return jsonResponse(errorResponse.statusCode, errorResponse.body);
    }
};
// Export handler with logging middleware
exports.handler = (0, logger_1.withLogging)(handlerImpl, logger);
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiaGFuZGxlci5qcyIsInNvdXJjZVJvb3QiOiIiLCJzb3VyY2VzIjpbImhhbmRsZXIudHMiXSwibmFtZXMiOltdLCJtYXBwaW5ncyI6Ijs7O0FBU0Esa0dBQWtHO0FBQ2xHLG1FQUFnRztBQUNoRyxtREFBdUY7QUFFdkYseUJBQXlCO0FBQ3pCLDBFQUFzRTtBQUN0RSx3R0FBa0c7QUFDbEcsZ0VBQXdEO0FBRXhELE1BQU0sWUFBWSxHQUFHLGNBQWMsQ0FBQztBQUVwQyxNQUFNLE1BQU0sR0FBRyxJQUFBLHFCQUFZLEVBQUMsWUFBWSxDQUFDLENBQUM7QUFDMUMsTUFBTSxZQUFZLEdBQUcsSUFBQSxtQ0FBa0IsRUFBQyxZQUFZLENBQUMsQ0FBQztBQUV0RCwwREFBMEQ7QUFDMUQsU0FBUyxXQUFXLENBQUMsR0FBUTtJQUMzQixJQUFJLEdBQUcsS0FBSyxJQUFJLElBQUksR0FBRyxLQUFLLFNBQVMsRUFBRSxDQUFDO1FBQ3RDLE9BQU8sR0FBRyxDQUFDO0lBQ2IsQ0FBQztJQUVELElBQUksR0FBRyxZQUFZLElBQUksRUFBRSxDQUFDO1FBQ3hCLE9BQU8sR0FBRyxDQUFDLFdBQVcsRUFBRSxDQUFDO0lBQzNCLENBQUM7SUFFRCxJQUFJLEtBQUssQ0FBQyxPQUFPLENBQUMsR0FBRyxDQUFDLEVBQUUsQ0FBQztRQUN2QixPQUFPLEdBQUcsQ0FBQyxHQUFHLENBQUMsSUFBSSxDQUFDLEVBQUUsQ0FBQyxXQUFXLENBQUMsSUFBSSxDQUFDLENBQUMsQ0FBQztJQUM1QyxDQUFDO0lBRUQsSUFBSSxPQUFPLEdBQUcsS0FBSyxRQUFRLEVBQUUsQ0FBQztRQUM1QixNQUFNLFlBQVksR0FBUSxFQUFFLENBQUM7UUFDN0IsS0FBSyxNQUFNLEdBQUcsSUFBSSxHQUFHLEVBQUUsQ0FBQztZQUN0QixJQUFJLEdBQUcsQ0FBQyxjQUFjLENBQUMsR0FBRyxDQUFDLEVBQUUsQ0FBQztnQkFDNUIsTUFBTSxRQUFRLEdBQUcsR0FBRyxDQUFDLE9BQU8sQ0FBQyxRQUFRLEVBQUUsTUFBTSxDQUFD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QUEwRDtRQUMxRCxNQUFNLGFBQWEsR0FBRyxZQUFZLENBQUMsbUJBQW1CLENBQ3BELFNBQVMsRUFDVCxHQUFHLEVBQ0g7WUFDRSxTQUFTLEVBQUUsZUFBZTtZQUMxQixHQUFHLFVBQVU7U0FDZCxDQUNGLENBQUM7UUFFRixPQUFPLFlBQVksQ0FBQyxhQUFhLENBQUMsVUFBVSxFQUFFLGFBQWEsQ0FBQyxJQUFJLENBQUMsQ0FBQztJQUNwRSxDQUFDO0FBQ0gsQ0FBQyxDQUFDO0FBRUYseUNBQXlDO0FBQzVCLFFBQUEsT0FBTyxHQUFHLElBQUEsb0JBQVcsRUFBQyxXQUFXLEVBQUUsTUFBTSxDQUFDLENBQUMiLCJzb3VyY2VzQ29udGVudCI6WyJpbXBvcnQgeyBBUElHYXRld2F5UHJveHlFdmVudFYyLCBBUElHYXRld2F5UHJveHlSZXN1bHRWMiB9IGZyb20gXCJhd3MtbGFtYmRhXCI7XG5pbXBvcnQge1xuICBBcHBvaW50bWVudENyZWF0ZVJlcXVlc3QsXG4gIEFwcG9pbnRtZW50VXBkYXRlUmVxdWVzdCxcbiAgQXBwb2ludG1lbnRGaWx0ZXJzLFxuICBBcHBvaW50bWVudFN0YXR1c1xufSBmcm9tIFwiLi90eXBlc1wiO1xuaW1wb3J0IHsgQXBwb2ludG1lbnQgfSBmcm9tIFwiLi4vLi4vLi4vc2hhcmVkL3R5cGVzXCI7XG5cbi8vIFVzZSBzaGFyZWQgaW5mcmFzdHJ1Y3R1cmUgY29tcG9uZW50cyBmb3IgY29uZmlndXJhdGlvbiwgZXJyb3IgaGFuZGxpbmcsIGxvZ2dpbmcsIGFuZCB2YWxpZGF0aW9uXG5pbXBvcnQgeyBjcmVhdGVFcnJvckhhbmRsZXIsIHdpdGhDb3JzSGVhZGVycywgRXJyb3JUeXBlIH0gZnJvbSBcIi4uLy4uLy4uL3NoYXJlZC9lcnJvci1oYW5kbGluZ1wiO1xuaW1wb3J0IHsgY3JlYXRlTG9nZ2VyLCB3aXRoTG9nZ2luZywgUGVyZm9ybWFuY2VNb25pdG9yIH0gZnJvbSBcIi4uLy4uLy4uL3NoYXJlZC9sb2dnZXJcIjtcblxuLy8gSW1wb3J0IFByaXNtYSBzZXJ2aWNlc1xuaW1wb3J0IHsgQXBwb2ludG1lbnRTZXJ2aWNlIH0gZnJvbSBcIi4uLy4uLy4uL2xpYi9hcHBvaW50bWVudC1zZXJ2aWNlXCI7XG5pbXBvcnQgeyBBcHBvaW50bWVudEJ1c2luZXNzTG9naWNTZXJ2aWNlIH0gZnJvbSBcIi4uLy4uLy4uL2xpYi9hcHBvaW50bWVudC1idXNpbmVzcy1sb2dpYy1zZXJ2aWNlXCI7XG5pbXBvcnQgeyBnZXRQcmlzbWEgfSBmcm9tIFwiLi4vLi4vLi4vbGliL3ByaXNtYS1zZXJ2aWNlXCI7XG5cbmNvbnN0IFNFUlZJQ0VfTkFNRSA9ICdhcHBvaW50bWVudHMnO1xuXG5jb25zdCBsb2dnZXIgPSBjcmVhdGVMb2dnZXIoU0VSVklDRV9OQU1FKTtcbmNvbnN0IGVycm9ySGFuZGxlciA9IGNyZWF0ZUVycm9ySGFuZGxlcihTRVJWSUNFX05BTUUpO1xuXG4vLyBIZWxwZXIgZnVuY3Rpb24gdG8gY29udmVydCBjYW1lbENhc2Uga2V5cyB0byBzbmFrZV9jYXNlXG5mdW5jdGlvbiB0b1NuYWtlQ2FzZShvYmo6IGFueSk6IGFueSB7XG4gIGlmIChvYmogPT09IG51bGwgfHwgb2JqID09PSB1bmRlZmluZWQpIHtcbiAgICByZXR1cm4gb2JqO1xuICB9XG5cbiAgaWYgKG9iaiBpbnN0YW5jZW9mIERhdGUpIHtcbiAgICByZXR1cm4gb2JqLnRvSVNPU3RyaW5nKCk7XG4gIH1cblxuICBpZiAoQXJyYXkuaXNBcnJheShvYmopKSB7XG4gICAgcmV0dXJuIG9iai5tYXAoaXRlbSA9PiB0b1NuYWtlQ2FzZShpdGVtKSk7XG4gIH1cblxuICBpZiAodHlwZW9mIG9iaiA9PT0gJ29iamVjdCcpIHtcbiAgICBjb25zdCBzbmFrZUNhc2VPYmo6IGFueSA9IHt9O1xuICAgIGZvciAoY29uc3Qga2V5IGluIG9iaikge1xuICAgICAgaWYgKG9iai5oYXNPd25Qcm9wZXJ0eShrZXkpKSB7XG4gICAgICAgIGNvbnN0IHNuYWtlS2V5ID0ga2V5LnJlcGxhY2UoL1tBLVpdL2csIGxldHRlciA9PiBgXyR7bGV0dGVyLnRvTG93ZXJDYXNlKCl9YCk7XG4gICAgICAgIHNuYWtlQ2FzZU9ialtzbmFrZUtleV0gPSB0b1NuYWtlQ2FzZShvYmpba2V5XSk7XG4gICAgICB9XG4gICAgfVxuICAgIHJldHVybiBzbmFrZUNhc2VPYmo7XG4gIH1cblxuICByZXR1cm4gb2JqO1xufVxuXG4vLyBJbml0aWFsaXplIFByaXNtYSBzZXJ2aWNlc1xubGV0IGFwcG9pbnRtZW50U2VydmljZTogQXBwb2ludG1lbnRTZXJ2aWNlIHwgbnVsbCA9IG51bGw7XG5sZXQgYXBwb2ludG1lbnRCdXNpbmVzc0xvZ2ljU2VydmljZTogQXBwb2ludG1lbnRCdXNpbmVzc0xvZ2ljU2VydmljZSB8IG51bGwgPSBudWxsO1xuXG5hc3luYyBmdW5jdGlvbiBnZXRBcHBvaW50bWVudFNlcnZpY2UoKTogUHJvbWlzZTxBcHBvaW50bWVudFNlcnZpY2U+IHtcbiAgaWYgKCFhcHBvaW50bWVudFNlcnZpY2UpIHtcbiAgICBjb25zdCBwcmlzbWEgPSBnZXRQcmlzbWEoKTtcbiAgICBhcHBvaW50bWVudFNlcnZpY2UgPSBuZXcgQXBwb2ludG1lbnRTZXJ2aWNlKHByaXNtYSk7XG4gIH1cbiAgcmV0dXJuIGFwcG9pbnRtZW50U2VydmljZTtcbn1cblxuYXN5bmMgZnVuY3Rpb24gZ2V0QXBwb2ludG1lbnRCdXNpbmVzc0xvZ2ljU2VydmljZSgpOiBQcm9taXNlPEFwcG9pbnRtZW50QnVzaW5lc3NMb2dpY1NlcnZpY2U+IHtcbiAgaWYgKCFhcHBvaW50bWVudEJ1c2luZXNzTG9naWNTZXJ2aWNlKSB7XG4gICAgY29uc3QgcHJpc21hID0gZ2V0UHJpc21hKCk7XG4gICAgYXBwb2ludG1lbnRCdXNpbmVzc0xvZ2ljU2VydmljZSA9IG5ldyBBcHBvaW50bWVudEJ1c2luZXNzTG9naWNTZXJ2aWNlKHByaXNtYSk7XG4gIH1cbiAgcmV0dXJuIGFwcG9pbnRtZW50QnVzaW5lc3NMb2dpY1NlcnZpY2U7XG59XG5cbmZ1bmN0aW9uIGpzb25SZXNwb25zZShzdGF0dXNDb2RlOiBudW1iZXIsIGJvZHk6IHN0cmluZyk6IEFQSUdhdGV3YXlQcm94eVJlc3VsdFYyIHtcbiAgcmV0dXJuIHdpdGhDb3JzSGVhZGVycyh7XG4gICAgc3RhdHVzQ29kZSxcbiAgICBib2R5XG4gIH0pO1xufVxuXG5mdW5jdGlvbiB2YWxpZGF0ZUFwcG9pbnRtZW50Q3JlYXRlKGRhdGE6IEFwcG9pbnRtZW50Q3JlYXRlUmVxdWVzdCk6IHsgaXNWYWxpZDogYm9vbGVhbjsgZXJyb3JzOiBzdHJpbmdbXSB9IHtcbiAgY29uc3QgZXJyb3JzOiBzdHJpbmdbXSA9IFtdO1xuXG4gIC8vIFJlcXVpcmVkIGZpZWxkIHZhbGlkYXRpb25zXG4gIGlmICghZGF0YS5jbGllbnRJZCB8fCB0eXBlb2YgZGF0YS5jbGllbnRJZCAhPT0gJ3N0cmluZycgfHwgZGF0YS5jbGllbnRJZC50cmltKCkubGVuZ3RoID09PSAwKSB7XG4gICAgZXJyb3JzLnB1c2goXCJDbGllbnQgSUQgaXMgcmVxdWlyZWQgYW5kIG11c3QgYmUgYSBub24tZW1wdHkgc3RyaW5nXCIpO1xuICB9XG5cbiAgaWYgKCFkYXRhLnRoZXJhcGlzdElkIHx8IHR5cGVvZiBkYXRhLnRoZXJhcGlzdElkICE9PSAnc3RyaW5nJyB8fCBkYXRhLnRoZXJhcGlzdElkLnRyaW0oKS5sZW5ndGggPT09IDApIHtcbiAgICBlcnJvcnMucHVzaChcIlRoZXJhcGlzdCBJRCBpcyByZXF1aXJlZCBhbmQgbXVzdCBiZSBhIG5vbi1lbXB0eSBzdHJpbmdcIik7XG4gIH1cblxuICBpZiAoIWRhdGEuc3RhcnRUaW1lIHx8IHR5cGVvZiBkYXRhLnN0YXJ0VGltZSAhPT0gJ3N0cmluZycpIHtcbiAgICBlcnJvcnMucHVzaChcIlN0YXJ0IHRpbWUgaXMgcmVxdWlyZWQgYW5kIG11c3QgYmUgYSB2YWxpZCBJU08gc3RyaW5nXCIpO1xuICB9IGVsc2Uge1xuICAgIGNvbnN0IHN0YXJ0VGltZSA9IG5ldyBEYXRlKGRhdGEuc3RhcnRUaW1lKTtcbiAgICBpZiAoaXNOYU4oc3RhcnRUaW1lLmdldFRpbWUoKSkpIHtcbiAgICAgIGVycm9ycy5wdXNoKFwiSW52YWxpZCBzdGFydCB0aW1lIGZvcm1hdCAtIG11c3QgYmUgYSB2YWxpZCBJU08gZGF0ZSBzdHJpbmdcIik7XG4gICAgfSBlbHNlIGlmIChzdGFydFRpbWUgPCBuZXcgRGF0ZSgpKSB7XG4gICAgICBlcnJvcnMucHVzaChcIlN0YXJ0IHRpbWUgY2Fubm90IGJlIGluIHRoZSBwYXN0XCIpO1xuICAgIH1cbiAgfVxuXG4gIGlmICghZGF0YS5lbmRUaW1lIHx8IHR5cGVvZiBkYXRhLmVuZFRpbWUgIT09ICdzdHJpbmcnKSB7XG4gICAgZXJyb3JzLnB1c2goXCJFbmQgdGltZSBpcyByZXF1aXJlZCBhbmQgbXVzdCBiZSBhIHZhbGlkIElTTyBzdHJpbmdcIik7XG4gIH0gZWxzZSB7XG4gICAgY29uc3QgZW5kVGltZSA9IG5ldyBEYXRlKGRhdGEuZW5kVGltZSk7XG4gICAgaWYgKGlzTmFOKGVuZFRpbWUuZ2V0VGltZSgpKSkge1xuICAgICAgZXJyb3JzLnB1c2goXCJJbnZhbGlkIGVuZCB0aW1lIGZvcm1hdCAtIG11c3QgYmUgYSB2YWxpZCBJU08gZGF0ZSBzdHJpbmdcIik7XG4gICAgfVxuICB9XG5cbiAgLy8gVmFsaWRhdGUgdGltZSByYW5nZVxuICBpZiAoZGF0YS5zdGFydFRpbWUgJiYgZGF0YS5lbmRUaW1lKSB7XG4gICAgY29uc3Qgc3RhcnRUaW1lID0gbmV3IERhdGUoZGF0YS5zdGFydFRpbWUpO1xuICAgIGNvbnN0IGVuZFRpbWUgPSBuZXcgRGF0ZShkYXRhLmVuZFRpbWUpO1xuICAgIGlmIChzdGFydFRpbWUgPj0gZW5kVGltZSkge1xuICAgICAgZXJyb3JzLnB1c2goXCJTdGFydCB0aW1lIG11c3QgYmUgYmVmb3JlIGVuZCB0aW1lXCIpO1xuICAgIH1cbiAgfVxuXG4gIC8vIE9wdGlvbmFsIGZpZWxkIHZhbGlkYXRpb25zXG4gIGlmIChkYXRhLnR5cGUgIT09IHVuZGVmaW5lZCAmJiB0eXBlb2YgZGF0YS50eXBlICE9PSAnc3RyaW5nJykge1xuICAgIGVycm9ycy5wdXNoKFwiVHlwZSBtdXN0IGJlIGEgc3RyaW5nXCIpO1xuICB9XG5cbiAgaWYgKGRhdGEubm90ZXMgIT09IHVuZGVmaW5lZCAmJiB0eXBlb2YgZGF0YS5ub3RlcyAhPT0gJ3N0cmluZycpIHtcbiAgICBlcnJvcnMucHVzaChcIk5vdGVzIG11c3QgYmUgYSBzdHJpbmdcIik7XG4gIH1cblxuICByZXR1cm4ge1xuICAgIGlzVmFsaWQ6IGVycm9ycy5sZW5ndGggPT09IDAsXG4gICAgZXJyb3JzXG4gIH07XG59XG5cbmZ1bmN0aW9uIHZhbGlkYXRlQXBwb2ludG1lbnRVcGRhdGUoZGF0YTogQXBwb2ludG1lbnRVcGRhdGVSZXF1ZXN0KTogeyBpc1ZhbGlkOiBib29sZWFuOyBlcnJvcnM6IHN0cmluZ1tdIH0ge1xuICBjb25zdCBlcnJvcnM6IHN0cmluZ1tdID0gW107XG5cbiAgLy8gVmFsaWRhdGUgYXBwb2ludG1lbnQgc3RhdHVzIGlmIHByb3ZpZGVkXG4gIGlmIChkYXRhLnN0YXR1cyAhPT0gdW5kZWZpbmVkKSB7XG4gICAgY29uc3QgdmFsaWRTdGF0dXNlczogQXBwb2ludG1lbnRTdGF0dXNbXSA9IFsnc2NoZWR1bGVkJywgJ2NvbmZpcm1lZCcsICdpbi1wcm9ncmVzcycsICdjb21wbGV0ZWQnLCAnY2FuY2VsbGVkJywgJ25vLXNob3cnXTtcbiAgICBpZiAoIXZhbGlkU3RhdHVzZXMuaW5jbHVkZXMoZGF0YS5zdGF0dXMpKSB7XG4gICAgICBlcnJvcnMucHVzaChgQXBwb2ludG1lbnQgc3RhdHVzIG11c3QgYmUgb25lIG9mOiAke3ZhbGlkU3RhdHVzZXMuam9pbignLCAnKX1gKTtcbiAgICB9XG4gIH1cblxuICAvLyBWYWxpZGF0ZSBzdGFydCB0aW1lIGlmIHByb3ZpZGVkXG4gIGlmIChkYXRhLnN0YXJ0VGltZSAhPT0gdW5kZWZpbmVkKSB7XG4gICAgaWYgKHR5cGVvZiBkYXRhLnN0YXJ0VGltZSAhPT0gJ3N0cmluZycpIHtcbiAgICAgIGVycm9ycy5wdXNoKFwiU3RhcnQgdGltZSBtdXN0IGJlIGEgdmFsaWQgSVNPIHN0cmluZ1wiKTtcbiAgICB9IGVsc2Uge1xuICAgICAgY29uc3Qgc3RhcnRUaW1lID0gbmV3IERhdGUoZGF0YS5zdGFydFRpbWUpO1xuICAgICAgaWYgKGlzTmFOKHN0YXJ0VGltZS5nZXRUaW1lKCkpKSB7XG4gICAgICAgIGVycm9ycy5wdXNoKFwiSW52YWxpZCBzdGFydCB0aW1lIGZvcm1hdCAtIG11c3QgYmUgYSB2YWxpZCBJU08gZGF0ZSBzdHJpbmdcIik7XG4gICAgICB9XG4gICAgfVxuICB9XG5cbiAgLy8gVmFsaWRhdGUgZW5kIHRpbWUgaWYgcHJvdmlkZWRcbiAgaWYgKGRhdGEuZW5kVGltZSAhPT0gdW5kZWZpbmVkKSB7XG4gICAgaWYgKHR5cGVvZiBkYXRhLmVuZFRpbWUgIT09ICdzdHJpbmcnKSB7XG4gICAgICBlcnJvcnMucHVzaChcIkVuZCB0aW1lIG11c3QgYmUgYSB2YWxpZCBJU08gc3RyaW5nXCIpO1xuICAgIH0gZWxzZSB7XG4gICAgICBjb25zdCBlbmRUaW1lID0gbmV3IERhdGUoZGF0YS5lbmRUaW1lKTtcbiAgICAgIGlmIChpc05hTihlbmRUaW1lLmdldFRpbWUoKSkpIHtcbiAgICAgICAgZXJyb3JzLnB1c2goXCJJbnZhbGlkIGVuZCB0aW1lIGZvcm1hdCAtIG11c3QgYmUgYSB2YWxpZCBJU08gZGF0ZSBzdHJpbmdcIik7XG4gICAgICB9XG4gICAgfVxuICB9XG5cbiAgLy8gVmFsaWRhdGUgdGltZSByYW5nZSBpZiBib3RoIHByb3ZpZGVkXG4gIGlmIChkYXRhLnN0YXJ0VGltZSAmJiBkYXRhLmVuZFRpbWUpIHtcbiAgICBjb25zdCBzdGFydFRpbWUgPSBuZXcgRGF0ZShkYXRhLnN0YXJ0VGltZSk7XG4gICAgY29uc3QgZW5kVGltZSA9IG5ldyBEYXRlKGRhdGEuZW5kVGltZSk7XG4gICAgaWYgKHN0YXJ0VGltZSA+PSBlbmRUaW1lKSB7XG4gICAgICBlcnJvcnMucHVzaChcIlN0YXJ0IHRpbWUgbXVzdCBiZSBiZWZvcmUgZW5kIHRpbWVcIik7XG4gICAgfVxuICB9XG5cbiAgLy8gVmFsaWRhdGUgc3RyaW5nIGZpZWxkcyBpZiBwcm92aWRlZFxuICBjb25zdCBzdHJpbmdGaWVsZHMgPSBbJ3R5cGUnLCAnbm90ZXMnLCAndmlkZW9Sb29tVXJsJywgJ3ZpZGVvUm9vbUlkJywgJ2NhbmNlbGxhdGlvblJlYXNvbiddO1xuICBzdHJpbmdGaWVsZHMuZm9yRWFjaChmaWVsZCA9PiB7XG4gICAgaWYgKGRhdGFbZmllbGQgYXMga2V5b2YgQXBwb2ludG1lbnRVcGRhdGVSZXF1ZXN0XSAhPT0gdW5kZWZpbmVkICYmIHR5cGVvZiBkYXRhW2ZpZWxkIGFzIGtleW9mIEFwcG9pbnRtZW50VXBkYXRlUmVxdWVzdF0gIT09ICdzdHJpbmcnKSB7XG4gICAgICBlcnJvcnMucHVzaChgJHtmaWVsZH0gbXVzdCBiZSBhIHN0cmluZ2ApO1xuICAgIH1cbiAgfSk7XG5cbiAgcmV0dXJuIHtcbiAgICBpc1ZhbGlkOiBlcnJvcnMubGVuZ3RoID09PSAwLFxuICAgIGVycm9yc1xuICB9O1xufVxuXG5mdW5jdGlvbiBwYXJzZUZpbHRlcnMocXVlcnlQYXJhbXM6IFJlY29yZDxzdHJpbmcsIHN0cmluZyB8IHVuZGVmaW5lZD4gfCBudWxsKTogQXBwb2ludG1lbnRGaWx0ZXJzIHtcbiAgY29uc3QgZmlsdGVyczogQXBwb2ludG1lbnRGaWx0ZXJzID0ge307XG5cbiAgaWYgKCFxdWVyeVBhcmFtcykgcmV0dXJuIGZpbHRlcnM7XG5cbiAgaWYgKHF1ZXJ5UGFyYW1zLnN0YXR1cykge1xuICAgIGNvbnN0IHN0YXR1c2VzID0gcXVlcnlQYXJhbXMuc3RhdHVzLnNwbGl0KCcsJykgYXMgQXBwb2ludG1lbnRTdGF0dXNbXTtcbiAgICBmaWx0ZXJzLnN0YXR1cyA9IHN0YXR1c2VzLmxlbmd0aCA9PT0gMSA/IHN0YXR1c2VzWzBdIDogc3RhdHVzZXM7XG4gIH1cblxuICBpZiAocXVlcnlQYXJhbXMuc3RhcnRUaW1lKSB7XG4gICAgZmlsdGVycy5zdGFydFRpbWUgPSBxdWVyeVBhcmFtcy5zdGFydFRpbWU7XG4gIH1cblxuICBpZiAocXVlcnlQYXJhbXMuZW5kVGltZSkge1xuICAgIGxldCBlbmRUaW1lID0gcXVlcnlQYXJhbXMuZW5kVGltZTtcblxuICAgIC8vIEF1dG8tYWRqdXN0IGVuZFRpbWUgdG8gZW5kLW9mLWRheSBpZiBpdCdzIGF0IG1pZG5pZ2h0ICgwMDowMDowMC4wMDBaKVxuICAgIC8vIFRoaXMgbWFrZXMgZGF0ZS1vbmx5IGZpbHRlcnMgaW5jbHVzaXZlIG9mIHRoZSBlbnRpcmUgZW5kIGRhdGVcbiAgICBjb25zdCBlbmREYXRlID0gbmV3IERhdGUoZW5kVGltZSk7XG4gICAgaWYgKGVuZERhdGUuZ2V0VVRDSG91cnMoKSA9PT0gMCAmJlxuICAgICAgZW5kRGF0ZS5nZXRVVENNaW51dGVzKCkgPT09IDAgJiZcbiAgICAgIGVuZERhdGUuZ2V0VVRDU2Vjb25kcygpID09PSAwICYmXG4gICAgICBlbmREYXRlLmdldFVUQ01pbGxpc2Vjb25kcygpID09PSAwKSB7XG4gICAgICAvLyBTZXQgdG8gZW5kIG9mIGRheTogMjM6NTk6NTkuOTk5WlxuICAgICAgZW5kRGF0ZS5zZXRVVENIb3VycygyMywgNTksIDU5LCA5OTkpO1xuICAgICAgZW5kVGltZSA9IGVuZERhdGUudG9JU09TdHJpbmcoKTtcbiAgICB9XG5cbiAgICBmaWx0ZXJzLmVuZFRpbWUgPSBlbmRUaW1lO1xuICB9XG5cbiAgaWYgKHF1ZXJ5UGFyYW1zLmNsaWVudElkKSB7XG4gICAgZmlsdGVycy5jbGllbnRJZCA9IHF1ZXJ5UGFyYW1zLmNsaWVudElkO1xuICB9XG5cbiAgaWYgKHF1ZXJ5UGFyYW1zLnRoZXJhcGlzdElkKSB7XG4gICAgZmlsdGVycy50aGVyYXBpc3RJZCA9IHF1ZXJ5UGFyYW1zLnRoZXJhcGlzdElkO1xuICB9XG5cbiAgcmV0dXJuIGZpbHRlcnM7XG59XG5cbmNvbnN0IGhhbmRsZXJJbXBsID0gYXN5bmMgKGV2ZW50OiBhbnkpOiBQcm9taXNlPEFQSUdhdGV3YXlQcm94eVJlc3VsdFYyPiA9PiB7XG4gIC8vIEhhbmRsZSBib3RoIEFQSSBHYXRld2F5IHYxIGFuZCB2MiBldmVudCBmb3JtYXRzXG4gIGNvbnN0IHBhdGggPSBldmVudC5yYXdQYXRoIHx8IGV2ZW50LnBhdGggfHwgKGV2ZW50LnJlcXVlc3RDb250ZXh0IGFzIGFueSkuaHR0cD8ucGF0aCB8fCBcIi9cIjtcbiAgY29uc3QgbWV0aG9kID0gZXZlbnQuaHR0cE1ldGhvZCB8fCAoZXZlbnQucmVxdWVzdENvbnRleHQgYXMgYW55KS5odHRwPy5tZXRob2QgfHwgZXZlbnQucmVxdWVzdENvbnRleHQ/Lmh0dHA/Lm1ldGhvZDtcbiAgY29uc3QgcmVxdWVzdElkID0gKGV2ZW50LnJlcXVlc3RDb250ZXh0IGFzIGFueSkucmVxdWVzdElkIHx8IGV2ZW50LnJlcXVlc3RDb250ZXh0Py5yZXF1ZXN0SWQ7XG5cbiAgY29uc3QgbG9nQ29udGV4dCA9IHtcbiAgICByZXF1ZXN0SWQsXG4gICAgcGF0aCxcbiAgICBtZXRob2QsXG4gICAgdXNlckFnZW50OiBldmVudC5oZWFkZXJzPy5bJ3VzZXItYWdlbnQnXSxcbiAgICBpcDogZXZlbnQucmVxdWVzdENvbnRleHQ/Lmh0dHA/LnNvdXJjZUlwXG4gIH07XG5cbiAgdHJ5IHtcbiAgICAvLyBIYW5kbGUgQ09SUyBwcmVmbGlnaHQgcmVxdWVzdHNcbiAgICBpZiAobWV0aG9kID09PSBcIk9QVElPTlNcIikge1xuICAgICAgcmV0dXJuIGpzb25SZXNwb25zZSgyMDAsIEpTT04uc3RyaW5naWZ5KHsgbWVzc2FnZTogXCJDT1JTIHByZWZsaWdodFwiIH0pKTtcbiAgICB9XG5cbiAgICAvLyBDcmVhdGUgYSBuZXcgUmF6b3JwYXkgT3JkZXJcbiAgICBpZiAocGF0aCA9PT0gXCIvYXBwb2ludG1lbnRzL29yZGVyXCIgJiYgbWV0aG9kID09PSBcIlBPU1RcIikge1xuICAgICAgY29uc3QgbW9uaXRvciA9IG5ldyBQZXJmb3JtYW5jZU1vbml0b3IobG9nZ2VyLCAnY3JlYXRlX3Jhem9ycGF5X29yZGVyJywgbG9nQ29udGV4dCk7XG4gICAgICB0cnkge1xuICAgICAgICBjb25zdCBib2R5ID0gZXZlbnQuYm9keSA/IEpTT04ucGFyc2UoZXZlbnQuYm9keSkgOiB7fTtcbiAgICAgICAgaWYgKCFib2R5LmFtb3VudCkge1xuICAgICAgICAgIG1vbml0b3IuZW5kKGZhbHNlKTtcbiAgICAgICAgICByZXR1cm4ganNvblJlc3BvbnNlKDQwMCwgSlNPTi5zdHJpbmdpZnkoe1xuICAgICAgICAgICAgc3VjY2VzczogZmFsc2UsXG4gICAgICAgICAgICBlcnJvcjogeyBjb2RlOiAnVkFMSURBVElPTl9FUlJPUicsIG1lc3NhZ2U6ICdhbW91bnQgaXMgcmVxdWlyZWQnIH0sXG4gICAgICAgICAgICByZXF1ZXN0SWQsXG4gICAgICAgICAgICB0aW1lc3RhbXA6IG5ldyBEYXRlKCkudG9JU09TdHJpbmcoKVxuICAgICAgICAgIH0pKTtcbiAgICAgICAgfVxuXG4gICAgICAgIC8vIFVzZSByZXF1aXJlIGluc2lkZSB0aGUgaGFuZGxlciB0byBhdm9pZCB0b3AtbGV2ZWwgaXNzdWVzIGFuZCB0eXBlc1xuICAgICAgICBjb25zdCBSYXpvcnBheSA9IHJlcXVpcmUoJ3Jhem9ycGF5Jyk7XG4gICAgICAgIGNvbnN0IGluc3RhbmNlID0gbmV3IFJhem9ycGF5KHtcbiAgICAgICAgICBrZXlfaWQ6IHByb2Nlc3MuZW52LlJBWk9SUEFZX0tFWV9JRCB8fCAncnpwX3Rlc3RfWW91clRlbXBLZXlJZCcsXG4gICAgICAgICAga2V5X3NlY3JldDogcHJvY2Vzcy5lbnYuUkFaT1JQQVlfS0VZX1NFQ1JFVCB8fCAnWW91clRlbXBTZWNyZXRLZXknXG4gICAgICAgIH0pO1xuXG4gICAgICAgIGNvbnN0IG9wdGlvbnMgPSB7XG4gICAgICAgICAgYW1vdW50OiBNYXRoLnJvdW5kKGJvZHkuYW1vdW50ICogMTAwKSwgIC8vIGFtb3VudCBpbiB0aGUgc21hbGxlc3QgY3VycmVuY3kgdW5pdFxuICAgICAgICAgIGN1cnJlbmN5OiBib2R5LmN1cnJlbmN5IHx8IFwiSU5SXCIsXG4gICAgICAgICAgcmVjZWlwdDogXCJyY3B0X1wiICsgRGF0ZS5ub3coKSArIFwiX1wiICsgTWF0aC5mbG9vcihNYXRoLnJhbmRvbSgpICogMTAwMClcbiAgICAgICAgfTtcblxuICAgICAgICBjb25zdCBvcmRlciA9IGF3YWl0IGluc3RhbmNlLm9yZGVycy5jcmVhdGUob3B0aW9ucyk7XG5cbiAgICAgICAgbG9nZ2VyLmluZm8oJ1Jhem9ycGF5IG9yZGVyIGNyZWF0ZWQgc3VjY2Vzc2Z1bGx5JywgeyAuLi5sb2dDb250ZXh0LCBvcmRlcklkOiBvcmRlci5pZCB9KTtcbiAgICAgICAgbW9uaXRvci5lbmQodHJ1ZSk7XG5cbiAgICAgICAgcmV0dXJuIGpzb25SZXNwb25zZSgyMDEsIEpTT04uc3RyaW5naWZ5KHtcbiAgICAgICAgICBzdWNjZXNzOiB0cnVlLFxuICAgICAgICAgIGRhdGE6IHtcbiAgICAgICAgICAgIG9yZGVySWQ6IG9yZGVyLmlkLFxuICAgICAgICAgICAgYW1vdW50OiBvcmRlci5hbW91bnQsXG4gICAgICAgICAgICBjdXJyZW5jeTogb3JkZXIuY3VycmVuY3lcbiAgICAgICAgICB9LFxuICAgICAgICAgIHJlcXVlc3RJZCxcbiAgICAgICAgICB0aW1lc3RhbXA6IG5ldyBEYXRlKCkudG9JU09TdHJpbmcoKVxuICAgICAgICB9KSk7XG4gICAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgICBsb2dnZXIuZXJyb3IoJ0ZhaWxlZCB0byBjcmVhdGUgUmF6b3JwYXkgb3JkZXInLCB7XG4gICAgICAgICAgLi4ubG9nQ29udGV4dCxcbiAgICAgICAgICBlcnJvcjogZXJyb3IgaW5zdGFuY2VvZiBFcnJvciA/IGVycm9yLm1lc3NhZ2UgOiBTdHJpbmcoZXJyb3IpLFxuICAgICAgICB9KTtcbiAgICAgICAgbW9uaXRvci5lbmQoZmFsc2UpO1xuICAgICAgICBjb25zdCBlcnJvclJlc3BvbnNlID0gZXJyb3JIYW5kbGVyLmhhbmRsZUludGVybmFsRXJyb3IoXG4gICAgICAgICAgcmVxdWVzdElkLFxuICAgICAgICAgIGVycm9yIGluc3RhbmNlb2YgRXJyb3IgPyBlcnJvciA6IG5ldyBFcnJvcihTdHJpbmcoZXJyb3IpKSxcbiAgICAgICAgICB7IG9wZXJhdGlvbjogJ2NyZWF0ZV9yYXpvcnBheV9vcmRlcicsIC4uLmxvZ0NvbnRleHQgfVxuICAgICAgICApO1xuICAgICAgICByZXR1cm4ganNvblJlc3BvbnNlKGVycm9yUmVzcG9uc2Uuc3RhdHVzQ29kZSwgZXJyb3JSZXNwb25zZS5ib2R5KTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICAvLyBDcmVhdGUgYSBuZXcgYXBwb2ludG1lbnRcbiAgICBpZiAocGF0aCA9PT0gXCIvYXBwb2ludG1lbnRzXCIgJiYgbWV0aG9kID09PSBcIlBPU1RcIikge1xuICAgICAgY29uc3QgbW9uaXRvciA9IG5ldyBQZXJmb3JtYW5jZU1vbml0b3IobG9nZ2VyLCAnY3JlYXRlX2FwcG9pbnRtZW50JywgbG9nQ29udGV4dCk7XG5cbiAgICAgIGNvbnN0IGJvZHkgPSBldmVudC5ib2R5ID8gSlNPTi5wYXJzZShldmVudC5ib2R5KSA6IHt9O1xuICAgICAgY29uc3QgdmFsaWRhdGlvblJlc3VsdCA9IHZhbGlkYXRlQXBwb2ludG1lbnRDcmVhdGUoYm9keSk7XG5cbiAgICAgIGlmICghdmFsaWRhdGlvblJlc3VsdC5pc1ZhbGlkKSB7XG4gICAgICAgIGxvZ2dlci5sb2dWYWxpZGF0aW9uRXJyb3IodmFsaWRhdGlvblJlc3VsdC5lcnJvcnMsIGxvZ0NvbnRleHQpO1xuICAgICAgICBtb25pdG9yLmVuZChmYWxzZSk7XG4gICAgICAgIGNvbnN0IGVycm9yUmVzcG9uc2UgPSBlcnJvckhhbmRsZXIuaGFuZGxlVmFsaWRhdGlvbkVycm9yKHZhbGlkYXRpb25SZXN1bHQuZXJyb3JzLCByZXF1ZXN0SWQsIHtcbiAgICAgICAgICBvcGVyYXRpb246ICdjcmVhdGVfYXBwb2ludG1lbnQnLFxuICAgICAgICAgIC4uLmxvZ0NvbnRleHRcbiAgICAgICAgfSk7XG4gICAgICAgIHJldHVybiBqc29uUmVzcG9uc2UoZXJyb3JSZXNwb25zZS5zdGF0dXNDb2RlLCBlcnJvclJlc3BvbnNlLmJvZHkpO1xuICAgICAgfVxuXG4gICAgICBjb25zdCBhcHBvaW50bWVudENvbnRleHQgPSB7XG4gICAgICAgIC4uLmxvZ0NvbnRleHQsXG4gICAgICAgIGNsaWVudElkOiBib2R5LmNsaWVudElkLFxuICAgICAgICB0aGVyYXBpc3RJZDogYm9keS50aGVyYXBpc3RJZFxuICAgICAgfTtcblxuICAgICAgbG9nZ2VyLmluZm8oJ1Byb2Nlc3NpbmcgYXBwb2ludG1lbnQgY3JlYXRpb24gcmVxdWVzdCcsIGFwcG9pbnRtZW50Q29udGV4dCk7XG5cbiAgICAgIHRyeSB7XG4gICAgICAgIGNvbnN0IGFwcG9pbnRtZW50U2VydmljZSA9IGF3YWl0IGdldEFwcG9pbnRtZW50U2VydmljZSgpO1xuXG4gICAgICAgIC8vIENyZWF0ZSBhcHBvaW50bWVudCB3aXRoIHZhbGlkYXRpb25cbiAgICAgICAgY29uc3QgYXBwb2ludG1lbnREYXRhID0ge1xuICAgICAgICAgIHRoZXJhcGlzdElkOiBwYXJzZUludChib2R5LnRoZXJhcGlzdElkLCAxMCksXG4gICAgICAgICAgY2xpZW50SWQ6IGJvZHkuY2xpZW50SWQgPyBwYXJzZUludChib2R5LmNsaWVudElkLCAxMCkgOiB1bmRlZmluZWQsXG4gICAgICAgICAgc3RhcnRUaW1lOiBuZXcgRGF0ZShib2R5LnN0YXJ0VGltZSksXG4gICAgICAgICAgZW5kVGltZTogbmV3IERhdGUoYm9keS5lbmRUaW1lKSxcbiAgICAgICAgICB0eXBlOiBib2R5LnR5cGUgfHwgJ2luZGl2aWR1YWwnLFxuICAgICAgICAgIG5vdGVzOiBib2R5Lm5vdGVzLFxuICAgICAgICB9O1xuXG4gICAgICAgIGNvbnN0IGFwcG9pbnRtZW50ID0gYXdhaXQgYXBwb2ludG1lbnRTZXJ2aWNlLmNyZWF0ZUFwcG9pbnRtZW50V2l0aFZhbGlkYXRpb24oYXBwb2ludG1lbnREYXRhKTtcblxuICAgICAgICBsb2dnZXIubG9nQnVzaW5lc3NMb2dpYygnYXBwb2ludG1lbnRfY3JlYXRpb24nLCB0cnVlLCB7XG4gICAgICAgICAgYXBwb2ludG1lbnRJZDogYXBwb2ludG1lbnQuaWQudG9TdHJpbmcoKSxcbiAgICAgICAgICB0aGVyYXBpc3RJZDogYXBwb2ludG1lbnQudGhlcmFwaXN0SWQudG9TdHJpbmcoKSxcbiAgICAgICAgICBjbGllbnRJZDogYXBwb2ludG1lbnQuY2xpZW50SWQ/LnRvU3RyaW5nKCksXG4gICAgICAgICAgc3RhcnRUaW1lOiBhcHBvaW50bWVudC5zdGFydFRpbWVcbiAgICAgICAgfSwgYXBwb2ludG1lbnRDb250ZXh0KTtcblxuICAgICAgICBtb25pdG9yLmVuZCh0cnVlLCB7IGFwcG9pbnRtZW50SWQ6IGFwcG9pbnRtZW50LmlkLnRvU3RyaW5nKCkgfSk7XG5cbiAgICAgICAgLy8gQ29udmVydCB0byBzbmFrZV9jYXNlIGZvciBBUEkgcmVzcG9uc2VcbiAgICAgICAgY29uc3QgcmVzcG9uc2VBcHBvaW50bWVudCA9IHRvU25ha2VDYXNlKGFwcG9pbnRtZW50KTtcbiAgICAgICAgY29uc3Qgc3VjY2Vzc1Jlc3BvbnNlID0gZXJyb3JIYW5kbGVyLmNyZWF0ZVN1Y2Nlc3NSZXNwb25zZShcbiAgICAgICAgICByZXNwb25zZUFwcG9pbnRtZW50LFxuICAgICAgICAgIHJlcXVlc3RJZCxcbiAgICAgICAgICBcIkFwcG9pbnRtZW50IGNyZWF0ZWQgc3VjY2Vzc2Z1bGx5XCJcbiAgICAgICAgKTtcblxuICAgICAgICByZXR1cm4ganNvblJlc3BvbnNlKDIwMSwgSlNPTi5zdHJpbmdpZnkoc3VjY2Vzc1Jlc3BvbnNlKSk7XG4gICAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgICBjb25zdCBlcnJvck1lc3NhZ2UgPSBlcnJvciBpbnN0YW5jZW9mIEVycm9yID8gZXJyb3IubWVzc2FnZSA6IFN0cmluZyhlcnJvcik7XG5cbiAgICAgICAgLy8gSGFuZGxlIHNjaGVkdWxpbmcgY29uZmxpY3RzIGFzIDQwOSBDb25mbGljdFxuICAgICAgICBpZiAoZXJyb3JNZXNzYWdlLmluY2x1ZGVzKCdTY2hlZHVsaW5nIGNvbmZsaWN0JykpIHtcbiAgICAgICAgICBsb2dnZXIud2FybignQXBwb2ludG1lbnQgY3JlYXRpb24gZmFpbGVkIC0gc2NoZWR1bGluZyBjb25mbGljdCcsIHtcbiAgICAgICAgICAgIC4uLmFwcG9pbnRtZW50Q29udGV4dCxcbiAgICAgICAgICAgIGVycm9yOiBlcnJvck1lc3NhZ2VcbiAgICAgICAgICB9KTtcblxuICAgICAgICAgIHJldHVybiBqc29uUmVzcG9uc2UoNDA5LCBKU09OLnN0cmluZ2lmeSh7XG4gICAgICAgICAgICBzdWNjZXNzOiBmYWxzZSxcbiAgICAgICAgICAgIGVycm9yOiB7XG4gICAgICAgICAgICAgIGNvZGU6ICdTQ0hFRFVMSU5HX0NPTkZMSUNUJyxcbiAgICAgICAgICAgICAgbWVzc2FnZTogZXJyb3JNZXNzYWdlXG4gICAgICAgICAgICB9LFxuICAgICAgICAgICAgcmVxdWVzdElkLFxuICAgICAgICAgICAgdGltZXN0YW1wOiBuZXcgRGF0ZSgpLnRvSVNPU3RyaW5nKClcbiAgICAgICAgICB9KSk7XG4gICAgICAgIH1cblxuICAgICAgICBsb2dnZXIuZXJyb3IoJ0FwcG9pbnRtZW50IGNyZWF0aW9uIGZhaWxlZCcsIHtcbiAgICAgICAgICAuLi5hcHBvaW50bWVudENvbnRleHQsXG4gICAgICAgICAgZXJyb3I6IGVycm9yTWVzc2FnZSxcbiAgICAgICAgfSk7XG5cbiAgICAgICAgY29uc3QgZXJyb3JSZXNwb25zZSA9IGVycm9ySGFuZGxlci5oYW5kbGVJbnRlcm5hbEVycm9yKFxuICAgICAgICAgIHJlcXVlc3RJZCxcbiAgICAgICAgICBlcnJvciBpbnN0YW5jZW9mIEVycm9yID8gZXJyb3IgOiBuZXcgRXJyb3IoU3RyaW5nKGVycm9yKSksXG4gICAgICAgICAge1xuICAgICAgICAgICAgb3BlcmF0aW9uOiAnY3JlYXRlX2FwcG9pbnRtZW50JyxcbiAgICAgICAgICAgIC4uLmFwcG9pbnRtZW50Q29udGV4dFxuICAgICAgICAgIH1cbiAgICAgICAgKTtcblxuICAgICAgICByZXR1cm4ganNvblJlc3BvbnNlKGVycm9yUmVzcG9uc2Uuc3RhdHVzQ29kZSwgZXJyb3JSZXNwb25zZS5ib2R5KTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICAvLyBHZXQgYWxsIGFwcG9pbnRtZW50cyB3aXRoIGZpbHRlcnNcbiAgICBpZiAocGF0aCA9PT0gXCIvYXBwb2ludG1lbnRzXCIgJiYgbWV0aG9kID09PSBcIkdFVFwiKSB7XG4gICAgICBjb25zdCBtb25pdG9yID0gbmV3IFBlcmZvcm1hbmNlTW9uaXRvcihsb2dnZXIsICdnZXRfYXBwb2ludG1lbnRzJywgbG9nQ29udGV4dCk7XG5cbiAgICAgIGNvbnN0IGZpbHRlcnMgPSBwYXJzZUZpbHRlcnMoZXZlbnQucXVlcnlTdHJpbmdQYXJhbWV0ZXJzIHx8IG51bGwpO1xuICAgICAgbG9nZ2VyLmluZm8oJ0ZldGNoaW5nIGFwcG9pbnRtZW50cyB3aXRoIGZpbHRlcnMnLCB7IC4uLmxvZ0NvbnRleHQsIGZpbHRlcnMgfSk7XG5cbiAgICAgIHRyeSB7XG4gICAgICAgIGNvbnN0IGFwcG9pbnRtZW50U2VydmljZSA9IGF3YWl0IGdldEFwcG9pbnRtZW50U2VydmljZSgpO1xuXG4gICAgICAgIGNvbnN0IHsgYXBwb2ludG1lbnRzLCB0b3RhbCB9ID0gYXdhaXQgYXBwb2ludG1lbnRTZXJ2aWNlLmdldEFwcG9pbnRtZW50cyhcbiAgICAgICAgICAyMCxcbiAgICAgICAgICAwLFxuICAgICAgICAgIHtcbiAgICAgICAgICAgIHRoZXJhcGlzdElkOiBmaWx0ZXJzLnRoZXJhcGlzdElkID8gcGFyc2VJbnQoZmlsdGVycy50aGVyYXBpc3RJZCwgMTApIDogdW5kZWZpbmVkLFxuICAgICAgICAgICAgY2xpZW50SWQ6IGZpbHRlcnMuY2xpZW50SWQgPyBwYXJzZUludChmaWx0ZXJzLmNsaWVudElkLCAxMCkgOiB1bmRlZmluZWQsXG4gICAgICAgICAgICBzdGF0dXM6IEFycmF5LmlzQXJyYXkoZmlsdGVycy5zdGF0dXMpID8gZmlsdGVycy5zdGF0dXNbMF0gOiBmaWx0ZXJzLnN0YXR1cyxcbiAgICAgICAgICAgIHN0YXJ0RGF0ZTogZmlsdGVycy5zdGFydFRpbWUgPyBuZXcgRGF0ZShmaWx0ZXJzLnN0YXJ0VGltZSkgOiB1bmRlZmluZWQsXG4gICAgICAgICAgICBlbmREYXRlOiBmaWx0ZXJzLmVuZFRpbWUgPyBuZXcgRGF0ZShmaWx0ZXJzLmVuZFRpbWUpIDogdW5kZWZpbmVkLFxuICAgICAgICAgIH1cbiAgICAgICAgKTtcblxuICAgICAgICBtb25pdG9yLmVuZCh0cnVlLCB7IGl0ZW1Db3VudDogYXBwb2ludG1lbnRzLmxlbmd0aCB9KTtcblxuICAgICAgICBjb25zdCB0cmFuc2Zvcm1lZEFwcG9pbnRtZW50cyA9IGFwcG9pbnRtZW50cy5tYXAoYXB0ID0+IHRvU25ha2VDYXNlKGFwdCkpO1xuICAgICAgICBjb25zdCBzdWNjZXNzUmVzcG9uc2UgPSBlcnJvckhhbmRsZXIuZm9ybWF0UGFnaW5hdGVkUmVzcG9uc2UoXG4gICAgICAgICAgdHJhbnNmb3JtZWRBcHBvaW50bWVudHMsXG4gICAgICAgICAgdG90YWwsXG4gICAgICAgICAgcmVxdWVzdElkXG4gICAgICAgICk7XG5cbiAgICAgICAgcmV0dXJuIGpzb25SZXNwb25zZShzdWNjZXNzUmVzcG9uc2Uuc3RhdHVzQ29kZSwgc3VjY2Vzc1Jlc3BvbnNlLmJvZHkpO1xuICAgICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgICAgbG9nZ2VyLmVycm9yKCdGYWlsZWQgdG8gZmV0Y2ggYXBwb2ludG1lbnRzJywge1xuICAgICAgICAgIC4uLmxvZ0NvbnRleHQsXG4gICAgICAgICAgZXJyb3I6IGVycm9yIGluc3RhbmNlb2YgRXJyb3IgPyBlcnJvci5tZXNzYWdlIDogU3RyaW5nKGVycm9yKSxcbiAgICAgICAgfSk7XG5cbiAgICAgICAgY29uc3QgZXJyb3JSZXNwb25zZSA9IGVycm9ySGFuZGxlci5oYW5kbGVJbnRlcm5hbEVycm9yKFxuICAgICAgICAgIHJlcXVlc3RJZCxcbiAgICAgICAgICBlcnJvciBpbnN0YW5jZW9mIEVycm9yID8gZXJyb3IgOiBuZXcgRXJyb3IoU3RyaW5nKGVycm9yKSksXG4gICAgICAgICAge1xuICAgICAgICAgICAgb3BlcmF0aW9uOiAnZ2V0X2FwcG9pbnRtZW50cycsXG4gICAgICAgICAgICAuLi5sb2dDb250ZXh0XG4gICAgICAgICAgfVxuICAgICAgICApO1xuXG4gICAgICAgIHJldHVybiBqc29uUmVzcG9uc2UoZXJyb3JSZXNwb25zZS5zdGF0dXNDb2RlLCBlcnJvclJlc3BvbnNlLmJvZHkpO1xuICAgICAgfVxuICAgIH1cblxuICAgIC8vIEdldCBhcHBvaW50bWVudHMgZm9yIGEgc3BlY2lmaWMgdGhlcmFwaXN0XG4gICAgaWYgKHBhdGggPT09IFwiL2FwcG9pbnRtZW50cy90aGVyYXBpc3RcIiAmJiBtZXRob2QgPT09IFwiR0VUXCIpIHtcbiAgICAgIGNvbnN0IG1vbml0b3IgPSBuZXcgUGVyZm9ybWFuY2VNb25pdG9yKGxvZ2dlciwgJ2dldF90aGVyYXBpc3RfYXBwb2ludG1lbnRzJywgbG9nQ29udGV4dCk7XG5cbiAgICAgIGNvbnN0IHRoZXJhcGlzdElkID0gKGV2ZW50LnF1ZXJ5U3RyaW5nUGFyYW1ldGVycyB8fCB7fSlbXCJ0aGVyYXBpc3RJZFwiXTtcbiAgICAgIGlmICghdGhlcmFwaXN0SWQpIHtcbiAgICAgICAgbG9nZ2VyLmxvZ1ZhbGlkYXRpb25FcnJvcihbJ3RoZXJhcGlzdElkIHF1ZXJ5IHBhcmFtZXRlciByZXF1aXJlZCddLCBsb2dDb250ZXh0KTtcbiAgICAgICAgbW9uaXRvci5lbmQoZmFsc2UpO1xuICAgICAgICBjb25zdCBlcnJvclJlc3BvbnNlID0gZXJyb3JIYW5kbGVyLmhhbmRsZVZhbGlkYXRpb25FcnJvcihcbiAgICAgICAgICBbJ3RoZXJhcGlzdElkIHF1ZXJ5IHBhcmFtZXRlciBpcyByZXF1aXJlZCddLFxuICAgICAgICAgIHJlcXVlc3RJZCxcbiAgICAgICAgICB7XG4gICAgICAgICAgICBvcGVyYXRpb246ICdnZXRfdGhlcmFwaXN0X2FwcG9pbnRtZW50cycsXG4gICAgICAgICAgICAuLi5sb2dDb250ZXh0XG4gICAgICAgICAgfVxuICAgICAgICApO1xuICAgICAgICByZXR1cm4ganNvblJlc3BvbnNlKGVycm9yUmVzcG9uc2Uuc3RhdHVzQ29kZSwgZXJyb3JSZXNwb25zZS5ib2R5KTtcbiAgICAgIH1cblxuICAgICAgY29uc3QgdGhlcmFwaXN0Q29udGV4dCA9IHsgLi4ubG9nQ29udGV4dCwgdGhlcmFwaXN0SWQgfTtcbiAgICAgIGxvZ2dlci5pbmZvKCdGZXRjaGluZyBhcHBvaW50bWVudHMgZm9yIHRoZXJhcGlzdCcsIHRoZXJhcGlzdENvbnRleHQpO1xuXG4gICAgICB0cnkge1xuICAgICAgICBjb25zdCBhcHBvaW50bWVudFNlcnZpY2UgPSBhd2FpdCBnZXRBcHBvaW50bWVudFNlcnZpY2UoKTtcblxuICAgICAgICAvLyBQYXJzZSBmaWx0ZXJzIGZyb20gcXVlcnkgcGFyYW1ldGVyc1xuICAgICAgICBjb25zdCBmaWx0ZXJzID0gcGFyc2VGaWx0ZXJzKGV2ZW50LnF1ZXJ5U3RyaW5nUGFyYW1ldGVycyB8fCBudWxsKTtcblxuICAgICAgICBjb25zdCBhcHBvaW50bWVudHMgPSBhd2FpdCBhcHBvaW50bWVudFNlcnZpY2UuZ2V0VGhlcmFwaXN0QXBwb2ludG1lbnRzKFxuICAgICAgICAgIHBhcnNlSW50KHRoZXJhcGlzdElkLCAxMCksXG4gICAgICAgICAgMjAsXG4gICAgICAgICAge1xuICAgICAgICAgICAgc3RhdHVzOiBBcnJheS5pc0FycmF5KGZpbHRlcnMuc3RhdHVzKSA/IGZpbHRlcnMuc3RhdHVzWzBdIDogZmlsdGVycy5zdGF0dXMsXG4gICAgICAgICAgICBzdGFydERhdGU6IGZpbHRlcnMuc3RhcnRUaW1lID8gbmV3IERhdGUoZmlsdGVycy5zdGFydFRpbWUpIDogdW5kZWZpbmVkLFxuICAgICAgICAgICAgZW5kRGF0ZTogZmlsdGVycy5lbmRUaW1lID8gbmV3IERhdGUoZmlsdGVycy5lbmRUaW1lKSA6IHVuZGVmaW5lZCxcbiAgICAgICAgICB9XG4gICAgICAgICk7XG5cbiAgICAgICAgbW9uaXRvci5lbmQodHJ1ZSwgeyBpdGVtQ291bnQ6IGFwcG9pbnRtZW50cy5sZW5ndGggfSk7XG5cbiAgICAgICAgY29uc3QgdHJhbnNmb3JtZWRBcHBvaW50bWVudHMgPSBhcHBvaW50bWVudHMubWFwKGFwdCA9PiB0b1NuYWtlQ2FzZShhcHQpKTtcbiAgICAgICAgY29uc3Qgc3VjY2Vzc1Jlc3BvbnNlID0gZXJyb3JIYW5kbGVyLmZvcm1hdFBhZ2luYXRlZFJlc3BvbnNlKFxuICAgICAgICAgIHRyYW5zZm9ybWVkQXBwb2ludG1lbnRzLFxuICAgICAgICAgIGFwcG9pbnRtZW50cy5sZW5ndGgsXG4gICAgICAgICAgcmVxdWVzdElkXG4gICAgICAgICk7XG5cbiAgICAgICAgcmV0dXJuIGpzb25SZXNwb25zZShzdWNjZXNzUmVzcG9uc2Uuc3RhdHVzQ29kZSwgc3VjY2Vzc1Jlc3BvbnNlLmJvZHkpO1xuICAgICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgICAgbG9nZ2VyLmVycm9yKCdGYWlsZWQgdG8gZmV0Y2ggdGhlcmFwaXN0IGFwcG9pbnRtZW50cycsIHtcbiAgICAgICAgICAuLi50aGVyYXBpc3RDb250ZXh0LFxuICAgICAgICAgIGVycm9yOiBlcnJvciBpbnN0YW5jZW9mIEVycm9yID8gZXJyb3IubWVzc2FnZSA6IFN0cmluZyhlcnJvciksXG4gICAgICAgIH0pO1xuXG4gICAgICAgIGNvbnN0IGVycm9yUmVzcG9uc2UgPSBlcnJvckhhbmRsZXIuaGFuZGxlSW50ZXJuYWxFcnJvcihcbiAgICAgICAgICByZXF1ZXN0SWQsXG4gICAgICAgICAgZXJyb3IgaW5zdGFuY2VvZiBFcnJvciA/IGVycm9yIDogbmV3IEVycm9yKFN0cmluZyhlcnJvcikpLFxuICAgICAgICAgIHtcbiAgICAgICAgICAgIG9wZXJhdGlvbjogJ2dldF90aGVyYXBpc3RfYXBwb2ludG1lbnRzJyxcbiAgICAgICAgICAgIC4uLnRoZXJhcGlzdENvbnRleHRcbiAgICAgICAgICB9XG4gICAgICAgICk7XG5cbiAgICAgICAgcmV0dXJuIGpzb25SZXNwb25zZShlcnJvclJlc3BvbnNlLnN0YXR1c0NvZGUsIGVycm9yUmVzcG9uc2UuYm9keSk7XG4gICAgICB9XG4gICAgfVxuXG4gICAgLy8gR2V0IGFwcG9pbnRtZW50cyBmb3IgYSBzcGVjaWZpYyBjbGllbnQvcGF0aWVudFxuICAgIGlmICgocGF0aCA9PT0gXCIvYXBwb2ludG1lbnRzL2NsaWVudFwiIHx8IHBhdGggPT09IFwiL2FwcG9pbnRtZW50cy9wYXRpZW50XCIpICYmIG1ldGhvZCA9PT0gXCJHRVRcIikge1xuICAgICAgY29uc3QgbW9uaXRvciA9IG5ldyBQZXJmb3JtYW5jZU1vbml0b3IobG9nZ2VyLCAnZ2V0X2NsaWVudF9hcHBvaW50bWVudHMnLCBsb2dDb250ZXh0KTtcblxuICAgICAgY29uc3QgY2xpZW50SWQgPSAoZXZlbnQucXVlcnlTdHJpbmdQYXJhbWV0ZXJzIHx8IHt9KVtcImNsaWVudElkXCJdIHx8IChldmVudC5xdWVyeVN0cmluZ1BhcmFtZXRlcnMgfHwge30pW1wicGF0aWVudElkXCJdO1xuICAgICAgaWYgKCFjbGllbnRJZCkge1xuICAgICAgICBsb2dnZXIubG9nVmFsaWRhdGlvbkVycm9yKFsnY2xpZW50SWQgb3IgcGF0aWVudElkIHF1ZXJ5IHBhcmFtZXRlciByZXF1aXJlZCddLCBsb2dDb250ZXh0KTtcbiAgICAgICAgbW9uaXRvci5lbmQoZmFsc2UpO1xuICAgICAgICBjb25zdCBlcnJvclJlc3BvbnNlID0gZXJyb3JIYW5kbGVyLmhhbmRsZVZhbGlkYXRpb25FcnJvcihcbiAgICAgICAgICBbJ2NsaWVudElkIG9yIHBhdGllbnRJZCBxdWVyeSBwYXJhbWV0ZXIgaXMgcmVxdWlyZWQnXSxcbiAgICAgICAgICByZXF1ZXN0SWQsXG4gICAgICAgICAge1xuICAgICAgICAgICAgb3BlcmF0aW9uOiAnZ2V0X2NsaWVudF9hcHBvaW50bWVudHMnLFxuICAgICAgICAgICAgLi4ubG9nQ29udGV4dFxuICAgICAgICAgIH1cbiAgICAgICAgKTtcbiAgICAgICAgcmV0dXJuIGpzb25SZXNwb25zZShlcnJvclJlc3BvbnNlLnN0YXR1c0NvZGUsIGVycm9yUmVzcG9uc2UuYm9keSk7XG4gICAgICB9XG5cbiAgICAgIGNvbnN0IGNsaWVudENvbnRleHQgPSB7IC4uLmxvZ0NvbnRleHQsIGNsaWVudElkIH07XG4gICAgICBsb2dnZXIuaW5mbygnRmV0Y2hpbmcgYXBwb2ludG1lbnRzIGZvciBjbGllbnQnLCBjbGllbnRDb250ZXh0KTtcblxuICAgICAgdHJ5IHtcbiAgICAgICAgY29uc3QgYXBwb2ludG1lbnRTZXJ2aWNlID0gYXdhaXQgZ2V0QXBwb2ludG1lbnRTZXJ2aWNlKCk7XG5cbiAgICAgICAgLy8gUGFyc2UgZmlsdGVycyBmcm9tIHF1ZXJ5IHBhcmFtZXRlcnNcbiAgICAgICAgY29uc3QgZmlsdGVycyA9IHBhcnNlRmlsdGVycyhldmVudC5xdWVyeVN0cmluZ1BhcmFtZXRlcnMgfHwgbnVsbCk7XG5cbiAgICAgICAgY29uc3QgYXBwb2ludG1lbnRzID0gYXdhaXQgYXBwb2ludG1lbnRTZXJ2aWNlLmdldENsaWVudEFwcG9pbnRtZW50cyhcbiAgICAgICAgICBwYXJzZUludChjbGllbnRJZCwgMTApLFxuICAgICAgICAgIDIwLFxuICAgICAgICAgIHtcbiAgICAgICAgICAgIHN0YXR1czogQXJyYXkuaXNBcnJheShmaWx0ZXJzLnN0YXR1cykgPyBmaWx0ZXJzLnN0YXR1c1swXSA6IGZpbHRlcnMuc3RhdHVzLFxuICAgICAgICAgICAgc3RhcnREYXRlOiBmaWx0ZXJzLnN0YXJ0VGltZSA/IG5ldyBEYXRlKGZpbHRlcnMuc3RhcnRUaW1lKSA6IHVuZGVmaW5lZCxcbiAgICAgICAgICAgIGVuZERhdGU6IGZpbHRlcnMuZW5kVGltZSA/IG5ldyBEYXRlKGZpbHRlcnMuZW5kVGltZSkgOiB1bmRlZmluZWQsXG4gICAgICAgICAgfVxuICAgICAgICApO1xuXG4gICAgICAgIG1vbml0b3IuZW5kKHRydWUsIHsgaXRlbUNvdW50OiBhcHBvaW50bWVudHMubGVuZ3RoIH0pO1xuXG4gICAgICAgIGNvbnN0IHRyYW5zZm9ybWVkQXBwb2ludG1lbnRzID0gYXBwb2ludG1lbnRzLm1hcChhcHQgPT4gdG9TbmFrZUNhc2UoYXB0KSk7XG4gICAgICAgIGNvbnN0IHN1Y2Nlc3NSZXNwb25zZSA9IGVycm9ySGFuZGxlci5mb3JtYXRQYWdpbmF0ZWRSZXNwb25zZShcbiAgICAgICAgICB0cmFuc2Zvcm1lZEFwcG9pbnRtZW50cyxcbiAgICAgICAgICBhcHBvaW50bWVudHMubGVuZ3RoLFxuICAgICAgICAgIHJlcXVlc3RJZFxuICAgICAgICApO1xuXG4gICAgICAgIHJldHVybiBqc29uUmVzcG9uc2Uoc3VjY2Vzc1Jlc3BvbnNlLnN0YXR1c0NvZGUsIHN1Y2Nlc3NSZXNwb25zZS5ib2R5KTtcbiAgICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICAgIGxvZ2dlci5lcnJvcignRmFpbGVkIHRvIGZldGNoIGNsaWVudCBhcHBvaW50bWVudHMnLCB7XG4gICAgICAgICAgLi4uY2xpZW50Q29udGV4dCxcbiAgICAgICAgICBlcnJvcjogZXJyb3IgaW5zdGFuY2VvZiBFcnJvciA/IGVycm9yLm1lc3NhZ2UgOiBTdHJpbmcoZXJyb3IpLFxuICAgICAgICB9KTtcblxuICAgICAgICBjb25zdCBlcnJvclJlc3BvbnNlID0gZXJyb3JIYW5kbGVyLmhhbmRsZUludGVybmFsRXJyb3IoXG4gICAgICAgICAgcmVxdWVzdElkLFxuICAgICAgICAgIGVycm9yIGluc3RhbmNlb2YgRXJyb3IgPyBlcnJvciA6IG5ldyBFcnJvcihTdHJpbmcoZXJyb3IpKSxcbiAgICAgICAgICB7XG4gICAgICAgICAgICBvcGVyYXRpb246ICdnZXRfY2xpZW50X2FwcG9pbnRtZW50cycsXG4gICAgICAgICAgICAuLi5jbGllbnRDb250ZXh0XG4gICAgICAgICAgfVxuICAgICAgICApO1xuXG4gICAgICAgIHJldHVybiBqc29uUmVzcG9uc2UoZXJyb3JSZXNwb25zZS5zdGF0dXNDb2RlLCBlcnJvclJlc3BvbnNlLmJvZHkpO1xuICAgICAgfVxuICAgIH1cblxuICAgIC8vIEhhbmRsZSBhcHBvaW50bWVudC1zcGVjaWZpYyByb3V0ZXMgKE1VU1QgY29tZSBhZnRlciBzcGVjaWZpYyByb3V0ZXMgbGlrZSAvYXBwb2ludG1lbnRzL2NsaWVudCwgL2FwcG9pbnRtZW50cy9wYXRpZW50IGFuZCAvYXBwb2ludG1lbnRzL3RoZXJhcGlzdClcbiAgICBjb25zdCBhcHBvaW50bWVudElkTWF0Y2ggPSBwYXRoLm1hdGNoKC9eXFwvYXBwb2ludG1lbnRzXFwvKFteXFwvXSspKFxcLy4qKT8kLyk7XG4gICAgaWYgKGFwcG9pbnRtZW50SWRNYXRjaCAmJiAhcGF0aC5pbmNsdWRlcygnL2NsaWVudCcpICYmICFwYXRoLmluY2x1ZGVzKCcvdGhlcmFwaXN0JykgJiYgIXBhdGguaW5jbHVkZXMoJy9wYXRpZW50JykpIHtcbiAgICAgIGNvbnN0IGFwcG9pbnRtZW50SWQgPSBwYXJzZUludChkZWNvZGVVUklDb21wb25lbnQoYXBwb2ludG1lbnRJZE1hdGNoWzFdKSwgMTApO1xuICAgICAgY29uc3Qgc3ViUGF0aCA9IGFwcG9pbnRtZW50SWRNYXRjaFsyXSB8fCBcIlwiO1xuICAgICAgY29uc3QgYXBwb2ludG1lbnRDb250ZXh0ID0geyAuLi5sb2dDb250ZXh0LCBhcHBvaW50bWVudElkOiBhcHBvaW50bWVudElkLnRvU3RyaW5nKCkgfTtcblxuICAgICAgLy8gR2V0IHNwZWNpZmljIGFwcG9pbnRtZW50IGRldGFpbHNcbiAgICAgIGlmIChzdWJQYXRoID09PSBcIlwiICYmIG1ldGhvZCA9PT0gXCJHRVRcIikge1xuICAgICAgICBjb25zdCBtb25pdG9yID0gbmV3IFBlcmZvcm1hbmNlTW9uaXRvcihsb2dnZXIsICdnZXRfYXBwb2ludG1lbnQnLCBhcHBvaW50bWVudENvbnRleHQpO1xuXG4gICAgICAgIGxvZ2dlci5pbmZvKCdGZXRjaGluZyBhcHBvaW50bWVudCBkZXRhaWxzJywgYXBwb2ludG1lbnRDb250ZXh0KTtcblxuICAgICAgICB0cnkge1xuICAgICAgICAgIGNvbnN0IGFwcG9pbnRtZW50U2VydmljZSA9IGF3YWl0IGdldEFwcG9pbnRtZW50U2VydmljZSgpO1xuICAgICAgICAgIGNvbnN0IGFwcG9pbnRtZW50ID0gYXdhaXQgYXBwb2ludG1lbnRTZXJ2aWNlLmdldEFwcG9pbnRtZW50QnlJZChhcHBvaW50bWVudElkKTtcblxuICAgICAgICAgIGlmICghYXBwb2ludG1lbnQpIHtcbiAgICAgICAgICAgIGxvZ2dlci53YXJuKCdBcHBvaW50bWVudCBub3QgZm91bmQnLCBhcHBvaW50bWVudENvbnRleHQpO1xuICAgICAgICAgICAgbW9uaXRvci5lbmQoZmFsc2UpO1xuICAgICAgICAgICAgY29uc3QgZXJyb3JSZXNwb25zZSA9IGVycm9ySGFuZGxlci5oYW5kbGVOb3RGb3VuZEVycm9yKFxuICAgICAgICAgICAgICAnQXBwb2ludG1lbnQnLFxuICAgICAgICAgICAgICBhcHBvaW50bWVudElkLnRvU3RyaW5nKCksXG4gICAgICAgICAgICAgIHJlcXVlc3RJZCxcbiAgICAgICAgICAgICAge1xuICAgICAgICAgICAgICAgIG9wZXJhdGlvbjogJ2dldF9hcHBvaW50bWVudCcsXG4gICAgICAgICAgICAgICAgLi4uYXBwb2ludG1lbnRDb250ZXh0XG4gICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICk7XG4gICAgICAgICAgICByZXR1cm4ganNvblJlc3BvbnNlKGVycm9yUmVzcG9uc2Uuc3RhdHVzQ29kZSwgZXJyb3JSZXNwb25zZS5ib2R5KTtcbiAgICAgICAgICB9XG5cbiAgICAgICAgICBtb25pdG9yLmVuZCh0cnVlKTtcbiAgICAgICAgICBjb25zdCByZXNwb25zZUFwcG9pbnRtZW50ID0gdG9TbmFrZUNhc2UoYXBwb2ludG1lbnQpO1xuICAgICAgICAgIGNvbnN0IHN1Y2Nlc3NSZXNwb25zZSA9IGVycm9ySGFuZGxlci5mb3JtYXRTdWNjZXNzUmVzcG9uc2UoXG4gICAgICAgICAgICByZXNwb25zZUFwcG9pbnRtZW50LFxuICAgICAgICAgICAgcmVxdWVzdElkXG4gICAgICAgICAgKTtcbiAgICAgICAgICByZXR1cm4ganNvblJlc3BvbnNlKHN1Y2Nlc3NSZXNwb25zZS5zdGF0dXNDb2RlLCBzdWNjZXNzUmVzcG9uc2UuYm9keSk7XG4gICAgICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICAgICAgbG9nZ2VyLmVycm9yKCdGYWlsZWQgdG8gZmV0Y2ggYXBwb2ludG1lbnQnLCB7XG4gICAgICAgICAgICAuLi5hcHBvaW50bWVudENvbnRleHQsXG4gICAgICAgICAgICBlcnJvcjogZXJyb3IgaW5zdGFuY2VvZiBFcnJvciA/IGVycm9yLm1lc3NhZ2UgOiBTdHJpbmcoZXJyb3IpLFxuICAgICAgICAgIH0pO1xuXG4gICAgICAgICAgY29uc3QgZXJyb3JSZXNwb25zZSA9IGVycm9ySGFuZGxlci5oYW5kbGVJbnRlcm5hbEVycm9yKFxuICAgICAgICAgICAgcmVxdWVzdElkLFxuICAgICAgICAgICAgZXJyb3IgaW5zdGFuY2VvZiBFcnJvciA/IGVycm9yIDogbmV3IEVycm9yKFN0cmluZyhlcnJvcikpLFxuICAgICAgICAgICAge1xuICAgICAgICAgICAgICBvcGVyYXRpb246ICdnZXRfYXBwb2ludG1lbnQnLFxuICAgICAgICAgICAgICAuLi5hcHBvaW50bWVudENvbnRleHRcbiAgICAgICAgICAgIH1cbiAgICAgICAgICApO1xuXG4gICAgICAgICAgcmV0dXJuIGpzb25SZXNwb25zZShlcnJvclJlc3BvbnNlLnN0YXR1c0NvZGUsIGVycm9yUmVzcG9uc2UuYm9keSk7XG4gICAgICAgIH1cbiAgICAgIH1cblxuICAgICAgLy8gVXBkYXRlIGFwcG9pbnRtZW50XG4gICAgICBpZiAoc3ViUGF0aCA9PT0gXCJcIiAmJiBtZXRob2QgPT09IFwiUFVUXCIpIHtcbiAgICAgICAgY29uc3QgbW9uaXRvciA9IG5ldyBQZXJmb3JtYW5jZU1vbml0b3IobG9nZ2VyLCAndXBkYXRlX2FwcG9pbnRtZW50JywgYXBwb2ludG1lbnRDb250ZXh0KTtcblxuICAgICAgICBjb25zdCBib2R5ID0gZXZlbnQuYm9keSA/IEpTT04ucGFyc2UoZXZlbnQuYm9keSkgOiB7fTtcbiAgICAgICAgY29uc3QgdXBkYXRlRGF0YTogQXBwb2ludG1lbnRVcGRhdGVSZXF1ZXN0ID0gYm9keTtcbiAgICAgICAgY29uc3QgdmFsaWRhdGlvblJlc3VsdCA9IHZhbGlkYXRlQXBwb2ludG1lbnRVcGRhdGUodXBkYXRlRGF0YSk7XG5cbiAgICAgICAgaWYgKCF2YWxpZGF0aW9uUmVzdWx0LmlzVmFsaWQpIHtcbiAgICAgICAgICBsb2dnZXIubG9nVmFsaWRhdGlvbkVycm9yKHZhbGlkYXRpb25SZXN1bHQuZXJyb3JzLCBhcHBvaW50bWVudENvbnRleHQpO1xuICAgICAgICAgIG1vbml0b3IuZW5kKGZhbHNlKTtcbiAgICAgICAgICBjb25zdCBlcnJvclJlc3BvbnNlID0gZXJyb3JIYW5kbGVyLmhhbmRsZVZhbGlkYXRpb25FcnJvcihcbiAgICAgICAgICAgIHZhbGlkYXRpb25SZXN1bHQuZXJyb3JzLFxuICAgICAgICAgICAgcmVxdWVzdElkLFxuICAgICAgICAgICAge1xuICAgICAgICAgICAgICBvcGVyYXRpb246ICd1cGRhdGVfYXBwb2ludG1lbnQnLFxuICAgICAgICAgICAgICAuLi5hcHBvaW50bWVudENvbnRleHRcbiAgICAgICAgICAgIH1cbiAgICAgICAgICApO1xuICAgICAgICAgIHJldHVybiBqc29uUmVzcG9uc2UoZXJyb3JSZXNwb25zZS5zdGF0dXNDb2RlLCBlcnJvclJlc3BvbnNlLmJvZHkpO1xuICAgICAgICB9XG5cbiAgICAgICAgbG9nZ2VyLmluZm8oJ1VwZGF0aW5nIGFwcG9pbnRtZW50JywgeyAuLi5hcHBvaW50bWVudENvbnRleHQsIGZpZWxkc1RvVXBkYXRlOiBPYmplY3Qua2V5cyhib2R5KSB9KTtcblxuICAgICAgICB0cnkge1xuICAgICAgICAgIGNvbnN0IGFwcG9pbnRtZW50U2VydmljZSA9IGF3YWl0IGdldEFwcG9pbnRtZW50U2VydmljZSgpO1xuICAgICAgICAgIGNvbnN0IGJ1c2luZXNzTG9naWNTZXJ2aWNlID0gYXdhaXQgZ2V0QXBwb2ludG1lbnRCdXNpbmVzc0xvZ2ljU2VydmljZSgpO1xuXG4gICAgICAgICAgLy8gR2V0IGV4aXN0aW5nIGFwcG9pbnRtZW50XG4gICAgICAgICAgY29uc3QgZXhpc3RpbmcgPSBhd2FpdCBhcHBvaW50bWVudFNlcnZpY2UuZ2V0QXBwb2ludG1lbnRCeUlkKGFwcG9pbnRtZW50SWQpO1xuICAgICAgICAgIGlmICghZXhpc3RpbmcpIHtcbiAgICAgICAgICAgIGxvZ2dlci53YXJuKCdBcHBvaW50bWVudCBub3QgZm91bmQgZm9yIHVwZGF0ZScsIGFwcG9pbnRtZW50Q29udGV4dCk7XG4gICAgICAgICAgICBtb25pdG9yLmVuZChmYWxzZSk7XG4gICAgICAgICAgICBjb25zdCBlcnJvclJlc3BvbnNlID0gZXJyb3JIYW5kbGVyLmhhbmRsZU5vdEZvdW5kRXJyb3IoXG4gICAgICAgICAgICAgICdBcHBvaW50bWVudCcsXG4gICAgICAgICAgICAgIGFwcG9pbnRtZW50SWQudG9TdHJpbmcoKSxcbiAgICAgICAgICAgICAgcmVxdWVzdElkLFxuICAgICAgICAgICAgICB7XG4gICAgICAgICAgICAgICAgb3BlcmF0aW9uOiAndXBkYXRlX2FwcG9pbnRtZW50JyxcbiAgICAgICAgICAgICAgICAuLi5hcHBvaW50bWVudENvbnRleHRcbiAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgKTtcbiAgICAgICAgICAgIHJldHVybiBqc29uUmVzcG9uc2UoZXJyb3JSZXNwb25zZS5zdGF0dXNDb2RlLCBlcnJvclJlc3BvbnNlLmJvZHkpO1xuICAgICAgICAgIH1cblxuICAgICAgICAgIC8vIFZhbGlkYXRlIHN0YXR1cyB0cmFuc2l0aW9uIGlmIHN0YXR1cyBpcyBiZWluZyB1cGRhdGVkXG4gICAgICAgICAgaWYgKHVwZGF0ZURhdGEuc3RhdHVzKSB7XG4gICAgICAgICAgICBjb25zdCB2YWxpZGF0aW9uID0gYnVzaW5lc3NMb2dpY1NlcnZpY2UudmFsaWRhdGVTdGF0dXNUcmFuc2l0aW9uKFxuICAgICAgICAgICAgICBleGlzdGluZy5zdGF0dXMsXG4gICAgICAgICAgICAgIHVwZGF0ZURhdGEuc3RhdHVzXG4gICAgICAgICAgICApO1xuXG4gICAgICAgICAgICBpZiAoIXZhbGlkYXRpb24uaXNWYWxpZCkge1xuICAgICAgICAgICAgICBsb2dnZXIud2FybignSW52YWxpZCBzdGF0dXMgdHJhbnNpdGlvbicsIHtcbiAgICAgICAgICAgICAgICAuLi5hcHBvaW50bWVudENvbnRleHQsXG4gICAgICAgICAgICAgICAgY3VycmVudFN0YXR1czogZXhpc3Rpbmcuc3RhdHVzLFxuICAgICAgICAgICAgICAgIG5ld1N0YXR1czogdXBkYXRlRGF0YS5zdGF0dXMsXG4gICAgICAgICAgICAgICAgZXJyb3I6IHZhbGlkYXRpb24uZXJyb3IsXG4gICAgICAgICAgICAgIH0pO1xuICAgICAgICAgICAgICBtb25pdG9yLmVuZChmYWxzZSk7XG4gICAgICAgICAgICAgIGNvbnN0IGVycm9yUmVzcG9uc2UgPSBlcnJvckhhbmRsZXIuaGFuZGxlVmFsaWRhdGlvbkVycm9yKFxuICAgICAgICAgICAgICAgIFt2YWxpZGF0aW9uLmVycm9yIHx8ICdJbnZhbGlkIHN0YXR1cyB0cmFuc2l0aW9uJ10sXG4gICAgICAgICAgICAgICAgcmVxdWVzdElkLFxuICAgICAgICAgICAgICAgIHtcbiAgICAgICAgICAgICAgICAgIG9wZXJhdGlvbjogJ3VwZGF0ZV9hcHBvaW50bWVudCcsXG4gICAgICAgICAgICAgICAgICAuLi5hcHBvaW50bWVudENvbnRleHRcbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgICk7XG4gICAgICAgICAgICAgIHJldHVybiBqc29uUmVzcG9uc2UoZXJyb3JSZXNwb25zZS5zdGF0dXNDb2RlLCBlcnJvclJlc3BvbnNlLmJvZHkpO1xuICAgICAgICAgICAgfVxuXG4gICAgICAgICAgICAvLyBJZiB0cmFuc2l0aW9uaW5nIHRvIGluLXByb2dyZXNzLCBjcmVhdGUgdmlkZW8gcm9vbSBpZiBuZWVkZWRcbiAgICAgICAgICAgIGlmICh1cGRhdGVEYXRhLnN0YXR1cyA9PT0gJ2luLXByb2dyZXNzJyAmJiAhZXhpc3RpbmcudmlkZW9Sb29tVXJsKSB7XG4gICAgICAgICAgICAgIGNvbnN0IHVwZGF0ZWQgPSBhd2FpdCBidXNpbmVzc0xvZ2ljU2VydmljZS51cGRhdGVBcHBvaW50bWVudFdpdGhWaWRlb1Jvb20oYXBwb2ludG1lbnRJZCk7XG4gICAgICAgICAgICAgIGxvZ2dlci5sb2dCdXNpbmVzc0xvZ2ljKCdhcHBvaW50bWVudF91cGRhdGUnLCB0cnVlLCB7XG4gICAgICAgICAgICAgICAgZmllbGRzVXBkYXRlZDogT2JqZWN0LmtleXMoYm9keSksXG4gICAgICAgICAgICAgICAgdmlkZW9Sb29tQ3JlYXRlZDogdHJ1ZVxuICAgICAgICAgICAgICB9LCBhcHBvaW50bWVudENvbnRleHQpO1xuICAgICAgICAgICAgICBtb25pdG9yLmVuZCh0cnVlKTtcblxuICAgICAgICAgICAgICBjb25zdCByZXNwb25zZUFwcG9pbnRtZW50ID0gdG9TbmFrZUNhc2UodXBkYXRlZCk7XG4gICAgICAgICAgICAgIGNvbnN0IHN1Y2Nlc3NSZXNwb25zZSA9IGVycm9ySGFuZGxlci5mb3JtYXRTdWNjZXNzUmVzcG9uc2UoXG4gICAgICAgICAgICAgICAgcmVzcG9uc2VBcHBvaW50bWVudCxcbiAgICAgICAgICAgICAgICByZXF1ZXN0SWQsXG4gICAgICAgICAgICAgICAgXCJBcHBvaW50bWVudCB1cGRhdGVkIHN1Y2Nlc3NmdWxseSB3aXRoIHZpZGVvIHJvb21cIlxuICAgICAgICAgICAgICApO1xuXG4gICAgICAgICAgICAgIHJldHVybiBqc29uUmVzcG9uc2Uoc3VjY2Vzc1Jlc3BvbnNlLnN0YXR1c0NvZGUsIHN1Y2Nlc3NSZXNwb25zZS5ib2R5KTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgICB9XG5cbiAgICAgICAgICAvLyBCdWlsZCB1cGRhdGUgZGF0YVxuICAgICAgICAgIGNvbnN0IHVwZGF0ZVBheWxvYWQ6IGFueSA9IHt9O1xuICAgICAgICAgIGlmICh1cGRhdGVEYXRhLnN0YXR1cykgdXBkYXRlUGF5bG9hZC5zdGF0dXMgPSB1cGRhdGVEYXRhLnN0YXR1cztcbiAgICAgICAgICBpZiAodXBkYXRlRGF0YS5zdGFydFRpbWUpIHVwZGF0ZVBheWxvYWQuc3RhcnRUaW1lID0gbmV3IERhdGUodXBkYXRlRGF0YS5zdGFydFRpbWUpO1xuICAgICAgICAgIGlmICh1cGRhdGVEYXRhLmVuZFRpbWUpIHVwZGF0ZVBheWxvYWQuZW5kVGltZSA9IG5ldyBEYXRlKHVwZGF0ZURhdGEuZW5kVGltZSk7XG4gICAgICAgICAgaWYgKHVwZGF0ZURhdGEudHlwZSkgdXBkYXRlUGF5bG9hZC50eXBlID0gdXBkYXRlRGF0YS50eXBlO1xuICAgICAgICAgIGlmICh1cGRhdGVEYXRhLm5vdGVzKSB1cGRhdGVQYXlsb2FkLm5vdGVzID0gdXBkYXRlRGF0YS5ub3RlcztcbiAgICAgICAgICBpZiAodXBkYXRlRGF0YS52aWRlb1Jvb21VcmwpIHVwZGF0ZVBheWxvYWQudmlkZW9Sb29tVXJsID0gdXBkYXRlRGF0YS52aWRlb1Jvb21Vcmw7XG4gICAgICAgICAgaWYgKHVwZGF0ZURhdGEudmlkZW9Sb29tSWQpIHVwZGF0ZVBheWxvYWQudmlkZW9Sb29tSWQgPSB1cGRhdGVEYXRhLnZpZGVvUm9vbUlkO1xuICAgICAgICAgIGlmICh1cGRhdGVEYXRhLmNhbmNlbGxhdGlvblJlYXNvbikgdXBkYXRlUGF5bG9hZC5jYW5jZWxsYXRpb25SZWFzb24gPSB1cGRhdGVEYXRhLmNhbmNlbGxhdGlvblJlYXNvbjtcblxuICAgICAgICAgIGNvbnN0IGFwcG9pbnRtZW50ID0gYXdhaXQgYXBwb2ludG1lbnRTZXJ2aWNlLnVwZGF0ZUFwcG9pbnRtZW50KGFwcG9pbnRtZW50SWQsIHVwZGF0ZVBheWxvYWQpO1xuXG4gICAgICAgICAgbG9nZ2VyLmxvZ0J1c2luZXNzTG9naWMoJ2FwcG9pbnRtZW50X3VwZGF0ZScsIHRydWUsIHsgZmllbGRzVXBkYXRlZDogT2JqZWN0LmtleXMoYm9keSkgfSwgYXBwb2ludG1lbnRDb250ZXh0KTtcbiAgICAgICAgICBtb25pdG9yLmVuZCh0cnVlKTtcblxuICAgICAgICAgIGNvbnN0IHJlc3BvbnNlQXBwb2ludG1lbnQgPSB0b1NuYWtlQ2FzZShhcHBvaW50bWVudCk7XG4gICAgICAgICAgY29uc3Qgc3VjY2Vzc1Jlc3BvbnNlID0gZXJyb3JIYW5kbGVyLmZvcm1hdFN1Y2Nlc3NSZXNwb25zZShcbiAgICAgICAgICAgIHJlc3BvbnNlQXBwb2ludG1lbnQsXG4gICAgICAgICAgICByZXF1ZXN0SWQsXG4gICAgICAgICAgICBcIkFwcG9pbnRtZW50IHVwZGF0ZWQgc3VjY2Vzc2Z1bGx5XCJcbiAgICAgICAgICApO1xuXG4gICAgICAgICAgcmV0dXJuIGpzb25SZXNwb25zZShzdWNjZXNzUmVzcG9uc2Uuc3RhdHVzQ29kZSwgc3VjY2Vzc1Jlc3BvbnNlLmJvZHkpO1xuICAgICAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgICAgIGxvZ2dlci5lcnJvcignRmFpbGVkIHRvIHVwZGF0ZSBhcHBvaW50bWVudCcsIHtcbiAgICAgICAgICAgIC4uLmFwcG9pbnRtZW50Q29udGV4dCxcbiAgICAgICAgICAgIGVycm9yOiBlcnJvciBpbnN0YW5jZW9mIEVycm9yID8gZXJyb3IubWVzc2FnZSA6IFN0cmluZyhlcnJvciksXG4gICAgICAgICAgfSk7XG5cbiAgICAgICAgICBjb25zdCBlcnJvclJlc3BvbnNlID0gZXJyb3JIYW5kbGVyLmhhbmRsZUludGVybmFsRXJyb3IoXG4gICAgICAgICAgICByZXF1ZXN0SWQsXG4gICAgICAgICAgICBlcnJvciBpbnN0YW5jZW9mIEVycm9yID8gZXJyb3IgOiBuZXcgRXJyb3IoU3RyaW5nKGVycm9yKSksXG4gICAgICAgICAgICB7XG4gICAgICAgICAgICAgIG9wZXJhdGlvbjogJ3VwZGF0ZV9hcHBvaW50bWVudCcsXG4gICAgICAgICAgICAgIC4uLmFwcG9pbnRtZW50Q29udGV4dFxuICAgICAgICAgICAgfVxuICAgICAgICAgICk7XG5cbiAgICAgICAgICByZXR1cm4ganNvblJlc3BvbnNlKGVycm9yUmVzcG9uc2Uuc3RhdHVzQ29kZSwgZXJyb3JSZXNwb25zZS5ib2R5KTtcbiAgICAgICAgfVxuICAgICAgfVxuXG4gICAgICAvLyBDYW5jZWwgYXBwb2ludG1lbnRcbiAgICAgIGlmIChzdWJQYXRoID09PSBcIlwiICYmIG1ldGhvZCA9PT0gXCJERUxFVEVcIikge1xuICAgICAgICBjb25zdCBtb25pdG9yID0gbmV3IFBlcmZvcm1hbmNlTW9uaXRvcihsb2dnZXIsICdjYW5jZWxfYXBwb2ludG1lbnQnLCBhcHBvaW50bWVudENvbnRleHQpO1xuXG4gICAgICAgIGNvbnN0IHF1ZXJ5UGFyYW1zID0gZXZlbnQucXVlcnlTdHJpbmdQYXJhbWV0ZXJzIHx8IHt9O1xuICAgICAgICBjb25zdCBjbGllbnRJZCA9IHF1ZXJ5UGFyYW1zLmNsaWVudElkO1xuICAgICAgICBjb25zdCB0aGVyYXBpc3RJZCA9IHF1ZXJ5UGFyYW1zLnRoZXJhcGlzdElkO1xuXG4gICAgICAgIGlmICghY2xpZW50SWQgJiYgIXRoZXJhcGlzdElkKSB7XG4gICAgICAgICAgbG9nZ2VyLmxvZ1ZhbGlkYXRpb25FcnJvcihbJ2NsaWVudElkIG9yIHRoZXJhcGlzdElkIHF1ZXJ5IHBhcmFtZXRlciByZXF1aXJlZCBmb3IgY2FuY2VsbGF0aW9uJ10sIGFwcG9pbnRtZW50Q29udGV4dCk7XG4gICAgICAgICAgbW9uaXRvci5lbmQoZmFsc2UpO1xuICAgICAgICAgIGNvbnN0IGVycm9yUmVzcG9uc2UgPSBlcnJvckhhbmRsZXIuaGFuZGxlVmFsaWRhdGlvbkVycm9yKFxuICAgICAgICAgICAgWydjbGllbnRJZCBvciB0aGVyYXBpc3RJZCBxdWVyeSBwYXJhbWV0ZXIgaXMgcmVxdWlyZWQgZm9yIGNhbmNlbGxhdGlvbiddLFxuICAgICAgICAgICAgcmVxdWVzdElkLFxuICAgICAgICAgICAge1xuICAgICAgICAgICAgICBvcGVyYXRpb246ICdjYW5jZWxfYXBwb2ludG1lbnQnLFxuICAgICAgICAgICAgICAuLi5hcHBvaW50bWVudENvbnRleHRcbiAgICAgICAgICAgIH1cbiAgICAgICAgICApO1xuICAgICAgICAgIHJldHVybiBqc29uUmVzcG9uc2UoZXJyb3JSZXNwb25zZS5zdGF0dXNDb2RlLCBlcnJvclJlc3BvbnNlLmJvZHkpO1xuICAgICAgICB9XG5cbiAgICAgICAgY29uc3QgZnVsbENvbnRleHQgPSB7IC4uLmFwcG9pbnRtZW50Q29udGV4dCwgY2xpZW50SWQsIHRoZXJhcGlzdElkIH07XG4gICAgICAgIGxvZ2dlci5pbmZvKCdQcm9jZXNzaW5nIGFwcG9pbnRtZW50IGNhbmNlbGxhdGlvbicsIGZ1bGxDb250ZXh0KTtcblxuICAgICAgICB0cnkge1xuICAgICAgICAgIGNvbnN0IGFwcG9pbnRtZW50U2VydmljZSA9IGF3YWl0IGdldEFwcG9pbnRtZW50U2VydmljZSgpO1xuICAgICAgICAgIC8vIGNvbnN0IGNsaWVudElkX251bSA9IHBhcnNlSW50KGNsaWVudElkLCAxMCk7IC8vIFJlbW92ZWQgYXMgd2UgaGFuZGxlIG11bHRpcGxlIElEcyBub3dcblxuICAgICAgICAgIC8vIEdldCBhcHBvaW50bWVudCB0byB2ZXJpZnkgb3duZXJzaGlwXG4gICAgICAgICAgY29uc3QgZXhpc3RpbmcgPSBhd2FpdCBhcHBvaW50bWVudFNlcnZpY2UuZ2V0QXBwb2ludG1lbnRCeUlkKGFwcG9pbnRtZW50SWQpO1xuICAgICAgICAgIGlmICghZXhpc3RpbmcpIHtcbiAgICAgICAgICAgIGxvZ2dlci53YXJuKCdBcHBvaW50bWVudCBub3QgZm91bmQgZm9yIGNhbmNlbGxhdGlvbicsIGZ1bGxDb250ZXh0KTtcbiAgICAgICAgICAgIG1vbml0b3IuZW5kKGZhbHNlKTtcbiAgICAgICAgICAgIGNvbnN0IGVycm9yUmVzcG9uc2UgPSBlcnJvckhhbmRsZXIuaGFuZGxlTm90Rm91bmRFcnJvcihcbiAgICAgICAgICAgICAgJ0FwcG9pbnRtZW50JyxcbiAgICAgICAgICAgICAgYXBwb2ludG1lbnRJZC50b1N0cmluZygpLFxuICAgICAgICAgICAgICByZXF1ZXN0SWQsXG4gICAgICAgICAgICAgIHtcbiAgICAgICAgICAgICAgICBvcGVyYXRpb246ICdjYW5jZWxfYXBwb2ludG1lbnQnLFxuICAgICAgICAgICAgICAgIC4uLmZ1bGxDb250ZXh0XG4gICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICk7XG4gICAgICAgICAgICByZXR1cm4ganNvblJlc3BvbnNlKGVycm9yUmVzcG9uc2Uuc3RhdHVzQ29kZSwgZXJyb3JSZXNwb25zZS5ib2R5KTtcbiAgICAgICAgICB9XG5cbiAgICAgICAgICBpZiAoY2xpZW50SWQpIHtcbiAgICAgICAgICAgIGlmIChleGlzdGluZy5jbGllbnRJZCAhPT0gcGFyc2VJbnQoY2xpZW50SWQsIDEwKSkge1xuICAgICAgICAgICAgICBsb2dnZXIud2FybignVW5hdXRob3JpemVkIGNhbmNlbGxhdGlvbiBhdHRlbXB0IGJ5IGNsaWVudCcsIHsgLi4uZnVsbENvbnRleHQsIGFjdHVhbENsaWVudElkOiBleGlzdGluZy5jbGllbnRJZCB9KTtcbiAgICAgICAgICAgICAgbW9uaXRvci5lbmQoZmFsc2UpO1xuICAgICAgICAgICAgICByZXR1cm4ganNvblJlc3BvbnNlKDQwMywgSlNPTi5zdHJpbmdpZnkoe1xuICAgICAgICAgICAgICAgIHN1Y2Nlc3M6IGZhbHNlLFxuICAgICAgICAgICAgICAgIGVycm9yOiB7XG4gICAgICAgICAgICAgICAgICBjb2RlOiBFcnJvclR5cGUuQVVUSE9SSVpBVElPTl9FUlJPUixcbiAgICAgICAgICAgICAgICAgIG1lc3NhZ2U6ICdZb3UgY2FuIG9ubHkgY2FuY2VsIHlvdXIgb3duIGFwcG9pbnRtZW50cydcbiAgICAgICAgICAgICAgICB9LFxuICAgICAgICAgICAgICAgIHJlcXVlc3RJZCxcbiAgICAgICAgICAgICAgICB0aW1lc3RhbXA6IG5ldyBEYXRlKCkudG9JU09TdHJpbmcoKVxuICAgICAgICAgICAgICB9KSk7XG4gICAgICAgICAgICB9XG4gICAgICAgICAgfSBlbHNlIGlmICh0aGVyYXBpc3RJZCkge1xuICAgICAgICAgICAgaWYgKGV4aXN0aW5nLnRoZXJhcGlzdElkICE9PSBwYXJzZUludCh0aGVyYXBpc3RJZCwgMTApKSB7XG4gICAgICAgICAgICAgIGxvZ2dlci53YXJuKCdVbmF1dGhvcml6ZWQgY2FuY2VsbGF0aW9uIGF0dGVtcHQgYnkgdGhlcmFwaXN0JywgeyAuLi5mdWxsQ29udGV4dCwgYWN0dWFsVGhlcmFwaXN0SWQ6IGV4aXN0aW5nLnRoZXJhcGlzdElkIH0pO1xuICAgICAgICAgICAgICBtb25pdG9yLmVuZChmYWxzZSk7XG4gICAgICAgICAgICAgIHJldHVybiBqc29uUmVzcG9uc2UoNDAzLCBKU09OLnN0cmluZ2lmeSh7XG4gICAgICAgICAgICAgICAgc3VjY2VzczogZmFsc2UsXG4gICAgICAgICAgICAgICAgZXJyb3I6IHtcbiAgICAgICAgICAgICAgICAgIGNvZGU6IEVycm9yVHlwZS5BVVRIT1JJWkFUSU9OX0VSUk9SLFxuICAgICAgICAgICAgICAgICAgbWVzc2FnZTogJ1lvdSBjYW4gb25seSBjYW5jZWwgeW91ciBvd24gYXBwb2ludG1lbnRzJ1xuICAgICAgICAgICAgICAgIH0sXG4gICAgICAgICAgICAgICAgcmVxdWVzdElkLFxuICAgICAgICAgICAgICAgIHRpbWVzdGFtcDogbmV3IERhdGUoKS50b0lTT1N0cmluZygpXG4gICAgICAgICAgICAgIH0pKTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgICB9XG5cbiAgICAgICAgICBjb25zdCBjYW5jZWxsZWRCeSA9IGNsaWVudElkID8gcGFyc2VJbnQoY2xpZW50SWQsIDEwKSA6IHBhcnNlSW50KHRoZXJhcGlzdElkISwgMTApO1xuXG4gICAgICAgICAgaWYgKGV4aXN0aW5nLnN0YXR1cyA9PT0gJ2NhbmNlbGxlZCcpIHtcbiAgICAgICAgICAgIGxvZ2dlci53YXJuKCdBdHRlbXB0IHRvIGNhbmNlbCBhbHJlYWR5IGNhbmNlbGxlZCBhcHBvaW50bWVudCcsIGZ1bGxDb250ZXh0KTtcbiAgICAgICAgICAgIG1vbml0b3IuZW5kKGZhbHNlKTtcbiAgICAgICAgICAgIGNvbnN0IGVycm9yUmVzcG9uc2UgPSBlcnJvckhhbmRsZXIuaGFuZGxlVmFsaWRhdGlvbkVycm9yKFxuICAgICAgICAgICAgICBbJ0FwcG9pbnRtZW50IGlzIGFscmVhZHkgY2FuY2VsbGVkJ10sXG4gICAgICAgICAgICAgIHJlcXVlc3RJZCxcbiAgICAgICAgICAgICAge1xuICAgICAgICAgICAgICAgIG9wZXJhdGlvbjogJ2NhbmNlbF9hcHBvaW50bWVudCcsXG4gICAgICAgICAgICAgICAgLi4uZnVsbENvbnRleHRcbiAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgKTtcbiAgICAgICAgICAgIHJldHVybiBqc29uUmVzcG9uc2UoZXJyb3JSZXNwb25zZS5zdGF0dXNDb2RlLCBlcnJvclJlc3BvbnNlLmJvZHkpO1xuICAgICAgICAgIH1cblxuICAgICAgICAgIGlmIChleGlzdGluZy5zdGF0dXMgPT09ICdjb21wbGV0ZWQnKSB7XG4gICAgICAgICAgICBsb2dnZXIud2FybignQXR0ZW1wdCB0byBjYW5jZWwgY29tcGxldGVkIGFwcG9pbnRtZW50JywgZnVsbENvbnRleHQpO1xuICAgICAgICAgICAgbW9uaXRvci5lbmQoZmFsc2UpO1xuICAgICAgICAgICAgY29uc3QgZXJyb3JSZXNwb25zZSA9IGVycm9ySGFuZGxlci5oYW5kbGVWYWxpZGF0aW9uRXJyb3IoXG4gICAgICAgICAgICAgIFsnQ2Fubm90IGNhbmNlbCBhIGNvbXBsZXRlZCBhcHBvaW50bWVudCddLFxuICAgICAgICAgICAgICByZXF1ZXN0SWQsXG4gICAgICAgICAgICAgIHtcbiAgICAgICAgICAgICAgICBvcGVyYXRpb246ICdjYW5jZWxfYXBwb2ludG1lbnQnLFxuICAgICAgICAgICAgICAgIC4uLmZ1bGxDb250ZXh0XG4gICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICk7XG4gICAgICAgICAgICByZXR1cm4ganNvblJlc3BvbnNlKGVycm9yUmVzcG9uc2Uuc3RhdHVzQ29kZSwgZXJyb3JSZXNwb25zZS5ib2R5KTtcbiAgICAgICAgICB9XG5cbiAgICAgICAgICBjb25zdCBjYW5jZWxsZWQgPSBhd2FpdCBhcHBvaW50bWVudFNlcnZpY2UuY2FuY2VsQXBwb2ludG1lbnQoYXBwb2ludG1lbnRJZCwge1xuICAgICAgICAgICAgY2FuY2VsbGVkQnksXG4gICAgICAgICAgICBjYW5jZWxsYXRpb25SZWFzb246IGV2ZW50LmJvZHkgPyBKU09OLnBhcnNlKGV2ZW50LmJvZHkpLmNhbmNlbGxhdGlvblJlYXNvbiA6IHVuZGVmaW5lZCxcbiAgICAgICAgICB9KTtcblxuICAgICAgICAgIGxvZ2dlci5sb2dCdXNpbmVzc0xvZ2ljKCdhcHBvaW50bWVudF9jYW5jZWxsYXRpb24nLCB0cnVlLCB7IGNhbmNlbGxlZEJ5IH0sIGZ1bGxDb250ZXh0KTtcbiAgICAgICAgICBtb25pdG9yLmVuZCh0cnVlKTtcblxuICAgICAgICAgIGNvbnN0IHJlc3BvbnNlQXBwb2ludG1lbnQgPSB0b1NuYWtlQ2FzZShjYW5jZWxsZWQpO1xuICAgICAgICAgIGNvbnN0IHN1Y2Nlc3NSZXNwb25zZSA9IGVycm9ySGFuZGxlci5mb3JtYXRTdWNjZXNzUmVzcG9uc2UoXG4gICAgICAgICAgICByZXNwb25zZUFwcG9pbnRtZW50LFxuICAgICAgICAgICAgcmVxdWVzdElkLFxuICAgICAgICAgICAgXCJBcHBvaW50bWVudCBjYW5jZWxsZWQgc3VjY2Vzc2Z1bGx5XCJcbiAgICAgICAgICApO1xuXG4gICAgICAgICAgcmV0dXJuIGpzb25SZXNwb25zZShzdWNjZXNzUmVzcG9uc2Uuc3RhdHVzQ29kZSwgc3VjY2Vzc1Jlc3BvbnNlLmJvZHkpO1xuICAgICAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgICAgIGxvZ2dlci5lcnJvcignRmFpbGVkIHRvIGNhbmNlbCBhcHBvaW50bWVudCcsIHtcbiAgICAgICAgICAgIC4uLmZ1bGxDb250ZXh0LFxuICAgICAgICAgICAgZXJyb3I6IGVycm9yIGluc3RhbmNlb2YgRXJyb3IgPyBlcnJvci5tZXNzYWdlIDogU3RyaW5nKGVycm9yKSxcbiAgICAgICAgICB9KTtcblxuICAgICAgICAgIGNvbnN0IGVycm9yUmVzcG9uc2UgPSBlcnJvckhhbmRsZXIuaGFuZGxlSW50ZXJuYWxFcnJvcihcbiAgICAgICAgICAgIHJlcXVlc3RJZCxcbiAgICAgICAgICAgIGVycm9yIGluc3RhbmNlb2YgRXJyb3IgPyBlcnJvciA6IG5ldyBFcnJvcihTdHJpbmcoZXJyb3IpKSxcbiAgICAgICAgICAgIHtcbiAgICAgICAgICAgICAgb3BlcmF0aW9uOiAnY2FuY2VsX2FwcG9pbnRtZW50JyxcbiAgICAgICAgICAgICAgLi4uZnVsbENvbnRleHRcbiAgICAgICAgICAgIH1cbiAgICAgICAgICApO1xuXG4gICAgICAgICAgcmV0dXJuIGpzb25SZXNwb25zZShlcnJvclJlc3BvbnNlLnN0YXR1c0NvZGUsIGVycm9yUmVzcG9uc2UuYm9keSk7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9XG5cbiAgICBsb2dnZXIud2FybignUm91dGUgbm90IGZvdW5kJywgbG9nQ29udGV4dCk7XG4gICAgY29uc3QgZXJyb3JSZXNwb25zZSA9IGVycm9ySGFuZGxlci5oYW5kbGVOb3RGb3VuZEVycm9yKFxuICAgICAgJ1JvdXRlJyxcbiAgICAgIHBhdGgsXG4gICAgICByZXF1ZXN0SWQsXG4gICAgICB7XG4gICAgICAgIG9wZXJhdGlvbjogJ3JvdXRlX2hhbmRsZXInLFxuICAgICAgICAuLi5sb2dDb250ZXh0XG4gICAgICB9XG4gICAgKTtcbiAgICByZXR1cm4ganNvblJlc3BvbnNlKGVycm9yUmVzcG9uc2Uuc3RhdHVzQ29kZSwgZXJyb3JSZXNwb25zZS5ib2R5KTtcblxuICB9IGNhdGNoIChlcnI6IGFueSkge1xuICAgIGxvZ2dlci5lcnJvcignVW5oYW5kbGVkIGVycm9yIGluIGhhbmRsZXInLCBsb2dDb250ZXh0LCBlcnIpO1xuXG4gICAgLy8gVXNlIHNoYXJlZCBlcnJvciBoYW5kbGVyIGZvciBjb25zaXN0ZW50IGVycm9yIHJlc3BvbnNlc1xuICAgIGNvbnN0IGVycm9yUmVzcG9uc2UgPSBlcnJvckhhbmRsZXIuaGFuZGxlSW50ZXJuYWxFcnJvcihcbiAgICAgIHJlcXVlc3RJZCxcbiAgICAgIGVycixcbiAgICAgIHtcbiAgICAgICAgb3BlcmF0aW9uOiAnaGFuZGxlcl9lcnJvcicsXG4gICAgICAgIC4uLmxvZ0NvbnRleHRcbiAgICAgIH1cbiAgICApO1xuXG4gICAgcmV0dXJuIGpzb25SZXNwb25zZShlcnJvclJlc3BvbnNlLnN0YXR1c0NvZGUsIGVycm9yUmVzcG9uc2UuYm9keSk7XG4gIH1cbn07XG5cbi8vIEV4cG9ydCBoYW5kbGVyIHdpdGggbG9nZ2luZyBtaWRkbGV3YXJlXG5leHBvcnQgY29uc3QgaGFuZGxlciA9IHdpdGhMb2dnaW5nKGhhbmRsZXJJbXBsLCBsb2dnZXIpO1xuIl19