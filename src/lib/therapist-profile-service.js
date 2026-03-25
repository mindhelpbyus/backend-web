"use strict";
/**
 * Therapist Profile Service Layer
 * Handles all database operations for therapist profiles
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.TherapistProfileService = void 0;
class TherapistProfileService {
    constructor(prisma) {
        this.prisma = prisma;
    }
    /**
     * Create a new therapist profile
     */
    async createProfile(data) {
        var _a;
        return this.prisma.therapistProfile.create({
            data: {
                userId: data.userId,
                licenseNumber: data.licenseNumber,
                licenseState: data.licenseState,
                licenseExpiration: data.licenseExpiration,
                npi: data.npi,
                clinicalSpecialties: data.clinicalSpecialties || [],
                therapeuticModalities: data.therapeuticModalities || [],
                languagesSpoken: data.languagesSpoken || [],
                sessionLengthsOffered: data.sessionLengthsOffered || [],
                acceptedInsurances: data.acceptedInsurances || [],
                bio: data.bio,
                yearsOfExperience: data.yearsOfExperience,
                acceptingNewClients: (_a = data.acceptingNewClients) !== null && _a !== void 0 ? _a : true,
                timezone: data.timezone || 'UTC',
            },
        });
    }
    /**
     * Get therapist profile by user ID
     */
    async getProfileByUserId(userId) {
        return this.prisma.therapistProfile.findUnique({
            where: { userId },
        });
    }
    /**
     * Get therapist profile by ID
     */
    async getProfileById(id) {
        return this.prisma.therapistProfile.findUnique({
            where: { userId: id },
        });
    }
    /**
     * Update therapist profile
     */
    async updateProfile(userId, data) {
        // Extract profilePhoto from data if present
        const { profilePhoto, ...profileData } = data;
        // Update user with profilePhoto if provided
        if (profilePhoto) {
            await this.prisma.user.update({
                where: { id: userId },
                data: { profilePhoto },
            });
        }
        return this.prisma.therapistProfile.update({
            where: { userId },
            data: profileData,
        });
    }
    /**
     * Delete therapist profile
     */
    async deleteProfile(userId) {
        return this.prisma.therapistProfile.delete({
            where: { userId },
        });
    }
    /**
     * Get profiles by specialty
     */
    async getProfilesBySpecialty(specialty) {
        return this.prisma.therapistProfile.findMany({
            where: {
                clinicalSpecialties: {
                    hasSome: [specialty],
                },
            },
        });
    }
    /**
     * Get profiles by language
     */
    async getProfilesByLanguage(language) {
        return this.prisma.therapistProfile.findMany({
            where: {
                languagesSpoken: {
                    hasSome: [language],
                },
            },
        });
    }
    /**
     * Get profiles accepting new clients
     */
    async getAcceptingNewClients() {
        return this.prisma.therapistProfile.findMany({
            where: {
                acceptingNewClients: true,
            },
        });
    }
    /**
     * Update accepting new clients status
     */
    async updateAcceptingNewClients(userId, accepting) {
        return this.prisma.therapistProfile.update({
            where: { userId },
            data: { acceptingNewClients: accepting },
        });
    }
    /**
     * Update weekly schedule
     */
    async updateWeeklySchedule(userId, schedule) {
        return this.prisma.therapistProfile.update({
            where: { userId },
            data: { weeklySchedule: schedule },
        });
    }
    /**
     * Get profile count
     */
    async getProfileCount() {
        return this.prisma.therapistProfile.count();
    }
    /**
     * Check if profile exists
     */
    async profileExists(userId) {
        const profile = await this.prisma.therapistProfile.findUnique({
            where: { userId },
            select: { userId: true },
        });
        return !!profile;
    }
    /**
     * Get profiles with experience range
     */
    async getProfilesByExperience(minYears, maxYears) {
        return this.prisma.therapistProfile.findMany({
            where: {
                yearsOfExperience: {
                    gte: minYears,
                    lte: maxYears,
                },
            },
        });
    }
    /**
     * Add specialty to profile
     */
    async addSpecialty(userId, specialty) {
        const profile = await this.getProfileByUserId(userId);
        if (!profile)
            throw new Error('Profile not found');
        const specialties = new Set(profile.clinicalSpecialties);
        specialties.add(specialty);
        return this.prisma.therapistProfile.update({
            where: { userId },
            data: { clinicalSpecialties: Array.from(specialties) },
        });
    }
    /**
     * Remove specialty from profile
     */
    async removeSpecialty(userId, specialty) {
        const profile = await this.getProfileByUserId(userId);
        if (!profile)
            throw new Error('Profile not found');
        const specialties = new Set(profile.clinicalSpecialties);
        specialties.delete(specialty);
        return this.prisma.therapistProfile.update({
            where: { userId },
            data: { clinicalSpecialties: Array.from(specialties) },
        });
    }
}
exports.TherapistProfileService = TherapistProfileService;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoidGhlcmFwaXN0LXByb2ZpbGUtc2VydmljZS5qcyIsInNvdXJjZVJvb3QiOiIiLCJzb3VyY2VzIjpbInRoZXJhcGlzdC1wcm9maWxlLXNlcnZpY2UudHMiXSwibmFtZXMiOltdLCJtYXBwaW5ncyI6IjtBQUFBOzs7R0FHRzs7O0FBNkNILE1BQWEsdUJBQXVCO0lBQ2xDLFlBQW9CLE1BQW9CO1FBQXBCLFdBQU0sR0FBTixNQUFNLENBQWM7SUFBRyxDQUFDO0lBRTVDOztPQUVHO0lBQ0gsS0FBSyxDQUFDLGFBQWEsQ0FDakIsSUFBaUM7O1FBRWpDLE9BQU8sSUFBSSxDQUFDLE1BQU0sQ0FBQyxnQkFBZ0IsQ0FBQyxNQUFNLENBQUM7WUFDekMsSUFBSSxFQUFFO2dCQUNKLE1BQU0sRUFBRSxJQUFJLENBQUMsTUFBTTtnQkFDbkIsYUFBYSxFQUFFLElBQUksQ0FBQyxhQUFhO2dCQUNqQyxZQUFZLEVBQUUsSUFBSSxDQUFDLFlBQVk7Z0JBQy9CLGlCQUFpQixFQUFFLElBQUksQ0FBQyxpQkFBaUI7Z0JBQ3pDLEdBQUcsRUFBRSxJQUFJLENBQUMsR0FBRztnQkFDYixtQkFBbUIsRUFBRSxJQUFJLENBQUMsbUJBQW1CLElBQUksRUFBRTtnQkFDbkQscUJBQXFCLEVBQUUsSUFBSSxDQUFDLHFCQUFxQixJQUFJLEVBQUU7Z0JBQ3ZELGVBQWUsRUFBRSxJQUFJLENBQUMsZUFBZSxJQUFJLEVBQUU7Z0JBQzNDLHFCQUFxQixFQUFFLElBQUksQ0FBQyxxQkFBcUIsSUFBSSxFQUFFO2dCQUN2RCxrQkFBa0IsRUFBRSxJQUFJLENBQUMsa0JBQWtCLElBQUksRUFBRTtnQkFDakQsR0FBRyxFQUFFLElBQUksQ0FBQyxHQUFHO2dCQUNiLGlCQUFpQixFQUFFLElBQUksQ0FBQyxpQkFBaUI7Z0JBQ3pDLG1CQUFtQixFQUFFLE1BQUEsSUFBSSxDQUFDLG1CQUFtQixtQ0FBSSxJQUFJO2dCQUNyRCxRQUFRLEVBQUUsSUFBSSxDQUFDLFFBQVEsSUFBSSxLQUFLO2FBQ2pDO1NBQ0YsQ0FBQyxDQUFDO0lBQ0wsQ0FBQztJQUVEOztPQUVHO0lBQ0gsS0FBSyxDQUFDLGtCQUFrQixDQUFDLE1BQWM7UUFDckMsT0FBTyxJQUFJLENBQUMsTUFBTSxDQUFDLGdCQUFnQixDQUFDLFVBQVUsQ0FBQztZQUM3QyxLQUFLLEVBQUUsRUFBRSxNQUFNLEVBQUU7U0FDbEIsQ0FBQyxDQUFDO0lBQ0wsQ0FBQztJQUVEOztPQUVHO0lBQ0gsS0FBSyxDQUFDLGNBQWMsQ0FBQyxFQUFVO1FBQzdCLE9BQU8sSUFBSSxDQUFDLE1BQU0sQ0FBQyxnQkFBZ0IsQ0FBQyxVQUFVLENBQUM7WUFDN0MsS0FBSyxFQUFFLEVBQUUsTUFBTSxFQUFFLEVBQUUsRUFBRTtTQUN0QixDQUFDLENBQUM7SUFDTCxDQUFDO0lBRUQ7O09BRUc7SUFDSCxLQUFLLENBQUMsYUFBYSxDQUNqQixNQUFjLEVBQ2QsSUFBaUM7UUFFakMsNENBQTRDO1FBQzVDLE1BQU0sRUFBRSxZQUFZLEVBQUUsR0FBRyxXQUFXLEVBQUUsR0FBRyxJQUFJLENBQUM7UUFFOUMsNENBQTRDO1FBQzVDLElBQUksWUFBWSxFQUFFLENBQUM7WUFDakIsTUFBTSxJQUFJLENBQUMsTUFBTSxDQUFDLElBQUksQ0FBQyxNQUFNLENBQUM7Z0JBQzVCLEtBQUssRUFBRSxFQUFFLEVBQUUsRUFBRSxNQUFNLEVBQUU7Z0JBQ3JCLElBQUksRUFBRSxFQUFFLFlBQVksRUFBRTthQUN2QixDQUFDLENBQUM7UUFDTCxDQUFDO1FBRUQsT0FBTyxJQUFJLENBQUMsTUFBTSxDQUFDLGdCQUFnQixDQUFDLE1BQU0sQ0FBQztZQUN6QyxLQUFLLEVBQUUsRUFBRSxNQUFNLEVBQUU7WUFDakIsSUFBSSxFQUFFLFdBQVc7U0FDbEIsQ0FBQyxDQUFDO0lBQ0wsQ0FBQztJQUVEOztPQUVHO0lBQ0gsS0FBSyxDQUFDLGFBQWEsQ0FBQyxNQUFjO1FBQ2hDLE9BQU8sSUFBSSxDQUFDLE1BQU0sQ0FBQyxnQkFBZ0IsQ0FBQyxNQUFNLENBQUM7WUFDekMsS0FBSyxFQUFFLEVBQUUsTUFBTSxFQUFFO1NBQ2xCLENBQUMsQ0FBQztJQUNMLENBQUM7SUFFRDs7T0FFRztJQUNILEtBQUssQ0FBQyxzQkFBc0IsQ0FBQyxTQUFpQjtRQUM1QyxPQUFPLElBQUksQ0FBQyxNQUFNLENBQUMsZ0JBQWdCLENBQUMsUUFBUSxDQUFDO1lBQzNDLEtBQUssRUFBRTtnQkFDTCxtQkFBbUIsRUFBRTtvQkFDbkIsT0FBTyxFQUFFLENBQUMsU0FBUyxDQUFDO2lCQUNyQjthQUNGO1NBQ0YsQ0FBQyxDQUFDO0lBQ0wsQ0FBQztJQUVEOztPQUVHO0lBQ0gsS0FBSyxDQUFDLHFCQUFxQixDQUFDLFFBQWdCO1FBQzFDLE9BQU8sSUFBSSxDQUFDLE1BQU0sQ0FBQyxnQkFBZ0IsQ0FBQyxRQUFRLENBQUM7WUFDM0MsS0FBSyxFQUFFO2dCQUNMLGVBQWUsRUFBRTtvQkFDZixPQUFPLEVBQUUsQ0FBQyxRQUFRLENBQUM7aUJBQ3BCO2FBQ0Y7U0FDRixDQUFDLENBQUM7SUFDTCxDQUFDO0lBRUQ7O09BRUc7SUFDSCxLQUFLLENBQUMsc0JBQXNCO1FBQzFCLE9BQU8sSUFBSSxDQUFDLE1BQU0sQ0FBQyxnQkFBZ0IsQ0FBQyxRQUFRLENBQUM7WUFDM0MsS0FBSyxFQUFFO2dCQUNMLG1CQUFtQixFQUFFLElBQUk7YUFDMUI7U0FDRixDQUFDLENBQUM7SUFDTCxDQUFDO0lBRUQ7O09BRUc7SUFDSCxLQUFLLENBQUMseUJBQXlCLENBQzdCLE1BQWMsRUFDZCxTQUFrQjtRQUVsQixPQUFPLElBQUksQ0FBQyxNQUFNLENBQUMsZ0JBQWdCLENBQUMsTUFBTSxDQUFDO1lBQ3pDLEtBQUssRUFBRSxFQUFFLE1BQU0sRUFBRTtZQUNqQixJQUFJLEVBQUUsRUFBRSxtQkFBbUIsRUFBRSxTQUFTLEVBQUU7U0FDekMsQ0FBQyxDQUFDO0lBQ0wsQ0FBQztJQUVEOztPQUVHO0lBQ0gsS0FBSyxDQUFDLG9CQUFvQixDQUN4QixNQUFjLEVBQ2QsUUFBYTtRQUViLE9BQU8sSUFBSSxDQUFDLE1BQU0sQ0FBQyxnQkFBZ0IsQ0FBQyxNQUFNLENBQUM7WUFDekMsS0FBSyxFQUFFLEVBQUUsTUFBTSxFQUFFO1lBQ2pCLElBQUksRUFBRSxFQUFFLGNBQWMsRUFBRSxRQUFRLEVBQUU7U0FDbkMsQ0FBQyxDQUFDO0lBQ0wsQ0FBQztJQUVEOztPQUVHO0lBQ0gsS0FBSyxDQUFDLGVBQWU7UUFDbkIsT0FBTyxJQUFJLENBQUMsTUFBTSxDQUFDLGdCQUFnQixDQUFDLEtBQUssRUFBRSxDQUFDO0lBQzlDLENBQUM7SUFFRDs7T0FFRztJQUNILEtBQUssQ0FBQyxhQUFhLENBQUMsTUFBYztRQUNoQyxNQUFNLE9BQU8sR0FBRyxNQUFNLElBQUksQ0FBQyxNQUFNLENBQUMsZ0JBQWdCLENBQUMsVUFBVSxDQUFDO1lBQzVELEtBQUssRUFBRSxFQUFFLE1BQU0sRUFBRTtZQUNqQixNQUFNLEVBQUUsRUFBRSxNQUFNLEVBQUUsSUFBSSxFQUFFO1NBQ3pCLENBQUMsQ0FBQztRQUNILE9BQU8sQ0FBQyxDQUFDLE9BQU8sQ0FBQztJQUNuQixDQUFDO0lBRUQ7O09BRUc7SUFDSCxLQUFLLENBQUMsdUJBQXVCLENBQzNCLFFBQWdCLEVBQ2hCLFFBQWdCO1FBRWhCLE9BQU8sSUFBSSxDQUFDLE1BQU0sQ0FBQyxnQkFBZ0IsQ0FBQyxRQUFRLENBQUM7WUFDM0MsS0FBSyxFQUFFO2dCQUNMLGlCQUFpQixFQUFFO29CQUNqQixHQUFHLEVBQUUsUUFBUTtvQkFDYixHQUFHLEVBQUUsUUFBUTtpQkFDZDthQUNGO1NBQ0YsQ0FBQyxDQUFDO0lBQ0wsQ0FBQztJQUVEOztPQUVHO0lBQ0gsS0FBSyxDQUFDLFlBQVksQ0FBQyxNQUFjLEVBQUUsU0FBaUI7UUFDbEQsTUFBTSxPQUFPLEdBQUcsTUFBTSxJQUFJLENBQUMsa0JBQWtCLENBQUMsTUFBTSxDQUFDLENBQUM7UUFDdEQsSUFBSSxDQUFDLE9BQU87WUFBRSxNQUFNLElBQUksS0FBSyxDQUFDLG1CQUFtQixDQUFDLENBQUM7UUFFbkQsTUFBTSxXQUFXLEdBQUcsSUFBSSxHQUFHLENBQUMsT0FBTyxDQUFDLG1CQUFtQixDQUFDLENBQUM7UUFDekQsV0FBVyxDQUFDLEdBQUcsQ0FBQyxTQUFTLENBQUMsQ0FBQztRQUUzQixPQUFPLElBQUksQ0FBQyxNQUFNLENBQUMsZ0JBQWdCLENBQUMsTUFBTSxDQUFDO1lBQ3pDLEtBQUssRUFBRSxFQUFFLE1BQU0sRUFBRTtZQUNqQixJQUFJLEVBQUUsRUFBRSxtQkFBbUIsRUFBRSxLQUFLLENBQUMsSUFBSSxDQUFDLFdBQVcsQ0FBQyxFQUFFO1NBQ3ZELENBQUMsQ0FBQztJQUNMLENBQUM7SUFFRDs7T0FFRztJQUNILEtBQUssQ0FBQyxlQUFlLENBQUMsTUFBYyxFQUFFLFNBQWlCO1FBQ3JELE1BQU0sT0FBTyxHQUFHLE1BQU0sSUFBSSxDQUFDLGtCQUFrQixDQUFDLE1BQU0sQ0FBQyxDQUFDO1FBQ3RELElBQUksQ0FBQyxPQUFPO1lBQUUsTUFBTSxJQUFJLEtBQUssQ0FBQyxtQkFBbUIsQ0FBQyxDQUFDO1FBRW5ELE1BQU0sV0FBVyxHQUFHLElBQUksR0FBRyxDQUFDLE9BQU8sQ0FBQyxtQkFBbUIsQ0FBQyxDQUFDO1FBQ3pELFdBQVcsQ0FBQyxNQUFNLENBQUMsU0FBUyxDQUFDLENBQUM7UUFFOUIsT0FBTyxJQUFJLENBQUMsTUFBTSxDQUFDLGdCQUFnQixDQUFDLE1BQU0sQ0FBQztZQUN6QyxLQUFLLEVBQUUsRUFBRSxNQUFNLEVBQUU7WUFDakIsSUFBSSxFQUFFLEVBQUUsbUJBQW1CLEVBQUUsS0FBSyxDQUFDLElBQUksQ0FBQyxXQUFXLENBQUMsRUFBRTtTQUN2RCxDQUFDLENBQUM7SUFDTCxDQUFDO0NBQ0Y7QUFqTkQsMERBaU5DIiwic291cmNlc0NvbnRlbnQiOlsiLyoqXG4gKiBUaGVyYXBpc3QgUHJvZmlsZSBTZXJ2aWNlIExheWVyXG4gKiBIYW5kbGVzIGFsbCBkYXRhYmFzZSBvcGVyYXRpb25zIGZvciB0aGVyYXBpc3QgcHJvZmlsZXNcbiAqL1xuXG5pbXBvcnQgeyBQcmlzbWFDbGllbnQsIFRoZXJhcGlzdFByb2ZpbGUgfSBmcm9tICdAcHJpc21hL2NsaWVudCc7XG5cbmV4cG9ydCBpbnRlcmZhY2UgQ3JlYXRlVGhlcmFwaXN0UHJvZmlsZUlucHV0IHtcbiAgdXNlcklkOiBudW1iZXI7XG4gIGxpY2Vuc2VOdW1iZXI/OiBzdHJpbmc7XG4gIGxpY2Vuc2VTdGF0ZT86IHN0cmluZztcbiAgbGljZW5zZUV4cGlyYXRpb24/OiBEYXRlO1xuICBucGk/OiBzdHJpbmc7XG4gIGNsaW5pY2FsU3BlY2lhbHRpZXM/OiBzdHJpbmdbXTtcbiAgdGhlcmFwZXV0aWNNb2RhbGl0aWVzPzogc3RyaW5nW107XG4gIGxhbmd1YWdlc1Nwb2tlbj86IHN0cmluZ1tdO1xuICBzZXNzaW9uTGVuZ3Roc09mZmVyZWQ/OiBudW1iZXJbXTtcbiAgYWNjZXB0ZWRJbnN1cmFuY2VzPzogc3RyaW5nW107XG4gIGJpbz86IHN0cmluZztcbiAgcHJvZmlsZVBob3RvPzogc3RyaW5nO1xuICB5ZWFyc09mRXhwZXJpZW5jZT86IG51bWJlcjtcbiAgYWNjZXB0aW5nTmV3Q2xpZW50cz86IGJvb2xlYW47XG4gIHRpbWV6b25lPzogc3RyaW5nO1xufVxuXG5leHBvcnQgaW50ZXJmYWNlIFVwZGF0ZVRoZXJhcGlzdFByb2ZpbGVJbnB1dCB7XG4gIHRpdGxlPzogc3RyaW5nO1xuICBsaWNlbnNlTnVtYmVyPzogc3RyaW5nO1xuICBsaWNlbnNlU3RhdGU/OiBzdHJpbmc7XG4gIGxpY2Vuc2VFeHBpcmF0aW9uPzogRGF0ZTtcbiAgbnBpPzogc3RyaW5nO1xuICBjbGluaWNhbFNwZWNpYWx0aWVzPzogc3RyaW5nW107XG4gIHRoZXJhcGV1dGljTW9kYWxpdGllcz86IHN0cmluZ1tdO1xuICBsYW5ndWFnZXNTcG9rZW4/OiBzdHJpbmdbXTtcbiAgc2Vzc2lvbkxlbmd0aHNPZmZlcmVkPzogbnVtYmVyW107XG4gIGFjY2VwdGVkSW5zdXJhbmNlcz86IHN0cmluZ1tdO1xuICBzZXNzaW9uRmVlcz86IG51bWJlcjtcbiAgaW50cm9GZWU/OiBudW1iZXI7XG4gIHJlZ3VsYXJGZWU/OiBudW1iZXI7XG4gIGJpbz86IHN0cmluZztcbiAgcHJvZmlsZVBob3RvPzogc3RyaW5nO1xuICB5ZWFyc09mRXhwZXJpZW5jZT86IG51bWJlcjtcbiAgbG9jYXRpb24/OiBzdHJpbmc7XG4gIGFjY2VwdGluZ05ld0NsaWVudHM/OiBib29sZWFuO1xuICB0aW1lem9uZT86IHN0cmluZztcbiAgd2Vla2x5U2NoZWR1bGU/OiBhbnk7XG59XG5cbmV4cG9ydCBjbGFzcyBUaGVyYXBpc3RQcm9maWxlU2VydmljZSB7XG4gIGNvbnN0cnVjdG9yKHByaXZhdGUgcHJpc21hOiBQcmlzbWFDbGllbnQpIHt9XG5cbiAgLyoqXG4gICAqIENyZWF0ZSBhIG5ldyB0aGVyYXBpc3QgcHJvZmlsZVxuICAgKi9cbiAgYXN5bmMgY3JlYXRlUHJvZmlsZShcbiAgICBkYXRhOiBDcmVhdGVUaGVyYXBpc3RQcm9maWxlSW5wdXRcbiAgKTogUHJvbWlzZTxUaGVyYXBpc3RQcm9maWxlPiB7XG4gICAgcmV0dXJuIHRoaXMucHJpc21hLnRoZXJhcGlzdFByb2ZpbGUuY3JlYXRlKHtcbiAgICAgIGRhdGE6IHtcbiAgICAgICAgdXNlcklkOiBkYXRhLnVzZXJJZCxcbiAgICAgICAgbGljZW5zZU51bWJlcjogZGF0YS5saWNlbnNlTnVtYmVyLFxuICAgICAgICBsaWNlbnNlU3RhdGU6IGRhdGEubGljZW5zZVN0YXRlLFxuICAgICAgICBsaWNlbnNlRXhwaXJhdGlvbjogZGF0YS5saWNlbnNlRXhwaXJhdGlvbixcbiAgICAgICAgbnBpOiBkYXRhLm5waSxcbiAgICAgICAgY2xpbmljYWxTcGVjaWFsdGllczogZGF0YS5jbGluaWNhbFNwZWNpYWx0aWVzIHx8IFtdLFxuICAgICAgICB0aGVyYXBldXRpY01vZGFsaXRpZXM6IGRhdGEudGhlcmFwZXV0aWNNb2RhbGl0aWVzIHx8IFtdLFxuICAgICAgICBsYW5ndWFnZXNTcG9rZW46IGRhdGEubGFuZ3VhZ2VzU3Bva2VuIHx8IFtdLFxuICAgICAgICBzZXNzaW9uTGVuZ3Roc09mZmVyZWQ6IGRhdGEuc2Vzc2lvbkxlbmd0aHNPZmZlcmVkIHx8IFtdLFxuICAgICAgICBhY2NlcHRlZEluc3VyYW5jZXM6IGRhdGEuYWNjZXB0ZWRJbnN1cmFuY2VzIHx8IFtdLFxuICAgICAgICBiaW86IGRhdGEuYmlvLFxuICAgICAgICB5ZWFyc09mRXhwZXJpZW5jZTogZGF0YS55ZWFyc09mRXhwZXJpZW5jZSxcbiAgICAgICAgYWNjZXB0aW5nTmV3Q2xpZW50czogZGF0YS5hY2NlcHRpbmdOZXdDbGllbnRzID8/IHRydWUsXG4gICAgICAgIHRpbWV6b25lOiBkYXRhLnRpbWV6b25lIHx8ICdVVEMnLFxuICAgICAgfSxcbiAgICB9KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXQgdGhlcmFwaXN0IHByb2ZpbGUgYnkgdXNlciBJRFxuICAgKi9cbiAgYXN5bmMgZ2V0UHJvZmlsZUJ5VXNlcklkKHVzZXJJZDogbnVtYmVyKTogUHJvbWlzZTxUaGVyYXBpc3RQcm9maWxlIHwgbnVsbD4ge1xuICAgIHJldHVybiB0aGlzLnByaXNtYS50aGVyYXBpc3RQcm9maWxlLmZpbmRVbmlxdWUoe1xuICAgICAgd2hlcmU6IHsgdXNlcklkIH0sXG4gICAgfSk7XG4gIH1cblxuICAvKipcbiAgICogR2V0IHRoZXJhcGlzdCBwcm9maWxlIGJ5IElEXG4gICAqL1xuICBhc3luYyBnZXRQcm9maWxlQnlJZChpZDogbnVtYmVyKTogUHJvbWlzZTxUaGVyYXBpc3RQcm9maWxlIHwgbnVsbD4ge1xuICAgIHJldHVybiB0aGlzLnByaXNtYS50aGVyYXBpc3RQcm9maWxlLmZpbmRVbmlxdWUoe1xuICAgICAgd2hlcmU6IHsgdXNlcklkOiBpZCB9LFxuICAgIH0pO1xuICB9XG5cbiAgLyoqXG4gICAqIFVwZGF0ZSB0aGVyYXBpc3QgcHJvZmlsZVxuICAgKi9cbiAgYXN5bmMgdXBkYXRlUHJvZmlsZShcbiAgICB1c2VySWQ6IG51bWJlcixcbiAgICBkYXRhOiBVcGRhdGVUaGVyYXBpc3RQcm9maWxlSW5wdXRcbiAgKTogUHJvbWlzZTxUaGVyYXBpc3RQcm9maWxlPiB7XG4gICAgLy8gRXh0cmFjdCBwcm9maWxlUGhvdG8gZnJvbSBkYXRhIGlmIHByZXNlbnRcbiAgICBjb25zdCB7IHByb2ZpbGVQaG90bywgLi4ucHJvZmlsZURhdGEgfSA9IGRhdGE7XG5cbiAgICAvLyBVcGRhdGUgdXNlciB3aXRoIHByb2ZpbGVQaG90byBpZiBwcm92aWRlZFxuICAgIGlmIChwcm9maWxlUGhvdG8pIHtcbiAgICAgIGF3YWl0IHRoaXMucHJpc21hLnVzZXIudXBkYXRlKHtcbiAgICAgICAgd2hlcmU6IHsgaWQ6IHVzZXJJZCB9LFxuICAgICAgICBkYXRhOiB7IHByb2ZpbGVQaG90byB9LFxuICAgICAgfSk7XG4gICAgfVxuXG4gICAgcmV0dXJuIHRoaXMucHJpc21hLnRoZXJhcGlzdFByb2ZpbGUudXBkYXRlKHtcbiAgICAgIHdoZXJlOiB7IHVzZXJJZCB9LFxuICAgICAgZGF0YTogcHJvZmlsZURhdGEsXG4gICAgfSk7XG4gIH1cblxuICAvKipcbiAgICogRGVsZXRlIHRoZXJhcGlzdCBwcm9maWxlXG4gICAqL1xuICBhc3luYyBkZWxldGVQcm9maWxlKHVzZXJJZDogbnVtYmVyKTogUHJvbWlzZTxUaGVyYXBpc3RQcm9maWxlPiB7XG4gICAgcmV0dXJuIHRoaXMucHJpc21hLnRoZXJhcGlzdFByb2ZpbGUuZGVsZXRlKHtcbiAgICAgIHdoZXJlOiB7IHVzZXJJZCB9LFxuICAgIH0pO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldCBwcm9maWxlcyBieSBzcGVjaWFsdHlcbiAgICovXG4gIGFzeW5jIGdldFByb2ZpbGVzQnlTcGVjaWFsdHkoc3BlY2lhbHR5OiBzdHJpbmcpOiBQcm9taXNlPFRoZXJhcGlzdFByb2ZpbGVbXT4ge1xuICAgIHJldHVybiB0aGlzLnByaXNtYS50aGVyYXBpc3RQcm9maWxlLmZpbmRNYW55KHtcbiAgICAgIHdoZXJlOiB7XG4gICAgICAgIGNsaW5pY2FsU3BlY2lhbHRpZXM6IHtcbiAgICAgICAgICBoYXNTb21lOiBbc3BlY2lhbHR5XSxcbiAgICAgICAgfSxcbiAgICAgIH0sXG4gICAgfSk7XG4gIH1cblxuICAvKipcbiAgICogR2V0IHByb2ZpbGVzIGJ5IGxhbmd1YWdlXG4gICAqL1xuICBhc3luYyBnZXRQcm9maWxlc0J5TGFuZ3VhZ2UobGFuZ3VhZ2U6IHN0cmluZyk6IFByb21pc2U8VGhlcmFwaXN0UHJvZmlsZVtdPiB7XG4gICAgcmV0dXJuIHRoaXMucHJpc21hLnRoZXJhcGlzdFByb2ZpbGUuZmluZE1hbnkoe1xuICAgICAgd2hlcmU6IHtcbiAgICAgICAgbGFuZ3VhZ2VzU3Bva2VuOiB7XG4gICAgICAgICAgaGFzU29tZTogW2xhbmd1YWdlXSxcbiAgICAgICAgfSxcbiAgICAgIH0sXG4gICAgfSk7XG4gIH1cblxuICAvKipcbiAgICogR2V0IHByb2ZpbGVzIGFjY2VwdGluZyBuZXcgY2xpZW50c1xuICAgKi9cbiAgYXN5bmMgZ2V0QWNjZXB0aW5nTmV3Q2xpZW50cygpOiBQcm9taXNlPFRoZXJhcGlzdFByb2ZpbGVbXT4ge1xuICAgIHJldHVybiB0aGlzLnByaXNtYS50aGVyYXBpc3RQcm9maWxlLmZpbmRNYW55KHtcbiAgICAgIHdoZXJlOiB7XG4gICAgICAgIGFjY2VwdGluZ05ld0NsaWVudHM6IHRydWUsXG4gICAgICB9LFxuICAgIH0pO1xuICB9XG5cbiAgLyoqXG4gICAqIFVwZGF0ZSBhY2NlcHRpbmcgbmV3IGNsaWVudHMgc3RhdHVzXG4gICAqL1xuICBhc3luYyB1cGRhdGVBY2NlcHRpbmdOZXdDbGllbnRzKFxuICAgIHVzZXJJZDogbnVtYmVyLFxuICAgIGFjY2VwdGluZzogYm9vbGVhblxuICApOiBQcm9taXNlPFRoZXJhcGlzdFByb2ZpbGU+IHtcbiAgICByZXR1cm4gdGhpcy5wcmlzbWEudGhlcmFwaXN0UHJvZmlsZS51cGRhdGUoe1xuICAgICAgd2hlcmU6IHsgdXNlcklkIH0sXG4gICAgICBkYXRhOiB7IGFjY2VwdGluZ05ld0NsaWVudHM6IGFjY2VwdGluZyB9LFxuICAgIH0pO1xuICB9XG5cbiAgLyoqXG4gICAqIFVwZGF0ZSB3ZWVrbHkgc2NoZWR1bGVcbiAgICovXG4gIGFzeW5jIHVwZGF0ZVdlZWtseVNjaGVkdWxlKFxuICAgIHVzZXJJZDogbnVtYmVyLFxuICAgIHNjaGVkdWxlOiBhbnlcbiAgKTogUHJvbWlzZTxUaGVyYXBpc3RQcm9maWxlPiB7XG4gICAgcmV0dXJuIHRoaXMucHJpc21hLnRoZXJhcGlzdFByb2ZpbGUudXBkYXRlKHtcbiAgICAgIHdoZXJlOiB7IHVzZXJJZCB9LFxuICAgICAgZGF0YTogeyB3ZWVrbHlTY2hlZHVsZTogc2NoZWR1bGUgfSxcbiAgICB9KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXQgcHJvZmlsZSBjb3VudFxuICAgKi9cbiAgYXN5bmMgZ2V0UHJvZmlsZUNvdW50KCk6IFByb21pc2U8bnVtYmVyPiB7XG4gICAgcmV0dXJuIHRoaXMucHJpc21hLnRoZXJhcGlzdFByb2ZpbGUuY291bnQoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDaGVjayBpZiBwcm9maWxlIGV4aXN0c1xuICAgKi9cbiAgYXN5bmMgcHJvZmlsZUV4aXN0cyh1c2VySWQ6IG51bWJlcik6IFByb21pc2U8Ym9vbGVhbj4ge1xuICAgIGNvbnN0IHByb2ZpbGUgPSBhd2FpdCB0aGlzLnByaXNtYS50aGVyYXBpc3RQcm9maWxlLmZpbmRVbmlxdWUoe1xuICAgICAgd2hlcmU6IHsgdXNlcklkIH0sXG4gICAgICBzZWxlY3Q6IHsgdXNlcklkOiB0cnVlIH0sXG4gICAgfSk7XG4gICAgcmV0dXJuICEhcHJvZmlsZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXQgcHJvZmlsZXMgd2l0aCBleHBlcmllbmNlIHJhbmdlXG4gICAqL1xuICBhc3luYyBnZXRQcm9maWxlc0J5RXhwZXJpZW5jZShcbiAgICBtaW5ZZWFyczogbnVtYmVyLFxuICAgIG1heFllYXJzOiBudW1iZXJcbiAgKTogUHJvbWlzZTxUaGVyYXBpc3RQcm9maWxlW10+IHtcbiAgICByZXR1cm4gdGhpcy5wcmlzbWEudGhlcmFwaXN0UHJvZmlsZS5maW5kTWFueSh7XG4gICAgICB3aGVyZToge1xuICAgICAgICB5ZWFyc09mRXhwZXJpZW5jZToge1xuICAgICAgICAgIGd0ZTogbWluWWVhcnMsXG4gICAgICAgICAgbHRlOiBtYXhZZWFycyxcbiAgICAgICAgfSxcbiAgICAgIH0sXG4gICAgfSk7XG4gIH1cblxuICAvKipcbiAgICogQWRkIHNwZWNpYWx0eSB0byBwcm9maWxlXG4gICAqL1xuICBhc3luYyBhZGRTcGVjaWFsdHkodXNlcklkOiBudW1iZXIsIHNwZWNpYWx0eTogc3RyaW5nKTogUHJvbWlzZTxUaGVyYXBpc3RQcm9maWxlPiB7XG4gICAgY29uc3QgcHJvZmlsZSA9IGF3YWl0IHRoaXMuZ2V0UHJvZmlsZUJ5VXNlcklkKHVzZXJJZCk7XG4gICAgaWYgKCFwcm9maWxlKSB0aHJvdyBuZXcgRXJyb3IoJ1Byb2ZpbGUgbm90IGZvdW5kJyk7XG5cbiAgICBjb25zdCBzcGVjaWFsdGllcyA9IG5ldyBTZXQocHJvZmlsZS5jbGluaWNhbFNwZWNpYWx0aWVzKTtcbiAgICBzcGVjaWFsdGllcy5hZGQoc3BlY2lhbHR5KTtcblxuICAgIHJldHVybiB0aGlzLnByaXNtYS50aGVyYXBpc3RQcm9maWxlLnVwZGF0ZSh7XG4gICAgICB3aGVyZTogeyB1c2VySWQgfSxcbiAgICAgIGRhdGE6IHsgY2xpbmljYWxTcGVjaWFsdGllczogQXJyYXkuZnJvbShzcGVjaWFsdGllcykgfSxcbiAgICB9KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZW1vdmUgc3BlY2lhbHR5IGZyb20gcHJvZmlsZVxuICAgKi9cbiAgYXN5bmMgcmVtb3ZlU3BlY2lhbHR5KHVzZXJJZDogbnVtYmVyLCBzcGVjaWFsdHk6IHN0cmluZyk6IFByb21pc2U8VGhlcmFwaXN0UHJvZmlsZT4ge1xuICAgIGNvbnN0IHByb2ZpbGUgPSBhd2FpdCB0aGlzLmdldFByb2ZpbGVCeVVzZXJJZCh1c2VySWQpO1xuICAgIGlmICghcHJvZmlsZSkgdGhyb3cgbmV3IEVycm9yKCdQcm9maWxlIG5vdCBmb3VuZCcpO1xuXG4gICAgY29uc3Qgc3BlY2lhbHRpZXMgPSBuZXcgU2V0KHByb2ZpbGUuY2xpbmljYWxTcGVjaWFsdGllcyk7XG4gICAgc3BlY2lhbHRpZXMuZGVsZXRlKHNwZWNpYWx0eSk7XG5cbiAgICByZXR1cm4gdGhpcy5wcmlzbWEudGhlcmFwaXN0UHJvZmlsZS51cGRhdGUoe1xuICAgICAgd2hlcmU6IHsgdXNlcklkIH0sXG4gICAgICBkYXRhOiB7IGNsaW5pY2FsU3BlY2lhbHRpZXM6IEFycmF5LmZyb20oc3BlY2lhbHRpZXMpIH0sXG4gICAgfSk7XG4gIH1cbn1cbiJdfQ==