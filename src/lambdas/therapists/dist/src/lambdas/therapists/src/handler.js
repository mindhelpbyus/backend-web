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
                    // Prepare update data — map all fields from the request body
                    // Supports both camelCase (Flutter app) and snake_case variants
                    const updateTherapistData = {};
                    // User-level fields
                    if (updateData.name) {
                        const nameParts = updateData.name.split(' ');
                        updateTherapistData.firstName = nameParts[0] || '';
                        updateTherapistData.lastName = nameParts.slice(1).join(' ') || '';
                    }
                    if (updateData.firstName !== undefined) {
                        updateTherapistData.firstName = updateData.firstName;
                    }
                    if (updateData.lastName !== undefined) {
                        updateTherapistData.lastName = updateData.lastName;
                    }
                    if (updateData.isActive !== undefined) {
                        updateTherapistData.isActive = updateData.isActive;
                    }
                    if (updateData.gender !== undefined) {
                        updateTherapistData.gender = updateData.gender;
                    }
                    // Phone — accept phoneNumber, phone, or phone_number
                    const phone = updateData.phoneNumber ?? updateData.phone ?? updateData.phone_number;
                    if (phone !== undefined) {
                        updateTherapistData.phone = phone;
                    }
                    // Profile photo — accept profileImageUrl, profilePhoto, imagePath, or profile_photo
                    const profilePhoto = updateData.profileImageUrl ?? updateData.profilePhoto ?? updateData.imagePath ?? updateData.profile_photo;
                    if (profilePhoto !== undefined) {
                        updateTherapistData.profilePhoto = profilePhoto;
                    }
                    // TherapistProfile-level fields
                    // Title (professional title)
                    if (updateData.title !== undefined) {
                        updateTherapistData.title = updateData.title;
                    }
                    // Bio
                    if (updateData.bio !== undefined) {
                        updateTherapistData.bio = updateData.bio;
                    }
                    // Location
                    if (updateData.location !== undefined) {
                        updateTherapistData.location = updateData.location;
                    }
                    // License number
                    const licenseNumber = updateData.licenseNumber ?? updateData.license_number;
                    if (licenseNumber !== undefined) {
                        updateTherapistData.licenseNumber = licenseNumber;
                    }
                    // Clinical specialties — accept specialization, clinicalSpecialties, clinical_specialties
                    const specialties = updateData.clinical_specialties ?? updateData.clinicalSpecialties ?? updateData.specialties;
                    const specialization = updateData.specialization;
                    if (specialties !== undefined) {
                        updateTherapistData.clinicalSpecialties = Array.isArray(specialties) ? specialties : [specialties];
                    } else if (specialization !== undefined && specialization !== '') {
                        updateTherapistData.clinicalSpecialties = [specialization];
                    }
                    // Languages — accept languages, languagesSpoken, languages_spoken, language
                    const langs = updateData.languages ?? updateData.languagesSpoken ?? updateData.languages_spoken ?? updateData.language;
                    if (langs !== undefined) {
                        if (typeof langs === 'string') {
                            updateTherapistData.languagesSpoken = langs.split(',').map(l => l.trim()).filter(l => l.length > 0);
                        } else if (Array.isArray(langs)) {
                            updateTherapistData.languagesSpoken = langs;
                        }
                    }
                    // Years of experience
                    const yoe = updateData.yearsExperience ?? updateData.yearsOfExperience ?? updateData.years_of_experience;
                    if (yoe !== undefined) {
                        updateTherapistData.yearsOfExperience = parseInt(String(yoe));
                    }
                    // Session fees — accept sessionRate, sessionFees, session_fees, session_rate
                    const sessionFees = updateData.sessionRate ?? updateData.sessionFees ?? updateData.session_fees ?? updateData.session_rate;
                    if (sessionFees !== undefined && sessionFees !== '') {
                        const parsed = parseFloat(String(sessionFees));
                        if (!isNaN(parsed)) {
                            updateTherapistData.sessionFees = parsed;
                        }
                    }
                    // Intro fee
                    const introFee = updateData.introFee ?? updateData.intro_fee;
                    if (introFee !== undefined && introFee !== '') {
                        const parsed = parseFloat(String(introFee));
                        if (!isNaN(parsed)) {
                            updateTherapistData.introFee = parsed;
                        }
                    }
                    // Regular fee
                    const regularFee = updateData.regularFee ?? updateData.regular_fee;
                    if (regularFee !== undefined && regularFee !== '') {
                        const parsed = parseFloat(String(regularFee));
                        if (!isNaN(parsed)) {
                            updateTherapistData.regularFee = parsed;
                        }
                    }
                    // Rating (usually not editable, but keep for admin)
                    if (updateData.rating !== undefined) {
                        updateTherapistData.rating = updateData.rating;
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
                    // Build update data — accept all profile fields
                    const therapistUpdateData = {};
                    // User-level fields that can also be sent via /profile
                    const userUpdateData = {};
                    if (body.specialties || body.clinicalSpecialties || body.clinical_specialties)
                        therapistUpdateData.clinicalSpecialties = body.specialties || body.clinicalSpecialties || body.clinical_specialties;
                    if (body.specialization)
                        therapistUpdateData.clinicalSpecialties = [body.specialization];
                    if (body.bio)
                        therapistUpdateData.bio = body.bio;
                    if (body.title)
                        therapistUpdateData.title = body.title;
                    if (body.location)
                        therapistUpdateData.location = body.location;
                    if (body.licenseNumber || body.license_number)
                        therapistUpdateData.licenseNumber = body.licenseNumber || body.license_number;
                    if (body.yearsExperience !== undefined || body.yearsOfExperience !== undefined || body.years_of_experience !== undefined)
                        therapistUpdateData.yearsOfExperience = parseInt(String(body.yearsExperience ?? body.yearsOfExperience ?? body.years_of_experience));
                    // Languages
                    const langs = body.languages ?? body.languagesSpoken ?? body.languages_spoken;
                    if (langs !== undefined) {
                        if (typeof langs === 'string') {
                            therapistUpdateData.languagesSpoken = langs.split(',').map(l => l.trim()).filter(l => l.length > 0);
                        } else if (Array.isArray(langs)) {
                            therapistUpdateData.languagesSpoken = langs;
                        }
                    }
                    // Fees
                    const sessionFees = body.sessionRate ?? body.sessionFees ?? body.session_fees;
                    if (sessionFees !== undefined && sessionFees !== '') {
                        const parsed = parseFloat(String(sessionFees));
                        if (!isNaN(parsed)) therapistUpdateData.sessionFees = parsed;
                    }
                    const introFee = body.introFee ?? body.intro_fee;
                    if (introFee !== undefined && introFee !== '') {
                        const parsed = parseFloat(String(introFee));
                        if (!isNaN(parsed)) therapistUpdateData.introFee = parsed;
                    }
                    const regularFee = body.regularFee ?? body.regular_fee;
                    if (regularFee !== undefined && regularFee !== '') {
                        const parsed = parseFloat(String(regularFee));
                        if (!isNaN(parsed)) therapistUpdateData.regularFee = parsed;
                    }
                    // Profile photo via /profile endpoint
                    const profilePhoto = body.profileImageUrl ?? body.profilePhoto ?? body.profile_photo;
                    if (profilePhoto !== undefined) {
                        therapistUpdateData.profilePhoto = profilePhoto;
                    }
                    // Phone via /profile 
                    const phone = body.phoneNumber ?? body.phone;
                    if (phone !== undefined) {
                        userUpdateData.phone = phone;
                    }
                    // Gender via /profile
                    if (body.gender !== undefined) {
                        userUpdateData.gender = body.gender;
                    }
                    // First/Last name via /profile
                    if (body.firstName !== undefined) userUpdateData.firstName = body.firstName;
                    if (body.lastName !== undefined) userUpdateData.lastName = body.lastName;
                    if (body.name) {
                        const nameParts = body.name.split(' ');
                        userUpdateData.firstName = nameParts[0] || '';
                        userUpdateData.lastName = nameParts.slice(1).join(' ') || '';
                    }
                    // Update user-level fields if any
                    if (Object.keys(userUpdateData).length > 0) {
                        await prisma.user.update({
                            where: { id: therapistIdNum },
                            data: userUpdateData,
                        });
                    }
                    const updated = await therapistProfileService.updateProfile(therapistIdNum, therapistUpdateData);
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