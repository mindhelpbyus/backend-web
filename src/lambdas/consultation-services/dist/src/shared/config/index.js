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
//# sourceMappingURL=index.js.map