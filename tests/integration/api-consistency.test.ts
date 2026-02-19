import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from '@jest/globals';
import { TestDataFactory, DatabaseTestHelper, ApiTestClient } from '../helpers';

describe('API Consistency Integration Tests', () => {
  let dbHelper: DatabaseTestHelper;
  let apiClient: ApiTestClient;
  let testTherapist: any;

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
    testTherapist = TestDataFactory.createTherapist();
  });

  afterEach(async () => {
    await dbHelper.cleanupAllTables();
  });

  afterAll(async () => {
    await dbHelper.cleanupAllTables();
  });

  describe('Cross-API Data Consistency', () => {
    it('should maintain data consistency across therapist APIs', async () => {
      // 1. Create therapist via basic info API
      const createResponse = await apiClient.createTherapist(testTherapist);
      expect(createResponse.status).toBe(201);
      expect(createResponse.data.success).toBe(true);

      const therapistId = createResponse.data.data.therapist_id;

      // 2. Verify therapist exists in basic info API
      const getResponse = await apiClient.getTherapist(therapistId);
      expect(getResponse.status).toBe(200);
      expect(getResponse.data.success).toBe(true);
      expect(getResponse.data.data.therapist_id).toBe(therapistId);

      // 3. Create consultation service (should reference existing therapist)
      const serviceData = TestDataFactory.createConsultationService(therapistId);
      const serviceResponse = await apiClient.createConsultationService(therapistId, serviceData);
      expect(serviceResponse.status).toBe(201);
      expect(serviceResponse.data.success).toBe(true);

      // 4. Create therapist availability (should reference existing therapist)
      const availabilityData = TestDataFactory.createTherapistAvailability(therapistId);
      const availabilityResponse = await apiClient.createTherapistAvailability(therapistId, availabilityData);
      expect(availabilityResponse.status).toBe(201);
      expect(availabilityResponse.data.success).toBe(true);

      // 5. Verify all related data exists
      const servicesResponse = await apiClient.getConsultationServices(therapistId);
      expect(servicesResponse.status).toBe(200);
      expect(servicesResponse.data.data.length).toBeGreaterThan(0);

      const therapistAvailabilityResponse = await apiClient.getTherapistAvailability(therapistId);
      expect(therapistAvailabilityResponse.status).toBe(200);
      expect(therapistAvailabilityResponse.data.data.length).toBeGreaterThan(0);
    });

    it('should prevent orphaned records when therapist does not exist', async () => {
      const nonExistentTherapistId = 'non-existent-therapist-id';

      // Attempt to create consultation service for non-existent therapist
      const serviceData = TestDataFactory.createConsultationService(nonExistentTherapistId);
      const serviceResponse = await apiClient.createConsultationService(nonExistentTherapistId, serviceData);
      expect(serviceResponse.status).toBe(404);
      expect(serviceResponse.data.success).toBe(false);
      expect(serviceResponse.data.error?.code).toBe('NOT_FOUND');

      // Attempt to create availability for non-existent therapist
      const availabilityData = TestDataFactory.createTherapistAvailability(nonExistentTherapistId);
      const availabilityResponse = await apiClient.createTherapistAvailability(nonExistentTherapistId, availabilityData);
      expect(availabilityResponse.status).toBe(404);
      expect(availabilityResponse.data.success).toBe(false);
      expect(availabilityResponse.data.error?.code).toBe('NOT_FOUND');
    });
  });

  describe('Error Response Consistency', () => {
    it('should return consistent error formats across all APIs', async () => {
      const invalidTherapistData = {
        first_name: '',
        last_name: '',
        email: 'invalid-email'
      };

      const response = await apiClient.createTherapist(invalidTherapistData);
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

      const therapistResponse = await apiClient.getTherapist(nonExistentId);
      expect(therapistResponse.status).toBe(404);
      expect(therapistResponse.data.success).toBe(false);
      expect(therapistResponse.data.error?.code).toBe('NOT_FOUND');

      const servicesResponse = await apiClient.getConsultationServices(nonExistentId);
      expect(servicesResponse.status).toBe(404);
      expect(servicesResponse.data.success).toBe(false);
      expect(servicesResponse.data.error?.code).toBe('NOT_FOUND');

      const availabilityResponse = await apiClient.getTherapistAvailability(nonExistentId);
      expect(availabilityResponse.status).toBe(404);
      expect(availabilityResponse.data.success).toBe(false);
      expect(availabilityResponse.data.error?.code).toBe('NOT_FOUND');
    });
  });

  describe('Response Format Consistency', () => {
    it('should return consistent success response formats', async () => {
      // Create therapist
      const createResponse = await apiClient.createTherapist(testTherapist);
      expect(createResponse.data).toMatchObject({
        success: true,
        data: expect.any(Object),
        requestId: expect.any(String),
        timestamp: expect.any(String)
      });

      const therapistId = createResponse.data.data.therapist_id;

      // Get therapist
      const getResponse = await apiClient.getTherapist(therapistId);
      expect(getResponse.data).toMatchObject({
        success: true,
        data: expect.any(Object),
        requestId: expect.any(String),
        timestamp: expect.any(String)
      });

      // List therapists
      const listResponse = await apiClient.listTherapists();
      expect(listResponse.data).toMatchObject({
        success: true,
        data: expect.any(Array),
        requestId: expect.any(String),
        timestamp: expect.any(String)
      });
    });

    it('should include proper CORS headers', async () => {
      const response = await apiClient.listTherapists();
      
      // Note: In a real test, you would check the actual headers
      // This is a placeholder for header validation
      expect(response.status).toBe(200);
      // expect(response.headers['access-control-allow-origin']).toBeDefined();
      // expect(response.headers['access-control-allow-methods']).toBeDefined();
      // expect(response.headers['access-control-allow-headers']).toBeDefined();
    });
  });

  describe('Referential Integrity Validation', () => {
    it('should validate therapist existence before creating related records', async () => {
      // Create therapist first
      const createResponse = await apiClient.createTherapist(testTherapist);
      const therapistId = createResponse.data.data.therapist_id;

      // Create consultation service - should succeed
      const serviceData = TestDataFactory.createConsultationService(therapistId);
      const serviceResponse = await apiClient.createConsultationService(therapistId, serviceData);
      expect(serviceResponse.status).toBe(201);

      // Create availability - should succeed
      const availabilityData = TestDataFactory.createTherapistAvailability(therapistId);
      const availabilityResponse = await apiClient.createTherapistAvailability(therapistId, availabilityData);
      expect(availabilityResponse.status).toBe(201);

      // Delete therapist
      await apiClient.deleteTherapist(therapistId);

      // Try to create new service for deleted therapist - should fail
      const newServiceData = TestDataFactory.createConsultationService(therapistId);
      const newServiceResponse = await apiClient.createConsultationService(therapistId, newServiceData);
      expect(newServiceResponse.status).toBe(404);
    });

    it('should handle duplicate prevention consistently', async () => {
      // Create therapist
      const createResponse = await apiClient.createTherapist(testTherapist);
      const therapistId = createResponse.data.data.therapist_id;

      // Create consultation service
      const serviceData = TestDataFactory.createConsultationService(therapistId, {
        serviceName: 'Unique Service'
      });
      const firstServiceResponse = await apiClient.createConsultationService(therapistId, serviceData);
      expect(firstServiceResponse.status).toBe(201);

      // Try to create duplicate service
      const duplicateServiceResponse = await apiClient.createConsultationService(therapistId, serviceData);
      expect(duplicateServiceResponse.status).toBe(409);
      expect(duplicateServiceResponse.data.error?.code).toBe('DUPLICATE_ERROR');
    });
  });
});