#!/usr/bin/env node

/**
 * Script to add 4 reviews to all doctors in the database
 * Uses the specified reviewer image paths in rotation
 */

const https = require('https');

// Configuration
const API_BASE_URL = 'https://jdvi86bly8.execute-api.us-east-1.amazonaws.com';
const AUTH_TOKEN = process.env.AUTH_TOKEN || '';

// Reviewer image paths to cycle through
const REVIEWER_IMAGE_PATHS = [
    'public/images/Review pic.png',
    'public/images/Rectangle 20.png',
    'public/images/Rectangle 20-1.png',
    'public/images/Rectangle 20-2.png'
];

// Review templates
const REVIEW_TEMPLATES = [
    {
        reviewerName: 'Sarah Johnson',
        rating: 5,
        comment: 'Excellent doctor! Very professional and caring. The consultation was thorough and I felt heard throughout the entire process. Highly recommend!',
        timeAgo: '2 weeks ago'
    },
    {
        reviewerName: 'Michael Chen',
        rating: 4,
        comment: 'Great experience overall. The doctor was knowledgeable and took time to explain everything clearly. The appointment was on time and well organized.',
        timeAgo: '1 month ago'
    },
    {
        reviewerName: 'Emily Rodriguez',
        rating: 5,
        comment: 'Outstanding care and attention to detail. The doctor made me feel comfortable and provided excellent treatment recommendations. Will definitely return.',
        timeAgo: '3 weeks ago'
    },
    {
        reviewerName: 'David Wilson',
        rating: 4,
        comment: 'Very satisfied with the consultation. The doctor was patient, answered all my questions, and provided a clear treatment plan. Professional service.',
        timeAgo: '1 week ago'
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

// Function to get all doctors
async function getAllDoctors() {
    try {
        console.log('📋 Fetching all doctors...');
        const response = await makeRequest('GET', '/doctors/basic', null, AUTH_TOKEN);
        
        // Handle the actual API response structure
        const doctors = response.data?.items || response.items || [];
        
        if (!Array.isArray(doctors)) {
            throw new Error('Invalid response format: expected array of doctors');
        }
        
        console.log(`✓ Found ${doctors.length} doctors`);
        return doctors;
    } catch (error) {
        console.error('❌ Error fetching doctors:', error.message);
        throw error;
    }
}

// Function to add a review to a doctor
async function addReviewToDoctor(doctorId, reviewData) {
    try {
        const response = await makeRequest('POST', `/doctors/${doctorId}/profile/reviews`, reviewData, AUTH_TOKEN);
        return response;
    } catch (error) {
        // If the error is about duplicate reviewer, that's expected for subsequent runs
        if (error.message.includes('duplicate') || error.message.includes('already exists')) {
            console.log(`   ⚠️  Review by ${reviewData.reviewerName} already exists, skipping`);
            return { skipped: true };
        }
        throw error;
    }
}

// Function to add all 4 reviews to a single doctor
async function addReviewsToDoctor(doctor) {
    console.log(`\n--- Adding reviews to ${doctor.name} (${doctor.doctorId}) ---`);
    
    let addedCount = 0;
    let skippedCount = 0;
    
    for (let i = 0; i < REVIEW_TEMPLATES.length; i++) {
        const reviewTemplate = REVIEW_TEMPLATES[i];
        const reviewerImagePath = REVIEWER_IMAGE_PATHS[i % REVIEWER_IMAGE_PATHS.length];
        
        const reviewData = {
            reviewerName: reviewTemplate.reviewerName,
            reviewerImagePath: reviewerImagePath,
            rating: reviewTemplate.rating,
            comment: reviewTemplate.comment
        };
        
        try {
            console.log(`   Adding review by ${reviewTemplate.reviewerName}...`);
            const result = await addReviewToDoctor(doctor.doctorId, reviewData);
            
            if (result.skipped) {
                skippedCount++;
            } else {
                addedCount++;
                console.log(`   ✓ Added review by ${reviewTemplate.reviewerName} (Rating: ${reviewTemplate.rating}/5)`);
            }
            
            // Small delay between reviews
            await new Promise(resolve => setTimeout(resolve, 200));
            
        } catch (error) {
            console.log(`   ❌ Failed to add review by ${reviewTemplate.reviewerName}: ${error.message}`);
        }
    }
    
    console.log(`   📊 Summary: ${addedCount} added, ${skippedCount} skipped`);
    return { added: addedCount, skipped: skippedCount };
}

// Main function to add reviews to all doctors
async function addReviewsToAllDoctors() {
    console.log('🏥 Starting to add 4 reviews to all doctors...\n');
    
    if (!AUTH_TOKEN) {
        console.log('⚠️  No AUTH_TOKEN provided. Some endpoints may require authentication.');
        console.log('   Set AUTH_TOKEN environment variable if needed.\n');
    }
    
    try {
        // Get all doctors
        const doctors = await getAllDoctors();
        
        if (doctors.length === 0) {
            console.log('⚠️  No doctors found in the database');
            return;
        }
        
        let totalAdded = 0;
        let totalSkipped = 0;
        let doctorsProcessed = 0;
        
        // Process each doctor
        for (const doctor of doctors) {
            try {
                const result = await addReviewsToDoctor(doctor);
                totalAdded += result.added;
                totalSkipped += result.skipped;
                doctorsProcessed++;
                
                // Delay between doctors to avoid rate limiting
                await new Promise(resolve => setTimeout(resolve, 1000));
                
            } catch (error) {
                console.log(`❌ Error processing doctor ${doctor.name}: ${error.message}`);
            }
        }
        
        console.log('\n🎉 Review addition process completed!');
        console.log('\n📊 Final Summary:');
        console.log(`- Doctors processed: ${doctorsProcessed}/${doctors.length}`);
        console.log(`- Total reviews added: ${totalAdded}`);
        console.log(`- Total reviews skipped (duplicates): ${totalSkipped}`);
        console.log(`- Expected total reviews: ${doctors.length * 4}`);
        
        if (totalAdded > 0) {
            console.log('\n✅ Reviews successfully added with the following image rotation:');
            REVIEWER_IMAGE_PATHS.forEach((path, index) => {
                console.log(`   ${index + 1}. ${path}`);
            });
        }
        
    } catch (error) {
        console.error('\n❌ Error in review addition process:', error.message);
        process.exit(1);
    }
}

// Run the script
if (require.main === module) {
    addReviewsToAllDoctors();
}

module.exports = { addReviewsToAllDoctors };