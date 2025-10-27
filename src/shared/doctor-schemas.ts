/**
 * Normalized Doctor Database Schemas
 * 
 * This file contains TypeScript interfaces for the four normalized doctor tables:
 * - DoctorBasicInfo: Core identification and contact information
 * - DoctorProfile: Detailed profile including education, specialties, bio, and reviews
 * - ConsultationServices: Available consultation types and pricing
 * - DoctorAvailability: Doctor schedules and time slots
 */

// ============================================================================
// DOCTOR BASIC INFO SCHEMA
// ============================================================================

export interface DoctorBasicInfo {
  doctorId: string;           // Primary Key
  name: string;               // Full name (Dr. Arlene McCoy)
  title: string;              // Clinical Psychologist
  location: string;           // New York, NY
  rating: number;             // 4.7 (0-5 range)
  yearsExperience: number;    // 8
  imagePath: string;          // public/images/doctor 1.png
  createdAt: string;          // ISO timestamp
  updatedAt?: string;         // ISO timestamp
  isActive: boolean;          // Active status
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

// ============================================================================
// DOCTOR PROFILE SCHEMA
// ============================================================================

export interface Review {
  reviewId: string;           // Unique review identifier
  reviewerName: string;       // Name of reviewer
  reviewerImagePath: string;  // Reviewer's profile image
  rating: number;             // Review rating (1-5)
  comment: string;            // Review text
  timeAgo: string;           // Human readable time (e.g., "2 weeks ago")
  createdAt: string;         // ISO timestamp
}

export interface DoctorProfile {
  doctorId: string;                    // Primary Key (Foreign Key to DoctorBasicInfo)
  educationalQualification: string;    // PhD Clinical Psychology
  specialties: string[];               // ['anxiety', 'depression', 'cognitive therapy']
  bio: string;                         // Detailed biography
  profileImagePath: string;            // public/images/doctor 1.png
  reviews: Review[];                   // Array of review objects
  createdAt: string;                   // ISO timestamp
  updatedAt?: string;                  // ISO timestamp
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

// ============================================================================
// CONSULTATION SERVICES SCHEMA
// ============================================================================

export type ConsultationType = 'video' | 'chat' | 'phone' | 'in-person';

export interface ConsultationService {
  serviceId: string;           // Primary Key (doctorId#serviceType)
  doctorId: string;            // Foreign Key to DoctorBasicInfo
  type: ConsultationType;      // Service type
  pricePerHour: number;        // Price in cents (1200 = $12.00)
  isEnabled: boolean;          // Service availability
  iconPath: string;            // public/images/videocam.svg
  displayName: string;         // Video Consultation
  description?: string;        // Optional service description
  duration?: number;           // Default duration in minutes
  createdAt: string;           // ISO timestamp
  updatedAt?: string;          // ISO timestamp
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

// ============================================================================
// DOCTOR AVAILABILITY SCHEMA
// ============================================================================

export interface TimeSlot {
  slotId: string;              // Unique slot identifier
  startTime: string;           // Start time (e.g., "09:00 AM")
  endTime: string;             // End time (e.g., "09:30 AM")
  isAvailable: boolean;        // Slot availability
  isBooked: boolean;           // Booking status
  appointmentId?: string;      // Associated appointment ID if booked
}

export interface DoctorAvailability {
  availabilityId: string;      // Primary Key (doctorId#date or doctorId#recurring)
  doctorId: string;            // Foreign Key to DoctorBasicInfo
  availableDays: string[];     // ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']
  workStartTime: string;       // '09:00 AM'
  workEndTime: string;         // '05:00 PM'
  timeSlots: TimeSlot[];       // Generated time slots
  timezone?: string;           // Doctor's timezone (e.g., 'America/New_York')
  isRecurring: boolean;        // true for weekly patterns, false for specific dates
  specificDate?: string;       // For date-specific availability (YYYY-MM-DD)
  createdAt: string;           // ISO timestamp
  updatedAt?: string;          // ISO timestamp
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
  slotDurationMinutes?: number; // Default 30 minutes
  breakDurationMinutes?: number; // Default 0 minutes between slots
}

// ============================================================================
// AGGREGATED VIEWS
// ============================================================================

/**
 * Complete doctor profile combining data from all four tables
 * Used for backward compatibility and comprehensive doctor information retrieval
 */
export interface CompleteDoctorProfile {
  // Basic Information
  doctorId: string;
  name: string;
  title: string;
  location: string;
  rating: number;
  yearsExperience: number;
  imagePath: string;
  
  // Profile Information
  educationalQualification: string;
  specialties: string[];
  bio: string;
  profileImagePath: string;
  reviews: Review[];
  
  // Consultation Services
  consultationServices: ConsultationService[];
  
  // Availability
  availability: DoctorAvailability;
  
  // Metadata
  createdAt: string;
  updatedAt?: string;
  isActive: boolean;
}

// ============================================================================
// LEGACY COMPATIBILITY TYPES
// ============================================================================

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