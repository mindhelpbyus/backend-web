/**
 * Data Transformation Service
 * Transforms bedrockhealth Prisma schema data to API response formats
 * Maintains backward compatibility with existing API contracts
 *
 * Handles transformations:
 * - Therapist (User + TherapistProfile) → Doctor format
 * - Client (User + ClientProfile) → Patient format
 * - Appointment data with ID mapping
 */
/**
 * Transforms bedrockhealth Therapist data to API Doctor format
 * Maintains backward compatibility with existing API responses
 */
export declare class DataTransformationService {
    /**
     * Transform Therapist (User + TherapistProfile) to Doctor API format
     * Includes extended profile fields like licenses, specialties, NPI, credentials
     *
     * @param user - User record with role='therapist'
     * @param therapistProfile - TherapistProfile record
     * @returns Doctor format for API response
     */
    static transformTherapistToDoctor(user: Record<string, any>, therapistProfile?: Record<string, any>): Record<string, any>;
    /**
     * Transform Therapist to Doctor Basic Info format (minimal fields only)
     * Used for /therapists endpoints - returns only basic attributes
     *
     * @param user - User record with role='therapist'
     * @param therapistProfile - TherapistProfile record
     * @returns Doctor basic info format for API response
     */
    static transformTherapistToDoctorBasic(user: Record<string, any>, therapistProfile?: Record<string, any>): Record<string, any>;
    /**
     * Transform list of Therapists to Doctor Basic Info format
     *
     * @param therapists - Array of therapist records with profiles
     * @returns Array of Doctor basic info format records
     */
    static transformTherapistsToDoctorBasic(therapists: Array<Record<string, any>>): Record<string, any>[];
    /**
     * Transform list of Therapists to Doctor API format
     *
     * @param therapists - Array of therapist records with profiles
     * @returns Array of Doctor format records
     */
    static transformTherapistsToDoctor(therapists: Array<Record<string, any>>): Record<string, any>[];
    /**
     * Transform Client (User + ClientProfile) to Patient API format
     * Maintains backward compatibility with existing API responses
     *
     * @param user - User record with role='client'
     * @param clientProfile - ClientProfile record
     * @returns Patient format for API response
     */
    static transformClientToPatient(user: Record<string, any>, clientProfile?: Record<string, any>): Record<string, any>;
    /**
     * Transform list of Clients to Patient API format
     *
     * @param clients - Array of client records with profiles
     * @returns Array of Patient format records
     */
    static transformClientsToPatient(clients: Array<Record<string, any>>): Record<string, any>[];
    /**
     * Transform Appointment data to API format
     * Uses therapistId and clientId naming convention
     *
     * @param appointment - Appointment record
     * @returns Appointment in API format
     */
    /**
       * Transform Appointment data to API format
       * Uses snake_case naming convention and enriched data
       *
       * @param appointment - Appointment record with client and therapist relations
       * @returns Appointment in enriched API format
       */
    static transformAppointmentResponse(appointment: Record<string, any>): Record<string, any>;
    /**
     * Transform list of Appointments to API format
     *
     * @param appointments - Array of appointment records
     * @returns Array of appointments in API format
     */
    static transformAppointmentsResponse(appointments: Array<Record<string, any>>): Record<string, any>[];
    /**
     * Transform ClinicalNote data to API format
     *
     * @param note - ClinicalNote record
     * @returns ClinicalNote in API format
     */
    static transformClinicalNoteResponse(note: Record<string, any>): Record<string, any>;
    /**
     * Transform list of ClinicalNotes to API format
     *
     * @param notes - Array of clinical note records
     * @returns Array of notes in API format
     */
    static transformClinicalNotesResponse(notes: Array<Record<string, any>>): Record<string, any>[];
    /**
     * Transform paginated response with transformed items
     *
     * @param items - Array of items to transform
     * @param total - Total count
     * @param transformFn - Transformation function to apply
     * @returns Paginated response with transformed items
     */
    static transformPaginatedResponse<T, R>(items: T[], total: number, transformFn: (item: T) => R): {
        items: R[];
        total: number;
    };
    /**
     * Transform error response to maintain consistency
     *
     * @param error - Error object
     * @param statusCode - HTTP status code
     * @returns Formatted error response
     */
    static transformErrorResponse(error: Error | string, statusCode?: number): Record<string, any>;
    /**
     * Extract extended profile fields from therapist profile
     * Includes licenses, specialties, NPI, credentials
     *
     * @param therapistProfile - TherapistProfile record
     * @returns Extended profile fields object
     */
    static extractExtendedProfileFields(therapistProfile: Record<string, any>): Record<string, any>;
    /**
     * Validate extended profile fields are present and valid
     *
     * @param extendedProfile - Extended profile object
     * @returns true if all required extended fields are valid
     */
    static validateExtendedProfileFields(extendedProfile: Record<string, any>): boolean;
    /**
     * Map clinical specialties from doctor format to therapist format
     *
     * @param specialties - Array of specialty strings
     * @returns Mapped clinical specialties
     */
    static mapClinicalSpecialties(specialties: string[]): string[];
    /**
     * Map therapeutic modalities from doctor format to therapist format
     *
     * @param modalities - Array of modality strings
     * @returns Mapped therapeutic modalities
     */
    static mapTherapeuticModalities(modalities: string[]): string[];
    /**
     * Validate transformation output has required fields
     *
     * @param transformed - Transformed object
     * @param requiredFields - Array of required field names
     * @returns true if all required fields present
     */
    static validateTransformation(transformed: Record<string, any>, requiredFields: string[]): boolean;
    /**
     * Transform TherapistProfile service fields to API format
     * Maps session lengths and accepted insurances to consultation service format
     *
     * @param therapistProfile - TherapistProfile record
     * @returns Service information in API format
     */
    static transformTherapistServiceToApi(therapistProfile: Record<string, any>): Record<string, any>;
    /**
     * Transform list of therapist services to API format
     *
     * @param therapistProfiles - Array of TherapistProfile records
     * @returns Array of service information in API format
     */
    static transformTherapistServicesToApi(therapistProfiles: Array<Record<string, any>>): Record<string, any>[];
    /**
     * Map service types to therapeutic modalities
     * Converts consultation service types to therapy modalities
     *
     * @param serviceType - Service type (e.g., 'video', 'chat', 'phone')
     * @returns Mapped therapeutic modality
     */
    static mapServiceTypeToModality(serviceType: string): string;
    /**
     * Map service types to therapeutic modalities (batch)
     *
     * @param serviceTypes - Array of service types
     * @returns Array of mapped therapeutic modalities
     */
    static mapServiceTypesToModalities(serviceTypes: string[]): string[];
    /**
     * Extract pricing information from therapist profile
     *
     * @param therapistProfile - TherapistProfile record
     * @returns Pricing information object
     */
    static extractPricingInfo(therapistProfile: Record<string, any>): Record<string, any>;
    /**
     * Extract availability information from therapist profile
     *
     * @param therapistProfile - TherapistProfile record
     * @returns Availability information object
     */
    static extractAvailabilityInfo(therapistProfile: Record<string, any>): Record<string, any>;
    /**
     * Validate service information is complete
     *
     * @param serviceInfo - Service information object
     * @returns true if service information is valid
     */
    static validateServiceInfo(serviceInfo: Record<string, any>): boolean;
    /**
     * Transform consultation service from DynamoDB format to Prisma format
     *
     * @param consultationService - DynamoDB consultation service record
     * @returns Transformed service for Prisma
     */
    static transformConsultationServiceToPrisma(consultationService: Record<string, any>): Record<string, any>;
    /**
     * Transform Prisma therapist profile to consultation service format
     *
     * @param therapistId - Therapist user ID
     * @param therapistProfile - TherapistProfile record
     * @returns Consultation service in API format
     */
    static transformPrismaToConsultationService(therapistId: number, therapistProfile: Record<string, any>): Record<string, any>;
    /**
     * Extract medical history from client profile
     * Transforms medical history data to API format
     *
     * @param clientProfile - ClientProfile record
     * @returns Medical history object
     */
    static extractMedicalHistory(clientProfile: Record<string, any>): Record<string, any>;
    /**
     * Extract treatment plan from client profile
     * Transforms treatment plan data to API format
     *
     * @param clientProfile - ClientProfile record
     * @returns Treatment plan object
     */
    static extractTreatmentPlan(clientProfile: Record<string, any>): Record<string, any>;
    /**
     * Extract safety risk assessment from client profile
     * Transforms safety risk assessment data to API format
     *
     * @param clientProfile - ClientProfile record
     * @returns Safety risk assessment object
     */
    static extractSafetyRiskAssessment(clientProfile: Record<string, any>): Record<string, any>;
    /**
     * Transform medical history to Prisma format
     * Converts API medical history to storage format
     *
     * @param medicalHistory - Medical history object from API
     * @returns Transformed medical history for Prisma
     */
    static transformMedicalHistoryToPrisma(medicalHistory: Record<string, any>): Record<string, any>;
    /**
     * Transform treatment plan to Prisma format
     * Converts API treatment plan to storage format
     *
     * @param treatmentPlan - Treatment plan object from API
     * @returns Transformed treatment plan for Prisma
     */
    static transformTreatmentPlanToPrisma(treatmentPlan: Record<string, any>): Record<string, any>;
    /**
     * Transform safety risk assessment to Prisma format
     * Converts API safety risk assessment to storage format
     *
     * @param assessment - Safety risk assessment object from API
     * @returns Transformed assessment for Prisma
     */
    static transformSafetyRiskAssessmentToPrisma(assessment: Record<string, any>): {
        riskLevel: string;
        assessment: Record<string, any>;
    };
    /**
     * Validate medical history data
     * Ensures medical history has required structure
     *
     * @param medicalHistory - Medical history object
     * @returns true if medical history is valid
     */
    static validateMedicalHistory(medicalHistory: Record<string, any>): boolean;
    /**
     * Validate treatment plan data
     * Ensures treatment plan has required structure
     *
     * @param treatmentPlan - Treatment plan object
     * @returns true if treatment plan is valid
     */
    static validateTreatmentPlan(treatmentPlan: Record<string, any>): boolean;
    /**
     * Validate safety risk assessment data
     * Ensures safety risk assessment has required structure
     *
     * @param assessment - Safety risk assessment object
     * @returns true if assessment is valid
     */
    static validateSafetyRiskAssessment(assessment: Record<string, any>): boolean;
    /**
     * Extract emergency contact from client profile
     *
     * @param clientProfile - ClientProfile record
     * @returns Emergency contact object
     */
    static extractEmergencyContact(clientProfile: Record<string, any>): Record<string, any>;
    /**
     * Extract insurance information from client profile
     *
     * @param clientProfile - ClientProfile record
     * @returns Insurance information object
     */
    static extractInsuranceInfo(clientProfile: Record<string, any>): Record<string, any>;
    /**
     * Extract session preferences from client profile
     *
     * @param clientProfile - ClientProfile record
     * @returns Session preferences object
     */
    static extractSessionPreferences(clientProfile: Record<string, any>): Record<string, any>;
    /**
     * Helper function to aggregate full name from user object
     * Concatenates firstName and lastName with space separator
     * Handles null/empty values gracefully
     *
     * @param user - User object with firstName and lastName
     * @returns Trimmed full name string
     */
    private static getFullName;
    /**
     * Helper function to calculate duration in minutes
     * Calculates the difference between endTime and startTime
     * Returns 0 for null values or invalid ranges
     *
     * @param startTime - Start time as Date or null
     * @param endTime - End time as Date or null
     * @returns Duration in minutes as integer, or 0 if invalid
     */
    private static calculateDuration;
    /**
     * Helper function to build client object for API response
     * Constructs nested client object with complete profile information
     * Returns null if client is null
     *
     * @param client - Client user object with profile data
     * @returns Client object with id, name, gender, dateOfBirth, profilePhoto, or null
     */
    private static buildClientObject;
    /**
     * Helper function to build therapist object for API response
     * Constructs nested therapist object with complete profile information
     * Returns null if therapist is null
     *
     * @param therapist - Therapist user object with profile data
     * @returns Therapist object with id, name, title, location, profilePhoto, or null
     */
    private static buildTherapistObject;
}
//# sourceMappingURL=data-transformation-service.d.ts.map