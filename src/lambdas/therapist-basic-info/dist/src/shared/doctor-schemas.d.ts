/**
 * Normalized Doctor Database Schemas
 *
 * This file contains TypeScript interfaces for the four normalized doctor tables:
 * - DoctorBasicInfo: Core identification and contact information
 * - DoctorProfile: Detailed profile including education, specialties, bio, and reviews
 * - ConsultationServices: Available consultation types and pricing
 * - DoctorAvailability: Doctor schedules and time slots
 */
export interface DoctorBasicInfo {
    doctorId: string;
    name: string;
    title: string;
    location: string;
    rating: number;
    yearsExperience: number;
    imagePath: string;
    createdAt: string;
    updatedAt?: string;
    isActive: boolean;
}
export interface DoctorBasicInfoCreateRequest {
    name: string;
    title: string;
    location: string;
    rating: number;
    yearsExperience: number;
    imagePath: string;
}
export interface DoctorBasicInfoUpdateRequest {
    name?: string;
    title?: string;
    location?: string;
    rating?: number;
    yearsExperience?: number;
    imagePath?: string;
    isActive?: boolean;
}
export interface Review {
    reviewId: string;
    reviewerName: string;
    reviewerImagePath: string;
    rating: number;
    comment: string;
    timeAgo: string;
    createdAt: string;
}
export interface DoctorProfile {
    doctorId: string;
    educationalQualification: string;
    specialties: string[];
    bio: string;
    profileImagePath: string;
    reviews: Review[];
    createdAt: string;
    updatedAt?: string;
}
export interface DoctorProfileCreateRequest {
    doctorId: string;
    educationalQualification: string;
    specialties: string[];
    bio: string;
    profileImagePath: string;
}
export interface DoctorProfileUpdateRequest {
    educationalQualification?: string;
    specialties?: string[];
    bio?: string;
    profileImagePath?: string;
}
export interface ReviewCreateRequest {
    reviewerName: string;
    reviewerImagePath: string;
    rating: number;
    comment: string;
}
export interface ReviewUpdateRequest {
    reviewerName?: string;
    reviewerImagePath?: string;
    rating?: number;
    comment?: string;
}
export type ConsultationType = 'video' | 'chat' | 'phone' | 'in-person';
export interface ConsultationService {
    serviceId: string;
    doctorId: string;
    type: ConsultationType;
    pricePerHour: number;
    isEnabled: boolean;
    iconPath: string;
    displayName: string;
    description?: string;
    duration?: number;
    createdAt: string;
    updatedAt?: string;
}
export interface ConsultationServiceCreateRequest {
    doctorId: string;
    type: ConsultationType;
    pricePerHour: number;
    iconPath: string;
    displayName: string;
    description?: string;
    duration?: number;
}
export interface ConsultationServiceUpdateRequest {
    pricePerHour?: number;
    isEnabled?: boolean;
    iconPath?: string;
    displayName?: string;
    description?: string;
    duration?: number;
}
export interface TimeSlot {
    slotId: string;
    startTime: string;
    endTime: string;
    isAvailable: boolean;
    isBooked: boolean;
    appointmentId?: string;
}
export interface DoctorAvailability {
    availabilityId: string;
    doctorId: string;
    availableDays: string[];
    workStartTime: string;
    workEndTime: string;
    timeSlots: TimeSlot[];
    timezone?: string;
    isRecurring: boolean;
    specificDate?: string;
    createdAt: string;
    updatedAt?: string;
}
export interface DoctorAvailabilityCreateRequest {
    doctorId: string;
    availableDays: string[];
    workStartTime: string;
    workEndTime: string;
    timezone?: string;
    isRecurring: boolean;
    specificDate?: string;
}
export interface DoctorAvailabilityUpdateRequest {
    availableDays?: string[];
    workStartTime?: string;
    workEndTime?: string;
    timezone?: string;
    isRecurring?: boolean;
    specificDate?: string;
}
export interface TimeSlotGenerateRequest {
    doctorId: string;
    slotDurationMinutes?: number;
    breakDurationMinutes?: number;
}
/**
 * Complete doctor profile combining data from all four tables
 * Used for backward compatibility and comprehensive doctor information retrieval
 */
export interface CompleteDoctorProfile {
    doctorId: string;
    name: string;
    title: string;
    location: string;
    rating: number;
    yearsExperience: number;
    imagePath: string;
    educationalQualification: string;
    specialties: string[];
    bio: string;
    profileImagePath: string;
    reviews: Review[];
    consultationServices: ConsultationService[];
    availability: DoctorAvailability;
    createdAt: string;
    updatedAt?: string;
    isActive: boolean;
}
/**
 * Legacy doctor interface for backward compatibility during migration
 * Maps to the old monolithic doctor structure
 */
export interface LegacyDoctor {
    doctorId: string;
    email: string;
    firstName: string;
    lastName: string;
    specialization: string;
    licenseNumber: string;
    phoneNumber?: string;
    address?: string;
    bio?: string;
    experience?: number;
    education?: string[];
    certifications?: string[];
    availability?: {
        [day: string]: {
            start: string;
            end: string;
        };
    };
    rating?: number;
    reviewCount?: number;
    createdAt: string;
    updatedAt?: string;
    isActive: boolean;
}
//# sourceMappingURL=doctor-schemas.d.ts.map