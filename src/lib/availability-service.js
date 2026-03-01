"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AvailabilityService = void 0;
const prisma_service_1 = require("./prisma-service");
const logger_1 = require("../shared/logger");
const logger = new logger_1.Logger('AvailabilityService');
class AvailabilityService {
    constructor() {
        this.prisma = (0, prisma_service_1.getPrisma)();
    }
    /**
     * Get therapist availability schedule
     */
    async getTherapistAvailability(userId) {
        try {
            const profile = await this.prisma.therapistProfile.findUnique({
                where: { userId },
            });
            if (!profile) {
                logger.warn('Therapist profile not found', { userId: String(userId) });
                return null;
            }
            return {
                userId,
                timezone: profile.timezone,
                weeklySchedule: profile.weeklySchedule || {},
            };
        }
        catch (error) {
            logger.error('Error getting therapist availability', { userId: String(userId) }, error);
            throw error;
        }
    }
    /**
     * Set therapist weekly schedule (recurring availability)
     */
    async setWeeklySchedule(userId, weeklySchedule) {
        try {
            const profile = await this.prisma.therapistProfile.update({
                where: { userId },
                data: {
                    weeklySchedule,
                },
                include: {
                    user: true,
                },
            });
            logger.info('Weekly schedule set successfully', {
                userId: String(userId),
                daysConfigured: String(Object.keys(weeklySchedule).length),
            });
            return profile;
        }
        catch (error) {
            logger.error('Error setting weekly schedule', { userId: String(userId) }, error);
            throw error;
        }
    }
    /**
     * Update therapist timezone
     */
    async updateTimezone(userId, timezone) {
        try {
            const profile = await this.prisma.therapistProfile.update({
                where: { userId },
                data: {
                    timezone,
                },
                include: {
                    user: true,
                },
            });
            logger.info('Timezone updated successfully', {
                userId: String(userId),
                timezone,
            });
            return profile;
        }
        catch (error) {
            logger.error('Error updating timezone', { userId: String(userId) }, error);
            throw error;
        }
    }
    /**
     * Add availability for a specific day
     */
    async addDayAvailability(userId, day, startTime, endTime) {
        try {
            const profile = await this.prisma.therapistProfile.findUnique({
                where: { userId },
            });
            if (!profile) {
                logger.warn('Therapist profile not found', { userId: String(userId) });
                return null;
            }
            const weeklySchedule = profile.weeklySchedule || {};
            weeklySchedule[day] = {
                startTime,
                endTime,
                isAvailable: true,
            };
            const updated = await this.prisma.therapistProfile.update({
                where: { userId },
                data: {
                    weeklySchedule,
                },
                include: {
                    user: true,
                },
            });
            logger.info('Day availability added', {
                userId: String(userId),
                day,
                startTime,
                endTime,
            });
            return updated;
        }
        catch (error) {
            logger.error('Error adding day availability', { userId: String(userId) }, error);
            throw error;
        }
    }
    /**
     * Remove availability for a specific day
     */
    async removeDayAvailability(userId, day) {
        try {
            const profile = await this.prisma.therapistProfile.findUnique({
                where: { userId },
            });
            if (!profile) {
                logger.warn('Therapist profile not found', { userId: String(userId) });
                return null;
            }
            const weeklySchedule = profile.weeklySchedule || {};
            delete weeklySchedule[day];
            const updated = await this.prisma.therapistProfile.update({
                where: { userId },
                data: {
                    weeklySchedule,
                },
                include: {
                    user: true,
                },
            });
            logger.info('Day availability removed', {
                userId: String(userId),
                day,
            });
            return updated;
        }
        catch (error) {
            logger.error('Error removing day availability', { userId: String(userId) }, error);
            throw error;
        }
    }
    /**
     * Generate time slots for a specific date based on weekly schedule
     */
    generateTimeSlots(date, daySchedule, slotDurationMinutes = 60) {
        try {
            const slots = [];
            if (!daySchedule.isAvailable) {
                logger.info('Day not available, no slots generated', {
                    date: date.toISOString(),
                });
                return slots;
            }
            const [startHour, startMin] = daySchedule.startTime.split(':').map(Number);
            const [endHour, endMin] = daySchedule.endTime.split(':').map(Number);
            const startDate = new Date(date);
            startDate.setHours(startHour, startMin, 0, 0);
            const endDate = new Date(date);
            endDate.setHours(endHour, endMin, 0, 0);
            let currentTime = new Date(startDate);
            let slotIndex = 0;
            while (currentTime < endDate) {
                const slotEnd = new Date(currentTime);
                slotEnd.setMinutes(slotEnd.getMinutes() + slotDurationMinutes);
                if (slotEnd <= endDate) {
                    slots.push({
                        slotId: `${date.toISOString().split('T')[0]}_${slotIndex}`,
                        startTime: currentTime.toISOString(),
                        endTime: slotEnd.toISOString(),
                        isAvailable: true,
                        isBooked: false,
                    });
                    slotIndex++;
                }
                currentTime = slotEnd;
            }
            logger.info('Time slots generated', {
                date: date.toISOString(),
                slotsCount: String(slots.length),
                slotDuration: String(slotDurationMinutes),
            });
            return slots;
        }
        catch (error) {
            logger.error('Error generating time slots', { date: date.toISOString() }, error);
            throw error;
        }
    }
    /**
     * Get available time slots for a therapist on a specific date
     */
    async getAvailableSlots(userId, date, slotDurationMinutes = 60) {
        try {
            const profile = await this.prisma.therapistProfile.findUnique({
                where: { userId },
            });
            if (!profile) {
                logger.warn('Therapist profile not found', { userId: String(userId) });
                return [];
            }
            const dayName = this.getDayName(date);
            const weeklySchedule = profile.weeklySchedule || {};
            const daySchedule = weeklySchedule[dayName];
            if (!daySchedule) {
                logger.info('No schedule found for day', {
                    userId: String(userId),
                    day: dayName,
                });
                return [];
            }
            const slots = this.generateTimeSlots(date, daySchedule, slotDurationMinutes);
            // Filter out booked slots
            const appointments = await this.prisma.appointment.findMany({
                where: {
                    therapistId: userId,
                    startTime: {
                        gte: new Date(date.setHours(0, 0, 0, 0)),
                        lt: new Date(date.setHours(23, 59, 59, 999)),
                    },
                    status: {
                        in: ['scheduled', 'confirmed'],
                    },
                },
            });
            const availableSlots = slots.filter((slot) => {
                const slotStart = new Date(slot.startTime);
                const slotEnd = new Date(slot.endTime);
                return !appointments.some((apt) => {
                    const aptStart = new Date(apt.startTime);
                    const aptEnd = new Date(apt.endTime);
                    return slotStart < aptEnd && slotEnd > aptStart;
                });
            });
            logger.info('Available slots retrieved', {
                userId: String(userId),
                date: date.toISOString(),
                availableSlotsCount: String(availableSlots.length),
            });
            return availableSlots;
        }
        catch (error) {
            logger.error('Error getting available slots', { userId: String(userId) }, error);
            throw error;
        }
    }
    /**
     * Check if a specific time slot is available
     */
    async isTimeSlotAvailable(userId, startTime, endTime) {
        try {
            const conflict = await this.prisma.appointment.findFirst({
                where: {
                    therapistId: userId,
                    startTime: {
                        lt: endTime,
                    },
                    endTime: {
                        gt: startTime,
                    },
                    status: {
                        in: ['scheduled', 'confirmed'],
                    },
                },
            });
            const isAvailable = !conflict;
            logger.info('Time slot availability checked', {
                userId: String(userId),
                startTime: startTime.toISOString(),
                endTime: endTime.toISOString(),
                isAvailable,
            });
            return isAvailable;
        }
        catch (error) {
            logger.error('Error checking time slot availability', { userId: String(userId) }, error);
            throw error;
        }
    }
    /**
     * Get therapist availability for a date range
     */
    async getAvailabilityRange(userId, startDate, endDate) {
        try {
            const profile = await this.prisma.therapistProfile.findUnique({
                where: { userId },
            });
            if (!profile) {
                logger.warn('Therapist profile not found', { userId: String(userId) });
                return {};
            }
            const availability = {};
            const currentDate = new Date(startDate);
            while (currentDate <= endDate) {
                const dayName = this.getDayName(currentDate);
                const weeklySchedule = profile.weeklySchedule || {};
                const daySchedule = weeklySchedule[dayName];
                if (daySchedule) {
                    const dateKey = currentDate.toISOString().split('T')[0];
                    availability[dateKey] = {
                        dayName,
                        schedule: daySchedule,
                        slots: this.generateTimeSlots(currentDate, daySchedule),
                    };
                }
                currentDate.setDate(currentDate.getDate() + 1);
            }
            logger.info('Availability range retrieved', {
                userId: String(userId),
                startDate: startDate.toISOString(),
                endDate: endDate.toISOString(),
                daysWithAvailability: String(Object.keys(availability).length),
            });
            return availability;
        }
        catch (error) {
            logger.error('Error getting availability range', { userId: String(userId) }, error);
            throw error;
        }
    }
    /**
     * Helper: Get day name from date
     */
    getDayName(date) {
        const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
        return days[date.getDay()];
    }
}
exports.AvailabilityService = AvailabilityService;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiYXZhaWxhYmlsaXR5LXNlcnZpY2UuanMiLCJzb3VyY2VSb290IjoiIiwic291cmNlcyI6WyJhdmFpbGFiaWxpdHktc2VydmljZS50cyJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiOzs7QUFBQSxxREFBNkM7QUFDN0MsNkNBQTBDO0FBRTFDLE1BQU0sTUFBTSxHQUFHLElBQUksZUFBTSxDQUFDLHFCQUFxQixDQUFDLENBQUM7QUFtQmpELE1BQWEsbUJBQW1CO0lBQWhDO1FBQ1UsV0FBTSxHQUFHLElBQUEsMEJBQVMsR0FBRSxDQUFDO0lBK1gvQixDQUFDO0lBN1hDOztPQUVHO0lBQ0gsS0FBSyxDQUFDLHdCQUF3QixDQUFDLE1BQWM7UUFDM0MsSUFBSSxDQUFDO1lBQ0gsTUFBTSxPQUFPLEdBQUcsTUFBTSxJQUFJLENBQUMsTUFBTSxDQUFDLGdCQUFnQixDQUFDLFVBQVUsQ0FBQztnQkFDNUQsS0FBSyxFQUFFLEVBQUUsTUFBTSxFQUFFO2FBQ2xCLENBQUMsQ0FBQztZQUVILElBQUksQ0FBQyxPQUFPLEVBQUUsQ0FBQztnQkFDYixNQUFNLENBQUMsSUFBSSxDQUFDLDZCQUE2QixFQUFFLEVBQUUsTUFBTSxFQUFFLE1BQU0sQ0FBQyxNQUFNLENBQUMsRUFBRSxDQUFDLENBQUM7Z0JBQ3ZFLE9BQU8sSUFBSSxDQUFDO1lBQ2QsQ0FBQztZQUVELE9BQU87Z0JBQ0wsTUFBTTtnQkFDTixRQUFRLEVBQUUsT0FBTyxDQUFDLFFBQVE7Z0JBQzFCLGNBQWMsRUFBRSxPQUFPLENBQUMsY0FBYyxJQUFJLEVBQUU7YUFDN0MsQ0FBQztRQUNKLENBQUM7UUFBQyxPQUFPLEtBQUssRUFBRSxDQUFDO1lBQ2YsTUFBTSxDQUFDLEtBQUssQ0FBQyxzQ0FBc0MsRUFBRSxFQUFFLE1BQU0sRUFBRSxNQUFNLENBQUMsTUFBTSxDQUFDLEVBQUUsRUFBRSxLQUFjLENBQUMsQ0FBQztZQUNqRyxNQUFNLEtBQUssQ0FBQztRQUNkLENBQUM7SUFDSCxDQUFDO0lBRUQ7O09BRUc7SUFDSCxLQUFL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U0FBUyxFQUFFLFdBQVcsRUFBRSxVQUFVLEVBQUUsUUFBUSxFQUFFLFVBQVUsQ0FBQyxDQUFDO1FBQzVGLE9BQU8sSUFBSSxDQUFDLElBQUksQ0FBQyxNQUFNLEVBQUUsQ0FBQyxDQUFDO0lBQzdCLENBQUM7Q0FDRjtBQWhZRCxrREFnWUMiLCJzb3VyY2VzQ29udGVudCI6WyJpbXBvcnQgeyBnZXRQcmlzbWEgfSBmcm9tICcuL3ByaXNtYS1zZXJ2aWNlJztcbmltcG9ydCB7IExvZ2dlciB9IGZyb20gJy4uL3NoYXJlZC9sb2dnZXInO1xuXG5jb25zdCBsb2dnZXIgPSBuZXcgTG9nZ2VyKCdBdmFpbGFiaWxpdHlTZXJ2aWNlJyk7XG5cbmV4cG9ydCBpbnRlcmZhY2UgV2Vla2x5U2NoZWR1bGUge1xuICBbZGF5OiBzdHJpbmddOiB7XG4gICAgc3RhcnRUaW1lOiBzdHJpbmc7XG4gICAgZW5kVGltZTogc3RyaW5nO1xuICAgIGlzQXZhaWxhYmxlOiBib29sZWFuO1xuICB9O1xufVxuXG5leHBvcnQgaW50ZXJmYWNlIFRpbWVTbG90IHtcbiAgc2xvdElkOiBzdHJpbmc7XG4gIHN0YXJ0VGltZTogc3RyaW5nO1xuICBlbmRUaW1lOiBzdHJpbmc7XG4gIGlzQXZhaWxhYmxlOiBib29sZWFuO1xuICBpc0Jvb2tlZDogYm9vbGVhbjtcbiAgYXBwb2ludG1lbnRJZD86IHN0cmluZztcbn1cblxuZXhwb3J0IGNsYXNzIEF2YWlsYWJpbGl0eVNlcnZpY2Uge1xuICBwcml2YXRlIHByaXNtYSA9IGdldFByaXNtYSgpO1xuXG4gIC8qKlxuICAgKiBHZXQgdGhlcmFwaXN0IGF2YWlsYWJpbGl0eSBzY2hlZHVsZVxuICAgKi9cbiAgYXN5bmMgZ2V0VGhlcmFwaXN0QXZhaWxhYmlsaXR5KHVzZXJJZDogbnVtYmVyKSB7XG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IHByb2ZpbGUgPSBhd2FpdCB0aGlzLnByaXNtYS50aGVyYXBpc3RQcm9maWxlLmZpbmRVbmlxdWUoe1xuICAgICAgICB3aGVyZTogeyB1c2VySWQgfSxcbiAgICAgIH0pO1xuXG4gICAgICBpZiAoIXByb2ZpbGUpIHtcbiAgICAgICAgbG9nZ2VyLndhcm4oJ1RoZXJhcGlzdCBwcm9maWxlIG5vdCBmb3VuZCcsIHsgdXNlcklkOiBTdHJpbmcodXNlcklkKSB9KTtcbiAgICAgICAgcmV0dXJuIG51bGw7XG4gICAgICB9XG5cbiAgICAgIHJldHVybiB7XG4gICAgICAgIHVzZXJJZCxcbiAgICAgICAgdGltZXpvbmU6IHByb2ZpbGUudGltZXpvbmUsXG4gICAgICAgIHdlZWtseVNjaGVkdWxlOiBwcm9maWxlLndlZWtseVNjaGVkdWxlIHx8IHt9LFxuICAgICAgfTtcbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgbG9nZ2VyLmVycm9yKCdFcnJvciBnZXR0aW5nIHRoZXJhcGlzdCBhdmFpbGFiaWxpdHknLCB7IHVzZXJJZDogU3RyaW5nKHVzZXJJZCkgfSwgZXJyb3IgYXMgRXJyb3IpO1xuICAgICAgdGhyb3cgZXJyb3I7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFNldCB0aGVyYXBpc3Qgd2Vla2x5IHNjaGVkdWxlIChyZWN1cnJpbmcgYXZhaWxhYmlsaXR5KVxuICAgKi9cbiAgYXN5bmMgc2V0V2Vla2x5U2NoZWR1bGUodXNlcklkOiBudW1iZXIsIHdlZWtseVNjaGVkdWxlOiBXZWVrbHlTY2hlZHVsZSkge1xuICAgIHRyeSB7XG4gICAgICBjb25zdCBwcm9maWxlID0gYXdhaXQgdGhpcy5wcmlzbWEudGhlcmFwaXN0UHJvZmlsZS51cGRhdGUoe1xuICAgICAgICB3aGVyZTogeyB1c2VySWQgfSxcbiAgICAgICAgZGF0YToge1xuICAgICAgICAgIHdlZWtseVNjaGVkdWxlLFxuICAgICAgICB9LFxuICAgICAgICBpbmNsdWRlOiB7XG4gICAgICAgICAgdXNlcjogdHJ1ZSxcbiAgICAgICAgfSxcbiAgICAgIH0pO1xuXG4gICAgICBsb2dnZXIuaW5mbygnV2Vla2x5IHNjaGVkdWxlIHNldCBzdWNjZXNzZnVsbHknLCB7XG4gICAgICAgIHVzZXJJZDogU3RyaW5nKHVzZXJJZCksXG4gICAgICAgIGRheXNDb25maWd1cmVkOiBTdHJpbmcoT2JqZWN0LmtleXMod2Vla2x5U2NoZWR1bGUpLmxlbmd0aCksXG4gICAgICB9KTtcblxuICAgICAgcmV0dXJuIHByb2ZpbGU7XG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIGxvZ2dlci5lcnJvcignRXJyb3Igc2V0dGluZyB3ZWVrbHkgc2NoZWR1bGUnLCB7IHVzZXJJZDogU3RyaW5nKHVzZXJJZCkgfSwgZXJyb3IgYXMgRXJyb3IpO1xuICAgICAgdGhyb3cgZXJyb3I7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFVwZGF0ZSB0aGVyYXBpc3QgdGltZXpvbmVcbiAgICovXG4gIGFzeW5jIHVwZGF0ZVRpbWV6b25lKHVzZXJJZDogbnVtYmVyLCB0aW1lem9uZTogc3RyaW5nKSB7XG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IHByb2ZpbGUgPSBhd2FpdCB0aGlzLnByaXNtYS50aGVyYXBpc3RQcm9maWxlLnVwZGF0ZSh7XG4gICAgICAgIHdoZXJlOiB7IHVzZXJJZCB9LFxuICAgICAgICBkYXRhOiB7XG4gICAgICAgICAgdGltZXpvbmUsXG4gICAgICAgIH0sXG4gICAgICAgIGluY2x1ZGU6IHtcbiAgICAgICAgICB1c2VyOiB0cnVlLFxuICAgICAgICB9LFxuICAgICAgfSk7XG5cbiAgICAgIGxvZ2dlci5pbmZvKCdUaW1lem9uZSB1cGRhdGVkIHN1Y2Nlc3NmdWxseScsIHtcbiAgICAgICAgdXNlcklkOiBTdHJpbmcodXNlcklkKSxcbiAgICAgICAgdGltZXpvbmUsXG4gICAgICB9KTtcblxuICAgICAgcmV0dXJuIHByb2ZpbGU7XG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIGxvZ2dlci5lcnJvcignRXJyb3IgdXBkYXRpbmcgdGltZXpvbmUnLCB7IHVzZXJJZDogU3RyaW5nKHVzZXJJZCkgfSwgZXJyb3IgYXMgRXJyb3IpO1xuICAgICAgdGhyb3cgZXJyb3I7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEFkZCBhdmFpbGFiaWxpdHkgZm9yIGEgc3BlY2lmaWMgZGF5XG4gICAqL1xuICBhc3luYyBhZGREYXlBdmFpbGFiaWxpdHkodXNlcklkOiBudW1iZXIsIGRheTogc3RyaW5nLCBzdGFydFRpbWU6IHN0cmluZywgZW5kVGltZTogc3RyaW5nKSB7XG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IHByb2ZpbGUgPSBhd2FpdCB0aGlzLnByaXNtYS50aGVyYXBpc3RQcm9maWxlLmZpbmRVbmlxdWUoe1xuICAgICAgICB3aGVyZTogeyB1c2VySWQgfSxcbiAgICAgIH0pO1xuXG4gICAgICBpZiAoIXByb2ZpbGUpIHtcbiAgICAgICAgbG9nZ2VyLndhcm4oJ1RoZXJhcGlzdCBwcm9maWxlIG5vdCBmb3VuZCcsIHsgdXNlcklkOiBTdHJpbmcodXNlcklkKSB9KTtcbiAgICAgICAgcmV0dXJuIG51bGw7XG4gICAgICB9XG5cbiAgICAgIGNvbnN0IHdlZWtseVNjaGVkdWxlID0gKHByb2ZpbGUud2Vla2x5U2NoZWR1bGUgYXMgYW55KSB8fCB7fTtcbiAgICAgIHdlZWtseVNjaGVkdWxlW2RheV0gPSB7XG4gICAgICAgIHN0YXJ0VGltZSxcbiAgICAgICAgZW5kVGltZSxcbiAgICAgICAgaXNBdmFpbGFibGU6IHRydWUsXG4gICAgICB9O1xuXG4gICAgICBjb25zdCB1cGRhdGVkID0gYXdhaXQgdGhpcy5wcmlzbWEudGhlcmFwaXN0UHJvZmlsZS51cGRhdGUoe1xuICAgICAgICB3aGVyZTogeyB1c2VySWQgfSxcbiAgICAgICAgZGF0YToge1xuICAgICAgICAgIHdlZWtseVNjaGVkdWxlLFxuICAgICAgICB9LFxuICAgICAgICBpbmNsdWRlOiB7XG4gICAgICAgICAgdXNlcjogdHJ1ZSxcbiAgICAgICAgfSxcbiAgICAgIH0pO1xuXG4gICAgICBsb2dnZXIuaW5mbygnRGF5IGF2YWlsYWJpbGl0eSBhZGRlZCcsIHtcbiAgICAgICAgdXNlcklkOiBTdHJpbmcodXNlcklkKSxcbiAgICAgICAgZGF5LFxuICAgICAgICBzdGFydFRpbWUsXG4gICAgICAgIGVuZFRpbWUsXG4gICAgICB9KTtcblxuICAgICAgcmV0dXJuIHVwZGF0ZWQ7XG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIGxvZ2dlci5lcnJvcignRXJyb3IgYWRkaW5nIGRheSBhdmFpbGFiaWxpdHknLCB7IHVzZXJJZDogU3RyaW5nKHVzZXJJZCkgfSwgZXJyb3IgYXMgRXJyb3IpO1xuICAgICAgdGhyb3cgZXJyb3I7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFJlbW92ZSBhdmFpbGFiaWxpdHkgZm9yIGEgc3BlY2lmaWMgZGF5XG4gICAqL1xuICBhc3luYyByZW1vdmVEYXlBdmFpbGFiaWxpdHkodXNlcklkOiBudW1iZXIsIGRheTogc3RyaW5nKSB7XG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IHByb2ZpbGUgPSBhd2FpdCB0aGlzLnByaXNtYS50aGVyYXBpc3RQcm9maWxlLmZpbmRVbmlxdWUoe1xuICAgICAgICB3aGVyZTogeyB1c2VySWQgfSxcbiAgICAgIH0pO1xuXG4gICAgICBpZiAoIXByb2ZpbGUpIHtcbiAgICAgICAgbG9nZ2VyLndhcm4oJ1RoZXJhcGlzdCBwcm9maWxlIG5vdCBmb3VuZCcsIHsgdXNlcklkOiBTdHJpbmcodXNlcklkKSB9KTtcbiAgICAgICAgcmV0dXJuIG51bGw7XG4gICAgICB9XG5cbiAgICAgIGNvbnN0IHdlZWtseVNjaGVkdWxlID0gKHByb2ZpbGUud2Vla2x5U2NoZWR1bGUgYXMgYW55KSB8fCB7fTtcbiAgICAgIGRlbGV0ZSB3ZWVrbHlTY2hlZHVsZVtkYXldO1xuXG4gICAgICBjb25zdCB1cGRhdGVkID0gYXdhaXQgdGhpcy5wcmlzbWEudGhlcmFwaXN0UHJvZmlsZS51cGRhdGUoe1xuICAgICAgICB3aGVyZTogeyB1c2VySWQgfSxcbiAgICAgICAgZGF0YToge1xuICAgICAgICAgIHdlZWtseVNjaGVkdWxlLFxuICAgICAgICB9LFxuICAgICAgICBpbmNsdWRlOiB7XG4gICAgICAgICAgdXNlcjogdHJ1ZSxcbiAgICAgICAgfSxcbiAgICAgIH0pO1xuXG4gICAgICBsb2dnZXIuaW5mbygnRGF5IGF2YWlsYWJpbGl0eSByZW1vdmVkJywge1xuICAgICAgICB1c2VySWQ6IFN0cmluZyh1c2VySWQpLFxuICAgICAgICBkYXksXG4gICAgICB9KTtcblxuICAgICAgcmV0dXJuIHVwZGF0ZWQ7XG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIGxvZ2dlci5lcnJvcignRXJyb3IgcmVtb3ZpbmcgZGF5IGF2YWlsYWJpbGl0eScsIHsgdXNlcklkOiBTdHJpbmcodXNlcklkKSB9LCBlcnJvciBhcyBFcnJvcik7XG4gICAgICB0aHJvdyBlcnJvcjtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogR2VuZXJhdGUgdGltZSBzbG90cyBmb3IgYSBzcGVjaWZpYyBkYXRlIGJhc2VkIG9uIHdlZWtseSBzY2hlZHVsZVxuICAgKi9cbiAgZ2VuZXJhdGVUaW1lU2xvdHMoXG4gICAgZGF0ZTogRGF0ZSxcbiAgICBkYXlTY2hlZHVsZTogeyBzdGFydFRpbWU6IHN0cmluZzsgZW5kVGltZTogc3RyaW5nOyBpc0F2YWlsYWJsZTogYm9vbGVhbiB9LFxuICAgIHNsb3REdXJhdGlvbk1pbnV0ZXM6IG51bWJlciA9IDYwXG4gICk6IFRpbWVTbG90W10ge1xuICAgIHRyeSB7XG4gICAgICBjb25zdCBzbG90czogVGltZVNsb3RbXSA9IFtdO1xuXG4gICAgICBpZiAoIWRheVNjaGVkdWxlLmlzQXZhaWxhYmxlKSB7XG4gICAgICAgIGxvZ2dlci5pbmZvKCdEYXkgbm90IGF2YWlsYWJsZSwgbm8gc2xvdHMgZ2VuZXJhdGVkJywge1xuICAgICAgICAgIGRhdGU6IGRhdGUudG9JU09TdHJpbmcoKSxcbiAgICAgICAgfSk7XG4gICAgICAgIHJldHVybiBzbG90cztcbiAgICAgIH1cblxuICAgICAgY29uc3QgW3N0YXJ0SG91ciwgc3RhcnRNaW5dID0gZGF5U2NoZWR1bGUuc3RhcnRUaW1lLnNwbGl0KCc6JykubWFwKE51bWJlcik7XG4gICAgICBjb25zdCBbZW5kSG91ciwgZW5kTWluXSA9IGRheVNjaGVkdWxlLmVuZFRpbWUuc3BsaXQoJzonKS5tYXAoTnVtYmVyKTtcblxuICAgICAgY29uc3Qgc3RhcnREYXRlID0gbmV3IERhdGUoZGF0ZSk7XG4gICAgICBzdGFydERhdGUuc2V0SG91cnMoc3RhcnRIb3VyLCBzdGFydE1pbiwgMCwgMCk7XG5cbiAgICAgIGNvbnN0IGVuZERhdGUgPSBuZXcgRGF0ZShkYXRlKTtcbiAgICAgIGVuZERhdGUuc2V0SG91cnMoZW5kSG91ciwgZW5kTWluLCAwLCAwKTtcblxuICAgICAgbGV0IGN1cnJlbnRUaW1lID0gbmV3IERhdGUoc3RhcnREYXRlKTtcbiAgICAgIGxldCBzbG90SW5kZXggPSAwO1xuXG4gICAgICB3aGlsZSAoY3VycmVudFRpbWUgPCBlbmREYXRlKSB7XG4gICAgICAgIGNvbnN0IHNsb3RFbmQgPSBuZXcgRGF0ZShjdXJyZW50VGltZSk7XG4gICAgICAgIHNsb3RFbmQuc2V0TWludXRlcyhzbG90RW5kLmdldE1pbnV0ZXMoKSArIHNsb3REdXJhdGlvbk1pbnV0ZXMpO1xuXG4gICAgICAgIGlmIChzbG90RW5kIDw9IGVuZERhdGUpIHtcbiAgICAgICAgICBzbG90cy5wdXNoKHtcbiAgICAgICAgICAgIHNsb3RJZDogYCR7ZGF0ZS50b0lTT1N0cmluZygpLnNwbGl0KCdUJylbMF19XyR7c2xvdEluZGV4fWAsXG4gICAgICAgICAgICBzdGFydFRpbWU6IGN1cnJlbnRUaW1lLnRvSVNPU3RyaW5nKCksXG4gICAgICAgICAgICBlbmRUaW1lOiBzbG90RW5kLnRvSVNPU3RyaW5nKCksXG4gICAgICAgICAgICBpc0F2YWlsYWJsZTogdHJ1ZSxcbiAgICAgICAgICAgIGlzQm9va2VkOiBmYWxzZSxcbiAgICAgICAgICB9KTtcbiAgICAgICAgICBzbG90SW5kZXgrKztcbiAgICAgICAgfVxuXG4gICAgICAgIGN1cnJlbnRUaW1lID0gc2xvdEVuZDtcbiAgICAgIH1cblxuICAgICAgbG9nZ2VyLmluZm8oJ1RpbWUgc2xvdHMgZ2VuZXJhdGVkJywge1xuICAgICAgICBkYXRlOiBkYXRlLnRvSVNPU3RyaW5nKCksXG4gICAgICAgIHNsb3RzQ291bnQ6IFN0cmluZyhzbG90cy5sZW5ndGgpLFxuICAgICAgICBzbG90RHVyYXRpb246IFN0cmluZyhzbG90RHVyYXRpb25NaW51dGVzKSxcbiAgICAgIH0pO1xuXG4gICAgICByZXR1cm4gc2xvdHM7XG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIGxvZ2dlci5lcnJvcignRXJyb3IgZ2VuZXJhdGluZyB0aW1lIHNsb3RzJywgeyBkYXRlOiBkYXRlLnRvSVNPU3RyaW5nKCkgfSwgZXJyb3IgYXMgRXJyb3IpO1xuICAgICAgdGhyb3cgZXJyb3I7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEdldCBhdmFpbGFibGUgdGltZSBzbG90cyBmb3IgYSB0aGVyYXBpc3Qgb24gYSBzcGVjaWZpYyBkYXRlXG4gICAqL1xuICBhc3luYyBnZXRBdmFpbGFibGVTbG90cyh1c2VySWQ6IG51bWJlciwgZGF0ZTogRGF0ZSwgc2xvdER1cmF0aW9uTWludXRlczogbnVtYmVyID0gNjApIHtcbiAgICB0cnkge1xuICAgICAgY29uc3QgcHJvZmlsZSA9IGF3YWl0IHRoaXMucHJpc21hLnRoZXJhcGlzdFByb2ZpbGUuZmluZFVuaXF1ZSh7XG4gICAgICAgIHdoZXJlOiB7IHVzZXJJZCB9LFxuICAgICAgfSk7XG5cbiAgICAgIGlmICghcHJvZmlsZSkge1xuICAgICAgICBsb2dnZXIud2FybignVGhlcmFwaXN0IHByb2ZpbGUgbm90IGZvdW5kJywgeyB1c2VySWQ6IFN0cmluZyh1c2VySWQpIH0pO1xuICAgICAgICByZXR1cm4gW107XG4gICAgICB9XG5cbiAgICAgIGNvbnN0IGRheU5hbWUgPSB0aGlzLmdldERheU5hbWUoZGF0ZSk7XG4gICAgICBjb25zdCB3ZWVrbHlTY2hlZHVsZSA9IChwcm9maWxlLndlZWtseVNjaGVkdWxlIGFzIGFueSkgfHwge307XG4gICAgICBjb25zdCBkYXlTY2hlZHVsZSA9IHdlZWtseVNjaGVkdWxlW2RheU5hbWVdO1xuXG4gICAgICBpZiAoIWRheVNjaGVkdWxlKSB7XG4gICAgICAgIGxvZ2dlci5pbmZvKCdObyBzY2hlZHVsZSBmb3VuZCBmb3IgZGF5Jywge1xuICAgICAgICAgIHVzZXJJZDogU3RyaW5nKHVzZXJJZCksXG4gICAgICAgICAgZGF5OiBkYXlOYW1lLFxuICAgICAgICB9KTtcbiAgICAgICAgcmV0dXJuIFtdO1xuICAgICAgfVxuXG4gICAgICBjb25zdCBzbG90cyA9IHRoaXMuZ2VuZXJhdGVUaW1lU2xvdHMoZGF0ZSwgZGF5U2NoZWR1bGUsIHNsb3REdXJhdGlvbk1pbnV0ZXMpO1xuXG4gICAgICAvLyBGaWx0ZXIgb3V0IGJvb2tlZCBzbG90c1xuICAgICAgY29uc3QgYXBwb2ludG1lbnRzID0gYXdhaXQgdGhpcy5wcmlzbWEuYXBwb2ludG1lbnQuZmluZE1hbnkoe1xuICAgICAgICB3aGVyZToge1xuICAgICAgICAgIHRoZXJhcGlzdElkOiB1c2VySWQsXG4gICAgICAgICAgc3RhcnRUaW1lOiB7XG4gICAgICAgICAgICBndGU6IG5ldyBEYXRlKGRhdGUuc2V0SG91cnMoMCwgMCwgMCwgMCkpLFxuICAgICAgICAgICAgbHQ6IG5ldyBEYXRlKGRhdGUuc2V0SG91cnMoMjMsIDU5LCA1OSwgOTk5KSksXG4gICAgICAgICAgfSxcbiAgICAgICAgICBzdGF0dXM6IHtcbiAgICAgICAgICAgIGluOiBbJ3NjaGVkdWxlZCcsICdjb25maXJtZWQnXSxcbiAgICAgICAgICB9LFxuICAgICAgICB9LFxuICAgICAgfSk7XG5cbiAgICAgIGNvbnN0IGF2YWlsYWJsZVNsb3RzID0gc2xvdHMuZmlsdGVyKChzbG90KSA9PiB7XG4gICAgICAgIGNvbnN0IHNsb3RTdGFydCA9IG5ldyBEYXRlKHNsb3Quc3RhcnRUaW1lKTtcbiAgICAgICAgY29uc3Qgc2xvdEVuZCA9IG5ldyBEYXRlKHNsb3QuZW5kVGltZSk7XG5cbiAgICAgICAgcmV0dXJuICFhcHBvaW50bWVudHMuc29tZSgoYXB0KSA9PiB7XG4gICAgICAgICAgY29uc3QgYXB0U3RhcnQgPSBuZXcgRGF0ZShhcHQuc3RhcnRUaW1lKTtcbiAgICAgICAgICBjb25zdCBhcHRFbmQgPSBuZXcgRGF0ZShhcHQuZW5kVGltZSk7XG4gICAgICAgICAgcmV0dXJuIHNsb3RTdGFydCA8IGFwdEVuZCAmJiBzbG90RW5kID4gYXB0U3RhcnQ7XG4gICAgICAgIH0pO1xuICAgICAgfSk7XG5cbiAgICAgIGxvZ2dlci5pbmZvKCdBdmFpbGFibGUgc2xvdHMgcmV0cmlldmVkJywge1xuICAgICAgICB1c2VySWQ6IFN0cmluZyh1c2VySWQpLFxuICAgICAgICBkYXRlOiBkYXRlLnRvSVNPU3RyaW5nKCksXG4gICAgICAgIGF2YWlsYWJsZVNsb3RzQ291bnQ6IFN0cmluZyhhdmFpbGFibGVTbG90cy5sZW5ndGgpLFxuICAgICAgfSk7XG5cbiAgICAgIHJldHVybiBhdmFpbGFibGVTbG90cztcbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgbG9nZ2VyLmVycm9yKCdFcnJvciBnZXR0aW5nIGF2YWlsYWJsZSBzbG90cycsIHsgdXNlcklkOiBTdHJpbmcodXNlcklkKSB9LCBlcnJvciBhcyBFcnJvcik7XG4gICAgICB0aHJvdyBlcnJvcjtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogQ2hlY2sgaWYgYSBzcGVjaWZpYyB0aW1lIHNsb3QgaXMgYXZhaWxhYmxlXG4gICAqL1xuICBhc3luYyBpc1RpbWVTbG90QXZhaWxhYmxlKHVzZXJJZDogbnVtYmVyLCBzdGFydFRpbWU6IERhdGUsIGVuZFRpbWU6IERhdGUpOiBQcm9taXNlPGJvb2xlYW4+IHtcbiAgICB0cnkge1xuICAgICAgY29uc3QgY29uZmxpY3QgPSBhd2FpdCB0aGlzLnByaXNtYS5hcHBvaW50bWVudC5maW5kRmlyc3Qoe1xuICAgICAgICB3aGVyZToge1xuICAgICAgICAgIHRoZXJhcGlzdElkOiB1c2VySWQsXG4gICAgICAgICAgc3RhcnRUaW1lOiB7XG4gICAgICAgICAgICBsdDogZW5kVGltZSxcbiAgICAgICAgICB9LFxuICAgICAgICAgIGVuZFRpbWU6IHtcbiAgICAgICAgICAgIGd0OiBzdGFydFRpbWUsXG4gICAgICAgICAgfSxcbiAgICAgICAgICBzdGF0dXM6IHtcbiAgICAgICAgICAgIGluOiBbJ3NjaGVkdWxlZCcsICdjb25maXJtZWQnXSxcbiAgICAgICAgICB9LFxuICAgICAgICB9LFxuICAgICAgfSk7XG5cbiAgICAgIGNvbnN0IGlzQXZhaWxhYmxlID0gIWNvbmZsaWN0O1xuXG4gICAgICBsb2dnZXIuaW5mbygnVGltZSBzbG90IGF2YWlsYWJpbGl0eSBjaGVja2VkJywge1xuICAgICAgICB1c2VySWQ6IFN0cmluZyh1c2VySWQpLFxuICAgICAgICBzdGFydFRpbWU6IHN0YXJ0VGltZS50b0lTT1N0cmluZygpLFxuICAgICAgICBlbmRUaW1lOiBlbmRUaW1lLnRvSVNPU3RyaW5nKCksXG4gICAgICAgIGlzQXZhaWxhYmxlLFxuICAgICAgfSk7XG5cbiAgICAgIHJldHVybiBpc0F2YWlsYWJsZTtcbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgbG9nZ2VyLmVycm9yKCdFcnJvciBjaGVja2luZyB0aW1lIHNsb3QgYXZhaWxhYmlsaXR5JywgeyB1c2VySWQ6IFN0cmluZyh1c2VySWQpIH0sIGVycm9yIGFzIEVycm9yKTtcbiAgICAgIHRocm93IGVycm9yO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBHZXQgdGhlcmFwaXN0IGF2YWlsYWJpbGl0eSBmb3IgYSBkYXRlIHJhbmdlXG4gICAqL1xuICBhc3luYyBnZXRBdmFpbGFiaWxpdHlSYW5nZSh1c2VySWQ6IG51bWJlciwgc3RhcnREYXRlOiBEYXRlLCBlbmREYXRlOiBEYXRlKSB7XG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IHByb2ZpbGUgPSBhd2FpdCB0aGlzLnByaXNtYS50aGVyYXBpc3RQcm9maWxlLmZpbmRVbmlxdWUoe1xuICAgICAgICB3aGVyZTogeyB1c2VySWQgfSxcbiAgICAgIH0pO1xuXG4gICAgICBpZiAoIXByb2ZpbGUpIHtcbiAgICAgICAgbG9nZ2VyLndhcm4oJ1RoZXJhcGlzdCBwcm9maWxlIG5vdCBmb3VuZCcsIHsgdXNlcklkOiBTdHJpbmcodXNlcklkKSB9KTtcbiAgICAgICAgcmV0dXJuIHt9O1xuICAgICAgfVxuXG4gICAgICBjb25zdCBhdmFpbGFiaWxpdHk6IGFueSA9IHt9O1xuICAgICAgY29uc3QgY3VycmVudERhdGUgPSBuZXcgRGF0ZShzdGFydERhdGUpO1xuXG4gICAgICB3aGlsZSAoY3VycmVudERhdGUgPD0gZW5kRGF0ZSkge1xuICAgICAgICBjb25zdCBkYXlOYW1lID0gdGhpcy5nZXREYXlOYW1lKGN1cnJlbnREYXRlKTtcbiAgICAgICAgY29uc3Qgd2Vla2x5U2NoZWR1bGUgPSAocHJvZmlsZS53ZWVrbHlTY2hlZHVsZSBhcyBhbnkpIHx8IHt9O1xuICAgICAgICBjb25zdCBkYXlTY2hlZHVsZSA9IHdlZWtseVNjaGVkdWxlW2RheU5hbWVdO1xuXG4gICAgICAgIGlmIChkYXlTY2hlZHVsZSkge1xuICAgICAgICAgIGNvbnN0IGRhdGVLZXkgPSBjdXJyZW50RGF0ZS50b0lTT1N0cmluZygpLnNwbGl0KCdUJylbMF07XG4gICAgICAgICAgYXZhaWxhYmlsaXR5W2RhdGVLZXldID0ge1xuICAgICAgICAgICAgZGF5TmFtZSxcbiAgICAgICAgICAgIHNjaGVkdWxlOiBkYXlTY2hlZHVsZSxcbiAgICAgICAgICAgIHNsb3RzOiB0aGlzLmdlbmVyYXRlVGltZVNsb3RzKGN1cnJlbnREYXRlLCBkYXlTY2hlZHVsZSksXG4gICAgICAgICAgfTtcbiAgICAgICAgfVxuXG4gICAgICAgIGN1cnJlbnREYXRlLnNldERhdGUoY3VycmVudERhdGUuZ2V0RGF0ZSgpICsgMSk7XG4gICAgICB9XG5cbiAgICAgIGxvZ2dlci5pbmZvKCdBdmFpbGFiaWxpdHkgcmFuZ2UgcmV0cmlldmVkJywge1xuICAgICAgICB1c2VySWQ6IFN0cmluZyh1c2VySWQpLFxuICAgICAgICBzdGFydERhdGU6IHN0YXJ0RGF0ZS50b0lTT1N0cmluZygpLFxuICAgICAgICBlbmREYXRlOiBlbmREYXRlLnRvSVNPU3RyaW5nKCksXG4gICAgICAgIGRheXNXaXRoQXZhaWxhYmlsaXR5OiBTdHJpbmcoT2JqZWN0LmtleXMoYXZhaWxhYmlsaXR5KS5sZW5ndGgpLFxuICAgICAgfSk7XG5cbiAgICAgIHJldHVybiBhdmFpbGFiaWxpdHk7XG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIGxvZ2dlci5lcnJvcignRXJyb3IgZ2V0dGluZyBhdmFpbGFiaWxpdHkgcmFuZ2UnLCB7IHVzZXJJZDogU3RyaW5nKHVzZXJJZCkgfSwgZXJyb3IgYXMgRXJyb3IpO1xuICAgICAgdGhyb3cgZXJyb3I7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEhlbHBlcjogR2V0IGRheSBuYW1lIGZyb20gZGF0ZVxuICAgKi9cbiAgcHJpdmF0ZSBnZXREYXlOYW1lKGRhdGU6IERhdGUpOiBzdHJpbmcge1xuICAgIGNvbnN0IGRheXMgPSBbJ1N1bmRheScsICdNb25kYXknLCAnVHVlc2RheScsICdXZWRuZXNkYXknLCAnVGh1cnNkYXknLCAnRnJpZGF5JywgJ1NhdHVyZGF5J107XG4gICAgcmV0dXJuIGRheXNbZGF0ZS5nZXREYXkoKV07XG4gIH1cbn1cbiJdfQ==