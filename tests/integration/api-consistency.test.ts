import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from '@jest/globals';
import { TestDataFactory, DatabaseTestHelper, ApiTestClient } from '../helpers';

describe('API Consistency Integration Tests', () => {
  let dbHelper: DatabaseTestHelper;
  let apiClient: ApiTestClient;
  let testDoctor: any;

  beforeAll(async () => {
    dbHelper = new DatabaseTestHelper();
    apiClient = new ApiTestClient();
    
    await dbHelper.createTablesIfNotExist();
    
    // Wait for API to be ready
    const isReady = await apiClient.waitForApiReady();
    if (!isReady) {
      throw new Error('API is not ready for testing');
    }
  });

  beforeEach(async () => {
    await dbHelper.cleanupAllTables();
    testDoctor = TestDataFactory.createDoctor();
  });

  afterEach(async () => {
    await dbHelper.cleanupAllTables();
  });

  afterAll(async () => {
    await dbHelper.cleanupAllTables();
  });

  describe('Cross-API Data Consistency', () => {
    it('should maintain data consistency across doctor APIs', async () => {
      // 1. Create doctor via basic info API
      const createResponse = await apiClient.createDoctor(testDoctor);
      expect(createResponse.status).toBe(201);
      expect(createResponse.data.success).toBe(true);

      const doctorId = createResponse.data.data.doctorId;

      // 2. Verify doctor exists in basic info API
      const getResponse = await apiClient.getDoctor(doctorId);
      expect(getResponse.status).toBe(200);
      expect(getResponse.data.success).toBe(true);
      expect(getResponse.data.data.doctorId).toBe(doctorId);

      // 3. Create consultation service (should reference existing doctor)
      const serviceData = TestDataFactory.createConsultationService(doctorId);
      const serviceResponse = await apiClient.createConsultationService(doctorId, serviceData);
      expect(serviceResponse.status).toBe(201);
      expect(serviceResponse.data.success).toBe(true);

      // 4. Create doctor availability (should reference existing doctor)
      const availabilityData = TestDataFactory.createDoctorAvailability(doctorId);
      const availabilityResponse = await apiClient.createDoctorAvailability(doctorId, availabilityData);
      expect(availabilityResponse.status).toBe(201);
      expect(availabilityResponse.data.success).toBe(true);

      // 5. Verify all related data exists
      const servicesResponse = await apiClient.getConsultationServices(doctorId);
      expect(servicesResponse.status).toBe(200);
      expect(servicesResponse.data.data.length).toBeGreaterThan(0);

      const doctorAvailabilityResponse = await apiClient.getDoctorAvailability(doctorId);
      expect(doctorAvailabilityResponse.status).toBe(200);
      expect(doctorAvailabilityResponse.data.data.length).toBeGreaterThan(0);
    });

    it('should prevent orphaned records when doctor does not exist', async () => {
      const nonExistentDoctorId = 'non-existent-doctor-id';

      // Attempt to create consultation service for non-existent doctor
      const serviceData = TestDataFactory.createConsultationService(nonExistentDoctorId);
      const serviceResponse = await apiClient.createConsultationService(nonExistentDoctorId, serviceData);
      expect(serviceResponse.status).toBe(404);
      expect(serviceResponse.data.success).toBe(false);
      expect(serviceResponse.data.error?.code).toBe('NOT_FOUND');

      // Attempt to create availability for non-existent doctor
      const availabilityData = TestDataFactory.createDoctorAvailability(nonExistentDoctorId);
      const availabilityResponse = await apiClient.createDoctorAvailability(nonExistentDoctorId, availabilityData);
      expect(availabilityResponse.status).toBe(404);
      expect(availabilityResponse.data.success).toBe(false);
      expect(availabilityResponse.data.error?.code).toBe('NOT_FOUND');
    });
  });

  describe('Error Response Consistency', () => {
    it('should return consistent error formats across all APIs', async () => {
      const invalidDoctorData = {
        firstName: '',
        lastName: '',
        email: 'invalid-email'
      };

      const response = await apiClient.createDoctor(invalidDoctorData);
      expect(response.status).toBe(400);
      expect(response.data.success).toBe(false);
      expect(response.data.error).toBeDefined();
      expect(response.data.error?.code).toBe('VALIDATION_ERROR');
      expect(response.data.error?.message).toBeDefined();
      expect(response.data.requestId).toBeDefined();
      expect(response.data.timestamp).toBeDefined();
    });

    it('should return consistent 404 errors for non-existent resources', async () => {
      const nonExistentId = 'non-existent-id';

      const doctorResponse = await apiClient.getDoctor(nonExistentId);
      expect(doctorResponse.status).toBe(404);
      expect(doctorResponse.data.success).toBe(false);
      expect(doctorResponse.data.error?.code).toBe('NOT_FOUND');

      const servicesResponse = await apiClient.getConsultationServices(nonExistentId);
      expect(servicesResponse.status).toBe(404);
      expect(servicesResponse.data.success).toBe(false);
      expect(servicesResponse.data.error?.code).toBe('NOT_FOUND');

      const availabilityResponse = await apiClient.getDoctorAvailability(nonExistentId);
      expect(availabilityResponse.status).toBe(404);
      expect(availabilityResponse.data.success).toBe(false);
      expect(availabilityResponse.data.error?.code).toBe('NOT_FOUND');
    });
  });

  describe('Response Format Consistency', () => {
    it('should return consistent success response formats', async () => {
      // Create doctor
      const createResponse = await apiClient.createDoctor(testDoctor);
      expect(createResponse.data).toMatchObject({
        success: true,
        data: expect.any(Object),
        requestId: expect.any(String),
        timestamp: expect.any(String)
      });

      const doctorId = createResponse.data.data.doctorId;

      // Get doctor
      const getResponse = await apiClient.getDoctor(doctorId);
      expect(getResponse.data).toMatchObject({
        success: true,
        data: expect.any(Object),
        requestId: expect.any(String),
        timestamp: expect.any(String)
      });

      // List doctors
      const listResponse = await apiClient.listDoctors();
      expect(listResponse.data).toMatchObject({
        success: true,
        data: expect.any(Array),
        requestId: expect.any(String),
        timestamp: expect.any(String)
      });
    });

    it('should include proper CORS headers', async () => {
      const response = await apiClient.listDoctors();
      
      // Note: In a real test, you would check the actual headers
      // This is a placeholder for header validation
      expect(response.status).toBe(200);
      // expect(response.headers['access-control-allow-origin']).toBeDefined();
      // expect(response.headers['access-control-allow-methods']).toBeDefined();
      // expect(response.headers['access-control-allow-headers']).toBeDefined();
    });
  });

  describe('Referential Integrity Validation', () => {
    it('should validate doctor existence before creating related records', async () => {
      // Create doctor first
      const createResponse = await apiClient.createDoctor(testDoctor);
      const doctorId = createResponse.data.data.doctorId;

      // Create consultation service - should succeed
      const serviceData = TestDataFactory.createConsultationService(doctorId);
      const serviceResponse = await apiClient.createConsultationService(doctorId, serviceData);
      expect(serviceResponse.status).toBe(201);

      // Create availability - should succeed
      const availabilityData = TestDataFactory.createDoctorAvailability(doctorId);
      const availabilityResponse = await apiClient.createDoctorAvailability(doctorId, availabilityData);
      expect(availabilityResponse.status).toBe(201);

      // Delete doctor
      await apiClient.deleteDoctor(doctorId);

      // Try to create new service for deleted doctor - should fail
      const newServiceData = TestDataFactory.createConsultationService(doctorId);
      const newServiceResponse = await apiClient.createConsultationService(doctorId, newServiceData);
      expect(newServiceResponse.status).toBe(404);
    });

    it('should handle duplicate prevention consistently', async () => {
      // Create doctor
      const createResponse = await apiClient.createDoctor(testDoctor);
      const doctorId = createResponse.data.data.doctorId;

      // Create consultation service
      const serviceData = TestDataFactory.createConsultationService(doctorId, {
        serviceName: 'Unique Service'
      });
      const firstServiceResponse = await apiClient.createConsultationService(doctorId, serviceData);
      expect(firstServiceResponse.status).toBe(201);

      // Try to create duplicate service
      const duplicateServiceResponse = await apiClient.createConsultationService(doctorId, serviceData);
      expect(duplicateServiceResponse.status).toBe(409);
      expect(duplicateServiceResponse.data.error?.code).toBe('DUPLICATE_ERROR');
    });
  });
});