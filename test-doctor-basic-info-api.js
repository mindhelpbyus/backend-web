const { handler } = require('./src/lambdas/doctor-basic-info/dist/handler.js');

// Test function to verify API returns proper JSON
async function testDoctorBasicInfoAPI() {
  console.log('Testing Doctor Basic Info API...');
  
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
  
  // Test 1: GET /doctors/basic (should return empty list initially)
  const getEvent = {
    rawPath: '/doctors/basic',
    requestContext: {
      http: {
        method: 'GET',
        path: '/doctors/basic',
        sourceIp: '127.0.0.1'
      },
      requestId: 'test-request-1'
    },
    headers: {
      'user-agent': 'test-client'
    },
    queryStringParameters: null
  };

  try {
    console.log('\n1. Testing GET /doctors/basic...');
    const getResponse = await handler(getEvent, mockContext);
    console.log('Status Code:', getResponse.statusCode);
    console.log('Headers:', getResponse.headers);
    
    // Verify response has proper JSON structure
    const responseBody = JSON.parse(getResponse.body);
    console.log('Response Body:', responseBody);
    
    if (getResponse.statusCode === 200 && responseBody.items !== undefined) {
      console.log('✅ GET /doctors/basic returns proper JSON');
    } else {
      console.log('❌ GET /doctors/basic failed');
    }
  } catch (error) {
    console.log('❌ GET /doctors/basic threw error:', error.message);
  }

  // Test 2: POST /doctors/basic (create new doctor)
  const postEvent = {
    rawPath: '/doctors/basic',
    requestContext: {
      http: {
        method: 'POST',
        path: '/doctors/basic',
        sourceIp: '127.0.0.1'
      },
      requestId: 'test-request-2'
    },
    headers: {
      'user-agent': 'test-client',
      'content-type': 'application/json'
    },
    body: JSON.stringify({
      name: 'Dr. Test Doctor',
      title: 'MD',
      location: 'Test City',
      rating: 4.5,
      yearsExperience: 10,
      imagePath: '/images/test-doctor.jpg'
    })
  };

  try {
    console.log('\n2. Testing POST /doctors/basic...');
    const postResponse = await handler(postEvent, mockContext);
    console.log('Status Code:', postResponse.statusCode);
    console.log('Headers:', postResponse.headers);
    
    // Verify response has proper JSON structure
    const responseBody = JSON.parse(postResponse.body);
    console.log('Response Body:', responseBody);
    
    if (postResponse.statusCode === 201 && responseBody.doctorId) {
      console.log('✅ POST /doctors/basic returns proper JSON');
      return responseBody.doctorId; // Return for further tests
    } else {
      console.log('❌ POST /doctors/basic failed');
    }
  } catch (error) {
    console.log('❌ POST /doctors/basic threw error:', error.message);
  }

  // Test 3: GET /doctors/basic/{id} (get specific doctor)
  const doctorId = 'test-doctor-id';
  const getByIdEvent = {
    rawPath: `/doctors/basic/${doctorId}`,
    requestContext: {
      http: {
        method: 'GET',
        path: `/doctors/basic/${doctorId}`,
        sourceIp: '127.0.0.1'
      },
      requestId: 'test-request-3'
    },
    headers: {
      'user-agent': 'test-client'
    }
  };

  try {
    console.log('\n3. Testing GET /doctors/basic/{id} (not found case)...');
    const getByIdResponse = await handler(getByIdEvent, mockContext);
    console.log('Status Code:', getByIdResponse.statusCode);
    console.log('Headers:', getByIdResponse.headers);
    
    // Verify response has proper JSON structure
    const responseBody = JSON.parse(getByIdResponse.body);
    console.log('Response Body:', responseBody);
    
    if (getByIdResponse.statusCode === 404 && responseBody.error) {
      console.log('✅ GET /doctors/basic/{id} returns proper JSON error');
    } else {
      console.log('❌ GET /doctors/basic/{id} failed');
    }
  } catch (error) {
    console.log('❌ GET /doctors/basic/{id} threw error:', error.message);
  }

  // Test 4: Invalid route (should return 404 with proper JSON)
  const invalidEvent = {
    rawPath: '/invalid/route',
    requestContext: {
      http: {
        method: 'GET',
        path: '/invalid/route',
        sourceIp: '127.0.0.1'
      },
      requestId: 'test-request-4'
    },
    headers: {
      'user-agent': 'test-client'
    }
  };

  try {
    console.log('\n4. Testing invalid route...');
    const invalidResponse = await handler(invalidEvent, mockContext);
    console.log('Status Code:', invalidResponse.statusCode);
    console.log('Headers:', invalidResponse.headers);
    
    // Verify response has proper JSON structure
    const responseBody = JSON.parse(invalidResponse.body);
    console.log('Response Body:', responseBody);
    
    if (invalidResponse.statusCode === 404 && responseBody.message) {
      console.log('✅ Invalid route returns proper JSON error');
    } else {
      console.log('❌ Invalid route failed');
    }
  } catch (error) {
    console.log('❌ Invalid route threw error:', error.message);
  }

  console.log('\n🎉 Doctor Basic Info API test completed!');
}

// Set up environment variables for testing
process.env.DOCTOR_BASIC_INFO_TABLE = 'DoctorBasicInfoTable';
process.env.DYNAMODB_ENDPOINT = 'http://localhost:8000';
process.env.AWS_REGION = 'us-east-1';
process.env.AWS_ACCESS_KEY_ID = 'dummy';
process.env.AWS_SECRET_ACCESS_KEY = 'dummy';

// Run the test
testDoctorBasicInfoAPI().catch(console.error);
