// Test the referential integrity service directly
const { DynamoDBClient } = require("@aws-sdk/client-dynamodb");
const { DynamoDBDocumentClient, GetCommand } = require("@aws-sdk/lib-dynamodb");

const DOCTOR_ID = "f36ac1a3-6728-4d11-89a6-4e9bd2edb415";

// Test the exact same configuration as the Lambda
function getDynamoDBClient() {
  const clientConfig = {
    region: process.env.AWS_REGION || process.env.REGION || "us-east-1"
  };

  // Only set endpoint for local development (when DYNAMODB_ENDPOINT is set)
  if (process.env.DYNAMODB_ENDPOINT) {
    clientConfig.endpoint = process.env.DYNAMODB_ENDPOINT;
    // Only set explicit credentials for local development
    clientConfig.credentials = {
      accessKeyId: process.env.AWS_ACCESS_KEY_ID || 'dummy',
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || 'dummy'
    };
  }

  const client = new DynamoDBClient(clientConfig);
  
  return DynamoDBDocumentClient.from(client, {
    marshallOptions: {
      convertEmptyValues: false,
      removeUndefinedValues: true,
      convertClassInstanceToMap: false,
    },
    unmarshallOptions: {
      wrapNumbers: false,
    },
  });
}

class ReferentialIntegrityService {
  async validateDoctorExists(doctorId) {
    try {
      const doc = getDynamoDBClient(); // Get fresh client instance
      const basicInfoTable = process.env.DOCTOR_BASIC_INFO_TABLE || "DoctorBasicInfoTable";
      
      console.log(`Checking doctor ${doctorId} in table ${basicInfoTable}`);
      console.log(`Using endpoint: ${process.env.DYNAMODB_ENDPOINT}`);
      
      const result = await doc.send(new GetCommand({
        TableName: basicInfoTable,
        Key: { doctorId }
      }));
      
      console.log(`Query result:`, result.Item ? 'Doctor found' : 'Doctor not found');
      if (result.Item) {
        console.log(`Doctor name: ${result.Item.name}`);
      }
      
      return !!result.Item;
    } catch (error) {
      console.error('Error validating doctor existence:', error.name, error.message);
      return false;
    }
  }
}

async function testReferentialIntegrity() {
  console.log(`Testing referential integrity service for doctor ID: ${DOCTOR_ID}`);
  console.log("=" * 60);
  
  const service = new ReferentialIntegrityService();
  
  console.log("\n1. Testing validateDoctorExists...");
  const exists = await service.validateDoctorExists(DOCTOR_ID);
  
  if (exists) {
    console.log("✅ Doctor validation successful - doctor exists");
  } else {
    console.log("❌ Doctor validation failed - doctor not found or connection error");
  }
  
  // Also test direct connection
  console.log("\n2. Testing direct DynamoDB connection...");
  try {
    const doc = getDynamoDBClient();
    const result = await doc.send(new GetCommand({
      TableName: "DoctorBasicInfoTable",
      Key: { doctorId: DOCTOR_ID }
    }));
    
    if (result.Item) {
      console.log("✅ Direct connection successful - doctor found");
      console.log(`Doctor: ${result.Item.name} (${result.Item.title})`);
    } else {
      console.log("⚠️  Direct connection successful but doctor not found");
    }
  } catch (error) {
    console.log("❌ Direct connection failed:", error.name, error.message);
  }
}

// Set up environment variables
process.env.DOCTOR_PROFILE_TABLE = 'DoctorProfileTable';
process.env.DOCTOR_BASIC_INFO_TABLE = 'DoctorBasicInfoTable';
process.env.DYNAMODB_ENDPOINT = 'http://localhost:8000';
process.env.AWS_REGION = 'us-east-1';
process.env.AWS_ACCESS_KEY_ID = 'dummy';
process.env.AWS_SECRET_ACCESS_KEY = 'dummy';

testReferentialIntegrity().catch(console.error);