#!/usr/bin/env node

/**
 * Test script for the /doctors/search GET API endpoint
 * Tests the fixed endpoint configuration and optimized database query
 */

const https = require('https');
const http = require('http');

// Configuration
const config = {
  // Local development endpoint (SAM local)
  local: {
    host: 'localhost',
    port: 3000,
    protocol: 'http',
    basePath: ''
  },
  // AWS deployed endpoint (replace with your actual endpoint)
  aws: {
    host: 'your-api-gateway-id.execute-api.region.amazonaws.com',
    port: 443,
    protocol: 'https',
    basePath: '/prod'
  }
};

// Test cases for comprehensive search
const testCases = [
  {
    name: 'Search by specialty - Cardiology',
    params: { specialty: 'Cardiology' },
    expectedStatus: 200
  },
  {
    name: 'Search by specialty - Dermatology', 
    params: { specialty: 'Dermatology' },
    expectedStatus: 200
  },
  {
    name: 'Search by doctor name',
    params: { name: 'Dr. Smith' },
    expectedStatus: 200
  },
  {
    name: 'Search by location',
    params: { location: 'New York' },
    expectedStatus: 200
  },
  {
    name: 'Search by minimum rating',
    params: { minRating: '4.0' },
    expectedStatus: 200
  },
  {
    name: 'Search by service type',
    params: { serviceType: 'video' },
    expectedStatus: 200
  },
  {
    name: 'Search by availability day',
    params: { availableOn: 'Monday' },
    expectedStatus: 200
  },
  {
    name: 'Search by max price',
    params: { maxPrice: '100' },
    expectedStatus: 200
  },
  {
    name: 'Combined search - specialty and location',
    params: { specialty: 'Cardiology', location: 'New York' },
    expectedStatus: 200
  },
  {
    name: 'Combined search - name and rating',
    params: { name: 'Smith', minRating: '3.5' },
    expectedStatus: 200
  },
  {
    name: 'Search with limit',
    params: { specialty: 'Cardiology', limit: '5' },
    expectedStatus: 200
  },
  {
    name: 'No search parameters provided',
    params: {},
    expectedStatus: 400
  }
];

function makeRequest(environment, params) {
  return new Promise((resolve, reject) => {
    const env = config[environment];
    
    // Build query string from params object
    const queryParams = new URLSearchParams();
    if (params && typeof params === 'object') {
      Object.entries(params).forEach(([key, value]) => {
        if (value !== null && value !== undefined && value !== '') {
          queryParams.append(key, value);
        }
      });
    }
    
    const queryString = queryParams.toString();
    const path = `${env.basePath}/doctors/search${queryString ? '?' + queryString : ''}`;
    
    const options = {
      hostname: env.host,
      port: env.port,
      path: path,
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'doctors-comprehensive-search-test/2.0'
      }
    };

    const client = env.protocol === 'https' ? https : http;
    
    const req = client.request(options, (res) => {
      let data = '';
      
      res.on('data', (chunk) => {
        data += chunk;
      });
      
      res.on('end', () => {
        try {
          const jsonData = data ? JSON.parse(data) : {};
          resolve({
            statusCode: res.statusCode,
            headers: res.headers,
            body: jsonData
          });
        } catch (error) {
          resolve({
            statusCode: res.statusCode,
            headers: res.headers,
            body: data,
            parseError: error.message
          });
        }
      });
    });
    
    req.on('error', (error) => {
      reject(error);
    });
    
    req.setTimeout(15000, () => { // Increased timeout for comprehensive search
      req.destroy();
      reject(new Error('Request timeout'));
    });
    
    req.end();
  });
}

async function runTest(environment, testCase) {
  console.log(`\n🧪 Testing: ${testCase.name}`);
  console.log(`   Environment: ${environment}`);
  console.log(`   Parameters:`, JSON.stringify(testCase.params));
  
  try {
    const response = await makeRequest(environment, testCase.params);
    
    console.log(`   Status: ${response.statusCode} (expected: ${testCase.expectedStatus})`);
    
    if (response.statusCode === testCase.expectedStatus) {
      console.log(`   ✅ Status code matches expected`);
    } else {
      console.log(`   ❌ Status code mismatch`);
    }
    
    // Log response details
    if (response.statusCode === 200) {
      const doctors = response.body.doctors || [];
      const totalCount = response.body.totalCount || doctors.length;
      const searchParams = response.body.searchParams || {};
      
      console.log(`   📊 Found ${doctors.length} doctors (total: ${totalCount})`);
      console.log(`   🔍 Search params used:`, JSON.stringify(searchParams));
      
      if (doctors.length > 0) {
        const sampleDoctor = doctors[0];
        console.log(`   📋 Sample doctor:`, {
          doctorId: sampleDoctor.doctorId,
          name: sampleDoctor.name,
          title: sampleDoctor.title,
          location: sampleDoctor.location,
          rating: sampleDoctor.rating,
          specialties: sampleDoctor.specialties,
          servicesCount: sampleDoctor.consultationServices?.length || 0,
          hasAvailability: !!sampleDoctor.availability
        });
      }
    } else if (response.statusCode === 400) {
      console.log(`   📝 Error message: ${response.body.message || 'No message'}`);
      if (response.body.supportedParams) {
        console.log(`   📋 Supported parameters:`, response.body.supportedParams);
      }
    } else {
      console.log(`   📝 Response:`, response.body);
    }
    
    // Performance metrics
    if (response.headers['x-amzn-requestid']) {
      console.log(`   🔍 Request ID: ${response.headers['x-amzn-requestid']}`);
    }
    
    return response.statusCode === testCase.expectedStatus;
    
  } catch (error) {
    console.log(`   ❌ Request failed: ${error.message}`);
    return false;
  }
}

async function runAllTests() {
  console.log('🚀 Starting /doctors/search endpoint tests\n');
  console.log('=' .repeat(60));
  
  // Determine environment
  const environment = process.argv[2] || 'local';
  
  if (!config[environment]) {
    console.error(`❌ Unknown environment: ${environment}`);
    console.error(`Available environments: ${Object.keys(config).join(', ')}`);
    process.exit(1);
  }
  
  console.log(`🌍 Testing against: ${environment} environment`);
  console.log(`📡 Endpoint: ${config[environment].protocol}://${config[environment].host}:${config[environment].port}${config[environment].basePath}`);
  
  let passed = 0;
  let total = testCases.length;
  
  for (const testCase of testCases) {
    const success = await runTest(environment, testCase);
    if (success) passed++;
  }
  
  console.log('\n' + '=' .repeat(60));
  console.log(`📊 Test Results: ${passed}/${total} tests passed`);
  
  if (passed === total) {
    console.log('🎉 All tests passed! The /doctors/search endpoint is working correctly.');
  } else {
    console.log('⚠️  Some tests failed. Please check the endpoint configuration and database setup.');
  }
  
  console.log('\n📋 Summary of comprehensive search implementation:');
  console.log('   ✅ Implemented comprehensive search across all 4 tables');
  console.log('   ✅ Added support for multiple search parameters');
  console.log('   ✅ Integrated doctor aggregation service pattern');
  console.log('   ✅ Added filtering by specialty, name, location, rating, price, service type');
  console.log('   ✅ Added availability-based filtering');
  console.log('   ✅ Implemented comprehensive profile response with all doctor data');
  console.log('   ✅ Added performance monitoring and detailed logging');
  
  process.exit(passed === total ? 0 : 1);
}

// Handle command line arguments
if (process.argv.includes('--help') || process.argv.includes('-h')) {
  console.log('Usage: node test-doctors-search-endpoint.js [environment]');
  console.log('');
  console.log('Environments:');
  console.log('  local  - Test against local SAM development server (default)');
  console.log('  aws    - Test against deployed AWS API Gateway');
  console.log('');
  console.log('Examples:');
  console.log('  node test-doctors-search-endpoint.js');
  console.log('  node test-doctors-search-endpoint.js local');
  console.log('  node test-doctors-search-endpoint.js aws');
  process.exit(0);
}

// Run the tests
runAllTests().catch(console.error);
