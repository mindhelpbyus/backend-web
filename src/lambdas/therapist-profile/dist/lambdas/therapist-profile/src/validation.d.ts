import { DoctorProfileCreateRequest, DoctorProfileUpdateRequest, ReviewCreateRequest, ReviewUpdateRequest } from './types';
export declare function validateCreateRequest(data: DoctorProfileCreateRequest): string[];
export declare function validateUpdateRequest(data: DoctorProfileUpdateRequest): string[];
export declare function validateReviewCreateRequest(data: ReviewCreateRequest): string[];
export declare function validateReviewUpdateRequest(data: ReviewUpdateRequest): string[];
/**
 * Validates specialty arrays for medical accuracy and format
 */
export declare function validateSpecialties(specialties: string[]): string[];
/**
 * Validates educational qualification format and content
 */
export declare function validateEducationalQualification(qualification: string): string[];
/**
 * Validates bio content and length limits
 */
export declare function validateBio(bio: string): string[];
/**
 * Validates review rating with additional checks
 */
export declare function validateReviewRating(rating: number): string[];
/**
 * Validates review comment content
 */
export declare function validateReviewComment(comment: string): string[];
/**
 * Validates that a review belongs to a specific doctor profile
 */
export declare function validateReviewOwnership(reviewId: string, reviews: any[]): boolean;
/**
 * Validates that a review ID is unique within a doctor's reviews
 */
export declare function validateReviewUniqueness(reviewId: string, reviews: any[]): boolean;
/**
 * Validates that a reviewer hasn't already reviewed this doctor (duplicate prevention)
 */
export declare function validateReviewDuplication(reviewerName: string, reviews: any[], excludeReviewId?: string): string[];
//# sourceMappingURL=validation.d.ts.map