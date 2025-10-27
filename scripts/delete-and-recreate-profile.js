const { DynamoDBClient } = require("@aws-sdk/client-dynamodb");
const { DynamoDBDocumentClient, DeleteCommand, GetCommand, PutCommand } = require("@aws-sdk/lib-dynamodb");
const { handler } = require('../src/lambdas/doctor-profile/dist/handler.js');

const client = new DynamoDBClient({
  region: "us-east-1",
  endpoint: "http://localhost:8000",
  credentials: {
    accessKeyId: "dummy",
    secretAccessKey: "dummy"
  }
});

const docClient = DynamoDBDocumentClient.from(client);

const DOCTOR_ID = "f36ac1a3-6728-4d11-89a6-4e9bd2edb415";

async function deleteAndRecreateProfile() {
  try {
    console.log(`Deleting and recreating profile for doctor ID: ${DOCTOR_ID}`);
    console.log("=" * 60);
    
    // Step 1: Delete existing profile
    console.log("\n1. Deleting existing profile...");
    try {
      await docClient.send(new DeleteCommand({
        TableName: "DoctorProfileTable",
        Key: { doctorId: DOCTOR_ID }
      }));
      console.log("✅ Profile deleted successfully");
    } catch (error) {
      console.log("⚠️  Profile deletion failed (might not exist):", error.message);
    }
    
    // Step 2: Verify profile is gone
    console.log("\n2. Verifying profile deletion...");
    const checkResult = await docClient.send(new GetCommand({
      TableName: "DoctorProfileTable",
      Key: { doctorId: DOCTOR_ID }
    }));
    
    if (checkResult.Item) {
      console.log("❌ Profile still exists after deletion");
      return;
    } else {
      console.log("✅ Profile successfully deleted");
    }
    
    // Step 3: Try to create profile using the API
    console.log("\n3. Creating profile using Lambda API...");
    
    const mockContext = {
      callbackWaitsForEmptyEventLoop: false,
      functionName: 'test-function',
      functionVersion: '$LATEST',
      invokedFunctionArn: 'arn:aws:lambda:us-east-1:123456789012:function:test-function',
      memoryLimitInMB: '128',
      awsRequestId: 'test-request-id',
      logGroupName: '/aws/lambda/test-function',
      logStreamName: '2023/01/01/[$LATEST]test-stream',
      getRemainingTimeInMillis: () => 30000,
      done: () => {},
      fail: () => {},
      succeed: () => {}
    };
    
    const createProfileEvent = {
      rawPath: '/doctors/profile',
      requestContext: {
        http: {
          method: 'POST',
          path: '/doctors/profile',
          sourceIp: '127.0.0.1'
        },
        requestId: 'test-profile-creation-retry'
      },
      headers: {
        'user-agent': 'test-client',
        'content-type': 'application/json'
      },
      body: JSON.stringify({
        doctorId: DOCTOR_ID,
        educationalQualification: "MD, Psychiatry from Harvard Medical School",
        specialties: ["anxiety", "depression", "cognitive therapy"],
        bio: "Dr. Vign is an experienced psychiatrist with 6 years of practice specializing in anxiety and depression treatment.",
        profileImagePath: "public/images/doctor1_profile.png"
      })
    };

    const response = await handler(createProfileEvent, mockContext);
    console.log('\nAPI Response Status Code:', response.statusCode);
    
    const responseBody = JSON.parse(response.body);
    console.log('API Response Body:', JSON.stringify(responseBody, null, 2));
    
    if (response.statusCode === 201) {
      console.log('✅ Profile creation via API successful!');
    } else {
      console.log('❌ Profile creation via API failed');
      
      // If API fails, create directly as fallback
      console.log("\n4. Fallback: Creating profile directly...");
      const now = new Date().toISOString();
      
      const doctorProfile = {
        doctorId: DOCTOR_ID,
        educationalQualification: "MD, Psychiatry from Harvard Medical School",
        specialties: ["anxiety", "depression", "cognitive therapy"],
        bio: "Dr. Vign is an experienced psychiatrist with 6 years of practice specializing in anxiety and depression treatment.",
        profileImagePath: "public/images/doctor1_profile.png",
        reviews: [],
        createdAt: now
      };
      
      await docClient.send(new PutCommand({
        TableName: "DoctorProfileTable",
        Item: doctorProfile
      }));
      
      console.log("✅ Profile created directly as fallback");
    }
    
  } catch (error) {
    console.error("❌ Process failed:", error);
  }
}

// Set up environment variables for testing
process.env.DOCTOR_PROFILE_TABLE = 'DoctorProfileTable';
process.env.DOCTOR_BASIC_INFO_TABLE = 'DoctorBasicInfoTable';
process.env.DYNAMODB_ENDPOINT = 'http://localhost:8000';
process.env.AWS_REGION = 'us-east-1';
process.env.AWS_ACCESS_KEY_ID = 'dummy';
process.env.AWS_SECRET_ACCESS_KEY = 'dummy';

deleteAndRecreateProfile().catch(console.error);