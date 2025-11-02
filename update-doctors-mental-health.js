#!/usr/bin/env node

/**
 * Script to update existing doctors to have mental health care related specialties
 */

const https = require('https');

// Configuration
const API_BASE_URL = 'https://jdvi86bly8.execute-api.us-east-1.amazonaws.com';
const AUTH_TOKEN = process.env.AUTH_TOKEN || '';

// Doctor IDs from the previous creation
const DOCTORS_TO_UPDATE = [
    {
        doctorId: '426ccc9e-b8d0-49e6-b853-fad4050d51e1',
        name: 'Dr. Sarah Johnson-8831',
        newTitle: 'Clinical Psychologist',
        newProfile: {
            educationalQualification: 'PhD Clinical Psychology, Johns Hopkins University; Licensed Clinical Psychologist',
            specialties: ['anxiety disorders', 'depression therapy', 'cognitive behavioral therapy'],
            bio: 'Dr. Sarah Johnson is a licensed clinical psychologist with over 12 years of experience in treating anxiety and depression. She specializes in cognitive behavioral therapy and mindfulness-based interventions for mental health wellness.'
        }
    },
    {
        doctorId: 'd3d88369-2e7f-4016-b761-03bb312f0c13',
        name: 'Dr. Michael Chen-8831',
        newTitle: 'Psychiatrist',
        newProfile: {
            educationalQualification: 'MD Psychiatry, Stanford University; Fellowship in Adult Psychiatry',
            specialties: ['bipolar disorder', 'schizophrenia', 'medication management'],
            bio: 'Dr. Michael Chen is a board-certified psychiatrist specializing in mood disorders and psychotic conditions. He has extensive experience in medication management and has published research on innovative treatment approaches for severe mental illness.'
        }
    },
    {
        doctorId: 'fcd9a554-bfd3-4298-829e-af001c1930b7',
        name: 'Dr. Emily Rodriguez-8831',
        newTitle: 'Child & Adolescent Psychologist',
        newProfile: {
            educationalQualification: 'PhD Child Psychology, University of Chicago; Specialization in Adolescent Mental Health',
            specialties: ['child anxiety', 'adolescent depression', 'family therapy'],
            bio: 'Dr. Emily Rodriguez is a compassionate child and adolescent psychologist dedicated to supporting young people through mental health challenges. She specializes in evidence-based treatments for anxiety and depression in children and teens.'
        }
    },
    {
        doctorId: '5899105d-71e9-4da9-b3da-dd3f82d16099',
        name: 'Dr. James Wilson-8831',
        newTitle: 'Trauma Therapist',
        newProfile: {
            educationalQualification: 'PhD Clinical Psychology, Baylor University; Certified in EMDR and Trauma-Focused CBT',
            specialties: ['PTSD treatment', 'trauma therapy', 'EMDR therapy'],
            bio: 'Dr. James Wilson is an experienced trauma therapist with expertise in treating PTSD and complex trauma. He is certified in EMDR and trauma-focused cognitive behavioral therapy, helping clients heal from traumatic experiences.'
        }
    },
    {
        doctorId: '9c687941-f986-4314-875a-cc1a81545d7f',
        name: 'Dr. Lisa Thompson-8831',
        newTitle: 'Marriage & Family Therapist',
        newProfile: {
            educationalQualification: 'MA Marriage & Family Therapy, University of Miami; Licensed Marriage & Family Therapist',
            specialties: ['couples therapy', 'family counseling', 'relationship issues'],
            bio: 'Dr. Lisa Thompson is a licensed marriage and family therapist specializing in relationship counseling and family dynamics. She helps couples and families improve communication and resolve conflicts through evidence-based therapeutic approaches.'
        }
    }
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

// Function to update doctor's basic information (title)
async function updateDoctorBasic(doctorId, newTitle, doctorName) {
    console.log(`Updating basic info for ${doctorName} to ${newTitle}...`);
    
    const updateData = {
        title: newTitle
    };
    
    await makeRequest('PUT', `/doctors/basic/${doctorId}`, updateData, AUTH_TOKEN);
    console.log(`✓ Updated title for ${doctorName}`);
}

// Function to update doctor's profile
async function updateDoctorProfile(doctorId, newProfile, doctorName) {
    console.log(`Updating profile for ${doctorName}...`);
    
    await makeRequest('PUT', `/doctors/${doctorId}/profile`, newProfile, AUTH_TOKEN);
    console.log(`✓ Updated profile for ${doctorName}`);
}

// Main function to update all doctors
async function updateAllDoctorsToMentalHealth() {
    console.log('🧠 Updating doctors to mental health care specialties...\n');
    
    if (!AUTH_TOKEN) {
        console.log('⚠️  No AUTH_TOKEN provided. Some endpoints may require authentication.');
        console.log('   Set AUTH_TOKEN environment variable if needed.\n');
    }
    
    const updatedDoctors = [];
    
    try {
        for (let i = 0; i < DOCTORS_TO_UPDATE.length; i++) {
            const doctor = DOCTORS_TO_UPDATE[i];
            console.log(`\n--- Updating Doctor ${i + 1}/5: ${doctor.name} ---`);
            
            // Update basic information (title)
            await updateDoctorBasic(doctor.doctorId, doctor.newTitle, doctor.name);
            
            // Update profile
            await updateDoctorProfile(doctor.doctorId, doctor.newProfile, doctor.name);
            
            updatedDoctors.push({
                doctorId: doctor.doctorId,
                name: doctor.name,
                newTitle: doctor.newTitle,
                specialties: doctor.newProfile.specialties
            });
            
            console.log(`✅ Successfully updated ${doctor.name} to mental health specialist`);
            
            // Small delay between updates to avoid rate limiting
            await new Promise(resolve => setTimeout(resolve, 1000));
        }
        
        console.log('\n🎉 Successfully updated all 5 doctors to mental health care!');
        console.log('\nUpdated Doctors:');
        updatedDoctors.forEach((doctor, index) => {
            console.log(`${index + 1}. ${doctor.name}`);
            console.log(`   Title: ${doctor.newTitle}`);
            console.log(`   Specialties: ${doctor.specialties.join(', ')}`);
            console.log('');
        });
        
        console.log('📋 Summary:');
        console.log(`- ${updatedDoctors.length} doctors updated with mental health specialties`);
        console.log('- All titles changed to mental health related roles');
        console.log('- All specialties updated to mental health care areas');
        console.log('- All biographies updated to reflect mental health expertise');
        
    } catch (error) {
        console.error('\n❌ Error updating doctors:', error.message);
        process.exit(1);
    }
}

// Run the script
if (require.main === module) {
    updateAllDoctorsToMentalHealth();
}

module.exports = { updateAllDoctorsToMentalHealth };