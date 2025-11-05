#!/usr/bin/env node

/**
 * Test script for the new Doctor search attributes:
 * - Gender
 * - Rating (minRating)
 * - Years of experience (minYearsExperience)
 * - Language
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
  // AWS deployed endpoint
  aws: {
    host: 'your-api-gateway-id.execute-api.region.amazonaws.com',
    port: 443,
    protocol: 'https',
    basePath: '/prod'
  }
};

// Test cases for the 4 new attributes
const testCases = [
  {
    name: 'Search by Gender - Male',
    params: { gender: 'Male' },
    expectedStatus: 200,
    validateResponse: (response) => {
      const doctors = response.body.doctors || [];
      return doctors.every(doctor => 
        doctor.gender && doctor.gender.toLowerCase() === 'male'
      );
    }
  },
  {
    name: 'Search by Gender - Female',
    params: { gender: 'Female' },
    expectedStatus: 200,
    validateResponse: (response) => {
      const doctors = response.body.doctors || [];
      return doctors.every(doctor => 
        doctor.gender && doctor.gender.toLowerCase() === 'female'
      );
    }
  },
  {
    name: 'Search by minimum Rating - 4.0',
    params: { minRating: '4.0' },
    expectedStatus: 200,
    validateResponse: (response) => {
      const doctors = response.body.doctors || [];
      return doctors.every(doctor => doctor.rating >= 4.0);
    }
  },
  {
    name: 'Search by minimum Rating - 4.5',
    params: { minRating: '4.5' },
    expectedStatus: 200,
    validateResponse: (response) => {
      const doctors = response.body.doctors || [];
      return doctors.every(doctor => doctor.rating >= 4.5);
    }
  },
  {
    name: 'Search by minimum Years Experience - 5',
    params: { minYearsExperience: '5' },
    expectedStatus: 200,
    validateResponse: (response) => {
      const doctors = response.body.doctors || [];
      return doctors.every(doctor => doctor.yearsExperience >= 5);
    }
  },
  {
    name: 'Search by minimum Years Experience - 10',
    params: { minYearsExperience: '10' },
    expectedStatus: 200,
    validateResponse: (response) => {
      const doctors = response.body.doctors || [];
      return doctors.every(doctor => doctor.yearsExperience >= 10);
    }
  },
  {
    name: 'Search by Language - English',
    params: { language: 'English' },
    expectedStatus: 200,
    validateResponse: (response) => {
      const doctors = response.body.doctors || [];
      return doctors.every(doctor => 
        doctor.language && doctor.language.some(lang => 
          lang.toLowerCase().includes('english')
        )
      );
    }
  },
  {
    name: 'Search by Language - Spanish',
    params: { language: 'Spanish' },
    expectedStatus: 200,
    validateResponse: (response) => {
      const doctors = response.body.doctors || [];
      return doctors.every(doctor => 
        doctor.language && doctor.language.some(lang => 
          lang.toLowerCase().includes('spanish')
        )
      );
    }
  },
  {
    name: 'Combined search - Female doctors with 4+ rating',
    params: { gender: 'Female', minRating: '4.0' },
    expectedStatus: 200,
    validateResponse: (response) => {
      const doctors = response.body.doctors || [];
      return doctors.every(doctor => 
        doctor.gender && doctor.gender.toLowerCase() === 'female' && 
        doctor.rating >= 4.0
      );
    }
  },
  {
    name: 'Combined search - Male doctors with 10+ years experience',
    params: { gender: 'Male', minYearsExperience: '10' },
    expectedStatus: 200,
    validateResponse: (response) => {
      const doctors = response.body.doctors || [];
      return doctors.every(doctor => 
        doctor.gender && doctor.gender.toLowerCase() === 'male' && 
        doctor.yearsExperience >= 10
      );
    }
  },
  {
    name: 'Combined search - English speaking doctors with 4.5+ rating',
    params: { language: 'English', minRating: '4.5' },
    expectedStatus: 200,
    validateResponse: (response) => {
      const doctors = response.body.doctors || [];
      return doctors.every(doctor => 
        doctor.rating >= 4.5 &&
        doctor.language && doctor.language.some(lang => 
          lang.toLowerCase().includes('english')
        )
      );
    }
  },
  {
    name: 'All 4 attributes combined',
    params: { 
      gender: 'Female', 
      minRating: '4.0', 
      minYearsExperience: '5', 
      language: 'English' 
    },
    expectedStatus: 200,
    validateResponse: (response) => {
      const doctors = response.body.doctors || [];
      return doctors.every(doctor => 
        doctor.gender && doctor.gender.toLowerCase() === 'female' &&
        doctor.rating >= 4.0 &&
        doctor.yearsExperience >= 5 &&
        doctor.language && doctor.language.some(lang => 
          lang.toLowerCase().includes('english')
        )
      );
    }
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
        'User-Agent': 'gender-language-rating-experience-test/1.0'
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
    
    req.setTimeout(15000, () => {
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
    
    if (response.statusCode !== testCase.expectedStatus) {
      console.log(`   ❌ Status code mismatch`);
      return false;
    }
    
    console.log(`   ✅ Status code matches expected`);
    
    // Log response details
    if (response.statusCode === 200) {
      const doctors = response.body.doctors || [];
      const searchParams = response.body.searchParams || {};
      
      console.log(`   📊 Found ${doctors.length} doctors`);
      console.log(`   🔍 Search params used:`, JSON.stringify(searchParams));
      
      if (doctors.length > 0) {
        const sampleDoctor = doctors[0];
        console.log(`   📋 Sample doctor:`, {
          doctorId: sampleDoctor.doctorId,
          name: sampleDoctor.name,
          gender: sampleDoctor.gender,
          rating: sampleDoctor.rating,
          yearsExperience: sampleDoctor.yearsExperience,
          language: sampleDoctor.language
        });
        
        // Validate response data if validator provided
        if (testCase.validateResponse) {
          const isValid = testCase.validateResponse(response);
          if (isValid) {
            console.log(`   ✅ Response validation passed`);
          } else {
            console.log(`   ❌ Response validation failed`);
            return false;
          }
        }
      } else {
        console.log(`   ℹ️  No doctors found matching criteria`);
      }
    } else {
      console.log(`   📝 Response:`, response.body);
    }
    
    return true;
    
  } catch (error) {
    console.log(`   ❌ Request failed: ${error.message}`);
    return false;
  }
}

async function runAllTests() {
  console.log('🚀 Starting Gender, Rating, Years Experience, and Language attribute tests\n');
  console.log('=' .repeat(80));
  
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
  
  console.log('\n' + '=' .repeat(80));
  console.log(`📊 Test Results: ${passed}/${total} tests passed`);
  
  if (passed === total) {
    console.log('🎉 All tests passed! The 4 new attributes are working correctly.');
  } else {
    console.log('⚠️  Some tests failed. Please check the implementation.');
  }
  
  console.log('\n📋 New attributes tested:');
  console.log('   ✅ Gender filtering (Male/Female)');
  console.log('   ✅ Rating filtering (minRating)');
  console.log('   ✅ Years of Experience filtering (minYearsExperience)');
  console.log('   ✅ Language filtering (array search)');
  console.log('   ✅ Combined attribute filtering');
  
  process.exit(passed === total ? 0 : 1);
}

// Handle command line arguments
if (process.argv.includes('--help') || process.argv.includes('-h')) {
  console.log('Usage: node test-gender-language-rating-experience.js [environment]');
  console.log('');
  console.log('Environments:');
  console.log('  local  - Test against local SAM development server (default)');
  console.log('  aws    - Test against deployed AWS API Gateway');
  console.log('');
  console.log('Examples:');
  console.log('  node test-gender-language-rating-experience.js');
  console.log('  node test-gender-language-rating-experience.js local');
  console.log('  node test-gender-language-rating-experience.js aws');
  process.exit(0);
}

// Run the tests
runAllTests().catch(console.error);
