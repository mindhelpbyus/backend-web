"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ReferentialIntegrityService = void 0;
const config_1 = require("./config");
const lib_dynamodb_1 = require("@aws-sdk/lib-dynamodb");
const logger_1 = require("../../../shared/logger");
const doc = (0, config_1.getDynamoDBClient)();
const logger = (0, logger_1.createLogger)('referential-integrity');
class ReferentialIntegrityService {
    /**
     * Check if a doctor has related data in other tables before deletion
     */
    async validateDoctorDeletion(doctorId) {
        const relatedTables = [];
        try {
            logger.info('Validating doctor deletion', { doctorId });
            // Check DoctorProfile table - handle case where table might not exist
            try {
                const profileTable = process.env.DOCTOR_PROFILE_TABLE || "DoctorProfileTable";
                const profileResult = await doc.send(new lib_dynamodb_1.QueryCommand({
                    TableName: profileTable,
                    KeyConditionExpression: "doctorId = :doctorId",
                    ExpressionAttributeValues: { ":doctorId": doctorId },
                    Select: "COUNT"
                }));
                if (profileResult.Count && profileResult.Count > 0) {
                    relatedTables.push("DoctorProfile");
                }
            }
            catch (profileError) {
                logger.warn('Could not check DoctorProfile table', {
                    doctorId,
                    error: profileError.message,
                    errorCode: profileError.name
                });
                // If table doesn't exist, continue - don't block deletion
                if (profileError.name !== 'ResourceNotFoundException') {
                    throw profileError;
                }
            }
            // Check ConsultationServices table - handle case where table might not exist
            try {
                const servicesTable = process.env.CONSULTATION_SERVICES_TABLE || "ConsultationServicesTable";
                const servicesResult = await doc.send(new lib_dynamodb_1.QueryCommand({
                    TableName: servicesTable,
                    IndexName: "doctor-services-index",
                    KeyConditionExpression: "doctorId = :doctorId",
                    ExpressionAttributeValues: { ":doctorId": doctorId },
                    Select: "COUNT"
                }));
                if (servicesResult.Count && servicesResult.Count > 0) {
                    relatedTables.push("ConsultationServices");
                }
            }
            catch (servicesError) {
                logger.warn('Could not check ConsultationServices table', {
                    doctorId,
                    error: servicesError.message,
                    errorCode: servicesError.name
                });
                // If table doesn't exist, continue - don't block deletion
                if (servicesError.name !== 'ResourceNotFoundException') {
                    throw servicesError;
                }
            }
            // Check DoctorAvailability table - handle case where table might not exist
            try {
                const availabilityTable = process.env.DOCTOR_AVAILABILITY_TABLE || "DoctorAvailabilityTable";
                const availabilityResult = await doc.send(new lib_dynamodb_1.QueryCommand({
                    TableName: availabilityTable,
                    IndexName: "doctor-availability-index",
                    KeyConditionExpression: "doctorId = :doctorId",
                    ExpressionAttributeValues: { ":doctorId": doctorId },
                    Select: "COUNT"
                }));
                if (availabilityResult.Count && availabilityResult.Count > 0) {
                    relatedTables.push("DoctorAvailability");
                }
            }
            catch (availabilityError) {
                logger.warn('Could not check DoctorAvailability table', {
                    doctorId,
                    error: availabilityError.message,
                    errorCode: availabilityError.name
                });
                // If table doesn't exist, continue - don't block deletion
                if (availabilityError.name !== 'ResourceNotFoundException') {
                    throw availabilityError;
                }
            }
            const result = {
                canDelete: relatedTables.length === 0,
                relatedTables
            };
            logger.info('Doctor deletion validation completed', { doctorId, ...result });
            return result;
        }
        catch (error) {
            logger.error('Error validating doctor deletion', { doctorId, error: error.message });
            throw new Error(`Failed to validate referential integrity: ${error.message}`);
        }
    }
    /**
     * Check for duplicate doctor names in the same location
     */
    async checkDuplicateDoctor(name, location, excludeDoctorId) {
        try {
            logger.info('Checking for duplicate doctor', { name, location, excludeDoctorId });
            const table = process.env.DOCTOR_BASIC_INFO_TABLE || "DoctorBasicInfoTable";
            // First try with location-index, fallback to scan if index doesn't exist
            try {
                const result = await doc.send(new lib_dynamodb_1.QueryCommand({
                    TableName: table,
                    IndexName: "location-index",
                    KeyConditionExpression: "#location = :location",
                    FilterExpression: "#name = :name" + (excludeDoctorId ? " AND doctorId <> :excludeId" : ""),
                    ExpressionAttributeNames: {
                        "#location": "location",
                        "#name": "name"
                    },
                    ExpressionAttributeValues: {
                        ":location": location,
                        ":name": name,
                        ...(excludeDoctorId && { ":excludeId": excludeDoctorId })
                    },
                    Select: "COUNT"
                }));
                const isDuplicate = (result.Count || 0) > 0;
                logger.info('Duplicate check completed using index', { name, location, isDuplicate });
                return isDuplicate;
            }
            catch (indexError) {
                logger.warn('Location index not available, falling back to scan', {
                    error: indexError.message,
                    errorCode: indexError.name
                });
                // Fallback to scan if index doesn't exist
                const result = await doc.send(new lib_dynamodb_1.ScanCommand({
                    TableName: table,
                    FilterExpression: "#location = :location AND #name = :name" + (excludeDoctorId ? " AND doctorId <> :excludeId" : ""),
                    ExpressionAttributeNames: {
                        "#location": "location",
                        "#name": "name"
                    },
                    ExpressionAttributeValues: {
                        ":location": location,
                        ":name": name,
                        ...(excludeDoctorId && { ":excludeId": excludeDoctorId })
                    },
                    Select: "COUNT"
                }));
                const isDuplicate = (result.Count || 0) > 0;
                logger.info('Duplicate check completed using scan', { name, location, isDuplicate });
                return isDuplicate;
            }
        }
        catch (error) {
            logger.error('Error checking duplicate doctor', { name, location, error: error.message });
            throw new Error(`Failed to check for duplicate doctor: ${error.message}`);
        }
    }
}
exports.ReferentialIntegrityService = ReferentialIntegrityService;
//# sourceMappingURL=referential-integrity.js.map