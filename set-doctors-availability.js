#!/usr/bin/env node

/**
 * Script to set specific availability for all doctors
 * Days: Monday, Tuesday
 * Hours: 9:00 AM to 5:00 PM
 * Timezone: America/New_York (EST)
 */

const https = require('https');

// Configuration
const API_BASE_URL = 'https://jdvi86bly8.execute-api.us-east-1.amazonaws.com';
const AUTH_TOKEN = process.env.AUTH_TOKEN || '';

// Doctor IDs from the existing system
const DOCTOR_IDS = [
    '426ccc9e-b8d0-49e6-b853-fad4050d51e1', // Dr. Sarah Johnson-8831 (Clinical Psychologist)
    'd3d88369-2e7f-4016-b761-03bb312f0c13', // Dr. Michael Chen-8831 (Psychiatrist)
    'fcd9a554-bfd3-4298-829e-af001c1930b7', // Dr. Emily Rodriguez-8831 (Child & Adolescent Psychologist)
    '5899105d-71e9-4da9-b3da-dd3f82d16099', // Dr. James Wilson-8831 (Trauma Therapist)
    '9c687941-f986-4314-875a-cc1a81545d7f'  // Dr. Lisa Thompson-8831 (Marriage & Family Therapist)
];

// Specific availability schedule as requested
const AVAILABILITY_SCHEDULE = {
    availableDays: ['Monday', 'Tuesday'],
    workStartTime: '9:00 AM',
    workEndTime: '5:00 PM',
    timezone: 'America/New_York'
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

// Function to set doctor availability
async function setDoctorAvailability(doctorId, doctorName) {
    console.log(`Setting availability for ${doctorName}...`);
    
    // First try to update existing availability
    try {
        await makeRequest('PUT', `/doctors/${doctorId}/availability`, AVAILABILITY_SCHEDULE, AUTH_TOKEN);
        console.log(`✓ Updated availability for ${doctorName}`);
        return true;
    } catch (updateError) {
        console.log(`   Update failed, trying to create new availability...`);
        
        // If update fails, try to create new availability
        try {
            const createData = {
                doctorId,
                ...AVAILABILITY_SCHEDULE,
                isRecurring: true,
                timeSlots: []
            };
            
            await makeRequest('POST', `/doctors/${doctorId}/availability`, createData, AUTH_TOKEN);
            console.log(`✓ Created new availability for ${doctorName}`);
            return true;
        } catch (createError) {
            console.log(`❌ Error setting availability for ${doctorName}: ${createError.message}`);
            return false;
        }
    }
}

// Main function to set availability for all doctors
async function setAllDoctorsAvailability() {
    console.log('📅 Setting availability for all doctors...\n');
    
    console.log('📋 Availability Schedule:');
    console.log(`   Days: ${AVAILABILITY_SCHEDULE.availableDays.join(', ')}`);
    console.log(`   Hours: ${AVAILABILITY_SCHEDULE.workStartTime} - ${AVAILABILITY_SCHEDULE.workEndTime}`);
    console.log(`   Timezone: ${AVAILABILITY_SCHEDULE.timezone} (EST)\n`);
    
    if (!AUTH_TOKEN) {
        console.log('⚠️  No AUTH_TOKEN provided. Some endpoints may require authentication.');
        console.log('   Set AUTH_TOKEN environment variable if needed.\n');
    }
    
    const results = [];
    let successCount = 0;
    let failureCount = 0;
    
    try {
        for (let i = 0; i < DOCTOR_IDS.length; i++) {
            const doctorId = DOCTOR_IDS[i];
            console.log(`\n--- Processing Doctor ${i + 1}/${DOCTOR_IDS.length} ---`);
            
            try {
                // Get doctor name for better logging
                const doctorName = await getDoctorName(doctorId);
                
                // Set availability
                const success = await setDoctorAvailability(doctorId, doctorName);
                
                results.push({
                    doctorId,
                    doctorName,
                    success
                });
                
                if (success) {
                    console.log(`✅ Successfully set availability for ${doctorName}`);
                    successCount++;
                } else {
                    failureCount++;
                }
                
            } catch (error) {
                console.log(`❌ Failed to process doctor ${doctorId}:`, error.message);
                failureCount++;
            }
            
            // Small delay between updates to avoid rate limiting
            await new Promise(resolve => setTimeout(resolve, 1000));
        }
        
        console.log('\n🎉 Availability setting process completed!');
        
        console.log('\n📋 Updated Doctors Summary:');
        results.forEach((result, index) => {
            const status = result.success ? '✅' : '❌';
            console.log(`${index + 1}. ${status} ${result.doctorName}`);
            if (result.success) {
                console.log(`   📅 Available: ${AVAILABILITY_SCHEDULE.availableDays.join(', ')}`);
                console.log(`   🕘 Hours: ${AVAILABILITY_SCHEDULE.workStartTime} - ${AVAILABILITY_SCHEDULE.workEndTime} EST`);
            }
            console.log('');
        });
        
        console.log('📊 Final Summary:');
        console.log(`✅ Successfully updated: ${successCount}/${DOCTOR_IDS.length} doctors`);
        if (failureCount > 0) {
            console.log(`❌ Failed to update: ${failureCount}/${DOCTOR_IDS.length} doctors`);
        }
        
        if (successCount === DOCTOR_IDS.length) {
            console.log('\n🎉 All doctors now have the specified availability!');
            console.log(`📅 Schedule: ${AVAILABILITY_SCHEDULE.availableDays.join(', ')}, ${AVAILABILITY_SCHEDULE.workStartTime} - ${AVAILABILITY_SCHEDULE.workEndTime} EST`);
        }
        
    } catch (error) {
        console.error('\n❌ Error setting doctors availability:', error.message);
        process.exit(1);
    }
}

// Run the script
if (require.main === module) {
    setAllDoctorsAvailability();
}

module.exports = { setAllDoctorsAvailability };