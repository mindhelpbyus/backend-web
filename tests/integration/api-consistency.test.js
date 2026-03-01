"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const globals_1 = require("@jest/globals");
const helpers_1 = require("../helpers");
(0, globals_1.describe)('API Consistency Integration Tests', () => {
    let dbHelper;
    let apiClient;
    let testTherapist;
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
        testTherapist = helpers_1.TestDataFactory.createTherapist();
    });
    (0, globals_1.afterEach)(async () => {
        await dbHelper.cleanupAllTables();
    });
    (0, globals_1.afterAll)(async () => {
        await dbHelper.cleanupAllTables();
    });
    (0, globals_1.describe)('Cross-API Data Consistency', () => {
        (0, globals_1.it)('should maintain data consistency across therapist APIs', async () => {
            // 1. Create therapist via basic info API
            const createResponse = await apiClient.createTherapist(testTherapist);
            (0, globals_1.expect)(createResponse.status).toBe(201);
            (0, globals_1.expect)(createResponse.data.success).toBe(true);
            const therapistId = createResponse.data.data.therapist_id;
            // 2. Verify therapist exists in basic info API
            const getResponse = await apiClient.getTherapist(therapistId);
            (0, globals_1.expect)(getResponse.status).toBe(200);
            (0, globals_1.expect)(getResponse.data.success).toBe(true);
            (0, globals_1.expect)(getResponse.data.data.therapist_id).toBe(therapistId);
            // 3. Create consultation service (should reference existing therapist)
            const serviceData = helpers_1.TestDataFactory.createConsultationService(therapistId);
            const serviceResponse = await apiClient.createConsultationService(therapistId, serviceData);
            (0, globals_1.expect)(serviceResponse.status).toBe(201);
            (0, globals_1.expect)(serviceResponse.data.success).toBe(true);
            // 4. Create therapist availability (should reference existing therapist)
            const availabilityData = helpers_1.TestDataFactory.createTherapistAvailability(therapistId);
            const availabilityResponse = await apiClient.createTherapistAvailability(therapistId, availabilityData);
            (0, globals_1.expect)(availabilityResponse.status).toBe(201);
            (0, globals_1.expect)(availabilityResponse.data.success).toBe(true);
            // 5. Verify all related data exists
            const servicesResponse = await apiClient.getConsultationServices(therapistId);
            (0, globals_1.expect)(servicesResponse.status).toBe(200);
            (0, globals_1.expect)(servicesResponse.data.data.length).toBeGreaterThan(0);
            const therapistAvailabilityResponse = await apiClient.getTherapistAvailability(therapistId);
            (0, globals_1.expect)(therapistAvailabilityResponse.status).toBe(200);
            (0, globals_1.expect)(therapistAvailabilityResponse.data.data.length).toBeGreaterThan(0);
        });
        (0, globals_1.it)('should prevent orphaned records when therapist does not exist', async () => {
            var _a, _b;
            const nonExistentTherapistId = 'non-existent-therapist-id';
            // Attempt to create consultation service for non-existent therapist
            const serviceData = helpers_1.TestDataFactory.createConsultationService(nonExistentTherapistId);
            const serviceResponse = await apiClient.createConsultationService(nonExistentTherapistId, serviceData);
            (0, globals_1.expect)(serviceResponse.status).toBe(404);
            (0, globals_1.expect)(serviceResponse.data.success).toBe(false);
            (0, globals_1.expect)((_a = serviceResponse.data.error) === null || _a === void 0 ? void 0 : _a.code).toBe('NOT_FOUND');
            // Attempt to create availability for non-existent therapist
            const availabilityData = helpers_1.TestDataFactory.createTherapistAvailability(nonExistentTherapistId);
            const availabilityResponse = await apiClient.createTherapistAvailability(nonExistentTherapistId, availabilityData);
            (0, globals_1.expect)(availabilityResponse.status).toBe(404);
            (0, globals_1.expect)(availabilityResponse.data.success).toBe(false);
            (0, globals_1.expect)((_b = availabilityResponse.data.error) === null || _b === void 0 ? void 0 : _b.code).toBe('NOT_FOUND');
        });
    });
    (0, globals_1.describe)('Error Response Consistency', () => {
        (0, globals_1.it)('should return consistent error formats across all APIs', async () => {
            var _a, _b;
            const invalidTherapistData = {
                first_name: '',
                last_name: '',
                email: 'invalid-email'
            };
            const response = await apiClient.createTherapist(invalidTherapistData);
            (0, globals_1.expect)(response.status).toBe(400);
            (0, globals_1.expect)(response.data.success).toBe(false);
            (0, globals_1.expect)(response.data.error).toBeDefined();
            (0, globals_1.expect)((_a = response.data.error) === null || _a === void 0 ? void 0 : _a.code).toBe('VALIDATION_ERROR');
            (0, globals_1.expect)((_b = response.data.error) === null || _b === void 0 ? void 0 : _b.message).toBeDefined();
            (0, globals_1.expect)(response.data.requestId).toBeDefined();
            (0, globals_1.expect)(response.data.timestamp).toBeDefined();
        });
        (0, globals_1.it)('should return consistent 404 errors for non-existent resources', async () => {
            var _a, _b, _c;
            const nonExistentId = 'non-existent-id';
            const therapistResponse = await apiClient.getTherapist(nonExistentId);
            (0, globals_1.expect)(therapistResponse.status).toBe(404);
            (0, globals_1.expect)(therapistResponse.data.success).toBe(false);
            (0, globals_1.expect)((_a = therapistResponse.data.error) === null || _a === void 0 ? void 0 : _a.code).toBe('NOT_FOUND');
            const servicesResponse = await apiClient.getConsultationServices(nonExistentId);
            (0, globals_1.expect)(servicesResponse.status).toBe(404);
            (0, globals_1.expect)(servicesResponse.data.success).toBe(false);
            (0, globals_1.expect)((_b = servicesResponse.data.error) === null || _b === void 0 ? void 0 : _b.code).toBe('NOT_FOUND');
            const availabilityResponse = await apiClient.getTherapistAvailability(nonExistentId);
            (0, globals_1.expect)(availabilityResponse.status).toBe(404);
            (0, globals_1.expect)(availabilityResponse.data.success).toBe(false);
            (0, globals_1.expect)((_c = availabilityResponse.data.error) === null || _c === void 0 ? void 0 : _c.code).toBe('NOT_FOUND');
        });
    });
    (0, globals_1.describe)('Response Format Consistency', () => {
        (0, globals_1.it)('should return consistent success response formats', async () => {
            // Create therapist
            const createResponse = await apiClient.createTherapist(testTherapist);
            (0, globals_1.expect)(createResponse.data).toMatchObject({
                success: true,
                data: globals_1.expect.any(Object),
                requestId: globals_1.expect.any(String),
                timestamp: globals_1.expect.any(String)
            });
            const therapistId = createResponse.data.data.therapist_id;
            // Get therapist
            const getResponse = await apiClient.getTherapist(therapistId);
            (0, globals_1.expect)(getResponse.data).toMatchObject({
                success: true,
                data: globals_1.expect.any(Object),
                requestId: globals_1.expect.any(String),
                timestamp: globals_1.expect.any(String)
            });
            // List therapists
            const listResponse = await apiClient.listTherapists();
            (0, globals_1.expect)(listResponse.data).toMatchObject({
                success: true,
                data: globals_1.expect.any(Array),
                requestId: globals_1.expect.any(String),
                timestamp: globals_1.expect.any(String)
            });
        });
        (0, globals_1.it)('should include proper CORS headers', async () => {
            const response = await apiClient.listTherapists();
            // Note: In a real test, you would check the actual headers
            // This is a placeholder for header validation
            (0, globals_1.expect)(response.status).toBe(200);
            // expect(response.headers['access-control-allow-origin']).toBeDefined();
            // expect(response.headers['access-control-allow-methods']).toBeDefined();
            // expect(response.headers['access-control-allow-headers']).toBeDefined();
        });
    });
    (0, globals_1.describe)('Referential Integrity Validation', () => {
        (0, globals_1.it)('should validate therapist existence before creating related records', async () => {
            // Create therapist first
            const createResponse = await apiClient.createTherapist(testTherapist);
            const therapistId = createResponse.data.data.therapist_id;
            // Create consultation service - should succeed
            const serviceData = helpers_1.TestDataFactory.createConsultationService(therapistId);
            const serviceResponse = await apiClient.createConsultationService(therapistId, serviceData);
            (0, globals_1.expect)(serviceResponse.status).toBe(201);
            // Create availability - should succeed
            const availabilityData = helpers_1.TestDataFactory.createTherapistAvailability(therapistId);
            const availabilityResponse = await apiClient.createTherapistAvailability(therapistId, availabilityData);
            (0, globals_1.expect)(availabilityResponse.status).toBe(201);
            // Delete therapist
            await apiClient.deleteTherapist(therapistId);
            // Try to create new service for deleted therapist - should fail
            const newServiceData = helpers_1.TestDataFactory.createConsultationService(therapistId);
            const newServiceResponse = await apiClient.createConsultationService(therapistId, newServiceData);
            (0, globals_1.expect)(newServiceResponse.status).toBe(404);
        });
        (0, globals_1.it)('should handle duplicate prevention consistently', async () => {
            var _a;
            // Create therapist
            const createResponse = await apiClient.createTherapist(testTherapist);
            const therapistId = createResponse.data.data.therapist_id;
            // Create consultation service
            const serviceData = helpers_1.TestDataFactory.createConsultationService(therapistId, {
                serviceName: 'Unique Service'
            });
            const firstServiceResponse = await apiClient.createConsultationService(therapistId, serviceData);
            (0, globals_1.expect)(firstServiceResponse.status).toBe(201);
            // Try to create duplicate service
            const duplicateServiceResponse = await apiClient.createConsultationService(therapistId, serviceData);
            (0, globals_1.expect)(duplicateServiceResponse.status).toBe(409);
            (0, globals_1.expect)((_a = duplicateServiceResponse.data.error) === null || _a === void 0 ? void 0 : _a.code).toBe('DUPLICATE_ERROR');
        });
    });
});
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiYXBpLWNvbnNpc3RlbmN5LnRlc3QuanMiLCJzb3VyY2VSb290IjoiIiwic291cmNlcyI6WyJhcGktY29uc2lzdGVuY3kudGVzdC50cyJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiOztBQUFBLDJDQUFpRztBQUNqRyx3Q0FBZ0Y7QUFFaEYsSUFBQSxrQkFBUSxFQUFDLG1DQUFtQyxFQUFFLEdBQUcsRUFBRTtJQUNqRCxJQUFJLFFBQTRCLENBQUM7SUFDakMsSUFBSSxTQUF3QixDQUFDO0lBQzdCLElBQUksYUFBa0IsQ0FBQztJQUV2QixJQUFBLG1CQUFTLEVBQUMsS0FBSyxJQUFJLEVBQUU7UUFDbkIsUUFBUSxHQUFHLElBQUksNEJBQWtCLEVBQUUsQ0FBQztRQUNwQyxTQUFTLEdBQUcsSUFBSSx1QkFBYSxFQUFFLENBQUM7UUFFaEMsTUFBTSxRQUFRLENBQUMsc0JBQXNCLEVBQUUsQ0FBQztRQUV4QywyQkFBMkI7UUFDM0IsTUFBTSxPQUFPLEdBQUcsTUFBTSxTQUFTLENBQUMsZUFBZSxFQUFFLENBQUM7UUFDbEQsSUFBSSxDQUFDLE9BQU8sRUFBRSxDQUFDO1lBQ2IsTUFBTSxJQUFJLEtBQUssQ0FBQyw4QkFBOEIsQ0FBQyxDQUFDO1FBQ2xELENBQUM7SUFDSCxDQUFDLENBQUMsQ0FBQztJQUVILElBQUEsb0JBQVUsRUFBQyxLQUFLLElBQUksRUFBRTtRQUNwQixNQUFNLFFBQVEsQ0FBQyxnQkFBZ0IsRUFBRSxDQUFDO1FBQ2xDLGFBQWEsR0FBRyx5QkFBZSxDQUFDLGVBQWUsRUFBRSxDQUFDO0lBQ3BELENBQUMsQ0FBQyxDQUFDO0lBRUgsSUFBQSxtQkFBUyxFQUFDLEtBQUssSUFBSSxFQUFFO1FBQ25CLE1BQU0sUUFBUSxDQUFDLGdCQUFnQixFQUFFLENBQUM7SUFDcEMsQ0FBQyxDQUFDLENBQUM7SUFFSCxJQUFBLGtCQUFRLEVBQUMsS0FBSyxJQUFJLEVBQUU7UUFDbEIsTUFBTSxRQUFRLENBQUMsZ0JBQWdCLEVBQUUsQ0FBQztJQUNwQyxDQUFDLENBQUMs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LDhCQUE4QjtZQUM5QixNQUFNLFdBQVcsR0FBRyx5QkFBZSxDQUFDLHlCQUF5QixDQUFDLFdBQVcsRUFBRTtnQkFDekUsV0FBVyxFQUFFLGdCQUFnQjthQUM5QixDQUFDLENBQUM7WUFDSCxNQUFNLG9CQUFvQixHQUFHLE1BQU0sU0FBUyxDQUFDLHlCQUF5QixDQUFDLFdBQVcsRUFBRSxXQUFXLENBQUMsQ0FBQztZQUNqRyxJQUFBLGdCQUFNLEVBQUMsb0JBQW9CLENBQUMsTUFBTSxDQUFDLENBQUMsSUFBSSxDQUFDLEdBQUcsQ0FBQyxDQUFDO1lBRTlDLGtDQUFrQztZQUNsQyxNQUFNLHdCQUF3QixHQUFHLE1BQU0sU0FBUyxDQUFDLHlCQUF5QixDQUFDLFdBQVcsRUFBRSxXQUFXLENBQUMsQ0FBQztZQUNyRyxJQUFBLGdCQUFNLEVBQUMsd0JBQXdCLENBQUMsTUFBTSxDQUFDLENBQUMsSUFBSSxDQUFDLEdBQUcsQ0FBQyxDQUFDO1lBQ2xELElBQUEsZ0JBQU0sRUFBQyxNQUFBLHdCQUF3QixDQUFDLElBQUksQ0FBQyxLQUFLLDBDQUFFLElBQUksQ0FBQyxDQUFDLElBQUksQ0FBQyxpQkFBaUIsQ0FBQyxDQUFDO1FBQzVFLENBQUMsQ0FBQyxDQUFDO0lBQ0wsQ0FBQyxDQUFDLENBQUM7QUFDTCxDQUFDLENBQUMsQ0FBQyIsInNvdXJjZXNDb250ZW50IjpbImltcG9ydCB7IGRlc2NyaWJlLCBpdCwgZXhwZWN0LCBiZWZvcmVBbGwsIGFmdGVyQWxsLCBiZWZvcmVFYWNoLCBhZnRlckVhY2ggfSBmcm9tICdAamVzdC9nbG9iYWxzJztcbmltcG9ydCB7IFRlc3REYXRhRmFjdG9yeSwgRGF0YWJhc2VUZXN0SGVscGVyLCBBcGlUZXN0Q2xpZW50IH0gZnJvbSAnLi4vaGVscGVycyc7XG5cbmRlc2NyaWJlKCdBUEkgQ29uc2lzdGVuY3kgSW50ZWdyYXRpb24gVGVzdHMnLCAoKSA9PiB7XG4gIGxldCBkYkhlbHBlcjogRGF0YWJhc2VUZXN0SGVscGVyO1xuICBsZXQgYXBpQ2xpZW50OiBBcGlUZXN0Q2xpZW50O1xuICBsZXQgdGVzdFRoZXJhcGlzdDogYW55O1xuXG4gIGJlZm9yZUFsbChhc3luYyAoKSA9PiB7XG4gICAgZGJIZWxwZXIgPSBuZXcgRGF0YWJhc2VUZXN0SGVscGVyKCk7XG4gICAgYXBpQ2xpZW50ID0gbmV3IEFwaVRlc3RDbGllbnQoKTtcbiAgICBcbiAgICBhd2FpdCBkYkhlbHBlci5jcmVhdGVUYWJsZXNJZk5vdEV4aXN0KCk7XG4gICAgXG4gICAgLy8gV2FpdCBmb3IgQVBJIHRvIGJlIHJlYWR5XG4gICAgY29uc3QgaXNSZWFkeSA9IGF3YWl0IGFwaUNsaWVudC53YWl0Rm9yQXBpUmVhZHkoKTtcbiAgICBpZiAoIWlzUmVhZHkpIHtcbiAgICAgIHRocm93IG5ldyBFcnJvcignQVBJIGlzIG5vdCByZWFkeSBmb3IgdGVzdGluZycpO1xuICAgIH1cbiAgfSk7XG5cbiAgYmVmb3JlRWFjaChhc3luYyAoKSA9PiB7XG4gICAgYXdhaXQgZGJIZWxwZXIuY2xlYW51cEFsbFRhYmxlcygpO1xuICAgIHRlc3RUaGVyYXBpc3QgPSBUZXN0RGF0YUZhY3RvcnkuY3JlYXRlVGhlcmFwaXN0KCk7XG4gIH0pO1xuXG4gIGFmdGVyRWFjaChhc3luYyAoKSA9PiB7XG4gICAgYXdhaXQgZGJIZWxwZXIuY2xlYW51cEFsbFRhYmxlcygpO1xuICB9KTtcblxuICBhZnRlckFsbChhc3luYyAoKSA9PiB7XG4gICAgYXdhaXQgZGJIZWxwZXIuY2xlYW51cEFsbFRhYmxlcygpO1xuICB9KTtcblxuICBkZXNjcmliZSgnQ3Jvc3MtQVBJIERhdGEgQ29uc2lzdGVuY3knLCAoKSA9PiB7XG4gICAgaXQoJ3Nob3VsZCBtYWludGFpbiBkYXRhIGNvbnNpc3RlbmN5IGFjcm9zcyB0aGVyYXBpc3QgQVBJcycsIGFzeW5jICgpID0+IHtcbiAgICAgIC8vIDEuIENyZWF0ZSB0aGVyYXBpc3QgdmlhIGJhc2ljIGluZm8gQVBJXG4gICAgICBjb25zdCBjcmVhdGVSZXNwb25zZSA9IGF3YWl0IGFwaUNsaWVudC5jcmVhdGVUaGVyYXBpc3QodGVzdFRoZXJhcGlzdCk7XG4gICAgICBleHBlY3QoY3JlYXRlUmVzcG9uc2Uuc3RhdHVzKS50b0JlKDIwMSk7XG4gICAgICBleHBlY3QoY3JlYXRlUmVzcG9uc2UuZGF0YS5zdWNjZXNzKS50b0JlKHRydWUpO1xuXG4gICAgICBjb25zdCB0aGVyYXBpc3RJZCA9IGNyZWF0ZVJlc3BvbnNlLmRhdGEuZGF0YS50aGVyYXBpc3RfaWQ7XG5cbiAgICAgIC8vIDIuIFZlcmlmeSB0aGVyYXBpc3QgZXhpc3RzIGluIGJhc2ljIGluZm8gQVBJXG4gICAgICBjb25zdCBnZXRSZXNwb25zZSA9IGF3YWl0IGFwaUNsaWVudC5nZXRUaGVyYXBpc3QodGhlcmFwaXN0SWQpO1xuICAgICAgZXhwZWN0KGdldFJlc3BvbnNlLnN0YXR1cykudG9CZSgyMDApO1xuICAgICAgZXhwZWN0KGdldFJlc3BvbnNlLmRhdGEuc3VjY2VzcykudG9CZSh0cnVlKTtcbiAgICAgIGV4cGVjdChnZXRSZXNwb25zZS5kYXRhLmRhdGEudGhlcmFwaXN0X2lkKS50b0JlKHRoZXJhcGlzdElkKTtcblxuICAgICAgLy8gMy4gQ3JlYXRlIGNvbnN1bHRhdGlvbiBzZXJ2aWNlIChzaG91bGQgcmVmZXJlbmNlIGV4aXN0aW5nIHRoZXJhcGlzdClcbiAgICAgIGNvbnN0IHNlcnZpY2VEYXRhID0gVGVzdERhdGFGYWN0b3J5LmNyZWF0ZUNvbnN1bHRhdGlvblNlcnZpY2UodGhlcmFwaXN0SWQpO1xuICAgICAgY29uc3Qgc2VydmljZVJlc3BvbnNlID0gYXdhaXQgYXBpQ2xpZW50LmNyZWF0ZUNvbnN1bHRhdGlvblNlcnZpY2UodGhlcmFwaXN0SWQsIHNlcnZpY2VEYXRhKTtcbiAgICAgIGV4cGVjdChzZXJ2aWNlUmVzcG9uc2Uuc3RhdHVzKS50b0JlKDIwMSk7XG4gICAgICBleHBlY3Qoc2VydmljZVJlc3BvbnNlLmRhdGEuc3VjY2VzcykudG9CZSh0cnVlKTtcblxuICAgICAgLy8gNC4gQ3JlYXRlIHRoZXJhcGlzdCBhdmFpbGFiaWxpdHkgKHNob3VsZCByZWZlcmVuY2UgZXhpc3RpbmcgdGhlcmFwaXN0KVxuICAgICAgY29uc3QgYXZhaWxhYmlsaXR5RGF0YSA9IFRlc3REYXRhRmFjdG9yeS5jcmVhdGVUaGVyYXBpc3RBdmFpbGFiaWxpdHkodGhlcmFwaXN0SWQpO1xuICAgICAgY29uc3QgYXZhaWxhYmlsaXR5UmVzcG9uc2UgPSBhd2FpdCBhcGlDbGllbnQuY3JlYXRlVGhlcmFwaXN0QXZhaWxhYmlsaXR5KHRoZXJhcGlzdElkLCBhdmFpbGFiaWxpdHlEYXRhKTtcbiAgICAgIGV4cGVjdChhdmFpbGFiaWxpdHlSZXNwb25zZS5zdGF0dXMpLnRvQmUoMjAxKTtcbiAgICAgIGV4cGVjdChhdmFpbGFiaWxpdHlSZXNwb25zZS5kYXRhLnN1Y2Nlc3MpLnRvQmUodHJ1ZSk7XG5cbiAgICAgIC8vIDUuIFZlcmlmeSBhbGwgcmVsYXRlZCBkYXRhIGV4aXN0c1xuICAgICAgY29uc3Qgc2VydmljZXNSZXNwb25zZSA9IGF3YWl0IGFwaUNsaWVudC5nZXRDb25zdWx0YXRpb25TZXJ2aWNlcyh0aGVyYXBpc3RJZCk7XG4gICAgICBleHBlY3Qoc2VydmljZXNSZXNwb25zZS5zdGF0dXMpLnRvQmUoMjAwKTtcbiAgICAgIGV4cGVjdChzZXJ2aWNlc1Jlc3BvbnNlLmRhdGEuZGF0YS5sZW5ndGgpLnRvQmVHcmVhdGVyVGhhbigwKTtcblxuICAgICAgY29uc3QgdGhlcmFwaXN0QXZhaWxhYmlsaXR5UmVzcG9uc2UgPSBhd2FpdCBhcGlDbGllbnQuZ2V0VGhlcmFwaXN0QXZhaWxhYmlsaXR5KHRoZXJhcGlzdElkKTtcbiAgICAgIGV4cGVjdCh0aGVyYXBpc3RBdmFpbGFiaWxpdHlSZXNwb25zZS5zdGF0dXMpLnRvQmUoMjAwKTtcbiAgICAgIGV4cGVjdCh0aGVyYXBpc3RBdmFpbGFiaWxpdHlSZXNwb25zZS5kYXRhLmRhdGEubGVuZ3RoKS50b0JlR3JlYXRlclRoYW4oMCk7XG4gICAgfSk7XG5cbiAgICBpdCgnc2hvdWxkIHByZXZlbnQgb3JwaGFuZWQgcmVjb3JkcyB3aGVuIHRoZXJhcGlzdCBkb2VzIG5vdCBleGlzdCcsIGFzeW5jICgpID0+IHtcbiAgICAgIGNvbnN0IG5vbkV4aXN0ZW50VGhlcmFwaXN0SWQgPSAnbm9uLWV4aXN0ZW50LXRoZXJhcGlzdC1pZCc7XG5cbiAgICAgIC8vIEF0dGVtcHQgdG8gY3JlYXRlIGNvbnN1bHRhdGlvbiBzZXJ2aWNlIGZvciBub24tZXhpc3RlbnQgdGhlcmFwaXN0XG4gICAgICBjb25zdCBzZXJ2aWNlRGF0YSA9IFRlc3REYXRhRmFjdG9yeS5jcmVhdGVDb25zdWx0YXRpb25TZXJ2aWNlKG5vbkV4aXN0ZW50VGhlcmFwaXN0SWQpO1xuICAgICAgY29uc3Qgc2VydmljZVJlc3BvbnNlID0gYXdhaXQgYXBpQ2xpZW50LmNyZWF0ZUNvbnN1bHRhdGlvblNlcnZpY2Uobm9uRXhpc3RlbnRUaGVyYXBpc3RJZCwgc2VydmljZURhdGEpO1xuICAgICAgZXhwZWN0KHNlcnZpY2VSZXNwb25zZS5zdGF0dXMpLnRvQmUoNDA0KTtcbiAgICAgIGV4cGVjdChzZXJ2aWNlUmVzcG9uc2UuZGF0YS5zdWNjZXNzKS50b0JlKGZhbHNlKTtcbiAgICAgIGV4cGVjdChzZXJ2aWNlUmVzcG9uc2UuZGF0YS5lcnJvcj8uY29kZSkudG9CZSgnTk9UX0ZPVU5EJyk7XG5cbiAgICAgIC8vIEF0dGVtcHQgdG8gY3JlYXRlIGF2YWlsYWJpbGl0eSBmb3Igbm9uLWV4aXN0ZW50IHRoZXJhcGlzdFxuICAgICAgY29uc3QgYXZhaWxhYmlsaXR5RGF0YSA9IFRlc3REYXRhRmFjdG9yeS5jcmVhdGVUaGVyYXBpc3RBdmFpbGFiaWxpdHkobm9uRXhpc3RlbnRUaGVyYXBpc3RJZCk7XG4gICAgICBjb25zdCBhdmFpbGFiaWxpdHlSZXNwb25zZSA9IGF3YWl0IGFwaUNsaWVudC5jcmVhdGVUaGVyYXBpc3RBdmFpbGFiaWxpdHkobm9uRXhpc3RlbnRUaGVyYXBpc3RJZCwgYXZhaWxhYmlsaXR5RGF0YSk7XG4gICAgICBleHBlY3QoYXZhaWxhYmlsaXR5UmVzcG9uc2Uuc3RhdHVzKS50b0JlKDQwNCk7XG4gICAgICBleHBlY3QoYXZhaWxhYmlsaXR5UmVzcG9uc2UuZGF0YS5zdWNjZXNzKS50b0JlKGZhbHNlKTtcbiAgICAgIGV4cGVjdChhdmFpbGFiaWxpdHlSZXNwb25zZS5kYXRhLmVycm9yPy5jb2RlKS50b0JlKCdOT1RfRk9VTkQnKTtcbiAgICB9KTtcbiAgfSk7XG5cbiAgZGVzY3JpYmUoJ0Vycm9yIFJlc3BvbnNlIENvbnNpc3RlbmN5JywgKCkgPT4ge1xuICAgIGl0KCdzaG91bGQgcmV0dXJuIGNvbnNpc3RlbnQgZXJyb3IgZm9ybWF0cyBhY3Jvc3MgYWxsIEFQSXMnLCBhc3luYyAoKSA9PiB7XG4gICAgICBjb25zdCBpbnZhbGlkVGhlcmFwaXN0RGF0YSA9IHtcbiAgICAgICAgZmlyc3RfbmFtZTogJycsXG4gICAgICAgIGxhc3RfbmFtZTogJycsXG4gICAgICAgIGVtYWlsOiAnaW52YWxpZC1lbWFpbCdcbiAgICAgIH07XG5cbiAgICAgIGNvbnN0IHJlc3BvbnNlID0gYXdhaXQgYXBpQ2xpZW50LmNyZWF0ZVRoZXJhcGlzdChpbnZhbGlkVGhlcmFwaXN0RGF0YSk7XG4gICAgICBleHBlY3QocmVzcG9uc2Uuc3RhdHVzKS50b0JlKDQwMCk7XG4gICAgICBleHBlY3QocmVzcG9uc2UuZGF0YS5zdWNjZXNzKS50b0JlKGZhbHNlKTtcbiAgICAgIGV4cGVjdChyZXNwb25zZS5kYXRhLmVycm9yKS50b0JlRGVmaW5lZCgpO1xuICAgICAgZXhwZWN0KHJlc3BvbnNlLmRhdGEuZXJyb3I/LmNvZGUpLnRvQmUoJ1ZBTElEQVRJT05fRVJST1InKTtcbiAgICAgIGV4cGVjdChyZXNwb25zZS5kYXRhLmVycm9yPy5tZXNzYWdlKS50b0JlRGVmaW5lZCgpO1xuICAgICAgZXhwZWN0KHJlc3BvbnNlLmRhdGEucmVxdWVzdElkKS50b0JlRGVmaW5lZCgpO1xuICAgICAgZXhwZWN0KHJlc3BvbnNlLmRhdGEudGltZXN0YW1wKS50b0JlRGVmaW5lZCgpO1xuICAgIH0pO1xuXG4gICAgaXQoJ3Nob3VsZCByZXR1cm4gY29uc2lzdGVudCA0MDQgZXJyb3JzIGZvciBub24tZXhpc3RlbnQgcmVzb3VyY2VzJywgYXN5bmMgKCkgPT4ge1xuICAgICAgY29uc3Qgbm9uRXhpc3RlbnRJZCA9ICdub24tZXhpc3RlbnQtaWQnO1xuXG4gICAgICBjb25zdCB0aGVyYXBpc3RSZXNwb25zZSA9IGF3YWl0IGFwaUNsaWVudC5nZXRUaGVyYXBpc3Qobm9uRXhpc3RlbnRJZCk7XG4gICAgICBleHBlY3QodGhlcmFwaXN0UmVzcG9uc2Uuc3RhdHVzKS50b0JlKDQwNCk7XG4gICAgICBleHBlY3QodGhlcmFwaXN0UmVzcG9uc2UuZGF0YS5zdWNjZXNzKS50b0JlKGZhbHNlKTtcbiAgICAgIGV4cGVjdCh0aGVyYXBpc3RSZXNwb25zZS5kYXRhLmVycm9yPy5jb2RlKS50b0JlKCdOT1RfRk9VTkQnKTtcblxuICAgICAgY29uc3Qgc2VydmljZXNSZXNwb25zZSA9IGF3YWl0IGFwaUNsaWVudC5nZXRDb25zdWx0YXRpb25TZXJ2aWNlcyhub25FeGlzdGVudElkKTtcbiAgICAgIGV4cGVjdChzZXJ2aWNlc1Jlc3BvbnNlLnN0YXR1cykudG9CZSg0MDQpO1xuICAgICAgZXhwZWN0KHNlcnZpY2VzUmVzcG9uc2UuZGF0YS5zdWNjZXNzKS50b0JlKGZhbHNlKTtcbiAgICAgIGV4cGVjdChzZXJ2aWNlc1Jlc3BvbnNlLmRhdGEuZXJyb3I/LmNvZGUpLnRvQmUoJ05PVF9GT1VORCcpO1xuXG4gICAgICBjb25zdCBhdmFpbGFiaWxpdHlSZXNwb25zZSA9IGF3YWl0IGFwaUNsaWVudC5nZXRUaGVyYXBpc3RBdmFpbGFiaWxpdHkobm9uRXhpc3RlbnRJZCk7XG4gICAgICBleHBlY3QoYXZhaWxhYmlsaXR5UmVzcG9uc2Uuc3RhdHVzKS50b0JlKDQwNCk7XG4gICAgICBleHBlY3QoYXZhaWxhYmlsaXR5UmVzcG9uc2UuZGF0YS5zdWNjZXNzKS50b0JlKGZhbHNlKTtcbiAgICAgIGV4cGVjdChhdmFpbGFiaWxpdHlSZXNwb25zZS5kYXRhLmVycm9yPy5jb2RlKS50b0JlKCdOT1RfRk9VTkQnKTtcbiAgICB9KTtcbiAgfSk7XG5cbiAgZGVzY3JpYmUoJ1Jlc3BvbnNlIEZvcm1hdCBDb25zaXN0ZW5jeScsICgpID0+IHtcbiAgICBpdCgnc2hvdWxkIHJldHVybiBjb25zaXN0ZW50IHN1Y2Nlc3MgcmVzcG9uc2UgZm9ybWF0cycsIGFzeW5jICgpID0+IHtcbiAgICAgIC8vIENyZWF0ZSB0aGVyYXBpc3RcbiAgICAgIGNvbnN0IGNyZWF0ZVJlc3BvbnNlID0gYXdhaXQgYXBpQ2xpZW50LmNyZWF0ZVRoZXJhcGlzdCh0ZXN0VGhlcmFwaXN0KTtcbiAgICAgIGV4cGVjdChjcmVhdGVSZXNwb25zZS5kYXRhKS50b01hdGNoT2JqZWN0KHtcbiAgICAgICAgc3VjY2VzczogdHJ1ZSxcbiAgICAgICAgZGF0YTogZXhwZWN0LmFueShPYmplY3QpLFxuICAgICAgICByZXF1ZXN0SWQ6IGV4cGVjdC5hbnkoU3RyaW5nKSxcbiAgICAgICAgdGltZXN0YW1wOiBleHBlY3QuYW55KFN0cmluZylcbiAgICAgIH0pO1xuXG4gICAgICBjb25zdCB0aGVyYXBpc3RJZCA9IGNyZWF0ZVJlc3BvbnNlLmRhdGEuZGF0YS50aGVyYXBpc3RfaWQ7XG5cbiAgICAgIC8vIEdldCB0aGVyYXBpc3RcbiAgICAgIGNvbnN0IGdldFJlc3BvbnNlID0gYXdhaXQgYXBpQ2xpZW50LmdldFRoZXJhcGlzdCh0aGVyYXBpc3RJZCk7XG4gICAgICBleHBlY3QoZ2V0UmVzcG9uc2UuZGF0YSkudG9NYXRjaE9iamVjdCh7XG4gICAgICAgIHN1Y2Nlc3M6IHRydWUsXG4gICAgICAgIGRhdGE6IGV4cGVjdC5hbnkoT2JqZWN0KSxcbiAgICAgICAgcmVxdWVzdElkOiBleHBlY3QuYW55KFN0cmluZyksXG4gICAgICAgIHRpbWVzdGFtcDogZXhwZWN0LmFueShTdHJpbmcpXG4gICAgICB9KTtcblxuICAgICAgLy8gTGlzdCB0aGVyYXBpc3RzXG4gICAgICBjb25zdCBsaXN0UmVzcG9uc2UgPSBhd2FpdCBhcGlDbGllbnQubGlzdFRoZXJhcGlzdHMoKTtcbiAgICAgIGV4cGVjdChsaXN0UmVzcG9uc2UuZGF0YSkudG9NYXRjaE9iamVjdCh7XG4gICAgICAgIHN1Y2Nlc3M6IHRydWUsXG4gICAgICAgIGRhdGE6IGV4cGVjdC5hbnkoQXJyYXkpLFxuICAgICAgICByZXF1ZXN0SWQ6IGV4cGVjdC5hbnkoU3RyaW5nKSxcbiAgICAgICAgdGltZXN0YW1wOiBleHBlY3QuYW55KFN0cmluZylcbiAgICAgIH0pO1xuICAgIH0pO1xuXG4gICAgaXQoJ3Nob3VsZCBpbmNsdWRlIHByb3BlciBDT1JTIGhlYWRlcnMnLCBhc3luYyAoKSA9PiB7XG4gICAgICBjb25zdCByZXNwb25zZSA9IGF3YWl0IGFwaUNsaWVudC5saXN0VGhlcmFwaXN0cygpO1xuICAgICAgXG4gICAgICAvLyBOb3RlOiBJbiBhIHJlYWwgdGVzdCwgeW91IHdvdWxkIGNoZWNrIHRoZSBhY3R1YWwgaGVhZGVyc1xuICAgICAgLy8gVGhpcyBpcyBhIHBsYWNlaG9sZGVyIGZvciBoZWFkZXIgdmFsaWRhdGlvblxuICAgICAgZXhwZWN0KHJlc3BvbnNlLnN0YXR1cykudG9CZSgyMDApO1xuICAgICAgLy8gZXhwZWN0KHJlc3BvbnNlLmhlYWRlcnNbJ2FjY2Vzcy1jb250cm9sLWFsbG93LW9yaWdpbiddKS50b0JlRGVmaW5lZCgpO1xuICAgICAgLy8gZXhwZWN0KHJlc3BvbnNlLmhlYWRlcnNbJ2FjY2Vzcy1jb250cm9sLWFsbG93LW1ldGhvZHMnXSkudG9CZURlZmluZWQoKTtcbiAgICAgIC8vIGV4cGVjdChyZXNwb25zZS5oZWFkZXJzWydhY2Nlc3MtY29udHJvbC1hbGxvdy1oZWFkZXJzJ10pLnRvQmVEZWZpbmVkKCk7XG4gICAgfSk7XG4gIH0pO1xuXG4gIGRlc2NyaWJlKCdSZWZlcmVudGlhbCBJbnRlZ3JpdHkgVmFsaWRhdGlvbicsICgpID0+IHtcbiAgICBpdCgnc2hvdWxkIHZhbGlkYXRlIHRoZXJhcGlzdCBleGlzdGVuY2UgYmVmb3JlIGNyZWF0aW5nIHJlbGF0ZWQgcmVjb3JkcycsIGFzeW5jICgpID0+IHtcbiAgICAgIC8vIENyZWF0ZSB0aGVyYXBpc3QgZmlyc3RcbiAgICAgIGNvbnN0IGNyZWF0ZVJlc3BvbnNlID0gYXdhaXQgYXBpQ2xpZW50LmNyZWF0ZVRoZXJhcGlzdCh0ZXN0VGhlcmFwaXN0KTtcbiAgICAgIGNvbnN0IHRoZXJhcGlzdElkID0gY3JlYXRlUmVzcG9uc2UuZGF0YS5kYXRhLnRoZXJhcGlzdF9pZDtcblxuICAgICAgLy8gQ3JlYXRlIGNvbnN1bHRhdGlvbiBzZXJ2aWNlIC0gc2hvdWxkIHN1Y2NlZWRcbiAgICAgIGNvbnN0IHNlcnZpY2VEYXRhID0gVGVzdERhdGFGYWN0b3J5LmNyZWF0ZUNvbnN1bHRhdGlvblNlcnZpY2UodGhlcmFwaXN0SWQpO1xuICAgICAgY29uc3Qgc2VydmljZVJlc3BvbnNlID0gYXdhaXQgYXBpQ2xpZW50LmNyZWF0ZUNvbnN1bHRhdGlvblNlcnZpY2UodGhlcmFwaXN0SWQsIHNlcnZpY2VEYXRhKTtcbiAgICAgIGV4cGVjdChzZXJ2aWNlUmVzcG9uc2Uuc3RhdHVzKS50b0JlKDIwMSk7XG5cbiAgICAgIC8vIENyZWF0ZSBhdmFpbGFiaWxpdHkgLSBzaG91bGQgc3VjY2VlZFxuICAgICAgY29uc3QgYXZhaWxhYmlsaXR5RGF0YSA9IFRlc3REYXRhRmFjdG9yeS5jcmVhdGVUaGVyYXBpc3RBdmFpbGFiaWxpdHkodGhlcmFwaXN0SWQpO1xuICAgICAgY29uc3QgYXZhaWxhYmlsaXR5UmVzcG9uc2UgPSBhd2FpdCBhcGlDbGllbnQuY3JlYXRlVGhlcmFwaXN0QXZhaWxhYmlsaXR5KHRoZXJhcGlzdElkLCBhdmFpbGFiaWxpdHlEYXRhKTtcbiAgICAgIGV4cGVjdChhdmFpbGFiaWxpdHlSZXNwb25zZS5zdGF0dXMpLnRvQmUoMjAxKTtcblxuICAgICAgLy8gRGVsZXRlIHRoZXJhcGlzdFxuICAgICAgYXdhaXQgYXBpQ2xpZW50LmRlbGV0ZVRoZXJhcGlzdCh0aGVyYXBpc3RJZCk7XG5cbiAgICAgIC8vIFRyeSB0byBjcmVhdGUgbmV3IHNlcnZpY2UgZm9yIGRlbGV0ZWQgdGhlcmFwaXN0IC0gc2hvdWxkIGZhaWxcbiAgICAgIGNvbnN0IG5ld1NlcnZpY2VEYXRhID0gVGVzdERhdGFGYWN0b3J5LmNyZWF0ZUNvbnN1bHRhdGlvblNlcnZpY2UodGhlcmFwaXN0SWQpO1xuICAgICAgY29uc3QgbmV3U2VydmljZVJlc3BvbnNlID0gYXdhaXQgYXBpQ2xpZW50LmNyZWF0ZUNvbnN1bHRhdGlvblNlcnZpY2UodGhlcmFwaXN0SWQsIG5ld1NlcnZpY2VEYXRhKTtcbiAgICAgIGV4cGVjdChuZXdTZXJ2aWNlUmVzcG9uc2Uuc3RhdHVzKS50b0JlKDQwNCk7XG4gICAgfSk7XG5cbiAgICBpdCgnc2hvdWxkIGhhbmRsZSBkdXBsaWNhdGUgcHJldmVudGlvbiBjb25zaXN0ZW50bHknLCBhc3luYyAoKSA9PiB7XG4gICAgICAvLyBDcmVhdGUgdGhlcmFwaXN0XG4gICAgICBjb25zdCBjcmVhdGVSZXNwb25zZSA9IGF3YWl0IGFwaUNsaWVudC5jcmVhdGVUaGVyYXBpc3QodGVzdFRoZXJhcGlzdCk7XG4gICAgICBjb25zdCB0aGVyYXBpc3RJZCA9IGNyZWF0ZVJlc3BvbnNlLmRhdGEuZGF0YS50aGVyYXBpc3RfaWQ7XG5cbiAgICAgIC8vIENyZWF0ZSBjb25zdWx0YXRpb24gc2VydmljZVxuICAgICAgY29uc3Qgc2VydmljZURhdGEgPSBUZXN0RGF0YUZhY3RvcnkuY3JlYXRlQ29uc3VsdGF0aW9uU2VydmljZSh0aGVyYXBpc3RJZCwge1xuICAgICAgICBzZXJ2aWNlTmFtZTogJ1VuaXF1ZSBTZXJ2aWNlJ1xuICAgICAgfSk7XG4gICAgICBjb25zdCBmaXJzdFNlcnZpY2VSZXNwb25zZSA9IGF3YWl0IGFwaUNsaWVudC5jcmVhdGVDb25zdWx0YXRpb25TZXJ2aWNlKHRoZXJhcGlzdElkLCBzZXJ2aWNlRGF0YSk7XG4gICAgICBleHBlY3QoZmlyc3RTZXJ2aWNlUmVzcG9uc2Uuc3RhdHVzKS50b0JlKDIwMSk7XG5cbiAgICAgIC8vIFRyeSB0byBjcmVhdGUgZHVwbGljYXRlIHNlcnZpY2VcbiAgICAgIGNvbnN0IGR1cGxpY2F0ZVNlcnZpY2VSZXNwb25zZSA9IGF3YWl0IGFwaUNsaWVudC5jcmVhdGVDb25zdWx0YXRpb25TZXJ2aWNlKHRoZXJhcGlzdElkLCBzZXJ2aWNlRGF0YSk7XG4gICAgICBleHBlY3QoZHVwbGljYXRlU2VydmljZVJlc3BvbnNlLnN0YXR1cykudG9CZSg0MDkpO1xuICAgICAgZXhwZWN0KGR1cGxpY2F0ZVNlcnZpY2VSZXNwb25zZS5kYXRhLmVycm9yPy5jb2RlKS50b0JlKCdEVVBMSUNBVEVfRVJST1InKTtcbiAgICB9KTtcbiAgfSk7XG59KTsiXX0=