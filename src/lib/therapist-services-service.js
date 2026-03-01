"use strict";
/**
 * Therapist Services Service
 * Provides CRUD operations for therapist consultation services using Prisma ORM
 * Maps consultation services to TherapistProfile fields (sessionLengthsOffered, acceptedInsurances, etc.)
 *
 * Replaces DynamoDB consultation-services operations with Prisma
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.TherapistServicesService = void 0;
const logger_1 = require("@/shared/logger");
const logger = new logger_1.Logger('TherapistServicesService');
class TherapistServicesService {
    constructor(prisma) {
        this.prisma = prisma;
    }
    /**
     * Create or update therapist services
     * Maps to TherapistProfile fields for session lengths and accepted insurances
     *
     * @param data - Service creation data
     * @returns Updated therapist profile with service information
     */
    async createOrUpdateTherapistService(data) {
        var _a, _b;
        try {
            logger.info('Creating/updating therapist service', {
                therapistId: data.therapistId,
                sessionLengths: (_a = data.sessionLengthsOffered) === null || _a === void 0 ? void 0 : _a.length,
                insurances: (_b = data.acceptedInsurances) === null || _b === void 0 ? void 0 : _b.length,
            });
            // Get the therapist to verify existence
            const therapist = await this.prisma.user.findUnique({
                where: { id: data.therapistId },
                include: { therapistProfile: true },
            });
            if (!therapist) {
                throw new Error(`Therapist ${data.therapistId} not found`);
            }
            if (therapist.role !== 'therapist') {
                throw new Error(`User ${data.therapistId} is not a therapist`);
            }
            // Update therapist profile with service information
            const updatedProfile = await this.prisma.therapistProfile.update({
                where: { userId: data.therapistId },
                data: {
                    sessionLengthsOffered: data.sessionLengthsOffered || [],
                    acceptedInsurances: data.acceptedInsurances || [],
                },
            });
            logger.info('Therapist service created/updated successfully', {
                therapistId: data.therapistId,
            });
            return this.transformToServiceResponse(data.therapistId, updatedProfile, data);
        }
        catch (error) {
            logger.error('Error creating/updating therapist service', {
                therapistId: data.therapistId,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Get therapist services
     *
     * @param therapistId - Therapist user ID
     * @returns Therapist service information
     */
    async getTherapistService(therapistId) {
        try {
            logger.info('Fetching therapist service', { therapistId });
            const therapist = await this.prisma.user.findUnique({
                where: { id: therapistId },
                include: { therapistProfile: true },
            });
            if (!therapist) {
                throw new Error(`Therapist ${therapistId} not found`);
            }
            if (therapist.role !== 'therapist') {
                throw new Error(`User ${therapistId} is not a therapist`);
            }
            const profile = therapist.therapistProfile;
            if (!profile) {
                throw new Error(`Therapist profile not found for ${therapistId}`);
            }
            return this.transformToServiceResponse(therapistId, profile);
        }
        catch (error) {
            logger.error('Error fetching therapist service', {
                therapistId,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Update therapist services
     *
     * @param therapistId - Therapist user ID
     * @param data - Update data
     * @returns Updated therapist service information
     */
    async updateTherapistService(therapistId, data) {
        try {
            logger.info('Updating therapist service', {
                therapistId,
                fieldsToUpdate: Object.keys(data),
            });
            // Verify therapist exists
            const therapist = await this.prisma.user.findUnique({
                where: { id: therapistId },
                include: { therapistProfile: true },
            });
            if (!therapist) {
                throw new Error(`Therapist ${therapistId} not found`);
            }
            if (therapist.role !== 'therapist') {
                throw new Error(`User ${therapistId} is not a therapist`);
            }
            // Build update data
            const updateData = {};
            if (data.sessionLengthsOffered !== undefined) {
                updateData.sessionLengthsOffered = data.sessionLengthsOffered;
            }
            if (data.acceptedInsurances !== undefined) {
                updateData.acceptedInsurances = data.acceptedInsurances;
            }
            // Update therapist profile
            const updatedProfile = await this.prisma.therapistProfile.update({
                where: { userId: therapistId },
                data: updateData,
            });
            logger.info('Therapist service updated successfully', { therapistId });
            return this.transformToServiceResponse(therapistId, updatedProfile, data);
        }
        catch (error) {
            logger.error('Error updating therapist service', {
                therapistId,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Delete therapist services (clear service information)
     *
     * @param therapistId - Therapist user ID
     */
    async deleteTherapistService(therapistId) {
        try {
            logger.info('Deleting therapist service', { therapistId });
            // Verify therapist exists
            const therapist = await this.prisma.user.findUnique({
                where: { id: therapistId },
            });
            if (!therapist) {
                throw new Error(`Therapist ${therapistId} not found`);
            }
            // Clear service information
            await this.prisma.therapistProfile.update({
                where: { userId: therapistId },
                data: {
                    sessionLengthsOffered: [],
                    acceptedInsurances: [],
                },
            });
            logger.info('Therapist service deleted successfully', { therapistId });
        }
        catch (error) {
            logger.error('Error deleting therapist service', {
                therapistId,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * List therapists by accepted insurance
     *
     * @param insurance - Insurance provider name
     * @param skip - Number of records to skip
     * @param take - Number of records to take
     * @returns Array of therapists accepting the insurance
     */
    async listTherapistsByInsurance(insurance, skip = 0, take = 20) {
        try {
            logger.info('Listing therapists by insurance', {
                insurance,
                skip,
                take,
            });
            const therapists = await this.prisma.user.findMany({
                where: {
                    role: 'therapist',
                    therapistProfile: {
                        acceptedInsurances: {
                            has: insurance,
                        },
                    },
                },
                include: { therapistProfile: true },
                skip,
                take,
                orderBy: { createdAt: 'desc' },
            });
            logger.info('Therapists listed by insurance', {
                insurance,
                count: therapists.length,
            });
            return therapists;
        }
        catch (error) {
            logger.error('Error listing therapists by insurance', {
                insurance,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * List therapists by session length
     *
     * @param sessionLength - Session length in minutes
     * @param skip - Number of records to skip
     * @param take - Number of records to take
     * @returns Array of therapists offering the session length
     */
    async listTherapistsBySessionLength(sessionLength, skip = 0, take = 20) {
        try {
            logger.info('Listing therapists by session length', {
                sessionLength,
                skip,
                take,
            });
            const therapists = await this.prisma.user.findMany({
                where: {
                    role: 'therapist',
                    therapistProfile: {
                        sessionLengthsOffered: {
                            has: sessionLength,
                        },
                    },
                },
                include: { therapistProfile: true },
                skip,
                take,
                orderBy: { createdAt: 'desc' },
            });
            logger.info('Therapists listed by session length', {
                sessionLength,
                count: therapists.length,
            });
            return therapists;
        }
        catch (error) {
            logger.error('Error listing therapists by session length', {
                sessionLength,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Check if therapist accepts insurance
     *
     * @param therapistId - Therapist user ID
     * @param insurance - Insurance provider name
     * @returns true if therapist accepts the insurance
     */
    async acceptsInsurance(therapistId, insurance) {
        try {
            const therapist = await this.prisma.user.findUnique({
                where: { id: therapistId },
                include: { therapistProfile: true },
            });
            if (!(therapist === null || therapist === void 0 ? void 0 : therapist.therapistProfile)) {
                return false;
            }
            return (therapist.therapistProfile.acceptedInsurances || []).includes(insurance);
        }
        catch (error) {
            logger.error('Error checking insurance acceptance', {
                therapistId,
                insurance,
                error: error instanceof Error ? error.message : String(error),
            });
            return false;
        }
    }
    /**
     * Check if therapist offers session length
     *
     * @param therapistId - Therapist user ID
     * @param sessionLength - Session length in minutes
     * @returns true if therapist offers the session length
     */
    async offersSessionLength(therapistId, sessionLength) {
        try {
            const therapist = await this.prisma.user.findUnique({
                where: { id: therapistId },
                include: { therapistProfile: true },
            });
            if (!(therapist === null || therapist === void 0 ? void 0 : therapist.therapistProfile)) {
                return false;
            }
            return (therapist.therapistProfile.sessionLengthsOffered || []).includes(sessionLength);
        }
        catch (error) {
            logger.error('Error checking session length offering', {
                therapistId,
                sessionLength,
                error: error instanceof Error ? error.message : String(error),
            });
            return false;
        }
    }
    /**
     * Transform therapist profile to service response format
     *
     * @param therapistId - Therapist user ID
     * @param profile - TherapistProfile record
     * @param additionalData - Additional service data
     * @returns Service response in API format
     */
    transformToServiceResponse(therapistId, profile, additionalData) {
        var _a, _b;
        return {
            therapistId: therapistId.toString(),
            sessionLengthsOffered: Array.isArray(profile.sessionLengthsOffered)
                ? profile.sessionLengthsOffered
                : [],
            acceptedInsurances: Array.isArray(profile.acceptedInsurances)
                ? profile.acceptedInsurances
                : [],
            pricePerHour: additionalData === null || additionalData === void 0 ? void 0 : additionalData.pricePerHour,
            displayName: additionalData === null || additionalData === void 0 ? void 0 : additionalData.displayName,
            description: additionalData === null || additionalData === void 0 ? void 0 : additionalData.description,
            iconPath: additionalData === null || additionalData === void 0 ? void 0 : additionalData.iconPath,
            isEnabled: (additionalData === null || additionalData === void 0 ? void 0 : additionalData.isEnabled) !== false,
            createdAt: ((_a = profile.createdAt) === null || _a === void 0 ? void 0 : _a.toISOString()) || new Date().toISOString(),
            updatedAt: ((_b = profile.updatedAt) === null || _b === void 0 ? void 0 : _b.toISOString()) || new Date().toISOString(),
        };
    }
}
exports.TherapistServicesService = TherapistServicesService;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoidGhlcmFwaXN0LXNlcnZpY2VzLXNlcnZpY2UuanMiLCJzb3VyY2VSb290IjoiIiwic291cmNlcyI6WyJ0aGVyYXBpc3Qtc2VydmljZXMtc2VydmljZS50cyJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiO0FBQUE7Ozs7OztHQU1HOzs7QUFHSCw0Q0FBeUM7QUFFekMsTUFBTSxNQUFNLEdBQUcsSUFBSSxlQUFNLENBQUMsMEJBQTBCLENBQUMsQ0FBQztBQW9DdEQsTUFBYSx3QkFBd0I7SUFDbkMsWUFBb0IsTUFBb0I7UUFBcEIsV0FBTSxHQUFOLE1BQU0sQ0FBYztJQUFHLENBQUM7SUFFNUM7Ozs7OztPQU1HO0lBQ0gsS0FBSyxDQUFDLDhCQUE4QixDQUNsQyxJQUFpQzs7UUFFakMsSUFBSSxDQUFDO1lBQ0gsTUFBTSxDQUFDLElBQUksQ0FBQyxxQ0FBcUMsRUFBRTtnQkFDakQsV0FBVyxFQUFFLElBQUksQ0FBQyxXQUFXO2dCQUM3QixjQUFjLEVBQUUsTUFBQSxJQUFJLENBQUMscUJBQXFCLDBDQUFFLE1BQU07Z0JBQ2xELFVBQVUsRUFBRSxNQUFBLElBQUksQ0FBQyxrQkFBa0IsMENBQUUsTUFBTTthQUM1QyxDQUFDLENBQUM7WUFFSCx3Q0FBd0M7WUFDeEMsTUFBTSxTQUFTLEdBQUcsTUFBTSxJQUFJLENBQUMsTUFBTSxDQUFDLElBQUksQ0FBQyxVQUFVLENBQUM7Z0JBQ2xELEtBQUssRUFBRSxFQUFFLEVBQUUsRUFBRSxJQUFJLENBQUMsV0FBVyxFQUFFO2dCQUMvQixPQUFPLEVBQUUsRUFBRSxnQkFBZ0IsRUFBRSxJQUFJLEVBQUU7YUFDcEMsQ0FBQyxDQUFDO1lBRUgsSUFBSSxDQUFDLFNBQVMsRUFBRSxDQUFDO2dCQUNmLE1BQU0sSUFBSSxLQUFLLENBQUMsYUFBYSxJQUFJLENBQUMsV0FBVyxZQUFZLENBQUMsQ0FBQztZQUM3RCxDQUFDO1lBRUQsSUFBSSxTQUFTLENBQUMsSUFBSSxLQUFLLFdBQVcsRUFBRSxDQUFDO2dCQUNuQyxNQUFNLElBQUksS0FBSyxDQUFDLFFBQVEsSUFBSSxDQUFDLFdBQVcscUJBQXFCLENBQUMsQ0FBQztZQUNqRSxDQUFDO1lBRUQsb0RBQW9EO1lBQ3BELE1BQU0sY0FBYyxHQUFHLE1BQU0sSUFBSSxDQUFDLE1BQU0sQ0FBQyxnQkFBZ0IsQ0FBQyxNQUFNLENBQUM7Z0JBQy9ELEtBQUssRUFBRSxFQUFFLE1BQU0sRUFBRSxJQUFJLENBQUMsV0FBVyxFQUFFO2dCQUNuQyxJQUFJLEVBQUU7b0JBQ0oscUJBQXFCLEVBQUUsSUFBSSxDQUFDLHFCQUFxQixJQUFJLEVBQUU7b0JBQ3ZELGtCQUFrQixFQUFFLElBQUksQ0FBQyxrQkFBa0IsSUFBSSxFQUFFO2lCQUNsRDthQUNGLENBQUMsQ0FBQztZQUVILE1BQU0sQ0FBQyxJQUFJLENBQUMsZ0RBQWdELEVBQUU7Z0JBQzVELFdBQVcsRUFBRSxJQUFJLENBQUMsV0FBVzthQUM5QixDQUFDLENBQUM7WUFFSCxPQUFPLElBQUksQ0FBQywwQkFBMEIsQ0FBQyxJQUFJLENBQUMsV0FBVyxFQUFFLGNBQWMsRUFBRSxJQUFJLENBQUMsQ0FBQztRQUNqRixDQUFDO1FBQUMsT0FBTyxLQUFLLEVBQUUsQ0FBQztZQUNmLE1BQU0sQ0FBQyxLQUFLLENBQUMsMkNBQTJDLEVBQUU7Z0JBQ3hELFdBQVcsRUFBRSxJQUFJLENBQUMsV0FBVztnQkFDN0IsS0FBSyxFQUFFLEtBQUssWUFBWSxLQUFLLENBQUMsQ0FBQyxDQUFDLEtBQUssQ0FBQyxPQUFPLENBQUMsQ0FBQyxDQUFDLE1BQU0sQ0FBQyxLQUFLLENBQUM7YUFDOUQsQ0FBQyxDQUFDO1lBQ0gsTUFBTSxLQUFLLENBQUM7UUFDZCxDQUFDO0lBQ0gsQ0FBQztJQUVEOzs7OztPQUtHO0lBQ0gsS0FBSyxDQUFDLG1CQUFtQixDQUFDLFdBQW1CO1FBQzNDLElBQUksQ0FBQztZQUNILE1BQU0sQ0FBQyxJQUFJLENBQUMsNEJBQTRCLEVBQUUsRUFBRSxXQUFXLEVBQUUsQ0FBQyxDQUFDO1lBRTNELE1BQU0sU0FBUyxHQUFHLE1BQU0sSUFBSSxDQUFDLE1BQU0sQ0FBQyxJQUFJLENBQUMsVUFBVSxDQUFDO2dCQUNsRCxLQUFLLEVBQUUsRUFBRSxFQUFFLEVBQUUsV0FBVyxFQUFFO2dCQUMxQixPQUFPLEVBQUUsRUFBRSxnQkFBZ0IsRUFBRSxJQUFJLEVBQUU7YUFDcEMsQ0FBQyxDQUFDO1lBRUgsSUFBSSxDQUFDLFNBQVMsRUFBRSxDQUFDO2dCQUNmLE1BQU0sSUFBSSxLQUFLLENBQUMsYUFBYSxXQUFXLFlBQVksQ0FBQyxDQUFDO1lBQ3hELENBQUM7WUFFRCxJQUFJLFNBQVMsQ0FBQyxJQUFJLEtBQUssV0FBVyxFQUFFLENBQUM7Z0JBQ25DLE1BQU0sSUFBSSxLQUFLLENBQUMsUUFBUSxXQUFXLHFCQUFxQixDQUFDLENBQUM7WUFDNUQsQ0FBQztZQUVELE1BQU0sT0FBTyxHQUFHLFNBQVMsQ0FBQyxnQkFBZ0IsQ0FBQztZQUMzQyxJQUFJLENBQUMsT0FBTyxFQUFFLENBQUM7Z0JBQ2IsTUFBTSxJQUFJLEtBQUssQ0FBQyxtQ0FBbUMsV0FBVyxFQUFFLENBQUMsQ0FBQztZQUNwRSxDQUFDO1lBRUQsT0FBTyxJQUFJLENBQUMsMEJBQTBCLENBQUMsV0FBVyxFQUFFLE9BQU8sQ0FBQyxDQUFDO1FBQy9ELENBQUM7UUFBQyxPQUFPLEtBQUssRUFBRSxDQUFDO1lBQ2YsTUFBTSxDQUFDLEtBQUssQ0FBQyxrQ0FBa0MsRUFBRTtnQkFDL0MsV0FBVztnQkFDWCxLQUFLLEVBQUUsS0FBSyxZQUFZLEtBQUssQ0FBQyxDQUFDLENBQUMsS0FBSyxDQUFDLE9BQU8sQ0FBQyxDQUFDLENBQUMsTUFBTSxDQUFDLEtBQUssQ0FBQzthQUM5RCxDQUFDLENBQUM7WUFDSCxNQUFNLEtBQUssQ0FBQztRQUNkLENBQUM7SUFDSCxDQUFDO0lBRUQ7Ozs7OztPQU1HO0lBQ0gsS0FBSyxDQUFDLHNCQUFzQixDQUMxQixXQUFtQixFQUNuQixJQUFpQztRQUVqQyxJQUFJLENBQUM7WUFDSCxNQUFNLENBQUMsSUFBSSxDQUFDLDRCQUE0QixFQUFFO2dCQUN4QyxXQUFXO2dCQUNYLGNBQWMsRUFBRSxNQUFNLENBQUMsSUFBSSxDQUFDLElBQUksQ0FBQzthQUNsQyxDQUFDLENBQUM7WUFFSCwwQkFBMEI7WUFDMUIsTUFBTSxTQUFTLEdBQUcsTUFBTSxJQUFJLENBQUMsTUFBTSxDQUFDLElBQUksQ0FBQyxVQUFVLENBQUM7Z0JBQ2xELEtBQUssRUFBRSxFQUFFLEVBQUUsRUFBRSxXQUFXLEVBQUU7Z0JBQzFCLE9BQU8sRUFBRSxFQUFFLGdCQUFnQixFQUFFLElBQUksRUFBRTthQUNwQyxDQUFDLENBQUM7WUFFSCxJQUFJLENBQUMsU0FBUyxFQUFFLENBQUM7Z0JBQ2YsTUFBTSxJQUFJLEtBQUssQ0FBQyxhQUFhLFdBQVcsWUFBWSxDQUFDLENBQUM7WUFDeEQsQ0FBQztZQUVELElBQUksU0FBUyxDQUFDLElBQUksS0FBSyxXQUFXLEVBQUUsQ0FBQztnQkFDbkMsTUFBTSxJQUFJLEtBQUssQ0FBQyxRQUFRLFdBQVcscUJBQXFCLENBQUMsQ0FBQztZQUM1RCxDQUFDO1lBRUQsb0JBQW9CO1lBQ3BCLE1BQU0sVUFBVSxHQUFRLEVBQUUsQ0FBQztZQUUzQixJQUFJLElBQUksQ0FBQyxxQkFBcUIsS0FBSyxTQUFTLEVBQUUsQ0FBQztnQkFDN0MsVUFBVSxDQUFDLHFCQUFxQixHQUFHLElBQUksQ0FBQyxxQkFBcUIsQ0FBQztZQUNoRSxDQUFDO1lBRUQsSUFBSSxJQUFJLENBQUMsa0JBQWtCLEtBQUssU0FBUyxFQUFFLENBQUM7Z0JBQzFDLFVBQVUsQ0FBQyxrQkFBa0IsR0FBRyxJQUFJLENBQUMsa0JBQWtCLENBQUM7WUFDMUQsQ0FBQztZQUVELDJCQUEyQjtZQUMzQixNQUFNLGNBQWMsR0FBRyxNQUFNLElBQUksQ0FBQyxNQUFNLENBQUMsZ0JBQWdCLENBQUMsTUFBTSxDQUFDO2dCQUMvRCxLQUFLLEVBQUUsRUFBRSxNQUFNLEVBQUUsV0FBVyxFQUFFO2dCQUM5QixJQUFJLEVBQUUsVUFBVTthQUNqQixDQUFDLENBQUM7WUFFSCxNQUFNLENBQUMsSUFBSSxDQUFDLHdDQUF3QyxFQUFFLEVBQUUsV0FBVyxFQUFFLENBQUMsQ0FBQztZQUV2RSxPQUFPLElBQUksQ0FBQywwQkFBMEIsQ0FBQyxXQUFXLEVBQUUsY0FBYyxFQUFFLElBQUksQ0FBQyxDQUFDO1FBQzVFLENBQUM7UUFBQyxPQUFPLEtBQUssRUFBRSxDQUFDO1lBQ2YsTUFBTSxDQUFDLEtBQUssQ0FBQyxrQ0FBa0MsRUFBRTtnQkFDL0MsV0FBVztnQkFDWCxLQUFLLEVBQUUsS0FBSyxZQUFZLEtBQUssQ0FBQyxDQUFDLENBQUMsS0FBSyxDQUFDLE9BQU8sQ0FBQyxDQUFDLENBQUMsTUFBTSxDQUFDLEtBQUssQ0FBQzthQUM5RCxDQUFDLENBQUM7WUFDSCxNQUFNLEtBQUssQ0FBQztRQUNkLENBQUM7SUFDSCxDQUFDO0lBRUQ7Ozs7T0FJRztJQUNILEtBQUssQ0FBQyxzQkFBc0IsQ0FBQyxXQUFtQjtRQUM5QyxJQUFJLENBQUM7WUFDSCxNQUFNLENBQUMsSUFBSSxDQUFDLDRCQUE0QixFQUFFLEVBQUUsV0FBVyxFQUFFLENBQUMsQ0FBQztZQUUzRCwwQkFBMEI7WUFDMUIsTUFBTSxTQUFTLEdBQUcsTUFBTSxJQUFJLENBQUMsTUFBTSxDQUFDLElBQUksQ0FBQyxVQUFVLENBQUM7Z0JBQ2xELEtBQUssRUFBRSxFQUFFLEVBQUUsRUFBRSxXQUFXLEVBQUU7YUFDM0IsQ0FBQyxDQUFDO1lBRUgsSUFBSSxDQUFDLFNBQVMsRUFBRSxDQUFDO2dCQUNmLE1BQU0sSUFBSSxLQUFLLENBQUMsYUFBYSxXQUFXLFlBQVksQ0FBQyxDQUFDO1lBQ3hELENBQUM7WUFFRCw0QkFBNEI7WUFDNUIsTUFBTSxJQUFJLENBQUMsTUFBTSxDQUFDLGdCQUFnQixDQUFDLE1BQU0sQ0FBQztnQkFDeEMsS0FBSyxFQUFFLEVBQUUsTUFBTSxFQUFFLFdBQVcsRUFBRTtnQkFDOUIsSUFBSSxFQUFFO29CQUNKLHFCQUFxQixFQUFFLEVBQUU7b0JBQ3pCLGtCQUFrQixFQUFFLEVBQUU7aUJBQ3ZCO2FBQ0YsQ0FBQyxDQUFDO1lBRUgsTUFBTSxDQUFDLElBQUksQ0FBQyx3Q0FBd0MsRUFBRSxFQUFFLFdBQVcsRUFBRSxDQUFDLENBQUM7UUFDekUsQ0FBQztRQUFDLE9BQU8sS0FBSyxFQUFFLENBQUM7WUFDZixNQUFNLENBQUMsS0FBSyxDQUFDLGtDQUFrQyxFQUFFO2dCQUMvQyxXQUFXO2dCQUNYLEtBQUssRUFBRSxLQUFLLFlBQVksS0FBSyxDQUFDLENBQUMsQ0FBQyxLQUFLLENBQUMsT0FBTyxDQUFDLENBQUMsQ0FBQyxNQUFNLENBQUMsS0FBSyxDQUFDO2FBQzlELENBQUMsQ0FBQztZQUNILE1BQU0sS0FBSyxDQUFDO1FBQ2QsQ0FBQztJQUNILENBQUM7SUFFRDs7Ozs7OztPQU9HO0lBQ0gsS0FBSyxDQUFDLHlCQUF5QixDQUM3QixTQUFpQixFQUNqQixPQUFlLENBQUMsRUFDaEIsT0FBZSxFQUFFO1FBRWpCLElBQUksQ0FBQztZQUNILE1BQU0sQ0FBQyxJQUFJLENBQUMsaUNBQWlDLEVBQUU7Z0JBQzdDLFNBQVM7Z0JBQ1QsSUFBSTtnQkFDSixJQUFJO2FBQ0wsQ0FBQyxDQUFDO1lBRUgsTUFBTSxVQUFVLEdBQUcsTUFBTSxJQUFJLENBQUMsTUFBTSxDQUFDLElBQUksQ0FBQyxRQUFRLENBQUM7Z0JBQ2pELEtBQUssRUFBRTtvQkFDTCxJQUFJLEVBQUUsV0FBVztvQkFDakIsZ0JBQWdCLEVBQUU7d0JBQ2hCLGtCQUFrQixFQUFFOzRCQUNsQixHQUFHLEVBQUUsU0FBUzt5QkFDZjtxQkFDRjtpQkFDRjtnQkFDRCxPQUFPLEVBQUUsRUFBRSxnQkFBZ0IsRUFBRSxJQUFJLEVBQUU7Z0JBQ25DLElBQUk7Z0JBQ0osSUFBSTtnQkFDSixPQUFPLEVBQUUsRUFBRSxTQUFTLEVBQUUsTUFBTSxFQUFFO2FBQy9CLENBQUMsQ0FBQztZQUVILE1BQU0sQ0FBQyxJQUFJLENBQUMsZ0NBQWdDLEVBQUU7Z0JBQzVDLFNBQVM7Z0JBQ1QsS0FBSyxFQUFFLFVBQVUsQ0FBQyxNQUFNO2FBQ3pCLENBQUMsQ0FBQztZQUVILE9BQU8sVUFBVSxDQUFDO1FBQ3BCLENBQUM7UUFBQyxPQUFPLEtBQUssRUFBRSxDQUFDO1lBQ2YsTUFBTSxDQUFDLEtBQUssQ0FBQyx1Q0FBdUMsRUFBRTtnQkFDcEQsU0FBUztnQkFDVCxLQUFLLEVBQUUsS0FBSyxZQUFZLEtBQUssQ0FBQyxDQUFDLENBQUMsS0FBSyxDQUFDLE9BQU8sQ0FBQyxDQUFDLENBQUMsTUFBTSxDQUFDLEtBQUssQ0FBQzthQUM5RCxDQUFDLENBQUM7WUFDSCxNQUFNLEtBQUssQ0FBQztRQUNkLENBQUM7SUFDSCxDQUFDO0lBRUQ7Ozs7Ozs7T0FPRztJQUNILEtBQUssQ0FBQyw2QkFBNkIsQ0FDakMsYUFBcUIsRUFDckIsT0FBZSxDQUFDLEVBQ2hCLE9BQWUsRUFBRTtRQUVqQixJQUFJLENBQUM7WUFDSCxNQUFNLENBQUMsSUFBSSxDQUFDLHNDQUFzQyxFQUFFO2dCQUNsRCxhQUFhO2dCQUNiLElBQUk7Z0JBQ0osSUFBSTthQUNMLENBQUMsQ0FBQztZQUVILE1BQU0sVUFBVSxHQUFHLE1BQU0sSUFBSSxDQUFDLE1BQU0sQ0FBQyxJQUFJLENBQUMsUUFBUSxDQUFDO2dCQUNqRCxLQUFLLEVBQUU7b0JBQ0wsSUFBSSxFQUFFLFdBQVc7b0JBQ2pCLGdCQUFnQixFQUFFO3dCQUNoQixxQkFBcUIsRUFBRTs0QkFDckIsR0FBRyxFQUFFLGFBQWE7eUJBQ25CO3FCQUNGO2lCQUNGO2dCQUNELE9BQU8sRUFBRSxFQUFFLGdCQUFnQixFQUFFLElBQUksRUFBRTtnQkFDbkMsSUFBSTtnQkFDSixJQUFJO2dCQUNKLE9BQU8sRUFBRSxFQUFFLFNBQVMsRUFBRSxNQUFNLEVBQUU7YUFDL0IsQ0FBQyxDQUFDO1lBRUgsTUFBTSxDQUFDLElBQUksQ0FBQyxxQ0FBcUMsRUFBRTtnQkFDakQsYUFBYTtnQkFDYixLQUFLLEVBQUUsVUFBVSxDQUFDLE1BQU07YUFDekIsQ0FBQyxDQUFDO1lBRUgsT0FBTyxVQUFVLENBQUM7UUFDcEIsQ0FBQztRQUFDLE9BQU8sS0FBSyxFQUFFLENBQUM7WUFDZixNQUFNLENBQUMsS0FBSyxDQUFDLDRDQUE0QyxFQUFFO2dCQUN6RCxhQUFhO2dCQUNiLEtBQUssRUFBRSxLQUFLLFlBQVksS0FBSyxDQUFDLENBQUMsQ0FBQyxLQUFLLENBQUMsT0FBTyxDQUFDLENBQUMsQ0FBQyxNQUFNLENBQUMsS0FBSyxDQUFDO2FBQzlELENBQUMsQ0FBQztZQUNILE1BQU0sS0FBSyxDQUFDO1FBQ2QsQ0FBQztJQUNILENBQUM7SUFFRDs7Ozs7O09BTUc7SUFDSCxLQUFLLENBQUMsZ0JBQWdCLENBQUMsV0FBbUIsRUFBRSxTQUFpQjtRQUMzRCxJQUFJLENBQUM7WUFDSCxNQUFNLFNBQVMsR0FBRyxNQUFNLElBQUksQ0FBQyxNQUFNLENBQUMsSUFBSSxDQUFDLFVBQVUsQ0FBQztnQkFDbEQsS0FBSyxFQUFFLEVBQUUsRUFBRSxFQUFFLFdBQVcsRUFBRTtnQkFDMUIsT0FBTyxFQUFFLEVBQUUsZ0JBQWdCLEVBQUUsSUFBSSxFQUFFO2FBQ3BDLENBQUMsQ0FBQztZQUVILElBQUksQ0FBQyxDQUFBLFNBQVMsYUFBVCxTQUFTLHVCQUFULFNBQVMsQ0FBRSxnQkFBZ0IsQ0FBQSxFQUFFLENBQUM7Z0JBQ2pDLE9BQU8sS0FBSyxDQUFDO1lBQ2YsQ0FBQztZQUVELE9BQU8sQ0FBQyxTQUFTLENBQUMsZ0JBQWdCLENBQUMsa0JBQWtCLElBQUksRUFBRSxDQUFDLENBQUMsUUFBUSxDQUFDLFNBQVMsQ0FBQyxDQUFDO1FBQ25GLENBQUM7UUFBQyxPQUFPLEtBQUssRUFBRSxDQUFDO1lBQ2YsTUFBTSxDQUFDLEtBQUssQ0FBQyxxQ0FBcUMsRUFBRTtnQkFDbEQsV0FBVztnQkFDWCxTQUFTO2dCQUNULEtBQUssRUFBRSxLQUFLLFlBQVksS0FBSyxDQUFDLENBQUMsQ0FBQyxLQUFLLENBQUMsT0FBTyxDQUFDLENBQUMsQ0FBQyxNQUFNLENBQUMsS0FBSyxDQUFDO2FBQzlELENBQUMsQ0FBQztZQUNILE9BQU8sS0FBSyxDQUFDO1FBQ2YsQ0FBQztJQUNILENBQUM7SUFFRDs7Ozs7O09BTUc7SUFDSCxLQUFLLENBQUMsbUJBQW1CLENBQUMsV0FBbUIsRUFBRSxhQUFxQjtRQUNsRSxJQUFJLENBQUM7WUFDSCxNQUFNLFNBQVMsR0FBRyxNQUFNLElBQUksQ0FBQyxNQUFNLENBQUMsSUFBSSxDQUFDLFVBQVUsQ0FBQztnQkFDbEQsS0FBSyxFQUFFLEVBQUUsRUFBRSxFQUFFLFdBQVcsRUFBRTtnQkFDMUIsT0FBTyxFQUFFLEVBQUUsZ0JBQWdCLEVBQUUsSUFBSSxFQUFFO2FBQ3BDLENBQUMsQ0FBQztZQUVILElBQUksQ0FBQyxDQUFBLFNBQVMsYUFBVCxTQUFTLHVCQUFULFNBQVMsQ0FBRSxnQkFBZ0IsQ0FBQSxFQUFFLENBQUM7Z0JBQ2pDLE9BQU8sS0FBSyxDQUFDO1lBQ2YsQ0FBQztZQUVELE9BQU8sQ0FBQyxTQUFTLENBQUMsZ0JBQWdCLENBQUMscUJBQXFCLElBQUksRUFBRSxDQUFDLENBQUMsUUFBUSxDQUFDLGFBQWEsQ0FBQyxDQUFDO1FBQzFGLENBQUM7UUFBQyxPQUFPLEtBQUssRUFBRSxDQUFDO1lBQ2YsTUFBTSxDQUFDLEtBQUssQ0FBQyx3Q0FBd0MsRUFBRTtnQkFDckQsV0FBVztnQkFDWCxhQUFhO2dCQUNiLEtBQUssRUFBRSxLQUFLLFlBQVksS0FBSyxDQUFDLENBQUMsQ0FBQyxLQUFLLENBQUMsT0FBTyxDQUFDLENBQUMsQ0FBQyxNQUFNLENBQUMsS0FBSyxDQUFDO2FBQzlELENBQUMsQ0FBQztZQUNILE9BQU8sS0FBSyxDQUFDO1FBQ2YsQ0FBQztJQUNILENBQUM7SUFFRDs7Ozs7OztPQU9HO0lBQ0ssMEJBQTBCLENBQ2hDLFdBQW1CLEVBQ25CLE9BQVksRUFDWixjQUFvQjs7UUFFcEIsT0FBTztZQUNMLFdBQVcsRUFBRSxXQUFXLENBQUMsUUFBUSxFQUFFO1lBQ25DLHFCQUFxQixFQUFFLEtBQUssQ0FBQyxPQUFPLENBQUMsT0FBTyxDQUFDLHFCQUFxQixDQUFDO2dCQUNqRSxDQUFDLENBQUMsT0FBTyxDQUFDLHFCQUFxQjtnQkFDL0IsQ0FBQyxDQUFDLEVBQUU7WUFDTixrQkFBa0IsRUFBRSxLQUFLLENBQUMsT0FBTyxDQUFDLE9BQU8sQ0FBQyxrQkFBa0IsQ0FBQztnQkFDM0QsQ0FBQyxDQUFDLE9BQU8sQ0FBQyxrQkFBa0I7Z0JBQzVCLENBQUMsQ0FBQyxFQUFFO1lBQ04sWUFBWSxFQUFFLGNBQWMsYUFBZCxjQUFjLHVCQUFkLGNBQWMsQ0FBRSxZQUFZO1lBQzFDLFdBQVcsRUFBRSxjQUFjLGFBQWQsY0FBYyx1QkFBZCxjQUFjLENBQUUsV0FBVztZQUN4QyxXQUFXLEVBQUUsY0FBYyxhQUFkLGNBQWMsdUJBQWQsY0FBYyxDQUFFLFdBQVc7WUFDeEMsUUFBUSxFQUFFLGNBQWMsYUFBZCxjQUFjLHVCQUFkLGNBQWMsQ0FBRSxRQUFRO1lBQ2xDLFNBQVMsRUFBRSxDQUFBLGNBQWMsYUFBZCxjQUFjLHVCQUFkLGNBQWMsQ0FBRSxTQUFTLE1BQUssS0FBSztZQUM5QyxTQUFTLEVBQUUsQ0FBQSxNQUFBLE9BQU8sQ0FBQyxTQUFTLDBDQUFFLFdBQVcsRUFBRSxLQUFJLElBQUksSUFBSSxFQUFFLENBQUMsV0FBVyxFQUFFO1lBQ3ZFLFNBQVMsRUFBRSxDQUFBLE1BQUEsT0FBTyxDQUFDLFNBQVMsMENBQUUsV0FBVyxFQUFFLEtBQUksSUFBSSxJQUFJLEVBQUUsQ0FBQyxXQUFXLEVBQUU7U0FDeEUsQ0FBQztJQUNKLENBQUM7Q0FDRjtBQTVYRCw0REE0WEMiLCJzb3VyY2VzQ29udGVudCI6WyIvKipcbiAqIFRoZXJhcGlzdCBTZXJ2aWNlcyBTZXJ2aWNlXG4gKiBQcm92aWRlcyBDUlVEIG9wZXJhdGlvbnMgZm9yIHRoZXJhcGlzdCBjb25zdWx0YXRpb24gc2VydmljZXMgdXNpbmcgUHJpc21hIE9STVxuICogTWFwcyBjb25zdWx0YXRpb24gc2VydmljZXMgdG8gVGhlcmFwaXN0UHJvZmlsZSBmaWVsZHMgKHNlc3Npb25MZW5ndGhzT2ZmZXJlZCwgYWNjZXB0ZWRJbnN1cmFuY2VzLCBldGMuKVxuICogXG4gKiBSZXBsYWNlcyBEeW5hbW9EQiBjb25zdWx0YXRpb24tc2VydmljZXMgb3BlcmF0aW9ucyB3aXRoIFByaXNtYVxuICovXG5cbmltcG9ydCB7IFByaXNtYUNsaWVudCB9IGZyb20gJ0BwcmlzbWEvY2xpZW50JztcbmltcG9ydCB7IExvZ2dlciB9IGZyb20gJ0Avc2hhcmVkL2xvZ2dlcic7XG5cbmNvbnN0IGxvZ2dlciA9IG5ldyBMb2dnZXIoJ1RoZXJhcGlzdFNlcnZpY2VzU2VydmljZScpO1xuXG5leHBvcnQgaW50ZXJmYWNlIENyZWF0ZVRoZXJhcGlzdFNlcnZpY2VJbnB1dCB7XG4gIHRoZXJhcGlzdElkOiBudW1iZXI7XG4gIHNlc3Npb25MZW5ndGhzT2ZmZXJlZD86IG51bWJlcltdO1xuICBhY2NlcHRlZEluc3VyYW5jZXM/OiBzdHJpbmdbXTtcbiAgcHJpY2VQZXJIb3VyPzogbnVtYmVyO1xuICBkaXNwbGF5TmFtZT86IHN0cmluZztcbiAgZGVzY3JpcHRpb24/OiBzdHJpbmc7XG4gIGljb25QYXRoPzogc3RyaW5nO1xuICBpc0VuYWJsZWQ/OiBib29sZWFuO1xufVxuXG5leHBvcnQgaW50ZXJmYWNlIFVwZGF0ZVRoZXJhcGlzdFNlcnZpY2VJbnB1dCB7XG4gIHNlc3Npb25MZW5ndGhzT2ZmZXJlZD86IG51bWJlcltdO1xuICBhY2NlcHRlZEluc3VyYW5jZXM/OiBzdHJpbmdbXTtcbiAgcHJpY2VQZXJIb3VyPzogbnVtYmVyO1xuICBkaXNwbGF5TmFtZT86IHN0cmluZztcbiAgZGVzY3JpcHRpb24/OiBzdHJpbmc7XG4gIGljb25QYXRoPzogc3RyaW5nO1xuICBpc0VuYWJsZWQ/OiBib29sZWFuO1xufVxuXG5leHBvcnQgaW50ZXJmYWNlIFRoZXJhcGlzdFNlcnZpY2VSZXNwb25zZSB7XG4gIHRoZXJhcGlzdElkOiBzdHJpbmc7XG4gIHNlc3Npb25MZW5ndGhzT2ZmZXJlZDogbnVtYmVyW107XG4gIGFjY2VwdGVkSW5zdXJhbmNlczogc3RyaW5nW107XG4gIHByaWNlUGVySG91cj86IG51bWJlcjtcbiAgZGlzcGxheU5hbWU/OiBzdHJpbmc7XG4gIGRlc2NyaXB0aW9uPzogc3RyaW5nO1xuICBpY29uUGF0aD86IHN0cmluZztcbiAgaXNFbmFibGVkOiBib29sZWFuO1xuICBjcmVhdGVkQXQ6IHN0cmluZztcbiAgdXBkYXRlZEF0OiBzdHJpbmc7XG59XG5cbmV4cG9ydCBjbGFzcyBUaGVyYXBpc3RTZXJ2aWNlc1NlcnZpY2Uge1xuICBjb25zdHJ1Y3Rvcihwcml2YXRlIHByaXNtYTogUHJpc21hQ2xpZW50KSB7fVxuXG4gIC8qKlxuICAgKiBDcmVhdGUgb3IgdXBkYXRlIHRoZXJhcGlzdCBzZXJ2aWNlc1xuICAgKiBNYXBzIHRvIFRoZXJhcGlzdFByb2ZpbGUgZmllbGRzIGZvciBzZXNzaW9uIGxlbmd0aHMgYW5kIGFjY2VwdGVkIGluc3VyYW5jZXNcbiAgICogXG4gICAqIEBwYXJhbSBkYXRhIC0gU2VydmljZSBjcmVhdGlvbiBkYXRhXG4gICAqIEByZXR1cm5zIFVwZGF0ZWQgdGhlcmFwaXN0IHByb2ZpbGUgd2l0aCBzZXJ2aWNlIGluZm9ybWF0aW9uXG4gICAqL1xuICBhc3luYyBjcmVhdGVPclVwZGF0ZVRoZXJhcGlzdFNlcnZpY2UoXG4gICAgZGF0YTogQ3JlYXRlVGhlcmFwaXN0U2VydmljZUlucHV0XG4gICk6IFByb21pc2U8VGhlcmFwaXN0U2VydmljZVJlc3BvbnNlPiB7XG4gICAgdHJ5IHtcbiAgICAgIGxvZ2dlci5pbmZvKCdDcmVhdGluZy91cGRhdGluZyB0aGVyYXBpc3Qgc2VydmljZScsIHtcbiAgICAgICAgdGhlcmFwaXN0SWQ6IGRhdGEudGhlcmFwaXN0SWQsXG4gICAgICAgIHNlc3Npb25MZW5ndGhzOiBkYXRhLnNlc3Npb25MZW5ndGhzT2ZmZXJlZD8ubGVuZ3RoLFxuICAgICAgICBpbnN1cmFuY2VzOiBkYXRhLmFjY2VwdGVkSW5zdXJhbmNlcz8ubGVuZ3RoLFxuICAgICAgfSk7XG5cbiAgICAgIC8vIEdldCB0aGUgdGhlcmFwaXN0IHRvIHZlcmlmeSBleGlzdGVuY2VcbiAgICAgIGNvbnN0IHRoZXJhcGlzdCA9IGF3YWl0IHRoaXMucHJpc21hLnVzZXIuZmluZFVuaXF1ZSh7XG4gICAgICAgIHdoZXJlOiB7IGlkOiBkYXRhLnRoZXJhcGlzdElkIH0sXG4gICAgICAgIGluY2x1ZGU6IHsgdGhlcmFwaXN0UHJvZmlsZTogdHJ1ZSB9LFxuICAgICAgfSk7XG5cbiAgICAgIGlmICghdGhlcmFwaXN0KSB7XG4gICAgICAgIHRocm93IG5ldyBFcnJvcihgVGhlcmFwaXN0ICR7ZGF0YS50aGVyYXBpc3RJZH0gbm90IGZvdW5kYCk7XG4gICAgICB9XG5cbiAgICAgIGlmICh0aGVyYXBpc3Qucm9sZSAhPT0gJ3RoZXJhcGlzdCcpIHtcbiAgICAgICAgdGhyb3cgbmV3IEVycm9yKGBVc2VyICR7ZGF0YS50aGVyYXBpc3RJZH0gaXMgbm90IGEgdGhlcmFwaXN0YCk7XG4gICAgICB9XG5cbiAgICAgIC8vIFVwZGF0ZSB0aGVyYXBpc3QgcHJvZmlsZSB3aXRoIHNlcnZpY2UgaW5mb3JtYXRpb25cbiAgICAgIGNvbnN0IHVwZGF0ZWRQcm9maWxlID0gYXdhaXQgdGhpcy5wcmlzbWEudGhlcmFwaXN0UHJvZmlsZS51cGRhdGUoe1xuICAgICAgICB3aGVyZTogeyB1c2VySWQ6IGRhdGEudGhlcmFwaXN0SWQgfSxcbiAgICAgICAgZGF0YToge1xuICAgICAgICAgIHNlc3Npb25MZW5ndGhzT2ZmZXJlZDogZGF0YS5zZXNzaW9uTGVuZ3Roc09mZmVyZWQgfHwgW10sXG4gICAgICAgICAgYWNjZXB0ZWRJbnN1cmFuY2VzOiBkYXRhLmFjY2VwdGVkSW5zdXJhbmNlcyB8fCBbXSxcbiAgICAgICAgfSxcbiAgICAgIH0pO1xuXG4gICAgICBsb2dnZXIuaW5mbygnVGhlcmFwaXN0IHNlcnZpY2UgY3JlYXRlZC91cGRhdGVkIHN1Y2Nlc3NmdWxseScsIHtcbiAgICAgICAgdGhlcmFwaXN0SWQ6IGRhdGEudGhlcmFwaXN0SWQsXG4gICAgICB9KTtcblxuICAgICAgcmV0dXJuIHRoaXMudHJhbnNmb3JtVG9TZXJ2aWNlUmVzcG9uc2UoZGF0YS50aGVyYXBpc3RJZCwgdXBkYXRlZFByb2ZpbGUsIGRhdGEpO1xuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBsb2dnZXIuZXJyb3IoJ0Vycm9yIGNyZWF0aW5nL3VwZGF0aW5nIHRoZXJhcGlzdCBzZXJ2aWNlJywge1xuICAgICAgICB0aGVyYXBpc3RJZDogZGF0YS50aGVyYXBpc3RJZCxcbiAgICAgICAgZXJyb3I6IGVycm9yIGluc3RhbmNlb2YgRXJyb3IgPyBlcnJvci5tZXNzYWdlIDogU3RyaW5nKGVycm9yKSxcbiAgICAgIH0pO1xuICAgICAgdGhyb3cgZXJyb3I7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEdldCB0aGVyYXBpc3Qgc2VydmljZXNcbiAgICogXG4gICAqIEBwYXJhbSB0aGVyYXBpc3RJZCAtIFRoZXJhcGlzdCB1c2VyIElEXG4gICAqIEByZXR1cm5zIFRoZXJhcGlzdCBzZXJ2aWNlIGluZm9ybWF0aW9uXG4gICAqL1xuICBhc3luYyBnZXRUaGVyYXBpc3RTZXJ2aWNlKHRoZXJhcGlzdElkOiBudW1iZXIpOiBQcm9taXNlPFRoZXJhcGlzdFNlcnZpY2VSZXNwb25zZT4ge1xuICAgIHRyeSB7XG4gICAgICBsb2dnZXIuaW5mbygnRmV0Y2hpbmcgdGhlcmFwaXN0IHNlcnZpY2UnLCB7IHRoZXJhcGlzdElkIH0pO1xuXG4gICAgICBjb25zdCB0aGVyYXBpc3QgPSBhd2FpdCB0aGlzLnByaXNtYS51c2VyLmZpbmRVbmlxdWUoe1xuICAgICAgICB3aGVyZTogeyBpZDogdGhlcmFwaXN0SWQgfSxcbiAgICAgICAgaW5jbHVkZTogeyB0aGVyYXBpc3RQcm9maWxlOiB0cnVlIH0sXG4gICAgICB9KTtcblxuICAgICAgaWYgKCF0aGVyYXBpc3QpIHtcbiAgICAgICAgdGhyb3cgbmV3IEVycm9yKGBUaGVyYXBpc3QgJHt0aGVyYXBpc3RJZH0gbm90IGZvdW5kYCk7XG4gICAgICB9XG5cbiAgICAgIGlmICh0aGVyYXBpc3Qucm9sZSAhPT0gJ3RoZXJhcGlzdCcpIHtcbiAgICAgICAgdGhyb3cgbmV3IEVycm9yKGBVc2VyICR7dGhlcmFwaXN0SWR9IGlzIG5vdCBhIHRoZXJhcGlzdGApO1xuICAgICAgfVxuXG4gICAgICBjb25zdCBwcm9maWxlID0gdGhlcmFwaXN0LnRoZXJhcGlzdFByb2ZpbGU7XG4gICAgICBpZiAoIXByb2ZpbGUpIHtcbiAgICAgICAgdGhyb3cgbmV3IEVycm9yKGBUaGVyYXBpc3QgcHJvZmlsZSBub3QgZm91bmQgZm9yICR7dGhlcmFwaXN0SWR9YCk7XG4gICAgICB9XG5cbiAgICAgIHJldHVybiB0aGlzLnRyYW5zZm9ybVRvU2VydmljZVJlc3BvbnNlKHRoZXJhcGlzdElkLCBwcm9maWxlKTtcbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgbG9nZ2VyLmVycm9yKCdFcnJvciBmZXRjaGluZyB0aGVyYXBpc3Qgc2VydmljZScsIHtcbiAgICAgICAgdGhlcmFwaXN0SWQsXG4gICAgICAgIGVycm9yOiBlcnJvciBpbnN0YW5jZW9mIEVycm9yID8gZXJyb3IubWVzc2FnZSA6IFN0cmluZyhlcnJvciksXG4gICAgICB9KTtcbiAgICAgIHRocm93IGVycm9yO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBVcGRhdGUgdGhlcmFwaXN0IHNlcnZpY2VzXG4gICAqIFxuICAgKiBAcGFyYW0gdGhlcmFwaXN0SWQgLSBUaGVyYXBpc3QgdXNlciBJRFxuICAgKiBAcGFyYW0gZGF0YSAtIFVwZGF0ZSBkYXRhXG4gICAqIEByZXR1cm5zIFVwZGF0ZWQgdGhlcmFwaXN0IHNlcnZpY2UgaW5mb3JtYXRpb25cbiAgICovXG4gIGFzeW5jIHVwZGF0ZVRoZXJhcGlzdFNlcnZpY2UoXG4gICAgdGhlcmFwaXN0SWQ6IG51bWJlcixcbiAgICBkYXRhOiBVcGRhdGVUaGVyYXBpc3RTZXJ2aWNlSW5wdXRcbiAgKTogUHJvbWlzZTxUaGVyYXBpc3RTZXJ2aWNlUmVzcG9uc2U+IHtcbiAgICB0cnkge1xuICAgICAgbG9nZ2VyLmluZm8oJ1VwZGF0aW5nIHRoZXJhcGlzdCBzZXJ2aWNlJywge1xuICAgICAgICB0aGVyYXBpc3RJZCxcbiAgICAgICAgZmllbGRzVG9VcGRhdGU6IE9iamVjdC5rZXlzKGRhdGEpLFxuICAgICAgfSk7XG5cbiAgICAgIC8vIFZlcmlmeSB0aGVyYXBpc3QgZXhpc3RzXG4gICAgICBjb25zdCB0aGVyYXBpc3QgPSBhd2FpdCB0aGlzLnByaXNtYS51c2VyLmZpbmRVbmlxdWUoe1xuICAgICAgICB3aGVyZTogeyBpZDogdGhlcmFwaXN0SWQgfSxcbiAgICAgICAgaW5jbHVkZTogeyB0aGVyYXBpc3RQcm9maWxlOiB0cnVlIH0sXG4gICAgICB9KTtcblxuICAgICAgaWYgKCF0aGVyYXBpc3QpIHtcbiAgICAgICAgdGhyb3cgbmV3IEVycm9yKGBUaGVyYXBpc3QgJHt0aGVyYXBpc3RJZH0gbm90IGZvdW5kYCk7XG4gICAgICB9XG5cbiAgICAgIGlmICh0aGVyYXBpc3Qucm9sZSAhPT0gJ3RoZXJhcGlzdCcpIHtcbiAgICAgICAgdGhyb3cgbmV3IEVycm9yKGBVc2VyICR7dGhlcmFwaXN0SWR9IGlzIG5vdCBhIHRoZXJhcGlzdGApO1xuICAgICAgfVxuXG4gICAgICAvLyBCdWlsZCB1cGRhdGUgZGF0YVxuICAgICAgY29uc3QgdXBkYXRlRGF0YTogYW55ID0ge307XG5cbiAgICAgIGlmIChkYXRhLnNlc3Npb25MZW5ndGhzT2ZmZXJlZCAhPT0gdW5kZWZpbmVkKSB7XG4gICAgICAgIHVwZGF0ZURhdGEuc2Vzc2lvbkxlbmd0aHNPZmZlcmVkID0gZGF0YS5zZXNzaW9uTGVuZ3Roc09mZmVyZWQ7XG4gICAgICB9XG5cbiAgICAgIGlmIChkYXRhLmFjY2VwdGVkSW5zdXJhbmNlcyAhPT0gdW5kZWZpbmVkKSB7XG4gICAgICAgIHVwZGF0ZURhdGEuYWNjZXB0ZWRJbnN1cmFuY2VzID0gZGF0YS5hY2NlcHRlZEluc3VyYW5jZXM7XG4gICAgICB9XG5cbiAgICAgIC8vIFVwZGF0ZSB0aGVyYXBpc3QgcHJvZmlsZVxuICAgICAgY29uc3QgdXBkYXRlZFByb2ZpbGUgPSBhd2FpdCB0aGlzLnByaXNtYS50aGVyYXBpc3RQcm9maWxlLnVwZGF0ZSh7XG4gICAgICAgIHdoZXJlOiB7IHVzZXJJZDogdGhlcmFwaXN0SWQgfSxcbiAgICAgICAgZGF0YTogdXBkYXRlRGF0YSxcbiAgICAgIH0pO1xuXG4gICAgICBsb2dnZXIuaW5mbygnVGhlcmFwaXN0IHNlcnZpY2UgdXBkYXRlZCBzdWNjZXNzZnVsbHknLCB7IHRoZXJhcGlzdElkIH0pO1xuXG4gICAgICByZXR1cm4gdGhpcy50cmFuc2Zvcm1Ub1NlcnZpY2VSZXNwb25zZSh0aGVyYXBpc3RJZCwgdXBkYXRlZFByb2ZpbGUsIGRhdGEpO1xuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBsb2dnZXIuZXJyb3IoJ0Vycm9yIHVwZGF0aW5nIHRoZXJhcGlzdCBzZXJ2aWNlJywge1xuICAgICAgICB0aGVyYXBpc3RJZCxcbiAgICAgICAgZXJyb3I6IGVycm9yIGluc3RhbmNlb2YgRXJyb3IgPyBlcnJvci5tZXNzYWdlIDogU3RyaW5nKGVycm9yKSxcbiAgICAgIH0pO1xuICAgICAgdGhyb3cgZXJyb3I7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIERlbGV0ZSB0aGVyYXBpc3Qgc2VydmljZXMgKGNsZWFyIHNlcnZpY2UgaW5mb3JtYXRpb24pXG4gICAqIFxuICAgKiBAcGFyYW0gdGhlcmFwaXN0SWQgLSBUaGVyYXBpc3QgdXNlciBJRFxuICAgKi9cbiAgYXN5bmMgZGVsZXRlVGhlcmFwaXN0U2VydmljZSh0aGVyYXBpc3RJZDogbnVtYmVyKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgdHJ5IHtcbiAgICAgIGxvZ2dlci5pbmZvKCdEZWxldGluZyB0aGVyYXBpc3Qgc2VydmljZScsIHsgdGhlcmFwaXN0SWQgfSk7XG5cbiAgICAgIC8vIFZlcmlmeSB0aGVyYXBpc3QgZXhpc3RzXG4gICAgICBjb25zdCB0aGVyYXBpc3QgPSBhd2FpdCB0aGlzLnByaXNtYS51c2VyLmZpbmRVbmlxdWUoe1xuICAgICAgICB3aGVyZTogeyBpZDogdGhlcmFwaXN0SWQgfSxcbiAgICAgIH0pO1xuXG4gICAgICBpZiAoIXRoZXJhcGlzdCkge1xuICAgICAgICB0aHJvdyBuZXcgRXJyb3IoYFRoZXJhcGlzdCAke3RoZXJhcGlzdElkfSBub3QgZm91bmRgKTtcbiAgICAgIH1cblxuICAgICAgLy8gQ2xlYXIgc2VydmljZSBpbmZvcm1hdGlvblxuICAgICAgYXdhaXQgdGhpcy5wcmlzbWEudGhlcmFwaXN0UHJvZmlsZS51cGRhdGUoe1xuICAgICAgICB3aGVyZTogeyB1c2VySWQ6IHRoZXJhcGlzdElkIH0sXG4gICAgICAgIGRhdGE6IHtcbiAgICAgICAgICBzZXNzaW9uTGVuZ3Roc09mZmVyZWQ6IFtdLFxuICAgICAgICAgIGFjY2VwdGVkSW5zdXJhbmNlczogW10sXG4gICAgICAgIH0sXG4gICAgICB9KTtcblxuICAgICAgbG9nZ2VyLmluZm8oJ1RoZXJhcGlzdCBzZXJ2aWNlIGRlbGV0ZWQgc3VjY2Vzc2Z1bGx5JywgeyB0aGVyYXBpc3RJZCB9KTtcbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgbG9nZ2VyLmVycm9yKCdFcnJvciBkZWxldGluZyB0aGVyYXBpc3Qgc2VydmljZScsIHtcbiAgICAgICAgdGhlcmFwaXN0SWQsXG4gICAgICAgIGVycm9yOiBlcnJvciBpbnN0YW5jZW9mIEVycm9yID8gZXJyb3IubWVzc2FnZSA6IFN0cmluZyhlcnJvciksXG4gICAgICB9KTtcbiAgICAgIHRocm93IGVycm9yO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBMaXN0IHRoZXJhcGlzdHMgYnkgYWNjZXB0ZWQgaW5zdXJhbmNlXG4gICAqIFxuICAgKiBAcGFyYW0gaW5zdXJhbmNlIC0gSW5zdXJhbmNlIHByb3ZpZGVyIG5hbWVcbiAgICogQHBhcmFtIHNraXAgLSBOdW1iZXIgb2YgcmVjb3JkcyB0byBza2lwXG4gICAqIEBwYXJhbSB0YWtlIC0gTnVtYmVyIG9mIHJlY29yZHMgdG8gdGFrZVxuICAgKiBAcmV0dXJucyBBcnJheSBvZiB0aGVyYXBpc3RzIGFjY2VwdGluZyB0aGUgaW5zdXJhbmNlXG4gICAqL1xuICBhc3luYyBsaXN0VGhlcmFwaXN0c0J5SW5zdXJhbmNlKFxuICAgIGluc3VyYW5jZTogc3RyaW5nLFxuICAgIHNraXA6IG51bWJlciA9IDAsXG4gICAgdGFrZTogbnVtYmVyID0gMjBcbiAgKTogUHJvbWlzZTxhbnlbXT4ge1xuICAgIHRyeSB7XG4gICAgICBsb2dnZXIuaW5mbygnTGlzdGluZyB0aGVyYXBpc3RzIGJ5IGluc3VyYW5jZScsIHtcbiAgICAgICAgaW5zdXJhbmNlLFxuICAgICAgICBza2lwLFxuICAgICAgICB0YWtlLFxuICAgICAgfSk7XG5cbiAgICAgIGNvbnN0IHRoZXJhcGlzdHMgPSBhd2FpdCB0aGlzLnByaXNtYS51c2VyLmZpbmRNYW55KHtcbiAgICAgICAgd2hlcmU6IHtcbiAgICAgICAgICByb2xlOiAndGhlcmFwaXN0JyxcbiAgICAgICAgICB0aGVyYXBpc3RQcm9maWxlOiB7XG4gICAgICAgICAgICBhY2NlcHRlZEluc3VyYW5jZXM6IHtcbiAgICAgICAgICAgICAgaGFzOiBpbnN1cmFuY2UsXG4gICAgICAgICAgICB9LFxuICAgICAgICAgIH0sXG4gICAgICAgIH0sXG4gICAgICAgIGluY2x1ZGU6IHsgdGhlcmFwaXN0UHJvZmlsZTogdHJ1ZSB9LFxuICAgICAgICBza2lwLFxuICAgICAgICB0YWtlLFxuICAgICAgICBvcmRlckJ5OiB7IGNyZWF0ZWRBdDogJ2Rlc2MnIH0sXG4gICAgICB9KTtcblxuICAgICAgbG9nZ2VyLmluZm8oJ1RoZXJhcGlzdHMgbGlzdGVkIGJ5IGluc3VyYW5jZScsIHtcbiAgICAgICAgaW5zdXJhbmNlLFxuICAgICAgICBjb3VudDogdGhlcmFwaXN0cy5sZW5ndGgsXG4gICAgICB9KTtcblxuICAgICAgcmV0dXJuIHRoZXJhcGlzdHM7XG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIGxvZ2dlci5lcnJvcignRXJyb3IgbGlzdGluZyB0aGVyYXBpc3RzIGJ5IGluc3VyYW5jZScsIHtcbiAgICAgICAgaW5zdXJhbmNlLFxuICAgICAgICBlcnJvcjogZXJyb3IgaW5zdGFuY2VvZiBFcnJvciA/IGVycm9yLm1lc3NhZ2UgOiBTdHJpbmcoZXJyb3IpLFxuICAgICAgfSk7XG4gICAgICB0aHJvdyBlcnJvcjtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogTGlzdCB0aGVyYXBpc3RzIGJ5IHNlc3Npb24gbGVuZ3RoXG4gICAqIFxuICAgKiBAcGFyYW0gc2Vzc2lvbkxlbmd0aCAtIFNlc3Npb24gbGVuZ3RoIGluIG1pbnV0ZXNcbiAgICogQHBhcmFtIHNraXAgLSBOdW1iZXIgb2YgcmVjb3JkcyB0byBza2lwXG4gICAqIEBwYXJhbSB0YWtlIC0gTnVtYmVyIG9mIHJlY29yZHMgdG8gdGFrZVxuICAgKiBAcmV0dXJucyBBcnJheSBvZiB0aGVyYXBpc3RzIG9mZmVyaW5nIHRoZSBzZXNzaW9uIGxlbmd0aFxuICAgKi9cbiAgYXN5bmMgbGlzdFRoZXJhcGlzdHNCeVNlc3Npb25MZW5ndGgoXG4gICAgc2Vzc2lvbkxlbmd0aDogbnVtYmVyLFxuICAgIHNraXA6IG51bWJlciA9IDAsXG4gICAgdGFrZTogbnVtYmVyID0gMjBcbiAgKTogUHJvbWlzZTxhbnlbXT4ge1xuICAgIHRyeSB7XG4gICAgICBsb2dnZXIuaW5mbygnTGlzdGluZyB0aGVyYXBpc3RzIGJ5IHNlc3Npb24gbGVuZ3RoJywge1xuICAgICAgICBzZXNzaW9uTGVuZ3RoLFxuICAgICAgICBza2lwLFxuICAgICAgICB0YWtlLFxuICAgICAgfSk7XG5cbiAgICAgIGNvbnN0IHRoZXJhcGlzdHMgPSBhd2FpdCB0aGlzLnByaXNtYS51c2VyLmZpbmRNYW55KHtcbiAgICAgICAgd2hlcmU6IHtcbiAgICAgICAgICByb2xlOiAndGhlcmFwaXN0JyxcbiAgICAgICAgICB0aGVyYXBpc3RQcm9maWxlOiB7XG4gICAgICAgICAgICBzZXNzaW9uTGVuZ3Roc09mZmVyZWQ6IHtcbiAgICAgICAgICAgICAgaGFzOiBzZXNzaW9uTGVuZ3RoLFxuICAgICAgICAgICAgfSxcbiAgICAgICAgICB9LFxuICAgICAgICB9LFxuICAgICAgICBpbmNsdWRlOiB7IHRoZXJhcGlzdFByb2ZpbGU6IHRydWUgfSxcbiAgICAgICAgc2tpcCxcbiAgICAgICAgdGFrZSxcbiAgICAgICAgb3JkZXJCeTogeyBjcmVhdGVkQXQ6ICdkZXNjJyB9LFxuICAgICAgfSk7XG5cbiAgICAgIGxvZ2dlci5pbmZvKCdUaGVyYXBpc3RzIGxpc3RlZCBieSBzZXNzaW9uIGxlbmd0aCcsIHtcbiAgICAgICAgc2Vzc2lvbkxlbmd0aCxcbiAgICAgICAgY291bnQ6IHRoZXJhcGlzdHMubGVuZ3RoLFxuICAgICAgfSk7XG5cbiAgICAgIHJldHVybiB0aGVyYXBpc3RzO1xuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBsb2dnZXIuZXJyb3IoJ0Vycm9yIGxpc3RpbmcgdGhlcmFwaXN0cyBieSBzZXNzaW9uIGxlbmd0aCcsIHtcbiAgICAgICAgc2Vzc2lvbkxlbmd0aCxcbiAgICAgICAgZXJyb3I6IGVycm9yIGluc3RhbmNlb2YgRXJyb3IgPyBlcnJvci5tZXNzYWdlIDogU3RyaW5nKGVycm9yKSxcbiAgICAgIH0pO1xuICAgICAgdGhyb3cgZXJyb3I7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIENoZWNrIGlmIHRoZXJhcGlzdCBhY2NlcHRzIGluc3VyYW5jZVxuICAgKiBcbiAgICogQHBhcmFtIHRoZXJhcGlzdElkIC0gVGhlcmFwaXN0IHVzZXIgSURcbiAgICogQHBhcmFtIGluc3VyYW5jZSAtIEluc3VyYW5jZSBwcm92aWRlciBuYW1lXG4gICAqIEByZXR1cm5zIHRydWUgaWYgdGhlcmFwaXN0IGFjY2VwdHMgdGhlIGluc3VyYW5jZVxuICAgKi9cbiAgYXN5bmMgYWNjZXB0c0luc3VyYW5jZSh0aGVyYXBpc3RJZDogbnVtYmVyLCBpbnN1cmFuY2U6IHN0cmluZyk6IFByb21pc2U8Ym9vbGVhbj4ge1xuICAgIHRyeSB7XG4gICAgICBjb25zdCB0aGVyYXBpc3QgPSBhd2FpdCB0aGlzLnByaXNtYS51c2VyLmZpbmRVbmlxdWUoe1xuICAgICAgICB3aGVyZTogeyBpZDogdGhlcmFwaXN0SWQgfSxcbiAgICAgICAgaW5jbHVkZTogeyB0aGVyYXBpc3RQcm9maWxlOiB0cnVlIH0sXG4gICAgICB9KTtcblxuICAgICAgaWYgKCF0aGVyYXBpc3Q/LnRoZXJhcGlzdFByb2ZpbGUpIHtcbiAgICAgICAgcmV0dXJuIGZhbHNlO1xuICAgICAgfVxuXG4gICAgICByZXR1cm4gKHRoZXJhcGlzdC50aGVyYXBpc3RQcm9maWxlLmFjY2VwdGVkSW5zdXJhbmNlcyB8fCBbXSkuaW5jbHVkZXMoaW5zdXJhbmNlKTtcbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgbG9nZ2VyLmVycm9yKCdFcnJvciBjaGVja2luZyBpbnN1cmFuY2UgYWNjZXB0YW5jZScsIHtcbiAgICAgICAgdGhlcmFwaXN0SWQsXG4gICAgICAgIGluc3VyYW5jZSxcbiAgICAgICAgZXJyb3I6IGVycm9yIGluc3RhbmNlb2YgRXJyb3IgPyBlcnJvci5tZXNzYWdlIDogU3RyaW5nKGVycm9yKSxcbiAgICAgIH0pO1xuICAgICAgcmV0dXJuIGZhbHNlO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBDaGVjayBpZiB0aGVyYXBpc3Qgb2ZmZXJzIHNlc3Npb24gbGVuZ3RoXG4gICAqIFxuICAgKiBAcGFyYW0gdGhlcmFwaXN0SWQgLSBUaGVyYXBpc3QgdXNlciBJRFxuICAgKiBAcGFyYW0gc2Vzc2lvbkxlbmd0aCAtIFNlc3Npb24gbGVuZ3RoIGluIG1pbnV0ZXNcbiAgICogQHJldHVybnMgdHJ1ZSBpZiB0aGVyYXBpc3Qgb2ZmZXJzIHRoZSBzZXNzaW9uIGxlbmd0aFxuICAgKi9cbiAgYXN5bmMgb2ZmZXJzU2Vzc2lvbkxlbmd0aCh0aGVyYXBpc3RJZDogbnVtYmVyLCBzZXNzaW9uTGVuZ3RoOiBudW1iZXIpOiBQcm9taXNlPGJvb2xlYW4+IHtcbiAgICB0cnkge1xuICAgICAgY29uc3QgdGhlcmFwaXN0ID0gYXdhaXQgdGhpcy5wcmlzbWEudXNlci5maW5kVW5pcXVlKHtcbiAgICAgICAgd2hlcmU6IHsgaWQ6IHRoZXJhcGlzdElkIH0sXG4gICAgICAgIGluY2x1ZGU6IHsgdGhlcmFwaXN0UHJvZmlsZTogdHJ1ZSB9LFxuICAgICAgfSk7XG5cbiAgICAgIGlmICghdGhlcmFwaXN0Py50aGVyYXBpc3RQcm9maWxlKSB7XG4gICAgICAgIHJldHVybiBmYWxzZTtcbiAgICAgIH1cblxuICAgICAgcmV0dXJuICh0aGVyYXBpc3QudGhlcmFwaXN0UHJvZmlsZS5zZXNzaW9uTGVuZ3Roc09mZmVyZWQgfHwgW10pLmluY2x1ZGVzKHNlc3Npb25MZW5ndGgpO1xuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBsb2dnZXIuZXJyb3IoJ0Vycm9yIGNoZWNraW5nIHNlc3Npb24gbGVuZ3RoIG9mZmVyaW5nJywge1xuICAgICAgICB0aGVyYXBpc3RJZCxcbiAgICAgICAgc2Vzc2lvbkxlbmd0aCxcbiAgICAgICAgZXJyb3I6IGVycm9yIGluc3RhbmNlb2YgRXJyb3IgPyBlcnJvci5tZXNzYWdlIDogU3RyaW5nKGVycm9yKSxcbiAgICAgIH0pO1xuICAgICAgcmV0dXJuIGZhbHNlO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBUcmFuc2Zvcm0gdGhlcmFwaXN0IHByb2ZpbGUgdG8gc2VydmljZSByZXNwb25zZSBmb3JtYXRcbiAgICogXG4gICAqIEBwYXJhbSB0aGVyYXBpc3RJZCAtIFRoZXJhcGlzdCB1c2VyIElEXG4gICAqIEBwYXJhbSBwcm9maWxlIC0gVGhlcmFwaXN0UHJvZmlsZSByZWNvcmRcbiAgICogQHBhcmFtIGFkZGl0aW9uYWxEYXRhIC0gQWRkaXRpb25hbCBzZXJ2aWNlIGRhdGFcbiAgICogQHJldHVybnMgU2VydmljZSByZXNwb25zZSBpbiBBUEkgZm9ybWF0XG4gICAqL1xuICBwcml2YXRlIHRyYW5zZm9ybVRvU2VydmljZVJlc3BvbnNlKFxuICAgIHRoZXJhcGlzdElkOiBudW1iZXIsXG4gICAgcHJvZmlsZTogYW55LFxuICAgIGFkZGl0aW9uYWxEYXRhPzogYW55XG4gICk6IFRoZXJhcGlzdFNlcnZpY2VSZXNwb25zZSB7XG4gICAgcmV0dXJuIHtcbiAgICAgIHRoZXJhcGlzdElkOiB0aGVyYXBpc3RJZC50b1N0cmluZygpLFxuICAgICAgc2Vzc2lvbkxlbmd0aHNPZmZlcmVkOiBBcnJheS5pc0FycmF5KHByb2ZpbGUuc2Vzc2lvbkxlbmd0aHNPZmZlcmVkKVxuICAgICAgICA/IHByb2ZpbGUuc2Vzc2lvbkxlbmd0aHNPZmZlcmVkXG4gICAgICAgIDogW10sXG4gICAgICBhY2NlcHRlZEluc3VyYW5jZXM6IEFycmF5LmlzQXJyYXkocHJvZmlsZS5hY2NlcHRlZEluc3VyYW5jZXMpXG4gICAgICAgID8gcHJvZmlsZS5hY2NlcHRlZEluc3VyYW5jZXNcbiAgICAgICAgOiBbXSxcbiAgICAgIHByaWNlUGVySG91cjogYWRkaXRpb25hbERhdGE/LnByaWNlUGVySG91cixcbiAgICAgIGRpc3BsYXlOYW1lOiBhZGRpdGlvbmFsRGF0YT8uZGlzcGxheU5hbWUsXG4gICAgICBkZXNjcmlwdGlvbjogYWRkaXRpb25hbERhdGE/LmRlc2NyaXB0aW9uLFxuICAgICAgaWNvblBhdGg6IGFkZGl0aW9uYWxEYXRhPy5pY29uUGF0aCxcbiAgICAgIGlzRW5hYmxlZDogYWRkaXRpb25hbERhdGE/LmlzRW5hYmxlZCAhPT0gZmFsc2UsXG4gICAgICBjcmVhdGVkQXQ6IHByb2ZpbGUuY3JlYXRlZEF0Py50b0lTT1N0cmluZygpIHx8IG5ldyBEYXRlKCkudG9JU09TdHJpbmcoKSxcbiAgICAgIHVwZGF0ZWRBdDogcHJvZmlsZS51cGRhdGVkQXQ/LnRvSVNPU3RyaW5nKCkgfHwgbmV3IERhdGUoKS50b0lTT1N0cmluZygpLFxuICAgIH07XG4gIH1cbn1cbiJdfQ==