/**
 * Therapist Services Service
 * Provides CRUD operations for therapist consultation services using Prisma ORM
 * Maps consultation services to TherapistProfile fields (sessionLengthsOffered, acceptedInsurances, etc.)
 *
 * Replaces DynamoDB consultation-services operations with Prisma
 */
import { PrismaClient } from '@prisma/client';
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
export declare class TherapistServicesService {
    private prisma;
    constructor(prisma: PrismaClient);
    /**
     * Create or update therapist services
     * Maps to TherapistProfile fields for session lengths and accepted insurances
     *
     * @param data - Service creation data
     * @returns Updated therapist profile with service information
     */
    createOrUpdateTherapistService(data: CreateTherapistServiceInput): Promise<TherapistServiceResponse>;
    /**
     * Get therapist services
     *
     * @param therapistId - Therapist user ID
     * @returns Therapist service information
     */
    getTherapistService(therapistId: number): Promise<TherapistServiceResponse>;
    /**
     * Update therapist services
     *
     * @param therapistId - Therapist user ID
     * @param data - Update data
     * @returns Updated therapist service information
     */
    updateTherapistService(therapistId: number, data: UpdateTherapistServiceInput): Promise<TherapistServiceResponse>;
    /**
     * Delete therapist services (clear service information)
     *
     * @param therapistId - Therapist user ID
     */
    deleteTherapistService(therapistId: number): Promise<void>;
    /**
     * List therapists by accepted insurance
     *
     * @param insurance - Insurance provider name
     * @param skip - Number of records to skip
     * @param take - Number of records to take
     * @returns Array of therapists accepting the insurance
     */
    listTherapistsByInsurance(insurance: string, skip?: number, take?: number): Promise<any[]>;
    /**
     * List therapists by session length
     *
     * @param sessionLength - Session length in minutes
     * @param skip - Number of records to skip
     * @param take - Number of records to take
     * @returns Array of therapists offering the session length
     */
    listTherapistsBySessionLength(sessionLength: number, skip?: number, take?: number): Promise<any[]>;
    /**
     * Check if therapist accepts insurance
     *
     * @param therapistId - Therapist user ID
     * @param insurance - Insurance provider name
     * @returns true if therapist accepts the insurance
     */
    acceptsInsurance(therapistId: number, insurance: string): Promise<boolean>;
    /**
     * Check if therapist offers session length
     *
     * @param therapistId - Therapist user ID
     * @param sessionLength - Session length in minutes
     * @returns true if therapist offers the session length
     */
    offersSessionLength(therapistId: number, sessionLength: number): Promise<boolean>;
    /**
     * Transform therapist profile to service response format
     *
     * @param therapistId - Therapist user ID
     * @param profile - TherapistProfile record
     * @param additionalData - Additional service data
     * @returns Service response in API format
     */
    private transformToServiceResponse;
}
