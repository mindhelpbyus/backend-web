"use strict";
/**
 * Unified Configuration Service
 *
 * Provides consistent environment management and DynamoDB client configuration
 * across all Lambda functions in the telehealth platform.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.isProduction = exports.isLocalEnvironment = exports.getTableName = exports.getDynamoDBClient = exports.getConfig = exports.ConfigurationService = void 0;
const client_dynamodb_1 = require("@aws-sdk/client-dynamodb");
const lib_dynamodb_1 = require("@aws-sdk/lib-dynamodb");
class ConfigurationService {
    constructor() {
        this.dynamoClient = null;
        this.config = this.loadConfiguration();
        this.validateConfiguration();
    }
    static getInstance() {
        if (!ConfigurationService.instance) {
            ConfigurationService.instance = new ConfigurationService();
        }
        return ConfigurationService.instance;
    }
    loadConfiguration() {
        const nodeEnv = (process.env.NODE_ENV || 'development');
        return {
            nodeEnv,
            region: process.env.AWS_REGION || process.env.REGION || 'us-east-1',
            dynamoDbEndpoint: process.env.DYNAMODB_ENDPOINT,
            tableNames: {
                doctorBasicInfo: process.env.DOCTOR_BASIC_INFO_TABLE || 'DoctorBasicInfoTable',
                doctorProfile: process.env.DOCTOR_PROFILE_TABLE || 'DoctorProfileTable',
                consultationServices: process.env.CONSULTATION_SERVICES_TABLE || 'ConsultationServicesTable',
                doctorAvailability: process.env.DOCTOR_AVAILABILITY_TABLE || 'DoctorAvailabilityTable',
                patients: process.env.PATIENTS_TABLE || 'PatientsTable',
                appointments: process.env.APPOINTMENTS_TABLE || 'AppointmentsTable',
            },
            logging: {
                level: process.env.LOG_LEVEL || 'INFO',
                enableFileLogging: process.env.ENABLE_FILE_LOGGING === 'true',
            },
            aws: {
                accessKeyId: process.env.AWS_ACCESS_KEY_ID,
                secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
            },
        };
    }
    validateConfiguration() {
        const required = ['region'];
        const missing = required.filter(key => !this.config[key]);
        if (missing.length > 0) {
            throw new Error(`Missing required configuration: ${missing.join(', ')}`);
        }
    }
    getConfig() {
        return { ...this.config };
    }
    getTableName(table) {
        return this.config.tableNames[table];
    }
    isLocalEnvironment() {
        return this.config.nodeEnv === 'local' || !!this.config.dynamoDbEndpoint;
    }
    isProduction() {
        return this.config.nodeEnv === 'production';
    }
    getDynamoDBClient() {
        if (!this.dynamoClient) {
            this.dynamoClient = this.createDynamoDBClient();
        }
        return this.dynamoClient;
    }
    createDynamoDBClient() {
        const clientConfig = {
            region: this.config.region,
        };
        // Configure for local development
        if (this.isLocalEnvironment()) {
            if (this.config.dynamoDbEndpoint) {
                clientConfig.endpoint = this.config.dynamoDbEndpoint;
            }
            // Set dummy credentials for local development
            clientConfig.credentials = {
                accessKeyId: this.config.aws.accessKeyId || 'dummy',
                secretAccessKey: this.config.aws.secretAccessKey || 'dummy',
            };
        }
        const client = new client_dynamodb_1.DynamoDBClient(clientConfig);
        return lib_dynamodb_1.DynamoDBDocumentClient.from(client, {
            marshallOptions: {
                convertEmptyValues: false,
                removeUndefinedValues: true,
                convertClassInstanceToMap: false,
            },
            unmarshallOptions: {
                wrapNumbers: false,
            },
        });
    }
    refreshClient() {
        this.dynamoClient = null;
    }
    updateConfig(updates) {
        this.config = { ...this.config, ...updates };
        this.refreshClient();
    }
}
exports.ConfigurationService = ConfigurationService;
// Convenience functions for common usage patterns
const getConfig = () => {
    return ConfigurationService.getInstance().getConfig();
};
exports.getConfig = getConfig;
const getDynamoDBClient = () => {
    return ConfigurationService.getInstance().getDynamoDBClient();
};
exports.getDynamoDBClient = getDynamoDBClient;
const getTableName = (table) => {
    return ConfigurationService.getInstance().getTableName(table);
};
exports.getTableName = getTableName;
const isLocalEnvironment = () => {
    return ConfigurationService.getInstance().isLocalEnvironment();
};
exports.isLocalEnvironment = isLocalEnvironment;
const isProduction = () => {
    return ConfigurationService.getInstance().isProduction();
};
exports.isProduction = isProduction;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiaW5kZXguanMiLCJzb3VyY2VSb290IjoiIiwic291cmNlcyI6WyJpbmRleC50cyJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiO0FBQUE7Ozs7O0dBS0c7OztBQUVILDhEQUEwRDtBQUMxRCx3REFBK0Q7QUF3Qi9ELE1BQWEsb0JBQW9CO0lBSy9CO1FBRlEsaUJBQVksR0FBa0MsSUFBSSxDQUFDO1FBR3pELElBQUksQ0FBQyxNQUFNLEdBQUcsSUFBSSxDQUFDLGlCQUFpQixFQUFFLENBQUM7UUFDdkMsSUFBSSxDQUFDLHFCQUFxQixFQUFFLENBQUM7SUFDL0IsQ0FBQztJQUVNLE1BQU0sQ0FBQyxXQUFXO1FBQ3ZCLElBQUksQ0FBQyxvQkFBb0IsQ0FBQyxRQUFRLEVBQUUsQ0FBQztZQUNuQyxvQkFBb0IsQ0FBQyxRQUFRLEdBQUcsSUFBSSxvQkFBb0IsRUFBRSxDQUFDO1FBQzdELENBQUM7UUFDRCxPQUFPLG9CQUFvQixDQUFDLFFBQVEsQ0FBQztJQUN2QyxDQUFDO0lBRU8saUJBQWlCO1FBQ3ZCLE1BQU0sT0FBTyxHQUFHLENBQUMsT0FBTyxDQUFDLEdBQUcsQ0FBQyxRQUFRLElBQUksYUFBYSxDQUFpQyxDQUFDO1FBRXhGLE9BQU87WUFDTCxPQUFPO1lBQ1AsTUFBTSxFQUFFLE9BQU8sQ0FBQyxHQUFHLENBQUMsVUFBVSxJQUFJLE9BQU8sQ0FBQyxHQUFHLENBQUMsTUFBTSxJQUFJLFdBQVc7WUFDbkUsZ0JBQWdCLEVBQUUsT0FBTyxDQUFDLEdBQUcsQ0FBQyxpQkFBaUI7WUFDL0MsVUFBVSxFQUFFO2dCQUNWLGVBQWUsRUFBRSxPQUFPLENBQUMsR0FBRyxDQUFDLHVCQUF1QixJQUFJLHNCQUFzQjtnQkFDOUUsYUFBYSxFQUFFLE9BQU8sQ0FBQyxHQUFHLENBQUMsb0JBQW9CLElBQUksb0JBQW9CO2dCQUN2RSxvQkFBb0IsRUFBRSxPQUFPLENBQUMsR0FBRyxDQUFDLDJCQUEyQixJQUFJLDJCQUEyQjtnQkFDNUYsa0JBQWtCLEVBQUUsT0FBTyxDQUFDLEdBQUcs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RUFBRSxDQUFDLFlBQVksRUFBRSxDQUFDO0FBQzNELENBQUMsQ0FBQztBQUZXLFFBQUEsWUFBWSxnQkFFdkIiLCJzb3VyY2VzQ29udGVudCI6WyIvKipcbiAqIFVuaWZpZWQgQ29uZmlndXJhdGlvbiBTZXJ2aWNlXG4gKiBcbiAqIFByb3ZpZGVzIGNvbnNpc3RlbnQgZW52aXJvbm1lbnQgbWFuYWdlbWVudCBhbmQgRHluYW1vREIgY2xpZW50IGNvbmZpZ3VyYXRpb25cbiAqIGFjcm9zcyBhbGwgTGFtYmRhIGZ1bmN0aW9ucyBpbiB0aGUgdGVsZWhlYWx0aCBwbGF0Zm9ybS5cbiAqL1xuXG5pbXBvcnQgeyBEeW5hbW9EQkNsaWVudCB9IGZyb20gXCJAYXdzLXNkay9jbGllbnQtZHluYW1vZGJcIjtcbmltcG9ydCB7IER5bmFtb0RCRG9jdW1lbnRDbGllbnQgfSBmcm9tIFwiQGF3cy1zZGsvbGliLWR5bmFtb2RiXCI7XG5cbmV4cG9ydCBpbnRlcmZhY2UgRW52aXJvbm1lbnRDb25maWcge1xuICBub2RlRW52OiAnbG9jYWwnIHwgJ2RldmVsb3BtZW50JyB8ICdzdGFnaW5nJyB8ICdwcm9kdWN0aW9uJztcbiAgcmVnaW9uOiBzdHJpbmc7XG4gIGR5bmFtb0RiRW5kcG9pbnQ/OiBzdHJpbmc7XG4gIHRhYmxlTmFtZXM6IHtcbiAgICBkb2N0b3JCYXNpY0luZm86IHN0cmluZztcbiAgICBkb2N0b3JQcm9maWxlOiBzdHJpbmc7XG4gICAgY29uc3VsdGF0aW9uU2VydmljZXM6IHN0cmluZztcbiAgICBkb2N0b3JBdmFpbGFiaWxpdHk6IHN0cmluZztcbiAgICBwYXRpZW50czogc3RyaW5nO1xuICAgIGFwcG9pbnRtZW50czogc3RyaW5nO1xuICB9O1xuICBsb2dnaW5nOiB7XG4gICAgbGV2ZWw6IHN0cmluZztcbiAgICBlbmFibGVGaWxlTG9nZ2luZzogYm9vbGVhbjtcbiAgfTtcbiAgYXdzOiB7XG4gICAgYWNjZXNzS2V5SWQ/OiBzdHJpbmc7XG4gICAgc2VjcmV0QWNjZXNzS2V5Pzogc3RyaW5nO1xuICB9O1xufVxuXG5leHBvcnQgY2xhc3MgQ29uZmlndXJhdGlvblNlcnZpY2Uge1xuICBwcml2YXRlIHN0YXRpYyBpbnN0YW5jZTogQ29uZmlndXJhdGlvblNlcnZpY2U7XG4gIHByaXZhdGUgY29uZmlnOiBFbnZpcm9ubWVudENvbmZpZztcbiAgcHJpdmF0ZSBkeW5hbW9DbGllbnQ6IER5bmFtb0RCRG9jdW1lbnRDbGllbnQgfCBudWxsID0gbnVsbDtcblxuICBwcml2YXRlIGNvbnN0cnVjdG9yKCkge1xuICAgIHRoaXMuY29uZmlnID0gdGhpcy5sb2FkQ29uZmlndXJhdGlvbigpO1xuICAgIHRoaXMudmFsaWRhdGVDb25maWd1cmF0aW9uKCk7XG4gIH1cblxuICBwdWJsaWMgc3RhdGljIGdldEluc3RhbmNlKCk6IENvbmZpZ3VyYXRpb25TZXJ2aWNlIHtcbiAgICBpZiAoIUNvbmZpZ3VyYXRpb25TZXJ2aWNlLmluc3RhbmNlKSB7XG4gICAgICBDb25maWd1cmF0aW9uU2VydmljZS5pbnN0YW5jZSA9IG5ldyBDb25maWd1cmF0aW9uU2VydmljZSgpO1xuICAgIH1cbiAgICByZXR1cm4gQ29uZmlndXJhdGlvblNlcnZpY2UuaW5zdGFuY2U7XG4gIH1cblxuICBwcml2YXRlIGxvYWRDb25maWd1cmF0aW9uKCk6IEVudmlyb25tZW50Q29uZmlnIHtcbiAgICBjb25zdCBub2RlRW52ID0gKHByb2Nlc3MuZW52Lk5PREVfRU5WIHx8ICdkZXZlbG9wbWVudCcpIGFzIEVudmlyb25tZW50Q29uZmlnWydub2RlRW52J107XG4gICAgXG4gICAgcmV0dXJuIHtcbiAgICAgIG5vZGVFbnYsXG4gICAgICByZWdpb246IHByb2Nlc3MuZW52LkFXU19SRUdJT04gfHwgcHJvY2Vzcy5lbnYuUkVHSU9OIHx8ICd1cy1lYXN0LTEnLFxuICAgICAgZHluYW1vRGJFbmRwb2ludDogcHJvY2Vzcy5lbnYuRFlOQU1PREJfRU5EUE9JTlQsXG4gICAgICB0YWJsZU5hbWVzOiB7XG4gICAgICAgIGRvY3RvckJhc2ljSW5mbzogcHJvY2Vzcy5lbnYuRE9DVE9SX0JBU0lDX0lORk9fVEFCTEUgfHwgJ0RvY3RvckJhc2ljSW5mb1RhYmxlJyxcbiAgICAgICAgZG9jdG9yUHJvZmlsZTogcHJvY2Vzcy5lbnYuRE9DVE9SX1BST0ZJTEVfVEFCTEUgfHwgJ0RvY3RvclByb2ZpbGVUYWJsZScsXG4gICAgICAgIGNvbnN1bHRhdGlvblNlcnZpY2VzOiBwcm9jZXNzLmVudi5DT05TVUxUQVRJT05fU0VSVklDRVNfVEFCTEUgfHwgJ0NvbnN1bHRhdGlvblNlcnZpY2VzVGFibGUnLFxuICAgICAgICBkb2N0b3JBdmFpbGFiaWxpdHk6IHByb2Nlc3MuZW52LkRPQ1RPUl9BVkFJTEFCSUxJVFlfVEFCTEUgfHwgJ0RvY3RvckF2YWlsYWJpbGl0eVRhYmxlJyxcbiAgICAgICAgcGF0aWVudHM6IHByb2Nlc3MuZW52LlBBVElFTlRTX1RBQkxFIHx8ICdQYXRpZW50c1RhYmxlJyxcbiAgICAgICAgYXBwb2ludG1lbnRzOiBwcm9jZXNzLmVudi5BUFBPSU5UTUVOVFNfVEFCTEUgfHwgJ0FwcG9pbnRtZW50c1RhYmxlJyxcbiAgICAgIH0sXG4gICAgICBsb2dnaW5nOiB7XG4gICAgICAgIGxldmVsOiBwcm9jZXNzLmVudi5MT0dfTEVWRUwgfHwgJ0lORk8nLFxuICAgICAgICBlbmFibGVGaWxlTG9nZ2luZzogcHJvY2Vzcy5lbnYuRU5BQkxFX0ZJTEVfTE9HR0lORyA9PT0gJ3RydWUnLFxuICAgICAgfSxcbiAgICAgIGF3czoge1xuICAgICAgICBhY2Nlc3NLZXlJZDogcHJvY2Vzcy5lbnYuQVdTX0FDQ0VTU19LRVlfSUQsXG4gICAgICAgIHNlY3JldEFjY2Vzc0tleTogcHJvY2Vzcy5lbnYuQVdTX1NFQ1JFVF9BQ0NFU1NfS0VZLFxuICAgICAgfSxcbiAgICB9O1xuICB9XG5cbiAgcHJpdmF0ZSB2YWxpZGF0ZUNvbmZpZ3VyYXRpb24oKTogdm9pZCB7XG4gICAgY29uc3QgcmVxdWlyZWQgPSBbJ3JlZ2lvbiddO1xuICAgIGNvbnN0IG1pc3NpbmcgPSByZXF1aXJlZC5maWx0ZXIoa2V5ID0+ICF0aGlzLmNvbmZpZ1trZXkgYXMga2V5b2YgRW52aXJvbm1lbnRDb25maWddKTtcbiAgICBcbiAgICBpZiAobWlzc2luZy5sZW5ndGggPiAwKSB7XG4gICAgICB0aHJvdyBuZXcgRXJyb3IoYE1pc3NpbmcgcmVxdWlyZWQgY29uZmlndXJhdGlvbjogJHttaXNzaW5nLmpvaW4oJywgJyl9YCk7XG4gICAgfVxuICB9XG5cbiAgcHVibGljIGdldENvbmZpZygpOiBFbnZpcm9ubWVudENvbmZpZyB7XG4gICAgcmV0dXJuIHsgLi4udGhpcy5jb25maWcgfTtcbiAgfVxuXG4gIHB1YmxpYyBnZXRUYWJsZU5hbWUodGFibGU6IGtleW9mIEVudmlyb25tZW50Q29uZmlnWyd0YWJsZU5hbWVzJ10pOiBzdHJpbmcge1xuICAgIHJldHVybiB0aGlzLmNvbmZpZy50YWJsZU5hbWVzW3RhYmxlXTtcbiAgfVxuXG4gIHB1YmxpYyBpc0xvY2FsRW52aXJvbm1lbnQoKTogYm9vbGVhbiB7XG4gICAgcmV0dXJuIHRoaXMuY29uZmlnLm5vZGVFbnYgPT09ICdsb2NhbCcgfHwgISF0aGlzLmNvbmZpZy5keW5hbW9EYkVuZHBvaW50O1xuICB9XG5cbiAgcHVibGljIGlzUHJvZHVjdGlvbigpOiBib29sZWFuIHtcbiAgICByZXR1cm4gdGhpcy5jb25maWcubm9kZUVudiA9PT0gJ3Byb2R1Y3Rpb24nO1xuICB9XG5cbiAgcHVibGljIGdldER5bmFtb0RCQ2xpZW50KCk6IER5bmFtb0RCRG9jdW1lbnRDbGllbnQge1xuICAgIGlmICghdGhpcy5keW5hbW9DbGllbnQpIHtcbiAgICAgIHRoaXMuZHluYW1vQ2xpZW50ID0gdGhpcy5jcmVhdGVEeW5hbW9EQkNsaWVudCgpO1xuICAgIH1cbiAgICByZXR1cm4gdGhpcy5keW5hbW9DbGllbnQ7XG4gIH1cblxuICBwcml2YXRlIGNyZWF0ZUR5bmFtb0RCQ2xpZW50KCk6IER5bmFtb0RCRG9jdW1lbnRDbGllbnQge1xuICAgIGNvbnN0IGNsaWVudENvbmZpZzogYW55ID0ge1xuICAgICAgcmVnaW9uOiB0aGlzLmNvbmZpZy5yZWdpb24sXG4gICAgfTtcblxuICAgIC8vIENvbmZpZ3VyZSBmb3IgbG9jYWwgZGV2ZWxvcG1lbnRcbiAgICBpZiAodGhpcy5pc0xvY2FsRW52aXJvbm1lbnQoKSkge1xuICAgICAgaWYgKHRoaXMuY29uZmlnLmR5bmFtb0RiRW5kcG9pbnQpIHtcbiAgICAgICAgY2xpZW50Q29uZmlnLmVuZHBvaW50ID0gdGhpcy5jb25maWcuZHluYW1vRGJFbmRwb2ludDtcbiAgICAgIH1cbiAgICAgIFxuICAgICAgLy8gU2V0IGR1bW15IGNyZWRlbnRpYWxzIGZvciBsb2NhbCBkZXZlbG9wbWVudFxuICAgICAgY2xpZW50Q29uZmlnLmNyZWRlbnRpYWxzID0ge1xuICAgICAgICBhY2Nlc3NLZXlJZDogdGhpcy5jb25maWcuYXdzLmFjY2Vzc0tleUlkIHx8ICdkdW1teScsXG4gICAgICAgIHNlY3JldEFjY2Vzc0tleTogdGhpcy5jb25maWcuYXdzLnNlY3JldEFjY2Vzc0tleSB8fCAnZHVtbXknLFxuICAgICAgfTtcbiAgICB9XG5cbiAgICBjb25zdCBjbGllbnQgPSBuZXcgRHluYW1vREJDbGllbnQoY2xpZW50Q29uZmlnKTtcbiAgICBcbiAgICByZXR1cm4gRHluYW1vREJEb2N1bWVudENsaWVudC5mcm9tKGNsaWVudCwge1xuICAgICAgbWFyc2hhbGxPcHRpb25zOiB7XG4gICAgICAgIGNvbnZlcnRFbXB0eVZhbHVlczogZmFsc2UsXG4gICAgICAgIHJlbW92ZVVuZGVmaW5lZFZhbHVlczogdHJ1ZSxcbiAgICAgICAgY29udmVydENsYXNzSW5zdGFuY2VUb01hcDogZmFsc2UsXG4gICAgICB9LFxuICAgICAgdW5tYXJzaGFsbE9wdGlvbnM6IHtcbiAgICAgICAgd3JhcE51bWJlcnM6IGZhbHNlLFxuICAgICAgfSxcbiAgICB9KTtcbiAgfVxuXG4gIHB1YmxpYyByZWZyZXNoQ2xpZW50KCk6IHZvaWQge1xuICAgIHRoaXMuZHluYW1vQ2xpZW50ID0gbnVsbDtcbiAgfVxuXG4gIHB1YmxpYyB1cGRhdGVDb25maWcodXBkYXRlczogUGFydGlhbDxFbnZpcm9ubWVudENvbmZpZz4pOiB2b2lkIHtcbiAgICB0aGlzLmNvbmZpZyA9IHsgLi4udGhpcy5jb25maWcsIC4uLnVwZGF0ZXMgfTtcbiAgICB0aGlzLnJlZnJlc2hDbGllbnQoKTtcbiAgfVxufVxuXG4vLyBDb252ZW5pZW5jZSBmdW5jdGlvbnMgZm9yIGNvbW1vbiB1c2FnZSBwYXR0ZXJuc1xuZXhwb3J0IGNvbnN0IGdldENvbmZpZyA9ICgpOiBFbnZpcm9ubWVudENvbmZpZyA9PiB7XG4gIHJldHVybiBDb25maWd1cmF0aW9uU2VydmljZS5nZXRJbnN0YW5jZSgpLmdldENvbmZpZygpO1xufTtcblxuZXhwb3J0IGNvbnN0IGdldER5bmFtb0RCQ2xpZW50ID0gKCk6IER5bmFtb0RCRG9jdW1lbnRDbGllbnQgPT4ge1xuICByZXR1cm4gQ29uZmlndXJhdGlvblNlcnZpY2UuZ2V0SW5zdGFuY2UoKS5nZXREeW5hbW9EQkNsaWVudCgpO1xufTtcblxuZXhwb3J0IGNvbnN0IGdldFRhYmxlTmFtZSA9ICh0YWJsZToga2V5b2YgRW52aXJvbm1lbnRDb25maWdbJ3RhYmxlTmFtZXMnXSk6IHN0cmluZyA9PiB7XG4gIHJldHVybiBDb25maWd1cmF0aW9uU2VydmljZS5nZXRJbnN0YW5jZSgpLmdldFRhYmxlTmFtZSh0YWJsZSk7XG59O1xuXG5leHBvcnQgY29uc3QgaXNMb2NhbEVudmlyb25tZW50ID0gKCk6IGJvb2xlYW4gPT4ge1xuICByZXR1cm4gQ29uZmlndXJhdGlvblNlcnZpY2UuZ2V0SW5zdGFuY2UoKS5pc0xvY2FsRW52aXJvbm1lbnQoKTtcbn07XG5cbmV4cG9ydCBjb25zdCBpc1Byb2R1Y3Rpb24gPSAoKTogYm9vbGVhbiA9PiB7XG4gIHJldHVybiBDb25maWd1cmF0aW9uU2VydmljZS5nZXRJbnN0YW5jZSgpLmlzUHJvZHVjdGlvbigpO1xufTsiXX0=