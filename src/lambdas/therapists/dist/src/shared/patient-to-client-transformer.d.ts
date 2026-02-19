/**
 * Transforms DynamoDB patient data structure to bedrockhealth User + ClientProfile schema
 * Handles mapping of medical history, treatment plans, safety assessments, and insurance information
 */
export declare class PatientToClientTransformer {
    /**
     * Transform DynamoDB patient structure to bedrockhealth User data
     */
    static transformPatientToUser(patientData: Record<string, any>): {
        email: any;
        firstName: any;
        lastName: any;
        role: string;
        organizationId: any;
        isActive: boolean;
    };
    /**
     * Transform DynamoDB patient structure to bedrockhealth ClientProfile data
     * Handles medical history, treatment plans, safety assessments, and insurance information
     */
    static transformPatientToClientProfile(patientData: Record<string, any>): {
        assignedTherapistId: any;
        medicalHistory: Record<string, any> | null;
        treatmentPlan: Record<string, any> | null;
        safetyRiskLevel: any;
        safetyRiskAssessment: Record<string, any> | null;
        emergencyContact: Record<string, any> | null;
        insuranceProvider: any;
        insurancePolicyNumber: any;
        insuranceGroupNumber: any;
        preferredSessionLength: any;
        preferredTherapyType: any;
    };
    /**
     * Extract medical history from patient data
     * Handles various formats of medical history data
     */
    private static extractMedicalHistory;
    /**
     * Extract treatment plan from patient data
     * Handles various formats of treatment plan data
     */
    private static extractTreatmentPlan;
    /**
     * Extract safety risk assessment from patient data
     */
    private static extractSafetyRiskAssessment;
    /**
     * Extract emergency contact information from patient data
     */
    private static extractEmergencyContact;
    /**
     * Extract insurance information from patient data
     */
    private static extractInsuranceInfo;
    /**
     * Transform complete patient data to User + ClientProfile structure
     */
    static transformPatientToUserAndProfile(patientData: Record<string, any>): {
        user: {
            email: any;
            firstName: any;
            lastName: any;
            role: string;
            organizationId: any;
            isActive: boolean;
        };
        clientProfile: {
            assignedTherapistId: any;
            medicalHistory: Record<string, any> | null;
            treatmentPlan: Record<string, any> | null;
            safetyRiskLevel: any;
            safetyRiskAssessment: Record<string, any> | null;
            emergencyContact: Record<string, any> | null;
            insuranceProvider: any;
            insurancePolicyNumber: any;
            insuranceGroupNumber: any;
            preferredSessionLength: any;
            preferredTherapyType: any;
        };
    };
    /**
     * Normalize safety risk level to bedrockhealth standard values
     */
    static normalizeSafetyRiskLevel(riskLevel: string | undefined): string;
    /**
     * Validate and normalize treatment plan data
     */
    static normalizeTreatmentPlan(treatmentPlan: Record<string, any> | undefined | null): Record<string, any> | null;
    /**
     * Validate and normalize medical history data
     */
    static normalizeMedicalHistory(medicalHistory: Record<string, any> | undefined | null): Record<string, any> | null;
    /**
     * Validate and normalize emergency contact data
     */
    static normalizeEmergencyContact(contact: Record<string, any> | undefined | null): Record<string, any> | null;
    /**
     * Validate and normalize insurance information
     */
    static normalizeInsuranceInfo(insuranceData: Record<string, any> | undefined): Record<string, string | null>;
    /**
     * Transform and validate complete patient data with normalization
     */
    static transformAndValidatePatient(patientData: Record<string, any>): {
        user: {
            email: any;
            firstName: any;
            lastName: any;
            role: string;
            organizationId: any;
            isActive: boolean;
        };
        clientProfile: {
            assignedTherapistId: any;
            medicalHistory: Record<string, any> | null;
            treatmentPlan: Record<string, any> | null;
            safetyRiskLevel: string;
            safetyRiskAssessment: Record<string, any> | null;
            emergencyContact: Record<string, any> | null;
            insuranceProvider: string | null;
            insurancePolicyNumber: string | null;
            insuranceGroupNumber: string | null;
            preferredSessionLength: any;
            preferredTherapyType: any;
        };
    };
}
//# sourceMappingURL=patient-to-client-transformer.d.ts.map