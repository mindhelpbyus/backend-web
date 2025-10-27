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

export interface DoctorAvailability {
  availabilityId: string;      // Primary Key (doctorId#date or doctorId#recurring)
  doctorId: string;            // Foreign Key to DoctorBasicInfo
  availableDays: string[];     // ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']
  workStartTime: string;       // '09:00 AM'
  workEndTime: string;         // '05:00 PM'
  timeSlots: TimeSlot[];       // Generated time slots
  timezone?: string;           // Doctor's timezone
  isRecurring: boolean;        // true for weekly patterns, false for specific dates
  specificDate?: string;       // For date-specific availability (YYYY-MM-DD)
  createdAt: string;           // ISO timestamp
  updatedAt?: string;          // ISO timestamp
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
