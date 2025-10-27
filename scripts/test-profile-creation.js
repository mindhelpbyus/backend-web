const { handler } = require('../src/lambdas/doctor-profile/dist/handler.js');

const DOCTOR_ID = "f36ac1a3-6728-4d11-89a6-4e9bd2edb415";

async function testProfileCreation() {
  console.log(`Testing profile creation for doctor ID: ${DOCTOR_ID}`);
  console.log("=" * 60);
  
  // Mock Lambda context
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
  
  // Create profile creation event
  const createProfileEvent = {
    rawPath: '/doctors/profile',
    requestContext: {
      http: {
        method: 'POST',
        path: '/doctors/profile',
        sourceIp: '127.0.0.1'
      },
      requestId: 'test-profile-creation'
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

  try {
    console.log('\nTesting POST /doctors/profile...');
    console.log('Request body:', JSON.parse(createProfileEvent.body));
    
    const response = await handler(createProfileEvent, mockContext);
    console.log('\nResponse Status Code:', response.statusCode);
    console.log('Response Headers:', response.headers);
    
    const responseBody = JSON.parse(response.body);
    console.log('Response Body:', JSON.stringify(responseBody, null, 2));
    
    if (response.statusCode === 201) {
      console.log('✅ Profile creation successful!');
    } else if (response.statusCode === 409) {
      console.log('⚠️  Profile already exists - this is expected if run multiple times');
    } else {
      console.log('❌ Profile creation failed');
    }
    
  } catch (error) {
    console.error('❌ Profile creation threw error:', error.message);
    console.error('Stack trace:', error.stack);
  }
}

// Set up environment variables for testing
process.env.DOCTOR_PROFILE_TABLE = 'DoctorProfileTable';
process.env.DOCTOR_BASIC_INFO_TABLE = 'DoctorBasicInfoTable';
process.env.DYNAMODB_ENDPOINT = 'http://localhost:8000';
process.env.AWS_REGION = 'us-east-1';
process.env.AWS_ACCESS_KEY_ID = 'dummy';
process.env.AWS_SECRET_ACCESS_KEY = 'dummy';

testProfileCreation().catch(console.error);