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
/**
 * API Stack — defines all Lambda functions and API Gateway routes.
 *
 * Lambda function names are aligned to the actual directories under
 * src/lambdas/ so that CodeUri paths resolve correctly:
 *   clients, therapists, therapist-profile, therapist-availability,
 *   therapist-search, therapist-aggregation, consultation-services,
 *   appointments, clinical-notes, chatbot, chatbot-websocket
 */
export declare class ApiStack extends cdk.Stack {
    readonly httpApi: apigateway.HttpApi;
    readonly websocketApi: apigateway.WebSocketApi;
    readonly lambdaRole: iam.Role;
    readonly clientsFunction: lambda.Function;
    readonly therapistsFunction: lambda.Function;
    readonly therapistProfileFunction: lambda.Function;
    readonly therapistAvailabilityFunction: lambda.Function;
    readonly therapistSearchFunction: lambda.Function;
    readonly therapistAggregationFunction: lambda.Function;
    readonly consultationServicesFunction: lambda.Function;
    readonly appointmentsFunction: lambda.Function;
    readonly clinicalNotesFunction: lambda.Function;
    readonly chatbotFunction: lambda.Function;
    readonly websocketChatbotFunction: lambda.Function;
    constructor(scope: Construct, id: string, props: ApiStackProps);
    private createLambdaFunction;
    private addHttpApiRoutes;
    private addWebSocketApiRoutes;
}
