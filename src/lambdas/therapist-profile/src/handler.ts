import { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from "aws-lambda";
import { createErrorHandler, withCorsHeaders } from "../../../shared/error-handling";
import { createLogger, PerformanceMonitor } from "../../../shared/logger";
import { v4 as uuidv4 } from "uuid";
import Razorpay from 'razorpay';
import {
  TherapistProfile,
  TherapistUpdateRequest
} from "../../../shared/types";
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
  validateReviewDuplication,
  validateBankDetailsRequest
} from "./validation";
import { getPrisma } from "../../../lib/prisma-service";
import { TherapistProfileService } from "../../../lib/therapist-profile-service";
import { RazorpayBankDetailsService, ServiceError } from "../../../lib/razorpay-bank-details-service";

const SERVICE_NAME = 'therapist-extended-profile';
const logger = createLogger(SERVICE_NAME);
const errorHandler = createErrorHandler(SERVICE_NAME);
const prisma = getPrisma();
const therapistProfileService = new TherapistProfileService(prisma);

import { getSecretsManagerService } from "../../../lib/secrets-manager-service";

// Razorpay lazy-singleton — same pattern as appointments handler
let razorpayInstance: Razorpay | null = null;

async function getRazorpayInstance(): Promise<Razorpay | null> {
  if (!razorpayInstance) {
    let keyId = process.env.RAZORPAY_KEY_ID;
    let keySecret = process.env.RAZORPAY_KEY_SECRET;

    const isMissingOrTemplate = (val?: string) => !val || val === '' || val.includes('{{resolve:');
    
    if (isMissingOrTemplate(keyId) || isMissingOrTemplate(keySecret)) {
      const secretName = process.env.THIRD_PARTY_SECRET_NAME;
      if (secretName) {
        try {
          const secretsManager = getSecretsManagerService();
          const secretStr = await secretsManager.getSecret(secretName);
          const secretObj = JSON.parse(secretStr);
          keyId = secretObj.razorpayKeyId;
          keySecret = secretObj.razorpayKeySecret;
          if (secretObj.razorpayAccountNumber) {
             process.env.RAZORPAY_ACCOUNT_NUMBER = secretObj.razorpayAccountNumber;
          }
        } catch (error) {
          logger.warn('Failed to dynamically load secrets from Secrets Manager');
        }
      }
    }

    if (!keyId || !keySecret || keyId === '' || keySecret === '') {
      return null;
    }
    razorpayInstance = new Razorpay({ key_id: keyId, key_secret: keySecret });
  }
  return razorpayInstance;
}

/**
 * Convert camelCase keys to snake_case for API responses
 */
function toSnakeCase(obj: any): any {
  if (obj === null || obj === undefined) {
    return obj;
  }

  if (Array.isArray(obj)) {
    return obj.map(item => toSnakeCase(item));
  }

  if (typeof obj !== 'object' || obj instanceof Date) {
    return obj;
  }

  const snakeCaseObj: any = {};
  for (const key in obj) {
    if (obj.hasOwnProperty(key)) {
      const snakeKey = key.replace(/[A-Z]/g, letter => `_${letter.toLowerCase()}`);
      snakeCaseObj[snakeKey] = toSnakeCase(obj[key]);
    }
  }
  return snakeCaseObj;
}

function jsonResponse(statusCode: number, body: any): APIGatewayProxyResultV2 {
  const response = {
    statusCode,
    body: JSON.stringify(body)
  };
  return withCorsHeaders(response);
}

/**
 * Recompute and store average rating for a therapist
 */
async function updateTherapistRating(therapistId: number): Promise<void> {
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
function generateTimeAgo(date: Date): string {
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  if (diffDays === 0) return 'today';
  if (diffDays === 1) return '1 day ago';
  if (diffDays < 7) return `${diffDays} days ago`;
  if (diffDays < 14) return '1 week ago';
  if (diffDays < 30) return `${Math.floor(diffDays / 7)} weeks ago`;
  if (diffDays < 60) return '1 month ago';
  return `${Math.floor(diffDays / 30)} months ago`;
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

          const formattedReviews = reviews.map((r: any) => ({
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
          const specialties: string[] = (therapistProfile as any).clinicalSpecialties ?? [];
          const effectiveTitle = (therapistProfile as any).title
            || (specialties.length > 0
              ? specialties.map((s: string) => s.split('-').map((w: string) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')).join(', ')
              : 'Therapist');

          // Derive location from timezone when location field is null
          const timezone: string = (therapistProfile as any).timezone ?? '';
          const effectiveLocation = (therapistProfile as any).location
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

          // Create therapist profile in Prisma with native format
          const therapistProfileData: Partial<TherapistProfile> = {
            clinicalSpecialties: body.specialties || [],
            therapeuticModalities: body.modalities || [],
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

          const successResponse = errorHandler.formatSuccessResponse(
            toSnakeCase(therapistProfileResponse),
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

          // Build update data in native Prisma format
          const therapistUpdateData: Partial<TherapistProfile> = {};
          if (body.specialties) therapistUpdateData.clinicalSpecialties = body.specialties;
          if (body.modalities) therapistUpdateData.therapeuticModalities = body.modalities;
          if (body.bio) therapistUpdateData.bio = body.bio;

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
            toSnakeCase({ ...updated, userId: therapistId }),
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

      // List reviews for therapist
      if (method === "GET" && !reviewId) {
        const monitor = new PerformanceMonitor(logger, 'list_reviews', therapistContext);

        logger.info('Fetching reviews for therapist', therapistContext);

        try {
          const reviews = await prisma.review.findMany({
            where: { therapistId: parseInt(therapistId) },
            orderBy: { createdAt: 'desc' },
          });

          const formattedReviews = reviews.map((r: any) => ({
            reviewId: r.id.toString(),
            reviewerName: r.isAnonymous ? 'Anonymous' : r.reviewerName,
            reviewerImagePath: 'public/images/default_avatar.png',
            rating: r.rating,
            comment: r.comment || '',
            timeAgo: generateTimeAgo(r.createdAt),
            createdAt: r.createdAt.toISOString(),
          }));

          monitor.end(true);
          const successResponse = errorHandler.formatSuccessResponse(
            { reviews: formattedReviews, total: formattedReviews.length },
            requestId
          );
          return jsonResponse(200, JSON.parse(successResponse.body));
        } catch (error) {
          logger.error('Error fetching reviews', { ...therapistContext, error });
          monitor.end(false);
          const errorResponse = errorHandler.handleInternalError(
            requestId,
            error instanceof Error ? error : new Error(String(error)),
            { operation: 'list_reviews', ...therapistContext }
          );
          return jsonResponse(errorResponse.statusCode, JSON.parse(errorResponse.body));
        }
      }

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

          const successResponse = errorHandler.formatSuccessResponse(
            formattedReview,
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

          const updateData: any = {};
          if (body.rating !== undefined) updateData.rating = parseFloat(body.rating);
          if (body.comment !== undefined) updateData.comment = body.comment;
          if (body.reviewerName !== undefined) updateData.reviewerName = body.reviewerName;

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

          const successResponse = errorHandler.formatSuccessResponse(
            toSnakeCase(updated),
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

    // ─────────────────────────────────────────────────────────────
    // Bank Details Routes — /therapists/{therapistId}/bank-details
    // Integrates with RazorpayX Contacts + Fund Accounts APIs.
    // Security: account numbers are NEVER logged or returned in full.
    // ─────────────────────────────────────────────────────────────
    const bankDetailsMatch = path.match(/^\/therapists\/([^\/]+)\/bank-details$/);
    if (bankDetailsMatch) {
      const therapistId = decodeURIComponent(bankDetailsMatch[1]);
      const therapistContext = { ...logContext, therapistId };

      // Authorization: verify the calling user owns this therapist profile
      // (or is admin). Read Cognito sub from JWT authorizer context.
      const callerSub = (event.requestContext as any)?.authorizer?.jwt?.claims?.sub;
      if (callerSub) {
        const targetUser = await prisma.user.findUnique({
          where: { id: parseInt(therapistId) },
          select: { cognitoId: true, role: true },
        });
        if (targetUser && targetUser.role !== 'admin' && targetUser.cognitoId !== callerSub) {
          logger.warn('Unauthorized bank details access attempt', { ...therapistContext, callerSub });
          return jsonResponse(403, { error: 'Forbidden: cannot manage another therapist\'s bank details' });
        }
      }

      const razorpay = await getRazorpayInstance();
      const bankDetailsService = new RazorpayBankDetailsService(prisma, razorpay);

      // ── POST — Create bank details ──────────────────────────────
      if (method === 'POST') {
        const monitor = new PerformanceMonitor(logger, 'create_bank_details', therapistContext);
        const body = event.body ? JSON.parse(event.body) : {};

        const validationErrors = validateBankDetailsRequest(body);
        if (validationErrors.length > 0) {
          logger.logValidationError(validationErrors, therapistContext);
          monitor.end(false);
          const errResp = errorHandler.handleValidationError(validationErrors, requestId, {
            operation: 'create_bank_details', ...therapistContext
          });
          return jsonResponse(errResp.statusCode, JSON.parse(errResp.body));
        }

        logger.info('Creating bank details for therapist', {
          ...therapistContext,
          ifscCode: body.ifsc_code,
          // NOTE: account_holder_name and account_number intentionally omitted from logs
        });

        try {
          const result = await bankDetailsService.createBankDetails(
            parseInt(therapistId),
            {
              accountHolderName: body.account_holder_name,
              accountNumber: body.account_number,
              ifscCode: body.ifsc_code,
            },
          );

          logger.logBusinessLogic('bank_details_created', true, {
            contactId: result.contactId,
            fundAccountId: result.fundAccountId,
            ifscCode: result.ifscCode,
          }, therapistContext);
          monitor.end(true, { fundAccountId: result.fundAccountId });

          const successResponse = errorHandler.formatSuccessResponse(
            toSnakeCase(result), requestId, 'Bank details added successfully'
          );
          return jsonResponse(201, JSON.parse(successResponse.body));
        } catch (error) {
          monitor.end(false);
          if (error instanceof ServiceError) {
            return jsonResponse(error.statusCode, { error: error.message });
          }
          logger.error('Error creating bank details', { ...therapistContext, error });
          const errResp = errorHandler.handleInternalError(requestId,
            error instanceof Error ? error : new Error(String(error)),
            { operation: 'create_bank_details', ...therapistContext });
          return jsonResponse(errResp.statusCode, JSON.parse(errResp.body));
        }
      }

      // ── GET — Retrieve bank details ─────────────────────────────
      if (method === 'GET') {
        const monitor = new PerformanceMonitor(logger, 'get_bank_details', therapistContext);
        logger.info('Fetching bank details for therapist', therapistContext);

        try {
          const result = await bankDetailsService.getBankDetails(parseInt(therapistId));

          if (!result) {
            monitor.end(false);
            return jsonResponse(404, { error: 'No bank details found for this therapist' });
          }

          monitor.end(true);
          const successResponse = errorHandler.formatSuccessResponse(
            toSnakeCase(result), requestId
          );
          return jsonResponse(200, JSON.parse(successResponse.body));
        } catch (error) {
          monitor.end(false);
          if (error instanceof ServiceError) {
            return jsonResponse(error.statusCode, { error: error.message });
          }
          logger.error('Error fetching bank details', { ...therapistContext, error });
          const errResp = errorHandler.handleInternalError(requestId,
            error instanceof Error ? error : new Error(String(error)),
            { operation: 'get_bank_details', ...therapistContext });
          return jsonResponse(errResp.statusCode, JSON.parse(errResp.body));
        }
      }

      // ── PUT — Update bank details (deactivate old, create new) ──
      if (method === 'PUT') {
        const monitor = new PerformanceMonitor(logger, 'update_bank_details', therapistContext);
        const body = event.body ? JSON.parse(event.body) : {};

        const validationErrors = validateBankDetailsRequest(body);
        if (validationErrors.length > 0) {
          logger.logValidationError(validationErrors, therapistContext);
          monitor.end(false);
          const errResp = errorHandler.handleValidationError(validationErrors, requestId, {
            operation: 'update_bank_details', ...therapistContext
          });
          return jsonResponse(errResp.statusCode, JSON.parse(errResp.body));
        }

        logger.info('Updating bank details for therapist', {
          ...therapistContext,
          ifscCode: body.ifsc_code,
          // account_number intentionally omitted from logs
        });

        try {
          const result = await bankDetailsService.updateBankDetails(
            parseInt(therapistId),
            {
              accountHolderName: body.account_holder_name,
              accountNumber: body.account_number,
              ifscCode: body.ifsc_code,
            },
          );

          logger.logBusinessLogic('bank_details_updated', true, {
            fundAccountId: result.fundAccountId,
            ifscCode: result.ifscCode,
          }, therapistContext);
          monitor.end(true, { fundAccountId: result.fundAccountId });

          const successResponse = errorHandler.formatSuccessResponse(
            toSnakeCase(result), requestId, 'Bank details updated successfully'
          );
          return jsonResponse(200, JSON.parse(successResponse.body));
        } catch (error) {
          monitor.end(false);
          if (error instanceof ServiceError) {
            return jsonResponse(error.statusCode, { error: error.message });
          }
          logger.error('Error updating bank details', { ...therapistContext, error });
          const errResp = errorHandler.handleInternalError(requestId,
            error instanceof Error ? error : new Error(String(error)),
            { operation: 'update_bank_details', ...therapistContext });
          return jsonResponse(errResp.statusCode, JSON.parse(errResp.body));
        }
      }

      // ── DELETE — Deactivate bank details ────────────────────────
      if (method === 'DELETE') {
        const monitor = new PerformanceMonitor(logger, 'delete_bank_details', therapistContext);
        logger.info('Deleting bank details for therapist', therapistContext);

        try {
          await bankDetailsService.deleteBankDetails(parseInt(therapistId));

          logger.logBusinessLogic('bank_details_deleted', true, {
            therapistId,
          }, therapistContext);
          monitor.end(true);

          return jsonResponse(204, {});
        } catch (error) {
          monitor.end(false);
          if (error instanceof ServiceError) {
            return jsonResponse(error.statusCode, { error: error.message });
          }
          logger.error('Error deleting bank details', { ...therapistContext, error });
          const errResp = errorHandler.handleInternalError(requestId,
            error instanceof Error ? error : new Error(String(error)),
            { operation: 'delete_bank_details', ...therapistContext });
          return jsonResponse(errResp.statusCode, JSON.parse(errResp.body));
        }
      }
    }

    // ─────────────────────────────────────────────────────────────
    // Bank Validation Route — POST /therapists/{id}/bank-details/validate
    // Re-triggers Fund Account Validation (FAV) for existing bank details.
    // ─────────────────────────────────────────────────────────────
    const bankValidateMatch = path.match(/^\/therapists\/([^\/]+)\/bank-details\/validate$/);
    if (bankValidateMatch) {
      const therapistId = decodeURIComponent(bankValidateMatch[1]);
      const therapistContext = { ...logContext, therapistId };

      const callerSub = (event.requestContext as any)?.authorizer?.jwt?.claims?.sub;
      if (callerSub) {
        const targetUser = await prisma.user.findUnique({
          where: { id: parseInt(therapistId) },
          select: { cognitoId: true, role: true },
        });
        if (targetUser && targetUser.cognitoId !== callerSub && targetUser.role !== 'admin') {
          return jsonResponse(403, { error: 'Forbidden — you can only manage your own bank details' });
        }
      }

      const razorpay = await getRazorpayInstance();
      const bankDetailsService = new RazorpayBankDetailsService(prisma, razorpay);

      if (method === 'POST') {
        logger.info('Re-triggering bank account validation for therapist', therapistContext);

        try {
          const profile = await prisma.therapistProfile.findUnique({
            where: { userId: parseInt(therapistId) },
            select: { razorpayFundAccountId: true },
          });

          if (!profile?.razorpayFundAccountId) {
            return jsonResponse(404, { error: 'No bank details found — add bank details first' });
          }

          const favId = await bankDetailsService.triggerValidation(
            parseInt(therapistId),
            profile.razorpayFundAccountId,
          );

          logger.logBusinessLogic('bank_fav_retriggered', true, { therapistId, favId }, therapistContext);

          const successResponse = errorHandler.formatSuccessResponse(
            { fav_id: favId, status: 'created' }, requestId, 'Bank account validation started'
          );
          return jsonResponse(201, JSON.parse(successResponse.body));
        } catch (error) {
          if (error instanceof ServiceError) {
            return jsonResponse(error.statusCode, { error: error.message });
          }
          logger.error('Error triggering bank validation', { ...therapistContext, error });
          const errResp = errorHandler.handleInternalError(requestId,
            error instanceof Error ? error : new Error(String(error)),
            { operation: 'trigger_bank_validation', ...therapistContext });
          return jsonResponse(errResp.statusCode, JSON.parse(errResp.body));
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
