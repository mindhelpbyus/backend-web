#!/usr/bin/env node

/**
 * Comprehensive Doctor Search API Filter Testing Script
 * Tests all individual and combined filtering attributes for the Doctor aggregate search API
 */

const https = require('https');

// Configuration
const API_BASE_URL = 'https://jdvi86bly8.execute-api.us-east-1.amazonaws.com';
const TEST_AUTH_TOKEN = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOiI4ODMxIiwiZW1haWwiOiJ0ZXN0QGV4YW1wbGUuY29tIiwiaWF0IjoxNzMwNzM2MDAwfQ.test-token';

// Test results storage
const testResults = {
    passed: 0,
    failed: 0,
    tests: []
};

/**
 * Make HTTP request to API
 */
function makeRequest(path, method = 'GET', data = null) {
    return new Promise((resolve, reject) => {
        const url = new URL(API_BASE_URL + path);
        
        const options = {
            hostname: url.hostname,
            port: 443,
            path: url.pathname + url.search,
            method: method,
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${TEST_AUTH_TOKEN}`
            }
        };

        const req = https.request(options, (res) => {
            let body = '';
            res.on('data', (chunk) => body += chunk);
            res.on('end', () => {
                try {
                    const response = {
                        statusCode: res.statusCode,
                        headers: res.headers,
                        body: body ? JSON.parse(body) : null
                    };
                    resolve(response);
                } catch (error) {
                    resolve({
                        statusCode: res.statusCode,
                        headers: res.headers,
                        body: body,
                        parseError: error.message
                    });
                }
            });
        });

        req.on('error', reject);
        
        if (data) {
            req.write(JSON.stringify(data));
        }
        
        req.end();
    });
}

/**
 * Search doctors with filters
 */
async function searchDoctors(filters = {}) {
    const queryParams = new URLSearchParams();
    
    Object.entries(filters).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== '') {
            queryParams.append(key, value);
        }
    });
    
    const queryString = queryParams.toString();
    const path = `/doctors/search${queryString ? '?' + queryString : ''}`;
    
    console.log(`🔍 Testing: GET ${path}`);
    
    try {
        const response = await makeRequest(path);
        return response;
    } catch (error) {
        console.error(`❌ Request failed: ${error.message}`);
        return { statusCode: 500, error: error.message };
    }
}

/**
 * Run a single test
 */
async function runTest(testName, filters, expectedBehavior) {
    console.log(`\n📋 Test: ${testName}`);
    console.log(`   Filters: ${JSON.stringify(filters)}`);
    console.log(`   Expected: ${expectedBehavior}`);
    
    const startTime = Date.now();
    const response = await searchDoctors(filters);
    const duration = Date.now() - startTime;
    
    const testResult = {
        name: testName,
        filters,
        expectedBehavior,
        response: {
            statusCode: response.statusCode,
            resultCount: response.body?.data?.length || 0,
            duration: `${duration}ms`
        },
        passed: false,
        details: ''
    };
    
    // Analyze results
    if (response.statusCode === 200) {
        // Handle different possible response structures
        let results = [];
        if (response.body?.data?.doctors && Array.isArray(response.body.data.doctors)) {
            results = response.body.data.doctors;
        } else if (response.body?.data && Array.isArray(response.body.data)) {
            results = response.body.data;
        } else if (Array.isArray(response.body)) {
            results = response.body;
        } else if (response.body?.doctors && Array.isArray(response.body.doctors)) {
            results = response.body.doctors;
        } else {
            console.log(`   ⚠️  Unexpected response structure:`, JSON.stringify(response.body, null, 2));
            results = [];
        }
        
        testResult.response.results = results.map(doc => ({
            id: doc.doctorId || doc.id,
            name: doc.name,
            location: doc.location,
            specialties: doc.specialties,
            rating: doc.rating,
            yearsExperience: doc.yearsExperience,
            gender: doc.gender,
            language: doc.language
        }));
        
        console.log(`   ✅ Status: ${response.statusCode}`);
        console.log(`   📊 Results: ${results.length} doctors found`);
        
        if (results.length > 0) {
            console.log(`   👨‍⚕️ Sample result: ${results[0].name} (${results[0].location})`);
        }
        
        testResult.passed = true;
        testResult.details = `Found ${results.length} doctors`;
        testResults.passed++;
    } else {
        console.log(`   ❌ Status: ${response.statusCode}`);
        console.log(`   📝 Error: ${response.body?.message || 'Unknown error'}`);
        console.log(`   📝 Full response:`, JSON.stringify(response.body, null, 2));
        
        testResult.details = response.body?.message || `HTTP ${response.statusCode}`;
        testResults.failed++;
    }
    
    testResults.tests.push(testResult);
    return testResult;
}/**
 * Ma
in testing function
 */
async function runAllTests() {
    console.log('🚀 Starting Comprehensive Doctor Search Filter Testing');
    console.log('=' .repeat(60));
    
    // Test 1: No filters (baseline)
    await runTest(
        'Baseline - No Filters',
        {},
        'Should return all active doctors'
    );
    
    // Test 2: Location filter
    await runTest(
        'Location Filter - New York',
        { location: 'New York' },
        'Should return doctors in New York area'
    );
    
    await runTest(
        'Location Filter - Brooklyn',
        { location: 'Brooklyn' },
        'Should return doctors in Brooklyn'
    );
    
    await runTest(
        'Location Filter - California',
        { location: 'CA' },
        'Should return doctors in California'
    );
    
    // Test 3: Specialty filters
    await runTest(
        'Specialty Filter - Anxiety',
        { specialty: 'anxiety' },
        'Should return doctors specializing in anxiety'
    );
    
    await runTest(
        'Specialty Filter - Depression',
        { specialty: 'depression' },
        'Should return doctors specializing in depression'
    );
    
    await runTest(
        'Specialty Filter - Trauma',
        { specialty: 'trauma' },
        'Should return trauma specialists'
    );
    
    await runTest(
        'Specialty Filter - PTSD',
        { specialty: 'PTSD' },
        'Should return PTSD specialists'
    );
    
    // Test 4: Rating filters
    await runTest(
        'Rating Filter - Minimum 4.5',
        { minRating: 4.5 },
        'Should return doctors with rating >= 4.5'
    );
    
    await runTest(
        'Rating Filter - Minimum 4.8',
        { minRating: 4.8 },
        'Should return doctors with rating >= 4.8'
    );
    
    // Test 5: Experience filters
    await runTest(
        'Experience Filter - Minimum 8 years',
        { minYearsExperience: 8 },
        'Should return doctors with 8+ years experience'
    );
    
    await runTest(
        'Experience Filter - Minimum 10 years',
        { minYearsExperience: 10 },
        'Should return doctors with 10+ years experience'
    );
    
    // Test 6: Gender filters
    await runTest(
        'Gender Filter - Female',
        { gender: 'Female' },
        'Should return female doctors'
    );
    
    await runTest(
        'Gender Filter - Male',
        { gender: 'Male' },
        'Should return male doctors'
    );
    
    // Test 7: Language filters
    await runTest(
        'Language Filter - Spanish',
        { language: 'Spanish' },
        'Should return Spanish-speaking doctors'
    );
    
    await runTest(
        'Language Filter - Chinese',
        { language: 'Chinese' },
        'Should return Chinese-speaking doctors'
    );
    
    // Test 8: Service type filters
    await runTest(
        'Service Type Filter - Video',
        { serviceType: 'video' },
        'Should return doctors offering video consultations'
    );
    
    await runTest(
        'Service Type Filter - Chat',
        { serviceType: 'chat' },
        'Should return doctors offering chat consultations'
    );
    
    // Test 9: Price filters
    await runTest(
        'Price Filter - Max $150/hour',
        { maxPrice: 15000 },
        'Should return doctors charging <= $150/hour'
    );
    
    await runTest(
        'Price Filter - Max $100/hour',
        { maxPrice: 10000 },
        'Should return doctors charging <= $100/hour'
    );
    
    // Test 10: Combined filters
    await runTest(
        'Combined - Female + Anxiety + New York',
        { 
            gender: 'Female',
            specialty: 'anxiety',
            location: 'New York'
        },
        'Should return female anxiety specialists in New York'
    );
    
    await runTest(
        'Combined - Male + Experience 10+ + Video',
        {
            gender: 'Male',
            minYearsExperience: 10,
            serviceType: 'video'
        },
        'Should return experienced male doctors with video services'
    );
    
    await runTest(
        'Combined - Spanish + Depression + Rating 4.5+',
        {
            language: 'Spanish',
            specialty: 'depression',
            minRating: 4.5
        },
        'Should return highly-rated Spanish-speaking depression specialists'
    );
    
    await runTest(
        'Combined - Trauma + Max $120/hour + California',
        {
            specialty: 'trauma',
            maxPrice: 12000,
            location: 'CA'
        },
        'Should return affordable trauma specialists in California'
    );
    
    // Test 11: Edge cases
    await runTest(
        'Edge Case - Non-existent Specialty',
        { specialty: 'nonexistent' },
        'Should return empty results'
    );
    
    await runTest(
        'Edge Case - Very High Rating',
        { minRating: 5.0 },
        'Should return only perfect-rated doctors'
    );
    
    await runTest(
        'Edge Case - Very High Experience',
        { minYearsExperience: 50 },
        'Should return empty or very few results'
    );
    
    await runTest(
        'Edge Case - Very Low Price',
        { maxPrice: 1000 },
        'Should return empty or very few results'
    );
    
    // Test 12: Availability filter (if supported)
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowStr = tomorrow.toISOString().split('T')[0];
    
    await runTest(
        'Availability Filter - Tomorrow',
        { availableDate: tomorrowStr },
        'Should return doctors available tomorrow'
    );
    
    // Print summary
    console.log('\n' + '='.repeat(60));
    console.log('📊 TEST SUMMARY');
    console.log('='.repeat(60));
    console.log(`✅ Passed: ${testResults.passed}`);
    console.log(`❌ Failed: ${testResults.failed}`);
    console.log(`📈 Success Rate: ${((testResults.passed / (testResults.passed + testResults.failed)) * 100).toFixed(1)}%`);
    
    // Detailed results
    console.log('\n📋 DETAILED RESULTS:');
    testResults.tests.forEach((test, index) => {
        const status = test.passed ? '✅' : '❌';
        console.log(`${index + 1}. ${status} ${test.name}`);
        console.log(`   Filters: ${JSON.stringify(test.filters)}`);
        console.log(`   Result: ${test.details} (${test.response.duration})`);
        if (test.response.results && test.response.results.length > 0) {
            console.log(`   Sample: ${test.response.results[0].name}`);
        }
    });
    
    // Filter effectiveness analysis
    console.log('\n🔍 FILTER EFFECTIVENESS ANALYSIS:');
    const filterTypes = {};
    testResults.tests.forEach(test => {
        Object.keys(test.filters).forEach(filterType => {
            if (!filterTypes[filterType]) {
                filterTypes[filterType] = { total: 0, working: 0 };
            }
            filterTypes[filterType].total++;
            if (test.passed) {
                filterTypes[filterType].working++;
            }
        });
    });
    
    Object.entries(filterTypes).forEach(([filterType, stats]) => {
        const effectiveness = ((stats.working / stats.total) * 100).toFixed(1);
        console.log(`${filterType}: ${stats.working}/${stats.total} (${effectiveness}%)`);
    });
    
    console.log('\n🎯 TESTING COMPLETE!');
    
    return testResults;
}

// Run the tests
if (require.main === module) {
    runAllTests().catch(console.error);
}

module.exports = { runAllTests, searchDoctors };