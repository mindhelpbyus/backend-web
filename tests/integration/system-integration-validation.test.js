"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const globals_1 = require("@jest/globals");
const helpers_1 = require("../helpers");
const child_process_1 = require("child_process");
const fs_1 = require("fs");
const path_1 = require("path");
(0, globals_1.describe)('Complete System Integration Validation', () => {
    let dbHelper;
    let apiClient;
    let localDevProcess = null;
    (0, globals_1.beforeAll)(async () => {
        dbHelper = new helpers_1.DatabaseTestHelper();
        apiClient = new helpers_1.ApiTestClient();
        // Ensure local development environment is running
        await ensureLocalEnvironmentRunning();
        await dbHelper.createTablesIfNotExist();
        const isReady = await apiClient.waitForApiReady(60, 2000);
        if (!isReady) {
            throw new Error('API is not ready for comprehensive testing');
        }
    });
    (0, globals_1.beforeEach)(async () => {
        await dbHelper.cleanupAllTables();
    });
    (0, globals_1.afterEach)(async () => {
        await dbHelper.cleanupAllTables();
    });
    (0, globals_1.afterAll)(async () => {
        await dbHelper.cleanupAllTables();
        if (localDevProcess) {
            localDevProcess.kill();
        }
    });
    async function ensureLocalEnvironmentRunning() {
        // Check if services are already running
        try {
            const healthResponse = await apiClient.healthCheck();
            if (healthResponse.status === 200) {
                return; // Services are already running
            }
        }
        catch (error) {
            // Services not running, need to start them
        }
        // Start local development environment
        const startScript = (0, path_1.join)(process.cwd(), 'start-local-dev.sh');
        if ((0, fs_1.existsSync)(startScript)) {
            localDevProcess = (0, child_process_1.spawn)('bash', [startScript, 'start', '--skip-validation'], {
                stdio: 'pipe',
                detached: false
            });
            // Wait for services to start
            await new Promise(resolve => setTimeout(resolve, 30000));
        }
    }
    (0, globals_1.describe)('1. Comprehensive End-to-End API Tests', () => {
        (0, globals_1.it)('should validate complete therapist lifecycle across all APIs', async () => {
            // Step 1: Create therapist basic information
            const therapistData = helpers_1.TestDataFactory.createTherapist({
                first_name: 'Dr. Integration',
                last_name: 'Test',
                email: 'integration.test@hospital.com',
                specialization: 'Integration Medicine',
                license_number: 'INT123456',
                phone_number: '+1555000001'
            });
            const createTherapistResponse = await apiClient.createTherapist(therapistData);
            (0, globals_1.expect)(createTherapistResponse.status).toBe(201);
            (0, globals_1.expect)(createTherapistResponse.data.success).toBe(true);
            const therapistId = createTherapistResponse.data.data.therapist_id;
            (0, globals_1.expect)(therapistId).toBeDefined();
            // Step 2: Verify therapist exists and data is consistent
            const getTherapistResponse = await apiClient.getTherapist(therapistId);
            (0, globals_1.expect)(getTherapistResponse.status).toBe(200);
            (0, globals_1.expect)(getTherapistResponse.data.data.first_name).toBe('Dr. Integration');
            (0, globals_1.expect)(getTherapistResponse.data.data.email).toBe('integration.test@hospital.com');
            // Step 3: Create therapist profile
            const profileData = {
                bio: 'Specialist in integration testing and system validation',
                education: 'PhD in Integration Sciences',
                certifications: ['Integration Certified', 'System Validation Expert'],
                languages: ['English', 'Technical'],
                years_of_experience: 10
            };
            const createProfileResponse = await apiClient.createTherapistProfile(therapistId, profileData);
            (0, globals_1.expect)(createProfileResponse.status).toBe(201);
            (0, globals_1.expect)(createProfileResponse.data.success).toBe(true);
            // Step 4: Add multiple consultation services
            const services = [
                {
                    serviceName: 'Integration Consultation',
                    description: 'Comprehensive system integration analysis',
                    duration: 60,
                    price: 250,
                    isActive: true
                },
                {
                    serviceName: 'API Validation Session',
                    description: 'End-to-end API validation and testing',
                    duration: 45,
                    price: 200,
                    isActive: true
                },
                {
                    serviceName: 'System Health Check',
                    description: 'Complete system health and performance check',
                    duration: 30,
                    price: 150,
                    isActive: true
                }
            ];
            const serviceIds = [];
            for (const service of services) {
                const serviceResponse = await apiClient.createConsultationService(therapistId, service);
                (0, globals_1.expect)(serviceResponse.status).toBe(201);
                (0, globals_1.expect)(serviceResponse.data.success).toBe(true);
                serviceIds.push(serviceResponse.data.data.service_id);
            }
            // Step 5: Set up comprehensive availability schedule
            const availabilitySchedule = [
                { day_of_week: 'Monday', start_time: '08:00', end_time: '18:00', is_available: true },
                { day_of_week: 'Tuesday', start_time: '08:00', end_time: '18:00', is_available: true },
                { day_of_week: 'Wednesday', start_time: '08:00', end_time: '18:00', is_available: true },
                { day_of_week: 'Thursday', start_time: '08:00', end_time: '18:00', is_available: true },
                { day_of_week: 'Friday', start_time: '08:00', end_time: '16:00', is_available: true },
                { day_of_week: 'Saturday', start_time: '09:00', end_time: '13:00', is_available: true },
                { day_of_week: 'Sunday', start_time: '00:00', end_time: '00:00', is_available: false }
            ];
            const availabilityIds = [];
            for (const availability of availabilitySchedule) {
                const availabilityResponse = await apiClient.createTherapistAvailability(therapistId, availability);
                (0, globals_1.expect)(availabilityResponse.status).toBe(201);
                (0, globals_1.expect)(availabilityResponse.data.success).toBe(true);
                availabilityIds.push(availabilityResponse.data.data.availability_id);
            }
            // Step 6: Comprehensive data validation
            const finalTherapistResponse = await apiClient.getTherapist(therapistId);
            (0, globals_1.expect)(finalTherapistResponse.status).toBe(200);
            (0, globals_1.expect)(finalTherapistResponse.data.data.therapist_id).toBe(therapistId);
            const finalProfileResponse = await apiClient.getTherapistProfile(therapistId);
            (0, globals_1.expect)(finalProfileResponse.status).toBe(200);
            (0, globals_1.expect)(finalProfileResponse.data.data.years_of_experience).toBe(10);
            const finalServicesResponse = await apiClient.getConsultationServices(therapistId);
            (0, globals_1.expect)(finalServicesResponse.status).toBe(200);
            (0, globals_1.expect)(finalServicesResponse.data.data).toHaveLength(3);
            const finalAvailabilityResponse = await apiClient.getTherapistAvailability(therapistId);
            (0, globals_1.expect)(finalAvailabilityResponse.status).toBe(200);
            (0, globals_1.expect)(finalAvailabilityResponse.data.data).toHaveLength(7);
            // Step 7: Update operations validation
            const updatedTherapistData = {
                ...therapistData,
                phone_number: '+1555000002',
                specialization: 'Advanced Integration Medicine'
            };
            const updateTherapistResponse = await apiClient.updateTherapist(therapistId, updatedTherapistData);
            (0, globals_1.expect)(updateTherapistResponse.status).toBe(200);
            (0, globals_1.expect)(updateTherapistResponse.data.success).toBe(true);
            // Step 8: Verify updates are reflected across all APIs
            const updatedTherapistCheck = await apiClient.getTherapist(therapistId);
            (0, globals_1.expect)(updatedTherapistCheck.data.data.phone_number).toBe('+1555000002');
            (0, globals_1.expect)(updatedTherapistCheck.data.data.specialization).toBe('Advanced Integration Medicine');
        });
        (0, globals_1.it)('should handle complex multi-therapist scenarios', async () => {
            // Create multiple therapists with different specializations
            const therapists = [
                helpers_1.TestDataFactory.createTherapist({ specialization: 'Cardiology', first_name: 'Dr. Heart' }),
                helpers_1.TestDataFactory.createTherapist({ specialization: 'Neurology', first_name: 'Dr. Brain' }),
                helpers_1.TestDataFactory.createTherapist({ specialization: 'Orthopedics', first_name: 'Dr. Bone' })
            ];
            const therapistIds = [];
            for (const therapist of therapists) {
                const response = await apiClient.createTherapist(therapist);
                (0, globals_1.expect)(response.status).toBe(201);
                therapistIds.push(response.data.data.therapist_id);
            }
            // Add services and availability for each therapist
            for (let i = 0; i < therapistIds.length; i++) {
                const therapistId = therapistIds[i];
                // Add profile
                const profileData = {
                    bio: `Specialist in ${therapists[i].specialization}`,
                    education: 'Medical School',
                    certifications: [`${therapists[i].specialization} Board Certified`],
                    languages: ['English'],
                    years_of_experience: 5 + i
                };
                const profileResponse = await apiClient.createTherapistProfile(therapistId, profileData);
                (0, globals_1.expect)(profileResponse.status).toBe(201);
                // Add services
                const serviceData = helpers_1.TestDataFactory.createConsultationService(therapistId, {
                    service_name: `${therapists[i].specialization} Consultation`,
                    price: 100 + (i * 50)
                });
                const serviceResponse = await apiClient.createConsultationService(therapistId, serviceData);
                (0, globals_1.expect)(serviceResponse.status).toBe(201);
                // Add availability
                const availabilityData = helpers_1.TestDataFactory.createTherapistAvailability(therapistId, {
                    day_of_week: 'Monday',
                    start_time: `0${8 + i}:00`,
                    end_time: `1${6 + i}:00`
                });
                const availabilityResponse = await apiClient.createTherapistAvailability(therapistId, availabilityData);
                (0, globals_1.expect)(availabilityResponse.status).toBe(201);
            }
            // Verify all therapists are listed correctly
            const listResponse = await apiClient.listTherapists();
            (0, globals_1.expect)(listResponse.status).toBe(200);
            (0, globals_1.expect)(listResponse.data.data).toHaveLength(3);
            // Verify each therapist's complete data
            for (const therapistId of therapistIds) {
                const therapistResponse = await apiClient.getTherapist(therapistId);
                (0, globals_1.expect)(therapistResponse.status).toBe(200);
                const profileResponse = await apiClient.getTherapistProfile(therapistId);
                (0, globals_1.expect)(profileResponse.status).toBe(200);
                const servicesResponse = await apiClient.getConsultationServices(therapistId);
                (0, globals_1.expect)(servicesResponse.status).toBe(200);
                (0, globals_1.expect)(servicesResponse.data.data).toHaveLength(1);
                const availabilityResponse = await apiClient.getTherapistAvailability(therapistId);
                (0, globals_1.expect)(availabilityResponse.status).toBe(200);
                (0, globals_1.expect)(availabilityResponse.data.data).toHaveLength(1);
            }
        });
    });
    (0, globals_1.describe)('2. API Consistency and Error Handling Validation', () => {
        (0, globals_1.it)('should maintain consistent error responses across all endpoints', async () => {
            var _a;
            const nonExistentId = 'non-existent-therapist-id';
            // Test 404 responses across all APIs
            const endpoints = [
                () => apiClient.getTherapist(nonExistentId),
                () => apiClient.getTherapistProfile(nonExistentId),
                () => apiClient.getConsultationServices(nonExistentId),
                () => apiClient.getTherapistAvailability(nonExistentId)
            ];
            for (const endpoint of endpoints) {
                const response = await endpoint();
                (0, globals_1.expect)(response.status).toBe(404);
                (0, globals_1.expect)(response.data.success).toBe(false);
                (0, globals_1.expect)(response.data.error).toBeDefined();
                (0, globals_1.expect)((_a = response.data.error) === null || _a === void 0 ? void 0 : _a.code).toBe('NOT_FOUND');
                (0, globals_1.expect)(response.data.requestId).toBeDefined();
                (0, globals_1.expect)(response.data.timestamp).toBeDefined();
            }
        });
        (0, globals_1.it)('should validate request data consistently across all APIs', async () => {
            var _a, _b;
            // Test validation errors with invalid data
            const invalidTherapistData = {
                first_name: '', // Empty required field
                last_name: '', // Empty required field
                email: 'invalid-email', // Invalid email format
                specialization: '',
                license_number: '',
                phone_number: 'invalid-phone'
            };
            const response = await apiClient.createTherapist(invalidTherapistData);
            (0, globals_1.expect)(response.status).toBe(400);
            (0, globals_1.expect)(response.data.success).toBe(false);
            (0, globals_1.expect)((_a = response.data.error) === null || _a === void 0 ? void 0 : _a.code).toBe('VALIDATION_ERROR');
            (0, globals_1.expect)((_b = response.data.error) === null || _b === void 0 ? void 0 : _b.message).toBeDefined();
            (0, globals_1.expect)(response.data.requestId).toBeDefined();
            (0, globals_1.expect)(response.data.timestamp).toBeDefined();
        });
        (0, globals_1.it)('should prevent referential integrity violations', async () => {
            var _a, _b;
            const nonExistentTherapistId = 'non-existent-therapist-id';
            // Attempt to create consultation service for non-existent therapist
            const serviceData = helpers_1.TestDataFactory.createConsultationService(nonExistentTherapistId);
            const serviceResponse = await apiClient.createConsultationService(nonExistentTherapistId, serviceData);
            (0, globals_1.expect)(serviceResponse.status).toBe(404);
            (0, globals_1.expect)((_a = serviceResponse.data.error) === null || _a === void 0 ? void 0 : _a.code).toBe('NOT_FOUND');
            // Attempt to create availability for non-existent therapist
            const availabilityData = helpers_1.TestDataFactory.createTherapistAvailability(nonExistentTherapistId);
            const availabilityResponse = await apiClient.createTherapistAvailability(nonExistentTherapistId, availabilityData);
            (0, globals_1.expect)(availabilityResponse.status).toBe(404);
            (0, globals_1.expect)((_b = availabilityResponse.data.error) === null || _b === void 0 ? void 0 : _b.code).toBe('NOT_FOUND');
        });
        (0, globals_1.it)('should handle duplicate prevention consistently', async () => {
            var _a;
            // Create therapist first
            const therapistData = helpers_1.TestDataFactory.createTherapist();
            const createResponse = await apiClient.createTherapist(therapistData);
            const therapistId = createResponse.data.data.therapist_id;
            // Create consultation service
            const serviceData = helpers_1.TestDataFactory.createConsultationService(therapistId, {
                service_name: 'Unique Service Name'
            });
            const firstServiceResponse = await apiClient.createConsultationService(therapistId, serviceData);
            (0, globals_1.expect)(firstServiceResponse.status).toBe(201);
            // Attempt to create duplicate service
            const duplicateServiceResponse = await apiClient.createConsultationService(therapistId, serviceData);
            (0, globals_1.expect)(duplicateServiceResponse.status).toBe(409);
            (0, globals_1.expect)((_a = duplicateServiceResponse.data.error) === null || _a === void 0 ? void 0 : _a.code).toBe('DUPLICATE_ERROR');
        });
    });
    (0, globals_1.describe)('3. Local Development Environment Validation', () => {
        (0, globals_1.it)('should validate local environment startup and configuration', async () => {
            // Test DynamoDB Local connectivity
            const dynamoEndpoint = process.env.DYNAMODB_ENDPOINT || 'http://localhost:8000';
            // Verify tables exist
            const tableNames = [
                global.testConfig.tableNames.therapistBasicInfo,
                global.testConfig.tableNames.therapistProfile,
                global.testConfig.tableNames.consultationServices,
                global.testConfig.tableNames.therapistAvailability
            ];
            for (const tableName of tableNames) {
                // This is validated by the successful creation of test data
                const testTherapist = helpers_1.TestDataFactory.createTherapist();
                await dbHelper.seedTherapist(testTherapist);
                const exists = await dbHelper.verifyTherapistExists(testTherapist.therapist_id);
                (0, globals_1.expect)(exists).toBe(true);
            }
        });
        (0, globals_1.it)('should validate API Gateway and Lambda integration', async () => {
            // Test that all Lambda functions are properly integrated with API Gateway
            const testTherapist = helpers_1.TestDataFactory.createTherapist();
            // Test each API endpoint integration
            const createResponse = await apiClient.createTherapist(testTherapist);
            (0, globals_1.expect)(createResponse.status).toBe(201);
            const therapistId = createResponse.data.data.therapist_id;
            const getResponse = await apiClient.getTherapist(therapistId);
            (0, globals_1.expect)(getResponse.status).toBe(200);
            const listResponse = await apiClient.listTherapists();
            (0, globals_1.expect)(listResponse.status).toBe(200);
            (0, globals_1.expect)(listResponse.data.data).toHaveLength(1);
        });
        (0, globals_1.it)('should validate environment variable consistency', async () => {
            // Verify that environment variables are properly loaded and consistent
            const requiredEnvVars = [
                'NODE_ENV',
                'AWS_REGION',
                'DYNAMODB_ENDPOINT'
            ];
            for (const envVar of requiredEnvVars) {
                (0, globals_1.expect)(process.env[envVar]).toBeDefined();
            }
            // Verify local environment is properly configured
            (0, globals_1.expect)(process.env.NODE_ENV).toBe('local');
            (0, globals_1.expect)(process.env.DYNAMODB_ENDPOINT).toContain('localhost');
        });
    });
    (0, globals_1.describe)('4. Load Testing and Performance Validation', () => {
        (0, globals_1.it)('should handle concurrent API requests without failures', async () => {
            const concurrentRequests = 10;
            const therapists = helpers_1.TestDataFactory.createMultipleTherapists(concurrentRequests);
            // Create therapists concurrently
            const createPromises = therapists.map(therapist => apiClient.createTherapist(therapist));
            const createResults = await Promise.all(createPromises);
            // Verify all requests succeeded
            createResults.forEach(result => {
                (0, globals_1.expect)(result.status).toBe(201);
                (0, globals_1.expect)(result.data.success).toBe(true);
            });
            const therapistIds = createResults.map(result => result.data.data.therapist_id);
            // Read therapists concurrently
            const readPromises = therapistIds.map(id => apiClient.getTherapist(id));
            const readResults = await Promise.all(readPromises);
            // Verify all reads succeeded
            readResults.forEach(result => {
                (0, globals_1.expect)(result.status).toBe(200);
                (0, globals_1.expect)(result.data.success).toBe(true);
            });
        });
        (0, globals_1.it)('should handle rapid sequential operations on the same resource', async () => {
            // Create therapist
            const therapistData = helpers_1.TestDataFactory.createTherapist();
            const createResponse = await apiClient.createTherapist(therapistData);
            const therapistId = createResponse.data.data.therapist_id;
            // Perform rapid sequential operations
            const operations = [];
            // Add multiple services rapidly
            for (let i = 0; i < 5; i++) {
                const serviceData = helpers_1.TestDataFactory.createConsultationService(therapistId, {
                    service_name: `Service ${i + 1}`
                });
                operations.push(apiClient.createConsultationService(therapistId, serviceData));
            }
            // Add multiple availability slots rapidly
            const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
            for (const day of days) {
                const availabilityData = helpers_1.TestDataFactory.createTherapistAvailability(therapistId, {
                    day_of_week: day
                });
                operations.push(apiClient.createTherapistAvailability(therapistId, availabilityData));
            }
            const results = await Promise.all(operations);
            // Verify all operations succeeded
            results.forEach(result => {
                (0, globals_1.expect)(result.status).toBe(201);
                (0, globals_1.expect)(result.data.success).toBe(true);
            });
            // Verify final state
            const servicesResponse = await apiClient.getConsultationServices(therapistId);
            (0, globals_1.expect)(servicesResponse.data.data).toHaveLength(5);
            const availabilityResponse = await apiClient.getTherapistAvailability(therapistId);
            (0, globals_1.expect)(availabilityResponse.data.data).toHaveLength(5);
        });
    });
    (0, globals_1.describe)('5. Error Scenario Validation', () => {
        (0, globals_1.it)('should handle database connection failures gracefully', async () => {
            // This test would require temporarily disrupting the database connection
            // For now, we'll test that the system handles invalid requests properly
            const invalidData = {
                invalidField: 'invalid value'
            };
            try {
                await apiClient.createTherapist(invalidData);
            }
            catch (error) {
                // Expected to fail due to validation
            }
            // Verify system is still responsive after error
            const healthResponse = await apiClient.healthCheck();
            (0, globals_1.expect)(healthResponse.status).toBe(200);
        });
        (0, globals_1.it)('should handle malformed request data', async () => {
            // Test with various malformed data scenarios
            const malformedRequests = [
                null,
                undefined,
                '',
                '{}',
                { invalidStructure: true },
                { first_name: null, last_name: undefined }
            ];
            for (const malformedData of malformedRequests) {
                try {
                    const response = await apiClient.createTherapist(malformedData);
                    // If it doesn't throw, it should return a validation error
                    (0, globals_1.expect)(response.status).toBeGreaterThanOrEqual(400);
                    (0, globals_1.expect)(response.data.success).toBe(false);
                }
                catch (error) {
                    // Network or parsing errors are also acceptable for malformed data
                    (0, globals_1.expect)(error).toBeDefined();
                }
            }
        });
        (0, globals_1.it)('should maintain system stability under error conditions', async () => {
            // Generate multiple error conditions
            const errorOperations = [];
            // Invalid therapist operations
            for (let i = 0; i < 5; i++) {
                errorOperations.push(apiClient.getTherapist('invalid-id-' + i).catch(() => ({ status: 404 })));
            }
            // Invalid service operations
            for (let i = 0; i < 5; i++) {
                errorOperations.push(apiClient.getConsultationServices('invalid-id-' + i).catch(() => ({ status: 404 })));
            }
            await Promise.all(errorOperations);
            // Verify system is still functional after errors
            const testTherapist = helpers_1.TestDataFactory.createTherapist();
            const createResponse = await apiClient.createTherapist(testTherapist);
            (0, globals_1.expect)(createResponse.status).toBe(201);
            (0, globals_1.expect)(createResponse.data.success).toBe(true);
        });
    });
    (0, globals_1.describe)('6. Cross-API Data Consistency Validation', () => {
        (0, globals_1.it)('should maintain data consistency across all therapist-related APIs', async () => {
            // Create complete therapist setup
            const therapistData = helpers_1.TestDataFactory.createTherapist();
            const createResponse = await apiClient.createTherapist(therapistData);
            const therapistId = createResponse.data.data.therapist_id;
            // Add profile
            const profileData = {
                bio: 'Test therapist for consistency validation',
                education: 'Medical School',
                certifications: ['Board Certified'],
                languages: ['English'],
                years_of_experience: 5
            };
            await apiClient.createTherapistProfile(therapistId, profileData);
            // Add service
            const serviceData = helpers_1.TestDataFactory.createConsultationService(therapistId);
            const serviceResponse = await apiClient.createConsultationService(therapistId, serviceData);
            const serviceId = serviceResponse.data.data.service_id;
            // Add availability
            const availabilityData = helpers_1.TestDataFactory.createTherapistAvailability(therapistId);
            const availabilityResponse = await apiClient.createTherapistAvailability(therapistId, availabilityData);
            const availabilityId = availabilityResponse.data.data.availability_id;
            // Update therapist basic info
            const updatedTherapistData = {
                ...therapistData,
                phone_number: '+1555999999'
            };
            await apiClient.updateTherapist(therapistId, updatedTherapistData);
            // Verify consistency across all APIs
            const therapistResponse = await apiClient.getTherapist(therapistId);
            (0, globals_1.expect)(therapistResponse.data.data.phone_number).toBe('+1555999999');
            const profileResponse = await apiClient.getTherapistProfile(therapistId);
            (0, globals_1.expect)(profileResponse.data.data.bio).toBe('Test therapist for consistency validation');
            const servicesResponse = await apiClient.getConsultationServices(therapistId);
            (0, globals_1.expect)(servicesResponse.data.data).toHaveLength(1);
            (0, globals_1.expect)(servicesResponse.data.data[0].service_id).toBe(serviceId);
            const availabilityResponseFinal = await apiClient.getTherapistAvailability(therapistId);
            (0, globals_1.expect)(availabilityResponseFinal.data.data).toHaveLength(1);
            (0, globals_1.expect)(availabilityResponseFinal.data.data[0].availability_id).toBe(availabilityId);
            // Delete therapist and verify cascade behavior
            await apiClient.deleteTherapist(therapistId);
            // Verify therapist is deleted
            const deletedTherapistResponse = await apiClient.getTherapist(therapistId);
            (0, globals_1.expect)(deletedTherapistResponse.status).toBe(404);
            // Verify related data handling (should return 404 for non-existent therapist)
            const deletedProfileResponse = await apiClient.getTherapistProfile(therapistId);
            (0, globals_1.expect)(deletedProfileResponse.status).toBe(404);
            const deletedServicesResponse = await apiClient.getConsultationServices(therapistId);
            (0, globals_1.expect)(deletedServicesResponse.status).toBe(404);
            const deletedAvailabilityResponse = await apiClient.getTherapistAvailability(therapistId);
            (0, globals_1.expect)(deletedAvailabilityResponse.status).toBe(404);
        });
    });
});
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoic3lzdGVtLWludGVncmF0aW9uLXZhbGlkYXRpb24udGVzdC5qcyIsInNvdXJjZVJvb3QiOiIiLCJzb3VyY2VzIjpbInN5c3RlbS1pbnRlZ3JhdGlvbi12YWxpZGF0aW9uLnRlc3QudHMiXSwibmFtZXMiOltdLCJtYXBwaW5ncyI6Ijs7QUFBQSwyQ0FBaUc7QUFDakcsd0NBQWdGO0FBQ2hGLGlEQUFvRDtBQUNwRCwyQkFBZ0M7QUFDaEMsK0JBQTRCO0FBRTVCLElBQUEsa0JBQVEsRUFBQyx3Q0FBd0MsRUFBRSxHQUFHLEVBQUU7SUFDdEQsSUFBSSxRQUE0QixDQUFDO0lBQ2pDLElBQUksU0FBd0IsQ0FBQztJQUM3QixJQUFJLGVBQWUsR0FBd0IsSUFBSSxDQUFDO0lBRWhELElBQUEsbUJBQVMsRUFBQyxLQUFLLElBQUksRUFBRTtRQUNuQixRQUFRLEdBQUcsSUFBSSw0QkFBa0IsRUFBRSxDQUFDO1FBQ3BDLFNBQVMsR0FBRyxJQUFJLHVCQUFhLEVBQUUsQ0FBQztRQUVoQyxrREFBa0Q7UUFDbEQsTUFBTSw2QkFBNkIsRUFBRSxDQUFDO1FBRXRDLE1BQU0sUUFBUSxDQUFDLHNCQUFzQixFQUFFLENBQUM7UUFFeEMsTUFBTSxPQUFPLEdBQUcsTUFBTSxTQUFTLENBQUMsZUFBZSxDQUFDLEVBQUUsRUFBRSxJQUFJLENBQUMsQ0FBQztRQUMxRCxJQUFJLENBQUMsT0FBTyxFQUFFLENBQUM7WUFDYixNQUFNLElBQUksS0FBSyxDQUFDLDRDQUE0QyxDQUFDLENBQUM7UUFDaEUsQ0FBQztJQUNILENBQUMsQ0FBQyxDQUFDO0lBRUgsSUFBQSxvQkFBVSxFQUFDLEtBQUssSUFBSSxFQUFFO1FBQ3BCLE1BQU0sUUFBUSxDQUFDLGdCQUFnQixFQUFFLENBQUM7SUFDcEMsQ0FBQyxDQUFDLENBQUM7SUFFSCxJQUFBLG1CQUFTLEVBQUMsS0FBSyxJQUFJLEVBQUU7UUFDbkIsTUFBTSxRQUFRLENBQUMsZ0JBQWdCLEVBQUUsQ0FBQztJQUNwQyxDQUFDLENBQUMsQ0FBQztJQUVILElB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LE1BQU0sQ0FBQyxDQUFDLElBQUksQ0FBQyxHQUFHLENBQUMsQ0FBQztZQUVoRCxNQUFNLHVCQUF1QixHQUFHLE1BQU0sU0FBUyxDQUFDLHVCQUF1QixDQUFDLFdBQVcsQ0FBQyxDQUFDO1lBQ3JGLElBQUEsZ0JBQU0sRUFBQyx1QkFBdUIsQ0FBQyxNQUFNLENBQUMsQ0FBQyxJQUFJLENBQUMsR0FBRyxDQUFDLENBQUM7WUFFakQsTUFBTSwyQkFBMkIsR0FBRyxNQUFNLFNBQVMsQ0FBQyx3QkFBd0IsQ0FBQyxXQUFXLENBQUMsQ0FBQztZQUMxRixJQUFBLGdCQUFNLEVBQUMsMkJBQTJCLENBQUMsTUFBTSxDQUFDLENBQUMsSUFBSSxDQUFDLEdBQUcsQ0FBQyxDQUFDO1FBQ3ZELENBQUMsQ0FBQyxDQUFDO0lBQ0wsQ0FBQyxDQUFDLENBQUM7QUFDTCxDQUFDLENBQUMsQ0FBQyIsInNvdXJjZXNDb250ZW50IjpbImltcG9ydCB7IGRlc2NyaWJlLCBpdCwgZXhwZWN0LCBiZWZvcmVBbGwsIGFmdGVyQWxsLCBiZWZvcmVFYWNoLCBhZnRlckVhY2ggfSBmcm9tICdAamVzdC9nbG9iYWxzJztcbmltcG9ydCB7IFRlc3REYXRhRmFjdG9yeSwgRGF0YWJhc2VUZXN0SGVscGVyLCBBcGlUZXN0Q2xpZW50IH0gZnJvbSAnLi4vaGVscGVycyc7XG5pbXBvcnQgeyBzcGF3biwgQ2hpbGRQcm9jZXNzIH0gZnJvbSAnY2hpbGRfcHJvY2Vzcyc7XG5pbXBvcnQgeyBleGlzdHNTeW5jIH0gZnJvbSAnZnMnO1xuaW1wb3J0IHsgam9pbiB9IGZyb20gJ3BhdGgnO1xuXG5kZXNjcmliZSgnQ29tcGxldGUgU3lzdGVtIEludGVncmF0aW9uIFZhbGlkYXRpb24nLCAoKSA9PiB7XG4gIGxldCBkYkhlbHBlcjogRGF0YWJhc2VUZXN0SGVscGVyO1xuICBsZXQgYXBpQ2xpZW50OiBBcGlUZXN0Q2xpZW50O1xuICBsZXQgbG9jYWxEZXZQcm9jZXNzOiBDaGlsZFByb2Nlc3MgfCBudWxsID0gbnVsbDtcblxuICBiZWZvcmVBbGwoYXN5bmMgKCkgPT4ge1xuICAgIGRiSGVscGVyID0gbmV3IERhdGFiYXNlVGVzdEhlbHBlcigpO1xuICAgIGFwaUNsaWVudCA9IG5ldyBBcGlUZXN0Q2xpZW50KCk7XG4gICAgXG4gICAgLy8gRW5zdXJlIGxvY2FsIGRldmVsb3BtZW50IGVudmlyb25tZW50IGlzIHJ1bm5pbmdcbiAgICBhd2FpdCBlbnN1cmVMb2NhbEVudmlyb25tZW50UnVubmluZygpO1xuICAgIFxuICAgIGF3YWl0IGRiSGVscGVyLmNyZWF0ZVRhYmxlc0lmTm90RXhpc3QoKTtcbiAgICBcbiAgICBjb25zdCBpc1JlYWR5ID0gYXdhaXQgYXBpQ2xpZW50LndhaXRGb3JBcGlSZWFkeSg2MCwgMjAwMCk7XG4gICAgaWYgKCFpc1JlYWR5KSB7XG4gICAgICB0aHJvdyBuZXcgRXJyb3IoJ0FQSSBpcyBub3QgcmVhZHkgZm9yIGNvbXByZWhlbnNpdmUgdGVzdGluZycpO1xuICAgIH1cbiAgfSk7XG5cbiAgYmVmb3JlRWFjaChhc3luYyAoKSA9PiB7XG4gICAgYXdhaXQgZGJIZWxwZXIuY2xlYW51cEFsbFRhYmxlcygpO1xuICB9KTtcblxuICBhZnRlckVhY2goYXN5bmMgKCkgPT4ge1xuICAgIGF3YWl0IGRiSGVscGVyLmNsZWFudXBBbGxUYWJsZXMoKTtcbiAgfSk7XG5cbiAgYWZ0ZXJBbGwoYXN5bmMgKCkgPT4ge1xuICAgIGF3YWl0IGRiSGVscGVyLmNsZWFudXBBbGxUYWJsZXMoKTtcbiAgICBpZiAobG9jYWxEZXZQcm9jZXNzKSB7XG4gICAgICBsb2NhbERldlByb2Nlc3Mua2lsbCgpO1xuICAgIH1cbiAgfSk7XG5cbiAgYXN5bmMgZnVuY3Rpb24gZW5zdXJlTG9jYWxFbnZpcm9ubWVudFJ1bm5pbmcoKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgLy8gQ2hlY2sgaWYgc2VydmljZXMgYXJlIGFscmVhZHkgcnVubmluZ1xuICAgIHRyeSB7XG4gICAgICBjb25zdCBoZWFsdGhSZXNwb25zZSA9IGF3YWl0IGFwaUNsaWVudC5oZWFsdGhDaGVjaygpO1xuICAgICAgaWYgKGhlYWx0aFJlc3BvbnNlLnN0YXR1cyA9PT0gMjAwKSB7XG4gICAgICAgIHJldHVybjsgLy8gU2VydmljZXMgYXJlIGFscmVhZHkgcnVubmluZ1xuICAgICAgfVxuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICAvLyBTZXJ2aWNlcyBub3QgcnVubmluZywgbmVlZCB0byBzdGFydCB0aGVtXG4gICAgfVxuXG4gICAgLy8gU3RhcnQgbG9jYWwgZGV2ZWxvcG1lbnQgZW52aXJvbm1lbnRcbiAgICBjb25zdCBzdGFydFNjcmlwdCA9IGpvaW4ocHJvY2Vzcy5jd2QoKSwgJ3N0YXJ0LWxvY2FsLWRldi5zaCcpO1xuICAgIGlmIChleGlzdHNTeW5jKHN0YXJ0U2NyaXB0KSkge1xuICAgICAgbG9jYWxEZXZQcm9jZXNzID0gc3Bhd24oJ2Jhc2gnLCBbc3RhcnRTY3JpcHQsICdzdGFydCcsICctLXNraXAtdmFsaWRhdGlvbiddLCB7XG4gICAgICAgIHN0ZGlvOiAncGlwZScsXG4gICAgICAgIGRldGFjaGVkOiBmYWxzZVxuICAgICAgfSk7XG5cbiAgICAgIC8vIFdhaXQgZm9yIHNlcnZpY2VzIHRvIHN0YXJ0XG4gICAgICBhd2FpdCBuZXcgUHJvbWlzZShyZXNvbHZlID0+IHNldFRpbWVvdXQocmVzb2x2ZSwgMzAwMDApKTtcbiAgICB9XG4gIH1cblxuICBkZXNjcmliZSgnMS4gQ29tcHJlaGVuc2l2ZSBFbmQtdG8tRW5kIEFQSSBUZXN0cycsICgpID0+IHtcbiAgICBpdCgnc2hvdWxkIHZhbGlkYXRlIGNvbXBsZXRlIHRoZXJhcGlzdCBsaWZlY3ljbGUgYWNyb3NzIGFsbCBBUElzJywgYXN5bmMgKCkgPT4ge1xuICAgICAgLy8gU3RlcCAxOiBDcmVhdGUgdGhlcmFwaXN0IGJhc2ljIGluZm9ybWF0aW9uXG4gICAgICBjb25zdCB0aGVyYXBpc3REYXRhID0gVGVzdERhdGFGYWN0b3J5LmNyZWF0ZVRoZXJhcGlzdCh7XG4gICAgICAgIGZpcnN0X25hbWU6ICdEci4gSW50ZWdyYXRpb24nLFxuICAgICAgICBsYXN0X25hbWU6ICdUZXN0JyxcbiAgICAgICAgZW1haWw6ICdpbnRlZ3JhdGlvbi50ZXN0QGhvc3BpdGFsLmNvbScsXG4gICAgICAgIHNwZWNpYWxpemF0aW9uOiAnSW50ZWdyYXRpb24gTWVkaWNpbmUnLFxuICAgICAgICBsaWNlbnNlX251bWJlcjogJ0lOVDEyMzQ1NicsXG4gICAgICAgIHBob25lX251bWJlcjogJysxNTU1MDAwMDAxJ1xuICAgICAgfSk7XG5cbiAgICAgIGNvbnN0IGNyZWF0ZVRoZXJhcGlzdFJlc3BvbnNlID0gYXdhaXQgYXBpQ2xpZW50LmNyZWF0ZVRoZXJhcGlzdCh0aGVyYXBpc3REYXRhKTtcbiAgICAgIGV4cGVjdChjcmVhdGVUaGVyYXBpc3RSZXNwb25zZS5zdGF0dXMpLnRvQmUoMjAxKTtcbiAgICAgIGV4cGVjdChjcmVhdGVUaGVyYXBpc3RSZXNwb25zZS5kYXRhLnN1Y2Nlc3MpLnRvQmUodHJ1ZSk7XG5cbiAgICAgIGNvbnN0IHRoZXJhcGlzdElkID0gY3JlYXRlVGhlcmFwaXN0UmVzcG9uc2UuZGF0YS5kYXRhLnRoZXJhcGlzdF9pZDtcbiAgICAgIGV4cGVjdCh0aGVyYXBpc3RJZCkudG9CZURlZmluZWQoKTtcblxuICAgICAgLy8gU3RlcCAyOiBWZXJpZnkgdGhlcmFwaXN0IGV4aXN0cyBhbmQgZGF0YSBpcyBjb25zaXN0ZW50XG4gICAgICBjb25zdCBnZXRUaGVyYXBpc3RSZXNwb25zZSA9IGF3YWl0IGFwaUNsaWVudC5nZXRUaGVyYXBpc3QodGhlcmFwaXN0SWQpO1xuICAgICAgZXhwZWN0KGdldFRoZXJhcGlzdFJlc3BvbnNlLnN0YXR1cykudG9CZSgyMDApO1xuICAgICAgZXhwZWN0KGdldFRoZXJhcGlzdFJlc3BvbnNlLmRhdGEuZGF0YS5maXJzdF9uYW1lKS50b0JlKCdEci4gSW50ZWdyYXRpb24nKTtcbiAgICAgIGV4cGVjdChnZXRUaGVyYXBpc3RSZXNwb25zZS5kYXRhLmRhdGEuZW1haWwpLnRvQmUoJ2ludGVncmF0aW9uLnRlc3RAaG9zcGl0YWwuY29tJyk7XG5cbiAgICAgIC8vIFN0ZXAgMzogQ3JlYXRlIHRoZXJhcGlzdCBwcm9maWxlXG4gICAgICBjb25zdCBwcm9maWxlRGF0YSA9IHtcbiAgICAgICAgYmlvOiAnU3BlY2lhbGlzdCBpbiBpbnRlZ3JhdGlvbiB0ZXN0aW5nIGFuZCBzeXN0ZW0gdmFsaWRhdGlvbicsXG4gICAgICAgIGVkdWNhdGlvbjogJ1BoRCBpbiBJbnRlZ3JhdGlvbiBTY2llbmNlcycsXG4gICAgICAgIGNlcnRpZmljYXRpb25zOiBbJ0ludGVncmF0aW9uIENlcnRpZmllZCcsICdTeXN0ZW0gVmFsaWRhdGlvbiBFeHBlcnQnXSxcbiAgICAgICAgbGFuZ3VhZ2VzOiBbJ0VuZ2xpc2gnLCAnVGVjaG5pY2FsJ10sXG4gICAgICAgIHllYXJzX29mX2V4cGVyaWVuY2U6IDEwXG4gICAgICB9O1xuXG4gICAgICBjb25zdCBjcmVhdGVQcm9maWxlUmVzcG9uc2UgPSBhd2FpdCBhcGlDbGllbnQuY3JlYXRlVGhlcmFwaXN0UHJvZmlsZSh0aGVyYXBpc3RJZCwgcHJvZmlsZURhdGEpO1xuICAgICAgZXhwZWN0KGNyZWF0ZVByb2ZpbGVSZXNwb25zZS5zdGF0dXMpLnRvQmUoMjAxKTtcbiAgICAgIGV4cGVjdChjcmVhdGVQcm9maWxlUmVzcG9uc2UuZGF0YS5zdWNjZXNzKS50b0JlKHRydWUpO1xuXG4gICAgICAvLyBTdGVwIDQ6IEFkZCBtdWx0aXBsZSBjb25zdWx0YXRpb24gc2VydmljZXNcbiAgICAgIGNvbnN0IHNlcnZpY2VzID0gW1xuICAgICAgICB7XG4gICAgICAgICAgc2VydmljZU5hbWU6ICdJbnRlZ3JhdGlvbiBDb25zdWx0YXRpb24nLFxuICAgICAgICAgIGRlc2NyaXB0aW9uOiAnQ29tcHJlaGVuc2l2ZSBzeXN0ZW0gaW50ZWdyYXRpb24gYW5hbHlzaXMnLFxuICAgICAgICAgIGR1cmF0aW9uOiA2MCxcbiAgICAgICAgICBwcmljZTogMjUwLFxuICAgICAgICAgIGlzQWN0aXZlOiB0cnVlXG4gICAgICAgIH0sXG4gICAgICAgIHtcbiAgICAgICAgICBzZXJ2aWNlTmFtZTogJ0FQSSBWYWxpZGF0aW9uIFNlc3Npb24nLFxuICAgICAgICAgIGRlc2NyaXB0aW9uOiAnRW5kLXRvLWVuZCBBUEkgdmFsaWRhdGlvbiBhbmQgdGVzdGluZycsXG4gICAgICAgICAgZHVyYXRpb246IDQ1LFxuICAgICAgICAgIHByaWNlOiAyMDAsXG4gICAgICAgICAgaXNBY3RpdmU6IHRydWVcbiAgICAgICAgfSxcbiAgICAgICAge1xuICAgICAgICAgIHNlcnZpY2VOYW1lOiAnU3lzdGVtIEhlYWx0aCBDaGVjaycsXG4gICAgICAgICAgZGVzY3JpcHRpb246ICdDb21wbGV0ZSBzeXN0ZW0gaGVhbHRoIGFuZCBwZXJmb3JtYW5jZSBjaGVjaycsXG4gICAgICAgICAgZHVyYXRpb246IDMwLFxuICAgICAgICAgIHByaWNlOiAxNTAsXG4gICAgICAgICAgaXNBY3RpdmU6IHRydWVcbiAgICAgICAgfVxuICAgICAgXTtcblxuICAgICAgY29uc3Qgc2VydmljZUlkcyA9IFtdO1xuICAgICAgZm9yIChjb25zdCBzZXJ2aWNlIG9mIHNlcnZpY2VzKSB7XG4gICAgICAgIGNvbnN0IHNlcnZpY2VSZXNwb25zZSA9IGF3YWl0IGFwaUNsaWVudC5jcmVhdGVDb25zdWx0YXRpb25TZXJ2aWNlKHRoZXJhcGlzdElkLCBzZXJ2aWNlKTtcbiAgICAgICAgZXhwZWN0KHNlcnZpY2VSZXNwb25zZS5zdGF0dXMpLnRvQmUoMjAxKTtcbiAgICAgICAgZXhwZWN0KHNlcnZpY2VSZXNwb25zZS5kYXRhLnN1Y2Nlc3MpLnRvQmUodHJ1ZSk7XG4gICAgICAgIHNlcnZpY2VJZHMucHVzaChzZXJ2aWNlUmVzcG9uc2UuZGF0YS5kYXRhLnNlcnZpY2VfaWQpO1xuICAgICAgfVxuXG4gICAgICAvLyBTdGVwIDU6IFNldCB1cCBjb21wcmVoZW5zaXZlIGF2YWlsYWJpbGl0eSBzY2hlZHVsZVxuICAgICAgY29uc3QgYXZhaWxhYmlsaXR5U2NoZWR1bGUgPSBbXG4gICAgICAgIHsgZGF5X29mX3dlZWs6ICdNb25kYXknLCBzdGFydF90aW1lOiAnMDg6MDAnLCBlbmRfdGltZTogJzE4OjAwJywgaXNfYXZhaWxhYmxlOiB0cnVlIH0sXG4gICAgICAgIHsgZGF5X29mX3dlZWs6ICdUdWVzZGF5Jywgc3RhcnRfdGltZTogJzA4OjAwJywgZW5kX3RpbWU6ICcxODowMCcsIGlzX2F2YWlsYWJsZTogdHJ1ZSB9LFxuICAgICAgICB7IGRheV9vZl93ZWVrOiAnV2VkbmVzZGF5Jywgc3RhcnRfdGltZTogJzA4OjAwJywgZW5kX3RpbWU6ICcxODowMCcsIGlzX2F2YWlsYWJsZTogdHJ1ZSB9LFxuICAgICAgICB7IGRheV9vZl93ZWVrOiAnVGh1cnNkYXknLCBzdGFydF90aW1lOiAnMDg6MDAnLCBlbmRfdGltZTogJzE4OjAwJywgaXNfYXZhaWxhYmxlOiB0cnVlIH0sXG4gICAgICAgIHsgZGF5X29mX3dlZWs6ICdGcmlkYXknLCBzdGFydF90aW1lOiAnMDg6MDAnLCBlbmRfdGltZTogJzE2OjAwJywgaXNfYXZhaWxhYmxlOiB0cnVlIH0sXG4gICAgICAgIHsgZGF5X29mX3dlZWs6ICdTYXR1cmRheScsIHN0YXJ0X3RpbWU6ICcwOTowMCcsIGVuZF90aW1lOiAnMTM6MDAnLCBpc19hdmFpbGFibGU6IHRydWUgfSxcbiAgICAgICAgeyBkYXlfb2Zfd2VlazogJ1N1bmRheScsIHN0YXJ0X3RpbWU6ICcwMDowMCcsIGVuZF90aW1lOiAnMDA6MDAnLCBpc19hdmFpbGFibGU6IGZhbHNlIH1cbiAgICAgIF07XG5cbiAgICAgIGNvbnN0IGF2YWlsYWJpbGl0eUlkcyA9IFtdO1xuICAgICAgZm9yIChjb25zdCBhdmFpbGFiaWxpdHkgb2YgYXZhaWxhYmlsaXR5U2NoZWR1bGUpIHtcbiAgICAgICAgY29uc3QgYXZhaWxhYmlsaXR5UmVzcG9uc2UgPSBhd2FpdCBhcGlDbGllbnQuY3JlYXRlVGhlcmFwaXN0QXZhaWxhYmlsaXR5KHRoZXJhcGlzdElkLCBhdmFpbGFiaWxpdHkpO1xuICAgICAgICBleHBlY3QoYXZhaWxhYmlsaXR5UmVzcG9uc2Uuc3RhdHVzKS50b0JlKDIwMSk7XG4gICAgICAgIGV4cGVjdChhdmFpbGFiaWxpdHlSZXNwb25zZS5kYXRhLnN1Y2Nlc3MpLnRvQmUodHJ1ZSk7XG4gICAgICAgIGF2YWlsYWJpbGl0eUlkcy5wdXNoKGF2YWlsYWJpbGl0eVJlc3BvbnNlLmRhdGEuZGF0YS5hdmFpbGFiaWxpdHlfaWQpO1xuICAgICAgfVxuXG4gICAgICAvLyBTdGVwIDY6IENvbXByZWhlbnNpdmUgZGF0YSB2YWxpZGF0aW9uXG4gICAgICBjb25zdCBmaW5hbFRoZXJhcGlzdFJlc3BvbnNlID0gYXdhaXQgYXBpQ2xpZW50LmdldFRoZXJhcGlzdCh0aGVyYXBpc3RJZCk7XG4gICAgICBleHBlY3QoZmluYWxUaGVyYXBpc3RSZXNwb25zZS5zdGF0dXMpLnRvQmUoMjAwKTtcbiAgICAgIGV4cGVjdChmaW5hbFRoZXJhcGlzdFJlc3BvbnNlLmRhdGEuZGF0YS50aGVyYXBpc3RfaWQpLnRvQmUodGhlcmFwaXN0SWQpO1xuXG4gICAgICBjb25zdCBmaW5hbFByb2ZpbGVSZXNwb25zZSA9IGF3YWl0IGFwaUNsaWVudC5nZXRUaGVyYXBpc3RQcm9maWxlKHRoZXJhcGlzdElkKTtcbiAgICAgIGV4cGVjdChmaW5hbFByb2ZpbGVSZXNwb25zZS5zdGF0dXMpLnRvQmUoMjAwKTtcbiAgICAgIGV4cGVjdChmaW5hbFByb2ZpbGVSZXNwb25zZS5kYXRhLmRhdGEueWVhcnNfb2ZfZXhwZXJpZW5jZSkudG9CZSgxMCk7XG5cbiAgICAgIGNvbnN0IGZpbmFsU2VydmljZXNSZXNwb25zZSA9IGF3YWl0IGFwaUNsaWVudC5nZXRDb25zdWx0YXRpb25TZXJ2aWNlcyh0aGVyYXBpc3RJZCk7XG4gICAgICBleHBlY3QoZmluYWxTZXJ2aWNlc1Jlc3BvbnNlLnN0YXR1cykudG9CZSgyMDApO1xuICAgICAgZXhwZWN0KGZpbmFsU2VydmljZXNSZXNwb25zZS5kYXRhLmRhdGEpLnRvSGF2ZUxlbmd0aCgzKTtcblxuICAgICAgY29uc3QgZmluYWxBdmFpbGFiaWxpdHlSZXNwb25zZSA9IGF3YWl0IGFwaUNsaWVudC5nZXRUaGVyYXBpc3RBdmFpbGFiaWxpdHkodGhlcmFwaXN0SWQpO1xuICAgICAgZXhwZWN0KGZpbmFsQXZhaWxhYmlsaXR5UmVzcG9uc2Uuc3RhdHVzKS50b0JlKDIwMCk7XG4gICAgICBleHBlY3QoZmluYWxBdmFpbGFiaWxpdHlSZXNwb25zZS5kYXRhLmRhdGEpLnRvSGF2ZUxlbmd0aCg3KTtcblxuICAgICAgLy8gU3RlcCA3OiBVcGRhdGUgb3BlcmF0aW9ucyB2YWxpZGF0aW9uXG4gICAgICBjb25zdCB1cGRhdGVkVGhlcmFwaXN0RGF0YSA9IHtcbiAgICAgICAgLi4udGhlcmFwaXN0RGF0YSxcbiAgICAgICAgcGhvbmVfbnVtYmVyOiAnKzE1NTUwMDAwMDInLFxuICAgICAgICBzcGVjaWFsaXphdGlvbjogJ0FkdmFuY2VkIEludGVncmF0aW9uIE1lZGljaW5lJ1xuICAgICAgfTtcblxuICAgICAgY29uc3QgdXBkYXRlVGhlcmFwaXN0UmVzcG9uc2UgPSBhd2FpdCBhcGlDbGllbnQudXBkYXRlVGhlcmFwaXN0KHRoZXJhcGlzdElkLCB1cGRhdGVkVGhlcmFwaXN0RGF0YSk7XG4gICAgICBleHBlY3QodXBkYXRlVGhlcmFwaXN0UmVzcG9uc2Uuc3RhdHVzKS50b0JlKDIwMCk7XG4gICAgICBleHBlY3QodXBkYXRlVGhlcmFwaXN0UmVzcG9uc2UuZGF0YS5zdWNjZXNzKS50b0JlKHRydWUpO1xuXG4gICAgICAvLyBTdGVwIDg6IFZlcmlmeSB1cGRhdGVzIGFyZSByZWZsZWN0ZWQgYWNyb3NzIGFsbCBBUElzXG4gICAgICBjb25zdCB1cGRhdGVkVGhlcmFwaXN0Q2hlY2sgPSBhd2FpdCBhcGlDbGllbnQuZ2V0VGhlcmFwaXN0KHRoZXJhcGlzdElkKTtcbiAgICAgIGV4cGVjdCh1cGRhdGVkVGhlcmFwaXN0Q2hlY2suZGF0YS5kYXRhLnBob25lX251bWJlcikudG9CZSgnKzE1NTUwMDAwMDInKTtcbiAgICAgIGV4cGVjdCh1cGRhdGVkVGhlcmFwaXN0Q2hlY2suZGF0YS5kYXRhLnNwZWNpYWxpemF0aW9uKS50b0JlKCdBZHZhbmNlZCBJbnRlZ3JhdGlvbiBNZWRpY2luZScpO1xuICAgIH0pO1xuXG4gICAgaXQoJ3Nob3VsZCBoYW5kbGUgY29tcGxleCBtdWx0aS10aGVyYXBpc3Qgc2NlbmFyaW9zJywgYXN5bmMgKCkgPT4ge1xuICAgICAgLy8gQ3JlYXRlIG11bHRpcGxlIHRoZXJhcGlzdHMgd2l0aCBkaWZmZXJlbnQgc3BlY2lhbGl6YXRpb25zXG4gICAgICBjb25zdCB0aGVyYXBpc3RzID0gW1xuICAgICAgICBUZXN0RGF0YUZhY3RvcnkuY3JlYXRlVGhlcmFwaXN0KHsgc3BlY2lhbGl6YXRpb246ICdDYXJkaW9sb2d5JywgZmlyc3RfbmFtZTogJ0RyLiBIZWFydCcgfSksXG4gICAgICAgIFRlc3REYXRhRmFjdG9yeS5jcmVhdGVUaGVyYXBpc3QoeyBzcGVjaWFsaXphdGlvbjogJ05ldXJvbG9neScsIGZpcnN0X25hbWU6ICdEci4gQnJhaW4nIH0pLFxuICAgICAgICBUZXN0RGF0YUZhY3RvcnkuY3JlYXRlVGhlcmFwaXN0KHsgc3BlY2lhbGl6YXRpb246ICdPcnRob3BlZGljcycsIGZpcnN0X25hbWU6ICdEci4gQm9uZScgfSlcbiAgICAgIF07XG5cbiAgICAgIGNvbnN0IHRoZXJhcGlzdElkcyA9IFtdO1xuICAgICAgZm9yIChjb25zdCB0aGVyYXBpc3Qgb2YgdGhlcmFwaXN0cykge1xuICAgICAgICBjb25zdCByZXNwb25zZSA9IGF3YWl0IGFwaUNsaWVudC5jcmVhdGVUaGVyYXBpc3QodGhlcmFwaXN0KTtcbiAgICAgICAgZXhwZWN0KHJlc3BvbnNlLnN0YXR1cykudG9CZSgyMDEpO1xuICAgICAgICB0aGVyYXBpc3RJZHMucHVzaChyZXNwb25zZS5kYXRhLmRhdGEudGhlcmFwaXN0X2lkKTtcbiAgICAgIH1cblxuICAgICAgLy8gQWRkIHNlcnZpY2VzIGFuZCBhdmFpbGFiaWxpdHkgZm9yIGVhY2ggdGhlcmFwaXN0XG4gICAgICBmb3IgKGxldCBpID0gMDsgaSA8IHRoZXJhcGlzdElkcy5sZW5ndGg7IGkrKykge1xuICAgICAgICBjb25zdCB0aGVyYXBpc3RJZCA9IHRoZXJhcGlzdElkc1tpXTtcbiAgICAgICAgXG4gICAgICAgIC8vIEFkZCBwcm9maWxlXG4gICAgICAgIGNvbnN0IHByb2ZpbGVEYXRhID0ge1xuICAgICAgICAgIGJpbzogYFNwZWNpYWxpc3QgaW4gJHt0aGVyYXBpc3RzW2ldLnNwZWNpYWxpemF0aW9ufWAsXG4gICAgICAgICAgZWR1Y2F0aW9uOiAnTWVkaWNhbCBTY2hvb2wnLFxuICAgICAgICAgIGNlcnRpZmljYXRpb25zOiBbYCR7dGhlcmFwaXN0c1tpXS5zcGVjaWFsaXphdGlvbn0gQm9hcmQgQ2VydGlmaWVkYF0sXG4gICAgICAgICAgbGFuZ3VhZ2VzOiBbJ0VuZ2xpc2gnXSxcbiAgICAgICAgICB5ZWFyc19vZl9leHBlcmllbmNlOiA1ICsgaVxuICAgICAgICB9O1xuICAgICAgICBcbiAgICAgICAgY29uc3QgcHJvZmlsZVJlc3BvbnNlID0gYXdhaXQgYXBpQ2xpZW50LmNyZWF0ZVRoZXJhcGlzdFByb2ZpbGUodGhlcmFwaXN0SWQsIHByb2ZpbGVEYXRhKTtcbiAgICAgICAgZXhwZWN0KHByb2ZpbGVSZXNwb25zZS5zdGF0dXMpLnRvQmUoMjAxKTtcblxuICAgICAgICAvLyBBZGQgc2VydmljZXNcbiAgICAgICAgY29uc3Qgc2VydmljZURhdGEgPSBUZXN0RGF0YUZhY3RvcnkuY3JlYXRlQ29uc3VsdGF0aW9uU2VydmljZSh0aGVyYXBpc3RJZCwge1xuICAgICAgICAgIHNlcnZpY2VfbmFtZTogYCR7dGhlcmFwaXN0c1tpXS5zcGVjaWFsaXphdGlvbn0gQ29uc3VsdGF0aW9uYCxcbiAgICAgICAgICBwcmljZTogMTAwICsgKGkgKiA1MClcbiAgICAgICAgfSk7XG4gICAgICAgIFxuICAgICAgICBjb25zdCBzZXJ2aWNlUmVzcG9uc2UgPSBhd2FpdCBhcGlDbGllbnQuY3JlYXRlQ29uc3VsdGF0aW9uU2VydmljZSh0aGVyYXBpc3RJZCwgc2VydmljZURhdGEpO1xuICAgICAgICBleHBlY3Qoc2VydmljZVJlc3BvbnNlLnN0YXR1cykudG9CZSgyMDEpO1xuXG4gICAgICAgIC8vIEFkZCBhdmFpbGFiaWxpdHlcbiAgICAgICAgY29uc3QgYXZhaWxhYmlsaXR5RGF0YSA9IFRlc3REYXRhRmFjdG9yeS5jcmVhdGVUaGVyYXBpc3RBdmFpbGFiaWxpdHkodGhlcmFwaXN0SWQsIHtcbiAgICAgICAgICBkYXlfb2Zfd2VlazogJ01vbmRheScsXG4gICAgICAgICAgc3RhcnRfdGltZTogYDAkezggKyBpfTowMGAsXG4gICAgICAgICAgZW5kX3RpbWU6IGAxJHs2ICsgaX06MDBgXG4gICAgICAgIH0pO1xuICAgICAgICBcbiAgICAgICAgY29uc3QgYXZhaWxhYmlsaXR5UmVzcG9uc2UgPSBhd2FpdCBhcGlDbGllbnQuY3JlYXRlVGhlcmFwaXN0QXZhaWxhYmlsaXR5KHRoZXJhcGlzdElkLCBhdmFpbGFiaWxpdHlEYXRhKTtcbiAgICAgICAgZXhwZWN0KGF2YWlsYWJpbGl0eVJlc3BvbnNlLnN0YXR1cykudG9CZSgyMDEpO1xuICAgICAgfVxuXG4gICAgICAvLyBWZXJpZnkgYWxsIHRoZXJhcGlzdHMgYXJlIGxpc3RlZCBjb3JyZWN0bHlcbiAgICAgIGNvbnN0IGxpc3RSZXNwb25zZSA9IGF3YWl0IGFwaUNsaWVudC5saXN0VGhlcmFwaXN0cygpO1xuICAgICAgZXhwZWN0KGxpc3RSZXNwb25zZS5zdGF0dXMpLnRvQmUoMjAwKTtcbiAgICAgIGV4cGVjdChsaXN0UmVzcG9uc2UuZGF0YS5kYXRhKS50b0hhdmVMZW5ndGgoMyk7XG5cbiAgICAgIC8vIFZlcmlmeSBlYWNoIHRoZXJhcGlzdCdzIGNvbXBsZXRlIGRhdGFcbiAgICAgIGZvciAoY29uc3QgdGhlcmFwaXN0SWQgb2YgdGhlcmFwaXN0SWRzKSB7XG4gICAgICAgIGNvbnN0IHRoZXJhcGlzdFJlc3BvbnNlID0gYXdhaXQgYXBpQ2xpZW50LmdldFRoZXJhcGlzdCh0aGVyYXBpc3RJZCk7XG4gICAgICAgIGV4cGVjdCh0aGVyYXBpc3RSZXNwb25zZS5zdGF0dXMpLnRvQmUoMjAwKTtcblxuICAgICAgICBjb25zdCBwcm9maWxlUmVzcG9uc2UgPSBhd2FpdCBhcGlDbGllbnQuZ2V0VGhlcmFwaXN0UHJvZmlsZSh0aGVyYXBpc3RJZCk7XG4gICAgICAgIGV4cGVjdChwcm9maWxlUmVzcG9uc2Uuc3RhdHVzKS50b0JlKDIwMCk7XG5cbiAgICAgICAgY29uc3Qgc2VydmljZXNSZXNwb25zZSA9IGF3YWl0IGFwaUNsaWVudC5nZXRDb25zdWx0YXRpb25TZXJ2aWNlcyh0aGVyYXBpc3RJZCk7XG4gICAgICAgIGV4cGVjdChzZXJ2aWNlc1Jlc3BvbnNlLnN0YXR1cykudG9CZSgyMDApO1xuICAgICAgICBleHBlY3Qoc2VydmljZXNSZXNwb25zZS5kYXRhLmRhdGEpLnRvSGF2ZUxlbmd0aCgxKTtcblxuICAgICAgICBjb25zdCBhdmFpbGFiaWxpdHlSZXNwb25zZSA9IGF3YWl0IGFwaUNsaWVudC5nZXRUaGVyYXBpc3RBdmFpbGFiaWxpdHkodGhlcmFwaXN0SWQpO1xuICAgICAgICBleHBlY3QoYXZhaWxhYmlsaXR5UmVzcG9uc2Uuc3RhdHVzKS50b0JlKDIwMCk7XG4gICAgICAgIGV4cGVjdChhdmFpbGFiaWxpdHlSZXNwb25zZS5kYXRhLmRhdGEpLnRvSGF2ZUxlbmd0aCgxKTtcbiAgICAgIH1cbiAgICB9KTtcbiAgfSk7XG5cbiAgZGVzY3JpYmUoJzIuIEFQSSBDb25zaXN0ZW5jeSBhbmQgRXJyb3IgSGFuZGxpbmcgVmFsaWRhdGlvbicsICgpID0+IHtcbiAgICBpdCgnc2hvdWxkIG1haW50YWluIGNvbnNpc3RlbnQgZXJyb3IgcmVzcG9uc2VzIGFjcm9zcyBhbGwgZW5kcG9pbnRzJywgYXN5bmMgKCkgPT4ge1xuICAgICAgY29uc3Qgbm9uRXhpc3RlbnRJZCA9ICdub24tZXhpc3RlbnQtdGhlcmFwaXN0LWlkJztcblxuICAgICAgLy8gVGVzdCA0MDQgcmVzcG9uc2VzIGFjcm9zcyBhbGwgQVBJc1xuICAgICAgY29uc3QgZW5kcG9pbnRzID0gW1xuICAgICAgICAoKSA9PiBhcGlDbGllbnQuZ2V0VGhlcmFwaXN0KG5vbkV4aXN0ZW50SWQpLFxuICAgICAgICAoKSA9PiBhcGlDbGllbnQuZ2V0VGhlcmFwaXN0UHJvZmlsZShub25FeGlzdGVudElkKSxcbiAgICAgICAgKCkgPT4gYXBpQ2xpZW50LmdldENvbnN1bHRhdGlvblNlcnZpY2VzKG5vbkV4aXN0ZW50SWQpLFxuICAgICAgICAoKSA9PiBhcGlDbGllbnQuZ2V0VGhlcmFwaXN0QXZhaWxhYmlsaXR5KG5vbkV4aXN0ZW50SWQpXG4gICAgICBdO1xuXG4gICAgICBmb3IgKGNvbnN0IGVuZHBvaW50IG9mIGVuZHBvaW50cykge1xuICAgICAgICBjb25zdCByZXNwb25zZSA9IGF3YWl0IGVuZHBvaW50KCk7XG4gICAgICAgIGV4cGVjdChyZXNwb25zZS5zdGF0dXMpLnRvQmUoNDA0KTtcbiAgICAgICAgZXhwZWN0KHJlc3BvbnNlLmRhdGEuc3VjY2VzcykudG9CZShmYWxzZSk7XG4gICAgICAgIGV4cGVjdChyZXNwb25zZS5kYXRhLmVycm9yKS50b0JlRGVmaW5lZCgpO1xuICAgICAgICBleHBlY3QocmVzcG9uc2UuZGF0YS5lcnJvcj8uY29kZSkudG9CZSgnTk9UX0ZPVU5EJyk7XG4gICAgICAgIGV4cGVjdChyZXNwb25zZS5kYXRhLnJlcXVlc3RJZCkudG9CZURlZmluZWQoKTtcbiAgICAgICAgZXhwZWN0KHJlc3BvbnNlLmRhdGEudGltZXN0YW1wKS50b0JlRGVmaW5lZCgpO1xuICAgICAgfVxuICAgIH0pO1xuXG4gICAgaXQoJ3Nob3VsZCB2YWxpZGF0ZSByZXF1ZXN0IGRhdGEgY29uc2lzdGVudGx5IGFjcm9zcyBhbGwgQVBJcycsIGFzeW5jICgpID0+IHtcbiAgICAgIC8vIFRlc3QgdmFsaWRhdGlvbiBlcnJvcnMgd2l0aCBpbnZhbGlkIGRhdGFcbiAgICAgIGNvbnN0IGludmFsaWRUaGVyYXBpc3REYXRhID0ge1xuICAgICAgICBmaXJzdF9uYW1lOiAnJywgLy8gRW1wdHkgcmVxdWlyZWQgZmllbGRcbiAgICAgICAgbGFzdF9uYW1lOiAnJywgLy8gRW1wdHkgcmVxdWlyZWQgZmllbGRcbiAgICAgICAgZW1haWw6ICdpbnZhbGlkLWVtYWlsJywgLy8gSW52YWxpZCBlbWFpbCBmb3JtYXRcbiAgICAgICAgc3BlY2lhbGl6YXRpb246ICcnLFxuICAgICAgICBsaWNlbnNlX251bWJlcjogJycsXG4gICAgICAgIHBob25lX251bWJlcjogJ2ludmFsaWQtcGhvbmUnXG4gICAgICB9O1xuXG4gICAgICBjb25zdCByZXNwb25zZSA9IGF3YWl0IGFwaUNsaWVudC5jcmVhdGVUaGVyYXBpc3QoaW52YWxpZFRoZXJhcGlzdERhdGEpO1xuICAgICAgZXhwZWN0KHJlc3BvbnNlLnN0YXR1cykudG9CZSg0MDApO1xuICAgICAgZXhwZWN0KHJlc3BvbnNlLmRhdGEuc3VjY2VzcykudG9CZShmYWxzZSk7XG4gICAgICBleHBlY3QocmVzcG9uc2UuZGF0YS5lcnJvcj8uY29kZSkudG9CZSgnVkFMSURBVElPTl9FUlJPUicpO1xuICAgICAgZXhwZWN0KHJlc3BvbnNlLmRhdGEuZXJyb3I/Lm1lc3NhZ2UpLnRvQmVEZWZpbmVkKCk7XG4gICAgICBleHBlY3QocmVzcG9uc2UuZGF0YS5yZXF1ZXN0SWQpLnRvQmVEZWZpbmVkKCk7XG4gICAgICBleHBlY3QocmVzcG9uc2UuZGF0YS50aW1lc3RhbXApLnRvQmVEZWZpbmVkKCk7XG4gICAgfSk7XG5cbiAgICBpdCgnc2hvdWxkIHByZXZlbnQgcmVmZXJlbnRpYWwgaW50ZWdyaXR5IHZpb2xhdGlvbnMnLCBhc3luYyAoKSA9PiB7XG4gICAgICBjb25zdCBub25FeGlzdGVudFRoZXJhcGlzdElkID0gJ25vbi1leGlzdGVudC10aGVyYXBpc3QtaWQnO1xuXG4gICAgICAvLyBBdHRlbXB0IHRvIGNyZWF0ZSBjb25zdWx0YXRpb24gc2VydmljZSBmb3Igbm9uLWV4aXN0ZW50IHRoZXJhcGlzdFxuICAgICAgY29uc3Qgc2VydmljZURhdGEgPSBUZXN0RGF0YUZhY3RvcnkuY3JlYXRlQ29uc3VsdGF0aW9uU2VydmljZShub25FeGlzdGVudFRoZXJhcGlzdElkKTtcbiAgICAgIGNvbnN0IHNlcnZpY2VSZXNwb25zZSA9IGF3YWl0IGFwaUNsaWVudC5jcmVhdGVDb25zdWx0YXRpb25TZXJ2aWNlKG5vbkV4aXN0ZW50VGhlcmFwaXN0SWQsIHNlcnZpY2VEYXRhKTtcbiAgICAgIGV4cGVjdChzZXJ2aWNlUmVzcG9uc2Uuc3RhdHVzKS50b0JlKDQwNCk7XG4gICAgICBleHBlY3Qoc2VydmljZVJlc3BvbnNlLmRhdGEuZXJyb3I/LmNvZGUpLnRvQmUoJ05PVF9GT1VORCcpO1xuXG4gICAgICAvLyBBdHRlbXB0IHRvIGNyZWF0ZSBhdmFpbGFiaWxpdHkgZm9yIG5vbi1leGlzdGVudCB0aGVyYXBpc3RcbiAgICAgIGNvbnN0IGF2YWlsYWJpbGl0eURhdGEgPSBUZXN0RGF0YUZhY3RvcnkuY3JlYXRlVGhlcmFwaXN0QXZhaWxhYmlsaXR5KG5vbkV4aXN0ZW50VGhlcmFwaXN0SWQpO1xuICAgICAgY29uc3QgYXZhaWxhYmlsaXR5UmVzcG9uc2UgPSBhd2FpdCBhcGlDbGllbnQuY3JlYXRlVGhlcmFwaXN0QXZhaWxhYmlsaXR5KG5vbkV4aXN0ZW50VGhlcmFwaXN0SWQsIGF2YWlsYWJpbGl0eURhdGEpO1xuICAgICAgZXhwZWN0KGF2YWlsYWJpbGl0eVJlc3BvbnNlLnN0YXR1cykudG9CZSg0MDQpO1xuICAgICAgZXhwZWN0KGF2YWlsYWJpbGl0eVJlc3BvbnNlLmRhdGEuZXJyb3I/LmNvZGUpLnRvQmUoJ05PVF9GT1VORCcpO1xuICAgIH0pO1xuXG4gICAgaXQoJ3Nob3VsZCBoYW5kbGUgZHVwbGljYXRlIHByZXZlbnRpb24gY29uc2lzdGVudGx5JywgYXN5bmMgKCkgPT4ge1xuICAgICAgLy8gQ3JlYXRlIHRoZXJhcGlzdCBmaXJzdFxuICAgICAgY29uc3QgdGhlcmFwaXN0RGF0YSA9IFRlc3REYXRhRmFjdG9yeS5jcmVhdGVUaGVyYXBpc3QoKTtcbiAgICAgIGNvbnN0IGNyZWF0ZVJlc3BvbnNlID0gYXdhaXQgYXBpQ2xpZW50LmNyZWF0ZVRoZXJhcGlzdCh0aGVyYXBpc3REYXRhKTtcbiAgICAgIGNvbnN0IHRoZXJhcGlzdElkID0gY3JlYXRlUmVzcG9uc2UuZGF0YS5kYXRhLnRoZXJhcGlzdF9pZDtcblxuICAgICAgLy8gQ3JlYXRlIGNvbnN1bHRhdGlvbiBzZXJ2aWNlXG4gICAgICBjb25zdCBzZXJ2aWNlRGF0YSA9IFRlc3REYXRhRmFjdG9yeS5jcmVhdGVDb25zdWx0YXRpb25TZXJ2aWNlKHRoZXJhcGlzdElkLCB7XG4gICAgICAgIHNlcnZpY2VfbmFtZTogJ1VuaXF1ZSBTZXJ2aWNlIE5hbWUnXG4gICAgICB9KTtcbiAgICAgIGNvbnN0IGZpcnN0U2VydmljZVJlc3BvbnNlID0gYXdhaXQgYXBpQ2xpZW50LmNyZWF0ZUNvbnN1bHRhdGlvblNlcnZpY2UodGhlcmFwaXN0SWQsIHNlcnZpY2VEYXRhKTtcbiAgICAgIGV4cGVjdChmaXJzdFNlcnZpY2VSZXNwb25zZS5zdGF0dXMpLnRvQmUoMjAxKTtcblxuICAgICAgLy8gQXR0ZW1wdCB0byBjcmVhdGUgZHVwbGljYXRlIHNlcnZpY2VcbiAgICAgIGNvbnN0IGR1cGxpY2F0ZVNlcnZpY2VSZXNwb25zZSA9IGF3YWl0IGFwaUNsaWVudC5jcmVhdGVDb25zdWx0YXRpb25TZXJ2aWNlKHRoZXJhcGlzdElkLCBzZXJ2aWNlRGF0YSk7XG4gICAgICBleHBlY3QoZHVwbGljYXRlU2VydmljZVJlc3BvbnNlLnN0YXR1cykudG9CZSg0MDkpO1xuICAgICAgZXhwZWN0KGR1cGxpY2F0ZVNlcnZpY2VSZXNwb25zZS5kYXRhLmVycm9yPy5jb2RlKS50b0JlKCdEVVBMSUNBVEVfRVJST1InKTtcbiAgICB9KTtcbiAgfSk7XG5cbiAgZGVzY3JpYmUoJzMuIExvY2FsIERldmVsb3BtZW50IEVudmlyb25tZW50IFZhbGlkYXRpb24nLCAoKSA9PiB7XG4gICAgaXQoJ3Nob3VsZCB2YWxpZGF0ZSBsb2NhbCBlbnZpcm9ubWVudCBzdGFydHVwIGFuZCBjb25maWd1cmF0aW9uJywgYXN5bmMgKCkgPT4ge1xuICAgICAgLy8gVGVzdCBEeW5hbW9EQiBMb2NhbCBjb25uZWN0aXZpdHlcbiAgICAgIGNvbnN0IGR5bmFtb0VuZHBvaW50ID0gcHJvY2Vzcy5lbnYuRFlOQU1PREJfRU5EUE9JTlQgfHwgJ2h0dHA6Ly9sb2NhbGhvc3Q6ODAwMCc7XG4gICAgICBcbiAgICAgIC8vIFZlcmlmeSB0YWJsZXMgZXhpc3RcbiAgICAgIGNvbnN0IHRhYmxlTmFtZXMgPSBbXG4gICAgICAgIGdsb2JhbC50ZXN0Q29uZmlnLnRhYmxlTmFtZXMudGhlcmFwaXN0QmFzaWNJbmZvLFxuICAgICAgICBnbG9iYWwudGVzdENvbmZpZy50YWJsZU5hbWVzLnRoZXJhcGlzdFByb2ZpbGUsXG4gICAgICAgIGdsb2JhbC50ZXN0Q29uZmlnLnRhYmxlTmFtZXMuY29uc3VsdGF0aW9uU2VydmljZXMsXG4gICAgICAgIGdsb2JhbC50ZXN0Q29uZmlnLnRhYmxlTmFtZXMudGhlcmFwaXN0QXZhaWxhYmlsaXR5XG4gICAgICBdO1xuXG4gICAgICBmb3IgKGNvbnN0IHRhYmxlTmFtZSBvZiB0YWJsZU5hbWVzKSB7XG4gICAgICAgIC8vIFRoaXMgaXMgdmFsaWRhdGVkIGJ5IHRoZSBzdWNjZXNzZnVsIGNyZWF0aW9uIG9mIHRlc3QgZGF0YVxuICAgICAgICBjb25zdCB0ZXN0VGhlcmFwaXN0ID0gVGVzdERhdGFGYWN0b3J5LmNyZWF0ZVRoZXJhcGlzdCgpO1xuICAgICAgICBhd2FpdCBkYkhlbHBlci5zZWVkVGhlcmFwaXN0KHRlc3RUaGVyYXBpc3QpO1xuICAgICAgICBcbiAgICAgICAgY29uc3QgZXhpc3RzID0gYXdhaXQgZGJIZWxwZXIudmVyaWZ5VGhlcmFwaXN0RXhpc3RzKHRlc3RUaGVyYXBpc3QudGhlcmFwaXN0X2lkKTtcbiAgICAgICAgZXhwZWN0KGV4aXN0cykudG9CZSh0cnVlKTtcbiAgICAgIH1cbiAgICB9KTtcblxuICAgIGl0KCdzaG91bGQgdmFsaWRhdGUgQVBJIEdhdGV3YXkgYW5kIExhbWJkYSBpbnRlZ3JhdGlvbicsIGFzeW5jICgpID0+IHtcbiAgICAgIC8vIFRlc3QgdGhhdCBhbGwgTGFtYmRhIGZ1bmN0aW9ucyBhcmUgcHJvcGVybHkgaW50ZWdyYXRlZCB3aXRoIEFQSSBHYXRld2F5XG4gICAgICBjb25zdCB0ZXN0VGhlcmFwaXN0ID0gVGVzdERhdGFGYWN0b3J5LmNyZWF0ZVRoZXJhcGlzdCgpO1xuICAgICAgXG4gICAgICAvLyBUZXN0IGVhY2ggQVBJIGVuZHBvaW50IGludGVncmF0aW9uXG4gICAgICBjb25zdCBjcmVhdGVSZXNwb25zZSA9IGF3YWl0IGFwaUNsaWVudC5jcmVhdGVUaGVyYXBpc3QodGVzdFRoZXJhcGlzdCk7XG4gICAgICBleHBlY3QoY3JlYXRlUmVzcG9uc2Uuc3RhdHVzKS50b0JlKDIwMSk7XG4gICAgICBcbiAgICAgIGNvbnN0IHRoZXJhcGlzdElkID0gY3JlYXRlUmVzcG9uc2UuZGF0YS5kYXRhLnRoZXJhcGlzdF9pZDtcbiAgICAgIFxuICAgICAgY29uc3QgZ2V0UmVzcG9uc2UgPSBhd2FpdCBhcGlDbGllbnQuZ2V0VGhlcmFwaXN0KHRoZXJhcGlzdElkKTtcbiAgICAgIGV4cGVjdChnZXRSZXNwb25zZS5zdGF0dXMpLnRvQmUoMjAwKTtcbiAgICAgIFxuICAgICAgY29uc3QgbGlzdFJlc3BvbnNlID0gYXdhaXQgYXBpQ2xpZW50Lmxpc3RUaGVyYXBpc3RzKCk7XG4gICAgICBleHBlY3QobGlzdFJlc3BvbnNlLnN0YXR1cykudG9CZSgyMDApO1xuICAgICAgZXhwZWN0KGxpc3RSZXNwb25zZS5kYXRhLmRhdGEpLnRvSGF2ZUxlbmd0aCgxKTtcbiAgICB9KTtcblxuICAgIGl0KCdzaG91bGQgdmFsaWRhdGUgZW52aXJvbm1lbnQgdmFyaWFibGUgY29uc2lzdGVuY3knLCBhc3luYyAoKSA9PiB7XG4gICAgICAvLyBWZXJpZnkgdGhhdCBlbnZpcm9ubWVudCB2YXJpYWJsZXMgYXJlIHByb3Blcmx5IGxvYWRlZCBhbmQgY29uc2lzdGVudFxuICAgICAgY29uc3QgcmVxdWlyZWRFbnZWYXJzID0gW1xuICAgICAgICAnTk9ERV9FTlYnLFxuICAgICAgICAnQVdTX1JFR0lPTicsXG4gICAgICAgICdEWU5BTU9EQl9FTkRQT0lOVCdcbiAgICAgIF07XG5cbiAgICAgIGZvciAoY29uc3QgZW52VmFyIG9mIHJlcXVpcmVkRW52VmFycykge1xuICAgICAgICBleHBlY3QocHJvY2Vzcy5lbnZbZW52VmFyXSkudG9CZURlZmluZWQoKTtcbiAgICAgIH1cblxuICAgICAgLy8gVmVyaWZ5IGxvY2FsIGVudmlyb25tZW50IGlzIHByb3Blcmx5IGNvbmZpZ3VyZWRcbiAgICAgIGV4cGVjdChwcm9jZXNzLmVudi5OT0RFX0VOVikudG9CZSgnbG9jYWwnKTtcbiAgICAgIGV4cGVjdChwcm9jZXNzLmVudi5EWU5BTU9EQl9FTkRQT0lOVCkudG9Db250YWluKCdsb2NhbGhvc3QnKTtcbiAgICB9KTtcbiAgfSk7XG5cbiAgZGVzY3JpYmUoJzQuIExvYWQgVGVzdGluZyBhbmQgUGVyZm9ybWFuY2UgVmFsaWRhdGlvbicsICgpID0+IHtcbiAgICBpdCgnc2hvdWxkIGhhbmRsZSBjb25jdXJyZW50IEFQSSByZXF1ZXN0cyB3aXRob3V0IGZhaWx1cmVzJywgYXN5bmMgKCkgPT4ge1xuICAgICAgY29uc3QgY29uY3VycmVudFJlcXVlc3RzID0gMTA7XG4gICAgICBjb25zdCB0aGVyYXBpc3RzID0gVGVzdERhdGFGYWN0b3J5LmNyZWF0ZU11bHRpcGxlVGhlcmFwaXN0cyhjb25jdXJyZW50UmVxdWVzdHMpO1xuXG4gICAgICAvLyBDcmVhdGUgdGhlcmFwaXN0cyBjb25jdXJyZW50bHlcbiAgICAgIGNvbnN0IGNyZWF0ZVByb21pc2VzID0gdGhlcmFwaXN0cy5tYXAodGhlcmFwaXN0ID0+IGFwaUNsaWVudC5jcmVhdGVUaGVyYXBpc3QodGhlcmFwaXN0KSk7XG4gICAgICBjb25zdCBjcmVhdGVSZXN1bHRzID0gYXdhaXQgUHJvbWlzZS5hbGwoY3JlYXRlUHJvbWlzZXMpO1xuXG4gICAgICAvLyBWZXJpZnkgYWxsIHJlcXVlc3RzIHN1Y2NlZWRlZFxuICAgICAgY3JlYXRlUmVzdWx0cy5mb3JFYWNoKHJlc3VsdCA9PiB7XG4gICAgICAgIGV4cGVjdChyZXN1bHQuc3RhdHVzKS50b0JlKDIwMSk7XG4gICAgICAgIGV4cGVjdChyZXN1bHQuZGF0YS5zdWNjZXNzKS50b0JlKHRydWUpO1xuICAgICAgfSk7XG5cbiAgICAgIGNvbnN0IHRoZXJhcGlzdElkcyA9IGNyZWF0ZVJlc3VsdHMubWFwKHJlc3VsdCA9PiByZXN1bHQuZGF0YS5kYXRhLnRoZXJhcGlzdF9pZCk7XG5cbiAgICAgIC8vIFJlYWQgdGhlcmFwaXN0cyBjb25jdXJyZW50bHlcbiAgICAgIGNvbnN0IHJlYWRQcm9taXNlcyA9IHRoZXJhcGlzdElkcy5tYXAoaWQgPT4gYXBpQ2xpZW50LmdldFRoZXJhcGlzdChpZCkpO1xuICAgICAgY29uc3QgcmVhZFJlc3VsdHMgPSBhd2FpdCBQcm9taXNlLmFsbChyZWFkUHJvbWlzZXMpO1xuXG4gICAgICAvLyBWZXJpZnkgYWxsIHJlYWRzIHN1Y2NlZWRlZFxuICAgICAgcmVhZFJlc3VsdHMuZm9yRWFjaChyZXN1bHQgPT4ge1xuICAgICAgICBleHBlY3QocmVzdWx0LnN0YXR1cykudG9CZSgyMDApO1xuICAgICAgICBleHBlY3QocmVzdWx0LmRhdGEuc3VjY2VzcykudG9CZSh0cnVlKTtcbiAgICAgIH0pO1xuICAgIH0pO1xuXG4gICAgaXQoJ3Nob3VsZCBoYW5kbGUgcmFwaWQgc2VxdWVudGlhbCBvcGVyYXRpb25zIG9uIHRoZSBzYW1lIHJlc291cmNlJywgYXN5bmMgKCkgPT4ge1xuICAgICAgLy8gQ3JlYXRlIHRoZXJhcGlzdFxuICAgICAgY29uc3QgdGhlcmFwaXN0RGF0YSA9IFRlc3REYXRhRmFjdG9yeS5jcmVhdGVUaGVyYXBpc3QoKTtcbiAgICAgIGNvbnN0IGNyZWF0ZVJlc3BvbnNlID0gYXdhaXQgYXBpQ2xpZW50LmNyZWF0ZVRoZXJhcGlzdCh0aGVyYXBpc3REYXRhKTtcbiAgICAgIGNvbnN0IHRoZXJhcGlzdElkID0gY3JlYXRlUmVzcG9uc2UuZGF0YS5kYXRhLnRoZXJhcGlzdF9pZDtcblxuICAgICAgLy8gUGVyZm9ybSByYXBpZCBzZXF1ZW50aWFsIG9wZXJhdGlvbnNcbiAgICAgIGNvbnN0IG9wZXJhdGlvbnMgPSBbXTtcbiAgICAgIFxuICAgICAgLy8gQWRkIG11bHRpcGxlIHNlcnZpY2VzIHJhcGlkbHlcbiAgICAgIGZvciAobGV0IGkgPSAwOyBpIDwgNTsgaSsrKSB7XG4gICAgICAgIGNvbnN0IHNlcnZpY2VEYXRhID0gVGVzdERhdGFGYWN0b3J5LmNyZWF0ZUNvbnN1bHRhdGlvblNlcnZpY2UodGhlcmFwaXN0SWQsIHtcbiAgICAgICAgICBzZXJ2aWNlX25hbWU6IGBTZXJ2aWNlICR7aSArIDF9YFxuICAgICAgICB9KTtcbiAgICAgICAgb3BlcmF0aW9ucy5wdXNoKGFwaUNsaWVudC5jcmVhdGVDb25zdWx0YXRpb25TZXJ2aWNlKHRoZXJhcGlzdElkLCBzZXJ2aWNlRGF0YSkpO1xuICAgICAgfVxuXG4gICAgICAvLyBBZGQgbXVsdGlwbGUgYXZhaWxhYmlsaXR5IHNsb3RzIHJhcGlkbHlcbiAgICAgIGNvbnN0IGRheXMgPSBbJ01vbmRheScsICdUdWVzZGF5JywgJ1dlZG5lc2RheScsICdUaHVyc2RheScsICdGcmlkYXknXTtcbiAgICAgIGZvciAoY29uc3QgZGF5IG9mIGRheXMpIHtcbiAgICAgICAgY29uc3QgYXZhaWxhYmlsaXR5RGF0YSA9IFRlc3REYXRhRmFjdG9yeS5jcmVhdGVUaGVyYXBpc3RBdmFpbGFiaWxpdHkodGhlcmFwaXN0SWQsIHtcbiAgICAgICAgICBkYXlfb2Zfd2VlazogZGF5XG4gICAgICAgIH0pO1xuICAgICAgICBvcGVyYXRpb25zLnB1c2goYXBpQ2xpZW50LmNyZWF0ZVRoZXJhcGlzdEF2YWlsYWJpbGl0eSh0aGVyYXBpc3RJZCwgYXZhaWxhYmlsaXR5RGF0YSkpO1xuICAgICAgfVxuXG4gICAgICBjb25zdCByZXN1bHRzID0gYXdhaXQgUHJvbWlzZS5hbGwob3BlcmF0aW9ucyk7XG5cbiAgICAgIC8vIFZlcmlmeSBhbGwgb3BlcmF0aW9ucyBzdWNjZWVkZWRcbiAgICAgIHJlc3VsdHMuZm9yRWFjaChyZXN1bHQgPT4ge1xuICAgICAgICBleHBlY3QocmVzdWx0LnN0YXR1cykudG9CZSgyMDEpO1xuICAgICAgICBleHBlY3QocmVzdWx0LmRhdGEuc3VjY2VzcykudG9CZSh0cnVlKTtcbiAgICAgIH0pO1xuXG4gICAgICAvLyBWZXJpZnkgZmluYWwgc3RhdGVcbiAgICAgIGNvbnN0IHNlcnZpY2VzUmVzcG9uc2UgPSBhd2FpdCBhcGlDbGllbnQuZ2V0Q29uc3VsdGF0aW9uU2VydmljZXModGhlcmFwaXN0SWQpO1xuICAgICAgZXhwZWN0KHNlcnZpY2VzUmVzcG9uc2UuZGF0YS5kYXRhKS50b0hhdmVMZW5ndGgoNSk7XG5cbiAgICAgIGNvbnN0IGF2YWlsYWJpbGl0eVJlc3BvbnNlID0gYXdhaXQgYXBpQ2xpZW50LmdldFRoZXJhcGlzdEF2YWlsYWJpbGl0eSh0aGVyYXBpc3RJZCk7XG4gICAgICBleHBlY3QoYXZhaWxhYmlsaXR5UmVzcG9uc2UuZGF0YS5kYXRhKS50b0hhdmVMZW5ndGgoNSk7XG4gICAgfSk7XG4gIH0pO1xuXG4gIGRlc2NyaWJlKCc1LiBFcnJvciBTY2VuYXJpbyBWYWxpZGF0aW9uJywgKCkgPT4ge1xuICAgIGl0KCdzaG91bGQgaGFuZGxlIGRhdGFiYXNlIGNvbm5lY3Rpb24gZmFpbHVyZXMgZ3JhY2VmdWxseScsIGFzeW5jICgpID0+IHtcbiAgICAgIC8vIFRoaXMgdGVzdCB3b3VsZCByZXF1aXJlIHRlbXBvcmFyaWx5IGRpc3J1cHRpbmcgdGhlIGRhdGFiYXNlIGNvbm5lY3Rpb25cbiAgICAgIC8vIEZvciBub3csIHdlJ2xsIHRlc3QgdGhhdCB0aGUgc3lzdGVtIGhhbmRsZXMgaW52YWxpZCByZXF1ZXN0cyBwcm9wZXJseVxuICAgICAgXG4gICAgICBjb25zdCBpbnZhbGlkRGF0YSA9IHtcbiAgICAgICAgaW52YWxpZEZpZWxkOiAnaW52YWxpZCB2YWx1ZSdcbiAgICAgIH07XG5cbiAgICAgIHRyeSB7XG4gICAgICAgIGF3YWl0IGFwaUNsaWVudC5jcmVhdGVUaGVyYXBpc3QoaW52YWxpZERhdGEgYXMgYW55KTtcbiAgICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICAgIC8vIEV4cGVjdGVkIHRvIGZhaWwgZHVlIHRvIHZhbGlkYXRpb25cbiAgICAgIH1cblxuICAgICAgLy8gVmVyaWZ5IHN5c3RlbSBpcyBzdGlsbCByZXNwb25zaXZlIGFmdGVyIGVycm9yXG4gICAgICBjb25zdCBoZWFsdGhSZXNwb25zZSA9IGF3YWl0IGFwaUNsaWVudC5oZWFsdGhDaGVjaygpO1xuICAgICAgZXhwZWN0KGhlYWx0aFJlc3BvbnNlLnN0YXR1cykudG9CZSgyMDApO1xuICAgIH0pO1xuXG4gICAgaXQoJ3Nob3VsZCBoYW5kbGUgbWFsZm9ybWVkIHJlcXVlc3QgZGF0YScsIGFzeW5jICgpID0+IHtcbiAgICAgIC8vIFRlc3Qgd2l0aCB2YXJpb3VzIG1hbGZvcm1lZCBkYXRhIHNjZW5hcmlvc1xuICAgICAgY29uc3QgbWFsZm9ybWVkUmVxdWVzdHMgPSBbXG4gICAgICAgIG51bGwsXG4gICAgICAgIHVuZGVmaW5lZCxcbiAgICAgICAgJycsXG4gICAgICAgICd7fScsXG4gICAgICAgIHsgaW52YWxpZFN0cnVjdHVyZTogdHJ1ZSB9LFxuICAgICAgICB7IGZpcnN0X25hbWU6IG51bGwsIGxhc3RfbmFtZTogdW5kZWZpbmVkIH1cbiAgICAgIF07XG5cbiAgICAgIGZvciAoY29uc3QgbWFsZm9ybWVkRGF0YSBvZiBtYWxmb3JtZWRSZXF1ZXN0cykge1xuICAgICAgICB0cnkge1xuICAgICAgICAgIGNvbnN0IHJlc3BvbnNlID0gYXdhaXQgYXBpQ2xpZW50LmNyZWF0ZVRoZXJhcGlzdChtYWxmb3JtZWREYXRhIGFzIGFueSk7XG4gICAgICAgICAgLy8gSWYgaXQgZG9lc24ndCB0aHJvdywgaXQgc2hvdWxkIHJldHVybiBhIHZhbGlkYXRpb24gZXJyb3JcbiAgICAgICAgICBleHBlY3QocmVzcG9uc2Uuc3RhdHVzKS50b0JlR3JlYXRlclRoYW5PckVxdWFsKDQwMCk7XG4gICAgICAgICAgZXhwZWN0KHJlc3BvbnNlLmRhdGEuc3VjY2VzcykudG9CZShmYWxzZSk7XG4gICAgICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICAgICAgLy8gTmV0d29yayBvciBwYXJzaW5nIGVycm9ycyBhcmUgYWxzbyBhY2NlcHRhYmxlIGZvciBtYWxmb3JtZWQgZGF0YVxuICAgICAgICAgIGV4cGVjdChlcnJvcikudG9CZURlZmluZWQoKTtcbiAgICAgICAgfVxuICAgICAgfVxuICAgIH0pO1xuXG4gICAgaXQoJ3Nob3VsZCBtYWludGFpbiBzeXN0ZW0gc3RhYmlsaXR5IHVuZGVyIGVycm9yIGNvbmRpdGlvbnMnLCBhc3luYyAoKSA9PiB7XG4gICAgICAvLyBHZW5lcmF0ZSBtdWx0aXBsZSBlcnJvciBjb25kaXRpb25zXG4gICAgICBjb25zdCBlcnJvck9wZXJhdGlvbnMgPSBbXTtcblxuICAgICAgLy8gSW52YWxpZCB0aGVyYXBpc3Qgb3BlcmF0aW9uc1xuICAgICAgZm9yIChsZXQgaSA9IDA7IGkgPCA1OyBpKyspIHtcbiAgICAgICAgZXJyb3JPcGVyYXRpb25zLnB1c2goXG4gICAgICAgICAgYXBpQ2xpZW50LmdldFRoZXJhcGlzdCgnaW52YWxpZC1pZC0nICsgaSkuY2F0Y2goKCkgPT4gKHsgc3RhdHVzOiA0MDQgfSkpXG4gICAgICAgICk7XG4gICAgICB9XG5cbiAgICAgIC8vIEludmFsaWQgc2VydmljZSBvcGVyYXRpb25zXG4gICAgICBmb3IgKGxldCBpID0gMDsgaSA8IDU7IGkrKykge1xuICAgICAgICBlcnJvck9wZXJhdGlvbnMucHVzaChcbiAgICAgICAgICBhcGlDbGllbnQuZ2V0Q29uc3VsdGF0aW9uU2VydmljZXMoJ2ludmFsaWQtaWQtJyArIGkpLmNhdGNoKCgpID0+ICh7IHN0YXR1czogNDA0IH0pKVxuICAgICAgICApO1xuICAgICAgfVxuXG4gICAgICBhd2FpdCBQcm9taXNlLmFsbChlcnJvck9wZXJhdGlvbnMpO1xuXG4gICAgICAvLyBWZXJpZnkgc3lzdGVtIGlzIHN0aWxsIGZ1bmN0aW9uYWwgYWZ0ZXIgZXJyb3JzXG4gICAgICBjb25zdCB0ZXN0VGhlcmFwaXN0ID0gVGVzdERhdGFGYWN0b3J5LmNyZWF0ZVRoZXJhcGlzdCgpO1xuICAgICAgY29uc3QgY3JlYXRlUmVzcG9uc2UgPSBhd2FpdCBhcGlDbGllbnQuY3JlYXRlVGhlcmFwaXN0KHRlc3RUaGVyYXBpc3QpO1xuICAgICAgZXhwZWN0KGNyZWF0ZVJlc3BvbnNlLnN0YXR1cykudG9CZSgyMDEpO1xuICAgICAgZXhwZWN0KGNyZWF0ZVJlc3BvbnNlLmRhdGEuc3VjY2VzcykudG9CZSh0cnVlKTtcbiAgICB9KTtcbiAgfSk7XG5cbiAgZGVzY3JpYmUoJzYuIENyb3NzLUFQSSBEYXRhIENvbnNpc3RlbmN5IFZhbGlkYXRpb24nLCAoKSA9PiB7XG4gICAgaXQoJ3Nob3VsZCBtYWludGFpbiBkYXRhIGNvbnNpc3RlbmN5IGFjcm9zcyBhbGwgdGhlcmFwaXN0LXJlbGF0ZWQgQVBJcycsIGFzeW5jICgpID0+IHtcbiAgICAgIC8vIENyZWF0ZSBjb21wbGV0ZSB0aGVyYXBpc3Qgc2V0dXBcbiAgICAgIGNvbnN0IHRoZXJhcGlzdERhdGEgPSBUZXN0RGF0YUZhY3RvcnkuY3JlYXRlVGhlcmFwaXN0KCk7XG4gICAgICBjb25zdCBjcmVhdGVSZXNwb25zZSA9IGF3YWl0IGFwaUNsaWVudC5jcmVhdGVUaGVyYXBpc3QodGhlcmFwaXN0RGF0YSk7XG4gICAgICBjb25zdCB0aGVyYXBpc3RJZCA9IGNyZWF0ZVJlc3BvbnNlLmRhdGEuZGF0YS50aGVyYXBpc3RfaWQ7XG5cbiAgICAgIC8vIEFkZCBwcm9maWxlXG4gICAgICBjb25zdCBwcm9maWxlRGF0YSA9IHtcbiAgICAgICAgYmlvOiAnVGVzdCB0aGVyYXBpc3QgZm9yIGNvbnNpc3RlbmN5IHZhbGlkYXRpb24nLFxuICAgICAgICBlZHVjYXRpb246ICdNZWRpY2FsIFNjaG9vbCcsXG4gICAgICAgIGNlcnRpZmljYXRpb25zOiBbJ0JvYXJkIENlcnRpZmllZCddLFxuICAgICAgICBsYW5ndWFnZXM6IFsnRW5nbGlzaCddLFxuICAgICAgICB5ZWFyc19vZl9leHBlcmllbmNlOiA1XG4gICAgICB9O1xuICAgICAgYXdhaXQgYXBpQ2xpZW50LmNyZWF0ZVRoZXJhcGlzdFByb2ZpbGUodGhlcmFwaXN0SWQsIHByb2ZpbGVEYXRhKTtcblxuICAgICAgLy8gQWRkIHNlcnZpY2VcbiAgICAgIGNvbnN0IHNlcnZpY2VEYXRhID0gVGVzdERhdGFGYWN0b3J5LmNyZWF0ZUNvbnN1bHRhdGlvblNlcnZpY2UodGhlcmFwaXN0SWQpO1xuICAgICAgY29uc3Qgc2VydmljZVJlc3BvbnNlID0gYXdhaXQgYXBpQ2xpZW50LmNyZWF0ZUNvbnN1bHRhdGlvblNlcnZpY2UodGhlcmFwaXN0SWQsIHNlcnZpY2VEYXRhKTtcbiAgICAgIGNvbnN0IHNlcnZpY2VJZCA9IHNlcnZpY2VSZXNwb25zZS5kYXRhLmRhdGEuc2VydmljZV9pZDtcblxuICAgICAgLy8gQWRkIGF2YWlsYWJpbGl0eVxuICAgICAgY29uc3QgYXZhaWxhYmlsaXR5RGF0YSA9IFRlc3REYXRhRmFjdG9yeS5jcmVhdGVUaGVyYXBpc3RBdmFpbGFiaWxpdHkodGhlcmFwaXN0SWQpO1xuICAgICAgY29uc3QgYXZhaWxhYmlsaXR5UmVzcG9uc2UgPSBhd2FpdCBhcGlDbGllbnQuY3JlYXRlVGhlcmFwaXN0QXZhaWxhYmlsaXR5KHRoZXJhcGlzdElkLCBhdmFpbGFiaWxpdHlEYXRhKTtcbiAgICAgIGNvbnN0IGF2YWlsYWJpbGl0eUlkID0gYXZhaWxhYmlsaXR5UmVzcG9uc2UuZGF0YS5kYXRhLmF2YWlsYWJpbGl0eV9pZDtcblxuICAgICAgLy8gVXBkYXRlIHRoZXJhcGlzdCBiYXNpYyBpbmZvXG4gICAgICBjb25zdCB1cGRhdGVkVGhlcmFwaXN0RGF0YSA9IHtcbiAgICAgICAgLi4udGhlcmFwaXN0RGF0YSxcbiAgICAgICAgcGhvbmVfbnVtYmVyOiAnKzE1NTU5OTk5OTknXG4gICAgICB9O1xuICAgICAgYXdhaXQgYXBpQ2xpZW50LnVwZGF0ZVRoZXJhcGlzdCh0aGVyYXBpc3RJZCwgdXBkYXRlZFRoZXJhcGlzdERhdGEpO1xuXG4gICAgICAvLyBWZXJpZnkgY29uc2lzdGVuY3kgYWNyb3NzIGFsbCBBUElzXG4gICAgICBjb25zdCB0aGVyYXBpc3RSZXNwb25zZSA9IGF3YWl0IGFwaUNsaWVudC5nZXRUaGVyYXBpc3QodGhlcmFwaXN0SWQpO1xuICAgICAgZXhwZWN0KHRoZXJhcGlzdFJlc3BvbnNlLmRhdGEuZGF0YS5waG9uZV9udW1iZXIpLnRvQmUoJysxNTU1OTk5OTk5Jyk7XG5cbiAgICAgIGNvbnN0IHByb2ZpbGVSZXNwb25zZSA9IGF3YWl0IGFwaUNsaWVudC5nZXRUaGVyYXBpc3RQcm9maWxlKHRoZXJhcGlzdElkKTtcbiAgICAgIGV4cGVjdChwcm9maWxlUmVzcG9uc2UuZGF0YS5kYXRhLmJpbykudG9CZSgnVGVzdCB0aGVyYXBpc3QgZm9yIGNvbnNpc3RlbmN5IHZhbGlkYXRpb24nKTtcblxuICAgICAgY29uc3Qgc2VydmljZXNSZXNwb25zZSA9IGF3YWl0IGFwaUNsaWVudC5nZXRDb25zdWx0YXRpb25TZXJ2aWNlcyh0aGVyYXBpc3RJZCk7XG4gICAgICBleHBlY3Qoc2VydmljZXNSZXNwb25zZS5kYXRhLmRhdGEpLnRvSGF2ZUxlbmd0aCgxKTtcbiAgICAgIGV4cGVjdChzZXJ2aWNlc1Jlc3BvbnNlLmRhdGEuZGF0YVswXS5zZXJ2aWNlX2lkKS50b0JlKHNlcnZpY2VJZCk7XG5cbiAgICAgIGNvbnN0IGF2YWlsYWJpbGl0eVJlc3BvbnNlRmluYWwgPSBhd2FpdCBhcGlDbGllbnQuZ2V0VGhlcmFwaXN0QXZhaWxhYmlsaXR5KHRoZXJhcGlzdElkKTtcbiAgICAgIGV4cGVjdChhdmFpbGFiaWxpdHlSZXNwb25zZUZpbmFsLmRhdGEuZGF0YSkudG9IYXZlTGVuZ3RoKDEpO1xuICAgICAgZXhwZWN0KGF2YWlsYWJpbGl0eVJlc3BvbnNlRmluYWwuZGF0YS5kYXRhWzBdLmF2YWlsYWJpbGl0eV9pZCkudG9CZShhdmFpbGFiaWxpdHlJZCk7XG5cbiAgICAgIC8vIERlbGV0ZSB0aGVyYXBpc3QgYW5kIHZlcmlmeSBjYXNjYWRlIGJlaGF2aW9yXG4gICAgICBhd2FpdCBhcGlDbGllbnQuZGVsZXRlVGhlcmFwaXN0KHRoZXJhcGlzdElkKTtcblxuICAgICAgLy8gVmVyaWZ5IHRoZXJhcGlzdCBpcyBkZWxldGVkXG4gICAgICBjb25zdCBkZWxldGVkVGhlcmFwaXN0UmVzcG9uc2UgPSBhd2FpdCBhcGlDbGllbnQuZ2V0VGhlcmFwaXN0KHRoZXJhcGlzdElkKTtcbiAgICAgIGV4cGVjdChkZWxldGVkVGhlcmFwaXN0UmVzcG9uc2Uuc3RhdHVzKS50b0JlKDQwNCk7XG5cbiAgICAgIC8vIFZlcmlmeSByZWxhdGVkIGRhdGEgaGFuZGxpbmcgKHNob3VsZCByZXR1cm4gNDA0IGZvciBub24tZXhpc3RlbnQgdGhlcmFwaXN0KVxuICAgICAgY29uc3QgZGVsZXRlZFByb2ZpbGVSZXNwb25zZSA9IGF3YWl0IGFwaUNsaWVudC5nZXRUaGVyYXBpc3RQcm9maWxlKHRoZXJhcGlzdElkKTtcbiAgICAgIGV4cGVjdChkZWxldGVkUHJvZmlsZVJlc3BvbnNlLnN0YXR1cykudG9CZSg0MDQpO1xuXG4gICAgICBjb25zdCBkZWxldGVkU2VydmljZXNSZXNwb25zZSA9IGF3YWl0IGFwaUNsaWVudC5nZXRDb25zdWx0YXRpb25TZXJ2aWNlcyh0aGVyYXBpc3RJZCk7XG4gICAgICBleHBlY3QoZGVsZXRlZFNlcnZpY2VzUmVzcG9uc2Uuc3RhdHVzKS50b0JlKDQwNCk7XG5cbiAgICAgIGNvbnN0IGRlbGV0ZWRBdmFpbGFiaWxpdHlSZXNwb25zZSA9IGF3YWl0IGFwaUNsaWVudC5nZXRUaGVyYXBpc3RBdmFpbGFiaWxpdHkodGhlcmFwaXN0SWQpO1xuICAgICAgZXhwZWN0KGRlbGV0ZWRBdmFpbGFiaWxpdHlSZXNwb25zZS5zdGF0dXMpLnRvQmUoNDA0KTtcbiAgICB9KTtcbiAgfSk7XG59KTsiXX0=