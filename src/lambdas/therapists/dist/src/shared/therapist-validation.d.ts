/**
 * Validation Schemas for Normalized Doctor Data Models
 *
 * This file contains validation functions and schemas for all doctor-related data types.
 * Each validation function returns an array of error messages, empty array means valid.
 */
import { ConsultationType } from './doctor-schemas';
export declare class ValidationError extends Error {
    errors: string[];
    constructor(errors: string[]);
}
/**
 * Validates if a string is a valid email format
 */
export declare function isValidEmail(email: string): boolean;
/**
 * Validates if a string is a valid UUID format
 */
export declare function isValidUUID(uuid: string): boolean;
/**
 * Validates if a string is a valid ISO timestamp
 */
export declare function isValidISOTimestamp(timestamp: string): boolean;
/**
 * Validates if a time string is in valid format (e.g., "09:00 AM", "05:30 PM")
 */
export declare function isValidTimeFormat(time: string): boolean;
/**
 * Validates if a rating is within valid range (0-5)
 */
export declare function isValidRating(rating: number): boolean;
/**
 * Validates if a day name is valid
 */
export declare function isValidDayName(day: string): boolean;
/**
 * Validates if a consultation type is valid
 */
export declare function isValidConsultationType(type: string): type is ConsultationType;
export declare function validateDoctorBasicInfoCreate(data: any): string[];
export declare function validateDoctorBasicInfoUpdate(data: any): string[];
export declare function validateDoctorProfileCreate(data: any): string[];
export declare function validateDoctorProfileUpdate(data: any): string[];
export declare function validateReviewCreate(data: any): string[];
export declare function validateReviewUpdate(data: any): string[];
export declare function validateConsultationServiceCreate(data: any): string[];
export declare function validateConsultationServiceUpdate(data: any): string[];
export declare function validateDoctorAvailabilityCreate(data: any): string[];
export declare function validateDoctorAvailabilityUpdate(data: any): string[];
export declare function validateTimeSlotGenerate(data: any): string[];
/**
 * Validates data and throws ValidationError if invalid
 */
export declare function validateAndThrow(data: any, validationFn: (data: any) => string[]): void;
/**
 * Validates data and returns boolean result
 */
export declare function isValid(data: any, validationFn: (data: any) => string[]): boolean;
//# sourceMappingURL=therapist-validation.d.ts.map