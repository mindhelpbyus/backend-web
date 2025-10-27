#!/usr/bin/env node

/**
 * Testing Script for Normalized Doctor Schema API
 * 
 * This script provides comprehensive testing for the new normalized doctor schema endpoints.
 * It includes tests for all CRUD operations across the four normalized tables:
 * - DoctorBasicInfo
 * - DoctorProfile  
 * - ConsultationServices
 * - DoctorAvailability
 */

const https = require('https');
const http = require('http');

class NormalizedAPITester {
    constructor(baseUrl = 'http://localhost:8080/api-proxy') {
        this.baseUrl = baseUrl;
        this.authToken = null;
        this.testDoctorId = null;
        this.testResults = {
            passed: 0,
            failed: 0,
            errors: []
        };
    }

    async runAllTests() {
        console.log('🧪 Starting Normalized Doctor Schema API Tests\n');
        
        try {
            // Setup: Create test user and get auth token
            await this.setupTestUser();
            
            // Test Doctor Basic Information endpoints
            await this.testDoctorBasicInfo();
            
            // Test Doctor Profile endpoints
            await this.testDoctorProfile();
            
            // Test Consultation Services endpoints
            await this.testConsultationServices();
            
            // Test Doctor Availability endpoints
            await this.testDoctorAvailability();
            
            // Test Aggregated Doctor endpoints
            await this.testAggregatedDoctor();
            
            // Cleanup: Remove test data
            await this.cleanup();
            
        } catch (error) {
            console.error('❌ Test suite failed:', error.message);
            this.testResults.failed++;
            this.testResults.errors.push(error.message);
        }
        
        this.printResults();
    }

    async setupTestUser() {
        console.log('🔧 Setting up test user...');
        
        const timestamp = Date.now();
        const testUser = {
            email: `test-${timestamp}@example.com`,
            password: 'password123',
            firstName: 'Test',
            lastName: 'User'
        };

        try {
            const response = await this.makeRequest('POST', '/auth/signup', testUser);
            this.authToken = response.token;
            console.log('✅ Test user created successfully');
        } catch (error) {
            throw new Error(`Failed to create test user: ${error.message}`);
        }
    }

    async testDoctorBasicInfo() {
        console.log('\n📋 Testing Doctor Basic Information endpoints...');
        
        // Test 1: Create Doctor Basic Info
        await this.test('Create Doctor Basic Info', async () => {
            const doctorData = {
                name: 'Dr. Test Doctor',
                title: 'Test Specialist',
                location: 'Test City, TS',
                rating: 4.5,
                yearsExperience: 10,
                imagePath: 'public/images/test-doctor.png'
            };

            const response = await this.makeRequest('POST', '/doctors/basic', doctorData, this.authToken);
            this.testDoctorId = response.doctorId;
            
            if (!response.doctorId) {
                throw new Error('Doctor ID not returned');
            }
            
            return response;
        });

        // Test 2: Get All Doctors Basic Info
        await this.test('Get All Doctors Basic Info', async () => {
            const response = await this.makeRequest('GET', '/doctors/basic');
            
            if (!response.items || !Array.isArray(response.items)) {
                throw new Error('Invalid response format');
            }
            
            return response;
        });

        // Test 3: Get Doctor Basic Info by ID
        await this.test('Get Doctor Basic Info by ID', async () => {
            const response = await this.makeRequest('GET', `/doctors/basic/${this.testDoctorId}`);
            
            if (response.doctorId !== this.testDoctorId) {
                throw new Error('Incorrect doctor returned');
            }
            
            return response;
        });

        // Test 4: Update Doctor Basic Info
        await this.test('Update Doctor Basic Info', async () => {
            const updateData = {
                name: 'Dr. Updated Test Doctor',
                rating: 4.8
            };

            const response = await this.makeRequest('PUT', `/doctors/basic/${this.testDoctorId}`, updateData, this.authToken);
            
            if (!response.message || !response.message.includes('updated')) {
                throw new Error('Update confirmation not received');
            }
            
            return response;
        });
    }

    async testDoctorProfile() {
        console.log('\n👨‍⚕️ Testing Doctor Profile endpoints...');
        
        // Test 1: Create Doctor Profile
        await this.test('Create Doctor Profile', async () => {
            const profileData = {
                doctorId: this.testDoctorId,
                educationalQualification: 'MD from Test University',
                specialties: ['testing', 'debugging'],
                bio: 'A test doctor specializing in API testing',
                profileImagePath: 'public/images/test-doctor-profile.png',
                reviews: []
            };

            const response = await this.makeRequest('POST', '/doctors/profile', profileData, this.authToken);
            
            if (!response.message || !response.message.includes('created')) {
                throw new Error('Profile creation confirmation not received');
            }
            
            return response;
        });

        // Test 2: Get Doctor Profile
        await this.test('Get Doctor Profile', async () => {
            const response = await this.makeRequest('GET', `/doctors/profile/${this.testDoctorId}`);
            
            if (response.doctorId !== this.testDoctorId) {
                throw new Error('Incorrect profile returned');
            }
            
            return response;
        });

        // Test 3: Update Doctor Profile
        await this.test('Update Doctor Profile', async () => {
            const updateData = {
                bio: 'Updated bio for the test doctor',
                specialties: ['testing', 'debugging', 'automation']
            };

            const response = await this.makeRequest('PUT', `/doctors/profile/${this.testDoctorId}`, updateData, this.authToken);
            
            if (!response.message || !response.message.includes('updated')) {
                throw new Error('Profile update confirmation not received');
            }
            
            return response;
        });

        // Test 4: Add Review to Doctor Profile
        await this.test('Add Review to Doctor Profile', async () => {
            const reviewData = {
                reviewerName: 'Test Reviewer',
                rating: 5,
                comment: 'Excellent test doctor!',
                reviewerImagePath: 'public/images/test-reviewer.png'
            };

            const response = await this.makeRequest('POST', `/doctors/profile/${this.testDoctorId}/reviews`, reviewData, this.authToken);
            
            if (!response.reviewId) {
                throw new Error('Review ID not returned');
            }
            
            return response;
        });
    } 
   async testConsultationServices() {
        console.log('\n💼 Testing Consultation Services endpoints...');
        
        // Test 1: Create Consultation Service
        await this.test('Create Video Consultation Service', async () => {
            const serviceData = {
                doctorId: this.testDoctorId,
                type: 'video',
                pricePerHour: 12000,
                displayName: 'Test Video Consultation',
                description: 'Test video consultation service',
                duration: 60,
                iconPath: 'public/images/videocam.svg',
                isEnabled: true
            };

            const response = await this.makeRequest('POST', '/doctors/services', serviceData, this.authToken);
            
            if (!response.serviceId) {
                throw new Error('Service ID not returned');
            }
            
            return response;
        });

        // Test 2: Create Chat Consultation Service
        await this.test('Create Chat Consultation Service', async () => {
            const serviceData = {
                doctorId: this.testDoctorId,
                type: 'chat',
                pricePerHour: 8000,
                displayName: 'Test Chat Consultation',
                description: 'Test chat consultation service',
                duration: 45,
                iconPath: 'public/images/chat.svg',
                isEnabled: true
            };

            const response = await this.makeRequest('POST', '/doctors/services', serviceData, this.authToken);
            
            if (!response.serviceId) {
                throw new Error('Service ID not returned');
            }
            
            return response;
        });

        // Test 3: Get All Services for Doctor
        await this.test('Get All Services for Doctor', async () => {
            const response = await this.makeRequest('GET', `/doctors/services/${this.testDoctorId}`);
            
            if (!response.services || !Array.isArray(response.services)) {
                throw new Error('Invalid services response format');
            }
            
            if (response.services.length < 2) {
                throw new Error('Expected at least 2 services');
            }
            
            return response;
        });

        // Test 4: Get Specific Service
        await this.test('Get Specific Video Service', async () => {
            const response = await this.makeRequest('GET', `/doctors/services/${this.testDoctorId}/video`);
            
            if (response.type !== 'video') {
                throw new Error('Incorrect service type returned');
            }
            
            return response;
        });

        // Test 5: Update Consultation Service
        await this.test('Update Video Service', async () => {
            const updateData = {
                pricePerHour: 15000,
                displayName: 'Premium Test Video Consultation'
            };

            const response = await this.makeRequest('PUT', `/doctors/services/${this.testDoctorId}/video`, updateData, this.authToken);
            
            if (!response.message || !response.message.includes('updated')) {
                throw new Error('Service update confirmation not received');
            }
            
            return response;
        });
    }

    async testDoctorAvailability() {
        console.log('\n📅 Testing Doctor Availability endpoints...');
        
        // Test 1: Create Doctor Availability
        await this.test('Create Doctor Availability', async () => {
            const availabilityData = {
                doctorId: this.testDoctorId,
                availableDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
                workStartTime: '09:00 AM',
                workEndTime: '05:00 PM',
                timezone: 'America/New_York',
                isRecurring: true,
                timeSlots: []
            };

            const response = await this.makeRequest('POST', '/doctors/availability', availabilityData, this.authToken);
            
            if (!response.availabilityId) {
                throw new Error('Availability ID not returned');
            }
            
            return response;
        });

        // Test 2: Get Doctor Availability
        await this.test('Get Doctor Availability', async () => {
            const response = await this.makeRequest('GET', `/doctors/availability/${this.testDoctorId}`);
            
            if (response.doctorId !== this.testDoctorId) {
                throw new Error('Incorrect availability returned');
            }
            
            return response;
        });

        // Test 3: Get Available Time Slots
        await this.test('Get Available Time Slots', async () => {
            const response = await this.makeRequest('GET', `/doctors/availability/${this.testDoctorId}/slots`);
            
            if (!response.availableSlots || !Array.isArray(response.availableSlots)) {
                throw new Error('Invalid slots response format');
            }
            
            return response;
        });

        // Test 4: Update Doctor Availability
        await this.test('Update Doctor Availability', async () => {
            const updateData = {
                workStartTime: '08:00 AM',
                workEndTime: '06:00 PM'
            };

            const response = await this.makeRequest('PUT', `/doctors/availability/${this.testDoctorId}`, updateData, this.authToken);
            
            if (!response.message || !response.message.includes('updated')) {
                throw new Error('Availability update confirmation not received');
            }
            
            return response;
        });
    }

    async testAggregatedDoctor() {
        console.log('\n🔄 Testing Aggregated Doctor endpoints...');
        
        // Test 1: Get Complete Doctor Profile
        await this.test('Get Complete Doctor Profile', async () => {
            const response = await this.makeRequest('GET', `/doctors/${this.testDoctorId}/complete`);
            
            if (response.doctorId !== this.testDoctorId) {
                throw new Error('Incorrect complete profile returned');
            }
            
            // Verify aggregated data includes all components
            if (!response.name || !response.educationalQualification || 
                !response.consultationServices || !response.availability) {
                throw new Error('Incomplete aggregated data');
            }
            
            return response;
        });

        // Test 2: Search Doctors
        await this.test('Search Doctors', async () => {
            const response = await this.makeRequest('GET', '/doctors/search?specialty=testing&minRating=4.0');
            
            if (!response.doctors || !Array.isArray(response.doctors)) {
                throw new Error('Invalid search response format');
            }
            
            return response;
        });
    }

    async cleanup() {
        console.log('\n🧹 Cleaning up test data...');
        
        try {
            // Delete the test doctor (should cascade to all related tables)
            await this.makeRequest('DELETE', `/doctors/basic/${this.testDoctorId}`, null, this.authToken);
            console.log('✅ Test data cleaned up successfully');
        } catch (error) {
            console.warn('⚠️  Cleanup warning:', error.message);
        }
    }

    async test(testName, testFunction) {
        try {
            console.log(`  🧪 ${testName}...`);
            const result = await testFunction();
            console.log(`  ✅ ${testName} - PASSED`);
            this.testResults.passed++;
            return result;
        } catch (error) {
            console.log(`  ❌ ${testName} - FAILED: ${error.message}`);
            this.testResults.failed++;
            this.testResults.errors.push(`${testName}: ${error.message}`);
            throw error;
        }
    }

    async makeRequest(method, path, body = null, token = null) {
        return new Promise((resolve, reject) => {
            const url = new URL(this.baseUrl + path);
            const isHttps = url.protocol === 'https:';
            const client = isHttps ? https : http;
            
            const options = {
                hostname: url.hostname,
                port: url.port || (isHttps ? 443 : 80),
                path: url.pathname + url.search,
                method: method,
                headers: {
                    'Content-Type': 'application/json'
                }
            };

            if (token) {
                options.headers['Authorization'] = `Bearer ${token}`;
            }

            const req = client.request(options, (res) => {
                let data = '';
                
                res.on('data', (chunk) => {
                    data += chunk;
                });
                
                res.on('end', () => {
                    try {
                        const response = JSON.parse(data);
                        
                        if (res.statusCode >= 200 && res.statusCode < 300) {
                            resolve(response);
                        } else {
                            reject(new Error(`HTTP ${res.statusCode}: ${response.message || response.error || data}`));
                        }
                    } catch (parseError) {
                        reject(new Error(`Failed to parse response: ${data}`));
                    }
                });
            });

            req.on('error', (error) => {
                reject(new Error(`Request failed: ${error.message}`));
            });

            if (body && (method === 'POST' || method === 'PUT')) {
                req.write(JSON.stringify(body));
            }

            req.end();
        });
    }

    printResults() {
        console.log('\n📊 Test Results Summary');
        console.log('========================');
        console.log(`✅ Passed: ${this.testResults.passed}`);
        console.log(`❌ Failed: ${this.testResults.failed}`);
        console.log(`📈 Success Rate: ${((this.testResults.passed / (this.testResults.passed + this.testResults.failed)) * 100).toFixed(1)}%`);
        
        if (this.testResults.errors.length > 0) {
            console.log('\n❌ Failed Tests:');
            this.testResults.errors.forEach((error, index) => {
                console.log(`  ${index + 1}. ${error}`);
            });
        }
        
        console.log('\n🏁 Test suite completed');
    }
}

// Example usage patterns for different scenarios
class APIUsageExamples {
    constructor(baseUrl = 'http://localhost:8080/api-proxy') {
        this.baseUrl = baseUrl;
        this.authToken = null;
    }

    async demonstrateUsagePatterns() {
        console.log('\n📚 API Usage Examples\n');
        
        // Example 1: Creating a complete doctor profile
        console.log('Example 1: Creating a complete doctor profile');
        console.log('==============================================');
        
        const completeDoctor = {
            // Step 1: Create basic information
            basicInfo: {
                name: 'Dr. Sarah Johnson',
                title: 'Cardiologist',
                location: 'Boston, MA',
                rating: 4.8,
                yearsExperience: 15,
                imagePath: 'public/images/dr-sarah-johnson.png'
            },
            
            // Step 2: Create profile
            profile: {
                educationalQualification: 'MD Harvard Medical School, Cardiology Fellowship Johns Hopkins',
                specialties: ['cardiology', 'interventional cardiology', 'heart failure'],
                bio: 'Dr. Johnson is a board-certified cardiologist with 15 years of experience...',
                profileImagePath: 'public/images/dr-sarah-johnson-profile.png'
            },
            
            // Step 3: Create services
            services: [
                {
                    type: 'video',
                    pricePerHour: 25000,
                    displayName: 'Video Consultation',
                    description: 'Comprehensive cardiac consultation via video',
                    duration: 60
                },
                {
                    type: 'in-person',
                    pricePerHour: 30000,
                    displayName: 'In-Person Consultation',
                    description: 'Complete cardiac examination and consultation',
                    duration: 90
                }
            ],
            
            // Step 4: Create availability
            availability: {
                availableDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday'],
                workStartTime: '08:00 AM',
                workEndTime: '04:00 PM',
                timezone: 'America/New_York'
            }
        };
        
        console.log('Complete doctor data structure:');
        console.log(JSON.stringify(completeDoctor, null, 2));
        
        // Example 2: Querying patterns
        console.log('\n\nExample 2: Common query patterns');
        console.log('=================================');
        
        const queryExamples = [
            {
                description: 'Find cardiologists in Boston with high ratings',
                endpoint: '/doctors/search?specialty=cardiology&location=Boston&minRating=4.5'
            },
            {
                description: 'Get available video consultation slots for next week',
                endpoint: '/doctors/availability/doc_123/slots?startDate=2024-02-01&endDate=2024-02-07&serviceType=video'
            },
            {
                description: 'Find doctors with affordable chat consultations',
                endpoint: '/doctors/search?serviceType=chat&maxPrice=10000'
            },
            {
                description: 'Get complete profile for backward compatibility',
                endpoint: '/doctors/doc_123/complete'
            }
        ];
        
        queryExamples.forEach((example, index) => {
            console.log(`${index + 1}. ${example.description}`);
            console.log(`   GET ${example.endpoint}\n`);
        });
        
        // Example 3: Error handling patterns
        console.log('Example 3: Error handling patterns');
        console.log('===================================');
        
        const errorHandlingExample = `
// Robust error handling for normalized API calls
async function createDoctorWithErrorHandling(doctorData) {
    try {
        // Step 1: Create basic info (required first)
        const basicResponse = await api.post('/doctors/basic', doctorData.basicInfo);
        const doctorId = basicResponse.doctorId;
        
        // Step 2: Create profile (depends on basic info)
        try {
            await api.post('/doctors/profile', {
                doctorId,
                ...doctorData.profile
            });
        } catch (profileError) {
            // Rollback: Delete basic info if profile creation fails
            await api.delete(\`/doctors/basic/\${doctorId}\`);
            throw new Error(\`Profile creation failed: \${profileError.message}\`);
        }
        
        // Step 3: Create services (optional, can be added later)
        for (const service of doctorData.services) {
            try {
                await api.post('/doctors/services', {
                    doctorId,
                    ...service
                });
            } catch (serviceError) {
                console.warn(\`Service creation failed: \${serviceError.message}\`);
                // Continue with other services
            }
        }
        
        // Step 4: Create availability (optional)
        try {
            await api.post('/doctors/availability', {
                doctorId,
                ...doctorData.availability
            });
        } catch (availabilityError) {
            console.warn(\`Availability creation failed: \${availabilityError.message}\`);
            // Availability can be added later
        }
        
        return { doctorId, message: 'Doctor created successfully' };
        
    } catch (error) {
        throw new Error(\`Doctor creation failed: \${error.message}\`);
    }
}`;
        
        console.log(errorHandlingExample);
    }
}

// Run tests if called directly
if (require.main === module) {
    const tester = new NormalizedAPITester();
    
    // Check for command line arguments
    const args = process.argv.slice(2);
    
    if (args.includes('--examples')) {
        const examples = new APIUsageExamples();
        examples.demonstrateUsagePatterns();
    } else {
        tester.runAllTests().catch(error => {
            console.error('Test suite failed:', error);
            process.exit(1);
        });
    }
}

module.exports = { NormalizedAPITester, APIUsageExamples };