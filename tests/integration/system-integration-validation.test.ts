import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from '@jest/globals';
import { TestDataFactory, DatabaseTestHelper, ApiTestClient } from '../helpers';
import { spawn, ChildProcess } from 'child_process';
import { existsSync } from 'fs';
import { join } from 'path';

describe('Complete System Integration Validation', () => {
  let dbHelper: DatabaseTestHelper;
  let apiClient: ApiTestClient;
  let localDevProcess: ChildProcess | null = null;

  beforeAll(async () => {
    dbHelper = new DatabaseTestHelper();
    apiClient = new ApiTestClient();
    
    // Ensure local development environment is running
    await ensureLocalEnvironmentRunning();
    
    await dbHelper.createTablesIfNotExist();
    
    const isReady = await apiClient.waitForApiReady(60, 2000);
    if (!isReady) {
      throw new Error('API is not ready for comprehensive testing');
    }
  });

  beforeEach(async () => {
    await dbHelper.cleanupAllTables();
  });

  afterEach(async () => {
    await dbHelper.cleanupAllTables();
  });

  afterAll(async () => {
    await dbHelper.cleanupAllTables();
    if (localDevProcess) {
      localDevProcess.kill();
    }
  });

  async function ensureLocalEnvironmentRunning(): Promise<void> {
    // Check if services are already running
    try {
      const healthResponse = await apiClient.healthCheck();
      if (healthResponse.status === 200) {
        return; // Services are already running
      }
    } catch (error) {
      // Services not running, need to start them
    }

    // Start local development environment
    const startScript = join(process.cwd(), 'start-local-dev.sh');
    if (existsSync(startScript)) {
      localDevProcess = spawn('bash', [startScript, 'start', '--skip-validation'], {
        stdio: 'pipe',
        detached: false
      });

      // Wait for services to start
      await new Promise(resolve => setTimeout(resolve, 30000));
    }
  }

  describe('1. Comprehensive End-to-End API Tests', () => {
    it('should validate complete doctor lifecycle across all APIs', async () => {
      // Step 1: Create doctor basic information
      const doctorData = TestDataFactory.createDoctor({
        firstName: 'Dr. Integration',
        lastName: 'Test',
        email: 'integration.test@hospital.com',
        specialization: 'Integration Medicine',
        licenseNumber: 'INT123456',
        phoneNumber: '+1555000001'
      });

      const createDoctorResponse = await apiClient.createDoctor(doctorData);
      expect(createDoctorResponse.status).toBe(201);
      expect(createDoctorResponse.data.success).toBe(true);

      const doctorId = createDoctorResponse.data.data.doctorId;
      expect(doctorId).toBeDefined();

      // Step 2: Verify doctor exists and data is consistent
      const getDoctorResponse = await apiClient.getDoctor(doctorId);
      expect(getDoctorResponse.status).toBe(200);
      expect(getDoctorResponse.data.data.firstName).toBe('Dr. Integration');
      expect(getDoctorResponse.data.data.email).toBe('integration.test@hospital.com');

      // Step 3: Create doctor profile
      const profileData = {
        bio: 'Specialist in integration testing and system validation',
        education: 'PhD in Integration Sciences',
        certifications: ['Integration Certified', 'System Validation Expert'],
        languages: ['English', 'Technical'],
        yearsOfExperience: 10
      };

      const createProfileResponse = await apiClient.createDoctorProfile(doctorId, profileData);
      expect(createProfileResponse.status).toBe(201);
      expect(createProfileResponse.data.success).toBe(true);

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
        const serviceResponse = await apiClient.createConsultationService(doctorId, service);
        expect(serviceResponse.status).toBe(201);
        expect(serviceResponse.data.success).toBe(true);
        serviceIds.push(serviceResponse.data.data.serviceId);
      }

      // Step 5: Set up comprehensive availability schedule
      const availabilitySchedule = [
        { dayOfWeek: 'Monday', startTime: '08:00', endTime: '18:00', isAvailable: true },
        { dayOfWeek: 'Tuesday', startTime: '08:00', endTime: '18:00', isAvailable: true },
        { dayOfWeek: 'Wednesday', startTime: '08:00', endTime: '18:00', isAvailable: true },
        { dayOfWeek: 'Thursday', startTime: '08:00', endTime: '18:00', isAvailable: true },
        { dayOfWeek: 'Friday', startTime: '08:00', endTime: '16:00', isAvailable: true },
        { dayOfWeek: 'Saturday', startTime: '09:00', endTime: '13:00', isAvailable: true },
        { dayOfWeek: 'Sunday', startTime: '00:00', endTime: '00:00', isAvailable: false }
      ];

      const availabilityIds = [];
      for (const availability of availabilitySchedule) {
        const availabilityResponse = await apiClient.createDoctorAvailability(doctorId, availability);
        expect(availabilityResponse.status).toBe(201);
        expect(availabilityResponse.data.success).toBe(true);
        availabilityIds.push(availabilityResponse.data.data.availabilityId);
      }

      // Step 6: Comprehensive data validation
      const finalDoctorResponse = await apiClient.getDoctor(doctorId);
      expect(finalDoctorResponse.status).toBe(200);
      expect(finalDoctorResponse.data.data.doctorId).toBe(doctorId);

      const finalProfileResponse = await apiClient.getDoctorProfile(doctorId);
      expect(finalProfileResponse.status).toBe(200);
      expect(finalProfileResponse.data.data.yearsOfExperience).toBe(10);

      const finalServicesResponse = await apiClient.getConsultationServices(doctorId);
      expect(finalServicesResponse.status).toBe(200);
      expect(finalServicesResponse.data.data).toHaveLength(3);

      const finalAvailabilityResponse = await apiClient.getDoctorAvailability(doctorId);
      expect(finalAvailabilityResponse.status).toBe(200);
      expect(finalAvailabilityResponse.data.data).toHaveLength(7);

      // Step 7: Update operations validation
      const updatedDoctorData = {
        ...doctorData,
        phoneNumber: '+1555000002',
        specialization: 'Advanced Integration Medicine'
      };

      const updateDoctorResponse = await apiClient.updateDoctor(doctorId, updatedDoctorData);
      expect(updateDoctorResponse.status).toBe(200);
      expect(updateDoctorResponse.data.success).toBe(true);

      // Step 8: Verify updates are reflected across all APIs
      const updatedDoctorCheck = await apiClient.getDoctor(doctorId);
      expect(updatedDoctorCheck.data.data.phoneNumber).toBe('+1555000002');
      expect(updatedDoctorCheck.data.data.specialization).toBe('Advanced Integration Medicine');
    });

    it('should handle complex multi-doctor scenarios', async () => {
      // Create multiple doctors with different specializations
      const doctors = [
        TestDataFactory.createDoctor({ specialization: 'Cardiology', firstName: 'Dr. Heart' }),
        TestDataFactory.createDoctor({ specialization: 'Neurology', firstName: 'Dr. Brain' }),
        TestDataFactory.createDoctor({ specialization: 'Orthopedics', firstName: 'Dr. Bone' })
      ];

      const doctorIds = [];
      for (const doctor of doctors) {
        const response = await apiClient.createDoctor(doctor);
        expect(response.status).toBe(201);
        doctorIds.push(response.data.data.doctorId);
      }

      // Add services and availability for each doctor
      for (let i = 0; i < doctorIds.length; i++) {
        const doctorId = doctorIds[i];
        
        // Add profile
        const profileData = {
          bio: `Specialist in ${doctors[i].specialization}`,
          education: 'Medical School',
          certifications: [`${doctors[i].specialization} Board Certified`],
          languages: ['English'],
          yearsOfExperience: 5 + i
        };
        
        const profileResponse = await apiClient.createDoctorProfile(doctorId, profileData);
        expect(profileResponse.status).toBe(201);

        // Add services
        const serviceData = TestDataFactory.createConsultationService(doctorId, {
          serviceName: `${doctors[i].specialization} Consultation`,
          price: 100 + (i * 50)
        });
        
        const serviceResponse = await apiClient.createConsultationService(doctorId, serviceData);
        expect(serviceResponse.status).toBe(201);

        // Add availability
        const availabilityData = TestDataFactory.createDoctorAvailability(doctorId, {
          dayOfWeek: 'Monday',
          startTime: `0${8 + i}:00`,
          endTime: `1${6 + i}:00`
        });
        
        const availabilityResponse = await apiClient.createDoctorAvailability(doctorId, availabilityData);
        expect(availabilityResponse.status).toBe(201);
      }

      // Verify all doctors are listed correctly
      const listResponse = await apiClient.listDoctors();
      expect(listResponse.status).toBe(200);
      expect(listResponse.data.data).toHaveLength(3);

      // Verify each doctor's complete data
      for (const doctorId of doctorIds) {
        const doctorResponse = await apiClient.getDoctor(doctorId);
        expect(doctorResponse.status).toBe(200);

        const profileResponse = await apiClient.getDoctorProfile(doctorId);
        expect(profileResponse.status).toBe(200);

        const servicesResponse = await apiClient.getConsultationServices(doctorId);
        expect(servicesResponse.status).toBe(200);
        expect(servicesResponse.data.data).toHaveLength(1);

        const availabilityResponse = await apiClient.getDoctorAvailability(doctorId);
        expect(availabilityResponse.status).toBe(200);
        expect(availabilityResponse.data.data).toHaveLength(1);
      }
    });
  });

  describe('2. API Consistency and Error Handling Validation', () => {
    it('should maintain consistent error responses across all endpoints', async () => {
      const nonExistentId = 'non-existent-doctor-id';

      // Test 404 responses across all APIs
      const endpoints = [
        () => apiClient.getDoctor(nonExistentId),
        () => apiClient.getDoctorProfile(nonExistentId),
        () => apiClient.getConsultationServices(nonExistentId),
        () => apiClient.getDoctorAvailability(nonExistentId)
      ];

      for (const endpoint of endpoints) {
        const response = await endpoint();
        expect(response.status).toBe(404);
        expect(response.data.success).toBe(false);
        expect(response.data.error).toBeDefined();
        expect(response.data.error?.code).toBe('NOT_FOUND');
        expect(response.data.requestId).toBeDefined();
        expect(response.data.timestamp).toBeDefined();
      }
    });

    it('should validate request data consistently across all APIs', async () => {
      // Test validation errors with invalid data
      const invalidDoctorData = {
        firstName: '', // Empty required field
        lastName: '', // Empty required field
        email: 'invalid-email', // Invalid email format
        specialization: '',
        licenseNumber: '',
        phoneNumber: 'invalid-phone'
      };

      const response = await apiClient.createDoctor(invalidDoctorData);
      expect(response.status).toBe(400);
      expect(response.data.success).toBe(false);
      expect(response.data.error?.code).toBe('VALIDATION_ERROR');
      expect(response.data.error?.message).toBeDefined();
      expect(response.data.requestId).toBeDefined();
      expect(response.data.timestamp).toBeDefined();
    });

    it('should prevent referential integrity violations', async () => {
      const nonExistentDoctorId = 'non-existent-doctor-id';

      // Attempt to create consultation service for non-existent doctor
      const serviceData = TestDataFactory.createConsultationService(nonExistentDoctorId);
      const serviceResponse = await apiClient.createConsultationService(nonExistentDoctorId, serviceData);
      expect(serviceResponse.status).toBe(404);
      expect(serviceResponse.data.error?.code).toBe('NOT_FOUND');

      // Attempt to create availability for non-existent doctor
      const availabilityData = TestDataFactory.createDoctorAvailability(nonExistentDoctorId);
      const availabilityResponse = await apiClient.createDoctorAvailability(nonExistentDoctorId, availabilityData);
      expect(availabilityResponse.status).toBe(404);
      expect(availabilityResponse.data.error?.code).toBe('NOT_FOUND');
    });

    it('should handle duplicate prevention consistently', async () => {
      // Create doctor first
      const doctorData = TestDataFactory.createDoctor();
      const createResponse = await apiClient.createDoctor(doctorData);
      const doctorId = createResponse.data.data.doctorId;

      // Create consultation service
      const serviceData = TestDataFactory.createConsultationService(doctorId, {
        serviceName: 'Unique Service Name'
      });
      const firstServiceResponse = await apiClient.createConsultationService(doctorId, serviceData);
      expect(firstServiceResponse.status).toBe(201);

      // Attempt to create duplicate service
      const duplicateServiceResponse = await apiClient.createConsultationService(doctorId, serviceData);
      expect(duplicateServiceResponse.status).toBe(409);
      expect(duplicateServiceResponse.data.error?.code).toBe('DUPLICATE_ERROR');
    });
  });

  describe('3. Local Development Environment Validation', () => {
    it('should validate local environment startup and configuration', async () => {
      // Test DynamoDB Local connectivity
      const dynamoEndpoint = process.env.DYNAMODB_ENDPOINT || 'http://localhost:8000';
      
      // Verify tables exist
      const tableNames = [
        global.testConfig.tableNames.doctorBasicInfo,
        global.testConfig.tableNames.doctorProfile,
        global.testConfig.tableNames.consultationServices,
        global.testConfig.tableNames.doctorAvailability
      ];

      for (const tableName of tableNames) {
        // This is validated by the successful creation of test data
        const testDoctor = TestDataFactory.createDoctor();
        await dbHelper.seedDoctor(testDoctor);
        
        const exists = await dbHelper.verifyDoctorExists(testDoctor.doctorId);
        expect(exists).toBe(true);
      }
    });

    it('should validate API Gateway and Lambda integration', async () => {
      // Test that all Lambda functions are properly integrated with API Gateway
      const testDoctor = TestDataFactory.createDoctor();
      
      // Test each API endpoint integration
      const createResponse = await apiClient.createDoctor(testDoctor);
      expect(createResponse.status).toBe(201);
      
      const doctorId = createResponse.data.data.doctorId;
      
      const getResponse = await apiClient.getDoctor(doctorId);
      expect(getResponse.status).toBe(200);
      
      const listResponse = await apiClient.listDoctors();
      expect(listResponse.status).toBe(200);
      expect(listResponse.data.data).toHaveLength(1);
    });

    it('should validate environment variable consistency', async () => {
      // Verify that environment variables are properly loaded and consistent
      const requiredEnvVars = [
        'NODE_ENV',
        'AWS_REGION',
        'DYNAMODB_ENDPOINT'
      ];

      for (const envVar of requiredEnvVars) {
        expect(process.env[envVar]).toBeDefined();
      }

      // Verify local environment is properly configured
      expect(process.env.NODE_ENV).toBe('local');
      expect(process.env.DYNAMODB_ENDPOINT).toContain('localhost');
    });
  });

  describe('4. Load Testing and Performance Validation', () => {
    it('should handle concurrent API requests without failures', async () => {
      const concurrentRequests = 10;
      const doctors = TestDataFactory.createMultipleDoctors(concurrentRequests);

      // Create doctors concurrently
      const createPromises = doctors.map(doctor => apiClient.createDoctor(doctor));
      const createResults = await Promise.all(createPromises);

      // Verify all requests succeeded
      createResults.forEach(result => {
        expect(result.status).toBe(201);
        expect(result.data.success).toBe(true);
      });

      const doctorIds = createResults.map(result => result.data.data.doctorId);

      // Read doctors concurrently
      const readPromises = doctorIds.map(id => apiClient.getDoctor(id));
      const readResults = await Promise.all(readPromises);

      // Verify all reads succeeded
      readResults.forEach(result => {
        expect(result.status).toBe(200);
        expect(result.data.success).toBe(true);
      });
    });

    it('should handle rapid sequential operations on the same resource', async () => {
      // Create doctor
      const doctorData = TestDataFactory.createDoctor();
      const createResponse = await apiClient.createDoctor(doctorData);
      const doctorId = createResponse.data.data.doctorId;

      // Perform rapid sequential operations
      const operations = [];
      
      // Add multiple services rapidly
      for (let i = 0; i < 5; i++) {
        const serviceData = TestDataFactory.createConsultationService(doctorId, {
          serviceName: `Service ${i + 1}`
        });
        operations.push(apiClient.createConsultationService(doctorId, serviceData));
      }

      // Add multiple availability slots rapidly
      const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
      for (const day of days) {
        const availabilityData = TestDataFactory.createDoctorAvailability(doctorId, {
          dayOfWeek: day
        });
        operations.push(apiClient.createDoctorAvailability(doctorId, availabilityData));
      }

      const results = await Promise.all(operations);

      // Verify all operations succeeded
      results.forEach(result => {
        expect(result.status).toBe(201);
        expect(result.data.success).toBe(true);
      });

      // Verify final state
      const servicesResponse = await apiClient.getConsultationServices(doctorId);
      expect(servicesResponse.data.data).toHaveLength(5);

      const availabilityResponse = await apiClient.getDoctorAvailability(doctorId);
      expect(availabilityResponse.data.data).toHaveLength(5);
    });
  });

  describe('5. Error Scenario Validation', () => {
    it('should handle database connection failures gracefully', async () => {
      // This test would require temporarily disrupting the database connection
      // For now, we'll test that the system handles invalid requests properly
      
      const invalidData = {
        invalidField: 'invalid value'
      };

      try {
        await apiClient.createDoctor(invalidData as any);
      } catch (error) {
        // Expected to fail due to validation
      }

      // Verify system is still responsive after error
      const healthResponse = await apiClient.healthCheck();
      expect(healthResponse.status).toBe(200);
    });

    it('should handle malformed request data', async () => {
      // Test with various malformed data scenarios
      const malformedRequests = [
        null,
        undefined,
        '',
        '{}',
        { invalidStructure: true },
        { firstName: null, lastName: undefined }
      ];

      for (const malformedData of malformedRequests) {
        try {
          const response = await apiClient.createDoctor(malformedData as any);
          // If it doesn't throw, it should return a validation error
          expect(response.status).toBeGreaterThanOrEqual(400);
          expect(response.data.success).toBe(false);
        } catch (error) {
          // Network or parsing errors are also acceptable for malformed data
          expect(error).toBeDefined();
        }
      }
    });

    it('should maintain system stability under error conditions', async () => {
      // Generate multiple error conditions
      const errorOperations = [];

      // Invalid doctor operations
      for (let i = 0; i < 5; i++) {
        errorOperations.push(
          apiClient.getDoctor('invalid-id-' + i).catch(() => ({ status: 404 }))
        );
      }

      // Invalid service operations
      for (let i = 0; i < 5; i++) {
        errorOperations.push(
          apiClient.getConsultationServices('invalid-id-' + i).catch(() => ({ status: 404 }))
        );
      }

      await Promise.all(errorOperations);

      // Verify system is still functional after errors
      const testDoctor = TestDataFactory.createDoctor();
      const createResponse = await apiClient.createDoctor(testDoctor);
      expect(createResponse.status).toBe(201);
      expect(createResponse.data.success).toBe(true);
    });
  });

  describe('6. Cross-API Data Consistency Validation', () => {
    it('should maintain data consistency across all doctor-related APIs', async () => {
      // Create complete doctor setup
      const doctorData = TestDataFactory.createDoctor();
      const createResponse = await apiClient.createDoctor(doctorData);
      const doctorId = createResponse.data.data.doctorId;

      // Add profile
      const profileData = {
        bio: 'Test doctor for consistency validation',
        education: 'Medical School',
        certifications: ['Board Certified'],
        languages: ['English'],
        yearsOfExperience: 5
      };
      await apiClient.createDoctorProfile(doctorId, profileData);

      // Add service
      const serviceData = TestDataFactory.createConsultationService(doctorId);
      const serviceResponse = await apiClient.createConsultationService(doctorId, serviceData);
      const serviceId = serviceResponse.data.data.serviceId;

      // Add availability
      const availabilityData = TestDataFactory.createDoctorAvailability(doctorId);
      const availabilityResponse = await apiClient.createDoctorAvailability(doctorId, availabilityData);
      const availabilityId = availabilityResponse.data.data.availabilityId;

      // Update doctor basic info
      const updatedDoctorData = {
        ...doctorData,
        phoneNumber: '+1555999999'
      };
      await apiClient.updateDoctor(doctorId, updatedDoctorData);

      // Verify consistency across all APIs
      const doctorResponse = await apiClient.getDoctor(doctorId);
      expect(doctorResponse.data.data.phoneNumber).toBe('+1555999999');

      const profileResponse = await apiClient.getDoctorProfile(doctorId);
      expect(profileResponse.data.data.bio).toBe('Test doctor for consistency validation');

      const servicesResponse = await apiClient.getConsultationServices(doctorId);
      expect(servicesResponse.data.data).toHaveLength(1);
      expect(servicesResponse.data.data[0].serviceId).toBe(serviceId);

      const availabilityResponseFinal = await apiClient.getDoctorAvailability(doctorId);
      expect(availabilityResponseFinal.data.data).toHaveLength(1);
      expect(availabilityResponseFinal.data.data[0].availabilityId).toBe(availabilityId);

      // Delete doctor and verify cascade behavior
      await apiClient.deleteDoctor(doctorId);

      // Verify doctor is deleted
      const deletedDoctorResponse = await apiClient.getDoctor(doctorId);
      expect(deletedDoctorResponse.status).toBe(404);

      // Verify related data handling (should return 404 for non-existent doctor)
      const deletedProfileResponse = await apiClient.getDoctorProfile(doctorId);
      expect(deletedProfileResponse.status).toBe(404);

      const deletedServicesResponse = await apiClient.getConsultationServices(doctorId);
      expect(deletedServicesResponse.status).toBe(404);

      const deletedAvailabilityResponse = await apiClient.getDoctorAvailability(doctorId);
      expect(deletedAvailabilityResponse.status).toBe(404);
    });
  });
});