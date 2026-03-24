"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.validateCreateRequest = validateCreateRequest;
exports.validateUpdateRequest = validateUpdateRequest;
exports.validateServiceType = validateServiceType;
exports.validateDoctorId = validateDoctorId;
const validation_1 = require("../../../shared/validation");
const VALID_SERVICE_TYPES = ['video', 'chat', 'phone', 'in-person'];
function validateCreateRequest(data) {
    const rules = [
        {
            field: 'doctorId',
            required: true,
            type: 'string',
            minLength: 1,
            maxLength: 100,
            custom: (value) => {
                if (value && value.trim().length === 0) {
                    return 'doctorId cannot be empty';
                }
                return null;
            }
        },
        {
            field: 'type',
            required: true,
            type: 'string',
            custom: (value) => {
                if (value && !VALID_SERVICE_TYPES.includes(value)) {
                    return `type must be one of: ${VALID_SERVICE_TYPES.join(', ')}`;
                }
                return null;
            }
        },
        {
            field: 'pricePerHour',
            required: true,
            type: 'number',
            min: 0,
            custom: (value) => {
                if (typeof value === 'number' && !Number.isInteger(value)) {
                    return 'pricePerHour must be an integer (price in cents)';
                }
                return null;
            }
        },
        {
            field: 'iconPath',
            required: true,
            type: 'string',
            minLength: 1,
            maxLength: 500,
            custom: (value) => {
                if (value && value.trim().length === 0) {
                    return 'iconPath cannot be empty';
                }
                return null;
            }
        },
        {
            field: 'displayName',
            required: true,
            type: 'string',
            minLength: 1,
            maxLength: 100,
            custom: (value) => {
                if (value && value.trim().length === 0) {
                    return 'displayName cannot be empty';
                }
                return null;
            }
        },
        {
            field: 'description',
            type: 'string',
            maxLength: 500
        },
        {
            field: 'duration',
            type: 'number',
            min: 1,
            max: 480,
            custom: (value) => {
                if (value !== undefined && typeof value === 'number' && !Number.isInteger(value)) {
                    return 'duration must be an integer (minutes)';
                }
                return null;
            }
        }
    ];
    const result = validation_1.ValidationService.validate(data, rules);
    return result.errors;
}
function validateUpdateRequest(data) {
    // At least one field must be provided for update
    const updateFields = ['pricePerHour', 'isEnabled', 'iconPath', 'displayName', 'description', 'duration'];
    const hasValidField = updateFields.some(field => data[field] !== undefined);
    if (!hasValidField) {
        return ['At least one field must be provided for update'];
    }
    const rules = [
        {
            field: 'pricePerHour',
            type: 'number',
            min: 0,
            custom: (value) => {
                if (value !== undefined && typeof value === 'number' && !Number.isInteger(value)) {
                    return 'pricePerHour must be an integer (price in cents)';
                }
                return null;
            }
        },
        {
            field: 'isEnabled',
            type: 'boolean'
        },
        {
            field: 'iconPath',
            type: 'string',
            minLength: 1,
            maxLength: 500,
            custom: (value) => {
                if (value !== undefined && value.trim().length === 0) {
                    return 'iconPath cannot be empty';
                }
                return null;
            }
        },
        {
            field: 'displayName',
            type: 'string',
            minLength: 1,
            maxLength: 100,
            custom: (value) => {
                if (value !== undefined && value.trim().length === 0) {
                    return 'displayName cannot be empty';
                }
                return null;
            }
        },
        {
            field: 'description',
            type: 'string',
            maxLength: 500
        },
        {
            field: 'duration',
            type: 'number',
            min: 1,
            max: 480,
            custom: (value) => {
                if (value !== undefined && typeof value === 'number' && !Number.isInteger(value)) {
                    return 'duration must be an integer (minutes)';
                }
                return null;
            }
        }
    ];
    const result = validation_1.ValidationService.validate(data, rules);
    return result.errors;
}
function validateServiceType(type) {
    return VALID_SERVICE_TYPES.includes(type);
}
function validateDoctorId(doctorId) {
    return typeof doctorId === 'string' && doctorId.trim().length > 0;
}
//# sourceMappingURL=validation.js.map