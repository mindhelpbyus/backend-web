"use strict";
/**
 * Data Integrity Service for Doctor Schema Refactor
 *
 * This service provides comprehensive referential integrity validation and
 * cascade operations across all doctor-related tables. It ensures data consistency
 * and manages foreign key relationships between normalized tables.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.DataIntegrityService = void 0;
const lib_dynamodb_1 = require("@aws-sdk/lib-dynamodb");
const client_dynamodb_1 = require("@aws-sdk/client-dynamodb");
const lib_dynamodb_2 = require("@aws-sdk/lib-dynamodb");
// Table name constants
const DOCTOR_BASIC_INFO_TABLE = process.env.DOCTOR_BASIC_INFO_TABLE || "DoctorBasicInfoTable";
const DOCTOR_PROFILE_TABLE = process.env.DOCTOR_PROFILE_TABLE || "DoctorProfileTable";
const CONSULTATION_SERVICES_TABLE = process.env.CONSULTATION_SERVICES_TABLE || "ConsultationServicesTable";
const DOCTOR_AVAILABILITY_TABLE = process.env.DOCTOR_AVAILABILITY_TABLE || "DoctorAvailabilityTable";
class DataIntegrityService {
    constructor(dynamoClient) {
        if (dynamoClient) {
            this.doc = dynamoClient;
        }
        else {
            // Create default client
            const client = new client_dynamodb_1.DynamoDBClient({
                region: process.env.AWS_REGION || 'us-east-1',
                ...(process.env.DYNAMODB_ENDPOINT && {
                    endpoint: process.env.DYNAMODB_ENDPOINT
                })
            });
            this.doc = lib_dynamodb_2.DynamoDBDocumentClient.from(client);
        }
    }
    // ============================================================================
    // FOREIGN KEY VALIDATION
    // ============================================================================
    /**
     * Validates that a doctor exists in the DoctorBasicInfo table
     */
    async validateDoctorExists(doctorId) {
        try {
            const result = await this.doc.send(new lib_dynamodb_1.GetCommand({
                TableName: DOCTOR_BASIC_INFO_TABLE,
                Key: { doctorId }
            }));
            return !!result.Item && result.Item.isActive !== false;
        }
        catch (error) {
            console.error('Error validating doctor existence:', error);
            return false;
        }
    }
    /**
     * Validates foreign key constraints for a given table and data
     */
    async validateForeignKeys(tableName, data) {
        const errors = [];
        try {
            switch (tableName) {
                case DOCTOR_PROFILE_TABLE:
                    if (data.doctorId && !(await this.validateDoctorExists(data.doctorId))) {
                        errors.push(`Doctor with ID ${data.doctorId} does not exist`);
                    }
                    break;
                case CONSULTATION_SERVICES_TABLE:
                    if (data.doctorId && !(await this.validateDoctorExists(data.doctorId))) {
                        errors.push(`Doctor with ID ${data.doctorId} does not exist`);
                    }
                    break;
                case DOCTOR_AVAILABILITY_TABLE:
                    if (data.doctorId && !(await this.validateDoctorExists(data.doctorId))) {
                        errors.push(`Doctor with ID ${data.doctorId} does not exist`);
                    }
                    break;
                default:
                    // No foreign key validation needed for basic info table
                    break;
            }
        }
        catch (error) {
            console.error('Error validating foreign keys:', error);
            errors.push('Failed to validate foreign key constraints');
        }
        return {
            isValid: errors.length === 0,
            errors
        };
    }
    // ============================================================================
    // DUPLICATE VALIDATION
    // ============================================================================
    /**
     * Check for duplicate doctor names in the same location
     */
    async checkDuplicateDoctor(name, location, excludeDoctorId) {
        try {
            // Use location-index to find doctors in the same location
            const result = await this.doc.send(new lib_dynamodb_1.QueryCommand({
                TableName: DOCTOR_BASIC_INFO_TABLE,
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
    /**
     * Checks if a doctor profile already exists
     */
    async checkDuplicateProfile(doctorId) {
        try {
            const result = await this.doc.send(new lib_dynamodb_1.GetCommand({
                TableName: DOCTOR_PROFILE_TABLE,
                Key: { doctorId }
            }));
            return !!result.Item;
        }
        catch (error) {
            console.error('Error checking duplicate profile:', error);
            return false;
        }
    }
    /**
     * Checks if a consultation service already exists for a doctor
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
            return false;
        }
    }
    /**
     * Checks if availability already exists for a doctor
     */
    async checkDuplicateAvailability(doctorId, isRecurring, specificDate) {
        try {
            const availabilityId = isRecurring
                ? `${doctorId}#recurring`
                : `${doctorId}#${specificDate}`;
            const result = await this.doc.send(new lib_dynamodb_1.GetCommand({
                TableName: DOCTOR_AVAILABILITY_TABLE,
                Key: { availabilityId }
            }));
            return !!result.Item;
        }
        catch (error) {
            console.error('Error checking duplicate availability:', error);
            return false;
        }
    }
    // ============================================================================
    // REFERENTIAL INTEGRITY VALIDATION
    // ============================================================================
    /**
     * Comprehensive referential integrity check for doctor deletion
     */
    async validateDoctorDeletion(doctorId) {
        const relatedTables = [];
        const relatedRecords = [];
        try {
            // Check DoctorProfile table
            const profileResult = await this.doc.send(new lib_dynamodb_1.GetCommand({
                TableName: DOCTOR_PROFILE_TABLE,
                Key: { doctorId }
            }));
            if (profileResult.Item) {
                relatedTables.push("DoctorProfile");
                relatedRecords.push({
                    tableName: "DoctorProfile",
                    recordCount: 1,
                    recordIds: [doctorId]
                });
            }
            // Check ConsultationServices table
            const servicesResult = await this.doc.send(new lib_dynamodb_1.QueryCommand({
                TableName: CONSULTATION_SERVICES_TABLE,
                IndexName: "doctor-services-index",
                KeyConditionExpression: "doctorId = :doctorId",
                ExpressionAttributeValues: { ":doctorId": doctorId }
            }));
            if (servicesResult.Items && servicesResult.Items.length > 0) {
                relatedTables.push("ConsultationServices");
                relatedRecords.push({
                    tableName: "ConsultationServices",
                    recordCount: servicesResult.Items.length,
                    recordIds: servicesResult.Items.map(item => item.serviceId)
                });
            }
            // Check DoctorAvailability table
            const availabilityResult = await this.doc.send(new lib_dynamodb_1.QueryCommand({
                TableName: DOCTOR_AVAILABILITY_TABLE,
                IndexName: "doctor-availability-index",
                KeyConditionExpression: "doctorId = :doctorId",
                ExpressionAttributeValues: { ":doctorId": doctorId }
            }));
            if (availabilityResult.Items && availabilityResult.Items.length > 0) {
                relatedTables.push("DoctorAvailability");
                relatedRecords.push({
                    tableName: "DoctorAvailability",
                    recordCount: availabilityResult.Items.length,
                    recordIds: availabilityResult.Items.map(item => item.availabilityId)
                });
            }
            return {
                canDelete: relatedTables.length === 0,
                relatedTables,
                relatedRecords
            };
        }
        catch (error) {
            console.error('Error validating doctor deletion:', error);
            throw new Error('Failed to validate referential integrity');
        }
    }
    // ============================================================================
    // CASCADE DELETE FUNCTIONALITY
    // ============================================================================
    /**
     * Performs cascade delete for a doctor across all related tables
     */
    async cascadeDeleteDoctor(doctorId) {
        const deletedRecords = [];
        const errors = [];
        try {
            // First, get all related records
            const integrityCheck = await this.validateDoctorDeletion(doctorId);
            if (integrityCheck.relatedRecords.length === 0) {
                // Only delete the basic info record
                await this.doc.send(new lib_dynamodb_1.DeleteCommand({
                    TableName: DOCTOR_BASIC_INFO_TABLE,
                    Key: { doctorId }
                }));
                deletedRecords.push({
                    tableName: "DoctorBasicInfo",
                    recordCount: 1,
                    recordIds: [doctorId]
                });
                return { success: true, deletedRecords };
            }
            // Prepare transaction items for atomic deletion
            const transactionItems = [];
            // Add basic info deletion
            transactionItems.push({
                Delete: {
                    TableName: DOCTOR_BASIC_INFO_TABLE,
                    Key: { doctorId }
                }
            });
            // Process each related table
            for (const relatedRecord of integrityCheck.relatedRecords) {
                switch (relatedRecord.tableName) {
                    case "DoctorProfile":
                        transactionItems.push({
                            Delete: {
                                TableName: DOCTOR_PROFILE_TABLE,
                                Key: { doctorId }
                            }
                        });
                        break;
                    case "ConsultationServices":
                        // Delete each service record
                        for (const serviceId of relatedRecord.recordIds || []) {
                            transactionItems.push({
                                Delete: {
                                    TableName: CONSULTATION_SERVICES_TABLE,
                                    Key: { serviceId }
                                }
                            });
                        }
                        break;
                    case "DoctorAvailability":
                        // Delete each availability record
                        for (const availabilityId of relatedRecord.recordIds || []) {
                            transactionItems.push({
                                Delete: {
                                    TableName: DOCTOR_AVAILABILITY_TABLE,
                                    Key: { availabilityId }
                                }
                            });
                        }
                        break;
                }
            }
            // Execute transaction (DynamoDB supports up to 25 items per transaction)
            if (transactionItems.length > 25) {
                errors.push('Too many related records for atomic transaction. Consider batch deletion.');
                return { success: false, deletedRecords, errors };
            }
            await this.doc.send(new lib_dynamodb_1.TransactWriteCommand({
                TransactItems: transactionItems
            }));
            // Build success response
            deletedRecords.push({
                tableName: "DoctorBasicInfo",
                recordCount: 1,
                recordIds: [doctorId]
            });
            deletedRecords.push(...integrityCheck.relatedRecords.map(record => ({
                ...record,
                recordIds: record.recordIds || []
            })));
            return { success: true, deletedRecords };
        }
        catch (error) {
            console.error('Error performing cascade delete:', error);
            errors.push(`Failed to cascade delete doctor: ${error}`);
            return { success: false, deletedRecords, errors };
        }
    }
    // ============================================================================
    // DATA CONSISTENCY VALIDATION
    // ============================================================================
    /**
     * Validates data consistency across all doctor-related tables
     */
    async validateDataConsistency(doctorId) {
        const errors = [];
        try {
            // Check if basic info exists
            const basicInfoExists = await this.validateDoctorExists(doctorId);
            if (!basicInfoExists) {
                errors.push(`Doctor basic info not found for ID: ${doctorId}`);
                return { isValid: false, errors };
            }
            // Check profile consistency
            const profileResult = await this.doc.send(new lib_dynamodb_1.GetCommand({
                TableName: DOCTOR_PROFILE_TABLE,
                Key: { doctorId }
            }));
            if (profileResult.Item) {
                const profile = profileResult.Item;
                if (profile.doctorId !== doctorId) {
                    errors.push(`Profile doctorId mismatch: expected ${doctorId}, got ${profile.doctorId}`);
                }
            }
            // Check services consistency
            const servicesResult = await this.doc.send(new lib_dynamodb_1.QueryCommand({
                TableName: CONSULTATION_SERVICES_TABLE,
                IndexName: "doctor-services-index",
                KeyConditionExpression: "doctorId = :doctorId",
                ExpressionAttributeValues: { ":doctorId": doctorId }
            }));
            if (servicesResult.Items) {
                for (const service of servicesResult.Items) {
                    const serviceData = service;
                    if (serviceData.doctorId !== doctorId) {
                        errors.push(`Service doctorId mismatch: expected ${doctorId}, got ${serviceData.doctorId}`);
                    }
                    // Validate serviceId format
                    const expectedServiceId = `${doctorId}#${serviceData.type}`;
                    if (serviceData.serviceId !== expectedServiceId) {
                        errors.push(`Service ID format error: expected ${expectedServiceId}, got ${serviceData.serviceId}`);
                    }
                }
            }
            // Check availability consistency
            const availabilityResult = await this.doc.send(new lib_dynamodb_1.QueryCommand({
                TableName: DOCTOR_AVAILABILITY_TABLE,
                IndexName: "doctor-availability-index",
                KeyConditionExpression: "doctorId = :doctorId",
                ExpressionAttributeValues: { ":doctorId": doctorId }
            }));
            if (availabilityResult.Items) {
                for (const availability of availabilityResult.Items) {
                    const availabilityData = availability;
                    if (availabilityData.doctorId !== doctorId) {
                        errors.push(`Availability doctorId mismatch: expected ${doctorId}, got ${availabilityData.doctorId}`);
                    }
                }
            }
        }
        catch (error) {
            console.error('Error validating data consistency:', error);
            errors.push(`Failed to validate data consistency: ${error}`);
        }
        return {
            isValid: errors.length === 0,
            errors
        };
    }
    // ============================================================================
    // UTILITY METHODS
    // ============================================================================
    /**
     * Gets all table names managed by this service
     */
    getManagedTables() {
        return [
            DOCTOR_BASIC_INFO_TABLE,
            DOCTOR_PROFILE_TABLE,
            CONSULTATION_SERVICES_TABLE,
            DOCTOR_AVAILABILITY_TABLE
        ];
    }
    /**
     * Checks if a table is managed by this service
     */
    isManagedTable(tableName) {
        return this.getManagedTables().includes(tableName);
    }
}
exports.DataIntegrityService = DataIntegrityService;
//# sourceMappingURL=data-integrity-service.js.map