#!/usr/bin/env node

/**
 * Test script to debug availability API with delays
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

async function testAvailabilityWithDelay() {
    console.log('🧪 Testing Availability API with delays...\n');
    
    try {
        console.log('=== Getting Availability (5 seconds after creation) ===');
        await new Promise(resolve => setTimeout(resolve, 5000));
        
        const getResponse = await makeRequest('GET', `/doctors/${TEST_DOCTOR_ID}/availability`, null, AUTH_TOKEN);
        console.log('Response:', JSON.stringify(getResponse, null, 2));
        
        if (getResponse.data && getResponse.data.items && getResponse.data.items.length > 0) {
            console.log('✅ Found availability data!');
            const availability = getResponse.data.items[0];
            console.log('Availability Details:', {
                days: availability.availableDays,
                workHours: `${availability.workStartTime} - ${availability.workEndTime}`,
                timezone: availability.timezone
            });
        } else {
            console.log('⚠️  Still no availability data found');
            
            // Try with query parameters
            console.log('\n=== Trying with query parameters ===');
            const queryResponse = await makeRequest('GET', `/doctors/${TEST_DOCTOR_ID}/availability?includeRecurring=true`, null, AUTH_TOKEN);
            console.log('Query Response:', JSON.stringify(queryResponse, null, 2));
        }
        
    } catch (error) {
        console.error('❌ Test failed:', error.message);
    }
}

// Run the test
if (require.main === module) {
    testAvailabilityWithDelay();
}

module.exports = { testAvailabilityWithDelay };