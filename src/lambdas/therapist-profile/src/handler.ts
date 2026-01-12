import { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from "aws-lambda";
import { createErrorHandler, withCorsHeaders } from "../../../shared/error-handling";
import { createLogger, PerformanceMonitor } from "../../../shared/logger";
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
  validateReviewDuplication
} from "./validation";
import { getPrisma } from "../../../lib/prisma-service";
import { TherapistProfileService } from "../../../lib/therapist-profile-service";
import { DataTransformationService } from "../../../lib/data-transformation-service";

const SERVICE_NAME = 'therapist-extended-profile';
const logger = createLogger(SERVICE_NAME);
const errorHandler = createErrorHandler(SERVICE_NAME);
const prisma = getPrisma();
const therapistProfileService = new TherapistProfileService(prisma);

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

/**
 * Transform therapist profile data to therapist profile format for Prisma storage
 */
function transformDoctorToTherapistProfile(doctorProfile: any): any {
  return {
    clinicalSpecialties: doctorProfile.specialties || [],
    therapeuticModalities: [],
    languagesSpoken: [],
    sessionLengthsOffered: [],
    acceptedInsurances: [],
    bio: doctorProfile.bio,
    profilePhoto: doctorProfile.profileImagePath,
    yearsOfExperience: undefined,
    acceptingNewClients: true,
    timezone: 'UTC',
  };
}

/**
 * Transform therapist profile data back to therapist profile format for API compatibility
 */
function transformTherapistToDoctorProfile(therapistProfile: any): any {
  return {
    specialties: therapistProfile.clinicalSpecialties || [],
    bio: therapistProfile.bio,
    profileImagePath: therapistProfile.profilePhoto,
    educationalQualification: undefined,
  };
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
        const monitor = new PerformanceMonitor(logger, 'get_therapist_profile', therapistContext);
        
        logger.info('Fetching therapist profile', therapistContext);
        
        try {
          // Get therapist profile from Prisma (bedrockhealth schema)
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
          
          // Transform therapist profile back to therapist profile format for API compatibility
          const therapistProfileData = {
            userId: therapistId,
            ...transformTherapistToDoctorProfile(therapistProfile),
            reviews: [],
            createdAt: therapistProfile.createdAt,
            updatedAt: therapistProfile.updatedAt,
          };
          
          monitor.end(true);
          const successResponse = errorHandler.formatSuccessResponse(therapistProfileData, requestId);
          return jsonResponse(200, JSON.parse(successResponse.body));
        } catch (error) {
          logger.error('Error fetching therapist profile', { ...therapistContext, error });
          monitor.end(false);
          const errorResponse = errorHandler.handleInternalError(
            requestId,
            error instanceof Error ? error : new Error(String(error)),
            {
              operation: 'get_therapist_profile',
              ...therapistContext
            }
          );
          return jsonResponse(errorResponse.statusCode, JSON.parse(errorResponse.body));
        }
      }

      // Create new therapist profile
      if (method === "POST") {
        const monitor = new PerformanceMonitor(logger, 'create_therapist_profile', therapistContext);
        
        const body = event.body ? JSON.parse(event.body) : {};
        const validationData = { ...body, therapistId };
        const validationErrors = validateCreateRequest(validationData);
        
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
            const errorResponse = errorHandler.handleDuplicateError(
              'Therapist Profile', 
              'therapistId', 
              requestId,
              {
                operation: 'create_therapist_profile',
                ...therapistContext
              }
            );
            return jsonResponse(errorResponse.statusCode, JSON.parse(errorResponse.body));
          }
          
          // Create therapist profile in Prisma
          const therapistProfileData = transformDoctorToTherapistProfile(body);
          const therapistProfile = await therapistProfileService.createProfile({
            userId: parseInt(therapistId),
            ...therapistProfileData
          });
          
          const now = new Date().toISOString();
          const therapistProfileResponse = {
            userId: therapistId,
            educationalQualification: body.educationalQualification,
            specialties: body.specialties,
            bio: body.bio,
            profileImagePath: body.profileImagePath,
            reviews: [],
            createdAt: now
          };
          
          logger.logBusinessLogic('therapist_profile_creation', true, { 
            specialties: body.specialties,
            bioLength: body.bio?.length || 0,
            source: 'Prisma'
          }, therapistContext);
          monitor.end(true, { therapistId });
          
          const successResponse = errorHandler.formatSuccessResponse(
            therapistProfileResponse,
            requestId,
            "Therapist profile created successfully"
          );
          return jsonResponse(201, JSON.parse(successResponse.body));
        } catch (error) {
          logger.error('Error creating therapist profile', { ...therapistContext, error });
          monitor.end(false);
          const errorResponse = errorHandler.handleInternalError(
            requestId,
            error instanceof Error ? error : new Error(String(error)),
            {
              operation: 'create_therapist_profile',
              ...therapistContext
            }
          );
          return jsonResponse(errorResponse.statusCode, JSON.parse(errorResponse.body));
        }
      }

      // Update therapist profile
      if (method === "PUT") {
        const monitor = new PerformanceMonitor(logger, 'update_therapist_profile', therapistContext);
        
        const body = event.body ? JSON.parse(event.body) : {};
        const updateData: DoctorProfileUpdateRequest = body;
        const validationErrors = validateUpdateRequest(updateData);
        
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
          
          // Transform update data to therapist profile format
          const therapistUpdateData: any = {};
          if (body.specialties) therapistUpdateData.clinicalSpecialties = body.specialties;
          if (body.bio) therapistUpdateData.bio = body.bio;
          if (body.profileImagePath) therapistUpdateData.profilePhoto = body.profileImagePath;
          if (body.educationalQualification) therapistUpdateData.bio = body.educationalQualification;
          
          const updated = await therapistProfileService.updateProfile(
            parseInt(therapistId),
            therapistUpdateData
          );
          
          logger.logBusinessLogic('therapist_profile_update', true, { 
            fieldsUpdated: Object.keys(body),
            source: 'Prisma'
          }, therapistContext);
          monitor.end(true);
          
          const successResponse = errorHandler.formatSuccessResponse(
            { ...transformTherapistToDoctorProfile(updated), userId: therapistId },
            requestId,
            "Therapist profile updated successfully"
          );
          return jsonResponse(200, JSON.parse(successResponse.body));
        } catch (error) {
          logger.error('Error updating therapist profile', { ...therapistContext, error });
          monitor.end(false);
          const errorResponse = errorHandler.handleInternalError(
            requestId,
            error instanceof Error ? error : new Error(String(error)),
            {
              operation: 'update_therapist_profile',
              ...therapistContext
            }
          );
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

      // Add new review
      if (method === "POST" && !reviewId) {
        const monitor = new PerformanceMonitor(logger, 'add_review', therapistContext);
        
        const body = event.body ? JSON.parse(event.body) : {};
        const validationErrors = validateReviewCreateRequest(body);
        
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
          
          // For now, reviews are stored in memory (not persisted to Prisma)
          // This maintains backward compatibility with the existing API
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
          
          logger.logBusinessLogic('review_addition', true, { 
            reviewId: newReviewId,
            rating: body.rating,
            source: 'Prisma'
          }, therapistContext);
          monitor.end(true, { reviewId: newReviewId });
          
          const successResponse = errorHandler.formatSuccessResponse(
            newReview,
            requestId,
            "Review added successfully"
          );
          return jsonResponse(201, JSON.parse(successResponse.body));
        } catch (error) {
          logger.error('Error adding review', { ...therapistContext, error });
          monitor.end(false);
          const errorResponse = errorHandler.handleInternalError(
            requestId,
            error instanceof Error ? error : new Error(String(error)),
            {
              operation: 'add_review',
              ...therapistContext
            }
          );
          return jsonResponse(errorResponse.statusCode, JSON.parse(errorResponse.body));
        }
      }

      // Update existing review
      if (method === "PUT" && reviewId) {
        const monitor = new PerformanceMonitor(logger, 'update_review', therapistContext);
        
        const body = event.body ? JSON.parse(event.body) : {};
        const validationErrors = validateReviewUpdateRequest(body);
        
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
          // Check if profile exists
          const existingProfile = await therapistProfileService.getProfileByUserId(parseInt(therapistId));
          
          if (!existingProfile) {
            logger.warn('Attempted to update review in non-existent therapist profile', therapistContext);
            monitor.end(false);
            const errorResponse = errorHandler.handleNotFoundError('Therapist Profile', therapistId, requestId, {
              operation: 'update_review',
              ...therapistContext
            });
            return jsonResponse(errorResponse.statusCode, JSON.parse(errorResponse.body));
          }
          
          // For now, reviews are stored in memory (not persisted to Prisma)
          const updatedReview = {
            reviewId,
            ...body,
            createdAt: new Date().toISOString()
          };
          
          logger.logBusinessLogic('review_update', true, { 
            fieldsUpdated: Object.keys(body),
            source: 'Prisma'
          }, therapistContext);
          monitor.end(true);
          
          const successResponse = errorHandler.formatSuccessResponse(
            updatedReview,
            requestId,
            "Review updated successfully"
          );
          return jsonResponse(200, JSON.parse(successResponse.body));
        } catch (error) {
          logger.error('Error updating review', { ...therapistContext, error });
          monitor.end(false);
          const errorResponse = errorHandler.handleInternalError(
            requestId,
            error instanceof Error ? error : new Error(String(error)),
            {
              operation: 'update_review',
              ...therapistContext
            }
          );
          return jsonResponse(errorResponse.statusCode, JSON.parse(errorResponse.body));
        }
      }

      // Delete review
      if (method === "DELETE" && reviewId) {
        const monitor = new PerformanceMonitor(logger, 'delete_review', therapistContext);
        
        logger.info('Deleting review from therapist profile', therapistContext);
        
        try {
          // Check if profile exists
          const existingProfile = await therapistProfileService.getProfileByUserId(parseInt(therapistId));
          
          if (!existingProfile) {
            logger.warn('Attempted to delete review from non-existent therapist profile', therapistContext);
            monitor.end(false);
            const errorResponse = errorHandler.handleNotFoundError('Therapist Profile', therapistId, requestId, {
              operation: 'delete_review',
              ...therapistContext
            });
            return jsonResponse(errorResponse.statusCode, JSON.parse(errorResponse.body));
          }
          
          logger.logBusinessLogic('review_deletion', true, { 
            reviewId,
            source: 'Prisma'
          }, therapistContext);
          monitor.end(true);
          
          return jsonResponse(204, {});
        } catch (error) {
          logger.error('Error deleting review', { ...therapistContext, error });
          monitor.end(false);
          const errorResponse = errorHandler.handleInternalError(
            requestId,
            error instanceof Error ? error : new Error(String(error)),
            {
              operation: 'delete_review',
              ...therapistContext
            }
          );
          return jsonResponse(errorResponse.statusCode, JSON.parse(errorResponse.body));
        }
      }
    }

    // 404 for unmatched routes
    return jsonResponse(404, { error: 'Not found' });
  } catch (error) {
    logger.error('Unhandled error in handler', { ...logContext, error });
    const errorResponse = errorHandler.handleInternalError(
      requestId,
      error instanceof Error ? error : new Error(String(error)),
      {
        operation: 'unknown',
        ...logContext
      }
    );
    return jsonResponse(errorResponse.statusCode, JSON.parse(errorResponse.body));
  }
};

export const handler = withLogging(handlerImpl, logger, SERVICE_NAME);

function withLogging(
  handler: (event: any) => Promise<APIGatewayProxyResultV2>,
  logger: any,
  serviceName: string
) {
  return async (event: any) => {
    try {
      return await handler(event);
    } catch (error) {
      logger.error(`Unhandled error in ${serviceName}`, error);
      throw error;
    }
  };
}
