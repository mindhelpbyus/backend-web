import { getPrisma } from './prisma-service';
import { Logger } from '../shared/logger';
import { DoctorToTherapistTransformer } from '../shared/therapist-transformer';

const logger = new Logger('PrismaUserDataService');

/**
 * Prisma-based user data service for handling user management operations
 * Provides abstraction layer for user CRUD operations using Prisma ORM
 */
export class PrismaUserDataService {
  private prisma = getPrisma();

  /**
   * Create a new user (therapist or client)
   */
  async createUser(userData: {
    email: string;
    firstName: string;
    lastName: string;
    role: string;
    organizationId?: number;
    isActive?: boolean;
  }) {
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
    } catch (error) {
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
  async getUserById(userId: number) {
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
    } catch (error) {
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
  async getUserByEmail(email: string) {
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
    } catch (error) {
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
  async getAllUsers(filters?: {
    role?: string;
    organizationId?: number;
    isActive?: boolean;
  }) {
    try {
      const whereConditions: any = {};

      if (filters?.role) {
        whereConditions.role = filters.role;
      }

      if (filters?.organizationId) {
        whereConditions.organizationId = filters.organizationId;
      }

      if (filters?.isActive !== undefined) {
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
    } catch (error) {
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
  async updateUser(
    userId: number,
    updateData: Partial<{
      email: string;
      firstName: string;
      lastName: string;
      isActive: boolean;
      organizationId: number;
    }>
  ) {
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
    } catch (error) {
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
  async deleteUser(userId: number) {
    try {
      const user = await this.prisma.user.delete({
        where: { id: userId },
      });

      logger.info('User deleted via Prisma', {
        userId: String(userId),
      });

      return user;
    } catch (error) {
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
  async createTherapistProfile(
    userId: number,
    profileData: {
      licenseNumber?: string;
      licenseState?: string;
      clinicalSpecialties?: string[];
      therapeuticModalities?: string[];
      languagesSpoken?: string[];
      sessionLengthsOffered?: number[];
      acceptedInsurances?: string[];
      bio?: string;
      profilePhoto?: string;
      yearsOfExperience?: number;
      acceptingNewClients?: boolean;
      timezone?: string;
    }
  ) {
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
    } catch (error) {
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
  async updateTherapistProfile(
    userId: number,
    profileData: Partial<{
      licenseNumber: string;
      licenseState: string;
      clinicalSpecialties: string[];
      therapeuticModalities: string[];
      languagesSpoken: string[];
      sessionLengthsOffered: number[];
      acceptedInsurances: string[];
      bio: string;
      profilePhoto: string;
      yearsOfExperience: number;
      acceptingNewClients: boolean;
      timezone: string;
    }>
  ) {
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
    } catch (error) {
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
  async getTherapistProfile(userId: number) {
    try {
      const profile = await this.prisma.therapistProfile.findUnique({
        where: { userId },
        include: {
          user: true,
          clientProfiles: true,
        },
      });

      return profile;
    } catch (error) {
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
  async createClientProfile(
    userId: number,
    profileData: {
      assignedTherapistId?: number;
      medicalHistory?: Record<string, any>;
      treatmentPlan?: Record<string, any>;
      safetyRiskLevel?: string;
      safetyRiskAssessment?: Record<string, any>;
      emergencyContact?: Record<string, any>;
      insuranceProvider?: string;
      insurancePolicyNumber?: string;
      insuranceGroupNumber?: string;
      preferredSessionLength?: number;
      preferredTherapyType?: string;
    }
  ) {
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
    } catch (error) {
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
  async updateClientProfile(
    userId: number,
    profileData: Partial<{
      assignedTherapistId: number;
      medicalHistory: Record<string, any>;
      treatmentPlan: Record<string, any>;
      safetyRiskLevel: string;
      safetyRiskAssessment: Record<string, any>;
      emergencyContact: Record<string, any>;
      insuranceProvider: string;
      insurancePolicyNumber: string;
      insuranceGroupNumber: string;
      preferredSessionLength: number;
      preferredTherapyType: string;
    }>
  ) {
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
    } catch (error) {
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
  async getClientProfile(userId: number) {
    try {
      const profile = await this.prisma.clientProfile.findUnique({
        where: { userId },
        include: {
          user: true,
          assignedTherapist: true,
        },
      });

      return profile;
    } catch (error) {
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
  async createTherapistFromDoctor(doctorData: Record<string, any>) {
    try {
      const transformed = DoctorToTherapistTransformer.transformDoctorToTherapist(
        doctorData
      );

      // Create user first
      const user = await this.createUser(transformed.user);

      // Create therapist profile
      const profile = await this.createTherapistProfile(user.id, transformed.therapistProfile);

      logger.info('Therapist created from doctor data', {
        userId: String(user.id),
        doctorId: doctorData.doctorId || doctorData.id,
      });

      return { user, profile };
    } catch (error) {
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
  async createClientFromPatient(patientData: Record<string, any>) {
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
    } catch (error) {
      logger.error('Error creating client from patient data', {
        patientId: patientData.patientId || patientData.id,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }
}
