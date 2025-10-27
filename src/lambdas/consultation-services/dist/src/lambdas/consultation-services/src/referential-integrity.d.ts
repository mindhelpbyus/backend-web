export declare class ReferentialIntegrityService {
    private doc;
    /**
     * Check if a doctor exists in the basic info table
     */
    validateDoctorExists(doctorId: string): Promise<boolean>;
    /**
     * Check if a consultation service already exists for a doctor and service type
     */
    checkDuplicateService(doctorId: string, serviceType: string): Promise<boolean>;
    /**
     * Get all services for a doctor
     */
    getDoctorServices(doctorId: string): Promise<any[]>;
    /**
     * Validate if a service can be deleted (no active appointments, etc.)
     */
    validateServiceDeletion(serviceId: string): Promise<{
        canDelete: boolean;
        relatedTables: string[];
    }>;
}
//# sourceMappingURL=referential-integrity.d.ts.map