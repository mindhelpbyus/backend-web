"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AppointmentBusinessLogicService = void 0;
const logger_1 = require("../shared/logger");
const logger = new logger_1.Logger('AppointmentBusinessLogicService');
/**
 * Valid appointment status transitions
 */
const VALID_STATUS_TRANSITIONS = {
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
class AppointmentBusinessLogicService {
    constructor(prisma) {
        this.prisma = prisma;
    }
    /**
     * Validate appointment status transition
     */
    validateStatusTransition(currentStatus, newStatus) {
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
    async checkSchedulingConflicts(therapistId, startTime, endTime, excludeAppointmentId) {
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
                    .map((c) => `${c.startTime.toISOString()} - ${c.endTime.toISOString()} (${c.status})`)
                    .join('; ');
                logger.warn('Scheduling conflicts found', {
                    therapistId,
                    conflictCount: conflicts.length,
                    conflictDetails,
                });
            }
            else {
                logger.info('No scheduling conflicts found', { therapistId });
            }
            return {
                hasConflicts,
                conflicts,
                message: hasConflicts
                    ? `Found ${conflicts.length} conflicting appointment(s)`
                    : undefined,
            };
        }
        catch (error) {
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
    async validateAppointmentScheduling(therapistId, clientId, startTime, endTime, excludeAppointmentId) {
        try {
            logger.info('Validating appointment scheduling', {
                therapistId,
                clientId,
                startTime: startTime.toISOString(),
                endTime: endTime.toISOString(),
            });
            const errors = [];
            // Validate time range
            if (startTime >= endTime) {
                errors.push('Start time must be before end time');
            }
            // Validate appointment is in the future
            if (startTime < new Date()) {
                errors.push('Appointment cannot be scheduled in the past');
            }
            // Check therapist conflicts
            const therapistConflicts = await this.checkSchedulingConflicts(therapistId, startTime, endTime, excludeAppointmentId);
            if (therapistConflicts.hasConflicts) {
                errors.push(`Therapist has conflicting appointment(s): ${therapistConflicts.message}`);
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
                    errors.push(`Client has ${clientConflicts.length} conflicting appointment(s)`);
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
        }
        catch (error) {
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
    async createVideoRoom(appointmentId) {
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
        }
        catch (error) {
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
    async updateAppointmentWithVideoRoom(appointmentId) {
        try {
            logger.info('Updating appointment with video room', { appointmentId: appointmentId.toString() });
            const { videoRoomUrl, videoRoomId } = await this.createVideoRoom(appointmentId);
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
        }
        catch (error) {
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
    async transitionAppointmentStatus(appointmentId, newStatus) {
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
            const validation = this.validateStatusTransition(appointment.status, newStatus);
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
        }
        catch (error) {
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
    async getTherapistAvailability(therapistId, date) {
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
            const availableSlots = [];
            let currentTime = new Date(dayStart);
            currentTime.setHours(workingHourStart, 0, 0, 0);
            const dayEndTime = new Date(dayStart);
            dayEndTime.setHours(workingHourEnd, 0, 0, 0);
            while (currentTime < dayEndTime) {
                const slotEnd = new Date(currentTime);
                slotEnd.setMinutes(slotEnd.getMinutes() + slotDuration);
                // Check if this slot conflicts with any appointment
                const hasConflict = appointments.some((apt) => apt.startTime < slotEnd && apt.endTime > currentTime);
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
        }
        catch (error) {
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
    async getUpcomingAppointmentsForTherapist(therapistId, limit = 10) {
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
        }
        catch (error) {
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
    async getUpcomingAppointmentsForClient(clientId, limit = 10) {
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
        }
        catch (error) {
            logger.error('Failed to get upcoming appointments for client', {
                clientId,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
}
exports.AppointmentBusinessLogicService = AppointmentBusinessLogicService;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiYXBwb2ludG1lbnQtYnVzaW5lc3MtbG9naWMtc2VydmljZS5qcyIsInNvdXJjZVJvb3QiOiIiLCJzb3VyY2VzIjpbImFwcG9pbnRtZW50LWJ1c2luZXNzLWxvZ2ljLXNlcnZpY2UudHMiXSwibmFtZXMiOltdLCJtYXBwaW5ncyI6Ijs7O0FBQ0EsNkNBQTBDO0FBRTFDLE1BQU0sTUFBTSxHQUFHLElBQUksZUFBTSxDQUFDLGlDQUFpQyxDQUFDLENBQUM7QUFFN0Q7O0dBRUc7QUFDSCxNQUFNLHdCQUF3QixHQUE2QjtJQUN6RCxTQUFTLEVBQUUsQ0FBQyxXQUFXLEVBQUUsV0FBVyxFQUFFLFNBQVMsQ0FBQztJQUNoRCxTQUFTLEVBQUUsQ0FBQyxhQUFhLEVBQUUsV0FBVyxFQUFFLFNBQVMsQ0FBQztJQUNsRCxhQUFhLEVBQUUsQ0FBQyxXQUFXLEVBQUUsV0FBVyxDQUFDO0lBQ3pDLFNBQVMsRUFBRSxFQUFFLEVBQUUsaUJBQWlCO0lBQ2hDLFNBQVMsRUFBRSxFQUFFLEVBQUUsaUJBQWlCO0lBQ2hDLFNBQVMsRUFBRSxFQUFFLEVBQUUsaUJBQWlCO0NBQ2pDLENBQUM7QUFFRjs7O0dBR0c7QUFDSCxNQUFhLCtCQUErQjtJQUcxQyxZQUFZLE1BQW9CO1FBQzlCLElBQUksQ0FBQyxNQUFNLEdBQUcsTUFBTSxDQUFDO0lBQ3ZCLENBQUM7SUFFRDs7T0FFRztJQUNILHdCQUF3QixDQUN0QixhQUFxQixFQUNyQixTQUFpQjtRQUVqQixNQUFNLENBQUMsSUFBSSxDQUFDLDhCQUE4QixFQUFFO1lBQzFDLGFBQWE7WUFDYixTQUFTO1NBQ1YsQ0FBQyxDQUFDO1FBRUgsTUFBTSxnQkFBZ0IsR0FBRyx3QkFBd0IsQ0FBQyxhQUFhLENBQUMsQ0FBQztRQUVqRSxJQUFJLENBQUMsZ0JBQWdCLEVBQUUsQ0FBQztZQUN0QixNQUFNLEtBQUssR0FBRywyQkFBMkIsYUFBYSxFQUFFLENBQUM7WUFDekQsTUFBTSxDQUFDLElBQUksQ0FBQywyQkFBMkIsRUFBRSxFQUFFLGFBQWEsRUFBRSxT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Q0FBMEMsRUFBRTtnQkFDdEQsUUFBUTtnQkFDUixLQUFLO2FBQ04sQ0FBQyxDQUFDO1lBRUgsTUFBTSxZQUFZLEdBQUcsTUFBTSxJQUFJLENBQUMsTUFBTSxDQUFDLFdBQVcsQ0FBQyxRQUFRLENBQUM7Z0JBQzFELEtBQUssRUFBRTtvQkFDTCxRQUFRO29CQUNSLFNBQVMsRUFBRTt3QkFDVCxHQUFHLEVBQUUsSUFBSSxJQUFJLEVBQUU7cUJBQ2hCO29CQUNELE1BQU0sRUFBRTt3QkFDTixFQUFFLEVBQUUsQ0FBQyxXQUFXLEVBQUUsV0FBVyxDQUFDO3FCQUMvQjtpQkFDRjtnQkFDRCxPQUFPLEVBQUU7b0JBQ1AsU0FBUyxFQUFFLElBQUk7aUJBQ2hCO2dCQUNELE9BQU8sRUFBRSxFQUFFLFNBQVMsRUFBRSxLQUFLLEVBQUU7Z0JBQzdCLElBQUksRUFBRSxLQUFLO2FBQ1osQ0FBQyxDQUFDO1lBRUgsTUFBTSxDQUFDLElBQUksQ0FBQyw0Q0FBNEMsRUFBRTtnQkFDeEQsUUFBUTtnQkFDUixLQUFLLEVBQUUsWUFBWSxDQUFDLE1BQU07YUFDM0IsQ0FBQyxDQUFDO1lBRUgsT0FBTyxZQUFZLENBQUM7UUFDdEIsQ0FBQztRQUFDLE9BQU8sS0FBSyxFQUFFLENBQUM7WUFDZixNQUFNLENBQUMsS0FBSyxDQUFDLGdEQUFnRCxFQUFFO2dCQUM3RCxRQUFRO2dCQUNSLEtBQUssRUFBRSxLQUFLLFlBQVksS0FBSyxDQUFDLENBQUMsQ0FBQyxLQUFLLENBQUMsT0FBTyxDQUFDLENBQUMsQ0FBQyxNQUFNLENBQUMsS0FBSyxDQUFDO2FBQzlELENBQUMsQ0FBQztZQUNILE1BQU0sS0FBSyxDQUFDO1FBQ2QsQ0FBQztJQUNILENBQUM7Q0FDRjtBQXpqQkQsMEVBeWpCQyIsInNvdXJjZXNDb250ZW50IjpbImltcG9ydCB7IFByaXNtYUNsaWVudCwgQXBwb2ludG1lbnQsIFVzZXIgfSBmcm9tICdAcHJpc21hL2NsaWVudCc7XG5pbXBvcnQgeyBMb2dnZXIgfSBmcm9tICcuLi9zaGFyZWQvbG9nZ2VyJztcblxuY29uc3QgbG9nZ2VyID0gbmV3IExvZ2dlcignQXBwb2ludG1lbnRCdXNpbmVzc0xvZ2ljU2VydmljZScpO1xuXG4vKipcbiAqIFZhbGlkIGFwcG9pbnRtZW50IHN0YXR1cyB0cmFuc2l0aW9uc1xuICovXG5jb25zdCBWQUxJRF9TVEFUVVNfVFJBTlNJVElPTlM6IFJlY29yZDxzdHJpbmcsIHN0cmluZ1tdPiA9IHtcbiAgc2NoZWR1bGVkOiBbJ2NvbmZpcm1lZCcsICdjYW5jZWxsZWQnLCAnbm8tc2hvdyddLFxuICBjb25maXJtZWQ6IFsnaW4tcHJvZ3Jlc3MnLCAnY2FuY2VsbGVkJywgJ25vLXNob3cnXSxcbiAgJ2luLXByb2dyZXNzJzogWydjb21wbGV0ZWQnLCAnY2FuY2VsbGVkJ10sXG4gIGNvbXBsZXRlZDogW10sIC8vIFRlcm1pbmFsIHN0YXRlXG4gIGNhbmNlbGxlZDogW10sIC8vIFRlcm1pbmFsIHN0YXRlXG4gICduby1zaG93JzogW10sIC8vIFRlcm1pbmFsIHN0YXRlXG59O1xuXG4vKipcbiAqIEFwcG9pbnRtZW50IGJ1c2luZXNzIGxvZ2ljIHNlcnZpY2VcbiAqIEhhbmRsZXMgc2NoZWR1bGluZyBjb25mbGljdCB2YWxpZGF0aW9uLCBzdGF0dXMgdHJhbnNpdGlvbnMsIGFuZCB2aWRlbyByb29tIG1hbmFnZW1lbnRcbiAqL1xuZXhwb3J0IGNsYXNzIEFwcG9pbnRtZW50QnVzaW5lc3NMb2dpY1NlcnZpY2Uge1xuICBwcml2YXRlIHByaXNtYTogUHJpc21hQ2xpZW50O1xuXG4gIGNvbnN0cnVjdG9yKHByaXNtYTogUHJpc21hQ2xpZW50KSB7XG4gICAgdGhpcy5wcmlzbWEgPSBwcmlzbWE7XG4gIH1cblxuICAvKipcbiAgICogVmFsaWRhdGUgYXBwb2ludG1lbnQgc3RhdHVzIHRyYW5zaXRpb25cbiAgICovXG4gIHZhbGlkYXRlU3RhdHVzVHJhbnNpdGlvbihcbiAgICBjdXJyZW50U3RhdHVzOiBzdHJpbmcsXG4gICAgbmV3U3RhdHVzOiBzdHJpbmdcbiAgKTogeyBpc1ZhbGlkOiBib29sZWFuOyBlcnJvcj86IHN0cmluZyB9IHtcbiAgICBsb2dnZXIuaW5mbygnVmFsaWRhdGluZyBzdGF0dXMgdHJhbnNpdGlvbicsIHtcbiAgICAgIGN1cnJlbnRTdGF0dXMsXG4gICAgICBuZXdTdGF0dXMsXG4gICAgfSk7XG5cbiAgICBjb25zdCB2YWxpZFRyYW5zaXRpb25zID0gVkFMSURfU1RBVFVTX1RSQU5TSVRJT05TW2N1cnJlbnRTdGF0dXNdO1xuXG4gICAgaWYgKCF2YWxpZFRyYW5zaXRpb25zKSB7XG4gICAgICBjb25zdCBlcnJvciA9IGBVbmtub3duIGN1cnJlbnQgc3RhdHVzOiAke2N1cnJlbnRTdGF0dXN9YDtcbiAgICAgIGxvZ2dlci53YXJuKCdJbnZhbGlkIHN0YXR1cyB0cmFuc2l0aW9uJywgeyBjdXJyZW50U3RhdHVzLCBuZXdTdGF0dXMsIGVycm9yIH0pO1xuICAgICAgcmV0dXJuIHsgaXNWYWxpZDogZmFsc2UsIGVycm9yIH07XG4gICAgfVxuXG4gICAgaWYgKCF2YWxpZFRyYW5zaXRpb25zLmluY2x1ZGVzKG5ld1N0YXR1cykpIHtcbiAgICAgIGNvbnN0IGVycm9yID0gYENhbm5vdCB0cmFuc2l0aW9uIGZyb20gJHtjdXJyZW50U3RhdHVzfSB0byAke25ld1N0YXR1c30uIFZhbGlkIHRyYW5zaXRpb25zOiAke3ZhbGlkVHJhbnNpdGlvbnMuam9pbignLCAnKX1gO1xuICAgICAgbG9nZ2VyLndhcm4oJ0ludmFsaWQgc3RhdHVzIHRyYW5zaXRpb24nLCB7IGN1cnJlbnRTdGF0dXMsIG5ld1N0YXR1cywgZXJyb3IgfSk7XG4gICAgICByZXR1cm4geyBpc1ZhbGlkOiBmYWxzZSwgZXJyb3IgfTtcbiAgICB9XG5cbiAgICBsb2dnZXIuaW5mbygnU3RhdHVzIHRyYW5zaXRpb24gaXMgdmFsaWQnLCB7IGN1cnJlbnRTdGF0dXMsIG5ld1N0YXR1cyB9KTtcbiAgICByZXR1cm4geyBpc1ZhbGlkOiB0cnVlIH07XG4gIH1cblxuICAvKipcbiAgICogQ2hlY2sgZm9yIHNjaGVkdWxpbmcgY29uZmxpY3RzIGZvciBhIHRoZXJhcGlzdFxuICAgKiBSZXR1cm5zIGRldGFpbGVkIGNvbmZsaWN0IGluZm9ybWF0aW9uXG4gICAqL1xuICBhc3luYyBjaGVja1NjaGVkdWxpbmdDb25mbGljdHMoXG4gICAgdGhlcmFwaXN0SWQ6IG51bWJlcixcbiAgICBzdGFydFRpbWU6IERhdGUsXG4gICAgZW5kVGltZTogRGF0ZSxcbiAgICBleGNsdWRlQXBwb2ludG1lbnRJZD86IG51bWJlclxuICApOiBQcm9taXNlPHtcbiAgICBoYXNDb25mbGljdHM6IGJvb2xlYW47XG4gICAgY29uZmxpY3RzOiBBcHBvaW50bWVudFtdO1xuICAgIG1lc3NhZ2U/OiBzdHJpbmc7XG4gIH0+IHtcbiAgICB0cnkge1xuICAgICAgbG9nZ2VyLmluZm8oJ0NoZWNraW5nIHNjaGVkdWxpbmcgY29uZmxpY3RzJywge1xuICAgICAgICB0aGVyYXBpc3RJZCxcbiAgICAgICAgc3RhcnRUaW1lOiBzdGFydFRpbWUudG9JU09TdHJpbmcoKSxcbiAgICAgICAgZW5kVGltZTogZW5kVGltZS50b0lTT1N0cmluZygpLFxuICAgICAgICBleGNsdWRlQXBwb2ludG1lbnRJZCxcbiAgICAgIH0pO1xuXG4gICAgICAvLyBWYWxpZGF0ZSB0aW1lIHJhbmdlXG4gICAgICBpZiAoc3RhcnRUaW1lID49IGVuZFRpbWUpIHtcbiAgICAgICAgY29uc3QgZXJyb3IgPSAnU3RhcnQgdGltZSBtdXN0IGJlIGJlZm9yZSBlbmQgdGltZSc7XG4gICAgICAgIGxvZ2dlci53YXJuKCdJbnZhbGlkIHRpbWUgcmFuZ2UnLCB7XG4gICAgICAgICAgc3RhcnRUaW1lOiBzdGFydFRpbWUudG9JU09TdHJpbmcoKSxcbiAgICAgICAgICBlbmRUaW1lOiBlbmRUaW1lLnRvSVNPU3RyaW5nKCksXG4gICAgICAgIH0pO1xuICAgICAgICByZXR1cm4ge1xuICAgICAgICAgIGhhc0NvbmZsaWN0czogdHJ1ZSxcbiAgICAgICAgICBjb25mbGljdHM6IFtdLFxuICAgICAgICAgIG1lc3NhZ2U6IGVycm9yLFxuICAgICAgICB9O1xuICAgICAgfVxuXG4gICAgICAvLyBGaW5kIG92ZXJsYXBwaW5nIGFwcG9pbnRtZW50c1xuICAgICAgY29uc3QgY29uZmxpY3RzID0gYXdhaXQgdGhpcy5wcmlzbWEuYXBwb2ludG1lbnQuZmluZE1hbnkoe1xuICAgICAgICB3aGVyZToge1xuICAgICAgICAgIHRoZXJhcGlzdElkLFxuICAgICAgICAgIHN0YXJ0VGltZToge1xuICAgICAgICAgICAgbHQ6IGVuZFRpbWUsXG4gICAgICAgICAgfSxcbiAgICAgICAgICBlbmRUaW1lOiB7XG4gICAgICAgICAgICBndDogc3RhcnRUaW1lLFxuICAgICAgICAgIH0sXG4gICAgICAgICAgc3RhdHVzOiB7XG4gICAgICAgICAgICBpbjogWydzY2hlZHVsZWQnLCAnY29uZmlybWVkJywgJ2luLXByb2dyZXNzJ10sXG4gICAgICAgICAgfSxcbiAgICAgICAgICAuLi4oZXhjbHVkZUFwcG9pbnRtZW50SWQgJiYgeyBpZDogeyBub3Q6IGV4Y2x1ZGVBcHBvaW50bWVudElkIH0gfSksXG4gICAgICAgIH0sXG4gICAgICAgIGluY2x1ZGU6IHtcbiAgICAgICAgICBjbGllbnQ6IHRydWUsXG4gICAgICAgIH0sXG4gICAgICB9KTtcblxuICAgICAgY29uc3QgaGFzQ29uZmxpY3RzID0gY29uZmxpY3RzLmxlbmd0aCA+IDA7XG5cbiAgICAgIGlmIChoYXNDb25mbGljdHMpIHtcbiAgICAgICAgY29uc3QgY29uZmxpY3REZXRhaWxzID0gY29uZmxpY3RzXG4gICAgICAgICAgLm1hcChcbiAgICAgICAgICAgIChjKSA9PlxuICAgICAgICAgICAgICBgJHtjLnN0YXJ0VGltZS50b0lTT1N0cmluZygpfSAtICR7Yy5lbmRUaW1lLnRvSVNPU3RyaW5nKCl9ICgke2Muc3RhdHVzfSlgXG4gICAgICAgICAgKVxuICAgICAgICAgIC5qb2luKCc7ICcpO1xuICAgICAgICBsb2dnZXIud2FybignU2NoZWR1bGluZyBjb25mbGljdHMgZm91bmQnLCB7XG4gICAgICAgICAgdGhlcmFwaXN0SWQsXG4gICAgICAgICAgY29uZmxpY3RDb3VudDogY29uZmxpY3RzLmxlbmd0aCxcbiAgICAgICAgICBjb25mbGljdERldGFpbHMsXG4gICAgICAgIH0pO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgbG9nZ2VyLmluZm8oJ05vIHNjaGVkdWxpbmcgY29uZmxpY3RzIGZvdW5kJywgeyB0aGVyYXBpc3RJZCB9KTtcbiAgICAgIH1cblxuICAgICAgcmV0dXJuIHtcbiAgICAgICAgaGFzQ29uZmxpY3RzLFxuICAgICAgICBjb25mbGljdHMsXG4gICAgICAgIG1lc3NhZ2U6IGhhc0NvbmZsaWN0c1xuICAgICAgICAgID8gYEZvdW5kICR7Y29uZmxpY3RzLmxlbmd0aH0gY29uZmxpY3RpbmcgYXBwb2ludG1lbnQocylgXG4gICAgICAgICAgOiB1bmRlZmluZWQsXG4gICAgICB9O1xuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBsb2dnZXIuZXJyb3IoJ0ZhaWxlZCB0byBjaGVjayBzY2hlZHVsaW5nIGNvbmZsaWN0cycsIHtcbiAgICAgICAgdGhlcmFwaXN0SWQsXG4gICAgICAgIGVycm9yOiBlcnJvciBpbnN0YW5jZW9mIEVycm9yID8gZXJyb3IubWVzc2FnZSA6IFN0cmluZyhlcnJvciksXG4gICAgICB9KTtcbiAgICAgIHRocm93IGVycm9yO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBWYWxpZGF0ZSBhcHBvaW50bWVudCBjYW4gYmUgc2NoZWR1bGVkXG4gICAqIENoZWNrcyB0aGVyYXBpc3QgYXZhaWxhYmlsaXR5LCBjbGllbnQgYXZhaWxhYmlsaXR5LCBhbmQgY29uZmxpY3RzXG4gICAqL1xuICBhc3luYyB2YWxpZGF0ZUFwcG9pbnRtZW50U2NoZWR1bGluZyhcbiAgICB0aGVyYXBpc3RJZDogbnVtYmVyLFxuICAgIGNsaWVudElkOiBudW1iZXIgfCB1bmRlZmluZWQsXG4gICAgc3RhcnRUaW1lOiBEYXRlLFxuICAgIGVuZFRpbWU6IERhdGUsXG4gICAgZXhjbHVkZUFwcG9pbnRtZW50SWQ/OiBudW1iZXJcbiAgKTogUHJvbWlzZTx7XG4gICAgaXNWYWxpZDogYm9vbGVhbjtcbiAgICBlcnJvcnM6IHN0cmluZ1tdO1xuICB9PiB7XG4gICAgdHJ5IHtcbiAgICAgIGxvZ2dlci5pbmZvKCdWYWxpZGF0aW5nIGFwcG9pbnRtZW50IHNjaGVkdWxpbmcnLCB7XG4gICAgICAgIHRoZXJhcGlzdElkLFxuICAgICAgICBjbGllbnRJZCxcbiAgICAgICAgc3RhcnRUaW1lOiBzdGFydFRpbWUudG9JU09TdHJpbmcoKSxcbiAgICAgICAgZW5kVGltZTogZW5kVGltZS50b0lTT1N0cmluZygpLFxuICAgICAgfSk7XG5cbiAgICAgIGNvbnN0IGVycm9yczogc3RyaW5nW10gPSBbXTtcblxuICAgICAgLy8gVmFsaWRhdGUgdGltZSByYW5nZVxuICAgICAgaWYgKHN0YXJ0VGltZSA+PSBlbmRUaW1lKSB7XG4gICAgICAgIGVycm9ycy5wdXNoKCdTdGFydCB0aW1lIG11c3QgYmUgYmVmb3JlIGVuZCB0aW1lJyk7XG4gICAgICB9XG5cbiAgICAgIC8vIFZhbGlkYXRlIGFwcG9pbnRtZW50IGlzIGluIHRoZSBmdXR1cmVcbiAgICAgIGlmIChzdGFydFRpbWUgPCBuZXcgRGF0ZSgpKSB7XG4gICAgICAgIGVycm9ycy5wdXNoKCdBcHBvaW50bWVudCBjYW5ub3QgYmUgc2NoZWR1bGVkIGluIHRoZSBwYXN0Jyk7XG4gICAgICB9XG5cbiAgICAgIC8vIENoZWNrIHRoZXJhcGlzdCBjb25mbGljdHNcbiAgICAgIGNvbnN0IHRoZXJhcGlzdENvbmZsaWN0cyA9IGF3YWl0IHRoaXMuY2hlY2tTY2hlZHVsaW5nQ29uZmxpY3RzKFxuICAgICAgICB0aGVyYXBpc3RJZCxcbiAgICAgICAgc3RhcnRUaW1lLFxuICAgICAgICBlbmRUaW1lLFxuICAgICAgICBleGNsdWRlQXBwb2ludG1lbnRJZFxuICAgICAgKTtcblxuICAgICAgaWYgKHRoZXJhcGlzdENvbmZsaWN0cy5oYXNDb25mbGljdHMpIHtcbiAgICAgICAgZXJyb3JzLnB1c2goXG4gICAgICAgICAgYFRoZXJhcGlzdCBoYXMgY29uZmxpY3RpbmcgYXBwb2ludG1lbnQocyk6ICR7dGhlcmFwaXN0Q29uZmxpY3RzLm1lc3NhZ2V9YFxuICAgICAgICApO1xuICAgICAgfVxuXG4gICAgICAvLyBDaGVjayBjbGllbnQgY29uZmxpY3RzIGlmIHByb3ZpZGVkXG4gICAgICBpZiAoY2xpZW50SWQpIHtcbiAgICAgICAgY29uc3QgY2xpZW50Q29uZmxpY3RzID0gYXdhaXQgdGhpcy5wcmlzbWEuYXBwb2ludG1lbnQuZmluZE1hbnkoe1xuICAgICAgICAgIHdoZXJlOiB7XG4gICAgICAgICAgICBjbGllbnRJZCxcbiAgICAgICAgICAgIHN0YXJ0VGltZToge1xuICAgICAgICAgICAgICBsdDogZW5kVGltZSxcbiAgICAgICAgICAgIH0sXG4gICAgICAgICAgICBlbmRUaW1lOiB7XG4gICAgICAgICAgICAgIGd0OiBzdGFydFRpbWUsXG4gICAgICAgICAgICB9LFxuICAgICAgICAgICAgc3RhdHVzOiB7XG4gICAgICAgICAgICAgIGluOiBbJ3NjaGVkdWxlZCcsICdjb25maXJtZWQnLCAnaW4tcHJvZ3Jlc3MnXSxcbiAgICAgICAgICAgIH0sXG4gICAgICAgICAgICAuLi4oZXhjbHVkZUFwcG9pbnRtZW50SWQgJiYgeyBpZDogeyBub3Q6IGV4Y2x1ZGVBcHBvaW50bWVudElkIH0gfSksXG4gICAgICAgICAgfSxcbiAgICAgICAgfSk7XG5cbiAgICAgICAgaWYgKGNsaWVudENvbmZsaWN0cy5sZW5ndGggPiAwKSB7XG4gICAgICAgICAgZXJyb3JzLnB1c2goXG4gICAgICAgICAgICBgQ2xpZW50IGhhcyAke2NsaWVudENvbmZsaWN0cy5sZW5ndGh9IGNvbmZsaWN0aW5nIGFwcG9pbnRtZW50KHMpYFxuICAgICAgICAgICk7XG4gICAgICAgIH1cbiAgICAgIH1cblxuICAgICAgY29uc3QgaXNWYWxpZCA9IGVycm9ycy5sZW5ndGggPT09IDA7XG5cbiAgICAgIGxvZ2dlci5pbmZvKCdBcHBvaW50bWVudCBzY2hlZHVsaW5nIHZhbGlkYXRpb24gcmVzdWx0Jywge1xuICAgICAgICB0aGVyYXBpc3RJZCxcbiAgICAgICAgY2xpZW50SWQsXG4gICAgICAgIGlzVmFsaWQsXG4gICAgICAgIGVycm9yQ291bnQ6IGVycm9ycy5sZW5ndGgsXG4gICAgICB9KTtcblxuICAgICAgcmV0dXJuIHsgaXNWYWxpZCwgZXJyb3JzIH07XG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIGxvZ2dlci5lcnJvcignRmFpbGVkIHRvIHZhbGlkYXRlIGFwcG9pbnRtZW50IHNjaGVkdWxpbmcnLCB7XG4gICAgICAgIHRoZXJhcGlzdElkLFxuICAgICAgICBjbGllbnRJZCxcbiAgICAgICAgZXJyb3I6IGVycm9yIGluc3RhbmNlb2YgRXJyb3IgPyBlcnJvci5tZXNzYWdlIDogU3RyaW5nKGVycm9yKSxcbiAgICAgIH0pO1xuICAgICAgdGhyb3cgZXJyb3I7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZSB2aWRlbyByb29tIGZvciBhcHBvaW50bWVudFxuICAgKiBHZW5lcmF0ZXMgdmlkZW8gcm9vbSBVUkwgYW5kIElEXG4gICAqL1xuICBhc3luYyBjcmVhdGVWaWRlb1Jvb20oYXBwb2ludG1lbnRJZDogbnVtYmVyKTogUHJvbWlzZTx7XG4gICAgdmlkZW9Sb29tVXJsOiBzdHJpbmc7XG4gICAgdmlkZW9Sb29tSWQ6IHN0cmluZztcbiAgfT4ge1xuICAgIHRyeSB7XG4gICAgICBsb2dnZXIuaW5mbygnQ3JlYXRpbmcgdmlkZW8gcm9vbSBmb3IgYXBwb2ludG1lbnQnLCB7IGFwcG9pbnRtZW50SWQ6IGFwcG9pbnRtZW50SWQudG9TdHJpbmcoKSB9KTtcblxuICAgICAgLy8gR2VuZXJhdGUgdmlkZW8gcm9vbSBJRCAoY291bGQgaW50ZWdyYXRlIHdpdGggYWN0dWFsIHZpZGVvIHNlcnZpY2UpXG4gICAgICBjb25zdCB2aWRlb1Jvb21JZCA9IGByb29tLSR7YXBwb2ludG1lbnRJZH0tJHtEYXRlLm5vdygpfWA7XG4gICAgICBjb25zdCB2aWRlb1Jvb21VcmwgPSBgJHtwcm9jZXNzLmVudi5WSURFT19ST09NX0JBU0VfVVJMIHx8ICdodHRwczovL3ZpZGVvLmV4YW1wbGUuY29tJ30vcm9vbXMvJHt2aWRlb1Jvb21JZH1gO1xuXG4gICAgICBsb2dnZXIuaW5mbygnVmlkZW8gcm9vbSBjcmVhdGVkJywge1xuICAgICAgICBhcHBvaW50bWVudElkOiBhcHBvaW50bWVudElkLnRvU3RyaW5nKCksXG4gICAgICAgIHZpZGVvUm9vbUlkLFxuICAgICAgICB2aWRlb1Jvb21VcmwsXG4gICAgICB9KTtcblxuICAgICAgcmV0dXJuIHsgdmlkZW9Sb29tVXJsLCB2aWRlb1Jvb21JZCB9O1xuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBsb2dnZXIuZXJyb3IoJ0ZhaWxlZCB0byBjcmVhdGUgdmlkZW8gcm9vbScsIHtcbiAgICAgICAgYXBwb2ludG1lbnRJZDogYXBwb2ludG1lbnRJZC50b1N0cmluZygpLFxuICAgICAgICBlcnJvcjogZXJyb3IgaW5zdGFuY2VvZiBFcnJvciA/IGVycm9yLm1lc3NhZ2UgOiBTdHJpbmcoZXJyb3IpLFxuICAgICAgfSk7XG4gICAgICB0aHJvdyBlcnJvcjtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogVXBkYXRlIGFwcG9pbnRtZW50IHdpdGggdmlkZW8gcm9vbSBpbmZvcm1hdGlvblxuICAgKi9cbiAgYXN5bmMgdXBkYXRlQXBwb2ludG1lbnRXaXRoVmlkZW9Sb29tKFxuICAgIGFwcG9pbnRtZW50SWQ6IG51bWJlclxuICApOiBQcm9taXNlPEFwcG9pbnRtZW50PiB7XG4gICAgdHJ5IHtcbiAgICAgIGxvZ2dlci5pbmZvKCdVcGRhdGluZyBhcHBvaW50bWVudCB3aXRoIHZpZGVvIHJvb20nLCB7IGFwcG9pbnRtZW50SWQ6IGFwcG9pbnRtZW50SWQudG9TdHJpbmcoKSB9KTtcblxuICAgICAgY29uc3QgeyB2aWRlb1Jvb21VcmwsIHZpZGVvUm9vbUlkIH0gPSBhd2FpdCB0aGlzLmNyZWF0ZVZpZGVvUm9vbShcbiAgICAgICAgYXBwb2ludG1lbnRJZFxuICAgICAgKTtcblxuICAgICAgY29uc3QgdXBkYXRlZCA9IGF3YWl0IHRoaXMucHJpc21hLmFwcG9pbnRtZW50LnVwZGF0ZSh7XG4gICAgICAgIHdoZXJlOiB7IGlkOiBhcHBvaW50bWVudElkIH0sXG4gICAgICAgIGRhdGE6IHtcbiAgICAgICAgICB2aWRlb1Jvb21VcmwsXG4gICAgICAgICAgdmlkZW9Sb29tSWQsXG4gICAgICAgIH0sXG4gICAgICB9KTtcblxuICAgICAgbG9nZ2VyLmluZm8oJ0FwcG9pbnRtZW50IHVwZGF0ZWQgd2l0aCB2aWRlbyByb29tJywge1xuICAgICAgICBhcHBvaW50bWVudElkOiBhcHBvaW50bWVudElkLnRvU3RyaW5nKCksXG4gICAgICAgIHZpZGVvUm9vbUlkLFxuICAgICAgfSk7XG5cbiAgICAgIHJldHVybiB1cGRhdGVkO1xuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBsb2dnZXIuZXJyb3IoJ0ZhaWxlZCB0byB1cGRhdGUgYXBwb2ludG1lbnQgd2l0aCB2aWRlbyByb29tJywge1xuICAgICAgICBhcHBvaW50bWVudElkOiBhcHBvaW50bWVudElkLnRvU3RyaW5nKCksXG4gICAgICAgIGVycm9yOiBlcnJvciBpbnN0YW5jZW9mIEVycm9yID8gZXJyb3IubWVzc2FnZSA6IFN0cmluZyhlcnJvciksXG4gICAgICB9KTtcbiAgICAgIHRocm93IGVycm9yO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBUcmFuc2l0aW9uIGFwcG9pbnRtZW50IHN0YXR1cyB3aXRoIHZhbGlkYXRpb25cbiAgICovXG4gIGFzeW5jIHRyYW5zaXRpb25BcHBvaW50bWVudFN0YXR1cyhcbiAgICBhcHBvaW50bWVudElkOiBudW1iZXIsXG4gICAgbmV3U3RhdHVzOiBzdHJpbmdcbiAgKTogUHJvbWlzZTxBcHBvaW50bWVudD4ge1xuICAgIHRyeSB7XG4gICAgICBsb2dnZXIuaW5mbygnVHJhbnNpdGlvbmluZyBhcHBvaW50bWVudCBzdGF0dXMnLCB7XG4gICAgICAgIGFwcG9pbnRtZW50SWQ6IGFwcG9pbnRtZW50SWQudG9TdHJpbmcoKSxcbiAgICAgICAgbmV3U3RhdHVzLFxuICAgICAgfSk7XG5cbiAgICAgIC8vIEdldCBjdXJyZW50IGFwcG9pbnRtZW50XG4gICAgICBjb25zdCBhcHBvaW50bWVudCA9IGF3YWl0IHRoaXMucHJpc21hLmFwcG9pbnRtZW50LmZpbmRVbmlxdWUoe1xuICAgICAgICB3aGVyZTogeyBpZDogYXBwb2ludG1lbnRJZCB9LFxuICAgICAgfSk7XG5cbiAgICAgIGlmICghYXBwb2ludG1lbnQpIHtcbiAgICAgICAgY29uc3QgZXJyb3IgPSBuZXcgRXJyb3IoJ0FwcG9pbnRtZW50IG5vdCBmb3VuZCcpO1xuICAgICAgICBsb2dnZXIud2FybignU3RhdHVzIHRyYW5zaXRpb24gZmFpbGVkIC0gYXBwb2ludG1lbnQgbm90IGZvdW5kJywge1xuICAgICAgICAgIGFwcG9pbnRtZW50SWQ6IGFwcG9pbnRtZW50SWQudG9TdHJpbmcoKSxcbiAgICAgICAgfSk7XG4gICAgICAgIHRocm93IGVycm9yO1xuICAgICAgfVxuXG4gICAgICAvLyBWYWxpZGF0ZSB0cmFuc2l0aW9uXG4gICAgICBjb25zdCB2YWxpZGF0aW9uID0gdGhpcy52YWxpZGF0ZVN0YXR1c1RyYW5zaXRpb24oXG4gICAgICAgIGFwcG9pbnRtZW50LnN0YXR1cyxcbiAgICAgICAgbmV3U3RhdHVzXG4gICAgICApO1xuXG4gICAgICBpZiAoIXZhbGlkYXRpb24uaXNWYWxpZCkge1xuICAgICAgICBjb25zdCBlcnJvciA9IG5ldyBFcnJvcih2YWxpZGF0aW9uLmVycm9yKTtcbiAgICAgICAgbG9nZ2VyLndhcm4oJ1N0YXR1cyB0cmFuc2l0aW9uIGZhaWxlZCAtIGludmFsaWQgdHJhbnNpdGlvbicsIHtcbiAgICAgICAgICBhcHBvaW50bWVudElkOiBhcHBvaW50bWVudElkLnRvU3RyaW5nKCksXG4gICAgICAgICAgY3VycmVudFN0YXR1czogYXBwb2ludG1lbnQuc3RhdHVzLFxuICAgICAgICAgIG5ld1N0YXR1cyxcbiAgICAgICAgICBlcnJvcjogdmFsaWRhdGlvbi5lcnJvcixcbiAgICAgICAgfSk7XG4gICAgICAgIHRocm93IGVycm9yO1xuICAgICAgfVxuXG4gICAgICAvLyBJZiB0cmFuc2l0aW9uaW5nIHRvIGluLXByb2dyZXNzLCBjcmVhdGUgdmlkZW8gcm9vbSBpZiBub3QgZXhpc3RzXG4gICAgICBpZiAobmV3U3RhdHVzID09PSAnaW4tcHJvZ3Jlc3MnICYmICFhcHBvaW50bWVudC52aWRlb1Jvb21VcmwpIHtcbiAgICAgICAgbG9nZ2VyLmluZm8oJ0NyZWF0aW5nIHZpZGVvIHJvb20gZm9yIGluLXByb2dyZXNzIGFwcG9pbnRtZW50Jywge1xuICAgICAgICAgIGFwcG9pbnRtZW50SWQ6IGFwcG9pbnRtZW50SWQudG9TdHJpbmcoKSxcbiAgICAgICAgfSk7XG4gICAgICAgIHJldHVybiBhd2FpdCB0aGlzLnVwZGF0ZUFwcG9pbnRtZW50V2l0aFZpZGVvUm9vbShhcHBvaW50bWVudElkKTtcbiAgICAgIH1cblxuICAgICAgLy8gVXBkYXRlIHN0YXR1c1xuICAgICAgY29uc3QgdXBkYXRlZCA9IGF3YWl0IHRoaXMucHJpc21hLmFwcG9pbnRtZW50LnVwZGF0ZSh7XG4gICAgICAgIHdoZXJlOiB7IGlkOiBhcHBvaW50bWVudElkIH0sXG4gICAgICAgIGRhdGE6IHsgc3RhdHVzOiBuZXdTdGF0dXMgfSxcbiAgICAgIH0pO1xuXG4gICAgICBsb2dnZXIuaW5mbygnQXBwb2ludG1lbnQgc3RhdHVzIHRyYW5zaXRpb25lZCBzdWNjZXNzZnVsbHknLCB7XG4gICAgICAgIGFwcG9pbnRtZW50SWQ6IGFwcG9pbnRtZW50SWQudG9TdHJpbmcoKSxcbiAgICAgICAgcHJldmlvdXNTdGF0dXM6IGFwcG9pbnRtZW50LnN0YXR1cyxcbiAgICAgICAgbmV3U3RhdHVzLFxuICAgICAgfSk7XG5cbiAgICAgIHJldHVybiB1cGRhdGVkO1xuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBsb2dnZXIuZXJyb3IoJ0ZhaWxlZCB0byB0cmFuc2l0aW9uIGFwcG9pbnRtZW50IHN0YXR1cycsIHtcbiAgICAgICAgYXBwb2ludG1lbnRJZDogYXBwb2ludG1lbnRJZC50b1N0cmluZygpLFxuICAgICAgICBuZXdTdGF0dXMsXG4gICAgICAgIGVycm9yOiBlcnJvciBpbnN0YW5jZW9mIEVycm9yID8gZXJyb3IubWVzc2FnZSA6IFN0cmluZyhlcnJvciksXG4gICAgICB9KTtcbiAgICAgIHRocm93IGVycm9yO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBHZXQgYXBwb2ludG1lbnQgYXZhaWxhYmlsaXR5IGZvciBhIHRoZXJhcGlzdCBvbiBhIHNwZWNpZmljIGRhdGVcbiAgICovXG4gIGFzeW5jIGdldFRoZXJhcGlzdEF2YWlsYWJpbGl0eShcbiAgICB0aGVyYXBpc3RJZDogbnVtYmVyLFxuICAgIGRhdGU6IERhdGVcbiAgKTogUHJvbWlzZTx7XG4gICAgZGF0ZTogc3RyaW5nO1xuICAgIGF2YWlsYWJsZVNsb3RzOiBBcnJheTx7XG4gICAgICBzdGFydFRpbWU6IERhdGU7XG4gICAgICBlbmRUaW1lOiBEYXRlO1xuICAgICAgZHVyYXRpb25NaW51dGVzOiBudW1iZXI7XG4gICAgfT47XG4gICAgYm9va2VkU2xvdHM6IEFycmF5PHtcbiAgICAgIHN0YXJ0VGltZTogRGF0ZTtcbiAgICAgIGVuZFRpbWU6IERhdGU7XG4gICAgICBhcHBvaW50bWVudElkOiBudW1iZXI7XG4gICAgICBjbGllbnROYW1lPzogc3RyaW5nO1xuICAgIH0+O1xuICB9PiB7XG4gICAgdHJ5IHtcbiAgICAgIGxvZ2dlci5pbmZvKCdHZXR0aW5nIHRoZXJhcGlzdCBhdmFpbGFiaWxpdHknLCB7XG4gICAgICAgIHRoZXJhcGlzdElkLFxuICAgICAgICBkYXRlOiBkYXRlLnRvSVNPU3RyaW5nKCksXG4gICAgICB9KTtcblxuICAgICAgLy8gR2V0IGFsbCBhcHBvaW50bWVudHMgZm9yIHRoZSB0aGVyYXBpc3Qgb24gdGhpcyBkYXRlXG4gICAgICBjb25zdCBkYXlTdGFydCA9IG5ldyBEYXRlKGRhdGUpO1xuICAgICAgZGF5U3RhcnQuc2V0SG91cnMoMCwgMCwgMCwgMCk7XG5cbiAgICAgIGNvbnN0IGRheUVuZCA9IG5ldyBEYXRlKGRhdGUpO1xuICAgICAgZGF5RW5kLnNldEhvdXJzKDIzLCA1OSwgNTksIDk5OSk7XG5cbiAgICAgIGNvbnN0IGFwcG9pbnRtZW50cyA9IGF3YWl0IHRoaXMucHJpc21hLmFwcG9pbnRtZW50LmZpbmRNYW55KHtcbiAgICAgICAgd2hlcmU6IHtcbiAgICAgICAgICB0aGVyYXBpc3RJZCxcbiAgICAgICAgICBzdGFydFRpbWU6IHtcbiAgICAgICAgICAgIGd0ZTogZGF5U3RhcnQsXG4gICAgICAgICAgICBsdGU6IGRheUVuZCxcbiAgICAgICAgICB9LFxuICAgICAgICAgIHN0YXR1czoge1xuICAgICAgICAgICAgaW46IFsnc2NoZWR1bGVkJywgJ2NvbmZpcm1lZCcsICdpbi1wcm9ncmVzcyddLFxuICAgICAgICAgIH0sXG4gICAgICAgIH0sXG4gICAgICAgIGluY2x1ZGU6IHtcbiAgICAgICAgICBjbGllbnQ6IHRydWUsXG4gICAgICAgIH0sXG4gICAgICAgIG9yZGVyQnk6IHsgc3RhcnRUaW1lOiAnYXNjJyB9LFxuICAgICAgfSk7XG5cbiAgICAgIC8vIERlZmluZSB3b3JraW5nIGhvdXJzICg5IEFNIHRvIDUgUE0pXG4gICAgICBjb25zdCB3b3JraW5nSG91clN0YXJ0ID0gOTtcbiAgICAgIGNvbnN0IHdvcmtpbmdIb3VyRW5kID0gMTc7XG4gICAgICBjb25zdCBzbG90RHVyYXRpb24gPSAzMDsgLy8gMzAtbWludXRlIHNsb3RzXG5cbiAgICAgIC8vIENhbGN1bGF0ZSBhdmFpbGFibGUgc2xvdHNcbiAgICAgIGNvbnN0IGF2YWlsYWJsZVNsb3RzOiBBcnJheTx7XG4gICAgICAgIHN0YXJ0VGltZTogRGF0ZTtcbiAgICAgICAgZW5kVGltZTogRGF0ZTtcbiAgICAgICAgZHVyYXRpb25NaW51dGVzOiBudW1iZXI7XG4gICAgICB9PiA9IFtdO1xuXG4gICAgICBsZXQgY3VycmVudFRpbWUgPSBuZXcgRGF0ZShkYXlTdGFydCk7XG4gICAgICBjdXJyZW50VGltZS5zZXRIb3Vycyh3b3JraW5nSG91clN0YXJ0LCAwLCAwLCAwKTtcblxuICAgICAgY29uc3QgZGF5RW5kVGltZSA9IG5ldyBEYXRlKGRheVN0YXJ0KTtcbiAgICAgIGRheUVuZFRpbWUuc2V0SG91cnMod29ya2luZ0hvdXJFbmQsIDAsIDAsIDApO1xuXG4gICAgICB3aGlsZSAoY3VycmVudFRpbWUgPCBkYXlFbmRUaW1lKSB7XG4gICAgICAgIGNvbnN0IHNsb3RFbmQgPSBuZXcgRGF0ZShjdXJyZW50VGltZSk7XG4gICAgICAgIHNsb3RFbmQuc2V0TWludXRlcyhzbG90RW5kLmdldE1pbnV0ZXMoKSArIHNsb3REdXJhdGlvbik7XG5cbiAgICAgICAgLy8gQ2hlY2sgaWYgdGhpcyBzbG90IGNvbmZsaWN0cyB3aXRoIGFueSBhcHBvaW50bWVudFxuICAgICAgICBjb25zdCBoYXNDb25mbGljdCA9IGFwcG9pbnRtZW50cy5zb21lKFxuICAgICAgICAgIChhcHQpID0+IGFwdC5zdGFydFRpbWUgPCBzbG90RW5kICYmIGFwdC5lbmRUaW1lID4gY3VycmVudFRpbWVcbiAgICAgICAgKTtcblxuICAgICAgICBpZiAoIWhhc0NvbmZsaWN0KSB7XG4gICAgICAgICAgYXZhaWxhYmxlU2xvdHMucHVzaCh7XG4gICAgICAgICAgICBzdGFydFRpbWU6IG5ldyBEYXRlKGN1cnJlbnRUaW1lKSxcbiAgICAgICAgICAgIGVuZFRpbWU6IG5ldyBEYXRlKHNsb3RFbmQpLFxuICAgICAgICAgICAgZHVyYXRpb25NaW51dGVzOiBzbG90RHVyYXRpb24sXG4gICAgICAgICAgfSk7XG4gICAgICAgIH1cblxuICAgICAgICBjdXJyZW50VGltZSA9IHNsb3RFbmQ7XG4gICAgICB9XG5cbiAgICAgIC8vIEZvcm1hdCBib29rZWQgc2xvdHNcbiAgICAgIGNvbnN0IGJvb2tlZFNsb3RzID0gYXBwb2ludG1lbnRzLm1hcCgoYXB0KSA9PiAoe1xuICAgICAgICBzdGFydFRpbWU6IGFwdC5zdGFydFRpbWUsXG4gICAgICAgIGVuZFRpbWU6IGFwdC5lbmRUaW1lLFxuICAgICAgICBhcHBvaW50bWVudElkOiBhcHQuaWQsXG4gICAgICAgIGNsaWVudE5hbWU6IGFwdC5jbGllbnRcbiAgICAgICAgICA/IGAke2FwdC5jbGllbnQuZmlyc3ROYW1lfSAke2FwdC5jbGllbnQubGFzdE5hbWV9YFxuICAgICAgICAgIDogdW5kZWZpbmVkLFxuICAgICAgfSkpO1xuXG4gICAgICBsb2dnZXIuaW5mbygnVGhlcmFwaXN0IGF2YWlsYWJpbGl0eSBjYWxjdWxhdGVkJywge1xuICAgICAgICB0aGVyYXBpc3RJZCxcbiAgICAgICAgZGF0ZTogZGF0ZS50b0lTT1N0cmluZygpLFxuICAgICAgICBhdmFpbGFibGVTbG90c0NvdW50OiBhdmFpbGFibGVTbG90cy5sZW5ndGgsXG4gICAgICAgIGJvb2tlZFNsb3RzQ291bnQ6IGJvb2tlZFNsb3RzLmxlbmd0aCxcbiAgICAgIH0pO1xuXG4gICAgICByZXR1cm4ge1xuICAgICAgICBkYXRlOiBkYXRlLnRvSVNPU3RyaW5nKCkuc3BsaXQoJ1QnKVswXSxcbiAgICAgICAgYXZhaWxhYmxlU2xvdHMsXG4gICAgICAgIGJvb2tlZFNsb3RzLFxuICAgICAgfTtcbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgbG9nZ2VyLmVycm9yKCdGYWlsZWQgdG8gZ2V0IHRoZXJhcGlzdCBhdmFpbGFiaWxpdHknLCB7XG4gICAgICAgIHRoZXJhcGlzdElkLFxuICAgICAgICBlcnJvcjogZXJyb3IgaW5zdGFuY2VvZiBFcnJvciA/IGVycm9yLm1lc3NhZ2UgOiBTdHJpbmcoZXJyb3IpLFxuICAgICAgfSk7XG4gICAgICB0aHJvdyBlcnJvcjtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogR2V0IHVwY29taW5nIGFwcG9pbnRtZW50cyBmb3IgYSB0aGVyYXBpc3RcbiAgICovXG4gIGFzeW5jIGdldFVwY29taW5nQXBwb2ludG1lbnRzRm9yVGhlcmFwaXN0KFxuICAgIHRoZXJhcGlzdElkOiBudW1iZXIsXG4gICAgbGltaXQ6IG51bWJlciA9IDEwXG4gICk6IFByb21pc2U8KEFwcG9pbnRtZW50ICYgeyBjbGllbnQ6IFVzZXIgfCBudWxsIH0pW10+IHtcbiAgICB0cnkge1xuICAgICAgbG9nZ2VyLmluZm8oJ0dldHRpbmcgdXBjb21pbmcgYXBwb2ludG1lbnRzIGZvciB0aGVyYXBpc3QnLCB7XG4gICAgICAgIHRoZXJhcGlzdElkLFxuICAgICAgICBsaW1pdCxcbiAgICAgIH0pO1xuXG4gICAgICBjb25zdCBhcHBvaW50bWVudHMgPSBhd2FpdCB0aGlzLnByaXNtYS5hcHBvaW50bWVudC5maW5kTWFueSh7XG4gICAgICAgIHdoZXJlOiB7XG4gICAgICAgICAgdGhlcmFwaXN0SWQsXG4gICAgICAgICAgc3RhcnRUaW1lOiB7XG4gICAgICAgICAgICBndGU6IG5ldyBEYXRlKCksXG4gICAgICAgICAgfSxcbiAgICAgICAgICBzdGF0dXM6IHtcbiAgICAgICAgICAgIGluOiBbJ3NjaGVkdWxlZCcsICdjb25maXJtZWQnXSxcbiAgICAgICAgICB9LFxuICAgICAgICB9LFxuICAgICAgICBpbmNsdWRlOiB7XG4gICAgICAgICAgY2xpZW50OiB0cnVlLFxuICAgICAgICB9LFxuICAgICAgICBvcmRlckJ5OiB7IHN0YXJ0VGltZTogJ2FzYycgfSxcbiAgICAgICAgdGFrZTogbGltaXQsXG4gICAgICB9KTtcblxuICAgICAgbG9nZ2VyLmluZm8oJ1JldHJpZXZlZCB1cGNvbWluZyBhcHBvaW50bWVudHMgZm9yIHRoZXJhcGlzdCcsIHtcbiAgICAgICAgdGhlcmFwaXN0SWQsXG4gICAgICAgIGNvdW50OiBhcHBvaW50bWVudHMubGVuZ3RoLFxuICAgICAgfSk7XG5cbiAgICAgIHJldHVybiBhcHBvaW50bWVudHM7XG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIGxvZ2dlci5lcnJvcignRmFpbGVkIHRvIGdldCB1cGNvbWluZyBhcHBvaW50bWVudHMgZm9yIHRoZXJhcGlzdCcsIHtcbiAgICAgICAgdGhlcmFwaXN0SWQsXG4gICAgICAgIGVycm9yOiBlcnJvciBpbnN0YW5jZW9mIEVycm9yID8gZXJyb3IubWVzc2FnZSA6IFN0cmluZyhlcnJvciksXG4gICAgICB9KTtcbiAgICAgIHRocm93IGVycm9yO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBHZXQgdXBjb21pbmcgYXBwb2ludG1lbnRzIGZvciBhIGNsaWVudFxuICAgKi9cbiAgYXN5bmMgZ2V0VXBjb21pbmdBcHBvaW50bWVudHNGb3JDbGllbnQoXG4gICAgY2xpZW50SWQ6IG51bWJlcixcbiAgICBsaW1pdDogbnVtYmVyID0gMTBcbiAgKTogUHJvbWlzZTwoQXBwb2ludG1lbnQgJiB7IHRoZXJhcGlzdDogVXNlciB9KVtdPiB7XG4gICAgdHJ5IHtcbiAgICAgIGxvZ2dlci5pbmZvKCdHZXR0aW5nIHVwY29taW5nIGFwcG9pbnRtZW50cyBmb3IgY2xpZW50Jywge1xuICAgICAgICBjbGllbnRJZCxcbiAgICAgICAgbGltaXQsXG4gICAgICB9KTtcblxuICAgICAgY29uc3QgYXBwb2ludG1lbnRzID0gYXdhaXQgdGhpcy5wcmlzbWEuYXBwb2ludG1lbnQuZmluZE1hbnkoe1xuICAgICAgICB3aGVyZToge1xuICAgICAgICAgIGNsaWVudElkLFxuICAgICAgICAgIHN0YXJ0VGltZToge1xuICAgICAgICAgICAgZ3RlOiBuZXcgRGF0ZSgpLFxuICAgICAgICAgIH0sXG4gICAgICAgICAgc3RhdHVzOiB7XG4gICAgICAgICAgICBpbjogWydzY2hlZHVsZWQnLCAnY29uZmlybWVkJ10sXG4gICAgICAgICAgfSxcbiAgICAgICAgfSxcbiAgICAgICAgaW5jbHVkZToge1xuICAgICAgICAgIHRoZXJhcGlzdDogdHJ1ZSxcbiAgICAgICAgfSxcbiAgICAgICAgb3JkZXJCeTogeyBzdGFydFRpbWU6ICdhc2MnIH0sXG4gICAgICAgIHRha2U6IGxpbWl0LFxuICAgICAgfSk7XG5cbiAgICAgIGxvZ2dlci5pbmZvKCdSZXRyaWV2ZWQgdXBjb21pbmcgYXBwb2ludG1lbnRzIGZvciBjbGllbnQnLCB7XG4gICAgICAgIGNsaWVudElkLFxuICAgICAgICBjb3VudDogYXBwb2ludG1lbnRzLmxlbmd0aCxcbiAgICAgIH0pO1xuXG4gICAgICByZXR1cm4gYXBwb2ludG1lbnRzO1xuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBsb2dnZXIuZXJyb3IoJ0ZhaWxlZCB0byBnZXQgdXBjb21pbmcgYXBwb2ludG1lbnRzIGZvciBjbGllbnQnLCB7XG4gICAgICAgIGNsaWVudElkLFxuICAgICAgICBlcnJvcjogZXJyb3IgaW5zdGFuY2VvZiBFcnJvciA/IGVycm9yLm1lc3NhZ2UgOiBTdHJpbmcoZXJyb3IpLFxuICAgICAgfSk7XG4gICAgICB0aHJvdyBlcnJvcjtcbiAgICB9XG4gIH1cbn1cbiJdfQ==