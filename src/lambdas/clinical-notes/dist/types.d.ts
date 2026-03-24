export interface ClinicalNoteCreateRequest {
    appointmentId?: number;
    therapistId: number;
    clientId?: number;
    organizationId?: number;
    noteType: 'SOAP' | 'DAP' | 'progress_note';
    subjective?: string;
    objective?: string;
    assessment?: string;
    plan?: string;
    diagnoses?: string[];
}
export interface ClinicalNoteUpdateRequest {
    subjective?: string;
    objective?: string;
    assessment?: string;
    plan?: string;
    diagnoses?: string[];
}
export interface ClinicalNoteSignRequest {
    therapistId: number;
}
export interface AddendumRequest {
    content: string;
    addedBy: number;
}
export interface ClinicalNote {
    id: number;
    organizationId?: number;
    appointmentId?: number;
    therapistId: number;
    clientId?: number;
    noteType: string;
    subjective?: string;
    objective?: string;
    assessment?: string;
    plan?: string;
    diagnoses: string[];
    isSigned: boolean;
    signedAt?: Date;
    signedBy?: number;
    addendums: any[];
    createdAt: Date;
    updatedAt: Date;
}
export interface ClinicalNoteFilters {
    therapistId?: number;
    clientId?: number;
    appointmentId?: number;
    organizationId?: number;
    noteType?: string;
    isSigned?: boolean;
    diagnosisCode?: string;
}
//# sourceMappingURL=types.d.ts.map