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
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiZG9jdG9yLXNjaGVtYS1leGFtcGxlcy5qcyIsInNvdXJjZVJvb3QiOiIiLCJzb3VyY2VzIjpbImRvY3Rvci1zY2hlbWEtZXhhbXBsZXMudHMiXSwibmFtZXMiOltdLCJtYXBwaW5ncyI6IjtBQUFBOzs7OztHQUtHOzs7QUE4TEgsb0VBeUJDO0FBS0QsNENBOEJDO0FBS0QsNEVBMEJDO0FBS0QsOERBaUNDO0FBS0Qsa0VBYUM7QUFLRCxnREFTQztBQUtELG9FQUtDO0FBU0Qsb0RBZ0JDO0FBS0Qsd0RBcUJDO0FBMVpELG1DQW1DaUI7QUFFakIsK0VBQStFO0FBQy9FLGVBQWU7QUFDZiwrRUFBK0U7QUFFL0U7O0dBRUc7QUFDVSxRQUFBLG1CQUFtQixHQUFpQjtJQUMvQyxRQUFRLEVBQUUsU0FBUztJQUNuQixLQUFLLEVBQUUsc0JBQXNCO0lBQzdCLFNBQVMsRUFBRSxRQUFRO0lBQ25CLFFBQVEsRUFBRSxPQUFPO0lBQ2pCLGNBQWMsRUFBRSx1QkFBdUI7SUFDdkMsYUFBYSxFQUFFLFdBQVc7SUFDMUIsV0FBVyxFQUFFLGFBQWE7SUFDMUIsT0FBTyxFQUFFLGNBQWM7SUFDdkIsR0FBRyxFQUFFLHFGQUFxRjtJQUMxRixVQUFVLEVBQUUsQ0FBQztJQUNiLFNBQVMsRUFBRSxDQUFDLHlCQUF5QixFQUFFLGVBQWUsQ0FBQztJQUN2RCxjQUFjLEVBQUUsQ0FBQyw4QkFBOEIsRUFBRSxjQUFjLENBQUM7SUFDaEUsWUFBWSxFQUFFO1FBQ1osTUFBTSxFQUFFLEVBQUUsS0FBSyxFQUFFLFVBQVUsRUFBRSxHQUFHLEVBQUUsVUFBVSxFQUFFO1FBQzlDLE9BQU8sRUFBRSxFQUFFLEtBQUssRUFBRSxVQUFVLEVBQUUsR0FBRyxFQUFFLFVBQVUsRUFBRTtRQUMvQyxTQUFTLEVBQUUsRUFBRSxLQUFLLEVBQUUsVUFBVSxFQUFFLEdBQUcsRUFBRSxVQUFVLEVBQUU7UUFDakQsUUFBUSxFQUFFLEVBQUUsS0FBSyxFQUFFLFVBQVUsRUFBRSxHQUFHLEVBQUUsVUFBVSxFQUFFO1FBQ2hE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SCx5Q0FBeUM7UUFDekMsTUFBTSxXQUFXLEdBQUc7WUFDbEIsSUFBSSxFQUFFLEVBQUUsRUFBRSxhQUFhO1lBQ3ZCLEtBQUssRUFBRSxRQUFRO1lBQ2YsUUFBUSxFQUFFLE1BQU07WUFDaEIsTUFBTSxFQUFFLENBQUMsRUFBRSx1QkFBdUI7WUFDbEMsZUFBZSxFQUFFLENBQUMsQ0FBQyxFQUFFLDJCQUEyQjtZQUNoRCxTQUFTLEVBQUUsbUJBQW1CO1NBQy9CLENBQUM7UUFFRixNQUFNLGdCQUFnQixHQUFHLElBQUEscUNBQTZCLEVBQUMsV0FBVyxDQUFDLENBQUM7UUFDcEUsSUFBSSxDQUFDLGdCQUFnQixDQUFDLE9BQU8sRUFBRSxDQUFDO1lBQzlCLE1BQU0sSUFBSSx1QkFBZSxDQUFDLGdCQUFnQixDQUFDLE1BQU0sQ0FBQyxDQUFDO1FBQ3JELENBQUM7SUFDSCxDQUFDO0lBQUMsT0FBTyxLQUFLLEVBQUUsQ0FBQztRQUNmLElBQUksS0FBSyxZQUFZLHVCQUFlLEVBQUUsQ0FBQztZQUNyQyxPQUFPLENBQUMsR0FBRyxDQUFDLG9CQUFvQixFQUFHLEtBQXlCLENBQUMsTUFBTSxDQUFDLENBQUM7UUFDdkUsQ0FBQztJQUNILENBQUM7QUFDSCxDQUFDIiwic291cmNlc0NvbnRlbnQiOlsiLyoqXG4gKiBEb2N0b3IgU2NoZW1hIEV4YW1wbGVzIGFuZCBVc2FnZSBEZW1vbnN0cmF0aW9uc1xuICogXG4gKiBUaGlzIGZpbGUgcHJvdmlkZXMgZXhhbXBsZXMgb2YgaG93IHRvIHVzZSB0aGUgbm9ybWFsaXplZCBkb2N0b3Igc2NoZW1hcyxcbiAqIHZhbGlkYXRpb24gZnVuY3Rpb25zLCBhbmQgdHJhbnNmb3JtYXRpb24gdXRpbGl0aWVzLlxuICovXG5cbmltcG9ydCB7XG4gIC8vIFNjaGVtYSB0eXBlc1xuICBEb2N0b3JCYXNpY0luZm8sXG4gIERvY3RvclByb2ZpbGUsXG4gIENvbnN1bHRhdGlvblNlcnZpY2UsXG4gIERvY3RvckF2YWlsYWJpbGl0eSxcbiAgQ29tcGxldGVEb2N0b3JQcm9maWxlLFxuICBMZWdhY3lEb2N0b3IsXG4gIFJldmlldyxcbiAgXG4gIC8vIFJlcXVlc3QgdHlwZXNcbiAgRG9jdG9yQmFzaWNJbmZvQ3JlYXRlUmVxdWVzdCxcbiAgUmV2aWV3Q3JlYXRlUmVxdWVzdCxcbiAgQ29uc3VsdGF0aW9uU2VydmljZUNyZWF0ZVJlcXVlc3QsXG4gIERvY3RvckF2YWlsYWJpbGl0eUNyZWF0ZVJlcXVlc3QsXG4gIFxuICAvLyBWYWxpZGF0aW9uIGZ1bmN0aW9uc1xuICB2YWxpZGF0ZURvY3RvckJhc2ljSW5mb0NyZWF0ZSxcbiAgdmFsaWRhdGVSZXZpZXdDcmVhdGUsXG4gIHZhbGlkYXRlQ29uc3VsdGF0aW9uU2VydmljZUNyZWF0ZSxcbiAgdmFsaWRhdGVEb2N0b3JBdmFpbGFiaWxpdHlDcmVhdGUsXG4gIFZhbGlkYXRpb25FcnJvcixcbiAgXG4gIC8vIFRyYW5zZm9ybWF0aW9uIHV0aWxpdGllc1xuICB0cmFuc2Zvcm1MZWdhY3lUb0RvY3RvckJhc2ljSW5mbyxcbiAgdHJhbnNmb3JtTGVnYWN5VG9Eb2N0b3JQcm9maWxlLFxuICB0cmFuc2Zvcm1MZWdhY3lUb0NvbnN1bHRhdGlvblNlcnZpY2VzLFxuICB0cmFuc2Zvcm1MZWdhY3lUb0RvY3RvckF2YWlsYWJpbGl0eSxcbiAgYWdncmVnYXRlVG9Db21wbGV0ZURvY3RvclByb2ZpbGUsXG4gIHRyYW5zZm9ybUNvbXBsZXRlUHJvZmlsZVRvTGVnYWN5LFxuICBnZW5lcmF0ZVRpbWVTbG90cyxcbiAgZ2VuZXJhdGVTZXJ2aWNlSWQsXG4gIGdlbmVyYXRlQXZhaWxhYmlsaXR5SWQsXG4gIGdlbmVyYXRlUmV2aWV3SWQsXG4gIGNhbGN1bGF0ZVRpbWVBZ29cbn0gZnJvbSAnLi9pbmRleCc7XG5cbi8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cbi8vIEVYQU1QTEUgREFUQVxuLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PVxuXG4vKipcbiAqIEV4YW1wbGUgbGVnYWN5IGRvY3RvciBkYXRhIChjdXJyZW50IGZvcm1hdClcbiAqL1xuZXhwb3J0IGNvbnN0IGV4YW1wbGVMZWdhY3lEb2N0b3I6IExlZ2FjeURvY3RvciA9IHtcbiAgZG9jdG9ySWQ6ICdkb2MtMTIzJyxcbiAgZW1haWw6ICdkci5tY2NveUBleGFtcGxlLmNvbScsXG4gIGZpcnN0TmFtZTogJ0FybGVuZScsXG4gIGxhc3ROYW1lOiAnTWNDb3knLFxuICBzcGVjaWFsaXphdGlvbjogJ0NsaW5pY2FsIFBzeWNob2xvZ2lzdCcsXG4gIGxpY2Vuc2VOdW1iZXI6ICdQU1ktMTIzNDUnLFxuICBwaG9uZU51bWJlcjogJysxLTU1NS0wMTIzJyxcbiAgYWRkcmVzczogJ05ldyBZb3JrLCBOWScsXG4gIGJpbzogJ0V4cGVyaWVuY2VkIGNsaW5pY2FsIHBzeWNob2xvZ2lzdCBzcGVjaWFsaXppbmcgaW4gYW54aWV0eSBhbmQgZGVwcmVzc2lvbiB0cmVhdG1lbnQuJyxcbiAgZXhwZXJpZW5jZTogOCxcbiAgZWR1Y2F0aW9uOiBbJ1BoRCBDbGluaWNhbCBQc3ljaG9sb2d5JywgJ01TIFBzeWNob2xvZ3knXSxcbiAgY2VydGlmaWNhdGlvbnM6IFsnQ29nbml0aXZlIEJlaGF2aW9yYWwgVGhlcmFweScsICdFTURSIFRoZXJhcHknXSxcbiAgYXZhaWxhYmlsaXR5OiB7XG4gICAgbW9uZGF5OiB7IHN0YXJ0OiAnMDk6MDAgQU0nLCBlbmQ6ICcwNTowMCBQTScgfSxcbiAgICB0dWVzZGF5OiB7IHN0YXJ0OiAnMDk6MDAgQU0nLCBlbmQ6ICcwNTowMCBQTScgfSxcbiAgICB3ZWRuZXNkYXk6IHsgc3RhcnQ6ICcwOTowMCBBTScsIGVuZDogJzA1OjAwIFBNJyB9LFxuICAgIHRodXJzZGF5OiB7IHN0YXJ0OiAnMDk6MDAgQU0nLCBlbmQ6ICcwNTowMCBQTScgfSxcbiAgICBmcmlkYXk6IHsgc3RhcnQ6ICcwOTowMCBBTScsIGVuZDogJzAzOjAwIFBNJyB9XG4gIH0sXG4gIHJhdGluZzogNC43LFxuICByZXZpZXdDb3VudDogMjMsXG4gIGNyZWF0ZWRBdDogJzIwMjMtMDEtMTVUMTA6MDA6MDAuMDAwWicsXG4gIHVwZGF0ZWRBdDogJzIwMjQtMDEtMTVUMTA6MDA6MDAuMDAwWicsXG4gIGlzQWN0aXZlOiB0cnVlXG59O1xuXG4vKipcbiAqIEV4YW1wbGUgbm9ybWFsaXplZCBkb2N0b3IgYmFzaWMgaW5mb1xuICovXG5leHBvcnQgY29uc3QgZXhhbXBsZURvY3RvckJhc2ljSW5mbzogRG9jdG9yQmFzaWNJbmZvID0ge1xuICBkb2N0b3JJZDogJ2RvYy0xMjMnLFxuICBuYW1lOiAnRHIuIEFybGVuZSBNY0NveScsXG4gIHRpdGxlOiAnQ2xpbmljYWwgUHN5Y2hvbG9naXN0JyxcbiAgbG9jYXRpb246ICdOZXcgWW9yaywgTlknLFxuICByYXRpbmc6IDQuNyxcbiAgeWVhcnNFeHBlcmllbmNlOiA4LFxuICBpbWFnZVBhdGg6ICdwdWJsaWMvaW1hZ2VzL2RvY3Rvci0xLnBuZycsXG4gIGNyZWF0ZWRBdDogJzIwMjMtMDEtMTVUMTA6MDA6MDAuMDAwWicsXG4gIHVwZGF0ZWRBdDogJzIwMjQtMDEtMTVUMTA6MDA6MDAuMDAwWicsXG4gIGlzQWN0aXZlOiB0cnVlXG59O1xuXG4vKipcbiAqIEV4YW1wbGUgZG9jdG9yIHByb2ZpbGUgd2l0aCByZXZpZXdzXG4gKi9cbmV4cG9ydCBjb25zdCBleGFtcGxlRG9jdG9yUHJvZmlsZTogRG9jdG9yUHJvZmlsZSA9IHtcbiAgZG9jdG9ySWQ6ICdkb2MtMTIzJyxcbiAgZWR1Y2F0aW9uYWxRdWFsaWZpY2F0aW9uOiAnUGhEIENsaW5pY2FsIFBzeWNob2xvZ3ksIE1TIFBzeWNob2xvZ3knLFxuICBzcGVjaWFsdGllczogWydDbGluaWNhbCBQc3ljaG9sb2d5JywgJ0NvZ25pdGl2ZSBCZWhhdmlvcmFsIFRoZXJhcHknLCAnRU1EUiBUaGVyYXB5JywgJ0FueGlldHkgVHJlYXRtZW50JywgJ0RlcHJlc3Npb24gVHJlYXRtZW50J10sXG4gIGJpbzogJ0RyLiBBcmxlbmUgTWNDb3kgaXMgYW4gZXhwZXJpZW5jZWQgY2xpbmljYWwgcHN5Y2hvbG9naXN0IHdpdGggb3ZlciA4IHllYXJzIG9mIHByYWN0aWNlLiBTaGUgc3BlY2lhbGl6ZXMgaW4gdHJlYXRpbmcgYW54aWV0eSBhbmQgZGVwcmVzc2lvbiB1c2luZyBldmlkZW5jZS1iYXNlZCBhcHByb2FjaGVzIGluY2x1ZGluZyBDb2duaXRpdmUgQmVoYXZpb3JhbCBUaGVyYXB5IGFuZCBFTURSLiBEci4gTWNDb3kgaXMgY29tbWl0dGVkIHRvIHByb3ZpZGluZyBjb21wYXNzaW9uYXRlLCBwZXJzb25hbGl6ZWQgY2FyZSB0byBoZWxwIGhlciBwYXRpZW50cyBhY2hpZXZlIG1lbnRhbCB3ZWxsbmVzcy4nLFxuICBwcm9maWxlSW1hZ2VQYXRoOiAncHVibGljL2ltYWdlcy9kb2N0b3ItMS1wcm9maWxlLnBuZycsXG4gIHJldmlld3M6IFtcbiAgICB7XG4gICAgICByZXZpZXdJZDogJ3Jldmlldy0xJyxcbiAgICAgIHJldmlld2VyTmFtZTogJ1NhcmFoIEpvaG5zb24nLFxuICAgICAgcmV2aWV3ZXJJbWFnZVBhdGg6ICdwdWJsaWMvaW1hZ2VzL3Jldmlld2VyLTEucG5nJyxcbiAgICAgIHJhdGluZzogNSxcbiAgICAgIGNvbW1lbnQ6ICdEci4gTWNDb3kgaGVscGVkIG1lIG92ZXJjb21lIG15IGFueGlldHkuIEhlciBhcHByb2FjaCBpcyBnZW50bGUgeWV0IGVmZmVjdGl2ZS4nLFxuICAgICAgdGltZUFnbzogJzIgd2Vla3MgYWdvJyxcbiAgICAgIGNyZWF0ZWRBdDogJzIwMjQtMDEtMDFUMTA6MDA6MDAuMDAwWidcbiAgICB9LFxuICAgIHtcbiAgICAgIHJldmlld0lkOiAncmV2aWV3LTInLFxuICAgICAgcmV2aWV3ZXJOYW1lOiAnTWljaGFlbCBDaGVuJyxcbiAgICAgIHJldmlld2VySW1hZ2VQYXRoOiAncHVibGljL2ltYWdlcy9yZXZpZXdlci0yLnBuZycsXG4gICAgICByYXRpbmc6IDQsXG4gICAgICBjb21tZW50OiAnUHJvZmVzc2lvbmFsIGFuZCBrbm93bGVkZ2VhYmxlLiBUaGUgc2Vzc2lvbnMgd2VyZSB2ZXJ5IGhlbHBmdWwuJyxcbiAgICAgIHRpbWVBZ286ICcxIG1vbnRoIGFnbycsXG4gICAgICBjcmVhdGVkQXQ6ICcyMDIzLTEyLTAxVDEwOjAwOjAwLjAwMFonXG4gICAgfVxuICBdLFxuICBjcmVhdGVkQXQ6ICcyMDIzLTAxLTE1VDEwOjAwOjAwLjAwMFonLFxuICB1cGRhdGVkQXQ6ICcyMDI0LTAxLTE1VDEwOjAwOjAwLjAwMFonXG59O1xuXG4vKipcbiAqIEV4YW1wbGUgY29uc3VsdGF0aW9uIHNlcnZpY2VzXG4gKi9cbmV4cG9ydCBjb25zdCBleGFtcGxlQ29uc3VsdGF0aW9uU2VydmljZXM6IENvbnN1bHRhdGlvblNlcnZpY2VbXSA9IFtcbiAge1xuICAgIHNlcnZpY2VJZDogJ2RvYy0xMjMjdmlkZW8nLFxuICAgIGRvY3RvcklkOiAnZG9jLTEyMycsXG4gICAgdHlwZTogJ3ZpZGVvJyxcbiAgICBwcmljZVBlckhvdXI6IDEyMDAwLCAvLyAkMTIwLjAwIHBlciBob3VyXG4gICAgaXNFbmFibGVkOiB0cnVlLFxuICAgIGljb25QYXRoOiAncHVibGljL2ltYWdlcy92aWRlb2NhbS5zdmcnLFxuICAgIGRpc3BsYXlOYW1lOiAnVmlkZW8gQ29uc3VsdGF0aW9uJyxcbiAgICBkZXNjcmlwdGlvbjogJ0ZhY2UtdG8tZmFjZSB2aWRlbyBjb25zdWx0YXRpb24gZm9yIHBlcnNvbmFsaXplZCB0aGVyYXB5IHNlc3Npb25zJyxcbiAgICBkdXJhdGlvbjogNTAsXG4gICAgY3JlYXRlZEF0OiAnMjAyMy0wMS0xNVQxMDowMDowMC4wMDBaJyxcbiAgICB1cGRhdGVkQXQ6ICcyMDI0LTAxLTE1VDEwOjAwOjAwLjAwMFonXG4gIH0sXG4gIHtcbiAgICBzZXJ2aWNlSWQ6ICdkb2MtMTIzI2NoYXQnLFxuICAgIGRvY3RvcklkOiAnZG9jLTEyMycsXG4gICAgdHlwZTogJ2NoYXQnLFxuICAgIHByaWNlUGVySG91cjogODAwMCwgLy8gJDgwLjAwIHBlciBob3VyXG4gICAgaXNFbmFibGVkOiB0cnVlLFxuICAgIGljb25QYXRoOiAncHVibGljL2ltYWdlcy9jaGF0LnN2ZycsXG4gICAgZGlzcGxheU5hbWU6ICdDaGF0IENvbnN1bHRhdGlvbicsXG4gICAgZGVzY3JpcHRpb246ICdUZXh0LWJhc2VkIGNvbnN1bHRhdGlvbiBmb3Igb25nb2luZyBzdXBwb3J0IGFuZCBndWlkYW5jZScsXG4gICAgZHVyYXRpb246IDMwLFxuICAgIGNyZWF0ZWRBdDogJzIwMjMtMDEtMTVUMTA6MDA6MDAuMDAwWicsXG4gICAgdXBkYXRlZEF0OiAnMjAyNC0wMS0xNVQxMDowMDowMC4wMDBaJ1xuICB9LFxuICB7XG4gICAgc2VydmljZUlkOiAnZG9jLTEyMyNwaG9uZScsXG4gICAgZG9jdG9ySWQ6ICdkb2MtMTIzJyxcbiAgICB0eXBlOiAncGhvbmUnLFxuICAgIHByaWNlUGVySG91cjogMTAwMDAsIC8vICQxMDAuMDAgcGVyIGhvdXJcbiAgICBpc0VuYWJsZWQ6IHRydWUsXG4gICAgaWNvblBhdGg6ICdwdWJsaWMvaW1hZ2VzL3Bob25lLnN2ZycsXG4gICAgZGlzcGxheU5hbWU6ICdQaG9uZSBDb25zdWx0YXRpb24nLFxuICAgIGRlc2NyaXB0aW9uOiAnVm9pY2UgY2FsbCBjb25zdWx0YXRpb24gZm9yIGNvbnZlbmllbnQgdGhlcmFweSBzZXNzaW9ucycsXG4gICAgZHVyYXRpb246IDQ1LFxuICAgIGNyZWF0ZWRBdDogJzIwMjMtMDEtMTVUMTA6MDA6MDAuMDAwWicsXG4gICAgdXBkYXRlZEF0OiAnMjAyNC0wMS0xNVQxMDowMDowMC4wMDBaJ1xuICB9XG5dO1xuXG4vKipcbiAqIEV4YW1wbGUgZG9jdG9yIGF2YWlsYWJpbGl0eSB3aXRoIHRpbWUgc2xvdHNcbiAqL1xuZXhwb3J0IGNvbnN0IGV4YW1wbGVEb2N0b3JBdmFpbGFiaWxpdHk6IERvY3RvckF2YWlsYWJpbGl0eSA9IHtcbiAgYXZhaWxhYmlsaXR5SWQ6ICdkb2MtMTIzI3JlY3VycmluZycsXG4gIGRvY3RvcklkOiAnZG9jLTEyMycsXG4gIGF2YWlsYWJsZURheXM6IFsnTW9uZGF5JywgJ1R1ZXNkYXknLCAnV2VkbmVzZGF5JywgJ1RodXJzZGF5JywgJ0ZyaWRheSddLFxuICB3b3JrU3RhcnRUaW1lOiAnMDk6MDAgQU0nLFxuICB3b3JrRW5kVGltZTogJzA1OjAwIFBNJyxcbiAgdGltZVNsb3RzOiBnZW5lcmF0ZVRpbWVTbG90cygnMDk6MDAgQU0nLCAnMDU6MDAgUE0nLCA1MCwgMTApLCAvLyA1MC1taW51dGUgc2Vzc2lvbnMgd2l0aCAxMC1taW51dGUgYnJlYWtzXG4gIHRpbWV6b25lOiAnQW1lcmljYS9OZXdfWW9yaycsXG4gIGlzUmVjdXJyaW5nOiB0cnVlLFxuICBjcmVhdGVkQXQ6ICcyMDIzLTAxLTE1VDEwOjAwOjAwLjAwMFonLFxuICB1cGRhdGVkQXQ6ICcyMDI0LTAxLTE1VDEwOjAwOjAwLjAwMFonXG59O1xuXG4vLyA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09XG4vLyBVU0FHRSBFWEFNUExFU1xuLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PVxuXG4vKipcbiAqIEV4YW1wbGU6IENyZWF0aW5nIGEgbmV3IGRvY3RvciBiYXNpYyBpbmZvIHdpdGggdmFsaWRhdGlvblxuICovXG5leHBvcnQgZnVuY3Rpb24gY3JlYXRlRG9jdG9yQmFzaWNJbmZvRXhhbXBsZSgpOiBEb2N0b3JCYXNpY0luZm8ge1xuICBjb25zdCBjcmVhdGVSZXF1ZXN0OiBEb2N0b3JCYXNpY0luZm9DcmVhdGVSZXF1ZXN0ID0ge1xuICAgIG5hbWU6ICdEci4gSm9obiBTbWl0aCcsXG4gICAgdGl0bGU6ICdDYXJkaW9sb2dpc3QnLFxuICAgIGxvY2F0aW9uOiAnTG9zIEFuZ2VsZXMsIENBJyxcbiAgICByYXRpbmc6IDQuNSxcbiAgICB5ZWFyc0V4cGVyaWVuY2U6IDEyLFxuICAgIGltYWdlUGF0aDogJ3B1YmxpYy9pbWFnZXMvZG9jdG9yLXNtaXRoLnBuZydcbiAgfTtcblxuICAvLyBWYWxpZGF0ZSB0aGUgcmVxdWVzdFxuICBjb25zdCB2YWxpZGF0aW9uUmVzdWx0ID0gdmFsaWRhdGVEb2N0b3JCYXNpY0luZm9DcmVhdGUoY3JlYXRlUmVxdWVzdCk7XG4gIGlmICghdmFsaWRhdGlvblJlc3VsdC5pc1ZhbGlkKSB7XG4gICAgdGhyb3cgbmV3IFZhbGlkYXRpb25FcnJvcih2YWxpZGF0aW9uUmVzdWx0LmVycm9ycyk7XG4gIH1cblxuICAvLyBDcmVhdGUgdGhlIGRvY3RvciBiYXNpYyBpbmZvIHJlY29yZFxuICBjb25zdCBkb2N0b3JCYXNpY0luZm86IERvY3RvckJhc2ljSW5mbyA9IHtcbiAgICBkb2N0b3JJZDogYGRvYy0ke0RhdGUubm93KCl9YCwgLy8gR2VuZXJhdGUgdW5pcXVlIElEXG4gICAgLi4uY3JlYXRlUmVxdWVzdCxcbiAgICBjcmVhdGVkQXQ6IG5ldyBEYXRlKCkudG9JU09TdHJpbmcoKSxcbiAgICBpc0FjdGl2ZTogdHJ1ZVxuICB9O1xuXG4gIHJldHVybiBkb2N0b3JCYXNpY0luZm87XG59XG5cbi8qKlxuICogRXhhbXBsZTogQWRkaW5nIGEgcmV2aWV3IHdpdGggdmFsaWRhdGlvblxuICovXG5leHBvcnQgZnVuY3Rpb24gYWRkUmV2aWV3RXhhbXBsZShkb2N0b3JQcm9maWxlOiBEb2N0b3JQcm9maWxlKTogRG9jdG9yUHJvZmlsZSB7XG4gIGNvbnN0IHJldmlld1JlcXVlc3Q6IFJldmlld0NyZWF0ZVJlcXVlc3QgPSB7XG4gICAgcmV2aWV3ZXJOYW1lOiAnSmFuZSBEb2UnLFxuICAgIHJldmlld2VySW1hZ2VQYXRoOiAncHVibGljL2ltYWdlcy9yZXZpZXdlci1qYW5lLnBuZycsXG4gICAgcmF0aW5nOiA1LFxuICAgIGNvbW1lbnQ6ICdFeGNlbGxlbnQgZG9jdG9yISBWZXJ5IHByb2Zlc3Npb25hbCBhbmQgY2FyaW5nLidcbiAgfTtcblxuICAvLyBWYWxpZGF0ZSB0aGUgcmV2aWV3XG4gIGNvbnN0IHZhbGlkYXRpb25FcnJvcnMgPSB2YWxpZGF0ZVJldmlld0NyZWF0ZShyZXZpZXdSZXF1ZXN0KTtcbiAgaWYgKHZhbGlkYXRpb25FcnJvcnMubGVuZ3RoID4gMCkge1xuICAgIHRocm93IG5ldyBWYWxpZGF0aW9uRXJyb3IodmFsaWRhdGlvbkVycm9ycyk7XG4gIH1cblxuICAvLyBDcmVhdGUgdGhlIHJldmlld1xuICBjb25zdCByZXZpZXc6IFJldmlldyA9IHtcbiAgICByZXZpZXdJZDogZ2VuZXJhdGVSZXZpZXdJZCgpLFxuICAgIC4uLnJldmlld1JlcXVlc3QsXG4gICAgdGltZUFnbzogJ2p1c3Qgbm93JyxcbiAgICBjcmVhdGVkQXQ6IG5ldyBEYXRlKCkudG9JU09TdHJpbmcoKVxuICB9O1xuXG4gIC8vIEFkZCByZXZpZXcgdG8gcHJvZmlsZVxuICBjb25zdCB1cGRhdGVkUHJvZmlsZTogRG9jdG9yUHJvZmlsZSA9IHtcbiAgICAuLi5kb2N0b3JQcm9maWxlLFxuICAgIHJldmlld3M6IFsuLi5kb2N0b3JQcm9maWxlLnJldmlld3MsIHJldmlld10sXG4gICAgdXBkYXRlZEF0OiBuZXcgRGF0ZSgpLnRvSVNPU3RyaW5nKClcbiAgfTtcblxuICByZXR1cm4gdXBkYXRlZFByb2ZpbGU7XG59XG5cbi8qKlxuICogRXhhbXBsZTogQ3JlYXRpbmcgY29uc3VsdGF0aW9uIHNlcnZpY2Ugd2l0aCB2YWxpZGF0aW9uXG4gKi9cbmV4cG9ydCBmdW5jdGlvbiBjcmVhdGVDb25zdWx0YXRpb25TZXJ2aWNlRXhhbXBsZSgpOiBDb25zdWx0YXRpb25TZXJ2aWNlIHtcbiAgY29uc3Qgc2VydmljZVJlcXVlc3Q6IENvbnN1bHRhdGlvblNlcnZpY2VDcmVhdGVSZXF1ZXN0ID0ge1xuICAgIGRvY3RvcklkOiAnZG9jLTQ1NicsXG4gICAgdHlwZTogJ2luLXBlcnNvbicsXG4gICAgcHJpY2VQZXJIb3VyOiAxNTAwMCwgLy8gJDE1MC4wMCBwZXIgaG91clxuICAgIGljb25QYXRoOiAncHVibGljL2ltYWdlcy9pbi1wZXJzb24uc3ZnJyxcbiAgICBkaXNwbGF5TmFtZTogJ0luLVBlcnNvbiBDb25zdWx0YXRpb24nLFxuICAgIGRlc2NyaXB0aW9uOiAnVHJhZGl0aW9uYWwgZmFjZS10by1mYWNlIGNvbnN1bHRhdGlvbiBhdCB0aGUgY2xpbmljJyxcbiAgICBkdXJhdGlvbjogNjBcbiAgfTtcblxuICAvLyBWYWxpZGF0ZSB0aGUgc2VydmljZVxuICBjb25zdCB2YWxpZGF0aW9uRXJyb3JzID0gdmFsaWRhdGVDb25zdWx0YXRpb25TZXJ2aWNlQ3JlYXRlKHNlcnZpY2VSZXF1ZXN0KTtcbiAgaWYgKHZhbGlkYXRpb25FcnJvcnMubGVuZ3RoID4gMCkge1xuICAgIHRocm93IG5ldyBWYWxpZGF0aW9uRXJyb3IodmFsaWRhdGlvbkVycm9ycyk7XG4gIH1cblxuICAvLyBDcmVhdGUgdGhlIHNlcnZpY2VcbiAgY29uc3Qgc2VydmljZTogQ29uc3VsdGF0aW9uU2VydmljZSA9IHtcbiAgICBzZXJ2aWNlSWQ6IGdlbmVyYXRlU2VydmljZUlkKHNlcnZpY2VSZXF1ZXN0LmRvY3RvcklkLCBzZXJ2aWNlUmVxdWVzdC50eXBlKSxcbiAgICAuLi5zZXJ2aWNlUmVxdWVzdCxcbiAgICBpc0VuYWJsZWQ6IHRydWUsXG4gICAgY3JlYXRlZEF0OiBuZXcgRGF0ZSgpLnRvSVNPU3RyaW5nKClcbiAgfTtcblxuICByZXR1cm4gc2VydmljZTtcbn1cblxuLyoqXG4gKiBFeGFtcGxlOiBDcmVhdGluZyBhdmFpbGFiaWxpdHkgd2l0aCB0aW1lIHNsb3QgZ2VuZXJhdGlvblxuICovXG5leHBvcnQgZnVuY3Rpb24gY3JlYXRlQXZhaWxhYmlsaXR5RXhhbXBsZSgpOiBEb2N0b3JBdmFpbGFiaWxpdHkge1xuICBjb25zdCBhdmFpbGFiaWxpdHlSZXF1ZXN0OiBEb2N0b3JBdmFpbGFiaWxpdHlDcmVhdGVSZXF1ZXN0ID0ge1xuICAgIGRvY3RvcklkOiAnZG9jLTc4OScsXG4gICAgYXZhaWxhYmxlRGF5czogWydNb25kYXknLCAnV2VkbmVzZGF5JywgJ0ZyaWRheSddLFxuICAgIHdvcmtTdGFydFRpbWU6ICcxMDowMCBBTScsXG4gICAgd29ya0VuZFRpbWU6ICcwNDowMCBQTScsXG4gICAgdGltZXpvbmU6ICdBbWVyaWNhL0xvc19BbmdlbGVzJyxcbiAgICBpc1JlY3VycmluZzogdHJ1ZVxuICB9O1xuXG4gIC8vIFZhbGlkYXRlIHRoZSBhdmFpbGFiaWxpdHlcbiAgY29uc3QgdmFsaWRhdGlvbkVycm9ycyA9IHZhbGlkYXRlRG9jdG9yQXZhaWxhYmlsaXR5Q3JlYXRlKGF2YWlsYWJpbGl0eVJlcXVlc3QpO1xuICBpZiAodmFsaWRhdGlvbkVycm9ycy5sZW5ndGggPiAwKSB7XG4gICAgdGhyb3cgbmV3IFZhbGlkYXRpb25FcnJvcih2YWxpZGF0aW9uRXJyb3JzKTtcbiAgfVxuXG4gIC8vIEdlbmVyYXRlIHRpbWUgc2xvdHNcbiAgY29uc3QgdGltZVNsb3RzID0gZ2VuZXJhdGVUaW1lU2xvdHMoXG4gICAgYXZhaWxhYmlsaXR5UmVxdWVzdC53b3JrU3RhcnRUaW1lLFxuICAgIGF2YWlsYWJpbGl0eVJlcXVlc3Qud29ya0VuZFRpbWUsXG4gICAgNDUsIC8vIDQ1LW1pbnV0ZSBzbG90c1xuICAgIDE1ICAvLyAxNS1taW51dGUgYnJlYWtzXG4gICk7XG5cbiAgLy8gQ3JlYXRlIHRoZSBhdmFpbGFiaWxpdHlcbiAgY29uc3QgYXZhaWxhYmlsaXR5OiBEb2N0b3JBdmFpbGFiaWxpdHkgPSB7XG4gICAgYXZhaWxhYmlsaXR5SWQ6IGdlbmVyYXRlQXZhaWxhYmlsaXR5SWQoYXZhaWxhYmlsaXR5UmVxdWVzdC5kb2N0b3JJZCwgYXZhaWxhYmlsaXR5UmVxdWVzdC5pc1JlY3VycmluZyksXG4gICAgLi4uYXZhaWxhYmlsaXR5UmVxdWVzdCxcbiAgICB0aW1lU2xvdHMsXG4gICAgY3JlYXRlZEF0OiBuZXcgRGF0ZSgpLnRvSVNPU3RyaW5nKClcbiAgfTtcblxuICByZXR1cm4gYXZhaWxhYmlsaXR5O1xufVxuXG4vKipcbiAqIEV4YW1wbGU6IExlZ2FjeSB0byBub3JtYWxpemVkIHRyYW5zZm9ybWF0aW9uXG4gKi9cbmV4cG9ydCBmdW5jdGlvbiBsZWdhY3lUcmFuc2Zvcm1hdGlvbkV4YW1wbGUoKToge1xuICBiYXNpY0luZm86IERvY3RvckJhc2ljSW5mbztcbiAgcHJvZmlsZTogRG9jdG9yUHJvZmlsZTtcbiAgc2VydmljZXM6IENvbnN1bHRhdGlvblNlcnZpY2VbXTtcbiAgYXZhaWxhYmlsaXR5OiBEb2N0b3JBdmFpbGFiaWxpdHk7XG59IHtcbiAgLy8gVHJhbnNmb3JtIGxlZ2FjeSBkb2N0b3IgdG8gbm9ybWFsaXplZCBmb3JtYXRcbiAgY29uc3QgYmFzaWNJbmZvID0gdHJhbnNmb3JtTGVnYWN5VG9Eb2N0b3JCYXNpY0luZm8oZXhhbXBsZUxlZ2FjeURvY3Rvcik7XG4gIGNvbnN0IHByb2ZpbGUgPSB0cmFuc2Zvcm1MZWdhY3lUb0RvY3RvclByb2ZpbGUoZXhhbXBsZUxlZ2FjeURvY3Rvcik7XG4gIGNvbnN0IHNlcnZpY2VzID0gdHJhbnNmb3JtTGVnYWN5VG9Db25zdWx0YXRpb25TZXJ2aWNlcyhleGFtcGxlTGVnYWN5RG9jdG9yKTtcbiAgY29uc3QgYXZhaWxhYmlsaXR5ID0gdHJhbnNmb3JtTGVnYWN5VG9Eb2N0b3JBdmFpbGFiaWxpdHkoZXhhbXBsZUxlZ2FjeURvY3Rvcik7XG5cbiAgcmV0dXJuIHsgYmFzaWNJbmZvLCBwcm9maWxlLCBzZXJ2aWNlcywgYXZhaWxhYmlsaXR5IH07XG59XG5cbi8qKlxuICogRXhhbXBsZTogQWdncmVnYXRpbmcgbm9ybWFsaXplZCBkYXRhIHRvIGNvbXBsZXRlIHByb2ZpbGVcbiAqL1xuZXhwb3J0IGZ1bmN0aW9uIGFnZ3JlZ2F0aW9uRXhhbXBsZSgpOiBDb21wbGV0ZURvY3RvclByb2ZpbGUge1xuICBjb25zdCBjb21wbGV0ZVByb2ZpbGUgPSBhZ2dyZWdhdGVUb0NvbXBsZXRlRG9jdG9yUHJvZmlsZShcbiAgICBleGFtcGxlRG9jdG9yQmFzaWNJbmZvLFxuICAgIGV4YW1wbGVEb2N0b3JQcm9maWxlLFxuICAgIGV4YW1wbGVDb25zdWx0YXRpb25TZXJ2aWNlcyxcbiAgICBleGFtcGxlRG9jdG9yQXZhaWxhYmlsaXR5XG4gICk7XG5cbiAgcmV0dXJuIGNvbXBsZXRlUHJvZmlsZTtcbn1cblxuLyoqXG4gKiBFeGFtcGxlOiBDb21wbGV0ZSBwcm9maWxlIGJhY2sgdG8gbGVnYWN5IGZvcm1hdFxuICovXG5leHBvcnQgZnVuY3Rpb24gYmFja3dhcmRDb21wYXRpYmlsaXR5RXhhbXBsZSgpOiBMZWdhY3lEb2N0b3Ige1xuICBjb25zdCBjb21wbGV0ZVByb2ZpbGUgPSBhZ2dyZWdhdGlvbkV4YW1wbGUoKTtcbiAgY29uc3QgbGVnYWN5RG9jdG9yID0gdHJhbnNmb3JtQ29tcGxldGVQcm9maWxlVG9MZWdhY3koY29tcGxldGVQcm9maWxlKTtcblxuICByZXR1cm4gbGVnYWN5RG9jdG9yO1xufVxuXG4vLyA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09XG4vLyBVVElMSVRZIERFTU9OU1RSQVRJT05TXG4vLyA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09XG5cbi8qKlxuICogRXhhbXBsZTogVGltZS1yZWxhdGVkIHV0aWxpdGllc1xuICovXG5leHBvcnQgZnVuY3Rpb24gdGltZVV0aWxpdGllc0V4YW1wbGUoKTogdm9pZCB7XG4gIC8vIEdlbmVyYXRlIHRpbWUgc2xvdHNcbiAgY29uc3Qgc2xvdHMgPSBnZW5lcmF0ZVRpbWVTbG90cygnMDk6MDAgQU0nLCAnMDU6MDAgUE0nLCAzMCwgNSk7XG4gIGNvbnNvbGUubG9nKCdHZW5lcmF0ZWQgdGltZSBzbG90czonLCBzbG90cy5sZW5ndGgpO1xuXG4gIC8vIENhbGN1bGF0ZSB0aW1lIGFnb1xuICBjb25zdCBwYXN0RGF0ZSA9ICcyMDI0LTAxLTAxVDEwOjAwOjAwLjAwMFonO1xuICBjb25zdCB0aW1lQWdvID0gY2FsY3VsYXRlVGltZUFnbyhwYXN0RGF0ZSk7XG4gIGNvbnNvbGUubG9nKCdUaW1lIGFnbzonLCB0aW1lQWdvKTtcblxuICAvLyBHZW5lcmF0ZSBJRHNcbiAgY29uc3Qgc2VydmljZUlkID0gZ2VuZXJhdGVTZXJ2aWNlSWQoJ2RvYy0xMjMnLCAndmlkZW8nKTtcbiAgY29uc3QgYXZhaWxhYmlsaXR5SWQgPSBnZW5lcmF0ZUF2YWlsYWJpbGl0eUlkKCdkb2MtMTIzJywgdHJ1ZSk7XG4gIGNvbnN0IHJldmlld0lkID0gZ2VuZXJhdGVSZXZpZXdJZCgpO1xuICBcbiAgY29uc29sZS5sb2coJ0dlbmVyYXRlZCBJRHM6JywgeyBzZXJ2aWNlSWQsIGF2YWlsYWJpbGl0eUlkLCByZXZpZXdJZCB9KTtcbn1cblxuLyoqXG4gKiBFeGFtcGxlOiBFcnJvciBoYW5kbGluZyB3aXRoIHZhbGlkYXRpb25cbiAqL1xuZXhwb3J0IGZ1bmN0aW9uIHZhbGlkYXRpb25FcnJvckV4YW1wbGUoKTogdm9pZCB7XG4gIHRyeSB7XG4gICAgLy8gSW52YWxpZCBkYXRhIHRoYXQgd2lsbCBmYWlsIHZhbGlkYXRpb25cbiAgICBjb25zdCBpbnZhbGlkRGF0YSA9IHtcbiAgICAgIG5hbWU6ICcnLCAvLyBFbXB0eSBuYW1lXG4gICAgICB0aXRsZTogJ0RvY3RvcicsXG4gICAgICBsb2NhdGlvbjogJ0NpdHknLFxuICAgICAgcmF0aW5nOiA2LCAvLyBJbnZhbGlkIHJhdGluZyAoPiA1KVxuICAgICAgeWVhcnNFeHBlcmllbmNlOiAtMSwgLy8gSW52YWxpZCBleHBlcmllbmNlICg8IDApXG4gICAgICBpbWFnZVBhdGg6ICdwYXRoL3RvL2ltYWdlLmpwZydcbiAgICB9O1xuXG4gICAgY29uc3QgdmFsaWRhdGlvblJlc3VsdCA9IHZhbGlkYXRlRG9jdG9yQmFzaWNJbmZvQ3JlYXRlKGludmFsaWREYXRhKTtcbiAgICBpZiAoIXZhbGlkYXRpb25SZXN1bHQuaXNWYWxpZCkge1xuICAgICAgdGhyb3cgbmV3IFZhbGlkYXRpb25FcnJvcih2YWxpZGF0aW9uUmVzdWx0LmVycm9ycyk7XG4gICAgfVxuICB9IGNhdGNoIChlcnJvcikge1xuICAgIGlmIChlcnJvciBpbnN0YW5jZW9mIFZhbGlkYXRpb25FcnJvcikge1xuICAgICAgY29uc29sZS5sb2coJ1ZhbGlkYXRpb24gZXJyb3JzOicsIChlcnJvciBhcyBWYWxpZGF0aW9uRXJyb3IpLmVycm9ycyk7XG4gICAgfVxuICB9XG59Il19