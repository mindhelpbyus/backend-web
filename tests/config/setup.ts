import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';

// Global test configuration
declare global {
  var testDynamoClient: DynamoDBDocumentClient;
  var testConfig: {
    dynamoEndpoint: string;
    region: string;
    tableNames: {
      therapistBasicInfo: string;
      therapistProfile: string;
      consultationServices: string;
      therapistAvailability: string;
      clients: string;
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
      therapistBasicInfo: process.env.THERAPIST_BASIC_INFO_TABLE || 'TherapistBasicInfo-local',
      therapistProfile: process.env.THERAPIST_PROFILE_TABLE || 'TherapistProfile-local',
      consultationServices: process.env.CONSULTATION_SERVICES_TABLE || 'ConsultationServices-local',
      therapistAvailability: process.env.THERAPIST_AVAILABILITY_TABLE || 'TherapistAvailability-local',
      clients: process.env.CLIENTS_TABLE || 'Clients-local',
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