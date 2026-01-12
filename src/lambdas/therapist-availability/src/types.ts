import { APIGatewayProxyResultV2, APIGatewayProxyEventV2 } from 'aws-lambda';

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
  start: string;  // '09:00' (24-hour format)
  end: string;    // '17:00' (24-hour format)
}

export interface WorkSchedule {
  [day: string]: DaySchedule;  // e.g., { "Monday": { "start": "09:00", "end": "17:00" } }
}

/**
 * Therapist availability format for API responses
 * Uses workSchedule format with day names as keys
 */
export interface DoctorAvailability {
  availabilityId: string;      // Primary Key (therapistId#recurring)
  doctorId: string;            // API field name (maps to therapistId internally)
  workSchedule: WorkSchedule;  // { "Monday": { "start": "09:00", "end": "17:00" }, ... }
  timeSlots?: TimeSlot[];      // Generated time slots (optional)
  timezone?: string;           // Therapist's timezone
  isRecurring: boolean;        // true for weekly patterns
  createdAt: string;           // ISO timestamp
  updatedAt?: string;          // ISO timestamp
}

export interface DoctorAvailabilityCreateRequest {
  doctorId: string;            // API field name (maps to therapistId internally)
  workSchedule: WorkSchedule;  // { "Monday": { "start": "09:00", "end": "17:00" }, ... }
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

export const VALID_DAYS: DayOfWeek[] = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
