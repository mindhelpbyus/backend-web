import { PrismaClient, Appointment, User } from '@prisma/client';
import { Logger } from '../shared/logger';

const logger = new Logger('AppointmentBusinessLogicService');

/**
 * Valid appointment status transitions
 */
const VALID_STATUS_TRANSITIONS: Record<string, string[]> = {
  scheduled: ['confirmed', 'cancelled', 'no-show'],
  confirmed: ['in-progress', 'cancelled', 'no-show'],
  'in-progress': ['completed', 'cancelled'],
  completed: [], // Terminal state
  cancelled: [], // Terminal state
  'no-show': [], // Terminal state
};

/**
 * Appointment business logic service
 * Handles scheduling conflict validation, status transitions, and video room management
 */
export class AppointmentBusinessLogicService {
  private prisma: PrismaClient;

  constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  /**
   * Validate appointment status transition
   */
  validateStatusTransition(
    currentStatus: string,
    newStatus: string
  ): { isValid: boolean; error?: string } {
    logger.info('Validating status transition', {
      currentStatus,
      newStatus,
    });

    const validTransitions = VALID_STATUS_TRANSITIONS[currentStatus];

    if (!validTransitions) {
      const error = `Unknown current status: ${currentStatus}`;
      logger.warn('Invalid status transition', { currentStatus, newStatus, error });
      return { isValid: false, error };
    }

    if (!validTransitions.includes(newStatus)) {
      const error = `Cannot transition from ${currentStatus} to ${newStatus}. Valid transitions: ${validTransitions.join(', ')}`;
      logger.warn('Invalid status transition', { currentStatus, newStatus, error });
      return { isValid: false, error };
    }

    logger.info('Status transition is valid', { currentStatus, newStatus });
    return { isValid: true };
  }

  /**
   * Check for scheduling conflicts for a therapist
   * Returns detailed conflict information
   */
  async checkSchedulingConflicts(
    therapistId: number,
    startTime: Date,
    endTime: Date,
    excludeAppointmentId?: number
  ): Promise<{
    hasConflicts: boolean;
    conflicts: Appointment[];
    message?: string;
  }> {
    try {
      logger.info('Checking scheduling conflicts', {
        therapistId,
        startTime: startTime.toISOString(),
        endTime: endTime.toISOString(),
        excludeAppointmentId,
      });

      // Validate time range
      if (startTime >= endTime) {
        const error = 'Start time must be before end time';
        logger.warn('Invalid time range', {
          startTime: startTime.toISOString(),
          endTime: endTime.toISOString(),
        });
        return {
          hasConflicts: true,
          conflicts: [],
          message: error,
        };
      }

      // Find overlapping appointments
      const conflicts = await this.prisma.appointment.findMany({
        where: {
          therapistId,
          startTime: {
            lt: endTime,
          },
          endTime: {
            gt: startTime,
          },
          status: {
            in: ['scheduled', 'confirmed', 'in-progress'],
          },
          ...(excludeAppointmentId && { id: { not: excludeAppointmentId } }),
        },
        include: {
          client: true,
        },
      });

      const hasConflicts = conflicts.length > 0;

      if (hasConflicts) {
        const conflictDetails = conflicts
          .map(
            (c) =>
              `${c.startTime.toISOString()} - ${c.endTime.toISOString()} (${c.status})`
          )
          .join('; ');
        logger.warn('Scheduling conflicts found', {
          therapistId,
          conflictCount: conflicts.length,
          conflictDetails,
        });
      } else {
        logger.info('No scheduling conflicts found', { therapistId });
      }

      return {
        hasConflicts,
        conflicts,
        message: hasConflicts
          ? `Found ${conflicts.length} conflicting appointment(s)`
          : undefined,
      };
    } catch (error) {
      logger.error('Failed to check scheduling conflicts', {
        therapistId,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /**
   * Validate appointment can be scheduled
   * Checks therapist availability, client availability, and conflicts
   */
  async validateAppointmentScheduling(
    therapistId: number,
    clientId: number | undefined,
    startTime: Date,
    endTime: Date,
    excludeAppointmentId?: number
  ): Promise<{
    isValid: boolean;
    errors: string[];
  }> {
    try {
      logger.info('Validating appointment scheduling', {
        therapistId,
        clientId,
        startTime: startTime.toISOString(),
        endTime: endTime.toISOString(),
      });

      const errors: string[] = [];

      // Validate time range
      if (startTime >= endTime) {
        errors.push('Start time must be before end time');
      }

      // Validate appointment is in the future
      if (startTime < new Date()) {
        errors.push('Appointment cannot be scheduled in the past');
      }

      // Check therapist conflicts
      const therapistConflicts = await this.checkSchedulingConflicts(
        therapistId,
        startTime,
        endTime,
        excludeAppointmentId
      );

      if (therapistConflicts.hasConflicts) {
        errors.push(
          `Therapist has conflicting appointment(s): ${therapistConflicts.message}`
        );
      }

      // Check client conflicts if provided
      if (clientId) {
        const clientConflicts = await this.prisma.appointment.findMany({
          where: {
            clientId,
            startTime: {
              lt: endTime,
            },
            endTime: {
              gt: startTime,
            },
            status: {
              in: ['scheduled', 'confirmed', 'in-progress'],
            },
            ...(excludeAppointmentId && { id: { not: excludeAppointmentId } }),
          },
        });

        if (clientConflicts.length > 0) {
          errors.push(
            `Client has ${clientConflicts.length} conflicting appointment(s)`
          );
        }
      }

      const isValid = errors.length === 0;

      logger.info('Appointment scheduling validation result', {
        therapistId,
        clientId,
        isValid,
        errorCount: errors.length,
      });

      return { isValid, errors };
    } catch (error) {
      logger.error('Failed to validate appointment scheduling', {
        therapistId,
        clientId,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /**
   * Create video room for appointment
   * Generates video room URL and ID
   */
  async createVideoRoom(appointmentId: number): Promise<{
    videoRoomUrl: string;
    videoRoomId: string;
  }> {
    try {
      logger.info('Creating video room for appointment', { appointmentId: appointmentId.toString() });

      // Generate video room ID (could integrate with actual video service)
      const videoRoomId = `room-${appointmentId}-${Date.now()}`;
      const videoRoomUrl = `${process.env.VIDEO_ROOM_BASE_URL || 'https://video.example.com'}/rooms/${videoRoomId}`;

      logger.info('Video room created', {
        appointmentId: appointmentId.toString(),
        videoRoomId,
        videoRoomUrl,
      });

      return { videoRoomUrl, videoRoomId };
    } catch (error) {
      logger.error('Failed to create video room', {
        appointmentId: appointmentId.toString(),
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /**
   * Update appointment with video room information
   */
  async updateAppointmentWithVideoRoom(
    appointmentId: number
  ): Promise<Appointment> {
    try {
      logger.info('Updating appointment with video room', { appointmentId: appointmentId.toString() });

      const { videoRoomUrl, videoRoomId } = await this.createVideoRoom(
        appointmentId
      );

      const updated = await this.prisma.appointment.update({
        where: { id: appointmentId },
        data: {
          videoRoomUrl,
          videoRoomId,
        },
      });

      logger.info('Appointment updated with video room', {
        appointmentId: appointmentId.toString(),
        videoRoomId,
      });

      return updated;
    } catch (error) {
      logger.error('Failed to update appointment with video room', {
        appointmentId: appointmentId.toString(),
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /**
   * Transition appointment status with validation
   */
  async transitionAppointmentStatus(
    appointmentId: number,
    newStatus: string
  ): Promise<Appointment> {
    try {
      logger.info('Transitioning appointment status', {
        appointmentId: appointmentId.toString(),
        newStatus,
      });

      // Get current appointment
      const appointment = await this.prisma.appointment.findUnique({
        where: { id: appointmentId },
      });

      if (!appointment) {
        const error = new Error('Appointment not found');
        logger.warn('Status transition failed - appointment not found', {
          appointmentId: appointmentId.toString(),
        });
        throw error;
      }

      // Validate transition
      const validation = this.validateStatusTransition(
        appointment.status,
        newStatus
      );

      if (!validation.isValid) {
        const error = new Error(validation.error);
        logger.warn('Status transition failed - invalid transition', {
          appointmentId: appointmentId.toString(),
          currentStatus: appointment.status,
          newStatus,
          error: validation.error,
        });
        throw error;
      }

      // If transitioning to in-progress, create video room if not exists
      if (newStatus === 'in-progress' && !appointment.videoRoomUrl) {
        logger.info('Creating video room for in-progress appointment', {
          appointmentId: appointmentId.toString(),
        });
        return await this.updateAppointmentWithVideoRoom(appointmentId);
      }

      // Update status
      const updated = await this.prisma.appointment.update({
        where: { id: appointmentId },
        data: { status: newStatus },
      });

      logger.info('Appointment status transitioned successfully', {
        appointmentId: appointmentId.toString(),
        previousStatus: appointment.status,
        newStatus,
      });

      return updated;
    } catch (error) {
      logger.error('Failed to transition appointment status', {
        appointmentId: appointmentId.toString(),
        newStatus,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /**
   * Get appointment availability for a therapist on a specific date
   */
  async getTherapistAvailability(
    therapistId: number,
    date: Date
  ): Promise<{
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
  }> {
    try {
      logger.info('Getting therapist availability', {
        therapistId,
        date: date.toISOString(),
      });

      // Get all appointments for the therapist on this date
      const dayStart = new Date(date);
      dayStart.setHours(0, 0, 0, 0);

      const dayEnd = new Date(date);
      dayEnd.setHours(23, 59, 59, 999);

      const appointments = await this.prisma.appointment.findMany({
        where: {
          therapistId,
          startTime: {
            gte: dayStart,
            lte: dayEnd,
          },
          status: {
            in: ['scheduled', 'confirmed', 'in-progress'],
          },
        },
        include: {
          client: true,
        },
        orderBy: { startTime: 'asc' },
      });

      // Define working hours (9 AM to 5 PM)
      const workingHourStart = 9;
      const workingHourEnd = 17;
      const slotDuration = 30; // 30-minute slots

      // Calculate available slots
      const availableSlots: Array<{
        startTime: Date;
        endTime: Date;
        durationMinutes: number;
      }> = [];

      let currentTime = new Date(dayStart);
      currentTime.setHours(workingHourStart, 0, 0, 0);

      const dayEndTime = new Date(dayStart);
      dayEndTime.setHours(workingHourEnd, 0, 0, 0);

      while (currentTime < dayEndTime) {
        const slotEnd = new Date(currentTime);
        slotEnd.setMinutes(slotEnd.getMinutes() + slotDuration);

        // Check if this slot conflicts with any appointment
        const hasConflict = appointments.some(
          (apt) => apt.startTime < slotEnd && apt.endTime > currentTime
        );

        if (!hasConflict) {
          availableSlots.push({
            startTime: new Date(currentTime),
            endTime: new Date(slotEnd),
            durationMinutes: slotDuration,
          });
        }

        currentTime = slotEnd;
      }

      // Format booked slots
      const bookedSlots = appointments.map((apt) => ({
        startTime: apt.startTime,
        endTime: apt.endTime,
        appointmentId: apt.id,
        clientName: apt.client
          ? `${apt.client.firstName} ${apt.client.lastName}`
          : undefined,
      }));

      logger.info('Therapist availability calculated', {
        therapistId,
        date: date.toISOString(),
        availableSlotsCount: availableSlots.length,
        bookedSlotsCount: bookedSlots.length,
      });

      return {
        date: date.toISOString().split('T')[0],
        availableSlots,
        bookedSlots,
      };
    } catch (error) {
      logger.error('Failed to get therapist availability', {
        therapistId,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /**
   * Get upcoming appointments for a therapist
   */
  async getUpcomingAppointmentsForTherapist(
    therapistId: number,
    limit: number = 10
  ): Promise<(Appointment & { client: User | null })[]> {
    try {
      logger.info('Getting upcoming appointments for therapist', {
        therapistId,
        limit,
      });

      const appointments = await this.prisma.appointment.findMany({
        where: {
          therapistId,
          startTime: {
            gte: new Date(),
          },
          status: {
            in: ['scheduled', 'confirmed'],
          },
        },
        include: {
          client: true,
        },
        orderBy: { startTime: 'asc' },
        take: limit,
      });

      logger.info('Retrieved upcoming appointments for therapist', {
        therapistId,
        count: appointments.length,
      });

      return appointments;
    } catch (error) {
      logger.error('Failed to get upcoming appointments for therapist', {
        therapistId,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /**
   * Get upcoming appointments for a client
   */
  async getUpcomingAppointmentsForClient(
    clientId: number,
    limit: number = 10
  ): Promise<(Appointment & { therapist: User })[]> {
    try {
      logger.info('Getting upcoming appointments for client', {
        clientId,
        limit,
      });

      const appointments = await this.prisma.appointment.findMany({
        where: {
          clientId,
          startTime: {
            gte: new Date(),
          },
          status: {
            in: ['scheduled', 'confirmed'],
          },
        },
        include: {
          therapist: true,
        },
        orderBy: { startTime: 'asc' },
        take: limit,
      });

      logger.info('Retrieved upcoming appointments for client', {
        clientId,
        count: appointments.length,
      });

      return appointments;
    } catch (error) {
      logger.error('Failed to get upcoming appointments for client', {
        clientId,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }
}
