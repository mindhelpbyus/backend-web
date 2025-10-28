"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ReferentialIntegrityService = void 0;
const lib_dynamodb_1 = require("@aws-sdk/lib-dynamodb");
const config_1 = require("./config");
class ReferentialIntegrityService {
    /**
     * Validates that a doctor exists in the DoctorBasicInfo table
     */
    async validateDoctorExists(doctorId) {
        try {
            const doc = (0, config_1.getDynamoDBClient)(); // Get fresh client instance
            const basicInfoTable = process.env.DOCTOR_BASIC_INFO_TABLE || "DoctorBasicInfoTable";
            const result = await doc.send(new lib_dynamodb_1.GetCommand({
                TableName: basicInfoTable,
                Key: { doctorId }
            }));
            return !!result.Item;
        }
        catch (error) {
            console.error('Error validating doctor existence:', error);
            return false;
        }
    }
    /**
     * Checks if a doctor profile already exists
     */
    async checkDuplicateProfile(doctorId) {
        try {
            const doc = (0, config_1.getDynamoDBClient)(); // Get fresh client instance
            const profileTable = process.env.DOCTOR_PROFILE_TABLE || "DoctorProfileTable";
            const result = await doc.send(new lib_dynamodb_1.GetCommand({
                TableName: profileTable,
                Key: { doctorId }
            }));
            return !!result.Item;
        }
        catch (error) {
            console.error('Error checking duplicate profile:', error);
            return false;
        }
    }
}
exports.ReferentialIntegrityService = ReferentialIntegrityService;
//# sourceMappingURL=referential-integrity.js.map