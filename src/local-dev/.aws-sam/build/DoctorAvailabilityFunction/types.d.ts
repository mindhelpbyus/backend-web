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
export interface DoctorAvailability {
    availabilityId: string;
    doctorId: string;
    availableDays: string[];
    workStartTime: string;
    workEndTime: string;
    timeSlots: TimeSlot[];
    timezone?: string;
    isRecurring: boolean;
    specificDate?: string;
    createdAt: string;
    updatedAt?: string;
}
export interface DoctorAvailabilityCreateRequest {
    doctorId: string;
    availableDays: string[];
    workStartTime: string;
    workEndTime: string;
    timezone?: string;
    isRecurring: boolean;
    specificDate?: string;
}
export interface DoctorAvailabilityUpdateRequest {
    availableDays?: string[];
    workStartTime?: string;
    workEndTime?: string;
    timezone?: string;
    isRecurring?: boolean;
    specificDate?: string;
}
export interface GenerateSlotsRequest {
    slotDurationMinutes?: number;
    breakDurationMinutes?: number;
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