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
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoidGhlcmFwaXN0LXByb2ZpbGUtc2VydmljZS5qcyIsInNvdXJjZVJvb3QiOiIiLCJzb3VyY2VzIjpbInRoZXJhcGlzdC1wcm9maWxlLXNlcnZpY2UudHMiXSwibmFtZXMiOltdLCJtYXBwaW5ncyI6IjtBQUFBOzs7R0FHRzs7O0FBd0NILE1BQWEsdUJBQXVCO0lBQ2xDLFlBQW9CLE1BQW9CO1FBQXBCLFdBQU0sR0FBTixNQUFNLENBQWM7SUFBRyxDQUFDO0lBRTVDOztPQUVHO0lBQ0gsS0FBSyxDQUFDLGFBQWEsQ0FDakIsSUFBaUM7O1FBRWpDLE9BQU8sSUFBSSxDQUFDLE1BQU0sQ0FBQyxnQkFBZ0IsQ0FBQyxNQUFNLENBQUM7WUFDekMsSUFBSSxFQUFFO2dCQUNKLE1BQU0sRUFBRSxJQUFJLENBQUMsTUFBTTtnQkFDbkIsYUFBYSxFQUFFLElBQUksQ0FBQyxhQUFhO2dCQUNqQyxZQUFZLEVBQUUsSUFBSSxDQUFDLFlBQVk7Z0JBQy9CLGlCQUFpQixFQUFFLElBQUksQ0FBQyxpQkFBaUI7Z0JBQ3pDLEdBQUcsRUFBRSxJQUFJLENBQUMsR0FBRztnQkFDYixtQkFBbUIsRUFBRSxJQUFJLENBQUMsbUJBQW1CLElBQUksRUFBRTtnQkFDbkQscUJBQXFCLEVBQUUsSUFBSSxDQUFDLHFCQUFxQixJQUFJLEVBQUU7Z0JBQ3ZELGVBQWUsRUFBRSxJQUFJLENBQUMsZUFBZSxJQUFJLEVBQUU7Z0JBQzNDLHFCQUFxQixFQUFFLElBQUksQ0FBQyxxQkFBcUIsSUFBSSxFQUFFO2dCQUN2RCxrQkFBa0IsRUFBRSxJQUFJLENBQUMsa0JBQWtCLElBQUksRUFBRTtnQkFDakQsR0FBRyxFQUFFLElBQUksQ0FBQyxHQUFHO2dCQUNiLGlCQUFpQixFQUFFLElBQUksQ0FBQyxpQkFBaUI7Z0JBQ3pDLG1CQUFtQixFQUFFLE1BQUEsSUFBSSxDQUFDLG1CQUFtQixtQ0FBSSxJQUFJO2dCQUNyRCxRQUFRLEVBQUUsSUFBSSxDQUFDLFFBQVEsSUFBSSxLQUFLO2FBQ2pDO1NBQ0YsQ0FBQyxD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QUFDLEdBQUcsQ0FBQyxTQUFTLENBQUMsQ0FBQztRQUUzQixPQUFPLElBQUksQ0FBQyxNQUFNLENBQUMsZ0JBQWdCLENBQUMsTUFBTSxDQUFDO1lBQ3pDLEtBQUssRUFBRSxFQUFFLE1BQU0sRUFBRTtZQUNqQixJQUFJLEVBQUUsRUFBRSxtQkFBbUIsRUFBRSxLQUFLLENBQUMsSUFBSSxDQUFDLFdBQVcsQ0FBQyxFQUFFO1NBQ3ZELENBQUMsQ0FBQztJQUNMLENBQUM7SUFFRDs7T0FFRztJQUNILEtBQUssQ0FBQyxlQUFlLENBQUMsTUFBYyxFQUFFLFNBQWlCO1FBQ3JELE1BQU0sT0FBTyxHQUFHLE1BQU0sSUFBSSxDQUFDLGtCQUFrQixDQUFDLE1BQU0sQ0FBQyxDQUFDO1FBQ3RELElBQUksQ0FBQyxPQUFPO1lBQUUsTUFBTSxJQUFJLEtBQUssQ0FBQyxtQkFBbUIsQ0FBQyxDQUFDO1FBRW5ELE1BQU0sV0FBVyxHQUFHLElBQUksR0FBRyxDQUFDLE9BQU8sQ0FBQyxtQkFBbUIsQ0FBQyxDQUFDO1FBQ3pELFdBQVcsQ0FBQyxNQUFNLENBQUMsU0FBUyxDQUFDLENBQUM7UUFFOUIsT0FBTyxJQUFJLENBQUMsTUFBTSxDQUFDLGdCQUFnQixDQUFDLE1BQU0sQ0FBQztZQUN6QyxLQUFLLEVBQUUsRUFBRSxNQUFNLEVBQUU7WUFDakIsSUFBSSxFQUFFLEVBQUUsbUJBQW1CLEVBQUUsS0FBSyxDQUFDLElBQUksQ0FBQyxXQUFXLENBQUMsRUFBRTtTQUN2RCxDQUFDLENBQUM7SUFDTCxDQUFDO0NBQ0Y7QUFqTkQsMERBaU5DIiwic291cmNlc0NvbnRlbnQiOlsiLyoqXG4gKiBUaGVyYXBpc3QgUHJvZmlsZSBTZXJ2aWNlIExheWVyXG4gKiBIYW5kbGVzIGFsbCBkYXRhYmFzZSBvcGVyYXRpb25zIGZvciB0aGVyYXBpc3QgcHJvZmlsZXNcbiAqL1xuXG5pbXBvcnQgeyBQcmlzbWFDbGllbnQsIFRoZXJhcGlzdFByb2ZpbGUgfSBmcm9tICdAcHJpc21hL2NsaWVudCc7XG5cbmV4cG9ydCBpbnRlcmZhY2UgQ3JlYXRlVGhlcmFwaXN0UHJvZmlsZUlucHV0IHtcbiAgdXNlcklkOiBudW1iZXI7XG4gIGxpY2Vuc2VOdW1iZXI/OiBzdHJpbmc7XG4gIGxpY2Vuc2VTdGF0ZT86IHN0cmluZztcbiAgbGljZW5zZUV4cGlyYXRpb24/OiBEYXRlO1xuICBucGk/OiBzdHJpbmc7XG4gIGNsaW5pY2FsU3BlY2lhbHRpZXM/OiBzdHJpbmdbXTtcbiAgdGhlcmFwZXV0aWNNb2RhbGl0aWVzPzogc3RyaW5nW107XG4gIGxhbmd1YWdlc1Nwb2tlbj86IHN0cmluZ1tdO1xuICBzZXNzaW9uTGVuZ3Roc09mZmVyZWQ/OiBudW1iZXJbXTtcbiAgYWNjZXB0ZWRJbnN1cmFuY2VzPzogc3RyaW5nW107XG4gIGJpbz86IHN0cmluZztcbiAgcHJvZmlsZVBob3RvPzogc3RyaW5nO1xuICB5ZWFyc09mRXhwZXJpZW5jZT86IG51bWJlcjtcbiAgYWNjZXB0aW5nTmV3Q2xpZW50cz86IGJvb2xlYW47XG4gIHRpbWV6b25lPzogc3RyaW5nO1xufVxuXG5leHBvcnQgaW50ZXJmYWNlIFVwZGF0ZVRoZXJhcGlzdFByb2ZpbGVJbnB1dCB7XG4gIGxpY2Vuc2VOdW1iZXI/OiBzdHJpbmc7XG4gIGxpY2Vuc2VTdGF0ZT86IHN0cmluZztcbiAgbGljZW5zZUV4cGlyYXRpb24/OiBEYXRlO1xuICBucGk/OiBzdHJpbmc7XG4gIGNsaW5pY2FsU3BlY2lhbHRpZXM/OiBzdHJpbmdbXTtcbiAgdGhlcmFwZXV0aWNNb2RhbGl0aWVzPzogc3RyaW5nW107XG4gIGxhbmd1YWdlc1Nwb2tlbj86IHN0cmluZ1tdO1xuICBzZXNzaW9uTGVuZ3Roc09mZmVyZWQ/OiBudW1iZXJbXTtcbiAgYWNjZXB0ZWRJbnN1cmFuY2VzPzogc3RyaW5nW107XG4gIGJpbz86IHN0cmluZztcbiAgcHJvZmlsZVBob3RvPzogc3RyaW5nO1xuICB5ZWFyc09mRXhwZXJpZW5jZT86IG51bWJlcjtcbiAgYWNjZXB0aW5nTmV3Q2xpZW50cz86IGJvb2xlYW47XG4gIHRpbWV6b25lPzogc3RyaW5nO1xuICB3ZWVrbHlTY2hlZHVsZT86IGFueTtcbn1cblxuZXhwb3J0IGNsYXNzIFRoZXJhcGlzdFByb2ZpbGVTZXJ2aWNlIHtcbiAgY29uc3RydWN0b3IocHJpdmF0ZSBwcmlzbWE6IFByaXNtYUNsaWVudCkge31cblxuICAvKipcbiAgICogQ3JlYXRlIGEgbmV3IHRoZXJhcGlzdCBwcm9maWxlXG4gICAqL1xuICBhc3luYyBjcmVhdGVQcm9maWxlKFxuICAgIGRhdGE6IENyZWF0ZVRoZXJhcGlzdFByb2ZpbGVJbnB1dFxuICApOiBQcm9taXNlPFRoZXJhcGlzdFByb2ZpbGU+IHtcbiAgICByZXR1cm4gdGhpcy5wcmlzbWEudGhlcmFwaXN0UHJvZmlsZS5jcmVhdGUoe1xuICAgICAgZGF0YToge1xuICAgICAgICB1c2VySWQ6IGRhdGEudXNlcklkLFxuICAgICAgICBsaWNlbnNlTnVtYmVyOiBkYXRhLmxpY2Vuc2VOdW1iZXIsXG4gICAgICAgIGxpY2Vuc2VTdGF0ZTogZGF0YS5saWNlbnNlU3RhdGUsXG4gICAgICAgIGxpY2Vuc2VFeHBpcmF0aW9uOiBkYXRhLmxpY2Vuc2VFeHBpcmF0aW9uLFxuICAgICAgICBucGk6IGRhdGEubnBpLFxuICAgICAgICBjbGluaWNhbFNwZWNpYWx0aWVzOiBkYXRhLmNsaW5pY2FsU3BlY2lhbHRpZXMgfHwgW10sXG4gICAgICAgIHRoZXJhcGV1dGljTW9kYWxpdGllczogZGF0YS50aGVyYXBldXRpY01vZGFsaXRpZXMgfHwgW10sXG4gICAgICAgIGxhbmd1YWdlc1Nwb2tlbjogZGF0YS5sYW5ndWFnZXNTcG9rZW4gfHwgW10sXG4gICAgICAgIHNlc3Npb25MZW5ndGhzT2ZmZXJlZDogZGF0YS5zZXNzaW9uTGVuZ3Roc09mZmVyZWQgfHwgW10sXG4gICAgICAgIGFjY2VwdGVkSW5zdXJhbmNlczogZGF0YS5hY2NlcHRlZEluc3VyYW5jZXMgfHwgW10sXG4gICAgICAgIGJpbzogZGF0YS5iaW8sXG4gICAgICAgIHllYXJzT2ZFeHBlcmllbmNlOiBkYXRhLnllYXJzT2ZFeHBlcmllbmNlLFxuICAgICAgICBhY2NlcHRpbmdOZXdDbGllbnRzOiBkYXRhLmFjY2VwdGluZ05ld0NsaWVudHMgPz8gdHJ1ZSxcbiAgICAgICAgdGltZXpvbmU6IGRhdGEudGltZXpvbmUgfHwgJ1VUQycsXG4gICAgICB9LFxuICAgIH0pO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldCB0aGVyYXBpc3QgcHJvZmlsZSBieSB1c2VyIElEXG4gICAqL1xuICBhc3luYyBnZXRQcm9maWxlQnlVc2VySWQodXNlcklkOiBudW1iZXIpOiBQcm9taXNlPFRoZXJhcGlzdFByb2ZpbGUgfCBudWxsPiB7XG4gICAgcmV0dXJuIHRoaXMucHJpc21hLnRoZXJhcGlzdFByb2ZpbGUuZmluZFVuaXF1ZSh7XG4gICAgICB3aGVyZTogeyB1c2VySWQgfSxcbiAgICB9KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXQgdGhlcmFwaXN0IHByb2ZpbGUgYnkgSURcbiAgICovXG4gIGFzeW5jIGdldFByb2ZpbGVCeUlkKGlkOiBudW1iZXIpOiBQcm9taXNlPFRoZXJhcGlzdFByb2ZpbGUgfCBudWxsPiB7XG4gICAgcmV0dXJuIHRoaXMucHJpc21hLnRoZXJhcGlzdFByb2ZpbGUuZmluZFVuaXF1ZSh7XG4gICAgICB3aGVyZTogeyB1c2VySWQ6IGlkIH0sXG4gICAgfSk7XG4gIH1cblxuICAvKipcbiAgICogVXBkYXRlIHRoZXJhcGlzdCBwcm9maWxlXG4gICAqL1xuICBhc3luYyB1cGRhdGVQcm9maWxlKFxuICAgIHVzZXJJZDogbnVtYmVyLFxuICAgIGRhdGE6IFVwZGF0ZVRoZXJhcGlzdFByb2ZpbGVJbnB1dFxuICApOiBQcm9taXNlPFRoZXJhcGlzdFByb2ZpbGU+IHtcbiAgICAvLyBFeHRyYWN0IHByb2ZpbGVQaG90byBmcm9tIGRhdGEgaWYgcHJlc2VudFxuICAgIGNvbnN0IHsgcHJvZmlsZVBob3RvLCAuLi5wcm9maWxlRGF0YSB9ID0gZGF0YTtcblxuICAgIC8vIFVwZGF0ZSB1c2VyIHdpdGggcHJvZmlsZVBob3RvIGlmIHByb3ZpZGVkXG4gICAgaWYgKHByb2ZpbGVQaG90bykge1xuICAgICAgYXdhaXQgdGhpcy5wcmlzbWEudXNlci51cGRhdGUoe1xuICAgICAgICB3aGVyZTogeyBpZDogdXNlcklkIH0sXG4gICAgICAgIGRhdGE6IHsgcHJvZmlsZVBob3RvIH0sXG4gICAgICB9KTtcbiAgICB9XG5cbiAgICByZXR1cm4gdGhpcy5wcmlzbWEudGhlcmFwaXN0UHJvZmlsZS51cGRhdGUoe1xuICAgICAgd2hlcmU6IHsgdXNlcklkIH0sXG4gICAgICBkYXRhOiBwcm9maWxlRGF0YSxcbiAgICB9KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBEZWxldGUgdGhlcmFwaXN0IHByb2ZpbGVcbiAgICovXG4gIGFzeW5jIGRlbGV0ZVByb2ZpbGUodXNlcklkOiBudW1iZXIpOiBQcm9taXNlPFRoZXJhcGlzdFByb2ZpbGU+IHtcbiAgICByZXR1cm4gdGhpcy5wcmlzbWEudGhlcmFwaXN0UHJvZmlsZS5kZWxldGUoe1xuICAgICAgd2hlcmU6IHsgdXNlcklkIH0sXG4gICAgfSk7XG4gIH1cblxuICAvKipcbiAgICogR2V0IHByb2ZpbGVzIGJ5IHNwZWNpYWx0eVxuICAgKi9cbiAgYXN5bmMgZ2V0UHJvZmlsZXNCeVNwZWNpYWx0eShzcGVjaWFsdHk6IHN0cmluZyk6IFByb21pc2U8VGhlcmFwaXN0UHJvZmlsZVtdPiB7XG4gICAgcmV0dXJuIHRoaXMucHJpc21hLnRoZXJhcGlzdFByb2ZpbGUuZmluZE1hbnkoe1xuICAgICAgd2hlcmU6IHtcbiAgICAgICAgY2xpbmljYWxTcGVjaWFsdGllczoge1xuICAgICAgICAgIGhhc1NvbWU6IFtzcGVjaWFsdHldLFxuICAgICAgICB9LFxuICAgICAgfSxcbiAgICB9KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXQgcHJvZmlsZXMgYnkgbGFuZ3VhZ2VcbiAgICovXG4gIGFzeW5jIGdldFByb2ZpbGVzQnlMYW5ndWFnZShsYW5ndWFnZTogc3RyaW5nKTogUHJvbWlzZTxUaGVyYXBpc3RQcm9maWxlW10+IHtcbiAgICByZXR1cm4gdGhpcy5wcmlzbWEudGhlcmFwaXN0UHJvZmlsZS5maW5kTWFueSh7XG4gICAgICB3aGVyZToge1xuICAgICAgICBsYW5ndWFnZXNTcG9rZW46IHtcbiAgICAgICAgICBoYXNTb21lOiBbbGFuZ3VhZ2VdLFxuICAgICAgICB9LFxuICAgICAgfSxcbiAgICB9KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXQgcHJvZmlsZXMgYWNjZXB0aW5nIG5ldyBjbGllbnRzXG4gICAqL1xuICBhc3luYyBnZXRBY2NlcHRpbmdOZXdDbGllbnRzKCk6IFByb21pc2U8VGhlcmFwaXN0UHJvZmlsZVtdPiB7XG4gICAgcmV0dXJuIHRoaXMucHJpc21hLnRoZXJhcGlzdFByb2ZpbGUuZmluZE1hbnkoe1xuICAgICAgd2hlcmU6IHtcbiAgICAgICAgYWNjZXB0aW5nTmV3Q2xpZW50czogdHJ1ZSxcbiAgICAgIH0sXG4gICAgfSk7XG4gIH1cblxuICAvKipcbiAgICogVXBkYXRlIGFjY2VwdGluZyBuZXcgY2xpZW50cyBzdGF0dXNcbiAgICovXG4gIGFzeW5jIHVwZGF0ZUFjY2VwdGluZ05ld0NsaWVudHMoXG4gICAgdXNlcklkOiBudW1iZXIsXG4gICAgYWNjZXB0aW5nOiBib29sZWFuXG4gICk6IFByb21pc2U8VGhlcmFwaXN0UHJvZmlsZT4ge1xuICAgIHJldHVybiB0aGlzLnByaXNtYS50aGVyYXBpc3RQcm9maWxlLnVwZGF0ZSh7XG4gICAgICB3aGVyZTogeyB1c2VySWQgfSxcbiAgICAgIGRhdGE6IHsgYWNjZXB0aW5nTmV3Q2xpZW50czogYWNjZXB0aW5nIH0sXG4gICAgfSk7XG4gIH1cblxuICAvKipcbiAgICogVXBkYXRlIHdlZWtseSBzY2hlZHVsZVxuICAgKi9cbiAgYXN5bmMgdXBkYXRlV2Vla2x5U2NoZWR1bGUoXG4gICAgdXNlcklkOiBudW1iZXIsXG4gICAgc2NoZWR1bGU6IGFueVxuICApOiBQcm9taXNlPFRoZXJhcGlzdFByb2ZpbGU+IHtcbiAgICByZXR1cm4gdGhpcy5wcmlzbWEudGhlcmFwaXN0UHJvZmlsZS51cGRhdGUoe1xuICAgICAgd2hlcmU6IHsgdXNlcklkIH0sXG4gICAgICBkYXRhOiB7IHdlZWtseVNjaGVkdWxlOiBzY2hlZHVsZSB9LFxuICAgIH0pO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldCBwcm9maWxlIGNvdW50XG4gICAqL1xuICBhc3luYyBnZXRQcm9maWxlQ291bnQoKTogUHJvbWlzZTxudW1iZXI+IHtcbiAgICByZXR1cm4gdGhpcy5wcmlzbWEudGhlcmFwaXN0UHJvZmlsZS5jb3VudCgpO1xuICB9XG5cbiAgLyoqXG4gICAqIENoZWNrIGlmIHByb2ZpbGUgZXhpc3RzXG4gICAqL1xuICBhc3luYyBwcm9maWxlRXhpc3RzKHVzZXJJZDogbnVtYmVyKTogUHJvbWlzZTxib29sZWFuPiB7XG4gICAgY29uc3QgcHJvZmlsZSA9IGF3YWl0IHRoaXMucHJpc21hLnRoZXJhcGlzdFByb2ZpbGUuZmluZFVuaXF1ZSh7XG4gICAgICB3aGVyZTogeyB1c2VySWQgfSxcbiAgICAgIHNlbGVjdDogeyB1c2VySWQ6IHRydWUgfSxcbiAgICB9KTtcbiAgICByZXR1cm4gISFwcm9maWxlO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldCBwcm9maWxlcyB3aXRoIGV4cGVyaWVuY2UgcmFuZ2VcbiAgICovXG4gIGFzeW5jIGdldFByb2ZpbGVzQnlFeHBlcmllbmNlKFxuICAgIG1pblllYXJzOiBudW1iZXIsXG4gICAgbWF4WWVhcnM6IG51bWJlclxuICApOiBQcm9taXNlPFRoZXJhcGlzdFByb2ZpbGVbXT4ge1xuICAgIHJldHVybiB0aGlzLnByaXNtYS50aGVyYXBpc3RQcm9maWxlLmZpbmRNYW55KHtcbiAgICAgIHdoZXJlOiB7XG4gICAgICAgIHllYXJzT2ZFeHBlcmllbmNlOiB7XG4gICAgICAgICAgZ3RlOiBtaW5ZZWFycyxcbiAgICAgICAgICBsdGU6IG1heFllYXJzLFxuICAgICAgICB9LFxuICAgICAgfSxcbiAgICB9KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBBZGQgc3BlY2lhbHR5IHRvIHByb2ZpbGVcbiAgICovXG4gIGFzeW5jIGFkZFNwZWNpYWx0eSh1c2VySWQ6IG51bWJlciwgc3BlY2lhbHR5OiBzdHJpbmcpOiBQcm9taXNlPFRoZXJhcGlzdFByb2ZpbGU+IHtcbiAgICBjb25zdCBwcm9maWxlID0gYXdhaXQgdGhpcy5nZXRQcm9maWxlQnlVc2VySWQodXNlcklkKTtcbiAgICBpZiAoIXByb2ZpbGUpIHRocm93IG5ldyBFcnJvcignUHJvZmlsZSBub3QgZm91bmQnKTtcblxuICAgIGNvbnN0IHNwZWNpYWx0aWVzID0gbmV3IFNldChwcm9maWxlLmNsaW5pY2FsU3BlY2lhbHRpZXMpO1xuICAgIHNwZWNpYWx0aWVzLmFkZChzcGVjaWFsdHkpO1xuXG4gICAgcmV0dXJuIHRoaXMucHJpc21hLnRoZXJhcGlzdFByb2ZpbGUudXBkYXRlKHtcbiAgICAgIHdoZXJlOiB7IHVzZXJJZCB9LFxuICAgICAgZGF0YTogeyBjbGluaWNhbFNwZWNpYWx0aWVzOiBBcnJheS5mcm9tKHNwZWNpYWx0aWVzKSB9LFxuICAgIH0pO1xuICB9XG5cbiAgLyoqXG4gICAqIFJlbW92ZSBzcGVjaWFsdHkgZnJvbSBwcm9maWxlXG4gICAqL1xuICBhc3luYyByZW1vdmVTcGVjaWFsdHkodXNlcklkOiBudW1iZXIsIHNwZWNpYWx0eTogc3RyaW5nKTogUHJvbWlzZTxUaGVyYXBpc3RQcm9maWxlPiB7XG4gICAgY29uc3QgcHJvZmlsZSA9IGF3YWl0IHRoaXMuZ2V0UHJvZmlsZUJ5VXNlcklkKHVzZXJJZCk7XG4gICAgaWYgKCFwcm9maWxlKSB0aHJvdyBuZXcgRXJyb3IoJ1Byb2ZpbGUgbm90IGZvdW5kJyk7XG5cbiAgICBjb25zdCBzcGVjaWFsdGllcyA9IG5ldyBTZXQocHJvZmlsZS5jbGluaWNhbFNwZWNpYWx0aWVzKTtcbiAgICBzcGVjaWFsdGllcy5kZWxldGUoc3BlY2lhbHR5KTtcblxuICAgIHJldHVybiB0aGlzLnByaXNtYS50aGVyYXBpc3RQcm9maWxlLnVwZGF0ZSh7XG4gICAgICB3aGVyZTogeyB1c2VySWQgfSxcbiAgICAgIGRhdGE6IHsgY2xpbmljYWxTcGVjaWFsdGllczogQXJyYXkuZnJvbShzcGVjaWFsdGllcykgfSxcbiAgICB9KTtcbiAgfVxufVxuIl19