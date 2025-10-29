import * as cdk from 'aws-cdk-lib';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import { Construct } from 'constructs';
import { EnvironmentConfig, getTableName } from '../config/environment';

export interface DatabaseStackProps extends cdk.StackProps {
  environment: string;
  config: EnvironmentConfig;
}

export class DatabaseStack extends cdk.Stack {
  public readonly patientsTable: dynamodb.Table;
  public readonly doctorsTable: dynamodb.Table;
  public readonly appointmentsTable: dynamodb.Table;
  public readonly chatSessionsTable: dynamodb.Table;
  public readonly websocketConnectionsTable: dynamodb.Table;
  
  // Normalized doctor tables
  public readonly doctorBasicInfoTable: dynamodb.Table;
  public readonly doctorProfileTable: dynamodb.Table;
  public readonly consultationServicesTable: dynamodb.Table;
  public readonly doctorAvailabilityTable: dynamodb.Table;

  constructor(scope: Construct, id: string, props: DatabaseStackProps) {
    super(scope, id, props);

    const { environment, config } = props;
    
    // Convert config values to CDK enums
    const billingMode = config.dynamodb.billingMode === 'PAY_PER_REQUEST' 
      ? dynamodb.BillingMode.PAY_PER_REQUEST 
      : dynamodb.BillingMode.PROVISIONED;
      
    const removalPolicy = config.dynamodb.removalPolicy === 'DESTROY' 
      ? cdk.RemovalPolicy.DESTROY 
      : config.dynamodb.removalPolicy === 'RETAIN'
      ? cdk.RemovalPolicy.RETAIN
      : cdk.RemovalPolicy.SNAPSHOT;

    // Patients Table
    this.patientsTable = new dynamodb.Table(this, 'PatientsTable', {
      tableName: getTableName('patients', environment),
      partitionKey: {
        name: 'patientId',
        type: dynamodb.AttributeType.STRING,
      },
      billingMode,
      pointInTimeRecovery: config.dynamodb.pointInTimeRecovery,
      removalPolicy,
    });

    this.patientsTable.addGlobalSecondaryIndex({
      indexName: 'email-index',
      partitionKey: {
        name: 'email',
        type: dynamodb.AttributeType.STRING,
      },
      sortKey: {
        name: 'createdAt',
        type: dynamodb.AttributeType.STRING,
      },
    });

    // Legacy Doctors Table (for backward compatibility)
    this.doctorsTable = new dynamodb.Table(this, 'DoctorsTable', {
      tableName: getTableName('doctors', environment),
      partitionKey: {
        name: 'doctorId',
        type: dynamodb.AttributeType.STRING,
      },
      billingMode,
      pointInTimeRecovery: config.dynamodb.pointInTimeRecovery,
      removalPolicy,
    });

    this.doctorsTable.addGlobalSecondaryIndex({
      indexName: 'email-index',
      partitionKey: {
        name: 'email',
        type: dynamodb.AttributeType.STRING,
      },
      sortKey: {
        name: 'createdAt',
        type: dynamodb.AttributeType.STRING,
      },
    });

    this.doctorsTable.addGlobalSecondaryIndex({
      indexName: 'specialization-index',
      partitionKey: {
        name: 'specialization',
        type: dynamodb.AttributeType.STRING,
      },
      sortKey: {
        name: 'createdAt',
        type: dynamodb.AttributeType.STRING,
      },
    });

    // Doctor Basic Info Table (normalized schema)
    this.doctorBasicInfoTable = new dynamodb.Table(this, 'DoctorBasicInfoTable', {
      tableName: getTableName('doctor-basic-info', environment),
      partitionKey: {
        name: 'doctorId',
        type: dynamodb.AttributeType.STRING,
      },
      billingMode,
      pointInTimeRecovery: config.dynamodb.pointInTimeRecovery,
      removalPolicy,
    });

    this.doctorBasicInfoTable.addGlobalSecondaryIndex({
      indexName: 'location-index',
      partitionKey: {
        name: 'location',
        type: dynamodb.AttributeType.STRING,
      },
      sortKey: {
        name: 'rating',
        type: dynamodb.AttributeType.NUMBER,
      },
    });

    this.doctorBasicInfoTable.addGlobalSecondaryIndex({
      indexName: 'rating-index',
      partitionKey: {
        name: 'rating',
        type: dynamodb.AttributeType.NUMBER,
      },
      sortKey: {
        name: 'yearsExperience',
        type: dynamodb.AttributeType.NUMBER,
      },
    });

    // Doctor Profile Table (normalized schema)
    this.doctorProfileTable = new dynamodb.Table(this, 'DoctorProfileTable', {
      tableName: getTableName('doctor-profile', environment),
      partitionKey: {
        name: 'doctorId',
        type: dynamodb.AttributeType.STRING,
      },
      billingMode,
      pointInTimeRecovery: config.dynamodb.pointInTimeRecovery,
      removalPolicy,
    });

    this.doctorProfileTable.addGlobalSecondaryIndex({
      indexName: 'specialty-index',
      partitionKey: {
        name: 'specialty',
        type: dynamodb.AttributeType.STRING,
      },
      sortKey: {
        name: 'createdAt',
        type: dynamodb.AttributeType.STRING,
      },
    });

    // Consultation Services Table (normalized schema)
    this.consultationServicesTable = new dynamodb.Table(this, 'ConsultationServicesTable', {
      tableName: getTableName('consultation-services', environment),
      partitionKey: {
        name: 'serviceId',
        type: dynamodb.AttributeType.STRING,
      },
      billingMode,
      pointInTimeRecovery: config.dynamodb.pointInTimeRecovery,
      removalPolicy,
    });

    this.consultationServicesTable.addGlobalSecondaryIndex({
      indexName: 'doctor-services-index',
      partitionKey: {
        name: 'doctorId',
        type: dynamodb.AttributeType.STRING,
      },
      sortKey: {
        name: 'isEnabled',
        type: dynamodb.AttributeType.STRING,
      },
    });

    this.consultationServicesTable.addGlobalSecondaryIndex({
      indexName: 'service-type-index',
      partitionKey: {
        name: 'type',
        type: dynamodb.AttributeType.STRING,
      },
      sortKey: {
        name: 'pricePerHour',
        type: dynamodb.AttributeType.NUMBER,
      },
    });

    // Doctor Availability Table (normalized schema)
    this.doctorAvailabilityTable = new dynamodb.Table(this, 'DoctorAvailabilityTable', {
      tableName: getTableName('doctor-availability', environment),
      partitionKey: {
        name: 'availabilityId',
        type: dynamodb.AttributeType.STRING,
      },
      billingMode,
      pointInTimeRecovery: config.dynamodb.pointInTimeRecovery,
      removalPolicy,
    });

    this.doctorAvailabilityTable.addGlobalSecondaryIndex({
      indexName: 'doctor-availability-index',
      partitionKey: {
        name: 'doctorId',
        type: dynamodb.AttributeType.STRING,
      },
      sortKey: {
        name: 'specificDate',
        type: dynamodb.AttributeType.STRING,
      },
    });

    this.doctorAvailabilityTable.addGlobalSecondaryIndex({
      indexName: 'available-slots-index',
      partitionKey: {
        name: 'doctorId',
        type: dynamodb.AttributeType.STRING,
      },
      sortKey: {
        name: 'isRecurring',
        type: dynamodb.AttributeType.STRING,
      },
    });

    // Appointments Table
    this.appointmentsTable = new dynamodb.Table(this, 'AppointmentsTable', {
      tableName: getTableName('appointments', environment),
      partitionKey: {
        name: 'appointmentId',
        type: dynamodb.AttributeType.STRING,
      },
      billingMode,
      pointInTimeRecovery: config.dynamodb.pointInTimeRecovery,
      removalPolicy,
    });

    this.appointmentsTable.addGlobalSecondaryIndex({
      indexName: 'patient-index',
      partitionKey: {
        name: 'patientId',
        type: dynamodb.AttributeType.STRING,
      },
      sortKey: {
        name: 'scheduleDate',
        type: dynamodb.AttributeType.STRING,
      },
    });

    this.appointmentsTable.addGlobalSecondaryIndex({
      indexName: 'doctor-index',
      partitionKey: {
        name: 'doctorId',
        type: dynamodb.AttributeType.STRING,
      },
      sortKey: {
        name: 'scheduleDate',
        type: dynamodb.AttributeType.STRING,
      },
    });

    this.appointmentsTable.addGlobalSecondaryIndex({
      indexName: 'status-index',
      partitionKey: {
        name: 'appointmentStatus',
        type: dynamodb.AttributeType.STRING,
      },
      sortKey: {
        name: 'createdAt',
        type: dynamodb.AttributeType.STRING,
      },
    });

    // Chat Sessions Table
    this.chatSessionsTable = new dynamodb.Table(this, 'ChatSessionsTable', {
      tableName: getTableName('chat-sessions', environment),
      partitionKey: {
        name: 'sessionId',
        type: dynamodb.AttributeType.STRING,
      },
      billingMode,
      pointInTimeRecovery: config.dynamodb.pointInTimeRecovery,
      removalPolicy,
    });

    // WebSocket Connections Table
    this.websocketConnectionsTable = new dynamodb.Table(this, 'WebSocketConnectionsTable', {
      tableName: getTableName('websocket-connections', environment),
      partitionKey: {
        name: 'connectionId',
        type: dynamodb.AttributeType.STRING,
      },
      billingMode,
      pointInTimeRecovery: config.dynamodb.pointInTimeRecovery,
      removalPolicy,
    });

    // Stack outputs
    new cdk.CfnOutput(this, 'PatientsTableName', {
      value: this.patientsTable.tableName,
      exportName: `${environment}-patients-table-name`,
    });

    new cdk.CfnOutput(this, 'DoctorsTableName', {
      value: this.doctorsTable.tableName,
      exportName: `${environment}-doctors-table-name`,
    });

    new cdk.CfnOutput(this, 'DoctorBasicInfoTableName', {
      value: this.doctorBasicInfoTable.tableName,
      exportName: `${environment}-doctor-basic-info-table-name`,
    });

    new cdk.CfnOutput(this, 'DoctorProfileTableName', {
      value: this.doctorProfileTable.tableName,
      exportName: `${environment}-doctor-profile-table-name`,
    });

    new cdk.CfnOutput(this, 'ConsultationServicesTableName', {
      value: this.consultationServicesTable.tableName,
      exportName: `${environment}-consultation-services-table-name`,
    });

    new cdk.CfnOutput(this, 'DoctorAvailabilityTableName', {
      value: this.doctorAvailabilityTable.tableName,
      exportName: `${environment}-doctor-availability-table-name`,
    });

    new cdk.CfnOutput(this, 'AppointmentsTableName', {
      value: this.appointmentsTable.tableName,
      exportName: `${environment}-appointments-table-name`,
    });

    new cdk.CfnOutput(this, 'ChatSessionsTableName', {
      value: this.chatSessionsTable.tableName,
      exportName: `${environment}-chat-sessions-table-name`,
    });

    new cdk.CfnOutput(this, 'WebSocketConnectionsTableName', {
      value: this.websocketConnectionsTable.tableName,
      exportName: `${environment}-websocket-connections-table-name`,
    });
  }
}