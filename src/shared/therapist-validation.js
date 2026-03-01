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
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoidGhlcmFwaXN0LXZhbGlkYXRpb24uanMiLCJzb3VyY2VSb290IjoiIiwic291cmNlcyI6WyJ0aGVyYXBpc3QtdmFsaWRhdGlvbi50cyJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiO0FBQUE7Ozs7O0dBS0c7OztBQXFDSCxvQ0FHQztBQUtELGtDQUdDO0FBS0Qsa0RBR0M7QUFLRCw4Q0FHQztBQUtELHNDQUVDO0FBS0Qsd0NBR0M7QUFLRCwwREFHQztBQU1ELHNFQW9DQztBQUVELHNFQWlEQztBQU1ELGtFQXFDQztBQUVELGtFQXdDQztBQU1ELG9EQTBCQztBQUVELG9EQWdDQztBQU1ELDhFQXlDQztBQUVELDhFQTBDQztBQU1ELDRFQXlEQztBQUVELDRFQXVEQztBQU1ELDREQXFCQztBQVNELDRDQUtDO0FBS0QsMEJBR0M7QUF4akJELCtFQUErRTtBQUMvRSx1QkFBdUI7QUFDdkIsK0VBQStFO0FBRS9FLE1BQWEsZUFBZ0IsU0FBUSxLQUFLO0lBQ3hDLFlBQW1CLE1BQWdCO1FBQ2pDLEtBQUssQ0FBQyxzQkFBc0IsTUFBTSxDQUFDLElBQUksQ0FBQyxJQUFJLENBQUMsRUFBRSxDQUFDLENBQUM7UUFEaEMsV0FBTSxHQUFOLE1BQU0sQ0FBVTtRQUVqQyxJQUFJLENBQUMsSUFBSSxHQUFHLGlCQUFpQixDQUFDO0lBQ2hDLENBQUM7Q0FDRjtBQUxELDBDQUtDO0FBRUQ7O0dBRUc7QUFDSCxTQUFnQixZQUFZLENBQUMsS0FBYTtJQUN4QyxNQUFNLFVBQVUsR0FBRyw0QkFBNEIsQ0FBQztJQUNoRCxPQUFPLFVBQVUsQ0FBQyxJQUFJLENBQUMsS0FBSyxDQUFDLENBQUM7QUFDaEMsQ0FBQztBQUVEOztHQUVHO0FBQ0gsU0FBZ0IsV0FBVyxDQUFDLElBQVk7SUFDdEMsTUFBTSxTQUFTLEdBQUcsNEVBQTRFLENBQUM7SUFDL0YsT0FBTyxTQUFTLENBQUMsSUFBSSxDQUFDLElBQUksQ0FBQyxDQUFDO0FBQzlCLENBQUM7QUFFRDs7R0FFRztBQUNILFNBQWdCLG1CQUFtQixDQUFDLFNBQWlCO0lBQ25ELE1BQU0sSUFBSSxHQUFHLElBQUksSUFBSSxDQUFDLFNBQVMsQ0FBQyxDQUFDO0lBQ2pDLE9BQU8sSUFBSSxZQUFZLElBQUksSUFBSSxDQUFDLEtBQUssQ0FBQyxJQUFJLENBQUMsT0FBTyxFQUFFLENBQUMsSUFBSSxTQUFTLEtBQUssSUFBSSxDQUFDLFdBQVcsRUFBRSxDQUFDO0FBQzVGLENBQUM7QUFFRDs7R0FFRztBQUNILFNBQWdCLGlCQUFpQixDQUFDLElBQVk7SUFDNUMsTUFBTSxTQUFTLEdBQUcsdUNBQXVDLENBQUM7SUFDMUQsT0FBTyxTQUFTLENBQUMsSUFBSSxDQUFDLElBQUksQ0FBQyxDQUFDO0FBQzlCLENBQUM7QUFFRDs7R0FFRztBQUNILFNBQWdCLGFBQWEsQ0FBQyxNQUFjO0lBQzFDLE9BQU8sT0FBTyxNQUFNLEtBQUssUUFBUSxJQUFJLE1BQU0sSUFBSSxDQUFDLElBQUksTUFBTSxJQUFJLENBQUMsQ0FBQztBQUNsRSxDQUFDO0FBRUQ7O0dBRUc7QUFDSCxTQUFnQixjQUFjLENBQUMsR0FBVztJQUN4QyxNQUFNLFNBQVMsR0FBRyxDQUFDLFFBQVEsRUFBRSxTQUFTLEVBQUUsV0FBVyxFQUFFLFVBQVUsRUFBRSxRQUFRLEVBQUUsVUFBVSxFQUFFLFFBQVEsQ0FBQyxDQUFDO0lBQ2pHLE9BQU8sU0FBUyxDQUFDLFFBQVEsQ0FBQyxHQUFHLENBQUMsQ0FBQztBQUNqQyxDQUFDO0FBRUQ7O0dBRUc7QUFDSCxTQUFnQix1QkFBdUIsQ0FBQyxJQUFZO0lBQ2xELE1BQU0sVUFBVSxHQUF1QixDQUFDLE9BQU8sRUFBRSxNQUFNLEVBQUUsT0FBTyxFQUFFLFdBQVcsQ0FBQyxDQUFDO0lBQy9FLE9BQU8sVUFBVSxDQUFDLFFBQVEsQ0FBQyxJQUF3QixDQUFDLENBQUM7QUFDdkQsQ0FBQztBQUVELCtFQUErRTtBQUMvRSwrQkFBK0I7QUFDL0IsK0VBQStFO0FBRS9FLFNBQWdCLDZCQUE2QixDQUFDLElBQVM7SUFDckQsTUFBTSxNQUFNLEdBQWEsRUFBRSxDQUFDO0lBRTVCLDZCQUE2QjtJQUM3QixJQUFJLENBQUMsSUFBSSxDQUFDLElBQUksSUFBSSxPQUFPLElBQUksQ0FBQyxJQUFJLEtBQUssUUFBUSxJQUFJLElBQUksQ0FBQyxJQUFJLENBQUMsSUFBSSxFQUFFLENBQUMsTUFBTSxLQUFLLENBQUMsRUFBRSxDQUFDO1FBQ2pGLE1BQU0sQ0FBQyxJQUFJLENBQUMsaURBQWlELENBQUMsQ0FBQztJQUNqRSxDQUFDO1NBQU0sSUFBSSxJQUFJLENBQUMsSUFBSSxDQUFDLE1BQU0sR0FBRyxHQUFHLEVBQUUsQ0FBQztRQUNsQyxNQUFNLENBQUMsSUFBSSxDQUFDLHFDQUFxQyxDQUFDLENBQUM7SUFDckQsQ0FBQztJQUVELElBQUksQ0FBQyxJQUFJLENBQUMsS0FBSyxJQUFJLE9BQU8sSUFBSSxDQUFDLEtBQUssS0FBSyxRQUFRLElBQUksSUFBSSxDQUFDLEtBQUssQ0FBQyxJQUFJLEVBQUUsQ0FBQyxNQUFNLEtBQUssQ0FBQyxFQUFFLENBQUM7UUFDcEYsTUFBTSxDQUFDLElBQUksQ0FBQyxrREFBa0QsQ0FBQyxDQUFDO0lBQ2xFLENBQUM7U0FBTSxJQUFJLElBQUksQ0FBQyxLQUFLLENBQUMsTUFBTSxHQUFHLEdBQUcsRUFBRSxDQUFDO1FBQ25DLE1BQU0sQ0FBQyxJQUFJLENBQUMsc0NBQXNDLENBQUMsQ0FBQztJQUN0RCxDQUFDO0lBRUQsSUFBSSxDQUFDLElBQUksQ0FBQyxRQUFRLElBQUksT0FBTyxJQUFJLENBQUMsUUFBUSxLQUFLLFFBQVEsSUFBSSxJQUFJLENBQUMsUUFBUSxDQUFDLElBQUksRUFBRSxDQUFDLE1BQU0sS0FBSyxDQUFDLEVBQUUsQ0FBQztRQUM3RixNQUFNLENBQUMsSUFBSSxDQUFDLHFEQUFxRCxDQUFDLENBQUM7SUFDckUsQ0FBQztTQUFNLElBQUksSUFBSSxDQUFDLFFBQVEsQ0FBQyxNQUFNLEdBQUcsR0FBRyxFQUFFLENBQUM7UUFDdEMsTUFBTSxDQUFDLElBQUksQ0FBQyx5Q0FBeUMsQ0FBQyxDQUFDO0lBQ3pELENBQUM7SUFFRCxJQUFJLElBQUksQ0FBQyxNQUFNLEtBQUssU0FBUyxJQUFJLElBQUksQ0FBQyxNQUFNLEtBQUssSUFBSSxJQUFJLENBQUMsYUFBYSxDQUFDLElBQUksQ0FBQyxNQUFNLENBQUMsRUFBRSxDQUFDO1FBQ3JGLE1BQU0sQ0FBQyxJQUFJLENBQUMseURBQXlELENBQUMsQ0FBQztJQUN6RSxDQUFDO0lBRUQsSUFBSSxJQUFJLENBQUMsZUFBZSxLQUFLLFNBQVMsSUFBSSxJQUFJLENBQUMsZUFBZSxLQUFLLElBQUk7UUFDckUsT0FBTyxJQUFJLENBQUMsZUFBZSxLQUFLLFFBQVEsSUFBSSxJQUFJLENBQUMsZUFBZSxHQUFHLENBQUMsSUFBSSxJQUFJLENBQUMsZUFBZSxHQUFHLEdBQUcsRUFBRSxDQUFDO1FBQ3JHLE1BQU0sQ0FBQyxJQUFJLENBQUMsd0VBQXdFLENBQUMsQ0FBQztJQUN4RixDQUFDO0lBRUQsSUFBSSxDQUFDLElBQUksQ0FBQyxTQUFTLElBQUksT0FBTyxJQUFJLENBQUMsU0FBUyxLQUFLLFFBQVEsSUFBSSxJQUFJLENBQUMsU0FBUyxDQUFDLElBQUksRUFBRSxDQUFDLE1BQU0sS0FBSyxDQUFDLEVBQUUsQ0FBQztRQUNoRyxNQUFNLENBQUMsSUFBSSxDQUFDLHVEQUF1RCxDQUFDLENBQUM7SUFDdkUsQ0FBQztJQUVELE9BQU8sTUFBTSxDQUFDO0FBQ2hCLENBQUM7QUFFRCxTQUFnQiw2QkFBNkIsQ0FBQyxJQUFTO0lBQ3JELE1BQU0sTUFBTSxHQUFhLEVBQUUsQ0FBQztJQUU1Qix5REFBeUQ7SUFDekQsSUFBSSxJQUFJLENBQUMsSUFBSSxLQUFLLFNBQVMsRUFBRSxDQUFDO1FBQzVCLElBQUksT0FBTyxJQUFJLENBQUMsSUFBSSxLQUFLLFFBQVEsSUFBSSxJQUFJLENBQUMsSUFBSSxDQUFDLElBQUksRUFBRSxDQUFDLE1BQU0sS0FBSyxDQUFDLEVBQUUsQ0FBQztZQUNuRSxNQUFNLENBQUMsSUFBSSxDQUFDLGlDQUFpQyxDQUFDLENBQUM7UUFDakQsQ0FBQzthQUFNLElBQUksSUFBSSxDQUFDLElBQUksQ0FBQyxNQUFNLEdBQUcsR0FBRyxFQUFFLENBQUM7WUFDbEMsTUFBTSxDQUFDLElBQUksQ0FBQyxxQ0FBcUMsQ0FBQyxDQUFDO1FBQ3JELENBQUM7SUFDSCxDQUFDO0lBRUQsSUFBSSxJQUFJLENBQUMsS0FBSyxLQUFLLFNBQVMsRUFBRSxDQUFDO1FBQzdCLElBQUksT0FBTyxJQUFJLENBQUMsS0FBSyxLQUFLLFFBQVEsSUFBSSxJQUFJLENBQUMsS0FBSyxDQUFDLElBQUksRUFBRSxDQUFDLE1BQU0sS0FBSyxDQUFDLEVBQUUsQ0FBQztZQUNyRSxNQUFNLENBQUMsSUFBSSxDQUFDLGtDQUFrQyxDQUFDLENBQUM7UUFDbEQsQ0FBQzthQUFNLElBQUksSUFBSSxDQUFDLEtBQUssQ0FBQyxNQUFNLEdBQUcsR0FBRyxFQUFFLENBQUM7WUFDbkMsTUFBTSxDQUFDLElBQUksQ0FBQyxzQ0FBc0MsQ0FBQyxDQUFDO1FBQ3RELENBQUM7SUFDSCxDQUFDO0lBRUQsSUFBSSxJQUFJLENBQUMsUUFBUSxLQUFLLFNBQVMsRUFBRSxDQUFDO1FBQ2hDLElBQUksT0FBTyxJQUFJLENBQUMsUUFBUSxLQUFLLFFBQVEsSUFBSSxJQUFJLENBQUMsUUFBUSxDQUFDLElBQUksRUFBRSxDQUFDLE1BQU0sS0FBSyxDQUFDLEVBQUUsQ0FBQztZQUMzRSxNQUFNLENBQUMsSUFBSSxDQUFDLHFDQUFxQyxDQUFDLENBQUM7UUFDckQsQ0FBQzthQUFNLElBQUksSUFBSSxDQUFDLFFBQVEsQ0FBQyxNQUFNLEdBQUcsR0FBRyxFQUFFLENBQUM7WUFDdEMsTUFBTSxDQUFDLElBQUksQ0FBQyx5Q0FBeUMsQ0FBQyxDQUFDO1FBQ3pELENBQUM7SUFDSCxDQUFDO0lBRUQsSUFBSSxJQUFJLENBQUMsTUFBTSxLQUFLLFNBQVMsSUFBSSxDQUFDLGFBQWEsQ0FBQyxJQUFJLENBQUMsTUFBTSxDQUFDLEVBQUUsQ0FBQztRQUM3RCxNQUFNLENBQUMsSUFBSSxDQUFDLHlDQUF5QyxDQUFDLENBQUM7SUFDekQsQ0FBQztJQUVELElBQUksSUFBSSxDQUFDLGVBQWUsS0FBSyxTQUFTLEVBQUUsQ0FBQztRQUN2QyxJQUFJLE9BQU8sSUFBSSxDQUFDLGVBQWUsS0FBSyxRQUFRLElBQUksSUFBSSxDQUFDLGVBQWUsR0FBRyxDQUFDLElBQUksSUFBSSxDQUFDLGVBQWUsR0FBRyxHQUFHLEVBQUUsQ0FBQztZQUN2RyxNQUFNLENBQUMsSUFBSSxDQUFDLHdEQUF3RCxDQUFDLENBQUM7UUFDeEUsQ0FBQztJQUNILENBQUM7SUFFRCxJQUFJLElBQUksQ0FBQyxTQUFTLEtBQUssU0FBUyxFQUFFLENBQUM7UUFDakMsSUFBSSxPQUFPLElBQUksQ0FBQyxTQUFTLEtBQUssUUFBUSxJQUFJLElBQUksQ0FBQyxTQUFTLENBQUMsSUFBSSxFQUFFLENBQUMsTUFBTSxLQUFLLENBQUMsRUFBRSxDQUFDO1lBQzdFLE1BQU0sQ0FBQyxJQUFJLENBQUMsdUNBQXVDLENBQUMsQ0FBQztRQUN2RCxDQUFDO0lBQ0gsQ0FBQztJQUVELElBQUksSUFBSSxDQUFDLFFBQVEsS0FBSyxTQUFTLElBQUksT0FBTyxJQUFJLENBQUMsUUFBUSxLQUFLLFNBQVMsRUFBRSxDQUFDO1FBQ3RFLE1BQU0sQ0FBQyxJQUFJLENBQUMsa0NBQWtDLENBQUMsQ0FBQztJQUNsRCxDQUFDO0lBRUQsT0FBTyxNQUFNLENBQUM7QUFDaEIsQ0FBQztBQUVELCtFQUErRTtBQUMvRSw0QkFBNEI7QUFDNUIsK0VBQStFO0FBRS9FLFNBQWdCLDJCQUEyQixDQUFDLElBQVM7SUFDbkQsTUFBTSxNQUFNLEdBQWEsRUFBRSxDQUFDO0lBRTVCLDZCQUE2QjtJQUM3QixJQUFJLENBQUMsSUFBSSxDQUFDLFFBQVEsSUFBSSxPQUFPLElBQUksQ0FBQyxRQUFRLEtBQUssUUFBUSxJQUFJLElBQUksQ0FBQyxRQUFRLENBQUMsSUFBSSxFQUFFLENBQUMsTUFBTSxLQUFLLENBQUMsRUFBRSxDQUFDO1FBQzdGLE1BQU0sQ0FBQyxJQUFJLENBQUMsc0RBQXNELENBQUMsQ0FBQztJQUN0RSxDQUFDO0lBRUQsSUFBSSxDQUFDLElBQUksQ0FBQyx3QkFBd0IsSUFBSSxPQUFPLElBQUksQ0FBQyx3QkFBd0IsS0FBSyxRQUFRO1FBQ3JGLElBQUksQ0FBQyx3QkFBd0IsQ0FBQyxJQUFJLEVBQUUsQ0FBQyxNQUFNLEtBQUssQ0FBQyxFQUFFLENBQUM7UUFDcEQsTUFBTSxDQUFDLElBQUksQ0FBQyxzRUFBc0UsQ0FBQyxDQUFDO0lBQ3RGLENBQUM7U0FBTSxJQUFJLElBQUksQ0FBQyx3QkFBd0IsQ0FBQyxNQUFNLEdBQUcsR0FBRyxFQUFFLENBQUM7UUFDdEQsTUFBTSxDQUFDLElBQUksQ0FBQywwREFBMEQsQ0FBQyxDQUFDO0lBQzFFLENBQUM7SUFFRCxJQUFJLENBQUMsS0FBSyxDQUFDLE9BQU8sQ0FBQyxJQUFJLENBQUMsV0FBVyxDQUFDLElBQUksSUFBSSxDQUFDLFdBQVcsQ0FBQyxNQUFNLEtBQUssQ0FBQyxFQUFFLENBQUM7UUFDdEUsTUFBTSxDQUFDLElBQUksQ0FBQyx1REFBdUQsQ0FBQyxDQUFDO0lBQ3ZFLENBQUM7U0FBTSxDQUFDO1FBQ04sSUFBSSxDQUFDLFdBQVcsQ0FBQyxPQUFPLENBQUMsQ0FBQyxTQUFjLEVBQUUsS0FBYSxFQUFFLEVBQUU7WUFDekQsSUFBSSxPQUFPLFNBQVMsS0FBSyxRQUFRLElBQUksU0FBUyxDQUFDLElBQUksRUFBRSxDQUFDLE1BQU0sS0FBSyxDQUFDLEVBQUUsQ0FBQztnQkFDbkUsTUFBTSxDQUFDLElBQUksQ0FBQyxzQkFBc0IsS0FBSyw2QkFBNkIsQ0FBQyxDQUFDO1lBQ3hFLENBQUM7UUFDSCxDQUFDLENBQUMsQ0FBQztJQUNMLENBQUM7SUFFRCxJQUFJLENBQUMsSUFBSSxDQUFDLEdBQUcsSUFBSSxPQUFPLElBQUksQ0FBQyxHQUFHLEtBQUssUUFBUSxJQUFJLElBQUksQ0FBQyxHQUFHLENBQUMsSUFBSSxFQUFFLENBQUMsTUFBTSxLQUFLLENBQUMsRUFBRSxDQUFDO1FBQzlFLE1BQU0sQ0FBQyxJQUFJLENBQUMsZ0RBQWdELENBQUMsQ0FBQztJQUNoRSxDQUFDO1NBQU0sSUFBSSxJQUFJLENBQUMsR0FBRyxDQUFDLE1BQU0sR0FBRyxJQUFJLEVBQUUsQ0FBQztRQUNsQyxNQUFNLENBQUMsSUFBSSxDQUFDLHFDQUFxQyxDQUFDLENBQUM7SUFDckQsQ0FBQztJQUVELElBQUksQ0FBQyxJQUFJLENBQUMsZ0JBQWdCLElBQUksT0FBTyxJQUFJLENBQUMsZ0JBQWdCLEtBQUssUUFBUTtRQUNyRSxJQUFJLENBQUMsZ0JBQWdCLENBQUMsSUFBSSxFQUFFLENBQUMsTUFBTSxLQUFLLENBQUMsRUFBRSxDQUFDO1FBQzVDLE1BQU0sQ0FBQyxJQUFJLENBQUMsK0RBQStELENBQUMsQ0FBQztJQUMvRSxDQUFDO0lBRUQsT0FBTyxNQUFNLENBQUM7QUFDaEIsQ0FBQztBQUVELFNBQWdCLDJCQUEyQixDQUFDLElBQVM7SUFDbkQsTUFBTSxNQUFNLEdBQWEsRUFBRSxDQUFDO0lBRTVCLHlEQUF5RDtJQUN6RCxJQUFJLElBQUksQ0FBQyx3QkFBd0IsS0FBSyxTQUFTLEVBQUUsQ0FBQztRQUNoRCxJQUFJLE9BQU8sSUFBSSxDQUFDLHdCQUF3QixLQUFLLFFBQVE7WUFDbkQsSUFBSSxDQUFDLHdCQUF3QixDQUFDLElBQUksRUFBRSxDQUFDLE1BQU0sS0FBSyxDQUFDLEVBQUUsQ0FBQztZQUNwRCxNQUFNLENBQUMsSUFBSSxDQUFDLHNEQUFzRCxDQUFDLENBQUM7UUFDdEUsQ0FBQzthQUFNLElBQUksSUFBSSxDQUFDLHdCQUF3QixDQUFDLE1BQU0sR0FBRyxHQUFHLEVBQUUsQ0FBQztZQUN0RCxNQUFNLENBQUMsSUFBSSxDQUFDLDBEQUEwRCxDQUFDLENBQUM7UUFDMUUsQ0FBQztJQUNILENBQUM7SUFFRCxJQUFJLElBQUksQ0FBQyxXQUFXLEtBQUssU0FBUyxFQUFFLENBQUM7UUFDbkMsSUFBSSxDQUFDLEtBQUssQ0FBQyxPQUFPLENBQUMsSUFBSSxDQUFDLFdBQVcsQ0FBQyxJQUFJLElBQUksQ0FBQyxXQUFXLENBQUMsTUFBTSxLQUFLLENBQUMsRUFBRSxDQUFDO1lBQ3RFLE1BQU0sQ0FBQyxJQUFJLENBQUMsdUNBQXVDLENBQUMsQ0FBQztRQUN2RCxDQUFDO2FBQU0sQ0FBQztZQUNOLElBQUksQ0FBQyxXQUFXLENBQUMsT0FBTyxDQUFDLENBQUMsU0FBYyxFQUFFLEtBQWEsRUFBRSxFQUFFO2dCQUN6RCxJQUFJLE9BQU8sU0FBUyxLQUFLLFFBQVEsSUFBSSxTQUFTLENBQUMsSUFBSSxFQUFFLENBQUMsTUFBTSxLQUFLLENBQUMsRUFBRSxDQUFDO29CQUNuRSxNQUFNLENBQUMsSUFBSSxDQUFDLHNCQUFzQixLQUFLLDZCQUE2QixDQUFDLENBQUM7Z0JBQ3hFLENBQUM7WUFDSCxDQUFDLENBQUMsQ0FBQztRQUNMLENBQUM7SUFDSCxDQUFDO0lBRUQsSUFBSSxJQUFJLENBQUMsR0FBRyxLQUFLLFNBQVMsRUFBRSxDQUFDO1FBQzNCLElBQUksT0FBTyxJQUFJLENBQUMsR0FBRyxLQUFLLFFBQVEsSUFBSSxJQUFJLENBQUMsR0FBRyxDQUFDLElBQUksRUFBRSxDQUFDLE1BQU0sS0FBSyxDQUFDLEVBQUUsQ0FBQztZQUNqRSxNQUFNLENBQUMsSUFBSSxDQUFDLGdDQUFnQyxDQUFDLENBQUM7UUFDaEQsQ0FBQzthQUFNLElBQUksSUFBSSxDQUFDLEdBQUcsQ0FBQyxNQUFNLEdBQUcsSUFBSSxFQUFFLENBQUM7WUFDbEMsTUFBTSxDQUFDLElBQUksQ0FBQyxxQ0FBcUMsQ0FBQyxDQUFDO1FBQ3JELENBQUM7SUFDSCxDQUFDO0lBRUQsSUFBSSxJQUFJLENBQUMsZ0JBQWdCLEtBQUssU0FBUyxFQUFFLENBQUM7UUFDeEMsSUFBSSxPQUFPLElBQUksQ0FBQyxnQkFBZ0IsS0FBSyxRQUFRLElBQUksSUFBSSxDQUFDLGdCQUFnQixDQUFDLElBQUksRUFBRSxDQUFDLE1BQU0sS0FBSyxDQUFDLEVBQUUsQ0FBQztZQUMzRixNQUFNLENBQUMsSUFBSSxDQUFDLCtDQUErQyxDQUFDLENBQUM7UUFDL0QsQ0FBQztJQUNILENBQUM7SUFFRCxPQUFPLE1BQU0sQ0FBQztBQUNoQixDQUFDO0FBRUQsK0VBQStFO0FBQy9FLG9CQUFvQjtBQUNwQiwrRUFBK0U7QUFFL0UsU0FBZ0Isb0JBQW9CLENBQUMsSUFBUztJQUM1QyxNQUFNLE1BQU0sR0FBYSxFQUFFLENBQUM7SUFFNUIsSUFBSSxDQUFDLElBQUksQ0FBQyxZQUFZLElBQUksT0FBTyxJQUFJLENBQUMsWUFBWSxLQUFLLFFBQVEsSUFBSSxJQUFJLENBQUMsWUFBWSxDQUFDLElBQUksRUFBRSxDQUFDLE1BQU0sS0FBSyxDQUFDLEVBQUUsQ0FBQztRQUN6RyxNQUFNLENBQUMsSUFBSSxDQUFDLDBEQUEwRCxDQUFDLENBQUM7SUFDMUUsQ0FBQztTQUFNLElBQUksSUFBSSxDQUFDLFlBQVksQ0FBQyxNQUFNLEdBQUcsR0FBRyxFQUFFLENBQUM7UUFDMUMsTUFBTSxDQUFDLElBQUksQ0FBQyw4Q0FBOEMsQ0FBQyxDQUFDO0lBQzlELENBQUM7SUFFRCw2QkFBNkI7SUFDN0IsSUFBSSxJQUFJLENBQUMsaUJBQWlCLEtBQUssU0FBUyxJQUFJLENBQUMsT0FBTyxJQUFJLENBQUMsaUJBQWlCLEtBQUssUUFBUSxJQUFJLElBQUksQ0FBQyxpQkFBaUIsQ0FBQyxJQUFJLEVBQUUsQ0FBQyxNQUFNLEtBQUssQ0FBQyxDQUFDLEVBQUUsQ0FBQztRQUN2SSxNQUFNLENBQUMsSUFBSSxDQUFDLDhEQUE4RCxDQUFDLENBQUM7SUFDOUUsQ0FBQztJQUVELElBQUksSUFBSSxDQUFDLE1BQU0sS0FBSyxTQUFTLElBQUksSUFBSSxDQUFDLE1BQU0sS0FBSyxJQUFJO1FBQ25ELE9BQU8sSUFBSSxDQUFDLE1BQU0sS0FBSyxRQUFRLElBQUksSUFBSSxDQUFDLE1BQU0sR0FBRyxDQUFDLElBQUksSUFBSSxDQUFDLE1BQU0sR0FBRyxDQUFDLEVBQUUsQ0FBQztRQUN4RSxNQUFNLENBQUMsSUFBSSxDQUFDLHlEQUF5RCxDQUFDLENBQUM7SUFDekUsQ0FBQztJQUVELElBQUksQ0FBQyxJQUFJLENBQUMsT0FBTyxJQUFJLE9BQU8sSUFBSSxDQUFDLE9BQU8sS0FBSyxRQUFRLElBQUksSUFBSSxDQUFDLE9BQU8sQ0FBQyxJQUFJLEVBQUUsQ0FBQyxNQUFNLEtBQUssQ0FBQyxFQUFFLENBQUM7UUFDMUYsTUFBTSxDQUFDLElBQUksQ0FBQyxvREFBb0QsQ0FBQyxDQUFDO0lBQ3BFLENBQUM7U0FBTSxJQUFJLElBQUksQ0FBQyxPQUFPLENBQUMsTUFBTSxHQUFHLElBQUksRUFBRSxDQUFDO1FBQ3RDLE1BQU0sQ0FBQyxJQUFJLENBQUMseUNBQXlDLENBQUMsQ0FBQztJQUN6RCxDQUFDO0lBRUQsT0FBTyxNQUFNLENBQUM7QUFDaEIsQ0FBQztBQUVELFNBQWdCLG9CQUFvQixDQUFDLElBQVM7SUFDNUMsTUFBTSxNQUFNLEdBQWEsRUFBRSxDQUFDO0lBRTVCLElBQUksSUFBSSxDQUFDLFlBQVksS0FBSyxTQUFTLEVBQUUsQ0FBQztRQUNwQyxJQUFJLE9BQU8sSUFBSSxDQUFDLFlBQVksS0FBSyxRQUFRLElBQUksSUFBSSxDQUFDLFlBQVksQ0FBQyxJQUFJLEVBQUUsQ0FBQyxNQUFNLEtBQUssQ0FBQyxFQUFFLENBQUM7WUFDbkYsTUFBTSxDQUFDLElBQUksQ0FBQywwQ0FBMEMsQ0FBQyxDQUFDO1FBQzFELENBQUM7YUFBTSxJQUFJLElBQUksQ0FBQyxZQUFZLENBQUMsTUFBTSxHQUFHLEdBQUcsRUFBRSxDQUFDO1lBQzFDLE1BQU0sQ0FBQyxJQUFJLENBQUMsOENBQThDLENBQUMsQ0FBQztRQUM5RCxDQUFDO0lBQ0gsQ0FBQztJQUVELElBQUksSUFBSSxDQUFDLGlCQUFpQixLQUFLLFNBQVMsRUFBRSxDQUFDO1FBQ3pDLElBQUksT0FBTyxJQUFJLENBQUMsaUJBQWlCLEtBQUssUUFBUSxJQUFJLElBQUksQ0FBQyxpQkFBaUIsQ0FBQyxJQUFJLEVBQUUsQ0FBQyxNQUFNLEtBQUssQ0FBQyxFQUFFLENBQUM7WUFDN0YsTUFBTSxDQUFDLElBQUksQ0FBQyxnREFBZ0QsQ0FBQyxDQUFDO1FBQ2hFLENBQUM7SUFDSCxDQUFDO0lBRUQsSUFBSSxJQUFJLENBQUMsTUFBTSxLQUFLLFNBQVMsRUFBRSxDQUFDO1FBQzlCLElBQUksT0FBTyxJQUFJLENBQUMsTUFBTSxLQUFLLFFBQVEsSUFBSSxJQUFJLENBQUMsTUFBTSxHQUFHLENBQUMsSUFBSSxJQUFJLENBQUMsTUFBTSxHQUFHLENBQUMsRUFBRSxDQUFDO1lBQzFFLE1BQU0sQ0FBQyxJQUFJLENBQUMseUNBQXlDLENBQUMsQ0FBQztRQUN6RCxDQUFDO0lBQ0gsQ0FBQztJQUVELElBQUksSUFBSSxDQUFDLE9BQU8sS0FBSyxTQUFTLEVBQUUsQ0FBQztRQUMvQixJQUFJLE9BQU8sSUFBSSxDQUFDLE9BQU8sS0FBSyxRQUFRLElBQUksSUFBSSxDQUFDLE9BQU8sQ0FBQyxJQUFJLEVBQUUsQ0FBQyxNQUFNLEtBQUssQ0FBQyxFQUFFLENBQUM7WUFDekUsTUFBTSxDQUFDLElBQUksQ0FBQyxvQ0FBb0MsQ0FBQyxDQUFDO1FBQ3BELENBQUM7YUFBTSxJQUFJLElBQUksQ0FBQyxPQUFPLENBQUMsTUFBTSxHQUFHLElBQUksRUFBRSxDQUFDO1lBQ3RDLE1BQU0sQ0FBQyxJQUFJLENBQUMseUNBQXlDLENBQUMsQ0FBQztRQUN6RCxDQUFDO0lBQ0gsQ0FBQztJQUVELE9BQU8sTUFBTSxDQUFDO0FBQ2hCLENBQUM7QUFFRCwrRUFBK0U7QUFDL0Usa0NBQWtDO0FBQ2xDLCtFQUErRTtBQUUvRSxTQUFnQixpQ0FBaUMsQ0FBQyxJQUFTO0lBQ3pELE1BQU0sTUFBTSxHQUFhLEVBQUUsQ0FBQztJQUU1QixJQUFJLENBQUMsSUFBSSxDQUFDLFFBQVEsSUFBSSxPQUFPLElBQUksQ0FBQyxRQUFRLEtBQUssUUFBUSxJQUFJLElBQUksQ0FBQyxRQUFRLENBQUMsSUFBSSxFQUFFLENBQUMsTUFBTSxLQUFLLENBQUMsRUFBRSxDQUFDO1FBQzdGLE1BQU0sQ0FBQyxJQUFJLENBQUMsc0RBQXNELENBQUMsQ0FBQztJQUN0RSxDQUFDO0lBRUQsSUFBSSxDQUFDLElBQUksQ0FBQyxJQUFJLElBQUksQ0FBQyx1QkFBdUIsQ0FBQyxJQUFJLENBQUMsSUFBSSxDQUFDLEVBQUUsQ0FBQztRQUN0RCxNQUFNLENBQUMsSUFBSSxDQUFDLG9FQUFvRSxDQUFDLENBQUM7SUFDcEYsQ0FBQztJQUVELElBQUksSUFBSSxDQUFDLFlBQVksS0FBSyxTQUFTLElBQUksSUFBSSxDQUFDLFlBQVksS0FBSyxJQUFJO1FBQy9ELE9BQU8sSUFBSSxDQUFDLFlBQVksS0FBSyxRQUFRLElBQUksSUFBSSxDQUFDLFlBQVksR0FBRyxDQUFDLEVBQUUsQ0FBQztRQUNqRSxNQUFNLENBQUMsSUFBSSxDQUFDLDhEQUE4RCxDQUFDLENBQUM7SUFDOUUsQ0FBQztJQUVELElBQUksQ0FBQyxJQUFJLENBQUMsUUFBUSxJQUFJLE9BQU8sSUFBSSxDQUFDLFFBQVEsS0FBSyxRQUFRLElBQUksSUFBSSxDQUFDLFFBQVEsQ0FBQyxJQUFJLEVBQUUsQ0FBQyxNQUFNLEtBQUssQ0FBQyxFQUFFLENBQUM7UUFDN0YsTUFBTSxDQUFDLElBQUksQ0FBQyxzREFBc0QsQ0FBQyxDQUFDO0lBQ3RFLENBQUM7SUFFRCxJQUFJLENBQUMsSUFBSSxDQUFDLFdBQVcsSUFBSSxPQUFPLElBQUksQ0FBQyxXQUFXLEtBQUssUUFBUSxJQUFJLElBQUksQ0FBQyxXQUFXLENBQUMsSUFBSSxFQUFFLENBQUMsTUFBTSxLQUFLLENBQUMsRUFBRSxDQUFDO1FBQ3RHLE1BQU0sQ0FBQyxJQUFJLENBQUMseURBQXlELENBQUMsQ0FBQztJQUN6RSxDQUFDO1NBQU0sSUFBSSxJQUFJLENBQUMsV0FBVyxDQUFDLE1BQU0sR0FBRyxHQUFHLEVBQUUsQ0FBQztRQUN6QyxNQUFNLENBQUMsSUFBSSxDQUFDLDZDQUE2QyxDQUFDLENBQUM7SUFDN0QsQ0FBQztJQUVELElBQUksSUFBSSxDQUFDLFdBQVcsS0FBSyxTQUFTLEVBQUUsQ0FBQztRQUNuQyxJQUFJLE9BQU8sSUFBSSxDQUFDLFdBQVcsS0FBSyxRQUFRLEVBQUUsQ0FBQztZQUN6QyxNQUFNLENBQUMsSUFBSSxDQUFDLDhCQUE4QixDQUFDLENBQUM7UUFDOUMsQ0FBQzthQUFNLElBQUksSUFBSSxDQUFDLFdBQVcsQ0FBQyxNQUFNLEdBQUcsR0FBRyxFQUFFLENBQUM7WUFDekMsTUFBTSxDQUFDLElBQUksQ0FBQyw0Q0FBNEMsQ0FBQyxDQUFDO1FBQzVELENBQUM7SUFDSCxDQUFDO0lBRUQsSUFBSSxJQUFJLENBQUMsUUFBUSxLQUFLLFNBQVMsRUFBRSxDQUFDO1FBQ2hDLElBQUksT0FBTyxJQUFJLENBQUMsUUFBUSxLQUFLLFFBQVEsSUFBSSxJQUFJLENBQUMsUUFBUSxJQUFJLENBQUMsSUFBSSxJQUFJLENBQUMsUUFBUSxHQUFHLEdBQUcsRUFBRSxDQUFDO1lBQ25GLE1BQU0sQ0FBQyxJQUFJLENBQUMsd0VBQXdFLENBQUMsQ0FBQztRQUN4RixDQUFDO0lBQ0gsQ0FBQztJQUVELE9BQU8sTUFBTSxDQUFDO0FBQ2hCLENBQUM7QUFFRCxTQUFnQixpQ0FBaUMsQ0FBQyxJQUFTO0lBQ3pELE1BQU0sTUFBTSxHQUFhLEVBQUUsQ0FBQztJQUU1QixJQUFJLElBQUksQ0FBQyxZQUFZLEtBQUssU0FBUyxFQUFFLENBQUM7UUFDcEMsSUFBSSxPQUFPLElBQUksQ0FBQyxZQUFZLEtBQUssUUFBUSxJQUFJLElBQUksQ0FBQyxZQUFZLEdBQUcsQ0FBQyxFQUFFLENBQUM7WUFDbkUsTUFBTSxDQUFDLElBQUksQ0FBQyw4Q0FBOEMsQ0FBQyxDQUFDO1FBQzlELENBQUM7SUFDSCxDQUFDO0lBRUQsSUFBSSxJQUFJLENBQUMsU0FBUyxLQUFLLFNBQVMsSUFBSSxPQUFPLElBQUksQ0FBQyxTQUFTLEtBQUssU0FBUyxFQUFFLENBQUM7UUFDeEUsTUFBTSxDQUFDLElBQUksQ0FBQyxtQ0FBbUMsQ0FBQyxDQUFDO0lBQ25ELENBQUM7SUFFRCxJQUFJLElBQUksQ0FBQyxRQUFRLEtBQUssU0FBUyxFQUFFLENBQUM7UUFDaEMsSUFBSSxPQUFPLElBQUksQ0FBQyxRQUFRLEtBQUssUUFBUSxJQUFJLElBQUksQ0FBQyxRQUFRLENBQUMsSUFBSSxFQUFFLENBQUMsTUFBTSxLQUFLLENBQUMsRUFBRSxDQUFDO1lBQzNFLE1BQU0sQ0FBQyxJQUFJLENBQUMsc0NBQXNDLENBQUMsQ0FBQztRQUN0RCxDQUFDO0lBQ0gsQ0FBQztJQUVELElBQUksSUFBSSxDQUFDLFdBQVcsS0FBSyxTQUFTLEVBQUUsQ0FBQztRQUNuQyxJQUFJLE9BQU8sSUFBSSxDQUFDLFdBQVcsS0FBSyxRQUFRLElBQUksSUFBSSxDQUFDLFdBQVcsQ0FBQyxJQUFJLEVBQUUsQ0FBQyxNQUFNLEtBQUssQ0FBQyxFQUFFLENBQUM7WUFDakYsTUFBTSxDQUFDLElBQUksQ0FBQyx5Q0FBeUMsQ0FBQyxDQUFDO1FBQ3pELENBQUM7YUFBTSxJQUFJLElBQUksQ0FBQyxXQUFXLENBQUMsTUFBTSxHQUFHLEdBQUcsRUFBRSxDQUFDO1lBQ3pDLE1BQU0sQ0FBQyxJQUFJLENBQUMsNkNBQTZDLENBQUMsQ0FBQztRQUM3RCxDQUFDO0lBQ0gsQ0FBQztJQUVELElBQUksSUFBSSxDQUFDLFdBQVcsS0FBSyxTQUFTLEVBQUUsQ0FBQztRQUNuQyxJQUFJLE9BQU8sSUFBSSxDQUFDLFdBQVcsS0FBSyxRQUFRLEVBQUUsQ0FBQztZQUN6QyxNQUFNLENBQUMsSUFBSSxDQUFDLDhCQUE4QixDQUFDLENBQUM7UUFDOUMsQ0FBQzthQUFNLElBQUksSUFBSSxDQUFDLFdBQVcsQ0FBQyxNQUFNLEdBQUcsR0FBRyxFQUFFLENBQUM7WUFDekMsTUFBTSxDQUFDLElBQUksQ0FBQyw0Q0FBNEMsQ0FBQyxDQUFDO1FBQzVELENBQUM7SUFDSCxDQUFDO0lBRUQsSUFBSSxJQUFJLENBQUMsUUFBUSxLQUFLLFNBQVMsRUFBRSxDQUFDO1FBQ2hDLElBQUksT0FBTyxJQUFJLENBQUMsUUFBUSxLQUFLLFFBQVEsSUFBSSxJQUFJLENBQUMsUUFBUSxJQUFJLENBQUMsSUFBSSxJQUFJLENBQUMsUUFBUSxHQUFHLEdBQUcsRUFBRSxDQUFDO1lBQ25GLE1BQU0sQ0FBQyxJQUFJLENBQUMsd0VBQXdFLENBQUMsQ0FBQztRQUN4RixDQUFDO0lBQ0gsQ0FBQztJQUVELE9BQU8sTUFBTSxDQUFDO0FBQ2hCLENBQUM7QUFFRCwrRUFBK0U7QUFDL0UsaUNBQWlDO0FBQ2pDLCtFQUErRTtBQUUvRSxTQUFnQixnQ0FBZ0MsQ0FBQyxJQUFTO0lBQ3hELE1BQU0sTUFBTSxHQUFhLEVBQUUsQ0FBQztJQUU1QixJQUFJLENBQUMsSUFBSSxDQUFDLFFBQVEsSUFBSSxPQUFPLElBQUksQ0FBQyxRQUFRLEtBQUssUUFBUSxJQUFJLElBQUksQ0FBQyxRQUFRLENBQUMsSUFBSSxFQUFFLENBQUMsTUFBTSxLQUFLLENBQUMsRUFBRSxDQUFDO1FBQzdGLE1BQU0sQ0FBQyxJQUFJLENBQUMsc0RBQXNELENBQUMsQ0FBQztJQUN0RSxDQUFDO0lBRUQsSUFBSSxDQUFDLEtBQUssQ0FBQyxPQUFPLENBQUMsSUFBSSxDQUFDLGFBQWEsQ0FBQyxJQUFJLElBQUksQ0FBQyxhQUFhLENBQUMsTUFBTSxLQUFLLENBQUMsRUFBRSxDQUFDO1FBQzFFLE1BQU0sQ0FBQyxJQUFJLENBQUMsMERBQTBELENBQUMsQ0FBQztJQUMxRSxDQUFDO1NBQU0sQ0FBQztRQUNOLElBQUksQ0FBQyxhQUFhLENBQUMsT0FBTyxDQUFDLENBQUMsR0FBUSxFQUFFLEtBQWEsRUFBRSxFQUFFO1lBQ3JELElBQUksQ0FBQyxjQUFjLENBQUMsR0FBRyxDQUFDLEVBQUUsQ0FBQztnQkFDekIsTUFBTSxDQUFDLElBQUksQ0FBQyxnQkFBZ0IsS0FBSyxtREFBbUQsQ0FBQyxDQUFDO1lBQ3hGLENBQUM7UUFDSCxDQUFDLENBQUMsQ0FBQztJQUNMLENBQUM7SUFFRCxJQUFJLENBQUMsSUFBSSxDQUFDLGFBQWEsSUFBSSxDQUFDLGlCQUFpQixDQUFDLElBQUksQ0FBQyxhQUFhLENBQUMsRUFBRSxDQUFDO1FBQ2xFLE1BQU0sQ0FBQyxJQUFJLENBQUMsaUVBQWlFLENBQUMsQ0FBQztJQUNqRixDQUFDO0lBRUQsSUFBSSxDQUFDLElBQUksQ0FBQyxXQUFXLElBQUksQ0FBQyxpQkFBaUIsQ0FBQyxJQUFJLENBQUMsV0FBVyxDQUFDLEVBQUUsQ0FBQztRQUM5RCxNQUFNLENBQUMsSUFBSSxDQUFDLCtEQUErRCxDQUFDLENBQUM7SUFDL0UsQ0FBQztJQUVELDhDQUE4QztJQUM5QyxJQUFJLElBQUksQ0FBQyxhQUFhLElBQUksSUFBSSxDQUFDLFdBQVc7UUFDeEMsaUJBQWlCLENBQUMsSUFBSSxDQUFDLGFBQWEsQ0FBQyxJQUFJLGlCQUFpQixDQUFDLElBQUksQ0FBQyxXQUFXLENBQUMsRUFBRSxDQUFDO1FBQy9FLE1BQU0sU0FBUyxHQUFHLElBQUksSUFBSSxDQUFDLGNBQWMsSUFBSSxDQUFDLGFBQWEsRUFBRSxDQUFDLENBQUM7UUFDL0QsTUFBTSxPQUFPLEdBQUcsSUFBSSxJQUFJLENBQUMsY0FBYyxJQUFJLENBQUMsV0FBVyxFQUFFLENBQUMsQ0FBQztRQUMzRCxJQUFJLFNBQVMsSUFBSSxPQUFPLEVBQUUsQ0FBQztZQUN6QixNQUFNLENBQUMsSUFBSSxDQUFDLDhDQUE4QyxDQUFDLENBQUM7UUFDOUQsQ0FBQztJQUNILENBQUM7SUFFRCxJQUFJLElBQUksQ0FBQyxXQUFXLEtBQUssU0FBUyxJQUFJLElBQUksQ0FBQyxXQUFXLEtBQUssSUFBSSxJQUFJLE9BQU8sSUFBSSxDQUFDLFdBQVcsS0FBSyxTQUFTLEVBQUUsQ0FBQztRQUN6RyxNQUFNLENBQUMsSUFBSSxDQUFDLHFEQUFxRCxDQUFDLENBQUM7SUFDckUsQ0FBQztJQUVELElBQUksSUFBSSxDQUFDLFFBQVEsS0FBSyxTQUFTLEVBQUUsQ0FBQztRQUNoQyxJQUFJLE9BQU8sSUFBSSxDQUFDLFFBQVEsS0FBSyxRQUFRLElBQUksSUFBSSxDQUFDLFFBQVEsQ0FBQyxJQUFJLEVBQUUsQ0FBQyxNQUFNLEtBQUssQ0FBQyxFQUFFLENBQUM7WUFDM0UsTUFBTSxDQUFDLElBQUksQ0FBQyxxQ0FBcUMsQ0FBQyxDQUFDO1FBQ3JELENBQUM7SUFDSCxDQUFDO0lBRUQsSUFBSSxJQUFJLENBQUMsWUFBWSxLQUFLLFNBQVMsRUFBRSxDQUFDO1FBQ3BDLElBQUksT0FBTyxJQUFJLENBQUMsWUFBWSxLQUFLLFFBQVEsRUFBRSxDQUFDO1lBQzFDLE1BQU0sQ0FBQyxJQUFJLENBQUMscURBQXFELENBQUMsQ0FBQztRQUNyRSxDQUFDO2FBQU0sQ0FBQztZQUNOLE1BQU0sU0FBUyxHQUFHLHFCQUFxQixDQUFDO1lBQ3hDLElBQUksQ0FBQyxTQUFTLENBQUMsSUFBSSxDQUFDLElBQUksQ0FBQyxZQUFZLENBQUMsRUFBRSxDQUFDO2dCQUN2QyxNQUFNLENBQUMsSUFBSSxDQUFDLDRDQUE0QyxDQUFDLENBQUM7WUFDNUQsQ0FBQztRQUNILENBQUM7SUFDSCxDQUFDO0lBRUQsT0FBTyxNQUFNLENBQUM7QUFDaEIsQ0FBQztBQUVELFNBQWdCLGdDQUFnQyxDQUFDLElBQVM7SUFDeEQsTUFBTSxNQUFNLEdBQWEsRUFBRSxDQUFDO0lBRTVCLElBQUksSUFBSSxDQUFDLGFBQWEsS0FBSyxTQUFTLEVBQUUsQ0FBQztRQUNyQyxJQUFJLENBQUMsS0FBSyxDQUFDLE9BQU8sQ0FBQyxJQUFJLENBQUMsYUFBYSxDQUFDLElBQUksSUFBSSxDQUFDLGFBQWEsQ0FBQyxNQUFNLEtBQUssQ0FBQyxFQUFFLENBQUM7WUFDMUUsTUFBTSxDQUFDLElBQUksQ0FBQywwQ0FBMEMsQ0FBQyxDQUFDO1FBQzFELENBQUM7YUFBTSxDQUFDO1lBQ04sSUFBSSxDQUFDLGFBQWEsQ0FBQyxPQUFPLENBQUMsQ0FBQyxHQUFRLEVBQUUsS0FBYSxFQUFFLEVBQUU7Z0JBQ3JELElBQUksQ0FBQyxjQUFjLENBQUMsR0FBRyxDQUFDLEVBQUUsQ0FBQztvQkFDekIsTUFBTSxDQUFDLElBQUksQ0FBQyxnQkFBZ0IsS0FBSyxtREFBbUQsQ0FBQyxDQUFDO2dCQUN4RixDQUFDO1lBQ0gsQ0FBQyxDQUFDLENBQUM7UUFDTCxDQUFDO0lBQ0gsQ0FBQztJQUVELElBQUksSUFBSSxDQUFDLGFBQWEsS0FBSyxTQUFTLElBQUksQ0FBQyxpQkFBaUIsQ0FBQyxJQUFJLENBQUMsYUFBYSxDQUFDLEVBQUUsQ0FBQztRQUMvRSxNQUFNLENBQUMsSUFBSSxDQUFDLGlEQUFpRCxDQUFDLENBQUM7SUFDakUsQ0FBQztJQUVELElBQUksSUFBSSxDQUFDLFdBQVcsS0FBSyxTQUFTLElBQUksQ0FBQyxpQkFBaUIsQ0FBQyxJQUFJLENBQUMsV0FBVyxDQUFDLEVBQUUsQ0FBQztRQUMzRSxNQUFNLENBQUMsSUFBSSxDQUFDLCtDQUErQyxDQUFDLENBQUM7SUFDL0QsQ0FBQztJQUVELHFFQUFxRTtJQUNyRSxJQUFJLElBQUksQ0FBQyxhQUFhLElBQUksSUFBSSxDQUFDLFdBQVc7UUFDeEMsaUJBQWlCLENBQUMsSUFBSSxDQUFDLGFBQWEsQ0FBQyxJQUFJLGlCQUFpQixDQUFDLElBQUksQ0FBQyxXQUFXLENBQUMsRUFBRSxDQUFDO1FBQy9FLE1BQU0sU0FBUyxHQUFHLElBQUksSUFBSSxDQUFDLGNBQWMsSUFBSSxDQUFDLGFBQWEsRUFBRSxDQUFDLENBQUM7UUFDL0QsTUFBTSxPQUFPLEdBQUcsSUFBSSxJQUFJLENBQUMsY0FBYyxJQUFJLENBQUMsV0FBVyxFQUFFLENBQUMsQ0FBQztRQUMzRCxJQUFJLFNBQVMsSUFBSSxPQUFPLEVBQUUsQ0FBQztZQUN6QixNQUFNLENBQUMsSUFBSSxDQUFDLDhDQUE4QyxDQUFDLENBQUM7UUFDOUQsQ0FBQztJQUNILENBQUM7SUFFRCxJQUFJLElBQUksQ0FBQyxXQUFXLEtBQUssU0FBUyxJQUFJLE9BQU8sSUFBSSxDQUFDLFdBQVcsS0FBSyxTQUFTLEVBQUUsQ0FBQztRQUM1RSxNQUFNLENBQUMsSUFBSSxDQUFDLHFDQUFxQyxDQUFDLENBQUM7SUFDckQsQ0FBQztJQUVELElBQUksSUFBSSxDQUFDLFFBQVEsS0FBSyxTQUFTLEVBQUUsQ0FBQztRQUNoQyxJQUFJLE9BQU8sSUFBSSxDQUFDLFFBQVEsS0FBSyxRQUFRLElBQUksSUFBSSxDQUFDLFFBQVEsQ0FBQyxJQUFJLEVBQUUsQ0FBQyxNQUFNLEtBQUssQ0FBQyxFQUFFLENBQUM7WUFDM0UsTUFBTSxDQUFDLElBQUksQ0FBQyxxQ0FBcUMsQ0FBQyxDQUFDO1FBQ3JELENBQUM7SUFDSCxDQUFDO0lBRUQsSUFBSSxJQUFJLENBQUMsWUFBWSxLQUFLLFNBQVMsRUFBRSxDQUFDO1FBQ3BDLElBQUksT0FBTyxJQUFJLENBQUMsWUFBWSxLQUFLLFFBQVEsRUFBRSxDQUFDO1lBQzFDLE1BQU0sQ0FBQyxJQUFJLENBQUMscURBQXFELENBQUMsQ0FBQztRQUNyRSxDQUFDO2FBQU0sQ0FBQztZQUNOLE1BQU0sU0FBUyxHQUFHLHFCQUFxQixDQUFDO1lBQ3hDLElBQUksQ0FBQyxTQUFTLENBQUMsSUFBSSxDQUFDLElBQUksQ0FBQyxZQUFZLENBQUMsRUFBRSxDQUFDO2dCQUN2QyxNQUFNLENBQUMsSUFBSSxDQUFDLDRDQUE0QyxDQUFDLENBQUM7WUFDNUQsQ0FBQztRQUNILENBQUM7SUFDSCxDQUFDO0lBRUQsT0FBTyxNQUFNLENBQUM7QUFDaEIsQ0FBQztBQUVELCtFQUErRTtBQUMvRSx1QkFBdUI7QUFDdkIsK0VBQStFO0FBRS9FLFNBQWdCLHdCQUF3QixDQUFDLElBQVM7SUFDaEQsTUFBTSxNQUFNLEdBQWEsRUFBRSxDQUFDO0lBRTVCLElBQUksQ0FBQyxJQUFJLENBQUMsUUFBUSxJQUFJLE9BQU8sSUFBSSxDQUFDLFFBQVEsS0FBSyxRQUFRLElBQUksSUFBSSxDQUFDLFFBQVEsQ0FBQyxJQUFJLEVBQUUsQ0FBQyxNQUFNLEtBQUssQ0FBQyxFQUFFLENBQUM7UUFDN0YsTUFBTSxDQUFDLElBQUksQ0FBQyxzREFBc0QsQ0FBQyxDQUFDO0lBQ3RFLENBQUM7SUFFRCxJQUFJLElBQUksQ0FBQyxtQkFBbUIsS0FBSyxTQUFTLEVBQUUsQ0FBQztRQUMzQyxJQUFJLE9BQU8sSUFBSSxDQUFDLG1CQUFtQixLQUFLLFFBQVE7WUFDOUMsSUFBSSxDQUFDLG1CQUFtQixJQUFJLENBQUMsSUFBSSxJQUFJLENBQUMsbUJBQW1CLEdBQUcsR0FBRyxFQUFFLENBQUM7WUFDbEUsTUFBTSxDQUFDLElBQUksQ0FBQyw2RUFBNkUsQ0FBQyxDQUFDO1FBQzdGLENBQUM7SUFDSCxDQUFDO0lBRUQsSUFBSSxJQUFJLENBQUMsb0JBQW9CLEtBQUssU0FBUyxFQUFFLENBQUM7UUFDNUMsSUFBSSxPQUFPLElBQUksQ0FBQyxvQkFBb0IsS0FBSyxRQUFRLElBQUksSUFBSSxDQUFDLG9CQUFvQixHQUFHLENBQUMsRUFBRSxDQUFDO1lBQ25GLE1BQU0sQ0FBQyxJQUFJLENBQUMsOENBQThDLENBQUMsQ0FBQztRQUM5RCxDQUFDO0lBQ0gsQ0FBQztJQUVELE9BQU8sTUFBTSxDQUFDO0FBQ2hCLENBQUM7QUFFRCwrRUFBK0U7QUFDL0UsOEJBQThCO0FBQzlCLCtFQUErRTtBQUUvRTs7R0FFRztBQUNILFNBQWdCLGdCQUFnQixDQUFDLElBQVMsRUFBRSxZQUFxQztJQUMvRSxNQUFNLE1BQU0sR0FBRyxZQUFZLENBQUMsSUFBSSxDQUFDLENBQUM7SUFDbEMsSUFBSSxNQUFNLENBQUMsTUFBTSxHQUFHLENBQUMsRUFBRSxDQUFDO1FBQ3RCLE1BQU0sSUFBSSxlQUFlLENBQUMsTUFBTSxDQUFDLENBQUM7SUFDcEMsQ0FBQztBQUNILENBQUM7QUFFRDs7R0FFRztBQUNILFNBQWdCLE9BQU8sQ0FBQyxJQUFTLEVBQUUsWUFBcUM7SUFDdEUsTUFBTSxNQUFNLEdBQUcsWUFBWSxDQUFDLElBQUksQ0FBQyxDQUFDO0lBQ2xDLE9BQU8sTUFBTSxDQUFDLE1BQU0sS0FBSyxDQUFDLENBQUM7QUFDN0IsQ0FBQyIsInNvdXJjZXNDb250ZW50IjpbIi8qKlxuICogVmFsaWRhdGlvbiBTY2hlbWFzIGZvciBOb3JtYWxpemVkIERvY3RvciBEYXRhIE1vZGVsc1xuICogXG4gKiBUaGlzIGZpbGUgY29udGFpbnMgdmFsaWRhdGlvbiBmdW5jdGlvbnMgYW5kIHNjaGVtYXMgZm9yIGFsbCBkb2N0b3ItcmVsYXRlZCBkYXRhIHR5cGVzLlxuICogRWFjaCB2YWxpZGF0aW9uIGZ1bmN0aW9uIHJldHVybnMgYW4gYXJyYXkgb2YgZXJyb3IgbWVzc2FnZXMsIGVtcHR5IGFycmF5IG1lYW5zIHZhbGlkLlxuICovXG5cbmltcG9ydCB7XG4gIERvY3RvckJhc2ljSW5mbyxcbiAgRG9jdG9yQmFzaWNJbmZvQ3JlYXRlUmVxdWVzdCxcbiAgRG9jdG9yQmFzaWNJbmZvVXBkYXRlUmVxdWVzdCxcbiAgRG9jdG9yUHJvZmlsZSxcbiAgRG9jdG9yUHJvZmlsZUNyZWF0ZVJlcXVlc3QsXG4gIERvY3RvclByb2ZpbGVVcGRhdGVSZXF1ZXN0LFxuICBSZXZpZXcsXG4gIFJldmlld0NyZWF0ZVJlcXVlc3QsXG4gIFJldmlld1VwZGF0ZVJlcXVlc3QsXG4gIENvbnN1bHRhdGlvblNlcnZpY2UsXG4gIENvbnN1bHRhdGlvblNlcnZpY2VDcmVhdGVSZXF1ZXN0LFxuICBDb25zdWx0YXRpb25TZXJ2aWNlVXBkYXRlUmVxdWVzdCxcbiAgQ29uc3VsdGF0aW9uVHlwZSxcbiAgRG9jdG9yQXZhaWxhYmlsaXR5LFxuICBEb2N0b3JBdmFpbGFiaWxpdHlDcmVhdGVSZXF1ZXN0LFxuICBEb2N0b3JBdmFpbGFiaWxpdHlVcGRhdGVSZXF1ZXN0LFxuICBUaW1lU2xvdCxcbiAgVGltZVNsb3RHZW5lcmF0ZVJlcXVlc3Rcbn0gZnJvbSAnLi9kb2N0b3Itc2NoZW1hcyc7XG5cbi8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cbi8vIFZBTElEQVRJT04gVVRJTElUSUVTXG4vLyA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09XG5cbmV4cG9ydCBjbGFzcyBWYWxpZGF0aW9uRXJyb3IgZXh0ZW5kcyBFcnJvciB7XG4gIGNvbnN0cnVjdG9yKHB1YmxpYyBlcnJvcnM6IHN0cmluZ1tdKSB7XG4gICAgc3VwZXIoYFZhbGlkYXRpb24gZmFpbGVkOiAke2Vycm9ycy5qb2luKCcsICcpfWApO1xuICAgIHRoaXMubmFtZSA9ICdWYWxpZGF0aW9uRXJyb3InO1xuICB9XG59XG5cbi8qKlxuICogVmFsaWRhdGVzIGlmIGEgc3RyaW5nIGlzIGEgdmFsaWQgZW1haWwgZm9ybWF0XG4gKi9cbmV4cG9ydCBmdW5jdGlvbiBpc1ZhbGlkRW1haWwoZW1haWw6IHN0cmluZyk6IGJvb2xlYW4ge1xuICBjb25zdCBlbWFpbFJlZ2V4ID0gL15bXlxcc0BdK0BbXlxcc0BdK1xcLlteXFxzQF0rJC87XG4gIHJldHVybiBlbWFpbFJlZ2V4LnRlc3QoZW1haWwpO1xufVxuXG4vKipcbiAqIFZhbGlkYXRlcyBpZiBhIHN0cmluZyBpcyBhIHZhbGlkIFVVSUQgZm9ybWF0XG4gKi9cbmV4cG9ydCBmdW5jdGlvbiBpc1ZhbGlkVVVJRCh1dWlkOiBzdHJpbmcpOiBib29sZWFuIHtcbiAgY29uc3QgdXVpZFJlZ2V4ID0gL15bMC05YS1mXXs4fS1bMC05YS1mXXs0fS1bMS01XVswLTlhLWZdezN9LVs4OWFiXVswLTlhLWZdezN9LVswLTlhLWZdezEyfSQvaTtcbiAgcmV0dXJuIHV1aWRSZWdleC50ZXN0KHV1aWQpO1xufVxuXG4vKipcbiAqIFZhbGlkYXRlcyBpZiBhIHN0cmluZyBpcyBhIHZhbGlkIElTTyB0aW1lc3RhbXBcbiAqL1xuZXhwb3J0IGZ1bmN0aW9uIGlzVmFsaWRJU09UaW1lc3RhbXAodGltZXN0YW1wOiBzdHJpbmcpOiBib29sZWFuIHtcbiAgY29uc3QgZGF0ZSA9IG5ldyBEYXRlKHRpbWVzdGFtcCk7XG4gIHJldHVybiBkYXRlIGluc3RhbmNlb2YgRGF0ZSAmJiAhaXNOYU4oZGF0ZS5nZXRUaW1lKCkpICYmIHRpbWVzdGFtcCA9PT0gZGF0ZS50b0lTT1N0cmluZygpO1xufVxuXG4vKipcbiAqIFZhbGlkYXRlcyBpZiBhIHRpbWUgc3RyaW5nIGlzIGluIHZhbGlkIGZvcm1hdCAoZS5nLiwgXCIwOTowMCBBTVwiLCBcIjA1OjMwIFBNXCIpXG4gKi9cbmV4cG9ydCBmdW5jdGlvbiBpc1ZhbGlkVGltZUZvcm1hdCh0aW1lOiBzdHJpbmcpOiBib29sZWFuIHtcbiAgY29uc3QgdGltZVJlZ2V4ID0gL14oMD9bMS05XXwxWzAtMl0pOlswLTVdWzAtOV0gKEFNfFBNKSQvO1xuICByZXR1cm4gdGltZVJlZ2V4LnRlc3QodGltZSk7XG59XG5cbi8qKlxuICogVmFsaWRhdGVzIGlmIGEgcmF0aW5nIGlzIHdpdGhpbiB2YWxpZCByYW5nZSAoMC01KVxuICovXG5leHBvcnQgZnVuY3Rpb24gaXNWYWxpZFJhdGluZyhyYXRpbmc6IG51bWJlcik6IGJvb2xlYW4ge1xuICByZXR1cm4gdHlwZW9mIHJhdGluZyA9PT0gJ251bWJlcicgJiYgcmF0aW5nID49IDAgJiYgcmF0aW5nIDw9IDU7XG59XG5cbi8qKlxuICogVmFsaWRhdGVzIGlmIGEgZGF5IG5hbWUgaXMgdmFsaWRcbiAqL1xuZXhwb3J0IGZ1bmN0aW9uIGlzVmFsaWREYXlOYW1lKGRheTogc3RyaW5nKTogYm9vbGVhbiB7XG4gIGNvbnN0IHZhbGlkRGF5cyA9IFsnTW9uZGF5JywgJ1R1ZXNkYXknLCAnV2VkbmVzZGF5JywgJ1RodXJzZGF5JywgJ0ZyaWRheScsICdTYXR1cmRheScsICdTdW5kYXknXTtcbiAgcmV0dXJuIHZhbGlkRGF5cy5pbmNsdWRlcyhkYXkpO1xufVxuXG4vKipcbiAqIFZhbGlkYXRlcyBpZiBhIGNvbnN1bHRhdGlvbiB0eXBlIGlzIHZhbGlkXG4gKi9cbmV4cG9ydCBmdW5jdGlvbiBpc1ZhbGlkQ29uc3VsdGF0aW9uVHlwZSh0eXBlOiBzdHJpbmcpOiB0eXBlIGlzIENvbnN1bHRhdGlvblR5cGUge1xuICBjb25zdCB2YWxpZFR5cGVzOiBDb25zdWx0YXRpb25UeXBlW10gPSBbJ3ZpZGVvJywgJ2NoYXQnLCAncGhvbmUnLCAnaW4tcGVyc29uJ107XG4gIHJldHVybiB2YWxpZFR5cGVzLmluY2x1ZGVzKHR5cGUgYXMgQ29uc3VsdGF0aW9uVHlwZSk7XG59XG5cbi8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cbi8vIERPQ1RPUiBCQVNJQyBJTkZPIFZBTElEQVRJT05cbi8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cblxuZXhwb3J0IGZ1bmN0aW9uIHZhbGlkYXRlRG9jdG9yQmFzaWNJbmZvQ3JlYXRlKGRhdGE6IGFueSk6IHN0cmluZ1tdIHtcbiAgY29uc3QgZXJyb3JzOiBzdHJpbmdbXSA9IFtdO1xuXG4gIC8vIFJlcXVpcmVkIGZpZWxkcyB2YWxpZGF0aW9uXG4gIGlmICghZGF0YS5uYW1lIHx8IHR5cGVvZiBkYXRhLm5hbWUgIT09ICdzdHJpbmcnIHx8IGRhdGEubmFtZS50cmltKCkubGVuZ3RoID09PSAwKSB7XG4gICAgZXJyb3JzLnB1c2goJ05hbWUgaXMgcmVxdWlyZWQgYW5kIG11c3QgYmUgYSBub24tZW1wdHkgc3RyaW5nJyk7XG4gIH0gZWxzZSBpZiAoZGF0YS5uYW1lLmxlbmd0aCA+IDEwMCkge1xuICAgIGVycm9ycy5wdXNoKCdOYW1lIG11c3Qgbm90IGV4Y2VlZCAxMDAgY2hhcmFjdGVycycpO1xuICB9XG5cbiAgaWYgKCFkYXRhLnRpdGxlIHx8IHR5cGVvZiBkYXRhLnRpdGxlICE9PSAnc3RyaW5nJyB8fCBkYXRhLnRpdGxlLnRyaW0oKS5sZW5ndGggPT09IDApIHtcbiAgICBlcnJvcnMucHVzaCgnVGl0bGUgaXMgcmVxdWlyZWQgYW5kIG11c3QgYmUgYSBub24tZW1wdHkgc3RyaW5nJyk7XG4gIH0gZWxzZSBpZiAoZGF0YS50aXRsZS5sZW5ndGggPiAxMDApIHtcbiAgICBlcnJvcnMucHVzaCgnVGl0bGUgbXVzdCBub3QgZXhjZWVkIDEwMCBjaGFyYWN0ZXJzJyk7XG4gIH1cblxuICBpZiAoIWRhdGEubG9jYXRpb24gfHwgdHlwZW9mIGRhdGEubG9jYXRpb24gIT09ICdzdHJpbmcnIHx8IGRhdGEubG9jYXRpb24udHJpbSgpLmxlbmd0aCA9PT0gMCkge1xuICAgIGVycm9ycy5wdXNoKCdMb2NhdGlvbiBpcyByZXF1aXJlZCBhbmQgbXVzdCBiZSBhIG5vbi1lbXB0eSBzdHJpbmcnKTtcbiAgfSBlbHNlIGlmIChkYXRhLmxvY2F0aW9uLmxlbmd0aCA+IDIwMCkge1xuICAgIGVycm9ycy5wdXNoKCdMb2NhdGlvbiBtdXN0IG5vdCBleGNlZWQgMjAwIGNoYXJhY3RlcnMnKTtcbiAgfVxuXG4gIGlmIChkYXRhLnJhdGluZyA9PT0gdW5kZWZpbmVkIHx8IGRhdGEucmF0aW5nID09PSBudWxsIHx8ICFpc1ZhbGlkUmF0aW5nKGRhdGEucmF0aW5nKSkge1xuICAgIGVycm9ycy5wdXNoKCdSYXRpbmcgaXMgcmVxdWlyZWQgYW5kIG11c3QgYmUgYSBudW1iZXIgYmV0d2VlbiAwIGFuZCA1Jyk7XG4gIH1cblxuICBpZiAoZGF0YS55ZWFyc0V4cGVyaWVuY2UgPT09IHVuZGVmaW5lZCB8fCBkYXRhLnllYXJzRXhwZXJpZW5jZSA9PT0gbnVsbCB8fFxuICAgIHR5cGVvZiBkYXRhLnllYXJzRXhwZXJpZW5jZSAhPT0gJ251bWJlcicgfHwgZGF0YS55ZWFyc0V4cGVyaWVuY2UgPCAwIHx8IGRhdGEueWVhcnNFeHBlcmllbmNlID4gMTAwKSB7XG4gICAgZXJyb3JzLnB1c2goJ1llYXJzIG9mIGV4cGVyaWVuY2UgaXMgcmVxdWlyZWQgYW5kIG11c3QgYmUgYSBudW1iZXIgYmV0d2VlbiAwIGFuZCAxMDAnKTtcbiAgfVxuXG4gIGlmICghZGF0YS5pbWFnZVBhdGggfHwgdHlwZW9mIGRhdGEuaW1hZ2VQYXRoICE9PSAnc3RyaW5nJyB8fCBkYXRhLmltYWdlUGF0aC50cmltKCkubGVuZ3RoID09PSAwKSB7XG4gICAgZXJyb3JzLnB1c2goJ0ltYWdlIHBhdGggaXMgcmVxdWlyZWQgYW5kIG11c3QgYmUgYSBub24tZW1wdHkgc3RyaW5nJyk7XG4gIH1cblxuICByZXR1cm4gZXJyb3JzO1xufVxuXG5leHBvcnQgZnVuY3Rpb24gdmFsaWRhdGVEb2N0b3JCYXNpY0luZm9VcGRhdGUoZGF0YTogYW55KTogc3RyaW5nW10ge1xuICBjb25zdCBlcnJvcnM6IHN0cmluZ1tdID0gW107XG5cbiAgLy8gT3B0aW9uYWwgZmllbGRzIHZhbGlkYXRpb24gKG9ubHkgdmFsaWRhdGUgaWYgcHJvdmlkZWQpXG4gIGlmIChkYXRhLm5hbWUgIT09IHVuZGVmaW5lZCkge1xuICAgIGlmICh0eXBlb2YgZGF0YS5uYW1lICE9PSAnc3RyaW5nJyB8fCBkYXRhLm5hbWUudHJpbSgpLmxlbmd0aCA9PT0gMCkge1xuICAgICAgZXJyb3JzLnB1c2goJ05hbWUgbXVzdCBiZSBhIG5vbi1lbXB0eSBzdHJpbmcnKTtcbiAgICB9IGVsc2UgaWYgKGRhdGEubmFtZS5sZW5ndGggPiAxMDApIHtcbiAgICAgIGVycm9ycy5wdXNoKCdOYW1lIG11c3Qgbm90IGV4Y2VlZCAxMDAgY2hhcmFjdGVycycpO1xuICAgIH1cbiAgfVxuXG4gIGlmIChkYXRhLnRpdGxlICE9PSB1bmRlZmluZWQpIHtcbiAgICBpZiAodHlwZW9mIGRhdGEudGl0bGUgIT09ICdzdHJpbmcnIHx8IGRhdGEudGl0bGUudHJpbSgpLmxlbmd0aCA9PT0gMCkge1xuICAgICAgZXJyb3JzLnB1c2goJ1RpdGxlIG11c3QgYmUgYSBub24tZW1wdHkgc3RyaW5nJyk7XG4gICAgfSBlbHNlIGlmIChkYXRhLnRpdGxlLmxlbmd0aCA+IDEwMCkge1xuICAgICAgZXJyb3JzLnB1c2goJ1RpdGxlIG11c3Qgbm90IGV4Y2VlZCAxMDAgY2hhcmFjdGVycycpO1xuICAgIH1cbiAgfVxuXG4gIGlmIChkYXRhLmxvY2F0aW9uICE9PSB1bmRlZmluZWQpIHtcbiAgICBpZiAodHlwZW9mIGRhdGEubG9jYXRpb24gIT09ICdzdHJpbmcnIHx8IGRhdGEubG9jYXRpb24udHJpbSgpLmxlbmd0aCA9PT0gMCkge1xuICAgICAgZXJyb3JzLnB1c2goJ0xvY2F0aW9uIG11c3QgYmUgYSBub24tZW1wdHkgc3RyaW5nJyk7XG4gICAgfSBlbHNlIGlmIChkYXRhLmxvY2F0aW9uLmxlbmd0aCA+IDIwMCkge1xuICAgICAgZXJyb3JzLnB1c2goJ0xvY2F0aW9uIG11c3Qgbm90IGV4Y2VlZCAyMDAgY2hhcmFjdGVycycpO1xuICAgIH1cbiAgfVxuXG4gIGlmIChkYXRhLnJhdGluZyAhPT0gdW5kZWZpbmVkICYmICFpc1ZhbGlkUmF0aW5nKGRhdGEucmF0aW5nKSkge1xuICAgIGVycm9ycy5wdXNoKCdSYXRpbmcgbXVzdCBiZSBhIG51bWJlciBiZXR3ZWVuIDAgYW5kIDUnKTtcbiAgfVxuXG4gIGlmIChkYXRhLnllYXJzRXhwZXJpZW5jZSAhPT0gdW5kZWZpbmVkKSB7XG4gICAgaWYgKHR5cGVvZiBkYXRhLnllYXJzRXhwZXJpZW5jZSAhPT0gJ251bWJlcicgfHwgZGF0YS55ZWFyc0V4cGVyaWVuY2UgPCAwIHx8IGRhdGEueWVhcnNFeHBlcmllbmNlID4gMTAwKSB7XG4gICAgICBlcnJvcnMucHVzaCgnWWVhcnMgb2YgZXhwZXJpZW5jZSBtdXN0IGJlIGEgbnVtYmVyIGJldHdlZW4gMCBhbmQgMTAwJyk7XG4gICAgfVxuICB9XG5cbiAgaWYgKGRhdGEuaW1hZ2VQYXRoICE9PSB1bmRlZmluZWQpIHtcbiAgICBpZiAodHlwZW9mIGRhdGEuaW1hZ2VQYXRoICE9PSAnc3RyaW5nJyB8fCBkYXRhLmltYWdlUGF0aC50cmltKCkubGVuZ3RoID09PSAwKSB7XG4gICAgICBlcnJvcnMucHVzaCgnSW1hZ2UgcGF0aCBtdXN0IGJlIGEgbm9uLWVtcHR5IHN0cmluZycpO1xuICAgIH1cbiAgfVxuXG4gIGlmIChkYXRhLmlzQWN0aXZlICE9PSB1bmRlZmluZWQgJiYgdHlwZW9mIGRhdGEuaXNBY3RpdmUgIT09ICdib29sZWFuJykge1xuICAgIGVycm9ycy5wdXNoKCdpc0FjdGl2ZSBtdXN0IGJlIGEgYm9vbGVhbiB2YWx1ZScpO1xuICB9XG5cbiAgcmV0dXJuIGVycm9ycztcbn1cblxuLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PVxuLy8gRE9DVE9SIFBST0ZJTEUgVkFMSURBVElPTlxuLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PVxuXG5leHBvcnQgZnVuY3Rpb24gdmFsaWRhdGVEb2N0b3JQcm9maWxlQ3JlYXRlKGRhdGE6IGFueSk6IHN0cmluZ1tdIHtcbiAgY29uc3QgZXJyb3JzOiBzdHJpbmdbXSA9IFtdO1xuXG4gIC8vIFJlcXVpcmVkIGZpZWxkcyB2YWxpZGF0aW9uXG4gIGlmICghZGF0YS5kb2N0b3JJZCB8fCB0eXBlb2YgZGF0YS5kb2N0b3JJZCAhPT0gJ3N0cmluZycgfHwgZGF0YS5kb2N0b3JJZC50cmltKCkubGVuZ3RoID09PSAwKSB7XG4gICAgZXJyb3JzLnB1c2goJ0RvY3RvciBJRCBpcyByZXF1aXJlZCBhbmQgbXVzdCBiZSBhIG5vbi1lbXB0eSBzdHJpbmcnKTtcbiAgfVxuXG4gIGlmICghZGF0YS5lZHVjYXRpb25hbFF1YWxpZmljYXRpb24gfHwgdHlwZW9mIGRhdGEuZWR1Y2F0aW9uYWxRdWFsaWZpY2F0aW9uICE9PSAnc3RyaW5nJyB8fFxuICAgIGRhdGEuZWR1Y2F0aW9uYWxRdWFsaWZpY2F0aW9uLnRyaW0oKS5sZW5ndGggPT09IDApIHtcbiAgICBlcnJvcnMucHVzaCgnRWR1Y2F0aW9uYWwgcXVhbGlmaWNhdGlvbiBpcyByZXF1aXJlZCBhbmQgbXVzdCBiZSBhIG5vbi1lbXB0eSBzdHJpbmcnKTtcbiAgfSBlbHNlIGlmIChkYXRhLmVkdWNhdGlvbmFsUXVhbGlmaWNhdGlvbi5sZW5ndGggPiA1MDApIHtcbiAgICBlcnJvcnMucHVzaCgnRWR1Y2F0aW9uYWwgcXVhbGlmaWNhdGlvbiBtdXN0IG5vdCBleGNlZWQgNTAwIGNoYXJhY3RlcnMnKTtcbiAgfVxuXG4gIGlmICghQXJyYXkuaXNBcnJheShkYXRhLnNwZWNpYWx0aWVzKSB8fCBkYXRhLnNwZWNpYWx0aWVzLmxlbmd0aCA9PT0gMCkge1xuICAgIGVycm9ycy5wdXNoKCdTcGVjaWFsdGllcyBpcyByZXF1aXJlZCBhbmQgbXVzdCBiZSBhIG5vbi1lbXB0eSBhcnJheScpO1xuICB9IGVsc2Uge1xuICAgIGRhdGEuc3BlY2lhbHRpZXMuZm9yRWFjaCgoc3BlY2lhbHR5OiBhbnksIGluZGV4OiBudW1iZXIpID0+IHtcbiAgICAgIGlmICh0eXBlb2Ygc3BlY2lhbHR5ICE9PSAnc3RyaW5nJyB8fCBzcGVjaWFsdHkudHJpbSgpLmxlbmd0aCA9PT0gMCkge1xuICAgICAgICBlcnJvcnMucHVzaChgU3BlY2lhbHR5IGF0IGluZGV4ICR7aW5kZXh9IG11c3QgYmUgYSBub24tZW1wdHkgc3RyaW5nYCk7XG4gICAgICB9XG4gICAgfSk7XG4gIH1cblxuICBpZiAoIWRhdGEuYmlvIHx8IHR5cGVvZiBkYXRhLmJpbyAhPT0gJ3N0cmluZycgfHwgZGF0YS5iaW8udHJpbSgpLmxlbmd0aCA9PT0gMCkge1xuICAgIGVycm9ycy5wdXNoKCdCaW8gaXMgcmVxdWlyZWQgYW5kIG11c3QgYmUgYSBub24tZW1wdHkgc3RyaW5nJyk7XG4gIH0gZWxzZSBpZiAoZGF0YS5iaW8ubGVuZ3RoID4gMjAwMCkge1xuICAgIGVycm9ycy5wdXNoKCdCaW8gbXVzdCBub3QgZXhjZWVkIDIwMDAgY2hhcmFjdGVycycpO1xuICB9XG5cbiAgaWYgKCFkYXRhLnByb2ZpbGVJbWFnZVBhdGggfHwgdHlwZW9mIGRhdGEucHJvZmlsZUltYWdlUGF0aCAhPT0gJ3N0cmluZycgfHxcbiAgICBkYXRhLnByb2ZpbGVJbWFnZVBhdGgudHJpbSgpLmxlbmd0aCA9PT0gMCkge1xuICAgIGVycm9ycy5wdXNoKCdQcm9maWxlIGltYWdlIHBhdGggaXMgcmVxdWlyZWQgYW5kIG11c3QgYmUgYSBub24tZW1wdHkgc3RyaW5nJyk7XG4gIH1cblxuICByZXR1cm4gZXJyb3JzO1xufVxuXG5leHBvcnQgZnVuY3Rpb24gdmFsaWRhdGVEb2N0b3JQcm9maWxlVXBkYXRlKGRhdGE6IGFueSk6IHN0cmluZ1tdIHtcbiAgY29uc3QgZXJyb3JzOiBzdHJpbmdbXSA9IFtdO1xuXG4gIC8vIE9wdGlvbmFsIGZpZWxkcyB2YWxpZGF0aW9uIChvbmx5IHZhbGlkYXRlIGlmIHByb3ZpZGVkKVxuICBpZiAoZGF0YS5lZHVjYXRpb25hbFF1YWxpZmljYXRpb24gIT09IHVuZGVmaW5lZCkge1xuICAgIGlmICh0eXBlb2YgZGF0YS5lZHVjYXRpb25hbFF1YWxpZmljYXRpb24gIT09ICdzdHJpbmcnIHx8XG4gICAgICBkYXRhLmVkdWNhdGlvbmFsUXVhbGlmaWNhdGlvbi50cmltKCkubGVuZ3RoID09PSAwKSB7XG4gICAgICBlcnJvcnMucHVzaCgnRWR1Y2F0aW9uYWwgcXVhbGlmaWNhdGlvbiBtdXN0IGJlIGEgbm9uLWVtcHR5IHN0cmluZycpO1xuICAgIH0gZWxzZSBpZiAoZGF0YS5lZHVjYXRpb25hbFF1YWxpZmljYXRpb24ubGVuZ3RoID4gNTAwKSB7XG4gICAgICBlcnJvcnMucHVzaCgnRWR1Y2F0aW9uYWwgcXVhbGlmaWNhdGlvbiBtdXN0IG5vdCBleGNlZWQgNTAwIGNoYXJhY3RlcnMnKTtcbiAgICB9XG4gIH1cblxuICBpZiAoZGF0YS5zcGVjaWFsdGllcyAhPT0gdW5kZWZpbmVkKSB7XG4gICAgaWYgKCFBcnJheS5pc0FycmF5KGRhdGEuc3BlY2lhbHRpZXMpIHx8IGRhdGEuc3BlY2lhbHRpZXMubGVuZ3RoID09PSAwKSB7XG4gICAgICBlcnJvcnMucHVzaCgnU3BlY2lhbHRpZXMgbXVzdCBiZSBhIG5vbi1lbXB0eSBhcnJheScpO1xuICAgIH0gZWxzZSB7XG4gICAgICBkYXRhLnNwZWNpYWx0aWVzLmZvckVhY2goKHNwZWNpYWx0eTogYW55LCBpbmRleDogbnVtYmVyKSA9PiB7XG4gICAgICAgIGlmICh0eXBlb2Ygc3BlY2lhbHR5ICE9PSAnc3RyaW5nJyB8fCBzcGVjaWFsdHkudHJpbSgpLmxlbmd0aCA9PT0gMCkge1xuICAgICAgICAgIGVycm9ycy5wdXNoKGBTcGVjaWFsdHkgYXQgaW5kZXggJHtpbmRleH0gbXVzdCBiZSBhIG5vbi1lbXB0eSBzdHJpbmdgKTtcbiAgICAgICAgfVxuICAgICAgfSk7XG4gICAgfVxuICB9XG5cbiAgaWYgKGRhdGEuYmlvICE9PSB1bmRlZmluZWQpIHtcbiAgICBpZiAodHlwZW9mIGRhdGEuYmlvICE9PSAnc3RyaW5nJyB8fCBkYXRhLmJpby50cmltKCkubGVuZ3RoID09PSAwKSB7XG4gICAgICBlcnJvcnMucHVzaCgnQmlvIG11c3QgYmUgYSBub24tZW1wdHkgc3RyaW5nJyk7XG4gICAgfSBlbHNlIGlmIChkYXRhLmJpby5sZW5ndGggPiAyMDAwKSB7XG4gICAgICBlcnJvcnMucHVzaCgnQmlvIG11c3Qgbm90IGV4Y2VlZCAyMDAwIGNoYXJhY3RlcnMnKTtcbiAgICB9XG4gIH1cblxuICBpZiAoZGF0YS5wcm9maWxlSW1hZ2VQYXRoICE9PSB1bmRlZmluZWQpIHtcbiAgICBpZiAodHlwZW9mIGRhdGEucHJvZmlsZUltYWdlUGF0aCAhPT0gJ3N0cmluZycgfHwgZGF0YS5wcm9maWxlSW1hZ2VQYXRoLnRyaW0oKS5sZW5ndGggPT09IDApIHtcbiAgICAgIGVycm9ycy5wdXNoKCdQcm9maWxlIGltYWdlIHBhdGggbXVzdCBiZSBhIG5vbi1lbXB0eSBzdHJpbmcnKTtcbiAgICB9XG4gIH1cblxuICByZXR1cm4gZXJyb3JzO1xufVxuXG4vLyA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09XG4vLyBSRVZJRVcgVkFMSURBVElPTlxuLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PVxuXG5leHBvcnQgZnVuY3Rpb24gdmFsaWRhdGVSZXZpZXdDcmVhdGUoZGF0YTogYW55KTogc3RyaW5nW10ge1xuICBjb25zdCBlcnJvcnM6IHN0cmluZ1tdID0gW107XG5cbiAgaWYgKCFkYXRhLnJldmlld2VyTmFtZSB8fCB0eXBlb2YgZGF0YS5yZXZpZXdlck5hbWUgIT09ICdzdHJpbmcnIHx8IGRhdGEucmV2aWV3ZXJOYW1lLnRyaW0oKS5sZW5ndGggPT09IDApIHtcbiAgICBlcnJvcnMucHVzaCgnUmV2aWV3ZXIgbmFtZSBpcyByZXF1aXJlZCBhbmQgbXVzdCBiZSBhIG5vbi1lbXB0eSBzdHJpbmcnKTtcbiAgfSBlbHNlIGlmIChkYXRhLnJldmlld2VyTmFtZS5sZW5ndGggPiAxMDApIHtcbiAgICBlcnJvcnMucHVzaCgnUmV2aWV3ZXIgbmFtZSBtdXN0IG5vdCBleGNlZWQgMTAwIGNoYXJhY3RlcnMnKTtcbiAgfVxuXG4gIC8vIE9wdGlvbmFsIHJldmlld2VySW1hZ2VQYXRoXG4gIGlmIChkYXRhLnJldmlld2VySW1hZ2VQYXRoICE9PSB1bmRlZmluZWQgJiYgKHR5cGVvZiBkYXRhLnJldmlld2VySW1hZ2VQYXRoICE9PSAnc3RyaW5nJyB8fCBkYXRhLnJldmlld2VySW1hZ2VQYXRoLnRyaW0oKS5sZW5ndGggPT09IDApKSB7XG4gICAgZXJyb3JzLnB1c2goJ1Jldmlld2VyIGltYWdlIHBhdGgsIGlmIHByb3ZpZGVkLCBtdXN0IGJlIGEgbm9uLWVtcHR5IHN0cmluZycpO1xuICB9XG5cbiAgaWYgKGRhdGEucmF0aW5nID09PSB1bmRlZmluZWQgfHwgZGF0YS5yYXRpbmcgPT09IG51bGwgfHxcbiAgICB0eXBlb2YgZGF0YS5yYXRpbmcgIT09ICdudW1iZXInIHx8IGRhdGEucmF0aW5nIDwgMSB8fCBkYXRhLnJhdGluZyA+IDUpIHtcbiAgICBlcnJvcnMucHVzaCgnUmF0aW5nIGlzIHJlcXVpcmVkIGFuZCBtdXN0IGJlIGEgbnVtYmVyIGJldHdlZW4gMSBhbmQgNScpO1xuICB9XG5cbiAgaWYgKCFkYXRhLmNvbW1lbnQgfHwgdHlwZW9mIGRhdGEuY29tbWVudCAhPT0gJ3N0cmluZycgfHwgZGF0YS5jb21tZW50LnRyaW0oKS5sZW5ndGggPT09IDApIHtcbiAgICBlcnJvcnMucHVzaCgnQ29tbWVudCBpcyByZXF1aXJlZCBhbmQgbXVzdCBiZSBhIG5vbi1lbXB0eSBzdHJpbmcnKTtcbiAgfSBlbHNlIGlmIChkYXRhLmNvbW1lbnQubGVuZ3RoID4gMTAwMCkge1xuICAgIGVycm9ycy5wdXNoKCdDb21tZW50IG11c3Qgbm90IGV4Y2VlZCAxMDAwIGNoYXJhY3RlcnMnKTtcbiAgfVxuXG4gIHJldHVybiBlcnJvcnM7XG59XG5cbmV4cG9ydCBmdW5jdGlvbiB2YWxpZGF0ZVJldmlld1VwZGF0ZShkYXRhOiBhbnkpOiBzdHJpbmdbXSB7XG4gIGNvbnN0IGVycm9yczogc3RyaW5nW10gPSBbXTtcblxuICBpZiAoZGF0YS5yZXZpZXdlck5hbWUgIT09IHVuZGVmaW5lZCkge1xuICAgIGlmICh0eXBlb2YgZGF0YS5yZXZpZXdlck5hbWUgIT09ICdzdHJpbmcnIHx8IGRhdGEucmV2aWV3ZXJOYW1lLnRyaW0oKS5sZW5ndGggPT09IDApIHtcbiAgICAgIGVycm9ycy5wdXNoKCdSZXZpZXdlciBuYW1lIG11c3QgYmUgYSBub24tZW1wdHkgc3RyaW5nJyk7XG4gICAgfSBlbHNlIGlmIChkYXRhLnJldmlld2VyTmFtZS5sZW5ndGggPiAxMDApIHtcbiAgICAgIGVycm9ycy5wdXNoKCdSZXZpZXdlciBuYW1lIG11c3Qgbm90IGV4Y2VlZCAxMDAgY2hhcmFjdGVycycpO1xuICAgIH1cbiAgfVxuXG4gIGlmIChkYXRhLnJldmlld2VySW1hZ2VQYXRoICE9PSB1bmRlZmluZWQpIHtcbiAgICBpZiAodHlwZW9mIGRhdGEucmV2aWV3ZXJJbWFnZVBhdGggIT09ICdzdHJpbmcnIHx8IGRhdGEucmV2aWV3ZXJJbWFnZVBhdGgudHJpbSgpLmxlbmd0aCA9PT0gMCkge1xuICAgICAgZXJyb3JzLnB1c2goJ1Jldmlld2VyIGltYWdlIHBhdGggbXVzdCBiZSBhIG5vbi1lbXB0eSBzdHJpbmcnKTtcbiAgICB9XG4gIH1cblxuICBpZiAoZGF0YS5yYXRpbmcgIT09IHVuZGVmaW5lZCkge1xuICAgIGlmICh0eXBlb2YgZGF0YS5yYXRpbmcgIT09ICdudW1iZXInIHx8IGRhdGEucmF0aW5nIDwgMSB8fCBkYXRhLnJhdGluZyA+IDUpIHtcbiAgICAgIGVycm9ycy5wdXNoKCdSYXRpbmcgbXVzdCBiZSBhIG51bWJlciBiZXR3ZWVuIDEgYW5kIDUnKTtcbiAgICB9XG4gIH1cblxuICBpZiAoZGF0YS5jb21tZW50ICE9PSB1bmRlZmluZWQpIHtcbiAgICBpZiAodHlwZW9mIGRhdGEuY29tbWVudCAhPT0gJ3N0cmluZycgfHwgZGF0YS5jb21tZW50LnRyaW0oKS5sZW5ndGggPT09IDApIHtcbiAgICAgIGVycm9ycy5wdXNoKCdDb21tZW50IG11c3QgYmUgYSBub24tZW1wdHkgc3RyaW5nJyk7XG4gICAgfSBlbHNlIGlmIChkYXRhLmNvbW1lbnQubGVuZ3RoID4gMTAwMCkge1xuICAgICAgZXJyb3JzLnB1c2goJ0NvbW1lbnQgbXVzdCBub3QgZXhjZWVkIDEwMDAgY2hhcmFjdGVycycpO1xuICAgIH1cbiAgfVxuXG4gIHJldHVybiBlcnJvcnM7XG59XG5cbi8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cbi8vIENPTlNVTFRBVElPTiBTRVJWSUNFIFZBTElEQVRJT05cbi8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cblxuZXhwb3J0IGZ1bmN0aW9uIHZhbGlkYXRlQ29uc3VsdGF0aW9uU2VydmljZUNyZWF0ZShkYXRhOiBhbnkpOiBzdHJpbmdbXSB7XG4gIGNvbnN0IGVycm9yczogc3RyaW5nW10gPSBbXTtcblxuICBpZiAoIWRhdGEuZG9jdG9ySWQgfHwgdHlwZW9mIGRhdGEuZG9jdG9ySWQgIT09ICdzdHJpbmcnIHx8IGRhdGEuZG9jdG9ySWQudHJpbSgpLmxlbmd0aCA9PT0gMCkge1xuICAgIGVycm9ycy5wdXNoKCdEb2N0b3IgSUQgaXMgcmVxdWlyZWQgYW5kIG11c3QgYmUgYSBub24tZW1wdHkgc3RyaW5nJyk7XG4gIH1cblxuICBpZiAoIWRhdGEudHlwZSB8fCAhaXNWYWxpZENvbnN1bHRhdGlvblR5cGUoZGF0YS50eXBlKSkge1xuICAgIGVycm9ycy5wdXNoKCdUeXBlIGlzIHJlcXVpcmVkIGFuZCBtdXN0IGJlIG9uZSBvZjogdmlkZW8sIGNoYXQsIHBob25lLCBpbi1wZXJzb24nKTtcbiAgfVxuXG4gIGlmIChkYXRhLnByaWNlUGVySG91ciA9PT0gdW5kZWZpbmVkIHx8IGRhdGEucHJpY2VQZXJIb3VyID09PSBudWxsIHx8XG4gICAgdHlwZW9mIGRhdGEucHJpY2VQZXJIb3VyICE9PSAnbnVtYmVyJyB8fCBkYXRhLnByaWNlUGVySG91ciA8IDApIHtcbiAgICBlcnJvcnMucHVzaCgnUHJpY2UgcGVyIGhvdXIgaXMgcmVxdWlyZWQgYW5kIG11c3QgYmUgYSBub24tbmVnYXRpdmUgbnVtYmVyJyk7XG4gIH1cblxuICBpZiAoIWRhdGEuaWNvblBhdGggfHwgdHlwZW9mIGRhdGEuaWNvblBhdGggIT09ICdzdHJpbmcnIHx8IGRhdGEuaWNvblBhdGgudHJpbSgpLmxlbmd0aCA9PT0gMCkge1xuICAgIGVycm9ycy5wdXNoKCdJY29uIHBhdGggaXMgcmVxdWlyZWQgYW5kIG11c3QgYmUgYSBub24tZW1wdHkgc3RyaW5nJyk7XG4gIH1cblxuICBpZiAoIWRhdGEuZGlzcGxheU5hbWUgfHwgdHlwZW9mIGRhdGEuZGlzcGxheU5hbWUgIT09ICdzdHJpbmcnIHx8IGRhdGEuZGlzcGxheU5hbWUudHJpbSgpLmxlbmd0aCA9PT0gMCkge1xuICAgIGVycm9ycy5wdXNoKCdEaXNwbGF5IG5hbWUgaXMgcmVxdWlyZWQgYW5kIG11c3QgYmUgYSBub24tZW1wdHkgc3RyaW5nJyk7XG4gIH0gZWxzZSBpZiAoZGF0YS5kaXNwbGF5TmFtZS5sZW5ndGggPiAxMDApIHtcbiAgICBlcnJvcnMucHVzaCgnRGlzcGxheSBuYW1lIG11c3Qgbm90IGV4Y2VlZCAxMDAgY2hhcmFjdGVycycpO1xuICB9XG5cbiAgaWYgKGRhdGEuZGVzY3JpcHRpb24gIT09IHVuZGVmaW5lZCkge1xuICAgIGlmICh0eXBlb2YgZGF0YS5kZXNjcmlwdGlvbiAhPT0gJ3N0cmluZycpIHtcbiAgICAgIGVycm9ycy5wdXNoKCdEZXNjcmlwdGlvbiBtdXN0IGJlIGEgc3RyaW5nJyk7XG4gICAgfSBlbHNlIGlmIChkYXRhLmRlc2NyaXB0aW9uLmxlbmd0aCA+IDUwMCkge1xuICAgICAgZXJyb3JzLnB1c2goJ0Rlc2NyaXB0aW9uIG11c3Qgbm90IGV4Y2VlZCA1MDAgY2hhcmFjdGVycycpO1xuICAgIH1cbiAgfVxuXG4gIGlmIChkYXRhLmR1cmF0aW9uICE9PSB1bmRlZmluZWQpIHtcbiAgICBpZiAodHlwZW9mIGRhdGEuZHVyYXRpb24gIT09ICdudW1iZXInIHx8IGRhdGEuZHVyYXRpb24gPD0gMCB8fCBkYXRhLmR1cmF0aW9uID4gNDgwKSB7XG4gICAgICBlcnJvcnMucHVzaCgnRHVyYXRpb24gbXVzdCBiZSBhIHBvc2l0aXZlIG51bWJlciBub3QgZXhjZWVkaW5nIDQ4MCBtaW51dGVzICg4IGhvdXJzKScpO1xuICAgIH1cbiAgfVxuXG4gIHJldHVybiBlcnJvcnM7XG59XG5cbmV4cG9ydCBmdW5jdGlvbiB2YWxpZGF0ZUNvbnN1bHRhdGlvblNlcnZpY2VVcGRhdGUoZGF0YTogYW55KTogc3RyaW5nW10ge1xuICBjb25zdCBlcnJvcnM6IHN0cmluZ1tdID0gW107XG5cbiAgaWYgKGRhdGEucHJpY2VQZXJIb3VyICE9PSB1bmRlZmluZWQpIHtcbiAgICBpZiAodHlwZW9mIGRhdGEucHJpY2VQZXJIb3VyICE9PSAnbnVtYmVyJyB8fCBkYXRhLnByaWNlUGVySG91ciA8IDApIHtcbiAgICAgIGVycm9ycy5wdXNoKCdQcmljZSBwZXIgaG91ciBtdXN0IGJlIGEgbm9uLW5lZ2F0aXZlIG51bWJlcicpO1xuICAgIH1cbiAgfVxuXG4gIGlmIChkYXRhLmlzRW5hYmxlZCAhPT0gdW5kZWZpbmVkICYmIHR5cGVvZiBkYXRhLmlzRW5hYmxlZCAhPT0gJ2Jvb2xlYW4nKSB7XG4gICAgZXJyb3JzLnB1c2goJ2lzRW5hYmxlZCBtdXN0IGJlIGEgYm9vbGVhbiB2YWx1ZScpO1xuICB9XG5cbiAgaWYgKGRhdGEuaWNvblBhdGggIT09IHVuZGVmaW5lZCkge1xuICAgIGlmICh0eXBlb2YgZGF0YS5pY29uUGF0aCAhPT0gJ3N0cmluZycgfHwgZGF0YS5pY29uUGF0aC50cmltKCkubGVuZ3RoID09PSAwKSB7XG4gICAgICBlcnJvcnMucHVzaCgnSWNvbiBwYXRoIG11c3QgYmUgYSBub24tZW1wdHkgc3RyaW5nJyk7XG4gICAgfVxuICB9XG5cbiAgaWYgKGRhdGEuZGlzcGxheU5hbWUgIT09IHVuZGVmaW5lZCkge1xuICAgIGlmICh0eXBlb2YgZGF0YS5kaXNwbGF5TmFtZSAhPT0gJ3N0cmluZycgfHwgZGF0YS5kaXNwbGF5TmFtZS50cmltKCkubGVuZ3RoID09PSAwKSB7XG4gICAgICBlcnJvcnMucHVzaCgnRGlzcGxheSBuYW1lIG11c3QgYmUgYSBub24tZW1wdHkgc3RyaW5nJyk7XG4gICAgfSBlbHNlIGlmIChkYXRhLmRpc3BsYXlOYW1lLmxlbmd0aCA+IDEwMCkge1xuICAgICAgZXJyb3JzLnB1c2goJ0Rpc3BsYXkgbmFtZSBtdXN0IG5vdCBleGNlZWQgMTAwIGNoYXJhY3RlcnMnKTtcbiAgICB9XG4gIH1cblxuICBpZiAoZGF0YS5kZXNjcmlwdGlvbiAhPT0gdW5kZWZpbmVkKSB7XG4gICAgaWYgKHR5cGVvZiBkYXRhLmRlc2NyaXB0aW9uICE9PSAnc3RyaW5nJykge1xuICAgICAgZXJyb3JzLnB1c2goJ0Rlc2NyaXB0aW9uIG11c3QgYmUgYSBzdHJpbmcnKTtcbiAgICB9IGVsc2UgaWYgKGRhdGEuZGVzY3JpcHRpb24ubGVuZ3RoID4gNTAwKSB7XG4gICAgICBlcnJvcnMucHVzaCgnRGVzY3JpcHRpb24gbXVzdCBub3QgZXhjZWVkIDUwMCBjaGFyYWN0ZXJzJyk7XG4gICAgfVxuICB9XG5cbiAgaWYgKGRhdGEuZHVyYXRpb24gIT09IHVuZGVmaW5lZCkge1xuICAgIGlmICh0eXBlb2YgZGF0YS5kdXJhdGlvbiAhPT0gJ251bWJlcicgfHwgZGF0YS5kdXJhdGlvbiA8PSAwIHx8IGRhdGEuZHVyYXRpb24gPiA0ODApIHtcbiAgICAgIGVycm9ycy5wdXNoKCdEdXJhdGlvbiBtdXN0IGJlIGEgcG9zaXRpdmUgbnVtYmVyIG5vdCBleGNlZWRpbmcgNDgwIG1pbnV0ZXMgKDggaG91cnMpJyk7XG4gICAgfVxuICB9XG5cbiAgcmV0dXJuIGVycm9ycztcbn1cblxuLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PVxuLy8gRE9DVE9SIEFWQUlMQUJJTElUWSBWQUxJREFUSU9OXG4vLyA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09XG5cbmV4cG9ydCBmdW5jdGlvbiB2YWxpZGF0ZURvY3RvckF2YWlsYWJpbGl0eUNyZWF0ZShkYXRhOiBhbnkpOiBzdHJpbmdbXSB7XG4gIGNvbnN0IGVycm9yczogc3RyaW5nW10gPSBbXTtcblxuICBpZiAoIWRhdGEuZG9jdG9ySWQgfHwgdHlwZW9mIGRhdGEuZG9jdG9ySWQgIT09ICdzdHJpbmcnIHx8IGRhdGEuZG9jdG9ySWQudHJpbSgpLmxlbmd0aCA9PT0gMCkge1xuICAgIGVycm9ycy5wdXNoKCdEb2N0b3IgSUQgaXMgcmVxdWlyZWQgYW5kIG11c3QgYmUgYSBub24tZW1wdHkgc3RyaW5nJyk7XG4gIH1cblxuICBpZiAoIUFycmF5LmlzQXJyYXkoZGF0YS5hdmFpbGFibGVEYXlzKSB8fCBkYXRhLmF2YWlsYWJsZURheXMubGVuZ3RoID09PSAwKSB7XG4gICAgZXJyb3JzLnB1c2goJ0F2YWlsYWJsZSBkYXlzIGlzIHJlcXVpcmVkIGFuZCBtdXN0IGJlIGEgbm9uLWVtcHR5IGFycmF5Jyk7XG4gIH0gZWxzZSB7XG4gICAgZGF0YS5hdmFpbGFibGVEYXlzLmZvckVhY2goKGRheTogYW55LCBpbmRleDogbnVtYmVyKSA9PiB7XG4gICAgICBpZiAoIWlzVmFsaWREYXlOYW1lKGRheSkpIHtcbiAgICAgICAgZXJyb3JzLnB1c2goYERheSBhdCBpbmRleCAke2luZGV4fSBtdXN0IGJlIGEgdmFsaWQgZGF5IG5hbWUgKE1vbmRheSwgVHVlc2RheSwgZXRjLilgKTtcbiAgICAgIH1cbiAgICB9KTtcbiAgfVxuXG4gIGlmICghZGF0YS53b3JrU3RhcnRUaW1lIHx8ICFpc1ZhbGlkVGltZUZvcm1hdChkYXRhLndvcmtTdGFydFRpbWUpKSB7XG4gICAgZXJyb3JzLnB1c2goJ1dvcmsgc3RhcnQgdGltZSBpcyByZXF1aXJlZCBhbmQgbXVzdCBiZSBpbiBmb3JtYXQgXCJISDpNTSBBTS9QTVwiJyk7XG4gIH1cblxuICBpZiAoIWRhdGEud29ya0VuZFRpbWUgfHwgIWlzVmFsaWRUaW1lRm9ybWF0KGRhdGEud29ya0VuZFRpbWUpKSB7XG4gICAgZXJyb3JzLnB1c2goJ1dvcmsgZW5kIHRpbWUgaXMgcmVxdWlyZWQgYW5kIG11c3QgYmUgaW4gZm9ybWF0IFwiSEg6TU0gQU0vUE1cIicpO1xuICB9XG5cbiAgLy8gVmFsaWRhdGUgdGhhdCBzdGFydCB0aW1lIGlzIGJlZm9yZSBlbmQgdGltZVxuICBpZiAoZGF0YS53b3JrU3RhcnRUaW1lICYmIGRhdGEud29ya0VuZFRpbWUgJiZcbiAgICBpc1ZhbGlkVGltZUZvcm1hdChkYXRhLndvcmtTdGFydFRpbWUpICYmIGlzVmFsaWRUaW1lRm9ybWF0KGRhdGEud29ya0VuZFRpbWUpKSB7XG4gICAgY29uc3Qgc3RhcnRUaW1lID0gbmV3IERhdGUoYDE5NzAtMDEtMDEgJHtkYXRhLndvcmtTdGFydFRpbWV9YCk7XG4gICAgY29uc3QgZW5kVGltZSA9IG5ldyBEYXRlKGAxOTcwLTAxLTAxICR7ZGF0YS53b3JrRW5kVGltZX1gKTtcbiAgICBpZiAoc3RhcnRUaW1lID49IGVuZFRpbWUpIHtcbiAgICAgIGVycm9ycy5wdXNoKCdXb3JrIHN0YXJ0IHRpbWUgbXVzdCBiZSBiZWZvcmUgd29yayBlbmQgdGltZScpO1xuICAgIH1cbiAgfVxuXG4gIGlmIChkYXRhLmlzUmVjdXJyaW5nID09PSB1bmRlZmluZWQgfHwgZGF0YS5pc1JlY3VycmluZyA9PT0gbnVsbCB8fCB0eXBlb2YgZGF0YS5pc1JlY3VycmluZyAhPT0gJ2Jvb2xlYW4nKSB7XG4gICAgZXJyb3JzLnB1c2goJ2lzUmVjdXJyaW5nIGlzIHJlcXVpcmVkIGFuZCBtdXN0IGJlIGEgYm9vbGVhbiB2YWx1ZScpO1xuICB9XG5cbiAgaWYgKGRhdGEudGltZXpvbmUgIT09IHVuZGVmaW5lZCkge1xuICAgIGlmICh0eXBlb2YgZGF0YS50aW1lem9uZSAhPT0gJ3N0cmluZycgfHwgZGF0YS50aW1lem9uZS50cmltKCkubGVuZ3RoID09PSAwKSB7XG4gICAgICBlcnJvcnMucHVzaCgnVGltZXpvbmUgbXVzdCBiZSBhIG5vbi1lbXB0eSBzdHJpbmcnKTtcbiAgICB9XG4gIH1cblxuICBpZiAoZGF0YS5zcGVjaWZpY0RhdGUgIT09IHVuZGVmaW5lZCkge1xuICAgIGlmICh0eXBlb2YgZGF0YS5zcGVjaWZpY0RhdGUgIT09ICdzdHJpbmcnKSB7XG4gICAgICBlcnJvcnMucHVzaCgnU3BlY2lmaWMgZGF0ZSBtdXN0IGJlIGEgc3RyaW5nIGluIFlZWVktTU0tREQgZm9ybWF0Jyk7XG4gICAgfSBlbHNlIHtcbiAgICAgIGNvbnN0IGRhdGVSZWdleCA9IC9eXFxkezR9LVxcZHsyfS1cXGR7Mn0kLztcbiAgICAgIGlmICghZGF0ZVJlZ2V4LnRlc3QoZGF0YS5zcGVjaWZpY0RhdGUpKSB7XG4gICAgICAgIGVycm9ycy5wdXNoKCdTcGVjaWZpYyBkYXRlIG11c3QgYmUgaW4gWVlZWS1NTS1ERCBmb3JtYXQnKTtcbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICByZXR1cm4gZXJyb3JzO1xufVxuXG5leHBvcnQgZnVuY3Rpb24gdmFsaWRhdGVEb2N0b3JBdmFpbGFiaWxpdHlVcGRhdGUoZGF0YTogYW55KTogc3RyaW5nW10ge1xuICBjb25zdCBlcnJvcnM6IHN0cmluZ1tdID0gW107XG5cbiAgaWYgKGRhdGEuYXZhaWxhYmxlRGF5cyAhPT0gdW5kZWZpbmVkKSB7XG4gICAgaWYgKCFBcnJheS5pc0FycmF5KGRhdGEuYXZhaWxhYmxlRGF5cykgfHwgZGF0YS5hdmFpbGFibGVEYXlzLmxlbmd0aCA9PT0gMCkge1xuICAgICAgZXJyb3JzLnB1c2goJ0F2YWlsYWJsZSBkYXlzIG11c3QgYmUgYSBub24tZW1wdHkgYXJyYXknKTtcbiAgICB9IGVsc2Uge1xuICAgICAgZGF0YS5hdmFpbGFibGVEYXlzLmZvckVhY2goKGRheTogYW55LCBpbmRleDogbnVtYmVyKSA9PiB7XG4gICAgICAgIGlmICghaXNWYWxpZERheU5hbWUoZGF5KSkge1xuICAgICAgICAgIGVycm9ycy5wdXNoKGBEYXkgYXQgaW5kZXggJHtpbmRleH0gbXVzdCBiZSBhIHZhbGlkIGRheSBuYW1lIChNb25kYXksIFR1ZXNkYXksIGV0Yy4pYCk7XG4gICAgICAgIH1cbiAgICAgIH0pO1xuICAgIH1cbiAgfVxuXG4gIGlmIChkYXRhLndvcmtTdGFydFRpbWUgIT09IHVuZGVmaW5lZCAmJiAhaXNWYWxpZFRpbWVGb3JtYXQoZGF0YS53b3JrU3RhcnRUaW1lKSkge1xuICAgIGVycm9ycy5wdXNoKCdXb3JrIHN0YXJ0IHRpbWUgbXVzdCBiZSBpbiBmb3JtYXQgXCJISDpNTSBBTS9QTVwiJyk7XG4gIH1cblxuICBpZiAoZGF0YS53b3JrRW5kVGltZSAhPT0gdW5kZWZpbmVkICYmICFpc1ZhbGlkVGltZUZvcm1hdChkYXRhLndvcmtFbmRUaW1lKSkge1xuICAgIGVycm9ycy5wdXNoKCdXb3JrIGVuZCB0aW1lIG11c3QgYmUgaW4gZm9ybWF0IFwiSEg6TU0gQU0vUE1cIicpO1xuICB9XG5cbiAgLy8gVmFsaWRhdGUgdGhhdCBzdGFydCB0aW1lIGlzIGJlZm9yZSBlbmQgdGltZSAoaWYgYm90aCBhcmUgcHJvdmlkZWQpXG4gIGlmIChkYXRhLndvcmtTdGFydFRpbWUgJiYgZGF0YS53b3JrRW5kVGltZSAmJlxuICAgIGlzVmFsaWRUaW1lRm9ybWF0KGRhdGEud29ya1N0YXJ0VGltZSkgJiYgaXNWYWxpZFRpbWVGb3JtYXQoZGF0YS53b3JrRW5kVGltZSkpIHtcbiAgICBjb25zdCBzdGFydFRpbWUgPSBuZXcgRGF0ZShgMTk3MC0wMS0wMSAke2RhdGEud29ya1N0YXJ0VGltZX1gKTtcbiAgICBjb25zdCBlbmRUaW1lID0gbmV3IERhdGUoYDE5NzAtMDEtMDEgJHtkYXRhLndvcmtFbmRUaW1lfWApO1xuICAgIGlmIChzdGFydFRpbWUgPj0gZW5kVGltZSkge1xuICAgICAgZXJyb3JzLnB1c2goJ1dvcmsgc3RhcnQgdGltZSBtdXN0IGJlIGJlZm9yZSB3b3JrIGVuZCB0aW1lJyk7XG4gICAgfVxuICB9XG5cbiAgaWYgKGRhdGEuaXNSZWN1cnJpbmcgIT09IHVuZGVmaW5lZCAmJiB0eXBlb2YgZGF0YS5pc1JlY3VycmluZyAhPT0gJ2Jvb2xlYW4nKSB7XG4gICAgZXJyb3JzLnB1c2goJ2lzUmVjdXJyaW5nIG11c3QgYmUgYSBib29sZWFuIHZhbHVlJyk7XG4gIH1cblxuICBpZiAoZGF0YS50aW1lem9uZSAhPT0gdW5kZWZpbmVkKSB7XG4gICAgaWYgKHR5cGVvZiBkYXRhLnRpbWV6b25lICE9PSAnc3RyaW5nJyB8fCBkYXRhLnRpbWV6b25lLnRyaW0oKS5sZW5ndGggPT09IDApIHtcbiAgICAgIGVycm9ycy5wdXNoKCdUaW1lem9uZSBtdXN0IGJlIGEgbm9uLWVtcHR5IHN0cmluZycpO1xuICAgIH1cbiAgfVxuXG4gIGlmIChkYXRhLnNwZWNpZmljRGF0ZSAhPT0gdW5kZWZpbmVkKSB7XG4gICAgaWYgKHR5cGVvZiBkYXRhLnNwZWNpZmljRGF0ZSAhPT0gJ3N0cmluZycpIHtcbiAgICAgIGVycm9ycy5wdXNoKCdTcGVjaWZpYyBkYXRlIG11c3QgYmUgYSBzdHJpbmcgaW4gWVlZWS1NTS1ERCBmb3JtYXQnKTtcbiAgICB9IGVsc2Uge1xuICAgICAgY29uc3QgZGF0ZVJlZ2V4ID0gL15cXGR7NH0tXFxkezJ9LVxcZHsyfSQvO1xuICAgICAgaWYgKCFkYXRlUmVnZXgudGVzdChkYXRhLnNwZWNpZmljRGF0ZSkpIHtcbiAgICAgICAgZXJyb3JzLnB1c2goJ1NwZWNpZmljIGRhdGUgbXVzdCBiZSBpbiBZWVlZLU1NLUREIGZvcm1hdCcpO1xuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIHJldHVybiBlcnJvcnM7XG59XG5cbi8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cbi8vIFRJTUUgU0xPVCBWQUxJREFUSU9OXG4vLyA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09XG5cbmV4cG9ydCBmdW5jdGlvbiB2YWxpZGF0ZVRpbWVTbG90R2VuZXJhdGUoZGF0YTogYW55KTogc3RyaW5nW10ge1xuICBjb25zdCBlcnJvcnM6IHN0cmluZ1tdID0gW107XG5cbiAgaWYgKCFkYXRhLmRvY3RvcklkIHx8IHR5cGVvZiBkYXRhLmRvY3RvcklkICE9PSAnc3RyaW5nJyB8fCBkYXRhLmRvY3RvcklkLnRyaW0oKS5sZW5ndGggPT09IDApIHtcbiAgICBlcnJvcnMucHVzaCgnRG9jdG9yIElEIGlzIHJlcXVpcmVkIGFuZCBtdXN0IGJlIGEgbm9uLWVtcHR5IHN0cmluZycpO1xuICB9XG5cbiAgaWYgKGRhdGEuc2xvdER1cmF0aW9uTWludXRlcyAhPT0gdW5kZWZpbmVkKSB7XG4gICAgaWYgKHR5cGVvZiBkYXRhLnNsb3REdXJhdGlvbk1pbnV0ZXMgIT09ICdudW1iZXInIHx8XG4gICAgICBkYXRhLnNsb3REdXJhdGlvbk1pbnV0ZXMgPD0gMCB8fCBkYXRhLnNsb3REdXJhdGlvbk1pbnV0ZXMgPiAyNDApIHtcbiAgICAgIGVycm9ycy5wdXNoKCdTbG90IGR1cmF0aW9uIG11c3QgYmUgYSBwb3NpdGl2ZSBudW1iZXIgbm90IGV4Y2VlZGluZyAyNDAgbWludXRlcyAoNCBob3VycyknKTtcbiAgICB9XG4gIH1cblxuICBpZiAoZGF0YS5icmVha0R1cmF0aW9uTWludXRlcyAhPT0gdW5kZWZpbmVkKSB7XG4gICAgaWYgKHR5cGVvZiBkYXRhLmJyZWFrRHVyYXRpb25NaW51dGVzICE9PSAnbnVtYmVyJyB8fCBkYXRhLmJyZWFrRHVyYXRpb25NaW51dGVzIDwgMCkge1xuICAgICAgZXJyb3JzLnB1c2goJ0JyZWFrIGR1cmF0aW9uIG11c3QgYmUgYSBub24tbmVnYXRpdmUgbnVtYmVyJyk7XG4gICAgfVxuICB9XG5cbiAgcmV0dXJuIGVycm9ycztcbn1cblxuLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PVxuLy8gVkFMSURBVElPTiBIRUxQRVIgRlVOQ1RJT05TXG4vLyA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09XG5cbi8qKlxuICogVmFsaWRhdGVzIGRhdGEgYW5kIHRocm93cyBWYWxpZGF0aW9uRXJyb3IgaWYgaW52YWxpZFxuICovXG5leHBvcnQgZnVuY3Rpb24gdmFsaWRhdGVBbmRUaHJvdyhkYXRhOiBhbnksIHZhbGlkYXRpb25GbjogKGRhdGE6IGFueSkgPT4gc3RyaW5nW10pOiB2b2lkIHtcbiAgY29uc3QgZXJyb3JzID0gdmFsaWRhdGlvbkZuKGRhdGEpO1xuICBpZiAoZXJyb3JzLmxlbmd0aCA+IDApIHtcbiAgICB0aHJvdyBuZXcgVmFsaWRhdGlvbkVycm9yKGVycm9ycyk7XG4gIH1cbn1cblxuLyoqXG4gKiBWYWxpZGF0ZXMgZGF0YSBhbmQgcmV0dXJucyBib29sZWFuIHJlc3VsdFxuICovXG5leHBvcnQgZnVuY3Rpb24gaXNWYWxpZChkYXRhOiBhbnksIHZhbGlkYXRpb25GbjogKGRhdGE6IGFueSkgPT4gc3RyaW5nW10pOiBib29sZWFuIHtcbiAgY29uc3QgZXJyb3JzID0gdmFsaWRhdGlvbkZuKGRhdGEpO1xuICByZXR1cm4gZXJyb3JzLmxlbmd0aCA9PT0gMDtcbn0iXX0=