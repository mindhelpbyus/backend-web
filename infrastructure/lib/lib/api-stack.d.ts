import * as cdk from 'aws-cdk-lib';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as apigateway from 'aws-cdk-lib/aws-apigatewayv2';
import * as iam from 'aws-cdk-lib/aws-iam';
import { Construct } from 'constructs';
import { DatabaseStack } from './database-stack';
import { EnvironmentConfig } from '../config/environment';
export interface ApiStackProps extends cdk.StackProps {
    environment: string;
    config: EnvironmentConfig;
    databaseStack: DatabaseStack;
}
export declare class ApiStack extends cdk.Stack {
    readonly httpApi: apigateway.HttpApi;
    readonly websocketApi: apigateway.WebSocketApi;
    readonly lambdaRole: iam.Role;
    readonly doctorBasicInfoFunction: lambda.Function;
    readonly doctorProfileFunction: lambda.Function;
    readonly consultationServicesFunction: lambda.Function;
    readonly doctorAvailabilityFunction: lambda.Function;
    readonly doctorAggregationFunction: lambda.Function;
    readonly patientsFunction: lambda.Function;
    readonly appointmentsFunction: lambda.Function;
    readonly chatbotFunction: lambda.Function;
    readonly websocketChatbotFunction: lambda.Function;
    readonly doctorsFunction: lambda.Function;
    constructor(scope: Construct, id: string, props: ApiStackProps);
    private createLambdaFunction;
    private addHttpApiRoutes;
    private addWebSocketApiRoutes;
}
