"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ReferentialIntegrityService = void 0;
const config_1 = require("./config");
const lib_dynamodb_1 = require("@aws-sdk/lib-dynamodb");
const doc = (0, config_1.getDynamoDBClient)();
class ReferentialIntegrityService {
    /**
     * Check if a doctor has related data in other tables before deletion
     */
    async validateDoctorDeletion(doctorId) {
        const relatedTables = [];
        try {
            // Check DoctorProfile table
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
            // Check ConsultationServices table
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
            // Check DoctorAvailability table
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
            return {
                canDelete: relatedTables.length === 0,
                relatedTables
            };
        }
        catch (error) {
            console.error('Error validating doctor deletion:', error);
            throw new Error('Failed to validate referential integrity');
        }
    }
    /**
     * Check for duplicate doctor names in the same location
     */
    async checkDuplicateDoctor(name, location, excludeDoctorId) {
        try {
            const table = process.env.DOCTOR_BASIC_INFO_TABLE || "DoctorBasicInfoTable";
            // Use location-index to find doctors in the same location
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
            return (result.Count || 0) > 0;
        }
        catch (error) {
            console.error('Error checking duplicate doctor:', error);
            throw new Error('Failed to check for duplicate doctor');
        }
    }
}
exports.ReferentialIntegrityService = ReferentialIntegrityService;
//# sourceMappingURL=referential-integrity.js.map