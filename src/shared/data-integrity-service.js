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
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiZGF0YS1pbnRlZ3JpdHktc2VydmljZS5qcyIsInNvdXJjZVJvb3QiOiIiLCJzb3VyY2VzIjpbImRhdGEtaW50ZWdyaXR5LXNlcnZpY2UudHMiXSwibmFtZXMiOltdLCJtYXBwaW5ncyI6IjtBQUFBOzs7Ozs7R0FNRzs7O0FBRUgsd0RBTytCO0FBQy9CLDhEQUEwRDtBQUMxRCx3REFBK0Q7QUFFL0QsdUJBQXVCO0FBQ3ZCLE1BQU0sdUJBQXVCLEdBQUcsT0FBTyxDQUFDLEdBQUcsQ0FBQyx1QkFBdUIsSUFBSSxzQkFBc0IsQ0FBQztBQUM5RixNQUFNLG9CQUFvQixHQUFHLE9BQU8sQ0FBQyxHQUFHLENBQUMsb0JBQW9CLElBQUksb0JBQW9CLENBQUM7QUFDdEYsTUFBTSwyQkFBMkIsR0FBRyxPQUFPLENBQUMsR0FBRyxDQUFDLDJCQUEyQixJQUFJLDJCQUEyQixDQUFDO0FBQzNHLE1BQU0seUJBQXlCLEdBQUcsT0FBTyxDQUFDLEdBQUcsQ0FBQyx5QkFBeUIsSUFBSSx5QkFBeUIsQ0FBQztBQTJCckcsTUFBYSxvQkFBb0I7SUFHL0IsWUFBWSxZQUFxQztRQUMvQyxJQUFJLFlBQVksRUFBRSxDQUFDO1lBQ2pCLElBQUksQ0FBQyxHQUFHLEdBQUcsWUFBWSxDQUFDO1FBQzFCLENBQUM7YUFBTSxDQUFDO1lBQ04sd0JBQXdCO1lBQ3hCLE1BQU0sTUFBTSxHQUFHLElBQUksZ0NBQWMsQ0FBQztnQkFDaEMsTUFBTSxFQUFFLE9BQU8sQ0FBQyxHQUFHLENBQUMsVUFBVSxJQUFJLFdBQVc7Z0JBQzdDLEdBQUcsQ0FBQyxPQUFPLENBQUMsR0FBRyxDQUFDLGlCQUFpQixJQUFJO29CQUNuQyxRQUFRLEVBQUUsT0FBTyxDQUFDLEdBQUcsQ0FBQyxpQkFBaUI7aUJBQ3hDLENBQUM7YUFDSCxDQUFDLENBQUM7WUFDSCxJQUFJLENBQUMsR0FBRyxHQUFHLHFDQUFzQixDQUFDLElBQUksQ0FBQyxNQUFNLENBQUMsQ0FBQztRQUNqRCxDQUFDO0lBQ0gsQ0FBQztJQUVELCtFQUErRTtJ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QyxFQUFFLEtBQUssQ0FBQyxDQUFDO1lBQzNELE1BQU0sQ0FBQyxJQUFJLENBQUMsd0NBQXdDLEtBQUssRUFBRSxDQUFDLENBQUM7UUFDL0QsQ0FBQztRQUVELE9BQU87WUFDTCxPQUFPLEVBQUUsTUFBTSxDQUFDLE1BQU0sS0FBSyxDQUFDO1lBQzVCLE1BQU07U0FDUCxDQUFDO0lBQ0osQ0FBQztJQUVELCtFQUErRTtJQUMvRSxrQkFBa0I7SUFDbEIsK0VBQStFO0lBRS9FOztPQUVHO0lBQ0gsZ0JBQWdCO1FBQ2QsT0FBTztZQUNMLHVCQUF1QjtZQUN2QixvQkFBb0I7WUFDcEIsMkJBQTJCO1lBQzNCLHlCQUF5QjtTQUMxQixDQUFDO0lBQ0osQ0FBQztJQUVEOztPQUVHO0lBQ0gsY0FBYyxDQUFDLFNBQWlCO1FBQzlCLE9BQU8sSUFBSSxDQUFDLGdCQUFnQixFQUFFLENBQUMsUUFBUSxDQUFDLFNBQVMsQ0FBQyxDQUFDO0lBQ3JELENBQUM7Q0FDRjtBQTFjRCxvREEwY0MiLCJzb3VyY2VzQ29udGVudCI6WyIvKipcbiAqIERhdGEgSW50ZWdyaXR5IFNlcnZpY2UgZm9yIERvY3RvciBTY2hlbWEgUmVmYWN0b3JcbiAqIFxuICogVGhpcyBzZXJ2aWNlIHByb3ZpZGVzIGNvbXByZWhlbnNpdmUgcmVmZXJlbnRpYWwgaW50ZWdyaXR5IHZhbGlkYXRpb24gYW5kIFxuICogY2FzY2FkZSBvcGVyYXRpb25zIGFjcm9zcyBhbGwgZG9jdG9yLXJlbGF0ZWQgdGFibGVzLiBJdCBlbnN1cmVzIGRhdGEgY29uc2lzdGVuY3lcbiAqIGFuZCBtYW5hZ2VzIGZvcmVpZ24ga2V5IHJlbGF0aW9uc2hpcHMgYmV0d2VlbiBub3JtYWxpemVkIHRhYmxlcy5cbiAqL1xuXG5pbXBvcnQgeyBcbiAgR2V0Q29tbWFuZCwgXG4gIFF1ZXJ5Q29tbWFuZCwgXG4gIFNjYW5Db21tYW5kLCBcbiAgRGVsZXRlQ29tbWFuZCxcbiAgVHJhbnNhY3RXcml0ZUNvbW1hbmQsXG4gIFRyYW5zYWN0V3JpdGVDb21tYW5kSW5wdXRcbn0gZnJvbSBcIkBhd3Mtc2RrL2xpYi1keW5hbW9kYlwiO1xuaW1wb3J0IHsgRHluYW1vREJDbGllbnQgfSBmcm9tIFwiQGF3cy1zZGsvY2xpZW50LWR5bmFtb2RiXCI7XG5pbXBvcnQgeyBEeW5hbW9EQkRvY3VtZW50Q2xpZW50IH0gZnJvbSBcIkBhd3Mtc2RrL2xpYi1keW5hbW9kYlwiO1xuXG4vLyBUYWJsZSBuYW1lIGNvbnN0YW50c1xuY29uc3QgRE9DVE9SX0JBU0lDX0lORk9fVEFCTEUgPSBwcm9jZXNzLmVudi5ET0NUT1JfQkFTSUNfSU5GT19UQUJMRSB8fCBcIkRvY3RvckJhc2ljSW5mb1RhYmxlXCI7XG5jb25zdCBET0NUT1JfUFJPRklMRV9UQUJMRSA9IHByb2Nlc3MuZW52LkRPQ1RPUl9QUk9GSUxFX1RBQkxFIHx8IFwiRG9jdG9yUHJvZmlsZVRhYmxlXCI7XG5jb25zdCBDT05TVUxUQVRJT05fU0VSVklDRVNfVEFCTEUgPSBwcm9jZXNzLmVudi5DT05TVUxUQVRJT05fU0VSVklDRVNfVEFCTEUgfHwgXCJDb25zdWx0YXRpb25TZXJ2aWNlc1RhYmxlXCI7XG5jb25zdCBET0NUT1JfQVZBSUxBQklMSVRZX1RBQkxFID0gcHJvY2Vzcy5lbnYuRE9DVE9SX0FWQUlMQUJJTElUWV9UQUJMRSB8fCBcIkRvY3RvckF2YWlsYWJpbGl0eVRhYmxlXCI7XG5cbmV4cG9ydCBpbnRlcmZhY2UgUmVmZXJlbnRpYWxJbnRlZ3JpdHlSZXN1bHQge1xuICBjYW5EZWxldGU6IGJvb2xlYW47XG4gIHJlbGF0ZWRUYWJsZXM6IHN0cmluZ1tdO1xuICByZWxhdGVkUmVjb3Jkczoge1xuICAgIHRhYmxlTmFtZTogc3RyaW5nO1xuICAgIHJlY29yZENvdW50OiBudW1iZXI7XG4gICAgcmVjb3JkSWRzPzogc3RyaW5nW107XG4gIH1bXTtcbn1cblxuZXhwb3J0IGludGVyZmFjZSBDYXNjYWRlRGVsZXRlUmVzdWx0IHtcbiAgc3VjY2VzczogYm9vbGVhbjtcbiAgZGVsZXRlZFJlY29yZHM6IHtcbiAgICB0YWJsZU5hbWU6IHN0cmluZztcbiAgICByZWNvcmRDb3VudDogbnVtYmVyO1xuICAgIHJlY29yZElkczogc3RyaW5nW107XG4gIH1bXTtcbiAgZXJyb3JzPzogc3RyaW5nW107XG59XG5cbmV4cG9ydCBpbnRlcmZhY2UgVmFsaWRhdGlvblJlc3VsdCB7XG4gIGlzVmFsaWQ6IGJvb2xlYW47XG4gIGVycm9yczogc3RyaW5nW107XG59XG5cbmV4cG9ydCBjbGFzcyBEYXRhSW50ZWdyaXR5U2VydmljZSB7XG4gIHByaXZhdGUgZG9jOiBEeW5hbW9EQkRvY3VtZW50Q2xpZW50O1xuXG4gIGNvbnN0cnVjdG9yKGR5bmFtb0NsaWVudD86IER5bmFtb0RCRG9jdW1lbnRDbGllbnQpIHtcbiAgICBpZiAoZHluYW1vQ2xpZW50KSB7XG4gICAgICB0aGlzLmRvYyA9IGR5bmFtb0NsaWVudDtcbiAgICB9IGVsc2Uge1xuICAgICAgLy8gQ3JlYXRlIGRlZmF1bHQgY2xpZW50XG4gICAgICBjb25zdCBjbGllbnQgPSBuZXcgRHluYW1vREJDbGllbnQoe1xuICAgICAgICByZWdpb246IHByb2Nlc3MuZW52LkFXU19SRUdJT04gfHwgJ3VzLWVhc3QtMScsXG4gICAgICAgIC4uLihwcm9jZXNzLmVudi5EWU5BTU9EQl9FTkRQT0lOVCAmJiB7XG4gICAgICAgICAgZW5kcG9pbnQ6IHByb2Nlc3MuZW52LkRZTkFNT0RCX0VORFBPSU5UXG4gICAgICAgIH0pXG4gICAgICB9KTtcbiAgICAgIHRoaXMuZG9jID0gRHluYW1vREJEb2N1bWVudENsaWVudC5mcm9tKGNsaWVudCk7XG4gICAgfVxuICB9XG5cbiAgLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PVxuICAvLyBGT1JFSUdOIEtFWSBWQUxJREFUSU9OXG4gIC8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cblxuICAvKipcbiAgICogVmFsaWRhdGVzIHRoYXQgYSBkb2N0b3IgZXhpc3RzIGluIHRoZSBEb2N0b3JCYXNpY0luZm8gdGFibGVcbiAgICovXG4gIGFzeW5jIHZhbGlkYXRlRG9jdG9yRXhpc3RzKGRvY3RvcklkOiBzdHJpbmcpOiBQcm9taXNlPGJvb2xlYW4+IHtcbiAgICB0cnkge1xuICAgICAgY29uc3QgcmVzdWx0ID0gYXdhaXQgdGhpcy5kb2Muc2VuZChuZXcgR2V0Q29tbWFuZCh7XG4gICAgICAgIFRhYmxlTmFtZTogRE9DVE9SX0JBU0lDX0lORk9fVEFCTEUsXG4gICAgICAgIEtleTogeyBkb2N0b3JJZCB9XG4gICAgICB9KSk7XG4gICAgICBcbiAgICAgIHJldHVybiAhIXJlc3VsdC5JdGVtICYmIChyZXN1bHQuSXRlbSBhcyBhbnkpLmlzQWN0aXZlICE9PSBmYWxzZTtcbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgY29uc29sZS5lcnJvcignRXJyb3IgdmFsaWRhdGluZyBkb2N0b3IgZXhpc3RlbmNlOicsIGVycm9yKTtcbiAgICAgIHJldHVybiBmYWxzZTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogVmFsaWRhdGVzIGZvcmVpZ24ga2V5IGNvbnN0cmFpbnRzIGZvciBhIGdpdmVuIHRhYmxlIGFuZCBkYXRhXG4gICAqL1xuICBhc3luYyB2YWxpZGF0ZUZvcmVpZ25LZXlzKHRhYmxlTmFtZTogc3RyaW5nLCBkYXRhOiBhbnkpOiBQcm9taXNlPFZhbGlkYXRpb25SZXN1bHQ+IHtcbiAgICBjb25zdCBlcnJvcnM6IHN0cmluZ1tdID0gW107XG5cbiAgICB0cnkge1xuICAgICAgc3dpdGNoICh0YWJsZU5hbWUpIHtcbiAgICAgICAgY2FzZSBET0NUT1JfUFJPRklMRV9UQUJMRTpcbiAgICAgICAgICBpZiAoZGF0YS5kb2N0b3JJZCAmJiAhKGF3YWl0IHRoaXMudmFsaWRhdGVEb2N0b3JFeGlzdHMoZGF0YS5kb2N0b3JJZCkpKSB7XG4gICAgICAgICAgICBlcnJvcnMucHVzaChgRG9jdG9yIHdpdGggSUQgJHtkYXRhLmRvY3RvcklkfSBkb2VzIG5vdCBleGlzdGApO1xuICAgICAgICAgIH1cbiAgICAgICAgICBicmVhaztcblxuICAgICAgICBjYXNlIENPTlNVTFRBVElPTl9TRVJWSUNFU19UQUJMRTpcbiAgICAgICAgICBpZiAoZGF0YS5kb2N0b3JJZCAmJiAhKGF3YWl0IHRoaXMudmFsaWRhdGVEb2N0b3JFeGlzdHMoZGF0YS5kb2N0b3JJZCkpKSB7XG4gICAgICAgICAgICBlcnJvcnMucHVzaChgRG9jdG9yIHdpdGggSUQgJHtkYXRhLmRvY3RvcklkfSBkb2VzIG5vdCBleGlzdGApO1xuICAgICAgICAgIH1cbiAgICAgICAgICBicmVhaztcblxuICAgICAgICBjYXNlIERPQ1RPUl9BVkFJTEFCSUxJVFlfVEFCTEU6XG4gICAgICAgICAgaWYgKGRhdGEuZG9jdG9ySWQgJiYgIShhd2FpdCB0aGlzLnZhbGlkYXRlRG9jdG9yRXhpc3RzKGRhdGEuZG9jdG9ySWQpKSkge1xuICAgICAgICAgICAgZXJyb3JzLnB1c2goYERvY3RvciB3aXRoIElEICR7ZGF0YS5kb2N0b3JJZH0gZG9lcyBub3QgZXhpc3RgKTtcbiAgICAgICAgICB9XG4gICAgICAgICAgYnJlYWs7XG5cbiAgICAgICAgZGVmYXVsdDpcbiAgICAgICAgICAvLyBObyBmb3JlaWduIGtleSB2YWxpZGF0aW9uIG5lZWRlZCBmb3IgYmFzaWMgaW5mbyB0YWJsZVxuICAgICAgICAgIGJyZWFrO1xuICAgICAgfVxuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBjb25zb2xlLmVycm9yKCdFcnJvciB2YWxpZGF0aW5nIGZvcmVpZ24ga2V5czonLCBlcnJvcik7XG4gICAgICBlcnJvcnMucHVzaCgnRmFpbGVkIHRvIHZhbGlkYXRlIGZvcmVpZ24ga2V5IGNvbnN0cmFpbnRzJyk7XG4gICAgfVxuXG4gICAgcmV0dXJuIHtcbiAgICAgIGlzVmFsaWQ6IGVycm9ycy5sZW5ndGggPT09IDAsXG4gICAgICBlcnJvcnNcbiAgICB9O1xuICB9XG5cbiAgLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PVxuICAvLyBEVVBMSUNBVEUgVkFMSURBVElPTlxuICAvLyA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09XG5cbiAgLyoqXG4gICAqIENoZWNrIGZvciBkdXBsaWNhdGUgZG9jdG9yIG5hbWVzIGluIHRoZSBzYW1lIGxvY2F0aW9uXG4gICAqL1xuICBhc3luYyBjaGVja0R1cGxpY2F0ZURvY3RvcihuYW1lOiBzdHJpbmcsIGxvY2F0aW9uOiBzdHJpbmcsIGV4Y2x1ZGVEb2N0b3JJZD86IHN0cmluZyk6IFByb21pc2U8Ym9vbGVhbj4ge1xuICAgIHRyeSB7XG4gICAgICAvLyBVc2UgbG9jYXRpb24taW5kZXggdG8gZmluZCBkb2N0b3JzIGluIHRoZSBzYW1lIGxvY2F0aW9uXG4gICAgICBjb25zdCByZXN1bHQgPSBhd2FpdCB0aGlzLmRvYy5zZW5kKG5ldyBRdWVyeUNvbW1hbmQoe1xuICAgICAgICBUYWJsZU5hbWU6IERPQ1RPUl9CQVNJQ19JTkZPX1RBQkxFLFxuICAgICAgICBJbmRleE5hbWU6IFwibG9jYXRpb24taW5kZXhcIixcbiAgICAgICAgS2V5Q29uZGl0aW9uRXhwcmVzc2lvbjogXCIjbG9jYXRpb24gPSA6bG9jYXRpb25cIixcbiAgICAgICAgRmlsdGVyRXhwcmVzc2lvbjogXCIjbmFtZSA9IDpuYW1lXCIgKyAoZXhjbHVkZURvY3RvcklkID8gXCIgQU5EIGRvY3RvcklkIDw+IDpleGNsdWRlSWRcIiA6IFwiXCIpLFxuICAgICAgICBFeHByZXNzaW9uQXR0cmlidXRlTmFtZXM6IHtcbiAgICAgICAgICBcIiNsb2NhdGlvblwiOiBcImxvY2F0aW9uXCIsXG4gICAgICAgICAgXCIjbmFtZVwiOiBcIm5hbWVcIlxuICAgICAgICB9LFxuICAgICAgICBFeHByZXNzaW9uQXR0cmlidXRlVmFsdWVzOiB7XG4gICAgICAgICAgXCI6bG9jYXRpb25cIjogbG9jYXRpb24sXG4gICAgICAgICAgXCI6bmFtZVwiOiBuYW1lLFxuICAgICAgICAgIC4uLihleGNsdWRlRG9jdG9ySWQgJiYgeyBcIjpleGNsdWRlSWRcIjogZXhjbHVkZURvY3RvcklkIH0pXG4gICAgICAgIH0sXG4gICAgICAgIFNlbGVjdDogXCJDT1VOVFwiXG4gICAgICB9KSk7XG4gICAgICBcbiAgICAgIHJldHVybiAocmVzdWx0LkNvdW50IHx8IDApID4gMDtcbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgY29uc29sZS5lcnJvcignRXJyb3IgY2hlY2tpbmcgZHVwbGljYXRlIGRvY3RvcjonLCBlcnJvcik7XG4gICAgICB0aHJvdyBuZXcgRXJyb3IoJ0ZhaWxlZCB0byBjaGVjayBmb3IgZHVwbGljYXRlIGRvY3RvcicpO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBDaGVja3MgaWYgYSBkb2N0b3IgcHJvZmlsZSBhbHJlYWR5IGV4aXN0c1xuICAgKi9cbiAgYXN5bmMgY2hlY2tEdXBsaWNhdGVQcm9maWxlKGRvY3RvcklkOiBzdHJpbmcpOiBQcm9taXNlPGJvb2xlYW4+IHtcbiAgICB0cnkge1xuICAgICAgY29uc3QgcmVzdWx0ID0gYXdhaXQgdGhpcy5kb2Muc2VuZChuZXcgR2V0Q29tbWFuZCh7XG4gICAgICAgIFRhYmxlTmFtZTogRE9DVE9SX1BST0ZJTEVfVEFCTEUsXG4gICAgICAgIEtleTogeyBkb2N0b3JJZCB9XG4gICAgICB9KSk7XG4gICAgICBcbiAgICAgIHJldHVybiAhIXJlc3VsdC5JdGVtO1xuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBjb25zb2xlLmVycm9yKCdFcnJvciBjaGVja2luZyBkdXBsaWNhdGUgcHJvZmlsZTonLCBlcnJvcik7XG4gICAgICByZXR1cm4gZmFsc2U7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIENoZWNrcyBpZiBhIGNvbnN1bHRhdGlvbiBzZXJ2aWNlIGFscmVhZHkgZXhpc3RzIGZvciBhIGRvY3RvclxuICAgKi9cbiAgYXN5bmMgY2hlY2tEdXBsaWNhdGVTZXJ2aWNlKGRvY3RvcklkOiBzdHJpbmcsIHNlcnZpY2VUeXBlOiBzdHJpbmcpOiBQcm9taXNlPGJvb2xlYW4+IHtcbiAgICB0cnkge1xuICAgICAgY29uc3Qgc2VydmljZUlkID0gYCR7ZG9jdG9ySWR9IyR7c2VydmljZVR5cGV9YDtcbiAgICAgIGNvbnN0IHJlc3VsdCA9IGF3YWl0IHRoaXMuZG9jLnNlbmQobmV3IEdldENvbW1hbmQoe1xuICAgICAgICBUYWJsZU5hbWU6IENPTlNVTFRBVElPTl9TRVJWSUNFU19UQUJMRSxcbiAgICAgICAgS2V5OiB7IHNlcnZpY2VJZCB9XG4gICAgICB9KSk7XG4gICAgICBcbiAgICAgIHJldHVybiAhIXJlc3VsdC5JdGVtO1xuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBjb25zb2xlLmVycm9yKCdFcnJvciBjaGVja2luZyBkdXBsaWNhdGUgc2VydmljZTonLCBlcnJvcik7XG4gICAgICByZXR1cm4gZmFsc2U7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIENoZWNrcyBpZiBhdmFpbGFiaWxpdHkgYWxyZWFkeSBleGlzdHMgZm9yIGEgZG9jdG9yXG4gICAqL1xuICBhc3luYyBjaGVja0R1cGxpY2F0ZUF2YWlsYWJpbGl0eShkb2N0b3JJZDogc3RyaW5nLCBpc1JlY3VycmluZzogYm9vbGVhbiwgc3BlY2lmaWNEYXRlPzogc3RyaW5nKTogUHJvbWlzZTxib29sZWFuPiB7XG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IGF2YWlsYWJpbGl0eUlkID0gaXNSZWN1cnJpbmcgXG4gICAgICAgID8gYCR7ZG9jdG9ySWR9I3JlY3VycmluZ2AgXG4gICAgICAgIDogYCR7ZG9jdG9ySWR9IyR7c3BlY2lmaWNEYXRlfWA7XG4gICAgICBcbiAgICAgIGNvbnN0IHJlc3VsdCA9IGF3YWl0IHRoaXMuZG9jLnNlbmQobmV3IEdldENvbW1hbmQoe1xuICAgICAgICBUYWJsZU5hbWU6IERPQ1RPUl9BVkFJTEFCSUxJVFlfVEFCTEUsXG4gICAgICAgIEtleTogeyBhdmFpbGFiaWxpdHlJZCB9XG4gICAgICB9KSk7XG4gICAgICBcbiAgICAgIHJldHVybiAhIXJlc3VsdC5JdGVtO1xuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBjb25zb2xlLmVycm9yKCdFcnJvciBjaGVja2luZyBkdXBsaWNhdGUgYXZhaWxhYmlsaXR5OicsIGVycm9yKTtcbiAgICAgIHJldHVybiBmYWxzZTtcbiAgICB9XG4gIH1cblxuICAvLyA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09XG4gIC8vIFJFRkVSRU5USUFMIElOVEVHUklUWSBWQUxJREFUSU9OXG4gIC8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cblxuICAvKipcbiAgICogQ29tcHJlaGVuc2l2ZSByZWZlcmVudGlhbCBpbnRlZ3JpdHkgY2hlY2sgZm9yIGRvY3RvciBkZWxldGlvblxuICAgKi9cbiAgYXN5bmMgdmFsaWRhdGVEb2N0b3JEZWxldGlvbihkb2N0b3JJZDogc3RyaW5nKTogUHJvbWlzZTxSZWZlcmVudGlhbEludGVncml0eVJlc3VsdD4ge1xuICAgIGNvbnN0IHJlbGF0ZWRUYWJsZXM6IHN0cmluZ1tdID0gW107XG4gICAgY29uc3QgcmVsYXRlZFJlY29yZHM6IFJlZmVyZW50aWFsSW50ZWdyaXR5UmVzdWx0WydyZWxhdGVkUmVjb3JkcyddID0gW107XG4gICAgXG4gICAgdHJ5IHtcbiAgICAgIC8vIENoZWNrIERvY3RvclByb2ZpbGUgdGFibGVcbiAgICAgIGNvbnN0IHByb2ZpbGVSZXN1bHQgPSBhd2FpdCB0aGlzLmRvYy5zZW5kKG5ldyBHZXRDb21tYW5kKHtcbiAgICAgICAgVGFibGVOYW1lOiBET0NUT1JfUFJPRklMRV9UQUJMRSxcbiAgICAgICAgS2V5OiB7IGRvY3RvcklkIH1cbiAgICAgIH0pKTtcbiAgICAgIFxuICAgICAgaWYgKHByb2ZpbGVSZXN1bHQuSXRlbSkge1xuICAgICAgICByZWxhdGVkVGFibGVzLnB1c2goXCJEb2N0b3JQcm9maWxlXCIpO1xuICAgICAgICByZWxhdGVkUmVjb3Jkcy5wdXNoKHtcbiAgICAgICAgICB0YWJsZU5hbWU6IFwiRG9jdG9yUHJvZmlsZVwiLFxuICAgICAgICAgIHJlY29yZENvdW50OiAxLFxuICAgICAgICAgIHJlY29yZElkczogW2RvY3RvcklkXVxuICAgICAgICB9KTtcbiAgICAgIH1cbiAgICAgIFxuICAgICAgLy8gQ2hlY2sgQ29uc3VsdGF0aW9uU2VydmljZXMgdGFibGVcbiAgICAgIGNvbnN0IHNlcnZpY2VzUmVzdWx0ID0gYXdhaXQgdGhpcy5kb2Muc2VuZChuZXcgUXVlcnlDb21tYW5kKHtcbiAgICAgICAgVGFibGVOYW1lOiBDT05TVUxUQVRJT05fU0VSVklDRVNfVEFCTEUsXG4gICAgICAgIEluZGV4TmFtZTogXCJkb2N0b3Itc2VydmljZXMtaW5kZXhcIixcbiAgICAgICAgS2V5Q29uZGl0aW9uRXhwcmVzc2lvbjogXCJkb2N0b3JJZCA9IDpkb2N0b3JJZFwiLFxuICAgICAgICBFeHByZXNzaW9uQXR0cmlidXRlVmFsdWVzOiB7IFwiOmRvY3RvcklkXCI6IGRvY3RvcklkIH1cbiAgICAgIH0pKTtcbiAgICAgIFxuICAgICAgaWYgKHNlcnZpY2VzUmVzdWx0Lkl0ZW1zICYmIHNlcnZpY2VzUmVzdWx0Lkl0ZW1zLmxlbmd0aCA+IDApIHtcbiAgICAgICAgcmVsYXRlZFRhYmxlcy5wdXNoKFwiQ29uc3VsdGF0aW9uU2VydmljZXNcIik7XG4gICAgICAgIHJlbGF0ZWRSZWNvcmRzLnB1c2goe1xuICAgICAgICAgIHRhYmxlTmFtZTogXCJDb25zdWx0YXRpb25TZXJ2aWNlc1wiLFxuICAgICAgICAgIHJlY29yZENvdW50OiBzZXJ2aWNlc1Jlc3VsdC5JdGVtcy5sZW5ndGgsXG4gICAgICAgICAgcmVjb3JkSWRzOiBzZXJ2aWNlc1Jlc3VsdC5JdGVtcy5tYXAoaXRlbSA9PiAoaXRlbSBhcyBhbnkpLnNlcnZpY2VJZClcbiAgICAgICAgfSk7XG4gICAgICB9XG4gICAgICBcbiAgICAgIC8vIENoZWNrIERvY3RvckF2YWlsYWJpbGl0eSB0YWJsZVxuICAgICAgY29uc3QgYXZhaWxhYmlsaXR5UmVzdWx0ID0gYXdhaXQgdGhpcy5kb2Muc2VuZChuZXcgUXVlcnlDb21tYW5kKHtcbiAgICAgICAgVGFibGVOYW1lOiBET0NUT1JfQVZBSUxBQklMSVRZX1RBQkxFLFxuICAgICAgICBJbmRleE5hbWU6IFwiZG9jdG9yLWF2YWlsYWJpbGl0eS1pbmRleFwiLFxuICAgICAgICBLZXlDb25kaXRpb25FeHByZXNzaW9uOiBcImRvY3RvcklkID0gOmRvY3RvcklkXCIsXG4gICAgICAgIEV4cHJlc3Npb25BdHRyaWJ1dGVWYWx1ZXM6IHsgXCI6ZG9jdG9ySWRcIjogZG9jdG9ySWQgfVxuICAgICAgfSkpO1xuICAgICAgXG4gICAgICBpZiAoYXZhaWxhYmlsaXR5UmVzdWx0Lkl0ZW1zICYmIGF2YWlsYWJpbGl0eVJlc3VsdC5JdGVtcy5sZW5ndGggPiAwKSB7XG4gICAgICAgIHJlbGF0ZWRUYWJsZXMucHVzaChcIkRvY3RvckF2YWlsYWJpbGl0eVwiKTtcbiAgICAgICAgcmVsYXRlZFJlY29yZHMucHVzaCh7XG4gICAgICAgICAgdGFibGVOYW1lOiBcIkRvY3RvckF2YWlsYWJpbGl0eVwiLFxuICAgICAgICAgIHJlY29yZENvdW50OiBhdmFpbGFiaWxpdHlSZXN1bHQuSXRlbXMubGVuZ3RoLFxuICAgICAgICAgIHJlY29yZElkczogYXZhaWxhYmlsaXR5UmVzdWx0Lkl0ZW1zLm1hcChpdGVtID0+IChpdGVtIGFzIGFueSkuYXZhaWxhYmlsaXR5SWQpXG4gICAgICAgIH0pO1xuICAgICAgfVxuICAgICAgXG4gICAgICByZXR1cm4ge1xuICAgICAgICBjYW5EZWxldGU6IHJlbGF0ZWRUYWJsZXMubGVuZ3RoID09PSAwLFxuICAgICAgICByZWxhdGVkVGFibGVzLFxuICAgICAgICByZWxhdGVkUmVjb3Jkc1xuICAgICAgfTtcbiAgICAgIFxuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBjb25zb2xlLmVycm9yKCdFcnJvciB2YWxpZGF0aW5nIGRvY3RvciBkZWxldGlvbjonLCBlcnJvcik7XG4gICAgICB0aHJvdyBuZXcgRXJyb3IoJ0ZhaWxlZCB0byB2YWxpZGF0ZSByZWZlcmVudGlhbCBpbnRlZ3JpdHknKTtcbiAgICB9XG4gIH1cblxuICAvLyA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09XG4gIC8vIENBU0NBREUgREVMRVRFIEZVTkNUSU9OQUxJVFlcbiAgLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PVxuXG4gIC8qKlxuICAgKiBQZXJmb3JtcyBjYXNjYWRlIGRlbGV0ZSBmb3IgYSBkb2N0b3IgYWNyb3NzIGFsbCByZWxhdGVkIHRhYmxlc1xuICAgKi9cbiAgYXN5bmMgY2FzY2FkZURlbGV0ZURvY3Rvcihkb2N0b3JJZDogc3RyaW5nKTogUHJvbWlzZTxDYXNjYWRlRGVsZXRlUmVzdWx0PiB7XG4gICAgY29uc3QgZGVsZXRlZFJlY29yZHM6IENhc2NhZGVEZWxldGVSZXN1bHRbJ2RlbGV0ZWRSZWNvcmRzJ10gPSBbXTtcbiAgICBjb25zdCBlcnJvcnM6IHN0cmluZ1tdID0gW107XG5cbiAgICB0cnkge1xuICAgICAgLy8gRmlyc3QsIGdldCBhbGwgcmVsYXRlZCByZWNvcmRzXG4gICAgICBjb25zdCBpbnRlZ3JpdHlDaGVjayA9IGF3YWl0IHRoaXMudmFsaWRhdGVEb2N0b3JEZWxldGlvbihkb2N0b3JJZCk7XG4gICAgICBcbiAgICAgIGlmIChpbnRlZ3JpdHlDaGVjay5yZWxhdGVkUmVjb3Jkcy5sZW5ndGggPT09IDApIHtcbiAgICAgICAgLy8gT25seSBkZWxldGUgdGhlIGJhc2ljIGluZm8gcmVjb3JkXG4gICAgICAgIGF3YWl0IHRoaXMuZG9jLnNlbmQobmV3IERlbGV0ZUNvbW1hbmQoe1xuICAgICAgICAgIFRhYmxlTmFtZTogRE9DVE9SX0JBU0lDX0lORk9fVEFCTEUsXG4gICAgICAgICAgS2V5OiB7IGRvY3RvcklkIH1cbiAgICAgICAgfSkpO1xuICAgICAgICBcbiAgICAgICAgZGVsZXRlZFJlY29yZHMucHVzaCh7XG4gICAgICAgICAgdGFibGVOYW1lOiBcIkRvY3RvckJhc2ljSW5mb1wiLFxuICAgICAgICAgIHJlY29yZENvdW50OiAxLFxuICAgICAgICAgIHJlY29yZElkczogW2RvY3RvcklkXVxuICAgICAgICB9KTtcbiAgICAgICAgXG4gICAgICAgIHJldHVybiB7IHN1Y2Nlc3M6IHRydWUsIGRlbGV0ZWRSZWNvcmRzIH07XG4gICAgICB9XG5cbiAgICAgIC8vIFByZXBhcmUgdHJhbnNhY3Rpb24gaXRlbXMgZm9yIGF0b21pYyBkZWxldGlvblxuICAgICAgY29uc3QgdHJhbnNhY3Rpb25JdGVtczogVHJhbnNhY3RXcml0ZUNvbW1hbmRJbnB1dFsnVHJhbnNhY3RJdGVtcyddID0gW107XG5cbiAgICAgIC8vIEFkZCBiYXNpYyBpbmZvIGRlbGV0aW9uXG4gICAgICB0cmFuc2FjdGlvbkl0ZW1zLnB1c2goe1xuICAgICAgICBEZWxldGU6IHtcbiAgICAgICAgICBUYWJsZU5hbWU6IERPQ1RPUl9CQVNJQ19JTkZPX1RBQkxFLFxuICAgICAgICAgIEtleTogeyBkb2N0b3JJZCB9XG4gICAgICAgIH1cbiAgICAgIH0pO1xuXG4gICAgICAvLyBQcm9jZXNzIGVhY2ggcmVsYXRlZCB0YWJsZVxuICAgICAgZm9yIChjb25zdCByZWxhdGVkUmVjb3JkIG9mIGludGVncml0eUNoZWNrLnJlbGF0ZWRSZWNvcmRzKSB7XG4gICAgICAgIHN3aXRjaCAocmVsYXRlZFJlY29yZC50YWJsZU5hbWUpIHtcbiAgICAgICAgICBjYXNlIFwiRG9jdG9yUHJvZmlsZVwiOlxuICAgICAgICAgICAgdHJhbnNhY3Rpb25JdGVtcy5wdXNoKHtcbiAgICAgICAgICAgICAgRGVsZXRlOiB7XG4gICAgICAgICAgICAgICAgVGFibGVOYW1lOiBET0NUT1JfUFJPRklMRV9UQUJMRSxcbiAgICAgICAgICAgICAgICBLZXk6IHsgZG9jdG9ySWQgfVxuICAgICAgICAgICAgICB9XG4gICAgICAgICAgICB9KTtcbiAgICAgICAgICAgIGJyZWFrO1xuXG4gICAgICAgICAgY2FzZSBcIkNvbnN1bHRhdGlvblNlcnZpY2VzXCI6XG4gICAgICAgICAgICAvLyBEZWxldGUgZWFjaCBzZXJ2aWNlIHJlY29yZFxuICAgICAgICAgICAgZm9yIChjb25zdCBzZXJ2aWNlSWQgb2YgcmVsYXRlZFJlY29yZC5yZWNvcmRJZHMgfHwgW10pIHtcbiAgICAgICAgICAgICAgdHJhbnNhY3Rpb25JdGVtcy5wdXNoKHtcbiAgICAgICAgICAgICAgICBEZWxldGU6IHtcbiAgICAgICAgICAgICAgICAgIFRhYmxlTmFtZTogQ09OU1VMVEFUSU9OX1NFUlZJQ0VTX1RBQkxFLFxuICAgICAgICAgICAgICAgICAgS2V5OiB7IHNlcnZpY2VJZCB9XG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgICB9KTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgICAgIGJyZWFrO1xuXG4gICAgICAgICAgY2FzZSBcIkRvY3RvckF2YWlsYWJpbGl0eVwiOlxuICAgICAgICAgICAgLy8gRGVsZXRlIGVhY2ggYXZhaWxhYmlsaXR5IHJlY29yZFxuICAgICAgICAgICAgZm9yIChjb25zdCBhdmFpbGFiaWxpdHlJZCBvZiByZWxhdGVkUmVjb3JkLnJlY29yZElkcyB8fCBbXSkge1xuICAgICAgICAgICAgICB0cmFuc2FjdGlvbkl0ZW1zLnB1c2goe1xuICAgICAgICAgICAgICAgIERlbGV0ZToge1xuICAgICAgICAgICAgICAgICAgVGFibGVOYW1lOiBET0NUT1JfQVZBSUxBQklMSVRZX1RBQkxFLFxuICAgICAgICAgICAgICAgICAgS2V5OiB7IGF2YWlsYWJpbGl0eUlkIH1cbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgIH0pO1xuICAgICAgICAgICAgfVxuICAgICAgICAgICAgYnJlYWs7XG4gICAgICAgIH1cbiAgICAgIH1cblxuICAgICAgLy8gRXhlY3V0ZSB0cmFuc2FjdGlvbiAoRHluYW1vREIgc3VwcG9ydHMgdXAgdG8gMjUgaXRlbXMgcGVyIHRyYW5zYWN0aW9uKVxuICAgICAgaWYgKHRyYW5zYWN0aW9uSXRlbXMubGVuZ3RoID4gMjUpIHtcbiAgICAgICAgZXJyb3JzLnB1c2goJ1RvbyBtYW55IHJlbGF0ZWQgcmVjb3JkcyBmb3IgYXRvbWljIHRyYW5zYWN0aW9uLiBDb25zaWRlciBiYXRjaCBkZWxldGlvbi4nKTtcbiAgICAgICAgcmV0dXJuIHsgc3VjY2VzczogZmFsc2UsIGRlbGV0ZWRSZWNvcmRzLCBlcnJvcnMgfTtcbiAgICAgIH1cblxuICAgICAgYXdhaXQgdGhpcy5kb2Muc2VuZChuZXcgVHJhbnNhY3RXcml0ZUNvbW1hbmQoe1xuICAgICAgICBUcmFuc2FjdEl0ZW1zOiB0cmFuc2FjdGlvbkl0ZW1zXG4gICAgICB9KSk7XG5cbiAgICAgIC8vIEJ1aWxkIHN1Y2Nlc3MgcmVzcG9uc2VcbiAgICAgIGRlbGV0ZWRSZWNvcmRzLnB1c2goe1xuICAgICAgICB0YWJsZU5hbWU6IFwiRG9jdG9yQmFzaWNJbmZvXCIsXG4gICAgICAgIHJlY29yZENvdW50OiAxLFxuICAgICAgICByZWNvcmRJZHM6IFtkb2N0b3JJZF1cbiAgICAgIH0pO1xuXG4gICAgICBkZWxldGVkUmVjb3Jkcy5wdXNoKC4uLmludGVncml0eUNoZWNrLnJlbGF0ZWRSZWNvcmRzLm1hcChyZWNvcmQgPT4gKHtcbiAgICAgICAgLi4ucmVjb3JkLFxuICAgICAgICByZWNvcmRJZHM6IHJlY29yZC5yZWNvcmRJZHMgfHwgW11cbiAgICAgIH0pKSk7XG5cbiAgICAgIHJldHVybiB7IHN1Y2Nlc3M6IHRydWUsIGRlbGV0ZWRSZWNvcmRzIH07XG5cbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgY29uc29sZS5lcnJvcignRXJyb3IgcGVyZm9ybWluZyBjYXNjYWRlIGRlbGV0ZTonLCBlcnJvcik7XG4gICAgICBlcnJvcnMucHVzaChgRmFpbGVkIHRvIGNhc2NhZGUgZGVsZXRlIGRvY3RvcjogJHtlcnJvcn1gKTtcbiAgICAgIHJldHVybiB7IHN1Y2Nlc3M6IGZhbHNlLCBkZWxldGVkUmVjb3JkcywgZXJyb3JzIH07XG4gICAgfVxuICB9XG5cbiAgLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PVxuICAvLyBEQVRBIENPTlNJU1RFTkNZIFZBTElEQVRJT05cbiAgLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PVxuXG4gIC8qKlxuICAgKiBWYWxpZGF0ZXMgZGF0YSBjb25zaXN0ZW5jeSBhY3Jvc3MgYWxsIGRvY3Rvci1yZWxhdGVkIHRhYmxlc1xuICAgKi9cbiAgYXN5bmMgdmFsaWRhdGVEYXRhQ29uc2lzdGVuY3koZG9jdG9ySWQ6IHN0cmluZyk6IFByb21pc2U8VmFsaWRhdGlvblJlc3VsdD4ge1xuICAgIGNvbnN0IGVycm9yczogc3RyaW5nW10gPSBbXTtcblxuICAgIHRyeSB7XG4gICAgICAvLyBDaGVjayBpZiBiYXNpYyBpbmZvIGV4aXN0c1xuICAgICAgY29uc3QgYmFzaWNJbmZvRXhpc3RzID0gYXdhaXQgdGhpcy52YWxpZGF0ZURvY3RvckV4aXN0cyhkb2N0b3JJZCk7XG4gICAgICBpZiAoIWJhc2ljSW5mb0V4aXN0cykge1xuICAgICAgICBlcnJvcnMucHVzaChgRG9jdG9yIGJhc2ljIGluZm8gbm90IGZvdW5kIGZvciBJRDogJHtkb2N0b3JJZH1gKTtcbiAgICAgICAgcmV0dXJuIHsgaXNWYWxpZDogZmFsc2UsIGVycm9ycyB9O1xuICAgICAgfVxuXG4gICAgICAvLyBDaGVjayBwcm9maWxlIGNvbnNpc3RlbmN5XG4gICAgICBjb25zdCBwcm9maWxlUmVzdWx0ID0gYXdhaXQgdGhpcy5kb2Muc2VuZChuZXcgR2V0Q29tbWFuZCh7XG4gICAgICAgIFRhYmxlTmFtZTogRE9DVE9SX1BST0ZJTEVfVEFCTEUsXG4gICAgICAgIEtleTogeyBkb2N0b3JJZCB9XG4gICAgICB9KSk7XG5cbiAgICAgIGlmIChwcm9maWxlUmVzdWx0Lkl0ZW0pIHtcbiAgICAgICAgY29uc3QgcHJvZmlsZSA9IHByb2ZpbGVSZXN1bHQuSXRlbSBhcyBhbnk7XG4gICAgICAgIGlmIChwcm9maWxlLmRvY3RvcklkICE9PSBkb2N0b3JJZCkge1xuICAgICAgICAgIGVycm9ycy5wdXNoKGBQcm9maWxlIGRvY3RvcklkIG1pc21hdGNoOiBleHBlY3RlZCAke2RvY3RvcklkfSwgZ290ICR7cHJvZmlsZS5kb2N0b3JJZH1gKTtcbiAgICAgICAgfVxuICAgICAgfVxuXG4gICAgICAvLyBDaGVjayBzZXJ2aWNlcyBjb25zaXN0ZW5jeVxuICAgICAgY29uc3Qgc2VydmljZXNSZXN1bHQgPSBhd2FpdCB0aGlzLmRvYy5zZW5kKG5ldyBRdWVyeUNvbW1hbmQoe1xuICAgICAgICBUYWJsZU5hbWU6IENPTlNVTFRBVElPTl9TRVJWSUNFU19UQUJMRSxcbiAgICAgICAgSW5kZXhOYW1lOiBcImRvY3Rvci1zZXJ2aWNlcy1pbmRleFwiLFxuICAgICAgICBLZXlDb25kaXRpb25FeHByZXNzaW9uOiBcImRvY3RvcklkID0gOmRvY3RvcklkXCIsXG4gICAgICAgIEV4cHJlc3Npb25BdHRyaWJ1dGVWYWx1ZXM6IHsgXCI6ZG9jdG9ySWRcIjogZG9jdG9ySWQgfVxuICAgICAgfSkpO1xuXG4gICAgICBpZiAoc2VydmljZXNSZXN1bHQuSXRlbXMpIHtcbiAgICAgICAgZm9yIChjb25zdCBzZXJ2aWNlIG9mIHNlcnZpY2VzUmVzdWx0Lkl0ZW1zKSB7XG4gICAgICAgICAgY29uc3Qgc2VydmljZURhdGEgPSBzZXJ2aWNlIGFzIGFueTtcbiAgICAgICAgICBpZiAoc2VydmljZURhdGEuZG9jdG9ySWQgIT09IGRvY3RvcklkKSB7XG4gICAgICAgICAgICBlcnJvcnMucHVzaChgU2VydmljZSBkb2N0b3JJZCBtaXNtYXRjaDogZXhwZWN0ZWQgJHtkb2N0b3JJZH0sIGdvdCAke3NlcnZpY2VEYXRhLmRvY3RvcklkfWApO1xuICAgICAgICAgIH1cbiAgICAgICAgICBcbiAgICAgICAgICAvLyBWYWxpZGF0ZSBzZXJ2aWNlSWQgZm9ybWF0XG4gICAgICAgICAgY29uc3QgZXhwZWN0ZWRTZXJ2aWNlSWQgPSBgJHtkb2N0b3JJZH0jJHtzZXJ2aWNlRGF0YS50eXBlfWA7XG4gICAgICAgICAgaWYgKHNlcnZpY2VEYXRhLnNlcnZpY2VJZCAhPT0gZXhwZWN0ZWRTZXJ2aWNlSWQpIHtcbiAgICAgICAgICAgIGVycm9ycy5wdXNoKGBTZXJ2aWNlIElEIGZvcm1hdCBlcnJvcjogZXhwZWN0ZWQgJHtleHBlY3RlZFNlcnZpY2VJZH0sIGdvdCAke3NlcnZpY2VEYXRhLnNlcnZpY2VJZH1gKTtcbiAgICAgICAgICB9XG4gICAgICAgIH1cbiAgICAgIH1cblxuICAgICAgLy8gQ2hlY2sgYXZhaWxhYmlsaXR5IGNvbnNpc3RlbmN5XG4gICAgICBjb25zdCBhdmFpbGFiaWxpdHlSZXN1bHQgPSBhd2FpdCB0aGlzLmRvYy5zZW5kKG5ldyBRdWVyeUNvbW1hbmQoe1xuICAgICAgICBUYWJsZU5hbWU6IERPQ1RPUl9BVkFJTEFCSUxJVFlfVEFCTEUsXG4gICAgICAgIEluZGV4TmFtZTogXCJkb2N0b3ItYXZhaWxhYmlsaXR5LWluZGV4XCIsXG4gICAgICAgIEtleUNvbmRpdGlvbkV4cHJlc3Npb246IFwiZG9jdG9ySWQgPSA6ZG9jdG9ySWRcIixcbiAgICAgICAgRXhwcmVzc2lvbkF0dHJpYnV0ZVZhbHVlczogeyBcIjpkb2N0b3JJZFwiOiBkb2N0b3JJZCB9XG4gICAgICB9KSk7XG5cbiAgICAgIGlmIChhdmFpbGFiaWxpdHlSZXN1bHQuSXRlbXMpIHtcbiAgICAgICAgZm9yIChjb25zdCBhdmFpbGFiaWxpdHkgb2YgYXZhaWxhYmlsaXR5UmVzdWx0Lkl0ZW1zKSB7XG4gICAgICAgICAgY29uc3QgYXZhaWxhYmlsaXR5RGF0YSA9IGF2YWlsYWJpbGl0eSBhcyBhbnk7XG4gICAgICAgICAgaWYgKGF2YWlsYWJpbGl0eURhdGEuZG9jdG9ySWQgIT09IGRvY3RvcklkKSB7XG4gICAgICAgICAgICBlcnJvcnMucHVzaChgQXZhaWxhYmlsaXR5IGRvY3RvcklkIG1pc21hdGNoOiBleHBlY3RlZCAke2RvY3RvcklkfSwgZ290ICR7YXZhaWxhYmlsaXR5RGF0YS5kb2N0b3JJZH1gKTtcbiAgICAgICAgICB9XG4gICAgICAgIH1cbiAgICAgIH1cblxuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBjb25zb2xlLmVycm9yKCdFcnJvciB2YWxpZGF0aW5nIGRhdGEgY29uc2lzdGVuY3k6JywgZXJyb3IpO1xuICAgICAgZXJyb3JzLnB1c2goYEZhaWxlZCB0byB2YWxpZGF0ZSBkYXRhIGNvbnNpc3RlbmN5OiAke2Vycm9yfWApO1xuICAgIH1cblxuICAgIHJldHVybiB7XG4gICAgICBpc1ZhbGlkOiBlcnJvcnMubGVuZ3RoID09PSAwLFxuICAgICAgZXJyb3JzXG4gICAgfTtcbiAgfVxuXG4gIC8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cbiAgLy8gVVRJTElUWSBNRVRIT0RTXG4gIC8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cblxuICAvKipcbiAgICogR2V0cyBhbGwgdGFibGUgbmFtZXMgbWFuYWdlZCBieSB0aGlzIHNlcnZpY2VcbiAgICovXG4gIGdldE1hbmFnZWRUYWJsZXMoKTogc3RyaW5nW10ge1xuICAgIHJldHVybiBbXG4gICAgICBET0NUT1JfQkFTSUNfSU5GT19UQUJMRSxcbiAgICAgIERPQ1RPUl9QUk9GSUxFX1RBQkxFLFxuICAgICAgQ09OU1VMVEFUSU9OX1NFUlZJQ0VTX1RBQkxFLFxuICAgICAgRE9DVE9SX0FWQUlMQUJJTElUWV9UQUJMRVxuICAgIF07XG4gIH1cblxuICAvKipcbiAgICogQ2hlY2tzIGlmIGEgdGFibGUgaXMgbWFuYWdlZCBieSB0aGlzIHNlcnZpY2VcbiAgICovXG4gIGlzTWFuYWdlZFRhYmxlKHRhYmxlTmFtZTogc3RyaW5nKTogYm9vbGVhbiB7XG4gICAgcmV0dXJuIHRoaXMuZ2V0TWFuYWdlZFRhYmxlcygpLmluY2x1ZGVzKHRhYmxlTmFtZSk7XG4gIH1cbn0iXX0=