import * as cdk from 'aws-cdk-lib';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as rds from 'aws-cdk-lib/aws-rds';
import * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import { Construct } from 'constructs';
import { EnvironmentConfig } from '../config/environment';
export interface DatabaseStackProps extends cdk.StackProps {
    environment: string;
    config: EnvironmentConfig;
}
export declare class DatabaseStack extends cdk.Stack {
    readonly vpc: ec2.Vpc;
    readonly rdsInstance: rds.DatabaseInstance;
    readonly rdsProxy: rds.DatabaseProxy;
    readonly dbCredentials: secretsmanager.Secret;
    readonly lambdaSecurityGroup: ec2.SecurityGroup;
    readonly chatSessionsTable: dynamodb.Table;
    readonly websocketConnectionsTable: dynamodb.Table;
    constructor(scope: Construct, id: string, props: DatabaseStackProps);
}
