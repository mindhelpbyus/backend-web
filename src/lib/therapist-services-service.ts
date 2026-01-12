/**
 * Therapist Services Service
 * Provides CRUD operations for therapist consultation services using Prisma ORM
 * Maps consultation services to TherapistProfile fields (sessionLengthsOffered, acceptedInsurances, etc.)
 * 
 * Replaces DynamoDB consultation-services operations with Prisma
 */

import { PrismaClient } from '@prisma/client';
import { Logger } from '@/shared/logger';

const logger = new Logger('TherapistServicesService');

export interface CreateTherapistServiceInput {
  therapistId: number;
  sessionLengthsOffered?: number[];
  acceptedInsurances?: string[];
  pricePerHour?: number;
  displayName?: string;
  description?: string;
  iconPath?: string;
  isEnabled?: boolean;
}

export interface UpdateTherapistServiceInput {
  sessionLengthsOffered?: number[];
  acceptedInsurances?: string[];
  pricePerHour?: number;
  displayName?: string;
  description?: string;
  iconPath?: string;
  isEnabled?: boolean;
}

export interface TherapistServiceResponse {
  therapistId: string;
  sessionLengthsOffered: number[];
  acceptedInsurances: string[];
  pricePerHour?: number;
  displayName?: string;
  description?: string;
  iconPath?: string;
  isEnabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export class TherapistServicesService {
  constructor(private prisma: PrismaClient) {}

  /**
   * Create or update therapist services
   * Maps to TherapistProfile fields for session lengths and accepted insurances
   * 
   * @param data - Service creation data
   * @returns Updated therapist profile with service information
   */
  async createOrUpdateTherapistService(
    data: CreateTherapistServiceInput
  ): Promise<TherapistServiceResponse> {
    try {
      logger.info('Creating/updating therapist service', {
        therapistId: data.therapistId,
        sessionLengths: data.sessionLengthsOffered?.length,
        insurances: data.acceptedInsurances?.length,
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
    } catch (error) {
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
  async getTherapistService(therapistId: number): Promise<TherapistServiceResponse> {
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
    } catch (error) {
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
  async updateTherapistService(
    therapistId: number,
    data: UpdateTherapistServiceInput
  ): Promise<TherapistServiceResponse> {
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
      const updateData: any = {};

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
    } catch (error) {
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
  async deleteTherapistService(therapistId: number): Promise<void> {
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
    } catch (error) {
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
  async listTherapistsByInsurance(
    insurance: string,
    skip: number = 0,
    take: number = 20
  ): Promise<any[]> {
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
    } catch (error) {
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
  async listTherapistsBySessionLength(
    sessionLength: number,
    skip: number = 0,
    take: number = 20
  ): Promise<any[]> {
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
    } catch (error) {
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
  async acceptsInsurance(therapistId: number, insurance: string): Promise<boolean> {
    try {
      const therapist = await this.prisma.user.findUnique({
        where: { id: therapistId },
        include: { therapistProfile: true },
      });

      if (!therapist?.therapistProfile) {
        return false;
      }

      return (therapist.therapistProfile.acceptedInsurances || []).includes(insurance);
    } catch (error) {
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
  async offersSessionLength(therapistId: number, sessionLength: number): Promise<boolean> {
    try {
      const therapist = await this.prisma.user.findUnique({
        where: { id: therapistId },
        include: { therapistProfile: true },
      });

      if (!therapist?.therapistProfile) {
        return false;
      }

      return (therapist.therapistProfile.sessionLengthsOffered || []).includes(sessionLength);
    } catch (error) {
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
  private transformToServiceResponse(
    therapistId: number,
    profile: any,
    additionalData?: any
  ): TherapistServiceResponse {
    return {
      therapistId: therapistId.toString(),
      sessionLengthsOffered: Array.isArray(profile.sessionLengthsOffered)
        ? profile.sessionLengthsOffered
        : [],
      acceptedInsurances: Array.isArray(profile.acceptedInsurances)
        ? profile.acceptedInsurances
        : [],
      pricePerHour: additionalData?.pricePerHour,
      displayName: additionalData?.displayName,
      description: additionalData?.description,
      iconPath: additionalData?.iconPath,
      isEnabled: additionalData?.isEnabled !== false,
      createdAt: profile.createdAt?.toISOString() || new Date().toISOString(),
      updatedAt: profile.updatedAt?.toISOString() || new Date().toISOString(),
    };
  }
}
