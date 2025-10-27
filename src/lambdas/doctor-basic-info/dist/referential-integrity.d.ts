export declare class ReferentialIntegrityService {
    /**
     * Check if a doctor has related data in other tables before deletion
     */
    validateDoctorDeletion(doctorId: string): Promise<{
        canDelete: boolean;
        relatedTables: string[];
    }>;
    /**
     * Check for duplicate doctor names in the same location
     */
    checkDuplicateDoctor(name: string, location: string, excludeDoctorId?: string): Promise<boolean>;
}
//# sourceMappingURL=referential-integrity.d.ts.map