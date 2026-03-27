"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handler = void 0;
const error_handling_1 = require("../../../shared/error-handling");
const validation_1 = require("./validation");
const logger_1 = require("../../../shared/logger");
const prisma_service_1 = require("../../../lib/prisma-service");
const therapist_service_1 = require("../../../lib/therapist-service");
const therapist_profile_service_1 = require("../../../lib/therapist-profile-service");
const SERVICE_NAME = 'therapists';
const logger = (0, logger_1.createLogger)(SERVICE_NAME);
const errorHandler = (0, error_handling_1.createErrorHandler)(SERVICE_NAME);
const prisma = (0, prisma_service_1.getPrisma)();
const therapistService = new therapist_service_1.TherapistService(prisma);
const therapistProfileService = new therapist_profile_service_1.TherapistProfileService(prisma);
// Helper function to convert camelCase to snake_case
function toSnakeCase(obj) {
    if (obj === null || obj === undefined) {
        return obj;
    }
    if (Array.isArray(obj)) {
        return obj.map(item => toSnakeCase(item));
    }
    if (obj instanceof Date) {
        return obj;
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
function jsonResponse(statusCode, body) {
    return (0, error_handling_1.withCorsHeaders)({
        statusCode,
        body
    });
}
const handlerImpl = async (event) => {
    // Parse event if it's a string
    let parsedEvent = event;
    if (typeof event === 'string') {
        try {
            parsedEvent = JSON.parse(event);
        }
        catch (e) {
            parsedEvent = event;
        }
    }
    // Handle both API Gateway v1 and v2 event formats
    const path = parsedEvent.rawPath || parsedEvent.path || parsedEvent.requestContext?.http?.path || "/";
    const method = parsedEvent.httpMethod || parsedEvent.requestContext?.http?.method || parsedEvent.requestContext?.http?.method;
    const requestId = parsedEvent.requestContext?.requestId || parsedEvent.requestContext?.requestId;
    const logContext = {
        requestId,
        path,
        method,
        userAgent: parsedEvent.headers?.['user-agent'],
        ip: parsedEvent.requestContext?.http?.sourceIp
    };
    logger.info('Handler received event', {
        ...logContext,
        eventKeys: Object.keys(parsedEvent),
        pathCheck: `path === "/therapists": ${path === "/therapists"}`,
        methodCheck: `method === "GET": ${method === "GET"}`
    });
    try {
        // Handle CORS preflight requests
        if (method === "OPTIONS") {
            return jsonResponse(200, JSON.stringify({ message: "CORS preflight" }));
        }
        // Create new therapist
        if (path === "/therapists" && method === "POST") {
            const monitor = new logger_1.PerformanceMonitor(logger, 'create_doctor_basic_info', logContext);
            const body = parsedEvent.body ? JSON.parse(parsedEvent.body) : {};
            const validationErrors = (0, validation_1.validateCreateRequest)(body);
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
            logger.info('Processing therapist creation request', {
                ...logContext,
                email: body.email,
                firstName: body.firstName,
                lastName: body.lastName,
                name: body.name,
                location: body.location,
                source: 'signup'
            });
            // Extract first and last name — accept either a full 'name' field or separate 'firstName'/'lastName'
            const nameParts = body.name ? body.name.split(' ') : [];
            const firstName = body.firstName || nameParts[0] || '';
            const lastName = body.lastName || nameParts.slice(1).join(' ') || '';
            // Check for duplicate therapist (only if name and location are provided)
            const isDuplicate = (firstName || lastName || body.location)
                ? await therapistService.checkDuplicateTherapist(firstName, lastName, body.location)
                : false;
            if (isDuplicate) {
                logger.warn('Therapist creation attempt with duplicate name/location', {
                    ...logContext,
                    firstName,
                    lastName,
                    location: body.location
                });
                monitor.end(false);
                const errorResponse = errorHandler.handleDuplicateError('Therapist', 'name/location combination', requestId, {
                    operation: 'create_therapist',
                    ...logContext
                });
                return jsonResponse(errorResponse.statusCode, errorResponse.body);
            }
            try {
                const dbStart = Date.now();
                const therapist = await therapistService.createTherapist({
                    email: body.email || `therapist-${Date.now()}@bedrockhealth.local`,
                    firstName,
                    lastName,
                    title: body.title,
                    gender: body.gender,
                    languagesSpoken: body.language,
                    rating: body.rating,
                    yearsOfExperience: body.yearsExperience,
                    profilePhoto: body.imagePath,
                    location: body.location,
                });
                const dbTime = Date.now() - dbStart;
                logger.logDatabaseOperation('create', 'therapist', true, dbTime, {
                    ...logContext,
                    therapistId: therapist.id
                });
                // Convert to snake_case for API response
                const therapistResponse = toSnakeCase(therapist);
                logger.logBusinessLogic('therapist_creation', true, {
                    therapistId: therapist.id,
                    firstName,
                    lastName,
                    location: body.location
                }, logContext);
                logger.info('Therapist created successfully', {
                    ...logContext,
                    therapistId: therapist.id,
                    hasProfilePhoto: !!therapist.therapistProfile?.profilePhoto,
                    languageCount: therapist.therapistProfile?.languagesSpoken?.length || 0
                });
                monitor.end(true, { therapistId: therapist.id });
                const successResponse = errorHandler.createSuccessResponse(therapistResponse, requestId, "Therapist created successfully");
                return jsonResponse(201, JSON.stringify(successResponse));
            }
            catch (error) {
                logger.error('Error creating therapist', {
                    ...logContext,
                    firstName,
                    lastName,
                    error: error instanceof Error ? error.message : String(error)
                });
                monitor.end(false);
                const errorResponse = errorHandler.handleInternalError(requestId, error instanceof Error ? error : new Error(String(error)), {
                    operation: 'create_therapist',
                    ...logContext
                });
                return jsonResponse(errorResponse.statusCode, errorResponse.body);
            }
        }
        // Get all therapists with pagination
        // GET /therapists/me — resolve the calling therapist's integer ID from their Cognito JWT sub
        if (path === "/therapists/me" && method === "GET") {
            try {
                const authHeader = parsedEvent.headers?.Authorization || parsedEvent.headers?.authorization || '';
                const token = authHeader.replace(/^Bearer\s+/i, '');
                if (!token) {
                    return jsonResponse(401, JSON.stringify({ error: 'Missing Authorization header' }));
                }
                // Decode JWT payload (no verification needed — API Gateway already validates the token)
                const payloadBase64 = token.split('.')[1];
                if (!payloadBase64) {
                    return jsonResponse(401, JSON.stringify({ error: 'Invalid token format' }));
                }
                const payload = JSON.parse(Buffer.from(payloadBase64, 'base64').toString('utf8'));
                const cognitoSub = payload.sub;
                const email = payload.email;
                if (!cognitoSub && !email) {
                    return jsonResponse(401, JSON.stringify({ error: 'Token missing sub and email claims' }));
                }
                // Look up user by cognitoId first, then fall back to email
                let user = null;
                if (cognitoSub) {
                    user = await prisma.user.findUnique({
                        where: { cognitoId: cognitoSub },
                        include: { therapistProfile: true }
                    });
                }
                if (!user && email) {
                    user = await prisma.user.findUnique({
                        where: { email },
                        include: { therapistProfile: true }
                    });
                    // Backfill cognitoId if missing
                    if (user && cognitoSub && !user.cognitoId) {
                        user = await prisma.user.update({
                            where: { id: user.id },
                            data: { cognitoId: cognitoSub },
                            include: { therapistProfile: true }
                        });
                    }
                }
                if (!user) {
                    return jsonResponse(404, JSON.stringify({ error: 'Therapist not found' }));
                }
                // Return full profile data converted to snake_case, wrapped in standard success envelope
                const meResponse = toSnakeCase(user);
                const successResponse = errorHandler.formatSuccessResponse(meResponse, requestId);
                return jsonResponse(successResponse.statusCode, successResponse.body);
            }
            catch (err) {
                logger.error('Error in /therapists/me', { error: err instanceof Error ? err.message : String(err) });
                return jsonResponse(500, JSON.stringify({ error: 'Internal server error' }));
            }
        }
        if (path === "/therapists" && method === "GET") {
            const monitor = new logger_1.PerformanceMonitor(logger, 'list_therapists', logContext);
            const queryParams = parsedEvent.queryStringParameters || {};
            // Parse filter parameters
            const specialty = queryParams.specialty ? queryParams.specialty.toLowerCase() : undefined;
            const location = queryParams.location || undefined;
            const minRating = queryParams.minRating ? parseFloat(queryParams.minRating) : undefined;
            const minPrice = queryParams.minPrice ? parseInt(queryParams.minPrice) : undefined;
            const maxPrice = queryParams.maxPrice ? parseInt(queryParams.maxPrice) : undefined;
            const minYearsExperience = queryParams.minYearsExperience ? parseInt(queryParams.minYearsExperience) : undefined;
            const gender = queryParams.gender || undefined;
            const languages = queryParams.languages ? queryParams.languages.split(',').map((l) => l.trim().toLowerCase()) : [];
            const availableDays = queryParams.availableDays ? queryParams.availableDays.split(',') : [];
            const sessionTypes = queryParams.sessionTypes ? queryParams.sessionTypes.split(',') : [];
            // Validate pagination parameters
            const paginationErrors = [];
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
                const errorResponse = errorHandler.handleValidationError(paginationValidation.errors, requestId, {
                    operation: 'list_therapists',
                    ...logContext
                });
                return jsonResponse(errorResponse.statusCode, errorResponse.body);
            }
            const limit = parseInt(queryParams.limit || "20");
            const skip = parseInt(queryParams.skip || "0");
            logger.info('Fetching therapists list with filters', {
                ...logContext,
                limit,
                skip,
                specialty,
                location,
                minRating,
                minPrice,
                maxPrice,
                minYearsExperience,
                gender,
                languages,
                availableDays,
                sessionTypes
            });
            try {
                const dbStart = Date.now();
                const therapists = await therapistService.listTherapists({
                    isActive: true,
                    specialty,
                    location,
                    minRating,
                    minPrice,
                    maxPrice,
                    minYearsExperience,
                    gender,
                    languages: languages.length > 0 ? languages : undefined,
                    availableDays: availableDays.length > 0 ? availableDays : undefined,
                    sessionTypes: sessionTypes.length > 0 ? sessionTypes : undefined
                }, skip, Math.min(limit, 100));
                const dbTime = Date.now() - dbStart;
                logger.logDatabaseOperation('list', 'therapist', true, dbTime, {
                    ...logContext,
                    itemCount: therapists.length
                });
                const countStart = Date.now();
                const total = await therapistService.countTherapists({
                    isActive: true,
                    specialty,
                    location,
                    minRating,
                    minPrice,
                    maxPrice,
                    minYearsExperience,
                    gender,
                    languages: languages.length > 0 ? languages : undefined
                });
                const countTime = Date.now() - countStart;
                logger.logDatabaseOperation('count', 'therapist', true, countTime, logContext);
                // Convert to snake_case for API response
                const therapistList = toSnakeCase(therapists);
                logger.info('Therapists retrieved successfully', {
                    ...logContext,
                    therapistCount: therapists.length
                });
                monitor.end(true, { itemCount: therapists.length });
                const paginatedResponse = errorHandler.formatPaginatedResponse(therapistList, total, requestId, skip, skip + therapists.length < total ? (skip + therapists.length).toString() : undefined);
                return jsonResponse(paginatedResponse.statusCode, paginatedResponse.body);
            }
            catch (error) {
                logger.error('Error listing therapists', {
                    ...logContext,
                    error: error instanceof Error ? error.message : String(error)
                });
                monitor.end(false);
                const errorResponse = errorHandler.handleInternalError(requestId, error instanceof Error ? error : new Error(String(error)), {
                    operation: 'list_therapists',
                    ...logContext
                });
                return jsonResponse(errorResponse.statusCode, errorResponse.body);
            }
        }
        // Handle therapist-specific routes
        const doctorIdMatch = path.match(/^\/therapists\/([^\/]+)$/);
        if (doctorIdMatch) {
            const doctorId = decodeURIComponent(doctorIdMatch[1]);
            const doctorContext = { ...logContext, doctorId };
            // Get specific therapist
            if (method === "GET") {
                const monitor = new logger_1.PerformanceMonitor(logger, 'get_therapist', doctorContext);
                logger.info('Fetching therapist', doctorContext);
                try {
                    const therapistId = parseInt(doctorId);
                    if (isNaN(therapistId)) {
                        logger.warn('Invalid therapist ID format', doctorContext);
                        monitor.end(false);
                        const errorResponse = errorHandler.handleValidationError(['Invalid therapist ID format'], requestId, {
                            operation: 'get_therapist',
                            ...doctorContext
                        });
                        return jsonResponse(errorResponse.statusCode, errorResponse.body);
                    }
                    const dbStart = Date.now();
                    const therapist = await therapistService.getTherapist(therapistId);
                    const dbTime = Date.now() - dbStart;
                    logger.logDatabaseOperation('get', 'therapist', true, dbTime, doctorContext);
                    if (!therapist) {
                        logger.warn('Therapist not found', doctorContext);
                        monitor.end(false);
                        const errorResponse = errorHandler.handleNotFoundError('Therapist', doctorId, requestId, {
                            operation: 'get_therapist',
                            ...doctorContext
                        });
                        return jsonResponse(errorResponse.statusCode, errorResponse.body);
                    }
                    // Convert to snake_case for API response
                    const therapistResponse = toSnakeCase(therapist);
                    logger.info('Therapist retrieved successfully', {
                        ...doctorContext,
                        hasProfilePhoto: !!therapist.therapistProfile?.profilePhoto,
                        languageCount: therapist.therapistProfile?.languagesSpoken?.length || 0
                    });
                    monitor.end(true);
                    const successResponse = errorHandler.formatSuccessResponse(therapistResponse, requestId);
                    return jsonResponse(successResponse.statusCode, successResponse.body);
                }
                catch (error) {
                    logger.error('Error fetching therapist', {
                        ...doctorContext,
                        error: error instanceof Error ? error.message : String(error)
                    });
                    monitor.end(false);
                    const errorResponse = errorHandler.handleInternalError(requestId, error instanceof Error ? error : new Error(String(error)), {
                        operation: 'get_therapist',
                        ...doctorContext
                    });
                    return jsonResponse(errorResponse.statusCode, errorResponse.body);
                }
            }
            // Update therapist
            if (method === "PUT") {
                const monitor = new logger_1.PerformanceMonitor(logger, 'update_therapist', doctorContext);
                const body = parsedEvent.body ? JSON.parse(parsedEvent.body) : {};
                const updateData = body;
                const validationErrors = (0, validation_1.validateUpdateRequest)(updateData);
                const validationResult = {
                    isValid: validationErrors.length === 0,
                    errors: validationErrors
                };
                if (!validationResult.isValid) {
                    logger.logValidationError(validationResult.errors, doctorContext);
                    monitor.end(false);
                    const errorResponse = errorHandler.handleValidationError(validationResult.errors, requestId, {
                        operation: 'update_therapist',
                        ...doctorContext
                    });
                    return jsonResponse(errorResponse.statusCode, errorResponse.body);
                }
                logger.info('Updating therapist', {
                    ...doctorContext,
                    fieldsToUpdate: Object.keys(body)
                });
                try {
                    const therapistId = parseInt(doctorId);
                    if (isNaN(therapistId)) {
                        logger.warn('Invalid therapist ID format', doctorContext);
                        monitor.end(false);
                        const errorResponse = errorHandler.handleValidationError(['Invalid therapist ID format'], requestId, {
                            operation: 'update_therapist',
                            ...doctorContext
                        });
                        return jsonResponse(errorResponse.statusCode, errorResponse.body);
                    }
                    // Check if therapist exists
                    const existingTherapist = await therapistService.getTherapist(therapistId);
                    if (!existingTherapist) {
                        logger.warn('Attempted to update non-existent therapist', doctorContext);
                        monitor.end(false);
                        const errorResponse = errorHandler.handleNotFoundError('Therapist', doctorId, requestId, {
                            operation: 'update_therapist',
                            ...doctorContext
                        });
                        return jsonResponse(errorResponse.statusCode, errorResponse.body);
                    }
                    // Check for duplicate if name or location is being updated
                    if (updateData.name || updateData.location) {
                        const nameParts = (updateData.name || `${existingTherapist.firstName} ${existingTherapist.lastName}`).split(' ');
                        const firstName = nameParts[0] || existingTherapist.firstName;
                        const lastName = nameParts.slice(1).join(' ') || existingTherapist.lastName;
                        const location = updateData.location || existingTherapist.therapistProfile?.location;
                        const isDuplicate = await therapistService.checkDuplicateTherapist(firstName, lastName, location, therapistId);
                        if (isDuplicate) {
                            logger.warn('Therapist update attempt would create duplicate name/location', {
                                ...doctorContext,
                                firstName,
                                lastName,
                                location
                            });
                            monitor.end(false);
                            const errorResponse = errorHandler.handleDuplicateError('Therapist', 'name/location combination', requestId, {
                                operation: 'update_therapist',
                                ...doctorContext
                            });
                            return jsonResponse(errorResponse.statusCode, errorResponse.body);
                        }
                    }
                    // Prepare update data
                    const updateTherapistData = {};
                    // Accept combined 'name' field OR separate firstName/lastName
                    if (updateData.firstName !== undefined) {
                        updateTherapistData.firstName = updateData.firstName;
                    }
                    if (updateData.lastName !== undefined) {
                        updateTherapistData.lastName = updateData.lastName;
                    }
                    if (updateData.first_name !== undefined && !updateData.firstName) {
                        updateTherapistData.firstName = updateData.first_name;
                    }
                    if (updateData.last_name !== undefined && !updateData.lastName) {
                        updateTherapistData.lastName = updateData.last_name;
                    }
                    if (updateData.name && !updateData.firstName && !updateData.first_name) {
                        const nameParts = updateData.name.split(' ');
                        updateTherapistData.firstName = nameParts[0] || '';
                        updateTherapistData.lastName = nameParts.slice(1).join(' ') || '';
                    }
                    if (updateData.isActive !== undefined) {
                        updateTherapistData.isActive = updateData.isActive;
                    }
                    // Map bio correctly — bio field takes priority over legacy title
                    if (updateData.bio !== undefined) {
                        updateTherapistData.bio = updateData.bio;
                    } else if (updateData.title !== undefined) {
                        updateTherapistData.bio = updateData.title;
                    }
                    if (updateData.gender !== undefined) {
                        updateTherapistData.gender = updateData.gender;
                    }
                    if (updateData.phone !== undefined) {
                        updateTherapistData.phone = updateData.phone;
                    }
                    if (updateData.phoneNumber !== undefined && !updateData.phone) {
                        updateTherapistData.phone = updateData.phoneNumber;
                    }
                    if (updateData.languagesSpoken !== undefined) {
                        updateTherapistData.languagesSpoken = updateData.languagesSpoken;
                    } else if (updateData.language !== undefined) {
                        updateTherapistData.languagesSpoken = updateData.language;
                    }
                    if (updateData.rating !== undefined) {
                        updateTherapistData.rating = updateData.rating;
                    }
                    if (updateData.yearsExperience !== undefined) {
                        updateTherapistData.yearsOfExperience = updateData.yearsExperience;
                    } else if (updateData.yearsOfExperience !== undefined) {
                        updateTherapistData.yearsOfExperience = updateData.yearsOfExperience;
                    }
                    if (updateData.profilePhoto !== undefined) {
                        updateTherapistData.profilePhoto = updateData.profilePhoto;
                    } else if (updateData.imagePath !== undefined) {
                        updateTherapistData.profilePhoto = updateData.imagePath;
                    } else if (updateData.profileImageUrl !== undefined) {
                        updateTherapistData.profilePhoto = updateData.profileImageUrl;
                    }
                    if (updateData.location !== undefined) {
                        updateTherapistData.location = updateData.location;
                    }
                    if (updateData.licenseNumber !== undefined) {
                        updateTherapistData.licenseNumber = updateData.licenseNumber;
                    }
                    if (updateData.clinicalSpecialties !== undefined) {
                        updateTherapistData.clinicalSpecialties = updateData.clinicalSpecialties;
                    } else if (updateData.clinical_specialties !== undefined) {
                        updateTherapistData.clinicalSpecialties = updateData.clinical_specialties;
                    }
                    if (updateData.therapeuticModalities !== undefined) {
                        updateTherapistData.therapeuticModalities = updateData.therapeuticModalities;
                    }
                    if (updateData.sessionFees !== undefined) {
                        updateTherapistData.sessionFees = typeof updateData.sessionFees === 'string' ? parseFloat(updateData.sessionFees) : updateData.sessionFees;
                    } else if (updateData.session_fees !== undefined) {
                        updateTherapistData.sessionFees = typeof updateData.session_fees === 'string' ? parseFloat(updateData.session_fees) : updateData.session_fees;
                    }
                    if (updateData.introFee !== undefined) {
                        updateTherapistData.introFee = typeof updateData.introFee === 'string' ? parseFloat(updateData.introFee) : updateData.introFee;
                    }
                    if (updateData.regularFee !== undefined) {
                        updateTherapistData.regularFee = typeof updateData.regularFee === 'string' ? parseFloat(updateData.regularFee) : updateData.regularFee;
                    }
                    if (Object.keys(updateTherapistData).length === 0) {
                        logger.logValidationError(['no fields to update'], doctorContext);
                        monitor.end(false);
                        const errorResponse = errorHandler.handleValidationError(['No fields to update'], requestId, {
                            operation: 'update_therapist',
                            ...doctorContext
                        });
                        return jsonResponse(errorResponse.statusCode, errorResponse.body);
                    }
                    const dbStart = Date.now();
                    const updatedTherapist = await therapistService.updateTherapist(therapistId, updateTherapistData);
                    const dbTime = Date.now() - dbStart;
                    logger.logDatabaseOperation('update', 'therapist', true, dbTime, doctorContext);
                    // Convert to snake_case for API response
                    const therapistResponse = toSnakeCase(updatedTherapist);
                    logger.logBusinessLogic('therapist_update', true, {
                        fieldsUpdated: Object.keys(body)
                    }, doctorContext);
                    logger.info('Therapist updated successfully', {
                        ...doctorContext,
                        fieldsUpdated: Object.keys(body),
                        hasProfilePhoto: !!updatedTherapist.therapistProfile?.profilePhoto
                    });
                    monitor.end(true);
                    const successResponse = errorHandler.formatSuccessResponse(therapistResponse, requestId, "Therapist updated successfully");
                    return jsonResponse(successResponse.statusCode, successResponse.body);
                }
                catch (error) {
                    logger.error('Error updating therapist', {
                        ...doctorContext,
                        error: error instanceof Error ? error.message : String(error)
                    });
                    monitor.end(false);
                    const errorResponse = errorHandler.handleInternalError(requestId, error instanceof Error ? error : new Error(String(error)), {
                        operation: 'update_therapist',
                        ...doctorContext
                    });
                    return jsonResponse(errorResponse.statusCode, errorResponse.body);
                }
            }
            // Delete therapist
            if (method === "DELETE") {
                const monitor = new logger_1.PerformanceMonitor(logger, 'delete_therapist', doctorContext);
                logger.info('Deleting therapist', doctorContext);
                try {
                    const therapistId = parseInt(doctorId);
                    if (isNaN(therapistId)) {
                        logger.warn('Invalid therapist ID format', doctorContext);
                        monitor.end(false);
                        const errorResponse = errorHandler.handleValidationError(['Invalid therapist ID format'], requestId, {
                            operation: 'delete_therapist',
                            ...doctorContext
                        });
                        return jsonResponse(errorResponse.statusCode, errorResponse.body);
                    }
                    // Check if therapist exists
                    const existingTherapist = await therapistService.getTherapist(therapistId);
                    if (!existingTherapist) {
                        logger.warn('Attempted to delete non-existent therapist', doctorContext);
                        monitor.end(false);
                        const errorResponse = errorHandler.handleNotFoundError('Therapist', doctorId, requestId, {
                            operation: 'delete_therapist',
                            ...doctorContext
                        });
                        return jsonResponse(errorResponse.statusCode, errorResponse.body);
                    }
                    const dbStart = Date.now();
                    await therapistService.deleteTherapist(therapistId);
                    const dbTime = Date.now() - dbStart;
                    logger.logDatabaseOperation('delete', 'therapist', true, dbTime, doctorContext);
                    logger.logBusinessLogic('doctor_basic_info_deletion', true, {}, doctorContext);
                    monitor.end(true);
                    const successResponse = errorHandler.formatSuccessResponse({ userId: therapistId }, requestId, "Therapist basic info deleted successfully");
                    return jsonResponse(successResponse.statusCode, successResponse.body);
                }
                catch (error) {
                    logger.error('Error deleting therapist', {
                        ...doctorContext,
                        error: error instanceof Error ? error.message : String(error)
                    });
                    monitor.end(false);
                    const errorResponse = errorHandler.handleInternalError(requestId, error instanceof Error ? error : new Error(String(error)), {
                        operation: 'delete_therapist',
                        ...doctorContext
                    });
                    return jsonResponse(errorResponse.statusCode, errorResponse.body);
                }
            }
        }
        // Handle therapist profile routes
        const profileMatch = path.match(/^\/therapists\/([^\/]+)\/profile$/);
        if (profileMatch) {
            const therapistId = decodeURIComponent(profileMatch[1]);
            const profileContext = { ...logContext, therapistId };
            // Get therapist profile
            if (method === "GET") {
                const monitor = new logger_1.PerformanceMonitor(logger, 'get_therapist_profile', profileContext);
                logger.info('Fetching therapist profile', profileContext);
                try {
                    const therapistIdNum = parseInt(therapistId);
                    if (isNaN(therapistIdNum)) {
                        logger.warn('Invalid therapist ID format', profileContext);
                        monitor.end(false);
                        const errorResponse = errorHandler.handleValidationError(['Invalid therapist ID format'], requestId, {
                            operation: 'get_therapist_profile',
                            ...profileContext
                        });
                        return jsonResponse(errorResponse.statusCode, errorResponse.body);
                    }
                    const therapistProfile = await therapistProfileService.getProfileByUserId(therapistIdNum);
                    if (!therapistProfile) {
                        logger.warn('Therapist profile not found', profileContext);
                        monitor.end(false);
                        const errorResponse = errorHandler.handleNotFoundError('Therapist Profile', therapistId, requestId, {
                            operation: 'get_therapist_profile',
                            ...profileContext
                        });
                        return jsonResponse(errorResponse.statusCode, errorResponse.body);
                    }
                    const therapistProfileData = toSnakeCase({
                        ...therapistProfile,
                        reviews: [],
                    });
                    monitor.end(true);
                    const successResponse = errorHandler.formatSuccessResponse(therapistProfileData, requestId);
                    return jsonResponse(200, successResponse.body);
                }
                catch (error) {
                    logger.error('Error fetching therapist profile', {
                        ...profileContext,
                        error: error instanceof Error ? error.message : String(error)
                    });
                    monitor.end(false);
                    const errorResponse = errorHandler.handleInternalError(requestId, error instanceof Error ? error : new Error(String(error)), {
                        operation: 'get_therapist_profile',
                        ...profileContext
                    });
                    return jsonResponse(errorResponse.statusCode, errorResponse.body);
                }
            }
            // Create therapist profile
            if (method === "POST") {
                const monitor = new logger_1.PerformanceMonitor(logger, 'create_therapist_profile', profileContext);
                const body = parsedEvent.body ? JSON.parse(parsedEvent.body) : {};
                logger.info('Processing therapist profile creation request', profileContext);
                try {
                    const therapistIdNum = parseInt(therapistId);
                    if (isNaN(therapistIdNum)) {
                        logger.warn('Invalid therapist ID format', profileContext);
                        monitor.end(false);
                        const errorResponse = errorHandler.handleValidationError(['Invalid therapist ID format'], requestId, {
                            operation: 'create_therapist_profile',
                            ...profileContext
                        });
                        return jsonResponse(errorResponse.statusCode, errorResponse.body);
                    }
                    // Check if profile already exists
                    const existingProfile = await therapistProfileService.getProfileByUserId(therapistIdNum);
                    if (existingProfile) {
                        logger.warn('Therapist profile creation attempt for existing profile', profileContext);
                        monitor.end(false);
                        const errorResponse = errorHandler.handleDuplicateError('Therapist Profile', 'therapistId', requestId, {
                            operation: 'create_therapist_profile',
                            ...profileContext
                        });
                        return jsonResponse(errorResponse.statusCode, errorResponse.body);
                    }
                    // Create therapist profile
                    const therapistProfileData = {
                        clinicalSpecialties: body.specialties || [],
                        therapeuticModalities: [],
                        languagesSpoken: [],
                        sessionLengthsOffered: [],
                        acceptedInsurances: [],
                        bio: body.bio,
                        yearsOfExperience: undefined,
                        acceptingNewClients: true,
                        timezone: 'UTC',
                    };
                    const therapistProfile = await therapistProfileService.createProfile({
                        userId: therapistIdNum,
                        ...therapistProfileData
                    });
                    const therapistProfileResponse = toSnakeCase({
                        ...therapistProfile,
                        reviews: [],
                    });
                    logger.logBusinessLogic('therapist_profile_creation', true, {
                        specialties: body.specialties,
                        bioLength: body.bio?.length || 0,
                    }, profileContext);
                    monitor.end(true, { therapistId: therapistIdNum });
                    const successResponse = errorHandler.createSuccessResponse(therapistProfileResponse, requestId, "Therapist profile created successfully");
                    return jsonResponse(201, JSON.stringify(successResponse));
                }
                catch (error) {
                    logger.error('Error creating therapist profile', {
                        ...profileContext,
                        error: error instanceof Error ? error.message : String(error)
                    });
                    monitor.end(false);
                    const errorResponse = errorHandler.handleInternalError(requestId, error instanceof Error ? error : new Error(String(error)), {
                        operation: 'create_therapist_profile',
                        ...profileContext
                    });
                    return jsonResponse(errorResponse.statusCode, errorResponse.body);
                }
            }
            // Update therapist profile
            if (method === "PUT") {
                const monitor = new logger_1.PerformanceMonitor(logger, 'update_therapist_profile', profileContext);
                const body = parsedEvent.body ? JSON.parse(parsedEvent.body) : {};
                logger.info('Updating therapist profile', {
                    ...profileContext,
                    fieldsToUpdate: Object.keys(body)
                });
                try {
                    const therapistIdNum = parseInt(therapistId);
                    if (isNaN(therapistIdNum)) {
                        logger.warn('Invalid therapist ID format', profileContext);
                        monitor.end(false);
                        const errorResponse = errorHandler.handleValidationError(['Invalid therapist ID format'], requestId, {
                            operation: 'update_therapist_profile',
                            ...profileContext
                        });
                        return jsonResponse(errorResponse.statusCode, errorResponse.body);
                    }
                    // Check if profile exists
                    const existingProfile = await therapistProfileService.getProfileByUserId(therapistIdNum);
                    if (!existingProfile) {
                        logger.warn('Attempted to update non-existent therapist profile', profileContext);
                        monitor.end(false);
                        const errorResponse = errorHandler.handleNotFoundError('Therapist Profile', therapistId, requestId, {
                            operation: 'update_therapist_profile',
                            ...profileContext
                        });
                        return jsonResponse(errorResponse.statusCode, errorResponse.body);
                    }
                    // Build update data for TherapistProfile — map all Flutter-sent fields
                    const therapistUpdateData = {};
                    if (body.specialties) therapistUpdateData.clinicalSpecialties = body.specialties;
                    if (body.clinicalSpecialties) therapistUpdateData.clinicalSpecialties = body.clinicalSpecialties;
                    if (body.clinical_specialties) therapistUpdateData.clinicalSpecialties = body.clinical_specialties;
                    if (body.therapeuticModalities) therapistUpdateData.therapeuticModalities = body.therapeuticModalities;
                    if (body.bio) therapistUpdateData.bio = body.bio;
                    if (body.location) therapistUpdateData.location = body.location;
                    if (body.licenseNumber) therapistUpdateData.licenseNumber = body.licenseNumber;
                    if (body.languagesSpoken) therapistUpdateData.languagesSpoken = body.languagesSpoken;
                    if (body.yearsOfExperience !== undefined) therapistUpdateData.yearsOfExperience = body.yearsOfExperience;
                    if (body.yearsExperience !== undefined) therapistUpdateData.yearsOfExperience = body.yearsExperience;
                    if (body.sessionFees !== undefined) therapistUpdateData.sessionFees = typeof body.sessionFees === 'string' ? parseFloat(body.sessionFees) : body.sessionFees;
                    if (body.session_fees !== undefined) therapistUpdateData.sessionFees = typeof body.session_fees === 'string' ? parseFloat(body.session_fees) : body.session_fees;
                    if (body.introFee !== undefined) therapistUpdateData.introFee = typeof body.introFee === 'string' ? parseFloat(body.introFee) : body.introFee;
                    if (body.regularFee !== undefined) therapistUpdateData.regularFee = typeof body.regularFee === 'string' ? parseFloat(body.regularFee) : body.regularFee;
                    if (body.profilePhoto || body.profileImageUrl) therapistUpdateData.profilePhoto = body.profilePhoto || body.profileImageUrl;
                    // Also update User-level fields (firstName, lastName, phone, gender) via TherapistService
                    const userUpdateData = {};
                    if (body.firstName) userUpdateData.firstName = body.firstName;
                    if (body.first_name && !body.firstName) userUpdateData.firstName = body.first_name;
                    if (body.lastName) userUpdateData.lastName = body.lastName;
                    if (body.last_name && !body.lastName) userUpdateData.lastName = body.last_name;
                    if (body.phone) userUpdateData.phone = body.phone;
                    if (body.phoneNumber && !body.phone) userUpdateData.phone = body.phoneNumber;
                    if (body.gender) userUpdateData.gender = body.gender;
                    // Merge user fields into update if any exist
                    const mergedUpdate = { ...userUpdateData, ...therapistUpdateData };
                    const updated = await therapistService.updateTherapist(therapistIdNum, mergedUpdate);
                    const updatedResponse = toSnakeCase({
                        ...updated,
                    });
                    logger.logBusinessLogic('therapist_profile_update', true, {
                        fieldsUpdated: Object.keys(body),
                    }, profileContext);
                    monitor.end(true);
                    const successResponse = errorHandler.formatSuccessResponse(updatedResponse, requestId, "Therapist profile updated successfully");
                    return jsonResponse(200, successResponse.body);
                }
                catch (error) {
                    logger.error('Error updating therapist profile', {
                        ...profileContext,
                        error: error instanceof Error ? error.message : String(error)
                    });
                    monitor.end(false);
                    const errorResponse = errorHandler.handleInternalError(requestId, error instanceof Error ? error : new Error(String(error)), {
                        operation: 'update_therapist_profile',
                        ...profileContext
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
//# sourceMappingURL=handler.js.map