export interface WeeklySchedule {
    [day: string]: {
        startTime: string;
        endTime: string;
        isAvailable: boolean;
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
export declare class AvailabilityService {
    private prisma;
    /**
     * Get therapist availability schedule
     */
    getTherapistAvailability(userId: number): Promise<{
        userId: number;
        timezone: string;
        weeklySchedule: string | number | true | import("@prisma/client/runtime/library").JsonObject | import("@prisma/client/runtime/library").JsonArray;
    } | null>;
    /**
     * Set therapist weekly schedule (recurring availability)
     */
    setWeeklySchedule(userId: number, weeklySchedule: WeeklySchedule): Promise<{
        user: {
            id: number;
            email: string;
            isActive: boolean;
            createdAt: Date;
            updatedAt: Date;
            cognitoId: string | null;
            firstName: string;
            lastName: string;
            role: string;
            gender: string | null;
            dateOfBirth: Date | null;
            profilePhoto: string | null;
            organizationId: number | null;
        };
    } & {
        timezone: string;
        createdAt: Date;
        updatedAt: Date;
        userId: number;
        title: string | null;
        licenseNumber: string | null;
        licenseState: string | null;
        licenseExpiration: Date | null;
        npi: string | null;
        clinicalSpecialties: string[];
        therapeuticModalities: string[];
        languagesSpoken: string[];
        sessionLengthsOffered: number[];
        acceptedInsurances: string[];
        sessionFees: number | null;
        bio: string | null;
        yearsOfExperience: number | null;
        location: string | null;
        rating: number | null;
        acceptingNewClients: boolean;
        weeklySchedule: import("@prisma/client/runtime/library").JsonValue | null;
    }>;
    /**
     * Update therapist timezone
     */
    updateTimezone(userId: number, timezone: string): Promise<{
        user: {
            id: number;
            email: string;
            isActive: boolean;
            createdAt: Date;
            updatedAt: Date;
            cognitoId: string | null;
            firstName: string;
            lastName: string;
            role: string;
            gender: string | null;
            dateOfBirth: Date | null;
            profilePhoto: string | null;
            organizationId: number | null;
        };
    } & {
        timezone: string;
        createdAt: Date;
        updatedAt: Date;
        userId: number;
        title: string | null;
        licenseNumber: string | null;
        licenseState: string | null;
        licenseExpiration: Date | null;
        npi: string | null;
        clinicalSpecialties: string[];
        therapeuticModalities: string[];
        languagesSpoken: string[];
        sessionLengthsOffered: number[];
        acceptedInsurances: string[];
        sessionFees: number | null;
        bio: string | null;
        yearsOfExperience: number | null;
        location: string | null;
        rating: number | null;
        acceptingNewClients: boolean;
        weeklySchedule: import("@prisma/client/runtime/library").JsonValue | null;
    }>;
    /**
     * Add availability for a specific day
     */
    addDayAvailability(userId: number, day: string, startTime: string, endTime: string): Promise<({
        user: {
            id: number;
            email: string;
            isActive: boolean;
            createdAt: Date;
            updatedAt: Date;
            cognitoId: string | null;
            firstName: string;
            lastName: string;
            role: string;
            gender: string | null;
            dateOfBirth: Date | null;
            profilePhoto: string | null;
            organizationId: number | null;
        };
    } & {
        timezone: string;
        createdAt: Date;
        updatedAt: Date;
        userId: number;
        title: string | null;
        licenseNumber: string | null;
        licenseState: string | null;
        licenseExpiration: Date | null;
        npi: string | null;
        clinicalSpecialties: string[];
        therapeuticModalities: string[];
        languagesSpoken: string[];
        sessionLengthsOffered: number[];
        acceptedInsurances: string[];
        sessionFees: number | null;
        bio: string | null;
        yearsOfExperience: number | null;
        location: string | null;
        rating: number | null;
        acceptingNewClients: boolean;
        weeklySchedule: import("@prisma/client/runtime/library").JsonValue | null;
    }) | null>;
    /**
     * Remove availability for a specific day
     */
    removeDayAvailability(userId: number, day: string): Promise<({
        user: {
            id: number;
            email: string;
            isActive: boolean;
            createdAt: Date;
            updatedAt: Date;
            cognitoId: string | null;
            firstName: string;
            lastName: string;
            role: string;
            gender: string | null;
            dateOfBirth: Date | null;
            profilePhoto: string | null;
            organizationId: number | null;
        };
    } & {
        timezone: string;
        createdAt: Date;
        updatedAt: Date;
        userId: number;
        title: string | null;
        licenseNumber: string | null;
        licenseState: string | null;
        licenseExpiration: Date | null;
        npi: string | null;
        clinicalSpecialties: string[];
        therapeuticModalities: string[];
        languagesSpoken: string[];
        sessionLengthsOffered: number[];
        acceptedInsurances: string[];
        sessionFees: number | null;
        bio: string | null;
        yearsOfExperience: number | null;
        location: string | null;
        rating: number | null;
        acceptingNewClients: boolean;
        weeklySchedule: import("@prisma/client/runtime/library").JsonValue | null;
    }) | null>;
    /**
     * Generate time slots for a specific date based on weekly schedule
     */
    generateTimeSlots(date: Date, daySchedule: {
        startTime: string;
        endTime: string;
        isAvailable: boolean;
    }, slotDurationMinutes?: number): TimeSlot[];
    /**
     * Get available time slots for a therapist on a specific date
     */
    getAvailableSlots(userId: number, date: Date, slotDurationMinutes?: number): Promise<TimeSlot[]>;
    /**
     * Check if a specific time slot is available
     */
    isTimeSlotAvailable(userId: number, startTime: Date, endTime: Date): Promise<boolean>;
    /**
     * Get therapist availability for a date range
     */
    getAvailabilityRange(userId: number, startDate: Date, endDate: Date): Promise<any>;
    /**
     * Helper: Get day name from date
     */
    private getDayName;
}
