/**
 * @deprecated Use shared referential integrity service instead
 * This file is kept for backward compatibility but should not be used in new code.
 * Import from '../../../shared/referential-integrity' instead.
 */

export * from '../../../shared/referential-integrity';

// Legacy interface for backward compatibility
export interface IntegrityCheckResult {
  canDelete: boolean;
  relatedTables: string[];
}

// Re-export the shared service with legacy interface
import { getReferentialIntegrityService, DeletionValidationResult } from '../../../shared/referential-integrity';

export class ReferentialIntegrityService {
  private sharedService = getReferentialIntegrityService('doctor-availability');

  async validateDoctorExists(doctorId: string): Promise<boolean> {
    const result = await this.sharedService.validateDoctorExists(doctorId);
    return result.isValid && !!result.exists;
  }

  async checkDuplicateAvailability(doctorId: string, isRecurring: boolean, specificDate?: string): Promise<boolean> {
    const key = isRecurring ? 'recurring' : specificDate || '';
    const result = await this.sharedService.checkDuplicateAvailability(doctorId, key, 'availability');
    return result.isDuplicate;
  }

  async validateAvailabilityDeletion(availabilityId: string): Promise<IntegrityCheckResult> {
    const doctorId = availabilityId.split('#')[0];
    const result = await this.sharedService.validateDoctorDeletion(doctorId);
    
    return {
      canDelete: result.canDelete,
      relatedTables: result.relatedTables
    };
  }

  // Additional methods specific to availability service can be added here
  async validateSlotBooking(availabilityId: string, slotId: string): Promise<boolean> {
    // This would need to be implemented in the shared service or kept here
    // For now, return true as a placeholder
    return true;
  }

  async updateSlotBookingStatus(
    availabilityId: string, 
    slotId: string, 
    isBooked: boolean, 
    appointmentId?: string
  ): Promise<boolean> {
    // This would need to be implemented in the shared service or kept here
    // For now, return true as a placeholder
    return true;
  }
}