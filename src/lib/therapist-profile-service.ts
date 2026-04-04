/**
 * Therapist Profile Service Layer
 * Handles all database operations for therapist profiles
 */

import { PrismaClient, TherapistProfile } from '@prisma/client';

export interface CreateTherapistProfileInput {
  userId: number;
  licenseNumber?: string;
  licenseState?: string;
  licenseExpiration?: Date;
  npi?: string;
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

export interface UpdateTherapistProfileInput {
  title?: string;
  licenseNumber?: string;
  licenseState?: string;
  licenseExpiration?: Date;
  npi?: string;
  clinicalSpecialties?: string[];
  therapeuticModalities?: string[];
  languagesSpoken?: string[];
  sessionLengthsOffered?: number[];
  acceptedInsurances?: string[];
  sessionFees?: number;
  introFee?: number;
  regularFee?: number;
  bio?: string;
  profilePhoto?: string;
  yearsOfExperience?: number;
  location?: string;
  acceptingNewClients?: boolean;
  timezone?: string;
  weeklySchedule?: any;
  razorpayContactId?: string;
  razorpayFundAccountId?: string | null;  // null = cleared on delete
}

export class TherapistProfileService {
  constructor(private prisma: PrismaClient) {}

  /**
   * Create a new therapist profile
   */
  async createProfile(
    data: CreateTherapistProfileInput
  ): Promise<TherapistProfile> {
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
  async getProfileByUserId(userId: number): Promise<TherapistProfile | null> {
    return this.prisma.therapistProfile.findUnique({
      where: { userId },
    });
  }

  /**
   * Get therapist profile by ID
   */
  async getProfileById(id: number): Promise<TherapistProfile | null> {
    return this.prisma.therapistProfile.findUnique({
      where: { userId: id },
    });
  }

  /**
   * Update therapist profile
   */
  async updateProfile(
    userId: number,
    data: UpdateTherapistProfileInput
  ): Promise<TherapistProfile> {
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
  async deleteProfile(userId: number): Promise<TherapistProfile> {
    return this.prisma.therapistProfile.delete({
      where: { userId },
    });
  }

  /**
   * Get profiles by specialty
   */
  async getProfilesBySpecialty(specialty: string): Promise<TherapistProfile[]> {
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
  async getProfilesByLanguage(language: string): Promise<TherapistProfile[]> {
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
  async getAcceptingNewClients(): Promise<TherapistProfile[]> {
    return this.prisma.therapistProfile.findMany({
      where: {
        acceptingNewClients: true,
      },
    });
  }

  /**
   * Update accepting new clients status
   */
  async updateAcceptingNewClients(
    userId: number,
    accepting: boolean
  ): Promise<TherapistProfile> {
    return this.prisma.therapistProfile.update({
      where: { userId },
      data: { acceptingNewClients: accepting },
    });
  }

  /**
   * Update weekly schedule
   */
  async updateWeeklySchedule(
    userId: number,
    schedule: any
  ): Promise<TherapistProfile> {
    return this.prisma.therapistProfile.update({
      where: { userId },
      data: { weeklySchedule: schedule },
    });
  }

  /**
   * Get profile count
   */
  async getProfileCount(): Promise<number> {
    return this.prisma.therapistProfile.count();
  }

  /**
   * Check if profile exists
   */
  async profileExists(userId: number): Promise<boolean> {
    const profile = await this.prisma.therapistProfile.findUnique({
      where: { userId },
      select: { userId: true },
    });
    return !!profile;
  }

  /**
   * Get profiles with experience range
   */
  async getProfilesByExperience(
    minYears: number,
    maxYears: number
  ): Promise<TherapistProfile[]> {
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
  async addSpecialty(userId: number, specialty: string): Promise<TherapistProfile> {
    const profile = await this.getProfileByUserId(userId);
    if (!profile) throw new Error('Profile not found');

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
  async removeSpecialty(userId: number, specialty: string): Promise<TherapistProfile> {
    const profile = await this.getProfileByUserId(userId);
    if (!profile) throw new Error('Profile not found');

    const specialties = new Set(profile.clinicalSpecialties);
    specialties.delete(specialty);

    return this.prisma.therapistProfile.update({
      where: { userId },
      data: { clinicalSpecialties: Array.from(specialties) },
    });
  }
}
