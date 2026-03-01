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
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiY2xpbmljYWwtbm90ZS1idXNpbmVzcy1sb2dpYy1zZXJ2aWNlLmpzIiwic291cmNlUm9vdCI6IiIsInNvdXJjZXMiOlsiY2xpbmljYWwtbm90ZS1idXNpbmVzcy1sb2dpYy1zZXJ2aWNlLnRzIl0sIm5hbWVzIjpbXSwibWFwcGluZ3MiOiI7OztBQUNBLDZDQUEwQztBQUUxQyxNQUFNLE1BQU0sR0FBRyxJQUFJLGVBQU0sQ0FBQyxrQ0FBa0MsQ0FBQyxDQUFDO0FBRTlEOzs7O0dBSUc7QUFDSCxNQUFNLGFBQWEsR0FBRywwQkFBMEIsQ0FBQztBQUVqRDs7R0FFRztBQUNILE1BQU0sZ0JBQWdCLEdBQUcsQ0FBQyxNQUFNLEVBQUUsS0FBSyxFQUFFLGVBQWUsQ0FBQyxDQUFDO0FBcUIxRDs7O0dBR0c7QUFDSCxNQUFhLGdDQUFnQztJQUczQyxZQUFZLE1BQW9CO1FBQzlCLElBQUksQ0FBQyxNQUFNLEdBQUcsTUFBTSxDQUFDO0lBQ3ZCLENBQUM7SUFFRDs7T0FFRztJQUNILHFCQUFxQixDQUFDLElBQVk7UUFDaEMsSUFBSSxDQUFDLElBQUksSUFBSSxPQUFPLElBQUksS0FBSyxRQUFRLEVBQUUsQ0FBQztZQUN0QyxPQUFPLEVBQUUsT0FBTyxFQUFFLEtBQUssRUFBRSxLQUFLLEVBQUUsMkNBQTJDLEVBQUUsQ0FBQztRQUNoRixDQUFDO1FBRUQsSUFBSSxDQUFDLGFBQWEsQ0FBQyxJQUFJLENBQUMsSUFBSSxDQUFDLEVBQUUsQ0FBQztZQUM5QixPQUFPO2dCQUNMLE9BQU8sRUFBRSxLQUFLO2dCQUNkLEtBQUssRUFBRSx5Q0FBeUMsSUFBSSxvRkFBb0Y7YUFDekksQ0FBQztRQUNKLENBQUM7UUFFRCxPQUFPLEVBQUUsT0FBTyxFQUFFLElBQUksRUFBRSxDQUFDO0lBQzNCLENBQUM7SUFFRDs7T0FFRztJQUNILHNCQUFzQixDQUFDLEtBQWU7UUFDcEMsTUFBTSxNQUFNLEdBQWEsRUFBRSxDQUFDO1FBRTVCLElBQUksQ0FBQyxLQUFLLENBQUMsT0FBTyxDQUFDLEtBQUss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QzVCLENBQUMsQ0FBQztZQUVILE9BQU8sS0FBSyxDQUFDO1FBQ2YsQ0FBQztRQUFDLE9BQU8sS0FBSyxFQUFFLENBQUM7WUFDZixNQUFNLENBQUMsS0FBSyxDQUFDLHFDQUFxQyxFQUFFO2dCQUNsRCxhQUFhO2dCQUNiLGNBQWMsRUFBRSxjQUFjLENBQUMsQ0FBQyxDQUFDLE1BQU0sQ0FBQyxjQUFjLENBQUMsQ0FBQyxDQUFDLENBQUMsS0FBSzthQUNoRSxFQUFFLEtBQWMsQ0FBQyxDQUFDO1lBQ25CLE1BQU0sS0FBSyxDQUFDO1FBQ2QsQ0FBQztJQUNILENBQUM7Q0FDRjtBQXZiRCw0RUF1YkMiLCJzb3VyY2VzQ29udGVudCI6WyJpbXBvcnQgeyBQcmlzbWFDbGllbnQgfSBmcm9tICdAcHJpc21hL2NsaWVudCc7XG5pbXBvcnQgeyBMb2dnZXIgfSBmcm9tICcuLi9zaGFyZWQvbG9nZ2VyJztcblxuY29uc3QgbG9nZ2VyID0gbmV3IExvZ2dlcignQ2xpbmljYWxOb3RlQnVzaW5lc3NMb2dpY1NlcnZpY2UnKTtcblxuLyoqXG4gKiBJQ0QtMTAgZGlhZ25vc2lzIGNvZGUgdmFsaWRhdGlvbiBwYXR0ZXJuXG4gKiBGb3JtYXQ6IExldHRlciBmb2xsb3dlZCBieSAyIGRpZ2l0cywgb3B0aW9uYWxseSBmb2xsb3dlZCBieSBkZWNpbWFsIGFuZCAxLTIgbW9yZSBkaWdpdHNcbiAqIEV4YW1wbGVzOiBGMzIuOSwgRTExLCBaNzkuNFxuICovXG5jb25zdCBJQ0QxMF9QQVRURVJOID0gL15bQS1aXVxcZHsyfShcXC5cXGR7MSwyfSk/JC87XG5cbi8qKlxuICogVmFsaWQgbm90ZSB0eXBlcyBmb3IgY2xpbmljYWwgZG9jdW1lbnRhdGlvblxuICovXG5jb25zdCBWQUxJRF9OT1RFX1RZUEVTID0gWydTT0FQJywgJ0RBUCcsICdwcm9ncmVzc19ub3RlJ107XG5cbi8qKlxuICogU09BUCBub3RlIHNlY3Rpb25zIHZhbGlkYXRpb25cbiAqL1xuaW50ZXJmYWNlIFNPQVBOb3RlIHtcbiAgc3ViamVjdGl2ZTogc3RyaW5nO1xuICBvYmplY3RpdmU6IHN0cmluZztcbiAgYXNzZXNzbWVudDogc3RyaW5nO1xuICBwbGFuOiBzdHJpbmc7XG59XG5cbi8qKlxuICogREFQIG5vdGUgc2VjdGlvbnMgdmFsaWRhdGlvblxuICovXG5pbnRlcmZhY2UgREFQTm90ZSB7XG4gIGRlc2NyaXB0aW9uOiBzdHJpbmc7XG4gIGFzc2Vzc21lbnQ6IHN0cmluZztcbiAgcGxhbjogc3RyaW5nO1xufVxuXG4vKipcbiAqIENsaW5pY2FsIG5vdGUgYnVzaW5lc3MgbG9naWMgc2VydmljZVxuICogSGFuZGxlcyB2YWxpZGF0aW9uLCBhdWRpdCB0cmFpbHMsIGFuZCBjbGluaWNhbCB3b3JrZmxvd3NcbiAqL1xuZXhwb3J0IGNsYXNzIENsaW5pY2FsTm90ZUJ1c2luZXNzTG9naWNTZXJ2aWNlIHtcbiAgcHJpdmF0ZSBwcmlzbWE6IFByaXNtYUNsaWVudDtcblxuICBjb25zdHJ1Y3RvcihwcmlzbWE6IFByaXNtYUNsaWVudCkge1xuICAgIHRoaXMucHJpc21hID0gcHJpc21hO1xuICB9XG5cbiAgLyoqXG4gICAqIFZhbGlkYXRlIGRpYWdub3NpcyBjb2RlIGZvcm1hdCAoSUNELTEwKVxuICAgKi9cbiAgdmFsaWRhdGVEaWFnbm9zaXNDb2RlKGNvZGU6IHN0cmluZyk6IHsgaXNWYWxpZDogYm9vbGVhbjsgZXJyb3I/OiBzdHJpbmcgfSB7XG4gICAgaWYgKCFjb2RlIHx8IHR5cGVvZiBjb2RlICE9PSAnc3RyaW5nJykge1xuICAgICAgcmV0dXJuIHsgaXNWYWxpZDogZmFsc2UsIGVycm9yOiAnRGlhZ25vc2lzIGNvZGUgbXVzdCBiZSBhIG5vbi1lbXB0eSBzdHJpbmcnIH07XG4gICAgfVxuXG4gICAgaWYgKCFJQ0QxMF9QQVRURVJOLnRlc3QoY29kZSkpIHtcbiAgICAgIHJldHVybiB7XG4gICAgICAgIGlzVmFsaWQ6IGZhbHNlLFxuICAgICAgICBlcnJvcjogYEludmFsaWQgSUNELTEwIGRpYWdub3NpcyBjb2RlIGZvcm1hdDogJHtjb2RlfS4gRXhwZWN0ZWQgZm9ybWF0OiBMZXR0ZXIgKyAyIGRpZ2l0cyArIG9wdGlvbmFsIGRlY2ltYWwgKyAxLTIgZGlnaXRzIChlLmcuLCBGMzIuOSlgLFxuICAgICAgfTtcbiAgICB9XG5cbiAgICByZXR1cm4geyBpc1ZhbGlkOiB0cnVlIH07XG4gIH1cblxuICAvKipcbiAgICogVmFsaWRhdGUgbXVsdGlwbGUgZGlhZ25vc2lzIGNvZGVzXG4gICAqL1xuICB2YWxpZGF0ZURpYWdub3Npc0NvZGVzKGNvZGVzOiBzdHJpbmdbXSk6IHsgaXNWYWxpZDogYm9vbGVhbjsgZXJyb3JzOiBzdHJpbmdbXSB9IHtcbiAgICBjb25zdCBlcnJvcnM6IHN0cmluZ1tdID0gW107XG5cbiAgICBpZiAoIUFycmF5LmlzQXJyYXkoY29kZXMpKSB7XG4gICAgICByZXR1cm4geyBpc1ZhbGlkOiBmYWxzZSwgZXJyb3JzOiBbJ0RpYWdub3NlcyBtdXN0IGJlIGFuIGFycmF5J10gfTtcbiAgICB9XG5cbiAgICBjb2Rlcy5mb3JFYWNoKChjb2RlKSA9PiB7XG4gICAgICBjb25zdCB2YWxpZGF0aW9uID0gdGhpcy52YWxpZGF0ZURpYWdub3Npc0NvZGUoY29kZSk7XG4gICAgICBpZiAoIXZhbGlkYXRpb24uaXNWYWxpZCkge1xuICAgICAgICBlcnJvcnMucHVzaCh2YWxpZGF0aW9uLmVycm9yIHx8ICdJbnZhbGlkIGRpYWdub3NpcyBjb2RlJyk7XG4gICAgICB9XG4gICAgfSk7XG5cbiAgICByZXR1cm4geyBpc1ZhbGlkOiBlcnJvcnMubGVuZ3RoID09PSAwLCBlcnJvcnMgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBWYWxpZGF0ZSBub3RlIHR5cGVcbiAgICovXG4gIHZhbGlkYXRlTm90ZVR5cGUobm90ZVR5cGU6IHN0cmluZyk6IHsgaXNWYWxpZDogYm9vbGVhbjsgZXJyb3I/OiBzdHJpbmcgfSB7XG4gICAgaWYgKCFub3RlVHlwZSB8fCAhVkFMSURfTk9URV9UWVBFUy5pbmNsdWRlcyhub3RlVHlwZSkpIHtcbiAgICAgIHJldHVybiB7XG4gICAgICAgIGlzVmFsaWQ6IGZhbHNlLFxuICAgICAgICBlcnJvcjogYEludmFsaWQgbm90ZSB0eXBlOiAke25vdGVUeXBlfS4gTXVzdCBiZSBvbmUgb2Y6ICR7VkFMSURfTk9URV9UWVBFUy5qb2luKCcsICcpfWAsXG4gICAgICB9O1xuICAgIH1cblxuICAgIHJldHVybiB7IGlzVmFsaWQ6IHRydWUgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBWYWxpZGF0ZSBTT0FQIG5vdGUgc3RydWN0dXJlXG4gICAqL1xuICB2YWxpZGF0ZVNPQVBOb3RlKG5vdGU6IFBhcnRpYWw8U09BUE5vdGU+KTogeyBpc1ZhbGlkOiBib29sZWFuOyBlcnJvcnM6IHN0cmluZ1tdIH0ge1xuICAgIGNvbnN0IGVycm9yczogc3RyaW5nW10gPSBbXTtcblxuICAgIC8vIEF0IGxlYXN0IG9uZSBzZWN0aW9uIHNob3VsZCBiZSBwcmVzZW50XG4gICAgaWYgKCFub3RlLnN1YmplY3RpdmUgJiYgIW5vdGUub2JqZWN0aXZlICYmICFub3RlLmFzc2Vzc21lbnQgJiYgIW5vdGUucGxhbikge1xuICAgICAgZXJyb3JzLnB1c2goJ0F0IGxlYXN0IG9uZSBTT0FQIHNlY3Rpb24gKHN1YmplY3RpdmUsIG9iamVjdGl2ZSwgYXNzZXNzbWVudCwgb3IgcGxhbikgbXVzdCBiZSBwcm92aWRlZCcpO1xuICAgIH1cblxuICAgIC8vIFZhbGlkYXRlIGluZGl2aWR1YWwgc2VjdGlvbnMgaWYgcHJlc2VudFxuICAgIGlmIChub3RlLnN1YmplY3RpdmUgJiYgdHlwZW9mIG5vdGUuc3ViamVjdGl2ZSAhPT0gJ3N0cmluZycpIHtcbiAgICAgIGVycm9ycy5wdXNoKCdTdWJqZWN0aXZlIG11c3QgYmUgYSBzdHJpbmcnKTtcbiAgICB9XG5cbiAgICBpZiAobm90ZS5vYmplY3RpdmUgJiYgdHlwZW9mIG5vdGUub2JqZWN0aXZlICE9PSAnc3RyaW5nJykge1xuICAgICAgZXJyb3JzLnB1c2goJ09iamVjdGl2ZSBtdXN0IGJlIGEgc3RyaW5nJyk7XG4gICAgfVxuXG4gICAgaWYgKG5vdGUuYXNzZXNzbWVudCAmJiB0eXBlb2Ygbm90ZS5hc3Nlc3NtZW50ICE9PSAnc3RyaW5nJykge1xuICAgICAgZXJyb3JzLnB1c2goJ0Fzc2Vzc21lbnQgbXVzdCBiZSBhIHN0cmluZycpO1xuICAgIH1cblxuICAgIGlmIChub3RlLnBsYW4gJiYgdHlwZW9mIG5vdGUucGxhbiAhPT0gJ3N0cmluZycpIHtcbiAgICAgIGVycm9ycy5wdXNoKCdQbGFuIG11c3QgYmUgYSBzdHJpbmcnKTtcbiAgICB9XG5cbiAgICByZXR1cm4geyBpc1ZhbGlkOiBlcnJvcnMubGVuZ3RoID09PSAwLCBlcnJvcnMgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBWYWxpZGF0ZSBEQVAgbm90ZSBzdHJ1Y3R1cmVcbiAgICovXG4gIHZhbGlkYXRlREFQTm90ZShub3RlOiBQYXJ0aWFsPERBUE5vdGU+KTogeyBpc1ZhbGlkOiBib29sZWFuOyBlcnJvcnM6IHN0cmluZ1tdIH0ge1xuICAgIGNvbnN0IGVycm9yczogc3RyaW5nW10gPSBbXTtcblxuICAgIC8vIEF0IGxlYXN0IG9uZSBzZWN0aW9uIHNob3VsZCBiZSBwcmVzZW50XG4gICAgaWYgKCFub3RlLmRlc2NyaXB0aW9uICYmICFub3RlLmFzc2Vzc21lbnQgJiYgIW5vdGUucGxhbikge1xuICAgICAgZXJyb3JzLnB1c2goJ0F0IGxlYXN0IG9uZSBEQVAgc2VjdGlvbiAoZGVzY3JpcHRpb24sIGFzc2Vzc21lbnQsIG9yIHBsYW4pIG11c3QgYmUgcHJvdmlkZWQnKTtcbiAgICB9XG5cbiAgICAvLyBWYWxpZGF0ZSBpbmRpdmlkdWFsIHNlY3Rpb25zIGlmIHByZXNlbnRcbiAgICBpZiAobm90ZS5kZXNjcmlwdGlvbiAmJiB0eXBlb2Ygbm90ZS5kZXNjcmlwdGlvbiAhPT0gJ3N0cmluZycpIHtcbiAgICAgIGVycm9ycy5wdXNoKCdEZXNjcmlwdGlvbiBtdXN0IGJlIGEgc3RyaW5nJyk7XG4gICAgfVxuXG4gICAgaWYgKG5vdGUuYXNzZXNzbWVudCAmJiB0eXBlb2Ygbm90ZS5hc3Nlc3NtZW50ICE9PSAnc3RyaW5nJykge1xuICAgICAgZXJyb3JzLnB1c2goJ0Fzc2Vzc21lbnQgbXVzdCBiZSBhIHN0cmluZycpO1xuICAgIH1cblxuICAgIGlmIChub3RlLnBsYW4gJiYgdHlwZW9mIG5vdGUucGxhbiAhPT0gJ3N0cmluZycpIHtcbiAgICAgIGVycm9ycy5wdXNoKCdQbGFuIG11c3QgYmUgYSBzdHJpbmcnKTtcbiAgICB9XG5cbiAgICByZXR1cm4geyBpc1ZhbGlkOiBlcnJvcnMubGVuZ3RoID09PSAwLCBlcnJvcnMgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBWYWxpZGF0ZSBub3RlIGNhbiBiZSBzaWduZWRcbiAgICovXG4gIGFzeW5jIHZhbGlkYXRlTm90ZUNhbkJlU2lnbmVkKG5vdGVJZDogbnVtYmVyKTogUHJvbWlzZTx7IGlzVmFsaWQ6IGJvb2xlYW47IGVycm9yPzogc3RyaW5nIH0+IHtcbiAgICB0cnkge1xuICAgICAgY29uc3Qgbm90ZSA9IGF3YWl0IHRoaXMucHJpc21hLmNsaW5pY2FsTm90ZS5maW5kVW5pcXVlKHtcbiAgICAgICAgd2hlcmU6IHsgaWQ6IG5vdGVJZCB9LFxuICAgICAgfSk7XG5cbiAgICAgIGlmICghbm90ZSkge1xuICAgICAgICByZXR1cm4geyBpc1ZhbGlkOiBmYWxzZSwgZXJyb3I6IGBDbGluaWNhbCBub3RlIG5vdCBmb3VuZDogJHtub3RlSWR9YCB9O1xuICAgICAgfVxuXG4gICAgICBpZiAobm90ZS5pc1NpZ25lZCkge1xuICAgICAgICByZXR1cm4geyBpc1ZhbGlkOiBmYWxzZSwgZXJyb3I6ICdDbGluaWNhbCBub3RlIGlzIGFscmVhZHkgc2lnbmVkJyB9O1xuICAgICAgfVxuXG4gICAgICAvLyBDaGVjayBpZiBub3RlIGhhcyByZXF1aXJlZCBjb250ZW50XG4gICAgICBpZiAoIW5vdGUuc3ViamVjdGl2ZSAmJiAhbm90ZS5vYmplY3RpdmUgJiYgIW5vdGUuYXNzZXNzbWVudCAmJiAhbm90ZS5wbGFuKSB7XG4gICAgICAgIHJldHVybiB7IGlzVmFsaWQ6IGZhbHNlLCBlcnJvcjogJ0NsaW5pY2FsIG5vdGUgbXVzdCBoYXZlIGF0IGxlYXN0IG9uZSBzZWN0aW9uIChzdWJqZWN0aXZlLCBvYmplY3RpdmUsIGFzc2Vzc21lbnQsIG9yIHBsYW4pIGJlZm9yZSBzaWduaW5nJyB9O1xuICAgICAgfVxuXG4gICAgICByZXR1cm4geyBpc1ZhbGlkOiB0cnVlIH07XG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIGxvZ2dlci5lcnJvcignRXJyb3IgdmFsaWRhdGluZyBub3RlIGZvciBzaWduaW5nJywgeyBub3RlSWQ6IFN0cmluZyhub3RlSWQpIH0sIGVycm9yIGFzIEVycm9yKTtcbiAgICAgIHJldHVybiB7IGlzVmFsaWQ6IGZhbHNlLCBlcnJvcjogJ0Vycm9yIHZhbGlkYXRpbmcgbm90ZScgfTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogVmFsaWRhdGUgdGhlcmFwaXN0IGNhbiBzaWduIG5vdGVcbiAgICovXG4gIGFzeW5jIHZhbGlkYXRlVGhlcmFwaXN0Q2FuU2lnbihub3RlSWQ6IG51bWJlciwgdGhlcmFwaXN0SWQ6IG51bWJlcik6IFByb21pc2U8eyBpc1ZhbGlkOiBib29sZWFuOyBlcnJvcj86IHN0cmluZyB9PiB7XG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IG5vdGUgPSBhd2FpdCB0aGlzLnByaXNtYS5jbGluaWNhbE5vdGUuZmluZFVuaXF1ZSh7XG4gICAgICAgIHdoZXJlOiB7IGlkOiBub3RlSWQgfSxcbiAgICAgICAgaW5jbHVkZToge1xuICAgICAgICAgIHRoZXJhcGlzdDogdHJ1ZSxcbiAgICAgICAgfSxcbiAgICAgIH0pO1xuXG4gICAgICBpZiAoIW5vdGUpIHtcbiAgICAgICAgcmV0dXJuIHsgaXNWYWxpZDogZmFsc2UsIGVycm9yOiBgQ2xpbmljYWwgbm90ZSBub3QgZm91bmQ6ICR7bm90ZUlkfWAgfTtcbiAgICAgIH1cblxuICAgICAgLy8gT25seSB0aGUgdGhlcmFwaXN0IHdobyBjcmVhdGVkIHRoZSBub3RlIGNhbiBzaWduIGl0XG4gICAgICBpZiAobm90ZS50aGVyYXBpc3RJZCAhPT0gdGhlcmFwaXN0SWQpIHtcbiAgICAgICAgcmV0dXJuIHsgaXNWYWxpZDogZmFsc2UsIGVycm9yOiAnT25seSB0aGUgdGhlcmFwaXN0IHdobyBjcmVhdGVkIHRoZSBub3RlIGNhbiBzaWduIGl0JyB9O1xuICAgICAgfVxuXG4gICAgICByZXR1cm4geyBpc1ZhbGlkOiB0cnVlIH07XG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIGxvZ2dlci5lcnJvcignRXJyb3IgdmFsaWRhdGluZyB0aGVyYXBpc3Qgc2lnbmluZyBwZXJtaXNzaW9uJywge1xuICAgICAgICBub3RlSWQ6IFN0cmluZyhub3RlSWQpLFxuICAgICAgICB0aGVyYXBpc3RJZDogU3RyaW5nKHRoZXJhcGlzdElkKSxcbiAgICAgIH0sIGVycm9yIGFzIEVycm9yKTtcbiAgICAgIHJldHVybiB7IGlzVmFsaWQ6IGZhbHNlLCBlcnJvcjogJ0Vycm9yIHZhbGlkYXRpbmcgc2lnbmluZyBwZXJtaXNzaW9uJyB9O1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBWYWxpZGF0ZSBhZGRlbmR1bSBjYW4gYmUgYWRkZWRcbiAgICovXG4gIGFzeW5jIHZhbGlkYXRlQWRkZW5kdW1DYW5CZUFkZGVkKG5vdGVJZDogbnVtYmVyKTogUHJvbWlzZTx7IGlzVmFsaWQ6IGJvb2xlYW47IGVycm9yPzogc3RyaW5nIH0+IHtcbiAgICB0cnkge1xuICAgICAgY29uc3Qgbm90ZSA9IGF3YWl0IHRoaXMucHJpc21hLmNsaW5pY2FsTm90ZS5maW5kVW5pcXVlKHtcbiAgICAgICAgd2hlcmU6IHsgaWQ6IG5vdGVJZCB9LFxuICAgICAgfSk7XG5cbiAgICAgIGlmICghbm90ZSkge1xuICAgICAgICByZXR1cm4geyBpc1ZhbGlkOiBmYWxzZSwgZXJyb3I6IGBDbGluaWNhbCBub3RlIG5vdCBmb3VuZDogJHtub3RlSWR9YCB9O1xuICAgICAgfVxuXG4gICAgICBpZiAoIW5vdGUuaXNTaWduZWQpIHtcbiAgICAgICAgcmV0dXJuIHsgaXNWYWxpZDogZmFsc2UsIGVycm9yOiAnQWRkZW5kdW1zIGNhbiBvbmx5IGJlIGFkZGVkIHRvIHNpZ25lZCBjbGluaWNhbCBub3RlcycgfTtcbiAgICAgIH1cblxuICAgICAgcmV0dXJuIHsgaXNWYWxpZDogdHJ1ZSB9O1xuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBsb2dnZXIuZXJyb3IoJ0Vycm9yIHZhbGlkYXRpbmcgYWRkZW5kdW0nLCB7IG5vdGVJZDogU3RyaW5nKG5vdGVJZCkgfSwgZXJyb3IgYXMgRXJyb3IpO1xuICAgICAgcmV0dXJuIHsgaXNWYWxpZDogZmFsc2UsIGVycm9yOiAnRXJyb3IgdmFsaWRhdGluZyBhZGRlbmR1bScgfTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogQ2hlY2sgZm9yIGR1cGxpY2F0ZSBkaWFnbm9zZXNcbiAgICovXG4gIGNoZWNrRHVwbGljYXRlRGlhZ25vc2VzKGRpYWdub3Nlczogc3RyaW5nW10pOiB7IGhhc0R1cGxpY2F0ZXM6IGJvb2xlYW47IGR1cGxpY2F0ZXM6IHN0cmluZ1tdIH0ge1xuICAgIGNvbnN0IHNlZW4gPSBuZXcgU2V0PHN0cmluZz4oKTtcbiAgICBjb25zdCBkdXBsaWNhdGVzOiBzdHJpbmdbXSA9IFtdO1xuXG4gICAgZGlhZ25vc2VzLmZvckVhY2goKGNvZGUpID0+IHtcbiAgICAgIGlmIChzZWVuLmhhcyhjb2RlKSkge1xuICAgICAgICBkdXBsaWNhdGVzLnB1c2goY29kZSk7XG4gICAgICB9XG4gICAgICBzZWVuLmFkZChjb2RlKTtcbiAgICB9KTtcblxuICAgIHJldHVybiB7IGhhc0R1cGxpY2F0ZXM6IGR1cGxpY2F0ZXMubGVuZ3RoID4gMCwgZHVwbGljYXRlcyB9O1xuICB9XG5cbiAgLyoqXG4gICAqIEdldCBhdWRpdCB0cmFpbCBmb3IgYSBjbGluaWNhbCBub3RlXG4gICAqL1xuICBhc3luYyBnZXRBdWRpdFRyYWlsKG5vdGVJZDogbnVtYmVyKTogUHJvbWlzZTxhbnk+IHtcbiAgICB0cnkge1xuICAgICAgY29uc3Qgbm90ZSA9IGF3YWl0IHRoaXMucHJpc21hLmNsaW5pY2FsTm90ZS5maW5kVW5pcXVlKHtcbiAgICAgICAgd2hlcmU6IHsgaWQ6IG5vdGVJZCB9LFxuICAgICAgICBpbmNsdWRlOiB7XG4gICAgICAgICAgdGhlcmFwaXN0OiB7XG4gICAgICAgICAgICBzZWxlY3Q6IHtcbiAgICAgICAgICAgICAgaWQ6IHRydWUsXG4gICAgICAgICAgICAgIGZpcnN0TmFtZTogdHJ1ZSxcbiAgICAgICAgICAgICAgbGFzdE5hbWU6IHRydWUsXG4gICAgICAgICAgICAgIGVtYWlsOiB0cnVlLFxuICAgICAgICAgICAgfSxcbiAgICAgICAgICB9LFxuICAgICAgICB9LFxuICAgICAgfSk7XG5cbiAgICAgIGlmICghbm90ZSkge1xuICAgICAgICB0aHJvdyBuZXcgRXJyb3IoYENsaW5pY2FsIG5vdGUgbm90IGZvdW5kOiAke25vdGVJZH1gKTtcbiAgICAgIH1cblxuICAgICAgY29uc3QgYXVkaXRUcmFpbCA9IHtcbiAgICAgICAgbm90ZUlkOiBub3RlLmlkLFxuICAgICAgICBjcmVhdGVkQXQ6IG5vdGUuY3JlYXRlZEF0LFxuICAgICAgICBjcmVhdGVkQnk6IG5vdGUudGhlcmFwaXN0LFxuICAgICAgICBsYXN0VXBkYXRlZEF0OiBub3RlLnVwZGF0ZWRBdCxcbiAgICAgICAgaXNTaWduZWQ6IG5vdGUuaXNTaWduZWQsXG4gICAgICAgIHNpZ25lZEF0OiBub3RlLnNpZ25lZEF0LFxuICAgICAgICBzaWduZWRCeTogbm90ZS5zaWduZWRCeSxcbiAgICAgICAgYWRkZW5kdW1Db3VudDogbm90ZS5hZGRlbmR1bXMubGVuZ3RoLFxuICAgICAgICBhZGRlbmR1bXM6IG5vdGUuYWRkZW5kdW1zLFxuICAgICAgfTtcblxuICAgICAgbG9nZ2VyLmluZm8oJ1JldHJpZXZlZCBhdWRpdCB0cmFpbCBmb3IgY2xpbmljYWwgbm90ZScsIHsgbm90ZUlkOiBTdHJpbmcobm90ZUlkKSB9KTtcblxuICAgICAgcmV0dXJuIGF1ZGl0VHJhaWw7XG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIGxvZ2dlci5lcnJvcignRXJyb3IgcmV0cmlldmluZyBhdWRpdCB0cmFpbCcsIHsgbm90ZUlkOiBTdHJpbmcobm90ZUlkKSB9LCBlcnJvciBhcyBFcnJvcik7XG4gICAgICB0aHJvdyBlcnJvcjtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogVmFsaWRhdGUgbm90ZSBjb250ZW50IGNvbXBsZXRlbmVzc1xuICAgKi9cbiAgdmFsaWRhdGVOb3RlQ29tcGxldGVuZXNzKG5vdGVUeXBlOiBzdHJpbmcsIG5vdGU6IGFueSk6IHsgaXNDb21wbGV0ZTogYm9vbGVhbjsgbWlzc2luZ0ZpZWxkczogc3RyaW5nW10gfSB7XG4gICAgY29uc3QgbWlzc2luZ0ZpZWxkczogc3RyaW5nW10gPSBbXTtcblxuICAgIGlmIChub3RlVHlwZSA9PT0gJ1NPQVAnKSB7XG4gICAgICBpZiAoIW5vdGUuc3ViamVjdGl2ZSkgbWlzc2luZ0ZpZWxkcy5wdXNoKCdzdWJqZWN0aXZlJyk7XG4gICAgICBpZiAoIW5vdGUub2JqZWN0aXZlKSBtaXNzaW5nRmllbGRzLnB1c2goJ29iamVjdGl2ZScpO1xuICAgICAgaWYgKCFub3RlLmFzc2Vzc21lbnQpIG1pc3NpbmdGaWVsZHMucHVzaCgnYXNzZXNzbWVudCcpO1xuICAgICAgaWYgKCFub3RlLnBsYW4pIG1pc3NpbmdGaWVsZHMucHVzaCgncGxhbicpO1xuICAgIH0gZWxzZSBpZiAobm90ZVR5cGUgPT09ICdEQVAnKSB7XG4gICAgICBpZiAoIW5vdGUuZGVzY3JpcHRpb24pIG1pc3NpbmdGaWVsZHMucHVzaCgnZGVzY3JpcHRpb24nKTtcbiAgICAgIGlmICghbm90ZS5hc3Nlc3NtZW50KSBtaXNzaW5nRmllbGRzLnB1c2goJ2Fzc2Vzc21lbnQnKTtcbiAgICAgIGlmICghbm90ZS5wbGFuKSBtaXNzaW5nRmllbGRzLnB1c2goJ3BsYW4nKTtcbiAgICB9IGVsc2UgaWYgKG5vdGVUeXBlID09PSAncHJvZ3Jlc3Nfbm90ZScpIHtcbiAgICAgIGlmICghbm90ZS5hc3Nlc3NtZW50KSBtaXNzaW5nRmllbGRzLnB1c2goJ2Fzc2Vzc21lbnQnKTtcbiAgICAgIGlmICghbm90ZS5wbGFuKSBtaXNzaW5nRmllbGRzLnB1c2goJ3BsYW4nKTtcbiAgICB9XG5cbiAgICByZXR1cm4ge1xuICAgICAgaXNDb21wbGV0ZTogbWlzc2luZ0ZpZWxkcy5sZW5ndGggPT09IDAsXG4gICAgICBtaXNzaW5nRmllbGRzLFxuICAgIH07XG4gIH1cblxuICAvKipcbiAgICogR2V0IG5vdGVzIHJlcXVpcmluZyBzaWduYXR1cmVcbiAgICovXG4gIGFzeW5jIGdldE5vdGVzUmVxdWlyaW5nU2lnbmF0dXJlKHRoZXJhcGlzdElkOiBudW1iZXIpOiBQcm9taXNlPGFueVtdPiB7XG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IG5vdGVzID0gYXdhaXQgdGhpcy5wcmlzbWEuY2xpbmljYWxOb3RlLmZpbmRNYW55KHtcbiAgICAgICAgd2hlcmU6IHtcbiAgICAgICAgICB0aGVyYXBpc3RJZCxcbiAgICAgICAgICBpc1NpZ25lZDogZmFsc2UsXG4gICAgICAgIH0sXG4gICAgICAgIGluY2x1ZGU6IHtcbiAgICAgICAgICBhcHBvaW50bWVudDogdHJ1ZSxcbiAgICAgICAgICB0aGVyYXBpc3Q6IHtcbiAgICAgICAgICAgIHNlbGVjdDoge1xuICAgICAgICAgICAgICBpZDogdHJ1ZSxcbiAgICAgICAgICAgICAgZmlyc3ROYW1lOiB0cnVlLFxuICAgICAgICAgICAgICBsYXN0TmFtZTogdHJ1ZSxcbiAgICAgICAgICAgIH0sXG4gICAgICAgICAgfSxcbiAgICAgICAgfSxcbiAgICAgICAgb3JkZXJCeTogeyBjcmVhdGVkQXQ6ICdkZXNjJyB9LFxuICAgICAgfSk7XG5cbiAgICAgIGxvZ2dlci5pbmZvKCdSZXRyaWV2ZWQgbm90ZXMgcmVxdWlyaW5nIHNpZ25hdHVyZScsIHtcbiAgICAgICAgdGhlcmFwaXN0SWQ6IFN0cmluZyh0aGVyYXBpc3RJZCksXG4gICAgICAgIGNvdW50OiBTdHJpbmcobm90ZXMubGVuZ3RoKSxcbiAgICAgIH0pO1xuXG4gICAgICByZXR1cm4gbm90ZXM7XG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIGxvZ2dlci5lcnJvcignRXJyb3IgcmV0cmlldmluZyBub3RlcyByZXF1aXJpbmcgc2lnbmF0dXJlJywge1xuICAgICAgICB0aGVyYXBpc3RJZDogU3RyaW5nKHRoZXJhcGlzdElkKSxcbiAgICAgIH0sIGVycm9yIGFzIEVycm9yKTtcbiAgICAgIHRocm93IGVycm9yO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBHZXQgcmVjZW50bHkgc2lnbmVkIG5vdGVzXG4gICAqL1xuICBhc3luYyBnZXRSZWNlbnRseVNpZ25lZE5vdGVzKHRoZXJhcGlzdElkOiBudW1iZXIsIGRheXM6IG51bWJlciA9IDcpOiBQcm9taXNlPGFueVtdPiB7XG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IGN1dG9mZkRhdGUgPSBuZXcgRGF0ZSgpO1xuICAgICAgY3V0b2ZmRGF0ZS5zZXREYXRlKGN1dG9mZkRhdGUuZ2V0RGF0ZSgpIC0gZGF5cyk7XG5cbiAgICAgIGNvbnN0IG5vdGVzID0gYXdhaXQgdGhpcy5wcmlzbWEuY2xpbmljYWxOb3RlLmZpbmRNYW55KHtcbiAgICAgICAgd2hlcmU6IHtcbiAgICAgICAgICB0aGVyYXBpc3RJZCxcbiAgICAgICAgICBpc1NpZ25lZDogdHJ1ZSxcbiAgICAgICAgICBzaWduZWRBdDoge1xuICAgICAgICAgICAgZ3RlOiBjdXRvZmZEYXRlLFxuICAgICAgICAgIH0sXG4gICAgICAgIH0sXG4gICAgICAgIGluY2x1ZGU6IHtcbiAgICAgICAgICBhcHBvaW50bWVudDogdHJ1ZSxcbiAgICAgICAgICB0aGVyYXBpc3Q6IHtcbiAgICAgICAgICAgIHNlbGVjdDoge1xuICAgICAgICAgICAgICBpZDogdHJ1ZSxcbiAgICAgICAgICAgICAgZmlyc3ROYW1lOiB0cnVlLFxuICAgICAgICAgICAgICBsYXN0TmFtZTogdHJ1ZSxcbiAgICAgICAgICAgIH0sXG4gICAgICAgICAgfSxcbiAgICAgICAgfSxcbiAgICAgICAgb3JkZXJCeTogeyBzaWduZWRBdDogJ2Rlc2MnIH0sXG4gICAgICB9KTtcblxuICAgICAgbG9nZ2VyLmluZm8oJ1JldHJpZXZlZCByZWNlbnRseSBzaWduZWQgbm90ZXMnLCB7XG4gICAgICAgIHRoZXJhcGlzdElkOiBTdHJpbmcodGhlcmFwaXN0SWQpLFxuICAgICAgICBkYXlzLFxuICAgICAgICBjb3VudDogU3RyaW5nKG5vdGVzLmxlbmd0aCksXG4gICAgICB9KTtcblxuICAgICAgcmV0dXJuIG5vdGVzO1xuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBsb2dnZXIuZXJyb3IoJ0Vycm9yIHJldHJpZXZpbmcgcmVjZW50bHkgc2lnbmVkIG5vdGVzJywge1xuICAgICAgICB0aGVyYXBpc3RJZDogU3RyaW5nKHRoZXJhcGlzdElkKSxcbiAgICAgICAgZGF5cyxcbiAgICAgIH0sIGVycm9yIGFzIEVycm9yKTtcbiAgICAgIHRocm93IGVycm9yO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBWYWxpZGF0ZSBub3RlIGNhbiBiZSB1cGRhdGVkXG4gICAqL1xuICBhc3luYyB2YWxpZGF0ZU5vdGVDYW5CZVVwZGF0ZWQobm90ZUlkOiBudW1iZXIpOiBQcm9taXNlPHsgaXNWYWxpZDogYm9vbGVhbjsgZXJyb3I/OiBzdHJpbmcgfT4ge1xuICAgIHRyeSB7XG4gICAgICBjb25zdCBub3RlID0gYXdhaXQgdGhpcy5wcmlzbWEuY2xpbmljYWxOb3RlLmZpbmRVbmlxdWUoe1xuICAgICAgICB3aGVyZTogeyBpZDogbm90ZUlkIH0sXG4gICAgICB9KTtcblxuICAgICAgaWYgKCFub3RlKSB7XG4gICAgICAgIHJldHVybiB7IGlzVmFsaWQ6IGZhbHNlLCBlcnJvcjogYENsaW5pY2FsIG5vdGUgbm90IGZvdW5kOiAke25vdGVJZH1gIH07XG4gICAgICB9XG5cbiAgICAgIGlmIChub3RlLmlzU2lnbmVkKSB7XG4gICAgICAgIHJldHVybiB7IGlzVmFsaWQ6IGZhbHNlLCBlcnJvcjogJ1NpZ25lZCBjbGluaWNhbCBub3RlcyBjYW5ub3QgYmUgdXBkYXRlZC4gQWRkIGFuIGFkZGVuZHVtIGluc3RlYWQuJyB9O1xuICAgICAgfVxuXG4gICAgICByZXR1cm4geyBpc1ZhbGlkOiB0cnVlIH07XG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIGxvZ2dlci5lcnJvcignRXJyb3IgdmFsaWRhdGluZyBub3RlIHVwZGF0ZScsIHsgbm90ZUlkOiBTdHJpbmcobm90ZUlkKSB9LCBlcnJvciBhcyBFcnJvcik7XG4gICAgICByZXR1cm4geyBpc1ZhbGlkOiBmYWxzZSwgZXJyb3I6ICdFcnJvciB2YWxpZGF0aW5nIG5vdGUnIH07XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEdldCBub3RlcyBieSBkaWFnbm9zaXMgZm9yIHJlcG9ydGluZ1xuICAgKi9cbiAgYXN5bmMgZ2V0Tm90ZXNCeURpYWdub3Npc0ZvclJlcG9ydGluZyhkaWFnbm9zaXNDb2RlOiBzdHJpbmcsIG9yZ2FuaXphdGlvbklkPzogbnVtYmVyKTogUHJvbWlzZTxhbnlbXT4ge1xuICAgIHRyeSB7XG4gICAgICBjb25zdCB3aGVyZUNvbmRpdGlvbjogYW55ID0ge1xuICAgICAgICBkaWFnbm9zZXM6IHtcbiAgICAgICAgICBoYXM6IGRpYWdub3Npc0NvZGUsXG4gICAgICAgIH0sXG4gICAgICB9O1xuXG4gICAgICBpZiAob3JnYW5pemF0aW9uSWQpIHtcbiAgICAgICAgd2hlcmVDb25kaXRpb24ub3JnYW5pemF0aW9uSWQgPSBvcmdhbml6YXRpb25JZDtcbiAgICAgIH1cblxuICAgICAgY29uc3Qgbm90ZXMgPSBhd2FpdCB0aGlzLnByaXNtYS5jbGluaWNhbE5vdGUuZmluZE1hbnkoe1xuICAgICAgICB3aGVyZTogd2hlcmVDb25kaXRpb24sXG4gICAgICAgIGluY2x1ZGU6IHtcbiAgICAgICAgICB0aGVyYXBpc3Q6IHtcbiAgICAgICAgICAgIHNlbGVjdDoge1xuICAgICAgICAgICAgICBpZDogdHJ1ZSxcbiAgICAgICAgICAgICAgZmlyc3ROYW1lOiB0cnVlLFxuICAgICAgICAgICAgICBsYXN0TmFtZTogdHJ1ZSxcbiAgICAgICAgICAgIH0sXG4gICAgICAgICAgfSxcbiAgICAgICAgICBhcHBvaW50bWVudDogdHJ1ZSxcbiAgICAgICAgfSxcbiAgICAgICAgb3JkZXJCeTogeyBjcmVhdGVkQXQ6ICdkZXNjJyB9LFxuICAgICAgfSk7XG5cbiAgICAgIGxvZ2dlci5pbmZvKCdSZXRyaWV2ZWQgbm90ZXMgYnkgZGlhZ25vc2lzIGZvciByZXBvcnRpbmcnLCB7XG4gICAgICAgIGRpYWdub3Npc0NvZGUsXG4gICAgICAgIG9yZ2FuaXphdGlvbklkOiBvcmdhbml6YXRpb25JZCA/IFN0cmluZyhvcmdhbml6YXRpb25JZCkgOiAnYWxsJyxcbiAgICAgICAgY291bnQ6IFN0cmluZyhub3Rlcy5sZW5ndGgpLFxuICAgICAgfSk7XG5cbiAgICAgIHJldHVybiBub3RlcztcbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgbG9nZ2VyLmVycm9yKCdFcnJvciByZXRyaWV2aW5nIG5vdGVzIGJ5IGRpYWdub3NpcycsIHtcbiAgICAgICAgZGlhZ25vc2lzQ29kZSxcbiAgICAgICAgb3JnYW5pemF0aW9uSWQ6IG9yZ2FuaXphdGlvbklkID8gU3RyaW5nKG9yZ2FuaXphdGlvbklkKSA6ICdhbGwnLFxuICAgICAgfSwgZXJyb3IgYXMgRXJyb3IpO1xuICAgICAgdGhyb3cgZXJyb3I7XG4gICAgfVxuICB9XG59XG4iXX0=