import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';

// Global test configuration
declare global {
  var testDynamoClient: DynamoDBDocumentClient;
  var testConfig: {
    dynamoEndpoint: string;
    region: string;
    tableNames: {
      doctorBasicInfo: string;
      doctorProfile: string;
      consultationServices: string;
      doctorAvailability: string;
      patients: string;
      appointments: string;
    };
  };
}

// Setup test environment
beforeAll(async () => {
  // Configure test DynamoDB client
  const dynamoClient = new DynamoDBClient({
    endpoint: process.env.DYNAMODB_ENDPOINT || 'http://localhost:8000',
    region: process.env.AWS_REGION || 'us-east-1',
    credentials: {
      accessKeyId: 'test',
      secretAccessKey: 'test'
    }
  });

  global.testDynamoClient = DynamoDBDocumentClient.from(dynamoClient);

  // Test configuration
  global.testConfig = {
    dynamoEndpoint: process.env.DYNAMODB_ENDPOINT || 'http://localhost:8000',
    region: process.env.AWS_REGION || 'us-east-1',
    tableNames: {
      doctorBasicInfo: process.env.DOCTOR_BASIC_INFO_TABLE || 'DoctorBasicInfo-local',
      doctorProfile: process.env.DOCTOR_PROFILE_TABLE || 'DoctorProfile-local',
      consultationServices: process.env.CONSULTATION_SERVICES_TABLE || 'ConsultationServices-local',
      doctorAvailability: process.env.DOCTOR_AVAILABILITY_TABLE || 'DoctorAvailability-local',
      patients: process.env.PATIENTS_TABLE || 'Patients-local',
      appointments: process.env.APPOINTMENTS_TABLE || 'Appointments-local'
    }
  };
});

// Cleanup after all tests
afterAll(async () => {
  if (global.testDynamoClient) {
    global.testDynamoClient.destroy();
  }
});

// Set test timeout
jest.setTimeout(30000);