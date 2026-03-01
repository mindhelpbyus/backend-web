/**
 * Prisma-based user data service for handling user management operations
 * Provides abstraction layer for user CRUD operations using Prisma ORM
 */
export declare class PrismaUserDataService {
    private prisma;
    /**
     * Create a new user (therapist or client)
     */
    createUser(userData: {
        email: string;
        firstName: string;
        lastName: string;
        role: string;
        organizationId?: number;
        isActive?: boolean;
    }): Promise<{
        organization: {
            name: string;
            id: number;
            description: string | null;
            slug: string;
            logo: string | null;
            website: string | null;
            phone: string | null;
            email: string | null;
            address: string | null;
            city: string | null;
            state: string | null;
            zipCode: string | null;
            country: string | null;
            timezone: string;
            isActive: boolean;
            createdAt: Date;
            updatedAt: Date;
        } | null;
        therapistProfile: {
            timezone: string;
            createdAt: Date;
            updatedAt: Date;
            userId: number;
            title: string | null;
            licenseNumber: string | null;
            licenseState: string | null;
            licenseExpiration: Date | null;
            npi: string | null;
            clinicalSpecialties: string[];
            therapeuticModalities: string[];
            languagesSpoken: string[];
            sessionLengthsOffered: number[];
            acceptedInsurances: string[];
            sessionFees: number | null;
            bio: string | null;
            yearsOfExperience: number | null;
            location: string | null;
            rating: number | null;
            acceptingNewClients: boolean;
            weeklySchedule: import("@prisma/client/runtime/library").JsonValue | null;
        } | null;
        clientProfile: {
            createdAt: Date;
            updatedAt: Date;
            userId: number;
            assignedTherapistId: number | null;
            medicalHistory: import("@prisma/client/runtime/library").JsonValue | null;
            treatmentPlan: import("@prisma/client/runtime/library").JsonValue | null;
            safetyRiskLevel: string | null;
            safetyRiskAssessment: import("@prisma/client/runtime/library").JsonValue | null;
            emergencyContact: import("@prisma/client/runtime/library").JsonValue | null;
            insuranceProvider: string | null;
            insurancePolicyNumber: string | null;
            insuranceGroupNumber: string | null;
            preferredSessionLength: number | null;
            preferredTherapyType: string | null;
        } | null;
    } & {
        id: number;
        email: string;
        isActive: boolean;
        createdAt: Date;
        updatedAt: Date;
        cognitoId: string | null;
        firstName: string;
        lastName: string;
        role: string;
        gender: string | null;
        dateOfBirth: Date | null;
        profilePhoto: string | null;
        organizationId: number | null;
    }>;
    /**
     * Get user by ID
     */
    getUserById(userId: number): Promise<({
        organization: {
            name: string;
            id: number;
            description: string | null;
            slug: string;
            logo: string | null;
            website: string | null;
            phone: string | null;
            email: string | null;
            address: string | null;
            city: string | null;
            state: string | null;
            zipCode: string | null;
            country: string | null;
            timezone: string;
            isActive: boolean;
            createdAt: Date;
            updatedAt: Date;
        } | null;
        therapistProfile: {
            timezone: string;
            createdAt: Date;
            updatedAt: Date;
            userId: number;
            title: string | null;
            licenseNumber: string | null;
            licenseState: string | null;
            licenseExpiration: Date | null;
            npi: string | null;
            clinicalSpecialties: string[];
            therapeuticModalities: string[];
            languagesSpoken: string[];
            sessionLengthsOffered: number[];
            acceptedInsurances: string[];
            sessionFees: number | null;
            bio: string | null;
            yearsOfExperience: number | null;
            location: string | null;
            rating: number | null;
            acceptingNewClients: boolean;
            weeklySchedule: import("@prisma/client/runtime/library").JsonValue | null;
        } | null;
        clientProfile: ({
            assignedTherapist: {
                timezone: string;
                createdAt: Date;
                updatedAt: Date;
                userId: number;
                title: string | null;
                licenseNumber: string | null;
                licenseState: string | null;
                licenseExpiration: Date | null;
                npi: string | null;
                clinicalSpecialties: string[];
                therapeuticModalities: string[];
                languagesSpoken: string[];
                sessionLengthsOffered: number[];
                acceptedInsurances: string[];
                sessionFees: number | null;
                bio: string | null;
                yearsOfExperience: number | null;
                location: string | null;
                rating: number | null;
                acceptingNewClients: boolean;
                weeklySchedule: import("@prisma/client/runtime/library").JsonValue | null;
            } | null;
        } & {
            createdAt: Date;
            updatedAt: Date;
            userId: number;
            assignedTherapistId: number | null;
            medicalHistory: import("@prisma/client/runtime/library").JsonValue | null;
            treatmentPlan: import("@prisma/client/runtime/library").JsonValue | null;
            safetyRiskLevel: string | null;
            safetyRiskAssessment: import("@prisma/client/runtime/library").JsonValue | null;
            emergencyContact: import("@prisma/client/runtime/library").JsonValue | null;
            insuranceProvider: string | null;
            insurancePolicyNumber: string | null;
            insuranceGroupNumber: string | null;
            preferredSessionLength: number | null;
            preferredTherapyType: string | null;
        }) | null;
    } & {
        id: number;
        email: string;
        isActive: boolean;
        createdAt: Date;
        updatedAt: Date;
        cognitoId: string | null;
        firstName: string;
        lastName: string;
        role: string;
        gender: string | null;
        dateOfBirth: Date | null;
        profilePhoto: string | null;
        organizationId: number | null;
    }) | null>;
    /**
     * Get user by email
     */
    getUserByEmail(email: string): Promise<({
        organization: {
            name: string;
            id: number;
            description: string | null;
            slug: string;
            logo: string | null;
            website: string | null;
            phone: string | null;
            email: string | null;
            address: string | null;
            city: string | null;
            state: string | null;
            zipCode: string | null;
            country: string | null;
            timezone: string;
            isActive: boolean;
            createdAt: Date;
            updatedAt: Date;
        } | null;
        therapistProfile: {
            timezone: string;
            createdAt: Date;
            updatedAt: Date;
            userId: number;
            title: string | null;
            licenseNumber: string | null;
            licenseState: string | null;
            licenseExpiration: Date | null;
            npi: string | null;
            clinicalSpecialties: string[];
            therapeuticModalities: string[];
            languagesSpoken: string[];
            sessionLengthsOffered: number[];
            acceptedInsurances: string[];
            sessionFees: number | null;
            bio: string | null;
            yearsOfExperience: number | null;
            location: string | null;
            rating: number | null;
            acceptingNewClients: boolean;
            weeklySchedule: import("@prisma/client/runtime/library").JsonValue | null;
        } | null;
        clientProfile: ({
            assignedTherapist: {
                timezone: string;
                createdAt: Date;
                updatedAt: Date;
                userId: number;
                title: string | null;
                licenseNumber: string | null;
                licenseState: string | null;
                licenseExpiration: Date | null;
                npi: string | null;
                clinicalSpecialties: string[];
                therapeuticModalities: string[];
                languagesSpoken: string[];
                sessionLengthsOffered: number[];
                acceptedInsurances: string[];
                sessionFees: number | null;
                bio: string | null;
                yearsOfExperience: number | null;
                location: string | null;
                rating: number | null;
                acceptingNewClients: boolean;
                weeklySchedule: import("@prisma/client/runtime/library").JsonValue | null;
            } | null;
        } & {
            createdAt: Date;
            updatedAt: Date;
            userId: number;
            assignedTherapistId: number | null;
            medicalHistory: import("@prisma/client/runtime/library").JsonValue | null;
            treatmentPlan: import("@prisma/client/runtime/library").JsonValue | null;
            safetyRiskLevel: string | null;
            safetyRiskAssessment: import("@prisma/client/runtime/library").JsonValue | null;
            emergencyContact: import("@prisma/client/runtime/library").JsonValue | null;
            insuranceProvider: string | null;
            insurancePolicyNumber: string | null;
            insuranceGroupNumber: string | null;
            preferredSessionLength: number | null;
            preferredTherapyType: string | null;
        }) | null;
    } & {
        id: number;
        email: string;
        isActive: boolean;
        createdAt: Date;
        updatedAt: Date;
        cognitoId: string | null;
        firstName: string;
        lastName: string;
        role: string;
        gender: string | null;
        dateOfBirth: Date | null;
        profilePhoto: string | null;
        organizationId: number | null;
    }) | null>;
    /**
     * Get all users with optional filtering
     */
    getAllUsers(filters?: {
        role?: string;
        organizationId?: number;
        isActive?: boolean;
    }): Promise<({
        organization: {
            name: string;
            id: number;
            description: string | null;
            slug: string;
            logo: string | null;
            website: string | null;
            phone: string | null;
            email: string | null;
            address: string | null;
            city: string | null;
            state: string | null;
            zipCode: string | null;
            country: string | null;
            timezone: string;
            isActive: boolean;
            createdAt: Date;
            updatedAt: Date;
        } | null;
        therapistProfile: {
            timezone: string;
            createdAt: Date;
            updatedAt: Date;
            userId: number;
            title: string | null;
            licenseNumber: string | null;
            licenseState: string | null;
            licenseExpiration: Date | null;
            npi: string | null;
            clinicalSpecialties: string[];
            therapeuticModalities: string[];
            languagesSpoken: string[];
            sessionLengthsOffered: number[];
            acceptedInsurances: string[];
            sessionFees: number | null;
            bio: string | null;
            yearsOfExperience: number | null;
            location: string | null;
            rating: number | null;
            acceptingNewClients: boolean;
            weeklySchedule: import("@prisma/client/runtime/library").JsonValue | null;
        } | null;
        clientProfile: {
            createdAt: Date;
            updatedAt: Date;
            userId: number;
            assignedTherapistId: number | null;
            medicalHistory: import("@prisma/client/runtime/library").JsonValue | null;
            treatmentPlan: import("@prisma/client/runtime/library").JsonValue | null;
            safetyRiskLevel: string | null;
            safetyRiskAssessment: import("@prisma/client/runtime/library").JsonValue | null;
            emergencyContact: import("@prisma/client/runtime/library").JsonValue | null;
            insuranceProvider: string | null;
            insurancePolicyNumber: string | null;
            insuranceGroupNumber: string | null;
            preferredSessionLength: number | null;
            preferredTherapyType: string | null;
        } | null;
    } & {
        id: number;
        email: string;
        isActive: boolean;
        createdAt: Date;
        updatedAt: Date;
        cognitoId: string | null;
        firstName: string;
        lastName: string;
        role: string;
        gender: string | null;
        dateOfBirth: Date | null;
        profilePhoto: string | null;
        organizationId: number | null;
    })[]>;
    /**
     * Update user information
     */
    updateUser(userId: number, updateData: Partial<{
        email: string;
        firstName: string;
        lastName: string;
        isActive: boolean;
        organizationId: number;
    }>): Promise<{
        organization: {
            name: string;
            id: number;
            description: string | null;
            slug: string;
            logo: string | null;
            website: string | null;
            phone: string | null;
            email: string | null;
            address: string | null;
            city: string | null;
            state: string | null;
            zipCode: string | null;
            country: string | null;
            timezone: string;
            isActive: boolean;
            createdAt: Date;
            updatedAt: Date;
        } | null;
        therapistProfile: {
            timezone: string;
            createdAt: Date;
            updatedAt: Date;
            userId: number;
            title: string | null;
            licenseNumber: string | null;
            licenseState: string | null;
            licenseExpiration: Date | null;
            npi: string | null;
            clinicalSpecialties: string[];
            therapeuticModalities: string[];
            languagesSpoken: string[];
            sessionLengthsOffered: number[];
            acceptedInsurances: string[];
            sessionFees: number | null;
            bio: string | null;
            yearsOfExperience: number | null;
            location: string | null;
            rating: number | null;
            acceptingNewClients: boolean;
            weeklySchedule: import("@prisma/client/runtime/library").JsonValue | null;
        } | null;
        clientProfile: {
            createdAt: Date;
            updatedAt: Date;
            userId: number;
            assignedTherapistId: number | null;
            medicalHistory: import("@prisma/client/runtime/library").JsonValue | null;
            treatmentPlan: import("@prisma/client/runtime/library").JsonValue | null;
            safetyRiskLevel: string | null;
            safetyRiskAssessment: import("@prisma/client/runtime/library").JsonValue | null;
            emergencyContact: import("@prisma/client/runtime/library").JsonValue | null;
            insuranceProvider: string | null;
            insurancePolicyNumber: string | null;
            insuranceGroupNumber: string | null;
            preferredSessionLength: number | null;
            preferredTherapyType: string | null;
        } | null;
    } & {
        id: number;
        email: string;
        isActive: boolean;
        createdAt: Date;
        updatedAt: Date;
        cognitoId: string | null;
        firstName: string;
        lastName: string;
        role: string;
        gender: string | null;
        dateOfBirth: Date | null;
        profilePhoto: string | null;
        organizationId: number | null;
    }>;
    /**
     * Delete user
     */
    deleteUser(userId: number): Promise<{
        id: number;
        email: string;
        isActive: boolean;
        createdAt: Date;
        updatedAt: Date;
        cognitoId: string | null;
        firstName: string;
        lastName: string;
        role: string;
        gender: string | null;
        dateOfBirth: Date | null;
        profilePhoto: string | null;
        organizationId: number | null;
    }>;
    /**
     * Create therapist profile for a user
     */
    createTherapistProfile(userId: number, profileData: {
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
    }): Promise<{
        user: {
            id: number;
            email: string;
            isActive: boolean;
            createdAt: Date;
            updatedAt: Date;
            cognitoId: string | null;
            firstName: string;
            lastName: string;
            role: string;
            gender: string | null;
            dateOfBirth: Date | null;
            profilePhoto: string | null;
            organizationId: number | null;
        };
    } & {
        timezone: string;
        createdAt: Date;
        updatedAt: Date;
        userId: number;
        title: string | null;
        licenseNumber: string | null;
        licenseState: string | null;
        licenseExpiration: Date | null;
        npi: string | null;
        clinicalSpecialties: string[];
        therapeuticModalities: string[];
        languagesSpoken: string[];
        sessionLengthsOffered: number[];
        acceptedInsurances: string[];
        sessionFees: number | null;
        bio: string | null;
        yearsOfExperience: number | null;
        location: string | null;
        rating: number | null;
        acceptingNewClients: boolean;
        weeklySchedule: import("@prisma/client/runtime/library").JsonValue | null;
    }>;
    /**
     * Update therapist profile
     */
    updateTherapistProfile(userId: number, profileData: Partial<{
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
    }>): Promise<{
        user: {
            id: number;
            email: string;
            isActive: boolean;
            createdAt: Date;
            updatedAt: Date;
            cognitoId: string | null;
            firstName: string;
            lastName: string;
            role: string;
            gender: string | null;
            dateOfBirth: Date | null;
            profilePhoto: string | null;
            organizationId: number | null;
        };
    } & {
        timezone: string;
        createdAt: Date;
        updatedAt: Date;
        userId: number;
        title: string | null;
        licenseNumber: string | null;
        licenseState: string | null;
        licenseExpiration: Date | null;
        npi: string | null;
        clinicalSpecialties: string[];
        therapeuticModalities: string[];
        languagesSpoken: string[];
        sessionLengthsOffered: number[];
        acceptedInsurances: string[];
        sessionFees: number | null;
        bio: string | null;
        yearsOfExperience: number | null;
        location: string | null;
        rating: number | null;
        acceptingNewClients: boolean;
        weeklySchedule: import("@prisma/client/runtime/library").JsonValue | null;
    }>;
    /**
     * Get therapist profile
     */
    getTherapistProfile(userId: number): Promise<({
        user: {
            id: number;
            email: string;
            isActive: boolean;
            createdAt: Date;
            updatedAt: Date;
            cognitoId: string | null;
            firstName: string;
            lastName: string;
            role: string;
            gender: string | null;
            dateOfBirth: Date | null;
            profilePhoto: string | null;
            organizationId: number | null;
        };
        clientProfiles: {
            createdAt: Date;
            updatedAt: Date;
            userId: number;
            assignedTherapistId: number | null;
            medicalHistory: import("@prisma/client/runtime/library").JsonValue | null;
            treatmentPlan: import("@prisma/client/runtime/library").JsonValue | null;
            safetyRiskLevel: string | null;
            safetyRiskAssessment: import("@prisma/client/runtime/library").JsonValue | null;
            emergencyContact: import("@prisma/client/runtime/library").JsonValue | null;
            insuranceProvider: string | null;
            insurancePolicyNumber: string | null;
            insuranceGroupNumber: string | null;
            preferredSessionLength: number | null;
            preferredTherapyType: string | null;
        }[];
    } & {
        timezone: string;
        createdAt: Date;
        updatedAt: Date;
        userId: number;
        title: string | null;
        licenseNumber: string | null;
        licenseState: string | null;
        licenseExpiration: Date | null;
        npi: string | null;
        clinicalSpecialties: string[];
        therapeuticModalities: string[];
        languagesSpoken: string[];
        sessionLengthsOffered: number[];
        acceptedInsurances: string[];
        sessionFees: number | null;
        bio: string | null;
        yearsOfExperience: number | null;
        location: string | null;
        rating: number | null;
        acceptingNewClients: boolean;
        weeklySchedule: import("@prisma/client/runtime/library").JsonValue | null;
    }) | null>;
    /**
     * Create client profile for a user
     */
    createClientProfile(userId: number, profileData: {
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
    }): Promise<{
        user: {
            id: number;
            email: string;
            isActive: boolean;
            createdAt: Date;
            updatedAt: Date;
            cognitoId: string | null;
            firstName: string;
            lastName: string;
            role: string;
            gender: string | null;
            dateOfBirth: Date | null;
            profilePhoto: string | null;
            organizationId: number | null;
        };
        assignedTherapist: {
            timezone: string;
            createdAt: Date;
            updatedAt: Date;
            userId: number;
            title: string | null;
            licenseNumber: string | null;
            licenseState: string | null;
            licenseExpiration: Date | null;
            npi: string | null;
            clinicalSpecialties: string[];
            therapeuticModalities: string[];
            languagesSpoken: string[];
            sessionLengthsOffered: number[];
            acceptedInsurances: string[];
            sessionFees: number | null;
            bio: string | null;
            yearsOfExperience: number | null;
            location: string | null;
            rating: number | null;
            acceptingNewClients: boolean;
            weeklySchedule: import("@prisma/client/runtime/library").JsonValue | null;
        } | null;
    } & {
        createdAt: Date;
        updatedAt: Date;
        userId: number;
        assignedTherapistId: number | null;
        medicalHistory: import("@prisma/client/runtime/library").JsonValue | null;
        treatmentPlan: import("@prisma/client/runtime/library").JsonValue | null;
        safetyRiskLevel: string | null;
        safetyRiskAssessment: import("@prisma/client/runtime/library").JsonValue | null;
        emergencyContact: import("@prisma/client/runtime/library").JsonValue | null;
        insuranceProvider: string | null;
        insurancePolicyNumber: string | null;
        insuranceGroupNumber: string | null;
        preferredSessionLength: number | null;
        preferredTherapyType: string | null;
    }>;
    /**
     * Update client profile
     */
    updateClientProfile(userId: number, profileData: Partial<{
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
    }>): Promise<{
        user: {
            id: number;
            email: string;
            isActive: boolean;
            createdAt: Date;
            updatedAt: Date;
            cognitoId: string | null;
            firstName: string;
            lastName: string;
            role: string;
            gender: string | null;
            dateOfBirth: Date | null;
            profilePhoto: string | null;
            organizationId: number | null;
        };
        assignedTherapist: {
            timezone: string;
            createdAt: Date;
            updatedAt: Date;
            userId: number;
            title: string | null;
            licenseNumber: string | null;
            licenseState: string | null;
            licenseExpiration: Date | null;
            npi: string | null;
            clinicalSpecialties: string[];
            therapeuticModalities: string[];
            languagesSpoken: string[];
            sessionLengthsOffered: number[];
            acceptedInsurances: string[];
            sessionFees: number | null;
            bio: string | null;
            yearsOfExperience: number | null;
            location: string | null;
            rating: number | null;
            acceptingNewClients: boolean;
            weeklySchedule: import("@prisma/client/runtime/library").JsonValue | null;
        } | null;
    } & {
        createdAt: Date;
        updatedAt: Date;
        userId: number;
        assignedTherapistId: number | null;
        medicalHistory: import("@prisma/client/runtime/library").JsonValue | null;
        treatmentPlan: import("@prisma/client/runtime/library").JsonValue | null;
        safetyRiskLevel: string | null;
        safetyRiskAssessment: import("@prisma/client/runtime/library").JsonValue | null;
        emergencyContact: import("@prisma/client/runtime/library").JsonValue | null;
        insuranceProvider: string | null;
        insurancePolicyNumber: string | null;
        insuranceGroupNumber: string | null;
        preferredSessionLength: number | null;
        preferredTherapyType: string | null;
    }>;
    /**
     * Get client profile
     */
    getClientProfile(userId: number): Promise<({
        user: {
            id: number;
            email: string;
            isActive: boolean;
            createdAt: Date;
            updatedAt: Date;
            cognitoId: string | null;
            firstName: string;
            lastName: string;
            role: string;
            gender: string | null;
            dateOfBirth: Date | null;
            profilePhoto: string | null;
            organizationId: number | null;
        };
        assignedTherapist: {
            timezone: string;
            createdAt: Date;
            updatedAt: Date;
            userId: number;
            title: string | null;
            licenseNumber: string | null;
            licenseState: string | null;
            licenseExpiration: Date | null;
            npi: string | null;
            clinicalSpecialties: string[];
            therapeuticModalities: string[];
            languagesSpoken: string[];
            sessionLengthsOffered: number[];
            acceptedInsurances: string[];
            sessionFees: number | null;
            bio: string | null;
            yearsOfExperience: number | null;
            location: string | null;
            rating: number | null;
            acceptingNewClients: boolean;
            weeklySchedule: import("@prisma/client/runtime/library").JsonValue | null;
        } | null;
    } & {
        createdAt: Date;
        updatedAt: Date;
        userId: number;
        assignedTherapistId: number | null;
        medicalHistory: import("@prisma/client/runtime/library").JsonValue | null;
        treatmentPlan: import("@prisma/client/runtime/library").JsonValue | null;
        safetyRiskLevel: string | null;
        safetyRiskAssessment: import("@prisma/client/runtime/library").JsonValue | null;
        emergencyContact: import("@prisma/client/runtime/library").JsonValue | null;
        insuranceProvider: string | null;
        insurancePolicyNumber: string | null;
        insuranceGroupNumber: string | null;
        preferredSessionLength: number | null;
        preferredTherapyType: string | null;
    }) | null>;
    /**
     * Create user and therapist profile from doctor data
     */
    createTherapistFromDoctor(doctorData: Record<string, any>): Promise<{
        user: {
            organization: {
                name: string;
                id: number;
                description: string | null;
                slug: string;
                logo: string | null;
                website: string | null;
                phone: string | null;
                email: string | null;
                address: string | null;
                city: string | null;
                state: string | null;
                zipCode: string | null;
                country: string | null;
                timezone: string;
                isActive: boolean;
                createdAt: Date;
                updatedAt: Date;
            } | null;
            therapistProfile: {
                timezone: string;
                createdAt: Date;
                updatedAt: Date;
                userId: number;
                title: string | null;
                licenseNumber: string | null;
                licenseState: string | null;
                licenseExpiration: Date | null;
                npi: string | null;
                clinicalSpecialties: string[];
                therapeuticModalities: string[];
                languagesSpoken: string[];
                sessionLengthsOffered: number[];
                acceptedInsurances: string[];
                sessionFees: number | null;
                bio: string | null;
                yearsOfExperience: number | null;
                location: string | null;
                rating: number | null;
                acceptingNewClients: boolean;
                weeklySchedule: import("@prisma/client/runtime/library").JsonValue | null;
            } | null;
            clientProfile: {
                createdAt: Date;
                updatedAt: Date;
                userId: number;
                assignedTherapistId: number | null;
                medicalHistory: import("@prisma/client/runtime/library").JsonValue | null;
                treatmentPlan: import("@prisma/client/runtime/library").JsonValue | null;
                safetyRiskLevel: string | null;
                safetyRiskAssessment: import("@prisma/client/runtime/library").JsonValue | null;
                emergencyContact: import("@prisma/client/runtime/library").JsonValue | null;
                insuranceProvider: string | null;
                insurancePolicyNumber: string | null;
                insuranceGroupNumber: string | null;
                preferredSessionLength: number | null;
                preferredTherapyType: string | null;
            } | null;
        } & {
            id: number;
            email: string;
            isActive: boolean;
            createdAt: Date;
            updatedAt: Date;
            cognitoId: string | null;
            firstName: string;
            lastName: string;
            role: string;
            gender: string | null;
            dateOfBirth: Date | null;
            profilePhoto: string | null;
            organizationId: number | null;
        };
        profile: {
            user: {
                id: number;
                email: string;
                isActive: boolean;
                createdAt: Date;
                updatedAt: Date;
                cognitoId: string | null;
                firstName: string;
                lastName: string;
                role: string;
                gender: string | null;
                dateOfBirth: Date | null;
                profilePhoto: string | null;
                organizationId: number | null;
            };
        } & {
            timezone: string;
            createdAt: Date;
            updatedAt: Date;
            userId: number;
            title: string | null;
            licenseNumber: string | null;
            licenseState: string | null;
            licenseExpiration: Date | null;
            npi: string | null;
            clinicalSpecialties: string[];
            therapeuticModalities: string[];
            languagesSpoken: string[];
            sessionLengthsOffered: number[];
            acceptedInsurances: string[];
            sessionFees: number | null;
            bio: string | null;
            yearsOfExperience: number | null;
            location: string | null;
            rating: number | null;
            acceptingNewClients: boolean;
            weeklySchedule: import("@prisma/client/runtime/library").JsonValue | null;
        };
    }>;
    /**
     * Create user and client profile from patient data
     */
    createClientFromPatient(patientData: Record<string, any>): Promise<{
        user: {
            organization: {
                name: string;
                id: number;
                description: string | null;
                slug: string;
                logo: string | null;
                website: string | null;
                phone: string | null;
                email: string | null;
                address: string | null;
                city: string | null;
                state: string | null;
                zipCode: string | null;
                country: string | null;
                timezone: string;
                isActive: boolean;
                createdAt: Date;
                updatedAt: Date;
            } | null;
            therapistProfile: {
                timezone: string;
                createdAt: Date;
                updatedAt: Date;
                userId: number;
                title: string | null;
                licenseNumber: string | null;
                licenseState: string | null;
                licenseExpiration: Date | null;
                npi: string | null;
                clinicalSpecialties: string[];
                therapeuticModalities: string[];
                languagesSpoken: string[];
                sessionLengthsOffered: number[];
                acceptedInsurances: string[];
                sessionFees: number | null;
                bio: string | null;
                yearsOfExperience: number | null;
                location: string | null;
                rating: number | null;
                acceptingNewClients: boolean;
                weeklySchedule: import("@prisma/client/runtime/library").JsonValue | null;
            } | null;
            clientProfile: {
                createdAt: Date;
                updatedAt: Date;
                userId: number;
                assignedTherapistId: number | null;
                medicalHistory: import("@prisma/client/runtime/library").JsonValue | null;
                treatmentPlan: import("@prisma/client/runtime/library").JsonValue | null;
                safetyRiskLevel: string | null;
                safetyRiskAssessment: import("@prisma/client/runtime/library").JsonValue | null;
                emergencyContact: import("@prisma/client/runtime/library").JsonValue | null;
                insuranceProvider: string | null;
                insurancePolicyNumber: string | null;
                insuranceGroupNumber: string | null;
                preferredSessionLength: number | null;
                preferredTherapyType: string | null;
            } | null;
        } & {
            id: number;
            email: string;
            isActive: boolean;
            createdAt: Date;
            updatedAt: Date;
            cognitoId: string | null;
            firstName: string;
            lastName: string;
            role: string;
            gender: string | null;
            dateOfBirth: Date | null;
            profilePhoto: string | null;
            organizationId: number | null;
        };
        profile: {
            user: {
                id: number;
                email: string;
                isActive: boolean;
                createdAt: Date;
                updatedAt: Date;
                cognitoId: string | null;
                firstName: string;
                lastName: string;
                role: string;
                gender: string | null;
                dateOfBirth: Date | null;
                profilePhoto: string | null;
                organizationId: number | null;
            };
            assignedTherapist: {
                timezone: string;
                createdAt: Date;
                updatedAt: Date;
                userId: number;
                title: string | null;
                licenseNumber: string | null;
                licenseState: string | null;
                licenseExpiration: Date | null;
                npi: string | null;
                clinicalSpecialties: string[];
                therapeuticModalities: string[];
                languagesSpoken: string[];
                sessionLengthsOffered: number[];
                acceptedInsurances: string[];
                sessionFees: number | null;
                bio: string | null;
                yearsOfExperience: number | null;
                location: string | null;
                rating: number | null;
                acceptingNewClients: boolean;
                weeklySchedule: import("@prisma/client/runtime/library").JsonValue | null;
            } | null;
        } & {
            createdAt: Date;
            updatedAt: Date;
            userId: number;
            assignedTherapistId: number | null;
            medicalHistory: import("@prisma/client/runtime/library").JsonValue | null;
            treatmentPlan: import("@prisma/client/runtime/library").JsonValue | null;
            safetyRiskLevel: string | null;
            safetyRiskAssessment: import("@prisma/client/runtime/library").JsonValue | null;
            emergencyContact: import("@prisma/client/runtime/library").JsonValue | null;
            insuranceProvider: string | null;
            insurancePolicyNumber: string | null;
            insuranceGroupNumber: string | null;
            preferredSessionLength: number | null;
            preferredTherapyType: string | null;
        };
    }>;
}
