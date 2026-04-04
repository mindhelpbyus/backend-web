import {
  validateDoctorProfileCreate,
  validateDoctorProfileUpdate,
  validateReviewCreate,
  validateReviewUpdate
} from '../../../shared/therapist-validation';
import {
  DoctorProfileCreateRequest,
  DoctorProfileUpdateRequest,
  ReviewCreateRequest,
  ReviewUpdateRequest
} from './types';

// Common medical specialties for validation
const VALID_SPECIALTIES = [
  'cardiology', 'dermatology', 'endocrinology', 'gastroenterology', 'hematology',
  'infectious disease', 'nephrology', 'neurology', 'oncology', 'pulmonology',
  'rheumatology', 'psychiatry', 'psychology', 'clinical psychology', 'counseling',
  'family medicine', 'internal medicine', 'pediatrics', 'geriatrics', 'emergency medicine',
  'anesthesiology', 'radiology', 'pathology', 'surgery', 'orthopedics', 'urology',
  'gynecology', 'obstetrics', 'ophthalmology', 'otolaryngology', 'plastic surgery',
  'anxiety', 'depression', 'cognitive therapy', 'behavioral therapy', 'trauma therapy',
  'addiction counseling', 'couples therapy', 'family therapy', 'group therapy'
];

// Common educational qualification patterns
const EDUCATION_PATTERNS = [
  /^(MD|DO|MBBS|PhD|PsyD|MSW|MA|MS|BS|BA)\s/i,
  /\b(Doctor of Medicine|Doctor of Osteopathic Medicine|Bachelor of Medicine|Master of|Bachelor of)\b/i,
  /\b(Medical Doctor|Clinical Psychology|Psychology|Social Work|Counseling)\b/i
];

export function validateCreateRequest(data: DoctorProfileCreateRequest): string[] {
  const errors: string[] = [];

  // Don't require doctorId - it comes from the URL path
  // Just validate the profile fields

  if (!data.educationalQualification || typeof data.educationalQualification !== 'string' ||
    data.educationalQualification.trim().length === 0) {
    errors.push('Educational qualification is required and must be a non-empty string');
  } else if (data.educationalQualification.length > 500) {
    errors.push('Educational qualification must not exceed 500 characters');
  }

  if (!Array.isArray(data.specialties) || data.specialties.length === 0) {
    errors.push('Specialties is required and must be a non-empty array');
  }

  if (!data.profileImagePath || typeof data.profileImagePath !== 'string' || data.profileImagePath.trim().length === 0) {
    errors.push('Profile image path is required and must be a non-empty string');
  }

  if (!data.bio || typeof data.bio !== 'string' || data.bio.trim().length === 0) {
    errors.push('Bio is required and must be a non-empty string');
  }

  // Additional specialty validation
  if (data.specialties && Array.isArray(data.specialties)) {
    const specialtyErrors = validateSpecialties(data.specialties);
    errors.push(...specialtyErrors);
  }

  // Additional education validation
  if (data.educationalQualification) {
    const educationErrors = validateEducationalQualification(data.educationalQualification);
    errors.push(...educationErrors);
  }

  // Additional bio validation
  if (data.bio) {
    const bioErrors = validateBio(data.bio);
    errors.push(...bioErrors);
  }

  return errors;
}

export function validateUpdateRequest(data: DoctorProfileUpdateRequest): string[] {
  const errors: string[] = [];

  // Don't require doctorId - it comes from the URL path
  // Validate optional profile fields

  // Additional specialty validation (only if provided)
  if (data.specialties !== undefined && Array.isArray(data.specialties)) {
    const specialtyErrors = validateSpecialties(data.specialties);
    errors.push(...specialtyErrors);
  }

  // Additional education validation (only if provided)
  if (data.educationalQualification !== undefined) {
    const educationErrors = validateEducationalQualification(data.educationalQualification);
    errors.push(...educationErrors);
  }

  // Additional bio validation (only if provided)
  if (data.bio !== undefined) {
    const bioErrors = validateBio(data.bio);
    errors.push(...bioErrors);
  }

  return errors;
}

export function validateReviewCreateRequest(data: ReviewCreateRequest): string[] {
  // The instruction implies reviewerImagePath should no longer be required.
  // Assuming validateReviewCreate from shared/therapist-validation handles the base requirements.
  // If reviewerImagePath was part of ReviewCreateRequest and was required by validateReviewCreate,
  // then the change would need to be in the shared validation.
  // For this file, we ensure it's not explicitly required here.
  const errors = validateReviewCreate(data);

  // Additional review rating validation
  const ratingErrors = validateReviewRating(data.rating);
  errors.push(...ratingErrors);

  // Validate comment content
  if (data.comment) {
    const commentErrors = validateReviewComment(data.comment);
    errors.push(...commentErrors);
  }

  return errors;
}

export function validateReviewUpdateRequest(data: ReviewUpdateRequest): string[] {
  // The instruction implies reviewerImagePath should no longer be required.
  // Assuming validateReviewUpdate from shared/therapist-validation handles the base requirements.
  // If reviewerImagePath was part of ReviewUpdateRequest and was required by validateReviewUpdate,
  // then the change would need to be in the shared validation.
  // For this file, we ensure it's not explicitly required here.
  const errors = validateReviewUpdate(data);

  // Additional review rating validation (only if provided)
  if (data.rating !== undefined) {
    const ratingErrors = validateReviewRating(data.rating);
    errors.push(...ratingErrors);
  }

  // Validate comment content (only if provided)
  if (data.comment !== undefined) {
    const commentErrors = validateReviewComment(data.comment);
    errors.push(...commentErrors);
  }

  return errors;
}

/**
 * Validates specialty arrays for medical accuracy and format
 */
export function validateSpecialties(specialties: string[]): string[] {
  const errors: string[] = [];

  if (specialties.length === 0) {
    errors.push('At least one specialty is required');
    return errors;
  }

  if (specialties.length > 10) {
    errors.push('Maximum of 10 specialties allowed');
  }

  specialties.forEach((specialty, index) => {
    if (typeof specialty !== 'string' || specialty.trim().length === 0) {
      errors.push(`Specialty at index ${index} must be a non-empty string`);
      return;
    }

    const normalizedSpecialty = specialty.toLowerCase().trim();

    // Check if specialty is too long
    if (specialty.length > 100) {
      errors.push(`Specialty "${specialty}" exceeds maximum length of 100 characters`);
    }

    // Check if specialty contains valid medical terms (warning, not error)
    const isValidSpecialty = VALID_SPECIALTIES.some(valid =>
      normalizedSpecialty.includes(valid) || valid.includes(normalizedSpecialty)
    );

    if (!isValidSpecialty && specialty.length > 3) {
      // Only warn for longer specialties that might be typos
      console.warn(`Specialty "${specialty}" may not be a recognized medical specialty`);
    }

    // Check for duplicate specialties
    const duplicateIndex = specialties.findIndex((s, i) =>
      i !== index && s.toLowerCase().trim() === normalizedSpecialty
    );

    if (duplicateIndex !== -1) {
      errors.push(`Duplicate specialty "${specialty}" found at indices ${index} and ${duplicateIndex}`);
    }
  });

  return errors;
}

/**
 * Validates educational qualification format and content
 */
export function validateEducationalQualification(qualification: string): string[] {
  const errors: string[] = [];

  if (qualification.length < 5) {
    errors.push('Educational qualification must be at least 5 characters long');
  }

  if (qualification.length > 500) {
    errors.push('Educational qualification must not exceed 500 characters');
  }

  // Check for basic educational qualification patterns
  const hasValidPattern = EDUCATION_PATTERNS.some(pattern => pattern.test(qualification));

  if (!hasValidPattern) {
    console.warn(`Educational qualification "${qualification}" may not follow standard format`);
  }

  // Check for common formatting issues
  if (qualification.includes('  ')) {
    errors.push('Educational qualification contains excessive whitespace');
  }

  if (!/^[A-Z]/.test(qualification.trim())) {
    errors.push('Educational qualification should start with a capital letter');
  }

  return errors;
}

/**
 * Validates bio content and length limits
 */
export function validateBio(bio: string): string[] {
  const errors: string[] = [];

  const trimmedBio = bio.trim();

  if (trimmedBio.length < 50) {
    errors.push('Bio must be at least 50 characters long');
  }

  if (trimmedBio.length > 2000) {
    errors.push('Bio must not exceed 2000 characters');
  }

  // Check for minimum word count
  const wordCount = trimmedBio.split(/\s+/).length;
  if (wordCount < 10) {
    errors.push('Bio must contain at least 10 words');
  }

  // Check for excessive repetition
  const words = trimmedBio.toLowerCase().split(/\s+/);
  const wordFrequency: { [key: string]: number } = {};

  words.forEach(word => {
    if (word.length > 3) { // Only check words longer than 3 characters
      wordFrequency[word] = (wordFrequency[word] || 0) + 1;
    }
  });

  const repeatedWords = Object.entries(wordFrequency)
    .filter(([word, count]) => count > Math.max(3, Math.floor(words.length / 10)))
    .map(([word]) => word);

  if (repeatedWords.length > 0) {
    errors.push(`Bio contains excessive repetition of words: ${repeatedWords.join(', ')}`);
  }

  // Check for inappropriate content patterns
  const inappropriatePatterns = [
    /\b(contact me|call me|email me|phone|number)\b/i,
    /\b(cheap|discount|special offer|promotion)\b/i,
    /\b(best doctor|#1 doctor|top doctor)\b/i
  ];

  inappropriatePatterns.forEach(pattern => {
    if (pattern.test(bio)) {
      errors.push('Bio contains inappropriate promotional or contact information');
    }
  });

  return errors;
}

/**
 * Validates review rating with additional checks
 */
export function validateReviewRating(rating: number): string[] {
  const errors: string[] = [];

  if (typeof rating !== 'number') {
    errors.push('Rating must be a number');
    return errors;
  }

  // Allow decimal numbers for rating
  if (rating < 1 || rating > 5) {
    errors.push('Rating must be between 1 and 5');
  }

  // Removed the integer check to allow decimal numbers

  return errors;
}

/**
 * Validates review comment content
 */
export function validateReviewComment(comment: string): string[] {
  const errors: string[] = [];

  const trimmedComment = comment.trim();

  if (trimmedComment.length < 10) {
    errors.push('Review comment must be at least 10 characters long');
  }

  if (trimmedComment.length > 1000) {
    errors.push('Review comment must not exceed 1000 characters');
  }

  // Check for minimum word count
  const wordCount = trimmedComment.split(/\s+/).length;
  if (wordCount < 3) {
    errors.push('Review comment must contain at least 3 words');
  }

  // Check for inappropriate content
  const inappropriatePatterns = [
    /\b(spam|fake|bot|advertisement)\b/i,
    /(.)\1{4,}/g, // Repeated characters (e.g., "aaaaaa")
    /\b(contact|phone|email|website|www\.)\b/i
  ];

  inappropriatePatterns.forEach(pattern => {
    if (pattern.test(comment)) {
      errors.push('Review comment contains inappropriate or spam-like content');
    }
  });

  return errors;
}

/**
 * Validates that a review belongs to a specific doctor profile
 */
export function validateReviewOwnership(reviewId: string, reviews: any[]): boolean {
  return reviews.some(review => review.reviewId === reviewId);
}

/**
 * Validates that a review ID is unique within a doctor's reviews
 */
export function validateReviewUniqueness(reviewId: string, reviews: any[]): boolean {
  return !reviews.some(review => review.reviewId === reviewId);
}

/**
 * Validates that a reviewer hasn't already reviewed this doctor (duplicate prevention)
 */
export function validateReviewDuplication(reviewerName: string, reviews: any[], excludeReviewId?: string): string[] {
  const errors: string[] = [];

  const normalizedReviewerName = reviewerName.toLowerCase().trim();

  const existingReview = reviews.find(review =>
    review.reviewId !== excludeReviewId &&
    review.reviewerName.toLowerCase().trim() === normalizedReviewerName
  );

  if (existingReview) {
    errors.push(`Reviewer "${reviewerName}" has already reviewed this doctor`);
  }

  return errors;
}

/**
 * Validates bank details input against Razorpay's documented field requirements.
 * We validate locally before calling Razorpay to catch obvious errors early and
 * avoid unnecessary API calls.
 *
 * Rules sourced from:
 *  - Contacts API: name 3–50 chars, specific allowed characters
 *  - Fund Accounts API: IFSC exactly 11 chars, account number 9–18 digits
 */
export function validateBankDetailsRequest(data: any): string[] {
  const errors: string[] = [];

  // ── Account holder name (maps to Razorpay contact.name + bank_account.name) ──
  // Razorpay rules: 3–50 chars, case-sensitive
  // Allowed: a-z A-Z 0-9 space ' - _ / ( ) .
  // Cannot end with a special character except .
  if (!data.account_holder_name || typeof data.account_holder_name !== 'string') {
    errors.push('account_holder_name is required');
  } else {
    const name = data.account_holder_name.trim();
    if (name.length < 3) {
      errors.push('account_holder_name must be at least 3 characters');
    } else if (name.length > 50) {
      errors.push('account_holder_name must not exceed 50 characters');
    } else if (!/^[a-zA-Z0-9\s'\-_\/().]+$/.test(name)) {
      errors.push("account_holder_name contains invalid characters (allowed: a-z A-Z 0-9 space ' - _ / ( ) .)");
    } else if (/[^a-zA-Z0-9.]$/.test(name)) {
      errors.push('account_holder_name cannot end with a special character (except .)');
    }
  }

  // ── Account number ──
  // Razorpay accepts 9–18 digit numeric strings
  if (!data.account_number || typeof data.account_number !== 'string') {
    errors.push('account_number is required');
  } else if (!/^\d{9,18}$/.test(data.account_number)) {
    errors.push('account_number must be 9–18 digits (numeric only)');
  }

  // ── IFSC code ──
  // Razorpay requires exactly 11 chars: first 4 alpha, 5th char '0', last 6 alphanumeric
  if (!data.ifsc_code || typeof data.ifsc_code !== 'string') {
    errors.push('ifsc_code is required');
  } else if (!/^[A-Za-z]{4}0[A-Za-z0-9]{6}$/.test(data.ifsc_code.trim())) {
    errors.push('ifsc_code must be 11 characters in format ABCD0XXXXXX (e.g., HDFC0001234)');
  }

  return errors;
}