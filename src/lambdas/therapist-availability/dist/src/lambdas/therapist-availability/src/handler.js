"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handler = void 0;
const error_handling_1 = require("../../../shared/error-handling");
const logging_1 = require("../../../shared/logging");
const validation_1 = require("./validation");
const availability_transformation_service_1 = require("../../../lib/availability-transformation-service");
const prisma_service_1 = require("../../../lib/prisma-service");
const SERVICE_NAME = 'therapist-availability';
const logger = (0, logging_1.createEnhancedLogger)(SERVICE_NAME);
const errorHandler = (0, error_handling_1.createErrorHandler)(SERVICE_NAME);
const prisma = (0, prisma_service_1.getPrisma)();
// Log service initialization
logger.info('Therapist availability service initialized', {
    service: SERVICE_NAME,
    database: 'PostgreSQL via Prisma',
    operation: 'service_init',
});
/**
 * Convert camelCase keys to snake_case for API responses
 */
function toSnakeCase(obj) {
    if (obj === null || obj === undefined) {
        return obj;
    }
    if (Array.isArray(obj)) {
        return obj.map(item => toSnakeCase(item));
    }
    if (typeof obj === 'object' && obj.constructor === Object) {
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
        // Create new therapist availability
        if (path === "/therapists/availability" && method === "POST") {
            const monitor = new logging_1.EnhancedPerformanceMonitor(logger, 'create_therapist_availability', logContext);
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
                    return (0, error_handling_1.withCorsHeaders)(response);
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
                const doctorAvailability = availability_transformation_service_1.AvailabilityTransformationService.transformWeeklyScheduleToDoctorAvailability(therapistId, body.workSchedule, body.timezone || 'UTC');
                // Convert to snake_case for API response
                const responseData = toSnakeCase(doctorAvailability);
                const response = errorHandler.formatSuccessResponse({
                    availability_id: responseData.availability_id,
                    message: "Therapist availability created successfully",
                    data: responseData
                }, requestId, "Therapist availability created successfully");
                response.statusCode = 201;
                return (0, error_handling_1.withCorsHeaders)(response);
            }
            catch (error) {
                monitor.endWithError(error);
                const response = errorHandler.handleDatabaseError('create', requestId, error, {
                    operation: 'create_availability',
                    ...therapistContext,
                });
                return (0, error_handling_1.withCorsHeaders)(response);
            }
        }
        // GET /therapists/availability/{therapistId}/slots — available time slots for a date
        const slotsMatch = path.match(/^\/therapists\/availability\/([^\/]+)\/slots$/);
        if (slotsMatch && method === 'GET') {
            const therapistId = decodeURIComponent(slotsMatch[1]);
            const therapistContext = { ...logContext, therapistId };
            const monitor = new logging_1.EnhancedPerformanceMonitor(logger, 'get_available_slots', therapistContext);
            try {
                // Parse query params: date (YYYY-MM-DD), optional slotDuration
                const queryParams = event.queryStringParameters || {};
                const dateStr = queryParams.date;
                if (!dateStr) {
                    monitor.end(false);
                    const response = errorHandler.handleValidationError(['date query parameter is required (YYYY-MM-DD)'], event.requestContext.requestId, therapistContext);
                    return (0, error_handling_1.withCorsHeaders)(response);
                }
                const requestedDate = new Date(dateStr + 'T00:00:00');
                const dayNames = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
                const dayOfWeek = dayNames[requestedDate.getDay()];
                // Get therapist profile with weekly schedule
                const therapist = await prisma.user.findUnique({
                    where: { id: parseInt(therapistId) },
                    include: { therapistProfile: true }
                });
                if (!therapist || !therapist.therapistProfile) {
                    monitor.end(false);
                    const response = errorHandler.handleNotFoundError('Therapist', therapistId, event.requestContext.requestId, therapistContext);
                    return (0, error_handling_1.withCorsHeaders)(response);
                }
                const weeklySchedule = therapist.therapistProfile.weeklySchedule || {};
                const daySchedule = weeklySchedule[dayOfWeek];
                // If therapist doesn't work this day, return empty
                if (!daySchedule || !daySchedule.isWorking) {
                    monitor.end(true, { slotsCount: 0 });
                    const response = errorHandler.formatSuccessResponse({ slots: [], date: dateStr, dayOfWeek }, event.requestContext.requestId);
                    return (0, error_handling_1.withCorsHeaders)(response);
                }
                // Generate raw time slots from work hours
                const slotDuration = parseInt(queryParams.slotDuration || '60', 10);
                const breakDuration = parseInt(queryParams.breakDuration || '0', 10);
                const time_slot_generator_1 = require("./time-slot-generator");
                const rawSlots = time_slot_generator_1.TimeSlotGenerator.generateTimeSlots(
                    daySchedule.startTime || '09:00',
                    daySchedule.endTime || '17:00',
                    { slotDurationMinutes: slotDuration, breakDurationMinutes: breakDuration }
                );
                // Get existing appointments for this therapist on this date to exclude booked slots
                const dayStart = new Date(dateStr + 'T00:00:00.000Z');
                const dayEnd = new Date(dateStr + 'T23:59:59.999Z');
                const existingAppointments = await prisma.appointment.findMany({
                    where: {
                        therapistId: parseInt(therapistId),
                        startTime: { gte: dayStart, lte: dayEnd },
                        status: { in: ['scheduled', 'confirmed', 'initiated'] }
                    },
                    select: { startTime: true, endTime: true }
                });
                // Build set of booked time ranges (in HH:MM format)
                const bookedRanges = existingAppointments.map(a => ({
                    start: `${String(a.startTime.getUTCHours()).padStart(2, '0')}:${String(a.startTime.getUTCMinutes()).padStart(2, '0')}`,
                    end: `${String(a.endTime.getUTCHours()).padStart(2, '0')}:${String(a.endTime.getUTCMinutes()).padStart(2, '0')}`
                }));
                // Filter out booked slots
                const availableSlots = rawSlots.filter(slot => {
                    return !bookedRanges.some(booked =>
                        slot.startTime < booked.end && slot.endTime > booked.start
                    );
                }).map(slot => ({
                    startTime: slot.startTime,
                    endTime: slot.endTime,
                    isAvailable: true
                }));
                logger.logBusinessEvent('available_slots_generated', true, {
                    therapistId, date: dateStr, dayOfWeek,
                    totalSlots: rawSlots.length,
                    bookedSlots: existingAppointments.length,
                    availableSlots: availableSlots.length
                }, therapistContext);
                monitor.end(true, { slotsCount: availableSlots.length });
                const response = errorHandler.formatSuccessResponse({
                    slots: availableSlots,
                    date: dateStr,
                    dayOfWeek,
                    totalSlots: rawSlots.length,
                    bookedCount: existingAppointments.length
                }, event.requestContext.requestId);
                return (0, error_handling_1.withCorsHeaders)(response);
            } catch (error) {
                monitor.endWithError(error);
                const response = errorHandler.handleDatabaseError('query', event.requestContext.requestId, error, therapistContext);
                return (0, error_handling_1.withCorsHeaders)(response);
            }
        }
        // Handle /therapists/availability/{therapistId} routes
        const availabilityForTherapistMatch = path.match(/^\/therapists\/availability\/([^\/]+)$/);
        if (availabilityForTherapistMatch) {
            const therapistId = decodeURIComponent(availabilityForTherapistMatch[1]);
            const therapistContext = { ...logContext, therapistId };
            if (!(0, validation_1.validateDoctorId)(therapistId)) {
                const response = errorHandler.handleValidationError(['Invalid therapistId format'], requestId, {
                    operation: 'validate_therapist_id',
                    ...therapistContext,
                });
                return (0, error_handling_1.withCorsHeaders)(response);
            }
            // GET therapist availability
            if (method === "GET") {
                const monitor = new logging_1.EnhancedPerformanceMonitor(logger, 'get_availability_for_therapist', therapistContext);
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
                        return (0, error_handling_1.withCorsHeaders)(response);
                    }
                    // Transform Prisma data to doctor availability format
                    const weeklySchedule = therapist.therapistProfile.weeklySchedule || {};
                    logger.logBusinessEvent('therapist_availability_raw_data', true, {
                        weeklyScheduleKeys: Object.keys(weeklySchedule),
                        weeklyScheduleData: JSON.stringify(weeklySchedule),
                        timezone: therapist.therapistProfile.timezone
                    }, therapistContext);
                    const doctorAvailability = availability_transformation_service_1.AvailabilityTransformationService.transformWeeklyScheduleToDoctorAvailability(therapistId, weeklySchedule, therapist.therapistProfile.timezone);
                    const filteredAvailabilities = [doctorAvailability];
                    logger.logBusinessEvent('therapist_availability_fetch', true, {
                        availabilityCount: filteredAvailabilities.length,
                        source: 'Prisma'
                    }, therapistContext);
                    monitor.end(true, { availabilityCount: filteredAvailabilities.length });
                    // Convert to snake_case for API response
                    const responseData = filteredAvailabilities.map(item => toSnakeCase(item));
                    const response = errorHandler.formatPaginatedResponse(responseData, responseData.length, requestId);
                    return (0, error_handling_1.withCorsHeaders)(response);
                }
                catch (error) {
                    monitor.endWithError(error);
                    const response = errorHandler.handleDatabaseError('query', requestId, error, {
                        operation: 'get_availability',
                        ...therapistContext,
                    });
                    return (0, error_handling_1.withCorsHeaders)(response);
                }
            }
            // PUT update therapist availability
            if (method === "PUT") {
                const monitor = new logging_1.EnhancedPerformanceMonitor(logger, 'update_availability_for_therapist', therapistContext);
                const body = event.body ? JSON.parse(event.body) : {};
                const updateData = body;
                const validationErrors = (0, validation_1.validateUpdateRequest)(updateData);
                if (validationErrors.length > 0) {
                    monitor.end(false);
                    const response = errorHandler.handleValidationError(validationErrors, requestId, {
                        operation: 'update_availability',
                        ...therapistContext,
                    });
                    return (0, error_handling_1.withCorsHeaders)(response);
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
                        return (0, error_handling_1.withCorsHeaders)(response);
                    }
                    // Use provided workSchedule or keep existing
                    const workSchedule = updateData.workSchedule || therapist.therapistProfile.weeklySchedule;
                    // Update therapist profile
                    const dbStart = Date.now();
                    await prisma.therapistProfile.update({
                        where: { userId: parseInt(therapistId) },
                        data: {
                            weeklySchedule: workSchedule,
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
                    const doctorAvailability = availability_transformation_service_1.AvailabilityTransformationService.transformWeeklyScheduleToDoctorAvailability(therapistId, workSchedule, updateData.timezone || therapist.therapistProfile.timezone);
                    // Convert to snake_case for API response
                    const responseData = toSnakeCase(doctorAvailability);
                    const response = errorHandler.formatSuccessResponse({
                        message: "Therapist availability updated successfully",
                        data: responseData
                    }, requestId, "Therapist availability updated successfully");
                    return (0, error_handling_1.withCorsHeaders)(response);
                }
                catch (error) {
                    monitor.endWithError(error);
                    const response = errorHandler.handleDatabaseError('update', requestId, error, {
                        operation: 'update_availability',
                        ...therapistContext,
                    });
                    return (0, error_handling_1.withCorsHeaders)(response);
                }
            }
        }
        // Handle therapist-specific availability routes
        const therapistAvailabilityMatch = path.match(/^\/therapists\/([^\/]+)\/availability$/);
        if (therapistAvailabilityMatch) {
            const therapistId = decodeURIComponent(therapistAvailabilityMatch[1]);
            const therapistContext = { ...logContext, therapistId };
            if (!(0, validation_1.validateDoctorId)(therapistId)) {
                const response = errorHandler.handleValidationError(['Invalid therapistId format'], requestId, {
                    operation: 'validate_therapist_id',
                    ...therapistContext,
                });
                return (0, error_handling_1.withCorsHeaders)(response);
            }
            // GET therapist availability
            if (method === "GET") {
                const monitor = new logging_1.EnhancedPerformanceMonitor(logger, 'get_therapist_availability', therapistContext);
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
                        return (0, error_handling_1.withCorsHeaders)(response);
                    }
                    // Transform Prisma data to doctor availability format
                    const weeklySchedule = therapist.therapistProfile.weeklySchedule || {};
                    const doctorAvailability = availability_transformation_service_1.AvailabilityTransformationService.transformWeeklyScheduleToDoctorAvailability(therapistId, weeklySchedule, therapist.therapistProfile.timezone);
                    const filteredAvailabilities = [doctorAvailability];
                    logger.logBusinessEvent('therapist_availability_fetch', true, {
                        availabilityCount: filteredAvailabilities.length,
                        source: 'Prisma'
                    }, therapistContext);
                    monitor.end(true, { availabilityCount: filteredAvailabilities.length });
                    // Convert to snake_case for API response
                    const responseData = filteredAvailabilities.map(item => toSnakeCase(item));
                    const response = errorHandler.formatPaginatedResponse(responseData, responseData.length, requestId);
                    return (0, error_handling_1.withCorsHeaders)(response);
                }
                catch (error) {
                    monitor.endWithError(error);
                    const response = errorHandler.handleDatabaseError('query', requestId, error, {
                        operation: 'get_availability',
                        ...therapistContext,
                    });
                    return (0, error_handling_1.withCorsHeaders)(response);
                }
            }
            // POST create therapist availability
            if (method === "POST") {
                const monitor = new logging_1.EnhancedPerformanceMonitor(logger, 'create_therapist_availability', therapistContext);
                try {
                    logger.info('Creating therapist availability', therapistContext);
                    const body = event.body ? JSON.parse(event.body) : {};
                    const requestData = { ...body, doctorId: therapistId };
                    // Validate using the validation function
                    const validationErrors = (0, validation_1.validateCreateRequest)(requestData);
                    if (validationErrors.length > 0) {
                        const response = {
                            statusCode: 400,
                            body: JSON.stringify({
                                success: false,
                                error: { code: 'VALIDATION_ERROR', message: validationErrors.join('; ') },
                                requestId
                            })
                        };
                        return (0, error_handling_1.withCorsHeaders)(response);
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
                        return (0, error_handling_1.withCorsHeaders)(response);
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
                    const doctorAvailability = availability_transformation_service_1.AvailabilityTransformationService.transformWeeklyScheduleToDoctorAvailability(therapistId, requestData.workSchedule, requestData.timezone || 'UTC');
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
                    return (0, error_handling_1.withCorsHeaders)(response);
                }
                catch (error) {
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
                    return (0, error_handling_1.withCorsHeaders)(response);
                }
            }
            // PUT update therapist availability
            if (method === "PUT") {
                const monitor = new logging_1.EnhancedPerformanceMonitor(logger, 'update_therapist_availability', therapistContext);
                const body = event.body ? JSON.parse(event.body) : {};
                const updateData = body;
                const validationErrors = (0, validation_1.validateUpdateRequest)(updateData);
                if (validationErrors.length > 0) {
                    monitor.end(false);
                    const response = errorHandler.handleValidationError(validationErrors, requestId, {
                        operation: 'update_availability',
                        ...therapistContext,
                    });
                    return (0, error_handling_1.withCorsHeaders)(response);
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
                        return (0, error_handling_1.withCorsHeaders)(response);
                    }
                    // Use provided workSchedule or keep existing
                    const workSchedule = updateData.workSchedule || therapist.therapistProfile.weeklySchedule;
                    // Update therapist profile
                    const dbStart = Date.now();
                    await prisma.therapistProfile.update({
                        where: { userId: parseInt(therapistId) },
                        data: {
                            weeklySchedule: workSchedule,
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
                    const doctorAvailability = availability_transformation_service_1.AvailabilityTransformationService.transformWeeklyScheduleToDoctorAvailability(therapistId, workSchedule, updateData.timezone || therapist.therapistProfile.timezone);
                    // Convert to snake_case for API response
                    const responseData = toSnakeCase(doctorAvailability);
                    const response = errorHandler.formatSuccessResponse({
                        message: "Therapist availability updated successfully",
                        data: responseData
                    }, requestId, "Therapist availability updated successfully");
                    return (0, error_handling_1.withCorsHeaders)(response);
                }
                catch (error) {
                    monitor.endWithError(error);
                    const response = errorHandler.handleDatabaseError('update', requestId, error, {
                        operation: 'update_availability',
                        ...therapistContext,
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
const handler = async (event, _context) => {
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