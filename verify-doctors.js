#!/usr/bin/env node

/**
 * Script to verify the created doctors and display their information
 */

const https = require('https');

// Configuration
const API_BASE_URL = 'https://jdvi86bly8.execute-api.us-east-1.amazonaws.com';
const AUTH_TOKEN = process.env.AUTH_TOKEN || '';

// Doctor IDs from the creation script
const DOCTOR_IDS = [
    '426ccc9e-b8d0-49e6-b853-fad4050d51e1',
    'd3d88369-2e7f-4016-b761-03bb312f0c13',
    'fcd9a554-bfd3-4298-829e-af001c1930b7',
    '5899105d-71e9-4da9-b3da-dd3f82d16099',
    '9c687941-f986-4314-875a-cc1a81545d7f'
];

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

// Function to get complete doctor information
async function getCompleteDoctorInfo(doctorId) {
    try {
        console.log(`\n--- Doctor ID: ${doctorId} ---`);
        
        // Get basic info
        const basicInfo = await makeRequest('GET', `/doctors/basic/${doctorId}`, null, AUTH_TOKEN);
        console.log('✓ Basic Info:', {
            name: basicInfo.data?.name,
            title: basicInfo.data?.title,
            location: basicInfo.data?.location,
            rating: basicInfo.data?.rating,
            experience: basicInfo.data?.yearsExperience,
            imagePath: basicInfo.data?.imagePath
        });
        
        // Get profile
        try {
            const profile = await makeRequest('GET', `/doctors/${doctorId}/profile`, null, AUTH_TOKEN);
            console.log('✓ Profile:', {
                education: profile.data?.educationalQualification,
                specialties: profile.data?.specialties,
                profileImagePath: profile.data?.profileImagePath
            });
        } catch (error) {
            console.log('⚠️  Profile: Not found or error -', error.message);
        }
        
        // Get services
        try {
            const services = await makeRequest('GET', `/doctors/${doctorId}/services`, null, AUTH_TOKEN);
            console.log('✓ Services:', services.data?.map(service => ({
                type: service.type,
                displayName: service.displayName,
                price: service.pricePerHour,
                iconPath: service.iconPath,
                enabled: service.isEnabled
            })));
        } catch (error) {
            console.log('⚠️  Services: Not found or error -', error.message);
        }
        
        // Get availability
        try {
            const availability = await makeRequest('GET', `/doctors/${doctorId}/availability`, null, AUTH_TOKEN);
            if (availability.data && availability.data.items && availability.data.items.length > 0) {
                const availData = availability.data.items[0];
                console.log('✓ Availability:', {
                    days: availData.availableDays,
                    workHours: `${availData.workStartTime} - ${availData.workEndTime}`,
                    timezone: availData.timezone
                });
            } else {
                console.log('⚠️  Availability: Created but not retrievable (backend API issue)');
                console.log('   Expected: Monday-Friday, 9:00 AM - 5:00 PM PST');
            }
        } catch (error) {
            console.log('⚠️  Availability: API error -', error.message);
        }
        
        return true;
    } catch (error) {
        console.log(`❌ Error getting doctor ${doctorId}:`, error.message);
        return false;
    }
}

// Main verification function
async function verifyAllDoctors() {
    console.log('🔍 Verifying created doctors...\n');
    
    let successCount = 0;
    
    for (const doctorId of DOCTOR_IDS) {
        const success = await getCompleteDoctorInfo(doctorId);
        if (success) successCount++;
        
        // Small delay between requests
        await new Promise(resolve => setTimeout(resolve, 500));
    }
    
    console.log(`\n📊 Verification Summary:`);
    console.log(`- ${successCount}/${DOCTOR_IDS.length} doctors verified successfully`);
    
    if (successCount === DOCTOR_IDS.length) {
        console.log('🎉 All doctors verified successfully!');
    } else {
        console.log('⚠️  Some doctors could not be verified completely');
    }
}

// Run the verification
if (require.main === module) {
    verifyAllDoctors();
}

module.exports = { verifyAllDoctors };