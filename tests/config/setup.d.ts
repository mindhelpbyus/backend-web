import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
declare global {
    var testDynamoClient: DynamoDBDocumentClient;
    var testConfig: {
        dynamoEndpoint: string;
        region: string;
        tableNames: {
            therapistBasicInfo: string;
            therapistProfile: string;
            consultationServices: string;
            therapistAvailability: string;
            clients: string;
            appointments: string;
        };
    };
}
