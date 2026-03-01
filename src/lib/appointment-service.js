"use strict";
/**
 * Appointment Service Layer
 * Handles all database operations for appointments
 * Abstracts Prisma queries from Lambda handlers
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.AppointmentService = void 0;
/**
 * Standard include configuration for appointment queries
 * Loads client and therapist relations with nested therapistProfile
 */
const APPOINTMENT_INCLUDE = {
    client: true, // Include full client user data
    therapist: {
        include: {
            therapistProfile: true // Include nested therapist profile data
        }
    }
};
class AppointmentService {
    constructor(prisma) {
        this.prisma = prisma;
    }
    /**
     * Create a new appointment
     */
    async createAppointment(data) {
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
    async createAppointmentWithValidation(data) {
        // Check for scheduling conflicts
        const hasConflict = await this.hasSchedulingConflict(data.therapistId, data.startTime, data.endTime);
        if (hasConflict) {
            throw new Error(`Scheduling conflict detected for therapist ${data.therapistId} at ${data.startTime.toISOString()}`);
        }
        // Create the appointment
        return this.createAppointment(data);
    }
    /**
     * Get all appointments with pagination
     */
    async getAppointments(limit = 20, offset = 0, filters) {
        const where = {};
        if (filters === null || filters === void 0 ? void 0 : filters.therapistId) {
            where.therapistId = filters.therapistId;
        }
        if (filters === null || filters === void 0 ? void 0 : filters.clientId) {
            where.clientId = filters.clientId;
        }
        if (filters === null || filters === void 0 ? void 0 : filters.status) {
            where.status = filters.status;
        }
        if ((filters === null || filters === void 0 ? void 0 : filters.startDate) || (filters === null || filters === void 0 ? void 0 : filters.endDate)) {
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
    async getAppointmentById(id) {
        return this.prisma.appointment.findUnique({
            where: { id },
            include: APPOINTMENT_INCLUDE,
        });
    }
    /**
     * Get appointments for a therapist
     */
    async getTherapistAppointments(therapistId, limit, filters) {
        const where = { therapistId };
        // Filter by status - exclude cancelled, completed, and no-show by default
        if (filters === null || filters === void 0 ? void 0 : filters.status) {
            where.status = filters.status;
        }
        else {
            // Default: only return active appointments (not cancelled, completed, or no-show)
            where.status = {
                notIn: ['cancelled', 'completed', 'no-show']
            };
        }
        if ((filters === null || filters === void 0 ? void 0 : filters.startDate) || (filters === null || filters === void 0 ? void 0 : filters.endDate)) {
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
    async getClientAppointments(clientId, limit, filters) {
        const where = { clientId };
        // Filter by status - exclude cancelled, completed, and no-show by default
        if (filters === null || filters === void 0 ? void 0 : filters.status) {
            where.status = filters.status;
        }
        else {
            // Default: only return active appointments (not cancelled, completed, or no-show)
            where.status = {
                notIn: ['cancelled', 'completed', 'no-show']
            };
        }
        if ((filters === null || filters === void 0 ? void 0 : filters.startDate) || (filters === null || filters === void 0 ? void 0 : filters.endDate)) {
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
    async updateAppointment(id, data) {
        return this.prisma.appointment.update({
            where: { id },
            data,
        });
    }
    /**
     * Cancel appointment
     */
    async cancelAppointment(id, data) {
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
    async deleteAppointment(id) {
        return this.prisma.appointment.delete({
            where: { id },
        });
    }
    /**
     * Check for scheduling conflicts
     * Returns true if there's a conflict, false otherwise
     */
    async hasSchedulingConflict(therapistId, startTime, endTime, excludeAppointmentId) {
        const where = {
            therapistId,
            status: { not: 'cancelled' },
            OR: [
                {
                    startTime: { lt: endTime },
                    endTime: { gt: startTime },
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
    async getAvailableSlots(therapistId, date, slotDurationMinutes = 60) {
        const dayStart = new Date(date);
        dayStart.setHours(0, 0, 0, 0);
        const dayEnd = new Date(date);
        dayEnd.setHours(23, 59, 59, 999);
        const appointments = await this.prisma.appointment.findMany({
            where: {
                therapistId,
                startTime: { gte: dayStart, lte: dayEnd },
                status: { not: 'cancelled' },
            },
            orderBy: { startTime: 'asc' },
            select: { startTime: true, endTime: true },
        });
        // Generate available slots (assuming 9 AM to 5 PM working hours)
        const slots = [];
        const workStart = new Date(date);
        workStart.setHours(9, 0, 0, 0);
        const workEnd = new Date(date);
        workEnd.setHours(17, 0, 0, 0);
        let currentSlotStart = new Date(workStart);
        while (currentSlotStart.getTime() + slotDurationMinutes * 60 * 1000 <= workEnd.getTime()) {
            const currentSlotEnd = new Date(currentSlotStart.getTime() + slotDurationMinutes * 60 * 1000);
            // Check if slot conflicts with any appointment
            const hasConflict = appointments.some((apt) => currentSlotStart < apt.endTime && currentSlotEnd > apt.startTime);
            if (!hasConflict) {
                slots.push({
                    startTime: new Date(currentSlotStart),
                    endTime: new Date(currentSlotEnd),
                });
            }
            currentSlotStart = new Date(currentSlotStart.getTime() + slotDurationMinutes * 60 * 1000);
        }
        return slots;
    }
    /**
     * Update appointment status
     */
    async updateAppointmentStatus(id, status) {
        return this.prisma.appointment.update({
            where: { id },
            data: { status },
        });
    }
    /**
     * Confirm appointment
     */
    async confirmAppointment(id) {
        return this.updateAppointmentStatus(id, 'confirmed');
    }
    /**
     * Confirm payment for an appointment
     * Atomically sets paymentTransactionId and transitions status to 'confirmed'
     */
    async confirmPayment(id, paymentTransactionId, feeDetails) {
        const updateData = {
            paymentTransactionId,
            status: 'confirmed',
        };
        // Add fee details if provided
        if (feeDetails) {
            if (feeDetails.sessionFees !== undefined)
                updateData.sessionFees = feeDetails.sessionFees;
            if (feeDetails.gst !== undefined)
                updateData.gst = feeDetails.gst;
            if (feeDetails.serviceCharge !== undefined)
                updateData.serviceCharge = feeDetails.serviceCharge;
            if (feeDetails.totalFees !== undefined)
                updateData.totalFees = feeDetails.totalFees;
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
    async completeAppointment(id) {
        return this.updateAppointmentStatus(id, 'completed');
    }
    /**
     * Mark appointment as no-show
     */
    async markNoShow(id) {
        return this.updateAppointmentStatus(id, 'no-show');
    }
    /**
     * Check if appointment exists
     */
    async appointmentExists(id) {
        const appointment = await this.prisma.appointment.findUnique({
            where: { id },
            select: { id: true },
        });
        return !!appointment;
    }
    /**
     * Get appointment count
     */
    async getAppointmentCount() {
        return this.prisma.appointment.count();
    }
    /**
     * Get upcoming appointments for therapist
     */
    async getUpcomingAppointments(therapistId, limit = 20) {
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
    async getPastAppointments(therapistId, limit = 20) {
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
exports.AppointmentService = AppointmentService;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiYXBwb2ludG1lbnQtc2VydmljZS5qcyIsInNvdXJjZVJvb3QiOiIiLCJzb3VyY2VzIjpbImFwcG9pbnRtZW50LXNlcnZpY2UudHMiXSwibmFtZXMiOltdLCJtYXBwaW5ncyI6IjtBQUFBOzs7O0dBSUc7OztBQUlIOzs7R0FHRztBQUNILE1BQU0sbUJBQW1CLEdBQUc7SUFDMUIsTUFBTSxFQUFFLElBQUksRUFBRyxnQ0FBZ0M7SUFDL0MsU0FBUyxFQUFFO1FBQ1QsT0FBTyxFQUFFO1lBQ1AsZ0JBQWdCLEVBQUUsSUFBSSxDQUFFLHdDQUF3QztTQUNqRTtLQUNGO0NBQ08sQ0FBQztBQWdDWCxNQUFhLGtCQUFrQjtJQUM3QixZQUFvQixNQUFvQjtRQUFwQixXQUFNLEdBQU4sTUFBTSxDQUFjO0lBQUksQ0FBQztJQUU3Qzs7T0FFRztJQUNILEtBQUssQ0FBQyxpQkFBaUIsQ0FBQyxJQUE0QjtRQUNsRCxPQUFPLElBQUksQ0FBQyxNQUFNLENBQUMsV0FBVyxDQUFDLE1BQU0sQ0FBQztZQUNwQyxJQUFJLEVBQUU7Z0JBQ0osV0FBVyxFQUFFLElBQUksQ0FBQyxXQUFXO2dCQUM3QixRQUFRLEVBQUUsSUFBSSxDQUFDLFFBQVE7Z0JBQ3ZCLFNBQVMsRUFBRSxJQUFJLENBQUMsU0FBUztnQkFDekIsT0FBTyxFQUFFLElBQUksQ0FBQyxPQUFPO2dCQUNyQixJQUFJLEVBQUUsSUFBSSxDQUFDLElBQUk7Z0JBQ2YsY0FBYyxFQUFFLElBQUksQ0FBQyxjQUFjO2dCQUNuQyxnQkFBZ0IsRUFBRSxJQUFJLENBQUMsZ0JBQWdCO2dCQUN2QyxLQUFLLEVBQUUsSUFBSSxDQUFDLEtBQUs7Z0JBQ2pCLFlBQVksRUFBRSxJQUFJLENBQUMsWUFBWTtnQkFDL0IsV0FBVyxFQUFFLElBQUksQ0FBQyxXQUFXO2dCQUM3QixNQUFNLEVBQUUsSUFBSSxDQUFDLE1BQU0sSUFBSSxXQUFXO2FBQ25DO1NBQ0YsQ0FBQyxDQUFDO0lBQ0wsQ0FBQztJQUVEOzs7T0FHRztJQUNILEtBQUssQ0FBQywrQkFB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VyxDQUFDLEVBQUU7YUFDM0M7WUFDRCxJQUFJLEVBQUUsSUFBSSxDQUFDLEdBQUcsQ0FBQyxLQUFLLEVBQUUsR0FBRyxDQUFDO1lBQzFCLE9BQU8sRUFBRSxFQUFFLFNBQVMsRUFBRSxLQUFLLEVBQUU7U0FDOUIsQ0FBQyxDQUFDO0lBQ0wsQ0FBQztJQUVEOztPQUVHO0lBQ0gsS0FBSyxDQUFDLG1CQUFtQixDQUN2QixXQUFtQixFQUNuQixRQUFnQixFQUFFO1FBRWxCLE1BQU0sR0FBRyxHQUFHLElBQUksSUFBSSxFQUFFLENBQUM7UUFFdkIsT0FBTyxJQUFJLENBQUMsTUFBTSxDQUFDLFdBQVcsQ0FBQyxRQUFRLENBQUM7WUFDdEMsS0FBSyxFQUFFO2dCQUNMLFdBQVc7Z0JBQ1gsU0FBUyxFQUFFLEVBQUUsRUFBRSxFQUFFLEdBQUcsRUFBRTthQUN2QjtZQUNELElBQUksRUFBRSxJQUFJLENBQUMsR0FBRyxDQUFDLEtBQUssRUFBRSxHQUFHLENBQUM7WUFDMUIsT0FBTyxFQUFFLEVBQUUsU0FBUyxFQUFFLE1BQU0sRUFBRTtTQUMvQixDQUFDLENBQUM7SUFDTCxDQUFDO0NBQ0Y7QUFsYkQsZ0RBa2JDIiwic291cmNlc0NvbnRlbnQiOlsiLyoqXG4gKiBBcHBvaW50bWVudCBTZXJ2aWNlIExheWVyXG4gKiBIYW5kbGVzIGFsbCBkYXRhYmFzZSBvcGVyYXRpb25zIGZvciBhcHBvaW50bWVudHNcbiAqIEFic3RyYWN0cyBQcmlzbWEgcXVlcmllcyBmcm9tIExhbWJkYSBoYW5kbGVyc1xuICovXG5cbmltcG9ydCB7IFByaXNtYUNsaWVudCwgQXBwb2ludG1lbnQgfSBmcm9tICdAcHJpc21hL2NsaWVudCc7XG5cbi8qKlxuICogU3RhbmRhcmQgaW5jbHVkZSBjb25maWd1cmF0aW9uIGZvciBhcHBvaW50bWVudCBxdWVyaWVzXG4gKiBMb2FkcyBjbGllbnQgYW5kIHRoZXJhcGlzdCByZWxhdGlvbnMgd2l0aCBuZXN0ZWQgdGhlcmFwaXN0UHJvZmlsZVxuICovXG5jb25zdCBBUFBPSU5UTUVOVF9JTkNMVURFID0ge1xuICBjbGllbnQ6IHRydWUsICAvLyBJbmNsdWRlIGZ1bGwgY2xpZW50IHVzZXIgZGF0YVxuICB0aGVyYXBpc3Q6IHtcbiAgICBpbmNsdWRlOiB7XG4gICAgICB0aGVyYXBpc3RQcm9maWxlOiB0cnVlICAvLyBJbmNsdWRlIG5lc3RlZCB0aGVyYXBpc3QgcHJvZmlsZSBkYXRhXG4gICAgfVxuICB9XG59IGFzIGNvbnN0O1xuXG5leHBvcnQgaW50ZXJmYWNlIENyZWF0ZUFwcG9pbnRtZW50SW5wdXQge1xuICB0aGVyYXBpc3RJZDogbnVtYmVyO1xuICBjbGllbnRJZD86IG51bWJlcjtcbiAgc3RhcnRUaW1lOiBEYXRlO1xuICBlbmRUaW1lOiBEYXRlO1xuICB0eXBlOiBzdHJpbmc7XG4gIG9yZ2FuaXphdGlvbklkPzogbnVtYmVyO1xuICBzdGF0dXM/OiBzdHJpbmc7XG4gIGNvbnN1bHRpbmdSZWFzb24/OiBzdHJpbmc7XG4gIG5vdGVzPzogc3RyaW5nO1xuICB2aWRlb1Jvb21Vcmw/OiBzdHJpbmc7XG4gIHZpZGVvUm9vbUlkPzogc3RyaW5nO1xufVxuXG5leHBvcnQgaW50ZXJmYWNlIFVwZGF0ZUFwcG9pbnRtZW50SW5wdXQge1xuICBzdGFydFRpbWU/OiBEYXRlO1xuICBlbmRUaW1lPzogRGF0ZTtcbiAgdHlwZT86IHN0cmluZztcbiAgc3RhdHVzPzogc3RyaW5nO1xuICBub3Rlcz86IHN0cmluZztcbiAgdmlkZW9Sb29tVXJsPzogc3RyaW5nO1xuICB2aWRlb1Jvb21JZD86IHN0cmluZztcbn1cblxuZXhwb3J0IGludGVyZmFjZSBDYW5jZWxBcHBvaW50bWVudElucHV0IHtcbiAgY2FuY2VsbGVkQnk6IG51bWJlcjtcbiAgY2FuY2VsbGF0aW9uUmVhc29uPzogc3RyaW5nO1xuICByZWZ1bmRUcmFuc2FjdGlvbklkPzogc3RyaW5nO1xufVxuXG5leHBvcnQgY2xhc3MgQXBwb2ludG1lbnRTZXJ2aWNlIHtcbiAgY29uc3RydWN0b3IocHJpdmF0ZSBwcmlzbWE6IFByaXNtYUNsaWVudCkgeyB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZSBhIG5ldyBhcHBvaW50bWVudFxuICAgKi9cbiAgYXN5bmMgY3JlYXRlQXBwb2ludG1lbnQoZGF0YTogQ3JlYXRlQXBwb2ludG1lbnRJbnB1dCk6IFByb21pc2U8QXBwb2ludG1lbnQ+IHtcbiAgICByZXR1cm4gdGhpcy5wcmlzbWEuYXBwb2ludG1lbnQuY3JlYXRlKHtcbiAgICAgIGRhdGE6IHtcbiAgICAgICAgdGhlcmFwaXN0SWQ6IGRhdGEudGhlcmFwaXN0SWQsXG4gICAgICAgIGNsaWVudElkOiBkYXRhLmNsaWVudElkLFxuICAgICAgICBzdGFydFRpbWU6IGRhdGEuc3RhcnRUaW1lLFxuICAgICAgICBlbmRUaW1lOiBkYXRhLmVuZFRpbWUsXG4gICAgICAgIHR5cGU6IGRhdGEudHlwZSxcbiAgICAgICAgb3JnYW5pemF0aW9uSWQ6IGRhdGEub3JnYW5pemF0aW9uSWQsXG4gICAgICAgIGNvbnN1bHRpbmdSZWFzb246IGRhdGEuY29uc3VsdGluZ1JlYXNvbixcbiAgICAgICAgbm90ZXM6IGRhdGEubm90ZXMsXG4gICAgICAgIHZpZGVvUm9vbVVybDogZGF0YS52aWRlb1Jvb21VcmwsXG4gICAgICAgIHZpZGVvUm9vbUlkOiBkYXRhLnZpZGVvUm9vbUlkLFxuICAgICAgICBzdGF0dXM6IGRhdGEuc3RhdHVzIHx8ICdzY2hlZHVsZWQnLFxuICAgICAgfSxcbiAgICB9KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGUgYSBuZXcgYXBwb2ludG1lbnQgd2l0aCB2YWxpZGF0aW9uXG4gICAqIENoZWNrcyBmb3Igc2NoZWR1bGluZyBjb25mbGljdHMgYmVmb3JlIGNyZWF0aW5nXG4gICAqL1xuICBhc3luYyBjcmVhdGVBcHBvaW50bWVudFdpdGhWYWxpZGF0aW9uKGRhdGE6IENyZWF0ZUFwcG9pbnRtZW50SW5wdXQpOiBQcm9taXNlPEFwcG9pbnRtZW50PiB7XG4gICAgLy8gQ2hlY2sgZm9yIHNjaGVkdWxpbmcgY29uZmxpY3RzXG4gICAgY29uc3QgaGFzQ29uZmxpY3QgPSBhd2FpdCB0aGlzLmhhc1NjaGVkdWxpbmdDb25mbGljdChcbiAgICAgIGRhdGEudGhlcmFwaXN0SWQsXG4gICAgICBkYXRhLnN0YXJ0VGltZSxcbiAgICAgIGRhdGEuZW5kVGltZVxuICAgICk7XG5cbiAgICBpZiAoaGFzQ29uZmxpY3QpIHtcbiAgICAgIHRocm93IG5ldyBFcnJvcihcbiAgICAgICAgYFNjaGVkdWxpbmcgY29uZmxpY3QgZGV0ZWN0ZWQgZm9yIHRoZXJhcGlzdCAke2RhdGEudGhlcmFwaXN0SWR9IGF0ICR7ZGF0YS5zdGFydFRpbWUudG9JU09TdHJpbmcoKX1gXG4gICAgICApO1xuICAgIH1cblxuICAgIC8vIENyZWF0ZSB0aGUgYXBwb2ludG1lbnRcbiAgICByZXR1cm4gdGhpcy5jcmVhdGVBcHBvaW50bWVudChkYXRhKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXQgYWxsIGFwcG9pbnRtZW50cyB3aXRoIHBhZ2luYXRpb25cbiAgICovXG4gIGFzeW5jIGdldEFwcG9pbnRtZW50cyhcbiAgICBsaW1pdDogbnVtYmVyID0gMjAsXG4gICAgb2Zmc2V0OiBudW1iZXIgPSAwLFxuICAgIGZpbHRlcnM/OiB7IHRoZXJhcGlzdElkPzogbnVtYmVyOyBjbGllbnRJZD86IG51bWJlcjsgc3RhdHVzPzogc3RyaW5nOyBzdGFydERhdGU/OiBEYXRlOyBlbmREYXRlPzogRGF0ZSB9XG4gICk6IFByb21pc2U8eyBhcHBvaW50bWVudHM6IEFwcG9pbnRtZW50W107IHRvdGFsOiBudW1iZXIgfT4ge1xuICAgIGNvbnN0IHdoZXJlOiBhbnkgPSB7fTtcblxuICAgIGlmIChmaWx0ZXJzPy50aGVyYXBpc3RJZCkge1xuICAgICAgd2hlcmUudGhlcmFwaXN0SWQgPSBmaWx0ZXJzLnRoZXJhcGlzdElkO1xuICAgIH1cblxuICAgIGlmIChmaWx0ZXJzPy5jbGllbnRJZCkge1xuICAgICAgd2hlcmUuY2xpZW50SWQgPSBmaWx0ZXJzLmNsaWVudElkO1xuICAgIH1cblxuICAgIGlmIChmaWx0ZXJzPy5zdGF0dXMpIHtcbiAgICAgIHdoZXJlLnN0YXR1cyA9IGZpbHRlcnMuc3RhdHVzO1xuICAgIH1cblxuICAgIGlmIChmaWx0ZXJzPy5zdGFydERhdGUgfHwgZmlsdGVycz8uZW5kRGF0ZSkge1xuICAgICAgd2hlcmUuc3RhcnRUaW1lID0ge307XG4gICAgICBpZiAoZmlsdGVycy5zdGFydERhdGUpIHtcbiAgICAgICAgd2hlcmUuc3RhcnRUaW1lLmd0ZSA9IGZpbHRlcnMuc3RhcnREYXRlO1xuICAgICAgfVxuICAgICAgaWYgKGZpbHRlcnMuZW5kRGF0ZSkge1xuICAgICAgICB3aGVyZS5zdGFydFRpbWUubHRlID0gZmlsdGVycy5lbmREYXRlO1xuICAgICAgfVxuICAgIH1cblxuICAgIGNvbnN0IFthcHBvaW50bWVudHMsIHRvdGFsXSA9IGF3YWl0IFByb21pc2UuYWxsKFtcbiAgICAgIHRoaXMucHJpc21hLmFwcG9pbnRtZW50LmZpbmRNYW55KHtcbiAgICAgICAgd2hlcmUsXG4gICAgICAgIGluY2x1ZGU6IEFQUE9JTlRNRU5UX0lOQ0xVREUsXG4gICAgICAgIHRha2U6IE1hdGgubWluKGxpbWl0LCAxMDApLFxuICAgICAgICBza2lwOiBvZmZzZXQsXG4gICAgICAgIG9yZGVyQnk6IHsgc3RhcnRUaW1lOiAnZGVzYycgfSxcbiAgICAgIH0pLFxuICAgICAgdGhpcy5wcmlzbWEuYXBwb2ludG1lbnQuY291bnQoeyB3aGVyZSB9KSxcbiAgICBdKTtcblxuICAgIHJldHVybiB7IGFwcG9pbnRtZW50cywgdG90YWwgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXQgYXBwb2ludG1lbnQgYnkgSURcbiAgICovXG4gIGFzeW5jIGdldEFwcG9pbnRtZW50QnlJZChpZDogbnVtYmVyKTogUHJvbWlzZTxBcHBvaW50bWVudCB8IG51bGw+IHtcbiAgICByZXR1cm4gdGhpcy5wcmlzbWEuYXBwb2ludG1lbnQuZmluZFVuaXF1ZSh7XG4gICAgICB3aGVyZTogeyBpZCB9LFxuICAgICAgaW5jbHVkZTogQVBQT0lOVE1FTlRfSU5DTFVERSxcbiAgICB9KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXQgYXBwb2ludG1lbnRzIGZvciBhIHRoZXJhcGlzdFxuICAgKi9cbiAgYXN5bmMgZ2V0VGhlcmFwaXN0QXBwb2ludG1lbnRzKFxuICAgIHRoZXJhcGlzdElkOiBudW1iZXIsXG4gICAgbGltaXQ/OiBudW1iZXIsXG4gICAgZmlsdGVycz86IHsgc3RhdHVzPzogc3RyaW5nOyBzdGFydERhdGU/OiBEYXRlOyBlbmREYXRlPzogRGF0ZSB9XG4gICk6IFByb21pc2U8QXBwb2ludG1lbnRbXT4ge1xuICAgIGNvbnN0IHdoZXJlOiBhbnkgPSB7IHRoZXJhcGlzdElkIH07XG5cbiAgICAvLyBGaWx0ZXIgYnkgc3RhdHVzIC0gZXhjbHVkZSBjYW5jZWxsZWQsIGNvbXBsZXRlZCwgYW5kIG5vLXNob3cgYnkgZGVmYXVsdFxuICAgIGlmIChmaWx0ZXJzPy5zdGF0dXMpIHtcbiAgICAgIHdoZXJlLnN0YXR1cyA9IGZpbHRlcnMuc3RhdHVzO1xuICAgIH0gZWxzZSB7XG4gICAgICAvLyBEZWZhdWx0OiBvbmx5IHJldHVybiBhY3RpdmUgYXBwb2ludG1lbnRzIChub3QgY2FuY2VsbGVkLCBjb21wbGV0ZWQsIG9yIG5vLXNob3cpXG4gICAgICB3aGVyZS5zdGF0dXMgPSB7XG4gICAgICAgIG5vdEluOiBbJ2NhbmNlbGxlZCcsICdjb21wbGV0ZWQnLCAnbm8tc2hvdyddXG4gICAgICB9O1xuICAgIH1cblxuICAgIGlmIChmaWx0ZXJzPy5zdGFydERhdGUgfHwgZmlsdGVycz8uZW5kRGF0ZSkge1xuICAgICAgd2hlcmUuc3RhcnRUaW1lID0ge307XG4gICAgICBpZiAoZmlsdGVycy5zdGFydERhdGUpIHtcbiAgICAgICAgd2hlcmUuc3RhcnRUaW1lLmd0ZSA9IGZpbHRlcnMuc3RhcnREYXRlO1xuICAgICAgfVxuICAgICAgaWYgKGZpbHRlcnMuZW5kRGF0ZSkge1xuICAgICAgICB3aGVyZS5zdGFydFRpbWUubHRlID0gZmlsdGVycy5lbmREYXRlO1xuICAgICAgfVxuICAgIH1cblxuICAgIHJldHVybiB0aGlzLnByaXNtYS5hcHBvaW50bWVudC5maW5kTWFueSh7XG4gICAgICB3aGVyZSxcbiAgICAgIGluY2x1ZGU6IEFQUE9JTlRNRU5UX0lOQ0xVREUsXG4gICAgICBvcmRlckJ5OiB7IGNyZWF0ZWRBdDogJ2Rlc2MnIH0sXG4gICAgfSk7XG4gIH1cblxuICAvKipcbiAgICogR2V0IGFwcG9pbnRtZW50cyBmb3IgYSBjbGllbnRcbiAgICovXG4gIGFzeW5jIGdldENsaWVudEFwcG9pbnRtZW50cyhcbiAgICBjbGllbnRJZDogbnVtYmVyLFxuICAgIGxpbWl0PzogbnVtYmVyLFxuICAgIGZpbHRlcnM/OiB7IHN0YXR1cz86IHN0cmluZzsgc3RhcnREYXRlPzogRGF0ZTsgZW5kRGF0ZT86IERhdGUgfVxuICApOiBQcm9taXNlPEFwcG9pbnRtZW50W10+IHtcbiAgICBjb25zdCB3aGVyZTogYW55ID0geyBjbGllbnRJZCB9O1xuXG4gICAgLy8gRmlsdGVyIGJ5IHN0YXR1cyAtIGV4Y2x1ZGUgY2FuY2VsbGVkLCBjb21wbGV0ZWQsIGFuZCBuby1zaG93IGJ5IGRlZmF1bHRcbiAgICBpZiAoZmlsdGVycz8uc3RhdHVzKSB7XG4gICAgICB3aGVyZS5zdGF0dXMgPSBmaWx0ZXJzLnN0YXR1cztcbiAgICB9IGVsc2Uge1xuICAgICAgLy8gRGVmYXVsdDogb25seSByZXR1cm4gYWN0aXZlIGFwcG9pbnRtZW50cyAobm90IGNhbmNlbGxlZCwgY29tcGxldGVkLCBvciBuby1zaG93KVxuICAgICAgd2hlcmUuc3RhdHVzID0ge1xuICAgICAgICBub3RJbjogWydjYW5jZWxsZWQnLCAnY29tcGxldGVkJywgJ25vLXNob3cnXVxuICAgICAgfTtcbiAgICB9XG5cbiAgICBpZiAoZmlsdGVycz8uc3RhcnREYXRlIHx8IGZpbHRlcnM/LmVuZERhdGUpIHtcbiAgICAgIHdoZXJlLnN0YXJ0VGltZSA9IHt9O1xuICAgICAgaWYgKGZpbHRlcnMuc3RhcnREYXRlKSB7XG4gICAgICAgIHdoZXJlLnN0YXJ0VGltZS5ndGUgPSBmaWx0ZXJzLnN0YXJ0RGF0ZTtcbiAgICAgIH1cbiAgICAgIGlmIChmaWx0ZXJzLmVuZERhdGUpIHtcbiAgICAgICAgd2hlcmUuc3RhcnRUaW1lLmx0ZSA9IGZpbHRlcnMuZW5kRGF0ZTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICByZXR1cm4gdGhpcy5wcmlzbWEuYXBwb2ludG1lbnQuZmluZE1hbnkoe1xuICAgICAgd2hlcmUsXG4gICAgICBpbmNsdWRlOiBBUFBPSU5UTUVOVF9JTkNMVURFLFxuICAgICAgb3JkZXJCeTogeyBjcmVhdGVkQXQ6ICdkZXNjJyB9LFxuICAgIH0pO1xuICB9XG5cbiAgLyoqXG4gICAqIFVwZGF0ZSBhcHBvaW50bWVudFxuICAgKi9cbiAgYXN5bmMgdXBkYXRlQXBwb2ludG1lbnQoXG4gICAgaWQ6IG51bWJlcixcbiAgICBkYXRhOiBVcGRhdGVBcHBvaW50bWVudElucHV0XG4gICk6IFByb21pc2U8QXBwb2ludG1lbnQ+IHtcbiAgICByZXR1cm4gdGhpcy5wcmlzbWEuYXBwb2ludG1lbnQudXBkYXRlKHtcbiAgICAgIHdoZXJlOiB7IGlkIH0sXG4gICAgICBkYXRhLFxuICAgIH0pO1xuICB9XG5cbiAgLyoqXG4gICAqIENhbmNlbCBhcHBvaW50bWVudFxuICAgKi9cbiAgYXN5bmMgY2FuY2VsQXBwb2ludG1lbnQoXG4gICAgaWQ6IG51bWJlcixcbiAgICBkYXRhOiBDYW5jZWxBcHBvaW50bWVudElucHV0XG4gICk6IFByb21pc2U8QXBwb2ludG1lbnQ+IHtcbiAgICByZXR1cm4gdGhpcy5wcmlzbWEuYXBwb2ludG1lbnQudXBkYXRlKHtcbiAgICAgIHdoZXJlOiB7IGlkIH0sXG4gICAgICBkYXRhOiB7XG4gICAgICAgIHN0YXR1czogJ2NhbmNlbGxlZCcsXG4gICAgICAgIGNhbmNlbGxlZEF0OiBuZXcgRGF0ZSgpLFxuICAgICAgICBjYW5jZWxsZWRCeTogZGF0YS5jYW5jZWxsZWRCeSxcbiAgICAgICAgY2FuY2VsbGF0aW9uUmVhc29uOiBkYXRhLmNhbmNlbGxhdGlvblJlYXNvbixcbiAgICAgICAgcmVmdW5kVHJhbnNhY3Rpb25JZDogZGF0YS5yZWZ1bmRUcmFuc2FjdGlvbklkLFxuICAgICAgfSxcbiAgICB9KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBEZWxldGUgYXBwb2ludG1lbnRcbiAgICovXG4gIGFzeW5jIGRlbGV0ZUFwcG9pbnRtZW50KGlkOiBudW1iZXIpOiBQcm9taXNlPEFwcG9pbnRtZW50PiB7XG4gICAgcmV0dXJuIHRoaXMucHJpc21hLmFwcG9pbnRtZW50LmRlbGV0ZSh7XG4gICAgICB3aGVyZTogeyBpZCB9LFxuICAgIH0pO1xuICB9XG5cbiAgLyoqXG4gICAqIENoZWNrIGZvciBzY2hlZHVsaW5nIGNvbmZsaWN0c1xuICAgKiBSZXR1cm5zIHRydWUgaWYgdGhlcmUncyBhIGNvbmZsaWN0LCBmYWxzZSBvdGhlcndpc2VcbiAgICovXG4gIGFzeW5jIGhhc1NjaGVkdWxpbmdDb25mbGljdChcbiAgICB0aGVyYXBpc3RJZDogbnVtYmVyLFxuICAgIHN0YXJ0VGltZTogRGF0ZSxcbiAgICBlbmRUaW1lOiBEYXRlLFxuICAgIGV4Y2x1ZGVBcHBvaW50bWVudElkPzogbnVtYmVyXG4gICk6IFByb21pc2U8Ym9vbGVhbj4ge1xuICAgIGNvbnN0IHdoZXJlOiBhbnkgPSB7XG4gICAgICB0aGVyYXBpc3RJZCxcbiAgICAgIHN0YXR1czogeyBub3Q6ICdjYW5jZWxsZWQnIH0sXG4gICAgICBPUjogW1xuICAgICAgICB7XG4gICAgICAgICAgc3RhcnRUaW1lOiB7IGx0OiBlbmRUaW1lIH0sXG4gICAgICAgICAgZW5kVGltZTogeyBndDogc3RhcnRUaW1lIH0sXG4gICAgICAgIH0sXG4gICAgICBdLFxuICAgIH07XG5cbiAgICBpZiAoZXhjbHVkZUFwcG9pbnRtZW50SWQpIHtcbiAgICAgIHdoZXJlLk5PVCA9IHsgaWQ6IGV4Y2x1ZGVBcHBvaW50bWVudElkIH07XG4gICAgfVxuXG4gICAgY29uc3QgY29uZmxpY3QgPSBhd2FpdCB0aGlzLnByaXNtYS5hcHBvaW50bWVudC5maW5kRmlyc3Qoe1xuICAgICAgd2hlcmUsXG4gICAgICBzZWxlY3Q6IHsgaWQ6IHRydWUgfSxcbiAgICB9KTtcblxuICAgIHJldHVybiAhIWNvbmZsaWN0O1xuICB9XG5cbiAgLyoqXG4gICAqIEdldCBhdmFpbGFibGUgdGltZSBzbG90cyBmb3IgYSB0aGVyYXBpc3RcbiAgICovXG4gIGFzeW5jIGdldEF2YWlsYWJsZVNsb3RzKFxuICAgIHRoZXJhcGlzdElkOiBudW1iZXIsXG4gICAgZGF0ZTogRGF0ZSxcbiAgICBzbG90RHVyYXRpb25NaW51dGVzOiBudW1iZXIgPSA2MFxuICApOiBQcm9taXNlPHsgc3RhcnRUaW1lOiBEYXRlOyBlbmRUaW1lOiBEYXRlIH1bXT4ge1xuICAgIGNvbnN0IGRheVN0YXJ0ID0gbmV3IERhdGUoZGF0ZSk7XG4gICAgZGF5U3RhcnQuc2V0SG91cnMoMCwgMCwgMCwgMCk7XG5cbiAgICBjb25zdCBkYXlFbmQgPSBuZXcgRGF0ZShkYXRlKTtcbiAgICBkYXlFbmQuc2V0SG91cnMoMjMsIDU5LCA1OSwgOTk5KTtcblxuICAgIGNvbnN0IGFwcG9pbnRtZW50cyA9IGF3YWl0IHRoaXMucHJpc21hLmFwcG9pbnRtZW50LmZpbmRNYW55KHtcbiAgICAgIHdoZXJlOiB7XG4gICAgICAgIHRoZXJhcGlzdElkLFxuICAgICAgICBzdGFydFRpbWU6IHsgZ3RlOiBkYXlTdGFydCwgbHRlOiBkYXlFbmQgfSxcbiAgICAgICAgc3RhdHVzOiB7IG5vdDogJ2NhbmNlbGxlZCcgfSxcbiAgICAgIH0sXG4gICAgICBvcmRlckJ5OiB7IHN0YXJ0VGltZTogJ2FzYycgfSxcbiAgICAgIHNlbGVjdDogeyBzdGFydFRpbWU6IHRydWUsIGVuZFRpbWU6IHRydWUgfSxcbiAgICB9KTtcblxuICAgIC8vIEdlbmVyYXRlIGF2YWlsYWJsZSBzbG90cyAoYXNzdW1pbmcgOSBBTSB0byA1IFBNIHdvcmtpbmcgaG91cnMpXG4gICAgY29uc3Qgc2xvdHM6IHsgc3RhcnRUaW1lOiBEYXRlOyBlbmRUaW1lOiBEYXRlIH1bXSA9IFtdO1xuICAgIGNvbnN0IHdvcmtTdGFydCA9IG5ldyBEYXRlKGRhdGUpO1xuICAgIHdvcmtTdGFydC5zZXRIb3Vycyg5LCAwLCAwLCAwKTtcblxuICAgIGNvbnN0IHdvcmtFbmQgPSBuZXcgRGF0ZShkYXRlKTtcbiAgICB3b3JrRW5kLnNldEhvdXJzKDE3LCAwLCAwLCAwKTtcblxuICAgIGxldCBjdXJyZW50U2xvdFN0YXJ0ID0gbmV3IERhdGUod29ya1N0YXJ0KTtcblxuICAgIHdoaWxlIChjdXJyZW50U2xvdFN0YXJ0LmdldFRpbWUoKSArIHNsb3REdXJhdGlvbk1pbnV0ZXMgKiA2MCAqIDEwMDAgPD0gd29ya0VuZC5nZXRUaW1lKCkpIHtcbiAgICAgIGNvbnN0IGN1cnJlbnRTbG90RW5kID0gbmV3IERhdGUoXG4gICAgICAgIGN1cnJlbnRTbG90U3RhcnQuZ2V0VGltZSgpICsgc2xvdER1cmF0aW9uTWludXRlcyAqIDYwICogMTAwMFxuICAgICAgKTtcblxuICAgICAgLy8gQ2hlY2sgaWYgc2xvdCBjb25mbGljdHMgd2l0aCBhbnkgYXBwb2ludG1lbnRcbiAgICAgIGNvbnN0IGhhc0NvbmZsaWN0ID0gYXBwb2ludG1lbnRzLnNvbWUoXG4gICAgICAgIChhcHQpID0+XG4gICAgICAgICAgY3VycmVudFNsb3RTdGFydCA8IGFwdC5lbmRUaW1lICYmIGN1cnJlbnRTbG90RW5kID4gYXB0LnN0YXJ0VGltZVxuICAgICAgKTtcblxuICAgICAgaWYgKCFoYXNDb25mbGljdCkge1xuICAgICAgICBzbG90cy5wdXNoKHtcbiAgICAgICAgICBzdGFydFRpbWU6IG5ldyBEYXRlKGN1cnJlbnRTbG90U3RhcnQpLFxuICAgICAgICAgIGVuZFRpbWU6IG5ldyBEYXRlKGN1cnJlbnRTbG90RW5kKSxcbiAgICAgICAgfSk7XG4gICAgICB9XG5cbiAgICAgIGN1cnJlbnRTbG90U3RhcnQgPSBuZXcgRGF0ZShcbiAgICAgICAgY3VycmVudFNsb3RTdGFydC5nZXRUaW1lKCkgKyBzbG90RHVyYXRpb25NaW51dGVzICogNjAgKiAxMDAwXG4gICAgICApO1xuICAgIH1cblxuICAgIHJldHVybiBzbG90cztcbiAgfVxuXG4gIC8qKlxuICAgKiBVcGRhdGUgYXBwb2ludG1lbnQgc3RhdHVzXG4gICAqL1xuICBhc3luYyB1cGRhdGVBcHBvaW50bWVudFN0YXR1cyhcbiAgICBpZDogbnVtYmVyLFxuICAgIHN0YXR1czogc3RyaW5nXG4gICk6IFByb21pc2U8QXBwb2ludG1lbnQ+IHtcbiAgICByZXR1cm4gdGhpcy5wcmlzbWEuYXBwb2ludG1lbnQudXBkYXRlKHtcbiAgICAgIHdoZXJlOiB7IGlkIH0sXG4gICAgICBkYXRhOiB7IHN0YXR1cyB9LFxuICAgIH0pO1xuICB9XG5cbiAgLyoqXG4gICAqIENvbmZpcm0gYXBwb2ludG1lbnRcbiAgICovXG4gIGFzeW5jIGNvbmZpcm1BcHBvaW50bWVudChpZDogbnVtYmVyKTogUHJvbWlzZTxBcHBvaW50bWVudD4ge1xuICAgIHJldHVybiB0aGlzLnVwZGF0ZUFwcG9pbnRtZW50U3RhdHVzKGlkLCAnY29uZmlybWVkJyk7XG4gIH1cblxuICAvKipcbiAgICogQ29uZmlybSBwYXltZW50IGZvciBhbiBhcHBvaW50bWVudFxuICAgKiBBdG9taWNhbGx5IHNldHMgcGF5bWVudFRyYW5zYWN0aW9uSWQgYW5kIHRyYW5zaXRpb25zIHN0YXR1cyB0byAnY29uZmlybWVkJ1xuICAgKi9cbiAgYXN5bmMgY29uZmlybVBheW1lbnQoXG4gICAgaWQ6IG51bWJlciwgXG4gICAgcGF5bWVudFRyYW5zYWN0aW9uSWQ6IHN0cmluZyxcbiAgICBmZWVEZXRhaWxzPzoge1xuICAgICAgc2Vzc2lvbkZlZXM/OiBudW1iZXI7XG4gICAgICBnc3Q/OiBudW1iZXI7XG4gICAgICBzZXJ2aWNlQ2hhcmdlPzogbnVtYmVyO1xuICAgICAgdG90YWxGZWVzPzogbnVtYmVyO1xuICAgIH1cbiAgKTogUHJvbWlzZTxBcHBvaW50bWVudD4ge1xuICAgIGNvbnN0IHVwZGF0ZURhdGE6IGFueSA9IHtcbiAgICAgIHBheW1lbnRUcmFuc2FjdGlvbklkLFxuICAgICAgc3RhdHVzOiAnY29uZmlybWVkJyxcbiAgICB9O1xuXG4gICAgLy8gQWRkIGZlZSBkZXRhaWxzIGlmIHByb3ZpZGVkXG4gICAgaWYgKGZlZURldGFpbHMpIHtcbiAgICAgIGlmIChmZWVEZXRhaWxzLnNlc3Npb25GZWVzICE9PSB1bmRlZmluZWQpIHVwZGF0ZURhdGEuc2Vzc2lvbkZlZXMgPSBmZWVEZXRhaWxzLnNlc3Npb25GZWVzO1xuICAgICAgaWYgKGZlZURldGFpbHMuZ3N0ICE9PSB1bmRlZmluZWQpIHVwZGF0ZURhdGEuZ3N0ID0gZmVlRGV0YWlscy5nc3Q7XG4gICAgICBpZiAoZmVlRGV0YWlscy5zZXJ2aWNlQ2hhcmdlICE9PSB1bmRlZmluZWQpIHVwZGF0ZURhdGEuc2VydmljZUNoYXJnZSA9IGZlZURldGFpbHMuc2VydmljZUNoYXJnZTtcbiAgICAgIGlmIChmZWVEZXRhaWxzLnRvdGFsRmVlcyAhPT0gdW5kZWZpbmVkKSB1cGRhdGVEYXRhLnRvdGFsRmVlcyA9IGZlZURldGFpbHMudG90YWxGZWVzO1xuICAgIH1cblxuICAgIHJldHVybiB0aGlzLnByaXNtYS5hcHBvaW50bWVudC51cGRhdGUoe1xuICAgICAgd2hlcmU6IHsgaWQgfSxcbiAgICAgIGRhdGE6IHVwZGF0ZURhdGEsXG4gICAgICBpbmNsdWRlOiBBUFBPSU5UTUVOVF9JTkNMVURFLFxuICAgIH0pO1xuICB9XG5cbiAgLyoqXG4gICAqIE1hcmsgYXBwb2ludG1lbnQgYXMgY29tcGxldGVkXG4gICAqL1xuICBhc3luYyBjb21wbGV0ZUFwcG9pbnRtZW50KGlkOiBudW1iZXIpOiBQcm9taXNlPEFwcG9pbnRtZW50PiB7XG4gICAgcmV0dXJuIHRoaXMudXBkYXRlQXBwb2ludG1lbnRTdGF0dXMoaWQsICdjb21wbGV0ZWQnKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBNYXJrIGFwcG9pbnRtZW50IGFzIG5vLXNob3dcbiAgICovXG4gIGFzeW5jIG1hcmtOb1Nob3coaWQ6IG51bWJlcik6IFByb21pc2U8QXBwb2ludG1lbnQ+IHtcbiAgICByZXR1cm4gdGhpcy51cGRhdGVBcHBvaW50bWVudFN0YXR1cyhpZCwgJ25vLXNob3cnKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDaGVjayBpZiBhcHBvaW50bWVudCBleGlzdHNcbiAgICovXG4gIGFzeW5jIGFwcG9pbnRtZW50RXhpc3RzKGlkOiBudW1iZXIpOiBQcm9taXNlPGJvb2xlYW4+IHtcbiAgICBjb25zdCBhcHBvaW50bWVudCA9IGF3YWl0IHRoaXMucHJpc21hLmFwcG9pbnRtZW50LmZpbmRVbmlxdWUoe1xuICAgICAgd2hlcmU6IHsgaWQgfSxcbiAgICAgIHNlbGVjdDogeyBpZDogdHJ1ZSB9LFxuICAgIH0pO1xuICAgIHJldHVybiAhIWFwcG9pbnRtZW50O1xuICB9XG5cbiAgLyoqXG4gICAqIEdldCBhcHBvaW50bWVudCBjb3VudFxuICAgKi9cbiAgYXN5bmMgZ2V0QXBwb2ludG1lbnRDb3VudCgpOiBQcm9taXNlPG51bWJlcj4ge1xuICAgIHJldHVybiB0aGlzLnByaXNtYS5hcHBvaW50bWVudC5jb3VudCgpO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldCB1cGNvbWluZyBhcHBvaW50bWVudHMgZm9yIHRoZXJhcGlzdFxuICAgKi9cbiAgYXN5bmMgZ2V0VXBjb21pbmdBcHBvaW50bWVudHMoXG4gICAgdGhlcmFwaXN0SWQ6IG51bWJlcixcbiAgICBsaW1pdDogbnVtYmVyID0gMjBcbiAgKTogUHJvbWlzZTxBcHBvaW50bWVudFtdPiB7XG4gICAgY29uc3Qgbm93ID0gbmV3IERhdGUoKTtcblxuICAgIHJldHVybiB0aGlzLnByaXNtYS5hcHBvaW50bWVudC5maW5kTWFueSh7XG4gICAgICB3aGVyZToge1xuICAgICAgICB0aGVyYXBpc3RJZCxcbiAgICAgICAgc3RhcnRUaW1lOiB7IGd0ZTogbm93IH0sXG4gICAgICAgIHN0YXR1czogeyBpbjogWydzY2hlZHVsZWQnLCAnY29uZmlybWVkJ10gfSxcbiAgICAgIH0sXG4gICAgICB0YWtlOiBNYXRoLm1pbihsaW1pdCwgMTAwKSxcbiAgICAgIG9yZGVyQnk6IHsgc3RhcnRUaW1lOiAnYXNjJyB9LFxuICAgIH0pO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldCBwYXN0IGFwcG9pbnRtZW50cyBmb3IgdGhlcmFwaXN0XG4gICAqL1xuICBhc3luYyBnZXRQYXN0QXBwb2ludG1lbnRzKFxuICAgIHRoZXJhcGlzdElkOiBudW1iZXIsXG4gICAgbGltaXQ6IG51bWJlciA9IDIwXG4gICk6IFByb21pc2U8QXBwb2ludG1lbnRbXT4ge1xuICAgIGNvbnN0IG5vdyA9IG5ldyBEYXRlKCk7XG5cbiAgICByZXR1cm4gdGhpcy5wcmlzbWEuYXBwb2ludG1lbnQuZmluZE1hbnkoe1xuICAgICAgd2hlcmU6IHtcbiAgICAgICAgdGhlcmFwaXN0SWQsXG4gICAgICAgIHN0YXJ0VGltZTogeyBsdDogbm93IH0sXG4gICAgICB9LFxuICAgICAgdGFrZTogTWF0aC5taW4obGltaXQsIDEwMCksXG4gICAgICBvcmRlckJ5OiB7IHN0YXJ0VGltZTogJ2Rlc2MnIH0sXG4gICAgfSk7XG4gIH1cbn1cbiJdfQ==