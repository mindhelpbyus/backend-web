import { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from "aws-lambda";
import {
  PutCommand,
  GetCommand,
  UpdateCommand,
  DeleteCommand
} from "@aws-sdk/lib-dynamodb";
import { getDynamoDBClient } from "./config";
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
import { ReferentialIntegrityService } from "./referential-integrity";
import { ErrorHandler } from "./error-handler";
import { createLogger, withLogging, PerformanceMonitor } from "../../../shared/logger";

const TABLE = process.env.DOCTOR_PROFILE_TABLE || "DoctorProfileTable";

const doc = getDynamoDBClient();
const logger = createLogger(process.env.SERVICE_NAME || 'doctor-profile');
const referentialIntegrityService = new ReferentialIntegrityService();

// Ensure DynamoDB is using local endpoint in test environment
if (process.env.DYNAMODB_ENDPOINT) {
  logger.info("Using local DynamoDB endpoint", { endpoint: process.env.DYNAMODB_ENDPOINT });
}

function jsonResponse(statusCode: number, body: any): APIGatewayProxyResultV2 {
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
function generateTimeAgo(): string {
  const timeOptions = [
    "2 weeks ago", "1 month ago", "3 weeks ago", "2 months ago", 
    "1 week ago", "3 days ago", "5 days ago", "1 day ago"
  ];
  return timeOptions[Math.floor(Math.random() * timeOptions.length)];
}

const handlerImpl = async (event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> => {
  const path = event.rawPath || (event.requestContext as any).http?.path || "/";
  const method = (event.requestContext as any).http?.method || event.requestContext?.http?.method;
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

    // Create new doctor profile
    if (path === "/doctors/profile" && method === "POST") {
      const monitor = new PerformanceMonitor(logger, 'create_doctor_profile', logContext);
      
      const body = event.body ? JSON.parse(event.body) : {};
      const validationErrors = validateCreateRequest(body);
      
      if (validationErrors.length > 0) {
        logger.logValidationError(validationErrors, logContext);
        monitor.end(false);
        return jsonResponse(400, ErrorHandler.handleValidationError(validationErrors, requestId));
      }
      
      const doctorId = body.doctorId;
      const doctorContext = { ...logContext, doctorId };
      
      logger.info('Processing doctor profile creation request', doctorContext);

      // Check if doctor exists in basic info table
      const doctorExists = await referentialIntegrityService.validateDoctorExists(doctorId);
      
      if (!doctorExists) {
        logger.warn('Doctor profile creation attempt for non-existent doctor', doctorContext);
        monitor.end(false);
        return jsonResponse(404, ErrorHandler.handleNotFoundError('Doctor', doctorId, requestId));
      }
      
      // Check for duplicate profile
      const isDuplicate = await referentialIntegrityService.checkDuplicateProfile(doctorId);
      
      if (isDuplicate) {
        logger.warn('Doctor profile creation attempt for existing profile', doctorContext);
        monitor.end(false);
        return jsonResponse(409, ErrorHandler.handleDuplicateError(
          'Doctor Profile', 
          'doctorId', 
          requestId
        ));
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
      await doc.send(new PutCommand({ TableName: TABLE, Item: doctorProfile }));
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
        const monitor = new PerformanceMonitor(logger, 'get_doctor_profile', doctorContext);
        
        logger.info('Fetching doctor profile', doctorContext);
        
        const dbStart = Date.now();
        const result = await doc.send(new GetCommand({ 
          TableName: TABLE, 
          Key: { doctorId } 
        }));
        logger.logDatabaseOperation('get', TABLE, true, Date.now() - dbStart, doctorContext);
        
        if (!result.Item) {
          logger.warn('Doctor profile not found', doctorContext);
          monitor.end(false);
          return jsonResponse(404, ErrorHandler.handleNotFoundError('Doctor Profile', doctorId, requestId));
        }
        
        monitor.end(true);
        return jsonResponse(200, result.Item);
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
          return jsonResponse(400, ErrorHandler.handleValidationError(validationErrors, requestId));
        }
        
        logger.info('Updating doctor profile', { 
          ...doctorContext, 
          fieldsToUpdate: Object.keys(body) 
        });
        
        // Check if profile exists first
        const existingResult = await doc.send(new GetCommand({ 
          TableName: TABLE, 
          Key: { doctorId } 
        }));
        
        if (!existingResult.Item) {
          logger.warn('Attempted to update non-existent doctor profile', doctorContext);
          monitor.end(false);
          return jsonResponse(404, ErrorHandler.handleNotFoundError('Doctor Profile', doctorId, requestId));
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
          return jsonResponse(400, { message: "No fields to update" });
        }
        
        // Add updatedAt timestamp
        i++;
        expressions.push(`#n${i} = :v${i}`);
        attrNames[`#n${i}`] = "updatedAt";
        attrVals[`:v${i}`] = new Date().toISOString();
        
        const updateExpr = "SET " + expressions.join(", ");
        
        const dbStart = Date.now();
        await doc.send(new UpdateCommand({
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
        const monitor = new PerformanceMonitor(logger, 'add_review', doctorContext);
        
        const body = event.body ? JSON.parse(event.body) : {};
        const validationErrors = validateReviewCreateRequest(body);
        
        if (validationErrors.length > 0) {
          logger.logValidationError(validationErrors, doctorContext);
          monitor.end(false);
          return jsonResponse(400, ErrorHandler.handleValidationError(validationErrors, requestId));
        }
        
        logger.info('Adding review to doctor profile', doctorContext);
        
        // Get existing profile
        const existingResult = await doc.send(new GetCommand({ 
          TableName: TABLE, 
          Key: { doctorId } 
        }));
        
        if (!existingResult.Item) {
          logger.warn('Attempted to add review to non-existent doctor profile', doctorContext);
          monitor.end(false);
          return jsonResponse(404, ErrorHandler.handleNotFoundError('Doctor Profile', doctorId, requestId));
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
          return jsonResponse(409, ErrorHandler.handleDuplicateError(
            'Review', 
            'reviewer name', 
            requestId
          ));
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
        const monitor = new PerformanceMonitor(logger, 'update_review', doctorContext);
        
        const body = event.body ? JSON.parse(event.body) : {};
        const validationErrors = validateReviewUpdateRequest(body);
        
        if (validationErrors.length > 0) {
          logger.logValidationError(validationErrors, doctorContext);
          monitor.end(false);
          return jsonResponse(400, ErrorHandler.handleValidationError(validationErrors, requestId));
        }
        
        logger.info('Updating review in doctor profile', doctorContext);
        
        // Get existing profile
        const existingResult = await doc.send(new GetCommand({ 
          TableName: TABLE, 
          Key: { doctorId } 
        }));
        
        if (!existingResult.Item) {
          logger.warn('Attempted to update review in non-existent doctor profile', doctorContext);
          monitor.end(false);
          return jsonResponse(404, ErrorHandler.handleNotFoundError('Doctor Profile', doctorId, requestId));
        }
        
        const profile = existingResult.Item as DoctorProfile;
        const reviews = profile.reviews || [];
        
        // Find the review to update
        const reviewIndex = reviews.findIndex(review => review.reviewId === reviewId);
        
        if (reviewIndex === -1) {
          logger.warn('Attempted to update non-existent review', doctorContext);
          monitor.end(false);
          return jsonResponse(404, ErrorHandler.handleReviewNotFoundError(reviewId, requestId));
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
            return jsonResponse(409, ErrorHandler.handleDuplicateError(
              'Review', 
              'reviewer name', 
              requestId
            ));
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
        const monitor = new PerformanceMonitor(logger, 'delete_review', doctorContext);
        
        logger.info('Deleting review from doctor profile', doctorContext);
        
        // Get existing profile
        const existingResult = await doc.send(new GetCommand({ 
          TableName: TABLE, 
          Key: { doctorId } 
        }));
        
        if (!existingResult.Item) {
          logger.warn('Attempted to delete review from non-existent doctor profile', doctorContext);
          monitor.end(false);
          return jsonResponse(404, ErrorHandler.handleNotFoundError('Doctor Profile', doctorId, requestId));
        }
        
        const profile = existingResult.Item as DoctorProfile;
        const reviews = profile.reviews || [];
        
        // Find the review to delete
        const reviewIndex = reviews.findIndex(review => review.reviewId === reviewId);
        
        if (reviewIndex === -1) {
          logger.warn('Attempted to delete non-existent review', doctorContext);
          monitor.end(false);
          return jsonResponse(404, ErrorHandler.handleReviewNotFoundError(reviewId, requestId));
        }
        
        // Remove the review
        const updatedReviews = reviews.filter(review => review.reviewId !== reviewId);
        const now = new Date().toISOString();
        
        const dbStart = Date.now();
        await doc.send(new UpdateCommand({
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
    
  } catch (err: any) {
    logger.error('Unhandled error in handler', logContext, err);
    return jsonResponse(500, ErrorHandler.handleInternalError(err, requestId));
  }
};

// Export handler with logging middleware
export const handler = withLogging(handlerImpl, logger);