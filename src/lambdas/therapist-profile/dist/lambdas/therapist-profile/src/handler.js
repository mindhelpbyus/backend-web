"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handler = void 0;
const error_handling_1 = require("../../../shared/error-handling");
const logger_1 = require("../../../shared/logger");
const validation_1 = require("./validation");
const prisma_service_1 = require("../../../lib/prisma-service");
const therapist_profile_service_1 = require("../../../lib/therapist-profile-service");
const SERVICE_NAME = 'therapist-extended-profile';
const logger = (0, logger_1.createLogger)(SERVICE_NAME);
const errorHandler = (0, error_handling_1.createErrorHandler)(SERVICE_NAME);
const prisma = (0, prisma_service_1.getPrisma)();
const therapistProfileService = new therapist_profile_service_1.TherapistProfileService(prisma);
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
    if (typeof obj !== 'object' || obj instanceof Date) {
        return obj;
    }
    const snakeCaseObj = {};
    for (const key in obj) {
        if (obj.hasOwnProperty(key)) {
            const snakeKey = key.replace(/[A-Z]/g, letter => `_${letter.toLowerCase()}`);
            snakeCaseObj[snakeKey] = toSnakeCase(obj[key]);
        }
    }
    return snakeCaseObj;
}
function jsonResponse(statusCode, body) {
    const response = {
        statusCode,
        body: JSON.stringify(body)
    };
    return (0, error_handling_1.withCorsHeaders)(response);
}
/**
 * Recompute and store average rating for a therapist
 */
async function updateTherapistRating(therapistId) {
    const result = await prisma.review.aggregate({
        where: { therapistId },
        _avg: { rating: true },
        _count: { id: true },
    });
    const avgRating = result._avg.rating ? Math.round(result._avg.rating * 10) / 10 : null;
    await prisma.therapistProfile.update({
        where: { userId: therapistId },
        data: { rating: avgRating },
    });
}
/**
 * Generates a human-readable "time ago" string from a Date
 */
function generateTimeAgo(date) {
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
    if (diffDays === 0)
        return 'today';
    if (diffDays === 1)
        return '1 day ago';
    if (diffDays < 7)
        return `${diffDays} days ago`;
    if (diffDays < 14)
        return '1 week ago';
    if (diffDays < 30)
        return `${Math.floor(diffDays / 7)} weeks ago`;
    if (diffDays < 60)
        return '1 month ago';
    return `${Math.floor(diffDays / 30)} months ago`;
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
        ip: event.requestContext?.http?.sourceIp
    };
    try {
        // Handle CORS preflight requests
        if (method === "OPTIONS") {
            return jsonResponse(200, { message: "CORS preflight" });
        }
        // Reject /complete routes - they should be handled by aggregation function
        if (path.includes('/complete')) {
            return jsonResponse(404, { error: 'Not found' });
        }
        // Handle therapist-specific profile routes
        const therapistIdMatch = path.match(/^\/therapists\/([^\/]+)\/profile$/);
        if (therapistIdMatch) {
            const therapistId = decodeURIComponent(therapistIdMatch[1]);
            const therapistContext = { ...logContext, therapistId };
            // Get specific therapist profile
            if (method === "GET") {
                const monitor = new logger_1.PerformanceMonitor(logger, 'get_therapist_profile', therapistContext);
                logger.info('Fetching therapist profile', therapistContext);
                try {
                    // Get therapist profile from Prisma
                    const therapistProfile = await therapistProfileService.getProfileByUserId(parseInt(therapistId));
                    if (!therapistProfile) {
                        logger.warn('Therapist profile not found', therapistContext);
                        monitor.end(false);
                        const errorResponse = errorHandler.handleNotFoundError('Therapist Profile', therapistId, requestId, {
                            operation: 'get_therapist_profile',
                            ...therapistContext
                        });
                        return jsonResponse(errorResponse.statusCode, JSON.parse(errorResponse.body));
                    }
                    // Fetch reviews from DB
                    const reviews = await prisma.review.findMany({
                        where: { therapistId: parseInt(therapistId) },
                        orderBy: { createdAt: 'desc' },
                        take: 10,
                    });
                    // Also fetch user details (name, profile photo) since therapistProfile
                    // only has professional data — not first/last name or photo.
                    const user = await prisma.user.findUnique({
                        where: { id: parseInt(therapistId) },
                        select: {
                            firstName: true,
                            lastName: true,
                            profilePhoto: true,
                            email: true,
                        },
                    });
                    const formattedReviews = reviews.map((r) => ({
                        reviewId: r.id.toString(),
                        reviewerName: r.isAnonymous ? 'Anonymous' : r.reviewerName,
                        reviewerImagePath: 'public/images/default_avatar.png',
                        rating: r.rating,
                        comment: r.comment || '',
                        timeAgo: generateTimeAgo(r.createdAt),
                        createdAt: r.createdAt.toISOString(),
                    }));
                    // Return Prisma entity directly with snake_case conversion
                    // Derive title from clinical specialties if not explicitly set
                    const specialties = therapistProfile.clinicalSpecialties ?? [];
                    const effectiveTitle = therapistProfile.title
                        || (specialties.length > 0
                            ? specialties.map((s) => s.split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')).join(', ')
                            : 'Therapist');
                    // Derive location from timezone when location field is null
                    const timezone = therapistProfile.timezone ?? '';
                    const effectiveLocation = therapistProfile.location
                        || (timezone ? (timezone.split('/').pop() ?? 'Online').replace(/_/g, ' ') : 'Online');
                    const therapistProfileData = {
                        ...therapistProfile,
                        userId: therapistId,
                        // Derived display fields
                        title: effectiveTitle,
                        location: effectiveLocation,
                        // Include user-level fields so the frontend can display the doctor's name and photo
                        first_name: user?.firstName ?? '',
                        last_name: user?.lastName ?? '',
                        profile_photo: user?.profilePhoto ?? '',
                        email: user?.email ?? '',
                        reviews: formattedReviews,
                    };
                    monitor.end(true);
                    const successResponse = errorHandler.formatSuccessResponse(toSnakeCase(therapistProfileData), requestId);
                    return jsonResponse(200, JSON.parse(successResponse.body));
                }
                catch (error) {
                    logger.error('Error fetching therapist profile', { ...therapistContext, error });
                    monitor.end(false);
                    const errorResponse = errorHandler.handleInternalError(requestId, error instanceof Error ? error : new Error(String(error)), {
                        operation: 'get_therapist_profile',
                        ...therapistContext
                    });
                    return jsonResponse(errorResponse.statusCode, JSON.parse(errorResponse.body));
                }
            }
            // Create new therapist profile
            if (method === "POST") {
                const monitor = new logger_1.PerformanceMonitor(logger, 'create_therapist_profile', therapistContext);
                const body = event.body ? JSON.parse(event.body) : {};
                const validationData = { ...body, therapistId };
                const validationErrors = (0, validation_1.validateCreateRequest)(validationData);
                if (validationErrors.length > 0) {
                    logger.logValidationError(validationErrors, therapistContext);
                    monitor.end(false);
                    const errorResponse = errorHandler.handleValidationError(validationErrors, requestId, {
                        operation: 'create_therapist_profile',
                        ...therapistContext
                    });
                    return jsonResponse(errorResponse.statusCode, JSON.parse(errorResponse.body));
                }
                logger.info('Processing therapist profile creation request', therapistContext);
                try {
                    // Check if profile already exists
                    const existingProfile = await therapistProfileService.getProfileByUserId(parseInt(therapistId));
                    if (existingProfile) {
                        logger.warn('Therapist profile creation attempt for existing profile', therapistContext);
                        monitor.end(false);
                        const errorResponse = errorHandler.handleDuplicateError('Therapist Profile', 'therapistId', requestId, {
                            operation: 'create_therapist_profile',
                            ...therapistContext
                        });
                        return jsonResponse(errorResponse.statusCode, JSON.parse(errorResponse.body));
                    }
                    // Create therapist profile in Prisma with native format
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
                        userId: parseInt(therapistId),
                        ...therapistProfileData
                    });
                    const therapistProfileResponse = {
                        ...therapistProfile,
                        userId: therapistId,
                        reviews: [],
                    };
                    logger.logBusinessLogic('therapist_profile_creation', true, {
                        specialties: body.specialties,
                        bioLength: body.bio?.length || 0,
                        source: 'Prisma'
                    }, therapistContext);
                    monitor.end(true, { therapistId });
                    const successResponse = errorHandler.formatSuccessResponse(toSnakeCase(therapistProfileResponse), requestId, "Therapist profile created successfully");
                    return jsonResponse(201, JSON.parse(successResponse.body));
                }
                catch (error) {
                    logger.error('Error creating therapist profile', { ...therapistContext, error });
                    monitor.end(false);
                    const errorResponse = errorHandler.handleInternalError(requestId, error instanceof Error ? error : new Error(String(error)), {
                        operation: 'create_therapist_profile',
                        ...therapistContext
                    });
                    return jsonResponse(errorResponse.statusCode, JSON.parse(errorResponse.body));
                }
            }
            // Update therapist profile
            if (method === "PUT") {
                const monitor = new logger_1.PerformanceMonitor(logger, 'update_therapist_profile', therapistContext);
                const body = event.body ? JSON.parse(event.body) : {};
                const updateData = body;
                const validationErrors = (0, validation_1.validateUpdateRequest)(updateData);
                if (validationErrors.length > 0) {
                    logger.logValidationError(validationErrors, therapistContext);
                    monitor.end(false);
                    const errorResponse = errorHandler.handleValidationError(validationErrors, requestId, {
                        operation: 'update_therapist_profile',
                        ...therapistContext
                    });
                    return jsonResponse(errorResponse.statusCode, JSON.parse(errorResponse.body));
                }
                logger.info('Updating therapist profile', {
                    ...therapistContext,
                    fieldsToUpdate: Object.keys(body)
                });
                try {
                    // Check if profile exists
                    const existingProfile = await therapistProfileService.getProfileByUserId(parseInt(therapistId));
                    if (!existingProfile) {
                        logger.warn('Attempted to update non-existent therapist profile', therapistContext);
                        monitor.end(false);
                        const errorResponse = errorHandler.handleNotFoundError('Therapist Profile', therapistId, requestId, {
                            operation: 'update_therapist_profile',
                            ...therapistContext
                        });
                        return jsonResponse(errorResponse.statusCode, JSON.parse(errorResponse.body));
                    }
                    // Build update data in native Prisma format
                    const therapistUpdateData = {};
                    if (body.specialties)
                        therapistUpdateData.clinicalSpecialties = body.specialties;
                    if (body.bio !== undefined)
                        therapistUpdateData.bio = body.bio;
                    if (body.languages !== undefined) {
                        // Accept comma-separated string or array
                        const langs = Array.isArray(body.languages)
                            ? body.languages
                            : body.languages.split(',').map(l => l.trim()).filter(Boolean);
                        therapistUpdateData.languagesSpoken = langs;
                    }
                    if (body.sessionRate !== undefined)
                        therapistUpdateData.sessionFees = parseFloat(body.sessionRate) || null;
                    if (body.introFee !== undefined)
                        therapistUpdateData.introFee = parseFloat(body.introFee) || null;
                    if (body.regularFee !== undefined)
                        therapistUpdateData.regularFee = parseFloat(body.regularFee) || null;
                    if (body.licenseNumber !== undefined)
                        therapistUpdateData.licenseNumber = body.licenseNumber;
                    if (body.specialization !== undefined)
                        therapistUpdateData.title = body.specialization;
                    if (body.location !== undefined)
                        therapistUpdateData.location = body.location;
                    // Update user-level fields (name, photo) on User table
                    const userUpdateData = {};
                    if (body.firstName !== undefined)
                        userUpdateData.firstName = body.firstName;
                    if (body.lastName !== undefined)
                        userUpdateData.lastName = body.lastName;
                    if (body.profileImageUrl !== undefined)
                        userUpdateData.profilePhoto = body.profileImageUrl;
                    if (body.phoneNumber !== undefined)
                        userUpdateData.phone = body.phoneNumber;
                    if (body.gender !== undefined)
                        userUpdateData.gender = body.gender;
                    if (Object.keys(userUpdateData).length > 0) {
                        await prisma.user.update({
                            where: { id: parseInt(therapistId) },
                            data: userUpdateData,
                        });
                    }
                    const updated = await therapistProfileService.updateProfile(parseInt(therapistId), therapistUpdateData);
                    logger.logBusinessLogic('therapist_profile_update', true, {
                        fieldsUpdated: Object.keys(body),
                        source: 'Prisma'
                    }, therapistContext);
                    monitor.end(true);
                    const successResponse = errorHandler.formatSuccessResponse(toSnakeCase({ ...updated, userId: therapistId }), requestId, "Therapist profile updated successfully");
                    return jsonResponse(200, JSON.parse(successResponse.body));
                }
                catch (error) {
                    logger.error('Error updating therapist profile', { ...therapistContext, error });
                    monitor.end(false);
                    const errorResponse = errorHandler.handleInternalError(requestId, error instanceof Error ? error : new Error(String(error)), {
                        operation: 'update_therapist_profile',
                        ...therapistContext
                    });
                    return jsonResponse(errorResponse.statusCode, JSON.parse(errorResponse.body));
                }
            }
        }
        // Handle review-specific routes
        const reviewRouteMatch = path.match(/^\/therapists\/([^\/]+)\/profile\/reviews(?:\/([^\/]+))?$/);
        if (reviewRouteMatch) {
            const therapistId = decodeURIComponent(reviewRouteMatch[1]);
            const reviewId = reviewRouteMatch[2] ? decodeURIComponent(reviewRouteMatch[2]) : null;
            const therapistContext = { ...logContext, therapistId, reviewId };
            // List reviews for therapist
            if (method === "GET" && !reviewId) {
                const monitor = new logger_1.PerformanceMonitor(logger, 'list_reviews', therapistContext);
                logger.info('Fetching reviews for therapist', therapistContext);
                try {
                    const reviews = await prisma.review.findMany({
                        where: { therapistId: parseInt(therapistId) },
                        orderBy: { createdAt: 'desc' },
                    });
                    const formattedReviews = reviews.map((r) => ({
                        reviewId: r.id.toString(),
                        reviewerName: r.isAnonymous ? 'Anonymous' : r.reviewerName,
                        reviewerImagePath: 'public/images/default_avatar.png',
                        rating: r.rating,
                        comment: r.comment || '',
                        timeAgo: generateTimeAgo(r.createdAt),
                        createdAt: r.createdAt.toISOString(),
                    }));
                    monitor.end(true);
                    const successResponse = errorHandler.formatSuccessResponse({ reviews: formattedReviews, total: formattedReviews.length }, requestId);
                    return jsonResponse(200, JSON.parse(successResponse.body));
                }
                catch (error) {
                    logger.error('Error fetching reviews', { ...therapistContext, error });
                    monitor.end(false);
                    const errorResponse = errorHandler.handleInternalError(requestId, error instanceof Error ? error : new Error(String(error)), { operation: 'list_reviews', ...therapistContext });
                    return jsonResponse(errorResponse.statusCode, JSON.parse(errorResponse.body));
                }
            }
            // Add new review
            if (method === "POST" && !reviewId) {
                const monitor = new logger_1.PerformanceMonitor(logger, 'add_review', therapistContext);
                const body = event.body ? JSON.parse(event.body) : {};
                const validationErrors = (0, validation_1.validateReviewCreateRequest)(body);
                if (validationErrors.length > 0) {
                    logger.logValidationError(validationErrors, therapistContext);
                    monitor.end(false);
                    const errorResponse = errorHandler.handleValidationError(validationErrors, requestId, {
                        operation: 'add_review',
                        ...therapistContext
                    });
                    return jsonResponse(errorResponse.statusCode, JSON.parse(errorResponse.body));
                }
                logger.info('Adding review to therapist profile', therapistContext);
                try {
                    // Check if profile exists
                    const existingProfile = await therapistProfileService.getProfileByUserId(parseInt(therapistId));
                    if (!existingProfile) {
                        logger.warn('Attempted to add review to non-existent therapist profile', therapistContext);
                        monitor.end(false);
                        const errorResponse = errorHandler.handleNotFoundError('Therapist Profile', therapistId, requestId, {
                            operation: 'add_review',
                            ...therapistContext
                        });
                        return jsonResponse(errorResponse.statusCode, JSON.parse(errorResponse.body));
                    }
                    // Persist review to database
                    const newReview = await prisma.review.create({
                        data: {
                            therapistId: parseInt(therapistId),
                            clientId: body.clientId ? parseInt(body.clientId) : null,
                            appointmentId: body.appointmentId ? parseInt(body.appointmentId) : null,
                            reviewerName: body.reviewerName,
                            rating: parseFloat(body.rating),
                            comment: body.comment || null,
                            isAnonymous: body.isAnonymous || false,
                        },
                    });
                    // Update therapist's average rating
                    await updateTherapistRating(parseInt(therapistId));
                    const formattedReview = {
                        reviewId: newReview.id.toString(),
                        reviewerName: newReview.isAnonymous ? 'Anonymous' : newReview.reviewerName,
                        reviewerImagePath: body.reviewerImagePath || 'public/images/default_avatar.png',
                        rating: newReview.rating,
                        comment: newReview.comment || '',
                        timeAgo: generateTimeAgo(newReview.createdAt),
                        createdAt: newReview.createdAt.toISOString(),
                    };
                    logger.logBusinessLogic('review_addition', true, {
                        reviewId: newReview.id,
                        rating: body.rating,
                        source: 'Prisma'
                    }, therapistContext);
                    monitor.end(true, { reviewId: newReview.id });
                    const successResponse = errorHandler.formatSuccessResponse(formattedReview, requestId, "Review added successfully");
                    return jsonResponse(201, JSON.parse(successResponse.body));
                }
                catch (error) {
                    logger.error('Error adding review', { ...therapistContext, error });
                    monitor.end(false);
                    const errorResponse = errorHandler.handleInternalError(requestId, error instanceof Error ? error : new Error(String(error)), {
                        operation: 'add_review',
                        ...therapistContext
                    });
                    return jsonResponse(errorResponse.statusCode, JSON.parse(errorResponse.body));
                }
            }
            // Update existing review
            if (method === "PUT" && reviewId) {
                const monitor = new logger_1.PerformanceMonitor(logger, 'update_review', therapistContext);
                const body = event.body ? JSON.parse(event.body) : {};
                const validationErrors = (0, validation_1.validateReviewUpdateRequest)(body);
                if (validationErrors.length > 0) {
                    logger.logValidationError(validationErrors, therapistContext);
                    monitor.end(false);
                    const errorResponse = errorHandler.handleValidationError(validationErrors, requestId, {
                        operation: 'update_review',
                        ...therapistContext
                    });
                    return jsonResponse(errorResponse.statusCode, JSON.parse(errorResponse.body));
                }
                logger.info('Updating review in therapist profile', therapistContext);
                try {
                    const existingReview = await prisma.review.findUnique({
                        where: { id: parseInt(reviewId) },
                    });
                    if (!existingReview) {
                        monitor.end(false);
                        const errorResponse = errorHandler.handleNotFoundError('Review', reviewId, requestId, {
                            operation: 'update_review', ...therapistContext
                        });
                        return jsonResponse(errorResponse.statusCode, JSON.parse(errorResponse.body));
                    }
                    const updateData = {};
                    if (body.rating !== undefined)
                        updateData.rating = parseFloat(body.rating);
                    if (body.comment !== undefined)
                        updateData.comment = body.comment;
                    if (body.reviewerName !== undefined)
                        updateData.reviewerName = body.reviewerName;
                    const updated = await prisma.review.update({
                        where: { id: parseInt(reviewId) },
                        data: updateData,
                    });
                    // Recompute average rating
                    await updateTherapistRating(parseInt(therapistId));
                    logger.logBusinessLogic('review_update', true, {
                        fieldsUpdated: Object.keys(body),
                        source: 'Prisma'
                    }, therapistContext);
                    monitor.end(true);
                    const successResponse = errorHandler.formatSuccessResponse(toSnakeCase(updated), requestId, "Review updated successfully");
                    return jsonResponse(200, JSON.parse(successResponse.body));
                }
                catch (error) {
                    logger.error('Error updating review', { ...therapistContext, error });
                    monitor.end(false);
                    const errorResponse = errorHandler.handleInternalError(requestId, error instanceof Error ? error : new Error(String(error)), {
                        operation: 'update_review',
                        ...therapistContext
                    });
                    return jsonResponse(errorResponse.statusCode, JSON.parse(errorResponse.body));
                }
            }
            // Delete review
            if (method === "DELETE" && reviewId) {
                const monitor = new logger_1.PerformanceMonitor(logger, 'delete_review', therapistContext);
                logger.info('Deleting review from therapist profile', therapistContext);
                try {
                    const existingReview = await prisma.review.findUnique({
                        where: { id: parseInt(reviewId) },
                    });
                    if (!existingReview) {
                        monitor.end(false);
                        const errorResponse = errorHandler.handleNotFoundError('Review', reviewId, requestId, {
                            operation: 'delete_review', ...therapistContext
                        });
                        return jsonResponse(errorResponse.statusCode, JSON.parse(errorResponse.body));
                    }
                    await prisma.review.delete({
                        where: { id: parseInt(reviewId) },
                    });
                    // Recompute average rating
                    await updateTherapistRating(parseInt(therapistId));
                    logger.logBusinessLogic('review_deletion', true, {
                        reviewId,
                        source: 'Prisma'
                    }, therapistContext);
                    monitor.end(true);
                    return jsonResponse(204, {});
                }
                catch (error) {
                    logger.error('Error deleting review', { ...therapistContext, error });
                    monitor.end(false);
                    const errorResponse = errorHandler.handleInternalError(requestId, error instanceof Error ? error : new Error(String(error)), {
                        operation: 'delete_review',
                        ...therapistContext
                    });
                    return jsonResponse(errorResponse.statusCode, JSON.parse(errorResponse.body));
                }
            }
        }
        // 404 for unmatched routes
        return jsonResponse(404, { error: 'Not found' });
    }
    catch (error) {
        logger.error('Unhandled error in handler', { ...logContext, error });
        const errorResponse = errorHandler.handleInternalError(requestId, error instanceof Error ? error : new Error(String(error)), {
            operation: 'unknown',
            ...logContext
        });
        return jsonResponse(errorResponse.statusCode, JSON.parse(errorResponse.body));
    }
};
exports.handler = withLogging(handlerImpl, logger, SERVICE_NAME);
function withLogging(handler, logger, serviceName) {
    return async (event) => {
        try {
            return await handler(event);
        }
        catch (error) {
            logger.error(`Unhandled error in ${serviceName}`, error);
            throw error;
        }
    };
}
//# sourceMappingURL=handler.js.map