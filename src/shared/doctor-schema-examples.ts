/**
 * Doctor Schema Examples and Usage Demonstrations
 * 
 * This file provides examples of how to use the normalized doctor schemas,
 * validation functions, and transformation utilities.
 */

import {
  // Schema types
  DoctorBasicInfo,
  DoctorProfile,
  ConsultationService,
  DoctorAvailability,
  CompleteDoctorProfile,
  LegacyDoctor,
  Review,
  
  // Request types
  DoctorBasicInfoCreateRequest,
  ReviewCreateRequest,
  ConsultationServiceCreateRequest,
  DoctorAvailabilityCreateRequest,
  
  // Validation functions
  validateDoctorBasicInfoCreate,
  validateReviewCreate,
  validateConsultationServiceCreate,
  validateDoctorAvailabilityCreate,
  ValidationError,
  
  // Transformation utilities
  transformLegacyToDoctorBasicInfo,
  transformLegacyToDoctorProfile,
  transformLegacyToConsultationServices,
  transformLegacyToDoctorAvailability,
  aggregateToCompleteDoctorProfile,
  transformCompleteProfileToLegacy,
  generateTimeSlots,
  generateServiceId,
  generateAvailabilityId,
  generateReviewId,
  calculateTimeAgo
} from './index';

// ============================================================================
// EXAMPLE DATA
// ============================================================================

/**
 * Example legacy doctor data (current format)
 */
export const exampleLegacyDoctor: LegacyDoctor = {
  doctorId: 'doc-123',
  email: 'dr.mccoy@example.com',
  firstName: 'Arlene',
  lastName: 'McCoy',
  specialization: 'Clinical Psychologist',
  licenseNumber: 'PSY-12345',
  phoneNumber: '+1-555-0123',
  address: 'New York, NY',
  bio: 'Experienced clinical psychologist specializing in anxiety and depression treatment.',
  experience: 8,
  education: ['PhD Clinical Psychology', 'MS Psychology'],
  certifications: ['Cognitive Behavioral Therapy', 'EMDR Therapy'],
  availability: {
    monday: { start: '09:00 AM', end: '05:00 PM' },
    tuesday: { start: '09:00 AM', end: '05:00 PM' },
    wednesday: { start: '09:00 AM', end: '05:00 PM' },
    thursday: { start: '09:00 AM', end: '05:00 PM' },
    friday: { start: '09:00 AM', end: '03:00 PM' }
  },
  rating: 4.7,
  reviewCount: 23,
  createdAt: '2023-01-15T10:00:00.000Z',
  updatedAt: '2024-01-15T10:00:00.000Z',
  isActive: true
};

/**
 * Example normalized doctor basic info
 */
export const exampleDoctorBasicInfo: DoctorBasicInfo = {
  doctorId: 'doc-123',
  name: 'Dr. Arlene McCoy',
  title: 'Clinical Psychologist',
  location: 'New York, NY',
  rating: 4.7,
  yearsExperience: 8,
  imagePath: 'public/images/doctor-1.png',
  createdAt: '2023-01-15T10:00:00.000Z',
  updatedAt: '2024-01-15T10:00:00.000Z',
  isActive: true
};

/**
 * Example doctor profile with reviews
 */
export const exampleDoctorProfile: DoctorProfile = {
  doctorId: 'doc-123',
  educationalQualification: 'PhD Clinical Psychology, MS Psychology',
  specialties: ['Clinical Psychology', 'Cognitive Behavioral Therapy', 'EMDR Therapy', 'Anxiety Treatment', 'Depression Treatment'],
  bio: 'Dr. Arlene McCoy is an experienced clinical psychologist with over 8 years of practice. She specializes in treating anxiety and depression using evidence-based approaches including Cognitive Behavioral Therapy and EMDR. Dr. McCoy is committed to providing compassionate, personalized care to help her patients achieve mental wellness.',
  profileImagePath: 'public/images/doctor-1-profile.png',
  reviews: [
    {
      reviewId: 'review-1',
      reviewerName: 'Sarah Johnson',
      reviewerImagePath: 'public/images/reviewer-1.png',
      rating: 5,
      comment: 'Dr. McCoy helped me overcome my anxiety. Her approach is gentle yet effective.',
      timeAgo: '2 weeks ago',
      createdAt: '2024-01-01T10:00:00.000Z'
    },
    {
      reviewId: 'review-2',
      reviewerName: 'Michael Chen',
      reviewerImagePath: 'public/images/reviewer-2.png',
      rating: 4,
      comment: 'Professional and knowledgeable. The sessions were very helpful.',
      timeAgo: '1 month ago',
      createdAt: '2023-12-01T10:00:00.000Z'
    }
  ],
  createdAt: '2023-01-15T10:00:00.000Z',
  updatedAt: '2024-01-15T10:00:00.000Z'
};

/**
 * Example consultation services
 */
export const exampleConsultationServices: ConsultationService[] = [
  {
    serviceId: 'doc-123#video',
    doctorId: 'doc-123',
    type: 'video',
    pricePerHour: 12000, // $120.00 per hour
    isEnabled: true,
    iconPath: 'public/images/videocam.svg',
    displayName: 'Video Consultation',
    description: 'Face-to-face video consultation for personalized therapy sessions',
    duration: 50,
    createdAt: '2023-01-15T10:00:00.000Z',
    updatedAt: '2024-01-15T10:00:00.000Z'
  },
  {
    serviceId: 'doc-123#chat',
    doctorId: 'doc-123',
    type: 'chat',
    pricePerHour: 8000, // $80.00 per hour
    isEnabled: true,
    iconPath: 'public/images/chat.svg',
    displayName: 'Chat Consultation',
    description: 'Text-based consultation for ongoing support and guidance',
    duration: 30,
    createdAt: '2023-01-15T10:00:00.000Z',
    updatedAt: '2024-01-15T10:00:00.000Z'
  },
  {
    serviceId: 'doc-123#phone',
    doctorId: 'doc-123',
    type: 'phone',
    pricePerHour: 10000, // $100.00 per hour
    isEnabled: true,
    iconPath: 'public/images/phone.svg',
    displayName: 'Phone Consultation',
    description: 'Voice call consultation for convenient therapy sessions',
    duration: 45,
    createdAt: '2023-01-15T10:00:00.000Z',
    updatedAt: '2024-01-15T10:00:00.000Z'
  }
];

/**
 * Example doctor availability with time slots
 */
export const exampleDoctorAvailability: DoctorAvailability = {
  availabilityId: 'doc-123#recurring',
  doctorId: 'doc-123',
  availableDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
  workStartTime: '09:00 AM',
  workEndTime: '05:00 PM',
  timeSlots: generateTimeSlots('09:00 AM', '05:00 PM', 50, 10), // 50-minute sessions with 10-minute breaks
  timezone: 'America/New_York',
  isRecurring: true,
  createdAt: '2023-01-15T10:00:00.000Z',
  updatedAt: '2024-01-15T10:00:00.000Z'
};

// ============================================================================
// USAGE EXAMPLES
// ============================================================================

/**
 * Example: Creating a new doctor basic info with validation
 */
export function createDoctorBasicInfoExample(): DoctorBasicInfo {
  const createRequest: DoctorBasicInfoCreateRequest = {
    name: 'Dr. John Smith',
    title: 'Cardiologist',
    location: 'Los Angeles, CA',
    rating: 4.5,
    yearsExperience: 12,
    imagePath: 'public/images/doctor-smith.png'
  };

  // Validate the request
  const validationResult = validateDoctorBasicInfoCreate(createRequest);
  if (!validationResult.isValid) {
    throw new ValidationError(validationResult.errors);
  }

  // Create the doctor basic info record
  const doctorBasicInfo: DoctorBasicInfo = {
    doctorId: `doc-${Date.now()}`, // Generate unique ID
    ...createRequest,
    createdAt: new Date().toISOString(),
    isActive: true
  };

  return doctorBasicInfo;
}

/**
 * Example: Adding a review with validation
 */
export function addReviewExample(doctorProfile: DoctorProfile): DoctorProfile {
  const reviewRequest: ReviewCreateRequest = {
    reviewerName: 'Jane Doe',
    reviewerImagePath: 'public/images/reviewer-jane.png',
    rating: 5,
    comment: 'Excellent doctor! Very professional and caring.'
  };

  // Validate the review
  const validationErrors = validateReviewCreate(reviewRequest);
  if (validationErrors.length > 0) {
    throw new ValidationError(validationErrors);
  }

  // Create the review
  const review: Review = {
    reviewId: generateReviewId(),
    ...reviewRequest,
    timeAgo: 'just now',
    createdAt: new Date().toISOString()
  };

  // Add review to profile
  const updatedProfile: DoctorProfile = {
    ...doctorProfile,
    reviews: [...doctorProfile.reviews, review],
    updatedAt: new Date().toISOString()
  };

  return updatedProfile;
}

/**
 * Example: Creating consultation service with validation
 */
export function createConsultationServiceExample(): ConsultationService {
  const serviceRequest: ConsultationServiceCreateRequest = {
    doctorId: 'doc-456',
    type: 'in-person',
    pricePerHour: 15000, // $150.00 per hour
    iconPath: 'public/images/in-person.svg',
    displayName: 'In-Person Consultation',
    description: 'Traditional face-to-face consultation at the clinic',
    duration: 60
  };

  // Validate the service
  const validationErrors = validateConsultationServiceCreate(serviceRequest);
  if (validationErrors.length > 0) {
    throw new ValidationError(validationErrors);
  }

  // Create the service
  const service: ConsultationService = {
    serviceId: generateServiceId(serviceRequest.doctorId, serviceRequest.type),
    ...serviceRequest,
    isEnabled: true,
    createdAt: new Date().toISOString()
  };

  return service;
}

/**
 * Example: Creating availability with time slot generation
 */
export function createAvailabilityExample(): DoctorAvailability {
  const availabilityRequest: DoctorAvailabilityCreateRequest = {
    doctorId: 'doc-789',
    availableDays: ['Monday', 'Wednesday', 'Friday'],
    workStartTime: '10:00 AM',
    workEndTime: '04:00 PM',
    timezone: 'America/Los_Angeles',
    isRecurring: true
  };

  // Validate the availability
  const validationErrors = validateDoctorAvailabilityCreate(availabilityRequest);
  if (validationErrors.length > 0) {
    throw new ValidationError(validationErrors);
  }

  // Generate time slots
  const timeSlots = generateTimeSlots(
    availabilityRequest.workStartTime,
    availabilityRequest.workEndTime,
    45, // 45-minute slots
    15  // 15-minute breaks
  );

  // Create the availability
  const availability: DoctorAvailability = {
    availabilityId: generateAvailabilityId(availabilityRequest.doctorId, availabilityRequest.isRecurring),
    ...availabilityRequest,
    timeSlots,
    createdAt: new Date().toISOString()
  };

  return availability;
}

/**
 * Example: Legacy to normalized transformation
 */
export function legacyTransformationExample(): {
  basicInfo: DoctorBasicInfo;
  profile: DoctorProfile;
  services: ConsultationService[];
  availability: DoctorAvailability;
} {
  // Transform legacy doctor to normalized format
  const basicInfo = transformLegacyToDoctorBasicInfo(exampleLegacyDoctor);
  const profile = transformLegacyToDoctorProfile(exampleLegacyDoctor);
  const services = transformLegacyToConsultationServices(exampleLegacyDoctor);
  const availability = transformLegacyToDoctorAvailability(exampleLegacyDoctor);

  return { basicInfo, profile, services, availability };
}

/**
 * Example: Aggregating normalized data to complete profile
 */
export function aggregationExample(): CompleteDoctorProfile {
  const completeProfile = aggregateToCompleteDoctorProfile(
    exampleDoctorBasicInfo,
    exampleDoctorProfile,
    exampleConsultationServices,
    exampleDoctorAvailability
  );

  return completeProfile;
}

/**
 * Example: Complete profile back to legacy format
 */
export function backwardCompatibilityExample(): LegacyDoctor {
  const completeProfile = aggregationExample();
  const legacyDoctor = transformCompleteProfileToLegacy(completeProfile);

  return legacyDoctor;
}

// ============================================================================
// UTILITY DEMONSTRATIONS
// ============================================================================

/**
 * Example: Time-related utilities
 */
export function timeUtilitiesExample(): void {
  // Generate time slots
  const slots = generateTimeSlots('09:00 AM', '05:00 PM', 30, 5);
  console.log('Generated time slots:', slots.length);

  // Calculate time ago
  const pastDate = '2024-01-01T10:00:00.000Z';
  const timeAgo = calculateTimeAgo(pastDate);
  console.log('Time ago:', timeAgo);

  // Generate IDs
  const serviceId = generateServiceId('doc-123', 'video');
  const availabilityId = generateAvailabilityId('doc-123', true);
  const reviewId = generateReviewId();
  
  console.log('Generated IDs:', { serviceId, availabilityId, reviewId });
}

/**
 * Example: Error handling with validation
 */
export function validationErrorExample(): void {
  try {
    // Invalid data that will fail validation
    const invalidData = {
      name: '', // Empty name
      title: 'Doctor',
      location: 'City',
      rating: 6, // Invalid rating (> 5)
      yearsExperience: -1, // Invalid experience (< 0)
      imagePath: 'path/to/image.jpg'
    };

    const validationResult = validateDoctorBasicInfoCreate(invalidData);
    if (!validationResult.isValid) {
      throw new ValidationError(validationResult.errors);
    }
  } catch (error) {
    if (error instanceof ValidationError) {
      console.log('Validation errors:', (error as ValidationError).errors);
    }
  }
}