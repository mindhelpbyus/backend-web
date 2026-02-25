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
                acceptingNewClients: data.acceptingNewClients ?? true,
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
//# sourceMappingURL=therapist-profile-service.js.map