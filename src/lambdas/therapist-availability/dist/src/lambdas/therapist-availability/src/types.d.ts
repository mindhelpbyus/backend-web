import { APIGatewayProxyResultV2 } from 'aws-lambda';
export interface ExtendedAPIGatewayProxyResultV2 extends Omit<APIGatewayProxyResultV2, 'body'> {
    statusCode: number;
    body: string;
    headers?: {
        [header: string]: boolean | number | string;
    };
}
export interface TimeSlot {
    slotId: string;
    startTime: string;
    endTime: string;
    isAvailable: boolean;
    isBooked: boolean;
    appointmentId?: string;
}
export interface DaySchedule {
    start: string;
    end: string;
}
export interface WorkSchedule {
    [day: string]: DaySchedule;
}
/**
 * Therapist availability format for API responses
 * Uses workSchedule format with day names as keys
 */
export interface DoctorAvailability {
    availabilityId: string;
    doctorId: string;
    workSchedule: WorkSchedule;
    timeSlots?: TimeSlot[];
    timezone?: string;
    isRecurring: boolean;
    createdAt: string;
    updatedAt?: string;
}
export interface DoctorAvailabilityCreateRequest {
    doctorId: string;
    workSchedule: WorkSchedule;
    timezone?: string;
    isRecurring?: boolean;
}
export interface DoctorAvailabilityUpdateRequest {
    workSchedule?: WorkSchedule;
    timezone?: string;
    isRecurring?: boolean;
}
export interface PaginationParams {
    limit?: number;
    lastEvaluatedKey?: string;
}
export interface PaginatedResponse<T> {
    items: T[];
    lastEvaluatedKey?: string;
    count: number;
}
export type DayOfWeek = 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday' | 'Sunday';
export declare const VALID_DAYS: DayOfWeek[];
//# sourceMappingURL=types.d.ts.map