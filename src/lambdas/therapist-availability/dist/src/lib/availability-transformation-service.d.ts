import { WorkSchedule } from '../lambdas/therapist-availability/src/types';
export interface DoctorAvailabilityFormat {
    availabilityId: string;
    therapistId: string;
    workSchedule: WorkSchedule;
    timezone?: string;
    isRecurring: boolean;
    createdAt: string;
    updatedAt?: string;
}
/**
 * Transforms availability data between API format and Prisma storage format
 */
export declare class AvailabilityTransformationService {
    /**
     * Transform API request to Prisma weekly schedule format
     * Converts workSchedule directly to storage format
     */
    static transformAvailabilityToWeeklySchedule(workSchedule: WorkSchedule): WorkSchedule;
    /**
     * Transform Prisma weekly schedule back to API response format
     * Used for API responses
     */
    static transformWeeklyScheduleToDoctorAvailability(doctorId: string, weeklySchedule: WorkSchedule | null | undefined, timezone?: string): DoctorAvailabilityFormat;
    /**
     * Validate availability data format
     */
    static validateAvailabilityFormat(availability: any): {
        isValid: boolean;
        errors: string[];
    };
    /**
     * Merge multiple availability records into a single weekly schedule
     */
    static mergeAvailabilities(availabilities: DoctorAvailabilityFormat[]): WorkSchedule;
}
//# sourceMappingURL=availability-transformation-service.d.ts.map