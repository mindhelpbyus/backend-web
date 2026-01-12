import { CompleteDoctorProfile, LegacyDoctor, AggregationOptions, AggregationResult } from './types';
export declare class DoctorAggregationService {
    private dynamoClient;
    private cache;
    private logger;
    constructor();
    /**
     * Get complete doctor profile by aggregating data from all four tables
     */
    getCompleteDoctorProfile(doctorId: string, options?: AggregationOptions): Promise<AggregationResult<CompleteDoctorProfile | null>>;
    /**
     * Get multiple complete doctor profiles
     */
    getMultipleCompleteDoctorProfiles(doctorIds: string[], options?: AggregationOptions): Promise<AggregationResult<CompleteDoctorProfile[]>>;
    /**
     * Search doctors based on various criteria
     */
    searchDoctors(searchParams: {
        specialty?: string;
        location?: string;
        minRating?: number;
        maxPrice?: number;
        serviceType?: string;
        availableDate?: string;
        gender?: string;
        language?: string;
        minYearsExperience?: number;
        limit?: number;
    }, logContext: any): Promise<CompleteDoctorProfile[]>;
    /**
     * Filter doctors by availability on a specific date
     */
    private filterByAvailability;
    /**
     * Apply limit and sort results by rating
     */
    private applyLimitAndSort;
    /**
     * Transform complete doctor profile to legacy format for backward compatibility
     */
    transformToLegacyFormat(completeProfile: CompleteDoctorProfile): LegacyDoctor;
    /**
     * Get doctor basic info from DoctorBasicInfoTable
     */
    private getDoctorBasicInfo;
    /**
     * Get doctor profile from DoctorProfileTable
     */
    private getDoctorProfile;
    /**
     * Get consultation services from ConsultationServicesTable
     */
    private getConsultationServices;
    /**
     * Get doctor availability from DoctorAvailabilityTable
     */
    private getDoctorAvailability;
    /**
     * Invalidate cache for a specific doctor
     */
    invalidateCache(doctorId: string): void;
    /**
     * Get cache statistics
     */
    getCacheStats(): {
        size: number;
        maxEntries: number;
        hitRate?: number;
    };
    /**
     * Clean up expired cache entries
     */
    cleanupCache(): number;
}
//# sourceMappingURL=aggregation-service.d.ts.map