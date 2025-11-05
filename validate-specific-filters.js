#!/usr/bin/env node

/**
 * Focused validation script for specific filter issues
 * Investigates why gender, language, experience, and availability filters aren't working
 */

const https = require('https');

const API_BASE_URL = 'https://jdvi86bly8.execute-api.us-east-1.amazonaws.com';
const TEST_AUTH_TOKEN = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOiI4ODMxIiwiZW1haWwiOiJ0ZXN0QGV4YW1wbGUuY29tIiwiaWF0IjoxNzMwNzM2MDAwfQ.test-token';

function makeRequest(path, method = 'GET', data = null) {
    return new Promise((resolve, reject) => {
        const url = new URL(API_BASE_URL + path);
        
        const options = {
            hostname: url.hostname,
            port: 443,
            path: url.pathname + url.search,
            method: method,
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${TEST_AUTH_TOKEN}`
            }
        };

        const req = https.request(options, (res) => {
            let body = '';
            res.on('data', (chunk) => body += chunk);
            res.on('end', () => {
                try {
                    const response = {
                        statusCode: res.statusCode,
                        headers: res.headers,
                        body: body ? JSON.parse(body) : null
                    };
                    resolve(response);
                } catch (error) {
                    resolve({
                        statusCode: res.statusCode,
                        headers: res.headers,
                        body: body,
                        parseError: error.message
                    });
                }
            });
        });

        req.on('error', reject);
        
        if (data) {
            req.write(JSON.stringify(data));
        }
        
        req.end();
    });
}

async function searchDoctors(filters = {}) {
    const queryParams = new URLSearchParams();
    
    Object.entries(filters).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== '') {
            queryParams.append(key, value);
        }
    });
    
    const queryString = queryParams.toString();
    const path = `/doctors/search${queryString ? '?' + queryString : ''}`;
    
    const response = await makeRequest(path);
    return response;
}

async function analyzeDataStructure() {
    console.log('🔍 ANALYZING DOCTOR DATA STRUCTURE');
    console.log('='.repeat(50));
    
    // Get baseline data
    const response = await searchDoctors({});
    
    if (response.statusCode !== 200) {
        console.log('❌ Failed to get baseline data');
        return;
    }
    
    const doctors = response.body?.data?.doctors || [];
    console.log(`📊 Total doctors: ${doctors.length}`);
    
    if (doctors.length === 0) {
        console.log('❌ No doctors found');
        return;
    }
    
    // Analyze first few doctors
    console.log('\n📋 SAMPLE DOCTOR DATA ANALYSIS:');
    
    const sampleDoctors = doctors.slice(0, 5);
    
    sampleDoctors.forEach((doctor, index) => {
        console.log(`\n${index + 1}. ${doctor.name} (${doctor.doctorId})`);
        console.log(`   Location: ${doctor.location}`);
        console.log(`   Gender: ${doctor.gender || 'MISSING'}`);
        console.log(`   Language: ${JSON.stringify(doctor.language || 'MISSING')}`);
        console.log(`   Years Experience: ${doctor.yearsExperience}`);
        console.log(`   Rating: ${doctor.rating}`);
        console.log(`   Specialties: ${JSON.stringify(doctor.specialties || [])}`);
        console.log(`   Services: ${doctor.consultationServices?.length || 0} services`);
        
        if (doctor.consultationServices && doctor.consultationServices.length > 0) {
            doctor.consultationServices.forEach(service => {
                console.log(`     - ${service.type}: $${(service.pricePerHour / 100).toFixed(2)}/hour`);
            });
        }
    });
    
    // Analyze data completeness
    console.log('\n📈 DATA COMPLETENESS ANALYSIS:');
    
    const stats = {
        hasGender: 0,
        hasLanguage: 0,
        hasSpecialties: 0,
        hasServices: 0,
        genderValues: {},
        languageValues: new Set(),
        experienceRange: { min: Infinity, max: -Infinity }
    };
    
    doctors.forEach(doctor => {
        if (doctor.gender) {
            stats.hasGender++;
            stats.genderValues[doctor.gender] = (stats.genderValues[doctor.gender] || 0) + 1;
        }
        
        if (doctor.language && Array.isArray(doctor.language) && doctor.language.length > 0) {
            stats.hasLanguage++;
            doctor.language.forEach(lang => stats.languageValues.add(lang));
        }
        
        if (doctor.specialties && doctor.specialties.length > 0) {
            stats.hasSpecialties++;
        }
        
        if (doctor.consultationServices && doctor.consultationServices.length > 0) {
            stats.hasServices++;
        }
        
        if (doctor.yearsExperience) {
            stats.experienceRange.min = Math.min(stats.experienceRange.min, doctor.yearsExperience);
            stats.experienceRange.max = Math.max(stats.experienceRange.max, doctor.yearsExperience);
        }
    });
    
    console.log(`Gender data: ${stats.hasGender}/${doctors.length} (${((stats.hasGender/doctors.length)*100).toFixed(1)}%)`);
    console.log(`Language data: ${stats.hasLanguage}/${doctors.length} (${((stats.hasLanguage/doctors.length)*100).toFixed(1)}%)`);
    console.log(`Specialties data: ${stats.hasSpecialties}/${doctors.length} (${((stats.hasSpecialties/doctors.length)*100).toFixed(1)}%)`);
    console.log(`Services data: ${stats.hasServices}/${doctors.length} (${((stats.hasServices/doctors.length)*100).toFixed(1)}%)`);
    
    console.log('\nGender distribution:', stats.genderValues);
    console.log('Languages available:', Array.from(stats.languageValues));
    console.log(`Experience range: ${stats.experienceRange.min} - ${stats.experienceRange.max} years`);
    
    return { doctors, stats };
}

async function testSpecificFilters() {
    console.log('\n🧪 TESTING SPECIFIC FILTER ISSUES');
    console.log('='.repeat(50));
    
    // Test gender filter with known data
    console.log('\n1. GENDER FILTER TEST:');
    
    const femaleTest = await searchDoctors({ gender: 'Female' });
    const maleTest = await searchDoctors({ gender: 'Male' });
    
    console.log(`   Female filter: ${femaleTest.body?.data?.count || 0} results`);
    console.log(`   Male filter: ${maleTest.body?.data?.count || 0} results`);
    
    if (femaleTest.body?.data?.doctors) {
        const femaleNames = femaleTest.body.data.doctors.slice(0, 3).map(d => `${d.name} (${d.gender || 'no gender'})`);
        console.log(`   Female sample: ${femaleNames.join(', ')}`);
    }
    
    // Test language filter
    console.log('\n2. LANGUAGE FILTER TEST:');
    
    const spanishTest = await searchDoctors({ language: 'Spanish' });
    const chineseTest = await searchDoctors({ language: 'Chinese' });
    
    console.log(`   Spanish filter: ${spanishTest.body?.data?.count || 0} results`);
    console.log(`   Chinese filter: ${chineseTest.body?.data?.count || 0} results`);
    
    if (spanishTest.body?.data?.doctors) {
        const spanishSample = spanishTest.body.data.doctors.slice(0, 2).map(d => 
            `${d.name} (${JSON.stringify(d.language || 'no language')})`
        );
        console.log(`   Spanish sample: ${spanishSample.join(', ')}`);
    }
    
    // Test experience filter
    console.log('\n3. EXPERIENCE FILTER TEST:');
    
    const exp15Test = await searchDoctors({ minYearsExperience: 15 });
    const exp20Test = await searchDoctors({ minYearsExperience: 20 });
    
    console.log(`   15+ years: ${exp15Test.body?.data?.count || 0} results`);
    console.log(`   20+ years: ${exp20Test.body?.data?.count || 0} results`);
    
    if (exp15Test.body?.data?.doctors) {
        const expSample = exp15Test.body.data.doctors.slice(0, 3).map(d => 
            `${d.name} (${d.yearsExperience} years)`
        );
        console.log(`   15+ sample: ${expSample.join(', ')}`);
    }
    
    // Test known working filters for comparison
    console.log('\n4. WORKING FILTER COMPARISON:');
    
    const locationTest = await searchDoctors({ location: 'Brooklyn' });
    const specialtyTest = await searchDoctors({ specialty: 'anxiety' });
    
    console.log(`   Brooklyn location: ${locationTest.body?.data?.count || 0} results`);
    console.log(`   Anxiety specialty: ${specialtyTest.body?.data?.count || 0} results`);
}

async function testKnownDoctors() {
    console.log('\n👨‍⚕️ TESTING KNOWN DOCTOR DATA');
    console.log('='.repeat(50));
    
    const knownDoctors = [
        { id: '426ccc9e-b8d0-49e6-b853-fad4050d51e1', name: 'Dr. Sarah Johnson-8831', expectedGender: 'Female', expectedLanguage: ['English'] },
        { id: 'd3d88369-2e7f-4016-b761-03bb312f0c13', name: 'Dr. Michael Chen-8831', expectedGender: 'Male', expectedLanguage: ['English', 'Chinese'] },
        { id: 'fcd9a554-bfd3-4298-829e-af001c1930b7', name: 'Dr. Emily Rodriguez-8831', expectedGender: 'Female', expectedLanguage: ['English', 'Spanish'] }
    ];
    
    for (const known of knownDoctors) {
        console.log(`\n🔍 Testing ${known.name}:`);
        
        // Get complete profile
        try {
            const profileResponse = await makeRequest(`/doctors/${known.id}/complete`);
            
            if (profileResponse.statusCode === 200) {
                const doctor = profileResponse.body?.data;
                console.log(`   ✅ Found: ${doctor?.name}`);
                console.log(`   Gender: ${doctor?.gender || 'MISSING'} (expected: ${known.expectedGender})`);
                console.log(`   Language: ${JSON.stringify(doctor?.language || 'MISSING')} (expected: ${JSON.stringify(known.expectedLanguage)})`);
                console.log(`   Experience: ${doctor?.yearsExperience} years`);
                console.log(`   Specialties: ${JSON.stringify(doctor?.specialties || [])}`);
            } else {
                console.log(`   ❌ Failed to get profile: ${profileResponse.statusCode}`);
            }
        } catch (error) {
            console.log(`   ❌ Error: ${error.message}`);
        }
    }
}

async function main() {
    console.log('🚀 DOCTOR SEARCH FILTER VALIDATION');
    console.log('='.repeat(60));
    
    try {
        // Analyze data structure
        await analyzeDataStructure();
        
        // Test specific problematic filters
        await testSpecificFilters();
        
        // Test known doctor data
        await testKnownDoctors();
        
        console.log('\n✅ VALIDATION COMPLETE');
        
    } catch (error) {
        console.error('❌ Validation failed:', error);
    }
}

if (require.main === module) {
    main();
}

module.exports = { analyzeDataStructure, testSpecificFilters, testKnownDoctors };