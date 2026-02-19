/**
 * Clinical Note Service Layer
 * Handles all database operations for clinical notes
 * Abstracts Prisma queries from Lambda handlers
 */
import { PrismaClient, ClinicalNote } from '@prisma/client';
export interface CreateClinicalNoteInput {
    therapistId: number;
    clientId?: number;
    appointmentId?: number;
    organizationId?: number;
    noteType: string;
    subjective?: string;
    objective?: string;
    assessment?: string;
    plan?: string;
    diagnoses?: string[];
}
export interface UpdateClinicalNoteInput {
    subjective?: string;
    objective?: string;
    assessment?: string;
    plan?: string;
    diagnoses?: string[];
}
export interface SignClinicalNoteInput {
    signedBy: number;
}
export interface AddAddendumInput {
    content: string;
    addedBy: number;
}
export declare class ClinicalNoteService {
    private prisma;
    constructor(prisma: PrismaClient);
    /**
     * Create a new clinical note
     */
    createClinicalNote(data: CreateClinicalNoteInput): Promise<ClinicalNote>;
    /**
     * Get all clinical notes with pagination
     */
    getClinicalNotes(limit?: number, offset?: number, filters?: {
        therapistId?: number;
        clientId?: number;
        noteType?: string;
    }): Promise<{
        notes: ClinicalNote[];
        total: number;
    }>;
    /**
     * Get clinical note by ID
     */
    getClinicalNoteById(id: number): Promise<ClinicalNote | null>;
    /**
     * Get clinical notes for a therapist
     */
    getTherapistNotes(therapistId: number, limit?: number, filters?: {
        noteType?: string;
        isSigned?: boolean;
    }): Promise<ClinicalNote[]>;
    /**
     * Find clinical notes by therapist
     */
    findByTherapist(therapistId: number): Promise<ClinicalNote[]>;
    /**
     * Get clinical notes for a client
     */
    getClientNotes(clientId: number, limit?: number, filters?: {
        noteType?: string;
        isSigned?: boolean;
    }): Promise<ClinicalNote[]>;
    /**
     * Find clinical notes by client
     */
    findByClient(clientId: number): Promise<ClinicalNote[]>;
    /**
     * Get clinical notes for an appointment
     */
    getAppointmentNotes(appointmentId: number): Promise<ClinicalNote[]>;
    /**
     * Find clinical notes by appointment
     */
    findByAppointment(appointmentId: number): Promise<ClinicalNote[]>;
    /**
     * Update clinical note
     */
    updateClinicalNote(id: number, data: UpdateClinicalNoteInput): Promise<ClinicalNote>;
    /**
     * Sign clinical note
     */
    signClinicalNote(id: number, data: SignClinicalNoteInput): Promise<ClinicalNote>;
    /**
     * Add addendum to clinical note
     */
    addAddendum(id: number, data: AddAddendumInput): Promise<ClinicalNote>;
    /**
     * Delete clinical note
     */
    deleteClinicalNote(id: number): Promise<ClinicalNote>;
    /**
     * Get unsigned clinical notes for a therapist
     */
    getUnsignedNotes(therapistId: number, limit?: number): Promise<ClinicalNote[]>;
    /**
     * Get signed clinical notes for a therapist
     */
    getSignedNotes(therapistId: number, limit?: number): Promise<ClinicalNote[]>;
    /**
     * Get clinical notes by type
     */
    getNotesByType(noteType: string, limit?: number): Promise<ClinicalNote[]>;
    /**
     * Find clinical notes by type
     */
    findByNoteType(noteType: string): Promise<ClinicalNote[]>;
    /**
     * Get clinical notes with specific diagnosis
     */
    getNotesByDiagnosis(diagnosis: string, limit?: number): Promise<ClinicalNote[]>;
    /**
     * Find clinical notes by diagnosis
     */
    findByDiagnosis(diagnosis: string): Promise<ClinicalNote[]>;
    /**
     * Find all signed clinical notes
     */
    findSignedNotes(): Promise<ClinicalNote[]>;
    /**
     * Check if clinical note exists
     */
    clinicalNoteExists(id: number): Promise<boolean>;
    /**
     * Get clinical note count
     */
    getClinicalNoteCount(): Promise<number>;
    /**
     * Get clinical notes created in date range
     */
    getNotesByDateRange(startDate: Date, endDate: Date, limit?: number): Promise<ClinicalNote[]>;
    /**
     * Get clinical notes for therapist in date range
     */
    getTherapistNotesByDateRange(therapistId: number, startDate: Date, endDate: Date, limit?: number): Promise<ClinicalNote[]>;
    /**
     * Update diagnoses for clinical note
     */
    updateDiagnoses(id: number, diagnoses: string[]): Promise<ClinicalNote>;
    /**
     * Add diagnosis to clinical note
     */
    addDiagnosis(id: number, diagnosis: string): Promise<ClinicalNote>;
    /**
     * Remove diagnosis from clinical note
     */
    removeDiagnosis(id: number, diagnosis: string): Promise<ClinicalNote>;
}
//# sourceMappingURL=clinical-note-service.d.ts.map