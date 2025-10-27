import { TimeSlot } from "./types";
export interface SlotGenerationOptions {
    slotDurationMinutes?: number;
    breakDurationMinutes?: number;
}
export declare class TimeSlotGenerator {
    /**
     * Generates time slots based on work hours and configuration
     */
    static generateTimeSlots(workStartTime: string, workEndTime: string, options?: SlotGenerationOptions): TimeSlot[];
    /**
     * Formats time from 24-hour to 12-hour format
     */
    private static formatTime;
    /**
     * Regenerates time slots while preserving booking status
     */
    static regenerateTimeSlots(existingSlots: TimeSlot[], workStartTime: string, workEndTime: string, options?: SlotGenerationOptions): TimeSlot[];
    /**
     * Gets available slots only
     */
    static getAvailableSlots(slots: TimeSlot[]): TimeSlot[];
    /**
     * Gets booked slots only
     */
    static getBookedSlots(slots: TimeSlot[]): TimeSlot[];
    /**
     * Finds a slot by ID
     */
    static findSlotById(slots: TimeSlot[], slotId: string): TimeSlot | undefined;
    /**
     * Updates a specific slot's booking status
     */
    static updateSlotBooking(slots: TimeSlot[], slotId: string, isBooked: boolean, appointmentId?: string): TimeSlot[];
}
//# sourceMappingURL=time-slot-generator.d.ts.map