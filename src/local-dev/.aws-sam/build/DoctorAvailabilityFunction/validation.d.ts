import { DoctorAvailabilityCreateRequest, DoctorAvailabilityUpdateRequest, GenerateSlotsRequest } from './types';
/**
 * Validates time format (HH:MM AM/PM)
 */
export declare function validateTimeFormat(time: string): boolean;
/**
 * Converts time string to 24-hour format for comparison
 */
export declare function convertTo24Hour(time: string): string;
/**
 * Validates that start time is before end time
 */
export declare function validateTimeRange(startTime: string, endTime: string): boolean;
/**
 * Validates date format (YYYY-MM-DD)
 */
export declare function validateDateFormat(date: string): boolean;
/**
 * Validates that date is not in the past
 */
export declare function validateFutureDate(date: string): boolean;
/**
 * Validates doctor ID format
 */
export declare function validateDoctorId(doctorId: string): boolean;
/**
 * Validates timezone format
 */
export declare function validateTimezone(timezone: string): boolean;
export declare function validateCreateRequest(data: DoctorAvailabilityCreateRequest): string[];
export declare function validateUpdateRequest(data: DoctorAvailabilityUpdateRequest): string[];
export declare function validateGenerateSlotsRequest(data: GenerateSlotsRequest): string[];
//# sourceMappingURL=validation.d.ts.map