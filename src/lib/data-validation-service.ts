import { Logger, LogContext } from '../shared/logger';
import prisma from './prisma-service';

/**
 * Validation error details
 */
export interface ValidationError {
  field: string;
  message: string;
  value?: any;
}

/**
 * Validation result
 */
export interface ValidationResult {
  isValid: boolean;
  errors: ValidationError[];
  warnings?: string[];
}

/**
 * Schema compliance check result
 */
export interface SchemaComplianceResult {
  isCompliant: boolean;
  missingFields: string[];
  invalidFields: ValidationError[];
  constraintViolations: ValidationError[];
}

/**
 * Data integrity check result
 */
export interface DataIntegrityCheckResult {
  isIntegral: boolean;
  orphanedRecords: {
    model: string;
    count: number;
    examples?: any[];
  }[];
  referentialIntegrityViolations: ValidationError[];
  duplicateRecords: {
    model: string;
    field: string;
    count: number;
  }[];
}

/**
 * Data Validation Service for bedrockhealth schema
 * Provides schema compliance validation and data integrity checks
 */
export class DataValidationService {
  private logger: Logger;

  constructor() {
    this.logger = new Logger('DataValidationService');
  }

  /**
   * Validate User data
   */
  validateUser(data: any, context?: LogContext): ValidationResult {
    const errors: ValidationError[] = [];

    // Required fields
    if (!data.email || typeof data.email !== 'string') {
      errors.push({ field: 'email', message: 'Email is required and must be a string', value: data.email });
    } else if (!this.isValidEmail(data.email)) {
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
  validateTherapistProfile(data: any, context?: LogContext): ValidationResult {
    const errors: ValidationError[] = [];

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
    } else if (Array.isArray(data.sessionLengthsOffered)) {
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
  validateClientProfile(data: any, context?: LogContext): ValidationResult {
    const errors: ValidationError[] = [];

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
  validateAppointment(data: any, context?: LogContext): ValidationResult {
    const errors: ValidationError[] = [];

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
  validateClinicalNote(data: any, context?: LogContext): ValidationResult {
    const errors: ValidationError[] = [];

    // Required fields
    if (!data.therapistId || typeof data.therapistId !== 'number') {
      errors.push({ field: 'therapistId', message: 'Therapist ID is required and must be a number', value: data.therapistId });
    }

    if (!data.noteType || !['SOAP', 'DAP', 'progress_note', 'session_summary', 'general', 'quick_note'].includes(data.noteType)) {
      errors.push({ field: 'noteType', message: 'Note type must be one of: SOAP, DAP, progress_note, session_summary, general, quick_note', value: data.noteType });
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
  validateOrganization(data: any, context?: LogContext): ValidationResult {
    const errors: ValidationError[] = [];

    // Required fields
    if (!data.name || typeof data.name !== 'string') {
      errors.push({ field: 'name', message: 'Organization name is required and must be a string', value: data.name });
    }

    if (!data.slug || typeof data.slug !== 'string') {
      errors.push({ field: 'slug', message: 'Organization slug is required and must be a string', value: data.slug });
    } else if (!/^[a-z0-9-]+$/.test(data.slug)) {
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
  async checkSchemaCompliance(model: string, data: any, context?: LogContext): Promise<SchemaComplianceResult> {
    const invalidFields: ValidationError[] = [];
    const constraintViolations: ValidationError[] = [];
    const missingFields: string[] = [];

    try {
      // Validate based on model type
      let validationResult: ValidationResult;
      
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
        const existing = await prisma.user.findUnique({ where: { email: data.email } });
        if (existing) {
          constraintViolations.push({
            field: 'email',
            message: 'Email must be unique',
            value: data.email
          });
        }
      }

      if (model === 'Organization' && data.name) {
        const existing = await prisma.organization.findUnique({ where: { name: data.name } });
        if (existing) {
          constraintViolations.push({
            field: 'name',
            message: 'Organization name must be unique',
            value: data.name
          });
        }
      }

      if (model === 'Organization' && data.slug) {
        const existing = await prisma.organization.findUnique({ where: { slug: data.slug } });
        if (existing) {
          constraintViolations.push({
            field: 'slug',
            message: 'Organization slug must be unique',
            value: data.slug
          });
        }
      }

      const isCompliant = invalidFields.length === 0 && constraintViolations.length === 0;

      this.logger.info(
        `Schema compliance check for ${model}: ${isCompliant ? 'PASSED' : 'FAILED'}`,
        {
          ...context,
          operation: 'schema_compliance_check',
          model,
          isCompliant,
          invalidFieldCount: invalidFields.length,
          constraintViolationCount: constraintViolations.length
        }
      );

      return {
        isCompliant,
        missingFields,
        invalidFields,
        constraintViolations
      };
    } catch (error) {
      this.logger.error(
        `Error checking schema compliance for ${model}`,
        { ...context, operation: 'schema_compliance_check', model },
        error as Error
      );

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
  async checkDataIntegrity(context?: LogContext): Promise<DataIntegrityCheckResult> {
    const orphanedRecords: DataIntegrityCheckResult['orphanedRecords'] = [];
    const referentialIntegrityViolations: ValidationError[] = [];
    const duplicateRecords: DataIntegrityCheckResult['duplicateRecords'] = [];

    try {
      // Check for orphaned TherapistProfiles
      const orphanedTherapists = await prisma.therapistProfile.findMany({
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
      const orphanedClients = await prisma.clientProfile.findMany({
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
      const invalidAppointments = await prisma.appointment.findMany({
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
          value: invalidAppointments[0]?.therapistId
        });
      }

      // Check for clinical notes with invalid therapist references
      const invalidNotes = await prisma.clinicalNote.findMany({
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
          value: invalidNotes[0]?.therapistId
        });
      }

      const isIntegral = orphanedRecords.length === 0 && referentialIntegrityViolations.length === 0;

      this.logger.info(
        `Data integrity check: ${isIntegral ? 'PASSED' : 'FAILED'}`,
        {
          ...context,
          operation: 'data_integrity_check',
          isIntegral,
          orphanedRecordCount: orphanedRecords.length,
          referentialViolationCount: referentialIntegrityViolations.length
        }
      );

      return {
        isIntegral,
        orphanedRecords,
        referentialIntegrityViolations,
        duplicateRecords
      };
    } catch (error) {
      this.logger.error(
        'Error checking data integrity',
        { ...context, operation: 'data_integrity_check' },
        error as Error
      );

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
  private isValidEmail(email: string): boolean {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  }

  /**
   * Helper: Log validation result
   */
  private logValidationResult(model: string, errors: ValidationError[], context?: LogContext): void {
    if (errors.length === 0) {
      this.logger.debug(
        `Validation passed for ${model}`,
        { ...context, operation: 'validation', model, isValid: true }
      );
    } else {
      this.logger.warn(
        `Validation failed for ${model}: ${errors.length} error(s)`,
        {
          ...context,
          operation: 'validation',
          model,
          isValid: false,
          errorCount: errors.length,
          errors: errors.map(e => `${e.field}: ${e.message}`)
        }
      );
    }
  }
}

/**
 * Singleton instance
 */
let dataValidationService: DataValidationService;

/**
 * Get or create singleton instance
 */
export function getDataValidationService(): DataValidationService {
  if (!dataValidationService) {
    dataValidationService = new DataValidationService();
  }
  return dataValidationService;
}
