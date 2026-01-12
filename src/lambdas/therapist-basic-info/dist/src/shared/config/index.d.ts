/**
 * Unified Configuration Service
 *
 * Provides consistent environment management and DynamoDB client configuration
 * across all Lambda functions in the telehealth platform.
 */
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
export interface EnvironmentConfig {
    nodeEnv: 'local' | 'development' | 'staging' | 'production';
    region: string;
    dynamoDbEndpoint?: string;
    tableNames: {
        doctorBasicInfo: string;
        doctorProfile: string;
        consultationServices: string;
        doctorAvailability: string;
        patients: string;
        appointments: string;
    };
    logging: {
        level: string;
        enableFileLogging: boolean;
    };
    aws: {
        accessKeyId?: string;
        secretAccessKey?: string;
    };
}
export declare class ConfigurationService {
    private static instance;
    private config;
    private dynamoClient;
    private constructor();
    static getInstance(): ConfigurationService;
    private loadConfiguration;
    private validateConfiguration;
    getConfig(): EnvironmentConfig;
    getTableName(table: keyof EnvironmentConfig['tableNames']): string;
    isLocalEnvironment(): boolean;
    isProduction(): boolean;
    getDynamoDBClient(): DynamoDBDocumentClient;
    private createDynamoDBClient;
    refreshClient(): void;
    updateConfig(updates: Partial<EnvironmentConfig>): void;
}
export declare const getConfig: () => EnvironmentConfig;
export declare const getDynamoDBClient: () => DynamoDBDocumentClient;
export declare const getTableName: (table: keyof EnvironmentConfig["tableNames"]) => string;
export declare const isLocalEnvironment: () => boolean;
export declare const isProduction: () => boolean;
//# sourceMappingURL=index.d.ts.map