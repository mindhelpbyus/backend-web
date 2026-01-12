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
                            profilePhoto: data.profilePhoto,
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
            });
            const where = {
                role: 'therapist',
            };
            if (filters?.isActive !== undefined) {
                where.isActive = filters.isActive;
            }
            if (filters?.organizationId !== undefined) {
                where.organizationId = filters.organizationId;
            }
            if (filters?.acceptingNewClients !== undefined) {
                where.therapistProfile = {
                    acceptingNewClients: filters.acceptingNewClients,
                };
            }
            if (filters?.specialties && filters.specialties.length > 0) {
                where.therapistProfile = {
                    ...where.therapistProfile,
                    clinicalSpecialties: {
                        hasSome: filters.specialties,
                    },
                };
            }
            if (filters?.languages && filters.languages.length > 0) {
                where.therapistProfile = {
                    ...where.therapistProfile,
                    languagesSpoken: {
                        hasSome: filters.languages,
                    },
                };
            }
            const therapists = await this.prisma.user.findMany({
                where,
                include: { therapistProfile: true },
                skip,
                take,
                orderBy: { createdAt: 'desc' },
            });
            logger.info('Therapists listed successfully', {
                count: therapists.length,
            });
            return therapists;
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
            if (filters?.isActive !== undefined) {
                where.isActive = filters.isActive;
            }
            if (filters?.organizationId !== undefined) {
                where.organizationId = filters.organizationId;
            }
            if (filters?.acceptingNewClients !== undefined) {
                where.therapistProfile = {
                    acceptingNewClients: filters.acceptingNewClients,
                };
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
            if (data.profilePhoto !== undefined)
                profileFields.profilePhoto = data.profilePhoto;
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
            return therapist?.role === 'therapist';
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
//# sourceMappingURL=therapist-service.js.map