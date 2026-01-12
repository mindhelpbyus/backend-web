/**
 * Shared Validation Pipeline
 *
 * Provides consistent request validation across all Lambda functions
 * in the telehealth platform.
 */
export interface ValidationRule<T = any> {
    field: keyof T;
    required?: boolean;
    type?: 'string' | 'number' | 'boolean' | 'array' | 'object';
    minLength?: number;
    maxLength?: number;
    min?: number;
    max?: number;
    pattern?: RegExp;
    custom?: (value: any) => string | null;
}
export interface RequestValidationResult {
    isValid: boolean;
    errors: string[];
}
export declare class ValidationService {
    /**
     * Validate an object against a set of validation rules
     */
    static validate<T extends Record<string, any>>(data: T, rules: ValidationRule<T>[]): RequestValidationResult;
    /**
     * Validate doctor basic info creation request
     */
    static validateDoctorBasicInfoCreate(data: any): RequestValidationResult;
    /**
     * Validate doctor basic info update request
     */
    static validateDoctorBasicInfoUpdate(data: any): RequestValidationResult;
    /**
     * Validate pagination parameters
     */
    static validatePaginationParams(queryParams: any): RequestValidationResult;
}
export declare const validateDoctorBasicInfoCreate: (data: any) => RequestValidationResult;
export declare const validateDoctorBasicInfoUpdate: (data: any) => RequestValidationResult;
export declare const validatePaginationParams: (queryParams: any) => RequestValidationResult;
//# sourceMappingURL=index.d.ts.map