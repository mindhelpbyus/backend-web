import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
export declare const config: {
    tables: {
        doctorBasicInfo: string;
        doctorProfile: string;
        consultationServices: string;
        doctorAvailability: string;
    };
    aws: {
        region: string;
    };
    cache: {
        defaultTtl: number;
        maxEntries: number;
    };
    app: {
        serviceName: string;
        logLevel: string;
        nodeEnv: string;
    };
    jwt: {
        secret: string;
    };
    api: {
        corsOrigins: string[];
        maxRequestSize: number;
    };
};
export declare const getTableName: (table: keyof typeof config.tables) => string;
export declare const getDynamoDBClient: () => DynamoDBDocumentClient;
//# sourceMappingURL=config.d.ts.map