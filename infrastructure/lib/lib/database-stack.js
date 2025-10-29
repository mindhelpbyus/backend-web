"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || function (mod) {
    if (mod && mod.__esModule) return mod;
    var result = {};
    if (mod != null) for (var k in mod) if (k !== "default" && Object.prototype.hasOwnProperty.call(mod, k)) __createBinding(result, mod, k);
    __setModuleDefault(result, mod);
    return result;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DatabaseStack = void 0;
const cdk = __importStar(require("aws-cdk-lib"));
const dynamodb = __importStar(require("aws-cdk-lib/aws-dynamodb"));
const environment_1 = require("../config/environment");
class DatabaseStack extends cdk.Stack {
    constructor(scope, id, props) {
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
            tableName: (0, environment_1.getTableName)('patients', environment),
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
            tableName: (0, environment_1.getTableName)('doctors', environment),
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
            tableName: (0, environment_1.getTableName)('doctor-basic-info', environment),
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
            tableName: (0, environment_1.getTableName)('doctor-profile', environment),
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
            tableName: (0, environment_1.getTableName)('consultation-services', environment),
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
            tableName: (0, environment_1.getTableName)('doctor-availability', environment),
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
            tableName: (0, environment_1.getTableName)('appointments', environment),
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
            tableName: (0, environment_1.getTableName)('chat-sessions', environment),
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
            tableName: (0, environment_1.getTableName)('websocket-connections', environment),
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
exports.DatabaseStack = DatabaseStack;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiZGF0YWJhc2Utc3RhY2suanMiLCJzb3VyY2VSb290IjoiIiwic291cmNlcyI6WyIuLi9kYXRhYmFzZS1zdGFjay50cyJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiOzs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7OztBQUFBLGlEQUFtQztBQUNuQyxtRUFBcUQ7QUFFckQsdURBQXdFO0FBT3hFLE1BQWEsYUFBYyxTQUFRLEdBQUcsQ0FBQyxLQUFLO0lBYTFDLFlBQVksS0FBZ0IsRUFBRSxFQUFVLEVBQUUsS0FBeUI7UUFDakUsS0FBSyxDQUFDLEtBQUssRUFBRSxFQUFFLEVBQUUsS0FBSyxDQUFDLENBQUM7UUFFeEIsTUFBTSxFQUFFLFdBQVcsRUFBRSxNQUFNLEVBQUUsR0FBRyxLQUFLLENBQUM7UUFFdEMscUNBQXFDO1FBQ3JDLE1BQU0sV0FBVyxHQUFHLE1BQU0sQ0FBQyxRQUFRLENBQUMsV0FBVyxLQUFLLGlCQUFpQjtZQUNuRSxDQUFDLENBQUMsUUFBUSxDQUFDLFdBQVcsQ0FBQyxlQUFlO1lBQ3RDLENBQUMsQ0FBQyxRQUFRLENBQUMsV0FBVyxDQUFDLFdBQVcsQ0FBQztRQUVyQyxNQUFNLGFBQWEsR0FBRyxNQUFNLENBQUMsUUFBUSxDQUFDLGFBQWEsS0FBSyxTQUFTO1lBQy9ELENBQUMsQ0FBQyxHQUFHLENBQUMsYUFBYSxDQUFDLE9BQU87WUFDM0IsQ0FBQyxDQUFDLE1BQU0sQ0FBQyxRQUFRLENBQUMsYUFBYSxLQUFLLFFBQVE7Z0JBQzVDLENBQUMsQ0FBQyxHQUFHLENBQUMsYUFBYSxDQUFDLE1BQU07Z0JBQzFCLENBQUMsQ0FBQyxHQUFHLENBQUMsYUFBYSxDQUFDLFFBQVEsQ0FBQztRQUUvQixpQkFBaUI7UUFDakIsSUFBSSxDQUFDLGFBQWEsR0FBRyxJQUFJLFFBQVEsQ0FBQyxLQUFLLENBQUMsSUFBSSxFQUFFLGVBQWUsRUFBRTtZQUM3RCxTQUFTLEVBQUUsSUFBQSwwQkFBWSxFQUFDLFVBQVUsRUFBRSxXQUFXLENBQUM7WUFDaEQsWUFBWSxFQUFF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QyxTQUFTO1lBQ3hDLFVBQVUsRUFBRSxHQUFHLFdBQVcsNEJBQTRCO1NBQ3ZELENBQUMsQ0FBQztRQUVILElBQUksR0FBRyxDQUFDLFNBQVMsQ0FBQyxJQUFJLEVBQUUsK0JBQStCLEVBQUU7WUFDdkQsS0FBSyxFQUFFLElBQUksQ0FBQyx5QkFBeUIsQ0FBQyxTQUFTO1lBQy9DLFVBQVUsRUFBRSxHQUFHLFdBQVcsbUNBQW1DO1NBQzlELENBQUMsQ0FBQztRQUVILElBQUksR0FBRyxDQUFDLFNBQVMsQ0FBQyxJQUFJLEVBQUUsNkJBQTZCLEVBQUU7WUFDckQsS0FBSyxFQUFFLElBQUksQ0FBQyx1QkFBdUIsQ0FBQyxTQUFTO1lBQzdDLFVBQVUsRUFBRSxHQUFHLFdBQVcsaUNBQWlDO1NBQzVELENBQUMsQ0FBQztRQUVILElBQUksR0FBRyxDQUFDLFNBQVMsQ0FBQyxJQUFJLEVBQUUsdUJBQXVCLEVBQUU7WUFDL0MsS0FBSyxFQUFFLElBQUksQ0FBQyxpQkFBaUIsQ0FBQyxTQUFTO1lBQ3ZDLFVBQVUsRUFBRSxHQUFHLFdBQVcsMEJBQTBCO1NBQ3JELENBQUMsQ0FBQztRQUVILElBQUksR0FBRyxDQUFDLFNBQVMsQ0FBQyxJQUFJLEVBQUUsdUJBQXVCLEVBQUU7WUFDL0MsS0FBSyxFQUFFLElBQUksQ0FBQyxpQkFBaUIsQ0FBQyxTQUFTO1lBQ3ZDLFVBQVUsRUFBRSxHQUFHLFdBQVcsMkJBQTJCO1NBQ3RELENBQUMsQ0FBQztRQUVILElBQUksR0FBRyxDQUFDLFNBQVMsQ0FBQyxJQUFJLEVBQUUsK0JBQStCLEVBQUU7WUFDdkQsS0FBSyxFQUFFLElBQUksQ0FBQyx5QkFBeUIsQ0FBQyxTQUFTO1lBQy9DLFVBQVUsRUFBRSxHQUFHLFdBQVcsbUNBQW1DO1NBQzlELENBQUMsQ0FBQztJQUNMLENBQUM7Q0FDRjtBQW5WRCxzQ0FtVkMiLCJzb3VyY2VzQ29udGVudCI6WyJpbXBvcnQgKiBhcyBjZGsgZnJvbSAnYXdzLWNkay1saWInO1xuaW1wb3J0ICogYXMgZHluYW1vZGIgZnJvbSAnYXdzLWNkay1saWIvYXdzLWR5bmFtb2RiJztcbmltcG9ydCB7IENvbnN0cnVjdCB9IGZyb20gJ2NvbnN0cnVjdHMnO1xuaW1wb3J0IHsgRW52aXJvbm1lbnRDb25maWcsIGdldFRhYmxlTmFtZSB9IGZyb20gJy4uL2NvbmZpZy9lbnZpcm9ubWVudCc7XG5cbmV4cG9ydCBpbnRlcmZhY2UgRGF0YWJhc2VTdGFja1Byb3BzIGV4dGVuZHMgY2RrLlN0YWNrUHJvcHMge1xuICBlbnZpcm9ubWVudDogc3RyaW5nO1xuICBjb25maWc6IEVudmlyb25tZW50Q29uZmlnO1xufVxuXG5leHBvcnQgY2xhc3MgRGF0YWJhc2VTdGFjayBleHRlbmRzIGNkay5TdGFjayB7XG4gIHB1YmxpYyByZWFkb25seSBwYXRpZW50c1RhYmxlOiBkeW5hbW9kYi5UYWJsZTtcbiAgcHVibGljIHJlYWRvbmx5IGRvY3RvcnNUYWJsZTogZHluYW1vZGIuVGFibGU7XG4gIHB1YmxpYyByZWFkb25seSBhcHBvaW50bWVudHNUYWJsZTogZHluYW1vZGIuVGFibGU7XG4gIHB1YmxpYyByZWFkb25seSBjaGF0U2Vzc2lvbnNUYWJsZTogZHluYW1vZGIuVGFibGU7XG4gIHB1YmxpYyByZWFkb25seSB3ZWJzb2NrZXRDb25uZWN0aW9uc1RhYmxlOiBkeW5hbW9kYi5UYWJsZTtcbiAgXG4gIC8vIE5vcm1hbGl6ZWQgZG9jdG9yIHRhYmxlc1xuICBwdWJsaWMgcmVhZG9ubHkgZG9jdG9yQmFzaWNJbmZvVGFibGU6IGR5bmFtb2RiLlRhYmxlO1xuICBwdWJsaWMgcmVhZG9ubHkgZG9jdG9yUHJvZmlsZVRhYmxlOiBkeW5hbW9kYi5UYWJsZTtcbiAgcHVibGljIHJlYWRvbmx5IGNvbnN1bHRhdGlvblNlcnZpY2VzVGFibGU6IGR5bmFtb2RiLlRhYmxlO1xuICBwdWJsaWMgcmVhZG9ubHkgZG9jdG9yQXZhaWxhYmlsaXR5VGFibGU6IGR5bmFtb2RiLlRhYmxlO1xuXG4gIGNvbnN0cnVjdG9yKHNjb3BlOiBDb25zdHJ1Y3QsIGlkOiBzdHJpbmcsIHByb3BzOiBEYXRhYmFzZVN0YWNrUHJvcHMpIHtcbiAgICBzdXBlcihzY29wZSwgaWQsIHByb3BzKTtcblxuICAgIGNvbnN0IHsgZW52aXJvbm1lbnQsIGNvbmZpZyB9ID0gcHJvcHM7XG4gICAgXG4gICAgLy8gQ29udmVydCBjb25maWcgdmFsdWVzIHRvIENESyBlbnVtc1xuICAgIGNvbnN0IGJpbGxpbmdNb2RlID0gY29uZmlnLmR5bmFtb2RiLmJpbGxpbmdNb2RlID09PSAnUEFZX1BFUl9SRVFVRVNUJyBcbiAgICAgID8gZHluYW1vZGIuQmlsbGluZ01vZGUuUEFZX1BFUl9SRVFVRVNUIFxuICAgICAgOiBkeW5hbW9kYi5CaWxsaW5nTW9kZS5QUk9WSVNJT05FRDtcbiAgICAgIFxuICAgIGNvbnN0IHJlbW92YWxQb2xpY3kgPSBjb25maWcuZHluYW1vZGIucmVtb3ZhbFBvbGljeSA9PT0gJ0RFU1RST1knIFxuICAgICAgPyBjZGsuUmVtb3ZhbFBvbGljeS5ERVNUUk9ZIFxuICAgICAgOiBjb25maWcuZHluYW1vZGIucmVtb3ZhbFBvbGljeSA9PT0gJ1JFVEFJTidcbiAgICAgID8gY2RrLlJlbW92YWxQb2xpY3kuUkVUQUlOXG4gICAgICA6IGNkay5SZW1vdmFsUG9saWN5LlNOQVBTSE9UO1xuXG4gICAgLy8gUGF0aWVudHMgVGFibGVcbiAgICB0aGlzLnBhdGllbnRzVGFibGUgPSBuZXcgZHluYW1vZGIuVGFibGUodGhpcywgJ1BhdGllbnRzVGFibGUnLCB7XG4gICAgICB0YWJsZU5hbWU6IGdldFRhYmxlTmFtZSgncGF0aWVudHMnLCBlbnZpcm9ubWVudCksXG4gICAgICBwYXJ0aXRpb25LZXk6IHtcbiAgICAgICAgbmFtZTogJ3BhdGllbnRJZCcsXG4gICAgICAgIHR5cGU6IGR5bmFtb2RiLkF0dHJpYnV0ZVR5cGUuU1RSSU5HLFxuICAgICAgfSxcbiAgICAgIGJpbGxpbmdNb2RlLFxuICAgICAgcG9pbnRJblRpbWVSZWNvdmVyeTogY29uZmlnLmR5bmFtb2RiLnBvaW50SW5UaW1lUmVjb3ZlcnksXG4gICAgICByZW1vdmFsUG9saWN5LFxuICAgIH0pO1xuXG4gICAgdGhpcy5wYXRpZW50c1RhYmxlLmFkZEdsb2JhbFNlY29uZGFyeUluZGV4KHtcbiAgICAgIGluZGV4TmFtZTogJ2VtYWlsLWluZGV4JyxcbiAgICAgIHBhcnRpdGlvbktleToge1xuICAgICAgICBuYW1lOiAnZW1haWwnLFxuICAgICAgICB0eXBlOiBkeW5hbW9kYi5BdHRyaWJ1dGVUeXBlLlNUUklORyxcbiAgICAgIH0sXG4gICAgICBzb3J0S2V5OiB7XG4gICAgICAgIG5hbWU6ICdjcmVhdGVkQXQnLFxuICAgICAgICB0eXBlOiBkeW5hbW9kYi5BdHRyaWJ1dGVUeXBlLlNUUklORyxcbiAgICAgIH0sXG4gICAgfSk7XG5cbiAgICAvLyBMZWdhY3kgRG9jdG9ycyBUYWJsZSAoZm9yIGJhY2t3YXJkIGNvbXBhdGliaWxpdHkpXG4gICAgdGhpcy5kb2N0b3JzVGFibGUgPSBuZXcgZHluYW1vZGIuVGFibGUodGhpcywgJ0RvY3RvcnNUYWJsZScsIHtcbiAgICAgIHRhYmxlTmFtZTogZ2V0VGFibGVOYW1lKCdkb2N0b3JzJywgZW52aXJvbm1lbnQpLFxuICAgICAgcGFydGl0aW9uS2V5OiB7XG4gICAgICAgIG5hbWU6ICdkb2N0b3JJZCcsXG4gICAgICAgIHR5cGU6IGR5bmFtb2RiLkF0dHJpYnV0ZVR5cGUuU1RSSU5HLFxuICAgICAgfSxcbiAgICAgIGJpbGxpbmdNb2RlLFxuICAgICAgcG9pbnRJblRpbWVSZWNvdmVyeTogY29uZmlnLmR5bmFtb2RiLnBvaW50SW5UaW1lUmVjb3ZlcnksXG4gICAgICByZW1vdmFsUG9saWN5LFxuICAgIH0pO1xuXG4gICAgdGhpcy5kb2N0b3JzVGFibGUuYWRkR2xvYmFsU2Vjb25kYXJ5SW5kZXgoe1xuICAgICAgaW5kZXhOYW1lOiAnZW1haWwtaW5kZXgnLFxuICAgICAgcGFydGl0aW9uS2V5OiB7XG4gICAgICAgIG5hbWU6ICdlbWFpbCcsXG4gICAgICAgIHR5cGU6IGR5bmFtb2RiLkF0dHJpYnV0ZVR5cGUuU1RSSU5HLFxuICAgICAgfSxcbiAgICAgIHNvcnRLZXk6IHtcbiAgICAgICAgbmFtZTogJ2NyZWF0ZWRBdCcsXG4gICAgICAgIHR5cGU6IGR5bmFtb2RiLkF0dHJpYnV0ZVR5cGUuU1RSSU5HLFxuICAgICAgfSxcbiAgICB9KTtcblxuICAgIHRoaXMuZG9jdG9yc1RhYmxlLmFkZEdsb2JhbFNlY29uZGFyeUluZGV4KHtcbiAgICAgIGluZGV4TmFtZTogJ3NwZWNpYWxpemF0aW9uLWluZGV4JyxcbiAgICAgIHBhcnRpdGlvbktleToge1xuICAgICAgICBuYW1lOiAnc3BlY2lhbGl6YXRpb24nLFxuICAgICAgICB0eXBlOiBkeW5hbW9kYi5BdHRyaWJ1dGVUeXBlLlNUUklORyxcbiAgICAgIH0sXG4gICAgICBzb3J0S2V5OiB7XG4gICAgICAgIG5hbWU6ICdjcmVhdGVkQXQnLFxuICAgICAgICB0eXBlOiBkeW5hbW9kYi5BdHRyaWJ1dGVUeXBlLlNUUklORyxcbiAgICAgIH0sXG4gICAgfSk7XG5cbiAgICAvLyBEb2N0b3IgQmFzaWMgSW5mbyBUYWJsZSAobm9ybWFsaXplZCBzY2hlbWEpXG4gICAgdGhpcy5kb2N0b3JCYXNpY0luZm9UYWJsZSA9IG5ldyBkeW5hbW9kYi5UYWJsZSh0aGlzLCAnRG9jdG9yQmFzaWNJbmZvVGFibGUnLCB7XG4gICAgICB0YWJsZU5hbWU6IGdldFRhYmxlTmFtZSgnZG9jdG9yLWJhc2ljLWluZm8nLCBlbnZpcm9ubWVudCksXG4gICAgICBwYXJ0aXRpb25LZXk6IHtcbiAgICAgICAgbmFtZTogJ2RvY3RvcklkJyxcbiAgICAgICAgdHlwZTogZHluYW1vZGIuQXR0cmlidXRlVHlwZS5TVFJJTkcsXG4gICAgICB9LFxuICAgICAgYmlsbGluZ01vZGUsXG4gICAgICBwb2ludEluVGltZVJlY292ZXJ5OiBjb25maWcuZHluYW1vZGIucG9pbnRJblRpbWVSZWNvdmVyeSxcbiAgICAgIHJlbW92YWxQb2xpY3ksXG4gICAgfSk7XG5cbiAgICB0aGlzLmRvY3RvckJhc2ljSW5mb1RhYmxlLmFkZEdsb2JhbFNlY29uZGFyeUluZGV4KHtcbiAgICAgIGluZGV4TmFtZTogJ2xvY2F0aW9uLWluZGV4JyxcbiAgICAgIHBhcnRpdGlvbktleToge1xuICAgICAgICBuYW1lOiAnbG9jYXRpb24nLFxuICAgICAgICB0eXBlOiBkeW5hbW9kYi5BdHRyaWJ1dGVUeXBlLlNUUklORyxcbiAgICAgIH0sXG4gICAgICBzb3J0S2V5OiB7XG4gICAgICAgIG5hbWU6ICdyYXRpbmcnLFxuICAgICAgICB0eXBlOiBkeW5hbW9kYi5BdHRyaWJ1dGVUeXBlLk5VTUJFUixcbiAgICAgIH0sXG4gICAgfSk7XG5cbiAgICB0aGlzLmRvY3RvckJhc2ljSW5mb1RhYmxlLmFkZEdsb2JhbFNlY29uZGFyeUluZGV4KHtcbiAgICAgIGluZGV4TmFtZTogJ3JhdGluZy1pbmRleCcsXG4gICAgICBwYXJ0aXRpb25LZXk6IHtcbiAgICAgICAgbmFtZTogJ3JhdGluZycsXG4gICAgICAgIHR5cGU6IGR5bmFtb2RiLkF0dHJpYnV0ZVR5cGUuTlVNQkVSLFxuICAgICAgfSxcbiAgICAgIHNvcnRLZXk6IHtcbiAgICAgICAgbmFtZTogJ3llYXJzRXhwZXJpZW5jZScsXG4gICAgICAgIHR5cGU6IGR5bmFtb2RiLkF0dHJpYnV0ZVR5cGUuTlVNQkVSLFxuICAgICAgfSxcbiAgICB9KTtcblxuICAgIC8vIERvY3RvciBQcm9maWxlIFRhYmxlIChub3JtYWxpemVkIHNjaGVtYSlcbiAgICB0aGlzLmRvY3RvclByb2ZpbGVUYWJsZSA9IG5ldyBkeW5hbW9kYi5UYWJsZSh0aGlzLCAnRG9jdG9yUHJvZmlsZVRhYmxlJywge1xuICAgICAgdGFibGVOYW1lOiBnZXRUYWJsZU5hbWUoJ2RvY3Rvci1wcm9maWxlJywgZW52aXJvbm1lbnQpLFxuICAgICAgcGFydGl0aW9uS2V5OiB7XG4gICAgICAgIG5hbWU6ICdkb2N0b3JJZCcsXG4gICAgICAgIHR5cGU6IGR5bmFtb2RiLkF0dHJpYnV0ZVR5cGUuU1RSSU5HLFxuICAgICAgfSxcbiAgICAgIGJpbGxpbmdNb2RlLFxuICAgICAgcG9pbnRJblRpbWVSZWNvdmVyeTogY29uZmlnLmR5bmFtb2RiLnBvaW50SW5UaW1lUmVjb3ZlcnksXG4gICAgICByZW1vdmFsUG9saWN5LFxuICAgIH0pO1xuXG4gICAgdGhpcy5kb2N0b3JQcm9maWxlVGFibGUuYWRkR2xvYmFsU2Vjb25kYXJ5SW5kZXgoe1xuICAgICAgaW5kZXhOYW1lOiAnc3BlY2lhbHR5LWluZGV4JyxcbiAgICAgIHBhcnRpdGlvbktleToge1xuICAgICAgICBuYW1lOiAnc3BlY2lhbHR5JyxcbiAgICAgICAgdHlwZTogZHluYW1vZGIuQXR0cmlidXRlVHlwZS5TVFJJTkcsXG4gICAgICB9LFxuICAgICAgc29ydEtleToge1xuICAgICAgICBuYW1lOiAnY3JlYXRlZEF0JyxcbiAgICAgICAgdHlwZTogZHluYW1vZGIuQXR0cmlidXRlVHlwZS5TVFJJTkcsXG4gICAgICB9LFxuICAgIH0pO1xuXG4gICAgLy8gQ29uc3VsdGF0aW9uIFNlcnZpY2VzIFRhYmxlIChub3JtYWxpemVkIHNjaGVtYSlcbiAgICB0aGlzLmNvbnN1bHRhdGlvblNlcnZpY2VzVGFibGUgPSBuZXcgZHluYW1vZGIuVGFibGUodGhpcywgJ0NvbnN1bHRhdGlvblNlcnZpY2VzVGFibGUnLCB7XG4gICAgICB0YWJsZU5hbWU6IGdldFRhYmxlTmFtZSgnY29uc3VsdGF0aW9uLXNlcnZpY2VzJywgZW52aXJvbm1lbnQpLFxuICAgICAgcGFydGl0aW9uS2V5OiB7XG4gICAgICAgIG5hbWU6ICdzZXJ2aWNlSWQnLFxuICAgICAgICB0eXBlOiBkeW5hbW9kYi5BdHRyaWJ1dGVUeXBlLlNUUklORyxcbiAgICAgIH0sXG4gICAgICBiaWxsaW5nTW9kZSxcbiAgICAgIHBvaW50SW5UaW1lUmVjb3Zlcnk6IGNvbmZpZy5keW5hbW9kYi5wb2ludEluVGltZVJlY292ZXJ5LFxuICAgICAgcmVtb3ZhbFBvbGljeSxcbiAgICB9KTtcblxuICAgIHRoaXMuY29uc3VsdGF0aW9uU2VydmljZXNUYWJsZS5hZGRHbG9iYWxTZWNvbmRhcnlJbmRleCh7XG4gICAgICBpbmRleE5hbWU6ICdkb2N0b3Itc2VydmljZXMtaW5kZXgnLFxuICAgICAgcGFydGl0aW9uS2V5OiB7XG4gICAgICAgIG5hbWU6ICdkb2N0b3JJZCcsXG4gICAgICAgIHR5cGU6IGR5bmFtb2RiLkF0dHJpYnV0ZVR5cGUuU1RSSU5HLFxuICAgICAgfSxcbiAgICAgIHNvcnRLZXk6IHtcbiAgICAgICAgbmFtZTogJ2lzRW5hYmxlZCcsXG4gICAgICAgIHR5cGU6IGR5bmFtb2RiLkF0dHJpYnV0ZVR5cGUuU1RSSU5HLFxuICAgICAgfSxcbiAgICB9KTtcblxuICAgIHRoaXMuY29uc3VsdGF0aW9uU2VydmljZXNUYWJsZS5hZGRHbG9iYWxTZWNvbmRhcnlJbmRleCh7XG4gICAgICBpbmRleE5hbWU6ICdzZXJ2aWNlLXR5cGUtaW5kZXgnLFxuICAgICAgcGFydGl0aW9uS2V5OiB7XG4gICAgICAgIG5hbWU6ICd0eXBlJyxcbiAgICAgICAgdHlwZTogZHluYW1vZGIuQXR0cmlidXRlVHlwZS5TVFJJTkcsXG4gICAgICB9LFxuICAgICAgc29ydEtleToge1xuICAgICAgICBuYW1lOiAncHJpY2VQZXJIb3VyJyxcbiAgICAgICAgdHlwZTogZHluYW1vZGIuQXR0cmlidXRlVHlwZS5OVU1CRVIsXG4gICAgICB9LFxuICAgIH0pO1xuXG4gICAgLy8gRG9jdG9yIEF2YWlsYWJpbGl0eSBUYWJsZSAobm9ybWFsaXplZCBzY2hlbWEpXG4gICAgdGhpcy5kb2N0b3JBdmFpbGFiaWxpdHlUYWJsZSA9IG5ldyBkeW5hbW9kYi5UYWJsZSh0aGlzLCAnRG9jdG9yQXZhaWxhYmlsaXR5VGFibGUnLCB7XG4gICAgICB0YWJsZU5hbWU6IGdldFRhYmxlTmFtZSgnZG9jdG9yLWF2YWlsYWJpbGl0eScsIGVudmlyb25tZW50KSxcbiAgICAgIHBhcnRpdGlvbktleToge1xuICAgICAgICBuYW1lOiAnYXZhaWxhYmlsaXR5SWQnLFxuICAgICAgICB0eXBlOiBkeW5hbW9kYi5BdHRyaWJ1dGVUeXBlLlNUUklORyxcbiAgICAgIH0sXG4gICAgICBiaWxsaW5nTW9kZSxcbiAgICAgIHBvaW50SW5UaW1lUmVjb3Zlcnk6IGNvbmZpZy5keW5hbW9kYi5wb2ludEluVGltZVJlY292ZXJ5LFxuICAgICAgcmVtb3ZhbFBvbGljeSxcbiAgICB9KTtcblxuICAgIHRoaXMuZG9jdG9yQXZhaWxhYmlsaXR5VGFibGUuYWRkR2xvYmFsU2Vjb25kYXJ5SW5kZXgoe1xuICAgICAgaW5kZXhOYW1lOiAnZG9jdG9yLWF2YWlsYWJpbGl0eS1pbmRleCcsXG4gICAgICBwYXJ0aXRpb25LZXk6IHtcbiAgICAgICAgbmFtZTogJ2RvY3RvcklkJyxcbiAgICAgICAgdHlwZTogZHluYW1vZGIuQXR0cmlidXRlVHlwZS5TVFJJTkcsXG4gICAgICB9LFxuICAgICAgc29ydEtleToge1xuICAgICAgICBuYW1lOiAnc3BlY2lmaWNEYXRlJyxcbiAgICAgICAgdHlwZTogZHluYW1vZGIuQXR0cmlidXRlVHlwZS5TVFJJTkcsXG4gICAgICB9LFxuICAgIH0pO1xuXG4gICAgdGhpcy5kb2N0b3JBdmFpbGFiaWxpdHlUYWJsZS5hZGRHbG9iYWxTZWNvbmRhcnlJbmRleCh7XG4gICAgICBpbmRleE5hbWU6ICdhdmFpbGFibGUtc2xvdHMtaW5kZXgnLFxuICAgICAgcGFydGl0aW9uS2V5OiB7XG4gICAgICAgIG5hbWU6ICdkb2N0b3JJZCcsXG4gICAgICAgIHR5cGU6IGR5bmFtb2RiLkF0dHJpYnV0ZVR5cGUuU1RSSU5HLFxuICAgICAgfSxcbiAgICAgIHNvcnRLZXk6IHtcbiAgICAgICAgbmFtZTogJ2lzUmVjdXJyaW5nJyxcbiAgICAgICAgdHlwZTogZHluYW1vZGIuQXR0cmlidXRlVHlwZS5TVFJJTkcsXG4gICAgICB9LFxuICAgIH0pO1xuXG4gICAgLy8gQXBwb2ludG1lbnRzIFRhYmxlXG4gICAgdGhpcy5hcHBvaW50bWVudHNUYWJsZSA9IG5ldyBkeW5hbW9kYi5UYWJsZSh0aGlzLCAnQXBwb2ludG1lbnRzVGFibGUnLCB7XG4gICAgICB0YWJsZU5hbWU6IGdldFRhYmxlTmFtZSgnYXBwb2ludG1lbnRzJywgZW52aXJvbm1lbnQpLFxuICAgICAgcGFydGl0aW9uS2V5OiB7XG4gICAgICAgIG5hbWU6ICdhcHBvaW50bWVudElkJyxcbiAgICAgICAgdHlwZTogZHluYW1vZGIuQXR0cmlidXRlVHlwZS5TVFJJTkcsXG4gICAgICB9LFxuICAgICAgYmlsbGluZ01vZGUsXG4gICAgICBwb2ludEluVGltZVJlY292ZXJ5OiBjb25maWcuZHluYW1vZGIucG9pbnRJblRpbWVSZWNvdmVyeSxcbiAgICAgIHJlbW92YWxQb2xpY3ksXG4gICAgfSk7XG5cbiAgICB0aGlzLmFwcG9pbnRtZW50c1RhYmxlLmFkZEdsb2JhbFNlY29uZGFyeUluZGV4KHtcbiAgICAgIGluZGV4TmFtZTogJ3BhdGllbnQtaW5kZXgnLFxuICAgICAgcGFydGl0aW9uS2V5OiB7XG4gICAgICAgIG5hbWU6ICdwYXRpZW50SWQnLFxuICAgICAgICB0eXBlOiBkeW5hbW9kYi5BdHRyaWJ1dGVUeXBlLlNUUklORyxcbiAgICAgIH0sXG4gICAgICBzb3J0S2V5OiB7XG4gICAgICAgIG5hbWU6ICdzY2hlZHVsZURhdGUnLFxuICAgICAgICB0eXBlOiBkeW5hbW9kYi5BdHRyaWJ1dGVUeXBlLlNUUklORyxcbiAgICAgIH0sXG4gICAgfSk7XG5cbiAgICB0aGlzLmFwcG9pbnRtZW50c1RhYmxlLmFkZEdsb2JhbFNlY29uZGFyeUluZGV4KHtcbiAgICAgIGluZGV4TmFtZTogJ2RvY3Rvci1pbmRleCcsXG4gICAgICBwYXJ0aXRpb25LZXk6IHtcbiAgICAgICAgbmFtZTogJ2RvY3RvcklkJyxcbiAgICAgICAgdHlwZTogZHluYW1vZGIuQXR0cmlidXRlVHlwZS5TVFJJTkcsXG4gICAgICB9LFxuICAgICAgc29ydEtleToge1xuICAgICAgICBuYW1lOiAnc2NoZWR1bGVEYXRlJyxcbiAgICAgICAgdHlwZTogZHluYW1vZGIuQXR0cmlidXRlVHlwZS5TVFJJTkcsXG4gICAgICB9LFxuICAgIH0pO1xuXG4gICAgdGhpcy5hcHBvaW50bWVudHNUYWJsZS5hZGRHbG9iYWxTZWNvbmRhcnlJbmRleCh7XG4gICAgICBpbmRleE5hbWU6ICdzdGF0dXMtaW5kZXgnLFxuICAgICAgcGFydGl0aW9uS2V5OiB7XG4gICAgICAgIG5hbWU6ICdhcHBvaW50bWVudFN0YXR1cycsXG4gICAgICAgIHR5cGU6IGR5bmFtb2RiLkF0dHJpYnV0ZVR5cGUuU1RSSU5HLFxuICAgICAgfSxcbiAgICAgIHNvcnRLZXk6IHtcbiAgICAgICAgbmFtZTogJ2NyZWF0ZWRBdCcsXG4gICAgICAgIHR5cGU6IGR5bmFtb2RiLkF0dHJpYnV0ZVR5cGUuU1RSSU5HLFxuICAgICAgfSxcbiAgICB9KTtcblxuICAgIC8vIENoYXQgU2Vzc2lvbnMgVGFibGVcbiAgICB0aGlzLmNoYXRTZXNzaW9uc1RhYmxlID0gbmV3IGR5bmFtb2RiLlRhYmxlKHRoaXMsICdDaGF0U2Vzc2lvbnNUYWJsZScsIHtcbiAgICAgIHRhYmxlTmFtZTogZ2V0VGFibGVOYW1lKCdjaGF0LXNlc3Npb25zJywgZW52aXJvbm1lbnQpLFxuICAgICAgcGFydGl0aW9uS2V5OiB7XG4gICAgICAgIG5hbWU6ICdzZXNzaW9uSWQnLFxuICAgICAgICB0eXBlOiBkeW5hbW9kYi5BdHRyaWJ1dGVUeXBlLlNUUklORyxcbiAgICAgIH0sXG4gICAgICBiaWxsaW5nTW9kZSxcbiAgICAgIHBvaW50SW5UaW1lUmVjb3Zlcnk6IGNvbmZpZy5keW5hbW9kYi5wb2ludEluVGltZVJlY292ZXJ5LFxuICAgICAgcmVtb3ZhbFBvbGljeSxcbiAgICB9KTtcblxuICAgIC8vIFdlYlNvY2tldCBDb25uZWN0aW9ucyBUYWJsZVxuICAgIHRoaXMud2Vic29ja2V0Q29ubmVjdGlvbnNUYWJsZSA9IG5ldyBkeW5hbW9kYi5UYWJsZSh0aGlzLCAnV2ViU29ja2V0Q29ubmVjdGlvbnNUYWJsZScsIHtcbiAgICAgIHRhYmxlTmFtZTogZ2V0VGFibGVOYW1lKCd3ZWJzb2NrZXQtY29ubmVjdGlvbnMnLCBlbnZpcm9ubWVudCksXG4gICAgICBwYXJ0aXRpb25LZXk6IHtcbiAgICAgICAgbmFtZTogJ2Nvbm5lY3Rpb25JZCcsXG4gICAgICAgIHR5cGU6IGR5bmFtb2RiLkF0dHJpYnV0ZVR5cGUuU1RSSU5HLFxuICAgICAgfSxcbiAgICAgIGJpbGxpbmdNb2RlLFxuICAgICAgcG9pbnRJblRpbWVSZWNvdmVyeTogY29uZmlnLmR5bmFtb2RiLnBvaW50SW5UaW1lUmVjb3ZlcnksXG4gICAgICByZW1vdmFsUG9saWN5LFxuICAgIH0pO1xuXG4gICAgLy8gU3RhY2sgb3V0cHV0c1xuICAgIG5ldyBjZGsuQ2ZuT3V0cHV0KHRoaXMsICdQYXRpZW50c1RhYmxlTmFtZScsIHtcbiAgICAgIHZhbHVlOiB0aGlzLnBhdGllbnRzVGFibGUudGFibGVOYW1lLFxuICAgICAgZXhwb3J0TmFtZTogYCR7ZW52aXJvbm1lbnR9LXBhdGllbnRzLXRhYmxlLW5hbWVgLFxuICAgIH0pO1xuXG4gICAgbmV3IGNkay5DZm5PdXRwdXQodGhpcywgJ0RvY3RvcnNUYWJsZU5hbWUnLCB7XG4gICAgICB2YWx1ZTogdGhpcy5kb2N0b3JzVGFibGUudGFibGVOYW1lLFxuICAgICAgZXhwb3J0TmFtZTogYCR7ZW52aXJvbm1lbnR9LWRvY3RvcnMtdGFibGUtbmFtZWAsXG4gICAgfSk7XG5cbiAgICBuZXcgY2RrLkNmbk91dHB1dCh0aGlzLCAnRG9jdG9yQmFzaWNJbmZvVGFibGVOYW1lJywge1xuICAgICAgdmFsdWU6IHRoaXMuZG9jdG9yQmFzaWNJbmZvVGFibGUudGFibGVOYW1lLFxuICAgICAgZXhwb3J0TmFtZTogYCR7ZW52aXJvbm1lbnR9LWRvY3Rvci1iYXNpYy1pbmZvLXRhYmxlLW5hbWVgLFxuICAgIH0pO1xuXG4gICAgbmV3IGNkay5DZm5PdXRwdXQodGhpcywgJ0RvY3RvclByb2ZpbGVUYWJsZU5hbWUnLCB7XG4gICAgICB2YWx1ZTogdGhpcy5kb2N0b3JQcm9maWxlVGFibGUudGFibGVOYW1lLFxuICAgICAgZXhwb3J0TmFtZTogYCR7ZW52aXJvbm1lbnR9LWRvY3Rvci1wcm9maWxlLXRhYmxlLW5hbWVgLFxuICAgIH0pO1xuXG4gICAgbmV3IGNkay5DZm5PdXRwdXQodGhpcywgJ0NvbnN1bHRhdGlvblNlcnZpY2VzVGFibGVOYW1lJywge1xuICAgICAgdmFsdWU6IHRoaXMuY29uc3VsdGF0aW9uU2VydmljZXNUYWJsZS50YWJsZU5hbWUsXG4gICAgICBleHBvcnROYW1lOiBgJHtlbnZpcm9ubWVudH0tY29uc3VsdGF0aW9uLXNlcnZpY2VzLXRhYmxlLW5hbWVgLFxuICAgIH0pO1xuXG4gICAgbmV3IGNkay5DZm5PdXRwdXQodGhpcywgJ0RvY3RvckF2YWlsYWJpbGl0eVRhYmxlTmFtZScsIHtcbiAgICAgIHZhbHVlOiB0aGlzLmRvY3RvckF2YWlsYWJpbGl0eVRhYmxlLnRhYmxlTmFtZSxcbiAgICAgIGV4cG9ydE5hbWU6IGAke2Vudmlyb25tZW50fS1kb2N0b3ItYXZhaWxhYmlsaXR5LXRhYmxlLW5hbWVgLFxuICAgIH0pO1xuXG4gICAgbmV3IGNkay5DZm5PdXRwdXQodGhpcywgJ0FwcG9pbnRtZW50c1RhYmxlTmFtZScsIHtcbiAgICAgIHZhbHVlOiB0aGlzLmFwcG9pbnRtZW50c1RhYmxlLnRhYmxlTmFtZSxcbiAgICAgIGV4cG9ydE5hbWU6IGAke2Vudmlyb25tZW50fS1hcHBvaW50bWVudHMtdGFibGUtbmFtZWAsXG4gICAgfSk7XG5cbiAgICBuZXcgY2RrLkNmbk91dHB1dCh0aGlzLCAnQ2hhdFNlc3Npb25zVGFibGVOYW1lJywge1xuICAgICAgdmFsdWU6IHRoaXMuY2hhdFNlc3Npb25zVGFibGUudGFibGVOYW1lLFxuICAgICAgZXhwb3J0TmFtZTogYCR7ZW52aXJvbm1lbnR9LWNoYXQtc2Vzc2lvbnMtdGFibGUtbmFtZWAsXG4gICAgfSk7XG5cbiAgICBuZXcgY2RrLkNmbk91dHB1dCh0aGlzLCAnV2ViU29ja2V0Q29ubmVjdGlvbnNUYWJsZU5hbWUnLCB7XG4gICAgICB2YWx1ZTogdGhpcy53ZWJzb2NrZXRDb25uZWN0aW9uc1RhYmxlLnRhYmxlTmFtZSxcbiAgICAgIGV4cG9ydE5hbWU6IGAke2Vudmlyb25tZW50fS13ZWJzb2NrZXQtY29ubmVjdGlvbnMtdGFibGUtbmFtZWAsXG4gICAgfSk7XG4gIH1cbn0iXX0=