"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PatientToClientTransformer = void 0;
const logger_1 = require("./logger");
const logger = new logger_1.Logger('PatientToClientTransformer');
/**
 * Transforms DynamoDB patient data structure to bedrockhealth User + ClientProfile schema
 * Handles mapping of medical history, treatment plans, safety assessments, and insurance information
 */
class PatientToClientTransformer {
    /**
     * Transform DynamoDB patient structure to bedrockhealth User data
     */
    static transformPatientToUser(patientData) {
        try {
            return {
                email: patientData.email || `patient-${patientData.patientId || patientData.id}@example.com`,
                firstName: patientData.firstName || '',
                lastName: patientData.lastName || '',
                role: 'client',
                organizationId: patientData.organizationId,
                isActive: patientData.isActive !== false,
            };
        }
        catch (error) {
            logger.error('Error transforming patient to user', {
                patientId: patientData.patientId || patientData.id,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Transform DynamoDB patient structure to bedrockhealth ClientProfile data
     * Handles medical history, treatment plans, safety assessments, and insurance information
     */
    static transformPatientToClientProfile(patientData) {
        try {
            // Extract medical history from patient data
            const medicalHistory = this.extractMedicalHistory(patientData);
            // Extract treatment plan from patient data
            const treatmentPlan = this.extractTreatmentPlan(patientData);
            // Extract safety risk assessment
            const safetyRiskAssessment = this.extractSafetyRiskAssessment(patientData);
            // Extract emergency contact information
            const emergencyContact = this.extractEmergencyContact(patientData);
            // Extract insurance information
            const insuranceInfo = this.extractInsuranceInfo(patientData);
            return {
                assignedTherapistId: patientData.assignedTherapistId,
                medicalHistory,
                treatmentPlan,
                safetyRiskLevel: patientData.safetyRiskLevel || 'low',
                safetyRiskAssessment,
                emergencyContact,
                insuranceProvider: insuranceInfo.provider,
                insurancePolicyNumber: insuranceInfo.policyNumber,
                insuranceGroupNumber: insuranceInfo.groupNumber,
                preferredSessionLength: patientData.preferredSessionLength,
                preferredTherapyType: patientData.preferredTherapyType,
            };
        }
        catch (error) {
            logger.error('Error transforming patient to client profile', {
                patientId: patientData.patientId || patientData.id,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Extract medical history from patient data
     * Handles various formats of medical history data
     */
    static extractMedicalHistory(patientData) {
        const medicalHistory = {};
        // If medical history is already structured, use it
        if (patientData.medicalHistory && typeof patientData.medicalHistory === 'object') {
            Object.assign(medicalHistory, patientData.medicalHistory);
        }
        // Extract common medical history fields
        if (patientData.conditions) {
            medicalHistory.conditions = Array.isArray(patientData.conditions)
                ? patientData.conditions
                : [patientData.conditions];
        }
        if (patientData.medications) {
            medicalHistory.medications = Array.isArray(patientData.medications)
                ? patientData.medications
                : [patientData.medications];
        }
        if (patientData.allergies) {
            medicalHistory.allergies = Array.isArray(patientData.allergies)
                ? patientData.allergies
                : [patientData.allergies];
        }
        if (patientData.surgeries) {
            medicalHistory.surgeries = Array.isArray(patientData.surgeries)
                ? patientData.surgeries
                : [patientData.surgeries];
        }
        if (patientData.familyHistory) {
            medicalHistory.familyHistory = patientData.familyHistory;
        }
        if (patientData.hospitalizations) {
            medicalHistory.hospitalizations = Array.isArray(patientData.hospitalizations)
                ? patientData.hospitalizations
                : [patientData.hospitalizations];
        }
        return Object.keys(medicalHistory).length > 0 ? medicalHistory : null;
    }
    /**
     * Extract treatment plan from patient data
     * Handles various formats of treatment plan data
     */
    static extractTreatmentPlan(patientData) {
        const treatmentPlan = {};
        // If treatment plan is already structured, use it
        if (patientData.treatmentPlan && typeof patientData.treatmentPlan === 'object') {
            Object.assign(treatmentPlan, patientData.treatmentPlan);
        }
        // Extract common treatment plan fields
        if (patientData.goals) {
            treatmentPlan.goals = Array.isArray(patientData.goals)
                ? patientData.goals
                : [patientData.goals];
        }
        if (patientData.interventions) {
            treatmentPlan.interventions = Array.isArray(patientData.interventions)
                ? patientData.interventions
                : [patientData.interventions];
        }
        if (patientData.frequency) {
            treatmentPlan.frequency = patientData.frequency;
        }
        if (patientData.duration) {
            treatmentPlan.duration = patientData.duration;
        }
        if (patientData.prognosis) {
            treatmentPlan.prognosis = patientData.prognosis;
        }
        if (patientData.notes) {
            treatmentPlan.notes = patientData.notes;
        }
        return Object.keys(treatmentPlan).length > 0 ? treatmentPlan : null;
    }
    /**
     * Extract safety risk assessment from patient data
     */
    static extractSafetyRiskAssessment(patientData) {
        const assessment = {};
        // If safety assessment is already structured, use it
        if (patientData.safetyRiskAssessment && typeof patientData.safetyRiskAssessment === 'object') {
            Object.assign(assessment, patientData.safetyRiskAssessment);
        }
        // Extract common safety assessment fields
        if (patientData.suicideRisk !== undefined) {
            assessment.suicideRisk = patientData.suicideRisk;
        }
        if (patientData.homicideRisk !== undefined) {
            assessment.homicideRisk = patientData.homicideRisk;
        }
        if (patientData.selfHarmRisk !== undefined) {
            assessment.selfHarmRisk = patientData.selfHarmRisk;
        }
        if (patientData.substanceAbuseRisk !== undefined) {
            assessment.substanceAbuseRisk = patientData.substanceAbuseRisk;
        }
        if (patientData.safetyPlan) {
            assessment.safetyPlan = patientData.safetyPlan;
        }
        if (patientData.riskFactors) {
            assessment.riskFactors = Array.isArray(patientData.riskFactors)
                ? patientData.riskFactors
                : [patientData.riskFactors];
        }
        if (patientData.protectiveFactors) {
            assessment.protectiveFactors = Array.isArray(patientData.protectiveFactors)
                ? patientData.protectiveFactors
                : [patientData.protectiveFactors];
        }
        return Object.keys(assessment).length > 0 ? assessment : null;
    }
    /**
     * Extract emergency contact information from patient data
     */
    static extractEmergencyContact(patientData) {
        const contact = {};
        // If emergency contact is already structured, use it
        if (patientData.emergencyContact && typeof patientData.emergencyContact === 'object') {
            Object.assign(contact, patientData.emergencyContact);
        }
        // Extract common emergency contact fields
        if (patientData.emergencyContactName) {
            contact.name = patientData.emergencyContactName;
        }
        if (patientData.emergencyContactPhone) {
            contact.phone = patientData.emergencyContactPhone;
        }
        if (patientData.emergencyContactRelationship) {
            contact.relationship = patientData.emergencyContactRelationship;
        }
        if (patientData.emergencyContactEmail) {
            contact.email = patientData.emergencyContactEmail;
        }
        return Object.keys(contact).length > 0 ? contact : null;
    }
    /**
     * Extract insurance information from patient data
     */
    static extractInsuranceInfo(patientData) {
        var _a, _b, _c;
        return {
            provider: patientData.insuranceProvider || ((_a = patientData.insurance) === null || _a === void 0 ? void 0 : _a.provider),
            policyNumber: patientData.insurancePolicyNumber || ((_b = patientData.insurance) === null || _b === void 0 ? void 0 : _b.policyNumber),
            groupNumber: patientData.insuranceGroupNumber || ((_c = patientData.insurance) === null || _c === void 0 ? void 0 : _c.groupNumber),
        };
    }
    /**
     * Transform complete patient data to User + ClientProfile structure
     */
    static transformPatientToUserAndProfile(patientData) {
        try {
            const user = this.transformPatientToUser(patientData);
            const clientProfile = this.transformPatientToClientProfile(patientData);
            logger.info('Patient transformed to user and client profile', {
                patientId: patientData.patientId || patientData.id,
                email: user.email,
            });
            return { user, clientProfile };
        }
        catch (error) {
            logger.error('Error transforming patient to user and profile', {
                patientId: patientData.patientId || patientData.id,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Normalize safety risk level to bedrockhealth standard values
     */
    static normalizeSafetyRiskLevel(riskLevel) {
        if (!riskLevel)
            return 'low';
        const normalized = riskLevel.toLowerCase().trim();
        // Map various input formats to standard values
        const riskMap = {
            'low': 'low',
            'medium': 'medium',
            'high': 'high',
            'minimal': 'low',
            'moderate': 'medium',
            'severe': 'high',
            'critical': 'high',
            '1': 'low',
            '2': 'medium',
            '3': 'high',
        };
        return riskMap[normalized] || 'low';
    }
    /**
     * Validate and normalize treatment plan data
     */
    static normalizeTreatmentPlan(treatmentPlan) {
        if (!treatmentPlan || typeof treatmentPlan !== 'object') {
            return null;
        }
        const normalized = {};
        // Ensure goals is an array
        if (treatmentPlan.goals) {
            normalized.goals = Array.isArray(treatmentPlan.goals)
                ? treatmentPlan.goals
                : [treatmentPlan.goals];
        }
        // Ensure interventions is an array
        if (treatmentPlan.interventions) {
            normalized.interventions = Array.isArray(treatmentPlan.interventions)
                ? treatmentPlan.interventions
                : [treatmentPlan.interventions];
        }
        // Copy other fields as-is
        for (const [key, value] of Object.entries(treatmentPlan)) {
            if (key !== 'goals' && key !== 'interventions') {
                normalized[key] = value;
            }
        }
        return Object.keys(normalized).length > 0 ? normalized : null;
    }
    /**
     * Validate and normalize medical history data
     */
    static normalizeMedicalHistory(medicalHistory) {
        if (!medicalHistory || typeof medicalHistory !== 'object') {
            return null;
        }
        const normalized = {};
        // Ensure array fields are actually arrays
        const arrayFields = ['conditions', 'medications', 'allergies', 'surgeries', 'hospitalizations'];
        for (const field of arrayFields) {
            if (medicalHistory[field]) {
                normalized[field] = Array.isArray(medicalHistory[field])
                    ? medicalHistory[field]
                    : [medicalHistory[field]];
            }
        }
        // Copy other fields as-is
        for (const [key, value] of Object.entries(medicalHistory)) {
            if (!arrayFields.includes(key)) {
                normalized[key] = value;
            }
        }
        return Object.keys(normalized).length > 0 ? normalized : null;
    }
    /**
     * Validate and normalize emergency contact data
     */
    static normalizeEmergencyContact(contact) {
        if (!contact || typeof contact !== 'object') {
            return null;
        }
        const normalized = {};
        // Validate required fields
        if (contact.name) {
            normalized.name = String(contact.name).trim();
        }
        if (contact.phone) {
            normalized.phone = String(contact.phone).trim();
        }
        if (contact.relationship) {
            normalized.relationship = String(contact.relationship).trim();
        }
        if (contact.email) {
            normalized.email = String(contact.email).trim();
        }
        return Object.keys(normalized).length > 0 ? normalized : null;
    }
    /**
     * Validate and normalize insurance information
     */
    static normalizeInsuranceInfo(insuranceData) {
        if (!insuranceData || typeof insuranceData !== 'object') {
            return {
                provider: null,
                policyNumber: null,
                groupNumber: null,
            };
        }
        return {
            provider: insuranceData.provider ? String(insuranceData.provider).trim() : null,
            policyNumber: insuranceData.policyNumber ? String(insuranceData.policyNumber).trim() : null,
            groupNumber: insuranceData.groupNumber ? String(insuranceData.groupNumber).trim() : null,
        };
    }
    /**
     * Transform and validate complete patient data with normalization
     */
    static transformAndValidatePatient(patientData) {
        try {
            const user = this.transformPatientToUser(patientData);
            // Extract and normalize all profile data
            const medicalHistory = this.normalizeMedicalHistory(this.extractMedicalHistory(patientData));
            const treatmentPlan = this.normalizeTreatmentPlan(this.extractTreatmentPlan(patientData));
            const safetyRiskLevel = this.normalizeSafetyRiskLevel(patientData.safetyRiskLevel);
            const safetyRiskAssessment = this.extractSafetyRiskAssessment(patientData);
            const emergencyContact = this.normalizeEmergencyContact(this.extractEmergencyContact(patientData));
            const insuranceInfo = this.normalizeInsuranceInfo(this.extractInsuranceInfo(patientData));
            const clientProfile = {
                assignedTherapistId: patientData.assignedTherapistId,
                medicalHistory,
                treatmentPlan,
                safetyRiskLevel,
                safetyRiskAssessment,
                emergencyContact,
                insuranceProvider: insuranceInfo.provider,
                insurancePolicyNumber: insuranceInfo.policyNumber,
                insuranceGroupNumber: insuranceInfo.groupNumber,
                preferredSessionLength: patientData.preferredSessionLength,
                preferredTherapyType: patientData.preferredTherapyType,
            };
            logger.info('Patient transformed and validated', {
                patientId: patientData.patientId || patientData.id,
                email: user.email,
                safetyRiskLevel,
            });
            return { user, clientProfile };
        }
        catch (error) {
            logger.error('Error transforming and validating patient', {
                patientId: patientData.patientId || patientData.id,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
}
exports.PatientToClientTransformer = PatientToClientTransformer;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoicGF0aWVudC10by1jbGllbnQtdHJhbnNmb3JtZXIuanMiLCJzb3VyY2VSb290IjoiIiwic291cmNlcyI6WyJwYXRpZW50LXRvLWNsaWVudC10cmFuc2Zvcm1lci50cyJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiOzs7QUFBQSxxQ0FBa0M7QUFFbEMsTUFBTSxNQUFNLEdBQUcsSUFBSSxlQUFNLENBQUMsNEJBQTRCLENBQUMsQ0FBQztBQUV4RDs7O0dBR0c7QUFDSCxNQUFhLDBCQUEwQjtJQUNyQzs7T0FFRztJQUNILE1BQU0sQ0FBQyxzQkFBc0IsQ0FBQyxXQUFnQztRQUM1RCxJQUFJLENBQUM7WUFDSCxPQUFPO2dCQUNMLEtBQUssRUFBRSxXQUFXLENBQUMsS0FBSyxJQUFJLFdBQVcsV0FBVyxDQUFDLFNBQVMsSUFBSSxXQUFXLENBQUMsRUFBRSxjQUFjO2dCQUM1RixTQUFTLEVBQUUsV0FBVyxDQUFDLFNBQVMsSUFBSSxFQUFFO2dCQUN0QyxRQUFRLEVBQUUsV0FBVyxDQUFDLFFBQVEsSUFBSSxFQUFFO2dCQUNwQyxJQUFJLEVBQUUsUUFBUTtnQkFDZCxjQUFjLEVBQUUsV0FBVyxDQUFDLGNBQWM7Z0JBQzFDLFFBQVEsRUFBRSxXQUFXLENBQUMsUUFBUSxLQUFLLEtBQUs7YUFDekMsQ0FBQztRQUNKLENBQUM7UUFBQyxPQUFPLEtBQUssRUFBRSxDQUFDO1lBQ2YsTUFBTSxDQUFDLEtBQUssQ0FBQyxvQ0FBb0MsRUFBRTtnQkFDakQsU0FBUyxFQUFFLFdBQVcsQ0FBQyxTQUFTLElBQUksV0FBVyxDQUFDLEVBQUU7Z0JBQ2xELEtBQUssRUFBRSxLQUFLLFlBQVksS0FBSyxDQUFDLENBQUMsQ0FBQyxLQUFLLENBQUMsT0FBTyxDQUFDLENBQUMsQ0FBQyxNQUFNLENBQUMsS0FBSyxDQUFDO2FBQzlELENBQUMsQ0FBQztZQUNILE1BQU0sS0FBSyxDQUFDO1FBQ2QsQ0FBQztJQUNILENBQUM7SUFFRDs7O09BR0c7SUFDSCxNQUFNLENBQUMsK0JBQStCLENBQUMsV0FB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QkFDakQsb0JBQW9CLEVBQUUsYUFBYSxDQUFDLFdBQVc7Z0JBQy9DLHNCQUFzQixFQUFFLFdBQVcsQ0FBQyxzQkFBc0I7Z0JBQzFELG9CQUFvQixFQUFFLFdBQVcsQ0FBQyxvQkFBb0I7YUFDdkQsQ0FBQztZQUVGLE1BQU0sQ0FBQyxJQUFJLENBQUMsbUNBQW1DLEVBQUU7Z0JBQy9DLFNBQVMsRUFBRSxXQUFXLENBQUMsU0FBUyxJQUFJLFdBQVcsQ0FBQyxFQUFFO2dCQUNsRCxLQUFLLEVBQUUsSUFBSSxDQUFDLEtBQUs7Z0JBQ2pCLGVBQWU7YUFDaEIsQ0FBQyxDQUFDO1lBRUgsT0FBTyxFQUFFLElBQUksRUFBRSxhQUFhLEVBQUUsQ0FBQztRQUNqQyxDQUFDO1FBQUMsT0FBTyxLQUFLLEVBQUUsQ0FBQztZQUNmLE1BQU0sQ0FBQyxLQUFLLENBQUMsMkNBQTJDLEVBQUU7Z0JBQ3hELFNBQVMsRUFBRSxXQUFXLENBQUMsU0FBUyxJQUFJLFdBQVcsQ0FBQyxFQUFFO2dCQUNsRCxLQUFLLEVBQUUsS0FBSyxZQUFZLEtBQUssQ0FBQyxDQUFDLENBQUMsS0FBSyxDQUFDLE9BQU8sQ0FBQyxDQUFDLENBQUMsTUFBTSxDQUFDLEtBQUssQ0FBQzthQUM5RCxDQUFDLENBQUM7WUFDSCxNQUFNLEtBQUssQ0FBQztRQUNkLENBQUM7SUFDSCxDQUFDO0NBQ0Y7QUFuZEQsZ0VBbWRDIiwic291cmNlc0NvbnRlbnQiOlsiaW1wb3J0IHsgTG9nZ2VyIH0gZnJvbSAnLi9sb2dnZXInO1xuXG5jb25zdCBsb2dnZXIgPSBuZXcgTG9nZ2VyKCdQYXRpZW50VG9DbGllbnRUcmFuc2Zvcm1lcicpO1xuXG4vKipcbiAqIFRyYW5zZm9ybXMgRHluYW1vREIgcGF0aWVudCBkYXRhIHN0cnVjdHVyZSB0byBiZWRyb2NraGVhbHRoIFVzZXIgKyBDbGllbnRQcm9maWxlIHNjaGVtYVxuICogSGFuZGxlcyBtYXBwaW5nIG9mIG1lZGljYWwgaGlzdG9yeSwgdHJlYXRtZW50IHBsYW5zLCBzYWZldHkgYXNzZXNzbWVudHMsIGFuZCBpbnN1cmFuY2UgaW5mb3JtYXRpb25cbiAqL1xuZXhwb3J0IGNsYXNzIFBhdGllbnRUb0NsaWVudFRyYW5zZm9ybWVyIHtcbiAgLyoqXG4gICAqIFRyYW5zZm9ybSBEeW5hbW9EQiBwYXRpZW50IHN0cnVjdHVyZSB0byBiZWRyb2NraGVhbHRoIFVzZXIgZGF0YVxuICAgKi9cbiAgc3RhdGljIHRyYW5zZm9ybVBhdGllbnRUb1VzZXIocGF0aWVudERhdGE6IFJlY29yZDxzdHJpbmcsIGFueT4pIHtcbiAgICB0cnkge1xuICAgICAgcmV0dXJuIHtcbiAgICAgICAgZW1haWw6IHBhdGllbnREYXRhLmVtYWlsIHx8IGBwYXRpZW50LSR7cGF0aWVudERhdGEucGF0aWVudElkIHx8IHBhdGllbnREYXRhLmlkfUBleGFtcGxlLmNvbWAsXG4gICAgICAgIGZpcnN0TmFtZTogcGF0aWVudERhdGEuZmlyc3ROYW1lIHx8ICcnLFxuICAgICAgICBsYXN0TmFtZTogcGF0aWVudERhdGEubGFzdE5hbWUgfHwgJycsXG4gICAgICAgIHJvbGU6ICdjbGllbnQnLFxuICAgICAgICBvcmdhbml6YXRpb25JZDogcGF0aWVudERhdGEub3JnYW5pemF0aW9uSWQsXG4gICAgICAgIGlzQWN0aXZlOiBwYXRpZW50RGF0YS5pc0FjdGl2ZSAhPT0gZmFsc2UsXG4gICAgICB9O1xuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBsb2dnZXIuZXJyb3IoJ0Vycm9yIHRyYW5zZm9ybWluZyBwYXRpZW50IHRvIHVzZXInLCB7XG4gICAgICAgIHBhdGllbnRJZDogcGF0aWVudERhdGEucGF0aWVudElkIHx8IHBhdGllbnREYXRhLmlkLFxuICAgICAgICBlcnJvcjogZXJyb3IgaW5zdGFuY2VvZiBFcnJvciA/IGVycm9yLm1lc3NhZ2UgOiBTdHJpbmcoZXJyb3IpLFxuICAgICAgfSk7XG4gICAgICB0aHJvdyBlcnJvcjtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogVHJhbnNmb3JtIER5bmFtb0RCIHBhdGllbnQgc3RydWN0dXJlIHRvIGJlZHJvY2toZWFsdGggQ2xpZW50UHJvZmlsZSBkYXRhXG4gICAqIEhhbmRsZXMgbWVkaWNhbCBoaXN0b3J5LCB0cmVhdG1lbnQgcGxhbnMsIHNhZmV0eSBhc3Nlc3NtZW50cywgYW5kIGluc3VyYW5jZSBpbmZvcm1hdGlvblxuICAgKi9cbiAgc3RhdGljIHRyYW5zZm9ybVBhdGllbnRUb0NsaWVudFByb2ZpbGUocGF0aWVudERhdGE6IFJlY29yZDxzdHJpbmcsIGFueT4pIHtcbiAgICB0cnkge1xuICAgICAgLy8gRXh0cmFjdCBtZWRpY2FsIGhpc3RvcnkgZnJvbSBwYXRpZW50IGRhdGFcbiAgICAgIGNvbnN0IG1lZGljYWxIaXN0b3J5ID0gdGhpcy5leHRyYWN0TWVkaWNhbEhpc3RvcnkocGF0aWVudERhdGEpO1xuXG4gICAgICAvLyBFeHRyYWN0IHRyZWF0bWVudCBwbGFuIGZyb20gcGF0aWVudCBkYXRhXG4gICAgICBjb25zdCB0cmVhdG1lbnRQbGFuID0gdGhpcy5leHRyYWN0VHJlYXRtZW50UGxhbihwYXRpZW50RGF0YSk7XG5cbiAgICAgIC8vIEV4dHJhY3Qgc2FmZXR5IHJpc2sgYXNzZXNzbWVudFxuICAgICAgY29uc3Qgc2FmZXR5Umlza0Fzc2Vzc21lbnQgPSB0aGlzLmV4dHJhY3RTYWZldHlSaXNrQXNzZXNzbWVudChwYXRpZW50RGF0YSk7XG5cbiAgICAgIC8vIEV4dHJhY3QgZW1lcmdlbmN5IGNvbnRhY3QgaW5mb3JtYXRpb25cbiAgICAgIGNvbnN0IGVtZXJnZW5jeUNvbnRhY3QgPSB0aGlzLmV4dHJhY3RFbWVyZ2VuY3lDb250YWN0KHBhdGllbnREYXRhKTtcblxuICAgICAgLy8gRXh0cmFjdCBpbnN1cmFuY2UgaW5mb3JtYXRpb25cbiAgICAgIGNvbnN0IGluc3VyYW5jZUluZm8gPSB0aGlzLmV4dHJhY3RJbnN1cmFuY2VJbmZvKHBhdGllbnREYXRhKTtcblxuICAgICAgcmV0dXJuIHtcbiAgICAgICAgYXNzaWduZWRUaGVyYXBpc3RJZDogcGF0aWVudERhdGEuYXNzaWduZWRUaGVyYXBpc3RJZCxcbiAgICAgICAgbWVkaWNhbEhpc3RvcnksXG4gICAgICAgIHRyZWF0bWVudFBsYW4sXG4gICAgICAgIHNhZmV0eVJpc2tMZXZlbDogcGF0aWVudERhdGEuc2FmZXR5Umlza0xldmVsIHx8ICdsb3cnLFxuICAgICAgICBzYWZldHlSaXNrQXNzZXNzbWVudCxcbiAgICAgICAgZW1lcmdlbmN5Q29udGFjdCxcbiAgICAgICAgaW5zdXJhbmNlUHJvdmlkZXI6IGluc3VyYW5jZUluZm8ucHJvdmlkZXIsXG4gICAgICAgIGluc3VyYW5jZVBvbGljeU51bWJlcjogaW5zdXJhbmNlSW5mby5wb2xpY3lOdW1iZXIsXG4gICAgICAgIGluc3VyYW5jZUdyb3VwTnVtYmVyOiBpbnN1cmFuY2VJbmZvLmdyb3VwTnVtYmVyLFxuICAgICAgICBwcmVmZXJyZWRTZXNzaW9uTGVuZ3RoOiBwYXRpZW50RGF0YS5wcmVmZXJyZWRTZXNzaW9uTGVuZ3RoLFxuICAgICAgICBwcmVmZXJyZWRUaGVyYXB5VHlwZTogcGF0aWVudERhdGEucHJlZmVycmVkVGhlcmFweVR5cGUsXG4gICAgICB9O1xuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBsb2dnZXIuZXJyb3IoJ0Vycm9yIHRyYW5zZm9ybWluZyBwYXRpZW50IHRvIGNsaWVudCBwcm9maWxlJywge1xuICAgICAgICBwYXRpZW50SWQ6IHBhdGllbnREYXRhLnBhdGllbnRJZCB8fCBwYXRpZW50RGF0YS5pZCxcbiAgICAgICAgZXJyb3I6IGVycm9yIGluc3RhbmNlb2YgRXJyb3IgPyBlcnJvci5tZXNzYWdlIDogU3RyaW5nKGVycm9yKSxcbiAgICAgIH0pO1xuICAgICAgdGhyb3cgZXJyb3I7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEV4dHJhY3QgbWVkaWNhbCBoaXN0b3J5IGZyb20gcGF0aWVudCBkYXRhXG4gICAqIEhhbmRsZXMgdmFyaW91cyBmb3JtYXRzIG9mIG1lZGljYWwgaGlzdG9yeSBkYXRhXG4gICAqL1xuICBwcml2YXRlIHN0YXRpYyBleHRyYWN0TWVkaWNhbEhpc3RvcnkocGF0aWVudERhdGE6IFJlY29yZDxzdHJpbmcsIGFueT4pIHtcbiAgICBjb25zdCBtZWRpY2FsSGlzdG9yeTogUmVjb3JkPHN0cmluZywgYW55PiA9IHt9O1xuXG4gICAgLy8gSWYgbWVkaWNhbCBoaXN0b3J5IGlzIGFscmVhZHkgc3RydWN0dXJlZCwgdXNlIGl0XG4gICAgaWYgKHBhdGllbnREYXRhLm1lZGljYWxIaXN0b3J5ICYmIHR5cGVvZiBwYXRpZW50RGF0YS5tZWRpY2FsSGlzdG9yeSA9PT0gJ29iamVjdCcpIHtcbiAgICAgIE9iamVjdC5hc3NpZ24obWVkaWNhbEhpc3RvcnksIHBhdGllbnREYXRhLm1lZGljYWxIaXN0b3J5KTtcbiAgICB9XG5cbiAgICAvLyBFeHRyYWN0IGNvbW1vbiBtZWRpY2FsIGhpc3RvcnkgZmllbGRzXG4gICAgaWYgKHBhdGllbnREYXRhLmNvbmRpdGlvbnMpIHtcbiAgICAgIG1lZGljYWxIaXN0b3J5LmNvbmRpdGlvbnMgPSBBcnJheS5pc0FycmF5KHBhdGllbnREYXRhLmNvbmRpdGlvbnMpXG4gICAgICAgID8gcGF0aWVudERhdGEuY29uZGl0aW9uc1xuICAgICAgICA6IFtwYXRpZW50RGF0YS5jb25kaXRpb25zXTtcbiAgICB9XG5cbiAgICBpZiAocGF0aWVudERhdGEubWVkaWNhdGlvbnMpIHtcbiAgICAgIG1lZGljYWxIaXN0b3J5Lm1lZGljYXRpb25zID0gQXJyYXkuaXNBcnJheShwYXRpZW50RGF0YS5tZWRpY2F0aW9ucylcbiAgICAgICAgPyBwYXRpZW50RGF0YS5tZWRpY2F0aW9uc1xuICAgICAgICA6IFtwYXRpZW50RGF0YS5tZWRpY2F0aW9uc107XG4gICAgfVxuXG4gICAgaWYgKHBhdGllbnREYXRhLmFsbGVyZ2llcykge1xuICAgICAgbWVkaWNhbEhpc3RvcnkuYWxsZXJnaWVzID0gQXJyYXkuaXNBcnJheShwYXRpZW50RGF0YS5hbGxlcmdpZXMpXG4gICAgICAgID8gcGF0aWVudERhdGEuYWxsZXJnaWVzXG4gICAgICAgIDogW3BhdGllbnREYXRhLmFsbGVyZ2llc107XG4gICAgfVxuXG4gICAgaWYgKHBhdGllbnREYXRhLnN1cmdlcmllcykge1xuICAgICAgbWVkaWNhbEhpc3Rvcnkuc3VyZ2VyaWVzID0gQXJyYXkuaXNBcnJheShwYXRpZW50RGF0YS5zdXJnZXJpZXMpXG4gICAgICAgID8gcGF0aWVudERhdGEuc3VyZ2VyaWVzXG4gICAgICAgIDogW3BhdGllbnREYXRhLnN1cmdlcmllc107XG4gICAgfVxuXG4gICAgaWYgKHBhdGllbnREYXRhLmZhbWlseUhpc3RvcnkpIHtcbiAgICAgIG1lZGljYWxIaXN0b3J5LmZhbWlseUhpc3RvcnkgPSBwYXRpZW50RGF0YS5mYW1pbHlIaXN0b3J5O1xuICAgIH1cblxuICAgIGlmIChwYXRpZW50RGF0YS5ob3NwaXRhbGl6YXRpb25zKSB7XG4gICAgICBtZWRpY2FsSGlzdG9yeS5ob3NwaXRhbGl6YXRpb25zID0gQXJyYXkuaXNBcnJheShwYXRpZW50RGF0YS5ob3NwaXRhbGl6YXRpb25zKVxuICAgICAgICA/IHBhdGllbnREYXRhLmhvc3BpdGFsaXphdGlvbnNcbiAgICAgICAgOiBbcGF0aWVudERhdGEuaG9zcGl0YWxpemF0aW9uc107XG4gICAgfVxuXG4gICAgcmV0dXJuIE9iamVjdC5rZXlzKG1lZGljYWxIaXN0b3J5KS5sZW5ndGggPiAwID8gbWVkaWNhbEhpc3RvcnkgOiBudWxsO1xuICB9XG5cbiAgLyoqXG4gICAqIEV4dHJhY3QgdHJlYXRtZW50IHBsYW4gZnJvbSBwYXRpZW50IGRhdGFcbiAgICogSGFuZGxlcyB2YXJpb3VzIGZvcm1hdHMgb2YgdHJlYXRtZW50IHBsYW4gZGF0YVxuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgZXh0cmFjdFRyZWF0bWVudFBsYW4ocGF0aWVudERhdGE6IFJlY29yZDxzdHJpbmcsIGFueT4pIHtcbiAgICBjb25zdCB0cmVhdG1lbnRQbGFuOiBSZWNvcmQ8c3RyaW5nLCBhbnk+ID0ge307XG5cbiAgICAvLyBJZiB0cmVhdG1lbnQgcGxhbiBpcyBhbHJlYWR5IHN0cnVjdHVyZWQsIHVzZSBpdFxuICAgIGlmIChwYXRpZW50RGF0YS50cmVhdG1lbnRQbGFuICYmIHR5cGVvZiBwYXRpZW50RGF0YS50cmVhdG1lbnRQbGFuID09PSAnb2JqZWN0Jykge1xuICAgICAgT2JqZWN0LmFzc2lnbih0cmVhdG1lbnRQbGFuLCBwYXRpZW50RGF0YS50cmVhdG1lbnRQbGFuKTtcbiAgICB9XG5cbiAgICAvLyBFeHRyYWN0IGNvbW1vbiB0cmVhdG1lbnQgcGxhbiBmaWVsZHNcbiAgICBpZiAocGF0aWVudERhdGEuZ29hbHMpIHtcbiAgICAgIHRyZWF0bWVudFBsYW4uZ29hbHMgPSBBcnJheS5pc0FycmF5KHBhdGllbnREYXRhLmdvYWxzKVxuICAgICAgICA/IHBhdGllbnREYXRhLmdvYWxzXG4gICAgICAgIDogW3BhdGllbnREYXRhLmdvYWxzXTtcbiAgICB9XG5cbiAgICBpZiAocGF0aWVudERhdGEuaW50ZXJ2ZW50aW9ucykge1xuICAgICAgdHJlYXRtZW50UGxhbi5pbnRlcnZlbnRpb25zID0gQXJyYXkuaXNBcnJheShwYXRpZW50RGF0YS5pbnRlcnZlbnRpb25zKVxuICAgICAgICA/IHBhdGllbnREYXRhLmludGVydmVudGlvbnNcbiAgICAgICAgOiBbcGF0aWVudERhdGEuaW50ZXJ2ZW50aW9uc107XG4gICAgfVxuXG4gICAgaWYgKHBhdGllbnREYXRhLmZyZXF1ZW5jeSkge1xuICAgICAgdHJlYXRtZW50UGxhbi5mcmVxdWVuY3kgPSBwYXRpZW50RGF0YS5mcmVxdWVuY3k7XG4gICAgfVxuXG4gICAgaWYgKHBhdGllbnREYXRhLmR1cmF0aW9uKSB7XG4gICAgICB0cmVhdG1lbnRQbGFuLmR1cmF0aW9uID0gcGF0aWVudERhdGEuZHVyYXRpb247XG4gICAgfVxuXG4gICAgaWYgKHBhdGllbnREYXRhLnByb2dub3Npcykge1xuICAgICAgdHJlYXRtZW50UGxhbi5wcm9nbm9zaXMgPSBwYXRpZW50RGF0YS5wcm9nbm9zaXM7XG4gICAgfVxuXG4gICAgaWYgKHBhdGllbnREYXRhLm5vdGVzKSB7XG4gICAgICB0cmVhdG1lbnRQbGFuLm5vdGVzID0gcGF0aWVudERhdGEubm90ZXM7XG4gICAgfVxuXG4gICAgcmV0dXJuIE9iamVjdC5rZXlzKHRyZWF0bWVudFBsYW4pLmxlbmd0aCA+IDAgPyB0cmVhdG1lbnRQbGFuIDogbnVsbDtcbiAgfVxuXG4gIC8qKlxuICAgKiBFeHRyYWN0IHNhZmV0eSByaXNrIGFzc2Vzc21lbnQgZnJvbSBwYXRpZW50IGRhdGFcbiAgICovXG4gIHByaXZhdGUgc3RhdGljIGV4dHJhY3RTYWZldHlSaXNrQXNzZXNzbWVudChwYXRpZW50RGF0YTogUmVjb3JkPHN0cmluZywgYW55Pikge1xuICAgIGNvbnN0IGFzc2Vzc21lbnQ6IFJlY29yZDxzdHJpbmcsIGFueT4gPSB7fTtcblxuICAgIC8vIElmIHNhZmV0eSBhc3Nlc3NtZW50IGlzIGFscmVhZHkgc3RydWN0dXJlZCwgdXNlIGl0XG4gICAgaWYgKHBhdGllbnREYXRhLnNhZmV0eVJpc2tBc3Nlc3NtZW50ICYmIHR5cGVvZiBwYXRpZW50RGF0YS5zYWZldHlSaXNrQXNzZXNzbWVudCA9PT0gJ29iamVjdCcpIHtcbiAgICAgIE9iamVjdC5hc3NpZ24oYXNzZXNzbWVudCwgcGF0aWVudERhdGEuc2FmZXR5Umlza0Fzc2Vzc21lbnQpO1xuICAgIH1cblxuICAgIC8vIEV4dHJhY3QgY29tbW9uIHNhZmV0eSBhc3Nlc3NtZW50IGZpZWxkc1xuICAgIGlmIChwYXRpZW50RGF0YS5zdWljaWRlUmlzayAhPT0gdW5kZWZpbmVkKSB7XG4gICAgICBhc3Nlc3NtZW50LnN1aWNpZGVSaXNrID0gcGF0aWVudERhdGEuc3VpY2lkZVJpc2s7XG4gICAgfVxuXG4gICAgaWYgKHBhdGllbnREYXRhLmhvbWljaWRlUmlzayAhPT0gdW5kZWZpbmVkKSB7XG4gICAgICBhc3Nlc3NtZW50LmhvbWljaWRlUmlzayA9IHBhdGllbnREYXRhLmhvbWljaWRlUmlzaztcbiAgICB9XG5cbiAgICBpZiAocGF0aWVudERhdGEuc2VsZkhhcm1SaXNrICE9PSB1bmRlZmluZWQpIHtcbiAgICAgIGFzc2Vzc21lbnQuc2VsZkhhcm1SaXNrID0gcGF0aWVudERhdGEuc2VsZkhhcm1SaXNrO1xuICAgIH1cblxuICAgIGlmIChwYXRpZW50RGF0YS5zdWJzdGFuY2VBYnVzZVJpc2sgIT09IHVuZGVmaW5lZCkge1xuICAgICAgYXNzZXNzbWVudC5zdWJzdGFuY2VBYnVzZVJpc2sgPSBwYXRpZW50RGF0YS5zdWJzdGFuY2VBYnVzZVJpc2s7XG4gICAgfVxuXG4gICAgaWYgKHBhdGllbnREYXRhLnNhZmV0eVBsYW4pIHtcbiAgICAgIGFzc2Vzc21lbnQuc2FmZXR5UGxhbiA9IHBhdGllbnREYXRhLnNhZmV0eVBsYW47XG4gICAgfVxuXG4gICAgaWYgKHBhdGllbnREYXRhLnJpc2tGYWN0b3JzKSB7XG4gICAgICBhc3Nlc3NtZW50LnJpc2tGYWN0b3JzID0gQXJyYXkuaXNBcnJheShwYXRpZW50RGF0YS5yaXNrRmFjdG9ycylcbiAgICAgICAgPyBwYXRpZW50RGF0YS5yaXNrRmFjdG9yc1xuICAgICAgICA6IFtwYXRpZW50RGF0YS5yaXNrRmFjdG9yc107XG4gICAgfVxuXG4gICAgaWYgKHBhdGllbnREYXRhLnByb3RlY3RpdmVGYWN0b3JzKSB7XG4gICAgICBhc3Nlc3NtZW50LnByb3RlY3RpdmVGYWN0b3JzID0gQXJyYXkuaXNBcnJheShwYXRpZW50RGF0YS5wcm90ZWN0aXZlRmFjdG9ycylcbiAgICAgICAgPyBwYXRpZW50RGF0YS5wcm90ZWN0aXZlRmFjdG9yc1xuICAgICAgICA6IFtwYXRpZW50RGF0YS5wcm90ZWN0aXZlRmFjdG9yc107XG4gICAgfVxuXG4gICAgcmV0dXJuIE9iamVjdC5rZXlzKGFzc2Vzc21lbnQpLmxlbmd0aCA+IDAgPyBhc3Nlc3NtZW50IDogbnVsbDtcbiAgfVxuXG4gIC8qKlxuICAgKiBFeHRyYWN0IGVtZXJnZW5jeSBjb250YWN0IGluZm9ybWF0aW9uIGZyb20gcGF0aWVudCBkYXRhXG4gICAqL1xuICBwcml2YXRlIHN0YXRpYyBleHRyYWN0RW1lcmdlbmN5Q29udGFjdChwYXRpZW50RGF0YTogUmVjb3JkPHN0cmluZywgYW55Pikge1xuICAgIGNvbnN0IGNvbnRhY3Q6IFJlY29yZDxzdHJpbmcsIGFueT4gPSB7fTtcblxuICAgIC8vIElmIGVtZXJnZW5jeSBjb250YWN0IGlzIGFscmVhZHkgc3RydWN0dXJlZCwgdXNlIGl0XG4gICAgaWYgKHBhdGllbnREYXRhLmVtZXJnZW5jeUNvbnRhY3QgJiYgdHlwZW9mIHBhdGllbnREYXRhLmVtZXJnZW5jeUNvbnRhY3QgPT09ICdvYmplY3QnKSB7XG4gICAgICBPYmplY3QuYXNzaWduKGNvbnRhY3QsIHBhdGllbnREYXRhLmVtZXJnZW5jeUNvbnRhY3QpO1xuICAgIH1cblxuICAgIC8vIEV4dHJhY3QgY29tbW9uIGVtZXJnZW5jeSBjb250YWN0IGZpZWxkc1xuICAgIGlmIChwYXRpZW50RGF0YS5lbWVyZ2VuY3lDb250YWN0TmFtZSkge1xuICAgICAgY29udGFjdC5uYW1lID0gcGF0aWVudERhdGEuZW1lcmdlbmN5Q29udGFjdE5hbWU7XG4gICAgfVxuXG4gICAgaWYgKHBhdGllbnREYXRhLmVtZXJnZW5jeUNvbnRhY3RQaG9uZSkge1xuICAgICAgY29udGFjdC5waG9uZSA9IHBhdGllbnREYXRhLmVtZXJnZW5jeUNvbnRhY3RQaG9uZTtcbiAgICB9XG5cbiAgICBpZiAocGF0aWVudERhdGEuZW1lcmdlbmN5Q29udGFjdFJlbGF0aW9uc2hpcCkge1xuICAgICAgY29udGFjdC5yZWxhdGlvbnNoaXAgPSBwYXRpZW50RGF0YS5lbWVyZ2VuY3lDb250YWN0UmVsYXRpb25zaGlwO1xuICAgIH1cblxuICAgIGlmIChwYXRpZW50RGF0YS5lbWVyZ2VuY3lDb250YWN0RW1haWwpIHtcbiAgICAgIGNvbnRhY3QuZW1haWwgPSBwYXRpZW50RGF0YS5lbWVyZ2VuY3lDb250YWN0RW1haWw7XG4gICAgfVxuXG4gICAgcmV0dXJuIE9iamVjdC5rZXlzKGNvbnRhY3QpLmxlbmd0aCA+IDAgPyBjb250YWN0IDogbnVsbDtcbiAgfVxuXG4gIC8qKlxuICAgKiBFeHRyYWN0IGluc3VyYW5jZSBpbmZvcm1hdGlvbiBmcm9tIHBhdGllbnQgZGF0YVxuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgZXh0cmFjdEluc3VyYW5jZUluZm8ocGF0aWVudERhdGE6IFJlY29yZDxzdHJpbmcsIGFueT4pIHtcbiAgICByZXR1cm4ge1xuICAgICAgcHJvdmlkZXI6IHBhdGllbnREYXRhLmluc3VyYW5jZVByb3ZpZGVyIHx8IHBhdGllbnREYXRhLmluc3VyYW5jZT8ucHJvdmlkZXIsXG4gICAgICBwb2xpY3lOdW1iZXI6IHBhdGllbnREYXRhLmluc3VyYW5jZVBvbGljeU51bWJlciB8fCBwYXRpZW50RGF0YS5pbnN1cmFuY2U/LnBvbGljeU51bWJlcixcbiAgICAgIGdyb3VwTnVtYmVyOiBwYXRpZW50RGF0YS5pbnN1cmFuY2VHcm91cE51bWJlciB8fCBwYXRpZW50RGF0YS5pbnN1cmFuY2U/Lmdyb3VwTnVtYmVyLFxuICAgIH07XG4gIH1cblxuICAvKipcbiAgICogVHJhbnNmb3JtIGNvbXBsZXRlIHBhdGllbnQgZGF0YSB0byBVc2VyICsgQ2xpZW50UHJvZmlsZSBzdHJ1Y3R1cmVcbiAgICovXG4gIHN0YXRpYyB0cmFuc2Zvcm1QYXRpZW50VG9Vc2VyQW5kUHJvZmlsZShwYXRpZW50RGF0YTogUmVjb3JkPHN0cmluZywgYW55Pikge1xuICAgIHRyeSB7XG4gICAgICBjb25zdCB1c2VyID0gdGhpcy50cmFuc2Zvcm1QYXRpZW50VG9Vc2VyKHBhdGllbnREYXRhKTtcbiAgICAgIGNvbnN0IGNsaWVudFByb2ZpbGUgPSB0aGlzLnRyYW5zZm9ybVBhdGllbnRUb0NsaWVudFByb2ZpbGUocGF0aWVudERhdGEpO1xuXG4gICAgICBsb2dnZXIuaW5mbygnUGF0aWVudCB0cmFuc2Zvcm1lZCB0byB1c2VyIGFuZCBjbGllbnQgcHJvZmlsZScsIHtcbiAgICAgICAgcGF0aWVudElkOiBwYXRpZW50RGF0YS5wYXRpZW50SWQgfHwgcGF0aWVudERhdGEuaWQsXG4gICAgICAgIGVtYWlsOiB1c2VyLmVtYWlsLFxuICAgICAgfSk7XG5cbiAgICAgIHJldHVybiB7IHVzZXIsIGNsaWVudFByb2ZpbGUgfTtcbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgbG9nZ2VyLmVycm9yKCdFcnJvciB0cmFuc2Zvcm1pbmcgcGF0aWVudCB0byB1c2VyIGFuZCBwcm9maWxlJywge1xuICAgICAgICBwYXRpZW50SWQ6IHBhdGllbnREYXRhLnBhdGllbnRJZCB8fCBwYXRpZW50RGF0YS5pZCxcbiAgICAgICAgZXJyb3I6IGVycm9yIGluc3RhbmNlb2YgRXJyb3IgPyBlcnJvci5tZXNzYWdlIDogU3RyaW5nKGVycm9yKSxcbiAgICAgIH0pO1xuICAgICAgdGhyb3cgZXJyb3I7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIE5vcm1hbGl6ZSBzYWZldHkgcmlzayBsZXZlbCB0byBiZWRyb2NraGVhbHRoIHN0YW5kYXJkIHZhbHVlc1xuICAgKi9cbiAgc3RhdGljIG5vcm1hbGl6ZVNhZmV0eVJpc2tMZXZlbChyaXNrTGV2ZWw6IHN0cmluZyB8IHVuZGVmaW5lZCk6IHN0cmluZyB7XG4gICAgaWYgKCFyaXNrTGV2ZWwpIHJldHVybiAnbG93JztcbiAgICBcbiAgICBjb25zdCBub3JtYWxpemVkID0gcmlza0xldmVsLnRvTG93ZXJDYXNlKCkudHJpbSgpO1xuICAgIFxuICAgIC8vIE1hcCB2YXJpb3VzIGlucHV0IGZvcm1hdHMgdG8gc3RhbmRhcmQgdmFsdWVzXG4gICAgY29uc3Qgcmlza01hcDogUmVjb3JkPHN0cmluZywgc3RyaW5nPiA9IHtcbiAgICAgICdsb3cnOiAnbG93JyxcbiAgICAgICdtZWRpdW0nOiAnbWVkaXVtJyxcbiAgICAgICdoaWdoJzogJ2hpZ2gnLFxuICAgICAgJ21pbmltYWwnOiAnbG93JyxcbiAgICAgICdtb2RlcmF0ZSc6ICdtZWRpdW0nLFxuICAgICAgJ3NldmVyZSc6ICdoaWdoJyxcbiAgICAgICdjcml0aWNhbCc6ICdoaWdoJyxcbiAgICAgICcxJzogJ2xvdycsXG4gICAgICAnMic6ICdtZWRpdW0nLFxuICAgICAgJzMnOiAnaGlnaCcsXG4gICAgfTtcblxuICAgIHJldHVybiByaXNrTWFwW25vcm1hbGl6ZWRdIHx8ICdsb3cnO1xuICB9XG5cbiAgLyoqXG4gICAqIFZhbGlkYXRlIGFuZCBub3JtYWxpemUgdHJlYXRtZW50IHBsYW4gZGF0YVxuICAgKi9cbiAgc3RhdGljIG5vcm1hbGl6ZVRyZWF0bWVudFBsYW4odHJlYXRtZW50UGxhbjogUmVjb3JkPHN0cmluZywgYW55PiB8IHVuZGVmaW5lZCB8IG51bGwpOiBSZWNvcmQ8c3RyaW5nLCBhbnk+IHwgbnVsbCB7XG4gICAgaWYgKCF0cmVhdG1lbnRQbGFuIHx8IHR5cGVvZiB0cmVhdG1lbnRQbGFuICE9PSAnb2JqZWN0Jykge1xuICAgICAgcmV0dXJuIG51bGw7XG4gICAgfVxuXG4gICAgY29uc3Qgbm9ybWFsaXplZDogUmVjb3JkPHN0cmluZywgYW55PiA9IHt9O1xuXG4gICAgLy8gRW5zdXJlIGdvYWxzIGlzIGFuIGFycmF5XG4gICAgaWYgKHRyZWF0bWVudFBsYW4uZ29hbHMpIHtcbiAgICAgIG5vcm1hbGl6ZWQuZ29hbHMgPSBBcnJheS5pc0FycmF5KHRyZWF0bWVudFBsYW4uZ29hbHMpXG4gICAgICAgID8gdHJlYXRtZW50UGxhbi5nb2Fsc1xuICAgICAgICA6IFt0cmVhdG1lbnRQbGFuLmdvYWxzXTtcbiAgICB9XG5cbiAgICAvLyBFbnN1cmUgaW50ZXJ2ZW50aW9ucyBpcyBhbiBhcnJheVxuICAgIGlmICh0cmVhdG1lbnRQbGFuLmludGVydmVudGlvbnMpIHtcbiAgICAgIG5vcm1hbGl6ZWQuaW50ZXJ2ZW50aW9ucyA9IEFycmF5LmlzQXJyYXkodHJlYXRtZW50UGxhbi5pbnRlcnZlbnRpb25zKVxuICAgICAgICA/IHRyZWF0bWVudFBsYW4uaW50ZXJ2ZW50aW9uc1xuICAgICAgICA6IFt0cmVhdG1lbnRQbGFuLmludGVydmVudGlvbnNdO1xuICAgIH1cblxuICAgIC8vIENvcHkgb3RoZXIgZmllbGRzIGFzLWlzXG4gICAgZm9yIChjb25zdCBba2V5LCB2YWx1ZV0gb2YgT2JqZWN0LmVudHJpZXModHJlYXRtZW50UGxhbikpIHtcbiAgICAgIGlmIChrZXkgIT09ICdnb2FscycgJiYga2V5ICE9PSAnaW50ZXJ2ZW50aW9ucycpIHtcbiAgICAgICAgbm9ybWFsaXplZFtrZXldID0gdmFsdWU7XG4gICAgICB9XG4gICAgfVxuXG4gICAgcmV0dXJuIE9iamVjdC5rZXlzKG5vcm1hbGl6ZWQpLmxlbmd0aCA+IDAgPyBub3JtYWxpemVkIDogbnVsbDtcbiAgfVxuXG4gIC8qKlxuICAgKiBWYWxpZGF0ZSBhbmQgbm9ybWFsaXplIG1lZGljYWwgaGlzdG9yeSBkYXRhXG4gICAqL1xuICBzdGF0aWMgbm9ybWFsaXplTWVkaWNhbEhpc3RvcnkobWVkaWNhbEhpc3Rvcnk6IFJlY29yZDxzdHJpbmcsIGFueT4gfCB1bmRlZmluZWQgfCBudWxsKTogUmVjb3JkPHN0cmluZywgYW55PiB8IG51bGwge1xuICAgIGlmICghbWVkaWNhbEhpc3RvcnkgfHwgdHlwZW9mIG1lZGljYWxIaXN0b3J5ICE9PSAnb2JqZWN0Jykge1xuICAgICAgcmV0dXJuIG51bGw7XG4gICAgfVxuXG4gICAgY29uc3Qgbm9ybWFsaXplZDogUmVjb3JkPHN0cmluZywgYW55PiA9IHt9O1xuXG4gICAgLy8gRW5zdXJlIGFycmF5IGZpZWxkcyBhcmUgYWN0dWFsbHkgYXJyYXlzXG4gICAgY29uc3QgYXJyYXlGaWVsZHMgPSBbJ2NvbmRpdGlvbnMnLCAnbWVkaWNhdGlvbnMnLCAnYWxsZXJnaWVzJywgJ3N1cmdlcmllcycsICdob3NwaXRhbGl6YXRpb25zJ107XG4gICAgZm9yIChjb25zdCBmaWVsZCBvZiBhcnJheUZpZWxkcykge1xuICAgICAgaWYgKG1lZGljYWxIaXN0b3J5W2ZpZWxkXSkge1xuICAgICAgICBub3JtYWxpemVkW2ZpZWxkXSA9IEFycmF5LmlzQXJyYXkobWVkaWNhbEhpc3RvcnlbZmllbGRdKVxuICAgICAgICAgID8gbWVkaWNhbEhpc3RvcnlbZmllbGRdXG4gICAgICAgICAgOiBbbWVkaWNhbEhpc3RvcnlbZmllbGRdXTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICAvLyBDb3B5IG90aGVyIGZpZWxkcyBhcy1pc1xuICAgIGZvciAoY29uc3QgW2tleSwgdmFsdWVdIG9mIE9iamVjdC5lbnRyaWVzKG1lZGljYWxIaXN0b3J5KSkge1xuICAgICAgaWYgKCFhcnJheUZpZWxkcy5pbmNsdWRlcyhrZXkpKSB7XG4gICAgICAgIG5vcm1hbGl6ZWRba2V5XSA9IHZhbHVlO1xuICAgICAgfVxuICAgIH1cblxuICAgIHJldHVybiBPYmplY3Qua2V5cyhub3JtYWxpemVkKS5sZW5ndGggPiAwID8gbm9ybWFsaXplZCA6IG51bGw7XG4gIH1cblxuICAvKipcbiAgICogVmFsaWRhdGUgYW5kIG5vcm1hbGl6ZSBlbWVyZ2VuY3kgY29udGFjdCBkYXRhXG4gICAqL1xuICBzdGF0aWMgbm9ybWFsaXplRW1lcmdlbmN5Q29udGFjdChjb250YWN0OiBSZWNvcmQ8c3RyaW5nLCBhbnk+IHwgdW5kZWZpbmVkIHwgbnVsbCk6IFJlY29yZDxzdHJpbmcsIGFueT4gfCBudWxsIHtcbiAgICBpZiAoIWNvbnRhY3QgfHwgdHlwZW9mIGNvbnRhY3QgIT09ICdvYmplY3QnKSB7XG4gICAgICByZXR1cm4gbnVsbDtcbiAgICB9XG5cbiAgICBjb25zdCBub3JtYWxpemVkOiBSZWNvcmQ8c3RyaW5nLCBhbnk+ID0ge307XG5cbiAgICAvLyBWYWxpZGF0ZSByZXF1aXJlZCBmaWVsZHNcbiAgICBpZiAoY29udGFjdC5uYW1lKSB7XG4gICAgICBub3JtYWxpemVkLm5hbWUgPSBTdHJpbmcoY29udGFjdC5uYW1lKS50cmltKCk7XG4gICAgfVxuXG4gICAgaWYgKGNvbnRhY3QucGhvbmUpIHtcbiAgICAgIG5vcm1hbGl6ZWQucGhvbmUgPSBTdHJpbmcoY29udGFjdC5waG9uZSkudHJpbSgpO1xuICAgIH1cblxuICAgIGlmIChjb250YWN0LnJlbGF0aW9uc2hpcCkge1xuICAgICAgbm9ybWFsaXplZC5yZWxhdGlvbnNoaXAgPSBTdHJpbmcoY29udGFjdC5yZWxhdGlvbnNoaXApLnRyaW0oKTtcbiAgICB9XG5cbiAgICBpZiAoY29udGFjdC5lbWFpbCkge1xuICAgICAgbm9ybWFsaXplZC5lbWFpbCA9IFN0cmluZyhjb250YWN0LmVtYWlsKS50cmltKCk7XG4gICAgfVxuXG4gICAgcmV0dXJuIE9iamVjdC5rZXlzKG5vcm1hbGl6ZWQpLmxlbmd0aCA+IDAgPyBub3JtYWxpemVkIDogbnVsbDtcbiAgfVxuXG4gIC8qKlxuICAgKiBWYWxpZGF0ZSBhbmQgbm9ybWFsaXplIGluc3VyYW5jZSBpbmZvcm1hdGlvblxuICAgKi9cbiAgc3RhdGljIG5vcm1hbGl6ZUluc3VyYW5jZUluZm8oaW5zdXJhbmNlRGF0YTogUmVjb3JkPHN0cmluZywgYW55PiB8IHVuZGVmaW5lZCk6IFJlY29yZDxzdHJpbmcsIHN0cmluZyB8IG51bGw+IHtcbiAgICBpZiAoIWluc3VyYW5jZURhdGEgfHwgdHlwZW9mIGluc3VyYW5jZURhdGEgIT09ICdvYmplY3QnKSB7XG4gICAgICByZXR1cm4ge1xuICAgICAgICBwcm92aWRlcjogbnVsbCxcbiAgICAgICAgcG9saWN5TnVtYmVyOiBudWxsLFxuICAgICAgICBncm91cE51bWJlcjogbnVsbCxcbiAgICAgIH07XG4gICAgfVxuXG4gICAgcmV0dXJuIHtcbiAgICAgIHByb3ZpZGVyOiBpbnN1cmFuY2VEYXRhLnByb3ZpZGVyID8gU3RyaW5nKGluc3VyYW5jZURhdGEucHJvdmlkZXIpLnRyaW0oKSA6IG51bGwsXG4gICAgICBwb2xpY3lOdW1iZXI6IGluc3VyYW5jZURhdGEucG9saWN5TnVtYmVyID8gU3RyaW5nKGluc3VyYW5jZURhdGEucG9saWN5TnVtYmVyKS50cmltKCkgOiBudWxsLFxuICAgICAgZ3JvdXBOdW1iZXI6IGluc3VyYW5jZURhdGEuZ3JvdXBOdW1iZXIgPyBTdHJpbmcoaW5zdXJhbmNlRGF0YS5ncm91cE51bWJlcikudHJpbSgpIDogbnVsbCxcbiAgICB9O1xuICB9XG5cbiAgLyoqXG4gICAqIFRyYW5zZm9ybSBhbmQgdmFsaWRhdGUgY29tcGxldGUgcGF0aWVudCBkYXRhIHdpdGggbm9ybWFsaXphdGlvblxuICAgKi9cbiAgc3RhdGljIHRyYW5zZm9ybUFuZFZhbGlkYXRlUGF0aWVudChwYXRpZW50RGF0YTogUmVjb3JkPHN0cmluZywgYW55Pikge1xuICAgIHRyeSB7XG4gICAgICBjb25zdCB1c2VyID0gdGhpcy50cmFuc2Zvcm1QYXRpZW50VG9Vc2VyKHBhdGllbnREYXRhKTtcbiAgICAgIFxuICAgICAgLy8gRXh0cmFjdCBhbmQgbm9ybWFsaXplIGFsbCBwcm9maWxlIGRhdGFcbiAgICAgIGNvbnN0IG1lZGljYWxIaXN0b3J5ID0gdGhpcy5ub3JtYWxpemVNZWRpY2FsSGlzdG9yeShcbiAgICAgICAgdGhpcy5leHRyYWN0TWVkaWNhbEhpc3RvcnkocGF0aWVudERhdGEpXG4gICAgICApO1xuICAgICAgXG4gICAgICBjb25zdCB0cmVhdG1lbnRQbGFuID0gdGhpcy5ub3JtYWxpemVUcmVhdG1lbnRQbGFuKFxuICAgICAgICB0aGlzLmV4dHJhY3RUcmVhdG1lbnRQbGFuKHBhdGllbnREYXRhKVxuICAgICAgKTtcbiAgICAgIFxuICAgICAgY29uc3Qgc2FmZXR5Umlza0xldmVsID0gdGhpcy5ub3JtYWxpemVTYWZldHlSaXNrTGV2ZWwocGF0aWVudERhdGEuc2FmZXR5Umlza0xldmVsKTtcbiAgICAgIFxuICAgICAgY29uc3Qgc2FmZXR5Umlza0Fzc2Vzc21lbnQgPSB0aGlzLmV4dHJhY3RTYWZldHlSaXNrQXNzZXNzbWVudChwYXRpZW50RGF0YSk7XG4gICAgICBcbiAgICAgIGNvbnN0IGVtZXJnZW5jeUNvbnRhY3QgPSB0aGlzLm5vcm1hbGl6ZUVtZXJnZW5jeUNvbnRhY3QoXG4gICAgICAgIHRoaXMuZXh0cmFjdEVtZXJnZW5jeUNvbnRhY3QocGF0aWVudERhdGEpXG4gICAgICApO1xuICAgICAgXG4gICAgICBjb25zdCBpbnN1cmFuY2VJbmZvID0gdGhpcy5ub3JtYWxpemVJbnN1cmFuY2VJbmZvKFxuICAgICAgICB0aGlzLmV4dHJhY3RJbnN1cmFuY2VJbmZvKHBhdGllbnREYXRhKVxuICAgICAgKTtcblxuICAgICAgY29uc3QgY2xpZW50UHJvZmlsZSA9IHtcbiAgICAgICAgYXNzaWduZWRUaGVyYXBpc3RJZDogcGF0aWVudERhdGEuYXNzaWduZWRUaGVyYXBpc3RJZCxcbiAgICAgICAgbWVkaWNhbEhpc3RvcnksXG4gICAgICAgIHRyZWF0bWVudFBsYW4sXG4gICAgICAgIHNhZmV0eVJpc2tMZXZlbCxcbiAgICAgICAgc2FmZXR5Umlza0Fzc2Vzc21lbnQsXG4gICAgICAgIGVtZXJnZW5jeUNvbnRhY3QsXG4gICAgICAgIGluc3VyYW5jZVByb3ZpZGVyOiBpbnN1cmFuY2VJbmZvLnByb3ZpZGVyLFxuICAgICAgICBpbnN1cmFuY2VQb2xpY3lOdW1iZXI6IGluc3VyYW5jZUluZm8ucG9saWN5TnVtYmVyLFxuICAgICAgICBpbnN1cmFuY2VHcm91cE51bWJlcjogaW5zdXJhbmNlSW5mby5ncm91cE51bWJlcixcbiAgICAgICAgcHJlZmVycmVkU2Vzc2lvbkxlbmd0aDogcGF0aWVudERhdGEucHJlZmVycmVkU2Vzc2lvbkxlbmd0aCxcbiAgICAgICAgcHJlZmVycmVkVGhlcmFweVR5cGU6IHBhdGllbnREYXRhLnByZWZlcnJlZFRoZXJhcHlUeXBlLFxuICAgICAgfTtcblxuICAgICAgbG9nZ2VyLmluZm8oJ1BhdGllbnQgdHJhbnNmb3JtZWQgYW5kIHZhbGlkYXRlZCcsIHtcbiAgICAgICAgcGF0aWVudElkOiBwYXRpZW50RGF0YS5wYXRpZW50SWQgfHwgcGF0aWVudERhdGEuaWQsXG4gICAgICAgIGVtYWlsOiB1c2VyLmVtYWlsLFxuICAgICAgICBzYWZldHlSaXNrTGV2ZWwsXG4gICAgICB9KTtcblxuICAgICAgcmV0dXJuIHsgdXNlciwgY2xpZW50UHJvZmlsZSB9O1xuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBsb2dnZXIuZXJyb3IoJ0Vycm9yIHRyYW5zZm9ybWluZyBhbmQgdmFsaWRhdGluZyBwYXRpZW50Jywge1xuICAgICAgICBwYXRpZW50SWQ6IHBhdGllbnREYXRhLnBhdGllbnRJZCB8fCBwYXRpZW50RGF0YS5pZCxcbiAgICAgICAgZXJyb3I6IGVycm9yIGluc3RhbmNlb2YgRXJyb3IgPyBlcnJvci5tZXNzYWdlIDogU3RyaW5nKGVycm9yKSxcbiAgICAgIH0pO1xuICAgICAgdGhyb3cgZXJyb3I7XG4gICAgfVxuICB9XG59XG4iXX0=