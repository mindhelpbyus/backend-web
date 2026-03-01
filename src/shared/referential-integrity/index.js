"use strict";
/**
 * Enhanced Referential Integrity Service
 *
 * Provides reliable cross-service data validation with caching and graceful error handling
 * across all Lambda functions in the telehealth platform.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.checkDuplicateAvailability = exports.checkDuplicateProfile = exports.checkDuplicateDoctor = exports.checkDuplicateConsultationService = exports.validateDoctorExists = exports.getReferentialIntegrityService = exports.ReferentialIntegrityService = void 0;
const lib_dynamodb_1 = require("@aws-sdk/lib-dynamodb");
const config_1 = require("../config");
const logger_1 = require("../logger");
class ReferentialIntegrityService {
    constructor(service = 'referential-integrity') {
        this.dynamoClient = (0, config_1.getDynamoDBClient)();
        this.cache = new Map();
        this.cacheTimeout = 5 * 60 * 1000; // 5 minutes
        this.logger = (0, logger_1.createLogger)(service);
    }
    getCacheKey(operation, ...params) {
        return `${operation}:${params.join(':')}`;
    }
    getCachedResult(key) {
        const cached = this.cache.get(key);
        if (cached && Date.now() - cached.timestamp < this.cacheTimeout) {
            return cached.data;
        }
        this.cache.delete(key);
        return null;
    }
    setCachedResult(key, data) {
        this.cache.set(key, { data, timestamp: Date.now() });
    }
    clearCache() {
        this.cache.clear();
    }
    /**
     * Validate if a doctor exists in the basic info table
     */
    async validateDoctorExists(doctorId, context = {}) {
        const cacheKey = this.getCacheKey('doctor_exists', doctorId);
        const cached = this.getCachedResult(cacheKey);
        if (cached) {
            this.logger.debug('Doctor existence check - cache hit', {
                ...context,
                doctorId,
                operation: 'validate_doctor_exists_cached',
            });
            return cached;
        }
        try {
            this.logger.debug('Validating doctor existence', {
                ...context,
                doctorId,
                operation: 'validate_doctor_exists',
            });
            const result = await this.dynamoClient.send(new lib_dynamodb_1.GetCommand({
                TableName: (0, config_1.getTableName)('doctorBasicInfo'),
                Key: { doctorId },
            }));
            const validationResult = {
                isValid: !!result.Item,
                exists: !!result.Item,
            };
            this.setCachedResult(cacheKey, validationResult);
            this.logger.info('Doctor existence validation completed', {
                ...context,
                doctorId,
                operation: 'validate_doctor_exists',
                exists: validationResult.exists,
            });
            return validationResult;
        }
        catch (error) {
            this.logger.error('Error validating doctor existence', {
                ...context,
                doctorId,
                operation: 'validate_doctor_exists',
            }, error);
            // Graceful handling for development/local environments
            if (this.shouldAllowInDevelopment(error)) {
                this.logger.warn('Doctor validation failed, allowing operation in development', {
                    ...context,
                    doctorId,
                    operation: 'validate_doctor_exists_fallback',
                    errorMessage: error.message,
                });
                const fallbackResult = {
                    isValid: true,
                    exists: true,
                    error: `Validation bypassed in development: ${error.message}`,
                };
                return fallbackResult;
            }
            return {
                isValid: false,
                exists: false,
                error: error.message,
                details: error,
            };
        }
    }
    /**
     * Check if a consultation service already exists for a doctor and service type
     */
    async checkDuplicateConsultationService(doctorId, serviceType, context = {}) {
        const cacheKey = this.getCacheKey('duplicate_service', doctorId, serviceType);
        const cached = this.getCachedResult(cacheKey);
        if (cached) {
            return cached;
        }
        try {
            this.logger.debug('Checking for duplicate consultation service', {
                ...context,
                doctorId,
                serviceType,
                operation: 'check_duplicate_service',
            });
            const serviceId = `${doctorId}#${serviceType}`;
            const result = await this.dynamoClient.send(new lib_dynamodb_1.GetCommand({
                TableName: (0, config_1.getTableName)('consultationServices'),
                Key: { serviceId },
            }));
            const duplicateResult = {
                isDuplicate: !!result.Item,
                existingItem: result.Item,
            };
            this.setCachedResult(cacheKey, duplicateResult);
            this.logger.info('Duplicate service check completed', {
                ...context,
                doctorId,
                serviceType,
                operation: 'check_duplicate_service',
                isDuplicate: duplicateResult.isDuplicate,
            });
            return duplicateResult;
        }
        catch (error) {
            this.logger.error('Error checking duplicate service', {
                ...context,
                doctorId,
                serviceType,
                operation: 'check_duplicate_service',
            }, error);
            if (this.shouldAllowInDevelopment(error)) {
                return {
                    isDuplicate: false,
                    error: `Duplicate check bypassed in development: ${error.message}`,
                };
            }
            return {
                isDuplicate: false,
                error: error.message,
            };
        }
    }
    /**
     * Check if a doctor with the same name and location already exists
     */
    async checkDuplicateDoctor(name, location, context = {}, excludeDoctorId) {
        var _a;
        const cacheKey = this.getCacheKey('duplicate_doctor', name, location, excludeDoctorId || '');
        const cached = this.getCachedResult(cacheKey);
        if (cached) {
            return cached;
        }
        try {
            this.logger.debug('Checking for duplicate doctor', {
                ...context,
                name,
                location,
                excludeDoctorId,
                operation: 'check_duplicate_doctor',
            });
            const scanResult = await this.dynamoClient.send(new lib_dynamodb_1.ScanCommand({
                TableName: (0, config_1.getTableName)('doctorBasicInfo'),
                FilterExpression: "#name = :name AND #location = :location" +
                    (excludeDoctorId ? " AND doctorId <> :excludeId" : ""),
                ExpressionAttributeNames: {
                    "#name": "name",
                    "#location": "location"
                },
                ExpressionAttributeValues: {
                    ":name": name,
                    ":location": location,
                    ...(excludeDoctorId && { ":excludeId": excludeDoctorId })
                },
            }));
            const duplicateResult = {
                isDuplicate: !!(scanResult.Items && scanResult.Items.length > 0),
                existingItem: (_a = scanResult.Items) === null || _a === void 0 ? void 0 : _a[0],
            };
            this.setCachedResult(cacheKey, duplicateResult);
            this.logger.info('Duplicate doctor check completed', {
                ...context,
                name,
                location,
                excludeDoctorId,
                operation: 'check_duplicate_doctor',
                isDuplicate: duplicateResult.isDuplicate,
            });
            return duplicateResult;
        }
        catch (error) {
            this.logger.error('Error checking duplicate doctor', {
                ...context,
                name,
                location,
                excludeDoctorId,
                operation: 'check_duplicate_doctor',
            }, error);
            if (this.shouldAllowInDevelopment(error)) {
                return {
                    isDuplicate: false,
                    error: `Duplicate check bypassed in development: ${error.message}`,
                };
            }
            return {
                isDuplicate: false,
                error: error.message,
            };
        }
    }
    /**
     * Check if a doctor profile already exists
     */
    async checkDuplicateProfile(doctorId, context = {}) {
        const cacheKey = this.getCacheKey('duplicate_profile', doctorId);
        const cached = this.getCachedResult(cacheKey);
        if (cached) {
            return cached;
        }
        try {
            this.logger.debug('Checking for duplicate doctor profile', {
                ...context,
                doctorId,
                operation: 'check_duplicate_profile',
            });
            const result = await this.dynamoClient.send(new lib_dynamodb_1.GetCommand({
                TableName: (0, config_1.getTableName)('doctorProfile'),
                Key: { doctorId },
            }));
            const duplicateResult = {
                isDuplicate: !!result.Item,
                existingItem: result.Item,
            };
            this.setCachedResult(cacheKey, duplicateResult);
            this.logger.info('Duplicate profile check completed', {
                ...context,
                doctorId,
                operation: 'check_duplicate_profile',
                isDuplicate: duplicateResult.isDuplicate,
            });
            return duplicateResult;
        }
        catch (error) {
            this.logger.error('Error checking duplicate profile', {
                ...context,
                doctorId,
                operation: 'check_duplicate_profile',
            }, error);
            if (this.shouldAllowInDevelopment(error)) {
                return {
                    isDuplicate: false,
                    error: `Duplicate check bypassed in development: ${error.message}`,
                };
            }
            return {
                isDuplicate: false,
                error: error.message,
            };
        }
    }
    /**
     * Check if a doctor availability slot already exists
     */
    async checkDuplicateAvailability(doctorId, date, timeSlot, context = {}) {
        const cacheKey = this.getCacheKey('duplicate_availability', doctorId, date, timeSlot);
        const cached = this.getCachedResult(cacheKey);
        if (cached) {
            return cached;
        }
        try {
            this.logger.debug('Checking for duplicate availability', {
                ...context,
                doctorId,
                date,
                timeSlot,
                operation: 'check_duplicate_availability',
            });
            const availabilityId = `${doctorId}#${date}#${timeSlot}`;
            const result = await this.dynamoClient.send(new lib_dynamodb_1.GetCommand({
                TableName: (0, config_1.getTableName)('doctorAvailability'),
                Key: { availabilityId },
            }));
            const duplicateResult = {
                isDuplicate: !!result.Item,
                existingItem: result.Item,
            };
            this.setCachedResult(cacheKey, duplicateResult);
            this.logger.info('Duplicate availability check completed', {
                ...context,
                doctorId,
                date,
                timeSlot,
                operation: 'check_duplicate_availability',
                isDuplicate: duplicateResult.isDuplicate,
            });
            return duplicateResult;
        }
        catch (error) {
            this.logger.error('Error checking duplicate availability', {
                ...context,
                doctorId,
                date,
                timeSlot,
                operation: 'check_duplicate_availability',
            }, error);
            if (this.shouldAllowInDevelopment(error)) {
                return {
                    isDuplicate: false,
                    error: `Duplicate check bypassed in development: ${error.message}`,
                };
            }
            return {
                isDuplicate: false,
                error: error.message,
            };
        }
    }
    /**
     * Get all services for a doctor
     */
    async getDoctorServices(doctorId, context = {}) {
        const cacheKey = this.getCacheKey('doctor_services', doctorId);
        const cached = this.getCachedResult(cacheKey);
        if (cached) {
            return cached;
        }
        try {
            this.logger.debug('Getting doctor services', {
                ...context,
                doctorId,
                operation: 'get_doctor_services',
            });
            const scanResult = await this.dynamoClient.send(new lib_dynamodb_1.ScanCommand({
                TableName: (0, config_1.getTableName)('consultationServices'),
                FilterExpression: "doctorId = :doctorId",
                ExpressionAttributeValues: {
                    ":doctorId": doctorId,
                },
            }));
            const services = scanResult.Items || [];
            this.setCachedResult(cacheKey, services);
            this.logger.info('Doctor services retrieved', {
                ...context,
                doctorId,
                operation: 'get_doctor_services',
                serviceCount: services.length,
            });
            return services;
        }
        catch (error) {
            this.logger.error('Error getting doctor services', {
                ...context,
                doctorId,
                operation: 'get_doctor_services',
            }, error);
            return [];
        }
    }
    /**
     * Validate if a doctor can be deleted (check for related records)
     */
    async validateDoctorDeletion(doctorId, context = {}) {
        try {
            this.logger.debug('Validating doctor deletion', {
                ...context,
                doctorId,
                operation: 'validate_doctor_deletion',
            });
            const relatedTables = [];
            const relatedRecords = [];
            // Check consultation services
            const services = await this.getDoctorServices(doctorId, context);
            if (services.length > 0) {
                relatedTables.push('consultation_services');
                relatedRecords.push(...services);
            }
            // Check doctor availability
            try {
                const availabilityResult = await this.dynamoClient.send(new lib_dynamodb_1.ScanCommand({
                    TableName: (0, config_1.getTableName)('doctorAvailability'),
                    FilterExpression: "doctorId = :doctorId",
                    ExpressionAttributeValues: {
                        ":doctorId": doctorId,
                    },
                }));
                if (availabilityResult.Items && availabilityResult.Items.length > 0) {
                    relatedTables.push('doctor_availability');
                    relatedRecords.push(...availabilityResult.Items);
                }
            }
            catch (error) {
                this.logger.warn('Could not check doctor availability for deletion validation', {
                    ...context,
                    doctorId,
                    operation: 'validate_doctor_deletion',
                }, error);
            }
            // Check appointments (if table exists)
            try {
                const appointmentsResult = await this.dynamoClient.send(new lib_dynamodb_1.ScanCommand({
                    TableName: (0, config_1.getTableName)('appointments'),
                    FilterExpression: "doctorId = :doctorId",
                    ExpressionAttributeValues: {
                        ":doctorId": doctorId,
                    },
                }));
                if (appointmentsResult.Items && appointmentsResult.Items.length > 0) {
                    relatedTables.push('appointments');
                    relatedRecords.push(...appointmentsResult.Items);
                }
            }
            catch (error) {
                this.logger.warn('Could not check appointments for deletion validation', {
                    ...context,
                    doctorId,
                    operation: 'validate_doctor_deletion',
                }, error);
            }
            const canDelete = relatedTables.length === 0;
            this.logger.info('Doctor deletion validation completed', {
                ...context,
                doctorId,
                operation: 'validate_doctor_deletion',
                canDelete,
                relatedTablesCount: relatedTables.length,
                relatedRecordsCount: relatedRecords.length,
            });
            return {
                canDelete,
                relatedTables,
                relatedRecords,
            };
        }
        catch (error) {
            this.logger.error('Error validating doctor deletion', {
                ...context,
                doctorId,
                operation: 'validate_doctor_deletion',
            }, error);
            return {
                canDelete: false,
                relatedTables: [],
                error: error.message,
            };
        }
    }
    /**
     * Clear all cached data
     */
    clearAllCache() {
        this.clearCache();
        this.logger.info('Referential integrity cache cleared', {
            operation: 'clear_cache',
        });
    }
    /**
     * Determine if operation should be allowed in development environment
     */
    shouldAllowInDevelopment(error) {
        if (!(0, config_1.isLocalEnvironment)()) {
            return false;
        }
        const allowedErrors = [
            'ResourceNotFoundException',
            'UnrecognizedClientException',
            'security token',
            'credentials',
            'ECONNREFUSED',
            'ENOTFOUND',
        ];
        return allowedErrors.some(errorType => error.name === errorType ||
            error.code === errorType ||
            (error.message && error.message.includes(errorType)));
    }
}
exports.ReferentialIntegrityService = ReferentialIntegrityService;
// Singleton instance for shared usage
let referentialIntegrityService = null;
const getReferentialIntegrityService = (service) => {
    if (!referentialIntegrityService) {
        referentialIntegrityService = new ReferentialIntegrityService(service);
    }
    return referentialIntegrityService;
};
exports.getReferentialIntegrityService = getReferentialIntegrityService;
// Convenience functions for common operations
const validateDoctorExists = (doctorId, context) => {
    return (0, exports.getReferentialIntegrityService)().validateDoctorExists(doctorId, context);
};
exports.validateDoctorExists = validateDoctorExists;
const checkDuplicateConsultationService = (doctorId, serviceType, context) => {
    return (0, exports.getReferentialIntegrityService)().checkDuplicateConsultationService(doctorId, serviceType, context);
};
exports.checkDuplicateConsultationService = checkDuplicateConsultationService;
const checkDuplicateDoctor = (name, location, context, excludeDoctorId) => {
    return (0, exports.getReferentialIntegrityService)().checkDuplicateDoctor(name, location, context, excludeDoctorId);
};
exports.checkDuplicateDoctor = checkDuplicateDoctor;
const checkDuplicateProfile = (doctorId, context) => {
    return (0, exports.getReferentialIntegrityService)().checkDuplicateProfile(doctorId, context);
};
exports.checkDuplicateProfile = checkDuplicateProfile;
const checkDuplicateAvailability = (doctorId, date, timeSlot, context) => {
    return (0, exports.getReferentialIntegrityService)().checkDuplicateAvailability(doctorId, date, timeSlot, context);
};
exports.checkDuplicateAvailability = checkDuplicateAvailability;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiaW5kZXguanMiLCJzb3VyY2VSb290IjoiIiwic291cmNlcyI6WyJpbmRleC50cyJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiO0FBQUE7Ozs7O0dBS0c7OztBQUVILHdEQUE4RTtBQUM5RSxzQ0FBZ0Y7QUFDaEYsc0NBQTZEO0FBc0I3RCxNQUFhLDJCQUEyQjtJQU10QyxZQUFZLFVBQWtCLHVCQUF1QjtRQUo3QyxpQkFBWSxHQUFHLElBQUEsMEJBQWlCLEdBQUUsQ0FBQztRQUNuQyxVQUFLLEdBQUcsSUFBSSxHQUFHLEVBQTRDLENBQUM7UUFDNUQsaUJBQVksR0FBRyxDQUFDLEdBQUcsRUFBRSxHQUFHLElBQUksQ0FBQyxDQUFDLFlBQVk7UUFHaEQsSUFBSSxDQUFDLE1BQU0sR0FBRyxJQUFBLHFCQUFZLEVBQUMsT0FBTyxDQUFDLENBQUM7SUFDdEMsQ0FBQztJQUVPLFdBQVcsQ0FBQyxTQUFpQixFQUFFLEdBQUcsTUFBZ0I7UUFDeEQsT0FBTyxHQUFHLFNBQVMsSUFBSSxNQUFNLENBQUMsSUFBSSxDQUFDLEdBQUcsQ0FBQyxFQUFFLENBQUM7SUFDNUMsQ0FBQztJQUVPLGVBQWUsQ0FBSSxHQUFXO1FBQ3BDLE1BQU0sTUFBTSxHQUFHLElBQUksQ0FBQyxLQUFLLENBQUMsR0FBRyxDQUFDLEdBQUcsQ0FBQyxDQUFDO1FBQ25DLElBQUksTUFBTSxJQUFJLElBQUksQ0FBQyxHQUFHLEVBQUUsR0FBRyxNQUFNLENBQUMsU0FBUyxHQUFHLElBQUksQ0FBQyxZQUFZLEVBQUUsQ0FBQztZQUNoRSxPQUFPLE1BQU0sQ0FBQyxJQUFTLENBQUM7UUFDMUIsQ0FBQztRQUNELElBQUksQ0FBQyxLQUFLLENBQUMsTUFBTSxDQUFDLEdBQUcsQ0FBQyxDQUFDO1FBQ3ZCLE9BQU8sSUFBSSxDQUFDO0lBQ2QsQ0FBQztJQUVPLGVBQWUsQ0FBSSxHQUFXLEVBQUUsSUFBTztRQUM3QyxJQUFJLENBQUMsS0FBSyxDQUFDLEdBQUcsQ0FBQyxHQUFHLEVBQUUsRUFBRSxJQUFJLEVBQUUsU0FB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LEVBQ0osUUFBUSxFQUNSLE9BQU8sQ0FDUixDQUFDO0FBQ0osQ0FBQyxDQUFDO0FBWlcsUUFBQSwwQkFBMEIsOEJBWXJDIiwic291cmNlc0NvbnRlbnQiOlsiLyoqXG4gKiBFbmhhbmNlZCBSZWZlcmVudGlhbCBJbnRlZ3JpdHkgU2VydmljZVxuICogXG4gKiBQcm92aWRlcyByZWxpYWJsZSBjcm9zcy1zZXJ2aWNlIGRhdGEgdmFsaWRhdGlvbiB3aXRoIGNhY2hpbmcgYW5kIGdyYWNlZnVsIGVycm9yIGhhbmRsaW5nXG4gKiBhY3Jvc3MgYWxsIExhbWJkYSBmdW5jdGlvbnMgaW4gdGhlIHRlbGVoZWFsdGggcGxhdGZvcm0uXG4gKi9cblxuaW1wb3J0IHsgR2V0Q29tbWFuZCwgUXVlcnlDb21tYW5kLCBTY2FuQ29tbWFuZCB9IGZyb20gXCJAYXdzLXNkay9saWItZHluYW1vZGJcIjtcbmltcG9ydCB7IGdldER5bmFtb0RCQ2xpZW50LCBnZXRUYWJsZU5hbWUsIGlzTG9jYWxFbnZpcm9ubWVudCB9IGZyb20gJy4uL2NvbmZpZyc7XG5pbXBvcnQgeyBjcmVhdGVMb2dnZXIsIExvZ2dlciwgTG9nQ29udGV4dCB9IGZyb20gJy4uL2xvZ2dlcic7XG5cbmV4cG9ydCBpbnRlcmZhY2UgVmFsaWRhdGlvblJlc3VsdCB7XG4gIGlzVmFsaWQ6IGJvb2xlYW47XG4gIGV4aXN0cz86IGJvb2xlYW47XG4gIGVycm9yPzogc3RyaW5nO1xuICBkZXRhaWxzPzogYW55O1xufVxuXG5leHBvcnQgaW50ZXJmYWNlIER1cGxpY2F0ZUNoZWNrUmVzdWx0IHtcbiAgaXNEdXBsaWNhdGU6IGJvb2xlYW47XG4gIGV4aXN0aW5nSXRlbT86IGFueTtcbiAgZXJyb3I/OiBzdHJpbmc7XG59XG5cbmV4cG9ydCBpbnRlcmZhY2UgRGVsZXRpb25WYWxpZGF0aW9uUmVzdWx0IHtcbiAgY2FuRGVsZXRlOiBib29sZWFuO1xuICByZWxhdGVkVGFibGVzOiBzdHJpbmdbXTtcbiAgcmVsYXRlZFJlY29yZHM/OiBhbnlbXTtcbiAgZXJyb3I/OiBzdHJpbmc7XG59XG5cbmV4cG9ydCBjbGFzcyBSZWZlcmVudGlhbEludGVncml0eVNlcnZpY2Uge1xuICBwcml2YXRlIGxvZ2dlcjogTG9nZ2VyO1xuICBwcml2YXRlIGR5bmFtb0NsaWVudCA9IGdldER5bmFtb0RCQ2xpZW50KCk7XG4gIHByaXZhdGUgY2FjaGUgPSBuZXcgTWFwPHN0cmluZywgeyBkYXRhOiBhbnk7IHRpbWVzdGFtcDogbnVtYmVyIH0+KCk7XG4gIHByaXZhdGUgY2FjaGVUaW1lb3V0ID0gNSAqIDYwICogMTAwMDsgLy8gNSBtaW51dGVzXG5cbiAgY29uc3RydWN0b3Ioc2VydmljZTogc3RyaW5nID0gJ3JlZmVyZW50aWFsLWludGVncml0eScpIHtcbiAgICB0aGlzLmxvZ2dlciA9IGNyZWF0ZUxvZ2dlcihzZXJ2aWNlKTtcbiAgfVxuXG4gIHByaXZhdGUgZ2V0Q2FjaGVLZXkob3BlcmF0aW9uOiBzdHJpbmcsIC4uLnBhcmFtczogc3RyaW5nW10pOiBzdHJpbmcge1xuICAgIHJldHVybiBgJHtvcGVyYXRpb259OiR7cGFyYW1zLmpvaW4oJzonKX1gO1xuICB9XG5cbiAgcHJpdmF0ZSBnZXRDYWNoZWRSZXN1bHQ8VD4oa2V5OiBzdHJpbmcpOiBUIHwgbnVsbCB7XG4gICAgY29uc3QgY2FjaGVkID0gdGhpcy5jYWNoZS5nZXQoa2V5KTtcbiAgICBpZiAoY2FjaGVkICYmIERhdGUubm93KCkgLSBjYWNoZWQudGltZXN0YW1wIDwgdGhpcy5jYWNoZVRpbWVvdXQpIHtcbiAgICAgIHJldHVybiBjYWNoZWQuZGF0YSBhcyBUO1xuICAgIH1cbiAgICB0aGlzLmNhY2hlLmRlbGV0ZShrZXkpO1xuICAgIHJldHVybiBudWxsO1xuICB9XG5cbiAgcHJpdmF0ZSBzZXRDYWNoZWRSZXN1bHQ8VD4oa2V5OiBzdHJpbmcsIGRhdGE6IFQpOiB2b2lkIHtcbiAgICB0aGlzLmNhY2hlLnNldChrZXksIHsgZGF0YSwgdGltZXN0YW1wOiBEYXRlLm5vdygpIH0pO1xuICB9XG5cbiAgcHJpdmF0ZSBjbGVhckNhY2hlKCk6IHZvaWQge1xuICAgIHRoaXMuY2FjaGUuY2xlYXIoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBWYWxpZGF0ZSBpZiBhIGRvY3RvciBleGlzdHMgaW4gdGhlIGJhc2ljIGluZm8gdGFibGVcbiAgICovXG4gIGFzeW5jIHZhbGlkYXRlRG9jdG9yRXhpc3RzKFxuICAgIGRvY3RvcklkOiBzdHJpbmcsXG4gICAgY29udGV4dDogTG9nQ29udGV4dCA9IHt9XG4gICk6IFByb21pc2U8VmFsaWRhdGlvblJlc3VsdD4ge1xuICAgIGNvbnN0IGNhY2hlS2V5ID0gdGhpcy5nZXRDYWNoZUtleSgnZG9jdG9yX2V4aXN0cycsIGRvY3RvcklkKTtcbiAgICBjb25zdCBjYWNoZWQgPSB0aGlzLmdldENhY2hlZFJlc3VsdDxWYWxpZGF0aW9uUmVzdWx0PihjYWNoZUtleSk7XG4gICAgXG4gICAgaWYgKGNhY2hlZCkge1xuICAgICAgdGhpcy5sb2dnZXIuZGVidWcoJ0RvY3RvciBleGlzdGVuY2UgY2hlY2sgLSBjYWNoZSBoaXQnLCB7XG4gICAgICAgIC4uLmNvbnRleHQsXG4gICAgICAgIGRvY3RvcklkLFxuICAgICAgICBvcGVyYXRpb246ICd2YWxpZGF0ZV9kb2N0b3JfZXhpc3RzX2NhY2hlZCcsXG4gICAgICB9KTtcbiAgICAgIHJldHVybiBjYWNoZWQ7XG4gICAgfVxuXG4gICAgdHJ5IHtcbiAgICAgIHRoaXMubG9nZ2VyLmRlYnVnKCdWYWxpZGF0aW5nIGRvY3RvciBleGlzdGVuY2UnLCB7XG4gICAgICAgIC4uLmNvbnRleHQsXG4gICAgICAgIGRvY3RvcklkLFxuICAgICAgICBvcGVyYXRpb246ICd2YWxpZGF0ZV9kb2N0b3JfZXhpc3RzJyxcbiAgICAgIH0pO1xuXG4gICAgICBjb25zdCByZXN1bHQgPSBhd2FpdCB0aGlzLmR5bmFtb0NsaWVudC5zZW5kKG5ldyBHZXRDb21tYW5kKHtcbiAgICAgICAgVGFibGVOYW1lOiBnZXRUYWJsZU5hbWUoJ2RvY3RvckJhc2ljSW5mbycpLFxuICAgICAgICBLZXk6IHsgZG9jdG9ySWQgfSxcbiAgICAgIH0pKTtcblxuICAgICAgY29uc3QgdmFsaWRhdGlvblJlc3VsdDogVmFsaWRhdGlvblJlc3VsdCA9IHtcbiAgICAgICAgaXNWYWxpZDogISFyZXN1bHQuSXRlbSxcbiAgICAgICAgZXhpc3RzOiAhIXJlc3VsdC5JdGVtLFxuICAgICAgfTtcblxuICAgICAgdGhpcy5zZXRDYWNoZWRSZXN1bHQoY2FjaGVLZXksIHZhbGlkYXRpb25SZXN1bHQpO1xuXG4gICAgICB0aGlzLmxvZ2dlci5pbmZvKCdEb2N0b3IgZXhpc3RlbmNlIHZhbGlkYXRpb24gY29tcGxldGVkJywge1xuICAgICAgICAuLi5jb250ZXh0LFxuICAgICAgICBkb2N0b3JJZCxcbiAgICAgICAgb3BlcmF0aW9uOiAndmFsaWRhdGVfZG9jdG9yX2V4aXN0cycsXG4gICAgICAgIGV4aXN0czogdmFsaWRhdGlvblJlc3VsdC5leGlzdHMsXG4gICAgICB9KTtcblxuICAgICAgcmV0dXJuIHZhbGlkYXRpb25SZXN1bHQ7XG5cbiAgICB9IGNhdGNoIChlcnJvcjogYW55KSB7XG4gICAgICB0aGlzLmxvZ2dlci5lcnJvcignRXJyb3IgdmFsaWRhdGluZyBkb2N0b3IgZXhpc3RlbmNlJywge1xuICAgICAgICAuLi5jb250ZXh0LFxuICAgICAgICBkb2N0b3JJZCxcbiAgICAgICAgb3BlcmF0aW9uOiAndmFsaWRhdGVfZG9jdG9yX2V4aXN0cycsXG4gICAgICB9LCBlcnJvcik7XG5cbiAgICAgIC8vIEdyYWNlZnVsIGhhbmRsaW5nIGZvciBkZXZlbG9wbWVudC9sb2NhbCBlbnZpcm9ubWVudHNcbiAgICAgIGlmICh0aGlzLnNob3VsZEFsbG93SW5EZXZlbG9wbWVudChlcnJvcikpIHtcbiAgICAgICAgdGhpcy5sb2dnZXIud2FybignRG9jdG9yIHZhbGlkYXRpb24gZmFpbGVkLCBhbGxvd2luZyBvcGVyYXRpb24gaW4gZGV2ZWxvcG1lbnQnLCB7XG4gICAgICAgICAgLi4uY29udGV4dCxcbiAgICAgICAgICBkb2N0b3JJZCxcbiAgICAgICAgICBvcGVyYXRpb246ICd2YWxpZGF0ZV9kb2N0b3JfZXhpc3RzX2ZhbGxiYWNrJyxcbiAgICAgICAgICBlcnJvck1lc3NhZ2U6IGVycm9yLm1lc3NhZ2UsXG4gICAgICAgIH0pO1xuXG4gICAgICAgIGNvbnN0IGZhbGxiYWNrUmVzdWx0OiBWYWxpZGF0aW9uUmVzdWx0ID0ge1xuICAgICAgICAgIGlzVmFsaWQ6IHRydWUsXG4gICAgICAgICAgZXhpc3RzOiB0cnVlLFxuICAgICAgICAgIGVycm9yOiBgVmFsaWRhdGlvbiBieXBhc3NlZCBpbiBkZXZlbG9wbWVudDogJHtlcnJvci5tZXNzYWdlfWAsXG4gICAgICAgIH07XG5cbiAgICAgICAgcmV0dXJuIGZhbGxiYWNrUmVzdWx0O1xuICAgICAgfVxuXG4gICAgICByZXR1cm4ge1xuICAgICAgICBpc1ZhbGlkOiBmYWxzZSxcbiAgICAgICAgZXhpc3RzOiBmYWxzZSxcbiAgICAgICAgZXJyb3I6IGVycm9yLm1lc3NhZ2UsXG4gICAgICAgIGRldGFpbHM6IGVycm9yLFxuICAgICAgfTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogQ2hlY2sgaWYgYSBjb25zdWx0YXRpb24gc2VydmljZSBhbHJlYWR5IGV4aXN0cyBmb3IgYSBkb2N0b3IgYW5kIHNlcnZpY2UgdHlwZVxuICAgKi9cbiAgYXN5bmMgY2hlY2tEdXBsaWNhdGVDb25zdWx0YXRpb25TZXJ2aWNlKFxuICAgIGRvY3RvcklkOiBzdHJpbmcsXG4gICAgc2VydmljZVR5cGU6IHN0cmluZyxcbiAgICBjb250ZXh0OiBMb2dDb250ZXh0ID0ge31cbiAgKTogUHJvbWlzZTxEdXBsaWNhdGVDaGVja1Jlc3VsdD4ge1xuICAgIGNvbnN0IGNhY2hlS2V5ID0gdGhpcy5nZXRDYWNoZUtleSgnZHVwbGljYXRlX3NlcnZpY2UnLCBkb2N0b3JJZCwgc2VydmljZVR5cGUpO1xuICAgIGNvbnN0IGNhY2hlZCA9IHRoaXMuZ2V0Q2FjaGVkUmVzdWx0PER1cGxpY2F0ZUNoZWNrUmVzdWx0PihjYWNoZUtleSk7XG4gICAgXG4gICAgaWYgKGNhY2hlZCkge1xuICAgICAgcmV0dXJuIGNhY2hlZDtcbiAgICB9XG5cbiAgICB0cnkge1xuICAgICAgdGhpcy5sb2dnZXIuZGVidWcoJ0NoZWNraW5nIGZvciBkdXBsaWNhdGUgY29uc3VsdGF0aW9uIHNlcnZpY2UnLCB7XG4gICAgICAgIC4uLmNvbnRleHQsXG4gICAgICAgIGRvY3RvcklkLFxuICAgICAgICBzZXJ2aWNlVHlwZSxcbiAgICAgICAgb3BlcmF0aW9uOiAnY2hlY2tfZHVwbGljYXRlX3NlcnZpY2UnLFxuICAgICAgfSk7XG5cbiAgICAgIGNvbnN0IHNlcnZpY2VJZCA9IGAke2RvY3RvcklkfSMke3NlcnZpY2VUeXBlfWA7XG4gICAgICBjb25zdCByZXN1bHQgPSBhd2FpdCB0aGlzLmR5bmFtb0NsaWVudC5zZW5kKG5ldyBHZXRDb21tYW5kKHtcbiAgICAgICAgVGFibGVOYW1lOiBnZXRUYWJsZU5hbWUoJ2NvbnN1bHRhdGlvblNlcnZpY2VzJyksXG4gICAgICAgIEtleTogeyBzZXJ2aWNlSWQgfSxcbiAgICAgIH0pKTtcblxuICAgICAgY29uc3QgZHVwbGljYXRlUmVzdWx0OiBEdXBsaWNhdGVDaGVja1Jlc3VsdCA9IHtcbiAgICAgICAgaXNEdXBsaWNhdGU6ICEhcmVzdWx0Lkl0ZW0sXG4gICAgICAgIGV4aXN0aW5nSXRlbTogcmVzdWx0Lkl0ZW0sXG4gICAgICB9O1xuXG4gICAgICB0aGlzLnNldENhY2hlZFJlc3VsdChjYWNoZUtleSwgZHVwbGljYXRlUmVzdWx0KTtcblxuICAgICAgdGhpcy5sb2dnZXIuaW5mbygnRHVwbGljYXRlIHNlcnZpY2UgY2hlY2sgY29tcGxldGVkJywge1xuICAgICAgICAuLi5jb250ZXh0LFxuICAgICAgICBkb2N0b3JJZCxcbiAgICAgICAgc2VydmljZVR5cGUsXG4gICAgICAgIG9wZXJhdGlvbjogJ2NoZWNrX2R1cGxpY2F0ZV9zZXJ2aWNlJyxcbiAgICAgICAgaXNEdXBsaWNhdGU6IGR1cGxpY2F0ZVJlc3VsdC5pc0R1cGxpY2F0ZSxcbiAgICAgIH0pO1xuXG4gICAgICByZXR1cm4gZHVwbGljYXRlUmVzdWx0O1xuXG4gICAgfSBjYXRjaCAoZXJyb3I6IGFueSkge1xuICAgICAgdGhpcy5sb2dnZXIuZXJyb3IoJ0Vycm9yIGNoZWNraW5nIGR1cGxpY2F0ZSBzZXJ2aWNlJywge1xuICAgICAgICAuLi5jb250ZXh0LFxuICAgICAgICBkb2N0b3JJZCxcbiAgICAgICAgc2VydmljZVR5cGUsXG4gICAgICAgIG9wZXJhdGlvbjogJ2NoZWNrX2R1cGxpY2F0ZV9zZXJ2aWNlJyxcbiAgICAgIH0sIGVycm9yKTtcblxuICAgICAgaWYgKHRoaXMuc2hvdWxkQWxsb3dJbkRldmVsb3BtZW50KGVycm9yKSkge1xuICAgICAgICByZXR1cm4ge1xuICAgICAgICAgIGlzRHVwbGljYXRlOiBmYWxzZSxcbiAgICAgICAgICBlcnJvcjogYER1cGxpY2F0ZSBjaGVjayBieXBhc3NlZCBpbiBkZXZlbG9wbWVudDogJHtlcnJvci5tZXNzYWdlfWAsXG4gICAgICAgIH07XG4gICAgICB9XG5cbiAgICAgIHJldHVybiB7XG4gICAgICAgIGlzRHVwbGljYXRlOiBmYWxzZSxcbiAgICAgICAgZXJyb3I6IGVycm9yLm1lc3NhZ2UsXG4gICAgICB9O1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBDaGVjayBpZiBhIGRvY3RvciB3aXRoIHRoZSBzYW1lIG5hbWUgYW5kIGxvY2F0aW9uIGFscmVhZHkgZXhpc3RzXG4gICAqL1xuICBhc3luYyBjaGVja0R1cGxpY2F0ZURvY3RvcihcbiAgICBuYW1lOiBzdHJpbmcsXG4gICAgbG9jYXRpb246IHN0cmluZyxcbiAgICBjb250ZXh0OiBMb2dDb250ZXh0ID0ge30sXG4gICAgZXhjbHVkZURvY3RvcklkPzogc3RyaW5nXG4gICk6IFByb21pc2U8RHVwbGljYXRlQ2hlY2tSZXN1bHQ+IHtcbiAgICBjb25zdCBjYWNoZUtleSA9IHRoaXMuZ2V0Q2FjaGVLZXkoJ2R1cGxpY2F0ZV9kb2N0b3InLCBuYW1lLCBsb2NhdGlvbiwgZXhjbHVkZURvY3RvcklkIHx8ICcnKTtcbiAgICBjb25zdCBjYWNoZWQgPSB0aGlzLmdldENhY2hlZFJlc3VsdDxEdXBsaWNhdGVDaGVja1Jlc3VsdD4oY2FjaGVLZXkpO1xuICAgIFxuICAgIGlmIChjYWNoZWQpIHtcbiAgICAgIHJldHVybiBjYWNoZWQ7XG4gICAgfVxuXG4gICAgdHJ5IHtcbiAgICAgIHRoaXMubG9nZ2VyLmRlYnVnKCdDaGVja2luZyBmb3IgZHVwbGljYXRlIGRvY3RvcicsIHtcbiAgICAgICAgLi4uY29udGV4dCxcbiAgICAgICAgbmFtZSxcbiAgICAgICAgbG9jYXRpb24sXG4gICAgICAgIGV4Y2x1ZGVEb2N0b3JJZCxcbiAgICAgICAgb3BlcmF0aW9uOiAnY2hlY2tfZHVwbGljYXRlX2RvY3RvcicsXG4gICAgICB9KTtcblxuICAgICAgY29uc3Qgc2NhblJlc3VsdCA9IGF3YWl0IHRoaXMuZHluYW1vQ2xpZW50LnNlbmQobmV3IFNjYW5Db21tYW5kKHtcbiAgICAgICAgVGFibGVOYW1lOiBnZXRUYWJsZU5hbWUoJ2RvY3RvckJhc2ljSW5mbycpLFxuICAgICAgICBGaWx0ZXJFeHByZXNzaW9uOiBcIiNuYW1lID0gOm5hbWUgQU5EICNsb2NhdGlvbiA9IDpsb2NhdGlvblwiICsgXG4gICAgICAgICAgKGV4Y2x1ZGVEb2N0b3JJZCA/IFwiIEFORCBkb2N0b3JJZCA8PiA6ZXhjbHVkZUlkXCIgOiBcIlwiKSxcbiAgICAgICAgRXhwcmVzc2lvbkF0dHJpYnV0ZU5hbWVzOiB7XG4gICAgICAgICAgXCIjbmFtZVwiOiBcIm5hbWVcIixcbiAgICAgICAgICBcIiNsb2NhdGlvblwiOiBcImxvY2F0aW9uXCJcbiAgICAgICAgfSxcbiAgICAgICAgRXhwcmVzc2lvbkF0dHJpYnV0ZVZhbHVlczoge1xuICAgICAgICAgIFwiOm5hbWVcIjogbmFtZSxcbiAgICAgICAgICBcIjpsb2NhdGlvblwiOiBsb2NhdGlvbixcbiAgICAgICAgICAuLi4oZXhjbHVkZURvY3RvcklkICYmIHsgXCI6ZXhjbHVkZUlkXCI6IGV4Y2x1ZGVEb2N0b3JJZCB9KVxuICAgICAgICB9LFxuICAgICAgfSkpO1xuXG4gICAgICBjb25zdCBkdXBsaWNhdGVSZXN1bHQ6IER1cGxpY2F0ZUNoZWNrUmVzdWx0ID0ge1xuICAgICAgICBpc0R1cGxpY2F0ZTogISEoc2NhblJlc3VsdC5JdGVtcyAmJiBzY2FuUmVzdWx0Lkl0ZW1zLmxlbmd0aCA+IDApLFxuICAgICAgICBleGlzdGluZ0l0ZW06IHNjYW5SZXN1bHQuSXRlbXM/LlswXSxcbiAgICAgIH07XG5cbiAgICAgIHRoaXMuc2V0Q2FjaGVkUmVzdWx0KGNhY2hlS2V5LCBkdXBsaWNhdGVSZXN1bHQpO1xuXG4gICAgICB0aGlzLmxvZ2dlci5pbmZvKCdEdXBsaWNhdGUgZG9jdG9yIGNoZWNrIGNvbXBsZXRlZCcsIHtcbiAgICAgICAgLi4uY29udGV4dCxcbiAgICAgICAgbmFtZSxcbiAgICAgICAgbG9jYXRpb24sXG4gICAgICAgIGV4Y2x1ZGVEb2N0b3JJZCxcbiAgICAgICAgb3BlcmF0aW9uOiAnY2hlY2tfZHVwbGljYXRlX2RvY3RvcicsXG4gICAgICAgIGlzRHVwbGljYXRlOiBkdXBsaWNhdGVSZXN1bHQuaXNEdXBsaWNhdGUsXG4gICAgICB9KTtcblxuICAgICAgcmV0dXJuIGR1cGxpY2F0ZVJlc3VsdDtcblxuICAgIH0gY2F0Y2ggKGVycm9yOiBhbnkpIHtcbiAgICAgIHRoaXMubG9nZ2VyLmVycm9yKCdFcnJvciBjaGVja2luZyBkdXBsaWNhdGUgZG9jdG9yJywge1xuICAgICAgICAuLi5jb250ZXh0LFxuICAgICAgICBuYW1lLFxuICAgICAgICBsb2NhdGlvbixcbiAgICAgICAgZXhjbHVkZURvY3RvcklkLFxuICAgICAgICBvcGVyYXRpb246ICdjaGVja19kdXBsaWNhdGVfZG9jdG9yJyxcbiAgICAgIH0sIGVycm9yKTtcblxuICAgICAgaWYgKHRoaXMuc2hvdWxkQWxsb3dJbkRldmVsb3BtZW50KGVycm9yKSkge1xuICAgICAgICByZXR1cm4ge1xuICAgICAgICAgIGlzRHVwbGljYXRlOiBmYWxzZSxcbiAgICAgICAgICBlcnJvcjogYER1cGxpY2F0ZSBjaGVjayBieXBhc3NlZCBpbiBkZXZlbG9wbWVudDogJHtlcnJvci5tZXNzYWdlfWAsXG4gICAgICAgIH07XG4gICAgICB9XG5cbiAgICAgIHJldHVybiB7XG4gICAgICAgIGlzRHVwbGljYXRlOiBmYWxzZSxcbiAgICAgICAgZXJyb3I6IGVycm9yLm1lc3NhZ2UsXG4gICAgICB9O1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBDaGVjayBpZiBhIGRvY3RvciBwcm9maWxlIGFscmVhZHkgZXhpc3RzXG4gICAqL1xuICBhc3luYyBjaGVja0R1cGxpY2F0ZVByb2ZpbGUoXG4gICAgZG9jdG9ySWQ6IHN0cmluZyxcbiAgICBjb250ZXh0OiBMb2dDb250ZXh0ID0ge31cbiAgKTogUHJvbWlzZTxEdXBsaWNhdGVDaGVja1Jlc3VsdD4ge1xuICAgIGNvbnN0IGNhY2hlS2V5ID0gdGhpcy5nZXRDYWNoZUtleSgnZHVwbGljYXRlX3Byb2ZpbGUnLCBkb2N0b3JJZCk7XG4gICAgY29uc3QgY2FjaGVkID0gdGhpcy5nZXRDYWNoZWRSZXN1bHQ8RHVwbGljYXRlQ2hlY2tSZXN1bHQ+KGNhY2hlS2V5KTtcbiAgICBcbiAgICBpZiAoY2FjaGVkKSB7XG4gICAgICByZXR1cm4gY2FjaGVkO1xuICAgIH1cblxuICAgIHRyeSB7XG4gICAgICB0aGlzLmxvZ2dlci5kZWJ1ZygnQ2hlY2tpbmcgZm9yIGR1cGxpY2F0ZSBkb2N0b3IgcHJvZmlsZScsIHtcbiAgICAgICAgLi4uY29udGV4dCxcbiAgICAgICAgZG9jdG9ySWQsXG4gICAgICAgIG9wZXJhdGlvbjogJ2NoZWNrX2R1cGxpY2F0ZV9wcm9maWxlJyxcbiAgICAgIH0pO1xuXG4gICAgICBjb25zdCByZXN1bHQgPSBhd2FpdCB0aGlzLmR5bmFtb0NsaWVudC5zZW5kKG5ldyBHZXRDb21tYW5kKHtcbiAgICAgICAgVGFibGVOYW1lOiBnZXRUYWJsZU5hbWUoJ2RvY3RvclByb2ZpbGUnKSxcbiAgICAgICAgS2V5OiB7IGRvY3RvcklkIH0sXG4gICAgICB9KSk7XG5cbiAgICAgIGNvbnN0IGR1cGxpY2F0ZVJlc3VsdDogRHVwbGljYXRlQ2hlY2tSZXN1bHQgPSB7XG4gICAgICAgIGlzRHVwbGljYXRlOiAhIXJlc3VsdC5JdGVtLFxuICAgICAgICBleGlzdGluZ0l0ZW06IHJlc3VsdC5JdGVtLFxuICAgICAgfTtcblxuICAgICAgdGhpcy5zZXRDYWNoZWRSZXN1bHQoY2FjaGVLZXksIGR1cGxpY2F0ZVJlc3VsdCk7XG5cbiAgICAgIHRoaXMubG9nZ2VyLmluZm8oJ0R1cGxpY2F0ZSBwcm9maWxlIGNoZWNrIGNvbXBsZXRlZCcsIHtcbiAgICAgICAgLi4uY29udGV4dCxcbiAgICAgICAgZG9jdG9ySWQsXG4gICAgICAgIG9wZXJhdGlvbjogJ2NoZWNrX2R1cGxpY2F0ZV9wcm9maWxlJyxcbiAgICAgICAgaXNEdXBsaWNhdGU6IGR1cGxpY2F0ZVJlc3VsdC5pc0R1cGxpY2F0ZSxcbiAgICAgIH0pO1xuXG4gICAgICByZXR1cm4gZHVwbGljYXRlUmVzdWx0O1xuXG4gICAgfSBjYXRjaCAoZXJyb3I6IGFueSkge1xuICAgICAgdGhpcy5sb2dnZXIuZXJyb3IoJ0Vycm9yIGNoZWNraW5nIGR1cGxpY2F0ZSBwcm9maWxlJywge1xuICAgICAgICAuLi5jb250ZXh0LFxuICAgICAgICBkb2N0b3JJZCxcbiAgICAgICAgb3BlcmF0aW9uOiAnY2hlY2tfZHVwbGljYXRlX3Byb2ZpbGUnLFxuICAgICAgfSwgZXJyb3IpO1xuXG4gICAgICBpZiAodGhpcy5zaG91bGRBbGxvd0luRGV2ZWxvcG1lbnQoZXJyb3IpKSB7XG4gICAgICAgIHJldHVybiB7XG4gICAgICAgICAgaXNEdXBsaWNhdGU6IGZhbHNlLFxuICAgICAgICAgIGVycm9yOiBgRHVwbGljYXRlIGNoZWNrIGJ5cGFzc2VkIGluIGRldmVsb3BtZW50OiAke2Vycm9yLm1lc3NhZ2V9YCxcbiAgICAgICAgfTtcbiAgICAgIH1cblxuICAgICAgcmV0dXJuIHtcbiAgICAgICAgaXNEdXBsaWNhdGU6IGZhbHNlLFxuICAgICAgICBlcnJvcjogZXJyb3IubWVzc2FnZSxcbiAgICAgIH07XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIENoZWNrIGlmIGEgZG9jdG9yIGF2YWlsYWJpbGl0eSBzbG90IGFscmVhZHkgZXhpc3RzXG4gICAqL1xuICBhc3luYyBjaGVja0R1cGxpY2F0ZUF2YWlsYWJpbGl0eShcbiAgICBkb2N0b3JJZDogc3RyaW5nLFxuICAgIGRhdGU6IHN0cmluZyxcbiAgICB0aW1lU2xvdDogc3RyaW5nLFxuICAgIGNvbnRleHQ6IExvZ0NvbnRleHQgPSB7fVxuICApOiBQcm9taXNlPER1cGxpY2F0ZUNoZWNrUmVzdWx0PiB7XG4gICAgY29uc3QgY2FjaGVLZXkgPSB0aGlzLmdldENhY2hlS2V5KCdkdXBsaWNhdGVfYXZhaWxhYmlsaXR5JywgZG9jdG9ySWQsIGRhdGUsIHRpbWVTbG90KTtcbiAgICBjb25zdCBjYWNoZWQgPSB0aGlzLmdldENhY2hlZFJlc3VsdDxEdXBsaWNhdGVDaGVja1Jlc3VsdD4oY2FjaGVLZXkpO1xuICAgIFxuICAgIGlmIChjYWNoZWQpIHtcbiAgICAgIHJldHVybiBjYWNoZWQ7XG4gICAgfVxuXG4gICAgdHJ5IHtcbiAgICAgIHRoaXMubG9nZ2VyLmRlYnVnKCdDaGVja2luZyBmb3IgZHVwbGljYXRlIGF2YWlsYWJpbGl0eScsIHtcbiAgICAgICAgLi4uY29udGV4dCxcbiAgICAgICAgZG9jdG9ySWQsXG4gICAgICAgIGRhdGUsXG4gICAgICAgIHRpbWVTbG90LFxuICAgICAgICBvcGVyYXRpb246ICdjaGVja19kdXBsaWNhdGVfYXZhaWxhYmlsaXR5JyxcbiAgICAgIH0pO1xuXG4gICAgICBjb25zdCBhdmFpbGFiaWxpdHlJZCA9IGAke2RvY3RvcklkfSMke2RhdGV9IyR7dGltZVNsb3R9YDtcbiAgICAgIGNvbnN0IHJlc3VsdCA9IGF3YWl0IHRoaXMuZHluYW1vQ2xpZW50LnNlbmQobmV3IEdldENvbW1hbmQoe1xuICAgICAgICBUYWJsZU5hbWU6IGdldFRhYmxlTmFtZSgnZG9jdG9yQXZhaWxhYmlsaXR5JyksXG4gICAgICAgIEtleTogeyBhdmFpbGFiaWxpdHlJZCB9LFxuICAgICAgfSkpO1xuXG4gICAgICBjb25zdCBkdXBsaWNhdGVSZXN1bHQ6IER1cGxpY2F0ZUNoZWNrUmVzdWx0ID0ge1xuICAgICAgICBpc0R1cGxpY2F0ZTogISFyZXN1bHQuSXRlbSxcbiAgICAgICAgZXhpc3RpbmdJdGVtOiByZXN1bHQuSXRlbSxcbiAgICAgIH07XG5cbiAgICAgIHRoaXMuc2V0Q2FjaGVkUmVzdWx0KGNhY2hlS2V5LCBkdXBsaWNhdGVSZXN1bHQpO1xuXG4gICAgICB0aGlzLmxvZ2dlci5pbmZvKCdEdXBsaWNhdGUgYXZhaWxhYmlsaXR5IGNoZWNrIGNvbXBsZXRlZCcsIHtcbiAgICAgICAgLi4uY29udGV4dCxcbiAgICAgICAgZG9jdG9ySWQsXG4gICAgICAgIGRhdGUsXG4gICAgICAgIHRpbWVTbG90LFxuICAgICAgICBvcGVyYXRpb246ICdjaGVja19kdXBsaWNhdGVfYXZhaWxhYmlsaXR5JyxcbiAgICAgICAgaXNEdXBsaWNhdGU6IGR1cGxpY2F0ZVJlc3VsdC5pc0R1cGxpY2F0ZSxcbiAgICAgIH0pO1xuXG4gICAgICByZXR1cm4gZHVwbGljYXRlUmVzdWx0O1xuXG4gICAgfSBjYXRjaCAoZXJyb3I6IGFueSkge1xuICAgICAgdGhpcy5sb2dnZXIuZXJyb3IoJ0Vycm9yIGNoZWNraW5nIGR1cGxpY2F0ZSBhdmFpbGFiaWxpdHknLCB7XG4gICAgICAgIC4uLmNvbnRleHQsXG4gICAgICAgIGRvY3RvcklkLFxuICAgICAgICBkYXRlLFxuICAgICAgICB0aW1lU2xvdCxcbiAgICAgICAgb3BlcmF0aW9uOiAnY2hlY2tfZHVwbGljYXRlX2F2YWlsYWJpbGl0eScsXG4gICAgICB9LCBlcnJvcik7XG5cbiAgICAgIGlmICh0aGlzLnNob3VsZEFsbG93SW5EZXZlbG9wbWVudChlcnJvcikpIHtcbiAgICAgICAgcmV0dXJuIHtcbiAgICAgICAgICBpc0R1cGxpY2F0ZTogZmFsc2UsXG4gICAgICAgICAgZXJyb3I6IGBEdXBsaWNhdGUgY2hlY2sgYnlwYXNzZWQgaW4gZGV2ZWxvcG1lbnQ6ICR7ZXJyb3IubWVzc2FnZX1gLFxuICAgICAgICB9O1xuICAgICAgfVxuXG4gICAgICByZXR1cm4ge1xuICAgICAgICBpc0R1cGxpY2F0ZTogZmFsc2UsXG4gICAgICAgIGVycm9yOiBlcnJvci5tZXNzYWdlLFxuICAgICAgfTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogR2V0IGFsbCBzZXJ2aWNlcyBmb3IgYSBkb2N0b3JcbiAgICovXG4gIGFzeW5jIGdldERvY3RvclNlcnZpY2VzKFxuICAgIGRvY3RvcklkOiBzdHJpbmcsXG4gICAgY29udGV4dDogTG9nQ29udGV4dCA9IHt9XG4gICk6IFByb21pc2U8YW55W10+IHtcbiAgICBjb25zdCBjYWNoZUtleSA9IHRoaXMuZ2V0Q2FjaGVLZXkoJ2RvY3Rvcl9zZXJ2aWNlcycsIGRvY3RvcklkKTtcbiAgICBjb25zdCBjYWNoZWQgPSB0aGlzLmdldENhY2hlZFJlc3VsdDxhbnlbXT4oY2FjaGVLZXkpO1xuICAgIFxuICAgIGlmIChjYWNoZWQpIHtcbiAgICAgIHJldHVybiBjYWNoZWQ7XG4gICAgfVxuXG4gICAgdHJ5IHtcbiAgICAgIHRoaXMubG9nZ2VyLmRlYnVnKCdHZXR0aW5nIGRvY3RvciBzZXJ2aWNlcycsIHtcbiAgICAgICAgLi4uY29udGV4dCxcbiAgICAgICAgZG9jdG9ySWQsXG4gICAgICAgIG9wZXJhdGlvbjogJ2dldF9kb2N0b3Jfc2VydmljZXMnLFxuICAgICAgfSk7XG5cbiAgICAgIGNvbnN0IHNjYW5SZXN1bHQgPSBhd2FpdCB0aGlzLmR5bmFtb0NsaWVudC5zZW5kKG5ldyBTY2FuQ29tbWFuZCh7XG4gICAgICAgIFRhYmxlTmFtZTogZ2V0VGFibGVOYW1lKCdjb25zdWx0YXRpb25TZXJ2aWNlcycpLFxuICAgICAgICBGaWx0ZXJFeHByZXNzaW9uOiBcImRvY3RvcklkID0gOmRvY3RvcklkXCIsXG4gICAgICAgIEV4cHJlc3Npb25BdHRyaWJ1dGVWYWx1ZXM6IHtcbiAgICAgICAgICBcIjpkb2N0b3JJZFwiOiBkb2N0b3JJZCxcbiAgICAgICAgfSxcbiAgICAgIH0pKTtcblxuICAgICAgY29uc3Qgc2VydmljZXMgPSBzY2FuUmVzdWx0Lkl0ZW1zIHx8IFtdO1xuICAgICAgdGhpcy5zZXRDYWNoZWRSZXN1bHQoY2FjaGVLZXksIHNlcnZpY2VzKTtcblxuICAgICAgdGhpcy5sb2dnZXIuaW5mbygnRG9jdG9yIHNlcnZpY2VzIHJldHJpZXZlZCcsIHtcbiAgICAgICAgLi4uY29udGV4dCxcbiAgICAgICAgZG9jdG9ySWQsXG4gICAgICAgIG9wZXJhdGlvbjogJ2dldF9kb2N0b3Jfc2VydmljZXMnLFxuICAgICAgICBzZXJ2aWNlQ291bnQ6IHNlcnZpY2VzLmxlbmd0aCxcbiAgICAgIH0pO1xuXG4gICAgICByZXR1cm4gc2VydmljZXM7XG5cbiAgICB9IGNhdGNoIChlcnJvcjogYW55KSB7XG4gICAgICB0aGlzLmxvZ2dlci5lcnJvcignRXJyb3IgZ2V0dGluZyBkb2N0b3Igc2VydmljZXMnLCB7XG4gICAgICAgIC4uLmNvbnRleHQsXG4gICAgICAgIGRvY3RvcklkLFxuICAgICAgICBvcGVyYXRpb246ICdnZXRfZG9jdG9yX3NlcnZpY2VzJyxcbiAgICAgIH0sIGVycm9yKTtcblxuICAgICAgcmV0dXJuIFtdO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBWYWxpZGF0ZSBpZiBhIGRvY3RvciBjYW4gYmUgZGVsZXRlZCAoY2hlY2sgZm9yIHJlbGF0ZWQgcmVjb3JkcylcbiAgICovXG4gIGFzeW5jIHZhbGlkYXRlRG9jdG9yRGVsZXRpb24oXG4gICAgZG9jdG9ySWQ6IHN0cmluZyxcbiAgICBjb250ZXh0OiBMb2dDb250ZXh0ID0ge31cbiAgKTogUHJvbWlzZTxEZWxldGlvblZhbGlkYXRpb25SZXN1bHQ+IHtcbiAgICB0cnkge1xuICAgICAgdGhpcy5sb2dnZXIuZGVidWcoJ1ZhbGlkYXRpbmcgZG9jdG9yIGRlbGV0aW9uJywge1xuICAgICAgICAuLi5jb250ZXh0LFxuICAgICAgICBkb2N0b3JJZCxcbiAgICAgICAgb3BlcmF0aW9uOiAndmFsaWRhdGVfZG9jdG9yX2RlbGV0aW9uJyxcbiAgICAgIH0pO1xuXG4gICAgICBjb25zdCByZWxhdGVkVGFibGVzOiBzdHJpbmdbXSA9IFtdO1xuICAgICAgY29uc3QgcmVsYXRlZFJlY29yZHM6IGFueVtdID0gW107XG5cbiAgICAgIC8vIENoZWNrIGNvbnN1bHRhdGlvbiBzZXJ2aWNlc1xuICAgICAgY29uc3Qgc2VydmljZXMgPSBhd2FpdCB0aGlzLmdldERvY3RvclNlcnZpY2VzKGRvY3RvcklkLCBjb250ZXh0KTtcbiAgICAgIGlmIChzZXJ2aWNlcy5sZW5ndGggPiAwKSB7XG4gICAgICAgIHJlbGF0ZWRUYWJsZXMucHVzaCgnY29uc3VsdGF0aW9uX3NlcnZpY2VzJyk7XG4gICAgICAgIHJlbGF0ZWRSZWNvcmRzLnB1c2goLi4uc2VydmljZXMpO1xuICAgICAgfVxuXG4gICAgICAvLyBDaGVjayBkb2N0b3IgYXZhaWxhYmlsaXR5XG4gICAgICB0cnkge1xuICAgICAgICBjb25zdCBhdmFpbGFiaWxpdHlSZXN1bHQgPSBhd2FpdCB0aGlzLmR5bmFtb0NsaWVudC5zZW5kKG5ldyBTY2FuQ29tbWFuZCh7XG4gICAgICAgICAgVGFibGVOYW1lOiBnZXRUYWJsZU5hbWUoJ2RvY3RvckF2YWlsYWJpbGl0eScpLFxuICAgICAgICAgIEZpbHRlckV4cHJlc3Npb246IFwiZG9jdG9ySWQgPSA6ZG9jdG9ySWRcIixcbiAgICAgICAgICBFeHByZXNzaW9uQXR0cmlidXRlVmFsdWVzOiB7XG4gICAgICAgICAgICBcIjpkb2N0b3JJZFwiOiBkb2N0b3JJZCxcbiAgICAgICAgICB9LFxuICAgICAgICB9KSk7XG5cbiAgICAgICAgaWYgKGF2YWlsYWJpbGl0eVJlc3VsdC5JdGVtcyAmJiBhdmFpbGFiaWxpdHlSZXN1bHQuSXRlbXMubGVuZ3RoID4gMCkge1xuICAgICAgICAgIHJlbGF0ZWRUYWJsZXMucHVzaCgnZG9jdG9yX2F2YWlsYWJpbGl0eScpO1xuICAgICAgICAgIHJlbGF0ZWRSZWNvcmRzLnB1c2goLi4uYXZhaWxhYmlsaXR5UmVzdWx0Lkl0ZW1zKTtcbiAgICAgICAgfVxuICAgICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgICAgdGhpcy5sb2dnZXIud2FybignQ291bGQgbm90IGNoZWNrIGRvY3RvciBhdmFpbGFiaWxpdHkgZm9yIGRlbGV0aW9uIHZhbGlkYXRpb24nLCB7XG4gICAgICAgICAgLi4uY29udGV4dCxcbiAgICAgICAgICBkb2N0b3JJZCxcbiAgICAgICAgICBvcGVyYXRpb246ICd2YWxpZGF0ZV9kb2N0b3JfZGVsZXRpb24nLFxuICAgICAgICB9LCBlcnJvciBhcyBFcnJvcik7XG4gICAgICB9XG5cbiAgICAgIC8vIENoZWNrIGFwcG9pbnRtZW50cyAoaWYgdGFibGUgZXhpc3RzKVxuICAgICAgdHJ5IHtcbiAgICAgICAgY29uc3QgYXBwb2ludG1lbnRzUmVzdWx0ID0gYXdhaXQgdGhpcy5keW5hbW9DbGllbnQuc2VuZChuZXcgU2NhbkNvbW1hbmQoe1xuICAgICAgICAgIFRhYmxlTmFtZTogZ2V0VGFibGVOYW1lKCdhcHBvaW50bWVudHMnKSxcbiAgICAgICAgICBGaWx0ZXJFeHByZXNzaW9uOiBcImRvY3RvcklkID0gOmRvY3RvcklkXCIsXG4gICAgICAgICAgRXhwcmVzc2lvbkF0dHJpYnV0ZVZhbHVlczoge1xuICAgICAgICAgICAgXCI6ZG9jdG9ySWRcIjogZG9jdG9ySWQsXG4gICAgICAgICAgfSxcbiAgICAgICAgfSkpO1xuXG4gICAgICAgIGlmIChhcHBvaW50bWVudHNSZXN1bHQuSXRlbXMgJiYgYXBwb2ludG1lbnRzUmVzdWx0Lkl0ZW1zLmxlbmd0aCA+IDApIHtcbiAgICAgICAgICByZWxhdGVkVGFibGVzLnB1c2goJ2FwcG9pbnRtZW50cycpO1xuICAgICAgICAgIHJlbGF0ZWRSZWNvcmRzLnB1c2goLi4uYXBwb2ludG1lbnRzUmVzdWx0Lkl0ZW1zKTtcbiAgICAgICAgfVxuICAgICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgICAgdGhpcy5sb2dnZXIud2FybignQ291bGQgbm90IGNoZWNrIGFwcG9pbnRtZW50cyBmb3IgZGVsZXRpb24gdmFsaWRhdGlvbicsIHtcbiAgICAgICAgICAuLi5jb250ZXh0LFxuICAgICAgICAgIGRvY3RvcklkLFxuICAgICAgICAgIG9wZXJhdGlvbjogJ3ZhbGlkYXRlX2RvY3Rvcl9kZWxldGlvbicsXG4gICAgICAgIH0sIGVycm9yIGFzIEVycm9yKTtcbiAgICAgIH1cblxuICAgICAgY29uc3QgY2FuRGVsZXRlID0gcmVsYXRlZFRhYmxlcy5sZW5ndGggPT09IDA7XG5cbiAgICAgIHRoaXMubG9nZ2VyLmluZm8oJ0RvY3RvciBkZWxldGlvbiB2YWxpZGF0aW9uIGNvbXBsZXRlZCcsIHtcbiAgICAgICAgLi4uY29udGV4dCxcbiAgICAgICAgZG9jdG9ySWQsXG4gICAgICAgIG9wZXJhdGlvbjogJ3ZhbGlkYXRlX2RvY3Rvcl9kZWxldGlvbicsXG4gICAgICAgIGNhbkRlbGV0ZSxcbiAgICAgICAgcmVsYXRlZFRhYmxlc0NvdW50OiByZWxhdGVkVGFibGVzLmxlbmd0aCxcbiAgICAgICAgcmVsYXRlZFJlY29yZHNDb3VudDogcmVsYXRlZFJlY29yZHMubGVuZ3RoLFxuICAgICAgfSk7XG5cbiAgICAgIHJldHVybiB7XG4gICAgICAgIGNhbkRlbGV0ZSxcbiAgICAgICAgcmVsYXRlZFRhYmxlcyxcbiAgICAgICAgcmVsYXRlZFJlY29yZHMsXG4gICAgICB9O1xuXG4gICAgfSBjYXRjaCAoZXJyb3I6IGFueSkge1xuICAgICAgdGhpcy5sb2dnZXIuZXJyb3IoJ0Vycm9yIHZhbGlkYXRpbmcgZG9jdG9yIGRlbGV0aW9uJywge1xuICAgICAgICAuLi5jb250ZXh0LFxuICAgICAgICBkb2N0b3JJZCxcbiAgICAgICAgb3BlcmF0aW9uOiAndmFsaWRhdGVfZG9jdG9yX2RlbGV0aW9uJyxcbiAgICAgIH0sIGVycm9yKTtcblxuICAgICAgcmV0dXJuIHtcbiAgICAgICAgY2FuRGVsZXRlOiBmYWxzZSxcbiAgICAgICAgcmVsYXRlZFRhYmxlczogW10sXG4gICAgICAgIGVycm9yOiBlcnJvci5tZXNzYWdlLFxuICAgICAgfTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogQ2xlYXIgYWxsIGNhY2hlZCBkYXRhXG4gICAqL1xuICBwdWJsaWMgY2xlYXJBbGxDYWNoZSgpOiB2b2lkIHtcbiAgICB0aGlzLmNsZWFyQ2FjaGUoKTtcbiAgICB0aGlzLmxvZ2dlci5pbmZvKCdSZWZlcmVudGlhbCBpbnRlZ3JpdHkgY2FjaGUgY2xlYXJlZCcsIHtcbiAgICAgIG9wZXJhdGlvbjogJ2NsZWFyX2NhY2hlJyxcbiAgICB9KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBEZXRlcm1pbmUgaWYgb3BlcmF0aW9uIHNob3VsZCBiZSBhbGxvd2VkIGluIGRldmVsb3BtZW50IGVudmlyb25tZW50XG4gICAqL1xuICBwcml2YXRlIHNob3VsZEFsbG93SW5EZXZlbG9wbWVudChlcnJvcjogYW55KTogYm9vbGVhbiB7XG4gICAgaWYgKCFpc0xvY2FsRW52aXJvbm1lbnQoKSkge1xuICAgICAgcmV0dXJuIGZhbHNlO1xuICAgIH1cblxuICAgIGNvbnN0IGFsbG93ZWRFcnJvcnMgPSBbXG4gICAgICAnUmVzb3VyY2VOb3RGb3VuZEV4Y2VwdGlvbicsXG4gICAgICAnVW5yZWNvZ25pemVkQ2xpZW50RXhjZXB0aW9uJyxcbiAgICAgICdzZWN1cml0eSB0b2tlbicsXG4gICAgICAnY3JlZGVudGlhbHMnLFxuICAgICAgJ0VDT05OUkVGVVNFRCcsXG4gICAgICAnRU5PVEZPVU5EJyxcbiAgICBdO1xuXG4gICAgcmV0dXJuIGFsbG93ZWRFcnJvcnMuc29tZShlcnJvclR5cGUgPT4gXG4gICAgICBlcnJvci5uYW1lID09PSBlcnJvclR5cGUgfHwgXG4gICAgICBlcnJvci5jb2RlID09PSBlcnJvclR5cGUgfHxcbiAgICAgIChlcnJvci5tZXNzYWdlICYmIGVycm9yLm1lc3NhZ2UuaW5jbHVkZXMoZXJyb3JUeXBlKSlcbiAgICApO1xuICB9XG59XG5cbi8vIFNpbmdsZXRvbiBpbnN0YW5jZSBmb3Igc2hhcmVkIHVzYWdlXG5sZXQgcmVmZXJlbnRpYWxJbnRlZ3JpdHlTZXJ2aWNlOiBSZWZlcmVudGlhbEludGVncml0eVNlcnZpY2UgfCBudWxsID0gbnVsbDtcblxuZXhwb3J0IGNvbnN0IGdldFJlZmVyZW50aWFsSW50ZWdyaXR5U2VydmljZSA9IChzZXJ2aWNlPzogc3RyaW5nKTogUmVmZXJlbnRpYWxJbnRlZ3JpdHlTZXJ2aWNlID0+IHtcbiAgaWYgKCFyZWZlcmVudGlhbEludGVncml0eVNlcnZpY2UpIHtcbiAgICByZWZlcmVudGlhbEludGVncml0eVNlcnZpY2UgPSBuZXcgUmVmZXJlbnRpYWxJbnRlZ3JpdHlTZXJ2aWNlKHNlcnZpY2UpO1xuICB9XG4gIHJldHVybiByZWZlcmVudGlhbEludGVncml0eVNlcnZpY2U7XG59O1xuXG4vLyBDb252ZW5pZW5jZSBmdW5jdGlvbnMgZm9yIGNvbW1vbiBvcGVyYXRpb25zXG5leHBvcnQgY29uc3QgdmFsaWRhdGVEb2N0b3JFeGlzdHMgPSAoXG4gIGRvY3RvcklkOiBzdHJpbmcsXG4gIGNvbnRleHQ/OiBMb2dDb250ZXh0XG4pOiBQcm9taXNlPFZhbGlkYXRpb25SZXN1bHQ+ID0+IHtcbiAgcmV0dXJuIGdldFJlZmVyZW50aWFsSW50ZWdyaXR5U2VydmljZSgpLnZhbGlkYXRlRG9jdG9yRXhpc3RzKGRvY3RvcklkLCBjb250ZXh0KTtcbn07XG5cbmV4cG9ydCBjb25zdCBjaGVja0R1cGxpY2F0ZUNvbnN1bHRhdGlvblNlcnZpY2UgPSAoXG4gIGRvY3RvcklkOiBzdHJpbmcsXG4gIHNlcnZpY2VUeXBlOiBzdHJpbmcsXG4gIGNvbnRleHQ/OiBMb2dDb250ZXh0XG4pOiBQcm9taXNlPER1cGxpY2F0ZUNoZWNrUmVzdWx0PiA9PiB7XG4gIHJldHVybiBnZXRSZWZlcmVudGlhbEludGVncml0eVNlcnZpY2UoKS5jaGVja0R1cGxpY2F0ZUNvbnN1bHRhdGlvblNlcnZpY2UoXG4gICAgZG9jdG9ySWQsXG4gICAgc2VydmljZVR5cGUsXG4gICAgY29udGV4dFxuICApO1xufTtcblxuZXhwb3J0IGNvbnN0IGNoZWNrRHVwbGljYXRlRG9jdG9yID0gKFxuICBuYW1lOiBzdHJpbmcsXG4gIGxvY2F0aW9uOiBzdHJpbmcsXG4gIGNvbnRleHQ/OiBMb2dDb250ZXh0LFxuICBleGNsdWRlRG9jdG9ySWQ/OiBzdHJpbmdcbik6IFByb21pc2U8RHVwbGljYXRlQ2hlY2tSZXN1bHQ+ID0+IHtcbiAgcmV0dXJuIGdldFJlZmVyZW50aWFsSW50ZWdyaXR5U2VydmljZSgpLmNoZWNrRHVwbGljYXRlRG9jdG9yKFxuICAgIG5hbWUsXG4gICAgbG9jYXRpb24sXG4gICAgY29udGV4dCxcbiAgICBleGNsdWRlRG9jdG9ySWRcbiAgKTtcbn07XG5cbmV4cG9ydCBjb25zdCBjaGVja0R1cGxpY2F0ZVByb2ZpbGUgPSAoXG4gIGRvY3RvcklkOiBzdHJpbmcsXG4gIGNvbnRleHQ/OiBMb2dDb250ZXh0XG4pOiBQcm9taXNlPER1cGxpY2F0ZUNoZWNrUmVzdWx0PiA9PiB7XG4gIHJldHVybiBnZXRSZWZlcmVudGlhbEludGVncml0eVNlcnZpY2UoKS5jaGVja0R1cGxpY2F0ZVByb2ZpbGUoZG9jdG9ySWQsIGNvbnRleHQpO1xufTtcblxuZXhwb3J0IGNvbnN0IGNoZWNrRHVwbGljYXRlQXZhaWxhYmlsaXR5ID0gKFxuICBkb2N0b3JJZDogc3RyaW5nLFxuICBkYXRlOiBzdHJpbmcsXG4gIHRpbWVTbG90OiBzdHJpbmcsXG4gIGNvbnRleHQ/OiBMb2dDb250ZXh0XG4pOiBQcm9taXNlPER1cGxpY2F0ZUNoZWNrUmVzdWx0PiA9PiB7XG4gIHJldHVybiBnZXRSZWZlcmVudGlhbEludGVncml0eVNlcnZpY2UoKS5jaGVja0R1cGxpY2F0ZUF2YWlsYWJpbGl0eShcbiAgICBkb2N0b3JJZCxcbiAgICBkYXRlLFxuICAgIHRpbWVTbG90LFxuICAgIGNvbnRleHRcbiAgKTtcbn07Il19