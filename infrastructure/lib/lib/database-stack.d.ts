import * as cdk from 'aws-cdk-lib';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import { Construct } from 'constructs';
import { EnvironmentConfig } from '../config/environment';
export interface DatabaseStackProps extends cdk.StackProps {
    environment: string;
    config: EnvironmentConfig;
}
export declare class DatabaseStack extends cdk.Stack {
    readonly patientsTable: dynamodb.Table;
    readonly doctorsTable: dynamodb.Table;
    readonly appointmentsTable: dynamodb.Table;
    readonly chatSessionsTable: dynamodb.Table;
    readonly websocketConnectionsTable: dynamodb.Table;
    readonly doctorBasicInfoTable: dynamodb.Table;
    readonly doctorProfileTable: dynamodb.Table;
    readonly consultationServicesTable: dynamodb.Table;
    readonly doctorAvailabilityTable: dynamodb.Table;
    constructor(scope: Construct, id: string, props: DatabaseStackProps);
}
