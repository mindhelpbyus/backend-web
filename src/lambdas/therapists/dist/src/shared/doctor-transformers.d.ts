/**
 * Data Transformation Utilities for Doctor Schema Migration
 *
 * This file contains utilities to transform data between the old monolithic doctor schema
 * and the new normalized schema structure. These transformers are essential for:
 * - Migrating existing data to the new structure
 * - Maintaining backward compatibility during transition
 * - Aggregating normalized data back to complete profiles
 */
import { DoctorBasicInfo, DoctorProfile, ConsultationService, DoctorAvailability, CompleteDoctorProfile, LegacyDoctor, TimeSlot, ConsultationType } from './doctor-schemas';
/**
 * Transforms legacy doctor data to DoctorBasicInfo
 */
export declare function transformLegacyToDoctorBasicInfo(legacyDoctor: LegacyDoctor): DoctorBasicInfo;
/**
 * Transforms legacy doctor data to DoctorProfile
 */
export declare function transformLegacyToDoctorProfile(legacyDoctor: LegacyDoctor): DoctorProfile;
/**
 * Transforms legacy doctor data to default ConsultationServices
 * Creates default services based on common consultation types
 */
export declare function transformLegacyToConsultationServices(legacyDoctor: LegacyDoctor): ConsultationService[];
/**
 * Transforms legacy doctor availability to DoctorAvailability
 */
export declare function transformLegacyToDoctorAvailability(legacyDoctor: LegacyDoctor): DoctorAvailability;
/**
 * Aggregates normalized data into a complete doctor profile
 */
export declare function aggregateToCompleteDoctorProfile(basicInfo: DoctorBasicInfo, profile: DoctorProfile, services: ConsultationService[], availability: DoctorAvailability): CompleteDoctorProfile;
/**
 * Transforms complete doctor profile back to legacy format for backward compatibility
 */
export declare function transformCompleteProfileToLegacy(completeProfile: CompleteDoctorProfile): LegacyDoctor;
/**
 * Generates time slots based on work hours and slot duration
 */
export declare function generateTimeSlots(workStartTime: string, workEndTime: string, slotDurationMinutes?: number, breakDurationMinutes?: number): TimeSlot[];
/**
 * Generates a unique service ID from doctor ID and service type
 */
export declare function generateServiceId(doctorId: string, serviceType: ConsultationType): string;
/**
 * Generates a unique availability ID from doctor ID and date/recurring pattern
 */
export declare function generateAvailabilityId(doctorId: string, isRecurring: boolean, specificDate?: string): string;
/**
 * Generates a unique review ID
 */
export declare function generateReviewId(): string;
/**
 * Calculates human-readable time ago string
 */
export declare function calculateTimeAgo(createdAt: string): string;
/**
 * Transforms multiple legacy doctors to normalized format
 */
export interface NormalizedDoctorData {
    basicInfo: DoctorBasicInfo;
    profile: DoctorProfile;
    services: ConsultationService[];
    availability: DoctorAvailability;
}
export declare function transformLegacyDoctorsBatch(legacyDoctors: LegacyDoctor[]): NormalizedDoctorData[];
/**
 * Validates transformed data integrity
 */
export declare function validateTransformedDataIntegrity(data: NormalizedDoctorData): string[];
//# sourceMappingURL=doctor-transformers.d.ts.map