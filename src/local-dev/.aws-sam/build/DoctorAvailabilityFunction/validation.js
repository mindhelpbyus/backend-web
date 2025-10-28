"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.validateTimeFormat = validateTimeFormat;
exports.convertTo24Hour = convertTo24Hour;
exports.validateTimeRange = validateTimeRange;
exports.validateDateFormat = validateDateFormat;
exports.validateFutureDate = validateFutureDate;
exports.validateDoctorId = validateDoctorId;
exports.validateTimezone = validateTimezone;
exports.validateCreateRequest = validateCreateRequest;
exports.validateUpdateRequest = validateUpdateRequest;
exports.validateGenerateSlotsRequest = validateGenerateSlotsRequest;
const types_1 = require("./types");
/**
 * Validates time format (HH:MM AM/PM)
 */
function validateTimeFormat(time) {
    const timeRegex = /^(0?[1-9]|1[0-2]):[0-5][0-9] (AM|PM)$/i;
    return timeRegex.test(time);
}
/**
 * Converts time string to 24-hour format for comparison
 */
function convertTo24Hour(time) {
    const [timePart, period] = time.split(' ');
    const [hours, minutes] = timePart.split(':');
    let hour24 = parseInt(hours);
    if (period.toUpperCase() === 'PM' && hour24 !== 12) {
        hour24 += 12;
    }
    else if (period.toUpperCase() === 'AM' && hour24 === 12) {
        hour24 = 0;
    }
    return `${hour24.toString().padStart(2, '0')}:${minutes}`;
}
/**
 * Validates that start time is before end time
 */
function validateTimeRange(startTime, endTime) {
    if (!validateTimeFormat(startTime) || !validateTimeFormat(endTime)) {
        return false;
    }
    const start24 = convertTo24Hour(startTime);
    const end24 = convertTo24Hour(endTime);
    return start24 < end24;
}
/**
 * Validates date format (YYYY-MM-DD)
 */
function validateDateFormat(date) {
    const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
    if (!dateRegex.test(date)) {
        return false;
    }
    const parsedDate = new Date(date);
    return parsedDate instanceof Date && !isNaN(parsedDate.getTime());
}
/**
 * Validates that date is not in the past
 */
function validateFutureDate(date) {
    const inputDate = new Date(date);
    const today = new Date();
    today.setHours(0, 0, 0, 0); // Reset time to start of day
    return inputDate >= today;
}
/**
 * Validates doctor ID format
 */
function validateDoctorId(doctorId) {
    return typeof doctorId === 'string' && doctorId.trim().length > 0;
}
/**
 * Validates timezone format
 */
function validateTimezone(timezone) {
    try {
        Intl.DateTimeFormat(undefined, { timeZone: timezone });
        return true;
    }
    catch (error) {
        return false;
    }
}
function validateCreateRequest(data) {
    const errors = [];
    // Validate required fields
    if (!data.doctorId || !validateDoctorId(data.doctorId)) {
        errors.push("Doctor ID is required and must be a valid string");
    }
    if (!data.availableDays || !Array.isArray(data.availableDays) || data.availableDays.length === 0) {
        errors.push("Available days is required and must be a non-empty array");
    }
    else {
        // Validate each day
        const invalidDays = data.availableDays.filter(day => !types_1.VALID_DAYS.includes(day));
        if (invalidDays.length > 0) {
            errors.push(`Invalid days: ${invalidDays.join(', ')}. Valid days are: ${types_1.VALID_DAYS.join(', ')}`);
        }
        // Check for duplicates
        const uniqueDays = new Set(data.availableDays);
        if (uniqueDays.size !== data.availableDays.length) {
            errors.push("Available days cannot contain duplicates");
        }
    }
    if (!data.workStartTime || !validateTimeFormat(data.workStartTime)) {
        errors.push("Work start time is required and must be in format 'HH:MM AM/PM'");
    }
    if (!data.workEndTime || !validateTimeFormat(data.workEndTime)) {
        errors.push("Work end time is required and must be in format 'HH:MM AM/PM'");
    }
    // Validate time range if both times are valid
    if (data.workStartTime && data.workEndTime &&
        validateTimeFormat(data.workStartTime) && validateTimeFormat(data.workEndTime)) {
        if (!validateTimeRange(data.workStartTime, data.workEndTime)) {
            errors.push("Work start time must be before work end time");
        }
    }
    if (data.timezone !== undefined && data.timezone !== null) {
        if (typeof data.timezone !== 'string' || !validateTimezone(data.timezone)) {
            errors.push("Timezone must be a valid timezone identifier (e.g., 'America/New_York')");
        }
    }
    if (typeof data.isRecurring !== 'boolean') {
        errors.push("isRecurring is required and must be a boolean");
    }
    // Validate specific date if provided
    if (data.specificDate !== undefined && data.specificDate !== null) {
        if (typeof data.specificDate !== 'string' || !validateDateFormat(data.specificDate)) {
            errors.push("Specific date must be in format 'YYYY-MM-DD'");
        }
        else if (!validateFutureDate(data.specificDate)) {
            errors.push("Specific date cannot be in the past");
        }
    }
    // Business logic validation
    if (!data.isRecurring && !data.specificDate) {
        errors.push("Non-recurring availability must have a specific date");
    }
    if (data.isRecurring && data.specificDate) {
        errors.push("Recurring availability cannot have a specific date");
    }
    return errors;
}
function validateUpdateRequest(data) {
    const errors = [];
    if (data.availableDays !== undefined) {
        if (!Array.isArray(data.availableDays) || data.availableDays.length === 0) {
            errors.push("Available days must be a non-empty array");
        }
        else {
            // Validate each day
            const invalidDays = data.availableDays.filter(day => !types_1.VALID_DAYS.includes(day));
            if (invalidDays.length > 0) {
                errors.push(`Invalid days: ${invalidDays.join(', ')}. Valid days are: ${types_1.VALID_DAYS.join(', ')}`);
            }
            // Check for duplicates
            const uniqueDays = new Set(data.availableDays);
            if (uniqueDays.size !== data.availableDays.length) {
                errors.push("Available days cannot contain duplicates");
            }
        }
    }
    if (data.workStartTime !== undefined) {
        if (!validateTimeFormat(data.workStartTime)) {
            errors.push("Work start time must be in format 'HH:MM AM/PM'");
        }
    }
    if (data.workEndTime !== undefined) {
        if (!validateTimeFormat(data.workEndTime)) {
            errors.push("Work end time must be in format 'HH:MM AM/PM'");
        }
    }
    // Validate time range if both times are provided
    if (data.workStartTime && data.workEndTime) {
        if (!validateTimeRange(data.workStartTime, data.workEndTime)) {
            errors.push("Work start time must be before work end time");
        }
    }
    if (data.timezone !== undefined && data.timezone !== null) {
        if (typeof data.timezone !== 'string' || !validateTimezone(data.timezone)) {
            errors.push("Timezone must be a valid timezone identifier (e.g., 'America/New_York')");
        }
    }
    if (data.isRecurring !== undefined) {
        if (typeof data.isRecurring !== 'boolean') {
            errors.push("isRecurring must be a boolean");
        }
    }
    if (data.specificDate !== undefined && data.specificDate !== null) {
        if (typeof data.specificDate !== 'string' || !validateDateFormat(data.specificDate)) {
            errors.push("Specific date must be in format 'YYYY-MM-DD'");
        }
        else if (!validateFutureDate(data.specificDate)) {
            errors.push("Specific date cannot be in the past");
        }
    }
    return errors;
}
function validateGenerateSlotsRequest(data) {
    const errors = [];
    if (data.slotDurationMinutes !== undefined) {
        if (typeof data.slotDurationMinutes !== 'number' ||
            data.slotDurationMinutes < 15 ||
            data.slotDurationMinutes > 240) {
            errors.push("Slot duration must be a number between 15 and 240 minutes");
        }
    }
    if (data.breakDurationMinutes !== undefined) {
        if (typeof data.breakDurationMinutes !== 'number' ||
            data.breakDurationMinutes < 0 ||
            data.breakDurationMinutes > 60) {
            errors.push("Break duration must be a number between 0 and 60 minutes");
        }
    }
    return errors;
}
//# sourceMappingURL=validation.js.map