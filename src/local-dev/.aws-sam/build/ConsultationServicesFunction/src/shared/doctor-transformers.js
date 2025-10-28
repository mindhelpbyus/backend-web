"use strict";
/**
 * Data Transformation Utilities for Doctor Schema Migration
 *
 * This file contains utilities to transform data between the old monolithic doctor schema
 * and the new normalized schema structure. These transformers are essential for:
 * - Migrating existing data to the new structure
 * - Maintaining backward compatibility during transition
 * - Aggregating normalized data back to complete profiles
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.transformLegacyToDoctorBasicInfo = transformLegacyToDoctorBasicInfo;
exports.transformLegacyToDoctorProfile = transformLegacyToDoctorProfile;
exports.transformLegacyToConsultationServices = transformLegacyToConsultationServices;
exports.transformLegacyToDoctorAvailability = transformLegacyToDoctorAvailability;
exports.aggregateToCompleteDoctorProfile = aggregateToCompleteDoctorProfile;
exports.transformCompleteProfileToLegacy = transformCompleteProfileToLegacy;
exports.generateTimeSlots = generateTimeSlots;
exports.generateServiceId = generateServiceId;
exports.generateAvailabilityId = generateAvailabilityId;
exports.generateReviewId = generateReviewId;
exports.calculateTimeAgo = calculateTimeAgo;
exports.transformLegacyDoctorsBatch = transformLegacyDoctorsBatch;
exports.validateTransformedDataIntegrity = validateTransformedDataIntegrity;
// ============================================================================
// LEGACY TO NORMALIZED TRANSFORMATIONS
// ============================================================================
/**
 * Transforms legacy doctor data to DoctorBasicInfo
 */
function transformLegacyToDoctorBasicInfo(legacyDoctor) {
    return {
        doctorId: legacyDoctor.doctorId,
        name: `${legacyDoctor.firstName} ${legacyDoctor.lastName}`,
        title: legacyDoctor.specialization, // Map specialization to title
        location: legacyDoctor.address || 'Location not specified',
        rating: legacyDoctor.rating || 0,
        yearsExperience: legacyDoctor.experience || 0,
        imagePath: 'public/images/default-doctor.png', // Default image path
        createdAt: legacyDoctor.createdAt,
        updatedAt: legacyDoctor.updatedAt,
        isActive: legacyDoctor.isActive
    };
}
/**
 * Transforms legacy doctor data to DoctorProfile
 */
function transformLegacyToDoctorProfile(legacyDoctor) {
    // Transform education array to qualification string
    const educationalQualification = legacyDoctor.education?.join(', ') || 'Not specified';
    // Transform specialization to specialties array
    const specialties = legacyDoctor.specialization ? [legacyDoctor.specialization] : [];
    // Add certifications to specialties if available
    if (legacyDoctor.certifications && legacyDoctor.certifications.length > 0) {
        specialties.push(...legacyDoctor.certifications);
    }
    return {
        doctorId: legacyDoctor.doctorId,
        educationalQualification,
        specialties: Array.from(new Set(specialties)), // Remove duplicates
        bio: legacyDoctor.bio || 'No biography available',
        profileImagePath: 'public/images/default-doctor.png', // Default image path
        reviews: [], // Legacy data doesn't have structured reviews
        createdAt: legacyDoctor.createdAt,
        updatedAt: legacyDoctor.updatedAt
    };
}
/**
 * Transforms legacy doctor data to default ConsultationServices
 * Creates default services based on common consultation types
 */
function transformLegacyToConsultationServices(legacyDoctor) {
    const baseService = {
        doctorId: legacyDoctor.doctorId,
        pricePerHour: 10000, // Default $100.00 per hour (in cents)
        isEnabled: true,
        createdAt: legacyDoctor.createdAt,
        updatedAt: legacyDoctor.updatedAt
    };
    return [
        {
            ...baseService,
            serviceId: `${legacyDoctor.doctorId}#video`,
            type: 'video',
            iconPath: 'public/images/videocam.svg',
            displayName: 'Video Consultation',
            description: 'Face-to-face video consultation',
            duration: 30
        },
        {
            ...baseService,
            serviceId: `${legacyDoctor.doctorId}#chat`,
            type: 'chat',
            iconPath: 'public/images/chat.svg',
            displayName: 'Chat Consultation',
            description: 'Text-based consultation',
            duration: 30
        },
        {
            ...baseService,
            serviceId: `${legacyDoctor.doctorId}#phone`,
            type: 'phone',
            iconPath: 'public/images/phone.svg',
            displayName: 'Phone Consultation',
            description: 'Voice call consultation',
            duration: 30
        }
    ];
}
/**
 * Transforms legacy doctor availability to DoctorAvailability
 */
function transformLegacyToDoctorAvailability(legacyDoctor) {
    // Extract available days and times from legacy availability object
    const availableDays = [];
    let workStartTime = '09:00 AM';
    let workEndTime = '05:00 PM';
    if (legacyDoctor.availability) {
        Object.keys(legacyDoctor.availability).forEach(day => {
            // Capitalize first letter to match our day format
            const formattedDay = day.charAt(0).toUpperCase() + day.slice(1).toLowerCase();
            availableDays.push(formattedDay);
            // Use the first available day's times as default
            if (availableDays.length === 1) {
                workStartTime = legacyDoctor.availability[day].start || workStartTime;
                workEndTime = legacyDoctor.availability[day].end || workEndTime;
            }
        });
    }
    // Default to weekdays if no availability specified
    if (availableDays.length === 0) {
        availableDays.push('Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday');
    }
    return {
        availabilityId: `${legacyDoctor.doctorId}#recurring`,
        doctorId: legacyDoctor.doctorId,
        availableDays,
        workStartTime,
        workEndTime,
        timeSlots: [], // Will be generated separately
        timezone: 'America/New_York', // Default timezone
        isRecurring: true,
        createdAt: legacyDoctor.createdAt,
        updatedAt: legacyDoctor.updatedAt
    };
}
// ============================================================================
// NORMALIZED TO COMPLETE PROFILE TRANSFORMATION
// ============================================================================
/**
 * Aggregates normalized data into a complete doctor profile
 */
function aggregateToCompleteDoctorProfile(basicInfo, profile, services, availability) {
    return {
        // Basic Information
        doctorId: basicInfo.doctorId,
        name: basicInfo.name,
        title: basicInfo.title,
        location: basicInfo.location,
        rating: basicInfo.rating,
        yearsExperience: basicInfo.yearsExperience,
        imagePath: basicInfo.imagePath,
        // Profile Information
        educationalQualification: profile.educationalQualification,
        specialties: profile.specialties,
        bio: profile.bio,
        profileImagePath: profile.profileImagePath,
        reviews: profile.reviews,
        // Consultation Services
        consultationServices: services,
        // Availability
        availability: availability,
        // Metadata
        createdAt: basicInfo.createdAt,
        updatedAt: basicInfo.updatedAt || profile.updatedAt,
        isActive: basicInfo.isActive
    };
}
// ============================================================================
// COMPLETE PROFILE TO LEGACY TRANSFORMATION
// ============================================================================
/**
 * Transforms complete doctor profile back to legacy format for backward compatibility
 */
function transformCompleteProfileToLegacy(completeProfile) {
    // Split name back to first and last name
    const nameParts = completeProfile.name.split(' ');
    const firstName = nameParts[0] || '';
    const lastName = nameParts.slice(1).join(' ') || '';
    // Transform availability back to legacy format
    const availability = {};
    completeProfile.availability.availableDays.forEach(day => {
        availability[day.toLowerCase()] = {
            start: completeProfile.availability.workStartTime,
            end: completeProfile.availability.workEndTime
        };
    });
    // Extract education from qualification string
    const education = completeProfile.educationalQualification
        .split(',')
        .map(qual => qual.trim())
        .filter(qual => qual.length > 0);
    return {
        doctorId: completeProfile.doctorId,
        email: `${completeProfile.doctorId}@example.com`, // Generate placeholder email
        firstName,
        lastName,
        specialization: completeProfile.title,
        licenseNumber: `LIC-${completeProfile.doctorId}`, // Generate placeholder license
        phoneNumber: undefined, // Not available in new schema
        address: completeProfile.location,
        bio: completeProfile.bio,
        experience: completeProfile.yearsExperience,
        education,
        certifications: completeProfile.specialties.slice(1), // First specialty is main, rest are certifications
        availability,
        rating: completeProfile.rating,
        reviewCount: completeProfile.reviews.length,
        createdAt: completeProfile.createdAt,
        updatedAt: completeProfile.updatedAt,
        isActive: completeProfile.isActive
    };
}
// ============================================================================
// TIME SLOT GENERATION UTILITIES
// ============================================================================
/**
 * Generates time slots based on work hours and slot duration
 */
function generateTimeSlots(workStartTime, workEndTime, slotDurationMinutes = 30, breakDurationMinutes = 0) {
    const slots = [];
    // Parse start and end times
    const startTime = parseTimeString(workStartTime);
    const endTime = parseTimeString(workEndTime);
    if (!startTime || !endTime) {
        return slots;
    }
    let currentTime = new Date(startTime);
    const endDateTime = new Date(endTime);
    let slotIndex = 0;
    while (currentTime < endDateTime) {
        const slotEndTime = new Date(currentTime.getTime() + slotDurationMinutes * 60000);
        // Don't create slot if it would extend beyond work end time
        if (slotEndTime > endDateTime) {
            break;
        }
        const slot = {
            slotId: `slot-${slotIndex++}`,
            startTime: formatTimeString(currentTime),
            endTime: formatTimeString(slotEndTime),
            isAvailable: true,
            isBooked: false
        };
        slots.push(slot);
        // Move to next slot (including break time)
        currentTime = new Date(slotEndTime.getTime() + breakDurationMinutes * 60000);
    }
    return slots;
}
/**
 * Parses time string (e.g., "09:00 AM") to Date object
 */
function parseTimeString(timeString) {
    const timeRegex = /^(\d{1,2}):(\d{2}) (AM|PM)$/;
    const match = timeString.match(timeRegex);
    if (!match) {
        return null;
    }
    let hours = parseInt(match[1], 10);
    const minutes = parseInt(match[2], 10);
    const period = match[3];
    // Convert to 24-hour format
    if (period === 'PM' && hours !== 12) {
        hours += 12;
    }
    else if (period === 'AM' && hours === 12) {
        hours = 0;
    }
    const date = new Date();
    date.setHours(hours, minutes, 0, 0);
    return date;
}
/**
 * Formats Date object to time string (e.g., "09:00 AM")
 */
function formatTimeString(date) {
    let hours = date.getHours();
    const minutes = date.getMinutes();
    const period = hours >= 12 ? 'PM' : 'AM';
    // Convert to 12-hour format
    if (hours > 12) {
        hours -= 12;
    }
    else if (hours === 0) {
        hours = 12;
    }
    const hoursStr = hours.toString();
    const minutesStr = minutes.toString().padStart(2, '0');
    return `${hoursStr}:${minutesStr} ${period}`;
}
// ============================================================================
// UTILITY FUNCTIONS
// ============================================================================
/**
 * Generates a unique service ID from doctor ID and service type
 */
function generateServiceId(doctorId, serviceType) {
    return `${doctorId}#${serviceType}`;
}
/**
 * Generates a unique availability ID from doctor ID and date/recurring pattern
 */
function generateAvailabilityId(doctorId, isRecurring, specificDate) {
    if (isRecurring) {
        return `${doctorId}#recurring`;
    }
    else if (specificDate) {
        return `${doctorId}#${specificDate}`;
    }
    else {
        return `${doctorId}#${new Date().toISOString().split('T')[0]}`;
    }
}
/**
 * Generates a unique review ID
 */
function generateReviewId() {
    return `review-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}
/**
 * Calculates human-readable time ago string
 */
function calculateTimeAgo(createdAt) {
    const now = new Date();
    const created = new Date(createdAt);
    const diffMs = now.getTime() - created.getTime();
    const diffMinutes = Math.floor(diffMs / (1000 * 60));
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
    const diffWeeks = Math.floor(diffDays / 7);
    const diffMonths = Math.floor(diffDays / 30);
    const diffYears = Math.floor(diffDays / 365);
    if (diffMinutes < 60) {
        return `${diffMinutes} minute${diffMinutes !== 1 ? 's' : ''} ago`;
    }
    else if (diffHours < 24) {
        return `${diffHours} hour${diffHours !== 1 ? 's' : ''} ago`;
    }
    else if (diffDays < 7) {
        return `${diffDays} day${diffDays !== 1 ? 's' : ''} ago`;
    }
    else if (diffWeeks < 4) {
        return `${diffWeeks} week${diffWeeks !== 1 ? 's' : ''} ago`;
    }
    else if (diffMonths < 12) {
        return `${diffMonths} month${diffMonths !== 1 ? 's' : ''} ago`;
    }
    else {
        return `${diffYears} year${diffYears !== 1 ? 's' : ''} ago`;
    }
}
function transformLegacyDoctorsBatch(legacyDoctors) {
    return legacyDoctors.map(legacyDoctor => ({
        basicInfo: transformLegacyToDoctorBasicInfo(legacyDoctor),
        profile: transformLegacyToDoctorProfile(legacyDoctor),
        services: transformLegacyToConsultationServices(legacyDoctor),
        availability: transformLegacyToDoctorAvailability(legacyDoctor)
    }));
}
/**
 * Validates transformed data integrity
 */
function validateTransformedDataIntegrity(data) {
    const errors = [];
    // Check that all components have the same doctorId
    const doctorId = data.basicInfo.doctorId;
    if (data.profile.doctorId !== doctorId) {
        errors.push('Profile doctorId does not match basic info doctorId');
    }
    if (data.availability.doctorId !== doctorId) {
        errors.push('Availability doctorId does not match basic info doctorId');
    }
    data.services.forEach((service, index) => {
        if (service.doctorId !== doctorId) {
            errors.push(`Service at index ${index} doctorId does not match basic info doctorId`);
        }
    });
    return errors;
}
//# sourceMappingURL=doctor-transformers.js.map