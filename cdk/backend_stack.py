from aws_cdk import (
    Stack,
    aws_dynamodb as dynamodb,
    aws_lambda as _lambda,
    aws_apigatewayv2 as apigw,
    aws_apigatewayv2_integrations as apigw_integrations,
    aws_iam as iam,
    aws_logs as logs,
    aws_cloudwatch as cloudwatch,
    Duration,
    RemovalPolicy,
    CfnOutput
)
from constructs import Construct
import os
import subprocess
import shutil

class TelehealthBackendStack(Stack):
    def __init__(self, scope: Construct, construct_id: str, **kwargs) -> None:
        super().__init__(scope, construct_id, **kwargs)

        patients_table = dynamodb.Table(
            self, "PatientsTable",
            table_name="PatientsTable",
            partition_key=dynamodb.Attribute(
                name="patientId",
                type=dynamodb.AttributeType.STRING
            ),
            billing_mode=dynamodb.BillingMode.PAY_PER_REQUEST,
            removal_policy=RemovalPolicy.DESTROY,
            point_in_time_recovery=True
        )

        patients_table.add_global_secondary_index(
            index_name="email-index",
            partition_key=dynamodb.Attribute(
                name="email",
                type=dynamodb.AttributeType.STRING
            ),
            sort_key=dynamodb.Attribute(
                name="createdAt",
                type=dynamodb.AttributeType.STRING
            )
        )

        # Create Doctors Table (legacy - will be replaced by normalized tables)
        doctors_table = dynamodb.Table(
            self, "DoctorsTable",
            table_name="DoctorsTable",
            partition_key=dynamodb.Attribute(
                name="doctorId",
                type=dynamodb.AttributeType.STRING
            ),
            billing_mode=dynamodb.BillingMode.PAY_PER_REQUEST,
            removal_policy=RemovalPolicy.DESTROY,
            point_in_time_recovery=True
        )

        # Add GSI for email-based lookups
        doctors_table.add_global_secondary_index(
            index_name="email-index",
            partition_key=dynamodb.Attribute(
                name="email",
                type=dynamodb.AttributeType.STRING
            ),
            sort_key=dynamodb.Attribute(
                name="createdAt",
                type=dynamodb.AttributeType.STRING
            )
        )

        # Add GSI for specialization-based lookups
        doctors_table.add_global_secondary_index(
            index_name="specialization-index",
            partition_key=dynamodb.Attribute(
                name="specialization",
                type=dynamodb.AttributeType.STRING
            ),
            sort_key=dynamodb.Attribute(
                name="createdAt",
                type=dynamodb.AttributeType.STRING
            )
        )

        # Create DoctorBasicInfo Table (normalized schema)
        doctor_basic_info_table = dynamodb.Table(
            self, "DoctorBasicInfoTable",
            table_name="DoctorBasicInfoTable",
            partition_key=dynamodb.Attribute(
                name="doctorId",
                type=dynamodb.AttributeType.STRING
            ),
            billing_mode=dynamodb.BillingMode.PAY_PER_REQUEST,
            removal_policy=RemovalPolicy.DESTROY,
            point_in_time_recovery=True
        )

        # Add GSI for location and rating lookups
        doctor_basic_info_table.add_global_secondary_index(
            index_name="location-index",
            partition_key=dynamodb.Attribute(
                name="location",
                type=dynamodb.AttributeType.STRING
            ),
            sort_key=dynamodb.Attribute(
                name="rating",
                type=dynamodb.AttributeType.NUMBER
            )
        )

        # Add GSI for rating-based lookups
        doctor_basic_info_table.add_global_secondary_index(
            index_name="rating-index",
            partition_key=dynamodb.Attribute(
                name="rating",
                type=dynamodb.AttributeType.NUMBER
            ),
            sort_key=dynamodb.Attribute(
                name="yearsExperience",
                type=dynamodb.AttributeType.NUMBER
            )
        )

        # Create DoctorProfile Table (normalized schema)
        doctor_profile_table = dynamodb.Table(
            self, "DoctorProfileTable",
            table_name="DoctorProfileTable",
            partition_key=dynamodb.Attribute(
                name="doctorId",
                type=dynamodb.AttributeType.STRING
            ),
            billing_mode=dynamodb.BillingMode.PAY_PER_REQUEST,
            removal_policy=RemovalPolicy.DESTROY,
            point_in_time_recovery=True
        )

        # Add GSI for specialty-based searches
        doctor_profile_table.add_global_secondary_index(
            index_name="specialty-index",
            partition_key=dynamodb.Attribute(
                name="specialty",
                type=dynamodb.AttributeType.STRING
            ),
            sort_key=dynamodb.Attribute(
                name="createdAt",
                type=dynamodb.AttributeType.STRING
            )
        )

        # Create ConsultationServices Table (normalized schema)
        consultation_services_table = dynamodb.Table(
            self, "ConsultationServicesTable",
            table_name="ConsultationServicesTable",
            partition_key=dynamodb.Attribute(
                name="serviceId",
                type=dynamodb.AttributeType.STRING
            ),
            billing_mode=dynamodb.BillingMode.PAY_PER_REQUEST,
            removal_policy=RemovalPolicy.DESTROY,
            point_in_time_recovery=True
        )

        # Add GSI for doctor-services lookups
        consultation_services_table.add_global_secondary_index(
            index_name="doctor-services-index",
            partition_key=dynamodb.Attribute(
                name="doctorId",
                type=dynamodb.AttributeType.STRING
            ),
            sort_key=dynamodb.Attribute(
                name="isEnabled",
                type=dynamodb.AttributeType.STRING
            )
        )

        # Add GSI for service-type lookups
        consultation_services_table.add_global_secondary_index(
            index_name="service-type-index",
            partition_key=dynamodb.Attribute(
                name="type",
                type=dynamodb.AttributeType.STRING
            ),
            sort_key=dynamodb.Attribute(
                name="pricePerHour",
                type=dynamodb.AttributeType.NUMBER
            )
        )

        # Create DoctorAvailability Table (normalized schema)
        doctor_availability_table = dynamodb.Table(
            self, "DoctorAvailabilityTable",
            table_name="DoctorAvailabilityTable",
            partition_key=dynamodb.Attribute(
                name="availabilityId",
                type=dynamodb.AttributeType.STRING
            ),
            billing_mode=dynamodb.BillingMode.PAY_PER_REQUEST,
            removal_policy=RemovalPolicy.DESTROY,
            point_in_time_recovery=True
        )

        # Add GSI for doctor and date lookups
        doctor_availability_table.add_global_secondary_index(
            index_name="doctor-availability-index",
            partition_key=dynamodb.Attribute(
                name="doctorId",
                type=dynamodb.AttributeType.STRING
            ),
            sort_key=dynamodb.Attribute(
                name="specificDate",
                type=dynamodb.AttributeType.STRING
            )
        )

        # Add GSI for available slots lookups
        doctor_availability_table.add_global_secondary_index(
            index_name="available-slots-index",
            partition_key=dynamodb.Attribute(
                name="doctorId",
                type=dynamodb.AttributeType.STRING
            ),
            sort_key=dynamodb.Attribute(
                name="isRecurring",
                type=dynamodb.AttributeType.STRING
            )
        )

        # Create Appointments Table
        appointments_table = dynamodb.Table(
            self, "AppointmentsTable",
            table_name="AppointmentsTable",
            partition_key=dynamodb.Attribute(
                name="appointmentId",
                type=dynamodb.AttributeType.STRING
            ),
            billing_mode=dynamodb.BillingMode.PAY_PER_REQUEST,
            removal_policy=RemovalPolicy.DESTROY,
            point_in_time_recovery=True
        )

        # Create Chat Sessions Table
        chat_sessions_table = dynamodb.Table(
            self, "ChatSessionsTable",
            table_name="ChatSessionsTable",
            partition_key=dynamodb.Attribute(
                name="sessionId",
                type=dynamodb.AttributeType.STRING
            ),
            billing_mode=dynamodb.BillingMode.PAY_PER_REQUEST,
            removal_policy=RemovalPolicy.DESTROY,
            point_in_time_recovery=True
        )

        # Create WebSocket Connections Table
        websocket_connections_table = dynamodb.Table(
            self, "WebSocketConnectionsTable",
            table_name="WebSocketConnectionsTable",
            partition_key=dynamodb.Attribute(
                name="connectionId",
                type=dynamodb.AttributeType.STRING
            ),
            billing_mode=dynamodb.BillingMode.PAY_PER_REQUEST,
            removal_policy=RemovalPolicy.DESTROY,
            point_in_time_recovery=True
        )

        # Add GSI for patient-based lookups
        appointments_table.add_global_secondary_index(
            index_name="patient-index",
            partition_key=dynamodb.Attribute(
                name="patientId",
                type=dynamodb.AttributeType.STRING
            ),
            sort_key=dynamodb.Attribute(
                name="scheduleDate",
                type=dynamodb.AttributeType.STRING
            )
        )

        # Add GSI for doctor-based lookups
        appointments_table.add_global_secondary_index(
            index_name="doctor-index",
            partition_key=dynamodb.Attribute(
                name="doctorId",
                type=dynamodb.AttributeType.STRING
            ),
            sort_key=dynamodb.Attribute(
                name="scheduleDate",
                type=dynamodb.AttributeType.STRING
            )
        )

        # Add GSI for status-based lookups
        appointments_table.add_global_secondary_index(
            index_name="status-index",
            partition_key=dynamodb.Attribute(
                name="appointmentStatus",
                type=dynamodb.AttributeType.STRING
            ),
            sort_key=dynamodb.Attribute(
                name="createdAt",
                type=dynamodb.AttributeType.STRING
            )
        )

        # Create CloudWatch Log Groups for each Lambda function
        patients_log_group = logs.LogGroup(
            self, "PatientsLambdaLogGroup",
            log_group_name="/aws/lambda/PatientsLambda",
            retention=logs.RetentionDays.ONE_MONTH,
            removal_policy=RemovalPolicy.DESTROY
        )

        doctors_log_group = logs.LogGroup(
            self, "DoctorsLambdaLogGroup",
            log_group_name="/aws/lambda/DoctorsLambda",
            retention=logs.RetentionDays.ONE_MONTH,
            removal_policy=RemovalPolicy.DESTROY
        )

        appointments_log_group = logs.LogGroup(
            self, "AppointmentsLambdaLogGroup",
            log_group_name="/aws/lambda/AppointmentsLambda",
            retention=logs.RetentionDays.ONE_MONTH,
            removal_policy=RemovalPolicy.DESTROY
        )

        # Create API Gateway access log group
        api_access_log_group = logs.LogGroup(
            self, "ApiAccessLogGroup",
            log_group_name="/aws/apigateway/telehealth-api-access-logs",
            retention=logs.RetentionDays.ONE_WEEK,
            removal_policy=RemovalPolicy.DESTROY
        )

        lambda_role = iam.Role(
            self, "LambdaExecutionRole",
            assumed_by=iam.ServicePrincipal("lambda.amazonaws.com"),
            managed_policies=[
                iam.ManagedPolicy.from_aws_managed_policy_name("service-role/AWSLambdaBasicExecutionRole")
            ]
        )

        # Grant CloudWatch Logs permissions
        lambda_role.add_to_policy(iam.PolicyStatement(
            effect=iam.Effect.ALLOW,
            actions=[
                "logs:CreateLogGroup",
                "logs:CreateLogStream",
                "logs:PutLogEvents",
                "logs:DescribeLogStreams",
                "logs:DescribeLogGroups"
            ],
            resources=["*"]
        ))

        patients_table.grant_read_write_data(lambda_role)
        doctors_table.grant_read_write_data(lambda_role)
        appointments_table.grant_read_write_data(lambda_role)
        
        # Grant access to new normalized doctor tables
        doctor_basic_info_table.grant_read_write_data(lambda_role)
        doctor_profile_table.grant_read_write_data(lambda_role)
        consultation_services_table.grant_read_write_data(lambda_role)
        doctor_availability_table.grant_read_write_data(lambda_role)

        # Create Doctor Basic Info Log Group
        doctor_basic_info_log_group = logs.LogGroup(
            self, "DoctorBasicInfoLambdaLogGroup",
            log_group_name="/aws/lambda/DoctorBasicInfoLambda",
            retention=logs.RetentionDays.ONE_MONTH,
            removal_policy=RemovalPolicy.DESTROY
        )

        # Create Doctor Profile Log Group
        doctor_profile_log_group = logs.LogGroup(
            self, "DoctorProfileLambdaLogGroup",
            log_group_name="/aws/lambda/DoctorProfileLambda",
            retention=logs.RetentionDays.ONE_MONTH,
            removal_policy=RemovalPolicy.DESTROY
        )

        # Create Consultation Services Log Group
        consultation_services_log_group = logs.LogGroup(
            self, "ConsultationServicesLambdaLogGroup",
            log_group_name="/aws/lambda/ConsultationServicesLambda",
            retention=logs.RetentionDays.ONE_MONTH,
            removal_policy=RemovalPolicy.DESTROY
        )

        # Create Doctor Availability Log Group
        doctor_availability_log_group = logs.LogGroup(
            self, "DoctorAvailabilityLambdaLogGroup",
            log_group_name="/aws/lambda/DoctorAvailabilityLambda",
            retention=logs.RetentionDays.ONE_MONTH,
            removal_policy=RemovalPolicy.DESTROY
        )

        patients_lambda = _lambda.Function(
            self, "PatientsLambda",
            runtime=_lambda.Runtime.NODEJS_18_X,
            handler="dist/handler.handler",
            code=_lambda.Code.from_asset("../src/lambdas/patients"),
            role=lambda_role,
            timeout=Duration.seconds(30),
            log_group=patients_log_group,
            environment={
                "PATIENTS_TABLE": patients_table.table_name,
                "JWT_SECRET": "your-super-secret-jwt-key-change-in-production",
                "REGION": self.region,
                "NODE_ENV": "production",
                "LOG_LEVEL": "INFO",
                "SERVICE_NAME": "patients"
            }
        )

        # Create Doctors Lambda
        doctors_lambda = _lambda.Function(
            self, "DoctorsLambda",
            runtime=_lambda.Runtime.NODEJS_18_X,
            handler="dist/handler.handler",
            code=_lambda.Code.from_asset("../src/lambdas/doctors"),
            role=lambda_role,
            timeout=Duration.seconds(30),
            log_group=doctors_log_group,
            environment={
                "DOCTORS_TABLE": doctors_table.table_name,
                "DOCTOR_BASIC_INFO_TABLE": doctor_basic_info_table.table_name,
                "DOCTOR_PROFILE_TABLE": doctor_profile_table.table_name,
                "JWT_SECRET": "your-super-secret-jwt-key-change-in-production",
                "REGION": self.region,
                "NODE_ENV": "production",
                "LOG_LEVEL": "INFO",
                "SERVICE_NAME": "doctors"
            }
        )

        # Create Doctor Basic Info Lambda
        doctor_basic_info_lambda = _lambda.Function(
            self, "DoctorBasicInfoLambda",
            runtime=_lambda.Runtime.NODEJS_18_X,
            handler="dist/handler.handler",
            code=_lambda.Code.from_asset("../src/lambdas/doctor-basic-info"),
            role=lambda_role,
            timeout=Duration.seconds(30),
            memory_size=512,
            log_group=doctor_basic_info_log_group,
            environment={
                "DOCTOR_BASIC_INFO_TABLE": doctor_basic_info_table.table_name,
                "DOCTOR_PROFILE_TABLE": doctor_profile_table.table_name,
                "CONSULTATION_SERVICES_TABLE": consultation_services_table.table_name,
                "DOCTOR_AVAILABILITY_TABLE": doctor_availability_table.table_name,
                "JWT_SECRET": "your-super-secret-jwt-key-change-in-production",
                "REGION": self.region,
                "NODE_ENV": "production",
                "LOG_LEVEL": "INFO",
                "SERVICE_NAME": "doctor-basic-info"
            }
        )

        # Create Doctor Profile Lambda
        doctor_profile_lambda = _lambda.Function(
            self, "DoctorProfileLambda",
            runtime=_lambda.Runtime.NODEJS_18_X,
            handler="dist/handler.handler",
            code=_lambda.Code.from_asset("../src/lambdas/doctor-profile"),
            role=lambda_role,
            timeout=Duration.seconds(30),
            memory_size=512,
            log_group=doctor_profile_log_group,
            environment={
                "DOCTOR_BASIC_INFO_TABLE": doctor_basic_info_table.table_name,
                "DOCTOR_PROFILE_TABLE": doctor_profile_table.table_name,
                "CONSULTATION_SERVICES_TABLE": consultation_services_table.table_name,
                "DOCTOR_AVAILABILITY_TABLE": doctor_availability_table.table_name,
                "JWT_SECRET": "your-super-secret-jwt-key-change-in-production",
                "REGION": self.region,
                "NODE_ENV": "production",
                "LOG_LEVEL": "INFO",
                "SERVICE_NAME": "doctor-profile"
            }
        )

        # Create Consultation Services Lambda
        consultation_services_lambda = _lambda.Function(
            self, "ConsultationServicesLambda",
            runtime=_lambda.Runtime.NODEJS_18_X,
            handler="dist/handler.handler",
            code=_lambda.Code.from_asset("../src/lambdas/consultation-services"),
            role=lambda_role,
            timeout=Duration.seconds(30),
            memory_size=512,
            log_group=consultation_services_log_group,
            environment={
                "DOCTOR_BASIC_INFO_TABLE": doctor_basic_info_table.table_name,
                "DOCTOR_PROFILE_TABLE": doctor_profile_table.table_name,
                "CONSULTATION_SERVICES_TABLE": consultation_services_table.table_name,
                "DOCTOR_AVAILABILITY_TABLE": doctor_availability_table.table_name,
                "JWT_SECRET": "your-super-secret-jwt-key-change-in-production",
                "REGION": self.region,
                "NODE_ENV": "production",
                "LOG_LEVEL": "INFO",
                "SERVICE_NAME": "consultation-services"
            }
        )

        # Create Doctor Availability Lambda
        doctor_availability_lambda = _lambda.Function(
            self, "DoctorAvailabilityLambda",
            runtime=_lambda.Runtime.NODEJS_18_X,
            handler="dist/handler.handler",
            code=_lambda.Code.from_asset("../src/lambdas/doctor-availability"),
            role=lambda_role,
            timeout=Duration.seconds(30),
            memory_size=512,
            log_group=doctor_availability_log_group,
            environment={
                "DOCTOR_BASIC_INFO_TABLE": doctor_basic_info_table.table_name,
                "DOCTOR_PROFILE_TABLE": doctor_profile_table.table_name,
                "CONSULTATION_SERVICES_TABLE": consultation_services_table.table_name,
                "DOCTOR_AVAILABILITY_TABLE": doctor_availability_table.table_name,
                "APPOINTMENTS_TABLE": appointments_table.table_name,
                "JWT_SECRET": "your-super-secret-jwt-key-change-in-production",
                "REGION": self.region,
                "NODE_ENV": "production",
                "LOG_LEVEL": "INFO",
                "SERVICE_NAME": "doctor-availability"
            }
        )

        # Create Doctor Aggregation Log Group
        doctor_aggregation_log_group = logs.LogGroup(
            self, "DoctorAggregationLambdaLogGroup",
            log_group_name="/aws/lambda/DoctorAggregationLambda",
            retention=logs.RetentionDays.ONE_MONTH,
            removal_policy=RemovalPolicy.DESTROY
        )

        # Create Doctor Aggregation Lambda
        doctor_aggregation_lambda = _lambda.Function(
            self, "DoctorAggregationLambda",
            runtime=_lambda.Runtime.NODEJS_18_X,
            handler="dist/handler.handler",
            code=_lambda.Code.from_asset("../src/lambdas/doctor-aggregation"),
            role=lambda_role,
            timeout=Duration.seconds(30),
            memory_size=1024,  # Higher memory for aggregation operations
            log_group=doctor_aggregation_log_group,
            environment={
                "DOCTOR_BASIC_INFO_TABLE": doctor_basic_info_table.table_name,
                "DOCTOR_PROFILE_TABLE": doctor_profile_table.table_name,
                "CONSULTATION_SERVICES_TABLE": consultation_services_table.table_name,
                "DOCTOR_AVAILABILITY_TABLE": doctor_availability_table.table_name,
                "JWT_SECRET": "your-super-secret-jwt-key-change-in-production",
                "REGION": self.region,
                "NODE_ENV": "production",
                "LOG_LEVEL": "INFO",
                "SERVICE_NAME": "doctor-aggregation",
                "CACHE_TTL": "300000",
                "CACHE_MAX_ENTRIES": "1000"
            }
        )

        # Create Appointments Lambda
        appointments_lambda = _lambda.Function(
            self, "AppointmentsLambda",
            runtime=_lambda.Runtime.NODEJS_18_X,
            handler="dist/handler.handler",
            code=_lambda.Code.from_asset("../src/lambdas/appointments"),
            role=lambda_role,
            timeout=Duration.seconds(30),
            log_group=appointments_log_group,
            environment={
                "APPOINTMENTS_TABLE": appointments_table.table_name,
                "JWT_SECRET": "your-super-secret-jwt-key-change-in-production",
                "REGION": self.region,
                "NODE_ENV": "production",
                "LOG_LEVEL": "INFO",
                "SERVICE_NAME": "appointments"
            }
        )

        # Create Chatbot Log Group
        chatbot_log_group = logs.LogGroup(
            self, "ChatbotLambdaLogGroup",
            log_group_name="/aws/lambda/ChatbotLambda",
            retention=logs.RetentionDays.ONE_MONTH,
            removal_policy=RemovalPolicy.DESTROY
        )

        # Grant chatbot access to chat sessions table
        chat_sessions_table.grant_read_write_data(lambda_role)

        # Create Chatbot Lambda
        chatbot_lambda = _lambda.Function(
            self, "ChatbotLambda",
            runtime=_lambda.Runtime.NODEJS_18_X,
            handler="dist/handler.handler",
            code=_lambda.Code.from_asset("../src/lambdas/chatbot"),
            role=lambda_role,
            timeout=Duration.seconds(30),
            log_group=chatbot_log_group,
            environment={
                "CHAT_SESSIONS_TABLE": chat_sessions_table.table_name,
                "JWT_SECRET": "your-super-secret-jwt-key-change-in-production",
                "OPENAI_API_KEY": "your-openai-api-key-here",
                "OPENAI_MODEL": "gpt-3.5-turbo",
                "MAX_TOKENS": "1000",
                "TEMPERATURE": "0.7",
                "REGION": self.region,
                "NODE_ENV": "production",
                "LOG_LEVEL": "INFO",
                "SERVICE_NAME": "chatbot"
            }
        )

        # Create WebSocket Chatbot Log Group
        websocket_chatbot_log_group = logs.LogGroup(
            self, "WebSocketChatbotLambdaLogGroup",
            log_group_name="/aws/lambda/WebSocketChatbotLambda",
            retention=logs.RetentionDays.ONE_MONTH,
            removal_policy=RemovalPolicy.DESTROY
        )

        # Create WebSocket Lambda Role with additional permissions
        websocket_lambda_role = iam.Role(
            self, "WebSocketLambdaExecutionRole",
            assumed_by=iam.ServicePrincipal("lambda.amazonaws.com"),
            managed_policies=[
                iam.ManagedPolicy.from_aws_managed_policy_name("service-role/AWSLambdaBasicExecutionRole")
            ]
        )

        # Grant CloudWatch Logs permissions
        websocket_lambda_role.add_to_policy(iam.PolicyStatement(
            effect=iam.Effect.ALLOW,
            actions=[
                "logs:CreateLogGroup",
                "logs:CreateLogStream",
                "logs:PutLogEvents",
                "logs:DescribeLogStreams",
                "logs:DescribeLogGroups"
            ],
            resources=["*"]
        ))

        # Grant Bedrock permissions
        websocket_lambda_role.add_to_policy(iam.PolicyStatement(
            effect=iam.Effect.ALLOW,
            actions=[
                "bedrock:InvokeModel",
                "bedrock:InvokeModelWithResponseStream"
            ],
            resources=["*"]
        ))

        # Grant API Gateway Management permissions
        websocket_lambda_role.add_to_policy(iam.PolicyStatement(
            effect=iam.Effect.ALLOW,
            actions=[
                "execute-api:ManageConnections"
            ],
            resources=["*"]
        ))

        # Grant table access
        chat_sessions_table.grant_read_write_data(websocket_lambda_role)
        websocket_connections_table.grant_read_write_data(websocket_lambda_role)

        # Create WebSocket Chatbot Lambda
        websocket_chatbot_lambda = _lambda.Function(
            self, "WebSocketChatbotLambda",
            runtime=_lambda.Runtime.NODEJS_18_X,
            handler="dist/handler.handler",
            code=_lambda.Code.from_asset("../src/lambdas/chatbot-websocket"),
            role=websocket_lambda_role,
            timeout=Duration.seconds(30),
            log_group=websocket_chatbot_log_group,
            environment={
                "CHAT_SESSIONS_TABLE": chat_sessions_table.table_name,
                "CONNECTIONS_TABLE": websocket_connections_table.table_name,
                "BEDROCK_MODEL_ID": "amazon.nova-lite-v1:0",
                "MAX_TOKENS": "2000",
                "TEMPERATURE": "0.7",
                "JWT_SECRET": "your-super-secret-jwt-key-change-in-production",
                "REGION": self.region,
                "NODE_ENV": "production",
                "LOG_LEVEL": "INFO",
                "SERVICE_NAME": "chatbot-websocket"
            }
        )

        # Create WebSocket API
        websocket_api = apigw.WebSocketApi(
            self, "ChatbotWebSocketAPI",
            api_name="ChatbotWebSocketAPI",
            description="WebSocket API for real-time chatbot communication with Bedrock Nova"
        )

        # Create WebSocket integrations
        websocket_integration = apigw_integrations.WebSocketLambdaIntegration(
            "WebSocketChatbotIntegration",
            websocket_chatbot_lambda
        )

        # Add WebSocket routes
        websocket_api.add_route(
            "$connect",
            integration=websocket_integration
        )

        websocket_api.add_route(
            "$disconnect", 
            integration=websocket_integration
        )

        websocket_api.add_route(
            "startChat",
            integration=websocket_integration
        )

        websocket_api.add_route(
            "sendMessage",
            integration=websocket_integration
        )

        # Create WebSocket stage
        websocket_stage = apigw.WebSocketStage(
            self, "ChatbotWebSocketStage",
            web_socket_api=websocket_api,
            stage_name="prod",
            auto_deploy=True
        )

        # Create HTTP API with access logging
        http_api = apigw.HttpApi(
            self, "TelehealthAPI",
            cors_preflight={
                "allow_origins": ["*"],
                "allow_methods": [apigw.CorsHttpMethod.GET, apigw.CorsHttpMethod.POST,
                               apigw.CorsHttpMethod.PUT, apigw.CorsHttpMethod.DELETE],
                "allow_headers": ["Content-Type", "Authorization"]
            }
        )

        # Create API Gateway stage
        api_stage = apigw.HttpStage(
            self, "TelehealthAPIStage",
            http_api=http_api,
            stage_name="$default",
            auto_deploy=True
        )

        # Create CloudWatch Alarms for Lambda Functions
        # Doctor Basic Info Lambda Alarms
        cloudwatch.Alarm(
            self, "DoctorBasicInfoLambdaErrorAlarm",
            alarm_name="DoctorBasicInfoLambda-Errors",
            alarm_description="Alarm for Doctor Basic Info Lambda errors",
            metric=doctor_basic_info_lambda.metric_errors(
                period=Duration.minutes(5),
                statistic="Sum"
            ),
            threshold=5,
            evaluation_periods=2,
            treat_missing_data=cloudwatch.TreatMissingData.NOT_BREACHING
        )

        cloudwatch.Alarm(
            self, "DoctorBasicInfoLambdaDurationAlarm",
            alarm_name="DoctorBasicInfoLambda-Duration",
            alarm_description="Alarm for Doctor Basic Info Lambda high duration",
            metric=doctor_basic_info_lambda.metric_duration(
                period=Duration.minutes(5),
                statistic="Average"
            ),
            threshold=25000,  # 25 seconds (close to 30s timeout)
            evaluation_periods=2,
            treat_missing_data=cloudwatch.TreatMissingData.NOT_BREACHING
        )

        # Doctor Profile Lambda Alarms
        cloudwatch.Alarm(
            self, "DoctorProfileLambdaErrorAlarm",
            alarm_name="DoctorProfileLambda-Errors",
            alarm_description="Alarm for Doctor Profile Lambda errors",
            metric=doctor_profile_lambda.metric_errors(
                period=Duration.minutes(5),
                statistic="Sum"
            ),
            threshold=5,
            evaluation_periods=2,
            treat_missing_data=cloudwatch.TreatMissingData.NOT_BREACHING
        )

        cloudwatch.Alarm(
            self, "DoctorProfileLambdaDurationAlarm",
            alarm_name="DoctorProfileLambda-Duration",
            alarm_description="Alarm for Doctor Profile Lambda high duration",
            metric=doctor_profile_lambda.metric_duration(
                period=Duration.minutes(5),
                statistic="Average"
            ),
            threshold=25000,
            evaluation_periods=2,
            treat_missing_data=cloudwatch.TreatMissingData.NOT_BREACHING
        )

        # Consultation Services Lambda Alarms
        cloudwatch.Alarm(
            self, "ConsultationServicesLambdaErrorAlarm",
            alarm_name="ConsultationServicesLambda-Errors",
            alarm_description="Alarm for Consultation Services Lambda errors",
            metric=consultation_services_lambda.metric_errors(
                period=Duration.minutes(5),
                statistic="Sum"
            ),
            threshold=5,
            evaluation_periods=2,
            treat_missing_data=cloudwatch.TreatMissingData.NOT_BREACHING
        )

        cloudwatch.Alarm(
            self, "ConsultationServicesLambdaDurationAlarm",
            alarm_name="ConsultationServicesLambda-Duration",
            alarm_description="Alarm for Consultation Services Lambda high duration",
            metric=consultation_services_lambda.metric_duration(
                period=Duration.minutes(5),
                statistic="Average"
            ),
            threshold=25000,
            evaluation_periods=2,
            treat_missing_data=cloudwatch.TreatMissingData.NOT_BREACHING
        )

        # Doctor Availability Lambda Alarms
        cloudwatch.Alarm(
            self, "DoctorAvailabilityLambdaErrorAlarm",
            alarm_name="DoctorAvailabilityLambda-Errors",
            alarm_description="Alarm for Doctor Availability Lambda errors",
            metric=doctor_availability_lambda.metric_errors(
                period=Duration.minutes(5),
                statistic="Sum"
            ),
            threshold=5,
            evaluation_periods=2,
            treat_missing_data=cloudwatch.TreatMissingData.NOT_BREACHING
        )

        cloudwatch.Alarm(
            self, "DoctorAvailabilityLambdaDurationAlarm",
            alarm_name="DoctorAvailabilityLambda-Duration",
            alarm_description="Alarm for Doctor Availability Lambda high duration",
            metric=doctor_availability_lambda.metric_duration(
                period=Duration.minutes(5),
                statistic="Average"
            ),
            threshold=25000,
            evaluation_periods=2,
            treat_missing_data=cloudwatch.TreatMissingData.NOT_BREACHING
        )

        # Doctor Aggregation Lambda Alarms (higher thresholds due to aggregation complexity)
        cloudwatch.Alarm(
            self, "DoctorAggregationLambdaErrorAlarm",
            alarm_name="DoctorAggregationLambda-Errors",
            alarm_description="Alarm for Doctor Aggregation Lambda errors",
            metric=doctor_aggregation_lambda.metric_errors(
                period=Duration.minutes(5),
                statistic="Sum"
            ),
            threshold=10,  # Higher threshold for aggregation service
            evaluation_periods=2,
            treat_missing_data=cloudwatch.TreatMissingData.NOT_BREACHING
        )

        cloudwatch.Alarm(
            self, "DoctorAggregationLambdaDurationAlarm",
            alarm_name="DoctorAggregationLambda-Duration",
            alarm_description="Alarm for Doctor Aggregation Lambda high duration",
            metric=doctor_aggregation_lambda.metric_duration(
                period=Duration.minutes(5),
                statistic="Average"
            ),
            threshold=25000,
            evaluation_periods=2,
            treat_missing_data=cloudwatch.TreatMissingData.NOT_BREACHING
        )

        # API Gateway 4XX and 5XX Error Alarms
        cloudwatch.Alarm(
            self, "ApiGateway4XXErrorAlarm",
            alarm_name="TelehealthAPI-4XXErrors",
            alarm_description="Alarm for API Gateway 4XX errors",
            metric=cloudwatch.Metric(
                namespace="AWS/ApiGatewayV2",
                metric_name="4XXError",
                dimensions_map={
                    "ApiId": http_api.http_api_id
                },
                period=Duration.minutes(5),
                statistic="Sum"
            ),
            threshold=50,
            evaluation_periods=2,
            treat_missing_data=cloudwatch.TreatMissingData.NOT_BREACHING
        )

        cloudwatch.Alarm(
            self, "ApiGateway5XXErrorAlarm",
            alarm_name="TelehealthAPI-5XXErrors",
            alarm_description="Alarm for API Gateway 5XX errors",
            metric=cloudwatch.Metric(
                namespace="AWS/ApiGatewayV2",
                metric_name="5XXError",
                dimensions_map={
                    "ApiId": http_api.http_api_id
                },
                period=Duration.minutes(5),
                statistic="Sum"
            ),
            threshold=10,
            evaluation_periods=2,
            treat_missing_data=cloudwatch.TreatMissingData.NOT_BREACHING
        )

        # API Gateway Latency Alarm
        cloudwatch.Alarm(
            self, "ApiGatewayLatencyAlarm",
            alarm_name="TelehealthAPI-HighLatency",
            alarm_description="Alarm for API Gateway high latency",
            metric=cloudwatch.Metric(
                namespace="AWS/ApiGatewayV2",
                metric_name="IntegrationLatency",
                dimensions_map={
                    "ApiId": http_api.http_api_id
                },
                period=Duration.minutes(5),
                statistic="Average"
            ),
            threshold=5000,  # 5 seconds
            evaluation_periods=3,
            treat_missing_data=cloudwatch.TreatMissingData.NOT_BREACHING
        )

        patients_integration = apigw_integrations.HttpLambdaIntegration(
            "PatientsIntegration",
            patients_lambda
        )

        doctors_integration = apigw_integrations.HttpLambdaIntegration(
            "DoctorsIntegration",
            doctors_lambda
        )

        doctor_basic_info_integration = apigw_integrations.HttpLambdaIntegration(
            "DoctorBasicInfoIntegration",
            doctor_basic_info_lambda
        )

        doctor_profile_integration = apigw_integrations.HttpLambdaIntegration(
            "DoctorProfileIntegration",
            doctor_profile_lambda
        )

        consultation_services_integration = apigw_integrations.HttpLambdaIntegration(
            "ConsultationServicesIntegration",
            consultation_services_lambda
        )

        doctor_availability_integration = apigw_integrations.HttpLambdaIntegration(
            "DoctorAvailabilityIntegration",
            doctor_availability_lambda
        )

        doctor_aggregation_integration = apigw_integrations.HttpLambdaIntegration(
            "DoctorAggregationIntegration",
            doctor_aggregation_lambda
        )

        appointments_integration = apigw_integrations.HttpLambdaIntegration(
            "AppointmentsIntegration",
            appointments_lambda
        )

        chatbot_integration = apigw_integrations.HttpLambdaIntegration(
            "ChatbotIntegration",
            chatbot_lambda
        )

        # Auth routes (handled by patients lambda)
        http_api.add_routes(
            path="/auth/signup",
            methods=[apigw.HttpMethod.POST],
            integration=patients_integration
        )

        http_api.add_routes(
            path="/auth/login",
            methods=[apigw.HttpMethod.POST],
            integration=patients_integration
        )

        # Patient routes
        http_api.add_routes(
            path="/patients",
            methods=[apigw.HttpMethod.GET, apigw.HttpMethod.POST],
            integration=patients_integration
        )

        http_api.add_routes(
            path="/patients/{patientId}",
            methods=[apigw.HttpMethod.GET, apigw.HttpMethod.PUT, apigw.HttpMethod.DELETE],
            integration=patients_integration
        )

        http_api.add_routes(
            path="/patients/by-email",
            methods=[apigw.HttpMethod.GET],
            integration=patients_integration
        )

        http_api.add_routes(
            path="/patients/{patientId}/visits",
            methods=[apigw.HttpMethod.GET],
            integration=patients_integration
        )

        http_api.add_routes(
            path="/patients/{patientId}/reviews",
            methods=[apigw.HttpMethod.POST],
            integration=patients_integration
        )

        # Doctor routes
        http_api.add_routes(
            path="/doctors",
            methods=[apigw.HttpMethod.GET, apigw.HttpMethod.POST],
            integration=doctors_integration
        )

        http_api.add_routes(
            path="/doctors/{doctorId}",
            methods=[apigw.HttpMethod.GET, apigw.HttpMethod.PUT, apigw.HttpMethod.DELETE],
            integration=doctors_integration
        )

        http_api.add_routes(
            path="/doctors/by-email",
            methods=[apigw.HttpMethod.GET],
            integration=doctors_integration
        )

        http_api.add_routes(
            path="/doctors/by-specialization",
            methods=[apigw.HttpMethod.GET],
            integration=doctors_integration
        )

        # Doctor Basic Info routes
        http_api.add_routes(
            path="/doctors/basic",
            methods=[apigw.HttpMethod.GET, apigw.HttpMethod.POST, apigw.HttpMethod.OPTIONS],
            integration=doctor_basic_info_integration
        )

        http_api.add_routes(
            path="/doctors/basic/{doctorId}",
            methods=[apigw.HttpMethod.GET, apigw.HttpMethod.PUT, apigw.HttpMethod.DELETE, apigw.HttpMethod.OPTIONS],
            integration=doctor_basic_info_integration
        )

        # Doctor Profile routes
        http_api.add_routes(
            path="/doctors/{doctorId}/profile",
            methods=[apigw.HttpMethod.GET, apigw.HttpMethod.POST, apigw.HttpMethod.PUT, apigw.HttpMethod.OPTIONS],
            integration=doctor_profile_integration
        )

        # Doctor Profile Review routes
        http_api.add_routes(
            path="/doctors/{doctorId}/profile/reviews",
            methods=[apigw.HttpMethod.POST, apigw.HttpMethod.OPTIONS],
            integration=doctor_profile_integration
        )

        http_api.add_routes(
            path="/doctors/{doctorId}/profile/reviews/{reviewId}",
            methods=[apigw.HttpMethod.PUT, apigw.HttpMethod.DELETE, apigw.HttpMethod.OPTIONS],
            integration=doctor_profile_integration
        )

        # Consultation Services routes
        http_api.add_routes(
            path="/doctors/services",
            methods=[apigw.HttpMethod.POST, apigw.HttpMethod.OPTIONS],
            integration=consultation_services_integration
        )

        http_api.add_routes(
            path="/doctors/services/{doctorId}",
            methods=[apigw.HttpMethod.GET, apigw.HttpMethod.OPTIONS],
            integration=consultation_services_integration
        )

        http_api.add_routes(
            path="/doctors/services/{doctorId}/{serviceType}",
            methods=[apigw.HttpMethod.GET, apigw.HttpMethod.PUT, apigw.HttpMethod.DELETE, apigw.HttpMethod.OPTIONS],
            integration=consultation_services_integration
        )

        # Doctor Availability routes
        http_api.add_routes(
            path="/doctors/availability",
            methods=[apigw.HttpMethod.POST, apigw.HttpMethod.OPTIONS],
            integration=doctor_availability_integration
        )

        http_api.add_routes(
            path="/doctors/availability/{doctorId}",
            methods=[apigw.HttpMethod.GET, apigw.HttpMethod.PUT, apigw.HttpMethod.OPTIONS],
            integration=doctor_availability_integration
        )

        http_api.add_routes(
            path="/doctors/availability/{doctorId}/slots",
            methods=[apigw.HttpMethod.GET, apigw.HttpMethod.OPTIONS],
            integration=doctor_availability_integration
        )

        http_api.add_routes(
            path="/doctors/availability/{doctorId}/generate-slots",
            methods=[apigw.HttpMethod.POST, apigw.HttpMethod.OPTIONS],
            integration=doctor_availability_integration
        )

        # Doctor Aggregation routes (new normalized API endpoints)
        http_api.add_routes(
            path="/doctors/aggregated/{doctorId}",
            methods=[apigw.HttpMethod.GET, apigw.HttpMethod.OPTIONS],
            integration=doctor_aggregation_integration
        )

        http_api.add_routes(
            path="/doctors/aggregated/batch",
            methods=[apigw.HttpMethod.POST, apigw.HttpMethod.OPTIONS],
            integration=doctor_aggregation_integration
        )

        http_api.add_routes(
            path="/doctors/aggregated/cache/stats",
            methods=[apigw.HttpMethod.GET, apigw.HttpMethod.OPTIONS],
            integration=doctor_aggregation_integration
        )

        http_api.add_routes(
            path="/doctors/aggregated/cache/{doctorId}",
            methods=[apigw.HttpMethod.DELETE, apigw.HttpMethod.OPTIONS],
            integration=doctor_aggregation_integration
        )

        http_api.add_routes(
            path="/doctors/aggregated/cache/cleanup",
            methods=[apigw.HttpMethod.POST, apigw.HttpMethod.OPTIONS],
            integration=doctor_aggregation_integration
        )

        # Backward compatibility endpoint
        http_api.add_routes(
            path="/doctors/{doctorId}/complete",
            methods=[apigw.HttpMethod.GET, apigw.HttpMethod.OPTIONS],
            integration=doctor_aggregation_integration
        )

        # Doctor Search endpoint (NEW - uses aggregation service for enhanced search)
        http_api.add_routes(
            path="/doctors/search",
            methods=[apigw.HttpMethod.GET, apigw.HttpMethod.OPTIONS],
            integration=doctor_aggregation_integration
        )

        # Appointment routes
        http_api.add_routes(
            path="/appointments",
            methods=[apigw.HttpMethod.GET, apigw.HttpMethod.POST],
            integration=appointments_integration
        )

        http_api.add_routes(
            path="/appointments/{appointmentId}",
            methods=[apigw.HttpMethod.GET, apigw.HttpMethod.PUT, apigw.HttpMethod.DELETE],
            integration=appointments_integration
        )

        http_api.add_routes(
            path="/appointments/patient",
            methods=[apigw.HttpMethod.GET],
            integration=appointments_integration
        )

        http_api.add_routes(
            path="/appointments/doctor",
            methods=[apigw.HttpMethod.GET],
            integration=appointments_integration
        )

        # Chatbot routes
        http_api.add_routes(
            path="/chat/start",
            methods=[apigw.HttpMethod.POST, apigw.HttpMethod.OPTIONS],
            integration=chatbot_integration
        )

        http_api.add_routes(
            path="/chat/message",
            methods=[apigw.HttpMethod.POST, apigw.HttpMethod.OPTIONS],
            integration=chatbot_integration
        )

        http_api.add_routes(
            path="/chat/sessions/{sessionId}",
            methods=[apigw.HttpMethod.GET, apigw.HttpMethod.OPTIONS],
            integration=chatbot_integration
        )

        # Outputs
        CfnOutput(self, "ApiUrl", value=http_api.url)
        CfnOutput(self, "WebSocketApiUrl", value=websocket_api.api_endpoint)
        CfnOutput(self, "PatientsTableName", value=patients_table.table_name)
        CfnOutput(self, "PatientsLambdaArn", value=patients_lambda.function_arn)
        CfnOutput(self, "DoctorsTableName", value=doctors_table.table_name)
        CfnOutput(self, "DoctorsLambdaArn", value=doctors_lambda.function_arn)
        CfnOutput(self, "AppointmentsTableName", value=appointments_table.table_name)
        CfnOutput(self, "AppointmentsLambdaArn", value=appointments_lambda.function_arn)
        CfnOutput(self, "ChatSessionsTableName", value=chat_sessions_table.table_name)
        CfnOutput(self, "ChatbotLambdaArn", value=chatbot_lambda.function_arn)
        CfnOutput(self, "WebSocketConnectionsTableName", value=websocket_connections_table.table_name)
        CfnOutput(self, "WebSocketChatbotLambdaArn", value=websocket_chatbot_lambda.function_arn)
        
        # Outputs for new normalized doctor tables
        CfnOutput(self, "DoctorBasicInfoTableName", value=doctor_basic_info_table.table_name)
        CfnOutput(self, "DoctorProfileTableName", value=doctor_profile_table.table_name)
        CfnOutput(self, "ConsultationServicesTableName", value=consultation_services_table.table_name)
        CfnOutput(self, "DoctorAvailabilityTableName", value=doctor_availability_table.table_name)
        CfnOutput(self, "DoctorBasicInfoLambdaArn", value=doctor_basic_info_lambda.function_arn)
        CfnOutput(self, "DoctorProfileLambdaArn", value=doctor_profile_lambda.function_arn)
        CfnOutput(self, "ConsultationServicesLambdaArn", value=consultation_services_lambda.function_arn)
        CfnOutput(self, "DoctorAvailabilityLambdaArn", value=doctor_availability_lambda.function_arn)
        CfnOutput(self, "DoctorAggregationLambdaArn", value=doctor_aggregation_lambda.function_arn)
