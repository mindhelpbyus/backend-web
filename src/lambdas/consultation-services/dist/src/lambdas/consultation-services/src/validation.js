"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.validateCreateRequest = validateCreateRequest;
exports.validateUpdateRequest = validateUpdateRequest;
exports.validateServiceType = validateServiceType;
exports.validateDoctorId = validateDoctorId;
const VALID_SERVICE_TYPES = ['video', 'chat', 'phone', 'in-person'];
function validateCreateRequest(data) {
    const errors = [];
    // Required fields validation
    if (!data.doctorId || typeof data.doctorId !== 'string' || data.doctorId.trim() === '') {
        errors.push('doctorId is required and must be a non-empty string');
    }
    if (!data.type || typeof data.type !== 'string') {
        errors.push('type is required and must be a string');
    }
    else if (!VALID_SERVICE_TYPES.includes(data.type)) {
        errors.push(`type must be one of: ${VALID_SERVICE_TYPES.join(', ')}`);
    }
    if (data.pricePerHour === undefined || data.pricePerHour === null) {
        errors.push('pricePerHour is required');
    }
    else if (typeof data.pricePerHour !== 'number' || data.pricePerHour < 0) {
        errors.push('pricePerHour must be a non-negative number');
    }
    else if (!Number.isInteger(data.pricePerHour)) {
        errors.push('pricePerHour must be an integer (price in cents)');
    }
    if (!data.iconPath || typeof data.iconPath !== 'string' || data.iconPath.trim() === '') {
        errors.push('iconPath is required and must be a non-empty string');
    }
    if (!data.displayName || typeof data.displayName !== 'string' || data.displayName.trim() === '') {
        errors.push('displayName is required and must be a non-empty string');
    }
    // Optional fields validation
    if (data.description !== undefined && (typeof data.description !== 'string' || data.description.length > 500)) {
        errors.push('description must be a string with maximum 500 characters');
    }
    if (data.duration !== undefined) {
        if (typeof data.duration !== 'number' || data.duration <= 0 || !Number.isInteger(data.duration)) {
            errors.push('duration must be a positive integer (minutes)');
        }
        else if (data.duration > 480) { // 8 hours max
            errors.push('duration cannot exceed 480 minutes (8 hours)');
        }
    }
    return errors;
}
function validateUpdateRequest(data) {
    const errors = [];
    // At least one field must be provided for update
    const updateFields = ['pricePerHour', 'isEnabled', 'iconPath', 'displayName', 'description', 'duration'];
    const hasValidField = updateFields.some(field => data[field] !== undefined);
    if (!hasValidField) {
        errors.push('At least one field must be provided for update');
    }
    // Validate individual fields if provided
    if (data.pricePerHour !== undefined) {
        if (typeof data.pricePerHour !== 'number' || data.pricePerHour < 0) {
            errors.push('pricePerHour must be a non-negative number');
        }
        else if (!Number.isInteger(data.pricePerHour)) {
            errors.push('pricePerHour must be an integer (price in cents)');
        }
    }
    if (data.isEnabled !== undefined && typeof data.isEnabled !== 'boolean') {
        errors.push('isEnabled must be a boolean');
    }
    if (data.iconPath !== undefined && (typeof data.iconPath !== 'string' || data.iconPath.trim() === '')) {
        errors.push('iconPath must be a non-empty string');
    }
    if (data.displayName !== undefined && (typeof data.displayName !== 'string' || data.displayName.trim() === '')) {
        errors.push('displayName must be a non-empty string');
    }
    if (data.description !== undefined && (typeof data.description !== 'string' || data.description.length > 500)) {
        errors.push('description must be a string with maximum 500 characters');
    }
    if (data.duration !== undefined) {
        if (typeof data.duration !== 'number' || data.duration <= 0 || !Number.isInteger(data.duration)) {
            errors.push('duration must be a positive integer (minutes)');
        }
        else if (data.duration > 480) { // 8 hours max
            errors.push('duration cannot exceed 480 minutes (8 hours)');
        }
    }
    return errors;
}
function validateServiceType(type) {
    return VALID_SERVICE_TYPES.includes(type);
}
function validateDoctorId(doctorId) {
    return typeof doctorId === 'string' && doctorId.trim().length > 0;
}
//# sourceMappingURL=validation.js.map