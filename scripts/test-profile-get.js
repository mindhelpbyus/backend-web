const { handler } = require('../src/lambdas/doctor-profile/dist/handler.js');

const DOCTOR_ID = "f36ac1a3-6728-4d11-89a6-4e9bd2edb415";

async function testProfileGet() {
  console.log(`Testing profile retrieval for doctor ID: ${DOCTOR_ID}`);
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
  
  // Create profile GET event
  const getProfileEvent = {
    rawPath: `/doctors/profile/${DOCTOR_ID}`,
    requestContext: {
      http: {
        method: 'GET',
        path: `/doctors/profile/${DOCTOR_ID}`,
        sourceIp: '127.0.0.1'
      },
      requestId: 'test-profile-get'
    },
    headers: {
      'user-agent': 'test-client'
    }
  };

  try {
    console.log('\nTesting GET /doctors/profile/{doctorId}...');
    
    const response = await handler(getProfileEvent, mockContext);
    console.log('\nResponse Status Code:', response.statusCode);
    console.log('Response Headers:', response.headers);
    
    const responseBody = JSON.parse(response.body);
    console.log('Response Body:', JSON.stringify(responseBody, null, 2));
    
    if (response.statusCode === 200) {
      console.log('✅ Profile retrieval successful!');
      console.log(`Doctor: ${responseBody.doctorId}`);
      console.log(`Specialties: ${responseBody.specialties.join(', ')}`);
      console.log(`Reviews: ${responseBody.reviews.length} reviews`);
    } else {
      console.log('❌ Profile retrieval failed');
    }
    
  } catch (error) {
    console.error('❌ Profile retrieval threw error:', error.message);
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

testProfileGet().catch(console.error);