#!/usr/bin/env node

/**
 * Script to add anxiety, stress, depression, addiction, PTSD specialties to all existing doctors
 */

const https = require('https');

// Configuration
const API_BASE_URL = 'https://jdvi86bly8.execute-api.us-east-1.amazonaws.com';
const AUTH_TOKEN = process.env.AUTH_TOKEN || '';

// Doctor IDs from the existing system
const DOCTOR_IDS = [
    '426ccc9e-b8d0-49e6-b853-fad4050d51e1',
    'd3d88369-2e7f-4016-b761-03bb312f0c13',
    'fcd9a554-bfd3-4298-829e-af001c1930b7',
    '5899105d-71e9-4da9-b3da-dd3f82d16099',
    '9c687941-f986-4314-875a-cc1a81545d7f'
];

// Mental health specialties to distribute (one per doctor)
// Based on current specialties, assigning new ones that don't overlap:
const SPECIALTY_ASSIGNMENTS = [
    { doctorIndex: 0, specialty: 'stress' },      // Dr. Sarah has anxiety/depression, add stress
    { doctorIndex: 1, specialty: 'anxiety' },     // Dr. Michael has bipolar/schizophrenia, add anxiety  
    { doctorIndex: 2, specialty: 'addiction' },   // Dr. Emily has child anxiety/depression, add addiction
    { doctorIndex: 3, specialty: 'depression' },  // Dr. James has PTSD/trauma, add depression
    { doctorIndex: 4, specialty: 'PTSD' }         // Dr. Lisa has couples therapy, add PTSD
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

// Function to get doctor's current profile
async function getDoctorProfile(doctorId) {
    try {
        const response = await makeRequest('GET', `/doctors/${doctorId}/profile`, null, AUTH_TOKEN);
        return response.data;
    } catch (error) {
        console.log(`⚠️  Could not fetch profile for doctor ${doctorId}:`, error.message);
        return null;
    }
}

// Function to get doctor's basic info for name
async function getDoctorBasicInfo(doctorId) {
    try {
        const response = await makeRequest('GET', `/doctors/basic/${doctorId}`, null, AUTH_TOKEN);
        return response.data;
    } catch (error) {
        console.log(`⚠️  Could not fetch basic info for doctor ${doctorId}:`, error.message);
        return null;
    }
}

// Function to update doctor's profile with assigned specialty
async function updateDoctorSpecialties(doctorId, doctorName, currentProfile, assignedSpecialty) {
    console.log(`Adding "${assignedSpecialty}" specialty to ${doctorName}...`);
    
    // Get current specialties or initialize empty array
    const currentSpecialties = currentProfile.specialties || [];
    
    // Check if specialty already exists (case-insensitive and partial match)
    const existingSpecialtiesLower = currentSpecialties.map(s => s.toLowerCase());
    const specialtyToAdd = assignedSpecialty.toLowerCase();
    
    // Check for exact match or partial match (e.g., "anxiety disorders" contains "anxiety")
    const hasExactMatch = existingSpecialtiesLower.includes(specialtyToAdd);
    const hasPartialMatch = existingSpecialtiesLower.some(existing => 
        existing.includes(specialtyToAdd) || specialtyToAdd.includes(existing.split(' ')[0])
    );
    
    let addedSpecialty = [];
    let updatedSpecialties = currentSpecialties;
    
    if (!hasExactMatch && !hasPartialMatch) {
        // Add the new specialty
        updatedSpecialties = [...currentSpecialties, assignedSpecialty];
        addedSpecialty = [assignedSpecialty];
        
        // Update the profile with new specialty (ensure all required fields are included)
        const updatedProfile = {
            educationalQualification: currentProfile.educationalQualification,
            specialties: updatedSpecialties,
            bio: currentProfile.bio,
            profileImagePath: currentProfile.profileImagePath
        };
        
        await makeRequest('PUT', `/doctors/${doctorId}/profile`, updatedProfile, AUTH_TOKEN);
        
        console.log(`✓ Added "${assignedSpecialty}" to ${doctorName}`);
        console.log(`  Previous: [${currentSpecialties.join(', ')}]`);
        console.log(`  New total: [${updatedSpecialties.join(', ')}]`);
    } else {
        if (hasExactMatch) {
            console.log(`ℹ️  ${doctorName} already has "${assignedSpecialty}" specialty`);
        } else {
            console.log(`ℹ️  ${doctorName} already has related specialty (${currentSpecialties.find(s => 
                s.toLowerCase().includes(specialtyToAdd) || specialtyToAdd.includes(s.toLowerCase().split(' ')[0])
            )})`);
        }
    }
    
    return {
        doctorId,
        doctorName,
        assignedSpecialty,
        previousSpecialties: currentSpecialties,
        addedSpecialty,
        newSpecialties: updatedSpecialties,
        wasAlreadyPresent: hasExactMatch || hasPartialMatch
    };
}

// Main function to add mental health specialties to doctors (one per doctor)
async function addMentalHealthSpecialties() {
    console.log('🧠 Adding mental health specialties to doctors (one specialty per doctor)...\n');
    console.log('Specialty assignments:');
    SPECIALTY_ASSIGNMENTS.forEach((assignment, index) => {
        console.log(`  Doctor ${assignment.doctorIndex + 1}: ${assignment.specialty}`);
    });
    console.log('');
    
    if (!AUTH_TOKEN) {
        console.log('⚠️  No AUTH_TOKEN provided. Some endpoints may require authentication.');
        console.log('   Set AUTH_TOKEN environment variable if needed.\n');
    }
    
    const results = [];
    let successCount = 0;
    let failureCount = 0;
    
    try {
        for (let i = 0; i < SPECIALTY_ASSIGNMENTS.length; i++) {
            const assignment = SPECIALTY_ASSIGNMENTS[i];
            const doctorId = DOCTOR_IDS[assignment.doctorIndex];
            const assignedSpecialty = assignment.specialty;
            
            console.log(`\n--- Processing Doctor ${assignment.doctorIndex + 1}/${DOCTOR_IDS.length} ---`);
            
            try {
                // Get doctor's basic info for name
                const basicInfo = await getDoctorBasicInfo(doctorId);
                const doctorName = basicInfo?.name || `Doctor ${doctorId}`;
                
                // Get current profile
                const currentProfile = await getDoctorProfile(doctorId);
                
                if (!currentProfile) {
                    console.log(`❌ Could not fetch profile for ${doctorName}, skipping...`);
                    failureCount++;
                    continue;
                }
                
                // Update specialties with assigned specialty
                const result = await updateDoctorSpecialties(doctorId, doctorName, currentProfile, assignedSpecialty);
                results.push(result);
                successCount++;
                
                console.log(`✅ Successfully processed ${doctorName}`);
                
            } catch (error) {
                console.log(`❌ Failed to update doctor ${doctorId}:`, error.message);
                failureCount++;
            }
            
            // Small delay between updates to avoid rate limiting
            await new Promise(resolve => setTimeout(resolve, 1000));
        }
        
        console.log('\n🎉 Completed adding mental health specialties!');
        
        console.log('\n📋 Updated Doctors Summary:');
        results.forEach((result, index) => {
            console.log(`${index + 1}. ${result.doctorName}`);
            console.log(`   🎯 Assigned: ${result.assignedSpecialty}`);
            if (result.addedSpecialty.length > 0) {
                console.log(`   ✅ Added: ${result.addedSpecialty.join(', ')}`);
            } else {
                console.log(`   ℹ️  Already had this specialty`);
            }
            console.log(`   Total specialties: ${result.newSpecialties.length}`);
            console.log('');
        });
        
        console.log('📊 Final Summary:');
        console.log(`✅ Successfully processed: ${successCount}/${SPECIALTY_ASSIGNMENTS.length} doctors`);
        if (failureCount > 0) {
            console.log(`❌ Failed to process: ${failureCount}/${SPECIALTY_ASSIGNMENTS.length} doctors`);
        }
        
        const addedSpecialties = results.filter(r => r.addedSpecialty.length > 0).map(r => r.assignedSpecialty);
        if (addedSpecialties.length > 0) {
            console.log(`🧠 New specialties added: ${addedSpecialties.join(', ')}`);
        }
        
    } catch (error) {
        console.error('\n❌ Error adding mental health specialties:', error.message);
        process.exit(1);
    }
}

// Run the script
if (require.main === module) {
    addMentalHealthSpecialties();
}

module.exports = { addMentalHealthSpecialties };