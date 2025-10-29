import * as cdk from 'aws-cdk-lib';
import { Construct } from 'constructs';
import { DatabaseStack } from './database-stack';
import { ApiStack } from './api-stack';
import { MonitoringStack } from './monitoring-stack';
import { EnvironmentConfig } from '../config/environment';
export interface TelehealthStackProps extends cdk.StackProps {
    environment: string;
    config: EnvironmentConfig;
}
/**
 * Main Telehealth Stack that orchestrates all sub-stacks
 * This is kept for backward compatibility but the new approach uses separate stacks
 */
export declare class TelehealthStack extends cdk.Stack {
    readonly databaseStack: DatabaseStack;
    readonly apiStack: ApiStack;
    readonly monitoringStack: MonitoringStack;
    constructor(scope: Construct, id: string, props: TelehealthStackProps);
}
