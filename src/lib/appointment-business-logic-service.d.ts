import { PrismaClient, Appointment, User } from '@prisma/client';
/**
 * Appointment business logic service
 * Handles scheduling conflict validation, status transitions, and video room management
 */
export declare class AppointmentBusinessLogicService {
    private prisma;
    constructor(prisma: PrismaClient);
    /**
     * Validate appointment status transition
     */
    validateStatusTransition(currentStatus: string, newStatus: string): {
        isValid: boolean;
        error?: string;
    };
    /**
     * Check for scheduling conflicts for a therapist
     * Returns detailed conflict information
     */
    checkSchedulingConflicts(therapistId: number, startTime: Date, endTime: Date, excludeAppointmentId?: number): Promise<{
        hasConflicts: boolean;
        conflicts: Appointment[];
        message?: string;
    }>;
    /**
     * Validate appointment can be scheduled
     * Checks therapist availability, client availability, and conflicts
     */
    validateAppointmentScheduling(therapistId: number, clientId: number | undefined, startTime: Date, endTime: Date, excludeAppointmentId?: number): Promise<{
        isValid: boolean;
        errors: string[];
    }>;
    /**
     * Create video room for appointment
     * Generates video room URL and ID
     */
    createVideoRoom(appointmentId: number): Promise<{
        videoRoomUrl: string;
        videoRoomId: string;
    }>;
    /**
     * Update appointment with video room information
     */
    updateAppointmentWithVideoRoom(appointmentId: number): Promise<Appointment>;
    /**
     * Transition appointment status with validation
     */
    transitionAppointmentStatus(appointmentId: number, newStatus: string): Promise<Appointment>;
    /**
     * Get appointment availability for a therapist on a specific date
     */
    getTherapistAvailability(therapistId: number, date: Date): Promise<{
        date: string;
        availableSlots: Array<{
            startTime: Date;
            endTime: Date;
            durationMinutes: number;
        }>;
        bookedSlots: Array<{
            startTime: Date;
            endTime: Date;
            appointmentId: number;
            clientName?: string;
        }>;
    }>;
    /**
     * Get upcoming appointments for a therapist
     */
    getUpcomingAppointmentsForTherapist(therapistId: number, limit?: number): Promise<(Appointment & {
        client: User | null;
    })[]>;
    /**
     * Get upcoming appointments for a client
     */
    getUpcomingAppointmentsForClient(clientId: number, limit?: number): Promise<(Appointment & {
        therapist: User;
    })[]>;
}
