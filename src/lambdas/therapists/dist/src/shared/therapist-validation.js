"use strict";
/**
 * Validation Schemas for Normalized Doctor Data Models
 *
 * This file contains validation functions and schemas for all doctor-related data types.
 * Each validation function returns an array of error messages, empty array means valid.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.ValidationError = void 0;
exports.isValidEmail = isValidEmail;
exports.isValidUUID = isValidUUID;
exports.isValidISOTimestamp = isValidISOTimestamp;
exports.isValidTimeFormat = isValidTimeFormat;
exports.isValidRating = isValidRating;
exports.isValidDayName = isValidDayName;
exports.isValidConsultationType = isValidConsultationType;
exports.validateDoctorBasicInfoCreate = validateDoctorBasicInfoCreate;
exports.validateDoctorBasicInfoUpdate = validateDoctorBasicInfoUpdate;
exports.validateDoctorProfileCreate = validateDoctorProfileCreate;
exports.validateDoctorProfileUpdate = validateDoctorProfileUpdate;
exports.validateReviewCreate = validateReviewCreate;
exports.validateReviewUpdate = validateReviewUpdate;
exports.validateConsultationServiceCreate = validateConsultationServiceCreate;
exports.validateConsultationServiceUpdate = validateConsultationServiceUpdate;
exports.validateDoctorAvailabilityCreate = validateDoctorAvailabilityCreate;
exports.validateDoctorAvailabilityUpdate = validateDoctorAvailabilityUpdate;
exports.validateTimeSlotGenerate = validateTimeSlotGenerate;
exports.validateAndThrow = validateAndThrow;
exports.isValid = isValid;
// ============================================================================
// VALIDATION UTILITIES
// ============================================================================
class ValidationError extends Error {
    constructor(errors) {
        super(`Validation failed: ${errors.join(', ')}`);
        this.errors = errors;
        this.name = 'ValidationError';
    }
}
exports.ValidationError = ValidationError;
/**
 * Validates if a string is a valid email format
 */
function isValidEmail(email) {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
}
/**
 * Validates if a string is a valid UUID format
 */
function isValidUUID(uuid) {
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    return uuidRegex.test(uuid);
}
/**
 * Validates if a string is a valid ISO timestamp
 */
function isValidISOTimestamp(timestamp) {
    const date = new Date(timestamp);
    return date instanceof Date && !isNaN(date.getTime()) && timestamp === date.toISOString();
}
/**
 * Validates if a time string is in valid format (e.g., "09:00 AM", "05:30 PM")
 */
function isValidTimeFormat(time) {
    const timeRegex = /^(0?[1-9]|1[0-2]):[0-5][0-9] (AM|PM)$/;
    return timeRegex.test(time);
}
/**
 * Validates if a rating is within valid range (0-5)
 */
function isValidRating(rating) {
    return typeof rating === 'number' && rating >= 0 && rating <= 5;
}
/**
 * Validates if a day name is valid
 */
function isValidDayName(day) {
    const validDays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
    return validDays.includes(day);
}
/**
 * Validates if a consultation type is valid
 */
function isValidConsultationType(type) {
    const validTypes = ['video', 'chat', 'phone', 'in-person'];
    return validTypes.includes(type);
}
// ============================================================================
// DOCTOR BASIC INFO VALIDATION
// ============================================================================
function validateDoctorBasicInfoCreate(data) {
    const errors = [];
    // Required fields validation
    if (!data.name || typeof data.name !== 'string' || data.name.trim().length === 0) {
        errors.push('Name is required and must be a non-empty string');
    }
    else if (data.name.length > 100) {
        errors.push('Name must not exceed 100 characters');
    }
    if (!data.title || typeof data.title !== 'string' || data.title.trim().length === 0) {
        errors.push('Title is required and must be a non-empty string');
    }
    else if (data.title.length > 100) {
        errors.push('Title must not exceed 100 characters');
    }
    if (!data.location || typeof data.location !== 'string' || data.location.trim().length === 0) {
        errors.push('Location is required and must be a non-empty string');
    }
    else if (data.location.length > 200) {
        errors.push('Location must not exceed 200 characters');
    }
    if (data.rating === undefined || data.rating === null || !isValidRating(data.rating)) {
        errors.push('Rating is required and must be a number between 0 and 5');
    }
    if (data.yearsExperience === undefined || data.yearsExperience === null ||
        typeof data.yearsExperience !== 'number' || data.yearsExperience < 0 || data.yearsExperience > 100) {
        errors.push('Years of experience is required and must be a number between 0 and 100');
    }
    if (!data.imagePath || typeof data.imagePath !== 'string' || data.imagePath.trim().length === 0) {
        errors.push('Image path is required and must be a non-empty string');
    }
    return errors;
}
function validateDoctorBasicInfoUpdate(data) {
    const errors = [];
    // Optional fields validation (only validate if provided)
    if (data.name !== undefined) {
        if (typeof data.name !== 'string' || data.name.trim().length === 0) {
            errors.push('Name must be a non-empty string');
        }
        else if (data.name.length > 100) {
            errors.push('Name must not exceed 100 characters');
        }
    }
    if (data.title !== undefined) {
        if (typeof data.title !== 'string' || data.title.trim().length === 0) {
            errors.push('Title must be a non-empty string');
        }
        else if (data.title.length > 100) {
            errors.push('Title must not exceed 100 characters');
        }
    }
    if (data.location !== undefined) {
        if (typeof data.location !== 'string' || data.location.trim().length === 0) {
            errors.push('Location must be a non-empty string');
        }
        else if (data.location.length > 200) {
            errors.push('Location must not exceed 200 characters');
        }
    }
    if (data.rating !== undefined && !isValidRating(data.rating)) {
        errors.push('Rating must be a number between 0 and 5');
    }
    if (data.yearsExperience !== undefined) {
        if (typeof data.yearsExperience !== 'number' || data.yearsExperience < 0 || data.yearsExperience > 100) {
            errors.push('Years of experience must be a number between 0 and 100');
        }
    }
    if (data.imagePath !== undefined) {
        if (typeof data.imagePath !== 'string' || data.imagePath.trim().length === 0) {
            errors.push('Image path must be a non-empty string');
        }
    }
    if (data.isActive !== undefined && typeof data.isActive !== 'boolean') {
        errors.push('isActive must be a boolean value');
    }
    return errors;
}
// ============================================================================
// DOCTOR PROFILE VALIDATION
// ============================================================================
function validateDoctorProfileCreate(data) {
    const errors = [];
    // Required fields validation
    if (!data.doctorId || typeof data.doctorId !== 'string' || data.doctorId.trim().length === 0) {
        errors.push('Doctor ID is required and must be a non-empty string');
    }
    if (!data.educationalQualification || typeof data.educationalQualification !== 'string' ||
        data.educationalQualification.trim().length === 0) {
        errors.push('Educational qualification is required and must be a non-empty string');
    }
    else if (data.educationalQualification.length > 500) {
        errors.push('Educational qualification must not exceed 500 characters');
    }
    if (!Array.isArray(data.specialties) || data.specialties.length === 0) {
        errors.push('Specialties is required and must be a non-empty array');
    }
    else {
        data.specialties.forEach((specialty, index) => {
            if (typeof specialty !== 'string' || specialty.trim().length === 0) {
                errors.push(`Specialty at index ${index} must be a non-empty string`);
            }
        });
    }
    if (!data.bio || typeof data.bio !== 'string' || data.bio.trim().length === 0) {
        errors.push('Bio is required and must be a non-empty string');
    }
    else if (data.bio.length > 2000) {
        errors.push('Bio must not exceed 2000 characters');
    }
    if (!data.profileImagePath || typeof data.profileImagePath !== 'string' ||
        data.profileImagePath.trim().length === 0) {
        errors.push('Profile image path is required and must be a non-empty string');
    }
    return errors;
}
function validateDoctorProfileUpdate(data) {
    const errors = [];
    // Optional fields validation (only validate if provided)
    if (data.educationalQualification !== undefined) {
        if (typeof data.educationalQualification !== 'string' ||
            data.educationalQualification.trim().length === 0) {
            errors.push('Educational qualification must be a non-empty string');
        }
        else if (data.educationalQualification.length > 500) {
            errors.push('Educational qualification must not exceed 500 characters');
        }
    }
    if (data.specialties !== undefined) {
        if (!Array.isArray(data.specialties) || data.specialties.length === 0) {
            errors.push('Specialties must be a non-empty array');
        }
        else {
            data.specialties.forEach((specialty, index) => {
                if (typeof specialty !== 'string' || specialty.trim().length === 0) {
                    errors.push(`Specialty at index ${index} must be a non-empty string`);
                }
            });
        }
    }
    if (data.bio !== undefined) {
        if (typeof data.bio !== 'string' || data.bio.trim().length === 0) {
            errors.push('Bio must be a non-empty string');
        }
        else if (data.bio.length > 2000) {
            errors.push('Bio must not exceed 2000 characters');
        }
    }
    if (data.profileImagePath !== undefined) {
        if (typeof data.profileImagePath !== 'string' || data.profileImagePath.trim().length === 0) {
            errors.push('Profile image path must be a non-empty string');
        }
    }
    return errors;
}
// ============================================================================
// REVIEW VALIDATION
// ============================================================================
function validateReviewCreate(data) {
    const errors = [];
    if (!data.reviewerName || typeof data.reviewerName !== 'string' || data.reviewerName.trim().length === 0) {
        errors.push('Reviewer name is required and must be a non-empty string');
    }
    else if (data.reviewerName.length > 100) {
        errors.push('Reviewer name must not exceed 100 characters');
    }
    // Optional reviewerImagePath
    if (data.reviewerImagePath !== undefined && (typeof data.reviewerImagePath !== 'string' || data.reviewerImagePath.trim().length === 0)) {
        errors.push('Reviewer image path, if provided, must be a non-empty string');
    }
    if (data.rating === undefined || data.rating === null ||
        typeof data.rating !== 'number' || data.rating < 1 || data.rating > 5) {
        errors.push('Rating is required and must be a number between 1 and 5');
    }
    if (!data.comment || typeof data.comment !== 'string' || data.comment.trim().length === 0) {
        errors.push('Comment is required and must be a non-empty string');
    }
    else if (data.comment.length > 1000) {
        errors.push('Comment must not exceed 1000 characters');
    }
    return errors;
}
function validateReviewUpdate(data) {
    const errors = [];
    if (data.reviewerName !== undefined) {
        if (typeof data.reviewerName !== 'string' || data.reviewerName.trim().length === 0) {
            errors.push('Reviewer name must be a non-empty string');
        }
        else if (data.reviewerName.length > 100) {
            errors.push('Reviewer name must not exceed 100 characters');
        }
    }
    if (data.reviewerImagePath !== undefined) {
        if (typeof data.reviewerImagePath !== 'string' || data.reviewerImagePath.trim().length === 0) {
            errors.push('Reviewer image path must be a non-empty string');
        }
    }
    if (data.rating !== undefined) {
        if (typeof data.rating !== 'number' || data.rating < 1 || data.rating > 5) {
            errors.push('Rating must be a number between 1 and 5');
        }
    }
    if (data.comment !== undefined) {
        if (typeof data.comment !== 'string' || data.comment.trim().length === 0) {
            errors.push('Comment must be a non-empty string');
        }
        else if (data.comment.length > 1000) {
            errors.push('Comment must not exceed 1000 characters');
        }
    }
    return errors;
}
// ============================================================================
// CONSULTATION SERVICE VALIDATION
// ============================================================================
function validateConsultationServiceCreate(data) {
    const errors = [];
    if (!data.doctorId || typeof data.doctorId !== 'string' || data.doctorId.trim().length === 0) {
        errors.push('Doctor ID is required and must be a non-empty string');
    }
    if (!data.type || !isValidConsultationType(data.type)) {
        errors.push('Type is required and must be one of: video, chat, phone, in-person');
    }
    if (data.pricePerHour === undefined || data.pricePerHour === null ||
        typeof data.pricePerHour !== 'number' || data.pricePerHour < 0) {
        errors.push('Price per hour is required and must be a non-negative number');
    }
    if (!data.iconPath || typeof data.iconPath !== 'string' || data.iconPath.trim().length === 0) {
        errors.push('Icon path is required and must be a non-empty string');
    }
    if (!data.displayName || typeof data.displayName !== 'string' || data.displayName.trim().length === 0) {
        errors.push('Display name is required and must be a non-empty string');
    }
    else if (data.displayName.length > 100) {
        errors.push('Display name must not exceed 100 characters');
    }
    if (data.description !== undefined) {
        if (typeof data.description !== 'string') {
            errors.push('Description must be a string');
        }
        else if (data.description.length > 500) {
            errors.push('Description must not exceed 500 characters');
        }
    }
    if (data.duration !== undefined) {
        if (typeof data.duration !== 'number' || data.duration <= 0 || data.duration > 480) {
            errors.push('Duration must be a positive number not exceeding 480 minutes (8 hours)');
        }
    }
    return errors;
}
function validateConsultationServiceUpdate(data) {
    const errors = [];
    if (data.pricePerHour !== undefined) {
        if (typeof data.pricePerHour !== 'number' || data.pricePerHour < 0) {
            errors.push('Price per hour must be a non-negative number');
        }
    }
    if (data.isEnabled !== undefined && typeof data.isEnabled !== 'boolean') {
        errors.push('isEnabled must be a boolean value');
    }
    if (data.iconPath !== undefined) {
        if (typeof data.iconPath !== 'string' || data.iconPath.trim().length === 0) {
            errors.push('Icon path must be a non-empty string');
        }
    }
    if (data.displayName !== undefined) {
        if (typeof data.displayName !== 'string' || data.displayName.trim().length === 0) {
            errors.push('Display name must be a non-empty string');
        }
        else if (data.displayName.length > 100) {
            errors.push('Display name must not exceed 100 characters');
        }
    }
    if (data.description !== undefined) {
        if (typeof data.description !== 'string') {
            errors.push('Description must be a string');
        }
        else if (data.description.length > 500) {
            errors.push('Description must not exceed 500 characters');
        }
    }
    if (data.duration !== undefined) {
        if (typeof data.duration !== 'number' || data.duration <= 0 || data.duration > 480) {
            errors.push('Duration must be a positive number not exceeding 480 minutes (8 hours)');
        }
    }
    return errors;
}
// ============================================================================
// DOCTOR AVAILABILITY VALIDATION
// ============================================================================
function validateDoctorAvailabilityCreate(data) {
    const errors = [];
    if (!data.doctorId || typeof data.doctorId !== 'string' || data.doctorId.trim().length === 0) {
        errors.push('Doctor ID is required and must be a non-empty string');
    }
    if (!Array.isArray(data.availableDays) || data.availableDays.length === 0) {
        errors.push('Available days is required and must be a non-empty array');
    }
    else {
        data.availableDays.forEach((day, index) => {
            if (!isValidDayName(day)) {
                errors.push(`Day at index ${index} must be a valid day name (Monday, Tuesday, etc.)`);
            }
        });
    }
    if (!data.workStartTime || !isValidTimeFormat(data.workStartTime)) {
        errors.push('Work start time is required and must be in format "HH:MM AM/PM"');
    }
    if (!data.workEndTime || !isValidTimeFormat(data.workEndTime)) {
        errors.push('Work end time is required and must be in format "HH:MM AM/PM"');
    }
    // Validate that start time is before end time
    if (data.workStartTime && data.workEndTime &&
        isValidTimeFormat(data.workStartTime) && isValidTimeFormat(data.workEndTime)) {
        const startTime = new Date(`1970-01-01 ${data.workStartTime}`);
        const endTime = new Date(`1970-01-01 ${data.workEndTime}`);
        if (startTime >= endTime) {
            errors.push('Work start time must be before work end time');
        }
    }
    if (data.isRecurring === undefined || data.isRecurring === null || typeof data.isRecurring !== 'boolean') {
        errors.push('isRecurring is required and must be a boolean value');
    }
    if (data.timezone !== undefined) {
        if (typeof data.timezone !== 'string' || data.timezone.trim().length === 0) {
            errors.push('Timezone must be a non-empty string');
        }
    }
    if (data.specificDate !== undefined) {
        if (typeof data.specificDate !== 'string') {
            errors.push('Specific date must be a string in YYYY-MM-DD format');
        }
        else {
            const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
            if (!dateRegex.test(data.specificDate)) {
                errors.push('Specific date must be in YYYY-MM-DD format');
            }
        }
    }
    return errors;
}
function validateDoctorAvailabilityUpdate(data) {
    const errors = [];
    if (data.availableDays !== undefined) {
        if (!Array.isArray(data.availableDays) || data.availableDays.length === 0) {
            errors.push('Available days must be a non-empty array');
        }
        else {
            data.availableDays.forEach((day, index) => {
                if (!isValidDayName(day)) {
                    errors.push(`Day at index ${index} must be a valid day name (Monday, Tuesday, etc.)`);
                }
            });
        }
    }
    if (data.workStartTime !== undefined && !isValidTimeFormat(data.workStartTime)) {
        errors.push('Work start time must be in format "HH:MM AM/PM"');
    }
    if (data.workEndTime !== undefined && !isValidTimeFormat(data.workEndTime)) {
        errors.push('Work end time must be in format "HH:MM AM/PM"');
    }
    // Validate that start time is before end time (if both are provided)
    if (data.workStartTime && data.workEndTime &&
        isValidTimeFormat(data.workStartTime) && isValidTimeFormat(data.workEndTime)) {
        const startTime = new Date(`1970-01-01 ${data.workStartTime}`);
        const endTime = new Date(`1970-01-01 ${data.workEndTime}`);
        if (startTime >= endTime) {
            errors.push('Work start time must be before work end time');
        }
    }
    if (data.isRecurring !== undefined && typeof data.isRecurring !== 'boolean') {
        errors.push('isRecurring must be a boolean value');
    }
    if (data.timezone !== undefined) {
        if (typeof data.timezone !== 'string' || data.timezone.trim().length === 0) {
            errors.push('Timezone must be a non-empty string');
        }
    }
    if (data.specificDate !== undefined) {
        if (typeof data.specificDate !== 'string') {
            errors.push('Specific date must be a string in YYYY-MM-DD format');
        }
        else {
            const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
            if (!dateRegex.test(data.specificDate)) {
                errors.push('Specific date must be in YYYY-MM-DD format');
            }
        }
    }
    return errors;
}
// ============================================================================
// TIME SLOT VALIDATION
// ============================================================================
function validateTimeSlotGenerate(data) {
    const errors = [];
    if (!data.doctorId || typeof data.doctorId !== 'string' || data.doctorId.trim().length === 0) {
        errors.push('Doctor ID is required and must be a non-empty string');
    }
    if (data.slotDurationMinutes !== undefined) {
        if (typeof data.slotDurationMinutes !== 'number' ||
            data.slotDurationMinutes <= 0 || data.slotDurationMinutes > 240) {
            errors.push('Slot duration must be a positive number not exceeding 240 minutes (4 hours)');
        }
    }
    if (data.breakDurationMinutes !== undefined) {
        if (typeof data.breakDurationMinutes !== 'number' || data.breakDurationMinutes < 0) {
            errors.push('Break duration must be a non-negative number');
        }
    }
    return errors;
}
// ============================================================================
// VALIDATION HELPER FUNCTIONS
// ============================================================================
/**
 * Validates data and throws ValidationError if invalid
 */
function validateAndThrow(data, validationFn) {
    const errors = validationFn(data);
    if (errors.length > 0) {
        throw new ValidationError(errors);
    }
}
/**
 * Validates data and returns boolean result
 */
function isValid(data, validationFn) {
    const errors = validationFn(data);
    return errors.length === 0;
}
//# sourceMappingURL=therapist-validation.js.map