/**
 * Therapist Service
 * Provides CRUD operations for Therapist entities using Prisma ORM
 * Handles User (role='therapist') and TherapistProfile records
 *
 * Replaces DynamoDB doctor-basic-info operations with Prisma
 */
import { PrismaClient } from '@prisma/client';
export interface CreateTherapistInput {
    email: string;
    firstName: string;
    lastName: string;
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
export declare class TherapistService {
    private prisma;
    constructor(prisma: PrismaClient);
    /**
     * Create a new therapist with profile
     *
     * @param data - Therapist creation data
     * @returns Created therapist with profile
     */
    createTherapist(data: CreateTherapistInput): Promise<any>;
    /**
     * Get therapist by ID
     *
     * @param therapistId - Therapist user ID
     * @returns Therapist with profile or null
     */
    getTherapist(therapistId: number): Promise<any>;
    /**
     * Get therapist by email
     *
     * @param email - Therapist email
     * @returns Therapist with profile or null
     */
    getTherapistByEmail(email: string): Promise<any>;
    /**
     * List therapists with optional filters
     *
     * @param filters - Filter options
     * @param skip - Number of records to skip
     * @param take - Number of records to take
     * @returns Array of therapists with profiles
     */
    listTherapists(filters?: {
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
    }, skip?: number, take?: number): Promise<any[]>;
    /**
     * Count therapists with optional filters
     *
     * @param filters - Filter options
     * @returns Total count of therapists
     */
    countTherapists(filters?: {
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
    }): Promise<number>;
    /**
     * Update therapist
     *
     * @param therapistId - Therapist user ID
     * @param data - Update data
     * @returns Updated therapist with profile
     */
    updateTherapist(therapistId: number, data: UpdateTherapistInput): Promise<any>;
    /**
     * Delete therapist
     *
     * @param therapistId - Therapist user ID
     */
    deleteTherapist(therapistId: number): Promise<void>;
    /**
     * Check if therapist exists
     *
     * @param therapistId - Therapist user ID
     * @returns true if therapist exists
     */
    therapistExists(therapistId: number): Promise<boolean>;
    /**
     * Check for duplicate therapist by name and location
     *
     * @param firstName - First name
     * @param lastName - Last name
     * @param location - Location
     * @param excludeId - Therapist ID to exclude from check
     * @returns true if duplicate exists
     */
    checkDuplicateTherapist(firstName: string, lastName: string, location: string, excludeId?: number): Promise<boolean>;
}
