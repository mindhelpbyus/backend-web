import { v4 as uuidv4 } from "uuid";
import { TimeSlot } from "./types";
import { convertTo24Hour } from "./validation";

export interface SlotGenerationOptions {
  slotDurationMinutes?: number;
  breakDurationMinutes?: number;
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
    
    // Convert times to 24-hour format for calculation
    const startTime24 = convertTo24Hour(workStartTime);
    const endTime24 = convertTo24Hour(workEndTime);
    
    // Parse start time
    const [startHour, startMinute] = startTime24.split(':').map(Number);
    const [endHour, endMinute] = endTime24.split(':').map(Number);
    
    // Convert to minutes since midnight
    let currentMinutes = startHour * 60 + startMinute;
    const endMinutes = endHour * 60 + endMinute;
    
    while (currentMinutes + slotDurationMinutes <= endMinutes) {
      const slotStartHour = Math.floor(currentMinutes / 60);
      const slotStartMinute = currentMinutes % 60;
      
      const slotEndMinutes = currentMinutes + slotDurationMinutes;
      const slotEndHour = Math.floor(slotEndMinutes / 60);
      const slotEndMinute = slotEndMinutes % 60;
      
      // Format times back to 12-hour format
      const startTimeFormatted = this.formatTime(slotStartHour, slotStartMinute);
      const endTimeFormatted = this.formatTime(slotEndHour, slotEndMinute);
      
      slots.push({
        slotId: uuidv4(),
        startTime: startTimeFormatted,
        endTime: endTimeFormatted,
        isAvailable: true,
        isBooked: false
      });
      
      // Move to next slot (including break time)
      currentMinutes += slotDurationMinutes + breakDurationMinutes;
    }
    
    return slots;
  }

  /**
   * Formats time from 24-hour to 12-hour format
   */
  private static formatTime(hour: number, minute: number): string {
    const period = hour >= 12 ? 'PM' : 'AM';
    const displayHour = hour === 0 ? 12 : hour > 12 ? hour - 12 : hour;
    const displayMinute = minute.toString().padStart(2, '0');
    
    return `${displayHour}:${displayMinute} ${period}`;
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