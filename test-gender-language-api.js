#!/usr/bin/env node

/**
 * Script to test the new Gender and Language fields in the BasicInfo API
 */

const https = require('https');

// Configuration for local testing
const LOCAL_API_BASE_URL = 'http://localhost:3001';
const AWS_API_BASE_URL = 'https://jdvi86bly8.execute-api.us-east-1.amazonaws.com';
const AUTH_TOKEN = process.env.AUTH_TOKEN || '';

// Test data with unique timestamp
const timestamp = Date.now();
const TEST_DOCTOR = {
    name: `Dr. Test Gender Language ${timestamp}`,
    title: 'Test Specialist',
    location: `Test City ${timestamp}, TS`,
    rating: 4.5,
    yearsExperience: 5,
    imagePath: 'public/images/test-doctor.png',
    gender: 'Female',
    language: ['English', 'Spanish']
};

// Utility function to make HTTP requests
function makeRequest(method, path, data = null, token = '', useLocal = true) {
    return new Promise((resolve, reject) => {
        const baseUrl = useLocal ? LOCAL_API_BASE_URL : AWS_API_BASE_URL;
        const url = new URL(baseUrl + path);
        
        const isHttps = url.protocol === 'https:';
        const httpModule = isHttps ? https : require('http');
        
        const options = {
            hostname: url.hostname,
            port: url.port || (isHttps ? 443 : 80),
            path: url.pathname + url.search,
            method: method,
            headers: {
                'Content-Type': 'application/json',
                'Accept': 'application/json'
            }
        };

        if (token) {
            options.headers['Authorization'] = `Bearer ${token}`;
        }

        const req = httpModule.request(options, (res) => {
            let responseData = '';
            
            res.on('data', (chunk) => {
                responseData += chunk;
            });
            
            res.on('end', () => {
                try {
                    const parsedData = JSON.parse(responseData);
                    if (res.statusCode >= 200 && res.statusCode < 300) {
                        resolve(parsedData);
                    } else {
                        reject(new Error(`HTTP ${res.statusCode}: ${parsedData.error?.message || parsedData.message || responseData}`));
                    }
                } catch (error) {
                    if (res.statusCode >= 200 && res.statusCode < 300) {
                        resolve(responseData);
                    } else {
                        reject(new Error(`HTTP ${res.statusCode}: ${responseData}`));
                    }
                }
            });
        });

        req.on('error', (error) => {
            reject(error);
        });

        if (data) {
            req.write(JSON.stringify(data));
        }

        req.end();
    });
}

// Test functions
async function testCreateDoctorWithNewFields(useLocal = true) {
    const env = useLocal ? 'LOCAL' : 'AWS';
    console.log(`\n--- Testing CREATE Doctor with Gender/Language (${env}) ---`);
    
    try {
        const response = await makeRequest('POST', '/doctors/basic', TEST_DOCTOR, AUTH_TOKEN, useLocal);
        const doctorId = response.data?.doctorId || response.doctorId;
        
        console.log('✓ Successfully created doctor with new fields');
        console.log(`  Doctor ID: ${doctorId}`);
        console.log(`  Gender: ${response.data?.gender || response.gender}`);
        console.log(`  Languages: ${JSON.stringify(response.data?.language || response.language)}`);
        
        return doctorId;
    } catch (error) {
        console.error('❌ Failed to create doctor:', error.message);
        throw error;
    }
}

async function testGetDoctorWithNewFields(doctorId, useLocal = true) {
    const env = useLocal ? 'LOCAL' : 'AWS';
    console.log(`\n--- Testing GET Doctor with Gender/Language (${env}) ---`);
    
    try {
        const response = await makeRequest('GET', `/doctors/basic/${doctorId}`, null, AUTH_TOKEN, useLocal);
        const doctor = response.data || response;
        
        console.log('✓ Successfully retrieved doctor with new fields');
        console.log(`  Name: ${doctor.name}`);
        console.log(`  Gender: ${doctor.gender}`);
        console.log(`  Languages: ${JSON.stringify(doctor.language)}`);
        
        return doctor;
    } catch (error) {
        console.error('❌ Failed to get doctor:', error.message);
        throw error;
    }
}

async function testUpdateDoctorWithNewFields(doctorId, useLocal = true) {
    const env = useLocal ? 'LOCAL' : 'AWS';
    console.log(`\n--- Testing UPDATE Doctor with Gender/Language (${env}) ---`);
    
    const updateData = {
        gender: 'Male',
        language: ['English', 'French', 'German']
    };
    
    try {
        const response = await makeRequest('PUT', `/doctors/basic/${doctorId}`, updateData, AUTH_TOKEN, useLocal);
        const doctor = response.data || response;
        
        console.log('✓ Successfully updated doctor with new fields');
        console.log(`  Updated Gender: ${doctor.gender}`);
        console.log(`  Updated Languages: ${JSON.stringify(doctor.language)}`);
        
        return doctor;
    } catch (error) {
        console.error('❌ Failed to update doctor:', error.message);
        throw error;
    }
}

async function testValidationErrors(useLocal = true) {
    const env = useLocal ? 'LOCAL' : 'AWS';
    console.log(`\n--- Testing Validation Errors (${env}) ---`);
    
    const validationTimestamp = Date.now();
    
    // Test invalid gender
    try {
        const invalidGenderData = { ...TEST_DOCTOR, name: `Dr. Invalid Gender ${validationTimestamp}`, location: `Invalid City ${validationTimestamp}`, gender: 'InvalidGender' };
        await makeRequest('POST', '/doctors/basic', invalidGenderData, AUTH_TOKEN, useLocal);
        console.log('❌ Should have failed with invalid gender');
    } catch (error) {
        console.log('✓ Correctly rejected invalid gender:', error.message);
    }
    
    // Test invalid language
    try {
        const invalidLanguageData = { ...TEST_DOCTOR, name: `Dr. Invalid Language ${validationTimestamp}`, location: `Invalid Lang City ${validationTimestamp}`, language: ['InvalidLanguage'] };
        await makeRequest('POST', '/doctors/basic', invalidLanguageData, AUTH_TOKEN, useLocal);
        console.log('❌ Should have failed with invalid language');
    } catch (error) {
        console.log('✓ Correctly rejected invalid language:', error.message);
    }
    
    // Test missing gender
    try {
        const missingGenderData = { ...TEST_DOCTOR, name: `Dr. Missing Gender ${validationTimestamp}`, location: `Missing Gender City ${validationTimestamp}` };
        delete missingGenderData.gender;
        await makeRequest('POST', '/doctors/basic', missingGenderData, AUTH_TOKEN, useLocal);
        console.log('❌ Should have failed with missing gender');
    } catch (error) {
        console.log('✓ Correctly rejected missing gender:', error.message);
    }
    
    // Test missing language
    try {
        const missingLanguageData = { ...TEST_DOCTOR, name: `Dr. Missing Language ${validationTimestamp}`, location: `Missing Lang City ${validationTimestamp}` };
        delete missingLanguageData.language;
        await makeRequest('POST', '/doctors/basic', missingLanguageData, AUTH_TOKEN, useLocal);
        console.log('❌ Should have failed with missing language');
    } catch (error) {
        console.log('✓ Correctly rejected missing language:', error.message);
    }
}

async function testGetAllDoctorsWithNewFields(useLocal = true) {
    const env = useLocal ? 'LOCAL' : 'AWS';
    console.log(`\n--- Testing GET All Doctors with Gender/Language (${env}) ---`);
    
    try {
        const response = await makeRequest('GET', '/doctors/basic?limit=5', null, AUTH_TOKEN, useLocal);
        const doctors = response.data?.items || response.items || [];
        
        console.log(`✓ Successfully retrieved ${doctors.length} doctors`);
        
        doctors.forEach((doctor, index) => {
            console.log(`  Doctor ${index + 1}:`);
            console.log(`    Name: ${doctor.name}`);
            console.log(`    Gender: ${doctor.gender || 'Not set'}`);
            console.log(`    Languages: ${JSON.stringify(doctor.language || 'Not set')}`);
        });
        
        return doctors;
    } catch (error) {
        console.error('❌ Failed to get all doctors:', error.message);
        throw error;
    }
}

// Main test function
async function runAllTests() {
    console.log('🧪 Testing Gender and Language fields in BasicInfo API...\n');
    
    let testDoctorId = null;
    
    try {
        // Skip local API for now
        console.log('=== SKIPPING LOCAL API (not running) ===');
        
        // Test AWS API only (skip local for now)
        console.log('\n=== TESTING AWS API ===');
        
        // Test validation errors
        await testValidationErrors(false);
        
        // Test CRUD operations
        const awsDoctorId = await testCreateDoctorWithNewFields(false);
        await testGetDoctorWithNewFields(awsDoctorId, false);
        await testUpdateDoctorWithNewFields(awsDoctorId, false);
        await testGetAllDoctorsWithNewFields(false);
        
        console.log('\n=== AWS API TESTS COMPLETED ===');
        
        console.log('\n🎉 All tests completed successfully!');
        
    } catch (error) {
        console.error('\n❌ Test failed:', error.message);
        process.exit(1);
    }
}

// Run the tests
if (require.main === module) {
    runAllTests();
}

module.exports = { runAllTests };