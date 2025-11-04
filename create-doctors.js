#!/usr/bin/env node

/**
 * Script to create 5 new doctor records across all normalized tables
 * Uses the AWS API Gateway endpoints for the healthcare system
 */

const https = require('https');

// Configuration
const API_BASE_URL = 'https://jdvi86bly8.execute-api.us-east-1.amazonaws.com';
const AUTH_TOKEN = process.env.AUTH_TOKEN || '';

// Image paths to cycle through
const IMAGE_PATHS = [
    'public/images/doctor 1.png',
    'public/images/Doctor 3.png',
    'public/images/doctor 4.png',
    'public/images/doctor 5.png'
];

// Service configurations
const SERVICE_CONFIGS = [
    { type: 'video', iconPath: 'public/images/videocam.svg', displayName: 'Video Consultation' },
    { type: 'chat', iconPath: 'public/images/chat_bubble.svg', displayName: 'Chat Consultation' }
];

// Generate unique timestamp for names
const timestamp = Date.now().toString().slice(-4);

// Doctor data templates
const DOCTORS_DATA = [
    {
        basic: {
            name: `Dr. Sarah Johnson-${timestamp}`,
            title: 'Cardiologist',
            location: 'Brooklyn, NY',
            rating: 4.8,
            yearsExperience: 12,
            gender: 'Female',
            language: ['English', 'Spanish']
        },
        profile: {
            educationalQualification: 'MD Cardiology, Johns Hopkins University; Residency at Mayo Clinic',
            specialties: ['cardiology', 'heart surgery', 'preventive medicine'],
            bio: 'Dr. Sarah Johnson is a board-certified cardiologist with over 12 years of experience in treating cardiovascular diseases. She specializes in minimally invasive procedures and preventive cardiology.'
        },
        availability: {
            availableDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
            workStartTime: '08:00 AM',
            workEndTime: '05:00 PM',
            timezone: 'America/New_York'
        }
    },
    {
        basic: {
            name: `Dr. Michael Chen-${timestamp}`,
            title: 'Neurologist',
            location: 'San Diego, CA',
            rating: 4.9,
            yearsExperience: 15,
            gender: 'Male',
            language: ['English', 'Chinese']
        },
        profile: {
            educationalQualification: 'MD Neurology, Stanford University; Fellowship in Movement Disorders',
            specialties: ['neurology', 'movement disorders', 'epilepsy'],
            bio: 'Dr. Michael Chen is a renowned neurologist specializing in movement disorders and epilepsy. He has published numerous research papers and is actively involved in clinical trials.'
        },
        availability: {
            availableDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday'],
            workStartTime: '09:00 AM',
            workEndTime: '06:00 PM',
            timezone: 'America/Los_Angeles'
        }
    },
    {
        basic: {
            name: `Dr. Emily Rodriguez-${timestamp}`,
            title: 'Pediatrician',
            location: 'Milwaukee, WI',
            rating: 4.7,
            yearsExperience: 8,
            gender: 'Female',
            language: ['English', 'Spanish', 'Portuguese']
        },
        profile: {
            educationalQualification: 'MD Pediatrics, University of Chicago; Residency at Children\'s Hospital',
            specialties: ['pediatrics', 'child development', 'immunizations'],
            bio: 'Dr. Emily Rodriguez is a compassionate pediatrician dedicated to providing comprehensive care for children from infancy through adolescence. She has a special interest in developmental pediatrics.'
        },
        availability: {
            availableDays: ['Monday', 'Tuesday', 'Wednesday', 'Friday', 'Saturday'],
            workStartTime: '07:30 AM',
            workEndTime: '04:30 PM',
            timezone: 'America/Chicago'
        }
    },
    {
        basic: {
            name: `Dr. James Wilson-${timestamp}`,
            title: 'Orthopedic Surgeon',
            location: 'Austin, TX',
            rating: 4.6,
            yearsExperience: 18,
            gender: 'Male',
            language: ['English']
        },
        profile: {
            educationalQualification: 'MD Orthopedic Surgery, Baylor College of Medicine; Fellowship in Sports Medicine',
            specialties: ['orthopedic surgery', 'sports medicine', 'joint replacement'],
            bio: 'Dr. James Wilson is an experienced orthopedic surgeon with expertise in sports medicine and joint replacement procedures. He has treated professional athletes and is known for his innovative surgical techniques.'
        },
        availability: {
            availableDays: ['Tuesday', 'Wednesday', 'Thursday', 'Friday'],
            workStartTime: '08:30 AM',
            workEndTime: '05:30 PM',
            timezone: 'America/Chicago'
        }
    },
    {
        basic: {
            name: `Dr. Lisa Thompson-${timestamp}`,
            title: 'Dermatologist',
            location: 'Tampa, FL',
            rating: 4.9,
            yearsExperience: 10,
            gender: 'Female',
            language: ['English', 'French']
        },
        profile: {
            educationalQualification: 'MD Dermatology, University of Miami; Fellowship in Dermatopathology',
            specialties: ['dermatology', 'skin cancer', 'cosmetic dermatology'],
            bio: 'Dr. Lisa Thompson is a board-certified dermatologist specializing in medical and cosmetic dermatology. She is particularly skilled in skin cancer detection and treatment, as well as advanced cosmetic procedures.'
        },
        availability: {
            availableDays: ['Monday', 'Wednesday', 'Thursday', 'Friday'],
            workStartTime: '09:00 AM',
            workEndTime: '05:00 PM',
            timezone: 'America/New_York'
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

// Function to create a doctor's basic information
async function createDoctorBasic(doctorData, imageIndex) {
    const basicData = {
        ...doctorData.basic,
        imagePath: IMAGE_PATHS[imageIndex % IMAGE_PATHS.length]
    };
    
    console.log(`Creating basic info for ${basicData.name}...`);
    const response = await makeRequest('POST', '/doctors/basic', basicData, AUTH_TOKEN);
    console.log('Full response:', JSON.stringify(response, null, 2));
    
    // Handle different possible response structures
    const doctorId = response.data?.doctorId || response.doctorId || response.id;
    if (!doctorId) {
        throw new Error(`No doctorId found in response: ${JSON.stringify(response)}`);
    }
    
    console.log(`✓ Created basic info for ${basicData.name}, ID: ${doctorId}`);
    return doctorId;
}

// Function to create a doctor's profile
async function createDoctorProfile(doctorId, profileData, imageIndex) {
    const profilePayload = {
        ...profileData,
        profileImagePath: IMAGE_PATHS[imageIndex % IMAGE_PATHS.length]
    };
    
    console.log(`Creating profile for doctor ${doctorId}...`);
    await makeRequest('POST', `/doctors/${doctorId}/profile`, profilePayload, AUTH_TOKEN);
    console.log(`✓ Created profile for doctor ${doctorId}`);
}

// Function to create consultation services
async function createConsultationServices(doctorId, doctorName) {
    console.log(`Creating consultation services for doctor ${doctorId}...`);
    
    for (let i = 0; i < SERVICE_CONFIGS.length; i++) {
        const serviceConfig = SERVICE_CONFIGS[i];
        const serviceData = {
            doctorId: doctorId,
            type: serviceConfig.type,
            pricePerHour: Math.floor(Math.random() * 5000) + 8000, // Random price between $80-130
            displayName: serviceConfig.displayName,
            description: `${serviceConfig.displayName} with ${doctorName.split(' ')[1]}`,
            iconPath: serviceConfig.iconPath,
            isEnabled: "true",
            duration: serviceConfig.type === 'chat' ? 45 : 60
        };
        
        await makeRequest('POST', `/doctors/${doctorId}/services`, serviceData, AUTH_TOKEN);
        console.log(`✓ Created ${serviceConfig.type} service for doctor ${doctorId}`);
    }
}

// Function to create doctor availability
async function createDoctorAvailability(doctorId, availabilityData) {
    console.log(`Creating availability for doctor ${doctorId}...`);
    await makeRequest('POST', `/doctors/${doctorId}/availability`, availabilityData, AUTH_TOKEN);
    console.log(`✓ Created availability for doctor ${doctorId}`);
}

// Main function to create all doctors
async function createAllDoctors() {
    console.log('🏥 Starting to create 5 new doctors across all tables...\n');
    
    if (!AUTH_TOKEN) {
        console.log('⚠️  No AUTH_TOKEN provided. Some endpoints may require authentication.');
        console.log('   Set AUTH_TOKEN environment variable if needed.\n');
    }
    
    const createdDoctors = [];
    
    try {
        for (let i = 0; i < DOCTORS_DATA.length; i++) {
            const doctorData = DOCTORS_DATA[i];
            console.log(`\n--- Creating Doctor ${i + 1}/5 ---`);
            
            // Create basic information
            const doctorId = await createDoctorBasic(doctorData, i);
            
            // Create profile
            await createDoctorProfile(doctorId, doctorData.profile, i);
            
            // Create consultation services
            await createConsultationServices(doctorId, doctorData.basic.name);
            
            // Create availability
            await createDoctorAvailability(doctorId, doctorData.availability);
            
            createdDoctors.push({
                doctorId,
                name: doctorData.basic.name,
                title: doctorData.basic.title
            });
            
            console.log(`✅ Successfully created complete profile for ${doctorData.basic.name}`);
            
            // Small delay between doctors to avoid rate limiting
            await new Promise(resolve => setTimeout(resolve, 1000));
        }
        
        console.log('\n🎉 Successfully created all 5 doctors!');
        console.log('\nCreated Doctors:');
        createdDoctors.forEach((doctor, index) => {
            console.log(`${index + 1}. ${doctor.name} (${doctor.title}) - ID: ${doctor.doctorId}`);
        });
        
        console.log('\n📋 Summary:');
        console.log(`- ${createdDoctors.length} doctors created with basic information`);
        console.log(`- ${createdDoctors.length} doctor profiles created`);
        console.log(`- ${createdDoctors.length * SERVICE_CONFIGS.length} consultation services created`);
        console.log(`- ${createdDoctors.length} availability schedules created`);
        
    } catch (error) {
        console.error('\n❌ Error creating doctors:', error.message);
        process.exit(1);
    }
}

// Run the script
if (require.main === module) {
    createAllDoctors();
}

module.exports = { createAllDoctors };