/**
 * Transforms DynamoDB doctor structure to bedrockhealth TherapistProfile
 * Handles field mappings and data type conversions
 */
export declare class DoctorToTherapistTransformer {
    /**
     * Transform doctor data to therapist user and profile format
     * Returns both User and TherapistProfile data
     */
    static transformDoctorToTherapist(doctorData: Record<string, any>): {
        user: {
            email: string;
            firstName: string;
            lastName: string;
            role: string;
            isActive: boolean;
            organizationId?: number;
        };
        therapistProfile: {
            licenseNumber?: string;
            licenseState?: string;
            clinicalSpecialties: string[];
            therapeuticModalities: string[];
            languagesSpoken: string[];
            sessionLengthsOffered: number[];
            acceptedInsurances: string[];
            bio?: string;
            profilePhoto?: string;
            yearsOfExperience?: number;
            acceptingNewClients: boolean;
            weeklySchedule?: Record<string, any>;
            timezone: string;
        };
    };
    /**
     * Map consultation services to clinical specialties
     */
    private static mapConsultationServices;
    /**
     * Map therapeutic modalities
     */
    private static mapTherapeuticModalities;
    /**
     * Map session lengths from various formats
     */
    private static mapSessionLengths;
    /**
     * Map weekly schedule from availability data
     */
    private static mapWeeklySchedule;
    /**
     * Transform therapist profile back to doctor format (for backward compatibility)
     */
    static transformTherapistToDoctor(user: Record<string, any>, therapistProfile: Record<string, any>): Record<string, any>;
}
//# sourceMappingURL=therapist-transformer.d.ts.map