// Simple test to debug the POST /doctors/basic endpoint issue
const https = require('https');

const API_BASE_URL = 'https://lf4digbabc.execute-api.us-east-1.amazonaws.com';

function makeRequest(path, method, data) {
  return new Promise((resolve, reject) => {
    const url = new URL(API_BASE_URL + path);
    
    const options = {
      hostname: url.hostname,
      port: 443,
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

    const req = https.request(options, (res) => {
      let body = '';
      
      res.on('data', (chunk) => {
        body += chunk;
      });
      
      res.on('end', () => {
        console.log('Status Code:', res.statusCode);
        console.log('Headers:', res.headers);
        console.log('Raw Body:', JSON.stringify(body));
        console.log('Body Length:', body.length);
        
        if (body.length === 0) {
          console.log('❌ EMPTY RESPONSE - This is the issue!');
          resolve({ statusCode: res.statusCode, body: '', headers: res.headers });
        } else {
          try {
            const parsed = JSON.parse(body);
            console.log('Parsed Body:', parsed);
            resolve({ statusCode: res.statusCode, body: parsed, headers: res.headers });
          } catch (parseError) {
            console.log('❌ JSON Parse Error:', parseError.message);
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

async function testPostEndpoint() {
  console.log('Testing POST /doctors/basic endpoint...\n');
  
  const testData = {
    name: 'Dr. Test Doctor',
    title: 'MD',
    location: 'Test City',
    rating: 4.5,
    yearsExperience: 10,
    imagePath: '/images/test-doctor.jpg'
  };
  
  console.log('Sending POST request with data:', testData);
  console.log('URL:', API_BASE_URL + '/doctors/basic');
  
  try {
    const response = await makeRequest('/doctors/basic', 'POST', testData);
    
    if (response.body === '') {
      console.log('\n🚨 CONFIRMED: Empty response body detected!');
      console.log('This is causing the "Unexpected end of JSON input" error.');
    } else {
      console.log('\n✅ Response has content');
    }
    
  } catch (error) {
    console.error('Test failed:', error);
  }
}

// Also test a simple GET to see if it's specific to POST
async function testGetEndpoint() {
  console.log('\n\nTesting GET /doctors/basic endpoint for comparison...\n');
  
  try {
    const response = await makeRequest('/doctors/basic', 'GET');
    
    if (response.body === '') {
      console.log('🚨 GET also returns empty response');
    } else {
      console.log('✅ GET returns proper response');
    }
    
  } catch (error) {
    console.error('GET test failed:', error);
  }
}

// Run tests
async function runTests() {
  await testPostEndpoint();
  await testGetEndpoint();
}

runTests().catch(console.error);
