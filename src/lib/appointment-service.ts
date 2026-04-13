/**
 * Appointment Service Layer
 * Handles all database operations for appointments
 * Abstracts Prisma queries from Lambda handlers
 */

import { PrismaClient, Appointment } from '@prisma/client';

/**
 * Standard include configuration for appointment queries
 * Loads client and therapist relations with nested therapistProfile
 */
const APPOINTMENT_INCLUDE = {
  client: true,  // Include full client user data
  therapist: {
    include: {
      therapistProfile: true  // Include nested therapist profile data
    }
  }
} as const;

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

export class AppointmentService {
  constructor(private prisma: PrismaClient) { }

  /**
   * Create a new appointment
   */
  async createAppointment(data: CreateAppointmentInput): Promise<Appointment> {
    return this.prisma.appointment.create({
      data: {
        therapistId: data.therapistId,
        clientId: data.clientId,
        startTime: data.startTime,
        endTime: data.endTime,
        type: data.type,
        organizationId: data.organizationId,
        consultingReason: data.consultingReason,
        notes: data.notes,
        videoRoomUrl: data.videoRoomUrl,
        videoRoomId: data.videoRoomId,
        status: data.status || 'scheduled',
      },
    });
  }

  /**
   * Create a new appointment with validation
   * Checks for scheduling conflicts before creating
   */
  async createAppointmentWithValidation(data: CreateAppointmentInput): Promise<Appointment> {
    // Check for scheduling conflicts
    const hasConflict = await this.hasSchedulingConflict(
      data.therapistId,
      data.startTime,
      data.endTime
    );

    if (hasConflict) {
      throw new Error(
        `Scheduling conflict detected for therapist ${data.therapistId} at ${data.startTime.toISOString()}`
      );
    }

    // Create the appointment
    return this.createAppointment(data);
  }

  /**
   * Get all appointments with pagination
   */
  async getAppointments(
    limit: number = 20,
    offset: number = 0,
    filters?: { therapistId?: number; clientId?: number; status?: string; startDate?: Date; endDate?: Date }
  ): Promise<{ appointments: Appointment[]; total: number }> {
    const where: any = {};

    if (filters?.therapistId) {
      where.therapistId = filters.therapistId;
    }

    if (filters?.clientId) {
      where.clientId = filters.clientId;
    }

    if (filters?.status) {
      where.status = filters.status;
    }

    if (filters?.startDate || filters?.endDate) {
      where.startTime = {};
      if (filters.startDate) {
        where.startTime.gte = filters.startDate;
      }
      if (filters.endDate) {
        where.startTime.lte = filters.endDate;
      }
    }

    const [appointments, total] = await Promise.all([
      this.prisma.appointment.findMany({
        where,
        include: APPOINTMENT_INCLUDE,
        take: Math.min(limit, 100),
        skip: offset,
        orderBy: { startTime: 'desc' },
      }),
      this.prisma.appointment.count({ where }),
    ]);

    return { appointments, total };
  }

  /**
   * Get appointment by ID
   */
  async getAppointmentById(id: number): Promise<Appointment | null> {
    return this.prisma.appointment.findUnique({
      where: { id },
      include: APPOINTMENT_INCLUDE,
    });
  }

  /**
   * Get appointments for a therapist
   */
  async getTherapistAppointments(
    therapistId: number,
    limit?: number,
    filters?: { status?: string; startDate?: Date; endDate?: Date }
  ): Promise<Appointment[]> {
    const where: any = { therapistId };

    // Filter by status - exclude cancelled, completed, and no-show by default
    if (filters?.status) {
      where.status = filters.status;
    } else {
      // Default: only return active appointments (not cancelled, completed, or no-show)
      where.status = {
        notIn: ['cancelled', 'completed', 'no-show']
      };
    }

    if (filters?.startDate || filters?.endDate) {
      where.startTime = {};
      if (filters.startDate) {
        where.startTime.gte = filters.startDate;
      }
      if (filters.endDate) {
        where.startTime.lte = filters.endDate;
      }
    }

    return this.prisma.appointment.findMany({
      where,
      include: APPOINTMENT_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Get appointments for a client
   */
  async getClientAppointments(
    clientId: number,
    limit?: number,
    filters?: { status?: string; startDate?: Date; endDate?: Date }
  ): Promise<Appointment[]> {
    const where: any = { clientId };

    // Filter by status - exclude cancelled, completed, and no-show by default
    if (filters?.status) {
      where.status = filters.status;
    } else {
      // Default: only return active appointments (not cancelled, completed, or no-show)
      where.status = {
        notIn: ['cancelled', 'completed', 'no-show']
      };
    }

    if (filters?.startDate || filters?.endDate) {
      where.startTime = {};
      if (filters.startDate) {
        where.startTime.gte = filters.startDate;
      }
      if (filters.endDate) {
        where.startTime.lte = filters.endDate;
      }
    }

    return this.prisma.appointment.findMany({
      where,
      include: APPOINTMENT_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Update appointment
   */
  async updateAppointment(
    id: number,
    data: UpdateAppointmentInput
  ): Promise<Appointment> {
    return this.prisma.appointment.update({
      where: { id },
      data,
    });
  }

  /**
   * Cancel appointment
   */
  async cancelAppointment(
    id: number,
    data: CancelAppointmentInput
  ): Promise<Appointment> {
    return this.prisma.appointment.update({
      where: { id },
      data: {
        status: 'cancelled',
        cancelledAt: new Date(),
        cancelledBy: data.cancelledBy,
        cancellationReason: data.cancellationReason,
        refundTransactionId: data.refundTransactionId,
      },
    });
  }

  /**
   * Delete appointment
   */
  async deleteAppointment(id: number): Promise<Appointment> {
    return this.prisma.appointment.delete({
      where: { id },
    });
  }

  /**
   * Check for scheduling conflicts
   * Returns true if there's a conflict, false otherwise
   */
  async hasSchedulingConflict(
    therapistId: number,
    startTime: Date,
    endTime: Date,
    excludeAppointmentId?: number
  ): Promise<boolean> {
    const checkStart = new Date(startTime);
    checkStart.setMinutes(checkStart.getMinutes() - 30);

    const checkEnd = new Date(endTime);
    checkEnd.setMinutes(checkEnd.getMinutes() + 60);
    const where: any = {
      therapistId,
      status: { in: ['scheduled', 'confirmed'] },
      OR: [
        {
          startTime: { lt: checkEnd },
          endTime: { gt: checkStart },
        },
      ],
    };

    if (excludeAppointmentId) {
      where.NOT = { id: excludeAppointmentId };
    }

    const conflict = await this.prisma.appointment.findFirst({
      where,
      select: { id: true },
    });

    return !!conflict;
  }

  /**
   * Get available time slots for a therapist
   */
  async getAvailableSlots(
    therapistId: number,
    date: Date,
    slotDurationMinutes: number = 60
  ): Promise<{ startTime: Date; endTime: Date }[]> {
    const dayStart = new Date(date);
    dayStart.setHours(0, 0, 0, 0);

    const dayEnd = new Date(date);
    dayEnd.setHours(23, 59, 59, 999);

    const appointments = await this.prisma.appointment.findMany({
      where: {
        therapistId,
        startTime: { gte: dayStart, lte: dayEnd },
        status: { in: ['scheduled', 'confirmed'] },
      },
      orderBy: { startTime: 'asc' },
      select: { startTime: true, endTime: true },
    });

    // Generate available slots (assuming 9 AM to 5 PM working hours)
    const slots: { startTime: Date; endTime: Date }[] = [];
    const workStart = new Date(date);
    workStart.setHours(9, 0, 0, 0);

    const workEnd = new Date(date);
    workEnd.setHours(17, 0, 0, 0);

    let currentSlotStart = new Date(workStart);

    while (currentSlotStart.getTime() + slotDurationMinutes * 60 * 1000 <= workEnd.getTime()) {
      const currentSlotEnd = new Date(
        currentSlotStart.getTime() + slotDurationMinutes * 60 * 1000
      );

      // Check if slot conflicts with any appointment
      const hasConflict = appointments.some(
        (apt) => {
          const blockedStart = new Date(apt.startTime);
          blockedStart.setMinutes(blockedStart.getMinutes() - 60);

          const blockedEnd = new Date(apt.endTime);
          blockedEnd.setMinutes(blockedEnd.getMinutes() + 30);

          return currentSlotStart < blockedEnd && currentSlotEnd > blockedStart;
        }
      );

      if (!hasConflict) {
        slots.push({
          startTime: new Date(currentSlotStart),
          endTime: new Date(currentSlotEnd),
        });
      }

      currentSlotStart = new Date(
        currentSlotStart.getTime() + slotDurationMinutes * 60 * 1000
      );
    }

    return slots;
  }

  /**
   * Update appointment status
   */
  async updateAppointmentStatus(
    id: number,
    status: string
  ): Promise<Appointment> {
    return this.prisma.appointment.update({
      where: { id },
      data: { status },
    });
  }

  /**
   * Confirm appointment
   */
  async confirmAppointment(id: number): Promise<Appointment> {
    return this.updateAppointmentStatus(id, 'confirmed');
  }

  /**
   * Confirm payment for an appointment
   * Atomically sets paymentTransactionId and transitions status to 'confirmed'
   */
  async confirmPayment(
    id: number, 
    paymentTransactionId: string,
    feeDetails?: {
      sessionFees?: number;
      gst?: number;
      serviceCharge?: number;
      totalFees?: number;
    }
  ): Promise<Appointment> {
    const updateData: any = {
      paymentTransactionId,
      status: 'confirmed',
    };

    // Add fee details if provided
    if (feeDetails) {
      if (feeDetails.sessionFees !== undefined) updateData.sessionFees = feeDetails.sessionFees;
      if (feeDetails.gst !== undefined) updateData.gst = feeDetails.gst;
      if (feeDetails.serviceCharge !== undefined) updateData.serviceCharge = feeDetails.serviceCharge;
      if (feeDetails.totalFees !== undefined) updateData.totalFees = feeDetails.totalFees;
    }

    return this.prisma.appointment.update({
      where: { id },
      data: updateData,
      include: APPOINTMENT_INCLUDE,
    });
  }

  /**
   * Mark appointment as completed
   */
  async completeAppointment(id: number): Promise<Appointment> {
    return this.updateAppointmentStatus(id, 'completed');
  }

  /**
   * Mark appointment as no-show
   */
  async markNoShow(id: number): Promise<Appointment> {
    return this.updateAppointmentStatus(id, 'no-show');
  }

  /**
   * Check if appointment exists
   */
  async appointmentExists(id: number): Promise<boolean> {
    const appointment = await this.prisma.appointment.findUnique({
      where: { id },
      select: { id: true },
    });
    return !!appointment;
  }

  /**
   * Get appointment count
   */
  async getAppointmentCount(): Promise<number> {
    return this.prisma.appointment.count();
  }

  /**
   * Get upcoming appointments for therapist
   */
  async getUpcomingAppointments(
    therapistId: number,
    limit: number = 20
  ): Promise<Appointment[]> {
    const now = new Date();

    return this.prisma.appointment.findMany({
      where: {
        therapistId,
        startTime: { gte: now },
        status: { in: ['scheduled', 'confirmed'] },
      },
      take: Math.min(limit, 100),
      orderBy: { startTime: 'asc' },
    });
  }

  /**
   * Get past appointments for therapist
   */
  async getPastAppointments(
    therapistId: number,
    limit: number = 20
  ): Promise<Appointment[]> {
    const now = new Date();

    return this.prisma.appointment.findMany({
      where: {
        therapistId,
        startTime: { lt: now },
      },
      take: Math.min(limit, 100),
      orderBy: { startTime: 'desc' },
    });
  }
}
