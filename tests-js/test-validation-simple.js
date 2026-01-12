#!/usr/bin/env node

/**
 * Simple test to verify validation is working
 */

const https = require('https');

const API_BASE_URL = 'https://jdvi86bly8.execute-api.us-east-1.amazonaws.com';

function makeRequest(method, path, data = null) {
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

        const req = https.request(options, (res) => {
            let responseData = '';
            
            res.on('data', (chunk) => {
                responseData += chunk;
            });
            
            res.on('end', () => {
                try {
                    const parsedData = JSON.parse(responseData);
                    resolve({ statusCode: res.statusCode, data: parsedData });
                } catch (error) {
                    resolve({ statusCode: res.statusCode, data: responseData });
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

async function testValidation() {
    console.log('Testing validation with invalid gender...');
    
    const invalidData = {
        name: `Dr. Validation Test ${Date.now()}`,
        title: 'Test Doctor',
        location: `Test City ${Date.now()}`,
        rating: 4.5,
        yearsExperience: 5,
        imagePath: 'test.png',
        gender: 'InvalidGender',
        language: ['English']
    };
    
    try {
        const response = await makeRequest('POST', '/doctors/basic', invalidData);
        console.log('Response status:', response.statusCode);
        console.log('Response data:', JSON.stringify(response.data, null, 2));
        
        if (response.statusCode === 400) {
            console.log('✓ Validation is working - rejected invalid gender');
        } else {
            console.log('❌ Validation is NOT working - accepted invalid gender');
        }
    } catch (error) {
        console.error('Error:', error.message);
    }
}

testValidation();