import { PrismaClient } from '@prisma/client';
/**
 * SOAP note sections validation
 */
interface SOAPNote {
    subjective: string;
    objective: string;
    assessment: string;
    plan: string;
}
/**
 * DAP note sections validation
 */
interface DAPNote {
    description: string;
    assessment: string;
    plan: string;
}
/**
 * Clinical note business logic service
 * Handles validation, audit trails, and clinical workflows
 */
export declare class ClinicalNoteBusinessLogicService {
    private prisma;
    constructor(prisma: PrismaClient);
    /**
     * Validate diagnosis code format (ICD-10)
     */
    validateDiagnosisCode(code: string): {
        isValid: boolean;
        error?: string;
    };
    /**
     * Validate multiple diagnosis codes
     */
    validateDiagnosisCodes(codes: string[]): {
        isValid: boolean;
        errors: string[];
    };
    /**
     * Validate note type
     */
    validateNoteType(noteType: string): {
        isValid: boolean;
        error?: string;
    };
    /**
     * Validate SOAP note structure
     */
    validateSOAPNote(note: Partial<SOAPNote>): {
        isValid: boolean;
        errors: string[];
    };
    /**
     * Validate DAP note structure
     */
    validateDAPNote(note: Partial<DAPNote>): {
        isValid: boolean;
        errors: string[];
    };
    /**
     * Validate note can be signed
     */
    validateNoteCanBeSigned(noteId: number): Promise<{
        isValid: boolean;
        error?: string;
    }>;
    /**
     * Validate therapist can sign note
     */
    validateTherapistCanSign(noteId: number, therapistId: number): Promise<{
        isValid: boolean;
        error?: string;
    }>;
    /**
     * Validate addendum can be added
     */
    validateAddendumCanBeAdded(noteId: number): Promise<{
        isValid: boolean;
        error?: string;
    }>;
    /**
     * Check for duplicate diagnoses
     */
    checkDuplicateDiagnoses(diagnoses: string[]): {
        hasDuplicates: boolean;
        duplicates: string[];
    };
    /**
     * Get audit trail for a clinical note
     */
    getAuditTrail(noteId: number): Promise<any>;
    /**
     * Validate note content completeness
     */
    validateNoteCompleteness(noteType: string, note: any): {
        isComplete: boolean;
        missingFields: string[];
    };
    /**
     * Get notes requiring signature
     */
    getNotesRequiringSignature(therapistId: number): Promise<any[]>;
    /**
     * Get recently signed notes
     */
    getRecentlySignedNotes(therapistId: number, days?: number): Promise<any[]>;
    /**
     * Validate note can be updated
     */
    validateNoteCanBeUpdated(noteId: number): Promise<{
        isValid: boolean;
        error?: string;
    }>;
    /**
     * Get notes by diagnosis for reporting
     */
    getNotesByDiagnosisForReporting(diagnosisCode: string, organizationId?: number): Promise<any[]>;
}
export {};
//# sourceMappingURL=clinical-note-business-logic-service.d.ts.map