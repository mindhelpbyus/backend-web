/**
 * Therapist Service
 * Provides CRUD operations for Therapist entities using Prisma ORM
 * Handles User (role='therapist') and TherapistProfile records
 * 
 * Replaces DynamoDB doctor-basic-info operations with Prisma
 */

import { PrismaClient } from '@prisma/client';
import { PrismaClientKnownRequestError } from '@prisma/client/runtime/library';
import { createLogger } from '../shared/logger';

const logger = createLogger('TherapistService');

export interface CreateTherapistInput {
  email: string;
  firstName: string;
  lastName: string;
  phone?: string;
  title?: string;
  gender?: string;
  languagesSpoken?: string[];
  rating?: number;
  yearsOfExperience?: number;
  profilePhoto?: string;
  location?: string;
  licenseNumber?: string;
  licenseState?: string;
  npi?: string;
  clinicalSpecialties?: string[];
  therapeuticModalities?: string[];
  sessionLengthsOffered?: number[];
  acceptedInsurances?: string[];
  sessionFees?: number;
  introFee?: number;
  bio?: string;
  acceptingNewClients?: boolean;
  weeklySchedule?: Record<string, any>;
  timezone?: string;
  organizationId?: number;
}

export interface UpdateTherapistInput {
  firstName?: string;
  lastName?: string;
  title?: string;
  gender?: string;
  phone?: string;
  languagesSpoken?: string[];
  rating?: number;
  yearsOfExperience?: number;
  profilePhoto?: string;
  location?: string;
  licenseNumber?: string;
  licenseState?: string;
  npi?: string;
  clinicalSpecialties?: string[];
  therapeuticModalities?: string[];
  sessionLengthsOffered?: number[];
  acceptedInsurances?: string[];
  sessionFees?: number;
  introFee?: number;
  regularFee?: number;
  bio?: string;
  acceptingNewClients?: boolean;
  weeklySchedule?: Record<string, any>;
  timezone?: string;
  isActive?: boolean;
}

export class TherapistService {
  constructor(private prisma: PrismaClient) {}

  /**
   * Create a new therapist with profile
   * 
   * @param data - Therapist creation data
   * @returns Created therapist with profile
   */
  async createTherapist(data: CreateTherapistInput): Promise<any> {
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
          phone: data.phone,
          role: 'therapist',
          isActive: true,
          organizationId: data.organizationId,
          profilePhoto: data.profilePhoto,
          gender: data.gender,
          therapistProfile: {
            create: {
              title: data.title,
              location: data.location,
              licenseNumber: data.licenseNumber,
              licenseState: data.licenseState,
              npi: data.npi,
              clinicalSpecialties: data.clinicalSpecialties || [],
              therapeuticModalities: data.therapeuticModalities || [],
              languagesSpoken: data.languagesSpoken || [],
              sessionLengthsOffered: data.sessionLengthsOffered || [],
              acceptedInsurances: data.acceptedInsurances || [],
              bio: data.bio || data.title,
              sessionFees: data.sessionFees,
              introFee: data.introFee,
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
    } catch (error) {
      // P2002 = unique constraint violation — email already exists.
      // Return the existing record so the caller gets a valid therapist ID
      // instead of propagating a 500.
      if (
        error instanceof PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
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
  async getTherapist(therapistId: number): Promise<any> {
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
    } catch (error) {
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
  async getTherapistByEmail(email: string): Promise<any> {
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
    } catch (error) {
      logger.error('Error fetching therapist by email', {
        email,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /**
   * Get therapist by cognitoId
   * 
   * @param cognitoId - Therapist cognitoId
   * @returns Therapist with profile or null
   */
  async getTherapistByCognitoId(cognitoId: string): Promise<any> {
    try {
      logger.info('Fetching therapist by cognitoId', { cognitoId });

      const therapist = await this.prisma.user.findUnique({
        where: { cognitoId },
        include: { therapistProfile: true },
      });

      if (!therapist) {
        logger.warn('Therapist not found by cognitoId', { cognitoId });
        return null;
      }

      if (therapist.role !== 'therapist') {
        logger.warn('User is not a therapist', {
          cognitoId,
          role: therapist.role,
        });
        return null;
      }

      return therapist;
    } catch (error) {
      logger.error('Error fetching therapist by cognitoId', {
        cognitoId,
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
  async listTherapists(
    filters?: {
      isActive?: boolean;
      acceptingNewClients?: boolean;
      specialties?: string[];
      specialty?: string;
      languages?: string[];
      organizationId?: number;
      location?: string;
      minRating?: number;
      minPrice?: number;
      maxPrice?: number;
      minYearsExperience?: number;
      gender?: string;
      availableDays?: string[];
      sessionTypes?: string[];
    },
    skip: number = 0,
    take: number = 20
  ): Promise<any[]> {
    try {
      logger.info('Listing therapists', {
        skip,
        take,
        hasFilters: !!filters,
        filters
      });

      const where: any = {
        role: 'therapist',
      };

      if (filters?.isActive !== undefined) {
        where.isActive = filters.isActive;
      }

      if (filters?.organizationId !== undefined) {
        where.organizationId = filters.organizationId;
      }

      if (filters?.gender && filters.gender.trim() !== '') {
        where.gender = { equals: filters.gender, mode: 'insensitive' };
      }

      // Build therapistProfile filters
      const profileWhere: any = {};

      if (filters?.acceptingNewClients !== undefined) {
        profileWhere.acceptingNewClients = filters.acceptingNewClients;
      }

      if (filters?.specialties && filters.specialties.length > 0) {
        profileWhere.clinicalSpecialties = {
          hasSome: filters.specialties,
        };
      }

      if (filters?.specialty && filters.specialty.trim() !== '') {
        // Use array_contains for partial matching
        profileWhere.clinicalSpecialties = {
          has: filters.specialty,
        };
      }

      if (filters?.languages && filters.languages.length > 0) {
        profileWhere.languagesSpoken = {
          hasSome: filters.languages,
        };
      }

      if (filters?.location && filters.location.trim() !== '') {
        profileWhere.location = {
          contains: filters.location,
          mode: 'insensitive'
        };
      }

      if (filters?.minRating !== undefined) {
        profileWhere.rating = {
          gte: filters.minRating
        };
      }

      if (filters?.minPrice !== undefined || filters?.maxPrice !== undefined) {
        profileWhere.sessionFees = {};
        if (filters?.minPrice !== undefined) {
          profileWhere.sessionFees.gte = filters.minPrice;
        }
        if (filters?.maxPrice !== undefined) {
          profileWhere.sessionFees.lte = filters.maxPrice;
        }
      }

      if (filters?.minYearsExperience !== undefined) {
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
      if (filters?.availableDays && filters.availableDays.length > 0) {
        filteredTherapists = therapists.filter(therapist => {
          const schedule = therapist.therapistProfile?.weeklySchedule as any;
          if (!schedule) return false;
          
          return filters.availableDays!.some(day => {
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
    } catch (error) {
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
  async countTherapists(filters?: {
    isActive?: boolean;
    acceptingNewClients?: boolean;
    organizationId?: number;
    specialties?: string[];
    specialty?: string;
    languages?: string[];
    location?: string;
    minRating?: number;
    minPrice?: number;
    maxPrice?: number;
    minYearsExperience?: number;
    gender?: string;
  }): Promise<number> {
    try {
      const where: any = {
        role: 'therapist',
      };

      if (filters?.isActive !== undefined) {
        where.isActive = filters.isActive;
      }

      if (filters?.organizationId !== undefined) {
        where.organizationId = filters.organizationId;
      }

      if (filters?.gender && filters.gender.trim() !== '') {
        where.gender = { equals: filters.gender, mode: 'insensitive' };
      }

      // Build therapistProfile filters
      const profileWhere: any = {};

      if (filters?.acceptingNewClients !== undefined) {
        profileWhere.acceptingNewClients = filters.acceptingNewClients;
      }

      if (filters?.specialties && filters.specialties.length > 0) {
        profileWhere.clinicalSpecialties = {
          hasSome: filters.specialties,
        };
      }

      if (filters?.specialty && filters.specialty.trim() !== '') {
        profileWhere.clinicalSpecialties = {
          has: filters.specialty,
        };
      }

      if (filters?.languages && filters.languages.length > 0) {
        profileWhere.languagesSpoken = {
          hasSome: filters.languages,
        };
      }

      if (filters?.location && filters.location.trim() !== '') {
        profileWhere.location = {
          contains: filters.location,
          mode: 'insensitive'
        };
      }

      if (filters?.minRating !== undefined) {
        profileWhere.rating = {
          gte: filters.minRating
        };
      }

      if (filters?.minPrice !== undefined || filters?.maxPrice !== undefined) {
        profileWhere.sessionFees = {};
        if (filters?.minPrice !== undefined) {
          profileWhere.sessionFees.gte = filters.minPrice;
        }
        if (filters?.maxPrice !== undefined) {
          profileWhere.sessionFees.lte = filters.maxPrice;
        }
      }

      if (filters?.minYearsExperience !== undefined) {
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
    } catch (error) {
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
  async updateTherapist(
    therapistId: number,
    data: UpdateTherapistInput
  ): Promise<any> {
    try {
      logger.info('Updating therapist', {
        therapistId,
        fieldsToUpdate: Object.keys(data),
      });

      // Separate user and profile fields
      const userFields: any = {};
      const profileFields: any = {};

      if (data.firstName !== undefined) userFields.firstName = data.firstName;
      if (data.lastName !== undefined) userFields.lastName = data.lastName;
      if (data.isActive !== undefined) userFields.isActive = data.isActive;
      if (data.profilePhoto !== undefined) userFields.profilePhoto = data.profilePhoto;
      if (data.gender !== undefined) userFields.gender = data.gender;
      if (data.phone !== undefined) userFields.phone = data.phone;

      if (data.title !== undefined) profileFields.title = data.title;
      if (data.licenseNumber !== undefined)
        profileFields.licenseNumber = data.licenseNumber;
      if (data.licenseState !== undefined)
        profileFields.licenseState = data.licenseState;
      if (data.npi !== undefined) profileFields.npi = data.npi;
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
      if (data.sessionFees !== undefined) profileFields.sessionFees = data.sessionFees;
      if (data.introFee !== undefined) profileFields.introFee = data.introFee;
      if (data.regularFee !== undefined) profileFields.regularFee = data.regularFee;
      if (data.bio !== undefined) profileFields.bio = data.bio;
      if (data.location !== undefined) profileFields.location = data.location;
      if (data.yearsOfExperience !== undefined)
        profileFields.yearsOfExperience = data.yearsOfExperience;
      if (data.acceptingNewClients !== undefined)
        profileFields.acceptingNewClients = data.acceptingNewClients;
      if (data.weeklySchedule !== undefined)
        profileFields.weeklySchedule = data.weeklySchedule;
      if (data.timezone !== undefined) profileFields.timezone = data.timezone;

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
    } catch (error) {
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
  async deleteTherapist(therapistId: number): Promise<void> {
    try {
      logger.info('Deleting therapist', { therapistId });

      // Cascade delete will handle TherapistProfile due to onDelete: Cascade
      await this.prisma.user.delete({
        where: { id: therapistId },
      });

      logger.info('Therapist deleted successfully', { therapistId });
    } catch (error) {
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
  async therapistExists(therapistId: number): Promise<boolean> {
    try {
      const therapist = await this.prisma.user.findUnique({
        where: { id: therapistId },
      });

      return therapist?.role === 'therapist';
    } catch (error) {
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
  async checkDuplicateTherapist(
    firstName: string,
    lastName: string,
    location: string,
    excludeId?: number
  ): Promise<boolean> {
    try {
      const where: any = {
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
    } catch (error) {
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
