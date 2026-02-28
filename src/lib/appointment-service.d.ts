/**
 * Appointment Service Layer
 * Handles all database operations for appointments
 * Abstracts Prisma queries from Lambda handlers
 */
import { PrismaClient, Appointment } from '@prisma/client';
export interface CreateAppointmentInput {
    therapistId: number;
    clientId?: number;
    startTime: Date;
    endTime: Date;
    type: string;
    organizationId?: number;
    status?: string;
    consultingReason?: string;
    notes?: string;
    videoRoomUrl?: string;
    videoRoomId?: string;
}
export interface UpdateAppointmentInput {
    startTime?: Date;
    endTime?: Date;
    type?: string;
    status?: string;
    notes?: string;
    videoRoomUrl?: string;
    videoRoomId?: string;
}
export interface CancelAppointmentInput {
    cancelledBy: number;
    cancellationReason?: string;
    refundTransactionId?: string;
}
export declare class AppointmentService {
    private prisma;
    constructor(prisma: PrismaClient);
    /**
     * Create a new appointment
     */
    createAppointment(data: CreateAppointmentInput): Promise<Appointment>;
    /**
     * Create a new appointment with validation
     * Checks for scheduling conflicts before creating
     */
    createAppointmentWithValidation(data: CreateAppointmentInput): Promise<Appointment>;
    /**
     * Get all appointments with pagination
     */
    getAppointments(limit?: number, offset?: number, filters?: {
        therapistId?: number;
        clientId?: number;
        status?: string;
        startDate?: Date;
        endDate?: Date;
    }): Promise<{
        appointments: Appointment[];
        total: number;
    }>;
    /**
     * Get appointment by ID
     */
    getAppointmentById(id: number): Promise<Appointment | null>;
    /**
     * Get appointments for a therapist
     */
    getTherapistAppointments(therapistId: number, limit?: number, filters?: {
        status?: string;
        startDate?: Date;
        endDate?: Date;
    }): Promise<Appointment[]>;
    /**
     * Get appointments for a client
     */
    getClientAppointments(clientId: number, limit?: number, filters?: {
        status?: string;
        startDate?: Date;
        endDate?: Date;
    }): Promise<Appointment[]>;
    /**
     * Update appointment
     */
    updateAppointment(id: number, data: UpdateAppointmentInput): Promise<Appointment>;
    /**
     * Cancel appointment
     */
    cancelAppointment(id: number, data: CancelAppointmentInput): Promise<Appointment>;
    /**
     * Delete appointment
     */
    deleteAppointment(id: number): Promise<Appointment>;
    /**
     * Check for scheduling conflicts
     * Returns true if there's a conflict, false otherwise
     */
    hasSchedulingConflict(therapistId: number, startTime: Date, endTime: Date, excludeAppointmentId?: number): Promise<boolean>;
    /**
     * Get available time slots for a therapist
     */
    getAvailableSlots(therapistId: number, date: Date, slotDurationMinutes?: number): Promise<{
        startTime: Date;
        endTime: Date;
    }[]>;
    /**
     * Update appointment status
     */
    updateAppointmentStatus(id: number, status: string): Promise<Appointment>;
    /**
     * Confirm appointment
     */
    confirmAppointment(id: number): Promise<Appointment>;
    /**
     * Confirm payment for an appointment
     * Atomically sets paymentTransactionId and transitions status to 'confirmed'
     */
    confirmPayment(id: number, paymentTransactionId: string, feeDetails?: {
        sessionFees?: number;
        gst?: number;
        serviceCharge?: number;
        totalFees?: number;
    }): Promise<Appointment>;
    /**
     * Mark appointment as completed
     */
    completeAppointment(id: number): Promise<Appointment>;
    /**
     * Mark appointment as no-show
     */
    markNoShow(id: number): Promise<Appointment>;
    /**
     * Check if appointment exists
     */
    appointmentExists(id: number): Promise<boolean>;
    /**
     * Get appointment count
     */
    getAppointmentCount(): Promise<number>;
    /**
     * Get upcoming appointments for therapist
     */
    getUpcomingAppointments(therapistId: number, limit?: number): Promise<Appointment[]>;
    /**
     * Get past appointments for therapist
     */
    getPastAppointments(therapistId: number, limit?: number): Promise<Appointment[]>;
}
