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
        return {
            provider: patientData.insuranceProvider || patientData.insurance?.provider,
            policyNumber: patientData.insurancePolicyNumber || patientData.insurance?.policyNumber,
            groupNumber: patientData.insuranceGroupNumber || patientData.insurance?.groupNumber,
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
//# sourceMappingURL=patient-to-client-transformer.js.map