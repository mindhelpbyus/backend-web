#!/usr/bin/env node

/**
 * Test script to check availability via slots endpoint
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

async function testAvailabilitySlots() {
    console.log('🧪 Testing Availability via Slots endpoint...\n');
    
    try {
        // Try different slot endpoints
        console.log('=== Method 1: Get slots without parameters ===');
        try {
            await makeRequest('GET', `/doctors/${TEST_DOCTOR_ID}/availability/slots`, null, AUTH_TOKEN);
        } catch (error) {
            console.log('Failed:', error.message);
        }
        
        console.log('\n=== Method 2: Get slots with date ===');
        const today = new Date().toISOString().split('T')[0];
        try {
            await makeRequest('GET', `/doctors/${TEST_DOCTOR_ID}/availability/slots?date=${today}`, null, AUTH_TOKEN);
        } catch (error) {
            console.log('Failed:', error.message);
        }
        
        console.log('\n=== Method 3: Try alternative availability endpoint ===');
        try {
            await makeRequest('GET', `/availability/${TEST_DOCTOR_ID}`, null, AUTH_TOKEN);
        } catch (error) {
            console.log('Failed:', error.message);
        }
        
        console.log('\n=== Method 4: Try complete doctor profile ===');
        try {
            const completeProfile = await makeRequest('GET', `/doctors/${TEST_DOCTOR_ID}/complete`, null, AUTH_TOKEN);
            if (completeProfile.data && completeProfile.data.availability) {
                console.log('✅ Found availability in complete profile!');
                console.log('Availability:', completeProfile.data.availability);
            } else {
                console.log('⚠️  No availability in complete profile');
            }
        } catch (error) {
            console.log('Failed:', error.message);
        }
        
    } catch (error) {
        console.error('❌ Test failed:', error.message);
    }
}

// Run the test
if (require.main === module) {
    testAvailabilitySlots();
}

module.exports = { testAvailabilitySlots };