#!/usr/bin/env node

/**
 * Test script to debug availability API issues
 */

const https = require('https');

// Configuration
const API_BASE_URL = 'https://jdvi86bly8.execute-api.us-east-1.amazonaws.com';
const AUTH_TOKEN = process.env.AUTH_TOKEN || '';

// Test with first doctor
const TEST_DOCTOR_ID = '426ccc9e-b8d0-49e6-b853-fad4050d51e1';

// Utility function to make HTTP requests
function makeRequest(method, path, data = null, token = '') {
    return new Promise((resolve, reject) => {
        const url = new URL(API_BASE_URL + path);
        
        const options = {
            hostname: url.hostname,
            port: url.port || 443,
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

        const req = https.request(options, (res) => {
            let responseData = '';
            
            res.on('data', (chunk) => {
                responseData += chunk;
            });
            
            res.on('end', () => {
                try {
                    const parsedData = JSON.parse(responseData);
                    console.log(`${method} ${path} - Status: ${res.statusCode}`);
                    console.log('Response:', JSON.stringify(parsedData, null, 2));
                    
                    if (res.statusCode >= 200 && res.statusCode < 300) {
                        resolve(parsedData);
                    } else {
                        reject(new Error(`HTTP ${res.statusCode}: ${parsedData.error?.message || parsedData.message || responseData}`));
                    }
                } catch (error) {
                    console.log(`${method} ${path} - Status: ${res.statusCode}`);
                    console.log('Raw Response:', responseData);
                    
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
            console.log(`${method} ${path} - Payload:`, JSON.stringify(data, null, 2));
            req.write(JSON.stringify(data));
        }

        req.end();
    });
}

async function testAvailabilityAPI() {
    console.log('🧪 Testing Availability API...\n');
    
    const availabilityData = {
        doctorId: TEST_DOCTOR_ID,
        availableDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
        workStartTime: '09:00 AM',
        workEndTime: '05:00 PM',
        timezone: 'America/Los_Angeles',
        isRecurring: true,
        timeSlots: []
    };
    
    try {
        console.log('=== Step 1: Create Availability ===');
        const createResponse = await makeRequest('POST', `/doctors/${TEST_DOCTOR_ID}/availability`, availabilityData, AUTH_TOKEN);
        
        console.log('\n=== Step 2: Get Availability (Method 1) ===');
        try {
            const getResponse1 = await makeRequest('GET', `/doctors/${TEST_DOCTOR_ID}/availability`, null, AUTH_TOKEN);
        } catch (error) {
            console.log('Method 1 failed:', error.message);
        }
        
        console.log('\n=== Step 3: Get Availability (Method 2) ===');
        try {
            const getResponse2 = await makeRequest('GET', `/doctors/availability/${TEST_DOCTOR_ID}`, null, AUTH_TOKEN);
        } catch (error) {
            console.log('Method 2 failed:', error.message);
        }
        
        console.log('\n=== Step 4: List All Availability ===');
        try {
            const listResponse = await makeRequest('GET', '/doctors/availability', null, AUTH_TOKEN);
        } catch (error) {
            console.log('List method failed:', error.message);
        }
        
    } catch (error) {
        console.error('❌ Test failed:', error.message);
    }
}

// Run the test
if (require.main === module) {
    testAvailabilityAPI();
}

module.exports = { testAvailabilityAPI };