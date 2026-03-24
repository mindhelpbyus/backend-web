"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AvailabilityTransformationService = void 0;
const logger_1 = require("../shared/logger");
const logger = new logger_1.Logger('AvailabilityTransformationService');
/**
 * Transforms availability data between API format and Prisma storage format
 */
class AvailabilityTransformationService {
    /**
     * Transform API request to Prisma weekly schedule format
     * Converts workSchedule directly to storage format
     */
    static transformAvailabilityToWeeklySchedule(workSchedule) {
        try {
            if (!workSchedule || typeof workSchedule !== 'object') {
                logger.warn('No workSchedule provided');
                return {};
            }
            logger.info('Availability transformed to weekly schedule', {
                daysConfigured: String(Object.keys(workSchedule).length),
            });
            return workSchedule;
        }
        catch (error) {
            logger.error('Error transforming availability to weekly schedule', {}, error);
            throw error;
        }
    }
    /**
     * Transform Prisma weekly schedule back to API response format
     * Used for API responses
     */
    static transformWeeklyScheduleToDoctorAvailability(doctorId, weeklySchedule, timezone = 'UTC') {
        try {
            // Handle null or undefined schedule
            if (!weeklySchedule || typeof weeklySchedule !== 'object') {
                logger.warn('Empty or invalid weeklySchedule provided', {
                    doctorId,
                    scheduleType: typeof weeklySchedule,
                    scheduleValue: JSON.stringify(weeklySchedule),
                });
                const now = new Date().toISOString();
                return {
                    availabilityId: `${doctorId}#recurring`,
                    therapistId: doctorId,
                    workSchedule: {},
                    timezone,
                    isRecurring: true,
                    createdAt: now,
                    updatedAt: now,
                };
            }
            // Ensure schedule is an object (handle case where it might be a string)
            let scheduleObj = weeklySchedule;
            if (typeof weeklySchedule === 'string') {
                try {
                    scheduleObj = JSON.parse(weeklySchedule);
                }
                catch (e) {
                    logger.warn('Failed to parse weeklySchedule as JSON', {
                        doctorId,
                        scheduleValue: weeklySchedule,
                    });
                    const now = new Date().toISOString();
                    return {
                        availabilityId: `${doctorId}#recurring`,
                        therapistId: doctorId,
                        workSchedule: {},
                        timezone,
                        isRecurring: true,
                        createdAt: now,
                        updatedAt: now,
                    };
                }
            }
            const now = new Date().toISOString();
            const availability = {
                availabilityId: `${doctorId}#recurring`,
                therapistId: doctorId,
                workSchedule: scheduleObj,
                timezone,
                isRecurring: true,
                createdAt: now,
                updatedAt: now,
            };
            logger.info('Weekly schedule transformed to doctor availability', {
                doctorId,
                daysConfigured: String(Object.keys(scheduleObj).length),
                scheduleKeys: Object.keys(scheduleObj),
            });
            return availability;
        }
        catch (error) {
            logger.error('Error transforming weekly schedule to doctor availability', { doctorId }, error);
            throw error;
        }
    }
    /**
     * Validate availability data format
     */
    static validateAvailabilityFormat(availability) {
        const errors = [];
        if (!availability.doctorId) {
            errors.push('doctorId is required');
        }
        if (!availability.workSchedule || typeof availability.workSchedule !== 'object') {
            errors.push('workSchedule is required and must be an object');
        }
        else if (Object.keys(availability.workSchedule).length === 0) {
            errors.push('workSchedule cannot be empty');
        }
        return {
            isValid: errors.length === 0,
            errors,
        };
    }
    /**
     * Merge multiple availability records into a single weekly schedule
     */
    static mergeAvailabilities(availabilities) {
        try {
            const mergedSchedule = {};
            for (const availability of availabilities) {
                if (availability.isRecurring && availability.workSchedule) {
                    Object.assign(mergedSchedule, availability.workSchedule);
                }
            }
            logger.info('Availabilities merged', {
                availabilityCount: String(availabilities.length),
                daysInMergedSchedule: String(Object.keys(mergedSchedule).length),
            });
            return mergedSchedule;
        }
        catch (error) {
            logger.error('Error merging availabilities', {}, error);
            throw error;
        }
    }
}
exports.AvailabilityTransformationService = AvailabilityTransformationService;
//# sourceMappingURL=availability-transformation-service.js.map