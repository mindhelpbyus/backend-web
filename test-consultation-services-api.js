// Test script for the POST /doctors/services endpoint
const https = require('https');

const API_BASE_URL = 'http://localhost:8080/api-proxy';

function makeRequest(path, method, data) {
  return new Promise((resolve, reject) => {
    const url = new URL(API_BASE_URL + path);
    
    const options = {
      hostname: url.hostname,
      port: url.port || (url.protocol === 'https:' ? 443 : 80),
      path: url.pathname,
      method: method,
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'test-client'
      }
    };

    if (data) {
      const postData = JSON.stringify(data);
      options.headers['Content-Length'] = Buffer.byteLength(postData);
    }

    const requestModule = url.protocol === 'https:' ? https : require('http');
    
    const req = requestModule.request(options, (res) => {
      let body = '';
      
      res.on('data', (chunk) => {
        body += chunk;
      });
      
      res.on('end', () => {
        console.log('Status Code:', res.statusCode);
        console.log('Headers:', res.headers);
        console.log('Raw Body:', body);
        
        if (body.length === 0) {
          console.log('❌ EMPTY RESPONSE - This is the issue!');
          resolve({ statusCode: res.statusCode, body: '', headers: res.headers });
        } else {
          try {
            const parsed = JSON.parse(body);
            console.log('Parsed Body:', JSON.stringify(parsed, null, 2));
            resolve({ statusCode: res.statusCode, body: parsed, headers: res.headers });
          } catch (parseError) {
            console.log('❌ JSON Parse Error:', parseError.message);
            console.log('Raw body content:', body);
            resolve({ statusCode: res.statusCode, body: body, headers: res.headers });
          }
        }
      });
    });

    req.on('error', (error) => {
      console.error('Request Error:', error);
      reject(error);
    });

    if (data) {
      req.write(JSON.stringify(data));
    }
    
    req.end();
  });
}

async function testConsultationServicesEndpoint() {
  console.log('Testing POST /doctors/services endpoint...\n');
  
  const testData = {
    doctorId: "test-doctor-123",
    type: "video",
    pricePerHour: 12000, // $120.00 in cents
    iconPath: "/images/videocam.svg",
    displayName: "Video Consultation",
    description: "High-quality video consultation with screen sharing",
    duration: 30
  };
  
  console.log('Sending POST request with data:', JSON.stringify(testData, null, 2));
  console.log('URL:', API_BASE_URL + '/doctors/services');
  
  try {
    const response = await makeRequest('/doctors/services', 'POST', testData);
    
    if (response.statusCode === 500) {
      console.log('\n🚨 CONFIRMED: 500 Internal Server Error detected!');
      console.log('Response body:', response.body);
    } else if (response.body === '') {
      console.log('\n🚨 CONFIRMED: Empty response body detected!');
    } else {
      console.log('\n✅ Response received successfully');
    }
    
  } catch (error) {
    console.error('Test failed:', error);
  }
}

// Test with invalid data to see validation
async function testValidationErrors() {
  console.log('\n\nTesting validation with invalid data...\n');
  
  const invalidData = {
    // Missing required fields
    doctorId: "",
    type: "invalid-type",
    pricePerHour: -100
  };
  
  console.log('Sending POST request with invalid data:', JSON.stringify(invalidData, null, 2));
  
  try {
    const response = await makeRequest('/doctors/services', 'POST', invalidData);
    
    if (response.statusCode === 400) {
      console.log('✅ Validation working - got 400 Bad Request');
    } else {
      console.log('❌ Expected 400 but got:', response.statusCode);
    }
    
  } catch (error) {
    console.error('Validation test failed:', error);
  }
}

// Run tests
async function runTests() {
  await testConsultationServicesEndpoint();
  await testValidationErrors();
}

runTests().catch(console.error);
