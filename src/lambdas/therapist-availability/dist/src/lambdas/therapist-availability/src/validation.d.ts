import { DoctorAvailabilityCreateRequest, DoctorAvailabilityUpdateRequest, WorkSchedule } from './types';
/**
 * Validates time format (HH:MM in 24-hour format)
 */
export declare function validateTimeFormat24Hour(time: string): boolean;
/**
 * Validates that start time is before end time (24-hour format)
 */
export declare function validateTimeRange24Hour(startTime: string, endTime: string): boolean;
/**
 * Validates work schedule format
 */
export declare function validateWorkSchedule(schedule: WorkSchedule): string[];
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
//# sourceMappingURL=validation.d.ts.map