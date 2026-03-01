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
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiYXZhaWxhYmlsaXR5LXRyYW5zZm9ybWF0aW9uLXNlcnZpY2UuanMiLCJzb3VyY2VSb290IjoiIiwic291cmNlcyI6WyJhdmFpbGFiaWxpdHktdHJhbnNmb3JtYXRpb24tc2VydmljZS50cyJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiOzs7QUFBQSw2Q0FBMEM7QUFHMUMsTUFBTSxNQUFNLEdBQUcsSUFBSSxlQUFNLENBQUMsbUNBQW1DLENBQUMsQ0FBQztBQVkvRDs7R0FFRztBQUNILE1BQWEsaUNBQWlDO0lBQzVDOzs7T0FHRztJQUNILE1BQU0sQ0FBQyxxQ0FBcUMsQ0FDMUMsWUFBMEI7UUFFMUIsSUFBSSxDQUFDO1lBQ0gsSUFBSSxDQUFDLFlBQVksSUFBSSxPQUFPLFlBQVksS0FBSyxRQUFRLEVBQUUsQ0FBQztnQkFDdEQsTUFBTSxDQUFDLElBQUksQ0FBQywwQkFBMEIsQ0FBQyxDQUFDO2dCQUN4QyxPQUFPLEVBQUUsQ0FBQztZQUNaLENBQUM7WUFFRCxNQUFNLENBQUMsSUFBSSxDQUFDLDZDQUE2QyxFQUFFO2dCQUN6RCxjQUFjLEVBQUUsTUFBTSxDQUFDLE1BQU0sQ0FBQyxJQUFJLENBQUMsWUFBWSxDQUFDLENBQUMsTUFBTSxDQUFDO2FBQ3pELENBQUMsQ0FBQztZQUVILE9BQU8sWUFBWSxDQUFDO1FBQ3RCLENBQUM7UUFBQyxPQUFPLEtBQUssRUFBRSxDQUFDO1lBQ2YsTUFBTSxDQUFDLEtBQUssQ0FDVixvREFBb0QsRUFDcEQsRUFBRSxFQUNGLEtBQWMsQ0FDZixDQUFDO1lBQ0YsTUFBTSxLQUFLLENBQUM7UUFDZCxDQUFDO0lBQ0gsQ0FBQztJQUVEOzs7T0FHRztJQUNILE1BQU0sQ0FBQywyQ0FBMkMsQ0FDaEQsUUFBZ0IsRUFDaEIsY0FBK0MsRUFDL0MsV0FBbUIsS0FBSztRQUV4QixJQUFJLENBQUM7WUFDSCxvQ0FBb0M7WUFDcEMsSUFBSSxDQUFDLGNBQWMsSUFBSSxPQUFPLGNBQWMsS0FBSyxRQUFRLEVBQUUsQ0FBQztnQkFDMUQsTUFBTSxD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QU0sQ0FBQyxJQUFJLENBQUMsWUFBWSxDQUFDLFlBQVksQ0FBQyxDQUFDLE1BQU0sS0FBSyxDQUFDLEVBQUUsQ0FBQztZQUMvRCxNQUFNLENBQUMsSUFBSSxDQUFDLDhCQUE4QixDQUFDLENBQUM7UUFDOUMsQ0FBQztRQUVELE9BQU87WUFDTCxPQUFPLEVBQUUsTUFBTSxDQUFDLE1BQU0sS0FBSyxDQUFDO1lBQzVCLE1BQU07U0FDUCxDQUFDO0lBQ0osQ0FBQztJQUVEOztPQUVHO0lBQ0gsTUFBTSxDQUFDLG1CQUFtQixDQUN4QixjQUEwQztRQUUxQyxJQUFJLENBQUM7WUFDSCxNQUFNLGNBQWMsR0FBaUIsRUFBRSxDQUFDO1lBRXhDLEtBQUssTUFBTSxZQUFZLElBQUksY0FBYyxFQUFFLENBQUM7Z0JBQzFDLElBQUksWUFBWSxDQUFDLFdBQVcsSUFBSSxZQUFZLENBQUMsWUFBWSxFQUFFLENBQUM7b0JBQzFELE1BQU0sQ0FBQyxNQUFNLENBQUMsY0FBYyxFQUFFLFlBQVksQ0FBQyxZQUFZLENBQUMsQ0FBQztnQkFDM0QsQ0FBQztZQUNILENBQUM7WUFFRCxNQUFNLENBQUMsSUFBSSxDQUFDLHVCQUF1QixFQUFFO2dCQUNuQyxpQkFBaUIsRUFBRSxNQUFNLENBQUMsY0FBYyxDQUFDLE1BQU0sQ0FBQztnQkFDaEQsb0JBQW9CLEVBQUUsTUFBTSxDQUFDLE1BQU0sQ0FBQyxJQUFJLENBQUMsY0FBYyxDQUFDLENBQUMsTUFBTSxDQUFDO2FBQ2pFLENBQUMsQ0FBQztZQUVILE9BQU8sY0FBYyxDQUFDO1FBQ3hCLENBQUM7UUFBQyxPQUFPLEtBQUssRUFBRSxDQUFDO1lBQ2YsTUFBTSxDQUFDLEtBQUssQ0FBQyw4QkFBOEIsRUFBRSxFQUFFLEVBQUUsS0FBYyxDQUFDLENBQUM7WUFDakUsTUFBTSxLQUFLLENBQUM7UUFDZCxDQUFDO0lBQ0gsQ0FBQztDQUNGO0FBN0pELDhFQTZKQyIsInNvdXJjZXNDb250ZW50IjpbImltcG9ydCB7IExvZ2dlciB9IGZyb20gJy4uL3NoYXJlZC9sb2dnZXInO1xuaW1wb3J0IHsgV29ya1NjaGVkdWxlLCBEYXlTY2hlZHVsZSB9IGZyb20gJy4uL2xhbWJkYXMvdGhlcmFwaXN0LWF2YWlsYWJpbGl0eS9zcmMvdHlwZXMnO1xuXG5jb25zdCBsb2dnZXIgPSBuZXcgTG9nZ2VyKCdBdmFpbGFiaWxpdHlUcmFuc2Zvcm1hdGlvblNlcnZpY2UnKTtcblxuZXhwb3J0IGludGVyZmFjZSBEb2N0b3JBdmFpbGFiaWxpdHlGb3JtYXQge1xuICBhdmFpbGFiaWxpdHlJZDogc3RyaW5nO1xuICB0aGVyYXBpc3RJZDogc3RyaW5nO1xuICB3b3JrU2NoZWR1bGU6IFdvcmtTY2hlZHVsZTtcbiAgdGltZXpvbmU/OiBzdHJpbmc7XG4gIGlzUmVjdXJyaW5nOiBib29sZWFuO1xuICBjcmVhdGVkQXQ6IHN0cmluZztcbiAgdXBkYXRlZEF0Pzogc3RyaW5nO1xufVxuXG4vKipcbiAqIFRyYW5zZm9ybXMgYXZhaWxhYmlsaXR5IGRhdGEgYmV0d2VlbiBBUEkgZm9ybWF0IGFuZCBQcmlzbWEgc3RvcmFnZSBmb3JtYXRcbiAqL1xuZXhwb3J0IGNsYXNzIEF2YWlsYWJpbGl0eVRyYW5zZm9ybWF0aW9uU2VydmljZSB7XG4gIC8qKlxuICAgKiBUcmFuc2Zvcm0gQVBJIHJlcXVlc3QgdG8gUHJpc21hIHdlZWtseSBzY2hlZHVsZSBmb3JtYXRcbiAgICogQ29udmVydHMgd29ya1NjaGVkdWxlIGRpcmVjdGx5IHRvIHN0b3JhZ2UgZm9ybWF0XG4gICAqL1xuICBzdGF0aWMgdHJhbnNmb3JtQXZhaWxhYmlsaXR5VG9XZWVrbHlTY2hlZHVsZShcbiAgICB3b3JrU2NoZWR1bGU6IFdvcmtTY2hlZHVsZVxuICApOiBXb3JrU2NoZWR1bGUge1xuICAgIHRyeSB7XG4gICAgICBpZiAoIXdvcmtTY2hlZHVsZSB8fCB0eXBlb2Ygd29ya1NjaGVkdWxlICE9PSAnb2JqZWN0Jykge1xuICAgICAgICBsb2dnZXIud2FybignTm8gd29ya1NjaGVkdWxlIHByb3ZpZGVkJyk7XG4gICAgICAgIHJldHVybiB7fTtcbiAgICAgIH1cblxuICAgICAgbG9nZ2VyLmluZm8oJ0F2YWlsYWJpbGl0eSB0cmFuc2Zvcm1lZCB0byB3ZWVrbHkgc2NoZWR1bGUnLCB7XG4gICAgICAgIGRheXNDb25maWd1cmVkOiBTdHJpbmcoT2JqZWN0LmtleXMod29ya1NjaGVkdWxlKS5sZW5ndGgpLFxuICAgICAgfSk7XG5cbiAgICAgIHJldHVybiB3b3JrU2NoZWR1bGU7XG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIGxvZ2dlci5lcnJvcihcbiAgICAgICAgJ0Vycm9yIHRyYW5zZm9ybWluZyBhdmFpbGFiaWxpdHkgdG8gd2Vla2x5IHNjaGVkdWxlJyxcbiAgICAgICAge30sXG4gICAgICAgIGVycm9yIGFzIEVycm9yXG4gICAgICApO1xuICAgICAgdGhyb3cgZXJyb3I7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFRyYW5zZm9ybSBQcmlzbWEgd2Vla2x5IHNjaGVkdWxlIGJhY2sgdG8gQVBJIHJlc3BvbnNlIGZvcm1hdFxuICAgKiBVc2VkIGZvciBBUEkgcmVzcG9uc2VzXG4gICAqL1xuICBzdGF0aWMgdHJhbnNmb3JtV2Vla2x5U2NoZWR1bGVUb0RvY3RvckF2YWlsYWJpbGl0eShcbiAgICBkb2N0b3JJZDogc3RyaW5nLFxuICAgIHdlZWtseVNjaGVkdWxlOiBXb3JrU2NoZWR1bGUgfCBudWxsIHwgdW5kZWZpbmVkLFxuICAgIHRpbWV6b25lOiBzdHJpbmcgPSAnVVRDJ1xuICApOiBEb2N0b3JBdmFpbGFiaWxpdHlGb3JtYXQge1xuICAgIHRyeSB7XG4gICAgICAvLyBIYW5kbGUgbnVsbCBvciB1bmRlZmluZWQgc2NoZWR1bGVcbiAgICAgIGlmICghd2Vla2x5U2NoZWR1bGUgfHwgdHlwZW9mIHdlZWtseVNjaGVkdWxlICE9PSAnb2JqZWN0Jykge1xuICAgICAgICBsb2dnZXIud2FybignRW1wdHkgb3IgaW52YWxpZCB3ZWVrbHlTY2hlZHVsZSBwcm92aWRlZCcsIHtcbiAgICAgICAgICBkb2N0b3JJZCxcbiAgICAgICAgICBzY2hlZHVsZVR5cGU6IHR5cGVvZiB3ZWVrbHlTY2hlZHVsZSxcbiAgICAgICAgICBzY2hlZHVsZVZhbHVlOiBKU09OLnN0cmluZ2lmeSh3ZWVrbHlTY2hlZHVsZSksXG4gICAgICAgIH0pO1xuICAgICAgICBjb25zdCBub3cgPSBuZXcgRGF0ZSgpLnRvSVNPU3RyaW5nKCk7XG4gICAgICAgIHJldHVybiB7XG4gICAgICAgICAgYXZhaWxhYmlsaXR5SWQ6IGAke2RvY3RvcklkfSNyZWN1cnJpbmdgLFxuICAgICAgICAgIHRoZXJhcGlzdElkOiBkb2N0b3JJZCxcbiAgICAgICAgICB3b3JrU2NoZWR1bGU6IHt9LFxuICAgICAgICAgIHRpbWV6b25lLFxuICAgICAgICAgIGlzUmVjdXJyaW5nOiB0cnVlLFxuICAgICAgICAgIGNyZWF0ZWRBdDogbm93LFxuICAgICAgICAgIHVwZGF0ZWRBdDogbm93LFxuICAgICAgICB9O1xuICAgICAgfVxuXG4gICAgICAvLyBFbnN1cmUgc2NoZWR1bGUgaXMgYW4gb2JqZWN0IChoYW5kbGUgY2FzZSB3aGVyZSBpdCBtaWdodCBiZSBhIHN0cmluZylcbiAgICAgIGxldCBzY2hlZHVsZU9iaiA9IHdlZWtseVNjaGVkdWxlO1xuICAgICAgaWYgKHR5cGVvZiB3ZWVrbHlTY2hlZHVsZSA9PT0gJ3N0cmluZycpIHtcbiAgICAgICAgdHJ5IHtcbiAgICAgICAgICBzY2hlZHVsZU9iaiA9IEpTT04ucGFyc2Uod2Vla2x5U2NoZWR1bGUpO1xuICAgICAgICB9IGNhdGNoIChlKSB7XG4gICAgICAgICAgbG9nZ2VyLndhcm4oJ0ZhaWxlZCB0byBwYXJzZSB3ZWVrbHlTY2hlZHVsZSBhcyBKU09OJywge1xuICAgICAgICAgICAgZG9jdG9ySWQsXG4gICAgICAgICAgICBzY2hlZHVsZVZhbHVlOiB3ZWVrbHlTY2hlZHVsZSxcbiAgICAgICAgICB9KTtcbiAgICAgICAgICBjb25zdCBub3cgPSBuZXcgRGF0ZSgpLnRvSVNPU3RyaW5nKCk7XG4gICAgICAgICAgcmV0dXJuIHtcbiAgICAgICAgICAgIGF2YWlsYWJpbGl0eUlkOiBgJHtkb2N0b3JJZH0jcmVjdXJyaW5nYCxcbiAgICAgICAgICAgIHRoZXJhcGlzdElkOiBkb2N0b3JJZCxcbiAgICAgICAgICAgIHdvcmtTY2hlZHVsZToge30sXG4gICAgICAgICAgICB0aW1lem9uZSxcbiAgICAgICAgICAgIGlzUmVjdXJyaW5nOiB0cnVlLFxuICAgICAgICAgICAgY3JlYXRlZEF0OiBub3csXG4gICAgICAgICAgICB1cGRhdGVkQXQ6IG5vdyxcbiAgICAgICAgICB9O1xuICAgICAgICB9XG4gICAgICB9XG5cbiAgICAgIGNvbnN0IG5vdyA9IG5ldyBEYXRlKCkudG9JU09TdHJpbmcoKTtcbiAgICAgIGNvbnN0IGF2YWlsYWJpbGl0eTogRG9jdG9yQXZhaWxhYmlsaXR5Rm9ybWF0ID0ge1xuICAgICAgICBhdmFpbGFiaWxpdHlJZDogYCR7ZG9jdG9ySWR9I3JlY3VycmluZ2AsXG4gICAgICAgIHRoZXJhcGlzdElkOiBkb2N0b3JJZCxcbiAgICAgICAgd29ya1NjaGVkdWxlOiBzY2hlZHVsZU9iaiBhcyBXb3JrU2NoZWR1bGUsXG4gICAgICAgIHRpbWV6b25lLFxuICAgICAgICBpc1JlY3VycmluZzogdHJ1ZSxcbiAgICAgICAgY3JlYXRlZEF0OiBub3csXG4gICAgICAgIHVwZGF0ZWRBdDogbm93LFxuICAgICAgfTtcblxuICAgICAgbG9nZ2VyLmluZm8oJ1dlZWtseSBzY2hlZHVsZSB0cmFuc2Zvcm1lZCB0byBkb2N0b3IgYXZhaWxhYmlsaXR5Jywge1xuICAgICAgICBkb2N0b3JJZCxcbiAgICAgICAgZGF5c0NvbmZpZ3VyZWQ6IFN0cmluZyhPYmplY3Qua2V5cyhzY2hlZHVsZU9iaikubGVuZ3RoKSxcbiAgICAgICAgc2NoZWR1bGVLZXlzOiBPYmplY3Qua2V5cyhzY2hlZHVsZU9iaiksXG4gICAgICB9KTtcblxuICAgICAgcmV0dXJuIGF2YWlsYWJpbGl0eTtcbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgbG9nZ2VyLmVycm9yKFxuICAgICAgICAnRXJyb3IgdHJhbnNmb3JtaW5nIHdlZWtseSBzY2hlZHVsZSB0byBkb2N0b3IgYXZhaWxhYmlsaXR5JyxcbiAgICAgICAgeyBkb2N0b3JJZCB9LFxuICAgICAgICBlcnJvciBhcyBFcnJvclxuICAgICAgKTtcbiAgICAgIHRocm93IGVycm9yO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBWYWxpZGF0ZSBhdmFpbGFiaWxpdHkgZGF0YSBmb3JtYXRcbiAgICovXG4gIHN0YXRpYyB2YWxpZGF0ZUF2YWlsYWJpbGl0eUZvcm1hdChhdmFpbGFiaWxpdHk6IGFueSk6IHsgaXNWYWxpZDogYm9vbGVhbjsgZXJyb3JzOiBzdHJpbmdbXSB9IHtcbiAgICBjb25zdCBlcnJvcnM6IHN0cmluZ1tdID0gW107XG5cbiAgICBpZiAoIWF2YWlsYWJpbGl0eS5kb2N0b3JJZCkge1xuICAgICAgZXJyb3JzLnB1c2goJ2RvY3RvcklkIGlzIHJlcXVpcmVkJyk7XG4gICAgfVxuXG4gICAgaWYgKCFhdmFpbGFiaWxpdHkud29ya1NjaGVkdWxlIHx8IHR5cGVvZiBhdmFpbGFiaWxpdHkud29ya1NjaGVkdWxlICE9PSAnb2JqZWN0Jykge1xuICAgICAgZXJyb3JzLnB1c2goJ3dvcmtTY2hlZHVsZSBpcyByZXF1aXJlZCBhbmQgbXVzdCBiZSBhbiBvYmplY3QnKTtcbiAgICB9IGVsc2UgaWYgKE9iamVjdC5rZXlzKGF2YWlsYWJpbGl0eS53b3JrU2NoZWR1bGUpLmxlbmd0aCA9PT0gMCkge1xuICAgICAgZXJyb3JzLnB1c2goJ3dvcmtTY2hlZHVsZSBjYW5ub3QgYmUgZW1wdHknKTtcbiAgICB9XG5cbiAgICByZXR1cm4ge1xuICAgICAgaXNWYWxpZDogZXJyb3JzLmxlbmd0aCA9PT0gMCxcbiAgICAgIGVycm9ycyxcbiAgICB9O1xuICB9XG5cbiAgLyoqXG4gICAqIE1lcmdlIG11bHRpcGxlIGF2YWlsYWJpbGl0eSByZWNvcmRzIGludG8gYSBzaW5nbGUgd2Vla2x5IHNjaGVkdWxlXG4gICAqL1xuICBzdGF0aWMgbWVyZ2VBdmFpbGFiaWxpdGllcyhcbiAgICBhdmFpbGFiaWxpdGllczogRG9jdG9yQXZhaWxhYmlsaXR5Rm9ybWF0W11cbiAgKTogV29ya1NjaGVkdWxlIHtcbiAgICB0cnkge1xuICAgICAgY29uc3QgbWVyZ2VkU2NoZWR1bGU6IFdvcmtTY2hlZHVsZSA9IHt9O1xuXG4gICAgICBmb3IgKGNvbnN0IGF2YWlsYWJpbGl0eSBvZiBhdmFpbGFiaWxpdGllcykge1xuICAgICAgICBpZiAoYXZhaWxhYmlsaXR5LmlzUmVjdXJyaW5nICYmIGF2YWlsYWJpbGl0eS53b3JrU2NoZWR1bGUpIHtcbiAgICAgICAgICBPYmplY3QuYXNzaWduKG1lcmdlZFNjaGVkdWxlLCBhdmFpbGFiaWxpdHkud29ya1NjaGVkdWxlKTtcbiAgICAgICAgfVxuICAgICAgfVxuXG4gICAgICBsb2dnZXIuaW5mbygnQXZhaWxhYmlsaXRpZXMgbWVyZ2VkJywge1xuICAgICAgICBhdmFpbGFiaWxpdHlDb3VudDogU3RyaW5nKGF2YWlsYWJpbGl0aWVzLmxlbmd0aCksXG4gICAgICAgIGRheXNJbk1lcmdlZFNjaGVkdWxlOiBTdHJpbmcoT2JqZWN0LmtleXMobWVyZ2VkU2NoZWR1bGUpLmxlbmd0aCksXG4gICAgICB9KTtcblxuICAgICAgcmV0dXJuIG1lcmdlZFNjaGVkdWxlO1xuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBsb2dnZXIuZXJyb3IoJ0Vycm9yIG1lcmdpbmcgYXZhaWxhYmlsaXRpZXMnLCB7fSwgZXJyb3IgYXMgRXJyb3IpO1xuICAgICAgdGhyb3cgZXJyb3I7XG4gICAgfVxuICB9XG59XG4iXX0=