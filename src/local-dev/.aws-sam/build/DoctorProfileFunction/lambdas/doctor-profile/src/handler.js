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
const TABLE = process.env.DOCTOR_PROFILE_TABLE || "DoctorProfileTable";
const doc = (0, config_1.getDynamoDBClient)();
const logger = (0, logger_1.createLogger)(process.env.SERVICE_NAME || 'doctor-profile');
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
/**
 * Generates a human-readable "time ago" string
 */
function generateTimeAgo() {
    const timeOptions = [
        "2 weeks ago", "1 month ago", "3 weeks ago", "2 months ago",
        "1 week ago", "3 days ago", "5 days ago", "1 day ago"
    ];
    return timeOptions[Math.floor(Math.random() * timeOptions.length)];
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
        // Create new doctor profile
        if (path === "/doctors/profile" && method === "POST") {
            const monitor = new logger_1.PerformanceMonitor(logger, 'create_doctor_profile', logContext);
            const body = event.body ? JSON.parse(event.body) : {};
            const validationErrors = (0, validation_1.validateCreateRequest)(body);
            if (validationErrors.length > 0) {
                logger.logValidationError(validationErrors, logContext);
                monitor.end(false);
                return jsonResponse(400, error_handler_1.ErrorHandler.handleValidationError(validationErrors, requestId));
            }
            const doctorId = body.doctorId;
            const doctorContext = { ...logContext, doctorId };
            logger.info('Processing doctor profile creation request', doctorContext);
            // Check if doctor exists in basic info table
            const doctorExists = await referentialIntegrityService.validateDoctorExists(doctorId);
            if (!doctorExists) {
                logger.warn('Doctor profile creation attempt for non-existent doctor', doctorContext);
                monitor.end(false);
                return jsonResponse(404, error_handler_1.ErrorHandler.handleNotFoundError('Doctor', doctorId, requestId));
            }
            // Check for duplicate profile
            const isDuplicate = await referentialIntegrityService.checkDuplicateProfile(doctorId);
            if (isDuplicate) {
                logger.warn('Doctor profile creation attempt for existing profile', doctorContext);
                monitor.end(false);
                return jsonResponse(409, error_handler_1.ErrorHandler.handleDuplicateError('Doctor Profile', 'doctorId', requestId));
            }
            const now = new Date().toISOString();
            const doctorProfile = {
                doctorId,
                educationalQualification: body.educationalQualification,
                specialties: body.specialties,
                bio: body.bio,
                profileImagePath: body.profileImagePath,
                reviews: [], // Start with empty reviews array
                createdAt: now
            };
            const putStart = Date.now();
            await doc.send(new lib_dynamodb_1.PutCommand({ TableName: TABLE, Item: doctorProfile }));
            logger.logDatabaseOperation('put', TABLE, true, Date.now() - putStart, doctorContext);
            logger.logBusinessLogic('doctor_profile_creation', true, {
                specialties: body.specialties,
                bioLength: body.bio.length
            }, doctorContext);
            monitor.end(true, { doctorId });
            return jsonResponse(201, {
                doctorId,
                message: "Doctor profile created successfully",
                data: doctorProfile
            });
        }
        // Handle doctor-specific profile routes
        const doctorIdMatch = path.match(/^\/doctors\/profile\/([^\/]+)$/);
        if (doctorIdMatch) {
            const doctorId = decodeURIComponent(doctorIdMatch[1]);
            const doctorContext = { ...logContext, doctorId };
            // Get specific doctor profile
            if (method === "GET") {
                const monitor = new logger_1.PerformanceMonitor(logger, 'get_doctor_profile', doctorContext);
                logger.info('Fetching doctor profile', doctorContext);
                const dbStart = Date.now();
                const result = await doc.send(new lib_dynamodb_1.GetCommand({
                    TableName: TABLE,
                    Key: { doctorId }
                }));
                logger.logDatabaseOperation('get', TABLE, true, Date.now() - dbStart, doctorContext);
                if (!result.Item) {
                    logger.warn('Doctor profile not found', doctorContext);
                    monitor.end(false);
                    return jsonResponse(404, error_handler_1.ErrorHandler.handleNotFoundError('Doctor Profile', doctorId, requestId));
                }
                monitor.end(true);
                return jsonResponse(200, result.Item);
            }
            // Update doctor profile
            if (method === "PUT") {
                const monitor = new logger_1.PerformanceMonitor(logger, 'update_doctor_profile', doctorContext);
                const body = event.body ? JSON.parse(event.body) : {};
                const updateData = body;
                const validationErrors = (0, validation_1.validateUpdateRequest)(updateData);
                if (validationErrors.length > 0) {
                    logger.logValidationError(validationErrors, doctorContext);
                    monitor.end(false);
                    return jsonResponse(400, error_handler_1.ErrorHandler.handleValidationError(validationErrors, requestId));
                }
                logger.info('Updating doctor profile', {
                    ...doctorContext,
                    fieldsToUpdate: Object.keys(body)
                });
                // Check if profile exists first
                const existingResult = await doc.send(new lib_dynamodb_1.GetCommand({
                    TableName: TABLE,
                    Key: { doctorId }
                }));
                if (!existingResult.Item) {
                    logger.warn('Attempted to update non-existent doctor profile', doctorContext);
                    monitor.end(false);
                    return jsonResponse(404, error_handler_1.ErrorHandler.handleNotFoundError('Doctor Profile', doctorId, requestId));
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
                logger.logBusinessLogic('doctor_profile_update', true, {
                    fieldsUpdated: Object.keys(body)
                }, doctorContext);
                monitor.end(true);
                return jsonResponse(200, {
                    message: "Doctor profile updated successfully"
                });
            }
        }
        // Handle review-specific routes
        const reviewRouteMatch = path.match(/^\/doctors\/profile\/([^\/]+)\/reviews(?:\/([^\/]+))?$/);
        if (reviewRouteMatch) {
            const doctorId = decodeURIComponent(reviewRouteMatch[1]);
            const reviewId = reviewRouteMatch[2] ? decodeURIComponent(reviewRouteMatch[2]) : null;
            const doctorContext = { ...logContext, doctorId, reviewId };
            // Add new review
            if (method === "POST" && !reviewId) {
                const monitor = new logger_1.PerformanceMonitor(logger, 'add_review', doctorContext);
                const body = event.body ? JSON.parse(event.body) : {};
                const validationErrors = (0, validation_1.validateReviewCreateRequest)(body);
                if (validationErrors.length > 0) {
                    logger.logValidationError(validationErrors, doctorContext);
                    monitor.end(false);
                    return jsonResponse(400, error_handler_1.ErrorHandler.handleValidationError(validationErrors, requestId));
                }
                logger.info('Adding review to doctor profile', doctorContext);
                // Get existing profile
                const existingResult = await doc.send(new lib_dynamodb_1.GetCommand({
                    TableName: TABLE,
                    Key: { doctorId }
                }));
                if (!existingResult.Item) {
                    logger.warn('Attempted to add review to non-existent doctor profile', doctorContext);
                    monitor.end(false);
                    return jsonResponse(404, error_handler_1.ErrorHandler.handleNotFoundError('Doctor Profile', doctorId, requestId));
                }
                const profile = existingResult.Item;
                const existingReviews = profile.reviews || [];
                // Check for duplicate reviewer
                const duplicateErrors = (0, validation_1.validateReviewDuplication)(body.reviewerName, existingReviews);
                if (duplicateErrors.length > 0) {
                    logger.warn('Duplicate review attempt detected', {
                        ...doctorContext,
                        reviewerName: body.reviewerName
                    });
                    monitor.end(false);
                    return jsonResponse(409, error_handler_1.ErrorHandler.handleDuplicateError('Review', 'reviewer name', requestId));
                }
                const newReviewId = (0, uuid_1.v4)();
                const now = new Date().toISOString();
                const newReview = {
                    reviewId: newReviewId,
                    reviewerName: body.reviewerName,
                    reviewerImagePath: body.reviewerImagePath,
                    rating: body.rating,
                    comment: body.comment,
                    timeAgo: generateTimeAgo(),
                    createdAt: now
                };
                const updatedReviews = [...existingReviews, newReview];
                const dbStart = Date.now();
                await doc.send(new lib_dynamodb_1.UpdateCommand({
                    TableName: TABLE,
                    Key: { doctorId },
                    UpdateExpression: "SET reviews = :reviews, updatedAt = :updatedAt",
                    ExpressionAttributeValues: {
                        ":reviews": updatedReviews,
                        ":updatedAt": now
                    },
                    ReturnValues: "ALL_NEW"
                }));
                logger.logDatabaseOperation('update', TABLE, true, Date.now() - dbStart, doctorContext);
                logger.logBusinessLogic('review_addition', true, {
                    reviewId: newReviewId,
                    rating: body.rating,
                    totalReviews: updatedReviews.length
                }, doctorContext);
                monitor.end(true, { reviewId: newReviewId });
                return jsonResponse(201, {
                    reviewId: newReviewId,
                    message: "Review added successfully",
                    data: newReview
                });
            }
            // Update existing review
            if (method === "PUT" && reviewId) {
                const monitor = new logger_1.PerformanceMonitor(logger, 'update_review', doctorContext);
                const body = event.body ? JSON.parse(event.body) : {};
                const validationErrors = (0, validation_1.validateReviewUpdateRequest)(body);
                if (validationErrors.length > 0) {
                    logger.logValidationError(validationErrors, doctorContext);
                    monitor.end(false);
                    return jsonResponse(400, error_handler_1.ErrorHandler.handleValidationError(validationErrors, requestId));
                }
                logger.info('Updating review in doctor profile', doctorContext);
                // Get existing profile
                const existingResult = await doc.send(new lib_dynamodb_1.GetCommand({
                    TableName: TABLE,
                    Key: { doctorId }
                }));
                if (!existingResult.Item) {
                    logger.warn('Attempted to update review in non-existent doctor profile', doctorContext);
                    monitor.end(false);
                    return jsonResponse(404, error_handler_1.ErrorHandler.handleNotFoundError('Doctor Profile', doctorId, requestId));
                }
                const profile = existingResult.Item;
                const reviews = profile.reviews || [];
                // Find the review to update
                const reviewIndex = reviews.findIndex(review => review.reviewId === reviewId);
                if (reviewIndex === -1) {
                    logger.warn('Attempted to update non-existent review', doctorContext);
                    monitor.end(false);
                    return jsonResponse(404, error_handler_1.ErrorHandler.handleReviewNotFoundError(reviewId, requestId));
                }
                // Check for duplicate reviewer name if being updated
                if (body.reviewerName) {
                    const duplicateErrors = (0, validation_1.validateReviewDuplication)(body.reviewerName, reviews, reviewId);
                    if (duplicateErrors.length > 0) {
                        logger.warn('Duplicate reviewer name in review update', {
                            ...doctorContext,
                            reviewerName: body.reviewerName
                        });
                        monitor.end(false);
                        return jsonResponse(409, error_handler_1.ErrorHandler.handleDuplicateError('Review', 'reviewer name', requestId));
                    }
                }
                // Update the review
                const updatedReview = {
                    ...reviews[reviewIndex],
                    ...body,
                    reviewId, // Ensure reviewId cannot be changed
                    createdAt: reviews[reviewIndex].createdAt // Preserve original creation time
                };
                const updatedReviews = [...reviews];
                updatedReviews[reviewIndex] = updatedReview;
                const now = new Date().toISOString();
                const dbStart = Date.now();
                await doc.send(new lib_dynamodb_1.UpdateCommand({
                    TableName: TABLE,
                    Key: { doctorId },
                    UpdateExpression: "SET reviews = :reviews, updatedAt = :updatedAt",
                    ExpressionAttributeValues: {
                        ":reviews": updatedReviews,
                        ":updatedAt": now
                    },
                    ReturnValues: "ALL_NEW"
                }));
                logger.logDatabaseOperation('update', TABLE, true, Date.now() - dbStart, doctorContext);
                logger.logBusinessLogic('review_update', true, {
                    fieldsUpdated: Object.keys(body)
                }, doctorContext);
                monitor.end(true);
                return jsonResponse(200, {
                    message: "Review updated successfully",
                    data: updatedReview
                });
            }
            // Delete review
            if (method === "DELETE" && reviewId) {
                const monitor = new logger_1.PerformanceMonitor(logger, 'delete_review', doctorContext);
                logger.info('Deleting review from doctor profile', doctorContext);
                // Get existing profile
                const existingResult = await doc.send(new lib_dynamodb_1.GetCommand({
                    TableName: TABLE,
                    Key: { doctorId }
                }));
                if (!existingResult.Item) {
                    logger.warn('Attempted to delete review from non-existent doctor profile', doctorContext);
                    monitor.end(false);
                    return jsonResponse(404, error_handler_1.ErrorHandler.handleNotFoundError('Doctor Profile', doctorId, requestId));
                }
                const profile = existingResult.Item;
                const reviews = profile.reviews || [];
                // Find the review to delete
                const reviewIndex = reviews.findIndex(review => review.reviewId === reviewId);
                if (reviewIndex === -1) {
                    logger.warn('Attempted to delete non-existent review', doctorContext);
                    monitor.end(false);
                    return jsonResponse(404, error_handler_1.ErrorHandler.handleReviewNotFoundError(reviewId, requestId));
                }
                // Remove the review
                const updatedReviews = reviews.filter(review => review.reviewId !== reviewId);
                const now = new Date().toISOString();
                const dbStart = Date.now();
                await doc.send(new lib_dynamodb_1.UpdateCommand({
                    TableName: TABLE,
                    Key: { doctorId },
                    UpdateExpression: "SET reviews = :reviews, updatedAt = :updatedAt",
                    ExpressionAttributeValues: {
                        ":reviews": updatedReviews,
                        ":updatedAt": now
                    },
                    ReturnValues: "ALL_NEW"
                }));
                logger.logDatabaseOperation('update', TABLE, true, Date.now() - dbStart, doctorContext);
                logger.logBusinessLogic('review_deletion', true, {
                    remainingReviews: updatedReviews.length
                }, doctorContext);
                monitor.end(true);
                return jsonResponse(200, {
                    message: "Review deleted successfully"
                });
            }
        }
        logger.warn('Route not found', logContext);
        return jsonResponse(404, { message: "Route not found" });
    }
    catch (err) {
        logger.error('Unhandled error in handler', logContext, err);
        return jsonResponse(500, error_handler_1.ErrorHandler.handleInternalError(err, requestId));
    }
};
// Export handler with logging middleware
exports.handler = (0, logger_1.withLogging)(handlerImpl, logger);
//# sourceMappingURL=handler.js.map