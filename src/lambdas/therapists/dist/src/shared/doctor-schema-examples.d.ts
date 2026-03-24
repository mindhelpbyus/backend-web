/**
 * Doctor Schema Examples and Usage Demonstrations
 *
 * This file provides examples of how to use the normalized doctor schemas,
 * validation functions, and transformation utilities.
 */
import { DoctorBasicInfo, DoctorProfile, ConsultationService, DoctorAvailability, CompleteDoctorProfile, LegacyDoctor } from './index';
/**
 * Example legacy doctor data (current format)
 */
export declare const exampleLegacyDoctor: LegacyDoctor;
/**
 * Example normalized doctor basic info
 */
export declare const exampleDoctorBasicInfo: DoctorBasicInfo;
/**
 * Example doctor profile with reviews
 */
export declare const exampleDoctorProfile: DoctorProfile;
/**
 * Example consultation services
 */
export declare const exampleConsultationServices: ConsultationService[];
/**
 * Example doctor availability with time slots
 */
export declare const exampleDoctorAvailability: DoctorAvailability;
/**
 * Example: Creating a new doctor basic info with validation
 */
export declare function createDoctorBasicInfoExample(): DoctorBasicInfo;
/**
 * Example: Adding a review with validation
 */
export declare function addReviewExample(doctorProfile: DoctorProfile): DoctorProfile;
/**
 * Example: Creating consultation service with validation
 */
export declare function createConsultationServiceExample(): ConsultationService;
/**
 * Example: Creating availability with time slot generation
 */
export declare function createAvailabilityExample(): DoctorAvailability;
/**
 * Example: Legacy to normalized transformation
 */
export declare function legacyTransformationExample(): {
    basicInfo: DoctorBasicInfo;
    profile: DoctorProfile;
    services: ConsultationService[];
    availability: DoctorAvailability;
};
/**
 * Example: Aggregating normalized data to complete profile
 */
export declare function aggregationExample(): CompleteDoctorProfile;
/**
 * Example: Complete profile back to legacy format
 */
export declare function backwardCompatibilityExample(): LegacyDoctor;
/**
 * Example: Time-related utilities
 */
export declare function timeUtilitiesExample(): void;
/**
 * Example: Error handling with validation
 */
export declare function validationErrorExample(): void;
//# sourceMappingURL=doctor-schema-examples.d.ts.map