"use strict";
/**
 * Doctor Schema Examples and Usage Demonstrations
 *
 * This file provides examples of how to use the normalized doctor schemas,
 * validation functions, and transformation utilities.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.exampleDoctorAvailability = exports.exampleConsultationServices = exports.exampleDoctorProfile = exports.exampleDoctorBasicInfo = exports.exampleLegacyDoctor = void 0;
exports.createDoctorBasicInfoExample = createDoctorBasicInfoExample;
exports.addReviewExample = addReviewExample;
exports.createConsultationServiceExample = createConsultationServiceExample;
exports.createAvailabilityExample = createAvailabilityExample;
exports.legacyTransformationExample = legacyTransformationExample;
exports.aggregationExample = aggregationExample;
exports.backwardCompatibilityExample = backwardCompatibilityExample;
exports.timeUtilitiesExample = timeUtilitiesExample;
exports.validationErrorExample = validationErrorExample;
const index_1 = require("./index");
// ============================================================================
// EXAMPLE DATA
// ============================================================================
/**
 * Example legacy doctor data (current format)
 */
exports.exampleLegacyDoctor = {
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
exports.exampleDoctorBasicInfo = {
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
exports.exampleDoctorProfile = {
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
exports.exampleConsultationServices = [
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
exports.exampleDoctorAvailability = {
    availabilityId: 'doc-123#recurring',
    doctorId: 'doc-123',
    availableDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
    workStartTime: '09:00 AM',
    workEndTime: '05:00 PM',
    timeSlots: (0, index_1.generateTimeSlots)('09:00 AM', '05:00 PM', 50, 10), // 50-minute sessions with 10-minute breaks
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
function createDoctorBasicInfoExample() {
    const createRequest = {
        name: 'Dr. John Smith',
        title: 'Cardiologist',
        location: 'Los Angeles, CA',
        rating: 4.5,
        yearsExperience: 12,
        imagePath: 'public/images/doctor-smith.png'
    };
    // Validate the request
    const validationResult = (0, index_1.validateDoctorBasicInfoCreate)(createRequest);
    if (!validationResult.isValid) {
        throw new index_1.ValidationError(validationResult.errors);
    }
    // Create the doctor basic info record
    const doctorBasicInfo = {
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
function addReviewExample(doctorProfile) {
    const reviewRequest = {
        reviewerName: 'Jane Doe',
        reviewerImagePath: 'public/images/reviewer-jane.png',
        rating: 5,
        comment: 'Excellent doctor! Very professional and caring.'
    };
    // Validate the review
    const validationErrors = (0, index_1.validateReviewCreate)(reviewRequest);
    if (validationErrors.length > 0) {
        throw new index_1.ValidationError(validationErrors);
    }
    // Create the review
    const review = {
        reviewId: (0, index_1.generateReviewId)(),
        ...reviewRequest,
        timeAgo: 'just now',
        createdAt: new Date().toISOString()
    };
    // Add review to profile
    const updatedProfile = {
        ...doctorProfile,
        reviews: [...doctorProfile.reviews, review],
        updatedAt: new Date().toISOString()
    };
    return updatedProfile;
}
/**
 * Example: Creating consultation service with validation
 */
function createConsultationServiceExample() {
    const serviceRequest = {
        doctorId: 'doc-456',
        type: 'in-person',
        pricePerHour: 15000, // $150.00 per hour
        iconPath: 'public/images/in-person.svg',
        displayName: 'In-Person Consultation',
        description: 'Traditional face-to-face consultation at the clinic',
        duration: 60
    };
    // Validate the service
    const validationErrors = (0, index_1.validateConsultationServiceCreate)(serviceRequest);
    if (validationErrors.length > 0) {
        throw new index_1.ValidationError(validationErrors);
    }
    // Create the service
    const service = {
        serviceId: (0, index_1.generateServiceId)(serviceRequest.doctorId, serviceRequest.type),
        ...serviceRequest,
        isEnabled: true,
        createdAt: new Date().toISOString()
    };
    return service;
}
/**
 * Example: Creating availability with time slot generation
 */
function createAvailabilityExample() {
    const availabilityRequest = {
        doctorId: 'doc-789',
        availableDays: ['Monday', 'Wednesday', 'Friday'],
        workStartTime: '10:00 AM',
        workEndTime: '04:00 PM',
        timezone: 'America/Los_Angeles',
        isRecurring: true
    };
    // Validate the availability
    const validationErrors = (0, index_1.validateDoctorAvailabilityCreate)(availabilityRequest);
    if (validationErrors.length > 0) {
        throw new index_1.ValidationError(validationErrors);
    }
    // Generate time slots
    const timeSlots = (0, index_1.generateTimeSlots)(availabilityRequest.workStartTime, availabilityRequest.workEndTime, 45, // 45-minute slots
    15 // 15-minute breaks
    );
    // Create the availability
    const availability = {
        availabilityId: (0, index_1.generateAvailabilityId)(availabilityRequest.doctorId, availabilityRequest.isRecurring),
        ...availabilityRequest,
        timeSlots,
        createdAt: new Date().toISOString()
    };
    return availability;
}
/**
 * Example: Legacy to normalized transformation
 */
function legacyTransformationExample() {
    // Transform legacy doctor to normalized format
    const basicInfo = (0, index_1.transformLegacyToDoctorBasicInfo)(exports.exampleLegacyDoctor);
    const profile = (0, index_1.transformLegacyToDoctorProfile)(exports.exampleLegacyDoctor);
    const services = (0, index_1.transformLegacyToConsultationServices)(exports.exampleLegacyDoctor);
    const availability = (0, index_1.transformLegacyToDoctorAvailability)(exports.exampleLegacyDoctor);
    return { basicInfo, profile, services, availability };
}
/**
 * Example: Aggregating normalized data to complete profile
 */
function aggregationExample() {
    const completeProfile = (0, index_1.aggregateToCompleteDoctorProfile)(exports.exampleDoctorBasicInfo, exports.exampleDoctorProfile, exports.exampleConsultationServices, exports.exampleDoctorAvailability);
    return completeProfile;
}
/**
 * Example: Complete profile back to legacy format
 */
function backwardCompatibilityExample() {
    const completeProfile = aggregationExample();
    const legacyDoctor = (0, index_1.transformCompleteProfileToLegacy)(completeProfile);
    return legacyDoctor;
}
// ============================================================================
// UTILITY DEMONSTRATIONS
// ============================================================================
/**
 * Example: Time-related utilities
 */
function timeUtilitiesExample() {
    // Generate time slots
    const slots = (0, index_1.generateTimeSlots)('09:00 AM', '05:00 PM', 30, 5);
    console.log('Generated time slots:', slots.length);
    // Calculate time ago
    const pastDate = '2024-01-01T10:00:00.000Z';
    const timeAgo = (0, index_1.calculateTimeAgo)(pastDate);
    console.log('Time ago:', timeAgo);
    // Generate IDs
    const serviceId = (0, index_1.generateServiceId)('doc-123', 'video');
    const availabilityId = (0, index_1.generateAvailabilityId)('doc-123', true);
    const reviewId = (0, index_1.generateReviewId)();
    console.log('Generated IDs:', { serviceId, availabilityId, reviewId });
}
/**
 * Example: Error handling with validation
 */
function validationErrorExample() {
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
        const validationResult = (0, index_1.validateDoctorBasicInfoCreate)(invalidData);
        if (!validationResult.isValid) {
            throw new index_1.ValidationError(validationResult.errors);
        }
    }
    catch (error) {
        if (error instanceof index_1.ValidationError) {
            console.log('Validation errors:', error.errors);
        }
    }
}
//# sourceMappingURL=doctor-schema-examples.js.map