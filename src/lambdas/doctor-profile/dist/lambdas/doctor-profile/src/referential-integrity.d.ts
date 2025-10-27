export declare class ReferentialIntegrityService {
    /**
     * Validates that a doctor exists in the DoctorBasicInfo table
     */
    validateDoctorExists(doctorId: string): Promise<boolean>;
    /**
     * Checks if a doctor profile already exists
     */
    checkDuplicateProfile(doctorId: string): Promise<boolean>;
}
//# sourceMappingURL=referential-integrity.d.ts.map