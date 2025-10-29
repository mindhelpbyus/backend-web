/**
 * @deprecated Use shared referential integrity service instead
 * This file is kept for backward compatibility but should not be used in new code.
 * Import from '../../../shared/referential-integrity' instead.
 */
export * from '../../../shared/referential-integrity';
export interface IntegrityCheckResult {
    canDelete: boolean;
    relatedTables: string[];
}
export declare class ReferentialIntegrityService {
    private sharedService;
    validateDoctorExists(doctorId: string): Promise<boolean>;
    checkDuplicateAvailability(doctorId: string, isRecurring: boolean, specificDate?: string): Promise<boolean>;
    validateAvailabilityDeletion(availabilityId: string): Promise<IntegrityCheckResult>;
    validateSlotBooking(availabilityId: string, slotId: string): Promise<boolean>;
    updateSlotBookingStatus(availabilityId: string, slotId: string, isBooked: boolean, appointmentId?: string): Promise<boolean>;
}
//# sourceMappingURL=referential-integrity.d.ts.map