import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from '@jest/globals';
import { TestDataFactory, DatabaseTestHelper, ApiTestClient } from '../helpers';

describe('Doctor Workflow End-to-End Tests', () => {
  let dbHelper: DatabaseTestHelper;
  let apiClient: ApiTestClient;

  beforeAll(async () => {
    dbHelper = new DatabaseTestHelper();
    apiClient = new ApiTestClient();
    
    await dbHelper.createTablesIfNotExist();
    
    const isReady = await apiClient.waitForApiReady();
    if (!isReady) {
      throw new Error('API is not ready for testing');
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
  });

  describe('Complete Doctor Onboarding Workflow', () => {
    it('should complete full doctor registration and setup process', async () => {
      // Step 1: Create doctor basic information
      const doctorData = TestDataFactory.createDoctor({
        firstName: 'Dr. Sarah',
        lastName: 'Johnson',
        email: 'sarah.johnson@hospital.com',
        specialization: 'Cardiology',
        licenseNumber: 'MD123456',
        phoneNumber: '+1234567890'
      });

      const createDoctorResponse = await apiClient.createDoctor(doctorData);
      expect(createDoctorResponse.status).toBe(201);
      expect(createDoctorResponse.data.success).toBe(true);

      const doctorId = createDoctorResponse.data.data.doctorId;
      expect(doctorId).toBeDefined();

      // Step 2: Create doctor profile
      const profileData = {
        bio: 'Experienced cardiologist with 15 years of practice',
        education: 'MD from Harvard Medical School',
        certifications: ['Board Certified in Cardiology', 'ACLS Certified'],
        languages: ['English', 'Spanish'],
        yearsOfExperience: 15
      };

      const createProfileResponse = await apiClient.createDoctorProfile(doctorId, profileData);
      expect(createProfileResponse.status).toBe(201);
      expect(createProfileResponse.data.success).toBe(true);

      // Step 3: Add consultation services
      const consultationServices = [
        {
          serviceName: 'Initial Consultation',
          description: 'Comprehensive cardiac evaluation',
          duration: 60,
          price: 200,
          isActive: true
        },
        {
          serviceName: 'Follow-up Consultation',
          description: 'Follow-up cardiac assessment',
          duration: 30,
          price: 150,
          isActive: true
        },
        {
          serviceName: 'Emergency Consultation',
          description: 'Urgent cardiac consultation',
          duration: 45,
          price: 300,
          isActive: true
        }
      ];

      const serviceResponses = [];
      for (const service of consultationServices) {
        const response = await apiClient.createConsultationService(doctorId, service);
        expect(response.status).toBe(201);
        expect(response.data.success).toBe(true);
        serviceResponses.push(response);
      }

      // Step 4: Set up doctor availability
      const availabilitySchedule = [
        {
          dayOfWeek: 'Monday',
          startTime: '09:00',
          endTime: '17:00',
          isAvailable: true
        },
        {
          dayOfWeek: 'Tuesday',
          startTime: '09:00',
          endTime: '17:00',
          isAvailable: true
        },
        {
          dayOfWeek: 'Wednesday',
          startTime: '09:00',
          endTime: '17:00',
          isAvailable: true
        },
        {
          dayOfWeek: 'Thursday',
          startTime: '09:00',
          endTime: '17:00',
          isAvailable: true
        },
        {
          dayOfWeek: 'Friday',
          startTime: '09:00',
          endTime: '15:00',
          isAvailable: true
        }
      ];

      const availabilityResponses = [];
      for (const availability of availabilitySchedule) {
        const response = await apiClient.createDoctorAvailability(doctorId, availability);
        expect(response.status).toBe(201);
        expect(response.data.success).toBe(true);
        availabilityResponses.push(response);
      }

      // Step 5: Verify complete doctor setup
      const doctorResponse = await apiClient.getDoctor(doctorId);
      expect(doctorResponse.status).toBe(200);
      expect(doctorResponse.data.data.firstName).toBe('Dr. Sarah');
      expect(doctorResponse.data.data.lastName).toBe('Johnson');

      const profileResponse = await apiClient.getDoctorProfile(doctorId);
      expect(profileResponse.status).toBe(200);
      expect(profileResponse.data.data.bio).toContain('cardiologist');

      const servicesResponse = await apiClient.getConsultationServices(doctorId);
      expect(servicesResponse.status).toBe(200);
      expect(servicesResponse.data.data).toHaveLength(3);

      const doctorAvailabilityResponse = await apiClient.getDoctorAvailability(doctorId);
      expect(doctorAvailabilityResponse.status).toBe(200);
      expect(doctorAvailabilityResponse.data.data).toHaveLength(5);

      // Step 6: Verify doctor appears in listings
      const doctorsListResponse = await apiClient.listDoctors();
      expect(doctorsListResponse.status).toBe(200);
      expect(doctorsListResponse.data.data).toHaveLength(1);
      expect(doctorsListResponse.data.data[0].doctorId).toBe(doctorId);
    });
  });

  describe('Patient Booking Workflow', () => {
    it('should complete patient registration and appointment booking', async () => {
      // Setup: Create doctor with services and availability
      const doctorData = TestDataFactory.createDoctor();
      const createDoctorResponse = await apiClient.createDoctor(doctorData);
      const doctorId = createDoctorResponse.data.data.doctorId;

      const serviceData = TestDataFactory.createConsultationService(doctorId, {
        serviceName: 'General Consultation',
        duration: 30,
        price: 100
      });
      await apiClient.createConsultationService(doctorId, serviceData);

      const availabilityData = TestDataFactory.createDoctorAvailability(doctorId, {
        dayOfWeek: 'Monday',
        startTime: '09:00',
        endTime: '17:00'
      });
      await apiClient.createDoctorAvailability(doctorId, availabilityData);

      // Step 1: Create patient
      const patientData = TestDataFactory.createPatient({
        firstName: 'John',
        lastName: 'Smith',
        email: 'john.smith@email.com',
        phoneNumber: '+1987654321',
        dateOfBirth: '1985-05-15'
      });

      const createPatientResponse = await apiClient.createPatient(patientData);
      expect(createPatientResponse.status).toBe(201);
      expect(createPatientResponse.data.success).toBe(true);

      const patientId = createPatientResponse.data.data.patientId;

      // Step 2: Browse available doctors
      const doctorsResponse = await apiClient.listDoctors();
      expect(doctorsResponse.status).toBe(200);
      expect(doctorsResponse.data.data).toHaveLength(1);

      const availableDoctor = doctorsResponse.data.data[0];
      expect(availableDoctor.doctorId).toBe(doctorId);

      // Step 3: Check doctor's services
      const servicesResponse = await apiClient.getConsultationServices(doctorId);
      expect(servicesResponse.status).toBe(200);
      expect(servicesResponse.data.data).toHaveLength(1);

      const selectedService = servicesResponse.data.data[0];

      // Step 4: Check doctor's availability
      const availabilityResponse = await apiClient.getDoctorAvailability(doctorId);
      expect(availabilityResponse.status).toBe(200);
      expect(availabilityResponse.data.data).toHaveLength(1);

      const availableSlot = availabilityResponse.data.data[0];

      // Step 5: Book appointment
      const appointmentData = {
        patientId: patientId,
        doctorId: doctorId,
        serviceId: selectedService.serviceId,
        appointmentDate: '2024-01-15',
        appointmentTime: '10:00',
        duration: selectedService.duration,
        notes: 'Regular checkup appointment'
      };

      const appointmentResponse = await apiClient.createAppointment(appointmentData);
      expect(appointmentResponse.status).toBe(201);
      expect(appointmentResponse.data.success).toBe(true);

      const appointmentId = appointmentResponse.data.data.appointmentId;

      // Step 6: Verify appointment details
      const getAppointmentResponse = await apiClient.getAppointment(appointmentId);
      expect(getAppointmentResponse.status).toBe(200);
      expect(getAppointmentResponse.data.data.patientId).toBe(patientId);
      expect(getAppointmentResponse.data.data.doctorId).toBe(doctorId);
      expect(getAppointmentResponse.data.data.appointmentDate).toBe('2024-01-15');

      // Step 7: Verify appointment appears in listings
      const appointmentsResponse = await apiClient.listAppointments();
      expect(appointmentsResponse.status).toBe(200);
      expect(appointmentsResponse.data.data).toHaveLength(1);
      expect(appointmentsResponse.data.data[0].appointmentId).toBe(appointmentId);
    });
  });

  describe('Doctor Profile Management Workflow', () => {
    it('should handle complete doctor profile updates', async () => {
      // Create doctor
      const doctorData = TestDataFactory.createDoctor();
      const createResponse = await apiClient.createDoctor(doctorData);
      const doctorId = createResponse.data.data.doctorId;

      // Update basic information
      const updatedDoctorData = {
        ...doctorData,
        phoneNumber: '+1555123456',
        specialization: 'Internal Medicine'
      };

      const updateDoctorResponse = await apiClient.updateDoctor(doctorId, updatedDoctorData);
      expect(updateDoctorResponse.status).toBe(200);
      expect(updateDoctorResponse.data.success).toBe(true);

      // Create and update profile
      const profileData = {
        bio: 'Experienced physician',
        education: 'MD from Johns Hopkins',
        certifications: ['Board Certified'],
        languages: ['English'],
        yearsOfExperience: 10
      };

      await apiClient.createDoctorProfile(doctorId, profileData);

      const updatedProfileData = {
        ...profileData,
        bio: 'Highly experienced physician with focus on preventive care',
        yearsOfExperience: 12,
        certifications: ['Board Certified', 'ACLS Certified']
      };

      const updateProfileResponse = await apiClient.updateDoctorProfile(doctorId, updatedProfileData);
      expect(updateProfileResponse.status).toBe(200);
      expect(updateProfileResponse.data.success).toBe(true);

      // Update services
      const serviceData = TestDataFactory.createConsultationService(doctorId);
      const createServiceResponse = await apiClient.createConsultationService(doctorId, serviceData);
      const serviceId = createServiceResponse.data.data.serviceId;

      const updatedServiceData = {
        ...serviceData,
        price: 150,
        description: 'Updated comprehensive consultation'
      };

      const updateServiceResponse = await apiClient.updateConsultationService(doctorId, serviceId, updatedServiceData);
      expect(updateServiceResponse.status).toBe(200);
      expect(updateServiceResponse.data.success).toBe(true);

      // Verify all updates
      const finalDoctorResponse = await apiClient.getDoctor(doctorId);
      expect(finalDoctorResponse.data.data.phoneNumber).toBe('+1555123456');
      expect(finalDoctorResponse.data.data.specialization).toBe('Internal Medicine');

      const finalProfileResponse = await apiClient.getDoctorProfile(doctorId);
      expect(finalProfileResponse.data.data.yearsOfExperience).toBe(12);
      expect(finalProfileResponse.data.data.certifications).toHaveLength(2);

      const finalServicesResponse = await apiClient.getConsultationServices(doctorId);
      expect(finalServicesResponse.data.data[0].price).toBe(150);
    });
  });
});