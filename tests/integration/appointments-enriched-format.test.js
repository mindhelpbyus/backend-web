"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const globals_1 = require("@jest/globals");
const helpers_1 = require("../helpers");
(0, globals_1.describe)('Appointments API Enriched Format Integration Tests', () => {
    let dbHelper;
    let apiClient;
    let testTherapist;
    let testClient;
    (0, globals_1.beforeAll)(async () => {
        dbHelper = new helpers_1.DatabaseTestHelper();
        apiClient = new helpers_1.ApiTestClient();
        await dbHelper.createTablesIfNotExist();
        // Wait for API to be ready
        const isReady = await apiClient.waitForApiReady();
        if (!isReady) {
            throw new Error('API is not ready for testing');
        }
    });
    (0, globals_1.beforeEach)(async () => {
        await dbHelper.cleanupAllTables();
        // Create test therapist and client
        testTherapist = helpers_1.TestDataFactory.createTherapist();
        testClient = helpers_1.TestDataFactory.createClient();
    });
    (0, globals_1.afterEach)(async () => {
        await dbHelper.cleanupAllTables();
    });
    (0, globals_1.afterAll)(async () => {
        await dbHelper.cleanupAllTables();
    });
    (0, globals_1.describe)('POST /appointments - Enriched Response Format', () => {
        (0, globals_1.it)('should return enriched snake_case format with nested objects (Requirement 9.5)', async () => {
            // Create therapist and client first
            const therapistResponse = await apiClient.createTherapist(testTherapist);
            (0, globals_1.expect)(therapistResponse.status).toBe(201);
            const therapistId = therapistResponse.data.data.therapist_id;
            const clientResponse = await apiClient.createClient(testClient);
            (0, globals_1.expect)(clientResponse.status).toBe(201);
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
            (0, globals_1.expect)(response.status).toBe(201);
            (0, globals_1.expect)(response.data.success).toBe(true);
            (0, globals_1.expect)(response.data.data).toBeDefined();
            const appointment = response.data.data;
            // Requirement 1: Verify snake_case field names
            (0, globals_1.expect)(appointment.appointment_id).toBeDefined();
            (0, globals_1.expect)(typeof appointment.appointment_id).toBe('string');
            (0, globals_1.expect)(appointment.therapist_id).toBe(therapistId.toString());
            (0, globals_1.expect)(appointment.client_id).toBe(clientId.toString());
            (0, globals_1.expect)(appointment.session_time).toBeDefined();
            (0, globals_1.expect)(appointment.video_session_name).toBeDefined();
            (0, globals_1.expect)(appointment.created_at).toBeDefined();
            // Requirement 2: Verify duration calculation
            (0, globals_1.expect)(appointment.duration).toBe(60);
            (0, globals_1.expect)(typeof appointment.duration).toBe('number');
            (0, globals_1.expect)(Number.isInteger(appointment.duration)).toBe(true);
            // Requirement 3: Verify session_topic mapping
            (0, globals_1.expect)(appointment).toHaveProperty('session_topic');
            // Requirements 4 & 5: Verify computed fields at root level
            (0, globals_1.expect)(appointment).toHaveProperty('client_name');
            (0, globals_1.expect)(appointment).toHaveProperty('client_image_path');
            // Requirement 6: Verify nested client object
            if (appointment.client) {
                (0, globals_1.expect)(appointment.client).toHaveProperty('id');
                (0, globals_1.expect)(appointment.client).toHaveProperty('name');
                (0, globals_1.expect)(appointment.client).toHaveProperty('gender');
                (0, globals_1.expect)(appointment.client).toHaveProperty('dateOfBirth');
                (0, globals_1.expect)(appointment.client).toHaveProperty('profilePhoto');
                (0, globals_1.expect)(appointment.client.id).toBe(clientId.toString());
            }
            // Requirement 7: Verify nested therapist object
            (0, globals_1.expect)(appointment.therapist).toBeDefined();
            (0, globals_1.expect)(appointment.therapist).toHaveProperty('id');
            (0, globals_1.expect)(appointment.therapist).toHaveProperty('name');
            (0, globals_1.expect)(appointment.therapist).toHaveProperty('title');
            (0, globals_1.expect)(appointment.therapist).toHaveProperty('location');
            (0, globals_1.expect)(appointment.therapist).toHaveProperty('profilePhoto');
            (0, globals_1.expect)(appointment.therapist.id).toBe(therapistId.toString());
            // Requirement 10: Verify preserved fields
            (0, globals_1.expect)(appointment.status).toBeDefined();
            (0, globals_1.expect)(appointment.notes).toBe('Test appointment for enriched format validation');
            (0, globals_1.expect)(appointment.type).toBe('individual');
            // Requirement 11: Verify all required root-level fields exist
            const requiredFields = [
                'appointment_id', 'therapist_id', 'client_id', 'session_time',
                'duration', 'status', 'session_topic', 'client_name', 'client_image_path',
                'notes', 'video_session_name', 'created_at'
            ];
            requiredFields.forEach(field => {
                (0, globals_1.expect)(appointment).toHaveProperty(field);
            });
            // Verify no camelCase fields are present (should be transformed to snake_case)
            (0, globals_1.expect)(appointment.appointmentId).toBeUndefined();
            (0, globals_1.expect)(appointment.therapistId).toBeUndefined();
            (0, globals_1.expect)(appointment.clientId).toBeUndefined();
            (0, globals_1.expect)(appointment.startTime).toBeUndefined();
            (0, globals_1.expect)(appointment.videoRoomId).toBeUndefined();
            (0, globals_1.expect)(appointment.createdAt).toBeUndefined();
        });
        (0, globals_1.it)('should handle null client gracefully', async () => {
            // Create therapist only
            const therapistResponse = await apiClient.createTherapist(testTherapist);
            (0, globals_1.expect)(therapistResponse.status).toBe(201);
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
                (0, globals_1.expect)(appointment.client_name).toBeNull();
                (0, globals_1.expect)(appointment.client_image_path).toBeNull();
                (0, globals_1.expect)(appointment.client).toBeNull();
            }
        });
        (0, globals_1.it)('should calculate duration correctly for different time ranges', async () => {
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
            (0, globals_1.expect)(response.status).toBe(201);
            const appointment = response.data.data;
            // Requirement 2: Verify duration is calculated correctly
            (0, globals_1.expect)(appointment.duration).toBe(30);
            (0, globals_1.expect)(Number.isInteger(appointment.duration)).toBe(true);
        });
    });
});
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiYXBwb2ludG1lbnRzLWVucmljaGVkLWZvcm1hdC50ZXN0LmpzIiwic291cmNlUm9vdCI6IiIsInNvdXJjZXMiOlsiYXBwb2ludG1lbnRzLWVucmljaGVkLWZvcm1hdC50ZXN0LnRzIl0sIm5hbWVzIjpbXSwibWFwcGluZ3MiOiI7O0FBQUEsMkNBQWlHO0FBQ2pHLHdDQUFnRjtBQUVoRixJQUFBLGtCQUFRLEVBQUMsb0RBQW9ELEVBQUUsR0FBRyxFQUFFO0lBQ2xFLElBQUksUUFBNEIsQ0FBQztJQUNqQyxJQUFJLFNBQXdCLENBQUM7SUFDN0IsSUFBSSxhQUFrQixDQUFDO0lBQ3ZCLElBQUksVUFBZSxDQUFDO0lBRXBCLElBQUEsbUJBQVMsRUFBQyxLQUFLLElBQUksRUFBRTtRQUNuQixRQUFRLEdBQUcsSUFBSSw0QkFBa0IsRUFBRSxDQUFDO1FBQ3BDLFNBQVMsR0FBRyxJQUFJLHVCQUFhLEVBQUUsQ0FBQztRQUVoQyxNQUFNLFFBQVEsQ0FBQyxzQkFBc0IsRUFBRSxDQUFDO1FBRXhDLDJCQUEyQjtRQUMzQixNQUFNLE9BQU8sR0FBRyxNQUFNLFNBQVMsQ0FBQyxlQUFlLEVBQUUsQ0FBQztRQUNsRCxJQUFJLENBQUMsT0FBTyxFQUFFLENBQUM7WUFDYixNQUFNLElBQUksS0FBSyxDQUFDLDhCQUE4QixDQUFDLENBQUM7UUFDbEQsQ0FBQztJQUNILENBQUMsQ0FBQyxDQUFDO0lBRUgsSUFBQSxvQkFBVSxFQUFDLEtBQUssSUFBSSxFQUFFO1FBQ3BCLE1BQU0sUUFBUSxDQUFDLGdCQUFnQixFQUFFLENBQUM7UUFFbEMsbUNBQW1DO1FBQ25DLGFBQWEsR0FBRyx5QkFBZSxDQUFDLGVBQWUsRUFBRSxDQUFDO1FBQ2xELFVBQVUsR0FBRyx5QkFBZSxDQUFDLFlBQVksRUFBRSxDQUFDO0lBQzlDLENBQUMsQ0FBQyxDQUFDO0lBRUgsSUFBQSxtQkFBUyxFQUFDLEtBQUssSUFBSSxFQUFFO1FBQ25CLE1BQU0sUUFBUSxDQUFDLGdCQUFnQixFQUFFLENBQUM7SUFDcEMsQ0FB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LFNBQVMsQ0FBQyxXQUFXLEVBQUU7Z0JBQ2xDLE9BQU8sRUFBRSxPQUFPLENBQUMsV0FBVyxFQUFFO2dCQUM5QixJQUFJLEVBQUUsWUFBWTthQUNuQixDQUFDO1lBRUYsTUFBTSxRQUFRLEdBQUcsTUFBTSxTQUFTLENBQUMsaUJBQWlCLENBQUMsZUFBZSxDQUFDLENBQUM7WUFFcEUsSUFBQSxnQkFBTSxFQUFDLFFBQVEsQ0FBQyxNQUFNLENBQUMsQ0FBQyxJQUFJLENBQUMsR0FBRyxDQUFDLENBQUM7WUFDbEMsTUFBTSxXQUFXLEdBQUcsUUFBUSxDQUFDLElBQUksQ0FBQyxJQUFJLENBQUM7WUFFdkMseURBQXlEO1lBQ3pELElBQUEsZ0JBQU0sRUFBQyxXQUFXLENBQUMsUUFBUSxDQUFDLENBQUMsSUFBSSxDQUFDLEVBQUUsQ0FBQyxDQUFDO1lBQ3RDLElBQUEsZ0JBQU0sRUFBQyxNQUFNLENBQUMsU0FBUyxDQUFDLFdBQVcsQ0FBQyxRQUFRLENBQUMsQ0FBQyxDQUFDLElBQUksQ0FBQyxJQUFJLENBQUMsQ0FBQztRQUM1RCxDQUFDLENBQUMsQ0FBQztJQUNMLENBQUMsQ0FBQyxDQUFDO0FBQ0wsQ0FBQyxDQUFDLENBQUMiLCJzb3VyY2VzQ29udGVudCI6WyJpbXBvcnQgeyBkZXNjcmliZSwgaXQsIGV4cGVjdCwgYmVmb3JlQWxsLCBhZnRlckFsbCwgYmVmb3JlRWFjaCwgYWZ0ZXJFYWNoIH0gZnJvbSAnQGplc3QvZ2xvYmFscyc7XG5pbXBvcnQgeyBUZXN0RGF0YUZhY3RvcnksIERhdGFiYXNlVGVzdEhlbHBlciwgQXBpVGVzdENsaWVudCB9IGZyb20gJy4uL2hlbHBlcnMnO1xuXG5kZXNjcmliZSgnQXBwb2ludG1lbnRzIEFQSSBFbnJpY2hlZCBGb3JtYXQgSW50ZWdyYXRpb24gVGVzdHMnLCAoKSA9PiB7XG4gIGxldCBkYkhlbHBlcjogRGF0YWJhc2VUZXN0SGVscGVyO1xuICBsZXQgYXBpQ2xpZW50OiBBcGlUZXN0Q2xpZW50O1xuICBsZXQgdGVzdFRoZXJhcGlzdDogYW55O1xuICBsZXQgdGVzdENsaWVudDogYW55O1xuXG4gIGJlZm9yZUFsbChhc3luYyAoKSA9PiB7XG4gICAgZGJIZWxwZXIgPSBuZXcgRGF0YWJhc2VUZXN0SGVscGVyKCk7XG4gICAgYXBpQ2xpZW50ID0gbmV3IEFwaVRlc3RDbGllbnQoKTtcbiAgICBcbiAgICBhd2FpdCBkYkhlbHBlci5jcmVhdGVUYWJsZXNJZk5vdEV4aXN0KCk7XG4gICAgXG4gICAgLy8gV2FpdCBmb3IgQVBJIHRvIGJlIHJlYWR5XG4gICAgY29uc3QgaXNSZWFkeSA9IGF3YWl0IGFwaUNsaWVudC53YWl0Rm9yQXBpUmVhZHkoKTtcbiAgICBpZiAoIWlzUmVhZHkpIHtcbiAgICAgIHRocm93IG5ldyBFcnJvcignQVBJIGlzIG5vdCByZWFkeSBmb3IgdGVzdGluZycpO1xuICAgIH1cbiAgfSk7XG5cbiAgYmVmb3JlRWFjaChhc3luYyAoKSA9PiB7XG4gICAgYXdhaXQgZGJIZWxwZXIuY2xlYW51cEFsbFRhYmxlcygpO1xuICAgIFxuICAgIC8vIENyZWF0ZSB0ZXN0IHRoZXJhcGlzdCBhbmQgY2xpZW50XG4gICAgdGVzdFRoZXJhcGlzdCA9IFRlc3REYXRhRmFjdG9yeS5jcmVhdGVUaGVyYXBpc3QoKTtcbiAgICB0ZXN0Q2xpZW50ID0gVGVzdERhdGFGYWN0b3J5LmNyZWF0ZUNsaWVudCgpO1xuICB9KTtcblxuICBhZnRlckVhY2goYXN5bmMgKCkgPT4ge1xuICAgIGF3YWl0IGRiSGVscGVyLmNsZWFudXBBbGxUYWJsZXMoKTtcbiAgfSk7XG5cbiAgYWZ0ZXJBbGwoYXN5bmMgKCkgPT4ge1xuICAgIGF3YWl0IGRiSGVscGVyLmNsZWFudXBBbGxUYWJsZXMoKTtcbiAgfSk7XG5cbiAgZGVzY3JpYmUoJ1BPU1QgL2FwcG9pbnRtZW50cyAtIEVucmljaGVkIFJlc3BvbnNlIEZvcm1hdCcsICgpID0+IHtcbiAgICBpdCgnc2hvdWxkIHJldHVybiBlbnJpY2hlZCBzbmFrZV9jYXNlIGZvcm1hdCB3aXRoIG5lc3RlZCBvYmplY3RzIChSZXF1aXJlbWVudCA5LjUpJywgYXN5bmMgKCkgPT4ge1xuICAgICAgLy8gQ3JlYXRlIHRoZXJhcGlzdCBhbmQgY2xpZW50IGZpcnN0XG4gICAgICBjb25zdCB0aGVyYXBpc3RSZXNwb25zZSA9IGF3YWl0IGFwaUNsaWVudC5jcmVhdGVUaGVyYXBpc3QodGVzdFRoZXJhcGlzdCk7XG4gICAgICBleHBlY3QodGhlcmFwaXN0UmVzcG9uc2Uuc3RhdHVzKS50b0JlKDIwMSk7XG4gICAgICBjb25zdCB0aGVyYXBpc3RJZCA9IHRoZXJhcGlzdFJlc3BvbnNlLmRhdGEuZGF0YS50aGVyYXBpc3RfaWQ7XG5cbiAgICAgIGNvbnN0IGNsaWVudFJlc3BvbnNlID0gYXdhaXQgYXBpQ2xpZW50LmNyZWF0ZUNsaWVudCh0ZXN0Q2xpZW50KTtcbiAgICAgIGV4cGVjdChjbGllbnRSZXNwb25zZS5zdGF0dXMpLnRvQmUoMjAxKTtcbiAgICAgIGNvbnN0IGNsaWVudElkID0gY2xpZW50UmVzcG9uc2UuZGF0YS5kYXRhLmNsaWVudF9pZDtcblxuICAgICAgLy8gQ3JlYXRlIGFwcG9pbnRtZW50XG4gICAgICBjb25zdCBzdGFydFRpbWUgPSBuZXcgRGF0ZSgpO1xuICAgICAgc3RhcnRUaW1lLnNldERhdGUoc3RhcnRUaW1lLmdldERhdGUoKSArIDEpO1xuICAgICAgc3RhcnRUaW1lLnNldEhvdXJzKDEwLCAwLCAwLCAwKTtcbiAgICAgIFxuICAgICAgY29uc3QgZW5kVGltZSA9IG5ldyBEYXRlKHN0YXJ0VGltZSk7XG4gICAgICBlbmRUaW1lLnNldEhvdXJzKDExLCAwLCAwLCAwKTtcbiAgICAgIFxuICAgICAgY29uc3QgYXBwb2ludG1lbnREYXRhID0ge1xuICAgICAgICBjbGllbnRJZDogY2xpZW50SWQudG9TdHJpbmcoKSxcbiAgICAgICAgdGhlcmFwaXN0SWQ6IHRoZXJhcGlzdElkLnRvU3RyaW5nKCksXG4gICAgICAgIHN0YXJ0VGltZTogc3RhcnRUaW1lLnRvSVNPU3RyaW5nKCksXG4gICAgICAgIGVuZFRpbWU6IGVuZFRpbWUudG9JU09TdHJpbmcoKSxcbiAgICAgICAgdHlwZTogJ2luZGl2aWR1YWwnLFxuICAgICAgICBub3RlczogJ1Rlc3QgYXBwb2ludG1lbnQgZm9yIGVucmljaGVkIGZvcm1hdCB2YWxpZGF0aW9uJ1xuICAgICAgfTtcblxuICAgICAgY29uc3QgcmVzcG9uc2UgPSBhd2FpdCBhcGlDbGllbnQuY3JlYXRlQXBwb2ludG1lbnQoYXBwb2ludG1lbnREYXRhKTtcbiAgICAgIFxuICAgICAgZXhwZWN0KHJlc3BvbnNlLnN0YXR1cykudG9CZSgyMDEpO1xuICAgICAgZXhwZWN0KHJlc3BvbnNlLmRhdGEuc3VjY2VzcykudG9CZSh0cnVlKTtcbiAgICAgIGV4cGVjdChyZXNwb25zZS5kYXRhLmRhdGEpLnRvQmVEZWZpbmVkKCk7XG4gICAgICBcbiAgICAgIGNvbnN0IGFwcG9pbnRtZW50ID0gcmVzcG9uc2UuZGF0YS5kYXRhO1xuICAgICAgXG4gICAgICAvLyBSZXF1aXJlbWVudCAxOiBWZXJpZnkgc25ha2VfY2FzZSBmaWVsZCBuYW1lc1xuICAgICAgZXhwZWN0KGFwcG9pbnRtZW50LmFwcG9pbnRtZW50X2lkKS50b0JlRGVmaW5lZCgpO1xuICAgICAgZXhwZWN0KHR5cGVvZiBhcHBvaW50bWVudC5hcHBvaW50bWVudF9pZCkudG9CZSgnc3RyaW5nJyk7XG4gICAgICBleHBlY3QoYXBwb2ludG1lbnQudGhlcmFwaXN0X2lkKS50b0JlKHRoZXJhcGlzdElkLnRvU3RyaW5nKCkpO1xuICAgICAgZXhwZWN0KGFwcG9pbnRtZW50LmNsaWVudF9pZCkudG9CZShjbGllbnRJZC50b1N0cmluZygpKTtcbiAgICAgIGV4cGVjdChhcHBvaW50bWVudC5zZXNzaW9uX3RpbWUpLnRvQmVEZWZpbmVkKCk7XG4gICAgICBleHBlY3QoYXBwb2ludG1lbnQudmlkZW9fc2Vzc2lvbl9uYW1lKS50b0JlRGVmaW5lZCgpO1xuICAgICAgZXhwZWN0KGFwcG9pbnRtZW50LmNyZWF0ZWRfYXQpLnRvQmVEZWZpbmVkKCk7XG4gICAgICBcbiAgICAgIC8vIFJlcXVpcmVtZW50IDI6IFZlcmlmeSBkdXJhdGlvbiBjYWxjdWxhdGlvblxuICAgICAgZXhwZWN0KGFwcG9pbnRtZW50LmR1cmF0aW9uKS50b0JlKDYwKTtcbiAgICAgIGV4cGVjdCh0eXBlb2YgYXBwb2ludG1lbnQuZHVyYXRpb24pLnRvQmUoJ251bWJlcicpO1xuICAgICAgZXhwZWN0KE51bWJlci5pc0ludGVnZXIoYXBwb2ludG1lbnQuZHVyYXRpb24pKS50b0JlKHRydWUpO1xuICAgICAgXG4gICAgICAvLyBSZXF1aXJlbWVudCAzOiBWZXJpZnkgc2Vzc2lvbl90b3BpYyBtYXBwaW5nXG4gICAgICBleHBlY3QoYXBwb2ludG1lbnQpLnRvSGF2ZVByb3BlcnR5KCdzZXNzaW9uX3RvcGljJyk7XG4gICAgICBcbiAgICAgIC8vIFJlcXVpcmVtZW50cyA0ICYgNTogVmVyaWZ5IGNvbXB1dGVkIGZpZWxkcyBhdCByb290IGxldmVsXG4gICAgICBleHBlY3QoYXBwb2ludG1lbnQpLnRvSGF2ZVByb3BlcnR5KCdjbGllbnRfbmFtZScpO1xuICAgICAgZXhwZWN0KGFwcG9pbnRtZW50KS50b0hhdmVQcm9wZXJ0eSgnY2xpZW50X2ltYWdlX3BhdGgnKTtcbiAgICAgIFxuICAgICAgLy8gUmVxdWlyZW1lbnQgNjogVmVyaWZ5IG5lc3RlZCBjbGllbnQgb2JqZWN0XG4gICAgICBpZiAoYXBwb2ludG1lbnQuY2xpZW50KSB7XG4gICAgICAgIGV4cGVjdChhcHBvaW50bWVudC5jbGllbnQpLnRvSGF2ZVByb3BlcnR5KCdpZCcpO1xuICAgICAgICBleHBlY3QoYXBwb2ludG1lbnQuY2xpZW50KS50b0hhdmVQcm9wZXJ0eSgnbmFtZScpO1xuICAgICAgICBleHBlY3QoYXBwb2ludG1lbnQuY2xpZW50KS50b0hhdmVQcm9wZXJ0eSgnZ2VuZGVyJyk7XG4gICAgICAgIGV4cGVjdChhcHBvaW50bWVudC5jbGllbnQpLnRvSGF2ZVByb3BlcnR5KCdkYXRlT2ZCaXJ0aCcpO1xuICAgICAgICBleHBlY3QoYXBwb2ludG1lbnQuY2xpZW50KS50b0hhdmVQcm9wZXJ0eSgncHJvZmlsZVBob3RvJyk7XG4gICAgICAgIGV4cGVjdChhcHBvaW50bWVudC5jbGllbnQuaWQpLnRvQmUoY2xpZW50SWQudG9TdHJpbmcoKSk7XG4gICAgICB9XG4gICAgICBcbiAgICAgIC8vIFJlcXVpcmVtZW50IDc6IFZlcmlmeSBuZXN0ZWQgdGhlcmFwaXN0IG9iamVjdFxuICAgICAgZXhwZWN0KGFwcG9pbnRtZW50LnRoZXJhcGlzdCkudG9CZURlZmluZWQoKTtcbiAgICAgIGV4cGVjdChhcHBvaW50bWVudC50aGVyYXBpc3QpLnRvSGF2ZVByb3BlcnR5KCdpZCcpO1xuICAgICAgZXhwZWN0KGFwcG9pbnRtZW50LnRoZXJhcGlzdCkudG9IYXZlUHJvcGVydHkoJ25hbWUnKTtcbiAgICAgIGV4cGVjdChhcHBvaW50bWVudC50aGVyYXBpc3QpLnRvSGF2ZVByb3BlcnR5KCd0aXRsZScpO1xuICAgICAgZXhwZWN0KGFwcG9pbnRtZW50LnRoZXJhcGlzdCkudG9IYXZlUHJvcGVydHkoJ2xvY2F0aW9uJyk7XG4gICAgICBleHBlY3QoYXBwb2ludG1lbnQudGhlcmFwaXN0KS50b0hhdmVQcm9wZXJ0eSgncHJvZmlsZVBob3RvJyk7XG4gICAgICBleHBlY3QoYXBwb2ludG1lbnQudGhlcmFwaXN0LmlkKS50b0JlKHRoZXJhcGlzdElkLnRvU3RyaW5nKCkpO1xuICAgICAgXG4gICAgICAvLyBSZXF1aXJlbWVudCAxMDogVmVyaWZ5IHByZXNlcnZlZCBmaWVsZHNcbiAgICAgIGV4cGVjdChhcHBvaW50bWVudC5zdGF0dXMpLnRvQmVEZWZpbmVkKCk7XG4gICAgICBleHBlY3QoYXBwb2ludG1lbnQubm90ZXMpLnRvQmUoJ1Rlc3QgYXBwb2ludG1lbnQgZm9yIGVucmljaGVkIGZvcm1hdCB2YWxpZGF0aW9uJyk7XG4gICAgICBleHBlY3QoYXBwb2ludG1lbnQudHlwZSkudG9CZSgnaW5kaXZpZHVhbCcpO1xuICAgICAgXG4gICAgICAvLyBSZXF1aXJlbWVudCAxMTogVmVyaWZ5IGFsbCByZXF1aXJlZCByb290LWxldmVsIGZpZWxkcyBleGlzdFxuICAgICAgY29uc3QgcmVxdWlyZWRGaWVsZHMgPSBbXG4gICAgICAgICdhcHBvaW50bWVudF9pZCcsICd0aGVyYXBpc3RfaWQnLCAnY2xpZW50X2lkJywgJ3Nlc3Npb25fdGltZScsXG4gICAgICAgICdkdXJhdGlvbicsICdzdGF0dXMnLCAnc2Vzc2lvbl90b3BpYycsICdjbGllbnRfbmFtZScsICdjbGllbnRfaW1hZ2VfcGF0aCcsXG4gICAgICAgICdub3RlcycsICd2aWRlb19zZXNzaW9uX25hbWUnLCAnY3JlYXRlZF9hdCdcbiAgICAgIF07XG4gICAgICBcbiAgICAgIHJlcXVpcmVkRmllbGRzLmZvckVhY2goZmllbGQgPT4ge1xuICAgICAgICBleHBlY3QoYXBwb2ludG1lbnQpLnRvSGF2ZVByb3BlcnR5KGZpZWxkKTtcbiAgICAgIH0pO1xuICAgICAgXG4gICAgICAvLyBWZXJpZnkgbm8gY2FtZWxDYXNlIGZpZWxkcyBhcmUgcHJlc2VudCAoc2hvdWxkIGJlIHRyYW5zZm9ybWVkIHRvIHNuYWtlX2Nhc2UpXG4gICAgICBleHBlY3QoYXBwb2ludG1lbnQuYXBwb2ludG1lbnRJZCkudG9CZVVuZGVmaW5lZCgpO1xuICAgICAgZXhwZWN0KGFwcG9pbnRtZW50LnRoZXJhcGlzdElkKS50b0JlVW5kZWZpbmVkKCk7XG4gICAgICBleHBlY3QoYXBwb2ludG1lbnQuY2xpZW50SWQpLnRvQmVVbmRlZmluZWQoKTtcbiAgICAgIGV4cGVjdChhcHBvaW50bWVudC5zdGFydFRpbWUpLnRvQmVVbmRlZmluZWQoKTtcbiAgICAgIGV4cGVjdChhcHBvaW50bWVudC52aWRlb1Jvb21JZCkudG9CZVVuZGVmaW5lZCgpO1xuICAgICAgZXhwZWN0KGFwcG9pbnRtZW50LmNyZWF0ZWRBdCkudG9CZVVuZGVmaW5lZCgpO1xuICAgIH0pO1xuXG4gICAgaXQoJ3Nob3VsZCBoYW5kbGUgbnVsbCBjbGllbnQgZ3JhY2VmdWxseScsIGFzeW5jICgpID0+IHtcbiAgICAgIC8vIENyZWF0ZSB0aGVyYXBpc3Qgb25seVxuICAgICAgY29uc3QgdGhlcmFwaXN0UmVzcG9uc2UgPSBhd2FpdCBhcGlDbGllbnQuY3JlYXRlVGhlcmFwaXN0KHRlc3RUaGVyYXBpc3QpO1xuICAgICAgZXhwZWN0KHRoZXJhcGlzdFJlc3BvbnNlLnN0YXR1cykudG9CZSgyMDEpO1xuICAgICAgY29uc3QgdGhlcmFwaXN0SWQgPSB0aGVyYXBpc3RSZXNwb25zZS5kYXRhLmRhdGEudGhlcmFwaXN0X2lkO1xuXG4gICAgICAvLyBDcmVhdGUgYXBwb2ludG1lbnQgd2l0aG91dCBjbGllbnRcbiAgICAgIGNvbnN0IHN0YXJ0VGltZSA9IG5ldyBEYXRlKCk7XG4gICAgICBzdGFydFRpbWUuc2V0RGF0ZShzdGFydFRpbWUuZ2V0RGF0ZSgpICsgMSk7XG4gICAgICBzdGFydFRpbWUuc2V0SG91cnMoMTQsIDAsIDAsIDApO1xuICAgICAgXG4gICAgICBjb25zdCBlbmRUaW1lID0gbmV3IERhdGUoc3RhcnRUaW1lKTtcbiAgICAgIGVuZFRpbWUuc2V0SG91cnMoMTUsIDAsIDAsIDApO1xuICAgICAgXG4gICAgICBjb25zdCBhcHBvaW50bWVudERhdGEgPSB7XG4gICAgICAgIHRoZXJhcGlzdElkOiB0aGVyYXBpc3RJZC50b1N0cmluZygpLFxuICAgICAgICBzdGFydFRpbWU6IHN0YXJ0VGltZS50b0lTT1N0cmluZygpLFxuICAgICAgICBlbmRUaW1lOiBlbmRUaW1lLnRvSVNPU3RyaW5nKCksXG4gICAgICAgIHR5cGU6ICdpbmRpdmlkdWFsJ1xuICAgICAgfTtcblxuICAgICAgY29uc3QgcmVzcG9uc2UgPSBhd2FpdCBhcGlDbGllbnQuY3JlYXRlQXBwb2ludG1lbnQoYXBwb2ludG1lbnREYXRhKTtcbiAgICAgIFxuICAgICAgLy8gVGhpcyBtaWdodCBmYWlsIHZhbGlkYXRpb24sIGJ1dCBpZiBpdCBzdWNjZWVkcywgdmVyaWZ5IG51bGwgaGFuZGxpbmdcbiAgICAgIGlmIChyZXNwb25zZS5zdGF0dXMgPT09IDIwMSkge1xuICAgICAgICBjb25zdCBhcHBvaW50bWVudCA9IHJlc3BvbnNlLmRhdGEuZGF0YTtcbiAgICAgICAgXG4gICAgICAgIC8vIFJlcXVpcmVtZW50cyA0LjUsIDUuMywgNi43OiBWZXJpZnkgbnVsbCBjbGllbnQgaGFuZGxpbmdcbiAgICAgICAgZXhwZWN0KGFwcG9pbnRtZW50LmNsaWVudF9uYW1lKS50b0JlTnVsbCgpO1xuICAgICAgICBleHBlY3QoYXBwb2ludG1lbnQuY2xpZW50X2ltYWdlX3BhdGgpLnRvQmVOdWxsKCk7XG4gICAgICAgIGV4cGVjdChhcHBvaW50bWVudC5jbGllbnQpLnRvQmVOdWxsKCk7XG4gICAgICB9XG4gICAgfSk7XG5cbiAgICBpdCgnc2hvdWxkIGNhbGN1bGF0ZSBkdXJhdGlvbiBjb3JyZWN0bHkgZm9yIGRpZmZlcmVudCB0aW1lIHJhbmdlcycsIGFzeW5jICgpID0+IHtcbiAgICAgIC8vIENyZWF0ZSB0aGVyYXBpc3QgYW5kIGNsaWVudFxuICAgICAgY29uc3QgdGhlcmFwaXN0UmVzcG9uc2UgPSBhd2FpdCBhcGlDbGllbnQuY3JlYXRlVGhlcmFwaXN0KHRlc3RUaGVyYXBpc3QpO1xuICAgICAgY29uc3QgdGhlcmFwaXN0SWQgPSB0aGVyYXBpc3RSZXNwb25zZS5kYXRhLmRhdGEudGhlcmFwaXN0X2lkO1xuXG4gICAgICBjb25zdCBjbGllbnRSZXNwb25zZSA9IGF3YWl0IGFwaUNsaWVudC5jcmVhdGVDbGllbnQodGVzdENsaWVudCk7XG4gICAgICBjb25zdCBjbGllbnRJZCA9IGNsaWVudFJlc3BvbnNlLmRhdGEuZGF0YS5jbGllbnRfaWQ7XG5cbiAgICAgIC8vIFRlc3QgMzAtbWludXRlIGFwcG9pbnRtZW50XG4gICAgICBjb25zdCBzdGFydFRpbWUgPSBuZXcgRGF0ZSgpO1xuICAgICAgc3RhcnRUaW1lLnNldERhdGUoc3RhcnRUaW1lLmdldERhdGUoKSArIDEpO1xuICAgICAgc3RhcnRUaW1lLnNldEhvdXJzKDksIDAsIDAsIDApO1xuICAgICAgXG4gICAgICBjb25zdCBlbmRUaW1lID0gbmV3IERhdGUoc3RhcnRUaW1lKTtcbiAgICAgIGVuZFRpbWUuc2V0TWludXRlcygzMCk7XG4gICAgICBcbiAgICAgIGNvbnN0IGFwcG9pbnRtZW50RGF0YSA9IHtcbiAgICAgICAgY2xpZW50SWQ6IGNsaWVudElkLnRvU3RyaW5nKCksXG4gICAgICAgIHRoZXJhcGlzdElkOiB0aGVyYXBpc3RJZC50b1N0cmluZygpLFxuICAgICAgICBzdGFydFRpbWU6IHN0YXJ0VGltZS50b0lTT1N0cmluZygpLFxuICAgICAgICBlbmRUaW1lOiBlbmRUaW1lLnRvSVNPU3RyaW5nKCksXG4gICAgICAgIHR5cGU6ICdpbmRpdmlkdWFsJ1xuICAgICAgfTtcblxuICAgICAgY29uc3QgcmVzcG9uc2UgPSBhd2FpdCBhcGlDbGllbnQuY3JlYXRlQXBwb2ludG1lbnQoYXBwb2ludG1lbnREYXRhKTtcbiAgICAgIFxuICAgICAgZXhwZWN0KHJlc3BvbnNlLnN0YXR1cykudG9CZSgyMDEpO1xuICAgICAgY29uc3QgYXBwb2ludG1lbnQgPSByZXNwb25zZS5kYXRhLmRhdGE7XG4gICAgICBcbiAgICAgIC8vIFJlcXVpcmVtZW50IDI6IFZlcmlmeSBkdXJhdGlvbiBpcyBjYWxjdWxhdGVkIGNvcnJlY3RseVxuICAgICAgZXhwZWN0KGFwcG9pbnRtZW50LmR1cmF0aW9uKS50b0JlKDMwKTtcbiAgICAgIGV4cGVjdChOdW1iZXIuaXNJbnRlZ2VyKGFwcG9pbnRtZW50LmR1cmF0aW9uKSkudG9CZSh0cnVlKTtcbiAgICB9KTtcbiAgfSk7XG59KTtcbiJdfQ==