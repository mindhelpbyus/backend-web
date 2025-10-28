export interface IntegrityCheckResult {
    canDelete: boolean;
    relatedTables: string[];
}
export declare class ReferentialIntegrityService {
    private doc;
    /**
     * Validates that a doctor exists in the basic info table
     */
    validateDoctorExists(doctorId: string): Promise<boolean>;
    /**
     * Checks for duplicate availability records
     */
    checkDuplicateAvailability(doctorId: string, isRecurring: boolean, specificDate?: string): Promise<boolean>;
    /**
     * Validates that availability can be deleted (no active appointments)
     */
    validateAvailabilityDeletion(availabilityId: string): Promise<IntegrityCheckResult>;
    /**
     * Validates that a time slot can be booked (not already booked)
     */
    validateSlotBooking(availabilityId: string, slotId: string): Promise<boolean>;
    /**
     * Updates slot booking status
     */
    updateSlotBookingStatus(availabilityId: string, slotId: string, isBooked: boolean, appointmentId?: string): Promise<boolean>;
}
//# sourceMappingURL=referential-integrity.d.ts.map