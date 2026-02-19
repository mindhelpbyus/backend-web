"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ClinicalNoteBusinessLogicService = void 0;
const logger_1 = require("../shared/logger");
const logger = new logger_1.Logger('ClinicalNoteBusinessLogicService');
/**
 * ICD-10 diagnosis code validation pattern
 * Format: Letter followed by 2 digits, optionally followed by decimal and 1-2 more digits
 * Examples: F32.9, E11, Z79.4
 */
const ICD10_PATTERN = /^[A-Z]\d{2}(\.\d{1,2})?$/;
/**
 * Valid note types for clinical documentation
 */
const VALID_NOTE_TYPES = ['SOAP', 'DAP', 'progress_note'];
/**
 * Clinical note business logic service
 * Handles validation, audit trails, and clinical workflows
 */
class ClinicalNoteBusinessLogicService {
    constructor(prisma) {
        this.prisma = prisma;
    }
    /**
     * Validate diagnosis code format (ICD-10)
     */
    validateDiagnosisCode(code) {
        if (!code || typeof code !== 'string') {
            return { isValid: false, error: 'Diagnosis code must be a non-empty string' };
        }
        if (!ICD10_PATTERN.test(code)) {
            return {
                isValid: false,
                error: `Invalid ICD-10 diagnosis code format: ${code}. Expected format: Letter + 2 digits + optional decimal + 1-2 digits (e.g., F32.9)`,
            };
        }
        return { isValid: true };
    }
    /**
     * Validate multiple diagnosis codes
     */
    validateDiagnosisCodes(codes) {
        const errors = [];
        if (!Array.isArray(codes)) {
            return { isValid: false, errors: ['Diagnoses must be an array'] };
        }
        codes.forEach((code) => {
            const validation = this.validateDiagnosisCode(code);
            if (!validation.isValid) {
                errors.push(validation.error || 'Invalid diagnosis code');
            }
        });
        return { isValid: errors.length === 0, errors };
    }
    /**
     * Validate note type
     */
    validateNoteType(noteType) {
        if (!noteType || !VALID_NOTE_TYPES.includes(noteType)) {
            return {
                isValid: false,
                error: `Invalid note type: ${noteType}. Must be one of: ${VALID_NOTE_TYPES.join(', ')}`,
            };
        }
        return { isValid: true };
    }
    /**
     * Validate SOAP note structure
     */
    validateSOAPNote(note) {
        const errors = [];
        // At least one section should be present
        if (!note.subjective && !note.objective && !note.assessment && !note.plan) {
            errors.push('At least one SOAP section (subjective, objective, assessment, or plan) must be provided');
        }
        // Validate individual sections if present
        if (note.subjective && typeof note.subjective !== 'string') {
            errors.push('Subjective must be a string');
        }
        if (note.objective && typeof note.objective !== 'string') {
            errors.push('Objective must be a string');
        }
        if (note.assessment && typeof note.assessment !== 'string') {
            errors.push('Assessment must be a string');
        }
        if (note.plan && typeof note.plan !== 'string') {
            errors.push('Plan must be a string');
        }
        return { isValid: errors.length === 0, errors };
    }
    /**
     * Validate DAP note structure
     */
    validateDAPNote(note) {
        const errors = [];
        // At least one section should be present
        if (!note.description && !note.assessment && !note.plan) {
            errors.push('At least one DAP section (description, assessment, or plan) must be provided');
        }
        // Validate individual sections if present
        if (note.description && typeof note.description !== 'string') {
            errors.push('Description must be a string');
        }
        if (note.assessment && typeof note.assessment !== 'string') {
            errors.push('Assessment must be a string');
        }
        if (note.plan && typeof note.plan !== 'string') {
            errors.push('Plan must be a string');
        }
        return { isValid: errors.length === 0, errors };
    }
    /**
     * Validate note can be signed
     */
    async validateNoteCanBeSigned(noteId) {
        try {
            const note = await this.prisma.clinicalNote.findUnique({
                where: { id: noteId },
            });
            if (!note) {
                return { isValid: false, error: `Clinical note not found: ${noteId}` };
            }
            if (note.isSigned) {
                return { isValid: false, error: 'Clinical note is already signed' };
            }
            // Check if note has required content
            if (!note.subjective && !note.objective && !note.assessment && !note.plan) {
                return { isValid: false, error: 'Clinical note must have at least one section (subjective, objective, assessment, or plan) before signing' };
            }
            return { isValid: true };
        }
        catch (error) {
            logger.error('Error validating note for signing', { noteId: String(noteId) }, error);
            return { isValid: false, error: 'Error validating note' };
        }
    }
    /**
     * Validate therapist can sign note
     */
    async validateTherapistCanSign(noteId, therapistId) {
        try {
            const note = await this.prisma.clinicalNote.findUnique({
                where: { id: noteId },
                include: {
                    therapist: true,
                },
            });
            if (!note) {
                return { isValid: false, error: `Clinical note not found: ${noteId}` };
            }
            // Only the therapist who created the note can sign it
            if (note.therapistId !== therapistId) {
                return { isValid: false, error: 'Only the therapist who created the note can sign it' };
            }
            return { isValid: true };
        }
        catch (error) {
            logger.error('Error validating therapist signing permission', {
                noteId: String(noteId),
                therapistId: String(therapistId),
            }, error);
            return { isValid: false, error: 'Error validating signing permission' };
        }
    }
    /**
     * Validate addendum can be added
     */
    async validateAddendumCanBeAdded(noteId) {
        try {
            const note = await this.prisma.clinicalNote.findUnique({
                where: { id: noteId },
            });
            if (!note) {
                return { isValid: false, error: `Clinical note not found: ${noteId}` };
            }
            if (!note.isSigned) {
                return { isValid: false, error: 'Addendums can only be added to signed clinical notes' };
            }
            return { isValid: true };
        }
        catch (error) {
            logger.error('Error validating addendum', { noteId: String(noteId) }, error);
            return { isValid: false, error: 'Error validating addendum' };
        }
    }
    /**
     * Check for duplicate diagnoses
     */
    checkDuplicateDiagnoses(diagnoses) {
        const seen = new Set();
        const duplicates = [];
        diagnoses.forEach((code) => {
            if (seen.has(code)) {
                duplicates.push(code);
            }
            seen.add(code);
        });
        return { hasDuplicates: duplicates.length > 0, duplicates };
    }
    /**
     * Get audit trail for a clinical note
     */
    async getAuditTrail(noteId) {
        try {
            const note = await this.prisma.clinicalNote.findUnique({
                where: { id: noteId },
                include: {
                    therapist: {
                        select: {
                            id: true,
                            firstName: true,
                            lastName: true,
                            email: true,
                        },
                    },
                },
            });
            if (!note) {
                throw new Error(`Clinical note not found: ${noteId}`);
            }
            const auditTrail = {
                noteId: note.id,
                createdAt: note.createdAt,
                createdBy: note.therapist,
                lastUpdatedAt: note.updatedAt,
                isSigned: note.isSigned,
                signedAt: note.signedAt,
                signedBy: note.signedBy,
                addendumCount: note.addendums.length,
                addendums: note.addendums,
            };
            logger.info('Retrieved audit trail for clinical note', { noteId: String(noteId) });
            return auditTrail;
        }
        catch (error) {
            logger.error('Error retrieving audit trail', { noteId: String(noteId) }, error);
            throw error;
        }
    }
    /**
     * Validate note content completeness
     */
    validateNoteCompleteness(noteType, note) {
        const missingFields = [];
        if (noteType === 'SOAP') {
            if (!note.subjective)
                missingFields.push('subjective');
            if (!note.objective)
                missingFields.push('objective');
            if (!note.assessment)
                missingFields.push('assessment');
            if (!note.plan)
                missingFields.push('plan');
        }
        else if (noteType === 'DAP') {
            if (!note.description)
                missingFields.push('description');
            if (!note.assessment)
                missingFields.push('assessment');
            if (!note.plan)
                missingFields.push('plan');
        }
        else if (noteType === 'progress_note') {
            if (!note.assessment)
                missingFields.push('assessment');
            if (!note.plan)
                missingFields.push('plan');
        }
        return {
            isComplete: missingFields.length === 0,
            missingFields,
        };
    }
    /**
     * Get notes requiring signature
     */
    async getNotesRequiringSignature(therapistId) {
        try {
            const notes = await this.prisma.clinicalNote.findMany({
                where: {
                    therapistId,
                    isSigned: false,
                },
                include: {
                    appointment: true,
                    therapist: {
                        select: {
                            id: true,
                            firstName: true,
                            lastName: true,
                        },
                    },
                },
                orderBy: { createdAt: 'desc' },
            });
            logger.info('Retrieved notes requiring signature', {
                therapistId: String(therapistId),
                count: String(notes.length),
            });
            return notes;
        }
        catch (error) {
            logger.error('Error retrieving notes requiring signature', {
                therapistId: String(therapistId),
            }, error);
            throw error;
        }
    }
    /**
     * Get recently signed notes
     */
    async getRecentlySignedNotes(therapistId, days = 7) {
        try {
            const cutoffDate = new Date();
            cutoffDate.setDate(cutoffDate.getDate() - days);
            const notes = await this.prisma.clinicalNote.findMany({
                where: {
                    therapistId,
                    isSigned: true,
                    signedAt: {
                        gte: cutoffDate,
                    },
                },
                include: {
                    appointment: true,
                    therapist: {
                        select: {
                            id: true,
                            firstName: true,
                            lastName: true,
                        },
                    },
                },
                orderBy: { signedAt: 'desc' },
            });
            logger.info('Retrieved recently signed notes', {
                therapistId: String(therapistId),
                days,
                count: String(notes.length),
            });
            return notes;
        }
        catch (error) {
            logger.error('Error retrieving recently signed notes', {
                therapistId: String(therapistId),
                days,
            }, error);
            throw error;
        }
    }
    /**
     * Validate note can be updated
     */
    async validateNoteCanBeUpdated(noteId) {
        try {
            const note = await this.prisma.clinicalNote.findUnique({
                where: { id: noteId },
            });
            if (!note) {
                return { isValid: false, error: `Clinical note not found: ${noteId}` };
            }
            if (note.isSigned) {
                return { isValid: false, error: 'Signed clinical notes cannot be updated. Add an addendum instead.' };
            }
            return { isValid: true };
        }
        catch (error) {
            logger.error('Error validating note update', { noteId: String(noteId) }, error);
            return { isValid: false, error: 'Error validating note' };
        }
    }
    /**
     * Get notes by diagnosis for reporting
     */
    async getNotesByDiagnosisForReporting(diagnosisCode, organizationId) {
        try {
            const whereCondition = {
                diagnoses: {
                    has: diagnosisCode,
                },
            };
            if (organizationId) {
                whereCondition.organizationId = organizationId;
            }
            const notes = await this.prisma.clinicalNote.findMany({
                where: whereCondition,
                include: {
                    therapist: {
                        select: {
                            id: true,
                            firstName: true,
                            lastName: true,
                        },
                    },
                    appointment: true,
                },
                orderBy: { createdAt: 'desc' },
            });
            logger.info('Retrieved notes by diagnosis for reporting', {
                diagnosisCode,
                organizationId: organizationId ? String(organizationId) : 'all',
                count: String(notes.length),
            });
            return notes;
        }
        catch (error) {
            logger.error('Error retrieving notes by diagnosis', {
                diagnosisCode,
                organizationId: organizationId ? String(organizationId) : 'all',
            }, error);
            throw error;
        }
    }
}
exports.ClinicalNoteBusinessLogicService = ClinicalNoteBusinessLogicService;
//# sourceMappingURL=clinical-note-business-logic-service.js.map