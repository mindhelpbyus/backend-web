"use strict";
/**
 * @deprecated Use shared referential integrity service instead
 * This file is kept for backward compatibility but should not be used in new code.
 * Import from '../../../shared/referential-integrity' instead.
 */
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __exportStar = (this && this.__exportStar) || function(m, exports) {
    for (var p in m) if (p !== "default" && !Object.prototype.hasOwnProperty.call(exports, p)) __createBinding(exports, m, p);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ReferentialIntegrityService = void 0;
__exportStar(require("../../../shared/referential-integrity"), exports);
// Re-export the shared service with legacy interface
const referential_integrity_1 = require("../../../shared/referential-integrity");
class ReferentialIntegrityService {
    constructor() {
        this.sharedService = (0, referential_integrity_1.getReferentialIntegrityService)('doctor-availability');
    }
    async validateDoctorExists(doctorId) {
        const result = await this.sharedService.validateDoctorExists(doctorId);
        return result.isValid && !!result.exists;
    }
    async checkDuplicateAvailability(doctorId, isRecurring, specificDate) {
        const key = isRecurring ? 'recurring' : specificDate || '';
        const result = await this.sharedService.checkDuplicateAvailability(doctorId, key, 'availability');
        return result.isDuplicate;
    }
    async validateAvailabilityDeletion(availabilityId) {
        const doctorId = availabilityId.split('#')[0];
        const result = await this.sharedService.validateDoctorDeletion(doctorId);
        return {
            canDelete: result.canDelete,
            relatedTables: result.relatedTables
        };
    }
    // Additional methods specific to availability service can be added here
    async validateSlotBooking(availabilityId, slotId) {
        // This would need to be implemented in the shared service or kept here
        // For now, return true as a placeholder
        return true;
    }
    async updateSlotBookingStatus(availabilityId, slotId, isBooked, appointmentId) {
        // This would need to be implemented in the shared service or kept here
        // For now, return true as a placeholder
        return true;
    }
}
exports.ReferentialIntegrityService = ReferentialIntegrityService;
//# sourceMappingURL=referential-integrity.js.map