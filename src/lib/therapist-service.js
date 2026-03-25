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
const library_1 = require("@prisma/client/runtime/library");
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
            if (error instanceof library_1.PrismaClientKnownRequestError &&
                error.code === 'P2002') {
                logger.warn('Therapist already exists, returning existing record', {
                    email: data.email,
                });
                const existing = await this.prisma.user.findUnique({
                    where: { email: data.email },
                    include: { therapistProfile: true },
                });
                if (existing)
                    return existing;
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
            if (data.gender !== undefined)
                userFields.gender = data.gender;
            if (data.phone !== undefined)
                userFields.phone = data.phone;
            if (data.title !== undefined)
                profileFields.title = data.title;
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
            if (data.sessionFees !== undefined)
                profileFields.sessionFees = data.sessionFees;
            if (data.introFee !== undefined)
                profileFields.introFee = data.introFee;
            if (data.regularFee !== undefined)
                profileFields.regularFee = data.regularFee;
            if (data.bio !== undefined)
                profileFields.bio = data.bio;
            if (data.location !== undefined)
                profileFields.location = data.location;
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
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoidGhlcmFwaXN0LXNlcnZpY2UuanMiLCJzb3VyY2VSb290IjoiIiwic291cmNlcyI6WyJ0aGVyYXBpc3Qtc2VydmljZS50cyJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiO0FBQUE7Ozs7OztHQU1HOzs7QUFHSCw0REFBK0U7QUFDL0UsNkNBQWdEO0FBRWhELE1BQU0sTUFBTSxHQUFHLElBQUEscUJBQVksRUFBQyxrQkFBa0IsQ0FBQyxDQUFDO0FBdURoRCxNQUFhLGdCQUFnQjtJQUMzQixZQUFvQixNQUFvQjtRQUFwQixXQUFNLEdBQU4sTUFBTSxDQUFjO0lBQUcsQ0FBQztJQUU1Qzs7Ozs7T0FLRztJQUNILEtBQUssQ0FBQyxlQUFlLENBQUMsSUFBMEI7UUFDOUMsSUFBSSxDQUFDO1lBQ0gsTUFBTSxDQUFDLElBQUksQ0FBQyxvQkFBb0IsRUFBRTtnQkFDaEMsS0FBSyxFQUFFLElBQUksQ0FBQyxLQUFLO2dCQUNqQixTQUFTLEVBQUUsSUFBSSxDQUFDLFNBQVM7Z0JBQ3pCLFFBQVEsRUFBRSxJQUFJLENBQUMsUUFBUTthQUN4QixDQUFDLENBQUM7WUFFSCxNQUFNLFNBQVMsR0FBRyxNQUFNLElBQUksQ0FBQyxNQUFNLENBQUMsSUFBSSxDQUFDLE1BQU0sQ0FBQztnQkFDOUMsSUFBSSxFQUFFO29CQUNKLEtBQUssRUFBRSxJQUFJLENBQUMsS0FBSztvQkFDakIsU0FBUyxFQUFFLElBQUksQ0FBQyxTQUFTO29CQUN6QixRQUFRLEVBQUUsSUFBSSxDQUFDLFFBQVE7b0JBQ3ZCLElBQUksRUFBRSxXQUFXO29CQUNqQixRQUFRLEVBQUUsSUFBSTtvQkFDZCxjQUFjLEVBQUUsSUFBSSxDQUFDLGNBQWM7b0JBQ25DLFlBQVksRUFBRSxJQUFJLENBQUMsWUFBWTtvQkFDL0IsZ0JBQWdCLEVBQUU7d0JBQ2hCLE1BQU0sRUFBRTs0QkFDTixhQUFhLEVBQUUsSUFBSSxDQUFDLGFBQWE7NEJBQ2pDLFlBQVksRUFBRSxJQUFJLENBQUMsWUFBWTs0QkFDL0IsR0FBRyxFQUFFLElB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QUM7SUFDSCxDQUFDO0lBRUQ7Ozs7Ozs7O09BUUc7SUFDSCxLQUFLLENBQUMsdUJBQXVCLENBQzNCLFNBQWlCLEVBQ2pCLFFBQWdCLEVBQ2hCLFFBQWdCLEVBQ2hCLFNBQWtCO1FBRWxCLElBQUksQ0FBQztZQUNILE1BQU0sS0FBSyxHQUFRO2dCQUNqQixJQUFJLEVBQUUsV0FBVztnQkFDakIsU0FBUztnQkFDVCxRQUFRO2dCQUNSLGdCQUFnQixFQUFFO29CQUNoQixRQUFRO2lCQUNUO2FBQ0YsQ0FBQztZQUVGLElBQUksU0FBUyxFQUFFLENBQUM7Z0JBQ2QsS0FBSyxDQUFDLEVBQUUsR0FBRyxFQUFFLEdBQUcsRUFBRSxTQUFTLEVBQUUsQ0FBQztZQUNoQyxDQUFDO1lBRUQsTUFBTSxLQUFLLEdBQUcsTUFBTSxJQUFJLENBQUMsTUFBTSxDQUFDLElBQUksQ0FBQyxLQUFLLENBQUMsRUFBRSxLQUFLLEVBQUUsQ0FBQyxDQUFDO1lBRXRELE9BQU8sS0FBSyxHQUFHLENBQUMsQ0FBQztRQUNuQixDQUFDO1FBQUMsT0FBTyxLQUFLLEVBQUUsQ0FBQztZQUNmLE1BQU0sQ0FBQyxLQUFLLENBQUMsb0NBQW9DLEVBQUU7Z0JBQ2pELFNBQVM7Z0JBQ1QsUUFBUTtnQkFDUixRQUFRO2dCQUNSLEtBQUssRUFBRSxLQUFLLFlBQVksS0FBSyxDQUFDLENBQUMsQ0FBQyxLQUFLLENBQUMsT0FBTyxDQUFDLENBQUMsQ0FBQyxNQUFNLENBQUMsS0FBSyxDQUFDO2FBQzlELENBQUMsQ0FBQztZQUNILE9BQU8sS0FBSyxDQUFDO1FBQ2YsQ0FBQztJQUNILENBQUM7Q0FDRjtBQTVrQkQsNENBNGtCQyIsInNvdXJjZXNDb250ZW50IjpbIi8qKlxuICogVGhlcmFwaXN0IFNlcnZpY2VcbiAqIFByb3ZpZGVzIENSVUQgb3BlcmF0aW9ucyBmb3IgVGhlcmFwaXN0IGVudGl0aWVzIHVzaW5nIFByaXNtYSBPUk1cbiAqIEhhbmRsZXMgVXNlciAocm9sZT0ndGhlcmFwaXN0JykgYW5kIFRoZXJhcGlzdFByb2ZpbGUgcmVjb3Jkc1xuICogXG4gKiBSZXBsYWNlcyBEeW5hbW9EQiBkb2N0b3ItYmFzaWMtaW5mbyBvcGVyYXRpb25zIHdpdGggUHJpc21hXG4gKi9cblxuaW1wb3J0IHsgUHJpc21hQ2xpZW50IH0gZnJvbSAnQHByaXNtYS9jbGllbnQnO1xuaW1wb3J0IHsgUHJpc21hQ2xpZW50S25vd25SZXF1ZXN0RXJyb3IgfSBmcm9tICdAcHJpc21hL2NsaWVudC9ydW50aW1lL2xpYnJhcnknO1xuaW1wb3J0IHsgY3JlYXRlTG9nZ2VyIH0gZnJvbSAnLi4vc2hhcmVkL2xvZ2dlcic7XG5cbmNvbnN0IGxvZ2dlciA9IGNyZWF0ZUxvZ2dlcignVGhlcmFwaXN0U2VydmljZScpO1xuXG5leHBvcnQgaW50ZXJmYWNlIENyZWF0ZVRoZXJhcGlzdElucHV0IHtcbiAgZW1haWw6IHN0cmluZztcbiAgZmlyc3ROYW1lOiBzdHJpbmc7XG4gIGxhc3ROYW1lOiBzdHJpbmc7XG4gIHRpdGxlPzogc3RyaW5nO1xuICBnZW5kZXI/OiBzdHJpbmc7XG4gIGxhbmd1YWdlc1Nwb2tlbj86IHN0cmluZ1tdO1xuICByYXRpbmc/OiBudW1iZXI7XG4gIHllYXJzT2ZFeHBlcmllbmNlPzogbnVtYmVyO1xuICBwcm9maWxlUGhvdG8/OiBzdHJpbmc7XG4gIGxvY2F0aW9uPzogc3RyaW5nO1xuICBsaWNlbnNlTnVtYmVyPzogc3RyaW5nO1xuICBsaWNlbnNlU3RhdGU/OiBzdHJpbmc7XG4gIG5waT86IHN0cmluZztcbiAgY2xpbmljYWxTcGVjaWFsdGllcz86IHN0cmluZ1tdO1xuICB0aGVyYXBldXRpY01vZGFsaXRpZXM/OiBzdHJpbmdbXTtcbiAgc2Vzc2lvbkxlbmd0aHNPZmZlcmVkPzogbnVtYmVyW107XG4gIGFjY2VwdGVkSW5zdXJhbmNlcz86IHN0cmluZ1tdO1xuICBiaW8/OiBzdHJpbmc7XG4gIGFjY2VwdGluZ05ld0NsaWVudHM/OiBib29sZWFuO1xuICB3ZWVrbHlTY2hlZHVsZT86IFJlY29yZDxzdHJpbmcsIGFueT47XG4gIHRpbWV6b25lPzogc3RyaW5nO1xuICBvcmdhbml6YXRpb25JZD86IG51bWJlcjtcbn1cblxuZXhwb3J0IGludGVyZmFjZSBVcGRhdGVUaGVyYXBpc3RJbnB1dCB7XG4gIGZpcnN0TmFtZT86IHN0cmluZztcbiAgbGFzdE5hbWU/OiBzdHJpbmc7XG4gIHRpdGxlPzogc3RyaW5nO1xuICBnZW5kZXI/OiBzdHJpbmc7XG4gIHBob25lPzogc3RyaW5nO1xuICBsYW5ndWFnZXNTcG9rZW4/OiBzdHJpbmdbXTtcbiAgcmF0aW5nPzogbnVtYmVyO1xuICB5ZWFyc09mRXhwZXJpZW5jZT86IG51bWJlcjtcbiAgcHJvZmlsZVBob3RvPzogc3RyaW5nO1xuICBsb2NhdGlvbj86IHN0cmluZztcbiAgbGljZW5zZU51bWJlcj86IHN0cmluZztcbiAgbGljZW5zZVN0YXRlPzogc3RyaW5nO1xuICBucGk/OiBzdHJpbmc7XG4gIGNsaW5pY2FsU3BlY2lhbHRpZXM/OiBzdHJpbmdbXTtcbiAgdGhlcmFwZXV0aWNNb2RhbGl0aWVzPzogc3RyaW5nW107XG4gIHNlc3Npb25MZW5ndGhzT2ZmZXJlZD86IG51bWJlcltdO1xuICBhY2NlcHRlZEluc3VyYW5jZXM/OiBzdHJpbmdbXTtcbiAgc2Vzc2lvbkZlZXM/OiBudW1iZXI7XG4gIGludHJvRmVlPzogbnVtYmVyO1xuICByZWd1bGFyRmVlPzogbnVtYmVyO1xuICBiaW8/OiBzdHJpbmc7XG4gIGFjY2VwdGluZ05ld0NsaWVudHM/OiBib29sZWFuO1xuICB3ZWVrbHlTY2hlZHVsZT86IFJlY29yZDxzdHJpbmcsIGFueT47XG4gIHRpbWV6b25lPzogc3RyaW5nO1xuICBpc0FjdGl2ZT86IGJvb2xlYW47XG59XG5cbmV4cG9ydCBjbGFzcyBUaGVyYXBpc3RTZXJ2aWNlIHtcbiAgY29uc3RydWN0b3IocHJpdmF0ZSBwcmlzbWE6IFByaXNtYUNsaWVudCkge31cblxuICAvKipcbiAgICogQ3JlYXRlIGEgbmV3IHRoZXJhcGlzdCB3aXRoIHByb2ZpbGVcbiAgICogXG4gICAqIEBwYXJhbSBkYXRhIC0gVGhlcmFwaXN0IGNyZWF0aW9uIGRhdGFcbiAgICogQHJldHVybnMgQ3JlYXRlZCB0aGVyYXBpc3Qgd2l0aCBwcm9maWxlXG4gICAqL1xuICBhc3luYyBjcmVhdGVUaGVyYXBpc3QoZGF0YTogQ3JlYXRlVGhlcmFwaXN0SW5wdXQpOiBQcm9taXNlPGFueT4ge1xuICAgIHRyeSB7XG4gICAgICBsb2dnZXIuaW5mbygnQ3JlYXRpbmcgdGhlcmFwaXN0Jywge1xuICAgICAgICBlbWFpbDogZGF0YS5lbWFpbCxcbiAgICAgICAgZmlyc3ROYW1lOiBkYXRhLmZpcnN0TmFtZSxcbiAgICAgICAgbGFzdE5hbWU6IGRhdGEubGFzdE5hbWUsXG4gICAgICB9KTtcblxuICAgICAgY29uc3QgdGhlcmFwaXN0ID0gYXdhaXQgdGhpcy5wcmlzbWEudXNlci5jcmVhdGUoe1xuICAgICAgICBkYXRhOiB7XG4gICAgICAgICAgZW1haWw6IGRhdGEuZW1haWwsXG4gICAgICAgICAgZmlyc3ROYW1lOiBkYXRhLmZpcnN0TmFtZSxcbiAgICAgICAgICBsYXN0TmFtZTogZGF0YS5sYXN0TmFtZSxcbiAgICAgICAgICByb2xlOiAndGhlcmFwaXN0JyxcbiAgICAgICAgICBpc0FjdGl2ZTogdHJ1ZSxcbiAgICAgICAgICBvcmdhbml6YXRpb25JZDogZGF0YS5vcmdhbml6YXRpb25JZCxcbiAgICAgICAgICBwcm9maWxlUGhvdG86IGRhdGEucHJvZmlsZVBob3RvLFxuICAgICAgICAgIHRoZXJhcGlzdFByb2ZpbGU6IHtcbiAgICAgICAgICAgIGNyZWF0ZToge1xuICAgICAgICAgICAgICBsaWNlbnNlTnVtYmVyOiBkYXRhLmxpY2Vuc2VOdW1iZXIsXG4gICAgICAgICAgICAgIGxpY2Vuc2VTdGF0ZTogZGF0YS5saWNlbnNlU3RhdGUsXG4gICAgICAgICAgICAgIG5waTogZGF0YS5ucGksXG4gICAgICAgICAgICAgIGNsaW5pY2FsU3BlY2lhbHRpZXM6IGRhdGEuY2xpbmljYWxTcGVjaWFsdGllcyB8fCBbXSxcbiAgICAgICAgICAgICAgdGhlcmFwZXV0aWNNb2RhbGl0aWVzOiBkYXRhLnRoZXJhcGV1dGljTW9kYWxpdGllcyB8fCBbXSxcbiAgICAgICAgICAgICAgbGFuZ3VhZ2VzU3Bva2VuOiBkYXRhLmxhbmd1YWdlc1Nwb2tlbiB8fCBbXSxcbiAgICAgICAgICAgICAgc2Vzc2lvbkxlbmd0aHNPZmZlcmVkOiBkYXRhLnNlc3Npb25MZW5ndGhzT2ZmZXJlZCB8fCBbXSxcbiAgICAgICAgICAgICAgYWNjZXB0ZWRJbnN1cmFuY2VzOiBkYXRhLmFjY2VwdGVkSW5zdXJhbmNlcyB8fCBbXSxcbiAgICAgICAgICAgICAgYmlvOiBkYXRhLmJpbyB8fCBkYXRhLnRpdGxlLFxuICAgICAgICAgICAgICB5ZWFyc09mRXhwZXJpZW5jZTogZGF0YS55ZWFyc09mRXhwZXJpZW5jZSB8fCAwLFxuICAgICAgICAgICAgICBhY2NlcHRpbmdOZXdDbGllbnRzOiBkYXRhLmFjY2VwdGluZ05ld0NsaWVudHMgIT09IGZhbHNlLFxuICAgICAgICAgICAgICB3ZWVrbHlTY2hlZHVsZTogZGF0YS53ZWVrbHlTY2hlZHVsZSxcbiAgICAgICAgICAgICAgdGltZXpvbmU6IGRhdGEudGltZXpvbmUgfHwgJ1VUQycsXG4gICAgICAgICAgICB9LFxuICAgICAgICAgIH0sXG4gICAgICAgIH0sXG4gICAgICAgIGluY2x1ZGU6IHtcbiAgICAgICAgICB0aGVyYXBpc3RQcm9maWxlOiB0cnVlLFxuICAgICAgICB9LFxuICAgICAgfSk7XG5cbiAgICAgIGxvZ2dlci5pbmZvKCdUaGVyYXBpc3QgY3JlYXRlZCBzdWNjZXNzZnVsbHknLCB7XG4gICAgICAgIHRoZXJhcGlzdElkOiB0aGVyYXBpc3QuaWQsXG4gICAgICAgIGVtYWlsOiB0aGVyYXBpc3QuZW1haWwsXG4gICAgICB9KTtcblxuICAgICAgcmV0dXJuIHRoZXJhcGlzdDtcbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgLy8gUDIwMDIgPSB1bmlxdWUgY29uc3RyYWludCB2aW9sYXRpb24g4oCUIGVtYWlsIGFscmVhZHkgZXhpc3RzLlxuICAgICAgLy8gUmV0dXJuIHRoZSBleGlzdGluZyByZWNvcmQgc28gdGhlIGNhbGxlciBnZXRzIGEgdmFsaWQgdGhlcmFwaXN0IElEXG4gICAgICAvLyBpbnN0ZWFkIG9mIHByb3BhZ2F0aW5nIGEgNTAwLlxuICAgICAgaWYgKFxuICAgICAgICBlcnJvciBpbnN0YW5jZW9mIFByaXNtYUNsaWVudEtub3duUmVxdWVzdEVycm9yICYmXG4gICAgICAgIGVycm9yLmNvZGUgPT09ICdQMjAwMidcbiAgICAgICkge1xuICAgICAgICBsb2dnZXIud2FybignVGhlcmFwaXN0IGFscmVhZHkgZXhpc3RzLCByZXR1cm5pbmcgZXhpc3RpbmcgcmVjb3JkJywge1xuICAgICAgICAgIGVtYWlsOiBkYXRhLmVtYWlsLFxuICAgICAgICB9KTtcblxuICAgICAgICBjb25zdCBleGlzdGluZyA9IGF3YWl0IHRoaXMucHJpc21hLnVzZXIuZmluZFVuaXF1ZSh7XG4gICAgICAgICAgd2hlcmU6IHsgZW1haWw6IGRhdGEuZW1haWwgfSxcbiAgICAgICAgICBpbmNsdWRlOiB7IHRoZXJhcGlzdFByb2ZpbGU6IHRydWUgfSxcbiAgICAgICAgfSk7XG5cbiAgICAgICAgaWYgKGV4aXN0aW5nKSByZXR1cm4gZXhpc3Rpbmc7XG4gICAgICB9XG5cbiAgICAgIGxvZ2dlci5lcnJvcignRXJyb3IgY3JlYXRpbmcgdGhlcmFwaXN0Jywge1xuICAgICAgICBlbWFpbDogZGF0YS5lbWFpbCxcbiAgICAgICAgZXJyb3I6IGVycm9yIGluc3RhbmNlb2YgRXJyb3IgPyBlcnJvci5tZXNzYWdlIDogU3RyaW5nKGVycm9yKSxcbiAgICAgIH0pO1xuICAgICAgdGhyb3cgZXJyb3I7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEdldCB0aGVyYXBpc3QgYnkgSURcbiAgICogXG4gICAqIEBwYXJhbSB0aGVyYXBpc3RJZCAtIFRoZXJhcGlzdCB1c2VyIElEXG4gICAqIEByZXR1cm5zIFRoZXJhcGlzdCB3aXRoIHByb2ZpbGUgb3IgbnVsbFxuICAgKi9cbiAgYXN5bmMgZ2V0VGhlcmFwaXN0KHRoZXJhcGlzdElkOiBudW1iZXIpOiBQcm9taXNlPGFueT4ge1xuICAgIHRyeSB7XG4gICAgICBsb2dnZXIuaW5mbygnRmV0Y2hpbmcgdGhlcmFwaXN0JywgeyB0aGVyYXBpc3RJZCB9KTtcblxuICAgICAgY29uc3QgdGhlcmFwaXN0ID0gYXdhaXQgdGhpcy5wcmlzbWEudXNlci5maW5kVW5pcXVlKHtcbiAgICAgICAgd2hlcmU6IHsgaWQ6IHRoZXJhcGlzdElkIH0sXG4gICAgICAgIGluY2x1ZGU6IHsgdGhlcmFwaXN0UHJvZmlsZTogdHJ1ZSB9LFxuICAgICAgfSk7XG5cbiAgICAgIGlmICghdGhlcmFwaXN0KSB7XG4gICAgICAgIGxvZ2dlci53YXJuKCdUaGVyYXBpc3Qgbm90IGZvdW5kJywgeyB0aGVyYXBpc3RJZCB9KTtcbiAgICAgICAgcmV0dXJuIG51bGw7XG4gICAgICB9XG5cbiAgICAgIGlmICh0aGVyYXBpc3Qucm9sZSAhPT0gJ3RoZXJhcGlzdCcpIHtcbiAgICAgICAgbG9nZ2VyLndhcm4oJ1VzZXIgaXMgbm90IGEgdGhlcmFwaXN0Jywge1xuICAgICAgICAgIHRoZXJhcGlzdElkLFxuICAgICAgICAgIHJvbGU6IHRoZXJhcGlzdC5yb2xlLFxuICAgICAgICB9KTtcbiAgICAgICAgcmV0dXJuIG51bGw7XG4gICAgICB9XG5cbiAgICAgIHJldHVybiB0aGVyYXBpc3Q7XG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIGxvZ2dlci5lcnJvcignRXJyb3IgZmV0Y2hpbmcgdGhlcmFwaXN0Jywge1xuICAgICAgICB0aGVyYXBpc3RJZCxcbiAgICAgICAgZXJyb3I6IGVycm9yIGluc3RhbmNlb2YgRXJyb3IgPyBlcnJvci5tZXNzYWdlIDogU3RyaW5nKGVycm9yKSxcbiAgICAgIH0pO1xuICAgICAgdGhyb3cgZXJyb3I7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEdldCB0aGVyYXBpc3QgYnkgZW1haWxcbiAgICogXG4gICAqIEBwYXJhbSBlbWFpbCAtIFRoZXJhcGlzdCBlbWFpbFxuICAgKiBAcmV0dXJucyBUaGVyYXBpc3Qgd2l0aCBwcm9maWxlIG9yIG51bGxcbiAgICovXG4gIGFzeW5jIGdldFRoZXJhcGlzdEJ5RW1haWwoZW1haWw6IHN0cmluZyk6IFByb21pc2U8YW55PiB7XG4gICAgdHJ5IHtcbiAgICAgIGxvZ2dlci5pbmZvKCdGZXRjaGluZyB0aGVyYXBpc3QgYnkgZW1haWwnLCB7IGVtYWlsIH0pO1xuXG4gICAgICBjb25zdCB0aGVyYXBpc3QgPSBhd2FpdCB0aGlzLnByaXNtYS51c2VyLmZpbmRVbmlxdWUoe1xuICAgICAgICB3aGVyZTogeyBlbWFpbCB9LFxuICAgICAgICBpbmNsdWRlOiB7IHRoZXJhcGlzdFByb2ZpbGU6IHRydWUgfSxcbiAgICAgIH0pO1xuXG4gICAgICBpZiAoIXRoZXJhcGlzdCkge1xuICAgICAgICBsb2dnZXIud2FybignVGhlcmFwaXN0IG5vdCBmb3VuZCBieSBlbWFpbCcsIHsgZW1haWwgfSk7XG4gICAgICAgIHJldHVybiBudWxsO1xuICAgICAgfVxuXG4gICAgICBpZiAodGhlcmFwaXN0LnJvbGUgIT09ICd0aGVyYXBpc3QnKSB7XG4gICAgICAgIGxvZ2dlci53YXJuKCdVc2VyIGlzIG5vdCBhIHRoZXJhcGlzdCcsIHtcbiAgICAgICAgICBlbWFpbCxcbiAgICAgICAgICByb2xlOiB0aGVyYXBpc3Qucm9sZSxcbiAgICAgICAgfSk7XG4gICAgICAgIHJldHVybiBudWxsO1xuICAgICAgfVxuXG4gICAgICByZXR1cm4gdGhlcmFwaXN0O1xuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBsb2dnZXIuZXJyb3IoJ0Vycm9yIGZldGNoaW5nIHRoZXJhcGlzdCBieSBlbWFpbCcsIHtcbiAgICAgICAgZW1haWwsXG4gICAgICAgIGVycm9yOiBlcnJvciBpbnN0YW5jZW9mIEVycm9yID8gZXJyb3IubWVzc2FnZSA6IFN0cmluZyhlcnJvciksXG4gICAgICB9KTtcbiAgICAgIHRocm93IGVycm9yO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBMaXN0IHRoZXJhcGlzdHMgd2l0aCBvcHRpb25hbCBmaWx0ZXJzXG4gICAqIFxuICAgKiBAcGFyYW0gZmlsdGVycyAtIEZpbHRlciBvcHRpb25zXG4gICAqIEBwYXJhbSBza2lwIC0gTnVtYmVyIG9mIHJlY29yZHMgdG8gc2tpcFxuICAgKiBAcGFyYW0gdGFrZSAtIE51bWJlciBvZiByZWNvcmRzIHRvIHRha2VcbiAgICogQHJldHVybnMgQXJyYXkgb2YgdGhlcmFwaXN0cyB3aXRoIHByb2ZpbGVzXG4gICAqL1xuICBhc3luYyBsaXN0VGhlcmFwaXN0cyhcbiAgICBmaWx0ZXJzPzoge1xuICAgICAgaXNBY3RpdmU/OiBib29sZWFuO1xuICAgICAgYWNjZXB0aW5nTmV3Q2xpZW50cz86IGJvb2xlYW47XG4gICAgICBzcGVjaWFsdGllcz86IHN0cmluZ1tdO1xuICAgICAgc3BlY2lhbHR5Pzogc3RyaW5nO1xuICAgICAgbGFuZ3VhZ2VzPzogc3RyaW5nW107XG4gICAgICBvcmdhbml6YXRpb25JZD86IG51bWJlcjtcbiAgICAgIGxvY2F0aW9uPzogc3RyaW5nO1xuICAgICAgbWluUmF0aW5nPzogbnVtYmVyO1xuICAgICAgbWluUHJpY2U/OiBudW1iZXI7XG4gICAgICBtYXhQcmljZT86IG51bWJlcjtcbiAgICAgIG1pblllYXJzRXhwZXJpZW5jZT86IG51bWJlcjtcbiAgICAgIGdlbmRlcj86IHN0cmluZztcbiAgICAgIGF2YWlsYWJsZURheXM/OiBzdHJpbmdbXTtcbiAgICAgIHNlc3Npb25UeXBlcz86IHN0cmluZ1tdO1xuICAgIH0sXG4gICAgc2tpcDogbnVtYmVyID0gMCxcbiAgICB0YWtlOiBudW1iZXIgPSAyMFxuICApOiBQcm9taXNlPGFueVtdPiB7XG4gICAgdHJ5IHtcbiAgICAgIGxvZ2dlci5pbmZvKCdMaXN0aW5nIHRoZXJhcGlzdHMnLCB7XG4gICAgICAgIHNraXAsXG4gICAgICAgIHRha2UsXG4gICAgICAgIGhhc0ZpbHRlcnM6ICEhZmlsdGVycyxcbiAgICAgICAgZmlsdGVyc1xuICAgICAgfSk7XG5cbiAgICAgIGNvbnN0IHdoZXJlOiBhbnkgPSB7XG4gICAgICAgIHJvbGU6ICd0aGVyYXBpc3QnLFxuICAgICAgfTtcblxuICAgICAgaWYgKGZpbHRlcnM/LmlzQWN0aXZlICE9PSB1bmRlZmluZWQpIHtcbiAgICAgICAgd2hlcmUuaXNBY3RpdmUgPSBmaWx0ZXJzLmlzQWN0aXZlO1xuICAgICAgfVxuXG4gICAgICBpZiAoZmlsdGVycz8ub3JnYW5pemF0aW9uSWQgIT09IHVuZGVmaW5lZCkge1xuICAgICAgICB3aGVyZS5vcmdhbml6YXRpb25JZCA9IGZpbHRlcnMub3JnYW5pemF0aW9uSWQ7XG4gICAgICB9XG5cbiAgICAgIGlmIChmaWx0ZXJzPy5nZW5kZXIgJiYgZmlsdGVycy5nZW5kZXIudHJpbSgpICE9PSAnJykge1xuICAgICAgICB3aGVyZS5nZW5kZXIgPSB7IGVxdWFsczogZmlsdGVycy5nZW5kZXIsIG1vZGU6ICdpbnNlbnNpdGl2ZScgfTtcbiAgICAgIH1cblxuICAgICAgLy8gQnVpbGQgdGhlcmFwaXN0UHJvZmlsZSBmaWx0ZXJzXG4gICAgICBjb25zdCBwcm9maWxlV2hlcmU6IGFueSA9IHt9O1xuXG4gICAgICBpZiAoZmlsdGVycz8uYWNjZXB0aW5nTmV3Q2xpZW50cyAhPT0gdW5kZWZpbmVkKSB7XG4gICAgICAgIHByb2ZpbGVXaGVyZS5hY2NlcHRpbmdOZXdDbGllbnRzID0gZmlsdGVycy5hY2NlcHRpbmdOZXdDbGllbnRzO1xuICAgICAgfVxuXG4gICAgICBpZiAoZmlsdGVycz8uc3BlY2lhbHRpZXMgJiYgZmlsdGVycy5zcGVjaWFsdGllcy5sZW5ndGggPiAwKSB7XG4gICAgICAgIHByb2ZpbGVXaGVyZS5jbGluaWNhbFNwZWNpYWx0aWVzID0ge1xuICAgICAgICAgIGhhc1NvbWU6IGZpbHRlcnMuc3BlY2lhbHRpZXMsXG4gICAgICAgIH07XG4gICAgICB9XG5cbiAgICAgIGlmIChmaWx0ZXJzPy5zcGVjaWFsdHkgJiYgZmlsdGVycy5zcGVjaWFsdHkudHJpbSgpICE9PSAnJykge1xuICAgICAgICAvLyBVc2UgYXJyYXlfY29udGFpbnMgZm9yIHBhcnRpYWwgbWF0Y2hpbmdcbiAgICAgICAgcHJvZmlsZVdoZXJlLmNsaW5pY2FsU3BlY2lhbHRpZXMgPSB7XG4gICAgICAgICAgaGFzOiBmaWx0ZXJzLnNwZWNpYWx0eSxcbiAgICAgICAgfTtcbiAgICAgIH1cblxuICAgICAgaWYgKGZpbHRlcnM/Lmxhbmd1YWdlcyAmJiBmaWx0ZXJzLmxhbmd1YWdlcy5sZW5ndGggPiAwKSB7XG4gICAgICAgIHByb2ZpbGVXaGVyZS5sYW5ndWFnZXNTcG9rZW4gPSB7XG4gICAgICAgICAgaGFzU29tZTogZmlsdGVycy5sYW5ndWFnZXMsXG4gICAgICAgIH07XG4gICAgICB9XG5cbiAgICAgIGlmIChmaWx0ZXJzPy5sb2NhdGlvbiAmJiBmaWx0ZXJzLmxvY2F0aW9uLnRyaW0oKSAhPT0gJycpIHtcbiAgICAgICAgcHJvZmlsZVdoZXJlLmxvY2F0aW9uID0ge1xuICAgICAgICAgIGNvbnRhaW5zOiBmaWx0ZXJzLmxvY2F0aW9uLFxuICAgICAgICAgIG1vZGU6ICdpbnNlbnNpdGl2ZSdcbiAgICAgICAgfTtcbiAgICAgIH1cblxuICAgICAgaWYgKGZpbHRlcnM/Lm1pblJhdGluZyAhPT0gdW5kZWZpbmVkKSB7XG4gICAgICAgIHByb2ZpbGVXaGVyZS5yYXRpbmcgPSB7XG4gICAgICAgICAgZ3RlOiBmaWx0ZXJzLm1pblJhdGluZ1xuICAgICAgICB9O1xuICAgICAgfVxuXG4gICAgICBpZiAoZmlsdGVycz8ubWluUHJpY2UgIT09IHVuZGVmaW5lZCB8fCBmaWx0ZXJzPy5tYXhQcmljZSAhPT0gdW5kZWZpbmVkKSB7XG4gICAgICAgIHByb2ZpbGVXaGVyZS5zZXNzaW9uRmVlcyA9IHt9O1xuICAgICAgICBpZiAoZmlsdGVycz8ubWluUHJpY2UgIT09IHVuZGVmaW5lZCkge1xuICAgICAgICAgIHByb2ZpbGVXaGVyZS5zZXNzaW9uRmVlcy5ndGUgPSBmaWx0ZXJzLm1pblByaWNlO1xuICAgICAgICB9XG4gICAgICAgIGlmIChmaWx0ZXJzPy5tYXhQcmljZSAhPT0gdW5kZWZpbmVkKSB7XG4gICAgICAgICAgcHJvZmlsZVdoZXJlLnNlc3Npb25GZWVzLmx0ZSA9IGZpbHRlcnMubWF4UHJpY2U7XG4gICAgICAgIH1cbiAgICAgIH1cblxuICAgICAgaWYgKGZpbHRlcnM/Lm1pblllYXJzRXhwZXJpZW5jZSAhPT0gdW5kZWZpbmVkKSB7XG4gICAgICAgIHByb2ZpbGVXaGVyZS55ZWFyc09mRXhwZXJpZW5jZSA9IHtcbiAgICAgICAgICBndGU6IGZpbHRlcnMubWluWWVhcnNFeHBlcmllbmNlXG4gICAgICAgIH07XG4gICAgICB9XG5cbiAgICAgIC8vIEFwcGx5IHByb2ZpbGUgZmlsdGVycyBpZiBhbnkgZXhpc3RcbiAgICAgIGlmIChPYmplY3Qua2V5cyhwcm9maWxlV2hlcmUpLmxlbmd0aCA+IDApIHtcbiAgICAgICAgd2hlcmUudGhlcmFwaXN0UHJvZmlsZSA9IHByb2ZpbGVXaGVyZTtcbiAgICAgIH1cblxuICAgICAgY29uc3QgdGhlcmFwaXN0cyA9IGF3YWl0IHRoaXMucHJpc21hLnVzZXIuZmluZE1hbnkoe1xuICAgICAgICB3aGVyZSxcbiAgICAgICAgaW5jbHVkZTogeyB0aGVyYXBpc3RQcm9maWxlOiB0cnVlIH0sXG4gICAgICAgIHNraXAsXG4gICAgICAgIHRha2UsXG4gICAgICAgIG9yZGVyQnk6IHsgY3JlYXRlZEF0OiAnZGVzYycgfSxcbiAgICAgIH0pO1xuXG4gICAgICAvLyBQb3N0LWZpbHRlciBmb3IgYXZhaWxhYmxlRGF5cyAocmVxdWlyZXMgY2hlY2tpbmcgSlNPTiB3ZWVrbHlTY2hlZHVsZSlcbiAgICAgIGxldCBmaWx0ZXJlZFRoZXJhcGlzdHMgPSB0aGVyYXBpc3RzO1xuICAgICAgaWYgKGZpbHRlcnM/LmF2YWlsYWJsZURheXMgJiYgZmlsdGVycy5hdmFpbGFibGVEYXlzLmxlbmd0aCA+IDApIHtcbiAgICAgICAgZmlsdGVyZWRUaGVyYXBpc3RzID0gdGhlcmFwaXN0cy5maWx0ZXIodGhlcmFwaXN0ID0+IHtcbiAgICAgICAgICBjb25zdCBzY2hlZHVsZSA9IHRoZXJhcGlzdC50aGVyYXBpc3RQcm9maWxlPy53ZWVrbHlTY2hlZHVsZSBhcyBhbnk7XG4gICAgICAgICAgaWYgKCFzY2hlZHVsZSkgcmV0dXJuIGZhbHNlO1xuICAgICAgICAgIFxuICAgICAgICAgIHJldHVybiBmaWx0ZXJzLmF2YWlsYWJsZURheXMhLnNvbWUoZGF5ID0+IHtcbiAgICAgICAgICAgIGNvbnN0IGRheVNjaGVkdWxlID0gc2NoZWR1bGVbZGF5LnRvTG93ZXJDYXNlKCldO1xuICAgICAgICAgICAgcmV0dXJuIGRheVNjaGVkdWxlICYmIGRheVNjaGVkdWxlLmlzQXZhaWxhYmxlO1xuICAgICAgICAgIH0pO1xuICAgICAgICB9KTtcbiAgICAgIH1cblxuICAgICAgbG9nZ2VyLmluZm8oJ1RoZXJhcGlzdHMgbGlzdGVkIHN1Y2Nlc3NmdWxseScsIHtcbiAgICAgICAgY291bnQ6IGZpbHRlcmVkVGhlcmFwaXN0cy5sZW5ndGgsXG4gICAgICAgIHRvdGFsQmVmb3JlRmlsdGVyOiB0aGVyYXBpc3RzLmxlbmd0aFxuICAgICAgfSk7XG5cbiAgICAgIHJldHVybiBmaWx0ZXJlZFRoZXJhcGlzdHM7XG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIGxvZ2dlci5lcnJvcignRXJyb3IgbGlzdGluZyB0aGVyYXBpc3RzJywge1xuICAgICAgICBza2lwLFxuICAgICAgICB0YWtlLFxuICAgICAgICBlcnJvcjogZXJyb3IgaW5zdGFuY2VvZiBFcnJvciA/IGVycm9yLm1lc3NhZ2UgOiBTdHJpbmcoZXJyb3IpLFxuICAgICAgfSk7XG4gICAgICB0aHJvdyBlcnJvcjtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogQ291bnQgdGhlcmFwaXN0cyB3aXRoIG9wdGlvbmFsIGZpbHRlcnNcbiAgICogXG4gICAqIEBwYXJhbSBmaWx0ZXJzIC0gRmlsdGVyIG9wdGlvbnNcbiAgICogQHJldHVybnMgVG90YWwgY291bnQgb2YgdGhlcmFwaXN0c1xuICAgKi9cbiAgYXN5bmMgY291bnRUaGVyYXBpc3RzKGZpbHRlcnM/OiB7XG4gICAgaXNBY3RpdmU/OiBib29sZWFuO1xuICAgIGFjY2VwdGluZ05ld0NsaWVudHM/OiBib29sZWFuO1xuICAgIG9yZ2FuaXphdGlvbklkPzogbnVtYmVyO1xuICAgIHNwZWNpYWx0aWVzPzogc3RyaW5nW107XG4gICAgc3BlY2lhbHR5Pzogc3RyaW5nO1xuICAgIGxhbmd1YWdlcz86IHN0cmluZ1tdO1xuICAgIGxvY2F0aW9uPzogc3RyaW5nO1xuICAgIG1pblJhdGluZz86IG51bWJlcjtcbiAgICBtaW5QcmljZT86IG51bWJlcjtcbiAgICBtYXhQcmljZT86IG51bWJlcjtcbiAgICBtaW5ZZWFyc0V4cGVyaWVuY2U/OiBudW1iZXI7XG4gICAgZ2VuZGVyPzogc3RyaW5nO1xuICB9KTogUHJvbWlzZTxudW1iZXI+IHtcbiAgICB0cnkge1xuICAgICAgY29uc3Qgd2hlcmU6IGFueSA9IHtcbiAgICAgICAgcm9sZTogJ3RoZXJhcGlzdCcsXG4gICAgICB9O1xuXG4gICAgICBpZiAoZmlsdGVycz8uaXNBY3RpdmUgIT09IHVuZGVmaW5lZCkge1xuICAgICAgICB3aGVyZS5pc0FjdGl2ZSA9IGZpbHRlcnMuaXNBY3RpdmU7XG4gICAgICB9XG5cbiAgICAgIGlmIChmaWx0ZXJzPy5vcmdhbml6YXRpb25JZCAhPT0gdW5kZWZpbmVkKSB7XG4gICAgICAgIHdoZXJlLm9yZ2FuaXphdGlvbklkID0gZmlsdGVycy5vcmdhbml6YXRpb25JZDtcbiAgICAgIH1cblxuICAgICAgaWYgKGZpbHRlcnM/LmdlbmRlciAmJiBmaWx0ZXJzLmdlbmRlci50cmltKCkgIT09ICcnKSB7XG4gICAgICAgIHdoZXJlLmdlbmRlciA9IHsgZXF1YWxzOiBmaWx0ZXJzLmdlbmRlciwgbW9kZTogJ2luc2Vuc2l0aXZlJyB9O1xuICAgICAgfVxuXG4gICAgICAvLyBCdWlsZCB0aGVyYXBpc3RQcm9maWxlIGZpbHRlcnNcbiAgICAgIGNvbnN0IHByb2ZpbGVXaGVyZTogYW55ID0ge307XG5cbiAgICAgIGlmIChmaWx0ZXJzPy5hY2NlcHRpbmdOZXdDbGllbnRzICE9PSB1bmRlZmluZWQpIHtcbiAgICAgICAgcHJvZmlsZVdoZXJlLmFjY2VwdGluZ05ld0NsaWVudHMgPSBmaWx0ZXJzLmFjY2VwdGluZ05ld0NsaWVudHM7XG4gICAgICB9XG5cbiAgICAgIGlmIChmaWx0ZXJzPy5zcGVjaWFsdGllcyAmJiBmaWx0ZXJzLnNwZWNpYWx0aWVzLmxlbmd0aCA+IDApIHtcbiAgICAgICAgcHJvZmlsZVdoZXJlLmNsaW5pY2FsU3BlY2lhbHRpZXMgPSB7XG4gICAgICAgICAgaGFzU29tZTogZmlsdGVycy5zcGVjaWFsdGllcyxcbiAgICAgICAgfTtcbiAgICAgIH1cblxuICAgICAgaWYgKGZpbHRlcnM/LnNwZWNpYWx0eSAmJiBmaWx0ZXJzLnNwZWNpYWx0eS50cmltKCkgIT09ICcnKSB7XG4gICAgICAgIHByb2ZpbGVXaGVyZS5jbGluaWNhbFNwZWNpYWx0aWVzID0ge1xuICAgICAgICAgIGhhczogZmlsdGVycy5zcGVjaWFsdHksXG4gICAgICAgIH07XG4gICAgICB9XG5cbiAgICAgIGlmIChmaWx0ZXJzPy5sYW5ndWFnZXMgJiYgZmlsdGVycy5sYW5ndWFnZXMubGVuZ3RoID4gMCkge1xuICAgICAgICBwcm9maWxlV2hlcmUubGFuZ3VhZ2VzU3Bva2VuID0ge1xuICAgICAgICAgIGhhc1NvbWU6IGZpbHRlcnMubGFuZ3VhZ2VzLFxuICAgICAgICB9O1xuICAgICAgfVxuXG4gICAgICBpZiAoZmlsdGVycz8ubG9jYXRpb24gJiYgZmlsdGVycy5sb2NhdGlvbi50cmltKCkgIT09ICcnKSB7XG4gICAgICAgIHByb2ZpbGVXaGVyZS5sb2NhdGlvbiA9IHtcbiAgICAgICAgICBjb250YWluczogZmlsdGVycy5sb2NhdGlvbixcbiAgICAgICAgICBtb2RlOiAnaW5zZW5zaXRpdmUnXG4gICAgICAgIH07XG4gICAgICB9XG5cbiAgICAgIGlmIChmaWx0ZXJzPy5taW5SYXRpbmcgIT09IHVuZGVmaW5lZCkge1xuICAgICAgICBwcm9maWxlV2hlcmUucmF0aW5nID0ge1xuICAgICAgICAgIGd0ZTogZmlsdGVycy5taW5SYXRpbmdcbiAgICAgICAgfTtcbiAgICAgIH1cblxuICAgICAgaWYgKGZpbHRlcnM/Lm1pblByaWNlICE9PSB1bmRlZmluZWQgfHwgZmlsdGVycz8ubWF4UHJpY2UgIT09IHVuZGVmaW5lZCkge1xuICAgICAgICBwcm9maWxlV2hlcmUuc2Vzc2lvbkZlZXMgPSB7fTtcbiAgICAgICAgaWYgKGZpbHRlcnM/Lm1pblByaWNlICE9PSB1bmRlZmluZWQpIHtcbiAgICAgICAgICBwcm9maWxlV2hlcmUuc2Vzc2lvbkZlZXMuZ3RlID0gZmlsdGVycy5taW5QcmljZTtcbiAgICAgICAgfVxuICAgICAgICBpZiAoZmlsdGVycz8ubWF4UHJpY2UgIT09IHVuZGVmaW5lZCkge1xuICAgICAgICAgIHByb2ZpbGVXaGVyZS5zZXNzaW9uRmVlcy5sdGUgPSBmaWx0ZXJzLm1heFByaWNlO1xuICAgICAgICB9XG4gICAgICB9XG5cbiAgICAgIGlmIChmaWx0ZXJzPy5taW5ZZWFyc0V4cGVyaWVuY2UgIT09IHVuZGVmaW5lZCkge1xuICAgICAgICBwcm9maWxlV2hlcmUueWVhcnNPZkV4cGVyaWVuY2UgPSB7XG4gICAgICAgICAgZ3RlOiBmaWx0ZXJzLm1pblllYXJzRXhwZXJpZW5jZVxuICAgICAgICB9O1xuICAgICAgfVxuXG4gICAgICAvLyBBcHBseSBwcm9maWxlIGZpbHRlcnMgaWYgYW55IGV4aXN0XG4gICAgICBpZiAoT2JqZWN0LmtleXMocHJvZmlsZVdoZXJlKS5sZW5ndGggPiAwKSB7XG4gICAgICAgIHdoZXJlLnRoZXJhcGlzdFByb2ZpbGUgPSBwcm9maWxlV2hlcmU7XG4gICAgICB9XG5cbiAgICAgIGNvbnN0IGNvdW50ID0gYXdhaXQgdGhpcy5wcmlzbWEudXNlci5jb3VudCh7IHdoZXJlIH0pO1xuXG4gICAgICBsb2dnZXIuaW5mbygnVGhlcmFwaXN0cyBjb3VudGVkJywgeyBjb3VudCB9KTtcblxuICAgICAgcmV0dXJuIGNvdW50O1xuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBsb2dnZXIuZXJyb3IoJ0Vycm9yIGNvdW50aW5nIHRoZXJhcGlzdHMnLCB7XG4gICAgICAgIGVycm9yOiBlcnJvciBpbnN0YW5jZW9mIEVycm9yID8gZXJyb3IubWVzc2FnZSA6IFN0cmluZyhlcnJvciksXG4gICAgICB9KTtcbiAgICAgIHRocm93IGVycm9yO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBVcGRhdGUgdGhlcmFwaXN0XG4gICAqIFxuICAgKiBAcGFyYW0gdGhlcmFwaXN0SWQgLSBUaGVyYXBpc3QgdXNlciBJRFxuICAgKiBAcGFyYW0gZGF0YSAtIFVwZGF0ZSBkYXRhXG4gICAqIEByZXR1cm5zIFVwZGF0ZWQgdGhlcmFwaXN0IHdpdGggcHJvZmlsZVxuICAgKi9cbiAgYXN5bmMgdXBkYXRlVGhlcmFwaXN0KFxuICAgIHRoZXJhcGlzdElkOiBudW1iZXIsXG4gICAgZGF0YTogVXBkYXRlVGhlcmFwaXN0SW5wdXRcbiAgKTogUHJvbWlzZTxhbnk+IHtcbiAgICB0cnkge1xuICAgICAgbG9nZ2VyLmluZm8oJ1VwZGF0aW5nIHRoZXJhcGlzdCcsIHtcbiAgICAgICAgdGhlcmFwaXN0SWQsXG4gICAgICAgIGZpZWxkc1RvVXBkYXRlOiBPYmplY3Qua2V5cyhkYXRhKSxcbiAgICAgIH0pO1xuXG4gICAgICAvLyBTZXBhcmF0ZSB1c2VyIGFuZCBwcm9maWxlIGZpZWxkc1xuICAgICAgY29uc3QgdXNlckZpZWxkczogYW55ID0ge307XG4gICAgICBjb25zdCBwcm9maWxlRmllbGRzOiBhbnkgPSB7fTtcblxuICAgICAgaWYgKGRhdGEuZmlyc3ROYW1lICE9PSB1bmRlZmluZWQpIHVzZXJGaWVsZHMuZmlyc3ROYW1lID0gZGF0YS5maXJzdE5hbWU7XG4gICAgICBpZiAoZGF0YS5sYXN0TmFtZSAhPT0gdW5kZWZpbmVkKSB1c2VyRmllbGRzLmxhc3ROYW1lID0gZGF0YS5sYXN0TmFtZTtcbiAgICAgIGlmIChkYXRhLmlzQWN0aXZlICE9PSB1bmRlZmluZWQpIHVzZXJGaWVsZHMuaXNBY3RpdmUgPSBkYXRhLmlzQWN0aXZlO1xuICAgICAgaWYgKGRhdGEucHJvZmlsZVBob3RvICE9PSB1bmRlZmluZWQpIHVzZXJGaWVsZHMucHJvZmlsZVBob3RvID0gZGF0YS5wcm9maWxlUGhvdG87XG4gICAgICBpZiAoZGF0YS5nZW5kZXIgIT09IHVuZGVmaW5lZCkgdXNlckZpZWxkcy5nZW5kZXIgPSBkYXRhLmdlbmRlcjtcbiAgICAgIGlmIChkYXRhLnBob25lICE9PSB1bmRlZmluZWQpIHVzZXJGaWVsZHMucGhvbmUgPSBkYXRhLnBob25lO1xuXG4gICAgICBpZiAoZGF0YS50aXRsZSAhPT0gdW5kZWZpbmVkKSBwcm9maWxlRmllbGRzLnRpdGxlID0gZGF0YS50aXRsZTtcbiAgICAgIGlmIChkYXRhLmxpY2Vuc2VOdW1iZXIgIT09IHVuZGVmaW5lZClcbiAgICAgICAgcHJvZmlsZUZpZWxkcy5saWNlbnNlTnVtYmVyID0gZGF0YS5saWNlbnNlTnVtYmVyO1xuICAgICAgaWYgKGRhdGEubGljZW5zZVN0YXRlICE9PSB1bmRlZmluZWQpXG4gICAgICAgIHByb2ZpbGVGaWVsZHMubGljZW5zZVN0YXRlID0gZGF0YS5saWNlbnNlU3RhdGU7XG4gICAgICBpZiAoZGF0YS5ucGkgIT09IHVuZGVmaW5lZCkgcHJvZmlsZUZpZWxkcy5ucGkgPSBkYXRhLm5waTtcbiAgICAgIGlmIChkYXRhLmNsaW5pY2FsU3BlY2lhbHRpZXMgIT09IHVuZGVmaW5lZClcbiAgICAgICAgcHJvZmlsZUZpZWxkcy5jbGluaWNhbFNwZWNpYWx0aWVzID0gZGF0YS5jbGluaWNhbFNwZWNpYWx0aWVzO1xuICAgICAgaWYgKGRhdGEudGhlcmFwZXV0aWNNb2RhbGl0aWVzICE9PSB1bmRlZmluZWQpXG4gICAgICAgIHByb2ZpbGVGaWVsZHMudGhlcmFwZXV0aWNNb2RhbGl0aWVzID0gZGF0YS50aGVyYXBldXRpY01vZGFsaXRpZXM7XG4gICAgICBpZiAoZGF0YS5sYW5ndWFnZXNTcG9rZW4gIT09IHVuZGVmaW5lZClcbiAgICAgICAgcHJvZmlsZUZpZWxkcy5sYW5ndWFnZXNTcG9rZW4gPSBkYXRhLmxhbmd1YWdlc1Nwb2tlbjtcbiAgICAgIGlmIChkYXRhLnNlc3Npb25MZW5ndGhzT2ZmZXJlZCAhPT0gdW5kZWZpbmVkKVxuICAgICAgICBwcm9maWxlRmllbGRzLnNlc3Npb25MZW5ndGhzT2ZmZXJlZCA9IGRhdGEuc2Vzc2lvbkxlbmd0aHNPZmZlcmVkO1xuICAgICAgaWYgKGRhdGEuYWNjZXB0ZWRJbnN1cmFuY2VzICE9PSB1bmRlZmluZWQpXG4gICAgICAgIHByb2ZpbGVGaWVsZHMuYWNjZXB0ZWRJbnN1cmFuY2VzID0gZGF0YS5hY2NlcHRlZEluc3VyYW5jZXM7XG4gICAgICBpZiAoZGF0YS5zZXNzaW9uRmVlcyAhPT0gdW5kZWZpbmVkKSBwcm9maWxlRmllbGRzLnNlc3Npb25GZWVzID0gZGF0YS5zZXNzaW9uRmVlcztcbiAgICAgIGlmIChkYXRhLmludHJvRmVlICE9PSB1bmRlZmluZWQpIHByb2ZpbGVGaWVsZHMuaW50cm9GZWUgPSBkYXRhLmludHJvRmVlO1xuICAgICAgaWYgKGRhdGEucmVndWxhckZlZSAhPT0gdW5kZWZpbmVkKSBwcm9maWxlRmllbGRzLnJlZ3VsYXJGZWUgPSBkYXRhLnJlZ3VsYXJGZWU7XG4gICAgICBpZiAoZGF0YS5iaW8gIT09IHVuZGVmaW5lZCkgcHJvZmlsZUZpZWxkcy5iaW8gPSBkYXRhLmJpbztcbiAgICAgIGlmIChkYXRhLmxvY2F0aW9uICE9PSB1bmRlZmluZWQpIHByb2ZpbGVGaWVsZHMubG9jYXRpb24gPSBkYXRhLmxvY2F0aW9uO1xuICAgICAgaWYgKGRhdGEueWVhcnNPZkV4cGVyaWVuY2UgIT09IHVuZGVmaW5lZClcbiAgICAgICAgcHJvZmlsZUZpZWxkcy55ZWFyc09mRXhwZXJpZW5jZSA9IGRhdGEueWVhcnNPZkV4cGVyaWVuY2U7XG4gICAgICBpZiAoZGF0YS5hY2NlcHRpbmdOZXdDbGllbnRzICE9PSB1bmRlZmluZWQpXG4gICAgICAgIHByb2ZpbGVGaWVsZHMuYWNjZXB0aW5nTmV3Q2xpZW50cyA9IGRhdGEuYWNjZXB0aW5nTmV3Q2xpZW50cztcbiAgICAgIGlmIChkYXRhLndlZWtseVNjaGVkdWxlICE9PSB1bmRlZmluZWQpXG4gICAgICAgIHByb2ZpbGVGaWVsZHMud2Vla2x5U2NoZWR1bGUgPSBkYXRhLndlZWtseVNjaGVkdWxlO1xuICAgICAgaWYgKGRhdGEudGltZXpvbmUgIT09IHVuZGVmaW5lZCkgcHJvZmlsZUZpZWxkcy50aW1lem9uZSA9IGRhdGEudGltZXpvbmU7XG5cbiAgICAgIGNvbnN0IHRoZXJhcGlzdCA9IGF3YWl0IHRoaXMucHJpc21hLnVzZXIudXBkYXRlKHtcbiAgICAgICAgd2hlcmU6IHsgaWQ6IHRoZXJhcGlzdElkIH0sXG4gICAgICAgIGRhdGE6IHtcbiAgICAgICAgICAuLi51c2VyRmllbGRzLFxuICAgICAgICAgIC4uLihPYmplY3Qua2V5cyhwcm9maWxlRmllbGRzKS5sZW5ndGggPiAwICYmIHtcbiAgICAgICAgICAgIHRoZXJhcGlzdFByb2ZpbGU6IHtcbiAgICAgICAgICAgICAgdXBkYXRlOiBwcm9maWxlRmllbGRzLFxuICAgICAgICAgICAgfSxcbiAgICAgICAgICB9KSxcbiAgICAgICAgfSxcbiAgICAgICAgaW5jbHVkZTogeyB0aGVyYXBpc3RQcm9maWxlOiB0cnVlIH0sXG4gICAgICB9KTtcblxuICAgICAgbG9nZ2VyLmluZm8oJ1RoZXJhcGlzdCB1cGRhdGVkIHN1Y2Nlc3NmdWxseScsIHsgdGhlcmFwaXN0SWQgfSk7XG5cbiAgICAgIHJldHVybiB0aGVyYXBpc3Q7XG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIGxvZ2dlci5lcnJvcignRXJyb3IgdXBkYXRpbmcgdGhlcmFwaXN0Jywge1xuICAgICAgICB0aGVyYXBpc3RJZCxcbiAgICAgICAgZXJyb3I6IGVycm9yIGluc3RhbmNlb2YgRXJyb3IgPyBlcnJvci5tZXNzYWdlIDogU3RyaW5nKGVycm9yKSxcbiAgICAgIH0pO1xuICAgICAgdGhyb3cgZXJyb3I7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIERlbGV0ZSB0aGVyYXBpc3RcbiAgICogXG4gICAqIEBwYXJhbSB0aGVyYXBpc3RJZCAtIFRoZXJhcGlzdCB1c2VyIElEXG4gICAqL1xuICBhc3luYyBkZWxldGVUaGVyYXBpc3QodGhlcmFwaXN0SWQ6IG51bWJlcik6IFByb21pc2U8dm9pZD4ge1xuICAgIHRyeSB7XG4gICAgICBsb2dnZXIuaW5mbygnRGVsZXRpbmcgdGhlcmFwaXN0JywgeyB0aGVyYXBpc3RJZCB9KTtcblxuICAgICAgLy8gQ2FzY2FkZSBkZWxldGUgd2lsbCBoYW5kbGUgVGhlcmFwaXN0UHJvZmlsZSBkdWUgdG8gb25EZWxldGU6IENhc2NhZGVcbiAgICAgIGF3YWl0IHRoaXMucHJpc21hLnVzZXIuZGVsZXRlKHtcbiAgICAgICAgd2hlcmU6IHsgaWQ6IHRoZXJhcGlzdElkIH0sXG4gICAgICB9KTtcblxuICAgICAgbG9nZ2VyLmluZm8oJ1RoZXJhcGlzdCBkZWxldGVkIHN1Y2Nlc3NmdWxseScsIHsgdGhlcmFwaXN0SWQgfSk7XG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIGxvZ2dlci5lcnJvcignRXJyb3IgZGVsZXRpbmcgdGhlcmFwaXN0Jywge1xuICAgICAgICB0aGVyYXBpc3RJZCxcbiAgICAgICAgZXJyb3I6IGVycm9yIGluc3RhbmNlb2YgRXJyb3IgPyBlcnJvci5tZXNzYWdlIDogU3RyaW5nKGVycm9yKSxcbiAgICAgIH0pO1xuICAgICAgdGhyb3cgZXJyb3I7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIENoZWNrIGlmIHRoZXJhcGlzdCBleGlzdHNcbiAgICogXG4gICAqIEBwYXJhbSB0aGVyYXBpc3RJZCAtIFRoZXJhcGlzdCB1c2VyIElEXG4gICAqIEByZXR1cm5zIHRydWUgaWYgdGhlcmFwaXN0IGV4aXN0c1xuICAgKi9cbiAgYXN5bmMgdGhlcmFwaXN0RXhpc3RzKHRoZXJhcGlzdElkOiBudW1iZXIpOiBQcm9taXNlPGJvb2xlYW4+IHtcbiAgICB0cnkge1xuICAgICAgY29uc3QgdGhlcmFwaXN0ID0gYXdhaXQgdGhpcy5wcmlzbWEudXNlci5maW5kVW5pcXVlKHtcbiAgICAgICAgd2hlcmU6IHsgaWQ6IHRoZXJhcGlzdElkIH0sXG4gICAgICB9KTtcblxuICAgICAgcmV0dXJuIHRoZXJhcGlzdD8ucm9sZSA9PT0gJ3RoZXJhcGlzdCc7XG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIGxvZ2dlci5lcnJvcignRXJyb3IgY2hlY2tpbmcgdGhlcmFwaXN0IGV4aXN0ZW5jZScsIHtcbiAgICAgICAgdGhlcmFwaXN0SWQsXG4gICAgICAgIGVycm9yOiBlcnJvciBpbnN0YW5jZW9mIEVycm9yID8gZXJyb3IubWVzc2FnZSA6IFN0cmluZyhlcnJvciksXG4gICAgICB9KTtcbiAgICAgIHJldHVybiBmYWxzZTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogQ2hlY2sgZm9yIGR1cGxpY2F0ZSB0aGVyYXBpc3QgYnkgbmFtZSBhbmQgbG9jYXRpb25cbiAgICogXG4gICAqIEBwYXJhbSBmaXJzdE5hbWUgLSBGaXJzdCBuYW1lXG4gICAqIEBwYXJhbSBsYXN0TmFtZSAtIExhc3QgbmFtZVxuICAgKiBAcGFyYW0gbG9jYXRpb24gLSBMb2NhdGlvblxuICAgKiBAcGFyYW0gZXhjbHVkZUlkIC0gVGhlcmFwaXN0IElEIHRvIGV4Y2x1ZGUgZnJvbSBjaGVja1xuICAgKiBAcmV0dXJucyB0cnVlIGlmIGR1cGxpY2F0ZSBleGlzdHNcbiAgICovXG4gIGFzeW5jIGNoZWNrRHVwbGljYXRlVGhlcmFwaXN0KFxuICAgIGZpcnN0TmFtZTogc3RyaW5nLFxuICAgIGxhc3ROYW1lOiBzdHJpbmcsXG4gICAgbG9jYXRpb246IHN0cmluZyxcbiAgICBleGNsdWRlSWQ/OiBudW1iZXJcbiAgKTogUHJvbWlzZTxib29sZWFuPiB7XG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IHdoZXJlOiBhbnkgPSB7XG4gICAgICAgIHJvbGU6ICd0aGVyYXBpc3QnLFxuICAgICAgICBmaXJzdE5hbWUsXG4gICAgICAgIGxhc3ROYW1lLFxuICAgICAgICB0aGVyYXBpc3RQcm9maWxlOiB7XG4gICAgICAgICAgbG9jYXRpb24sXG4gICAgICAgIH0sXG4gICAgICB9O1xuXG4gICAgICBpZiAoZXhjbHVkZUlkKSB7XG4gICAgICAgIHdoZXJlLmlkID0geyBub3Q6IGV4Y2x1ZGVJZCB9O1xuICAgICAgfVxuXG4gICAgICBjb25zdCBjb3VudCA9IGF3YWl0IHRoaXMucHJpc21hLnVzZXIuY291bnQoeyB3aGVyZSB9KTtcblxuICAgICAgcmV0dXJuIGNvdW50ID4gMDtcbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgbG9nZ2VyLmVycm9yKCdFcnJvciBjaGVja2luZyBkdXBsaWNhdGUgdGhlcmFwaXN0Jywge1xuICAgICAgICBmaXJzdE5hbWUsXG4gICAgICAgIGxhc3ROYW1lLFxuICAgICAgICBsb2NhdGlvbixcbiAgICAgICAgZXJyb3I6IGVycm9yIGluc3RhbmNlb2YgRXJyb3IgPyBlcnJvci5tZXNzYWdlIDogU3RyaW5nKGVycm9yKSxcbiAgICAgIH0pO1xuICAgICAgcmV0dXJuIGZhbHNlO1xuICAgIH1cbiAgfVxufVxuIl19