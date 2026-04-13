import { getPrisma } from './prisma-service';
import { Logger } from '../shared/logger';

const logger = new Logger('AvailabilityService');

export interface DaySchedule {
  startTime: string;
  endTime: string;
  isAvailable: boolean;
  lunchStart?: string;
  lunchEnd?: string;
  /** When lunch is set, the day is split into two segments stored here */
  segments?: Array<{ startTime: string; endTime: string }>;
}

export interface WeeklySchedule {
  [day: string]: DaySchedule;
}

export interface TimeSlot {
  slotId: string;
  startTime: string;
  endTime: string;
  isAvailable: boolean;
  isBooked: boolean;
  appointmentId?: string;
}

export class AvailabilityService {
  private prisma = getPrisma();

  /**
   * Get therapist availability schedule
   */
  async getTherapistAvailability(userId: number) {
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
    } catch (error) {
      logger.error('Error getting therapist availability', { userId: String(userId) }, error as Error);
      throw error;
    }
  }

  /**
   * Set therapist weekly schedule (recurring availability).
   * If a day includes lunchStart/lunchEnd the working hours are split into
   * two segments (morning + afternoon) and stored in `segments`.
   */
  async setWeeklySchedule(userId: number, weeklySchedule: WeeklySchedule) {
    try {
      const processed: WeeklySchedule = {};
      for (const [day, entry] of Object.entries(weeklySchedule)) {
        processed[day] = this.buildDayEntry(entry);
      }

      const profile = await this.prisma.therapistProfile.upsert({
        where: { userId },
        update: { weeklySchedule: processed as any },
        create: { userId, weeklySchedule: processed as any },
        include: { user: true },
      });

      logger.info('Weekly schedule set successfully', {
        userId: String(userId),
        daysConfigured: String(Object.keys(processed).length),
      });

      return profile;
    } catch (error) {
      logger.error('Error setting weekly schedule', { userId: String(userId) }, error as Error);
      throw error;
    }
  }

  /**
   * Builds a stored day entry. When lunchStart/lunchEnd are present the day is
   * split into two segments: [workStart → lunchStart] and [lunchEnd → workEnd].
   */
  private buildDayEntry(entry: DaySchedule): DaySchedule {
    const base: DaySchedule = {
      startTime: entry.startTime,
      endTime: entry.endTime,
      isAvailable: entry.isAvailable,
    };

    if (entry.lunchStart && entry.lunchEnd) {
      base.lunchStart = entry.lunchStart;
      base.lunchEnd = entry.lunchEnd;
      base.segments = [
        { startTime: entry.startTime, endTime: entry.lunchStart },
        { startTime: entry.lunchEnd,  endTime: entry.endTime },
      ];
    }

    return base;
  }

  /**
   * Update therapist timezone
   */
  async updateTimezone(userId: number, timezone: string) {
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
    } catch (error) {
      logger.error('Error updating timezone', { userId: String(userId) }, error as Error);
      throw error;
    }
  }

  /**
   * Add availability for a specific day
   */
  async addDayAvailability(userId: number, day: string, startTime: string, endTime: string) {
    try {
      const profile = await this.prisma.therapistProfile.findUnique({
        where: { userId },
      });

      if (!profile) {
        logger.warn('Therapist profile not found', { userId: String(userId) });
        return null;
      }

      const weeklySchedule = (profile.weeklySchedule as any) || {};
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
    } catch (error) {
      logger.error('Error adding day availability', { userId: String(userId) }, error as Error);
      throw error;
    }
  }

  /**
   * Remove availability for a specific day
   */
  async removeDayAvailability(userId: number, day: string) {
    try {
      const profile = await this.prisma.therapistProfile.findUnique({
        where: { userId },
      });

      if (!profile) {
        logger.warn('Therapist profile not found', { userId: String(userId) });
        return null;
      }

      const weeklySchedule = (profile.weeklySchedule as any) || {};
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
    } catch (error) {
      logger.error('Error removing day availability', { userId: String(userId) }, error as Error);
      throw error;
    }
  }

  /**
   * Generate time slots for a specific date based on a day schedule.
   * If the schedule has `segments` (lunch split), slots are generated for each
   * segment independently and concatenated.
   */
  generateTimeSlots(
    date: Date,
    daySchedule: DaySchedule,
    slotDurationMinutes: number = 30
  ): TimeSlot[] {
    try {
      if (!daySchedule.isAvailable) {
        return [];
      }

      // Split day: generate slots per segment
      if (daySchedule.segments && daySchedule.segments.length > 0) {
        const allSlots: TimeSlot[] = [];
        let slotIndex = 0;
        for (const seg of daySchedule.segments) {
          const segSlots = this.generateSlotsForRange(
            date, seg.startTime, seg.endTime, slotDurationMinutes, slotIndex
          );
          slotIndex += segSlots.length;
          allSlots.push(...segSlots);
        }
        logger.info('Time slots generated (split by lunch)', {
          date: date.toISOString(),
          slotsCount: String(allSlots.length),
          slotDuration: String(slotDurationMinutes),
        });
        return allSlots;
      }

      // No lunch break — single range
      const slots = this.generateSlotsForRange(
        date, daySchedule.startTime, daySchedule.endTime, slotDurationMinutes, 0
      );

      logger.info('Time slots generated', {
        date: date.toISOString(),
        slotsCount: String(slots.length),
        slotDuration: String(slotDurationMinutes),
      });

      return slots;
    } catch (error) {
      logger.error('Error generating time slots', { date: date.toISOString() }, error as Error);
      throw error;
    }
  }

  /** Generates slots for a single contiguous time range. */
  private generateSlotsForRange(
    date: Date,
    startTimeStr: string,
    endTimeStr: string,
    slotDurationMinutes: number,
    startIndex: number
  ): TimeSlot[] {
    const slots: TimeSlot[] = [];
    const [startHour, startMin] = startTimeStr.split(':').map(Number);
    const [endHour, endMin] = endTimeStr.split(':').map(Number);

    const rangeStart = new Date(date);
    rangeStart.setHours(startHour, startMin, 0, 0);

    const rangeEnd = new Date(date);
    rangeEnd.setHours(endHour, endMin, 0, 0);

    let current = new Date(rangeStart);
    let idx = startIndex;

    while (current < rangeEnd) {
      const slotEnd = new Date(current);
      slotEnd.setMinutes(slotEnd.getMinutes() + slotDurationMinutes);

      if (slotEnd <= rangeEnd) {
        slots.push({
          slotId: `${date.toISOString().split('T')[0]}_${idx}`,
          startTime: current.toISOString(),
          endTime: slotEnd.toISOString(),
          isAvailable: true,
          isBooked: false,
        });
        idx++;
      }

      current = slotEnd;
    }

    return slots;
  }

  /**
   * Get available time slots for a therapist on a specific date
   */
  async getAvailableSlots(userId: number, date: Date, slotDurationMinutes: number = 30) {
    try {
      const profile = await this.prisma.therapistProfile.findUnique({
        where: { userId },
      });

      if (!profile) {
        logger.warn('Therapist profile not found', { userId: String(userId) });
        return [];
      }

      const dayName = this.getDayName(date);
      const weeklySchedule = (profile.weeklySchedule as any) || {};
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
          status: { in: ['scheduled', 'confirmed'] },
        },
      });

      const availableSlots = slots.filter((slot) => {
        const slotStart = new Date(slot.startTime);
        const slotEnd = new Date(slot.endTime);

        return !appointments.some((apt) => {
          const blockedStart = new Date(apt.startTime);
          blockedStart.setMinutes(blockedStart.getMinutes() - 60);

          const blockedEnd = new Date(apt.endTime);
          blockedEnd.setMinutes(blockedEnd.getMinutes() + 30);

          return slotStart < blockedEnd && slotEnd > blockedStart;
        });
      });

      logger.info('Available slots retrieved', {
        userId: String(userId),
        date: date.toISOString(),
        availableSlotsCount: String(availableSlots.length),
      });

      return availableSlots;
    } catch (error) {
      logger.error('Error getting available slots', { userId: String(userId) }, error as Error);
      throw error;
    }
  }

  /**
   * Check if a specific time slot is available
   */
  async isTimeSlotAvailable(userId: number, startTime: Date, endTime: Date): Promise<boolean> {
    try {
      const checkStart = new Date(startTime);
      checkStart.setMinutes(checkStart.getMinutes() - 30);

      const checkEnd = new Date(endTime);
      checkEnd.setMinutes(checkEnd.getMinutes() + 60);

      const conflict = await this.prisma.appointment.findFirst({
        where: {
          therapistId: userId,
          startTime: {
            lt: checkEnd,
          },
          endTime: {
            gt: checkStart,
          },
          status: { in: ['scheduled', 'confirmed'] },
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
    } catch (error) {
      logger.error('Error checking time slot availability', { userId: String(userId) }, error as Error);
      throw error;
    }
  }

  /**
   * Get therapist availability for a date range
   */
  async getAvailabilityRange(userId: number, startDate: Date, endDate: Date, slotDurationMinutes: number = 30) {
    try {
      const profile = await this.prisma.therapistProfile.findUnique({
        where: { userId },
      });

      if (!profile) {
        logger.warn('Therapist profile not found', { userId: String(userId) });
        return {};
      }

      const availability: any = {};
      const currentDate = new Date(startDate);

      const rangeStart = new Date(startDate);
      rangeStart.setHours(0, 0, 0, 0);
      const rangeEnd = new Date(endDate);
      rangeEnd.setHours(23, 59, 59, 999);

      const appointments = await this.prisma.appointment.findMany({
        where: {
          therapistId: userId,
          startTime: {
            gte: rangeStart,
            lt: rangeEnd,
          },
          status: { in: ['scheduled', 'confirmed'] },
        },
      });

      while (currentDate <= endDate) {
        const dayName = this.getDayName(currentDate);
        const weeklySchedule = (profile.weeklySchedule as any) || {};
        const daySchedule = weeklySchedule[dayName];

        if (daySchedule) {
          const dateKey = currentDate.toISOString().split('T')[0];
          const rawSlots = this.generateTimeSlots(currentDate, daySchedule, slotDurationMinutes);

          const filteredSlots = rawSlots.filter((slot) => {
            const slotStart = new Date(slot.startTime);
            const slotEnd = new Date(slot.endTime);

            return !appointments.some((apt) => {
              const blockedStart = new Date(apt.startTime);
              blockedStart.setMinutes(blockedStart.getMinutes() - 60);

              const blockedEnd = new Date(apt.endTime);
              blockedEnd.setMinutes(blockedEnd.getMinutes() + 30);

              return slotStart < blockedEnd && slotEnd > blockedStart;
            });
          });

          availability[dateKey] = {
            dayName,
            schedule: daySchedule,
            slots: filteredSlots,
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
    } catch (error) {
      logger.error('Error getting availability range', { userId: String(userId) }, error as Error);
      throw error;
    }
  }

  /**
   * Helper: Get day name from date (lowercase to match Flutter payload keys).
   */
  private getDayName(date: Date): string {
    const days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
    return days[date.getDay()];
  }
}
