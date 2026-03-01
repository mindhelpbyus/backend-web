"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DataValidationService = void 0;
exports.getDataValidationService = getDataValidationService;
const logger_1 = require("../shared/logger");
const prisma_service_1 = __importDefault(require("./prisma-service"));
/**
 * Data Validation Service for bedrockhealth schema
 * Provides schema compliance validation and data integrity checks
 */
class DataValidationService {
    constructor() {
        this.logger = new logger_1.Logger('DataValidationService');
    }
    /**
     * Validate User data
     */
    validateUser(data, context) {
        const errors = [];
        // Required fields
        if (!data.email || typeof data.email !== 'string') {
            errors.push({ field: 'email', message: 'Email is required and must be a string', value: data.email });
        }
        else if (!this.isValidEmail(data.email)) {
            errors.push({ field: 'email', message: 'Email format is invalid', value: data.email });
        }
        if (!data.firstName || typeof data.firstName !== 'string') {
            errors.push({ field: 'firstName', message: 'First name is required and must be a string', value: data.firstName });
        }
        if (!data.lastName || typeof data.lastName !== 'string') {
            errors.push({ field: 'lastName', message: 'Last name is required and must be a string', value: data.lastName });
        }
        if (!data.role || !['therapist', 'client', 'admin'].includes(data.role)) {
            errors.push({ field: 'role', message: 'Role must be one of: therapist, client, admin', value: data.role });
        }
        // Optional fields validation
        if (data.organizationId !== undefined && typeof data.organizationId !== 'number') {
            errors.push({ field: 'organizationId', message: 'Organization ID must be a number', value: data.organizationId });
        }
        if (data.isActive !== undefined && typeof data.isActive !== 'boolean') {
            errors.push({ field: 'isActive', message: 'isActive must be a boolean', value: data.isActive });
        }
        this.logValidationResult('User', errors, context);
        return {
            isValid: errors.length === 0,
            errors
        };
    }
    /**
     * Validate TherapistProfile data
     */
    validateTherapistProfile(data, context) {
        const errors = [];
        // Required fields
        if (!data.userId || typeof data.userId !== 'number') {
            errors.push({ field: 'userId', message: 'User ID is required and must be a number', value: data.userId });
        }
        // Optional fields validation
        if (data.licenseNumber !== undefined && typeof data.licenseNumber !== 'string') {
            errors.push({ field: 'licenseNumber', message: 'License number must be a string', value: data.licenseNumber });
        }
        if (data.licenseState !== undefined && typeof data.licenseState !== 'string') {
            errors.push({ field: 'licenseState', message: 'License state must be a string', value: data.licenseState });
        }
        if (data.licenseExpiration !== undefined && !(data.licenseExpiration instanceof Date)) {
            errors.push({ field: 'licenseExpiration', message: 'License expiration must be a valid date', value: data.licenseExpiration });
        }
        if (data.npi !== undefined && typeof data.npi !== 'string') {
            errors.push({ field: 'npi', message: 'NPI must be a string', value: data.npi });
        }
        if (data.clinicalSpecialties !== undefined && !Array.isArray(data.clinicalSpecialties)) {
            errors.push({ field: 'clinicalSpecialties', message: 'Clinical specialties must be an array', value: data.clinicalSpecialties });
        }
        if (data.therapeuticModalities !== undefined && !Array.isArray(data.therapeuticModalities)) {
            errors.push({ field: 'therapeuticModalities', message: 'Therapeutic modalities must be an array', value: data.therapeuticModalities });
        }
        if (data.languagesSpoken !== undefined && !Array.isArray(data.languagesSpoken)) {
            errors.push({ field: 'languagesSpoken', message: 'Languages spoken must be an array', value: data.languagesSpoken });
        }
        if (data.sessionLengthsOffered !== undefined && !Array.isArray(data.sessionLengthsOffered)) {
            errors.push({ field: 'sessionLengthsOffered', message: 'Session lengths must be an array', value: data.sessionLengthsOffered });
        }
        else if (Array.isArray(data.sessionLengthsOffered)) {
            for (const length of data.sessionLengthsOffered) {
                if (typeof length !== 'number' || length <= 0) {
                    errors.push({ field: 'sessionLengthsOffered', message: 'Session lengths must be positive numbers', value: length });
                    break;
                }
            }
        }
        if (data.acceptedInsurances !== undefined && !Array.isArray(data.acceptedInsurances)) {
            errors.push({ field: 'acceptedInsurances', message: 'Accepted insurances must be an array', value: data.acceptedInsurances });
        }
        if (data.yearsOfExperience !== undefined && (typeof data.yearsOfExperience !== 'number' || data.yearsOfExperience < 0)) {
            errors.push({ field: 'yearsOfExperience', message: 'Years of experience must be a non-negative number', value: data.yearsOfExperience });
        }
        if (data.acceptingNewClients !== undefined && typeof data.acceptingNewClients !== 'boolean') {
            errors.push({ field: 'acceptingNewClients', message: 'acceptingNewClients must be a boolean', value: data.acceptingNewClients });
        }
        if (data.timezone !== undefined && typeof data.timezone !== 'string') {
            errors.push({ field: 'timezone', message: 'Timezone must be a string', value: data.timezone });
        }
        this.logValidationResult('TherapistProfile', errors, context);
        return {
            isValid: errors.length === 0,
            errors
        };
    }
    /**
     * Validate ClientProfile data
     */
    validateClientProfile(data, context) {
        const errors = [];
        // Required fields
        if (!data.userId || typeof data.userId !== 'number') {
            errors.push({ field: 'userId', message: 'User ID is required and must be a number', value: data.userId });
        }
        // Optional fields validation
        if (data.assignedTherapistId !== undefined && typeof data.assignedTherapistId !== 'number') {
            errors.push({ field: 'assignedTherapistId', message: 'Assigned therapist ID must be a number', value: data.assignedTherapistId });
        }
        if (data.safetyRiskLevel !== undefined && !['low', 'medium', 'high'].includes(data.safetyRiskLevel)) {
            errors.push({ field: 'safetyRiskLevel', message: 'Safety risk level must be one of: low, medium, high', value: data.safetyRiskLevel });
        }
        if (data.insuranceProvider !== undefined && typeof data.insuranceProvider !== 'string') {
            errors.push({ field: 'insuranceProvider', message: 'Insurance provider must be a string', value: data.insuranceProvider });
        }
        if (data.insurancePolicyNumber !== undefined && typeof data.insurancePolicyNumber !== 'string') {
            errors.push({ field: 'insurancePolicyNumber', message: 'Insurance policy number must be a string', value: data.insurancePolicyNumber });
        }
        if (data.preferredSessionLength !== undefined && (typeof data.preferredSessionLength !== 'number' || data.preferredSessionLength <= 0)) {
            errors.push({ field: 'preferredSessionLength', message: 'Preferred session length must be a positive number', value: data.preferredSessionLength });
        }
        if (data.preferredTherapyType !== undefined && typeof data.preferredTherapyType !== 'string') {
            errors.push({ field: 'preferredTherapyType', message: 'Preferred therapy type must be a string', value: data.preferredTherapyType });
        }
        this.logValidationResult('ClientProfile', errors, context);
        return {
            isValid: errors.length === 0,
            errors
        };
    }
    /**
     * Validate Appointment data
     */
    validateAppointment(data, context) {
        const errors = [];
        // Required fields
        if (!data.therapistId || typeof data.therapistId !== 'number') {
            errors.push({ field: 'therapistId', message: 'Therapist ID is required and must be a number', value: data.therapistId });
        }
        if (!data.startTime || !(data.startTime instanceof Date)) {
            errors.push({ field: 'startTime', message: 'Start time is required and must be a valid date', value: data.startTime });
        }
        if (!data.endTime || !(data.endTime instanceof Date)) {
            errors.push({ field: 'endTime', message: 'End time is required and must be a valid date', value: data.endTime });
        }
        // Validate time range
        if (data.startTime instanceof Date && data.endTime instanceof Date) {
            if (data.startTime >= data.endTime) {
                errors.push({ field: 'endTime', message: 'End time must be after start time', value: data.endTime });
            }
            // Check for reasonable duration (between 15 minutes and 8 hours)
            const durationMs = data.endTime.getTime() - data.startTime.getTime();
            const durationMinutes = durationMs / (1000 * 60);
            if (durationMinutes < 15 || durationMinutes > 480) {
                errors.push({ field: 'duration', message: 'Appointment duration must be between 15 minutes and 8 hours', value: durationMinutes });
            }
        }
        if (!data.type || !['individual', 'couples', 'family', 'group'].includes(data.type)) {
            errors.push({ field: 'type', message: 'Type must be one of: individual, couples, family, group', value: data.type });
        }
        // Optional fields validation
        if (data.clientId !== undefined && typeof data.clientId !== 'number') {
            errors.push({ field: 'clientId', message: 'Client ID must be a number', value: data.clientId });
        }
        if (data.organizationId !== undefined && typeof data.organizationId !== 'number') {
            errors.push({ field: 'organizationId', message: 'Organization ID must be a number', value: data.organizationId });
        }
        if (data.status !== undefined && !['scheduled', 'confirmed', 'completed', 'cancelled', 'no-show'].includes(data.status)) {
            errors.push({ field: 'status', message: 'Status must be one of: scheduled, confirmed, completed, cancelled, no-show', value: data.status });
        }
        if (data.notes !== undefined && typeof data.notes !== 'string') {
            errors.push({ field: 'notes', message: 'Notes must be a string', value: data.notes });
        }
        this.logValidationResult('Appointment', errors, context);
        return {
            isValid: errors.length === 0,
            errors
        };
    }
    /**
     * Validate ClinicalNote data
     */
    validateClinicalNote(data, context) {
        const errors = [];
        // Required fields
        if (!data.therapistId || typeof data.therapistId !== 'number') {
            errors.push({ field: 'therapistId', message: 'Therapist ID is required and must be a number', value: data.therapistId });
        }
        if (!data.noteType || !['SOAP', 'DAP', 'progress_note'].includes(data.noteType)) {
            errors.push({ field: 'noteType', message: 'Note type must be one of: SOAP, DAP, progress_note', value: data.noteType });
        }
        // Optional fields validation
        if (data.appointmentId !== undefined && typeof data.appointmentId !== 'number') {
            errors.push({ field: 'appointmentId', message: 'Appointment ID must be a number', value: data.appointmentId });
        }
        if (data.clientId !== undefined && typeof data.clientId !== 'number') {
            errors.push({ field: 'clientId', message: 'Client ID must be a number', value: data.clientId });
        }
        if (data.organizationId !== undefined && typeof data.organizationId !== 'number') {
            errors.push({ field: 'organizationId', message: 'Organization ID must be a number', value: data.organizationId });
        }
        if (data.subjective !== undefined && typeof data.subjective !== 'string') {
            errors.push({ field: 'subjective', message: 'Subjective must be a string', value: data.subjective });
        }
        if (data.objective !== undefined && typeof data.objective !== 'string') {
            errors.push({ field: 'objective', message: 'Objective must be a string', value: data.objective });
        }
        if (data.assessment !== undefined && typeof data.assessment !== 'string') {
            errors.push({ field: 'assessment', message: 'Assessment must be a string', value: data.assessment });
        }
        if (data.plan !== undefined && typeof data.plan !== 'string') {
            errors.push({ field: 'plan', message: 'Plan must be a string', value: data.plan });
        }
        if (data.diagnoses !== undefined && !Array.isArray(data.diagnoses)) {
            errors.push({ field: 'diagnoses', message: 'Diagnoses must be an array', value: data.diagnoses });
        }
        if (data.isSigned !== undefined && typeof data.isSigned !== 'boolean') {
            errors.push({ field: 'isSigned', message: 'isSigned must be a boolean', value: data.isSigned });
        }
        // Validate signed state consistency
        if (data.isSigned === true && !data.signedAt) {
            errors.push({ field: 'signedAt', message: 'signedAt is required when note is signed', value: data.signedAt });
        }
        if (data.signedAt !== undefined && !(data.signedAt instanceof Date)) {
            errors.push({ field: 'signedAt', message: 'signedAt must be a valid date', value: data.signedAt });
        }
        if (data.signedBy !== undefined && typeof data.signedBy !== 'number') {
            errors.push({ field: 'signedBy', message: 'signedBy must be a number', value: data.signedBy });
        }
        this.logValidationResult('ClinicalNote', errors, context);
        return {
            isValid: errors.length === 0,
            errors
        };
    }
    /**
     * Validate Organization data
     */
    validateOrganization(data, context) {
        const errors = [];
        // Required fields
        if (!data.name || typeof data.name !== 'string') {
            errors.push({ field: 'name', message: 'Organization name is required and must be a string', value: data.name });
        }
        if (!data.slug || typeof data.slug !== 'string') {
            errors.push({ field: 'slug', message: 'Organization slug is required and must be a string', value: data.slug });
        }
        else if (!/^[a-z0-9-]+$/.test(data.slug)) {
            errors.push({ field: 'slug', message: 'Slug must contain only lowercase letters, numbers, and hyphens', value: data.slug });
        }
        // Optional fields validation
        if (data.email !== undefined && !this.isValidEmail(data.email)) {
            errors.push({ field: 'email', message: 'Email format is invalid', value: data.email });
        }
        if (data.phone !== undefined && typeof data.phone !== 'string') {
            errors.push({ field: 'phone', message: 'Phone must be a string', value: data.phone });
        }
        if (data.timezone !== undefined && typeof data.timezone !== 'string') {
            errors.push({ field: 'timezone', message: 'Timezone must be a string', value: data.timezone });
        }
        if (data.isActive !== undefined && typeof data.isActive !== 'boolean') {
            errors.push({ field: 'isActive', message: 'isActive must be a boolean', value: data.isActive });
        }
        this.logValidationResult('Organization', errors, context);
        return {
            isValid: errors.length === 0,
            errors
        };
    }
    /**
     * Check schema compliance for a model
     */
    async checkSchemaCompliance(model, data, context) {
        const invalidFields = [];
        const constraintViolations = [];
        const missingFields = [];
        try {
            // Validate based on model type
            let validationResult;
            switch (model) {
                case 'User':
                    validationResult = this.validateUser(data, context);
                    break;
                case 'TherapistProfile':
                    validationResult = this.validateTherapistProfile(data, context);
                    break;
                case 'ClientProfile':
                    validationResult = this.validateClientProfile(data, context);
                    break;
                case 'Appointment':
                    validationResult = this.validateAppointment(data, context);
                    break;
                case 'ClinicalNote':
                    validationResult = this.validateClinicalNote(data, context);
                    break;
                case 'Organization':
                    validationResult = this.validateOrganization(data, context);
                    break;
                default:
                    return {
                        isCompliant: false,
                        missingFields: [],
                        invalidFields: [{ field: 'model', message: `Unknown model: ${model}` }],
                        constraintViolations: []
                    };
            }
            invalidFields.push(...validationResult.errors);
            // Check for unique constraints
            if (model === 'User' && data.email) {
                const existing = await prisma_service_1.default.user.findUnique({ where: { email: data.email } });
                if (existing) {
                    constraintViolations.push({
                        field: 'email',
                        message: 'Email must be unique',
                        value: data.email
                    });
                }
            }
            if (model === 'Organization' && data.name) {
                const existing = await prisma_service_1.default.organization.findUnique({ where: { name: data.name } });
                if (existing) {
                    constraintViolations.push({
                        field: 'name',
                        message: 'Organization name must be unique',
                        value: data.name
                    });
                }
            }
            if (model === 'Organization' && data.slug) {
                const existing = await prisma_service_1.default.organization.findUnique({ where: { slug: data.slug } });
                if (existing) {
                    constraintViolations.push({
                        field: 'slug',
                        message: 'Organization slug must be unique',
                        value: data.slug
                    });
                }
            }
            const isCompliant = invalidFields.length === 0 && constraintViolations.length === 0;
            this.logger.info(`Schema compliance check for ${model}: ${isCompliant ? 'PASSED' : 'FAILED'}`, {
                ...context,
                operation: 'schema_compliance_check',
                model,
                isCompliant,
                invalidFieldCount: invalidFields.length,
                constraintViolationCount: constraintViolations.length
            });
            return {
                isCompliant,
                missingFields,
                invalidFields,
                constraintViolations
            };
        }
        catch (error) {
            this.logger.error(`Error checking schema compliance for ${model}`, { ...context, operation: 'schema_compliance_check', model }, error);
            return {
                isCompliant: false,
                missingFields: [],
                invalidFields: [{ field: 'error', message: `Failed to check schema compliance: ${error}` }],
                constraintViolations: []
            };
        }
    }
    /**
     * Check data integrity across models
     */
    async checkDataIntegrity(context) {
        var _a, _b;
        const orphanedRecords = [];
        const referentialIntegrityViolations = [];
        const duplicateRecords = [];
        try {
            // Check for orphaned TherapistProfiles
            const orphanedTherapists = await prisma_service_1.default.therapistProfile.findMany({
                where: {
                    user: {
                        role: { not: 'therapist' }
                    }
                },
                select: { id: true }
            });
            if (orphanedTherapists.length > 0) {
                orphanedRecords.push({
                    model: 'TherapistProfile',
                    count: orphanedTherapists.length,
                    examples: orphanedTherapists.slice(0, 3)
                });
            }
            // Check for orphaned ClientProfiles
            const orphanedClients = await prisma_service_1.default.clientProfile.findMany({
                where: {
                    user: {
                        role: { not: 'client' }
                    }
                },
                select: { id: true }
            });
            if (orphanedClients.length > 0) {
                orphanedRecords.push({
                    model: 'ClientProfile',
                    count: orphanedClients.length,
                    examples: orphanedClients.slice(0, 3)
                });
            }
            // Check for appointments with invalid therapist references
            const invalidAppointments = await prisma_service_1.default.appointment.findMany({
                where: {
                    therapist: {
                        role: { not: 'therapist' }
                    }
                },
                select: { id: true, therapistId: true }
            });
            if (invalidAppointments.length > 0) {
                referentialIntegrityViolations.push({
                    field: 'therapistId',
                    message: `Found ${invalidAppointments.length} appointments with non-therapist users`,
                    value: (_a = invalidAppointments[0]) === null || _a === void 0 ? void 0 : _a.therapistId
                });
            }
            // Check for clinical notes with invalid therapist references
            const invalidNotes = await prisma_service_1.default.clinicalNote.findMany({
                where: {
                    therapist: {
                        role: { not: 'therapist' }
                    }
                },
                select: { id: true, therapistId: true }
            });
            if (invalidNotes.length > 0) {
                referentialIntegrityViolations.push({
                    field: 'therapistId',
                    message: `Found ${invalidNotes.length} clinical notes with non-therapist users`,
                    value: (_b = invalidNotes[0]) === null || _b === void 0 ? void 0 : _b.therapistId
                });
            }
            const isIntegral = orphanedRecords.length === 0 && referentialIntegrityViolations.length === 0;
            this.logger.info(`Data integrity check: ${isIntegral ? 'PASSED' : 'FAILED'}`, {
                ...context,
                operation: 'data_integrity_check',
                isIntegral,
                orphanedRecordCount: orphanedRecords.length,
                referentialViolationCount: referentialIntegrityViolations.length
            });
            return {
                isIntegral,
                orphanedRecords,
                referentialIntegrityViolations,
                duplicateRecords
            };
        }
        catch (error) {
            this.logger.error('Error checking data integrity', { ...context, operation: 'data_integrity_check' }, error);
            return {
                isIntegral: false,
                orphanedRecords: [],
                referentialIntegrityViolations: [
                    { field: 'error', message: `Failed to check data integrity: ${error}` }
                ],
                duplicateRecords: []
            };
        }
    }
    /**
     * Helper: Validate email format
     */
    isValidEmail(email) {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        return emailRegex.test(email);
    }
    /**
     * Helper: Log validation result
     */
    logValidationResult(model, errors, context) {
        if (errors.length === 0) {
            this.logger.debug(`Validation passed for ${model}`, { ...context, operation: 'validation', model, isValid: true });
        }
        else {
            this.logger.warn(`Validation failed for ${model}: ${errors.length} error(s)`, {
                ...context,
                operation: 'validation',
                model,
                isValid: false,
                errorCount: errors.length,
                errors: errors.map(e => `${e.field}: ${e.message}`)
            });
        }
    }
}
exports.DataValidationService = DataValidationService;
/**
 * Singleton instance
 */
let dataValidationService;
/**
 * Get or create singleton instance
 */
function getDataValidationService() {
    if (!dataValidationService) {
        dataValidationService = new DataValidationService();
    }
    return dataValidationService;
}
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiZGF0YS12YWxpZGF0aW9uLXNlcnZpY2UuanMiLCJzb3VyY2VSb290IjoiIiwic291cmNlcyI6WyJkYXRhLXZhbGlkYXRpb24tc2VydmljZS50cyJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiOzs7Ozs7QUE2cEJBLDREQUtDO0FBbHFCRCw2Q0FBc0Q7QUFDdEQsc0VBQXNDO0FBZ0R0Qzs7O0dBR0c7QUFDSCxNQUFhLHFCQUFxQjtJQUdoQztRQUNFLElBQUksQ0FBQyxNQUFNLEdBQUcsSUFBSSxlQUFNLENBQUMsdUJBQXVCLENBQUMsQ0FBQztJQUNwRCxDQUFDO0lBRUQ7O09BRUc7SUFDSCxZQUFZLENBQUMsSUFBUyxFQUFFLE9BQW9CO1FBQzFDLE1BQU0sTUFBTSxHQUFzQixFQUFFLENBQUM7UUFFckMsa0JBQWtCO1FBQ2xCLElBQUksQ0FBQyxJQUFJLENBQUMsS0FBSyxJQUFJLE9BQU8sSUFBSSxDQUFDLEtBQUssS0FBSyxRQUFRLEVBQUUsQ0FBQztZQUNsRCxNQUFNLENBQUMsSUFBSSxDQUFDLEVBQUUsS0FBSyxFQUFFLE9BQU8sRUFBRSxPQUFPLEVBQUUsd0NBQXdDLEVBQUUsS0FBSyxFQUFFLElBQUksQ0FBQyxLQUFLLEVBQUUsQ0FBQyxDQUFDO1FBQ3hHLENBQUM7YUFBTSxJQUFJLENBQUMsSUFBSSxDQUFDLFlBQVksQ0FBQyxJQUFJLENBQUMsS0FBSyxDQUFDLEVBQUUsQ0FBQztZQUMxQyxNQUFNLENBQUMsSUFBSSxDQUFDLEVBQUUsS0FBSyxFQUFFLE9BQU8sRUFBRSxPQUFPLEVBQUUseUJBQXlCLEVBQUUsS0FBSyxFQUFFLElBQUksQ0FBQyxLQUFLLEVBQUUsQ0FBQyxDQUFDO1FBQ3pGLENBQUM7UUFFRCxJQUFJLENBQUMsSUFBSSxDQUFDLFNBQVMsSUFBSSxPQUFPLElBQUksQ0FBQyxTQUFTLEtBQUssUUFBUSxFQUFFLENBQUM7WUFDMUQsTUFBTSxDQUFDLElBQUksQ0FBQyxFQUFFLEtBQUssRUFBRSxXQUFXLEVBQUUsT0FBTyxFQUFFLDZDQUE2QyxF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TSxDQUFDLE1BQU07Z0JBQ3pCLE1BQU0sRUFBRSxNQUFNLENBQUMsR0FBRyxDQUFDLENBQUMsQ0FBQyxFQUFFLENBQUMsR0FBRyxDQUFDLENBQUMsS0FBSyxLQUFLLENBQUMsQ0FBQyxPQUFPLEVBQUUsQ0FBQzthQUNwRCxDQUNGLENBQUM7UUFDSixDQUFDO0lBQ0gsQ0FBQztDQUNGO0FBOWxCRCxzREE4bEJDO0FBRUQ7O0dBRUc7QUFDSCxJQUFJLHFCQUE0QyxDQUFDO0FBRWpEOztHQUVHO0FBQ0gsU0FBZ0Isd0JBQXdCO0lBQ3RDLElBQUksQ0FBQyxxQkFBcUIsRUFBRSxDQUFDO1FBQzNCLHFCQUFxQixHQUFHLElBQUkscUJBQXFCLEVBQUUsQ0FBQztJQUN0RCxDQUFDO0lBQ0QsT0FBTyxxQkFBcUIsQ0FBQztBQUMvQixDQUFDIiwic291cmNlc0NvbnRlbnQiOlsiaW1wb3J0IHsgTG9nZ2VyLCBMb2dDb250ZXh0IH0gZnJvbSAnLi4vc2hhcmVkL2xvZ2dlcic7XG5pbXBvcnQgcHJpc21hIGZyb20gJy4vcHJpc21hLXNlcnZpY2UnO1xuXG4vKipcbiAqIFZhbGlkYXRpb24gZXJyb3IgZGV0YWlsc1xuICovXG5leHBvcnQgaW50ZXJmYWNlIFZhbGlkYXRpb25FcnJvciB7XG4gIGZpZWxkOiBzdHJpbmc7XG4gIG1lc3NhZ2U6IHN0cmluZztcbiAgdmFsdWU/OiBhbnk7XG59XG5cbi8qKlxuICogVmFsaWRhdGlvbiByZXN1bHRcbiAqL1xuZXhwb3J0IGludGVyZmFjZSBWYWxpZGF0aW9uUmVzdWx0IHtcbiAgaXNWYWxpZDogYm9vbGVhbjtcbiAgZXJyb3JzOiBWYWxpZGF0aW9uRXJyb3JbXTtcbiAgd2FybmluZ3M/OiBzdHJpbmdbXTtcbn1cblxuLyoqXG4gKiBTY2hlbWEgY29tcGxpYW5jZSBjaGVjayByZXN1bHRcbiAqL1xuZXhwb3J0IGludGVyZmFjZSBTY2hlbWFDb21wbGlhbmNlUmVzdWx0IHtcbiAgaXNDb21wbGlhbnQ6IGJvb2xlYW47XG4gIG1pc3NpbmdGaWVsZHM6IHN0cmluZ1tdO1xuICBpbnZhbGlkRmllbGRzOiBWYWxpZGF0aW9uRXJyb3JbXTtcbiAgY29uc3RyYWludFZpb2xhdGlvbnM6IFZhbGlkYXRpb25FcnJvcltdO1xufVxuXG4vKipcbiAqIERhdGEgaW50ZWdyaXR5IGNoZWNrIHJlc3VsdFxuICovXG5leHBvcnQgaW50ZXJmYWNlIERhdGFJbnRlZ3JpdHlDaGVja1Jlc3VsdCB7XG4gIGlzSW50ZWdyYWw6IGJvb2xlYW47XG4gIG9ycGhhbmVkUmVjb3Jkczoge1xuICAgIG1vZGVsOiBzdHJpbmc7XG4gICAgY291bnQ6IG51bWJlcjtcbiAgICBleGFtcGxlcz86IGFueVtdO1xuICB9W107XG4gIHJlZmVyZW50aWFsSW50ZWdyaXR5VmlvbGF0aW9uczogVmFsaWRhdGlvbkVycm9yW107XG4gIGR1cGxpY2F0ZVJlY29yZHM6IHtcbiAgICBtb2RlbDogc3RyaW5nO1xuICAgIGZpZWxkOiBzdHJpbmc7XG4gICAgY291bnQ6IG51bWJlcjtcbiAgfVtdO1xufVxuXG4vKipcbiAqIERhdGEgVmFsaWRhdGlvbiBTZXJ2aWNlIGZvciBiZWRyb2NraGVhbHRoIHNjaGVtYVxuICogUHJvdmlkZXMgc2NoZW1hIGNvbXBsaWFuY2UgdmFsaWRhdGlvbiBhbmQgZGF0YSBpbnRlZ3JpdHkgY2hlY2tzXG4gKi9cbmV4cG9ydCBjbGFzcyBEYXRhVmFsaWRhdGlvblNlcnZpY2Uge1xuICBwcml2YXRlIGxvZ2dlcjogTG9nZ2VyO1xuXG4gIGNvbnN0cnVjdG9yKCkge1xuICAgIHRoaXMubG9nZ2VyID0gbmV3IExvZ2dlcignRGF0YVZhbGlkYXRpb25TZXJ2aWNlJyk7XG4gIH1cblxuICAvKipcbiAgICogVmFsaWRhdGUgVXNlciBkYXRhXG4gICAqL1xuICB2YWxpZGF0ZVVzZXIoZGF0YTogYW55LCBjb250ZXh0PzogTG9nQ29udGV4dCk6IFZhbGlkYXRpb25SZXN1bHQge1xuICAgIGNvbnN0IGVycm9yczogVmFsaWRhdGlvbkVycm9yW10gPSBbXTtcblxuICAgIC8vIFJlcXVpcmVkIGZpZWxkc1xuICAgIGlmICghZGF0YS5lbWFpbCB8fCB0eXBlb2YgZGF0YS5lbWFpbCAhPT0gJ3N0cmluZycpIHtcbiAgICAgIGVycm9ycy5wdXNoKHsgZmllbGQ6ICdlbWFpbCcsIG1lc3NhZ2U6ICdFbWFpbCBpcyByZXF1aXJlZCBhbmQgbXVzdCBiZSBhIHN0cmluZycsIHZhbHVlOiBkYXRhLmVtYWlsIH0pO1xuICAgIH0gZWxzZSBpZiAoIXRoaXMuaXNWYWxpZEVtYWlsKGRhdGEuZW1haWwpKSB7XG4gICAgICBlcnJvcnMucHVzaCh7IGZpZWxkOiAnZW1haWwnLCBtZXNzYWdlOiAnRW1haWwgZm9ybWF0IGlzIGludmFsaWQnLCB2YWx1ZTogZGF0YS5lbWFpbCB9KTtcbiAgICB9XG5cbiAgICBpZiAoIWRhdGEuZmlyc3ROYW1lIHx8IHR5cGVvZiBkYXRhLmZpcnN0TmFtZSAhPT0gJ3N0cmluZycpIHtcbiAgICAgIGVycm9ycy5wdXNoKHsgZmllbGQ6ICdmaXJzdE5hbWUnLCBtZXNzYWdlOiAnRmlyc3QgbmFtZSBpcyByZXF1aXJlZCBhbmQgbXVzdCBiZSBhIHN0cmluZycsIHZhbHVlOiBkYXRhLmZpcnN0TmFtZSB9KTtcbiAgICB9XG5cbiAgICBpZiAoIWRhdGEubGFzdE5hbWUgfHwgdHlwZW9mIGRhdGEubGFzdE5hbWUgIT09ICdzdHJpbmcnKSB7XG4gICAgICBlcnJvcnMucHVzaCh7IGZpZWxkOiAnbGFzdE5hbWUnLCBtZXNzYWdlOiAnTGFzdCBuYW1lIGlzIHJlcXVpcmVkIGFuZCBtdXN0IGJlIGEgc3RyaW5nJywgdmFsdWU6IGRhdGEubGFzdE5hbWUgfSk7XG4gICAgfVxuXG4gICAgaWYgKCFkYXRhLnJvbGUgfHwgIVsndGhlcmFwaXN0JywgJ2NsaWVudCcsICdhZG1pbiddLmluY2x1ZGVzKGRhdGEucm9sZSkpIHtcbiAgICAgIGVycm9ycy5wdXNoKHsgZmllbGQ6ICdyb2xlJywgbWVzc2FnZTogJ1JvbGUgbXVzdCBiZSBvbmUgb2Y6IHRoZXJhcGlzdCwgY2xpZW50LCBhZG1pbicsIHZhbHVlOiBkYXRhLnJvbGUgfSk7XG4gICAgfVxuXG4gICAgLy8gT3B0aW9uYWwgZmllbGRzIHZhbGlkYXRpb25cbiAgICBpZiAoZGF0YS5vcmdhbml6YXRpb25JZCAhPT0gdW5kZWZpbmVkICYmIHR5cGVvZiBkYXRhLm9yZ2FuaXphdGlvbklkICE9PSAnbnVtYmVyJykge1xuICAgICAgZXJyb3JzLnB1c2goeyBmaWVsZDogJ29yZ2FuaXphdGlvbklkJywgbWVzc2FnZTogJ09yZ2FuaXphdGlvbiBJRCBtdXN0IGJlIGEgbnVtYmVyJywgdmFsdWU6IGRhdGEub3JnYW5pemF0aW9uSWQgfSk7XG4gICAgfVxuXG4gICAgaWYgKGRhdGEuaXNBY3RpdmUgIT09IHVuZGVmaW5lZCAmJiB0eXBlb2YgZGF0YS5pc0FjdGl2ZSAhPT0gJ2Jvb2xlYW4nKSB7XG4gICAgICBlcnJvcnMucHVzaCh7IGZpZWxkOiAnaXNBY3RpdmUnLCBtZXNzYWdlOiAnaXNBY3RpdmUgbXVzdCBiZSBhIGJvb2xlYW4nLCB2YWx1ZTogZGF0YS5pc0FjdGl2ZSB9KTtcbiAgICB9XG5cbiAgICB0aGlzLmxvZ1ZhbGlkYXRpb25SZXN1bHQoJ1VzZXInLCBlcnJvcnMsIGNvbnRleHQpO1xuXG4gICAgcmV0dXJuIHtcbiAgICAgIGlzVmFsaWQ6IGVycm9ycy5sZW5ndGggPT09IDAsXG4gICAgICBlcnJvcnNcbiAgICB9O1xuICB9XG5cbiAgLyoqXG4gICAqIFZhbGlkYXRlIFRoZXJhcGlzdFByb2ZpbGUgZGF0YVxuICAgKi9cbiAgdmFsaWRhdGVUaGVyYXBpc3RQcm9maWxlKGRhdGE6IGFueSwgY29udGV4dD86IExvZ0NvbnRleHQpOiBWYWxpZGF0aW9uUmVzdWx0IHtcbiAgICBjb25zdCBlcnJvcnM6IFZhbGlkYXRpb25FcnJvcltdID0gW107XG5cbiAgICAvLyBSZXF1aXJlZCBmaWVsZHNcbiAgICBpZiAoIWRhdGEudXNlcklkIHx8IHR5cGVvZiBkYXRhLnVzZXJJZCAhPT0gJ251bWJlcicpIHtcbiAgICAgIGVycm9ycy5wdXNoKHsgZmllbGQ6ICd1c2VySWQnLCBtZXNzYWdlOiAnVXNlciBJRCBpcyByZXF1aXJlZCBhbmQgbXVzdCBiZSBhIG51bWJlcicsIHZhbHVlOiBkYXRhLnVzZXJJZCB9KTtcbiAgICB9XG5cbiAgICAvLyBPcHRpb25hbCBmaWVsZHMgdmFsaWRhdGlvblxuICAgIGlmIChkYXRhLmxpY2Vuc2VOdW1iZXIgIT09IHVuZGVmaW5lZCAmJiB0eXBlb2YgZGF0YS5saWNlbnNlTnVtYmVyICE9PSAnc3RyaW5nJykge1xuICAgICAgZXJyb3JzLnB1c2goeyBmaWVsZDogJ2xpY2Vuc2VOdW1iZXInLCBtZXNzYWdlOiAnTGljZW5zZSBudW1iZXIgbXVzdCBiZSBhIHN0cmluZycsIHZhbHVlOiBkYXRhLmxpY2Vuc2VOdW1iZXIgfSk7XG4gICAgfVxuXG4gICAgaWYgKGRhdGEubGljZW5zZVN0YXRlICE9PSB1bmRlZmluZWQgJiYgdHlwZW9mIGRhdGEubGljZW5zZVN0YXRlICE9PSAnc3RyaW5nJykge1xuICAgICAgZXJyb3JzLnB1c2goeyBmaWVsZDogJ2xpY2Vuc2VTdGF0ZScsIG1lc3NhZ2U6ICdMaWNlbnNlIHN0YXRlIG11c3QgYmUgYSBzdHJpbmcnLCB2YWx1ZTogZGF0YS5saWNlbnNlU3RhdGUgfSk7XG4gICAgfVxuXG4gICAgaWYgKGRhdGEubGljZW5zZUV4cGlyYXRpb24gIT09IHVuZGVmaW5lZCAmJiAhKGRhdGEubGljZW5zZUV4cGlyYXRpb24gaW5zdGFuY2VvZiBEYXRlKSkge1xuICAgICAgZXJyb3JzLnB1c2goeyBmaWVsZDogJ2xpY2Vuc2VFeHBpcmF0aW9uJywgbWVzc2FnZTogJ0xpY2Vuc2UgZXhwaXJhdGlvbiBtdXN0IGJlIGEgdmFsaWQgZGF0ZScsIHZhbHVlOiBkYXRhLmxpY2Vuc2VFeHBpcmF0aW9uIH0pO1xuICAgIH1cblxuICAgIGlmIChkYXRhLm5waSAhPT0gdW5kZWZpbmVkICYmIHR5cGVvZiBkYXRhLm5waSAhPT0gJ3N0cmluZycpIHtcbiAgICAgIGVycm9ycy5wdXNoKHsgZmllbGQ6ICducGknLCBtZXNzYWdlOiAnTlBJIG11c3QgYmUgYSBzdHJpbmcnLCB2YWx1ZTogZGF0YS5ucGkgfSk7XG4gICAgfVxuXG4gICAgaWYgKGRhdGEuY2xpbmljYWxTcGVjaWFsdGllcyAhPT0gdW5kZWZpbmVkICYmICFBcnJheS5pc0FycmF5KGRhdGEuY2xpbmljYWxTcGVjaWFsdGllcykpIHtcbiAgICAgIGVycm9ycy5wdXNoKHsgZmllbGQ6ICdjbGluaWNhbFNwZWNpYWx0aWVzJywgbWVzc2FnZTogJ0NsaW5pY2FsIHNwZWNpYWx0aWVzIG11c3QgYmUgYW4gYXJyYXknLCB2YWx1ZTogZGF0YS5jbGluaWNhbFNwZWNpYWx0aWVzIH0pO1xuICAgIH1cblxuICAgIGlmIChkYXRhLnRoZXJhcGV1dGljTW9kYWxpdGllcyAhPT0gdW5kZWZpbmVkICYmICFBcnJheS5pc0FycmF5KGRhdGEudGhlcmFwZXV0aWNNb2RhbGl0aWVzKSkge1xuICAgICAgZXJyb3JzLnB1c2goeyBmaWVsZDogJ3RoZXJhcGV1dGljTW9kYWxpdGllcycsIG1lc3NhZ2U6ICdUaGVyYXBldXRpYyBtb2RhbGl0aWVzIG11c3QgYmUgYW4gYXJyYXknLCB2YWx1ZTogZGF0YS50aGVyYXBldXRpY01vZGFsaXRpZXMgfSk7XG4gICAgfVxuXG4gICAgaWYgKGRhdGEubGFuZ3VhZ2VzU3Bva2VuICE9PSB1bmRlZmluZWQgJiYgIUFycmF5LmlzQXJyYXkoZGF0YS5sYW5ndWFnZXNTcG9rZW4pKSB7XG4gICAgICBlcnJvcnMucHVzaCh7IGZpZWxkOiAnbGFuZ3VhZ2VzU3Bva2VuJywgbWVzc2FnZTogJ0xhbmd1YWdlcyBzcG9rZW4gbXVzdCBiZSBhbiBhcnJheScsIHZhbHVlOiBkYXRhLmxhbmd1YWdlc1Nwb2tlbiB9KTtcbiAgICB9XG5cbiAgICBpZiAoZGF0YS5zZXNzaW9uTGVuZ3Roc09mZmVyZWQgIT09IHVuZGVmaW5lZCAmJiAhQXJyYXkuaXNBcnJheShkYXRhLnNlc3Npb25MZW5ndGhzT2ZmZXJlZCkpIHtcbiAgICAgIGVycm9ycy5wdXNoKHsgZmllbGQ6ICdzZXNzaW9uTGVuZ3Roc09mZmVyZWQnLCBtZXNzYWdlOiAnU2Vzc2lvbiBsZW5ndGhzIG11c3QgYmUgYW4gYXJyYXknLCB2YWx1ZTogZGF0YS5zZXNzaW9uTGVuZ3Roc09mZmVyZWQgfSk7XG4gICAgfSBlbHNlIGlmIChBcnJheS5pc0FycmF5KGRhdGEuc2Vzc2lvbkxlbmd0aHNPZmZlcmVkKSkge1xuICAgICAgZm9yIChjb25zdCBsZW5ndGggb2YgZGF0YS5zZXNzaW9uTGVuZ3Roc09mZmVyZWQpIHtcbiAgICAgICAgaWYgKHR5cGVvZiBsZW5ndGggIT09ICdudW1iZXInIHx8IGxlbmd0aCA8PSAwKSB7XG4gICAgICAgICAgZXJyb3JzLnB1c2goeyBmaWVsZDogJ3Nlc3Npb25MZW5ndGhzT2ZmZXJlZCcsIG1lc3NhZ2U6ICdTZXNzaW9uIGxlbmd0aHMgbXVzdCBiZSBwb3NpdGl2ZSBudW1iZXJzJywgdmFsdWU6IGxlbmd0aCB9KTtcbiAgICAgICAgICBicmVhaztcbiAgICAgICAgfVxuICAgICAgfVxuICAgIH1cblxuICAgIGlmIChkYXRhLmFjY2VwdGVkSW5zdXJhbmNlcyAhPT0gdW5kZWZpbmVkICYmICFBcnJheS5pc0FycmF5KGRhdGEuYWNjZXB0ZWRJbnN1cmFuY2VzKSkge1xuICAgICAgZXJyb3JzLnB1c2goeyBmaWVsZDogJ2FjY2VwdGVkSW5zdXJhbmNlcycsIG1lc3NhZ2U6ICdBY2NlcHRlZCBpbnN1cmFuY2VzIG11c3QgYmUgYW4gYXJyYXknLCB2YWx1ZTogZGF0YS5hY2NlcHRlZEluc3VyYW5jZXMgfSk7XG4gICAgfVxuXG4gICAgaWYgKGRhdGEueWVhcnNPZkV4cGVyaWVuY2UgIT09IHVuZGVmaW5lZCAmJiAodHlwZW9mIGRhdGEueWVhcnNPZkV4cGVyaWVuY2UgIT09ICdudW1iZXInIHx8IGRhdGEueWVhcnNPZkV4cGVyaWVuY2UgPCAwKSkge1xuICAgICAgZXJyb3JzLnB1c2goeyBmaWVsZDogJ3llYXJzT2ZFeHBlcmllbmNlJywgbWVzc2FnZTogJ1llYXJzIG9mIGV4cGVyaWVuY2UgbXVzdCBiZSBhIG5vbi1uZWdhdGl2ZSBudW1iZXInLCB2YWx1ZTogZGF0YS55ZWFyc09mRXhwZXJpZW5jZSB9KTtcbiAgICB9XG5cbiAgICBpZiAoZGF0YS5hY2NlcHRpbmdOZXdDbGllbnRzICE9PSB1bmRlZmluZWQgJiYgdHlwZW9mIGRhdGEuYWNjZXB0aW5nTmV3Q2xpZW50cyAhPT0gJ2Jvb2xlYW4nKSB7XG4gICAgICBlcnJvcnMucHVzaCh7IGZpZWxkOiAnYWNjZXB0aW5nTmV3Q2xpZW50cycsIG1lc3NhZ2U6ICdhY2NlcHRpbmdOZXdDbGllbnRzIG11c3QgYmUgYSBib29sZWFuJywgdmFsdWU6IGRhdGEuYWNjZXB0aW5nTmV3Q2xpZW50cyB9KTtcbiAgICB9XG5cbiAgICBpZiAoZGF0YS50aW1lem9uZSAhPT0gdW5kZWZpbmVkICYmIHR5cGVvZiBkYXRhLnRpbWV6b25lICE9PSAnc3RyaW5nJykge1xuICAgICAgZXJyb3JzLnB1c2goeyBmaWVsZDogJ3RpbWV6b25lJywgbWVzc2FnZTogJ1RpbWV6b25lIG11c3QgYmUgYSBzdHJpbmcnLCB2YWx1ZTogZGF0YS50aW1lem9uZSB9KTtcbiAgICB9XG5cbiAgICB0aGlzLmxvZ1ZhbGlkYXRpb25SZXN1bHQoJ1RoZXJhcGlzdFByb2ZpbGUnLCBlcnJvcnMsIGNvbnRleHQpO1xuXG4gICAgcmV0dXJuIHtcbiAgICAgIGlzVmFsaWQ6IGVycm9ycy5sZW5ndGggPT09IDAsXG4gICAgICBlcnJvcnNcbiAgICB9O1xuICB9XG5cbiAgLyoqXG4gICAqIFZhbGlkYXRlIENsaWVudFByb2ZpbGUgZGF0YVxuICAgKi9cbiAgdmFsaWRhdGVDbGllbnRQcm9maWxlKGRhdGE6IGFueSwgY29udGV4dD86IExvZ0NvbnRleHQpOiBWYWxpZGF0aW9uUmVzdWx0IHtcbiAgICBjb25zdCBlcnJvcnM6IFZhbGlkYXRpb25FcnJvcltdID0gW107XG5cbiAgICAvLyBSZXF1aXJlZCBmaWVsZHNcbiAgICBpZiAoIWRhdGEudXNlcklkIHx8IHR5cGVvZiBkYXRhLnVzZXJJZCAhPT0gJ251bWJlcicpIHtcbiAgICAgIGVycm9ycy5wdXNoKHsgZmllbGQ6ICd1c2VySWQnLCBtZXNzYWdlOiAnVXNlciBJRCBpcyByZXF1aXJlZCBhbmQgbXVzdCBiZSBhIG51bWJlcicsIHZhbHVlOiBkYXRhLnVzZXJJZCB9KTtcbiAgICB9XG5cbiAgICAvLyBPcHRpb25hbCBmaWVsZHMgdmFsaWRhdGlvblxuICAgIGlmIChkYXRhLmFzc2lnbmVkVGhlcmFwaXN0SWQgIT09IHVuZGVmaW5lZCAmJiB0eXBlb2YgZGF0YS5hc3NpZ25lZFRoZXJhcGlzdElkICE9PSAnbnVtYmVyJykge1xuICAgICAgZXJyb3JzLnB1c2goeyBmaWVsZDogJ2Fzc2lnbmVkVGhlcmFwaXN0SWQnLCBtZXNzYWdlOiAnQXNzaWduZWQgdGhlcmFwaXN0IElEIG11c3QgYmUgYSBudW1iZXInLCB2YWx1ZTogZGF0YS5hc3NpZ25lZFRoZXJhcGlzdElkIH0pO1xuICAgIH1cblxuICAgIGlmIChkYXRhLnNhZmV0eVJpc2tMZXZlbCAhPT0gdW5kZWZpbmVkICYmICFbJ2xvdycsICdtZWRpdW0nLCAnaGlnaCddLmluY2x1ZGVzKGRhdGEuc2FmZXR5Umlza0xldmVsKSkge1xuICAgICAgZXJyb3JzLnB1c2goeyBmaWVsZDogJ3NhZmV0eVJpc2tMZXZlbCcsIG1lc3NhZ2U6ICdTYWZldHkgcmlzayBsZXZlbCBtdXN0IGJlIG9uZSBvZjogbG93LCBtZWRpdW0sIGhpZ2gnLCB2YWx1ZTogZGF0YS5zYWZldHlSaXNrTGV2ZWwgfSk7XG4gICAgfVxuXG4gICAgaWYgKGRhdGEuaW5zdXJhbmNlUHJvdmlkZXIgIT09IHVuZGVmaW5lZCAmJiB0eXBlb2YgZGF0YS5pbnN1cmFuY2VQcm92aWRlciAhPT0gJ3N0cmluZycpIHtcbiAgICAgIGVycm9ycy5wdXNoKHsgZmllbGQ6ICdpbnN1cmFuY2VQcm92aWRlcicsIG1lc3NhZ2U6ICdJbnN1cmFuY2UgcHJvdmlkZXIgbXVzdCBiZSBhIHN0cmluZycsIHZhbHVlOiBkYXRhLmluc3VyYW5jZVByb3ZpZGVyIH0pO1xuICAgIH1cblxuICAgIGlmIChkYXRhLmluc3VyYW5jZVBvbGljeU51bWJlciAhPT0gdW5kZWZpbmVkICYmIHR5cGVvZiBkYXRhLmluc3VyYW5jZVBvbGljeU51bWJlciAhPT0gJ3N0cmluZycpIHtcbiAgICAgIGVycm9ycy5wdXNoKHsgZmllbGQ6ICdpbnN1cmFuY2VQb2xpY3lOdW1iZXInLCBtZXNzYWdlOiAnSW5zdXJhbmNlIHBvbGljeSBudW1iZXIgbXVzdCBiZSBhIHN0cmluZycsIHZhbHVlOiBkYXRhLmluc3VyYW5jZVBvbGljeU51bWJlciB9KTtcbiAgICB9XG5cbiAgICBpZiAoZGF0YS5wcmVmZXJyZWRTZXNzaW9uTGVuZ3RoICE9PSB1bmRlZmluZWQgJiYgKHR5cGVvZiBkYXRhLnByZWZlcnJlZFNlc3Npb25MZW5ndGggIT09ICdudW1iZXInIHx8IGRhdGEucHJlZmVycmVkU2Vzc2lvbkxlbmd0aCA8PSAwKSkge1xuICAgICAgZXJyb3JzLnB1c2goeyBmaWVsZDogJ3ByZWZlcnJlZFNlc3Npb25MZW5ndGgnLCBtZXNzYWdlOiAnUHJlZmVycmVkIHNlc3Npb24gbGVuZ3RoIG11c3QgYmUgYSBwb3NpdGl2ZSBudW1iZXInLCB2YWx1ZTogZGF0YS5wcmVmZXJyZWRTZXNzaW9uTGVuZ3RoIH0pO1xuICAgIH1cblxuICAgIGlmIChkYXRhLnByZWZlcnJlZFRoZXJhcHlUeXBlICE9PSB1bmRlZmluZWQgJiYgdHlwZW9mIGRhdGEucHJlZmVycmVkVGhlcmFweVR5cGUgIT09ICdzdHJpbmcnKSB7XG4gICAgICBlcnJvcnMucHVzaCh7IGZpZWxkOiAncHJlZmVycmVkVGhlcmFweVR5cGUnLCBtZXNzYWdlOiAnUHJlZmVycmVkIHRoZXJhcHkgdHlwZSBtdXN0IGJlIGEgc3RyaW5nJywgdmFsdWU6IGRhdGEucHJlZmVycmVkVGhlcmFweVR5cGUgfSk7XG4gICAgfVxuXG4gICAgdGhpcy5sb2dWYWxpZGF0aW9uUmVzdWx0KCdDbGllbnRQcm9maWxlJywgZXJyb3JzLCBjb250ZXh0KTtcblxuICAgIHJldHVybiB7XG4gICAgICBpc1ZhbGlkOiBlcnJvcnMubGVuZ3RoID09PSAwLFxuICAgICAgZXJyb3JzXG4gICAgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBWYWxpZGF0ZSBBcHBvaW50bWVudCBkYXRhXG4gICAqL1xuICB2YWxpZGF0ZUFwcG9pbnRtZW50KGRhdGE6IGFueSwgY29udGV4dD86IExvZ0NvbnRleHQpOiBWYWxpZGF0aW9uUmVzdWx0IHtcbiAgICBjb25zdCBlcnJvcnM6IFZhbGlkYXRpb25FcnJvcltdID0gW107XG5cbiAgICAvLyBSZXF1aXJlZCBmaWVsZHNcbiAgICBpZiAoIWRhdGEudGhlcmFwaXN0SWQgfHwgdHlwZW9mIGRhdGEudGhlcmFwaXN0SWQgIT09ICdudW1iZXInKSB7XG4gICAgICBlcnJvcnMucHVzaCh7IGZpZWxkOiAndGhlcmFwaXN0SWQnLCBtZXNzYWdlOiAnVGhlcmFwaXN0IElEIGlzIHJlcXVpcmVkIGFuZCBtdXN0IGJlIGEgbnVtYmVyJywgdmFsdWU6IGRhdGEudGhlcmFwaXN0SWQgfSk7XG4gICAgfVxuXG4gICAgaWYgKCFkYXRhLnN0YXJ0VGltZSB8fCAhKGRhdGEuc3RhcnRUaW1lIGluc3RhbmNlb2YgRGF0ZSkpIHtcbiAgICAgIGVycm9ycy5wdXNoKHsgZmllbGQ6ICdzdGFydFRpbWUnLCBtZXNzYWdlOiAnU3RhcnQgdGltZSBpcyByZXF1aXJlZCBhbmQgbXVzdCBiZSBhIHZhbGlkIGRhdGUnLCB2YWx1ZTogZGF0YS5zdGFydFRpbWUgfSk7XG4gICAgfVxuXG4gICAgaWYgKCFkYXRhLmVuZFRpbWUgfHwgIShkYXRhLmVuZFRpbWUgaW5zdGFuY2VvZiBEYXRlKSkge1xuICAgICAgZXJyb3JzLnB1c2goeyBmaWVsZDogJ2VuZFRpbWUnLCBtZXNzYWdlOiAnRW5kIHRpbWUgaXMgcmVxdWlyZWQgYW5kIG11c3QgYmUgYSB2YWxpZCBkYXRlJywgdmFsdWU6IGRhdGEuZW5kVGltZSB9KTtcbiAgICB9XG5cbiAgICAvLyBWYWxpZGF0ZSB0aW1lIHJhbmdlXG4gICAgaWYgKGRhdGEuc3RhcnRUaW1lIGluc3RhbmNlb2YgRGF0ZSAmJiBkYXRhLmVuZFRpbWUgaW5zdGFuY2VvZiBEYXRlKSB7XG4gICAgICBpZiAoZGF0YS5zdGFydFRpbWUgPj0gZGF0YS5lbmRUaW1lKSB7XG4gICAgICAgIGVycm9ycy5wdXNoKHsgZmllbGQ6ICdlbmRUaW1lJywgbWVzc2FnZTogJ0VuZCB0aW1lIG11c3QgYmUgYWZ0ZXIgc3RhcnQgdGltZScsIHZhbHVlOiBkYXRhLmVuZFRpbWUgfSk7XG4gICAgICB9XG4gICAgICBcbiAgICAgIC8vIENoZWNrIGZvciByZWFzb25hYmxlIGR1cmF0aW9uIChiZXR3ZWVuIDE1IG1pbnV0ZXMgYW5kIDggaG91cnMpXG4gICAgICBjb25zdCBkdXJhdGlvbk1zID0gZGF0YS5lbmRUaW1lLmdldFRpbWUoKSAtIGRhdGEuc3RhcnRUaW1lLmdldFRpbWUoKTtcbiAgICAgIGNvbnN0IGR1cmF0aW9uTWludXRlcyA9IGR1cmF0aW9uTXMgLyAoMTAwMCAqIDYwKTtcbiAgICAgIGlmIChkdXJhdGlvbk1pbnV0ZXMgPCAxNSB8fCBkdXJhdGlvbk1pbnV0ZXMgPiA0ODApIHtcbiAgICAgICAgZXJyb3JzLnB1c2goeyBmaWVsZDogJ2R1cmF0aW9uJywgbWVzc2FnZTogJ0FwcG9pbnRtZW50IGR1cmF0aW9uIG11c3QgYmUgYmV0d2VlbiAxNSBtaW51dGVzIGFuZCA4IGhvdXJzJywgdmFsdWU6IGR1cmF0aW9uTWludXRlcyB9KTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICBpZiAoIWRhdGEudHlwZSB8fCAhWydpbmRpdmlkdWFsJywgJ2NvdXBsZXMnLCAnZmFtaWx5JywgJ2dyb3VwJ10uaW5jbHVkZXMoZGF0YS50eXBlKSkge1xuICAgICAgZXJyb3JzLnB1c2goeyBmaWVsZDogJ3R5cGUnLCBtZXNzYWdlOiAnVHlwZSBtdXN0IGJlIG9uZSBvZjogaW5kaXZpZHVhbCwgY291cGxlcywgZmFtaWx5LCBncm91cCcsIHZhbHVlOiBkYXRhLnR5cGUgfSk7XG4gICAgfVxuXG4gICAgLy8gT3B0aW9uYWwgZmllbGRzIHZhbGlkYXRpb25cbiAgICBpZiAoZGF0YS5jbGllbnRJZCAhPT0gdW5kZWZpbmVkICYmIHR5cGVvZiBkYXRhLmNsaWVudElkICE9PSAnbnVtYmVyJykge1xuICAgICAgZXJyb3JzLnB1c2goeyBmaWVsZDogJ2NsaWVudElkJywgbWVzc2FnZTogJ0NsaWVudCBJRCBtdXN0IGJlIGEgbnVtYmVyJywgdmFsdWU6IGRhdGEuY2xpZW50SWQgfSk7XG4gICAgfVxuXG4gICAgaWYgKGRhdGEub3JnYW5pemF0aW9uSWQgIT09IHVuZGVmaW5lZCAmJiB0eXBlb2YgZGF0YS5vcmdhbml6YXRpb25JZCAhPT0gJ251bWJlcicpIHtcbiAgICAgIGVycm9ycy5wdXNoKHsgZmllbGQ6ICdvcmdhbml6YXRpb25JZCcsIG1lc3NhZ2U6ICdPcmdhbml6YXRpb24gSUQgbXVzdCBiZSBhIG51bWJlcicsIHZhbHVlOiBkYXRhLm9yZ2FuaXphdGlvbklkIH0pO1xuICAgIH1cblxuICAgIGlmIChkYXRhLnN0YXR1cyAhPT0gdW5kZWZpbmVkICYmICFbJ3NjaGVkdWxlZCcsICdjb25maXJtZWQnLCAnY29tcGxldGVkJywgJ2NhbmNlbGxlZCcsICduby1zaG93J10uaW5jbHVkZXMoZGF0YS5zdGF0dXMpKSB7XG4gICAgICBlcnJvcnMucHVzaCh7IGZpZWxkOiAnc3RhdHVzJywgbWVzc2FnZTogJ1N0YXR1cyBtdXN0IGJlIG9uZSBvZjogc2NoZWR1bGVkLCBjb25maXJtZWQsIGNvbXBsZXRlZCwgY2FuY2VsbGVkLCBuby1zaG93JywgdmFsdWU6IGRhdGEuc3RhdHVzIH0pO1xuICAgIH1cblxuICAgIGlmIChkYXRhLm5vdGVzICE9PSB1bmRlZmluZWQgJiYgdHlwZW9mIGRhdGEubm90ZXMgIT09ICdzdHJpbmcnKSB7XG4gICAgICBlcnJvcnMucHVzaCh7IGZpZWxkOiAnbm90ZXMnLCBtZXNzYWdlOiAnTm90ZXMgbXVzdCBiZSBhIHN0cmluZycsIHZhbHVlOiBkYXRhLm5vdGVzIH0pO1xuICAgIH1cblxuICAgIHRoaXMubG9nVmFsaWRhdGlvblJlc3VsdCgnQXBwb2ludG1lbnQnLCBlcnJvcnMsIGNvbnRleHQpO1xuXG4gICAgcmV0dXJuIHtcbiAgICAgIGlzVmFsaWQ6IGVycm9ycy5sZW5ndGggPT09IDAsXG4gICAgICBlcnJvcnNcbiAgICB9O1xuICB9XG5cbiAgLyoqXG4gICAqIFZhbGlkYXRlIENsaW5pY2FsTm90ZSBkYXRhXG4gICAqL1xuICB2YWxpZGF0ZUNsaW5pY2FsTm90ZShkYXRhOiBhbnksIGNvbnRleHQ/OiBMb2dDb250ZXh0KTogVmFsaWRhdGlvblJlc3VsdCB7XG4gICAgY29uc3QgZXJyb3JzOiBWYWxpZGF0aW9uRXJyb3JbXSA9IFtdO1xuXG4gICAgLy8gUmVxdWlyZWQgZmllbGRzXG4gICAgaWYgKCFkYXRhLnRoZXJhcGlzdElkIHx8IHR5cGVvZiBkYXRhLnRoZXJhcGlzdElkICE9PSAnbnVtYmVyJykge1xuICAgICAgZXJyb3JzLnB1c2goeyBmaWVsZDogJ3RoZXJhcGlzdElkJywgbWVzc2FnZTogJ1RoZXJhcGlzdCBJRCBpcyByZXF1aXJlZCBhbmQgbXVzdCBiZSBhIG51bWJlcicsIHZhbHVlOiBkYXRhLnRoZXJhcGlzdElkIH0pO1xuICAgIH1cblxuICAgIGlmICghZGF0YS5ub3RlVHlwZSB8fCAhWydTT0FQJywgJ0RBUCcsICdwcm9ncmVzc19ub3RlJ10uaW5jbHVkZXMoZGF0YS5ub3RlVHlwZSkpIHtcbiAgICAgIGVycm9ycy5wdXNoKHsgZmllbGQ6ICdub3RlVHlwZScsIG1lc3NhZ2U6ICdOb3RlIHR5cGUgbXVzdCBiZSBvbmUgb2Y6IFNPQVAsIERBUCwgcHJvZ3Jlc3Nfbm90ZScsIHZhbHVlOiBkYXRhLm5vdGVUeXBlIH0pO1xuICAgIH1cblxuICAgIC8vIE9wdGlvbmFsIGZpZWxkcyB2YWxpZGF0aW9uXG4gICAgaWYgKGRhdGEuYXBwb2ludG1lbnRJZCAhPT0gdW5kZWZpbmVkICYmIHR5cGVvZiBkYXRhLmFwcG9pbnRtZW50SWQgIT09ICdudW1iZXInKSB7XG4gICAgICBlcnJvcnMucHVzaCh7IGZpZWxkOiAnYXBwb2ludG1lbnRJZCcsIG1lc3NhZ2U6ICdBcHBvaW50bWVudCBJRCBtdXN0IGJlIGEgbnVtYmVyJywgdmFsdWU6IGRhdGEuYXBwb2ludG1lbnRJZCB9KTtcbiAgICB9XG5cbiAgICBpZiAoZGF0YS5jbGllbnRJZCAhPT0gdW5kZWZpbmVkICYmIHR5cGVvZiBkYXRhLmNsaWVudElkICE9PSAnbnVtYmVyJykge1xuICAgICAgZXJyb3JzLnB1c2goeyBmaWVsZDogJ2NsaWVudElkJywgbWVzc2FnZTogJ0NsaWVudCBJRCBtdXN0IGJlIGEgbnVtYmVyJywgdmFsdWU6IGRhdGEuY2xpZW50SWQgfSk7XG4gICAgfVxuXG4gICAgaWYgKGRhdGEub3JnYW5pemF0aW9uSWQgIT09IHVuZGVmaW5lZCAmJiB0eXBlb2YgZGF0YS5vcmdhbml6YXRpb25JZCAhPT0gJ251bWJlcicpIHtcbiAgICAgIGVycm9ycy5wdXNoKHsgZmllbGQ6ICdvcmdhbml6YXRpb25JZCcsIG1lc3NhZ2U6ICdPcmdhbml6YXRpb24gSUQgbXVzdCBiZSBhIG51bWJlcicsIHZhbHVlOiBkYXRhLm9yZ2FuaXphdGlvbklkIH0pO1xuICAgIH1cblxuICAgIGlmIChkYXRhLnN1YmplY3RpdmUgIT09IHVuZGVmaW5lZCAmJiB0eXBlb2YgZGF0YS5zdWJqZWN0aXZlICE9PSAnc3RyaW5nJykge1xuICAgICAgZXJyb3JzLnB1c2goeyBmaWVsZDogJ3N1YmplY3RpdmUnLCBtZXNzYWdlOiAnU3ViamVjdGl2ZSBtdXN0IGJlIGEgc3RyaW5nJywgdmFsdWU6IGRhdGEuc3ViamVjdGl2ZSB9KTtcbiAgICB9XG5cbiAgICBpZiAoZGF0YS5vYmplY3RpdmUgIT09IHVuZGVmaW5lZCAmJiB0eXBlb2YgZGF0YS5vYmplY3RpdmUgIT09ICdzdHJpbmcnKSB7XG4gICAgICBlcnJvcnMucHVzaCh7IGZpZWxkOiAnb2JqZWN0aXZlJywgbWVzc2FnZTogJ09iamVjdGl2ZSBtdXN0IGJlIGEgc3RyaW5nJywgdmFsdWU6IGRhdGEub2JqZWN0aXZlIH0pO1xuICAgIH1cblxuICAgIGlmIChkYXRhLmFzc2Vzc21lbnQgIT09IHVuZGVmaW5lZCAmJiB0eXBlb2YgZGF0YS5hc3Nlc3NtZW50ICE9PSAnc3RyaW5nJykge1xuICAgICAgZXJyb3JzLnB1c2goeyBmaWVsZDogJ2Fzc2Vzc21lbnQnLCBtZXNzYWdlOiAnQXNzZXNzbWVudCBtdXN0IGJlIGEgc3RyaW5nJywgdmFsdWU6IGRhdGEuYXNzZXNzbWVudCB9KTtcbiAgICB9XG5cbiAgICBpZiAoZGF0YS5wbGFuICE9PSB1bmRlZmluZWQgJiYgdHlwZW9mIGRhdGEucGxhbiAhPT0gJ3N0cmluZycpIHtcbiAgICAgIGVycm9ycy5wdXNoKHsgZmllbGQ6ICdwbGFuJywgbWVzc2FnZTogJ1BsYW4gbXVzdCBiZSBhIHN0cmluZycsIHZhbHVlOiBkYXRhLnBsYW4gfSk7XG4gICAgfVxuXG4gICAgaWYgKGRhdGEuZGlhZ25vc2VzICE9PSB1bmRlZmluZWQgJiYgIUFycmF5LmlzQXJyYXkoZGF0YS5kaWFnbm9zZXMpKSB7XG4gICAgICBlcnJvcnMucHVzaCh7IGZpZWxkOiAnZGlhZ25vc2VzJywgbWVzc2FnZTogJ0RpYWdub3NlcyBtdXN0IGJlIGFuIGFycmF5JywgdmFsdWU6IGRhdGEuZGlhZ25vc2VzIH0pO1xuICAgIH1cblxuICAgIGlmIChkYXRhLmlzU2lnbmVkICE9PSB1bmRlZmluZWQgJiYgdHlwZW9mIGRhdGEuaXNTaWduZWQgIT09ICdib29sZWFuJykge1xuICAgICAgZXJyb3JzLnB1c2goeyBmaWVsZDogJ2lzU2lnbmVkJywgbWVzc2FnZTogJ2lzU2lnbmVkIG11c3QgYmUgYSBib29sZWFuJywgdmFsdWU6IGRhdGEuaXNTaWduZWQgfSk7XG4gICAgfVxuXG4gICAgLy8gVmFsaWRhdGUgc2lnbmVkIHN0YXRlIGNvbnNpc3RlbmN5XG4gICAgaWYgKGRhdGEuaXNTaWduZWQgPT09IHRydWUgJiYgIWRhdGEuc2lnbmVkQXQpIHtcbiAgICAgIGVycm9ycy5wdXNoKHsgZmllbGQ6ICdzaWduZWRBdCcsIG1lc3NhZ2U6ICdzaWduZWRBdCBpcyByZXF1aXJlZCB3aGVuIG5vdGUgaXMgc2lnbmVkJywgdmFsdWU6IGRhdGEuc2lnbmVkQXQgfSk7XG4gICAgfVxuXG4gICAgaWYgKGRhdGEuc2lnbmVkQXQgIT09IHVuZGVmaW5lZCAmJiAhKGRhdGEuc2lnbmVkQXQgaW5zdGFuY2VvZiBEYXRlKSkge1xuICAgICAgZXJyb3JzLnB1c2goeyBmaWVsZDogJ3NpZ25lZEF0JywgbWVzc2FnZTogJ3NpZ25lZEF0IG11c3QgYmUgYSB2YWxpZCBkYXRlJywgdmFsdWU6IGRhdGEuc2lnbmVkQXQgfSk7XG4gICAgfVxuXG4gICAgaWYgKGRhdGEuc2lnbmVkQnkgIT09IHVuZGVmaW5lZCAmJiB0eXBlb2YgZGF0YS5zaWduZWRCeSAhPT0gJ251bWJlcicpIHtcbiAgICAgIGVycm9ycy5wdXNoKHsgZmllbGQ6ICdzaWduZWRCeScsIG1lc3NhZ2U6ICdzaWduZWRCeSBtdXN0IGJlIGEgbnVtYmVyJywgdmFsdWU6IGRhdGEuc2lnbmVkQnkgfSk7XG4gICAgfVxuXG4gICAgdGhpcy5sb2dWYWxpZGF0aW9uUmVzdWx0KCdDbGluaWNhbE5vdGUnLCBlcnJvcnMsIGNvbnRleHQpO1xuXG4gICAgcmV0dXJuIHtcbiAgICAgIGlzVmFsaWQ6IGVycm9ycy5sZW5ndGggPT09IDAsXG4gICAgICBlcnJvcnNcbiAgICB9O1xuICB9XG5cbiAgLyoqXG4gICAqIFZhbGlkYXRlIE9yZ2FuaXphdGlvbiBkYXRhXG4gICAqL1xuICB2YWxpZGF0ZU9yZ2FuaXphdGlvbihkYXRhOiBhbnksIGNvbnRleHQ/OiBMb2dDb250ZXh0KTogVmFsaWRhdGlvblJlc3VsdCB7XG4gICAgY29uc3QgZXJyb3JzOiBWYWxpZGF0aW9uRXJyb3JbXSA9IFtdO1xuXG4gICAgLy8gUmVxdWlyZWQgZmllbGRzXG4gICAgaWYgKCFkYXRhLm5hbWUgfHwgdHlwZW9mIGRhdGEubmFtZSAhPT0gJ3N0cmluZycpIHtcbiAgICAgIGVycm9ycy5wdXNoKHsgZmllbGQ6ICduYW1lJywgbWVzc2FnZTogJ09yZ2FuaXphdGlvbiBuYW1lIGlzIHJlcXVpcmVkIGFuZCBtdXN0IGJlIGEgc3RyaW5nJywgdmFsdWU6IGRhdGEubmFtZSB9KTtcbiAgICB9XG5cbiAgICBpZiAoIWRhdGEuc2x1ZyB8fCB0eXBlb2YgZGF0YS5zbHVnICE9PSAnc3RyaW5nJykge1xuICAgICAgZXJyb3JzLnB1c2goeyBmaWVsZDogJ3NsdWcnLCBtZXNzYWdlOiAnT3JnYW5pemF0aW9uIHNsdWcgaXMgcmVxdWlyZWQgYW5kIG11c3QgYmUgYSBzdHJpbmcnLCB2YWx1ZTogZGF0YS5zbHVnIH0pO1xuICAgIH0gZWxzZSBpZiAoIS9eW2EtejAtOS1dKyQvLnRlc3QoZGF0YS5zbHVnKSkge1xuICAgICAgZXJyb3JzLnB1c2goeyBmaWVsZDogJ3NsdWcnLCBtZXNzYWdlOiAnU2x1ZyBtdXN0IGNvbnRhaW4gb25seSBsb3dlcmNhc2UgbGV0dGVycywgbnVtYmVycywgYW5kIGh5cGhlbnMnLCB2YWx1ZTogZGF0YS5zbHVnIH0pO1xuICAgIH1cblxuICAgIC8vIE9wdGlvbmFsIGZpZWxkcyB2YWxpZGF0aW9uXG4gICAgaWYgKGRhdGEuZW1haWwgIT09IHVuZGVmaW5lZCAmJiAhdGhpcy5pc1ZhbGlkRW1haWwoZGF0YS5lbWFpbCkpIHtcbiAgICAgIGVycm9ycy5wdXNoKHsgZmllbGQ6ICdlbWFpbCcsIG1lc3NhZ2U6ICdFbWFpbCBmb3JtYXQgaXMgaW52YWxpZCcsIHZhbHVlOiBkYXRhLmVtYWlsIH0pO1xuICAgIH1cblxuICAgIGlmIChkYXRhLnBob25lICE9PSB1bmRlZmluZWQgJiYgdHlwZW9mIGRhdGEucGhvbmUgIT09ICdzdHJpbmcnKSB7XG4gICAgICBlcnJvcnMucHVzaCh7IGZpZWxkOiAncGhvbmUnLCBtZXNzYWdlOiAnUGhvbmUgbXVzdCBiZSBhIHN0cmluZycsIHZhbHVlOiBkYXRhLnBob25lIH0pO1xuICAgIH1cblxuICAgIGlmIChkYXRhLnRpbWV6b25lICE9PSB1bmRlZmluZWQgJiYgdHlwZW9mIGRhdGEudGltZXpvbmUgIT09ICdzdHJpbmcnKSB7XG4gICAgICBlcnJvcnMucHVzaCh7IGZpZWxkOiAndGltZXpvbmUnLCBtZXNzYWdlOiAnVGltZXpvbmUgbXVzdCBiZSBhIHN0cmluZycsIHZhbHVlOiBkYXRhLnRpbWV6b25lIH0pO1xuICAgIH1cblxuICAgIGlmIChkYXRhLmlzQWN0aXZlICE9PSB1bmRlZmluZWQgJiYgdHlwZW9mIGRhdGEuaXNBY3RpdmUgIT09ICdib29sZWFuJykge1xuICAgICAgZXJyb3JzLnB1c2goeyBmaWVsZDogJ2lzQWN0aXZlJywgbWVzc2FnZTogJ2lzQWN0aXZlIG11c3QgYmUgYSBib29sZWFuJywgdmFsdWU6IGRhdGEuaXNBY3RpdmUgfSk7XG4gICAgfVxuXG4gICAgdGhpcy5sb2dWYWxpZGF0aW9uUmVzdWx0KCdPcmdhbml6YXRpb24nLCBlcnJvcnMsIGNvbnRleHQpO1xuXG4gICAgcmV0dXJuIHtcbiAgICAgIGlzVmFsaWQ6IGVycm9ycy5sZW5ndGggPT09IDAsXG4gICAgICBlcnJvcnNcbiAgICB9O1xuICB9XG5cbiAgLyoqXG4gICAqIENoZWNrIHNjaGVtYSBjb21wbGlhbmNlIGZvciBhIG1vZGVsXG4gICAqL1xuICBhc3luYyBjaGVja1NjaGVtYUNvbXBsaWFuY2UobW9kZWw6IHN0cmluZywgZGF0YTogYW55LCBjb250ZXh0PzogTG9nQ29udGV4dCk6IFByb21pc2U8U2NoZW1hQ29tcGxpYW5jZVJlc3VsdD4ge1xuICAgIGNvbnN0IGludmFsaWRGaWVsZHM6IFZhbGlkYXRpb25FcnJvcltdID0gW107XG4gICAgY29uc3QgY29uc3RyYWludFZpb2xhdGlvbnM6IFZhbGlkYXRpb25FcnJvcltdID0gW107XG4gICAgY29uc3QgbWlzc2luZ0ZpZWxkczogc3RyaW5nW10gPSBbXTtcblxuICAgIHRyeSB7XG4gICAgICAvLyBWYWxpZGF0ZSBiYXNlZCBvbiBtb2RlbCB0eXBlXG4gICAgICBsZXQgdmFsaWRhdGlvblJlc3VsdDogVmFsaWRhdGlvblJlc3VsdDtcbiAgICAgIFxuICAgICAgc3dpdGNoIChtb2RlbCkge1xuICAgICAgICBjYXNlICdVc2VyJzpcbiAgICAgICAgICB2YWxpZGF0aW9uUmVzdWx0ID0gdGhpcy52YWxpZGF0ZVVzZXIoZGF0YSwgY29udGV4dCk7XG4gICAgICAgICAgYnJlYWs7XG4gICAgICAgIGNhc2UgJ1RoZXJhcGlzdFByb2ZpbGUnOlxuICAgICAgICAgIHZhbGlkYXRpb25SZXN1bHQgPSB0aGlzLnZhbGlkYXRlVGhlcmFwaXN0UHJvZmlsZShkYXRhLCBjb250ZXh0KTtcbiAgICAgICAgICBicmVhaztcbiAgICAgICAgY2FzZSAnQ2xpZW50UHJvZmlsZSc6XG4gICAgICAgICAgdmFsaWRhdGlvblJlc3VsdCA9IHRoaXMudmFsaWRhdGVDbGllbnRQcm9maWxlKGRhdGEsIGNvbnRleHQpO1xuICAgICAgICAgIGJyZWFrO1xuICAgICAgICBjYXNlICdBcHBvaW50bWVudCc6XG4gICAgICAgICAgdmFsaWRhdGlvblJlc3VsdCA9IHRoaXMudmFsaWRhdGVBcHBvaW50bWVudChkYXRhLCBjb250ZXh0KTtcbiAgICAgICAgICBicmVhaztcbiAgICAgICAgY2FzZSAnQ2xpbmljYWxOb3RlJzpcbiAgICAgICAgICB2YWxpZGF0aW9uUmVzdWx0ID0gdGhpcy52YWxpZGF0ZUNsaW5pY2FsTm90ZShkYXRhLCBjb250ZXh0KTtcbiAgICAgICAgICBicmVhaztcbiAgICAgICAgY2FzZSAnT3JnYW5pemF0aW9uJzpcbiAgICAgICAgICB2YWxpZGF0aW9uUmVzdWx0ID0gdGhpcy52YWxpZGF0ZU9yZ2FuaXphdGlvbihkYXRhLCBjb250ZXh0KTtcbiAgICAgICAgICBicmVhaztcbiAgICAgICAgZGVmYXVsdDpcbiAgICAgICAgICByZXR1cm4ge1xuICAgICAgICAgICAgaXNDb21wbGlhbnQ6IGZhbHNlLFxuICAgICAgICAgICAgbWlzc2luZ0ZpZWxkczogW10sXG4gICAgICAgICAgICBpbnZhbGlkRmllbGRzOiBbeyBmaWVsZDogJ21vZGVsJywgbWVzc2FnZTogYFVua25vd24gbW9kZWw6ICR7bW9kZWx9YCB9XSxcbiAgICAgICAgICAgIGNvbnN0cmFpbnRWaW9sYXRpb25zOiBbXVxuICAgICAgICAgIH07XG4gICAgICB9XG5cbiAgICAgIGludmFsaWRGaWVsZHMucHVzaCguLi52YWxpZGF0aW9uUmVzdWx0LmVycm9ycyk7XG5cbiAgICAgIC8vIENoZWNrIGZvciB1bmlxdWUgY29uc3RyYWludHNcbiAgICAgIGlmIChtb2RlbCA9PT0gJ1VzZXInICYmIGRhdGEuZW1haWwpIHtcbiAgICAgICAgY29uc3QgZXhpc3RpbmcgPSBhd2FpdCBwcmlzbWEudXNlci5maW5kVW5pcXVlKHsgd2hlcmU6IHsgZW1haWw6IGRhdGEuZW1haWwgfSB9KTtcbiAgICAgICAgaWYgKGV4aXN0aW5nKSB7XG4gICAgICAgICAgY29uc3RyYWludFZpb2xhdGlvbnMucHVzaCh7XG4gICAgICAgICAgICBmaWVsZDogJ2VtYWlsJyxcbiAgICAgICAgICAgIG1lc3NhZ2U6ICdFbWFpbCBtdXN0IGJlIHVuaXF1ZScsXG4gICAgICAgICAgICB2YWx1ZTogZGF0YS5lbWFpbFxuICAgICAgICAgIH0pO1xuICAgICAgICB9XG4gICAgICB9XG5cbiAgICAgIGlmIChtb2RlbCA9PT0gJ09yZ2FuaXphdGlvbicgJiYgZGF0YS5uYW1lKSB7XG4gICAgICAgIGNvbnN0IGV4aXN0aW5nID0gYXdhaXQgcHJpc21hLm9yZ2FuaXphdGlvbi5maW5kVW5pcXVlKHsgd2hlcmU6IHsgbmFtZTogZGF0YS5uYW1lIH0gfSk7XG4gICAgICAgIGlmIChleGlzdGluZykge1xuICAgICAgICAgIGNvbnN0cmFpbnRWaW9sYXRpb25zLnB1c2goe1xuICAgICAgICAgICAgZmllbGQ6ICduYW1lJyxcbiAgICAgICAgICAgIG1lc3NhZ2U6ICdPcmdhbml6YXRpb24gbmFtZSBtdXN0IGJlIHVuaXF1ZScsXG4gICAgICAgICAgICB2YWx1ZTogZGF0YS5uYW1lXG4gICAgICAgICAgfSk7XG4gICAgICAgIH1cbiAgICAgIH1cblxuICAgICAgaWYgKG1vZGVsID09PSAnT3JnYW5pemF0aW9uJyAmJiBkYXRhLnNsdWcpIHtcbiAgICAgICAgY29uc3QgZXhpc3RpbmcgPSBhd2FpdCBwcmlzbWEub3JnYW5pemF0aW9uLmZpbmRVbmlxdWUoeyB3aGVyZTogeyBzbHVnOiBkYXRhLnNsdWcgfSB9KTtcbiAgICAgICAgaWYgKGV4aXN0aW5nKSB7XG4gICAgICAgICAgY29uc3RyYWludFZpb2xhdGlvbnMucHVzaCh7XG4gICAgICAgICAgICBmaWVsZDogJ3NsdWcnLFxuICAgICAgICAgICAgbWVzc2FnZTogJ09yZ2FuaXphdGlvbiBzbHVnIG11c3QgYmUgdW5pcXVlJyxcbiAgICAgICAgICAgIHZhbHVlOiBkYXRhLnNsdWdcbiAgICAgICAgICB9KTtcbiAgICAgICAgfVxuICAgICAgfVxuXG4gICAgICBjb25zdCBpc0NvbXBsaWFudCA9IGludmFsaWRGaWVsZHMubGVuZ3RoID09PSAwICYmIGNvbnN0cmFpbnRWaW9sYXRpb25zLmxlbmd0aCA9PT0gMDtcblxuICAgICAgdGhpcy5sb2dnZXIuaW5mbyhcbiAgICAgICAgYFNjaGVtYSBjb21wbGlhbmNlIGNoZWNrIGZvciAke21vZGVsfTogJHtpc0NvbXBsaWFudCA/ICdQQVNTRUQnIDogJ0ZBSUxFRCd9YCxcbiAgICAgICAge1xuICAgICAgICAgIC4uLmNvbnRleHQsXG4gICAgICAgICAgb3BlcmF0aW9uOiAnc2NoZW1hX2NvbXBsaWFuY2VfY2hlY2snLFxuICAgICAgICAgIG1vZGVsLFxuICAgICAgICAgIGlzQ29tcGxpYW50LFxuICAgICAgICAgIGludmFsaWRGaWVsZENvdW50OiBpbnZhbGlkRmllbGRzLmxlbmd0aCxcbiAgICAgICAgICBjb25zdHJhaW50VmlvbGF0aW9uQ291bnQ6IGNvbnN0cmFpbnRWaW9sYXRpb25zLmxlbmd0aFxuICAgICAgICB9XG4gICAgICApO1xuXG4gICAgICByZXR1cm4ge1xuICAgICAgICBpc0NvbXBsaWFudCxcbiAgICAgICAgbWlzc2luZ0ZpZWxkcyxcbiAgICAgICAgaW52YWxpZEZpZWxkcyxcbiAgICAgICAgY29uc3RyYWludFZpb2xhdGlvbnNcbiAgICAgIH07XG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIHRoaXMubG9nZ2VyLmVycm9yKFxuICAgICAgICBgRXJyb3IgY2hlY2tpbmcgc2NoZW1hIGNvbXBsaWFuY2UgZm9yICR7bW9kZWx9YCxcbiAgICAgICAgeyAuLi5jb250ZXh0LCBvcGVyYXRpb246ICdzY2hlbWFfY29tcGxpYW5jZV9jaGVjaycsIG1vZGVsIH0sXG4gICAgICAgIGVycm9yIGFzIEVycm9yXG4gICAgICApO1xuXG4gICAgICByZXR1cm4ge1xuICAgICAgICBpc0NvbXBsaWFudDogZmFsc2UsXG4gICAgICAgIG1pc3NpbmdGaWVsZHM6IFtdLFxuICAgICAgICBpbnZhbGlkRmllbGRzOiBbeyBmaWVsZDogJ2Vycm9yJywgbWVzc2FnZTogYEZhaWxlZCB0byBjaGVjayBzY2hlbWEgY29tcGxpYW5jZTogJHtlcnJvcn1gIH1dLFxuICAgICAgICBjb25zdHJhaW50VmlvbGF0aW9uczogW11cbiAgICAgIH07XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIENoZWNrIGRhdGEgaW50ZWdyaXR5IGFjcm9zcyBtb2RlbHNcbiAgICovXG4gIGFzeW5jIGNoZWNrRGF0YUludGVncml0eShjb250ZXh0PzogTG9nQ29udGV4dCk6IFByb21pc2U8RGF0YUludGVncml0eUNoZWNrUmVzdWx0PiB7XG4gICAgY29uc3Qgb3JwaGFuZWRSZWNvcmRzOiBEYXRhSW50ZWdyaXR5Q2hlY2tSZXN1bHRbJ29ycGhhbmVkUmVjb3JkcyddID0gW107XG4gICAgY29uc3QgcmVmZXJlbnRpYWxJbnRlZ3JpdHlWaW9sYXRpb25zOiBWYWxpZGF0aW9uRXJyb3JbXSA9IFtdO1xuICAgIGNvbnN0IGR1cGxpY2F0ZVJlY29yZHM6IERhdGFJbnRlZ3JpdHlDaGVja1Jlc3VsdFsnZHVwbGljYXRlUmVjb3JkcyddID0gW107XG5cbiAgICB0cnkge1xuICAgICAgLy8gQ2hlY2sgZm9yIG9ycGhhbmVkIFRoZXJhcGlzdFByb2ZpbGVzXG4gICAgICBjb25zdCBvcnBoYW5lZFRoZXJhcGlzdHMgPSBhd2FpdCBwcmlzbWEudGhlcmFwaXN0UHJvZmlsZS5maW5kTWFueSh7XG4gICAgICAgIHdoZXJlOiB7XG4gICAgICAgICAgdXNlcjoge1xuICAgICAgICAgICAgcm9sZTogeyBub3Q6ICd0aGVyYXBpc3QnIH1cbiAgICAgICAgICB9XG4gICAgICAgIH0sXG4gICAgICAgIHNlbGVjdDogeyBpZDogdHJ1ZSB9XG4gICAgICB9KTtcblxuICAgICAgaWYgKG9ycGhhbmVkVGhlcmFwaXN0cy5sZW5ndGggPiAwKSB7XG4gICAgICAgIG9ycGhhbmVkUmVjb3Jkcy5wdXNoKHtcbiAgICAgICAgICBtb2RlbDogJ1RoZXJhcGlzdFByb2ZpbGUnLFxuICAgICAgICAgIGNvdW50OiBvcnBoYW5lZFRoZXJhcGlzdHMubGVuZ3RoLFxuICAgICAgICAgIGV4YW1wbGVzOiBvcnBoYW5lZFRoZXJhcGlzdHMuc2xpY2UoMCwgMylcbiAgICAgICAgfSk7XG4gICAgICB9XG5cbiAgICAgIC8vIENoZWNrIGZvciBvcnBoYW5lZCBDbGllbnRQcm9maWxlc1xuICAgICAgY29uc3Qgb3JwaGFuZWRDbGllbnRzID0gYXdhaXQgcHJpc21hLmNsaWVudFByb2ZpbGUuZmluZE1hbnkoe1xuICAgICAgICB3aGVyZToge1xuICAgICAgICAgIHVzZXI6IHtcbiAgICAgICAgICAgIHJvbGU6IHsgbm90OiAnY2xpZW50JyB9XG4gICAgICAgICAgfVxuICAgICAgICB9LFxuICAgICAgICBzZWxlY3Q6IHsgaWQ6IHRydWUgfVxuICAgICAgfSk7XG5cbiAgICAgIGlmIChvcnBoYW5lZENsaWVudHMubGVuZ3RoID4gMCkge1xuICAgICAgICBvcnBoYW5lZFJlY29yZHMucHVzaCh7XG4gICAgICAgICAgbW9kZWw6ICdDbGllbnRQcm9maWxlJyxcbiAgICAgICAgICBjb3VudDogb3JwaGFuZWRDbGllbnRzLmxlbmd0aCxcbiAgICAgICAgICBleGFtcGxlczogb3JwaGFuZWRDbGllbnRzLnNsaWNlKDAsIDMpXG4gICAgICAgIH0pO1xuICAgICAgfVxuXG4gICAgICAvLyBDaGVjayBmb3IgYXBwb2ludG1lbnRzIHdpdGggaW52YWxpZCB0aGVyYXBpc3QgcmVmZXJlbmNlc1xuICAgICAgY29uc3QgaW52YWxpZEFwcG9pbnRtZW50cyA9IGF3YWl0IHByaXNtYS5hcHBvaW50bWVudC5maW5kTWFueSh7XG4gICAgICAgIHdoZXJlOiB7XG4gICAgICAgICAgdGhlcmFwaXN0OiB7XG4gICAgICAgICAgICByb2xlOiB7IG5vdDogJ3RoZXJhcGlzdCcgfVxuICAgICAgICAgIH1cbiAgICAgICAgfSxcbiAgICAgICAgc2VsZWN0OiB7IGlkOiB0cnVlLCB0aGVyYXBpc3RJZDogdHJ1ZSB9XG4gICAgICB9KTtcblxuICAgICAgaWYgKGludmFsaWRBcHBvaW50bWVudHMubGVuZ3RoID4gMCkge1xuICAgICAgICByZWZlcmVudGlhbEludGVncml0eVZpb2xhdGlvbnMucHVzaCh7XG4gICAgICAgICAgZmllbGQ6ICd0aGVyYXBpc3RJZCcsXG4gICAgICAgICAgbWVzc2FnZTogYEZvdW5kICR7aW52YWxpZEFwcG9pbnRtZW50cy5sZW5ndGh9IGFwcG9pbnRtZW50cyB3aXRoIG5vbi10aGVyYXBpc3QgdXNlcnNgLFxuICAgICAgICAgIHZhbHVlOiBpbnZhbGlkQXBwb2ludG1lbnRzWzBdPy50aGVyYXBpc3RJZFxuICAgICAgICB9KTtcbiAgICAgIH1cblxuICAgICAgLy8gQ2hlY2sgZm9yIGNsaW5pY2FsIG5vdGVzIHdpdGggaW52YWxpZCB0aGVyYXBpc3QgcmVmZXJlbmNlc1xuICAgICAgY29uc3QgaW52YWxpZE5vdGVzID0gYXdhaXQgcHJpc21hLmNsaW5pY2FsTm90ZS5maW5kTWFueSh7XG4gICAgICAgIHdoZXJlOiB7XG4gICAgICAgICAgdGhlcmFwaXN0OiB7XG4gICAgICAgICAgICByb2xlOiB7IG5vdDogJ3RoZXJhcGlzdCcgfVxuICAgICAgICAgIH1cbiAgICAgICAgfSxcbiAgICAgICAgc2VsZWN0OiB7IGlkOiB0cnVlLCB0aGVyYXBpc3RJZDogdHJ1ZSB9XG4gICAgICB9KTtcblxuICAgICAgaWYgKGludmFsaWROb3Rlcy5sZW5ndGggPiAwKSB7XG4gICAgICAgIHJlZmVyZW50aWFsSW50ZWdyaXR5VmlvbGF0aW9ucy5wdXNoKHtcbiAgICAgICAgICBmaWVsZDogJ3RoZXJhcGlzdElkJyxcbiAgICAgICAgICBtZXNzYWdlOiBgRm91bmQgJHtpbnZhbGlkTm90ZXMubGVuZ3RofSBjbGluaWNhbCBub3RlcyB3aXRoIG5vbi10aGVyYXBpc3QgdXNlcnNgLFxuICAgICAgICAgIHZhbHVlOiBpbnZhbGlkTm90ZXNbMF0/LnRoZXJhcGlzdElkXG4gICAgICAgIH0pO1xuICAgICAgfVxuXG4gICAgICBjb25zdCBpc0ludGVncmFsID0gb3JwaGFuZWRSZWNvcmRzLmxlbmd0aCA9PT0gMCAmJiByZWZlcmVudGlhbEludGVncml0eVZpb2xhdGlvbnMubGVuZ3RoID09PSAwO1xuXG4gICAgICB0aGlzLmxvZ2dlci5pbmZvKFxuICAgICAgICBgRGF0YSBpbnRlZ3JpdHkgY2hlY2s6ICR7aXNJbnRlZ3JhbCA/ICdQQVNTRUQnIDogJ0ZBSUxFRCd9YCxcbiAgICAgICAge1xuICAgICAgICAgIC4uLmNvbnRleHQsXG4gICAgICAgICAgb3BlcmF0aW9uOiAnZGF0YV9pbnRlZ3JpdHlfY2hlY2snLFxuICAgICAgICAgIGlzSW50ZWdyYWwsXG4gICAgICAgICAgb3JwaGFuZWRSZWNvcmRDb3VudDogb3JwaGFuZWRSZWNvcmRzLmxlbmd0aCxcbiAgICAgICAgICByZWZlcmVudGlhbFZpb2xhdGlvbkNvdW50OiByZWZlcmVudGlhbEludGVncml0eVZpb2xhdGlvbnMubGVuZ3RoXG4gICAgICAgIH1cbiAgICAgICk7XG5cbiAgICAgIHJldHVybiB7XG4gICAgICAgIGlzSW50ZWdyYWwsXG4gICAgICAgIG9ycGhhbmVkUmVjb3JkcyxcbiAgICAgICAgcmVmZXJlbnRpYWxJbnRlZ3JpdHlWaW9sYXRpb25zLFxuICAgICAgICBkdXBsaWNhdGVSZWNvcmRzXG4gICAgICB9O1xuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICB0aGlzLmxvZ2dlci5lcnJvcihcbiAgICAgICAgJ0Vycm9yIGNoZWNraW5nIGRhdGEgaW50ZWdyaXR5JyxcbiAgICAgICAgeyAuLi5jb250ZXh0LCBvcGVyYXRpb246ICdkYXRhX2ludGVncml0eV9jaGVjaycgfSxcbiAgICAgICAgZXJyb3IgYXMgRXJyb3JcbiAgICAgICk7XG5cbiAgICAgIHJldHVybiB7XG4gICAgICAgIGlzSW50ZWdyYWw6IGZhbHNlLFxuICAgICAgICBvcnBoYW5lZFJlY29yZHM6IFtdLFxuICAgICAgICByZWZlcmVudGlhbEludGVncml0eVZpb2xhdGlvbnM6IFtcbiAgICAgICAgICB7IGZpZWxkOiAnZXJyb3InLCBtZXNzYWdlOiBgRmFpbGVkIHRvIGNoZWNrIGRhdGEgaW50ZWdyaXR5OiAke2Vycm9yfWAgfVxuICAgICAgICBdLFxuICAgICAgICBkdXBsaWNhdGVSZWNvcmRzOiBbXVxuICAgICAgfTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogSGVscGVyOiBWYWxpZGF0ZSBlbWFpbCBmb3JtYXRcbiAgICovXG4gIHByaXZhdGUgaXNWYWxpZEVtYWlsKGVtYWlsOiBzdHJpbmcpOiBib29sZWFuIHtcbiAgICBjb25zdCBlbWFpbFJlZ2V4ID0gL15bXlxcc0BdK0BbXlxcc0BdK1xcLlteXFxzQF0rJC87XG4gICAgcmV0dXJuIGVtYWlsUmVnZXgudGVzdChlbWFpbCk7XG4gIH1cblxuICAvKipcbiAgICogSGVscGVyOiBMb2cgdmFsaWRhdGlvbiByZXN1bHRcbiAgICovXG4gIHByaXZhdGUgbG9nVmFsaWRhdGlvblJlc3VsdChtb2RlbDogc3RyaW5nLCBlcnJvcnM6IFZhbGlkYXRpb25FcnJvcltdLCBjb250ZXh0PzogTG9nQ29udGV4dCk6IHZvaWQge1xuICAgIGlmIChlcnJvcnMubGVuZ3RoID09PSAwKSB7XG4gICAgICB0aGlzLmxvZ2dlci5kZWJ1ZyhcbiAgICAgICAgYFZhbGlkYXRpb24gcGFzc2VkIGZvciAke21vZGVsfWAsXG4gICAgICAgIHsgLi4uY29udGV4dCwgb3BlcmF0aW9uOiAndmFsaWRhdGlvbicsIG1vZGVsLCBpc1ZhbGlkOiB0cnVlIH1cbiAgICAgICk7XG4gICAgfSBlbHNlIHtcbiAgICAgIHRoaXMubG9nZ2VyLndhcm4oXG4gICAgICAgIGBWYWxpZGF0aW9uIGZhaWxlZCBmb3IgJHttb2RlbH06ICR7ZXJyb3JzLmxlbmd0aH0gZXJyb3IocylgLFxuICAgICAgICB7XG4gICAgICAgICAgLi4uY29udGV4dCxcbiAgICAgICAgICBvcGVyYXRpb246ICd2YWxpZGF0aW9uJyxcbiAgICAgICAgICBtb2RlbCxcbiAgICAgICAgICBpc1ZhbGlkOiBmYWxzZSxcbiAgICAgICAgICBlcnJvckNvdW50OiBlcnJvcnMubGVuZ3RoLFxuICAgICAgICAgIGVycm9yczogZXJyb3JzLm1hcChlID0+IGAke2UuZmllbGR9OiAke2UubWVzc2FnZX1gKVxuICAgICAgICB9XG4gICAgICApO1xuICAgIH1cbiAgfVxufVxuXG4vKipcbiAqIFNpbmdsZXRvbiBpbnN0YW5jZVxuICovXG5sZXQgZGF0YVZhbGlkYXRpb25TZXJ2aWNlOiBEYXRhVmFsaWRhdGlvblNlcnZpY2U7XG5cbi8qKlxuICogR2V0IG9yIGNyZWF0ZSBzaW5nbGV0b24gaW5zdGFuY2VcbiAqL1xuZXhwb3J0IGZ1bmN0aW9uIGdldERhdGFWYWxpZGF0aW9uU2VydmljZSgpOiBEYXRhVmFsaWRhdGlvblNlcnZpY2Uge1xuICBpZiAoIWRhdGFWYWxpZGF0aW9uU2VydmljZSkge1xuICAgIGRhdGFWYWxpZGF0aW9uU2VydmljZSA9IG5ldyBEYXRhVmFsaWRhdGlvblNlcnZpY2UoKTtcbiAgfVxuICByZXR1cm4gZGF0YVZhbGlkYXRpb25TZXJ2aWNlO1xufVxuIl19