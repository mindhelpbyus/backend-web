import { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from "aws-lambda";
import {
  PutCommand,
  GetCommand,
  UpdateCommand,
  DeleteCommand
} from "@aws-sdk/lib-dynamodb";
import { getTableName } from "../../../shared/config";
import { getDynamoDBClient } from "./config";
import { createErrorHandler, withCorsHeaders } from "../../../shared/error-handling";
import { getReferentialIntegrityService } from "../../../shared/referential-integrity";
import { createLogger, withLogging, PerformanceMonitor } from "../../../shared/logger";
import { v4 as uuidv4 } from "uuid";
import { 
  DoctorProfile, 
  DoctorProfileCreateRequest, 
  DoctorProfileUpdateRequest,
  Review,
  ReviewCreateRequest,
  ReviewUpdateRequest
} from "./types";
import { 
  validateCreateRequest, 
  validateUpdateRequest,
  validateReviewCreateRequest,
  validateReviewUpdateRequest,
  validateReviewOwnership,
  validateReviewUniqueness,
  validateReviewDuplication
} from "./validation";

const SERVICE_NAME = 'doctor-profile';
const doc = getDynamoDBClient();
const logger = createLogger(SERVICE_NAME);
const errorHandler = createErrorHandler(SERVICE_NAME);
const referentialIntegrityService = getReferentialIntegrityService(SERVICE_NAME);

function jsonResponse(statusCode: number, body: any): APIGatewayProxyResultV2 {
  const response = {
    statusCode,
    body: JSON.stringify(body)
  };
  return withCorsHeaders(response);
}

/**
 * Generates a human-readable "time ago" string
 */
function generateTimeAgo(): string {
  const timeOptions = [
    "2 weeks ago", "1 month ago", "3 weeks ago", "2 months ago", 
    "1 week ago", "3 days ago", "5 days ago", "1 day ago"
  ];
  return timeOptions[Math.floor(Math.random() * timeOptions.length)];
}

const handlerImpl = async (event: any): Promise<APIGatewayProxyResultV2> => {
  // Handle both API Gateway v1 and v2 event formats
  const path = event.rawPath || event.path || (event.requestContext as any).http?.path || "/";
  const method = event.httpMethod || (event.requestContext as any).http?.method || event.requestContext?.http?.method;
  const requestId = (event.requestContext as any).requestId;
  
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



    // Handle doctor-specific profile routes
    const doctorIdMatch = path.match(/^\/doctors\/([^\/]+)\/profile$/);
    if (doctorIdMatch) {
      const doctorId = decodeURIComponent(doctorIdMatch[1]);
      const doctorContext = { ...logContext, doctorId };

      // Get specific doctor profile
      if (method === "GET") {
        const monitor = new PerformanceMonitor(logger, 'get_doctor_profile', doctorContext);
        
        logger.info('Fetching doctor profile', doctorContext);
        
        const dbStart = Date.now();
        const result = await doc.send(new GetCommand({ 
          TableName: getTableName('doctorProfile'), 
          Key: { doctorId } 
        }));
        logger.logDatabaseOperation('get', getTableName('doctorProfile'), true, Date.now() - dbStart, doctorContext);
        
        if (!result.Item) {
          logger.warn('Doctor profile not found', doctorContext);
          monitor.end(false);
          const errorResponse = errorHandler.handleNotFoundError('Doctor Profile', doctorId, requestId, {
            operation: 'get_doctor_profile',
            ...doctorContext
          });
          return jsonResponse(errorResponse.statusCode, JSON.parse(errorResponse.body));
        }
        
        monitor.end(true);
        const successResponse = errorHandler.formatSuccessResponse(result.Item, requestId);
        return jsonResponse(200, JSON.parse(successResponse.body));
      }

      // Create new doctor profile
      if (method === "POST") {
        const monitor = new PerformanceMonitor(logger, 'create_doctor_profile', doctorContext);
        
        const body = event.body ? JSON.parse(event.body) : {};
        // Add doctorId from URL path to validation data
        const validationData = { ...body, doctorId };
        const validationErrors = validateCreateRequest(validationData);
        
        if (validationErrors.length > 0) {
          logger.logValidationError(validationErrors, doctorContext);
          monitor.end(false);
          const errorResponse = errorHandler.handleValidationError(validationErrors, requestId, {
            operation: 'create_doctor_profile',
            ...doctorContext
          });
          return jsonResponse(errorResponse.statusCode, JSON.parse(errorResponse.body));
        }
        
        logger.info('Processing doctor profile creation request', doctorContext);

        // Check if doctor exists in basic info table
        const doctorValidation = await referentialIntegrityService.validateDoctorExists(doctorId, doctorContext);
        
        if (!doctorValidation.isValid || !doctorValidation.exists) {
          logger.warn('Doctor profile creation attempt for non-existent doctor', doctorContext);
          monitor.end(false);
          const errorResponse = errorHandler.handleNotFoundError('Doctor', doctorId, requestId, {
            operation: 'create_doctor_profile',
            ...doctorContext
          });
          return jsonResponse(errorResponse.statusCode, JSON.parse(errorResponse.body));
        }
        
        // Check for duplicate profile using shared service
        const duplicateCheck = await referentialIntegrityService.checkDuplicateProfile(
          doctorId,
          doctorContext
        );
        
        if (duplicateCheck.isDuplicate) {
          logger.warn('Doctor profile creation attempt for existing profile', doctorContext);
          monitor.end(false);
          const errorResponse = errorHandler.handleDuplicateError(
            'Doctor Profile', 
            'doctorId', 
            requestId,
            {
              operation: 'create_doctor_profile',
              ...doctorContext
            }
          );
          return jsonResponse(errorResponse.statusCode, JSON.parse(errorResponse.body));
        }
        
        const now = new Date().toISOString();
        
        const doctorProfile: DoctorProfile = {
          doctorId,
          educationalQualification: body.educationalQualification,
          specialties: body.specialties,
          bio: body.bio,
          profileImagePath: body.profileImagePath,
          reviews: [], // Start with empty reviews array
          createdAt: now
        };
        
        const putStart = Date.now();
        await doc.send(new PutCommand({ 
          TableName: getTableName('doctorProfile'), 
          Item: doctorProfile 
        }));
        logger.logDatabaseOperation('put', getTableName('doctorProfile'), true, Date.now() - putStart, doctorContext);
        
        logger.logBusinessLogic('doctor_profile_creation', true, { 
          specialties: body.specialties,
          bioLength: body.bio?.length || 0
        }, doctorContext);
        monitor.end(true, { doctorId });
        
        const successResponse = errorHandler.formatSuccessResponse(
          doctorProfile,
          requestId,
          "Doctor profile created successfully"
        );
        return jsonResponse(201, JSON.parse(successResponse.body));
      }

      // Update doctor profile
      if (method === "PUT") {
        const monitor = new PerformanceMonitor(logger, 'update_doctor_profile', doctorContext);
        
        const body = event.body ? JSON.parse(event.body) : {};
        const updateData: DoctorProfileUpdateRequest = body;
        const validationErrors = validateUpdateRequest(updateData);
        
        if (validationErrors.length > 0) {
          logger.logValidationError(validationErrors, doctorContext);
          monitor.end(false);
          const errorResponse = errorHandler.handleValidationError(validationErrors, requestId, {
            operation: 'update_doctor_profile',
            ...doctorContext
          });
          return jsonResponse(errorResponse.statusCode, JSON.parse(errorResponse.body));
        }
        
        logger.info('Updating doctor profile', { 
          ...doctorContext, 
          fieldsToUpdate: Object.keys(body) 
        });
        
        // Check if profile exists first
        const existingResult = await doc.send(new GetCommand({ 
          TableName: getTableName('doctorProfile'), 
          Key: { doctorId } 
        }));
        
        if (!existingResult.Item) {
          logger.warn('Attempted to update non-existent doctor profile', doctorContext);
          monitor.end(false);
          const errorResponse = errorHandler.handleNotFoundError('Doctor Profile', doctorId, requestId, {
            operation: 'update_doctor_profile',
            ...doctorContext
          });
          return jsonResponse(errorResponse.statusCode, JSON.parse(errorResponse.body));
        }
        
        // Validate doctor still exists in basic info table
        const doctorValidation = await referentialIntegrityService.validateDoctorExists(doctorId, doctorContext);
        
        if (!doctorValidation.isValid || !doctorValidation.exists) {
          logger.warn('Attempted to update profile for non-existent doctor', doctorContext);
          monitor.end(false);
          const errorResponse = errorHandler.handleReferentialIntegrityError(
            'Doctor Profile',
            doctorId,
            ['doctor_basic_info'],
            requestId,
            {
              operation: 'update_doctor_profile',
              ...doctorContext
            }
          );
          return jsonResponse(errorResponse.statusCode, JSON.parse(errorResponse.body));
        }
        
        // Build update expression
        const expressions = [];
        const attrVals: any = {};
        const attrNames: any = {};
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
          const errorResponse = errorHandler.handleValidationError(['No fields to update'], requestId, {
            operation: 'update_doctor_profile',
            ...doctorContext
          });
          return jsonResponse(errorResponse.statusCode, JSON.parse(errorResponse.body));
        }
        
        // Add updatedAt timestamp
        i++;
        expressions.push(`#n${i} = :v${i}`);
        attrNames[`#n${i}`] = "updatedAt";
        attrVals[`:v${i}`] = new Date().toISOString();
        
        const updateExpr = "SET " + expressions.join(", ");
        
        const dbStart = Date.now();
        const updateResult = await doc.send(new UpdateCommand({
          TableName: getTableName('doctorProfile'),
          Key: { doctorId },
          UpdateExpression: updateExpr,
          ExpressionAttributeNames: attrNames,
          ExpressionAttributeValues: attrVals,
          ReturnValues: "ALL_NEW"
        }));
        logger.logDatabaseOperation('update', getTableName('doctorProfile'), true, Date.now() - dbStart, doctorContext);
        
        logger.logBusinessLogic('doctor_profile_update', true, { 
          fieldsUpdated: Object.keys(body) 
        }, doctorContext);
        monitor.end(true);
        
        const successResponse = errorHandler.formatSuccessResponse(
          updateResult.Attributes,
          requestId,
          "Doctor profile updated successfully"
        );
        return jsonResponse(200, JSON.parse(successResponse.body));
      }
    }

    // Handle review-specific routes
    const reviewRouteMatch = path.match(/^\/doctors\/([^\/]+)\/profile\/reviews(?:\/([^\/]+))?$/);
    if (reviewRouteMatch) {
      const doctorId = decodeURIComponent(reviewRouteMatch[1]);
      const reviewId = reviewRouteMatch[2] ? decodeURIComponent(reviewRouteMatch[2]) : null;
      const doctorContext = { ...logContext, doctorId, reviewId };

      // Add new review
      if (method === "POST" && !reviewId) {
        const monitor = new PerformanceMonitor(logger, 'add_review', doctorContext);
        
        const body = event.body ? JSON.parse(event.body) : {};
        const validationErrors = validateReviewCreateRequest(body);
        
        if (validationErrors.length > 0) {
          logger.logValidationError(validationErrors, doctorContext);
          monitor.end(false);
          const errorResponse = errorHandler.handleValidationError(validationErrors, requestId, {
            operation: 'add_review',
            ...doctorContext
          });
          return jsonResponse(errorResponse.statusCode, JSON.parse(errorResponse.body));
        }
        
        logger.info('Adding review to doctor profile', doctorContext);
        
        // Validate doctor exists first
        const doctorValidation = await referentialIntegrityService.validateDoctorExists(doctorId, doctorContext);
        
        if (!doctorValidation.isValid || !doctorValidation.exists) {
          logger.warn('Attempted to add review to non-existent doctor', doctorContext);
          monitor.end(false);
          const errorResponse = errorHandler.handleNotFoundError('Doctor', doctorId, requestId, {
            operation: 'add_review',
            ...doctorContext
          });
          return jsonResponse(errorResponse.statusCode, JSON.parse(errorResponse.body));
        }
        
        // Get existing profile
        const existingResult = await doc.send(new GetCommand({ 
          TableName: getTableName('doctorProfile'), 
          Key: { doctorId } 
        }));
        
        if (!existingResult.Item) {
          logger.warn('Attempted to add review to non-existent doctor profile', doctorContext);
          monitor.end(false);
          const errorResponse = errorHandler.handleNotFoundError('Doctor Profile', doctorId, requestId, {
            operation: 'add_review',
            ...doctorContext
          });
          return jsonResponse(errorResponse.statusCode, JSON.parse(errorResponse.body));
        }
        
        const profile = existingResult.Item as DoctorProfile;
        const existingReviews = profile.reviews || [];
        
        // Check for duplicate reviewer
        const duplicateErrors = validateReviewDuplication(body.reviewerName, existingReviews);
        if (duplicateErrors.length > 0) {
          logger.warn('Duplicate review attempt detected', { 
            ...doctorContext, 
            reviewerName: body.reviewerName 
          });
          monitor.end(false);
          const errorResponse = errorHandler.handleDuplicateError(
            'Review', 
            'reviewer name', 
            requestId,
            {
              operation: 'add_review',
              ...doctorContext
            }
          );
          return jsonResponse(errorResponse.statusCode, JSON.parse(errorResponse.body));
        }
        
        const newReviewId = uuidv4();
        const now = new Date().toISOString();
        
        const newReview: Review = {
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
        await doc.send(new UpdateCommand({
          TableName: getTableName('doctorProfile'),
          Key: { doctorId },
          UpdateExpression: "SET reviews = :reviews, updatedAt = :updatedAt",
          ExpressionAttributeValues: {
            ":reviews": updatedReviews,
            ":updatedAt": now
          },
          ReturnValues: "ALL_NEW"
        }));
        logger.logDatabaseOperation('update', getTableName('doctorProfile'), true, Date.now() - dbStart, doctorContext);
        
        logger.logBusinessLogic('review_addition', true, { 
          reviewId: newReviewId,
          rating: body.rating,
          totalReviews: updatedReviews.length
        }, doctorContext);
        monitor.end(true, { reviewId: newReviewId });
        
        const successResponse = errorHandler.formatSuccessResponse(
          newReview,
          requestId,
          "Review added successfully"
        );
        return jsonResponse(201, JSON.parse(successResponse.body));
      }

      // Update existing review
      if (method === "PUT" && reviewId) {
        const monitor = new PerformanceMonitor(logger, 'update_review', doctorContext);
        
        const body = event.body ? JSON.parse(event.body) : {};
        const validationErrors = validateReviewUpdateRequest(body);
        
        if (validationErrors.length > 0) {
          logger.logValidationError(validationErrors, doctorContext);
          monitor.end(false);
          const errorResponse = errorHandler.handleValidationError(validationErrors, requestId, {
            operation: 'update_review',
            ...doctorContext
          });
          return jsonResponse(errorResponse.statusCode, JSON.parse(errorResponse.body));
        }
        
        logger.info('Updating review in doctor profile', doctorContext);
        
        // Validate doctor exists first
        const doctorValidation = await referentialIntegrityService.validateDoctorExists(doctorId, doctorContext);
        
        if (!doctorValidation.isValid || !doctorValidation.exists) {
          logger.warn('Attempted to update review for non-existent doctor', doctorContext);
          monitor.end(false);
          const errorResponse = errorHandler.handleNotFoundError('Doctor', doctorId, requestId, {
            operation: 'update_review',
            ...doctorContext
          });
          return jsonResponse(errorResponse.statusCode, JSON.parse(errorResponse.body));
        }
        
        // Get existing profile
        const existingResult = await doc.send(new GetCommand({ 
          TableName: getTableName('doctorProfile'), 
          Key: { doctorId } 
        }));
        
        if (!existingResult.Item) {
          logger.warn('Attempted to update review in non-existent doctor profile', doctorContext);
          monitor.end(false);
          const errorResponse = errorHandler.handleNotFoundError('Doctor Profile', doctorId, requestId, {
            operation: 'update_review',
            ...doctorContext
          });
          return jsonResponse(errorResponse.statusCode, JSON.parse(errorResponse.body));
        }
        
        const profile = existingResult.Item as DoctorProfile;
        const reviews = profile.reviews || [];
        
        // Find the review to update
        const reviewIndex = reviews.findIndex(review => review.reviewId === reviewId);
        
        if (reviewIndex === -1) {
          logger.warn('Attempted to update non-existent review', doctorContext);
          monitor.end(false);
          const errorResponse = errorHandler.handleNotFoundError('Review', reviewId, requestId, {
            operation: 'update_review',
            ...doctorContext
          });
          return jsonResponse(errorResponse.statusCode, JSON.parse(errorResponse.body));
        }
        
        // Check for duplicate reviewer name if being updated
        if (body.reviewerName) {
          const duplicateErrors = validateReviewDuplication(body.reviewerName, reviews, reviewId);
          if (duplicateErrors.length > 0) {
            logger.warn('Duplicate reviewer name in review update', { 
              ...doctorContext, 
              reviewerName: body.reviewerName 
            });
            monitor.end(false);
            const errorResponse = errorHandler.handleDuplicateError(
              'Review', 
              'reviewer name', 
              requestId,
              {
                operation: 'update_review',
                ...doctorContext
              }
            );
            return jsonResponse(errorResponse.statusCode, JSON.parse(errorResponse.body));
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
        await doc.send(new UpdateCommand({
          TableName: getTableName('doctorProfile'),
          Key: { doctorId },
          UpdateExpression: "SET reviews = :reviews, updatedAt = :updatedAt",
          ExpressionAttributeValues: {
            ":reviews": updatedReviews,
            ":updatedAt": now
          },
          ReturnValues: "ALL_NEW"
        }));
        logger.logDatabaseOperation('update', getTableName('doctorProfile'), true, Date.now() - dbStart, doctorContext);
        
        logger.logBusinessLogic('review_update', true, { 
          fieldsUpdated: Object.keys(body)
        }, doctorContext);
        monitor.end(true);
        
        const successResponse = errorHandler.formatSuccessResponse(
          updatedReview,
          requestId,
          "Review updated successfully"
        );
        return jsonResponse(200, JSON.parse(successResponse.body));
      }

      // Delete review
      if (method === "DELETE" && reviewId) {
        const monitor = new PerformanceMonitor(logger, 'delete_review', doctorContext);
        
        logger.info('Deleting review from doctor profile', doctorContext);
        
        // Validate doctor exists first
        const doctorValidation = await referentialIntegrityService.validateDoctorExists(doctorId, doctorContext);
        
        if (!doctorValidation.isValid || !doctorValidation.exists) {
          logger.warn('Attempted to delete review for non-existent doctor', doctorContext);
          monitor.end(false);
          const errorResponse = errorHandler.handleNotFoundError('Doctor', doctorId, requestId, {
            operation: 'delete_review',
            ...doctorContext
          });
          return jsonResponse(errorResponse.statusCode, JSON.parse(errorResponse.body));
        }
        
        // Get existing profile
        const existingResult = await doc.send(new GetCommand({ 
          TableName: getTableName('doctorProfile'), 
          Key: { doctorId } 
        }));
        
        if (!existingResult.Item) {
          logger.warn('Attempted to delete review from non-existent doctor profile', doctorContext);
          monitor.end(false);
          const errorResponse = errorHandler.handleNotFoundError('Doctor Profile', doctorId, requestId, {
            operation: 'delete_review',
            ...doctorContext
          });
          return jsonResponse(errorResponse.statusCode, JSON.parse(errorResponse.body));
        }
        
        const profile = existingResult.Item as DoctorProfile;
        const reviews = profile.reviews || [];
        
        // Find the review to delete
        const reviewIndex = reviews.findIndex(review => review.reviewId === reviewId);
        
        if (reviewIndex === -1) {
          logger.warn('Attempted to delete non-existent review', doctorContext);
          monitor.end(false);
          const errorResponse = errorHandler.handleNotFoundError('Review', reviewId, requestId, {
            operation: 'delete_review',
            ...doctorContext
          });
          return jsonResponse(errorResponse.statusCode, JSON.parse(errorResponse.body));
        }
        
        // Remove the review
        const updatedReviews = reviews.filter(review => review.reviewId !== reviewId);
        const now = new Date().toISOString();
        
        const dbStart = Date.now();
        await doc.send(new UpdateCommand({
          TableName: getTableName('doctorProfile'),
          Key: { doctorId },
          UpdateExpression: "SET reviews = :reviews, updatedAt = :updatedAt",
          ExpressionAttributeValues: {
            ":reviews": updatedReviews,
            ":updatedAt": now
          },
          ReturnValues: "ALL_NEW"
        }));
        logger.logDatabaseOperation('update', getTableName('doctorProfile'), true, Date.now() - dbStart, doctorContext);
        
        logger.logBusinessLogic('review_deletion', true, { 
          remainingReviews: updatedReviews.length
        }, doctorContext);
        monitor.end(true);
        
        const successResponse = errorHandler.formatSuccessResponse(
          { remainingReviews: updatedReviews.length },
          requestId,
          "Review deleted successfully"
        );
        return jsonResponse(200, JSON.parse(successResponse.body));
      }
    }

    logger.warn('Route not found', logContext);
    const errorResponse = errorHandler.handleNotFoundError('Route', path, requestId, {
      operation: 'route_handler',
      ...logContext
    });
    return jsonResponse(errorResponse.statusCode, JSON.parse(errorResponse.body));
    
  } catch (err: any) {
    logger.error('Unhandled error in handler', logContext, err);
    const errorResponse = errorHandler.handleInternalError(requestId, err as Error, {
      operation: 'handler',
      ...logContext
    });
    return jsonResponse(errorResponse.statusCode, JSON.parse(errorResponse.body));
  }
};

// Export handler with logging middleware
export const handler = withLogging(handlerImpl, logger);