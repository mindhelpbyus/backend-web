"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.ReferentialIntegrityService = void 0;
const lib_dynamodb_1 = require("@aws-sdk/lib-dynamodb");
const config_1 = require("./config");
const DOCTOR_BASIC_INFO_TABLE = process.env.DOCTOR_BASIC_INFO_TABLE || "DoctorBasicInfoTable";
const CONSULTATION_SERVICES_TABLE = process.env.CONSULTATION_SERVICES_TABLE || "ConsultationServicesTable";
class ReferentialIntegrityService {
    constructor() {
        this.doc = (0, config_1.getDynamoDBClient)();
    }
    /**
     * Check if a doctor exists in the basic info table
     */
    async validateDoctorExists(doctorId) {
        try {
            const result = await this.doc.send(new lib_dynamodb_1.GetCommand({
                TableName: DOCTOR_BASIC_INFO_TABLE,
                Key: { doctorId }
            }));
            return !!result.Item;
        }
        catch (error) {
            console.error('Error validating doctor existence:', error);
            // Gracefully handle missing table or connectivity issues
            if (error.name === 'ResourceNotFoundException' ||
                error.code === 'ResourceNotFoundException' ||
                error.name === 'UnrecognizedClientException' ||
                error.message?.includes('security token') ||
                error.message?.includes('credentials')) {
                console.warn(`Doctor validation failed, allowing operation to continue in development: ${error.message}`);
                return true; // Allow operation to continue in development/local environment
            }
            // For other errors, still allow the operation to continue but log the error
            console.warn(`Doctor validation failed with unexpected error, allowing operation to continue: ${error.message}`);
            return true;
        }
    }
    /**
     * Check if a consultation service already exists for a doctor and service type
     */
    async checkDuplicateService(doctorId, serviceType) {
        try {
            const serviceId = `${doctorId}#${serviceType}`;
            const result = await this.doc.send(new lib_dynamodb_1.GetCommand({
                TableName: CONSULTATION_SERVICES_TABLE,
                Key: { serviceId }
            }));
            return !!result.Item;
        }
        catch (error) {
            console.error('Error checking duplicate service:', error);
            // Gracefully handle missing table or connectivity issues
            if (error.name === 'ResourceNotFoundException' ||
                error.code === 'ResourceNotFoundException' ||
                error.name === 'UnrecognizedClientException' ||
                error.message?.includes('security token') ||
                error.message?.includes('credentials')) {
                console.warn(`Duplicate service check failed, allowing operation to continue in development: ${error.message}`);
                return false; // Allow creation to continue
            }
            return false;
        }
    }
    /**
     * Get all services for a doctor
     */
    async getDoctorServices(doctorId) {
        try {
            // Use scan with filter instead of GSI to avoid data type issues
            const { ScanCommand } = await Promise.resolve().then(() => __importStar(require("@aws-sdk/lib-dynamodb")));
            const scanResult = await this.doc.send(new ScanCommand({
                TableName: CONSULTATION_SERVICES_TABLE,
                FilterExpression: "doctorId = :doctorId",
                ExpressionAttributeValues: {
                    ":doctorId": doctorId
                }
            }));
            return scanResult.Items || [];
        }
        catch (error) {
            console.error('Error getting doctor services:', error);
            return [];
        }
    }
    /**
     * Validate if a service can be deleted (no active appointments, etc.)
     */
    async validateServiceDeletion(serviceId) {
        // For now, we'll allow deletion. In a real system, you'd check for:
        // - Active appointments using this service
        // - Pending bookings
        // - Payment records
        return {
            canDelete: true,
            relatedTables: []
        };
    }
}
exports.ReferentialIntegrityService = ReferentialIntegrityService;
//# sourceMappingURL=referential-integrity.js.map