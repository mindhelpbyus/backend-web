#!/usr/bin/env node

/**
 * Script to update existing doctors with Gender and Language attributes
 */

const https = require('https');

// Configuration
const API_BASE_URL = 'https://jdvi86bly8.execute-api.us-east-1.amazonaws.com';
const AUTH_TOKEN = process.env.AUTH_TOKEN || '';

// Sample gender and language data for existing doctors
const GENDER_OPTIONS = ['Male', 'Female', 'Other'];
const LANGUAGE_OPTIONS = [
    ['English'],
    ['English', 'Spanish'],
    ['English', 'French'],
    ['English', 'Spanish', 'Portuguese'],
    ['English', 'German'],
    ['English', 'Chinese'],
    ['English', 'Arabic'],
    ['English', 'Hindi']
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

// Function to get all doctors
async function getAllDoctors() {
    console.log('Fetching all doctors...');
    const response = await makeRequest('GET', '/doctors/basic?limit=100', null, AUTH_TOKEN);
    return response.data?.items || response.items || [];
}

// Function to update a doctor with gender and language
async function updateDoctorWithNewFields(doctor) {
    const doctorId = doctor.doctorId;
    
    // Skip if already has gender and language
    if (doctor.gender && doctor.language) {
        console.log(`✓ Doctor ${doctor.name} already has gender and language fields`);
        return;
    }
    
    // Generate random gender and language
    const gender = GENDER_OPTIONS[Math.floor(Math.random() * GENDER_OPTIONS.length)];
    const language = LANGUAGE_OPTIONS[Math.floor(Math.random() * LANGUAGE_OPTIONS.length)];
    
    const updateData = {
        gender: gender,
        language: language
    };
    
    console.log(`Updating ${doctor.name} with gender: ${gender}, languages: ${language.join(', ')}`);
    
    try {
        await makeRequest('PUT', `/doctors/basic/${doctorId}`, updateData, AUTH_TOKEN);
        console.log(`✓ Successfully updated ${doctor.name}`);
    } catch (error) {
        console.error(`❌ Failed to update ${doctor.name}:`, error.message);
        throw error;
    }
}

// Main function
async function updateAllDoctors() {
    console.log('🔄 Starting to update existing doctors with Gender and Language fields...\n');
    
    try {
        // Get all existing doctors
        const doctors = await getAllDoctors();
        console.log(`Found ${doctors.length} doctors to update\n`);
        
        if (doctors.length === 0) {
            console.log('No doctors found to update');
            return;
        }
        
        let updatedCount = 0;
        let skippedCount = 0;
        
        // Update each doctor
        for (const doctor of doctors) {
            try {
                if (doctor.gender && doctor.language) {
                    skippedCount++;
                } else {
                    await updateDoctorWithNewFields(doctor);
                    updatedCount++;
                }
                
                // Small delay between requests
                await new Promise(resolve => setTimeout(resolve, 500));
            } catch (error) {
                console.error(`Failed to update doctor ${doctor.name}:`, error.message);
            }
        }
        
        console.log('\n📊 Update Summary:');
        console.log(`- ${updatedCount} doctors updated with new fields`);
        console.log(`- ${skippedCount} doctors already had the fields`);
        console.log(`- ${doctors.length} total doctors processed`);
        
        if (updatedCount > 0) {
            console.log('\n🎉 Successfully updated doctors with Gender and Language fields!');
        }
        
    } catch (error) {
        console.error('\n❌ Error updating doctors:', error.message);
        process.exit(1);
    }
}

// Run the script
if (require.main === module) {
    updateAllDoctors();
}

module.exports = { updateAllDoctors };