export interface EnvironmentConfig {
    region: string;
    nodeEnv: 'local' | 'development' | 'staging' | 'production';
    rds: {
        instanceClass: string;
        multiAz: boolean;
        backupRetentionDays: number;
        storageGb: number;
        maxStorageGb: number;
        deletionProtection: boolean;
        removalPolicy: 'DESTROY' | 'RETAIN' | 'SNAPSHOT';
    };
    dynamodb: {
        billingMode: 'PAY_PER_REQUEST' | 'PROVISIONED';
        pointInTimeRecovery: boolean;
        removalPolicy: 'DESTROY' | 'RETAIN' | 'SNAPSHOT';
    };
    lambda: {
        runtime: string;
        timeout: number;
        memorySize: number;
        logRetention: number;
        enableXRay: boolean;
    };
    api: {
        throttling: {
            rateLimit: number;
            burstLimit: number;
        };
        logging: {
            level: 'ERROR' | 'INFO' | 'OFF';
            dataTrace: boolean;
        };
    };
    monitoring: {
        enableDetailedMetrics: boolean;
        alarmNotificationEmail?: string;
        errorThreshold: number;
        latencyThreshold: number;
    };
    security: {
        enableWAF: boolean;
        corsOrigins: string[];
    };
    secrets: {
        databaseSecretName: string;
        jwtSecretName: string;
        openaiKeySecretName: string;
    };
}
export declare function getEnvironmentConfig(environment: string): EnvironmentConfig;
export declare function getTableName(baseName: string, environment: string): string;
export declare function getLambdaFunctionName(baseName: string, environment: string): string;
