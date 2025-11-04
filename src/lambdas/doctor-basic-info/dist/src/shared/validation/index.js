"use strict";
/**
 * Shared Validation Pipeline
 *
 * Provides consistent request validation across all Lambda functions
 * in the telehealth platform.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.validatePaginationParams = exports.validateDoctorBasicInfoUpdate = exports.validateDoctorBasicInfoCreate = exports.ValidationService = void 0;
class ValidationService {
    /**
     * Validate an object against a set of validation rules
     */
    static validate(data, rules) {
        const errors = [];
        for (const rule of rules) {
            const fieldName = String(rule.field);
            const value = data[rule.field];
            // Check required fields
            if (rule.required && (value === undefined || value === null || value === '')) {
                errors.push(`${fieldName} is required`);
                continue;
            }
            // Skip validation if field is not provided and not required
            if (value === undefined || value === null) {
                continue;
            }
            // Type validation
            if (rule.type) {
                const actualType = Array.isArray(value) ? 'array' : typeof value;
                if (actualType !== rule.type) {
                    errors.push(`${fieldName} must be of type ${rule.type}`);
                    continue;
                }
            }
            // String validations
            if (typeof value === 'string') {
                if (rule.minLength !== undefined && value.length < rule.minLength) {
                    errors.push(`${fieldName} must be at least ${rule.minLength} characters long`);
                }
                if (rule.maxLength !== undefined && value.length > rule.maxLength) {
                    errors.push(`${fieldName} must be no more than ${rule.maxLength} characters long`);
                }
                if (rule.pattern && !rule.pattern.test(value)) {
                    errors.push(`${fieldName} format is invalid`);
                }
            }
            // Number validations
            if (typeof value === 'number') {
                if (rule.min !== undefined && value < rule.min) {
                    errors.push(`${fieldName} must be at least ${rule.min}`);
                }
                if (rule.max !== undefined && value > rule.max) {
                    errors.push(`${fieldName} must be no more than ${rule.max}`);
                }
            }
            // Custom validation
            if (rule.custom) {
                const customError = rule.custom(value);
                if (customError) {
                    errors.push(customError);
                }
            }
        }
        return {
            isValid: errors.length === 0,
            errors
        };
    }
    /**
     * Validate doctor basic info creation request
     */
    static validateDoctorBasicInfoCreate(data) {
        const rules = [
            {
                field: 'name',
                required: true,
                type: 'string',
                minLength: 2,
                maxLength: 100,
                custom: (value) => {
                    if (value && value.trim().length < 2) {
                        return 'Name must be at least 2 characters long after trimming whitespace';
                    }
                    return null;
                }
            },
            {
                field: 'title',
                required: true,
                type: 'string',
                minLength: 2,
                maxLength: 100,
                custom: (value) => {
                    if (value && value.trim().length < 2) {
                        return 'Title must be at least 2 characters long after trimming whitespace';
                    }
                    return null;
                }
            },
            {
                field: 'location',
                required: true,
                type: 'string',
                minLength: 2,
                maxLength: 100,
                custom: (value) => {
                    if (value && value.trim().length < 2) {
                        return 'Location must be at least 2 characters long after trimming whitespace';
                    }
                    return null;
                }
            },
            {
                field: 'rating',
                required: true,
                type: 'number',
                min: 0,
                max: 5
            },
            {
                field: 'yearsExperience',
                required: true,
                type: 'number',
                min: 0,
                max: 50
            },
            {
                field: 'imagePath',
                required: true,
                type: 'string',
                minLength: 1,
                maxLength: 500,
                custom: (value) => {
                    if (value && value.trim().length === 0) {
                        return 'Image path cannot be empty';
                    }
                    return null;
                }
            },
            {
                field: 'gender',
                required: true,
                type: 'string',
                custom: (value) => {
                    if (!value || value.trim().length === 0) {
                        return 'Gender is required';
                    }
                    const validGenders = ['Male', 'Female', 'Other', 'Prefer not to say'];
                    if (!validGenders.includes(value)) {
                        return `Gender must be one of: ${validGenders.join(', ')}`;
                    }
                    return null;
                }
            },
            {
                field: 'language',
                required: true,
                type: 'array',
                custom: (value) => {
                    if (!Array.isArray(value) || value.length === 0) {
                        return 'Language is required and must be a non-empty array';
                    }
                    const validLanguages = ['English', 'Spanish', 'French', 'German', 'Italian', 'Portuguese', 'Chinese', 'Japanese', 'Korean', 'Arabic', 'Hindi', 'Russian'];
                    for (const lang of value) {
                        if (typeof lang !== 'string' || lang.trim().length === 0) {
                            return 'All language entries must be non-empty strings';
                        }
                        if (!validLanguages.includes(lang)) {
                            return `Invalid language: ${lang}. Valid languages are: ${validLanguages.join(', ')}`;
                        }
                    }
                    return null;
                }
            }
        ];
        return this.validate(data, rules);
    }
    /**
     * Validate doctor basic info update request
     */
    static validateDoctorBasicInfoUpdate(data) {
        const rules = [
            {
                field: 'name',
                type: 'string',
                minLength: 2,
                maxLength: 100,
                custom: (value) => {
                    if (value !== undefined && value.trim().length < 2) {
                        return 'Name must be at least 2 characters long after trimming whitespace';
                    }
                    return null;
                }
            },
            {
                field: 'title',
                type: 'string',
                minLength: 2,
                maxLength: 100,
                custom: (value) => {
                    if (value !== undefined && value.trim().length < 2) {
                        return 'Title must be at least 2 characters long after trimming whitespace';
                    }
                    return null;
                }
            },
            {
                field: 'location',
                type: 'string',
                minLength: 2,
                maxLength: 100,
                custom: (value) => {
                    if (value !== undefined && value.trim().length < 2) {
                        return 'Location must be at least 2 characters long after trimming whitespace';
                    }
                    return null;
                }
            },
            {
                field: 'rating',
                type: 'number',
                min: 0,
                max: 5
            },
            {
                field: 'yearsExperience',
                type: 'number',
                min: 0,
                max: 50
            },
            {
                field: 'imagePath',
                type: 'string',
                minLength: 1,
                maxLength: 500,
                custom: (value) => {
                    if (value !== undefined && value.trim().length === 0) {
                        return 'Image path cannot be empty';
                    }
                    return null;
                }
            },
            {
                field: 'isActive',
                type: 'boolean'
            },
            {
                field: 'gender',
                type: 'string',
                custom: (value) => {
                    if (value !== undefined) {
                        if (typeof value !== 'string' || value.trim().length === 0) {
                            return 'Gender must be a non-empty string';
                        }
                        const validGenders = ['Male', 'Female', 'Other', 'Prefer not to say'];
                        if (!validGenders.includes(value)) {
                            return `Gender must be one of: ${validGenders.join(', ')}`;
                        }
                    }
                    return null;
                }
            },
            {
                field: 'language',
                type: 'array',
                custom: (value) => {
                    if (value !== undefined) {
                        if (!Array.isArray(value) || value.length === 0) {
                            return 'Language must be a non-empty array';
                        }
                        const validLanguages = ['English', 'Spanish', 'French', 'German', 'Italian', 'Portuguese', 'Chinese', 'Japanese', 'Korean', 'Arabic', 'Hindi', 'Russian'];
                        for (const lang of value) {
                            if (typeof lang !== 'string' || lang.trim().length === 0) {
                                return 'All language entries must be non-empty strings';
                            }
                            if (!validLanguages.includes(lang)) {
                                return `Invalid language: ${lang}. Valid languages are: ${validLanguages.join(', ')}`;
                            }
                        }
                    }
                    return null;
                }
            }
        ];
        return this.validate(data, rules);
    }
    /**
     * Validate pagination parameters
     */
    static validatePaginationParams(queryParams) {
        const rules = [
            {
                field: 'limit',
                type: 'number',
                min: 1,
                max: 100,
                custom: (value) => {
                    if (value !== undefined) {
                        const parsed = parseInt(value);
                        if (isNaN(parsed)) {
                            return 'Limit must be a valid number';
                        }
                    }
                    return null;
                }
            }
        ];
        // Convert string values to numbers for validation
        const processedParams = { ...queryParams };
        if (processedParams.limit !== undefined) {
            processedParams.limit = parseInt(processedParams.limit);
        }
        return this.validate(processedParams, rules);
    }
}
exports.ValidationService = ValidationService;
// Convenience functions for common validations
const validateDoctorBasicInfoCreate = (data) => {
    return ValidationService.validateDoctorBasicInfoCreate(data);
};
exports.validateDoctorBasicInfoCreate = validateDoctorBasicInfoCreate;
const validateDoctorBasicInfoUpdate = (data) => {
    return ValidationService.validateDoctorBasicInfoUpdate(data);
};
exports.validateDoctorBasicInfoUpdate = validateDoctorBasicInfoUpdate;
const validatePaginationParams = (queryParams) => {
    return ValidationService.validatePaginationParams(queryParams);
};
exports.validatePaginationParams = validatePaginationParams;
//# sourceMappingURL=index.js.map