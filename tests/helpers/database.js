"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DatabaseTestHelper = void 0;
const client_dynamodb_1 = require("@aws-sdk/client-dynamodb");
const lib_dynamodb_1 = require("@aws-sdk/lib-dynamodb");
class DatabaseTestHelper {
    constructor() {
        this.client = global.testDynamoClient;
        this.config = global.testConfig;
    }
    async createTablesIfNotExist() {
        const tableDefinitions = [
            {
                name: this.config.tableNames.therapistBasicInfo,
                schema: {
                    TableName: this.config.tableNames.therapistBasicInfo,
                    KeySchema: [{ AttributeName: 'therapistId', KeyType: 'HASH' }],
                    AttributeDefinitions: [{ AttributeName: 'therapistId', AttributeType: 'S' }],
                    BillingMode: 'PAY_PER_REQUEST'
                }
            },
            {
                name: this.config.tableNames.therapistProfile,
                schema: {
                    TableName: this.config.tableNames.therapistProfile,
                    KeySchema: [{ AttributeName: 'therapistId', KeyType: 'HASH' }],
                    AttributeDefinitions: [{ AttributeName: 'therapistId', AttributeType: 'S' }],
                    BillingMode: 'PAY_PER_REQUEST'
                }
            },
            {
                name: this.config.tableNames.consultationServices,
                schema: {
                    TableName: this.config.tableNames.consultationServices,
                    KeySchema: [
                        { AttributeName: 'therapistId', KeyType: 'HASH' },
                        { AttributeName: 'serviceId', KeyType: 'RANGE' }
                    ],
                    AttributeDefinitions: [
                        { AttributeName: 'therapistId', AttributeType: 'S' },
                        { AttributeName: 'serviceId', AttributeType: 'S' }
                    ],
                    BillingMode: 'PAY_PER_REQUEST'
                }
            },
            {
                name: this.config.tableNames.therapistAvailability,
                schema: {
                    TableName: this.config.tableNames.therapistAvailability,
                    KeySchema: [
                        { AttributeName: 'therapistId', KeyType: 'HASH' },
                        { AttributeName: 'availabilityId', KeyType: 'RANGE' }
                    ],
                    AttributeDefinitions: [
                        { AttributeName: 'therapistId', AttributeType: 'S' },
                        { AttributeName: 'availabilityId', AttributeType: 'S' }
                    ],
                    BillingMode: 'PAY_PER_REQUEST'
                }
            },
            {
                name: this.config.tableNames.clients,
                schema: {
                    TableName: this.config.tableNames.clients,
                    KeySchema: [{ AttributeName: 'clientId', KeyType: 'HASH' }],
                    AttributeDefinitions: [{ AttributeName: 'clientId', AttributeType: 'S' }],
                    BillingMode: 'PAY_PER_REQUEST'
                }
            },
            {
                name: this.config.tableNames.appointments,
                schema: {
                    TableName: this.config.tableNames.appointments,
                    KeySchema: [{ AttributeName: 'appointmentId', KeyType: 'HASH' }],
                    AttributeDefinitions: [{ AttributeName: 'appointmentId', AttributeType: 'S' }],
                    BillingMode: 'PAY_PER_REQUEST'
                }
            }
        ];
        for (const table of tableDefinitions) {
            await this.createTableIfNotExists(table.name, table.schema);
        }
    }
    async createTableIfNotExists(tableName, schema) {
        var _a;
        try {
            await this.client.send(new client_dynamodb_1.DescribeTableCommand({ TableName: tableName }));
        }
        catch (error) {
            // Check if error is ResourceNotFoundException
            if ((error === null || error === void 0 ? void 0 : error.name) === 'ResourceNotFoundException' || ((_a = error === null || error === void 0 ? void 0 : error.$metadata) === null || _a === void 0 ? void 0 : _a.httpStatusCode) === 400) {
                try {
                    await this.client.send(new client_dynamodb_1.CreateTableCommand(schema));
                    // Wait for table to be active
                    await this.waitForTableActive(tableName);
                }
                catch (createError) {
                    // Table might already exist, continue
                    if ((createError === null || createError === void 0 ? void 0 : createError.name) !== 'ResourceInUseException') {
                        throw createError;
                    }
                }
            }
            else {
                // For other errors, just continue - table might already exist
                console.warn(`Warning checking table ${tableName}:`, error === null || error === void 0 ? void 0 : error.message);
            }
        }
    }
    async waitForTableActive(tableName) {
        var _a;
        let attempts = 0;
        const maxAttempts = 30;
        while (attempts < maxAttempts) {
            try {
                const result = await this.client.send(new client_dynamodb_1.DescribeTableCommand({ TableName: tableName }));
                if (((_a = result.Table) === null || _a === void 0 ? void 0 : _a.TableStatus) === 'ACTIVE') {
                    return;
                }
            }
            catch (error) {
                // Continue waiting
            }
            await new Promise(resolve => setTimeout(resolve, 1000));
            attempts++;
        }
        throw new Error(`Table ${tableName} did not become active within ${maxAttempts} seconds`);
    }
    async seedTherapist(therapist) {
        await this.client.send(new lib_dynamodb_1.PutCommand({
            TableName: this.config.tableNames.therapistBasicInfo,
            Item: therapist
        }));
    }
    async seedClient(client) {
        await this.client.send(new lib_dynamodb_1.PutCommand({
            TableName: this.config.tableNames.clients,
            Item: client
        }));
    }
    async seedConsultationService(service) {
        await this.client.send(new lib_dynamodb_1.PutCommand({
            TableName: this.config.tableNames.consultationServices,
            Item: service
        }));
    }
    async seedTherapistAvailability(availability) {
        await this.client.send(new lib_dynamodb_1.PutCommand({
            TableName: this.config.tableNames.therapistAvailability,
            Item: availability
        }));
    }
    async cleanupAllTables() {
        const tableNames = Object.values(this.config.tableNames);
        for (const tableName of tableNames) {
            await this.cleanupTable(tableName);
        }
    }
    async cleanupTable(tableName) {
        try {
            const scanResult = await this.client.send(new lib_dynamodb_1.ScanCommand({
                TableName: tableName
            }));
            if (scanResult.Items && scanResult.Items.length > 0) {
                for (const item of scanResult.Items) {
                    // Determine the key structure based on table name
                    let key;
                    if (tableName.includes('ConsultationServices')) {
                        key = { therapistId: item.therapistId, serviceId: item.serviceId };
                    }
                    else if (tableName.includes('TherapistAvailability')) {
                        key = { therapistId: item.therapistId, availabilityId: item.availabilityId };
                    }
                    else if (tableName.includes('Therapist')) {
                        key = { therapistId: item.therapistId };
                    }
                    else if (tableName.includes('Client')) {
                        key = { clientId: item.clientId };
                    }
                    else if (tableName.includes('Appointment')) {
                        key = { appointmentId: item.appointmentId };
                    }
                    if (key) {
                        try {
                            await this.client.send(new lib_dynamodb_1.DeleteCommand({
                                TableName: tableName,
                                Key: key
                            }));
                        }
                        catch (deleteError) {
                            // Continue with next item even if delete fails
                            console.warn(`Failed to delete item from ${tableName}:`, deleteError === null || deleteError === void 0 ? void 0 : deleteError.message);
                        }
                    }
                }
            }
        }
        catch (error) {
            // Silently ignore cleanup errors - table might not exist or be empty
            if ((error === null || error === void 0 ? void 0 : error.name) !== 'ResourceNotFoundException') {
                console.debug(`Cleanup info for ${tableName}:`, error === null || error === void 0 ? void 0 : error.message);
            }
        }
    }
    async verifyTherapistExists(therapistId) {
        try {
            const result = await this.client.send(new lib_dynamodb_1.ScanCommand({
                TableName: this.config.tableNames.therapistBasicInfo,
                FilterExpression: 'therapistId = :therapistId',
                ExpressionAttributeValues: {
                    ':therapistId': therapistId
                }
            }));
            return !!(result.Items && result.Items.length > 0);
        }
        catch (error) {
            return false;
        }
    }
}
exports.DatabaseTestHelper = DatabaseTestHelper;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiZGF0YWJhc2UuanMiLCJzb3VyY2VSb290IjoiIiwic291cmNlcyI6WyJkYXRhYmFzZS50cyJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiOzs7QUFBQSw4REFNa0M7QUFDbEMsd0RBQStFO0FBRy9FLE1BQWEsa0JBQWtCO0lBQS9CO1FBQ1UsV0FBTSxHQUFHLE1BQU0sQ0FBQyxnQkFBZ0IsQ0FBQztRQUNqQyxXQUFNLEdBQUcsTUFBTSxDQUFDLFVBQVUsQ0FBQztJQXdOckMsQ0FBQztJQXROQyxLQUFLLENBQUMsc0JBQXNCO1FBQzFCLE1BQU0sZ0JBQWdCLEdBQUc7WUFDdkI7Z0JBQ0UsSUFBSSxFQUFFLElBQUksQ0FBQyxNQUFNLENBQUMsVUFBVSxDQUFDLGtCQUFrQjtnQkFDL0MsTUFBTSxFQUFFO29CQUNOLFNBQVMsRUFBRSxJQUFJLENBQUMsTUFBTSxDQUFDLFVBQVUsQ0FBQyxrQkFBa0I7b0JBQ3BELFNBQVMsRUFBRSxDQUFDLEVBQUUsYUFBYSxFQUFFLGFBQWEsRUFBRSxPQUFPLEVBQUUsTUFBTSxFQUFFLENBQUM7b0JBQzlELG9CQUFvQixFQUFFLENBQUMsRUFBRSxhQUFhLEVBQUUsYUFBYSxFQUFFLGFBQWEsRUFBRSxHQUFHLEVBQUUsQ0FBQztvQkFDNUUsV0FBVyxFQUFFLGlCQUFpQjtpQkFDL0I7YUFDRjtZQUNEO2dCQUNFLElBQUksRUFBRSxJQUFJLENBQUMsTUFBTSxDQUFDLFVBQVUsQ0FBQyxnQkFBZ0I7Z0JBQzdDLE1BQU0sRUFBRTtvQkFDTixTQUFTLEVBQUUsSUFBSSxDQUFDLE1BQU0sQ0FBQyxVQUFVLENBQUMsZ0JBQWdCO29CQUNsRCxTQUFTLEVBQUUsQ0FBQyxFQUFFLGFBQWEsRUFBRSxhQUFhLEVBQUUsT0FBTyxFQUFFLE1BQU0sRUFBRSxDQUFDO29CQUM5RCxvQkFBb0IsRUFBRSxDQUFDLEVBQUUsYUFBYSxFQUFFLGFBQWEsRUFBRSxhQUFhLEVBQUUsR0FBRyxFQUFFLENBQUM7b0JBQzVFLFdBQVcsRUFBRSxpQkFBaUI7aUJBQy9CO2FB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RSxDQUFDO1lBQ3BCLHFFQUFxRTtZQUNyRSxJQUFJLENBQUEsS0FBSyxhQUFMLEtBQUssdUJBQUwsS0FBSyxDQUFFLElBQUksTUFBSywyQkFBMkIsRUFBRSxDQUFDO2dCQUNoRCxPQUFPLENBQUMsS0FBSyxDQUFDLG9CQUFvQixTQUFTLEdBQUcsRUFBRSxLQUFLLGFBQUwsS0FBSyx1QkFBTCxLQUFLLENBQUUsT0FBTyxDQUFDLENBQUM7WUFDbEUsQ0FBQztRQUNILENBQUM7SUFDSCxDQUFDO0lBRUQsS0FBSyxDQUFDLHFCQUFxQixDQUFDLFdBQW1CO1FBQzdDLElBQUksQ0FBQztZQUNILE1BQU0sTUFBTSxHQUFHLE1BQU0sSUFBSSxDQUFDLE1BQU0sQ0FBQyxJQUFJLENBQUMsSUFBSSwwQkFBVyxDQUFDO2dCQUNwRCxTQUFTLEVBQUUsSUFBSSxDQUFDLE1BQU0sQ0FBQyxVQUFVLENBQUMsa0JBQWtCO2dCQUNwRCxnQkFBZ0IsRUFBRSw0QkFBNEI7Z0JBQzlDLHlCQUF5QixFQUFFO29CQUN6QixjQUFjLEVBQUUsV0FBVztpQkFDNUI7YUFDRixDQUFDLENBQUMsQ0FBQztZQUVKLE9BQU8sQ0FBQyxDQUFDLENBQUMsTUFBTSxDQUFDLEtBQUssSUFBSSxNQUFNLENBQUMsS0FBSyxDQUFDLE1BQU0sR0FBRyxDQUFDLENBQUMsQ0FBQztRQUNyRCxDQUFDO1FBQUMsT0FBTyxLQUFLLEVBQUUsQ0FBQztZQUNmLE9BQU8sS0FBSyxDQUFDO1FBQ2YsQ0FBQztJQUNILENBQUM7Q0FDRjtBQTFORCxnREEwTkMiLCJzb3VyY2VzQ29udGVudCI6WyJpbXBvcnQgeyBcbiAgQ3JlYXRlVGFibGVDb21tYW5kLCBcbiAgRGVsZXRlVGFibGVDb21tYW5kLCBcbiAgRGVzY3JpYmVUYWJsZUNvbW1hbmQsXG4gIExpc3RUYWJsZXNDb21tYW5kLFxuICBSZXNvdXJjZU5vdEZvdW5kRXhjZXB0aW9uIFxufSBmcm9tICdAYXdzLXNkay9jbGllbnQtZHluYW1vZGInO1xuaW1wb3J0IHsgUHV0Q29tbWFuZCwgRGVsZXRlQ29tbWFuZCwgU2NhbkNvbW1hbmQgfSBmcm9tICdAYXdzLXNkay9saWItZHluYW1vZGInO1xuaW1wb3J0IHsgVGVzdFRoZXJhcGlzdCwgVGVzdENsaWVudCwgVGVzdENvbnN1bHRhdGlvblNlcnZpY2UsIFRlc3RUaGVyYXBpc3RBdmFpbGFiaWxpdHkgfSBmcm9tICcuL3Rlc3QtZGF0YSc7XG5cbmV4cG9ydCBjbGFzcyBEYXRhYmFzZVRlc3RIZWxwZXIge1xuICBwcml2YXRlIGNsaWVudCA9IGdsb2JhbC50ZXN0RHluYW1vQ2xpZW50O1xuICBwcml2YXRlIGNvbmZpZyA9IGdsb2JhbC50ZXN0Q29uZmlnO1xuXG4gIGFzeW5jIGNyZWF0ZVRhYmxlc0lmTm90RXhpc3QoKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgY29uc3QgdGFibGVEZWZpbml0aW9ucyA9IFtcbiAgICAgIHtcbiAgICAgICAgbmFtZTogdGhpcy5jb25maWcudGFibGVOYW1lcy50aGVyYXBpc3RCYXNpY0luZm8sXG4gICAgICAgIHNjaGVtYToge1xuICAgICAgICAgIFRhYmxlTmFtZTogdGhpcy5jb25maWcudGFibGVOYW1lcy50aGVyYXBpc3RCYXNpY0luZm8sXG4gICAgICAgICAgS2V5U2NoZW1hOiBbeyBBdHRyaWJ1dGVOYW1lOiAndGhlcmFwaXN0SWQnLCBLZXlUeXBlOiAnSEFTSCcgfV0sXG4gICAgICAgICAgQXR0cmlidXRlRGVmaW5pdGlvbnM6IFt7IEF0dHJpYnV0ZU5hbWU6ICd0aGVyYXBpc3RJZCcsIEF0dHJpYnV0ZVR5cGU6ICdTJyB9XSxcbiAgICAgICAgICBCaWxsaW5nTW9kZTogJ1BBWV9QRVJfUkVRVUVTVCdcbiAgICAgICAgfVxuICAgICAgfSxcbiAgICAgIHtcbiAgICAgICAgbmFtZTogdGhpcy5jb25maWcudGFibGVOYW1lcy50aGVyYXBpc3RQcm9maWxlLFxuICAgICAgICBzY2hlbWE6IHtcbiAgICAgICAgICBUYWJsZU5hbWU6IHRoaXMuY29uZmlnLnRhYmxlTmFtZXMudGhlcmFwaXN0UHJvZmlsZSxcbiAgICAgICAgICBLZXlTY2hlbWE6IFt7IEF0dHJpYnV0ZU5hbWU6ICd0aGVyYXBpc3RJZCcsIEtleVR5cGU6ICdIQVNIJyB9XSxcbiAgICAgICAgICBBdHRyaWJ1dGVEZWZpbml0aW9uczogW3sgQXR0cmlidXRlTmFtZTogJ3RoZXJhcGlzdElkJywgQXR0cmlidXRlVHlwZTogJ1MnIH1dLFxuICAgICAgICAgIEJpbGxpbmdNb2RlOiAnUEFZX1BFUl9SRVFVRVNUJ1xuICAgICAgICB9XG4gICAgICB9LFxuICAgICAge1xuICAgICAgICBuYW1lOiB0aGlzLmNvbmZpZy50YWJsZU5hbWVzLmNvbnN1bHRhdGlvblNlcnZpY2VzLFxuICAgICAgICBzY2hlbWE6IHtcbiAgICAgICAgICBUYWJsZU5hbWU6IHRoaXMuY29uZmlnLnRhYmxlTmFtZXMuY29uc3VsdGF0aW9uU2VydmljZXMsXG4gICAgICAgICAgS2V5U2NoZW1hOiBbXG4gICAgICAgICAgICB7IEF0dHJpYnV0ZU5hbWU6ICd0aGVyYXBpc3RJZCcsIEtleVR5cGU6ICdIQVNIJyB9LFxuICAgICAgICAgICAgeyBBdHRyaWJ1dGVOYW1lOiAnc2VydmljZUlkJywgS2V5VHlwZTogJ1JBTkdFJyB9XG4gICAgICAgICAgXSxcbiAgICAgICAgICBBdHRyaWJ1dGVEZWZpbml0aW9uczogW1xuICAgICAgICAgICAgeyBBdHRyaWJ1dGVOYW1lOiAndGhlcmFwaXN0SWQnLCBBdHRyaWJ1dGVUeXBlOiAnUycgfSxcbiAgICAgICAgICAgIHsgQXR0cmlidXRlTmFtZTogJ3NlcnZpY2VJZCcsIEF0dHJpYnV0ZVR5cGU6ICdTJyB9XG4gICAgICAgICAgXSxcbiAgICAgICAgICBCaWxsaW5nTW9kZTogJ1BBWV9QRVJfUkVRVUVTVCdcbiAgICAgICAgfVxuICAgICAgfSxcbiAgICAgIHtcbiAgICAgICAgbmFtZTogdGhpcy5jb25maWcudGFibGVOYW1lcy50aGVyYXBpc3RBdmFpbGFiaWxpdHksXG4gICAgICAgIHNjaGVtYToge1xuICAgICAgICAgIFRhYmxlTmFtZTogdGhpcy5jb25maWcudGFibGVOYW1lcy50aGVyYXBpc3RBdmFpbGFiaWxpdHksXG4gICAgICAgICAgS2V5U2NoZW1hOiBbXG4gICAgICAgICAgICB7IEF0dHJpYnV0ZU5hbWU6ICd0aGVyYXBpc3RJZCcsIEtleVR5cGU6ICdIQVNIJyB9LFxuICAgICAgICAgICAgeyBBdHRyaWJ1dGVOYW1lOiAnYXZhaWxhYmlsaXR5SWQnLCBLZXlUeXBlOiAnUkFOR0UnIH1cbiAgICAgICAgICBdLFxuICAgICAgICAgIEF0dHJpYnV0ZURlZmluaXRpb25zOiBbXG4gICAgICAgICAgICB7IEF0dHJpYnV0ZU5hbWU6ICd0aGVyYXBpc3RJZCcsIEF0dHJpYnV0ZVR5cGU6ICdTJyB9LFxuICAgICAgICAgICAgeyBBdHRyaWJ1dGVOYW1lOiAnYXZhaWxhYmlsaXR5SWQnLCBBdHRyaWJ1dGVUeXBlOiAnUycgfVxuICAgICAgICAgIF0sXG4gICAgICAgICAgQmlsbGluZ01vZGU6ICdQQVlfUEVSX1JFUVVFU1QnXG4gICAgICAgIH1cbiAgICAgIH0sXG4gICAgICB7XG4gICAgICAgIG5hbWU6IHRoaXMuY29uZmlnLnRhYmxlTmFtZXMuY2xpZW50cyxcbiAgICAgICAgc2NoZW1hOiB7XG4gICAgICAgICAgVGFibGVOYW1lOiB0aGlzLmNvbmZpZy50YWJsZU5hbWVzLmNsaWVudHMsXG4gICAgICAgICAgS2V5U2NoZW1hOiBbeyBBdHRyaWJ1dGVOYW1lOiAnY2xpZW50SWQnLCBLZXlUeXBlOiAnSEFTSCcgfV0sXG4gICAgICAgICAgQXR0cmlidXRlRGVmaW5pdGlvbnM6IFt7IEF0dHJpYnV0ZU5hbWU6ICdjbGllbnRJZCcsIEF0dHJpYnV0ZVR5cGU6ICdTJyB9XSxcbiAgICAgICAgICBCaWxsaW5nTW9kZTogJ1BBWV9QRVJfUkVRVUVTVCdcbiAgICAgICAgfVxuICAgICAgfSxcbiAgICAgIHtcbiAgICAgICAgbmFtZTogdGhpcy5jb25maWcudGFibGVOYW1lcy5hcHBvaW50bWVudHMsXG4gICAgICAgIHNjaGVtYToge1xuICAgICAgICAgIFRhYmxlTmFtZTogdGhpcy5jb25maWcudGFibGVOYW1lcy5hcHBvaW50bWVudHMsXG4gICAgICAgICAgS2V5U2NoZW1hOiBbeyBBdHRyaWJ1dGVOYW1lOiAnYXBwb2ludG1lbnRJZCcsIEtleVR5cGU6ICdIQVNIJyB9XSxcbiAgICAgICAgICBBdHRyaWJ1dGVEZWZpbml0aW9uczogW3sgQXR0cmlidXRlTmFtZTogJ2FwcG9pbnRtZW50SWQnLCBBdHRyaWJ1dGVUeXBlOiAnUycgfV0sXG4gICAgICAgICAgQmlsbGluZ01vZGU6ICdQQVlfUEVSX1JFUVVFU1QnXG4gICAgICAgIH1cbiAgICAgIH1cbiAgICBdO1xuXG4gICAgZm9yIChjb25zdCB0YWJsZSBvZiB0YWJsZURlZmluaXRpb25zKSB7XG4gICAgICBhd2FpdCB0aGlzLmNyZWF0ZVRhYmxlSWZOb3RFeGlzdHModGFibGUubmFtZSwgdGFibGUuc2NoZW1hKTtcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIGFzeW5jIGNyZWF0ZVRhYmxlSWZOb3RFeGlzdHModGFibGVOYW1lOiBzdHJpbmcsIHNjaGVtYTogYW55KTogUHJvbWlzZTx2b2lkPiB7XG4gICAgdHJ5IHtcbiAgICAgIGF3YWl0IHRoaXMuY2xpZW50LnNlbmQobmV3IERlc2NyaWJlVGFibGVDb21tYW5kKHsgVGFibGVOYW1lOiB0YWJsZU5hbWUgfSkpO1xuICAgIH0gY2F0Y2ggKGVycm9yOiBhbnkpIHtcbiAgICAgIC8vIENoZWNrIGlmIGVycm9yIGlzIFJlc291cmNlTm90Rm91bmRFeGNlcHRpb25cbiAgICAgIGlmIChlcnJvcj8ubmFtZSA9PT0gJ1Jlc291cmNlTm90Rm91bmRFeGNlcHRpb24nIHx8IGVycm9yPy4kbWV0YWRhdGE/Lmh0dHBTdGF0dXNDb2RlID09PSA0MDApIHtcbiAgICAgICAgdHJ5IHtcbiAgICAgICAgICBhd2FpdCB0aGlzLmNsaWVudC5zZW5kKG5ldyBDcmVhdGVUYWJsZUNvbW1hbmQoc2NoZW1hKSk7XG4gICAgICAgICAgLy8gV2FpdCBmb3IgdGFibGUgdG8gYmUgYWN0aXZlXG4gICAgICAgICAgYXdhaXQgdGhpcy53YWl0Rm9yVGFibGVBY3RpdmUodGFibGVOYW1lKTtcbiAgICAgICAgfSBjYXRjaCAoY3JlYXRlRXJyb3I6IGFueSkge1xuICAgICAgICAgIC8vIFRhYmxlIG1pZ2h0IGFscmVhZHkgZXhpc3QsIGNvbnRpbnVlXG4gICAgICAgICAgaWYgKGNyZWF0ZUVycm9yPy5uYW1lICE9PSAnUmVzb3VyY2VJblVzZUV4Y2VwdGlvbicpIHtcbiAgICAgICAgICAgIHRocm93IGNyZWF0ZUVycm9yO1xuICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgfSBlbHNlIHtcbiAgICAgICAgLy8gRm9yIG90aGVyIGVycm9ycywganVzdCBjb250aW51ZSAtIHRhYmxlIG1pZ2h0IGFscmVhZHkgZXhpc3RcbiAgICAgICAgY29uc29sZS53YXJuKGBXYXJuaW5nIGNoZWNraW5nIHRhYmxlICR7dGFibGVOYW1lfTpgLCBlcnJvcj8ubWVzc2FnZSk7XG4gICAgICB9XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBhc3luYyB3YWl0Rm9yVGFibGVBY3RpdmUodGFibGVOYW1lOiBzdHJpbmcpOiBQcm9taXNlPHZvaWQ+IHtcbiAgICBsZXQgYXR0ZW1wdHMgPSAwO1xuICAgIGNvbnN0IG1heEF0dGVtcHRzID0gMzA7XG4gICAgXG4gICAgd2hpbGUgKGF0dGVtcHRzIDwgbWF4QXR0ZW1wdHMpIHtcbiAgICAgIHRyeSB7XG4gICAgICAgIGNvbnN0IHJlc3VsdCA9IGF3YWl0IHRoaXMuY2xpZW50LnNlbmQobmV3IERlc2NyaWJlVGFibGVDb21tYW5kKHsgVGFibGVOYW1lOiB0YWJsZU5hbWUgfSkpO1xuICAgICAgICBpZiAocmVzdWx0LlRhYmxlPy5UYWJsZVN0YXR1cyA9PT0gJ0FDVElWRScpIHtcbiAgICAgICAgICByZXR1cm47XG4gICAgICAgIH1cbiAgICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICAgIC8vIENvbnRpbnVlIHdhaXRpbmdcbiAgICAgIH1cbiAgICAgIFxuICAgICAgYXdhaXQgbmV3IFByb21pc2UocmVzb2x2ZSA9PiBzZXRUaW1lb3V0KHJlc29sdmUsIDEwMDApKTtcbiAgICAgIGF0dGVtcHRzKys7XG4gICAgfVxuICAgIFxuICAgIHRocm93IG5ldyBFcnJvcihgVGFibGUgJHt0YWJsZU5hbWV9IGRpZCBub3QgYmVjb21lIGFjdGl2ZSB3aXRoaW4gJHttYXhBdHRlbXB0c30gc2Vjb25kc2ApO1xuICB9XG5cbiAgYXN5bmMgc2VlZFRoZXJhcGlzdCh0aGVyYXBpc3Q6IFRlc3RUaGVyYXBpc3QpOiBQcm9taXNlPHZvaWQ+IHtcbiAgICBhd2FpdCB0aGlzLmNsaWVudC5zZW5kKG5ldyBQdXRDb21tYW5kKHtcbiAgICAgIFRhYmxlTmFtZTogdGhpcy5jb25maWcudGFibGVOYW1lcy50aGVyYXBpc3RCYXNpY0luZm8sXG4gICAgICBJdGVtOiB0aGVyYXBpc3RcbiAgICB9KSk7XG4gIH1cblxuICBhc3luYyBzZWVkQ2xpZW50KGNsaWVudDogVGVzdENsaWVudCk6IFByb21pc2U8dm9pZD4ge1xuICAgIGF3YWl0IHRoaXMuY2xpZW50LnNlbmQobmV3IFB1dENvbW1hbmQoe1xuICAgICAgVGFibGVOYW1lOiB0aGlzLmNvbmZpZy50YWJsZU5hbWVzLmNsaWVudHMsXG4gICAgICBJdGVtOiBjbGllbnRcbiAgICB9KSk7XG4gIH1cblxuICBhc3luYyBzZWVkQ29uc3VsdGF0aW9uU2VydmljZShzZXJ2aWNlOiBUZXN0Q29uc3VsdGF0aW9uU2VydmljZSk6IFByb21pc2U8dm9pZD4ge1xuICAgIGF3YWl0IHRoaXMuY2xpZW50LnNlbmQobmV3IFB1dENvbW1hbmQoe1xuICAgICAgVGFibGVOYW1lOiB0aGlzLmNvbmZpZy50YWJsZU5hbWVzLmNvbnN1bHRhdGlvblNlcnZpY2VzLFxuICAgICAgSXRlbTogc2VydmljZVxuICAgIH0pKTtcbiAgfVxuXG4gIGFzeW5jIHNlZWRUaGVyYXBpc3RBdmFpbGFiaWxpdHkoYXZhaWxhYmlsaXR5OiBUZXN0VGhlcmFwaXN0QXZhaWxhYmlsaXR5KTogUHJvbWlzZTx2b2lkPiB7XG4gICAgYXdhaXQgdGhpcy5jbGllbnQuc2VuZChuZXcgUHV0Q29tbWFuZCh7XG4gICAgICBUYWJsZU5hbWU6IHRoaXMuY29uZmlnLnRhYmxlTmFtZXMudGhlcmFwaXN0QXZhaWxhYmlsaXR5LFxuICAgICAgSXRlbTogYXZhaWxhYmlsaXR5XG4gICAgfSkpO1xuICB9XG5cbiAgYXN5bmMgY2xlYW51cEFsbFRhYmxlcygpOiBQcm9taXNlPHZvaWQ+IHtcbiAgICBjb25zdCB0YWJsZU5hbWVzID0gT2JqZWN0LnZhbHVlcyh0aGlzLmNvbmZpZy50YWJsZU5hbWVzKTtcbiAgICBcbiAgICBmb3IgKGNvbnN0IHRhYmxlTmFtZSBvZiB0YWJsZU5hbWVzKSB7XG4gICAgICBhd2FpdCB0aGlzLmNsZWFudXBUYWJsZSh0YWJsZU5hbWUpO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgYXN5bmMgY2xlYW51cFRhYmxlKHRhYmxlTmFtZTogc3RyaW5nKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IHNjYW5SZXN1bHQgPSBhd2FpdCB0aGlzLmNsaWVudC5zZW5kKG5ldyBTY2FuQ29tbWFuZCh7XG4gICAgICAgIFRhYmxlTmFtZTogdGFibGVOYW1lXG4gICAgICB9KSk7XG5cbiAgICAgIGlmIChzY2FuUmVzdWx0Lkl0ZW1zICYmIHNjYW5SZXN1bHQuSXRlbXMubGVuZ3RoID4gMCkge1xuICAgICAgICBmb3IgKGNvbnN0IGl0ZW0gb2Ygc2NhblJlc3VsdC5JdGVtcykge1xuICAgICAgICAgIC8vIERldGVybWluZSB0aGUga2V5IHN0cnVjdHVyZSBiYXNlZCBvbiB0YWJsZSBuYW1lXG4gICAgICAgICAgbGV0IGtleTogYW55O1xuICAgICAgICAgIFxuICAgICAgICAgIGlmICh0YWJsZU5hbWUuaW5jbHVkZXMoJ0NvbnN1bHRhdGlvblNlcnZpY2VzJykpIHtcbiAgICAgICAgICAgIGtleSA9IHsgdGhlcmFwaXN0SWQ6IGl0ZW0udGhlcmFwaXN0SWQsIHNlcnZpY2VJZDogaXRlbS5zZXJ2aWNlSWQgfTtcbiAgICAgICAgICB9IGVsc2UgaWYgKHRhYmxlTmFtZS5pbmNsdWRlcygnVGhlcmFwaXN0QXZhaWxhYmlsaXR5JykpIHtcbiAgICAgICAgICAgIGtleSA9IHsgdGhlcmFwaXN0SWQ6IGl0ZW0udGhlcmFwaXN0SWQsIGF2YWlsYWJpbGl0eUlkOiBpdGVtLmF2YWlsYWJpbGl0eUlkIH07XG4gICAgICAgICAgfSBlbHNlIGlmICh0YWJsZU5hbWUuaW5jbHVkZXMoJ1RoZXJhcGlzdCcpKSB7XG4gICAgICAgICAgICBrZXkgPSB7IHRoZXJhcGlzdElkOiBpdGVtLnRoZXJhcGlzdElkIH07XG4gICAgICAgICAgfSBlbHNlIGlmICh0YWJsZU5hbWUuaW5jbHVkZXMoJ0NsaWVudCcpKSB7XG4gICAgICAgICAgICBrZXkgPSB7IGNsaWVudElkOiBpdGVtLmNsaWVudElkIH07XG4gICAgICAgICAgfSBlbHNlIGlmICh0YWJsZU5hbWUuaW5jbHVkZXMoJ0FwcG9pbnRtZW50JykpIHtcbiAgICAgICAgICAgIGtleSA9IHsgYXBwb2ludG1lbnRJZDogaXRlbS5hcHBvaW50bWVudElkIH07XG4gICAgICAgICAgfVxuXG4gICAgICAgICAgaWYgKGtleSkge1xuICAgICAgICAgICAgdHJ5IHtcbiAgICAgICAgICAgICAgYXdhaXQgdGhpcy5jbGllbnQuc2VuZChuZXcgRGVsZXRlQ29tbWFuZCh7XG4gICAgICAgICAgICAgICAgVGFibGVOYW1lOiB0YWJsZU5hbWUsXG4gICAgICAgICAgICAgICAgS2V5OiBrZXlcbiAgICAgICAgICAgICAgfSkpO1xuICAgICAgICAgICAgfSBjYXRjaCAoZGVsZXRlRXJyb3I6IGFueSkge1xuICAgICAgICAgICAgICAvLyBDb250aW51ZSB3aXRoIG5leHQgaXRlbSBldmVuIGlmIGRlbGV0ZSBmYWlsc1xuICAgICAgICAgICAgICBjb25zb2xlLndhcm4oYEZhaWxlZCB0byBkZWxldGUgaXRlbSBmcm9tICR7dGFibGVOYW1lfTpgLCBkZWxldGVFcnJvcj8ubWVzc2FnZSk7XG4gICAgICAgICAgICB9XG4gICAgICAgICAgfVxuICAgICAgICB9XG4gICAgICB9XG4gICAgfSBjYXRjaCAoZXJyb3I6IGFueSkge1xuICAgICAgLy8gU2lsZW50bHkgaWdub3JlIGNsZWFudXAgZXJyb3JzIC0gdGFibGUgbWlnaHQgbm90IGV4aXN0IG9yIGJlIGVtcHR5XG4gICAgICBpZiAoZXJyb3I/Lm5hbWUgIT09ICdSZXNvdXJjZU5vdEZvdW5kRXhjZXB0aW9uJykge1xuICAgICAgICBjb25zb2xlLmRlYnVnKGBDbGVhbnVwIGluZm8gZm9yICR7dGFibGVOYW1lfTpgLCBlcnJvcj8ubWVzc2FnZSk7XG4gICAgICB9XG4gICAgfVxuICB9XG5cbiAgYXN5bmMgdmVyaWZ5VGhlcmFwaXN0RXhpc3RzKHRoZXJhcGlzdElkOiBzdHJpbmcpOiBQcm9taXNlPGJvb2xlYW4+IHtcbiAgICB0cnkge1xuICAgICAgY29uc3QgcmVzdWx0ID0gYXdhaXQgdGhpcy5jbGllbnQuc2VuZChuZXcgU2NhbkNvbW1hbmQoe1xuICAgICAgICBUYWJsZU5hbWU6IHRoaXMuY29uZmlnLnRhYmxlTmFtZXMudGhlcmFwaXN0QmFzaWNJbmZvLFxuICAgICAgICBGaWx0ZXJFeHByZXNzaW9uOiAndGhlcmFwaXN0SWQgPSA6dGhlcmFwaXN0SWQnLFxuICAgICAgICBFeHByZXNzaW9uQXR0cmlidXRlVmFsdWVzOiB7XG4gICAgICAgICAgJzp0aGVyYXBpc3RJZCc6IHRoZXJhcGlzdElkXG4gICAgICAgIH1cbiAgICAgIH0pKTtcbiAgICAgIFxuICAgICAgcmV0dXJuICEhKHJlc3VsdC5JdGVtcyAmJiByZXN1bHQuSXRlbXMubGVuZ3RoID4gMCk7XG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIHJldHVybiBmYWxzZTtcbiAgICB9XG4gIH1cbn0iXX0=