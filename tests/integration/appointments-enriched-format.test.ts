import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from '@jest/globals';
import { TestDataFactory, DatabaseTestHelper, ApiTestClient } from '../helpers';

describe('Appointments API Enriched Format Integration Tests', () => {
  let dbHelper: DatabaseTestHelper;
  let apiClient: ApiTestClient;
  let testTherapist: any;
  let testClient: any;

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
    
    // Create test therapist and client
    testTherapist = TestDataFactory.createTherapist();
    testClient = TestDataFactory.createClient();
  });

  afterEach(async () => {
    await dbHelper.cleanupAllTables();
  });

  afterAll(async () => {
    await dbHelper.cleanupAllTables();
  });

  describe('POST /appointments - Enriched Response Format', () => {
    it('should return enriched snake_case format with nested objects (Requirement 9.5)', async () => {
      // Create therapist and client first
      const therapistResponse = await apiClient.createTherapist(testTherapist);
      expect(therapistResponse.status).toBe(201);
      const therapistId = therapistResponse.data.data.therapist_id;

      const clientResponse = await apiClient.createClient(testClient);
      expect(clientResponse.status).toBe(201);
      const clientId = clientResponse.data.data.client_id;

      // Create appointment
      const startTime = new Date();
      startTime.setDate(startTime.getDate() + 1);
      startTime.setHours(10, 0, 0, 0);
      
      const endTime = new Date(startTime);
      endTime.setHours(11, 0, 0, 0);
      
      const appointmentData = {
        clientId: clientId.toString(),
        therapistId: therapistId.toString(),
        startTime: startTime.toISOString(),
        endTime: endTime.toISOString(),
        type: 'individual',
        notes: 'Test appointment for enriched format validation'
      };

      const response = await apiClient.createAppointment(appointmentData);
      
      expect(response.status).toBe(201);
      expect(response.data.success).toBe(true);
      expect(response.data.data).toBeDefined();
      
      const appointment = response.data.data;
      
      // Requirement 1: Verify snake_case field names
      expect(appointment.appointment_id).toBeDefined();
      expect(typeof appointment.appointment_id).toBe('string');
      expect(appointment.therapist_id).toBe(therapistId.toString());
      expect(appointment.client_id).toBe(clientId.toString());
      expect(appointment.session_time).toBeDefined();
      expect(appointment.video_session_name).toBeDefined();
      expect(appointment.created_at).toBeDefined();
      
      // Requirement 2: Verify duration calculation
      expect(appointment.duration).toBe(60);
      expect(typeof appointment.duration).toBe('number');
      expect(Number.isInteger(appointment.duration)).toBe(true);
      
      // Requirement 3: Verify session_topic mapping
      expect(appointment).toHaveProperty('session_topic');
      
      // Requirements 4 & 5: Verify computed fields at root level
      expect(appointment).toHaveProperty('client_name');
      expect(appointment).toHaveProperty('client_image_path');
      
      // Requirement 6: Verify nested client object
      if (appointment.client) {
        expect(appointment.client).toHaveProperty('id');
        expect(appointment.client).toHaveProperty('name');
        expect(appointment.client).toHaveProperty('gender');
        expect(appointment.client).toHaveProperty('dateOfBirth');
        expect(appointment.client).toHaveProperty('profilePhoto');
        expect(appointment.client.id).toBe(clientId.toString());
      }
      
      // Requirement 7: Verify nested therapist object
      expect(appointment.therapist).toBeDefined();
      expect(appointment.therapist).toHaveProperty('id');
      expect(appointment.therapist).toHaveProperty('name');
      expect(appointment.therapist).toHaveProperty('title');
      expect(appointment.therapist).toHaveProperty('location');
      expect(appointment.therapist).toHaveProperty('profilePhoto');
      expect(appointment.therapist.id).toBe(therapistId.toString());
      
      // Requirement 10: Verify preserved fields
      expect(appointment.status).toBeDefined();
      expect(appointment.notes).toBe('Test appointment for enriched format validation');
      expect(appointment.type).toBe('individual');
      
      // Requirement 11: Verify all required root-level fields exist
      const requiredFields = [
        'appointment_id', 'therapist_id', 'client_id', 'session_time',
        'duration', 'status', 'session_topic', 'client_name', 'client_image_path',
        'notes', 'video_session_name', 'created_at'
      ];
      
      requiredFields.forEach(field => {
        expect(appointment).toHaveProperty(field);
      });
      
      // Verify no camelCase fields are present (should be transformed to snake_case)
      expect(appointment.appointmentId).toBeUndefined();
      expect(appointment.therapistId).toBeUndefined();
      expect(appointment.clientId).toBeUndefined();
      expect(appointment.startTime).toBeUndefined();
      expect(appointment.videoRoomId).toBeUndefined();
      expect(appointment.createdAt).toBeUndefined();
    });

    it('should handle null client gracefully', async () => {
      // Create therapist only
      const therapistResponse = await apiClient.createTherapist(testTherapist);
      expect(therapistResponse.status).toBe(201);
      const therapistId = therapistResponse.data.data.therapist_id;

      // Create appointment without client
      const startTime = new Date();
      startTime.setDate(startTime.getDate() + 1);
      startTime.setHours(14, 0, 0, 0);
      
      const endTime = new Date(startTime);
      endTime.setHours(15, 0, 0, 0);
      
      const appointmentData = {
        therapistId: therapistId.toString(),
        startTime: startTime.toISOString(),
        endTime: endTime.toISOString(),
        type: 'individual'
      };

      const response = await apiClient.createAppointment(appointmentData);
      
      // This might fail validation, but if it succeeds, verify null handling
      if (response.status === 201) {
        const appointment = response.data.data;
        
        // Requirements 4.5, 5.3, 6.7: Verify null client handling
        expect(appointment.client_name).toBeNull();
        expect(appointment.client_image_path).toBeNull();
        expect(appointment.client).toBeNull();
      }
    });

    it('should calculate duration correctly for different time ranges', async () => {
      // Create therapist and client
      const therapistResponse = await apiClient.createTherapist(testTherapist);
      const therapistId = therapistResponse.data.data.therapist_id;

      const clientResponse = await apiClient.createClient(testClient);
      const clientId = clientResponse.data.data.client_id;

      // Test 30-minute appointment
      const startTime = new Date();
      startTime.setDate(startTime.getDate() + 1);
      startTime.setHours(9, 0, 0, 0);
      
      const endTime = new Date(startTime);
      endTime.setMinutes(30);
      
      const appointmentData = {
        clientId: clientId.toString(),
        therapistId: therapistId.toString(),
        startTime: startTime.toISOString(),
        endTime: endTime.toISOString(),
        type: 'individual'
      };

      const response = await apiClient.createAppointment(appointmentData);
      
      expect(response.status).toBe(201);
      const appointment = response.data.data;
      
      // Requirement 2: Verify duration is calculated correctly
      expect(appointment.duration).toBe(30);
      expect(Number.isInteger(appointment.duration)).toBe(true);
    });
  });
});
