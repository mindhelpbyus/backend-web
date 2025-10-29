import * as cdk from 'aws-cdk-lib';
import * as sns from 'aws-cdk-lib/aws-sns';
import { Construct } from 'constructs';
import { ApiStack } from './api-stack';
import { EnvironmentConfig } from '../config/environment';
export interface MonitoringStackProps extends cdk.StackProps {
    environment: string;
    config: EnvironmentConfig;
    apiStack: ApiStack;
}
export declare class MonitoringStack extends cdk.Stack {
    readonly alarmTopic?: sns.Topic;
    constructor(scope: Construct, id: string, props: MonitoringStackProps);
    private createLambdaAlarms;
    private createApiGatewayAlarms;
    private createDashboard;
}
