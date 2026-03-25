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
}
export declare class TherapistProfileService {
    private prisma;
    constructor(prisma: PrismaClient);
    /**
     * Create a new therapist profile
     */
    createProfile(data: CreateTherapistProfileInput): Promise<TherapistProfile>;
    /**
     * Get therapist profile by user ID
     */
    getProfileByUserId(userId: number): Promise<TherapistProfile | null>;
    /**
     * Get therapist profile by ID
     */
    getProfileById(id: number): Promise<TherapistProfile | null>;
    /**
     * Update therapist profile
     */
    updateProfile(userId: number, data: UpdateTherapistProfileInput): Promise<TherapistProfile>;
    /**
     * Delete therapist profile
     */
    deleteProfile(userId: number): Promise<TherapistProfile>;
    /**
     * Get profiles by specialty
     */
    getProfilesBySpecialty(specialty: string): Promise<TherapistProfile[]>;
    /**
     * Get profiles by language
     */
    getProfilesByLanguage(language: string): Promise<TherapistProfile[]>;
    /**
     * Get profiles accepting new clients
     */
    getAcceptingNewClients(): Promise<TherapistProfile[]>;
    /**
     * Update accepting new clients status
     */
    updateAcceptingNewClients(userId: number, accepting: boolean): Promise<TherapistProfile>;
    /**
     * Update weekly schedule
     */
    updateWeeklySchedule(userId: number, schedule: any): Promise<TherapistProfile>;
    /**
     * Get profile count
     */
    getProfileCount(): Promise<number>;
    /**
     * Check if profile exists
     */
    profileExists(userId: number): Promise<boolean>;
    /**
     * Get profiles with experience range
     */
    getProfilesByExperience(minYears: number, maxYears: number): Promise<TherapistProfile[]>;
    /**
     * Add specialty to profile
     */
    addSpecialty(userId: number, specialty: string): Promise<TherapistProfile>;
    /**
     * Remove specialty from profile
     */
    removeSpecialty(userId: number, specialty: string): Promise<TherapistProfile>;
}
