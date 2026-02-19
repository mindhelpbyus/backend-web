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
                existingItem: scanResult.Items?.[0],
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
//# sourceMappingURL=index.js.map