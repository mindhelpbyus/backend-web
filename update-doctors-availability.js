#!/usr/bin/env node

/**
 * Script to update existing doctors' availability to standardized schedule
 * Days: Monday, Tuesday, Wednesday, Thursday, Friday
 * Hours: 9:00 AM to 5:00 PM
 * Timezone: America/Los_Angeles (PST)
 */

const https = require('https');

// Configuration
const API_BASE_URL = 'https://jdvi86bly8.execute-api.us-east-1.amazonaws.com';
const AUTH_TOKEN = process.env.AUTH_TOKEN || '';

// Doctor IDs from the previous creation
const DOCTOR_IDS = [
    '426ccc9e-b8d0-49e6-b853-fad4050d51e1', // Dr. Sarah Johnson-8831 (Clinical Psychologist)
    'd3d88369-2e7f-4016-b761-03bb312f0c13', // Dr. Michael Chen-8831 (Psychiatrist)
    'fcd9a554-bfd3-4298-829e-af001c1930b7', // Dr. Emily Rodriguez-8831 (Child & Adolescent Psychologist)
    '5899105d-71e9-4da9-b3da-dd3f82d16099', // Dr. James Wilson-8831 (Trauma Therapist)
    '9c687941-f986-4314-875a-cc1a81545d7f'  // Dr. Lisa Thompson-8831 (Marriage & Family Therapist)
];

// Standardized availability schedule
const STANDARD_AVAILABILITY = {
    availableDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
    workStartTime: '09:00 AM',
    workEndTime: '05:00 PM',
    timezone: 'America/Los_Angeles' // PST timezone
};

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

// Function to get doctor basic info for name display
async function getDoctorName(doctorId) {
    try {
        const response = await makeRequest('GET', `/doctors/basic/${doctorId}`, null, AUTH_TOKEN);
        return response.data?.name || `Doctor ${doctorId}`;
    } catch (error) {
        return `Doctor ${doctorId}`;
    }
}

// Function to update or create doctor availability
async function updateDoctorAvailability(doctorId, doctorName) {
    console.log(`Updating availability for ${doctorName}...`);
    
    // First try to update existing availability (AWS format)
    try {
        await makeRequest('PUT', `/doctors/${doctorId}/availability`, STANDARD_AVAILABILITY, AUTH_TOKEN);
        console.log(`✓ Updated existing availability for ${doctorName}`);
        return true;
    } catch (updateError) {
        console.log(`   Update failed, trying to create new availability...`);
        
        // If update fails, try to create new availability (AWS format)
        try {
            const createData = {
                doctorId,
                ...STANDARD_AVAILABILITY,
                isRecurring: true,
                timeSlots: []
            };
            
            await makeRequest('POST', `/doctors/${doctorId}/availability`, createData, AUTH_TOKEN);
            console.log(`✓ Created new availability for ${doctorName}`);
            return true;
        } catch (createError) {
            console.log(`⚠️  Error creating availability for ${doctorName}: ${createError.message}`);
            return false;
        }
    }
}

// Main function to update all doctors' availability
async function updateAllDoctorsAvailability() {
    console.log('📅 Updating all doctors to standardized availability schedule...\n');
    
    console.log('📋 New Schedule:');
    console.log(`   Days: ${STANDARD_AVAILABILITY.availableDays.join(', ')}`);
    console.log(`   Hours: ${STANDARD_AVAILABILITY.workStartTime} - ${STANDARD_AVAILABILITY.workEndTime}`);
    console.log(`   Timezone: ${STANDARD_AVAILABILITY.timezone} (PST)\n`);
    
    if (!AUTH_TOKEN) {
        console.log('⚠️  No AUTH_TOKEN provided. Some endpoints may require authentication.');
        console.log('   Set AUTH_TOKEN environment variable if needed.\n');
    }
    
    const results = [];
    
    try {
        for (let i = 0; i < DOCTOR_IDS.length; i++) {
            const doctorId = DOCTOR_IDS[i];
            console.log(`\n--- Updating Doctor ${i + 1}/5 ---`);
            
            // Get doctor name for better logging
            const doctorName = await getDoctorName(doctorId);
            
            // Update availability
            const success = await updateDoctorAvailability(doctorId, doctorName);
            
            results.push({
                doctorId,
                doctorName,
                success
            });
            
            if (success) {
                console.log(`✅ Successfully updated availability for ${doctorName}`);
            }
            
            // Small delay between updates to avoid rate limiting
            await new Promise(resolve => setTimeout(resolve, 1000));
        }
        
        console.log('\n🎉 Availability update process completed!');
        
        const successCount = results.filter(r => r.success).length;
        const failureCount = results.filter(r => !r.success).length;
        
        console.log('\n📊 Update Summary:');
        console.log(`✅ Successfully updated: ${successCount}/${DOCTOR_IDS.length} doctors`);
        if (failureCount > 0) {
            console.log(`❌ Failed to update: ${failureCount}/${DOCTOR_IDS.length} doctors`);
        }
        
        console.log('\n📋 Updated Doctors:');
        results.forEach((result, index) => {
            const status = result.success ? '✅' : '❌';
            console.log(`${index + 1}. ${status} ${result.doctorName}`);
        });
        
        if (successCount === DOCTOR_IDS.length) {
            console.log('\n🎉 All doctors now have standardized availability!');
            console.log('📅 Schedule: Monday-Friday, 9:00 AM - 5:00 PM PST');
        }
        
    } catch (error) {
        console.error('\n❌ Error updating doctors availability:', error.message);
        process.exit(1);
    }
}

// Run the script
if (require.main === module) {
    updateAllDoctorsAvailability();
}

module.exports = { updateAllDoctorsAvailability };