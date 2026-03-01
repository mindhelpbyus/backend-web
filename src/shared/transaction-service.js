"use strict";
/**
 * Transaction Service for Doctor Schema Refactor
 *
 * This service provides atomic multi-table operations and transaction management
 * for doctor-related data. It ensures data consistency across normalized tables
 * and provides rollback mechanisms for failed operations.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.TransactionService = void 0;
const lib_dynamodb_1 = require("@aws-sdk/lib-dynamodb");
const client_dynamodb_1 = require("@aws-sdk/client-dynamodb");
const lib_dynamodb_2 = require("@aws-sdk/lib-dynamodb");
const uuid_1 = require("uuid");
const data_integrity_service_1 = require("./data-integrity-service");
// Table name constants
const DOCTOR_BASIC_INFO_TABLE = process.env.DOCTOR_BASIC_INFO_TABLE || "DoctorBasicInfoTable";
const DOCTOR_PROFILE_TABLE = process.env.DOCTOR_PROFILE_TABLE || "DoctorProfileTable";
const CONSULTATION_SERVICES_TABLE = process.env.CONSULTATION_SERVICES_TABLE || "ConsultationServicesTable";
const DOCTOR_AVAILABILITY_TABLE = process.env.DOCTOR_AVAILABILITY_TABLE || "DoctorAvailabilityTable";
class TransactionService {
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
        this.integrityService = new data_integrity_service_1.DataIntegrityService(this.doc);
    }
    // ============================================================================
    // ATOMIC DOCTOR CREATION
    // ============================================================================
    /**
     * Creates a complete doctor profile atomically across all tables
     */
    async createCompleteDoctor(doctorData) {
        const operationId = (0, uuid_1.v4)();
        const doctorId = doctorData.doctorId || (0, uuid_1.v4)();
        const now = new Date().toISOString();
        try {
            // Validate input data
            const validationResult = await this.validateCompleteDoctorData(doctorData);
            if (!validationResult.isValid) {
                return {
                    success: false,
                    errors: validationResult.errors
                };
            }
            // Check for duplicates
            const duplicateCheck = await this.integrityService.checkDuplicateDoctor(doctorData.name, doctorData.location);
            if (duplicateCheck) {
                return {
                    success: false,
                    errors: [`Doctor with name "${doctorData.name}" already exists in location "${doctorData.location}"`]
                };
            }
            // Prepare transaction items
            const transactionItems = [];
            // 1. Basic Info
            const basicInfo = {
                doctorId,
                name: doctorData.name,
                title: doctorData.title,
                location: doctorData.location,
                rating: doctorData.rating,
                yearsExperience: doctorData.yearsExperience,
                imagePath: doctorData.imagePath,
                createdAt: now,
                isActive: true
            };
            transactionItems.push({
                Put: {
                    TableName: DOCTOR_BASIC_INFO_TABLE,
                    Item: basicInfo,
                    ConditionExpression: "attribute_not_exists(doctorId)"
                }
            });
            // 2. Profile (if provided)
            if (doctorData.educationalQualification && doctorData.specialties && doctorData.bio) {
                const profile = {
                    doctorId,
                    educationalQualification: doctorData.educationalQualification,
                    specialties: doctorData.specialties,
                    bio: doctorData.bio,
                    profileImagePath: doctorData.profileImagePath || doctorData.imagePath,
                    reviews: doctorData.reviews || [],
                    createdAt: now
                };
                transactionItems.push({
                    Put: {
                        TableName: DOCTOR_PROFILE_TABLE,
                        Item: profile,
                        ConditionExpression: "attribute_not_exists(doctorId)"
                    }
                });
            }
            // 3. Consultation Services (if provided)
            if (doctorData.consultationServices && doctorData.consultationServices.length > 0) {
                for (const service of doctorData.consultationServices) {
                    const serviceId = `${doctorId}#${service.type}`;
                    const consultationService = {
                        serviceId,
                        doctorId,
                        type: service.type,
                        pricePerHour: service.pricePerHour,
                        isEnabled: service.isEnabled !== false,
                        iconPath: service.iconPath,
                        displayName: service.displayName,
                        description: service.description,
                        duration: service.duration,
                        createdAt: now
                    };
                    transactionItems.push({
                        Put: {
                            TableName: CONSULTATION_SERVICES_TABLE,
                            Item: consultationService,
                            ConditionExpression: "attribute_not_exists(serviceId)"
                        }
                    });
                }
            }
            // 4. Availability (if provided)
            if (doctorData.availability) {
                const availabilityId = doctorData.availability.isRecurring
                    ? `${doctorId}#recurring`
                    : `${doctorId}#${doctorData.availability.specificDate}`;
                const availability = {
                    availabilityId,
                    doctorId,
                    availableDays: doctorData.availability.availableDays,
                    workStartTime: doctorData.availability.workStartTime,
                    workEndTime: doctorData.availability.workEndTime,
                    timeSlots: doctorData.availability.timeSlots || [],
                    timezone: doctorData.availability.timezone,
                    isRecurring: doctorData.availability.isRecurring,
                    specificDate: doctorData.availability.specificDate,
                    createdAt: now
                };
                transactionItems.push({
                    Put: {
                        TableName: DOCTOR_AVAILABILITY_TABLE,
                        Item: availability,
                        ConditionExpression: "attribute_not_exists(availabilityId)"
                    }
                });
            }
            // Execute transaction
            await this.doc.send(new lib_dynamodb_1.TransactWriteCommand({
                TransactItems: transactionItems
            }));
            return {
                success: true,
                doctorId
            };
        }
        catch (error) {
            console.error('Error creating complete doctor:', error);
            // Handle specific DynamoDB errors
            if (error.name === 'TransactionCanceledException') {
                const cancellationReasons = error.CancellationReasons || [];
                const errors = cancellationReasons
                    .filter((reason) => reason.Code !== 'None')
                    .map((reason) => `${reason.Code}: ${reason.Message || 'Transaction condition failed'}`);
                return {
                    success: false,
                    errors: errors.length > 0 ? errors : ['Transaction was cancelled due to condition failures']
                };
            }
            return {
                success: false,
                errors: [`Failed to create complete doctor: ${error.message}`]
            };
        }
    }
    // ============================================================================
    // ATOMIC DOCTOR UPDATE
    // ============================================================================
    /**
     * Updates doctor data atomically across multiple tables
     */
    async updateDoctorAtomic(doctorId, updates) {
        const operationId = (0, uuid_1.v4)();
        const now = new Date().toISOString();
        const affectedTables = [];
        try {
            // Validate doctor exists
            const doctorExists = await this.integrityService.validateDoctorExists(doctorId);
            if (!doctorExists) {
                return {
                    success: false,
                    affectedTables: [],
                    operationId,
                    errors: [`Doctor with ID ${doctorId} does not exist`]
                };
            }
            // Get current data for rollback purposes
            const currentData = await this.getCurrentDoctorData(doctorId);
            const transactionItems = [];
            // 1. Update Basic Info
            if (updates.basicInfo && Object.keys(updates.basicInfo).length > 0) {
                const updateExpressions = [];
                const expressionAttributeNames = {};
                const expressionAttributeValues = {};
                let attrIndex = 0;
                for (const [key, value] of Object.entries(updates.basicInfo)) {
                    if (value !== undefined && key !== 'doctorId' && key !== 'createdAt') {
                        attrIndex++;
                        const nameKey = `#attr${attrIndex}`;
                        const valueKey = `:val${attrIndex}`;
                        updateExpressions.push(`${nameKey} = ${valueKey}`);
                        expressionAttributeNames[nameKey] = key;
                        expressionAttributeValues[valueKey] = value;
                    }
                }
                if (updateExpressions.length > 0) {
                    // Add updatedAt
                    attrIndex++;
                    updateExpressions.push(`#attr${attrIndex} = :val${attrIndex}`);
                    expressionAttributeNames[`#attr${attrIndex}`] = 'updatedAt';
                    expressionAttributeValues[`:val${attrIndex}`] = now;
                    transactionItems.push({
                        Update: {
                            TableName: DOCTOR_BASIC_INFO_TABLE,
                            Key: { doctorId },
                            UpdateExpression: `SET ${updateExpressions.join(', ')}`,
                            ExpressionAttributeNames: expressionAttributeNames,
                            ExpressionAttributeValues: expressionAttributeValues,
                            ConditionExpression: "attribute_exists(doctorId)"
                        }
                    });
                    affectedTables.push(DOCTOR_BASIC_INFO_TABLE);
                }
            }
            // 2. Update Profile
            if (updates.profile && Object.keys(updates.profile).length > 0) {
                const updateExpressions = [];
                const expressionAttributeNames = {};
                const expressionAttributeValues = {};
                let attrIndex = 0;
                for (const [key, value] of Object.entries(updates.profile)) {
                    if (value !== undefined && key !== 'doctorId' && key !== 'createdAt') {
                        attrIndex++;
                        const nameKey = `#attr${attrIndex}`;
                        const valueKey = `:val${attrIndex}`;
                        updateExpressions.push(`${nameKey} = ${valueKey}`);
                        expressionAttributeNames[nameKey] = key;
                        expressionAttributeValues[valueKey] = value;
                    }
                }
                if (updateExpressions.length > 0) {
                    // Add updatedAt
                    attrIndex++;
                    updateExpressions.push(`#attr${attrIndex} = :val${attrIndex}`);
                    expressionAttributeNames[`#attr${attrIndex}`] = 'updatedAt';
                    expressionAttributeValues[`:val${attrIndex}`] = now;
                    transactionItems.push({
                        Update: {
                            TableName: DOCTOR_PROFILE_TABLE,
                            Key: { doctorId },
                            UpdateExpression: `SET ${updateExpressions.join(', ')}`,
                            ExpressionAttributeNames: expressionAttributeNames,
                            ExpressionAttributeValues: expressionAttributeValues,
                            ConditionExpression: "attribute_exists(doctorId)"
                        }
                    });
                    affectedTables.push(DOCTOR_PROFILE_TABLE);
                }
            }
            // Execute transaction if there are items
            if (transactionItems.length > 0) {
                await this.doc.send(new lib_dynamodb_1.TransactWriteCommand({
                    TransactItems: transactionItems
                }));
            }
            return {
                success: true,
                affectedTables,
                operationId
            };
        }
        catch (error) {
            console.error('Error updating doctor atomically:', error);
            return {
                success: false,
                affectedTables,
                operationId,
                errors: [`Failed to update doctor atomically: ${error.message}`]
            };
        }
    }
    // ============================================================================
    // ROLLBACK MECHANISMS
    // ============================================================================
    /**
     * Creates rollback data for a given operation
     */
    async createRollbackData(doctorId, operationType) {
        const operationId = (0, uuid_1.v4)();
        const timestamp = new Date().toISOString();
        const operations = [];
        try {
            // Get current data from all tables
            const currentData = await this.getCurrentDoctorData(doctorId);
            if (currentData.basicInfo) {
                operations.push({
                    tableName: DOCTOR_BASIC_INFO_TABLE,
                    operation: 'PUT',
                    key: { doctorId },
                    previousData: currentData.basicInfo
                });
            }
            if (currentData.profile) {
                operations.push({
                    tableName: DOCTOR_PROFILE_TABLE,
                    operation: 'PUT',
                    key: { doctorId },
                    previousData: currentData.profile
                });
            }
            if (currentData.services) {
                for (const service of currentData.services) {
                    operations.push({
                        tableName: CONSULTATION_SERVICES_TABLE,
                        operation: 'PUT',
                        key: { serviceId: service.serviceId },
                        previousData: service
                    });
                }
            }
            if (currentData.availability) {
                for (const availability of currentData.availability) {
                    operations.push({
                        tableName: DOCTOR_AVAILABILITY_TABLE,
                        operation: 'PUT',
                        key: { availabilityId: availability.availabilityId },
                        previousData: availability
                    });
                }
            }
        }
        catch (error) {
            console.error('Error creating rollback data:', error);
        }
        return {
            operationId,
            timestamp,
            operations
        };
    }
    /**
     * Executes rollback using previously saved rollback data
     */
    async executeRollback(rollbackData) {
        try {
            const transactionItems = [];
            for (const operation of rollbackData.operations) {
                switch (operation.operation) {
                    case 'PUT':
                        if (operation.previousData) {
                            transactionItems.push({
                                Put: {
                                    TableName: operation.tableName,
                                    Item: operation.previousData
                                }
                            });
                        }
                        else {
                            // If no previous data, delete the record
                            transactionItems.push({
                                Delete: {
                                    TableName: operation.tableName,
                                    Key: operation.key
                                }
                            });
                        }
                        break;
                    case 'DELETE':
                        if (operation.previousData) {
                            transactionItems.push({
                                Put: {
                                    TableName: operation.tableName,
                                    Item: operation.previousData
                                }
                            });
                        }
                        break;
                }
            }
            if (transactionItems.length > 0) {
                await this.doc.send(new lib_dynamodb_1.TransactWriteCommand({
                    TransactItems: transactionItems
                }));
            }
            return {
                success: true,
                affectedTables: rollbackData.operations.map(op => op.tableName),
                operationId: rollbackData.operationId
            };
        }
        catch (error) {
            console.error('Error executing rollback:', error);
            return {
                success: false,
                affectedTables: [],
                operationId: rollbackData.operationId,
                errors: [`Failed to execute rollback: ${error.message}`]
            };
        }
    }
    // ============================================================================
    // UTILITY METHODS
    // ============================================================================
    /**
     * Gets current doctor data from all tables
     */
    async getCurrentDoctorData(doctorId) {
        const result = {};
        try {
            // Get basic info
            const basicInfoResult = await this.doc.send(new lib_dynamodb_1.GetCommand({
                TableName: DOCTOR_BASIC_INFO_TABLE,
                Key: { doctorId }
            }));
            if (basicInfoResult.Item) {
                result.basicInfo = basicInfoResult.Item;
            }
            // Get profile
            const profileResult = await this.doc.send(new lib_dynamodb_1.GetCommand({
                TableName: DOCTOR_PROFILE_TABLE,
                Key: { doctorId }
            }));
            if (profileResult.Item) {
                result.profile = profileResult.Item;
            }
            // Get services
            const servicesResult = await this.doc.send(new lib_dynamodb_1.TransactGetCommand({
                TransactItems: [
                    {
                        Get: {
                            TableName: CONSULTATION_SERVICES_TABLE,
                            Key: { serviceId: `${doctorId}#video` }
                        }
                    },
                    {
                        Get: {
                            TableName: CONSULTATION_SERVICES_TABLE,
                            Key: { serviceId: `${doctorId}#chat` }
                        }
                    },
                    {
                        Get: {
                            TableName: CONSULTATION_SERVICES_TABLE,
                            Key: { serviceId: `${doctorId}#phone` }
                        }
                    },
                    {
                        Get: {
                            TableName: CONSULTATION_SERVICES_TABLE,
                            Key: { serviceId: `${doctorId}#in-person` }
                        }
                    }
                ]
            }));
            if (servicesResult.Responses) {
                result.services = servicesResult.Responses
                    .map(response => response.Item)
                    .filter(item => item !== undefined);
            }
            // Get availability
            const availabilityResult = await this.doc.send(new lib_dynamodb_1.TransactGetCommand({
                TransactItems: [
                    {
                        Get: {
                            TableName: DOCTOR_AVAILABILITY_TABLE,
                            Key: { availabilityId: `${doctorId}#recurring` }
                        }
                    }
                ]
            }));
            if (availabilityResult.Responses) {
                result.availability = availabilityResult.Responses
                    .map(response => response.Item)
                    .filter(item => item !== undefined);
            }
        }
        catch (error) {
            console.error('Error getting current doctor data:', error);
        }
        return result;
    }
    /**
     * Validates complete doctor data before transaction
     */
    async validateCompleteDoctorData(doctorData) {
        const errors = [];
        // Basic validation
        if (!doctorData.name || doctorData.name.trim().length === 0) {
            errors.push('Doctor name is required');
        }
        if (!doctorData.title || doctorData.title.trim().length === 0) {
            errors.push('Doctor title is required');
        }
        if (!doctorData.location || doctorData.location.trim().length === 0) {
            errors.push('Doctor location is required');
        }
        if (doctorData.rating < 0 || doctorData.rating > 5) {
            errors.push('Doctor rating must be between 0 and 5');
        }
        if (doctorData.yearsExperience < 0) {
            errors.push('Years of experience cannot be negative');
        }
        // Validate consultation services if provided
        if (doctorData.consultationServices) {
            for (const service of doctorData.consultationServices) {
                if (!['video', 'chat', 'phone', 'in-person'].includes(service.type)) {
                    errors.push(`Invalid consultation service type: ${service.type}`);
                }
                if (service.pricePerHour < 0) {
                    errors.push(`Price per hour cannot be negative for service: ${service.type}`);
                }
            }
        }
        return {
            isValid: errors.length === 0,
            errors
        };
    }
}
exports.TransactionService = TransactionService;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoidHJhbnNhY3Rpb24tc2VydmljZS5qcyIsInNvdXJjZVJvb3QiOiIiLCJzb3VyY2VzIjpbInRyYW5zYWN0aW9uLXNlcnZpY2UudHMiXSwibmFtZXMiOltdLCJtYXBwaW5ncyI6IjtBQUFBOzs7Ozs7R0FNRzs7O0FBRUgsd0RBUytCO0FBQy9CLDhEQUEwRDtBQUMxRCx3REFBK0Q7QUFDL0QsK0JBQW9DO0FBUXBDLHFFQUFnRTtBQUVoRSx1QkFBdUI7QUFDdkIsTUFBTSx1QkFBdUIsR0FBRyxPQUFPLENBQUMsR0FBRyxDQUFDLHVCQUF1QixJQUFJLHNCQUFzQixDQUFDO0FBQzlGLE1BQU0sb0JBQW9CLEdBQUcsT0FBTyxDQUFDLEdBQUcsQ0FBQyxvQkFBb0IsSUFBSSxvQkFBb0IsQ0FBQztBQUN0RixNQUFNLDJCQUEyQixHQUFHLE9BQU8sQ0FBQyxHQUFHLENBQUMsMkJBQTJCLElBQUksMkJBQTJCLENBQUM7QUFDM0csTUFBTSx5QkFBeUIsR0FBRyxPQUFPLENBQUMsR0FBRyxDQUFDLHlCQUF5QixJQUFJLHlCQUF5QixDQUFDO0FBMkJyRyxNQUFhLGtCQUFrQjtJQUk3QixZQUFZLFlBQXFDO1FBQy9DLElBQUksWUFBWSxFQUFFLENBQUM7WUFDakIsSUFBSSxDQUFDLEdBQUcsR0FBRyxZQUFZLENBQUM7UUFDMUIsQ0FBQzthQUFNLENBQUM7WUFDTix3QkFBd0I7WUFDeEIsTUFBTSxNQUFNLEdBQUcsSUFBSSxnQ0FBYyxDQUFDO2dCQUNoQyxNQUFNLEVBQUUsT0FBTyxDQUFDLEdBQUcsQ0FBQyxVQUFVLElBQUksV0FBVztnQkFDN0MsR0FBRyxDQUFDLE9BQU8sQ0FBQyxHQUFHLENBQUMsaUJBQWlCLElBQUk7b0JBQ25DLFFBQVEsRUFBRSxPQUFPLENBQUMsR0FBRyxDQUFDLGlCQUFpQjtpQkFDeEMsQ0FBQzthQUNILENBQUMsQ0FBQztZQUNILElBQUksQ0FBQyxHQUFHLEdBQUcscUNBQXNCLENBQUMsSUFBSSxDQUFDLE1BQU0sQ0FBQyxDQUFDO1FBQ2pELENBQUM7UUFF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LENBQUMsWUFBWSxHQUFHLENBQUMsRUFBRSxDQUFDO29CQUM3QixNQUFNLENBQUMsSUFBSSxDQUFDLGtEQUFrRCxPQUFPLENBQUMsSUFBSSxFQUFFLENBQUMsQ0FBQztnQkFDaEYsQ0FBQztZQUNILENBQUM7UUFDSCxDQUFDO1FBRUQsT0FBTztZQUNMLE9BQU8sRUFBRSxNQUFNLENBQUMsTUFBTSxLQUFLLENBQUM7WUFDNUIsTUFBTTtTQUNQLENBQUM7SUFDSixDQUFDO0NBQ0Y7QUFobUJELGdEQWdtQkMiLCJzb3VyY2VzQ29udGVudCI6WyIvKipcbiAqIFRyYW5zYWN0aW9uIFNlcnZpY2UgZm9yIERvY3RvciBTY2hlbWEgUmVmYWN0b3JcbiAqIFxuICogVGhpcyBzZXJ2aWNlIHByb3ZpZGVzIGF0b21pYyBtdWx0aS10YWJsZSBvcGVyYXRpb25zIGFuZCB0cmFuc2FjdGlvbiBtYW5hZ2VtZW50XG4gKiBmb3IgZG9jdG9yLXJlbGF0ZWQgZGF0YS4gSXQgZW5zdXJlcyBkYXRhIGNvbnNpc3RlbmN5IGFjcm9zcyBub3JtYWxpemVkIHRhYmxlc1xuICogYW5kIHByb3ZpZGVzIHJvbGxiYWNrIG1lY2hhbmlzbXMgZm9yIGZhaWxlZCBvcGVyYXRpb25zLlxuICovXG5cbmltcG9ydCB7IFxuICBUcmFuc2FjdFdyaXRlQ29tbWFuZCxcbiAgVHJhbnNhY3RXcml0ZUNvbW1hbmRJbnB1dCxcbiAgVHJhbnNhY3RHZXRDb21tYW5kLFxuICBUcmFuc2FjdEdldENvbW1hbmRJbnB1dCxcbiAgR2V0Q29tbWFuZCxcbiAgUHV0Q29tbWFuZCxcbiAgVXBkYXRlQ29tbWFuZCxcbiAgRGVsZXRlQ29tbWFuZFxufSBmcm9tIFwiQGF3cy1zZGsvbGliLWR5bmFtb2RiXCI7XG5pbXBvcnQgeyBEeW5hbW9EQkNsaWVudCB9IGZyb20gXCJAYXdzLXNkay9jbGllbnQtZHluYW1vZGJcIjtcbmltcG9ydCB7IER5bmFtb0RCRG9jdW1lbnRDbGllbnQgfSBmcm9tIFwiQGF3cy1zZGsvbGliLWR5bmFtb2RiXCI7XG5pbXBvcnQgeyB2NCBhcyB1dWlkdjQgfSBmcm9tIFwidXVpZFwiO1xuaW1wb3J0IHsgXG4gIERvY3RvckJhc2ljSW5mbyxcbiAgRG9jdG9yUHJvZmlsZSxcbiAgQ29uc3VsdGF0aW9uU2VydmljZSxcbiAgRG9jdG9yQXZhaWxhYmlsaXR5LFxuICBDb21wbGV0ZURvY3RvclByb2ZpbGVcbn0gZnJvbSBcIi4vZG9jdG9yLXNjaGVtYXNcIjtcbmltcG9ydCB7IERhdGFJbnRlZ3JpdHlTZXJ2aWNlIH0gZnJvbSBcIi4vZGF0YS1pbnRlZ3JpdHktc2VydmljZVwiO1xuXG4vLyBUYWJsZSBuYW1lIGNvbnN0YW50c1xuY29uc3QgRE9DVE9SX0JBU0lDX0lORk9fVEFCTEUgPSBwcm9jZXNzLmVudi5ET0NUT1JfQkFTSUNfSU5GT19UQUJMRSB8fCBcIkRvY3RvckJhc2ljSW5mb1RhYmxlXCI7XG5jb25zdCBET0NUT1JfUFJPRklMRV9UQUJMRSA9IHByb2Nlc3MuZW52LkRPQ1RPUl9QUk9GSUxFX1RBQkxFIHx8IFwiRG9jdG9yUHJvZmlsZVRhYmxlXCI7XG5jb25zdCBDT05TVUxUQVRJT05fU0VSVklDRVNfVEFCTEUgPSBwcm9jZXNzLmVudi5DT05TVUxUQVRJT05fU0VSVklDRVNfVEFCTEUgfHwgXCJDb25zdWx0YXRpb25TZXJ2aWNlc1RhYmxlXCI7XG5jb25zdCBET0NUT1JfQVZBSUxBQklMSVRZX1RBQkxFID0gcHJvY2Vzcy5lbnYuRE9DVE9SX0FWQUlMQUJJTElUWV9UQUJMRSB8fCBcIkRvY3RvckF2YWlsYWJpbGl0eVRhYmxlXCI7XG5cbmV4cG9ydCBpbnRlcmZhY2UgVHJhbnNhY3Rpb25SZXN1bHQge1xuICBzdWNjZXNzOiBib29sZWFuO1xuICBkb2N0b3JJZD86IHN0cmluZztcbiAgZXJyb3JzPzogc3RyaW5nW107XG4gIHJvbGxiYWNrRGF0YT86IGFueTtcbn1cblxuZXhwb3J0IGludGVyZmFjZSBBdG9taWNPcGVyYXRpb25SZXN1bHQge1xuICBzdWNjZXNzOiBib29sZWFuO1xuICBhZmZlY3RlZFRhYmxlczogc3RyaW5nW107XG4gIG9wZXJhdGlvbklkOiBzdHJpbmc7XG4gIGVycm9ycz86IHN0cmluZ1tdO1xufVxuXG5leHBvcnQgaW50ZXJmYWNlIFJvbGxiYWNrRGF0YSB7XG4gIG9wZXJhdGlvbklkOiBzdHJpbmc7XG4gIHRpbWVzdGFtcDogc3RyaW5nO1xuICBvcGVyYXRpb25zOiB7XG4gICAgdGFibGVOYW1lOiBzdHJpbmc7XG4gICAgb3BlcmF0aW9uOiAnUFVUJyB8ICdVUERBVEUnIHwgJ0RFTEVURSc7XG4gICAga2V5OiBhbnk7XG4gICAgcHJldmlvdXNEYXRhPzogYW55O1xuICB9W107XG59XG5cbmV4cG9ydCBjbGFzcyBUcmFuc2FjdGlvblNlcnZpY2Uge1xuICBwcml2YXRlIGRvYzogRHluYW1vREJEb2N1bWVudENsaWVudDtcbiAgcHJpdmF0ZSBpbnRlZ3JpdHlTZXJ2aWNlOiBEYXRhSW50ZWdyaXR5U2VydmljZTtcblxuICBjb25zdHJ1Y3RvcihkeW5hbW9DbGllbnQ/OiBEeW5hbW9EQkRvY3VtZW50Q2xpZW50KSB7XG4gICAgaWYgKGR5bmFtb0NsaWVudCkge1xuICAgICAgdGhpcy5kb2MgPSBkeW5hbW9DbGllbnQ7XG4gICAgfSBlbHNlIHtcbiAgICAgIC8vIENyZWF0ZSBkZWZhdWx0IGNsaWVudFxuICAgICAgY29uc3QgY2xpZW50ID0gbmV3IER5bmFtb0RCQ2xpZW50KHtcbiAgICAgICAgcmVnaW9uOiBwcm9jZXNzLmVudi5BV1NfUkVHSU9OIHx8ICd1cy1lYXN0LTEnLFxuICAgICAgICAuLi4ocHJvY2Vzcy5lbnYuRFlOQU1PREJfRU5EUE9JTlQgJiYge1xuICAgICAgICAgIGVuZHBvaW50OiBwcm9jZXNzLmVudi5EWU5BTU9EQl9FTkRQT0lOVFxuICAgICAgICB9KVxuICAgICAgfSk7XG4gICAgICB0aGlzLmRvYyA9IER5bmFtb0RCRG9jdW1lbnRDbGllbnQuZnJvbShjbGllbnQpO1xuICAgIH1cbiAgICBcbiAgICB0aGlzLmludGVncml0eVNlcnZpY2UgPSBuZXcgRGF0YUludGVncml0eVNlcnZpY2UodGhpcy5kb2MpO1xuICB9XG5cbiAgLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PVxuICAvLyBBVE9NSUMgRE9DVE9SIENSRUFUSU9OXG4gIC8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cblxuICAvKipcbiAgICogQ3JlYXRlcyBhIGNvbXBsZXRlIGRvY3RvciBwcm9maWxlIGF0b21pY2FsbHkgYWNyb3NzIGFsbCB0YWJsZXNcbiAgICovXG4gIGFzeW5jIGNyZWF0ZUNvbXBsZXRlRG9jdG9yKGRvY3RvckRhdGE6IENvbXBsZXRlRG9jdG9yUHJvZmlsZSk6IFByb21pc2U8VHJhbnNhY3Rpb25SZXN1bHQ+IHtcbiAgICBjb25zdCBvcGVyYXRpb25JZCA9IHV1aWR2NCgpO1xuICAgIGNvbnN0IGRvY3RvcklkID0gZG9jdG9yRGF0YS5kb2N0b3JJZCB8fCB1dWlkdjQoKTtcbiAgICBjb25zdCBub3cgPSBuZXcgRGF0ZSgpLnRvSVNPU3RyaW5nKCk7XG5cbiAgICB0cnkge1xuICAgICAgLy8gVmFsaWRhdGUgaW5wdXQgZGF0YVxuICAgICAgY29uc3QgdmFsaWRhdGlvblJlc3VsdCA9IGF3YWl0IHRoaXMudmFsaWRhdGVDb21wbGV0ZURvY3RvckRhdGEoZG9jdG9yRGF0YSk7XG4gICAgICBpZiAoIXZhbGlkYXRpb25SZXN1bHQuaXNWYWxpZCkge1xuICAgICAgICByZXR1cm4ge1xuICAgICAgICAgIHN1Y2Nlc3M6IGZhbHNlLFxuICAgICAgICAgIGVycm9yczogdmFsaWRhdGlvblJlc3VsdC5lcnJvcnNcbiAgICAgICAgfTtcbiAgICAgIH1cblxuICAgICAgLy8gQ2hlY2sgZm9yIGR1cGxpY2F0ZXNcbiAgICAgIGNvbnN0IGR1cGxpY2F0ZUNoZWNrID0gYXdhaXQgdGhpcy5pbnRlZ3JpdHlTZXJ2aWNlLmNoZWNrRHVwbGljYXRlRG9jdG9yKFxuICAgICAgICBkb2N0b3JEYXRhLm5hbWUsIFxuICAgICAgICBkb2N0b3JEYXRhLmxvY2F0aW9uXG4gICAgICApO1xuICAgICAgXG4gICAgICBpZiAoZHVwbGljYXRlQ2hlY2spIHtcbiAgICAgICAgcmV0dXJuIHtcbiAgICAgICAgICBzdWNjZXNzOiBmYWxzZSxcbiAgICAgICAgICBlcnJvcnM6IFtgRG9jdG9yIHdpdGggbmFtZSBcIiR7ZG9jdG9yRGF0YS5uYW1lfVwiIGFscmVhZHkgZXhpc3RzIGluIGxvY2F0aW9uIFwiJHtkb2N0b3JEYXRhLmxvY2F0aW9ufVwiYF1cbiAgICAgICAgfTtcbiAgICAgIH1cblxuICAgICAgLy8gUHJlcGFyZSB0cmFuc2FjdGlvbiBpdGVtc1xuICAgICAgY29uc3QgdHJhbnNhY3Rpb25JdGVtczogVHJhbnNhY3RXcml0ZUNvbW1hbmRJbnB1dFsnVHJhbnNhY3RJdGVtcyddID0gW107XG5cbiAgICAgIC8vIDEuIEJhc2ljIEluZm9cbiAgICAgIGNvbnN0IGJhc2ljSW5mbzogRG9jdG9yQmFzaWNJbmZvID0ge1xuICAgICAgICBkb2N0b3JJZCxcbiAgICAgICAgbmFtZTogZG9jdG9yRGF0YS5uYW1lLFxuICAgICAgICB0aXRsZTogZG9jdG9yRGF0YS50aXRsZSxcbiAgICAgICAgbG9jYXRpb246IGRvY3RvckRhdGEubG9jYXRpb24sXG4gICAgICAgIHJhdGluZzogZG9jdG9yRGF0YS5yYXRpbmcsXG4gICAgICAgIHllYXJzRXhwZXJpZW5jZTogZG9jdG9yRGF0YS55ZWFyc0V4cGVyaWVuY2UsXG4gICAgICAgIGltYWdlUGF0aDogZG9jdG9yRGF0YS5pbWFnZVBhdGgsXG4gICAgICAgIGNyZWF0ZWRBdDogbm93LFxuICAgICAgICBpc0FjdGl2ZTogdHJ1ZVxuICAgICAgfTtcblxuICAgICAgdHJhbnNhY3Rpb25JdGVtcy5wdXNoKHtcbiAgICAgICAgUHV0OiB7XG4gICAgICAgICAgVGFibGVOYW1lOiBET0NUT1JfQkFTSUNfSU5GT19UQUJMRSxcbiAgICAgICAgICBJdGVtOiBiYXNpY0luZm8sXG4gICAgICAgICAgQ29uZGl0aW9uRXhwcmVzc2lvbjogXCJhdHRyaWJ1dGVfbm90X2V4aXN0cyhkb2N0b3JJZClcIlxuICAgICAgICB9XG4gICAgICB9KTtcblxuICAgICAgLy8gMi4gUHJvZmlsZSAoaWYgcHJvdmlkZWQpXG4gICAgICBpZiAoZG9jdG9yRGF0YS5lZHVjYXRpb25hbFF1YWxpZmljYXRpb24gJiYgZG9jdG9yRGF0YS5zcGVjaWFsdGllcyAmJiBkb2N0b3JEYXRhLmJpbykge1xuICAgICAgICBjb25zdCBwcm9maWxlOiBEb2N0b3JQcm9maWxlID0ge1xuICAgICAgICAgIGRvY3RvcklkLFxuICAgICAgICAgIGVkdWNhdGlvbmFsUXVhbGlmaWNhdGlvbjogZG9jdG9yRGF0YS5lZHVjYXRpb25hbFF1YWxpZmljYXRpb24sXG4gICAgICAgICAgc3BlY2lhbHRpZXM6IGRvY3RvckRhdGEuc3BlY2lhbHRpZXMsXG4gICAgICAgICAgYmlvOiBkb2N0b3JEYXRhLmJpbyxcbiAgICAgICAgICBwcm9maWxlSW1hZ2VQYXRoOiBkb2N0b3JEYXRhLnByb2ZpbGVJbWFnZVBhdGggfHwgZG9jdG9yRGF0YS5pbWFnZVBhdGgsXG4gICAgICAgICAgcmV2aWV3czogZG9jdG9yRGF0YS5yZXZpZXdzIHx8IFtdLFxuICAgICAgICAgIGNyZWF0ZWRBdDogbm93XG4gICAgICAgIH07XG5cbiAgICAgICAgdHJhbnNhY3Rpb25JdGVtcy5wdXNoKHtcbiAgICAgICAgICBQdXQ6IHtcbiAgICAgICAgICAgIFRhYmxlTmFtZTogRE9DVE9SX1BST0ZJTEVfVEFCTEUsXG4gICAgICAgICAgICBJdGVtOiBwcm9maWxlLFxuICAgICAgICAgICAgQ29uZGl0aW9uRXhwcmVzc2lvbjogXCJhdHRyaWJ1dGVfbm90X2V4aXN0cyhkb2N0b3JJZClcIlxuICAgICAgICAgIH1cbiAgICAgICAgfSk7XG4gICAgICB9XG5cbiAgICAgIC8vIDMuIENvbnN1bHRhdGlvbiBTZXJ2aWNlcyAoaWYgcHJvdmlkZWQpXG4gICAgICBpZiAoZG9jdG9yRGF0YS5jb25zdWx0YXRpb25TZXJ2aWNlcyAmJiBkb2N0b3JEYXRhLmNvbnN1bHRhdGlvblNlcnZpY2VzLmxlbmd0aCA+IDApIHtcbiAgICAgICAgZm9yIChjb25zdCBzZXJ2aWNlIG9mIGRvY3RvckRhdGEuY29uc3VsdGF0aW9uU2VydmljZXMpIHtcbiAgICAgICAgICBjb25zdCBzZXJ2aWNlSWQgPSBgJHtkb2N0b3JJZH0jJHtzZXJ2aWNlLnR5cGV9YDtcbiAgICAgICAgICBjb25zdCBjb25zdWx0YXRpb25TZXJ2aWNlOiBDb25zdWx0YXRpb25TZXJ2aWNlID0ge1xuICAgICAgICAgICAgc2VydmljZUlkLFxuICAgICAgICAgICAgZG9jdG9ySWQsXG4gICAgICAgICAgICB0eXBlOiBzZXJ2aWNlLnR5cGUsXG4gICAgICAgICAgICBwcmljZVBlckhvdXI6IHNlcnZpY2UucHJpY2VQZXJIb3VyLFxuICAgICAgICAgICAgaXNFbmFibGVkOiBzZXJ2aWNlLmlzRW5hYmxlZCAhPT0gZmFsc2UsXG4gICAgICAgICAgICBpY29uUGF0aDogc2VydmljZS5pY29uUGF0aCxcbiAgICAgICAgICAgIGRpc3BsYXlOYW1lOiBzZXJ2aWNlLmRpc3BsYXlOYW1lLFxuICAgICAgICAgICAgZGVzY3JpcHRpb246IHNlcnZpY2UuZGVzY3JpcHRpb24sXG4gICAgICAgICAgICBkdXJhdGlvbjogc2VydmljZS5kdXJhdGlvbixcbiAgICAgICAgICAgIGNyZWF0ZWRBdDogbm93XG4gICAgICAgICAgfTtcblxuICAgICAgICAgIHRyYW5zYWN0aW9uSXRlbXMucHVzaCh7XG4gICAgICAgICAgICBQdXQ6IHtcbiAgICAgICAgICAgICAgVGFibGVOYW1lOiBDT05TVUxUQVRJT05fU0VSVklDRVNfVEFCTEUsXG4gICAgICAgICAgICAgIEl0ZW06IGNvbnN1bHRhdGlvblNlcnZpY2UsXG4gICAgICAgICAgICAgIENvbmRpdGlvbkV4cHJlc3Npb246IFwiYXR0cmlidXRlX25vdF9leGlzdHMoc2VydmljZUlkKVwiXG4gICAgICAgICAgICB9XG4gICAgICAgICAgfSk7XG4gICAgICAgIH1cbiAgICAgIH1cblxuICAgICAgLy8gNC4gQXZhaWxhYmlsaXR5IChpZiBwcm92aWRlZClcbiAgICAgIGlmIChkb2N0b3JEYXRhLmF2YWlsYWJpbGl0eSkge1xuICAgICAgICBjb25zdCBhdmFpbGFiaWxpdHlJZCA9IGRvY3RvckRhdGEuYXZhaWxhYmlsaXR5LmlzUmVjdXJyaW5nIFxuICAgICAgICAgID8gYCR7ZG9jdG9ySWR9I3JlY3VycmluZ2AgXG4gICAgICAgICAgOiBgJHtkb2N0b3JJZH0jJHtkb2N0b3JEYXRhLmF2YWlsYWJpbGl0eS5zcGVjaWZpY0RhdGV9YDtcblxuICAgICAgICBjb25zdCBhdmFpbGFiaWxpdHk6IERvY3RvckF2YWlsYWJpbGl0eSA9IHtcbiAgICAgICAgICBhdmFpbGFiaWxpdHlJZCxcbiAgICAgICAgICBkb2N0b3JJZCxcbiAgICAgICAgICBhdmFpbGFibGVEYXlzOiBkb2N0b3JEYXRhLmF2YWlsYWJpbGl0eS5hdmFpbGFibGVEYXlzLFxuICAgICAgICAgIHdvcmtTdGFydFRpbWU6IGRvY3RvckRhdGEuYXZhaWxhYmlsaXR5LndvcmtTdGFydFRpbWUsXG4gICAgICAgICAgd29ya0VuZFRpbWU6IGRvY3RvckRhdGEuYXZhaWxhYmlsaXR5LndvcmtFbmRUaW1lLFxuICAgICAgICAgIHRpbWVTbG90czogZG9jdG9yRGF0YS5hdmFpbGFiaWxpdHkudGltZVNsb3RzIHx8IFtdLFxuICAgICAgICAgIHRpbWV6b25lOiBkb2N0b3JEYXRhLmF2YWlsYWJpbGl0eS50aW1lem9uZSxcbiAgICAgICAgICBpc1JlY3VycmluZzogZG9jdG9yRGF0YS5hdmFpbGFiaWxpdHkuaXNSZWN1cnJpbmcsXG4gICAgICAgICAgc3BlY2lmaWNEYXRlOiBkb2N0b3JEYXRhLmF2YWlsYWJpbGl0eS5zcGVjaWZpY0RhdGUsXG4gICAgICAgICAgY3JlYXRlZEF0OiBub3dcbiAgICAgICAgfTtcblxuICAgICAgICB0cmFuc2FjdGlvbkl0ZW1zLnB1c2goe1xuICAgICAgICAgIFB1dDoge1xuICAgICAgICAgICAgVGFibGVOYW1lOiBET0NUT1JfQVZBSUxBQklMSVRZX1RBQkxFLFxuICAgICAgICAgICAgSXRlbTogYXZhaWxhYmlsaXR5LFxuICAgICAgICAgICAgQ29uZGl0aW9uRXhwcmVzc2lvbjogXCJhdHRyaWJ1dGVfbm90X2V4aXN0cyhhdmFpbGFiaWxpdHlJZClcIlxuICAgICAgICAgIH1cbiAgICAgICAgfSk7XG4gICAgICB9XG5cbiAgICAgIC8vIEV4ZWN1dGUgdHJhbnNhY3Rpb25cbiAgICAgIGF3YWl0IHRoaXMuZG9jLnNlbmQobmV3IFRyYW5zYWN0V3JpdGVDb21tYW5kKHtcbiAgICAgICAgVHJhbnNhY3RJdGVtczogdHJhbnNhY3Rpb25JdGVtc1xuICAgICAgfSkpO1xuXG4gICAgICByZXR1cm4ge1xuICAgICAgICBzdWNjZXNzOiB0cnVlLFxuICAgICAgICBkb2N0b3JJZFxuICAgICAgfTtcblxuICAgIH0gY2F0Y2ggKGVycm9yOiBhbnkpIHtcbiAgICAgIGNvbnNvbGUuZXJyb3IoJ0Vycm9yIGNyZWF0aW5nIGNvbXBsZXRlIGRvY3RvcjonLCBlcnJvcik7XG4gICAgICBcbiAgICAgIC8vIEhhbmRsZSBzcGVjaWZpYyBEeW5hbW9EQiBlcnJvcnNcbiAgICAgIGlmIChlcnJvci5uYW1lID09PSAnVHJhbnNhY3Rpb25DYW5jZWxlZEV4Y2VwdGlvbicpIHtcbiAgICAgICAgY29uc3QgY2FuY2VsbGF0aW9uUmVhc29ucyA9IGVycm9yLkNhbmNlbGxhdGlvblJlYXNvbnMgfHwgW107XG4gICAgICAgIGNvbnN0IGVycm9ycyA9IGNhbmNlbGxhdGlvblJlYXNvbnNcbiAgICAgICAgICAuZmlsdGVyKChyZWFzb246IGFueSkgPT4gcmVhc29uLkNvZGUgIT09ICdOb25lJylcbiAgICAgICAgICAubWFwKChyZWFzb246IGFueSkgPT4gYCR7cmVhc29uLkNvZGV9OiAke3JlYXNvbi5NZXNzYWdlIHx8ICdUcmFuc2FjdGlvbiBjb25kaXRpb24gZmFpbGVkJ31gKTtcbiAgICAgICAgXG4gICAgICAgIHJldHVybiB7XG4gICAgICAgICAgc3VjY2VzczogZmFsc2UsXG4gICAgICAgICAgZXJyb3JzOiBlcnJvcnMubGVuZ3RoID4gMCA/IGVycm9ycyA6IFsnVHJhbnNhY3Rpb24gd2FzIGNhbmNlbGxlZCBkdWUgdG8gY29uZGl0aW9uIGZhaWx1cmVzJ11cbiAgICAgICAgfTtcbiAgICAgIH1cblxuICAgICAgcmV0dXJuIHtcbiAgICAgICAgc3VjY2VzczogZmFsc2UsXG4gICAgICAgIGVycm9yczogW2BGYWlsZWQgdG8gY3JlYXRlIGNvbXBsZXRlIGRvY3RvcjogJHtlcnJvci5tZXNzYWdlfWBdXG4gICAgICB9O1xuICAgIH1cbiAgfVxuXG4gIC8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cbiAgLy8gQVRPTUlDIERPQ1RPUiBVUERBVEVcbiAgLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PVxuXG4gIC8qKlxuICAgKiBVcGRhdGVzIGRvY3RvciBkYXRhIGF0b21pY2FsbHkgYWNyb3NzIG11bHRpcGxlIHRhYmxlc1xuICAgKi9cbiAgYXN5bmMgdXBkYXRlRG9jdG9yQXRvbWljKFxuICAgIGRvY3RvcklkOiBzdHJpbmcsIFxuICAgIHVwZGF0ZXM6IHtcbiAgICAgIGJhc2ljSW5mbz86IFBhcnRpYWw8RG9jdG9yQmFzaWNJbmZvPjtcbiAgICAgIHByb2ZpbGU/OiBQYXJ0aWFsPERvY3RvclByb2ZpbGU+O1xuICAgICAgc2VydmljZXM/OiBDb25zdWx0YXRpb25TZXJ2aWNlW107XG4gICAgICBhdmFpbGFiaWxpdHk/OiBEb2N0b3JBdmFpbGFiaWxpdHk7XG4gICAgfVxuICApOiBQcm9taXNlPEF0b21pY09wZXJhdGlvblJlc3VsdD4ge1xuICAgIGNvbnN0IG9wZXJhdGlvbklkID0gdXVpZHY0KCk7XG4gICAgY29uc3Qgbm93ID0gbmV3IERhdGUoKS50b0lTT1N0cmluZygpO1xuICAgIGNvbnN0IGFmZmVjdGVkVGFibGVzOiBzdHJpbmdbXSA9IFtdO1xuXG4gICAgdHJ5IHtcbiAgICAgIC8vIFZhbGlkYXRlIGRvY3RvciBleGlzdHNcbiAgICAgIGNvbnN0IGRvY3RvckV4aXN0cyA9IGF3YWl0IHRoaXMuaW50ZWdyaXR5U2VydmljZS52YWxpZGF0ZURvY3RvckV4aXN0cyhkb2N0b3JJZCk7XG4gICAgICBpZiAoIWRvY3RvckV4aXN0cykge1xuICAgICAgICByZXR1cm4ge1xuICAgICAgICAgIHN1Y2Nlc3M6IGZhbHNlLFxuICAgICAgICAgIGFmZmVjdGVkVGFibGVzOiBbXSxcbiAgICAgICAgICBvcGVyYXRpb25JZCxcbiAgICAgICAgICBlcnJvcnM6IFtgRG9jdG9yIHdpdGggSUQgJHtkb2N0b3JJZH0gZG9lcyBub3QgZXhpc3RgXVxuICAgICAgICB9O1xuICAgICAgfVxuXG4gICAgICAvLyBHZXQgY3VycmVudCBkYXRhIGZvciByb2xsYmFjayBwdXJwb3Nlc1xuICAgICAgY29uc3QgY3VycmVudERhdGEgPSBhd2FpdCB0aGlzLmdldEN1cnJlbnREb2N0b3JEYXRhKGRvY3RvcklkKTtcbiAgICAgIFxuICAgICAgY29uc3QgdHJhbnNhY3Rpb25JdGVtczogVHJhbnNhY3RXcml0ZUNvbW1hbmRJbnB1dFsnVHJhbnNhY3RJdGVtcyddID0gW107XG5cbiAgICAgIC8vIDEuIFVwZGF0ZSBCYXNpYyBJbmZvXG4gICAgICBpZiAodXBkYXRlcy5iYXNpY0luZm8gJiYgT2JqZWN0LmtleXModXBkYXRlcy5iYXNpY0luZm8pLmxlbmd0aCA+IDApIHtcbiAgICAgICAgY29uc3QgdXBkYXRlRXhwcmVzc2lvbnM6IHN0cmluZ1tdID0gW107XG4gICAgICAgIGNvbnN0IGV4cHJlc3Npb25BdHRyaWJ1dGVOYW1lczogYW55ID0ge307XG4gICAgICAgIGNvbnN0IGV4cHJlc3Npb25BdHRyaWJ1dGVWYWx1ZXM6IGFueSA9IHt9O1xuICAgICAgICBcbiAgICAgICAgbGV0IGF0dHJJbmRleCA9IDA7XG4gICAgICAgIGZvciAoY29uc3QgW2tleSwgdmFsdWVdIG9mIE9iamVjdC5lbnRyaWVzKHVwZGF0ZXMuYmFzaWNJbmZvKSkge1xuICAgICAgICAgIGlmICh2YWx1ZSAhPT0gdW5kZWZpbmVkICYmIGtleSAhPT0gJ2RvY3RvcklkJyAmJiBrZXkgIT09ICdjcmVhdGVkQXQnKSB7XG4gICAgICAgICAgICBhdHRySW5kZXgrKztcbiAgICAgICAgICAgIGNvbnN0IG5hbWVLZXkgPSBgI2F0dHIke2F0dHJJbmRleH1gO1xuICAgICAgICAgICAgY29uc3QgdmFsdWVLZXkgPSBgOnZhbCR7YXR0ckluZGV4fWA7XG4gICAgICAgICAgICBcbiAgICAgICAgICAgIHVwZGF0ZUV4cHJlc3Npb25zLnB1c2goYCR7bmFtZUtleX0gPSAke3ZhbHVlS2V5fWApO1xuICAgICAgICAgICAgZXhwcmVzc2lvbkF0dHJpYnV0ZU5hbWVzW25hbWVLZXldID0ga2V5O1xuICAgICAgICAgICAgZXhwcmVzc2lvbkF0dHJpYnV0ZVZhbHVlc1t2YWx1ZUtleV0gPSB2YWx1ZTtcbiAgICAgICAgICB9XG4gICAgICAgIH1cblxuICAgICAgICBpZiAodXBkYXRlRXhwcmVzc2lvbnMubGVuZ3RoID4gMCkge1xuICAgICAgICAgIC8vIEFkZCB1cGRhdGVkQXRcbiAgICAgICAgICBhdHRySW5kZXgrKztcbiAgICAgICAgICB1cGRhdGVFeHByZXNzaW9ucy5wdXNoKGAjYXR0ciR7YXR0ckluZGV4fSA9IDp2YWwke2F0dHJJbmRleH1gKTtcbiAgICAgICAgICBleHByZXNzaW9uQXR0cmlidXRlTmFtZXNbYCNhdHRyJHthdHRySW5kZXh9YF0gPSAndXBkYXRlZEF0JztcbiAgICAgICAgICBleHByZXNzaW9uQXR0cmlidXRlVmFsdWVzW2A6dmFsJHthdHRySW5kZXh9YF0gPSBub3c7XG5cbiAgICAgICAgICB0cmFuc2FjdGlvbkl0ZW1zLnB1c2goe1xuICAgICAgICAgICAgVXBkYXRlOiB7XG4gICAgICAgICAgICAgIFRhYmxlTmFtZTogRE9DVE9SX0JBU0lDX0lORk9fVEFCTEUsXG4gICAgICAgICAgICAgIEtleTogeyBkb2N0b3JJZCB9LFxuICAgICAgICAgICAgICBVcGRhdGVFeHByZXNzaW9uOiBgU0VUICR7dXBkYXRlRXhwcmVzc2lvbnMuam9pbignLCAnKX1gLFxuICAgICAgICAgICAgICBFeHByZXNzaW9uQXR0cmlidXRlTmFtZXM6IGV4cHJlc3Npb25BdHRyaWJ1dGVOYW1lcyxcbiAgICAgICAgICAgICAgRXhwcmVzc2lvbkF0dHJpYnV0ZVZhbHVlczogZXhwcmVzc2lvbkF0dHJpYnV0ZVZhbHVlcyxcbiAgICAgICAgICAgICAgQ29uZGl0aW9uRXhwcmVzc2lvbjogXCJhdHRyaWJ1dGVfZXhpc3RzKGRvY3RvcklkKVwiXG4gICAgICAgICAgICB9XG4gICAgICAgICAgfSk7XG4gICAgICAgICAgXG4gICAgICAgICAgYWZmZWN0ZWRUYWJsZXMucHVzaChET0NUT1JfQkFTSUNfSU5GT19UQUJMRSk7XG4gICAgICAgIH1cbiAgICAgIH1cblxuICAgICAgLy8gMi4gVXBkYXRlIFByb2ZpbGVcbiAgICAgIGlmICh1cGRhdGVzLnByb2ZpbGUgJiYgT2JqZWN0LmtleXModXBkYXRlcy5wcm9maWxlKS5sZW5ndGggPiAwKSB7XG4gICAgICAgIGNvbnN0IHVwZGF0ZUV4cHJlc3Npb25zOiBzdHJpbmdbXSA9IFtdO1xuICAgICAgICBjb25zdCBleHByZXNzaW9uQXR0cmlidXRlTmFtZXM6IGFueSA9IHt9O1xuICAgICAgICBjb25zdCBleHByZXNzaW9uQXR0cmlidXRlVmFsdWVzOiBhbnkgPSB7fTtcbiAgICAgICAgXG4gICAgICAgIGxldCBhdHRySW5kZXggPSAwO1xuICAgICAgICBmb3IgKGNvbnN0IFtrZXksIHZhbHVlXSBvZiBPYmplY3QuZW50cmllcyh1cGRhdGVzLnByb2ZpbGUpKSB7XG4gICAgICAgICAgaWYgKHZhbHVlICE9PSB1bmRlZmluZWQgJiYga2V5ICE9PSAnZG9jdG9ySWQnICYmIGtleSAhPT0gJ2NyZWF0ZWRBdCcpIHtcbiAgICAgICAgICAgIGF0dHJJbmRleCsrO1xuICAgICAgICAgICAgY29uc3QgbmFtZUtleSA9IGAjYXR0ciR7YXR0ckluZGV4fWA7XG4gICAgICAgICAgICBjb25zdCB2YWx1ZUtleSA9IGA6dmFsJHthdHRySW5kZXh9YDtcbiAgICAgICAgICAgIFxuICAgICAgICAgICAgdXBkYXRlRXhwcmVzc2lvbnMucHVzaChgJHtuYW1lS2V5fSA9ICR7dmFsdWVLZXl9YCk7XG4gICAgICAgICAgICBleHByZXNzaW9uQXR0cmlidXRlTmFtZXNbbmFtZUtleV0gPSBrZXk7XG4gICAgICAgICAgICBleHByZXNzaW9uQXR0cmlidXRlVmFsdWVzW3ZhbHVlS2V5XSA9IHZhbHVlO1xuICAgICAgICAgIH1cbiAgICAgICAgfVxuXG4gICAgICAgIGlmICh1cGRhdGVFeHByZXNzaW9ucy5sZW5ndGggPiAwKSB7XG4gICAgICAgICAgLy8gQWRkIHVwZGF0ZWRBdFxuICAgICAgICAgIGF0dHJJbmRleCsrO1xuICAgICAgICAgIHVwZGF0ZUV4cHJlc3Npb25zLnB1c2goYCNhdHRyJHthdHRySW5kZXh9ID0gOnZhbCR7YXR0ckluZGV4fWApO1xuICAgICAgICAgIGV4cHJlc3Npb25BdHRyaWJ1dGVOYW1lc1tgI2F0dHIke2F0dHJJbmRleH1gXSA9ICd1cGRhdGVkQXQnO1xuICAgICAgICAgIGV4cHJlc3Npb25BdHRyaWJ1dGVWYWx1ZXNbYDp2YWwke2F0dHJJbmRleH1gXSA9IG5vdztcblxuICAgICAgICAgIHRyYW5zYWN0aW9uSXRlbXMucHVzaCh7XG4gICAgICAgICAgICBVcGRhdGU6IHtcbiAgICAgICAgICAgICAgVGFibGVOYW1lOiBET0NUT1JfUFJPRklMRV9UQUJMRSxcbiAgICAgICAgICAgICAgS2V5OiB7IGRvY3RvcklkIH0sXG4gICAgICAgICAgICAgIFVwZGF0ZUV4cHJlc3Npb246IGBTRVQgJHt1cGRhdGVFeHByZXNzaW9ucy5qb2luKCcsICcpfWAsXG4gICAgICAgICAgICAgIEV4cHJlc3Npb25BdHRyaWJ1dGVOYW1lczogZXhwcmVzc2lvbkF0dHJpYnV0ZU5hbWVzLFxuICAgICAgICAgICAgICBFeHByZXNzaW9uQXR0cmlidXRlVmFsdWVzOiBleHByZXNzaW9uQXR0cmlidXRlVmFsdWVzLFxuICAgICAgICAgICAgICBDb25kaXRpb25FeHByZXNzaW9uOiBcImF0dHJpYnV0ZV9leGlzdHMoZG9jdG9ySWQpXCJcbiAgICAgICAgICAgIH1cbiAgICAgICAgICB9KTtcbiAgICAgICAgICBcbiAgICAgICAgICBhZmZlY3RlZFRhYmxlcy5wdXNoKERPQ1RPUl9QUk9GSUxFX1RBQkxFKTtcbiAgICAgICAgfVxuICAgICAgfVxuXG4gICAgICAvLyBFeGVjdXRlIHRyYW5zYWN0aW9uIGlmIHRoZXJlIGFyZSBpdGVtc1xuICAgICAgaWYgKHRyYW5zYWN0aW9uSXRlbXMubGVuZ3RoID4gMCkge1xuICAgICAgICBhd2FpdCB0aGlzLmRvYy5zZW5kKG5ldyBUcmFuc2FjdFdyaXRlQ29tbWFuZCh7XG4gICAgICAgICAgVHJhbnNhY3RJdGVtczogdHJhbnNhY3Rpb25JdGVtc1xuICAgICAgICB9KSk7XG4gICAgICB9XG5cbiAgICAgIHJldHVybiB7XG4gICAgICAgIHN1Y2Nlc3M6IHRydWUsXG4gICAgICAgIGFmZmVjdGVkVGFibGVzLFxuICAgICAgICBvcGVyYXRpb25JZFxuICAgICAgfTtcblxuICAgIH0gY2F0Y2ggKGVycm9yOiBhbnkpIHtcbiAgICAgIGNvbnNvbGUuZXJyb3IoJ0Vycm9yIHVwZGF0aW5nIGRvY3RvciBhdG9taWNhbGx5OicsIGVycm9yKTtcbiAgICAgIFxuICAgICAgcmV0dXJuIHtcbiAgICAgICAgc3VjY2VzczogZmFsc2UsXG4gICAgICAgIGFmZmVjdGVkVGFibGVzLFxuICAgICAgICBvcGVyYXRpb25JZCxcbiAgICAgICAgZXJyb3JzOiBbYEZhaWxlZCB0byB1cGRhdGUgZG9jdG9yIGF0b21pY2FsbHk6ICR7ZXJyb3IubWVzc2FnZX1gXVxuICAgICAgfTtcbiAgICB9XG4gIH1cblxuICAvLyA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09XG4gIC8vIFJPTExCQUNLIE1FQ0hBTklTTVNcbiAgLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIHJvbGxiYWNrIGRhdGEgZm9yIGEgZ2l2ZW4gb3BlcmF0aW9uXG4gICAqL1xuICBhc3luYyBjcmVhdGVSb2xsYmFja0RhdGEoZG9jdG9ySWQ6IHN0cmluZywgb3BlcmF0aW9uVHlwZTogc3RyaW5nKTogUHJvbWlzZTxSb2xsYmFja0RhdGE+IHtcbiAgICBjb25zdCBvcGVyYXRpb25JZCA9IHV1aWR2NCgpO1xuICAgIGNvbnN0IHRpbWVzdGFtcCA9IG5ldyBEYXRlKCkudG9JU09TdHJpbmcoKTtcbiAgICBjb25zdCBvcGVyYXRpb25zOiBSb2xsYmFja0RhdGFbJ29wZXJhdGlvbnMnXSA9IFtdO1xuXG4gICAgdHJ5IHtcbiAgICAgIC8vIEdldCBjdXJyZW50IGRhdGEgZnJvbSBhbGwgdGFibGVzXG4gICAgICBjb25zdCBjdXJyZW50RGF0YSA9IGF3YWl0IHRoaXMuZ2V0Q3VycmVudERvY3RvckRhdGEoZG9jdG9ySWQpO1xuXG4gICAgICBpZiAoY3VycmVudERhdGEuYmFzaWNJbmZvKSB7XG4gICAgICAgIG9wZXJhdGlvbnMucHVzaCh7XG4gICAgICAgICAgdGFibGVOYW1lOiBET0NUT1JfQkFTSUNfSU5GT19UQUJMRSxcbiAgICAgICAgICBvcGVyYXRpb246ICdQVVQnLFxuICAgICAgICAgIGtleTogeyBkb2N0b3JJZCB9LFxuICAgICAgICAgIHByZXZpb3VzRGF0YTogY3VycmVudERhdGEuYmFzaWNJbmZvXG4gICAgICAgIH0pO1xuICAgICAgfVxuXG4gICAgICBpZiAoY3VycmVudERhdGEucHJvZmlsZSkge1xuICAgICAgICBvcGVyYXRpb25zLnB1c2goe1xuICAgICAgICAgIHRhYmxlTmFtZTogRE9DVE9SX1BST0ZJTEVfVEFCTEUsXG4gICAgICAgICAgb3BlcmF0aW9uOiAnUFVUJyxcbiAgICAgICAgICBrZXk6IHsgZG9jdG9ySWQgfSxcbiAgICAgICAgICBwcmV2aW91c0RhdGE6IGN1cnJlbnREYXRhLnByb2ZpbGVcbiAgICAgICAgfSk7XG4gICAgICB9XG5cbiAgICAgIGlmIChjdXJyZW50RGF0YS5zZXJ2aWNlcykge1xuICAgICAgICBmb3IgKGNvbnN0IHNlcnZpY2Ugb2YgY3VycmVudERhdGEuc2VydmljZXMpIHtcbiAgICAgICAgICBvcGVyYXRpb25zLnB1c2goe1xuICAgICAgICAgICAgdGFibGVOYW1lOiBDT05TVUxUQVRJT05fU0VSVklDRVNfVEFCTEUsXG4gICAgICAgICAgICBvcGVyYXRpb246ICdQVVQnLFxuICAgICAgICAgICAga2V5OiB7IHNlcnZpY2VJZDogc2VydmljZS5zZXJ2aWNlSWQgfSxcbiAgICAgICAgICAgIHByZXZpb3VzRGF0YTogc2VydmljZVxuICAgICAgICAgIH0pO1xuICAgICAgICB9XG4gICAgICB9XG5cbiAgICAgIGlmIChjdXJyZW50RGF0YS5hdmFpbGFiaWxpdHkpIHtcbiAgICAgICAgZm9yIChjb25zdCBhdmFpbGFiaWxpdHkgb2YgY3VycmVudERhdGEuYXZhaWxhYmlsaXR5KSB7XG4gICAgICAgICAgb3BlcmF0aW9ucy5wdXNoKHtcbiAgICAgICAgICAgIHRhYmxlTmFtZTogRE9DVE9SX0FWQUlMQUJJTElUWV9UQUJMRSxcbiAgICAgICAgICAgIG9wZXJhdGlvbjogJ1BVVCcsXG4gICAgICAgICAgICBrZXk6IHsgYXZhaWxhYmlsaXR5SWQ6IGF2YWlsYWJpbGl0eS5hdmFpbGFiaWxpdHlJZCB9LFxuICAgICAgICAgICAgcHJldmlvdXNEYXRhOiBhdmFpbGFiaWxpdHlcbiAgICAgICAgICB9KTtcbiAgICAgICAgfVxuICAgICAgfVxuXG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIGNvbnNvbGUuZXJyb3IoJ0Vycm9yIGNyZWF0aW5nIHJvbGxiYWNrIGRhdGE6JywgZXJyb3IpO1xuICAgIH1cblxuICAgIHJldHVybiB7XG4gICAgICBvcGVyYXRpb25JZCxcbiAgICAgIHRpbWVzdGFtcCxcbiAgICAgIG9wZXJhdGlvbnNcbiAgICB9O1xuICB9XG5cbiAgLyoqXG4gICAqIEV4ZWN1dGVzIHJvbGxiYWNrIHVzaW5nIHByZXZpb3VzbHkgc2F2ZWQgcm9sbGJhY2sgZGF0YVxuICAgKi9cbiAgYXN5bmMgZXhlY3V0ZVJvbGxiYWNrKHJvbGxiYWNrRGF0YTogUm9sbGJhY2tEYXRhKTogUHJvbWlzZTxBdG9taWNPcGVyYXRpb25SZXN1bHQ+IHtcbiAgICB0cnkge1xuICAgICAgY29uc3QgdHJhbnNhY3Rpb25JdGVtczogVHJhbnNhY3RXcml0ZUNvbW1hbmRJbnB1dFsnVHJhbnNhY3RJdGVtcyddID0gW107XG5cbiAgICAgIGZvciAoY29uc3Qgb3BlcmF0aW9uIG9mIHJvbGxiYWNrRGF0YS5vcGVyYXRpb25zKSB7XG4gICAgICAgIHN3aXRjaCAob3BlcmF0aW9uLm9wZXJhdGlvbikge1xuICAgICAgICAgIGNhc2UgJ1BVVCc6XG4gICAgICAgICAgICBpZiAob3BlcmF0aW9uLnByZXZpb3VzRGF0YSkge1xuICAgICAgICAgICAgICB0cmFuc2FjdGlvbkl0ZW1zLnB1c2goe1xuICAgICAgICAgICAgICAgIFB1dDoge1xuICAgICAgICAgICAgICAgICAgVGFibGVOYW1lOiBvcGVyYXRpb24udGFibGVOYW1lLFxuICAgICAgICAgICAgICAgICAgSXRlbTogb3BlcmF0aW9uLnByZXZpb3VzRGF0YVxuICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgfSk7XG4gICAgICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgICAvLyBJZiBubyBwcmV2aW91cyBkYXRhLCBkZWxldGUgdGhlIHJlY29yZFxuICAgICAgICAgICAgICB0cmFuc2FjdGlvbkl0ZW1zLnB1c2goe1xuICAgICAgICAgICAgICAgIERlbGV0ZToge1xuICAgICAgICAgICAgICAgICAgVGFibGVOYW1lOiBvcGVyYXRpb24udGFibGVOYW1lLFxuICAgICAgICAgICAgICAgICAgS2V5OiBvcGVyYXRpb24ua2V5XG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgICB9KTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgICAgIGJyZWFrO1xuXG4gICAgICAgICAgY2FzZSAnREVMRVRFJzpcbiAgICAgICAgICAgIGlmIChvcGVyYXRpb24ucHJldmlvdXNEYXRhKSB7XG4gICAgICAgICAgICAgIHRyYW5zYWN0aW9uSXRlbXMucHVzaCh7XG4gICAgICAgICAgICAgICAgUHV0OiB7XG4gICAgICAgICAgICAgICAgICBUYWJsZU5hbWU6IG9wZXJhdGlvbi50YWJsZU5hbWUsXG4gICAgICAgICAgICAgICAgICBJdGVtOiBvcGVyYXRpb24ucHJldmlvdXNEYXRhXG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgICB9KTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgICAgIGJyZWFrO1xuICAgICAgICB9XG4gICAgICB9XG5cbiAgICAgIGlmICh0cmFuc2FjdGlvbkl0ZW1zLmxlbmd0aCA+IDApIHtcbiAgICAgICAgYXdhaXQgdGhpcy5kb2Muc2VuZChuZXcgVHJhbnNhY3RXcml0ZUNvbW1hbmQoe1xuICAgICAgICAgIFRyYW5zYWN0SXRlbXM6IHRyYW5zYWN0aW9uSXRlbXNcbiAgICAgICAgfSkpO1xuICAgICAgfVxuXG4gICAgICByZXR1cm4ge1xuICAgICAgICBzdWNjZXNzOiB0cnVlLFxuICAgICAgICBhZmZlY3RlZFRhYmxlczogcm9sbGJhY2tEYXRhLm9wZXJhdGlvbnMubWFwKG9wID0+IG9wLnRhYmxlTmFtZSksXG4gICAgICAgIG9wZXJhdGlvbklkOiByb2xsYmFja0RhdGEub3BlcmF0aW9uSWRcbiAgICAgIH07XG5cbiAgICB9IGNhdGNoIChlcnJvcjogYW55KSB7XG4gICAgICBjb25zb2xlLmVycm9yKCdFcnJvciBleGVjdXRpbmcgcm9sbGJhY2s6JywgZXJyb3IpO1xuICAgICAgXG4gICAgICByZXR1cm4ge1xuICAgICAgICBzdWNjZXNzOiBmYWxzZSxcbiAgICAgICAgYWZmZWN0ZWRUYWJsZXM6IFtdLFxuICAgICAgICBvcGVyYXRpb25JZDogcm9sbGJhY2tEYXRhLm9wZXJhdGlvbklkLFxuICAgICAgICBlcnJvcnM6IFtgRmFpbGVkIHRvIGV4ZWN1dGUgcm9sbGJhY2s6ICR7ZXJyb3IubWVzc2FnZX1gXVxuICAgICAgfTtcbiAgICB9XG4gIH1cblxuICAvLyA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09XG4gIC8vIFVUSUxJVFkgTUVUSE9EU1xuICAvLyA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09XG5cbiAgLyoqXG4gICAqIEdldHMgY3VycmVudCBkb2N0b3IgZGF0YSBmcm9tIGFsbCB0YWJsZXNcbiAgICovXG4gIHByaXZhdGUgYXN5bmMgZ2V0Q3VycmVudERvY3RvckRhdGEoZG9jdG9ySWQ6IHN0cmluZyk6IFByb21pc2U8e1xuICAgIGJhc2ljSW5mbz86IERvY3RvckJhc2ljSW5mbztcbiAgICBwcm9maWxlPzogRG9jdG9yUHJvZmlsZTtcbiAgICBzZXJ2aWNlcz86IENvbnN1bHRhdGlvblNlcnZpY2VbXTtcbiAgICBhdmFpbGFiaWxpdHk/OiBEb2N0b3JBdmFpbGFiaWxpdHlbXTtcbiAgfT4ge1xuICAgIGNvbnN0IHJlc3VsdDogYW55ID0ge307XG5cbiAgICB0cnkge1xuICAgICAgLy8gR2V0IGJhc2ljIGluZm9cbiAgICAgIGNvbnN0IGJhc2ljSW5mb1Jlc3VsdCA9IGF3YWl0IHRoaXMuZG9jLnNlbmQobmV3IEdldENvbW1hbmQoe1xuICAgICAgICBUYWJsZU5hbWU6IERPQ1RPUl9CQVNJQ19JTkZPX1RBQkxFLFxuICAgICAgICBLZXk6IHsgZG9jdG9ySWQgfVxuICAgICAgfSkpO1xuICAgICAgaWYgKGJhc2ljSW5mb1Jlc3VsdC5JdGVtKSB7XG4gICAgICAgIHJlc3VsdC5iYXNpY0luZm8gPSBiYXNpY0luZm9SZXN1bHQuSXRlbTtcbiAgICAgIH1cblxuICAgICAgLy8gR2V0IHByb2ZpbGVcbiAgICAgIGNvbnN0IHByb2ZpbGVSZXN1bHQgPSBhd2FpdCB0aGlzLmRvYy5zZW5kKG5ldyBHZXRDb21tYW5kKHtcbiAgICAgICAgVGFibGVOYW1lOiBET0NUT1JfUFJPRklMRV9UQUJMRSxcbiAgICAgICAgS2V5OiB7IGRvY3RvcklkIH1cbiAgICAgIH0pKTtcbiAgICAgIGlmIChwcm9maWxlUmVzdWx0Lkl0ZW0pIHtcbiAgICAgICAgcmVzdWx0LnByb2ZpbGUgPSBwcm9maWxlUmVzdWx0Lkl0ZW07XG4gICAgICB9XG5cbiAgICAgIC8vIEdldCBzZXJ2aWNlc1xuICAgICAgY29uc3Qgc2VydmljZXNSZXN1bHQgPSBhd2FpdCB0aGlzLmRvYy5zZW5kKG5ldyBUcmFuc2FjdEdldENvbW1hbmQoe1xuICAgICAgICBUcmFuc2FjdEl0ZW1zOiBbXG4gICAgICAgICAge1xuICAgICAgICAgICAgR2V0OiB7XG4gICAgICAgICAgICAgIFRhYmxlTmFtZTogQ09OU1VMVEFUSU9OX1NFUlZJQ0VTX1RBQkxFLFxuICAgICAgICAgICAgICBLZXk6IHsgc2VydmljZUlkOiBgJHtkb2N0b3JJZH0jdmlkZW9gIH1cbiAgICAgICAgICAgIH1cbiAgICAgICAgICB9LFxuICAgICAgICAgIHtcbiAgICAgICAgICAgIEdldDoge1xuICAgICAgICAgICAgICBUYWJsZU5hbWU6IENPTlNVTFRBVElPTl9TRVJWSUNFU19UQUJMRSxcbiAgICAgICAgICAgICAgS2V5OiB7IHNlcnZpY2VJZDogYCR7ZG9jdG9ySWR9I2NoYXRgIH1cbiAgICAgICAgICAgIH1cbiAgICAgICAgICB9LFxuICAgICAgICAgIHtcbiAgICAgICAgICAgIEdldDoge1xuICAgICAgICAgICAgICBUYWJsZU5hbWU6IENPTlNVTFRBVElPTl9TRVJWSUNFU19UQUJMRSxcbiAgICAgICAgICAgICAgS2V5OiB7IHNlcnZpY2VJZDogYCR7ZG9jdG9ySWR9I3Bob25lYCB9XG4gICAgICAgICAgICB9XG4gICAgICAgICAgfSxcbiAgICAgICAgICB7XG4gICAgICAgICAgICBHZXQ6IHtcbiAgICAgICAgICAgICAgVGFibGVOYW1lOiBDT05TVUxUQVRJT05fU0VSVklDRVNfVEFCTEUsXG4gICAgICAgICAgICAgIEtleTogeyBzZXJ2aWNlSWQ6IGAke2RvY3RvcklkfSNpbi1wZXJzb25gIH1cbiAgICAgICAgICAgIH1cbiAgICAgICAgICB9XG4gICAgICAgIF1cbiAgICAgIH0pKTtcblxuICAgICAgaWYgKHNlcnZpY2VzUmVzdWx0LlJlc3BvbnNlcykge1xuICAgICAgICByZXN1bHQuc2VydmljZXMgPSBzZXJ2aWNlc1Jlc3VsdC5SZXNwb25zZXNcbiAgICAgICAgICAubWFwKHJlc3BvbnNlID0+IHJlc3BvbnNlLkl0ZW0pXG4gICAgICAgICAgLmZpbHRlcihpdGVtID0+IGl0ZW0gIT09IHVuZGVmaW5lZCk7XG4gICAgICB9XG5cbiAgICAgIC8vIEdldCBhdmFpbGFiaWxpdHlcbiAgICAgIGNvbnN0IGF2YWlsYWJpbGl0eVJlc3VsdCA9IGF3YWl0IHRoaXMuZG9jLnNlbmQobmV3IFRyYW5zYWN0R2V0Q29tbWFuZCh7XG4gICAgICAgIFRyYW5zYWN0SXRlbXM6IFtcbiAgICAgICAgICB7XG4gICAgICAgICAgICBHZXQ6IHtcbiAgICAgICAgICAgICAgVGFibGVOYW1lOiBET0NUT1JfQVZBSUxBQklMSVRZX1RBQkxFLFxuICAgICAgICAgICAgICBLZXk6IHsgYXZhaWxhYmlsaXR5SWQ6IGAke2RvY3RvcklkfSNyZWN1cnJpbmdgIH1cbiAgICAgICAgICAgIH1cbiAgICAgICAgICB9XG4gICAgICAgIF1cbiAgICAgIH0pKTtcblxuICAgICAgaWYgKGF2YWlsYWJpbGl0eVJlc3VsdC5SZXNwb25zZXMpIHtcbiAgICAgICAgcmVzdWx0LmF2YWlsYWJpbGl0eSA9IGF2YWlsYWJpbGl0eVJlc3VsdC5SZXNwb25zZXNcbiAgICAgICAgICAubWFwKHJlc3BvbnNlID0+IHJlc3BvbnNlLkl0ZW0pXG4gICAgICAgICAgLmZpbHRlcihpdGVtID0+IGl0ZW0gIT09IHVuZGVmaW5lZCk7XG4gICAgICB9XG5cbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgY29uc29sZS5lcnJvcignRXJyb3IgZ2V0dGluZyBjdXJyZW50IGRvY3RvciBkYXRhOicsIGVycm9yKTtcbiAgICB9XG5cbiAgICByZXR1cm4gcmVzdWx0O1xuICB9XG5cbiAgLyoqXG4gICAqIFZhbGlkYXRlcyBjb21wbGV0ZSBkb2N0b3IgZGF0YSBiZWZvcmUgdHJhbnNhY3Rpb25cbiAgICovXG4gIHByaXZhdGUgYXN5bmMgdmFsaWRhdGVDb21wbGV0ZURvY3RvckRhdGEoZG9jdG9yRGF0YTogQ29tcGxldGVEb2N0b3JQcm9maWxlKTogUHJvbWlzZTx7XG4gICAgaXNWYWxpZDogYm9vbGVhbjtcbiAgICBlcnJvcnM6IHN0cmluZ1tdO1xuICB9PiB7XG4gICAgY29uc3QgZXJyb3JzOiBzdHJpbmdbXSA9IFtdO1xuXG4gICAgLy8gQmFzaWMgdmFsaWRhdGlvblxuICAgIGlmICghZG9jdG9yRGF0YS5uYW1lIHx8IGRvY3RvckRhdGEubmFtZS50cmltKCkubGVuZ3RoID09PSAwKSB7XG4gICAgICBlcnJvcnMucHVzaCgnRG9jdG9yIG5hbWUgaXMgcmVxdWlyZWQnKTtcbiAgICB9XG5cbiAgICBpZiAoIWRvY3RvckRhdGEudGl0bGUgfHwgZG9jdG9yRGF0YS50aXRsZS50cmltKCkubGVuZ3RoID09PSAwKSB7XG4gICAgICBlcnJvcnMucHVzaCgnRG9jdG9yIHRpdGxlIGlzIHJlcXVpcmVkJyk7XG4gICAgfVxuXG4gICAgaWYgKCFkb2N0b3JEYXRhLmxvY2F0aW9uIHx8IGRvY3RvckRhdGEubG9jYXRpb24udHJpbSgpLmxlbmd0aCA9PT0gMCkge1xuICAgICAgZXJyb3JzLnB1c2goJ0RvY3RvciBsb2NhdGlvbiBpcyByZXF1aXJlZCcpO1xuICAgIH1cblxuICAgIGlmIChkb2N0b3JEYXRhLnJhdGluZyA8IDAgfHwgZG9jdG9yRGF0YS5yYXRpbmcgPiA1KSB7XG4gICAgICBlcnJvcnMucHVzaCgnRG9jdG9yIHJhdGluZyBtdXN0IGJlIGJldHdlZW4gMCBhbmQgNScpO1xuICAgIH1cblxuICAgIGlmIChkb2N0b3JEYXRhLnllYXJzRXhwZXJpZW5jZSA8IDApIHtcbiAgICAgIGVycm9ycy5wdXNoKCdZZWFycyBvZiBleHBlcmllbmNlIGNhbm5vdCBiZSBuZWdhdGl2ZScpO1xuICAgIH1cblxuICAgIC8vIFZhbGlkYXRlIGNvbnN1bHRhdGlvbiBzZXJ2aWNlcyBpZiBwcm92aWRlZFxuICAgIGlmIChkb2N0b3JEYXRhLmNvbnN1bHRhdGlvblNlcnZpY2VzKSB7XG4gICAgICBmb3IgKGNvbnN0IHNlcnZpY2Ugb2YgZG9jdG9yRGF0YS5jb25zdWx0YXRpb25TZXJ2aWNlcykge1xuICAgICAgICBpZiAoIVsndmlkZW8nLCAnY2hhdCcsICdwaG9uZScsICdpbi1wZXJzb24nXS5pbmNsdWRlcyhzZXJ2aWNlLnR5cGUpKSB7XG4gICAgICAgICAgZXJyb3JzLnB1c2goYEludmFsaWQgY29uc3VsdGF0aW9uIHNlcnZpY2UgdHlwZTogJHtzZXJ2aWNlLnR5cGV9YCk7XG4gICAgICAgIH1cbiAgICAgICAgXG4gICAgICAgIGlmIChzZXJ2aWNlLnByaWNlUGVySG91ciA8IDApIHtcbiAgICAgICAgICBlcnJvcnMucHVzaChgUHJpY2UgcGVyIGhvdXIgY2Fubm90IGJlIG5lZ2F0aXZlIGZvciBzZXJ2aWNlOiAke3NlcnZpY2UudHlwZX1gKTtcbiAgICAgICAgfVxuICAgICAgfVxuICAgIH1cblxuICAgIHJldHVybiB7XG4gICAgICBpc1ZhbGlkOiBlcnJvcnMubGVuZ3RoID09PSAwLFxuICAgICAgZXJyb3JzXG4gICAgfTtcbiAgfVxufSJdfQ==