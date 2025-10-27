// Test the profile creation using TypeScript source directly
const { execSync } = require('child_process');
const { DynamoDBClient } = require("@aws-sdk/client-dynamodb");
const { DynamoDBDocumentClient, PutCommand, GetCommand } = require("@aws-sdk/lib-dynamodb");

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

async function testProfileWithSource() {
  try {
    console.log(`Testing profile creation with TypeScript source for doctor ID: ${DOCTOR_ID}`);
    console.log("=" * 60);
    
    // Step 1: Compile TypeScript source
    console.log("\n1. Compiling TypeScript source...");
    try {
      execSync('npm run build --prefix src/lambdas/doctor-profile', { stdio: 'inherit' });
      console.log("✅ TypeScript compilation successful");
    } catch (error) {
      console.log("❌ TypeScript compilation failed");
      return;
    }
    
    // Step 2: Create profile directly (we know this works)
    console.log("\n2. Creating profile directly...");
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
    
    console.log("✅ Profile created directly");
    
    // Step 3: Test GET with the newly built Lambda
    console.log("\n3. Testing GET with Lambda function...");
    
    const { handler } = require('../src/lambdas/doctor-profile/dist/handler.js');
    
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
    
    const getProfileEvent = {
      rawPath: `/doctors/profile/${DOCTOR_ID}`,
      requestContext: {
        http: {
          method: 'GET',
          path: `/doctors/profile/${DOCTOR_ID}`,
          sourceIp: '127.0.0.1'
        },
        requestId: 'test-profile-get-source'
      },
      headers: {
        'user-agent': 'test-client'
      }
    };

    const response = await handler(getProfileEvent, mockContext);
    console.log('\nGET Response Status Code:', response.statusCode);
    
    if (response.statusCode === 200) {
      const responseBody = JSON.parse(response.body);
      console.log('✅ Profile retrieval successful!');
      console.log(`Doctor: ${responseBody.doctorId}`);
      console.log(`Specialties: ${responseBody.specialties.join(', ')}`);
    } else {
      const responseBody = JSON.parse(response.body);
      console.log('❌ Profile retrieval failed');
      console.log('Response:', JSON.stringify(responseBody, null, 2));
    }
    
  } catch (error) {
    console.error("❌ Test failed:", error);
  }
}

// Set up environment variables for testing
process.env.DOCTOR_PROFILE_TABLE = 'DoctorProfileTable';
process.env.DOCTOR_BASIC_INFO_TABLE = 'DoctorBasicInfoTable';
process.env.DYNAMODB_ENDPOINT = 'http://localhost:8000';
process.env.AWS_REGION = 'us-east-1';
process.env.AWS_ACCESS_KEY_ID = 'dummy';
process.env.AWS_SECRET_ACCESS_KEY = 'dummy';

testProfileWithSource().catch(console.error);