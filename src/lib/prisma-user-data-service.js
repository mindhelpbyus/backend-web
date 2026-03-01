"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PrismaUserDataService = void 0;
const prisma_service_1 = require("./prisma-service");
const logger_1 = require("../shared/logger");
const therapist_transformer_1 = require("../shared/therapist-transformer");
const logger = new logger_1.Logger('PrismaUserDataService');
/**
 * Prisma-based user data service for handling user management operations
 * Provides abstraction layer for user CRUD operations using Prisma ORM
 */
class PrismaUserDataService {
    constructor() {
        this.prisma = (0, prisma_service_1.getPrisma)();
    }
    /**
     * Create a new user (therapist or client)
     */
    async createUser(userData) {
        try {
            const user = await this.prisma.user.create({
                data: {
                    email: userData.email,
                    firstName: userData.firstName,
                    lastName: userData.lastName,
                    role: userData.role,
                    organizationId: userData.organizationId,
                    isActive: userData.isActive !== false,
                },
                include: {
                    organization: true,
                    therapistProfile: true,
                    clientProfile: true,
                },
            });
            logger.info('User created via Prisma', {
                userId: String(user.id),
                email: user.email,
                role: user.role,
            });
            return user;
        }
        catch (error) {
            logger.error('Error creating user via Prisma', {
                email: userData.email,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Get user by ID
     */
    async getUserById(userId) {
        try {
            const user = await this.prisma.user.findUnique({
                where: { id: userId },
                include: {
                    organization: true,
                    therapistProfile: true,
                    clientProfile: {
                        include: {
                            assignedTherapist: true,
                        },
                    },
                },
            });
            if (!user) {
                logger.warn('User not found', { userId: String(userId) });
                return null;
            }
            return user;
        }
        catch (error) {
            logger.error('Error getting user by ID', {
                userId: String(userId),
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Get user by email
     */
    async getUserByEmail(email) {
        try {
            const user = await this.prisma.user.findUnique({
                where: { email },
                include: {
                    organization: true,
                    therapistProfile: true,
                    clientProfile: {
                        include: {
                            assignedTherapist: true,
                        },
                    },
                },
            });
            return user;
        }
        catch (error) {
            logger.error('Error getting user by email', {
                email,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Get all users with optional filtering
     */
    async getAllUsers(filters) {
        try {
            const whereConditions = {};
            if (filters === null || filters === void 0 ? void 0 : filters.role) {
                whereConditions.role = filters.role;
            }
            if (filters === null || filters === void 0 ? void 0 : filters.organizationId) {
                whereConditions.organizationId = filters.organizationId;
            }
            if ((filters === null || filters === void 0 ? void 0 : filters.isActive) !== undefined) {
                whereConditions.isActive = filters.isActive;
            }
            const users = await this.prisma.user.findMany({
                where: whereConditions,
                include: {
                    organization: true,
                    therapistProfile: true,
                    clientProfile: true,
                },
            });
            logger.info('Retrieved all users', {
                count: String(users.length),
                filters: JSON.stringify(filters),
            });
            return users;
        }
        catch (error) {
            logger.error('Error getting all users', {
                filters: JSON.stringify(filters),
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Update user information
     */
    async updateUser(userId, updateData) {
        try {
            const user = await this.prisma.user.update({
                where: { id: userId },
                data: updateData,
                include: {
                    organization: true,
                    therapistProfile: true,
                    clientProfile: true,
                },
            });
            logger.info('User updated via Prisma', {
                userId: String(userId),
                fieldsUpdated: Object.keys(updateData),
            });
            return user;
        }
        catch (error) {
            logger.error('Error updating user', {
                userId: String(userId),
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Delete user
     */
    async deleteUser(userId) {
        try {
            const user = await this.prisma.user.delete({
                where: { id: userId },
            });
            logger.info('User deleted via Prisma', {
                userId: String(userId),
            });
            return user;
        }
        catch (error) {
            logger.error('Error deleting user', {
                userId: String(userId),
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Create therapist profile for a user
     */
    async createTherapistProfile(userId, profileData) {
        try {
            const profile = await this.prisma.therapistProfile.create({
                data: {
                    userId,
                    licenseNumber: profileData.licenseNumber,
                    licenseState: profileData.licenseState,
                    clinicalSpecialties: profileData.clinicalSpecialties || [],
                    therapeuticModalities: profileData.therapeuticModalities || [],
                    languagesSpoken: profileData.languagesSpoken || [],
                    sessionLengthsOffered: profileData.sessionLengthsOffered || [],
                    acceptedInsurances: profileData.acceptedInsurances || [],
                    bio: profileData.bio,
                    yearsOfExperience: profileData.yearsOfExperience,
                    acceptingNewClients: profileData.acceptingNewClients !== false,
                    timezone: profileData.timezone || 'UTC',
                },
                include: {
                    user: true,
                },
            });
            // Update user with profilePhoto if provided
            if (profileData.profilePhoto) {
                await this.prisma.user.update({
                    where: { id: userId },
                    data: { profilePhoto: profileData.profilePhoto },
                });
            }
            logger.info('Therapist profile created', {
                userId: String(userId),
                profileId: String(userId),
            });
            return profile;
        }
        catch (error) {
            logger.error('Error creating therapist profile', {
                userId: String(userId),
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Update therapist profile
     */
    async updateTherapistProfile(userId, profileData) {
        try {
            // Extract profilePhoto from profileData if present
            const { profilePhoto, ...therapistProfileData } = profileData;
            const profile = await this.prisma.therapistProfile.update({
                where: { userId },
                data: therapistProfileData,
                include: {
                    user: true,
                },
            });
            // Update user with profilePhoto if provided
            if (profilePhoto) {
                await this.prisma.user.update({
                    where: { id: userId },
                    data: { profilePhoto },
                });
            }
            logger.info('Therapist profile updated', {
                userId: String(userId),
                fieldsUpdated: Object.keys(profileData),
            });
            return profile;
        }
        catch (error) {
            logger.error('Error updating therapist profile', {
                userId: String(userId),
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Get therapist profile
     */
    async getTherapistProfile(userId) {
        try {
            const profile = await this.prisma.therapistProfile.findUnique({
                where: { userId },
                include: {
                    user: true,
                    clientProfiles: true,
                },
            });
            return profile;
        }
        catch (error) {
            logger.error('Error getting therapist profile', {
                userId: String(userId),
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Create client profile for a user
     */
    async createClientProfile(userId, profileData) {
        try {
            const profile = await this.prisma.clientProfile.create({
                data: {
                    userId,
                    assignedTherapistId: profileData.assignedTherapistId,
                    medicalHistory: profileData.medicalHistory,
                    treatmentPlan: profileData.treatmentPlan,
                    safetyRiskLevel: profileData.safetyRiskLevel,
                    safetyRiskAssessment: profileData.safetyRiskAssessment,
                    emergencyContact: profileData.emergencyContact,
                    insuranceProvider: profileData.insuranceProvider,
                    insurancePolicyNumber: profileData.insurancePolicyNumber,
                    insuranceGroupNumber: profileData.insuranceGroupNumber,
                    preferredSessionLength: profileData.preferredSessionLength,
                    preferredTherapyType: profileData.preferredTherapyType,
                },
                include: {
                    user: true,
                    assignedTherapist: true,
                },
            });
            logger.info('Client profile created', {
                userId: String(userId),
                profileId: String(userId),
            });
            return profile;
        }
        catch (error) {
            logger.error('Error creating client profile', {
                userId: String(userId),
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Update client profile
     */
    async updateClientProfile(userId, profileData) {
        try {
            const profile = await this.prisma.clientProfile.update({
                where: { userId },
                data: profileData,
                include: {
                    user: true,
                    assignedTherapist: true,
                },
            });
            logger.info('Client profile updated', {
                userId: String(userId),
                fieldsUpdated: Object.keys(profileData),
            });
            return profile;
        }
        catch (error) {
            logger.error('Error updating client profile', {
                userId: String(userId),
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Get client profile
     */
    async getClientProfile(userId) {
        try {
            const profile = await this.prisma.clientProfile.findUnique({
                where: { userId },
                include: {
                    user: true,
                    assignedTherapist: true,
                },
            });
            return profile;
        }
        catch (error) {
            logger.error('Error getting client profile', {
                userId: String(userId),
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Create user and therapist profile from doctor data
     */
    async createTherapistFromDoctor(doctorData) {
        try {
            const transformed = therapist_transformer_1.DoctorToTherapistTransformer.transformDoctorToTherapist(doctorData);
            // Create user first
            const user = await this.createUser(transformed.user);
            // Create therapist profile
            const profile = await this.createTherapistProfile(user.id, transformed.therapistProfile);
            logger.info('Therapist created from doctor data', {
                userId: String(user.id),
                doctorId: doctorData.doctorId || doctorData.id,
            });
            return { user, profile };
        }
        catch (error) {
            logger.error('Error creating therapist from doctor data', {
                doctorId: doctorData.doctorId || doctorData.id,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Create user and client profile from patient data
     */
    async createClientFromPatient(patientData) {
        try {
            // Extract user information
            const userData = {
                email: patientData.email || `patient-${patientData.patientId || patientData.id}@example.com`,
                firstName: patientData.firstName || '',
                lastName: patientData.lastName || '',
                role: 'client',
                organizationId: patientData.organizationId,
                isActive: patientData.isActive !== false,
            };
            // Create user first
            const user = await this.createUser(userData);
            // Create client profile with medical history and treatment plan
            const profileData = {
                medicalHistory: patientData.medicalHistory,
                treatmentPlan: patientData.treatmentPlan,
                safetyRiskLevel: patientData.safetyRiskLevel,
                safetyRiskAssessment: patientData.safetyRiskAssessment,
                emergencyContact: patientData.emergencyContact,
                insuranceProvider: patientData.insuranceProvider,
                insurancePolicyNumber: patientData.insurancePolicyNumber,
                insuranceGroupNumber: patientData.insuranceGroupNumber,
                preferredSessionLength: patientData.preferredSessionLength,
                preferredTherapyType: patientData.preferredTherapyType,
            };
            const profile = await this.createClientProfile(user.id, profileData);
            logger.info('Client created from patient data', {
                userId: String(user.id),
                patientId: patientData.patientId || patientData.id,
            });
            return { user, profile };
        }
        catch (error) {
            logger.error('Error creating client from patient data', {
                patientId: patientData.patientId || patientData.id,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
}
exports.PrismaUserDataService = PrismaUserDataService;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoicHJpc21hLXVzZXItZGF0YS1zZXJ2aWNlLmpzIiwic291cmNlUm9vdCI6IiIsInNvdXJjZXMiOlsicHJpc21hLXVzZXItZGF0YS1zZXJ2aWNlLnRzIl0sIm5hbWVzIjpbXSwibWFwcGluZ3MiOiI7OztBQUFBLHFEQUE2QztBQUM3Qyw2Q0FBMEM7QUFDMUMsMkVBQStFO0FBRS9FLE1BQU0sTUFBTSxHQUFHLElBQUksZUFBTSxDQUFDLHVCQUF1QixDQUFDLENBQUM7QUFFbkQ7OztHQUdHO0FBQ0gsTUFBYSxxQkFBcUI7SUFBbEM7UUFDVSxXQUFNLEdBQUcsSUFBQSwwQkFBUyxHQUFFLENBQUM7SUEraUIvQixDQUFDO0lBN2lCQzs7T0FFRztJQUNILEtBQUssQ0FBQyxVQUFVLENBQUMsUUFPaEI7UUFDQyxJQUFJLENBQUM7WUFDSCxNQUFNLElBQUksR0FBRyxNQUFNLElBQUksQ0FBQyxNQUFNLENBQUMsSUFBSSxDQUFDLE1BQU0sQ0FBQztnQkFDekMsSUFBSSxFQUFFO29CQUNKLEtBQUssRUFBRSxRQUFRLENBQUMsS0FBSztvQkFDckIsU0FBUyxFQUFFLFFBQVEsQ0FBQyxTQUFTO29CQUM3QixRQUFRLEVBQUUsUUFBUSxDQUFDLFFBQVE7b0JBQzNCLElBQUksRUFBRSxRQUFRLENBQUMsSUFBSTtvQkFDbkIsY0FBYyxFQUFFLFFBQVEsQ0FBQyxjQUFjO29CQUN2QyxRQUFRLEVBQUUsUUFBUSxDQUFDLFFBQVEsS0FBSyxLQUFLO2lCQUN0QztnQkFDRCxPQUFPLEVBQUU7b0JBQ1AsWUFBWSxFQUFFLElBQUk7b0JBQ2xCLGdCQUFnQixFQUFFLElBQUk7b0JBQ3RCLGFBQWEsRUFBRSxJQUFJO2lCQUNwQjthQUNGLENBQUMsQ0FBQztZQUVILE1BQU0sQ0FBQyxJQUFJLENBQUMseUJBQXlCLEVBQUU7Z0JBQ3JDLE1BQU0sRUFBRSxNQUFNLENBQUMsSUFBSSxDQUFDLEVBQUUsQ0FBQztnQkFDdkIsS0FBSyxFQUFFLElBQUksQ0FBQyxLQUFLO2dCQUNqQixJQUFJLEVBQUUsSUFBSSxDQUFDLElBQUk7YUFDaEIsQ0FBQyxDQUFDO1lBRUgsT0FBTyxJQUFJLENBQUM7UUFDZCxDQUFDO1FBQUMsT0FBTyxLQUFLLEVBQUUsQ0FBQztZQUNmLE1BQU0sQ0FBQyxLQUFLLENBQUMsZ0NBQWdDLEVBQUU7Z0JBQzdDLEtBQUssRUFBRSxRQUFRLENBQUMsS0FBSztnQkFDckIsS0FBSyxFQUFFLEtBQUssWUFBWSxLQUFLLENBQUMsQ0FBQyxDQUFDLEtBQUssQ0FBQyxPQUFPLENBQUMsQ0FBQyxDQUFDLE1BQU0sQ0FBQyxLQUFLLENBQUM7YUFDOUQsQ0FBQyxDQUFDO1lBQ0gsTUFBTSxLQUFLLENBQUM7UUFDZCxDQUFDO0lBQ0gsQ0FBQztJQUVEOztPQUVHO0lBQ0gsS0FBSyxDQUFDLFdBQVcsQ0FBQyxNQUFjO1FBQzlCLElBQUksQ0FBQztZQUNILE1BQU0sSUFBSSxHQUFHLE1BQU0sSUFBSSxDQUFDLE1BQU0sQ0FBQyxJQUFJLENBQUMsVUFBVSxDQUFDO2dCQUM3QyxLQUFLLEVBQUUsRUFBRSxFQUFFLEVBQUUsTUFBTSxFQUFFO2dCQUNyQixPQUFPLEVBQUU7b0JBQ1AsWUFBWSxFQUFFLElBQUk7b0JBQ2xCLGdCQUFnQixFQUFFLElBQUk7b0JBQ3RCLGFBQWEsRUFBRTt3QkFDYixPQUFPLEVBQUU7NEJBQ1AsaUJBQWlCLEVBQUUsSUFBSTt5QkFDeEI7cUJBQ0Y7aUJBQ0Y7YUFDRixDQUFDLENBQUM7WUFFSCxJQUFJLENBQUMsSUFBSSxFQUFFLENBQUM7Z0JBQ1YsTUFBTSxDQUFDLElBQUksQ0FBQyxnQkFBZ0IsRUFBRSxFQUFFLE1BQU0sRUFBRSxNQUFNLENBQUMsTUFBTSxDQUFDLEVBQUUsQ0FBQyxDQUFDO2dCQUMxRCxPQUFPLElBQUksQ0FBQztZQUNkLENBQUM7WUFFRCxPQUFPLElBQUksQ0FBQztRQUNkLENBQUM7UUFBQyxPQUFPLEtBQUssRUFBRSxDQUFDO1lBQ2YsTUFBTSxDQUFDLEtBQUssQ0FBQywwQkFBMEIsRUFBRTtnQkFDdkMsTUFBTSxFQUFFLE1BQU0sQ0FBQyxNQUFNLENBQUM7Z0JBQ3RCLEtBQUssRUFBRSxLQUFLLFlBQVksS0FBSyxDQUFDLENBQUMsQ0FBQyxLQUFLLENBQUMsT0FBTyxDQUFDLENBQUMsQ0FBQyxNQUFNLENBQUMsS0FBSyxDQUFDO2FBQzlELENBQUMsQ0FBQztZQUNILE1BQU0sS0FBSyxDQUFDO1FBQ2QsQ0FBQztJQUNILENBQUM7SUFFRDs7T0FFRztJQUNILEtBQUssQ0FBQyxjQUFjLENBQUMsS0FBYTtRQUNoQyxJQUFJLENBQUM7WUFDSCxNQUFNLElBQUksR0FBRyxNQUFNLElBQUksQ0FBQyxNQUFNLENBQUMsSUFBSSxDQUFDLFVBQVUsQ0FBQztnQkFDN0MsS0FBSyxFQUFFLEVBQUUsS0FBSyxFQUFFO2dCQUNoQixPQUFPLEVBQUU7b0JBQ1AsWUFBWSxFQUFFLElBQUk7b0JBQ2xCLGdCQUFnQixFQUFFLElBQUk7b0JBQ3RCLGFBQWEsRUFBRTt3QkFDYixPQUFPLEVBQUU7NEJBQ1AsaUJBQWlCLEVBQUUsSUFBSTt5QkFDeEI7cUJBQ0Y7aUJBQ0Y7YUFDRixDQUFDLENBQUM7WUFFSCxPQUFPLElBQUksQ0FBQztRQUNkLENBQUM7UUFBQyxPQUFPLEtBQUssRUFBRSxDQUFDO1lBQ2YsTUFBTSxDQUFDLEtBQUssQ0FBQyw2QkFBNkIsRUFBRTtnQkFDMUMsS0FBSztnQkFDTCxLQUFLLEVBQUUsS0FBSyxZQUFZLEtBQUssQ0FBQyxDQUFDLENBQUMsS0FBSyxDQUFDLE9BQU8sQ0FBQyxDQUFDLENBQUMsTUFBTSxDQUFDLEtBQUssQ0FBQzthQUM5RCxDQUFDLENBQUM7WUFDSCxNQUFNLEtBQUssQ0FBQztRQUNkLENBQUM7SUFDSCxDQUFDO0lBRUQ7O09BRUc7SUFDSCxLQUFLLENBQUMsV0FBVyxDQUFDLE9BSWpCO1FBQ0MsSUFBSSxDQUFDO1lBQ0gsTUFBTSxlQUFlLEdBQVEsRUFBRSxDQUFDO1lBRWhDLElBQUksT0FBTyxhQUFQLE9BQU8sdUJBQVAsT0FBTyxDQUFFLElBQUksRUFBRSxDQUFDO2dCQUNsQixlQUFlLENBQUMsSUFBSSxHQUFHLE9BQU8sQ0FBQyxJQUFJLENBQUM7WUFDdEMsQ0FBQztZQUVELElBQUksT0FBTyxhQUFQLE9BQU8sdUJBQVAsT0FBTyxDQUFFLGNBQWMsRUFBRSxDQUFDO2dCQUM1QixlQUFlLENBQUMsY0FBYyxHQUFHLE9BQU8sQ0FBQyxjQUFjLENBQUM7WUFDMUQsQ0FBQztZQUVELElBQUksQ0FBQSxPQUFPLGFBQVAsT0FBTyx1QkFBUCxPQUFPLENBQUUsUUFBUSxNQUFLLFNBQVMsRUFBRSxDQUFDO2dCQUNwQyxlQUFlLENBQUMsUUFBUSxHQUFHLE9BQU8sQ0FBQyxRQUFRLENBQUM7WUFDOUMsQ0FBQztZQUVELE1BQU0sS0FBSyxHQUFHLE1BQU0sSUFBSSxDQUFDLE1BQU0sQ0FBQyxJQUFJLENBQUMsUUFBUSxDQUFDO2dCQUM1QyxLQUFLLEVBQUUsZUFBZTtnQkFDdEIsT0FBTyxFQUFFO29CQUNQLFlBQVksRUFBRSxJQUFJO29CQUNsQixnQkFBZ0IsRUFBRSxJQUFJO29CQUN0QixhQUFhLEVBQUUsSUFBSTtpQkFDcEI7YUFDRixDQUFDLENBQUM7WUFFSCxNQUFNLENBQUMsSUFBSSxDQUFDLHFCQUFxQixFQUFFO2dCQUNqQyxLQUFLLEVBQUUsTUFBTSxDQUFDLEtBQUssQ0FBQyxNQUFNLENBQUM7Z0JBQzNCLE9BQU8sRUFBRSxJQUFJLENBQUMsU0FBUyxDQUFDLE9BQU8sQ0FBQzthQUNqQyxDQUFDLENBQUM7WUFFSCxPQUFPLEtBQUssQ0FBQztRQUNmLENBQUM7UUFBQyxPQUFPLEtBQUssRUFBRSxDQUFDO1lBQ2YsTUFBTSxDQUFDLEtBQUssQ0FBQyx5QkFBeUIsRUFBRTtnQkFDdEMsT0FBTyxFQUFFLElBQUksQ0FBQyxTQUFTLENBQUMsT0FBTyxDQUFDO2dCQUNoQyxLQUFLLEVBQUUsS0FBSyxZQUFZLEtBQUssQ0FBQyxDQUFDLENBQUMsS0FBSyxDQUFDLE9BQU8sQ0FBQyxDQUFDLENBQUMsTUFBTSxDQUFDLEtBQUssQ0FBQzthQUM5RCxDQUFDLENBQUM7WUFDSCxNQUFNLEtBQUssQ0FBQztRQUNkLENBQUM7SUFDSCxDQUFDO0lBRUQ7O09BRUc7SUFDSCxLQUFLLENBQUMsVUFBVSxDQUNkLE1BQWMsRUFDZCxVQU1FO1FBRUYsSUFBSSxDQUFDO1lBQ0gsTUFBTSxJQUFJLEdBQUcsTUFBTSxJQUFJLENBQUMsTUFBTSxDQUFDLElBQUksQ0FBQyxNQUFNLENBQUM7Z0JBQ3pDLEtBQUssRUFBRSxFQUFFLEVBQUUsRUFBRSxNQUFNLEVBQUU7Z0JBQ3JCLElBQUksRUFBRSxVQUFVO2dCQUNoQixPQUFPLEVBQUU7b0JBQ1AsWUFBWSxFQUFFLElBQUk7b0JBQ2xCLGdCQUFnQixFQUFFLElBQUk7b0JBQ3RCLGFBQWEsRUFBRSxJQUFJO2lCQUNwQjthQUNGLENBQUMsQ0FBQztZQUVILE1BQU0sQ0FBQyxJQUFJLENBQUMseUJBQXlCLEVBQUU7Z0JBQ3JDLE1BQU0sRUFBRSxNQUFNLENBQUMsTUFBTSxDQUFDO2dCQUN0QixhQUFhLEVBQUUsTUFBTSxDQUFDLElBQUksQ0FBQyxVQUFVLENBQUM7YUFDdkMsQ0FBQyxDQUFDO1lBRUgsT0FBTyxJQUFJLENBQUM7UUFDZCxDQUFDO1FBQUMsT0FBTyxLQUFLLEVBQUUsQ0FBQztZQUNmLE1BQU0sQ0FBQyxLQUFLLENBQUMscUJBQXFCLEVBQUU7Z0JBQ2xDLE1BQU0sRUFBRSxNQUFNLENBQUMsTUFBTSxDQUFDO2dCQUN0QixLQUFLLEVBQUUsS0FBSyxZQUFZLEtBQUssQ0FBQyxDQUFDLENBQUMsS0FBSyxDQUFDLE9BQU8sQ0FBQyxDQUFDLENBQUMsTUFBTSxDQUFDLEtBQUssQ0FBQzthQUM5RCxDQUFDLENBQUM7WUFDSCxNQUFNLEtBQUssQ0FBQztRQUNkLENBQUM7SUFDSCxDQUFDO0lBRUQ7O09BRUc7SUFDSCxLQUFLLENBQUMsVUFBVSxDQUFDLE1BQWM7UUFDN0IsSUFBSSxDQUFDO1lBQ0gsTUFBTSxJQUFJLEdBQUcsTUFBTSxJQUFJLENBQUMsTUFBTSxDQUFDLElBQUksQ0FBQyxNQUFNLENBQUM7Z0JBQ3pDLEtBQUssRUFBRSxFQUFFLEVBQUUsRUFBRSxNQUFNLEVBQUU7YUFDdEIsQ0FBQyxDQUFDO1lBRUgsTUFBTSxDQUFDLElBQUksQ0FBQyx5QkFBeUIsRUFBRTtnQkFDckMsTUFBTSxFQUFFLE1BQU0sQ0FBQyxNQUFNLENBQUM7YUFDdkIsQ0FBQyxDQUFDO1lBRUgsT0FBTyxJQUFJLENBQUM7UUFDZCxDQUFDO1FBQUMsT0FBTyxLQUFLLEVBQUUsQ0FBQztZQUNmLE1BQU0sQ0FBQyxLQUFLLENBQUMscUJBQXFCLEVBQUU7Z0JBQ2xDLE1BQU0sRUFBRSxNQUFNLENBQUMsTUFBTSxDQUFDO2dCQUN0QixLQUFLLEVBQUUsS0FBSyxZQUFZLEtBQUssQ0FBQyxDQUFDLENBQUMsS0FBSyxDQUFDLE9BQU8sQ0FBQyxDQUFDLENBQUMsTUFBTSxDQUFDLEtBQUssQ0FBQzthQUM5RCxDQUFDLENBQUM7WUFDSCxNQUFNLEtBQUssQ0FBQztRQUNkLENBQUM7SUFDSCxDQUFDO0lBRUQ7O09BRUc7SUFDSCxLQUFLLENBQUMsc0JBQXNCLENBQzFCLE1BQWMsRUFDZCxXQWFDO1FBRUQsSUFBSSxDQUFDO1lBQ0gsTUFBTSxPQUFPLEdBQUcsTUFBTSxJQUFJLENBQUMsTUFBTSxDQUFDLGdCQUFnQixDQUFDLE1BQU0sQ0FBQztnQkFDeEQsSUFBSSxFQUFFO29CQUNKLE1BQU07b0JBQ04sYUFBYSxFQUFFLFdBQVcsQ0FBQyxhQUFhO29CQUN4QyxZQUFZLEVBQUUsV0FBVyxDQUFDLFlBQVk7b0JBQ3RDLG1CQUFtQixFQUFFLFdBQVcsQ0FBQyxtQkFBbUIsSUFBSSxFQUFFO29CQUMxRCxxQkFBcUIsRUFBRSxXQUFXLENBQUMscUJBQXFCLElBQUksRUFBRTtvQkFDOUQsZUFBZSxFQUFFLFdBQVcsQ0FBQyxlQUFlLElBQUksRUFBRTtvQkFDbEQscUJBQXFCLEVBQUUsV0FBVyxDQUFDLHFCQUFxQixJQUFJLEVBQUU7b0JBQzlELGtCQUFrQixFQUFFLFdBQVcsQ0FBQyxrQkFBa0IsSUFBSSxFQUFFO29CQUN4RCxHQUFHLEVBQUUsV0FBVyxDQUFDLEdBQUc7b0JBQ3BCLGlCQUFpQixFQUFFLFdBQVcsQ0FBQyxpQkFBaUI7b0JBQ2hELG1CQUFtQixFQUFFLFdBQVcsQ0FBQyxtQkFBbUIsS0FBSyxLQUFLO29CQUM5RCxRQUFRLEVBQUUsV0FBVyxDQUFDLFFBQVEsSUFBSSxLQUFLO2lCQUN4QztnQkFDRCxPQUFPLEVBQUU7b0JBQ1AsSUFBSSxFQUFFLElBQUk7aUJBQ1g7YUFDRixDQUFDLENBQUM7WUFFSCw0Q0FBNEM7WUFDNUMsSUFBSSxXQUFXLENBQUMsWUFBWSxFQUFFLENBQUM7Z0JBQzdCLE1BQU0sSUFBSSxDQUFDLE1BQU0sQ0FBQyxJQUFJLENBQUMsTUFBTSxDQUFDO29CQUM1QixLQUFLLEVBQUUsRUFBRSxFQUFFLEVBQUUsTUFBTSxFQUFFO29CQUNyQixJQUFJLEVBQUUsRUFBRSxZQUFZLEVBQUUsV0FBVyxDQUFDLFlBQVksRUFBRTtpQkFDakQsQ0FBQyxDQUFDO1lBQ0wsQ0FBQztZQUVELE1BQU0sQ0FBQyxJQUFJLENBQUMsMkJBQTJCLEVBQUU7Z0JBQ3ZDLE1BQU0sRUFBRSxNQUFNLENBQUMsTUFBTSxDQUFDO2dCQUN0QixTQUFTLEVBQUUsTUFBTSxDQUFDLE1BQU0sQ0FBQzthQUMxQixDQUFDLENBQUM7WUFFSCxPQUFPLE9BQU8sQ0FBQztRQUNqQixDQUFDO1FBQUMsT0FBTyxLQUFLLEVBQUUsQ0FBQztZQUNmLE1BQU0sQ0FBQyxLQUFLLENBQUMsa0NBQWtDLEVBQUU7Z0JBQy9DLE1BQU0sRUFBRSxNQUFNLENBQUMsTUFBTSxDQUFDO2dCQUN0QixLQUFLLEVBQUUsS0FBSyxZQUFZLEtBQUssQ0FBQyxDQUFDLENBQUMsS0FBSyxDQUFDLE9BQU8sQ0FBQyxDQUFDLENBQUMsTUFBTSxDQUFDLEtBQUssQ0FBQzthQUM5RCxDQUFDLENBQUM7WUFDSCxNQUFNLEtBQUssQ0FBQztRQUNkLENBQUM7SUFDSCxDQUFDO0lBRUQ7O09BRUc7SUFDSCxLQUFLLENBQUMsc0JBQXNCLENBQzFCLE1BQWMsRUFDZCxXQWFFO1FBRUYsSUFBSSxDQUFDO1lBQ0gsbURBQW1EO1lBQ25ELE1BQU0sRUFBRSxZQUFZLEVBQUUsR0FBRyxvQkFBb0IsRUFBRSxHQUFHLFdBQVcsQ0FBQztZQUU5RCxNQUFNLE9BQU8sR0FBRyxNQUFNLElBQUksQ0FBQyxNQUFNLENBQUMsZ0JBQWdCLENBQUMsTUFBTSxDQUFDO2dCQUN4RCxLQUFLLEVBQUUsRUFBRSxNQUFNLEVBQUU7Z0JBQ2pCLElBQUksRUFBRSxvQkFBb0I7Z0JBQzFCLE9BQU8sRUFBRTtvQkFDUCxJQUFJLEVBQUUsSUFBSTtpQkFDWDthQUNGLENBQUMsQ0FBQztZQUVILDRDQUE0QztZQUM1QyxJQUFJLFlBQVksRUFBRSxDQUFDO2dCQUNqQixNQUFNLElBQUksQ0FBQyxNQUFNLENBQUMsSUFBSSxDQUFDLE1BQU0sQ0FBQztvQkFDNUIsS0FBSyxFQUFFLEVBQUUsRUFBRSxFQUFFLE1BQU0sRUFBRTtvQkFDckIsSUFBSSxFQUFFLEVBQUUsWUFBWSxFQUFFO2lCQUN2QixDQUFDLENBQUM7WUFDTCxDQUFDO1lBRUQsTUFBTSxDQUFDLElBQUksQ0FBQywyQkFBMkIsRUFBRTtnQkFDdkMsTUFBTSxFQUFFLE1BQU0sQ0FBQyxNQUFNLENBQUM7Z0JBQ3RCLGFBQWEsRUFBRSxNQUFNLENBQUMsSUFBSSxDQUFDLFdBQVcsQ0FBQzthQUN4QyxDQUFDLENBQUM7WUFFSCxPQUFPLE9BQU8sQ0FBQztRQUNqQixDQUFDO1FBQUMsT0FBTyxLQUFLLEVBQUUsQ0FBQztZQUNmLE1BQU0sQ0FBQyxLQUFLLENBQUMsa0NBQWtDLEVBQUU7Z0JBQy9DLE1BQU0sRUFBRSxNQUFNLENBQUMsTUFBTSxDQUFDO2dCQUN0QixLQUFLLEVBQUUsS0FBSyxZQUFZLEtBQUssQ0FBQyxDQUFDLENBQUMsS0FBSyxDQUFDLE9BQU8sQ0FBQyxDQUFDLENBQUMsTUFBTSxDQUFDLEtBQUssQ0FBQzthQUM5RCxDQUFDLENBQUM7WUFDSCxNQUFNLEtBQUssQ0FBQztRQUNkLENBQUM7SUFDSCxDQUFDO0lBRUQ7O09BRUc7SUFDSCxLQUFLLENBQUMsbUJBQW1CLENBQUMsTUFBYztRQUN0QyxJQUFJLENBQUM7WUFDSCxNQUFNLE9BQU8sR0FBRyxNQUFNLElBQUksQ0FBQyxNQUFNLENBQUMsZ0JBQWdCLENBQUMsVUFBVSxDQUFDO2dCQUM1RCxLQUFLLEVBQUUsRUFBRSxNQUFNLEVBQUU7Z0JBQ2pCLE9BQU8sRUFBRTtvQkFDUCxJQUFJLEVBQUUsSUFBSTtvQkFDVixjQUFjLEVBQUUsSUFBSTtpQkFDckI7YUFDRixDQUFDLENBQUM7WUFFSCxPQUFPLE9BQU8sQ0FBQztRQUNqQixDQUFDO1FBQUMsT0FBTyxLQUFLLEVBQUUsQ0FBQztZQUNmLE1BQU0sQ0FBQyxLQUFLLENBQUMsaUNBQWlDLEVBQUU7Z0JBQzlDLE1BQU0sRUFBRSxNQUFNLENBQUMsTUFBTSxDQUFDO2dCQUN0QixLQUFLLEVBQUUsS0FBSyxZQUFZLEtBQUssQ0FBQyxDQUFDLENBQUMsS0FBSyxDQUFDLE9BQU8sQ0FBQyxDQUFDLENBQUMsTUFBTSxDQUFDLEtBQUssQ0FBQzthQUM5RCxDQUFDLENBQUM7WUFDSCxNQUFNLEtBQUssQ0FBQztRQUNkLENBQUM7SUFDSCxDQUFDO0lBRUQ7O09BRUc7SUFDSCxLQUFLLENBQUMsbUJBQW1CLENBQ3ZCLE1BQWMsRUFDZCxXQVlDO1FBRUQsSUFBSSxDQUFDO1lBQ0gsTUFBTSxPQUFPLEdBQUcsTUFBTSxJQUFJLENBQUMsTUFBTSxDQUFDLGFBQWEsQ0FBQyxNQUFNLENBQUM7Z0JBQ3JELElBQUksRUFBRTtvQkFDSixNQUFNO29CQUNOLG1CQUFtQixFQUFFLFdBQVcsQ0FBQyxtQkFBbUI7b0JBQ3BELGNBQWMsRUFBRSxXQUFXLENBQUMsY0FBYztvQkFDMUMsYUFBYSxFQUFFLFdBQVcsQ0FBQyxhQUFhO29CQUN4QyxlQUFlLEVBQUUsV0FBVyxDQUFDLGVBQWU7b0JBQzVDLG9CQUFvQixFQUFFLFdBQVcsQ0FBQyxvQkFBb0I7b0JBQ3RELGdCQUFnQixFQUFFLFdBQVcsQ0FBQyxnQkFBZ0I7b0JBQzlDLGlCQUFpQixFQUFFLFdBQVcsQ0FBQyxpQkFBaUI7b0JBQ2hELHFCQUFxQixFQUFFLFdBQVcsQ0FBQyxxQkFBcUI7b0JBQ3hELG9CQUFvQixFQUFFLFdBQVcsQ0FBQyxvQkFBb0I7b0JBQ3RELHNCQUFzQixFQUFFLFdBQVcsQ0FBQyxzQkFBc0I7b0JBQzFELG9CQUFvQixFQUFFLFdBQVcsQ0FBQyxvQkFBb0I7aUJBQ3ZEO2dCQUNELE9BQU8sRUFBRTtvQkFDUCxJQUFJLEVBQUUsSUFBSTtvQkFDVixpQkFBaUIsRUFBRSxJQUFJO2lCQUN4QjthQUNGLENBQUMsQ0FBQztZQUVILE1BQU0sQ0FBQyxJQUFJLENBQUMsd0JBQXdCLEVBQUU7Z0JBQ3BDLE1BQU0sRUFBRSxNQUFNLENBQUMsTUFBTSxDQUFDO2dCQUN0QixTQUFTLEVBQUUsTUFBTSxDQUFDLE1BQU0sQ0FBQzthQUMxQixDQUFDLENBQUM7WUFFSCxPQUFPLE9BQU8sQ0FBQztRQUNqQixDQUFDO1FBQUMsT0FBTyxLQUFLLEVBQUUsQ0FBQztZQUNmLE1BQU0sQ0FBQyxLQUFLLENBQUMsK0JBQStCLEVBQUU7Z0JBQzVDLE1BQU0sRUFBRSxNQUFNLENBQUMsTUFBTSxDQUFDO2dCQUN0QixLQUFLLEVBQUUsS0FBSyxZQUFZLEtBQUssQ0FBQyxDQUFDLENBQUMsS0FBSyxDQUFDLE9BQU8sQ0FBQyxDQUFDLENBQUMsTUFBTSxDQUFDLEtBQUssQ0FBQzthQUM5RCxDQUFDLENBQUM7WUFDSCxNQUFNLEtBQUssQ0FBQztRQUNkLENBQUM7SUFDSCxDQUFDO0lBRUQ7O09BRUc7SUFDSCxLQUFLLENBQUMsbUJBQW1CLENBQ3ZCLE1BQWMsRUFDZCxXQVlFO1FBRUYsSUFBSSxDQUFDO1lBQ0gsTUFBTSxPQUFPLEdBQUcsTUFBTSxJQUFJLENBQUMsTUFBTSxDQUFDLGFBQWEsQ0FBQyxNQUFNLENBQUM7Z0JBQ3JELEtBQUssRUFBRSxFQUFFLE1BQU0sRUFBRTtnQkFDakIsSUFBSSxFQUFFLFdBQVc7Z0JBQ2pCLE9BQU8sRUFBRTtvQkFDUCxJQUFJLEVBQUUsSUFBSTtvQkFDVixpQkFBaUIsRUFBRSxJQUFJO2lCQUN4QjthQUNGLENBQUMsQ0FBQztZQUVILE1BQU0sQ0FBQyxJQUFJLENBQUMsd0JBQXdCLEVBQUU7Z0JBQ3BDLE1BQU0sRUFBRSxNQUFNLENBQUMsTUFBTSxDQUFDO2dCQUN0QixhQUFhLEVBQUUsTUFBTSxDQUFDLElBQUksQ0FBQyxXQUFXLENBQUM7YUFDeEMsQ0FBQyxDQUFDO1lBRUgsT0FBTyxPQUFPLENBQUM7UUFDakIsQ0FBQztRQUFDLE9BQU8sS0FBSyxFQUFFLENBQUM7WUFDZixNQUFNLENBQUMsS0FBSyxDQUFDLCtCQUErQixFQUFFO2dCQUM1QyxNQUFNLEVBQUUsTUFBTSxDQUFDLE1BQU0sQ0FBQztnQkFDdEIsS0FBSyxFQUFFLEtBQUssWUFBWSxLQUFLLENBQUMsQ0FBQyxDQUFDLEtBQUssQ0FBQyxPQUFPLENBQUMsQ0FBQyxDQUFDLE1BQU0sQ0FBQyxLQUFLLENBQUM7YUFDOUQsQ0FBQyxDQUFDO1lBQ0gsTUFBTSxLQUFLLENBQUM7UUFDZCxDQUFDO0lBQ0gsQ0FBQztJQUVEOztPQUVHO0lBQ0gsS0FBSyxDQUFDLGdCQUFnQixDQUFDLE1BQWM7UUFDbkMsSUFBSSxDQUFDO1lBQ0gsTUFBTSxPQUFPLEdBQUcsTUFBTSxJQUFJLENBQUMsTUFBTSxDQUFDLGFBQWEsQ0FBQyxVQUFVLENBQUM7Z0JBQ3pELEtBQUssRUFBRSxFQUFFLE1BQU0sRUFBRTtnQkFDakIsT0FBTyxFQUFFO29CQUNQLElBQUksRUFBRSxJQUFJO29CQUNWLGlCQUFpQixFQUFFLElBQUk7aUJBQ3hCO2FBQ0YsQ0FBQyxDQUFDO1lBRUgsT0FBTyxPQUFPLENBQUM7UUFDakIsQ0FBQztRQUFDLE9BQU8sS0FBSyxFQUFFLENBQUM7WUFDZixNQUFNLENBQUMsS0FBSyxDQUFDLDhCQUE4QixFQUFFO2dCQUMzQyxNQUFNLEVBQUUsTUFBTSxDQUFDLE1BQU0sQ0FBQztnQkFDdEIsS0FBSyxFQUFFLEtBQUssWUFBWSxLQUFLLENBQUMsQ0FBQyxDQUFDLEtBQUssQ0FBQyxPQUFPLENBQUMsQ0FBQyxDQUFDLE1BQU0sQ0FBQyxLQUFLLENBQUM7YUFDOUQsQ0FBQyxDQUFDO1lBQ0gsTUFBTSxLQUFLLENBQUM7UUFDZCxDQUFDO0lBQ0gsQ0FBQztJQUVEOztPQUVHO0lBQ0gsS0FBSyxDQUFDLHlCQUF5QixDQUFDLFVBQStCO1FBQzdELElBQUksQ0FBQztZQUNILE1BQU0sV0FBVyxHQUFHLG9EQUE0QixDQUFDLDBCQUEwQixDQUN6RSxVQUFVLENBQ1gsQ0FBQztZQUVGLG9CQUFvQjtZQUNwQixNQUFNLElBQUksR0FBRyxNQUFNLElBQUksQ0FBQyxVQUFVLENBQUMsV0FBVyxDQUFDLElBQUksQ0FBQyxDQUFDO1lBRXJELDJCQUEyQjtZQUMzQixNQUFNLE9BQU8sR0FBRyxNQUFNLElBQUksQ0FBQyxzQkFBc0IsQ0FBQyxJQUFJLENBQUMsRUFBRSxFQUFFLFdBQVcsQ0FBQyxnQkFBZ0IsQ0FBQyxDQUFDO1lBRXpGLE1BQU0sQ0FBQyxJQUFJLENBQUMsb0NBQW9DLEVBQUU7Z0JBQ2hELE1BQU0sRUFBRSxNQUFNLENBQUMsSUFBSSxDQUFDLEVBQUUsQ0FBQztnQkFDdkIsUUFBUSxFQUFFLFVBQVUsQ0FBQyxRQUFRLElBQUksVUFBVSxDQUFDLEVBQUU7YUFDL0MsQ0FBQyxDQUFDO1lBRUgsT0FBTyxFQUFFLElBQUksRUFBRSxPQUFPLEVBQUUsQ0FBQztRQUMzQixDQUFDO1FBQUMsT0FBTyxLQUFLLEVBQUUsQ0FBQztZQUNmLE1BQU0sQ0FBQyxLQUFLLENBQUMsMkNBQTJDLEVBQUU7Z0JBQ3hELFFBQVEsRUFBRSxVQUFVLENBQUMsUUFBUSxJQUFJLFVBQVUsQ0FBQyxFQUFFO2dCQUM5QyxLQUFLLEVBQUUsS0FBSyxZQUFZLEtBQUssQ0FBQyxDQUFDLENBQUMsS0FBSyxDQUFDLE9BQU8sQ0FBQyxDQUFDLENBQUMsTUFBTSxDQUFDLEtBQUssQ0FBQzthQUM5RCxDQUFDLENBQUM7WUFDSCxNQUFNLEtBQUssQ0FBQztRQUNkLENBQUM7SUFDSCxDQUFDO0lBRUQ7O09BRUc7SUFDSCxLQUFLLENBQUMsdUJBQXVCLENBQUMsV0FBZ0M7UUFDNUQsSUFBSSxDQUFDO1lBQ0gsMkJBQTJCO1lBQzNCLE1BQU0sUUFBUSxHQUFHO2dCQUNmLEtBQUssRUFBRSxXQUFXLENBQUMsS0FBSyxJQUFJLFdBQVcsV0FBVyxDQUFDLFNBQVMsSUFBSSxXQUFXLENBQUMsRUFBRSxjQUFjO2dCQUM1RixTQUFTLEVBQUUsV0FBVyxDQUFDLFNBQVMsSUFBSSxFQUFFO2dCQUN0QyxRQUFRLEVBQUUsV0FBVyxDQUFDLFFBQVEsSUFBSSxFQUFFO2dCQUNwQyxJQUFJLEVBQUUsUUFBUTtnQkFDZCxjQUFjLEVBQUUsV0FBVyxDQUFDLGNBQWM7Z0JBQzFDLFFBQVEsRUFBRSxXQUFXLENBQUMsUUFBUSxLQUFLLEtBQUs7YUFDekMsQ0FBQztZQUVGLG9CQUFvQjtZQUNwQixNQUFNLElBQUksR0FBRyxNQUFNLElBQUksQ0FBQyxVQUFVLENBQUMsUUFBUSxDQUFDLENBQUM7WUFFN0MsZ0VBQWdFO1lBQ2hFLE1BQU0sV0FBVyxHQUFHO2dCQUNsQixjQUFjLEVBQUUsV0FBVyxDQUFDLGNBQWM7Z0JBQzFDLGFBQWEsRUFBRSxXQUFXLENBQUMsYUFBYTtnQkFDeEMsZUFBZSxFQUFFLFdBQVcsQ0FBQyxlQUFlO2dCQUM1QyxvQkFBb0IsRUFBRSxXQUFXLENBQUMsb0JBQW9CO2dCQUN0RCxnQkFBZ0IsRUFBRSxXQUFXLENBQUMsZ0JBQWdCO2dCQUM5QyxpQkFBaUIsRUFBRSxXQUFXLENBQUMsaUJBQWlCO2dCQUNoRCxxQkFBcUIsRUFBRSxXQUFXLENBQUMscUJBQXFCO2dCQUN4RCxvQkFBb0IsRUFBRSxXQUFXLENBQUMsb0JBQW9CO2dCQUN0RCxzQkFBc0IsRUFBRSxXQUFXLENBQUMsc0JBQXNCO2dCQUMxRCxvQkFBb0IsRUFBRSxXQUFXLENBQUMsb0JBQW9CO2FBQ3ZELENBQUM7WUFFRixNQUFNLE9BQU8sR0FBRyxNQUFNLElBQUksQ0FBQyxtQkFBbUIsQ0FBQyxJQUFJLENBQUMsRUFBRSxFQUFFLFdBQVcsQ0FBQyxDQUFDO1lBRXJFLE1BQU0sQ0FBQyxJQUFJLENBQUMsa0NBQWtDLEVBQUU7Z0JBQzlDLE1BQU0sRUFBRSxNQUFNLENBQUMsSUFBSSxDQUFDLEVBQUUsQ0FBQztnQkFDdkIsU0FBUyxFQUFFLFdBQVcsQ0FBQyxTQUFTLElBQUksV0FBVyxDQUFDLEVBQUU7YUFDbkQsQ0FBQyxDQUFDO1lBRUgsT0FBTyxFQUFFLElBQUksRUFBRSxPQUFPLEVBQUUsQ0FBQztRQUMzQixDQUFDO1FBQUMsT0FBTyxLQUFLLEVBQUUsQ0FBQztZQUNmLE1BQU0sQ0FBQyxLQUFLLENBQUMseUNBQXlDLEVBQUU7Z0JBQ3RELFNBQVMsRUFBRSxXQUFXLENBQUMsU0FBUyxJQUFJLFdBQVcsQ0FBQyxFQUFFO2dCQUNsRCxLQUFLLEVBQUUsS0FBSyxZQUFZLEtBQUssQ0FBQyxDQUFDLENBQUMsS0FBSyxDQUFDLE9BQU8sQ0FBQyxDQUFDLENBQUMsTUFBTSxDQUFDLEtBQUssQ0FBQzthQUM5RCxDQUFDLENBQUM7WUFDSCxNQUFNLEtBQUssQ0FBQztRQUNkLENBQUM7SUFDSCxDQUFDO0NBQ0Y7QUFoakJELHNEQWdqQkMiLCJzb3VyY2VzQ29udGVudCI6WyJpbXBvcnQgeyBnZXRQcmlzbWEgfSBmcm9tICcuL3ByaXNtYS1zZXJ2aWNlJztcbmltcG9ydCB7IExvZ2dlciB9IGZyb20gJy4uL3NoYXJlZC9sb2dnZXInO1xuaW1wb3J0IHsgRG9jdG9yVG9UaGVyYXBpc3RUcmFuc2Zvcm1lciB9IGZyb20gJy4uL3NoYXJlZC90aGVyYXBpc3QtdHJhbnNmb3JtZXInO1xuXG5jb25zdCBsb2dnZXIgPSBuZXcgTG9nZ2VyKCdQcmlzbWFVc2VyRGF0YVNlcnZpY2UnKTtcblxuLyoqXG4gKiBQcmlzbWEtYmFzZWQgdXNlciBkYXRhIHNlcnZpY2UgZm9yIGhhbmRsaW5nIHVzZXIgbWFuYWdlbWVudCBvcGVyYXRpb25zXG4gKiBQcm92aWRlcyBhYnN0cmFjdGlvbiBsYXllciBmb3IgdXNlciBDUlVEIG9wZXJhdGlvbnMgdXNpbmcgUHJpc21hIE9STVxuICovXG5leHBvcnQgY2xhc3MgUHJpc21hVXNlckRhdGFTZXJ2aWNlIHtcbiAgcHJpdmF0ZSBwcmlzbWEgPSBnZXRQcmlzbWEoKTtcblxuICAvKipcbiAgICogQ3JlYXRlIGEgbmV3IHVzZXIgKHRoZXJhcGlzdCBvciBjbGllbnQpXG4gICAqL1xuICBhc3luYyBjcmVhdGVVc2VyKHVzZXJEYXRhOiB7XG4gICAgZW1haWw6IHN0cmluZztcbiAgICBmaXJzdE5hbWU6IHN0cmluZztcbiAgICBsYXN0TmFtZTogc3RyaW5nO1xuICAgIHJvbGU6IHN0cmluZztcbiAgICBvcmdhbml6YXRpb25JZD86IG51bWJlcjtcbiAgICBpc0FjdGl2ZT86IGJvb2xlYW47XG4gIH0pIHtcbiAgICB0cnkge1xuICAgICAgY29uc3QgdXNlciA9IGF3YWl0IHRoaXMucHJpc21hLnVzZXIuY3JlYXRlKHtcbiAgICAgICAgZGF0YToge1xuICAgICAgICAgIGVtYWlsOiB1c2VyRGF0YS5lbWFpbCxcbiAgICAgICAgICBmaXJzdE5hbWU6IHVzZXJEYXRhLmZpcnN0TmFtZSxcbiAgICAgICAgICBsYXN0TmFtZTogdXNlckRhdGEubGFzdE5hbWUsXG4gICAgICAgICAgcm9sZTogdXNlckRhdGEucm9sZSxcbiAgICAgICAgICBvcmdhbml6YXRpb25JZDogdXNlckRhdGEub3JnYW5pemF0aW9uSWQsXG4gICAgICAgICAgaXNBY3RpdmU6IHVzZXJEYXRhLmlzQWN0aXZlICE9PSBmYWxzZSxcbiAgICAgICAgfSxcbiAgICAgICAgaW5jbHVkZToge1xuICAgICAgICAgIG9yZ2FuaXphdGlvbjogdHJ1ZSxcbiAgICAgICAgICB0aGVyYXBpc3RQcm9maWxlOiB0cnVlLFxuICAgICAgICAgIGNsaWVudFByb2ZpbGU6IHRydWUsXG4gICAgICAgIH0sXG4gICAgICB9KTtcblxuICAgICAgbG9nZ2VyLmluZm8oJ1VzZXIgY3JlYXRlZCB2aWEgUHJpc21hJywge1xuICAgICAgICB1c2VySWQ6IFN0cmluZyh1c2VyLmlkKSxcbiAgICAgICAgZW1haWw6IHVzZXIuZW1haWwsXG4gICAgICAgIHJvbGU6IHVzZXIucm9sZSxcbiAgICAgIH0pO1xuXG4gICAgICByZXR1cm4gdXNlcjtcbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgbG9nZ2VyLmVycm9yKCdFcnJvciBjcmVhdGluZyB1c2VyIHZpYSBQcmlzbWEnLCB7XG4gICAgICAgIGVtYWlsOiB1c2VyRGF0YS5lbWFpbCxcbiAgICAgICAgZXJyb3I6IGVycm9yIGluc3RhbmNlb2YgRXJyb3IgPyBlcnJvci5tZXNzYWdlIDogU3RyaW5nKGVycm9yKSxcbiAgICAgIH0pO1xuICAgICAgdGhyb3cgZXJyb3I7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEdldCB1c2VyIGJ5IElEXG4gICAqL1xuICBhc3luYyBnZXRVc2VyQnlJZCh1c2VySWQ6IG51bWJlcikge1xuICAgIHRyeSB7XG4gICAgICBjb25zdCB1c2VyID0gYXdhaXQgdGhpcy5wcmlzbWEudXNlci5maW5kVW5pcXVlKHtcbiAgICAgICAgd2hlcmU6IHsgaWQ6IHVzZXJJZCB9LFxuICAgICAgICBpbmNsdWRlOiB7XG4gICAgICAgICAgb3JnYW5pemF0aW9uOiB0cnVlLFxuICAgICAgICAgIHRoZXJhcGlzdFByb2ZpbGU6IHRydWUsXG4gICAgICAgICAgY2xpZW50UHJvZmlsZToge1xuICAgICAgICAgICAgaW5jbHVkZToge1xuICAgICAgICAgICAgICBhc3NpZ25lZFRoZXJhcGlzdDogdHJ1ZSxcbiAgICAgICAgICAgIH0sXG4gICAgICAgICAgfSxcbiAgICAgICAgfSxcbiAgICAgIH0pO1xuXG4gICAgICBpZiAoIXVzZXIpIHtcbiAgICAgICAgbG9nZ2VyLndhcm4oJ1VzZXIgbm90IGZvdW5kJywgeyB1c2VySWQ6IFN0cmluZyh1c2VySWQpIH0pO1xuICAgICAgICByZXR1cm4gbnVsbDtcbiAgICAgIH1cblxuICAgICAgcmV0dXJuIHVzZXI7XG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIGxvZ2dlci5lcnJvcignRXJyb3IgZ2V0dGluZyB1c2VyIGJ5IElEJywge1xuICAgICAgICB1c2VySWQ6IFN0cmluZyh1c2VySWQpLFxuICAgICAgICBlcnJvcjogZXJyb3IgaW5zdGFuY2VvZiBFcnJvciA/IGVycm9yLm1lc3NhZ2UgOiBTdHJpbmcoZXJyb3IpLFxuICAgICAgfSk7XG4gICAgICB0aHJvdyBlcnJvcjtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogR2V0IHVzZXIgYnkgZW1haWxcbiAgICovXG4gIGFzeW5jIGdldFVzZXJCeUVtYWlsKGVtYWlsOiBzdHJpbmcpIHtcbiAgICB0cnkge1xuICAgICAgY29uc3QgdXNlciA9IGF3YWl0IHRoaXMucHJpc21hLnVzZXIuZmluZFVuaXF1ZSh7XG4gICAgICAgIHdoZXJlOiB7IGVtYWlsIH0sXG4gICAgICAgIGluY2x1ZGU6IHtcbiAgICAgICAgICBvcmdhbml6YXRpb246IHRydWUsXG4gICAgICAgICAgdGhlcmFwaXN0UHJvZmlsZTogdHJ1ZSxcbiAgICAgICAgICBjbGllbnRQcm9maWxlOiB7XG4gICAgICAgICAgICBpbmNsdWRlOiB7XG4gICAgICAgICAgICAgIGFzc2lnbmVkVGhlcmFwaXN0OiB0cnVlLFxuICAgICAgICAgICAgfSxcbiAgICAgICAgICB9LFxuICAgICAgICB9LFxuICAgICAgfSk7XG5cbiAgICAgIHJldHVybiB1c2VyO1xuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBsb2dnZXIuZXJyb3IoJ0Vycm9yIGdldHRpbmcgdXNlciBieSBlbWFpbCcsIHtcbiAgICAgICAgZW1haWwsXG4gICAgICAgIGVycm9yOiBlcnJvciBpbnN0YW5jZW9mIEVycm9yID8gZXJyb3IubWVzc2FnZSA6IFN0cmluZyhlcnJvciksXG4gICAgICB9KTtcbiAgICAgIHRocm93IGVycm9yO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBHZXQgYWxsIHVzZXJzIHdpdGggb3B0aW9uYWwgZmlsdGVyaW5nXG4gICAqL1xuICBhc3luYyBnZXRBbGxVc2VycyhmaWx0ZXJzPzoge1xuICAgIHJvbGU/OiBzdHJpbmc7XG4gICAgb3JnYW5pemF0aW9uSWQ/OiBudW1iZXI7XG4gICAgaXNBY3RpdmU/OiBib29sZWFuO1xuICB9KSB7XG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IHdoZXJlQ29uZGl0aW9uczogYW55ID0ge307XG5cbiAgICAgIGlmIChmaWx0ZXJzPy5yb2xlKSB7XG4gICAgICAgIHdoZXJlQ29uZGl0aW9ucy5yb2xlID0gZmlsdGVycy5yb2xlO1xuICAgICAgfVxuXG4gICAgICBpZiAoZmlsdGVycz8ub3JnYW5pemF0aW9uSWQpIHtcbiAgICAgICAgd2hlcmVDb25kaXRpb25zLm9yZ2FuaXphdGlvbklkID0gZmlsdGVycy5vcmdhbml6YXRpb25JZDtcbiAgICAgIH1cblxuICAgICAgaWYgKGZpbHRlcnM/LmlzQWN0aXZlICE9PSB1bmRlZmluZWQpIHtcbiAgICAgICAgd2hlcmVDb25kaXRpb25zLmlzQWN0aXZlID0gZmlsdGVycy5pc0FjdGl2ZTtcbiAgICAgIH1cblxuICAgICAgY29uc3QgdXNlcnMgPSBhd2FpdCB0aGlzLnByaXNtYS51c2VyLmZpbmRNYW55KHtcbiAgICAgICAgd2hlcmU6IHdoZXJlQ29uZGl0aW9ucyxcbiAgICAgICAgaW5jbHVkZToge1xuICAgICAgICAgIG9yZ2FuaXphdGlvbjogdHJ1ZSxcbiAgICAgICAgICB0aGVyYXBpc3RQcm9maWxlOiB0cnVlLFxuICAgICAgICAgIGNsaWVudFByb2ZpbGU6IHRydWUsXG4gICAgICAgIH0sXG4gICAgICB9KTtcblxuICAgICAgbG9nZ2VyLmluZm8oJ1JldHJpZXZlZCBhbGwgdXNlcnMnLCB7XG4gICAgICAgIGNvdW50OiBTdHJpbmcodXNlcnMubGVuZ3RoKSxcbiAgICAgICAgZmlsdGVyczogSlNPTi5zdHJpbmdpZnkoZmlsdGVycyksXG4gICAgICB9KTtcblxuICAgICAgcmV0dXJuIHVzZXJzO1xuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBsb2dnZXIuZXJyb3IoJ0Vycm9yIGdldHRpbmcgYWxsIHVzZXJzJywge1xuICAgICAgICBmaWx0ZXJzOiBKU09OLnN0cmluZ2lmeShmaWx0ZXJzKSxcbiAgICAgICAgZXJyb3I6IGVycm9yIGluc3RhbmNlb2YgRXJyb3IgPyBlcnJvci5tZXNzYWdlIDogU3RyaW5nKGVycm9yKSxcbiAgICAgIH0pO1xuICAgICAgdGhyb3cgZXJyb3I7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFVwZGF0ZSB1c2VyIGluZm9ybWF0aW9uXG4gICAqL1xuICBhc3luYyB1cGRhdGVVc2VyKFxuICAgIHVzZXJJZDogbnVtYmVyLFxuICAgIHVwZGF0ZURhdGE6IFBhcnRpYWw8e1xuICAgICAgZW1haWw6IHN0cmluZztcbiAgICAgIGZpcnN0TmFtZTogc3RyaW5nO1xuICAgICAgbGFzdE5hbWU6IHN0cmluZztcbiAgICAgIGlzQWN0aXZlOiBib29sZWFuO1xuICAgICAgb3JnYW5pemF0aW9uSWQ6IG51bWJlcjtcbiAgICB9PlxuICApIHtcbiAgICB0cnkge1xuICAgICAgY29uc3QgdXNlciA9IGF3YWl0IHRoaXMucHJpc21hLnVzZXIudXBkYXRlKHtcbiAgICAgICAgd2hlcmU6IHsgaWQ6IHVzZXJJZCB9LFxuICAgICAgICBkYXRhOiB1cGRhdGVEYXRhLFxuICAgICAgICBpbmNsdWRlOiB7XG4gICAgICAgICAgb3JnYW5pemF0aW9uOiB0cnVlLFxuICAgICAgICAgIHRoZXJhcGlzdFByb2ZpbGU6IHRydWUsXG4gICAgICAgICAgY2xpZW50UHJvZmlsZTogdHJ1ZSxcbiAgICAgICAgfSxcbiAgICAgIH0pO1xuXG4gICAgICBsb2dnZXIuaW5mbygnVXNlciB1cGRhdGVkIHZpYSBQcmlzbWEnLCB7XG4gICAgICAgIHVzZXJJZDogU3RyaW5nKHVzZXJJZCksXG4gICAgICAgIGZpZWxkc1VwZGF0ZWQ6IE9iamVjdC5rZXlzKHVwZGF0ZURhdGEpLFxuICAgICAgfSk7XG5cbiAgICAgIHJldHVybiB1c2VyO1xuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBsb2dnZXIuZXJyb3IoJ0Vycm9yIHVwZGF0aW5nIHVzZXInLCB7XG4gICAgICAgIHVzZXJJZDogU3RyaW5nKHVzZXJJZCksXG4gICAgICAgIGVycm9yOiBlcnJvciBpbnN0YW5jZW9mIEVycm9yID8gZXJyb3IubWVzc2FnZSA6IFN0cmluZyhlcnJvciksXG4gICAgICB9KTtcbiAgICAgIHRocm93IGVycm9yO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBEZWxldGUgdXNlclxuICAgKi9cbiAgYXN5bmMgZGVsZXRlVXNlcih1c2VySWQ6IG51bWJlcikge1xuICAgIHRyeSB7XG4gICAgICBjb25zdCB1c2VyID0gYXdhaXQgdGhpcy5wcmlzbWEudXNlci5kZWxldGUoe1xuICAgICAgICB3aGVyZTogeyBpZDogdXNlcklkIH0sXG4gICAgICB9KTtcblxuICAgICAgbG9nZ2VyLmluZm8oJ1VzZXIgZGVsZXRlZCB2aWEgUHJpc21hJywge1xuICAgICAgICB1c2VySWQ6IFN0cmluZyh1c2VySWQpLFxuICAgICAgfSk7XG5cbiAgICAgIHJldHVybiB1c2VyO1xuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBsb2dnZXIuZXJyb3IoJ0Vycm9yIGRlbGV0aW5nIHVzZXInLCB7XG4gICAgICAgIHVzZXJJZDogU3RyaW5nKHVzZXJJZCksXG4gICAgICAgIGVycm9yOiBlcnJvciBpbnN0YW5jZW9mIEVycm9yID8gZXJyb3IubWVzc2FnZSA6IFN0cmluZyhlcnJvciksXG4gICAgICB9KTtcbiAgICAgIHRocm93IGVycm9yO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGUgdGhlcmFwaXN0IHByb2ZpbGUgZm9yIGEgdXNlclxuICAgKi9cbiAgYXN5bmMgY3JlYXRlVGhlcmFwaXN0UHJvZmlsZShcbiAgICB1c2VySWQ6IG51bWJlcixcbiAgICBwcm9maWxlRGF0YToge1xuICAgICAgbGljZW5zZU51bWJlcj86IHN0cmluZztcbiAgICAgIGxpY2Vuc2VTdGF0ZT86IHN0cmluZztcbiAgICAgIGNsaW5pY2FsU3BlY2lhbHRpZXM/OiBzdHJpbmdbXTtcbiAgICAgIHRoZXJhcGV1dGljTW9kYWxpdGllcz86IHN0cmluZ1tdO1xuICAgICAgbGFuZ3VhZ2VzU3Bva2VuPzogc3RyaW5nW107XG4gICAgICBzZXNzaW9uTGVuZ3Roc09mZmVyZWQ/OiBudW1iZXJbXTtcbiAgICAgIGFjY2VwdGVkSW5zdXJhbmNlcz86IHN0cmluZ1tdO1xuICAgICAgYmlvPzogc3RyaW5nO1xuICAgICAgcHJvZmlsZVBob3RvPzogc3RyaW5nO1xuICAgICAgeWVhcnNPZkV4cGVyaWVuY2U/OiBudW1iZXI7XG4gICAgICBhY2NlcHRpbmdOZXdDbGllbnRzPzogYm9vbGVhbjtcbiAgICAgIHRpbWV6b25lPzogc3RyaW5nO1xuICAgIH1cbiAgKSB7XG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IHByb2ZpbGUgPSBhd2FpdCB0aGlzLnByaXNtYS50aGVyYXBpc3RQcm9maWxlLmNyZWF0ZSh7XG4gICAgICAgIGRhdGE6IHtcbiAgICAgICAgICB1c2VySWQsXG4gICAgICAgICAgbGljZW5zZU51bWJlcjogcHJvZmlsZURhdGEubGljZW5zZU51bWJlcixcbiAgICAgICAgICBsaWNlbnNlU3RhdGU6IHByb2ZpbGVEYXRhLmxpY2Vuc2VTdGF0ZSxcbiAgICAgICAgICBjbGluaWNhbFNwZWNpYWx0aWVzOiBwcm9maWxlRGF0YS5jbGluaWNhbFNwZWNpYWx0aWVzIHx8IFtdLFxuICAgICAgICAgIHRoZXJhcGV1dGljTW9kYWxpdGllczogcHJvZmlsZURhdGEudGhlcmFwZXV0aWNNb2RhbGl0aWVzIHx8IFtdLFxuICAgICAgICAgIGxhbmd1YWdlc1Nwb2tlbjogcHJvZmlsZURhdGEubGFuZ3VhZ2VzU3Bva2VuIHx8IFtdLFxuICAgICAgICAgIHNlc3Npb25MZW5ndGhzT2ZmZXJlZDogcHJvZmlsZURhdGEuc2Vzc2lvbkxlbmd0aHNPZmZlcmVkIHx8IFtdLFxuICAgICAgICAgIGFjY2VwdGVkSW5zdXJhbmNlczogcHJvZmlsZURhdGEuYWNjZXB0ZWRJbnN1cmFuY2VzIHx8IFtdLFxuICAgICAgICAgIGJpbzogcHJvZmlsZURhdGEuYmlvLFxuICAgICAgICAgIHllYXJzT2ZFeHBlcmllbmNlOiBwcm9maWxlRGF0YS55ZWFyc09mRXhwZXJpZW5jZSxcbiAgICAgICAgICBhY2NlcHRpbmdOZXdDbGllbnRzOiBwcm9maWxlRGF0YS5hY2NlcHRpbmdOZXdDbGllbnRzICE9PSBmYWxzZSxcbiAgICAgICAgICB0aW1lem9uZTogcHJvZmlsZURhdGEudGltZXpvbmUgfHwgJ1VUQycsXG4gICAgICAgIH0sXG4gICAgICAgIGluY2x1ZGU6IHtcbiAgICAgICAgICB1c2VyOiB0cnVlLFxuICAgICAgICB9LFxuICAgICAgfSk7XG5cbiAgICAgIC8vIFVwZGF0ZSB1c2VyIHdpdGggcHJvZmlsZVBob3RvIGlmIHByb3ZpZGVkXG4gICAgICBpZiAocHJvZmlsZURhdGEucHJvZmlsZVBob3RvKSB7XG4gICAgICAgIGF3YWl0IHRoaXMucHJpc21hLnVzZXIudXBkYXRlKHtcbiAgICAgICAgICB3aGVyZTogeyBpZDogdXNlcklkIH0sXG4gICAgICAgICAgZGF0YTogeyBwcm9maWxlUGhvdG86IHByb2ZpbGVEYXRhLnByb2ZpbGVQaG90byB9LFxuICAgICAgICB9KTtcbiAgICAgIH1cblxuICAgICAgbG9nZ2VyLmluZm8oJ1RoZXJhcGlzdCBwcm9maWxlIGNyZWF0ZWQnLCB7XG4gICAgICAgIHVzZXJJZDogU3RyaW5nKHVzZXJJZCksXG4gICAgICAgIHByb2ZpbGVJZDogU3RyaW5nKHVzZXJJZCksXG4gICAgICB9KTtcblxuICAgICAgcmV0dXJuIHByb2ZpbGU7XG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIGxvZ2dlci5lcnJvcignRXJyb3IgY3JlYXRpbmcgdGhlcmFwaXN0IHByb2ZpbGUnLCB7XG4gICAgICAgIHVzZXJJZDogU3RyaW5nKHVzZXJJZCksXG4gICAgICAgIGVycm9yOiBlcnJvciBpbnN0YW5jZW9mIEVycm9yID8gZXJyb3IubWVzc2FnZSA6IFN0cmluZyhlcnJvciksXG4gICAgICB9KTtcbiAgICAgIHRocm93IGVycm9yO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBVcGRhdGUgdGhlcmFwaXN0IHByb2ZpbGVcbiAgICovXG4gIGFzeW5jIHVwZGF0ZVRoZXJhcGlzdFByb2ZpbGUoXG4gICAgdXNlcklkOiBudW1iZXIsXG4gICAgcHJvZmlsZURhdGE6IFBhcnRpYWw8e1xuICAgICAgbGljZW5zZU51bWJlcjogc3RyaW5nO1xuICAgICAgbGljZW5zZVN0YXRlOiBzdHJpbmc7XG4gICAgICBjbGluaWNhbFNwZWNpYWx0aWVzOiBzdHJpbmdbXTtcbiAgICAgIHRoZXJhcGV1dGljTW9kYWxpdGllczogc3RyaW5nW107XG4gICAgICBsYW5ndWFnZXNTcG9rZW46IHN0cmluZ1tdO1xuICAgICAgc2Vzc2lvbkxlbmd0aHNPZmZlcmVkOiBudW1iZXJbXTtcbiAgICAgIGFjY2VwdGVkSW5zdXJhbmNlczogc3RyaW5nW107XG4gICAgICBiaW86IHN0cmluZztcbiAgICAgIHByb2ZpbGVQaG90bzogc3RyaW5nO1xuICAgICAgeWVhcnNPZkV4cGVyaWVuY2U6IG51bWJlcjtcbiAgICAgIGFjY2VwdGluZ05ld0NsaWVudHM6IGJvb2xlYW47XG4gICAgICB0aW1lem9uZTogc3RyaW5nO1xuICAgIH0+XG4gICkge1xuICAgIHRyeSB7XG4gICAgICAvLyBFeHRyYWN0IHByb2ZpbGVQaG90byBmcm9tIHByb2ZpbGVEYXRhIGlmIHByZXNlbnRcbiAgICAgIGNvbnN0IHsgcHJvZmlsZVBob3RvLCAuLi50aGVyYXBpc3RQcm9maWxlRGF0YSB9ID0gcHJvZmlsZURhdGE7XG5cbiAgICAgIGNvbnN0IHByb2ZpbGUgPSBhd2FpdCB0aGlzLnByaXNtYS50aGVyYXBpc3RQcm9maWxlLnVwZGF0ZSh7XG4gICAgICAgIHdoZXJlOiB7IHVzZXJJZCB9LFxuICAgICAgICBkYXRhOiB0aGVyYXBpc3RQcm9maWxlRGF0YSxcbiAgICAgICAgaW5jbHVkZToge1xuICAgICAgICAgIHVzZXI6IHRydWUsXG4gICAgICAgIH0sXG4gICAgICB9KTtcblxuICAgICAgLy8gVXBkYXRlIHVzZXIgd2l0aCBwcm9maWxlUGhvdG8gaWYgcHJvdmlkZWRcbiAgICAgIGlmIChwcm9maWxlUGhvdG8pIHtcbiAgICAgICAgYXdhaXQgdGhpcy5wcmlzbWEudXNlci51cGRhdGUoe1xuICAgICAgICAgIHdoZXJlOiB7IGlkOiB1c2VySWQgfSxcbiAgICAgICAgICBkYXRhOiB7IHByb2ZpbGVQaG90byB9LFxuICAgICAgICB9KTtcbiAgICAgIH1cblxuICAgICAgbG9nZ2VyLmluZm8oJ1RoZXJhcGlzdCBwcm9maWxlIHVwZGF0ZWQnLCB7XG4gICAgICAgIHVzZXJJZDogU3RyaW5nKHVzZXJJZCksXG4gICAgICAgIGZpZWxkc1VwZGF0ZWQ6IE9iamVjdC5rZXlzKHByb2ZpbGVEYXRhKSxcbiAgICAgIH0pO1xuXG4gICAgICByZXR1cm4gcHJvZmlsZTtcbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgbG9nZ2VyLmVycm9yKCdFcnJvciB1cGRhdGluZyB0aGVyYXBpc3QgcHJvZmlsZScsIHtcbiAgICAgICAgdXNlcklkOiBTdHJpbmcodXNlcklkKSxcbiAgICAgICAgZXJyb3I6IGVycm9yIGluc3RhbmNlb2YgRXJyb3IgPyBlcnJvci5tZXNzYWdlIDogU3RyaW5nKGVycm9yKSxcbiAgICAgIH0pO1xuICAgICAgdGhyb3cgZXJyb3I7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEdldCB0aGVyYXBpc3QgcHJvZmlsZVxuICAgKi9cbiAgYXN5bmMgZ2V0VGhlcmFwaXN0UHJvZmlsZSh1c2VySWQ6IG51bWJlcikge1xuICAgIHRyeSB7XG4gICAgICBjb25zdCBwcm9maWxlID0gYXdhaXQgdGhpcy5wcmlzbWEudGhlcmFwaXN0UHJvZmlsZS5maW5kVW5pcXVlKHtcbiAgICAgICAgd2hlcmU6IHsgdXNlcklkIH0sXG4gICAgICAgIGluY2x1ZGU6IHtcbiAgICAgICAgICB1c2VyOiB0cnVlLFxuICAgICAgICAgIGNsaWVudFByb2ZpbGVzOiB0cnVlLFxuICAgICAgICB9LFxuICAgICAgfSk7XG5cbiAgICAgIHJldHVybiBwcm9maWxlO1xuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBsb2dnZXIuZXJyb3IoJ0Vycm9yIGdldHRpbmcgdGhlcmFwaXN0IHByb2ZpbGUnLCB7XG4gICAgICAgIHVzZXJJZDogU3RyaW5nKHVzZXJJZCksXG4gICAgICAgIGVycm9yOiBlcnJvciBpbnN0YW5jZW9mIEVycm9yID8gZXJyb3IubWVzc2FnZSA6IFN0cmluZyhlcnJvciksXG4gICAgICB9KTtcbiAgICAgIHRocm93IGVycm9yO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGUgY2xpZW50IHByb2ZpbGUgZm9yIGEgdXNlclxuICAgKi9cbiAgYXN5bmMgY3JlYXRlQ2xpZW50UHJvZmlsZShcbiAgICB1c2VySWQ6IG51bWJlcixcbiAgICBwcm9maWxlRGF0YToge1xuICAgICAgYXNzaWduZWRUaGVyYXBpc3RJZD86IG51bWJlcjtcbiAgICAgIG1lZGljYWxIaXN0b3J5PzogUmVjb3JkPHN0cmluZywgYW55PjtcbiAgICAgIHRyZWF0bWVudFBsYW4/OiBSZWNvcmQ8c3RyaW5nLCBhbnk+O1xuICAgICAgc2FmZXR5Umlza0xldmVsPzogc3RyaW5nO1xuICAgICAgc2FmZXR5Umlza0Fzc2Vzc21lbnQ/OiBSZWNvcmQ8c3RyaW5nLCBhbnk+O1xuICAgICAgZW1lcmdlbmN5Q29udGFjdD86IFJlY29yZDxzdHJpbmcsIGFueT47XG4gICAgICBpbnN1cmFuY2VQcm92aWRlcj86IHN0cmluZztcbiAgICAgIGluc3VyYW5jZVBvbGljeU51bWJlcj86IHN0cmluZztcbiAgICAgIGluc3VyYW5jZUdyb3VwTnVtYmVyPzogc3RyaW5nO1xuICAgICAgcHJlZmVycmVkU2Vzc2lvbkxlbmd0aD86IG51bWJlcjtcbiAgICAgIHByZWZlcnJlZFRoZXJhcHlUeXBlPzogc3RyaW5nO1xuICAgIH1cbiAgKSB7XG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IHByb2ZpbGUgPSBhd2FpdCB0aGlzLnByaXNtYS5jbGllbnRQcm9maWxlLmNyZWF0ZSh7XG4gICAgICAgIGRhdGE6IHtcbiAgICAgICAgICB1c2VySWQsXG4gICAgICAgICAgYXNzaWduZWRUaGVyYXBpc3RJZDogcHJvZmlsZURhdGEuYXNzaWduZWRUaGVyYXBpc3RJZCxcbiAgICAgICAgICBtZWRpY2FsSGlzdG9yeTogcHJvZmlsZURhdGEubWVkaWNhbEhpc3RvcnksXG4gICAgICAgICAgdHJlYXRtZW50UGxhbjogcHJvZmlsZURhdGEudHJlYXRtZW50UGxhbixcbiAgICAgICAgICBzYWZldHlSaXNrTGV2ZWw6IHByb2ZpbGVEYXRhLnNhZmV0eVJpc2tMZXZlbCxcbiAgICAgICAgICBzYWZldHlSaXNrQXNzZXNzbWVudDogcHJvZmlsZURhdGEuc2FmZXR5Umlza0Fzc2Vzc21lbnQsXG4gICAgICAgICAgZW1lcmdlbmN5Q29udGFjdDogcHJvZmlsZURhdGEuZW1lcmdlbmN5Q29udGFjdCxcbiAgICAgICAgICBpbnN1cmFuY2VQcm92aWRlcjogcHJvZmlsZURhdGEuaW5zdXJhbmNlUHJvdmlkZXIsXG4gICAgICAgICAgaW5zdXJhbmNlUG9saWN5TnVtYmVyOiBwcm9maWxlRGF0YS5pbnN1cmFuY2VQb2xpY3lOdW1iZXIsXG4gICAgICAgICAgaW5zdXJhbmNlR3JvdXBOdW1iZXI6IHByb2ZpbGVEYXRhLmluc3VyYW5jZUdyb3VwTnVtYmVyLFxuICAgICAgICAgIHByZWZlcnJlZFNlc3Npb25MZW5ndGg6IHByb2ZpbGVEYXRhLnByZWZlcnJlZFNlc3Npb25MZW5ndGgsXG4gICAgICAgICAgcHJlZmVycmVkVGhlcmFweVR5cGU6IHByb2ZpbGVEYXRhLnByZWZlcnJlZFRoZXJhcHlUeXBlLFxuICAgICAgICB9LFxuICAgICAgICBpbmNsdWRlOiB7XG4gICAgICAgICAgdXNlcjogdHJ1ZSxcbiAgICAgICAgICBhc3NpZ25lZFRoZXJhcGlzdDogdHJ1ZSxcbiAgICAgICAgfSxcbiAgICAgIH0pO1xuXG4gICAgICBsb2dnZXIuaW5mbygnQ2xpZW50IHByb2ZpbGUgY3JlYXRlZCcsIHtcbiAgICAgICAgdXNlcklkOiBTdHJpbmcodXNlcklkKSxcbiAgICAgICAgcHJvZmlsZUlkOiBTdHJpbmcodXNlcklkKSxcbiAgICAgIH0pO1xuXG4gICAgICByZXR1cm4gcHJvZmlsZTtcbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgbG9nZ2VyLmVycm9yKCdFcnJvciBjcmVhdGluZyBjbGllbnQgcHJvZmlsZScsIHtcbiAgICAgICAgdXNlcklkOiBTdHJpbmcodXNlcklkKSxcbiAgICAgICAgZXJyb3I6IGVycm9yIGluc3RhbmNlb2YgRXJyb3IgPyBlcnJvci5tZXNzYWdlIDogU3RyaW5nKGVycm9yKSxcbiAgICAgIH0pO1xuICAgICAgdGhyb3cgZXJyb3I7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFVwZGF0ZSBjbGllbnQgcHJvZmlsZVxuICAgKi9cbiAgYXN5bmMgdXBkYXRlQ2xpZW50UHJvZmlsZShcbiAgICB1c2VySWQ6IG51bWJlcixcbiAgICBwcm9maWxlRGF0YTogUGFydGlhbDx7XG4gICAgICBhc3NpZ25lZFRoZXJhcGlzdElkOiBudW1iZXI7XG4gICAgICBtZWRpY2FsSGlzdG9yeTogUmVjb3JkPHN0cmluZywgYW55PjtcbiAgICAgIHRyZWF0bWVudFBsYW46IFJlY29yZDxzdHJpbmcsIGFueT47XG4gICAgICBzYWZldHlSaXNrTGV2ZWw6IHN0cmluZztcbiAgICAgIHNhZmV0eVJpc2tBc3Nlc3NtZW50OiBSZWNvcmQ8c3RyaW5nLCBhbnk+O1xuICAgICAgZW1lcmdlbmN5Q29udGFjdDogUmVjb3JkPHN0cmluZywgYW55PjtcbiAgICAgIGluc3VyYW5jZVByb3ZpZGVyOiBzdHJpbmc7XG4gICAgICBpbnN1cmFuY2VQb2xpY3lOdW1iZXI6IHN0cmluZztcbiAgICAgIGluc3VyYW5jZUdyb3VwTnVtYmVyOiBzdHJpbmc7XG4gICAgICBwcmVmZXJyZWRTZXNzaW9uTGVuZ3RoOiBudW1iZXI7XG4gICAgICBwcmVmZXJyZWRUaGVyYXB5VHlwZTogc3RyaW5nO1xuICAgIH0+XG4gICkge1xuICAgIHRyeSB7XG4gICAgICBjb25zdCBwcm9maWxlID0gYXdhaXQgdGhpcy5wcmlzbWEuY2xpZW50UHJvZmlsZS51cGRhdGUoe1xuICAgICAgICB3aGVyZTogeyB1c2VySWQgfSxcbiAgICAgICAgZGF0YTogcHJvZmlsZURhdGEsXG4gICAgICAgIGluY2x1ZGU6IHtcbiAgICAgICAgICB1c2VyOiB0cnVlLFxuICAgICAgICAgIGFzc2lnbmVkVGhlcmFwaXN0OiB0cnVlLFxuICAgICAgICB9LFxuICAgICAgfSk7XG5cbiAgICAgIGxvZ2dlci5pbmZvKCdDbGllbnQgcHJvZmlsZSB1cGRhdGVkJywge1xuICAgICAgICB1c2VySWQ6IFN0cmluZyh1c2VySWQpLFxuICAgICAgICBmaWVsZHNVcGRhdGVkOiBPYmplY3Qua2V5cyhwcm9maWxlRGF0YSksXG4gICAgICB9KTtcblxuICAgICAgcmV0dXJuIHByb2ZpbGU7XG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIGxvZ2dlci5lcnJvcignRXJyb3IgdXBkYXRpbmcgY2xpZW50IHByb2ZpbGUnLCB7XG4gICAgICAgIHVzZXJJZDogU3RyaW5nKHVzZXJJZCksXG4gICAgICAgIGVycm9yOiBlcnJvciBpbnN0YW5jZW9mIEVycm9yID8gZXJyb3IubWVzc2FnZSA6IFN0cmluZyhlcnJvciksXG4gICAgICB9KTtcbiAgICAgIHRocm93IGVycm9yO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBHZXQgY2xpZW50IHByb2ZpbGVcbiAgICovXG4gIGFzeW5jIGdldENsaWVudFByb2ZpbGUodXNlcklkOiBudW1iZXIpIHtcbiAgICB0cnkge1xuICAgICAgY29uc3QgcHJvZmlsZSA9IGF3YWl0IHRoaXMucHJpc21hLmNsaWVudFByb2ZpbGUuZmluZFVuaXF1ZSh7XG4gICAgICAgIHdoZXJlOiB7IHVzZXJJZCB9LFxuICAgICAgICBpbmNsdWRlOiB7XG4gICAgICAgICAgdXNlcjogdHJ1ZSxcbiAgICAgICAgICBhc3NpZ25lZFRoZXJhcGlzdDogdHJ1ZSxcbiAgICAgICAgfSxcbiAgICAgIH0pO1xuXG4gICAgICByZXR1cm4gcHJvZmlsZTtcbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgbG9nZ2VyLmVycm9yKCdFcnJvciBnZXR0aW5nIGNsaWVudCBwcm9maWxlJywge1xuICAgICAgICB1c2VySWQ6IFN0cmluZyh1c2VySWQpLFxuICAgICAgICBlcnJvcjogZXJyb3IgaW5zdGFuY2VvZiBFcnJvciA/IGVycm9yLm1lc3NhZ2UgOiBTdHJpbmcoZXJyb3IpLFxuICAgICAgfSk7XG4gICAgICB0aHJvdyBlcnJvcjtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlIHVzZXIgYW5kIHRoZXJhcGlzdCBwcm9maWxlIGZyb20gZG9jdG9yIGRhdGFcbiAgICovXG4gIGFzeW5jIGNyZWF0ZVRoZXJhcGlzdEZyb21Eb2N0b3IoZG9jdG9yRGF0YTogUmVjb3JkPHN0cmluZywgYW55Pikge1xuICAgIHRyeSB7XG4gICAgICBjb25zdCB0cmFuc2Zvcm1lZCA9IERvY3RvclRvVGhlcmFwaXN0VHJhbnNmb3JtZXIudHJhbnNmb3JtRG9jdG9yVG9UaGVyYXBpc3QoXG4gICAgICAgIGRvY3RvckRhdGFcbiAgICAgICk7XG5cbiAgICAgIC8vIENyZWF0ZSB1c2VyIGZpcnN0XG4gICAgICBjb25zdCB1c2VyID0gYXdhaXQgdGhpcy5jcmVhdGVVc2VyKHRyYW5zZm9ybWVkLnVzZXIpO1xuXG4gICAgICAvLyBDcmVhdGUgdGhlcmFwaXN0IHByb2ZpbGVcbiAgICAgIGNvbnN0IHByb2ZpbGUgPSBhd2FpdCB0aGlzLmNyZWF0ZVRoZXJhcGlzdFByb2ZpbGUodXNlci5pZCwgdHJhbnNmb3JtZWQudGhlcmFwaXN0UHJvZmlsZSk7XG5cbiAgICAgIGxvZ2dlci5pbmZvKCdUaGVyYXBpc3QgY3JlYXRlZCBmcm9tIGRvY3RvciBkYXRhJywge1xuICAgICAgICB1c2VySWQ6IFN0cmluZyh1c2VyLmlkKSxcbiAgICAgICAgZG9jdG9ySWQ6IGRvY3RvckRhdGEuZG9jdG9ySWQgfHwgZG9jdG9yRGF0YS5pZCxcbiAgICAgIH0pO1xuXG4gICAgICByZXR1cm4geyB1c2VyLCBwcm9maWxlIH07XG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIGxvZ2dlci5lcnJvcignRXJyb3IgY3JlYXRpbmcgdGhlcmFwaXN0IGZyb20gZG9jdG9yIGRhdGEnLCB7XG4gICAgICAgIGRvY3RvcklkOiBkb2N0b3JEYXRhLmRvY3RvcklkIHx8IGRvY3RvckRhdGEuaWQsXG4gICAgICAgIGVycm9yOiBlcnJvciBpbnN0YW5jZW9mIEVycm9yID8gZXJyb3IubWVzc2FnZSA6IFN0cmluZyhlcnJvciksXG4gICAgICB9KTtcbiAgICAgIHRocm93IGVycm9yO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGUgdXNlciBhbmQgY2xpZW50IHByb2ZpbGUgZnJvbSBwYXRpZW50IGRhdGFcbiAgICovXG4gIGFzeW5jIGNyZWF0ZUNsaWVudEZyb21QYXRpZW50KHBhdGllbnREYXRhOiBSZWNvcmQ8c3RyaW5nLCBhbnk+KSB7XG4gICAgdHJ5IHtcbiAgICAgIC8vIEV4dHJhY3QgdXNlciBpbmZvcm1hdGlvblxuICAgICAgY29uc3QgdXNlckRhdGEgPSB7XG4gICAgICAgIGVtYWlsOiBwYXRpZW50RGF0YS5lbWFpbCB8fCBgcGF0aWVudC0ke3BhdGllbnREYXRhLnBhdGllbnRJZCB8fCBwYXRpZW50RGF0YS5pZH1AZXhhbXBsZS5jb21gLFxuICAgICAgICBmaXJzdE5hbWU6IHBhdGllbnREYXRhLmZpcnN0TmFtZSB8fCAnJyxcbiAgICAgICAgbGFzdE5hbWU6IHBhdGllbnREYXRhLmxhc3ROYW1lIHx8ICcnLFxuICAgICAgICByb2xlOiAnY2xpZW50JyxcbiAgICAgICAgb3JnYW5pemF0aW9uSWQ6IHBhdGllbnREYXRhLm9yZ2FuaXphdGlvbklkLFxuICAgICAgICBpc0FjdGl2ZTogcGF0aWVudERhdGEuaXNBY3RpdmUgIT09IGZhbHNlLFxuICAgICAgfTtcblxuICAgICAgLy8gQ3JlYXRlIHVzZXIgZmlyc3RcbiAgICAgIGNvbnN0IHVzZXIgPSBhd2FpdCB0aGlzLmNyZWF0ZVVzZXIodXNlckRhdGEpO1xuXG4gICAgICAvLyBDcmVhdGUgY2xpZW50IHByb2ZpbGUgd2l0aCBtZWRpY2FsIGhpc3RvcnkgYW5kIHRyZWF0bWVudCBwbGFuXG4gICAgICBjb25zdCBwcm9maWxlRGF0YSA9IHtcbiAgICAgICAgbWVkaWNhbEhpc3Rvcnk6IHBhdGllbnREYXRhLm1lZGljYWxIaXN0b3J5LFxuICAgICAgICB0cmVhdG1lbnRQbGFuOiBwYXRpZW50RGF0YS50cmVhdG1lbnRQbGFuLFxuICAgICAgICBzYWZldHlSaXNrTGV2ZWw6IHBhdGllbnREYXRhLnNhZmV0eVJpc2tMZXZlbCxcbiAgICAgICAgc2FmZXR5Umlza0Fzc2Vzc21lbnQ6IHBhdGllbnREYXRhLnNhZmV0eVJpc2tBc3Nlc3NtZW50LFxuICAgICAgICBlbWVyZ2VuY3lDb250YWN0OiBwYXRpZW50RGF0YS5lbWVyZ2VuY3lDb250YWN0LFxuICAgICAgICBpbnN1cmFuY2VQcm92aWRlcjogcGF0aWVudERhdGEuaW5zdXJhbmNlUHJvdmlkZXIsXG4gICAgICAgIGluc3VyYW5jZVBvbGljeU51bWJlcjogcGF0aWVudERhdGEuaW5zdXJhbmNlUG9saWN5TnVtYmVyLFxuICAgICAgICBpbnN1cmFuY2VHcm91cE51bWJlcjogcGF0aWVudERhdGEuaW5zdXJhbmNlR3JvdXBOdW1iZXIsXG4gICAgICAgIHByZWZlcnJlZFNlc3Npb25MZW5ndGg6IHBhdGllbnREYXRhLnByZWZlcnJlZFNlc3Npb25MZW5ndGgsXG4gICAgICAgIHByZWZlcnJlZFRoZXJhcHlUeXBlOiBwYXRpZW50RGF0YS5wcmVmZXJyZWRUaGVyYXB5VHlwZSxcbiAgICAgIH07XG5cbiAgICAgIGNvbnN0IHByb2ZpbGUgPSBhd2FpdCB0aGlzLmNyZWF0ZUNsaWVudFByb2ZpbGUodXNlci5pZCwgcHJvZmlsZURhdGEpO1xuXG4gICAgICBsb2dnZXIuaW5mbygnQ2xpZW50IGNyZWF0ZWQgZnJvbSBwYXRpZW50IGRhdGEnLCB7XG4gICAgICAgIHVzZXJJZDogU3RyaW5nKHVzZXIuaWQpLFxuICAgICAgICBwYXRpZW50SWQ6IHBhdGllbnREYXRhLnBhdGllbnRJZCB8fCBwYXRpZW50RGF0YS5pZCxcbiAgICAgIH0pO1xuXG4gICAgICByZXR1cm4geyB1c2VyLCBwcm9maWxlIH07XG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIGxvZ2dlci5lcnJvcignRXJyb3IgY3JlYXRpbmcgY2xpZW50IGZyb20gcGF0aWVudCBkYXRhJywge1xuICAgICAgICBwYXRpZW50SWQ6IHBhdGllbnREYXRhLnBhdGllbnRJZCB8fCBwYXRpZW50RGF0YS5pZCxcbiAgICAgICAgZXJyb3I6IGVycm9yIGluc3RhbmNlb2YgRXJyb3IgPyBlcnJvci5tZXNzYWdlIDogU3RyaW5nKGVycm9yKSxcbiAgICAgIH0pO1xuICAgICAgdGhyb3cgZXJyb3I7XG4gICAgfVxuICB9XG59XG4iXX0=