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
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiaW5kZXguanMiLCJzb3VyY2VSb290IjoiIiwic291cmNlcyI6WyJpbmRleC50cyJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiO0FBQUE7Ozs7O0dBS0c7OztBQW1CSCxNQUFhLGlCQUFpQjtJQUU1Qjs7T0FFRztJQUNILE1BQU0sQ0FBQyxRQUFRLENBQ2IsSUFBTyxFQUNQLEtBQTBCO1FBRTFCLE1BQU0sTUFBTSxHQUFhLEVBQUUsQ0FBQztRQUU1QixLQUFLLE1BQU0sSUFBSSxJQUFJLEtBQUssRUFBRSxDQUFDO1lBQ3pCLE1BQU0sU0FBUyxHQUFHLE1BQU0sQ0FBQyxJQUFJLENBQUMsS0FBSyxDQUFDLENBQUM7WUFDckMsTUFBTSxLQUFLLEdBQUcsSUFBSSxDQUFDLElBQUksQ0FBQyxLQUFLLENBQUMsQ0FBQztZQUUvQix3QkFBd0I7WUFDeEIsSUFBSSxJQUFJLENBQUMsUUFBUSxJQUFJLENBQUMsS0FBSyxLQUFLLFNBQVMsSUFBSSxLQUFLLEtBQUssSUFBSSxJQUFJLEtBQUssS0FBSyxFQUFFLENBQUMsRUFBRSxDQUFDO2dCQUM3RSxNQUFNLENBQUMsSUFBSSxDQUFDLEdBQUcsU0FBUyxjQUFjLENBQUMsQ0FBQztnQkFDeEMsU0FBUztZQUNYLENBQUM7WUFFRCw0REFBNEQ7WUFDNUQsSUFBSSxLQUFLLEtBQUssU0FBUyxJQUFJLEtBQUssS0FBSyxJQUFJLEVBQUUsQ0FBQztnQkFDMUMsU0FBUztZQUNYLENBQUM7WUFFRCxrQkFBa0I7WUFDbEIsSUFBSSxJQUFJLENBQUMsSUFBSSxFQUFFLENBQUM7Z0JBQ2QsTUFBTSxVQUFVLEdBQUcsS0FBSyxDQUFDLE9BQU8sQ0FBQyxLQUFLLENBQUMsQ0FBQyxDQUFDLENBQUMsT0FBTyxDQUFDLENBQUMsQ0FBQyxPQUFPLEtBQUssQ0FBQztnQkFDakUsSUFBSSxVQUFVLEtBQUssSUFBSSxDQUFDLElBQUksRUFBRSxDQUFDO29CQUM3QixNQUFNLENBQUMsSUFBSSxDQUFDLEdBQUcsU0FBUyxvQkFBb0IsSUFBSSxDQUFDLElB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UUFDbEQsTUFBTSxlQUFlLEdBQUcsRUFBRSxHQUFHLFdBQVcsRUFBRSxDQUFDO1FBQzNDLElBQUksZUFBZSxDQUFDLEtBQUssS0FBSyxTQUFTLEVBQUUsQ0FBQztZQUN4QyxlQUFlLENBQUMsS0FBSyxHQUFHLFFBQVEsQ0FBQyxlQUFlLENBQUMsS0FBSyxDQUFDLENBQUM7UUFDMUQsQ0FBQztRQUVELE9BQU8sSUFBSSxDQUFDLFFBQVEsQ0FBQyxlQUFlLEVBQUUsS0FBSyxDQUFDLENBQUM7SUFDL0MsQ0FBQztDQUNGO0FBeFVELDhDQXdVQztBQUVELCtDQUErQztBQUN4QyxNQUFNLDZCQUE2QixHQUFHLENBQUMsSUFBUyxFQUEyQixFQUFFO0lBQ2xGLE9BQU8saUJBQWlCLENBQUMsNkJBQTZCLENBQUMsSUFBSSxDQUFDLENBQUM7QUFDL0QsQ0FBQyxDQUFDO0FBRlcsUUFBQSw2QkFBNkIsaUNBRXhDO0FBRUssTUFBTSw2QkFBNkIsR0FBRyxDQUFDLElBQVMsRUFBMkIsRUFBRTtJQUNsRixPQUFPLGlCQUFpQixDQUFDLDZCQUE2QixDQUFDLElBQUksQ0FBQyxDQUFDO0FBQy9ELENBQUMsQ0FBQztBQUZXLFFBQUEsNkJBQTZCLGlDQUV4QztBQUVLLE1BQU0sd0JBQXdCLEdBQUcsQ0FBQyxXQUFnQixFQUEyQixFQUFFO0lBQ3BGLE9BQU8saUJBQWlCLENBQUMsd0JBQXdCLENBQUMsV0FBVyxDQUFDLENBQUM7QUFDakUsQ0FBQyxDQUFDO0FBRlcsUUFBQSx3QkFBd0IsNEJBRW5DIiwic291cmNlc0NvbnRlbnQiOlsiLyoqXG4gKiBTaGFyZWQgVmFsaWRhdGlvbiBQaXBlbGluZVxuICogXG4gKiBQcm92aWRlcyBjb25zaXN0ZW50IHJlcXVlc3QgdmFsaWRhdGlvbiBhY3Jvc3MgYWxsIExhbWJkYSBmdW5jdGlvbnNcbiAqIGluIHRoZSB0ZWxlaGVhbHRoIHBsYXRmb3JtLlxuICovXG5cbmV4cG9ydCBpbnRlcmZhY2UgVmFsaWRhdGlvblJ1bGU8VCA9IGFueT4ge1xuICBmaWVsZDoga2V5b2YgVDtcbiAgcmVxdWlyZWQ/OiBib29sZWFuO1xuICB0eXBlPzogJ3N0cmluZycgfCAnbnVtYmVyJyB8ICdib29sZWFuJyB8ICdhcnJheScgfCAnb2JqZWN0JztcbiAgbWluTGVuZ3RoPzogbnVtYmVyO1xuICBtYXhMZW5ndGg/OiBudW1iZXI7XG4gIG1pbj86IG51bWJlcjtcbiAgbWF4PzogbnVtYmVyO1xuICBwYXR0ZXJuPzogUmVnRXhwO1xuICBjdXN0b20/OiAodmFsdWU6IGFueSkgPT4gc3RyaW5nIHwgbnVsbDtcbn1cblxuZXhwb3J0IGludGVyZmFjZSBSZXF1ZXN0VmFsaWRhdGlvblJlc3VsdCB7XG4gIGlzVmFsaWQ6IGJvb2xlYW47XG4gIGVycm9yczogc3RyaW5nW107XG59XG5cbmV4cG9ydCBjbGFzcyBWYWxpZGF0aW9uU2VydmljZSB7XG4gIFxuICAvKipcbiAgICogVmFsaWRhdGUgYW4gb2JqZWN0IGFnYWluc3QgYSBzZXQgb2YgdmFsaWRhdGlvbiBydWxlc1xuICAgKi9cbiAgc3RhdGljIHZhbGlkYXRlPFQgZXh0ZW5kcyBSZWNvcmQ8c3RyaW5nLCBhbnk+PihcbiAgICBkYXRhOiBULFxuICAgIHJ1bGVzOiBWYWxpZGF0aW9uUnVsZTxUPltdXG4gICk6IFJlcXVlc3RWYWxpZGF0aW9uUmVzdWx0IHtcbiAgICBjb25zdCBlcnJvcnM6IHN0cmluZ1tdID0gW107XG5cbiAgICBmb3IgKGNvbnN0IHJ1bGUgb2YgcnVsZXMpIHtcbiAgICAgIGNvbnN0IGZpZWxkTmFtZSA9IFN0cmluZyhydWxlLmZpZWxkKTtcbiAgICAgIGNvbnN0IHZhbHVlID0gZGF0YVtydWxlLmZpZWxkXTtcbiAgICAgIFxuICAgICAgLy8gQ2hlY2sgcmVxdWlyZWQgZmllbGRzXG4gICAgICBpZiAocnVsZS5yZXF1aXJlZCAmJiAodmFsdWUgPT09IHVuZGVmaW5lZCB8fCB2YWx1ZSA9PT0gbnVsbCB8fCB2YWx1ZSA9PT0gJycpKSB7XG4gICAgICAgIGVycm9ycy5wdXNoKGAke2ZpZWxkTmFtZX0gaXMgcmVxdWlyZWRgKTtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG5cbiAgICAgIC8vIFNraXAgdmFsaWRhdGlvbiBpZiBmaWVsZCBpcyBub3QgcHJvdmlkZWQgYW5kIG5vdCByZXF1aXJlZFxuICAgICAgaWYgKHZhbHVlID09PSB1bmRlZmluZWQgfHwgdmFsdWUgPT09IG51bGwpIHtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG5cbiAgICAgIC8vIFR5cGUgdmFsaWRhdGlvblxuICAgICAgaWYgKHJ1bGUudHlwZSkge1xuICAgICAgICBjb25zdCBhY3R1YWxUeXBlID0gQXJyYXkuaXNBcnJheSh2YWx1ZSkgPyAnYXJyYXknIDogdHlwZW9mIHZhbHVlO1xuICAgICAgICBpZiAoYWN0dWFsVHlwZSAhPT0gcnVsZS50eXBlKSB7XG4gICAgICAgICAgZXJyb3JzLnB1c2goYCR7ZmllbGROYW1lfSBtdXN0IGJlIG9mIHR5cGUgJHtydWxlLnR5cGV9YCk7XG4gICAgICAgICAgY29udGludWU7XG4gICAgICAgIH1cbiAgICAgIH1cblxuICAgICAgLy8gU3RyaW5nIHZhbGlkYXRpb25zXG4gICAgICBpZiAodHlwZW9mIHZhbHVlID09PSAnc3RyaW5nJykge1xuICAgICAgICBpZiAocnVsZS5taW5MZW5ndGggIT09IHVuZGVmaW5lZCAmJiB2YWx1ZS5sZW5ndGggPCBydWxlLm1pbkxlbmd0aCkge1xuICAgICAgICAgIGVycm9ycy5wdXNoKGAke2ZpZWxkTmFtZX0gbXVzdCBiZSBhdCBsZWFzdCAke3J1bGUubWluTGVuZ3RofSBjaGFyYWN0ZXJzIGxvbmdgKTtcbiAgICAgICAgfVxuICAgICAgICBcbiAgICAgICAgaWYgKHJ1bGUubWF4TGVuZ3RoICE9PSB1bmRlZmluZWQgJiYgdmFsdWUubGVuZ3RoID4gcnVsZS5tYXhMZW5ndGgpIHtcbiAgICAgICAgICBlcnJvcnMucHVzaChgJHtmaWVsZE5hbWV9IG11c3QgYmUgbm8gbW9yZSB0aGFuICR7cnVsZS5tYXhMZW5ndGh9IGNoYXJhY3RlcnMgbG9uZ2ApO1xuICAgICAgICB9XG4gICAgICAgIFxuICAgICAgICBpZiAocnVsZS5wYXR0ZXJuICYmICFydWxlLnBhdHRlcm4udGVzdCh2YWx1ZSkpIHtcbiAgICAgICAgICBlcnJvcnMucHVzaChgJHtmaWVsZE5hbWV9IGZvcm1hdCBpcyBpbnZhbGlkYCk7XG4gICAgICAgIH1cbiAgICAgIH1cblxuICAgICAgLy8gTnVtYmVyIHZhbGlkYXRpb25zXG4gICAgICBpZiAodHlwZW9mIHZhbHVlID09PSAnbnVtYmVyJykge1xuICAgICAgICBpZiAocnVsZS5taW4gIT09IHVuZGVmaW5lZCAmJiB2YWx1ZSA8IHJ1bGUubWluKSB7XG4gICAgICAgICAgZXJyb3JzLnB1c2goYCR7ZmllbGROYW1lfSBtdXN0IGJlIGF0IGxlYXN0ICR7cnVsZS5taW59YCk7XG4gICAgICAgIH1cbiAgICAgICAgXG4gICAgICAgIGlmIChydWxlLm1heCAhPT0gdW5kZWZpbmVkICYmIHZhbHVlID4gcnVsZS5tYXgpIHtcbiAgICAgICAgICBlcnJvcnMucHVzaChgJHtmaWVsZE5hbWV9IG11c3QgYmUgbm8gbW9yZSB0aGFuICR7cnVsZS5tYXh9YCk7XG4gICAgICAgIH1cbiAgICAgIH1cblxuICAgICAgLy8gQ3VzdG9tIHZhbGlkYXRpb25cbiAgICAgIGlmIChydWxlLmN1c3RvbSkge1xuICAgICAgICBjb25zdCBjdXN0b21FcnJvciA9IHJ1bGUuY3VzdG9tKHZhbHVlKTtcbiAgICAgICAgaWYgKGN1c3RvbUVycm9yKSB7XG4gICAgICAgICAgZXJyb3JzLnB1c2goY3VzdG9tRXJyb3IpO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgfVxuXG4gICAgcmV0dXJuIHtcbiAgICAgIGlzVmFsaWQ6IGVycm9ycy5sZW5ndGggPT09IDAsXG4gICAgICBlcnJvcnNcbiAgICB9O1xuICB9XG5cbiAgLyoqXG4gICAqIFZhbGlkYXRlIGRvY3RvciBiYXNpYyBpbmZvIGNyZWF0aW9uIHJlcXVlc3RcbiAgICovXG4gIHN0YXRpYyB2YWxpZGF0ZURvY3RvckJhc2ljSW5mb0NyZWF0ZShkYXRhOiBhbnkpOiBSZXF1ZXN0VmFsaWRhdGlvblJlc3VsdCB7XG4gICAgY29uc3QgcnVsZXM6IFZhbGlkYXRpb25SdWxlW10gPSBbXG4gICAgICB7XG4gICAgICAgIGZpZWxkOiAnbmFtZScsXG4gICAgICAgIHJlcXVpcmVkOiB0cnVlLFxuICAgICAgICB0eXBlOiAnc3RyaW5nJyxcbiAgICAgICAgbWluTGVuZ3RoOiAyLFxuICAgICAgICBtYXhMZW5ndGg6IDEwMCxcbiAgICAgICAgY3VzdG9tOiAodmFsdWU6IHN0cmluZykgPT4ge1xuICAgICAgICAgIGlmICh2YWx1ZSAmJiB2YWx1ZS50cmltKCkubGVuZ3RoIDwgMikge1xuICAgICAgICAgICAgcmV0dXJuICdOYW1lIG11c3QgYmUgYXQgbGVhc3QgMiBjaGFyYWN0ZXJzIGxvbmcgYWZ0ZXIgdHJpbW1pbmcgd2hpdGVzcGFjZSc7XG4gICAgICAgICAgfVxuICAgICAgICAgIHJldHVybiBudWxsO1xuICAgICAgICB9XG4gICAgICB9LFxuICAgICAge1xuICAgICAgICBmaWVsZDogJ3RpdGxlJyxcbiAgICAgICAgcmVxdWlyZWQ6IHRydWUsXG4gICAgICAgIHR5cGU6ICdzdHJpbmcnLFxuICAgICAgICBtaW5MZW5ndGg6IDIsXG4gICAgICAgIG1heExlbmd0aDogMTAwLFxuICAgICAgICBjdXN0b206ICh2YWx1ZTogc3RyaW5nKSA9PiB7XG4gICAgICAgICAgaWYgKHZhbHVlICYmIHZhbHVlLnRyaW0oKS5sZW5ndGggPCAyKSB7XG4gICAgICAgICAgICByZXR1cm4gJ1RpdGxlIG11c3QgYmUgYXQgbGVhc3QgMiBjaGFyYWN0ZXJzIGxvbmcgYWZ0ZXIgdHJpbW1pbmcgd2hpdGVzcGFjZSc7XG4gICAgICAgICAgfVxuICAgICAgICAgIHJldHVybiBudWxsO1xuICAgICAgICB9XG4gICAgICB9LFxuICAgICAge1xuICAgICAgICBmaWVsZDogJ2xvY2F0aW9uJyxcbiAgICAgICAgcmVxdWlyZWQ6IHRydWUsXG4gICAgICAgIHR5cGU6ICdzdHJpbmcnLFxuICAgICAgICBtaW5MZW5ndGg6IDIsXG4gICAgICAgIG1heExlbmd0aDogMTAwLFxuICAgICAgICBjdXN0b206ICh2YWx1ZTogc3RyaW5nKSA9PiB7XG4gICAgICAgICAgaWYgKHZhbHVlICYmIHZhbHVlLnRyaW0oKS5sZW5ndGggPCAyKSB7XG4gICAgICAgICAgICByZXR1cm4gJ0xvY2F0aW9uIG11c3QgYmUgYXQgbGVhc3QgMiBjaGFyYWN0ZXJzIGxvbmcgYWZ0ZXIgdHJpbW1pbmcgd2hpdGVzcGFjZSc7XG4gICAgICAgICAgfVxuICAgICAgICAgIHJldHVybiBudWxsO1xuICAgICAgICB9XG4gICAgICB9LFxuICAgICAge1xuICAgICAgICBmaWVsZDogJ3JhdGluZycsXG4gICAgICAgIHJlcXVpcmVkOiB0cnVlLFxuICAgICAgICB0eXBlOiAnbnVtYmVyJyxcbiAgICAgICAgbWluOiAwLFxuICAgICAgICBtYXg6IDVcbiAgICAgIH0sXG4gICAgICB7XG4gICAgICAgIGZpZWxkOiAneWVhcnNFeHBlcmllbmNlJyxcbiAgICAgICAgcmVxdWlyZWQ6IHRydWUsXG4gICAgICAgIHR5cGU6ICdudW1iZXInLFxuICAgICAgICBtaW46IDAsXG4gICAgICAgIG1heDogNTBcbiAgICAgIH0sXG4gICAgICB7XG4gICAgICAgIGZpZWxkOiAnaW1hZ2VQYXRoJyxcbiAgICAgICAgcmVxdWlyZWQ6IHRydWUsXG4gICAgICAgIHR5cGU6ICdzdHJpbmcnLFxuICAgICAgICBtaW5MZW5ndGg6IDEsXG4gICAgICAgIG1heExlbmd0aDogNTAwLFxuICAgICAgICBjdXN0b206ICh2YWx1ZTogc3RyaW5nKSA9PiB7XG4gICAgICAgICAgaWYgKHZhbHVlICYmIHZhbHVlLnRyaW0oKS5sZW5ndGggPT09IDApIHtcbiAgICAgICAgICAgIHJldHVybiAnSW1hZ2UgcGF0aCBjYW5ub3QgYmUgZW1wdHknO1xuICAgICAgICAgIH1cbiAgICAgICAgICByZXR1cm4gbnVsbDtcbiAgICAgICAgfVxuICAgICAgfSxcbiAgICAgIHtcbiAgICAgICAgZmllbGQ6ICdnZW5kZXInLFxuICAgICAgICByZXF1aXJlZDogdHJ1ZSxcbiAgICAgICAgdHlwZTogJ3N0cmluZycsXG4gICAgICAgIGN1c3RvbTogKHZhbHVlOiBzdHJpbmcpID0+IHtcbiAgICAgICAgICBpZiAoIXZhbHVlIHx8IHZhbHVlLnRyaW0oKS5sZW5ndGggPT09IDApIHtcbiAgICAgICAgICAgIHJldHVybiAnR2VuZGVyIGlzIHJlcXVpcmVkJztcbiAgICAgICAgICB9XG4gICAgICAgICAgY29uc3QgdmFsaWRHZW5kZXJzID0gWydNYWxlJywgJ0ZlbWFsZScsICdPdGhlcicsICdQcmVmZXIgbm90IHRvIHNheSddO1xuICAgICAgICAgIGlmICghdmFsaWRHZW5kZXJzLmluY2x1ZGVzKHZhbHVlKSkge1xuICAgICAgICAgICAgcmV0dXJuIGBHZW5kZXIgbXVzdCBiZSBvbmUgb2Y6ICR7dmFsaWRHZW5kZXJzLmpvaW4oJywgJyl9YDtcbiAgICAgICAgICB9XG4gICAgICAgICAgcmV0dXJuIG51bGw7XG4gICAgICAgIH1cbiAgICAgIH0sXG4gICAgICB7XG4gICAgICAgIGZpZWxkOiAnbGFuZ3VhZ2UnLFxuICAgICAgICByZXF1aXJlZDogdHJ1ZSxcbiAgICAgICAgdHlwZTogJ2FycmF5JyxcbiAgICAgICAgY3VzdG9tOiAodmFsdWU6IHN0cmluZ1tdKSA9PiB7XG4gICAgICAgICAgaWYgKCFBcnJheS5pc0FycmF5KHZhbHVlKSB8fCB2YWx1ZS5sZW5ndGggPT09IDApIHtcbiAgICAgICAgICAgIHJldHVybiAnTGFuZ3VhZ2UgaXMgcmVxdWlyZWQgYW5kIG11c3QgYmUgYSBub24tZW1wdHkgYXJyYXknO1xuICAgICAgICAgIH1cbiAgICAgICAgICBjb25zdCB2YWxpZExhbmd1YWdlcyA9IFsnRW5nbGlzaCcsICdTcGFuaXNoJywgJ0ZyZW5jaCcsICdHZXJtYW4nLCAnSXRhbGlhbicsICdQb3J0dWd1ZXNlJywgJ0NoaW5lc2UnLCAnSmFwYW5lc2UnLCAnS29yZWFuJywgJ0FyYWJpYycsICdIaW5kaScsICdSdXNzaWFuJ107XG4gICAgICAgICAgZm9yIChjb25zdCBsYW5nIG9mIHZhbHVlKSB7XG4gICAgICAgICAgICBpZiAodHlwZW9mIGxhbmcgIT09ICdzdHJpbmcnIHx8IGxhbmcudHJpbSgpLmxlbmd0aCA9PT0gMCkge1xuICAgICAgICAgICAgICByZXR1cm4gJ0FsbCBsYW5ndWFnZSBlbnRyaWVzIG11c3QgYmUgbm9uLWVtcHR5IHN0cmluZ3MnO1xuICAgICAgICAgICAgfVxuICAgICAgICAgICAgaWYgKCF2YWxpZExhbmd1YWdlcy5pbmNsdWRlcyhsYW5nKSkge1xuICAgICAgICAgICAgICByZXR1cm4gYEludmFsaWQgbGFuZ3VhZ2U6ICR7bGFuZ30uIFZhbGlkIGxhbmd1YWdlcyBhcmU6ICR7dmFsaWRMYW5ndWFnZXMuam9pbignLCAnKX1gO1xuICAgICAgICAgICAgfVxuICAgICAgICAgIH1cbiAgICAgICAgICByZXR1cm4gbnVsbDtcbiAgICAgICAgfVxuICAgICAgfVxuICAgIF07XG5cbiAgICByZXR1cm4gdGhpcy52YWxpZGF0ZShkYXRhLCBydWxlcyk7XG4gIH1cblxuICAvKipcbiAgICogVmFsaWRhdGUgZG9jdG9yIGJhc2ljIGluZm8gdXBkYXRlIHJlcXVlc3RcbiAgICovXG4gIHN0YXRpYyB2YWxpZGF0ZURvY3RvckJhc2ljSW5mb1VwZGF0ZShkYXRhOiBhbnkpOiBSZXF1ZXN0VmFsaWRhdGlvblJlc3VsdCB7XG4gICAgY29uc3QgcnVsZXM6IFZhbGlkYXRpb25SdWxlW10gPSBbXG4gICAgICB7XG4gICAgICAgIGZpZWxkOiAnbmFtZScsXG4gICAgICAgIHR5cGU6ICdzdHJpbmcnLFxuICAgICAgICBtaW5MZW5ndGg6IDIsXG4gICAgICAgIG1heExlbmd0aDogMTAwLFxuICAgICAgICBjdXN0b206ICh2YWx1ZTogc3RyaW5nKSA9PiB7XG4gICAgICAgICAgaWYgKHZhbHVlICE9PSB1bmRlZmluZWQgJiYgdmFsdWUudHJpbSgpLmxlbmd0aCA8IDIpIHtcbiAgICAgICAgICAgIHJldHVybiAnTmFtZSBtdXN0IGJlIGF0IGxlYXN0IDIgY2hhcmFjdGVycyBsb25nIGFmdGVyIHRyaW1taW5nIHdoaXRlc3BhY2UnO1xuICAgICAgICAgIH1cbiAgICAgICAgICByZXR1cm4gbnVsbDtcbiAgICAgICAgfVxuICAgICAgfSxcbiAgICAgIHtcbiAgICAgICAgZmllbGQ6ICd0aXRsZScsXG4gICAgICAgIHR5cGU6ICdzdHJpbmcnLFxuICAgICAgICBtaW5MZW5ndGg6IDIsXG4gICAgICAgIG1heExlbmd0aDogMTAwLFxuICAgICAgICBjdXN0b206ICh2YWx1ZTogc3RyaW5nKSA9PiB7XG4gICAgICAgICAgaWYgKHZhbHVlICE9PSB1bmRlZmluZWQgJiYgdmFsdWUudHJpbSgpLmxlbmd0aCA8IDIpIHtcbiAgICAgICAgICAgIHJldHVybiAnVGl0bGUgbXVzdCBiZSBhdCBsZWFzdCAyIGNoYXJhY3RlcnMgbG9uZyBhZnRlciB0cmltbWluZyB3aGl0ZXNwYWNlJztcbiAgICAgICAgICB9XG4gICAgICAgICAgcmV0dXJuIG51bGw7XG4gICAgICAgIH1cbiAgICAgIH0sXG4gICAgICB7XG4gICAgICAgIGZpZWxkOiAnbG9jYXRpb24nLFxuICAgICAgICB0eXBlOiAnc3RyaW5nJyxcbiAgICAgICAgbWluTGVuZ3RoOiAyLFxuICAgICAgICBtYXhMZW5ndGg6IDEwMCxcbiAgICAgICAgY3VzdG9tOiAodmFsdWU6IHN0cmluZykgPT4ge1xuICAgICAgICAgIGlmICh2YWx1ZSAhPT0gdW5kZWZpbmVkICYmIHZhbHVlLnRyaW0oKS5sZW5ndGggPCAyKSB7XG4gICAgICAgICAgICByZXR1cm4gJ0xvY2F0aW9uIG11c3QgYmUgYXQgbGVhc3QgMiBjaGFyYWN0ZXJzIGxvbmcgYWZ0ZXIgdHJpbW1pbmcgd2hpdGVzcGFjZSc7XG4gICAgICAgICAgfVxuICAgICAgICAgIHJldHVybiBudWxsO1xuICAgICAgICB9XG4gICAgICB9LFxuICAgICAge1xuICAgICAgICBmaWVsZDogJ3JhdGluZycsXG4gICAgICAgIHR5cGU6ICdudW1iZXInLFxuICAgICAgICBtaW46IDAsXG4gICAgICAgIG1heDogNVxuICAgICAgfSxcbiAgICAgIHtcbiAgICAgICAgZmllbGQ6ICd5ZWFyc0V4cGVyaWVuY2UnLFxuICAgICAgICB0eXBlOiAnbnVtYmVyJyxcbiAgICAgICAgbWluOiAwLFxuICAgICAgICBtYXg6IDUwXG4gICAgICB9LFxuICAgICAge1xuICAgICAgICBmaWVsZDogJ2ltYWdlUGF0aCcsXG4gICAgICAgIHR5cGU6ICdzdHJpbmcnLFxuICAgICAgICBtaW5MZW5ndGg6IDEsXG4gICAgICAgIG1heExlbmd0aDogNTAwLFxuICAgICAgICBjdXN0b206ICh2YWx1ZTogc3RyaW5nKSA9PiB7XG4gICAgICAgICAgaWYgKHZhbHVlICE9PSB1bmRlZmluZWQgJiYgdmFsdWUudHJpbSgpLmxlbmd0aCA9PT0gMCkge1xuICAgICAgICAgICAgcmV0dXJuICdJbWFnZSBwYXRoIGNhbm5vdCBiZSBlbXB0eSc7XG4gICAgICAgICAgfVxuICAgICAgICAgIHJldHVybiBudWxsO1xuICAgICAgICB9XG4gICAgICB9LFxuICAgICAge1xuICAgICAgICBmaWVsZDogJ2lzQWN0aXZlJyxcbiAgICAgICAgdHlwZTogJ2Jvb2xlYW4nXG4gICAgICB9LFxuICAgICAge1xuICAgICAgICBmaWVsZDogJ2dlbmRlcicsXG4gICAgICAgIHR5cGU6ICdzdHJpbmcnLFxuICAgICAgICBjdXN0b206ICh2YWx1ZTogc3RyaW5nKSA9PiB7XG4gICAgICAgICAgaWYgKHZhbHVlICE9PSB1bmRlZmluZWQpIHtcbiAgICAgICAgICAgIGlmICh0eXBlb2YgdmFsdWUgIT09ICdzdHJpbmcnIHx8IHZhbHVlLnRyaW0oKS5sZW5ndGggPT09IDApIHtcbiAgICAgICAgICAgICAgcmV0dXJuICdHZW5kZXIgbXVzdCBiZSBhIG5vbi1lbXB0eSBzdHJpbmcnO1xuICAgICAgICAgICAgfVxuICAgICAgICAgICAgY29uc3QgdmFsaWRHZW5kZXJzID0gWydNYWxlJywgJ0ZlbWFsZScsICdPdGhlcicsICdQcmVmZXIgbm90IHRvIHNheSddO1xuICAgICAgICAgICAgaWYgKCF2YWxpZEdlbmRlcnMuaW5jbHVkZXModmFsdWUpKSB7XG4gICAgICAgICAgICAgIHJldHVybiBgR2VuZGVyIG11c3QgYmUgb25lIG9mOiAke3ZhbGlkR2VuZGVycy5qb2luKCcsICcpfWA7XG4gICAgICAgICAgICB9XG4gICAgICAgICAgfVxuICAgICAgICAgIHJldHVybiBudWxsO1xuICAgICAgICB9XG4gICAgICB9LFxuICAgICAge1xuICAgICAgICBmaWVsZDogJ2xhbmd1YWdlJyxcbiAgICAgICAgdHlwZTogJ2FycmF5JyxcbiAgICAgICAgY3VzdG9tOiAodmFsdWU6IHN0cmluZ1tdKSA9PiB7XG4gICAgICAgICAgaWYgKHZhbHVlICE9PSB1bmRlZmluZWQpIHtcbiAgICAgICAgICAgIGlmICghQXJyYXkuaXNBcnJheSh2YWx1ZSkgfHwgdmFsdWUubGVuZ3RoID09PSAwKSB7XG4gICAgICAgICAgICAgIHJldHVybiAnTGFuZ3VhZ2UgbXVzdCBiZSBhIG5vbi1lbXB0eSBhcnJheSc7XG4gICAgICAgICAgICB9XG4gICAgICAgICAgICBjb25zdCB2YWxpZExhbmd1YWdlcyA9IFsnRW5nbGlzaCcsICdTcGFuaXNoJywgJ0ZyZW5jaCcsICdHZXJtYW4nLCAnSXRhbGlhbicsICdQb3J0dWd1ZXNlJywgJ0NoaW5lc2UnLCAnSmFwYW5lc2UnLCAnS29yZWFuJywgJ0FyYWJpYycsICdIaW5kaScsICdSdXNzaWFuJ107XG4gICAgICAgICAgICBmb3IgKGNvbnN0IGxhbmcgb2YgdmFsdWUpIHtcbiAgICAgICAgICAgICAgaWYgKHR5cGVvZiBsYW5nICE9PSAnc3RyaW5nJyB8fCBsYW5nLnRyaW0oKS5sZW5ndGggPT09IDApIHtcbiAgICAgICAgICAgICAgICByZXR1cm4gJ0FsbCBsYW5ndWFnZSBlbnRyaWVzIG11c3QgYmUgbm9uLWVtcHR5IHN0cmluZ3MnO1xuICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgIGlmICghdmFsaWRMYW5ndWFnZXMuaW5jbHVkZXMobGFuZykpIHtcbiAgICAgICAgICAgICAgICByZXR1cm4gYEludmFsaWQgbGFuZ3VhZ2U6ICR7bGFuZ30uIFZhbGlkIGxhbmd1YWdlcyBhcmU6ICR7dmFsaWRMYW5ndWFnZXMuam9pbignLCAnKX1gO1xuICAgICAgICAgICAgICB9XG4gICAgICAgICAgICB9XG4gICAgICAgICAgfVxuICAgICAgICAgIHJldHVybiBudWxsO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgXTtcblxuICAgIHJldHVybiB0aGlzLnZhbGlkYXRlKGRhdGEsIHJ1bGVzKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBWYWxpZGF0ZSBwYWdpbmF0aW9uIHBhcmFtZXRlcnNcbiAgICovXG4gIHN0YXRpYyB2YWxpZGF0ZVBhZ2luYXRpb25QYXJhbXMocXVlcnlQYXJhbXM6IGFueSk6IFJlcXVlc3RWYWxpZGF0aW9uUmVzdWx0IHtcbiAgICBjb25zdCBydWxlczogVmFsaWRhdGlvblJ1bGVbXSA9IFtcbiAgICAgIHtcbiAgICAgICAgZmllbGQ6ICdsaW1pdCcsXG4gICAgICAgIHR5cGU6ICdudW1iZXInLFxuICAgICAgICBtaW46IDEsXG4gICAgICAgIG1heDogMTAwLFxuICAgICAgICBjdXN0b206ICh2YWx1ZTogYW55KSA9PiB7XG4gICAgICAgICAgaWYgKHZhbHVlICE9PSB1bmRlZmluZWQpIHtcbiAgICAgICAgICAgIGNvbnN0IHBhcnNlZCA9IHBhcnNlSW50KHZhbHVlKTtcbiAgICAgICAgICAgIGlmIChpc05hTihwYXJzZWQpKSB7XG4gICAgICAgICAgICAgIHJldHVybiAnTGltaXQgbXVzdCBiZSBhIHZhbGlkIG51bWJlcic7XG4gICAgICAgICAgICB9XG4gICAgICAgICAgfVxuICAgICAgICAgIHJldHVybiBudWxsO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgXTtcblxuICAgIC8vIENvbnZlcnQgc3RyaW5nIHZhbHVlcyB0byBudW1iZXJzIGZvciB2YWxpZGF0aW9uXG4gICAgY29uc3QgcHJvY2Vzc2VkUGFyYW1zID0geyAuLi5xdWVyeVBhcmFtcyB9O1xuICAgIGlmIChwcm9jZXNzZWRQYXJhbXMubGltaXQgIT09IHVuZGVmaW5lZCkge1xuICAgICAgcHJvY2Vzc2VkUGFyYW1zLmxpbWl0ID0gcGFyc2VJbnQocHJvY2Vzc2VkUGFyYW1zLmxpbWl0KTtcbiAgICB9XG5cbiAgICByZXR1cm4gdGhpcy52YWxpZGF0ZShwcm9jZXNzZWRQYXJhbXMsIHJ1bGVzKTtcbiAgfVxufVxuXG4vLyBDb252ZW5pZW5jZSBmdW5jdGlvbnMgZm9yIGNvbW1vbiB2YWxpZGF0aW9uc1xuZXhwb3J0IGNvbnN0IHZhbGlkYXRlRG9jdG9yQmFzaWNJbmZvQ3JlYXRlID0gKGRhdGE6IGFueSk6IFJlcXVlc3RWYWxpZGF0aW9uUmVzdWx0ID0+IHtcbiAgcmV0dXJuIFZhbGlkYXRpb25TZXJ2aWNlLnZhbGlkYXRlRG9jdG9yQmFzaWNJbmZvQ3JlYXRlKGRhdGEpO1xufTtcblxuZXhwb3J0IGNvbnN0IHZhbGlkYXRlRG9jdG9yQmFzaWNJbmZvVXBkYXRlID0gKGRhdGE6IGFueSk6IFJlcXVlc3RWYWxpZGF0aW9uUmVzdWx0ID0+IHtcbiAgcmV0dXJuIFZhbGlkYXRpb25TZXJ2aWNlLnZhbGlkYXRlRG9jdG9yQmFzaWNJbmZvVXBkYXRlKGRhdGEpO1xufTtcblxuZXhwb3J0IGNvbnN0IHZhbGlkYXRlUGFnaW5hdGlvblBhcmFtcyA9IChxdWVyeVBhcmFtczogYW55KTogUmVxdWVzdFZhbGlkYXRpb25SZXN1bHQgPT4ge1xuICByZXR1cm4gVmFsaWRhdGlvblNlcnZpY2UudmFsaWRhdGVQYWdpbmF0aW9uUGFyYW1zKHF1ZXJ5UGFyYW1zKTtcbn07Il19