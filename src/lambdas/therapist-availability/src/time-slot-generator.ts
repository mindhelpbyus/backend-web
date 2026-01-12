import { v4 as uuidv4 } from "uuid";
import { TimeSlot } from "./types";

export interface SlotGenerationOptions {
  slotDurationMinutes?: number;
  breakDurationMinutes?: number;
}

/**
 * Convert 24-hour format time string (HH:MM) to minutes since midnight
 */
function timeToMinutes(timeStr: string): number {
  const [hours, minutes] = timeStr.split(':').map(Number);
  return hours * 60 + minutes;
}

/**
 * Convert minutes since midnight to 24-hour format time string (HH:MM)
 */
function minutesToTime(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${hours.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}`;
}

export class TimeSlotGenerator {
  /**
   * Generates time slots based on work hours and configuration
   */
  static generateTimeSlots(
    workStartTime: string,
    workEndTime: string,
    options: SlotGenerationOptions = {}
  ): TimeSlot[] {
    const {
      slotDurationMinutes = 30,
      breakDurationMinutes = 15
    } = options;

    const slots: TimeSlot[] = [];
    
    // Convert times to minutes for calculation
    const startMinutes = timeToMinutes(workStartTime);
    const endMinutes = timeToMinutes(workEndTime);
    
    let currentMinutes = startMinutes;
    
    while (currentMinutes + slotDurationMinutes <= endMinutes) {
      const slotStartTime = minutesToTime(currentMinutes);
      const slotEndTime = minutesToTime(currentMinutes + slotDurationMinutes);
      
      slots.push({
        slotId: uuidv4(),
        startTime: slotStartTime,
        endTime: slotEndTime,
        isAvailable: true,
        isBooked: false
      });
      
      // Move to next slot (including break time)
      currentMinutes += slotDurationMinutes + breakDurationMinutes;
    }
    
    return slots;
  }

  /**
   * Regenerates time slots while preserving booking status
   */
  static regenerateTimeSlots(
    existingSlots: TimeSlot[],
    workStartTime: string,
    workEndTime: string,
    options: SlotGenerationOptions = {}
  ): TimeSlot[] {
    // Generate new slots
    const newSlots = this.generateTimeSlots(workStartTime, workEndTime, options);
    
    // Create a map of existing bookings by time
    const bookingMap = new Map<string, { isBooked: boolean; appointmentId?: string }>();
    
    existingSlots.forEach(slot => {
      if (slot.isBooked) {
        const timeKey = `${slot.startTime}-${slot.endTime}`;
        bookingMap.set(timeKey, {
          isBooked: slot.isBooked,
          appointmentId: slot.appointmentId
        });
      }
    });
    
    // Apply existing bookings to new slots
    return newSlots.map(slot => {
      const timeKey = `${slot.startTime}-${slot.endTime}`;
      const booking = bookingMap.get(timeKey);
      
      if (booking) {
        return {
          ...slot,
          isAvailable: false,
          isBooked: booking.isBooked,
          appointmentId: booking.appointmentId
        };
      }
      
      return slot;
    });
  }

  /**
   * Gets available slots only
   */
  static getAvailableSlots(slots: TimeSlot[]): TimeSlot[] {
    return slots.filter(slot => slot.isAvailable && !slot.isBooked);
  }

  /**
   * Gets booked slots only
   */
  static getBookedSlots(slots: TimeSlot[]): TimeSlot[] {
    return slots.filter(slot => slot.isBooked);
  }

  /**
   * Finds a slot by ID
   */
  static findSlotById(slots: TimeSlot[], slotId: string): TimeSlot | undefined {
    return slots.find(slot => slot.slotId === slotId);
  }

  /**
   * Updates a specific slot's booking status
   */
  static updateSlotBooking(
    slots: TimeSlot[], 
    slotId: string, 
    isBooked: boolean, 
    appointmentId?: string
  ): TimeSlot[] {
    return slots.map(slot => {
      if (slot.slotId === slotId) {
        return {
          ...slot,
          isBooked,
          isAvailable: !isBooked,
          ...(appointmentId && { appointmentId })
        };
      }
      return slot;
    });
  }
}