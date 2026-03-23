"use strict";
/**
 * Therapist Service
 * Provides CRUD operations for Therapist entities using Prisma ORM
 * Handles User (role='therapist') and TherapistProfile records
 *
 * Replaces DynamoDB doctor-basic-info operations with Prisma
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.TherapistService = void 0;
const logger_1 = require("../shared/logger");
const logger = (0, logger_1.createLogger)('TherapistService');
class TherapistService {
    constructor(prisma) {
        this.prisma = prisma;
    }
    /**
     * Create a new therapist with profile
     *
     * @param data - Therapist creation data
     * @returns Created therapist with profile
     */
    async createTherapist(data) {
        try {
            logger.info('Creating therapist', {
                email: data.email,
                firstName: data.firstName,
                lastName: data.lastName,
            });
            const therapist = await this.prisma.user.create({
                data: {
                    email: data.email,
                    firstName: data.firstName,
                    lastName: data.lastName,
                    role: 'therapist',
                    isActive: true,
                    organizationId: data.organizationId,
                    profilePhoto: data.profilePhoto,
                    therapistProfile: {
                        create: {
                            licenseNumber: data.licenseNumber,
                            licenseState: data.licenseState,
                            npi: data.npi,
                            clinicalSpecialties: data.clinicalSpecialties || [],
                            therapeuticModalities: data.therapeuticModalities || [],
                            languagesSpoken: data.languagesSpoken || [],
                            sessionLengthsOffered: data.sessionLengthsOffered || [],
                            acceptedInsurances: data.acceptedInsurances || [],
                            bio: data.bio || data.title,
                            yearsOfExperience: data.yearsOfExperience || 0,
                            acceptingNewClients: data.acceptingNewClients !== false,
                            weeklySchedule: data.weeklySchedule,
                            timezone: data.timezone || 'UTC',
                        },
                    },
                },
                include: {
                    therapistProfile: true,
                },
            });
            logger.info('Therapist created successfully', {
                therapistId: therapist.id,
                email: therapist.email,
            });
            return therapist;
        }
        catch (error) {
            // P2002 = unique constraint violation — email already exists.
            // Return the existing record so the caller gets a valid therapist ID
            // instead of propagating a 500.
            if (error && typeof error === 'object' && error.code === 'P2002') {
                logger.warn('Therapist already exists, returning existing record', {
                    email: data.email,
                });
                const existing = await this.prisma.user.findUnique({
                    where: { email: data.email },
                    include: { therapistProfile: true },
                });
                if (existing) return existing;
            }
            logger.error('Error creating therapist', {
                email: data.email,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Get therapist by ID
     *
     * @param therapistId - Therapist user ID
     * @returns Therapist with profile or null
     */
    async getTherapist(therapistId) {
        try {
            logger.info('Fetching therapist', { therapistId });
            const therapist = await this.prisma.user.findUnique({
                where: { id: therapistId },
                include: { therapistProfile: true },
            });
            if (!therapist) {
                logger.warn('Therapist not found', { therapistId });
                return null;
            }
            if (therapist.role !== 'therapist') {
                logger.warn('User is not a therapist', {
                    therapistId,
                    role: therapist.role,
                });
                return null;
            }
            return therapist;
        }
        catch (error) {
            logger.error('Error fetching therapist', {
                therapistId,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Get therapist by email
     *
     * @param email - Therapist email
     * @returns Therapist with profile or null
     */
    async getTherapistByEmail(email) {
        try {
            logger.info('Fetching therapist by email', { email });
            const therapist = await this.prisma.user.findUnique({
                where: { email },
                include: { therapistProfile: true },
            });
            if (!therapist) {
                logger.warn('Therapist not found by email', { email });
                return null;
            }
            if (therapist.role !== 'therapist') {
                logger.warn('User is not a therapist', {
                    email,
                    role: therapist.role,
                });
                return null;
            }
            return therapist;
        }
        catch (error) {
            logger.error('Error fetching therapist by email', {
                email,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * List therapists with optional filters
     *
     * @param filters - Filter options
     * @param skip - Number of records to skip
     * @param take - Number of records to take
     * @returns Array of therapists with profiles
     */
    async listTherapists(filters, skip = 0, take = 20) {
        try {
            logger.info('Listing therapists', {
                skip,
                take,
                hasFilters: !!filters,
                filters
            });
            const where = {
                role: 'therapist',
            };
            if ((filters === null || filters === void 0 ? void 0 : filters.isActive) !== undefined) {
                where.isActive = filters.isActive;
            }
            if ((filters === null || filters === void 0 ? void 0 : filters.organizationId) !== undefined) {
                where.organizationId = filters.organizationId;
            }
            if ((filters === null || filters === void 0 ? void 0 : filters.gender) && filters.gender.trim() !== '') {
                where.gender = { equals: filters.gender, mode: 'insensitive' };
            }
            // Build therapistProfile filters
            const profileWhere = {};
            if ((filters === null || filters === void 0 ? void 0 : filters.acceptingNewClients) !== undefined) {
                profileWhere.acceptingNewClients = filters.acceptingNewClients;
            }
            if ((filters === null || filters === void 0 ? void 0 : filters.specialties) && filters.specialties.length > 0) {
                profileWhere.clinicalSpecialties = {
                    hasSome: filters.specialties,
                };
            }
            if ((filters === null || filters === void 0 ? void 0 : filters.specialty) && filters.specialty.trim() !== '') {
                // Use array_contains for partial matching
                profileWhere.clinicalSpecialties = {
                    has: filters.specialty,
                };
            }
            if ((filters === null || filters === void 0 ? void 0 : filters.languages) && filters.languages.length > 0) {
                profileWhere.languagesSpoken = {
                    hasSome: filters.languages,
                };
            }
            if ((filters === null || filters === void 0 ? void 0 : filters.location) && filters.location.trim() !== '') {
                profileWhere.location = {
                    contains: filters.location,
                    mode: 'insensitive'
                };
            }
            if ((filters === null || filters === void 0 ? void 0 : filters.minRating) !== undefined) {
                profileWhere.rating = {
                    gte: filters.minRating
                };
            }
            if ((filters === null || filters === void 0 ? void 0 : filters.minPrice) !== undefined || (filters === null || filters === void 0 ? void 0 : filters.maxPrice) !== undefined) {
                profileWhere.sessionFees = {};
                if ((filters === null || filters === void 0 ? void 0 : filters.minPrice) !== undefined) {
                    profileWhere.sessionFees.gte = filters.minPrice;
                }
                if ((filters === null || filters === void 0 ? void 0 : filters.maxPrice) !== undefined) {
                    profileWhere.sessionFees.lte = filters.maxPrice;
                }
            }
            if ((filters === null || filters === void 0 ? void 0 : filters.minYearsExperience) !== undefined) {
                profileWhere.yearsOfExperience = {
                    gte: filters.minYearsExperience
                };
            }
            // Apply profile filters if any exist
            if (Object.keys(profileWhere).length > 0) {
                where.therapistProfile = profileWhere;
            }
            const therapists = await this.prisma.user.findMany({
                where,
                include: { therapistProfile: true },
                skip,
                take,
                orderBy: { createdAt: 'desc' },
            });
            // Post-filter for availableDays (requires checking JSON weeklySchedule)
            let filteredTherapists = therapists;
            if ((filters === null || filters === void 0 ? void 0 : filters.availableDays) && filters.availableDays.length > 0) {
                filteredTherapists = therapists.filter(therapist => {
                    var _a;
                    const schedule = (_a = therapist.therapistProfile) === null || _a === void 0 ? void 0 : _a.weeklySchedule;
                    if (!schedule)
                        return false;
                    return filters.availableDays.some(day => {
                        const daySchedule = schedule[day.toLowerCase()];
                        return daySchedule && daySchedule.isAvailable;
                    });
                });
            }
            logger.info('Therapists listed successfully', {
                count: filteredTherapists.length,
                totalBeforeFilter: therapists.length
            });
            return filteredTherapists;
        }
        catch (error) {
            logger.error('Error listing therapists', {
                skip,
                take,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Count therapists with optional filters
     *
     * @param filters - Filter options
     * @returns Total count of therapists
     */
    async countTherapists(filters) {
        try {
            const where = {
                role: 'therapist',
            };
            if ((filters === null || filters === void 0 ? void 0 : filters.isActive) !== undefined) {
                where.isActive = filters.isActive;
            }
            if ((filters === null || filters === void 0 ? void 0 : filters.organizationId) !== undefined) {
                where.organizationId = filters.organizationId;
            }
            if ((filters === null || filters === void 0 ? void 0 : filters.gender) && filters.gender.trim() !== '') {
                where.gender = { equals: filters.gender, mode: 'insensitive' };
            }
            // Build therapistProfile filters
            const profileWhere = {};
            if ((filters === null || filters === void 0 ? void 0 : filters.acceptingNewClients) !== undefined) {
                profileWhere.acceptingNewClients = filters.acceptingNewClients;
            }
            if ((filters === null || filters === void 0 ? void 0 : filters.specialties) && filters.specialties.length > 0) {
                profileWhere.clinicalSpecialties = {
                    hasSome: filters.specialties,
                };
            }
            if ((filters === null || filters === void 0 ? void 0 : filters.specialty) && filters.specialty.trim() !== '') {
                profileWhere.clinicalSpecialties = {
                    has: filters.specialty,
                };
            }
            if ((filters === null || filters === void 0 ? void 0 : filters.languages) && filters.languages.length > 0) {
                profileWhere.languagesSpoken = {
                    hasSome: filters.languages,
                };
            }
            if ((filters === null || filters === void 0 ? void 0 : filters.location) && filters.location.trim() !== '') {
                profileWhere.location = {
                    contains: filters.location,
                    mode: 'insensitive'
                };
            }
            if ((filters === null || filters === void 0 ? void 0 : filters.minRating) !== undefined) {
                profileWhere.rating = {
                    gte: filters.minRating
                };
            }
            if ((filters === null || filters === void 0 ? void 0 : filters.minPrice) !== undefined || (filters === null || filters === void 0 ? void 0 : filters.maxPrice) !== undefined) {
                profileWhere.sessionFees = {};
                if ((filters === null || filters === void 0 ? void 0 : filters.minPrice) !== undefined) {
                    profileWhere.sessionFees.gte = filters.minPrice;
                }
                if ((filters === null || filters === void 0 ? void 0 : filters.maxPrice) !== undefined) {
                    profileWhere.sessionFees.lte = filters.maxPrice;
                }
            }
            if ((filters === null || filters === void 0 ? void 0 : filters.minYearsExperience) !== undefined) {
                profileWhere.yearsOfExperience = {
                    gte: filters.minYearsExperience
                };
            }
            // Apply profile filters if any exist
            if (Object.keys(profileWhere).length > 0) {
                where.therapistProfile = profileWhere;
            }
            const count = await this.prisma.user.count({ where });
            logger.info('Therapists counted', { count });
            return count;
        }
        catch (error) {
            logger.error('Error counting therapists', {
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Update therapist
     *
     * @param therapistId - Therapist user ID
     * @param data - Update data
     * @returns Updated therapist with profile
     */
    async updateTherapist(therapistId, data) {
        try {
            logger.info('Updating therapist', {
                therapistId,
                fieldsToUpdate: Object.keys(data),
            });
            // Separate user and profile fields
            const userFields = {};
            const profileFields = {};
            if (data.firstName !== undefined)
                userFields.firstName = data.firstName;
            if (data.lastName !== undefined)
                userFields.lastName = data.lastName;
            if (data.isActive !== undefined)
                userFields.isActive = data.isActive;
            if (data.profilePhoto !== undefined)
                userFields.profilePhoto = data.profilePhoto;
            if (data.licenseNumber !== undefined)
                profileFields.licenseNumber = data.licenseNumber;
            if (data.licenseState !== undefined)
                profileFields.licenseState = data.licenseState;
            if (data.npi !== undefined)
                profileFields.npi = data.npi;
            if (data.clinicalSpecialties !== undefined)
                profileFields.clinicalSpecialties = data.clinicalSpecialties;
            if (data.therapeuticModalities !== undefined)
                profileFields.therapeuticModalities = data.therapeuticModalities;
            if (data.languagesSpoken !== undefined)
                profileFields.languagesSpoken = data.languagesSpoken;
            if (data.sessionLengthsOffered !== undefined)
                profileFields.sessionLengthsOffered = data.sessionLengthsOffered;
            if (data.acceptedInsurances !== undefined)
                profileFields.acceptedInsurances = data.acceptedInsurances;
            if (data.bio !== undefined)
                profileFields.bio = data.bio;
            if (data.yearsOfExperience !== undefined)
                profileFields.yearsOfExperience = data.yearsOfExperience;
            if (data.acceptingNewClients !== undefined)
                profileFields.acceptingNewClients = data.acceptingNewClients;
            if (data.weeklySchedule !== undefined)
                profileFields.weeklySchedule = data.weeklySchedule;
            if (data.timezone !== undefined)
                profileFields.timezone = data.timezone;
            const therapist = await this.prisma.user.update({
                where: { id: therapistId },
                data: {
                    ...userFields,
                    ...(Object.keys(profileFields).length > 0 && {
                        therapistProfile: {
                            update: profileFields,
                        },
                    }),
                },
                include: { therapistProfile: true },
            });
            logger.info('Therapist updated successfully', { therapistId });
            return therapist;
        }
        catch (error) {
            logger.error('Error updating therapist', {
                therapistId,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Delete therapist
     *
     * @param therapistId - Therapist user ID
     */
    async deleteTherapist(therapistId) {
        try {
            logger.info('Deleting therapist', { therapistId });
            // Cascade delete will handle TherapistProfile due to onDelete: Cascade
            await this.prisma.user.delete({
                where: { id: therapistId },
            });
            logger.info('Therapist deleted successfully', { therapistId });
        }
        catch (error) {
            logger.error('Error deleting therapist', {
                therapistId,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Check if therapist exists
     *
     * @param therapistId - Therapist user ID
     * @returns true if therapist exists
     */
    async therapistExists(therapistId) {
        try {
            const therapist = await this.prisma.user.findUnique({
                where: { id: therapistId },
            });
            return (therapist === null || therapist === void 0 ? void 0 : therapist.role) === 'therapist';
        }
        catch (error) {
            logger.error('Error checking therapist existence', {
                therapistId,
                error: error instanceof Error ? error.message : String(error),
            });
            return false;
        }
    }
    /**
     * Check for duplicate therapist by name and location
     *
     * @param firstName - First name
     * @param lastName - Last name
     * @param location - Location
     * @param excludeId - Therapist ID to exclude from check
     * @returns true if duplicate exists
     */
    async checkDuplicateTherapist(firstName, lastName, location, excludeId) {
        try {
            const where = {
                role: 'therapist',
                firstName,
                lastName,
                therapistProfile: {
                    location,
                },
            };
            if (excludeId) {
                where.id = { not: excludeId };
            }
            const count = await this.prisma.user.count({ where });
            return count > 0;
        }
        catch (error) {
            logger.error('Error checking duplicate therapist', {
                firstName,
                lastName,
                location,
                error: error instanceof Error ? error.message : String(error),
            });
            return false;
        }
    }
}
exports.TherapistService = TherapistService;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoidGhlcmFwaXN0LXNlcnZpY2UuanMiLCJzb3VyY2VSb290IjoiIiwic291cmNlcyI6WyJ0aGVyYXBpc3Qtc2VydmljZS50cyJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiO0FBQUE7Ozs7OztHQU1HOzs7QUFHSCw2Q0FBZ0Q7QUFFaEQsTUFBTSxNQUFNLEdBQUcsSUFBQSxxQkFBWSxFQUFDLGtCQUFrQixDQUFDLENBQUM7QUFtRGhELE1BQWEsZ0JBQWdCO0lBQzNCLFlBQW9CLE1BQW9CO1FBQXBCLFdBQU0sR0FBTixNQUFNLENBQWM7SUFBRyxDQUFDO0lBRTVDOzs7OztPQUtHO0lBQ0gsS0FBSyxDQUFDLGVBQWUsQ0FBQyxJQUEwQjtRQUM5QyxJQUFJLENBQUM7WUFDSCxNQUFNLENBQUMsSUFBSSxDQUFDLG9CQUFvQixFQUFFO2dCQUNoQyxLQUFLLEVBQUUsSUFBSSxDQUFDLEtBQUs7Z0JBQ2pCLFNBQVMsRUFBRSxJQUFJLENBQUMsU0FBUztnQkFDekIsUUFBUSxFQUFFLElBQUksQ0FBQyxRQUFRO2FBQ3hCLENBQUMsQ0FBQztZQUVILE1BQU0sU0FBUyxHQUFHLE1BQU0sSUFBSSxDQUFDLE1BQU0sQ0FBQyxJQUFJLENBQUMsTUFBTSxDQUFDO2dCQUM5QyxJQUFJLEVBQUU7b0JBQ0osS0FBSyxFQUFFLElBQUksQ0FBQyxLQUFLO29CQUNqQixTQUFTLEVBQUUsSUFBSSxDQUFDLFNBQVM7b0JBQ3pCLFFBQVEsRUFBRSxJQUFJLENBQUMsUUFBUTtvQkFDdkIsSUFBSSxFQUFFLFdBQVc7b0JBQ2pCLFFBQVEsRUFBRSxJQUFJO29CQUNkLGNBQWMsRUFBRSxJQUFJLENBQUMsY0FBYztvQkFDbkMsWUFBWSxFQUFFLElBQUksQ0FBQyxZQUFZO29CQUMvQixnQkFBZ0IsRUFBRTt3QkFDaEIsTUFBTSxFQUFFOzRCQUNOLGFBQWEsRUFBRSxJQUFJLENBQUMsYUFBYTs0QkFDakMsWUFBWSxFQUFFLElBQUksQ0FBQyxZQUFZOzRCQUMvQixHQUFHLEVBQUUsSUFBSSxDQUFDLEdBQUc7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LENBQUM7WUFDSCxNQUFNLEtBQUssR0FBUTtnQkFDakIsSUFBSSxFQUFFLFdBQVc7Z0JBQ2pCLFNBQVM7Z0JBQ1QsUUFBUTtnQkFDUixnQkFBZ0IsRUFBRTtvQkFDaEIsUUFBUTtpQkFDVDthQUNGLENBQUM7WUFFRixJQUFJLFNBQVMsRUFBRSxDQUFDO2dCQUNkLEtBQUssQ0FBQyxFQUFFLEdBQUcsRUFBRSxHQUFHLEVBQUUsU0FBUyxFQUFFLENBQUM7WUFDaEMsQ0FBQztZQUVELE1BQU0sS0FBSyxHQUFHLE1BQU0sSUFBSSxDQUFDLE1BQU0sQ0FBQyxJQUFJLENBQUMsS0FBSyxDQUFDLEVBQUUsS0FBSyxFQUFFLENBQUMsQ0FBQztZQUV0RCxPQUFPLEtBQUssR0FBRyxDQUFDLENBQUM7UUFDbkIsQ0FBQztRQUFDLE9BQU8sS0FBSyxFQUFFLENBQUM7WUFDZixNQUFNLENBQUMsS0FBSyxDQUFDLG9DQUFvQyxFQUFFO2dCQUNqRCxTQUFTO2dCQUNULFFBQVE7Z0JBQ1IsUUFBUTtnQkFDUixLQUFLLEVBQUUsS0FBSyxZQUFZLEtBQUssQ0FBQyxDQUFDLENBQUMsS0FBSyxDQUFDLE9BQU8sQ0FBQyxDQUFDLENBQUMsTUFBTSxDQUFDLEtBQUssQ0FBQzthQUM5RCxDQUFDLENBQUM7WUFDSCxPQUFPLEtBQUssQ0FBQztRQUNmLENBQUM7SUFDSCxDQUFDO0NBQ0Y7QUFsakJELDRDQWtqQkMiLCJzb3VyY2VzQ29udGVudCI6WyIvKipcbiAqIFRoZXJhcGlzdCBTZXJ2aWNlXG4gKiBQcm92aWRlcyBDUlVEIG9wZXJhdGlvbnMgZm9yIFRoZXJhcGlzdCBlbnRpdGllcyB1c2luZyBQcmlzbWEgT1JNXG4gKiBIYW5kbGVzIFVzZXIgKHJvbGU9J3RoZXJhcGlzdCcpIGFuZCBUaGVyYXBpc3RQcm9maWxlIHJlY29yZHNcbiAqIFxuICogUmVwbGFjZXMgRHluYW1vREIgZG9jdG9yLWJhc2ljLWluZm8gb3BlcmF0aW9ucyB3aXRoIFByaXNtYVxuICovXG5cbmltcG9ydCB7IFByaXNtYUNsaWVudCB9IGZyb20gJ0BwcmlzbWEvY2xpZW50JztcbmltcG9ydCB7IGNyZWF0ZUxvZ2dlciB9IGZyb20gJy4uL3NoYXJlZC9sb2dnZXInO1xuXG5jb25zdCBsb2dnZXIgPSBjcmVhdGVMb2dnZXIoJ1RoZXJhcGlzdFNlcnZpY2UnKTtcblxuZXhwb3J0IGludGVyZmFjZSBDcmVhdGVUaGVyYXBpc3RJbnB1dCB7XG4gIGVtYWlsOiBzdHJpbmc7XG4gIGZpcnN0TmFtZTogc3RyaW5nO1xuICBsYXN0TmFtZTogc3RyaW5nO1xuICB0aXRsZT86IHN0cmluZztcbiAgZ2VuZGVyPzogc3RyaW5nO1xuICBsYW5ndWFnZXNTcG9rZW4/OiBzdHJpbmdbXTtcbiAgcmF0aW5nPzogbnVtYmVyO1xuICB5ZWFyc09mRXhwZXJpZW5jZT86IG51bWJlcjtcbiAgcHJvZmlsZVBob3RvPzogc3RyaW5nO1xuICBsb2NhdGlvbj86IHN0cmluZztcbiAgbGljZW5zZU51bWJlcj86IHN0cmluZztcbiAgbGljZW5zZVN0YXRlPzogc3RyaW5nO1xuICBucGk/OiBzdHJpbmc7XG4gIGNsaW5pY2FsU3BlY2lhbHRpZXM/OiBzdHJpbmdbXTtcbiAgdGhlcmFwZXV0aWNNb2RhbGl0aWVzPzogc3RyaW5nW107XG4gIHNlc3Npb25MZW5ndGhzT2ZmZXJlZD86IG51bWJlcltdO1xuICBhY2NlcHRlZEluc3VyYW5jZXM/OiBzdHJpbmdbXTtcbiAgYmlvPzogc3RyaW5nO1xuICBhY2NlcHRpbmdOZXdDbGllbnRzPzogYm9vbGVhbjtcbiAgd2Vla2x5U2NoZWR1bGU/OiBSZWNvcmQ8c3RyaW5nLCBhbnk+O1xuICB0aW1lem9uZT86IHN0cmluZztcbiAgb3JnYW5pemF0aW9uSWQ/OiBudW1iZXI7XG59XG5cbmV4cG9ydCBpbnRlcmZhY2UgVXBkYXRlVGhlcmFwaXN0SW5wdXQge1xuICBmaXJzdE5hbWU/OiBzdHJpbmc7XG4gIGxhc3ROYW1lPzogc3RyaW5nO1xuICB0aXRsZT86IHN0cmluZztcbiAgZ2VuZGVyPzogc3RyaW5nO1xuICBsYW5ndWFnZXNTcG9rZW4/OiBzdHJpbmdbXTtcbiAgcmF0aW5nPzogbnVtYmVyO1xuICB5ZWFyc09mRXhwZXJpZW5jZT86IG51bWJlcjtcbiAgcHJvZmlsZVBob3RvPzogc3RyaW5nO1xuICBsb2NhdGlvbj86IHN0cmluZztcbiAgbGljZW5zZU51bWJlcj86IHN0cmluZztcbiAgbGljZW5zZVN0YXRlPzogc3RyaW5nO1xuICBucGk/OiBzdHJpbmc7XG4gIGNsaW5pY2FsU3BlY2lhbHRpZXM/OiBzdHJpbmdbXTtcbiAgdGhlcmFwZXV0aWNNb2RhbGl0aWVzPzogc3RyaW5nW107XG4gIHNlc3Npb25MZW5ndGhzT2ZmZXJlZD86IG51bWJlcltdO1xuICBhY2NlcHRlZEluc3VyYW5jZXM/OiBzdHJpbmdbXTtcbiAgYmlvPzogc3RyaW5nO1xuICBhY2NlcHRpbmdOZXdDbGllbnRzPzogYm9vbGVhbjtcbiAgd2Vla2x5U2NoZWR1bGU/OiBSZWNvcmQ8c3RyaW5nLCBhbnk+O1xuICB0aW1lem9uZT86IHN0cmluZztcbiAgaXNBY3RpdmU/OiBib29sZWFuO1xufVxuXG5leHBvcnQgY2xhc3MgVGhlcmFwaXN0U2VydmljZSB7XG4gIGNvbnN0cnVjdG9yKHByaXZhdGUgcHJpc21hOiBQcmlzbWFDbGllbnQpIHt9XG5cbiAgLyoqXG4gICAqIENyZWF0ZSBhIG5ldyB0aGVyYXBpc3Qgd2l0aCBwcm9maWxlXG4gICAqIFxuICAgKiBAcGFyYW0gZGF0YSAtIFRoZXJhcGlzdCBjcmVhdGlvbiBkYXRhXG4gICAqIEByZXR1cm5zIENyZWF0ZWQgdGhlcmFwaXN0IHdpdGggcHJvZmlsZVxuICAgKi9cbiAgYXN5bmMgY3JlYXRlVGhlcmFwaXN0KGRhdGE6IENyZWF0ZVRoZXJhcGlzdElucHV0KTogUHJvbWlzZTxhbnk+IHtcbiAgICB0cnkge1xuICAgICAgbG9nZ2VyLmluZm8oJ0NyZWF0aW5nIHRoZXJhcGlzdCcsIHtcbiAgICAgICAgZW1haWw6IGRhdGEuZW1haWwsXG4gICAgICAgIGZpcnN0TmFtZTogZGF0YS5maXJzdE5hbWUsXG4gICAgICAgIGxhc3ROYW1lOiBkYXRhLmxhc3ROYW1lLFxuICAgICAgfSk7XG5cbiAgICAgIGNvbnN0IHRoZXJhcGlzdCA9IGF3YWl0IHRoaXMucHJpc21hLnVzZXIuY3JlYXRlKHtcbiAgICAgICAgZGF0YToge1xuICAgICAgICAgIGVtYWlsOiBkYXRhLmVtYWlsLFxuICAgICAgICAgIGZpcnN0TmFtZTogZGF0YS5maXJzdE5hbWUsXG4gICAgICAgICAgbGFzdE5hbWU6IGRhdGEubGFzdE5hbWUsXG4gICAgICAgICAgcm9sZTogJ3RoZXJhcGlzdCcsXG4gICAgICAgICAgaXNBY3RpdmU6IHRydWUsXG4gICAgICAgICAgb3JnYW5pemF0aW9uSWQ6IGRhdGEub3JnYW5pemF0aW9uSWQsXG4gICAgICAgICAgcHJvZmlsZVBob3RvOiBkYXRhLnByb2ZpbGVQaG90byxcbiAgICAgICAgICB0aGVyYXBpc3RQcm9maWxlOiB7XG4gICAgICAgICAgICBjcmVhdGU6IHtcbiAgICAgICAgICAgICAgbGljZW5zZU51bWJlcjogZGF0YS5saWNlbnNlTnVtYmVyLFxuICAgICAgICAgICAgICBsaWNlbnNlU3RhdGU6IGRhdGEubGljZW5zZVN0YXRlLFxuICAgICAgICAgICAgICBucGk6IGRhdGEubnBpLFxuICAgICAgICAgICAgICBjbGluaWNhbFNwZWNpYWx0aWVzOiBkYXRhLmNsaW5pY2FsU3BlY2lhbHRpZXMgfHwgW10sXG4gICAgICAgICAgICAgIHRoZXJhcGV1dGljTW9kYWxpdGllczogZGF0YS50aGVyYXBldXRpY01vZGFsaXRpZXMgfHwgW10sXG4gICAgICAgICAgICAgIGxhbmd1YWdlc1Nwb2tlbjogZGF0YS5sYW5ndWFnZXNTcG9rZW4gfHwgW10sXG4gICAgICAgICAgICAgIHNlc3Npb25MZW5ndGhzT2ZmZXJlZDogZGF0YS5zZXNzaW9uTGVuZ3Roc09mZmVyZWQgfHwgW10sXG4gICAgICAgICAgICAgIGFjY2VwdGVkSW5zdXJhbmNlczogZGF0YS5hY2NlcHRlZEluc3VyYW5jZXMgfHwgW10sXG4gICAgICAgICAgICAgIGJpbzogZGF0YS5iaW8gfHwgZGF0YS50aXRsZSxcbiAgICAgICAgICAgICAgeWVhcnNPZkV4cGVyaWVuY2U6IGRhdGEueWVhcnNPZkV4cGVyaWVuY2UgfHwgMCxcbiAgICAgICAgICAgICAgYWNjZXB0aW5nTmV3Q2xpZW50czogZGF0YS5hY2NlcHRpbmdOZXdDbGllbnRzICE9PSBmYWxzZSxcbiAgICAgICAgICAgICAgd2Vla2x5U2NoZWR1bGU6IGRhdGEud2Vla2x5U2NoZWR1bGUsXG4gICAgICAgICAgICAgIHRpbWV6b25lOiBkYXRhLnRpbWV6b25lIHx8ICdVVEMnLFxuICAgICAgICAgICAgfSxcbiAgICAgICAgICB9LFxuICAgICAgICB9LFxuICAgICAgICBpbmNsdWRlOiB7XG4gICAgICAgICAgdGhlcmFwaXN0UHJvZmlsZTogdHJ1ZSxcbiAgICAgICAgfSxcbiAgICAgIH0pO1xuXG4gICAgICBsb2dnZXIuaW5mbygnVGhlcmFwaXN0IGNyZWF0ZWQgc3VjY2Vzc2Z1bGx5Jywge1xuICAgICAgICB0aGVyYXBpc3RJZDogdGhlcmFwaXN0LmlkLFxuICAgICAgICBlbWFpbDogdGhlcmFwaXN0LmVtYWlsLFxuICAgICAgfSk7XG5cbiAgICAgIHJldHVybiB0aGVyYXBpc3Q7XG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIGxvZ2dlci5lcnJvcignRXJyb3IgY3JlYXRpbmcgdGhlcmFwaXN0Jywge1xuICAgICAgICBlbWFpbDogZGF0YS5lbWFpbCxcbiAgICAgICAgZXJyb3I6IGVycm9yIGluc3RhbmNlb2YgRXJyb3IgPyBlcnJvci5tZXNzYWdlIDogU3RyaW5nKGVycm9yKSxcbiAgICAgIH0pO1xuICAgICAgdGhyb3cgZXJyb3I7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEdldCB0aGVyYXBpc3QgYnkgSURcbiAgICogXG4gICAqIEBwYXJhbSB0aGVyYXBpc3RJZCAtIFRoZXJhcGlzdCB1c2VyIElEXG4gICAqIEByZXR1cm5zIFRoZXJhcGlzdCB3aXRoIHByb2ZpbGUgb3IgbnVsbFxuICAgKi9cbiAgYXN5bmMgZ2V0VGhlcmFwaXN0KHRoZXJhcGlzdElkOiBudW1iZXIpOiBQcm9taXNlPGFueT4ge1xuICAgIHRyeSB7XG4gICAgICBsb2dnZXIuaW5mbygnRmV0Y2hpbmcgdGhlcmFwaXN0JywgeyB0aGVyYXBpc3RJZCB9KTtcblxuICAgICAgY29uc3QgdGhlcmFwaXN0ID0gYXdhaXQgdGhpcy5wcmlzbWEudXNlci5maW5kVW5pcXVlKHtcbiAgICAgICAgd2hlcmU6IHsgaWQ6IHRoZXJhcGlzdElkIH0sXG4gICAgICAgIGluY2x1ZGU6IHsgdGhlcmFwaXN0UHJvZmlsZTogdHJ1ZSB9LFxuICAgICAgfSk7XG5cbiAgICAgIGlmICghdGhlcmFwaXN0KSB7XG4gICAgICAgIGxvZ2dlci53YXJuKCdUaGVyYXBpc3Qgbm90IGZvdW5kJywgeyB0aGVyYXBpc3RJZCB9KTtcbiAgICAgICAgcmV0dXJuIG51bGw7XG4gICAgICB9XG5cbiAgICAgIGlmICh0aGVyYXBpc3Qucm9sZSAhPT0gJ3RoZXJhcGlzdCcpIHtcbiAgICAgICAgbG9nZ2VyLndhcm4oJ1VzZXIgaXMgbm90IGEgdGhlcmFwaXN0Jywge1xuICAgICAgICAgIHRoZXJhcGlzdElkLFxuICAgICAgICAgIHJvbGU6IHRoZXJhcGlzdC5yb2xlLFxuICAgICAgICB9KTtcbiAgICAgICAgcmV0dXJuIG51bGw7XG4gICAgICB9XG5cbiAgICAgIHJldHVybiB0aGVyYXBpc3Q7XG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIGxvZ2dlci5lcnJvcignRXJyb3IgZmV0Y2hpbmcgdGhlcmFwaXN0Jywge1xuICAgICAgICB0aGVyYXBpc3RJZCxcbiAgICAgICAgZXJyb3I6IGVycm9yIGluc3RhbmNlb2YgRXJyb3IgPyBlcnJvci5tZXNzYWdlIDogU3RyaW5nKGVycm9yKSxcbiAgICAgIH0pO1xuICAgICAgdGhyb3cgZXJyb3I7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEdldCB0aGVyYXBpc3QgYnkgZW1haWxcbiAgICogXG4gICAqIEBwYXJhbSBlbWFpbCAtIFRoZXJhcGlzdCBlbWFpbFxuICAgKiBAcmV0dXJucyBUaGVyYXBpc3Qgd2l0aCBwcm9maWxlIG9yIG51bGxcbiAgICovXG4gIGFzeW5jIGdldFRoZXJhcGlzdEJ5RW1haWwoZW1haWw6IHN0cmluZyk6IFByb21pc2U8YW55PiB7XG4gICAgdHJ5IHtcbiAgICAgIGxvZ2dlci5pbmZvKCdGZXRjaGluZyB0aGVyYXBpc3QgYnkgZW1haWwnLCB7IGVtYWlsIH0pO1xuXG4gICAgICBjb25zdCB0aGVyYXBpc3QgPSBhd2FpdCB0aGlzLnByaXNtYS51c2VyLmZpbmRVbmlxdWUoe1xuICAgICAgICB3aGVyZTogeyBlbWFpbCB9LFxuICAgICAgICBpbmNsdWRlOiB7IHRoZXJhcGlzdFByb2ZpbGU6IHRydWUgfSxcbiAgICAgIH0pO1xuXG4gICAgICBpZiAoIXRoZXJhcGlzdCkge1xuICAgICAgICBsb2dnZXIud2FybignVGhlcmFwaXN0IG5vdCBmb3VuZCBieSBlbWFpbCcsIHsgZW1haWwgfSk7XG4gICAgICAgIHJldHVybiBudWxsO1xuICAgICAgfVxuXG4gICAgICBpZiAodGhlcmFwaXN0LnJvbGUgIT09ICd0aGVyYXBpc3QnKSB7XG4gICAgICAgIGxvZ2dlci53YXJuKCdVc2VyIGlzIG5vdCBhIHRoZXJhcGlzdCcsIHtcbiAgICAgICAgICBlbWFpbCxcbiAgICAgICAgICByb2xlOiB0aGVyYXBpc3Qucm9sZSxcbiAgICAgICAgfSk7XG4gICAgICAgIHJldHVybiBudWxsO1xuICAgICAgfVxuXG4gICAgICByZXR1cm4gdGhlcmFwaXN0O1xuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBsb2dnZXIuZXJyb3IoJ0Vycm9yIGZldGNoaW5nIHRoZXJhcGlzdCBieSBlbWFpbCcsIHtcbiAgICAgICAgZW1haWwsXG4gICAgICAgIGVycm9yOiBlcnJvciBpbnN0YW5jZW9mIEVycm9yID8gZXJyb3IubWVzc2FnZSA6IFN0cmluZyhlcnJvciksXG4gICAgICB9KTtcbiAgICAgIHRocm93IGVycm9yO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBMaXN0IHRoZXJhcGlzdHMgd2l0aCBvcHRpb25hbCBmaWx0ZXJzXG4gICAqIFxuICAgKiBAcGFyYW0gZmlsdGVycyAtIEZpbHRlciBvcHRpb25zXG4gICAqIEBwYXJhbSBza2lwIC0gTnVtYmVyIG9mIHJlY29yZHMgdG8gc2tpcFxuICAgKiBAcGFyYW0gdGFrZSAtIE51bWJlciBvZiByZWNvcmRzIHRvIHRha2VcbiAgICogQHJldHVybnMgQXJyYXkgb2YgdGhlcmFwaXN0cyB3aXRoIHByb2ZpbGVzXG4gICAqL1xuICBhc3luYyBsaXN0VGhlcmFwaXN0cyhcbiAgICBmaWx0ZXJzPzoge1xuICAgICAgaXNBY3RpdmU/OiBib29sZWFuO1xuICAgICAgYWNjZXB0aW5nTmV3Q2xpZW50cz86IGJvb2xlYW47XG4gICAgICBzcGVjaWFsdGllcz86IHN0cmluZ1tdO1xuICAgICAgc3BlY2lhbHR5Pzogc3RyaW5nO1xuICAgICAgbGFuZ3VhZ2VzPzogc3RyaW5nW107XG4gICAgICBvcmdhbml6YXRpb25JZD86IG51bWJlcjtcbiAgICAgIGxvY2F0aW9uPzogc3RyaW5nO1xuICAgICAgbWluUmF0aW5nPzogbnVtYmVyO1xuICAgICAgbWluUHJpY2U/OiBudW1iZXI7XG4gICAgICBtYXhQcmljZT86IG51bWJlcjtcbiAgICAgIG1pblllYXJzRXhwZXJpZW5jZT86IG51bWJlcjtcbiAgICAgIGdlbmRlcj86IHN0cmluZztcbiAgICAgIGF2YWlsYWJsZURheXM/OiBzdHJpbmdbXTtcbiAgICAgIHNlc3Npb25UeXBlcz86IHN0cmluZ1tdO1xuICAgIH0sXG4gICAgc2tpcDogbnVtYmVyID0gMCxcbiAgICB0YWtlOiBudW1iZXIgPSAyMFxuICApOiBQcm9taXNlPGFueVtdPiB7XG4gICAgdHJ5IHtcbiAgICAgIGxvZ2dlci5pbmZvKCdMaXN0aW5nIHRoZXJhcGlzdHMnLCB7XG4gICAgICAgIHNraXAsXG4gICAgICAgIHRha2UsXG4gICAgICAgIGhhc0ZpbHRlcnM6ICEhZmlsdGVycyxcbiAgICAgICAgZmlsdGVyc1xuICAgICAgfSk7XG5cbiAgICAgIGNvbnN0IHdoZXJlOiBhbnkgPSB7XG4gICAgICAgIHJvbGU6ICd0aGVyYXBpc3QnLFxuICAgICAgfTtcblxuICAgICAgaWYgKGZpbHRlcnM/LmlzQWN0aXZlICE9PSB1bmRlZmluZWQpIHtcbiAgICAgICAgd2hlcmUuaXNBY3RpdmUgPSBmaWx0ZXJzLmlzQWN0aXZlO1xuICAgICAgfVxuXG4gICAgICBpZiAoZmlsdGVycz8ub3JnYW5pemF0aW9uSWQgIT09IHVuZGVmaW5lZCkge1xuICAgICAgICB3aGVyZS5vcmdhbml6YXRpb25JZCA9IGZpbHRlcnMub3JnYW5pemF0aW9uSWQ7XG4gICAgICB9XG5cbiAgICAgIGlmIChmaWx0ZXJzPy5nZW5kZXIgJiYgZmlsdGVycy5nZW5kZXIudHJpbSgpICE9PSAnJykge1xuICAgICAgICB3aGVyZS5nZW5kZXIgPSB7IGVxdWFsczogZmlsdGVycy5nZW5kZXIsIG1vZGU6ICdpbnNlbnNpdGl2ZScgfTtcbiAgICAgIH1cblxuICAgICAgLy8gQnVpbGQgdGhlcmFwaXN0UHJvZmlsZSBmaWx0ZXJzXG4gICAgICBjb25zdCBwcm9maWxlV2hlcmU6IGFueSA9IHt9O1xuXG4gICAgICBpZiAoZmlsdGVycz8uYWNjZXB0aW5nTmV3Q2xpZW50cyAhPT0gdW5kZWZpbmVkKSB7XG4gICAgICAgIHByb2ZpbGVXaGVyZS5hY2NlcHRpbmdOZXdDbGllbnRzID0gZmlsdGVycy5hY2NlcHRpbmdOZXdDbGllbnRzO1xuICAgICAgfVxuXG4gICAgICBpZiAoZmlsdGVycz8uc3BlY2lhbHRpZXMgJiYgZmlsdGVycy5zcGVjaWFsdGllcy5sZW5ndGggPiAwKSB7XG4gICAgICAgIHByb2ZpbGVXaGVyZS5jbGluaWNhbFNwZWNpYWx0aWVzID0ge1xuICAgICAgICAgIGhhc1NvbWU6IGZpbHRlcnMuc3BlY2lhbHRpZXMsXG4gICAgICAgIH07XG4gICAgICB9XG5cbiAgICAgIGlmIChmaWx0ZXJzPy5zcGVjaWFsdHkgJiYgZmlsdGVycy5zcGVjaWFsdHkudHJpbSgpICE9PSAnJykge1xuICAgICAgICAvLyBVc2UgYXJyYXlfY29udGFpbnMgZm9yIHBhcnRpYWwgbWF0Y2hpbmdcbiAgICAgICAgcHJvZmlsZVdoZXJlLmNsaW5pY2FsU3BlY2lhbHRpZXMgPSB7XG4gICAgICAgICAgaGFzOiBmaWx0ZXJzLnNwZWNpYWx0eSxcbiAgICAgICAgfTtcbiAgICAgIH1cblxuICAgICAgaWYgKGZpbHRlcnM/Lmxhbmd1YWdlcyAmJiBmaWx0ZXJzLmxhbmd1YWdlcy5sZW5ndGggPiAwKSB7XG4gICAgICAgIHByb2ZpbGVXaGVyZS5sYW5ndWFnZXNTcG9rZW4gPSB7XG4gICAgICAgICAgaGFzU29tZTogZmlsdGVycy5sYW5ndWFnZXMsXG4gICAgICAgIH07XG4gICAgICB9XG5cbiAgICAgIGlmIChmaWx0ZXJzPy5sb2NhdGlvbiAmJiBmaWx0ZXJzLmxvY2F0aW9uLnRyaW0oKSAhPT0gJycpIHtcbiAgICAgICAgcHJvZmlsZVdoZXJlLmxvY2F0aW9uID0ge1xuICAgICAgICAgIGNvbnRhaW5zOiBmaWx0ZXJzLmxvY2F0aW9uLFxuICAgICAgICAgIG1vZGU6ICdpbnNlbnNpdGl2ZSdcbiAgICAgICAgfTtcbiAgICAgIH1cblxuICAgICAgaWYgKGZpbHRlcnM/Lm1pblJhdGluZyAhPT0gdW5kZWZpbmVkKSB7XG4gICAgICAgIHByb2ZpbGVXaGVyZS5yYXRpbmcgPSB7XG4gICAgICAgICAgZ3RlOiBmaWx0ZXJzLm1pblJhdGluZ1xuICAgICAgICB9O1xuICAgICAgfVxuXG4gICAgICBpZiAoZmlsdGVycz8ubWluUHJpY2UgIT09IHVuZGVmaW5lZCB8fCBmaWx0ZXJzPy5tYXhQcmljZSAhPT0gdW5kZWZpbmVkKSB7XG4gICAgICAgIHByb2ZpbGVXaGVyZS5zZXNzaW9uRmVlcyA9IHt9O1xuICAgICAgICBpZiAoZmlsdGVycz8ubWluUHJpY2UgIT09IHVuZGVmaW5lZCkge1xuICAgICAgICAgIHByb2ZpbGVXaGVyZS5zZXNzaW9uRmVlcy5ndGUgPSBmaWx0ZXJzLm1pblByaWNlO1xuICAgICAgICB9XG4gICAgICAgIGlmIChmaWx0ZXJzPy5tYXhQcmljZSAhPT0gdW5kZWZpbmVkKSB7XG4gICAgICAgICAgcHJvZmlsZVdoZXJlLnNlc3Npb25GZWVzLmx0ZSA9IGZpbHRlcnMubWF4UHJpY2U7XG4gICAgICAgIH1cbiAgICAgIH1cblxuICAgICAgaWYgKGZpbHRlcnM/Lm1pblllYXJzRXhwZXJpZW5jZSAhPT0gdW5kZWZpbmVkKSB7XG4gICAgICAgIHByb2ZpbGVXaGVyZS55ZWFyc09mRXhwZXJpZW5jZSA9IHtcbiAgICAgICAgICBndGU6IGZpbHRlcnMubWluWWVhcnNFeHBlcmllbmNlXG4gICAgICAgIH07XG4gICAgICB9XG5cbiAgICAgIC8vIEFwcGx5IHByb2ZpbGUgZmlsdGVycyBpZiBhbnkgZXhpc3RcbiAgICAgIGlmIChPYmplY3Qua2V5cyhwcm9maWxlV2hlcmUpLmxlbmd0aCA+IDApIHtcbiAgICAgICAgd2hlcmUudGhlcmFwaXN0UHJvZmlsZSA9IHByb2ZpbGVXaGVyZTtcbiAgICAgIH1cblxuICAgICAgY29uc3QgdGhlcmFwaXN0cyA9IGF3YWl0IHRoaXMucHJpc21hLnVzZXIuZmluZE1hbnkoe1xuICAgICAgICB3aGVyZSxcbiAgICAgICAgaW5jbHVkZTogeyB0aGVyYXBpc3RQcm9maWxlOiB0cnVlIH0sXG4gICAgICAgIHNraXAsXG4gICAgICAgIHRha2UsXG4gICAgICAgIG9yZGVyQnk6IHsgY3JlYXRlZEF0OiAnZGVzYycgfSxcbiAgICAgIH0pO1xuXG4gICAgICAvLyBQb3N0LWZpbHRlciBmb3IgYXZhaWxhYmxlRGF5cyAocmVxdWlyZXMgY2hlY2tpbmcgSlNPTiB3ZWVrbHlTY2hlZHVsZSlcbiAgICAgIGxldCBmaWx0ZXJlZFRoZXJhcGlzdHMgPSB0aGVyYXBpc3RzO1xuICAgICAgaWYgKGZpbHRlcnM/LmF2YWlsYWJsZURheXMgJiYgZmlsdGVycy5hdmFpbGFibGVEYXlzLmxlbmd0aCA+IDApIHtcbiAgICAgICAgZmlsdGVyZWRUaGVyYXBpc3RzID0gdGhlcmFwaXN0cy5maWx0ZXIodGhlcmFwaXN0ID0+IHtcbiAgICAgICAgICBjb25zdCBzY2hlZHVsZSA9IHRoZXJhcGlzdC50aGVyYXBpc3RQcm9maWxlPy53ZWVrbHlTY2hlZHVsZSBhcyBhbnk7XG4gICAgICAgICAgaWYgKCFzY2hlZHVsZSkgcmV0dXJuIGZhbHNlO1xuICAgICAgICAgIFxuICAgICAgICAgIHJldHVybiBmaWx0ZXJzLmF2YWlsYWJsZURheXMhLnNvbWUoZGF5ID0+IHtcbiAgICAgICAgICAgIGNvbnN0IGRheVNjaGVkdWxlID0gc2NoZWR1bGVbZGF5LnRvTG93ZXJDYXNlKCldO1xuICAgICAgICAgICAgcmV0dXJuIGRheVNjaGVkdWxlICYmIGRheVNjaGVkdWxlLmlzQXZhaWxhYmxlO1xuICAgICAgICAgIH0pO1xuICAgICAgICB9KTtcbiAgICAgIH1cblxuICAgICAgbG9nZ2VyLmluZm8oJ1RoZXJhcGlzdHMgbGlzdGVkIHN1Y2Nlc3NmdWxseScsIHtcbiAgICAgICAgY291bnQ6IGZpbHRlcmVkVGhlcmFwaXN0cy5sZW5ndGgsXG4gICAgICAgIHRvdGFsQmVmb3JlRmlsdGVyOiB0aGVyYXBpc3RzLmxlbmd0aFxuICAgICAgfSk7XG5cbiAgICAgIHJldHVybiBmaWx0ZXJlZFRoZXJhcGlzdHM7XG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIGxvZ2dlci5lcnJvcignRXJyb3IgbGlzdGluZyB0aGVyYXBpc3RzJywge1xuICAgICAgICBza2lwLFxuICAgICAgICB0YWtlLFxuICAgICAgICBlcnJvcjogZXJyb3IgaW5zdGFuY2VvZiBFcnJvciA/IGVycm9yLm1lc3NhZ2UgOiBTdHJpbmcoZXJyb3IpLFxuICAgICAgfSk7XG4gICAgICB0aHJvdyBlcnJvcjtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogQ291bnQgdGhlcmFwaXN0cyB3aXRoIG9wdGlvbmFsIGZpbHRlcnNcbiAgICogXG4gICAqIEBwYXJhbSBmaWx0ZXJzIC0gRmlsdGVyIG9wdGlvbnNcbiAgICogQHJldHVybnMgVG90YWwgY291bnQgb2YgdGhlcmFwaXN0c1xuICAgKi9cbiAgYXN5bmMgY291bnRUaGVyYXBpc3RzKGZpbHRlcnM/OiB7XG4gICAgaXNBY3RpdmU/OiBib29sZWFuO1xuICAgIGFjY2VwdGluZ05ld0NsaWVudHM/OiBib29sZWFuO1xuICAgIG9yZ2FuaXphdGlvbklkPzogbnVtYmVyO1xuICAgIHNwZWNpYWx0aWVzPzogc3RyaW5nW107XG4gICAgc3BlY2lhbHR5Pzogc3RyaW5nO1xuICAgIGxhbmd1YWdlcz86IHN0cmluZ1tdO1xuICAgIGxvY2F0aW9uPzogc3RyaW5nO1xuICAgIG1pblJhdGluZz86IG51bWJlcjtcbiAgICBtaW5QcmljZT86IG51bWJlcjtcbiAgICBtYXhQcmljZT86IG51bWJlcjtcbiAgICBtaW5ZZWFyc0V4cGVyaWVuY2U/OiBudW1iZXI7XG4gICAgZ2VuZGVyPzogc3RyaW5nO1xuICB9KTogUHJvbWlzZTxudW1iZXI+IHtcbiAgICB0cnkge1xuICAgICAgY29uc3Qgd2hlcmU6IGFueSA9IHtcbiAgICAgICAgcm9sZTogJ3RoZXJhcGlzdCcsXG4gICAgICB9O1xuXG4gICAgICBpZiAoZmlsdGVycz8uaXNBY3RpdmUgIT09IHVuZGVmaW5lZCkge1xuICAgICAgICB3aGVyZS5pc0FjdGl2ZSA9IGZpbHRlcnMuaXNBY3RpdmU7XG4gICAgICB9XG5cbiAgICAgIGlmIChmaWx0ZXJzPy5vcmdhbml6YXRpb25JZCAhPT0gdW5kZWZpbmVkKSB7XG4gICAgICAgIHdoZXJlLm9yZ2FuaXphdGlvbklkID0gZmlsdGVycy5vcmdhbml6YXRpb25JZDtcbiAgICAgIH1cblxuICAgICAgaWYgKGZpbHRlcnM/LmdlbmRlciAmJiBmaWx0ZXJzLmdlbmRlci50cmltKCkgIT09ICcnKSB7XG4gICAgICAgIHdoZXJlLmdlbmRlciA9IHsgZXF1YWxzOiBmaWx0ZXJzLmdlbmRlciwgbW9kZTogJ2luc2Vuc2l0aXZlJyB9O1xuICAgICAgfVxuXG4gICAgICAvLyBCdWlsZCB0aGVyYXBpc3RQcm9maWxlIGZpbHRlcnNcbiAgICAgIGNvbnN0IHByb2ZpbGVXaGVyZTogYW55ID0ge307XG5cbiAgICAgIGlmIChmaWx0ZXJzPy5hY2NlcHRpbmdOZXdDbGllbnRzICE9PSB1bmRlZmluZWQpIHtcbiAgICAgICAgcHJvZmlsZVdoZXJlLmFjY2VwdGluZ05ld0NsaWVudHMgPSBmaWx0ZXJzLmFjY2VwdGluZ05ld0NsaWVudHM7XG4gICAgICB9XG5cbiAgICAgIGlmIChmaWx0ZXJzPy5zcGVjaWFsdGllcyAmJiBmaWx0ZXJzLnNwZWNpYWx0aWVzLmxlbmd0aCA+IDApIHtcbiAgICAgICAgcHJvZmlsZVdoZXJlLmNsaW5pY2FsU3BlY2lhbHRpZXMgPSB7XG4gICAgICAgICAgaGFzU29tZTogZmlsdGVycy5zcGVjaWFsdGllcyxcbiAgICAgICAgfTtcbiAgICAgIH1cblxuICAgICAgaWYgKGZpbHRlcnM/LnNwZWNpYWx0eSAmJiBmaWx0ZXJzLnNwZWNpYWx0eS50cmltKCkgIT09ICcnKSB7XG4gICAgICAgIHByb2ZpbGVXaGVyZS5jbGluaWNhbFNwZWNpYWx0aWVzID0ge1xuICAgICAgICAgIGhhczogZmlsdGVycy5zcGVjaWFsdHksXG4gICAgICAgIH07XG4gICAgICB9XG5cbiAgICAgIGlmIChmaWx0ZXJzPy5sYW5ndWFnZXMgJiYgZmlsdGVycy5sYW5ndWFnZXMubGVuZ3RoID4gMCkge1xuICAgICAgICBwcm9maWxlV2hlcmUubGFuZ3VhZ2VzU3Bva2VuID0ge1xuICAgICAgICAgIGhhc1NvbWU6IGZpbHRlcnMubGFuZ3VhZ2VzLFxuICAgICAgICB9O1xuICAgICAgfVxuXG4gICAgICBpZiAoZmlsdGVycz8ubG9jYXRpb24gJiYgZmlsdGVycy5sb2NhdGlvbi50cmltKCkgIT09ICcnKSB7XG4gICAgICAgIHByb2ZpbGVXaGVyZS5sb2NhdGlvbiA9IHtcbiAgICAgICAgICBjb250YWluczogZmlsdGVycy5sb2NhdGlvbixcbiAgICAgICAgICBtb2RlOiAnaW5zZW5zaXRpdmUnXG4gICAgICAgIH07XG4gICAgICB9XG5cbiAgICAgIGlmIChmaWx0ZXJzPy5taW5SYXRpbmcgIT09IHVuZGVmaW5lZCkge1xuICAgICAgICBwcm9maWxlV2hlcmUucmF0aW5nID0ge1xuICAgICAgICAgIGd0ZTogZmlsdGVycy5taW5SYXRpbmdcbiAgICAgICAgfTtcbiAgICAgIH1cblxuICAgICAgaWYgKGZpbHRlcnM/Lm1pblByaWNlICE9PSB1bmRlZmluZWQgfHwgZmlsdGVycz8ubWF4UHJpY2UgIT09IHVuZGVmaW5lZCkge1xuICAgICAgICBwcm9maWxlV2hlcmUuc2Vzc2lvbkZlZXMgPSB7fTtcbiAgICAgICAgaWYgKGZpbHRlcnM/Lm1pblByaWNlICE9PSB1bmRlZmluZWQpIHtcbiAgICAgICAgICBwcm9maWxlV2hlcmUuc2Vzc2lvbkZlZXMuZ3RlID0gZmlsdGVycy5taW5QcmljZTtcbiAgICAgICAgfVxuICAgICAgICBpZiAoZmlsdGVycz8ubWF4UHJpY2UgIT09IHVuZGVmaW5lZCkge1xuICAgICAgICAgIHByb2ZpbGVXaGVyZS5zZXNzaW9uRmVlcy5sdGUgPSBmaWx0ZXJzLm1heFByaWNlO1xuICAgICAgICB9XG4gICAgICB9XG5cbiAgICAgIGlmIChmaWx0ZXJzPy5taW5ZZWFyc0V4cGVyaWVuY2UgIT09IHVuZGVmaW5lZCkge1xuICAgICAgICBwcm9maWxlV2hlcmUueWVhcnNPZkV4cGVyaWVuY2UgPSB7XG4gICAgICAgICAgZ3RlOiBmaWx0ZXJzLm1pblllYXJzRXhwZXJpZW5jZVxuICAgICAgICB9O1xuICAgICAgfVxuXG4gICAgICAvLyBBcHBseSBwcm9maWxlIGZpbHRlcnMgaWYgYW55IGV4aXN0XG4gICAgICBpZiAoT2JqZWN0LmtleXMocHJvZmlsZVdoZXJlKS5sZW5ndGggPiAwKSB7XG4gICAgICAgIHdoZXJlLnRoZXJhcGlzdFByb2ZpbGUgPSBwcm9maWxlV2hlcmU7XG4gICAgICB9XG5cbiAgICAgIGNvbnN0IGNvdW50ID0gYXdhaXQgdGhpcy5wcmlzbWEudXNlci5jb3VudCh7IHdoZXJlIH0pO1xuXG4gICAgICBsb2dnZXIuaW5mbygnVGhlcmFwaXN0cyBjb3VudGVkJywgeyBjb3VudCB9KTtcblxuICAgICAgcmV0dXJuIGNvdW50O1xuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBsb2dnZXIuZXJyb3IoJ0Vycm9yIGNvdW50aW5nIHRoZXJhcGlzdHMnLCB7XG4gICAgICAgIGVycm9yOiBlcnJvciBpbnN0YW5jZW9mIEVycm9yID8gZXJyb3IubWVzc2FnZSA6IFN0cmluZyhlcnJvciksXG4gICAgICB9KTtcbiAgICAgIHRocm93IGVycm9yO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBVcGRhdGUgdGhlcmFwaXN0XG4gICAqIFxuICAgKiBAcGFyYW0gdGhlcmFwaXN0SWQgLSBUaGVyYXBpc3QgdXNlciBJRFxuICAgKiBAcGFyYW0gZGF0YSAtIFVwZGF0ZSBkYXRhXG4gICAqIEByZXR1cm5zIFVwZGF0ZWQgdGhlcmFwaXN0IHdpdGggcHJvZmlsZVxuICAgKi9cbiAgYXN5bmMgdXBkYXRlVGhlcmFwaXN0KFxuICAgIHRoZXJhcGlzdElkOiBudW1iZXIsXG4gICAgZGF0YTogVXBkYXRlVGhlcmFwaXN0SW5wdXRcbiAgKTogUHJvbWlzZTxhbnk+IHtcbiAgICB0cnkge1xuICAgICAgbG9nZ2VyLmluZm8oJ1VwZGF0aW5nIHRoZXJhcGlzdCcsIHtcbiAgICAgICAgdGhlcmFwaXN0SWQsXG4gICAgICAgIGZpZWxkc1RvVXBkYXRlOiBPYmplY3Qua2V5cyhkYXRhKSxcbiAgICAgIH0pO1xuXG4gICAgICAvLyBTZXBhcmF0ZSB1c2VyIGFuZCBwcm9maWxlIGZpZWxkc1xuICAgICAgY29uc3QgdXNlckZpZWxkczogYW55ID0ge307XG4gICAgICBjb25zdCBwcm9maWxlRmllbGRzOiBhbnkgPSB7fTtcblxuICAgICAgaWYgKGRhdGEuZmlyc3ROYW1lICE9PSB1bmRlZmluZWQpIHVzZXJGaWVsZHMuZmlyc3ROYW1lID0gZGF0YS5maXJzdE5hbWU7XG4gICAgICBpZiAoZGF0YS5sYXN0TmFtZSAhPT0gdW5kZWZpbmVkKSB1c2VyRmllbGRzLmxhc3ROYW1lID0gZGF0YS5sYXN0TmFtZTtcbiAgICAgIGlmIChkYXRhLmlzQWN0aXZlICE9PSB1bmRlZmluZWQpIHVzZXJGaWVsZHMuaXNBY3RpdmUgPSBkYXRhLmlzQWN0aXZlO1xuICAgICAgaWYgKGRhdGEucHJvZmlsZVBob3RvICE9PSB1bmRlZmluZWQpIHVzZXJGaWVsZHMucHJvZmlsZVBob3RvID0gZGF0YS5wcm9maWxlUGhvdG87XG5cbiAgICAgIGlmIChkYXRhLmxpY2Vuc2VOdW1iZXIgIT09IHVuZGVmaW5lZClcbiAgICAgICAgcHJvZmlsZUZpZWxkcy5saWNlbnNlTnVtYmVyID0gZGF0YS5saWNlbnNlTnVtYmVyO1xuICAgICAgaWYgKGRhdGEubGljZW5zZVN0YXRlICE9PSB1bmRlZmluZWQpXG4gICAgICAgIHByb2ZpbGVGaWVsZHMubGljZW5zZVN0YXRlID0gZGF0YS5saWNlbnNlU3RhdGU7XG4gICAgICBpZiAoZGF0YS5ucGkgIT09IHVuZGVmaW5lZCkgcHJvZmlsZUZpZWxkcy5ucGkgPSBkYXRhLm5waTtcbiAgICAgIGlmIChkYXRhLmNsaW5pY2FsU3BlY2lhbHRpZXMgIT09IHVuZGVmaW5lZClcbiAgICAgICAgcHJvZmlsZUZpZWxkcy5jbGluaWNhbFNwZWNpYWx0aWVzID0gZGF0YS5jbGluaWNhbFNwZWNpYWx0aWVzO1xuICAgICAgaWYgKGRhdGEudGhlcmFwZXV0aWNNb2RhbGl0aWVzICE9PSB1bmRlZmluZWQpXG4gICAgICAgIHByb2ZpbGVGaWVsZHMudGhlcmFwZXV0aWNNb2RhbGl0aWVzID0gZGF0YS50aGVyYXBldXRpY01vZGFsaXRpZXM7XG4gICAgICBpZiAoZGF0YS5sYW5ndWFnZXNTcG9rZW4gIT09IHVuZGVmaW5lZClcbiAgICAgICAgcHJvZmlsZUZpZWxkcy5sYW5ndWFnZXNTcG9rZW4gPSBkYXRhLmxhbmd1YWdlc1Nwb2tlbjtcbiAgICAgIGlmIChkYXRhLnNlc3Npb25MZW5ndGhzT2ZmZXJlZCAhPT0gdW5kZWZpbmVkKVxuICAgICAgICBwcm9maWxlRmllbGRzLnNlc3Npb25MZW5ndGhzT2ZmZXJlZCA9IGRhdGEuc2Vzc2lvbkxlbmd0aHNPZmZlcmVkO1xuICAgICAgaWYgKGRhdGEuYWNjZXB0ZWRJbnN1cmFuY2VzICE9PSB1bmRlZmluZWQpXG4gICAgICAgIHByb2ZpbGVGaWVsZHMuYWNjZXB0ZWRJbnN1cmFuY2VzID0gZGF0YS5hY2NlcHRlZEluc3VyYW5jZXM7XG4gICAgICBpZiAoZGF0YS5iaW8gIT09IHVuZGVmaW5lZCkgcHJvZmlsZUZpZWxkcy5iaW8gPSBkYXRhLmJpbztcbiAgICAgIGlmIChkYXRhLnllYXJzT2ZFeHBlcmllbmNlICE9PSB1bmRlZmluZWQpXG4gICAgICAgIHByb2ZpbGVGaWVsZHMueWVhcnNPZkV4cGVyaWVuY2UgPSBkYXRhLnllYXJzT2ZFeHBlcmllbmNlO1xuICAgICAgaWYgKGRhdGEuYWNjZXB0aW5nTmV3Q2xpZW50cyAhPT0gdW5kZWZpbmVkKVxuICAgICAgICBwcm9maWxlRmllbGRzLmFjY2VwdGluZ05ld0NsaWVudHMgPSBkYXRhLmFjY2VwdGluZ05ld0NsaWVudHM7XG4gICAgICBpZiAoZGF0YS53ZWVrbHlTY2hlZHVsZSAhPT0gdW5kZWZpbmVkKVxuICAgICAgICBwcm9maWxlRmllbGRzLndlZWtseVNjaGVkdWxlID0gZGF0YS53ZWVrbHlTY2hlZHVsZTtcbiAgICAgIGlmIChkYXRhLnRpbWV6b25lICE9PSB1bmRlZmluZWQpIHByb2ZpbGVGaWVsZHMudGltZXpvbmUgPSBkYXRhLnRpbWV6b25lO1xuXG4gICAgICBjb25zdCB0aGVyYXBpc3QgPSBhd2FpdCB0aGlzLnByaXNtYS51c2VyLnVwZGF0ZSh7XG4gICAgICAgIHdoZXJlOiB7IGlkOiB0aGVyYXBpc3RJZCB9LFxuICAgICAgICBkYXRhOiB7XG4gICAgICAgICAgLi4udXNlckZpZWxkcyxcbiAgICAgICAgICAuLi4oT2JqZWN0LmtleXMocHJvZmlsZUZpZWxkcykubGVuZ3RoID4gMCAmJiB7XG4gICAgICAgICAgICB0aGVyYXBpc3RQcm9maWxlOiB7XG4gICAgICAgICAgICAgIHVwZGF0ZTogcHJvZmlsZUZpZWxkcyxcbiAgICAgICAgICAgIH0sXG4gICAgICAgICAgfSksXG4gICAgICAgIH0sXG4gICAgICAgIGluY2x1ZGU6IHsgdGhlcmFwaXN0UHJvZmlsZTogdHJ1ZSB9LFxuICAgICAgfSk7XG5cbiAgICAgIGxvZ2dlci5pbmZvKCdUaGVyYXBpc3QgdXBkYXRlZCBzdWNjZXNzZnVsbHknLCB7IHRoZXJhcGlzdElkIH0pO1xuXG4gICAgICByZXR1cm4gdGhlcmFwaXN0O1xuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBsb2dnZXIuZXJyb3IoJ0Vycm9yIHVwZGF0aW5nIHRoZXJhcGlzdCcsIHtcbiAgICAgICAgdGhlcmFwaXN0SWQsXG4gICAgICAgIGVycm9yOiBlcnJvciBpbnN0YW5jZW9mIEVycm9yID8gZXJyb3IubWVzc2FnZSA6IFN0cmluZyhlcnJvciksXG4gICAgICB9KTtcbiAgICAgIHRocm93IGVycm9yO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBEZWxldGUgdGhlcmFwaXN0XG4gICAqIFxuICAgKiBAcGFyYW0gdGhlcmFwaXN0SWQgLSBUaGVyYXBpc3QgdXNlciBJRFxuICAgKi9cbiAgYXN5bmMgZGVsZXRlVGhlcmFwaXN0KHRoZXJhcGlzdElkOiBudW1iZXIpOiBQcm9taXNlPHZvaWQ+IHtcbiAgICB0cnkge1xuICAgICAgbG9nZ2VyLmluZm8oJ0RlbGV0aW5nIHRoZXJhcGlzdCcsIHsgdGhlcmFwaXN0SWQgfSk7XG5cbiAgICAgIC8vIENhc2NhZGUgZGVsZXRlIHdpbGwgaGFuZGxlIFRoZXJhcGlzdFByb2ZpbGUgZHVlIHRvIG9uRGVsZXRlOiBDYXNjYWRlXG4gICAgICBhd2FpdCB0aGlzLnByaXNtYS51c2VyLmRlbGV0ZSh7XG4gICAgICAgIHdoZXJlOiB7IGlkOiB0aGVyYXBpc3RJZCB9LFxuICAgICAgfSk7XG5cbiAgICAgIGxvZ2dlci5pbmZvKCdUaGVyYXBpc3QgZGVsZXRlZCBzdWNjZXNzZnVsbHknLCB7IHRoZXJhcGlzdElkIH0pO1xuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBsb2dnZXIuZXJyb3IoJ0Vycm9yIGRlbGV0aW5nIHRoZXJhcGlzdCcsIHtcbiAgICAgICAgdGhlcmFwaXN0SWQsXG4gICAgICAgIGVycm9yOiBlcnJvciBpbnN0YW5jZW9mIEVycm9yID8gZXJyb3IubWVzc2FnZSA6IFN0cmluZyhlcnJvciksXG4gICAgICB9KTtcbiAgICAgIHRocm93IGVycm9yO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBDaGVjayBpZiB0aGVyYXBpc3QgZXhpc3RzXG4gICAqIFxuICAgKiBAcGFyYW0gdGhlcmFwaXN0SWQgLSBUaGVyYXBpc3QgdXNlciBJRFxuICAgKiBAcmV0dXJucyB0cnVlIGlmIHRoZXJhcGlzdCBleGlzdHNcbiAgICovXG4gIGFzeW5jIHRoZXJhcGlzdEV4aXN0cyh0aGVyYXBpc3RJZDogbnVtYmVyKTogUHJvbWlzZTxib29sZWFuPiB7XG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IHRoZXJhcGlzdCA9IGF3YWl0IHRoaXMucHJpc21hLnVzZXIuZmluZFVuaXF1ZSh7XG4gICAgICAgIHdoZXJlOiB7IGlkOiB0aGVyYXBpc3RJZCB9LFxuICAgICAgfSk7XG5cbiAgICAgIHJldHVybiB0aGVyYXBpc3Q/LnJvbGUgPT09ICd0aGVyYXBpc3QnO1xuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBsb2dnZXIuZXJyb3IoJ0Vycm9yIGNoZWNraW5nIHRoZXJhcGlzdCBleGlzdGVuY2UnLCB7XG4gICAgICAgIHRoZXJhcGlzdElkLFxuICAgICAgICBlcnJvcjogZXJyb3IgaW5zdGFuY2VvZiBFcnJvciA/IGVycm9yLm1lc3NhZ2UgOiBTdHJpbmcoZXJyb3IpLFxuICAgICAgfSk7XG4gICAgICByZXR1cm4gZmFsc2U7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIENoZWNrIGZvciBkdXBsaWNhdGUgdGhlcmFwaXN0IGJ5IG5hbWUgYW5kIGxvY2F0aW9uXG4gICAqIFxuICAgKiBAcGFyYW0gZmlyc3ROYW1lIC0gRmlyc3QgbmFtZVxuICAgKiBAcGFyYW0gbGFzdE5hbWUgLSBMYXN0IG5hbWVcbiAgICogQHBhcmFtIGxvY2F0aW9uIC0gTG9jYXRpb25cbiAgICogQHBhcmFtIGV4Y2x1ZGVJZCAtIFRoZXJhcGlzdCBJRCB0byBleGNsdWRlIGZyb20gY2hlY2tcbiAgICogQHJldHVybnMgdHJ1ZSBpZiBkdXBsaWNhdGUgZXhpc3RzXG4gICAqL1xuICBhc3luYyBjaGVja0R1cGxpY2F0ZVRoZXJhcGlzdChcbiAgICBmaXJzdE5hbWU6IHN0cmluZyxcbiAgICBsYXN0TmFtZTogc3RyaW5nLFxuICAgIGxvY2F0aW9uOiBzdHJpbmcsXG4gICAgZXhjbHVkZUlkPzogbnVtYmVyXG4gICk6IFByb21pc2U8Ym9vbGVhbj4ge1xuICAgIHRyeSB7XG4gICAgICBjb25zdCB3aGVyZTogYW55ID0ge1xuICAgICAgICByb2xlOiAndGhlcmFwaXN0JyxcbiAgICAgICAgZmlyc3ROYW1lLFxuICAgICAgICBsYXN0TmFtZSxcbiAgICAgICAgdGhlcmFwaXN0UHJvZmlsZToge1xuICAgICAgICAgIGxvY2F0aW9uLFxuICAgICAgICB9LFxuICAgICAgfTtcblxuICAgICAgaWYgKGV4Y2x1ZGVJZCkge1xuICAgICAgICB3aGVyZS5pZCA9IHsgbm90OiBleGNsdWRlSWQgfTtcbiAgICAgIH1cblxuICAgICAgY29uc3QgY291bnQgPSBhd2FpdCB0aGlzLnByaXNtYS51c2VyLmNvdW50KHsgd2hlcmUgfSk7XG5cbiAgICAgIHJldHVybiBjb3VudCA+IDA7XG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIGxvZ2dlci5lcnJvcignRXJyb3IgY2hlY2tpbmcgZHVwbGljYXRlIHRoZXJhcGlzdCcsIHtcbiAgICAgICAgZmlyc3ROYW1lLFxuICAgICAgICBsYXN0TmFtZSxcbiAgICAgICAgbG9jYXRpb24sXG4gICAgICAgIGVycm9yOiBlcnJvciBpbnN0YW5jZW9mIEVycm9yID8gZXJyb3IubWVzc2FnZSA6IFN0cmluZyhlcnJvciksXG4gICAgICB9KTtcbiAgICAgIHJldHVybiBmYWxzZTtcbiAgICB9XG4gIH1cbn1cbiJdfQ==