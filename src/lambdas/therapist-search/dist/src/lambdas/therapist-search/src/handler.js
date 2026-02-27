"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handler = void 0;
const error_handling_1 = require("../../../shared/error-handling");
const logger_1 = require("../../../shared/logger");
const prisma_service_1 = require("../../../lib/prisma-service");
const therapist_service_1 = require("../../../lib/therapist-service");
const SERVICE_NAME = 'therapist-search';
const logger = (0, logger_1.createLogger)(SERVICE_NAME);
const errorHandler = (0, error_handling_1.createErrorHandler)(SERVICE_NAME);
const prisma = (0, prisma_service_1.getPrisma)();
const therapistService = new therapist_service_1.TherapistService(prisma);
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
    if (typeof obj === 'object' && !(obj instanceof Date)) {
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
        eventKeys: Object.keys(parsedEvent)
    });
    try {
        // Handle CORS preflight requests
        if (method === "OPTIONS") {
            return jsonResponse(200, JSON.stringify({ message: "CORS preflight" }));
        }
        // Search therapists - returns only basic info
        if (path === "/therapists/search" && method === "GET") {
            const monitor = new logger_1.PerformanceMonitor(logger, 'search_therapists', logContext);
            const queryParams = parsedEvent.queryStringParameters || {};
            const name = queryParams.name || '';
            const specialty = queryParams.specialty || '';
            const location = queryParams.location || '';
            const minRating = queryParams.minRating ? parseFloat(queryParams.minRating) : undefined;
            const minYearsExperience = queryParams.minYearsExperience ? parseInt(queryParams.minYearsExperience) : undefined;
            const maxYearsExperience = queryParams.maxYearsExperience ? parseInt(queryParams.maxYearsExperience) : undefined;
            const acceptingNewClients = queryParams.acceptingNewClients ? queryParams.acceptingNewClients === 'true' : undefined;
            const timezone = queryParams.timezone || '';
            const licenseState = queryParams.licenseState || '';
            const npi = queryParams.npi || '';
            const gender = queryParams.gender || '';
            const languages = queryParams.languages ? queryParams.languages.split(',') : [];
            const maxPrice = queryParams.maxPrice ? parseInt(queryParams.maxPrice) : undefined;
            const availableDays = queryParams.availableDays ? queryParams.availableDays.split(',') : [];
            const limit = Math.min(parseInt(queryParams.limit || "20"), 100);
            const offset = parseInt(queryParams.offset || "0");
            logger.info('Searching therapists', {
                ...logContext,
                name,
                specialty,
                location,
                minRating,
                minYearsExperience,
                maxYearsExperience,
                acceptingNewClients,
                timezone,
                licenseState,
                npi,
                gender,
                languages,
                maxPrice,
                availableDays,
                limit,
                offset
            });
            try {
                // Build where clause for name search
                const where = {
                    role: 'therapist',
                    isActive: true
                };
                if (name) {
                    where.OR = [
                        { firstName: { contains: name, mode: 'insensitive' } },
                        { lastName: { contains: name, mode: 'insensitive' } }
                    ];
                }
                const dbStart = Date.now();
                const therapists = await prisma.user.findMany({
                    where,
                    take: limit,
                    skip: offset,
                    include: {
                        therapistProfile: {
                            select: {
                                title: true,
                                clinicalSpecialties: true,
                                languagesSpoken: true,
                                sessionFees: true,
                                weeklySchedule: true,
                                location: true,
                                rating: true,
                                yearsOfExperience: true,
                                acceptingNewClients: true,
                                timezone: true,
                                licenseState: true,
                                npi: true
                            }
                        }
                    },
                    orderBy: { createdAt: 'desc' }
                });
                const dbTime = Date.now() - dbStart;
                logger.logDatabaseOperation('search', 'therapist', true, dbTime, {
                    ...logContext,
                    itemCount: therapists.length
                });
                // Filter by all criteria in memory
                let filtered = therapists.filter(therapist => {
                    const profile = therapist.therapistProfile;
                    if (!profile)
                        return false;
                    if (specialty && !profile.clinicalSpecialties?.some(s => s.toLowerCase().includes(specialty.toLowerCase()))) {
                        return false;
                    }
                    if (location && !profile.location?.toLowerCase().includes(location.toLowerCase())) {
                        return false;
                    }
                    if (minRating !== undefined && (!profile.rating || profile.rating < minRating)) {
                        return false;
                    }
                    if (minYearsExperience !== undefined && (!profile.yearsOfExperience || profile.yearsOfExperience < minYearsExperience)) {
                        return false;
                    }
                    if (maxYearsExperience !== undefined && profile.yearsOfExperience && profile.yearsOfExperience > maxYearsExperience) {
                        return false;
                    }
                    if (acceptingNewClients !== undefined && profile.acceptingNewClients !== acceptingNewClients) {
                        return false;
                    }
                    if (timezone && !profile.timezone?.toLowerCase().includes(timezone.toLowerCase())) {
                        return false;
                    }
                    if (licenseState && !profile.licenseState?.toLowerCase().includes(licenseState.toLowerCase())) {
                        return false;
                    }
                    if (npi && profile.npi !== npi) {
                        return false;
                    }
                    if (gender && therapist.gender?.toLowerCase() !== gender.toLowerCase()) {
                        return false;
                    }
                    if (languages.length > 0) {
                        const therapistLanguages = profile.languagesSpoken?.map(l => l.toLowerCase()) || [];
                        if (!languages.some((lang) => therapistLanguages.includes(lang.toLowerCase()))) {
                            return false;
                        }
                    }
                    if (maxPrice !== undefined && (!profile.sessionFees || profile.sessionFees > maxPrice)) {
                        return false;
                    }
                    if (availableDays.length > 0) {
                        const schedule = profile.weeklySchedule || {};
                        const hasAvailableDay = availableDays.some((day) => {
                            const daySchedule = schedule[day.toLowerCase()];
                            return daySchedule && daySchedule.isAvailable;
                        });
                        if (!hasAvailableDay) {
                            return false;
                        }
                    }
                    return true;
                });
                // Get total count for pagination
                const countStart = Date.now();
                const total = await prisma.user.count({
                    where: {
                        role: 'therapist',
                        isActive: true,
                        ...(name && {
                            OR: [
                                { firstName: { contains: name, mode: 'insensitive' } },
                                { lastName: { contains: name, mode: 'insensitive' } }
                            ]
                        })
                    }
                });
                const countTime = Date.now() - countStart;
                logger.logDatabaseOperation('count', 'therapist', true, countTime, logContext);
                // Return only basic info (without therapistProfile)
                const basicInfoResults = filtered.map(t => ({
                    id: t.id,
                    email: t.email,
                    firstName: t.firstName,
                    lastName: t.lastName,
                    gender: t.gender,
                    profilePhoto: t.profilePhoto,
                    role: t.role,
                    isActive: t.isActive,
                    // Therapist profile info
                    title: t.therapistProfile?.title,
                    location: t.therapistProfile?.location,
                    rating: t.therapistProfile?.rating,
                    yearsOfExperience: t.therapistProfile?.yearsOfExperience,
                    createdAt: t.createdAt,
                    updatedAt: t.updatedAt
                }));
                logger.info('Therapist search completed', {
                    ...logContext,
                    totalResults: total,
                    filteredResults: filtered.length,
                    returnedCount: basicInfoResults.length
                });
                monitor.end(true, { itemCount: basicInfoResults.length });
                // Convert to snake_case for API response
                const responseData = basicInfoResults.map(item => toSnakeCase(item));
                const paginatedResponse = errorHandler.formatPaginatedResponse(responseData, total, requestId, offset, offset + basicInfoResults.length < total ? (offset + basicInfoResults.length).toString() : undefined);
                return jsonResponse(paginatedResponse.statusCode, paginatedResponse.body);
            }
            catch (error) {
                logger.error('Error searching therapists', {
                    ...logContext,
                    error: error instanceof Error ? error.message : String(error)
                });
                monitor.end(false);
                const errorResponse = errorHandler.handleInternalError(requestId, error instanceof Error ? error : new Error(String(error)), {
                    operation: 'search_therapists',
                    ...logContext
                });
                return jsonResponse(errorResponse.statusCode, errorResponse.body);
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
        const errorResponse = errorHandler.handleInternalError(requestId, err, {
            operation: 'handler_error',
            ...logContext
        });
        return jsonResponse(errorResponse.statusCode, errorResponse.body);
    }
};
exports.handler = (0, logger_1.withLogging)(handlerImpl, logger);
//# sourceMappingURL=handler.js.map