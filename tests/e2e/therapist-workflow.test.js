"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const globals_1 = require("@jest/globals");
const helpers_1 = require("../helpers");
(0, globals_1.describe)('Doctor Workflow End-to-End Tests', () => {
    let dbHelper;
    let apiClient;
    (0, globals_1.beforeAll)(async () => {
        dbHelper = new helpers_1.DatabaseTestHelper();
        apiClient = new helpers_1.ApiTestClient();
        await dbHelper.createTablesIfNotExist();
        const isReady = await apiClient.waitForApiReady();
        if (!isReady) {
            throw new Error('API is not ready for testing');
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
    });
    (0, globals_1.describe)('Complete Doctor Onboarding Workflow', () => {
        (0, globals_1.it)('should complete full doctor registration and setup process', async () => {
            // Step 1: Create doctor basic information
            const doctorData = helpers_1.TestDataFactory.createDoctor({
                firstName: 'Dr. Sarah',
                lastName: 'Johnson',
                email: 'sarah.johnson@hospital.com',
                specialization: 'Cardiology',
                licenseNumber: 'MD123456',
                phoneNumber: '+1234567890'
            });
            const createDoctorResponse = await apiClient.createDoctor(doctorData);
            (0, globals_1.expect)(createDoctorResponse.status).toBe(201);
            (0, globals_1.expect)(createDoctorResponse.data.success).toBe(true);
            const doctorId = createDoctorResponse.data.data.doctorId;
            (0, globals_1.expect)(doctorId).toBeDefined();
            // Step 2: Create doctor profile
            const profileData = {
                bio: 'Experienced cardiologist with 15 years of practice',
                education: 'MD from Harvard Medical School',
                certifications: ['Board Certified in Cardiology', 'ACLS Certified'],
                languages: ['English', 'Spanish'],
                yearsOfExperience: 15
            };
            const createProfileResponse = await apiClient.createDoctorProfile(doctorId, profileData);
            (0, globals_1.expect)(createProfileResponse.status).toBe(201);
            (0, globals_1.expect)(createProfileResponse.data.success).toBe(true);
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
                (0, globals_1.expect)(response.status).toBe(201);
                (0, globals_1.expect)(response.data.success).toBe(true);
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
                (0, globals_1.expect)(response.status).toBe(201);
                (0, globals_1.expect)(response.data.success).toBe(true);
                availabilityResponses.push(response);
            }
            // Step 5: Verify complete doctor setup
            const doctorResponse = await apiClient.getDoctor(doctorId);
            (0, globals_1.expect)(doctorResponse.status).toBe(200);
            (0, globals_1.expect)(doctorResponse.data.data.firstName).toBe('Dr. Sarah');
            (0, globals_1.expect)(doctorResponse.data.data.lastName).toBe('Johnson');
            const profileResponse = await apiClient.getDoctorProfile(doctorId);
            (0, globals_1.expect)(profileResponse.status).toBe(200);
            (0, globals_1.expect)(profileResponse.data.data.bio).toContain('cardiologist');
            const servicesResponse = await apiClient.getConsultationServices(doctorId);
            (0, globals_1.expect)(servicesResponse.status).toBe(200);
            (0, globals_1.expect)(servicesResponse.data.data).toHaveLength(3);
            const doctorAvailabilityResponse = await apiClient.getDoctorAvailability(doctorId);
            (0, globals_1.expect)(doctorAvailabilityResponse.status).toBe(200);
            (0, globals_1.expect)(doctorAvailabilityResponse.data.data).toHaveLength(5);
            // Step 6: Verify doctor appears in listings
            const doctorsListResponse = await apiClient.listDoctors();
            (0, globals_1.expect)(doctorsListResponse.status).toBe(200);
            (0, globals_1.expect)(doctorsListResponse.data.data).toHaveLength(1);
            (0, globals_1.expect)(doctorsListResponse.data.data[0].doctorId).toBe(doctorId);
        });
    });
    (0, globals_1.describe)('Patient Booking Workflow', () => {
        (0, globals_1.it)('should complete patient registration and appointment booking', async () => {
            // Setup: Create doctor with services and availability
            const doctorData = helpers_1.TestDataFactory.createDoctor();
            const createDoctorResponse = await apiClient.createDoctor(doctorData);
            const doctorId = createDoctorResponse.data.data.doctorId;
            const serviceData = helpers_1.TestDataFactory.createConsultationService(doctorId, {
                serviceName: 'General Consultation',
                duration: 30,
                price: 100
            });
            await apiClient.createConsultationService(doctorId, serviceData);
            const availabilityData = helpers_1.TestDataFactory.createDoctorAvailability(doctorId, {
                dayOfWeek: 'Monday',
                startTime: '09:00',
                endTime: '17:00'
            });
            await apiClient.createDoctorAvailability(doctorId, availabilityData);
            // Step 1: Create patient
            const patientData = helpers_1.TestDataFactory.createPatient({
                firstName: 'John',
                lastName: 'Smith',
                email: 'john.smith@email.com',
                phoneNumber: '+1987654321',
                dateOfBirth: '1985-05-15'
            });
            const createPatientResponse = await apiClient.createPatient(patientData);
            (0, globals_1.expect)(createPatientResponse.status).toBe(201);
            (0, globals_1.expect)(createPatientResponse.data.success).toBe(true);
            const patientId = createPatientResponse.data.data.patientId;
            // Step 2: Browse available doctors
            const doctorsResponse = await apiClient.listDoctors();
            (0, globals_1.expect)(doctorsResponse.status).toBe(200);
            (0, globals_1.expect)(doctorsResponse.data.data).toHaveLength(1);
            const availableDoctor = doctorsResponse.data.data[0];
            (0, globals_1.expect)(availableDoctor.doctorId).toBe(doctorId);
            // Step 3: Check doctor's services
            const servicesResponse = await apiClient.getConsultationServices(doctorId);
            (0, globals_1.expect)(servicesResponse.status).toBe(200);
            (0, globals_1.expect)(servicesResponse.data.data).toHaveLength(1);
            const selectedService = servicesResponse.data.data[0];
            // Step 4: Check doctor's availability
            const availabilityResponse = await apiClient.getDoctorAvailability(doctorId);
            (0, globals_1.expect)(availabilityResponse.status).toBe(200);
            (0, globals_1.expect)(availabilityResponse.data.data).toHaveLength(1);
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
            (0, globals_1.expect)(appointmentResponse.status).toBe(201);
            (0, globals_1.expect)(appointmentResponse.data.success).toBe(true);
            const appointmentId = appointmentResponse.data.data.appointmentId;
            // Step 6: Verify appointment details
            const getAppointmentResponse = await apiClient.getAppointment(appointmentId);
            (0, globals_1.expect)(getAppointmentResponse.status).toBe(200);
            (0, globals_1.expect)(getAppointmentResponse.data.data.patientId).toBe(patientId);
            (0, globals_1.expect)(getAppointmentResponse.data.data.doctorId).toBe(doctorId);
            (0, globals_1.expect)(getAppointmentResponse.data.data.appointmentDate).toBe('2024-01-15');
            // Step 7: Verify appointment appears in listings
            const appointmentsResponse = await apiClient.listAppointments();
            (0, globals_1.expect)(appointmentsResponse.status).toBe(200);
            (0, globals_1.expect)(appointmentsResponse.data.data).toHaveLength(1);
            (0, globals_1.expect)(appointmentsResponse.data.data[0].appointmentId).toBe(appointmentId);
        });
    });
    (0, globals_1.describe)('Doctor Profile Management Workflow', () => {
        (0, globals_1.it)('should handle complete doctor profile updates', async () => {
            // Create doctor
            const doctorData = helpers_1.TestDataFactory.createDoctor();
            const createResponse = await apiClient.createDoctor(doctorData);
            const doctorId = createResponse.data.data.doctorId;
            // Update basic information
            const updatedDoctorData = {
                ...doctorData,
                phoneNumber: '+1555123456',
                specialization: 'Internal Medicine'
            };
            const updateDoctorResponse = await apiClient.updateDoctor(doctorId, updatedDoctorData);
            (0, globals_1.expect)(updateDoctorResponse.status).toBe(200);
            (0, globals_1.expect)(updateDoctorResponse.data.success).toBe(true);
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
            (0, globals_1.expect)(updateProfileResponse.status).toBe(200);
            (0, globals_1.expect)(updateProfileResponse.data.success).toBe(true);
            // Update services
            const serviceData = helpers_1.TestDataFactory.createConsultationService(doctorId);
            const createServiceResponse = await apiClient.createConsultationService(doctorId, serviceData);
            const serviceId = createServiceResponse.data.data.serviceId;
            const updatedServiceData = {
                ...serviceData,
                price: 150,
                description: 'Updated comprehensive consultation'
            };
            const updateServiceResponse = await apiClient.updateConsultationService(doctorId, serviceId, updatedServiceData);
            (0, globals_1.expect)(updateServiceResponse.status).toBe(200);
            (0, globals_1.expect)(updateServiceResponse.data.success).toBe(true);
            // Verify all updates
            const finalDoctorResponse = await apiClient.getDoctor(doctorId);
            (0, globals_1.expect)(finalDoctorResponse.data.data.phoneNumber).toBe('+1555123456');
            (0, globals_1.expect)(finalDoctorResponse.data.data.specialization).toBe('Internal Medicine');
            const finalProfileResponse = await apiClient.getDoctorProfile(doctorId);
            (0, globals_1.expect)(finalProfileResponse.data.data.yearsOfExperience).toBe(12);
            (0, globals_1.expect)(finalProfileResponse.data.data.certifications).toHaveLength(2);
            const finalServicesResponse = await apiClient.getConsultationServices(doctorId);
            (0, globals_1.expect)(finalServicesResponse.data.data[0].price).toBe(150);
        });
    });
});
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoidGhlcmFwaXN0LXdvcmtmbG93LnRlc3QuanMiLCJzb3VyY2VSb290IjoiIiwic291cmNlcyI6WyJ0aGVyYXBpc3Qtd29ya2Zsb3cudGVzdC50cyJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiOztBQUFBLDJDQUFpRztBQUNqRyx3Q0FBZ0Y7QUFFaEYsSUFBQSxrQkFBUSxFQUFDLGtDQUFrQyxFQUFFLEdBQUcsRUFBRTtJQUNoRCxJQUFJLFFBQTRCLENBQUM7SUFDakMsSUFBSSxTQUF3QixDQUFDO0lBRTdCLElBQUEsbUJBQVMsRUFBQyxLQUFLLElBQUksRUFBRTtRQUNuQixRQUFRLEdBQUcsSUFBSSw0QkFBa0IsRUFBRSxDQUFDO1FBQ3BDLFNBQVMsR0FBRyxJQUFJLHVCQUFhLEVBQUUsQ0FBQztRQUVoQyxNQUFNLFFBQVEsQ0FBQyxzQkFBc0IsRUFBRSxDQUFDO1FBRXhDLE1BQU0sT0FBTyxHQUFHLE1BQU0sU0FBUyxDQUFDLGVBQWUsRUFBRSxDQUFDO1FBQ2xELElBQUksQ0FBQyxPQUFPLEVBQUUsQ0FBQztZQUNiLE1BQU0sSUFBSSxLQUFLLENBQUMsOEJBQThCLENBQUMsQ0FBQztRQUNsRCxDQUFDO0lBQ0gsQ0FBQyxDQUFDLENBQUM7SUFFSCxJQUFBLG9CQUFVLEVBQUMsS0FBSyxJQUFJLEVBQUU7UUFDcEIsTUFBTSxRQUFRLENBQUMsZ0JBQWdCLEVBQUUsQ0FBQztJQUNwQyxDQUFDLENBQUMsQ0FBQztJQUVILElBQUEsbUJBQVMsRUFBQyxLQUFLLElBQUksRUFBRTtRQUNuQixNQUFNLFFBQVEsQ0FBQyxnQkFBZ0IsRUFBRSxDQUFDO0lBQ3BDLENBQUMsQ0FBQyxDQUFDO0lBRUgsSUFBQSxrQkFBUSxFQUFDLEtBQUssSUFBSSxFQUFFO1FBQ2xCLE1BQU0sUUFBUSxDQUFDLGdCQUFnQixFQUFFLENBQUM7SUFDcEMsQ0FBQyxDQUFDLENBQUM7SUFFSCxJQUFBLGtCQUFRLEVBQUMscUNBQXFDLEVBQUUsR0FBRyxFQUFFO1FBQ25ELElBQUEsWUFBRSxFQUFDLDRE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QyxDQUFDLEtBQUssQ0FBQyxDQUFDLElBQUksQ0FBQyxHQUFHLENBQUMsQ0FBQztRQUM3RCxDQUFDLENBQUMsQ0FBQztJQUNMLENBQUMsQ0FBQyxDQUFDO0FBQ0wsQ0FBQyxDQUFDLENBQUMiLCJzb3VyY2VzQ29udGVudCI6WyJpbXBvcnQgeyBkZXNjcmliZSwgaXQsIGV4cGVjdCwgYmVmb3JlQWxsLCBhZnRlckFsbCwgYmVmb3JlRWFjaCwgYWZ0ZXJFYWNoIH0gZnJvbSAnQGplc3QvZ2xvYmFscyc7XG5pbXBvcnQgeyBUZXN0RGF0YUZhY3RvcnksIERhdGFiYXNlVGVzdEhlbHBlciwgQXBpVGVzdENsaWVudCB9IGZyb20gJy4uL2hlbHBlcnMnO1xuXG5kZXNjcmliZSgnRG9jdG9yIFdvcmtmbG93IEVuZC10by1FbmQgVGVzdHMnLCAoKSA9PiB7XG4gIGxldCBkYkhlbHBlcjogRGF0YWJhc2VUZXN0SGVscGVyO1xuICBsZXQgYXBpQ2xpZW50OiBBcGlUZXN0Q2xpZW50O1xuXG4gIGJlZm9yZUFsbChhc3luYyAoKSA9PiB7XG4gICAgZGJIZWxwZXIgPSBuZXcgRGF0YWJhc2VUZXN0SGVscGVyKCk7XG4gICAgYXBpQ2xpZW50ID0gbmV3IEFwaVRlc3RDbGllbnQoKTtcbiAgICBcbiAgICBhd2FpdCBkYkhlbHBlci5jcmVhdGVUYWJsZXNJZk5vdEV4aXN0KCk7XG4gICAgXG4gICAgY29uc3QgaXNSZWFkeSA9IGF3YWl0IGFwaUNsaWVudC53YWl0Rm9yQXBpUmVhZHkoKTtcbiAgICBpZiAoIWlzUmVhZHkpIHtcbiAgICAgIHRocm93IG5ldyBFcnJvcignQVBJIGlzIG5vdCByZWFkeSBmb3IgdGVzdGluZycpO1xuICAgIH1cbiAgfSk7XG5cbiAgYmVmb3JlRWFjaChhc3luYyAoKSA9PiB7XG4gICAgYXdhaXQgZGJIZWxwZXIuY2xlYW51cEFsbFRhYmxlcygpO1xuICB9KTtcblxuICBhZnRlckVhY2goYXN5bmMgKCkgPT4ge1xuICAgIGF3YWl0IGRiSGVscGVyLmNsZWFudXBBbGxUYWJsZXMoKTtcbiAgfSk7XG5cbiAgYWZ0ZXJBbGwoYXN5bmMgKCkgPT4ge1xuICAgIGF3YWl0IGRiSGVscGVyLmNsZWFudXBBbGxUYWJsZXMoKTtcbiAgfSk7XG5cbiAgZGVzY3JpYmUoJ0NvbXBsZXRlIERvY3RvciBPbmJvYXJkaW5nIFdvcmtmbG93JywgKCkgPT4ge1xuICAgIGl0KCdzaG91bGQgY29tcGxldGUgZnVsbCBkb2N0b3IgcmVnaXN0cmF0aW9uIGFuZCBzZXR1cCBwcm9jZXNzJywgYXN5bmMgKCkgPT4ge1xuICAgICAgLy8gU3RlcCAxOiBDcmVhdGUgZG9jdG9yIGJhc2ljIGluZm9ybWF0aW9uXG4gICAgICBjb25zdCBkb2N0b3JEYXRhID0gVGVzdERhdGFGYWN0b3J5LmNyZWF0ZURvY3Rvcih7XG4gICAgICAgIGZpcnN0TmFtZTogJ0RyLiBTYXJhaCcsXG4gICAgICAgIGxhc3ROYW1lOiAnSm9obnNvbicsXG4gICAgICAgIGVtYWlsOiAnc2FyYWguam9obnNvbkBob3NwaXRhbC5jb20nLFxuICAgICAgICBzcGVjaWFsaXphdGlvbjogJ0NhcmRpb2xvZ3knLFxuICAgICAgICBsaWNlbnNlTnVtYmVyOiAnTUQxMjM0NTYnLFxuICAgICAgICBwaG9uZU51bWJlcjogJysxMjM0NTY3ODkwJ1xuICAgICAgfSk7XG5cbiAgICAgIGNvbnN0IGNyZWF0ZURvY3RvclJlc3BvbnNlID0gYXdhaXQgYXBpQ2xpZW50LmNyZWF0ZURvY3Rvcihkb2N0b3JEYXRhKTtcbiAgICAgIGV4cGVjdChjcmVhdGVEb2N0b3JSZXNwb25zZS5zdGF0dXMpLnRvQmUoMjAxKTtcbiAgICAgIGV4cGVjdChjcmVhdGVEb2N0b3JSZXNwb25zZS5kYXRhLnN1Y2Nlc3MpLnRvQmUodHJ1ZSk7XG5cbiAgICAgIGNvbnN0IGRvY3RvcklkID0gY3JlYXRlRG9jdG9yUmVzcG9uc2UuZGF0YS5kYXRhLmRvY3RvcklkO1xuICAgICAgZXhwZWN0KGRvY3RvcklkKS50b0JlRGVmaW5lZCgpO1xuXG4gICAgICAvLyBTdGVwIDI6IENyZWF0ZSBkb2N0b3IgcHJvZmlsZVxuICAgICAgY29uc3QgcHJvZmlsZURhdGEgPSB7XG4gICAgICAgIGJpbzogJ0V4cGVyaWVuY2VkIGNhcmRpb2xvZ2lzdCB3aXRoIDE1IHllYXJzIG9mIHByYWN0aWNlJyxcbiAgICAgICAgZWR1Y2F0aW9uOiAnTUQgZnJvbSBIYXJ2YXJkIE1lZGljYWwgU2Nob29sJyxcbiAgICAgICAgY2VydGlmaWNhdGlvbnM6IFsnQm9hcmQgQ2VydGlmaWVkIGluIENhcmRpb2xvZ3knLCAnQUNMUyBDZXJ0aWZpZWQnXSxcbiAgICAgICAgbGFuZ3VhZ2VzOiBbJ0VuZ2xpc2gnLCAnU3BhbmlzaCddLFxuICAgICAgICB5ZWFyc09mRXhwZXJpZW5jZTogMTVcbiAgICAgIH07XG5cbiAgICAgIGNvbnN0IGNyZWF0ZVByb2ZpbGVSZXNwb25zZSA9IGF3YWl0IGFwaUNsaWVudC5jcmVhdGVEb2N0b3JQcm9maWxlKGRvY3RvcklkLCBwcm9maWxlRGF0YSk7XG4gICAgICBleHBlY3QoY3JlYXRlUHJvZmlsZVJlc3BvbnNlLnN0YXR1cykudG9CZSgyMDEpO1xuICAgICAgZXhwZWN0KGNyZWF0ZVByb2ZpbGVSZXNwb25zZS5kYXRhLnN1Y2Nlc3MpLnRvQmUodHJ1ZSk7XG5cbiAgICAgIC8vIFN0ZXAgMzogQWRkIGNvbnN1bHRhdGlvbiBzZXJ2aWNlc1xuICAgICAgY29uc3QgY29uc3VsdGF0aW9uU2VydmljZXMgPSBbXG4gICAgICAgIHtcbiAgICAgICAgICBzZXJ2aWNlTmFtZTogJ0luaXRpYWwgQ29uc3VsdGF0aW9uJyxcbiAgICAgICAgICBkZXNjcmlwdGlvbjogJ0NvbXByZWhlbnNpdmUgY2FyZGlhYyBldmFsdWF0aW9uJyxcbiAgICAgICAgICBkdXJhdGlvbjogNjAsXG4gICAgICAgICAgcHJpY2U6IDIwMCxcbiAgICAgICAgICBpc0FjdGl2ZTogdHJ1ZVxuICAgICAgICB9LFxuICAgICAgICB7XG4gICAgICAgICAgc2VydmljZU5hbWU6ICdGb2xsb3ctdXAgQ29uc3VsdGF0aW9uJyxcbiAgICAgICAgICBkZXNjcmlwdGlvbjogJ0ZvbGxvdy11cCBjYXJkaWFjIGFzc2Vzc21lbnQnLFxuICAgICAgICAgIGR1cmF0aW9uOiAzMCxcbiAgICAgICAgICBwcmljZTogMTUwLFxuICAgICAgICAgIGlzQWN0aXZlOiB0cnVlXG4gICAgICAgIH0sXG4gICAgICAgIHtcbiAgICAgICAgICBzZXJ2aWNlTmFtZTogJ0VtZXJnZW5jeSBDb25zdWx0YXRpb24nLFxuICAgICAgICAgIGRlc2NyaXB0aW9uOiAnVXJnZW50IGNhcmRpYWMgY29uc3VsdGF0aW9uJyxcbiAgICAgICAgICBkdXJhdGlvbjogNDUsXG4gICAgICAgICAgcHJpY2U6IDMwMCxcbiAgICAgICAgICBpc0FjdGl2ZTogdHJ1ZVxuICAgICAgICB9XG4gICAgICBdO1xuXG4gICAgICBjb25zdCBzZXJ2aWNlUmVzcG9uc2VzID0gW107XG4gICAgICBmb3IgKGNvbnN0IHNlcnZpY2Ugb2YgY29uc3VsdGF0aW9uU2VydmljZXMpIHtcbiAgICAgICAgY29uc3QgcmVzcG9uc2UgPSBhd2FpdCBhcGlDbGllbnQuY3JlYXRlQ29uc3VsdGF0aW9uU2VydmljZShkb2N0b3JJZCwgc2VydmljZSk7XG4gICAgICAgIGV4cGVjdChyZXNwb25zZS5zdGF0dXMpLnRvQmUoMjAxKTtcbiAgICAgICAgZXhwZWN0KHJlc3BvbnNlLmRhdGEuc3VjY2VzcykudG9CZSh0cnVlKTtcbiAgICAgICAgc2VydmljZVJlc3BvbnNlcy5wdXNoKHJlc3BvbnNlKTtcbiAgICAgIH1cblxuICAgICAgLy8gU3RlcCA0OiBTZXQgdXAgZG9jdG9yIGF2YWlsYWJpbGl0eVxuICAgICAgY29uc3QgYXZhaWxhYmlsaXR5U2NoZWR1bGUgPSBbXG4gICAgICAgIHtcbiAgICAgICAgICBkYXlPZldlZWs6ICdNb25kYXknLFxuICAgICAgICAgIHN0YXJ0VGltZTogJzA5OjAwJyxcbiAgICAgICAgICBlbmRUaW1lOiAnMTc6MDAnLFxuICAgICAgICAgIGlzQXZhaWxhYmxlOiB0cnVlXG4gICAgICAgIH0sXG4gICAgICAgIHtcbiAgICAgICAgICBkYXlPZldlZWs6ICdUdWVzZGF5JyxcbiAgICAgICAgICBzdGFydFRpbWU6ICcwOTowMCcsXG4gICAgICAgICAgZW5kVGltZTogJzE3OjAwJyxcbiAgICAgICAgICBpc0F2YWlsYWJsZTogdHJ1ZVxuICAgICAgICB9LFxuICAgICAgICB7XG4gICAgICAgICAgZGF5T2ZXZWVrOiAnV2VkbmVzZGF5JyxcbiAgICAgICAgICBzdGFydFRpbWU6ICcwOTowMCcsXG4gICAgICAgICAgZW5kVGltZTogJzE3OjAwJyxcbiAgICAgICAgICBpc0F2YWlsYWJsZTogdHJ1ZVxuICAgICAgICB9LFxuICAgICAgICB7XG4gICAgICAgICAgZGF5T2ZXZWVrOiAnVGh1cnNkYXknLFxuICAgICAgICAgIHN0YXJ0VGltZTogJzA5OjAwJyxcbiAgICAgICAgICBlbmRUaW1lOiAnMTc6MDAnLFxuICAgICAgICAgIGlzQXZhaWxhYmxlOiB0cnVlXG4gICAgICAgIH0sXG4gICAgICAgIHtcbiAgICAgICAgICBkYXlPZldlZWs6ICdGcmlkYXknLFxuICAgICAgICAgIHN0YXJ0VGltZTogJzA5OjAwJyxcbiAgICAgICAgICBlbmRUaW1lOiAnMTU6MDAnLFxuICAgICAgICAgIGlzQXZhaWxhYmxlOiB0cnVlXG4gICAgICAgIH1cbiAgICAgIF07XG5cbiAgICAgIGNvbnN0IGF2YWlsYWJpbGl0eVJlc3BvbnNlcyA9IFtdO1xuICAgICAgZm9yIChjb25zdCBhdmFpbGFiaWxpdHkgb2YgYXZhaWxhYmlsaXR5U2NoZWR1bGUpIHtcbiAgICAgICAgY29uc3QgcmVzcG9uc2UgPSBhd2FpdCBhcGlDbGllbnQuY3JlYXRlRG9jdG9yQXZhaWxhYmlsaXR5KGRvY3RvcklkLCBhdmFpbGFiaWxpdHkpO1xuICAgICAgICBleHBlY3QocmVzcG9uc2Uuc3RhdHVzKS50b0JlKDIwMSk7XG4gICAgICAgIGV4cGVjdChyZXNwb25zZS5kYXRhLnN1Y2Nlc3MpLnRvQmUodHJ1ZSk7XG4gICAgICAgIGF2YWlsYWJpbGl0eVJlc3BvbnNlcy5wdXNoKHJlc3BvbnNlKTtcbiAgICAgIH1cblxuICAgICAgLy8gU3RlcCA1OiBWZXJpZnkgY29tcGxldGUgZG9jdG9yIHNldHVwXG4gICAgICBjb25zdCBkb2N0b3JSZXNwb25zZSA9IGF3YWl0IGFwaUNsaWVudC5nZXREb2N0b3IoZG9jdG9ySWQpO1xuICAgICAgZXhwZWN0KGRvY3RvclJlc3BvbnNlLnN0YXR1cykudG9CZSgyMDApO1xuICAgICAgZXhwZWN0KGRvY3RvclJlc3BvbnNlLmRhdGEuZGF0YS5maXJzdE5hbWUpLnRvQmUoJ0RyLiBTYXJhaCcpO1xuICAgICAgZXhwZWN0KGRvY3RvclJlc3BvbnNlLmRhdGEuZGF0YS5sYXN0TmFtZSkudG9CZSgnSm9obnNvbicpO1xuXG4gICAgICBjb25zdCBwcm9maWxlUmVzcG9uc2UgPSBhd2FpdCBhcGlDbGllbnQuZ2V0RG9jdG9yUHJvZmlsZShkb2N0b3JJZCk7XG4gICAgICBleHBlY3QocHJvZmlsZVJlc3BvbnNlLnN0YXR1cykudG9CZSgyMDApO1xuICAgICAgZXhwZWN0KHByb2ZpbGVSZXNwb25zZS5kYXRhLmRhdGEuYmlvKS50b0NvbnRhaW4oJ2NhcmRpb2xvZ2lzdCcpO1xuXG4gICAgICBjb25zdCBzZXJ2aWNlc1Jlc3BvbnNlID0gYXdhaXQgYXBpQ2xpZW50LmdldENvbnN1bHRhdGlvblNlcnZpY2VzKGRvY3RvcklkKTtcbiAgICAgIGV4cGVjdChzZXJ2aWNlc1Jlc3BvbnNlLnN0YXR1cykudG9CZSgyMDApO1xuICAgICAgZXhwZWN0KHNlcnZpY2VzUmVzcG9uc2UuZGF0YS5kYXRhKS50b0hhdmVMZW5ndGgoMyk7XG5cbiAgICAgIGNvbnN0IGRvY3RvckF2YWlsYWJpbGl0eVJlc3BvbnNlID0gYXdhaXQgYXBpQ2xpZW50LmdldERvY3RvckF2YWlsYWJpbGl0eShkb2N0b3JJZCk7XG4gICAgICBleHBlY3QoZG9jdG9yQXZhaWxhYmlsaXR5UmVzcG9uc2Uuc3RhdHVzKS50b0JlKDIwMCk7XG4gICAgICBleHBlY3QoZG9jdG9yQXZhaWxhYmlsaXR5UmVzcG9uc2UuZGF0YS5kYXRhKS50b0hhdmVMZW5ndGgoNSk7XG5cbiAgICAgIC8vIFN0ZXAgNjogVmVyaWZ5IGRvY3RvciBhcHBlYXJzIGluIGxpc3RpbmdzXG4gICAgICBjb25zdCBkb2N0b3JzTGlzdFJlc3BvbnNlID0gYXdhaXQgYXBpQ2xpZW50Lmxpc3REb2N0b3JzKCk7XG4gICAgICBleHBlY3QoZG9jdG9yc0xpc3RSZXNwb25zZS5zdGF0dXMpLnRvQmUoMjAwKTtcbiAgICAgIGV4cGVjdChkb2N0b3JzTGlzdFJlc3BvbnNlLmRhdGEuZGF0YSkudG9IYXZlTGVuZ3RoKDEpO1xuICAgICAgZXhwZWN0KGRvY3RvcnNMaXN0UmVzcG9uc2UuZGF0YS5kYXRhWzBdLmRvY3RvcklkKS50b0JlKGRvY3RvcklkKTtcbiAgICB9KTtcbiAgfSk7XG5cbiAgZGVzY3JpYmUoJ1BhdGllbnQgQm9va2luZyBXb3JrZmxvdycsICgpID0+IHtcbiAgICBpdCgnc2hvdWxkIGNvbXBsZXRlIHBhdGllbnQgcmVnaXN0cmF0aW9uIGFuZCBhcHBvaW50bWVudCBib29raW5nJywgYXN5bmMgKCkgPT4ge1xuICAgICAgLy8gU2V0dXA6IENyZWF0ZSBkb2N0b3Igd2l0aCBzZXJ2aWNlcyBhbmQgYXZhaWxhYmlsaXR5XG4gICAgICBjb25zdCBkb2N0b3JEYXRhID0gVGVzdERhdGFGYWN0b3J5LmNyZWF0ZURvY3RvcigpO1xuICAgICAgY29uc3QgY3JlYXRlRG9jdG9yUmVzcG9uc2UgPSBhd2FpdCBhcGlDbGllbnQuY3JlYXRlRG9jdG9yKGRvY3RvckRhdGEpO1xuICAgICAgY29uc3QgZG9jdG9ySWQgPSBjcmVhdGVEb2N0b3JSZXNwb25zZS5kYXRhLmRhdGEuZG9jdG9ySWQ7XG5cbiAgICAgIGNvbnN0IHNlcnZpY2VEYXRhID0gVGVzdERhdGFGYWN0b3J5LmNyZWF0ZUNvbnN1bHRhdGlvblNlcnZpY2UoZG9jdG9ySWQsIHtcbiAgICAgICAgc2VydmljZU5hbWU6ICdHZW5lcmFsIENvbnN1bHRhdGlvbicsXG4gICAgICAgIGR1cmF0aW9uOiAzMCxcbiAgICAgICAgcHJpY2U6IDEwMFxuICAgICAgfSk7XG4gICAgICBhd2FpdCBhcGlDbGllbnQuY3JlYXRlQ29uc3VsdGF0aW9uU2VydmljZShkb2N0b3JJZCwgc2VydmljZURhdGEpO1xuXG4gICAgICBjb25zdCBhdmFpbGFiaWxpdHlEYXRhID0gVGVzdERhdGFGYWN0b3J5LmNyZWF0ZURvY3RvckF2YWlsYWJpbGl0eShkb2N0b3JJZCwge1xuICAgICAgICBkYXlPZldlZWs6ICdNb25kYXknLFxuICAgICAgICBzdGFydFRpbWU6ICcwOTowMCcsXG4gICAgICAgIGVuZFRpbWU6ICcxNzowMCdcbiAgICAgIH0pO1xuICAgICAgYXdhaXQgYXBpQ2xpZW50LmNyZWF0ZURvY3RvckF2YWlsYWJpbGl0eShkb2N0b3JJZCwgYXZhaWxhYmlsaXR5RGF0YSk7XG5cbiAgICAgIC8vIFN0ZXAgMTogQ3JlYXRlIHBhdGllbnRcbiAgICAgIGNvbnN0IHBhdGllbnREYXRhID0gVGVzdERhdGFGYWN0b3J5LmNyZWF0ZVBhdGllbnQoe1xuICAgICAgICBmaXJzdE5hbWU6ICdKb2huJyxcbiAgICAgICAgbGFzdE5hbWU6ICdTbWl0aCcsXG4gICAgICAgIGVtYWlsOiAnam9obi5zbWl0aEBlbWFpbC5jb20nLFxuICAgICAgICBwaG9uZU51bWJlcjogJysxOTg3NjU0MzIxJyxcbiAgICAgICAgZGF0ZU9mQmlydGg6ICcxOTg1LTA1LTE1J1xuICAgICAgfSk7XG5cbiAgICAgIGNvbnN0IGNyZWF0ZVBhdGllbnRSZXNwb25zZSA9IGF3YWl0IGFwaUNsaWVudC5jcmVhdGVQYXRpZW50KHBhdGllbnREYXRhKTtcbiAgICAgIGV4cGVjdChjcmVhdGVQYXRpZW50UmVzcG9uc2Uuc3RhdHVzKS50b0JlKDIwMSk7XG4gICAgICBleHBlY3QoY3JlYXRlUGF0aWVudFJlc3BvbnNlLmRhdGEuc3VjY2VzcykudG9CZSh0cnVlKTtcblxuICAgICAgY29uc3QgcGF0aWVudElkID0gY3JlYXRlUGF0aWVudFJlc3BvbnNlLmRhdGEuZGF0YS5wYXRpZW50SWQ7XG5cbiAgICAgIC8vIFN0ZXAgMjogQnJvd3NlIGF2YWlsYWJsZSBkb2N0b3JzXG4gICAgICBjb25zdCBkb2N0b3JzUmVzcG9uc2UgPSBhd2FpdCBhcGlDbGllbnQubGlzdERvY3RvcnMoKTtcbiAgICAgIGV4cGVjdChkb2N0b3JzUmVzcG9uc2Uuc3RhdHVzKS50b0JlKDIwMCk7XG4gICAgICBleHBlY3QoZG9jdG9yc1Jlc3BvbnNlLmRhdGEuZGF0YSkudG9IYXZlTGVuZ3RoKDEpO1xuXG4gICAgICBjb25zdCBhdmFpbGFibGVEb2N0b3IgPSBkb2N0b3JzUmVzcG9uc2UuZGF0YS5kYXRhWzBdO1xuICAgICAgZXhwZWN0KGF2YWlsYWJsZURvY3Rvci5kb2N0b3JJZCkudG9CZShkb2N0b3JJZCk7XG5cbiAgICAgIC8vIFN0ZXAgMzogQ2hlY2sgZG9jdG9yJ3Mgc2VydmljZXNcbiAgICAgIGNvbnN0IHNlcnZpY2VzUmVzcG9uc2UgPSBhd2FpdCBhcGlDbGllbnQuZ2V0Q29uc3VsdGF0aW9uU2VydmljZXMoZG9jdG9ySWQpO1xuICAgICAgZXhwZWN0KHNlcnZpY2VzUmVzcG9uc2Uuc3RhdHVzKS50b0JlKDIwMCk7XG4gICAgICBleHBlY3Qoc2VydmljZXNSZXNwb25zZS5kYXRhLmRhdGEpLnRvSGF2ZUxlbmd0aCgxKTtcblxuICAgICAgY29uc3Qgc2VsZWN0ZWRTZXJ2aWNlID0gc2VydmljZXNSZXNwb25zZS5kYXRhLmRhdGFbMF07XG5cbiAgICAgIC8vIFN0ZXAgNDogQ2hlY2sgZG9jdG9yJ3MgYXZhaWxhYmlsaXR5XG4gICAgICBjb25zdCBhdmFpbGFiaWxpdHlSZXNwb25zZSA9IGF3YWl0IGFwaUNsaWVudC5nZXREb2N0b3JBdmFpbGFiaWxpdHkoZG9jdG9ySWQpO1xuICAgICAgZXhwZWN0KGF2YWlsYWJpbGl0eVJlc3BvbnNlLnN0YXR1cykudG9CZSgyMDApO1xuICAgICAgZXhwZWN0KGF2YWlsYWJpbGl0eVJlc3BvbnNlLmRhdGEuZGF0YSkudG9IYXZlTGVuZ3RoKDEpO1xuXG4gICAgICBjb25zdCBhdmFpbGFibGVTbG90ID0gYXZhaWxhYmlsaXR5UmVzcG9uc2UuZGF0YS5kYXRhWzBdO1xuXG4gICAgICAvLyBTdGVwIDU6IEJvb2sgYXBwb2ludG1lbnRcbiAgICAgIGNvbnN0IGFwcG9pbnRtZW50RGF0YSA9IHtcbiAgICAgICAgcGF0aWVudElkOiBwYXRpZW50SWQsXG4gICAgICAgIGRvY3RvcklkOiBkb2N0b3JJZCxcbiAgICAgICAgc2VydmljZUlkOiBzZWxlY3RlZFNlcnZpY2Uuc2VydmljZUlkLFxuICAgICAgICBhcHBvaW50bWVudERhdGU6ICcyMDI0LTAxLTE1JyxcbiAgICAgICAgYXBwb2ludG1lbnRUaW1lOiAnMTA6MDAnLFxuICAgICAgICBkdXJhdGlvbjogc2VsZWN0ZWRTZXJ2aWNlLmR1cmF0aW9uLFxuICAgICAgICBub3RlczogJ1JlZ3VsYXIgY2hlY2t1cCBhcHBvaW50bWVudCdcbiAgICAgIH07XG5cbiAgICAgIGNvbnN0IGFwcG9pbnRtZW50UmVzcG9uc2UgPSBhd2FpdCBhcGlDbGllbnQuY3JlYXRlQXBwb2ludG1lbnQoYXBwb2ludG1lbnREYXRhKTtcbiAgICAgIGV4cGVjdChhcHBvaW50bWVudFJlc3BvbnNlLnN0YXR1cykudG9CZSgyMDEpO1xuICAgICAgZXhwZWN0KGFwcG9pbnRtZW50UmVzcG9uc2UuZGF0YS5zdWNjZXNzKS50b0JlKHRydWUpO1xuXG4gICAgICBjb25zdCBhcHBvaW50bWVudElkID0gYXBwb2ludG1lbnRSZXNwb25zZS5kYXRhLmRhdGEuYXBwb2ludG1lbnRJZDtcblxuICAgICAgLy8gU3RlcCA2OiBWZXJpZnkgYXBwb2ludG1lbnQgZGV0YWlsc1xuICAgICAgY29uc3QgZ2V0QXBwb2ludG1lbnRSZXNwb25zZSA9IGF3YWl0IGFwaUNsaWVudC5nZXRBcHBvaW50bWVudChhcHBvaW50bWVudElkKTtcbiAgICAgIGV4cGVjdChnZXRBcHBvaW50bWVudFJlc3BvbnNlLnN0YXR1cykudG9CZSgyMDApO1xuICAgICAgZXhwZWN0KGdldEFwcG9pbnRtZW50UmVzcG9uc2UuZGF0YS5kYXRhLnBhdGllbnRJZCkudG9CZShwYXRpZW50SWQpO1xuICAgICAgZXhwZWN0KGdldEFwcG9pbnRtZW50UmVzcG9uc2UuZGF0YS5kYXRhLmRvY3RvcklkKS50b0JlKGRvY3RvcklkKTtcbiAgICAgIGV4cGVjdChnZXRBcHBvaW50bWVudFJlc3BvbnNlLmRhdGEuZGF0YS5hcHBvaW50bWVudERhdGUpLnRvQmUoJzIwMjQtMDEtMTUnKTtcblxuICAgICAgLy8gU3RlcCA3OiBWZXJpZnkgYXBwb2ludG1lbnQgYXBwZWFycyBpbiBsaXN0aW5nc1xuICAgICAgY29uc3QgYXBwb2ludG1lbnRzUmVzcG9uc2UgPSBhd2FpdCBhcGlDbGllbnQubGlzdEFwcG9pbnRtZW50cygpO1xuICAgICAgZXhwZWN0KGFwcG9pbnRtZW50c1Jlc3BvbnNlLnN0YXR1cykudG9CZSgyMDApO1xuICAgICAgZXhwZWN0KGFwcG9pbnRtZW50c1Jlc3BvbnNlLmRhdGEuZGF0YSkudG9IYXZlTGVuZ3RoKDEpO1xuICAgICAgZXhwZWN0KGFwcG9pbnRtZW50c1Jlc3BvbnNlLmRhdGEuZGF0YVswXS5hcHBvaW50bWVudElkKS50b0JlKGFwcG9pbnRtZW50SWQpO1xuICAgIH0pO1xuICB9KTtcblxuICBkZXNjcmliZSgnRG9jdG9yIFByb2ZpbGUgTWFuYWdlbWVudCBXb3JrZmxvdycsICgpID0+IHtcbiAgICBpdCgnc2hvdWxkIGhhbmRsZSBjb21wbGV0ZSBkb2N0b3IgcHJvZmlsZSB1cGRhdGVzJywgYXN5bmMgKCkgPT4ge1xuICAgICAgLy8gQ3JlYXRlIGRvY3RvclxuICAgICAgY29uc3QgZG9jdG9yRGF0YSA9IFRlc3REYXRhRmFjdG9yeS5jcmVhdGVEb2N0b3IoKTtcbiAgICAgIGNvbnN0IGNyZWF0ZVJlc3BvbnNlID0gYXdhaXQgYXBpQ2xpZW50LmNyZWF0ZURvY3Rvcihkb2N0b3JEYXRhKTtcbiAgICAgIGNvbnN0IGRvY3RvcklkID0gY3JlYXRlUmVzcG9uc2UuZGF0YS5kYXRhLmRvY3RvcklkO1xuXG4gICAgICAvLyBVcGRhdGUgYmFzaWMgaW5mb3JtYXRpb25cbiAgICAgIGNvbnN0IHVwZGF0ZWREb2N0b3JEYXRhID0ge1xuICAgICAgICAuLi5kb2N0b3JEYXRhLFxuICAgICAgICBwaG9uZU51bWJlcjogJysxNTU1MTIzNDU2JyxcbiAgICAgICAgc3BlY2lhbGl6YXRpb246ICdJbnRlcm5hbCBNZWRpY2luZSdcbiAgICAgIH07XG5cbiAgICAgIGNvbnN0IHVwZGF0ZURvY3RvclJlc3BvbnNlID0gYXdhaXQgYXBpQ2xpZW50LnVwZGF0ZURvY3Rvcihkb2N0b3JJZCwgdXBkYXRlZERvY3RvckRhdGEpO1xuICAgICAgZXhwZWN0KHVwZGF0ZURvY3RvclJlc3BvbnNlLnN0YXR1cykudG9CZSgyMDApO1xuICAgICAgZXhwZWN0KHVwZGF0ZURvY3RvclJlc3BvbnNlLmRhdGEuc3VjY2VzcykudG9CZSh0cnVlKTtcblxuICAgICAgLy8gQ3JlYXRlIGFuZCB1cGRhdGUgcHJvZmlsZVxuICAgICAgY29uc3QgcHJvZmlsZURhdGEgPSB7XG4gICAgICAgIGJpbzogJ0V4cGVyaWVuY2VkIHBoeXNpY2lhbicsXG4gICAgICAgIGVkdWNhdGlvbjogJ01EIGZyb20gSm9obnMgSG9wa2lucycsXG4gICAgICAgIGNlcnRpZmljYXRpb25zOiBbJ0JvYXJkIENlcnRpZmllZCddLFxuICAgICAgICBsYW5ndWFnZXM6IFsnRW5nbGlzaCddLFxuICAgICAgICB5ZWFyc09mRXhwZXJpZW5jZTogMTBcbiAgICAgIH07XG5cbiAgICAgIGF3YWl0IGFwaUNsaWVudC5jcmVhdGVEb2N0b3JQcm9maWxlKGRvY3RvcklkLCBwcm9maWxlRGF0YSk7XG5cbiAgICAgIGNvbnN0IHVwZGF0ZWRQcm9maWxlRGF0YSA9IHtcbiAgICAgICAgLi4ucHJvZmlsZURhdGEsXG4gICAgICAgIGJpbzogJ0hpZ2hseSBleHBlcmllbmNlZCBwaHlzaWNpYW4gd2l0aCBmb2N1cyBvbiBwcmV2ZW50aXZlIGNhcmUnLFxuICAgICAgICB5ZWFyc09mRXhwZXJpZW5jZTogMTIsXG4gICAgICAgIGNlcnRpZmljYXRpb25zOiBbJ0JvYXJkIENlcnRpZmllZCcsICdBQ0xTIENlcnRpZmllZCddXG4gICAgICB9O1xuXG4gICAgICBjb25zdCB1cGRhdGVQcm9maWxlUmVzcG9uc2UgPSBhd2FpdCBhcGlDbGllbnQudXBkYXRlRG9jdG9yUHJvZmlsZShkb2N0b3JJZCwgdXBkYXRlZFByb2ZpbGVEYXRhKTtcbiAgICAgIGV4cGVjdCh1cGRhdGVQcm9maWxlUmVzcG9uc2Uuc3RhdHVzKS50b0JlKDIwMCk7XG4gICAgICBleHBlY3QodXBkYXRlUHJvZmlsZVJlc3BvbnNlLmRhdGEuc3VjY2VzcykudG9CZSh0cnVlKTtcblxuICAgICAgLy8gVXBkYXRlIHNlcnZpY2VzXG4gICAgICBjb25zdCBzZXJ2aWNlRGF0YSA9IFRlc3REYXRhRmFjdG9yeS5jcmVhdGVDb25zdWx0YXRpb25TZXJ2aWNlKGRvY3RvcklkKTtcbiAgICAgIGNvbnN0IGNyZWF0ZVNlcnZpY2VSZXNwb25zZSA9IGF3YWl0IGFwaUNsaWVudC5jcmVhdGVDb25zdWx0YXRpb25TZXJ2aWNlKGRvY3RvcklkLCBzZXJ2aWNlRGF0YSk7XG4gICAgICBjb25zdCBzZXJ2aWNlSWQgPSBjcmVhdGVTZXJ2aWNlUmVzcG9uc2UuZGF0YS5kYXRhLnNlcnZpY2VJZDtcblxuICAgICAgY29uc3QgdXBkYXRlZFNlcnZpY2VEYXRhID0ge1xuICAgICAgICAuLi5zZXJ2aWNlRGF0YSxcbiAgICAgICAgcHJpY2U6IDE1MCxcbiAgICAgICAgZGVzY3JpcHRpb246ICdVcGRhdGVkIGNvbXByZWhlbnNpdmUgY29uc3VsdGF0aW9uJ1xuICAgICAgfTtcblxuICAgICAgY29uc3QgdXBkYXRlU2VydmljZVJlc3BvbnNlID0gYXdhaXQgYXBpQ2xpZW50LnVwZGF0ZUNvbnN1bHRhdGlvblNlcnZpY2UoZG9jdG9ySWQsIHNlcnZpY2VJZCwgdXBkYXRlZFNlcnZpY2VEYXRhKTtcbiAgICAgIGV4cGVjdCh1cGRhdGVTZXJ2aWNlUmVzcG9uc2Uuc3RhdHVzKS50b0JlKDIwMCk7XG4gICAgICBleHBlY3QodXBkYXRlU2VydmljZVJlc3BvbnNlLmRhdGEuc3VjY2VzcykudG9CZSh0cnVlKTtcblxuICAgICAgLy8gVmVyaWZ5IGFsbCB1cGRhdGVzXG4gICAgICBjb25zdCBmaW5hbERvY3RvclJlc3BvbnNlID0gYXdhaXQgYXBpQ2xpZW50LmdldERvY3Rvcihkb2N0b3JJZCk7XG4gICAgICBleHBlY3QoZmluYWxEb2N0b3JSZXNwb25zZS5kYXRhLmRhdGEucGhvbmVOdW1iZXIpLnRvQmUoJysxNTU1MTIzNDU2Jyk7XG4gICAgICBleHBlY3QoZmluYWxEb2N0b3JSZXNwb25zZS5kYXRhLmRhdGEuc3BlY2lhbGl6YXRpb24pLnRvQmUoJ0ludGVybmFsIE1lZGljaW5lJyk7XG5cbiAgICAgIGNvbnN0IGZpbmFsUHJvZmlsZVJlc3BvbnNlID0gYXdhaXQgYXBpQ2xpZW50LmdldERvY3RvclByb2ZpbGUoZG9jdG9ySWQpO1xuICAgICAgZXhwZWN0KGZpbmFsUHJvZmlsZVJlc3BvbnNlLmRhdGEuZGF0YS55ZWFyc09mRXhwZXJpZW5jZSkudG9CZSgxMik7XG4gICAgICBleHBlY3QoZmluYWxQcm9maWxlUmVzcG9uc2UuZGF0YS5kYXRhLmNlcnRpZmljYXRpb25zKS50b0hhdmVMZW5ndGgoMik7XG5cbiAgICAgIGNvbnN0IGZpbmFsU2VydmljZXNSZXNwb25zZSA9IGF3YWl0IGFwaUNsaWVudC5nZXRDb25zdWx0YXRpb25TZXJ2aWNlcyhkb2N0b3JJZCk7XG4gICAgICBleHBlY3QoZmluYWxTZXJ2aWNlc1Jlc3BvbnNlLmRhdGEuZGF0YVswXS5wcmljZSkudG9CZSgxNTApO1xuICAgIH0pO1xuICB9KTtcbn0pOyJdfQ==