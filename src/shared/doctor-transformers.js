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
    var _a;
    // Transform education array to qualification string
    const educationalQualification = ((_a = legacyDoctor.education) === null || _a === void 0 ? void 0 : _a.join(', ')) || 'Not specified';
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
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiZG9jdG9yLXRyYW5zZm9ybWVycy5qcyIsInNvdXJjZVJvb3QiOiIiLCJzb3VyY2VzIjpbImRvY3Rvci10cmFuc2Zvcm1lcnMudHMiXSwibmFtZXMiOltdLCJtYXBwaW5ncyI6IjtBQUFBOzs7Ozs7OztHQVFHOztBQXFCSCw0RUFhQztBQUtELHdFQXNCQztBQU1ELHNGQXNDQztBQUtELGtGQXFDQztBQVNELDRFQWtDQztBQVNELDRFQXlDQztBQVNELDhDQTRDQztBQTBERCw4Q0FFQztBQUtELHdEQVFDO0FBS0QsNENBRUM7QUFLRCw0Q0F5QkM7QUFnQkQsa0VBT0M7QUFLRCw0RUFxQkM7QUF0YkQsK0VBQStFO0FBQy9FLHVDQUF1QztBQUN2QywrRUFBK0U7QUFFL0U7O0dBRUc7QUFDSCxTQUFnQixnQ0FBZ0MsQ0FBQyxZQUEwQjtJQUN6RSxPQUFPO1FBQ0wsUUFBUSxFQUFFLFlBQVksQ0FBQyxRQUFRO1FBQy9CLElBQUksRUFBRSxHQUFHLFlBQVksQ0FBQyxTQUFTLElBQUksWUFBWSxDQUFDLFFBQVEsRUFBRTtRQUMxRCxLQUFLLEVBQUUsWUFBWSxDQUFDLGNBQWMsRUFBRSw4QkFBOEI7UUFDbEUsUUFBUSxFQUFFLFlBQVksQ0FBQyxPQUFPLElBQUksd0JBQXdCO1FBQzFELE1BQU0sRUFBRSxZQUFZLENBQUMsTUFBTSxJQUFJLENBQUM7UUFDaEMsZUFBZSxFQUFFLFlBQVksQ0FBQyxVQUFVLElBQUksQ0FBQztRQUM3QyxTQUFTLEVBQUUsa0NBQWtDLEVBQUUscUJBQXFCO1FBQ3BFLFNBQVMsRUFBRSxZQUFZLENBQUMsU0FBUztRQUNqQyxTQUFTLEVBQUUsWUFBWSxDQUFDLFNBQVM7UUFDakMsUUFBUSxFQUFFLFlBQVksQ0FBQyxRQUFRO0tBQ2hDLENBQUM7QUFDSixDQUFDO0FBRUQ7O0dBRUc7QUFDSCxTQUFnQiw4QkFBOEIsQ0FBQyxZQUEwQjs7SUFDdkUsb0RBQW9EO0lBQ3BELE1BQU0sd0JBQXdCLEdBQUcsQ0FBQSxNQUFBLFlBQVksQ0FBQyxTQUFTLDBDQUFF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QUMsQ0FBQztJQUVILE9BQU8sTUFBTSxDQUFDO0FBQ2hCLENBQUMiLCJzb3VyY2VzQ29udGVudCI6WyIvKipcbiAqIERhdGEgVHJhbnNmb3JtYXRpb24gVXRpbGl0aWVzIGZvciBEb2N0b3IgU2NoZW1hIE1pZ3JhdGlvblxuICogXG4gKiBUaGlzIGZpbGUgY29udGFpbnMgdXRpbGl0aWVzIHRvIHRyYW5zZm9ybSBkYXRhIGJldHdlZW4gdGhlIG9sZCBtb25vbGl0aGljIGRvY3RvciBzY2hlbWFcbiAqIGFuZCB0aGUgbmV3IG5vcm1hbGl6ZWQgc2NoZW1hIHN0cnVjdHVyZS4gVGhlc2UgdHJhbnNmb3JtZXJzIGFyZSBlc3NlbnRpYWwgZm9yOlxuICogLSBNaWdyYXRpbmcgZXhpc3RpbmcgZGF0YSB0byB0aGUgbmV3IHN0cnVjdHVyZVxuICogLSBNYWludGFpbmluZyBiYWNrd2FyZCBjb21wYXRpYmlsaXR5IGR1cmluZyB0cmFuc2l0aW9uXG4gKiAtIEFnZ3JlZ2F0aW5nIG5vcm1hbGl6ZWQgZGF0YSBiYWNrIHRvIGNvbXBsZXRlIHByb2ZpbGVzXG4gKi9cblxuaW1wb3J0IHtcbiAgRG9jdG9yQmFzaWNJbmZvLFxuICBEb2N0b3JQcm9maWxlLFxuICBDb25zdWx0YXRpb25TZXJ2aWNlLFxuICBEb2N0b3JBdmFpbGFiaWxpdHksXG4gIENvbXBsZXRlRG9jdG9yUHJvZmlsZSxcbiAgTGVnYWN5RG9jdG9yLFxuICBSZXZpZXcsXG4gIFRpbWVTbG90LFxuICBDb25zdWx0YXRpb25UeXBlXG59IGZyb20gJy4vZG9jdG9yLXNjaGVtYXMnO1xuXG4vLyA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09XG4vLyBMRUdBQ1kgVE8gTk9STUFMSVpFRCBUUkFOU0ZPUk1BVElPTlNcbi8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cblxuLyoqXG4gKiBUcmFuc2Zvcm1zIGxlZ2FjeSBkb2N0b3IgZGF0YSB0byBEb2N0b3JCYXNpY0luZm9cbiAqL1xuZXhwb3J0IGZ1bmN0aW9uIHRyYW5zZm9ybUxlZ2FjeVRvRG9jdG9yQmFzaWNJbmZvKGxlZ2FjeURvY3RvcjogTGVnYWN5RG9jdG9yKTogRG9jdG9yQmFzaWNJbmZvIHtcbiAgcmV0dXJuIHtcbiAgICBkb2N0b3JJZDogbGVnYWN5RG9jdG9yLmRvY3RvcklkLFxuICAgIG5hbWU6IGAke2xlZ2FjeURvY3Rvci5maXJzdE5hbWV9ICR7bGVnYWN5RG9jdG9yLmxhc3ROYW1lfWAsXG4gICAgdGl0bGU6IGxlZ2FjeURvY3Rvci5zcGVjaWFsaXphdGlvbiwgLy8gTWFwIHNwZWNpYWxpemF0aW9uIHRvIHRpdGxlXG4gICAgbG9jYXRpb246IGxlZ2FjeURvY3Rvci5hZGRyZXNzIHx8ICdMb2NhdGlvbiBub3Qgc3BlY2lmaWVkJyxcbiAgICByYXRpbmc6IGxlZ2FjeURvY3Rvci5yYXRpbmcgfHwgMCxcbiAgICB5ZWFyc0V4cGVyaWVuY2U6IGxlZ2FjeURvY3Rvci5leHBlcmllbmNlIHx8IDAsXG4gICAgaW1hZ2VQYXRoOiAncHVibGljL2ltYWdlcy9kZWZhdWx0LWRvY3Rvci5wbmcnLCAvLyBEZWZhdWx0IGltYWdlIHBhdGhcbiAgICBjcmVhdGVkQXQ6IGxlZ2FjeURvY3Rvci5jcmVhdGVkQXQsXG4gICAgdXBkYXRlZEF0OiBsZWdhY3lEb2N0b3IudXBkYXRlZEF0LFxuICAgIGlzQWN0aXZlOiBsZWdhY3lEb2N0b3IuaXNBY3RpdmVcbiAgfTtcbn1cblxuLyoqXG4gKiBUcmFuc2Zvcm1zIGxlZ2FjeSBkb2N0b3IgZGF0YSB0byBEb2N0b3JQcm9maWxlXG4gKi9cbmV4cG9ydCBmdW5jdGlvbiB0cmFuc2Zvcm1MZWdhY3lUb0RvY3RvclByb2ZpbGUobGVnYWN5RG9jdG9yOiBMZWdhY3lEb2N0b3IpOiBEb2N0b3JQcm9maWxlIHtcbiAgLy8gVHJhbnNmb3JtIGVkdWNhdGlvbiBhcnJheSB0byBxdWFsaWZpY2F0aW9uIHN0cmluZ1xuICBjb25zdCBlZHVjYXRpb25hbFF1YWxpZmljYXRpb24gPSBsZWdhY3lEb2N0b3IuZWR1Y2F0aW9uPy5qb2luKCcsICcpIHx8ICdOb3Qgc3BlY2lmaWVkJztcbiAgXG4gIC8vIFRyYW5zZm9ybSBzcGVjaWFsaXphdGlvbiB0byBzcGVjaWFsdGllcyBhcnJheVxuICBjb25zdCBzcGVjaWFsdGllcyA9IGxlZ2FjeURvY3Rvci5zcGVjaWFsaXphdGlvbiA/IFtsZWdhY3lEb2N0b3Iuc3BlY2lhbGl6YXRpb25dIDogW107XG4gIFxuICAvLyBBZGQgY2VydGlmaWNhdGlvbnMgdG8gc3BlY2lhbHRpZXMgaWYgYXZhaWxhYmxlXG4gIGlmIChsZWdhY3lEb2N0b3IuY2VydGlmaWNhdGlvbnMgJiYgbGVnYWN5RG9jdG9yLmNlcnRpZmljYXRpb25zLmxlbmd0aCA+IDApIHtcbiAgICBzcGVjaWFsdGllcy5wdXNoKC4uLmxlZ2FjeURvY3Rvci5jZXJ0aWZpY2F0aW9ucyk7XG4gIH1cblxuICByZXR1cm4ge1xuICAgIGRvY3RvcklkOiBsZWdhY3lEb2N0b3IuZG9jdG9ySWQsXG4gICAgZWR1Y2F0aW9uYWxRdWFsaWZpY2F0aW9uLFxuICAgIHNwZWNpYWx0aWVzOiBBcnJheS5mcm9tKG5ldyBTZXQoc3BlY2lhbHRpZXMpKSwgLy8gUmVtb3ZlIGR1cGxpY2F0ZXNcbiAgICBiaW86IGxlZ2FjeURvY3Rvci5iaW8gfHwgJ05vIGJpb2dyYXBoeSBhdmFpbGFibGUnLFxuICAgIHByb2ZpbGVJbWFnZVBhdGg6ICdwdWJsaWMvaW1hZ2VzL2RlZmF1bHQtZG9jdG9yLnBuZycsIC8vIERlZmF1bHQgaW1hZ2UgcGF0aFxuICAgIHJldmlld3M6IFtdLCAvLyBMZWdhY3kgZGF0YSBkb2Vzbid0IGhhdmUgc3RydWN0dXJlZCByZXZpZXdzXG4gICAgY3JlYXRlZEF0OiBsZWdhY3lEb2N0b3IuY3JlYXRlZEF0LFxuICAgIHVwZGF0ZWRBdDogbGVnYWN5RG9jdG9yLnVwZGF0ZWRBdFxuICB9O1xufVxuXG4vKipcbiAqIFRyYW5zZm9ybXMgbGVnYWN5IGRvY3RvciBkYXRhIHRvIGRlZmF1bHQgQ29uc3VsdGF0aW9uU2VydmljZXNcbiAqIENyZWF0ZXMgZGVmYXVsdCBzZXJ2aWNlcyBiYXNlZCBvbiBjb21tb24gY29uc3VsdGF0aW9uIHR5cGVzXG4gKi9cbmV4cG9ydCBmdW5jdGlvbiB0cmFuc2Zvcm1MZWdhY3lUb0NvbnN1bHRhdGlvblNlcnZpY2VzKGxlZ2FjeURvY3RvcjogTGVnYWN5RG9jdG9yKTogQ29uc3VsdGF0aW9uU2VydmljZVtdIHtcbiAgY29uc3QgYmFzZVNlcnZpY2UgPSB7XG4gICAgZG9jdG9ySWQ6IGxlZ2FjeURvY3Rvci5kb2N0b3JJZCxcbiAgICBwcmljZVBlckhvdXI6IDEwMDAwLCAvLyBEZWZhdWx0ICQxMDAuMDAgcGVyIGhvdXIgKGluIGNlbnRzKVxuICAgIGlzRW5hYmxlZDogdHJ1ZSxcbiAgICBjcmVhdGVkQXQ6IGxlZ2FjeURvY3Rvci5jcmVhdGVkQXQsXG4gICAgdXBkYXRlZEF0OiBsZWdhY3lEb2N0b3IudXBkYXRlZEF0XG4gIH07XG5cbiAgcmV0dXJuIFtcbiAgICB7XG4gICAgICAuLi5iYXNlU2VydmljZSxcbiAgICAgIHNlcnZpY2VJZDogYCR7bGVnYWN5RG9jdG9yLmRvY3RvcklkfSN2aWRlb2AsXG4gICAgICB0eXBlOiAndmlkZW8nIGFzIENvbnN1bHRhdGlvblR5cGUsXG4gICAgICBpY29uUGF0aDogJ3B1YmxpYy9pbWFnZXMvdmlkZW9jYW0uc3ZnJyxcbiAgICAgIGRpc3BsYXlOYW1lOiAnVmlkZW8gQ29uc3VsdGF0aW9uJyxcbiAgICAgIGRlc2NyaXB0aW9uOiAnRmFjZS10by1mYWNlIHZpZGVvIGNvbnN1bHRhdGlvbicsXG4gICAgICBkdXJhdGlvbjogMzBcbiAgICB9LFxuICAgIHtcbiAgICAgIC4uLmJhc2VTZXJ2aWNlLFxuICAgICAgc2VydmljZUlkOiBgJHtsZWdhY3lEb2N0b3IuZG9jdG9ySWR9I2NoYXRgLFxuICAgICAgdHlwZTogJ2NoYXQnIGFzIENvbnN1bHRhdGlvblR5cGUsXG4gICAgICBpY29uUGF0aDogJ3B1YmxpYy9pbWFnZXMvY2hhdC5zdmcnLFxuICAgICAgZGlzcGxheU5hbWU6ICdDaGF0IENvbnN1bHRhdGlvbicsXG4gICAgICBkZXNjcmlwdGlvbjogJ1RleHQtYmFzZWQgY29uc3VsdGF0aW9uJyxcbiAgICAgIGR1cmF0aW9uOiAzMFxuICAgIH0sXG4gICAge1xuICAgICAgLi4uYmFzZVNlcnZpY2UsXG4gICAgICBzZXJ2aWNlSWQ6IGAke2xlZ2FjeURvY3Rvci5kb2N0b3JJZH0jcGhvbmVgLFxuICAgICAgdHlwZTogJ3Bob25lJyBhcyBDb25zdWx0YXRpb25UeXBlLFxuICAgICAgaWNvblBhdGg6ICdwdWJsaWMvaW1hZ2VzL3Bob25lLnN2ZycsXG4gICAgICBkaXNwbGF5TmFtZTogJ1Bob25lIENvbnN1bHRhdGlvbicsXG4gICAgICBkZXNjcmlwdGlvbjogJ1ZvaWNlIGNhbGwgY29uc3VsdGF0aW9uJyxcbiAgICAgIGR1cmF0aW9uOiAzMFxuICAgIH1cbiAgXTtcbn1cblxuLyoqXG4gKiBUcmFuc2Zvcm1zIGxlZ2FjeSBkb2N0b3IgYXZhaWxhYmlsaXR5IHRvIERvY3RvckF2YWlsYWJpbGl0eVxuICovXG5leHBvcnQgZnVuY3Rpb24gdHJhbnNmb3JtTGVnYWN5VG9Eb2N0b3JBdmFpbGFiaWxpdHkobGVnYWN5RG9jdG9yOiBMZWdhY3lEb2N0b3IpOiBEb2N0b3JBdmFpbGFiaWxpdHkge1xuICAvLyBFeHRyYWN0IGF2YWlsYWJsZSBkYXlzIGFuZCB0aW1lcyBmcm9tIGxlZ2FjeSBhdmFpbGFiaWxpdHkgb2JqZWN0XG4gIGNvbnN0IGF2YWlsYWJsZURheXM6IHN0cmluZ1tdID0gW107XG4gIGxldCB3b3JrU3RhcnRUaW1lID0gJzA5OjAwIEFNJztcbiAgbGV0IHdvcmtFbmRUaW1lID0gJzA1OjAwIFBNJztcblxuICBpZiAobGVnYWN5RG9jdG9yLmF2YWlsYWJpbGl0eSkge1xuICAgIE9iamVjdC5rZXlzKGxlZ2FjeURvY3Rvci5hdmFpbGFiaWxpdHkpLmZvckVhY2goZGF5ID0+IHtcbiAgICAgIC8vIENhcGl0YWxpemUgZmlyc3QgbGV0dGVyIHRvIG1hdGNoIG91ciBkYXkgZm9ybWF0XG4gICAgICBjb25zdCBmb3JtYXR0ZWREYXkgPSBkYXkuY2hhckF0KDApLnRvVXBwZXJDYXNlKCkgKyBkYXkuc2xpY2UoMSkudG9Mb3dlckNhc2UoKTtcbiAgICAgIGF2YWlsYWJsZURheXMucHVzaChmb3JtYXR0ZWREYXkpO1xuICAgICAgXG4gICAgICAvLyBVc2UgdGhlIGZpcnN0IGF2YWlsYWJsZSBkYXkncyB0aW1lcyBhcyBkZWZhdWx0XG4gICAgICBpZiAoYXZhaWxhYmxlRGF5cy5sZW5ndGggPT09IDEpIHtcbiAgICAgICAgd29ya1N0YXJ0VGltZSA9IGxlZ2FjeURvY3Rvci5hdmFpbGFiaWxpdHkhW2RheV0uc3RhcnQgfHwgd29ya1N0YXJ0VGltZTtcbiAgICAgICAgd29ya0VuZFRpbWUgPSBsZWdhY3lEb2N0b3IuYXZhaWxhYmlsaXR5IVtkYXldLmVuZCB8fCB3b3JrRW5kVGltZTtcbiAgICAgIH1cbiAgICB9KTtcbiAgfVxuXG4gIC8vIERlZmF1bHQgdG8gd2Vla2RheXMgaWYgbm8gYXZhaWxhYmlsaXR5IHNwZWNpZmllZFxuICBpZiAoYXZhaWxhYmxlRGF5cy5sZW5ndGggPT09IDApIHtcbiAgICBhdmFpbGFibGVEYXlzLnB1c2goJ01vbmRheScsICdUdWVzZGF5JywgJ1dlZG5lc2RheScsICdUaHVyc2RheScsICdGcmlkYXknKTtcbiAgfVxuXG4gIHJldHVybiB7XG4gICAgYXZhaWxhYmlsaXR5SWQ6IGAke2xlZ2FjeURvY3Rvci5kb2N0b3JJZH0jcmVjdXJyaW5nYCxcbiAgICBkb2N0b3JJZDogbGVnYWN5RG9jdG9yLmRvY3RvcklkLFxuICAgIGF2YWlsYWJsZURheXMsXG4gICAgd29ya1N0YXJ0VGltZSxcbiAgICB3b3JrRW5kVGltZSxcbiAgICB0aW1lU2xvdHM6IFtdLCAvLyBXaWxsIGJlIGdlbmVyYXRlZCBzZXBhcmF0ZWx5XG4gICAgdGltZXpvbmU6ICdBbWVyaWNhL05ld19Zb3JrJywgLy8gRGVmYXVsdCB0aW1lem9uZVxuICAgIGlzUmVjdXJyaW5nOiB0cnVlLFxuICAgIGNyZWF0ZWRBdDogbGVnYWN5RG9jdG9yLmNyZWF0ZWRBdCxcbiAgICB1cGRhdGVkQXQ6IGxlZ2FjeURvY3Rvci51cGRhdGVkQXRcbiAgfTtcbn1cblxuLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PVxuLy8gTk9STUFMSVpFRCBUTyBDT01QTEVURSBQUk9GSUxFIFRSQU5TRk9STUFUSU9OXG4vLyA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09XG5cbi8qKlxuICogQWdncmVnYXRlcyBub3JtYWxpemVkIGRhdGEgaW50byBhIGNvbXBsZXRlIGRvY3RvciBwcm9maWxlXG4gKi9cbmV4cG9ydCBmdW5jdGlvbiBhZ2dyZWdhdGVUb0NvbXBsZXRlRG9jdG9yUHJvZmlsZShcbiAgYmFzaWNJbmZvOiBEb2N0b3JCYXNpY0luZm8sXG4gIHByb2ZpbGU6IERvY3RvclByb2ZpbGUsXG4gIHNlcnZpY2VzOiBDb25zdWx0YXRpb25TZXJ2aWNlW10sXG4gIGF2YWlsYWJpbGl0eTogRG9jdG9yQXZhaWxhYmlsaXR5XG4pOiBDb21wbGV0ZURvY3RvclByb2ZpbGUge1xuICByZXR1cm4ge1xuICAgIC8vIEJhc2ljIEluZm9ybWF0aW9uXG4gICAgZG9jdG9ySWQ6IGJhc2ljSW5mby5kb2N0b3JJZCxcbiAgICBuYW1lOiBiYXNpY0luZm8ubmFtZSxcbiAgICB0aXRsZTogYmFzaWNJbmZvLnRpdGxlLFxuICAgIGxvY2F0aW9uOiBiYXNpY0luZm8ubG9jYXRpb24sXG4gICAgcmF0aW5nOiBiYXNpY0luZm8ucmF0aW5nLFxuICAgIHllYXJzRXhwZXJpZW5jZTogYmFzaWNJbmZvLnllYXJzRXhwZXJpZW5jZSxcbiAgICBpbWFnZVBhdGg6IGJhc2ljSW5mby5pbWFnZVBhdGgsXG4gICAgXG4gICAgLy8gUHJvZmlsZSBJbmZvcm1hdGlvblxuICAgIGVkdWNhdGlvbmFsUXVhbGlmaWNhdGlvbjogcHJvZmlsZS5lZHVjYXRpb25hbFF1YWxpZmljYXRpb24sXG4gICAgc3BlY2lhbHRpZXM6IHByb2ZpbGUuc3BlY2lhbHRpZXMsXG4gICAgYmlvOiBwcm9maWxlLmJpbyxcbiAgICBwcm9maWxlSW1hZ2VQYXRoOiBwcm9maWxlLnByb2ZpbGVJbWFnZVBhdGgsXG4gICAgcmV2aWV3czogcHJvZmlsZS5yZXZpZXdzLFxuICAgIFxuICAgIC8vIENvbnN1bHRhdGlvbiBTZXJ2aWNlc1xuICAgIGNvbnN1bHRhdGlvblNlcnZpY2VzOiBzZXJ2aWNlcyxcbiAgICBcbiAgICAvLyBBdmFpbGFiaWxpdHlcbiAgICBhdmFpbGFiaWxpdHk6IGF2YWlsYWJpbGl0eSxcbiAgICBcbiAgICAvLyBNZXRhZGF0YVxuICAgIGNyZWF0ZWRBdDogYmFzaWNJbmZvLmNyZWF0ZWRBdCxcbiAgICB1cGRhdGVkQXQ6IGJhc2ljSW5mby51cGRhdGVkQXQgfHwgcHJvZmlsZS51cGRhdGVkQXQsXG4gICAgaXNBY3RpdmU6IGJhc2ljSW5mby5pc0FjdGl2ZVxuICB9O1xufVxuXG4vLyA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09XG4vLyBDT01QTEVURSBQUk9GSUxFIFRPIExFR0FDWSBUUkFOU0ZPUk1BVElPTlxuLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PVxuXG4vKipcbiAqIFRyYW5zZm9ybXMgY29tcGxldGUgZG9jdG9yIHByb2ZpbGUgYmFjayB0byBsZWdhY3kgZm9ybWF0IGZvciBiYWNrd2FyZCBjb21wYXRpYmlsaXR5XG4gKi9cbmV4cG9ydCBmdW5jdGlvbiB0cmFuc2Zvcm1Db21wbGV0ZVByb2ZpbGVUb0xlZ2FjeShjb21wbGV0ZVByb2ZpbGU6IENvbXBsZXRlRG9jdG9yUHJvZmlsZSk6IExlZ2FjeURvY3RvciB7XG4gIC8vIFNwbGl0IG5hbWUgYmFjayB0byBmaXJzdCBhbmQgbGFzdCBuYW1lXG4gIGNvbnN0IG5hbWVQYXJ0cyA9IGNvbXBsZXRlUHJvZmlsZS5uYW1lLnNwbGl0KCcgJyk7XG4gIGNvbnN0IGZpcnN0TmFtZSA9IG5hbWVQYXJ0c1swXSB8fCAnJztcbiAgY29uc3QgbGFzdE5hbWUgPSBuYW1lUGFydHMuc2xpY2UoMSkuam9pbignICcpIHx8ICcnO1xuXG4gIC8vIFRyYW5zZm9ybSBhdmFpbGFiaWxpdHkgYmFjayB0byBsZWdhY3kgZm9ybWF0XG4gIGNvbnN0IGF2YWlsYWJpbGl0eTogeyBbZGF5OiBzdHJpbmddOiB7IHN0YXJ0OiBzdHJpbmc7IGVuZDogc3RyaW5nIH0gfSA9IHt9O1xuICBjb21wbGV0ZVByb2ZpbGUuYXZhaWxhYmlsaXR5LmF2YWlsYWJsZURheXMuZm9yRWFjaChkYXkgPT4ge1xuICAgIGF2YWlsYWJpbGl0eVtkYXkudG9Mb3dlckNhc2UoKV0gPSB7XG4gICAgICBzdGFydDogY29tcGxldGVQcm9maWxlLmF2YWlsYWJpbGl0eS53b3JrU3RhcnRUaW1lLFxuICAgICAgZW5kOiBjb21wbGV0ZVByb2ZpbGUuYXZhaWxhYmlsaXR5LndvcmtFbmRUaW1lXG4gICAgfTtcbiAgfSk7XG5cbiAgLy8gRXh0cmFjdCBlZHVjYXRpb24gZnJvbSBxdWFsaWZpY2F0aW9uIHN0cmluZ1xuICBjb25zdCBlZHVjYXRpb24gPSBjb21wbGV0ZVByb2ZpbGUuZWR1Y2F0aW9uYWxRdWFsaWZpY2F0aW9uXG4gICAgLnNwbGl0KCcsJylcbiAgICAubWFwKHF1YWwgPT4gcXVhbC50cmltKCkpXG4gICAgLmZpbHRlcihxdWFsID0+IHF1YWwubGVuZ3RoID4gMCk7XG5cbiAgcmV0dXJuIHtcbiAgICBkb2N0b3JJZDogY29tcGxldGVQcm9maWxlLmRvY3RvcklkLFxuICAgIGVtYWlsOiBgJHtjb21wbGV0ZVByb2ZpbGUuZG9jdG9ySWR9QGV4YW1wbGUuY29tYCwgLy8gR2VuZXJhdGUgcGxhY2Vob2xkZXIgZW1haWxcbiAgICBmaXJzdE5hbWUsXG4gICAgbGFzdE5hbWUsXG4gICAgc3BlY2lhbGl6YXRpb246IGNvbXBsZXRlUHJvZmlsZS50aXRsZSxcbiAgICBsaWNlbnNlTnVtYmVyOiBgTElDLSR7Y29tcGxldGVQcm9maWxlLmRvY3RvcklkfWAsIC8vIEdlbmVyYXRlIHBsYWNlaG9sZGVyIGxpY2Vuc2VcbiAgICBwaG9uZU51bWJlcjogdW5kZWZpbmVkLCAvLyBOb3QgYXZhaWxhYmxlIGluIG5ldyBzY2hlbWFcbiAgICBhZGRyZXNzOiBjb21wbGV0ZVByb2ZpbGUubG9jYXRpb24sXG4gICAgYmlvOiBjb21wbGV0ZVByb2ZpbGUuYmlvLFxuICAgIGV4cGVyaWVuY2U6IGNvbXBsZXRlUHJvZmlsZS55ZWFyc0V4cGVyaWVuY2UsXG4gICAgZWR1Y2F0aW9uLFxuICAgIGNlcnRpZmljYXRpb25zOiBjb21wbGV0ZVByb2ZpbGUuc3BlY2lhbHRpZXMuc2xpY2UoMSksIC8vIEZpcnN0IHNwZWNpYWx0eSBpcyBtYWluLCByZXN0IGFyZSBjZXJ0aWZpY2F0aW9uc1xuICAgIGF2YWlsYWJpbGl0eSxcbiAgICByYXRpbmc6IGNvbXBsZXRlUHJvZmlsZS5yYXRpbmcsXG4gICAgcmV2aWV3Q291bnQ6IGNvbXBsZXRlUHJvZmlsZS5yZXZpZXdzLmxlbmd0aCxcbiAgICBjcmVhdGVkQXQ6IGNvbXBsZXRlUHJvZmlsZS5jcmVhdGVkQXQsXG4gICAgdXBkYXRlZEF0OiBjb21wbGV0ZVByb2ZpbGUudXBkYXRlZEF0LFxuICAgIGlzQWN0aXZlOiBjb21wbGV0ZVByb2ZpbGUuaXNBY3RpdmVcbiAgfTtcbn1cblxuLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PVxuLy8gVElNRSBTTE9UIEdFTkVSQVRJT04gVVRJTElUSUVTXG4vLyA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09XG5cbi8qKlxuICogR2VuZXJhdGVzIHRpbWUgc2xvdHMgYmFzZWQgb24gd29yayBob3VycyBhbmQgc2xvdCBkdXJhdGlvblxuICovXG5leHBvcnQgZnVuY3Rpb24gZ2VuZXJhdGVUaW1lU2xvdHMoXG4gIHdvcmtTdGFydFRpbWU6IHN0cmluZyxcbiAgd29ya0VuZFRpbWU6IHN0cmluZyxcbiAgc2xvdER1cmF0aW9uTWludXRlczogbnVtYmVyID0gMzAsXG4gIGJyZWFrRHVyYXRpb25NaW51dGVzOiBudW1iZXIgPSAwXG4pOiBUaW1lU2xvdFtdIHtcbiAgY29uc3Qgc2xvdHM6IFRpbWVTbG90W10gPSBbXTtcbiAgXG4gIC8vIFBhcnNlIHN0YXJ0IGFuZCBlbmQgdGltZXNcbiAgY29uc3Qgc3RhcnRUaW1lID0gcGFyc2VUaW1lU3RyaW5nKHdvcmtTdGFydFRpbWUpO1xuICBjb25zdCBlbmRUaW1lID0gcGFyc2VUaW1lU3RyaW5nKHdvcmtFbmRUaW1lKTtcbiAgXG4gIGlmICghc3RhcnRUaW1lIHx8ICFlbmRUaW1lKSB7XG4gICAgcmV0dXJuIHNsb3RzO1xuICB9XG5cbiAgbGV0IGN1cnJlbnRUaW1lID0gbmV3IERhdGUoc3RhcnRUaW1lKTtcbiAgY29uc3QgZW5kRGF0ZVRpbWUgPSBuZXcgRGF0ZShlbmRUaW1lKTtcbiAgXG4gIGxldCBzbG90SW5kZXggPSAwO1xuICBcbiAgd2hpbGUgKGN1cnJlbnRUaW1lIDwgZW5kRGF0ZVRpbWUpIHtcbiAgICBjb25zdCBzbG90RW5kVGltZSA9IG5ldyBEYXRlKGN1cnJlbnRUaW1lLmdldFRpbWUoKSArIHNsb3REdXJhdGlvbk1pbnV0ZXMgKiA2MDAwMCk7XG4gICAgXG4gICAgLy8gRG9uJ3QgY3JlYXRlIHNsb3QgaWYgaXQgd291bGQgZXh0ZW5kIGJleW9uZCB3b3JrIGVuZCB0aW1lXG4gICAgaWYgKHNsb3RFbmRUaW1lID4gZW5kRGF0ZVRpbWUpIHtcbiAgICAgIGJyZWFrO1xuICAgIH1cbiAgICBcbiAgICBjb25zdCBzbG90OiBUaW1lU2xvdCA9IHtcbiAgICAgIHNsb3RJZDogYHNsb3QtJHtzbG90SW5kZXgrK31gLFxuICAgICAgc3RhcnRUaW1lOiBmb3JtYXRUaW1lU3RyaW5nKGN1cnJlbnRUaW1lKSxcbiAgICAgIGVuZFRpbWU6IGZvcm1hdFRpbWVTdHJpbmcoc2xvdEVuZFRpbWUpLFxuICAgICAgaXNBdmFpbGFibGU6IHRydWUsXG4gICAgICBpc0Jvb2tlZDogZmFsc2VcbiAgICB9O1xuICAgIFxuICAgIHNsb3RzLnB1c2goc2xvdCk7XG4gICAgXG4gICAgLy8gTW92ZSB0byBuZXh0IHNsb3QgKGluY2x1ZGluZyBicmVhayB0aW1lKVxuICAgIGN1cnJlbnRUaW1lID0gbmV3IERhdGUoc2xvdEVuZFRpbWUuZ2V0VGltZSgpICsgYnJlYWtEdXJhdGlvbk1pbnV0ZXMgKiA2MDAwMCk7XG4gIH1cbiAgXG4gIHJldHVybiBzbG90cztcbn1cblxuLyoqXG4gKiBQYXJzZXMgdGltZSBzdHJpbmcgKGUuZy4sIFwiMDk6MDAgQU1cIikgdG8gRGF0ZSBvYmplY3RcbiAqL1xuZnVuY3Rpb24gcGFyc2VUaW1lU3RyaW5nKHRpbWVTdHJpbmc6IHN0cmluZyk6IERhdGUgfCBudWxsIHtcbiAgY29uc3QgdGltZVJlZ2V4ID0gL14oXFxkezEsMn0pOihcXGR7Mn0pIChBTXxQTSkkLztcbiAgY29uc3QgbWF0Y2ggPSB0aW1lU3RyaW5nLm1hdGNoKHRpbWVSZWdleCk7XG4gIFxuICBpZiAoIW1hdGNoKSB7XG4gICAgcmV0dXJuIG51bGw7XG4gIH1cbiAgXG4gIGxldCBob3VycyA9IHBhcnNlSW50KG1hdGNoWzFdLCAxMCk7XG4gIGNvbnN0IG1pbnV0ZXMgPSBwYXJzZUludChtYXRjaFsyXSwgMTApO1xuICBjb25zdCBwZXJpb2QgPSBtYXRjaFszXTtcbiAgXG4gIC8vIENvbnZlcnQgdG8gMjQtaG91ciBmb3JtYXRcbiAgaWYgKHBlcmlvZCA9PT0gJ1BNJyAmJiBob3VycyAhPT0gMTIpIHtcbiAgICBob3VycyArPSAxMjtcbiAgfSBlbHNlIGlmIChwZXJpb2QgPT09ICdBTScgJiYgaG91cnMgPT09IDEyKSB7XG4gICAgaG91cnMgPSAwO1xuICB9XG4gIFxuICBjb25zdCBkYXRlID0gbmV3IERhdGUoKTtcbiAgZGF0ZS5zZXRIb3Vycyhob3VycywgbWludXRlcywgMCwgMCk7XG4gIFxuICByZXR1cm4gZGF0ZTtcbn1cblxuLyoqXG4gKiBGb3JtYXRzIERhdGUgb2JqZWN0IHRvIHRpbWUgc3RyaW5nIChlLmcuLCBcIjA5OjAwIEFNXCIpXG4gKi9cbmZ1bmN0aW9uIGZvcm1hdFRpbWVTdHJpbmcoZGF0ZTogRGF0ZSk6IHN0cmluZyB7XG4gIGxldCBob3VycyA9IGRhdGUuZ2V0SG91cnMoKTtcbiAgY29uc3QgbWludXRlcyA9IGRhdGUuZ2V0TWludXRlcygpO1xuICBjb25zdCBwZXJpb2QgPSBob3VycyA+PSAxMiA/ICdQTScgOiAnQU0nO1xuICBcbiAgLy8gQ29udmVydCB0byAxMi1ob3VyIGZvcm1hdFxuICBpZiAoaG91cnMgPiAxMikge1xuICAgIGhvdXJzIC09IDEyO1xuICB9IGVsc2UgaWYgKGhvdXJzID09PSAwKSB7XG4gICAgaG91cnMgPSAxMjtcbiAgfVxuICBcbiAgY29uc3QgaG91cnNTdHIgPSBob3Vycy50b1N0cmluZygpO1xuICBjb25zdCBtaW51dGVzU3RyID0gbWludXRlcy50b1N0cmluZygpLnBhZFN0YXJ0KDIsICcwJyk7XG4gIFxuICByZXR1cm4gYCR7aG91cnNTdHJ9OiR7bWludXRlc1N0cn0gJHtwZXJpb2R9YDtcbn1cblxuLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PVxuLy8gVVRJTElUWSBGVU5DVElPTlNcbi8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cblxuLyoqXG4gKiBHZW5lcmF0ZXMgYSB1bmlxdWUgc2VydmljZSBJRCBmcm9tIGRvY3RvciBJRCBhbmQgc2VydmljZSB0eXBlXG4gKi9cbmV4cG9ydCBmdW5jdGlvbiBnZW5lcmF0ZVNlcnZpY2VJZChkb2N0b3JJZDogc3RyaW5nLCBzZXJ2aWNlVHlwZTogQ29uc3VsdGF0aW9uVHlwZSk6IHN0cmluZyB7XG4gIHJldHVybiBgJHtkb2N0b3JJZH0jJHtzZXJ2aWNlVHlwZX1gO1xufVxuXG4vKipcbiAqIEdlbmVyYXRlcyBhIHVuaXF1ZSBhdmFpbGFiaWxpdHkgSUQgZnJvbSBkb2N0b3IgSUQgYW5kIGRhdGUvcmVjdXJyaW5nIHBhdHRlcm5cbiAqL1xuZXhwb3J0IGZ1bmN0aW9uIGdlbmVyYXRlQXZhaWxhYmlsaXR5SWQoZG9jdG9ySWQ6IHN0cmluZywgaXNSZWN1cnJpbmc6IGJvb2xlYW4sIHNwZWNpZmljRGF0ZT86IHN0cmluZyk6IHN0cmluZyB7XG4gIGlmIChpc1JlY3VycmluZykge1xuICAgIHJldHVybiBgJHtkb2N0b3JJZH0jcmVjdXJyaW5nYDtcbiAgfSBlbHNlIGlmIChzcGVjaWZpY0RhdGUpIHtcbiAgICByZXR1cm4gYCR7ZG9jdG9ySWR9IyR7c3BlY2lmaWNEYXRlfWA7XG4gIH0gZWxzZSB7XG4gICAgcmV0dXJuIGAke2RvY3RvcklkfSMke25ldyBEYXRlKCkudG9JU09TdHJpbmcoKS5zcGxpdCgnVCcpWzBdfWA7XG4gIH1cbn1cblxuLyoqXG4gKiBHZW5lcmF0ZXMgYSB1bmlxdWUgcmV2aWV3IElEXG4gKi9cbmV4cG9ydCBmdW5jdGlvbiBnZW5lcmF0ZVJldmlld0lkKCk6IHN0cmluZyB7XG4gIHJldHVybiBgcmV2aWV3LSR7RGF0ZS5ub3coKX0tJHtNYXRoLnJhbmRvbSgpLnRvU3RyaW5nKDM2KS5zdWJzdHIoMiwgOSl9YDtcbn1cblxuLyoqXG4gKiBDYWxjdWxhdGVzIGh1bWFuLXJlYWRhYmxlIHRpbWUgYWdvIHN0cmluZ1xuICovXG5leHBvcnQgZnVuY3Rpb24gY2FsY3VsYXRlVGltZUFnbyhjcmVhdGVkQXQ6IHN0cmluZyk6IHN0cmluZyB7XG4gIGNvbnN0IG5vdyA9IG5ldyBEYXRlKCk7XG4gIGNvbnN0IGNyZWF0ZWQgPSBuZXcgRGF0ZShjcmVhdGVkQXQpO1xuICBjb25zdCBkaWZmTXMgPSBub3cuZ2V0VGltZSgpIC0gY3JlYXRlZC5nZXRUaW1lKCk7XG4gIFxuICBjb25zdCBkaWZmTWludXRlcyA9IE1hdGguZmxvb3IoZGlmZk1zIC8gKDEwMDAgKiA2MCkpO1xuICBjb25zdCBkaWZmSG91cnMgPSBNYXRoLmZsb29yKGRpZmZNcyAvICgxMDAwICogNjAgKiA2MCkpO1xuICBjb25zdCBkaWZmRGF5cyA9IE1hdGguZmxvb3IoZGlmZk1zIC8gKDEwMDAgKiA2MCAqIDYwICogMjQpKTtcbiAgY29uc3QgZGlmZldlZWtzID0gTWF0aC5mbG9vcihkaWZmRGF5cyAvIDcpO1xuICBjb25zdCBkaWZmTW9udGhzID0gTWF0aC5mbG9vcihkaWZmRGF5cyAvIDMwKTtcbiAgY29uc3QgZGlmZlllYXJzID0gTWF0aC5mbG9vcihkaWZmRGF5cyAvIDM2NSk7XG4gIFxuICBpZiAoZGlmZk1pbnV0ZXMgPCA2MCkge1xuICAgIHJldHVybiBgJHtkaWZmTWludXRlc30gbWludXRlJHtkaWZmTWludXRlcyAhPT0gMSA/ICdzJyA6ICcnfSBhZ29gO1xuICB9IGVsc2UgaWYgKGRpZmZIb3VycyA8IDI0KSB7XG4gICAgcmV0dXJuIGAke2RpZmZIb3Vyc30gaG91ciR7ZGlmZkhvdXJzICE9PSAxID8gJ3MnIDogJyd9IGFnb2A7XG4gIH0gZWxzZSBpZiAoZGlmZkRheXMgPCA3KSB7XG4gICAgcmV0dXJuIGAke2RpZmZEYXlzfSBkYXkke2RpZmZEYXlzICE9PSAxID8gJ3MnIDogJyd9IGFnb2A7XG4gIH0gZWxzZSBpZiAoZGlmZldlZWtzIDwgNCkge1xuICAgIHJldHVybiBgJHtkaWZmV2Vla3N9IHdlZWske2RpZmZXZWVrcyAhPT0gMSA/ICdzJyA6ICcnfSBhZ29gO1xuICB9IGVsc2UgaWYgKGRpZmZNb250aHMgPCAxMikge1xuICAgIHJldHVybiBgJHtkaWZmTW9udGhzfSBtb250aCR7ZGlmZk1vbnRocyAhPT0gMSA/ICdzJyA6ICcnfSBhZ29gO1xuICB9IGVsc2Uge1xuICAgIHJldHVybiBgJHtkaWZmWWVhcnN9IHllYXIke2RpZmZZZWFycyAhPT0gMSA/ICdzJyA6ICcnfSBhZ29gO1xuICB9XG59XG5cbi8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cbi8vIEJBVENIIFRSQU5TRk9STUFUSU9OIFVUSUxJVElFU1xuLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PVxuXG4vKipcbiAqIFRyYW5zZm9ybXMgbXVsdGlwbGUgbGVnYWN5IGRvY3RvcnMgdG8gbm9ybWFsaXplZCBmb3JtYXRcbiAqL1xuZXhwb3J0IGludGVyZmFjZSBOb3JtYWxpemVkRG9jdG9yRGF0YSB7XG4gIGJhc2ljSW5mbzogRG9jdG9yQmFzaWNJbmZvO1xuICBwcm9maWxlOiBEb2N0b3JQcm9maWxlO1xuICBzZXJ2aWNlczogQ29uc3VsdGF0aW9uU2VydmljZVtdO1xuICBhdmFpbGFiaWxpdHk6IERvY3RvckF2YWlsYWJpbGl0eTtcbn1cblxuZXhwb3J0IGZ1bmN0aW9uIHRyYW5zZm9ybUxlZ2FjeURvY3RvcnNCYXRjaChsZWdhY3lEb2N0b3JzOiBMZWdhY3lEb2N0b3JbXSk6IE5vcm1hbGl6ZWREb2N0b3JEYXRhW10ge1xuICByZXR1cm4gbGVnYWN5RG9jdG9ycy5tYXAobGVnYWN5RG9jdG9yID0+ICh7XG4gICAgYmFzaWNJbmZvOiB0cmFuc2Zvcm1MZWdhY3lUb0RvY3RvckJhc2ljSW5mbyhsZWdhY3lEb2N0b3IpLFxuICAgIHByb2ZpbGU6IHRyYW5zZm9ybUxlZ2FjeVRvRG9jdG9yUHJvZmlsZShsZWdhY3lEb2N0b3IpLFxuICAgIHNlcnZpY2VzOiB0cmFuc2Zvcm1MZWdhY3lUb0NvbnN1bHRhdGlvblNlcnZpY2VzKGxlZ2FjeURvY3RvciksXG4gICAgYXZhaWxhYmlsaXR5OiB0cmFuc2Zvcm1MZWdhY3lUb0RvY3RvckF2YWlsYWJpbGl0eShsZWdhY3lEb2N0b3IpXG4gIH0pKTtcbn1cblxuLyoqXG4gKiBWYWxpZGF0ZXMgdHJhbnNmb3JtZWQgZGF0YSBpbnRlZ3JpdHlcbiAqL1xuZXhwb3J0IGZ1bmN0aW9uIHZhbGlkYXRlVHJhbnNmb3JtZWREYXRhSW50ZWdyaXR5KGRhdGE6IE5vcm1hbGl6ZWREb2N0b3JEYXRhKTogc3RyaW5nW10ge1xuICBjb25zdCBlcnJvcnM6IHN0cmluZ1tdID0gW107XG4gIFxuICAvLyBDaGVjayB0aGF0IGFsbCBjb21wb25lbnRzIGhhdmUgdGhlIHNhbWUgZG9jdG9ySWRcbiAgY29uc3QgZG9jdG9ySWQgPSBkYXRhLmJhc2ljSW5mby5kb2N0b3JJZDtcbiAgXG4gIGlmIChkYXRhLnByb2ZpbGUuZG9jdG9ySWQgIT09IGRvY3RvcklkKSB7XG4gICAgZXJyb3JzLnB1c2goJ1Byb2ZpbGUgZG9jdG9ySWQgZG9lcyBub3QgbWF0Y2ggYmFzaWMgaW5mbyBkb2N0b3JJZCcpO1xuICB9XG4gIFxuICBpZiAoZGF0YS5hdmFpbGFiaWxpdHkuZG9jdG9ySWQgIT09IGRvY3RvcklkKSB7XG4gICAgZXJyb3JzLnB1c2goJ0F2YWlsYWJpbGl0eSBkb2N0b3JJZCBkb2VzIG5vdCBtYXRjaCBiYXNpYyBpbmZvIGRvY3RvcklkJyk7XG4gIH1cbiAgXG4gIGRhdGEuc2VydmljZXMuZm9yRWFjaCgoc2VydmljZSwgaW5kZXgpID0+IHtcbiAgICBpZiAoc2VydmljZS5kb2N0b3JJZCAhPT0gZG9jdG9ySWQpIHtcbiAgICAgIGVycm9ycy5wdXNoKGBTZXJ2aWNlIGF0IGluZGV4ICR7aW5kZXh9IGRvY3RvcklkIGRvZXMgbm90IG1hdGNoIGJhc2ljIGluZm8gZG9jdG9ySWRgKTtcbiAgICB9XG4gIH0pO1xuICBcbiAgcmV0dXJuIGVycm9ycztcbn0iXX0=