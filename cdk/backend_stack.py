from aws_cdk import (
    Stack,
    aws_dynamodb as dynamodb,  # Only for chatbot/websocket tables
    aws_lambda as _lambda,
    aws_apigatewayv2 as apigw,
    aws_apigatewayv2_integrations as apigw_integrations,
    aws_iam as iam,
    aws_logs as logs,
    aws_cloudwatch as cloudwatch,
    aws_ec2 as ec2,
    aws_rds as rds,
    aws_secretsmanager as secretsmanager,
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

        # ========================================
        # VPC and Networking Configuration for RDS
        # ========================================
        
        # Create VPC for RDS with public, private, and isolated subnets
        vpc = ec2.Vpc(
            self, "TelehealthVPC",
            max_azs=2,  # Multi-AZ for high availability
            nat_gateways=1,  # NAT gateway for private subnet internet access
            subnet_configuration=[
                ec2.SubnetConfiguration(
                    name="Public",
                    subnet_type=ec2.SubnetType.PUBLIC,
                    cidr_mask=24
                ),
                ec2.SubnetConfiguration(
                    name="Private",
                    subnet_type=ec2.SubnetType.PRIVATE_WITH_EGRESS,
                    cidr_mask=24
                ),
                ec2.SubnetConfiguration(
                    name="Isolated",
                    subnet_type=ec2.SubnetType.PRIVATE_ISOLATED,
                    cidr_mask=24
                )
            ]
        )

        # Security group for RDS
        rds_security_group = ec2.SecurityGroup(
            self, "RDSSecurityGroup",
            vpc=vpc,
            description="Security group for RDS PostgreSQL",
            allow_all_outbound=True
        )

        # Security group for Lambda functions
        lambda_security_group = ec2.SecurityGroup(
            self, "LambdaSecurityGroup",
            vpc=vpc,
            description="Security group for Lambda functions accessing RDS",
            allow_all_outbound=True
        )

        # Allow Lambda to connect to RDS on PostgreSQL port (5432)
        rds_security_group.add_ingress_rule(
            peer=lambda_security_group,
            connection=ec2.Port.tcp(5432),
            description="Allow Lambda functions to connect to RDS"
        )

        # ========================================
        # DynamoDB Tables (Chatbot/WebSocket only - Core data moved to RDS)
        # ========================================

        # Create Chat Sessions Table (for chatbot functionality)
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

        # Create WebSocket Connections Table (for WebSocket functionality)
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

        # Create CloudWatch Log Groups for each Lambda function
        # Using consolidated entity naming: clients, therapists, appointments
        clients_log_group = logs.LogGroup(
            self, "ClientsLambdaLogGroup",
            log_group_name="/aws/lambda/clients",
            retention=logs.RetentionDays.ONE_MONTH,
            removal_policy=RemovalPolicy.DESTROY
        )

        therapists_log_group = logs.LogGroup(
            self, "TherapistsLambdaLogGroup",
            log_group_name="/aws/lambda/therapists",
            retention=logs.RetentionDays.ONE_MONTH,
            removal_policy=RemovalPolicy.DESTROY
        )

        appointments_log_group = logs.LogGroup(
            self, "AppointmentsLambdaLogGroup",
            log_group_name="/aws/lambda/appointments",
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

        # Grant RDS database connection permissions
        lambda_role.add_to_policy(iam.PolicyStatement(
            effect=iam.Effect.ALLOW,
            actions=[
                "rds-db:connect"
            ],
            resources=[
                f"arn:aws:rds-db:{self.region}:{self.account}:dbuser:*/*"
            ]
        ))

        # Grant Secrets Manager permissions for database credentials
        lambda_role.add_to_policy(iam.PolicyStatement(
            effect=iam.Effect.ALLOW,
            actions=[
                "secretsmanager:GetSecretValue",
                "secretsmanager:DescribeSecret"
            ],
            resources=[db_credentials.secret_arn]
        ))

        # Grant VPC networking permissions for Lambda ENI management
        lambda_role.add_to_policy(iam.PolicyStatement(
            effect=iam.Effect.ALLOW,
            actions=[
                "ec2:CreateNetworkInterface",
                "ec2:DescribeNetworkInterfaces",
                "ec2:DeleteNetworkInterface",
                "ec2:AssignPrivateIpAddresses",
                "ec2:UnassignPrivateIpAddresses"
            ],
            resources=["*"]
        ))

        # Grant access to chatbot DynamoDB tables
        chat_sessions_table.grant_read_write_data(lambda_role)
        websocket_connections_table.grant_read_write_data(lambda_role)

        # ========================================
        # RDS PostgreSQL Database Infrastructure
        # ========================================

        # Create database credentials in Secrets Manager
        db_credentials = secretsmanager.Secret(
            self, "DBCredentials",
            secret_name="telehealth/rds/credentials",
            description="Database credentials for Telehealth RDS PostgreSQL",
            generate_secret_string=secretsmanager.SecretStringGenerator(
                secret_string_template='{"username": "postgres"}',
                generate_string_key="password",
                exclude_punctuation=True,
                password_length=32
            )
        )

        # Create RDS parameter group for performance tuning
        rds_parameter_group = rds.ParameterGroup(
            self, "RDSParameterGroup",
            engine=rds.DatabaseInstanceEngine.postgres(
                version=rds.PostgresEngineVersion.VER_15_4
            ),
            description="Parameter group for Telehealth RDS with query logging",
            parameters={
                "shared_preload_libraries": "pg_stat_statements",
                "log_statement": "all",
                "log_min_duration_statement": "1000",  # Log queries > 1 second
                "log_connections": "1",
                "log_disconnections": "1"
            }
        )

        # Create RDS PostgreSQL instance
        rds_instance = rds.DatabaseInstance(
            self, "TelehealthRDS",
            engine=rds.DatabaseInstanceEngine.postgres(
                version=rds.PostgresEngineVersion.VER_15_4
            ),
            instance_type=ec2.InstanceType.of(
                ec2.InstanceClass.BURSTABLE3,
                ec2.InstanceSize.MEDIUM  # db.t3.medium
            ),
            vpc=vpc,
            vpc_subnets=ec2.SubnetSelection(
                subnet_type=ec2.SubnetType.PRIVATE_ISOLATED
            ),
            security_groups=[rds_security_group],
            credentials=rds.Credentials.from_secret(db_credentials),
            database_name="bedrockhealth",
            allocated_storage=20,  # 20 GB initial storage
            max_allocated_storage=100,  # Enable storage autoscaling up to 100 GB
            storage_encrypted=True,
            multi_az=True,  # High availability with Multi-AZ deployment
            backup_retention=Duration.days(7),  # 7-day backup retention
            deletion_protection=True,  # Prevent accidental deletion
            removal_policy=RemovalPolicy.SNAPSHOT,  # Create snapshot on stack deletion
            cloudwatch_logs_exports=["postgresql"],  # Enable CloudWatch logs
            parameter_group=rds_parameter_group,
            publicly_accessible=False  # Not accessible from internet
        )

        # Create RDS Proxy for efficient Lambda connection pooling
        rds_proxy = rds.DatabaseProxy(
            self, "TelehealthRDSProxy",
            proxy_target=rds.ProxyTarget.from_instance(rds_instance),
            secrets=[db_credentials],
            vpc=vpc,
            vpc_subnets=ec2.SubnetSelection(
                subnet_type=ec2.SubnetType.PRIVATE_ISOLATED
            ),
            security_groups=[rds_security_group],
            db_proxy_name="telehealth-rds-proxy",
            require_tls=True,  # Enforce TLS for secure connections
            idle_client_timeout=Duration.minutes(30),  # 30 minute idle timeout
            max_connections_percent=90,  # Use up to 90% of max connections
            max_idle_connections_percent=50  # Keep up to 50% idle connections
        )

        # Grant Lambda role access to RDS Proxy
        rds_proxy.grant_connect(lambda_role, "postgres")

        # ========================================
        # CloudWatch Log Groups
        # ========================================

        # Create Therapist Basic Info Log Group
        # Using consolidated entity naming: therapist-basic-info
        therapist_basic_info_log_group = logs.LogGroup(
            self, "TherapistBasicInfoLambdaLogGroup",
            log_group_name="/aws/lambda/therapist-basic-info",
            retention=logs.RetentionDays.ONE_MONTH,
            removal_policy=RemovalPolicy.DESTROY
        )

        # Create Therapist Profile Log Group
        # Using consolidated entity naming: therapist-profile
        therapist_profile_log_group = logs.LogGroup(
            self, "TherapistProfileLambdaLogGroup",
            log_group_name="/aws/lambda/therapist-profile",
            retention=logs.RetentionDays.ONE_MONTH,
            removal_policy=RemovalPolicy.DESTROY
        )

        # Create Consultation Services Log Group
        consultation_services_log_group = logs.LogGroup(
            self, "ConsultationServicesLambdaLogGroup",
            log_group_name="/aws/lambda/consultation-services",
            retention=logs.RetentionDays.ONE_MONTH,
            removal_policy=RemovalPolicy.DESTROY
        )

        # Create Therapist Availability Log Group
        # Using consolidated entity naming: therapist-availability
        therapist_availability_log_group = logs.LogGroup(
            self, "TherapistAvailabilityLambdaLogGroup",
            log_group_name="/aws/lambda/therapist-availability",
            retention=logs.RetentionDays.ONE_MONTH,
            removal_policy=RemovalPolicy.DESTROY
        )

        clients_lambda = _lambda.Function(
            self, "ClientsLambda",
            runtime=_lambda.Runtime.NODEJS_18_X,
            handler="dist/handler.handler",
            code=_lambda.Code.from_asset("../src/lambdas/clients"),
            role=lambda_role,
            timeout=Duration.seconds(30),
            log_group=clients_log_group,
            vpc=vpc,
            vpc_subnets=ec2.SubnetSelection(
                subnet_type=ec2.SubnetType.PRIVATE_WITH_EGRESS
            ),
            security_groups=[lambda_security_group],
            environment={
                # RDS configuration
                "DATABASE_URL": f"postgresql://postgres:{{{{resolve:secretsmanager:{db_credentials.secret_arn}:SecretString:password}}}}@{rds_proxy.endpoint}:5432/bedrockhealth",
                "RDS_PROXY_ENDPOINT": rds_proxy.endpoint,
                "DB_SECRET_ARN": db_credentials.secret_arn,
                # Configuration
                "JWT_SECRET": "your-super-secret-jwt-key-change-in-production",
                "REGION": self.region,
                "NODE_ENV": "production",
                "LOG_LEVEL": "INFO",
                "SERVICE_NAME": "clients"
            }
        )


        # Create Therapist Basic Info Lambda
        therapist_basic_info_lambda = _lambda.Function(
            self, "TherapistBasicInfoLambda",
            runtime=_lambda.Runtime.NODEJS_18_X,
            handler="dist/handler.handler",
            code=_lambda.Code.from_asset("../src/lambdas/therapist-basic-info"),
            role=lambda_role,
            timeout=Duration.seconds(30),
            memory_size=512,
            log_group=therapist_basic_info_log_group,
            vpc=vpc,
            vpc_subnets=ec2.SubnetSelection(
                subnet_type=ec2.SubnetType.PRIVATE_WITH_EGRESS
            ),
            security_groups=[lambda_security_group],
            environment={
                # RDS configuration
                "DATABASE_URL": f"postgresql://postgres:{{{{resolve:secretsmanager:{db_credentials.secret_arn}:SecretString:password}}}}@{rds_proxy.endpoint}:5432/bedrockhealth",
                "RDS_PROXY_ENDPOINT": rds_proxy.endpoint,
                "DB_SECRET_ARN": db_credentials.secret_arn,
                # Configuration
                "JWT_SECRET": "your-super-secret-jwt-key-change-in-production",
                "REGION": self.region,
                "NODE_ENV": "production",
                "LOG_LEVEL": "INFO",
                "SERVICE_NAME": "therapist-basic-info"
            }
        )

        # Create Therapist Profile Lambda
        therapist_profile_lambda = _lambda.Function(
            self, "TherapistProfileLambda",
            runtime=_lambda.Runtime.NODEJS_18_X,
            handler="dist/handler.handler",
            code=_lambda.Code.from_asset("../src/lambdas/therapist-profile"),
            role=lambda_role,
            timeout=Duration.seconds(30),
            memory_size=512,
            log_group=therapist_profile_log_group,
            vpc=vpc,
            vpc_subnets=ec2.SubnetSelection(
                subnet_type=ec2.SubnetType.PRIVATE_WITH_EGRESS
            ),
            security_groups=[lambda_security_group],
            environment={
                # RDS configuration
                "DATABASE_URL": f"postgresql://postgres:{{{{resolve:secretsmanager:{db_credentials.secret_arn}:SecretString:password}}}}@{rds_proxy.endpoint}:5432/bedrockhealth",
                "RDS_PROXY_ENDPOINT": rds_proxy.endpoint,
                "DB_SECRET_ARN": db_credentials.secret_arn,
                # Configuration
                "JWT_SECRET": "your-super-secret-jwt-key-change-in-production",
                "REGION": self.region,
                "NODE_ENV": "production",
                "LOG_LEVEL": "INFO",
                "SERVICE_NAME": "therapist-profile"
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
            vpc=vpc,
            vpc_subnets=ec2.SubnetSelection(
                subnet_type=ec2.SubnetType.PRIVATE_WITH_EGRESS
            ),
            security_groups=[lambda_security_group],
            environment={
                # RDS configuration
                "DATABASE_URL": f"postgresql://postgres:{{{{resolve:secretsmanager:{db_credentials.secret_arn}:SecretString:password}}}}@{rds_proxy.endpoint}:5432/bedrockhealth",
                "RDS_PROXY_ENDPOINT": rds_proxy.endpoint,
                "DB_SECRET_ARN": db_credentials.secret_arn,
                # Configuration
                "JWT_SECRET": "your-super-secret-jwt-key-change-in-production",
                "REGION": self.region,
                "NODE_ENV": "production",
                "LOG_LEVEL": "INFO",
                "SERVICE_NAME": "consultation-services"
            }
        )

        # Create Therapist Availability Lambda
        therapist_availability_lambda = _lambda.Function(
            self, "TherapistAvailabilityLambda",
            runtime=_lambda.Runtime.NODEJS_18_X,
            handler="dist/handler.handler",
            code=_lambda.Code.from_asset("../src/lambdas/therapist-availability"),
            role=lambda_role,
            timeout=Duration.seconds(30),
            memory_size=512,
            log_group=therapist_availability_log_group,
            vpc=vpc,
            vpc_subnets=ec2.SubnetSelection(
                subnet_type=ec2.SubnetType.PRIVATE_WITH_EGRESS
            ),
            security_groups=[lambda_security_group],
            environment={
                # RDS configuration
                "DATABASE_URL": f"postgresql://postgres:{{{{resolve:secretsmanager:{db_credentials.secret_arn}:SecretString:password}}}}@{rds_proxy.endpoint}:5432/bedrockhealth",
                "RDS_PROXY_ENDPOINT": rds_proxy.endpoint,
                "DB_SECRET_ARN": db_credentials.secret_arn,
                # Configuration
                "JWT_SECRET": "your-super-secret-jwt-key-change-in-production",
                "REGION": self.region,
                "NODE_ENV": "production",
                "LOG_LEVEL": "INFO",
                "SERVICE_NAME": "therapist-availability"
            }
        )

        # Create Therapist Aggregation Log Group
        # Using consolidated entity naming: therapist-aggregation
        therapist_aggregation_log_group = logs.LogGroup(
            self, "TherapistAggregationLambdaLogGroup",
            log_group_name="/aws/lambda/therapist-aggregation",
            retention=logs.RetentionDays.ONE_MONTH,
            removal_policy=RemovalPolicy.DESTROY
        )

        # Create Therapist Aggregation Lambda
        therapist_aggregation_lambda = _lambda.Function(
            self, "TherapistAggregationLambda",
            runtime=_lambda.Runtime.NODEJS_18_X,
            handler="dist/handler.handler",
            code=_lambda.Code.from_asset("../src/lambdas/therapist-aggregation"),
            role=lambda_role,
            timeout=Duration.seconds(30),
            memory_size=1024,  # Higher memory for aggregation operations
            log_group=therapist_aggregation_log_group,
            vpc=vpc,
            vpc_subnets=ec2.SubnetSelection(
                subnet_type=ec2.SubnetType.PRIVATE_WITH_EGRESS
            ),
            security_groups=[lambda_security_group],
            environment={
                # RDS configuration
                "DATABASE_URL": f"postgresql://postgres:{{{{resolve:secretsmanager:{db_credentials.secret_arn}:SecretString:password}}}}@{rds_proxy.endpoint}:5432/bedrockhealth",
                "RDS_PROXY_ENDPOINT": rds_proxy.endpoint,
                "DB_SECRET_ARN": db_credentials.secret_arn,
                # Configuration
                "JWT_SECRET": "your-super-secret-jwt-key-change-in-production",
                "REGION": self.region,
                "NODE_ENV": "production",
                "LOG_LEVEL": "INFO",
                "SERVICE_NAME": "therapist-aggregation",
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
            vpc=vpc,
            vpc_subnets=ec2.SubnetSelection(
                subnet_type=ec2.SubnetType.PRIVATE_WITH_EGRESS
            ),
            security_groups=[lambda_security_group],
            environment={
                # RDS configuration
                "DATABASE_URL": f"postgresql://postgres:{{{{resolve:secretsmanager:{db_credentials.secret_arn}:SecretString:password}}}}@{rds_proxy.endpoint}:5432/bedrockhealth",
                "RDS_PROXY_ENDPOINT": rds_proxy.endpoint,
                "DB_SECRET_ARN": db_credentials.secret_arn,
                # Configuration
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
            log_group_name="/aws/lambda/chatbot",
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
            log_group_name="/aws/lambda/chatbot-websocket",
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

        # ========================================
        # CloudWatch Alarms for RDS
        # ========================================

        # RDS CPU Utilization Alarm
        cloudwatch.Alarm(
            self, "RDSCPUAlarm",
            alarm_name="TelehealthRDS-HighCPU",
            alarm_description="Alarm for RDS high CPU utilization",
            metric=rds_instance.metric_cpu_utilization(
                period=Duration.minutes(5),
                statistic="Average"
            ),
            threshold=80,  # 80% CPU utilization
            evaluation_periods=2,
            treat_missing_data=cloudwatch.TreatMissingData.NOT_BREACHING
        )

        # RDS Database Connections Alarm
        cloudwatch.Alarm(
            self, "RDSConnectionsAlarm",
            alarm_name="TelehealthRDS-HighConnections",
            alarm_description="Alarm for RDS high database connections",
            metric=rds_instance.metric_database_connections(
                period=Duration.minutes(5),
                statistic="Average"
            ),
            threshold=80,  # 80 connections
            evaluation_periods=2,
            treat_missing_data=cloudwatch.TreatMissingData.NOT_BREACHING
        )

        # RDS Free Storage Space Alarm
        cloudwatch.Alarm(
            self, "RDSStorageAlarm",
            alarm_name="TelehealthRDS-LowStorage",
            alarm_description="Alarm for RDS low free storage space",
            metric=rds_instance.metric_free_storage_space(
                period=Duration.minutes(5),
                statistic="Average"
            ),
            threshold=5 * 1024 * 1024 * 1024,  # 5 GB
            comparison_operator=cloudwatch.ComparisonOperator.LESS_THAN_THRESHOLD,
            evaluation_periods=1,
            treat_missing_data=cloudwatch.TreatMissingData.NOT_BREACHING
        )

        # ========================================
        # CloudWatch Alarms for Lambda Functions
        # ========================================

        # Therapist Basic Info Lambda Alarms
        cloudwatch.Alarm(
            self, "TherapistBasicInfoLambdaErrorAlarm",
            alarm_name="TherapistBasicInfoLambda-Errors",
            alarm_description="Alarm for Therapist Basic Info Lambda errors",
            metric=therapist_basic_info_lambda.metric_errors(
                period=Duration.minutes(5),
                statistic="Sum"
            ),
            threshold=5,
            evaluation_periods=2,
            treat_missing_data=cloudwatch.TreatMissingData.NOT_BREACHING
        )

        cloudwatch.Alarm(
            self, "TherapistBasicInfoLambdaDurationAlarm",
            alarm_name="TherapistBasicInfoLambda-Duration",
            alarm_description="Alarm for Therapist Basic Info Lambda high duration",
            metric=therapist_basic_info_lambda.metric_duration(
                period=Duration.minutes(5),
                statistic="Average"
            ),
            threshold=25000,  # 25 seconds (close to 30s timeout)
            evaluation_periods=2,
            treat_missing_data=cloudwatch.TreatMissingData.NOT_BREACHING
        )

        # Therapist Profile Lambda Alarms
        cloudwatch.Alarm(
            self, "TherapistProfileLambdaErrorAlarm",
            alarm_name="TherapistProfileLambda-Errors",
            alarm_description="Alarm for Therapist Profile Lambda errors",
            metric=therapist_profile_lambda.metric_errors(
                period=Duration.minutes(5),
                statistic="Sum"
            ),
            threshold=5,
            evaluation_periods=2,
            treat_missing_data=cloudwatch.TreatMissingData.NOT_BREACHING
        )

        cloudwatch.Alarm(
            self, "TherapistProfileLambdaDurationAlarm",
            alarm_name="TherapistProfileLambda-Duration",
            alarm_description="Alarm for Therapist Profile Lambda high duration",
            metric=therapist_profile_lambda.metric_duration(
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

        # Therapist Availability Lambda Alarms
        cloudwatch.Alarm(
            self, "TherapistAvailabilityLambdaErrorAlarm",
            alarm_name="TherapistAvailabilityLambda-Errors",
            alarm_description="Alarm for Therapist Availability Lambda errors",
            metric=therapist_availability_lambda.metric_errors(
                period=Duration.minutes(5),
                statistic="Sum"
            ),
            threshold=5,
            evaluation_periods=2,
            treat_missing_data=cloudwatch.TreatMissingData.NOT_BREACHING
        )

        cloudwatch.Alarm(
            self, "TherapistAvailabilityLambdaDurationAlarm",
            alarm_name="TherapistAvailabilityLambda-Duration",
            alarm_description="Alarm for Therapist Availability Lambda high duration",
            metric=therapist_availability_lambda.metric_duration(
                period=Duration.minutes(5),
                statistic="Average"
            ),
            threshold=25000,
            evaluation_periods=2,
            treat_missing_data=cloudwatch.TreatMissingData.NOT_BREACHING
        )

        # Therapist Aggregation Lambda Alarms (higher thresholds due to aggregation complexity)
        cloudwatch.Alarm(
            self, "TherapistAggregationLambdaErrorAlarm",
            alarm_name="TherapistAggregationLambda-Errors",
            alarm_description="Alarm for Therapist Aggregation Lambda errors",
            metric=therapist_aggregation_lambda.metric_errors(
                period=Duration.minutes(5),
                statistic="Sum"
            ),
            threshold=10,  # Higher threshold for aggregation service
            evaluation_periods=2,
            treat_missing_data=cloudwatch.TreatMissingData.NOT_BREACHING
        )

        cloudwatch.Alarm(
            self, "TherapistAggregationLambdaDurationAlarm",
            alarm_name="TherapistAggregationLambda-Duration",
            alarm_description="Alarm for Therapist Aggregation Lambda high duration",
            metric=therapist_aggregation_lambda.metric_duration(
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

        clients_integration = apigw_integrations.HttpLambdaIntegration(
            "ClientsIntegration",
            clients_lambda
        )


        therapist_basic_info_integration = apigw_integrations.HttpLambdaIntegration(
            "TherapistBasicInfoIntegration",
            therapist_basic_info_lambda
        )

        therapist_profile_integration = apigw_integrations.HttpLambdaIntegration(
            "TherapistProfileIntegration",
            therapist_profile_lambda
        )

        consultation_services_integration = apigw_integrations.HttpLambdaIntegration(
            "ConsultationServicesIntegration",
            consultation_services_lambda
        )

        therapist_availability_integration = apigw_integrations.HttpLambdaIntegration(
            "TherapistAvailabilityIntegration",
            therapist_availability_lambda
        )

        therapist_aggregation_integration = apigw_integrations.HttpLambdaIntegration(
            "TherapistAggregationIntegration",
            therapist_aggregation_lambda
        )

        appointments_integration = apigw_integrations.HttpLambdaIntegration(
            "AppointmentsIntegration",
            appointments_lambda
        )

        chatbot_integration = apigw_integrations.HttpLambdaIntegration(
            "ChatbotIntegration",
            chatbot_lambda
        )

        # Client routes
        http_api.add_routes(
            path="/clients",
            methods=[apigw.HttpMethod.GET, apigw.HttpMethod.POST],
            integration=clients_integration
        )

        http_api.add_routes(
            path="/clients/{clientId}",
            methods=[apigw.HttpMethod.GET, apigw.HttpMethod.PUT, apigw.HttpMethod.DELETE],
            integration=clients_integration
        )

        http_api.add_routes(
            path="/clients/by-email",
            methods=[apigw.HttpMethod.GET],
            integration=clients_integration
        )

        http_api.add_routes(
            path="/clients/{clientId}/appointments",
            methods=[apigw.HttpMethod.GET],
            integration=clients_integration
        )

        http_api.add_routes(
            path="/clients/{clientId}/reviews",
            methods=[apigw.HttpMethod.POST],
            integration=clients_integration
        )

        # Therapist Basic Info routes
        http_api.add_routes(
            path="/therapists/basic",
            methods=[apigw.HttpMethod.GET, apigw.HttpMethod.POST, apigw.HttpMethod.OPTIONS],
            integration=therapist_basic_info_integration
        )

        http_api.add_routes(
            path="/therapists/basic/{therapistId}",
            methods=[apigw.HttpMethod.GET, apigw.HttpMethod.PUT, apigw.HttpMethod.DELETE, apigw.HttpMethod.OPTIONS],
            integration=therapist_basic_info_integration
        )

        # Therapist Profile routes
        http_api.add_routes(
            path="/therapists/{therapistId}/profile",
            methods=[apigw.HttpMethod.GET, apigw.HttpMethod.POST, apigw.HttpMethod.PUT, apigw.HttpMethod.OPTIONS],
            integration=therapist_profile_integration
        )

        # Therapist Profile Review routes
        http_api.add_routes(
            path="/therapists/{therapistId}/profile/reviews",
            methods=[apigw.HttpMethod.POST, apigw.HttpMethod.OPTIONS],
            integration=therapist_profile_integration
        )

        http_api.add_routes(
            path="/therapists/{therapistId}/profile/reviews/{reviewId}",
            methods=[apigw.HttpMethod.PUT, apigw.HttpMethod.DELETE, apigw.HttpMethod.OPTIONS],
            integration=therapist_profile_integration
        )

        # Consultation Services routes
        http_api.add_routes(
            path="/therapists/services",
            methods=[apigw.HttpMethod.POST, apigw.HttpMethod.OPTIONS],
            integration=consultation_services_integration
        )

        http_api.add_routes(
            path="/therapists/services/{therapistId}",
            methods=[apigw.HttpMethod.GET, apigw.HttpMethod.OPTIONS],
            integration=consultation_services_integration
        )

        http_api.add_routes(
            path="/therapists/services/{therapistId}/{serviceType}",
            methods=[apigw.HttpMethod.GET, apigw.HttpMethod.PUT, apigw.HttpMethod.DELETE, apigw.HttpMethod.OPTIONS],
            integration=consultation_services_integration
        )

        # Therapist Availability routes
        http_api.add_routes(
            path="/therapists/availability",
            methods=[apigw.HttpMethod.POST, apigw.HttpMethod.OPTIONS],
            integration=therapist_availability_integration
        )

        http_api.add_routes(
            path="/therapists/availability/{therapistId}",
            methods=[apigw.HttpMethod.GET, apigw.HttpMethod.PUT, apigw.HttpMethod.OPTIONS],
            integration=therapist_availability_integration
        )

        http_api.add_routes(
            path="/therapists/availability/{therapistId}/slots",
            methods=[apigw.HttpMethod.GET, apigw.HttpMethod.OPTIONS],
            integration=therapist_availability_integration
        )

        http_api.add_routes(
            path="/therapists/availability/{therapistId}/generate-slots",
            methods=[apigw.HttpMethod.POST, apigw.HttpMethod.OPTIONS],
            integration=therapist_availability_integration
        )

        # Therapist Aggregation routes (consolidated API endpoints)
        http_api.add_routes(
            path="/therapists/aggregated/{therapistId}",
            methods=[apigw.HttpMethod.GET, apigw.HttpMethod.OPTIONS],
            integration=therapist_aggregation_integration
        )

        http_api.add_routes(
            path="/therapists/aggregated/batch",
            methods=[apigw.HttpMethod.POST, apigw.HttpMethod.OPTIONS],
            integration=therapist_aggregation_integration
        )

        http_api.add_routes(
            path="/therapists/aggregated/cache/stats",
            methods=[apigw.HttpMethod.GET, apigw.HttpMethod.OPTIONS],
            integration=therapist_aggregation_integration
        )

        http_api.add_routes(
            path="/therapists/aggregated/cache/{therapistId}",
            methods=[apigw.HttpMethod.DELETE, apigw.HttpMethod.OPTIONS],
            integration=therapist_aggregation_integration
        )

        http_api.add_routes(
            path="/therapists/aggregated/cache/cleanup",
            methods=[apigw.HttpMethod.POST, apigw.HttpMethod.OPTIONS],
            integration=therapist_aggregation_integration
        )

        # Backward compatibility endpoint
        http_api.add_routes(
            path="/therapists/{therapistId}/complete",
            methods=[apigw.HttpMethod.GET, apigw.HttpMethod.OPTIONS],
            integration=therapist_aggregation_integration
        )

        # Therapist Search endpoint (uses aggregation service for enhanced search)
        http_api.add_routes(
            path="/therapists/search",
            methods=[apigw.HttpMethod.GET, apigw.HttpMethod.OPTIONS],
            integration=therapist_aggregation_integration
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
            path="/appointments/client",
            methods=[apigw.HttpMethod.GET],
            integration=appointments_integration
        )

        http_api.add_routes(
            path="/appointments/therapist",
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
        
        # RDS Outputs
        CfnOutput(self, "RDSInstanceEndpoint", value=rds_instance.db_instance_endpoint_address)
        CfnOutput(self, "RDSProxyEndpoint", value=rds_proxy.endpoint)
        CfnOutput(self, "DBSecretArn", value=db_credentials.secret_arn)
        CfnOutput(self, "VPCId", value=vpc.vpc_id)
        CfnOutput(self, "DatabaseName", value="bedrockhealth")
        
        # Lambda Outputs
        CfnOutput(self, "ClientsLambdaArn", value=clients_lambda.function_arn)
        CfnOutput(self, "TherapistBasicInfoLambdaArn", value=therapist_basic_info_lambda.function_arn)
        CfnOutput(self, "TherapistProfileLambdaArn", value=therapist_profile_lambda.function_arn)
        CfnOutput(self, "ConsultationServicesLambdaArn", value=consultation_services_lambda.function_arn)
        CfnOutput(self, "TherapistAvailabilityLambdaArn", value=therapist_aggregation_lambda.function_arn)
        CfnOutput(self, "TherapistAggregationLambdaArn", value=therapist_aggregation_lambda.function_arn)
        CfnOutput(self, "AppointmentsLambdaArn", value=appointments_lambda.function_arn)
        CfnOutput(self, "ChatbotLambdaArn", value=chatbot_lambda.function_arn)
        CfnOutput(self, "WebSocketChatbotLambdaArn", value=websocket_chatbot_lambda.function_arn)
        
        # Chatbot DynamoDB Tables (still using DynamoDB)
        CfnOutput(self, "ChatSessionsTableName", value=chat_sessions_table.table_name)
        CfnOutput(self, "WebSocketConnectionsTableName", value=websocket_connections_table.table_name)
